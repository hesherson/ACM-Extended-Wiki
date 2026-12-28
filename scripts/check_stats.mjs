import {revealSection} from './reader.mjs';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const docs = resolve(import.meta.dirname, '../docs');
const guide = file => pathToFileURL(resolve(docs, file + '.html')).href;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });

async function checkMaster(page, enabled) {
  const button = page.locator('.side button#statsToggle');
  assert.equal(await button.getAttribute('aria-pressed'), String(enabled), page.url() + ' button state');
  assert.equal(await page.locator('html.show-stats').count(), Number(enabled), page.url() + ' page state');
  if (!enabled) {
    assert.equal(await page.locator('.nerd-stats:visible, [data-extra-stats]:visible').count(), 0,
      page.url() + ' leaked optional stats while switched off');
  }
}

async function checkTalk(icon, reduced) {
  // Sample both clicks in one frame so a slow runner cannot miss the animation.
  const result = await icon.evaluate(img => {
    const button = img.closest('button');
    const bubble = button.querySelector('.nerd-speech');
    const visible = () => {
      for (const a of bubble.getAnimations()) if (a.transitionProperty === 'opacity') a.finish();
      const style = getComputedStyle(bubble);
      return style.visibility === 'visible' && style.opacity === '1';
    };
    const talk = () => img.getAnimations().filter(a => a.animationName === 'nerd-talk');
    button.click();
    const runs = talk().map(({effect}) => {
      const {duration, iterations} = effect.getTiming();
      const frames = effect.getKeyframes();
      const moves = ['translate','rotate','scale'].every(key => new Set(frames.map(f => f[key])).size > 1);
      return {duration, iterations, moves};
    });
    const speaking = visible();
    if (speaking) {
      const rect = bubble.getBoundingClientRect();
      const sidebar = button.closest('.side').getBoundingClientRect();
      if (rect.left < sidebar.left - 1 || rect.right > sidebar.right + 1 ||
          bubble.scrollWidth > bubble.clientWidth + 1) throw new Error('St. Miner speech is clipped');
    }
    button.click();
    return {runs, afterOff:talk().length, speaking, afterOffVisible:visible()};
  });
  assert.deepEqual(result, {runs:reduced ? [] : [{duration:1200, iterations:1, moves:true}],
    afterOff:0, speaking:!reduced, afterOffVisible:false});
}

