// The workbench has its own fragments. Regular pages keep their normal
// contents and anchors while the construction palette follows the reader.
(() => {
  'use strict';
  const root = document.documentElement;
  root.classList.add('zone-ready');
  const zone = document.getElementById('experimental-zone');
  const link = document.querySelector('.zone-link');
  const exit = document.getElementById('exitZone');
  const tabs = [...document.querySelectorAll('.zone-tabs a')];
  if (zone) link.setAttribute('href','#experimental-zone');
  const storageKey = 'acmeExperimental';
  const inZone = () => zone && (location.hash === '#experimental-zone' || tabs.some(t => t.hash === location.hash));
  function active(on) {
    root.classList.toggle('experimental', on);
    try {
      if (on) localStorage.setItem(storageKey, '1');
      else localStorage.removeItem(storageKey);
    } catch {}
  }
  function show() {
    if (!inZone()) return;
    active(true);
    const selected = tabs.find(tab => tab.hash === location.hash) || tabs[0];
    for (const tab of tabs) {
      const current = selected === tab;
      tab.setAttribute('aria-current', String(current));
      document.getElementById(tab.hash.slice(1)).closest('section').hidden = !current;
    }
    requestAnimationFrame(() => {
      if (inZone()) zone.scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  function leave() {
    const preview = inZone();
    active(false);
    if (document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
    if (preview) {
      history.replaceState(history.state, '', location.pathname + location.search);
      window.scrollTo({top:0,behavior:'instant'});
      document.getElementById('mainContent').focus({preventScroll:true});
    } else if (!link.closest('[inert]')) {
      link.focus({preventScroll:true});
    }
  }
  exit.addEventListener('click', leave);
  zone?.querySelector('.zone-close').addEventListener('click', leave);
  // Keep a second click on the selected entry from hiding the tabs above it.
  for (const tab of [link,...tabs]) tab.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button) return;
    if (tab.href === location.href) { event.preventDefault(); show(); }
  });
  window.addEventListener('hashchange',show);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (inZone()) show();
    else {
      try { root.classList.toggle('experimental', localStorage.getItem(storageKey) === '1'); } catch {}
    }
  });
  if (zone) {
    if (inZone()) show();
    else {
      tabs[0].setAttribute('aria-current', 'true');
      zone.querySelector('section:last-child').hidden = true;
    }
  }
})();
