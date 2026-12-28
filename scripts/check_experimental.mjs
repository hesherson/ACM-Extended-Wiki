import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const base = pathToFileURL(resolve(import.meta.dirname,'../docs/index.html'));
const labels = JSON.parse(readFileSync(new URL('../src/locales/zone.json',import.meta.url),'utf8'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,390]) {
    const mobile = width < 820;
    const p = await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(6000);
    const visit = async path => {
      await p.goto(new URL(path,base).href);
      await p.evaluate(() => window.WikiLanguage.ready);
      await p.waitForSelector('html:not([data-preparing])');
    };
    const openNav = async () => { if (mobile) await p.locator('#navBtn').click(); };
    const enabled = () => p.evaluate(() => document.documentElement.classList.contains('experimental'));
    const link = p.locator('.zone-link');
    const zone = p.locator('#experimental-zone');
    const search = p.locator('#q');
    const exit = p.locator('#exitZone');
    const header = p.locator('.zone-mast');
    const visible = async tab => {
      const selected = p.locator('.zone-tabs [aria-current="true"]');
      assert.equal(await selected.getAttribute('href'), '#'+tab);
      assert(await p.locator('#'+tab).locator('..').locator('..').isVisible());
      assert.equal(await zone.locator('section:visible').count(),1);
      await p.waitForFunction(mobile=>{
        const y = document.querySelector('.zone-mast').getBoundingClientRect().top;
        return y >= (mobile ? 58 : 7) && y < (mobile ? 113 : 60);
      },mobile);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    await visit('index.html');
    assert(!await enabled() && !await zone.isVisible());
    assert.equal(await p.evaluate(() => typeof window.USRender), 'undefined');
    for (const [query,anchor] of [['torso zones','torso-zones'],['eFAST','efast'],['ultrasound','efast']]) {
      await search.fill(query);
      await p.locator('#qr a').first().waitFor();
      assert.equal(await p.locator('#qr a').first().getAttribute('href'),'index.html#'+anchor);
    }
    await search.press('Escape');
    await openNav();
    await link.click();
    await header.waitFor();
    await visible('torso-zones');
    await p.locator('.zone-tabs [href="#efast"]').click();
    await p.locator('.efast-guide').waitFor();
    await visible('efast');
    await p.goBack();
    await p.locator('.tz-guide').waitFor();
    await visible('torso-zones');
    await visit('airway.html#tube-depth');
    assert(await enabled(), 'The construction palette must persist across the wiki');
    assert(await p.evaluate(() => getComputedStyle(document.documentElement,'::before').backgroundImage.includes('repeating-linear-gradient')));
    await openNav();
    await p.locator('#nightBtn').click();
    await exit.click();
    assert(!await enabled());
    assert(await p.evaluate(() => document.documentElement.classList.contains('night')));
    assert.equal(new URL(p.url()).hash,'#tube-depth');
    await visit('index.html');
    assert(!await enabled());
    await visit('index.html#efast');
    await visible('efast');
    await p.locator('.zone-close').click();
    assert(!await enabled() && !await zone.isVisible());
    assert.equal(new URL(p.url()).hash,'');
    assert.equal(await p.evaluate(()=>scrollY),0);
    console.log('Experimental previews, search, history, night mode and exit passed at '+width+'px');
    await p.close();
  }
  const phone = await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
  phone.on('pageerror', e => errors.push(e.message));
  await phone.goto(base.href);
  const languages = await phone.locator('[data-language-picker] .language-list button').evaluateAll(nodes=>nodes.map(b=>b.dataset.language));
  assert.equal(languages.length,14);
  for (const [i,lang] of languages.entries()) {
    await phone.goto(new URL('?wiki-language='+lang+'#torso-zones',base).href);
    await phone.evaluate(()=>window.WikiLanguage.ready);
    assert.equal(await phone.locator('.zone-mast h2').textContent(),labels['Experimental Zone'][i]);
    assert.equal(await phone.locator('.zone-tabs a span').first().textContent(),labels['Torso zones'][i]);
    for (const fragment of ['#torso-zones','#efast']) {
      await phone.locator('.zone-tabs a[href="'+fragment+'"]').click();
      await phone.waitForSelector('.zone-tabs [aria-current="true"][href="'+fragment+'"]');
      const extra = await phone.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.equal(extra,0,lang+' '+fragment+' overflow');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Development previews fit at 320px across all 14 language packs.');
} finally { await browser.close(); }
