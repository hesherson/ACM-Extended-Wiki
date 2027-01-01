import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const issues = [];
const base = new URL('../docs/',import.meta.url);
const expected = {
  'physics in ACME':'physics.html#pressure-flow',
  'flight physiology':'physics-flight.html#cabin-pressure',
  'altitude calculator':'physics-flight.html#study-climb',
  'oxygen reserve in flight':'physics-flight.html#oxygen-reserve',
  'rotor noise':'physics-flight.html#sound-masking',
  'care in flight':'flight.html#pre-flight-checks',
  'Poiseuilles':'physics.html#poiseuille',
  'Bernoulli’s principle':'physics.html#bernoulli',
  'gas laws':'physics.html#gas-laws',
  'Boyle’s law':'physics.html#boyle',
  'Dalton’s law':'physics.html#dalton',
  'DO2':'physics.html#oxygen-delivery',
  'DO₂':'physics.html#oxygen-delivery',
  'oxygen delivery':'oxygen.html',
  'DO2 calculator':'oxygen.html#delivery-calculator',
  'CaO₂':'oxygen.html#oxygen-delivery-do2',
  'VO2':'oxygen.html#oxygen-delivery-do2',
  'Fick’s principle':'oxygen.html#oxygen-delivery-do2',
  'CPP':'physics.html#brain-perfusion',
  'FiO2':'physics.html#oxygen-mixing',
  'ΔP':'physics.html#pressure-gradient',
  'Qs/Qt':'physics.html#shunt',
  'ASL':'physics-flight.html#altitude-datum',
  'AGL':'physics-flight.html#lapse-rate',
  'knee into the bleed':'bleeding.html#direct-pressure-over-a-fracture',
  'both hands':'bleeding.html#direct-pressure-over-a-fracture',
  'How do I save a TCCC card?':'menu.html#tccc-card',
  'rapid cuff':'monitors.html#tempus-pro',
  'ventway distance':'ventilator.html#battery-and-vehicle-power',
  'CPR fatigue':'ov_bleeding.html#cpr-fatigue',
  'priming stopped':'iv-sets.html#y-set',
  'Which IV is fastest?':'access.html#gauge-selection',
  'Which catheter has the highest flow?':'access.html#gauge-selection',
  'I can’t get the needle out':'access.html#iv-step-12',
  'How do I turn on the Ventway?':'ventilator.html#ventway-startup',
  'Power up the Ventway Sparrow':'ventilator.html#ventway-startup',
  'check tube depth':'airway.html#tube-depth',
  'inflate the cuff':'airway.html#inflate-cuff',
  'How to stop a junctional bleed':'bleeding.html#junctional-haemorrhage-amp-aajt-s',
  'Why is my blood not working?':'troubleshooting.html#iv-volume-flat',
  'Transfusion reaction':'troubleshooting.html#transfusion-reaction',
  'Hemolytic reaction':'fluids.html#blood-mismatch',
  'Haemolytic reaction':'fluids.html#blood-mismatch',
  'Why did blood turn into saline?':'fluids.html#blood-mismatch',
  'Effective blood volume':'fluids.html#conversion-rates',
  'body map markers':'menu.html#body-map-reference',
  'body map':'menu.html#body-map-reference',
  'saline':'fluids.html#normal-saline',
  'server profile':'settings.html#hardcore-settings',
  'B456 patch notes':'settings.html#build-changes',
  'Tempus no waveform':'troubleshooting.html#tempus-signal',
  'VTe is low':'troubleshooting.html#vent-low-exhaled-volume',
  'High airway pressure':'troubleshooting.html#vent-high-airway-pressure',
  'Training':'zeus.html#practice-with-zeus',
  'Zeus modules':'zeus.html#practice-with-zeus',
  'Eden modules':'zeus.html#eden-modules',
  'How can I add a junctional bleed as Zeus':'zeus.html#zeus-junctional',
  'Zeus blood fridge':'zeus.html#logistics-modules-blood-fridge-amp-resupply',
  'Zeus blood type':'zeus.html#zeus-blood-type',
  'Practice':'zeus.html#wiki-drills',
  'practice IV':'access.html?practice=1#iv-catheter-slideshow',
  'practice ECG':'circulation.html?practice=1#choose-the-treatment-path',
  'practice Ventway':'ventilator.html?practice=1#ventway-tour',
  'practice Tempus':'monitors.html?practice=1#tempus-tour'
};
const source = JSON.parse(await readFile(new URL('../src/quick-answers.json',import.meta.url)));
for (const row of source) if (row.href.startsWith('troubleshooting.html#vent-')) expected[row.title]=row.href;
try {
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  p.setDefaultTimeout(6200);
  p.on('pageerror',err=>issues.push(err.message));
  await p.goto(new URL('index.html#home',base).href);
  const input=p.locator('#q');
  await input.focus();
  for (const [query,target] of Object.entries(expected)) {
    await input.fill(query);
    const hit=p.locator('#qr a').first();
    assert.equal(await hit.getAttribute('href'),target,query);
    if(source.find(s=>s.href===target)?.answer)assert(await hit.locator('.answer').isVisible(),query);
  }
  await input.fill('check tube depth');
  await input.press('Enter');
  await waitForGuide(p,'airway.html#tube-depth');
  await p.locator('#tube-depth').waitFor();
  await p.goBack();
  await input.evaluate(el=>el.focus());
  await input.fill('high airway pressure');
  await input.press('Enter');
  await waitForGuide(p,'troubleshooting.html#vent-high-airway-pressure');
  await p.locator('details[open] #vent-high-airway-pressure').waitFor();
  for(const lang of ['de','es','fr','it','nl','pl','pt','tr','ru','uk','ar','zh-CN','ja','ko']) {
    await p.goto(new URL('index.html?wiki-language='+lang+'#home',base).href);
    await p.evaluate(()=>WikiLanguage.ready);
    for (const entry of source.filter(s=>s.example)) {
      const localized=await p.evaluate(q=>WikiLanguage.text(q),entry.example);
      assert.notEqual(localized,entry.example);
      await input.fill(localized);
      const top=p.locator('#qr a').first();
      assert.equal(await top.getAttribute('href'),entry.href,localized);
      assert(!/\[\d\]/.test(await top.innerText()));
    }
  }
  assert.deepEqual(issues,[]);
  console.log('Verified direct answers, all 15 alarms, four practice entries and search in 14 languages.');
} finally {await browser.close();}
