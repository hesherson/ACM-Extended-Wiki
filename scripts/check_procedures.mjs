import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readdir, readFile} from 'node:fs/promises';

const docs = new URL('../docs/', import.meta.url);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  const guides = (await readdir(docs)).filter(name=>name.endsWith('.html'));
  let count = 0;
  for (const name of guides) {
    const source = await readFile(new URL(name,docs),'utf8');
    if (!source.includes('class="skill-phase"')) continue;
    const checks = await page.evaluate(source=>{
      const article = new DOMParser().parseFromString(source,'text/html').querySelector('main');
      return [...article.querySelectorAll('.sec:has(.skill-phase)')].map(section=>{
        const phases = [...section.querySelectorAll('.skill-phase,.skill-help')];
        return {
          anchor:section.querySelector('.sec-head :is(h2,h3)').id,
          order:phases.map(e=>e.dataset.phase?.[0]||'h').join(''),
          gear:!!section.querySelector('.gear-icon'),
          prepared:[...section.querySelectorAll('.skill-help')].every(e=>e.matches('details:not([open])') &&
            e.firstElementChild.matches('summary') && e.childElementCount>1)
        };
      });
    },source);
    for (const {anchor,order,gear,prepared} of checks) {
      const note = name+'#'+anchor;
      assert(order.startsWith(gear ? 'er' : 'r'),note+' equipment and requirements');
      assert.match(order,/rp+ch/,note+' steps, confirmation and help');
      assert(prepared,note+' starts with troubleshooting closed');
      count++;
    }
  }
  assert(count>=24,'Keep procedure coverage across the guides');

  const topics = ['airway.html#inflate-cuff','airway.html#confirm-intubation','ventilator.html#ventway-startup',
    'access.html#ej-access','chest.html#needle-decompression','bleeding.html#junctional-haemorrhage-amp-aajt-s'];
  for (const [i,width] of [320,390,820,1200,1440,1920].entries()) {
    await page.setViewportSize({width,height:width===320?568:844});
    const url = new URL(topics[i],docs);
    await page.goto(url.href);
    await page.waitForSelector('html:not([data-preparing])');
    const title = page.locator(url.hash);
    await title.waitFor();
    const section = title.locator('xpath=ancestor::section[contains(concat(" ",normalize-space(@class)," ")," sec ")][1]');
    const help = section.locator('details.skill-help').first();
    assert.equal(await help.evaluate(el=>el.open),false);
    const summary = help.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert(await help.evaluate(el=>el.open));
    const facts = await section.evaluate(el=>[...el.querySelectorAll('.skill-phase, .skill-help, .skill-help summary')]
      .filter(el=>el.offsetWidth && el.scrollWidth>el.clientWidth+2).map(el=>el.textContent.slice(0,45)));
    assert.deepEqual(facts,[],topics[i]+' overflows at '+width);
    await summary.click();
    assert.equal(await help.evaluate(el=>el.open),false);
  }
  assert.deepEqual(errors,[]);
  console.log('Verified '+count+' procedures, anchored steps, keyboard and disclosure layout.');
} finally { await browser.close(); }
