import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const base = new URL('../docs/', import.meta.url);
const words = JSON.parse(readFileSync(new URL('../src/locales/abbreviations.json',import.meta.url)));
const errors = [];
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  const page = await browser.newPage({offline:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  async function open(file) {
    await page.goto(new URL(file,base).href);
    await page.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready;});
    await page.locator('html:not([data-preparing]) main').waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file);
  }
  await open('physics.html#perfusion');
  const lesson = page.locator('.sec:has(#perfusion)');
  const facts = await lesson.locator('.study-facts').allTextContents();
  assert.match(facts[1],/DO₂ is how much/);
  assert.doesNotMatch(facts[1],/oxygen delivery/i);
  assert.match(facts[2],/intracranial pressure \(ICP\).*mean arterial pressure \(MAP\).*find CPP/);
  assert.doesNotMatch(facts[2],/cerebral perfusion pressure/i);
  await lesson.locator('.law-links a[href="oxygen.html#oxygen-delivery-do2"]').click();
  await page.locator('#oxygen-delivery-do2').waitFor();
  const section = page.locator('.sec:has(#oxygen-delivery-do2)');
  const initial = await section.textContent();
  for (const abbr of ['CaO₂','DO₂','SpO₂','CO','VO₂','HR','SV']) {
    assert.equal(initial.split('('+abbr+')').length,2,abbr+' introduced once');
  }
  assert.match(initial,/CO is HR multiplied by stroke volume \(SV\)/);
  assert.match(initial,/DO₂ depends on CO and CaO₂/);
  assert(await section.locator('.gl').count()>0,'Glossary shortcuts survive');
  for (const locale of [...Object.keys(words),'en-GB','en-US']) {
    await page.evaluate(language=>new Promise(resolve=>{
      window.addEventListener('wiki-language-change',()=>resolve(),{once:true});
      document.querySelector('button[data-language="'+language+'"]').click();
    }),locale);
    const shown = await section.textContent();
    // Verify the published dictionary and its rendering together. IV in a
    // hemorrhage classification must survive every locale and word order.
    if (words[locale]) {
      const facts=JSON.parse(readFileSync(new URL('../src/locales/facts/'+locale+'.json',import.meta.url)));
      const keys=['Severe hypoxia or class IV hemorrhage','No cuff / NIBP failed','Pupils: PERRL.'];
      const labels=await page.evaluate(keys=>{
        const root=document.createElement('main');
        const translated=keys.map(key=>WikiLanguage.text(key));
        for (const value of translated) {
          const p=document.createElement('p');
          p.textContent=value;
          root.append(p);
        }
        WikiAbbreviations.apply(root,WikiLanguage.current,WikiLanguage.text,(node,value)=>node.data=value);
        return [...root.children].map((p,i)=>[translated[i],p.textContent]);
      },keys);
      labels.forEach(([original,rendered],i)=>{
        assert.equal(rendered,original,locale+' '+keys[i]);
        if (facts[keys[i]]) assert.equal(original,facts[keys[i]],locale+' '+keys[i]);
      });
    }
    assert.doesNotMatch(shown,/\(([A-Za-z₂]+)\)\s*\(\1\)/,locale);
    assert.match(shown,/CaO₂/,locale);
    assert.match(shown,/VO₂/,locale);
    assert((await page.locator('html').getAttribute('lang'))===locale);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),locale);
  }
  assert.equal(await section.textContent(),initial,'Changing languages must not compound expansions');
  await open('ov_bleeding.html');
  assert.equal(await page.locator('main h1').textContent(),'Cardiopulmonary resuscitation (CPR)');
  assert.equal(await page.locator('#start-cpr').textContent(),'Start CPR');
  assert(await page.locator('.game-action').filter({hasText:/^Begin CPR$/}).count());
  await open('airway.html#airway-adjuncts');
  const adj = page.locator('.sec:has(#opa)');
  assert.match(await adj.textContent(),/An oropharyngeal airway \(OPA\)/);
  assert.match(await adj.textContent(),/a nasopharyngeal airway \(NPA\).*an OPA/);
  assert.equal(await adj.locator('.game-action').filter({hasText:/^Insert NPA$/}).count(),1);
  await open('medications.html#d-atropine');
  const card = page.locator('#d-atropine');
  assert.equal(await card.locator('.med-route-key').textContent(),'Intravenous (IV) · Intraosseous (IO) · Intramuscular (IM)');
  assert.match(await card.locator('.med-briefs').textContent(),/Raises HR\./);
  assert.deepEqual(await card.locator('.med-route').allTextContents(),['IV / IO','IM']);
  assert.doesNotMatch(await card.locator('.med-timing').textContent(),/\((?:IV|IO|IM)\)/,'Route key already visible');
  assert.equal(await page.locator('#d-adenosine .med-timing h4').first().textContent(),'Hardcore IV / IO push');
  await open('circulation.html#critical-vitals-progression');
  assert.match(await page.locator('main').textContent(),/Severe hypoxia or class IV hemorrhage/);
  assert.match(await page.locator('main').textContent(),/pressure support rises linearly/);
  await open('iv-sets.html#line-snag');
  assert.match(await page.locator('main').textContent(),/intraosseous.*\(IO\)/i);
  await open('monitors.html#tempus-pro');
  assert.match(await page.locator('main').textContent(),/Measure NIBP starts a reading/);
  assert.equal(await page.locator('th .table-value').filter({hasText:/NIBP failed/}).first().textContent(),'No cuff / NIBP failed');
  assert.equal(await page.locator('b').filter({hasText:/Distance Limit/}).first().textContent(),'AED Distance Limit');
  await open('glossary.html#term-cpr');
  const entry = page.locator('#term-cpr');
  assert.equal(await entry.locator('.gt').textContent(),'Cardiopulmonary resuscitation (CPR)');
  assert.match(await entry.locator('.gd').textContent(),/^Chest compressions/);
  await open('ventilator.html#ventilation-modes');
  const modes=page.locator('.sec:has(#ventilation-modes) table');
  assert.equal(await modes.locator('tbody th .table-value').first().textContent(),'SIMV VC PS');
  assert.match(await modes.locator('tbody td .table-value').first().textContent(),
    /Synchronized intermittent mandatory ventilation \(SIMV\) uses volume control \(VC\).*pressure support \(PS\)/);
  assert.match(await modes.locator('tbody tr').nth(1).textContent(),/SIMV uses pressure control \(PC\)/);
  await open('troubleshooting.html#vent-oxygen-supply');
  assert.equal(await page.locator('#vent-oxygen-supply').textContent(),'O2 SUPPLY');
  await open('quick-reference.html');
  assert.equal(await page.locator('.print-sheet .print-terms').count(),7);
  assert(await page.locator('.print-terms:has-text("Intranasal (IN)")').count()>0);
  // Long terms in a localized key must not force an eighth sheet.
  for (const code of ['en-US','fr','ru','de']) {
    if (code!=='en-US') await open('quick-reference.html?wiki-language='+code);
    for (const format of ['A4','Letter']) {
      const pdf = await page.pdf({format,landscape:true,preferCSSPageSize:true});
      assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,7,code+' '+format);
    }
  }

  // Exercise independent, initially hidden and live content with the exact
  // same renderer as the offline reader. A hidden panel never claims a term
  // from the sentence that follows it.
  const samples=await page.evaluate(()=>{
    function render(pageClass,html) {
      const root=document.createElement('main');
      root.className=pageClass;
      root.innerHTML=html;
      WikiAbbreviations.apply(root,'en-US',String,(node,shown)=>node.data=shown);
      return [...root.querySelectorAll('p')].map(el=>el.textContent);
    }
    return [
      ...render('page-monitors','<section class="sec"><details><p>MAP</p></details><p>MAP and mean arterial pressure</p></section>'+
        '<section class="sec"><p>MAP and <strong>MAP</strong></p><p>HR 80 BPM</p><p>SpO2 and SpO₂</p></section>'),
      ...render('page-ventilator','<div class="tp-note"><p>12 BPM</p><p>VTi and VTe</p></div>'),
      ...render('page-circulation','<p>VT with a pulse</p><p>Use the body map.</p>'+
        '<p>Class IV blood loss. Check the IV before starting an IV push.</p>'),
      ...render('page-infusions','<p>A leaking IV also delivers less medication.</p><p>5mg IV.</p>'),
      ...render('page-descriptors','<p>Pupils: PERRL.</p><p>PERRL</p>'),
      ...render('page-blood','<p>Blood and IV contains the cooler and 550 cord.</p><p>The donor needs an IV.</p>')
    ];
  });
  assert.deepEqual(samples,[
    'Mean arterial pressure (MAP)','Mean arterial pressure (MAP) and MAP','Mean arterial pressure (MAP) and MAP',
    'Heart rate (HR) 80 beats per minute (BPM)','Peripheral oxygen saturation (SpO2) and SpO2',
    '12 breaths per minute (BPM)','Inspired tidal volume (VTi) and expired tidal volume (VTe)',
    'Ventricular tachycardia (VT) with a pulse','Use the body map.',
    'Class IV blood loss. Check the intravenous line (IV) before starting an IV push.',
    'A leaking intravenous line (IV) also delivers less medication.','5mg IV.',
    'Pupils: PERRL.','Pupils equal, round and reactive to light (PERRL)',
    'Blood and IV contains the cooler and 550 cord.','The donor needs an intravenous line (IV).'
  ]);
  assert.deepEqual(errors,[]);
  console.log('Checked topic boundaries, language changes, glossary, device context, actions, routes and print keys offline.');
} finally { await browser.close(); }
