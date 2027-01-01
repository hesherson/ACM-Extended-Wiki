// Keep the search on the history entry that led to an answer. Reuse the
// search engine on return so results reflect the current language and index.
(() => {
  'use strict';
  const q = document.getElementById('q');
  const results = document.getElementById('qr');
  const side = q.closest('#sideNav');
  let restored = false;

  function forget() {
    restored = false;
    if (!history.state?.wikiSearch) return;
    const {wikiSearch, ...state} = history.state;
    history.replaceState(state, '');
  }
  // Leave the entry available for Forward followed by Back, until the reader
  // edits the search, dismisses it or chooses something else.
  listen(q, 'input', () => { if (restored) forget(); });
  listen(document, 'click', event => {
    if (restored && !event.target.closest('.tb-wrap')) forget();
  }, true);
  listen(document, 'keydown', event => {
    if (restored && event.key === 'Escape') forget();
  }, true);

  // Capture before dismiss hides the list and resets its scroll position.
  listen(results, 'click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute("aria-haspopup") || link.href === location.href || !q.value.trim() || event.defaultPrevented ||
        event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const wikiSearch = {query:q.value, href:link.getAttribute('href'), scroll:results.scrollTop};
    history.replaceState({...history.state, wikiSearch}, '');
  }, true);

  function restore(event) {
    const saved = history.state?.wikiSearch;
    const wasOpen = restored;
    restored = false;
    if (!saved) {
      // Going Forward to a fragment leaves this document in place.
      if (wasOpen) {
        results.hidden = true;
        q.value = '';
        if (side && document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
      }
      return;
    }
    if (event.type === 'pageshow' && !event.persisted &&
        performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return forget();

    // Use the normal drawer controls, including inert regions and Escape.
    // Focus the result instead of the input to avoid opening a phone keyboard.
    if (side?.inert) document.getElementById('navBtn').click();
    if (side && window.innerWidth < 820) side.scrollTop = 0;
    q.value = saved.query;
    q.dispatchEvent(new Event('input', {bubbles:true}));
    const links = [...results.querySelectorAll('a[href]')];
    const selected = links.find(link => link.getAttribute('href') === saved.href);
    (selected || links[0])?.focus({preventScroll:true});
    results.scrollTop = saved.scroll;
    restored = true;
  }
  listen(window, 'pageshow', restore);
  listen(window, 'popstate', restore);
  if (view.fromHistory) view.afterMount(() => restore({type:'popstate'}));
})();
