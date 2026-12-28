import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';

const url = new URL('../docs/index.html#torso-zones', import.meta.url);
const labels = JSON.parse(readFileSync(new URL('../src/experimental/torso/labels.json',import.meta.url),'utf8'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.on('pageerror', error=>errors.push(error.message));
  page.setDefaultTimeout(6500);
  const map = page.locator('.tz-map img');
  const guide = page.locator('.tz-guide');
  await page.goto(url.href);
  await guide.waitFor();
  assert.equal(await guide.locator('button,.game-action,[data-hit],[data-result]').count(),0);
  assert.equal(await guide.locator('h3').count(),2);
  assert.equal(await guide.locator('li').count(),4);
  assert.match(await guide.innerText(),/trapped on the right/);
  const intro = await guide.locator('.tz-intro').allTextContents();
  assert.equal(intro.length, 3);
  assert.match(intro[0], /ACE traditionally groups torso wounds under "Body"/);
  assert.match(intro[1], /abdominal injuries and chest injuries separated/);
  assert.match(intro[2], /each wound’s location/);
  const keys = await guide.locator('.tz-label,.tz-intro,h3,li').allTextContents();
  assert(keys.every(text=>labels[text]),'The diagram and each point need translations.');
  for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:844});
    await map.evaluate(img=>img.decode());
    await map.click();
    const zoom = page.locator('.photo-dialog[open] img');
    await zoom.waitFor();
    assert(await zoom.evaluate(async img=>{await img.decode();return img.naturalWidth===224 && img.naturalHeight===276}));
    await page.keyboard.press('Escape');
    await zoom.waitFor({state:'hidden'});
    assert(await map.evaluate(el=>document.activeElement===el));
  }
  const languages = await page.locator('.language-list button').evaluateAll(list=>list.map(el=>el.dataset.language));
  for (const [i,code] of languages.entries()) {
    url.searchParams.set('wiki-language',code);
    await page.goto(url.href);
    await page.evaluate(()=>window.WikiLanguage.ready);
    assert.deepEqual(await guide.locator('.tz-label,.tz-intro,h3,li').allTextContents(),keys.map(k=>labels[k][i]),code);
    const [top,bottom]=await guide.locator('.tz-label').evaluateAll(list=>list.map(el=>el.getBoundingClientRect()));
    assert(top.bottom < bottom.top && top.right <= 320 && bottom.right <= 320,code+' torso label collision');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),code+' page width');
  }
  assert.deepEqual(errors,[]);
  console.log('Torso explanation, zoomable region diagram and all '+languages.length+' translations passed.');
} finally {await browser.close();}
