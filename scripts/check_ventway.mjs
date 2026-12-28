import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const folder = process.argv[2] || resolve(import.meta.dirname, '..', 'docs');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const page = await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'});
const errors = [];
await page.addInitScript(()=>{
  window.deviceSounds=[];
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){
    const clip={name:this.src.split('/').at(-1),time:performance.now(),el:this};
    window.deviceSounds.push(clip);
    return play.apply(this,args);
  };
});
page.on('pageerror', e => errors.push(e.message));
page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
page.on('requestfailed', req => { if (req.resourceType()==='image' && req.failure()?.errorText!=='net::ERR_ABORTED') errors.push(req.url()); });
page.setDefaultTimeout(6500);

const guide = page.locator('.vw-guide');
const menu = guide.locator('#vw-index');
const setup = guide.locator('#vw-circuit');
const stage = guide.locator('.vw-stage');
const key = name => guide.locator('[data-vw="'+name+'"]');
const dial = dir => guide.locator('[data-dial="'+dir+'"]').click();
const attr = name => guide.getAttribute('data-'+name);
const step = async (...keys) => { for (const name of keys) await key(name).click(); };
const settle = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function screen(name, popup='') {
  assert.equal(await attr('screen'),name,'Ventway screen');
  assert.equal(await attr('popup'),popup,name+' popup');
}
async function checkPin(name) {
  await settle();
  const grid = await guide.locator('.tp-grid').boundingBox();
  const pin = await guide.locator('.tp-target').boundingBox();
  assert(pin && pin.width && pin.height && pin.x >= grid.x-1 && pin.y >= grid.y-1 &&
    pin.x+pin.width <= grid.x+grid.width+1 && pin.y+pin.height <= grid.y+grid.height+1,name+' callout within grid');
  const target = await attr('target');
  assert(target,name+' control missing');
  const control = await key(target).boundingBox();
  assert(control,name+' control hidden: '+target);
  for (const prop of ['x','y','width','height']) {
    assert(Math.abs(pin[prop]-control[prop]) < 2, name+' callout '+target+' '+prop);
  }
}
// Select by index because PEEP appears in both parameters and alerts.
const stops = [
  ['off','power'],['weight','kg70'],['mode','vc'],['interface','invasive'],['connect','ok'],
  ['live','bpm vt liveMv liveGauge breath bell mute'],['graph','pressure flow'],
  ['menu','start new'],['live','pinsp'],['mode','cpap'],['interface','neb'],
  ['params','fio2 fio2'],['o2','oxygen fio2'],['params','ie peep psup trigger'],['params2','mode'],
  ['alerts','rrLow rrHigh pLimit pAlert invIE'],['alerts2','lowTVe leak apnea mvLow mvHigh peepAlert'],
  ['advset','brightness level1 level3'],['ventdisp','VTE'],['tech','test code'],
  ['logbook','next'],['tech2','altitude'],['live','knob swap']
].flatMap(([screen,keys])=>keys.split(' ').map(key=>[screen,key]));
async function stop(i, name) {
  await menu.selectOption({index:i});
  await checkPin(name);
  const [expected,target] = stops[i];
  await screen(expected,{mute:'alarms',level1:'brightness',level3:'alarmVol',code:'access'}[target] || '');
  assert.equal(await attr('view'),{knob:'front',power:'rear',swap:'rear'}[target] || 'screen',name+' view');
  assert.equal(await attr('target'),target,name+' control');
  assert((await guide.locator('.tp-note').innerText()).trim(),name+' explanation');
}
async function checkBoot() {
  const slider=guide.locator('.device-volume input'), mute=guide.locator('.device-mute');
  const play=guide.locator('.tour-play'), reset=guide.locator('.tp-reset');
  const waitScreen=name=>page.waitForSelector('.vw-guide[data-screen="'+name+'"]',{timeout:9000});
  await screen('off');
  assert.equal(await attr('view'),'rear');
  await checkPin('Power');
  assert.equal(await attr('target'),'power');
  assert.equal(await slider.inputValue(),'15');
  await guide.locator('[data-mode="explore"]').click();
  assert(!await guide.locator('.tp-next').isVisible());
  await step('power');
  await screen('blackout');
  assert.equal(await attr('view'),'rear','Explore requires manual flip');
  await stage.focus();
  await page.keyboard.press('f');
  assert.equal(await attr('view'),'screen');
  await waitScreen('startup');
  await page.keyboard.press('f');
  await step('power');
  await screen('off');
  await reset.click();
  assert(await guide.locator('.tp-next').isVisible());
  await page.evaluate(()=>window.deviceSounds=[]);
  await play.click();
  assert.equal(await attr('playing'),'true');
  assert.equal(await attr('pending'),'true');
  await screen('blackout');
  await waitScreen('startup');
  assert.equal(await attr('view'),'screen');
  assert(await guide.locator('.vw-splash').isVisible());
  await waitScreen('selftest');
  assert.equal(await guide.locator('.vw-test rect').count(),64);
  await page.waitForSelector('.vw-test rect.lit');
  assert.equal(await guide.locator('.vw-test span').innerText(),'12%');
  await mute.click();
  assert.equal(await slider.inputValue(),'0');
  assert.equal(await page.evaluate(()=>window.deviceSounds.at(-1).el.volume),0);
  await mute.click();
  assert.equal(await page.evaluate(()=>window.deviceSounds.at(-1).el.volume),.15);
  await page.waitForSelector('.vw-test[aria-valuenow="8"]',{timeout:8500});
  assert.equal(await guide.locator('.vw-test span').innerText(),'100%');
  await waitScreen('weight');
  assert.equal(await attr('power'),'on');
  assert.equal(await attr('pending'),'false');
  assert.equal(await attr('playing'),'true');
  assert.equal(await menu.inputValue(),'1');
  await checkPin('Weight after startup');
  await play.click();
  assert.equal(await attr('playing'),'false');
  const clips=await page.evaluate(()=>window.deviceSounds.map(({name,time,el})=>
    [name,Math.round(time-window.deviceSounds[0].time),el.error?.message||'',el.readyState]));
  assert.deepEqual(clips.map(([name])=>name),['vent_power_btn.ogg','vent_jingle.ogg',
    'ventilator_startup.ogg','ventilator_running.ogg','ventilator_shutdown.ogg']);
  for(const [i,[name,time,error,ready]] of clips.entries()) {
    assert(!error&&ready>0,name+' missing audio '+error);
    assert(Math.abs([0,1950,3875,6089,11700][i]-time)<550,name+' incorrect timing '+time);
  }
  await step('kg70','vc','invasive','ok');
  await screen('live');
  await stage.focus();
  await page.keyboard.press('f');
  await step('power');
  await screen('off');
  await step('power');
  await reset.click();
  await page.waitForTimeout(1600);
  await screen('off');
  assert.equal(await attr('pending'),'false','Reset cancels the previous sequence');
  console.log('Ventway rear power, flip, Play, Pause, volume, 64 segment self test, five audio cues and startup cancellation passed');
}
async function checkTour() {
  await page.mouse.move(5,5);
  const topics = await menu.locator('option').allTextContents();
  assert.equal(topics.length,stops.length,'Ventway guide topics');
  for (const [i,title] of topics.entries()) await stop(i,title);
  await stop(5,topics[5]);
  for (const width of [1440,980,720,390,320,1440]) {
    await page.setViewportSize({width,height:1050});
    await page.waitForTimeout(220);
    await checkPin('Ventway '+width);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'Page overflow '+width);
    assert(await guide.evaluate(el => el.scrollWidth <= el.clientWidth+1),'Guide overflow '+width);
    const lcd = await guide.locator('.vw-lcd').boundingBox();
    assert(lcd && Math.abs(lcd.width/lcd.height - .209/.1694) < .015,'LCD aspect ratio '+width);
  }
  console.log('Ventway',topics.length,'guide stops and six viewport checks passed');
}
async function checkMotion() {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const initial = await guide.evaluate(el => {
    const index = el.querySelector('#vw-index');
    const box = el.querySelector('.tp-target'), line = el.querySelector('.tp-line');
    index.value = '14';
    index.dispatchEvent(new Event('change'));
    const opacity = Number(getComputedStyle(box).opacity);
    const synced = opacity === Number(getComputedStyle(line).opacity);
    const top = box.getBoundingClientRect().top;
    for (const key of ['new','start','new'])
      el.querySelector('[data-vw="'+key+'"]').dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
    return {opacity,synced,drift:Math.abs(top - box.getBoundingClientRect().top)};
  });
  assert(initial.opacity < 1 && initial.synced && initial.drift < 1, 'Ventway should fade in and glide to the last control');
  await page.waitForFunction(()=>document.querySelector('.tp-target').style.opacity === '1');
  assert.equal(await attr('target'),'new');
  await checkPin('Ventway interrupted motion');
  await page.emulateMedia({reducedMotion:'reduce'});
  await stop(5,'Return to live without motion');
}
async function checkDial() {
  await guide.locator('[data-mode="explore"]').click();
  await screen('live');
  await key('liveMv').hover();
  await settle();
  assert.equal(await guide.locator('.tp-note').innerText(),await key('liveMv').getAttribute('data-help'));
  await screen('live');
  await page.mouse.move(0,0);
  await settle();
  assert.equal(await attr('target'),'','Explore clears outlines on pointer exit');
  await step('bpm');
  assert.equal(await attr('editing'),'bpm');
  await dial(1);
  assert.match(await key('bpm').innerText(),/13 \(13\)/);
  await dial(0);
  assert.equal(await attr('editing'),'');
  await stage.focus();
  await page.keyboard.press('Enter');
  assert.equal(await attr('editing'),'bpm');
  await page.keyboard.press('ArrowDown');
  assert.match(await key('bpm').innerText(),/12 \(12\)/);
  await page.keyboard.press('Enter');
  assert.equal(await attr('editing'),'');
  await key('bpm').hover();
  await page.mouse.wheel(0,100);
  await guide.locator('[data-vw="vt"].vw-active').waitFor();
  await key('vt').click({button:'middle'});
  assert.equal(await attr('editing'),'vt');
  await key('vt').click({button:'middle'});
  assert.equal(await attr('editing'),'');
}
async function checkGraphs() {
  await step('graphs');
  await screen('graph');
  const svg = guide.locator('.vw-plot svg');
  for (const type of ['flow','pressure']) {
    await step(type);
    assert.match(await svg.getAttribute('aria-label'),new RegExp(type,'i'));
    assert.equal(await svg.locator('[data-volumes]').textContent(),'VTE 0485  I 0500');
    const path = await svg.locator('[data-wave]').getAttribute('d');
    assert(path?.includes('L') && !/NaN|Infinity/.test(path),type+' trace');
  }
  await step('back');
  await screen('live');
}
async function checkAlarms() {
  await step('menu','alerts');
  await screen('alerts');
  await step('rrLow');
  for(let i=0;i<7;i++) await dial(1);
  await dial(0);
  assert.equal(await key('rrLow').innerText(),'13');
  assert.match(await key('rrHigh').innerText(),/BPM/);
  await step('next');
  await screen('alerts2');
  assert.equal(await key('mvLow').innerText(),'3.0');
  assert.match(await key('mvHigh').innerText(),/L\/min/);
  await step('home','bell');
  await screen('live','alarms');
  assert.match(await guide.locator('.vw-modal').innerText(),/LOW RESP\s+RATE/);
  assert.equal(await key('triggerInfo').textContent(),'lR');
  await step('mute');
  await screen('live');
  assert.match(await key('bell').locator('img').getAttribute('src'),/silenced/);
}
async function checkSettings() {
  await step('menu','params','fio2');
  await screen('o2');
  await step('oxygen');
  assert.match(await key('oxygen').innerText(),/ATTACH OXYGEN/);
  assert.match(await key('fio2').innerText(),/21%/);
  assert(await key('fio2').evaluate(b=>b.classList.contains('vw-locked')));
  await step('oxygen','fio2');
  await dial(1);
  await dial(0);
  assert.match(await key('fio2').innerText(),/22%/);
  await step('back','home','menu','advset','brightness');
  await screen('advset','brightness');
  await step('level1','apply');
  await screen('advset');
  assert.equal(await key('brightness').locator('b').innerText(),'1');
  assert.equal(await key('alarmVol').locator('b').innerText(),'1');
  await step('tech');
  await screen('tech');
  await step('logbook');
  await screen('logbook');
  assert.equal(await guide.locator('.vw-log button').count(),6);
  await step('next');
  assert(await guide.locator('.vw-log button').count() > 0);
  await step('back','next');
  await screen('tech2');
  await step('update');
  await screen('tech2');
  assert.match(await guide.locator('.vw-toast').innerText(),/Stop ventilation/);
  await step('home','menu','start');
  assert.equal(await guide.locator('.vw-status').innerText(),'Stopped');
  await step('menu','advset','tech','calibrate');
  await screen('tech','access');
  await key('code').fill('0000');
  await step('unlock');
  await screen('tech');
  await step('home','menu','new');
  await screen('weight');
  await step('kg70','vc','invasive');
  await screen('connect');
  await step('ok');
  await screen('live');
  assert.equal(await guide.locator('.vw-status').innerText(),'Running');
}
async function checkModes() {
  await step('menu','params','next','mode');
  await screen('mode');
  await step('pc');
  await screen('params2');
  await step('home');
  await screen('live');
  assert.equal(await key('vt').count(),0);
  await step('pinsp');
  await dial(1);
  await dial(0);
  assert.match(await key('pinsp').innerText(),/021/);

  await setup.selectOption('mask');
  await screen('live');
  assert.match(await guide.locator('.vw-head').innerText(),/CPAP PS HF/);
  await step('menu','params','next','mode');
  await screen('mode');
  assert.equal(await guide.locator('.vw-row').count(),1);
  assert(await key('cpap').isVisible());
  await setup.selectOption('simple');
  await screen('live');
  assert(await key('liveVt').isVisible());
  assert.equal(await key('vt').count(),0);
  await step('menu','params');
  for(const name of ['ie','peep','psup','trigger']) {
    assert.match(await key(name).innerText(),/AUTO/,name);
    assert(await key(name).evaluate(b=>b.classList.contains('vw-locked')),name);
  }
  await setup.selectOption('preset');
  await screen('weight');
  await step('kg70','vc');
  await screen('interface');
  assert.equal(await guide.locator('.vw-row').count(),3);
  await step('invasive','ok');
  await screen('menu');
  assert.equal(await guide.locator('.vw-status').innerText(),'Preset');
  await setup.selectOption('airway');
  await screen('live');
}
async function checkDevice() {
  await guide.locator('[data-view-btn="front"]').click();
  assert(await key('knob').isVisible());
  await stage.focus();
  await page.keyboard.press('f');
  assert.equal(await attr('view'),'rear');
  for(const name of ['power','swap']) assert(await key(name).isVisible(),name);
  assert.match(await guide.locator('.vw-shell').getAttribute('src'),/back\.webp/);
  await guide.locator('.vw-flip').click();
  assert.equal(await attr('view'),'front');
  await guide.locator('.tp-zoom').click();
  assert(await guide.evaluate(el => el.classList.contains('tp-full')));
  await page.keyboard.press('Escape');
  assert(!await guide.evaluate(el => el.classList.contains('tp-full')));
  await guide.locator('[data-view-btn="screen"]').click();
  await stage.hover();
  await page.mouse.down({button:'middle'});
  await guide.locator('.vw-hold').waitFor({state:'visible'});
  await guide.locator('.vw-lcd[data-page="shutdown"]').waitFor();
  await page.mouse.up({button:'middle'});
  await guide.locator('.vw-lcd[data-page="off"]').waitFor();
  assert.equal(await attr('power'),'off','Hold MMB for 4s to turn off');
  await page.keyboard.press('f');
  await step('swap');
  assert.equal(await attr('pending'),'true');
  await page.waitForSelector('.vw-guide[data-pending="false"]');
  await screen('off');
  assert.equal(await attr('view'),'rear','Battery swap leaves device off on the rear face');
}

try {
  await page.goto(pathToFileURL(resolve(folder,'ventilator.html')).href+'#ventway-tour');
  await page.waitForSelector('.vw-guide[data-screen]');
  await checkBoot();
  await checkTour();
  await checkMotion();
  await checkDial();
  await checkGraphs();
  await checkAlarms();
  await checkSettings();
  await checkModes();
  await checkDevice();
  assert.deepEqual(errors,[]);
  console.log('Ventway dial, keyboard, graphs, alarms, oxygen, settings, modes and rear panel passed');
} finally { await browser.close(); }
