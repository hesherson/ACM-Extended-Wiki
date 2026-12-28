// Use a single, out of flow viewport for all action previews, including cloned cards.
(() => {
  const selector = '.game-action[data-menu-src]';
  if (!document.querySelector(selector)) return;
  const box = document.createElement('div');
  const img = document.createElement('img');
  img.alt = '';
  box.className = 'menu-preview';
  box.id = 'action-picture';
  box.hidden = true;
  box.setAttribute('aria-hidden','true');
  box.append(img);
  document.body.append(box);

  let current, pinned;
  const find = e => e.target.closest?.(selector);
  function close() {
    current?.setAttribute('aria-expanded','false');
    current = pinned = null;
    box.hidden = true;
  }
  function show(el, lock) {
    if (el.closest('dialog, [inert]')) return;
    close();
    current = el;
    if (lock) pinned = el;
    const [x,y,w,h] = el.dataset.menuBox.split(' ').map(Number);
    const rect = el.getBoundingClientRect(), gap = 10;
    const above = rect.top - gap*2, below = innerHeight - rect.bottom - gap*2;
    const width = Math.min(document.documentElement.clientWidth - gap*2, w*1.16, Math.max(above,below)*w/h);
    if (width <= 0) return close();
    const height = width*h/w;
    const left = Math.max(gap, Math.min(rect.left+rect.width/2-width/2, document.documentElement.clientWidth-gap-width));
    const top = below >= height || below >= above ? rect.bottom + gap : rect.top - gap - height;
    for (const [k,v] of Object.entries({mx:x,my:y,mw:w,mh:h})) box.style.setProperty('--'+k,v);
    Object.assign(box.style,{width:width+'px',left:left+'px',top:top+'px'});
    if (img.getAttribute('src') !== el.dataset.menuSrc) img.src = el.dataset.menuSrc;
    box.hidden = false;
    el.setAttribute('aria-expanded','true');
  }
  document.querySelectorAll(selector).forEach(el => {
    if (el.closest('a,button')) return;
    el.setAttribute('role','button');
    el.setAttribute('aria-label','Show menu for '+el.textContent.trim());
    el.setAttribute('aria-controls',box.id);
    el.setAttribute('aria-expanded','false');
    el.setAttribute('tabindex','0');
  });
  document.addEventListener('pointerover', e => {
    const el = find(e);
    if (el && e.pointerType === 'mouse' && !pinned && el !== current) show(el);
  });
  document.addEventListener('pointerout', e => {
    if (current && !pinned && find(e) === current && !current.contains(e.relatedTarget)) close();
  });
  document.addEventListener('click', e => {
    const el = find(e);
    if (!el || el.closest('a,button') || pinned === el) return close();
    show(el,true);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return close();
    const el = find(e);
    if (!el || el.getAttribute('role') !== 'button' || !['Enter',' '].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) el.click();
  });
  document.addEventListener('focusout', e => {if (current === e.target) close()});
  window.addEventListener('resize',close);
  window.addEventListener('scroll', event => {
    if (current && (event.target === document || event.target.contains?.(current))) close();
  },{passive:true,capture:true});
  window.addEventListener('pagehide',close);
  img.addEventListener('error',close);
})();
