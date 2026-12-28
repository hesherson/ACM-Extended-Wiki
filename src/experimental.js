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
  const storageKey = 'acmeExperimental';
  const returnKey = storageKey + '.return';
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
        '<a href="index.html#' + id + '">' + label + '</a>').join('') + '</div>';
    experiments.append(group);
  }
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

  // Use a tab-local bookmark only for a return from an experiment. An
  // ordinary guide link or shared preview must never redirect on its own.
  let saved;
  function remember() {
    saved = {
      url:location.href, y:scrollY, top:library.scrollTop, side:side.scrollTop,
      groups:[...library.querySelectorAll('details')].map(el => el.open),
      expanded:[...library.querySelectorAll('button[aria-expanded=true]')].map(el => el.getAttribute('aria-controls'))
    };
    try { sessionStorage.setItem(returnKey,JSON.stringify(saved)); } catch {}
  }
  function bookmark() {
    try { return saved || JSON.parse(sessionStorage.getItem(returnKey)); } catch { return null; }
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

  function active(on, animate=false, state=null) {
    root.classList.toggle('experimental',on);
    toggle.setAttribute('aria-pressed',String(on));
    try {
      if (on) localStorage.setItem(storageKey,'1');
      else localStorage.removeItem(storageKey);
    } catch {}
    return switchTree(on,animate,state);
  }
  function show() {
    root.classList.toggle('zone-view',!!inZone());
    root.classList.toggle('scan-view',!!zone && location.hash === '#efast');
    root.classList.toggle('scan-help',!!zone && location.hash === '#efast-controls');
    if (!inZone()) return;
    if (!root.classList.contains('experimental')) active(true);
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
    requestAnimationFrame(() => {
      if (!inZone()) return;
      const focus = tabs.some(tab => tab.hash === id) ? zone : target;
      focus.scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  async function leave() {
    const preview = inZone();
    const state = bookmark();
    const source = state && new URL(state.url);
    const samePage = source?.pathname === location.pathname;
    const returning = preview && source && !samePage &&
      new URL('.',source).href === new URL('.',location.href).href &&
      /^[\w-]+\.html$/.test(source.pathname.split('/').pop());
    root.classList.remove('zone-view','scan-view','scan-help');
    const done = active(false,true,samePage ? state : null);
    if (preview) {
      history.replaceState(history.state,'',samePage ? source.href : location.pathname + location.search);
      window.scrollTo({top:samePage ? state.y : 0,behavior:'instant'});
    }
    if (returning) {
      await done;
      if (root.classList.contains('experimental')) return;
      try { sessionStorage.setItem(returnKey,JSON.stringify({...state,restore:true})); } catch {}
      location.replace(source.href);
    } else {
      saved = null;
      try { sessionStorage.removeItem(returnKey); } catch {}
    }
  }
  toggle.addEventListener('click', () => {
    if (root.classList.contains('experimental')) return leave();
    remember();
    active(true,true);
    if (zone) {
      history.pushState(history.state,'','#experimental-zone');
      show();
    }
  });
  for (const link of [...tabs,...destinations]) link.addEventListener('click',event => {
    if (!zone || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button) return;
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(history.state,'',link.hash);
    show();
  });
  window.addEventListener('hashchange',show);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (inZone()) show();
    else {
      try { active(localStorage.getItem(storageKey) === '1'); } catch {}
    }
  });
  root.classList.add('zone-ready');
  const on = root.classList.contains('experimental');
  active(on);
  const previous = bookmark();
  if (!on && previous?.restore && previous.url === location.href) {
    try { sessionStorage.removeItem(returnKey); } catch {}
    window.addEventListener('load',async () => {
      await window.WikiLanguage?.ready;
      await document.fonts.ready;
      // The initial anchor handler runs on the first frame. Restore the
      // exact point within the skill once that handler has positioned it.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (location.href !== previous.url) return;
        restore(previous);
        window.scrollTo({top:previous.y,behavior:'instant'});
      }));
    },{once:true});
  }
  if (zone) {
    if (inZone()) show();
    else {
      tabs[0].setAttribute('aria-current','true');
      zone.querySelector('section:last-child').hidden = true;
    }
  }
})();
