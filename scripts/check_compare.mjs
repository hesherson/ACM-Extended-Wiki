import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { checkGuideLayout } from './reader.mjs';

const root = resolve(import.meta.dirname, '..');
const files = (await readdir(resolve(root, 'docs'))).filter(file => file.endsWith('.html')).sort();
const medications = pathToFileURL(resolve(root, 'docs/medications.html')).href;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const errors = [];

async function checkTopicMotion() {
  const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
  await page.goto(new URL('warming.html',medications).href);
  await page.evaluate(() => document.fonts.ready);
  const topic = page.locator('.library .nav-topic:has(#page-warming) > summary');
  const measure = () => topic.evaluate(async row => {
    const label = row.querySelector('.topic-label');
    await Promise.all(label.getAnimations().map(animation => animation.finished));
    const {top,height} = row.getBoundingClientRect(), {x,y} = label.getBoundingClientRect();
    const style = getComputedStyle(label);
    const i = style.transitionProperty.split(', ').indexOf('transform');
    const easing = style.transitionTimingFunction.split(/, (?=[a-z])/)[i];
    return {bounds:[top,height,y],x,easing,duration:parseFloat(style.transitionDuration.split(', ')[i])};
  });
  await topic.click();
  await page.mouse.move(600,100);
  const rest = await measure();
  await topic.hover();
  const hover = await measure();
  assert.equal(hover.x-rest.x,4,'Shift just the label on hover');
  assert([rest,hover].every(step => step.easing && step.easing !== 'linear'),'Ease the shift in both directions');
  assert(rest.duration > hover.duration && hover.duration > 0,'Ease back more slowly than the hover shift');
  await page.mouse.move(600,100);
  assert.deepEqual(await measure(),rest,'Return to the same position after hover');
  await topic.click();
  await page.mouse.move(600,100);
  const open = await measure();
  assert.deepEqual(open.bounds,rest.bounds,'Opening Hypothermia must preserve row height and label baseline');
  assert.equal(open.x,hover.x,'Keep the expanded label offset after the pointer leaves');
  const marker = page.locator('.library .tree-end');
  await marker.waitFor({state:'visible'});
  assert(await marker.evaluate(dot => {
    const row = dot.parentElement, box = row.getBoundingClientRect(), tip = dot.getBoundingClientRect();
    const end = box.left + parseFloat(getComputedStyle(row,'::after').width);
    return row.matches('a.on') && Math.abs(tip.left+tip.width/2-end)<1 && Math.abs(tip.top+tip.height/2-(box.top+box.height/2))<1;
  }),'One dot must end the active branch at the selected row');
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:844});
    await page.goto(new URL('physics.html#dalton',medications).href);
    await page.evaluate(()=>document.fonts.ready);
    for (const tree of ['.library','#sbList']) {
      if (width===390) await page.locator(tree==='.library' ? '#navBtn' : '#sbNow').click();
      const last = page.locator(tree+' a[href="#dalton"]');
      await last.waitFor({state:'visible',timeout:5000});
      assert(await last.evaluate(row=>{
        const stroke = getComputedStyle(row,'::after');
        const end = parseFloat(stroke.height);
        const above = row.previousElementSibling;
        return row.matches('.on,.part-current') && getComputedStyle(row).boxShadow==='none' &&
          Math.abs(end-row.getBoundingClientRect().height/2-1)<1 &&
          Math.abs(parseFloat(getComputedStyle(above,'::after').height)-above.getBoundingClientRect().height)<1;
      }),tree+' ends at the last elbow and runs through earlier rows');
      if (width===390) await page.keyboard.press('Escape');
    }
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(new URL('monitors.html#part-connect-tempus-ls-defibrillator',medications).href);
  await page.locator('#navBtn').click();
  await page.locator('.library .part-item.on > .tree-end').waitFor({state:'visible',timeout:5000});
  await page.close();
}

