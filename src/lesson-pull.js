// A wheel burst can outlive the guide it started on. Keep one turn per burst.
const lastTurn = {horizontal:-Infinity,vertical:-Infinity};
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

  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  offerSwipeHint(view,main);
  let gesture, settling, returning;
  let settled = performance.now();
  const pause = 180;
  function atEdge(direction) {
    if (direction < 0) return scrollY <= 1;
    if (scrollY + root.clientHeight >= root.scrollHeight - 1) return true;
    // Short topics can end with a few pixels of empty page padding below
    // the viewport. Once the complete arrow is in view, reading is done.
    const tail = main.querySelector('.lesson-step:not([hidden]) > .lesson-tail');
    const edge = tail?.getBoundingClientRect();
    return edge && edge.top >= 0 && edge.bottom <= root.clientHeight + 1;
  }
  function finish(commit = false) {
    const pull = gesture;
    if (!pull) return;
    gesture = null;
    pull.tail?.removeAttribute('data-pulling');
    indicator.removeAttribute('data-active');
    indicator.removeAttribute('data-ready');
    indicator.style.removeProperty('--pull');
    if (!pull.slide) {
      // Measure the saved paragraph at its real position. The next scroll
      // picks up the displacement in the same frame, before the page paints.
      const shift = pull.shift || 0;
      main.style.removeProperty('translate');
      if (commit) {
        view.turnShift = shift;
        pull.destination.go(pull.horizontal,shift);
        view.turnShift = 0;
      }
      else if (shift && motion.matches) {
        returning = main.animate([{translate:'0 '+shift+'px'},{translate:'0 0'}],
          {id:'lesson-return',duration:210,easing:'cubic-bezier(.2,.75,.24,1)'});
      }
      return;
    }
    settling = pull;
    pull.slide.settle(commit,() => {
      if (settling !== pull) return;
      settling = null;
      pull.slide.remove();
      if (!commit || blocked()) return;
      // The incoming page is already at rest. Skip the normal entry fade.
      root.setAttribute('data-swipe-commit','');
      try { pull.destination.go(true); }
      finally { root.removeAttribute('data-swipe-commit'); }
    });
  }
  function cancel() { finish(false); }
  function reset() {
    returning?.cancel();
    returning = null;
    main.style.removeProperty('translate');
    settling?.slide.remove();
    settling = null;
    gesture?.slide?.remove();
    gesture?.tail?.removeAttribute('data-pulling');
    gesture = null;
    indicator.removeAttribute('data-active');
    indicator.removeAttribute('data-ready');
  }
  view.cleanup(reset);
  function moving() {
    settled = performance.now();
    reset();
  }
  function blocked() {
    return main.inert || main.hidden || document.hidden ||
      window.visualViewport?.scale > 1.01 || document.getSelection()?.isCollapsed === false ||
      document.querySelector('dialog[open],.nav-open') || (compact.matches && document.querySelector('#secbar.open'));
  }
  function interactive(target, horizontal) {
    // A vertical gesture over the next title or its SVG belongs to the
    // reader. Taps still follow the link and sideways drags leave it alone.
    if (!horizontal && target.closest('.lesson-next')) return false;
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
    if (!gesture.horizontal && direction > 0) {
      gesture.tail = main.querySelector('.lesson-step:not([hidden]) > .lesson-tail');
      gesture.tail?.setAttribute('data-pulling','');
    }
    if (gesture.horizontal && motion.matches) {
      gesture.slide = startSlide(main,destination,direction);
      if (gesture.slide) return true;
    }
    // The next heading already exists above its arrow. Leave it there
    // and use the fixed strip only for progress during a forward pull.
    label.textContent = !gesture.horizontal && direction > 0 ? '' : destination.label;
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
  function lift(pull,shift) {
    pull.shift = shift;
    main.style.translate = '0 '+shift+'px';
  }
  // Wheel notches arrive as discrete steps. Interpolate them from the last
  // painted position so a second notch can continue straight into the turn.
  function wheelLift(pull,target) {
    const from = pull.shift || 0;
    const start = performance.now();
    view.cancelAnimationFrame(pull.frame);
    function frame(now) {
      if (gesture !== pull) return;
      const t = Math.min(1,Math.max(0,(now-start)/100));
      lift(pull,from+(target-from)*t*(2-t));
      if (t < 1) pull.frame = view.requestAnimationFrame(frame);
    }
    pull.frame = view.requestAnimationFrame(frame);
  }
  function draw(fraction,distance) {
    const progress = Math.min(1,fraction);
    gesture.ready = progress === 1;
    if (gesture.slide) {
      gesture.slide.ready(gesture.ready);
      return gesture.slide.move(distance);
    }
    if (!gesture.horizontal && motion.matches) {
      // Follow the finger, easing into resistance just past the turn point.
      // Bound both directions, including very large trackpad deltas.
      const limit = Math.min(96,innerHeight * .11);
      const travel = gesture.wheel ? fraction * 118 : distance;
      const shift = -gesture.direction * limit * Math.tanh(travel * .74 / limit);
      if (gesture.wheel) wheelLift(gesture,shift);
      else lift(gesture,shift);
    }
    indicator.style.setProperty('--pull',progress.toFixed(3));
    indicator.toggleAttribute('data-ready',gesture.ready);
  }
  function start(event) {
    reset();
    if (event.touches.length !== 1 || blocked()) return;
    const {clientX:x, clientY:y, identifier} = event.touches[0];
    // A sideways gesture can start anywhere in the article except the
    // browser's edge gutters. Vertical pulls need a previously resting edge.
    const sideways = x >= 36 && x <= innerWidth - 36;
    const rested = performance.now() - settled >= pause;
    const top = rested && atEdge(-1);
    const bottom = rested && atEdge(1);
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
      if (interactive(event.target,gesture.horizontal)) return cancel();
      gesture.threshold = gesture.horizontal
        ? Math.max(78, Math.min(120, innerWidth * .26))
        : Math.max(100, Math.min(128, innerHeight * .14));
    }
    const distance = gesture.horizontal ? dx : dy;
    const drift = gesture.horizontal ? dy : dx;
    const direction = Math.sign(distance);
    // Once the axis is locked the reader can slide all the way back.
    if (gesture.slide && Math.abs(dy) <= Math.max(46,Math.abs(dx))) {
      event.preventDefault();
      if (Math.abs(dx) > 6 && direction !== gesture.direction) {
        gesture.slide.remove();
        gesture.slide = null;
        if (!hint(direction)) return cancel();
      }
      const travel = Math.max(0,dx * gesture.direction);
      return draw(travel / gesture.threshold,travel);
    }
    if (!direction || Math.abs(drift) > Math.abs(distance) * .6 ||
        (gesture.direction && direction !== gesture.direction)) return cancel();
    if (!gesture.destination && !hint(direction)) return cancel();
    // Native scrolling, pinch zoom and browser navigation keep priority
    // until a single finger clearly requests an available destination.
    event.preventDefault();
    draw(Math.abs(distance) / gesture.threshold,Math.abs(distance));
  }
  function release(event) {
    const pull = gesture;
    if (!pull?.ready || event.touches.length || blocked()) return cancel();
    const finger = event.changedTouches[0];
    const distance = pull.horizontal ? pull.x - finger.clientX : pull.y - finger.clientY;
    if (finger.identifier !== pull.identifier || distance * pull.direction < pull.threshold) return cancel();
    settled = performance.now();
    finish(true);
  }

  // Reaching the edge, even with a long trackpad coast, is still reading.
  // Require a pause in both the page motion and the wheel stream before
  // accepting a vertical turn. Horizontal sweeps still work mid article.
  let idle, lastWheel = -Infinity;
  function sweep(event) {
    // Read the wheel units first. Some browsers expose pixels unless
    // deltaMode is checked before reading the deltas.
    const mode = event.deltaMode;
    const x = Math.abs(event.deltaX), y = Math.abs(event.deltaY);
    const horizontal = x > y;
    const now = performance.now();
    const fresh = now - lastWheel >= pause && now - settled >= pause;
    lastWheel = now;
    if (!(x || y) || (horizontal ? mode !== 0 || y * 2 > x : x * 2 > y) ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !event.cancelable) {
      if (gesture?.wheel) cancel();
      return;
    }
    if (gesture?.wheel && gesture.horizontal !== horizontal) cancel();
    // A captured article sends wheel events to its shell. Keep the same
    // momentum guard there, including when the reader reverses direction.
    const snapshot = root.hasAttribute('data-guide-turn') && event.target === main.parentElement;
    const previous = !horizontal && event.deltaY < 0 && event.target.closest('.lesson-controls .topic-prev:enabled');
    if (!gesture && !snapshot && !previous && !main.contains(event.target)) return;
    if ((gesture && !gesture.wheel) || blocked() ||
        (horizontal && (event.clientX < 36 || event.clientX > innerWidth - 36))) return;
    const axis = horizontal ? 'horizontal' : 'vertical';
    const direction = Math.sign(horizontal ? event.deltaX : event.deltaY);
    const coasting = snapshot && !horizontal && (direction > 0) === (root.dataset.guideTurn === 'next');
    if (coasting || now - lastTurn[axis] < 285) {
      lastTurn[axis] = now;
      event.preventDefault();
      return;
    }
    if (!gesture) {
      // Reaching an edge alone never authorizes a wheel turn. Require a
      // fresh gesture over the gradient or the previous topic control.
      if (!horizontal) {
        if (!fresh) return;
        const tail = direction > 0 && event.target.closest('.lesson-tail');
        if (previous ? !atEdge(-1) : !tail || tail.querySelector('.lesson-next').getBoundingClientRect().top + 44 > root.clientHeight) return;
      }
      if (!previous && interactive(event.target,horizontal)) return;
      if (settling || returning) reset();
      gesture = {horizontal,wheel:true,distance:0,events:0};
      if (!hint(direction)) return cancel();
    }
    if (gesture.direction !== direction) return cancel();
    event.preventDefault();
    view.clearTimeout(idle);
    // Allow the first frame to upload the incoming layer on slower devices.
    idle = view.setTimeout(() => { if (gesture?.wheel) cancel(); },gesture.slide && !gesture.events ? 265 : pause);
    // Mouse wheels can report lines or pages instead of pixels.
    const unit = mode === 1 ? 20 : mode === 2 ? root.clientHeight : 1;
    gesture.distance += horizontal ? x : y * unit;
    gesture.events++;
    draw(horizontal ? Math.min(gesture.distance / 215,gesture.events / 3)
      : gesture.distance / 60,gesture.distance);
    if (!gesture.ready) return;
    lastTurn[axis] = now;
    finish(true);
  }
  view.listen(main.parentElement,'wheel',sweep,{passive:false});
  view.listen(main,'touchstart',start,{passive:true});
  view.listen(main,'touchmove',move,{passive:false});
  view.listen(main,'touchend',release,{passive:true});
  view.listen(main,'touchcancel',cancel,{passive:true});
  // A new action always wins over an unfinished page turn.
  view.listen(document,'pointerdown',reset,true);
  view.listen(document,'keydown',reset,true);
  view.listen(motion,'change',moving);
  for (const type of ['scroll','resize','blur','hashchange','pagehide','wiki-language-change']) {
    view.listen(window,type,moving,{passive:true});
  }
  view.listen(document,'visibilitychange',moving);
}
