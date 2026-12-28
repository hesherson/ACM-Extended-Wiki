import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const url = new URL('../docs/index.html#torso-zones', import.meta.url);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({reducedMotion:'reduce', viewport:{width:1440,height:900}});
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', r => {if (r.url().includes('/experimental/torso/')) errors.push(r.url())});
  const guide = page.locator('.tz-guide');
  const figure = guide.locator('.tz-figure');
  async function hit(x,y,expected) {
    // Coordinates in the 512px body frame, not relative to the viewport.
    await figure.click({position:await figure.evaluate((svg,[x,y]) => {
      const pt = new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());
      const box = svg.getBoundingClientRect();
      return {x:pt.x-box.left, y:pt.y-box.top};
    },[x,y])});
    assert.equal(await guide.getAttribute('data-region'),expected);
    assert.equal(await guide.locator('.tz-label[aria-pressed=true]').getAttribute('data-zone'),expected);
    assert.equal(await guide.locator('.tz-case:visible').getAttribute('id'),'tz-'+expected+'-example');
  }
  for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:width === 320 ? 568 : 900});
    await page.goto(url.href);
    await page.evaluate(() => window.WikiLanguage.ready);
    await guide.waitFor();
    assert.equal(await figure.locator('image').count(),6);
    await hit(256,215,'abdomen');
    await hit(256,124,'chest');
    // The same height is above the cut at midline but below it on the right.
    await hit(232,172,'abdomen');
    await hit(256,172,'chest');
    for (const side of ['left','right']) {
      await guide.locator('[data-ncd='+side+']').click();
      assert.equal(await guide.locator('[data-ncd][aria-pressed=true]').count(),1);
      assert.ok(await guide.locator('[data-result='+side+']').isVisible());
    }
    await guide.locator('[data-zone=abdomen]').press('Enter');
    const aajt = guide.locator('[data-aajt]');
    await aajt.press('Space');
    assert.equal(await aajt.innerText(),'Remove AAJT-S (Zone 3 REBOA)');
    assert.ok(await guide.locator('[data-result=on]').isVisible());
    await aajt.click();
    assert.equal(await aajt.innerText(),'Apply AAJT-S (Zone 3 REBOA)');
    assert.ok(await guide.locator('[data-result=off]').isVisible());
    assert.ok(await guide.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  for (const language of ['de','ar','ko']) {
    const local = new URL(url);
    local.searchParams.set('wiki-language', language);
    await page.goto(local.href);
    await page.evaluate(() => window.WikiLanguage.ready);
    await guide.waitFor();
    assert.doesNotMatch(await guide.locator('.tz-intro').innerText(),/Open the medical menu/);
    assert.equal(await guide.locator('.tz-intro kbd').innerText(),'H');
    assert.equal(await guide.locator('[data-ncd=left]').innerText(),'Perform NCD (Left Chest)');
    await hit(256,215,'abdomen');
    assert.ok(await guide.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  assert.deepEqual(errors,[]);
  console.log('Torso regions, hit testing, localized controls and action outcomes passed.');
} finally {
  await browser.close();
}
