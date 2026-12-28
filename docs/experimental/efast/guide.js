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
    const top = parseFloat(getComputedStyle(zone).scrollMarginTop) || 0;
    const height = innerHeight - top - (slot.getBoundingClientRect().top - zone.getBoundingClientRect().top) - 10;
    slot.style.setProperty('--scan-height', Math.floor(height) + 'px');
  }
  new ResizeObserver(fit).observe(header);
  window.addEventListener('resize',fit);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame.hasAttribute('src')) {
      fit();
      frame.src = frame.dataset.src;
    }
    sync();
  }).observe(slot);
  frame.addEventListener('load', sync);
  new MutationObserver(sync).observe(root, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.data?.type !== 'efast-display') return;
    root.classList.toggle('scan-expanded', !!event.data.expanded);
  });
  fit();
})();
