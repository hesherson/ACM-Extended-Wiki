import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { revealSection } from './reader.mjs';

const docs = new URL('../docs/', import.meta.url);
const source = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const names = JSON.parse(source('item-names.json'));
const masses = JSON.parse(source('item-weights.json'));
const variants = Object.values(JSON.parse(source('items.json'))).flat().flatMap(item => item.variants);
const images = new Map(variants.map(v => [v.key,v.image]));
const firstAid = [
  ['ACE_tourniquet','Tourniquet (CAT)','45g / 1MU','Apply Tourniquet'],
  ['ACME_PressureBandage','Pressure Bandage','27g / 0.6MU','Pressure Bandage'],
  ['ACME_EmergencyTraumaDressing','Emergency Trauma Dressing (ETD)','91g / 2MU','Emergency Trauma Dressing']
];

function weight(key) {
  assert(Number.isFinite(masses[key]),'Missing mass for ' + key);
  const lb = masses[key] / 10;
  const kg = lb / 2.2046;
  return (kg >= 1 ? kg.toFixed(2)+'kg' : Math.round(kg*1000)+'g') + ' / ' + masses[key] + 'MU';
}

async function checkWoundMarks(wound, texture) {
  const icons = await wound.locator('img').evaluateAll(async nodes => {
    await Promise.all(nodes.map(node => node.decode()));
    const words = document.createRange();
    words.selectNodeContents(nodes[0].closest('.junctional-link,b').firstChild);
    const last = Array.from(words.getClientRects()).at(-1);
    return nodes.map(node => {
      const box = node.getBoundingClientRect();
      return {file:node.getAttribute('src'), alt:node.getAttribute('alt'),
        inline:box.top < last.bottom && box.bottom > last.top,
        height:box.height, line:parseFloat(getComputedStyle(node.parentElement).lineHeight)};
    });
  });
  assert.deepEqual(icons.map(i=>i.file), [
    'img/mod/'+texture+'_rightarm_ca.png','img/mod/'+texture+'_leftleg_ca.png'
  ]);
  assert(icons.every(i=>i.alt==='' && i.inline && i.height>0 && i.height<=i.line),
    'Junctional wound marks must fit on the text line without repeating its name');
}

async function checkJunctionalTreatments(page) {
  const section = page.locator('main .sec:has(#junctional-haemorrhage-amp-aajt-s)');
  await revealSection(section);
  const states = section.locator('b:has(> .map-mark .wound-marks)');
  assert.deepEqual(await states.allTextContents(), ['[packed]', '[Wrapped]', '[XStat]']);
  await checkWoundMarks(states.nth(0), 'junctionalwound_packed');
  await checkWoundMarks(states.nth(1), 'junctionalwrap');
  await checkWoundMarks(states.nth(2), 'junctionalwound_xstat');
}

async function checkFirstAid(page, localized = false) {
  const items = page.locator('main .sec:visible [data-gear]');
  const wound = items.first().locator('a[href="#junctional-haemorrhage-amp-aajt-s"]');
  await checkWoundMarks(wound, 'junctionalwound');
  for (const [i,[key,title,value,action]] of firstAid.entries()) {
    const item = items.nth(i);
    assert.equal(await item.getAttribute('data-gear'),key);
    const heading = item.locator('.item-line > :is(h3,h4,h5)');
    const actions = item.locator('.item-line > .item-actions');
    assert.equal(await heading.innerText(),title);
    const weightLine = item.locator('.gear-weight');
    assert.equal(await weightLine.innerText(),(localized ? 'Gewicht: ' : 'Weight: ')+value);
    assert(await weightLine.evaluate(el => parseFloat(getComputedStyle(el).fontSize) < parseFloat(getComputedStyle(document.body).fontSize)));
    assert.equal(await item.locator('.item-line > .gear-icon').count(),1);
    assert.equal(await actions.locator('.game-action').innerText(),action);
    assert.equal(await actions.locator('.action-label').innerText(), localized ? 'Aktion:' : 'Action:');
    if (!localized) {
      assert.deepEqual(await item.locator('.procedure-facts > dt').allTextContents(),
        ['Advantage','Disadvantage','Limit',...(key==='ACE_tourniquet' ? ['Recheck'] : [])],title+' facts');
    }
    const [line,buttons] = await Promise.all([weightLine.boundingBox(),actions.boundingBox()]);
    assert(buttons.y >= line.y + line.height - 1,title+' actions must sit beneath the weight');
  }
}

