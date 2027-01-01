import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL('../docs/',import.meta.url);
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  // Headless Chromium hides the Windows style scrollbars unless explicitly enabled.
  ignoreDefaultArgs:['--hide-scrollbars'],args:['--disable-features=OverlayScrollbar']
});
const errors = [];
async function open(width,height,guide,motion='reduce') {
  const page = await browser.newPage({viewport:{width,height},offline:true,reducedMotion:motion});
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.goto(new URL(guide,base).href);
  await page.waitForSelector('html:not([data-preparing])');
  await page.evaluate(async()=>{ await WikiLanguage.ready; await document.fonts.ready; });
  return page;
}
async function menu(width,height) {
  const p = await open(width,height,'accessibility.html');
  const geometry = () => p.evaluate(()=>[...document.querySelectorAll('.side,.main,h1,.secbar')].map(el=>{
    const r=el.getBoundingClientRect();
    return [r.x,r.width];
  }));
  const before = await geometry();
  await p.evaluate(()=>{document.documentElement.style.overflow='hidden';});
  assert.deepEqual(await geometry(),before,'A scroll lock moved the columns at '+width);
  await p.evaluate(()=>document.documentElement.style.removeProperty('overflow'));
  assert.deepEqual(await geometry(),before);
  if(width<820)await p.locator('#navBtn').click();
  const summary=p.locator('#wiki-language');
  await summary.click();
  const rows=p.locator('.language-options button');
  const icons=await rows.evaluateAll(buttons=>Promise.all(buttons.map(async button=>{
    const flag=button.querySelector('.language-flag[aria-hidden=true]');
    const image=new Image();
    image.src=getComputedStyle(flag).backgroundImage.slice(5,-2);
    await image.decode();
    const label=button.querySelector('bdi');
    const range=document.createRange();
    range.selectNodeContents(label);
    return [button.dataset.language,new URL(image.src).pathname.split('/').pop(),
      flag.getBoundingClientRect().right < label.getBoundingClientRect().left,
      button.scrollWidth<=button.clientWidth+1,range.getClientRects().length];
  })));
  assert.equal(icons.length,16);
  const countries={'en-US':'us','en-GB':'gb',uk:'ua',ar:'sa','zh-CN':'cn',ja:'jp',ko:'kr'};
  for(const [lang,src,left,fit,lines] of icons) {
    assert.equal(src,(countries[lang]||lang)+'.svg');
    assert(left && fit && lines===1,lang+' flag or text overflow at '+width);
  }
  assert(await rows.first().evaluate(button=>{
    const r=button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.left+10,r.top+12));
  }),'The sidebar search must not cover the language options');
  const active=()=>p.evaluate(()=>document.activeElement.dataset.language);
  await summary.press('ArrowDown');
  assert.equal(await active(),'en-US');
  await p.keyboard.press('ArrowRight');
  assert.equal(await active(),'en-GB');
  await p.keyboard.press('ArrowDown');
  assert.equal(await active(),'es');
  await p.keyboard.press('End');
  assert.equal(await active(),'ko');
  assert(await rows.last().evaluate(button=>{
    const r=button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.left+10,r.bottom-10));
  }));
  await p.keyboard.press('Escape');
  assert(await summary.evaluate(el=>document.activeElement===el));
  if(width<820)await p.keyboard.press('Escape');
  assert.deepEqual(await geometry(),before);
  await p.close();
}

async function linkMoves(){
  const p=await open(1440,860,'breathing.html#bvm-controls','no-preference');
  await p.waitForSelector('#sbList a.part-current[href="#bvm-controls"]');
  const watch=await p.evaluateHandle(()=>{
    const root=document.documentElement;
    const held=['#bvm-controls','#sbList a[href="#bvm-controls"]','.library .skill-links a[href$="#bvm-controls"]']
      .map(selector=>document.querySelector(selector));
    const active=()=>Array.from(document.querySelectorAll(
      '#sbList a.part-current,.library .skill-links a.on,#sbList a.on,.library .skill-branch > a.on'
    ),a=>a.hash);
    const state={held,active};
    new MutationObserver(()=>{
      if(!state.seen)return;
      if(root.dataset.linkMove==='moving')state.directions.add(root.dataset.guideTurn);
      for(const hash of active())state.seen.add(hash);
    }).observe(root,{subtree:true,attributes:true,attributeFilter:['class','data-link-move','data-guide-turn']});
    return state;
  });
  const jump=async(hash,direction)=>{
    const start=await watch.evaluate(s=>{
      s.directions=new Set();
      s.seen=new Set();
      return s.active();
    });
    await p.locator('#sbList a[href="'+hash+'"]').click();
    await p.waitForFunction(({s,hash})=>s.directions.size && location.hash===hash &&
      !document.documentElement.hasAttribute('data-guide-turn') && s.active().includes(hash),{s:watch,hash});
    const end=await watch.evaluate(s=>({
      held:s.held.every(node=>node?.isConnected),seen:[...s.seen],directions:[...s.directions]
    }));
    assert(end.held,'A local link rebuilt the article or a sidebar at '+hash);
    assert.deepEqual(end.directions,[direction],'Wrong direction at '+hash);
    assert.deepEqual(end.seen.filter(id=>id!==hash && !start.includes(id)),[],'Unrelated entry selected before '+hash);
  };
  await jump('#part-positive-pressure-and-circulation-requirements','previous');
  await jump('#bvm-controls','next');
  const centered=await p.evaluate(()=>scrollY);
  await p.evaluate(()=>scrollBy({top:96,behavior:'instant'}));
  await jump('#bvm-controls','previous');
  assert(Math.abs(await p.evaluate(()=>scrollY)-centered)<2,'Repeat click did not center the same heading');
  await jump('#breathing-assessment','previous');

  // Cancel a capture before the browser can paint it. Only the second
  // destination may win, and the old title must stay gone after its fade.
  if (await p.evaluate(()=>!!document.startViewTransition)) {
    await p.evaluate(()=>{
      const click=hash=>document.querySelector('.library a[href$="'+hash+'"]').click();
      const sample=event=>{
        if (event.animationName!=='guide-in') return;
        document.removeEventListener('animationstart',sample);
        const animations=document.getAnimations().filter(a=>a.effect.pseudoElement?.startsWith('::view-transition'));
        for (const anim of animations) {
          anim.pause();
          anim.currentTime=260;
        }
        const title=getComputedStyle(document.documentElement,'::view-transition-old(guide-masthead)');
        window.landingFrame={
          old:Number(title.opacity),
          durations:animations.filter(a=>/^guide-(in|out)$/.test(a.animationName)).map(a=>a.effect.getTiming().duration),
          extraFade:document.getAnimations().some(a=>a.id==='guide-entry')
        };
        for (const anim of animations) anim.play();
      };
      document.addEventListener('animationstart',sample);
      click('#bvm-controls');
      click('#airway-collapse');
    });
    await p.waitForFunction(()=>location.hash==='#airway-collapse' && window.landingFrame &&
      !document.documentElement.hasAttribute('data-guide-turn'));
    assert.deepEqual(await p.evaluate(()=>window.landingFrame),{old:0,durations:[400,400],extraFade:false});
    assert(await watch.evaluate(s=>s.held[2].isConnected),'The library was rebuilt across guides');
  }
  await p.close();
}

