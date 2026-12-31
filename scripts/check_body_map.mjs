import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { revealSection } from './reader.mjs';

const docs = new URL('../docs/', import.meta.url);
const sets = JSON.parse(readFileSync(new URL('../src/body-map.json',import.meta.url)));
const expected = {
  access: 'iv-arm iv-leg ej',
  airway: 'ett ett-secure cric cric-secure',
  blast: 'bruising',
  bleeding: 'junction-open junction-packed junction-wrapped junction-xstat axilla-r axilla-l inguinal zone3',
  chest: 'tube bruising',
  clotting: 'bleeding',
  descriptors: 'fracture splint bruising',
  drip: 'selected hover bag',
  infusions: 'syringe flush im lozenge',
  'iv-sets': 'selected secondary',
  medications: 'lozenge flush',
  menu: 'bleeding damage outline',
  monitors: 'pads lp-ox lp-cuff capno',
  ov_intro: 'flush',
  breathing: 'mask',
  oxygen: 'ox',
  transport: 'hpmk-wrapped cric-secure',
  troubleshooting: 'cat bleeding junction-packed junction-wrapped',
  warming: 'hpmk-prepped hpmk-wrapped hpmk-exposed'
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const errors = [];
async function inspect(page, width, lang) {
  const tested = new Set();
  for (const [guide, keys] of Object.entries(expected)) {
    const url = new URL(guide+'.html',docs);
    url.searchParams.set('wiki-language',lang);
    if (guide === 'medications') url.hash = 'd-fentanyl-lozenge';
    await page.goto(url.href);
    await page.evaluate(async () => { await window.WikiLanguage.ready; await document.fonts.ready; });
    const marks = page.locator('main a.map-mark');
    if (guide === 'warming') {
      const previews = page.locator('main .hpmk-views figure > img');
      assert.equal(await previews.count(),2);
      for (const [i,state] of ['exposed','wrapped'].entries()) {
        const preview = previews.nth(i);
        await revealSection(preview);
        const composite = await page.locator('a.map-mark[data-mark="hpmk-'+state+'"]').first().evaluate(link=>link.href);
        assert.equal(await preview.evaluate(img=>img.src),composite,'Keep the tissue overlay in '+state);
        assert.match(await preview.getAttribute('alt'),lang==='de' ? /Körperansicht/ : /Body map visible/);
        assert.deepEqual(await preview.evaluate(async img=>{
          await img.decode();
          return [img.naturalWidth,img.naturalHeight,getComputedStyle(img).objectFit];
        }),[576,1024,'contain']);
        await preview.scrollIntoViewIfNeeded();
        if (width<500) await preview.tap();
        else await preview.press('Enter');
        const zoom = page.locator('.photo-dialog[open] .photo-viewport img');
        await zoom.waitFor({state:'visible'});
        assert.equal(await zoom.evaluate(img=>img.src),composite);
        await page.keyboard.press('Escape');
      }
    }
    const actual = await marks.evaluateAll(nodes=>nodes.map(node=>node.dataset.mark));
    assert.deepEqual([...new Set(actual)].sort(),keys.split(' ').sort(),guide+' markers');
    for (const link of await marks.all()) {
      const id = await link.getAttribute('data-mark');
      const info = [width,lang,guide,id].join(' ');
      if (guide !== 'medications') await revealSection(link);
      await link.evaluate(el=>{
        for(let details=el.closest('details');details;details=details.parentElement.closest('details')) details.open=true;
      });
      await link.waitFor({state:'visible'});
      const check = await link.evaluate(async el=>{
        const icons = [...el.querySelectorAll('img')];
        await Promise.all(icons.map(img=>img.decode()));
        const boxes = icons.map(img=>img.getBoundingClientRect());
        const rect = el.getBoundingClientRect();
        const action = el.previousElementSibling;
        const actionBox = action?.matches('.game-action') && action === el.previousSibling
          ? action.getBoundingClientRect() : rect;
        return {
          attached: boxes.every(b=>b.bottom>actionBox.top && b.top<actionBox.bottom),
          loaded: icons.length>0 && icons.every(i=>i.alt==='' && i.naturalWidth===Number(i.getAttribute('width')) && i.naturalHeight===Number(i.getAttribute('height'))),
          label: el.getAttribute('aria-label'),
          inline: boxes.every(b=> b.height>8 && b.width>4 && b.top<rect.bottom && b.bottom>rect.top && b.left>=0 && b.right<=innerWidth+1),
          dialog: el.classList.contains('photo-trigger') && !el.parentElement.closest('a,button,summary'),
          fit: document.documentElement.scrollWidth<=innerWidth+1
        };
      });
      assert.ok(check.label && check.loaded && check.inline && check.attached && check.dialog && check.fit, info+' '+JSON.stringify(check));
      assert.equal(await link.getAttribute('href'),'img/map/'+id+'.webp',info);
      if (tested.has(id)) continue;
      tested.add(id);
      await link.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      if (width<500) await link.tap();
      else {await link.focus(); await page.keyboard.press('Enter');}
      const dialog=page.locator('.photo-dialog[open]');
      const zoom = dialog.locator('.photo-viewport img');
      await zoom.waitFor({state:'visible'});
      const state = await zoom.evaluate(async img=>{
        await img.decode();
        return [img.getAttribute('src').split('/').at(-1),img.naturalWidth,img.naturalHeight];
      });
      assert.deepEqual(state,[id+'.webp',576,1024],info+' body map');
      assert.ok((await dialog.locator('#photo-description').innerText()).trim(),info+' caption');
      if (sets[id].focus && width>800) {
        await dialog.locator('[data-zoom="fit"]').click();
        assert.equal(await dialog.locator('output').textContent(),'100%',info+' fit');
      }
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
    }
  }
  // The full set is exercised in check_map_reference. These markers live there only.
  const referenceOnly = ['io','fast','opa','npa','igel','seal','cuff'];
  assert.deepEqual(Object.keys(sets).filter(key=>!tested.has(key)).sort(),referenceOnly.sort());
  console.log('Checked '+tested.size+' body map views across '+Object.keys(expected).length+' guides at '+width+'px in '+lang);
}
try {
  for (const [width,lang] of [[1440,'en-US'],[390,'de']]) {
    const page = await browser.newPage({viewport:{width,height:width<500?650:900},hasTouch:width<500,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await inspect(page,width,lang);
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
