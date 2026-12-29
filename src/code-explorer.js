// The explorer and the article share one immutable local source bundle.
// Build directory children on demand, including on a phone opened from disk.
function sourceExplorer(viewer, navigate, tr, topics) {
  const get = selector => viewer.querySelector(selector);
  const panel = get('.code-browser'), input = get('[data-code-filter]');
  const results = get('.code-results'), related = get('.code-related'), tree = get('.code-tree');
  const toggle = get('[data-code-files]');
  const small = matchMedia('(max-width:800px)');
  let files, paths, current, timer, matches, functions;
  const topicLinks = new WeakMap();
  let directory, language;
  function guideEntries() {
    if (directory && language===WikiLanguage.current) return directory;
    language = WikiLanguage.current;
    const titles = new Map(IDX.map(row=>[row.f.replace(/\.html$/,'')+'#'+row.a,row.h]));
    directory = [];
    for (const [slug, headings] of Object.entries(topics)) {
      for (const [id,refs] of Object.entries(headings)) {
        const title = titles.get(slug+'#'+id) || refs[0][2];
        const label = tr(title);
        directory.push({label,keys:[label,title].map(key=>key.toLowerCase()),refs});
      }
    }
    return directory;
  }
  function node(tag, text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  }
  function entry(path, line, label, excerpt, refs) {
    const name = path.split('/').pop();
    const button = node('button');
    button.type = 'button';
    button.dataset.file = path;
    button.dataset.start = line || 1;
    button.title = path + (line ? ' · L' + line : '');
    if (refs) topicLinks.set(button,refs);
    if (label) button.append(node('b',label));
    const text = node('span', name);
    text.dir = 'ltr';
    button.append(text);
    if (line) text.append(node('small','L'+line));
    if (excerpt) {
      const sub = node('small',excerpt);
      sub.dir = 'ltr';
      button.append(sub);
    }
    if (path === current?.path && (!line || line === current.start)) button.setAttribute('aria-current','true');
    return button;
  }
  function branch(host, list, offset) {
    const groups = new Map(), leaves = [];
    for (const path of list) {
      const slash = path.indexOf('/',offset);
      if (slash < 0) { leaves.push(path); continue; }
      const folder = path.slice(offset,slash);
      if (!groups.has(folder)) groups.set(folder,[]);
      groups.get(folder).push(path);
    }
    // The main functions folder holds over a thousand files. Give it an
    // alphabetical index before rendering the requested range.
    if (leaves.length > 180) {
      for (const path of leaves.splice(0)) {
        const letter = path.slice(offset).replace(/^fnc?_/, '')[0].toUpperCase();
        if (!groups.has(letter)) groups.set(letter,[]);
        groups.get(letter).push(path);
      }
    }
    const fragment = document.createDocumentFragment();
    for (const [name,items] of [...groups].sort(([a],[b]) => a.localeCompare(b))) {
      const folder = node('details'), summary = node('summary',name);
      summary.append(node('small',String(items.length)));
      folder.append(summary);
      folder.addEventListener('toggle', () => {
        if (!folder.open || folder.childElementCount > 1) return;
        const next = offset + name.length + 1;
        if (items[0][next-1] === '/') branch(folder, items, next);
        else folder.append(...items.map(path=>entry(path)));
      });
      fragment.append(folder);
    }
    for (const path of leaves) fragment.append(entry(path));
    host.append(fragment);
  }
  function list(host, title, items) {
    if (!items.length) return;
    host.append(node('h3',tr(title)));
    let i = 0;
    const more = node('button');
    more.className = 'code-more';
    function batch() {
      more.remove();
      const stop = Math.min(i+50,items.length);
      while (i<stop) host.append(entry(...items[i++]));
      if (i<items.length) {
        more.textContent = '+ '+Math.min(50,items.length-i)+'  ('+i+' / '+items.length+')';
        host.append(more);
      }
    }
    more.onclick = batch;
    batch();
  }
  const compact = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  function search() {
    const query = input.value.trim().toLowerCase();
    clearTimeout(timer);
    results.replaceChildren();
    results.hidden = !query;
    tree.hidden = !!query;
    related.hidden = !!query || !related.childElementCount;
    panel.scrollTop = 0;
    if (!query || !files) return;
    // Topic names work in both English and the active wiki language.
    const headings = guideEntries().filter(row=>row.keys.some(key=>key.includes(query)));
    headings.sort((a,b)=>Number(b.keys.includes(query))-Number(a.keys.includes(query)) || a.label.length-b.label.length);
    list(results,'Related code',headings.slice(0,6).map(({label,refs})=>[refs[0][0],refs[0][1],label,'',refs]));
    const key = compact(query);
    const names = paths.filter(path => path.toLowerCase().includes(query) || (key && compact(path).includes(key)));
    const byName = path => compact(path.split('/').pop()).includes(key) ? 0 : 1;
    names.sort((a,b) => byName(a)-byName(b));
    list(results, 'File matches', names.map(path=>[path,0,'',path.slice(0,path.lastIndexOf('/'))]));
    // Show a filename match immediately. Defer the full text pass until the
    // user pauses, and retain only the first matching line from each file.
    timer = setTimeout(()=>{
      const hits = [];
      if (!matches) matches = paths.map(path=>files[path].toLowerCase());
      matches.forEach((text,i)=>{
        const at = text.indexOf(query);
        if (at < 0) return;
        const start = text.lastIndexOf('\n',at)+1;
        const end = text.indexOf('\n',at);
        const excerpt = files[paths[i]].slice(Math.max(start,at-34),Math.min(end<0?Infinity:end,at+64)).trim();
        let line = 1;
        for (let n=0;n<start;n++) if (text.charCodeAt(n)===10) line++;
        hits.push([paths[i],line,'',excerpt]);
      });
      list(results,'Code matches',hits);
      if (!results.childElementCount) results.append(node('p',tr('No matches')));
    },145);
  }
  function visible(open) {
    panel.hidden = !open;
    viewer.classList.toggle('files-open',open);
    toggle.setAttribute('aria-expanded',String(open));
    get('.code-editor').inert = small.matches && open;
  }
  function setCurrent(file) {
    if (current?.refs!==file.refs) {
      input.value = '';
      related.replaceChildren();
      list(related,'Related code',file.refs);
      search();
    }
    current = file;
    for (const b of panel.querySelectorAll('[data-file]')) {
      if (b.dataset.file === file.path && (!b.querySelector('span small') || +b.dataset.start === file.start)) {
        b.setAttribute('aria-current','true');
      } else b.removeAttribute('aria-current');
    }
  }
  function initialize(bundle) {
    files = bundle;
    paths = Object.keys(files).sort((a,b) => a.localeCompare(b));
    functions = new Map();
    for (const path of paths) {
      const match = /^addons\/([^/]+)\/functions\/fn(c?)_(.+)\.sqf$/i.exec(path);
      if (!match) continue;
      const [,addon,base,name] = match;
      const prefix = base ? 'ACM_'+addon : addon === 'acme_sked_ace' ? 'acme_sked' : 'ACME';
      const identifier = (prefix+'_fnc_'+name).toLowerCase();
      functions.set(identifier,functions.has(identifier) ? null : path);
    }
    branch(tree,paths,0);
    const addons = tree.querySelector('details');
    if (addons) addons.open = true;
  }
  function open(bundle,browserOnly) {
    if (!files) initialize(bundle);
    current = null;
    visible(!small.matches || browserOnly);
    panel.scrollTop = 0;
  }
  get('[data-code-reset]').onclick = ()=>{
    input.value = '';
    search();
    input.focus();
  };
  input.addEventListener('input',search);
  input.addEventListener('keydown',event=>{
    if (event.key === 'Enter' && input.value.trim()) results.querySelector('[data-file]')?.click();
  });
  toggle.onclick = ()=>{
    visible(panel.hidden);
    if (!panel.hidden && !small.matches) input.focus();
  };
  small.addEventListener('change',()=>visible(!small.matches));
  panel.addEventListener('click',event=>{
    const b = event.target.closest('button[data-file]');
    if (!b) return;
    const refs = topicLinks.get(b);
    navigate(b.dataset.file,+b.dataset.start,refs?.map(([path,line,label])=>[path,line,tr(label)]));
    if (refs && !small.matches) input.focus({preventScroll:true});
    if (small.matches) { visible(false); get('pre').focus({preventScroll:true}); }
  });
  return {open,visible,setCurrent, lookup:name=>functions?.get(name.toLowerCase()),
    reset(){ clearTimeout(timer); results.replaceChildren(); related.replaceChildren(); visible(false); }};
}
