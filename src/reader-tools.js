// A saved library belongs to one Discord account or this device. Keep the
// reading position in this tab independent of either library.
function readerTools({side,library,pages,fileOf}) {
  const root = new URL('.',location.href).pathname;
  const key = 'acm.saved.1:'+root;
  const positionKey = 'acm.topics.1:'+root+side.querySelector('.ver').textContent;
  const tr = label => WikiLanguage.text(label);
  const read = (store,k) => { try { return JSON.parse(window[store].getItem(k)); } catch {} };
  const write = (store,k,data) => { try { window[store].setItem(k,JSON.stringify(data)); } catch {} };
  const parse = list => Array.isArray(list) ? list.filter(row => row && typeof row.label === 'string' &&
    typeof row.href === 'string' && pages.has(row.href.split('#')[0]) && /^[\w-]+\.html(?:#[\w-]+)?$/.test(row.href)) : [];
  let saved = parse(read('localStorage',key));
  const positions = new Map(Object.entries(read('sessionStorage',positionKey) || {}));
  const icon = (path, size=18) => '<svg width="'+size+'" height="'+size+'" aria-hidden="true" viewBox="0 0 24 24" ' +
    'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const bookmark = icon('M5 3h14v18l-7-4-7 4z');
  const scissors = '<svg class="snippet-scissors" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" '+
    'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none">'+
    '<circle cx="6" cy="6" r="3.25"/><circle cx="6" cy="18" r="3.25"/>'+
    '<path d="M8.3 8.3 20 20M8.3 15.7 20 4"/></svg>';
  const remove = icon('M6 6l12 12M18 6L6 18',16);
  // Keep one canonical address for the left tree, Contents and the article.
  // Links in the mounted guide become fragments, even in the offline copy.
  const sections = new Map(), parents = new Map(), titles = new Map();
  for (const a of side.querySelectorAll('.shortcuts a,.guide-row a')) {
    const file = a.getAttribute('href');
    const label = a.textContent.trim();
    const topic = a.closest('.nav-topic')?.querySelector('summary')?.textContent.trim() ||
      (file === 'infusions.html' ? 'Medications' : label);
    sections.set(file,topic);
    titles.set(file,label);
    const branch = a.closest('.guide-branch') || library.querySelector('[data-shortcut="'+file+'"]');
    for (const item of branch?.querySelectorAll('.guide-jumps a,.skill-links a') || []) {
      if (!item.hash) continue;
      titles.set(file+item.hash,item.textContent.trim());
      const parent = item.closest('.skill-links')?.previousElementSibling;
      if (parent) parents.set(file+item.hash,parent.textContent.trim());
    }
  }
  const idOf = item => item.snippet ? 'snippet:'+item.snippet.id : item.topic ? 'topic:'+item.href : item.href;
  const serial = id => saved.findIndex(item => idOf(item) === id);
  const savedButtons = () => document.querySelectorAll('#mainContent [data-bookmark]');
  const titleFor = item => item.snippet ? item.label : tr((item.topic ? sections : titles).get(item.href) || item.label);
  const category = item => sections.get(item.href.split('#')[0]) || item.label;
  const shelf = document.createElement('section');
  shelf.id = 'bookmark-library';
  shelf.hidden = true;
  shelf.className = 'saved-topics';
  shelf.translate = false;
  shelf.setAttribute('aria-labelledby','bookmark-title');
  shelf.innerHTML = '<h2 id="bookmark-title"></h2><div class="bookmark-preview" aria-hidden="true" inert></div>'+
    '<div class="bookmark-sync" hidden></div><select class="saved-filter"></select><div class="saved-rows"></div><button class="saved-empty" type="button">'+icon('M4 12h16M12 4v16')+'<span></span></button>';
  const rows = shelf.querySelector('.saved-rows'), filter = shelf.querySelector('select');
  const preview = shelf.querySelector('.bookmark-preview');
  const empty = shelf.querySelector('.saved-empty');
  const switcher = document.createElement('div');
  switcher.className = 'library-switch';
  switcher.translate = false;
  switcher.setAttribute('role','group');
  library.id ||= 'topic-library';
  switcher.innerHTML = '<button type="button" class="open-topics" aria-pressed="true"></button>'+
    '<button type="button" class="open-bookmarks" aria-pressed="false"><span></span><small></small></button>';
  const [topics,trigger] = switcher.children;
  topics.setAttribute('aria-controls',library.id);
  empty.setAttribute('aria-controls',library.id);
  trigger.setAttribute('aria-controls',shelf.id);
  function labelSwitch() {
    const name = tr('Bookmarks');
    trigger.title = name;
    trigger.setAttribute('aria-label',name+(saved.length ? ' ('+saved.length+')' : ''));
    trigger.querySelector('span').textContent = name;
    trigger.querySelector('small').textContent = saved.length || '';
    topics.textContent = tr('Topics');
    switcher.setAttribute('aria-label',topics.textContent+' / '+name);
    shelf.querySelector('h2').textContent = tr('My Bookmarks');
    const directory = side.querySelector('.view-topics');
    if (directory) directory.title = tr('View all guides');
    // Illustrate the actual library without exposing any personal selections.
    preview.replaceChildren();
    for (const href of ['airway.html#airway-collapse','bleeding.html#direct-pressure-over-a-fracture',
      'chest.html#chest-seal','menu.html#acme-functions','breathing.html#breathing-assessment',
      'airway.html#surgical-airway','chest.html#needle-decompression','airway.html#endotracheal-tube-checks']) {
      const sample = document.createElement('div');
      sample.innerHTML = bookmark+'<span></span><small></small>';
      sample.querySelector('span').textContent = tr(titles.get(href) || titles.get(href.split('#')[0]));
      sample.querySelector('small').textContent = tr(category({href}));
      preview.append(sample);
    }
  }
  let libraryTop = 0, sideTop = 0, savedTop = 0;
  function fitShelf() {
    if (shelf.hidden || !shelf.offsetHeight || side.scrollHeight <= side.clientHeight) return;
    const start = switcher.getBoundingClientRect().top - side.getBoundingClientRect().top;
    const end = shelf.getBoundingClientRect().bottom;
    const footer = side.querySelector('#statsToggle:not([hidden])') || side.querySelector('.sidebar-tools');
    const limit = Math.min(side.getBoundingClientRect().bottom,footer.getBoundingClientRect().top);
    const shift = Math.min(start-6,end-limit+8);
    if (start < 0 || shift > 0) side.scrollBy({
      top:start < 0 ? start-6 : shift,
      behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'
    });
  }
  window.addEventListener('resize',()=>{if (!shelf.hidden) requestAnimationFrame(fitShelf);});
  function showSaved(on,previewOnly=false,focus=true) {
    if (on === !shelf.hidden) return;
    if (on) {
      libraryTop = library.scrollTop;
      sideTop = side.scrollTop;
    }
    // Restore old branches at their full height before measuring the next
    // result. Otherwise every open list replays its entrance from zero.
    const restore = !on && !library.hasAttribute('data-restoring');
    if (!on) savedTop = rows.scrollTop;
    if (restore) library.setAttribute('data-restoring','');
    trigger.setAttribute('aria-pressed',String(on));
    shelf.hidden = !on;
    shelf.toggleAttribute('open',on);
    topics.setAttribute('aria-pressed',String(!on));
    if (on) {
      rows.scrollTop = savedTop;
      if (!previewOnly) {
        sync?.opened();
        fitShelf();
      }
    } else {
      if (!previewOnly) sync?.dismissed?.();
      library.scrollTop = libraryTop;
      side.scrollTop = sideTop;
      if (restore) library.removeAttribute('data-restoring');
    }
    if (focus && !previewOnly) (on ? trigger : topics).focus({preventScroll:true});
  }
  topics.addEventListener('click',()=>showSaved(false));
  empty.addEventListener('click',()=>showSaved(false));
  trigger.addEventListener('click',()=>showSaved(true));
  switcher.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const rtl = getComputedStyle(switcher).direction === 'rtl';
    showSaved(event.key === 'End' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight'));
  });
  window.addEventListener('keydown',event=>{
    if (event.key !== 'Escape' || shelf.hidden || !shelf.getClientRects().length ||
        document.querySelector('dialog[open]') || !side.contains(event.target)) return;
    event.stopImmediatePropagation();
    showSaved(false);
  },true);
  const snippets = wikiSnippets({
    find:()=>saved.filter(item=>item.snippet),
    save:item=>toggle(item),
    remove:item=>toggle(item)
  });
  let sync;
  function persist() {
    if (!sync?.changed()) write('localStorage',key,saved);
  }
  // Home and the sidebar share the same saved destinations. Wait for
  // the target article and fragment, including repeated clicks on a URL.
  let pendingSave, currentView;
  function revealSaved() {
    const item = pendingSave, view = currentView;
    if (!item || item.href !== fileNow + location.hash) return;
    view.atLanding(()=>{
      if (item !== pendingSave || item.href !== fileNow + location.hash) return;
      pendingSave = null;
      const target = location.hash ? document.getElementById(location.hash.slice(1))
        : document.querySelector('#mainContent h1');
      const parts = item.snippet && snippets.resolve(item);
      view.focusSaved(target,parts);
    });
  }
  document.addEventListener('click',event=>{
    const link = event.target.closest('a[href]');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    pendingSave = null;
    if (!link.closest('.saved-row,#home-saved-list')) return;
    const id = link.closest('[data-snippet]')?.dataset.snippet;
    pendingSave = saved.find(item=>id ? item.snippet?.id === id :
      !item.snippet && item.href === link.getAttribute('href'));
    // The reader dispatches a landing event even for the current saved URL.
  },true);
  window.addEventListener('hashchange',revealSaved);
  function filterRows() {
    for (const row of rows.children) row.hidden = !!filter.value && row.dataset.group !== filter.value;
  }
  filter.addEventListener('change',filterRows);
  function paint(button) {
    const active = serial(button.dataset.bookmark) >= 0;
    button.setAttribute('aria-pressed',String(active));
    button.title = tr(active ? 'Remove from Saved' : 'Save for later');
    button.setAttribute('aria-label',button.title);
  }

  let fileNow = fileOf(new URL(location.href));
  function entry(el) {
    if (el.matches('summary')) {
      const a = el.parentElement.querySelector('.guide-row a');
      if (!a) return;
      const href = a.getAttribute('href');
      return {href,topic:true,label:sections.get(href)};
    }
    const parent = el.closest('.guide-branch')?.querySelector('.guide-row a');
    const file = parent?.getAttribute('href') || el.closest('[data-shortcut]')?.dataset.shortcut || fileNow;
    const href = el.getAttribute('href').replace(/^#/,file+'#');
    return {href,label:titles.get(href) || el.textContent.trim()};
  }
  const treeLinks = '.library .nav-topic>summary,.library a[href],.guide-rail #sbList a[href],.med-index a[href],.shortcuts a[href]';
  function markTree() {
    const marks = new Map();
    const exact = new Set(saved.map(idOf));
    const highlighted = new Set(saved.filter(item=>item.snippet).map(item=>item.href));
    const mark = (el,state) => {
      if (el && !marks.has(el)) marks.set(el,state);
    };
    if (saved.length) {
      for (const el of document.querySelectorAll(treeLinks)) {
        if (el.closest('.library') && !library.contains(el)) continue;
        const item = entry(el);
        if (item && exact.has(idOf(item))) marks.set(el,'exact');
        else if (item && !item.topic && highlighted.has(item.href)) mark(el,'inside');
      }
      for (const el of [...marks.keys()]) {
        mark(el.closest('.skill-links')?.previousElementSibling,'inside');
        mark(el.closest('.rail-parts')?.previousElementSibling,'inside');
        mark(el.closest('.jump-children')?.previousElementSibling,'inside');
        mark(el.closest('.guide-branch')?.querySelector('.guide-row a'),'inside');
        mark(el.closest('.nav-topic')?.querySelector('summary'),'inside');
      }
      for (const {href} of saved) {
        const file = href.split('#')[0];
        mark(side.querySelector('.shortcuts a[href="'+file+'"]'),'inside');
      }
    }
    for (const old of document.querySelectorAll('[data-pin]')) {
      if (marks.has(old)) continue;
      old.removeAttribute('data-pin');
      old.querySelector(':scope>.tree-pin')?.remove();
    }
    for (const [el,state] of marks) {
      let flag = el.querySelector(':scope>.tree-pin');
      if (!flag) {
        flag = document.createElement('i');
        flag.className = 'tree-pin';
        flag.translate = false;
        flag.setAttribute('role','img');
        flag.innerHTML = bookmark;
        el.append(flag);
      }
      el.dataset.pin = state;
      flag.title = tr(state === 'exact' ? 'Bookmarked' : 'Contains bookmarks');
      flag.setAttribute('aria-label',flag.title);
    }
  }
  function render() {
    labelSwitch();
    empty.hidden = !!saved.length;
    empty.querySelector('span').textContent = tr('Go make your first bookmark!');
    const previous = filter.value;
    const groups = [...new Set(saved.map(category))].sort((a,b)=>tr(a).localeCompare(tr(b)));
    filter.replaceChildren(new Option(tr('All topics'),''));
    for (const group of groups) filter.add(new Option(tr(group),group));
    filter.hidden = groups.length < 2;
    filter.setAttribute('aria-label',tr('Topics'));
    if (groups.length>1 && groups.includes(previous)) filter.value = previous;
    rows.replaceChildren();
    for (const item of saved) {
      const row = document.createElement('div');
      row.className = 'saved-row';
      row.dataset.group = category(item);
      if (item.snippet) row.dataset.snippet = item.snippet.id;
      row.innerHTML = '<button type="button" class="saved-grip">'+icon('M9 5h1m4 0h1M9 10h1m4 0h1M9 15h1m4 0h1M9 20h1m4 0h1')+
        '</button><a></a><button type="button" class="saved-remove">'+remove+'</button>';
      const [grip,link,del] = row.children;
      link.href = item.href;
      const label = titleFor(item);
      const file = item.href.split('#')[0];
      const parent = parents.get(item.href);
      const context = [...new Set([tr(category(item)),tr(titles.get(file) || ''),parent && tr(parent)])].filter(s=>s && s!==label);
      link.textContent = label;
      if (item.snippet) {
        const heading = titles.get(item.href);
        if (heading && !context.includes(tr(heading))) context.push(tr(heading));
        link.title = label;
        link.setAttribute('aria-label',tr('Snippet')+' · '+label);
        grip.innerHTML = scissors;
        const excerpt = document.createElement('span');
        excerpt.textContent = label;
        link.replaceChildren(excerpt);
      }
      if (context.length && !item.topic) {
        const sub = document.createElement('small');
        sub.textContent = context.join(' > ');
        link.append(sub);
      }
      grip.disabled = saved.length === 1;
      grip.title = tr('Drag or use Up and Down to reorder');
      grip.setAttribute('aria-label',label+' · '+grip.title);
      grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown');
      del.title = tr('Remove from Saved');
      del.setAttribute('aria-label',del.title+' · '+label);
      rows.append(row);
    }
    filterRows();
    savedButtons().forEach(paint);
    markTree();
    snippets.refresh();
    window.dispatchEvent(new Event('wiki-saved-change'));
  }
  function toggle(item) {
    const i = serial(idOf(item));
    if (sync && !sync.canEdit(i < 0 ? item : undefined)) return;
    if (i < 0) saved.push(item);
    else saved.splice(i,1);
    persist();
    render();
  }
  rows.addEventListener('click',event => {
    const del = event.target.closest('.saved-remove');
    if (!del) return;
    const row = del.parentElement, i = [...rows.children].indexOf(row);
    toggle(saved[i]);
    const visible = [...rows.children].filter(el=>!el.hidden);
    (visible[Math.min(i,visible.length-1)]?.lastElementChild || trigger).focus({preventScroll:true});
  });
  function reorder(row,other) {
    if (!other || row === other || (sync && !sync.canEdit())) return;
    const current = [...rows.children];
    const from = current.indexOf(row), to = current.indexOf(other);
    saved.splice(to,0,...saved.splice(from,1));
    rows.insertBefore(row,from < to ? other.nextSibling : other);
    window.dispatchEvent(new Event('wiki-saved-change'));
    persist();
  }
  rows.addEventListener('keydown',event=>{
    if (!event.target.matches('.saved-grip') || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const row = event.target.parentElement;
    const visible = [...rows.children].filter(el=>!el.hidden);
    reorder(row,visible[visible.indexOf(row)+(event.key === 'ArrowUp' ? -1 : 1)]);
    event.target.focus();
  });
  // Keep capture on the parent while the row changes its place in the tree.
  let drag;
  rows.addEventListener('pointerdown',event=>{
    const grip = event.target.closest('.saved-grip');
    if (!grip || grip.disabled || event.button !== 0 || drag) return;
    drag = {row:grip.parentElement,id:event.pointerId};
    rows.setPointerCapture(drag.id);
    drag.row.classList.add('moving');
  });
  rows.addEventListener('pointermove',event=>{
    if (event.pointerId !== drag?.id) return;
    const y = event.clientY;
    const scroller = rows;
    const panel = scroller.getBoundingClientRect();
    if (y < panel.top+28 || y > panel.bottom-28) scroller.scrollTop += y < panel.top+28 ? -12 : 12;
    const hit = document.elementFromPoint(event.clientX,y)?.closest('.saved-row');
    if (hit && rows.contains(hit)) reorder(drag.row,hit);
  });
  rows.addEventListener('lostpointercapture',()=>{
    drag?.row.classList.remove('moving');
    drag = null;
  });
  window.addEventListener('storage',event=>{
    if (event.key === key && !sync?.account()) { saved = parse(read('localStorage',key)); render(); }
  });
  window.addEventListener('wiki-language-change',render);
  sync = wikiBookmarkSync({
    container:shelf.querySelector('.bookmark-sync'), pages, t:tr,
    get:()=>saved, getDevice:()=>parse(read('localStorage',key)),
    replace:items=>{saved=parse(items);render();},
    open:()=>{
      if (side.inert) document.getElementById('navBtn').click();
      showSaved(true);
    }
  });
  render();

  // Keep the first click immediate on the open tree. The next two clicks in the same
  // native sequence belong to the bookmark gesture, not the accordion.
  function target(event) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.button || !event.target.closest) return;
    const el = event.target.closest(treeLinks);
    if (!el || (el.closest('.library') && !library.contains(el))) return;
    return entry(el);
  }
  let sequence, held, swallow, pendingClick;
  function sendClick() {
    const next = pendingClick;
    pendingClick = null;
    if (!next) return;
    clearTimeout(next.timer);
    if (next.link.isConnected) next.link.click();
  }
  document.addEventListener('click',event=>{
    const item = target(event);
    if (!item) return;
    const id = idOf(item);
    if (swallow?.id === id && performance.now() < swallow.until) {
      swallow = null;
    } else if (event.target.closest('.med-ripple-row')) {
      // Repeated taps on these two names are reserved for the visual effect.
      return;
    } else if (event.detail < 2 || sequence !== id) {
      sequence = id;
      // A narrow desktop drawer disappears on navigation. Only there,
      // keep mouse clicks together before letting the first one close it.
      const link = event.target.closest('a');
      if (!event.detail || event.pointerType !== 'mouse' || !link ||
          !document.body.classList.contains('nav-open') ||
          link.matches('button[aria-expanded=true] + a.on')) return;
      sendClick();
      sequence = id;
      pendingClick = {link,timer:setTimeout(sendClick,250)};
    } else if (pendingClick && event.detail === 2) {
      clearTimeout(pendingClick.timer);
      pendingClick.timer = setTimeout(sendClick,250);
    } else if (event.detail % 3 === 0) {
      clearTimeout(pendingClick?.timer);
      pendingClick = null;
      toggle(item);
      sequence = null;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  document.addEventListener('keydown',event=>{
    if (!event.shiftKey || event.code !== 'KeyB' || event.repeat) return;
    const item = target(event);
    if (item) { event.preventDefault(); toggle(item); }
  });
  function cancelHold() { if (held) clearTimeout(held.timer); held = null; }
  document.addEventListener('pointerdown',event=>{
    cancelHold();
    swallow = null;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const item = target(event);
    if (!item) return;
    held = {x:event.clientX, y:event.clientY, timer:setTimeout(()=>{
      toggle(item);
      swallow = {id:idOf(item),until:performance.now()+1200};
      held = null;
    },540)};
  },{passive:true});
  document.addEventListener('pointermove',event=>{
    if (held && Math.hypot(event.clientX-held.x,event.clientY-held.y)>8) cancelHold();
  },{passive:true});
  for (const type of ['pointercancel','pointerup','visibilitychange']) document.addEventListener(type,cancelHold);
  document.addEventListener('contextmenu',event=>{
    if ((held || swallow) && event.target.closest(treeLinks)) event.preventDefault();
  });

  function addButton(host,heading,href) {
    const button = document.createElement('button');
    button.className = 'reader-save';
    button.type = 'button';
    button.translate = false;
    button.dataset.bookmark = href;
    button.innerHTML = bookmark;
    const label = heading.textContent.trim();
    button.addEventListener('click',()=>toggle({href,label}));
    paint(button);
    if (host.classList.contains('item-links')) host.append(button);
    else host.prepend(button);
    return button;
  }
  function mount(view) {
    currentView = view;
    fileNow = view.slug+'.html';
    const main = document.getElementById('mainContent');
    const base = fileNow+'#';
    const all = side.querySelector('.view-topics');
    if (all && !trigger.isConnected) {
      all.parentElement.querySelector('strong').replaceWith(switcher);
      all.innerHTML = icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',16);
      all.title = tr('View all guides');
      library.before(shelf);
    }
    // Keep the guide title a single text node for the scroll animation.
    const title = main.querySelector(':scope > h1');
    if (title && main.classList.contains('lesson-active')) {
      const control = addButton(main,title,fileNow);
      control.classList.add('guide-save');
      title.before(control);
    }
    for (const h of main.querySelectorAll('.lesson-step > .sec-head :is(h2,h3)[id]')) {
      addButton(h.closest('.sec-head'),h,base+h.id);
    }
    for (const h of main.querySelectorAll('.lesson-step :is(h3,h4)[id]')) {
      if (!h.closest('.sec-head,.item-line,summary,button') && parents.has(base+h.id))
        addButton(h,h,base+h.id).classList.add('part-save');
    }
    for (const med of main.querySelectorAll('.drug[id] .med-identity')) {
      addButton(med.querySelector('.dn'),med.querySelector('.dn'),base+med.closest('.drug').id);
    }
    for (const item of main.querySelectorAll('.item-slot[id]')) {
      addButton(item.querySelector('.item-links'),item.querySelector('.item-copy strong'),base+item.id);
    }
    WikiCode.mount(view,main);
    snippets.mount(view);
    view.afterMount(markTree);
    view.afterMount(revealSaved);
    syncReturn();
  }
  let previous;
  function memoryKey(id,file) {
    return file+'#'+id;
  }
  function remember() {
    const main = document.querySelector('main.lesson-active:not([hidden])');
    const section = main?.querySelector('.lesson-step:not([hidden])');
    if (!section || main.inert || main.querySelectorAll('.lesson-step:not([hidden])').length !== 1) return;
    const h = section.querySelector('.sec-head :is(h2,h3)[id]');
    if (!h) return;
    const file = [...main.classList].find(c=>c.startsWith('page-')).slice(5)+'.html';
    const entry = {
      top:h.getBoundingClientRect().top, width:innerWidth, language:WikiLanguage.current,
      open:[...section.querySelectorAll('details:not(.profile-rules)')].map(el=>el.open)
    };
    positions.set(memoryKey(h.id,file),entry);
    write('sessionStorage',positionKey,Object.fromEntries(positions));
  }
  function recalled(href,slug) {
    const [file,id] = href.split('#');
    const item = positions.get(memoryKey(id,file || slug+'.html'));
    if (item?.width === innerWidth && item.language === WikiLanguage.current && Number.isFinite(item.top)) return item;
  }
  function restore(section,h,entry) {
    if (!entry || !section) return false;
    section.querySelectorAll('details:not(.profile-rules)').forEach((el,i) => {
      if (typeof entry.open?.[i] === 'boolean') el.open = entry.open[i];
    });
    scrollTo({top:scrollY+h.getBoundingClientRect().top-entry.top,behavior:'instant'});
    return true;
  }

  // A cross reference should have an obvious way back, even if it opens
  // a tool or medication card without a guide outline. Use real history.
  let pending, timer;
  const back = document.createElement('button');
  back.type = 'button';
  back.hidden = true;
  back.translate = false;
  back.className = 'reader-return';
  back.innerHTML = icon('M10 5l-7 7 7 7M3 12h11q7 0 7 7')+'<span></span>';
  document.body.append(back);
  back.addEventListener('click',()=>{back.hidden = true;history.back();});
  function syncReturn() {
    clearTimeout(timer);
    back.hidden = true;
    if (!pending || pending.hash !== location.hash || pending.file !== fileOf(new URL(location.href))) return;
    back.lastElementChild.textContent = pending.label;
    back.title = tr('Return')+' · '+pending.label;
    back.setAttribute('aria-label',back.title);
    pending = null;
    back.hidden = false;
    timer = setTimeout(()=>{ if (!back.matches(':focus,:hover')) back.hidden = true; },10000);
  }
  document.addEventListener('click',event=>{
    if (event.button || event.altKey || event.metaKey || event.shiftKey || event.ctrlKey) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    back.hidden = true;
    pending = null;
    if (!(link.closest('.lesson-tail') || link.id === 'previous-guide')) remember();
    const source = link.closest('main.lesson-active .lesson-step');
    if (!source || link.closest('.lesson-tail,.lesson-nav') || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    const file = fileOf(url);
    if (!pages.has(file) || link.href === location.href || source.contains(document.getElementById(link.hash.slice(1)))) return;
    pending = {file,hash:url.hash,label:source.querySelector('.sec-head :is(h2,h3)').textContent.trim()};
    history.replaceState({...history.state,guideY:scrollY},'');
  },true);
  window.addEventListener('hashchange',syncReturn);
  window.addEventListener('pagehide',remember);
  return {mount, remember, restore, recalled, syncReturn,
    showTopics:()=>showSaved(false,false,shelf.contains(document.activeElement)),
    openingSaved:()=>pendingSave?.href === fileNow+location.hash,
    scissors,
    // A tour visits the tree without cancelling a pending Discord save.
    previewTopics() {
      if (shelf.hidden) return;
      const top = side.scrollTop;
      showSaved(false,true);
      return () => {
        showSaved(true,true);
        side.scrollTop = top;
      };
    },
    savedTopics: () => saved.map(item=>({...item,label:titleFor(item)})),
    setPrevious(entry) { previous = entry; },
    takePrevious() { const entry = previous; previous = null; return entry; }
  };
}
