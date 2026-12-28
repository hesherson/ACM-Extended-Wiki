import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const docs = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce',hasTouch:true});
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7500);
  const guide = page.locator('.tp-guide');
  const frame = guide.frameLocator('iframe');
  const picker = guide.locator('.tour-heading select');
  const play = guide.locator('.tour-play');
  const ready = () => page.waitForSelector('.tp-guide[data-guided=true][data-power=on][data-pending=false]');
  const lesson = () => guide.evaluate(box => ({
    index:box.querySelector('.tour-heading select').selectedIndex,
    heading:box.querySelector('.tp-name').textContent,
    note:box.querySelector('.tp-note').textContent,
    count:box.querySelector('.tp-count').textContent
  }));

  async function leaveTour(saved) {
    await page.locator('.lesson-next:visible').click();
    await guide.waitFor({state:'hidden'});
    assert.equal(await guide.getAttribute('data-playing'),'false');
    await page.goBack();
    await guide.waitFor();
    assert.deepEqual(await lesson(),saved);
    assert.equal(await guide.getAttribute('data-playing'),'false');
  }
  async function begin(title) {
    await page.mouse.move(0,0);
    await picker.selectOption({label:title});
    await ready();
    await guide.locator('.tp-target').waitFor();
    const saved = await lesson();
    assert.equal(saved.heading,title);
    await play.click();
    assert.equal(await guide.getAttribute('data-playing'),'true');
    return saved;
  }
  async function paused() {
    await page.waitForSelector('.tp-guide[data-playing=false][data-guided=false]');
    assert(await play.isVisible(), 'Play must remain available while exploring');
    assert.match(await play.getAttribute('data-resume'), /^\d+ \/ \d+$/);
    assert.equal(await guide.locator('[data-mode="explore"]').getAttribute('aria-pressed'),'true');
  }
  async function resume(saved, control) {
    await paused();
    await play.click();
    await ready();
    await guide.locator('.tp-target').waitFor();
    // A delayed report from the last iframe click must not replace the lesson.
    await page.waitForTimeout(250);
    assert.equal(await guide.getAttribute('data-playing'),'true');
    assert.deepEqual(await lesson(),saved,'Resume the original instructions and position');
    const outline = await guide.locator('.tp-target').boundingBox();
    const bounds = await control.boundingBox();
    assert(outline && bounds, saved.heading+' must show the original device and outline');
    for (const prop of ['x','y','width','height']) {
      assert(Math.abs(outline[prop]-bounds[prop])<2, saved.heading+' outline '+prop);
    }
  }

  await page.goto(new URL('monitors.html',docs).href);
  const pro = await begin('Main menu');
  await frame.getByText('ECG',{exact:true}).first().click();
  await paused();
  await frame.locator('[aria-label="Next menu page"]').waitFor();
  await guide.locator('[data-key="home"]').click();
  await frame.locator('.cuff-button').waitFor();
  await resume(pro,frame.locator('.menu-row').first());
  await play.click();

  await page.setViewportSize({width:390,height:844});
  await guide.locator('[data-unit="ls"]').tap();
  const ls = await begin('Energy');
  await frame.locator('.ls-soft-label').nth(4).tap();
  await paused();
  await frame.locator('.ls-menu-row').nth(3).locator('button').first().tap();
  await resume(ls,frame.locator('.ls-energy-rocker'));
  await leaveTour(ls);

  await page.setViewportSize({width:1440,height:970});
  await page.goto(new URL('ventilator.html',docs).href);
  const live = await begin('Live readings');
  const rate = guide.locator('[data-vw="bpm"]');
  // Consume part of the stop before leaving it. A fresh reading interval
  // on either return would delay the next step by more than two seconds.
  const interval = Math.min(12000,Math.max(5000,1600 + 49*live.note.length));
  await page.waitForTimeout(2300);
  await rate.hover();
  await page.mouse.wheel(0,100);
  await paused();
  await guide.locator('[data-vw="vt"].vw-active').waitFor();
  await guide.locator('[data-dial="0"]').click();
  assert.equal(await guide.getAttribute('data-editing'),'vt');
  await guide.locator('[data-view-btn="rear"]').click();
  assert.equal(await guide.getAttribute('data-view'),'rear');
  await resume(live,rate);
  // A keyboard shortcut during playback must also suspend the lesson.
  await page.keyboard.press('f');
  await paused();
  assert.equal(await guide.getAttribute('data-view'),'rear');
  const returning = Date.now();
  await resume(live,rate);
  await page.waitForFunction(index => document.querySelector('#vw-index').selectedIndex === index+1, live.index, {timeout:15000});
  const elapsed = Date.now() - returning;
  assert(elapsed < interval - 1100 && elapsed > interval - 4100,
    'The tour should use the remaining reading time. Resumed for '+elapsed+'ms of '+interval+'ms.');
  // Changing the circuit may reset the simulated ventilator. It must not
  // move the lesson or make Play disappear.
  const step = await lesson();
  await guide.locator('#vw-circuit').selectOption('mask');
  await paused();
  await play.click();
  await ready();
  assert.deepEqual(await lesson(),step);
  await leaveTour(step);
  assert.deepEqual(errors,[]);
  console.log('Tempus Pro, Tempus LS and Ventway resumed the paused step after manual exploration.');
} finally {
  await browser.close();
}
