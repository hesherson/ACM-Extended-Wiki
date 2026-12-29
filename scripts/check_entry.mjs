import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const docs = resolve(import.meta.dirname, '../docs');
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const file = pathToFileURL(resolve(docs, 'medications.html')).href;
try {
  for (const width of [1440, 390]) {
    const reduce = width < 820;
    const page = await browser.newPage({ viewport:{width,height:860}, reducedMotion:reduce?'reduce':'no-preference' });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    // Inspect the page after the static cards arrive, before the directory code executes.
    const html = readFileSync(resolve(docs, 'medications.html'),'utf8').replaceAll('\r\n','\n');
    const marker = '<script src="wiki.js?v=';
    assert(html.includes(marker));
    const probe = '<script>window.beforeSetup = getComputedStyle(document.querySelector(".shell")).opacity;</script>';
    const source = html.replace(marker, probe+marker);
    await page.route('**/*', async route => {
      const name = new URL(route.request().url()).pathname.slice(1);
      if(name==='medications.html') return route.fulfill({contentType:'text/html',body:source});
      if(name==='Barlow-ExtraBold.ttf' || name==='RobotoCondensed.woff2') {
        await new Promise(resolve=>setTimeout(resolve,100));
        return route.fulfill({path:resolve(docs,name)});
      }
      if(name==='wiki.css' || name==='wiki.js') return route.fulfill({path:resolve(docs,name)});
      return route.abort();
    });
    await page.addInitScript(() => {
      window.entries = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const a = animate.call(this,frames,options);
        if (options?.id === 'guide-entry') {
          window.entries.push({start:frames[0].opacity, duration:options.duration, cards:[...document.querySelectorAll('main .drug:not([hidden])')].map(c=>c.id)});
        }
        return a;
      };
    });
    await page.goto('https://wiki.test/medications.html#d-atropine');
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-preparing'));
    assert.equal(await page.evaluate(() => window.beforeSetup),'0','Fallback cards flashed before setup');
    assert.equal(await page.locator('.shell').evaluate(el => getComputedStyle(el).opacity),'1');
    assert.deepEqual(await page.evaluate(() => window.entries.map(e=>e.cards)), reduce?[]:[['d-atropine']]);
    assert.deepEqual(await page.locator('main .drug:not([hidden])').evaluateAll(cards=>cards.map(c=>c.id)),['d-atropine']);
    for (const selector of ['#d-atropine', '#d-atropine+d-paracetamol']) {
      await page.evaluate(hash => {location.hash=hash},selector);
      await page.waitForFunction(pair => document.querySelector('main').classList.contains('comparing') === pair,selector.includes('+'));
      const rows = page.locator('.drug:not([hidden]) .med-brief');
      assert.equal(await rows.count(),selector.includes('+')?4:2);
      assert(await rows.evaluateAll(items=>items.every(row=>{
        const dt=row.querySelector('.med-label');
        const style=getComputedStyle(row);
        return style.borderTopWidth==='0px' && style.borderBottomWidth==='0px' && getComputedStyle(dt,'::after').content==='none';
      })), 'No horizontal rules beside labels or between rows');
    }
    assert.equal(await page.evaluate(() => window.entries.length),reduce?0:2);
    assert(await page.evaluate(() => entries.every(e => e.start === 0 && e.duration >= 150 && e.duration <= 250)),
      'Briefly fade in the selected content on both cold loads and direct jumps');
    // A cold navigation to a comparison must paint the selected pair directly.
    await page.goto('https://wiki.test/medications.html?reload=1#d-atropine+d-paracetamol');
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-preparing'));
    assert.equal(await page.evaluate(() => window.beforeSetup),'0');
    assert.equal(await page.locator('.drug:not([hidden])').count(),2);
    assert.equal(await page.locator('.drug.compare-first').getAttribute('id'),'d-atropine');
    assert.equal(await page.locator('.drug.compare-second').getAttribute('id'),'d-paracetamol');
    assert.deepEqual(await page.evaluate(() => window.entries.map(e=>e.cards)),reduce?[]:[['d-paracetamol','d-atropine']]);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width, 'verified initial layout, medication switch and label spacing');
  }
  const fallback = await browser.newPage({ javaScriptEnabled:false });
  await fallback.goto(file);
  assert.equal(await fallback.locator('.shell').evaluate(s=>getComputedStyle(s).opacity),'1');
  assert.equal(await fallback.locator('.drug:visible').count(),32);
} finally { await browser.close(); }
