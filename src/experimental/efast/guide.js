// DEV 99fc0e03. renderer.js is the unchanged tools/efast/web/usrender.js,
// also embedded by addons/acme_efast/ui/efast_panel.html. Only the drawing
// code runs here. The modal game input and browser bridge stay in the mod.
(() => {
  'use strict';
  const guide = document.querySelector('.efast-guide');
  if (!guide) return;
  const canvas = guide.querySelector('canvas');
  const example = guide.querySelector('.efast-example');
  const view = guide.querySelector('#efast-view');
  const angle = guide.querySelector('#efast-angle');
  const degrees = guide.querySelector('.efast-rotation span');
  const toggle = guide.querySelector('.efast-play');
  const location = guide.querySelector('.efast-position');
  const finding = guide.querySelector('#efast-finding');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const source = new URL('renderer.js', document.currentScript?.src ||
    new URL('experimental/efast/guide.js', document.baseURI)).href;

  // Pose coordinates from the mod. Positive angles are the casualty's right.
  const positions = {
    right:     { th: 32,  v: .05, preset: 'Lung' },
    left:      { th: -32, v: .05, preset: 'Lung' },
    rightBase: { th: 90,  v: -.11, preset: 'Abdomen' },
    leftBase:  { th: -90, v: -.11, preset: 'Abdomen' },
    heart:     { th: 0,   v: -.08, preset: 'Cardiac' }
  };
  const sites = { air:'right', blood:'rightBase', apnea:'right', arrest:'heart' };

  function explain() {
    const site = view.value, scan = example.value;
    if (site === 'heart') return scan === 'arrest'
      ? 'The heart is still. Switch to normal breathing to see it contract.'
      : 'The probe points up under the sternum to show the beating heart.';
    if (site === 'rightBase' || site === 'leftBase') {
      if (site === 'rightBase' && scan === 'blood')
        return 'Blood forms a dark pocket above the right diaphragm. Compare the left flank.';
      return 'The bright curve marks the diaphragm. There is no pocket of blood above it here.';
    }
    if (site === 'right' && scan === 'air')
      return 'Air between the lung and chest wall stops the line from sliding. Compare the left side.';
    if (scan === 'apnea')
      return 'Without breaths, the line pulses with the heartbeat but does not slide.';
    if (scan === 'arrest')
      return 'With no pulse or breaths, the line neither slides nor pulses.';
    return 'The bright line between the rib shadows slides with each breath.';
  }

  const ctx = canvas.getContext('2d', {alpha:false});
  const size = canvas.width;
  const image = ctx.createImageData(size, size);
  const gray = new Uint8Array(size * size);
  const pixels = new Uint32Array(image.data.buffer);
  const renderers = {};
  let visible = false, loading = false, playing = !motion.matches;
  let timer, lastTime, dirty = true, frameRate = 15;

  // Match the panel's transducers, palette, labels and fallback resolution.
  function draw(dt) {
    const U = window.USRender;
    const { th, v, preset } = positions[view.value];
    const probe = preset === 'Lung' ? 'linear' : 'curved';
    const high = frameRate === 15;
    const r = renderers[probe + high] ??= new U({probe,
      lines:high ? 192 : 128, samples:high ? 448 : 320});
    const scan = example.value;
    r.setPose({th, v, psi:angle.valueAsNumber});
    r.setState({
      rr:scan === 'apnea' || scan === 'arrest' ? 0 : 16,
      hr:scan === 'arrest' ? 0 : 80,
      ptx:[scan === 'air' ? .8 : 0, 0],
      hemo:[scan === 'blood' ? 1.2 : 0, 0]
    });
    if (dirty) {
      // A new view has no prior echo to blend into its first frame.
      r.prev = null;
      const name = U.under(th, v).name.replace(' (heart)', '');
      const side = th > 0 ? 'right side' : th < 0 ? 'left side' : 'midline';
      location.textContent = name.charAt(0).toUpperCase() + name.slice(1) + ', ' + side;
      dirty = false;
    }
    r.tick(dt);
    r.render();
    const geometry = r.raster(size, size, gray);
    for (let i = 0; i < gray.length; i++) {
      const q = gray[i];
      pixels[i] = 0xff000000 | (q << 16) | (((q * 250) >> 8) << 8) | ((q * 244) >> 8);
    }
    ctx.putImageData(image, 0, 0);
    r.overlay(ctx, geometry, size, size, {preset, fps:frameRate});
  }

  function frame() {
    if (!visible || document.hidden || !window.USRender) return;
    const now = performance.now();
    draw(playing && lastTime ? Math.min(.2, (now - lastTime) / 1000) : 0);
    const elapsed = performance.now() - now;
    if (lastTime && elapsed > 48) frameRate = 10;
    lastTime = now;
    if (playing) timer = setTimeout(frame, Math.max(24, 1000 / frameRate - elapsed));
  }

  function refresh() {
    clearTimeout(timer);
    lastTime = 0;
    if (!visible || document.hidden) return;
    if (!window.USRender) {
      if (loading) return;
      loading = true;
      const script = document.createElement('script');
      script.src = source;
      script.onload = refresh;
      script.onerror = () => {
        loading = false;
        finding.textContent = 'Scan unavailable. Reload to try again.';
      };
      document.head.append(script);
    } else if (playing || dirty) {
      frame();
    }
  }

  function playback(on) {
    playing = on;
    toggle.dataset.playing = String(playing);
    toggle.textContent = playing ? 'Pause' : 'Play';
    refresh();
  }

  function rotate() {
    degrees.textContent = angle.value + '°';
    angle.setAttribute('aria-valuetext', degrees.textContent);
    dirty = true;
    refresh();
  }

  function changeView() {
    angle.value = '0';
    finding.textContent = explain();
    rotate();
  }

  view.addEventListener('change', changeView);
  example.addEventListener('change', () => {
    view.value = sites[example.value] ?? view.value;
    changeView();
  });
  angle.addEventListener('input', rotate);
  // Keep normal scrolling until the reader focuses the angle slider.
  angle.addEventListener('wheel', event => {
    if (document.activeElement !== angle || event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const next = angle.valueAsNumber - 15 * Math.sign(event.deltaY);
    angle.value = next > 180 ? next - 360 : next <= -180 ? next + 360 : next;
    rotate();
  }, {passive:false});
  toggle.addEventListener('click', () => playback(!playing));
  motion.addEventListener('change', () => playback(!motion.matches));
  document.addEventListener('visibilitychange', refresh);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(canvas);
  playback(playing);
  changeView();
})();
