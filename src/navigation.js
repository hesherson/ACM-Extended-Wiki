// Let the browser cache the next device assets while the reader is on the current
// page. Nothing below intercepts a click, starts a simulator or manages history.
(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  const connection = navigator.connection;
  if (connection?.saveData || /(?:2g|3g)$/.test(connection?.effectiveType)) return;
  const base = new URL('.',location.href);
  const pending = new Set();
  const queue = new Set();
  const key = 'acmeWarm:' + base.pathname;
  let recent = {}, active = 0;
  try { recent = JSON.parse(sessionStorage.getItem(key)) || {}; } catch {}
  const warm = url => pending.has(url) || Date.now() - recent[url] < 300000;

  // Two device assets at a time. Use normal HTTP cache rules so a
  // changed page is never pinned to an outdated version in application storage.
  async function load(url) {
    if (warm(url)) return;
    pending.add(url);
    try {
      const response = await fetch(new URL(url,base),{mode:'same-origin',priority:'low'});
      if (response.ok) {
        await response.arrayBuffer();
        recent[url] = Date.now();
        try { sessionStorage.setItem(key,JSON.stringify(recent)); } catch {}
      }
    } catch { /* Navigation still works when speculative requests are blocked. */ }
    finally { pending.delete(url); }
  }
  function drain() {
    if (document.hidden || !queue.size || active >= 2) return;
    const url = queue.values().next().value;
    queue.delete(url);
    active++;
    load(url).finally(() => { active--; drain(); });
    drain();
  }
  function schedule(files) {
    for (const url of files) if (!warm(url)) queue.add(url);
    drain();
  }
  function scanAssets() {
    // Warm the simulator only after the reader chooses the Experimental Zone.
    const frame = document.querySelector('.efast-guide iframe');
    if (!frame || frame.hasAttribute('src')) return;
    const folder = frame.dataset.src.replace(/index\.html$/, '');
    schedule(['index.html','zone.css','style.css?v=10','usrender.js?v=10',
      'simulator.js?v=10','bridge.js','cage.png'].map(file => folder+file));
  }
  const zone = document.querySelector('.zone-link');
  if (zone?.getAttribute('aria-pressed') === 'true') scanAssets();
  zone?.addEventListener('click',() => {
    if (zone.getAttribute('aria-pressed') === 'true') scanAssets();
  });

  let languageTimer;
  function intent(event) {
    const target = event.target.closest('button[data-language]');
    if (!target || target.contains(event.relatedTarget)) return;
    clearTimeout(languageTimer);
    languageTimer = setTimeout(() => {
      if (target.matches(':hover,:focus')) WikiPacks.load(target.dataset.language);
    },95);
  }
  for (const event of ['pointerover','focusin','pointerdown']) {
    document.addEventListener(event,intent,{passive:true});
  }
  document.addEventListener('visibilitychange',drain);
  function monitors() {
    if (document.querySelector('.page-monitors')) schedule(['tempus/ls.html']);
  }
  window.addEventListener('wiki-language-change',monitors);
  monitors();
})();
