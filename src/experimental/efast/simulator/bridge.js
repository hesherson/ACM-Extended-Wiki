// Keep the site's original playback, including a manual freeze across tab
// changes. Never spend rendering time on a hidden scan.
(() => {
  if (window === parent) return;
  const monitor = document.getElementById('monitor');
  const freeze = document.getElementById('freeze');
  const status = document.getElementById('status');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const frozen = () => status.classList.contains('frozen');
  let suspended = false;
  if (motion.matches && !frozen()) freeze.click();
  motion.addEventListener('change', () => {
    if (motion.matches && !frozen()) freeze.click();
  });
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.type !== 'wiki-efast') return;
    document.documentElement.classList.toggle('night',event.data.night);
    if (!event.data.active) {
      if (!frozen()) {
        suspended = true;
        freeze.click();
      }
    } else if (suspended) {
      suspended = false;
      if (frozen()) freeze.click();
    }
  });
  new MutationObserver(() => {
    parent.postMessage({type:'efast-display',expanded:monitor.classList.contains('expanded')},'*');
  }).observe(monitor,{attributes:true,attributeFilter:['class']});
})();
