// Stats for Nerds owns a single read only source workspace across guide changes.
const WikiCode = (() => {
  'use strict';
  const topics = /*CODE_TOPICS*/{};
  const revision = /*CODE_REVISION*/'';
  const tr = text => WikiLanguage.text(text);
  const icon = d=>'<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
  const glyph = icon('M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16');
  let pending, slug;
  function sources() {
    if (window.ACMESources) return Promise.resolve(window.ACMESources);
    if (!pending) {
      pending = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = 'game-sources.js' + (location.protocol==='file:' ? '' : '?v='+revision);
        script.onload = () => window.ACMESources ? resolve(window.ACMESources) : reject();
        script.onerror = () => reject();
        document.head.append(script);
      }).catch(()=>{ pending = null; });
    }
    return pending;
  }
  function shortcut(key, sidebar = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = sidebar ? 'browse-code' : 'view-code';
    button.dataset.sourceTopic = key;
    button.setAttribute('aria-haspopup','dialog');
    button.innerHTML = glyph+'<span>'+(sidebar ? 'Source Code Explorer' : 'View code')+'</span>';
    return button;
  }
  document.querySelector('.side .shortcuts')?.append(shortcut('',true));
  function mount(view,main) {
    slug = view.slug;
    const index = topics[slug] || {};
    for (const key of Object.keys(index)) {
      const target = document.getElementById(key);
      if (!target || !main.contains(target)) continue;
      const host = target.closest('.sec-head') || target.querySelector('.item-links,.med-identity');
      if (!host || host.querySelector('.view-code')) continue;
      const button = shortcut(key);
      host.insertBefore(button,host.querySelector(':scope > .reader-save'));
    }
    view.cleanup(()=>{ if (viewer.open) viewer.close(); });
  }
  function setting(button,key) {
    const info = button.closest('#opt-browser').querySelector('.opt-info');
    info.querySelector('.view-code')?.remove();
    if (topics.settings?.[key]) info.append(shortcut(key));
  }
  function context(button) {
    const section = button.closest('.lesson-step') || document.querySelector('.lesson-step:not([hidden])');
    const key = button.dataset.sourceTopic || button.closest('.drug,.item-slot')?.id ||
      section?.querySelector('.sec-head :is(h2,h3)[id]')?.id;
    const refs = [];
    const add = ([path,line,label])=>{
      if (!refs.some(r=>r[0]===path && r[1]===line)) refs.push([path,line,tr(label)]);
    };
    if (button.dataset.codePath) add([button.dataset.codePath,+button.dataset.codeLine||1,button.closest('.nerd-code')?.querySelector('summary')?.textContent || button.textContent.trim()]);
    for (const ref of topics[slug]?.[key] || []) add(ref);
    if (section && !topics[slug]?.[key]) {
      for (const b of section.querySelectorAll('[data-code-path]')) {
        const title = b.closest('.nerd-code')?.querySelector('summary')?.textContent || b.textContent;
        add([b.dataset.codePath,+b.dataset.codeLine||1,title.trim()]);
      }
    }
    return refs;
  }
  const viewer = document.createElement('dialog');
  viewer.id = 'codeView';
  viewer.className = 'code-view';
  viewer.translate = false;
  viewer.setAttribute('aria-labelledby', 'codeName');
  const button = (key,label,path,caption=false) =>
    '<button type="button" data-code-'+key+' data-label="'+label+'">'+icon(path)+
    (caption ? '<span></span>' : '')+'</button>';
  viewer.innerHTML =
    '<header>'+button('files','Files','M2 6h8l2 2h10v12H2zM2 6V4h7l2 2',true)+
    '<div class="code-title" dir="ltr"><strong id="codeName"></strong><div class="code-path"></div></div>'+
    button('back','Back','M11 5l-7 7 7 7M4 12h16')+button('forward','Forward','M13 5l7 7-7 7M20 12H4')+
    button('copy','Copy file','M9 9h11v12H9zM15 6V3H4v12h2')+
    button('close','Close','M5 5l14 14M19 5L5 19')+'</header>'+
    '<aside id="codeFiles" class="code-browser" hidden>'+
      '<div class="code-filter"><input type="text" data-code-filter data-label="Search files and code" autocomplete="off" spellcheck="false">'+
        button('reset','Close','M6 6l12 12M6 18L18 6')+'</div>' +
      '<div class="code-related"></div><div class="code-results" hidden></div>'+
      '<div class="code-tree"><h3 data-text="All files"></h3></div></aside>'+
    '<section class="code-editor">'+
      '<div class="code-tools" role="search">'+
        '<label><input type="search" data-label="Find in file" autocomplete="off" spellcheck="false">'+
        '<output aria-live="polite"></output></label>'+
        button('prev','Previous match','M5 15l7-7 7 7')+button('next','Next match','M5 9l7 7 7-7')+
        button('wrap','Wrap','M3 6h18M3 12h14a3 3 0 0 1 0 6h-5m3-3-3 3 3 3M3 18h4',true)+'</div>'+
      '<div class="code-status" role="status"></div>'+
      '<pre dir="ltr" tabindex="0" data-label="Source code"><code></code></pre>'+
      '<div class="code-foot"><button type="button" data-code-check></button>'+
        '<span class="code-format"></span><button type="button" data-code-origin data-label="Jump to reference">'+icon('M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-7 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0')+'</button>'+
        '<label><span data-text="Line"></span><input type="number" min="1" inputmode="numeric" data-code-line-input data-label="Go to line"><span class="line-count"></span></label>'+
      '</div><div class="code-diagnostics" hidden></div></section>';
  document.body.append(viewer);
  const get = selector => viewer.querySelector(selector);
  const input = get('input[type=search]'), result = get('output'), status = get('.code-status');
  const prev = get('[data-code-prev]'), next = get('[data-code-next]'), wrap = get('[data-code-wrap]');
  const pane = get('pre'), code = get('code'), lineInput = get('[data-code-line-input]');
  const back = get('[data-code-back]'), forward = get('[data-code-forward]'), copy = get('[data-code-copy]');
  const check = get('[data-code-check]'), diagnostics = get('.code-diagnostics');
  const explorer = sourceExplorer(viewer, navigate, tr, topics);
  wrap.setAttribute('aria-pressed','false');
  get('[data-code-files]').setAttribute('aria-controls','codeFiles');
  function localize() {
    for (const el of viewer.querySelectorAll('[data-label]')) {
      const text = tr(el.dataset.label);
      el.setAttribute('aria-label',text);
      if (el.matches('input:not([type=number])')) el.placeholder = text;
      else el.title = text;
      const label = el.querySelector('span');
      if (label) label.textContent = text;
    }
    for (const el of viewer.querySelectorAll('[data-text]')) el.textContent = tr(el.dataset.text);
    get('.code-browser').setAttribute('aria-label',tr('Files'));
    get('.code-tools').setAttribute('aria-label',tr('Find in file'));
  }
  let serial = 0, matches = [], position = 0, selected, lines = [], tokens, current;
  let history = [], cursor = -1, copied;
  // Rebuild only the selected line for a search hit. It may cross several
  // tokens. Never inject game text as markup or add line numbers to a copy.
  function paint(row, at = -1) {
    const index = +row.dataset.line-1, text = lines[index];
    const frag = document.createDocumentFragment();
    let offset = 0;
    function token(end,kind) {
      if (offset>=end) return;
      const part = text.slice(offset,end);
      offset = end;
      if (!kind) return frag.append(part);
      const el = document.createElement(kind==='hit' ? 'mark' : 'span');
      el.textContent = part;
      el.className = 'tok-'+kind;
      if (kind==='function') {
        const target = explorer.lookup(part);
        if (target) {
          el.dataset.definition = target;
          el.title = tr('Open file')+' · '+target.split('/').pop();
          el.setAttribute('role','link');
          el.tabIndex = 0;
        }
      }
      frag.append(el);
    }
    for (const [start,end,kind] of tokens[index]||[]) {
      if (at>=offset && at<end) {
        token(Math.min(start,at));
        token(at,kind);
        token(at+input.value.length,'hit');
      }
      token(start);
      token(end,kind);
    }
    if (at>=offset) {token(at);token(at+input.value.length,'hit');}
    token(text.length);
    row.replaceChildren(frag);
  }
  const color = new IntersectionObserver(entries=>{
    for (const entry of entries) if (entry.isIntersecting && entry.target.parentNode===code) {
      color.unobserve(entry.target);
      if (entry.target!==selected) paint(entry.target);
    }
  },{root:pane,rootMargin:'350px 0px'});
  function clear() {
    if (selected) {
      selected.classList.remove('current');
      if (selected.querySelector('mark')) paint(selected);
      selected = null;
    }
  }
  function show(line, at=-1, scroll=true) {
    clear();
    selected = code.children[line];
    if (!selected) return;
    selected.classList.add('current');
    lineInput.value = line+1;
    color.unobserve(selected);
    paint(selected,at);
    if (!scroll) return;
    if (at !== -1) {
      selected.querySelector('mark')?.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    } else {
      pane.scrollLeft = 0;
      pane.scrollTop = selected.offsetTop - pane.clientHeight / 3;
    }
  }
  function move(step) {
    if (!matches.length) return;
    position = (position + step + matches.length) % matches.length;
    result.textContent = (position + 1) + ' / ' + matches.length;
    show(...matches[position]);
  }
  function search() {
    const query = input.value.toLowerCase();
    matches = [];
    position = 0;
    if (query) {
      lines.forEach((line,i)=>{
        const lower = line.toLowerCase();
        for (let at=lower.indexOf(query); at>=0; at=lower.indexOf(query,at+query.length)) matches.push([i,at]);
      });
    }
    prev.disabled = next.disabled = !matches.length;
    if (matches.length) return move(0);
    clear();
    result.textContent = query ? tr('No matches') : '';
    if (!query && lines.length) show(current.start-1);
  }
  function lint(path,issues) {
    const supported = /\.(sqf|hpp|cpp|inc|ext|cfg)$/i.test(path);
    diagnostics.hidden = true;
    diagnostics.replaceChildren();
    check.hidden = !supported;
    check.title = tr('Check brackets, comments and quotes');
    check.setAttribute('aria-expanded','false');
    if (!supported) return;
    check.classList.toggle('has-issues',!!issues.length);
    check.textContent = issues.length ? tr('Checks')+' · '+issues.length : tr('No issues found');
    diagnostics.append(document.createTextNode(check.title));
    if (!issues.length) {
      const ok = document.createElement('strong');
      ok.textContent = tr('No issues found');
      diagnostics.append(ok);
    }
    for (const issue of issues) {
      const link = document.createElement('button');
      link.textContent = tr('Line')+' '+issue.line+' · '+issue.message;
      link.onclick = ()=>{ check.click(); jump(issue.line); };
      diagnostics.append(link);
      code.children[issue.line-1]?.classList.add('issue');
    }
  }
  function display(entry) {
    current = entry;
    const path = entry.path, slash = path.lastIndexOf('/');
    const text = window.ACMESources[path].replace(/\r\n?/g,'\n');
    color.disconnect();
    selected = null;
    get('#codeName').textContent = path.slice(slash+1);
    get('.code-path').textContent = path.slice(0,slash+1);
    get('.code-title').title = path;
    get('.code-format').textContent = path.split('.').pop().toUpperCase();
    explorer.setCurrent(entry);
    copy.classList.remove('copied');
    copy.title = tr('Copy file');
    copy.setAttribute('aria-label',copy.title);
    back.disabled = !cursor;
    forward.disabled = cursor+1>=history.length;
    status.hidden = true;
    pane.hidden = false;
    const syntax = WikiSourceSyntax.scan(path,text);
    tokens = syntax.tokens;
    lines = text.match(/[^\n]*\n|[^\n]+$/g) || [''];
    const fragment = document.createDocumentFragment();
    lines.forEach((line,i)=>{
      const row = document.createElement('span');
      row.dataset.line = i+1;
      row.textContent = line;
      fragment.append(row);
      // Keep large config files searchable and selectable in full without
      // creating tens of thousands of syntax spans outside the viewport.
      if (lines.length>380) color.observe(row);
      else paint(row);
    });
    code.style.setProperty('--digits',String(lines.length).length);
    code.replaceChildren(fragment);
    lint(path,syntax.issues);
    lineInput.max = lines.length;
    get('.line-count').textContent = '/ '+lines.length;
    entry.start = Math.max(1,Math.min(entry.start || 1, lines.length));
    input.value = entry.query || '';
    search();
    if (entry.position && entry.position<matches.length) move(entry.position);
    if (entry.line && !input.value) show(entry.line-1);
    if (entry.top!=null) { pane.scrollTop = entry.top; pane.scrollLeft = entry.left; }
  }
  function remember() {
    if (current) Object.assign(current,{top:pane.scrollTop,left:pane.scrollLeft,
      query:input.value,position,line:+lineInput.value});
  }
  function navigate(path,start,refs=current?.refs) {
    if (!window.ACMESources || !Object.hasOwn(window.ACMESources,path)) return;
    remember();
    history.splice(++cursor,Infinity,{path,start,refs});
    display(history[cursor]);
  }
  function travel(step) {
    if (!history[cursor+step]) return;
    remember();
    cursor += step;
    display(history[cursor]);
  }
  function jump(line) {
    if (!lines.length) return;
    input.value = '';
    result.textContent = '';
    matches = [];
    prev.disabled = next.disabled = true;
    show(Math.max(0,Math.min(lines.length-1,Math.floor(line||1)-1)));
  }
  async function open(button) {
    const token = ++serial;
    const refs = context(button);
    const browse = !refs.length;
    localize();
    history = [];
    cursor = -1;
    current = null;
    get('#codeName').textContent = tr('Source code');
    get('.code-path').textContent = '';
    status.textContent = '';
    status.hidden = false;
    pane.hidden = true;
    viewer.classList.add('pending');
    if (!viewer.open) viewer.showModal();
    const files = await sources();
    if (!viewer.open || token!==serial) return;
    if (!files || (!browse && !Object.hasOwn(files,refs[0][0]))) {
      status.textContent = tr('Source unavailable');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = tr('Try again');
      retry.onclick = ()=>open(button);
      status.append(retry);
      return;
    }
    viewer.classList.remove('pending');
    explorer.open(files,browse);
    const [path,line] = refs[0] || ['README.md',1];
    navigate(path,line,refs);
    if (browse && matchMedia('(pointer:fine)').matches) get('[data-code-filter]').focus();
    else get('[data-code-close]').focus({preventScroll:true});
  }
  function definition(event) {
    const link = event.target.closest('[data-definition]');
    if (!link) return;
    const keyboard = event.type==='keydown';
    event.preventDefault();
    navigate(link.dataset.definition,1);
    if (keyboard) pane.focus({preventScroll:true});
  }
  code.addEventListener('click',definition);
  code.addEventListener('keydown',event=>{ if (event.key==='Enter') definition(event); });
  input.addEventListener('input',search);
  prev.onclick = ()=>move(-1);
  next.onclick = ()=>move(1);
  back.onclick = ()=>travel(-1);
  forward.onclick = ()=>travel(1);
  lineInput.addEventListener('focus',()=>lineInput.select());
  lineInput.onchange = ()=>jump(+lineInput.value);
  get('[data-code-origin]').onclick = ()=>jump(current.start);
  wrap.onclick = ()=>{
    wrap.setAttribute('aria-pressed',String(pane.classList.toggle('wrap')));
    selected?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  };
  check.onclick = ()=>{
    diagnostics.hidden = !diagnostics.hidden;
    check.setAttribute('aria-expanded',String(!diagnostics.hidden));
  };
  copy.onclick = async()=>{
    if (!current) return;
    const entry = current;
    let success = false;
    try { await navigator.clipboard.writeText(lines.join('')); success=true; }
    catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      try { success = document.execCommand('copy'); } catch {}
      if (success) selection.removeAllRanges();
    }
    if (!viewer.open || current!==entry) return;
    clearTimeout(copied);
    copy.classList.toggle('copied',success);
    copy.title = tr(success ? 'Copied' : 'Select all');
    copy.setAttribute('aria-label',copy.title);
    copied = setTimeout(()=>{
      copy.classList.remove('copied');
      copy.title = tr('Copy file');
      copy.setAttribute('aria-label',copy.title);
    },1600);
  };
  viewer.addEventListener('keydown',event=>{
    event.stopPropagation();
    if (event.key==='Escape') {
      event.preventDefault();
      viewer.close();
    } else if (event.altKey && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      travel(event.key==='ArrowLeft' ? -1 : 1);
    } else if ((event.ctrlKey || event.metaKey) && ['f','g'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      const all = event.shiftKey && event.key.toLowerCase()==='f';
      if (all || matchMedia('(max-width:800px)').matches) explorer.visible(all);
      const focus = all ? get('[data-code-filter]') : event.key.toLowerCase()==='f' ? input : lineInput;
      focus.focus();
      focus.select();
    } else if (event.target===input && event.key==='Enter') {
      event.preventDefault();
      move(event.shiftKey ? -1 : 1);
    } else if (event.target===lineInput && event.key==='Enter') {
      event.preventDefault();
      jump(+lineInput.value);
      pane.focus({preventScroll:true});
    }
  });
  get('[data-code-close]').onclick = ()=>viewer.close();
  viewer.addEventListener('click',event=>{
    if (event.target!==viewer) return;
    const r = viewer.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) viewer.close();
  });
  viewer.addEventListener('close',()=>{
    if (viewer.open) return;
    ++serial;
    color.disconnect();
    explorer.reset();
    current = selected = null;
    lines = tokens = matches = history = [];
    code.replaceChildren();
  });
  document.addEventListener('click', event=>{
    const button = event.target.closest('button[data-code-path],button[data-source-topic]');
    if (button && !viewer.open) {
      event.preventDefault();
      open(button);
    }
  });
  return {mount,setting,warm:sources};
})();
