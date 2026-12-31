import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('../docs/bleeding.html#direct-pressure-over-a-fracture', import.meta.url).href;
const ivPath = 'addons/acm_extended/functions/fn_ivMinigameInsertAdvance.sqf';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });

async function checkExplorer(width) {
  const phone = width === 390;
  const page = await browser.newPage({
    offline: true, viewport: { width, height: phone ? 844 : 900 }, hasTouch: phone, isMobile: phone
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push('Unexpected network request ' + req.url());
  });
  await page.addInitScript(() => localStorage.setItem('acm.swipeHint.1','1'));
  await page.goto(url);
  const lesson = page.locator('main .lesson-step:not([hidden])');
  const title = lesson.locator('#direct-pressure-over-a-fracture');
  await title.waitFor();
  assert.equal(await page.locator('main .view-code:visible').count(), 0, 'Code must stay optional');
  const shortcut = page.locator('.shortcuts .browse-code');
  assert(await shortcut.isHidden(), 'The sidebar shortcut requires Stats for Nerds');
  // Exercise the actual switch. check_stats covers saved state on reload.
  await page.locator('#statsToggle').evaluate(button => button.click());
  assert.equal(await page.locator('#statsToggle').getAttribute('aria-pressed'), 'true');
  await lesson.locator('.view-code:visible').first().click();

  const dialog = page.locator('dialog#codeView');
  const files = dialog.locator('[data-code-files]');
  const filter = dialog.locator('[data-code-filter]');
  const result = dialog.locator('.code-results button[data-file="' + ivPath + '"]').first();
  const selected = dialog.locator('pre code [data-line].current');
  const name = dialog.locator('#codeName');
  const back = dialog.locator('[data-code-back]');

  async function checkFit() {
    assert(await dialog.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth + 1 && rect.left >= -1 && rect.right <= innerWidth + 1;
    }), 'Source explorer overflow at ' + width + 'px');
  }

  async function checkSource() {
    await selected.waitFor();
    assert(await selected.evaluate(row => {
      const pane = row.closest('pre').getBoundingClientRect(), rect = row.getBoundingClientRect();
      return rect.bottom > pane.top && rect.top < pane.bottom;
    }), 'Active line must be visible in the code pane');
    assert(await dialog.locator('[data-line] :is(.tok-keyword,.tok-variable)').count(), 'Missing SQF colors');
    assert(await dialog.evaluate(el => {
      const path = el.querySelector('.code-path').textContent + el.querySelector('#codeName').textContent;
      return el.querySelector('pre code').textContent === window.ACMESources[path]?.replace(/\r\n?/g,'\n');
    }), 'Display markup must preserve the original file text');
    await checkFit();
  }

  await checkSource();
  const firstFile = await name.textContent();
  assert.match(firstFile, /directPressure.*\.sqf$/i, 'Direct Pressure must open its own source');
  assert.equal(await filter.isVisible(), !phone, 'Only desktop should start with the file list open');
  if (!phone) {
    await files.click();
    await filter.waitFor({ state:'hidden' });
  }
  await files.click();
  await filter.waitFor();
  assert(await dialog.locator('.code-related button[data-file$="/' + firstFile + '"]').count(),
    'Keep the original function in Related code above the full tree');
  await dialog.locator('.code-tree summary').first().waitFor();
  await checkFit();

  await filter.fill('Direct Pressure');
  const named = dialog.locator('.code-results [data-file]').first();
  assert.equal(await named.locator('b').textContent(),'Direct Pressure');
  assert.match(await named.getAttribute('data-file'),/directPressureTick\.sqf$/);
  await named.click();
  await checkSource();
  await dialog.locator('[data-code-check]').click();
  assert.match(await dialog.locator('.code-diagnostics').textContent(),/No issues found/);
  await dialog.locator('[data-code-check]').click();
  if (await filter.isHidden()) await files.click();

  // A code expression must find an unrelated file even without its name.
  await filter.fill('_proj / _full');
  await result.waitFor();
  await checkFit();
  await result.click();
  await checkSource();
  assert.equal(await name.textContent(), ivPath.split('/').pop());
  assert.match(await selected.textContent(), /_proj \/ _full/, 'A code hit must open the matching line');
  await back.click();
  await checkSource();
  assert.equal(await name.textContent(), firstFile);

  if (await filter.isHidden()) await files.click();
  await filter.fill('fn_ivMinigameInsertAdvance');
  await result.click();
  await checkSource();
  assert.equal(await name.textContent(), ivPath.split('/').pop());
  const line = dialog.locator('[data-code-line-input]');
  await line.fill('31');
  await line.press('Enter');
  await dialog.locator('pre [data-line="31"].current').waitFor();
  await checkSource();
  await back.click();
  await checkSource();
  assert.equal(await name.textContent(), firstFile, 'Back should restore the topic file');
  await dialog.locator('[data-code-forward]').click();
  assert.equal(await name.textContent(), ivPath.split('/').pop());
  await dialog.locator('pre [data-line="31"].current').waitFor();
  await dialog.locator('[data-code-close]').click();
  await dialog.waitFor({ state:'hidden' });
  assert.equal(page.url(), url, 'Exploring code should preserve the original guide fragment');
  assert(await title.isVisible(), 'Closing the explorer should return to Direct Pressure');
  if (phone) await page.locator('#navBtn').tap();
  async function checkShortcut() {
    await shortcut.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert(await shortcut.evaluate(button => {
      const group = button.closest('.shortcuts');
      const row = button.getBoundingClientRect();
      const pairs = [...group.querySelectorAll(':scope > a')];
      const cells = pairs.map(link => link.getBoundingClientRect());
      if (cells.length !== 6 || !cells.every((cell, i) =>
        Math.abs(cell.width - cells[0].width) <= 1 &&
        Math.abs(cell.height - cells[0].height) <= 1 &&
        Math.abs(cell.left - cells[i % 2].left) <= 1 &&
        Math.abs(cell.top - cells[i - i % 2].top) <= 1 &&
        pairs[i].scrollWidth <= pairs[i].clientWidth + 1
      )) return false;
      const item = group.querySelector('a[href="items.html"]');
      const label = button.querySelector('span');
      const range = document.createRange();
      range.selectNodeContents(label);
      const edges = [...button.children].map(node => node.getBoundingClientRect()).filter(r => r.width);
      const left = Math.min(...edges.map(r => r.left)), right = Math.max(...edges.map(r => r.right));
      return label.textContent === WikiLanguage.text('Source Code Explorer') &&
        range.getClientRects().length === 1 &&
        Math.abs(row.width - group.clientWidth) <= 1 &&
        Math.abs(left + right - row.left - row.right) <= 2 &&
        Math.abs(row.height - item.getBoundingClientRect().height) <= 1 &&
        getComputedStyle(button).font === getComputedStyle(item).font;
    }), 'Center Source Code Explorer across both columns at ' + page.viewportSize().width);
  }
  await checkShortcut();
  assert.equal(await shortcut.innerText(), 'Source Code Explorer');
  await page.locator('#statsToggle').evaluate(button => button.click());
  assert(await shortcut.isHidden());
  await page.locator('#statsToggle').evaluate(button => button.click());
  await checkShortcut();
  if (!phone) {
    await page.setViewportSize({width:820,height:600});
    await checkShortcut();
    await page.setViewportSize({width,height:900});
  }
  await shortcut.click();
  await dialog.waitFor();
  await dialog.locator('[data-code-close]').click();
  await dialog.waitFor({state:'hidden'});
  if (phone) {
    await page.setViewportSize({width:320,height:640});
    if (await page.locator('#navBtn').getAttribute('aria-expanded') !== 'true') {
      await page.locator('#navBtn').tap();
    }
    for (const locale of ['es','pt','pl']) {
      await page.locator('#wiki-language').tap();
      await page.locator('button[data-language="'+locale+'"]').tap();
      await page.waitForFunction(code => document.documentElement.lang === code,locale);
      await checkShortcut();
      assert.notEqual(await shortcut.innerText(), 'Source Code Explorer');
      assert(await page.locator('.shortcuts').evaluate(el => el.scrollWidth <= el.clientWidth + 1),
        'Shortcut text must fit in the drawer for ' + locale);
    }
  }
  await page.goto(new URL('medications.html#infusion-ketamine',url).href);
  const toggle = page.locator('#statsToggle');
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.evaluate(button => button.click());
  await page.locator('#infusion-ketamine').waitFor();
  await page.locator('#d-ketamine .view-code').click();
  await dialog.waitFor();
  if (!await filter.isVisible()) await files.click();
  for (const file of ['fn_sedationThreshold','fn_medicationKineticEffect','fnc_getMedicationEffect','fn_infusionFlow']) {
    const row = dialog.locator('.code-related button[data-file$="/' + file + '.sqf"]');
    await row.waitFor();
  }
  await dialog.locator('.code-related button[data-file$="/fn_sedationThreshold.sqf"]').click();
  await checkSource();
  assert.equal(await name.textContent(), 'fn_sedationThreshold.sqf');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width + 'px verified offline topic code, syntax, file and content search, line navigation and return');
}

try {
  await checkExplorer(390);
  await checkExplorer(1440);
} finally {
  await browser.close();
}
