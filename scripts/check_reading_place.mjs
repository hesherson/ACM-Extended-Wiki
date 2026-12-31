// A fresh tab has shared preferences, but no copy of the previous tab's history.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '../docs');
const mime = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.png':'image/png',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.ttf':'font/ttf', '.woff2':'font/woff2'};
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost/').pathname);
    const file = resolve(root, path.slice('/wiki/'.length) || 'index.html');
    if (!path.startsWith('/wiki/') || !file.startsWith(root + sep)) return res.writeHead(404).end();
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream'});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});

const article = 'circulation';
const section = 'rosc-and-reversible-causes';
const bookmark = article + '.html#' + section;
const errors = [];
const dom = {waitUntil:'domcontentloaded'};

async function ready(page, slug = article, anchor = section) {
  await page.locator('html:not([data-preparing]) main.page-' + slug + ' #' + anchor).waitFor();
  await page.evaluate(() => document.fonts.ready);
  // Allow the guide outline and any deferred scroll restoration to settle.
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.side .library a[aria-current="page"]').getAttribute('id'), 'page-' + slug);
  assert.equal(await page.locator('#sbList a[aria-current="location"]').getAttribute('data-a'), anchor);
  assert(await page.locator('main #' + anchor).isVisible(), 'Wrong lesson for ' + anchor);
}

async function drawer(page, phone, open) {
  if (!phone) return;
  const button = page.locator('#navBtn');
  if (await button.getAttribute('aria-expanded') !== String(open)) {
    if (open) await button.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(320);
  }
  assert.equal(await button.getAttribute('aria-expanded'), String(open));
}

async function snapshot(page, phone) {
  const y = await page.evaluate(() => scrollY);
  await drawer(page, phone, true);
  const state = await page.evaluate(phone => {
    const menu = document.querySelector('.side .library');
    const panel = phone ? menu.closest('.side') : menu;
    return {
      sidebar: panel.scrollTop,
      topics: [...menu.querySelectorAll('details[open]')].map(el => el.querySelector('.guide-row a').id),
      branches: [...menu.querySelectorAll('button[aria-expanded="true"]')].map(el => el.getAttribute('aria-controls')),
      outline: phone ? null : [...document.querySelectorAll('#sbList details')].map(el => el.open),
      finder: document.documentElement.classList.contains('finder')
    };
  }, phone);
  await drawer(page, phone, false);
  return {...state, y};
}

async function choosePlace(page, phone) {
  if (!phone) await page.locator('#sbList details > summary').nth(-2).click();
  await drawer(page, phone, true);
  await page.locator('#nightBtn').click();
  // This branch defaults to open on direct entry. Closing it deliberately
  // catches restoration that simply expands the current guide on every visit.
  const current = page.locator('.library button[aria-controls="sections-circulation"]');
  assert.equal(await current.getAttribute('aria-expanded'), 'true');
  await current.click();
  for (const slug of ['bleeding', 'airway']) {
    await page.locator('.library details').filter({has:page.locator('#page-' + slug)}).locator('summary').click();
    await page.locator('.library button[aria-controls="sections-' + slug + '"]').click();
    await page.locator('#sections-' + slug + ' .skill-branch button').first().click();
  }
  await page.waitForTimeout(450);
  await page.evaluate(phone => {
    const panel = document.querySelector(phone ? '.side' : '.side .library');
    panel.scrollTop = Math.round((panel.scrollHeight - panel.clientHeight) * .37);
  }, phone);
  await drawer(page, phone, false);
  await page.evaluate(() => window.scrollTo({top:480, behavior:'instant'}));
  await page.waitForTimeout(400);
  const state = await snapshot(page, phone);
  assert(state.finder && state.sidebar > 50 && state.y > 350, 'Begin away from both scroll origins');
  assert(!state.branches.includes('sections-circulation'));
  for (const slug of ['bleeding', 'airway']) {
    assert(state.topics.includes('page-' + slug) && state.branches.includes('sections-' + slug));
    assert(state.branches.some(id => id.startsWith('skills-jump-' + slug + '-')));
  }
  if (!phone) assert(state.outline.includes(true) && state.outline.includes(false));
  return state;
}

async function verify(page, phone, expected, label) {
  await ready(page);
  const actual = await snapshot(page, phone);
  assert(Math.abs(actual.y - expected.y) <= 2, label + ': page Y was ' + actual.y + ', expected ' + expected.y);
  assert.deepEqual({...actual, y:expected.y}, expected, label + ': sidebar, outline or preferences changed');
}

