/* Offline handbook. Deep links, browser history and print keep the original document order. */
(() => {
  'use strict';
  const main = document.querySelector('main');
  if (new URLSearchParams(location.search).get('learn') === '1') {
    main.querySelectorAll('.lesson-nav').forEach(nav => { nav.hidden = false; });
  }
  // Each bag or kit size has its own inventory image and weight.
  main.addEventListener('change', event => {
    const field = event.target;
    if (!field.matches('.gear-variant')) return;
    const row = field.closest('.gear-row');
    const choice = field.selectedOptions[0];
    row.dataset.key = choice.value;
    row.querySelector('.gear-icon').src = choice.dataset.img;
    const value = row.querySelector('.gear-weight bdi');
    if (value) value.textContent = choice.dataset.weight;
  });
  const desktop = matchMedia('(min-width: 820px)');
  const wide = matchMedia('(min-width: 1200px)');
  const menu = document.querySelector('.library');
  const inMedication = ['medications','infusions'].includes(view.slug);
  document.querySelector('.shortcuts a[href="medications.html"]').classList.toggle('on',inMedication);
  const preferences = document.querySelector('.preferences');
  const rail = document.querySelector('#secbar');
  const list = document.querySelector('#sbList');
  const picker = document.querySelector('#sbNow');
  const label = document.querySelector('#sbCur');
  const target = () => {
    try { return document.getElementById(decodeURIComponent(location.hash.slice(1))); }
    catch { return null; }
  };
  const create = (tag, name, text) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (text) el.textContent = text;
    return el;
  };
  function panelTop(panel, box) {
    if (panel !== list || !wide.matches || !rail.classList.contains('guide-rail')) return box.top;
    return list.querySelector('.outline-head').getBoundingClientRect().bottom;
  }
  const position = (el, parent) => {
    if (!el || !parent || !parent.clientHeight || parent.hasAttribute('data-restoring')) return;
    if (getComputedStyle(parent).overflowY === 'visible') {
      if (parent === menu) parent = side;
      else if (parent.classList.contains('med-index')) parent = list;
    }
    const link = el.getBoundingClientRect(), box = parent.getBoundingClientRect();
    const top = panelTop(parent, box) + (parent===list ? treeInset(el) : 0);
    if (link.bottom > box.bottom || link.top < top)
      parent.scrollTop += link.top - top - (box.bottom - top) * .4;
  };
  function revealTopic(link) {
    const group = link?.closest('.nav-topic');
    if (group) group.open = true;
  }
  // Track the expanding rows so the last link stays above the language control.
  const side = menu.closest('.side');
  const footer = side.querySelector('#statsToggle') || side.querySelector('.sidebar-tools');
  // The entire drawer scrolls on phones and short landscape screens.
  for (const type of ['wheel','pointerdown','touchstart','keydown']) {
    listen(side,type,() => stopTree(side),{capture:true,passive:true});
  }
  const shortcuts = side.querySelector('.shortcuts');
  // A guide can open or fold several skills at once. Measure only once,
  // at the boundary between an outline and a list of individual steps.
  function fitShortcuts(closing, animate = false) {
    if (desktop.matches) return 0;
    const deep = [...menu.querySelectorAll('.skill-links:not([inert])')].some(links =>
      !closing?.contains(links) && !links.closest('.guide-jumps:is([inert],[hidden]),details:not([open])'));
    if (deep === shortcuts.hasAttribute('data-condensed')) return 0;
    const height = shortcuts.offsetHeight;
    const top = side.scrollTop;
    shortcuts.toggleAttribute('data-condensed',deep);
    const delta = shortcuts.offsetHeight-height;
    // The drawer owns scrolling. Absorb any change above the viewport
    // before positioning a branch or a search result.
    if (top && !menu.hasAttribute('data-restoring')) side.scrollTop = Math.max(0,top+delta);
    const shift = delta+top-side.scrollTop;
    if (animate && shift && !side.inert && matchMedia('(prefers-reduced-motion:no-preference)').matches) {
      view.requestAnimationFrame(() => {
        const timing = {duration:165,easing:'cubic-bezier(.2,.75,.22,1)'};
        for (const el of [side.querySelector('.zone-tools'),side.querySelector('.topic-bar'),menu]) {
          el.animate({translate:['0 '+(-shift)+'px','0 0']},timing);
        }
        shortcuts.animate({opacity:[.4,1]},timing);
      });
    }
    return shift;
  }
  function frameBranch(title, content, opening) {
    const outline = list?.contains(title);
    const tree = outline ? list : menu;
    if (!tree.contains(title) || tree.hasAttribute('data-restoring')) return;
    const returns = outline ? outlineReturns : treeReturns;
    const shift = outline ? 0 : fitShortcuts(opening ? null : content,true);
    const {panel,top,height} = outline ? outlineWindow(list) : libraryWindow(menu);
    stopTree(panel);
    if (!opening) {
      // Read the original row position, even if its button is pinned or
      // the reader has scrolled hundreds of rows into a nested branch.
      let target;
      for (const [anchor,offset] of returns) {
        if (anchor !== title && !content.contains(anchor)) continue;
        if (anchor === title || target == null) target = treeRowTop(anchor)-offset;
        returns.delete(anchor);
      }
      // A parent or deep link can open a skill without a saved position.
      // Keep that skill where its pinned control was when it was folded.
      const natural = treeRowTop(title), pinned = title.getBoundingClientRect().top;
      if (target == null && natural < pinned-1) target = natural+top-pinned;
      if (target != null) moveTree(panel,panel.scrollTop+target-top);
      return;
    }
    const row = title.getBoundingClientRect();
    if (!row.height || row.bottom <= top || row.top >= top+height) return;
    // Measure the open rows on the first layout. Nested lists can still
    // report zero visible height while their contents are already laid out.
    let full = content.matches('details')
      ? [...content.children].reduce((total,el)=>total+(el.matches('.parts-toggle') ? 0 : el.offsetHeight),0)
      : row.height + content.scrollHeight;
    for (const sub of content.querySelectorAll('.skill-links:not([inert])')) {
      full += sub.scrollHeight-sub.clientHeight;
    }
    const parent = title.closest('.skill-branch')?.closest('.guide-branch');
    const inset = parent ? parent.querySelector('.guide-row').offsetHeight : treeInset(title);
    let distance = treeRowTop(title)-top-inset;
    if (full <= height-inset+1) {
      // Keep short lists in place unless the final step would be cut off.
      // Reveal only the missing rows, leaving the title in reach.
      const overflow = Math.ceil(row.top+full-top-height);
      if (!content.matches('.skill-links') || overflow <= 0 || overflow > distance) return;
      distance = overflow;
    }
    if (!returns.has(title)) returns.set(title,row.top-top-shift);
    moveTree(panel,panel.scrollTop+distance,{growing:true});
    return true;
  }
  function fitGroup(group) {
    if (!group.open || !group.isConnected || group.closest('[data-restoring]')) return;
    // Pointer and touch users own the scroll position. Reveal a new
    // branch for keyboard navigation only while its control has focus.
    const focus = document.activeElement;
    if (!group.contains(focus) || !focus.matches(':focus-visible')) return;
    const panel = menu.contains(group)
      ? (desktop.matches && getComputedStyle(menu).overflowY !== 'visible' ? menu : side) : list;
    if (!panel?.clientHeight || panel.inert) return;
    // In a long outline keep the branch being opened in view. Scrolling to
    // its outer topic here would move the button away from the reader.
    const branch = focus.closest('.skill-branch,.guide-branch');
    if (branch && focus.getAttribute('aria-expanded') === 'false') return;
    const box = panel.getBoundingClientRect(), item = (branch || group).getBoundingClientRect();
    const bottom = panel === side && !desktop.matches ? Math.min(box.bottom, footer.getBoundingClientRect().top) : box.bottom;
    // A long branch can grow past the fold. Keep the clicked row under
    // the pointer unless its first child would otherwise be out of sight.
    let edge = item.bottom;
    if (menu.contains(group)) {
      const first = branch
        ? branch.querySelector(':scope > :is(.guide-jumps,.skill-links) :is(a,.jump-label)')
        : group.querySelector(':scope > div a');
      if (first) edge = Math.min(edge,first.getBoundingClientRect().bottom);
    }
    const excess = edge - bottom;
    const offset = item.top - panelTop(panel, box);
    if (offset < -1 || excess > 1) panel.scrollTop += Math.min(offset, excess > 1 ? excess : 0);
  }
  const resizing = new ResizeObserver(entries => {
    for (const entry of entries) {
      // Sidebar size changes from new content must never move a reader's place.
      const focus = document.activeElement;
      if (entry.target.contains(focus) && focus.matches('summary,button[aria-expanded=true]')) fitGroup(entry.target);
    }
  });
  // Native height interpolation follows nested changes and interrupted
  // clicks. In engines without it, measure only the branch being opened.
  function revealBranch(panel, rows = panel.children) {
    if (panel.closest('[data-restoring],[data-resuming]') ||
        !matchMedia('screen and (prefers-reduced-motion:no-preference)').matches) return;
    revealWikiRows(rows,{tree:true});
    if (CSS.supports('interpolate-size:allow-keywords')) return;
    requestAnimationFrame(() => {
      if (!panel.isConnected || panel.hidden || panel.inert || panel.matches('details:not([open])')) return;
      const summary = panel.querySelector(':scope>summary');
      const height = summary?.offsetHeight || 0;
      if (panel.scrollHeight <= height) return;
      for (const animation of panel.getAnimations()) if (animation.id === 'tree-drop') animation.cancel();
      panel.animate({height:[height+'px',panel.offsetHeight+'px'],overflow:['clip','clip']},
        {id:'tree-drop',duration:210,easing:'cubic-bezier(.24,.72,.22,1)'});
    });
  }
  const parts = [];
  function foldChildren(parent) {
    for (const button of parent.querySelectorAll(':is(.guide-row,.skill-branch) > button[aria-expanded=true]')) {
      expandBranch(button.closest('.guide-branch,.skill-branch'),false);
    }
    // Pin closed entries as well. Following the article must not reopen
    // a child after the reader has folded its parent in Contents.
    for (const part of parts) {
      if (!parent.contains(part.button)) continue;
      part.button.dataset.manual = '';
      part.setOpen(false);
    }
  }
  for (const group of document.querySelectorAll('.nav-topic')) {
    // ResizeObserver always reports a first measurement. Observe a library
    // branch only after the reader asks to open it, never on article mount.
    if (!menu.contains(group)) resizing.observe(group);
    listen(group.querySelector('summary'),'click', event => {
      if (event.defaultPrevented) return;
      const summary = event.currentTarget;
      if (group.open) {
        frameBranch(summary,group,false);
        return foldChildren(group);
      }
      requestAnimationFrame(() => {
        if (group.open) frameBranch(summary,menu.contains(group) ? summary.nextElementSibling : group,true);
      });
      revealBranch(group,group.querySelectorAll(':scope>div>:is(.guide-branch,a),:scope>a[data-a]'));
    });
    listen(group, 'toggle', () => {
      if (menu.contains(group) && group.open) resizing.observe(group);
      fitGroup(group);
    });
  }

  // Arrows open one level and close the entire branch without navigating.
  function expandBranch(branch, open) {
    const button = branch.querySelector('button[aria-controls]');
    button.setAttribute('aria-expanded', String(open));
    // The ordinary tree can be detached during Back from a preview.
    const links = branch.querySelector('#' + CSS.escape(button.getAttribute('aria-controls')));
    links.inert = !open;
    return links;
  }
  for (const branch of menu.querySelectorAll('.guide-branch,.skill-branch')) {
    const button = branch.querySelector('button[aria-controls]');
    if (view.initial) expandBranch(branch, button.getAttribute('aria-expanded') === 'true');
    listen(button, 'click', () => {
      button.focus({preventScroll:true});
      const group = branch.closest('.nav-topic');
      if (group) resizing.observe(group);
      const opening = button.getAttribute('aria-expanded') !== 'true';
      if (!opening) frameBranch(button.nextElementSibling,branch,false);
      const links = expandBranch(branch,opening);
      if (!opening) return foldChildren(branch);
      frameBranch(button.nextElementSibling,links,true);
      revealBranch(links);
    });
  }

  // The library persists across articles. Start opening it before laying
  // out a new article, then update the right outline after navigation.
  view.openLibrary = link => {
    const row = link.closest('.guide-row');
    const children = (row || link).nextElementSibling;
    if (!children?.matches('.guide-jumps,.jump-children,.skill-links')) return;
    const opening = link.previousElementSibling?.matches('button[aria-expanded=false]');
    const scope = children.matches('.skill-links') ? link.parentElement : children;
    if (!opening && !scope.querySelector('.skill-branch > button[aria-expanded=false]')) return;
    if (row) expandBranch(row.parentElement,true);
    for (const links of scope.querySelectorAll('.skill-links')) expandBranch(links.parentElement,true);
    const long = frameBranch(link,children,true);
    if (opening) revealBranch(children);
    return long;
  };

  // An open, selected title folds in place, including in the phone drawer.
  // A different title must still take readers to its section even when its
  // children are already visible because an ancestor was opened.
  function foldCurrentTitle(event) {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const title = event.target.closest('.guide-row>a.on,.skill-branch>a.on,.parts-toggle+a.on');
    const toggle = title?.previousElementSibling;
    if (!toggle?.matches('button[aria-expanded=true]')) return;
    event.preventDefault();
    event.stopPropagation();
    toggle.click();
    title.focus({preventScroll:true});
  }
  listen(menu,'click',foldCurrentTitle);
  if (list) listen(list,'click',foldCurrentTitle);

  const skills = new Map([...menu.querySelectorAll('.skill-links a[href^="#"]')].map(a => [a.hash,a]));
  let activeSkill = menu.querySelector('.skill-links a.on');
  function selectSkill(next) {
    if (activeSkill === next) return;
    activeSkill?.classList.remove('on');
    activeSkill = next;
    activeSkill?.classList.add('on');
  }
  // Prepare the linked branch before measuring it. Restoring a reading
  // position owns the entire tree, including the branches left closed.
  const initialSkill = view.initial && !view.resuming && !target()?.closest('#experimental-zone')
    ? skills.get(location.hash) : null;
  if (initialSkill) {
    revealTopic(initialSkill);
    const guide = initialSkill.closest('.guide-branch');
    if (guide) expandBranch(guide,true);
    expandBranch(initialSkill.closest('.skill-branch'),true);
  }

  // Open only the chain leading to the chosen result. Never simulate a
  // title click: that would fold an open branch or expand every sibling.
  view.revealResult = () => {
    const page = side.querySelector('.guide-row a[href="'+view.slug+'.html"],.shortcuts a[href="'+view.slug+'.html"]');
    revealLibraryRow(view.resultRow?.() || page);
  };
  function revealLibraryRow(row, {reading,instant} = {}) {
    if (!row || menu.hasAttribute('data-restoring') || !menu.clientHeight) return;
    const topic = row.closest('.nav-topic');
    const guide = row.closest('.guide-branch');
    const skill = row.closest('.skill-branch');
    const closed = topic && !topic.open;
    revealTopic(row);
    let opened;
    for (const branch of [guide,skill]) {
      if (!branch || branch.querySelector('button[aria-controls]').getAttribute('aria-expanded') === 'true') continue;
      const links = expandBranch(branch,true);
      opened ||= links;
    }
    if (closed || opened) fitShortcuts();
    if (closed) revealBranch(topic,topic.querySelectorAll(':scope>div>.guide-branch'));
    else if (opened) revealBranch(opened);

    // Scroll the panel itself. scrollIntoView can also move the article,
    // and on a phone the drawer, rather than the list, owns the scroll.
    const {panel,top,height} = libraryWindow(menu);
    if (!panel.contains(row) || !height) return;
    const inset = (guide && !row.closest('.guide-row') ? guide.firstElementChild.offsetHeight : 0)
      + (skill && row.closest('.skill-links') ? skill.querySelector(':scope>a').offsetHeight : 0);
    const offset = treeRowTop(row)-top;
    const space = Math.max(0,height-inset-row.offsetHeight);
    // Keep one adjacent row in view while reading. A distant jump gets
    // more context, but stepping down a long list never recenters it.
    const margin = Math.min(reading ? row.offsetHeight : 16,space/2);
    const first = inset+margin, last = inset+space-margin;
    stopTree(panel);
    if (offset >= first && offset <= last) return;
    const nearby = reading && offset >= inset-space && offset <= height+space;
    const goal = nearby ? Math.max(first,Math.min(offset,last)) : inset+space*.42;
    moveTree(panel,panel.scrollTop+offset-goal,{instant,growing:true,travelTime:nearby ? 155 : 260});
  }

  let showDirectory = side.querySelector('.view-topics');
  if (!showDirectory) {
    const topicBar = create('div','topic-bar');
    showDirectory = create('button','view-topics','View all');
    showDirectory.type = 'button';
    showDirectory.setAttribute('aria-haspopup','dialog');
    showDirectory.setAttribute('aria-label','View all guides');
    topicBar.append(create('strong','','Topics'),showDirectory);
    menu.before(topicBar);
  }
  const directory = () => document.querySelector('dialog.guide-index');
  view.cleanup(() => directory()?.remove());
  listen(window, 'wiki-language-change', () => directory()?.close());
  listen(showDirectory, 'click', () => {
    const overview = create('dialog','guide-index');
    // These labels already reflect the active language, including inventory names.
    overview.translate = false;
    overview.setAttribute('aria-labelledby','guide-index-title');
    const text = WikiLanguage.text;
    const head = create('header');
    const title = create('h2','',text('All guides'));
    title.id = 'guide-index-title';
    const close = create('button','',text('Close'));
    close.type = 'button';
    const filter = create('input','guide-filter');
    filter.type = 'search';
    filter.autocomplete = 'off';
    filter.placeholder = text('Search');
    filter.setAttribute('aria-label',filter.placeholder);
    filter.setAttribute('aria-controls','guide-index-list');
    // Open the keyboard only on request when the reader is using touch.
    if (matchMedia('(pointer:fine)').matches) filter.autofocus = true;
    else close.autofocus = true;
    head.append(title, filter, close);
    const grid = create('nav','guide-grid');
    grid.id = 'guide-index-list';
    grid.setAttribute('aria-label',text('Guide directory'));
    const status = create('div','guide-empty');
    status.setAttribute('role','status');

    // Index the actual tree, including collapsed sections, without opening any branches.
    const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
      .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const rows = [];
    const aliases = new Map();
    for (const record of IDX) {
      if (record.phrases?.length) aliases.set(record.f+'#'+record.a,
        new Set(record.phrases.flatMap(phrase => [normalize(phrase),normalize(text(phrase))])));
    }
    function collect(source, topic) {
      for (const link of source.querySelectorAll('a[href]')) {
        const guide = link.closest('.guide-branch')?.querySelector('.guide-row a');
        const shortcut = link.closest('[data-shortcut]')?.dataset.shortcut;
        const chapter = link.closest('.jump-children')?.previousElementSibling;
        const section = link.closest('.skill-links')?.previousElementSibling;
        const nested = link.closest('.guide-jumps');
        const path = nested ? [
          guide?.textContent || side.querySelector('.shortcuts a[href="'+shortcut+'"]')?.textContent,
          chapter?.textContent,section?.textContent
        ].filter(Boolean) : [];
        const label = link.textContent.trim();
        const href = link.getAttribute('href');
        const route = href.startsWith('#') ? view.slug+'.html'+href : href;
        rows.push({topic, link, label, path, aliases:aliases.get(route),
          page:link.matches('.shortcuts a,.guide-row a'), name:normalize(label),
          parent:normalize(path.at(-1) || topic), context:normalize([topic,...path].join(' '))});
        if (link.matches('.shortcuts [href="medications.html"]')) collect(menu.querySelector('.medication-tree'),topic);
      }
    }
    collect(side.querySelector('.shortcuts'),text('Reference'));
    collect(menu.querySelector('[data-shortcut]'),text('Reference'));
    for (const group of menu.querySelectorAll('.nav-topic')) collect(group,group.querySelector('summary').textContent);

    // Short Latin terms are usually initials. ETT must not match the middle of 'settings'.
    const includes = (name,word) => /^[a-z0-9]{1,3}$/.test(word)
      ? (' '+name).includes(' '+word) : name.includes(word);
    function render() {
      const query = normalize(filter.value);
      const words = query.split(' ');
      const hits = [];
      for (const row of rows) {
        if (!query) {
          if (row.page) hits.push(row);
          continue;
        }
        // Keep exact aliases such as ETT. Avoid listing every descendant just
        // because a word occurs somewhere in its guide title.
        if (row.name === query || row.aliases?.has(query)) row.rank = 0;
        else if (row.name.startsWith(query)) row.rank = 1;
        else if (words.every(word => includes(row.name,word))) row.rank = 2;
        else if (words.some(word => includes(row.name,word)) &&
          words.every(word => includes(row.name,word) || includes(row.context,word))) row.rank = 3;
        else if (row.parent === query) row.rank = 4;
        else continue;
        hits.push(row);
      }
      if (query) hits.sort((a,b) => a.rank - b.rank);
      // The sidebar can mark a whole branch. Mark only its deepest visible result here.
      const current = hits.filter(row => row.link.hasAttribute('aria-current'))
        .sort((a,b) => b.path.length - a.path.length)[0]?.link;
      const groups = new Map();
      for (const {topic, link, label, path} of hits) {
        if (!groups.has(topic)) {
          const column = create('div','guide-column');
          column.style.setProperty('--order',Math.min(groups.size,4));
          column.append(create('h3','',topic));
          groups.set(topic,column);
        }
        const item = create('a','',label);
        item.setAttribute('href',link.getAttribute('href'));
        if (link === current) {
          item.setAttribute('aria-current',link.getAttribute('aria-current'));
          item.classList.add('on');
        }
        if (path.length) item.append(create('small','',path.join(' > ')));
        groups.get(topic).append(item);
      }
      grid.classList.toggle('guide-results',!!query);
      grid.replaceChildren(...groups.values());
      grid.scrollTop = 0;
      status.textContent = hits.length ? '' : text('No matches. Try a shorter phrase.');
    }
    filter.addEventListener('input',render);
    overview.addEventListener('keydown',event => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape' && filter.value) {
        event.preventDefault();
        filter.value = '';
        render();
        filter.focus({preventScroll:true});
      } else if (event.target === filter && event.key === 'Enter' && normalize(filter.value)) {
        event.preventDefault();
        grid.querySelector('a')?.click();
      } else if (['ArrowDown','ArrowUp'].includes(event.key) && event.target !== close) {
        const links = [...grid.querySelectorAll('a')];
        const next = links.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
        event.preventDefault();
        if (next < 0) filter.focus();
        else links[next]?.focus();
      }
    });
    render();
    overview.append(head,status,grid);
    document.body.append(overview);
    close.addEventListener('click', () => overview.close());
    overview.addEventListener('click', event => {
      if (event.target === overview) return overview.close();
      if (!event.target.closest('a') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      overview.close();
      if (document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
    });
    overview.addEventListener('close', () => overview.remove(), {once:true});
    overview.showModal();
  });
  function openList(open) {
    if (!rail) return;
    list.hidden = !wide.matches && !open;
    picker.setAttribute('aria-expanded', String(!list.hidden));
    rail.classList.toggle('open', !list.hidden);
    if (open) {
      const active = list.querySelector('.rail-parts:not([hidden]) .part-current') || list.querySelector('a.on');
      const folded = active?.closest('details:not([open])');
      position(folded?.querySelector('summary') || active, list.querySelector('.med-index') || list);
    }
  }
  function layout() {
    fitShortcuts();
    // Measure the sidebar after inactive topics have been folded, without
    // closing the initial medication list on compact screens.
    if (view.initial && !view.resuming && !view.ready) {
      view.requestAnimationFrame(() => {
        if (initialSkill) revealLibraryRow(initialSkill,{instant:true});
        else if (desktop.matches) position(menu.querySelector('[aria-current="page"]'),menu);
      });
    }
    preferences.open = false;
    openList(false);
  }
  layout();
  listen(wide, 'change', layout);
  listen(desktop, 'change', layout);
  picker?.addEventListener('click', () => openList(list.hidden));
  listen(document, 'click', event => {
    const hit = event.target;
    if (!preferences.contains(hit)) preferences.open = false;
    if (!rail?.contains(hit) || hit.closest('#sbList a')) openList(false);
  });
  listen(document, 'keydown', event => {
    if (event.key !== 'Escape') return;
    if (!wide.matches && list && !list.hidden) picker.focus();
    openList(false);
    if (preferences.open && desktop.matches) preferences.querySelector('summary').focus();
    preferences.open = false;
  });
  listen(preferences, 'focusout', event => {
    if (desktop.matches && event.relatedTarget && !preferences.contains(event.relatedTarget)) preferences.open = false;
  });
  listen(rail, 'focusout', event => {
    if (!wide.matches && !list.hidden && event.relatedTarget && !rail.contains(event.relatedTarget)) openList(false);
  });

  // The full glossary stays available in print and with scripting disabled.
  if (main.matches('.page-glossary')) {
    const items = [...main.querySelectorAll('.gitem')];
    const controls = create('div', 'term-filter');
    const search = create('input');
    search.type = 'search';
    search.placeholder = 'Find a term or abbreviation';
    search.setAttribute('aria-label', search.placeholder);
    const status = create('span');
    status.setAttribute('role','status');
    controls.append(search, status);
    main.querySelector('.glist').before(controls);
    const normalize = value => value.normalize('NFKC').toLowerCase().trim().replace(/[\s-]+/g,'');
    function filter() {
      const q = normalize(search.value);
      const exact = q && WikiTerms.lookup(search.value).slug;
      const count = items.filter(item => {
        const match = (exact && item.id === 'term-'+exact) || normalize(item.querySelector('.gt').textContent).includes(q);
        item.toggleAttribute('data-omit', !match);
        return match;
      }).length;
      const message = count ? count + (count === 1 ? ' term' : ' terms') : 'No match. Try a shorter term.';
      status.textContent = window.WikiLanguage?.text(message) ?? message;
    }
    search.addEventListener('input', filter);
    listen(window, 'wiki-language-change', () => {
      const order = new Intl.Collator(document.documentElement.lang, {sensitivity:'base', numeric:true});
      const labels = new Map(items.map(item => [item,item.querySelector('.gt').textContent]));
      items.sort((a,b) => order.compare(labels.get(a),labels.get(b)));
      main.querySelector('.glist').append(...items);
      filter();
    });
    listen(window, 'hashchange', () => {
      if (target()?.closest('#experimental-zone')) return;
      search.value = '';
      filter();
    });
    filter();
    return;
  }
  if (!rail) return;

  // Hidden until found lets native page search request an inactive entry.
  function fold(el, inactive) {
    if (inactive) el.setAttribute('hidden', 'until-found');
    else el.removeAttribute('hidden');
  }
  function active(link, selected) {
    link.classList.toggle('on', selected);
    if (selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  function navigate(show) {
    const go = () => { if (!target()?.closest('#experimental-zone')) show(target()); };
    listen(window, 'hashchange', go);
    listen(document, 'click', e => {
      const link = e.target.closest('a');
      if (link && !e.defaultPrevented && link.href === location.href && link.hash) {
        go();
        for (let p = target(); p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
      }
    });
    go();
  }
  // Keep both views one selection away on desktop and in phone Contents.
  if (inMedication) {
    const nav = create('nav','med-views');
    for (const [slug,title] of [['medications','Medication cards'],['infusions','Syringes and infusions']]) {
      const link = create('a','',title);
      link.href = slug+'.html';
      if (slug === view.slug) link.setAttribute('aria-current','page');
      nav.append(link);
    }
    list.querySelector('.outline-head').after(nav);
  }
  if (main.matches('.page-medications')) {
    const info = JSON.parse(document.querySelector('#medInfo').textContent);
    const pairs = JSON.parse(document.getElementById('medPairs').textContent);
    const index = main.querySelector('.med-index');
    const cards = [...main.querySelectorAll('.drug')];
    const links = [...index.querySelectorAll('a')];
    const fields = create('div', 'med-search');
    const input = create('input');
    input.type = 'search';
    input.placeholder = 'Name, class or use';
    input.setAttribute('aria-label','Find medication by name, class or use');
    const status = create('div', 'result-count');
    status.setAttribute('role', 'status');
    const clear = create('button', 'med-clear', 'Reset');
    clear.type = 'button';
    const resultBar = create('div', 'result-bar');
    resultBar.append(status, clear);
    const selector = create('label','med-filter');
    const indication = create('select');
    indication.setAttribute('aria-label','Filter by indication');
    const selectedUse = create('span');
    selectedUse.setAttribute('aria-hidden','true');
    selectedUse.translate = false;
    selector.append(indication,selectedUse);
    fields.append(input,selector,resultBar);
    list.replaceChildren(list.querySelector('.outline-head'), list.querySelector('.med-views'), fields, index);
    rail.classList.add('med-rail');
    // Dose modes and clamp settings belong to a card, including in comparison.
    // Measure the live fields before changing modes. Only animate this card,
    // so a second card can change independently without cloning any inputs.
    function doseLayout(panel) {
      const table = panel.querySelector('.med-routes,.iv-values');
      const title = panel.querySelector('.med-caption,.iv-title');
      const columns = table.querySelectorAll('.med-columns>span,.iv-values>div');
      const key = panel.closest('.drug').querySelector('.med-route-key');
      const rect = panel.getBoundingClientRect();
      return {
        panel, height:rect.height, top:rect.top, key, keyHeight:key?.getBoundingClientRect().height,
        pad:getComputedStyle(panel.parentElement).paddingBottom,
        title, heading:title.getBoundingClientRect(), table, grid:table.getBoundingClientRect(),
        columns:[...columns].map(el => el.getBoundingClientRect())
      };
    }
    function morphDose(before, after) {
      const {panel,table,grid} = after;
      const timing = {duration:310,easing:'cubic-bezier(.22,.78,.23,1)'};
      const transitions = [];
      const tween = (el,from,to,options = timing) => {
        transitions.push(el.animate([from,to],{...options,id:'dose-switch'}));
      };
      // Let the rest of the card follow the new height, including when
      // returning from a fully expanded editor or a narrow comparison.
      if (after.key && before.keyHeight !== after.keyHeight) {
        tween(after.key,{height:before.keyHeight+'px',overflow:'clip'},
          {height:after.keyHeight+'px',overflow:'clip'});
      }
      tween(panel,{height:before.height+'px',overflow:'clip',opacity:.15},
        {height:after.height+'px',overflow:'clip',opacity:1});
      tween(panel.parentElement,{paddingBottom:before.pad},{paddingBottom:after.pad});
      const shift = (x,y,scale) => 'translate('+x+'px,'+y+'px) scale('+scale+')';
      const origin = getComputedStyle(panel).direction === 'rtl' ? 'right top' : 'left top';
      const offset = before.top-after.top;
      tween(after.title,{transformOrigin:origin,transform:shift(0,before.heading.top-after.heading.top-offset,.93)},
        {transformOrigin:origin,transform:'none'});
      const dx = before.grid.left-grid.left, dy = before.grid.top-grid.top-offset;
      tween(table,{transform:shift(dx,dy,1)},{transform:'none'});
      // Both dose modes share four columns. On narrow screens let
      // stacked values settle into their own rows.
      const cells = table.querySelectorAll('.med-columns>span,.med-columns+.med-dose-row>span,.iv-values>div');
      const edge = origin === 'right top' ? 'right' : 'left';
      cells.forEach((cell,i) => {
        const col = i % 4, old = before.columns[col], next = after.columns[col];
        const aligned = old?.width > 2 && next?.width > 2 && old.top < before.grid.top+50 && next.top < grid.top+50;
        const x = aligned ? old[edge]-next[edge]-dx : 0;
        tween(cell,{transformOrigin:origin,transform:shift(x,aligned ? 0 : 7,.94)},
          {transformOrigin:origin,transform:'none'});
      });
      for (const el of panel.querySelectorAll('.med-indication+.med-indication,.iv-device,.iv-editor,.iv-readout,.iv-tools,.iv-math')) {
        tween(el,{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'},
          {...timing,delay:44,duration:245,fill:'backwards'});
      }
      return transitions;
    }
    const doseMotion = new WeakMap();
    function showDose(card, infusion, animate = false) {
      const mode = card.querySelector('.med-mode');
      if (!mode || card.classList.contains('is-infusing') === infusion) return;
      const motion = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const before = motion && doseLayout(card.querySelector(infusion ? '.med-single' : '.med-infusion'));
      doseMotion.get(card)?.forEach(animation => animation.cancel());
      doseMotion.delete(card);
      mode.classList.toggle('is-changing',motion);
      card.classList.toggle('is-infusing', infusion);
      mode.firstElementChild.setAttribute('aria-pressed', String(!infusion));
      mode.lastElementChild.setAttribute('aria-pressed', String(infusion));
      if (!motion) return;
      const after = doseLayout(card.querySelector(infusion ? '.med-infusion' : '.med-single'));
      const running = morphDose(before,after);
      doseMotion.set(card,running);
      running[0].onfinish = () => {
        if (doseMotion.get(card) !== running) return;
        mode.classList.remove('is-changing');
        doseMotion.delete(card);
      };
    }
    function infusionTerms(card) {
      return card.querySelector('.iv-estimate') ? ['Infusion','Maintenance rate','Maintain sedation']
        : card.querySelector('.med-infusion') ? ['Infusion rate'] : [];
    }
    function wantsInfusion(entry) {
      const query = input.value.trim().toLowerCase();
      return /\b(?:infusion|drip|maintenance)\b/.test(query) ||
        (query && infusionTerms(entry.card).some(key => query.includes(WikiLanguage.text(key).toLowerCase()))) ||
        (!entry.card.querySelector('.med-use.med-match') && !!entry.card.querySelector('.iv-purpose.med-match'));
    }
    for (const card of cards) {
      const panel = card.querySelector('.med-infusion');
      if (!panel) continue;
      card.querySelector('.med-mode')?.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || button.getAttribute('aria-pressed') === 'true') return;
        const infusion = button === button.parentElement.lastElementChild;
        showDose(card, infusion, true);
        if (!main.classList.contains('comparing'))
          history.replaceState(history.state, '', '#' + (infusion ? panel.id : card.id));
      });
    }
    const indications = card => [...card.querySelectorAll('.med-use,.iv-purpose')].map(use => use.textContent);
    const entries = links.map(link => {
      const card = document.getElementById(link.hash.slice(1));
      const data = info[card.id];
      const header = card.querySelector('header');
      const identity = create('div', 'med-identity');
      identity.append(...header.childNodes);
      header.append(identity);
      const name = identity.querySelector('.dn');
      name.setAttribute('role', 'heading');
      name.setAttribute('aria-level', '2');
      name.after(create('span', 'drug-class', data.class));
      const stock = identity.querySelector('.dc');
      const supply = create('div','med-supply');
      stock.before(supply);
      supply.append(create('span','supply-label','Supplied as'), stock);
      const original = name.textContent;
      const names = WikiMatch.normalize([original, data.aliases].join(' ')).split(' ');
      const uses = [...card.querySelectorAll('.med-use,.iv-purpose')].map(node =>
        ({node, effects:node.dataset.effects.split('|')}));
      const filters = new Set(uses.flatMap(use => use.effects));
      const descriptions = WikiMatch.normalize([data.class, data.category,
        ...indications(card), ...filters, ...infusionTerms(card),
        card.querySelector('.med-infusion') ? 'drip rate' : ''].join(' ')).split(' ');
      return {link, card, name, original, data, names, descriptions, uses, filters};
    });
    const pulseChoice = medicationRipple(entries);
    // English keys stay stable across language changes. Sort only the labels.
    const filterKeys = [...new Set(entries.flatMap(entry => [...entry.filters]))];
    indication.append(new Option('All indications',''), ...filterKeys.map(key => new Option(key,key)));
    function sortIndications() {
      const chosen = indication.value;
      const order = new Intl.Collator(document.documentElement.lang, {sensitivity:'base'});
      const labels = [...indication.options].slice(1);
      indication.append(...labels.sort((a,b) => order.compare(a.label, b.label)));
      indication.value = chosen;
    }
    sortIndications();
    const sections = [...main.querySelectorAll(':scope > .sec')];
    sections[0].classList.add('med-source-index');
    sections[1].classList.add('med-sheet');
    // The full chart and the common delivery rules belong to the directory,
    // independent of the drug or pair being read. Keep their original anchors.
    const resources = create('div', 'med-references');
    sections[1].before(resources);
    function reference(id) {
      const section = document.getElementById(id).closest('.sec');
      const panel = create('details','med-supplement');
      const summary = create('summary');
      summary.append(section.querySelector('.sec-head'));
      panel.append(summary,section);
      resources.append(panel);
      return panel;
    }
    const chart = reference('interaction-quick-reference');
    const delivery = reference('delivery-and-addon-options');
    delivery.append(document.getElementById('other-osmotherapy-presentations').closest('.sec'));
    const foot = create('div', 'med-foot');
    foot.append(main.querySelector('.lede'), main.querySelector('.print-entry'));
    sections[1].after(foot);
    main.classList.add('directory-ready');
    const empty = create('div','no-drug');
    empty.hidden = true;
    empty.append(create('h2','','No matching medications'));
    const again = create('button','', 'Show all medications');
    again.type = 'button';
    again.addEventListener('click', () => { reset(); input.focus(); });
    empty.append(again);
    sections[1].before(empty);
    // Both searches use the same names, aliases, translated uses and exact match rules.
    function exactDrug(query, matches) {
      const name = WikiMatch.expand(query);
      return name && matches.find(entry => WikiMatch.normalize(entry.original) === name);
    }
    function exactIndication(query) {
      const term = query.trim().toLowerCase();
      if (term === 'pain' || term === 'pain management') return 'Pain relief';
      if (term === 'blood pressure') return 'Low blood pressure';
      if (term === 'intracranial pressure') return 'Raised intracranial pressure';
      return term && filterKeys.find(key =>
        key.toLowerCase() === term || WikiLanguage.text(key).toLowerCase() === term);
    }
    function matchingDrugs(query) {
      const typed = query.trim().toLowerCase();
      if (!typed) return entries;
      const effect = exactIndication(typed);
      if (effect) return entries.filter(entry => entry.filters.has(effect));
      const words = WikiMatch.expand(typed).split(' ').filter(Boolean);
      // A named medicine can occur in another drug's description. For example,
      // phentolamine mentions epinephrine but should not appear as an adrenaline vial.
      // "Cardiac" is a use as well as part of one vial's name.
      const purpose = entries.find(({data}) => data.category.toLowerCase() === typed ||
        WikiLanguage.text(data.category).toLowerCase() === typed)?.data.category;
      const medicineQuery = !purpose && words.length && entries.some(entry =>
        words.every(word => WikiMatch.normalize(entry.original).split(' ').includes(word)));
      return entries.filter(({data,names,descriptions,localized}) => {
        if (purpose) return data.category === purpose;
        if (medicineQuery) return words.every(word => names.includes(word));
        return localized?.includes(typed) || (words.length && words.every(word =>
          names.some(part => part.startsWith(word) || WikiMatch.near(word,part)) ||
          descriptions.some(part => part.startsWith(word))));
      });
    }
    function countText(count) {
      return WikiLanguage.text(count ? count + (count === 1 ? ' medication' : ' medications') : 'No matches');
    }
    function filter(update = true) {
      const effect = indication.value || exactIndication(input.value);
      const matches = matchingDrugs(input.value).filter(entry => !effect || entry.filters.has(effect));
      selectedUse.textContent = WikiLanguage.text(indication.value || 'All indications');
      for (const entry of entries) {
        entry.link.hidden = !matches.includes(entry);
        // Highlight the applicable heading, leaving other uses and cautions readable.
        for (const use of entry.uses) use.node.classList.toggle('med-match',
          !!effect && !entry.link.hidden && use.effects.includes(effect));
      }
      status.textContent = countText(matches.length);
      clear.hidden = !input.value && !indication.value;
      index.scrollTop = 0;
      if (!update || !wide.matches) return;
      const current = entries.find(entry => entry.link.matches('.on'));
      const first = matches[0];
      if (!first) {
        main.classList.add('no-results');
        empty.hidden = false;
      } else {
        const selection = exactDrug(input.value, matches) || (current && !current.link.hidden ? current : first);
        display(selection.card);
        const panel = selection.card.querySelector('.med-infusion');
        const hash = panel && wantsInfusion(selection) ? '#' + panel.id : selection.link.hash;
        if (hash !== location.hash) history.replaceState(history.state,'',hash);
      }
      window.scrollTo({top:0,behavior:'instant'});
    }
    function reset(update = true) { input.value = indication.value = ''; filter(update); }
    // A comparison reuses the actual cards and chart controls. The order in
    // the fragment is the visual order, independent of alphabetical order.
    const byId = new Map(entries.map(entry => [entry.card.id, entry]));
    function drugSelect(slot, prompt) {
      const control = create('button', 'drug-select', slot === 'with' ? 'Compare with…' : '');
      control.type = 'button';
      control.setAttribute('data-compare-' + slot, '');
      control.setAttribute('aria-label', prompt);
      control.setAttribute('aria-haspopup','dialog');
      control.setAttribute('aria-controls','medPicker');
      control.setAttribute('aria-expanded','false');
      control.addEventListener('click', () => togglePicker(control));
      return control;
    }
    const add = drugSelect('with', 'Compare with another medication');
    const compareWith = create('span', 'med-add');
    compareWith.append(add);
    const left = drugSelect('left', 'First medication');
    const right = drugSelect('right', 'Second medication');
    const actions = create('div', 'compare-actions');
    const swap = create('button', '', 'Swap');
    const close = create('button', '', 'Exit comparison');
    swap.type = close.type = 'button';
    close.setAttribute('data-compare-close', '');
    const interaction = create('div','pair-interaction');
    interaction.setAttribute('role','status');
    interaction.setAttribute('aria-atomic','true');
    const effects = create('div','pair-effects');
    interaction.append(create('strong','','Interactions'), effects);
    actions.append(interaction, swap, close);

    function showInteractions(first, second) {
      const key = second ? [first, second].sort().join('+') : '';
      if (interaction.dataset.pair === key) return;
      interaction.dataset.pair = key;
      const messages = pairs[key] || [];
      interaction.hidden = !messages.length;
      effects.replaceChildren(...messages.map(message => create('div','pair-effect',message)));
    }
    sections[1].querySelector('.med-card-grid').prepend(actions);
    let primary = cards[0].id, secondary = '';
    function choose(a, b) {
      if (byId.has(a) && byId.has(b) && a !== b) location.hash = a + '+' + b;
    }
    // A single picker lives outside both sticky headers. The list remains
    // independent from the directory's current search and scroll position.
    const popup = create('div','med-picker');
    popup.id = 'medPicker';
    popup.hidden = true;
    popup.setAttribute('role','dialog');
    const find = create('input');
    find.type = 'search';
    find.autocomplete = 'off';
    find.spellcheck = false;
    find.placeholder = input.placeholder;
    find.setAttribute('aria-label', input.getAttribute('aria-label'));
    find.setAttribute('role','combobox');
    find.setAttribute('aria-autocomplete','list');
    find.setAttribute('aria-expanded','false');
    const matchesLabel = create('div','result-count');
    matchesLabel.setAttribute('role','status');
    const resetChoices = create('button','','Reset');
    resetChoices.type = 'button';
    const countLine = create('div','result-bar');
    countLine.append(matchesLabel,resetChoices);
    const choices = create('div','med-choices');
    choices.id = 'medChoices';
    choices.setAttribute('role','listbox');
    choices.setAttribute('aria-label','Medications');
    find.setAttribute('aria-controls',choices.id);
    for (const entry of entries) {
      const row = create('div','med-choice');
      row.id = 'choice-' + entry.card.id;
      row.dataset.drug = entry.card.id;
      row.setAttribute('role','option');
      row.translate = false;
      const icon = entry.link.querySelector('img').cloneNode();
      icon.draggable = false;
      row.append(icon,create('span','',entry.name.textContent));
      entry.choice = row;
      choices.append(row);
    }
    popup.append(find,countLine,choices);
    document.body.append(popup);
    view.cleanup(() => popup.remove());
    let trigger, results = [], highlighted;
    // Use the visual viewport so an onscreen keyboard cannot cover the results.
    function placePicker() {
      if (!trigger) return;
      const box = trigger.getBoundingClientRect();
      const view = window.visualViewport;
      const top = (view?.offsetTop || 0) + 8;
      const bottom = top + (view?.height || innerHeight) - 16;
      const start = (view?.offsetLeft || 0) + 8;
      const end = start + (view?.width || document.documentElement.clientWidth) - 16;
      const em = parseFloat(getComputedStyle(find).fontSize);
      const width = Math.min(end - start,Math.max(box.width,21 * em));
      const above = box.top - top - 6, below = bottom - box.bottom - 6;
      const up = below < 18 * em && above > below;
      // Reserve room for the search field and multiple choices at larger text sizes.
      const room = Math.min(bottom - top,Math.max(up ? above : below,13 * em));
      popup.style.width = width + 'px';
      popup.style.maxHeight = room + 'px';
      popup.style.left = Math.max(start, Math.min(end - width,
        trigger === add ? box.right - width : box.left)) + 'px';
      const y = up ? box.top - 6 - popup.offsetHeight : box.bottom + 6;
      popup.style.top = Math.max(top, Math.min(bottom - popup.offsetHeight,y)) + 'px';
    }
    function highlight(entry) {
      highlighted?.choice.setAttribute('aria-selected','false');
      highlighted = entry;
      if (!entry) { find.removeAttribute('aria-activedescendant'); return; }
      entry.choice.setAttribute('aria-selected','true');
      find.setAttribute('aria-activedescendant',entry.choice.id);
      position(entry.choice,choices);
    }
    let stopChoices = () => {};
    function updateChoices() {
      if (!trigger) return;
      stopChoices();
      resetChoices.hidden = !find.value;
      results = matchingDrugs(find.value).filter(entry => entry.card.id !== trigger.dataset.exclude);
      for (const entry of entries) entry.choice.hidden = !results.includes(entry);
      matchesLabel.textContent = countText(results.length);
      choices.scrollTop = 0;
      placePicker();
      const initial = find.value ? exactDrug(find.value,results) : byId.get(trigger.value);
      highlight(initial || results[0]);
    }
    function closePicker(restoreFocus = false) {
      if (!trigger) return;
      const control = trigger;
      stopChoices();
      trigger = null;
      popup.hidden = true;
      control.setAttribute('aria-expanded','false');
      find.setAttribute('aria-expanded','false');
      if (restoreFocus) control.focus({preventScroll:true});
    }
    function togglePicker(control) {
      if (control === trigger) return closePicker(true);
      closePicker();
      trigger = control;
      popup.setAttribute('aria-label',control.getAttribute('aria-label'));
      popup.hidden = false;
      control.setAttribute('aria-expanded','true');
      find.setAttribute('aria-expanded','true');
      find.value = '';
      updateChoices();
      find.focus({preventScroll:true});
      const top = choices.getBoundingClientRect().top;
      const visible = results.map(entry=>entry.choice).filter(row=>row.getBoundingClientRect().bottom>top);
      stopChoices = revealWikiRows(visible,{parts:true});
    }
    function accept(entry) {
      if (!entry || !results.includes(entry)) return;
      pulseChoice(entry);
      const first = trigger === left;
      closePicker(true);
      if (first) choose(entry.card.id,secondary);
      else choose(primary,entry.card.id);
    }
    find.addEventListener('input',updateChoices);
    resetChoices.addEventListener('click', () => {
      find.value = '';
      updateChoices();
      find.focus({preventScroll:true});
    });
    popup.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Tab') {
        if (resetChoices.hidden || (event.shiftKey ? event.target === find : event.target === resetChoices))
          closePicker(true);
        return;
      }
      if (event.key === 'Escape') closePicker(true);
      else if (event.target !== find) return;
      else if (event.key === 'Enter') accept(highlighted);
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const i = results.indexOf(highlighted) + (event.key === 'ArrowDown' ? 1 : -1);
        highlight(results[Math.max(0,Math.min(i,results.length - 1))]);
      } else return;
      event.preventDefault();
      event.stopPropagation();
    });
    choices.addEventListener('mousedown',event => event.preventDefault());
    choices.addEventListener('click',event => {
      const option = event.target.closest('[data-drug]');
      if (option) accept(byId.get(option.dataset.drug));
    });
    function outside(event) {
      if (trigger && !popup.contains(event.target) && !trigger.contains(event.target)) closePicker();
    }
    listen(document, 'pointerdown',outside);
    listen(document, 'focusin',outside);
    listen(window, 'scroll',placePicker,{passive:true});
    listen(window, 'resize',placePicker);
    listen(window.visualViewport,'resize',placePicker);
    listen(window.visualViewport,'scroll',placePicker);
    close.addEventListener('click', () => { location.hash = primary; });
    swap.addEventListener('click', () => choose(secondary, primary));

    function mount(control, entry, exclude, value) {
      control.dataset.exclude = exclude;
      if (control !== add) control.setAttribute('aria-description',entry.name.textContent);
      control.value = value;
      const header = entry.card.querySelector('header');
      if (control === add) header.append(compareWith);
      else header.querySelector('.med-identity').append(control);
    }
    function display(el) {
      closePicker();
      const fragment = location.hash.slice(1).split('+');
      const pair = !el && fragment.length === 2 && fragment[0] !== fragment[1] &&
        fragment.every(key => byId.has(key));
      const selected = byId.get(el?.closest('.drug')?.id || fragment[0]) || byId.get(cards[0].id);
      const other = pair ? byId.get(fragment[1]) : null;
      const wasPair = !!secondary;
      if (!pair && el?.closest('.drug')) {
        const requested = !!el.closest('.med-infusion') || (el === selected.card && wantsInfusion(selected));
        showDose(selected.card, requested);
      }
      const focus = document.activeElement;
      primary = selected.card.id;
      secondary = other?.card.id || '';
      if (selected.link.hidden && !pair) reset(false);
      empty.hidden = true;
      main.classList.remove('no-results');
      main.classList.toggle('comparing', !!pair);
      actions.hidden = !pair;
      showInteractions(primary,secondary);
      for (const entry of entries) {
        if (entry.ripple) entry.ripple.disabled = !!pair;
        fold(entry.card, entry !== selected && entry !== other);
        entry.card.classList.toggle('compare-first', !!pair && entry === selected);
        entry.card.classList.toggle('compare-second', entry === other);
        active(entry.link, entry === selected);
      }
      if (pair) {
        compareWith.remove();
        mount(left, selected, secondary, primary);
        mount(right, other, primary, secondary);
        if (focus === left || focus === right || focus === add) {
          (focus === left ? left : right).focus({preventScroll:true});
        }
        window.scrollTo({top:0, behavior:'instant'});
      } else {
        left.remove();
        right.remove();
        mount(add, selected, primary, '');
        if (wasPair && focus === close) add.focus({preventScroll:true});
      }
      label.textContent = selected.name.textContent;
      if (!pair) position(selected.link, index);
      // Measure anchors with the chart at its final height. User toggles
      // still animate, but a closing chart must never move a selected drug.
      resources.setAttribute('data-positioning','');
      const supplement = el?.closest('.med-supplement');
      if (supplement) supplement.open = true;
      else if (el?.closest('.drug') || pair) chart.open = delivery.open = false;
      void resources.offsetHeight;
      resources.removeAttribute('data-positioning');
      // The native jump may have measured this card below the comparison
      // controls. A single card starts just below the reference buttons.
      if (wasPair && !pair && el === selected.card && !view.resuming)
        window.scrollTo({top:0,behavior:'instant'});
      if (el?.closest('.med-source-index')) {
        openList(true);
        input.focus({preventScroll:true});
      }
    }
    for (const entry of entries) {
      entry.card.addEventListener('beforematch', () => {
        if (!entry.card.contains(target())) history.replaceState(null, '', '#' + entry.card.id);
        display(entry.card);
      });
    }
    input.addEventListener('input', () => filter());
    indication.addEventListener('change', () => filter());
    listen(window, 'wiki-language-change', () => {
      sortIndications();
      const order = new Intl.Collator(WikiLanguage.current,{sensitivity:'base',numeric:true});
      for (const entry of entries) {
        const {data,card,filters,original,name,choice,link} = entry;
        const title = WikiLanguage.text(original);
        // Keep the bookmark and the controls attached to the existing card.
        const label = [...(entry.ripple || name).childNodes].find(node => node.nodeType === Node.TEXT_NODE);
        if (label) label.data = title;
        link.querySelector('span').textContent = title;
        choice.querySelector('span').textContent = title;
        entry.localized = [title, WikiLanguage.text(data.class), WikiLanguage.text(data.category),
          ...indications(card), ...infusionTerms(card).map(key => WikiLanguage.text(key)),
          ...Array.from(filters,key => WikiLanguage.text(key))].join(' ').toLowerCase();
      }
      entries.sort((a,b) => order.compare(a.name.textContent,b.name.textContent));
      index.append(...entries.map(entry => entry.link));
      choices.append(...entries.map(entry => entry.choice));
      label.textContent = byId.get(primary).name.textContent;
      if (secondary) {
        left.setAttribute('aria-description',label.textContent);
        right.setAttribute('aria-description',byId.get(secondary).name.textContent);
      }
      filter(false);
      if (trigger) updateChoices();
      position(byId.get(primary).link, index);
    });
    listen(wide, 'change', () => {
      if (main.matches('.no-results')) reset(false);
      const el = target();
      const closing = el?.classList.contains('drug') && (chart.open || delivery.open);
      display(el);
      // A native fragment scroll can run against the old, expanded height
      // during rotation. Recheck the anchor once the new bar has settled.
      if (closing) requestAnimationFrame(() => {
        if (el !== target() || view.signal.aborted || chart.open || delivery.open) return;
        const inset = wide.matches ? 0 : rail.getBoundingClientRect().bottom;
        if (resources.getBoundingClientRect().top < inset)
          window.scrollTo({top:0,behavior:'instant'});
      });
    });
    clear.addEventListener('click', () => { reset(); input.focus(); });
    input.addEventListener('keydown', event => {
      if (event.isComposing || !['Enter','ArrowDown'].includes(event.key)) return;
      const matches = entries.filter(entry => !entry.link.hidden);
      if (!matches.length) return;
      event.preventDefault();
      if (event.key === 'ArrowDown') matches[0].link.focus();
      else {
        (exactDrug(input.value, matches) || matches[0]).link.click();
        input.blur();
      }
    });
    index.addEventListener('click', event => {
      if (!wide.matches && event.target.closest('a')) picker.focus({preventScroll:true});
    });
    index.addEventListener('keydown', event => {
      if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
      const visible = links.filter(link => !link.hidden);
      const i = visible.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
      event.preventDefault();
      (visible[i] || (i < 0 ? input : event.target)).focus();
    });
    reset(false);
    // Open the list on compact screens. A direct link goes straight to its card.
    navigate(el => {
      display(el);
      if (!wide.matches) openList(!location.hash || !!el?.closest('.med-source-index'));
    });
    return;
  }

  // Keep the complete outline while showing one topic at a time.
  // A part is a link within the lesson, never an extra lesson or a
  // completion check. Follow the active lesson until a reader pins a list.
  for (const button of list.querySelectorAll('.parts-toggle')) {
    const owner = button.nextElementSibling;
    const group = document.getElementById(button.getAttribute('aria-controls'));
    const links = [...group.children].map(link => ({
      link, heading:document.getElementById(link.hash.slice(1))
    })).filter(row => row.heading);
    const setOpen = open => {
      if (group.hidden === !open && button.getAttribute('aria-expanded') === String(open)) return;
      button.setAttribute('aria-expanded',String(open));
      group.inert = !open;
      group.hidden = !open;
    };
    const part = {owner,button,links,setOpen};
    button.addEventListener('click',() => {
      button.dataset.manual = '';
      if (!group.hidden) frameBranch(owner,group,false);
      setOpen(group.hidden);
      if (!group.hidden) {
        frameBranch(owner,group,true);
        revealBranch(group);
      }
    });
    parts.push(part);
  }
  listen(window,'hashchange',() => {
    const linked = target();
    const destination = parts.find(part => part.links.some(row => row.heading === linked));
    if (destination && !destination.button.hasAttribute('data-manual')) destination.setOpen(true);
  });
  // Follow the article only when the reader isn't browsing the outline.
  // Keep the selected row inside the sticky header and the lower edge.
  function followRow(link,instant) {
    if (!wide.matches || list.hasAttribute('data-restoring') || !link ||
        (!instant && list.matches(':hover,:has(:focus-visible)'))) return;
    const box = list.getBoundingClientRect(), row = link.getBoundingClientRect();
    const top = panelTop(list,box)+treeInset(link);
    if (!row.height) return;
    const margin = Math.min(28,Math.max(0,(box.bottom-top-row.height)/2));
    const above = row.top-top-margin, below = row.bottom-box.bottom+margin;
    const delta = above < 0 ? above : below > 0 ? below : 0;
    if (delta) moveTree(list,list.scrollTop+delta,{instant});
    else stopTree(list);
  }
  let currentPart;
  function markPart(row) {
    if (currentPart !== row) {
      currentPart?.link.classList.remove('part-current');
      currentPart = row;
      currentPart?.link.classList.add('part-current');
    }
    selectSkill(row && skills.get(row.link.hash));
  }
  const jumps = new Map([...menu.querySelectorAll('[data-jump]')].map(a => [a.dataset.jump,a]));
  // A parent label opens its whole subtree. Leaf links, search and history
  // keep the reader's exact destination and the rest of the tree untouched.
  view.expandSelection = link => {
    const jump = list.contains(link) ? jumps.get(link.dataset.a) : link;
    const row = jump?.closest('.guide-row');
    const children = (row || jump)?.nextElementSibling;
    if (!children?.matches('.guide-jumps,.jump-children,.skill-links')) return;

    const scope = children.matches('.skill-links') ? jump.parentElement : children;
    // Pin the matching entries in Contents so progress tracking won't fold
    // the other skills as soon as the first heading comes into view.
    if (row) for (const group of list.querySelectorAll('.nav-topic')) group.open = true;
    for (const part of parts) {
      if (!scope.contains(jumps.get(part.owner.dataset.a))) continue;
      const opening = part.owner === link && part.button.getAttribute('aria-expanded') === 'false';
      part.button.dataset.manual = '';
      part.setOpen(true);
      if (opening) {
        frameBranch(part.owner,part.owner.nextElementSibling,true);
        revealBranch(part.owner.nextElementSibling);
      }
      revealTopic(part.owner);
    }
  };
  const stops = [...list.querySelectorAll('[data-a]')].map(link => ({
    link, heading:document.getElementById(link.dataset.a)
  })).filter(item => item.heading);
  // Both trees read the same ordered headings, even if one tree is folded.
  const readings = new Map();
  for (const item of stops) {
    item.section = item.heading.closest('section.sec');
    item.parts = parts.find(row=>row.owner === item.link);
    if (!readings.has(item.section)) readings.set(item.section,[]);
    const rows = readings.get(item.section);
    rows.push({item,heading:item.heading});
    for (const part of item.parts?.links || []) rows.push({item,part,heading:part.heading});
  }
  if (!stops.length) return;
  const count = list.querySelector('.guide-count');
  rail.classList.add('guide-rail');
  rail.classList.toggle('long-outline',stops.length > 11);

  // A step is a complete section. The smaller outline entries (e.g. individual
  // fluids and settings) remain together with their headings and controls.
  const sections = [...main.querySelectorAll(':scope > .sec, :scope > .topic-group > .sec')];
  if (!sections.length) return;
  const forward = document.getElementById('next-guide');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const tails = new Map();
  const groups = [...main.querySelectorAll(':scope > .topic-group')];
  main.classList.add('lesson-active');
  let selected, turnFrame, arrival, titleSlide, departure;
  let requested, landed;
  view.resultRow = () => {
    const anchor = target();
    if (!anchor) return;
    const rows = readings.get(selected);
    if (!rows) return;
    // A result can point at a whole section while the matched sentence
    // sits under a more specific heading. Prefer an exact linked leaf.
    const direct = rows.find(row=>row.heading === anchor);
    const node = view.savedLanding?.node || (view.searchJump && selected.querySelector('.search-hit'));
    const nearest = point => point && selected.contains(point) && rows.findLast(({heading})=>
      heading.contains(point) || (heading.compareDocumentPosition(point) & Node.DOCUMENT_POSITION_FOLLOWING));
    const row = (direct?.part && direct) || nearest(node) || direct || nearest(anchor);
    if (!row) return jumps.get(anchor.id);
    requested = row;
    landed = scrollY;
    const {item,part} = row;
    revealTopic(item.link);
    if (part) item.parts.setOpen(true);
    if (document.documentElement.dataset.linkMove !== 'layout') view.syncReading();
    return part ? skills.get(part.link.hash) : jumps.get(item.heading.id);
  };
  function displayLesson(section, outgoing) {
    if (selected !== section) {
      selected?.querySelectorAll('video').forEach(clip => clip.pause());
      requested = null;
    }
    selected = section;
    for (const step of sections) {
      step.hidden = step !== section && step !== outgoing;
      step.toggleAttribute('data-departing',step === outgoing);
    }
    for (const group of groups) group.hidden = !group.contains(section) && !group.contains(outgoing);
  }
  function stopLessonMotion() {
    view.finishLesson = null;
    cancelAnimationFrame(turnFrame);
    turnFrame = 0;
    arrival?.cancel();
    titleSlide?.cancel();
    departure?.cancel();
  }
  // A fragment owns the selection only during the trip to its destination.
  // In particular, scrolling back past a link must not reselect it.
  function requestHeading(anchor) {
    requested = readings.get(selected)?.find(row => row.heading === anchor);
    landed = undefined;
  }
  listen(document,'click',event => {
    const link = event.target.closest('a[href]');
    if (event.defaultPrevented || !link?.hash || link.href !== location.href ||
        event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    requestHeading(target());
    scheduleTracking();
  });
  function followLocation(event) {
    if (target()?.closest('#experimental-zone') && selected) return;
    stopLessonMotion();
    const anchor = target() || main.querySelector('.lesson-nav:not([hidden])');
    const section = sections.find(step => step.contains(anchor)) ||
      anchor?.closest('.topic-group')?.querySelector('.sec');
    displayLesson(section || sections[0]);
    if (event?.isTrusted || event?.guideLink || (!event && !view.resuming && !view.fromHistory && !view.previous)) {
      requestHeading(anchor);
    }
  }
  // Unhide fragment destinations before other controls open and position them.
  followLocation();
  listen(window, 'hashchange', followLocation, true);
  listen(window, 'beforeprint', () => {
    followLocation();
    for (const node of [...sections, ...groups]) node.hidden = false;
  });
  listen(window, 'afterprint', () => { followLocation(); scheduleTracking(); });

  function advance(link, next, destination, sideways = false, shift = 0) {
    if (turnFrame) return;
    view.cancelGuideTurn();
    view.tools.remember();
    view.tools.syncReturn();
    const resume = sections.indexOf(next) < sections.indexOf(selected) && view.tools.recalled(link.hash,view.slug);
    history.replaceState({...history.state,guideY:scrollY},'');
    history.pushState(null,'',link.hash);
    const previous = selected;
    const reverse = sections.indexOf(next) < sections.indexOf(previous);
    const origin = previous.getBoundingClientRect().top + shift;
    displayLesson(next, previous);
    // Prepending the prior topic changes the old topic's document position.
    // Hold the old frame steady before moving the viewport back up.
    const start = scrollY + previous.getBoundingClientRect().top - origin;
    const offset = resume ? resume.top : parseFloat(getComputedStyle(destination).scrollMarginTop) || 0;
    const end = Math.max(0,Math.min(scrollY + destination.getBoundingClientRect().top - offset,
      document.scrollingElement.scrollHeight - innerHeight));
    function finish(focus = true) {
      stopLessonMotion();
      displayLesson(next);
      if (!view.tools.restore(next,destination,resume)) destination.scrollIntoView({block:'start',behavior:'instant'});
      destination.tabIndex = -1;
      if (focus && !sideways) destination.focus({preventScroll:true});
      updateControls();
      scheduleTracking();
    }
    if (sideways || !motion.matches) return finish();
    view.finishLesson = () => finish(false);
    // Limit the visible travel for distant jumps. Scroll only the first
    // screen and offset the incoming step by the remaining distance.
    const travel = Math.sign(end-start) * Math.min(Math.abs(end-start),innerHeight * 1.15);
    const remainder = end - start - travel;
    window.scrollTo({top:start,behavior:'instant'});
    const duration = 400;
    // Hand the visible footer title to the incoming heading in place. Its
    // natural position is farther down, beyond the footer and section gap.
    const from = !reverse && previous.querySelector('.lesson-next strong')?.getBoundingClientRect();
    const to = destination.getBoundingClientRect();
    const aligned = from && from.top >= 0 && from.bottom <= innerHeight && to.top >= from.top;
    const began = performance.now();
    if (aligned) {
      const text = document.createRange();
      text.selectNodeContents(destination);
      const bounds = text.getBoundingClientRect();
      const scale = Math.max(.75,Math.min(1,from.height / to.height,from.width / bounds.width));
      const dx = from.left + from.width/2 - to.left - (bounds.left + bounds.width/2 - to.left)*scale;
      titleSlide = destination.animate([
        {transformOrigin:'top left',transform:'translateX('+dx+'px) scale('+scale+')'},
        {transformOrigin:'top left',transform:'none'}],
        {duration,easing:'cubic-bezier(.32,.05,.25,1)',id:'lesson-title'});
    }
    departure = previous.animate([{opacity:1},{opacity:0}],{
      duration:duration*.72,easing:'ease-in-out',fill:'both',id:'lesson-departure'
    });
    const lift = aligned ? from.top-to.top : -remainder + (reverse ? -36 : 36);
    arrival = next.animate([{opacity:aligned ? .54 : 0,transform:'translateY('+lift+'px)'},
      {opacity:1,transform:'translateY('+(-remainder)+'px)'}], {
      duration, easing:'cubic-bezier(.3333,0,.6667,1)', id:'lesson-arrival',fill:'both'
    });
    function scroll(now) {
      const t = Math.min(1,Math.max(0,(now - began) / duration));
      if (t === 1) return finish();
      const eased = t * t * (3 - 2 * t);
      window.scrollTo({top:start + travel * eased,behavior:'instant'});
      turnFrame = requestAnimationFrame(scroll);
    }
    turnFrame = requestAnimationFrame(scroll);
  }

  // Keep the destination in the link for touch, keyboard and screen readers.
  function lessonArrow(link) {
    const arrow = link.dataset.nextSection
      ? '<path d="M5 5l7 7 7-7"/><path d="M5 12l7 7 7-7"/>'
      : '<path d="M12 3v17M5 13l7 7 7-7"/>';
    link.classList.add('lesson-next');
    const cue = create('span','lesson-cue');
    cue.setAttribute('aria-hidden','true');
    cue.append(create('span','lesson-invite','Hover here and scroll to move on to the next section'),
      create('span','lesson-prefix','Next Section:'));
    link.prepend(cue);
    if (link.dataset.nextSection) {
      const name = create('span','lesson-section',link.dataset.nextSection);
      name.setAttribute('aria-hidden','true');
      link.append(name);
    }
    link.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="square">' + arrow + '</svg>');
  }
  for (const [index,section] of sections.entries()) {
    section.classList.add('lesson-step');
    // Start here has its own sequence, which can jump between guides.
    const lesson = section.querySelector('.lesson-nav:not([hidden])');
    const next = sections[index + 1];
    const destination = next ? next.querySelector('.sec-head :is(h2,h3)[id]') : forward;
    if (!lesson && !destination) continue;
    const tail = create('div','lesson-tail');
    section.append(tail);
    tails.set(section,tail);
    if (lesson) {
      lessonArrow(lesson.querySelector('a[rel="next"]'));
      tail.append(lesson);
      continue;
    }
    const link = create('a');
    link.href = next ? '#' + destination.id : destination.getAttribute('href');
    if (!next && destination.dataset.nextSection) link.dataset.nextSection = destination.dataset.nextSection;
    link.append(create('strong','',destination.textContent.trim()));
    lessonArrow(link);
    tail.append(link);
    if (!next) continue;
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      advance(link, next, destination);
    });
  }

  // Navigation follows the same order as the outgoing link, including
  // the shorter Start here sequence and the ends of neighboring guides.
  function adjacent(direction) {
    if (!selected || turnFrame) return null;
    const back = direction < 0;
    const lesson = selected.querySelector('.lesson-nav:not([hidden])');
    if (lesson && back) {
      const link = document.createElement('a');
      link.href = lesson.dataset.previous;
      link.hidden = true;
      link.dataset.direction = 'previous';
      const resume = view.tools.recalled(lesson.dataset.previous.split('?')[0] + link.hash,view.slug);
      return {href:link.href,resume,label:WikiLanguage.text(lesson.dataset.backLabel),go() {
        view.tools.setPrevious(resume);
        lesson.append(link);
        link.click();
        link.remove();
      }};
    }
    const other = !lesson && sections[sections.indexOf(selected) + direction];
    if (other) {
      const heading = other.querySelector('.sec-head :is(h2,h3)[id]');
      const resume = back && view.tools.recalled('#'+heading.id,view.slug);
      return {section:other,resume,label:heading.textContent.trim(),go:(sideways,shift) => advance({hash:'#'+heading.id},other,heading,sideways,shift)};
    }
    const link = back ? document.getElementById('previous-guide') : selected.querySelector('.lesson-next');
    if (!link) return null;
    const resume = back && view.tools.recalled(link.getAttribute('href'),view.slug);
    const label = (link.querySelector('strong') || link).textContent.trim();
    return {href:link.href,resume,label,go() {
      view.tools.setPrevious(resume);
      link.click();
    }};
  }
  const controls = create('div','lesson-controls');
  const header = list.querySelector('.outline-head');
  const buttons = [-1,1].map(direction => {
    const button = create('button',direction === -1 ? 'topic-prev' : 'topic-next');
    button.type = 'button';
    button.setAttribute('aria-keyshortcuts',direction === -1 ? 'ArrowLeft' : 'ArrowRight');
    button.innerHTML = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="square" stroke-width="2"><path d="M5 9l7 7 7-7"/></svg>';
    button.addEventListener('click',() => {
      if (!wide.matches) openList(false);
      adjacent(direction)?.go();
    });
    controls.append(button);
    return button;
  });
  function placeControls() {
    if (wide.matches) header.append(controls);
    else picker.after(controls);
  }
  function updateControls() {
    buttons.forEach((button,index) => {
      const destination = adjacent(index ? 1 : -1);
      const name = WikiLanguage.text(index ? 'Next' : 'Previous');
      button.disabled = !destination;
      button.title = destination ? name + ' · ' + destination.label : name;
      button.setAttribute('aria-label',button.title);
    });
  }
  placeControls();
  updateControls();
  listen(wide,'change',placeControls);
  listen(window,'wiki-language-change',updateControls);
  listen(window,'hashchange',updateControls);
  listen(document,'keydown',event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    if (main.hidden || main.inert || !list.hidden && !wide.matches || document.querySelector('dialog[open]') ||
        event.target.isContentEditable || event.target.closest('button,input,textarea,select,summary,audio,video,' +
        'a,[role=slider],[role=tab],[role=application],.tp-guide,.vw-guide,.side,.sb-list,.opt-viewport,[contenteditable]')) return;
    const destination = adjacent(event.key === 'ArrowLeft' ? -1 : 1);
    if (destination) {
      event.preventDefault();
      destination.go();
    }
  });
  enableLessonPull(view,main,adjacent);

  // A fragment jump should never mark the intervening sections as viewed.
  // Keep the visit local to this guide and to this version of the wiki.
  const progressKey = ['acm.viewed',document.querySelector('.side .ver')?.textContent,view.path].join(':');
  const viewed = new Set(), started = new Set();
  function markStarted(item) {
    started.add(item.heading.id);
    item.link.classList.add('started');
    item.link.setAttribute('aria-description', WikiLanguage.text('In progress'));
  }
  function markViewed(item) {
    started.delete(item.heading.id);
    item.link.classList.remove('started');
    viewed.add(item.heading.id);
    item.link.classList.add('viewed');
    item.link.setAttribute('aria-description',WikiLanguage.text('Viewed'));
  }
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey) || '[]');
    const partial = JSON.parse(localStorage.getItem(progressKey+'.partial') || '[]');
    for (const item of stops) {
      if (saved.includes(item.heading.id)) markViewed(item);
      else if (partial.includes(item.heading.id)) markStarted(item);
    }
  } catch { /* This browser may disable storage for local files. */ }

  let visitTimer;
  function recordViews(inset, atEnd) {
    clearTimeout(visitTimer);
    const paused = document.hidden || main.inert || (!wide.matches && !list.hidden) || document.querySelector('dialog[open]');
    const now = performance.now();
    let delay = Infinity, changed = false;
    for (const [i,item] of stops.entries()) {
      if (viewed.has(item.heading.id)) continue;
      if (paused || !selected.contains(item.heading)) { item.since = null; continue; }
      const top = item.heading.getBoundingClientRect().top;
      // The space before Next is outside the reading area.
      const end = tails.get(item.section)?.getBoundingClientRect().top ?? item.section.getBoundingClientRect().bottom;
      const following = stops[i+1]?.heading;
      const bottom = selected.contains(following) ? Math.min(end,following.getBoundingClientRect().top) : end;
      // Count time on the section, not time with just its heading at the
      // bottom of the screen. A long section must also reach its last lines.
      const shown = Math.min(bottom,innerHeight) - Math.max(top,inset);
      if (shown <= 0 || shown < Math.min(100,(bottom - top) * .55,(innerHeight - inset) * .5)) {
        item.since = null;
        continue;
      }
      if (item.since == null && top < inset - 48 && i !== current) continue;
      item.since ??= now;
      // On large displays several upcoming sections can be fully visible.
      // Wait for them to approach the reading position unless the page ends.
      if (!atEnd && i !== current && top > inset + (innerHeight - inset) * .30) continue;
      const remaining = 900 - (now - item.since);
      if (remaining > 0) delay = Math.min(delay,remaining);
      else if (bottom <= innerHeight + 36) { markViewed(item); changed = true; }
      else if (!started.has(item.heading.id)) { markStarted(item); changed = true; }
    }
    if (Number.isFinite(delay)) visitTimer = setTimeout(scheduleTracking,Math.ceil(delay));
    if (changed) {
      try {
        localStorage.setItem(progressKey,JSON.stringify([...viewed]));
        localStorage.setItem(progressKey+'.partial',JSON.stringify([...started]));
      } catch { /* Session only. */ }
    }
  }
  listen(document, 'visibilitychange',() => {
    if (document.hidden) {
      clearTimeout(visitTimer);
      for (const item of stops) item.since = null;
    } else scheduleTracking();
  });
  const watchReadingArea = new MutationObserver(scheduleTracking);
  watchReadingArea.observe(list,{attributes:true,attributeFilter:['hidden']});
  watchReadingArea.observe(main,{attributes:true,attributeFilter:['inert']});
  listen(document, 'close',scheduleTracking,true);
  const titleWindow = create('span','topic-title-window');
  label.before(titleWindow);
  titleWindow.append(label);
  // Only the live title belongs to the Contents button's accessible name.
  // Clip the departing label to the same space, including two line titles.
  let incoming;
  function clearTitle() {
    incoming?.cancel();
    titleWindow.querySelector('[aria-hidden]')?.remove();
  }
  viewCleanup(clearTitle);
  listen(motion,'change',clearTitle);
  listen(wide,'change',clearTitle);
  view.slideTitle = (from,direction) => {
    clearTitle();
    if (!direction || !from || from === label.textContent || wide.matches || !motion.matches) return;
    const leaving = create('span','sb-cur',from);
    leaving.setAttribute('aria-hidden','true');
    leaving.translate = false;
    titleWindow.append(leaving);
    const timing = {duration:180,easing:'cubic-bezier(.22,.72,.24,1)'};
    const shift = sign => 'translateY('+sign*direction*115+'%)';
    const exit = leaving.animate([{transform:'none',opacity:1},{transform:shift(-1),opacity:0}],timing);
    exit.onfinish = () => leaving.remove();
    incoming = label.animate([{transform:shift(1),opacity:0},{transform:'none',opacity:1}],
      {...timing,id:'topic-title'});
  };
  // The original heading keeps its space. Never use scroll direction to
  // decide whether the title is large, including on Back or a saved link.
  const heading = main.querySelector(':scope > h1');
  const strip = create('div','lesson-title-bar');
  const toTop = create('button','lesson-top');
  toTop.type = 'button';
  toTop.translate = false;
  toTop.addEventListener('click',() => {
    view.finishLesson?.();
    openList(false);
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:motion.matches ? 'smooth' : 'instant'});
  });
  const compactTitle = create('div');
  const compactText = create('span','lesson-dock-text');
  compactText.translate = false;
  toTop.append(compactText);
  strip.append(compactTitle);
  heading?.before(strip);
  const phoneTitle = document.querySelector('#mbar .mbar-home');
  const contents = picker.querySelector('.sb-lab');
  let flight, lastWidth, lastHeight, lastDock, lastProgress;
  function stopFlight() {
    if (!flight) return;
    for (const {copy} of flight.lines) copy.remove();
    for (const el of [flight.dock,picker,controls]) {
      el.style.removeProperty('opacity');
      el.style.removeProperty('visibility');
    }
    contents.style.removeProperty('width');
    main.classList.remove('moving-title');
    flight = null;
  }
  // Measure the final text itself, including the actual font and the space
  // reserved for the menu, search and lesson controls at this breakpoint.
  function setDock(dock, title) {
    for (const el of [phoneTitle,contents]) {
      if (el && el !== dock) el.removeAttribute('data-lesson-title');
    }
    if (dock !== contents) contents.style.removeProperty('--dock-width');
    if (!dock) {
      toTop.remove();
      return;
    }
    if (dock !== compactTitle) dock.dataset.lessonTitle = title;
    toTop.title = WikiLanguage.text('Back to top');
    toTop.setAttribute('aria-label',title + ', ' + toTop.title);
    // Keep the action outside the phone Home link and the Contents toggle.
    if (dock === compactTitle) dock.append(toTop);
    else if (dock === phoneTitle) dock.after(toTop);
    else picker.before(toTop);
    compactText.style.transform = 'none';
    const width = Math.max(1,Math.ceil(compactText.getBoundingClientRect().width));
    if (dock === contents) {
      contents.style.setProperty('--dock-width',width+'px');
      toTop.style.setProperty('--dock-left',contents.offsetLeft+'px');
      toTop.style.setProperty('--dock-width',contents.getBoundingClientRect().width+'px');
    }
    const fit = Math.min(1,toTop.clientWidth / width);
    // Preserve the height of small lettering on narrow phones.
    compactText.style.transform = 'scale('+fit+','+Math.max(.74,fit)+')';
  }

  const titleRange = document.createRange();
  function textRect(node, start = 0, end = node.length) {
    titleRange.setStart(node,start);
    titleRange.setEnd(node,end);
    return titleRange.getBoundingClientRect();
  }
  // A balanced heading may break differently at every width. Read the
  // rendered lines without inserting spans that would change line breaking.
  function titleLines(node) {
    const lines = [];
    let line;
    for (const match of node.data.matchAll(/\S/gu)) {
      const start = match.index, end = start + match[0].length;
      const box = textRect(node,start,end);
      const center = box.top + box.height/2;
      if (!line || Math.abs(center-line.center) > box.height/2) {
        line = {start,center};
        lines.push(line);
      }
      line.end = end;
    }
    return lines;
  }
  const mix = (a,b,t) => a+(b-a)*t;
  function ramp(start,end,value) {
    const t = Math.max(0,Math.min(1,(value-start)/(end-start)));
    return t*t*(3-2*t);
  }
  // Measure both endpoints once. The heading stays in the document, but its
  // start is the unscrolled position, even if we came from a saved paragraph.
  function measureTitle(dock, title, y) {
    setDock(null);
    const phone = dock === phoneTitle;
    const tablet = dock === contents;
    const before = tablet && contents.getBoundingClientRect().width;
    const lines = titleLines(heading.firstChild);
    const size = getComputedStyle(heading).fontSize;
    const bar = picker.getBoundingClientRect();
    const arrows = phone && controls.getBoundingClientRect();
    setDock(dock,title);
    const after = tablet && contents.getBoundingClientRect().width;
    for (const line of lines) {
      line.large = textRect(heading.firstChild,line.start,line.end);
      line.large.y += y;
      line.small = textRect(compactText.firstChild,line.start,line.end);
    }
    setDock(null);
    for (const line of lines) {
      const copy = line.copy = create('span','lesson-title-flight',title.slice(line.start,line.end));
      copy.translate = false;
      copy.setAttribute('aria-hidden','true');
      copy.style.fontSize = size;
      document.body.append(copy);
    }
    for (const line of lines) line.base = textRect(line.copy.firstChild);
    main.classList.add('moving-title');
    // A single fade covers the whole crossing, including gaps between lines.
    const clearArrows = phone && lines.some(({large,small}) =>
      Math.max(large.right,small.right) > arrows.left-6);
    return {lines,dock,phone,tablet,before,after,bar,clearArrows};
  }

  // A hidden Home link or section arrow must not catch a tap on the title.
  function fadeControl(el,opacity) {
    el.style.opacity = opacity;
    el.style.visibility = opacity < .05 ? 'hidden' : '';
  }

  // Each line follows one continuous path between its two measured positions.
  // Controls may fade behind the words, but never steer or resize them.
  function positionTitle(t) {
    const {lines,dock,phone,tablet,before,after,bar,clearArrows} = flight;
    const first = lines[0].large;
    const wideBar = !phone && !tablet;
    // Place the words side by side before their baselines meet.
    const across = phone || lines.length > 1 ? ramp(0,wideBar ? .7 : .73,t) : t;
    const rise = ramp(wideBar ? .16 : .35,1,t);
    // Clear the section controls before they reappear under a three line title.
    const lift = t + (wideBar ? 1 : phone ? .72 : 0)*t*(1-t);
    let top = Infinity, bottom = -Infinity;
    for (const {copy,base,large,small} of lines) {
      const x = mix(large.x,small.x,across);
      const y = mix(first.y,small.y,lift)+(large.y-first.y)*(1-rise);
      const w = mix(large.width,small.width,across);
      const h = mix(large.height,small.height,across);
      const sx = w/base.width, sy = h/base.height;
      copy.style.transform = 'translate('+(x-base.x*sx)+'px,'+(y-base.y*sy)+'px) scale('+sx+','+sy+')';
      if (phone) {
        top = Math.min(top,y);
        bottom = Math.max(bottom,y+h);
      }
    }
    if (phone) {
      const crossing = (1-ramp(bar.bottom-8,bar.bottom+10,top))*ramp(bar.top-6,bar.top+10,bottom);
      fadeControl(picker,1-crossing);
      if (clearArrows) fadeControl(controls,1-crossing);
      fadeControl(dock,ramp(bar.top,bar.top+32,top));
    } else if (tablet) {
      contents.style.width = mix(before,after,ramp(0,.66,t))+'px';
      contents.style.opacity = 1-ramp(.04,.43,t);
    } else {
      dock.style.opacity = ramp(.05,.83,t);
    }
  }

  // Fit the longest word before measuring the lines. Otherwise a few
  // letters of a long translated word can travel as a separate line.
  function fitHeading() {
    heading.style.removeProperty('font-size');
    if (desktop.matches) return;
    // Measure unbroken words in the actual heading. Its padding reserves
    // the bookmark, and glyph widths can round differently at each size.
    heading.style.overflowWrap = 'normal';
    const style = getComputedStyle(heading);
    const inset = parseFloat(style.paddingLeft)+parseFloat(style.paddingRight);
    const width = heading.clientWidth-inset;
    if (width>0) for (let i=0;i<4;i++) {
      const needed = heading.scrollWidth-inset;
      if (needed<=width) break;
      const size = parseFloat(style.fontSize);
      const adjusted = Math.min(size-.5,size*(width-3)/needed);
      heading.style.fontSize = 'max(1.18rem,'+adjusted+'px)';
      if (parseFloat(style.fontSize)>=size) break;
    }
    heading.style.removeProperty('overflow-wrap');
  }
  function compactHeading(inset) {
    if (!heading) return;
    let rect = heading.getBoundingClientRect();
    const dock = wide.matches ? compactTitle : desktop.matches ? contents : phoneTitle;
    const title = heading.textContent;
    if (lastWidth !== rect.width || lastDock !== dock || compactText.textContent !== title) {
      fitHeading();
      rect = heading.getBoundingClientRect();
    }
    const y = Math.max(0,scrollY);
    const distance = Math.min(140,Math.max(80,rect.height+32),
      Math.max(1,document.documentElement.scrollHeight-innerHeight));
    const gradual = motion.matches && heading.childNodes.length === 1 &&
      heading.firstChild.nodeType === Node.TEXT_NODE && title.trim();
    const progress = gradual ? Math.min(1,y/distance) : Number(rect.top<inset);
    const changed = lastWidth !== rect.width || lastHeight !== rect.height ||
      lastDock !== dock || compactText.textContent !== title;
    if (!changed && progress === lastProgress) return;
    if (changed) {
      stopFlight();
      lastWidth = rect.width;
      lastHeight = rect.height;
      lastDock = dock;
      compactText.textContent = title;
    }
    lastProgress = progress;
    main.classList.toggle('title-compact',progress === 1);
    if (progress === 0 || progress === 1) {
      stopFlight();
      setDock(progress ? dock : null,title);
      return;
    }
    if (!flight) flight = measureTitle(dock,title,y);
    positionTitle(progress);
  }
  function refitTitle() {
    lastWidth = undefined;
    scheduleTracking();
  }
  listen(document.fonts,'loadingdone',refitTitle);
  listen(motion,'change',refitTitle);
  listen(window,'wiki-language-change',refitTitle);
  viewCleanup(() => {
    stopFlight();
    setDock(null);
  });
  // Only a new reading gesture takes the tree back from a reader browsing
  // it. A scroll event alone could be momentum, history or a layout change.
  let readingFrom, followedRow;
  let browsingOutline = false, draggingPage = false;
  function pauseReading() {
    readingFrom = followedRow = undefined;
    draggingPage = false;
  }
  function readInput(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest?.('.side,#secbar,dialog,input,textarea,select,[contenteditable]')) return;
    readingFrom ??= scrollY;
    releaseJump();
  }
  for (const tree of [side,list]) {
    for (const type of ['wheel','pointerdown','touchstart','keydown','focusin']) {
      listen(tree,type,event => {
        pauseReading();
        if (tree === list && (type === 'wheel' || type === 'touchstart' || type === 'keydown' ||
            event.target === list)) browsingOutline = true;
      },{capture:true,passive:true});
    }
  }
  listen(window,'hashchange',() => { pauseReading(); browsingOutline = false; });
  // A reader can hold the scrollbar thumb still, then drag it farther
  // without another wheel event or pointer press.
  listen(window,'pointerdown',event => {
    pauseReading();
    draggingPage = event.target === document.documentElement;
    if (draggingPage || event.button === 1) readInput(event);
  },{passive:true});
  for (const type of ['pointerup','pointercancel','blur']) {
    listen(window,type,() => { draggingPage = false; });
  }
  let current = -1;
  let frame = 0;
  function showParts(link) {
    for (const part of parts) {
      if (!part.button.hasAttribute('data-manual')) part.setOpen(part.owner === link);
    }
  }
  function mark(index) {
    const {heading,link} = stops[index];
    const previousTitle = label.textContent;
    const direction = current < 0 ? 0 : Math.sign(index-current);
    current = index;
    label.textContent = heading.textContent;
    view.slideTitle(previousTitle,direction);
    count.textContent = (index + 1) + ' of ' + stops.length;
    for (const item of stops) active(item.link, item.link === link);
    if (!browsingOutline) showParts(link);
    for (const [id,jump] of jumps) active(jump, id === heading.id);
  }
  function readingAt(rows,inset,total) {
    const y = Math.max(0,scrollY);
    const remaining = Math.max(0,total-y);
    const line = Math.max(56,inset+32);
    if (requested && landed === undefined) {
      const el = requested.heading;
      const margin = parseFloat(getComputedStyle(el).scrollMarginTop);
      const goal = view.savedLanding?.target===el ? view.savedLanding.y :
        Math.min(total,Math.max(0,y+el.getBoundingClientRect().top-margin));
      if (Math.abs(y-goal) <= 1) landed = y;
      return requested;
    }
    // The linked title starts in the middle of the viewport. Keep the
    // active path with it as it travels up to the normal reading line.
    // Small corrections after landing should not select a neighbor.
    if (requested && (Math.abs(y-landed)<=16 ||
        (y>landed && requested.heading.getBoundingClientRect().top>line))) return requested;

    // Share the remaining scroll distance between the last headings.
    // Include the previous one if it would get less than 12px before
    // the next highlight. Earlier titles keep their natural positions.
    const tail = [];
    let index = 0, room = total;
    for (let i=rows.length-1; i>=0; i--) {
      const box = rows[i].heading.getBoundingClientRect();
      if (!box.height) continue;
      const left = remaining + line - box.top;
      if (left < 12 * (tail.length+1)) {
        tail.push(i);
        continue;
      }
      room = Math.min(room,left);
      if (box.top <= line) {
        index = i;
        break;
      }
    }
    if (total > 0 && tail.length) {
      const gap = Math.min(88,room/(tail.length+1));
      index = tail.find((_,i) => remaining <= (i+.5)*gap) ?? index;
    }
    // Several short links can share one landing at the bottom. Moving
    // back up from any of them must never select a later sibling.
    if (requested && y < landed && index > rows.indexOf(requested)) return requested;
    // Once the reader moves on, the old fragment must no longer change
    // the scroll margin for returning to that row in the normal flow.
    if (requested?.heading.hasAttribute('data-guide-anchor')) requested.heading.dataset.guideAnchor = 'past';
    requested = null;
    return rows[index];
  }
  function track() {
    frame = 0;
    if (document.documentElement.classList.contains('zone-view')) return;
    const bar = wide.matches ? 0 : rail.getBoundingClientRect().bottom;
    if (turnFrame) return;
    compactHeading(bar);
    const inset = wide.matches && main.classList.contains('title-compact')
      ? compactTitle.offsetHeight : bar;
    const rows = readings.get(selected);
    if (!rows?.length) return;
    const total = Math.max(0,document.documentElement.scrollHeight-innerHeight);
    const atEnd = total > 0 && scrollY >= total - 2;
    const row = readingAt(rows,inset,total);
    const {item:here,part} = row;
    const index = stops.indexOf(here);
    const first = current < 0;
    const changed = current !== index || label.textContent !== here.heading.textContent;
    const reading = readingFrom !== undefined && scrollY !== readingFrom &&
      !document.documentElement.matches('[data-resuming],[data-guide-turn],[data-swipe-commit]');
    const catchUp = reading && !followedRow;
    const follow = changed || currentPart !== part || catchUp;
    if (reading) {
      readingFrom = scrollY;
      if (browsingOutline && !changed) showParts(here.link);
      browsingOutline = false;
    }
    if (changed) mark(index);
    markPart(part);
    if (follow && !browsingOutline) followRow(part && !part.link.parentElement.hidden ? part.link : here.link,first);
    if (reading && followedRow !== row) {
      followedRow = row;
      revealLibraryRow(activeSkill || jumps.get(here.heading.id),{reading:true});
    }
    const head = selected.getBoundingClientRect().top;
    const bottom = tails.get(selected)?.getBoundingClientRect().top ?? selected.getBoundingClientRect().bottom;
    const travel = bottom - head - (innerHeight - inset);
    const fraction = travel <= 1 ? Number(bottom <= innerHeight+1) : Math.max(0,Math.min(1,(inset-head)/travel));
    rail.style.setProperty('--guide-progress',fraction.toFixed(4));
    if (viewed.size < stops.length) recordViews(inset,atEnd || total <= 0);
  }
  function scheduleTracking() {
    if (!frame) frame = requestAnimationFrame(track);
  }
  // Scrolling and jumping both update the guide. Dynamic content such as
  // opening an infusion panel can reposition later headings without scrolling.
  let still;
  listen(window, 'scroll',() => {
    main.classList.add('reading-scroll');
    view.clearTimeout(still);
    still = view.setTimeout(() => {
      main.classList.remove('reading-scroll');
      if (!draggingPage) readingFrom = undefined;
      releaseJump();
    },110);
    scheduleTracking();
  },{passive:true});
  // A wheel, touch or keyboard interruption can stop a native smooth
  // jump before its endpoint. Resume tracking the visible article then.
  function releaseJump() {
    if (!requested || landed !== undefined) return;
    requested = null;
    scheduleTracking();
  }
  listen(window,'wheel',event => {
    if (event.deltaY) readInput(event);
  },{passive:true});
  listen(window,'touchmove',readInput,{passive:true});
  listen(window,'keydown',event => {
    if (['PageDown','PageUp','Home','End','ArrowUp','ArrowDown',' '].includes(event.key)) readInput(event);
  });
  listen(window, 'resize',scheduleTracking);
  listen(window, 'hashchange',scheduleTracking);
  listen(window, 'pageshow',scheduleTracking);
  new ResizeObserver(scheduleTracking).observe(main);
  listen(wide, 'change',() => { current = -1; scheduleTracking(); });
  // The first mention of an abbreviation can expand a heading during
  // language setup. Read its final text before showing the contents title.
  view.afterMount(() => viewCleanup(pinOutline(list)));
  view.syncReading = () => {
    cancelAnimationFrame(frame);
    track();
  };
  view.afterMount(() => {
    if (document.documentElement.dataset.linkMove !== 'layout') track();
  });
  view.afterMount(() => viewCleanup(traceTree(list)));
  listen(window,'wiki-language-change',() => { if (view.ready) track(); });
})();
