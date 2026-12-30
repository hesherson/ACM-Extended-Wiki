// Each recipe keeps its original table cells for printing and offline use.
// The disclosure reads its preview from those same cells, including the
// distinct amounts and final volumes for the two epinephrine stocks.
(() => {
  const guide = document.querySelector('[data-infusion-guide]');
  const recipes = document.querySelector('[data-infusion-recipes]');
  if (!guide || !recipes) return;
  const compact = cell => cell.querySelector('.table-value').textContent.trim().replace(/(\d)\s+(?=mcg|mg|mL|g\b)/g,'$1');
  const append = (parent,tag,label) => {
    const el = document.createElement(tag);
    if (label) el.textContent = label;
    parent.append(el);
    return el;
  };
  const rows = [...recipes.querySelectorAll('tr[data-infusion]')];
  const risks = [...guide.querySelectorAll('.infusion-guide')];
  for (const row of rows) {
    const table = row.closest('table');
    table.classList.add('recipe-list');
    const cells = row.cells;
    for (const cell of [...cells].slice(1,-1)) {
      cell.querySelector('.table-value').textContent = compact(cell);
    }
    const title = cells[0].querySelector('.table-value');
    const link = title.querySelector('a');
    const disclosure = append(title,'details');
    disclosure.className = 'recipe-entry wiki-disclosure';
    const summary = append(disclosure,'summary');
    const image = append(summary,'img');
    image.alt = '';
    image.src = row.dataset.art;
    image.width = 34;
    image.height = 40;
    const risk = document.getElementById(link.hash.slice(1));
    if (risk && !risk.querySelector('.infusion-art')) {
      const icon = image.cloneNode();
      icon.className = 'infusion-art';
      risk.querySelector('.dd-mark').after(icon);
    }
    append(summary,'strong',link.textContent);
    const amount = cells.length === 7 ? 2 : 1;
    const result = cells.length - 2;
    for (const i of [amount,result]) {
      const value = append(summary,'bdi',compact(cells[i]));
      value.translate = false;
      table.tHead.rows[0].cells[i].className = i === amount ? 'recipe-amount' : 'recipe-result';
    }
    // Keep the original risk destination and add the corresponding medication.
    const links = append(disclosure,'div');
    links.className = 'recipe-links';
    const medication = append(links,'a','Medications');
    medication.href = 'medications.html#d-' + row.id.slice('infusion-'.length);
    link.textContent = 'Infusion doses and limits';
    links.append(link);
  }
  // A matched drug name takes precedence over incidental mentions of it
  // in other drugs' cautions. Fall back to translated effects and aliases.
  function setup(section, key, items, extras) {
    const get = suffix => section.querySelector('[data-'+key+'-'+suffix+']');
    const input = get('filter'), empty = get('empty'), expand = get('expand'), count = get('count');
    const clear = section.querySelector('[data-infusion-clear]');
    const cards = items.map(item => ({
      item, disclosure: item.matches('details') ? item : item.querySelector('details'),
      name:item.dataset.infusionName || item.dataset.infusion
    }));
    let visible = cards;
    function status() {
      expand.disabled = !visible.length;
      const open = visible.length && visible.every(row => row.disclosure.open);
      expand.textContent = WikiLanguage.text(open ? 'Collapse visible' : 'Expand visible');
      count.textContent = visible.length + ' / ' + cards.length;
    }
    function filter() {
      const query = input.value.trim().toLowerCase();
      const normalize = s => s.toLowerCase().replace(/\s+/g,' ');
      const direct = query && cards.filter(({name}) => name.toLowerCase().startsWith(query) ||
        normalize(WikiLanguage.text(name)).startsWith(query) || WikiMatch.rank(query,{name}) > 0);
      visible = !query ? cards : direct.length ? direct :
        cards.filter(({item}) => normalize(item.textContent).includes(query));
      for (const card of cards) card.item.toggleAttribute('data-filtered',!visible.includes(card));
      clear.hidden = !input.value;
      empty.hidden = !!visible.length;
      extras?.(visible.map(card => card.item));
      status();
    }
    function reset() {
      input.value = '';
      filter();
      input.focus({preventScroll:true});
    }
    input.addEventListener('input',filter);
    clear.addEventListener('click',reset);
    expand.translate = false;
    expand.addEventListener('click',() => {
      const open = !visible.every(row => row.disclosure.open);
      visible.forEach(row => { row.disclosure.open = open; });
      status();
    });
    for (const row of cards) row.disclosure.addEventListener('toggle',status);
    section.addEventListener('keydown',event => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const from = event.target === input ? -1 : visible.findIndex(row => row.disclosure.firstElementChild === event.target);
      if (from === -1 && event.target !== input) return;
      if (event.key === 'Escape' && (input.value || from !== -1)) {
        event.preventDefault();
        reset();
      } else if (['ArrowDown','ArrowUp'].includes(event.key) || (from === -1 && event.key === 'Enter')) {
        if (!visible.length) return;
        event.preventDefault();
        const i = event.key === 'ArrowUp' ? (from === -1 ? visible.length-1 : from-1) :
          Math.min(from+1,visible.length-1);
        if (i < 0) return input.focus();
        const choice = visible[i].disclosure;
        if (event.key === 'Enter') choice.open = true;
        choice.firstElementChild.focus({preventScroll:true});
        choice.firstElementChild.scrollIntoView({block:event.key === 'Enter' ? 'start' : 'nearest'});
      }
    });
    function reveal() {
      const card = cards.find(row => '#' + row.item.id === location.hash);
      if (!card || (view.resuming && !view.ready)) return;
      input.value = '';
      filter();
      card.disclosure.open = true;
    }
    listen(window,'wiki-language-change',filter);
    listen(window,'hashchange',reveal);
    get('controls').hidden = false;
    filter();
    reveal();
  }
  const [saline,premix] = recipes.querySelectorAll('.recipe-list');
  const stockNote = recipes.querySelector('.reference-note');
  const premixHeading = premix.closest('.info-body')?.previousElementSibling;
  setup(recipes,'recipe',rows,visible => {
    const hasSaline = visible.some(row => saline.contains(row));
    const hasPremix = visible.some(row => premix.contains(row));
    const hide = (el,when) => el?.toggleAttribute('data-filtered',when);
    hide(saline.closest('.scroll'),!hasSaline);
    hide(recipes.querySelector('[data-recipe-intro]'),!hasSaline);
    hide(stockNote,!visible.some(row => row.id.startsWith('infusion-epinephrine')));
    hide(premix.closest('.info-body'),!hasPremix);
    hide(premixHeading,!hasPremix);
    hide(recipes.querySelector('.reading-block'),!hasPremix);
  });
  setup(guide,'infusion',risks);
})();
