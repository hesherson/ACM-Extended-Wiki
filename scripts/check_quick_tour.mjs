import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const targets = ['.question-box .tb-wrap','.library .nav-topic > summary','.open-bookmarks','#statsToggle','#nightBtn'];
try {
  for (const [width,height] of [[1440,900],[820,520],[390,844],[320,568],[568,320]]) {
    const phone = width<820;
    const p = await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,
      offline:true,reducedMotion:'reduce'});
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.clock.install();
    await p.goto(new URL('../docs/index.html#home',import.meta.url).href);
    await p.waitForSelector('html:not([data-preparing],[data-resuming])');
    await p.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready;});
    const start = p.locator('.quick-tour-start');
    const tour = p.locator('dialog.quick-tour');
    const next = tour.locator('.tour-next');
    const counter = tour.locator('.tour-head span');
    const press = b => b.evaluate(el=>el.click());
    assert.equal(await tour.isVisible(),false);
    if (!phone) await p.locator('.open-bookmarks').click();
    await start.click();
    for (let i=0;i<targets.length;i++) {
      const label = (i+1)+' / '+targets.length;
      assert.equal(await counter.textContent(),label);
      assert.equal(await next.getAttribute('aria-disabled'),'true');
      // Pointer, keyboard and native dialog dismissal share one reading interval.
      await press(next);
      await p.keyboard.press('Escape');
      await p.keyboard.press('Enter');
      assert.equal(await counter.textContent(),label);
      assert(await tour.isVisible());
      if (i===1) assert.match(await tour.locator('p').textContent(),phone ? /^Hold/ : /^Triple click/);
      const geometry = await tour.evaluate((el,selector)=>{
        const spot = el.querySelector('.tour-spot').getBoundingClientRect();
        const note = el.querySelector('.tour-note').getBoundingClientRect();
        const rect = document.querySelector(selector).getBoundingClientRect();
        const inside = b=>b.top>=0 && b.left>=0 && b.right<=innerWidth+.5 && b.bottom<=innerHeight+.5;
        return {
          visible:inside(note) && inside(spot) && inside(rect),
          separate:note.top>=spot.bottom || note.bottom<=spot.top || note.left>=spot.right || note.right<=spot.left,
          points:Math.abs(spot.left+spot.width/2-rect.left-rect.width/2)<4 &&
            Math.abs(spot.top+spot.height/2-rect.top-rect.height/2)<4 && el.querySelector('path').getTotalLength()>10
        };
      },targets[i]);
      assert.deepEqual(geometry,{visible:true,separate:true,points:true},width+'px '+label);
      await p.clock.fastForward(1500);
      assert.equal(await next.getAttribute('aria-disabled'),'true');
      await p.clock.fastForward(1100);
      assert.equal(await next.getAttribute('aria-disabled'),'false');
      await press(next);
    }
    assert.equal(await tour.isVisible(),false);
    assert.equal(await p.locator('.open-bookmarks').getAttribute('aria-pressed'),String(!phone));
    assert.equal(await p.locator('body.nav-open,html.tour-open').count(),0);
    await start.click();
    await press(tour.locator('.tour-exit'));
    assert(await tour.isVisible());
    const visibility = hidden => p.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },hidden);
    await visibility(true);
    await p.clock.fastForward(5000);
    await visibility(false);
    assert.equal(await next.getAttribute('aria-disabled'),'true');
    await p.clock.fastForward(2600);
    await p.keyboard.press('Escape');
    assert.equal(await tour.isVisible(),false);
    assert(await start.evaluate(el=>el===document.activeElement));
    if (width===390) {
      await p.emulateMedia({reducedMotion:'no-preference'});
      await start.click();
      await p.clock.fastForward(2600);
      await p.keyboard.press('Enter');
      await p.keyboard.press('Escape');
      await p.clock.fastForward(400);
      assert.equal(await p.locator('body.nav-open').count(),1);
      assert(await next.evaluate(el=>el===document.activeElement));
      assert.equal(await counter.textContent(),'2 / 5');
      await p.clock.fastForward(2600);
      await p.keyboard.press('Enter');
      assert.equal(await counter.textContent(),'3 / 5');
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Quick tour verified on desktop and touch screens, including reading time and focus restoration.');
} finally {
  await browser.close();
}
