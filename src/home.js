(() => {
  const home = document.querySelector('.start-page');
  const button = home.querySelector('.home-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  try { paused = localStorage.getItem('acmePauseHome') === '1'; } catch {}
  function update() {
    const label = paused ? 'Resume motion' : 'Pause motion';
    button.hidden = reduced.matches;
    button.title = label;
    button.setAttribute('aria-label', label);
    home.classList.toggle('motion-paused', paused || reduced.matches);
    window.dispatchEvent(new Event('home-motion'));
  }
  button.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('acmePauseHome', paused ? '1' : '0'); } catch {}
    update();
  });
  reduced.addEventListener('change', update);
  new IntersectionObserver(([entry]) => {
    home.classList.toggle('out-of-view', !entry.isIntersecting);
  }).observe(home);
  const shortcut = document.getElementById('mSearch');
  new IntersectionObserver(([entry]) => {
    // Reserve the header space so the title stays put when scrolling.
    shortcut.style.visibility = entry.intersectionRatio >= .5 ? 'hidden' : '';
  }, {rootMargin:'-58px 0px 0px', threshold:.5}).observe(home.querySelector('#q'));
  update();
})();

// Keep all three lists readable without scripts. Deep links, browser history
// and the tab strip share the same panel ids.
(() => {
  const strip = document.querySelector('.guide-tabs');
  const tabs = Array.from(strip.children);
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const keys = panels.map(panel => panel.querySelector('h2').id);
  function select(selected) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === selected));
      tab.tabIndex = i === selected ? 0 : -1;
      panels[i].hidden = i !== selected;
    });
  }
  function fromURL() {
    const selected = keys.indexOf(location.hash.slice(1));
    select(Math.max(0, selected));
    if (selected >= 0) strip.scrollIntoView({block:'nearest'});
  }
  function activate(i) {
    if (panels[i].hidden) {
      history.pushState({}, '', '#' + keys[i]);
      select(i);
    }
    tabs[i].focus({preventScroll:true});
  }
  strip.setAttribute('role','tablist');
  tabs.forEach((tab, i) => {
    tab.id = 'tab-' + keys[i];
    tab.setAttribute('role','tab');
    panels[i].setAttribute('role','tabpanel');
    panels[i].setAttribute('aria-labelledby',tab.id);
    tab.addEventListener('click', () => activate(i));
    tab.addEventListener('keydown', event => {
      const step = getComputedStyle(strip).direction === 'rtl' ? -1 : 1;
      const next = {ArrowLeft:i-step, ArrowRight:i+step, Home:0, End:tabs.length-1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activate((next + tabs.length) % tabs.length);
    });
  });
  strip.hidden = false;
  fromURL();
  window.addEventListener('hashchange', fromURL);
})();
