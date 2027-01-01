// Follow a row without recentering the tree. A second wheel tick retargets
// the current motion. Native touch, trackpad and scrollbar input take over.
const movingTrees = new WeakMap();
// The left tree survives article swaps. Each expanded title owns its return
// point, measured from the visible top so changes further up do not shift it.
const treeReturns = new Map();
const outlineReturns = new Map();
const rowShifts = new WeakMap();
function stopTree(tree) {
  const move = movingTrees.get(tree);
  if (!move) return;
  cancelAnimationFrame(move.frame);
  movingTrees.delete(tree);
}
function moveTree(tree,top,{instant,growing,travelTime,wheel} = {}) {
  stopTree(tree);
  const from = tree.scrollTop;
  // An opening branch provides more scroll range with each frame. Let
  // the browser clamp each step instead of clamping to the closed height.
  const to = Math.max(0,growing ? top : Math.min(top,tree.scrollHeight-tree.clientHeight));
  if (instant || Math.abs(to-from)<2 || matchMedia('(prefers-reduced-motion:reduce)').matches) {
    tree.scrollTop = to;
    return;
  }
  const move = {to,at:from,wheel};
  movingTrees.set(tree,move);
  // Give a result the full scroll interval after its article has mounted.
  let start = travelTime ? undefined : performance.now();
  const duration = travelTime ?? (growing ? 125 : Math.min(160,85+Math.abs(to-from)*.45));
  function tick(now) {
    // A collapsing branch can shorten the scroll range faster than the
    // return animation. Keep going if the browser clamped the last frame.
    if (!tree.isConnected || (tree.scrollTop !== move.at &&
        Math.abs(tree.scrollTop - Math.min(move.at,tree.scrollHeight-tree.clientHeight))>1)) return stopTree(tree);
    start ??= now;
    const t = Math.min(1,Math.max(0,now-start)/duration);
    const ease = travelTime ? t*t*(3-2*t) : 1-(1-t)**3;
    tree.scrollTop = from+(to-from)*ease;
    move.at = tree.scrollTop;
    if (t < 1 || (growing && move.at < to-1 && now-start<220)) move.frame = requestAnimationFrame(tick);
    else movingTrees.delete(tree);
  }
  move.frame = requestAnimationFrame(tick);
}

function libraryWindow(tree) {
  const panel = getComputedStyle(tree).overflowY === 'visible' ? tree.closest('.side') : tree;
  const box = panel.getBoundingClientRect();
  const footer = panel !== tree && panel.querySelector('#statsToggle');
  const bottom = footer && getComputedStyle(footer).position === 'sticky'
    ? Math.min(box.bottom,footer.getBoundingClientRect().top) : box.bottom;
  return {panel,top:box.top,height:bottom-box.top};
}

// A sticky title moves independently of its branch. Use the branch itself
// for scroll targets, while painting the trace against the visible title.
function treeRowTop(row, rect = row.getBoundingClientRect()) {
  const branch = row.matches('.guide-row>a') ? row.parentElement.parentElement : row.parentElement;
  if (row.matches('summary') || (branch.hasAttribute('data-tall') && row.matches('.guide-row>a,.skill-branch>a'))) {
    return branch.getBoundingClientRect().top + branch.clientTop;
  }
  return rect.top - (rowShifts.get(row) || 0);
}

function outlineWindow(list) {
  const box = list.getBoundingClientRect(), head = list.querySelector('.outline-head');
  const top = getComputedStyle(head).position === 'sticky' ? head.getBoundingClientRect().bottom : box.top;
  return {panel:list,top,height:box.bottom-top};
}

// Count only the headings above this row. The same insets drive wheel
// stops, article tracking and explicit clicks on a branch.
function treeInset(row) {
  const guide = row.closest('.guide-branch[data-tall]');
  const group = row.closest('.sb-list .nav-topic');
  const children = row.closest('.rail-parts,.skill-links');
  let inset = 0;
  if (group && row !== group.firstElementChild) inset += group.firstElementChild.getBoundingClientRect().height;
  if (guide && !row.closest('.guide-row')) inset += guide.firstElementChild.getBoundingClientRect().height;
  if (children) inset += children.previousElementSibling.getBoundingClientRect().height;
  return inset;
}

