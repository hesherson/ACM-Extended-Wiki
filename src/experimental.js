// The preview has its own tree. Keep the original nodes, open branches,
// listeners and reading position intact while the other tree is in use.
(() => {
  'use strict';
  const root = document.documentElement;
  const zone = document.getElementById('experimental-zone');
  const toggle = document.querySelector('.zone-link');
  const shortcuts = document.querySelector('.shortcuts');
  const side = toggle.closest('.side');
  const topics = document.querySelector('.topic-bar');
  const library = document.querySelector('.library');
  const tabs = [...document.querySelectorAll('.zone-tabs a')];
  const preview = document.getElementById('previewContent');
  const skip = document.querySelector('.skip-link');
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  const bar = document.createElement('div');
  bar.className = 'topic-bar experiment-bar';
  bar.innerHTML = '<strong id="experiment-label">Ongoing Experiments</strong>';
  const experiments = document.createElement('nav');
  experiments.className = 'nav library experiment-list';
  experiments.setAttribute('aria-labelledby','experiment-label');
  const entries = [
    ['Torso zones', [['torso-zones','About the experiment'],['wound-locations','Wound locations'],['why-the-side-matters','Why the side matters']]],
    ['eFAST', [['efast','Simulator'],['efast-controls','In game']]]
  ];
  for (const [name,links] of entries) {
    const group = document.createElement('details');
    group.className = 'nav-topic';
    group.open = true;
    group.innerHTML = '<summary><span class="topic-label">' + name + '</span></summary>' +
      '<div class="guide-jumps">' + links.map(([id,label]) =>
        '<a href="#' + id + '"><span class="tree-label"><span>' + label + '</span></span></a>').join('') + '</div>';
    experiments.append(group);
  }
  traceTree(experiments);
  const destinations = [...experiments.querySelectorAll('a')];
  const shortScreen = matchMedia('(min-width:820px) and (max-height:550px)');
  function fitExperiments() {
    if (!shortScreen.matches || !inZone()) return;
    for (const group of experiments.querySelectorAll('details')) {
      group.open = !!group.querySelector('[aria-current="location"]');
    }
  }
  shortScreen.addEventListener('change',fitExperiments);
  const selectedId = () => location.hash === '#experimental-zone' ? '#torso-zones' : location.hash;
  const inZone = () => zone && destinations.some(a => a.hash === selectedId());

  // Store the return point only on the preview's history entry. Opening
  // an unrelated guide in this or another tab must always open the reader.
  let saved = history.state?.acmeReader;
  let reloaded = !!saved;
  function remember() {
    saved = {
      hash:location.hash, y:scrollY, top:library.scrollTop, side:side.scrollTop,
      groups:[...library.querySelectorAll('details')].map(el => el.open),
      expanded:[...library.querySelectorAll('button[aria-expanded=true]')].map(el => el.getAttribute('aria-controls'))
    };
  }
  function restore(state, defer=false) {
    if (!state) return;
    // Let the restored branch sizes settle without auto-revealing the
    // current skill over the reader's intentionally scrolled position.
    library.setAttribute('data-restoring','');
    const ticket = transition;
    if (!defer) requestAnimationFrame(() => requestAnimationFrame(() => {
      if (ticket === transition) library.removeAttribute('data-restoring');
    }));
    library.querySelectorAll('details').forEach((el,i) => { el.open = !!state.groups[i]; });
    for (const button of library.querySelectorAll('button[aria-expanded]')) {
      const id = button.getAttribute('aria-controls');
      const open = state.expanded.includes(id);
      button.setAttribute('aria-expanded', String(open));
      document.getElementById(id).inert = !open;
    }
    library.scrollTop = state.top;
    side.scrollTop = state.side;
  }

  let transition = 0;
  const animations = new Set();
  function play(el,id,frames,duration,delay=0) {
    const effect = el.animate(frames, {duration, delay, id, easing:'cubic-bezier(.25,.72,.23,1)', fill:'both'});
    animations.add(effect);
    return effect.finished.catch(() => {});
  }
  function stop() {
    for (const effect of animations) effect.cancel();
    animations.clear();
  }
  async function switchTree(on, animate, state) {
    const ticket = ++transition;
    stop();
    library.removeAttribute('data-restoring');
    const oldList = side.querySelector('.library');
    const oldBar = side.querySelector('.topic-bar');
    const newList = on ? experiments : library;
    const newBar = on ? bar : topics;
    const moving = animate && motion.matches && !!toggle.animate && oldList !== newList;
    const folded = {clipPath:'inset(0 0 100% 0)',opacity:0,transform:'translateY(-12px)'};
    const full = {clipPath:'inset(0 0 0% 0)',opacity:1,transform:'translateY(0)'};
    shortcuts.inert = on || moving;
    oldList.inert = moving;
    if (moving) {
      // The button follows the bottom edge of the shortcuts as it wipes.
      shortcuts.hidden = false;
      const height = shortcuts.getBoundingClientRect().height;
      const gap = parseFloat(getComputedStyle(side).rowGap) || 0;
      const unfolded = {height:height+'px',marginBottom:'0px',paddingBottom:getComputedStyle(shortcuts).paddingBottom,opacity:1};
      const rolled = {height:'0px',marginBottom:-gap+'px',paddingBottom:'0px',opacity:0};
      const wipe = on ? [unfolded,rolled] : [rolled,unfolded];
      play(oldBar,'zone-label-out',[{opacity:1},{opacity:0}],135);
      play(oldList,'zone-fold',[full,folded],225);
      await play(shortcuts,'zone-wipe',wipe,380,on ? 0 : 90);
      if (ticket !== transition) return;
    }
    stop();
    if (on && !shortcuts.hidden)
      side.style.setProperty('--zone-space',getComputedStyle(shortcuts).marginTop);
    shortcuts.hidden = shortcuts.inert = on;
    oldList.inert = false;
    if (oldList !== newList) {
      oldBar.replaceWith(newBar);
      oldList.replaceWith(newList);
    }
    if (!on) restore(state,moving);
    if (moving) {
      play(newBar,'zone-label-in',[{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],180);
      await play(newList,'zone-unfold',[folded,full],300,35);
      if (ticket !== transition) return;
      stop();
      if (!on && state) restore(state);
    }
  }

  function active(on, animate=false) {
    // Switch both reading surfaces in one task, before the sidebar wipe.
    // Keep live forms, tour positions and translated nodes for the return.
    if (animate && document.body.classList.contains('nav-open')) {
      document.getElementById('navBtn').click();
    }
    const article = document.getElementById('mainContent');
    if (on) article.querySelectorAll('video').forEach(clip => clip.pause());
    article.hidden = on;
    preview.classList.toggle('main',on);
    preview.classList.toggle('page-index',on);
    preview.hidden = !on;
    root.classList.toggle('zone-view',on);
    root.classList.toggle('experimental',on);
    root.classList.toggle('scan-view',on && location.hash === '#efast');
    root.classList.toggle('scan-help',on && location.hash === '#efast-controls');
    skip.setAttribute('href',on ? '#experimental-zone' : '#mainContent');
    toggle.setAttribute('aria-pressed',String(on));
    if (on) {
      window.scrollTo({top:0,behavior:'instant'});
      document.getElementById('glpop').hidden = true;
    }
    return switchTree(on,animate && !side.inert,on ? null : saved);
  }
  function show() {
    root.classList.toggle('scan-view',location.hash === '#efast');
    root.classList.toggle('scan-help',location.hash === '#efast-controls');
    const id = selectedId();
    const target = document.getElementById(id.slice(1));
    const panel = target.closest('#experimental-zone > section');
    for (const tab of tabs) {
      const section = document.getElementById(tab.hash.slice(1)).closest('section');
      tab.setAttribute('aria-current',String(section === panel));
      section.hidden = section !== panel;
    }
    for (const link of destinations) {
      const current = link.hash === id;
      link.classList.toggle('on',current);
      if (current) {
        link.setAttribute('aria-current','location');
        link.closest('details').open = true;
      } else link.removeAttribute('aria-current');
    }
    fitExperiments();
    window.WikiPageEntry(panel);
    if (tabs.some(tab => tab.hash === id)) preview.scrollTop = 0;
    else target.scrollIntoView({block:'start',behavior:'instant'});
  }

  function leave(replace) {
    const origin = saved;
    const previous = location.href;
    if (replace) {
      const {acmeReader, ...state} = history.state || {};
      history.replaceState(state,'',location.pathname + location.search + (origin?.hash || ''));
    }
    active(false,true);
    window.WikiPageEntry(document.getElementById('mainContent'));
    saved = null;
    // A reload initialized the hidden guide at its first topic. Reopen the
    // saved anchor using its normal lesson, medication or inventory handler.
    if (reloaded && origin?.hash) {
      window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL:previous,newURL:location.href}));
    }
    reloaded = false;
    const y = origin?.y || 0;
    window.scrollTo({top:y,behavior:'instant'});
    requestAnimationFrame(() => {
      if (!inZone() && Math.abs(scrollY-y)>1) window.scrollTo({top:y,behavior:'instant'});
    });
  }
  // A link or browser history can also take the reader straight to another
  // article. Reattach the original tree before the reader binds that article.
  window.addEventListener('wiki:leave-preview', () => {
    active(false,false);
    saved = null;
    reloaded = false;
  });
  skip.addEventListener('click',event => {
    if (!inZone()) return;
    event.preventDefault();
    zone.focus({preventScroll:true});
  });
  toggle.addEventListener('click', () => {
    if (inZone()) return leave(true);
    remember();
    history.pushState({...history.state,acmeReader:saved},'','#experimental-zone');
    active(true,true);
    show();
  });
  for (const link of [...tabs,...destinations]) link.addEventListener('click',event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button) return;
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(history.state,'',link.hash);
    show();
  });
  // Only the visible surface should react when moving through experiment
  // history. In particular, an ultrasound tab is not a new guide lesson.
  window.addEventListener('hashchange',event => {
    if (inZone()) {
      event.stopImmediatePropagation();
      if (preview.hidden && !history.state?.acmeReader && !saved) {
        remember();
        saved.hash = new URL(event.oldURL).hash;
      }
      saved = history.state?.acmeReader || saved;
      if (preview.hidden) active(true,true);
      show();
    } else if (!preview.hidden) {
      if (!reloaded && saved?.hash === location.hash) event.stopImmediatePropagation();
      leave(false);
    }
  },true);
  root.classList.add('zone-ready');
  active(inZone());
  if (inZone()) show();
})();
