// The simulator owns its input and rendering. The wiki only decides when
// to load it, how much space is available and whether the view is expanded.
(() => {
  const zone = document.getElementById('experimental-zone');
  const frame = zone.querySelector('.efast-guide iframe');
  const slot = frame.parentElement;
  const root = document.documentElement;
  const header = zone.querySelector('.zone-head');
  let visible = false;
  function sync() {
    if (!frame.hasAttribute('src')) return;
    frame.contentWindow.postMessage({
      type:'wiki-efast', active:visible && !document.hidden, night:root.classList.contains('night')
    }, '*');
  }
  function fit() {
    if (!root.classList.contains('scan-view')) return;
    const height = Math.min(innerHeight, window.visualViewport?.height ?? innerHeight);
    const available = height - (slot.getBoundingClientRect().top + window.scrollY) - 8;
    slot.style.setProperty('--scan-height', Math.max(0, Math.floor(available)) + 'px');
  }
  new ResizeObserver(fit).observe(header);
  window.addEventListener('resize',fit);
  window.addEventListener('hashchange',() => requestAnimationFrame(fit));
  window.visualViewport?.addEventListener('resize',fit);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame.hasAttribute('src')) {
      fit();
      frame.src = frame.dataset.src;
    }
    sync();
  }).observe(slot);
  frame.addEventListener('load', () => {
    if (frame.hasAttribute('src')) frame.classList.add('ready');
    sync();
  });
  new MutationObserver(() => {
    if (!root.classList.contains('scan-view') && root.classList.contains('scan-expanded')) {
      root.classList.remove('scan-expanded');
    }
    fit();
    sync();
  }).observe(root, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.data?.type !== 'efast-display') return;
    root.classList.toggle('scan-expanded', !!event.data.expanded);
  });
  fit();
})();
