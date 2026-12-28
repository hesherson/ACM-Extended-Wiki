import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const docs = resolve(import.meta.dirname, '../docs');
const url = page => pathToFileURL(resolve(docs, page + '.html')).href;
const cases = [
  ['IV Zugang', 'access.html'],
  ['Wie lege ich einen IV-Zugang?', 'access.html#iv-catheter-slideshow'],
  ['Infusion läuft nicht', 'troubleshooting.html#iv-no-flow'],
  ['Atemwege', 'airway.html#topic-airway-management'],
  ['Blutung stoppen', 'bleeding.html#hemorrhage-classes'],
  ['Einstellungen', 'settings.html#where-to-find-an-option'],
  ['Medikamente', 'medications.html'],
  ['Monitore', 'monitors.html#tempus-tour'],
  ['Beatmungsgerät', 'ventilator.html#ventway-tour'],
  ['Morphin vs Fentanyl', 'medications.html#d-morphine+d-fentanyl'],
  ['Dosis de fentanilo', 'medications.html#d-fentanyl'],
  ['Accès veineux', 'access.html'],
  ['Transfusão de sangue', 'iv-sets.html#y-set'],
  ['Gruppo sanguigno', 'blood.html#choose-blood'],
  ['Dostęp dożylny', 'access.html'],
  ['Внутрішньокістковий доступ', 'access.html#pressure-and-site-difficulty'],
  ['Кровотечение', 'bleeding.html'],
  ['Medicijnen', 'medications.html'],
  ['İLAÇLAR', 'medications.html'],
  ['心肺蘇生', 'ov_bleeding.html#start-cpr'],
  ['CPR stamina drain per minute', 'settings.html#opt-cpr-stamina-rate'],
  ['CPR endurance', 'settings.html#opt-cpr-endurance'],
  ['지혈대', 'bleeding.html#hemorrhage-classes'],
  ['检查瞳孔', 'tbi.html#assessment-priorities'],
  ['مجرى الهواء', 'airway.html#topic-airway-management']
];

