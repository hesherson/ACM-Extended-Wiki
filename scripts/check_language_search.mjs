import assert from 'node:assert/strict';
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
  ['Gruppo sanguigno', 'iv-sets.html#choose-blood'],
  ['Dostęp dożylny', 'access.html'],
  ['Внутрішньокістковий доступ', 'access.html#pressure-and-site-difficulty'],
  ['Кровотечение', 'ov_bleeding.html'],
  ['Medicijnen', 'medications.html'],
  ['İLAÇLAR', 'medications.html'],
  ['心肺蘇生', 'circulation.html#topic-resuscitation-and-settings'],
  ['지혈대', 'bleeding.html#hemorrhage-classes'],
  ['检查瞳孔', 'tbi.html#assessment-priorities'],
  ['مجرى الهواء', 'airway.html#topic-airway-management']
];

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
    for (const [query, expected] of cases) {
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
  for (const [query, label] of [['Blutbeutel O- 500 mL', 'Stored Whole Blood'], ['止血帯', 'CAT Tourniquet']]) {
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
