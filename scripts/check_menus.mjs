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
const listMenus = ['self','blood-iv','devices','litters','general','cbrn','mask-on','filter','detector','talon','carrier','drag-straps'];
for (const name of listMenus) {
  assert.equal(source[name].layout, 'list', name);
  assert.equal(source[name].build, 'B456', name);
}
for (const [name,{path,box:[x,y,w,h],frame=[1920,1080]}] of Object.entries(source)) {
  assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=frame[0] && y+h<=frame[1], name);
  const data = readFileSync(resolve(root,'docs',path));
  assert(data.equals(readFileSync(resolve(root,'src',path))), name);
  if (path.endsWith('.png')) assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],frame,name);
}

const icons = JSON.parse(readFileSync(resolve(root,'src/action-icons.json'),'utf8'));
for (const file of new Set(Object.values(icons))) {
  assert(readFileSync(resolve(root,'docs',file)).equals(readFileSync(resolve(root,'src',file))), file);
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
    for (const [file,labels] of [
      ['ventilator.html#start-and-reassess',['Advanced Treatments','Connect Airway > Ventilator','Connect CPAP Mask']],
      ['menu.html#acme-functions',['ACME Functions','Medications','Blood and IV','Monitors and Devices']]
    ]) {
      await open(file);
      for (const name of labels) {
        const action = page.locator('main .sec:visible .game-action').filter({hasText:name}).first();
        const info = await action.evaluate(async a => {
          const icon = getComputedStyle(a,'::before');
          const image = new Image();
          image.src = icon.backgroundImage.slice(5,-2);
          await image.decode();
          return [a.textContent,image.src,icon.display,parseFloat(icon.width),a.dataset.menuSrc];
        });
        assert.equal(info[0],name);
        assert(info[1].endsWith('/'+icons[name]) && info[2]==='inline-block' && info[3]>12,name);
        if (name==='ACME Functions') assert.equal(info[4],source.self.path);
        if (name==='Advanced Treatments') assert.equal(info[4],'img/menus/ventway-connect.png');
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file);
    }
    const groups=page.locator('.ace-functions>.ace-group');
    assert.deepEqual(await groups.locator('summary .game-action').allTextContents(),
      ['Litters and Transport','CBRN','Medications','Blood and IV','Monitors and Devices','General']);
    assert.equal(await page.locator('.ace-group[open]').count(),0);
    assert.equal(await groups.locator('summary [role=button]').count(),0,'The entire summary toggles its actions');
    for (const [i, group] of (await groups.all()).entries()) {
      const label=group.locator('summary');
      if(i===0) await label.press('Enter');
      else if(width===390) await label.tap();
      else await label.click();
      assert.equal(await page.locator('.ace-group[open]').count(),1);
      await group.locator('.ace-options>li').first().waitFor({state:'visible',timeout:2400});
      const photo=['litters','cbrn',null,'blood-iv','devices','general'][i];
      if (photo) {
        const shot = group.locator('.menu-frame img');
        await shot.evaluate(image => image.decode());
        assert.equal(await shot.getAttribute('src'),source[photo].path);
        assert(await shot.isVisible());
      }
      assert(await group.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Menu routes must fit a narrow phone');
    }
    for (const file of ['menu.html#acme-functions','transport.html#load-casualty','cbrn.html#cbrn','blood.html#blood-stock']) {
      await open(file);
      const pictures=await page.locator('main [data-menu-src],main .menu-frame').evaluateAll(nodes=>
        nodes.map(el=>el.dataset.menuSrc || el.getAttribute('href')));
      for(const name of listMenus) {
        assert(!pictures.includes('img/menus/'+name+'.png'),file+' still shows a radial menu in '+name);
      }
    }
    await open('index.html');
    await page.locator('#q').fill('where is the Narc Box');
    assert.equal(await page.locator('#qr a').first().getAttribute('href'),'menu.html#narc-box');
    await page.locator('#q').press('Enter');
    await page.locator('#narc-box').waitFor();
    for (const [file,labels] of [
      ['menu.html#narc-box',['Narc Box: Draw + Administer','Give Drawn Syringe']],
      ['infusions.html#medication-mixtures-and-preparation',['Narc Box: Draw + Administer']],
      ['infusions.html#slow-medication-pushes',['Narc Box: Draw + Administer','Give Drawn Syringe']],
      ['infusions.html#body-map',['Give Drawn Syringe']]
    ]) {
      await open(file);
      const section=page.locator('main .sec:visible');
      const actions=await section.locator('.game-action').evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.dataset.menuSrc]));
      assert(actions.some(([name])=>name==='Medication'),file+' needs the medical menu tab');
      assert(!actions.some(([name])=>name==='Open Narc Box'),file+' must show patient actions');
      for (const name of labels) {
        assert(actions.some(([label,image])=>label===name && image==='img/menus/iv-push.png'),file+' '+name);
      }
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
    const middle = await anchor.evaluate(el=>el.getBoundingClientRect().top+el.offsetHeight/2);
    assert(top>=floor-1 && Math.abs(middle-(860+floor)/2)<12,
      'Center BVM controls below the pinned titles at '+width+' ('+middle+' vs '+floor+')');
    await page.locator('.guide-wipe').first().waitFor({state:'attached',timeout:3500});
    assert(await anchor.evaluate(el=>{
      const word=document.createRange();
      word.selectNodeContents(el);
      const text=word.getBoundingClientRect(), mark=document.querySelector('.guide-wipe').getBoundingClientRect();
      return Math.abs(mark.width-text.width-6)<1 && Math.abs(mark.left-text.left+3)<1 &&
        Math.abs(mark.top-text.top+2)<1;
    }),'The highlight should fit the text and leave the rest of the row clear');
    assert(await anchor.evaluate(el=>el.closest('article').textContent.includes('BVM ventilation visual cue')),
      'Keep ventilation settings with BVM controls');
    if (width===390) assert(await page.locator('.breath-inputs dd').evaluateAll(rows=>
      rows.every(row=>row.getBoundingClientRect().top>=row.previousElementSibling.getBoundingClientRect().bottom)),
      'Place each control above its explanation on narrow screens');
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
