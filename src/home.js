(() => {
  const home = document.querySelector('.start-page');
  const button = home.querySelector('.home-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // A saved reading position shortens the hero, even at the same viewport size.
  const scene = home.querySelector('.home-drift');
  const title = home.querySelector('h1'), search = home.querySelector('.question-box');
  const measure = new ResizeObserver(() => {
    const frame = scene.getBoundingClientRect(), heading = title.getBoundingClientRect();
    const box = search.getBoundingClientRect();
    if (!frame.width || !box.width) return;
    const sky = heading.top-frame.top, titleGap = heading.left-frame.left, searchGap = box.left-frame.left;
    scene.style.setProperty('--sky',sky+'px');
    scene.style.setProperty('--title-gap',titleGap+'px');
    scene.style.setProperty('--search-top',box.top-frame.top+'px');
    scene.style.setProperty('--search-gap',searchGap+'px');
    scene.classList.toggle('flank-title',titleGap > sky);
    scene.classList.toggle('flank-search',searchGap >= 68);
  });
  for (const node of [scene,title,search]) measure.observe(node);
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
  shelf.querySelector('h2').translate = false;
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
    const rows = view.tools.savedTopics().filter(item => item.snippet || !entry ||
      item.href !== entry.file + entry.hash && item.href !== entry.file + '#' + entry.sectionId);
    shelf.querySelector('h2').textContent = text('Bookmarks');
    shelf.hidden = !rows.length;
    personal.hidden = resume.hidden && shelf.hidden;
    list.replaceChildren(...rows.map(({href,label,snippet}) => {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (snippet) {
        a.dataset.snippet = snippet.id;
        a.setAttribute('aria-label',text('Snippet')+' · '+label);
        a.innerHTML = view.tools.scissors+'<span></span>';
        a.lastElementChild.textContent = label;
      }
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
  // A fixed frame shared by the three galleries. The destination changes
  // immediately. Only the pictures fade, including on a tab change.
  const galleries = [...home.querySelectorAll('.start-guide')];
  let activePhoto, outgoing, fade, revision = 0;
  function resetPhoto() {
    revision++;
    fade?.cancel();
    fade = null;
    outgoing?.remove();
    outgoing = null;
    if (activePhoto) activePhoto.style.removeProperty('opacity');
  }
  viewCleanup(resetPhoto);
  listen(window,'home-motion',resetPhoto);
  async function paint(next) {
    if (activePhoto === next) return;
    const old = outgoing || activePhoto;
    const opacity = old && getComputedStyle(old).opacity;
    resetPhoto();
    const ticket = revision;
    activePhoto = next;
    if (!next || !next.getClientRects().length) return;
    const image = next.querySelector('img');
    image.loading = 'eager';
    if (document.querySelector('.start-page.motion-paused') || document.documentElement.hasAttribute('data-resuming')) return;

    // Preserve the last decoded picture during fast pointer and keyboard changes.
    const previous = old?.querySelector('img');
    if (previous?.naturalWidth && previous.src !== image.src) {
      outgoing = document.createElement('div');
      outgoing.className = old.className;
      outgoing.setAttribute('aria-hidden','true');
      outgoing.inert = true;
      outgoing.append(previous.cloneNode());
      outgoing.style.opacity = opacity;
      next.parentElement.append(outgoing);
    }
    next.style.opacity = '0';
    try { await image.decode(); } catch { /* Let the native image fallback show. */ }
    if (ticket !== revision) return;
    if (outgoing) {
      const exit = fade = outgoing.animate({opacity:[opacity,0]},{duration:100,easing:'ease-in',fill:'forwards'});
      try { await exit.finished; } catch { return; }
      if (fade !== exit) return;
      outgoing.remove();
      outgoing = null;
    }
    next.style.removeProperty('opacity');
    fade = next.animate({opacity:[0,1]},{duration:160,easing:'ease-out'});
  }
  for (const gallery of galleries) {
    const tasks = gallery.querySelectorAll('[data-scene]');
    const previews = [...gallery.querySelectorAll('[data-preview]')];
    function preview(task) {
      for (const el of tasks) el.classList.toggle('previewing',el === task);
      const next = previews.find(el=>el.dataset.preview === task.dataset.scene);
      for (const el of previews) el.hidden = el !== next;
      paint(next);
    }
    for (const task of tasks) {
      task.addEventListener('focus',()=>preview(task));
      task.addEventListener('pointerenter',()=>preview(task));
    }
    tasks[0].classList.add('previewing');
  }
  let open = -1;
  function show(i) {
    open = i;
    controls.forEach((button,n) => {
      button.setAttribute('aria-expanded',String(i === n));
      panels[n].hidden = i !== n;
    });
    home.classList.toggle('browsing',i >= 0);
    paint(panels[i]?.querySelector('[data-preview]:not([hidden])'));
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
    const switchingGallery = panels[open]?.querySelector('.start-photos')?.getClientRects().length &&
      panels[target]?.querySelector('.start-photos');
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
    else if (!switchingGallery && panels[i].getBoundingClientRect().bottom > innerHeight) {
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
