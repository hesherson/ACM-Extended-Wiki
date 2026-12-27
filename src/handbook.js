/* Offline handbook. Deep links, browser history and print keep the original document order. */
(() => {
  'use strict';
  const main = document.querySelector('main');
  const desktop = matchMedia('(min-width: 820px)');
  const wide = matchMedia('(min-width: 1200px)');
  const menu = document.querySelector('.library');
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
    if (!el || !parent || !parent.clientHeight) return;
    const link = el.getBoundingClientRect(), box = parent.getBoundingClientRect();
    const top = panelTop(parent, box);
    if (link.bottom > box.bottom || link.top < top)
      parent.scrollTop += link.top - top - (box.bottom - top) * .4;
  };
  // Reveal the selected topic, including links reached through search and Back.
  function revealTopic(link) {
    const group = link?.closest('.nav-topic');
    if (group) group.open = true;
  }
  // Track the expanding rows so the last link stays above the language control.
  const side = menu.closest('.side');
  const footer = side.querySelector('#statsToggle') || side.querySelector('.sidebar-tools');
  function fitGroup(group) {
    if (!group.open) return;
    const panel = menu.contains(group) ? (desktop.matches ? menu : side) : list;
    if (!panel?.clientHeight || panel.inert) return;
    const box = panel.getBoundingClientRect(), item = group.getBoundingClientRect();
    const bottom = panel === side ? Math.min(box.bottom, footer.getBoundingClientRect().top) : box.bottom;
    const excess = item.bottom - bottom;
    const offset = item.top - panelTop(panel, box);
    if (offset < -1 || excess > 1) panel.scrollTop += Math.min(offset, excess > 1 ? excess : 0);
  }
  const resizing = new ResizeObserver(entries => {
    for (const entry of entries) fitGroup(entry.target);
  });
  for (const group of document.querySelectorAll('.nav-topic')) {
    resizing.observe(group);
    group.addEventListener('toggle', () => fitGroup(group));
  }

  const topicBar = create('div','topic-bar');
  const showDirectory = create('button','view-topics','View all');
  showDirectory.type = 'button';
  showDirectory.setAttribute('aria-haspopup','dialog');
  showDirectory.setAttribute('aria-label','View all guides');
  topicBar.append(create('strong','','Topics'),showDirectory);
  menu.before(topicBar);
  showDirectory.addEventListener('click', () => {
    const overview = create('dialog','guide-index');
    overview.setAttribute('aria-labelledby','guide-index-title');
    const head = create('header');
    const title = create('h2','','All guides');
    title.id = 'guide-index-title';
    const close = create('button','','Close');
    close.type = 'button';
    close.autofocus = true;
    head.append(title, close);
    const grid = create('nav','guide-grid');
    grid.setAttribute('aria-label', 'Guide directory');
    function column(label, source) {
      const group = create('div','guide-column');
      group.style.setProperty('--order',grid.childElementCount);
      group.append(create('h3','',label));
      for (const link of source.querySelectorAll('a')) {
        const item = link.cloneNode(true);
        item.querySelector('svg')?.remove();
        group.append(item);
      }
      grid.append(group);
    }
    column('Reference',document.querySelector('.shortcuts'));
    for (const group of menu.querySelectorAll('.nav-topic')) column(group.querySelector('summary').textContent,group);
    overview.append(head, grid);
    document.body.append(overview);
    close.addEventListener('click', () => overview.close());
    overview.addEventListener('click', e => { if (e.target === overview || e.target.closest('a')) overview.close(); });
    overview.addEventListener('close', () => overview.remove(), {once:true});
    overview.showModal();
  });
  function openList(open) {
    if (!rail) return;
    list.hidden = !wide.matches && !open;
    picker.setAttribute('aria-expanded', String(!list.hidden));
    rail.classList.toggle('open', !list.hidden);
    if (open) {
      revealTopic(list.querySelector('a.on'));
      position(list.querySelector('a.on'), list.querySelector('.med-index') || list);
    }
  }
  function layout() {
    if (desktop.matches) position(menu.querySelector('[aria-current="page"]'), menu);
    preferences.open = false;
    openList(false);
  }
  layout();
  wide.addEventListener('change', layout);
  desktop.addEventListener('change', layout);
  picker?.addEventListener('click', () => openList(list.hidden));
  document.addEventListener('click', event => {
    const hit = event.target;
    if (!preferences.contains(hit)) preferences.open = false;
    if (!rail?.contains(hit) || hit.closest('#sbList a')) openList(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!wide.matches && list && !list.hidden) picker.focus();
    openList(false);
    if (preferences.open && desktop.matches) preferences.querySelector('summary').focus();
    preferences.open = false;
  });
  preferences.addEventListener('focusout', event => {
    if (desktop.matches && event.relatedTarget && !preferences.contains(event.relatedTarget)) preferences.open = false;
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
    const normalize = value => value.toLowerCase().trim().replace(/[\s-]+/g,'');
    function filter() {
      const q = normalize(search.value);
      const count = items.filter(item => {
        const match = normalize(item.querySelector('.gt').textContent).includes(q);
        item.toggleAttribute('data-omit', !match);
        return match;
      }).length;
      status.textContent = count ? count + (count === 1 ? ' term' : ' terms') : 'No match. Try a shorter term.';
    }
    search.addEventListener('input', filter);
    window.addEventListener('hashchange', () => { search.value = ''; filter(); });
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
    const go = () => show(target());
    window.addEventListener('hashchange', go);
    document.addEventListener('click', e => {
      const link = e.target.closest('a');
      if (link && !e.defaultPrevented && link.href === location.href && link.hash) {
        go();
        for (let p = target(); p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
      }
    });
    go();
  }
  if (main.matches('.page-medications')) {
    const info = JSON.parse(document.querySelector('#medInfo').textContent);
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
    fields.append(input, resultBar);
    list.replaceChildren(list.querySelector('.outline-head'), fields, index);
    rail.classList.add('med-rail');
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
      name.after(create('em', 'drug-class', data.class));
      const names = WikiMatch.normalize([name.textContent, data.aliases].join(' ')).split(' ');
      const descriptions = WikiMatch.normalize([data.class, data.category,
        card.querySelector('.med-fact dd').textContent].join(' ')).split(' ');
      return {link, card, name, data, names, descriptions};
    });
    const sections = [...main.querySelectorAll(':scope > .sec')];
    sections[0].classList.add('med-source-index');
    sections[1].classList.add('med-sheet');
    for (const section of sections.slice(2)) {
      const panel = create('details', 'med-supplement');
      const summary = create('summary');
      const head = section.querySelector('.sec-head');
      section.before(panel);
      summary.append(head);
      panel.append(summary, section);
    }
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
    function exactDrug() {
      const query = WikiMatch.expand(input.value);
      return query && entries.find(e => !e.link.hidden && WikiMatch.normalize(e.name.textContent) === query);
    }
    function filter(update = true) {
      const typed = input.value.trim().toLowerCase();
      const words = WikiMatch.expand(typed).split(' ').filter(Boolean);
      // A named medicine can occur in another drug's description. For example,
      // phentolamine mentions epinephrine but should not appear as an adrenaline vial.
      // "Cardiac" is a use as well as part of one vial's name.
      const purpose = entries.find(({data}) => data.category.toLowerCase() === typed ||
        WikiLanguage.text(data.category).toLowerCase() === typed)?.data.category;
      const medicineQuery = !purpose && words.length && entries.some(entry =>
        words.every(word => WikiMatch.normalize(entry.name.textContent).split(' ').includes(word)));
      let count = 0;
      for (const entry of entries) {
        const {link, names, descriptions} = entry;
        let match = true;
        if (purpose) match = entry.data.category === purpose;
        else if (medicineQuery) match = words.every(word => names.includes(word));
        else if (typed) match = entry.localized?.includes(typed) || (words.length && words.every(word =>
          names.some(part => part.startsWith(word) || WikiMatch.near(word,part)) ||
          descriptions.some(part => part.startsWith(word))));
        link.hidden = !match;
        if (match) count++;
      }
      const tally = count ? count + (count === 1 ? ' medication' : ' medications') : 'No matches';
      status.textContent = WikiLanguage.text(tally);
      clear.hidden = !input.value;
      index.scrollTop = 0;
      if (!update || !wide.matches) return;
      const current = entries.find(entry => entry.link.matches('.on'));
      const first = entries.find(entry => !entry.link.hidden);
      if (!first) {
        main.classList.add('no-results');
        empty.hidden = false;
      } else {
        const selection = exactDrug() || (current && !current.link.hidden ? current : first);
        display(selection.card);
        if (current !== selection) history.replaceState(null,'',selection.link.hash);
      }
      window.scrollTo({top:0,behavior:'instant'});
    }
    function reset(update = true) { input.value = ''; filter(update); }
    // A comparison reuses the actual cards and chart controls. The order in
    // the fragment is the visual order, independent of alphabetical order.
    const byId = new Map(entries.map(entry => [entry.card.id, entry]));
    function drugSelect(slot, prompt) {
      const control = create('select', 'drug-select');
      control.setAttribute('data-compare-' + slot, '');
      control.setAttribute('aria-label', prompt);
      if (slot === 'with') control.add(new Option('Compare with…', ''));
      for (const {card, name} of entries) control.add(new Option(name.textContent, card.id));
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
    actions.append(swap, close);
    sections[1].querySelector('.med-card-grid').prepend(actions);
    let primary = cards[0].id, secondary = '';
    function choose(a, b) {
      if (byId.has(a) && byId.has(b) && a !== b) location.hash = a + '+' + b;
    }
    add.addEventListener('change', () => choose(primary, add.value));
    left.addEventListener('change', () => choose(left.value, secondary));
    right.addEventListener('change', () => choose(primary, right.value));
    close.addEventListener('click', () => { location.hash = primary; });
    swap.addEventListener('click', () => choose(secondary, primary));

    function mount(control, entry, exclude, value) {
      for (const option of control.options) option.disabled = option.value === exclude || !option.value;
      control.value = value;
      const header = entry.card.querySelector('header');
      if (control === add) header.append(compareWith);
      else header.querySelector('.med-identity').append(control);
    }
    function display(el) {
      const fragment = location.hash.slice(1).split('+');
      const pair = !el && fragment.length === 2 && fragment[0] !== fragment[1] &&
        fragment.every(key => byId.has(key));
      const selected = byId.get(el?.closest('.drug')?.id || fragment[0]) || entries[0];
      const other = pair ? byId.get(fragment[1]) : null;
      const wasPair = !!secondary;
      const focus = document.activeElement;
      primary = selected.card.id;
      secondary = other?.card.id || '';
      if (selected.link.hidden && !pair) reset(false);
      empty.hidden = true;
      main.classList.remove('no-results');
      main.classList.toggle('comparing', !!pair);
      actions.hidden = !pair;
      for (const entry of entries) {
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
      const supplement = el?.closest('.med-supplement');
      if (supplement) supplement.open = true;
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
    window.addEventListener('wiki-language-change', () => {
      for (const entry of entries) {
        const {data,card} = entry;
        entry.localized = [WikiLanguage.text(data.class), WikiLanguage.text(data.category),
          card.querySelector('.med-fact dd').textContent].join(' ').toLowerCase();
      }
      filter(false);
      position(byId.get(primary).link, index);
    });
    wide.addEventListener('change', () => { if (main.matches('.no-results')) reset(false); display(target()); });
    clear.addEventListener('click', () => { reset(); input.focus(); });
    input.addEventListener('keydown', event => {
      const first = links.find(link => !link.hidden);
      if (event.key === 'Enter' && first) { (exactDrug()?.link || first).click(); input.blur(); }
      if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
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

  // The guide is one document. Track real heading positions, including the
  // nested settings and fluid references, without rewriting browser history.
  const stops = [...list.querySelectorAll('[data-a]')].map(link => ({
    link, heading:document.getElementById(link.dataset.a)
  })).filter(item => item.heading);
  for (const item of stops) item.section = item.heading.closest('section');
  if (!stops.length) return;
  const count = list.querySelector('.guide-count');
  rail.classList.add('guide-rail');

  // A fragment jump should never mark the intervening sections as viewed.
  // Keep the visit local to this guide and to this version of the wiki.
  const progressKey = ['acm.viewed',document.querySelector('.side .ver')?.textContent,location.pathname].join(':');
  const viewed = new Set();
  function markViewed(item) {
    viewed.add(item.heading.id);
    item.link.classList.add('viewed');
    item.link.setAttribute('aria-description','Viewed');
  }
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey) || '[]');
    for (const item of stops) if (saved.includes(item.heading.id)) markViewed(item);
  } catch { /* This browser may disable storage for local files. */ }

  let visitTimer;
  function recordViews(inset, atEnd) {
    clearTimeout(visitTimer);
    const paused = document.hidden || main.inert || (!wide.matches && !list.hidden) || document.querySelector('dialog[open]');
    const now = performance.now();
    let delay = Infinity, changed = false;
    for (const [i,item] of stops.entries()) {
      if (viewed.has(item.heading.id)) continue;
      if (paused) { item.since = null; continue; }
      const top = item.heading.getBoundingClientRect().top;
      const end = item.section.getBoundingClientRect().bottom;
      const bottom = Math.min(end, stops[i+1]?.heading.getBoundingClientRect().top ?? end);
      // Count time on the section, not time with just its heading at the
      // bottom of the screen. A long section must also reach its last lines.
      const shown = Math.min(bottom,innerHeight) - Math.max(top,inset);
      if (shown < Math.min(100,(bottom - top) * .55,(innerHeight - inset) * .5)) {
        item.since = null;
        continue;
      }
      if (item.since == null && top < inset - 48 && i !== current) continue;
      item.since ??= now;
      // On large displays several upcoming sections can be fully visible.
      // Wait for them to approach the reading position unless the page ends.
      if (!atEnd && i !== current && top > inset + (innerHeight - inset) * .30) continue;
      if (bottom > innerHeight + 36) continue;
      const remaining = 900 - (now - item.since);
      if (remaining > 0) delay = Math.min(delay,remaining);
      else { markViewed(item); changed = true; }
    }
    if (Number.isFinite(delay)) visitTimer = setTimeout(scheduleTracking,Math.ceil(delay));
    if (changed) {
      try { localStorage.setItem(progressKey,JSON.stringify([...viewed])); } catch { /* Session only. */ }
    }
  }
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) {
      clearTimeout(visitTimer);
      for (const item of stops) item.since = null;
    } else scheduleTracking();
  });
  const watchReadingArea = new MutationObserver(scheduleTracking);
  watchReadingArea.observe(list,{attributes:true,attributeFilter:['hidden']});
  watchReadingArea.observe(main,{attributes:true,attributeFilter:['inert']});
  document.addEventListener('close',scheduleTracking,true);
  let current = -1;
  let frame = 0;
  function mark(index) {
    const {heading,link} = stops[index];
    current = index;
    label.textContent = heading.textContent;
    count.textContent = (index + 1) + ' of ' + stops.length;
    for (const item of stops) active(item.link, item.link === link);
    if (wide.matches) {
      revealTopic(link);
      position(link, list);
    }
  }
  function track() {
    frame = 0;
    const inset = wide.matches ? 0 : rail.getBoundingClientRect().bottom;
    // Use a short lead so adjacent parent and child headings are separate stops.
    const line = inset + 42;
    const total = document.documentElement.scrollHeight - innerHeight;
    const atEnd = total > 0 && scrollY >= total - 2;
    let index = 0;
    // Several brief sections can share the final viewport. Keep the requested
    // heading selected when it is visible but cannot scroll any higher.
    if (atEnd) {
      const linked = target();
      const requested = linked && linked.getBoundingClientRect().top >= inset - 1
        ? stops.findIndex(item => item.heading === linked) : -1;
      index = requested >= 0 ? requested : stops.length - 1;
    } else {
      for (let i = 1; i < stops.length; i++) {
        if (stops[i].heading.getBoundingClientRect().top > line) break;
        index = i;
      }
    }
    if (current !== index || label.textContent !== stops[index].heading.textContent) mark(index);
    const portion = total > 0 ? Math.max(0, Math.min(1,scrollY / total)) : 1;
    rail.style.setProperty('--guide-progress',portion.toFixed(4));
    if (viewed.size < stops.length) recordViews(inset,atEnd || total <= 0);
  }
  function scheduleTracking() {
    if (!frame) frame = requestAnimationFrame(track);
  }
  // Scrolling and jumping both update the guide. Dynamic content such as
  // opening an infusion panel can reposition later headings without scrolling.
  window.addEventListener('scroll',scheduleTracking,{passive:true});
  window.addEventListener('resize',scheduleTracking);
  window.addEventListener('hashchange',scheduleTracking);
  window.addEventListener('pageshow',scheduleTracking);
  new ResizeObserver(scheduleTracking).observe(main);
  wide.addEventListener('change',() => { current = -1; scheduleTracking(); });
  track();
})();