// Check everyday wording independently of the translated guide titles.
const cpr = JSON.parse(await readFile(resolve(import.meta.dirname, '../src/locales/cpr.json'), 'utf8'));
const labels = JSON.parse(await readFile(resolve(import.meta.dirname, '../src/locales/interface.json'), 'utf8'));
const questions = [
  ['broken arm or leg', 'descriptors.html#fracture-inspection', labels['Broken arm or leg']],
  ['not breathing', 'breathing.html#breathing-assessment', labels['Patient isn’t breathing']],
  ['wont wake up', 'obtunded.html#assessment-and-treatment', labels['Patient won’t wake up']],
  ['iv not working', 'troubleshooting.html#iv-no-flow', labels['IV isn’t flowing']],
  ['ventilator alarm', 'troubleshooting.html#ventway-alarms', labels['Ventilator keeps alarming']],
  ['blood pressure dropping', 'troubleshooting.html#pressure-dropping', labels['Blood pressure keeps dropping']],
  ['broken arm', 'descriptors.html#fracture-inspection', [
    'Arm gebrochen','brazo roto','bras cassé','braço quebrado','braccio rotto','złamana ręka','зламана рука',
    'сломана рука','gebroken arm','kol kırığı','腕の骨折','팔 골절','胳膊骨折','كسر في الذراع'
  ]],
  ['broken leg', 'descriptors.html#fracture-inspection', [
    'Beinbruch','pierna rota','jambe cassée','perna partida','gamba rotta','złamana noga','перелом ноги',
    'сломанная нога','been gebroken','bacağı kırıldı','足が折れた','다리가 부러짐','腿断了','كسر الساق'
  ]],
  ['start cpr', 'ov_bleeding.html#start-cpr', cpr['Start CPR']],
  ['start cpr', 'ov_bleeding.html#start-cpr', cpr['Chest compressions']],
  ['CPR settings', 'settings.html#medication-options', cpr['CPR settings']],
  ['not breathing', 'breathing.html#breathing-assessment', [
    'Patient atmet nicht','no respira','le patient ne respire plus','não respira','non respira','pacjent nie oddycha','не дихає',
    'пациент не дышит','ademt niet','hasta nefes almıyor','息をしていない','호흡 없음','没有呼吸','المريض لا يتنفس'
  ]],
  ['wont wake up', 'obtunded.html#assessment-and-treatment', [
    'wacht nicht auf','no se despierta','ne se réveille pas','não acorda','non si sveglia','pacjent się nie budzi','не прокидається',
    'не приходит в себя','wordt niet wakker','uyanmıyor','意識が戻らない','환자가 안 깨어나요','叫不醒','لا يستيقظ'
  ]],
  ['iv not working', 'troubleshooting.html#iv-no-flow', [
    'Infusion funktioniert nicht','la vía no funciona','perfusion bloquée','soro não desce','la flebo non funziona','kroplówka nie działa','крапельниця не працює',
    'капельница не работает','infuus werkt niet','serum akmıyor','点滴が流れない','수액이 안 들어가요','输液不滴','المحلول لا ينزل'
  ]],
  ['ventilator alarm', 'troubleshooting.html#ventway-alarms', [
    'Beatmungsgerät piept','alarma del ventilador','alarme du respirateur','alarme do ventilador','allarme del ventilatore','respirator piszczy','тривога ШВЛ',
    'тревога ИВЛ','beademingsapparaat piept','solunum cihazı alarmı','人工呼吸器のアラーム','인공호흡기 알람','呼吸机报警','إنذار جهاز التنفس'
  ]],
  ['blood pressure dropping', 'troubleshooting.html#pressure-dropping', [
    'Blutdruck fällt','baja la presión','chute de tension','pressão caindo','pressione in calo','spada ciśnienie','тиск падає',
    'падает давление','bloeddruk daalt','tansiyon düşüyor','血圧が下がる','혈압이 떨어져요','血压下降','ضغط الدم ينخفض'
  ]]
];
for (const [english, href, variants] of questions) {
  assert.equal(variants.length, 14, english);
  for (const query of variants) cases.push([query, href, english]);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url('index'));
  const probes = await page.evaluate(() => {
    const original = ['AAJT-S', 'HPMK-I', 'O- 500 mL', 'A+ 250 mL', '2.5 mg', 'SpO₂', 'Unknown term'];
    return {
      changed: original.filter(term => WikiLanguageSearch(term) !== term),
      decomposed: WikiLanguageSearch('Réglages'.normalize('NFD')),
      signs: WikiMatch.expand('Blutbeutel A- 250 mL'),
      quantity: WikiLanguageSearch('Morfina 2.5 mg')
    };
  });
  assert.deepEqual(probes, {
    changed: [], decomposed: 'addon options', signs: 'whole blood a- 250ml', quantity: 'morphine 2.5 mg'
  });

  const failed = await page.locator('#q').evaluate((input, cases) => {
    const panel = document.getElementById('qr');
    const failures = [];
    input.focus();
    for (const [query, expected, english] of cases) {
      if (english && WikiLanguageSearch(query) !== english)
        failures.push({query, translated:WikiLanguageSearch(query), english});
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const actual = panel.hidden ? null : panel.querySelector('a')?.getAttribute('href');
      if (actual !== expected) failures.push({ query, actual, expected });
    }
    return failures;
  }, cases);
  assert.deepEqual(failed, [], 'Incorrect first result for a translated search');

  const prompts=await page.evaluate(()=>JSON.parse(document.getElementById('localized-prompts').textContent));
  const targets=['access.html#iv-catheter-slideshow','medications.html#d-fentanyl','ventilator.html#ventway-tour','iv-sets.html#y-set','monitors.html#tempus-tour'];
  assert.equal(Object.keys(prompts).length,14);
  const mismatches=await page.evaluate(({prompts,targets})=>{
    const input=document.getElementById('q');
    const failures=[];
    for(const phrases of Object.values(prompts)){
      phrases.slice(1).forEach((phrase,i)=>{
        input.value=phrase;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        const link=document.querySelector('#qr a')?.getAttribute('href');
        if(link!==targets[i])failures.push({phrase,link});
      });
    }
    return failures;
  },{prompts,targets});
  assert.deepEqual(mismatches,[]);
  await page.keyboard.press('Escape');
  const currentUrl=page.url();
  const select=async locale=>{
    await page.locator('#wiki-language').click();
    await page.locator('button[data-language="'+locale+'"]').click();
    await page.waitForFunction(locale=>document.documentElement.lang===locale,locale);
  };
  for(const [locale,phrases] of Object.entries(prompts)){
    await select(locale);
    assert.equal(page.url(),currentUrl);
    assert.equal(await page.locator('.morph-words').textContent(),phrases[0]);
    assert.equal(await page.locator('[data-language-current]').getAttribute('lang'),locale);
    assert.equal(await page.locator('#q').getAttribute('placeholder'),phrases[0]);
    const issues = await page.locator('#q').evaluate(input => {
      const failures = [];
      input.focus();
      for (const {ask,href} of QUESTIONS) {
        const label = ask.endsWith('?') ? ask : 'How do I ' + ask + '?';
        const query = window.WikiLanguage.text(label);
        input.value = query;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        const link = document.querySelector('#qr a')?.getAttribute('href');
        if (query === label || link !== href) failures.push({query,link,href});
      }
      input.value = '';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.blur();
      return failures;
    });
    assert.deepEqual(issues, [], locale + ' search questions');
    await page.keyboard.press('Escape');
  }
  await select('en-US');
  assert.equal(await page.locator('.morph-words').textContent(),'How do I ____?');
  await page.goto(url('items'));
  for (const [query, label] of [['Blutbeutel O- 500 mL', 'Stored Whole Blood'], ['止血帯', 'Tourniquet (CAT)']]) {
    await page.locator('#item-search').fill(query);
    assert.equal(await page.locator('summary.item-card:visible strong').first().innerText(), label, query);
  }
  await page.goto(url('medications'));
  for (const [query, id] of [['Кетамін', 'd-ketamine'], ['Morfina', 'd-morphine'], ['에피네프린', 'd-epinephrine']]) {
    await page.getByRole('searchbox', { name: /Find medication/ }).fill(query);
    assert.equal(await page.locator('.drug:visible').getAttribute('id'), id, query);
  }
  assert.deepEqual(errors, []);
  console.log(cases.length + ' keyword searches, all translated questions in 14 languages, item filters, drug filters and numeric terms checked');
} finally {
  await browser.close();
}
