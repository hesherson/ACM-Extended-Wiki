import {revealSection} from './reader.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname,'..');
const groups = JSON.parse(readFileSync(resolve(root,'src/options.json')));
const records = groups.flatMap(g=>g.items);
const frames = groups.flatMap(g=>g.frames);
const circulation = groups.find(g=>g.slug==='circulation');
// B456 circulation settings. The values come from circulation/XEH_preInit.sqf.
// A checkbox starts on. Sliders also have a minimum and maximum preview.
const cpr = [
  ['CPR fatigue','On'],
  ['Drain stamina during CPR','On'],
  ['CPR stamina drain per minute','25%','0%','45%'],
  ['CPR endurance (seconds)','180s','30s','600s'],
  ['CPR recovery (seconds)','90s','10s','600s'],
  ['CPR effectiveness at exhaustion','20%','0%','100%'],
  ['Limit CPR by medical qualification','On'],
  ['CPR quality multiplier','100%','0%','200%'],
  ['Minimum CPR quality','50%','0%','100%']
];
assert.equal(groups.length,10);
assert.equal(records.length,350);
assert.equal(new Set(records.map(r=>r.key)).size,records.length);
assert.equal(records.filter(r=>r.detail).length,21);
assert.equal(new Set(frames.map(f=>f.file)).size,frames.length);
for (const g of groups) {
  const seen = new Set();
  for (const {file,rows} of g.frames) {
    const img = readFileSync(resolve(root,'docs/img/options',file));
    assert(img.equals(readFileSync(resolve(root,'src/img/options',file))));
    assert.deepEqual([img.readUInt32BE(16),img.readUInt32BE(20)],[1920,1080]);
    for (const [i,y] of rows) {
      assert(y>=394 && y<=746 && g.items[i]?.info.length>24,file);
      seen.add(i);
    }
  }
  assert.equal(seen.size,g.items.length,g.title);
}

