import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const base = pathToFileURL(resolve(import.meta.dirname,'../docs/index.html'));
const labels = JSON.parse(readFileSync(new URL('../src/locales/zone.json',import.meta.url),'utf8'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const regular = '.library:not(.experiment-list)';
const experiments = '.experiment-list';
const topics = '.topic-bar:not(.experiment-bar)';

// Observe the actual switch animation, including the departing menu, which
// is detached by the time the replacement menu finishes unfolding.
async function switchMode(page, activate, on) {
  const motion = await page.evaluate(on => {
    const running = new Map();
    window.missedSwitch = [];
    function check() {
      const former = document.querySelector('#mainContent');
      const preview = document.querySelector('#previewContent');
      const rail = document.querySelector('#secbar');
      if (former.hidden !== on || preview.hidden === on ||
          (on && (former.getClientRects().length || rail?.getClientRects().length)) ||
          !(on ? preview : former).getClientRects().length) window.missedSwitch.push(performance.now());
    }
    document.querySelector('.zone-link').addEventListener('click',() => {
      check(); // Same event turn, even when there is no animation.
      window.checkZoneFrame = check;
    },{once:true});
    function observe() {
      window.checkZoneFrame?.();
      for (const a of document.getAnimations()) {
        if (a.id.startsWith('zone-')) running.set(a.id,a);
      }
      window.observeSwitch = requestAnimationFrame(observe);
    }
    window.switchMotion = running;
    observe();
    return matchMedia('(min-width:820px) and (prefers-reduced-motion: no-preference)').matches;
  },on);
  await activate();
  assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'false','The drawer must close in the same click');
  assert(!await page.locator(on ? '#previewContent' : '#mainContent').evaluate(el=>el.inert),
    'The new reading surface must be interactive immediately');
  await page.locator(on ? experiments : regular).waitFor();
  await page.locator('button.zone-link[aria-pressed="' + on + '"]').waitFor();
  const seen = await page.evaluate(async () => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame();
    await frame();
    await Promise.all(document.getAnimations().filter(a => a.id.startsWith('zone-')).map(a => a.finished.catch(() => {})));
    await frame();
    cancelAnimationFrame(window.observeSwitch);
    delete window.checkZoneFrame;
    return [...window.switchMotion.values()].map(a => ({
      id:a.id, duration:a.effect.getTiming().duration,
      frames:a.effect.getKeyframes().map(f => f.height || f.clipPath || f.transform)
    }));
  });
  assert.deepEqual(await page.evaluate(() => window.missedSwitch),[],'Every frame needs exactly one reading surface');
  const tape = await page.evaluate(() => {
    const motion = matchMedia('(prefers-reduced-motion: no-preference)').matches;
    function pair(el) {
      return ['::before','::after'].map(side => {
        const css = getComputedStyle(el,side);
        return [css.animationName,css.animationDirection];
      });
    }
    return {motion,bands:pair(document.documentElement),ends:pair(document.querySelector('.zone-link'))};
  });
  const still = [['none','normal'],['none','normal']];
  assert.deepEqual(tape.bands,on && tape.motion ? [['tape-roll','normal'],['tape-roll','reverse']] : still);
  assert.deepEqual(tape.ends,tape.motion ? [['tape-feed','normal'],['tape-feed','reverse']] : still);
  if (!motion) {
    assert.deepEqual(seen, [], 'Closed drawers and reduced motion skip the wipe and menu animations');
    return;
  }
  for (const id of ['zone-wipe','zone-fold','zone-unfold']) {
    const animation = seen.find(a => a.id === id);
    assert(animation && animation.duration > 0, id + ' must animate on ' + (on ? 'entry' : 'exit'));
    assert(new Set(animation.frames).size > 1, id + ' needs a visible change');
    if (id === 'zone-wipe') {
      const [rest,collapsed] = on ? animation.frames : animation.frames.toReversed();
      assert(parseFloat(rest) > 0 && parseFloat(collapsed) === 0, 'Wipe shortcuts up on entry and restore on exit');
    }
  }
}

