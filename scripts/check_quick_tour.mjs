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
    const bookmark = tour.locator('.tour-bookmark');
    const example = tour.locator('.tour-example');
    const checkInert = async demo => {
      assert(await demo.evaluate(el=>el.inert && el.getAttribute('aria-hidden')==='true'));
      assert.equal(await demo.locator('a,button,input,select,textarea,[role=button],[tabindex]').count(),0);
    };
    const checkBookmark = async () => {
      await checkInert(bookmark);
      const title = (await p.locator(targets[1]).first().textContent()).trim();
      assert(title);
      const saved = bookmark.locator('.tour-saved-name');
      const tab = bookmark.locator('.tour-bookmarks-tab');
      assert.equal((await bookmark.locator('.tour-topic-name').textContent()).trim(),title);
      assert.equal((await saved.textContent()).trim(),title);
      assert.match(await tab.textContent(),/Bookmarks/i);
      for (const part of [bookmark.locator('.tour-ribbon'),tab,saved]) {
        assert(await part.evaluate(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})),
          'Keep the saved bookmark visible with reduced motion at '+width);
      }
      const a = await tab.boundingBox(), b = await saved.boundingBox();
      assert(a.y+a.height<=b.y || b.y+b.height<=a.y || a.x+a.width<=b.x || b.x+b.width<=a.x,
        'Keep the Bookmarks tab clear of the saved topic at '+width);
      assert.equal(await p.locator('.saved-row,.library [data-pin=exact]').count(),0);
    };
    const checkExample = async () => {
      await checkInert(example);
      assert.match(await example.innerText(),/Direct Pressure/i);
      assert(await example.locator('.tour-excerpt').isVisible());
      assert.match(await example.locator('.tour-excerpt').textContent(),/\S+\s+\S+/);
      assert(await example.locator('.tour-excerpt span').first().evaluate(el=>{
        const style = getComputedStyle(el);
        return !matchMedia('(prefers-reduced-motion: reduce)').matches ||
          (style.backgroundColor!=='rgba(0, 0, 0, 0)' && style.color!==style.backgroundColor);
      }),'Show the selected words without animation in reduced motion');
      const save = example.locator('.tour-menu .tour-save');
      const copy = example.locator('.tour-menu .tour-copy');
      assert(await save.isVisible());
      assert.equal(await save.textContent(),'Save highlight');
      assert.equal(await copy.isVisible(),!phone);
      if (!phone) assert.equal(await copy.textContent(),'Copy');
      assert(await example.evaluate(el=>{
        const note = el.closest('.tour-note').getBoundingClientRect();
        return [el,...el.querySelectorAll('.tour-excerpt,.tour-menu,.tour-save,.tour-copy')].every(node=>{
          const r = node.getBoundingClientRect();
          return !r.width || (r.left>=note.left && r.right<=note.right && r.top>=note.top && r.bottom<=note.bottom);
        });
      }),'Keep the example and its menu inside the tip at '+width);
      assert(await p.evaluate(()=>getSelection().isCollapsed && !CSS.highlights?.has('wiki-snippet')));
      assert.equal(await p.locator('.saved-row[data-snippet],.snippet-menu:visible').count(),0);
    };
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
      assert.equal(await bookmark.isVisible(),i===1);
      if (i===1) {
        assert.match(await tour.locator('#quick-tip').textContent(),phone ? /^Hold/ : /^Triple click/);
        await checkBookmark();
      }
      assert.equal(await example.isVisible(),i===2);
      if (i===2) await checkExample();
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
    assert.equal(await p.locator('.saved-row').count(),0);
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
    if (width===390 || width===1440) {
      await p.emulateMedia({reducedMotion:'no-preference'});
      await start.click();
      await p.clock.fastForward(2600);
      await p.keyboard.press('Enter');
      await p.keyboard.press('Escape');
      await p.clock.fastForward(400);
      assert.equal(await p.locator('body.nav-open').count(),Number(phone));
      assert(await next.evaluate(el=>el===document.activeElement));
      assert.equal(await counter.textContent(),'2 / 5');
      // Sample the animation timeline directly so a busy browser cannot miss a click.
      const motion = await bookmark.evaluate(el=>{
        const animations = el.getAnimations({subtree:true});
        const style = (sel,pseudo)=>getComputedStyle(el.querySelector(sel),pseudo);
        const seek = ms=>animations.forEach(a=>{a.pause();a.currentTime=ms;});
        const counts = [490,720,950].map(ms=>{
          seek(ms);
          return style('.tour-gesture','::after').content;
        });
        seek(720);
        const holding = +style('.tour-gesture','::before').opacity>.9;
        const before = +style('.tour-ribbon').opacity===0;
        seek(1150);
        const pinned = +style('.tour-ribbon').opacity===1 && +style('.tour-saved-row').opacity===0;
        seek(2150);
        const shown = +style('.tour-topic-row').opacity===0 && +style('.tour-saved-row').opacity===1 &&
          style('.tour-bookmarks-tab').color===style('.tour-ribbon').color;
        return {counts,holding,before,pinned,shown};
      });
      if (phone) assert(motion.holding,'Hold the topic on touch screens');
      else assert.deepEqual(motion.counts,['"1"','"2"','"3"']);
      assert(motion.before && motion.pinned && motion.shown,'Light the ribbon before revealing the saved row');
      assert.equal(await p.locator('.saved-row,.library [data-pin=exact]').count(),0);
      await p.clock.fastForward(2600);
      await p.keyboard.press('Enter');
      assert.equal(await counter.textContent(),'3 / 5');
      await p.clock.fastForward(2300);
      await checkExample();
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Quick tour verified on desktop and touch screens, including reading time and focus restoration.');
} finally {
  await browser.close();
}
