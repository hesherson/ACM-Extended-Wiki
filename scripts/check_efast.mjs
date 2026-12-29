import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const docs = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'no-preference'});
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  const loads = [];
  page.on('request', request => {
    if (/\/(?:simulator|usrender)\.js(?:\?|$)/.test(request.url())) loads.push(request.url());
  });
  const selector = '.efast-guide iframe';
  const frame = page.locator(selector);
  const app = page.frameLocator(selector);
  const control = selector => app.locator(selector);
  const text = selector => control(selector).textContent();
  const click = selector => control(selector).click();
  const check = selector => control(selector).check();
  const value = selector => control(selector).inputValue();
  const scan = control('#scr'), map = control('#map');
  const labels = '#anatomy g[data-structure]';
  const ventricle = labels + '[data-structure$="ventricle" i]';
  const valve = labels + '[data-structure$="valve" i]';
  const tab = name => click('[data-tab="' + name + '"]');
  const settled = () => control('html').evaluate(() =>
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  async function checkFit(context) {
    await settled();
    const outer = await page.evaluate(() => {
      const box = document.querySelector('.efast-stage iframe').getBoundingClientRect();
      return [scrollY, document.documentElement.scrollHeight - innerHeight, box.top, innerHeight - box.bottom];
    });
    assert.ok(outer[0] === 0 && outer[1] <= 1 && outer[2] >= 0 && outer[3] >= 7,
      context + ': simulator outside wiki viewport ' + outer);
    const failures = await control('html').evaluate(() => {
      const failures = [];
      const selectors = 'html,body,main,aside,#probe,#patient,#guide,#rhythmList,#map,#scr,button,input,summary,[role=option],#tubeBar';
      for (const el of document.querySelectorAll(selectors)) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 ||
            el.scrollHeight > el.clientHeight + 2 || el.scrollTop > 0) {
          failures.push(el.id || el.className || el.tagName);
        }
      }
      return failures;
    });
    assert.deepEqual(failures, [], context + ': all simulator controls must fit without scrolling');
  }

  await page.goto(docs.href);
  assert.equal(await frame.isVisible(), false);
  assert.deepEqual(loads, [], 'The simulator must stay unloaded on the wiki home page');
  await page.goto(docs.href + '#efast');
  await scan.waitFor();
  await control('#startup').waitFor({state:'hidden'});
  await checkFit('Initial display');
  assert.ok(await frame.getAttribute('title'), 'Give the simulator frame an accessible name');
  assert.ok(await scan.evaluate(el => el.getContext('2d').getImageData(200,200,240,240).data
    .some((value,i) => i % 4 === 0 && value > 60)), 'Empty ultrasound scan');
  assert.equal(await text('#status'), 'Live');
  assert.equal(await value('#rhythm'), 'sinus');
  assert.equal(await control('#rhythm option').count(), 12);

  // Test real pixels without repeatedly sending the full scan to Node.
  const pixels = () => scan.evaluate(el => {
    const data = el.getContext('2d').getImageData(240,210,160,160).data;
    let signature = 0;
    for (let i=0; i<data.length; i+=4) signature = (signature*31 + data[i]) | 0;
    return signature;
  });
  await click('#freeze');
  assert.equal(await text('#status'), 'Frozen');
  const still = await pixels();
  // A frozen image can be annotated without acquiring a different frame.
  assert.equal(await control('#labels').getAttribute('aria-pressed'), 'false');
  await click('#labels');
  assert.equal(await control('#labels').getAttribute('aria-pressed'), 'true');
  await control(labels).first().waitFor();
  await click('#labels');
  await control(labels).first().waitFor({state:'hidden'});
  assert.equal(await text('#status'), 'Frozen');
  await page.waitForTimeout(250);
  assert.equal(await pixels(), still);
  await map.press('Space');
  assert.equal(await text('#status'), 'Live');
  for (let i=0; i<12 && (await pixels()) === still; i++) await page.waitForTimeout(80);
  assert.notEqual(await pixels(), still, 'The scan did not resume');

  // Seven anatomical targets, continuous movement, rotation, probe and imaging modes.
  for (const [key, where] of Object.entries({
    1:/Right intercostal space 2/, 2:/Left intercostal space 2/,
    3:/Right intercostal space 9/, 4:/Left intercostal space 9/, 5:/heart/, 6:/neck.*transverse/i,
    7:/Left intercostal space 5/
  })) {
    await map.press(key);
    assert.match(await text('#where'), where);
  }
  // Read complete acquisitions after Auto has finished changing depth. A
  // correct location alone does not prove that the beam reached the heart.
  async function checkScan(preset, depth, heading) {
    const frames = await scan.evaluate((canvas, depth) => new Promise(resolve => {
      const proto = window.USRender.prototype;
      const overlay = proto.overlay;
      const samples = [];
      function finish() {
        clearTimeout(timer);
        proto.overlay = overlay;
        resolve(samples);
      }
      const timer = setTimeout(finish, 5000);
      proto.overlay = function(ctx, geometry, w, h, info) {
        overlay.call(this, ctx, geometry, w, h, info);
        if (ctx.canvas !== canvas || Math.round(this.depth) !== depth) return;
        samples.push({preset:info.preset, heart:this.seen.heart,
          heading:document.getElementById('finding').textContent});
        if (samples.length === 4) finish();
      };
    }), depth);
    assert.equal(frames.length, 4, 'Expected a stable ' + depth + 'mm field for ' + heading);
    for (const frame of frames) {
      assert.equal(frame.preset, preset);
      assert.equal(frame.heading, heading);
      if (preset === 'Cardiac') assert.ok(frame.heart > 0, 'No cardiac tissue visible');
    }
  }
  async function checkFront(probe) {
    assert.equal(await control('[data-p=' + probe + ']').getAttribute('aria-pressed'), 'true');
    assert.match(await text('#where'), /Left intercostal space 5/);
    assert.equal(await value('#psi'), '90');
    await checkScan('Cardiac', 160, 'Parasternal heart');
  }
  await checkFront('auto');
  await map.press('1');
  await checkScan('Lung', 60, 'Normal lung sliding');

  // Reproduce the same view by moving the probe manually. Rotating the
  // slice can bring lung into its edge without losing the cardiac window.
  await map.press('5');
  for (let n=0; n<6; n++) await map.press('ArrowRight');
  for (let n=0; n<6; n++) await map.press('ArrowUp');
  await checkFront('auto');
  await click('#labels');
  await control(ventricle).first().waitFor();
  // The rib image is loaded from file:// offline, so copying its canvas
  // pixel buffer is blocked. Compare the rendered map in the browser.
  const transverse = await map.screenshot();
  for (let n=0; n<6; n++) await map.press('-');
  assert.equal(await value('#psi'), '0');
  await checkScan('Cardiac', 160, 'Parasternal heart');
  assert.ok(!transverse.equals(await map.screenshot()), 'Probe rotation must be visible on the map');
  await click('[data-p=curved]');
  await map.press('2');
  await click('#showFrontHeart');
  await checkFront('curved');
  await control(ventricle).first().waitFor();
  await click('[data-p=auto]');
  await click('#showHeart');
  await checkScan('Cardiac', 160, 'Heart from under the ribs');
  await control(ventricle).first().waitFor();
  const chambers = ['Right ventricle','Left ventricle','Right atrium','Left atrium','Mitral valve','Tricuspid valve'];
  assert.deepEqual((await control(labels).evaluateAll(els=>els.map(el=>el.dataset.structure))).sort(), chambers.sort());
  const leaflet = control(valve).first();
  await leaflet.waitFor();
  assert.ok(await leaflet.evaluate(el => el.querySelector('circle') &&
    el.querySelector('path,polyline,line')?.getTotalLength() > 0), 'Valve needs a visible leader and anchor');
  await map.press('6');
  await control(labels + '[data-structure*="trachea" i]').first().waitFor();
  await control(ventricle + ', ' + valve).first().waitFor({state:'hidden'});
  await click('#labels');

  await map.press('1');
  const initial = await text('#where');
  await map.press('ArrowDown');
  await map.press('ArrowDown');
  assert.notEqual(await text('#where'), initial);
  const area = await map.boundingBox();
  await page.mouse.move(area.x + area.width*.33, area.y + area.height*.42);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width*.71, area.y + area.height*.52, {steps:6});
  await page.mouse.up();
  await control('#where').filter({hasText:/Left/}).waitFor();
  await map.press('1');
  await map.dispatchEvent('wheel', {deltaY:100});
  assert.equal(await value('#psi'), '15');
  await click('#more');
  assert.equal(await value('#psi'), '30');
  await click('#less');
  assert.equal(await text('#psiO'), '15°');
  for (const selector of ['[data-p=curved]', '[data-p=linear]', '[data-p=auto]', '[data-m=m]', '[data-m=b]']) {
    await click(selector);
    assert.equal(await control(selector).getAttribute('aria-pressed'), 'true');
  }
  await click('#expand');
  await control('#monitor.expanded').waitFor();
  await page.locator('html.scan-expanded').waitFor();
  const expanded = await frame.boundingBox();
  assert.equal(expanded.width, page.viewportSize().width);
  assert.equal(expanded.height, page.viewportSize().height);
  await page.keyboard.press('Escape');
  await control('#monitor.expanded').waitFor({state:'hidden'});
  await page.locator('html.scan-expanded').waitFor({state:'detached'});

  // Leaving the scan suspends rendering. A manual freeze must survive a return.
  for (const mode of ['Live', 'Frozen']) {
    if (mode === 'Frozen') await click('#freeze');
    await page.locator('.zone-tabs a[href="#torso-zones"]').click();
    await frame.waitFor({state:'hidden'});
    await control('#status.frozen').waitFor({state:'attached'});
    await page.locator('.zone-tabs a[href="#efast"]').click();
    await control('#status').filter({hasText:mode}).waitFor();
    assert.equal(await value('#psi'), '15');
  }
  await click('#freeze');

  // The custom picker, rate controls and arrest toggle all drive the same patient.
  await control('#rr').press('ArrowRight');
  await control('#hr').press('ArrowRight');
  assert.equal(await value('#rr'), '17');
  assert.equal(await value('#hr'), '79');
  const choose = async id => {
    await click('#rhythmButton');
    await click('#rhythmList [data-value="' + id + '"]');
    assert.equal(await value('#rhythm'), id);
    assert.equal(await control('#rhythmButton').getAttribute('aria-expanded'), 'false');
  };
  await choose('af');
  assert.equal(await value('#hr'), '84');
  await click('#showFrontHeart');
  assert.match(await text('#where'), /Left intercostal space 5/);
  assert.equal(await value('#rhythm'), 'af');
  await checkScan('Cardiac', 160, 'A-fib');
  await click('#showHeart');
  assert.match(await text('#where'), /heart/);
  await checkScan('Cardiac', 160, 'A-fib');
  await choose('pea');
  assert.ok(await control('#arr').isChecked());
  assert.ok(await control('#hr').isDisabled());
  assert.equal(await value('#rr'), '0');
  assert.equal(await value('#hr'), '0');
  assert.match(await text('#rhythmNote'), /65/);
  await control('#arr').uncheck();
  assert.equal(await value('#rhythm'), 'af');
  assert.equal(await value('#rr'), '17');
  await click('#clear');
  assert.equal(await value('#rhythm'), 'sinus');
  assert.match(await text('#where'), /heart/);

  // Combined injuries, independent sliders, and restoration after tension.
  await tab('chest');
  await check('#ptxR');
  await check('#hemL');
  await control('#ptxSR').press('ArrowRight');
  await control('#hemSL').press('ArrowRight');
  assert.equal(await value('#ptxSR'), '50');
  assert.equal(await value('#hemSL'), '0.7');
  assert.equal(await text('#count'), '2');
  assert.ok(await control('#airKey').isVisible() && await control('#bloodKey').isVisible());
  await check('#ten');
  assert.equal(await value('#ptxSR'), '100');
  assert.equal(await value('#hemSL'), '1.5');
  assert.ok(await control('#ptxSR').isDisabled());
  assert.match(await text('#shiftText'), /Both sides/);
  await click('#pressureHeart');
  await control('#ten').uncheck();
  assert.equal(await value('#ptxSR'), '50');
  assert.equal(await value('#hemSL'), '0.7');
  await tab('lungs');
  for (const id of ['blast', 'ards', 'asp', 'ovl']) await check('#' + id);
  assert.equal(await text('#count'), '6');
  assert.ok(await control('#blastS').isVisible() && await control('#ovlS').isVisible());
  await click('#clear');
  assert.ok(await control('#count').isHidden());

  await tab('tubePanel');
  await check('#tube');
  await control('#tubeOverlay').waitFor();
  assert.match(await text('#where'), /neck.*longitudinal/i);
  await control('#tubeGuide').uncheck();
  assert.ok(await control('#tubeOverlay').isHidden());
  await check('#tubeGuide');
  await control('#tubeOverlay').waitFor();
  await check('#tubeRight');
  assert.equal(await text('#tipWhere'), 'Right bronchus');
  await control('#tipDepth').press('ArrowRight');
  assert.equal(await value('#tipDepth'), '19');
  await check('#tubeLeft');
  assert.equal(await text('#tipWhere'), 'Left bronchus');
  assert.match(await text('#tubeNote'), /left lung/);
  await check('#tubeTrachea');
  assert.equal(await text('#tipWhere'), 'Trachea');
  await click('#viewNeck');
  assert.match(await text('#where'), /neck.*transverse/i);
  await click('#reset');
  assert.equal(await text('#where'), initial);
  assert.ok(await control('#tubeBar').isHidden());
  await click('#help');
  await control('#guide[open]').waitFor();
  assert.match(await text('#guideTitle'), /eFAST/);
  await click('#close');
  assert.ok(await control('#guide').isHidden());

  for (const [width,height] of [[1920,970],[1440,970],[1280,720],[1200,970],[820,970],[390,740],[320,568],[568,320],[844,390]]) {
    await page.setViewportSize({width,height});
    await settled();
    if (await control('[data-tab="probe"]').isVisible()) await tab('probe');
    await checkFit('Probe at ' + width);
    const screen = await scan.boundingBox();
    assert.ok(Math.abs(screen.width - screen.height) < 1 && screen.width >= 120, 'Scan distorted at ' + width);
    assert.ok(await control('#labels').isVisible(), 'Anatomy control at ' + width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Wiki overflow at ' + width);
    assert.ok(await control('html').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Simulator overflow at ' + width);
    assert.ok(await map.isVisible());
    await tab('vitals');
    assert.ok(await control('#patient').isVisible());
    assert.ok(await control('#showFrontHeart').isVisible(), 'Front view at ' + width);
    await click('#rhythmButton');
    await checkFit('Rhythm picker at ' + width);
    await click('[data-value=sinus]');
    await tab('chest');
    for (const id of ['ptxR','ptxL','hemR','hemL','ten']) await check('#' + id);
    await checkFit('All chest injuries at ' + width);
    await tab('lungs');
    for (const id of ['blast','ards','asp','ovl']) await check('#' + id);
    await checkFit('All lung conditions at ' + width);
    await tab('tubePanel');
    await check('#tube');
    await check('#tubeRight');
    await checkFit('Tube controls at ' + width);
    await click('#reset');
  }
  await click('#help');
  while (true) {
    await checkFit('Guide page');
    if (await control('.guide-pages button:last-child').isDisabled()) break;
    await click('.guide-pages button:last-child');
  }
  assert.ok(await control('#guide footer').isVisible());
  await click('.guide-pages button:first-child');
  await click('#close');
  await click('#more');
  assert.equal(await value('#psi'), '15');
  // A direct phone link must load the simulator without a prior desktop visit.
  await page.close();
  const phone = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
  phone.setDefaultTimeout(8000);
  phone.on('pageerror', error => errors.push(error.message));
  await phone.goto(docs.href + '#efast');
  const touch = phone.frameLocator(selector);
  const chest = touch.locator('#map');
  await chest.waitFor();
  await touch.locator('#startup').waitFor({state:'hidden'});
  assert.ok(await touch.locator('.hint .wheel').isHidden());
  assert.equal(await touch.locator('#status').textContent(), 'Frozen');
  const size = await chest.boundingBox();
  await chest.tap({position:{x:size.width*.65, y:size.height*.41}});
  await touch.locator('#where').filter({hasText:/Left/}).waitFor();
  await touch.locator('#more').tap();
  assert.equal(await touch.locator('#psi').inputValue(), '15');
  await touch.locator('#help').tap();
  await touch.locator('#guide[open]').waitFor();
  await touch.locator('#close').tap();
  assert.ok(await touch.locator('#guide').isHidden());
  await phone.goto(docs.href + '#efast-controls');
  await phone.locator('#efast-controls').waitFor();
  assert.ok(await phone.locator(selector).isHidden());
  await phone.locator('.zone-tabs a[href="#efast"]').tap();
  await chest.waitFor();
  assert.equal(await touch.locator('#psi').inputValue(), '15');
  await touch.locator('[data-tab=vitals]').tap();
  await touch.locator('#showFrontHeart').tap();
  await touch.locator('#finding').filter({hasText:'Parasternal heart'}).waitFor({state:'attached'});
  assert.match(await touch.locator('#where').textContent(), /Left intercostal space 5/);
  assert.equal(await touch.locator('#psi').inputValue(), '90');
  await touch.locator('#labels').tap();
  await touch.locator(ventricle).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('Full eFAST simulator, scan map, controls, rhythm, injuries, airway, guide and responsive layout passed.');
} finally {
  await browser.close();
}
