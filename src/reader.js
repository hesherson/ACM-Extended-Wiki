// Reveal short lists after their control moves. Animate only the leading
// rows and leave layout, scrolling and keyboard selection synchronous.
function revealWikiRows(rows, {parts = false, columns = 1, upward = false, tree = false, id = 'wiki-row'} = {}) {
  if (!matchMedia('screen and (prefers-reduced-motion: no-preference)').matches ||
      document.documentElement.hasAttribute('data-resuming')) return () => {};
  const entries = [...rows];
  const animations = [];
  const lastRow = Math.ceil(entries.length / columns) - 1;
  const start = upward ? Math.max(0,(lastRow-7)*columns) : 0;
  const end = upward ? entries.length : Math.min(entries.length,8 * columns);
  for (let i = start; i < end; i++) {
    const row = entries[i];
    const index = Math.floor(i / columns);
    const step = upward ? lastRow - index : index;
    if (row.hidden || row.matches(':focus,[aria-selected=true],[aria-checked=true],[aria-pressed=true]')) continue;
    for (const part of parts ? row.children : [row]) {
      if (part.hidden) continue;
      for (const old of part.getAnimations()) if (old.id === id) old.cancel();
      // A tree's expanding container supplies the movement. Translating
      // individual rows would separate the connectors between them.
      const frames = tree ? {opacity:[.24,1]} : {
        opacity:[.32,1],translate:[upward ? '0 5px' : '0 -5px','none']
      };
      animations.push(part.animate(frames,{
        id,duration:tree ? 95 : 155,delay:tree ? step*6 : 24+step*15,fill:'backwards',easing:'cubic-bezier(.2,.75,.2,1)'
      }));
    }
  }
  return () => animations.forEach(animation => animation.cancel());
}

// Articles have a shorter lifetime than the library, language controls and
// preview. Tie their global listeners and asynchronous work to one visit.
function guideLifetime(file, initial, fromHistory) {
  const controller = new AbortController();
  const {signal} = controller;
  const disposers = [], mounted = [], landings = [];
  const cleanup = fn => disposers.push(fn);
  function listen(target, type, fn, options) {
    const config = typeof options === 'boolean' ? {capture:options} : options;
    target?.addEventListener(type,fn,{...config,signal});
  }
  function observer(Type) {
    if (!Type) return;
    return class extends Type {
      constructor(callback,options) {
        super((...args) => { if (!signal.aborted) callback(...args); },options);
        cleanup(() => this.disconnect());
      }
    };
  }
  function tasks(start, cancel, repeat = false) {
    const pending = new Set();
    cleanup(() => pending.forEach(id => cancel(id)));
    return [(callback,...params) => {
      if (signal.aborted) return 0;
      const id = start((...args) => {
        if (!repeat) pending.delete(id);
        if (!signal.aborted) callback(...args);
      },...params);
      pending.add(id);
      return id;
    }, id => { pending.delete(id); cancel(id); }];
  }
  const [frame, stopFrame] = tasks(requestAnimationFrame,cancelAnimationFrame);
  const [later, stopLater] = tasks(setTimeout,clearTimeout);
  const [repeat, stopRepeat] = tasks(setInterval,clearInterval,true);
  return {
    slug:file.slice(0,-5), path:new URL(file,location.href).pathname,
    initial, fromHistory, signal, listen, on:listen, cleanup,
    requestAnimationFrame:frame, cancelAnimationFrame:stopFrame,
    setTimeout:later, clearTimeout:stopLater, setInterval:repeat, clearInterval:stopRepeat,
    MutationObserver:observer(window.MutationObserver),
    ResizeObserver:observer(window.ResizeObserver),
    IntersectionObserver:observer(window.IntersectionObserver),
    afterMount:fn => mounted.push(fn),
    // Resolve the final text position after every control has reacted to
    // the link, but before the browser captures the incoming article.
    atLanding(fn) {
      if (document.documentElement.dataset.linkMove === 'layout') landings.push(fn);
      else frame(fn);
    },
    land() {
      for (const fn of landings.splice(0)) fn();
      this.syncReading?.();
    },
    finish() { this.ready = true; for (const fn of mounted) fn(); },
    dispose() {
      controller.abort();
      for (const fn of disposers.reverse()) fn();
    }
  };
}

