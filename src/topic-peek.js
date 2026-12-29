// Reuse translated labels without opening a branch or cloning its links.
(() => {
  const desktop = matchMedia('(min-width:820px) and (any-hover:hover)');
  const rows = '.library .guide-row,.library .skill-branch,:is(.library,.guide-rail) .nav-topic>summary';
  let row, rowTop, timer, preview;

  function labels(el) {
    if (el.matches('summary')) {
      const section = el.parentElement;
      if (section.open) return [];
      const guides = section.querySelectorAll('.guide-row>a,.practice-entry');
      // A single guide often has the same name as its topic. Show its skills.
      if (guides.length === 1) {
        const steps = section.querySelectorAll('.guide-jumps>a,.guide-jumps>.jump-label,.guide-jumps>.skill-branch>a');
        if (steps.length) return steps;
      }
      return guides.length ? guides : section.querySelectorAll('a');
    }
    const button = el.querySelector(':scope>button[aria-expanded=false]');
    const children = button && document.getElementById(button.getAttribute('aria-controls'));
    return children?.querySelectorAll(':scope>a,:scope>.jump-label,:scope>.skill-branch>a') || [];
  }

  function dismiss() {
    if (!row) return;
    clearTimeout(timer);
    row.removeAttribute('data-peeking');
    row = null;
    preview?.remove();
    preview = null;
  }

  function show() {
    if (!row?.isConnected || !row.matches(':hover') || !desktop.matches) return dismiss();
    const names = Array.from(labels(row), el => el.textContent.trim()).filter(Boolean);
    if (!names.length) return dismiss();
    const box = row.getBoundingClientRect();
    const rail = row.closest('.side,.guide-rail').getBoundingClientRect();
    const fromLeft = rail.left < innerWidth / 2;
    const gap = 10;
    preview = document.createElement('ul');
    preview.className = 'topic-peek';
    preview.setAttribute('aria-hidden','true');
    preview.setAttribute('translate','no');
    const count = Math.min(6, Math.max(1, Math.floor((innerHeight - 64) / 44)));
    const lines = names.slice(0,count);
    if (names.length > count) lines.push('+' + (names.length - count));
    for (const line of lines) {
      const item = document.createElement('li');
      item.textContent = line;
      preview.append(item);
    }
    document.body.append(preview);
    const left = fromLeft ? rail.right + gap : rail.left - gap - preview.offsetWidth;
    const top = (box.top + box.bottom - preview.offsetHeight) / 2;
    preview.style.left = Math.round(left) + 'px';
    preview.style.top = Math.max(gap,Math.min(top,innerHeight - preview.offsetHeight - gap)) + 'px';
    preview.style.setProperty('--peek-shift', fromLeft ? '-5px' : '5px');
  }

  listen(document, 'pointerover', event => {
    if (event.pointerType !== 'mouse' || !desktop.matches) return;
    const next = event.target.closest(rows);
    if (next === row || next?.contains(event.relatedTarget)) return;
    dismiss();
    if (!next || !labels(next).length) return;
    row = next;
    rowTop = row.getBoundingClientRect().top;
    row.setAttribute('data-peeking','');
    timer = setTimeout(show,470);
  });
  listen(document, 'pointerout', event => {
    if (row?.contains(event.target) && !row.contains(event.relatedTarget)) dismiss();
  });
  for (const type of ['pointerdown','keydown','focusout','visibilitychange']) listen(document,type,dismiss);
  for (const type of ['resize','blur','hashchange']) listen(window,type,dismiss);
  listen(window,'scroll',() => {
    // A scroll that brought this row under the pointer can be delivered
    // after pointerover. Ignore it if the row has not moved since entry.
    if (row && (preview || row.getBoundingClientRect().top !== rowTop)) dismiss();
  },{capture:true,passive:true});
  view.cleanup(dismiss);
})();
