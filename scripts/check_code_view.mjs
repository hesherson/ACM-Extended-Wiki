import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const docs = resolve(import.meta.dirname, '../docs');
const guide = file => pathToFileURL(resolve(docs, file + '.html')).href;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });

// Parse each built page as inert HTML, including the embedded device screens.
// Scripts can mention web addresses without making them links in the guide.
async function references() {
  const page = await browser.newPage({ offline: true });
  const files = readdirSync(docs, { recursive: true }).filter(name => name.endsWith('.html'));
  const refs = [];
  for (const file of files) {
    const markup = readFileSync(resolve(docs, file), 'utf8');
    const { github, buttons } = await page.evaluate(html => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      // The downloadable publication is the only allowed GitHub link.
      const github = [...doc.querySelectorAll('a[href]')].filter(a =>
        !(a.matches('.offline-download[download]') && a.getAttribute('href') ===
          'https://github.com/hesherson/ACM-Extended-Wiki/releases/download/offline/ACM-Extended-Wiki.zip')
      ).map(a => a.getAttribute('href')).filter(href => {
        try {
          return /(^|\.)(github\.com|githubusercontent\.com)$/i.test(new URL(href, 'https://offline.invalid/').hostname);
        } catch { return false; }
      });
      const buttons = [...doc.querySelectorAll('button[data-code-path]')].map(b => ({
        path: b.dataset.codePath, line: b.dataset.codeLine, label: b.textContent.trim()
      }));
      return { github, buttons };
    }, markup);
    assert.deepEqual(github, [], file + ' links to GitHub instead of the offline source reader');
    for (const ref of buttons) {
      assert(ref.path && ref.label, file + ' has an unnamed source or an empty file path');
      refs.push({ ...ref, file });
    }
  }
  await page.close();
  assert(refs.length, 'No embedded source buttons found');
  return refs;
}

async function checkReader(width, refs) {
  const page = await browser.newPage({ offline: true, viewport: { width, height: 900 } });
  const errors = [], loads = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (req.url().endsWith('/game-sources.js')) loads.push(req.url());
  });
  const url = guide('shock') + '#stats-pressure';
  await page.goto(url);
  const source = page.locator('#stats-pressure .nerd-code').first();
  await source.locator(':scope > summary').click();
  const button = source.locator('button.stats-source[data-code-line]').first();
  const path = await button.getAttribute('data-code-path');
  const line = Number(await button.getAttribute('data-code-line'));
  const snippet = await source.locator('pre code').first().textContent();
  const dialog = page.locator('dialog#codeView');
  const selected = dialog.locator('pre code .current');
  const find = dialog.locator('input[type="search"]');
  const counter = dialog.locator('output');
  await button.click();
  await selected.waitFor({ state: 'visible' });
  assert.equal(page.url(), url, 'Opening source must preserve the guide fragment');
  assert.equal(await dialog.locator('#codeName').textContent(), path.split('/').pop());
  assert.equal(await dialog.locator('.code-path').textContent(), path.slice(0, path.lastIndexOf('/') + 1));
  assert.equal(await selected.getAttribute('data-line'), String(line));
  assert(await selected.evaluate(row => {
    const pane = row.closest('pre').getBoundingClientRect(), rect = row.getBoundingClientRect();
    return rect.top >= pane.top && rect.bottom <= pane.bottom;
  }), 'The cited line must be in view');

  // Validate against the actual local script loaded by the reader, not a separate source checkout.
  if (refs) {
    const failures = await page.evaluate(buttons => {
      const files = window.ACMESources;
      const sizes = new Map();
      for (const { path } of buttons) {
        if (sizes.has(path)) continue;
        const text = Object.hasOwn(files, path) && files[path];
        sizes.set(path, typeof text === 'string' && text.trim() ? text.trimEnd().split(/\r\n?|\n/).length : 0);
      }
      return buttons.filter(({ path, line }) => !sizes.get(path) ||
        (line !== undefined && (!/^[1-9]\d*$/.test(line) || Number(line) > sizes.get(path))));
    }, refs);
    assert.deepEqual(failures, [], 'Every source button must resolve to a file and a valid line');
  }
  const text = await page.evaluate(key => window.ACMESources[key].replace(/\r\n?/g, '\n'), path);
  const normalized = snippet.trim().replace(/\r\n?/g, '\n');
  assert(text.split('\n').slice(line - 1).join('\n').trimStart().startsWith(normalized),
    'The cited line must match the inline SQF');
  assert.equal(await dialog.locator('pre code').textContent(), text, 'Line numbers must stay out of copied text');
  assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Reader overflow at ' + width);

  const count = (text.match(/blood/gi) || []).length;
  assert(count > 1, 'Expected repeated search terms in the pressure source');
  await find.fill('BlOoD');
  assert.equal(await counter.textContent(), '1 / ' + count);
  assert.match(await selected.locator('mark').textContent(), /^blood$/i);
  await find.press('Enter');
  assert.equal(await counter.textContent(), '2 / ' + count);
  await dialog.locator('[data-code-prev]').click();
  assert.equal(await counter.textContent(), '1 / ' + count);
  await find.press('Shift+Enter');
  assert.equal(await counter.textContent(), count + ' / ' + count);
  await dialog.locator('[data-code-next]').click();
  assert.equal(await counter.textContent(), '1 / ' + count);
  await find.fill('<no such local source match>');
  assert.equal(await counter.textContent(), 'No matches');
  assert(await dialog.locator('[data-code-next]').isDisabled());
  await find.fill('');
  assert.equal(await selected.getAttribute('data-line'), String(line));
  await dialog.locator('[data-code-wrap]').click();
  assert(await dialog.locator('pre').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Wrapped source overflow');
  await find.press('Escape');
  assert(await dialog.isHidden(), 'Escape must return to the article');
  await button.click();
  await selected.waitFor({ state: 'visible' });
  await dialog.locator('[data-code-close]').click();
  assert(await dialog.isHidden(), 'Close must return to the article');
  assert.equal(page.url(), url);
  assert.deepEqual(loads, [pathToFileURL(resolve(docs, 'game-sources.js')).href], 'Reuse the local bundle when reopening a file');
  assert.deepEqual(errors, [], 'Source reader errors at ' + width + 'px');
  await page.close();
  console.log(width + 'px checked offline code navigation, line selection, search, wrap and close');
}

try {
  const refs = await references();
  await checkReader(1440, refs);
  await checkReader(390);
  console.log('Verified ' + refs.length + ' references across ' + new Set(refs.map(ref => ref.path)).size + ' embedded files');
} finally {
  await browser.close();
}
