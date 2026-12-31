// The CSS connectors stay in charge at rest. While the selection moves,
// trace just the lit portion over the same joints in the scrolling tree.
function traceTree(tree) {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const stroke = document.createElementNS(svg.namespaceURI,'path');
  svg.classList.add('tree-trace');
  svg.setAttribute('aria-hidden','true');
  svg.append(stroke);

  // Keep the actual rows, not their screen positions. A sibling can expand
  // above the old destination while a guide is changing.
  function selection() {
    const rows = [];
    let row = [...tree.querySelectorAll('a.on,a.part-current')].reverse().find(a =>
      !a.closest('[hidden],[inert],details:not([open])') && a.getClientRects().length);
    while (row) {
      rows.unshift(row);
      const group = row.closest('.skill-links,.jump-children,.guide-jumps,.rail-parts');
      if (!group) break;
      const owner = group.previousElementSibling;
      if (owner?.matches('.guide-row')) row = owner.querySelector('a');
      else row = owner?.matches('a,.jump-label') ? owner : null;
    }
    return rows;
  }

  function route(rows,origin) {
    const segments = [];
    let length = 0, visible = Infinity;
    function line(x,y,dx,dy) {
      if (dx <= 0 && dy <= 0) return;
      segments.push({x,y,dx,dy,length:dx+dy});
      length += dx+dy;
    }
    const topic = rows[0]?.closest('.nav-topic');
    const top = topic?.querySelector('summary').getBoundingClientRect();
    let bottom = topic ? topic.getBoundingClientRect().bottom-origin.top : Infinity;
    const unit = parseFloat(getComputedStyle(document.documentElement).fontSize)/2;
    let start = top ? top.top + top.height/2 + unit - origin.top : null;
    for (const [index,row] of rows.entries()) {
      const box = row.getBoundingClientRect();
      if (!box.height) break;
      // Clip the tip against unfolding containers, so a closing list
      // cannot draw its old stroke across the following sibling.
      const panel = row.closest('.skill-links,.guide-jumps,.rail-parts');
      if (panel) bottom = Math.min(bottom,panel.getBoundingClientRect().bottom-origin.top);
      const css = getComputedStyle(row);
      const x = Math.round(box.left-origin.left)+1;
      const y = Math.round(box.top-origin.top+parseFloat(css.paddingTop)+parseFloat(css.lineHeight)/2);
      const group = rows[index+1] && row.nextElementSibling?.matches('.jump-children');
      const joint = group ? Math.round(box.bottom-origin.top)-1 : y;
      if (start !== null) {
        if (joint > bottom) visible = Math.min(visible,length+Math.max(0,bottom-start));
        const width = group ? rows[index+1].getBoundingClientRect().left-box.left :
          parseFloat(getComputedStyle(row,'::after').width)-1;
        line(x,start,0,joint-start);
        line(x,joint,width,0);
      }
      // Skip the triangle itself. The next stem starts below it.
      start = group ? joint : y+unit;
    }
    return {segments,length,visible};
  }

  // Siblings can share part of a long vertical line. Stop at the nearer
  // elbow rather than rewinding all the way to the parent label.
  function sharedLength(a,b) {
    let length = 0;
    for (let i=0; i<Math.min(a.length,b.length); i++) {
      const left = a[i], right = b[i];
      if (left.x !== right.x || left.y !== right.y || (left.dx === 0) !== (right.dx === 0)) break;
      length += Math.min(left.length,right.length);
      if (left.length !== right.length) break;
    }
    return length;
  }
  function draw(route, distance) {
    distance = Math.min(distance,route.visible);
    let d = '';
    for (const {x,y,dx,dy,length} of route.segments) {
      if (distance <= 0) break;
      const scale = Math.min(1,distance/length);
      d += 'M'+x+' '+y+'l'+dx*scale+' '+dy*scale;
      distance -= length;
    }
    stroke.setAttribute('d',d);
  }

  let destination = selection(), shown = destination, fraction = 1, frame;
  function finish() {
    cancelAnimationFrame(frame);
    tree.removeAttribute('data-tracing');
    svg.remove();
    shown = destination;
    fraction = 1;
  }
  function update() {
    const next = selection();
    if (next.at(-1) === destination.at(-1)) return;
    destination = next;
    cancelAnimationFrame(frame);
    if (!motion.matches || !tree.isConnected || tree.closest('[data-restoring],[data-resuming]') ||
        !tree.getClientRects().length || document.hidden) return finish();

    // Retarget from the lit tip on a second click, even during retraction.
    const previous = shown, extent = fraction;
    tree.setAttribute('data-tracing','');
    if (!svg.isConnected) tree.append(svg);
    const began = performance.now();
    let back, forward;
    function paint(now) {
      if (!motion.matches || !tree.isConnected || tree.hidden) return finish();
      const origin = svg.getBoundingClientRect();
      const old = route(previous,origin), incoming = route(next,origin);
      const end = Math.min(old.length*extent,old.visible);
      const junction = Math.min(end,sharedLength(old.segments,incoming.segments));
      const duration = pixels => pixels > 0 ? Math.min(245,85+8*Math.sqrt(pixels)) : 0;
      back ??= duration(end-junction);
      forward ??= duration(incoming.length-junction);
      const elapsed = Math.max(0,now-began);
      if (elapsed >= back+forward) return finish();
      const returning = elapsed < back;
      const t = returning ? elapsed/back : (elapsed-back)/forward;
      const path = returning ? old : incoming;
      const eased = t*t*(3-2*t);
      const distance = returning ? end-(end-junction)*eased : junction+(incoming.length-junction)*eased;
      draw(path,distance);
      shown = returning ? previous : next;
      fraction = path.length ? Math.min(distance,path.visible)/path.length : 0;
      frame = requestAnimationFrame(paint);
    }
    paint(began);
  }
  const observer = new MutationObserver(update);
  observer.observe(tree,{subtree:true,attributeFilter:['open','hidden','inert','class','aria-expanded']});
  return () => { observer.disconnect(); finish(); };
}