// Exercise the outer reader with a wheel. The ultrasound iframe handles its
// own wheel events, so move over the tabs when testing the simulator shell.
async function checkPreviewScroll() {
  const p = await browser.newPage({reducedMotion:'reduce'});
  p.setDefaultTimeout(6500);
  p.on('pageerror', e => errors.push(e.message));
  const previews = [
    ['torso-zones','#why-the-side-matters + ul li:last-child'],
    ['efast','.efast-stage iframe.ready'],
    ['efast-controls','#efast-controls + dd li:last-child']
  ];
  for (const [width,height] of [[1920,1080],[1366,768],[1440,900],[390,844],[320,568]]) {
    await p.setViewportSize({width,height});
    for (const [anchor,last] of previews) {
      const label = width+'x'+height+' #'+anchor;
      await p.goto(new URL('#'+anchor,base).href);
      await p.locator(last).waitFor();
      await p.evaluate(async () => { await window.WikiLanguage.ready; await document.fonts.ready; });
      const measure = () => p.locator(last).evaluate(async el => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const main = el.closest('.main');
        const doc = document.scrollingElement;
        return {
          docRange:doc.scrollHeight-doc.clientHeight, y:scrollY,
          range:main.scrollHeight-main.clientHeight, top:main.scrollTop,
          end:el.getBoundingClientRect().bottom
        };
      });
      const before = await measure();
      if (anchor === 'torso-zones') {
        const theme = await p.locator('#experimental-zone').evaluate(zone => {
          const grid = getComputedStyle(zone,'::before');
          const css = selector => getComputedStyle(zone.querySelector(selector));
          return {
            pattern:grid.backgroundSize, mask:grid.maskImage,
            filled:zone.offsetHeight >= zone.parentElement.clientHeight,
            panel:css('.tz-preview').backgroundColor,
            accent:css('.zone-tabs [aria-current=true]').backgroundColor,
            title:parseFloat(css('.zone-mast h2').fontSize)
          };
        });
        // Browsers can serialize the shared size once or once per grid layer.
        assert.match(theme.pattern,/^34px 34px(?:, 34px 34px)?$/);
        assert.match(theme.mask,/radial-gradient/);
        assert(theme.filled,label+' grid must span the preview without adding page height');
        assert.equal(theme.panel,'rgb(32, 33, 31)');
        assert.equal(theme.accent,'rgb(255, 208, 76)');
        if (width >= 1366) assert(theme.title >= 48,label+' restores the large masthead');
      }
      assert.equal(before.docRange,0,label+' adds page height');
      assert.equal(before.y,0,label+' scrolled the document on entry');
      assert.equal(before.top,0,label+' should start at the top');
      const overflows = width < 820 && anchor === 'torso-zones' && before.end > height;
      if (overflows) assert(before.range > 0,label+' needs a scrollable reader');
      else assert.equal(before.range,0,label+' adds empty space below the preview');

      if (anchor === 'efast') await p.locator('.zone-tabs').hover();
      else await p.mouse.move(width*.63,height/2);
      await p.mouse.wheel(0,2*height);
      if (overflows) await p.waitForFunction(() => {
        const main = document.querySelector('#previewContent');
        return main.scrollTop === main.scrollHeight-main.clientHeight;
      });
      const after = await measure();
      assert.equal(after.docRange,0,label+' adds page height after scrolling');
      assert.equal(after.y,0,label+' wheel scrolled the document');
      assert.equal(after.top,before.range,label+' wheel should move only oversized content');
      assert(after.end <= height-5 && after.end > 0,label+' hides the end of the preview');
    }
  }
  await p.close();
  console.log('Experimental previews fit the desktop and scroll only oversized phone content.');
}

