/* Technical charts are a reading preference. A link can reveal one without
   changing the preference for the next page. */
(() => {
  const button = document.getElementById('statsToggle');
  if (!button) return;
  const root = document.documentElement;
  const key = 'pillarStats';
  const optional = '.nerd-stats, [data-extra-stats]';
  const panels = document.querySelectorAll('details.nerd-stats');
  function saved() {
    try { return localStorage.getItem(key) === '1'; }
    catch { return false; }
  }
  function linkedStat() {
    if (!location.hash) return null;
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); }
    catch { return null; }
    const target = document.getElementById(id);
    return target?.closest(optional) ? target : null;
  }

  function show(enabled) {
    for (const panel of panels) panel.open = enabled;
    root.classList.toggle('show-stats', enabled);
    button.setAttribute('aria-pressed', String(enabled));
  }

  // The language row can wrap at larger text sizes. Its measured height
  // keeps both controls reachable while the mobile drawer scrolls.
  const footer = button.nextElementSibling;
  if (footer?.matches('.sidebar-tools')) {
    new ResizeObserver(() => {
      button.parentElement.style.setProperty('--tools-height', footer.getBoundingClientRect().height + 'px');
    }).observe(footer);
  }

  // Keep the text in view even when the mobile drawer covers the article.
  function readingPosition() {
    if (!scrollY || !document.querySelector(optional)) return null;
    for (const el of document.querySelectorAll('main :is(h2,h3,p,li,tr,figure,summary)')) {
      if (el.closest(optional)) continue;
      const box = el.getBoundingClientRect();
      if (box.height && box.bottom > innerHeight * .2) return {el, top:box.top};
    }
    return null;
  }
  // Only a deliberate switch to On starts the chatter. Restoring the
  // preference or following a chart link should leave the icon still.
  function stopTalking(event) {
    if (event.animationName !== 'nerd-talk') return;
    // A rapid off and on can start another run before the old cancel event.
    if (event.target.getAnimations().some(a => a.animationName === 'nerd-talk')) return;
    button.classList.remove('is-talking');
  }
  button.addEventListener('animationend', stopTalking);
  button.addEventListener('animationcancel', stopTalking);
  button.addEventListener('click', () => {
    const enabled = !root.classList.contains('show-stats');
    const position = readingPosition();
    if (!enabled && linkedStat()) {
      // A reload should respect the switch after closing a linked chart.
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(history.state, '', url);
    }
    show(enabled);
    button.classList.toggle('is-talking', enabled && matchMedia('(prefers-reduced-motion: no-preference)').matches);
    try { localStorage.setItem(key, enabled ? '1' : '0'); }
    catch { /* The button still works when storage is disabled. */ }
    if (position) {
      const delta = position.el.getBoundingClientRect().top - position.top;
      if (Math.abs(delta) > .5) window.scrollBy({top:delta, behavior:'instant'});
    }
  });

  // reference.js opens ancestor disclosures and scrolls to the fragment on
  // the next frame. Reveal the target before that frame, including search hits.
  window.addEventListener('hashchange', () => {
    if (linkedStat() && !root.classList.contains('show-stats')) show(true);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      const enabled = !!linkedStat() || saved();
      if (enabled !== root.classList.contains('show-stats')) show(enabled);
    }
  });
  show(!!linkedStat() || saved());
  root.classList.add('stats-ready');
})();
