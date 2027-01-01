import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { waitForGuide } from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const home = new URL('../docs/index.html',import.meta.url);

async function checkFolds(page,phone) {
  await page.goto(new URL('breathing.html#bvm-controls',home).href);
  const drawer = page.locator('#navBtn');
  const topic = page.locator('.library details:has(#page-breathing)');
  const guide = page.locator('button[aria-controls="sections-breathing"]');
  const children = page.locator('#sections-breathing .skill-branch > button');
  const rail = page.locator('#sbList details').first();
  const folded = container => container.evaluate(parent =>
    [...parent.querySelectorAll('button[aria-controls]')].every(button => {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      return button.ariaExpanded === 'false' && (panel.hidden || panel.inert);
    }));
  if (phone) await drawer.click();
  assert(await children.evaluateAll(nodes => nodes.some(button => button.ariaExpanded === 'true')));
  await guide.click();
  await guide.click();
  assert(await folded(page.locator('#sections-breathing')),'An arrow opens just one level after folding a guide');
  await children.first().click();
  await page.locator('button[aria-controls="sections-chest"]').click();
  await page.locator('.library details:has(#page-airway) summary').click();
  const other = page.locator('button[aria-controls="sections-airway"]');
  await other.click();
  await topic.locator('summary').click();
  assert(await folded(topic),'Closing a topic folds all guides and skills in it');
  assert.equal(await other.getAttribute('aria-expanded'),'true','Keep unrelated branches open');
  if (phone) {
    await page.keyboard.press('Escape');
    await page.locator('#sbNow').click();
  }
  await rail.locator('summary').click();
  assert(await folded(rail),'Close child entries in Contents');
  await page.reload();
  await page.waitForSelector('html:not([data-preparing],[data-resuming])');
  if (phone) await page.locator('#sbNow').click();
  assert(!await rail.evaluate(el=>el.open),'Opening Contents must not undo a fold');
  await rail.locator('summary').click();
  assert(await folded(rail),'Contents must not restore hidden child entries');
  if (phone) {
    await page.keyboard.press('Escape');
    await drawer.click();
  }
  await topic.locator('summary').click();
  assert(await folded(topic),'Refresh must preserve the reset tree');
  assert.equal(await other.getAttribute('aria-expanded'),'true');
}

try {
  for (const width of [1440,390,320]) {
    const phone = width < 820;
    const page = await browser.newPage({offline:true,viewport:{width,height:width === 320 ? 610 : 860},
      hasTouch:phone,isMobile:phone,reducedMotion:width === 390 ? 'no-preference' : 'reduce'});
    const errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await checkFolds(page,phone);
    await page.goto(home.href);
    await page.evaluate(async () => {await WikiLanguage.ready; await document.fonts.ready;});
    const menu = page.locator('#navBtn');
    const dialog = page.locator('dialog.guide-index[open]');
    const filter = dialog.locator('.guide-filter');
    const rows = dialog.locator('.guide-grid a');
    const directory = async () => {
      if (phone && await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
      await page.locator('.view-topics').click();
      await filter.waitFor();
      assert.equal(await rows.count(),45);
      assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert(await dialog.evaluate(el => {
        const box = el.getBoundingClientRect();
        const header = el.querySelector('header').getBoundingClientRect();
        const list = el.querySelector('.guide-grid');
        const grid = list.getBoundingClientRect();
        const insets = [header.top-box.top,grid.left-box.left,box.right-grid.right,box.bottom-grid.bottom];
        return Math.min(...insets)>=16 && Math.max(...insets)-Math.min(...insets)<1 &&
          list.scrollWidth<=list.clientWidth+1 && getComputedStyle(list).overflowY==='auto';
      }),'Keep the scrolling guide list inside the same inset as the header');
    };
    const branch = () => page.locator('.library').evaluate(el => [
      ...[...el.querySelectorAll('details')].map(folder => folder.open),
      ...[...el.querySelectorAll('button[aria-expanded]')].map(button => button.getAttribute('aria-expanded'))
    ]);
    const closed = async () => {
      await dialog.waitFor({state:'hidden'});
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      assert(await page.locator('main').evaluate(el => !el.inert));
    };
    const before = await branch();
    await directory();
    const top = (await filter.boundingBox()).y;
    await filter.fill('marker_with_no_matches');
    assert.equal(await rows.count(),0);
    assert.equal(await dialog.locator('[role="status"]').textContent(),'No matches. Try a shorter phrase.');
    assert(Math.abs((await filter.boundingBox()).y-top)<1,'Filtering moved the search field');
    await filter.press('Escape');
    assert.equal(await rows.count(),45);
    await filter.fill('ETT');
    assert.equal(await rows.count(),1,'ETT must not match settings');
    assert.equal(await rows.first().getAttribute('href'),'airway.html#endotracheal-tube-checks');
    await filter.fill('suction accuvac');
    assert.equal(await rows.first().getAttribute('href'),'airway.html#accuvac');
    assert.equal(await rows.first().locator('small').innerText(),'Airway management > Suction');
    await filter.press('ArrowDown');
    assert(await rows.first().evaluate(el => document.activeElement === el));
    await page.keyboard.press('ArrowUp');
    assert(await filter.evaluate(el => document.activeElement === el));
    assert.deepEqual(await branch(),before,'Typing must leave the sidebar intact');
    await filter.press('Enter');
    await waitForGuide(page,'airway.html#accuvac');
    await closed();
    await page.locator('main #accuvac').waitFor();
    await page.waitForSelector('.library .nav-topic[open] #sections-airway:not([inert]) .skill-links:not([inert]) a.on[href="#accuvac"]',{state:'attached'});
    await directory();
    await filter.fill('Recovery position');
    await rows.first().click();
    await closed();
    await page.locator('main #recovery-position').waitFor();
    assert.equal(new URL(page.url()).hash,'#recovery-position');
    if (phone) await menu.click();
    await page.locator('#wiki-language').click();
    await page.locator('button[data-language=de]').click();
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    await directory();
    assert.equal(await filter.getAttribute('placeholder'),'Suchen');
    await filter.fill('zzzzzz');
    assert.equal(await dialog.locator('[role="status"]').textContent(),'Keine Treffer. Kürzer suchen.');
    await filter.fill('Absaugen');
    assert.equal(await rows.first().getAttribute('href'),'#suction-controls-and-sweep');
    await filter.fill('ACCUVAC');
    assert.equal(await rows.first().locator('small').innerText(),'Atemwegssicherung > Absaugen');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('View all verified at '+width+'px with nested skills, language changes and offline navigation.');
  }
} finally {await browser.close();}
