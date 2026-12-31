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
    await page.evaluate(() => {
      window.titleTurns = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (options?.id === 'lesson-title-dock') {
          const transforms = frames.map(key => new DOMMatrix(key.transform));
          titleTurns.push({start:transforms[0].a,end:transforms.at(-1).a,dy:transforms[0].f});
        }
        return animate.call(this,frames,options);
      };
    });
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
    if (!motion) assert.equal(await page.evaluate(() => titleTurns.length),0);
    if (width >= 1200) {
      const turns = await page.evaluate(() => titleTurns.slice(-2));
      assert.equal(turns.length,2,'Morph the title in and out of the compact bar');
      assert(turns[0].start > turns[0].end && turns[0].dy > 0,'Heading moves up and shrinks');
      assert(turns[1].start < turns[1].end && turns[1].dy < 0,'Returning to the heading expands it');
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
  // Freeze a real wrapped heading before the handoff. Every line must be
  // aligned with the matching words in the compact bar, even on a small phone.
  const dock = await browser.newPage({reducedMotion:'no-preference'});
  dock.setDefaultTimeout(7000);
  dock.on('pageerror',err=>errors.push(err.message));
  for (const width of [320,390,820,1440]) {
    await dock.setViewportSize({width,height:844});
    await dock.goto(new URL('breathing.html?width='+width,docs).href);
    await dock.waitForSelector('html:not([data-preparing])');
    await dock.evaluate(async () => {
      await WikiLanguage.ready;
      await document.fonts.ready;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames,options) {
        const a=animate.call(this,frames,options);
        if (options?.id?.startsWith('lesson-title-')) {
          a.pause();
          a.currentTime=options.duration-1;
        }
        return a;
      };
      // A font finishing in the same frame must not consume the first scroll.
      document.fonts.dispatchEvent(new Event('loadingdone'));
      scrollTo({top:270,behavior:'instant'});
    });
    await dock.waitForSelector('.lesson-title-flight',{state:'attached'});
    const geometry=await dock.evaluate(()=>{
      const text=document.querySelector('.lesson-dock-text');
      const box=text.getBoundingClientRect(), parent=text.parentElement.getBoundingClientRect();
      const lines=[...document.querySelectorAll('.lesson-title-flight')];
      const range=document.createRange();
      let cursor=0;
      const aligned=lines.every(line=>{
        const start=text.textContent.indexOf(line.textContent,cursor);
        if(start<0) return false;
        cursor=start+line.textContent.length;
        range.setStart(text.firstChild,start);
        range.setEnd(text.firstChild,cursor);
        const goal=range.getBoundingClientRect();
        range.selectNodeContents(line);
        const actual=range.getBoundingClientRect();
        return ['top','left','right','bottom'].every(edge=>Math.abs(goal[edge]-actual[edge])<1);
      });
      return {aligned,wrapped:lines.length>1,single:box.height<=24,
        full:lines.map(el=>el.textContent).join(' ')===text.textContent,
        fits:box.left>=parent.left-1 && box.right<=parent.right+1};
    });
    assert.deepEqual(geometry,{aligned:true,wrapped:true,single:true,full:true,fits:true},'Dock at '+width);
    await dock.evaluate(()=>{
      for(const a of document.getAnimations()) if(a.id.startsWith('lesson-title-')) a.finish();
    });
    await dock.waitForSelector('.lesson-title-flight',{state:'detached'});
  }
  await dock.close();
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
