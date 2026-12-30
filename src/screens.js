// Links and full-sized photos remain usable without JavaScript.
(() => {
  for (const gallery of document.querySelectorAll('.start-guide')) {
    const tasks = gallery.querySelectorAll('[data-scene]');
    const previews = gallery.querySelectorAll('[data-preview]');
    function preview(task,requested=true) {
      for (const el of tasks) el.classList.toggle('previewing', el === task);
      for (const el of previews) {
        el.hidden = el.dataset.preview !== task.dataset.scene;
        // A selected image may still be deferred after a narrow window expands.
        // Only request a full preview when the reader can actually see it.
        if (requested && !el.hidden && el.getClientRects().length) el.querySelector('img').loading = 'eager';
      }
    }
    tasks.forEach(task => {
      task.addEventListener('focus', () => preview(task));
      task.addEventListener('pointerenter', () => preview(task));
    });
    preview(tasks[0],false);
  }
  if (!window.HTMLDialogElement) return;
  // Keep the link for the original file. Smaller illustrations and dynamic
  // item previews can use the viewer without a wrapper that changes layout.
  const links = 'a.shot-view,figure > a[href^="img/"]:has(img)';
  const photos = [...document.querySelectorAll(links)];
  const illustrations = 'a.map-mark,figure > img,.item-preview img,img.med-vial,img.item-art,.premix-thumb,.iv-art,.seal-stage';
  function prepare(el) {
    if (el.closest('summary,button,.med-picker') || (!el.matches('a') && el.closest('a'))) return;
    el.classList.add('photo-trigger');
    el.setAttribute('aria-haspopup','dialog');
    if (!el.matches('a')) {
      el.tabIndex = 0;
      el.setAttribute('role','button');
      if (!el.getAttribute('alt') && !el.hasAttribute('aria-label')) {
        el.setAttribute('aria-label', caption(el, picture(el)));
      }
    }
  }
  function picture(el) {
    if (el.matches('img')) return el;
    if (el.matches('.seal-stage')) {
      return [...el.querySelectorAll('img')].reduce((a,b) =>
        Number(getComputedStyle(a).opacity) > Number(getComputedStyle(b).opacity) ? a : b);
    }
    return el.querySelector('.frame-active') || el.querySelector('img');
  }
  function caption(el,img) {
    if (el.matches('.map-mark')) {
      const label = el.previousElementSibling?.matches('.game-action') ? el.previousElementSibling : el.parentElement;
      return label.textContent.trim() || el.getAttribute('aria-label');
    }
    if (el.matches('.iv-art')) return el.closest('figure').querySelector('h4')?.textContent || img.alt;
    if (el.matches('.seal-stage')) return el.getAttribute('aria-label');
    return (el.closest('figure')?.querySelector('figcaption')?.textContent ||
      el.closest('.med-identity')?.querySelector('.dn')?.textContent ||
      el.closest('h3')?.textContent || img?.alt || el.getAttribute('aria-label') || 'Enlarge').trim();
  }
  [...photos, ...document.querySelectorAll(illustrations)].forEach(prepare);

  const hint = document.createElement('span');
  hint.className = 'photo-hint';
  hint.hidden = true;
  hint.setAttribute('aria-hidden','true');
  hint.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8m-4-4v8"/></svg><span>Click to zoom</span>';
  document.body.append(hint);
  viewCleanup(() => hint.remove());
  let hovered;
  function hideHint() { hovered = null; hint.hidden = true; }
  function showHint(el) {
    hovered = el;
    const r = el.getBoundingClientRect();
    const parent = el.closest('dialog') || document.body;
    if (hint.parentElement !== parent) parent.append(hint);
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return hideHint();
    hint.classList.toggle('compact',r.width < 220 || r.height < 90);
    hint.hidden = false;
    if (hint.offsetWidth > r.width - 10) hint.classList.add('compact');
    if (el.matches('.map-mark')) {
      hint.style.left = Math.max(2,Math.min(innerWidth-hint.offsetWidth-2,r.left+(r.width-hint.offsetWidth)/2))+'px';
      hint.style.top = (r.top > hint.offsetHeight+8 ? r.top-hint.offsetHeight-5 : r.bottom+5)+'px';
      return;
    }
    hint.style.left = Math.max(2,Math.min(innerWidth,r.right) - hint.offsetWidth - 5) + 'px';
    hint.style.top = Math.max(4,r.top+5) + 'px';
  }
  listen(document, 'pointerover', e => {
    const el = e.target.closest('.photo-trigger');
    if (el && e.pointerType === 'mouse') showHint(el);
  });
  listen(document, 'pointerout', e => {
    if (hovered && !hovered.contains(e.relatedTarget)) hideHint();
  });
  listen(document, 'focusin', e => {
    if (e.target.matches('.photo-trigger:focus-visible')) showHint(e.target);
  });
  listen(document, 'focusout', hideHint);
  listen(window, 'scroll', () => {
    if (!hovered) return;
    if (hovered.matches(':hover,:focus-visible')) showHint(hovered);
    else hideHint();
  }, true);
  listen(window, 'resize', hideHint);

  const dialog = document.createElement('dialog');
  dialog.className = 'photo-dialog';
  dialog.setAttribute('aria-labelledby','photo-description');
  dialog.innerHTML = '<div class="photo-toolbar"><span class="photo-count" translate="no"></span>' +
    '<button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out"><svg viewBox="0 0 20 20"><path d="M3 10h14"/></svg></button>' +
    '<button type="button" data-zoom="fit" title="Fit" aria-label="Fit"><output translate="no">100%</output></button>' +
    '<button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in"><svg viewBox="0 0 20 20"><path d="M3 10h14M10 3v14"/></svg></button>' +
    '<a target="_blank" rel="noopener" title="Full size" aria-label="Full size"><svg viewBox="0 0 20 20"><path d="M8 4H3v13h13v-5M9 11l8-8M10 3h7v7"/></svg></a>' +
    '<button type="button" data-zoom="close" title="Close" aria-label="Close" autofocus><svg viewBox="0 0 20 20"><path d="M4 4l12 12M4 16 16 4"/></svg></button></div>' +
    '<div class="photo-viewport" tabindex="0" role="group" aria-labelledby="photo-description"><img alt="" draggable="false"></div>' +
    '<div class="photo-footer"><button type="button" aria-label="Previous screenshot">Prev</button>' +
    '<p id="photo-description"></p><button type="button" aria-label="Next screenshot">Next</button></div>';
  const [minus,fit,plus,close,previous,next] = dialog.querySelectorAll('button');
  viewCleanup(() => dialog.remove());
  const view = dialog.querySelector('.photo-viewport');
  const image = view.querySelector('img');
  const output = dialog.querySelector('output');
  const points = new Map();
  const limit = (v,min,max) => Math.max(min, Math.min(max,v));
  let index = -1, scale = 1, x = 0, y = 0, width, height, crop, moved;
  function paint() {
    if (!width || !height) return;
    const dx = Math.max(0, (width*scale - view.clientWidth)/2);
    const dy = Math.max(0, (height*scale - view.clientHeight)/2);
    x = limit(x,-dx,dx);
    y = limit(y,-dy,dy);
    image.style.transform = 'translate('+x+'px,'+y+'px) scale('+scale+')';
    view.classList.toggle('magnified', scale > 1);
    output.textContent = Math.round(scale*100)+'%';
    minus.disabled = scale <= 1;
    plus.disabled = scale >= 8;
  }
  function layout() {
    if (!dialog.open || !image.complete || !image.naturalWidth) return;
    const w = view.clientWidth, h = view.clientHeight;
    const ratio = Math.min(w/image.naturalWidth,h/image.naturalHeight);
    width = image.naturalWidth*ratio;
    height = image.naturalHeight*ratio;
    image.style.width = width+'px';
    image.style.height = height+'px';
    // Menu closeups share a full screenshot. Start at the crop the user
    // chose, then allow Fit to show the entire original scene.
    if (crop) {
      const [left,top,cw,ch] = crop;
      scale = limit(.95*Math.min(w/cw,h/ch)/ratio,1,8);
      x = (width/2-(left+cw/2)*ratio)*scale;
      y = (height/2-(top+ch/2)*ratio)*scale;
      crop = null;
    }
    paint();
    image.style.visibility = 'visible';
  }
  function zoom(to,clientX,clientY) {
    const box = view.getBoundingClientRect();
    const px = clientX == null ? 0 : clientX-box.left-box.width/2;
    const py = clientY == null ? 0 : clientY-box.top-box.height/2;
    const size = limit(to,1,8);
    x = px - (px-x)*size/scale;
    y = py - (py-y)*size/scale;
    scale = size;
    paint();
  }
  function show(el) {
    const source = picture(el);
    if (!source) return;
    hideHint();
    points.clear();
    index = photos.indexOf(el);
    const gallery = index >= 0 && photos.length > 1;
    previous.hidden = next.hidden = !gallery;
    dialog.querySelector('.photo-count').textContent = gallery ? (index+1)+' / '+photos.length : '';
    image.style.visibility = 'hidden';
    image.alt = source.alt;
    image.src = el.href || source.currentSrc || source.src;
    dialog.querySelector('a').href = image.src;
    dialog.querySelector('p').textContent = caption(el,source);
    scale = 1; x = y = width = height = 0;
    const css = getComputedStyle(el);
    crop = el.dataset.focus ? el.dataset.focus.split(' ').map(Number) :
      el.matches('.menu-frame') ? ['mx','my','mw','mh'].map(k=>parseFloat(css.getPropertyValue('--'+k))) : null;
    if (!dialog.isConnected) document.body.append(dialog);
    if (!dialog.open) dialog.showModal();
    layout();
  }
  function step(delta) {
    if (index >= 0 && photos.length > 1) show(photos[(index+delta+photos.length)%photos.length]);
  }
  image.addEventListener('load',layout);
  new ResizeObserver(layout).observe(view);
  listen(document, 'click', event => {
    const el = event.target.closest('.photo-trigger');
    if (!el || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button) return;
    event.preventDefault();
    el.focus({preventScroll:true});
    show(el);
  });
  listen(document, 'keydown', event => {
    if (!event.target.matches('.photo-trigger:not(a)') || !['Enter',' '].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) show(event.target);
  });
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  close.onclick = () => dialog.close();
  minus.onclick = () => zoom(scale/1.5);
  plus.onclick = () => zoom(scale*1.5);
  fit.onclick = () => zoom(1);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    if (['+','='].includes(key)) zoom(scale*1.5);
    else if (key === '-') zoom(scale/1.5);
    else if (key === '0') zoom(1);
    else if (event.target === view && ['Enter',' '].includes(key)) zoom(scale > 1 ? 1 : 2);
    else if (key.startsWith('Arrow') && scale>1 && event.target===view) {
      x += key==='ArrowLeft' ? 48 : key==='ArrowRight' ? -48 : 0;
      y += key==='ArrowUp' ? 48 : key==='ArrowDown' ? -48 : 0;
      paint();
    } else if (key==='ArrowLeft' || key==='ArrowRight') step(key==='ArrowLeft' ? -1 : 1);
    else return;
    event.preventDefault();
  });
  view.addEventListener('wheel', e => {
    if (e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    zoom(scale*Math.exp(limit(-e.deltaY*.002,-.35,.35)),e.clientX,e.clientY);
  },{passive:false});
  const distance = ([a,b]) => Math.hypot(a.x-b.x,a.y-b.y);
  view.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    moved = points.size > 0;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', e => {
    const old = points.get(e.pointerId);
    if (!old) return;
    const dx = e.clientX-old.x, dy = e.clientY-old.y;
    if (!moved && Math.hypot(dx,dy)<4) return;
    moved = true;
    const before = [...points.values()];
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (points.size===2) {
      const after = [...points.values()];
      const [a,b] = after;
      x += dx/2; y += dy/2;
      zoom(scale*distance(after)/Math.max(1,distance(before)),(a.x+b.x)/2,(a.y+b.y)/2);
    } else if (points.size===1) {
      x += dx; y += dy; paint();
    }
  });
  view.addEventListener('pointerup', e => {
    if (points.delete(e.pointerId) && !moved) zoom(scale>1 ? 1 : 2,e.clientX,e.clientY);
  });
  view.addEventListener('lostpointercapture',e=>points.delete(e.pointerId));
})();
