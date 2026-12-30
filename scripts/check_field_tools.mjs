import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const base = new URL('../docs/',import.meta.url);
const errors=[];
async function open(p,path) {
  await p.goto(new URL(path,base).href);
  await p.waitForSelector('html:not([data-preparing])');
  await p.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready;});
}
async function fit(p) {
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url());
}
async function start(width) {
  const phone=width<500;
  const p=await browser.newPage({viewport:{width,height:width===320?568:861},reducedMotion:'reduce',isMobile:phone,hasTouch:phone});
  p.setDefaultTimeout(6500);
  p.on('pageerror',err=>errors.push(err.message));
  return p;
}
try {
  const p=await start(1440);
  await open(p,'fluids.html#conversion-rates');
  const comparison=p.locator('#conversion-rates').locator('..');
  assert.deepEqual(await comparison.locator('dd b').allTextContents(),['500mL','150mL','0mL']);
  assert.match(await comparison.innerText(),/Total circulating volume stays the same/);
  for(const [id,rate] of [['plasma','180mL/min'],['normal-saline','42mL/min'],['plasmalyte-a','42mL/min'],['blood-mismatch','42mL/min']]){
    assert((await p.locator('#'+id).locator('..').textContent()).includes(rate));
  }
  const link=p.locator('#stored-blood').locator('..').locator('a[href="#blood-mismatch"]');
  await p.waitForFunction(()=>!!window.WikiGuides);
  await link.hover();
  const preview=p.locator('#relatedPeek');
  await preview.waitFor();
  assert.match(await preview.innerText(),/Hemolytic reaction/);
  await p.keyboard.press('Escape');
  assert.equal(await preview.count(),0);
  await link.click();
  await p.locator('#blood-mismatch').waitFor();
  await open(p,'bleeding.html#direct-pressure-over-a-fracture');
  const pref=p.locator('#guidePreferences');
  const dialog=p.locator('dialog.field-settings');
  const choose=p.locator('#profileChoice');
  const switches=p.locator('.field-switches input');
  const first=p.locator('input[value="hardcore-direct-pressure"]');
  const second=p.locator('input[value="hardcore-junctional"]');
  const off=p.locator('dd[data-rule-off=hardcore-direct-pressure]');
  const on=p.locator('dd[data-rule-on=hardcore-direct-pressure]');
  assert(await off.isVisible() && await on.isVisible());
  await pref.click();
  await p.locator('#compactView').check();
  await choose.selectOption('custom');
  assert.equal(await switches.count(),21);
  await first.check(); await second.check();
  await p.locator('.field-save input').fill('Unit 5');
  await p.locator('.field-save button').click();
  await p.keyboard.press('Escape');
  assert(await on.isVisible() && await off.isHidden());
  await p.reload();
  await p.waitForSelector('html[data-compact]:not([data-preparing])');
  await pref.click();
  assert.equal(await choose.inputValue(),'server:Unit 5');
  assert.equal(await p.locator('.field-save input').inputValue(),'Unit 5');
  await p.locator('.field-custom summary').click();
  assert(await first.isChecked() && await second.isChecked());
  await first.uncheck();
  assert(await second.isChecked());
  await p.locator('.field-save button').click();
  await p.keyboard.press('Escape');
  assert(await off.isVisible() && await on.isHidden());
  const panel=p.locator('.profile-rules').first();
  await panel.locator('summary').click();
  assert.match(await panel.innerText(),/15 seconds/);
  await pref.click();
  await dialog.locator('a').click();
  await waitForGuide(p,'settings.html#build-changes');
  assert.match(await p.locator('#build-changes').locator('../..').innerText(),/B455.*B456/s);
  await pref.click(); await choose.selectOption('all');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('[data-current-rule]').count(),0);
  await p.close();

  for(const width of [320,390,820,1200,1920]){
    const phone=await start(width);
    const locale=width===320?'de':width===820?'ar':'en-US';
    await open(phone,'warming.html?wiki-language='+locale+'#hypothermia-amp-active-rewarming-hpmk');
    const images=phone.locator('.hpmk-views figure');
    const a=await images.first().boundingBox(),b=await images.last().boundingBox();
    assert(Math.abs(a.y-b.y)<2 && Math.abs(a.width-b.width)<2);
    assert.match(await images.first().innerText(),/80%/);
    assert.match(await images.last().innerText(),/100%/);
    await fit(phone);
    if(!await phone.locator('#guidePreferences').isVisible() || await phone.locator('#navBtn').isVisible())await phone.locator('#navBtn').click();
    await phone.locator('#guidePreferences').click();
    await phone.locator('#profileChoice').selectOption('custom');
    assert(await phone.locator('.field-settings').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await phone.locator('.field-close').click();
    await open(phone,'index.html?wiki-language='+locale+'#practice');
    await phone.locator('.case-study summary').click();
    const stage=phone.locator('.case-stage');
    for(const [idx,path] of [[0,[0,0,1,0]],[1,[0,1,0,0]],[2,[1,0,0,1]]]){
      await phone.locator('.case-top select').selectOption(String(idx));
      for (const n of path){
        await stage.locator('button').nth(n).click();
        await fit(phone);
      }
      await stage.locator('a').waitFor();
      assert(!/\[\d\]/.test(await stage.innerText()));
      assert(await stage.locator('img').evaluate(async el=>{await el.decode();return el.naturalWidth>0;}));
    }
    await phone.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Checked retained fluids, treatment preview, server profiles, compact view, release notes, warming and all casualty decisions.');
} finally {
  await browser.close();
}
