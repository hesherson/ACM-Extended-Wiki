// A fresh pull beyond a resting edge turns one topic. Never convert the
// gesture that got the reader to the edge into a second action.
let lastSweep = -Infinity;
function enableLessonPull(view, main, adjacent) {
  const compact = matchMedia('(max-width:1199px)');
  const root = document.documentElement;
  const indicator = document.createElement('div');
  indicator.className = 'lesson-pull';
  indicator.setAttribute('aria-hidden','true');
  indicator.translate = false;
  indicator.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="square"><path d="M12 3v17M5 13l7 7 7-7"/></svg><bdi></bdi>';
  const label = indicator.lastElementChild;
  document.body.append(indicator);
  root.classList.add('lesson-pulls');
  view.cleanup(() => {
    indicator.remove();
    root.classList.remove('lesson-pulls');
  });

  let gesture;
  let settled = performance.now();
  function cancel() {
    if (!gesture) return;
    gesture = null;
    indicator.removeAttribute('data-active');
    indicator.removeAttribute('data-ready');
    indicator.style.removeProperty('--pull');
  }
  function moving() {
    settled = performance.now();
    cancel();
  }
  function blocked() {
    return main.inert || main.hidden || document.hidden ||
      window.visualViewport?.scale > 1.01 || document.getSelection()?.isCollapsed === false ||
      document.querySelector('dialog[open],.nav-open') || (compact.matches && document.querySelector('#secbar.open'));
  }
  function interactive(target) {
    if (target.closest('a,button,input,select,textarea,label,summary,iframe,video,audio,[contenteditable],' +
        '[role=button],[role=slider],[role=tab],[role=link],[role=application],img,canvas,figure,.scroll,' +
        '.tp-guide,.vw-guide,.opt-viewport,.chart-interactive,.photo-trigger,.slideshow')) return true;
    for (let el = target; el && el !== main; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  }
  function hint(direction) {
    const destination = adjacent(direction);
    if (!destination) return false;
    gesture.direction = direction;
    gesture.destination = destination;
    label.textContent = destination.label;
    indicator.dataset.direction = direction > 0 ? 'next' : 'previous';
    indicator.dataset.axis = gesture.horizontal ? 'horizontal' : 'vertical';
    const rect = main.getBoundingClientRect();
    indicator.style.setProperty('--pull-left',rect.left+'px');
    indicator.style.setProperty('--pull-width',rect.width+'px');
    if (!gesture.horizontal && direction < 0) {
      const bar = document.getElementById('secbar') || document.getElementById('mbar');
      const top = innerWidth < 1200 ? bar?.getBoundingClientRect().bottom || 0 : 0;
      indicator.style.setProperty('--pull-top',top+'px');
    }
    indicator.setAttribute('data-active','');
    return true;
  }
  function draw(fraction) {
    const progress = Math.min(1,fraction);
    indicator.style.setProperty('--pull',progress.toFixed(3));
    indicator.toggleAttribute('data-ready',progress === 1);
    gesture.ready = progress === 1;
  }
  function start(event) {
    cancel();
    if (event.touches.length !== 1 || blocked() || interactive(event.target)) return;
    const {clientX:x, clientY:y, identifier} = event.touches[0];
    // A sideways gesture can start anywhere in the article except the
    // browser's edge gutters. Vertical pulls need a previously resting edge.
    const sideways = x >= 36 && x <= innerWidth - 36;
    const rested = compact.matches && performance.now() - settled >= 180;
    const top = rested && scrollY <= 1;
    const bottom = rested && scrollY + root.clientHeight >= root.scrollHeight - 1;
    if (!sideways && !top && !bottom) return;
    gesture = {x, y, identifier, top, bottom, sideways};
  }
  function move(event) {
    if (!gesture) return;
    const touch = event.touches[0];
    if (!event.cancelable || event.touches.length !== 1 || touch.identifier !== gesture.identifier) return cancel();
    const dx = gesture.x - touch.clientX;
    const dy = gesture.y - touch.clientY;
    if (!gesture.destination) {
      if (Math.max(Math.abs(dx),Math.abs(dy)) < 6) return;
      gesture.horizontal = Math.abs(dx) > Math.abs(dy) * 1.8;
      if (gesture.horizontal ? !gesture.sideways : !(dy > 0 ? gesture.bottom : gesture.top)) return cancel();
      gesture.threshold = gesture.horizontal
        ? Math.max(78, Math.min(120, innerWidth * .26))
        : Math.max(100, Math.min(128, innerHeight * .14));
    }
    const distance = gesture.horizontal ? dx : dy;
    const drift = gesture.horizontal ? dy : dx;
    const direction = Math.sign(distance);
    if (!direction || Math.abs(drift) > Math.abs(distance) * .6 ||
        (gesture.direction && direction !== gesture.direction)) return cancel();
    if (!gesture.destination && !hint(direction)) return cancel();
    // Native scrolling, pinch zoom and browser navigation keep priority
    // until a single finger clearly requests an available destination.
    event.preventDefault();
    draw(Math.abs(distance) / gesture.threshold);
  }
  function release(event) {
    const pull = gesture;
    cancel();
    if (!pull?.ready || event.touches.length || blocked()) return;
    const finger = event.changedTouches[0];
    const distance = pull.horizontal ? pull.x - finger.clientX : pull.y - finger.clientY;
    if (finger.identifier !== pull.identifier || distance * pull.direction < pull.threshold) return;
    settled = performance.now();
    pull.destination.go(pull.horizontal);
  }

  // Browsers expose a two finger horizontal sweep as a stream of pixel
  // deltas. Leave vertical and modified wheel events to the browser. One
  // burst can turn at most one page, including across a guide boundary.
  let idle;
  function sweep(event) {
    if (!event.deltaX || event.deltaMode !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || !event.cancelable ||
        Math.abs(event.deltaY) * 2 > Math.abs(event.deltaX)) {
      if (gesture?.wheel) cancel();
      return;
    }
    if ((gesture && !gesture.wheel) || blocked() || event.clientX < 36 ||
        event.clientX > innerWidth - 36 || interactive(event.target)) return;
    const now = performance.now();
    const direction = Math.sign(event.deltaX);
    if (now - lastSweep < 285) {
      lastSweep = now;
      event.preventDefault();
      return;
    }
    if (!gesture) {
      gesture = {horizontal:true,wheel:true,distance:0,events:0};
      if (!hint(direction)) return cancel();
    }
    if (gesture.direction !== direction) return cancel();
    event.preventDefault();
    view.clearTimeout(idle);
    idle = view.setTimeout(() => { if (gesture?.wheel) cancel(); },165);
    gesture.distance += Math.abs(event.deltaX);
    gesture.events++;
    draw(Math.min(gesture.distance / 215,gesture.events / 3));
    if (!gesture.ready) return;
    const destination = gesture.destination;
    lastSweep = now;
    cancel();
    destination.go(true);
  }
  view.listen(main,'wheel',sweep,{passive:false});
  view.listen(main,'touchstart',start,{passive:true});
  view.listen(main,'touchmove',move,{passive:false});
  view.listen(main,'touchend',release,{passive:true});
  view.listen(main,'touchcancel',cancel,{passive:true});
  for (const type of ['scroll','resize','blur','hashchange','pagehide','wiki-language-change']) {
    view.listen(window,type,moving,{passive:true});
  }
  view.listen(document,'visibilitychange',moving);
}
