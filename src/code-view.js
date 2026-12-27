// Open a source file without leaving the article or loading the full bundle on every page.
(() => {
  'use strict';
  if (!document.querySelector('button[data-code-path]')) return;
  let pending;
  function sources() {
    if (window.ACMESources) return Promise.resolve(window.ACMESources);
    if (!pending) {
      pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'game-sources.js';
        script.onload = () => window.ACMESources ? resolve(window.ACMESources) : reject();
        script.onerror = () => reject();
        document.head.append(script);
      }).catch(() => { pending = null; });
    }
    return pending;
  }

  const viewer = document.createElement('dialog');
  viewer.id = 'codeView';
  viewer.className = 'code-view';
  viewer.setAttribute('aria-labelledby', 'codeName');
  // Only fixed controls are markup. File names, code and search results are text nodes.
  viewer.innerHTML = '<header><div><strong id="codeName"></strong><div class="code-path"></div></div>' +
    '<button type="button" data-code-close autofocus>Close</button></header>' +
    '<div class="code-tools" role="search" aria-label="Search source">' +
    '<label><input type="search" aria-label="Find in file" placeholder="Find in file" autocomplete="off" spellcheck="false">' +
    '<output aria-live="polite"></output></label>' +
    '<button type="button" data-code-prev aria-label="Previous match" title="Previous match">' +
    '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13l6-6 6 6"/></svg></button>' +
    '<button type="button" data-code-next aria-label="Next match" title="Next match">' +
    '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6"/></svg></button>' +
    '<button type="button" data-code-wrap aria-pressed="false">Wrap</button></div>' +
    '<div class="code-status" role="status"></div>' +
    '<pre tabindex="0" aria-label="Source code" translate="no"><code></code></pre>';
  document.body.append(viewer);
  const get = selector => viewer.querySelector(selector);
  const input = get('input'), result = get('output'), status = get('.code-status');
  const prev = get('[data-code-prev]'), next = get('[data-code-next]'), wrap = get('[data-code-wrap]');
  const pane = get('pre'), code = get('code');
  let serial = 0, matches = [], position = 0, selected, start = 0, lines = [];
  function clear() {
    if (selected) {
      selected.classList.remove('current');
      if (selected.firstElementChild) selected.textContent = lines[Number(selected.dataset.line) - 1];
      selected = null;
    }
  }
  function show(line, at = -1) {
    clear();
    selected = code.children[line];
    if (!selected) return;
    selected.classList.add('current');
    if (at !== -1) {
      const mark = document.createElement('mark');
      const text = lines[line], end = at + input.value.length;
      mark.textContent = text.slice(at, end);
      selected.replaceChildren(text.slice(0, at), mark, text.slice(end));
      mark.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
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
      lines.forEach((line, i) => {
        const lower = line.toLowerCase();
        for (let at = lower.indexOf(query); at >= 0; at = lower.indexOf(query, at + query.length)) matches.push([i, at]);
      });
    }
    prev.disabled = next.disabled = !matches.length;
    if (matches.length) return move(0);
    clear();
    result.textContent = query ? 'No matches' : '';
    if (!query && lines.length) show(start);
  }
  async function open(button) {
    const token = ++serial;
    const path = button.dataset.codePath, slash = path.lastIndexOf('/');
    get('#codeName').textContent = path.slice(slash + 1);
    get('.code-path').textContent = path.slice(0, slash + 1);
    input.value = '';
    input.disabled = true;
    wrap.disabled = true;
    status.textContent = 'Loading source…';
    status.hidden = false;
    pane.hidden = true;
    search();
    viewer.showModal();
    const files = await sources();
    if (!viewer.open || token !== serial) return;
    if (!files || !Object.hasOwn(files, path) || typeof files[path] !== 'string') {
      status.textContent = 'This source file is unavailable in the local guide.';
      return;
    }
    // Preserve newlines in the actual text, with line numbers drawn only in CSS.
    const text = files[path].replace(/\r\n?/g, '\n');
    lines = text.match(/[^\n]*\n|[^\n]+$/g) || [''];
    const fragment = document.createDocumentFragment();
    lines.forEach((line, i) => {
      const row = document.createElement('span');
      row.dataset.line = i + 1;
      row.textContent = line;
      fragment.append(row);
    });
    code.style.setProperty('--digits', String(lines.length).length);
    code.replaceChildren(fragment);
    start = Math.min(lines.length - 1, Math.max(0, (parseInt(button.dataset.codeLine, 10) || 1) - 1));
    input.disabled = wrap.disabled = false;
    status.hidden = true;
    pane.hidden = false;
    show(start);
  }

  input.addEventListener('input', search);
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  wrap.onclick = () => {
    wrap.setAttribute('aria-pressed', String(pane.classList.toggle('wrap')));
    selected?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  };
  viewer.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      viewer.close();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      input.focus();
      input.select();
    } else if (event.target === input && event.key === 'Enter') {
      event.preventDefault();
      move(event.shiftKey ? -1 : 1);
    }
  });
  get('[data-code-close]').onclick = () => viewer.close();
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const r = viewer.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) viewer.close();
  });
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    ++serial;
    selected = null;
    lines = matches = [];
    code.replaceChildren();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-code-path]');
    if (button && !viewer.open) {
      event.preventDefault();
      open(button);
    }
  });
})();
