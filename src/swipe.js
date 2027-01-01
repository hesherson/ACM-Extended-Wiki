// Keep the live article mounted. A temporary, inert copy of its neighbor
// shares the same layout, without registering controls or changing history.
function swipePage(main, destination) {
  let source = main;
  let section = destination.section;
  let anchor;
  if (!section) {
    const url = new URL(destination.href,location.href);
    const record = window.WikiGuides?.[url.pathname.split('/').pop()];
    if (!record) return;
    const template = document.createElement('template');
    template.innerHTML = record.html;
    source = template.content.querySelector('main');
    if (!source) return;
    anchor = template.content.getElementById(decodeURIComponent(url.hash.slice(1)));
    section = anchor?.closest('.sec') || anchor?.closest('.topic-group')?.querySelector('.sec') || source.querySelector('.sec');
    if (!section) return;
  }
  const page = document.createElement('div');
  page.className = source.className + ' swipe-neighbor';
  page.classList.add('lesson-active');
  page.inert = true;
  page.setAttribute('aria-hidden','true');
  // Guide entry links include the guide title. Section links land directly
  // on the specified heading, even when that heading belongs to another guide.
  const entry = !destination.section && !anchor;
  if (entry) {
    for (const node of source.children) {
      if (node.matches('.sec,.topic-group')) break;
      page.append(node.cloneNode(true));
    }
  }
  const step = section.cloneNode(true);
  if (destination.resume) step.querySelectorAll('details').forEach((el,i) => {
    if (typeof destination.resume.open?.[i] === 'boolean') el.open = destination.resume.open[i];
  });
  step.hidden = false;
  step.classList.add('lesson-step');
  if (section.parentElement.matches('.topic-group')) {
    const group = document.createElement('section');
    group.className = 'topic-group';
    group.append(step);
    page.append(group);
  } else page.append(step);
  const align = !entry && (anchor && [...step.querySelectorAll('[id]')].find(el => el.id === anchor.id)
    || step.querySelector('.sec-head :is(h2,h3)'));
  page.querySelectorAll('script,style,noscript,dialog,iframe,object,video,audio,embed').forEach(el => el.remove());
  if (!destination.section) WikiLanguage.preview(page);
  for (const el of page.querySelectorAll('[id],[autofocus],[name],[form]')) {
    for (const attr of ['id','autofocus','name','form']) el.removeAttribute(attr);
  }
  return {page,align};
}

function startSlide(main, destination, direction) {
  const preview = swipePage(main,destination);
  if (!preview) return;
  const {page,align} = preview;
  const {left,width} = main.getBoundingClientRect();
  const top = innerWidth < 1200 ? document.getElementById('secbar')?.getBoundingClientRect().bottom || 0 : 0;
  const stage = document.createElement('div');
  stage.className = 'shell swipe-stage';
  stage.translate = false;
  stage.style.cssText = 'left:'+left+'px;top:'+top+'px;width:'+width+'px';
  stage.dataset.enter = direction === 1 ? 'right' : 'left';
  stage.append(page);
  document.body.append(stage);
  if (align) {
    const heading = main.querySelector('.lesson-step:not([hidden]) .sec-head :is(h2,h3)');
    const target = destination.resume ? destination.resume.top : parseFloat(getComputedStyle(heading || main).scrollMarginTop) || top;
    page.style.top = (target - align.getBoundingClientRect().top)+'px';
  }
  main.classList.add('swipe-tracking');
  let offset = 0;
  const translate = x => 'translate3d('+x+'px,0,0)';
  const outgoing = x => ({
    transform:translate(x),
    clipPath:'inset(0px '+Math.max(0,x)+'px 0px '+Math.max(0,-x)+'px)'
  });
  const incoming = x => ({transform:translate(direction*width+x)});
  let animations = [];
  return {
    ready(armed) { stage.classList.toggle('armed',armed); },
    move(distance) {
      offset = -direction * Math.min(width,Math.max(0,distance));
      Object.assign(main.style,outgoing(offset));
      Object.assign(page.style,incoming(offset));
    },
    settle(commit,done) {
      const end = commit ? -direction*width : 0;
      if (Math.abs(offset-end) < 1) return done();
      const timing = {duration:commit ? 230 : 195,easing:'cubic-bezier(.22,.76,.24,1)',fill:'both'};
      animations = [
        main.animate([outgoing(offset),outgoing(end)],timing),
        page.animate([incoming(offset),incoming(end)],timing)
      ];
      animations[0].onfinish = done;
    },
    remove() {
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
      stage.remove();
      main.classList.remove('swipe-tracking');
      main.style.removeProperty('transform');
      main.style.removeProperty('clip-path');
    }
  };
}

// Show the gesture once on a touch screen. The first touch still reaches
// the article, even if the reader starts swiping during the demonstration.
let swipeHintSeen = false;
function offerSwipeHint(view, main) {
  if (swipeHintSeen || !navigator.maxTouchPoints || view.tools.openingSaved()) return;
  const key = 'acm.swipeHint.1';
  try { if (localStorage.getItem(key)) return; } catch {}
  const events = new AbortController();
  let hint;
  function dismiss() {
    events.abort();
    hint?.remove();
  }
  view.cleanup(dismiss);
  const listen = type => window.addEventListener(type,dismiss,{capture:true,passive:true,signal:events.signal});
  for (const type of ['pointerdown','touchstart','wheel','keydown','hashchange','pagehide']) listen(type);
  function show() {
    if (events.signal.aborted || document.hidden || main.hidden || main.inert ||
        document.querySelector('.zone-view,.nav-open,dialog[open],#secbar.open')) return dismiss();
    if (document.documentElement.hasAttribute('data-preparing')) return view.setTimeout(show,100);
    swipeHintSeen = true;
    try { localStorage.setItem(key,'1'); } catch {}
    hint = document.createElement('div');
    hint.className = 'swipe-hint';
    hint.translate = false;
    hint.setAttribute('aria-hidden','true');
    hint.innerHTML = '<svg viewBox="0 0 192 80" fill="none" stroke="currentColor" stroke-width="2.5" ' +
      'stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M19 13l-9 9 9 9M173 13l9 9-9 9"/>' +
      '<path d="M28 22h136" stroke-dasharray="1 7" opacity=".5"/>' +
      '<g class="swipe-hand"><circle cx="96" cy="22" r="12" stroke="none" fill="currentColor" opacity=".21"/>' +
      '<circle cx="96" cy="22" r="9" stroke-width="1.5"/>' +
      '<path d="M91.5 46V22a4.5 4.5 0 0 1 9 0v15a4.5 4.5 0 0 1 9 0v3a4.5 4.5 0 0 1 9 1v3a4.5 4.5 0 0 1 9 1v8q0 9-6 15v5H94v-5L78 51c-4-5 1-10 6-7l7.5 6z" ' +
      'stroke="var(--heading)" fill="var(--panel-bg)"/>' +
      '<path d="M100.5 37v5m9-2v4m9 0v3" stroke="var(--heading)"/></g></svg><span></span>';
    hint.lastElementChild.textContent = WikiLanguage.text('Swipe to change topics');
    document.body.append(hint);
    listen('scroll');
    listen('wiki-language-change');
    view.setTimeout(dismiss,2260);
  }
  WikiLanguage.ready.then(() => view.setTimeout(show,480));
}