async function checkTopicPositions() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1300 }, reducedMotion: 'no-preference' });
  page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
  await page.goto(new URL('ventilator.html', medications).href);
  await page.evaluate(() => document.fonts.ready);
  await checkGuideLayout(page);
  // First measure with a short outline, then expand it to force a scrollbar.
  await page.locator('.side .library .nav-topic[open]').evaluateAll(groups => groups.forEach(g => g.open = false));
  await page.locator('#sbList .nav-topic:not(:first-of-type)').evaluateAll(groups => groups.forEach(g => g.open = false));
  // Only the outlines affect this measurement. The page can keep other
  // animations paused while its device is out of view.
  await page.waitForFunction(() => [...document.querySelectorAll('.side .library, #sbList')].every(tree =>
    tree.getAnimations({subtree:true}).every(a => a.effect.getTiming().iterations === Infinity ||
      (!a.pending && a.playState !== 'running'))),null,{timeout:5000});
  const positions = [];
  for (const selector of ['.side .library', '#sbList']) {
    const panel = page.locator(selector);
    const summary = panel.locator('.nav-topic > summary').first();
    const measure = () => summary.evaluate(async item => {
      await Promise.all(item.getAnimations({ subtree: true }).map(animation => animation.finished));
      const style = getComputedStyle(item);
      const arrow = getComputedStyle(item, '::after');
      const number = getComputedStyle(item, '::before');
      return {
        arrow: item.getBoundingClientRect().left + parseFloat(arrow.left) + parseFloat(arrow.width) / 2,
        number: item.closest('#sbList') ? item.getBoundingClientRect().left + parseFloat(number.left) : null,
        label: item.querySelector('.topic-label').getBoundingClientRect().left,
        background: style.backgroundColor
      };
    });
    assert(await panel.evaluate(el => el.scrollHeight <= el.clientHeight + 1), selector + ': expected space before expansion');
    const rest = await measure();
    assert(rest.arrow < rest.label, selector + ': topic arrow must precede its label');
    if (rest.number !== null) assert(rest.arrow < rest.number && rest.number < rest.label, 'Keep chapter numbers between arrow and label');
    for (const action of ['hover', 'keyboard']) {
      if (action === 'hover') await summary.hover();
      else {
        await page.mouse.move(0, 0);
        await page.keyboard.press('Tab');
        await summary.focus();
      }
      const active = await measure();
      assert(active.label > rest.label && active.label <= rest.label + 6, selector + ': subtle label shift on ' + action);
      assert.notEqual(active.background, rest.background, selector + ': highlight on ' + action);
      assert.equal(active.arrow, rest.arrow, selector + ': arrow moved on ' + action);
    }
    positions.push({ panel, measure, rest });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.nav-topic').evaluateAll(groups => groups.forEach(group => { group.open = true; }));
  // Use a short window so even the compact outline needs its scrollbar.
  await page.setViewportSize({ width: 1440, height: 480 });
  for (const { panel, measure, rest } of positions) {
    assert(await panel.evaluate(el => el.scrollHeight > el.clientHeight), 'Expected a scrollable navigation column');
    const expanded = await measure();
    assert.equal(expanded.arrow, rest.arrow, 'A scrollbar must not move the topic arrows');
    assert.equal(expanded.label, rest.label, 'Reduced motion keeps topic text still');
  }
  await page.setViewportSize({ width: 320, height: 650 });
  const toggle = page.locator('#sbNow');
  await toggle.waitFor({ state: 'visible' });
  for (const expanded of [false, true]) {
    if (expanded) await toggle.click();
    const arrow = await toggle.locator('.sb-caret').boundingBox();
    const title = await toggle.locator('.sb-cur').boundingBox();
    assert(title.width > 0 && await toggle.locator('.sb-lab').textContent(), 'Keep the title and accessible Contents label');
    assert(arrow.x + arrow.width <= title.x, 'Compact contents arrow must stay to the left');
  }
  // Changing the viewport or expanding the outline must keep the selected
  // lesson isolated without removing links to the rest of the guide.
  await checkGuideLayout(page);
  await page.close();
}

