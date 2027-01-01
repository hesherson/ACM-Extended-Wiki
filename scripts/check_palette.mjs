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
  assert.equal(await bg(),paper.colorblind);
  const defaultChoice = menu.locator('[data-theme-choice]').first();
  assert.equal(await defaultChoice.textContent(),'ACME Theme (colorblind friendly)');
  assert.equal(await defaultChoice.getAttribute('aria-checked'),'true');
  await p.evaluate(()=>localStorage.setItem('acm.palette','obsolete'));
  await open('ventilator.html#start-and-reassess');
  assert.equal(await bg(),paper.colorblind);
  const staticPage=await browser.newPage({javaScriptEnabled:false,offline:true});
  await staticPage.goto(new URL('index.html',base).href);
  assert.equal(await staticPage.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),paper.colorblind);
  await staticPage.close();
  for (const [key,value] of Object.entries(paper)) {
    const pos=()=>p.evaluate(()=>[location.href,scrollY,document.querySelector('.library').scrollTop]);
    const before=await pos();
    await button.click();
    await menu.locator('[data-theme-choice='+key+']').click();
    assert.equal(await bg(),value);
    assert(await p.locator('#sections-ventilator').evaluate(panel=>{
      const branch=panel.closest('.nav-topic').querySelector(':scope > div');
      return [branch,panel,panel.querySelector('.jump-children'),panel.querySelector('.skill-links')].every(level=>{
        const css=getComputedStyle(level);
        return css.backgroundColor!=='rgba(0, 0, 0, 0)' && css.backgroundClip==='content-box';
      });
    }),key+' nested shading should start at the branch line');
    assert.deepEqual(await pos(),before);
    assert(await menu.isHidden());
    assert.equal(await menu.locator('[aria-checked=true]').getAttribute('data-theme-choice'),key);
    await p.reload();
    await p.waitForSelector('html:not([data-preparing])');
    assert.equal(await bg(),value);
    assert.equal(await p.locator('html').getAttribute('data-palette'),key);
  }
  // Finder is independent of the chosen palette. Keep the screen itself
  // unfiltered so a white bookmark can stay white against the red article.
  const eye=p.locator('#nightBtn');
  assert.equal(await eye.getAttribute('aria-label'),'Finder Mode');
  assert(await eye.locator('svg.finder-eye').isVisible());
  const glow=()=>eye.locator('.finder-gaze').evaluate(el=>getComputedStyle(el).filter);
  assert.equal(await glow(),'none');
  await eye.click();
  assert.match(await glow(),/drop-shadow/,'The lens glows only while Finder is enabled');
  assert.equal(await bg(),'rgb(0, 0, 0)');
  assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).filter),'none');
  assert.equal(await eye.getAttribute('aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>localStorage.getItem('acm.finder')),'1');
  const warmText=()=>p.evaluate(()=>getComputedStyle(document.body).color);
  const ink=await warmText();
  const [red,green,blue]=ink.match(/\d+/g).map(Number);
  assert(red>green*1.25 && green>blue,'Finder should use red ink');
  await button.click();
  await menu.locator('[data-theme-choice=gruvbox]').click();
  assert.equal(await bg(),'rgb(0, 0, 0)');
  assert.equal(await warmText(),ink,'Selecting a palette keeps Finder on');
  await p.reload();
  await p.waitForSelector('html:not([data-preparing])');
  assert.equal(await warmText(),ink);
  assert.equal(await eye.getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('html').getAttribute('data-palette'),'gruvbox');
  await eye.click();
  assert.equal(await eye.getAttribute('aria-pressed'),'false');
  assert.equal(await bg(),paper.gruvbox);
  await button.click();
  await menu.locator('[data-theme-choice=colorblind]').click();
  await button.press('Enter');
  await p.keyboard.press('Home');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await bg(),paper.monokai);
  await p.locator('.shortcuts a[href="items.html"]').click();
  await p.locator('main.page-items').waitFor();
  assert.equal(await bg(),paper.monokai);
  for(const width of [320,390,820,1200,1440,1920]) {
    await p.setViewportSize({width,height:width===320?480:842});
    if(width<820)await p.locator('#navBtn').click();
    assert(await eye.evaluate(btn=>{
      const box=btn.getBoundingClientRect(), icon=btn.querySelector('svg').getBoundingClientRect();
      return icon.width>=34 && icon.width===icon.height && icon.width<=box.width-8 && icon.height<=box.height-8
        && Math.abs(icon.left+icon.width/2-box.left-box.width/2)<1 && Math.abs(icon.top+icon.height/2-box.top-box.height/2)<1;
    }),'Keep the larger Finder eye centered inside its control at '+width);
    await button.click();
    const bounds=await menu.boundingBox();
    assert(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+1 && bounds.y>=0);
    assert(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.keyboard.press('Escape');
    assert(await menu.isHidden() && await button.isVisible());
    if(width<820)await p.keyboard.press('Escape');
  }
  // Themes set ink, never the placement or direction of a selection mark.
  for (const width of [390,1440]) {
    await p.setViewportSize({width,height:840});
    await open('medications.html?wiki-language=en-US#infusion-ketamine');
    if (width===390) await p.locator('#navBtn').click();
    let bounds;
    for (const key of [...Object.keys(paper),'finder']) {
      if (key==='finder') await p.locator('#nightBtn').click();
      else {
        await button.click();
        await menu.locator('[data-theme-choice='+key+']').click();
      }
      const mark=await p.locator('.shortcuts a.on').evaluate(el=>{
        const line=getComputedStyle(el,'::after');
        const row=document.querySelector('.med-index a.on');
        return {
          bounds:[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight],
          shortcut:getComputedStyle(el).boxShadow, medication:getComputedStyle(row).boxShadow,
          bottom:line.bottom,height:line.height, width:parseFloat(line.width),
          scale:new DOMMatrix(line.transform).a
        };
      });
      bounds ??= mark.bounds;
      assert.deepEqual(mark.bounds,bounds,'Changing palette must keep shortcuts still');
      assert.equal(mark.shortcut,'none',key+' cannot add a second marker');
      assert.equal(mark.bottom,'0px');
      assert.equal(mark.height,'2px');
      assert.equal(mark.scale,1);
      assert(Math.abs(mark.width-bounds[2])<1);
      assert.match(mark.medication,/3px 0px .*inset/);
    }
    await p.locator('#nightBtn').click();
    if(width===390)await p.keyboard.press('Escape');
  }
  for (const reducedMotion of ['reduce','no-preference']) {
    await p.emulateMedia({reducedMotion});
    const topic=p.locator('.nav-topic:has(#page-bleeding) > summary');
    await topic.click();
    await p.locator('.guide-branch:has(#page-bleeding) .guide-row button').click({trial:true});
    const effects=await p.evaluate(()=>{
      const delays=node=>node.getAnimations({subtree:true}).filter(a=>a.id==='wiki-row')
        .map(a=>a.effect.getTiming().delay);
      const btn=document.querySelector('#paletteBtn'), picker=document.querySelector('#paletteMenu');
      btn.click();
      const palette=delays(picker), selected=delays(picker.querySelector('[aria-checked=true]'));
      btn.click();
      const branch=document.querySelector('#page-bleeding').closest('.guide-branch');
      const branchBtn=branch.querySelector('button');
      branchBtn.click();
      const panel=branch.querySelector('.guide-jumps');
      const rows=delays(panel);
      const dropping=panel.getAnimations().some(a=>a.transitionProperty==='height');
      const supported=CSS.supports('interpolate-size:allow-keywords');
      const focused=document.activeElement===branchBtn;
      branchBtn.click();
      return {palette,rows,selected,focused,dropping,supported};
    });
    await topic.click();
    assert(effects.focused && !effects.selected.length);
    if (effects.supported) assert.equal(effects.dropping,reducedMotion==='no-preference');
    for (const delays of [effects.palette,effects.rows]) {
      if (reducedMotion==='reduce') assert.equal(delays.length,0);
      else assert(new Set(delays).size>1,'Rows should arrive in sequence');
    }
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.setViewportSize({width:1280,height:820});
  await open('bleeding.html');
  assert(await p.locator('.guide-rail .outline-head strong').evaluate(el=>
    el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight)+1),'The outline title should fit beside the arrows');
  await p.locator('.guide-rail .rail-parts a').first().click();
  await p.locator('.guide-rail .rail-parts a.part-current').waitFor();
  assert(await p.locator('.guide-rail .rail-parts a.part-current').first().evaluate(leaf=>{
    const parent=leaf.closest('.rail-parts').previousElementSibling;
    return getComputedStyle(parent).backgroundColor!==getComputedStyle(leaf).backgroundColor;
  }),'Highlight the current entry without also highlighting the parent');
  const selection=await p.evaluate(async()=>{
    const library=document.querySelector('.side .library');
    const item=library.querySelector('.skill-links a.on');
    const skill=item.closest('.skill-branch'), branch=item.closest('.guide-branch');
    const topic=item.closest('.nav-topic'), summary=topic.querySelector('summary');
    async function selected(el) {
      // Let the tree observer move the endpoint after a disclosure changes.
      await Promise.resolve();
      const markers=[...library.querySelectorAll('a.on:has(>.tree-end),summary')].filter(row=>
        row.checkVisibility() && (row.matches('a') || getComputedStyle(row).boxShadow.includes('2px 0px')));
      return markers.length===1 && markers[0]===el;
    }
    const expand=(el,open)=>{
      const btn=el.querySelector('button');
      if(btn.getAttribute('aria-expanded')!==String(open)) btn.click();
    };
    topic.open=true;
    expand(branch,true);
    expand(skill,true);
    const leaf=await selected(item);
    expand(skill,false);
    const parent=await selected(skill.querySelector('a'));
    expand(branch,false);
    const guide=await selected(branch.querySelector('a'));
    summary.click();
    const closed=await selected(summary);
    summary.click();
    expand(branch,true);
    expand(skill,true);
    return {leaf,parent,guide,closed,restored:await selected(item)};
  });
  assert.deepEqual(selection,{leaf:true,parent:true,guide:true,closed:true,restored:true});
  await open('accessibility.html?wiki-language=de#wiki-controls');
  assert.notEqual(await button.getAttribute('aria-label'),'Color theme');
  assert.equal(await eye.getAttribute('aria-label'),'Suchmodus');
  assert.equal(await eye.getAttribute('title'),'Suchmodus');
  assert.equal(await defaultChoice.textContent(),'ACME Theme (bei Farbsehschwäche)');
  await button.click();
  await p.locator('#wiki-language').click();
  assert(await menu.isHidden());
  // Follow a leaf change in both trees at known animation times. The
  // shared stem stays lit, even when the second click reverses direction.
  // At 1920px the right rail starts on a half pixel.
  const probe=await browser.newPage({viewport:{width:1920,height:900},offline:true});
  probe.on('pageerror',e=>errors.push(e.message));
  probe.setDefaultTimeout(5000);
  const now=Date.now();
  await probe.clock.install({time:new Date(now)});
  await probe.clock.pauseAt(new Date(now+60000));
  await probe.goto(new URL('breathing.html#chest-examination',base).href);
  await probe.evaluate(()=>document.fonts.ready);
  await probe.clock.runFor(720);
  // The test clock advances JS frames. CSS disclosure transitions run
  // on the browser clock, so let the initial branches finish unfolding.
  await probe.evaluate(async()=>{
    const animations=[...document.querySelectorAll('.library,#sbList')]
      .flatMap(tree=>tree.getAnimations({subtree:true}));
    await Promise.allSettled(animations.filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished));
  });
  const lengths=()=>probe.evaluate(()=>['.library','#sbList'].map(selector=>
    document.querySelector(selector+' .tree-trace path')?.getTotalLength() ?? null));
  const choose=async id=>{
    await probe.evaluate(id=>document.querySelector('#sections-breathing a[href="#'+id+'"]').click(),id);
    await probe.waitForURL(url=>url.hash==='#'+id);
    await probe.clock.runFor(32);
  };
  assert.deepEqual(await lengths(),[null,null]);
  await choose('breathing-check');
  for (const selector of ['.library','#sbList']) {
    const aligned = await probe.locator(selector).evaluate(tree=>{
      const svg=tree.querySelector('.tree-trace'), path=svg.querySelector('path');
      const origin=Math.round(svg.getBoundingClientRect().left);
      const stem=tree.querySelector('a.on').getBoundingClientRect();
      const row=tree.querySelector('.tree-end').parentElement.getBoundingClientRect();
      const start=path.getPointAtLength(0), tip=path.getPointAtLength(path.getTotalLength());
      return origin+start.x===Math.round(stem.left)+1 &&
        origin+tip.x>=Math.round(row.left)+1 && row.height===Math.round(row.height);
    });
    assert(aligned,selector+' should keep the animated stroke on the static branch grid');
  }
  const samples=[];
  for(let i=0;i<34;i++){
    samples.push(await lengths());
    await probe.clock.runFor(16);
  }
  for(const index of [0,1]){
    const path=samples.map(row=>row[index]).filter(value=>value!==null);
    const joint=Math.min(...path);
    assert(joint>35 && path[0]>joint+24 && path.at(-1)>joint+3,
      'Retract to the shared junction and then extend toward the new label');
  }
  await choose('chest-examination');
  await probe.clock.runFor(80);
  const tip=(await lengths())[0];
  await choose('breathing-check');
  assert(Math.abs((await lengths())[0]-tip)<20,'An interruption should continue from the moving tip');
  await probe.clock.runFor(600);
  assert.deepEqual(await lengths(),[null,null]);
  assert(await probe.locator('#sections-breathing a.on[href="#breathing-check"]').isVisible());
  await probe.emulateMedia({reducedMotion:'reduce'});
  await choose('chest-examination');
  assert.deepEqual(await lengths(),[null,null]);
  // Sample the destination of each eased movement. CSS has its own clock.
  const gaze=probe.locator('#nightBtn .finder-gaze');
  const aim=()=>gaze.evaluate(el=>{
    const {e,f}=new DOMMatrix(el.style.transform || undefined);
    return [e,f];
  });
  const toggleEye=()=>probe.locator('#nightBtn').evaluate(el=>el.click());
  const point=async(x,y)=>{
    await probe.mouse.move(x,y);
    await probe.clock.runFor(32);
    return aim();
  };
  await toggleEye();
  assert.deepEqual(await point(1100,10),[0,0],'Reduced motion keeps the lens still');
  await toggleEye();
  await probe.emulateMedia({reducedMotion:'no-preference'});
  await probe.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await probe.clock.fastForward(13000);
  const glance=await aim();
  assert(Math.abs(glance[0])>1,'Occasional glance while Finder is off');
  await probe.clock.runFor(520);
  assert(glance[0]*(await aim())[0]<0,'Look in the other direction');
  await probe.clock.runFor(500);
  assert.deepEqual(await aim(),[0,0],'Recenter after glancing');
  await toggleEye();
  const [dx,dy]=await point(1200,10);
  assert(dx>0 && dy<0 && dx<4 && dy>-2,'Look toward the pointer without leaving the eye');
  assert((await point(10,898))[0]<0);
  await probe.evaluate(()=>document.dispatchEvent(new PointerEvent('pointerleave')));
  assert.deepEqual(await aim(),[0,0]);
  await point(1250,15);
  await probe.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.deepEqual(await point(1200,20),[0,0],'Stop tracking when the window loses focus');
  await probe.evaluate(()=>window.dispatchEvent(new Event('focus')));
  assert((await point(1200,15))[0]>0);
  await probe.evaluate(()=>window.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch'})));
  assert.deepEqual(await aim(),[0,0],'Release touch input');
  await point(1120,30);
  await probe.setViewportSize({width:390,height:820});
  await probe.locator('#sideNav[inert]').waitFor({state:'attached'});
  assert.deepEqual(await point(370,20),[0,0],'Do not track while the drawer is closed');
  await probe.close();
  assert.deepEqual(errors,[]);
  console.log('Five palettes, persistent choices, Finder Mode, navigation, keyboard, localization and six viewport widths passed.');
} finally {await browser.close()}
