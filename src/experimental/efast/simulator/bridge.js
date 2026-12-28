// Keep the site's original playback, including a manual freeze across tab
// changes. Never spend rendering time on a hidden scan.
(() => {
  const $ = id => document.getElementById(id);
  const rail = document.querySelector('aside');
  const tabs = [...rail.querySelectorAll('[data-tab]')];
  const reading = document.querySelector('.reading');
  // A wide scan keeps the probe beside the patient controls. In smaller
  // windows the same controls share a single pane and retain all values.
  const compact = matchMedia('(max-width:659px), (max-height:580px)');
  let panel = $('tube').checked ? 'tubePanel' : 'vitals';
  function showPane(id) {
    if (id !== 'probe') panel = id;
    const probeOnly = id === 'probe' && compact.matches;
    $('probe').hidden = compact.matches && !probeOnly;
    $('patient').hidden = probeOnly;
    for (const tab of tabs) {
      const name = tab.dataset.tab;
      const active = name === (probeOnly ? 'probe' : panel);
      tab.setAttribute('aria-pressed', String(active));
      if (name !== 'probe') $(name).hidden = !active;
    }
  }
  tabs.forEach(tab => tab.addEventListener('click', () => showPane(tab.dataset.tab)));
  function layout() {
    rail.classList.toggle('compact', compact.matches);
    showPane(compact.matches ? 'probe' : panel);
    reading.open = !compact.matches;
  }
  compact.addEventListener('change', layout);
  $('reset').addEventListener('click', () => {
    panel = 'vitals';
    layout();
  });
  layout();

  // Page through the original guide, including keyboard shortcuts and
  // credits, without giving the scan or dialog a scrolling surface.
  const guide = $('guide');
  const headings = [...guide.querySelectorAll('h3')];
  const entries = headings.flatMap(heading => [...heading.nextElementSibling.querySelectorAll('dt')].map(term =>
    ({heading, term, detail:term.nextElementSibling})));
  const footer = guide.querySelector('footer');
  const pager = document.createElement('div');
  pager.className = 'guide-pages';
  pager.innerHTML = '<button type="button">Previous</button><output aria-live="polite"></output><button type="button">Next</button>';
  guide.append(pager);
  let page = 0;
  function renderGuide(index = page) {
    const length = innerHeight < 340 ? 2 : innerHeight < 585 ? 3 : innerHeight < 750 ? 5 : 7;
    const pages = [];
    for (const heading of headings) {
      const rows = entries.filter(row => row.heading === heading);
      for (let i = 0; i < rows.length; i += length) pages.push(rows.slice(i, i + length));
    }
    pages.push([]);
    page = Math.min(index, pages.length - 1);
    const current = pages[page];
    for (const heading of headings) {
      heading.hidden = heading.nextElementSibling.hidden = current[0]?.heading !== heading;
    }
    for (const row of entries) row.term.hidden = row.detail.hidden = !current.includes(row);
    footer.hidden = current.length > 0;
    pager.firstElementChild.disabled = !page;
    pager.lastElementChild.disabled = page === pages.length - 1;
    pager.querySelector('output').value = (page + 1) + ' / ' + pages.length;
  }
  pager.firstElementChild.onclick = () => renderGuide(page - 1);
  pager.lastElementChild.onclick = () => renderGuide(page + 1);
  window.addEventListener('resize', () => renderGuide());
  renderGuide();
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