async function toggle(page, enabled, checkHover = false) {
  await checkMaster(page, !enabled);
  const drawer = page.locator('#navBtn');
  const button = page.locator('#statsToggle');
  const icon = button.locator('img');
  if (await drawer.isVisible() && await drawer.getAttribute('aria-expanded') === 'false') await drawer.click();
  await button.scrollIntoViewIfNeeded();
  assert(await icon.isVisible(), 'Stats icon missing from sidebar');
  if (checkHover) {
    const speech = button.locator('.nerd-speech');
    assert.equal(await speech.textContent(), 'well ackchyually...');
    assert.equal(await speech.getAttribute('aria-hidden'), 'true');
    await icon.evaluate(img => img.decode());
    assert.equal(await icon.getAttribute('title'), 'St. Miner');
    assert.equal(await button.getAttribute('title'), null);
    assert.equal(await button.locator('[role="tooltip"]').count(), 0);
    await icon.hover();
    assert(await speech.isHidden(), 'Hover should only show the native image tooltip');
    await page.waitForFunction(() => {
      const tilt = new DOMMatrix(getComputedStyle(document.querySelector('#statsToggle img')).transform);
      return Math.abs(tilt.m12) > .04 && Math.abs(tilt.m12) < .25;
    }, null, { timeout: 2000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await icon.evaluate(img => getComputedStyle(img).transform), 'none', 'Reduced motion stops the tilt');
    await checkTalk(icon, true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await checkTalk(icon, false);
  }
  await button.click();
  await checkMaster(page, enabled);
  if (checkHover) {
    assert.equal(await page.getByRole('button', {name:'Stats for Nerds', exact:true}).count(), 1);
    await button.locator('.nerd-speech').waitFor({state:'hidden',timeout:3500});
  }
  await page.waitForFunction(on => {
    const filter = getComputedStyle(document.querySelector('#statsToggle img')).filter;
    const gray = filter.match(/grayscale\(([\d.]+)(%?)\)/);
    const amount = gray ? Number(gray[1]) / (gray[2] ? 100 : 1) : 0;
    return on ? amount === 0 : amount > 0;
  }, enabled, { timeout: 2000 });
  if (await drawer.getAttribute('aria-expanded') === 'true') await page.keyboard.press('Escape');
}

async function checkChart(details, chart) {
  const figure = details.locator('figure.physiology-chart[data-chart="' + chart + '"]');
  const slider = figure.locator('input[type="range"]');
  const output = figure.locator('.chart-readout');
  assert(await slider.isVisible(), chart + ' slider missing');
  assert(await output.isVisible(), chart + ' live readout missing');
  const pressure = chart === 'pressure-bleeding';
  const samples = pressure ? [35, 70, 105, 150] : [0, 20, 35, 45];
  let last;
  for (const x of samples) {
    await slider.fill(String(x));
    assert.equal(Number(await slider.inputValue()), x, chart + ' slider value');
    const text = await output.innerText();
    assert.notEqual(text, last, chart + ' readout did not change at ' + x);
    last = text;
    const expected = await figure.evaluate((el, value) =>
      window.ACMEWiki.chartValues(el.dataset.chart, value), x);
    assert(expected?.length, chart + ' has no values at ' + x);
    // Ignore digits in series labels such as HR 75 and PEEP 15.
    const values = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(%|×|mmHg)/g)].map(m => Number(m[1]));
    assert.deepEqual(values, [x, ...expected.map(v => Number(v.toFixed(pressure ? 2 : 1)))], chart + ' at ' + x + ': ' + text);
  }
}

async function checkStats(page, id, chart) {
  const details = page.locator('details.nerd-stats#' + id);
  await revealSection(details);
  assert(await details.isVisible(), id + ' missing with stats on');
  assert(await details.evaluate(el => el.open), id + ' should open automatically');
  assert.equal(await details.locator('img').count(), 0, id + ' duplicates the master image');
  const title = await details.getAttribute('data-stats-title');
  assert(title && (await details.innerText()).toLowerCase().includes(title.toLowerCase()), id + ' missing inline title');
  assert.equal(await details.locator('.physiology-chart').count(), chart ? 1 : 0, id + ' chart count');
  if (chart) await checkChart(details, chart);
  else assert(await details.locator('table:visible').count() >= 2, id + ' fluid comparison tables missing');

  assert.equal(await details.locator('a[href*="github.com"]').count(), 0, id + ' must keep sources on the page');
  const snippets = details.locator('details.nerd-code');
  assert(await snippets.count() > 0, id + ' missing inline source');
  for (const snippet of await snippets.all()) {
    assert.equal(await snippet.evaluate(el => el.open), false, id + ' source should start collapsed');
    await snippet.locator(':scope > summary').click();
    const labels = snippet.locator('.stats-source');
    const blocks = snippet.locator('pre code');
    assert(await labels.count() > 0, id + ' missing local source labels');
    assert.equal(await labels.count(), await blocks.count(), id + ' expected one label per code block');
    for (const [i, label] of (await labels.all()).entries()) {
      await label.waitFor({ state:'visible', timeout:3000 });
      assert(await label.isVisible(), id + ' hidden source label');
      const location = await label.innerText();
      assert.match(location, /[\w.]+\.sqf\b/i, id + ' missing SQF filename');
      assert.match(location, /\b(?:lines?\s*|L)?\d+\s*(?:to|[-–])\s*L?\d+\b/i, id + ' missing line range');
      assert(await blocks.nth(i).isVisible(), id + ' source not revealed');
    }
    const source = (await blocks.allTextContents()).join('\n').trim();
    assert(source.length >= 40 && /\b_[a-z]\w*/i.test(source) && /[=;]|\b(?:call|then|params|linearConversion)\b/.test(source),
      id + ' should show the SQF calculation');
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' overflows viewport');
}

