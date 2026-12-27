import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname,'..');
const groups = JSON.parse(readFileSync(resolve(root,'src/options.json')));
const records = groups.flatMap(g=>g.items);
assert.equal(groups.length,10);
assert.equal(records.length,341);
assert.equal(new Set(records.map(r=>r.key)).size,341);
assert.equal(records.filter(r=>r.detail).length,21);
assert.equal(groups.flatMap(g=>g.frames).length,39);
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
      const info = rect('.opt-inspector');
      const sideBySide = info.left >= view.right && Math.abs(info.top - view.top) < 1;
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
          const meta = rect('#opt-meta');
          const description = rect('#opt-text');
          const bottom = sideBySide ? rect('.opt-example').bottom : description.bottom;
          const key = group.items[i].key;
          if (document.querySelector('#opt-setting').textContent !== group.items[i].title ||
              !document.querySelector('#opt-meta').textContent.startsWith('Default ') ||
              meta.bottom > description.top || !description.height || bottom > innerHeight + 1 ||
              (innerHeight >= 768 && Math.abs(shot.top - view.top) > 1) ||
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
    const newOptions = page.locator('tr[data-option-group]');
    assert.equal(await newOptions.count(),9);
    await el('search').fill('CPR endurance');
    const match = el('matches').getByRole('option').first();
    assert.equal(await match.evaluate(el => el.firstChild.textContent),'CPR endurance (seconds)');
    await el('search').press('Enter');
    await page.waitForSelector('#cpr-endurance:target');
    assert.match(await page.locator('#cpr-endurance').textContent(),/180s/);
    assert(await page.locator('#cpr-endurance').evaluate(row => document.activeElement === row));
    await search('ACME_hc_chestSeal');
    await el('detail').click();
    await page.waitForFunction(()=>document.querySelector('#hardcore-chest-seals').open,null,{timeout:3500});
    assert.deepEqual(errors,[]);
    console.log(width,'Screenshot navigation, explanations, picker, search, previews and Hardcore links passed');
    await page.close();
  }
  const plain = await b.newPage({viewport:{width:360,height:800},javaScriptEnabled:false,hasTouch:true});
  await plain.goto(url+'#where-to-find-an-option');
  await plain.locator('.option-guide noscript summary').first().tap();
  await plain.locator('.option-guide noscript dd').first().waitFor({timeout:3500});
  assert.equal(await plain.locator('.option-guide noscript dd').count(),341);
  assert.equal(await plain.locator('.option-guide noscript img').count(),39);
  await plain.close();
  console.log('All settings and screenshots available without JavaScript');
} finally {await b.close();}