async function checkGuides(page) {
  let count = 0;
  for (const guide of ['bleeding','airway','access','chest','breathing','blood','cbrn','fluids','injuries',
      'iv-sets','menu','monitors','transport','ventilator','warming']) {
    const html = source('content/' + guide + '.html');
    const declarations = [...html.matchAll(/\bdata-gear="([^"]+)"/g)].map(match => match[1]);
    assert(declarations.length || html.includes('data-equipment='),guide+' must include equipment');
    await page.goto(new URL(guide + '.html' + (guide === 'bleeding' ? '#hemorrhage-classes' : ''), docs).href);
    await page.evaluate(async () => { await window.WikiLanguage.ready; await document.fonts.ready; });
    assert.deepEqual(await page.locator('main [data-gear]').evaluateAll(items=>items.map(el=>el.dataset.gear)),
      declarations,guide+' should retain every declared item');
    if (guide === 'bleeding') {
      await checkFirstAid(page);
      await checkJunctionalTreatments(page);
    }
    assert.equal(await page.locator('main [data-gear] .item-line :is(h3,h4,h5) :is(img,a.map-mark)').count(),0,guide+' inventory names must stay clear of map artwork');
    const sections = page.locator('main .sec:has([data-gear],.gear-row)');
    for (const section of await sections.all()) {
      await revealSection(section);
      const rows = await section.evaluate(async el => {
        // Test the actual images, including lazy images far below the fold.
        for (const icon of el.querySelectorAll('.gear-icon')) {
          icon.scrollIntoView({block:'center',behavior:'instant'});
          // Let the browser schedule a lazily loaded image after a section change.
          if (!icon.complete) await new Promise((resolve,reject) => {
            const timeout = setTimeout(()=>reject(new Error('Image did not load: '+icon.src)),4000);
            icon.addEventListener('load',()=>{clearTimeout(timeout);resolve();},{once:true});
            icon.addEventListener('error',()=>reject(new Error(icon.src)),{once:true});
          });
          await icon.decode();
        }
        return [...el.querySelectorAll('.item-line:has(> .gear-icon),.gear-row')].map(row => {
          const art = row.querySelector('.gear-icon');
          const title = row.querySelector(':scope > :is(h3,h4,h5,strong,select)');
          const value = row.querySelector('.gear-weight bdi');
          const key = row.dataset.key || row.closest('[data-gear]').dataset.gear;
          const icon = art.getBoundingClientRect(), name = title.getBoundingClientRect();
          const mass = row.querySelector('.gear-weight')?.getBoundingClientRect();
          return {key, src:art.getAttribute('src'), loaded:art.naturalWidth > 0 && icon.width > 0,
            aligned:!mass || (mass.top >= name.bottom - 1 && Math.abs(mass.left - name.left) < 1),
            before:icon.right <= name.left + 1 || (row.closest('.gauge-card') && icon.bottom <= name.top + 1),
            title:title.selectedOptions?.[0].text ?? title.textContent.trim(),
            weight:value?.innerText, visible:name.height > 0 && (!value || value.getBoundingClientRect().width > 0)};
        });
      });
      const local = await section.locator('[data-gear]').evaluateAll(items=>items.flatMap(el=>el.dataset.gear.split(' ')));
      for (const key of local) assert(rows.some(row=>row.key === key),guide+' missing equipment row '+key);
      for (const row of rows) {
        const key = row.key;
        assert(row.loaded && row.visible,key+' needs a visible name, inventory image and weight');
        assert(row.before,key+' inventory image should precede the name');
        assert(row.aligned,key+' weight must start beneath the name');
        assert.equal(row.src,images.get(key),key+' image');
        if (masses[key]) assert.equal(row.weight,weight(key),key+' mass');
        else assert.equal(row.weight,undefined,key+' is a placed object');
        const title = firstAid.find(entry=>entry[0] === key)?.[1] || names[key];
        const display = key === 'ACME_HPMK' ? 'NAR HPMK (HPMK-I)' : title.replace(' [0]','');
        assert.equal(row.title,display,key+' in game name');
        count++;
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),page.url()+' overflow');
      for (const field of await section.locator('select.gear-variant').all()) {
        for (const key of await field.locator('option').evaluateAll(options=>options.map(o=>o.value))) {
          await field.selectOption(key);
          const row = field.locator('..');
          assert.equal(await row.getAttribute('data-key'),key);
          assert.equal(await row.locator('.gear-icon').getAttribute('src'),images.get(key));
          assert.equal(await row.locator('.gear-weight bdi').innerText(),weight(key));
        }
      }
    }
  }
  return count;
}

