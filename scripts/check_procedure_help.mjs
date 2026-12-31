import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const docs = new URL('../docs/', import.meta.url);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  const settings = new Set();
  let procedures = 0, restrictions = 0;
  for (const name of (await readdir(docs)).filter(name=>name.endsWith('.html'))) {
    const source = await readFile(new URL(name,docs),'utf8');
    if (!source.includes('class="skill-phase"') && !source.includes('class="skill-restriction"')) continue;
    const result = await page.evaluate(source=>{
      const main = new DOMParser().parseFromString(source,'text/html').querySelector('main');
      const fields = [...main.querySelectorAll('.skill-restriction')];
      const help = [...main.querySelectorAll('.sec:has(.skill-phase) details.skill-help')];
      return {
        ids:fields.map(field=>field.id),
        empty:fields.filter(field=>!field.matches('dt') || !field.nextElementSibling?.matches('dd') ||
          !field.nextElementSibling.textContent.trim()).map(field=>field.id),
        associated:help.map(panel=>panel.previousElementSibling?.querySelector('dt.skill-restriction')?.id),
        links:[...main.querySelectorAll('a[href^="settings.html#opt-"]')].map(a=>a.getAttribute("href").split("#")[1])
      };
    },source);
    assert.deepEqual(result.empty,[],name+' restrictions must explain the cause');
    assert(result.ids.every(id=>id.startsWith('restrictions-')),name+' restriction anchors');
    assert.equal(new Set(result.ids).size,result.ids.length,name+' unique restriction anchors');
    assert(result.associated.every(Boolean),name+' missing restrictions immediately above troubleshooting');
    result.links.forEach(hash=>settings.add(hash));
    restrictions += result.ids.length;
    procedures += result.associated.length;
  }
  // Placement and venting use one set of headings and one help panel.
  const chest = await readFile(new URL('chest.html',docs),'utf8');
  assert(await page.evaluate(source=>{
    const main = new DOMParser().parseFromString(source,'text/html').querySelector('main');
    return main.querySelector('#restrictions-chest-seal + dd #restrictions-venting') !== null;
  },chest), 'Keep both chest seal restrictions together');
  assert(procedures>=27 && restrictions>=37,'Preserve full procedures and inline restrictions');
  const options = await readFile(new URL('settings.html',docs),'utf8');
  assert(settings.size>=23,'Preserve contextual setting links');
  for (const id of settings) {
    assert(options.includes('class="opt-anchor" id="'+id+'"'),id+' missing in interactive settings');
  }
  const anchors = ['peripheral-iv','jugular-iv','field-iv'];
  for (const [index,width] of [320,390,820,1200,1440,1920].entries()) {
    await page.setViewportSize({width,height:width===320 ? 568 : 844});
    const anchor = '#restrictions-'+anchors[index%anchors.length];
    const language = index%2 ? 'de' : 'en-US';
    await page.goto(new URL('access.html?wiki-language='+language+anchor,docs).href);
    await page.waitForSelector('html:not([data-preparing])');
    await page.evaluate(async()=>{await WikiLanguage.ready; await document.fonts.ready;});
    const field = page.locator(anchor);
    await field.waitFor();
    assert.equal((await field.innerText()).toLowerCase()==='restrictions',language==='en-US');
    const section = page.locator('main .lesson-step:visible');
    const help = section.locator('details.skill-help');
    assert.equal(await help.evaluate(el=>el.open),false);
    await help.locator('summary').press('Enter');
    const complete = anchor === '#restrictions-peripheral-iv';
    for (const href of ['troubleshooting.html#iv-leak','troubleshooting.html#iv-no-flow',
      complete ? 'drip.html#fluid-loss-at-a-compromised-site' : '#iv-missed-vein']) {
      assert(await help.locator('a[href="'+href+'"]').isVisible(),anchor+' missing '+href);
    }
    if (complete) {
      assert(await help.locator('dt').count()>=3,anchor+' separate insertion, infiltration and flow');
    } else {
      assert.equal(await help.locator('dt').count(),0,anchor+' link to the shared troubleshooting steps');
    }
    const overflow = await section.evaluate(el=>[...el.querySelectorAll('.skill-restriction,.skill-restriction+dd,.skill-help,.skill-help dd')]
      .filter(el=>el.offsetWidth && el.scrollWidth>el.clientWidth+2).map(el=>el.textContent.slice(0,55)));
    assert.deepEqual(overflow,[],anchor+' overflow at '+width);
  }
  await page.goto(new URL('airway.html?wiki-language=en-US#restrictions-intubation',docs).href);
  await page.waitForSelector('html:not([data-preparing])');
  await page.locator('#restrictions-intubation+dd a').click();
  await page.waitForSelector('#opt-targets [aria-pressed=true]');
  assert.equal(await page.locator('#opt-setting').innerText(),'Endotracheal Intubation: Required Training');
  assert.deepEqual(errors,[]);
  console.log('Verified '+restrictions+' restrictions, '+procedures+' procedure panels and '+settings.size+' setting references.');
} finally { await browser.close(); }