function startReader(mountGuide, startShell) {
  const side = document.getElementById('sideNav');
  const library = side.querySelector('.library');
  const base = new URL('.',location.href);
  const offline = location.protocol === 'file:';
  const fileOf = url => (offline && url.searchParams.get('guide')) ||
    url.pathname.slice(base.pathname.length) || 'index.html';
  const pages = new Set([...side.querySelectorAll('.shortcuts a,.guide-row a')].map(a=>a.getAttribute('href')));
  const data = document.getElementById('guide-data');
  let file = location.pathname.slice(base.pathname.length) || 'index.html';
  const tools = readerTools({side,library,pages,fileOf});
  const place = readingPlace({side,library,pages,fileOf});
  let view, pending = 0;
  const footer = document.querySelector('main > footer');
  const canonical = document.querySelector('link[rel=canonical]');
  const defaultSearch = document.querySelector('#q').placeholder;
  const catalog = window.WikiGuides || !data || data.dataset.failed ? Promise.resolve() : new Promise(resolve => {
    data.addEventListener('load',() => resolve(window.WikiGuides),{once:true});
    data.addEventListener('error',() => resolve(null),{once:true});
  });

  // Change only the departing and arriving branches, never their disclosure state.
  function branch(name, active) {
    const link = side.querySelector('.shortcuts a[href="'+name+'"],.guide-row a[href="'+name+'"]');
    if (!link) return;
    link.classList.toggle('on',active);
    if (active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
    const group = link.closest('.guide-branch') || library.querySelector('[data-shortcut="'+name+'"]');
    if (!group) return;
    if (group.dataset.shortcut) group.hidden = !active;
    for (const a of group.querySelectorAll('.guide-jumps a, .skill-links a')) {
      a.classList.remove('on');
      a.removeAttribute('aria-current');
      a.setAttribute('href',(active ? '' : name) + a.hash);
      if (active && !a.closest('.skill-links')) a.dataset.jump = a.hash.slice(1);
      else delete a.dataset.jump;
    }
  }

  function mount(initial, fromHistory, virtual = false, entry = initial && place.resume) {
    view = guideLifetime(file,initial,fromHistory);
    view.virtual = virtual;
    view.tools = tools;
    view.restorePanels = place.restorePanels;
    view.cancelGuideTurn = cancelGuideTurn;
    view.previous = tools.takePrevious();
    view.resuming = !!entry;
    view.readingPlace = place.latest;
    mountGuide(view);
    WikiField.mount(view);
    tools.mount(view);
    WikiLanguage.mount(initial && !view.virtual ? undefined : window.WikiGuides[file].title);
    view.finish();
  }

  function installArticle(record,name,open) {
    const template = document.createElement('template');
    template.innerHTML = record.html;
    const main = template.content.querySelector('main');
    // Restore the exact history entry before layout so expanding a panel
    // cannot shift the paragraph after the saved scroll position is applied.
    place.restorePanels(main,open);
    document.getElementById('secbar')?.remove();
    main.append(footer);
    document.getElementById('mainContent').replaceWith(template.content);
    branch(file,false);
    file = name;
    branch(file,true);
    canonical.href = new URL(file,canonical.href).href;
    return main;
  }

  function display(url, name, fromHistory, direction, entry) {
    const record = window.WikiGuides?.[name];
    if (!record) { location.assign(url.href); return; }
    const preview = !document.getElementById('previewContent').hidden;
    if (preview) window.dispatchEvent(new Event('wiki:leave-preview'));
    const position = [library.scrollTop,side.scrollTop];
    const previous = document.getElementById('mainContent');
    const oldTitle = direction && document.getElementById('sbCur')?.textContent;
    if (!fromHistory) {
      // Flush the guide before pushing Home, even if the last scroll has
      // not reached the regular save timer yet.
      if (!preview && name === 'index.html' && file !== name) place.save(true);
      else place.rememberEntry(previous);
      // Local documents can update their query and fragment, but the browser
      // does not permit pushState to change the path of an extracted file.
      if (offline) {
        url.pathname = location.pathname;
        if (url.pathname !== new URL(name,base).pathname) url.searchParams.set('guide',name);
      }
      history.pushState(null,'',url);
    }
    const y = fromHistory ? history.state?.guideY : undefined;
    const focus = document.activeElement;
    const keepFocus = side.contains(focus) && !side.inert;
    tools.remember();
    view.dispose();
    // A history entry with a saved sidebar query will reopen the drawer
    // after the new article is attached. Do not dismiss the incoming search.
    if (document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
    previous.querySelectorAll('audio,video').forEach(el => el.pause());
    document.getElementById('glpop').hidden = true;
    document.getElementById('veil').classList.remove('on');
    const q = document.getElementById('q');
    q.value = '';
    q.placeholder = defaultSearch;
    q.setAttribute('aria-label',defaultSearch);
    document.getElementById('qr').hidden = true;
    const main = installArticle(record,name,fromHistory && history.state?.guideOpen);
    scrollTo({top:0,behavior:'instant'});
    if (entry) place.prepare(entry);
    mount(false,fromHistory,false,entry);
    if (entry) place.ready(view,entry);
    else place.schedule();
    if (!keepFocus && !history.state?.wikiSearch && !document.querySelector('dialog[open]')) {
      main.focus({preventScroll:true});
    }
    if (Number.isFinite(y)) {
      scrollTo({top:y,behavior:'instant'});
      view.requestAnimationFrame(() => scrollTo({top:y,behavior:'instant'}));
    }
    if (!entry) {
      library.scrollTop = position[0];
      // Back can reopen mobile search during mount. Keep its results in view.
      if (!document.body.classList.contains('nav-open')) side.scrollTop = position[1];
    }
    if (!document.documentElement.hasAttribute('data-swipe-commit') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (direction) view.slideTitle?.(oldTitle,direction);
      else window.WikiPageEntry(main);
    }
  }

  // Keep the live sidebars in place. Capture the old article without
  // duplicating controls, IDs or media while the next guide slides into view.
  const root = document.documentElement;
  let turn;
  function stopTurn() {
    if (!turn) return;
    turn.skipTransition();
    turn = null;
    root.removeAttribute('data-guide-turn');
    root.removeAttribute('data-link-move');
    root.style.removeProperty('--guide-offset');
    root.style.removeProperty('--guide-top');
    root.style.removeProperty('--guide-out-top');
    root.style.removeProperty('--guide-rise');
  }
  function cancelGuideTurn() {
    pending++;
    stopTurn();
  }
  function moveArticle(swap,current,direction,jump,shift = 0) {
    if (root.hasAttribute('data-swipe-commit') || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    const main = document.getElementById('mainContent');
    const top = main.getBoundingClientRect().top + shift;
    const lesson = jump && main.querySelector('.lesson-step:not([hidden])');
    const bar = innerWidth < 1200 && document.getElementById('secbar');
    const inset = bar ? bar.getBoundingClientRect().bottom : 0;
    root.style.setProperty('--guide-top',inset+'px');
    root.dataset.guideTurn = direction > 0 ? 'next' : 'previous';
    if (jump) root.dataset.linkMove = 'capture';
    const update = () => {
      if (!current()) return;
      if (jump) root.dataset.linkMove = 'layout';
      swap();
      if (jump) {
        view.land();
        root.dataset.linkMove = 'moving';
      }
      // Both captures share the incoming origin. Correct the old snapshot
      // for the scroll difference, including interrupted pull gestures.
      const incoming = document.getElementById('mainContent').getBoundingClientRect().top;
      const distance = Math.max(0,innerHeight-inset);
      const same = lesson && lesson.isConnected && !lesson.hidden;
      const delta = top-incoming;
      // A saved quote can be below the viewport even if the enclosing
      // heading is above it. Follow the measured words in that case.
      if (same && delta) {
        direction = Math.sign(delta);
        root.dataset.guideTurn = direction > 0 ? 'next' : 'previous';
      }
      const rise = same && Math.abs(delta)<=distance ? delta : direction*(distance+24);
      root.style.setProperty('--guide-offset',delta+'px');
      root.style.setProperty('--guide-out-top',top+'px');
      root.style.setProperty('--guide-rise',rise+'px');
    };
    let transition;
    if (document.startViewTransition) {
      transition = document.startViewTransition(update);
      transition.ready.catch(error => { if (error.name !== 'AbortError') throw error; });
    } else {
      // Older browsers keep the destination opaque during the short glide.
      update();
      const slide = document.getElementById('mainContent').animate(
        {translate:['0 '+direction*64+'px','none']},
        {duration:400,easing:'cubic-bezier(.35,.02,.2,1)'});
      transition = {skipTransition:()=>slide.cancel(),finished:slide.finished.catch(()=>{})};
    }
    turn = transition;
    const complete = () => { if (turn === transition) stopTurn(); };
    transition.finished.then(complete,complete);
  }
  // Search and saved links reveal the destination immediately. Ordinary
  // links leave the tree in place until the reader scrolls the article.
  function followResult() {
    tools.showTopics();
    const id = pending;
    view.atLanding(() => {
      if (id === pending) view.revealResult();
    });
  }
  function jumpWithin(url,target,link,follow) {
    const id = pending, oldURL = location.href;
    const current = () => pending === id && location.href === oldURL;
    const previous = document.querySelector('main.lesson-active .lesson-step:not([hidden])');
    const above = previous && !previous.contains(target)
      ? target.compareDocumentPosition(previous) & Node.DOCUMENT_POSITION_FOLLOWING
      : target.getBoundingClientRect().top < innerHeight/2;
    moveArticle(() => {
      if (url.hash !== location.hash) {
        if (!link.getAttribute('href').startsWith('#')) place.rememberEntry(document.getElementById('mainContent'));
        const next = new URL(oldURL);
        next.hash = url.hash;
        history.pushState(null,'',next);
      }
      // Native fragment navigation would scroll to an intermediate heading.
      // Notify the existing controls once, including repeat visits.
      const event = new HashChangeEvent('hashchange',{oldURL,newURL:location.href});
      event.guideLink = true;
      window.dispatchEvent(event);
      if (!url.hash) scrollTo({top:0,behavior:'instant'});
      if (follow) followResult();
    },current,above ? -1 : 1,true);
  }
  // A second click, Back, or a local topic jump can win while the browser
  // is still taking the outgoing snapshot. Only the newest request may mount.
  function navigate(url, name, fromHistory, {direction = 0, entry = null, branchLink, follow} = {}) {
    cancelGuideTurn();
    const id = pending, origin = location.href;
    const current = () => pending === id && location.href === origin;
    const shift = view.turnShift || 0;
    const resume = tools.takePrevious();
    const show = () => {
      if (!current()) return;
      const swap = () => {
        if (direction < 0) tools.setPrevious(resume);
        display(url,name,fromHistory,direction,entry);
        // Use the new guide's outline only after the requested navigation wins.
        if (branchLink) view.expandSelection?.(branchLink);
        if (follow) followResult();
      };
      if (!window.WikiGuides?.[name] || entry || fromHistory || root.classList.contains('zone-view')) return swap();
      const order = [...pages];
      const travel = direction || (order.indexOf(name) < order.indexOf(file) ? -1 : 1);
      moveArticle(swap,current,travel,!direction,shift);
    };
    const expanding = branchLink && library.contains(branchLink) && view.openLibrary(branchLink);
    if (!window.WikiGuides) catalog.then(show);
    else if (expanding && !side.inert && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Mount after the sidebar has moved so the first frames are free
      // to paint. A second selection or gesture can interrupt the move.
      const move = movingTrees.get(library);
      function afterOpen() {
        if (!current()) return;
        if (move && movingTrees.get(library) === move) requestAnimationFrame(afterOpen);
        else setTimeout(show,0);
      }
      requestAnimationFrame(afterOpen);
    } else show();
  }
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (offline && url.searchParams.has('wiki-language') && url.searchParams.get('wiki-language') !== WikiLanguage.current) {
      url.searchParams.set('wiki-language',WikiLanguage.current);
      history.replaceState(history.state,'',url);
    }
    const name = fileOf(url);
    if (name !== file && pages.has(name)) navigate(url,name,true);
    else cancelGuideTurn();
  },true);
  // Settle a partly scrolled lesson before any shortcut or preview captures
  // its return position. This must run before the link's own click handler.
  window.addEventListener('click',event=>{
    if (event.button || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const intent = event.target.closest('a[href],.zone-link');
    if (!intent || intent.target || intent.hasAttribute('download')) return;
    cancelGuideTurn();
    view.finishLesson?.();
    if (intent.matches('.zone-link') && !root.classList.contains('zone-view')) place.save(true);
  },true);
  // Run after menu handlers, including history capture on a search result.
  document.addEventListener('click',event=>{
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const branchLink = library.contains(link) || link.matches('#sbList a[data-a]') ? link : null;
    const url = new URL(link.href);
    if (url.origin !== base.origin || url.protocol !== base.protocol || !url.pathname.startsWith(base.pathname)) return;
    const name = fileOf(url);
    if (!pages.has(name)) return;
    const saved = link.closest('.saved-row,#home-saved-list');
    const follow = !!(saved || link.closest('#qr,.guide-results,.split-topic'));
    const local = link.getAttribute('href').startsWith('#');
    if (local || (branchLink && name === file)) {
      if (library.contains(link)) view.openLibrary(link);
      if (branchLink) view.expandSelection?.(branchLink);
    }
    if (name === file && !root.classList.contains('zone-view') && !root.hasAttribute('data-swipe-commit')) {
      const target = url.hash ? document.getElementById(url.hash.slice(1)) :
        (follow || branchLink) && document.querySelector('#mainContent h1');
      if (target && (target.closest('main.lesson-active,main.page-glossary') || saved)) {
        event.preventDefault();
        jumpWithin(url,target,link,follow);
        return;
      }
    }
    if (follow && name === file) tools.showTopics();
    if (local) return;
    if (url.hash && url.href === location.href) return;
    event.preventDefault();
    if (url.hash && ((name === file && url.search === location.search) ||
        document.getElementById(url.hash.slice(1))?.closest('#experimental-zone'))) {
      if (url.hash !== location.hash) location.hash = url.hash;
      return;
    }
    if (offline) WikiLanguage.carryLanguage(url);
    const direction = link.matches('.lesson-next') ? 1 :
      link.matches('#previous-guide,[data-direction="previous"]') ? -1 : 0;
    const entry = link.hasAttribute('data-continue-reading') && place.latest();
    navigate(url,name,false,{
      direction, branchLink, follow,
      entry:entry && entry.file === name && entry.hash === url.hash ? entry : null
    });
  });
  function begin() {
    const virtual = place.file !== file;
    if (virtual) {
      const record = window.WikiGuides?.[place.file];
      if (!record) {
        // A missing catalog still leaves every standalone article usable.
        const fallback = new URL(place.file,base);
        fallback.hash = place.boot.hash;
        if (place.boot.searchParams.has('learn')) fallback.searchParams.set('learn','1');
        if (place.boot.searchParams.has('practice')) fallback.searchParams.set('practice','1');
        location.replace(fallback);
        return;
      }
      installArticle(record,place.file);
    }
    place.prepare();
    mount(true,false,virtual);
    startShell();
    pinLibrary(library,side);
    traceTree(library);
    const initial = view;
    window.WikiReadingReady = () => place.ready(initial);
    if (!document.documentElement.hasAttribute('data-preparing')) window.WikiReadingReady();
  }
  if (place.file !== file && !window.WikiGuides) {
    // This request is now the first article, not a speculative download.
    if (data) data.fetchPriority = 'high';
    return catalog.then(begin);
  }
  begin();
}
