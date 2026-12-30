import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = new URL(process.argv[2] || new URL('../docs/', import.meta.url));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const issues = [];
const byUse = {
  'Pain relief':['paracetamol','esketamine','fentanyl','fentanyl-lozenge','ketamine','lidocaine','morphine','penthrox'],
  'Sedation':['ketamine','midazolam','propofol'],
  'Paralysis':['rocuronium'],
  'Paralysis reversal':['sugammadex'],
  'Seizures':['midazolam'],
  'Arrhythmias':['adenosine','amiodarone','atropine','epinephrine','esmolol','lidocaine','magnesium-sulfate'],
  'Cardiac arrest':['amiodarone','epinephrine','epinephrine-cardiac-vial','lidocaine'],
  'Low blood pressure':['epinephrine','epinephrine-cardiac-vial','norepinephrine'],
  'Raised intracranial pressure':['hypertonic-saline-3','mannitol'],
  'IV leaks':['hyaluronidase','phentolamine']
};
const options = p => p.locator('.med-filter select');
const rows = p => p.locator('.med-index > a:visible').evaluateAll(links => links.map(a => a.hash.slice(3)));
const checkFit = async (p, area) => assert(await p.locator(area).evaluate(el =>
  el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1),area);
async function page(width) {
  const p = await browser.newPage({viewport:{width,height:width===320?568:820},hasTouch:width<800,reducedMotion:'reduce'});
  p.on('pageerror',e=>issues.push(e.message));
  p.setDefaultTimeout(6000);
  return p;
}
async function visit(p, route) {
  await p.goto(new URL(route,base).href);
  await p.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready});
}
try {
  for (const width of [1440,390,320]) {
    const p = await page(width);
    await visit(p,'medications.html');
    const select = options(p);
    await select.waitFor();
    const list = await rows(p);
    assert.equal(list.length,32);
    const keys = await select.locator('option').evaluateAll(els => els.map(o=>o.value));
    assert.equal(keys[0],'');
    const all = new Set();
    for (const key of keys.slice(1)) {
      await select.selectOption(key);
      const drugs = await rows(p);
      assert(drugs.length,key);
      drugs.forEach(id => all.add(id));
      assert.deepEqual(drugs,list.filter(id=>drugs.includes(id)),key+' keeps alphabetical order');
      if (byUse[key]) assert.deepEqual(drugs,byUse[key],key);
      assert.equal(await p.locator('.med-clear').isVisible(),true);
      await checkFit(p,'.med-filter');
    }
    assert.deepEqual(all,new Set(list),'Every medication must have a documented indication');
    await select.selectOption('Pain relief');
    const search = p.locator('.med-search input');
    await search.fill('Fentanyl');
    assert.deepEqual(await rows(p),['fentanyl','fentanyl-lozenge']);
    await search.fill('Adenosine');
    assert.deepEqual(await rows(p),[]);
    await p.locator('.med-clear').click();
    assert.deepEqual(await rows(p),list);
    assert.equal(await select.inputValue(),'');
    await select.selectOption('Seizures');
    await p.locator('.med-index a[href="#d-midazolam"]').click();
    const matches = p.locator('#d-midazolam .med-match');
    assert.equal(await matches.count(),1);
    assert.match(await matches.innerText(),/Seizures/);
    assert.equal(await p.locator('#d-midazolam .med-use:visible').count(),2,'Keep both uses readable');
    await p.locator('[data-compare-with]').click();
    const popup = p.locator('#medPicker');
    await popup.getByRole('combobox').fill('Paralysis');
    assert.deepEqual(await popup.locator('[data-drug]:visible').evaluateAll(els=>els.map(e=>e.dataset.drug)),['d-rocuronium']);
    await popup.getByRole('combobox').press('Escape');
    await visit(p,'items.html#item-pressure-bandage+item-emergency-trauma-dressing');
    const facts = p.locator('#item-detail .item-differences:visible strong');
    const weights = p.locator('#item-detail .weight-difference:visible');
    assert.deepEqual(await facts.allTextContents(),['Yes','No']);
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await checkFit(p,'#item-detail');
    await p.locator('#item-choice').selectOption('item-normal-saline');
    assert.equal(await facts.count(),0,'Unrelated items must not inherit a comparison');
    await p.locator('#item-other-choice').selectOption('item-plasma');
    assert.deepEqual(await facts.allTextContents(),['0%','30%']);
    await p.locator('#item-choice').selectOption('item-stored-whole-blood');
    assert.deepEqual(await facts.allTextContents(),['100% if accepted','30%']);
    await p.locator('#item-other-choice').selectOption('item-stored-whole-blood');
    const first = p.locator('#item-variant'), other = p.locator('#item-other-variant');
    await other.selectOption(await first.inputValue());
    assert.equal(await weights.count(),0);
    assert.equal(await facts.count(),0);
    await other.selectOption('ACME_BloodBag_O_1000');
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await p.reload();
    await p.locator('dialog[open]').waitFor();
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await p.locator('#item-choice').selectOption('item-iv-start-kit');
    await p.locator('#item-other-choice').selectOption('item-20g-iv-catheter');
    assert.deepEqual(await facts.allTextContents(),['375mL/min','87.5mL/min']);
    await first.selectOption('ACME_IVStartKit_20g');
    assert.equal(await facts.count(),0,'Equal base flow must not be highlighted');
    await checkFit(p,'#item-detail');
    await p.close();
  }
  const p = await page(1440);
  await visit(p,'medications.html');
  await options(p).selectOption('Raised intracranial pressure');
  const list = await rows(p);
  for (const lang of ['de','fr','zh-CN','ar','en-US']) {
    await p.locator('#wiki-language').click();
    await p.locator('button[data-language="'+lang+'"]').click();
    await p.waitForFunction(code=>document.documentElement.lang===code,lang);
    assert.equal(await options(p).inputValue(),'Raised intracranial pressure');
    assert.equal(await p.locator('.med-filter span').innerText(), await options(p).locator('option:checked').textContent());
    assert.deepEqual(await rows(p),list);
    await checkFit(p,'.med-filter');
  }
  await p.close();
  assert.deepEqual(issues,[]);
  console.log('Checked filters for all 32 medications, matching uses, language changes, item differences and variants.');
} finally {
  await browser.close();
}
