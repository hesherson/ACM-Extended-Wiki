import assert from 'node:assert/strict';

// An extracted copy can change the search and fragment of the open file,
// but the History API cannot rewrite its path to a sibling HTML file.
function guideURL(address) {
  const url = new URL(address);
  if (url.protocol === 'file:' && url.searchParams.has('guide')) {
    const file = url.searchParams.get('guide');
    assert.match(file, /^[\w-]+\.html$/);
    url.pathname = new URL(file, url).pathname;
    url.searchParams.delete('guide');
  }
  return url;
}

export async function waitForGuide(page, href, language) {
  const target = new URL(href, page.url());
  await page.waitForURL(address => {
    const actual = guideURL(address);
    if (actual.protocol === 'file:' && language && !target.searchParams.has('wiki-language')
        && actual.searchParams.get('wiki-language') === language) actual.searchParams.delete('wiki-language');
    return actual.href === target.href;
  });
  // Changing history alone is not enough. The correct guide must be mounted.
  const slug = target.pathname.split('/').pop().replace(/\.html$/, '');
  await page.locator('main.page-' + slug).waitFor({state:'attached'});
}

// Open the lesson without unfolding the target itself. This also works for
// elements inside closed disclosures that the caller still needs to exercise.
export async function revealSection(locator) {
  const heading = await locator.evaluate(el => {
    const title = el.closest('main .sec')?.querySelector('.sec-head :is(h2,h3)');
    if (!title || title.checkVisibility()) return;
    location.hash = title.id;
    return title.id;
  });
  if (heading) await locator.page().locator('#' + heading).waitFor({state:'visible'});
}

// Measure headings as well as wrappers. A folded section can retain a border
// box while none of its text is readable.
export async function checkGuideLayout(page) {
  const file = guideURL(page.url()).pathname.split('/').pop();
  if (['index.html', 'quick-reference.html', 'glossary.html', 'items.html', 'medications.html'].includes(file)) return;
  const {sections, headings, contents, jumps, forward, nextFile, selected, printing} = await page.evaluate(() => {
    const ids = (selector, key) => [...document.querySelectorAll(selector)].map(el => el.getAttribute(key));
    const label = el => el?.textContent.trim().replace(/\s+/g,' ');
    const next = document.getElementById('next-guide');
    const guides = [...document.querySelectorAll('.library .guide-row a')];
    const current = guides.findIndex(a => a.getAttribute('aria-current') === 'page');
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1))) ||
      document.querySelector('main .lesson-nav:not([hidden])');
    const active = target?.closest('main .sec') || target?.closest('.topic-group')?.querySelector('.sec') ||
      document.querySelector('main .sec');
    return {
      selected:active?.querySelector('.sec-head :is(h2,h3)').id,
      printing:matchMedia('print').matches,
      headings:ids('main h2[id]:not(.topic-anchor), main h3[data-wiki-nav="sub"][id]', 'id'),
      contents:ids('#sbList a[data-a]', 'data-a'),
      jumps:ids('.side .guide-jumps a[data-jump]', 'data-jump'),
      forward:next && {href:next.getAttribute('href'), title:label(next)},
      nextFile:current >= 0 ? guides[current + 1]?.getAttribute('href') : undefined,
      sections:[...document.querySelectorAll('main .sec')].map(section => {
        const heading = section.querySelector('.sec-head :is(h2,h3)');
        const links = [...section.querySelectorAll('.lesson-next')];
        const lesson = section.querySelector('.lesson-nav:not([hidden]) a[rel="next"]');
        return {
          id:heading.id, title:label(heading), top:heading.getBoundingClientRect().top,
          visible:heading.checkVisibility() && heading.offsetHeight > 0,
          height:section.getBoundingClientRect().height,
          guided:lesson && {href:lesson.getAttribute('href'), title:label(lesson.querySelector('strong'))},
          next:links.map(a => ({href:a.getAttribute('href'), title:label(a.querySelector('strong'))}))
        };
      })
    };
  });
  assert(sections.length > 0, file + ': guide sections missing');
  assert.deepEqual(contents, headings, file + ': contents must follow this guide alone');
  assert.deepEqual(jumps, headings, file + ': the sidebar must expose every local heading in order');
  assert.equal(forward?.href, nextFile, file + ': the next guide must follow the sidebar order');
  for (const [i, section] of sections.entries()) {
    const expected = printing || section.id === selected;
    assert.equal(section.visible, expected, file + '#' + section.id + ': only the selected topic should be visible on screen');
    if (!expected) assert.equal(section.height, 0, file + '#' + section.id + ': hidden topics must not add scroll space');
    if (printing && i) assert(section.top > sections[i-1].top, file + '#' + section.id + ': print topics in reading order');
    // Next advances by a complete section. Smaller headings stay inside it.
    const following = sections[i+1];
    const destination = section.guided || (following ? {href:'#' + following.id, title:following.title} : forward);
    assert.deepEqual(section.next, destination ? [destination] : [],
      file + '#' + section.id + ': Next must name and lead to the following section or guide');
  }
}

// A hidden="until-found" wrapper may keep a border box in Chrome. Check the
// actual medication heading before measuring the card or using its controls.
export async function selectMedication(page, id) {
  const card = page.locator('.drug#' + id);
  await page.evaluate(id => { location.hash = id; }, id);
  await card.locator('.dn').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.drug .dn:visible').count(), 1, id + ': only this medication should be visible');
  return card;
}
