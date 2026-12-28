import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const guide = 'airway.html#quick-assessment';
const docs = new URL('../docs/',import.meta.url);
const seen = page => page.evaluate(() => localStorage.getItem('acm.swipeHint.1'));

async function visit(path,{touch=true,reducedMotion='no-preference'}={}) {
  const page = await browser.newPage({
    viewport:{width:touch ? 390 : 1440,height:844},hasTouch:touch,isMobile:touch,reducedMotion
  });
  page.setDefaultTimeout(6000);
  page.on('pageerror',error => errors.push(error.message));
  await page.goto(new URL(path,docs).href);
  await page.locator('html:not([data-preparing])').waitFor();
  return page;
}

async function checkHint(page,label,moving) {
  const hint = page.locator('.swipe-hint');
  await hint.locator('svg').first().waitFor();
  assert.equal((await hint.innerText()).trim(),label);
  const state = await hint.evaluate(el => {
    const box = el.getBoundingClientRect();
    const frames = el.getAnimations({subtree:true}).flatMap(a => a.effect.getKeyframes());
    return {
      centered:Math.abs(box.x+box.width/2-innerWidth/2)<2 && Math.abs(box.y+box.height/2-innerHeight/2)<2,
      intercepts:el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),
      moves:frames.some(frame => 'transform' in frame || 'translate' in frame)
    };
  });
  assert(state.centered,'Center the swipe demonstration');
  assert(!state.intercepts,'Keep controls under the demonstration usable');
  assert.equal(state.moves,moving,'Respect the motion preference');
  return hint;
}

async function noHint(page) {
  // Allow the same startup delay as a first visit before checking absence.
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.swipe-hint').count(),0);
}

try {
  const phone = await visit(guide);
  const hint = await checkHint(phone,'Swipe to change topics',true);
  await hint.waitFor({state:'detached',timeout:3600});
  assert(await seen(phone),'Remember that the demonstration has played');
  await phone.reload();
  await phone.locator('html:not([data-preparing])').waitFor();
  await noHint(phone);
  await phone.close();

  const reduced = await visit('airway.html?wiki-language=de#quick-assessment',{reducedMotion:'reduce'});
  const still = await checkHint(reduced,'Zum Themenwechsel wischen',false);
  await reduced.locator('.lesson-controls .topic-next').tap();
  await still.waitFor({state:'detached',timeout:1000});
  await reduced.waitForURL(url => url.hash === '#suction-controls-and-sweep');
  await noHint(reduced);
  await reduced.close();

  for (const [path,touch] of [['index.html',true],[guide,false]]) {
    const page = await visit(path,{touch});
    await noHint(page);
    assert.equal(await seen(page),null,'Save the demonstration for the first touch guide');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Swipe demonstration, localization, reduced motion, tap through and first visit checks passed.');
} finally {await browser.close();}