// Keep each control in its original slot. The amount removed from a
// pinned row's padding is added to its bottom margin so siblings never jump.
function dockRow(row, distance, compact, shift = false) {
  const stuck = distance > .5;
  if (!stuck && !row.hasAttribute('data-stuck')) return;
  row.toggleAttribute('data-stuck',stuck);
  if (compact) {
    if (stuck) row.style.setProperty('--tuck',Math.min(1,distance/28).toFixed(3));
    else row.style.removeProperty('--tuck');
  }
  if (shift) {
    row.style.translate = stuck ? '0 '+distance+'px' : '';
    rowShifts.set(row,stuck ? distance : 0);
  }
}

function pinLibrary(tree,side) {
  function update() {
    if (!tree.clientHeight) return;
    for (const branch of tree.querySelectorAll('[data-tall]')) {
      const skill = branch.matches('.skill-branch');
      const row = skill ? branch.querySelector(':scope>a') : branch.firstElementChild;
      dockRow(branch,row.getBoundingClientRect().top-branch.getBoundingClientRect().top-branch.clientTop,skill);
    }
  }
  const observer = new ResizeObserver(entries => {
    if (tree.hidden || !tree.clientHeight) return;
    const {height} = libraryWindow(tree);
    const changed = entries.some(e=>e.target===tree || e.target===side)
      ? tree.querySelectorAll('[data-tall],.guide-branch:has(>.guide-row>[aria-expanded=true]),.skill-branch:has(>[aria-expanded=true]),.nav-topic[open]')
      : entries.map(e=>e.target);
    for (const branch of changed) {
      const topic = branch.matches('.nav-topic');
      const pin = topic ? branch.offsetHeight>height+1 && treeReturns.has(branch.firstElementChild)
        : branch.offsetHeight > branch.firstElementChild.offsetHeight+1;
      branch.toggleAttribute('data-tall',pin);
      if (!pin) dockRow(branch,0,true);
    }
    update();
  });
  observer.observe(tree);
  observer.observe(side);
  for (const branch of tree.querySelectorAll('.guide-branch,.skill-branch,.nav-topic')) observer.observe(branch);
  tree.addEventListener('scroll',update,{passive:true});
  side.addEventListener('scroll',update,{passive:true});
}

function pinOutline(list) {
  const head = list.querySelector('.outline-head');
  const summaries = [...list.querySelectorAll('.nav-topic>summary')];
  const panels = [...list.querySelectorAll('.rail-parts')];
  function update() {
    if (!list.clientHeight) return;
    const {top} = outlineWindow(list);
    const cap = top-list.getBoundingClientRect().top-parseFloat(getComputedStyle(list).paddingTop);
    list.style.setProperty('--outline-cap',cap+'px');
    for (const summary of summaries) {
      dockRow(summary,summary.getBoundingClientRect().top-treeRowTop(summary),false);
    }
    // Each outline entry is a button, link and sibling list. Move the two
    // controls as one and release them at the bottom of their own list.
    for (const panel of panels) {
      const owner = panel.previousElementSibling;
      if (panel.hidden && !owner.hasAttribute('data-stuck')) continue;
      const box = panel.getBoundingClientRect(), edge = top+treeInset(owner);
      const shift = box.bottom > edge && box.height && !panel.hidden
        ? Math.max(0,Math.min(box.height,edge-treeRowTop(owner))) : 0;
      dockRow(owner,shift,true,true);
      dockRow(owner.previousElementSibling,shift,true,true);
    }
  }
  const observer = new ResizeObserver(update);
  for (const node of [list,head,...summaries.map(row=>row.parentElement),...panels]) observer.observe(node);
  list.addEventListener('scroll',update,{passive:true});
  update();
  return () => {
    list.removeEventListener('scroll',update);
    observer.disconnect();
    outlineReturns.clear();
  };
}

