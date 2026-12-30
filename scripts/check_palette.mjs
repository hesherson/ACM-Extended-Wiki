import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const base=pathToFileURL(resolve(import.meta.dirname,'../docs')+'/');
const paper={
  solarized:'rgb(0, 43, 54)', monokai:'rgb(39, 40, 34)', gruvbox:'rgb(40, 40, 40)',
  monochrome:'rgb(19, 19, 19)', colorblind:'rgb(16, 25, 37)'
};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
try {
  const p=await browser.newPage({offline:true,reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  const open=async file=>{
    await p.goto(new URL(file,base).href);
    await p.waitForSelector('html:not([data-preparing])');
    await p.evaluate(()=>document.fonts.ready);
  };
  const button=p.locator('#paletteBtn'), menu=p.locator('#paletteMenu');
  const bg=()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor);
  await open('ventilator.html#start-and-reassess');
  assert.equal(await bg(),paper.solarized);
  for (const [key,value] of Object.entries(paper)) {
    const pos=()=>p.evaluate(()=>[location.href,scrollY,document.querySelector('.library').scrollTop]);
    const before=await pos();
    await button.click();
    await menu.locator('[data-theme-choice='+key+']').click();
    assert.equal(await bg(),value);
    assert.deepEqual(await pos(),before);
    assert(await menu.isHidden());
    assert.equal(await menu.locator('[aria-checked=true]').getAttribute('data-theme-choice'),key);
    await p.reload();
    await p.waitForSelector('html:not([data-preparing])');
    assert.equal(await bg(),value);
    assert.equal(await p.locator('html').getAttribute('data-palette'),key);
  }
  await p.locator('#nightBtn').click();
  assert.equal(await bg(),'rgb(0, 0, 0)');
  await p.locator('#nightBtn').click();
  assert.equal(await bg(),paper.colorblind);
  await button.press('Enter');
  await p.keyboard.press('Home');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await bg(),paper.monokai);
  await p.locator('.shortcuts a[href="items.html"]').click();
  await p.locator('main.page-items').waitFor();
  assert.equal(await bg(),paper.monokai);
  for(const width of [320,390,820,1200,1440,1920]) {
    await p.setViewportSize({width,height:width===320?480:842});
    if(width<820)await p.locator('#navBtn').click();
    await button.click();
    const bounds=await menu.boundingBox();
    assert(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+1 && bounds.y>=0);
    assert(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.keyboard.press('Escape');
    assert(await menu.isHidden() && await button.isVisible());
    if(width<820)await p.keyboard.press('Escape');
  }
  await open('accessibility.html?wiki-language=de#wiki-controls');
  assert.notEqual(await button.getAttribute('aria-label'),'Color theme');
  assert.notEqual(await menu.locator('[data-theme-choice=colorblind]').textContent(),'Colorblind friendly');
  await button.click();
  await p.locator('#wiki-language').click();
  assert(await menu.isHidden());
  assert.deepEqual(errors,[]);
  console.log('Five palettes, persistent choices, night mode, navigation, keyboard, localization and six viewport widths passed.');
} finally {await browser.close()}
