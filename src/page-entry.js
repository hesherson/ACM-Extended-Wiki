// Run in the head so the static fallback never paints before the interactive layout.
// With scripts disabled the attribute is absent and the entire guide stays readable.
(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Set the palette before the first paint, including shared preview links.
  const zoneLink = /^(?:#experimental-zone|#torso-zones|#efast|#wound-locations|#why-the-side-matters|#efast-controls)$/.test(location.hash);
  root.classList.toggle('experimental', zoneLink);
  root.classList.toggle('zone-view', zoneLink);
  root.classList.toggle('local-copy', location.protocol === 'file:');
  let fade;
  function reveal(el) {
    if (!el || !motion.matches || !el.animate) return;
    fade?.cancel();
    fade = el.animate([{opacity:.76}, {opacity:1}], {
      duration:110, easing:'ease-out', id:'guide-entry'
    });
  }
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
    if (root.hasAttribute('data-preparing') || !location.hash) return;
    const sheet = document.querySelector('main.directory-ready .med-card-grid');
    if (sheet && location.hash.startsWith('#d-')) {
      reveal(sheet);
      return;
    }
    let target;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); }
    catch { return; }
    if (target?.matches('main :is(h2,h3,h4,h5)')) {
      reveal(target.closest('.item-entry,.settings-subsection,.sec,.topic-group'));
    }
  });
  root.setAttribute('data-preparing', '');
})();
