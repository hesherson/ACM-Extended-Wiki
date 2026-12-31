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
    const checkPrinciples = async (sections,principles) => {
      assert.equal(await page.locator('main .sec').count(),sections);
      assert.equal(await page.locator('main .study-facts').count(),principles);
      const headings = page.locator('main h3[id]:has(+ .info-body .study-facts),main h3[id]:has(+ .study-facts)');
      const titles = await headings.evaluateAll(els => els.map(h => {
        const link = document.querySelector('.skill-links a[href="#'+h.id+'"]');
        return {title:h.textContent,side:link?.textContent};
      }));
      assert.equal(titles.length,principles);
      for (const {title,side} of titles) {
        assert.match(title,/[（(].+[）)]$/, 'Every principle needs a term or symbol');
        assert.equal(side,title,'Article and topic tree must agree');
      }
      const rows = await page.locator('main .study-facts').evaluateAll(blocks => blocks.map(block =>
        [...block.querySelectorAll('dt')].map(dt=>dt.textContent.trim())));
      for(const row of rows) {
        assert.equal(row.length,3);
        if(lang==='en') assert.deepEqual(row,['What it is','Why it’s used','How it’s used']);
        else assert(!row.includes('What it is'));
      }
      const points = page.locator('main .study-facts dd:not(:has(ul)), main .study-facts li, .climb-study small');
      for (const point of await points.allTextContents()) {
        assert.doesNotMatch(point.trim(), /\.\s+\p{Lu}|。(?=\S)/u, 'Keep each principle to one thought per line: ' + point);
      }
      assert.equal(await page.locator('main .sec:not(:has(.law-links a))').count(),0);
      const refs = page.locator('main .law-source');
      assert.equal(await refs.count(),principles);
      for (const law of await refs.all()) {
        assert(await law.locator('button[data-code-line][data-code-path]').count());
        assert(await law.evaluate(el=>el.hasAttribute('data-extra-stats')));
      }
    };
    await checkPrinciples(10,23);
    assert.equal(await page.locator('.law-source:visible').count(),0);
    if (lang !== 'en') assert.notEqual(await page.locator('#poiseuille').innerText(),'Poiseuille’s law');
    if (lang === 'en') {
      assert.match(await page.locator('main').innerText(),/1\.75/);
      const next = page.locator('main .lesson-next:visible');
      await next.click();
      await waitForGuide(page,'physics.html#gas-laws');
      await page.locator('#boyle').waitFor();
      await page.goBack();
      await page.locator('#poiseuille').waitFor();
    }
    await page.locator('#statsToggle').evaluate(el=>el.click());
    const source = page.locator('main .law-source:visible [data-code-path$="fnc_getIVFlowRate.sqf"]').first();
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
    await open('physics-flight','pressure-oxygen');
    await checkGuideLayout(page);
    await checkPrinciples(5,11);
    const panel=page.locator('.climb-study');
    await panel.waitFor();
    const results=()=>panel.locator('dd').allTextContents();
    const outside=await results();
    if (lang==='en') assert.deepEqual(outside,['74.3%','87%','134.6%']);
    await panel.locator('input[value="30"]').check();
    const extra=await results();
    assert.equal(extra[0],outside[0]);
    assert.notEqual(extra[1],outside[1]);
    assert.equal(extra[2],outside[2]);
    await panel.locator('input[value="sea"]').check();
    const cabin=await results();
    assert.equal(cabin[0],cabin[2]);
    assert.equal(cabin[1],extra[1]);
    await panel.locator('input[value="21"]').check();
    assert.deepEqual(await results(),cabin);
    await panel.locator('input[value="ambient"]').check();
    const range=panel.locator('input[type=range]');
    await range.press('Home');
    assert.deepEqual(await results(),cabin);
    await range.press('End');
    if (lang==='en') {
      assert.equal(await range.inputValue(),'16000');
      const low=await results();
      assert(Number.parseFloat(low[1])<78 && Number.parseFloat(low[2])>180);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if (lang==='en') {
      const bookmark = panel.locator('h4 .reader-save');
      await bookmark.click();
      assert.equal(await range.inputValue(),'16000','Saving the climb keeps its settings');
      await bookmark.click();
    }
    await panel.locator('.climb-head > button').click();
    assert.deepEqual(await results(),outside);
    assert.equal(await range.inputValue(),'8000');
    await open('physics','oxygen-delivery');
    assert.match(await page.locator('#oxygen-delivery').textContent(),/DO₂/);
    assert.match(await page.locator('#brain-perfusion').textContent(),/CPP/);
    await page.locator('.law-links a[href="oxygen.html#oxygen-delivery-do2"]').click();
    await page.locator('#oxygen-delivery-do2').waitFor();
    assert.match(await page.locator('#topic-oxygen-delivery-model').textContent(),/DO₂/);
    assert.match(await page.locator('#page-oxygen').textContent(),/DO₂/);
    const terms = await page.locator('main .lesson-step:visible dt').allTextContents();
    for (const abbreviation of ['CaO₂','CO','DO₂','VO₂']) {
      assert(terms.some(text=>text.includes(abbreviation)),abbreviation);
    }
    await open('oxygen','delivery-calculator');
    for (const [key,symbol] of Object.entries({sv:'SV',co:'CO',hb:'Hb',delivery:'DO₂'})) {
      const result = page.locator('strong[data-do2-result="'+key+'"]');
      assert((await result.evaluate(el=>el.parentElement.textContent)).includes(symbol));
    }
    await open('glossary','term-oxygen-delivery');
    const filter=page.locator('.term-filter input');
    await filter.fill(await page.evaluate(()=>WikiLanguage.text('Fick’s principle')));
    await page.locator('#term-fick-principle').waitFor();
    for (const [key,slug] of [['DO2','delivery'],['VO₂','consumption'],['CaO2','content']]) {
      await filter.fill(key);
      await page.locator('#term-oxygen-'+slug).waitFor();
    }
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
