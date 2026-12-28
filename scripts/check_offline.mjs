import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// Accept an extracted download as well as the local Pages directory.
const docs = resolve(process.argv[2] || resolve(import.meta.dirname, '../docs'));
const entry = pathToFileURL(resolve(docs, 'index.html'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
try {
  const page = await browser.newPage({ offline: true, reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push('External request ' + request.url());
  });
  const visit = async path => {
    await page.goto(new URL(path, entry).href);
    await page.evaluate(() => window.WikiLanguage.ready);
    assert.equal(await page.locator('.offline-download:visible').count(), 0, 'Hide downloads in the offline copy');
  };
  await visit('index.html');
  await page.locator('#wiki-language').click();
  await page.locator('button[data-language="de"]').click();
  await page.waitForFunction(() => document.documentElement.lang === 'de');
  await page.locator('#q').fill('Blutung stoppen');
  await page.locator('#q').press('Enter');
  await page.waitForURL(new URL('bleeding.html#hemorrhage-classes', entry).href);
  const tourniquet = page.locator('main [data-gear="ACE_tourniquet"]');
  await tourniquet.locator('.gear-icon').evaluate(image => image.decode());
  await page.waitForFunction(() => document.documentElement.lang === 'de');
  assert.equal(await tourniquet.locator('.action-label').innerText(), 'Aktion:');

  await visit('medications.html#d-atropine+d-paracetamol');
  await page.waitForSelector('main.comparing');
  assert.equal(await page.locator('main .drug:visible').count(), 2);
  for (const device of ['monitors', 'ventilator']) {
    await visit(device + '.html');
    await page.locator('.tp-guide .tp-target').waitFor();
  }
  await visit('index.html#efast');
  await page.frameLocator('.efast-guide iframe').locator('#scr').waitFor();
  assert.deepEqual(errors, []);
  console.log('Offline search, language, equipment, medication comparison, device tours and eFAST passed.');
} finally {
  await browser.close();
}
