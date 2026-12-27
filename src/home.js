(() => {
  const home = document.querySelector('.start-page');
  const button = home.querySelector('.home-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  try { paused = localStorage.getItem('acmePauseHome') === '1'; } catch {}
  function update() {
    const label = paused ? 'Resume motion' : 'Pause motion';
    button.hidden = reduced.matches;
    button.title = label;
    button.setAttribute('aria-label', label);
    home.classList.toggle('motion-paused', paused || reduced.matches);
    window.dispatchEvent(new Event('home-motion'));
  }
  button.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('acmePauseHome', paused ? '1' : '0'); } catch {}
    update();
  });
  reduced.addEventListener('change', update);
  new IntersectionObserver(([entry]) => {
    home.classList.toggle('out-of-view', !entry.isIntersecting);
  }).observe(home);
  update();
})();
