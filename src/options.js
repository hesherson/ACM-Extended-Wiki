// Each image is the original 1920 by 1080 frame. Positions are in game pixels.
(() => {
  const get = id => document.getElementById('opt-' + id);
  const browser = get('browser');
  const addons = JSON.parse(document.getElementById('option-data').textContent);
  const category = get('category'), pages = get('page'), zoom = get('zoom');
  const photo = get('photo'), view = get('view'), targets = get('targets');
  const setting = get('setting'), choices = get('choices'), help = get('help');
  const search = get('search'), matches = get('matches');
  const scopes = ['Personal unless enforced', 'Server or Mission', 'Personal only'];
  const legends = Object.fromEntries([...document.querySelectorAll('.opt-legend [data-tip]')].map(el => [el.dataset.tip, el]));
  const controls = [
    // Left, top, width, height, explanation in the legend.
    [509,293,190,25,'server'], [699,293,190,25,'mission'], [889,293,190,25,'client'],
    [1204,359,187,24,'overrides'], [615,329,504,27,'Addon'], [1122,329,260,27,'Search'],
    [518,758,146,26,'preset','Save'], [664,758,146,26,'preset','Load'],
    [1112,758,146,26,'transfer','Import'], [1258,758,146,26,'transfer','Export'],
    [509,787,149,25,'apply','Cancel'], [1262,787,150,25,'apply','OK']
  ];
  const draft = new Map();
  let addon, frame, item, loading = 0;

  function format(row, value) {
    if (row.kind === 'checkbox') return value ? 'On' : 'Off';
    if (row.kind === 'list') return row.params[1][row.params[0].indexOf(value)];
    if (row.kind === 'editbox') return value || 'Empty';
    return row.params[3] ? Math.round(value * 100) + '%' : value.toFixed(row.params[2]);
  }

  function preview(row) {
    const field = document.createElement(row.kind === 'list' ? 'select' : 'input');
    field.id = 'opt-input';
    field.setAttribute('aria-label', 'Preview ' + row.title);
    const control = get('control');
    const value = draft.get(row.key) ?? row.value;
    control.replaceChildren();
    if (row.kind === 'slider') {
      const [min, max, digits, percent] = row.params;
      field.type = 'range';
      field.min = min.toFixed(percent ? 2 : digits);
      field.max = max;
      field.step = percent ? .01 : 10 ** -digits;
      field.value = value;
      control.append(format(row,min), field, format(row,max));
    } else if (row.kind === 'list') {
      row.params[1].forEach((label,i) => field.add(new Option(label,i)));
      field.selectedIndex = row.params[0].indexOf(value);
      control.append(field);
    } else if (row.kind === 'checkbox') {
      field.type = 'checkbox';
      field.checked = value;
      control.append(field);
    } else {
      field.type = 'text';
      field.placeholder = 'Class names';
      field.spellcheck = false;
      field.value = value;
      control.append(field);
    }
    function update(v) {
      let label = format(row,v) + (row.unit || '');
      if (row.fractionOf) label += ' (' + Math.round(v * 100) + '% ' + row.fractionOf + ')';
      get('val').textContent = ['list','editbox'].includes(row.kind) ? '' : label;
      if (row.kind === 'slider') field.setAttribute('aria-valuetext',label);
      get('reset').disabled = v === row.value;
    }
    field.addEventListener('input', () => {
      const v = row.kind === 'checkbox' ? field.checked :
        row.kind === 'list' ? row.params[0][field.selectedIndex] :
        row.kind === 'slider' ? field.valueAsNumber : field.value;
      draft.set(row.key,v);
      update(v);
    });
    get('reset').onclick = () => {
      draft.delete(row.key);
      preview(row);
      get('input').focus({preventScroll:true});
    };
    update(value);
  }

  function spotlight(target) {
    targets.querySelector('[data-spotlight]')?.removeAttribute('data-spotlight');
    target?.setAttribute('data-spotlight','');
  }

  // Keep the full frame and its explanation together. In enlarged mode the
  // viewport pans inside the frame so the selected row stays in reach.
  function panToRow() {
    if (!view.classList.contains('is-large')) return;
    const target = targets.querySelector('[data-spotlight]');
    if (!target) return;
    view.scrollTop = target.offsetTop - (view.clientHeight - target.offsetHeight) / 2;
    if (target.offsetWidth < view.clientWidth) {
      view.scrollLeft = target.offsetLeft - (view.clientWidth - target.offsetWidth) / 2;
    }
  }

  function contentsBottom(menu) {
    const bar = document.querySelector('.secbar')?.getBoundingClientRect();
    return bar && bar.left < menu.right ? bar.bottom : 0;
  }

  // On short phones keep the selected name and picture below sticky Contents.
  function revealDescription() {
    if (browser.hidden) return;
    const description = help.hidden ? get('text') : help;
    const overflow = description.getBoundingClientRect().bottom + 4 - innerHeight;
    if (overflow <= 0) return;
    const menu = view.getBoundingClientRect();
    const start = help.hidden ? Math.min(menu.top, setting.getBoundingClientRect().top) : menu.top;
    const shift = Math.min(overflow, start - contentsBottom(menu) - 4);
    if (shift > 0) window.scrollBy({top:shift, behavior:
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }

  function explain(index, control) {
    spotlight(control);
    const title = legends[index];
    help.querySelector('b').textContent = title.textContent;
    help.querySelector('p').textContent = title.nextElementSibling.textContent;
    help.hidden = false;
    panToRow();
    revealDescription();
  }
  help.querySelector('button').onclick = () => {
    help.hidden = true;
    spotlight(targets.querySelector('[aria-pressed=true]'));
    panToRow();
  };

  function button(x, y, w, h, label, action) {
    const el = document.createElement('button');
    el.type = 'button';
    el.setAttribute('aria-label', label);
    el.title = label;
    Object.assign(el.style, {
      left:(x-509)/904*100+'%', top:(y-265)/547*100+'%',
      width:w/904*100+'%', height:h/547*100+'%'
    });
    el.onclick = action;
    return el;
  }

  function highlight() {
    for (const el of targets.querySelectorAll('[data-row]')) {
      const active = +el.dataset.row === item;
      el.setAttribute('aria-pressed', String(active));
      el.tabIndex = active ? 0 : -1;
      if (active) spotlight(el);
    }
    panToRow();
  }

  async function loadFrame() {
    const n = ++loading;
    const img = new Image(1920,1080);
    img.alt = addon.title + ', view ' + (frame+1) + ' of ' + addon.frames.length;
    const current = addon.frames[frame];
    // Reused file names must not pair a cached screenshot with new row positions.
    img.src = 'img/options/' + current.file + (addon.build ? '?build=' + addon.build : '');
    photo.setAttribute('aria-busy','true');
    targets.replaceChildren();
    try {
      await img.decode();
    } catch {
      if (loading !== n) return;
      photo.textContent = 'Image unavailable. Select a setting by name.';
      photo.removeAttribute('aria-busy');
      return;
    }
    if (loading !== n) return;
    photo.replaceChildren(img);
    photo.removeAttribute('aria-busy');
    for (const [x,y,w,h,ref,label] of controls) {
      targets.append(button(x,y,w,h,label || legends[ref]?.textContent || ref, event => {
        if (ref === 'Search') search.focus();
        else if (ref === 'Addon') {
          category.focus();
          if (category.showPicker && navigator.userActivation.isActive) category.showPicker();
        } else explain(ref,event.currentTarget);
      }));
    }
    for (const [idx, y] of current.rows) {
      const el = button(532,y-14,851,28,addon.items[idx].title, () => select(addon,idx,frame));
      el.dataset.row = idx;
      targets.append(el);
    }
    highlight();
  }

  function toggleChoices(open) {
    choices.hidden = !open;
    setting.setAttribute('aria-expanded',String(open));
    if (open) {
      const anchor = setting.parentElement.getBoundingClientRect();
      const above = anchor.top - contentsBottom(anchor), below = innerHeight - anchor.bottom;
      choices.classList.toggle('is-above', above > below);
      choices.style.setProperty('--choice-room', Math.max(above,below) + 'px');
      const el = choices.querySelector('[aria-current="true"]');
      choices.scrollTop = el.offsetTop - choices.clientHeight / 3;
      el.focus({preventScroll:true});
    }
  }

  function fillChoices() {
    choices.replaceChildren();
    let section;
    addon.items.forEach((row, idx) => {
      if (section !== row.section) {
        section = row.section;
        const label = document.createElement('strong');
        label.textContent = section;
        choices.append(label);
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = row.title;
      b.onclick = () => {
        select(addon,idx);
        setting.focus({preventScroll:true});
      };
      choices.append(b);
    });
  }

  function select(group, index, page) {
    // Prefer the shared view for related settings. Keep the current frame
    // when a player selects a visible row on an overlapping screenshot.
    const target = page ?? group.items[index].frame ?? group.frames.findIndex(f => f.rows.some(([i]) => i === index));
    const changed = addon !== group || frame !== target;
    if (addon !== group) {
      addon = group;
      category.value = group.slug;
      fillChoices();
    }
    frame = target;
    item = index;
    const row = addon.items[index];
    help.hidden = true;
    toggleChoices(false);
    pages.max = addon.frames.length;
    pages.value = frame + 1;
    pages.disabled = addon.frames.length === 1;
    get('back').disabled = frame === 0;
    get('next').disabled = frame === addon.frames.length - 1;
    get('count').value = (frame+1) + ' of ' + addon.frames.length;
    pages.setAttribute('aria-valuetext',get('count').value);
    if (changed) {
      view.scrollLeft = 0;
      loadFrame();
    } else highlight();
    get('section').textContent = row.section;
    setting.textContent = row.title;
    choices.querySelector('[aria-current]')?.removeAttribute('aria-current');
    choices.querySelectorAll('button')[index].setAttribute('aria-current','true');
    const text = get('text');
    if (row.formatted) {
      // The build escapes prose and adds the same action previews as the articles.
      text.innerHTML = row.formatted;
      for (const action of text.querySelectorAll('[data-menu-src]')) {
        action.tabIndex = 0;
        action.setAttribute('role','button');
        action.setAttribute('aria-controls','action-picture');
        action.setAttribute('aria-expanded','false');
        action.setAttribute('aria-label','Show menu for ' + action.textContent.slice(1,-1));
      }
    } else text.textContent = row.info;
    const meta = get('meta');
    meta.replaceChildren();
    for (const label of ['Default ' + format(row,row.value) + (row.unit || ''),scopes[row.scope],row.restart && 'Restart the mission']) {
      if (!label) continue;
      const span = document.createElement('span');
      span.textContent = label;
      meta.append(span);
    }
    get('detail').hidden = !row.detail;
    if (row.detail) get('detail').href = '#' + row.detail;
    preview(row);
    // Let the language observer finish translating the new name and facts
    // before measuring their wrapped height.
    if (window.WikiLanguage && !document.documentElement.lang.startsWith('en')) {
      requestAnimationFrame(revealDescription);
    } else revealDescription();
  }

  function go(page) {
    if (addon.frames[page]) select(addon,addon.frames[page].rows[0][0],page);
  }
  let touch;
  view.addEventListener('touchstart', e => {
    touch = !view.classList.contains('is-large') && e.touches.length === 1 ? e.touches[0] : null;
  },{passive:true});
  view.addEventListener('touchend', e => {
    if (!touch || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    const dy = e.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > Math.max(45, 2*Math.abs(dy))) go(frame + (dx < 0 ? 1 : -1));
    touch = null;
  },{passive:true});
  pages.oninput = () => go(pages.valueAsNumber-1);
  get('back').onclick = () => go(frame-1);
  get('next').onclick = () => go(frame+1);
  zoom.onclick = () => {
    const enlarged = view.classList.toggle('is-large');
    zoom.setAttribute('aria-pressed',String(enlarged));
    zoom.querySelector('span').textContent = enlarged ? 'Fit' : 'Enlarge';
    view.scrollLeft = 0;
    if (enlarged) panToRow();
    else view.scrollTop = 0;
  };
  setting.onclick = () => toggleChoices(choices.hidden);
  choices.onkeydown = e => {
    if (e.key === 'Escape') {
      toggleChoices(false);
      setting.focus();
    }
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const buttons = [...choices.querySelectorAll('button')];
      buttons[buttons.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
    }
  };
  targets.onkeydown = e => {
    if (!e.target.hasAttribute('data-row') || !['ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const next = item + (e.key === 'ArrowDown' ? 1 : -1);
    if (!addon.items[next]) return;
    const same = addon.frames[frame].rows.some(([i])=>i===next);
    select(addon,next,same ? frame : undefined);
    if (same) targets.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    else {
      const observer = new MutationObserver(() => {
        targets.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        observer.disconnect();
      });
      observer.observe(targets,{childList:true});
    }
  };

  const normalize = text => text.toLowerCase().replaceAll('₂','2').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const records = addons.flatMap(group => group.items.map((row,index) => ({
    group,index,row,name:normalize(row.title),text:normalize([row.title,group.title,row.section,
      row.kind === 'list' ? row.params[1].join(' ') : '',row.key,row.info].join(' '))
  })));
  let results = [], cursor = -1;
  window.addEventListener('wiki-language-change',()=>{
    const translate=window.WikiLanguage.text;
    for(const result of records) {
      const {row, group}=result;
      result.localized=normalize([row.title,group.title,row.section,row.info].filter(Boolean).map(translate).join(' '));
    }
    if(!matches.hidden)find();
  });

  function hideMatches() {
    matches.hidden = true;
    search.setAttribute('aria-expanded','false');
    search.removeAttribute('aria-activedescendant');
    cursor = -1;
  }

  function choose(result) {
    hideMatches();
    search.value = '';
    search.blur();
    select(result.group,result.index);
  }

  function find() {
    const query = normalize(search.value);
    if (!query) return hideMatches();
    const terms = query.split(' ');
    const rank = r => r.name === query ? 0 : r.name.startsWith(query) ? 1 :
      r.name.includes(query) ? 2 : terms.every(t=>r.name.includes(t)) ? 3 : 4;
    results = records.filter(r => terms.every(t=>r.text.includes(t) || r.localized?.includes(t))).sort((a,b)=>rank(a)-rank(b));
    matches.replaceChildren();
    for (const [i,result] of results.entries()) {
      const option = document.createElement('div'), path = document.createElement('small');
      option.id = 'opt-result-' + i;
      option.setAttribute('role','option');
      option.tabIndex = -1;
      path.textContent = result.group.title + ' > ' + result.row.section;
      option.append(result.row.title,path);
      option.onclick = () => choose(result);
      matches.append(option);
    }
    if (!results.length) matches.textContent = 'No matching settings.';
    matches.hidden = false;
    matches.scrollTop = 0;
    cursor = -1;
    search.setAttribute('aria-expanded','true');
    search.removeAttribute('aria-activedescendant');
  }

  // Keep focus on the input until the result's click has been delivered.
  // Otherwise browsers may focus the article and dismiss the list on press.
  matches.addEventListener('mousedown', e => {
    if (e.target.closest('[role=option]')) e.preventDefault();
  });
  search.oninput = search.onfocus = find;
  search.onkeydown = e => {
    if (matches.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      hideMatches();
    } else if (results.length && ['Enter','ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (e.key === 'Enter') return choose(results[Math.max(0,cursor)]);
      matches.children[cursor]?.removeAttribute('aria-selected');
      cursor = e.key === 'ArrowDown' ? (cursor+1)%results.length : (cursor<=0 ? results.length-1 : cursor-1);
      const current = matches.children[cursor];
      current.setAttribute('aria-selected','true');
      search.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({block:'nearest'});
    }
  };
  for (const event of ['pointerdown','focusin']) {
    document.addEventListener(event, e => {
      if (!search.parentElement.contains(e.target)) hideMatches();
      if (!choices.contains(e.target) && e.target !== setting) toggleChoices(false);
    });
  }

  for (const group of addons) {
    const option = new Option(group.title.replace(/^ACME: /, ''), group.slug);
    option.title = group.title;
    category.add(option);
  }
  category.onchange = () => select(addons[category.selectedIndex],0);
  const linked = new Map(records.filter(r => r.row.anchor).map(r => ['#'+r.row.anchor,r]));
  function followLink() {
    const result = linked.get(location.hash);
    if (result) select(result.group,result.index);
  }
  window.addEventListener('hashchange',followLink);
  // Clicking the same link again after exploring other settings has no hashchange.
  document.addEventListener('click',event => {
    const link = event.target.closest('a[href]');
    if (link && link.href === location.href && !event.defaultPrevented && !event.ctrlKey && !event.metaKey) followLink();
  });
  const start = linked.get(location.hash) || records.find(r => r.row.key === 'ACME_interventionAnimations');
  select(start.group,start.index);
  browser.hidden = false;
})();
