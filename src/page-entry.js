// Run in the head so the static fallback never paints before the interactive layout.
// With scripts disabled the attribute is absent and the entire guide stays readable.
(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Set the palette before the first paint, including shared preview links.
  const zoneLink = /^(?:#experimental-zone|#torso-zones|#efast|#wound-locations|#why-the-side-matters|#efast-controls)$/.test(location.hash);
  let zone = zoneLink;
  try { zone ||= localStorage.getItem('acmeExperimental') === '1'; } catch {}
  root.classList.toggle('experimental', zone);
  let fade;
  function reveal(el) {
    if (!el || !motion.matches || !el.animate) return;
    fade?.cancel();
    fade = el.animate([{opacity:0}, {opacity:1}], {
      duration:175, easing:'ease-out', id:'guide-entry'
    });
  }
  function ready() {
    if (!root.hasAttribute('data-preparing')) return;
    root.removeAttribute('data-preparing');
    reveal(document.querySelector('main'));
  }
  document.addEventListener('DOMContentLoaded', () => {
    // Allow the guide scripts to position deep links and build the sidebars.
    // A stalled font must never hold the page indefinitely.
    const fallback = setTimeout(ready, window.WikiPacks?.initial.startsWith('en-') ? 800 : 3000);
    requestAnimationFrame(async () => {
      await window.WikiLanguage?.ready;
      if (document.fonts) await document.fonts.ready;
      requestAnimationFrame(() => {
        clearTimeout(fallback);
        ready();
      });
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
