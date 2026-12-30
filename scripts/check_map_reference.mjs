import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const docs = new URL('../docs/',import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../src/body-map.json',import.meta.url)));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const [width,lang] of [[1440,'en-US'],[390,'de'],[320,'ar']]) {
    const mobile = width < 500;
    const page = await browser.newPage({viewport:{width,height:mobile?760:884},
      hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    page.setDefaultTimeout(5500);
    page.on('pageerror',err => errors.push(err.message));
    const open = 'menu.html?wiki-language='+lang+'#body-map-reference';
    await page.goto(new URL(open,docs).href);
    await page.evaluate(async()=>{await WikiLanguage.ready; await document.fonts.ready;});
    await page.waitForFunction(()=>!!window.WikiGuides);
    const root = page.locator('.map-reference');
    await root.waitFor({state:'visible'});
    const photo = root.locator('.map-body img');
    const active = root.locator('[data-marker][aria-pressed=true]');
    const choose = el => mobile ? el.tap() : el.click();
    const found = await root.evaluate(async (el,manifest) => {
      const set = new Set(), failures = [];
      for (const part of el.querySelectorAll('[data-region]')) {
        part.click();
        for (const row of el.querySelectorAll('[data-marker]:not([hidden])')) {
          const key = row.dataset.marker;
          set.add(key);
          const icon = row.querySelector('img');
          icon.loading='eager';
          row.click();
          const picture = el.querySelector('.map-body img');
          await Promise.all([icon.decode(),picture.decode()]);
          const detail = el.querySelector('.map-detail');
          const [file,id] = detail.querySelector('a').getAttribute('href').split('#');
          const match = window.WikiGuides[file]?.html.includes('id="'+id+'"');
          const fail = why=>failures.push([key,why]);
          if (!match) fail('Missing guide '+file+'#'+id);
          if (!detail.querySelector('strong').textContent || !detail.querySelector(':scope > span').textContent) fail('Missing meaning');
          if (!picture.src.endsWith('/'+key+'.webp') || picture.naturalWidth!==576 || picture.naturalHeight!==1024) fail('Wrong map');
          if (picture.dataset.focus !== manifest[key].focus?.join(' ')) fail('Wrong zoom');
          if (row.clientHeight<44 || row.scrollWidth>row.clientWidth+1 || detail.scrollWidth>detail.clientWidth+1 ||
              document.documentElement.scrollWidth>innerWidth+1) fail('Layout');
        }
      }
      return {seen:[...set].sort(), failures};
    },manifest);
    assert.deepEqual(found.seen,Object.keys(manifest).sort());
    assert.deepEqual(found.failures,[],width+' '+JSON.stringify(found.failures));
    await choose(root.locator('[data-zone=T]'));
    assert.equal(await active.getAttribute('data-marker'),'seal');
    await choose(root.locator('[data-marker=hpmk-exposed]'));
    assert.match(await root.locator('.map-detail > span').textContent(),/80/);
    await choose(root.locator('.map-zoom'));
    const image = page.locator('.photo-dialog[open] .photo-viewport img');
    await image.waitFor();
    assert.equal(await image.getAttribute('src'),await photo.evaluate(img=>img.src));
    await page.keyboard.press('Escape');
    await choose(root.locator('[data-region=A]'));
    const packed = root.locator('[data-marker=junction-packed]');
    await choose(packed);
    assert.equal(await active.getAttribute('data-marker'),'junction-packed');
    if (!mobile) {
      await packed.press('ArrowDown');
      assert.equal(await active.getAttribute('data-marker'),'junction-wrapped');
      await root.locator('.map-detail a').click();
      await waitForGuide(page,'bleeding.html#item-pack-and-dress',lang);
      await page.goBack();
      await root.waitFor({state:'visible'});
      assert.equal(await active.getAttribute('data-marker'),'junction-wrapped');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Body map reference: all '+Object.keys(manifest).length+' markers, region controls, focus, guide links, Back and multilingual phone layouts passed.');
} finally { await browser.close(); }
