(() => {
  'use strict';
  const byId = id => document.getElementById('item-' + id);
  const search = byId('search'), category = byId('group'), source = byId('source');
  const reset = byId('reset'), tools = document.querySelector('.item-tools');
  const dialog = byId('detail'), mode = byId('mode'), compare = byId('compare');
  const ranked = byId('results'), origin = byId('origin');
  const directory = new Map();
  const stocks = new Set([...source.options].map(o => o.value).filter(s => /Medical Chest|Supply Crate|Blood Fridge/.test(s)));
  const groups = [...document.querySelectorAll('.item-group')].map(section => {
    const name = section.querySelector('h2').textContent;
    const list = section.querySelector('ul');
    const entries = [...list.children].map(row => {
      const button = row.querySelector('.item-card');
      const title = button.querySelector('strong').textContent;
      const use = button.querySelector('.item-use').textContent;
      const variants = [...row.querySelector('template').content.querySelectorAll('option')].map(option => {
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
        id:row.id, row, title, use, variants, matches:variants, button,
        place:button.querySelector('.item-place'), thumb:button.querySelector('img'),
        guide:row.querySelector('a'), alternative:row.dataset.alternate
      };
      button.addEventListener('click', () => open(entry));
      directory.set(row.id, entry);
      return entry;
    });
    return {name, section, list, entries, common:section.querySelector('.item-section-head span')};
  });

  let visible = [];
  function filter() {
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
        const first = entry.matches[0];
        if (entry.thumb.getAttribute('src') !== first.option.dataset.src)
          entry.thumb.src = first.option.dataset.src;
        // With a location filter, display the source once above the list.
        const variantHit = query && entry.matches.length < entry.variants.length;
        entry.place.hidden = (!query && !g.common.hidden) || (!!where && !variantHit);
        entry.place.textContent = variantHit ? first.option.text : first.places[0];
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
    const distance = tools.previousElementSibling.getBoundingClientRect().bottom - inset;
    if (distance < 0) window.scrollBy({top:distance, behavior:'instant'});
  }
  function changeFilter() {
    filter();
    showFirst();
    history.replaceState({itemY:window.scrollY}, '', listHash());
  }
  function showStock(place) {
    savePosition();
    dialog.close();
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
      const selected = entry.variants.find(v => v.option.value === key) || entry.matches[0] || entry.variants[0];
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
        dialog.classList.contains('is-pair') && selected.label.length > 14;
      el('name').hidden = !showName;
      el('name').textContent = selected.text;
      el('note').textContent = note;
      el('note').hidden = !note;
      el('places').replaceChildren(...places.split('|').map(place => {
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
      syncDetail(true);
      dialog.scrollTop = 0;
      (second ? first : right).choice.focus({preventScroll:true});
    });
    return model;
  }

  const first = panel(false), right = panel(true);
  function setPair(on) {
    right.section.hidden = !on;
    first.choice.parentElement.hidden = !on;
    dialog.classList.toggle('is-pair',on);
    dialog.setAttribute('aria-label', on ? 'Compare items' : first.entry.title);
    mode.setAttribute('aria-pressed',String(on));
    mode.textContent = on ? 'End comparison' : 'Compare items';
    for (const side of [first,right]) {
      if (side.section.hidden) continue;
      for (const option of side.variant.options) {
        if (on) option.label = sizeLabel(option.text);
        else option.removeAttribute('label');
      }
      side.selectVariant();
      const alternate = side.section.querySelector('.item-alternate');
      const other = side === first ? right : first;
      // The alternative text describes the other item. Its own column already does that.
      alternate.hidden = !side.entry.alternative || (on && side.entry.alternative === other.entry.id);
    }
  }
  function partner(entry) {
    return directory.get(entry.alternative) || visible.find(i => i !== entry) ||
      groups.find(g => g.entries.includes(entry)).entries.find(i => i !== entry) ||
      [...directory.values()].find(i => i !== entry);
  }
  function detailHash() {
    const params = filterParams();
    let id = first.entry.id;
    params.set('v',first.variant.value);
    if (!right.section.hidden) {
      id += '+' + right.entry.id;
      params.set('v2',right.variant.value);
    }
    return '#' + id + '?' + params;
  }
  function syncDetail(on = !right.section.hidden) {
    setPair(on);
    history.replaceState({...history.state, itemY:window.scrollY}, '', detailHash());
  }
  function open(entry, other = null) {
    savePosition();
    first.fill(entry);
    if (other) right.fill(other);
    setPair(!!other);
    history.pushState({itemY:window.scrollY,fromList:true,returnTo:entry.id}, '',detailHash());
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  compare.addEventListener('click', () => open(visible[0],partner(visible[0])));
  mode.addEventListener('click', () => {
    const on = right.section.hidden;
    if (on) right.fill(partner(first.entry));
    syncDetail(on);
    dialog.scrollTop = 0;
    if (on) right.choice.focus({preventScroll:true});
  });

  // Fragment state works from a local file, through reloads and on GitHub Pages.
  let lastURL;
  function restore() {
    lastURL = location.href;
    const [target,query] = location.hash.slice(1).split('?');
    const filters = new URLSearchParams(query);
    search.value = filters.get('q') || '';
    category.value = filters.get('group') || '';
    source.value = filters.get('source') || '';
    filter();
    const [a,b] = target.split('+').map(id => directory.get(id));
    const showDetail = a && (filters.has('v') || b);
    if (!showDetail && dialog.open) dialog.close();
    if (showDetail) {
      first.fill(a,filters.get('v'));
      if (b) right.fill(b,filters.get('v2'));
      setPair(!!b);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
    if (history.state?.itemY != null)
      window.scrollTo({top:history.state.itemY,behavior:'instant'});
    else if (a && !a.row.hidden)
      a.row.scrollIntoView({block:'center',behavior:'instant'});
  }
  function close() {
    const {fromList,returnTo} = history.state || {};
    dialog.close();
    if (fromList) {
      history.back();
      directory.get(returnTo)?.button.focus({preventScroll:true});
    } else {
      const entry = first.entry;
      history.replaceState(null,'',listHash());
      if (!entry.row.hidden) {
        entry.row.scrollIntoView({block:'center',behavior:'instant'});
        entry.button.focus({preventScroll:true});
      }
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
