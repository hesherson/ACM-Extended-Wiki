import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const folder = process.argv[2] || resolve(import.meta.dirname, '..', 'docs');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const page = await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'});
const errors = [];
page.on('pageerror', err => errors.push(err.message));
page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
page.setDefaultTimeout(6500);
const box = page.locator('.tp-guide'), menu = page.locator('#tp-index');
const ready = () => page.waitForSelector('.tp-guide[data-pending=false]');
const current = () => page.frames().find(f => /tempus\/(pro|ls).html$/.test(f.url()));
const until = async text => page.waitForFunction(t => document.querySelector('.tp-name').textContent === t, text);
const target = box.locator('.tp-target'), line = box.locator('.tp-line');
async function unmarked(label) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert(!await target.isVisible(),label+' unexpected outline');
  assert(!await line.isVisible(),label+' unexpected pointer');
}
async function leave(label) {
  await page.mouse.move(5,5);
  await target.waitFor({state:'hidden'});
  await unmarked(label);
}
async function aligned(control,label) {
  await Promise.all([target.waitFor(),line.waitFor()]);
  const pin = await target.boundingBox(), hit = await control.boundingBox();
  const grid = await box.locator('.tp-grid').boundingBox();
  assert(pin && pin.width > 0 && pin.height > 0 && pin.x >= grid.x-1 && pin.y >= grid.y-1 &&
    pin.x+pin.width <= grid.x+grid.width+1 && pin.y+pin.height <= grid.y+grid.height+1,label+' callout in grid');
  for (const prop of ['x','y','width','height']) {
    assert(Math.abs(pin[prop]-hit[prop]) < 2,label+' callout '+prop);
  }
  const dot = await line.locator('circle').boundingBox();
  assert(dot && Math.abs(dot.x+dot.width/2 - hit.x-hit.width) < 2 &&
    Math.abs(dot.y+dot.height/2 - hit.y-hit.height/2) < 2,label+' pointer endpoint');
}
async function checkMotion() {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const first = await box.evaluate(async guide => {
    const key = name => guide.querySelector('[data-key="'+name+'"]');
    const mark = guide.querySelector('.tp-target'), line = guide.querySelector('.tp-line');
    const hover = async name => {
      key(name).dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse'}));
      await new Promise(requestAnimationFrame);
    };
    await hover('home');
    const opacity = Number(getComputedStyle(mark).opacity);
    const synced = opacity === Number(getComputedStyle(line).opacity);
    await hover('main');
    // A change of target must not jump to the next key in the first frame.
    return {opacity,synced,drift:Math.abs(mark.getBoundingClientRect().left - key('home').getBoundingClientRect().left)};
  });
  assert(first.opacity < 1 && first.synced && first.drift < 1, 'Fade and retarget the Tempus outline and leader together');
  await page.waitForFunction(() => {
    const outline = document.querySelector('.tp-target');
    const button = document.querySelector('.tp-guide [data-key=main]');
    return outline.style.opacity === '1' &&
      Math.abs(outline.getBoundingClientRect().left-button.getBoundingClientRect().left) < 1;
  });
  await aligned(box.locator('[data-key=main]'),'Tempus animated key');
  await box.dispatchEvent('pointerleave');
  await target.waitFor({state:'hidden'});
  await page.emulateMedia({reducedMotion:'reduce'});
}
// Wait beyond the delayed frame click report and hover preview.
async function afterClick(label) {
  await page.waitForTimeout(275);
  await unmarked(label+' click');
}
async function stop(name) {
  await menu.selectOption({label:name});
  await ready();
  assert.equal(await box.getAttribute('data-missing'),'',name);
  await Promise.all([target.waitFor(),line.waitFor()]);
  const point = await target.boundingBox();
  const panel = await box.locator('.tp-device').boundingBox();
  assert(point && point.width > 1 && point.height > 1 &&
      point.x >= panel.x-1 && point.y >= panel.y-1 &&
      point.x+point.width <= panel.x+panel.width+1 && point.y+point.height <= panel.y+panel.height+1,
      name + ': the guide should outline its target inside the monitor');
}
async function blank(name) {
  const frame = await page.locator('.tp-screen iframe').boundingBox();
  // Pro has a gap at the left end of its status bar. LS has open trace space.
  await page.mouse.move(frame.x+frame.width*.12,frame.y+frame.height*(name === 'LS' ? 0.40 : 0.03));
  await page.waitForTimeout(275);
  await unmarked(name+' blank area');
}
async function checkDevice(name, count, ratio) {
  await ready();
  const topics = await page.locator('#tp-index option').allTextContents();
  assert.equal(topics.length,count);
  await page.mouse.move(5,5);
  for (const title of topics) {
    await stop(title);
    const copy = await current().locator('body').innerText();
    assert(!/[\u2190-\u21ff\u27f0-\u27ff]|\w[-\u2010-\u2014]\w/.test(copy), title+' '+copy.match(/.{0,18}[\w][-\u2010-\u2014]\w.{0,18}/)?.[0]);
  }
  await stop(topics[0]);
  const first = current().locator(name === 'LS' ? '.ls-soft-label:nth-child(5)' : '.wave-settings-target').first();
  await aligned(first,name+' first stop');
  const other = current().locator(name === 'LS' ? '.ls-soft-label:nth-child(3)' : '.cuff-button').first();
  await other.hover();
  await page.waitForTimeout(90);
  await aligned(other,name+' temporary preview');
  await page.mouse.move(5,5);
  await page.waitForTimeout(90);
  await aligned(first,name+' restored after hover');
  await box.locator('[data-mode=explore]').click();
  for (const width of [1440,980,720,390,320,1440]) {
    await page.setViewportSize({width,height:1050});
    await page.waitForTimeout(240);
    const visible = await page.locator('.tp-screen').boundingBox();
    const frame = await page.locator('.tp-screen iframe').boundingBox();
    assert(Math.abs(frame.height - frame.width / ratio) <= .51, name+' iframe '+width);
    const screen = await current().locator(name === 'LS' ? '.ls-device' : '.tempus-screen').boundingBox();
    const targetRatio = name === 'LS' ? 960/848 : 4/3;
    assert(Math.abs(screen.width/screen.height - targetRatio) < .001,
      name+' trace ratio '+width+' '+JSON.stringify(screen));
    assert(Math.abs(visible.width - frame.width) < 1 && Math.abs(visible.height - frame.height) < 1, name+' '+width);
    await unmarked(name+' resize '+width);
    const control = current().locator(name === 'LS' ? '.ls-soft-label:nth-child(5)' : '.wave-settings-target').first();
    await control.hover();
    await aligned(control,name+' hover '+width);
    await leave(name+' leave '+width);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),name+' overflow '+width);
  }
  await blank(name);
  console.log(name,topics.length,'stops and six viewport checks passed');
}
async function checkDeviceAudio() {
  await page.evaluate(() => {
    window.testSounds = [];
    const play = WikiDeviceAudio.play;
    WikiDeviceAudio.play = (src, options) => {
      const audio = play(src, options);
      window.testSounds.push(audio);
      return audio;
    };
  });
  await stop('Charge and shock');
  await current().locator('.ls-charge').click();
  await page.waitForFunction(() => testSounds.some(a => a.src.endsWith('aed_charging.wav') && a.currentTime > 0));
  assert.equal(await page.evaluate(()=>testSounds.at(-1).volume),.15);
  await box.locator('.device-mute').click();
  assert.equal(await page.evaluate(()=>testSounds.at(-1).volume),0);
  await box.locator('.device-mute').click();
  assert.equal(await page.evaluate(()=>testSounds.at(-1).volume),.15);
  await page.waitForFunction(()=>testSounds.some(a=>a.loop && a.src.endsWith('aed_alarm.wav') && !a.paused));
  await stop('Metronome');
  assert(await page.evaluate(()=>testSounds.every(a=>a.paused)), 'The previous alarm must stop on a new stop');
  await current().locator('.ls-menu-row').first().locator('button').first().click();
  await page.waitForFunction(()=>testSounds.filter(a => a.src.endsWith('aed_cprtick.wav')).length >= 2);
  await stop('LS controls');
}
async function checkPower(name) {
  await ready();
  const pro = name === 'Pro';
  const frame = current();
  const power = pro ? box.locator('[data-key=power]') : frame.locator('.ls-power');
  await until('Power');
  await aligned(power,name+' power');
  assert.equal(await box.getAttribute('data-power'),'off');
  assert.equal(await box.locator('.device-volume input').inputValue(),'15');
  const play = box.locator('.tour-play');
  await play.click();
  await box.locator('[data-step="1"]').waitFor();
  await page.waitForSelector('.tp-guide[data-holding=true]');
  await play.click();
  await page.waitForSelector('.tp-guide[data-power=off][data-holding=false]');
  await power.hover();
  await page.mouse.down();
  await page.waitForTimeout(250);
  await page.mouse.up();
  await page.waitForSelector('.tp-guide[data-power=off][data-holding=false]');
  if (pro) {
    await power.hover();
    await page.mouse.down();
    await page.waitForTimeout(2150);
    await frame.locator('.startup-powered-off').waitFor();
    await frame.locator('.startup-backlight').waitFor();
    await page.mouse.up();
    await frame.locator('.startup-splash').waitFor();
    await frame.locator('.startup-selftest').waitFor();
    await frame.locator('.startup-new-later').waitFor({timeout:8000});
    await until('New patient');
    await aligned(frame.locator('.startup-new-later'),'Pro admission');
    await frame.locator('.startup-new-later').click();
  } else {
    await play.click();
    await until('Tempus LS self test');
    await aligned(frame.locator('.ls-display-mount'),'LS boot');
  }
  await page.waitForSelector('.tp-guide[data-power=on][data-pending=false]');
  await until(pro ? 'Live readings' : 'LS controls');
  if (!pro) {
    await page.waitForFunction(()=>document.querySelector('#tp-index').selectedIndex === 1,null,{timeout:14000});
    await until('Energy');
    await play.click();
    await power.focus();
    await page.keyboard.down('Enter');
    await page.waitForSelector('.tp-guide[data-power=off]');
    await page.keyboard.up('Enter');
    await until('Power');
  }
}
try {
  await page.goto(pathToFileURL(resolve(folder,'monitors.html')).href+'#tempus-tour');
  await checkPower('Pro');
  await checkDevice('Pro',47,4/3);
  await checkMotion();
  let frame = current();
  const spo2 = frame.locator('[aria-label="SpO2 settings"]');
  await spo2.hover(); await until('Pulse oximeter');
  await aligned(spo2,'Pro SpO2');
  await blank('Pro'); await until('Choose a control');
  assert(await frame.locator('.cuff-button').isVisible(), 'Hover opened settings');
  await leave('Pro SpO2'); await until('Choose a control');
  await spo2.click(); await frame.locator('[aria-label="Large pleth waveform"]').waitFor();
  await afterClick('Pro SpO2');
  await leave('Pro settings');
  const home = page.locator('[data-key=home]'), main = page.locator('[data-key=main]');
  await home.click();
  await frame.locator('.cuff-button').waitFor();
  await afterClick('Pro Home');
  await leave('Pro Home');
  await page.locator('[data-mode=explore]').click();
  await main.hover(); await until('Main menu');
  await aligned(main,'Pro external key');
  await leave('Pro external key');
  await until('Choose a control');
  await home.focus();
  await page.keyboard.press('Tab');
  assert(await main.evaluate(el=>el===document.activeElement),'Tab to Main menu');
  await until('Main menu');
  assert((await box.locator('.tp-note').innerText()).trim(),'Keyboard help');
  await unmarked('Keyboard focus');
  await main.click();
  await frame.locator('.menu-row').first().waitFor();
  await afterClick('Pro Main menu');
  await frame.getByText('ECG',{exact:true}).first().click();
  await frame.locator('[aria-label="Next menu page"]').click();
  await frame.locator('[aria-label="Arrhythmia analysis"]').waitFor();
  await page.mouse.move(80,100,{steps:3});
  await stop('Update from patient');
  await frame.locator('.tc3-fill').click();
  await frame.locator('.tc3-patient').filter({hasText:'Taylor'}).waitFor();
  await leave('Patient import');
  await stop('Record and review');
  await frame.locator('.d-record-button').click();
  await frame.locator('.d-start-mon').waitFor({timeout:15000});
  await page.locator('.tp-zoom').click();
  assert(await page.locator('.tp-full').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('.tp-full').waitFor({state:'detached'});
  await box.locator('[data-mode=tour]').click();
  const lsTab = page.locator('[data-unit=ls]');
  await lsTab.scrollIntoViewIfNeeded();
  await lsTab.click();
  await page.waitForSelector('.tp-guide[data-device=ls]');
  await checkPower('LS');
  await checkDevice('LS',20,978/866);
  frame = current();
  const capsule = frame.locator('.ls-capsule').nth(4);
  const rect = await capsule.boundingBox();
  const y = rect.y+rect.height/2;
  // Approach from outside the button. The gap should provide help without activating the key.
  await page.mouse.move(rect.x+rect.width+6,y);
  await until('Menu'); await aligned(capsule,'LS near Menu capsule');
  assert.equal(await frame.evaluate(()=>TLS_VIEW.ui.screen),'home');
  await page.mouse.move(rect.x+rect.width+24,y);
  await page.waitForTimeout(275);
  await unmarked('LS outside hover margin');
  await until('Choose a control');
  const button = frame.locator('.ls-soft-label').nth(4);
  await frame.locator('.ls-soft-label').nth(3).focus();
  await page.keyboard.press('Tab');
  assert(await button.evaluate(el=>el===document.activeElement),'Tab to LS Menu');
  await until('Menu');
  await unmarked('LS keyboard focus');
  await button.blur();
  await button.hover(); await until('Menu');
  await aligned(button,'LS Menu');
  assert.equal(await frame.evaluate(()=>TLS_VIEW.ui.screen),'home');
  await button.click();
  await frame.locator('.ls-menu-row').first().waitFor();
  await afterClick('LS Menu');
  await frame.locator('.ls-menu-row').nth(3).locator('button').first().click();
  assert.equal(await frame.evaluate(()=>TLS_VIEW.ui.screen),'ecg');
  await page.locator('[data-field=rhythm]').selectOption('brady');
  await frame.waitForFunction(()=>TLS_VIEW.s.hr === 42);
  await checkDeviceAudio();
  assert.deepEqual(errors,[]);
  console.log('Local frames, hover, navigation, patient import, recording and sample changes passed');
} finally { await browser.close(); }
