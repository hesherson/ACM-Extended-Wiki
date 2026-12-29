import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  const visit = async file => {
    await page.goto(new URL('../docs/'+file,import.meta.url).href);
    await page.evaluate(() => WikiLanguage.ready);
  };
  const choose = async code => {
    await page.evaluate(code=>document.querySelector('button[data-language="'+code+'"]').click(),code);
    await page.waitForFunction(code=>document.documentElement.lang===code,code);
  };
  await visit('index.html#home');
  const q = page.locator('#q'), top = page.locator('#qr a').first();
  const checks = {
    'What does CPR stand for?':'glossary.html#term-cpr',
    'how do I start an intravenous line':'access.html#iv-catheter-slideshow',
    'how do I place a chest seal':'chest.html#chest-seal',
    'what is an EKG?':'glossary.html#term-ecg',
    'rapid sequence intubation':'glossary.html#term-rsi',
    'What does OTFC mean?':'glossary.html#term-otfc',
    'OTFC':'medications.html#d-fentanyl-lozenge',
    'TXA vs ketamine':'medications.html#d-tranexamic-acid-txa+d-ketamine',
    'adrenaline vs norepi':'medications.html#d-epinephrine+d-norepinephrine',
    'lignocaine vs morphine':'medications.html#d-lidocaine+d-morphine',
    'fentanyl lozenge vs fentanyl':'medications.html#d-fentanyl-lozenge+d-fentanyl',
    'noradrenaline vs norepi':'medications.html#d-norepinephrine',
    'What is mean arterial pressure?':'glossary.html#term-map'
  };
  for (const [query,href] of Object.entries(checks)) {
    await q.fill(query);
    assert.equal(await top.getAttribute('href'),href,query);
  }
  assert.equal(await top.locator('.tb-h').textContent(),'Mean arterial pressure (MAP)');
  assert.equal(await top.locator('.answer').textContent(),'Average pressure in the arteries over one heartbeat.');
  await q.press('Enter');
  await page.locator('#term-map:visible').waitFor();
  assert.equal(await page.evaluate(()=>location.hash),'#term-map');
  await visit('index.html#home');
  const languages = await page.locator('button[data-language]').evaluateAll(buttons=>buttons.map(b=>b.dataset.language));
  const targets = {
    CPR:'ov_bleeding.html#start-cpr', MAP:'#term-map', BVM:'breathing.html#positive-pressure-and-circulation',
    ECG:'#term-ecg', CO:'#term-cardiac-output', 'DO₂':'^(physics.html#oxygen-delivery|oxygen.html)$',
    PEEP:'#term-peep', 'SpO₂':'#term-spo2', 'EtCO₂':'#term-etco2', NPA:'airway.html#npa', OPA:'airway.html#opa',
    ETT:'airway.html#endotracheal-tube-checks', ICP:'#term-icp', TBI:'^(tbi.html|glossary.html#term-tbi)$',
    SV:'#term-stroke-volume', CPP:'physics.html#brain-perfusion', BP:'monitors.html#spot-checks', VT:'#term-vt',
    HR:'monitors.html#spot-checks', AED:'^(items.html#item-aed|glossary.html#term-aed)$'
  };
  assert.equal(languages.length,16);
  for (const lang of languages) {
    await choose(lang);
    const links = await page.evaluate(keys=>{
      const names = WikiPacks.abbreviations.get(WikiLanguage.current)?.terms || WikiAbbreviations.english;
      const q = document.getElementById('q');
      return keys.map(key=>{
        q.value=names[key];
        q.dispatchEvent(new Event('input',{bubbles:true}));
        const result=document.querySelector('#qr a:not([data-suggestion])');
        return [key,q.value,result?.getAttribute('href')];
      });
    },Object.keys(targets));
    for (const [key,text,href] of links) {
      const target = targets[key];
      if (target.startsWith('^')) assert.match(href,new RegExp(target),lang+' '+text);
      else assert.equal(href,target.startsWith('#')?'glossary.html'+target:target,lang+' '+text);
    }
  }

  await choose('en-US');
  await page.setViewportSize({width:390,height:844});
  await visit('airway.html#airway-adjuncts');
  const term = page.locator('main .sec:visible .gl[data-t="bvm"]').first();
  const dialog=page.locator('#glpop');
  await term.focus();
  await term.press('Enter');
  await dialog.waitFor({state:'visible'});
  const title=await dialog.locator('.glpop-t').textContent();
  const lines=await dialog.locator('li').allTextContents();
  assert.equal(title,'Bag valve mask (BVM)');
  assert.equal(lines.length,2);
  assert(!lines.some(line=>line.includes('Bag valve mask')));
  await page.keyboard.press('Tab');
  assert(await dialog.locator('.glpop-x').evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert(await term.evaluate(el=>el===document.activeElement));
  await visit('glossary.html');
  assert.equal(await page.locator('#term-bvm .gt').textContent(),title);
  assert.deepEqual(await page.locator('#term-bvm li').allTextContents(),lines);
  const repeated=await page.locator('.gitem').evaluateAll(rows=>rows.filter(row=>{
    const name=row.querySelector('.gt').textContent.replace(/\s*\([^()]+\)$/,'').toLowerCase();
    const desc=row.querySelector('.gd').textContent.trim().toLowerCase();
    return !desc || desc.startsWith(name+'.');
  }).map(row=>row.id));
  assert.deepEqual(repeated,[]);
  await page.locator('.term-filter input').fill('EKG');
  await page.locator('#term-ecg').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log('Checked glossary definitions, drug aliases, keyboard focus and 20 first results in all 16 language choices.');
} finally {
  await browser.close();
}
