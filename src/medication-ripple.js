// Keep the effect in the viewport. Applying a filter to the reader would
// move fixed menus and change the hit area under a repeating pointer.
function medicationRipple(entries) {
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const mist = document.createElement('div');
  const bloom = document.createElement('div');
  mist.className = 'med-mist';
  bloom.className = 'med-bloom';
  for (const layer of [mist,bloom]) layer.setAttribute('aria-hidden','true');
  let taps = 0, last, fade, end;
  function reset() {
    clearTimeout(fade);
    clearTimeout(end);
    mist.remove();
    bloom.remove();
    taps = 0;
  }
  viewCleanup(reset);
  listen(reduced,'change',reset);
  listen(document,'visibilitychange',reset);
  listen(window,'keydown',e => { if (e.key === 'Escape') reset(); });

  function pulse(entry) {
    if (reduced.matches) return;
    if (last !== entry) taps = 0;
    last = entry;
    taps = Math.min(50,taps+1);
    const intensity = taps/50;
    for (const face of [entry.ripple,entry.link.querySelector('span')]) {
      for (const a of face.getAnimations()) if (a.id === 'med-press') a.cancel();
      face.animate({scale:['.95','1']},{id:'med-press',duration:150,easing:'ease-out'});
    }
    clearTimeout(fade);
    clearTimeout(end);
    if (!mist.isConnected) document.body.append(mist,bloom);
    mist.style.setProperty('--strength',intensity);
    mist.style.opacity = .36+.64*intensity;
    bloom.style.opacity = .075+.48*intensity;
    fade = setTimeout(() => {
      mist.style.opacity = bloom.style.opacity = 0;
      end = setTimeout(reset,420);
    },260);
  }

  for (const entry of entries) {
    if (!['d-ketamine','d-esketamine'].includes(entry.card.id)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'med-ripple-name';
    const label = [...entry.name.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
    label.replaceWith(button);
    button.append(label);
    entry.ripple = button;
    button.addEventListener('click',() => pulse(entry));
    entry.link.classList.add('med-ripple-row');
    entry.link.addEventListener('click',event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button) return;
      pulse(entry);
      if (location.hash === entry.link.hash) event.preventDefault();
    });
  }
  return entry => { if (entry.ripple) pulse(entry); };
}
