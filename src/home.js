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
  listen(reduced, 'change', update);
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

// Use the same destinations and labels as guide search. Never invent a
// recommendation or display an empty shelf on a reader's first visit.
(() => {
  const personal = document.querySelector('.home-personal');
  const resume = personal.querySelector('.home-continue');
  const link = resume.querySelector('a');
  const shelf = personal.querySelector('.home-saved');
  const list = shelf.querySelector('nav');
  const more = shelf.querySelector('button');
  const text = label => WikiLanguage.text(label);
  function destination(entry) {
    const {file,hash,sectionId} = entry;
    const page = IDX.find(row => row.f === file && !row.a);
    const label = page ? text(page.p) : '';
    const lookup = id => IDX.find(row => row.f === file && row.a === id)?.h;
    const ids = hash.slice(1).split('+');
    const title = (file === 'medications.html' ? ids.map(lookup).filter(Boolean).join(' + ') :
      lookup(sectionId) || lookup(ids[0])) || label;
    const params = new URLSearchParams();
    if (entry.learn) params.set('learn','1');
    if (entry.practice) params.set('practice','1');
    const name = text(title);
    const mode = entry.learn ? text('Start here') : entry.practice ? text('Practice') : '';
    return {href:file + (params.size ? '?' + params : '') + hash, name,
      group:[mode,label !== name ? label : ''].filter(Boolean).join(' > ')};
  }
  function updateShelf() {
    const expanded = more.getAttribute('aria-expanded') === 'true';
    more.textContent = text(expanded ? 'Show less' : 'View all');
    for (const [i,row] of Array.from(list.children).entries()) row.hidden = i >= 3 && !expanded;
  }
  function render() {
    const entry = view.readingPlace();
    resume.hidden = !entry;
    if (entry) {
      const item = destination(entry);
      link.setAttribute('href',item.href);
      link.querySelector('strong').textContent = item.name;
      link.querySelector('small').textContent = item.group;
    }
    const rows = view.tools.savedTopics().filter(item => !entry ||
      item.href !== entry.file + entry.hash && item.href !== entry.file + '#' + entry.sectionId);
    shelf.hidden = !rows.length;
    personal.hidden = resume.hidden && shelf.hidden;
    list.replaceChildren(...rows.map(({href,label}) => {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = text(label);
      return a;
    }));
    more.hidden = rows.length <= 3;
    if (more.hidden) more.setAttribute('aria-expanded','false');
    updateShelf();
  }
  more.translate = false;
  more.addEventListener('click',() => {
    more.setAttribute('aria-expanded',String(more.getAttribute('aria-expanded') !== 'true'));
    updateShelf();
  });
  for (const event of ['wiki-saved-change','wiki-reading-change','wiki-language-change','pageshow']) {
    listen(window,event,render);
  }
  render();
})();

// Each shortcut reveals one list. Keep the original fragments addressable
// from search, reading paths, the Training branch and shared bookmarks.
(() => {
  const home = document.querySelector('.home-guides');
  const strip = home.querySelector('.guide-tabs');
  const controls = [...home.querySelectorAll('.guide-tabs button,.home-utilities button')];
  const panels = controls.map(button => document.getElementById(button.getAttribute('aria-controls')));
  const keys = panels.map(panel => panel.querySelector('h2')?.id || panel.id);
  let open = -1;
  function show(i) {
    open = i;
    controls.forEach((button,n) => {
      button.setAttribute('aria-expanded',String(i === n));
      panels[n].hidden = i !== n;
    });
    home.classList.toggle('browsing',i >= 0);
  }
  function fromURL() {
    const i = keys.indexOf(location.hash.slice(1));
    show(i);
    if (i >= 0 && !view.resuming && !history.state?.wikiSearch) {
      requestAnimationFrame(() => {
        if (i === open && !view.fromHistory) controls[i].parentElement.scrollIntoView({block:'start',behavior:'instant'});
      });
    }
  }
  function activate(i) {
    const target = i === open ? -1 : i;
    const url = new URL(location.href);
    url.hash = target < 0 ? '' : keys[target];
    history.pushState(null,'',url);
    show(target);
    if (target >= 0) {
      revealWikiRows(panels[target].querySelectorAll('.task-link,.home-directory>div'));
    }
    const control = controls[i];
    control.focus({preventScroll:true});
    const row = control.parentElement;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    if (target < 0) window.scrollTo({top:0,behavior});
    else if (panels[i].getBoundingClientRect().bottom > innerHeight) {
      row.scrollIntoView({block:'start',behavior});
    }
  }
  controls.forEach((button,i) => {
    button.id = 'tab-' + keys[i];
    button.hidden = false;
    const panel = panels[i];
    panel.setAttribute('aria-labelledby',button.id);
    button.addEventListener('click', () => activate(i));
    button.addEventListener('keydown', event => {
      const step = getComputedStyle(home).direction === 'rtl' ? -1 : 1;
      const row = controls.filter(b => b.parentElement === button.parentElement);
      const n = row.indexOf(button);
      const next = {ArrowLeft:n-step, ArrowRight:n+step, Home:0, End:row.length-1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const other = row[(next + row.length) % row.length];
      if (other !== button) activate(controls.indexOf(other));
    });
  });
  home.addEventListener('keydown',event => {
    if (event.key === 'Escape' && open >= 0 && !event.defaultPrevented) {
      event.preventDefault();
      activate(open);
    }
  });
  strip.hidden = false;
  fromURL();
  listen(window, 'hashchange', fromURL);
})();
