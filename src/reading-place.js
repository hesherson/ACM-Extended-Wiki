// Only the last reading position is shared between visits. A tab's own
// history entry takes precedence on reload, even if a second tab was used.
function readingPlace({side,library,pages,fileOf}) {
  const key = 'acm.reader.1:' + new URL('.',location.href).pathname;
  const root = document.documentElement;
  const url = new URL(location.href);
  const physical = url.pathname.split('/').pop() || 'index.html';
  const requested = fileOf(url);
  const type = performance.getEntriesByType('navigation')[0]?.type;
  const returning = type === 'reload' || type === 'back_forward';
  const home = requested === 'index.html' && !url.hash && !url.search;
  const get = () => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const last = (returning && history.state?.readingPlace) || get();
  const learn = url.searchParams.get('learn') === '1';
  const matches = last?.file === requested && last.hash === url.hash && last.learn === learn && !!last.practice === (url.searchParams.get('practice') === '1');
  // Explicit bookmarks always win. Only an unaddressed visit to Home resumes
  // a different file. Clicking Home inside the reader never runs this code.
  const resume = last && pages.has(last.file) && typeof last.hash === 'string' &&
    (home || (matches && (returning || !url.hash && !url.search))) ? last : null;
  const file = resume?.file || (pages.has(requested) ? requested : physical);
  const boot = new URL(location.href);
  if (resume) {
    boot.hash = resume.hash;
    if (resume.learn) boot.searchParams.set('learn','1');
    if (resume.practice) boot.searchParams.set('practice','1');
  }
  if (file !== physical) {
    if (boot.protocol === 'file:') boot.searchParams.set('guide',file);
    else boot.pathname = new URL(file,boot).pathname;
  }
  const topics = [...library.querySelectorAll('details.nav-topic')];
  const branches = [...library.querySelectorAll('button[aria-controls]')];
  const id = el => el.querySelector('.guide-row a')?.id || el.querySelector('[data-a]')?.dataset.a;
  const opened = nodes => nodes.filter(el=>el.open).map(id);
  const outline = () => [...document.querySelectorAll('#sbList details.nav-topic')];
  const details = () => [...document.querySelectorAll('main .sec details:not([data-extra-stats])')];
  let active = false, delayed, restoring = false;
  function snapshot() {
    const current = new URL(location.href);
    const experiment = root.classList.contains('zone-view');
    const origin = experiment ? history.state?.acmeReader : null;
    const list = document.getElementById('sbList');
    const state = {
      file: fileOf(current), hash: current.hash, learn: current.searchParams.get('learn') === '1',
      practice:current.searchParams.get('practice') === '1',
      y:window.scrollY, side:side.scrollTop, top:library.scrollTop,
      topicVersion:2, topics:opened(topics),
      expanded:branches.filter(el=>el.getAttribute('aria-expanded')==='true').map(el=>el.getAttribute('aria-controls')),
      outline:opened(outline()), rail:list?.scrollTop || 0,
      disclosures:details().map(el=>el.open),
      medication:list?.querySelector('.med-index')?.scrollTop || 0
    };
    if (experiment) {
      state.preview = {
        origin, y:document.getElementById('previewContent').scrollTop,
        top:side.querySelector('.experiment-list')?.scrollTop || 0,
        groups:[...side.querySelectorAll('.experiment-list details')].map(el=>el.open)
      };
    }
    return state;
  }
  const panels = main => [...main.querySelectorAll('.sec details:not(.nerd-stats,[data-extra-stats])')];
  function restorePanels(main, open) {
    if (!Array.isArray(open)) return;
    const list = panels(main);
    if (list.length === open.length) list.forEach((panel,i) => { panel.open = open[i]; });
  }
  // Keep the current history entry fresh between clicks. Browser Back and
  // Forward can leave without a final click or a pagehide event.
  function rememberEntry(main, readingPlace) {
    const state = history.state || {};
    const guideOpen = main?.classList.contains('lesson-active') ? panels(main).map(el=>el.open) : undefined;
    if (!readingPlace && state.guideY === scrollY && guideOpen?.length === state.guideOpen?.length &&
        !guideOpen?.some((open,i)=>open !== state.guideOpen[i])) return;
    const next = {...state,guideY:scrollY,guideOpen};
    if (readingPlace) next.readingPlace = readingPlace;
    try { history.replaceState(next,''); } catch {}
  }
  function save(entry = false) {
    if (!active || restoring || root.hasAttribute('data-preparing')) return;
    clearTimeout(delayed);
    const main = document.querySelector('main.lesson-active:not([hidden])');
    if (main && (main.querySelector('[data-departing]') || root.matches('[data-guide-turn],[data-swipe-commit]'))) {
      if (!entry) schedule();
      return;
    }
    const value = snapshot();
    try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* Storage can be disabled. */ }
    if (main && !value.preview) rememberEntry(main,entry ? value : null);
    else if (entry) {
      try { history.replaceState({...history.state,readingPlace:value},''); } catch {}
    }
  }
  window.addEventListener('click',event => {
    if (event.button || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link?.hash || link.hash === location.hash) return;
    const main = document.querySelector('main.lesson-active:not([hidden])');
    if (main && !main.querySelector('[data-departing]')) rememberEntry(main);
  },true);
  function schedule() {
    if (!active || restoring || document.hidden) return;
    clearTimeout(delayed);
    delayed = setTimeout(save,130);
  }
  function prepare() {
    const state = {...history.state};
    if (resume?.preview?.origin) state.acmeReader = resume.preview.origin;
    if (boot.href !== location.href || state.acmeReader) history.replaceState(state,'',boot);
    if (!resume) return;
    restoring = true;
    root.setAttribute('data-resuming','');
    library.setAttribute('data-restoring','');
    if (Array.isArray(resume.topics)) {
      const saved = new Set(resume.topics);
      // Groups use their first guide as the key. Physics previously led
      // Training, so keep Training open and carry over any expanded physics.
      if (!resume.topicVersion && saved.delete('page-physics')) {
        saved.add('page-zeus');
        if (file === 'physics.html' || file === 'physics-flight.html' ||
            resume.expanded?.includes('sections-physics')) saved.add('page-physics');
      }
      for (const el of topics) el.open = saved.has(id(el));
    }
    if (Array.isArray(resume.expanded)) {
      for (const button of branches) {
        button.setAttribute('aria-expanded',String(resume.expanded.includes(button.getAttribute('aria-controls'))));
      }
    }
    document.getElementById('sbList')?.setAttribute('data-restoring','');
  }
  function ready(view) {
    active = true;
    if (!resume || view.signal.aborted) { schedule(); return; }
    const list = document.getElementById('sbList');
    const preview = resume.preview;
    if (Array.isArray(resume.disclosures)) {
      const entries = details();
      if (entries.length === resume.disclosures.length) {
        entries.forEach((el,i) => { el.open = !!resume.disclosures[i]; });
      }
    }
    if (Array.isArray(resume.outline)) {
      for (const el of outline()) el.open = resume.outline.includes(id(el));
    }
    if (Array.isArray(preview?.groups)) {
      side.querySelectorAll('.experiment-list details').forEach((el,i) => {el.open = preview.groups[i] ?? true;});
    }
    function position() {
      if (!restoring || view.signal.aborted) return;
      library.scrollTop = resume.top || 0;
      side.scrollTop = resume.side || 0;
      if (list) {
        list.scrollTop = resume.rail || 0;
        const med = list.querySelector('.med-index');
        if (med) med.scrollTop = resume.medication || 0;
      }
      if (preview) {
        document.getElementById('previewContent').scrollTop = preview.y || 0;
        const tree = side.querySelector('.experiment-list');
        if (tree) tree.scrollTop = preview.top || 0;
      } else {
        window.scrollTo({top:resume.y || 0,behavior:'instant'});
      }
    }
    function release() {
      if (!restoring) return;
      restoring = false;
      root.removeAttribute('data-resuming');
      library.removeAttribute('data-restoring');
      list?.removeAttribute('data-restoring');
      schedule();
    }
    // Allow the initial fragment, translated fonts and two layout frames to
    // settle. Reader input always has priority over a pending restoration.
    position();
    for (const type of ['pointerdown','touchstart','keydown','wheel']) {
      view.listen(window,type,release,{once:true,capture:true,passive:true});
    }
    view.cleanup(release);
    requestAnimationFrame(() => {
      position();
      requestAnimationFrame(() => { position(); release(); });
    });
  }
  for (const event of ['scroll','toggle','click','hashchange','popstate','wiki-language-change']) {
    window.addEventListener(event,schedule,{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',() => { if (document.hidden) save(true); });
  window.addEventListener('pagehide',()=>save(true));
  return {file,boot,resume,prepare,ready,schedule,rememberEntry,restorePanels};
}
