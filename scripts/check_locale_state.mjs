import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '../docs');
const base = new URL(process.argv[2] || 'https://wiki.test/');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  if (base.hostname === 'wiki.test') {
    await context.route('https://wiki.test/**', route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({path:resolve(root, file)});
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== base.origin) errors.push('External request ' + url.origin);
  });
  const ready = () => page.evaluate(() => window.WikiLanguage.ready);
  const select = async code => {
    const url = page.url();
    const phone = page.viewportSize().width < 820;
    if (phone) await page.locator('#navBtn').click();
    await page.locator('#wiki-language').click();
    await page.locator('button[data-language="' + code + '"]').click();
    await page.waitForFunction(code => document.documentElement.lang === code, code);
    if (phone) await page.keyboard.press('Escape');
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => localStorage.getItem('acmWikiLanguage')), code);
    assert.equal(context.pages().length, 1);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), code + ' overflow');
  };

  await page.goto(new URL('items.html', base).href);
  await ready();
  const group = page.locator('#item-group');
  await group.selectOption({index:1});
  const category = await group.inputValue();
  const rows = page.locator('summary.item-card:visible');
  await rows.first().click();
  await rows.nth(1).click();
  const open = page.locator('.item-disclosure[open]');
  const purpose = open.first().locator('.item-use');
  const intro = page.locator('.item-intro');
  const original = [await intro.textContent(),await purpose.textContent()];
  const titles = await open.locator('.item-copy strong').allTextContents();
  const places = await open.locator('.item-places').allTextContents();
  const languages = await page.locator('button[data-language]').evaluateAll(list => list.map(b => b.dataset.language));
  await select('de');
  await page.reload();
  await ready();
  assert.equal(await page.locator('html').getAttribute('lang'),'de');
  assert.equal(await open.count(),2);
  await page.setViewportSize({width:390,height:844});
  for (const code of languages.filter(l => !l.startsWith('en')).reverse()) {
    await select(code);
    assert.equal(await group.inputValue(),category);
    const labels = await page.evaluate(() => {
      const names = [...document.querySelectorAll('.item-section-head h2')].map(h => h.textContent);
      const byName = new Intl.Collator(document.documentElement.lang, {numeric:true,sensitivity:'base'});
      return {
        names, sorted:[...names].sort(byName.compare),
        filter:[...document.querySelector('#item-group').options].slice(1).map(option => option.label),
        compare:[...document.querySelectorAll('.item-switch select')].map(select =>
          [...select.children].map(group => group.label))
      };
    });
    assert.deepEqual(labels.names,labels.sorted,code + ' headings');
    assert.deepEqual(labels.filter,labels.sorted,code + ' category filter');
    for (const choices of labels.compare) assert.deepEqual(choices,labels.sorted,code + ' comparison');
    assert.deepEqual(await open.locator('.item-copy strong').allTextContents(),titles);
    assert.deepEqual(await open.locator('.item-places').allTextContents(),places);
    assert.notEqual(await purpose.textContent(),original[1]);
    assert.notEqual(await intro.textContent(),original[0]);
  }
  await select('en-US');
  assert.deepEqual([await intro.textContent(),await purpose.textContent()], original);
  await select('de');
  await page.setViewportSize({width:1440,height:900});
  await page.goto(new URL('medications.html#d-fentanyl',base).href);
  await ready();
  assert.equal(await page.locator('html').getAttribute('lang'),'de');
  const use = page.locator('#d-fentanyl .med-use').first();
  const translated = await page.evaluate(() => WikiLanguage.text('Pain relief'));
  assert.notEqual(translated,'Pain relief');
  assert.equal(await use.textContent(),translated);
  await page.locator('button[data-compare-with]').click();
  await page.locator('#medPicker [role=combobox]').fill('Morphine');
  await page.locator('#medPicker [data-drug="d-morphine"]').click();
  await page.locator('button[data-compare-right]').waitFor();
  const cards = page.locator('.drug:not([hidden])');
  const headings = () => cards.evaluateAll(rows => rows.map(card =>
    [...card.querySelector('.med-columns').children].slice(1).map(label => label.textContent.trim())));
  assert.deepEqual(await headings(),[['Dosis','Wirkmaximum'],['Dosis','Wirkmaximum']]);
  const doses = await cards.locator('.med-amount').allTextContents();
  await select('es');
  assert.deepEqual(await headings(),[['Dosis','Pico'],['Dosis','Pico']]);
  assert.deepEqual(await cards.locator('.med-amount').allTextContents(),doses);
  await select('en-US');
  assert.equal(await use.textContent(),'Pain relief');
  assert.deepEqual(await headings(),[['Dose','Peak'],['Dose','Peak']]);
  assert.deepEqual(await cards.locator('.med-amount').allTextContents(),doses);
  assert.equal(await page.locator('button[data-compare-right]').getAttribute('value'),'d-morphine');
  await page.setViewportSize({width:390,height:844});
  await page.goto(new URL('menu.html',base).href);
  await ready();
  await select('ar');
  assert.equal(await page.locator('ol.steps').first().evaluate(list => getComputedStyle(list).direction),'rtl');
  await select('en-US');
  assert.deepEqual(errors,[]);
  console.log('Checked in place translation, persistent language, open items, filters and medication comparisons.');
} finally {
  await browser.close();
}