// Only discrete mouse wheel ticks step between actual row tops. Preserve
// fractional deltas, page scrolling, horizontal gestures and browser zoom.
function stepTree(tree,event) {
  const mode = event.deltaMode, delta = event.deltaY, size = Math.abs(delta);
  const coarse = mode === WheelEvent.DOM_DELTA_LINE ||
    (mode === WheelEvent.DOM_DELTA_PIXEL && size >= 100 && (size%100 === 0 || size%120 === 0));
  if (!coarse || !delta || event.deltaX || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      !event.cancelable || event.defaultPrevented || tree.scrollHeight <= tree.clientHeight ||
      getComputedStyle(tree).overflowY === 'visible') return stopTree(tree);
  event.preventDefault();
  const dir = Math.sign(delta), move = movingTrees.get(tree);
  // Accumulate rapid wheel ticks, but take over a follow animation at
  // the row the reader can see, even when moving in the same direction.
  const start = move?.wheel && (move.to-tree.scrollTop)*dir>0 ? move.to : tree.scrollTop;
  const head = tree.querySelector('.outline-head');
  const edge = head && getComputedStyle(head).position === 'sticky'
    ? head.getBoundingClientRect().bottom : tree.getBoundingClientRect().top;
  // Measuring a link inside closed <details> can force skipped content
  // to report a real box, creating phantom stops over the following topic.
  const rows = tree.querySelectorAll('summary, :is(a,.jump-label):not(details:not([open]) *,[hidden] *,[inert] *)');
  let count = mode === WheelEvent.DOM_DELTA_LINE ? 1 : size/(size%120 === 0 ? 120 : 100);
  for (let i=dir>0 ? 0 : rows.length-1; i>=0 && i<rows.length; i+=dir) {
    const rect = rows[i].getBoundingClientRect();
    if (!rect.height) continue;
    const top = tree.scrollTop+treeRowTop(rows[i],rect)-edge-treeInset(rows[i]);
    if ((top-start)*dir > 1 && --count === 0) return moveTree(tree,top,{wheel:true});
  }
  moveTree(tree,dir>0 ? tree.scrollHeight : 0,{wheel:true});
}

// Fit modest overruns within the line. Long translations can still be
// read at normal height by hovering or focusing without moving the row.
function fitTreeLabels(tree) {
  const observer = new ResizeObserver(changes => {
    const labels = new Set(changes.filter(change => change.contentRect.width)
      .map(change => change.target.closest('.tree-label')));
    const widths = [...labels].map(label => [label,label.clientWidth,label.firstChild.offsetWidth]);
    for (const [label,space,width] of widths) {
      if (!space || !width) continue;
      const fit = Math.max(.83,Math.min(1,space/width));
      const overflow = Math.ceil(width*fit-space);
      if (fit < 1) label.style.setProperty('--fit',fit);
      else label.style.removeProperty('--fit');
      label.toggleAttribute('data-long',overflow > 1);
      if (overflow > 1) {
        label.style.setProperty('--pan',-overflow+'px');
        label.style.setProperty('--read-time',Math.max(350,overflow*11)+'ms');
      }
    }
  });
  for (const label of tree.querySelectorAll('.tree-label')) {
    observer.observe(label);
    observer.observe(label.firstChild);
  }
  return observer;
}

