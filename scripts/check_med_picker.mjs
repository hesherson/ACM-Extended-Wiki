import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const url = new URL(process.argv[2] || new URL('../docs/medications.html',import.meta.url));
url.hash = 'd-atropine';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,820,390,320]) {
    const touch = width < 820;
    const page = await browser.newPage({viewport:{width,height:width === 320 ? 568 : 810},
      hasTouch:touch,reducedMotion:touch ? 'reduce' : 'no-preference'});
    page.on('pageerror',error => errors.push(error.message));
    await page.goto(url.href);
    await page.evaluate(() => window.WikiLanguage.ready);
    const source = await page.locator('.med-index > a').evaluateAll(links =>
      links.map(link => [link.hash.slice(1),link.textContent,link.querySelector('img').src]));
    const popup = page.locator('#medPicker');
    const find = popup.getByRole('combobox');
    const rows = popup.getByRole('option');
    const trigger = side => page.locator('button[data-compare-' + side + ']');
    const hit = node => touch ? node.tap() : node.click();
    const ids = () => rows.evaluateAll(list => list.map(row => row.dataset.drug));
    async function open(side,excluded) {
      const button = trigger(side);
      await hit(button);
      await find.waitFor();
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      assert(await find.evaluate(el => document.activeElement === el));
      assert.equal(await find.inputValue(),'');
      const visible = await rows.evaluateAll(list => list.map(row =>
        [row.dataset.drug,row.textContent,row.querySelector('img').src]));
      assert.deepEqual(visible,source.filter(([id]) => id !== excluded));
      const sizes = await rows.evaluateAll(list => list.map(row =>
        row.querySelector('img').getBoundingClientRect().width));
      assert(sizes[0] > 0 && new Set(sizes).size === 1,'Keep icons aligned');
      assert(await popup.evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.x >= 0 && box.y >= 0 && box.right <= innerWidth && box.bottom <= innerHeight &&
          el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
      }),width + 'px ' + side + ' menu must fit');
    }
    async function verifyPair(left,right) {
      await page.waitForURL(link => link.hash === '#' + left + '+' + right);
      await page.locator('[data-compare-left][value="' + left + '"]').waitFor();
      await page.locator('[data-compare-right][value="' + right + '"]').waitFor();
      assert.equal(await trigger('left').getAttribute('value'),left);
      assert.equal(await trigger('right').getAttribute('value'),right);
      assert(await popup.isHidden());
    }
    await open('with','d-atropine');
    await find.fill('adrenaline');
    assert.deepEqual(await ids(),['d-epinephrine','d-epinephrine-cardiac-vial']);
    await find.fill('missingdrug');
    assert.equal(await rows.count(),0);
    await find.press('Enter');
    assert(await popup.isVisible());
    await hit(popup.locator('.result-bar button'));
    assert.equal(await find.inputValue(),'');
    assert.equal(await rows.count(),source.length - 1);
    await find.press('Escape');
    assert(await popup.isHidden());
    assert(await trigger('with').evaluate(el => document.activeElement === el));
    await open('with','d-atropine');
    await find.fill('Fentanyl');
    assert.deepEqual(await ids(),['d-fentanyl','d-fentanyl-lozenge']);
    await find.press('ArrowDown');
    assert.equal(await popup.locator('[aria-selected=true]').textContent(),'Fentanyl lozenge');
    await find.press('ArrowUp');
    await find.press('Enter');
    await verifyPair('d-atropine','d-fentanyl');
    await open('right','d-atropine');
    await find.fill('Morfina');
    assert.deepEqual(await ids(),['d-morphine']);
    await hit(rows.first().locator('img'));
    await verifyPair('d-atropine','d-morphine');
    await open('left','d-morphine');
    await find.fill('opioid analgesic');
    assert.deepEqual(await ids(),['d-fentanyl']);
    await find.fill('Кетамін');
    await hit(rows.first());
    await verifyPair('d-ketamine','d-morphine');
    await open('right','d-ketamine');
    await page.mouse.click(2,2);
    assert(await popup.isHidden());
    await page.goBack();
    await verifyPair('d-atropine','d-morphine');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Checked medication picker artwork, search, keyboard, touch, both comparison columns and Back.');
} finally {
  await browser.close();
}
