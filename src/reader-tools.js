// Saved topics belong to this installation. A reading position belongs to
// this tab, so browsing a second casualty guide won't move the first one.
function readerTools({side,library,pages,fileOf}) {
  const root = new URL('.',location.href).pathname;
  const key = 'acm.saved.1:'+root;
  const positionKey = 'acm.topics.1:'+root+side.querySelector('.ver').textContent;
  const tr = label => WikiLanguage.text(label);
  const read = (store,k) => { try { return JSON.parse(window[store].getItem(k)); } catch {} };
  const write = (store,k,data) => { try { window[store].setItem(k,JSON.stringify(data)); } catch {} };
  const parse = list => Array.isArray(list) ? list.filter(row => row && typeof row.label === 'string' &&
    typeof row.href === 'string' && pages.has(row.href.split('#')[0]) && /^[\w-]+\.html#[\w-]+$/.test(row.href)) : [];
  let saved = parse(read('localStorage',key));
  const positions = new Map(Object.entries(read('sessionStorage',positionKey) || {}));
  const icon = (path, size=18) => '<svg width="'+size+'" height="'+size+'" aria-hidden="true" viewBox="0 0 24 24" ' +
    'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const bookmark = icon('M5 3h14v18l-7-4-7 4z');
  const remove = icon('M6 6l12 12M18 6L6 18',16);
  const shelf = document.createElement('details');
  shelf.className = 'saved-topics wiki-disclosure';
  shelf.translate = false;
  shelf.innerHTML = '<summary><span></span><small></small></summary><div class="saved-rows"></div>';
  library.prepend(shelf);
  shelf.open = !!read('localStorage',key+'.open');
  const saveShelf = () => write('localStorage',key+'.open',shelf.open);
  shelf.addEventListener('toggle',saveShelf);
  window.addEventListener('pagehide',saveShelf);
  const rows = shelf.lastElementChild;
  const serial = href => saved.findIndex(item=>item.href === href);
  const savedButtons = () => document.querySelectorAll('#mainContent [data-bookmark]');
  function paint(button) {
    const active = serial(button.dataset.bookmark) >= 0;
    button.setAttribute('aria-pressed',String(active));
    button.title = tr(active ? 'Remove from Saved' : 'Save for later');
    button.setAttribute('aria-label',button.title);
  }
  function render() {
    shelf.hidden = saved.length === 0;
    shelf.querySelector('summary span').textContent = tr('Saved');
    shelf.querySelector('small').textContent = saved.length;
    rows.replaceChildren();
    for (const {href,label} of saved) {
      const row = document.createElement('div');
      row.className = 'saved-row';
      row.innerHTML = '<button type="button" class="saved-grip">'+icon('M9 5h1m4 0h1M9 10h1m4 0h1M9 15h1m4 0h1M9 20h1m4 0h1')+
        '</button><a></a><button type="button" class="saved-remove">'+remove+'</button>';
      const [grip,link,del] = row.children;
      link.href = href;
      link.textContent = tr(label);
      grip.disabled = saved.length === 1;
      grip.title = tr('Drag or use Up and Down to reorder');
      grip.setAttribute('aria-label',link.textContent+' · '+grip.title);
      grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown');
      del.title = tr('Remove from Saved');
      del.setAttribute('aria-label',del.title+' · '+link.textContent);
      rows.append(row);
    }
    savedButtons().forEach(paint);
    window.dispatchEvent(new Event('wiki-saved-change'));
  }
  function toggle(href,label) {
    const i = serial(href);
    if (i < 0) saved.push({href,label});
    else saved.splice(i,1);
    write('localStorage',key,saved);
    render();
  }
  rows.addEventListener('click',event => {
    const del = event.target.closest('.saved-remove');
    if (!del) return;
    const href = del.previousElementSibling.getAttribute('href');
    const i = serial(href);
    toggle(href);
    const focus = rows.children[Math.min(i,saved.length-1)]?.lastElementChild || shelf.querySelector('summary');
    if (saved.length) focus.focus({preventScroll:true});
    else side.querySelector('.view-topics')?.focus({preventScroll:true});
  });
  function reorder(row,other) {
    if (!other || row === other) return;
    const current = [...rows.children];
    const from = current.indexOf(row), to = current.indexOf(other);
    saved.splice(to,0,...saved.splice(from,1));
    rows.insertBefore(row,from < to ? other.nextSibling : other);
    window.dispatchEvent(new Event('wiki-saved-change'));
    write('localStorage',key,saved);
  }
  rows.addEventListener('keydown',event=>{
    if (!event.target.matches('.saved-grip') || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const row = event.target.parentElement;
    reorder(row,event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling);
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
    const scroller = innerWidth < 820 ? side : library;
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
    if (event.key === key) { saved = parse(read('localStorage',key)); render(); }
  });
  window.addEventListener('wiki-language-change',render);
  render();

  function addButton(host,heading,href) {
    const button = document.createElement('button');
    button.className = 'reader-save';
    button.type = 'button';
    button.translate = false;
    button.dataset.bookmark = href;
    button.innerHTML = bookmark;
    const label = heading.textContent.trim();
    button.addEventListener('click',()=>toggle(href,label));
    paint(button);
    host.append(button);
  }
  function mount(view) {
    const main = document.getElementById('mainContent');
    const base = view.slug+'.html#';
    for (const h of main.querySelectorAll('.lesson-step > .sec-head :is(h2,h3)[id]')) {
      addButton(h.closest('.sec-head'),h,base+h.id);
    }
    for (const med of main.querySelectorAll('.drug[id] .med-identity')) {
      addButton(med.querySelector('.dn'),med.querySelector('.dn'),base+med.closest('.drug').id);
    }
    for (const item of main.querySelectorAll('.item-slot[id]')) {
      addButton(item.querySelector('.item-links'),item.querySelector('.item-copy strong'),base+item.id);
    }
    WikiCode.mount(view,main);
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
    savedTopics: () => saved.slice(),
    setPrevious(entry) { previous = entry; },
    takePrevious() { const entry = previous; previous = null; return entry; }
  };
}
