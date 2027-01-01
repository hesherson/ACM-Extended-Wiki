// A short, replayable introduction using the actual controls on Home.
(() => {
  const launch = document.querySelector('.quick-tour-start');
  const startPage = launch.closest('.start-page');
  const side = document.getElementById('sideNav');
  const nav = document.getElementById('navBtn');
  const library = side.querySelector('.library');
  const phone = matchMedia('(max-width:819px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const tr = s => WikiLanguage.text(s);
  const steps = [
    ['.question-box .tb-wrap', 'Search by name or ask a question.'],
    ['.library .nav-topic > summary', 'Triple click a topic to bookmark it.', 'Hold a topic to bookmark it.'],
    ['.open-bookmarks', 'Right click selected text to save a snippet here.', 'Select text and tap Save highlight to keep it here.'],
    ['#statsToggle', 'Show extra charts and the code behind each topic.'],
    ['#nightBtn', 'Finder Mode highlights your saved topics and snippets.']
  ];
  const tour = document.createElement('dialog');
  tour.className = 'quick-tour';
  tour.translate = false;
  tour.setAttribute('aria-labelledby','quick-tip');
  tour.innerHTML = '<div class="tour-spot" aria-hidden="true"></div>'+
    '<svg class="tour-leader" aria-hidden="true"><path pathLength="1"/><circle r="3"/></svg>'+
    '<div class="tour-note"><div class="tour-head"><b></b><span></span></div>'+
    '<p id="quick-tip" aria-live="polite"></p>'+
    '<div class="tour-search" dir="auto" hidden inert aria-hidden="true">'+
      '<div class="tour-input"><span class="tour-question"></span>'+
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">'+
          '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg></div>'+
      '<div class="tour-result"></div><div class="tour-result"></div>'+
    '</div>'+
    '<div class="tour-bookmark" hidden inert aria-hidden="true">'+
      '<div class="tour-topic-row"><i></i><span class="tour-topic-name"></span>'+
        '<svg class="tour-ribbon" viewBox="0 0 24 24"><path d="M5 3h14v18l-7-4-7 4z"/></svg></div>'+
      '<div class="tour-tabs"><span class="tour-topics-tab"></span>'+
        '<span class="tour-bookmarks-tab"><span></span><small>1</small></span></div>'+
      '<div class="tour-saved-row"><svg viewBox="0 0 24 24"><path d="M9 5h1m4 0h1M9 10h1m4 0h1M9 15h1m4 0h1M9 20h1m4 0h1"/></svg>'+
        '<span class="tour-saved-name"></span><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></div>'+
      '<span class="tour-gesture"><svg viewBox="0 0 20 26"><path d="M2 2l16 13-7 1 4 7-4 2-4-8-5 5z"/></svg></span>'+
    '</div>'+
    '<div class="tour-example" dir="auto" hidden inert aria-hidden="true">'+
      '<div class="tour-passage"><b></b><div><span class="tour-excerpt"></span></div></div>'+
      '<div class="tour-menu"><span class="tour-save"></span><span class="tour-copy"></span></div>'+
    '</div>'+
    '<div class="tour-stats" dir="auto" hidden inert aria-hidden="true">'+
      '<div class="tour-tool"><img src="img/stats-nerd.png" width="26" height="26" alt=""><span></span><i></i></div>'+
      '<code class="tour-code" dir="ltr">((_map / _ref) <b>max</b> _lo) <b>min</b> _hi</code>'+
      '<div class="tour-plot" dir="ltr">'+
        '<svg class="tour-chart" viewBox="0 0 168 56">'+
          '<path d="M4 4V52H164M4 28H164"/><polyline pathLength="1"/><circle r="3.5"/></svg>'+
        '<div><span>MAP 90mmHg</span><strong></strong></div>'+
      '</div>'+
    '</div>'+
    '<div class="tour-finder" dir="auto" hidden inert aria-hidden="true">'+
      '<div class="tour-tool"><span></span></div>'+
      '<div class="tour-heading"></div><div class="tour-highlight"></div>'+
    '</div>'+
    '<div class="tour-actions">'+
    '<button class="tour-exit" type="button"></button><button class="tour-next" type="button"></button>'+
    '</div><div class="tour-wait" aria-hidden="true"></div></div>';
  document.body.append(tour);
  launch.hidden = false;
  const spot = tour.querySelector('.tour-spot'), note = tour.querySelector('.tour-note');
  const line = tour.querySelector('path'), dot = tour.querySelector('circle');
  const next = tour.querySelector('.tour-next'), exit = tour.querySelector('.tour-exit');
  const time = tour.querySelector('.tour-wait');
  const demos = [...note.querySelectorAll(':scope > [inert]')];
  const [search,bookmark,example,stats,finder] = demos;
  const passage = 'Open the bandage menu on the bleeding body part.';
  finder.querySelector('.tour-heading').append(bookmark.querySelector('.tour-ribbon').cloneNode(true));
  finder.querySelector('.tour-tool').prepend(document.querySelector('#nightBtn .finder-eye').cloneNode(true));

  // Reserve the full line before revealing characters or selecting words.
  function revealText(host,text,granularity,duration) {
    const parts = Intl.Segmenter
      ? Array.from(new Intl.Segmenter(document.documentElement.lang,{granularity}).segment(text),s=>s.segment)
      : Array.from(text);
    host.style.setProperty('--interval',duration/parts.length+'ms');
    host.replaceChildren(...parts.map((part,i)=>{
      const span = document.createElement('span');
      span.textContent = part;
      span.style.setProperty('--delay',(200+duration*i/parts.length)+'ms');
      return span;
    }));
  }
  function previewSearch() {
    revealText(search.querySelector('.tour-question'),tr('How do I start CPR?'),'grapheme',980);
    const [first,second] = search.querySelectorAll('.tour-result');
    first.textContent = tr('Start CPR');
    second.textContent = tr('CPR fatigue');
  }
  // Same pressure curve as the guide, with the code from fn_permHypoBleedMult.sqf.
  function previewStats() {
    stats.querySelector('.tour-tool span').textContent = tr('Stats for Nerds');
    const cfg = ACMEWiki.statsChart('pressure-bleeding');
    const y = x => 52 - 48 * cfg.values(x)[0] / cfg.ymax;
    const curve = Array.from({length:cfg.max},(_,i)=>(5+i)+','+y(i+1).toFixed(2));
    stats.querySelector('polyline').setAttribute('points',curve.join(' '));
    const dot = stats.querySelector('circle');
    dot.setAttribute('cx',94);
    dot.setAttribute('cy',y(90));
    const factor = cfg.values(90)[0].toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
    stats.querySelector('strong').textContent = tr('Bleeding')+' '+factor+cfg.valueUnit;
  }
  function previewFinder() {
    finder.querySelector('.tour-tool span').textContent = tr('Finder Mode');
    const heading = finder.querySelector('.tour-heading');
    heading.replaceChildren(heading.querySelector('svg'),tr('Direct Pressure'));
    finder.querySelector('.tour-highlight').textContent = tr(passage);
  }
  // Mirror the highlighted topic without firing real gestures or opening an account.
  function previewBookmark() {
    const name = document.querySelector(steps[1][0]).textContent.trim();
    bookmark.dir = getComputedStyle(side.querySelector('.library-switch')).direction;
    bookmark.querySelector('.tour-topics-tab').textContent = tr('Topics');
    bookmark.querySelector('.tour-bookmarks-tab span').textContent = tr('Bookmarks');
    bookmark.querySelector('.tour-topic-name').textContent = name;
    bookmark.querySelector('.tour-saved-name').textContent = name;
  }
  // Simulate a selection without changing the reader's selection or saved snippets.
  function previewSnippet(coarse) {
    example.querySelector('b').textContent = tr('Direct Pressure');
    revealText(example.querySelector('.tour-excerpt'),tr(passage),'word',750);
    example.querySelector('.tour-save').textContent = tr('Save highlight');
    const copy = example.querySelector('.tour-copy');
    copy.textContent = tr('Copy');
    copy.hidden = coarse;
  }
  let index = 0, saved, frame, target, started, remaining, timer, locked;
  const minimum = 2500;
  function drawer(wanted) {
    if (phone.matches && document.body.classList.contains('nav-open') !== wanted) nav.click();
  }
  function align() {
    if (!tour.open || !target) return;
    const w = tour.clientWidth, h = tour.clientHeight;
    const r = target.getBoundingClientRect();
    const x = Math.max(3,r.left-3), y = Math.max(3,r.top-3);
    const right = Math.min(w-3,r.right+3), bottom = Math.min(h-3,r.bottom+3);
    const cx = (x+right)/2, cy = (y+bottom)/2;
    spot.style.cssText = 'left:'+x+'px;top:'+y+'px;width:'+(right-x)+'px;height:'+(bottom-y)+'px';
    const width = note.offsetWidth, height = note.offsetHeight;
    const bound = (n,limit) => Math.max(10,Math.min(n,limit-10));
    let left, top, fromX, fromY, endX, endY;
    if (index && w-right > width+64 && !phone.matches) {
      left = right+54;
      top = bound(cy-height/2,h-height);
      fromX = left; fromY = top+Math.min(height-16,Math.max(16,cy-top));
      endX = right; endY = cy;
    } else {
      const below = h-bottom >= height+42 || h-bottom > y;
      top = bound(below ? bottom+36 : y-height-36,h-height);
      left = bound(cx-width/2,w-width);
      fromX = left+Math.min(width-18,Math.max(18,cx-left));
      fromY = below ? top : top+height;
      endX = cx; endY = below ? bottom : y;
    }
    note.style.left = left+'px';
    note.style.top = top+'px';
    line.setAttribute('d','M'+fromX+' '+fromY+' L'+endX+' '+endY);
    dot.setAttribute('cx',endX);
    dot.setAttribute('cy',endY);
  }
  function locate() {
    if (!tour.open) return;
    startPage.style.removeProperty('--tour-offset');
    drawer(index>0);
    target = document.querySelector(steps[index][0]);
    if (!target) return finish();
    // A short drawer scrolls as a unit. Reveal the real row without
    // opening its branch or moving the underlying article.
    if (index === 1) {
      library.scrollTop = 0;
      const footer = document.getElementById('statsToggle').getBoundingClientRect().top;
      const rect = target.getBoundingClientRect();
      if (rect.top<0 || rect.bottom>footer) side.scrollTop += rect.top-Math.max(10,footer/2-rect.height/2);
      if (phone.matches) {
        const row = target.getBoundingClientRect();
        if (Math.max(row.top,innerHeight-row.bottom)<note.offsetHeight+24) side.scrollTop += row.top-14;
      }
    } else if (index === 2) {
      const rect = target.getBoundingClientRect();
      const space = Math.max(rect.top, innerHeight-rect.bottom);
      if (rect.top<4 || rect.bottom>innerHeight-98 || (phone.matches && space<note.offsetHeight+24))
        side.scrollTop += rect.top-14;
    } else if (!index) {
      let rect = target.getBoundingClientRect();
      if (rect.top<55 || rect.bottom>innerHeight-40) {
        window.scrollBy({top:rect.top-82,behavior:'instant'});
        rect = target.getBoundingClientRect();
      }
      // Home can fit the viewport exactly, leaving no room to scroll the field.
      if (Math.max(rect.top,innerHeight-rect.bottom)<note.offsetHeight+30) {
        const offset = innerHeight-rect.bottom-note.offsetHeight-48;
        startPage.style.setProperty('--tour-offset',Math.max(offset,(phone.matches ? 62 : 12)-rect.top)+'px');
      }
    }
    align();
  }
  function lock(value) {
    locked = value;
    tour.setAttribute('closedby',value ? 'none' : 'closerequest');
    for (const b of [next,exit]) b.setAttribute('aria-disabled',String(value));
  }
  function tick() {
    if (document.hidden || !tour.open || !locked) return;
    started = performance.now();
    time.style.transition = 'none';
    time.style.transform = 'scaleX('+(1-remaining/minimum)+')';
    if (!reduced.matches) {
      time.getBoundingClientRect();
      time.style.transition = 'transform '+remaining+'ms linear';
      time.style.transform = 'scaleX(1)';
    }
    timer = setTimeout(()=>{
      remaining = Math.max(0,remaining-(performance.now()-started));
      if (remaining>0) return tick();
      lock(false);
      time.style.transform = 'scaleX(1)';
    },remaining);
  }
  function display() {
    lock(true);
    remaining = minimum;
    started = null;
    clearTimeout(timer);
    tour.querySelector('.tour-head b').textContent = tr('Quick tour');
    tour.querySelector('.tour-head span').textContent = (index+1)+' / '+steps.length;
    const [,mouse,touch] = steps[index];
    const coarse = matchMedia('(pointer:coarse)').matches;
    tour.querySelector('p').textContent = tr(touch && coarse ? touch : mouse);
    demos.forEach((demo,i)=>{demo.hidden = i !== index;});
    const preview = [previewSearch,previewBookmark,previewSnippet,previewStats,previewFinder][index];
    preview(coarse);
    exit.textContent = tr('Exit tour');
    exit.hidden = index === steps.length-1;
    next.textContent = tr(exit.hidden ? 'Finish tour' : 'Next tip');
    const moving = index === 1 && phone.matches && !reduced.matches;
    if (moving) tour.focus({preventScroll:true});
    tour.classList.toggle('opening-drawer',moving);
    locate();
    if (!tour.open) return;
    const settle = () => {
      if (!tour.open) return;
      tour.classList.remove('opening-drawer');
      locate();
      next.focus({preventScroll:true});
      if (!reduced.matches) {
        line.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:230,easing:'ease-out'});
        note.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:175,easing:'ease-out'});
      }
      tick();
    };
    if (moving) timer = setTimeout(settle,300);
    else settle();
  }
  function finish() {
    if (!saved) return;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    tour.close();
    document.documentElement.classList.remove('tour-open');
    startPage.style.removeProperty('--tour-offset');
    drawer(false);
    library.scrollTop = saved.tree;
    side.scrollTop = saved.side;
    saved.restoreBookmarks?.();
    window.scrollTo({top:saved.page,behavior:'instant'});
    saved = null;
    if (!view.signal.aborted) launch.focus({preventScroll:true});
  }
  launch.addEventListener('click',()=>{
    if (tour.open) return;
    const restoreBookmarks = view.tools.previewTopics();
    saved = {tree:library.scrollTop,side:side.scrollTop,page:scrollY,restoreBookmarks};
    document.documentElement.classList.add('tour-open');
    tour.showModal();
    index = 0;
    display();
  });
  tour.addEventListener('close',()=>{if (!tour.open) finish();});
  tour.addEventListener('cancel',event=>{event.preventDefault();if (!locked) finish();});
  tour.addEventListener('keydown',event=>{
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!locked && !event.repeat) finish();
    } else if (event.repeat && ['Enter',' '].includes(event.key)) event.preventDefault();
  });
  next.addEventListener('click',()=>{
    if (locked) return;
    if (index === steps.length-1) return finish();
    index++;
    display();
  });
  exit.addEventListener('click',()=>{if (!locked) finish();});
  listen(document,'visibilitychange',()=>{
    if (!tour.open || !locked || tour.classList.contains('opening-drawer')) return;
    if (document.hidden) {
      clearTimeout(timer);
      if (started !== null) remaining = Math.max(0,remaining-(performance.now()-started));
      time.style.transition = 'none';
      time.style.transform = 'scaleX('+(1-remaining/minimum)+')';
    } else tick();
  });
  listen(window,'resize',()=>{
    if (!tour.open) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(locate);
  });
  listen(side,'transitionend',()=>{if (tour.open) align();});
  listen(window,'pagehide',finish);
  viewCleanup(()=>{finish();tour.remove();});
})();
