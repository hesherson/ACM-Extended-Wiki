import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const home = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html')).href;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(home);
  await page.evaluate(async () => { await WikiLanguage.ready; await document.fonts.ready; });
  // Exercise the offline UI, including ranking, the displayed answer and the
  // destination. A correct link can still be paired with the wrong passage.
  const report = await page.evaluate(() => {
    const input = document.querySelector('#q');
    const counts = {};
    const failures = [];
    function check(group, question, path, expected = '') {
      input.value = question;
      input.dispatchEvent(new Event('input', {bubbles:true}));
      const first = document.querySelector('#qr a');
      const href = first?.getAttribute('href');
      const line = first?.querySelector('.answer')?.textContent.trim() || '';
      counts[group] = (counts[group] || 0) + 1;
      if (!line || /\[\d+\]/.test(line) || path !== href || !line.includes(expected)) {
        failures.push({question, path, expected, href, line});
      }
    }
    for (const r of IDX) {
      const path = r.f + (r.a ? '#' + r.a : '');
      if (!r.answers && !r.facts?.length) failures.push({missing:path});
      for (const [question] of r.queries || []) check('guide', question, path);
      if (r.a.startsWith('opt-')) check('setting', 'What is the default setting for ' + r.h + '?', path);
      if (r.f === 'items.html' && r.a) {
        check('inventory', 'Where can I find ' + r.h + '?', path);
        if (r.answers.weight) check('weight', 'How heavy is ' + r.h + '?', path);
      }
      if (r.f === 'medications.html' && r.a.startsWith('d-')) {
        const questions = {
          purpose:'What is X used for?', duration:'How long does X last?',
          warning:'What are the side effects of X?', dose:'What is the dose of X?', peak:'When does X peak?'
        };
        for (const [kind, question] of Object.entries(questions)) {
          check(kind, question.replace('X', r.h), path, r.answers[kind]?.[0]);
        }
      }
    }
    // These examples are independent of the phrases generated from the guides.
    for (const example of [
      ['Which arm takes the Tempus cuff?', 'monitors.html#tempus-sensors', 'Right arm'],
      ['Which arm do I put a LifePak 15 saturation probe on?', 'monitors.html#lifepak-sensors', 'Either arm'],
      ['Where do I connect the LP15 EtCO2 line?', 'monitors.html#lifepak-sensors', 'Head'],
      ['Where can I attach the LifePak pads?', 'monitors.html#lifepak-sensors', 'Torso'],
      ['Where do I put the LP15 pressure cuff?', 'monitors.html#lifepak-sensors', 'Either arm'],
      ['Where is the radial pulse?', 'monitors.html#spot-sites', 'Either arm'],
      ['Where do you select the pulse oximeter sensor and cuff for a Tempus Pro?', 'monitors.html#tempus-sensors', 'Right arm'],
      ['Where do I connect the Tempus LS electrodes?', 'monitors.html#tempus-sensors', 'Torso · LS'],
      ['Where do I put the Tempus CO2 line?', 'monitors.html#tempus-sensors', 'Head'],
      ['How do I feel for the vein?', 'access.html#iv-palpation', 'Empty hand required · Hold LMB'],
      ['How do I find the 5th intercostal space?', 'chest.html#needle-decompression', 'fifth rib space'],
      ['Which rhythms should not be shocked?', 'circulation.html#choose-the-treatment-path', 'Nonshockable arrest Pulseless electrical activity'],
      ['Which rhythms can I shock?', 'circulation.html#choose-the-treatment-path', 'Shockable arrest Ventricular fibrillation'],
      ['How much does a 500ml saline bag weigh?', 'items.html#item-normal-saline', '500mL 227g / 5MU'],
      ['How much pressure can I hold on the chest while treating them?', 'bleeding.html#direct-pressure-over-a-fracture', 'both hands'],
      ['Why does direct pressure pause when I do CPR?', 'bleeding.html#direct-pressure-over-a-fracture', 'CPR or bagging pauses'],
      ['Why is someone getting less oxygen at altitude?', 'physics-flight.html#hypobaric-hypoxia', 'unpressurized cabin'],
      ['How do I get rid of the gas in the truck?', 'cbrn.html#cbrn', 'five continuous minutes'],
      ['How do morphine and midazolam interact?', 'medications.html#d-morphine+d-midazolam', 'deepen sedation'],
      ['Why should I give plasma instead of saline?', 'items.html#item-plasma+item-normal-saline', '30%'],
      ['What are the limitations of using a tourniquet?', 'bleeding.html#item-limb-tourniquet', 'junctional'],
      ['What does a fentanyl infusion do?', 'medications.html#infusion-fentanyl', 'Relieves pain'],
      ['Ketamine dose for pain', 'medications.html#d-ketamine', 'Pain relief'],
      ["Why won't my pulse oximeter work?", 'monitors.html#pulse-oximeter', 'tourniquet blocks']
    ]) check('other', ...example);
    return {counts, failures};
  });
  console.log(report.counts);
  assert.deepEqual(errors, []);
  assert.deepEqual(report.failures.slice(0, 8), [], report.failures.length + ' answer errors');
  for (const group of ['guide', 'setting', 'inventory', 'weight', 'dose', 'other']) {
    assert(report.counts[group], 'Missing checks for ' + group);
  }
} finally {
  await browser.close();
}