try {
  await checkPreviewScroll();
  for (const width of [1440,390]) {
    const mobile = width < 820;
    const p = await browser.newPage({viewport:{width,height:844},hasTouch:mobile,reducedMotion:'no-preference'});
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(6500);
    const visit = async path => {
      await p.goto(new URL(path,base).href);
      await p.evaluate(() => window.WikiLanguage.ready);
      await p.waitForSelector('html:not([data-preparing])');
    };
    const activate = el => mobile ? el.tap() : el.click();
    const drawer = p.locator('#navBtn');
    const openNav = async () => {
      if (mobile && await drawer.getAttribute('aria-expanded') === 'false') {
        await activate(drawer);
        await p.locator('.side').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished.catch(() => {}))));
      }
    };
    const toggle = p.locator('button.zone-link');
    const zone = p.locator('#experimental-zone');
    const library = p.locator(regular);
    const list = p.locator(experiments);
    const home = p.locator('.shortcuts a[href="index.html"]');
    const expectMode = async (on, open = false) => {
      assert.equal(await p.evaluate(() => document.documentElement.classList.contains('experimental')),on);
      assert.equal(await toggle.getAttribute('aria-pressed'),String(on));
      assert.equal(await toggle.innerText(), on ? 'EXIT EXPERIMENTAL ZONE' : 'CLICK FOR EXPERIMENTAL ZONE');
      const ink = await toggle.evaluate(button => {
        const label = button.querySelector(button.ariaPressed === 'true' ? 'b:last-child' : 'b:first-child');
        return [getComputedStyle(label).color,getComputedStyle(button).color];
      });
      assert.equal(ink[0],ink[1],'Global bold text must not override the caution button');
      if (on) assert.equal(ink[0],'rgb(21, 22, 18)','Dark text on the yellow exit switch');
      assert.equal(await p.locator('.zone-tools button').count(),1);
      assert.equal(await p.locator('.zone-close, #exitZone').count(),0,'Use the same switch to exit');
      if (mobile) assert.equal(await drawer.getAttribute('aria-expanded'),String(open));
      if (mobile && !open) return;
      assert.equal(await library.isVisible(),!on);
      assert.equal(await p.locator(topics).isVisible(),!on);
      assert.equal(await p.locator('.shortcuts').isVisible(),!on);
      assert.equal(await list.isVisible(),on);
      assert.equal(await p.locator('.experiment-bar').isVisible(),on);
      if (on) assert.equal(await p.locator('.experiment-bar strong').textContent(),'Ongoing Experiments');
    };
    const preview = async (tab, anchor = tab) => {
      await p.locator('.zone-tabs [aria-current="true"][href="#' + tab + '"]').waitFor();
      assert(await zone.locator('section[aria-labelledby="' + tab + '"]').isVisible());
      assert.equal(await zone.locator('section:visible').count(),1);
      if (tab === 'efast') {
        assert.equal(await p.locator('.start-page:visible,.home-guides:visible,#q:visible').count(),0,
          'The simulator needs its own reading area');
      }
      await p.waitForFunction(({mobile,tab,anchor}) => {
        if (mobile && anchor === 'efast') {
          const tabs = document.querySelector('.zone-tabs').getBoundingClientRect();
          return Math.abs(tabs.top-7) <= 1 && tabs.bottom <= 58;
        }
        const el = anchor === tab ? document.querySelector('.zone-head') : document.getElementById(anchor);
        const rect = el?.getBoundingClientRect();
        return rect && rect.top >= (mobile ? 58 : 7) && rect.top < (anchor === tab ? (mobile ? 113 : 60) : innerHeight - 15);
      },{mobile,tab,anchor});
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    const selectExperiment = async (tab, anchor = tab) => {
      await openNav();
      const origin = new URL(p.url()).pathname;
      const link = list.locator('a[href="#'+anchor+'"]');
      const group = list.locator('.nav-topic').filter({has:p.locator('a[href="#'+tab+'"]')});
      if (!await group.evaluate(el => el.open)) await activate(group.locator('summary'));
      assert(await group.locator('a[href="#'+anchor+'"]').isVisible());
      await activate(link);
      await p.waitForURL(url => url.hash === '#'+anchor && url.pathname === origin);
      await preview(tab,anchor);
      await expectMode(true);
    };

    await visit('index.html');
    await expectMode(false);
    assert(!await zone.isVisible());
    assert.equal(await p.locator('.efast-guide iframe[src]').count(),0);
    const search = p.locator('#q');
    for (const [query,anchor] of [['torso zones','torso-zones'],['eFAST','efast'],['ultrasound','efast']]) {
      await search.fill(query);
      await p.locator('#qr a').first().waitFor();
      assert.equal(await p.locator('#qr a').first().getAttribute('href'),'index.html#'+anchor);
    }
    await search.press('Escape');
    await openNav();
    const homeY = (await home.boundingBox()).y;
    await switchMode(p, () => activate(toggle), true);
    await expectMode(true);
    await preview('torso-zones');
    await openNav();
    await expectMode(true,true);
    assert(Math.abs((await toggle.boundingBox()).y-homeY) <= 2, 'The switch should take the former Home position');
    assert.equal(await list.locator('.nav-topic > summary').count(),2);
    await preview('torso-zones');
    await switchMode(p, () => activate(toggle), false);
    await expectMode(false);
    await openNav();
    await expectMode(false,true);
    assert(Math.abs((await home.boundingBox()).y-homeY) <= 2);
    assert(!await zone.isVisible());
    assert.equal(new URL(p.url()).hash,'');

    // The guide, active skill, independently expanded topics and sidebar
    // scroll position all survive switching modes in place.
    await visit('airway.html#tube-depth');
    await p.evaluate(() => scrollBy({top:83,behavior:'instant'}));
    await openNav();
    const bleeding = library.locator('.nav-topic:has(.guide-row a[href="bleeding.html"])');
    await activate(bleeding.locator('summary'));
    // Wait for the nested button to reach its resting position before
    // Playwright scrolls it into view and activates it.
    await bleeding.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(resolve));
      await Promise.all(el.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})));
    });
    await activate(bleeding.locator('.guide-row button').first());
    const savedState = () => library.evaluate((el,mobile) => ({
      scroll:(mobile ? el.closest('.side') : el).scrollTop,
      groups:[...el.querySelectorAll('details[open] summary')].map(node => node.textContent),
      branches:[...el.querySelectorAll('[aria-expanded=true]')].map(node => node.getAttribute('aria-controls')),
      active:el.querySelector('.skill-links .on')?.hash
    }),mobile);
    await library.evaluate(async (el,mobile) => {
      await Promise.all(el.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})));
      (mobile ? el.closest('.side') : el).scrollTop = 110;
    },mobile);
    const before = await savedState();
    assert(before.groups.length >= 2 && before.scroll > 0 && before.active === '#tube-depth');
    const reader = await p.evaluate(() => [location.href,scrollY]);
    await switchMode(p, () => toggle.press('Enter'), true);
    await expectMode(true);
    assert.equal(new URL(p.url()).hash,'#experimental-zone');
    assert.equal(new URL(p.url()).pathname,new URL(reader[0]).pathname);
    assert.equal(await p.evaluate(()=>scrollY),0);
    await preview('torso-zones');
    assert(await p.evaluate(() => getComputedStyle(document.documentElement,'::before').backgroundImage.includes('repeating-linear-gradient')));
    await openNav();
    await expectMode(true,true);
    for (const group of await list.locator('.nav-topic').all()) {
      if (!await group.evaluate(el => el.open)) await activate(group.locator('summary'));
    }
    assert.equal(await list.locator('.nav-topic[open]').count(),2);
    await switchMode(p, () => activate(toggle), false);
    await expectMode(false);
    await openNav();
    await expectMode(false,true);
    assert.deepEqual(await savedState(),before,'Restore the original topic tree and reading position');
    assert.deepEqual(await p.evaluate(() => [location.href,scrollY]),reader);
    await p.emulateMedia({reducedMotion:'reduce'});
    const returnY = await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(scrollY))));
    await switchMode(p, () => activate(toggle), true);
    await selectExperiment('torso-zones');
    await activate(p.locator('.zone-tabs [href="#efast"]'));
    await preview('efast');
    await p.goBack();
    await preview('torso-zones');
    await selectExperiment('torso-zones','wound-locations');
    await selectExperiment('torso-zones','why-the-side-matters');
    await selectExperiment('efast');
    await selectExperiment('efast','efast-controls');

    await openNav();
    await activate(toggle);
    await p.waitForURL(reader[0]);
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await p.waitForFunction(y => Math.abs(scrollY-y) <= 1, returnY);
    await expectMode(false);
    await openNav();
    assert.deepEqual(await savedState(),before,'Reopening the sidebar after a preview must preserve the guide tree and scroll');
    await switchMode(p, () => activate(toggle), true);
    await p.goBack();
    await expectMode(false);
    assert.deepEqual(await p.evaluate(() => [location.href,scrollY]),reader);
    await p.goForward();
    await preview('torso-zones');
    await p.reload();
    await expectMode(true);
    await openNav();
    await p.keyboard.press('Escape');
    await expectMode(true);
    await openNav();
    const previewColor=()=>p.locator('.tz-preview').evaluate(el=>getComputedStyle(el).backgroundColor);
    const original=await previewColor();
    await activate(p.locator('#nightBtn'));
    assert.notEqual(await previewColor(),original,'Finder should also highlight the experimental reader');
    assert.equal(await previewColor(),'rgb(0, 0, 0)');
    await switchMode(p, () => activate(toggle), false);
    await expectMode(false);
    assert(await p.evaluate(() => document.documentElement.classList.contains('finder')));
    assert.equal(new URL(p.url()).hash,'#tube-depth');
    await visit('index.html#home');
    await expectMode(false);
    assert(await search.isVisible() && await p.locator('.home-guides').isVisible());
    // Open a standalone preview link without an in-page #home return point.
    await p.goto('about:blank');
    await visit('index.html#efast');
    await preview('efast');
    await openNav();
    await switchMode(p, () => activate(toggle), false);
    await expectMode(false);
    assert(!await zone.isVisible());
    assert.equal(new URL(p.url()).hash,'');
    assert.equal(await p.evaluate(()=>scrollY),0);
    console.log('Experimental switch, motion, topic restoration and deep links passed at '+width+'px');
    await p.close();
  }

  const phone = await browser.newPage({viewport:{width:320,height:720},hasTouch:true,reducedMotion:'reduce'});
  phone.on('pageerror', e => errors.push(e.message));
  await phone.goto(base.href);
  const languages = await phone.locator('[data-language-picker] .language-list button').evaluateAll(nodes=>nodes.map(b=>b.dataset.language));
  assert.equal(languages.length,14);
  for (const [i,lang] of languages.entries()) {
    await phone.goto(new URL('?wiki-language='+lang+'#torso-zones',base).href);
    await phone.evaluate(()=>window.WikiLanguage.ready);
    assert.equal(await phone.locator('.zone-mast h2').textContent(),labels['Experimental Zone'][i]);
    assert.equal(await phone.locator('.zone-tabs a span').first().textContent(),labels['Torso zones'][i]);
    await phone.locator('#navBtn').tap();
    assert.equal(await phone.locator('.experiment-bar strong').textContent(),labels['Ongoing Experiments'][i]);
    assert.equal(await phone.locator('.experiment-list .nav-topic summary').count(),2);
    assert(await phone.locator('.experiment-list').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await phone.locator('.zone-link span').evaluate(el => el.scrollWidth <= el.clientWidth + 1),
      lang+' must fit both button labels at 320px');
    await phone.keyboard.press('Escape');
    for (const fragment of ['#torso-zones','#efast']) {
      await phone.locator('.zone-tabs a[href="'+fragment+'"]').tap();
      await phone.waitForSelector('.zone-tabs [aria-current="true"][href="'+fragment+'"]');
      if (fragment === '#efast') assert.equal(await phone.locator('.start-page:visible,.home-guides:visible,#q:visible').count(),0);
      assert(await phone.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),lang+' '+fragment+' overflow');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Development previews fit at 320px across all 14 language packs.');
} finally { await browser.close(); }
