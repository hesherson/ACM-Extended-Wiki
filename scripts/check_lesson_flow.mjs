import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const docs = pathToFileURL(resolve(import.meta.dirname,'../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,1024,390]) {
    const phone = width < 820;
    const motion = width === 1440;
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:phone,
      reducedMotion:motion ? 'no-preference' : 'reduce'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e => errors.push(e.message));
    const visit = async path => {
      await page.goto(new URL(path,docs).href);
      await page.evaluate(() => window.WikiLanguage.ready);
      await page.waitForSelector('html:not([data-preparing])');
    };
    const activate = link => phone ? link.tap() : link.click();
    async function current(id) {
      await page.locator('#sbList [data-a="'+id+'"].on').waitFor({state:'attached'});
      await page.waitForFunction(id => {
        const visible = [...document.querySelectorAll('main.lesson-active .sec')].filter(s => s.getClientRects().length);
        return visible.length === 1 && visible[0].contains(document.getElementById(id));
      },id);
      assert.equal(await page.locator('main .sec:visible').count(),1,'Only the selected topic is visible at rest');
      assert.equal(await page.locator('#sbList [data-a].on').count(),1);
    }
    async function checkLink(link,arrows) {
      assert.equal(await link.locator('svg path').count(),arrows);
      const layout = await link.evaluate(a => {
        const hover = matchMedia('(hover:hover) and (pointer:fine)').matches;
        const title = (hover && a.querySelector('.lesson-section')) || a.querySelector('strong');
        const label = title.getBoundingClientRect();
        const icon = a.querySelector('svg').getBoundingClientRect();
        const tail = a.closest('.lesson-tail');
        const center = rect => rect.left+rect.width/2;
        return {
          centered: Math.abs(center(label)-center(icon)) < 1 && Math.abs(center(icon)-center(tail.getBoundingClientRect())) < 1,
          stacked:label.bottom <= icon.top && a.offsetHeight >= 44,
          hint:getComputedStyle(a.querySelector('.lesson-cue')).display !== 'none',
          width:tail.getBoundingClientRect().width - a.closest('main').getBoundingClientRect().width,
          space:parseFloat(getComputedStyle(tail).paddingTop),
          gradient:getComputedStyle(tail,'::before').backgroundImage,
          plain:getComputedStyle(a).backgroundColor === 'rgba(0, 0, 0, 0)' && !a.clientTop
        };
      });
      assert(layout.centered && layout.stacked,'Center the destination above its arrow');
      assert(layout.plain && layout.space >= 32,'Separate the link from instructions without a separate box');
      assert.equal(layout.hint,!phone,'Show the hover instruction only for a mouse');
      assert(Math.abs(layout.width)<1,'Extend the gradient across the full reading column');
      assert.match(layout.gradient,/^linear-gradient/);
    }
    async function advance(id,keyboard = false) {
      const link = page.locator('.lesson-next[href="#'+id+'"]');
      const heading = page.locator('#'+id);
      assert.equal(await link.locator('strong').textContent(),(await heading.textContent()).trim());
      await checkLink(link,1);
      // Even at the bottom of the document, the following section stays
      // out of the reading area and the tab order until explicitly selected.
      await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert(await heading.isHidden(),'Scrolling alone must not open a new topic');
      assert.equal(await page.locator('main .sec:visible').count(),1);
      await link.evaluate(el => {
        const outgoing = el.closest('.sec');
        window.movement = {positions:new Set(),top:outgoing.getBoundingClientRect().top,fade:false};
        const observe = () => {
          if (outgoing.getClientRects().length) movement.positions.add(outgoing.getBoundingClientRect().top);
          if (outgoing.hasAttribute('data-departing')) {
            const tails = document.querySelectorAll('main .lesson-step:not([hidden]) > .lesson-tail');
            if ([...tails].some(tail => getComputedStyle(tail,'::before').opacity !== '0')) movement.floating = true;
          }
          const fade = document.getAnimations().find(a => a.id === 'lesson-arrival');
          if (fade?.effect.getKeyframes().some(key => Number(key.opacity) < 1)) movement.fade = true;
          movement.frame = requestAnimationFrame(observe);
        };
        observe();
      });
      if (keyboard) await link.press('Enter');
      else await activate(link);
      await page.waitForURL(url => url.hash === '#'+id);
      await current(id);
      await page.waitForFunction(id => document.activeElement.id === id,id);
      const result = await page.evaluate(() => {
        cancelAnimationFrame(movement.frame);
        const h = document.activeElement;
        const r = h.getBoundingClientRect();
        return {id:h.id,distance:movement.top-Math.min(...movement.positions),
          visible:h.contains(document.elementFromPoint(r.left+5,r.top+3)),
          frames:movement.positions.size,fade:movement.fade,floating:!!movement.floating,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert.equal(result.id,id,'Keyboard focus follows the new heading');
      assert(result.visible,'Keep the destination heading below the sticky controls');
      assert(result.overflow <= 1);
      assert(!result.floating,'Hide both gradients throughout the turn');
      assert.equal(result.fade,motion,'Respect the motion preference');
      if (motion) assert(result.frames > 2 && result.distance > 100,'The outgoing topic should move up smoothly');
    }

    await visit('menu.html#choose-colors-and-alignment');
    await current('choose-colors-and-alignment');
    const next = page.locator('.lesson-next[href="#gloves"]');
    const bounds = await next.boundingBox();
    assert(bounds.height >= 44 && bounds.y + bounds.height <= 828 && bounds.y > 420);
    await page.locator('#sbList [data-a="choose-colors-and-alignment"].viewed').waitFor({state:'attached'});
    assert.equal(await page.locator('#sbList .viewed').count(),1,'Direct links must not mark skipped topics');
    await advance('gloves');
    await page.goBack();
    await current('choose-colors-and-alignment');
    await page.goForward();
    await current('gloves');
    await advance('diagnostic-display',true);
    const last = page.locator('.lesson-next:visible');
    const source = page.locator('#next-guide');
    assert.equal(await last.getAttribute('href'),await source.getAttribute('href'));
    await checkLink(last,1);
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('.lesson-next:visible').count(),0);
    assert.equal(await page.locator('main .sec:visible').count(),await page.locator('main .sec').count());
    await page.emulateMedia({media:'screen'});
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    await current('diagnostic-display');
    if (await page.locator('#sbNow').isVisible()) await page.locator('#sbNow').click();
    await page.locator('#sbList [data-a="examine"]').click();
    await current('examine');
    await visit('menu.html#menu-keys');
    await current('acme-functions');
    await page.locator('#menu-keys').waitFor();
    // Only the heading's original position controls expansion. A short
    // reverse scroll down the article must keep the compact title in place.
    for (const top of [0,180,115,0]) {
      await page.evaluate(top => scrollTo({top,behavior:'instant'}),top);
      await page.waitForFunction(top => document.querySelector('main').classList.contains('title-compact') === !!top,top);
      await page.waitForSelector('.lesson-title-flight',{state:'detached'});
      const bar = width >= 1200 ? '.lesson-title-bar>div' : phone ? '#mbar .mbar-home' : '#sbNow .sb-lab';
      if (top) {
        const label = await page.locator(bar).evaluate(el => el.dataset.lessonTitle || el.textContent);
        assert.equal(label,(await page.locator('main>h1').textContent()).trim());
      }
    }
    if (!motion) {
      await page.evaluate(()=>scrollTo({top:33,behavior:'instant'}));
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.equal(await page.locator('.lesson-title-flight').count(),0);
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    }
    if (width >= 1200) {
      assert.equal(await page.locator('.lesson-title-bar>div').evaluate(el=>getComputedStyle(el).opacity),'0');
      const edge = await page.locator('#sbList').boundingBox();
      assert.equal(edge.y+edge.height,844,'Extend the outline divider to the bottom of a short guide');
      await visit('settings.html');
      assert(await page.locator('#sbList').evaluate(el => el.scrollHeight <= el.clientHeight+1),
        'Fit the long settings outline in the desktop viewport');
    }
    await visit('monitors.html#tempus-tour');
    await page.locator('.tp-guide .tour-play').waitFor();
    await advance('connect');
    await visit('airway.html#surgical-airway');
    await current('surgical-airway');
    // The full Cric Kit procedure includes a menu, confirmation and folded help.
    const menu = page.locator('.lesson-step:visible .skill-steps .menu-close');
    assert(await menu.isVisible(), 'Keep the placement menu beside the steps');
    assert(await page.locator('.lesson-step:visible .skill-help:not([open])').isVisible());
    const initial = await last.boundingBox();
    if (initial.y + initial.height > 828) {
      await page.evaluate(() => scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'}));
    }
    const transition = await last.boundingBox();
    assert(transition.y > 0 && transition.y + transition.height <= 828,
      'Keep the complete Breathing link in view under Surgical airway');
    assert.equal(await last.getAttribute('data-next-section'),'Breathing');
    await checkLink(last,2);
    assert.equal(await last.locator('strong').textContent(),'Continue on to Breathing');
    const destination = await source.evaluate(link => link.href);
    await activate(last);
    await waitForGuide(page, destination);
    await page.locator('main.page-breathing #breathing-assessment').waitFor();
    await current('breathing-assessment');

    // Start here keeps its own counter and forward destination, using the
    // same control as the standard guide, with no second section arrow.
    await visit('airway.html?learn=1');
    const lesson = page.locator('.lesson-nav:visible');
    const forward = lesson.locator('a[rel="next"]');
    assert.equal(await page.locator('.sec:has(.lesson-nav:visible) .lesson-next').count(),1);
    assert.equal(await lesson.locator('bdi').textContent(),'4 / 8');
    assert.equal(await forward.getAttribute('data-next-section'),'Breathing');
    await checkLink(forward,2);
    assert.equal(await forward.locator('strong').textContent(),'Continue on to Breathing');
    await activate(forward);
    await waitForGuide(page, 'breathing.html?learn=1#breathing-assessment');
    await current('breathing-assessment');
    assert.equal(await lesson.locator('bdi').textContent(),'5 / 8');
    await page.waitForSelector('html:not([data-guide-turn])');

    if (!phone) {
      // A short deliberate scroll in the far gutter should work even though
      // the center link is hundreds of pixels away from the pointer.
      await page.mouse.move(10,25);
      await page.evaluate(() => scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'}));
      const tail = page.locator('main .lesson-tail:visible');
      const cue = tail.locator('.lesson-invite');
      const title = tail.locator('.lesson-section');
      const prefix = tail.locator('.lesson-prefix');
      const opaque = el => el.evaluate(node => getComputedStyle(node).opacity === '1');
      await page.waitForTimeout(320);
      assert.equal(await cue.textContent(),'Hover here and scroll to move on to the next section');
      assert(await opaque(cue) && !await opaque(title));
      const before = await tail.boundingBox();
      await page.mouse.move(before.x+6,832);
      await page.waitForTimeout(300);
      assert.equal(await title.textContent(),'Monitoring');
      assert.equal(await prefix.textContent(),'Next Section:');
      assert(!await opaque(cue) && await opaque(title) && await opaque(prefix));
      assert(await cue.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a < .05),
        'Squeeze the invitation into the center before showing the destination');
      assert.deepEqual(await tail.boundingBox(),before,'The text swap must not reflow the page');
      await page.evaluate(() => {
        window.planes = new Set();
        document.addEventListener('animationstart',event=>planes.add(event.animationName));
      });
      await page.mouse.wheel(0,100);
      await waitForGuide(page,'monitors.html?learn=1#spot-checks');
      await page.waitForSelector('html:not([data-guide-turn])');
      if (await page.evaluate(() => !!document.startViewTransition)) {
        assert.equal(await page.evaluate(() => planes.has('guide-out') && planes.has('guide-in')),motion,
          'Blend the articles across guides unless the reader prefers reduced motion');
      }
      await current('spot-checks');
      await page.goBack();
      await waitForGuide(page,'breathing.html?learn=1#breathing-assessment');
      await current('breathing-assessment');
    }

    // The compact buttons and the desktop outline follow the same order.
    const prev = page.locator('.lesson-controls .topic-prev');
    const nextButton = page.locator('.lesson-controls .topic-next');
    await activate(prev);
    await waitForGuide(page,'airway.html?learn=1#quick-assessment');
    await current('quick-assessment');
    assert.equal(await lesson.locator('bdi').textContent(),'4 / 8');

    // Start here goes straight to the examination after its introduction.
    // The regular guides finish Physics, including Flight, before Assessment.
    await visit('menu.html?learn=1#examine');
    await activate(prev);
    await waitForGuide(page,'physics.html?learn=1#pressure-flow');
    await current('pressure-flow');
    assert.equal(await lesson.locator('bdi').textContent(),'1 / 8');
    await activate(nextButton);
    await waitForGuide(page,'menu.html?learn=1#examine');
    await visit('physics.html#pressure-flow');
    await current('pressure-flow');
    assert(await prev.isDisabled());
    assert.equal(await page.locator('#next-guide').getAttribute('href'),'physics-flight.html');
    assert.equal(await page.locator('#next-guide').getAttribute('data-next-section'),null);
    await visit('physics-flight.html');
    const lastPhysics = await page.locator('main .sec-head :is(h2,h3)[id]').last().getAttribute('id');
    await visit('physics-flight.html#'+lastPhysics);
    await current(lastPhysics);
    assert.equal(await page.locator('.lesson-next:visible').getAttribute('data-next-section'),'Assessment');
    await activate(nextButton);
    await waitForGuide(page,'menu.html');
    await activate(prev);
    await waitForGuide(page,'physics-flight.html#'+lastPhysics);
    await current(lastPhysics);

    await visit('breathing.html#breathing-assessment');
    assert.match(await prev.getAttribute('aria-label'),/Surgical airway/);
    await activate(prev);
    await waitForGuide(page,'airway.html#surgical-airway');
    await current('surgical-airway');
    await activate(nextButton);
    await waitForGuide(page,'breathing.html');
    await current('breathing-assessment');
    await visit('airway.html#quick-assessment');
    await activate(nextButton);
    await current('suction-controls-and-sweep');
    await activate(prev);
    await current('quick-assessment');
    if (width === 1440) {
      const savedY = await page.evaluate(() => {
        window.scrollTo({top:310,behavior:'instant'});
        return scrollY;
      });
      assert(savedY > 150);
      await page.keyboard.press('ArrowRight');
      await current('suction-controls-and-sweep');
      await page.goBack();
      await current('quick-assessment');
      await page.waitForFunction(y=>Math.abs(scrollY-y)<2,savedY);
      await page.goForward();
      await current('suction-controls-and-sweep');
      await page.keyboard.press('ArrowLeft');
      await current('quick-assessment');
      await page.locator('#q').focus();
      await page.keyboard.press('ArrowRight');
      await current('quick-assessment');
      await page.keyboard.press('Escape');
    }

    await visit('airway.html?wiki-language=de#surgical-airway');
    await current('surgical-airway');
    const translated = await page.evaluate(() => WikiLanguage.text('Continue on to Breathing'));
    assert.notEqual(translated,'Continue on to Breathing');
    assert.equal(await last.locator('strong').textContent(),translated);
    assert.equal(await last.locator('.lesson-section').textContent(),'Atmung');
    assert.equal(await last.locator('.lesson-prefix').textContent(),'Nächster Abschnitt:');
    assert.match(await last.locator('.lesson-invite').textContent(),/scrollen/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.close();
    console.log('Checked single topics, section transitions, focus, scrolling, progress and print at '+width+'px.');
  }
  // Wrapped lines follow scroll in both directions, including a stop halfway.
  const dock = await browser.newPage({reducedMotion:'no-preference'});
  dock.setDefaultTimeout(7000);
  dock.on('pageerror',err=>errors.push(err.message));
  const at = top => dock.evaluate(async top => {
    scrollTo({top,behavior:'instant'});
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return [...document.querySelectorAll('.lesson-title-flight')].map(el=>{
      const {top,left,width,height}=el.getBoundingClientRect();
      return {top,left,width,height,visibility:getComputedStyle(el).visibility};
    });
  },top);
  for (const width of [320,390,820,1440]) {
    await dock.setViewportSize({width,height:844});
    await dock.goto(new URL('breathing.html?width='+width,docs).href);
    await dock.waitForSelector('html:not([data-preparing])');
    await dock.evaluate(async () => {
      await WikiLanguage.ready;
      await document.fonts.ready;
    });
    await at(0);
    const early = await at(14), middle = await at(44);
    assert(early.length >= 2 && middle.length === early.length,'Wrapped title at '+width);
    assert(middle.every(line=>line.visibility==='visible'),'Visible in transit at '+width);
    await dock.waitForTimeout(330);
    assert.deepEqual(await at(44),middle,'Hold position when scrolling stops at '+width);
    const late = await at(70);
    for (const key of ['top','height']) {
      assert(early[0][key] > middle[0][key] && middle[0][key] > late[0][key],
        'Gradual movement and shrinkage at '+width);
    }
    assert.deepEqual(await at(44),middle,'Reverse without jumping at '+width);
    if (width < 820) {
      const distance = (await dock.locator('main>h1').boundingBox()).height+32;
      // The title must never bend around the Contents strip or squeeze
      // horizontally and grow again on the way into the phone header.
      let before = early;
      for (const step of [.2,.3,.4,.5,.6,.7,.75,.8,.85,.9,.95]) {
        const now = await at(Math.round(distance*step));
        assert.equal(now.length,early.length);
        now.forEach(({left,top,width:span,height},i)=>{
          const prev = before[i];
          assert(left>=prev.left-.1 && top<=prev.top+.1 &&
            span<=prev.width+.1 && height<=prev.height+.1,'Direct title path at '+width+'px, '+step);
        });
        before = now;
      }
      const crossing = await at(Math.round(distance*.8));
      for (const control of await dock.locator('#mbar button,.lesson-controls button').all()) {
        const box = await control.boundingBox();
        if (box) assert(crossing.every(line=>line.top>=box.y+box.height || line.top+line.height<=box.y ||
          line.left>=box.x+box.width || line.left+line.width<=box.x),
          'Keep the phone controls clear at '+width);
      }
    }
    assert.deepEqual(await at(180),[]);
    const geometry = await dock.evaluate(()=>{
      const text=document.querySelector('.lesson-dock-text');
      const box=text.getBoundingClientRect(), parent=text.parentElement.getBoundingClientRect();
      return {single:box.height<=24,full:text.textContent===document.querySelector('main>h1').textContent,
        fits:box.left>=parent.left-1 && box.right<=parent.right+1};
    });
    assert.deepEqual(geometry,{single:true,full:true,fits:true},'Dock at '+width);
    assert.deepEqual(await at(44),middle,'Expand along the same path at '+width);
    await dock.evaluate(()=>document.fonts.dispatchEvent(new Event('loadingdone')));
    assert.deepEqual(await at(44),middle,'Preserve position after a font refresh at '+width);
    assert.deepEqual(await at(0),[]);
    assert.equal(await dock.locator('main.moving-title,main.title-compact').count(),0);
  }
  // Jump straight into a long guide from the tablet sidebar. Space for
  // both arrows must be reserved before the compact label is measured.
  await dock.setViewportSize({width:820,height:844});
  await dock.goto(new URL('index.html#home',docs).href);
  await dock.waitForFunction(()=>window.WikiGuides && document.getElementById('page-cbrn'));
  await dock.evaluate(()=>document.getElementById('page-cbrn').click());
  await at(0);
  await at(200);
  await dock.waitForTimeout(260);
  assert(await dock.locator('.lesson-dock-text').evaluate(el=>
    el.getBoundingClientRect().right <= el.parentElement.getBoundingClientRect().right+1),
    'A quick guide switch keeps the whole title visible');
  await dock.setViewportSize({width:1440,height:844});
  await dock.goto(new URL('injuries.html?wiki-language=de',docs).href);
  await dock.waitForSelector('html:not([data-preparing])');
  await dock.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready});
  const wrapped = await at(52);
  assert(wrapped.length>1 && wrapped.at(-1).top+wrapped.at(-1).height <=
    (await dock.locator('main > .lede').boundingBox()).y,'Keep the introduction clear of the moving title');
  await dock.setViewportSize({width:320,height:568});
  await at(0);
  await at(52);
  const words = await dock.locator('.lesson-title-flight').allTextContents();
  assert.equal(words.join(' '),await dock.locator('main>h1').textContent(),
    'Keep every word of a translated title together while moving');
  await at(0);
  assert(await dock.locator('#mbar .mbar-home').isVisible());
  await dock.close();
  // A docked title belongs to the active topic, even when reached by
  // a deep link. Touch, mouse and keyboard must preserve that destination.
  const jump = await browser.newPage({hasTouch:true,reducedMotion:'no-preference'});
  jump.setDefaultTimeout(7500);
  jump.on('pageerror',error=>errors.push(error.message));
  for (const width of [320,390,820,1200,1440,1920]) {
    const reduced=width===1200;
    await jump.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'});
    await jump.setViewportSize({width,height:width===320 ? 568 : 780});
    await jump.goto(new URL('breathing.html?wiki-language=de#bvm-controls',docs).href);
    await jump.waitForSelector('html:not([data-preparing])');
    await jump.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready});
    await jump.evaluate(()=>scrollTo({top:520,behavior:'instant'}));
    const action = jump.locator('button.lesson-top');
    await action.waitFor();
    const state = () => jump.evaluate(()=>({
      url:location.href, history:history.length,
      topic:document.querySelector('.sec:not([hidden]) .sec-head :is(h2,h3)').id,
      menu:document.querySelector('#sbNow').getAttribute('aria-expanded')
    }));
    const before = await state();
    assert.equal(await action.getAttribute('title'),'Nach oben');
    await jump.evaluate(()=>{
      window.returnPath=[];
      window.addEventListener('scroll',()=>returnPath.push(scrollY),{passive:true});
    });
    if (width<820) await action.tap();
    else if (width===820 || width===1440) await action.click();
    else await action.press('Enter');
    await jump.waitForFunction(()=>scrollY===0 && !document.querySelector('.lesson-top'));
    assert.deepEqual(await state(),before,'Preserve the active topic at '+width);
    assert(await jump.locator('main>h1').evaluate(el=>el===document.activeElement));
    const moved = await jump.evaluate(()=>returnPath.some(y=>y>0 && y<520));
    assert.equal(moved,!reduced,'Smooth return unless motion is reduced at '+width);
    if (width<820) assert(await jump.locator('#mbar .mbar-home[href="index.html"]').isVisible());
    if (width===820) {
      await jump.evaluate(()=>scrollTo({top:360,behavior:'instant'}));
      await action.waitFor();
      await jump.locator('#sbNow .sb-caret').click();
      assert(await jump.locator('#sbList').isVisible(),'Contents remains independent of the title');
    }
  }
  await jump.close();

  // Old links in saved games, chat and bookmarks should keep the language
  // and open the same skill in its new guide without a history detour.
  const saved = await browser.newPage({reducedMotion:'reduce'});
  for (const [origin, destination, id] of [
    ['airway','breathing','bvm-controls'],['airway','chest','chest-tube'],
    ['bleeding','shock','stroke-volume-and-resistance'],['bleeding','warming','hypothermia-amp-active-rewarming-hpmk'],
    ['ov_bleeding','bleeding','control-hemorrhage'],['access','infusions','slow-medication-pushes'],
    ['access','drip','drip-calculator'],['iv-sets','blood','choose-blood'],['injuries','cbrn','cbrn']
  ]) {
    const suffix = '.html?wiki-language=de#'+id;
    await saved.goto(new URL(origin+suffix,docs).href, {waitUntil:'commit'});
    await saved.waitForURL(new URL(destination+suffix,docs).href, {timeout:8000});
    await saved.locator('main #'+id).waitFor({state:'attached'});
    await saved.waitForSelector('html[lang="de"]');
  }
  await saved.close();
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
