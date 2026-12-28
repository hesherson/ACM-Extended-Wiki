// Links and full-sized photos remain usable without JavaScript.
(() => {
  for (const gallery of document.querySelectorAll('.start-guide')) {
    const tasks = gallery.querySelectorAll('[data-scene]');
    const previews = gallery.querySelectorAll('[data-preview]');
    function preview(task) {
      for (const el of tasks) el.classList.toggle('previewing', el === task);
      for (const el of previews) el.hidden = el.dataset.preview !== task.dataset.scene;
    }
    tasks.forEach(task => {
      task.addEventListener('focus', () => preview(task));
      task.addEventListener('pointerenter', () => preview(task));
    });
    preview(tasks[0]);
  }
  const photos = [...document.querySelectorAll('a.shot-view,figure > a[href^="img/"]:has(img)')];
  if (!photos.length || !window.HTMLDialogElement) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'photo-dialog';
  dialog.setAttribute('aria-labelledby', 'photo-description');
  dialog.innerHTML = '<div class="photo-toolbar"><span></span><a target="_blank" rel="noopener">Full size</a><button type="button" autofocus>Close</button></div>' +
    '<img alt=""><div class="photo-footer"><button type="button" aria-label="Previous screenshot">Prev</button>' +
    '<p id="photo-description"></p><button type="button" aria-label="Next screenshot">Next</button></div>';
  document.body.append(dialog);
  const [close, previous, next] = dialog.querySelectorAll('button');
  const image = dialog.querySelector('img');
  let index = 0;
  function show(n) {
    index = (n + photos.length) % photos.length;
    const link = photos[index];
    const figure = link.closest('figure');
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    dialog.querySelector('a').href = link.href;
    dialog.querySelector('span').textContent = (index + 1) + ' / ' + photos.length + (figure.dataset.build ? '   ·   ' + figure.dataset.build : '');
    dialog.querySelector('p').textContent = figure.querySelector('figcaption')?.textContent || image.alt;
    if (!dialog.open) dialog.showModal();
  }
  if (photos.length < 2) previous.hidden = next.hidden = true;
  photos.forEach((link, n) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button) return;
      event.preventDefault();
      show(n);
    });
  });
  previous.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
})();
