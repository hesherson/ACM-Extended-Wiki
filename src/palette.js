// The sidebar survives guide changes. Register these controls only once.
(() => {
  const root = document.documentElement;
  const button = document.getElementById('paletteBtn');
  const menu = document.getElementById('paletteMenu');
  const eye = document.getElementById('nightBtn');
  const options = [...menu.querySelectorAll('[data-theme-choice]')];
  let transition;
  // The eye lives with the sidebar. Idle glances use one timer and pointer
  // events share one frame. CSS eases each move, including the return home.
  const gaze = eye.querySelector('.finder-gaze');
  const side = eye.closest('.side');
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  let frame, timer, x, y;
  function look(dx,dy) {
    gaze.style.transform = `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px)`;
  }
  function home() {
    cancelAnimationFrame(frame);
    frame = null;
    clearTimeout(timer);
    gaze.removeAttribute('style');
  }
  function glance() {
    const direction = Math.random() < .5 ? -1 : 1;
    look(direction*3.3,-1);
    timer = setTimeout(() => {
      look(-direction*2.6,.8);
      timer = setTimeout(watch,420);
    },480);
  }
  function follow(event) {
    if (!event.isPrimary) return;
    x = event.clientX;
    y = event.clientY;
    if (frame != null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      const box = eye.getBoundingClientRect();
      const dx = x-box.left-box.width/2, dy = y-box.top-box.height/2;
      const distance = Math.max(36,Math.hypot(dx,dy));
      look(3.6*dx/distance,1.45*dy/distance);
    });
  }
  function stop() {
    window.removeEventListener('pointermove',follow);
    window.removeEventListener('pointerdown',follow);
    home();
  }
  function watch() {
    stop();
    if (!motion.matches || side.inert || document.hidden || !document.hasFocus()) return;
    if (root.classList.contains('finder')) {
      window.addEventListener('pointermove',follow,{passive:true});
      window.addEventListener('pointerdown',follow,{passive:true});
    } else {
      timer = setTimeout(glance,6500+Math.random()*6000);
    }
  }
  window.addEventListener('blur',stop);
  window.addEventListener('pagehide',stop);
  window.addEventListener('focus',watch);
  window.addEventListener('pageshow',watch);
  document.addEventListener('visibilitychange',watch);
  document.addEventListener('pointerleave',watch);
  window.addEventListener('pointercancel',watch);
  window.addEventListener('pointerup',event => { if (event.pointerType !== 'mouse') watch(); });
  motion.addEventListener('change',watch);
  new MutationObserver(watch).observe(side,{attributes:true,attributeFilter:['inert']});

  function sync() {
    watch();
    eye.setAttribute('aria-pressed',String(root.classList.contains('finder')));
    for (const opt of options)
      opt.setAttribute('aria-checked',String(opt.dataset.themeChoice === root.dataset.palette));
  }
  function apply(theme, finder, save) {
    clearTimeout(transition);
    root.classList.add('theme-changing');
    transition = setTimeout(() => root.classList.remove('theme-changing'),850);
    root.dataset.palette = theme;
    root.classList.toggle('finder',finder);
    sync();
    if (save) {
      try {
        localStorage.setItem('acm.palette',theme);
        localStorage.setItem('acm.finder',finder ? '1' : '0');
      } catch {} // Still change the current session with storage disabled.
    }
  }
  function close(restore = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded','false');
    if (restore) button.focus({preventScroll:true});
  }
  function focusChoice(option) {
    option.focus({preventScroll:true});
    const box = menu.getBoundingClientRect(), item = option.getBoundingClientRect();
    if (item.bottom > box.bottom) menu.scrollTop += item.bottom - box.bottom + 6;
    if (item.top < box.top) menu.scrollTop -= box.top - item.top + 6;
  }
  function open() {
    document.querySelector('[data-language-picker]').open = false;
    button.setAttribute('aria-expanded','true');
    menu.hidden = false;
    menu.scrollTop = 0;
    focusChoice(menu.querySelector('[aria-checked=true]'));
    revealWikiRows(options,{parts:true,upward:true});
  }
  button.hidden = false;
  sync();
  eye.addEventListener('click', () => apply(root.dataset.palette,!root.classList.contains('finder'),true));
  button.addEventListener('click', () => menu.hidden ? open() : close(true));
  button.addEventListener('keydown', event => {
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    open();
  });
  menu.addEventListener('click', event => {
    const option = event.target.closest('[data-theme-choice]');
    if (!option) return;
    apply(option.dataset.themeChoice,root.classList.contains('finder'),true);
    close(true);
  });
  menu.addEventListener('keydown', event => {
    const i = options.indexOf(document.activeElement);
    const n = options.length;
    const target = {ArrowDown:(i+1)%n, ArrowUp:(i+n-1)%n, Home:0, End:n-1}[event.key];
    if (event.key === 'Tab') {
      close(true);
      return;
    }
    if (event.key !== 'Escape' && target === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') close(true);
    else focusChoice(options[target]);
  });
  function outside(event) {
    if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) close();
  }
  document.addEventListener('pointerdown',outside);
  document.addEventListener('focusin',outside);
  window.addEventListener('hashchange',() => close());
  window.addEventListener('wiki-language-change',() => close());
  window.addEventListener('storage',event => {
    if (event.key !== null && event.key !== 'acm.palette' && event.key !== 'acm.finder') return;
    const theme = localStorage.getItem('acm.palette');
    const valid = options.some(opt=>opt.dataset.themeChoice === theme);
    apply(valid ? theme : options[0].dataset.themeChoice,localStorage.getItem('acm.finder')==='1',false);
  });
})();
