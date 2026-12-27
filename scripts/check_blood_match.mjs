import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '..');
const url = process.argv[2] || pathToFileURL(resolve(root, 'docs/iv-sets.html')).href;
const {files} = JSON.parse(readFileSync(resolve(root, 'src/game-sources.json'), 'utf8'));
const macros = files['addons/main/script_macros.hpp'];
const lookup = files['addons/circulation/functions/fnc_isBloodTypeCompatible.sqf'];
// Compare the live picker with the pinned game definitions, including the
// explicit AB+ return before the fallback macro lookup in B455.
const types = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const macro = type => type.replace('+', '').replace('-', 'N');
assert.match(lookup, /if\s*\(_recipientType == 6\)\s*exitWith\s*\{true\}/);
assert.match(macros, /#define ACM_BLOODTYPE_AB\s+6\b/);
const expected = new Map(types.map(type => {
  const row = macros.match(new RegExp('#define BLOODTYPE_COMPATIBLE_LIST_' + macro(type) + '\\s+\\[([^\\]]+)\\]'));
  assert(row, 'Missing compatibility list for ' + type);
  const values = row[1].split(',').map(token => token.trim());
  return [type, types.filter(bag => type === 'AB+' || values.includes('ACM_BLOODTYPE_' + macro(bag)))];
}));

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({viewport:{width,height:840}, reducedMotion:'reduce', hasTouch:width < 500});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    const picker = page.locator('.blood-match');
    await picker.locator('output').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await picker.locator('input:checked').count(), 0, 'Do not assume a blood type');
    assert.equal(await picker.locator('input[name=donor]:disabled').count(), 8);
    assert.equal(await picker.locator('img').count(), 8);
    await picker.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
    const first = picker.locator('input[name=recipient]').first();
    await first.check();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await picker.locator('input[name=recipient]:checked').inputValue(), 'O-');
    const firstBag = picker.locator('input[name=donor]').first();
    await firstBag.check();
    assert.equal(await picker.locator('output').getAttribute('data-match'), 'no');
    if (width === 320) await page.evaluate(() => document.documentElement.classList.add('night'));
    const results = await picker.evaluate(node => {
      const patient = node.querySelectorAll('input[name=recipient]');
      const bags = node.querySelectorAll('input[name=donor]');
      const output = node.querySelector('output');
      const results = [];
      for (const recipient of patient) {
        recipient.click();
        if (node.querySelector('input[name=donor]:checked')) throw Error('Stale donor on patient change');
        for (const bag of bags) {
          const marked = bag.parentElement.dataset.match;
          bag.click();
          results.push([recipient.value, bag.value, marked, output.dataset.match, output.textContent]);
        }
      }
      return results;
    });
    assert.equal(results.length, 64);
    for (const [patient, bag, marked, result, text] of results) {
      const match = expected.get(patient).includes(bag) ? 'yes' : 'no';
      assert.equal(marked, match, patient + ' with ' + bag + ' highlight');
      assert.equal(result, match, patient + ' with ' + bag + ' selection');
      assert(text.includes(patient) && text.includes(bag));
      assert(text.includes(match === 'yes' ? ' compatible' : ' incompatible'));
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert(await picker.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.emulateMedia({media:'print'});
    assert(await picker.locator('.blood-reference').isVisible());
    assert.equal(await picker.locator('.blood-picker').isVisible(), false);
    assert.deepEqual(errors, []);
    await page.close();
  }
  const plain = await browser.newPage({javaScriptEnabled:false});
  await plain.goto(url);
  assert(await plain.locator('.blood-reference').isVisible());
  assert.equal(await plain.locator('.blood-reference dt').count(), 8);
  await plain.close();
  console.log('Verified all 64 whole blood combinations against B455 at 1440, 390 and 320 px, plus keyboard, print and scriptless access.');
} finally {
  await browser.close();
}
