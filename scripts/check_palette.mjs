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
  // Sample the rendered screen. A modal paints in a separate layer.
  const night=p.locator('#nightBtn');
  const tint=()=>p.evaluate(()=>getComputedStyle(document.documentElement).filter);
  await night.click();
  assert.equal(await bg(),paper.colorblind);
  const warmth=await tint();
  assert.match(warmth,/brightness\(0\.\d+\) sepia\(0\.\d+\)/);
  await button.click();
  await menu.locator('[data-theme-choice=gruvbox]').click();
  assert.equal(await bg(),paper.gruvbox);
  assert.equal(await tint(),warmth,'Selecting a palette keeps night mode on');
  await p.reload();
  await p.waitForSelector('html:not([data-preparing])');
  assert.equal(await tint(),warmth);
  assert.equal(await night.getAttribute('aria-pressed'),'true');
  await p.evaluate(()=>{
    for(const tag of ['div','dialog']){
      const el=document.createElement(tag);
      el.dataset.probe='';
      el.style.cssText='position:fixed;inset:0 auto auto 0;background:white;width:30px;height:30px;border:none;padding:0;margin:0;z-index:99999';
      document.body.append(el);
      if(tag==='dialog') el.showModal();
    }
  });
  const sample=async()=>{
    const pixel=await p.screenshot({clip:{x:12,y:12,width:1,height:1}});
    return p.evaluate(async data=>{
      const image=new Image();
      image.src='data:image/png;base64,'+data;
      await image.decode();
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.drawImage(image,0,0);
      return [...ctx.getImageData(0,0,1,1).data];
    },pixel.toString('base64'));
  };
  const modal=await sample();
  await p.locator('dialog[data-probe]').evaluate(el=>el.remove());
  const screen=await sample(),[r,g,b]=screen;
  assert(r<240 && r>g && g>b && b>140,'White should become a dimmer warm neutral');
  assert.deepEqual(modal,screen,'Modal and article get one identical tint');
  await night.click();
  assert.equal(await tint(),'none');
  assert.deepEqual(await sample(),[255,255,255,255]);
  await p.locator('div[data-probe]').evaluate(el=>el.remove());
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
    for (const key of [...Object.keys(paper),'night']) {
      if (key==='night') await p.locator('#nightBtn').click();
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
  const selection=await p.evaluate(()=>{
    const library=document.querySelector('.side .library');
    const item=library.querySelector('.skill-links a.on');
    const skill=item.closest('.skill-branch'), branch=item.closest('.guide-branch');
    const topic=item.closest('.nav-topic'), summary=topic.querySelector('summary');
    const markers=()=>[...library.querySelectorAll('a.on,summary')].filter(el=>
      el.checkVisibility() && getComputedStyle(el).boxShadow.includes('2px 0px'));
    function selected(el) {const list=markers();return list.length===1 && list[0]===el;}
    const expand=(el,open)=>{
      const btn=el.querySelector('button');
      if(btn.getAttribute('aria-expanded')!==String(open)) btn.click();
    };
    topic.open=true;
    expand(branch,true);
    expand(skill,true);
    const leaf=selected(item);
    expand(skill,false);
    const parent=selected(skill.querySelector('a'));
    expand(branch,false);
    const guide=selected(branch.querySelector('a'));
    summary.click();
    const closed=selected(summary);
    summary.click();
    expand(branch,true);
    expand(skill,true);
    return {leaf,parent,guide,closed,restored:selected(item)};
  });
  assert.deepEqual(selection,{leaf:true,parent:true,guide:true,closed:true,restored:true});
  await open('accessibility.html?wiki-language=de#wiki-controls');
  assert.notEqual(await button.getAttribute('aria-label'),'Color theme');
  assert.equal(await defaultChoice.textContent(),'ACME Theme (bei Farbsehschwäche)');
  await button.click();
  await p.locator('#wiki-language').click();
  assert(await menu.isHidden());
  // Follow a leaf change in both trees at known animation times. The
  // shared stem stays lit, even when the second click reverses direction.
  const probe=await browser.newPage({viewport:{width:1440,height:900},offline:true});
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
  await probe.close();
  assert.deepEqual(errors,[]);
  console.log('Five palettes, persistent choices, night mode, navigation, keyboard, localization and six viewport widths passed.');
} finally {await browser.close()}
