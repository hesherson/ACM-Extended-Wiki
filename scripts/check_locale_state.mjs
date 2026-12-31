import {revealSection} from './reader.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '../docs');
const base = new URL(process.argv[2] || 'https://wiki.test/');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  if (base.hostname === 'wiki.test') {
    await context.route('https://wiki.test/**', route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({path:resolve(root, file)});
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== base.origin) errors.push('External request ' + url.origin);
  });
  const ready = () => page.evaluate(() => window.WikiLanguage.ready);
  const select = async code => {
    const url = page.url();
    const phone = page.viewportSize().width < 820;
    if (phone) await page.locator('#navBtn').click();
    await page.locator('#wiki-language').click();
    await page.locator('button[data-language="' + code + '"]').click();
    await page.waitForFunction(code => document.documentElement.lang === code, code);
    if (phone) await page.keyboard.press('Escape');
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => localStorage.getItem('acmWikiLanguage')), code);
    assert.equal(context.pages().length, 1);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), code + ' overflow');
  };

  await page.goto(new URL('items.html', base).href);
  await ready();
  const group = page.locator('#item-group');
  await group.selectOption({index:1});
  const category = await group.inputValue();
  const rows = page.locator('summary.item-card:visible');
  await rows.first().click();
  await rows.nth(1).click();
  // The native details toggle commits the deep link on a later task.
  await page.waitForURL(url => new URLSearchParams(url.hash.split('?')[1]).getAll('open').length === 2);
  const open = page.locator('.item-disclosure[open]');
  const purpose = open.first().locator('.item-use');
  const intro = page.locator('.item-intro');
  const original = [await intro.textContent(),await purpose.textContent()];
  const titles = await open.locator('.item-copy strong').allTextContents();
  const places = await open.locator('.item-places').allTextContents();
  const languages = await page.locator('button[data-language]').evaluateAll(list => list.map(b => b.dataset.language));
  await select('de');
  await page.reload();
  await ready();
  assert.equal(await page.locator('html').getAttribute('lang'),'de');
  assert.equal(await open.count(),2);
  await page.setViewportSize({width:390,height:844});
  for (const code of languages.filter(l => !l.startsWith('en')).reverse()) {
    await select(code);
    assert.equal(await group.inputValue(),category);
    const labels = await page.evaluate(() => {
      const names = [...document.querySelectorAll('.item-section-head h2')].map(h => h.textContent);
      const byName = new Intl.Collator(document.documentElement.lang, {numeric:true,sensitivity:'base'});
      return {
        names, sorted:[...names].sort(byName.compare),
        filter:[...document.querySelector('#item-group').options].slice(1).map(option => option.label),
        compare:[...document.querySelectorAll('.item-switch select')].map(select =>
          [...select.children].map(group => group.label))
      };
    });
    assert.deepEqual(labels.names,labels.sorted,code + ' headings');
    assert.deepEqual(labels.filter,labels.sorted,code + ' category filter');
    for (const choices of labels.compare) assert.deepEqual(choices,labels.sorted,code + ' comparison');
    assert.deepEqual(await open.locator('.item-copy strong').allTextContents(),titles);
    assert.deepEqual(await open.locator('.item-places').allTextContents(),places);
    assert.notEqual(await purpose.textContent(),original[1]);
    assert.notEqual(await intro.textContent(),original[0]);
  }
  await select('en-US');
  assert.deepEqual([await intro.textContent(),await purpose.textContent()], original);
  await select('de');
  await page.setViewportSize({width:1440,height:900});
  await page.goto(new URL('medications.html#d-fentanyl',base).href);
  await ready();
  assert.equal(await page.locator('html').getAttribute('lang'),'de');
  assert.equal(await page.locator('#d-fentanyl .supply-label').textContent(),'Packung');
  assert.equal(await page.locator('#d-atropine .med-or').textContent(),'oder');
  const use = page.locator('#d-fentanyl .med-use').first();
  const translated = await page.evaluate(() => WikiLanguage.text('Pain relief'));
  assert.notEqual(translated,'Pain relief');
  assert.equal(await use.textContent(),translated);
  await page.locator('button[data-compare-with]').click();
  await page.locator('#medPicker [role=combobox]').fill('Morphine');
  await page.locator('#medPicker [data-drug="d-morphine"]').click();
  await page.locator('button[data-compare-right]').waitFor();
  const cards = page.locator('.drug:not([hidden])');
  const headings = () => cards.evaluateAll(rows => rows.map(card =>
    [...card.querySelector('.med-columns').children].slice(1).map(label => label.textContent.trim())));
  assert.deepEqual(await headings(),[['Dosis','Wirkmaximum','Plateau'],['Dosis','Wirkmaximum','Plateau']]);
  const doses = await cards.locator('.med-amount').allTextContents();
  await select('es');
  assert.deepEqual(await headings(),[['Dosis','Pico','Meseta'],['Dosis','Pico','Meseta']]);
  assert.deepEqual(await cards.locator('.med-amount').allTextContents(),doses);
  await select('en-US');
  assert.equal(await use.textContent(),'Pain relief');
  assert.deepEqual(await headings(),[['Dose','Peak','Plateau'],['Dose','Peak','Plateau']]);
  assert.deepEqual(await cards.locator('.med-amount').allTextContents(),doses);
  assert.equal(await page.locator('button[data-compare-right]').getAttribute('value'),'d-morphine');
  await page.setViewportSize({width:390,height:844});
  await page.goto(new URL('menu.html',base).href);
  await ready();
  await select('ar');
  assert.equal(await page.locator('ol.steps').first().evaluate(list => getComputedStyle(list).direction),'rtl');
  await select('en-US');

  // Keep the English structure and each original control on the same step.
  // Checking the nodes also detects replacing multiple li elements with one.
  for (const file of ['bleeding.html','airway.html','breathing.html','chest.html']) {
    await page.goto(new URL(file,base).href);
    await ready();
    const selector = 'main .fact-list > li,main ol.steps > li,main .procedure-facts > :is(dt,dd),main .game-action,main .mouse-key';
    const rows = page.locator(selector);
    const originalRows = await rows.allTextContents();
    assert(originalRows.length > 20);
    const structure = await page.evaluateHandle(sel => [...document.querySelectorAll(sel)].map(node => [node,node.parentNode]),selector);
    for (const code of [...languages.filter(c => c !== 'en-US'),'en-US']) {
      await select(code);
      const issue = await page.evaluate(({structure,selector}) => {
        const current = document.querySelectorAll(selector);
        if (structure.length !== current.length) return 'Changed point count';
        for (const [index, [node,parent]] of structure.entries()) {
          if (node !== current[index] || node.parentNode !== parent) return 'Moved point or control ' + index;
          if (/\[\d+\]/.test(node.textContent)) return 'Unresolved control in ' + node.textContent;
        }
        return '';
      },{structure,selector});
      assert.equal(issue,'',file + ' ' + code + ' ' + issue);
      if (file === 'chest.html' && code === 'es') {
        const slider = page.locator('[data-seal-position]');
        await revealSection(slider);
        await slider.evaluate(el => {
          el.value = '5';
          el.dispatchEvent(new Event('input', {bubbles:true}));
        });
        assert.match(await slider.getAttribute('aria-valuetext'), /aire/);
        assert.match(await page.locator('[data-seal-caption]').textContent(), /aire/);
      }
      if (file === 'chest.html' && ['pl','pt'].includes(code)) {
        const heading = page.locator('main #chest-seals-and-thoracostomy');
        assert.equal((await heading.textContent()).trim(),
          code === 'pl' ? 'Rany klatki piersiowej' : 'Feridas no tórax');
      }
      if (file === 'bleeding.html') {
        const popup = await page.evaluate(async () => {
          const term = [...document.querySelectorAll('main .gl')].find(b => TERMS[b.dataset.t][1].includes('\n'));
          // The glossary heading introduces the term. The popup must use
          // that same heading and shorten later mentions in each language.
          const template = document.createElement('template');
          template.innerHTML = WikiGuides['glossary.html'].html;
          const row = template.content.getElementById('term-'+term.dataset.t);
          WikiLanguage.preview(row);
          const expected = [...row.querySelectorAll('.gt,.gd li')].map(el=>el.textContent);
          term.click();
          await new Promise(resolve => requestAnimationFrame(resolve));
          const actual = [...document.querySelectorAll('#glpop .glpop-t,#glpop .glpop-d li')].map(li => li.textContent);
          document.querySelector('#glpop .glpop-x').click();
          return {expected,actual};
        });
        assert.deepEqual(popup.actual, popup.expected, code + ' glossary popup');
        const pressure = page.locator('.sec:has(#direct-pressure-over-a-fracture) .procedure-facts').first();
        const limit = pressure.locator('dd').nth(1).locator('li');
        assert.equal(await limit.count(),5);
        assert.equal((await limit.nth(1).textContent()).includes('Have a teammate check the pulse'), code.startsWith('en'), code);
        assert.match(await limit.first().textContent(),/60/);
        assert.match(await limit.last().textContent(),/2[.,]7.*3[.,]2/);
        assert.match(await pressure.locator('dd').nth(2).textContent(),/Stop Direct Pressure.*RMB.*MMB/);
        if (!code.startsWith('en')) assert.doesNotMatch(await limit.first().textContent(),/Holding pressure on a limb/);
      }
    }
    assert.deepEqual(await rows.allTextContents(),originalRows);
    await structure.dispose();
  }
  await page.goto(new URL('infusions.html#medication-mixtures-and-preparation',base).href);
  await ready();
  for (const code of [...languages.filter(c => c !== 'en-US'),'en-US']) {
    await select(code);
    const steps = await page.evaluate(async () => {
      const guide = document.querySelector('[data-mixture-recipe]');
      const buttons = [...guide.querySelectorAll('[data-mixture-go]')];
      buttons[1].click();
      await new Promise(resolve => requestAnimationFrame(resolve));
      return {
        caption: document.getElementById(buttons[1].getAttribute('aria-labelledby')).textContent,
        visible: guide.querySelector('.mixture-step:not([hidden]) h5').textContent,
        count: guide.querySelector('[data-mixture-step-count]').textContent
      };
    });
    assert.equal(steps.caption,steps.visible,code + ' preparation step label');
    assert.match(steps.count,/2.*4/);
    if (!code.startsWith('en')) assert.doesNotMatch(steps.count,/Step 2 of 4/);
  }
  await page.goto(new URL('glossary.html',base).href);
  await ready();
  const quantities = {ru:['2 предмета','5 предметов'], pl:['2 przedmioty','5 przedmiotów'],
    uk:['2 предмети','5 предметів'], ar:['عنصران','5 عناصر'], 'zh-CN':['2件物品','5件物品']};
  for (const code of [...languages.filter(c => c !== 'en-US'),'en-US']) {
    await select(code);
    const state = await page.evaluate(() => {
      const order = new Intl.Collator(document.documentElement.lang,{sensitivity:'base',numeric:true});
      const titles = [...document.querySelectorAll('.glist .gt')].map(node => node.textContent);
      return {
        sorted: titles.every((title,i) => !i || order.compare(titles[i-1],title) <= 0),
        counts: ['2 items','5 items'].map(window.WikiLanguage.text),
        status: document.querySelector('.term-filter [role="status"]').textContent,
        expected: window.WikiLanguage.text(titles.length + ' terms')
      };
    });
    assert(state.sorted, code + ' glossary order');
    assert.equal(state.status,state.expected,code + ' term count');
    if (quantities[code]) assert.deepEqual(state.counts,quantities[code]);
  }
  assert.deepEqual(errors,[]);
  console.log('Checked in place translation, persistent language, guide steps, controls, open items, filters and medication comparisons.');
} finally {
  await browser.close();
}
