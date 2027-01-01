import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const docs = new URL('../docs/',import.meta.url);
const errors = [];
async function visit(path,width = 390) {
  const page = await browser.newPage({viewport:{width,height:844},isMobile:width < 800,
    hasTouch:width < 800,reducedMotion:'reduce',offline:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.goto(new URL(path,docs).href);
  await page.locator('html:not([data-preparing])').waitFor();
  return page;
}
async function progress(page,value) {
  await page.waitForFunction(s=>document.querySelector('.practice-count')?.textContent === s,value);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
}
try {
  for (const width of [390,1440]) {
    const training = await visit('physics.html#dalton',width);
    if (width===390) await training.locator('#navBtn').click();
    await training.locator('.nav-topic:has(#page-zeus)>summary').click();
    await training.locator('#page-zeus').click();
    await training.locator('main.page-zeus #practice-with-zeus').waitFor();
    const links = training.locator('[data-training-drills] a');
    assert.deepEqual(await links.evaluateAll(items=>items.map(a=>a.getAttribute('href'))),[
      'monitors.html?practice=1#tempus-tour','ventilator.html?practice=1#ventway-tour',
      'circulation.html?practice=1#choose-the-treatment-path','access.html?practice=1#iv-catheter-slideshow'
    ]);
    const modules = training.locator('main.page-zeus [data-module]');
    assert.equal(await modules.count(),19+2+3+3);  // Patient controls, hazards, save tools and Eden categories
    for (const mark of ['zeus-arrest','zeus-hazard-zone','eden-evacuation']) {
      const title = await training.locator('main #'+mark).textContent();
      assert.equal(await training.locator('#sections-zeus a[href="#'+mark+'"]').textContent(),title);
    }
    await training.locator('main dt a[href="#eden-modules"]').click();
    await training.locator('#eden-evacuation').waitFor({state:'visible'});
    await training.goBack();
    await links.last().click();
    await waitForGuide(training,'access.html?practice=1#iv-catheter-slideshow');
    await training.locator('.practice-task').waitFor({state:'visible'});
    await training.close();
  }

  const phone = await visit('index.html#practice');
  const practice = phone.locator('#practice a');
  assert.equal(await practice.count(),4);
  await practice.first().tap();
  await waitForGuide(phone,'monitors.html?practice=1#tempus-tour');
  await progress(phone,'1 / 2');
  await phone.locator('.tp-guide[data-device=pro][data-power=on][data-guided=false][data-pending=false]').waitFor();
  await phone.locator('[data-key=main]').tap();
  await phone.locator('.practice-feedback[data-result=hint]').waitFor();
  await phone.locator('[data-key=snapshot]').tap();
  await progress(phone,'2 / 2');
  await phone.locator('[data-key=events]').tap();
  await phone.locator('.practice-prompt').filter({hasText:'Complete'}).waitFor();
  await phone.locator('.practice-reset').tap();
  await progress(phone,'1 / 2');
  await phone.locator('.practice-toggle').tap();
  assert.equal(await phone.locator('.practice-task').isVisible(),false);
  assert.equal(new URL(phone.url()).searchParams.has('practice'),false);
  await phone.goBack();
  await practice.first().waitFor();
  await practice.nth(1).tap();
  await waitForGuide(phone,'ventilator.html?practice=1#ventway-tour');
  await progress(phone,'1 / 3');
  const vent = key=>phone.locator('[data-vw="'+key+'"]').first().tap();
  await vent('bell');
  await progress(phone,'2 / 3');
  await vent('mute');
  await progress(phone,'1 / 3');
  await phone.locator('.practice-feedback[data-result=hint]').waitFor();
  await vent('bell');
  assert.match(await phone.locator('.vw-alarm-name').innerText(),/LOW RESP\s+RATE/);
  await vent('more');
  await progress(phone,'3 / 3');
  assert.match(await phone.locator('.vw-alarm-name').innerText(),/LOW MINUTE\s+VOLUME/);
  await vent('mute');
  assert.equal(await phone.locator('.practice-prompt').textContent(),'Complete');
  assert.match(await phone.locator('.practice-feedback').textContent(),/60s/);
  await phone.close();

  const desk = await visit('circulation.html?practice=1#choose-the-treatment-path',1440);
  const seen = new Set();
  for (let trial=0;trial<4;trial++) {
    await progress(desk,(trial+1)+' / 4');
    const key = await desk.locator('.practice-ecg svg').evaluate(svg=>{
      const {width,height} = svg.getBoundingClientRect();
      if (Math.abs(width/height - 1000/185) > .03 || svg.querySelector('[id]')) return null;
      return [...document.querySelectorAll('main [data-rhythm]')].find(
        el=>el.querySelector('.rhythm-trace')?.getAttribute('points') === svg.querySelector('.rhythm-trace').getAttribute('points')
      )?.dataset.rhythm;
    });
    const answer = {vf:'VF','pulseless-vt':'VT','vt-with-pulse':'VT',pea:'PEA',asystole:'Asystole'}[key];
    assert(answer,'Show a real game strip at its original aspect ratio');
    seen.add(answer);
    const options = desk.locator('.practice-options button');
    await options.filter({hasText:answer==='VF'?'PEA':'VF'}).click();
    assert.equal(await desk.locator('.practice-feedback').getAttribute('data-result'),'hint');
    assert.equal(await desk.locator('.practice-next').isVisible(),false);
    await options.filter({hasText:answer}).click();
    assert.equal(await desk.locator('.practice-feedback').getAttribute('data-result'),'correct');
    if (trial < 3) await desk.locator('.practice-next').click();
  }
  assert.equal(seen.size,4);
  assert.equal(await desk.locator('.practice-prompt').textContent(),'Complete');
  await desk.close();

  const iv = await visit('access.html?wiki-language=de&practice=1#iv-catheter-slideshow',320);
  await progress(iv,'1 / 3');
  assert.equal(await iv.locator('.practice-toggle').innerText(),'Venenzugang üben');
  const controls = iv.locator('.practice-options button');
  await controls.nth(2).tap();
  assert.equal(await iv.locator('.practice-feedback').getAttribute('data-result'),'hint');
  const image = iv.locator('.practice-iv-art img');
  for (let n=0;n<5;n++) {
    await controls.first().tap();
    assert.equal(await iv.locator('.practice-percent').innerText(),(n+1)*20+'%');
  }
  assert.match(await image.getAttribute('src'),/frame_11/);
  await controls.nth(2).tap();
  await progress(iv,'3 / 3');
  assert.match(await image.getAttribute('src'),/frame_13/);
  await controls.last().tap();
  assert.match(await image.getAttribute('src'),/frame_14/);
  assert.equal(await iv.locator('.practice-prompt').innerText(),'Geschafft');
  await iv.locator('.practice-reset').tap();
  await progress(iv,'1 / 3');
  assert.match(await image.getAttribute('src'),/frame_06/);
  await iv.close();
  assert.deepEqual(errors,[]);
  console.log('Offline practice, real device actions, four ECG examples, catheter controls, retry and German on mobile passed.');
} finally {await browser.close();}
