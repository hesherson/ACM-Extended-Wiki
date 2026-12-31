import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { revealSection, selectMedication } from './reader.mjs';

const root = resolve(import.meta.dirname, '..');
const photoSizes = new Map(Object.values(JSON.parse(readFileSync(resolve(root,'src/menu-photos.json'),'utf8')))
  .filter(photo => photo.frame).map(photo => [photo.path, photo.frame]));
const htmlPages = readdirSync(root + '/docs').filter(file => file.endsWith('.html'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const errors = [];
const monitor = page => page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
async function visit(page, file) {
  const url = pathToFileURL(root + '/docs/' + file);
  if (file === 'index.html') url.hash = 'home';
  await page.goto(url.href);
  if (file === 'index.html') assert(await page.locator('main.page-index .question-box').isVisible());
}
const stage = page => page.locator('[data-slide-select]').inputValue();
const visibleStages = page => page.locator('[data-slide]:visible').count();

async function checkInheritedTermColor(term) {
  const style = await term.evaluate(element => {
    const own = getComputedStyle(element);
    const parent = getComputedStyle(element.parentElement);
    return {
      color: own.color, parentColor: parent.color, background: own.backgroundColor,
      border: own.borderTopColor, borderWidth: own.borderTopWidth, borderStyle: own.borderTopStyle,
      outline: own.outlineStyle
    };
  });
  assert.equal(style.color, style.parentColor, 'Glossary text must inherit the surrounding text color');
  assert.deepEqual(await term.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.textDecorationLine,style.textDecorationStyle,style.textDecorationThickness];
  }), ['underline','dotted','1px']);
  const dotOpacity = await term.evaluate(el => {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.fillStyle = getComputedStyle(el).textDecorationColor;
    ctx.fillRect(0, 0, 1, 1);
    return ctx.getImageData(0, 0, 1, 1).data[3] / 255;
  });
  assert(Math.abs(dotOpacity - .66) < .01, 'Use the ACME contrast setting for resting dots');
  assert.equal(style.borderWidth, '1px');
  assert.equal(style.borderStyle, 'solid');
  const borderAlpha = Number(style.border.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/)?.[1] ?? 1);
  assert(borderAlpha <= 0.3, 'Glossary outline must remain subtle: ' + style.border);
  assert.equal(style.outline, 'none', 'Resting glossary term must not have an additional outline');
}

async function checkChartPointer(figure, { x = 0.5, y = 0.5 } = {}) {
  await revealSection(figure);
  await figure.evaluate(element => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
  });
  const svg = figure.locator('svg.chart-interactive').first();
  await svg.scrollIntoViewIfNeeded();
  const readout = figure.locator('.chart-readout');
  assert.equal(await readout.count(), 1, 'Each graph needs an accessible stat readout');
  await svg.evaluate((element, point) => {
    const bounds = element.getBoundingClientRect();
    element.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: bounds.left + bounds.width * point.x,
      clientY: bounds.top + bounds.height * point.y, pointerType: 'mouse'
    }));
  }, { x, y });
  const dots = svg.locator('.chart-cursor circle');
  assert(await dots.count() > 0, 'A hover point must appear on the graph');
  assert(await dots.first().evaluate(element => {
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
  }), 'Graph hover point must be visible');
  assert((await readout.textContent()).trim().length > 0, 'Graph readout cannot be empty');
}

