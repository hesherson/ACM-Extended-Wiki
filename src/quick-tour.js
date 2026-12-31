// A short, replayable introduction using the actual controls on Home.
(() => {
  const launch = document.querySelector('.quick-tour-start');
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
    '</div><div class="tour-actions">'+
    '<button class="tour-exit" type="button"></button><button class="tour-next" type="button"></button>'+
    '</div><div class="tour-wait" aria-hidden="true"></div></div>';
  document.body.append(tour);
  launch.hidden = false;
  const spot = tour.querySelector('.tour-spot'), note = tour.querySelector('.tour-note');
  const line = tour.querySelector('path'), dot = tour.querySelector('circle');
  const next = tour.querySelector('.tour-next'), exit = tour.querySelector('.tour-exit');
  const time = tour.querySelector('.tour-wait');
  const example = tour.querySelector('.tour-example');
  const bookmark = tour.querySelector('.tour-bookmark');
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
    const text = tr('Open the bandage menu on the bleeding body part.');
    const words = Intl.Segmenter
      ? Array.from(new Intl.Segmenter(document.documentElement.lang,{granularity:'word'}).segment(text),w=>w.segment)
      : Array.from(text);
    example.querySelector('.tour-excerpt').replaceChildren(...words.map((word,i)=>{
      const span = document.createElement('span');
      span.textContent = word;
      span.style.setProperty('--delay', (200+750*i/words.length)+'ms');
      return span;
    }));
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
      const rect = target.getBoundingClientRect();
      if (rect.top<55 || rect.bottom>innerHeight-40)
        window.scrollBy({top:rect.top-82,behavior:'instant'});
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
    bookmark.hidden = index !== 1;
    if (!bookmark.hidden) previewBookmark();
    example.hidden = index !== 2;
    if (!example.hidden) previewSnippet(coarse);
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