async function checkNavigation(page, width) {
  const mobile = width < 820;
  const side = page.locator('.side');
  const toggle = page.locator('#navBtn');
  const links = side.locator('.nav .guide-row a');
  assert.equal(await toggle.isVisible(), mobile, 'Navigation breakpoint at ' + width);
  if (mobile) {
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  }
  assert(await side.locator('#q').isVisible(), 'Search belongs in the sidebar');
  assert(await side.locator('.shortcuts a[href="medications.html"]').isVisible());
  const groups = side.locator('.nav .nav-topic');
  const targets = items => items.evaluateAll(links => links.map(a => a.getAttribute('href')).sort());
  const menu = side.locator('.shortcuts a, .nav .guide-row a');
  assert.deepEqual(await targets(menu), files, 'Each guide needs a single direct link in the sidebar');
  const topics = await groups.locator('summary .topic-label').allTextContents();
  assert.deepEqual(topics, ['Physics in ACME', 'Assessment', 'Bleeding', 'Airway', 'Breathing', 'Circulation',
    'Hypothermia', 'Head injuries', 'Monitoring', 'Vascular access', 'Fluids and blood',
    'Other injuries', 'Transport', 'Setup', 'Training'], 'Topic reading order');
  const guides = topic => targets(groups.filter({
    has:page.locator('summary').getByText(topic, {exact:true})
  }).locator('.guide-row a'));
  assert.deepEqual(await guides('Physics in ACME'), ['physics-flight.html', 'physics.html']);
  assert.deepEqual(await guides('Training'), ['debug.html', 'zeus.html']);
  assert.deepEqual(await guides('Airway'), ['airway.html']);
  assert.deepEqual(await guides('Bleeding'), ['bleeding.html', 'clotting.html']);
  const breathing = await guides('Breathing');
  for (const file of ['breathing.html', 'chest.html']) assert(breathing.includes(file), file + ' belongs under Breathing');
  assert.deepEqual(await targets(side.locator('.nav a:visible')), ['infusions.html'], 'One companion guide for medication cards');
  assert.deepEqual(await targets(page.locator('#sbList .med-views a')), ['infusions.html','medications.html']);
  await side.locator('.view-topics').click();
  const guideIndex = page.locator('dialog.guide-index[open]');
  assert.deepEqual(await guideIndex.locator('.guide-column h3').allTextContents(), ['Reference', ...topics]);
  assert.deepEqual(await targets(guideIndex.locator('a')), files, 'View all must list every page once');
  assert(await guideIndex.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.keyboard.press('Escape');
  await guideIndex.waitFor({ state:'hidden' });
  assert(await side.locator('.view-topics').isVisible());
  // A short window must still let a reader reach the last link of each group.
  const openGroups = side.locator('.nav .nav-topic[open]');
  for (const [i, group] of (await groups.all()).reverse().entries()) {
    await group.locator('summary').click();
    assert.equal(await openGroups.count(), i + 1, 'Opening a topic must leave earlier topics open');
    const visible = group.locator('a:visible');
    const count = await visible.count();
    assert(count > 0, 'A topic must reveal a guide');
    assert.equal(await group.locator('a[href="index.html#practice"]').count(), 0,
      'Open practice from the Zeus guide without routing Training back to Home');
    assert.equal(count, await group.locator('.guide-row a').count(),
      'Keep subtopics folded until their guide is expanded');
    assert(await visible.evaluateAll(items => items.every(el => {
      const style = getComputedStyle(el);
      const indent = parseFloat(style.textIndent);
      return indent < 0 && parseFloat(style.paddingLeft) + indent > 0;
    })), 'Child links need a hanging indent');
    const link = visible.last();
    await link.click({ trial: true });
    const box = await link.boundingBox();
    assert(box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1, 'Guide must scroll into view');
  }
  const airway = side.locator('.guide-branch:has(a[href="airway.html"])');
  const adjacent = side.locator('.guide-branch:has(a[href="bleeding.html"])');
  await airway.locator('.guide-row button').click();
  await adjacent.locator('.guide-row button').click();
  assert(await airway.locator('a[href="airway.html#endotracheal-tube-checks"]').isVisible());
  assert(await adjacent.locator('a[href="bleeding.html#direct-pressure-over-a-fracture"]').isVisible());
  for (const [file, anchor] of [['breathing','positive-pressure-and-circulation'], ['chest','needle-decompression']]) {
    const branch = side.locator('.guide-branch:has(.guide-row a[href="' + file + '.html"])');
    await branch.locator('.guide-row button').click();
    assert(await branch.locator('a[href="' + file + '.html#' + anchor + '"]').isVisible());
  }
  await groups.nth(1).locator('summary').click();
  assert.equal(await openGroups.count(), topics.length - 1, 'Close only the chosen topic');
  assert.equal(await groups.nth(1).evaluate(el => el.open), false);
  if (mobile) {
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await page.locator('#mSearch').click();
    await side.locator('#q:focus').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  } else {
    const box = await side.boundingBox();
    const title = await page.locator('#d-ketamine .dn').boundingBox();
    assert(box.x >= -1 && box.x + box.width <= title.x + 1, 'Desktop navigation must sit to the left of the guide');
    await page.keyboard.press('Escape');
    assert(await links.first().isVisible(), 'Desktop guides must stay open');
  }
}

async function chooseDrug(page, side, id) {
  await page.locator('button[data-compare-' + side + ']').click();
  const field = page.locator('#medPicker [role=combobox]');
  await field.fill(await page.locator('#' + id + ' .dn').textContent());
  await page.locator('#medPicker [role=option][data-drug="' + id + '"]').click();
  await field.waitFor({ state: 'hidden' });
}

async function checkCards(page, left, right) {
  const ids = right ? [left, right] : [left];
  const hash = '#' + ids.join('+');
  const context = hash + ' at ' + page.viewportSize().width + 'px';
  await page.waitForURL(url => url.hash === hash);
  const controls = right ? ['left', 'right'] : ['with'];
  // The URL changes before hashchange moves the existing comparison buttons.
  // Both must reach their own cards before checking either button's exclusions.
  const pickers = controls.map((key,index) =>
    page.locator('#' + ids[index] + ':not([hidden]) button[data-compare-' + key + ']'));
  await Promise.all(pickers.map(picker => picker.waitFor({ state:'visible' })));
  for (const [index, key] of controls.entries()) {
    const picker = pickers[index];
    if (right) assert.equal(await picker.getAttribute('value'), ids[index], context + ': ' + key + ' selector');
    const other = right ? ids[1 - index] : left;
    assert.equal(await picker.getAttribute('data-exclude'), other, context + ': exclude the other drug');
  }
  for (const id of ids) await page.locator('#' + id + ':not([hidden]) .dn').waitFor();
  const active = page.locator('.drug:not([hidden])');
  assert.deepEqual((await active.evaluateAll(cards => cards.map(c => c.id))).sort(), [...ids].sort(), context);
  assert.equal(await page.locator('.drug .dn:visible').count(), ids.length);
  assert.equal(await page.locator('.drug').count(), 32, 'Compare must reuse the medication cards');
  assert.equal(await page.locator('button[data-compare-close]').isVisible(), !!right);
  await page.evaluate(() => document.fonts.ready);
  const headers = await active.evaluateAll(cards => cards.map(card => {
    const frame = card.querySelector('.med-identity');
    const box = frame.getBoundingClientRect();
    const picture = frame.querySelector('.med-vial').getBoundingClientRect();
    const title = frame.querySelector('.dn').getBoundingClientRect();
    const select = card.querySelector('.drug-select').getBoundingClientRect();
    const control = card.querySelector('.med-add') || frame;
    return {
      art:picture.width, title:title.x-box.x, imageFirst:picture.right <= title.x,
      height:box.height, border:getComputedStyle(control === frame ? frame : control.querySelector('.drug-select')).borderTopStyle,
      triangle:getComputedStyle(control,'::after').clipPath,
      hit:select.width >= box.width - 3 && select.height >= box.height - 3
    };
  }));
  for (const header of headers) {
    assert(header.art > 0 && header.imageFirst,context + ': image must sit left of the drug name');
    assert.equal(header.border,'solid',context + ': selector border');
    assert.match(header.triangle,/^polygon/,context + ': selector triangle');
    if (right) assert(header.hit,context + ': entire comparison header must open the selector');
  }
  if (!right) return;
  assert.equal(headers[0].art,headers[1].art,context + ': equal image slots');
  assert.equal(headers[0].title,headers[1].title,context + ': names should start at the same offset');
  assert.equal(headers[0].height,headers[1].height,context + ': equal selector heights');

  // The pair can have different numbers of indications and routes. Compare
  // the starts of the common facts, including notes when both cards have them.
  const rows = ['.med-indications', '.med-briefs', '.med-effect', '.med-caution'];
  if (await active.locator('.med-related').count() === 2) rows.push('.med-related');
  const [a, b] = await page.evaluate(({ids,rows}) => ids.map(id => {
    const card = document.getElementById(id);
    return rows.map(selector => {
      const el = card.querySelector(selector);
      const rect = el.getBoundingClientRect();
      return { selector, left:rect.left, top:rect.top, right:rect.right,
        visible:rect.width > 0 && rect.height > 0 && !!el.innerText.trim() };
    });
  }), {ids,rows});
  for (const [i, section] of a.entries()) {
    const hint = context + ': ' + section.selector;
    assert(section.visible && b[i].visible, hint + ' needs both values');
    assert(Math.abs(section.top - b[i].top) <= 1, hint + ' sections must line up');
    assert(section.right <= b[i].left + 1, hint + ' left card must precede right card');
  }
  await checkFit(page, context);
}

async function checkInteraction(page, ...expected) {
  const status = page.locator('.compare-actions .pair-interaction[role=status]');
  const context = new URL(page.url()).hash;
  assert.equal(await status.isVisible(), expected.length > 0, context + ': show only applicable interactions');
  const effects = status.locator('.pair-effect');
  assert.deepEqual(await effects.allTextContents(), expected, context + ': keep only the selected pair’s effects');
  if (expected.length) {
    assert.equal(await status.locator('.pair-effect:visible').count(), expected.length);
    assert(await status.evaluate(el => {
      const box = el.getBoundingClientRect();
      const card = document.querySelector('.drug.compare-first').getBoundingClientRect();
      return box.top >= 0 && box.bottom <= Math.min(card.top + 1, innerHeight);
    }), context + ': show interactions above both cards without scrolling');
  }
}

async function checkFit(page, context) {
  const overflow = await page.evaluate(() => {
    const bad = document.documentElement.scrollWidth > innerWidth + 1 ? ['document'] : [];
    for (const el of document.querySelectorAll('.drug:not([hidden]) :is(.dn,.med-indications,.med-use,.med-dose-row,.med-amount,.med-brief,.med-timing),.pair-interaction,.pair-effect,[data-compare-left],[data-compare-right]')) {
      const box = el.getBoundingClientRect();
      if (box.width && (box.x < -1 || box.right > innerWidth + 1 || (el.clientWidth && el.scrollWidth > el.clientWidth + 2))) {
        bad.push(el.tagName + ' ' + el.className + ' ' + el.textContent.trim().slice(0, 25));
      }
    }
    return bad;
  });
  assert.deepEqual(overflow, [], context + ': comparison must fit without horizontal scrolling');
}

async function checkTiming(page, id) {
  await page.locator('#statsToggle').evaluate(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
  const timing = page.locator('#' + id + ' .med-timing');
  await timing.locator('summary').click();
  const plot = timing.locator('.med-curve').first();
  const input = plot.locator('input[type="number"]');
  // Both IV curves hold at full effect after their rounded peak sample.
  const plateau = Number(await plot.getAttribute('data-peak')) + 1;
  await input.fill(String(plateau));
  assert.match(await plot.locator('.chart-readout').textContent(), /Relative game effect:\s*100%/);
  assert(await plot.locator('.chart-cursor circle').first().isVisible());
  await input.press('Home');
  assert.equal(await input.inputValue(), '0');
  assert.match(await plot.locator('.chart-readout').textContent(), /Relative game effect:\s*0%/);
  await checkFit(page, id + ' timing at ' + page.viewportSize().width + 'px');
  await timing.locator('summary').click();
}

try {
  await checkTopicMotion();
  await checkTopicPositions();
  for (const width of [1440, 820, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 780 }, reducedMotion: 'reduce' });
    page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
    await page.goto(medications + '#d-ketamine');
    await checkCards(page, 'd-ketamine');
    await checkNavigation(page, width);
    await chooseDrug(page, 'with', 'd-morphine');
    await checkCards(page, 'd-ketamine', 'd-morphine');
    const sedation = 'Together they can deepen sedation and slow breathing.';
    await checkInteraction(page, sedation);
    assert.match(await page.locator('#d-ketamine .med-related').innerText(),/Opioids and midazolam/);
    assert.match(await page.locator('#d-morphine .med-related').innerText(),/Ketamine/);
    await checkTiming(page, 'd-ketamine');
    await checkTiming(page, 'd-morphine');
    await chooseDrug(page, 'left', 'd-norepinephrine');
    await checkCards(page, 'd-norepinephrine', 'd-morphine');
    await checkInteraction(page);
    await chooseDrug(page, 'right', 'd-ketamine');
    await checkCards(page, 'd-norepinephrine', 'd-ketamine');
    await page.goBack();
    await checkCards(page, 'd-norepinephrine', 'd-morphine');
    await page.goForward();
    await checkCards(page, 'd-norepinephrine', 'd-ketamine');
    await chooseDrug(page, 'left', 'd-morphine');
    await checkCards(page, 'd-morphine', 'd-ketamine');
    await checkInteraction(page, sedation);
    await page.reload();
    await checkCards(page, 'd-morphine', 'd-ketamine');
    await checkInteraction(page, sedation);
    await page.locator('button[data-compare-close]').click();
    await checkCards(page, 'd-morphine');
    await checkInteraction(page);

    // A syringe warning and a patient effect are independent game rules.
    const warning = 'Drawing both into the same syringe triggers a warning by default.';
    const reversal = 'Sugammadex reverses rocuronium paralysis according to dose. Sedation can persist.';
    await page.evaluate(() => { location.hash = 'd-rocuronium+d-sugammadex'; });
    await checkCards(page, 'd-rocuronium', 'd-sugammadex');
    await checkInteraction(page, reversal, warning);
    await page.getByRole('button', {name:'Swap', exact:true}).press('Enter');
    await checkCards(page, 'd-sugammadex', 'd-rocuronium');
    await checkInteraction(page, reversal, warning);
    await page.evaluate(() => { location.hash = 'd-sugammadex+d-ondansetron'; });
    await checkCards(page, 'd-sugammadex', 'd-ondansetron');
    await checkInteraction(page, warning);
    await page.evaluate(() => { location.hash = 'd-propofol+d-lidocaine'; });
    await checkCards(page, 'd-propofol', 'd-lidocaine');
    await checkInteraction(page);
    await page.goto(medications + '#d-esketamine+d-calcium-chloride');
    await checkCards(page, 'd-esketamine', 'd-calcium-chloride');
    await page.goto(medications + '#d-hypertonic-saline-3+d-mannitol');
    const saline = page.locator('#d-hypertonic-saline-3');
    await saline.locator('.med-briefs').waitFor();
    await checkCards(page, 'd-hypertonic-saline-3', 'd-mannitol');
    assert.match(await page.locator('#d-hypertonic-saline-3 .med-related').innerText(),/23.4% push[\s\S]+30mL[\s\S]+0.96mmHg/i);
    const mannitol = page.locator('#d-mannitol');
    assert.match(await mannitol.locator('.med-related').innerText(),/20% push[\s\S]+250mL/i);
    assert.match(await mannitol.locator('.med-effect').innerText(),/0\.8mmHg/);
    await mannitol.locator('.med-mode button:last-child').click();
    assert(await mannitol.locator('.med-briefs').isVisible());
    assert.match(await mannitol.locator('.med-effect').innerText(),/up to 8mmHg/);
    assert.equal(await mannitol.locator('.med-related').isVisible(),false);
    assert.equal(await mannitol.locator('.iv-recipe').innerText(),'100g/500mL');
    assert.equal(await mannitol.locator('.iv-product b').first().textContent(),'100g/500mL');
    assert.equal(await mannitol.locator('.iv-rate').textContent(),'10mL/min');
    await page.goto(medications + '#d-paracetamol+d-norepinephrine');
    await checkCards(page, 'd-paracetamol', 'd-norepinephrine');
    for (const name of await page.locator('.drug:not([hidden]) .dn').all()) {
      assert(await name.evaluate(el => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))),
        'Keep the longest drug names intact at ' + width + 'px');
    }
    await page.emulateMedia({media:'print'});
    const printRow = page.locator('#d-norepinephrine .med-dose-row').first();
    assert(await printRow.evaluate(el => {
      const [route, dose, peak] = [...el.children].map(node => node.getBoundingClientRect());
      return route.width > 0 && route.right < dose.left && dose.right < peak.left;
    }), 'Print route, dose and peak in separate columns');
    await page.emulateMedia({media:'screen'});
    await page.goto(medications + '#d-paracetamol');
    await checkCards(page, 'd-paracetamol');
    assert.equal(await page.locator('#d-paracetamol .dn').textContent(), 'Acetaminophen');
    await page.close();
    console.log('Passed medication comparison, timing charts, history and navigation at ' + width + 'px');
  }
  assert.deepEqual(errors, [], 'No browser errors during comparison');
} finally {
  await browser.close();
}