const url = process.argv[2] || pathToFileURL(resolve(root,'docs/settings.html')).href;
const b = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  for (const [width,height] of [[390,844],[1440,900],[1200,768],[320,860],[375,667]]) {
    const page = await b.newPage({viewport:{width,height},hasTouch:width<600,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    // Check a fresh page from the very top. A hash jump or Playwright's
    // automatic scroll on click could otherwise conceal an oversized panel.
    await page.goto(url);
    await page.waitForSelector('#opt-targets [aria-pressed=true]');
    const layout = await page.evaluate(async () => {
      await document.fonts.ready;
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const view = rect('#opt-view');
      const picker = rect('.opt-picker');
      const sideBySide = picker.left >= view.right && Math.abs(picker.top - view.top) < 1;
      const ratio = view.width / view.height;
      const contents = rect('.secbar');
      const top = contents.left < view.right ? contents.bottom : 0;
      const category = document.querySelector('#opt-category');
      const problems = [];
      let seen = 0;
      for (const group of JSON.parse(document.querySelector('#option-data').textContent)) {
        category.value = group.slug;
        category.dispatchEvent(new Event('change'));
        [...document.querySelectorAll('#opt-choices button')].forEach((button,i) => {
          button.click();
          const shot = rect('#opt-view');
          const title = rect('#opt-setting');
          const meta = rect('#opt-meta');
          const description = rect('#opt-text');
          const bottom = sideBySide ? rect('.opt-example').bottom : description.bottom;
          const key = group.items[i].key;
          if (document.querySelector('#opt-setting').textContent !== group.items[i].title ||
              !document.querySelector('#opt-meta').textContent.startsWith('Default ') ||
              meta.bottom > description.top || !description.height || bottom > innerHeight + 1 ||
              (!sideBySide && (title.height < 44 || title.top < top || title.bottom > shot.top || meta.top < shot.bottom)) ||
              (innerHeight >= 768 && Math.abs(rect('.opt-picker').top - picker.top) > 1) ||
              (sideBySide && Math.abs(shot.top - view.top) > 1) ||
              shot.top < top || shot.bottom > innerHeight + 1 ||
              document.documentElement.scrollWidth > innerWidth + 1) problems.push(key);
          seen++;
        });
      }
      return {sideBySide,ratio,problems,seen};
    });
    assert.equal(layout.sideBySide,width >= 1200);
    assert(Math.abs(layout.ratio - 904/547) < .01,'Preserve the menu aspect ratio');
    assert.equal(layout.seen,records.length);
    assert.deepEqual(layout.problems,[],width + 'px menu, default and explanation should fit together');
    await page.goto(url+'#where-to-find-an-option');
    await page.reload();
    const el = id => page.locator('#opt-'+id);
    const light = el('targets').locator('[data-spotlight]');
    const shown = async () => {
      await page.waitForSelector('#opt-targets [aria-pressed=true]',{timeout:12000});
      assert.equal(await el('targets').locator('[aria-pressed=true]').getAttribute('aria-label'),await el('setting').textContent());
      assert.equal(await light.count(),1);
      assert.equal(await light.getAttribute('aria-pressed'),'true');
      assert(await light.evaluate(button => {
        const shade = getComputedStyle(button,'::after');
        return shade.opacity === '1' && shade.transitionDuration === '0s' &&
          shade.pointerEvents === 'none' && shade.boxShadow !== 'none';
      }), 'The spotlight should be immediate with reduced motion');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await shown();
    if (width < 600) {
      const picker = el('setting'), choices = el('choices');
      await picker.tap();
      assert.equal(await picker.getAttribute('aria-expanded'),'true');
      assert(await choices.evaluate(list => {
        const box = list.getBoundingClientRect();
        const active = list.querySelector('[aria-current=true]');
        const row = active.getBoundingClientRect();
        return active === document.activeElement && box.bottom <= innerHeight + 1 &&
          row.top >= box.top && row.bottom <= box.bottom &&
          [...list.querySelectorAll('button')].every(b=>b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth+1);
      }), 'Show the selected row and full-width tap targets');
      await page.keyboard.press('ArrowDown');
      assert.equal(await choices.locator('button:focus').textContent(),'Medics stay free during CPR and bagging');
      await page.keyboard.press('Escape');
      assert(await picker.evaluate(b=>document.activeElement===b && b.getAttribute('aria-expanded')==='false'));
      await picker.press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      assert.equal(await picker.textContent(),'Medics stay free during CPR and bagging');
      await picker.tap();
      await choices.getByRole('button',{name:'Intervention Animations',exact:true}).tap();
      await shown();
      assert(await choices.isHidden());
    }
    const action = page.locator('.game-action[data-menu-src="img/options/pause.png"]').first();
    await action.press('Enter');
    await page.locator('#action-picture:not([hidden]) img').waitFor();
    await page.keyboard.press('Escape');
    await el('targets').locator('[aria-label="Mission"]').click();
    assert.match(await el('help').textContent(),/Eden/);
    assert.equal(await light.getAttribute('aria-label'),'Mission');
    await el('help').locator('button').click();
    await shown();
    await el('targets').locator('[data-row="6"]').click();
    await shown();
    assert.equal(await el('setting').textContent(),'Bag beside a moving litter');
    await el('input').uncheck();
    assert.equal(await el('val').textContent(),'Off');
    await el('reset').click();
    assert(await el('input').isChecked());
    if (width===1440) {
      await page.emulateMedia({reducedMotion:'no-preference'});
      const fade = await el('targets').evaluate(targets => {
        const old = targets.querySelector('[data-spotlight]');
        const next = targets.querySelector('[data-row="5"]');
        const shade = el => getComputedStyle(el,'::after').opacity;
        const before = [shade(old),shade(next)];
        next.click();
        const start = [shade(old),shade(next)];
        const transitions = targets.getAnimations({subtree:true}).filter(a=>a.transitionProperty==='opacity');
        for (const a of transitions) {
          a.pause();
          a.currentTime = a.effect.getTiming().duration / 2;
        }
        const mid = [shade(old),shade(next)];
        for (const a of transitions) a.finish();
        return {before,start,mid,end:[shade(old),shade(next)]};
      });
      assert.deepEqual(fade.before,['1','0']);
      assert.deepEqual(fade.start,fade.before);
      assert(fade.mid.every(x=>+x>0 && +x<1),'Both row masks should fade');
      assert.deepEqual(fade.end,['0','1']);
      await page.emulateMedia({reducedMotion:'reduce'});
    }
    await el('next').click();
    await shown();
    assert.equal(await el('page').inputValue(),'2');
    await el('page').press('End');
    await shown();
    assert.equal(await el('page').inputValue(),'7');
    await el('zoom').click();
    assert(await el('view').evaluate(e=>e.scrollWidth>e.clientWidth));
    assert(await light.evaluate(button => {
      const row = button.getBoundingClientRect();
      const frame = document.querySelector('#opt-view').getBoundingClientRect();
      return row.top >= frame.top && row.bottom <= frame.bottom;
    }), 'The selected row must stay visible after zooming');
    await el('zoom').click();
    await shown();
    await el('category').selectOption('airway');
    await shown();
    await el('setting').click();
    await el('choices').getByRole('button',{name:'Allow OPA',exact:true}).click();
    await el('input').selectOption({label:'Doctors'});
    assert.equal(await el('input').inputValue(),'2');
    const search = async text => {
      await el('search').fill(text);
      await el('search').press('ArrowDown');
      await el('search').press('Enter');
      await shown();
    };
    await el('search').fill('scrub coverage');
    const result = el('matches').getByRole('option').first();
    if (width < 600) await result.locator('small').tap();
    else await result.click();
    await shown();
    assert.equal(await el('val').textContent(),'16 marks');
    await search('allow inspect chest');
    await el('text').locator('[data-menu-src="img/menus/chest.png"]').press('Enter');
    await page.locator('#action-picture:not([hidden]) img[src="img/menus/chest.png"]').waitFor({timeout:3000});
    await page.keyboard.press('Escape');
    await search('18G flow');
    assert.match(await el('val').textContent(),/55% of 16G flow/);
    if (width < 600) {
      const from = Number(await el('page').inputValue());
      await el('view').dispatchEvent('touchstart',{touches:[{identifier:1,clientX:280,clientY:350}]});
      await el('view').dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:60,clientY:355}]});
      await shown();
      assert.equal(await el('page').inputValue(),String(from+1));
    }
    await search('blood loss cardiac arrest threshold');
    assert.equal(await el('val').textContent(),'40%');
    await el('input').press('End');
    assert.equal(await el('val').textContent(),'50%');
    await el('reset').click();
    assert.equal(await el('val').textContent(),'40%');
    await search('gas mask list');
    await el('input').fill('Sample_Mask');
    assert.match(await el('meta').textContent(), /Restart/);
    await el('reset').click();
    assert.equal(await el('input').inputValue(),'');
    await el('search').fill('zzzzxyz');
    assert.match(await el('matches').textContent(), /No matching/);
    // Each search must activate the actual screenshot and its preview, including
    // when the selected option is visible on more than one captured frame.
    for (const [title,initial,min,max] of cpr) {
      await search(title);
      assert.equal(await el('category').inputValue(),circulation.slug);
      assert.equal(await el('section').textContent(),'Cardiac arrest & CPR');
      assert.equal(await el('setting').textContent(),title);
      const index = circulation.items.findIndex(row=>row.title===title);
      const frame = circulation.frames[Number(await el('page').inputValue())-1];
      assert.equal(frame.file,'circulation2.png','Open the frame that shows all nine CPR settings together');
      assert(frame.rows.some(([i])=>i===index),title+' missing from '+frame.file);
      assert.equal(await el('photo').locator('img').getAttribute('src'),'img/options/'+frame.file+'?build=B456');
      assert.equal(await light.getAttribute('data-row'),String(index));
      const explanation = circulation.items[index].info.replace('EtCO₂','end tidal carbon dioxide (EtCO₂)')
          .replace('CPR','cardiopulmonary resuscitation (CPR)');
        assert.equal(await el('text').textContent(),explanation);
      assert.deepEqual(await el('meta').locator('span').allTextContents(),['Default '+initial,'Server or Mission']);
      assert.equal(await el('val').textContent(),initial);
      // Exercise the real tap and click targets as well as keyboard search.
      if (width===390 || width===1440) {
        const selectRow = async row => width===390 ? row.tap() : row.click();
        await selectRow(el('targets').locator('[data-row][aria-pressed=false]').first());
        assert.notEqual(await el('setting').textContent(),title);
        await selectRow(el('targets').getByRole('button',{name:title,exact:true}));
        await shown();
        assert.equal(await el('setting').textContent(),title);
      }
      const input = el('input');
      assert.equal(await input.getAttribute('aria-label'),'Preview '+title);
      assert(await el('reset').isDisabled());
      if (min===undefined) {
        assert(await input.isChecked());
        await input.uncheck();
        assert.equal(await el('val').textContent(),'Off');
      } else {
        await input.press('Home');
        assert.equal(await el('val').textContent(),min);
        await input.press('End');
        assert.equal(await el('val').textContent(),max);
      }
      await el('reset').click();
      assert.equal(await el('val').textContent(),initial);
      assert(await el('reset').isDisabled());
    }
    // Fatigue is visible at the bottom of the first view as well.
    await el('back').click();
    await shown();
    const fatigue = el('targets').getByRole('button',{name:'CPR fatigue',exact:true});
    if (width===390) await fatigue.tap();
    else await fatigue.click();
    await shown();
    assert.equal(await el('setting').textContent(),'CPR fatigue');
    assert.equal(await el('page').inputValue(),'1');
    await revealSection(page.locator('#cpr-endurance a'));
    await page.locator('#cpr-endurance a').click();
    await page.waitForSelector('#opt-targets [aria-pressed=true][aria-label="CPR endurance (seconds)"]');
    await shown();
    await page.goto(url+'#opt-cpr-fatigue');
    await page.reload();
    await page.waitForSelector('#opt-targets [aria-pressed=true][aria-label="CPR fatigue"]');
    await shown();
    await search('ACME_hc_chestSeal');
    await el('detail').click();
    await page.waitForFunction(()=>document.querySelector('#hardcore-chest-seals').open,null,{timeout:3500});
    assert.deepEqual(errors,[]);
    console.log(width,'Screenshot navigation, explanations, picker, search, previews and Hardcore links passed');
    await page.close();
  }
  // The eyewear setting wraps to multiple lines in German. On a short phone
  // keep its name and the start of the explanation visible at the same time.
  for (const [width,height] of [[320,568],[390,844]]) {
    const page = await b.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
    const localized = new URL(url);
    localized.searchParams.set('wiki-language','de');
    await page.goto(localized.href);
    await page.waitForFunction(()=>document.documentElement.lang==='de');
    await page.evaluate(()=>document.fonts.ready);
    const input = page.locator('#opt-search');
    const key = 'ACM_ophthalmology_goggles_name_fallback';
    const row = records.find(r=>r.key===key);
    await input.fill(key);
    await input.press('Enter');
    await page.waitForSelector('#opt-targets [aria-pressed=true]');
    const trigger = page.locator('#opt-setting');
    const translated = await page.evaluate(title=>window.WikiLanguage.text(title),row.title);
    assert.notEqual(translated,row.title);
    assert.equal(await trigger.textContent(),translated);
    await page.waitForFunction(()=>{
      const rect = sel=>document.querySelector(sel).getBoundingClientRect();
      const trigger = rect('#opt-setting'), text = rect('#opt-text');
      return trigger.top >= rect('.secbar').bottom && trigger.bottom <= rect('#opt-view').top &&
        text.top + 40 <= innerHeight && (innerWidth < 390 || text.bottom <= innerHeight);
    },null,{timeout:3000});
    await trigger.tap();
    const active = page.locator('#opt-choices [aria-current=true]');
    assert.equal(await active.textContent(),translated);
    assert(await active.evaluate(button=>{
      const row = button.getBoundingClientRect(), box = button.parentElement.getBoundingClientRect();
      return row.top >= box.top && row.bottom <= box.bottom && box.bottom <= innerHeight + 1 &&
        button.scrollWidth <= button.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
    }));
    await page.close();
  }
  const plain = await b.newPage({viewport:{width:360,height:800},javaScriptEnabled:false,hasTouch:true});
  await plain.goto(url+'#where-to-find-an-option');
  await plain.locator('.option-guide noscript summary').first().tap();
  await plain.locator('.option-guide noscript dd').first().waitFor({timeout:3500});
  assert.equal(await plain.locator('.option-guide noscript dd').count(),records.length);
  assert.equal(await plain.locator('.option-guide noscript img').count(),frames.length);
  const labels = await plain.locator('.option-guide noscript dt').allTextContents();
  for (const [title] of cpr) assert(labels.includes('Cardiac arrest & CPR > '+title),title);
  await plain.close();
  console.log('All settings and screenshots available without JavaScript');
} finally {await b.close();}