async function searchBranch(motion) {
  const p=await open(1440,760,'airway.html#tube-depth',motion);
  const original=p.locator('.library #sections-airway .skill-links a[href$="#tube-depth"]');
  await original.waitFor();
  assert(await p.locator('#page-breathing').isHidden());
  await p.locator('.side #q').fill('Breath controls');
  await p.locator('#qr a[href="breathing.html#bvm-controls"]').click();
  await p.locator('main .search-hit').first().waitFor();
  await p.waitForFunction(()=>{
    if (location.hash!=='#bvm-controls' || document.querySelector('html[data-guide-turn],main.reading-scroll')) return false;
    const target=document.querySelector('.library .skill-links a.on[href="#bvm-controls"]');
    if (!target || target.closest('[inert]')) return false;
    const r=target.getBoundingClientRect();
    // A row behind a sticky ancestor or outside the scrolling pane is not usable.
    return r.height>0 && [r.top+2,r.bottom-2].every(y=>target.contains(document.elementFromPoint(r.left+r.width/2,y)));
  });
  assert(await original.isVisible(),'Search should preserve the previously expanded guide');
  assert(await p.locator('main #bvm-controls').isVisible());
  await p.close();
}

async function historyTurns(){
  const p=await open(1440,760,'airway.html','no-preference');
  const topic=async id=>{
    await p.waitForFunction(id=>{
      const visible=document.querySelectorAll('.lesson-step:not([hidden])');
      return visible.length===1 && visible[0].contains(document.getElementById(id)) &&
        !document.documentElement.hasAttribute('data-guide-turn');
    },id);
  };
  const scroll=async y=>{
    await p.evaluate(y=>scrollTo(0,y),y);
    await p.waitForFunction(y=>history.state?.guideY===y,y);
  };
  const position=async y=>p.waitForFunction(y=>Math.abs(scrollY-y)<2,y);
  await p.waitForFunction(()=>window.WikiGuides?.['breathing.html']!==undefined);
  await scroll(172);
  await p.locator('#sbList [data-a="surgical-airway"]').click();
  await topic('surgical-airway');
  await p.evaluate(()=>{
    document.querySelector('.topic-next').click();
    document.querySelector('.topic-prev').click();
  });
  await topic('endotracheal-tube-checks');
  await p.goBack();
  await topic('surgical-airway');
  await p.goBack();
  await topic('quick-assessment');
  await position(172);

  // Leave during an animated step and return to its final heading.
  await scroll(370);
  await p.evaluate(()=>{
    document.querySelector('.topic-next').click();
    document.querySelector('.zone-link').click();
  });
  await p.waitForSelector('html.zone-view');
  await p.locator('.zone-link').click();
  await topic('suction-controls-and-sweep');
  const top=await p.locator('#suction-controls-and-sweep').evaluate(el=>el.getBoundingClientRect().top);
  assert(top>=0 && top<160,'Saved the middle of an animation instead of the heading');
  await scroll(520);
  // The article returns before the experimental sidebar finishes its wipe.
  const breathing = p.locator('.guide-row a[href="breathing.html"]');
  await breathing.waitFor({state:'attached'});
  await breathing.evaluate(link=>link.click());
  await topic('breathing-assessment');
  await scroll(418);
  await p.goBack();
  await topic('suction-controls-and-sweep');
  await position(520);
  await scroll(275);
  await p.goForward();
  await topic('breathing-assessment');
  await position(418);
  await p.goBack();
  await topic('suction-controls-and-sweep');
  await position(275);
  await p.close();
}

try {
  for(const [width,height] of [[320,480],[390,844],[820,520],[1200,780],[1440,900],[1920,1080]]) {
    await menu(width,height);
  }
  await historyTurns();
  await linkMoves();
  for (const motion of ['reduce','no-preference']) await searchBranch(motion);
  assert.deepEqual(errors,[]);
  console.log('Stable scrollbar gutters, 16 language flags, keyboard selection, interrupted turns, reading history, local links and sidebar search passed.');
} finally {await browser.close();}
