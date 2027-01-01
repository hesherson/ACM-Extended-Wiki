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

  // The audio track includes the opening guide. Each thump lands at the
  // compression frame of neck-slam, 54% of the way through the word.
  const revealAt = 2240, spacing = 140, slamTime = 320;
  function shake(message) {
    const count = message.childElementCount;
    const impact = slamTime * .54;
    const duration = impact + (count - 1) * spacing + 240;
    const frames = [];
    for (let i = 0; i < count; i++) {
      const time = impact + i * spacing;
      const last = i === count - 1;
      const force = last ? 2 : 1;
      const side = i % 2 ? -1 : 1;
      function kick(ms,x,y) {
        frames.push({
          offset:(time + ms) / duration,
          transform:`translate3d(${x * side * force}px,${y * force}px,0)`
        });
      }
      kick(-10,0,0);
      kick(4,1.5,3.5);
      kick(30,-1,-2);
      kick(58,.6,1);
      if (last) {
        kick(94,-.45,-.8);
        kick(143,.25,.4);
      }
      kick(last ? 240 : 110,0,0);
    }
    message.animate(frames,{id:'neck-shake',duration});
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

    // Start playback inside the user gesture, including on phones. The mix
    // peaks at 25% even on devices where media volume is hardware controlled.
    const sound = reduced ? null : new Audio('audio/neck-slam.mp3');
    const started = performance.now();
    const silence = () => sound?.pause();
    if (sound) {
      sound.play().catch(() => {}); // Keep the animation if a browser blocks audio.
      window.addEventListener('pagehide',silence);
      document.addEventListener('visibilitychange',silence);
    }

    // Native modal focus blocks the underlying shortcuts. Returning via the
    // ordinary Home link also restores the sidebar and the offline reader.
    function remove() {
      silence();
      window.removeEventListener('pagehide',silence);
      document.removeEventListener('visibilitychange',silence);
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
    function reveal() {
      if (!dialog.open) return;
      // The audio clock includes device startup latency. Wait for its cue,
      // but never strand the reader if the track is blocked or stalled.
      const late = performance.now() - started - revealAt;
      if (sound && !sound.paused && sound.currentTime * 1000 < revealAt) {
        if (late < 450) return view.requestAnimationFrame(reveal);
        silence();
      }
      guide.hidden = true;
      const message = dialog.querySelector('.neck-message');
      message.style.setProperty('--fade-at',Math.max(2300,2800 - late)+'ms');
      message.style.setProperty('--slam-time',slamTime+'ms');
      for (const [i,word] of "NO YOU CAN'T TQ THE NECK DUMBASS!".split(' ').entries()) {
        const line = document.createElement('span');
        line.style.setProperty('--beat',i*spacing+'ms');
        line.textContent = word;
        message.append(line,' ');
      }
      if (!reduced) shake(message);
    }
    view.setTimeout(reveal,reduced ? 1300 : revealAt);
    view.setTimeout(home,reduced ? 4100 : 5300);
  }
  return {matches,open};
})();
