// Run in the head so the static fallback never paints before the interactive layout.
// With scripts disabled the attribute is absent and the entire guide stays readable.
(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Leave the generated default in place if storage is blocked or a choice is obsolete.
  let palette;
  try {
    palette = localStorage.getItem('acm.palette');
    root.classList.toggle('finder',localStorage.getItem('acm.finder') === '1');
  } catch {}
  if ((/*PALETTES*/[]).includes(palette)) root.dataset.palette = palette;
  // Set the palette before the first paint, including shared preview links.
  const zoneLink = /^(?:#experimental-zone|#torso-zones|#efast|#wound-locations|#why-the-side-matters|#efast-controls)$/.test(location.hash);
  root.classList.toggle('experimental', zoneLink);
  root.classList.toggle('zone-view', zoneLink);
  root.classList.toggle('local-copy', location.protocol === 'file:');
  let fade;
  function reveal(el) {
    if (!el || !motion.matches || !el.animate || root.hasAttribute('data-preparing') ||
        root.hasAttribute('data-guide-turn') || root.hasAttribute('data-swipe-commit')) return;
    fade?.cancel();
    fade = el.animate([{opacity:0}, {opacity:1}], {
      duration:190, easing:'cubic-bezier(.18,.6,.31,1)', id:'guide-entry'
    });
  }
  window.WikiPageEntry = reveal;
  function ready() {
    if (!root.hasAttribute('data-preparing')) return;
    window.WikiReadingReady?.();
    root.removeAttribute('data-preparing');
    reveal(document.querySelector(root.classList.contains('zone-view') ? '#previewContent' : 'main'));
  }
  document.addEventListener('DOMContentLoaded', () => {
    // Never paint Home while the saved article is still being mounted.
    // Do not wait for hidden media, simulations or unrelated language packs.
    const fallback = setTimeout(ready, window.WikiReaderReady ? 5000 :
      window.WikiPacks?.initial.startsWith('en-') ? 450 : 3000);
    const faces = document.fonts ? ['800 1em Barlow','1em Roboto','1em "Roboto Condensed"']
      .map(face => document.fonts.load(face)) : [];
    Promise.allSettled([window.WikiLanguage?.ready, window.WikiReaderReady, ...faces]).then(() => {
      clearTimeout(fallback);
      ready();
    });
  }, {once:true});
  window.addEventListener('hashchange', () => {
    if (root.classList.contains('zone-view')) return;
    const main = document.getElementById('mainContent');
    if (!main || main.hidden || main.classList.contains('lesson-active')) return;
    const sheet = main.querySelector('.med-card-grid');
    // A URL fragment can open a lesson, a pair, a glossary entry or a
    // nested item. Fade only the reading surface and keep the rails still.
    reveal(sheet && location.hash.startsWith('#d-') ? sheet : main);
  });
  root.setAttribute('data-preparing', '');
})();
