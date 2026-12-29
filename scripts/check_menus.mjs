import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '..');
const source = JSON.parse(readFileSync(resolve(root,'src/menu-photos.json'),'utf8'));
const previews = new Set(Object.values(source).flatMap(entry => entry.actions || []));
for (const name of ['Field Dressing','Packing Bandage','Elastic Bandage','QuikClot']) assert(!previews.has(name),name);
for (const name of ['Pack Wound (Combat Gauze)','Pressure Bandage','Emergency Trauma Dressing','Apply SAM Splint']) {
  assert(previews.has(name),name);
}
for (const [name,{path,box:[x,y,w,h]}] of Object.entries(source)) {
  assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=1920 && y+h<=1080, name);
  const data = readFileSync(resolve(root,'docs',path));
  assert(data.equals(readFileSync(resolve(root,'src',path))), name);
  if (path.endsWith('.png')) assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1920,1080],name);
}

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  for (const width of [390,1440]) {
    const page = await browser.newPage({viewport:{width,height:860},hasTouch:width===390});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    async function open(file) {
      await page.goto(new URL(file,pathToFileURL(resolve(root,'docs/index.html'))).href);
      await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-preparing'));
    }
    for (const [name,id] of [['monitors','tempus-tour'],['ventilator','ventway-tour']]) {
      await open(name+'.html');
      assert.equal(await page.locator('main h2').first().getAttribute('id'),id);
      assert.equal(await page.locator('#sbList [data-a]').first().getAttribute('data-a'),id);
      assert(await page.locator('main .tp-guide').first().isVisible());
    }
    await open('breathing.html#bvm-controls');
    assert.deepEqual(await page.locator('.breath-inputs dt .mouse-key').allTextContents(),['Left mouse button (LMB)','Right mouse button (RMB)','Middle mouse button (MMB)']);
    assert.equal(await page.locator('.breath-inputs dt svg').count(),3);
    const anchor=page.locator('#bvm-controls');
    const top=await anchor.evaluate(e=>e.getBoundingClientRect().top);
    const floor=await page.evaluate(()=>Math.max(0,...[...document.querySelectorAll('header,nav,div')].filter(e=>
      e.offsetHeight && e.offsetHeight<120 && ['sticky','fixed'].includes(getComputedStyle(e).position)
      && e.getBoundingClientRect().top<100 && e.getBoundingClientRect().right>innerWidth/2
      && e.getBoundingClientRect().left<innerWidth/2).map(e=>e.getBoundingClientRect().bottom)));
    assert(top>=floor-1 && top<400, 'Direct link obscured at '+width+' ('+top+' vs '+floor+')');
    const photo=page.locator('.breath-inputs img');
    await photo.evaluate(img=>img.decode());
    assert(Math.abs((await anchor.boundingBox()).y-top)<1,'Image moved heading');
    await open('airway.html#tube-depth');
    const entry=page.locator('.item-entry:has(#tube-depth)');
    assert.equal(await entry.locator('.menu-close').count(),4);
    const control=entry.locator('[data-menu-src="img/menus/airway-view.png"]').first();
    await control.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    const popup=page.locator('#action-picture');
    assert.equal(await control.getAttribute('aria-label'),'Show menu for '+(await control.textContent()).trim());
    const before=await control.boundingBox();
    if(width===390) await control.tap();
    else await control.hover();
    await popup.waitFor({state:'visible',timeout:3000});
    await popup.locator('img').evaluate(img=>img.decode());
    const bounds=await popup.boundingBox();
    assert(bounds.x>=0 && bounds.x+bounds.width<=width && bounds.y>=0 && bounds.y+bounds.height<=861);
    await page.locator('.library').evaluate(el=>el.dispatchEvent(new Event('scroll')));
    assert(await popup.isVisible(), 'Independent sidebar scrolling keeps the preview open');
    assert.deepEqual(await control.boundingBox(),before);
    await page.keyboard.press('Escape');
    assert(await popup.isHidden());
    await control.focus();
    await page.keyboard.press('Enter');
    assert(await popup.isVisible());
    await page.keyboard.press('Escape');
    assert(await popup.isHidden());
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width,'Tour order, mouse buttons, menu positioning, keyboard and image dimensions verified.');
  }
} finally { await browser.close(); }
