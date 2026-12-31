import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const guide = new URL('../docs/airway.html#quick-assessment',import.meta.url).href;
try {
  for (const [width,motion] of [[390,'no-preference'],[390,'reduce'],[1024,'reduce']]) {
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:motion});
    page.setDefaultTimeout(6000);
    page.on('pageerror',error => errors.push(error.message));
    await page.goto(guide);
    await page.waitForSelector('html.lesson-pulls:not([data-preparing])');
    const session = await page.context().newCDPSession(page);
    const cue = page.locator('.lesson-pull');
    const left = (await page.locator('main').boundingBox()).x;
    const touch = (type,y,x=left+23) => session.send('Input.dispatchTouchEvent',{
      type:'touch'+type,touchPoints:y == null ? [] : [{x,y,id:1}]
    });
    const current = async (id,href) => {
      if (href) await waitForGuide(page,href);
      else await page.waitForURL(url => url.hash === '#'+id);
      await page.waitForFunction(id => {
        const active = document.querySelectorAll('main .lesson-step:not([hidden])');
        return !document.querySelector('.swipe-neighbor') && active.length === 1 &&
          active[0].contains(document.getElementById(id)) && active[0].checkVisibility();
      },id);
      assert.equal(await page.locator('main .lesson-step:visible').count(),1);
      assert(Math.abs((await page.locator('main#mainContent').boundingBox()).x-left) <= 1,'Reset the article position');
      assert.equal(await page.locator('.lesson-pull[data-active]').count(),0);
    };
    async function edge(direction) {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.evaluate(direction => scrollTo({top:direction > 0 ? 99999 : 0,behavior:'instant'}),direction);
      await page.waitForTimeout(250);
    }
    async function pull(direction,distance) {
      const x = left+23;
      // Keep vertical pulls in the gutter away from heading bookmarks.
      const y = direction === 1 ? 620 : await page.evaluate(x => {
        for (let y=290; y<520; y+=24) {
          const clear = [-18,0,18].every(d=>!document.elementFromPoint(x,y+d)?.closest('button,a,summary,figure,input,select'));
          if (clear) return y;
        }
        throw Error('No free contact area for the upward edge test');
      },x);
      await touch('Start',y,x);
      for (let i=1;i<=6;i++) await touch('Move',y-direction*distance*i/6,x);
    }
    async function swipe(direction,distance,gutter=false) {
      const inset = gutter ? 22 : 80;
      const x = direction > 0 ? width - inset : left + inset;
      const y = await page.evaluate(x => {
        // Chromium may target a nearby control instead of the exact point.
        // Keep the contact clear of controls even when fonts wrap differently.
        const blocked = 'figure,button,a,img,video,iframe,input,select,textarea,summary,canvas,.item-actions,' +
          '.scroll,[role=button],[role=link],[role=slider],.gl,.lesson-tail,.slideshow,.photo-trigger';
        for (let y=260;y<700;y+=20) {
          const el = document.elementFromPoint(x,y);
          if (el?.closest('main') && [-18,0,18].every(dx =>
              [-18,0,18].every(dy => !document.elementFromPoint(x+dx,y+dy)?.closest(blocked)))) return y;
        }
      },x);
      assert(y,'Expected a free area of text to swipe');
      await touch('Start',y,x);
      for (let i=1;i<=6;i++) await touch('Move',y,x-direction*distance*i/6);
      return {x,y};
    }
    const reading = () => page.evaluate(() => ({url:location.href,y:scrollY,history:history.length}));
    async function drag(direction,distance,title) {
      const before = await reading();
      await swipe(direction,distance);
      if (motion === 'no-preference') {
        const preview = page.locator('.swipe-neighbor');
        await preview.locator('.sec-head :is(h2,h3)').filter({hasText:title}).waitFor();
        const state = await preview.evaluate(el => {
          const main = document.getElementById('mainContent').getBoundingClientRect();
          const neighbor = el.getBoundingClientRect();
          const body = el.querySelector('.info-body');
          return {x:main.left,neighborX:neighbor.left,visible:neighbor.left < innerWidth && neighbor.right > 0,
            inert:el.inert && el.getAttribute('aria-hidden') === 'true',ids:el.querySelectorAll('[id]').length,
            content:body?.checkVisibility() && body.textContent.trim().length > 30};
        });
        assert(Math.abs(state.x-left+direction*distance) < 2,'Article follows the finger');
        assert(state.visible && state.content,'Show the next topic, including its content');
        assert(state.inert && !state.ids,'Keep the preview out of navigation and fragment lookups');
        assert(Math.abs(state.neighborX-state.x-direction*width) < 2,'Move both topics together');
      }
      assert.deepEqual(await reading(),before,'Wait for release before changing the reading position');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    // Sample the release in the browser so even a fast animation is observable.
    async function releaseAndTrack() {
      const frames = await page.evaluateHandle(() => {
        const samples = [];
        const article = document.getElementById('mainContent');
        function observe() {
          if (!document.querySelector('.swipe-neighbor')) return;
          samples.push(article.getBoundingClientRect().left);
          requestAnimationFrame(observe);
        }
        observe();
        return samples;
      });
      await touch('End');
      await page.waitForSelector('.swipe-neighbor',{state:'detached'});
      const positions = await frames.jsonValue();
      await frames.dispose();
      return positions;
    }
    const middle = async () => {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.evaluate(() => scrollTo({top:(document.scrollingElement.scrollHeight-innerHeight)/2,behavior:'instant'}));
      await page.waitForTimeout(220);
      assert(await page.evaluate(() => scrollY > 1 && scrollY+innerHeight < document.scrollingElement.scrollHeight-1));
    };
    const first = 'quick-assessment', next = 'suction-controls-and-sweep';
    const name = id => page.locator('#'+id).textContent();
    await current(first);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY),'none');

    // A native swipe that reaches the bottom is never a request to turn.
    await page.evaluate(() => scrollTo({top:document.scrollingElement.scrollHeight-innerHeight-75,behavior:'instant'}));
    await page.waitForTimeout(250);
    await pull(1,220);
    await touch('End');
    await page.waitForFunction(() => scrollY+innerHeight >= document.scrollingElement.scrollHeight-1);
    await current(first);
    await edge(1);
    const link = page.locator('.lesson-next:visible');
    const title = link.locator('strong');
    if (width === 390) {
      const glow = await link.evaluate(el => {
        const css = getComputedStyle(el,'::before');
        const arrow = el.querySelector('svg').getBoundingClientRect();
        const center = el.getBoundingClientRect().bottom - parseFloat(css.bottom) - parseFloat(css.height)/2;
        return {width:parseFloat(css.width),height:parseFloat(css.height),
          gradient:css.backgroundImage,pointerEvents:css.pointerEvents,offset:center-arrow.top-arrow.height/2};
      });
      assert.match(glow.gradient,/radial-gradient/);
      assert(glow.width >= 44 && glow.width <= 72 && glow.height === glow.width,'Use a fingertip sized cue');
      assert(Math.abs(glow.offset) < 1,'Center the glow on the arrow');
      assert.equal(glow.pointerEvents,'none','Taps reach the Next link');
    }
    const position = () => title.evaluate(el => ({
      top:el.getBoundingClientRect().top,article:el.closest('.lesson-step').getBoundingClientRect().top,
      visible:el.checkVisibility({opacityProperty:true})
    }));
    const rest = await position();
    const atRest = () => page.waitForFunction(top => Math.abs(document.querySelector(
      '.lesson-step:not([hidden]) .lesson-next strong').getBoundingClientRect().top-top) < 1,rest.top);
    await pull(1,64);
    assert.equal(await cue.getAttribute('data-direction'),'next');
    assert.equal(await title.textContent(),await name(next));
    const held = await position();
    assert(held.visible,'Keep the original title above its arrow during the pull');
    if (motion === 'no-preference') {
      const lift = rest.top-held.top;
      assert(lift > 8 && lift <= 65,'Slide the title up with the finger');
      assert(Math.abs(rest.article-held.article-lift) < 2,'Keep the heading attached to the article');
    } else assert.equal(held.top,rest.top,'Respect reduced motion during a pull');
    assert.equal(await cue.getAttribute('data-ready'),null);
    const progress = await cue.evaluate(el => parseFloat(el.style.getPropertyValue('--pull')));
    assert(progress > 0 && progress < 1);
    if (motion === 'reduce') assert.equal(await cue.evaluate(el => getComputedStyle(el).transform),'none');
    // Record the return inside the page so a short animation is observable.
    const retreatY = await title.evaluateHandle(el => {
      const trace = {positions:[]};
      function sample() {
        trace.positions.push(el.getBoundingClientRect().top);
        trace.id = requestAnimationFrame(sample);
      }
      sample();
      return trace;
    });
    await touch('End');
    await current(first);
    await atRest();
    const returned = await retreatY.evaluate(trace => {
      cancelAnimationFrame(trace.id);
      return trace.positions;
    });
    await retreatY.dispose();
    if (motion === 'no-preference') {
      assert(returned.some(y => y > held.top+1 && y < rest.top-1),'A short pull should glide back');
    }

    // Pulling back or losing the touch cancels a fully armed action.
    await pull(1,158);
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    if (motion === 'no-preference') assert((await position()).top < held.top-2,'Follow a longer pull');
    await touch('Move',590);
    await touch('End');
    await current(first);
    await pull(1,158);
    await touch('Cancel');
    await current(first);
    await atRest();

    // The next title and its SVG are part of the vertical reading area.
    // A tap still follows the link, but a short or sideways drag never does.
    const box = await link.locator('strong').boundingBox();
    const x = box.x+box.width/2, y = box.y+box.height/2;
    const initial = await reading();
    await touch('Start',y,x);
    await touch('Move',y,x-112);
    assert.equal(await cue.getAttribute('data-active'),null);
    assert.equal(await page.locator('.swipe-neighbor').count(),0);
    await touch('End');
    await edge(1);
    await touch('Start',y,x);
    for (let i=1;i<=4;i++) await touch('Move',y-i*16,x);
    assert.equal(await cue.getAttribute('data-active'),'');
    assert.equal(await cue.getAttribute('data-ready'),null);
    const geometry = () => cue.evaluate(el => {
      const css = getComputedStyle(el), line = getComputedStyle(el,'::after');
      const edge = el.dataset.direction === 'next' ? 'bottom' : 'top';
      return {height:el.offsetHeight,padding:css.getPropertyValue('padding-'+edge),inset:line[edge],
        progress:el.style.getPropertyValue('--pull')};
    });
    const down = await geometry();
    assert(down.height > 44 && parseFloat(down.inset) < parseFloat(down.padding),'Keep the cue and line separate');
    await touch('End');
    await current(first);
    assert.deepEqual(await reading(),initial,'A partial pull on the title must not activate the link');
    await page.waitForTimeout(300);
    assert.equal(await link.evaluate(el => getComputedStyle(el).opacity),'1');

    const arrow = await link.locator('svg').boundingBox();
    await touch('Start',arrow.y+arrow.height/2,x);
    for (let i=1;i<=6;i++) await touch('Move',arrow.y+arrow.height/2-i*27,x);
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    assert.equal(new URL(page.url()).hash,'#'+first,'Wait for release');
    const history = await page.evaluate(()=>window.history.length);
    // On release the new heading must start where the finger left the
    // footer title, not jump down by the height of another section gap.
    await title.evaluate((el,id)=>{
      const before = el.getBoundingClientRect().top;
      document.addEventListener('touchend',()=>{
        const after = document.getElementById(id).getBoundingClientRect().top;
        window.titleOffset = after - before;
      },{once:true});
    },next);
    await touch('End');
    if (motion === 'no-preference') {
      assert(Math.abs(await page.evaluate(()=>window.titleOffset)) < 4,'Keep the title continuous on release');
      assert.equal(await page.locator('.lesson-step[data-departing] .lesson-next').evaluate(el=>getComputedStyle(el).opacity),
        '0','Do not flash the old title during the turn');
    }
    await current(next);
    assert.equal(await page.evaluate(()=>window.history.length),history+1,'A pull activates only one topic');
    await edge(-1);
    await pull(-1,64);
    assert.deepEqual(await geometry(),down,'The same distance should give the same cue at both edges');
    await touch('End');
    await current(next);
    await pull(-1,165);
    assert.equal(await cue.getAttribute('data-direction'),'previous');
    assert.equal(await cue.innerText(),await name(first));
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    await touch('End');
    await current(first);

    // Horizontal navigation works in the middle of both articles. The
    // system edge gutter and short swipes must not change topic.
    await middle();
    const saved = await reading();
    await swipe(1,164,true);
    assert.equal(await cue.getAttribute('data-active'),null);
    assert.equal(await page.locator('.swipe-neighbor').count(),0);
    await touch('End');
    // Chromium owns the edge gesture. Its final touchend can arrive before
    // compositor scrolling has stopped, swallowing the next short swipe.
    // Wait for a quiet interval, then verify the article never moved.
    await page.waitForFunction(async () => {
      const since = performance.now(), y = scrollY;
      do {
        await new Promise(requestAnimationFrame);
        if (scrollY !== y || document.querySelector('main.reading-scroll')) return false;
      } while (performance.now() - since < 200);
      return true;
    });
    await current(first);
    assert.deepEqual(await reading(),saved,'A browser edge swipe must leave the reading position intact');
    await drag(1,48,await name(next));
    const retreat = await releaseAndTrack();
    if (motion === 'no-preference') {
      assert(retreat.some(x => x > left-46 && x < left-2),'A short swipe should glide back');
    }
    await current(first);
    assert.deepEqual(await reading(),saved,'Snap back without scrolling or adding history');
    await drag(1,165,await name(next));
    await touch('Cancel');
    await current(first);
    assert.deepEqual(await reading(),saved,'A cancelled touch must restore the original topic');
    // Pass the threshold and then change your mind without lifting a finger.
    const origin = await swipe(1,165);
    await touch('Move',origin.y,origin.x-32);
    if (motion === 'no-preference') {
      const back = await page.locator('main').boundingBox();
      assert(Math.abs(back.x-left+32) < 2,'Follow the finger on the return path');
    }
    await touch('End');
    await current(first);
    assert.deepEqual(await reading(),saved,'Decide using the release position');
    for (const direction of [1,-1]) {
      if (direction < 0) await middle();
      const target = direction > 0 ? next : first;
      await drag(direction,165,await name(target));
      const turn = await releaseAndTrack();
      if (motion === 'no-preference') {
        assert(turn.some(x => (left-x)*direction > 170 && (left-x)*direction < width-2),'Finish sliding after release');
      }
      await current(target);
    }

    // The neighboring topic can belong to another guide in the offline copy.
    await page.goto(new URL('#surgical-airway',guide).href);
    await current('surgical-airway');
    await edge(-1);
    await drag(1,165,'Breathing assessment');
    await touch('End');
    await current('breathing-assessment','breathing.html');
    await edge(-1);
    await drag(-1,165,'Surgical airway');
    await touch('End');
    await current('surgical-airway','airway.html#surgical-airway');
    await edge(1);
    await link.tap();
    await current('breathing-assessment','breathing.html');

    // The compact header follows nested headings during ordinary scrolling too.
    await page.goto(new URL('fluids.html#topic-blood-products',guide).href);
    await page.waitForSelector('html.lesson-pulls:not([data-preparing])');
    await edge(-1);
    for (const [id,y] of [['plasma',1e6],['topic-blood-products',0]]) {
      const animated = await page.evaluate(async ({id,y}) => {
        const label = document.getElementById('sbCur');
        const expected = document.getElementById(id).textContent.trim();
        scrollTo({top:y,behavior:'instant'});
        for (let frame=0;frame<60;frame++) {
          await new Promise(requestAnimationFrame);
          if (label.textContent.trim() === expected)
            return document.getAnimations().some(animation => animation.id === 'topic-title');
        }
        throw new Error('The compact title did not reach '+expected);
      },{id,y});
      assert.equal(animated,motion === 'no-preference','Slide the compact title unless motion is reduced');
    }
    await page.close();
    console.log('Native scroll, pull, swipe, cancellation, edge gutters and controls passed at '+width+'px with '+motion+'.');
  }
  const laptop = await browser.newPage({viewport:{width:1440,height:860},hasTouch:true,reducedMotion:'reduce'});
  laptop.on('pageerror',error => errors.push(error.message));
  laptop.setDefaultTimeout(5000);
  await laptop.goto(guide);
  await laptop.locator('html:not([data-preparing]) .lesson-controls').waitFor();
  // Wheel events over the article, away from game controls and sidebar links.
  const area = await laptop.locator('main').boundingBox();
  await laptop.mouse.move(area.x + 20,320);
  const wheel = async dx => laptop.mouse.wheel(dx,0);
  const first = 'quick-assessment', second = 'suction-controls-and-sweep';
  await laptop.mouse.wheel(0,80);
  await laptop.waitForTimeout(180);
  assert.equal(new URL(laptop.url()).hash,'#'+first);
  await wheel(70);
  await laptop.waitForTimeout(240);
  assert.equal(new URL(laptop.url()).hash,'#'+first,'Ignore a single horizontal nudge');
  for (let n=0;n<9;n++) await wheel(76);
  await laptop.waitForURL(url => url.hash==='#'+second);
  assert.equal(new URL(laptop.url()).hash,'#'+second,'A single burst should turn only one topic');
  await laptop.waitForTimeout(330);
  for (let n=0;n<4;n++) await wheel(-76);
  await laptop.waitForURL(url=>url.hash==='#'+first);
  // Once the article follows a normal trackpad sweep, the pointer near
  // the margin can end up over the empty part of the reading column.
  await laptop.emulateMedia({reducedMotion:'no-preference'});
  await laptop.waitForTimeout(330);
  for (const direction of [1,-1]) {
    for (let n=0;n<5;n++) await wheel(direction*50);
    await laptop.waitForURL(url => url.hash === '#'+(direction > 0 ? second : first));
    await laptop.waitForTimeout(330);
  }
  // Both edges work on a large touchscreen and with a mouse or trackpad.
  // Entering an edge on an ordinary scroll must never count as a turn.
  const cue = laptop.locator('.lesson-pull');
  const edge = async direction => {
    // Wait for a fragment jump and any restored position before scrolling.
    await laptop.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await laptop.evaluate(direction => scrollTo({top:direction > 0 ? 1e6 : 0,behavior:'instant'}),direction);
    await laptop.waitForTimeout(340);
    assert(await laptop.evaluate(direction => direction > 0 ?
      scrollY + innerHeight >= document.scrollingElement.scrollHeight - 1 : scrollY <= 1,direction));
  };
  const atBottom = () => scrollY + innerHeight >= document.scrollingElement.scrollHeight - 1;
  const vertical = async (dy,count=1) => {
    for (let n=0;n<count;n++) await laptop.mouse.wheel(0,dy);
  };
  const current = async (id,href) => {
    if (href) await waitForGuide(laptop,href);
    await laptop.waitForFunction(id => {
      const steps = document.querySelectorAll('main .lesson-step:not([hidden])');
      return steps.length === 1 && steps[0].contains(document.getElementById(id));
    },id);
    assert.equal(await cue.getAttribute('data-active'),null);
  };
  await edge(-1);
  await vertical(125,9);
  await laptop.waitForFunction(atBottom);
  // Keep the coast running after the page itself has already come to rest.
  for (let i=0;i<5;i++) {
    await laptop.waitForTimeout(65);
    await vertical(75);
  }
  await current(first);
  assert(await laptop.evaluate(atBottom));
  await edge(1);
  // Even a fresh burst over ordinary text at a resting edge stays put.
  await vertical(115,6);
  await current(first);
  assert(await laptop.evaluate(atBottom));
  await edge(1);
  const hoverEnd = async () => {
    const box = await laptop.locator('main .lesson-tail:visible').boundingBox();
    await laptop.mouse.move(box.x+6,box.y+box.height-8);
  };
  const hoverBack = () => laptop.locator('.lesson-controls .topic-prev').hover();
  await hoverEnd();
  const wheelFrames = await laptop.evaluateHandle(() => {
    const link = document.querySelector('.lesson-step:not([hidden]) .lesson-next');
    const frames = [];
    function sample() {
      frames.push(link.getBoundingClientRect().top);
      if (frames.length === 1 || document.querySelector('.lesson-pull[data-active]')) requestAnimationFrame(sample);
    }
    document.addEventListener('wheel',sample,{once:true,capture:true,passive:true});
    return frames;
  });
  await vertical(30);
  assert.equal(await cue.getAttribute('data-direction'),'next');
  assert.equal(await cue.getAttribute('data-ready'),null);
  await laptop.waitForTimeout(420);
  await current(first);
  const frames = await wheelFrames.jsonValue();
  await wheelFrames.dispose();
  assert(new Set(frames).size >= 3 && frames[0]-Math.min(...frames) > 10,
    'A single wheel notch slides the title through intermediate positions');

  // A deliberate second burst can start over the existing Next title.
  const nextLink = await laptop.locator('.lesson-next:visible').boundingBox();
  await laptop.mouse.move(nextLink.x+nextLink.width/2,nextLink.y+nextLink.height/2);
  await vertical(100,10);
  await current(second);
  await laptop.mouse.move(area.x+20,320);
  await edge(-1);
  await vertical(-110,6);
  await current(second);
  await edge(-1);
  await hoverBack();
  await vertical(-30);
  assert.equal(await cue.getAttribute('data-direction'),'previous');
  assert.equal(await cue.getAttribute('data-active'),'');
  await vertical(-85,6);
  await current(first);
  // The heading can be visible before the browser settles the restored scroll position.
  await laptop.waitForFunction(atBottom);
  await edge(1);
  const screen = await laptop.context().newCDPSession(laptop);
  for (const direction of [1,-1]) {
    if (direction < 0) await edge(-1);
    const touch = (type,y) => screen.send('Input.dispatchTouchEvent',{
      type:'touch'+type,touchPoints:y == null ? [] : [{x:area.x+20,y,id:1}]
    });
    await touch('Start',450);
    for (let n=1;n<=6;n++) await touch('Move',450-direction*n*26);
    assert.equal(await cue.getAttribute('data-ready'),'');
    await touch('End');
    await current(direction > 0 ? second : first);
  }
  // A guide replacement must suppress the same wheel stream too.
  await laptop.goto(new URL('#surgical-airway',guide).href);
  await current('surgical-airway');
  await edge(1);
  await hoverEnd();
  await vertical(110,12);
  await current('breathing-assessment','breathing.html');
  assert.equal(await laptop.evaluate(()=>scrollY),0,'Momentum must not scroll the new guide');
  await edge(-1);
  await hoverBack();
  await vertical(-110,12);
  await current('surgical-airway','airway.html#surgical-airway');
  await laptop.waitForFunction(atBottom);
  // Check wheels that report lines, and leave modified or interactive
  // events available to zoom and other native controls.
  await laptop.emulateMedia({reducedMotion:'reduce'});
  await edge(1);
  const lines = (selector,modified=false) => laptop.locator(selector).evaluate((el,ctrlKey) =>
    Array.from({length:3},()=>el.dispatchEvent(new WheelEvent('wheel',{
      deltaY:1,deltaMode:WheelEvent.DOM_DELTA_LINE,bubbles:true,cancelable:true,ctrlKey
    }))),modified);
  assert.deepEqual(await lines('main',true),[true,true,true]);
  await edge(1);
  assert.deepEqual(await lines('.lesson-step:visible .sec-head .reader-save'),[true,true,true]);
  await current('surgical-airway');
  await edge(1);
  assert.deepEqual(await lines('main'),[true,true,true]);
  await current('surgical-airway');
  await edge(1);
  await hoverEnd();
  assert.deepEqual(await lines('main .lesson-tail:visible'),[false,false,false]);
  await current('breathing-assessment','breathing.html');
  // A short topic can show its entire arrow while only empty margin
  // extends beyond the viewport. Don't make readers scroll through it.
  await laptop.goto(new URL('menu.html#choose-colors-and-alignment',guide).href);
  await current('choose-colors-and-alignment');
  await laptop.waitForTimeout(360);
  const short = await laptop.locator('.lesson-next:visible').boundingBox();
  assert(short.y + short.height <= 860 && !(await laptop.evaluate(atBottom)));
  await laptop.mouse.move(short.x+short.width/2,short.y+short.height/2);
  await vertical(100,2);
  await current('gloves');
  await laptop.close();
  console.log('Desktop swipes, touch, vertical wheel turns, momentum and guide boundaries passed.');
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
