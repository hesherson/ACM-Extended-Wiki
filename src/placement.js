// Anchor each leader to its translated label. The body and attachment
// points keep their original proportions, even when a label wraps.
for (const map of document.querySelectorAll('.sensor-body')) {
  const keys = [...map.querySelectorAll('g')].map(group => {
    const row = map.parentElement.querySelector(':scope > .' + group.getAttribute('class'));
    const dots = [...group.querySelectorAll('circle')];
    const path = group.querySelector('path');
    const focus = () => group.classList.add('site-focus');
    const blur = () => {
      if (!row.matches(':hover,:focus-within') && !group.matches(':hover')) group.classList.remove('site-focus');
    };
    row.addEventListener('pointerenter',focus);
    row.addEventListener('pointerleave',blur);
    row.addEventListener('focusin',focus);
    row.addEventListener('focusout',blur);
    // The text remains the keyboard and screen reader target. Avoid guessing
    // between actions when a region contains more than one destination.
    if (row.matches('a')) {
      group.dataset.jump = '';
      for (const dot of dots) {
        const hit = dot.cloneNode();
        hit.classList.add('hit');
        group.append(hit);
      }
      group.addEventListener('click',()=>row.click());
      group.addEventListener('pointerenter',()=>{focus();row.classList.add('site-focus');});
      group.addEventListener('pointerleave',()=>{blur();row.classList.remove('site-focus');});
    }
    return {row,path,x:dots.at(-1).cx.baseVal.value,y:dots[0].cy.baseVal.value};
  });
  const align = new ResizeObserver(() => {
    const rect = map.getBoundingClientRect();
    if (!rect.width) return;
    const view = map.viewBox.baseVal;
    const targets = keys.map(({row}) => {
      const box = row.getBoundingClientRect();
      return Math.round(view.y + (box.top + box.height / 2 - rect.top) * view.width / rect.width);
    });
    // Straight leaders clear the silhouette before turning toward the text.
    // Leave room above the sternal site for the two shoulder markers.
    keys.forEach(({path,x,y}, i) => {
      const edge = view.x + view.width, target = targets[i];
      const exit = Math.min(337,edge-32);
      const lift = path.parentNode.classList.contains('site-sternum') ? Math.min(22,Math.max(0,target-y)) : 0;
      path.setAttribute('d', 'M'+x+' '+y+'l'+lift+' '+lift+'H'+exit+'L'+(edge-16)+' '+target+'H'+edge);
    });
  });
  align.observe(map);
  for (const {row} of keys) align.observe(row);
}
