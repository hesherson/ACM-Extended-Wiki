(() => {
  const guide = document.querySelector('.tz-guide');
  if (!guide) return;

  // DEV 99fc0e03, fn_tzBodyImage and fn_tzRegionOf. The front view is
  // mirrored. Positive body angles (screen left) use the casualty's right.
  function splitY(x) {
    const angles = [0, 10, 30, 50, 70, 90];
    const depths = x < 255.5 ? [26, 25, 24, 25.5, 29, 34] : [26, 25.5, 25, 26.5, 29.5, 34];
    const theta = Math.asin(Math.min(1, Math.abs(x - 255.5) / 46)) * 180 / Math.PI;
    const i = angles.findIndex((angle, n) => n && theta <= angle);
    const t = (theta - angles[i - 1]) / (angles[i] - angles[i - 1]);
    const cm = depths[i - 1] + t * (depths[i] - depths[i - 1]);
    return 147 + (cm - 17) * 37 / 12;
  }

  const labels = [...guide.querySelectorAll('[data-zone]')];
  function select(region) {
    guide.dataset.region = region;
    for (const button of labels) {
      const active = button.dataset.zone === region;
      button.setAttribute('aria-pressed', String(active));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
    }
  }
  for (const label of labels) {
    label.addEventListener('click', () => select(label.dataset.zone));
  }
  // Use the same 512px coordinate system as the menu so that resizing, zoom
  // and narrow screens cannot separate the targets from their outlines.
  const boundary = Array.from({length: 93}, (_, i) => (210 + i) + ',' + splitY(210 + i)).join(' ');
  for (const path of guide.querySelectorAll('[data-hit]')) {
    const region = path.dataset.hit;
    const edge = region === 'chest' ? 94 : 252;
    path.setAttribute('d', 'M210,' + edge + ' L' + boundary + ' 302,' + edge + ' Z');
    path.addEventListener('click', () => select(region));
  }

  // Each choice illustrates an independent outcome, not a treatment history.
  function explain(button, value) {
    for (const row of button.closest('.tz-case').querySelectorAll('[data-result]')) {
      row.hidden = row.dataset.result !== value;
    }
  }
  const sides = guide.querySelectorAll('[data-ncd]');
  for (const side of sides) {
    side.addEventListener('click', () => {
      for (const other of sides) other.setAttribute('aria-pressed', String(side === other));
      explain(side, side.dataset.ncd);
    });
  }
  const aajt = guide.querySelector('[data-aajt]');
  aajt.addEventListener('click', () => {
    const applied = aajt.dataset.aajt === 'off';
    aajt.dataset.aajt = applied ? 'on' : 'off';
    aajt.firstElementChild.hidden = applied;
    aajt.lastElementChild.hidden = !applied;
    explain(aajt, aajt.dataset.aajt);
  });
})();
