// Exercise genuine browser caching. Playwright route interception disables it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname,'../docs');
const mime = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png',
  '.woff2':'font/woff2','.webp':'image/webp','.ttf':'font/ttf','.svg':'image/svg+xml'};
const hits = new Map();
const server = createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost/').pathname;
  const name = decodeURIComponent(path.slice('/wiki/'.length));
  const file = resolve(root,name);
  if (!path.startsWith('/wiki/') || !file.startsWith(root + sep)) return res.writeHead(404).end();
  try {
    const data = await readFile(file);
    hits.set(name,(hits.get(name)||0)+1);
    res.writeHead(200,{'Content-Type':mime[extname(name)] || 'application/octet-stream',
      'Content-Length':data.length,'Cache-Control':'public, max-age=600'});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:'+server.address().port+'/wiki/';
const download = 'https://github.com/hesherson/ACM-Extended-Wiki/releases/download/offline/ACM-Extended-Wiki.zip';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const width of [1440,390]) {
    hits.clear();
    const page = await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'index.html');
    await page.waitForSelector('html:not([data-preparing])');
    const button = page.locator('.home-utilities .offline-download');
    assert.equal(await page.locator('.offline-download').count(),1,'Download has a single home in the footer');
    assert(await button.isVisible());
    assert(await button.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1));
    assert.equal(await button.getAttribute('href'),download);
    assert.equal(await button.getAttribute('download'),'ACM-Extended-Wiki.zip');
    if (width>=820) {
      const lines = await page.locator('[data-language-current]').evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      });
      assert.equal(lines,1,'Language should fit on one line beside the palette');
    }
    if (process.env.WIKI_SCREENSHOT_DIR) await page.waitForTimeout(160);
    if (process.env.WIKI_SCREENSHOT_DIR) await page.screenshot({path:resolve(process.env.WIKI_SCREENSHOT_DIR,'download'+width+'.png')});
    await page.waitForFunction(()=>window.WikiGuides?.['items.html']);
    await page.evaluate(()=>{window.originalSidebar = document.getElementById('sideNav');});
    assert(!hits.has('experimental/efast/simulator/index.html'));
    assert(!hits.has('img/game/field-hospital-550-cord.png'),'Closed Home galleries must not download the full screenshots');
    if (width===1440) {
      const topic = page.locator('.library .nav-topic:has(#page-menu)');
      const summary = topic.locator('summary');
      const row = topic.locator('.guide-row:has(#page-menu)');
      const peek = page.locator('.topic-peek:visible');
      const position = () => page.locator('.side .library').evaluate(tree => [
        scrollY, originalSidebar.scrollTop, tree.scrollTop, tree.scrollHeight, tree.querySelectorAll('details[open]').length
      ]);
      async function preview(target, labels) {
        const before = await position();
        await target.hover();
        // A queued scroll notification can arrive after the pointer settles.
        await target.evaluate(el=>el.closest('.library').dispatchEvent(new Event('scroll')));
        assert(await target.evaluate(el=>el.hasAttribute('data-peeking')));
        assert.equal(await peek.count(),0,'Passing over a row should not flash a preview');
        await peek.waitFor();
        assert.equal(await peek.count(),1);
        assert(await peek.evaluate(el=>['fixed','absolute'].includes(getComputedStyle(el).position)));
        const text = await peek.textContent();
        for (const label of labels) assert(text.includes(label),'Missing preview entry '+label);
        assert.deepEqual(await position(),before,'Preview moved or expanded the sidebar');
      }
      await preview(summary,['Medical menu','Exam findings']);
      await page.mouse.move(750,400);
      await peek.waitFor({state:'hidden'});
      await summary.hover();
      await peek.waitFor();
      await summary.click();
      await peek.waitFor({state:'hidden'});
      assert(await topic.evaluate(el=>el.open));
      // ::details-content can finish after its child links. Wait for
      // the actual box to reach its intrinsic height before measuring.
      await topic.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
      await page.waitForFunction(() => {
        const group = document.getElementById('page-menu').closest('.nav-topic');
        const box = group.querySelector(':scope > div');
        return Math.abs(box.getBoundingClientRect().bottom-group.getBoundingClientRect().bottom)<.01;
      });
      await preview(row,['Open ACME Functions','Examine and treat a casualty']);
      assert.equal(await row.locator('button').getAttribute('aria-expanded'),'false');
      await page.keyboard.press('Escape');
      await peek.waitFor({state:'hidden'});
      await summary.click();
    }
    for (const name of ['medications','items','glossary']) {
      if (width<820) await page.locator('#navBtn').click();
      assert.equal(await page.locator('.sidebar-tools .offline-download').count(),0);
      assert(await page.locator('.sidebar-tools #wiki-language').isVisible());
      // The delivery guide stays in the same slot on Home, Medications and other pages.
      const delivery = page.locator('.library .guide-row a[href="infusions.html"]');
      assert.equal(await delivery.count(),1);
      assert(await delivery.isVisible());
      assert(await delivery.evaluate(link => {
        const branch = link.closest('.medication-tree');
        const fluids = branch.previousElementSibling;
        const above = fluids.getBoundingClientRect();
        const row = branch.getBoundingClientRect();
        return fluids.querySelector('#page-fluids') && branch.nextElementSibling.querySelector('#page-injuries') &&
          Math.abs(above.bottom - row.top) < 1;
      }), 'Keep Syringes and infusions immediately after Fluids and blood');
      await page.locator('.shortcuts a[href="'+name+'.html"]').click();
      await page.waitForURL(base+name+'.html');
      await page.waitForSelector('html:not([data-preparing])');
      if (name==='items') assert(await page.locator('.item-tools').isVisible(),'Routed item search must stay available');
      assert.equal(await page.locator('main noscript').count(),0,'Script fallback styles must not leak into guides');
      assert.equal(hits.get('wiki.css'),1,'Shared CSS should be reused');
      assert.equal(hits.get('wiki.js'),1,'Shared JS should be reused');
      assert.equal(hits.get(name+'.html'),undefined,name+' must switch without a document request');
      assert.equal(hits.get('guides.js'),1);
      assert(await page.evaluate(()=>document.getElementById('sideNav')===window.originalSidebar));
    }
    // Preserve the actual nodes, exact expansion state and pixels at every level.
    const drawer = async () => {
      if (width<820 && await page.locator('#navBtn').getAttribute('aria-expanded')==='false') {
        await page.locator('#navBtn').click();
        await page.waitForTimeout(350);
      }
    };
    await drawer();
    await page.evaluate(() => {
      window.initialTree = document.querySelector('.side .library');
      for (const slug of ['bleeding','airway','breathing']) {
        const link = document.getElementById('page-'+slug);
        link.closest('details').open = true;
        link.previousElementSibling.click();
        document.querySelector('#sections-'+slug+' .skill-branch button').click();
      }
      window.keptLink = document.querySelector('#sections-bleeding a[href$="#item-trauma-dressing"]');
      window.readTree = () => ({
        same: initialTree === document.querySelector('.side .library') && keptLink.isConnected &&
          originalSidebar === document.getElementById('sideNav'),
        base:originalSidebar.scrollTop, inner:initialTree.scrollTop,
        offset:keptLink.getBoundingClientRect().top,
        topics:[...initialTree.querySelectorAll('details[open] summary')].map(el=>el.textContent),
        branches:[...initialTree.querySelectorAll('[aria-expanded=true]')].map(el=>el.getAttribute('aria-controls'))
      });
    });
    await page.waitForTimeout(500);
    // Compact rows can leave this item above center at scrollTop 0.
    // Keep it visible and exercise a real saved scroll offset on both layouts.
    await page.evaluate(()=>{
      keptLink.scrollIntoView({block:'center',behavior:'instant'});
      if (!originalSidebar.scrollTop && !initialTree.scrollTop) {
        initialTree.scrollTo({top:80,behavior:'instant'});
      }
    });
    const expected = await page.evaluate(()=>readTree());
    assert(expected.same && expected.topics.length>=3 && expected.branches.length>=6 &&
      expected.inner+expected.base>0,'Test must begin scrolled with multiple topics and nested skills open');
    async function verifyTree(path) {
      await page.waitForURL(base+path);
      await drawer();
      await page.waitForTimeout(380);
      assert.deepEqual(await page.evaluate(()=>readTree()),expected,'Tree moved on '+path+' at '+width);
      assert.equal(hits.get(path.split('#')[0]),undefined,'Article reloaded at '+width);
    }
    // Keep the previous expansion button focused on desktop, then change
    // pages without moving focus, as with keyboard and history navigation.
    await page.evaluate(()=>document.querySelector('.shortcuts a[href="index.html"]').click());
    await drawer();
    await page.waitForTimeout(380);
    assert.deepEqual(await page.evaluate(()=>readTree()),expected,'Home moved the sidebar at '+width);
    assert.equal(hits.get('index.html'),1);
    const first = 'bleeding.html#item-trauma-dressing';
    await page.locator('.library a[href$="#item-trauma-dressing"]').click();
    await verifyTree(first);
    const second = 'airway.html#airway-collapse';
    await page.evaluate(()=>document.querySelector('.library a[href$="#airway-collapse"]').click());
    await verifyTree(second);
    await page.goBack();
    await verifyTree(first);
    await page.goForward();
    await verifyTree(second);
    // An offscreen activation opens every skill without moving the
    // library or treating the first nested step as the destination.
    expected.branches = await page.locator('.library button[aria-controls]').evaluateAll(buttons =>
      buttons.filter(b => b.ariaExpanded === 'true' || b.closest('#sections-breathing'))
        .map(b => b.getAttribute('aria-controls')));
    await page.evaluate(()=>document.getElementById('page-breathing').click());
    await verifyTree('breathing.html');
    assert.equal(await page.evaluate(()=>scrollY),0);
    assert.equal(await page.locator('#sbList .parts-toggle[aria-expanded=false]').count(),0);
    assert.equal(await page.locator('#sections-breathing [inert]').count(),0);

    // A repeated title activation folds the branch in place. Opening it again
    // starts at the requested heading. Keep the phone drawer open on a fold.
    const guideTitle=page.locator('#page-breathing');
    const skillTitle=page.locator('#sections-breathing .skill-branch > a.on').first();
    const contentsTitle=page.locator('#sbList .parts-toggle + a.on').first();
    for (const title of [guideTitle,skillTitle,contentsTitle]) {
      const right=title===contentsTitle;
      if (!right) await drawer();
      else if (width<1200) await page.locator('#sbNow').click();
      const open=()=>title.evaluate(a=>a.previousElementSibling.ariaExpanded==='true');
      assert(await open());
      const before=await page.evaluate(()=>[location.href,scrollY,history.length]);
      if (width>=820) await title.press('Enter');
      else await title.click();
      assert(!await open());
      assert.deepEqual(await page.evaluate(()=>[location.href,scrollY,history.length]),before);
      if (width<820) {
        if (right) assert(await page.locator('#sbList').isVisible());
        else assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'true');
      }
      await title.click();
      await page.waitForTimeout(380);
      assert(await open());
    }

    // A grouped entry opens only its own children, even across guides.
    await drawer();
    await page.locator('#page-fluids').evaluate(a=>a.closest('details').open=true);
    await page.locator('button[aria-controls="sections-fluids"]').click();
    assert.equal(page.url(),base+'breathing.html#breathing-assessment');
    const products = page.locator('#jump-fluids-topic-blood-products');
    await products.click();
    await page.waitForURL(base+'fluids.html#topic-blood-products');
    const group = page.locator('#jump-fluids-topic-blood-products + .jump-children');
    assert.equal(await group.locator('button[aria-expanded=true]').count(),3);
    assert.equal(await page.locator('#sections-fluids button[aria-expanded=true]').count(),3);
    assert.equal(await page.locator('#sbList .parts-toggle[aria-expanded=true]').count(),3);
    assert.equal(await page.locator('#sections-breathing [inert]').count(),0);
    if (width<820) assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'false');

    // Reopen a collapsed skill by name. Selecting its parent again
    // returns to the start, including when the fragment hasn't changed.
    await drawer();
    const stored = page.locator('#jump-fluids-stored-blood');
    const toggle = group.locator('button').first();
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.equal(page.url(),base+'fluids.html#topic-blood-products');
    await stored.click();
    await page.waitForURL(base+'fluids.html#stored-blood');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await drawer();
    await products.click();
    await page.waitForURL(base+'fluids.html#topic-blood-products');
    await page.waitForTimeout(450);
    await page.evaluate(()=>scrollTo({top:700,behavior:'instant'}));
    await drawer();
    await products.click();
    await page.waitForFunction(()=>{
      const heading=document.getElementById('topic-blood-products').getBoundingClientRect();
      return heading.top>=0 && heading.top<180;
    });
    await drawer();
    await page.locator('.zone-link').click();
    assert(await page.locator('#mainContent').isHidden());
    assert(await page.locator('#previewContent').isVisible());
    if (width<820) {
      assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'false');
      assert(await page.locator('#previewContent').evaluate(el=>!el.inert));
    }
    assert.equal(await page.locator('.offline-download:visible').count(),0);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('navigation').length),1);
    // A long explicit expansion gets the available tree height. A phone
    // can close its drawer during navigation, but keeps both positions.
    await page.goto(base+'index.html#home');
    await page.waitForSelector('html:not([data-preparing])');
    await page.evaluate(()=>document.fonts.ready);
    await drawer();
    const zeus = page.locator('#page-zeus');
    const training = page.locator('.library details:has(#page-zeus) summary');
    await training.click();
    await page.waitForTimeout(350);
    await zeus.scrollIntoViewIfNeeded();
    const treeSpot = () => zeus.evaluate(row=>{
      const tree=row.closest('.library'), drawer=tree.closest('.side');
      const panel=getComputedStyle(tree).overflowY==='visible' ? drawer : tree;
      return [row.getBoundingClientRect().top-panel.getBoundingClientRect().top,tree.scrollTop,drawer.scrollTop];
    });
    const originalSpot = await treeSpot();
    assert(originalSpot[0]>60,'Start near the bottom of the list');
    await zeus.click();
    await page.waitForURL(base+'zeus.html');
    await page.waitForSelector('#sections-zeus:not([inert])');
    await drawer();
    await page.waitForTimeout(450);
    assert(Math.abs((await treeSpot())[0])<1,'Long guide title should lead the visible tree at '+width);
    // A pinned row still owns the real button. Collapse while deep in
    // the list without taking the article or the surrounding tree along.
    await zeus.evaluate(row=>{
      const tree=row.closest('.library');
      const panel=getComputedStyle(tree).overflowY==='visible' ? tree.closest('.side') : tree;
      panel.scrollTop+=420;
    });
    await page.waitForTimeout(100);
    const pinned = await treeSpot();
    assert(Math.abs(pinned[0])<1 && pinned[1]+pinned[2]>originalSpot[1]+originalSpot[2]+410,
      'Keep the heading at the top while the branch scrolls at '+width);
    const collapse = page.locator('button[aria-controls="sections-zeus"]');
    assert(await collapse.evaluate(button=>{
      const rect=button.getBoundingClientRect();
      return document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===button;
    }),'Keep the pinned triangle clickable');
    const article = await page.evaluate(()=>[location.href,scrollY]);
    if (width<820) await collapse.click();
    else await zeus.click();
    await page.waitForTimeout(350);
    assert.deepEqual(await treeSpot(),originalSpot,'Folding returns the exact sidebar offset at '+width);
    assert.deepEqual(await page.evaluate(()=>[location.href,scrollY]),article);
    assert.equal(await page.locator('#sections-zeus button[aria-expanded=true]').count(),0);

    // A child opened by its parent has no personal return point. Its
    // triangle should stay within reach after a fold at either depth.
    if (width===1440) {
      await page.setViewportSize({width,height:720});
      await page.locator('.library details:has(#page-access) summary').click();
      await page.locator('#page-access').click();
      await page.waitForURL(base+'access.html');
      const skill=page.locator('#sections-access .skill-branch>a').filter({hasText:/^Peripheral IV$/});
      await skill.evaluate(link=>{
        const tree=link.closest('.library');
        tree.scrollTop+=link.getBoundingClientRect().top-tree.getBoundingClientRect().top+190;
      });
      const level=()=>skill.evaluate(link=>link.getBoundingClientRect().top -
        link.closest('.guide-branch').firstElementChild.getBoundingClientRect().bottom);
      await page.waitForTimeout(150);
      assert(Math.abs(await level())<1,'Keep the nested title below the pinned guide');
      await skill.locator('xpath=preceding-sibling::button').click();
      await page.waitForTimeout(320);
      assert(Math.abs(await level())<1,'The folded skill must remain in reach');
    }
    await page.setViewportSize({width,height:630});
    await page.goto(base+'infusions.html#infusion-dose-ranges');
    await page.waitForSelector('html:not([data-preparing])');
    if (width<1200) await page.locator('#sbNow').click();
    const partButton = page.locator('#sbList [aria-controls="outline-infusion-dose-ranges"]');
    const scrollList = async y=>{
      await page.locator('#sbList').evaluate((list,y)=>list.scrollTop=y,y);
      await page.waitForTimeout(110);
    };
    const readRow = ()=>partButton.evaluate(button=>{
      const list=button.closest('#sbList'), head=list.querySelector('.outline-head');
      const parent=button.closest('details').firstElementChild;
      const top=getComputedStyle(head).position==='sticky' ? head.getBoundingClientRect().bottom : list.getBoundingClientRect().top;
      const title=button.nextElementSibling, row=title.getBoundingClientRect(), box=button.getBoundingClientRect();
      return {top:row.top, height:row.height, list:list.scrollHeight,
        aligned:Math.abs(parent.getBoundingClientRect().top-top)<1 &&
          Math.abs(row.top-parent.getBoundingClientRect().bottom)<1 && Math.abs(box.top-row.top)<1,
        shadow:getComputedStyle(title).boxShadow!=='none',
        clickable:document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)===button};
    });
    await page.waitForTimeout(300);
    if (await partButton.getAttribute('aria-expanded')==='true') await partButton.click();
    await page.waitForTimeout(320);
    await scrollList(width<1200 ? 220 : 0);
    const original = await readRow();
    await partButton.click();
    await page.waitForTimeout(360);
    const spread = await readRow();
    assert(spread.aligned && spread.height===original.height,'Opening leaves the subtitle at full size');
    await scrollList(width<1200 ? 705 : 492);
    const docked = await readRow();
    assert(docked.aligned && docked.shadow && docked.clickable,'Pin the real title and triangle under the chapter');
    assert(docked.height<spread.height && docked.list===spread.list,'Only the pinned title compacts');
    if (width<1200) assert(docked.height>=44,'Keep a touch sized button');
    await scrollList(0);
    assert.equal((await readRow()).height,spread.height,'Release at full size');
    await scrollList(width<1200 ? 705 : 492);
    await partButton.click();
    await page.waitForTimeout(340);
    assert(Math.abs((await readRow()).top-original.top)<1,'Restore the guide outline after collapse');
    await page.close();
    console.log('Verified downloads, shared resources, cached pages and preview at',width);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.close();
}
