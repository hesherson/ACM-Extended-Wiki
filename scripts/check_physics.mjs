import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {checkGuideLayout, waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const base = new URL('../docs/', import.meta.url);
try {
  for (const [width,lang] of [[1366,'en'],[390,'de'],[320,'ar']]) {
    const page = await browser.newPage({offline:true,viewport:{width,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    page.on('pageerror', e => errors.push(e.message));
    async function open(file, anchor) {
      const url = new URL(file+'.html#'+anchor,base);
      if (lang !== 'en') url.searchParams.set('wiki-language',lang);
      await page.goto(url.href);
      await page.evaluate(() => window.WikiLanguage.ready);
      await page.locator('html:not([data-preparing]) #'+anchor).waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), url.href);
    }
    await open('physics','poiseuille');
    await checkGuideLayout(page);
    assert.equal(await page.locator('main .sec').count(),7);
    assert.equal(await page.locator('.law-source:visible').count(),0);
    assert.equal(await page.locator('main .sec:not(:has(.law-links a))').count(),0);
    const links = page.locator('main .law-source');
    assert.equal(await links.count(),18);
    for (const law of await links.all()) {
      assert(await law.locator('button[data-code-line][data-code-path]').count());
      assert(await law.evaluate(el=>el.hasAttribute('data-extra-stats')));
    }
    if (lang !== 'en') assert.notEqual(await page.locator('#poiseuille').innerText(),'Poiseuille’s law');
    if (lang === 'en') {
      assert.match(await page.locator('main').innerText(),/fixed boost/);
      const next = page.locator('main .lesson-next:visible');
      await next.click();
      await waitForGuide(page,'physics.html#gas-laws');
      await page.locator('#boyle').waitFor();
      await page.goBack();
      await page.locator('#poiseuille').waitFor();
    }
    await page.locator('#statsToggle').evaluate(el=>el.click());
    const source = links.first().locator('[data-code-path$="fnc_getIVFlowRate.sqf"]');
    await source.click();
    const code = page.locator('#codeView[open] pre code');
    await code.waitFor();
    assert.match(await code.textContent(),/_base \* 1\.5/);
    assert.match(await code.textContent(),/ACME_iv20gFlowFactor/);
    await page.keyboard.press('Escape');
    await open('physics','boyle');
    assert(await page.locator('main [data-code-path$="fn_altitudeTick.sqf"]').isVisible());
    assert.equal(await page.locator('main #poiseuille').isVisible(),false);
    assert.match(await page.locator('.law-source bdi:visible').first().innerText(),/P₁ \/ P₂/);
    await open('menu','tccc-card');
    const form = page.locator('main .menu-frame img[src$="/tccc.png"]');
    await form.evaluate(img=>img.decode());
    assert.equal(await form.evaluate(img=>img.naturalWidth),1920);
    assert(await page.locator('main [data-code-path$="fnc_receiveData.sqf"]').isVisible());
    await open('bleeding','direct-pressure-over-a-fracture');
    const topic = page.locator('main .sec:has(#direct-pressure-over-a-fracture)');
    assert.match(await topic.innerText(),/60/);
    if (lang === 'en') assert.match(await topic.innerText(),/chest or abdomen takes both hands/);
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Checked physics, hidden formulas, offline source, direct pressure and the TCCC form in three layouts.');
} finally { await browser.close(); }
