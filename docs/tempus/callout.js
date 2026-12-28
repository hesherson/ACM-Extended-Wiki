// The outline, dot and leader share a single timeline on all three devices.
window.createTourCallout = function (grid) {
  'use strict';
  const edge = grid.querySelector('.tp-target');
  const line = grid.querySelector('.tp-line');
  const paths = line.querySelectorAll('path'), dot = line.querySelector('circle');
  const device = grid.querySelector('.tp-device'), label = grid.querySelector('.tp-stop');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current, destination, surface, pending;
  // Keep the full contrast box. Only soften the part of the leader that
  // crosses a device reading or key. The remaining run stays easy to trace.
  const crossing = document.createElementNS(line.namespaceURI, 'g');
  crossing.setAttribute('opacity','.31');
  const segments = Array.from(paths, path => crossing.appendChild(path.cloneNode(false)));
  line.insertBefore(crossing, dot);
  let deviceRight = 0;

  function paint(values) {
    current = values;
    const [x,y,w,h,bendX,bendY,tx,ty,opacity] = values;
    const sx = x + w, sy = y + h / 2;
    Object.assign(edge.style, {left:x+'px', top:y+'px', width:w+'px', height:h+'px'});
    const split = Math.max(sx, Math.min(deviceRight, bendX));
    for (const path of segments) path.setAttribute('d','M'+sx+' '+sy+' H'+split);
    const d = 'M'+split+' '+sy+' H'+bendX+' V'+bendY+' H'+tx+' V'+ty;
    for (const p of paths) p.setAttribute('d',d);
    dot.setAttribute('cx',sx);
    dot.setAttribute('cy',sy);
    edge.style.opacity = line.style.opacity = opacity;
  }

  function finish() {
    cancelAnimationFrame(pending);
    if (destination) paint(destination);
    else {
      current = null;
      edge.style.display = line.style.display = 'none';
    }
  }
  reduced.addEventListener('change',finish);

  return function pointTo(target, scene) {
    let next = null;
    if (target?.width && target.height) {
      const g = grid.getBoundingClientRect(), panel = device.getBoundingClientRect();
      deviceRight = panel.right - g.left;
      const note = label.getBoundingClientRect();
      const side = note.left > panel.right;
      const tx = note.left - g.left + 1, ty = note.top - g.top + (side ? 19 : 0);
      const bendX = side ? (panel.right - g.left + tx) / 2 : panel.right - g.left + 6;
      const bendY = side ? ty : (panel.bottom - g.top + ty) / 2;
      next = [target.left-g.left, target.top-g.top, target.width, target.height,
        bendX, bendY, tx, ty, 1];
      // A reflow or a new screen needs a fresh reveal, not a sweep across unrelated controls.
      scene += side ? '/side' : '/below';
    }
    if (!next && !destination) return;
    if (scene === surface && destination && next?.every((n,i) => n === destination[i])) return;
    cancelAnimationFrame(pending);
    destination = next;
    if (next) {
      edge.style.display = line.style.display = 'block';
      if (!current || scene !== surface) paint([...next.slice(0,-1),0]);
      surface = scene;
    }
    if (reduced.matches) return finish();

    // Retarget from the last painted frame even if the pointer crosses a gap.
    const from = current, to = next || [...current.slice(0,-1),0];
    const start = performance.now(), duration = next ? 155 : 85;
    function tick(now) {
      const progress = Math.max(0, (now - start) / duration);
      if (progress >= 1) return finish();
      const ease = next ? 1 - (1 - progress) ** 3 : progress ** 2;
      paint(from.map((value,i) => value + (to[i] - value) * ease));
      pending = requestAnimationFrame(tick);
    }
    pending = requestAnimationFrame(tick);
  };
};
