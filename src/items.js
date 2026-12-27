(() => {
  'use strict';
  const byId = id => document.getElementById('item-' + id);
  const search = byId('search'), category = byId('group'), locationFilter = byId('source');
  const reset = byId('reset'), tools = document.querySelector('.item-tools');
  const dialog = byId('detail'), variant = byId('variant'), stock = byId('stock');
  const preview = dialog.querySelector('img');
  const normalize = s => s.toLowerCase().replace(/₂/g, '2').replace(/(\d)\s+(?=ml|mg|mcg|g\b)/g, '$1')
    .replace(/\b(ab|a|b|o)\s*(negative|positive)\b/g, (_, type, sign) => type + (sign === 'negative' ? '-' : '+'))
    .replace(/([a-z])-(?=[a-z])/g, '$1').replace(/[^a-z0-9+%-]+/g, ' ').trim();
  const groups = [...document.querySelectorAll('.item-group')].map(section => {
    const name = section.querySelector('h2').textContent;
    const cards = [...section.querySelectorAll('.item-slot')].map(slot => {
      const button = slot.querySelector('.item-card'), thumb = button.querySelector('img');
      const place = button.querySelector('.item-place'), title = button.querySelector('strong').textContent;
      const purpose = button.querySelector('.item-use').textContent;
      const base = normalize([name, title, purpose, button.dataset.tags].join(' '));
      const variants = [...slot.querySelector('template').content.querySelectorAll('option')].map(option => ({
        option, places: option.dataset.places.split('|'),
        text: normalize([base, option.text, option.value, option.dataset.places].join(' '))
      }));
      let matches = variants;
      button.addEventListener('click', () => {
        byId('title').textContent = title;
        byId('purpose').textContent = purpose;
        const guide = slot.querySelector('a'), more = byId('guide');
        more.hidden = !guide;
        if (guide) more.href = guide.href;
        variant.replaceChildren(...matches.map(v => v.option.cloneNode(true)));
        variant.parentElement.hidden = matches.length === 1;
        const repeat = matches.length === 1 && variant.selectedOptions[0].text === title;
        byId('inventory').hidden = repeat;
        byId('name').hidden = repeat || matches.length !== 1;
        displayVariant();
        dialog.showModal();
        dialog.scrollTop = 0;
      });
      return (terms, where) => {
        matches = variants.filter(v => (!where || v.places.includes(where)) &&
          terms.every(term => v.text.includes(term)));
        slot.hidden = !matches.length;
        if (slot.hidden) return 0;
        const first = matches[0];
        place.textContent = where || first.places[0];
        if (thumb.getAttribute('src') !== first.option.dataset.src) thumb.src = first.option.dataset.src;
        return 1;
      };
    });
    return (terms, group, where) => {
      const size = group && group !== name ? 0 : cards.reduce((n, run) => n + run(terms, where), 0);
      section.hidden = !size;
      return size;
    };
  });

  function displayVariant() {
    const selected = variant.selectedOptions[0];
    preview.src = selected.dataset.src;
    preview.alt = selected.text;
    preview.parentElement.classList.toggle('is-photo', !selected.dataset.src.startsWith('img/items/'));
    byId('name').textContent = selected.text;
    byId('places').replaceChildren(...selected.dataset.places.split('|').map(label => {
      const li = document.createElement('li');
      li.textContent = label;
      return li;
    }));
    stock.hidden = !selected.dataset.stock;
  }
  function filter(reposition = true) {
    const words = normalize(search.value).split(' ').filter(Boolean);
    const n = groups.reduce((sum, run) => sum + run(words, category.value, locationFilter.value), 0);
    byId('count').textContent = n + (n === 1 ? ' item' : ' items');
    byId('empty').hidden = n !== 0;
    reset.hidden = !(search.value || category.value || locationFilter.value);
    if (reposition) {
      if (location.hash.startsWith('#item-')) history.replaceState(null, '', location.href.split('#')[0]);
      const offset = parseFloat(getComputedStyle(tools).top) || 0;
      const start = tools.previousElementSibling.getBoundingClientRect().bottom - offset;
      if (start < 0) window.scrollBy({top: start, behavior: 'instant'});
    }
  }
  function clear(where = '', reposition = true) {
    search.value = category.value = '';
    locationFilter.value = where;
    filter(reposition);
  }
  search.addEventListener('input', () => filter());
  for (const field of [category, locationFilter]) field.addEventListener('change', () => filter());
  reset.addEventListener('click', () => { clear(); search.focus({preventScroll:true}); });
  variant.addEventListener('change', displayVariant);
  stock.addEventListener('click', () => {
    const origin = variant.selectedOptions[0].dataset.stock;
    dialog.close();
    clear(origin);
    locationFilter.focus({preventScroll:true});
  });
  dialog.querySelector('.item-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.classList.contains('item-slot')) {
      clear('', false);
      target.scrollIntoView({block:'center'});
    }
  });
  window.addEventListener('pageshow', () => filter(false));
})();