async function checkInventory(page) {
  await page.goto(new URL('items.html', docs).href);
  const data = await page.locator('.item-variant option').evaluateAll(opts=>opts.map(o=>[o.value,o.dataset.weight]));
  assert.equal(data.length,variants.length);
  for (const [key,value] of data) assert.equal(value,masses[key] ? weight(key) : '',key+' inventory mass');
  assert.equal(await page.locator('#item-cat-tourniquet .item-actions .game-action').first().textContent(),'Apply Tourniquet');
  await page.locator('#item-search').fill('Tourniquet');
  const cat = page.locator('#item-cat-tourniquet');
  await cat.locator('summary').click();
  const [title, mass, actions] = await Promise.all(['summary strong','.gear-weight','.item-actions'].map(
    selector => cat.locator(selector).boundingBox()));
  assert(mass.y >= title.y + title.height - 1 && Math.abs(mass.x - title.x) < 1 &&
    actions.y >= mass.y + mass.height - 1, 'Keep inventory weight below the name and above actions');
  await page.locator('#item-search').fill('Stored Whole Blood');
  const blood = page.locator('#item-stored-whole-blood');
  await blood.locator('summary').click();
  const check = async (picker, output, key) => {
    assert.equal(await picker.inputValue(), key);
    assert(await output.isVisible(),key+' weight hidden');
    assert.equal(await output.innerText(),weight(key),key+' selected weight');
    assert.equal(await output.locator('..').innerText(),'Weight: '+weight(key),key+' weight label');
  };
  const inline = blood.locator('select.item-variant');
  const label = blood.locator('.gear-weight bdi');
  const small = 'ACME_BloodBag_O_250', medium = 'ACME_BloodBag_O_500', large = 'ACME_BloodBag_O_1000';
  for (const key of [small,medium]) {
    await inline.selectOption(key);
    await check(inline,label,key);
  }
  await blood.locator('.item-inline-compare').click();
  await page.locator('dialog#item-detail').waitFor();
  const left = page.locator('#item-variant'), right = page.locator('#item-other-variant');
  const a = page.locator('#item-weight bdi'), b = page.locator('#item-other-weight bdi');
  await check(left,a,medium);
  await page.locator('#item-other-choice').selectOption('item-stored-whole-blood');
  await right.selectOption(large);
  await check(right,b,large);
  await check(left,a,medium);
  await left.selectOption(small);
  await check(left,a,small);
  await check(right,b,large);
  await page.locator('#item-mode').click();
  await blood.locator('.item-inline').waitFor();
  await check(inline,label,await inline.inputValue());
}

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,390]) {
    const page = await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(6500);
    page.on('pageerror', e => errors.push(page.url()+' '+e.message));
    const count = await checkGuides(page);
    await checkInventory(page);
    await page.goto(new URL('bleeding.html#hemorrhage-classes',docs).href);
    if (width < 820) await page.locator('#navBtn').click();
    await page.locator('#wiki-language').click();
    await page.locator('button[data-language="de"]').click();
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    if (width < 820) await page.keyboard.press('Escape');
    await checkFirstAid(page,true);
    await checkJunctionalTreatments(page);
    await page.goto(new URL('bleeding.html?wiki-language=ar#hemorrhage-classes',docs).href);
    await page.waitForSelector('html[lang="ar"]');
    await page.evaluate(async () => { await WikiLanguage.ready; await document.fonts.ready; });
    assert(await page.locator('main [data-gear="ACE_tourniquet"] .item-line').first().evaluate(row => {
      const heading = row.querySelector('h3,h4,h5').getBoundingClientRect();
      const weight = row.querySelector('.gear-weight').getBoundingClientRect();
      return weight.width > 0 && weight.top >= heading.bottom - 1 && Math.abs(heading.right - weight.right) < 1;
    }), 'Arabic weight and item title must share the same leading edge');
    console.log('Checked '+count+' guide items, variant weights, Arabic alignment and German action labels at '+width+'px');
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
