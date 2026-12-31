import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { checkGuideLayout } from './reader.mjs';

const docs = pathToFileURL(resolve(import.meta.dirname, '../docs/index.html'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
const errors = [];

const ivLessons = {
  access:['gauge-selection', 'what-changes-actual-flow', 'pressure-and-site-difficulty',
    'iv-catheter-slideshow', 'ej-access', 'field-iv', 'io-access'],
  drip:['choose-fluids', 'pfc-and-tfc', 'drip-calculator', 'fluid-loss-at-a-compromised-site'],
  blood:['choose-blood', 'cold-chain'],
  infusions:['slow-and-incremental-medication-pushes', 'body-map', 'preparing-and-flushing-medication',
    'medication-mixtures-and-preparation', 'infusion-rates', 'infusion-dose-ranges', 'full-infusion-list',
    'medications-without-infusion-support']
};

async function checkIVLessons(page, guide, hash = '') {
  await page.goto(new URL(guide + '.html' + hash, docs).href);
  await checkGuideLayout(page);
  const anchors = new Set(Object.values(ivLessons).flat());
  const outline = await page.locator('#sbList a[data-a]').evaluateAll(links => links.map(a => a.dataset.a));
  assert.deepEqual(outline.filter(id => anchors.has(id)), ivLessons[guide], guide + ': keep the right IV lessons in order');
}

async function checkCurrent(page, id) {
  const current = page.locator('#sbList [data-a].on');
  await page.locator('#sbList [data-a="' + id + '"].on').waitFor({ state: 'attached' });
  assert.equal(await current.count(), 1, id + ': only one contents link should be highlighted');
  const heading = (await page.locator('#' + id).textContent()).trim();
  assert.equal((await page.locator('#sbCur').textContent()).trim(), heading, id + ': contents title');
  const control = await page.locator('#sbNow').isVisible() ? page.locator('#sbCur') : current;
  const box = await control.boundingBox();
  assert(box && box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1,
    id + ': current topic must stay in view as the article scrolls');
}

async function checkBoundaries(page, id) {
  // A wheel gesture beyond either end must not advance or rewind the lesson.
  const url = page.url();
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  for (const direction of [1, -1]) {
    await page.evaluate(d => {
      scrollTo({top:d > 0 ? document.scrollingElement.scrollHeight : 0, behavior:'instant'});
    }, direction);
    await page.mouse.wheel(0, direction * height);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(page.url(), url, id + ': scrolling must stay on the same lesson');
    await checkCurrent(page, id);
    await checkGuideLayout(page);
  }
}

async function checkLanding(page, selector) {
  // Check the first line itself, since a heading under a sticky bar still has layout.
  await page.waitForFunction(selector => {
    const el = document.querySelector(selector);
    if (!el) return false;
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 2);
    return box.top >= 0 && box.bottom <= innerHeight && el.contains(hit);
  }, selector);
  await checkGuideLayout(page);
}

async function followContents(page, id) {
  const toggle = page.locator('#sbNow');
  const compact = await toggle.isVisible();
  if (compact && await page.locator('#sbList').isHidden()) await toggle.click();
  const link = page.locator('#sbList [data-a="' + id + '"]');
  if (!await link.isVisible()) await link.locator('xpath=ancestor::details[1]/summary').click();
  await link.click();
  await page.waitForURL(url => url.hash === '#' + id);
  if (compact) assert(await page.locator('#sbList').isHidden(), 'A selected link must close the compact list');
  await checkCurrent(page, id);
  await checkLanding(page, '#' + id);
}

async function checkTreeGrid(selected) {
  const measurements = await selected.evaluate(link => {
    const skill = link.closest('.skill-branch');
    const guide = skill.closest('.guide-branch');
    const topic = guide.closest('.nav-topic');
    const pairs = [
      [topic.querySelector('summary'), guide.querySelector('.guide-row a')],
      [guide.querySelector('.guide-row button'), skill.querySelector('a')],
      [skill.querySelector('button'), skill.querySelector('.skill-links a')]
    ];
    const rail = document.querySelector('#sbList .nav-topic[open]');
    if (rail?.checkVisibility()) {
      pairs.push([rail.querySelector('summary'), rail.querySelector('a[data-a]')]);
      for (const toggle of rail.querySelectorAll('.parts-toggle[aria-expanded=true]')) {
        pairs.push([toggle, document.getElementById(toggle.getAttribute('aria-controls')).querySelector('a')]);
      }
    }
    return pairs.map(([control, child]) => {
      const summary = control.matches('summary');
      const arrow = getComputedStyle(control, summary ? '::after' : '::before');
      const box = control.getBoundingClientRect();
      const step = parseFloat(arrow.left) + parseFloat(arrow.width) / 2;
      const label = summary ? null : control.nextElementSibling;
      const style = label && getComputedStyle(label);
      return {
        name:child.textContent.trim(), step,
        size:parseFloat(getComputedStyle(label || control).fontSize),
        childSize:parseFloat(getComputedStyle(child).fontSize),
        triangle:parseFloat(arrow.width), target:Math.min(box.width,box.height),
        edge:child.getBoundingClientRect().left - box.left - step,
        stem:parseFloat(getComputedStyle(child,'::after').left) + parseFloat(getComputedStyle(child).borderLeftWidth),
        height:parseFloat(getComputedStyle(child,'::after').height),
        line:summary ? 0 : box.top + parseFloat(arrow.top) + parseFloat(arrow.height) / 2 -
          label.getBoundingClientRect().top - parseFloat(style.paddingTop) - parseFloat(style.lineHeight) / 2
      };
    });
  });
  // Breath controls has entries on both sides. Only the spine above
  // the selection should be highlighted, never a sibling's horizontal arm.
  assert(await selected.evaluate(link => {
    const before = getComputedStyle(link.previousElementSibling,'::after');
    const after = getComputedStyle(link.nextElementSibling,'::after');
    const turn = getComputedStyle(link,'::after');
    return before.borderLeftWidth === '2px' && after.borderLeftWidth === '1px' &&
      before.backgroundSize === after.backgroundSize &&
      turn.backgroundImage.includes(before.borderLeftColor);
  }), 'The active path should turn into the selected entry and stop');
  assert(await selected.evaluate(link => {
    const tree = link.closest('.library');
    const equipment = [...tree.querySelectorAll('.part-phase')].filter(a => a.textContent === 'Equipment');
    return equipment.length > 0 && equipment.every(heading => {
      let item = heading.nextElementSibling;
      if (!item?.classList.contains('part-item')) return false;
      while (item && !item.classList.contains('part-phase')) {
        if (!item.classList.contains('part-item')) return false;
        item = item.nextElementSibling;
      }
      return true;
    });
  }), 'Indent both single item headings and inventory rows under Equipment');
  // The procedure label, its inventory and standalone gear have different
  // positions even though they all remain direct links to the same article.
  const groups = await selected.evaluate(link => {
    const rows = [link.parentElement, document.querySelector('#sbList .rail-parts:has([href="#bvm-controls"])')];
    return rows.filter(row => row?.checkVisibility()).map(row => {
      const title = getComputedStyle(row.previousElementSibling);
      const [equipment,item] = row.children;
      const label = getComputedStyle(equipment);
      const gear = getComputedStyle(item);
      return {
        title: Number(title.fontWeight), item: Number(gear.fontWeight),
        labelCase: label.textTransform, itemCase: gear.textTransform,
        indent: parseFloat(gear.paddingLeft) - parseFloat(label.paddingLeft),
        standalone: getComputedStyle(row.lastElementChild).paddingLeft === label.paddingLeft,
        height: item.getBoundingClientRect().height,
        touch: parseFloat(label.paddingLeft) >= 32
      };
    });
  });
  for (const group of groups) {
    assert(group.title > group.item && group.labelCase === 'uppercase' && group.itemCase === 'none',
      'Make section headings distinct from phase labels and equipment names');
    assert(group.indent === 8 && group.standalone, 'Only indent gear listed under Equipment');
    assert(group.touch ? group.height >= 44 : group.height <= 28, 'Keep compact rows and full tap targets');
  }
  const [topic,guide,skill] = measurements;
  assert(topic.size > guide.size && guide.size > skill.size, 'Type should distinguish topics, guides and skills');
  assert(topic.triangle > guide.triangle && guide.triangle > skill.triangle, 'Triangles should shrink with each branch');
  for (const {name,step,edge,stem,height,line,size,childSize,triangle,target} of measurements) {
    assert(childSize <= size && childSize >= 13, name + ' should stay readable within the parent level');
    assert(triangle <= 10 && (step < 24 || target >= 44), name + ' needs a small triangle with a full tap area');
    assert(step > 0 && step % 8 === 0, name + ' should use the 8px tree grid');
    assert(height > 0 && Math.abs(edge) <= 1 && Math.abs(stem) < .5, name + ' should start flush with the parent arrow and branch');
    assert(Math.abs(line) <= 1, name + ' parent arrow should align with the first line of its label');
  }
}

async function checkSkillLink(page, file, id, parent) {
  await page.goto(new URL(file + '.html#' + id, docs).href);
  await checkLanding(page, '#' + id);
  await checkCurrent(page, parent);
  const drawer = page.locator('#navBtn');
  if (await drawer.isVisible()) await drawer.click();
  const guide = page.locator('#sections-' + file);
  const selected = guide.locator('.skill-links a.on[href="#' + id + '"]');
  assert(await selected.isVisible(), id + ': show the current skill and open its ancestors');
  if (file === 'breathing') await checkTreeGrid(selected);
  assert(await selected.evaluate(link => {
    const branch = link.closest('.guide-branch');
    return branch.closest('.nav-topic').open &&
      branch.querySelector('.guide-row a').getAttribute('aria-current') === 'page' &&
      [branch,link.closest('.skill-branch')].every(node => {
        const button = node.querySelector('button');
        return button.getAttribute('aria-expanded') === 'true' &&
          document.getElementById(button.getAttribute('aria-controls')).contains(link);
      });
  }), id + ': active guide and skill controls must belong to the linked page');
  if (await drawer.isVisible()) await page.keyboard.press('Escape');
}

async function finishSection(page, id) {
  // Count the last lines of content without relying on the height of the Next control.
  await page.locator('#' + id).evaluate(heading => {
    const section = heading.closest('.sec');
    const tail = section.querySelector('.lesson-tail');
    const bottom = tail ? tail.getBoundingClientRect().top : section.getBoundingClientRect().bottom;
    if (bottom > innerHeight) scrollBy({top:bottom-innerHeight+2, behavior:'instant'});
  });
  await page.locator('#sbList a.viewed[data-a="' + id + '"]').waitFor({state:'attached'});
}

// A branch spans the gap to the next item. Its last connection stops
// alongside the first line, even when the label or value wraps.
async function checkBranch(rows) {
  const sizes = await rows.evaluateAll(items => items.map(row => {
    const joint = getComputedStyle(row, '::after');
    return {height:row.getBoundingClientRect().height, line:parseFloat(getComputedStyle(row).lineHeight),
      top:parseFloat(joint.top), stem:parseFloat(joint.height), width:joint.borderInlineStartWidth,
      selected:row.matches('a.on,a.part-current'), paint:joint.backgroundSize, pointer:joint.pointerEvents};
  }));
  const turn = sizes.findIndex(s => s.selected);
  assert(sizes.length >= 2 && sizes.every(s => s.pointer === 'none'));
  for (const [index, joint] of sizes.entries()) {
    if (index === turn) {
      assert.equal(joint.width,'0px');
      assert.match(joint.paint,/^2px [\d.]+px, 100% 2px, 1px 100%$/, 'Turn into the selected label');
    } else {
      assert.equal(joint.width,index < turn ? '2px' : '1px', 'Trace the spine only above the active entry');
    }
  }
  const last = sizes.pop();
  assert(sizes.every(s => s.top + s.stem >= s.height - 1), 'Continue the rail on wrapped entries');
  assert(last.top + last.stem < last.height - last.line / 3, 'Stop the rail at its last entry');
}

try {
  for (const width of [1440, 1024, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
    await page.goto(new URL('menu.html', docs).href);
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => {
      const title = document.querySelector('#acme-functions');
      const next = document.querySelector('#menu-keys');
      const block = title.closest('.sec-head').nextElementSibling;
      const keys = next.nextElementSibling;
      const before = getComputedStyle(block, '::before');
      const box = block.getBoundingClientRect();
      return block.matches('.info-body') && keys.matches('.info-body') &&
        parseFloat(before.width) > 0 && Math.abs(parseFloat(before.height) - box.height) < 1 &&
        parseFloat(before.left) < 0 && box.left + parseFloat(before.left) >= 0 &&
        box.top >= title.getBoundingClientRect().bottom && box.bottom < next.getBoundingClientRect().top &&
        keys.getBoundingClientRect().top >= next.getBoundingClientRect().bottom &&
        [title,next].every(h => getComputedStyle(h,'::after').content === 'none');
    }), 'The guide line must sit beside the content and stop before each title');
    assert.equal(await page.locator('.side .tb-wrap').evaluate(el =>
      getComputedStyle(el, '::after').content.includes('/')), false, 'No slash in the search field');
    const drawer = page.locator('#navBtn');
    if (await drawer.isVisible()) await drawer.click();
    assert(await page.evaluate(() => {
      const title = document.querySelector('.side-head .brand-name').getBoundingClientRect();
      const version = document.querySelector('.side-head .ver');
      const box = version.getBoundingClientRect();
      const field = document.querySelector('.side #q').getBoundingClientRect();
      return /^v\d+(?:\.\d+){2,3} \(B\d+\)$/.test(version.textContent) && box.height > 0 &&
        title.bottom <= box.top && box.bottom < field.top && Math.abs(title.left - box.left) < 1;
    }), 'Place version and build below the brand and above search');
    if (await drawer.isVisible()) await page.keyboard.press('Escape');
    await page.goto(new URL('airway.html#topic-airway-management', docs).href);
    await page.evaluate(() => document.fonts.ready);
    await checkLanding(page, '#quick-assessment');
    await checkCurrent(page, 'quick-assessment');
    assert(await page.evaluate(() => {
      const group = document.querySelector('#topic-airway-management').getBoundingClientRect();
      const heading = document.querySelector('#quick-assessment').getBoundingClientRect();
      const label = document.querySelector('.info-body .item-line #airway-collapse');
      const action = label.parentElement.querySelector('.game-action').getBoundingClientRect();
      const name = label.getBoundingClientRect();
      return group.height <= 1 && Math.abs(heading.top - group.top) < 8 &&
        name.bottom < action.top;
    }), 'Keep group names in the outline and actions below their labels');
    const skill = 'endotracheal-tube-checks';
    const sidebar = page.locator('.side .guide-jumps [data-jump="' + skill + '"]');
    const contents = page.locator('#sbList [data-a="' + skill + '"]');
    if (width < 820) await drawer.click();
    const shortcut = width < 1200 ? sidebar : contents;
    const branches = page.locator('.guide-jumps .jump-children');
    assert.deepEqual(await page.locator('.guide-jumps:has([data-jump])').evaluateAll(nodes => nodes.map(el => el.id)),
      ['sections-airway'], 'Only Airway should have local jumps on this page');
    assert.deepEqual(await page.locator('#sbList [data-a]').evaluateAll(links => links.map(a => a.dataset.a)),
      ['quick-assessment', 'suction-controls-and-sweep', 'airway-adjuncts', skill, 'surgical-airway'],
      'Limit the Airway outline to assessment and airway interventions');
    assert.equal(await page.locator('#sections-airway :is(a[href="#bvm"],a[href="#breathing-check"],a[href="#chest-examination"],a[href="#chest-tube"])').count(), 0);
    assert(await branches.evaluateAll(nodes => nodes.every(node =>
      document.getElementById(node.getAttribute('aria-labelledby')) === node.previousElementSibling)));
    const adjuncts = page.locator('#sections-airway .skill-branch:has([data-jump="airway-adjuncts"])');
    await adjuncts.locator('button').click();
    await checkBranch(adjuncts.locator('.skill-links a'));
    const branch = page.locator('#sections-airway .skill-branch:has([data-jump="endotracheal-tube-checks"])');
    await branch.locator('button').click();
    assert(await adjuncts.locator('a[href="#opa"]').isVisible(), 'Keep other skills open');
    assert(await branch.locator('a[href="#tube-depth"]').isVisible());
    if (width >= 1200) {
      await checkBranch(page.locator('#sbList .nav-topic').first().locator(':scope > a[data-a]'));
      const rail = page.locator('#outline-endotracheal-tube-checks');
      const entries = el=>el.evaluateAll(rows=>rows.map(row=>[row.hash,row.textContent]));
      assert.deepEqual(await entries(rail.locator('a')),await entries(branch.locator('.skill-links a')));
      const parts = await rail.locator('a').allTextContents();
      for (const label of ['Laryngoscope','Endotracheal Tube','Requirements','Procedure','Tube depth and removal']) {
        assert(parts.includes(label),label+' belongs in both outlines');
      }
      assert(await page.locator('#sbList').evaluate(list=>{
        list.scrollTop=list.scrollHeight;
        const aligned=[...list.querySelectorAll('.parts-toggle')].every(button=>
          Math.abs(button.getBoundingClientRect().top-button.nextElementSibling.getBoundingClientRect().top)<=1);
        list.scrollTop=0;
        return aligned;
      }),'Each disclosure triangle follows its label while scrolling');
      for (const branch of await page.locator('#sbList .rail-parts:visible').all()) {
        const links = branch.locator('a');
        if (await links.count() > 1) await checkBranch(links);
      }
    }
    assert(await shortcut.isVisible(), 'ETT should be directly accessible from the visible column');
    assert.equal(await shortcut.textContent(), await page.locator('#' + skill).textContent());
    await shortcut.click();
    await checkLanding(page, '#' + skill);
    await checkCurrent(page, skill);
    assert.equal(await sidebar.getAttribute('aria-current'), 'location');
    if (width < 820) assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
    await checkSkillLink(page, 'breathing', 'bvm-controls', 'positive-pressure-and-circulation');
    await checkSkillLink(page, 'chest', 'chest-tube', 'thoracostomy');
    await checkSkillLink(page, 'airway', 'tube-depth', skill);
    await page.goto(new URL('airway.html?learn=1', docs).href);
    await checkGuideLayout(page);
    assert(await page.locator('.lesson-nav .lesson-next').isVisible(), 'Start here opens its own step');
    await page.goto(new URL('troubleshooting.html#ventway-alarms', docs).href);
    await checkLanding(page, '#ventway-alarms');
    await checkBoundaries(page, 'ventway-alarms');
    await checkIVLessons(page, 'access');
    await checkCurrent(page, 'gauge-selection');
    await followContents(page, 'iv-catheter-slideshow');
    if (width < 820) await drawer.click();
    const lastBranch = page.locator('#sections-access .skill-branch').last();
    const lastToggle = lastBranch.locator('button');
    await lastToggle.click();
    await page.waitForFunction(() => {
      const branch = [...document.querySelectorAll('#sections-access .skill-branch')].at(-1);
      const last = branch.querySelector('.skill-links a:last-child').getBoundingClientRect();
      const button = branch.querySelector('button').getBoundingClientRect();
      const visible = rect => rect.width > 0 && branch.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));
      return visible(button) && visible(last);
    });
    await page.goto(new URL('oxygen.html', docs).href);
    await page.evaluate(() => document.fonts.ready);
    await checkGuideLayout(page);
    await checkCurrent(page, 'spo2-and-poor-perfusion');
    await checkBoundaries(page, 'spo2-and-poor-perfusion');
    await followContents(page, 'delivery-calculator');
    await checkBoundaries(page, 'delivery-calculator');
    await page.locator('main .lesson-next[href="#positive-pressure-and-preload"]').click();
    await checkLanding(page, '#positive-pressure-and-preload');
    await checkCurrent(page, 'positive-pressure-and-preload');
    await page.goBack();
    await checkCurrent(page, 'delivery-calculator');
    await checkGuideLayout(page);
    await page.goForward();
    await checkCurrent(page, 'positive-pressure-and-preload');
    await checkGuideLayout(page);
    await followContents(page, 'tissue-delivery-and-brain-injury');
    await checkBoundaries(page, 'tissue-delivery-and-brain-injury');
    await followContents(page, 'pulse-oximeter-game-behavior');
    // Media emulation only changes CSS, so dispatch the browser's print events too.
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({media:'print'});
    await checkGuideLayout(page);
    await page.emulateMedia({media:'screen'});
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await checkGuideLayout(page);
    await followContents(page, 'spo2-and-poor-perfusion');

    await checkIVLessons(page, 'drip');
    await followContents(page, 'drip-calculator');
    const calc = page.locator('[data-drip-calculator]');
    assert.equal(await calc.locator('[data-result="hourly"]').innerText(),'90 mL/h');
    await calc.locator('select[name="dropSet"]').selectOption('60');
    assert.equal(await calc.locator('[data-result="drops"]').innerText(),'30 gtt/min');
    assert.equal(await calc.locator('[data-result="hourly"]').innerText(),'30 mL/h');
    await checkIVLessons(page, 'blood');
    await followContents(page, 'cold-chain');
    // A direct link to a disclosure opens it and selects its containing section.
    await checkIVLessons(page, 'infusions', '#infusion-risk-magnesium');
    await checkLanding(page, '#infusion-risk-magnesium[open] > summary');
    await checkCurrent(page, 'infusion-dose-ranges');
    await followContents(page, 'slow-and-incremental-medication-pushes');
    await followContents(page, 'full-infusion-list');
    // Existing bookmarks must keep the selected lesson and any reading options.
    for (const [file, anchor] of [['shock','stroke-volume-and-resistance'], ['warming','hypothermia-amp-active-rewarming-hpmk']]) {
      const suffix = '?learn=1#' + anchor;
      await page.goto(new URL('bleeding.html' + suffix, docs).href, {waitUntil:'commit'});
      await page.waitForURL(new URL(file + '.html' + suffix, docs).href);
      await checkLanding(page, '#' + anchor);
      await checkCurrent(page, anchor);
    }
    // Mark the section in reading position, without counting the ones a
    // reader skipped. Completion must survive reload without moving the links.
    await page.goto(new URL('bleeding.html', docs).href);
    await page.evaluate(() => document.fonts.ready);
    const first = page.locator('[data-a="hemorrhage-classes"]');
    const skipped = page.locator('[data-a="direct-pressure-over-a-fracture"]');
    const third = page.locator('[data-a="junctional-haemorrhage-amp-aajt-s"]');
    const checks = page.locator('#sbList a.viewed');
    const widthBefore = await first.evaluate(link => link.clientWidth);
    await finishSection(page, 'hemorrhage-classes');
    assert.equal(await first.evaluate(link => link.clientWidth),widthBefore);
    assert.equal(await checks.count(),1,'Unopened topics must not be marked as read');
    await followContents(page, 'junctional-haemorrhage-amp-aajt-s');
    await finishSection(page, 'junctional-haemorrhage-amp-aajt-s');
    assert.equal(await skipped.and(checks).count(),0,'A skipped heading must not be checked');
    await page.reload();
    await first.and(checks).waitFor({state:'attached'});
    if (await page.locator('#sbNow').isVisible()) await page.locator('#sbNow').click();
    assert.equal(await third.getAttribute('aria-description'),'Viewed');
    assert.equal(await skipped.and(checks).count(),0);
    assert.equal(await first.evaluate(link => getComputedStyle(link,'::before').borderBottomWidth),'2px');
    await followContents(page, 'direct-pressure-over-a-fracture');
    assert(await page.locator('.sec:has(#direct-pressure-over-a-fracture) .procedure-facts').first().evaluate(list => {
      const labels = [...list.querySelectorAll('dt')];
      const values = [...list.querySelectorAll('dd')].map(el => el.getBoundingClientRect());
      return labels.map(el => el.textContent).join('|') === 'Effect|Limit|Release|[HARDCORE] Direct Pressure' &&
        values.length === 4 && labels[1].nextElementSibling.querySelectorAll('ul.fact-list > li').length === 5 &&
        labels.every((label, i) => {
        const name = label.getBoundingClientRect(), text = values[i];
        return text.left === values[0].left && (!i || name.top >= values[i-1].bottom + 8) &&
          (innerWidth < 600 ? text.top > name.bottom && text.left > name.left :
            text.left > name.right + 10 && Math.abs(name.top - text.top) < 6);
      });
    }), 'Give Limit, Release and Hardcore separate labels and aligned instructions');
    const limits = page.locator('.sec:has(#direct-pressure-over-a-fracture) .procedure-facts').first().locator('dd').nth(1);
    await checkBranch(limits.locator('ul.fact-list > li'));
    if (width === 390) {
      await page.goto(new URL('bleeding.html?wiki-language=de#direct-pressure-over-a-fracture', docs).href);
      const facts = page.locator('.sec:has(#direct-pressure-over-a-fracture) .procedure-facts').first();
      await facts.getByText('Loslassen', {exact:true}).waitFor();
      assert.match(await facts.locator('dd').nth(2).textContent(), /Wähle .*Stop Direct Pressure.* oder drücke .*RMB.* oder .*MMB/);
    }
    await page.close();
    console.log('Passed section boundaries, navigation, print, saved checks and nested anchors at ' + width + 'px');
  }
  assert.deepEqual(errors, [], 'Browser errors while navigating guide sections');
} finally {
  await browser.close();
}
