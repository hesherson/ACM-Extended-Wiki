import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Check what a reader can see without opening Stats for Nerds. Keep each
// example with its preconditions, including when the guide is read offline.
const rules = [
  ['monitors', 'spot-checks', /60mmHg.*70mmHg.*80mmHg.*8mmHg/],
  ['monitors', 'tempus-pro', /hemoglobin.*concentration unchanged.*20mins/],
  ['monitors', 'tempus-ls', /120J.*50J.*50J.*10J/],
  ['descriptors', 'capillary-refill', /5\.1L.*90mmHg.*3s.*4s/],
  ['access', 'what-changes-actual-flow', /90%.*100%/],
  ['iv-sets', 'hang-bag', /500mL.*250mL.*100%.*50%.*secondary clamp.*0\.4°C.*37°C/],
  ['infusions', 'preparing-and-flushing-medication', /stage 2 infiltration.*1\.6mL.*16%.*16s/],
  ['blood', 'choose-blood', /250mL or 500mL.*platelets/],
  ['airway', 'surgical-airway', /loose strap.*75%/i],
  ['breathing', 'positive-pressure-and-circulation', /1\.5L.*airway is blocked/],
  ['chest', 'thoracostomy', /65% lower.*300mL.*40%/],
  ['chest', 'how-pneumothorax-improves', /50%.*12s.*30cmH₂O/],
  ['oxygen', 'spo2-and-poor-perfusion', /2\.4 times.*2\.5L.*5L/],
  ['ventilator', 'battery-and-vehicle-power', /60%.*500mL.*247mL/],
  ['clotting', 'secure-a-clot', /25%.*5\.1L.*15%/],
  ['bleeding', 'junctional-haemorrhage-amp-aajt-s', /10% of its original rate.*30% of its original rate/],
  ['ov_bleeding', 'cpr-fatigue', /60s.*heavier gear/],
  ['shock', 'stroke-volume-and-resistance', /same roll.*4\.2L/],
  ['circulation', 'cardioversion-and-defibrillation', /60s.*10 percentage points.*120s/],
  ['injuries', 'infection', /630mL.*1\.19L/],
  ['tbi', 'positioning-treatment-and-transport', /Mannitol leaves sodium unchanged/],
  ['cbrn', 'cbrn', /10%.*85%.*full reading/],
  ['warming', 'temperature-and-recovery', /800mL.*75%/],
  ['flight', 'pre-flight-checks', /airflow and altitude.*80%/],
  ['transport', 'evacuate', /unconscious.*casualties.*own side/]
];

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({offline:true,reducedMotion:'reduce'});
  await page.addInitScript(()=>{ if (window === window.top) localStorage.setItem('acm.swipeHint.1','1'); });
  page.setDefaultTimeout(9000);
  page.on('pageerror',err=>errors.push(err.message));
  const widths = [320,390,820,1200,1440,1920];
  for (const [n,[guide,id,expected]] of rules.entries()) {
    const width = id === 'secure-a-clot' ? 1200 : widths[n % widths.length];
    await page.setViewportSize({width,height:width === 320 ? 568 : 860});
    await page.goto(new URL('../docs/'+guide+'.html#'+id,import.meta.url).href);
    await page.waitForSelector('html:not([data-preparing])');
    await page.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready;});
    const lesson = page.locator('main .lesson-step:not([hidden])').filter({has:page.locator('#'+id)});
    await lesson.waitFor();
    const text = (await lesson.innerText()).replace(/\s+/g,' ');
    if (!expected.test(text)) errors.push(id+': missing '+expected);
    if (await lesson.locator('[data-source-topic="'+id+'"]').count() !== 1) errors.push(id+': missing code');
    if (!await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)) errors.push(id+': overflow');
    if (id === 'secure-a-clot') {
      const intact = await lesson.locator('dt').filter({hasText:'Electrocardiogram'}).evaluate(label=>{
        const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const start=walker.currentNode.data.indexOf('Electrocardiogram');
          if(start<0)continue;
          const range=document.createRange();
          range.setStart(walker.currentNode,start);
          range.setEnd(walker.currentNode,start+'Electrocardiogram'.length);
          return range.getClientRects().length===1;
        }
        return false;
      });
      if (!intact) errors.push(id+': split ECG label');
    }
  }
  await page.goto(new URL('../docs/index.html',import.meta.url).href);
  await page.waitForSelector('html:not([data-preparing])');
  const search = page.locator('#q');
  const first = page.locator('#qr a').first();
  for (const [phrase,target] of [
    ['blood in chest','chest.html#fluid-drainage'],
    ['place a chest tube','chest.html#chest-tube'],
    ['finger thoracostomy','chest.html#thoracostomy'],
    ['burn shock','injuries.html#burns'],
    ['drugs during CPR','infusions.html#preparing-and-flushing-medication'],
    ['no radial pulse','monitors.html#spot-checks'],
    ['cuff pressure drops','iv-sets.html#pressure-infuser'],
    ['primary bag stopped','iv-sets.html#piggyback']
  ]) {
    await search.fill(phrase);
    assert.equal(await first.getAttribute('href'),target,phrase);
  }
  assert.deepEqual(errors,[]);
  console.log('Verified '+rules.length+' section examples, code shortcuts and offline layout across six screen widths.');
} finally {
  await browser.close();
}
