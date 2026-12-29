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
      night: document.documentElement.classList.contains('night')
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
  assert(state.night && state.sidebar > 50 && state.y > 350, 'Begin away from both scroll origins');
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

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/wiki/';
try {
  for (const viewport of [{width:1440, height:900}, {width:390, height:844}]) {
    const phone = viewport.width < 820;
    const context = await browser.newContext({viewport, reducedMotion:'reduce'});
    context.setDefaultTimeout(10000);
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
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
    await returning.addInitScript(() => {
      window.exposedHome = false;
      const inspect = () => {
        if (document.querySelector('html:not([data-preparing]) main.page-index')) window.exposedHome = true;
        if (!document.querySelector('main.page-circulation')) requestAnimationFrame(inspect);
      };
      requestAnimationFrame(inspect);
    });
    await returning.goto(base, dom);
    await verify(returning, phone, expected, 'Return at ' + viewport.width);
    assert.equal(await returning.evaluate(()=>window.exposedHome),false,'Home flashed during resume');
    // A replayed anchor on exit must not animate a second scroll back to
    // the heading. Reopen a saved experiment with motion enabled.
    await drawer(returning, phone, true);
    await returning.locator('.zone-link').click();
    await returning.waitForTimeout(350);
    await returning.close();
    const preview = await context.newPage();
    await preview.emulateMedia({reducedMotion:'no-preference'});
    await preview.goto(base, dom);
    await preview.locator('html:not([data-preparing]) #previewContent:visible').waitFor();
    await drawer(preview,phone,true);
    await preview.locator('.zone-link').click();
    await preview.waitForTimeout(880);
    await ready(preview);
    assert.equal(await preview.evaluate(()=>scrollY),expected.y,'Preview replay moved the paragraph at '+viewport.width);
    await preview.close();

    // A link to a different section of the saved guide also counts as explicit.
    for (const [slug, anchor] of [[article, 'pulseless-vt'], ['airway', 'endotracheal-tube-checks']]) {
      const linked = await context.newPage();
      await linked.goto(base + slug + '.html#' + anchor, dom);
      await ready(linked, slug, anchor);
      assert.equal(new URL(linked.url()).hash, '#' + anchor);
      await linked.close();
    }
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
