(() => {
  'use strict';
  // The address stores filters, expanded variants and the comparison together.
  // Restore scroll only after the matching set of rows has been put back.
  history.scrollRestoration = 'manual';
  const catalog = document.querySelector('.page-items');
  const intro = catalog.querySelector('.item-intro');
  const byId = id => document.getElementById('item-' + id);
  const search = byId('search'), category = byId('group'), source = byId('source');
  const reset = byId('reset'), tools = document.querySelector('.item-tools');
  const dialog = byId('detail'), mode = byId('mode'), compare = byId('compare');
  const ranked = byId('results'), origin = byId('origin');
  const directory = new Map(), inventory = new Map();
  const stocks = new Set([...source.options].map(o => o.value).filter(s => /Medical Chest|Supply Crate|Blood Fridge/.test(s)));
  const groups = [...document.querySelectorAll('.item-group')].map(section => {
    const name = section.dataset.group;
    const list = section.querySelector('ul');
    const entries = [...list.children].map(row => {
      const button = row.querySelector('.item-card');
      const title = button.querySelector('strong').textContent;
      const use = row.querySelector('.item-use').textContent;
      const picker = row.querySelector('.item-variant');
      const variants = [...picker.options].map(option => {
        const places = option.dataset.places.split('|');
        return {
          option, places,
          fields: WikiMatch.fields({
            name: title, aliases: button.dataset.tags, variants: option.text,
            body: [use, option.dataset.note, name, ...places].join(' ')
          })
        };
      });
      const entry = {
        id:row.id, row, title, use, variants, matches:variants, button, picker,
        disclosure:row.querySelector('details'), expanded:false, choice:null,
        preview:row.querySelector('.item-preview img'),
        place:button.querySelector('.item-place'), thumb:button.querySelector('img'),
        guide:row.querySelector('.item-guide'), alternative:row.dataset.alternate
      };
      directory.set(row.id, entry);
      for (const variant of variants) inventory.set(variant.option.value,entry);
      enhance(entry);
      return entry;
    });
    return {name, section, list, entries, common:section.querySelector('.item-section-head span')};
  });

  let visible = [];
  function filter(restoring = false) {
    const query = search.value.trim(), where = source.value;
    const active = !!(where || category.value || query);
    visible = [];
    if (!query && !ranked.hidden) {
      for (const g of groups) g.list.replaceChildren(...g.entries.map(e => e.row));
    }
    for (const g of groups) {
      const eligible = !category.value || category.value === g.name;
      g.common.hidden = !!where || !g.common.textContent;
      let any = false;
      for (const entry of g.entries) {
        const scores = [];
        if (eligible) {
          for (const variant of entry.variants) {
            if (where && !variant.places.includes(where)) continue;
            const score = query ? WikiMatch.rank(query, variant.fields) : 0;
            if (score >= 0) scores.push({variant, score});
          }
        }
        scores.sort((a,b) => b.score - a.score);
        entry.matches = scores.map(s => s.variant);
        entry.row.hidden = !scores.length;
        if (!scores.length) continue;
        any = true;
        entry.rank = scores[0].score;
        // A specific search can suggest a variant until the reader chooses one.
        const choices = restoring ? entry.variants : entry.matches;
        const chosen = choices.find(v => v.option.value === entry.choice);
        entry.picker.value = (chosen || entry.matches[0]).option.value;
        entry.hasLocation = !where && (!!query || g.common.hidden);
        displayVariant(entry);
        visible.push(entry);
      }
      g.section.hidden = !!query || !any;
    }
    if (query) {
      visible.sort((a,b) => b.rank - a.rank);
      ranked.replaceChildren(...visible.map(e => e.row));
    }
    ranked.hidden = !query;
    origin.textContent = where;
    origin.hidden = !where;
    const n = visible.length;
    byId('count').textContent = n + (n === 1 ? ' item' : ' items');
    byId('empty').hidden = n !== 0;
    compare.hidden = n === 0;
    reset.hidden = !active;
  }

  function filterParams() {
    const params = new URLSearchParams();
    if (search.value) params.set('q',search.value);
    if (category.value) params.set('group',category.value);
    if (source.value) params.set('source',source.value);
    for (const entry of directory.values()) {
      if (entry.disclosure.open) params.append('open',entry.picker.value);
    }
    return params;
  }
  function listHash() {
    const query = filterParams().toString();
    return query ? '#inventory?' + query : location.href.split('#')[0];
  }
  function savePosition() {
    history.replaceState({...history.state, itemY:window.scrollY}, '');
  }
  function showFirst() {
    const inset = parseFloat(getComputedStyle(tools).top) || 0;
    const distance = intro.getBoundingClientRect().bottom - inset;
    if (distance < 0) window.scrollBy({top:distance, behavior:'instant'});
  }
  function changeFilter() {
    filter();
    showFirst();
    history.replaceState({itemY:window.scrollY}, '', listHash());
  }
  function showStock(place) {
    savePosition();
    if (dialog.open) dialog.close();
    for (const entry of directory.values()) expand(entry,false);
    source.value = place;
    search.value = category.value = '';
    filter();
    showFirst();
    history.pushState({itemY:window.scrollY}, '', listHash());
    source.focus({preventScroll:true});
  }
  search.addEventListener('input', changeFilter);
  for (const field of [category,source]) field.addEventListener('change',changeFilter);
  reset.addEventListener('click', () => {
    search.value = category.value = source.value = '';
    changeFilter();
    search.focus({preventScroll:true});
  });

  function renderPlaces(list, places) {
    list.replaceChildren(...places.split('|').map(place => {
      const li = document.createElement('li');
      if (stocks.has(place)) {
        const link = document.createElement('button');
        link.type = 'button';
        link.textContent = place;
        link.addEventListener('click', () => showStock(place));
        li.append(link);
      } else {
        li.textContent = place;
      }
      return li;
    }));
  }

  function displayVariant(entry) {
    const option = entry.picker.selectedOptions[0];
    const {src,places,note,stock} = option.dataset;
    const specific = entry.picker.length > 1 &&
      (entry.choice === option.value || entry.matches.length < entry.variants.length);
    entry.place.hidden = !specific && !entry.hasLocation;
    entry.place.textContent = specific ? option.text : places.split('|')[0];
    if (entry.thumb.getAttribute('src') !== src) {
      entry.thumb.src = src;
      entry.thumb.parentElement.classList.toggle('is-photo', !src.startsWith('img/items/'));
    }
    if (!entry.disclosure.open || entry.rendered === option.value) return;
    entry.rendered = option.value;
    entry.preview.src = src;
    entry.preview.alt = option.text;
    entry.preview.parentElement.classList.toggle('is-photo', !src.startsWith('img/items/'));
    const message = entry.row.querySelector('.item-note');
    message.textContent = note;
    message.hidden = !note;
    entry.row.querySelector('.item-stock').hidden = !stock;
    renderPlaces(entry.row.querySelector('.item-places'),places);
  }

  function expand(entry, on) {
    entry.expanded = on;
    entry.disclosure.open = on;
    if (on) displayVariant(entry);
  }

  function saveList() {
    history.replaceState({itemY:window.scrollY}, '', listHash());
  }

  function enhance(entry) {
    const {row,picker,button,disclosure} = entry;
    if (picker.length > 1) {
      row.querySelector('.item-name').hidden = true;
      picker.parentElement.hidden = false;
    }
    picker.addEventListener('change', () => {
      entry.choice = picker.value;
      displayVariant(entry);
      saveList();
    });
    const launch = row.querySelector('.item-inline-compare');
    launch.hidden = false;
    launch.addEventListener('click', () => open(entry,partner(entry)));
    row.querySelector('.item-stock').addEventListener('click', () => showStock(picker.selectedOptions[0].dataset.stock));
    entry.guide?.addEventListener('click',savePosition);
    const alternate = row.querySelector('.item-alternate a');
    if (alternate) {
      alternate.setAttribute('aria-haspopup','dialog');
      alternate.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(entry,directory.get(entry.alternative));
      });
    }
    // Keep native summary activation, including keyboard and browser find.
    // Changes made during history restoration already have a matching state.
    disclosure.addEventListener('toggle', () => {
      if (entry.expanded === disclosure.open) return;
      expand(entry,disclosure.open);
      saveList();
    });
    function collapse() {
      expand(entry,false);
      button.focus({preventScroll:true});
      if (button.getBoundingClientRect().top < tools.getBoundingClientRect().bottom)
        row.scrollIntoView({block:'start',behavior:'instant'});
      saveList();
    }
    const closeButton = row.querySelector('.item-inline-close');
    closeButton.hidden = false;
    closeButton.addEventListener('click',collapse);
    disclosure.addEventListener('keydown', e => {
      if (e.key === 'Escape' && disclosure.open && e.target !== picker) {
        e.preventDefault();
        collapse();
      }
    });
  }

  function sizeLabel(name) {
    // In a narrow comparison keep the selected size, blood type or drug visible.
    // Option text always retains the game's full inventory name.
    const blood = name.match(/^Blood Bag ([ABO]+[+-]) \((.+)\)$/);
    if (blood) return blood[1] + ' · ' + blood[2].replace(/\s*ml$/i,' mL');
    if (name.startsWith('Medical Chest ')) return name.slice(14).replace(/^\((.+)\)$/,'$1');
    const suffix = name.match(/(?:\(([^)]+)\)|\[([^\]]+)\])$/);
    if (suffix) return (suffix[1] || suffix[2]).replace(/\s*ml$/i,' mL');
    if (name === 'Pocket BVM') return 'Open';
    return name;
  }

  function panel(second) {
    const el = id => byId((second ? 'other-' : '') + id);
    const section = el('panel'), image = section.querySelector('img');
    const choice = el('choice'), variant = el('variant'), stock = el('stock');
    const guide = el('guide'), alternate = el('alternative'), alternative = alternate.querySelector('button');
    const model = {section,choice,variant,fill,selectVariant};
    for (const group of groups) {
      const options = document.createElement('optgroup');
      options.label = group.name;
      for (const item of group.entries) options.append(new Option(item.title,item.id));
      choice.append(options);
    }
    function fill(entry, key) {
      model.entry = entry;
      choice.value = entry.id;
      el('title').textContent = entry.title;
      el('purpose').textContent = entry.use;
      guide.hidden = !entry.guide;
      if (entry.guide) {
        guide.href = entry.guide.href;
        guide.textContent = entry.guide.textContent;
      } else {
        guide.removeAttribute('href');
      }
      alternate.hidden = !entry.alternative;
      if (entry.alternative) {
        alternative.textContent = directory.get(entry.alternative).title;
        alternate.querySelector('p').textContent = entry.row.dataset.difference;
      }
      // A filter suggests a variant. Keep the complete picker available to compare sizes.
      variant.replaceChildren(...entry.variants.map(v => v.option.cloneNode(true)));
      const selected = entry.variants.find(v => v.option.value === (key || entry.picker.value)) || entry.variants[0];
      variant.value = selected.option.value;
      variant.parentElement.hidden = variant.length === 1;
    }
    function selectVariant() {
      const selected = variant.selectedOptions[0];
      const {src,note,places} = selected.dataset;
      image.src = src;
      image.alt = selected.text;
      image.parentElement.classList.toggle('is-photo', !src.startsWith('img/items/'));
      const showName = variant.length === 1 ? selected.text !== model.entry.title :
        selected.label.length > 14;
      el('name').hidden = !showName;
      el('name').textContent = selected.text;
      el('note').textContent = note;
      el('note').hidden = !note;
      renderPlaces(el('places'),places);
      stock.hidden = !selected.dataset.stock;
      guide.parentElement.hidden = stock.hidden && guide.hidden;
    }
    stock.addEventListener('click', () => showStock(variant.selectedOptions[0].dataset.stock));
    guide.addEventListener('click',savePosition);
    choice.addEventListener('change', () => {
      fill(directory.get(choice.value));
      syncDetail();
    });
    variant.addEventListener('change',() => syncDetail());
    alternative.addEventListener('click', () => {
      const other = directory.get(model.entry.alternative);
      if (second) first.fill(other);
      else right.fill(other);
      syncDetail();
      dialog.scrollTop = 0;
      (second ? first : right).choice.focus({preventScroll:true});
    });
    return model;
  }

  const first = panel(false), right = panel(true);
  function setPair() {
    for (const side of [first,right]) {
      for (const option of side.variant.options) option.label = sizeLabel(option.text);
      side.selectVariant();
      const alternate = side.section.querySelector('.item-alternate');
      const other = side === first ? right : first;
      alternate.hidden = !side.entry.alternative || side.entry.alternative === other.entry.id;
    }
  }
  function partner(entry) {
    return visible.find(i => i !== entry && i.disclosure.open) ||
      directory.get(entry.alternative) || visible.find(i => i !== entry) ||
      groups.find(g => g.entries.includes(entry)).entries.find(i => i !== entry) ||
      [...directory.values()].find(i => i !== entry);
  }
  function detailHash() {
    const params = filterParams();
    params.set('v',first.variant.value);
    params.set('v2',right.variant.value);
    return '#' + first.entry.id + '+' + right.entry.id + '?' + params;
  }
  function syncDetail() {
    setPair();
    history.replaceState({...history.state, itemY:window.scrollY}, '', detailHash());
  }
  function open(entry, other) {
    savePosition();
    first.fill(entry);
    right.fill(other);
    setPair();
    history.pushState({itemY:window.scrollY,fromList:true}, '',detailHash());
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  compare.addEventListener('click', () => {
    const entry = visible.find(i => i.disclosure.open) || visible[0];
    open(entry,partner(entry));
  });
  mode.addEventListener('click',close);

  // Fragment state works from a local file, through reloads and on GitHub Pages.
  let lastURL;
  function restore() {
    catalog.classList.add('items-restoring');
    lastURL = location.href;
    const [target,query] = location.hash.slice(1).split('?');
    const filters = new URLSearchParams(query);
    search.value = filters.get('q') || '';
    category.value = filters.get('group') || '';
    source.value = filters.get('source') || '';
    const [a,b] = target.split('+').map(id => directory.get(id));
    const opened = new Map();
    for (const key of filters.getAll('open')) {
      const entry = inventory.get(key);
      if (entry) opened.set(entry,key);
    }
    if (a && !b) {
      const key = filters.get('v');
      opened.set(a,inventory.get(key) === a ? key : null);
    }
    for (const entry of directory.values()) {
      entry.choice = opened.get(entry) || null;
      if (entry.choice) entry.picker.value = entry.choice;
      expand(entry,opened.has(entry));
    }
    filter(true);
    if (a && b) {
      first.fill(a,filters.get('v'));
      right.fill(b,filters.get('v2'));
      setPair();
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    } else if (dialog.open) {
      dialog.close();
    }
    const initial = a || [...opened.keys()].find(e => !e.row.hidden);
    if (history.state?.itemY != null)
      window.scrollTo({top:history.state.itemY,behavior:'instant'});
    else if (initial && !initial.row.hidden)
      initial.row.scrollIntoView({block:'start',behavior:'instant'});
    catalog.classList.remove('items-restoring');
  }
  function close() {
    const {fromList} = history.state || {};
    dialog.close();
    if (fromList) {
      history.back();
    } else {
      const entry = first.entry;
      if (!entry.row.hidden) {
        entry.choice = entry.picker.value = first.variant.value;
        expand(entry,true);
        entry.row.scrollIntoView({block:'start',behavior:'instant'});
        entry.button.focus({preventScroll:true});
      }
      saveList();
    }
  }
  dialog.querySelector('.item-close').addEventListener('click',close);
  dialog.addEventListener('cancel',e => {e.preventDefault();close();});
  dialog.addEventListener('click',e => {if (e.target === dialog) close();});
  window.addEventListener('popstate',restore);
  window.addEventListener('hashchange',() => {if (location.href !== lastURL) restore();});
  window.addEventListener('pageshow',restore);
  restore();
})();
