// Passive help only. The device keeps its own exact click and press targets.
(() => {
  'use strict';
  // Monitor frames have their own window. The outer guide can be replaced in place.
  const owner = typeof view === 'undefined' ? window : view;
  owner.tempusHover = function (root, selector, enabled, show, hide) {
    let current = null, pointing = false, pending = 0;
    const eligible = el => el && !el.closest('[inert],[hidden]') && el.getClientRects().length &&
      getComputedStyle(el).visibility === 'visible';
    function nearest(event) {
      const direct = event.target.closest?.(selector);
      if (eligible(direct)) return direct;
      // Never reach through another control, the frame, or the TC3 form.
      if (event.target.closest?.('iframe,button,select,input,textarea,a,[role=button]')) return null;
      const scope = root.querySelector('.tc3-dialog') || root;
      const {clientX:x,clientY:y} = event;
      let best = null;
      let distance = 12;
      for (const el of scope.querySelectorAll(selector)) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) continue;
        const dx = Math.max(r.left-x, 0, x-r.right);
        const dy = Math.max(r.top-y, 0, y-r.bottom);
        const gap = Math.hypot(dx,dy);
        if (gap > distance || !eligible(el)) continue;
        // Reject controls hidden behind other menus.
        const hit = document.elementFromPoint(
          Math.max(r.left+1, Math.min(x, r.right-1)),
          Math.max(r.top+1, Math.min(y, r.bottom-1)));
        if (!el.contains(hit)) continue;
        if (gap < distance || !best || el === current) { best=el; distance=gap; }
      }
      return best;
    }
    function clear() {
      cancelAnimationFrame(pending);
      pending = 0;
      if (current) hide();
      current = null;
      pointing = false;
    }
    function update(el, pointer, entered) {
      if (el===current && pointer===pointing) return;
      if (!el || !enabled()) { clear(); return; }
      current = el;
      pointing = pointer;
      show(el, pointer, entered);
    }
    root.addEventListener('pointermove', e => {
      if (e.pointerType==='touch' || e.buttons || !enabled()) return;
      const entered = Date.now();
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        pending = 0;
        update(nearest(e),true,entered);
      });
    }, {capture:true,passive:true});
    root.addEventListener('pointerleave',clear);
    root.addEventListener('pointerdown',clear,true);
    root.addEventListener('pointercancel',clear,true);
    // Keyboard users get the description and the device's native focus outline.
    root.addEventListener('focusin',e=>{
      const el=e.target.closest?.(selector);
      if(el && el.matches(':focus-visible') && enabled()) update(el,false,Date.now());
    },true);
    root.addEventListener('focusout',e=>{
      if (!pointing && current?.contains(e.target)) clear();
    },true);
    const listen = (event, options) => owner === window
      ? window.addEventListener(event, clear, options)
      : owner.on(window, event, clear, options);
    listen('blur');
    listen('resize');
    listen('scroll', {capture:true,passive:true});
    return clear;
  };
})();
