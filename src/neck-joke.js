// A search result only. It never becomes a real guide, history target or bookmark.
const NeckJoke = (() => {
  function matches(text) {
    // Require a phrase connecting the two terms. A list of injuries or
    // unrelated equipment in the same question should still be searchable.
    return /\bneck (?:tourniquets?|tqs?)\b/.test(text) ||
      /\b(?:tourniquets?|tqs?) (?:(?:around|round|on|onto|to|for|over|at|across) )?(?:(?:the|a|an|my|your|their|his|her|our|someone|somebody|own|player|buddy|friend|teammate|patient|casualty) ){0,2}neck\b/.test(text);
  }

  function tumble(guide) {
    for (const line of guide.querySelectorAll('h1,h2,strong,small,b')) {
      const words = line.textContent.split(' ');
      line.replaceChildren();
      for (const word of words) {
        const group = document.createElement('span');
        for (const letter of word) {
          const glyph = document.createElement('i');
          glyph.textContent = letter;
          glyph.style.setProperty('--delay',Math.round(Math.random()*220)+'ms');
          glyph.style.setProperty('--drift',Math.round(Math.random()*140-70)+'px');
          glyph.style.setProperty('--spin',Math.round(Math.random()*330-165)+'deg');
          group.append(glyph);
        }
        if (line.childNodes.length) line.append(' ');
        line.append(group);
      }
    }
  }

  function open(view) {
    if (view.signal.aborted || document.querySelector('.neck-joke[open]')) return;
    if (document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dialog = document.createElement('dialog');
    dialog.className = 'neck-joke';
    dialog.lang = 'en';
    dialog.dir = 'ltr';
    dialog.translate = false;
    dialog.setAttribute('aria-label','Neck Tourniquet');
    dialog.innerHTML = '<div class="neck-guide" aria-hidden="true"><div>' +
      '<h1>Bleeding control</h1><h2>Neck Tourniquet</h2>' +
      '<div class="neck-block"><b>Equipment</b>' +
      '<div class="neck-gear"><img src="img/items/tourniquet_ca.png" width="64" height="64" alt="">' +
      '<strong>Tourniquet (CAT)</strong><small>Weight: 45g / 1MU</small></div>' +
      '<b>Requirements</b><div class="neck-loading"></div>' +
      '<b>Procedure</b><div class="neck-loading"></div></div></div></div>' +
      '<div class="neck-message" role="status"></div>';
    const guide = dialog.querySelector('.neck-guide');
    if (!reduced) tumble(guide);
    document.body.append(dialog);
    dialog.showModal();

    // Native modal focus blocks the underlying shortcuts. Returning via the
    // ordinary Home link also restores the sidebar and the offline reader.
    function remove() {
      dialog.close();
      dialog.remove();
      view.signal.removeEventListener('abort',remove);
    }
    function home() {
      if (!dialog.open) return;
      remove();
      document.querySelector('#sideNav .brand-text[href="index.html"]').click();
    }
    dialog.addEventListener('cancel',event => { event.preventDefault(); home(); });
    view.signal.addEventListener('abort',remove,{once:true});
    view.setTimeout(() => {
      if (!dialog.open) return;
      guide.hidden = true;
      const message = dialog.querySelector('.neck-message');
      for (const [i,word] of "NO YOU CAN'T TQ THE NECK DUMBASS!".split(' ').entries()) {
        const line = document.createElement('span');
        line.style.setProperty('--beat',i*140+'ms');
        line.textContent = word;
        message.append(line,' ');
      }
    },reduced ? 1300 : 2240);
    view.setTimeout(home,reduced ? 4100 : 5300);
  }
  return {matches,open};
})();
