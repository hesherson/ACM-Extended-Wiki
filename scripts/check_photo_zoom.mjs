import {revealSection} from './reader.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const docs = pathToFileURL(resolve(import.meta.dirname,'../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,390]) {
    const touch = width === 390;
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:touch,reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    const dialog = page.locator('.photo-dialog[open]');
    const image = dialog.locator('.photo-viewport img');
    const control = name => dialog.locator('[data-zoom="'+name+'"]');
    const press = target => touch ? target.tap() : target.click();
    const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const scale = async () => image.evaluate(async img => {
      await Promise.allSettled(img.getAnimations().map(a => a.finished));
      const transform = getComputedStyle(img).transform;
      return transform === 'none' ? 1 : new DOMMatrixReadOnly(transform).a;
    });
    async function visit(path) {
      await page.goto(new URL(path,docs).href);
      await page.evaluate(() => window.WikiLanguage.ready);
      await page.waitForSelector('html:not([data-preparing])');
    }
    async function check(selector,keyboard = false) {
      const trigger = page.locator(selector).first();
      if (page.url().includes('/bleeding.html')) {
        await revealSection(trigger);
        // The lesson positions its heading on the next frame. Only then center
        // the photo so Playwright never scrolls it into view during hover.
        await settle();
      }
      await trigger.waitFor();
      const source = await trigger.evaluate(async el => {
        el.scrollIntoView({block:'center',behavior:'instant'});
        const picture = el.matches('img') ? el : el.querySelector('img');
        await picture.decode();
        return el.href || picture.currentSrc;
      });
      await settle();
      const url = page.url();
      const bounds = await trigger.boundingBox();
      const unchanged = async () => {
        const current = await trigger.boundingBox();
        for (const key of ['x','y','width','height']) {
          assert(Math.abs(current[key]-bounds[key]) <= 1, selector+' changed '+key+' at '+width+'px');
        }
        assert.equal(page.url(),url);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      };
      assert(await trigger.evaluate(el => el.classList.contains('photo-trigger')),selector);
      if (!touch) {
        await trigger.hover();
        await page.waitForFunction(() => {
          const hint = document.querySelector('.photo-hint');
          return hint?.getClientRects().length && getComputedStyle(hint).visibility === 'visible' &&
            Number(getComputedStyle(hint).opacity) > 0;
        });
        await unchanged();
      }
      await press(trigger);
      await image.waitFor();
      assert(await dialog.evaluate(el => el.contains(document.activeElement)),'Focus must move inside the viewer');
      assert.equal(await image.evaluate(async img => { await img.decode(); return img.currentSrc; }),source);
      if (await trigger.getAttribute('data-focus')) {
        assert(await scale()>1,'An expanded preview opens at its original detail');
        await press(control('fit'));
        assert.equal(await scale(),1,'Fit shows the entire screenshot');
      }
      const fit = await scale();
      await press(control('in'));
      const enlarged = await scale();
      assert(enlarged > fit,'Zoom in must enlarge the picture');
      await press(control('out'));
      assert(await scale() < enlarged,'Zoom out must shrink the picture');
      await press(control('in'));
      await press(control('fit'));
      assert.equal(await scale(),fit);
      await press(image);
      assert(await scale() > fit,'Selecting the picture must zoom in');
      await press(image);
      assert.equal(await scale(),fit,'Selecting the picture again must restore its original size');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      await settle();
      assert(await trigger.evaluate(el => el === document.activeElement),selector+' lost focus on Escape');
      await unchanged();
      if (keyboard) {
        await page.keyboard.press('Enter');
        await image.waitFor();
        await press(control('close'));
        await dialog.waitFor({state:'hidden'});
        await settle();
        assert(await trigger.evaluate(el => el === document.activeElement),selector+' lost focus on Close');
        await unchanged();
      }
    }

    await visit('breathing.html#breathing-assessment');
    const pair = page.locator('.shot-pair:has(img[src$="/listen.png"])');
    await pair.waitFor();
    const [menu,exam] = await pair.locator('.shot-view').evaluateAll(links => links.map(el => {
      const r = el.getBoundingClientRect();
      return {width:r.width,height:r.height,top:r.top,caption:el.nextElementSibling.getBoundingClientRect().top};
    }));
    assert(Math.abs(menu.width-exam.width)<1 && Math.abs(menu.height-exam.height)<1,
      'Match screenshot sizes even when stacked');
    assert(Math.abs((menu.caption-menu.top)-(exam.caption-exam.top))<1,'Align caption offsets');
    await check('a.shot-view[href$="/listen.png"]',true);
    await visit('bleeding.html');
    await check('a.shot-view');
    await check('figure > img[src$="/aajt-s_example.png"]',true);
    await visit('items.html#item-tempus-ls-mount');
    await check('#item-tempus-ls-mount .item-preview img');
    assert.equal(await page.locator('.item-fan .photo-trigger,.item-card .photo-trigger').count(),0);
    await visit('medications.html#d-fentanyl');
    await check('#d-fentanyl .med-vial');
    assert.equal(await page.locator('.med-index .photo-trigger').count(),0);
    await page.close();
    console.log('Photo zoom, layout and focus passed for screenshots, figures, items and medication vials at '+width+'px.');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
