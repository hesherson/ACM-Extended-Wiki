// Both lessons use the device's own power sequence and native step selector.
(() => {
  'use strict';
  const box = document.querySelector('.tp-guide');
  if (!box) return;
  const find = selector => box.querySelector(selector);
  const label = (element, text) => {
    const localized = window.WikiLanguage?.text(text) || text;
    element.title = localized;
    element.setAttribute('aria-label', localized);
  };

  const volume = document.createElement('div');
  volume.className = 'device-volume';
  volume.innerHTML = '<button type="button" class="device-mute" aria-pressed="false">' +
    '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M3 9h4l5-4v14l-5-4H3z"/><path class="sound-on" d="M16 8.5a5 5 0 0 1 0 7M18.7 5.5a9 9 0 0 1 0 13"/>' +
    '<path class="sound-off" d="m16 9 6 6m-6 0 6-6"/></svg></button>' +
    '<input type="range" min="0" max="100" step="1" value="15"><span aria-hidden="true" translate="no"></span>';
  find('.tp-zoom').before(volume);
  const slider = volume.querySelector('input');
  const mute = volume.querySelector('button');
  const readout = volume.querySelector('span');
  const sounds = new Map();
  let previous = 15;
  function adjust() {
    const value = slider.valueAsNumber;
    if (value > 0) previous = value;
    mute.setAttribute('aria-pressed', String(!value));
    label(mute, value ? 'Mute' : 'Unmute');
    label(slider, 'Device volume');
    readout.textContent = value + '%';
    slider.setAttribute('aria-valuetext', readout.textContent);
    slider.style.setProperty('--level', readout.textContent);
    for (const {audio,gain} of sounds.values()) audio.volume = Math.min(1, value * gain / 100);
  }
  mute.onclick = () => {
    slider.value = slider.valueAsNumber ? 0 : previous;
    adjust();
  };
  slider.oninput = adjust;
  adjust();

  // A turbine can run underneath a click or a voice prompt. Both obey the
  // same level. Stopping an old clip must never stop its replacement.
  function stop(channel) {
    if (!channel) {
      for (const key of sounds.keys()) stop(key);
      return;
    }
    const item = sounds.get(channel);
    if (!item) return;
    sounds.delete(channel);
    item.audio.pause();
  }
  function play(src, {loop=false, gain=1, channel=loop ? 'loop' : 'effect'}={}) {
    stop(channel);
    const audio = new Audio(src);
    audio.loop = loop;
    audio.volume = Math.min(1, slider.valueAsNumber * gain / 100);
    sounds.set(channel, {audio,gain});
    const release = () => {
      if (sounds.get(channel)?.audio === audio) sounds.delete(channel);
    };
    audio.addEventListener('ended',release,{once:true});
    audio.play().catch(release);
    return audio;
  }
  window.WikiDeviceAudio = {play,stop};

  // Let the current title act as Jump to. A real select provides keyboard
  // navigation, type to find and the platform picker on phones.
  const title = find('.tp-name');
  const heading = document.createElement('div');
  heading.className = 'tour-heading';
  title.before(heading);
  heading.append(title, find('.tp-select'));
  const select = heading.querySelector('select');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tour-play';
  find('[data-step="1"]').before(button);
  let timer, playing = false;
  function render() {
    button.textContent = window.WikiLanguage?.text(playing ? 'Pause' : 'Play') || (playing ? 'Pause' : 'Play');
    box.dataset.playing = String(playing);
  }
  function pause() {
    if (!playing) return;
    playing = false;
    clearTimeout(timer);
    box.wikiTour?.cancelStart?.();
    render();
  }
  function schedule() {
    if (!playing) return;
    if (find('.tp-next').hidden || document.hidden) return pause();
    // Device startup and each menu change acknowledge readiness separately.
    if (box.dataset.power === 'starting' || box.dataset.pending === 'true') {
      timer = setTimeout(schedule, 100);
      return;
    }
    if (box.dataset.power === 'off') return pause();
    const duration = Math.min(12000, Math.max(5000, 1600 + find('.tp-note').textContent.length * 49));
    timer = setTimeout(() => {
      if (box.dataset.pending !== 'true' && !box.wikiTour.advance()) return pause();
      schedule();
    }, duration);
  }
  button.onclick = () => {
    if (playing) return pause();
    if (!box.wikiTour) return;
    playing = true;
    render();
    if (box.dataset.power === 'off' || (box.dataset.power === 'starting' && box.dataset.device === 'pro')) box.wikiTour.advance();
    else if (box.dataset.power === 'on' && select.selectedIndex === select.length - 1) {
      select.selectedIndex = 0;
      // Use the same jump without treating replay as a manual interruption.
      select.onchange();
      if (box.dataset.power === 'off') box.wikiTour.advance();
    }
    schedule();
  };
  render();
  function manual(event) {
    if (!event.target.closest('.tour-play,.device-volume,.tp-zoom') &&
        event.target.closest('button,select,input,[data-vw]')) pause();
  }
  for (const type of ['pointerdown','click','change']) box.addEventListener(type, manual, true);
  box.addEventListener('wheel', event => {
    if (event.target.closest('.vw-stage')) pause();
  }, {passive:true,capture:true});
  box.addEventListener('keydown', event => {
    if (event.target.closest('.device-volume,select,input')) return;
    if (event.key === 'f' || event.key === 'F' || event.key === 'ArrowUp' || event.key === 'ArrowDown') pause();
  },true);
  new MutationObserver(() => {
    if (find('.tp-next').hidden) pause();
  }).observe(find('.tp-next'), {attributes:true,attributeFilter:['hidden']});
  window.addEventListener('wiki-language-change', () => { adjust(); render(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', () => {pause();stop();});
})();
