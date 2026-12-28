import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const home = pathToFileURL(resolve(root, 'docs/index.html')).href;
const tasks = JSON.parse(await readFile(resolve(root, 'src/search_questions.json'), 'utf8'));
assert(tasks.length, 'Missing curated search questions');
const queries = tasks.flatMap(({ ask, href, aliases }) => {
  const full = ask.endsWith('?') ? ask : 'How do I ' + ask + '?';
  return [...new Set([full, ask, ...aliases])].map(query => ({ query, href }));
});
// Keep uncurated searches working when the question list changes.
queries.push(
  {query:'pressure bandage vs elastic wrap', href:'items.html#item-pressure-bandage+item-elastic-wrap'},
  {query:'bandage vs wrap', href:'items.html#item-pressure-bandage+item-elastic-wrap'},
  {query:'fentanly', href:'medications.html#d-fentanyl'},
  {query:'CPR stamina drain per minute', href:'settings.html#opt-cpr-stamina-rate'},
  {query:'CPR endurance', href:'settings.html#opt-cpr-endurance'},
  {query:'circuit disconnect', href:'troubleshooting.html#ventway-alarms'},
  {query:'TQ', href:'bleeding.html#hemorrhage-classes'}
);
const needle = 'What keybind do I press to release the IV from the catheter?';
const dose = "What is fentanyl's dose?";

async function checkRankings(page) {
  // Search updates synchronously. Exercise the real input listener in one browser
  // call and report every ranking failure together.
  const failures = await page.locator('#q').evaluate((input, cases) => {
    const results = document.getElementById('qr');
    const failures = [];
    input.focus();
    for (const { query, href } of cases) {
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const first = results.querySelector('a[href]');
      const actual = results.hidden ? null : first?.getAttribute('href');
      if (actual !== href) failures.push({ query, expected: href, actual });
    }
    return failures;
  }, queries);
  assert.deepEqual(failures, [], 'Unexpected first results at ' + page.viewportSize().width + 'px');
}

async function search(page, query, href) {
  await page.goto(home);
  const input = page.locator('.question-box #q');
  await input.fill(query);
  const first = page.locator('#qr a[href]').first();
  await first.waitFor({ state: 'visible' });
  assert.equal(await first.getAttribute('href'), href, query);
  assert.doesNotMatch(await first.innerText(), /How do I (?:How|What|When|Where|Which|Why)\b|\?\?/i, query);
  for (const item of [input, first]) {
    const box = await item.boundingBox();
    assert(box && box.x >= -1 && box.x + box.width <= page.viewportSize().width + 1,
      'Search extends past the viewport for ' + query);
  }
  return first;
}

async function checkKeyboard(page) {
  await page.goto(home);
  const input = page.locator('.question-box #q');
  await input.focus();
  const results = page.locator('#qr a[href]');
  await results.nth(1).waitFor({ state: 'visible' });
  for (const [key, item] of [['ArrowDown', results.first()], ['ArrowDown', results.nth(1)],
    ['ArrowUp', results.first()], ['ArrowUp', input]]) {
    await page.keyboard.press(key);
    assert(await item.evaluate(el => document.activeElement === el), 'Incorrect search focus after ' + key);
  }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert(await page.locator('#qr').isHidden(), 'Escape should close results');
  assert(await input.evaluate(el => document.activeElement === el), 'Escape should return to search');

  const ivLink = 'access.html#iv-step-12';
  const first = await search(page, needle, ivLink);
  await page.keyboard.press('ArrowDown');
  assert(await first.evaluate(el => document.activeElement === el));
  await page.keyboard.press('Enter');
  await page.waitForURL(new URL(ivLink, home).href);
  const control = page.locator('[data-slide][aria-labelledby="iv-step-12"] .iv-control');
  await control.waitFor({ state: 'visible' });
  assert.match(await control.innerText(), /MMB\s*Middle click/i);

  const doseLink = 'medications.html#d-fentanyl';
  await search(page, dose, doseLink);
  await page.keyboard.press('Enter');
  await page.waitForURL(new URL(doseLink, home).href);
  const answer = page.locator('#d-fentanyl .med-indication .med-dose-row .med-amount').first();
  await answer.waitFor({ state: 'visible' });
  assert.equal(await answer.textContent(), '1mcg/kg');
  assert(await page.locator('#d-fentanyl-lozenge').isHidden());
}

async function checkPair(page, query, left, right) {
  const href = 'medications.html#' + left + '+' + right;
  const link = await search(page, query, href);
  await link.click();
  await page.waitForURL(new URL(href, home).href);
  for (const [side, id] of [['left', left], ['right', right]]) {
    const picker = page.locator('button[data-compare-' + side + ']');
    await picker.waitFor({ state: 'visible' });
    assert.equal(await picker.getAttribute('value'), id, query);
    assert(await page.locator('#' + id + ' .dn').isVisible(), query);
  }
  assert.equal(await page.locator('.drug:visible').count(), 2, query);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
try {
  const animated = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await animated.clock.install();
  await animated.goto(home);
  await animated.evaluate(() => document.fonts.ready);
  const prompt = animated.locator('.question-prompt .live-letters');
  assert.equal(await prompt.textContent(), 'How do I ____?');
  for (const [i, text] of ['How do I place an IV?', dose, needle].entries()) {
    await animated.clock.fastForward(i ? 3000 : 1200);
    assert.equal(await prompt.textContent(), text);
    assert(await prompt.evaluate(el => el.offsetWidth <= el.closest('.question-prompt').clientWidth));
  }
  await animated.locator('.question-go').click();
  await animated.waitForURL(new URL('access.html#iv-step-12', home).href);
  const outline = animated.locator('#sbList .nav-topic');
  const opened = animated.locator('#sbList .nav-topic[open]');
  const count = await opened.count();
  assert.equal(count, await outline.count(), 'All skill headings are available on entry');
  await outline.first().locator('summary').click();
  assert.equal(await opened.count(), count - 1, 'Closing one guide topic leaves the rest open');
  await outline.first().locator('summary').click();
  assert.equal(await opened.count(), count, 'Guide topics expand independently');
  await animated.close();
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(home);
    await checkRankings(page);
    await checkKeyboard(page);
    await checkPair(page, 'Compare ketamine and propofol', 'd-ketamine', 'd-propofol');
    await checkPair(page, 'Morphine vs fentanyl', 'd-morphine', 'd-fentanyl');
    assert.deepEqual(errors, [], 'Search page errors at ' + width + 'px');
    await page.close();
    console.log(width + 'px checked ' + queries.length + ' search phrases, keyboard controls, answers and comparisons');
  }
} finally {
  await browser.close();
}