// The CSS connectors stay in charge at rest. While the selection moves,
// trace just the lit portion over the same joints in the scrolling tree.
function traceTree(tree) {
  const labels = fitTreeLabels(tree);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const stroke = document.createElementNS(svg.namespaceURI,'path');
  svg.classList.add('tree-trace');
  svg.setAttribute('aria-hidden','true');
  // A single endpoint travels with the trace, then rests on the row.
  // The static marker inherits the branch width across breakpoints.
  const tip = document.createElementNS(svg.namespaceURI,'circle');
  tip.setAttribute('r','3.25');
  svg.append(stroke,tip);
  const marker = document.createElement('i');
  marker.className = 'tree-end';
  marker.setAttribute('aria-hidden','true');
  function mark(rows) {
    const last = rows.at(-1);
    if (!last) marker.remove();
    else if (marker.parentNode !== last) last.append(marker);
  }

  // Keep the actual rows, not their screen positions. A sibling can expand
  // above the old destination while a guide is changing.
  function selection() {
    const rows = [];
    // A closed mobile drawer makes the whole sidebar inert. Keep its
    // endpoint ready, skipping only branches folded inside this tree.
    let row = [...tree.querySelectorAll('a.on,a.part-current')].reverse().find(a =>
      !tree.contains(a.closest('[hidden],[inert],details:not([open])')) && a.getClientRects().length);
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
    // CSS paints each branch and the SVG on their own pixel boundaries.
    // Rounding their difference instead can shift a shared stem by a pixel.
    const scale = window.devicePixelRatio || 1;
    const snap = value => Math.round(value*scale)/scale;
    const left = snap(origin.left), baseline = snap(origin.top);
    let start = top ? snap(top.top + top.height/2 + unit) - baseline : null;
    for (const [index,row] of rows.entries()) {
      const box = row.getBoundingClientRect();
      if (!box.height) break;
      // Clip the tip against unfolding containers, so a closing list
      // cannot draw its old stroke across the following sibling.
      const panel = row.closest('.skill-links,.guide-jumps,.rail-parts');
      if (panel) bottom = Math.min(bottom,panel.getBoundingClientRect().bottom-origin.top);
      const css = getComputedStyle(row);
      const x = snap(box.left)-left+1;
      const y = snap(box.top+parseFloat(css.paddingTop)+parseFloat(css.lineHeight)/2)-baseline;
      const group = rows[index+1] && row.nextElementSibling?.matches('.jump-children');
      const joint = group ? snap(box.bottom)-baseline-1 : y;
      if (start !== null) {
        if (joint > bottom) visible = Math.min(visible,length+Math.max(0,bottom-start));
        const width = group ? snap(rows[index+1].getBoundingClientRect().left)-snap(box.left) :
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
    let d = '', tipX, tipY;
    for (const {x,y,dx,dy,length} of route.segments) {
      if (distance <= 0) break;
      const scale = Math.min(1,distance/length);
      d += 'M'+x+' '+y+'l'+dx*scale+' '+dy*scale;
      tipX = x + dx*scale;
      tipY = y + dy*scale;
      distance -= length;
    }
    tip.style.visibility = d ? 'visible' : 'hidden';
    if (d) {
      tip.setAttribute('cx',tipX);
      tip.setAttribute('cy',tipY);
    }
    stroke.setAttribute('d',d);
  }

  let destination = selection(), shown = destination, reach = Infinity, frame;
  mark(destination);
  function finish() {
    cancelAnimationFrame(frame);
    tree.removeAttribute('data-tracing');
    svg.remove();
    shown = destination;
    reach = Infinity;
  }
  function update() {
    const next = selection();
    if (next.at(-1) === destination.at(-1)) return;
    destination = next;
    mark(next);
    cancelAnimationFrame(frame);
    if (!motion.matches || !tree.isConnected || tree.closest('[data-restoring],[data-resuming]') ||
        !tree.getClientRects().length || document.hidden) return finish();

    // Retarget from the lit tip on a second click, even during retraction.
    // Track pixels already drawn. A panel unfolding above the old leaf
    // can lengthen its stem, but must not pull a retracting tip forward.
    const previous = shown;
    let extent = reach;
    if (!svg.isConnected) {
      tree.setAttribute('data-tracing','');
      tree.append(svg);
    }
    const began = performance.now();
    let back, forward;
    function paint(now) {
      if (!motion.matches || !tree.isConnected || tree.hidden) return finish();
      const origin = svg.getBoundingClientRect();
      const old = route(previous,origin), incoming = route(next,origin);
      const end = Math.min(extent,old.length,old.visible);
      extent = end;
      const junction = Math.min(end,sharedLength(old.segments,incoming.segments));
      const duration = pixels => pixels > 0 ? Math.min(148,34+8*Math.sqrt(pixels)) : 0;
      back ??= duration(end-junction);
      forward ??= duration(incoming.length-junction);
      const elapsed = Math.max(0,now-began);
      if (elapsed >= back+forward) return finish();
      const returning = elapsed < back;
      const t = returning ? elapsed/back : (elapsed-back)/forward;
      const path = returning ? old : incoming;
      const eased = returning ? t*(1.12-.12*t) : 1-(1-t)**2;
      const distance = returning ? end-(end-junction)*eased : junction+(incoming.length-junction)*eased;
      draw(path,distance);
      shown = returning ? previous : next;
      reach = Math.min(distance,path.visible);
      frame = requestAnimationFrame(paint);
    }
    paint(began);
  }
  const controls = new AbortController();
  const {signal} = controls;
  tree.addEventListener('wheel',event => stepTree(tree,event),{passive:false,signal});
  for (const type of ['pointerdown','touchstart','keydown']) {
    tree.addEventListener(type,() => stopTree(tree),{passive:true,signal});
  }
  const observer = new MutationObserver(update);
  observer.observe(tree,{subtree:true,attributeFilter:['open','hidden','inert','class','aria-expanded']});
  return () => { controls.abort(); stopTree(tree); observer.disconnect(); labels.disconnect(); finish(); marker.remove(); };
}
