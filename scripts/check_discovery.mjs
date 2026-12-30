import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const base = process.argv[2] || pathToFileURL(resolve(import.meta.dirname, '../docs/index.html')).href;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  async function visit(path) {
    await page.goto(new URL(path,base).href, {waitUntil:'domcontentloaded'});
    await page.evaluate(() => window.WikiLanguage.ready);
    await page.evaluate(() => document.fonts.ready);
  }
  const active = () => page.locator('.guide-tabs [aria-expanded="true"]').getAttribute('id');
  const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
  await visit('index.html');
  assert.equal(await page.locator('.home-group:visible,.home-personal:visible').count(),0);
  await page.locator('#tab-start-here').click();
  const links = page.locator('#panel-start-here .task-link');
  const lessons = ['physics','menu','bleeding','airway','breathing','monitors','ov_bleeding','ov_intro'];
  assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href').split('.')[0])),lessons);
  assert.equal(await links.first().getAttribute('href'),'physics.html?learn=1#pressure-flow');
  assert.equal(await links.first().locator('strong').innerText(),'Physics in ACME');
  assert.equal(await links.first().locator('span').innerText(),'Pressure and flow');
  for (const [width,height] of [[320,568],[390,844],[820,800],[980,780],[1024,768],[1200,800],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await fits();
    await page.locator('.guide-tabs').evaluate(el=>el.scrollIntoView({block:'start'}));
    assert(await links.nth(1).evaluate(el => el.getBoundingClientRect().bottom < innerHeight && el.offsetHeight >= 44), width+' second shortcut');
    const photos = page.locator('#panel-start-here .start-photos');
    if (await photos.isVisible()) {
      await links.first().focus();
      const firstPhoto = photos.locator('[data-preview]:visible');
      assert.equal(await firstPhoto.getAttribute('href'),'physics.html?learn=1#pressure-flow');
      assert.equal(await firstPhoto.locator('img').getAttribute('src'),'img/game/field-hospital-550-cord.png');
      await firstPhoto.locator('img').evaluate(img=>img.decode());
      await page.locator('#panel-start-here [data-scene="cpr"]').hover();
      assert.equal(await photos.locator('[data-preview]:visible').getAttribute('data-preview'),'cpr');
      await page.locator('#panel-start-here [data-scene="bandages"]').focus();
      assert.equal(await photos.locator('[data-preview]:visible').getAttribute('data-preview'),'bandages');
    } else {
      assert(await links.first().evaluate(a => a.offsetWidth > a.closest('.home-guides').clientWidth*.93),
        width+' empty preview column');
    }
  }
  await page.locator('#tab-start-here').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await active(),'tab-symptoms');
  await page.keyboard.press('ArrowRight');
  assert.equal(await active(),'tab-quick-reference');
  await page.keyboard.press('End');
  assert.equal(await active(),'tab-practice');
  await page.goBack();
  await page.locator('#panel-quick-reference').waitFor();
  await page.goBack();
  await page.locator('#panel-symptoms').waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});
  await visit('index.html#quick-reference');
  assert.equal(await active(),'tab-quick-reference');
  // Short lists now fit with search still visible. Test the header
  // shortcut in a short viewport where the search really scrolls away.
  await page.setViewportSize({width:390,height:550});
  await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  await page.locator('#mSearch').waitFor();
  await page.locator('#mSearch').click();
  await page.locator('#mSearch').waitFor({state:'hidden'});
  await page.setViewportSize({width:390,height:844});
  await page.keyboard.press('Escape');
  const q = page.locator('#q');
  const first = page.locator('#qr a').first();
  const examples = {
    'ov_bleeding.html#start-cpr':['CPR','How do I do CPR?','CPR steps','perform CPR','start compressions','chest compressions','no pulse'],
    'settings.html#opt-cpr-stamina-rate':['CPR stamina drain'],
    'settings.html#medication-options':['CPR settings'],
    'descriptors.html#fracture-inspection':['broken arm','broken leg','fractured arm','my arm is broken'],
    'access.html':['vascular access'],
    'chest.html':['chest injury','chest wounds'],
    'breathing.html#chest-examination':['listen to lungs','auscultate chest'],
    'airway.html#quick-assessment':['check airway','airway blocked','open the airway'],
    'breathing.html#breathing-assessment':["patient isn't breathing",'what do I do if my patient is not breathing?'],
    'troubleshooting.html#pressure-dropping':['blood pressure keeps dropping','low BP'],
    'troubleshooting.html#iv-no-flow':["IV isn't working",'iv not running'],
    'troubleshooting.html#ventway-alarms':['Ventilator keeps alarming','ventilator beeping'],
    'obtunded.html#assessment-and-treatment':["patient won't wake up",'how do I wake him up?'],
    'monitors.html#spot-checks':['check pulse','check blood pressure'],
    'index.html#start-here':['where do I start?','new player']
  };
  for (const [href, queries] of Object.entries(examples)) {
    for (const query of queries) {
      await q.fill(query);
      assert.equal(await first.getAttribute('href'), href, query);
    }
  }
  const before = page.url();
  await q.fill('zzzzzzzzz');
  await q.press('Enter');
  assert.equal(page.url(),before);
  assert.equal(await page.locator('#qr [data-suggestion]').count(),3);
  await first.click();
  await page.locator('#panel-symptoms').waitFor();
  await page.locator('#tab-start-here').click();
  await links.first().click();
  for (const [i,slug] of lessons.entries()) {
    const lesson = page.locator('main.page-'+slug+' .lesson-nav:visible');
    assert.equal((await lesson.locator('bdi').textContent()).trim(),(i+1)+' / '+lessons.length);
    if (slug === 'physics') {
      assert.equal(await lesson.getAttribute('data-previous'),'index.html#start-here');
      assert.equal(await lesson.locator('a[rel="next"]').getAttribute('data-next-section'),'Assessment');
    }
    if (slug === 'menu') assert.equal(await lesson.getAttribute('data-previous'),'physics.html?learn=1#pressure-flow');
    await fits();
    await lesson.locator('a[rel="next"]').click();
  }
  await page.locator('#panel-quick-reference').waitFor();
  await visit('ov_bleeding.html#start-cpr');
  assert.equal(await page.locator('.lesson-nav:visible').count(),0);
  assert(await page.locator('#start-cpr').isVisible());
  assert(await page.locator('section:has(> .sec-head > #start-cpr) img[src$="tempus-pro.png"]').count());
  await page.locator('main .lesson-step:visible .sec-head .reader-save').first().click();
  await visit('airway.html#endotracheal-tube-checks');
  const pair = page.locator('.procedure-pair');
  assert.equal(await pair.locator('ol > li').count(),3);
  assert.equal(await page.locator('.procedure-pair + ol').getAttribute('start'),'4');
  assert(await pair.locator('.scope-shot img').isVisible());
  await visit('index.html#home');
  assert(await page.locator('main.page-index .guide-tabs').isVisible());
  const resume = page.locator('.home-continue a');
  assert.equal(await resume.getAttribute('href'),'airway.html#endotracheal-tube-checks');
  assert(await page.locator('.home-saved a[href="ov_bleeding.html#start-cpr"]').isVisible());
  await resume.click();
  await page.locator('#endotracheal-tube-checks').waitFor();
  await visit('index.html#home');
  await page.setViewportSize({width:320,height:568});
  const codes = await page.locator('button[data-language]').evaluateAll(buttons => buttons.map(b => b.dataset.language));
  for (const code of codes.filter(c => !c.startsWith('en-'))) {
    await page.locator('button[data-language="' + code + '"]').evaluate(button => button.click());
    await page.waitForFunction(code => document.documentElement.lang === code, code);
    await page.evaluate(() => document.fonts.ready);
    assert.notEqual(await page.locator('#tab-start-here').textContent(),'Start here',code);
    for (const tab of await page.locator('.guide-tabs button').all()) {
      await tab.click();
      await fits();
      assert(await tab.evaluate(t => t.offsetHeight >= 44 && t.scrollWidth <= t.offsetWidth+1),code);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Checked beginner path, symptom searches, CPR, empty results, tab history, thumbnails and inline procedure photos.');
} finally {
  await browser.close();
}