try {
  assert.equal(htmlPages.length, 45, 'Expected the complete 45 page build');
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.addInitScript(() => { if (window.top === window) localStorage.setItem('pillarStats', '1'); });
  monitor(page);
  const overflow = [];
  const screenshots = new Set();
  for (const width of [390, 1905, 5120]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const file of htmlPages) {
      await visit(page, file);
      if (width === 390) {
        assert(await page.evaluate(async () => {
          await document.fonts.ready;
          const title = getComputedStyle(document.querySelector('h1'));
          return title.fontFamily.startsWith('Barlow') && title.fontWeight === '800'
            && document.fonts.check('800 36px Barlow')
            && document.fonts.check('700 36px Roboto');
        }), file + ': check the Barlow Extra Bold title and offline body font');
        for (const photo of await page.locator('a.shot-view').all()) {
          await revealSection(photo);
          // Procedure fixes keep their own photos inside the folded help.
          const help = photo.locator('xpath=ancestor::details[not(@open)]/summary');
          if (await help.count()) await help.first().click();
          await photo.click();
          const size = await page.locator('.photo-dialog[open] img').evaluate(async img => {
            await img.decode();
            return [img.naturalWidth, img.naturalHeight];
          });
          assert.deepEqual(size, photoSizes.get(await photo.getAttribute('href')) || [1920, 1080]);
          await page.keyboard.press('Escape');
          assert(await photo.evaluate(el => document.activeElement === el));
          screenshots.add(await photo.getAttribute('href'));
        }
      }
      const sections = await page.locator('main:has(.lesson-next) .sec').all();
      for (const section of sections.length ? sections : [null]) {
        if (section) await revealSection(section);
        const size = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: innerWidth }));
        if (size.page > size.viewport + 1) overflow.push({ file:page.url(), width, scrollWidth: size.page });
      }
    }
    await visit(page, 'access.html');
    await revealSection(page.locator('[data-slideshow]'));
    for (const sequence of ['1', '2']) {
      await page.locator('[data-slide-select]').selectOption(sequence);
      const clippedFrames = await page.locator('[data-slide].slide-active [data-motion-frame]').evaluateAll(elements => elements.flatMap(element => {
        const image = element.getBoundingClientRect();
        const art = element.closest('.iv-art').getBoundingClientRect();
        const fits = image.left >= art.left - 1 && image.right <= art.right + 1 && image.top >= art.top - 1 && image.bottom <= art.bottom + 1;
        return fits ? [] : [{ frame: element.dataset.motionFrame, image: image.toJSON(), art: art.toJSON() }];
      }));
      assert.deepEqual(clippedFrames, [], 'Catheter sequence ' + sequence + ' must fit its illustration box at ' + width + 'px');
    }
    console.log('Checked all ' + htmlPages.length + ' pages and both catheter sequence bounds at ' + width + 'px');
  }
  assert.deepEqual(overflow, [], 'Pages must not overflow horizontally: ' + JSON.stringify(overflow));

  await page.setViewportSize({ width: 1905, height: 1000 });
  await visit(page, 'medications.html');
  for (const file of readdirSync(root+'/docs/img/game').filter(f=>f.endsWith('.webp'))) {
    assert(screenshots.has('img/game/'+file), 'Missing full size procedure photo '+file);
  }
  assert([...screenshots].filter(path=>path.startsWith('img/menus/')).length >= 38,
    'The B455 closeups must open the original game capture');
  assert.equal(await page.locator('.drug').count(), 32);
  assert.equal(await page.locator('.med-vial').count(), 32);
  assert.equal(await page.locator('#q').getAttribute('placeholder'), 'Search the wiki');
  assert.equal(await page.locator('h1').evaluate(element => getComputedStyle(element).color), 'rgb(255, 255, 255)');
  const first = page.locator('#d-paracetamol');
  assert(await first.isVisible(), 'Acetaminophen should be selected initially');
  await checkChartPointer(first.locator('figure.med-curve').first());
  const amiodarone = await selectMedication(page, 'd-amiodarone');
  await checkInheritedTermColor(amiodarone.locator('.gl:visible').first());

  await visit(page, 'access.html');
  await revealSection(page.locator('[data-slideshow]'));
  assert.equal(await page.locator('[data-slide]').count(), 6);
  assert.deepEqual(await page.locator('[data-motion-frame]').evaluateAll(elements => elements.map(element => element.dataset.motionFrame)), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
  assert.equal(await page.locator('[data-slide]').filter({ has: page.locator('[data-motion-frame]') }).count(), 2);
  assert(!/%/.test(await page.locator('[data-slide-select]').textContent()), 'Threading must be one sequence, without separate percentage stages');
  assert(await page.locator('[data-slide]').evaluateAll(elements => elements.every(element => element.dataset.duration === '7000')));
  assert.equal(await page.locator('.slideshow-progress').getAttribute('aria-hidden'), 'true', 'Progress must not announce every frame');
  assert.equal(await visibleStages(page), 1);
  assert.equal(await page.locator('[data-slide-play]').textContent(), 'Play slideshow', 'Reduced-motion preference should start paused');
  assert.equal(await page.locator('[data-slide-play]').getAttribute('aria-pressed'), 'false');
  assert(!/\bLINE\b|connect.{0,20}line|line.{0,20}connect/i.test(await page.locator('[data-slide]').last().textContent()), 'Final catheter description must omit LINE instructions');
  await page.locator('[data-slide-select]').selectOption('4');
  assert((await page.locator('[data-slide-status]').textContent()).includes('Stage 5 of 6'));
  await page.locator('[data-slide-next]').click();
  assert.equal(await stage(page), '5');
  await page.locator('[data-slide-next]').click();
  assert.equal(await stage(page), '0', 'Next wraps from the last stage');
  await page.locator('[data-slide-prev]').click();
  assert.equal(await stage(page), '5', 'Previous wraps from the first stage');
  await page.locator('[data-slideshow]').focus();
  await page.keyboard.press('Home');
  assert.equal(await stage(page), '0');
  await page.keyboard.press('ArrowRight');
  assert.equal(await stage(page), '1');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await stage(page), '0');
  await page.keyboard.press('End');
  assert.equal(await stage(page), '5');
  await page.locator('[data-slide-all]').click();
  assert.equal(await visibleStages(page), 6);
  assert(await page.locator('[data-slide-prev]').isDisabled());
  assert(await page.locator('[data-slide-next]').isDisabled());
  assert(await page.locator('[data-slide-play]').isDisabled());
  for (const image of await page.locator('[data-slide] img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(element => element.decode());
  }
  await page.locator('[data-slide-all]').click();
  assert.equal(await visibleStages(page), 1);
  assert.equal(await stage(page), '5', 'Show-all should preserve the chosen stage');
  const slider = page.locator('#iv-frame');
  await slider.press('Home');
  for (let n = 0; n < 15; n++) {
    if (n) await slider.press('ArrowRight');
    assert.equal(await page.locator('#iv-position').textContent(), (n + 1) + ' / 15');
    const image = page.locator('[data-slide].slide-active img:not([data-motion-frame]),[data-slide].slide-active img.frame-active');
    assert((await image.getAttribute('src')).includes('_frame_' + String(n).padStart(2, '0') + '_'));
    assert.equal(await page.locator('[data-slide-play]').getAttribute('aria-pressed'), 'false');
  }
  assert.equal(await page.locator('.access-flow .flow-stage').count(), 3);
  assert.equal(await page.locator('.gauge-card').count(), 4);
  const capacity = page.locator('figure').filter({ has: page.locator('#gauge-title') });
  await revealSection(capacity);
  await capacity.locator('.chart-inspector select').selectOption('0');
  assert.match(await capacity.locator('.chart-readout').textContent(), /375 mL\/min/);
  await checkChartPointer(capacity, { x: 0.55, y: 0.82 });
  assert.match(await capacity.locator('.chart-readout').textContent(), /(?:FAST1|EZ) IO/);

  await visit(page, 'fluids.html');
  const conversion = page.locator('figure').filter({ has: page.locator('#fluid-graph-title') });
  await revealSection(conversion);
  await conversion.locator('.chart-inspector input').fill('5');
  await conversion.locator('.chart-inspector input').dispatchEvent('input');
  assert.match(await conversion.locator('.chart-readout').textContent(), /Plasma: 900 mL/);
  assert.match(await conversion.locator('.chart-readout').textContent(), /Saline: 210 mL/);
  await checkChartPointer(conversion);

  await visit(page, 'ventilator.html');
  assert.equal(await page.locator('.vent-scenarios > .icard').count(), 6);
  for (const card of await page.locator('.vent-scenarios > .icard').all()) {
    assert(await card.locator('.sgrid .s').count() >= 4, 'Each ventilator card should show its setting grid');
    const notes = await card.locator('p.treat').allTextContents();
    assert.equal(notes.length, 2, 'Each preset needs a reason and a reassessment cue');
    assert(notes.every(note => note.trim().length >= 20));
  }
  const pressure = page.locator('figure').filter({ has: page.locator('svg.wavefig') });
  await checkChartPointer(pressure);
  assert.match(await pressure.locator('.chart-readout').textContent(), /not to scale/);

  await visit(page, 'airway.html');
  assert.equal(await page.locator('.sound-grid audio').count(), 3);
  assert.equal(await page.locator('.sound-grid audio source').count(), 3);
  for (const audio of await page.locator('.sound-grid audio').all()) {
    await revealSection(audio);
    assert.equal(await audio.getAttribute('autoplay'), null, 'Sound playback must be user controlled');
    assert.equal(await audio.getAttribute('controls'), '');
    assert(await audio.getAttribute('aria-label'), 'Every sound needs a meaningful accessible name');
    await audio.evaluate(element => new Promise((resolve, reject) => {
      element.addEventListener('loadedmetadata', () => resolve(), { once: true });
      element.addEventListener('error', () => reject(new Error('Audio could not load: ' + element.currentSrc)), { once: true });
      element.load();
    }));
  }
  console.log('Reduced-motion layout, terms, controls, readouts, six ventilator cards and three audio clips passed');

  const motion = await browser.newPage({ reducedMotion: 'no-preference', viewport: { width: 1905, height: 1000 } });
  monitor(motion);
  const clockStart = new Date('2026-09-14T12:00:00Z');
  await motion.clock.install({ time: clockStart });
  await motion.clock.pauseAt(new Date(clockStart.getTime() + 1000));
  await visit(motion, 'access.html');
  await revealSection(motion.locator('[data-slideshow]'));
  await motion.clock.runFor(32); // Let fragment navigation finish before positioning the demo.
  await motion.locator('[data-slideshow]').scrollIntoViewIfNeeded();
  await motion.locator('[data-slideshow].slideshow-running').waitFor({ state: 'visible' });
  assert(await motion.locator('[data-slideshow]').evaluate(element => element.classList.contains('slideshow-running')));
  await motion.locator('[data-slideshow]').focus();
  await motion.keyboard.press('Home');
  const progress = () => motion.locator('[data-slide-progress]').evaluate(element =>
    Number(element.style.transform.match(/scaleX\(([^)]+)\)/)[1]));
  const activeFrame = () => motion.locator('[data-slide].slide-active [data-motion-frame].frame-active').getAttribute('data-motion-frame');
  assert.equal(await motion.locator('[data-slide-play]').textContent(), 'Pause slideshow');
  assert.equal(await progress(), 0);
  await motion.clock.runFor(6900);
  assert.equal(await stage(motion), '0', 'A scene should remain for its seven-second dwell');
  assert(await progress() > 0.98 && await progress() < 1, 'Progress should reach the end of the same seven-second clock');
  await motion.clock.runFor(150); // Allow animation-frame scheduling after seven seconds.
  assert.equal(await stage(motion), '1', 'Slideshow must advance automatically after seven seconds');
  assert(await progress() < 0.01, 'Automatic advance must reset the progress line');
  assert.equal(await motion.locator('[data-slide].slide-leaving:visible').count(), 1, 'Outgoing scene should remain during the fade');
  assert.equal(await visibleStages(motion), 2);
  assert.equal(await motion.locator('[data-slide].slide-active').evaluate(element => getComputedStyle(element).transitionProperty), 'opacity');
  await motion.clock.runFor(330);
  assert.equal(await visibleStages(motion), 1, 'Outgoing scene should hide after its fade');

  // The six insertion frames form one fast, lightly crossfaded motion.
  await motion.locator('[data-slide-select]').selectOption('1');
  assert.equal(await progress(), 0, 'Selecting a scene starts a fresh dwell');
  assert.equal(await activeFrame(), '1');
  assert.equal(await motion.locator('[data-motion-frame]').first().evaluate(element => getComputedStyle(element).transitionDuration), '0.1s');
  await motion.clock.runFor(260);
  for (const frame of ['2', '3', '4', '5', '6']) {
    assert.equal(await activeFrame(), frame);
    if (frame !== '6') await motion.clock.runFor(220);
  }
  await motion.clock.runFor(800);
  assert.equal(await activeFrame(), '6', 'Insertion endpoint should hold briefly');
  await motion.clock.runFor(100);
  assert.equal(await activeFrame(), '1', 'Insertion should loop after its endpoint hold');

  // Threading frames belong to a second continuous group, not percentage scenes.
  await motion.locator('[data-slide-next]').click();
  assert.equal(await stage(motion), '2');
  assert.equal(await progress(), 0, 'Manual arrows reset the dwell and progress line');
  assert.equal(await activeFrame(), '7');
  await motion.clock.runFor(260);
  for (const frame of ['8', '9', '10', '11']) {
    assert.equal(await activeFrame(), frame);
    if (frame !== '11') await motion.clock.runFor(220);
  }
  await motion.clock.runFor(800);
  assert.equal(await activeFrame(), '11', 'Threading endpoint should hold briefly');
  await motion.clock.runFor(100);
  assert.equal(await activeFrame(), '7', 'Threading should loop after its endpoint hold');

  // Pause preserves elapsed time and the current motion frame.
  await motion.locator('[data-slide-play]').click();
  assert.equal(await motion.locator('[data-slide-play]').textContent(), 'Play slideshow');
  const pausedProgress = await progress();
  const pausedFrame = await activeFrame();
  await motion.clock.runFor(15000);
  assert.equal(await stage(motion), '2', 'Pause must stop automatic navigation');
  assert.equal(await progress(), pausedProgress, 'Pause must preserve elapsed dwell');
  assert.equal(await activeFrame(), pausedFrame, 'Pause must preserve the current catheter frame');
  await motion.locator('[data-slide-play]').click();
  const remaining = 7000 * (1 - pausedProgress);
  await motion.clock.runFor(Math.floor(remaining) - 60);
  assert.equal(await stage(motion), '2', 'Resume must finish the original remaining dwell');
  await motion.clock.runFor(90);
  assert.equal(await stage(motion), '3', 'Resume advances after the remaining time, without restarting the dwell');
  await motion.locator('[data-slide-play]').click();
  await motion.locator('[data-slide-prev]').click();
  assert.equal(await stage(motion), '2', 'Manual arrows must remain available while paused');
  assert.equal(await progress(), 0);
  await motion.locator('[data-slide-play]').click();
  await motion.clock.runFor(1800);

  // Leaving the guide or hiding its document must pause rather than reset time.
  // A short screen allows the demo to leave the viewport within one section.
  await motion.setViewportSize({width:1905,height:320});
  await motion.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await motion.locator('[data-slideshow].slideshow-running').waitFor({ state: 'detached' });
  assert(await motion.locator('[data-slideshow]').evaluate(element => !element.classList.contains('slideshow-running')));
  const awayProgress = await progress();
  const awayFrame = await activeFrame();
  await motion.clock.runFor(9000);
  assert.equal(await progress(), awayProgress, 'Offscreen guide must preserve elapsed time');
  assert.equal(await activeFrame(), awayFrame);
  assert.equal(await stage(motion), '2');
  await revealSection(motion.locator('main .sec').last());
  await motion.clock.runFor(1000);
  assert.equal(await progress(), awayProgress, 'Visiting another section must keep the slideshow paused');
  await motion.setViewportSize({width:1905,height:1000});
  await revealSection(motion.locator('[data-slideshow]'));
  await motion.clock.runFor(32); // Let fragment navigation finish before positioning the demo.
  await motion.locator('[data-slideshow]').scrollIntoViewIfNeeded();
  await motion.locator('[data-slideshow].slideshow-running').waitFor({ state: 'visible' });
  await motion.clock.runFor(300);
  assert(await progress() > awayProgress, 'Returning onscreen must resume from the saved progress');
  await motion.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenProgress = await progress();
  await motion.clock.runFor(9000);
  assert.equal(await progress(), hiddenProgress, 'Hidden document must preserve elapsed time');
  await motion.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await motion.clock.runFor(300);
  assert(await progress() > hiddenProgress);
  await motion.locator('[data-slide-all]').click();
  await motion.clock.runFor(15000);
  assert.equal(await visibleStages(motion), 6, 'Show-all must stop timed navigation');
  assert.equal(await motion.locator('.slideshow-progress').evaluate(element => getComputedStyle(element).visibility), 'hidden');
  console.log('Seven-second dwell, synchronized progress, both fast catheter sequences, crossfades, manual reset and preserved pause time passed');
  await visit(motion, 'medications.html');
  const drug = await selectMedication(motion, 'd-amiodarone');
  // Advance the paused browser to the frame that reveals the selected anchor.
  await motion.clock.runFor(16);
  const hoverTerm = drug.locator('.gl:visible').first();
  await hoverTerm.hover();
  assert.deepEqual(await hoverTerm.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.textDecorationStyle,style.textDecorationThickness,style.color,style.textDecorationColor === style.color];
  }), ['solid','2px','rgb(132, 212, 255)',true]);
  await motion.clock.runFor(800);
  assert(await motion.locator('#glpop').isHidden(), 'Definition should wait for the hover dwell');
  assert(await hoverTerm.evaluate(element => element.classList.contains('arming')));
  await motion.clock.runFor(400);
  assert(await motion.locator('#glpop').isVisible(), 'Definition should appear after the short hover dwell');
  assert.equal(await motion.locator('.glpop-in').evaluate(element => getComputedStyle(element).transitionDuration), '0.12s, 0.12s');
  await motion.locator('.glpop-x').click();
  await motion.clock.runFor(130);
  assert(await motion.locator('#glpop').isHidden());
  console.log('Glossary underline dwell and brief popup fade passed');

  const nojs = await browser.newPage({ javaScriptEnabled: false });
  await visit(nojs, 'access.html');
  assert.equal(await nojs.locator('[data-slide]:visible').count(), 6);
  assert.equal(await nojs.locator('[data-slide-controls]:visible').count(), 0);
  console.log('No-JavaScript fallback: all six stages remain readable');
  assert.deepEqual(errors, [], 'Browser JavaScript errors');
} finally {
  await browser.close();
}
