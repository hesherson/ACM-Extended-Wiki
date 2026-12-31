// Preserve the reader's exact words without splitting text nodes, glossary
// links or the spans the translation and abbreviation passes depend on.
function wikiSnippets({save,remove,find}) {
  const root = document.documentElement;
  const tr = text => WikiLanguage.text(text);
  const name = 'wiki-snippet';
  const supports = !!window.Highlight && !!CSS.highlights;
  const ignore = 'button,input,textarea,select,script,style,svg,[aria-hidden=true],[contenteditable],.lesson-tail,footer';
  const scopes = '.lesson-step,.drug[id],.item-slot[id],.gitem[id],main';
  const scopeFor = node => (node.nodeType === 1 ? node : node.parentElement).closest(scopes);
  const layer = document.createElement('div');
  layer.className = 'snippet-boxes';
  layer.setAttribute('aria-hidden','true');
  const menu = document.createElement('div');
  menu.className = 'snippet-menu';
  menu.translate = false;
  menu.hidden = true;
  menu.innerHTML = '<button type="button" class="snippet-save"></button><button type="button" class="snippet-copy"></button>';
  const [toggle,copy] = menu.children;
  document.body.append(layer,menu);
  let main, file, current, frame;
  const marks = new Map();

  // The surrounding text keeps a selection anchored after an insertion,
  // even if several lines of the same section contain identical words.
  function indexed(scope) {
    const walker = document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
    let text = '';
    const nodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.length || node.parentElement.closest(ignore)) continue;
      nodes.push({node,start:text.length});
      text += node.data;
    }
    return {text,nodes};
  }
  function locate({text,start=0,prefix='',suffix=''},source) {
    if (!text) return;
    let pos = -1, best = -1;
    for (let i = source.text.indexOf(text); i >= 0; i = source.text.indexOf(text,i+1)) {
      let before = 0, after = 0;
      while (before < prefix.length && prefix.at(-1-before) === source.text[i-1-before]) before++;
      while (after < suffix.length && suffix[after] === source.text[i+text.length+after]) after++;
      const score = before + after + 1/(1+Math.abs(start-i));
      if (score > best) { best = score; pos = i; }
      if (score === prefix.length+suffix.length+1) break;
    }
    if (pos < 0) return;
    const end = pos+text.length;
    const a = source.nodes.find(n=>n.start+n.node.length>pos);
    const b = source.nodes.find(n=>n.start+n.node.length>=end);
    const range = document.createRange();
    range.setStart(a.node,pos-a.start);
    range.setEnd(b.node,end-b.start);
    // Element rects include the entire width and height of any intervening
    // list item. Use the text fragments to keep outlines snug on every line.
    const parts = a===b ? [range] : source.nodes.slice(source.nodes.indexOf(a),source.nodes.indexOf(b)+1).map(entry=>{
      const part = document.createRange();
      part.setStart(entry.node,entry===a ? pos-a.start : 0);
      part.setEnd(entry.node,entry===b ? end-b.start : entry.node.length);
      return part;
    });
    return {range,parts};
  }
  function selection() {
    const s = window.getSelection();
    if (!s?.rangeCount || s.isCollapsed || !main?.contains(s.anchorNode) || !main.contains(s.focusNode)) return;
    const range = s.getRangeAt(0);
    const parent = range.commonAncestorContainer;
    if ((parent.nodeType === 1 ? parent : parent.parentElement).closest(ignore)) return;
    return range;
  }
  function describe(range) {
    const scope = scopeFor(range.commonAncestorContainer);
    if (!scope) return;
    const {text,nodes} = indexed(scope);
    const first = nodes.find(n=>range.intersectsNode(n.node));
    const last = nodes.findLast(n=>range.intersectsNode(n.node));
    if (!first || !last) return;
    const start = first.start + (range.startContainer===first.node ? range.startOffset : 0);
    const end = last.start + (range.endContainer===last.node ? range.endOffset : last.node.length);
    const quote = text.slice(start,end);
    if (!quote.trim()) return;
    const id = scope.id || scope.querySelector('.sec-head :is(h2,h3)[id]')?.id;
    let anchor = id === main.id ? '' : id;
    if (scope.matches('.lesson-step')) {
      for (const h of scope.querySelectorAll(':is(h2,h3,h4,h5,.skill-phase,dt,summary)[id]')) {
        if (!h.contains(first.node) && (h.compareDocumentPosition(first.node) & Node.DOCUMENT_POSITION_PRECEDING)) break;
        anchor = h.id;
      }
    } else if (scope.matches('.drug.is-infusing')) {
      // The infusion effect lives below the panel, in the shared notes.
      anchor = scope.querySelector('.med-infusion[id]')?.id || id;
    }
    const snippet = {id:crypto.randomUUID(),language:root.lang,scope:id,text:quote,start,
      prefix:text.slice(Math.max(0,start-48),start),suffix:text.slice(end,end+48)};
    const label = (getSelection().toString().trim() || quote.trim()).replace(/\s+/g,' ');
    return {href:file+(anchor?'#'+anchor:''),label,snippet};
  }

  function clearMenu() {
    current = null;
    menu.hidden = true;
  }
  function show(range,point,focus=false,item) {
    const match = item || [...marks.values()].find(m=>
      range.isPointInRange(m.range.startContainer,m.range.startOffset) &&
      range.isPointInRange(m.range.endContainer,m.range.endOffset) &&
      range.toString()===m.range.toString())?.item;
    current = {range:range.cloneRange(),match,scroll:scrollY};
    toggle.textContent = tr(match?'Remove highlight':'Save highlight');
    copy.textContent = tr('Copy');
    copy.hidden = !point && !focus;
    menu.hidden = false;
    const rect = range.getBoundingClientRect();
    const x = point?.x ?? rect.left+rect.width/2-menu.offsetWidth/2;
    const y = point?.y ?? rect.bottom;
    const top = y+menu.offsetHeight+16<innerHeight ? y+8 : (point?.y ?? rect.top)-menu.offsetHeight-8;
    menu.style.left = Math.max(8,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';
    menu.style.top = Math.max(8,Math.min(top,innerHeight-menu.offsetHeight-8))+'px';
    if (focus) toggle.focus({preventScroll:true});
  }
  menu.addEventListener('mousedown',event=>event.preventDefault());
  toggle.addEventListener('click',()=>{
    if (!current) return;
    const {match,range} = current;
    clearMenu();
    if (match) remove(match);
    else {
      const item = describe(range);
      if (item) save(item);
    }
    getSelection().removeAllRanges();
  });
  copy.addEventListener('click',async()=>{
    if (!current) return;
    const {match,range} = current;
    clearMenu();
    try { await navigator.clipboard.writeText(match?.label || range.toString()); }
    catch { document.execCommand('copy'); }
  });

  // A Range can give several overlapping rectangles per line for nested
  // formatting. Combine adjacent fragments and outline each visible line.
  function draw() {
    frame = 0;
    layer.replaceChildren();
    const finder = root.classList.contains('finder');
    if (supports && !finder) return;
    // Include the 1px border in the bounds, leaving 3px at each end and
    // 2px above and below the text. The fallback tint needs no padding.
    const x = finder ? 4 : 0, y = finder ? 3 : 0;
    const lines = [];
    for (const {parts} of marks.values()) {
      for (const part of parts) for (const r of part.getClientRects()) {
        if (!r.width || !r.height || r.bottom<0 || r.top>innerHeight) continue;
        const left = r.left-x, right = r.right+x, top = r.top-y, bottom = r.bottom+y;
        const line = lines.findLast(l=>Math.abs(l.top-top)<6 && left<=l.right && right>=l.left);
        if (line) {
          line.left = Math.min(line.left,left);
          line.right = Math.max(line.right,right);
          line.top = Math.min(line.top,top);
          line.bottom = Math.max(line.bottom,bottom);
        } else lines.push({left,right,top,bottom});
      }
    }
    // On tight wraps, share the gap and leave one clear pixel between edges.
    lines.sort((a,b)=>a.top-b.top);
    for (const [i,line] of lines.entries()) {
      for (let j=i+1; finder && j<lines.length; j++) {
        const next = lines[j];
        if (next.top>=line.bottom+1) break;
        if (next.left>=line.right || next.right<=line.left) continue;
        const middle = (line.bottom+next.top)/2;
        line.bottom = middle-.5;
        next.top = middle+.5;
      }
      const {left,right,top,bottom} = line;
      const box = document.createElement('i');
      box.style.cssText = 'left:'+left+'px;top:'+top+'px;width:'+(right-left)+'px;height:'+(bottom-top)+'px';
      layer.append(box);
    }
  }
  function schedule() {
    if (!frame && (layer.childElementCount || (marks.size && (!supports || root.classList.contains('finder')))))
      frame = requestAnimationFrame(draw);
  }
  function refresh() {
    const cache = new Map();
    marks.clear();
    if (main) for (const item of find()) {
      const s = item.snippet;
      if (!s || s.language !== root.lang || item.href.split('#')[0] !== file) continue;
      const anchor = document.getElementById(s.scope);
      if (!main.contains(anchor)) continue;
      const scope = scopeFor(anchor);
      if (!cache.has(scope)) cache.set(scope,indexed(scope));
      const mark = locate(s,cache.get(scope));
      if (mark) marks.set(s.id,{...mark,item});
    }
    if (supports) {
      if (marks.size) CSS.highlights.set(name,new Highlight(...[...marks.values()].map(m=>m.range)));
      else CSS.highlights.delete(name);
    }
    schedule();
  }
  function reveal(item) {
    refresh();
    const range = marks.get(item.snippet?.id)?.range;
    if (!range) return false;
    for (let el=range.startContainer.parentElement; el && el!==main; el=el.parentElement) {
      if (el.matches('details')) el.open = true;
    }
    requestAnimationFrame(()=>{
      const rect = range.getBoundingClientRect();
      if (!rect.height || !main?.contains(range.startContainer)) return;
      window.scrollBy({top:rect.top-Math.max(128,(innerHeight-rect.height)/2),
        behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
      schedule();
    });
    return true;
  }
  function mount(view) {
    main = document.getElementById('mainContent');
    file = view.slug+'.html';
    let touch = false;
    view.listen(document,'pointerdown',event=>{
      if (menu.contains(event.target)) return;
      touch = event.pointerType==='touch';
      clearMenu();
    },true);
    view.listen(document,'selectionchange',()=>{
      if (menu.contains(document.activeElement)) return;
      const range = selection();
      // A right click on saved text can collapse the browser selection
      // after the context menu has opened. Keep its Remove action available.
      if (!range) {
        if (!current?.match) clearMenu();
      } else if (touch && range.toString().trim()) show(range);
    });
    view.listen(main,'contextmenu',event=>{
      if (event.defaultPrevented || event.shiftKey || event.target.closest(ignore)) return;
      const point = {x:event.clientX,y:event.clientY};
      const hit = range=>[...range.getClientRects()].some(r=>r.left<=point.x && r.right>=point.x && r.top<=point.y && r.bottom>=point.y);
      const range = selection();
      const match = !range && [...marks.values()].find(m=>m.parts.some(hit));
      if (!match && (!range || !hit(range) || !range.toString().trim())) return;
      event.preventDefault();
      show(range || match.range,point,false,match?.item);
    });
    view.listen(document,'keydown',event=>{
      if (event.key==='Escape') return clearMenu();
      if (event.key!=='ContextMenu' && !(event.shiftKey && event.key==='F10')) return;
      const range = selection();
      if (!range || !range.toString().trim()) return;
      event.preventDefault();
      show(range,null,true);
    });
    view.listen(window,'scroll',()=>{
      if (current && current.scroll!==scrollY) clearMenu();
      schedule();
    },{passive:true,capture:true});
    view.listen(window,'blur',clearMenu);
    for (const event of ['resize','hashchange']) view.listen(window,event,()=>{clearMenu();schedule();});
    view.listen(window,'wiki-language-change',()=>{clearMenu();refresh();});
    view.listen(document,'toggle',schedule,true);
    view.listen(main,'animationend',schedule);
    new view.ResizeObserver(schedule).observe(main);
    new view.MutationObserver(schedule).observe(root,{attributeFilter:['class']});
    view.afterMount(refresh);
    view.cleanup(()=>{
      clearMenu();
      main = null;
      marks.clear();
      if (supports) CSS.highlights.delete(name);
      layer.replaceChildren();
      cancelAnimationFrame(frame);
      frame = 0;
    });
  }
  return {mount,refresh,reveal};
}