async function continueFromHome(page, file, hash) {
  await page.locator('html:not([data-preparing]) main.page-index:visible').waitFor();
  assert.equal(await page.locator('#previewContent').isVisible(),false);
  const link = page.locator('main a[data-continue-reading]');
  await link.waitFor();
  const target = new URL(await link.getAttribute('href'),page.url());
  assert(target.pathname.endsWith('/' + file));
  assert.equal(target.hash,hash);
  const side = await page.locator('#sideNav').elementHandle();
  await link.click();
  await page.locator('html:not([data-preparing],[data-resuming]) main:not(.page-index)').waitFor();
  assert(await side.evaluate(node => node === document.getElementById('sideNav')), 'Continue reloaded the application');
}

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/wiki/';
try {
  for (const viewport of [{width:1440, height:900}, {width:390, height:844}]) {
    const phone = viewport.width < 820;
    const context = await browser.newContext({viewport, reducedMotion:'reduce'});
    context.setDefaultTimeout(10000);
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    const home = await context.newPage();
    await home.goto(base,dom);
    await home.locator('html:not([data-preparing]) main.page-index').waitFor();
    assert.equal(await home.locator('[data-continue-reading]:visible').count(),0);
    await home.evaluate(()=>document.querySelector('#page-airway').click());
    await home.locator('main.page-airway:visible').waitFor();
    await home.waitForTimeout(250);
    await home.evaluate(()=>{
      scrollTo({top:355,behavior:'instant'});
      history.back();
    });
    await continueFromHome(home,'airway.html','');
    assert.equal(await home.evaluate(()=>scrollY),355,'Back to Home before the scroll timer fires');
    await home.close();

    const first = await context.newPage();
    await first.goto(base + bookmark, dom);
    await ready(first);
    const expected = await choosePlace(first, phone);
    await first.reload(dom);
    await verify(first, phone, expected, 'Refresh at ' + viewport.width);
    assert.equal(new URL(first.url()).hash, '#' + section);
    await first.close();

    const returning = await context.newPage();
    await returning.route('**/guides.js*',async route => {
      await new Promise(resolve => setTimeout(resolve,700));
      await route.continue();
    });
    await returning.goto(base, dom);
    await continueFromHome(returning, article+'.html', '#'+section);
    await verify(returning, phone, expected, 'Return at ' + viewport.width);

    // Opening Home in the same task as a scroll must save the final pixels.
    const changedY = await returning.evaluate(() => {
      scrollTo({top:325,behavior:'instant'});
      const y = scrollY;
      document.querySelector('.brand-text').click();
      return y;
    });
    await returning.locator('main.page-index:visible').waitFor();
    await returning.reload(dom);
    await continueFromHome(returning,article+'.html','#'+section);
    const resumed = {...expected,y:changedY};
    await verify(returning,phone,resumed,'Home after scroll at ' + viewport.width);

    // Reloading a preview keeps the preview. A new visit offers the guide
    // it covered and never sends the reader into the experiment by default.
    await drawer(returning, phone, true);
    const zone = returning.locator('.zone-link');
    await zone.scrollIntoViewIfNeeded();
    // On phones bringing the zone button into view scrolls the whole drawer.
    const beforePreview = phone ? {...resumed,sidebar:await returning.locator('.side').evaluate(el=>el.scrollTop)} : resumed;
    await zone.click();
    await returning.waitForTimeout(350);
    await returning.emulateMedia({reducedMotion:'no-preference'});
    await returning.reload(dom);
    await returning.locator('html:not([data-preparing]) #previewContent:visible').waitFor();
    const fresh = await context.newPage();
    await fresh.goto(base + 'index.html', dom);
    await continueFromHome(fresh,article+'.html','#'+section);
    await verify(fresh,phone,beforePreview,'Home after preview at '+viewport.width);
    await fresh.close();
    await drawer(returning,phone,true);
    await returning.locator('.zone-link').click();
    await returning.waitForTimeout(880);
    await ready(returning);
    assert.equal(await returning.evaluate(()=>scrollY),changedY,'Preview replay moved the paragraph at '+viewport.width);
    await returning.close();

    // A link to a different section of the saved guide also counts as explicit.
    for (const [slug, anchor] of [[article, 'pulseless-vt'], ['airway', 'endotracheal-tube-checks']]) {
      const linked = await context.newPage();
      await linked.goto(base + slug + '.html#' + anchor, dom);
      await ready(linked, slug, anchor);
      assert.equal(new URL(linked.url()).hash, '#' + anchor);
      await linked.close();
    }
    const rotating = await context.newPage();
    await rotating.goto(base+'airway.html#surgical-airway',dom);
    const topic = rotating.locator('.lesson-step:has(#surgical-airway)');
    const openHelp = topic.locator('.skill-help');
    await ready(rotating,'airway','surgical-airway');
    await openHelp.locator('summary').click();
    const y = await topic.locator('ol li').first().evaluate(item=>{
      scrollTo({top:scrollY+item.getBoundingClientRect().top-132,behavior:'instant'});
      return scrollY;
    });
    await rotating.evaluate(()=>document.querySelector('.brand-text').click());
    await continueFromHome(rotating,'airway.html','#surgical-airway');
    assert(await openHelp.evaluate(el=>el.open),'Reopen troubleshooting');
    assert.equal(await rotating.evaluate(()=>scrollY),y,'Restore the exact pixel in an expanded procedure');
    if (!phone) {
      const oldTop = await topic.locator('ol li').first().evaluate(item=>item.getBoundingClientRect().top);
      await rotating.evaluate(()=>document.querySelector('.brand-text').click());
      await rotating.setViewportSize({width:390,height:844});
      await continueFromHome(rotating,'airway.html','#surgical-airway');
      const nextTop = await topic.locator('ol li').first().evaluate(item=>item.getBoundingClientRect().top);
      assert(Math.abs(oldTop-nextTop)<2,'Keep the same step visible when the width changes');
    }
    await rotating.close();
    const lesson = await context.newPage();
    await lesson.goto(base+'airway.html?learn=1#quick-assessment',dom);
    await lesson.locator('html:not([data-preparing]) main .lesson-nav:visible').waitFor();
    await lesson.evaluate(()=>document.querySelector('.brand-text').click());
    await continueFromHome(lesson,'airway.html','#quick-assessment');
    assert.equal(new URL(lesson.url()).searchParams.get('learn'),'1');
    await lesson.locator('main .lesson-nav:visible').waitFor();
    await lesson.close();
    const meds = await context.newPage();
    const pair = '#d-paracetamol+d-norepinephrine';
    await meds.goto(base+'medications.html'+pair,dom);
    await meds.locator('html:not([data-preparing]) main.comparing').waitFor();
    await meds.evaluate(() => window.scrollTo({top:280,behavior:'instant'}));
    await meds.waitForTimeout(300);
    const medY = await meds.evaluate(()=>scrollY);
    await meds.goto(base,dom);
    await continueFromHome(meds,'medications.html',pair);
    await meds.locator('main.comparing #d-norepinephrine:visible').waitFor();
    assert.equal(await meds.evaluate(()=>scrollY),medY);
    await meds.close();
    if (!phone) {
      // Before Physics had its own topic, page-physics identified Training.
      // Preserve both open branches and respect later independent choices.
      for (const expanded of [false,true]) {
        const legacy = await context.newPage();
        await legacy.addInitScript(expanded => {
          if (location.pathname !== '/wiki/') return;
          localStorage.setItem('acm.reader.1:/wiki/',JSON.stringify({
            file:'menu.html',hash:'',learn:false,topics:['page-physics','page-airway'],
            expanded:expanded ? ['sections-physics'] : []
          }));
        },expanded);
        await legacy.goto(base,dom);
        await continueFromHome(legacy,'menu.html','');
        const restored = legacy.locator('html:not([data-preparing],[data-resuming]) main.page-menu');
        await restored.waitFor();
        const before = await snapshot(legacy,false);
        assert.deepEqual(before.topics,expanded ? ['page-physics','page-airway','page-zeus'] : ['page-airway','page-zeus']);
        assert.equal(before.branches.includes('sections-physics'),expanded);
        if (expanded) {
          await legacy.locator('.library details:has(#page-zeus) > summary').click();
          await legacy.reload(dom);
          await restored.waitFor();
          assert.deepEqual((await snapshot(legacy,false)).topics,['page-physics','page-airway']);
        }
        await legacy.close();
      }
    }
    await context.close();
    console.log('Verified refresh, return and explicit bookmarks at', viewport.width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
