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
    const button = page.locator('.start-page .offline-download');
    assert(await button.isVisible());
    for (const link of [button,page.locator('.sidebar-tools .offline-download')]) {
      assert.equal(await link.getAttribute('href'),download);
      assert.equal(await link.getAttribute('download'),'ACM-Extended-Wiki.zip');
    }
    if (width>=820) {
      const lines = await page.locator('[data-language-current]').evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      });
      assert.equal(lines,1,'Language should fit next to the download');
    }
    if (process.env.WIKI_SCREENSHOT_DIR) await page.waitForTimeout(160);
    if (process.env.WIKI_SCREENSHOT_DIR) await page.screenshot({path:resolve(process.env.WIKI_SCREENSHOT_DIR,'download'+width+'.png')});
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/items.html') && r.responseEnd>0));
    assert(!hits.has('experimental/efast/simulator/index.html'));
    for (const name of ['medications','items','glossary']) {
      if (width<820) await page.locator('#navBtn').click();
      const nav = page.locator('.sidebar-tools .offline-download');
      assert(await nav.isVisible());
      await page.locator('.shortcuts a[href="'+name+'.html"]').click();
      await page.waitForURL(base+name+'.html');
      await page.waitForSelector('html:not([data-preparing])');
      assert.equal(hits.get('wiki.css'),1,'Shared CSS should be reused');
      assert.equal(hits.get('wiki.js'),1,'Shared JS should be reused');
      assert.equal(hits.get(name+'.html'),1,name+' should reuse its warmed document');
    }
    if (width<820) await page.locator('#navBtn').click();
    await page.locator('.zone-link').click();
    assert(await page.locator('#mainContent').isHidden());
    assert(await page.locator('#previewContent').isVisible());
    if (width<820) {
      assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'false');
      assert(await page.locator('#previewContent').evaluate(el=>!el.inert));
    }
    assert.equal(await page.locator('.offline-download:visible').count(),0);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('navigation').length),1);
    await page.close();
    console.log('Verified downloads, shared resources, cached pages and preview at',width);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.close();
}
