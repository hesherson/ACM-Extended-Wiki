import assert from 'node:assert/strict';
import {chromium} from 'playwright';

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
    const current = async id => {
      await page.waitForURL(url => url.hash === '#'+id);
      await page.waitForFunction(id => {
        const active = document.querySelectorAll('main .lesson-step:not([hidden])');
        return active.length === 1 && active[0].contains(document.getElementById(id));
      },id);
      assert.equal(await page.locator('.lesson-pull[data-active]').count(),0);
    };
    async function edge(direction) {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.evaluate(direction => scrollTo({top:direction > 0 ? 99999 : 0,behavior:'instant'}),direction);
      await page.waitForTimeout(250);
    }
    async function pull(direction,distance) {
      const y = direction === 1 ? 620 : 290;
      await touch('Start',y);
      for (let i=1;i<=6;i++) await touch('Move',y-direction*distance*i/6);
    }
    async function swipe(direction,distance,gutter=false) {
      const inset = gutter ? 22 : 80;
      const x = direction > 0 ? width - inset : left + inset;
      const y = await page.evaluate(x => {
        for (let y=260;y<700;y+=20) {
          const el = document.elementFromPoint(x,y);
          if (el?.closest('main') && [-14,0,14].every(dx =>
              [-14,0,14].every(dy => !document.elementFromPoint(x+dx,y+dy)?.closest(
                'figure,button,a,img,.item-actions,.scroll,[role=button],[role=link],.gl,.lesson-tail')))) return y;
        }
      },x);
      assert(y,'Expected a free area of text to swipe');
      await touch('Start',y,x);
      for (let i=1;i<=6;i++) await touch('Move',y,x-direction*distance*i/6);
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
    await pull(1,64);
    assert.equal(await cue.getAttribute('data-direction'),'next');
    assert.equal(await cue.innerText(),await name(next));
    assert.equal(await cue.getAttribute('data-ready'),null);
    const progress = await cue.evaluate(el => parseFloat(el.style.getPropertyValue('--pull')));
    assert(progress > 0 && progress < 1);
    if (motion === 'reduce') assert.equal(await cue.evaluate(el => getComputedStyle(el).transform),'none');
    await touch('End');
    await current(first);

    // Pulling back or losing the touch cancels a fully armed action.
    await pull(1,158);
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    await touch('Move',590);
    await touch('End');
    await current(first);
    await pull(1,158);
    await touch('Cancel');
    await current(first);

    // Starting on the Next link must never turn a swipe into an activation.
    const box = await page.locator('.lesson-next:visible').boundingBox();
    const x = box.x+box.width/2, y = box.y+box.height/2;
    await touch('Start',y,x);
    await touch('Move',y-145,x);
    assert.equal(await cue.getAttribute('data-active'),null);
    await touch('End');
    await current(first);

    await edge(1);
    await pull(1,165);
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    assert.equal(new URL(page.url()).hash,'#'+first,'Wait for release');
    await touch('End');
    await current(next);
    await edge(-1);
    await pull(-1,165);
    assert.equal(await cue.getAttribute('data-direction'),'previous');
    assert.equal(await cue.innerText(),await name(first));
    assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
    await touch('End');
    await current(first);

    // Horizontal navigation works in the middle of both articles. The
    // system edge gutter and short swipes must not change topic.
    await middle();
    await swipe(1,164,true);
    assert.equal(await cue.getAttribute('data-active'),null);
    await touch('End');
    await current(first);
    await swipe(1,48);
    assert.equal(await cue.getAttribute('data-axis'),'horizontal');
    assert.equal(await cue.getAttribute('data-ready'),null);
    await touch('End');
    await current(first);
    for (const direction of [1,-1]) {
      if (direction < 0) await middle();
      const target = direction > 0 ? next : first;
      await swipe(direction,165);
      assert.equal(await cue.getAttribute('data-axis'),'horizontal');
      assert.equal(await cue.innerText(),await name(target));
      assert(await cue.evaluate(el => el.hasAttribute('data-ready')));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await touch('End');
      await current(target);
    }
    await page.close();
    console.log('Native scroll, pull, swipe, cancellation, edge gutters and controls passed at '+width+'px with '+motion+'.');
  }
  const laptop = await browser.newPage({viewport:{width:1440,height:860},reducedMotion:'reduce'});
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
  await laptop.close();
  console.log('Desktop horizontal gestures, momentum suppression and vertical scroll passed.');
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
