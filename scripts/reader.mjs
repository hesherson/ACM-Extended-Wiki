import assert from 'node:assert/strict';

// Measure headings as well as wrappers. A folded section can retain a border
// box while none of its text is readable.
export async function checkGuideLayout(page) {
  const file = new URL(page.url()).pathname.split('/').pop();
  if (['index.html', 'quick-reference.html', 'glossary.html', 'items.html', 'medications.html'].includes(file)) return;
  assert.equal(await page.locator('[data-read-all], .reader-turn, .single-topic').count(), 0, file + ': no paging controls');
  const sections = await page.locator('main .sec').evaluateAll(items => items.map(section => {
    const heading = section.querySelector('.sec-head :is(h2,h3)');
    return { id: heading.id, visible: !section.closest('[hidden]') && heading.checkVisibility() && heading.offsetHeight > 0,
      top: heading.getBoundingClientRect().top };
  }));
  assert(sections.length > 0, file + ': guide sections missing');
  for (const [i, section] of sections.entries()) {
    assert(section.visible, file + '#' + section.id + ': topic hidden');
    if (i) assert(section.top > sections[i-1].top, file + '#' + section.id + ': topics must follow in reading order');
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
