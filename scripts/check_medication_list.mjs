import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const url = new URL(process.argv[2] || pathToFileURL(resolve(import.meta.dirname,'../docs/medications.html')));
if (!url.pathname.endsWith('/medications.html')) url.pathname = url.pathname.replace(/\/?$/, '/medications.html');
url.hash = '';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];

async function checkDirectory(page) {
  const cards = await page.locator('.drug[id]').evaluateAll(cards =>
    cards.map(c => [c.id,c.querySelector('.dn').textContent.trim(),c.querySelector('.med-vial').src]));
  const locale = await page.locator('html').getAttribute('lang');
  cards.sort((a,b) => a[1].localeCompare(b[1],locale,{sensitivity:'base',numeric:true}));
  assert.equal(cards.length,32);
  const index = page.locator('.med-index');
  assert(await index.isVisible(),'The list must be visible on entry');
  assert.equal(await index.locator('details').count(),0);
  assert(await index.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const rows = index.locator(':scope > a:visible');
  const links = await rows.evaluateAll(list => list.map(a =>
    [a.hash.slice(1),a.textContent.trim(),a.querySelector('img')?.src]));
  assert.deepEqual(links,cards,'Each row needs the correct icon and game name in alphabetical order');
  const icons = rows.locator('img:visible');
  assert.equal(await icons.count(),cards.length);
  const widths = await icons.evaluateAll(imgs => imgs.map(i => i.getBoundingClientRect().width));
  assert(widths[0] > 0 && new Set(widths).size === 1,'Reserve a fixed column for icons');
  return cards;
}

async function checkSelector(page,side,expected,exclude) {
  const control = page.locator('button[data-compare-' + side + ']');
  await control.click();
  const choices = await page.locator('#medPicker [role=option]:visible').evaluateAll(options =>
    options.map(option => [option.dataset.drug,option.textContent.trim(),option.querySelector('img')?.src]));
  assert.deepEqual(choices,expected.filter(([id]) => id !== exclude),
    'Comparison choices keep the names, icons and order while excluding the other medication');
  await page.keyboard.press('Escape');
  assert.equal(await control.getAttribute('aria-expanded'),'false');
}

try {
  for (const width of [1440,820,390,320]) {
    const page = await browser.newPage({viewport:{width,height:width === 320 ? 568 : 820},
      hasTouch:width<820,reducedMotion:'reduce'});
    page.on('pageerror',e => errors.push(e.message));
    const index = page.locator('.med-index');
    const panel = page.locator('#sbNow');
    const input = page.locator('.med-search input');
    await page.goto(url.href);
    await page.evaluate(() => window.WikiLanguage.ready);
    let expected = await checkDirectory(page);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await input.fill('Fentanyl');
    assert.deepEqual(await index.locator('a:visible').evaluateAll(list => list.map(a => a.hash)),
      ['#d-fentanyl','#d-fentanyl-lozenge']);
    await input.fill('');
    assert.equal(await index.locator('a:visible').count(),expected.length);
    await index.locator('a[href="#d-amiodarone"]').click();
    await page.locator('#d-amiodarone .dn').waitFor();
    if (width < 1200) {
      assert(await index.isHidden());
      await panel.click();
      assert(await index.isVisible());
    }
    await page.goto(url.href + '#d-fentanyl');
    await page.reload();
    await page.locator('#d-fentanyl .dn').waitFor();
    if (width < 1200) assert(await index.isHidden(),'Direct links open the card');
    await checkSelector(page,'with',expected,'d-fentanyl');
    await page.locator('button[data-compare-with]').click();
    await page.locator('#medPicker [role=combobox]').fill('Morphine');
    await page.locator('#medPicker [data-drug="d-morphine"]').click();
    await page.locator('button[data-compare-right]').waitFor();
    if (width === 1440) {
      await page.locator('#wiki-language').click();
      await page.locator('button[data-language="de"]').click();
      await page.waitForFunction(() => document.documentElement.lang === 'de');
      expected = await page.evaluate(rows => rows.map(([id,name,src]) => [id,WikiLanguage.text(name),src])
        .sort((a,b) => a[1].localeCompare(b[1],'de',{sensitivity:'base',numeric:true})),expected);
      assert.equal(expected.find(([id]) => id === 'd-paracetamol')[1],'Paracetamol');
      assert.equal(await page.locator('.med-index').isVisible(),false,'Comparison uses the full reading area');
    }
    await checkSelector(page,'left',expected,'d-morphine');
    await checkSelector(page,'right',expected,'d-fentanyl');
    assert.equal(await page.locator('button[data-compare-left]').getAttribute('value'),'d-fentanyl');
    assert.equal(await page.locator('button[data-compare-right]').getAttribute('value'),'d-morphine');
    await page.locator('button[data-compare-close]').click();
    await page.locator('button[data-compare-with]').waitFor();
    if (width === 1440) assert.deepEqual(await checkDirectory(page),expected);
    await page.close();
  }

  const local = await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  local.on('pageerror',e => errors.push(e.message));
  await local.goto(url.href+'#d-paracetamol+d-epinephrine');
  await local.waitForSelector('button[data-compare-right]');
  async function selectLanguage(code) {
    await local.locator('#wiki-language').click();
    await local.locator('button[data-language="'+code+'"]').click();
    await local.waitForFunction(language => WikiLanguage.current === language,code);
  }
  const codes = await local.locator('[data-language-picker] button[data-language]').evaluateAll(all => all.map(b => b.dataset.language));
  for (const code of codes) {
    await selectLanguage(code);
    const rows = await local.locator('.med-index a').evaluateAll(links => links.map(a => {
      const id = a.hash.slice(1);
      return [id, a.textContent, document.querySelector('#'+id+' .dn').textContent,
        document.querySelector('#choice-'+id).textContent];
    }));
    assert.equal(rows.length,32);
    const order = new Intl.Collator(code,{sensitivity:'base',numeric:true});
    assert.deepEqual(rows,[...rows].sort((a,b) => order.compare(a[1],b[1])),code+' medication order');
    for (const [id,title,card,choice] of rows) {
      assert(title && title === card && title === choice,code+' '+id+' text must agree');
    }
    assert.equal(new URL(local.url()).hash,'#d-paracetamol+d-epinephrine');
  }
  await selectLanguage('en-GB');
  for (const [id,name] of [['paracetamol','Paracetamol'],['epinephrine','Adrenaline'],['norepinephrine','Noradrenaline']]) {
    assert.equal(await local.locator('#d-'+id+' .dn').textContent(),name);
  }
  await local.locator('button[data-compare-close]').click();
  await local.locator('button[data-compare-with]').waitFor();
  for (const name of ['Acetaminophen','Paracetamol','Adrenaline','Epinephrine','Noradrenaline','Norepinephrine']) {
    await local.locator('.med-search input').fill(name);
    const id = /^(?:acet|para)/i.test(name) ? 'paracetamol' : /^nor/i.test(name) ? 'norepinephrine' : 'epinephrine';
    assert(await local.locator('#d-'+id+' .dn').isVisible(),name);
  }
  await selectLanguage('en-US');
  assert.equal(await local.locator('#d-paracetamol .dn').textContent(),'Acetaminophen');
  await local.close();

  const effects = await browser.newPage({viewport:{width:1440,height:800},reducedMotion:'no-preference'});
  effects.on('pageerror',e => errors.push(e.message));
  await effects.clock.install();
  await effects.goto(url.href+'#d-esketamine');
  await effects.locator('#d-esketamine .med-ripple-name').waitFor();
  const mist = effects.locator('.med-mist');
  const strength = () => mist.evaluate(el => Number(el.style.getPropertyValue('--strength')));
  assert.equal(await mist.count(),0,'A direct link should not add effects');
  const row = effects.locator('.med-index a[href="#d-esketamine"]');
  await row.click({clickCount:3});
  assert.equal(await strength(),.06,'All three clicks must register without bookmarking');
  const name = effects.locator('#d-esketamine .med-ripple-name');
  await name.evaluate(b => { for(let i=0;i<46;i++) b.click(); });
  assert.equal(await strength(),.98);
  await name.evaluate(b => b.click());
  assert.equal(await strength(),1,'The fiftieth press reaches full strength');
  await name.evaluate(b => b.click());
  assert.equal(await strength(),1);
  assert.equal(await effects.locator('.med-bloom').count(),1);
  await effects.clock.runFor(750);
  assert.equal(await mist.count(),0);
  await name.press('Enter');
  assert.equal(await strength(),.02,'A new burst starts from one');
  await effects.keyboard.press('Escape');
  assert.equal(await mist.count(),0);
  await effects.locator('.med-index a[href="#d-ketamine"]').click();
  const ketamine = effects.locator('#d-ketamine .med-ripple-name');
  await ketamine.waitFor();
  await ketamine.evaluate(b => b.click());
  assert.equal(await strength(),.04);
  await effects.emulateMedia({reducedMotion:'reduce'});
  await mist.waitFor({state:'detached'});
  await ketamine.click();
  assert.equal(await mist.count(),0,'Reduced motion skips the overlay');
  await effects.close();

  const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:800}});
  await plain.goto(url.href);
  await checkDirectory(plain);
  await plain.locator('.med-index a[href="#d-calcium-gluconate"]').click();
  await plain.waitForURL(href => href.hash === '#d-calcium-gluconate');
  assert.deepEqual(errors,[]);
  console.log('Checked 32 alphabetical medication rows, icons, search, comparisons, language change and static links.');
} finally {
  await browser.close();
}
