import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const docs = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'reduce'});
  page.on('pageerror', error => errors.push(error.message));
  const box = page.locator('.tp-guide');
  const play = box.locator('.tour-play');
  const index = box.locator('.tour-heading select');
  const mute = box.locator('.device-mute');
  const slider = box.locator('.device-volume input');
  const waitReady = () => page.waitForSelector('.tp-guide[data-power=on][data-pending=false]',{timeout:22000});
  const playing = () => box.getAttribute('data-playing');
  const position = () => index.evaluate(el => el.selectedIndex);
  for (const file of ['monitors','ventilator']) {
    await page.goto(new URL(file+'.html',docs).href);
    await page.evaluate(() => window.WikiLanguage.ready);
    await box.locator('.tp-target').waitFor();
    assert.equal(await slider.inputValue(),'15');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await slider.inputValue(),'16');
    await mute.click();
    assert.equal(await slider.inputValue(),'0');
    await mute.click();
    assert.equal(await slider.inputValue(),'16');
    await play.click();
    assert.equal(await playing(),'true');
    assert.equal(await play.textContent(),'Pause');
    await waitReady();
    const start = await position();
    await page.waitForFunction(first => document.querySelector('.tour-heading select').selectedIndex === first+1, start, {timeout:15000});
    await waitReady();
    await box.locator('.tp-target').waitFor();
    assert.equal(await playing(),'true');
    await mute.click();
    assert.equal(await playing(),'true');
    await play.click();
    assert.equal(await playing(),'false');
    assert.equal(await play.textContent(),'Play');
    await play.click();
    await index.selectOption({index:3});
    assert.equal(await playing(),'false');
    assert.equal(await position(),3);
    await index.selectOption({index:await index.locator('option').count()-1});
    await waitReady();
    await play.click();
    assert.equal(await playing(),'true');
    assert.equal(await position(),0);
    await play.click();
    await box.locator('[data-mode="explore"]').click();
    assert(await play.isHidden());
    assert.equal(await playing(),'false');
    console.log(file, 'Play, pause, automatic progress, replay, manual navigation and mute passed');
  }

  await page.goto(new URL('iv-sets.html#field-hospital', docs).href);
  const photo = page.locator('#field-hospital img');
  await photo.evaluate(image => image.decode());
  assert.equal(await photo.evaluate(i => i.naturalWidth),1920);
  await page.goto(new URL('airway.html#tube-depth', docs).href);
  await page.locator('#navBtn').click();
  const depth = page.locator('.skill-links a[href="#tube-depth"]');
  assert(await depth.isVisible(), 'A bookmarked skill reveals its branch on a phone');
  const steps = page.locator('main .sec ol.fact-list>li');
  assert(await steps.count()>0);
  assert(await steps.evaluateAll(rows=>rows.every(row=>parseFloat(getComputedStyle(row,'::before').borderInlineStartWidth)>0)),
    'Each procedure step should have a triangle');
  assert(await page.locator('main .game-action').evaluateAll(labels=>labels.every(label=>
    !/[\[\]]/.test(label.textContent) && parseFloat(getComputedStyle(label).fontSize)>parseFloat(getComputedStyle(label.parentElement).fontSize))));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