async function checkOptional(page, file, selector, enabled) {
  await page.goto(guide(file));
  await checkMaster(page, enabled);
  if (file === 'medications') {
    // On phones the medication directory covers the card until a drug is selected.
    await page.locator('.med-index a[href="#d-paracetamol"]').click();
    if (page.viewportSize().width < 1200) await page.locator('.med-index').waitFor({state:'hidden'});
    // Open the normal timing disclosure so it cannot mask a broken stats switch.
    const timing = page.locator('#d-paracetamol details.med-timing');
    if (await timing.count() && !await timing.evaluate(el => el.open)) await timing.locator('summary').click();
  }
  const charts = page.locator(selector);
  assert(await charts.count() > 0, file + ' missing chart');
  for (const chart of await charts.all()) {
    if (file !== 'medications') await revealSection(chart);
    assert(await chart.evaluate(el => !!el.closest('[data-extra-stats]')), file + ' missing stats gate');
    await chart.waitFor({state:enabled?'visible':'hidden',timeout:3500});
    assert.equal(await chart.isVisible(), enabled, file + ' chart on navigation');
  }
  await toggle(page, !enabled);
  for (const chart of await charts.all()) {
    if (file !== 'medications') await revealSection(chart);
    assert.equal(await chart.isVisible(), !enabled, file + ' chart after toggle');
  }
}

try {
  for (const file of readdirSync(docs).filter(name => name.endsWith('.html'))) {
    const markup = readFileSync(resolve(docs, file), 'utf8');
    assert.equal((markup.match(/<button\b[^>]*\bid=["']statsToggle["']/g) || []).length, 1, file + ' master toggle count');
  }
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
    await page.goto(guide('shock'));
    await toggle(page, true, true);
    await checkStats(page, 'stats-blood-loss', 'hemorrhage-delivery');
    await checkStats(page, 'stats-pressure', 'pressure-bleeding');

    await page.goto(guide('oxygen'));
    await checkMaster(page, true);
    assert.equal(await page.locator('#statsToggle img').evaluate(img =>
      img.getAnimations().some(a => a.animationName === 'nerd-talk')), false, 'Restoring a saved preference must stay still');
    assert(await page.locator('#statsToggle .nerd-speech').isHidden(), 'Restoring a saved preference must not show speech');
    await checkStats(page, 'stats-fluids');
    await checkStats(page, 'stats-ventilation', 'ppv-delivery');
    await toggle(page, false);
    await page.reload();
    await checkMaster(page, false);

    await checkOptional(page, 'access', 'figure:has(#gauge-title)', false);
    await checkOptional(page, 'fluids', 'figure:has(#fluid-graph-title)', true);
    await checkOptional(page, 'flight', '.physiology-chart', false);
    await checkOptional(page, 'medications', '#d-paracetamol .med-plot', true);

    for (const [file, selector] of [
      ['circulation', '.rhythm-monitor .rhythm-trace'],
      ['monitors', '.tp-screen iframe'],
      ['ventilator', '.vw-guide .vw-stage']
    ]) {
      await page.goto(guide(file));
      await checkMaster(page, false);
      await revealSection(page.locator(selector).first());
      assert(await page.locator(selector).first().isVisible(), file + ' essential display hidden with stats off');
    }
    await page.goto(guide('shock') + '#stats-pressure');
    await page.locator('#stats-pressure figure[data-chart="pressure-bleeding"]').waitFor({ state: 'visible' });
    await checkMaster(page, true);
    await checkStats(page, 'stats-pressure', 'pressure-bleeding');
    await toggle(page, false);
    assert.deepEqual(errors, [], 'Stats errors at ' + width + 'px');
    await page.close();
    console.log(width + 'px checked master stats, charts, source links, persistence, direct navigation and essential displays');
  }
} finally {
  await browser.close();
}
