import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { revealSection, selectMedication } from './reader.mjs';

const root = resolve(import.meta.dirname, '..');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1905, height: 1100 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const visit = name => page.goto(pathToFileURL(resolve(root, 'docs', name + '.html')).href);
const capture = (locator, name) => process.env.WIKI_SCREENSHOT_DIR
  ? locator.screenshot({ path: resolve(process.env.WIKI_SCREENSHOT_DIR, name + '.png') }) : Promise.resolve();
try {
  await visit('infusions');
  const guides = page.locator('.infusion-guide');
  assert.equal(await guides.count(), 18);
  assert.equal(await guides.locator('.infusion-band').count(), 54);
  assert.equal(await page.locator('#full-infusion-list').evaluate(h => h.closest('section').querySelectorAll('tbody a[href^="#infusion-risk-"]').length), 18);
  const cardiac = page.locator('section:has(#medications-without-infusion-support) #infusion-epinephrine-cardiac-vial');
  assert.equal(await cardiac.getAttribute('data-infusion'),'Epinephrine (cardiac vial)');
  assert.equal(await cardiac.locator('th a').getAttribute('href'),'medications.html#d-epinephrine-cardiac-vial');
  assert.equal(await cardiac.locator('td a').textContent(),'1mg/mL');
  assert.equal(await page.locator('#infusion-risk-epinephrine .dd-name').textContent(),'Epinephrine');
  assert.equal(await page.locator('#infusion-risk-norepinephrine .infusion-summary').textContent(),'Rate range 0.05 to 0.1mcg/kg/min');
  assert.equal(await page.locator('#infusion-risk-ketamine .infusion-summary').textContent(),'Estimated maintenance ≈0.92mg/min');
  const recipe = page.locator('#recipe-filter');
  await revealSection(recipe);
  const rows = page.locator('.recipe-list tr[data-infusion]');
  assert.equal(await rows.count(),18);
  assert(await rows.evaluateAll(list => list.every(row =>
    row.querySelector('.recipe-links a').getAttribute('href') === 'medications.html#' + row.id
  )), 'Each recipe must link to its infusion view');
  const groups = page.locator('table.recipe-list tbody');
  assert.equal(await groups.count(),2);
  assert.deepEqual(await groups.evaluateAll(list => list.map(body => body.rows.length)), [13,5]);
  for (const body of await groups.all()) {
    const names = await body.locator('summary strong').allTextContents();
    assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b)), 'Sort within each preparation type');
  }
  const summaries = rows.locator('summary');
  await summaries.locator('img').evaluateAll(icons => Promise.all(icons.map(icon=>icon.decode())));
  assert.equal(await summaries.locator('img').count(),18);
  assert.equal(await rows.locator('td:visible').count(),0);
  await recipe.fill('adrenaline');
  assert.deepEqual(await page.locator('.recipe-list summary:visible strong').allTextContents(),
    ['Epinephrine']);
  assert.deepEqual(await page.locator('.recipe-list summary:visible bdi:last-child').allTextContents(),
    ['≈ 9.90mcg/mL']);
  await recipe.press('ArrowDown');
  assert(await page.locator('#infusion-epinephrine summary').evaluate(el=>el === document.activeElement));
  await page.keyboard.press('Enter');
  assert(await page.locator('#infusion-epinephrine td').nth(2).isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await recipe.inputValue(),'');
  assert.equal(await page.locator('.recipe-list summary:visible').count(),18);
  await page.evaluate(() => { location.hash = 'infusion-epinephrine-cardiac-vial'; });
  await cardiac.locator('td a').click();
  await page.locator('#infusion-epinephrine details[open]').waitFor();
  await recipe.fill('calcium');
  await recipe.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert(await page.locator('#infusion-calcium-gluconate summary').evaluate(el=>el === document.activeElement));
  await page.keyboard.press('Escape');
  await recipe.fill('magnesium');
  await recipe.press('Enter');
  const mag = page.locator('#infusion-magnesium-sulfate');
  assert(await mag.locator('details').evaluate(el=>el.open));
  assert.equal(await mag.locator('.recipe-links a').first().getAttribute('href'),'medications.html#infusion-magnesium-sulfate');
  await page.locator('[data-recipe-controls] [data-infusion-clear]').click();
  await recipe.fill('xyz123');
  assert(await page.locator('[data-recipe-empty]').isVisible());
  assert.equal(await page.locator('.recipe-list:visible').count(),0);
  await page.evaluate(()=>{ location.hash = 'infusion-norepinephrine'; });
  await page.locator('#infusion-norepinephrine td').first().waitFor();
  assert.equal(await recipe.inputValue(),'');
  for (const width of [320,390,820,1440]) {
    await page.setViewportSize({width,height:810});
    assert(await rows.evaluateAll(list => list.every(row => row.scrollWidth <= row.clientWidth + 1)),
      'Keep the formula data in the screen at '+width);
  }
  await page.locator('#infusion-norepinephrine .recipe-links a[href^="#infusion-risk"]').click();
  await page.locator('#infusion-risk-norepinephrine[open] .iv-more[open]').waitFor();
  const infusion = page.locator('#infusion-risk-norepinephrine');
  assert(await infusion.locator('.med-effect').isVisible());
  assert(await infusion.locator('.iv-quick-rate').isVisible());
  await infusion.locator('.iv-editor>summary').click();
  assert(await infusion.locator('.iv-within').isVisible());
  const rateState = () => infusion.locator('.iv-workspace').getAttribute('data-rate-state');
  const rateColor = () => infusion.locator('.iv-rate').evaluate(el=>getComputedStyle(el).color);
  assert.equal(await rateState(),'match');
  const green = await rateColor();
  // At 83kg the 60gtt/mL set has one matching step. The next step is
  // yellow, then red. Always use the range, including its upper end.
  for (let i=0;i<4;i++) await infusion.locator('.iv-clamp').press('ArrowUp');
  assert.equal(await rateState(),'near');
  const yellow = await rateColor();
  await infusion.locator('.iv-clamp').press('End');
  assert.equal(await rateState(),'off');
  assert.equal(new Set([green,yellow,await rateColor()]).size,3);
  assert(await infusion.locator('.iv-over').isVisible());
  await infusion.locator('.iv-clamp').press('Home');
  assert(await infusion.locator('.iv-under').isVisible());
  await infusion.locator('.iv-weight').fill('100');
  assert.equal(await infusion.locator('.iv-scaled bdi').textContent(),'5 to 10mcg/min');
  assert.equal(await infusion.locator('.iv-band b').textContent(),'29% to 35% · 10 to 15gtt/min');
  for (let i=0;i<4;i++) await infusion.locator('.iv-clamp').press('ArrowUp');
  assert.equal(await infusion.locator('.iv-drops').textContent(),'15gtt/min');
  assert.equal(await rateState(),'match');
  await infusion.locator('.iv-set').selectOption('20');
  assert.equal(await infusion.locator('.iv-band b').textContent(),'20% · 5gtt/min');
  await infusion.locator('.iv-set').selectOption('10');
  assert(await infusion.locator('.iv-unreachable').isVisible());
  assert(!await infusion.locator('.iv-band').isVisible());
  assert.equal(await rateState(),'off');
  await infusion.locator('.iv-fix').click();
  assert(await infusion.locator('.iv-within').isVisible());
  assert(!await infusion.locator('.iv-unreachable').isVisible());
  await infusion.locator('.iv-reset').click();
  assert.equal(await infusion.locator('.iv-scaled bdi').textContent(),'4.15 to 8.3mcg/min');
  await infusion.locator('.iv-lock-bag').click();
  await infusion.locator('.iv-lock-set').click();
  assert(await infusion.locator('.iv-within').isVisible());
  assert.equal(await infusion.locator('.iv-add').textContent(),'4mg');
  assert.equal(await infusion.locator('.iv-draw').textContent(),'4mL');
  assert.equal(await infusion.locator('.iv-rate').textContent(),'6.41mcg/min');
  await infusion.locator('.iv-lock-bag').click();
  await infusion.locator('.iv-lock-set').click();
  const fixed = page.locator('#infusion-risk-magnesium');
  await fixed.evaluate(el=>{
    el.querySelector('.iv-set').value='60';
    el.querySelector('.iv-lock-set').click();
  });
  assert.equal(await fixed.locator('.iv-lock-bag,.iv-amount').count(),0);
  assert(await fixed.locator('.iv-set').isDisabled());
  assert(await fixed.locator('.iv-blocked').evaluate(el=>!el.hidden));
  assert(await fixed.locator('.iv-fix').evaluate(el=>el.hidden));
  assert.equal(await fixed.locator('.iv-alternative:not([hidden]) bdi').textContent(),'20gtt/mL');
  await fixed.locator('.iv-lock-set').evaluate(el=>el.click());
  await fixed.locator('.iv-reset').evaluate(el=>el.click());
  const input = page.locator('[data-infusion-filter]');
  await revealSection(input);
  await input.fill('calcium');
  assert(await page.locator('.infusion-guide:visible').count() >= 2);
  await input.fill('esmolol premix');
  assert.equal(await page.locator('.infusion-guide:visible').count(), 1);
  await page.locator('[data-infusion-expand]').click();
  assert(await page.locator('#infusion-risk-esmolol').evaluate(e => e.open));
  assert.match(await page.locator('#infusion-risk-esmolol').textContent(), /1\.60 to 6\.39 mg\/min/);
  await page.locator('[data-infusion-expand]').click();
  assert(!(await page.locator('#infusion-risk-esmolol').evaluate(e => e.open)));
  await input.fill('no matching medicine xyz');
  assert(await page.locator('[data-infusion-empty]').isVisible());
  assert(await page.locator('[data-infusion-expand]').isDisabled());
  // A recipe link must reveal its target even when a previous filter hid it.
  await page.evaluate(() => { location.hash = 'infusion-risk-amiodarone'; });
  await page.waitForFunction(() => document.querySelector('#infusion-risk-amiodarone').open);
  assert.equal(await input.inputValue(), '');
  const amio = page.locator('#infusion-risk-amiodarone');
  assert.match(await amio.textContent(), /Above 25 to 90 mg\/min/);
  assert.match(await page.locator('#infusion-risk-magnesium').textContent(), /800 to 2,500 mg\/min/);
  for (const width of [390, 1905, 5120]) {
    await page.setViewportSize({ width, height: 1100 });
    await amio.scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Infusion overflow at ' + width);
    assert(await amio.locator('.infusion-band :is(h3,h4)').evaluateAll(headings => headings.every(h => getComputedStyle(h).color === 'rgb(238, 232, 213)')));
    await capture(amio, 'infusion-amiodarone-' + width);
  }
  await page.setViewportSize({ width: 1905, height: 1100 });
  await visit('medications');
  assert.equal(await page.locator('.drug .med-vial').count(), 32);
  const oral = page.locator('#d-paracetamol');
  assert(await oral.locator('.dn').isVisible(), 'The first medication should open on arrival');
  assert.equal(await page.locator('.drug .dn:visible').count(), 1);
  assert.equal(await oral.locator('.dn').textContent(), 'Acetaminophen');
  assert.equal(await page.locator('.med-unavailable').count(), 0);
  assert.equal(await page.locator('.med-art-note').count(), 2);
  const ids = await page.locator('.drug').evaluateAll(cards => cards.map(card => card.id));
  assert.equal(new Set(ids).size, 32);
  assert(ids.includes('d-norepinephrine'));
  for (const id of ids) {
    const card = await selectMedication(page, id);
    if (id === 'd-hypertonic-saline-3' || id === 'd-magnesium-sulfate') {
      assert(await card.locator('.med-briefs').isVisible(), id + ': bag effects are visible');
      assert.equal(await card.locator('.iv-bag,.iv-amount').count(),0);
    }
    const vial = card.locator('.med-vial');
    await vial.scrollIntoViewIfNeeded();
    await vial.evaluate(image => image.decode());
    assert(await card.evaluate(el => {
      const body = getComputedStyle(el.querySelector('.med-text'));
      const head = getComputedStyle(el.querySelector('.med-label'));
      return parseFloat(head.fontSize) > parseFloat(body.fontSize) &&
        getComputedStyle(el).backgroundColor !== getComputedStyle(el.parentElement).backgroundColor;
    }), id + ': distinct card with clear titles');
    if (id === 'd-norepinephrine') {
      assert.equal(await card.locator('.med-amount').first().textContent(), '80mcg');
    }
    assert(await card.evaluate(card => {
      const facts = card.querySelector('.med-briefs').getBoundingClientRect();
      const details = card.querySelector('.med-details').getBoundingClientRect();
      const header = card.querySelector('header').getBoundingClientRect();
      return facts.height > 0 && header.height > 0 && facts.top >= header.bottom - 1
        && (!details.height || details.top >= facts.bottom - 1);
    }), id + ': header, medication facts and graphs must not overlap');
    if (id === 'd-paracetamol') await capture(card, 'acetaminophen-card');
  }
  const card = await selectMedication(page, 'd-magnesium-sulfate');
  for (const width of [390, 1905]) {
    await page.setViewportSize({ width, height: 1100 });
    await card.scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Medication overflow at ' + width);
    await capture(card.locator('header'), 'magnesium-card-' + width);
  }
  await visit('ventilator');
  assert.equal(await page.locator('h1').textContent(), 'Ventway Sparrow');
  assert.equal(await page.locator('.nav a[href="ventilator.html"]:visible').innerText(), 'Ventway Sparrow');
  const tips = page.locator('#ketamine-sedation-and-nystagmus');
  assert.equal(await tips.count(), 1);
  await revealSection(tips);
  assert.match(await tips.locator('..').locator('..').textContent(), /not in cardiac arrest/);
  await capture(tips.locator('..').locator('..'), 'ventilator-ketamine-tips');
  const noJS = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1440, height: 1000 } });
  await noJS.goto(pathToFileURL(resolve(root, 'docs/infusions.html')).href);
  assert.equal(await noJS.locator('.infusion-guide').count(), 18);
  assert(!(await noJS.locator('[data-infusion-controls]').isVisible()));
  await noJS.locator('#infusion-risk-calcium-chloride > summary').click();
  await noJS.locator('#infusion-risk-calcium-chloride .infusion-bands').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  console.log('Passed 18 infusion guides, 18 recipe links, cardiac vial restriction, filters, hash navigation, dose warnings, 32 images, muted labels, moved ventilator tips and no-JS access.');
} finally { await browser.close(); }
