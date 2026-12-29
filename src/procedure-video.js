// Each written step owns one or more [start, end) intervals in seconds.
// Repeated steps (both sides of the chest) share one control in the guide.
(() => {
  const clock = (value, precise) => {
    const minutes = Math.floor(value / 60);
    const seconds = String(Math.floor(value % 60)).padStart(2, '0');
    const fraction = precise ? String(value).slice(String(Math.floor(value)).length) : '';
    return minutes + ':' + seconds + fraction;
  };

  document.querySelectorAll('main .clip-frame').forEach(frame => {
    const clip = frame.querySelector('video');
    const play = frame.querySelector('.clip-play');
    const section = frame.closest('.sec');
    clip.id = clip.getAttribute('aria-labelledby') + '-player';
    clip.controls = false;
    play.hidden = false;

    const cues = [];
    let selected, pending, tick;
    function show(cue) {
      if (cue === selected) return;
      if (selected) {
        selected.row.classList.remove('clip-current');
        selected.button.removeAttribute('aria-current');
        selected.label();
      }
      selected = cue;
      if (!cue) return;
      const {row,button} = cue;
      cue.label(cue.start);
      row.classList.add('clip-current');
      button.setAttribute('aria-current','step');
      if (row.matches('[data-slide]')) {
        row.dispatchEvent(new CustomEvent('clip-stage',{bubbles:true, detail:row}));
      }
    }

    function start(cue) {
      play.hidden = true;
      clip.controls = true;
      if (cue) {
        // The first seek may precede metadata on a cold, offline or mobile player.
        pending = clip.readyState === 0 ? cue : null;
        if (!pending) clip.currentTime = cue.start;
        show(cue);
        const bounds = frame.getBoundingClientRect();
        const inset = parseFloat(getComputedStyle(frame).scrollMarginTop) || 0;
        if (bounds.top < inset || bounds.bottom > innerHeight) {
          frame.scrollIntoView({block:'start',behavior:
            matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
        }
      } else clip.focus({preventScroll:true});
      // Keep the native controls available for a retry if playback is blocked.
      clip.play().catch(() => {});
    }
    play.addEventListener('click', () => start());
    clip.addEventListener('loadedmetadata', () => {
      if (pending) clip.currentTime = pending.start;
      pending = null;
    });

    for (const row of section.querySelectorAll('[data-clip-step]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'step-seek';
      button.translate = false;
      button.setAttribute('aria-controls',clip.id);
      const moments = row.dataset.clipStep.split(' ').map(range => {
        const [start,end] = range.split(',').map(Number);
        return {start,end,row,button,label};
      });
      cues.push(...moments);
      const first = moments[0];
      function label(start = first.start) {
        const title = row.querySelector('h3')?.textContent || row.textContent;
        const stamp = clock(start, row.matches('[data-slide]'));
        button.dataset.clock = stamp;
        button.setAttribute('aria-label', WikiLanguage.text('Play') + ' ' + stamp + ' · ' + title.trim());
      }
      label();
      listen(window,'wiki-language-change',() => label(selected?.row === row ? selected.start : first.start));
      const target = row.querySelector('figcaption') || row;
      target.prepend(button);
      row.addEventListener('click', event => {
        if (event.target !== button && (event.target.closest('a,button,input,select,[role="button"],.photo-trigger') ||
            !window.getSelection().isCollapsed)) return;
        start(selected?.row === row ? selected : first);
      });
    }

    function sync() {
      if (pending || clip.readyState === 0) return;
      const time = clip.currentTime;
      const next = clip.ended ? undefined : cues.find(c => time >= c.start && time < c.end);
      show(next);
    }
    // Some withdrawal stages are shorter than the browser's timeupdate interval.
    // Read the actual media clock so speed changes, pauses and scrubbing stay aligned.
    function follow() {
      sync();
      if (!clip.paused && !clip.ended) tick = requestAnimationFrame(follow);
    }
    clip.addEventListener('playing', () => {
      cancelAnimationFrame(tick);
      follow();
    });
    for (const event of ['seeking','seeked','timeupdate','pause','ended']) clip.addEventListener(event,sync);
  });
})();
