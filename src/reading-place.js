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
  // Home is a destination in its own right. A reload may restore this tab's
  // history, but only the Continue link can reopen a different document.
  function valid(state) {
    return pages.has(state?.file) && typeof state.hash === 'string' &&
      (!state.hash || state.hash.startsWith('#'));
  }
  function continuation(state) {
    if (!valid(state) || state.file === 'index.html') return null;
    if (!state.preview) return state;
    // Previous releases saved the experimental surface over the article.
    const {preview,...article} = state;
    const from = preview.origin;
    if (!from || typeof from.hash !== 'string' || from.hash && !from.hash.startsWith('#')) return null;
    return {...article,hash:from.hash,y:from.y,top:from.top,side:from.side,expanded:from.expanded};
  }
  let saved;
  try { saved = continuation(JSON.parse(localStorage.getItem(key))); } catch {}
  window.addEventListener('storage',event => {
    if (event.key !== key && event.key !== null) return;
    try { saved = continuation(JSON.parse(event.newValue)); } catch { saved = null; }
    if (document.querySelector('main.page-index')) window.dispatchEvent(new Event('wiki-reading-change'));
  });
  const last = (returning && history.state?.readingPlace) || saved;
  const matches = valid(last) && last.file === requested && last.hash === url.hash &&
    !!last.learn === (url.searchParams.get('learn') === '1') &&
    !!last.practice === (url.searchParams.get('practice') === '1');
  const resume = matches && (returning || !url.hash && !url.search) ? last : null;
  const file = pages.has(requested) ? requested : physical;
  const topics = [...library.querySelectorAll('details.nav-topic')];
  const branches = [...library.querySelectorAll('button[aria-controls]')];
  const id = el => el.querySelector('.guide-row a')?.id || el.querySelector('[data-a]')?.dataset.a;
  const opened = nodes => nodes.filter(el=>el.open).map(id);
  const outline = () => [...document.querySelectorAll('#sbList details.nav-topic')];
  const details = () => [...document.querySelectorAll('main .sec details:not(.profile-rules,[data-extra-stats])')];
  let active = false, delayed, restoring = false;
  // The absolute offset is exact at the same width. A paragraph landmark
  // keeps the same lines in view when the reader rotates a phone or resizes.
  const lesson = () => document.querySelector('main.lesson-active .lesson-step:not([hidden])');
  // A floating screenshot's caption may come before the text in the DOM
  // but move below it on mobile. Track the instructions, never that caption.
  const blocks = step => step.querySelectorAll('p,li,summary,dt,dd,h3,h4');
  function landmark(step) {
    if (!step || scrollY < 1) return;
    const rows = blocks(step);
    const inset = Math.min(innerHeight * .2, 140);
    for (let i = 0; i < rows.length; i++) {
      const box = rows[i].getBoundingClientRect();
      if (!box.height || box.bottom <= inset) continue;
      if (box.top < innerHeight) return {i,top:box.top,width:step.clientWidth};
      break;
    }
  }
  function snapshot() {
    const current = new URL(location.href);
    const experiment = root.classList.contains('zone-view');
    const origin = experiment ? history.state?.acmeReader : null;
    const list = document.getElementById('sbList');
    const step = lesson();
    const state = {
      file: fileOf(current), hash: current.hash, learn: current.searchParams.get('learn') === '1',
      practice:current.searchParams.get('practice') === '1',
      sectionId:step?.querySelector('.sec-head :is(h2,h3)[id]')?.id,
      landmark:landmark(step),
      y:window.scrollY, side:side.scrollTop, top:library.scrollTop,
      topicVersion:2, topics:opened(topics),
      returns:[...treeReturns].map(([title,offset])=>[title.id || id(title.parentElement),offset,!title.id]),
      expanded:branches.filter(el=>el.getAttribute('aria-expanded')==='true').map(el=>el.getAttribute('aria-controls')),
      outline:opened(outline()), rail:list?.scrollTop || 0,
      outlineReturns:[...outlineReturns].map(([row,offset])=>[row.dataset.a || id(row.parentElement),offset,row.matches('summary')]),
      parts:Object.fromEntries([...document.querySelectorAll('#sbList .parts-toggle[data-manual]')]
        .map(button=>[button.getAttribute('aria-controls'),button.getAttribute('aria-expanded')==='true'])),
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
  const panels = main => [...main.querySelectorAll('.sec details:not(.profile-rules,.nerd-stats,[data-extra-stats])')];
  function restorePanels(main, open) {
    if (!Array.isArray(open)) return;
    const list = panels(main);
    if (list.length === open.length) list.forEach((panel,i) => { panel.open = open[i]; });
  }
  // Keep the current history entry fresh between clicks. Browser Back and
  // Forward can leave without a final click or a pagehide event.
  function rememberEntry(main, readingPlace, y = scrollY) {
    const state = history.state || {};
    const guideOpen = main?.classList.contains('lesson-active') ? panels(main).map(el=>el.open) : undefined;
    if (!readingPlace && state.guideY === y && guideOpen?.length === state.guideOpen?.length &&
        !guideOpen?.some((open,i)=>open !== state.guideOpen[i])) return;
    const next = {...state,guideY:y,guideOpen};
    if (readingPlace) next.readingPlace = readingPlace;
    try { history.replaceState(next,''); } catch {}
  }
  // Home and experiments keep their own per-tab refresh state. Neither
  // should replace the article that the reader can continue from Home.
  function rememberGuide(value) {
    if (value.preview || value.file === 'index.html' || !valid(value)) return;
    saved = value;
    try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* In memory only. */ }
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
    rememberGuide(value);
    if (main && !value.preview) rememberEntry(main,entry ? value : null);
    else if (entry) {
      try { history.replaceState({...history.state,readingPlace:value},''); } catch {}
    }
  }
  // Back may arrive before the scroll timer fires. Capture before
  // popstate changes the URL, without touching the destination's history.
  window.navigation?.addEventListener('navigate',event => {
    if (active && !restoring && event.navigationType === 'traverse' && event.destination.sameDocument &&
        fileOf(new URL(event.destination.url)) === 'index.html' && !root.hasAttribute('data-guide-turn')) {
      rememberGuide(snapshot());
    }
  });
  window.addEventListener('click',event => {
    if (event.button || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link?.hash || link.hash === location.hash) return;
    const main = document.querySelector('main.lesson-active:not([hidden])');
    if (!main || main.querySelector('[data-departing]')) return;
    // Focusing a link in a sticky outline can scroll the document just
    // before click. Preserve the last settled paragraph under the outline.
    const y = link.closest('#sbList,.side') ? history.state?.guideY : undefined;
    rememberEntry(main,null,y);
  },true);
  function schedule() {
    if (!active || restoring || document.hidden) return;
    clearTimeout(delayed);
    delayed = setTimeout(save,130);
  }
  function prepare(entry = resume) {
    if (!entry) return;
    if (entry.preview?.origin) history.replaceState({...history.state,acmeReader:entry.preview.origin},'');
    restoring = true;
    root.setAttribute('data-resuming','');
    library.setAttribute('data-restoring','');
    treeReturns.clear();
    for (const [key,offset,summary] of entry.returns || []) {
      const link = document.getElementById(key);
      const title = summary ? link?.closest('.nav-topic')?.querySelector('summary') : link;
      if (library.contains(title) && Number.isFinite(offset)) treeReturns.set(title,offset);
    }
    if (Array.isArray(entry.topics)) {
      const saved = new Set(entry.topics);
      // Groups use their first guide as the key. Physics previously led
      // Training, so keep Training open and carry over any expanded physics.
      if (!entry.topicVersion && saved.delete('page-physics')) {
        saved.add('page-zeus');
        if (entry.file === 'physics.html' || entry.file === 'physics-flight.html' ||
            entry.expanded?.includes('sections-physics')) saved.add('page-physics');
      }
      for (const el of topics) el.open = saved.has(id(el));
    }
    if (Array.isArray(entry.expanded)) {
      for (const button of branches) {
        const target = button.getAttribute('aria-controls');
        // Older snapshots could keep a child expanded inside a closed
        // parent. Restore in tree order so each parent gates its children.
        const open = entry.expanded.includes(target) &&
          !button.closest('details:not([open]),.guide-jumps[inert]');
        button.setAttribute('aria-expanded',String(open));
        const list = document.getElementById(target);
        if (list) list.inert = !open;
      }
    }
    document.getElementById('sbList')?.setAttribute('data-restoring','');
  }
  function ready(view, entry = resume) {
    active = true;
    if (!entry || view.signal.aborted) { schedule(); return; }
    const list = document.getElementById('sbList');
    const preview = entry.preview;
    if (Array.isArray(entry.disclosures)) {
      const entries = details();
      if (entries.length === entry.disclosures.length) {
        entries.forEach((el,i) => { el.open = !!entry.disclosures[i]; });
      }
    }
    if (Array.isArray(entry.outline)) {
      for (const el of outline()) el.open = entry.outline.includes(id(el));
    }
    if (list && entry.outlineReturns) {
      for (const [key,offset,summary] of entry.outlineReturns) {
        const row = list.querySelector('a[data-a="'+CSS.escape(key)+'"]');
        const title = summary ? row?.closest('.nav-topic')?.firstElementChild : row;
        if (title && Number.isFinite(offset)) outlineReturns.set(title,offset);
      }
    }
    if (list && (entry.parts || entry.outline)) {
      for (const button of list.querySelectorAll('.parts-toggle')) {
        const key = button.getAttribute('aria-controls');
        const open = button.closest('details:not([open])') ? false : entry.parts?.[key];
        if (typeof open !== 'boolean') continue;
        button.dataset.manual = '';
        button.setAttribute('aria-expanded',String(open));
        const group = document.getElementById(key);
        group.inert = !open;
        group.hidden = !open;
      }
    }
    if (Array.isArray(preview?.groups)) {
      side.querySelectorAll('.experiment-list details').forEach((el,i) => {el.open = preview.groups[i] ?? true;});
    }
    function position() {
      if (!restoring || view.signal.aborted) return;
      library.scrollTop = entry.top || 0;
      side.scrollTop = entry.side || 0;
      if (list) {
        list.scrollTop = entry.rail || 0;
        const med = list.querySelector('.med-index');
        if (med) med.scrollTop = entry.medication || 0;
      }
      if (preview) {
        document.getElementById('previewContent').scrollTop = preview.y || 0;
        const tree = side.querySelector('.experiment-list');
        if (tree) tree.scrollTop = preview.top || 0;
      } else {
        let top = entry.y || 0;
        const mark = entry.landmark;
        const step = mark && lesson();
        if (step && step.clientWidth !== mark.width && Number.isFinite(mark.top)) {
          const box = blocks(step)[mark.i]?.getBoundingClientRect();
          if (box?.height) top = scrollY + box.top - mark.top;
        }
        window.scrollTo({top,behavior:'instant'});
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
  return {file,boot:url,resume,prepare,ready,schedule,save,rememberEntry,restorePanels,latest:()=>saved || null};
}
