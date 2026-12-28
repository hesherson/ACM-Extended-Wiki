import assert from 'node:assert/strict';

// Measure headings as well as wrappers. A folded section can retain a border
// box while none of its text is readable.
export async function checkGuideLayout(page) {
  const file = new URL(page.url()).pathname.split('/').pop();
  if (['index.html', 'quick-reference.html', 'glossary.html', 'items.html', 'medications.html'].includes(file)) return;
  const {sections, headings, contents, jumps, forward, nextFile} = await page.evaluate(() => {
    const ids = (selector, key) => [...document.querySelectorAll(selector)].map(el => el.getAttribute(key));
    const label = el => el?.textContent.trim().replace(/\s+/g,' ');
    const next = document.getElementById('next-guide');
    const guides = [...document.querySelectorAll('.library .guide-row a')];
    const current = guides.findIndex(a => a.getAttribute('aria-current') === 'page');
    return {
      headings:ids('main h2[id]:not(.topic-anchor), main h3[data-wiki-nav="sub"][id]', 'id'),
      contents:ids('#sbList a[data-a]', 'data-a'),
      jumps:ids('.side .guide-jumps a[data-jump]', 'data-jump'),
      forward:next && {href:next.getAttribute('href'), title:label(next)},
      nextFile:current >= 0 ? guides[current + 1]?.getAttribute('href') : undefined,
      sections:[...document.querySelectorAll('main .sec')].map(section => {
        const heading = section.querySelector('.sec-head :is(h2,h3)');
        const links = [...section.querySelectorAll('.lesson-next')];
        return {
          id:heading.id, title:label(heading), top:heading.getBoundingClientRect().top,
          visible:!section.closest('[hidden]') && heading.checkVisibility() && heading.offsetHeight > 0,
          guided:!!section.querySelector('.lesson-nav:not([hidden])'),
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
    assert(section.visible, file + '#' + section.id + ': topic hidden');
    if (i) assert(section.top > sections[i-1].top, file + '#' + section.id + ': topics must follow in reading order');
    // Next advances by a complete section. Smaller headings stay inside it.
    const following = sections[i+1];
    const destination = following ? {href:'#' + following.id, title:following.title} : forward;
    assert.deepEqual(section.next, section.guided || !destination ? [] : [destination],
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
