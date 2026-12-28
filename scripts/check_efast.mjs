import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const docs = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1440,height:960}, reducedMotion:'reduce'});
  page.on('pageerror', error => errors.push(error.message));
  const box = page.locator('.efast-guide');
  const canvas = box.locator('canvas');
  const example = box.locator('.efast-example');
  const view = box.locator('#efast-view');
  const position = box.locator('.efast-position');
  const note = box.locator('#efast-finding');
  const angle = box.locator('#efast-angle');
  const play = box.locator('.efast-play');
  const pixels = () => canvas.evaluate(el => el.toDataURL());
  const changes = async () => {
    const initial = await pixels();
    await page.waitForFunction(image => document.querySelector('.efast-guide canvas').toDataURL() !== image,
      initial, {timeout:4000});
  };
  const stationary = async () => {
    const initial = await pixels();
    await page.waitForTimeout(300);
    assert.ok(initial === await pixels(), 'A paused or hidden scan still rendered');
  };
  await page.goto(docs.href);
  assert.equal(await box.isVisible(), false);
  assert.equal(await page.evaluate(() => typeof window.USRender), 'undefined');
  await page.goto(docs.href + '#efast');
  await canvas.waitFor();
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const ctx = document.querySelector('.efast-guide canvas').getContext('2d');
    return ctx.getImageData(100,100,200,200).data.some((value, i) => i % 4 === 0 && value > 60);
  });
  assert.equal(await play.getAttribute('data-playing'), 'false');
  assert.equal(await box.locator('ol.fact-list li').count(), 4);
  assert.equal(await box.locator('.game-action').textContent(), 'Scan Chest (Ultrasound)');
  assert.equal(await box.locator('.mouse-key svg').count(), 1);
  assert.equal(await example.locator('option').count(), 5);
  assert.equal(await view.locator('option').count(), 5);
  await stationary();
  const normal = await pixels();
  await angle.press('ArrowRight');
  assert.equal(await angle.inputValue(), '15');
  assert.equal(await angle.getAttribute('aria-valuetext'), '15°');
  assert.ok(normal !== await pixels(), 'Rotating a paused probe must still change the view');

  await angle.dispatchEvent('wheel', {deltaY:100});
  assert.equal(await angle.inputValue(), '0');
  await angle.press('ArrowLeft');
  assert.equal(await angle.inputValue(), '-15');

  await example.selectOption('air');
  assert.equal(await angle.inputValue(), '0');
  assert.match(await note.textContent(), /Air between/);
  await view.selectOption('left');
  assert.match(await position.textContent(), /left side/);
  assert.match(await note.textContent(), /slides with each breath/);
  await example.selectOption('blood');
  assert.equal(await view.inputValue(), 'rightBase');
  assert.match(await note.textContent(), /dark pocket/);
  const blood = await pixels();
  await view.selectOption('leftBase');
  assert.ok(blood !== await pixels());
  assert.match(await note.textContent(), /no pocket/);
  await example.selectOption('apnea');
  assert.equal(await view.inputValue(), 'right');
  assert.match(await note.textContent(), /pulses with the heartbeat/);
  await example.selectOption('arrest');
  assert.equal(await view.inputValue(), 'heart');
  assert.match(await position.textContent(), /midline/);
  await example.selectOption('normal');
  assert.equal(await view.inputValue(), 'heart');
  assert.match(await note.textContent(), /beating heart/);

  await play.click();
  await changes();
  await page.locator('.zone-tabs a[href="#torso-zones"]').click();
  await box.waitFor({state:'hidden'});
  await page.waitForTimeout(150);
  await stationary();
  await page.locator('.zone-tabs a[href="#efast"]').click();
  await canvas.scrollIntoViewIfNeeded();
  await changes();
  await play.click();
  await stationary();

  for (const width of [320,390,820,1200,1440,1920]) {
    await page.setViewportSize({width,height:width < 500 ? 740 : 970});
    const size = await canvas.boundingBox();
    assert.ok(Math.abs(size.width - size.height) < 1, 'Scan must stay square at ' + width);
    assert.ok(await box.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Overflow at ' + width);
  }
  const localized = docs.href + '?wiki-language=de#efast';
  await page.goto(localized);
  await page.evaluate(() => window.WikiLanguage.ready);
  assert.equal(await example.locator('option:checked').textContent(), 'Normale Atmung');
  await example.selectOption('air');
  await page.waitForFunction(() => document.querySelector('#efast-finding').textContent.includes('Brustwand'));
  assert.match(await box.locator('ol li').nth(3).textContent(), /Beende den Scan/);
  assert.deepEqual(errors, []);
  console.log('eFAST panel, scan cases, controls, pause, translations and layout passed.');
} finally {
  await browser.close();
}
