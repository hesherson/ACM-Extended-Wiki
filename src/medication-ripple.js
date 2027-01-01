// Keep one wet lens across both cards. Only the rendered pixels move, so the
// bookmark, name and comparison controls keep their normal hit targets.
function medicationRipple(entries) {
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const mist = document.createElement('div');
  const bloom = document.createElement('div');
  mist.className = 'med-mist';
  bloom.className = 'med-bloom';
  for (const layer of [mist,bloom]) layer.setAttribute('aria-hidden','true');

  // The mod's WetDistortion uses continuous phase, mostly sideways refraction
  // and a smaller vertical drift. Store the sine and cosine fields once.
  // Mixing them in the filter moves the wave without redrawing a texture.
  function makeLens() {
    const field = document.createElement('canvas');
    field.width = 96;
    field.height = 160;
    const ctx = field.getContext('2d');
    if (!ctx) return null;
    const pixels = ctx.createImageData(field.width,field.height);
    for (let j=0,i=0;j<field.height;j++) {
      const y = j/(field.height-1);
      for (let k=0;k<field.width;k++,i+=4) {
        const x = k/(field.width-1);
        const edge = Math.min(1,16*x,16*(1-x),18*y,18*(1-y));
        const a = 22*y+1.3*Math.sin(6*x+3*y);
        const b = 12*x+34*y+Math.cos(10*y);
        pixels.data[i] = 128+edge*(80*Math.sin(a)+40*Math.sin(b));
        pixels.data[i+1] = 128+edge*(80*Math.cos(a)+40*Math.cos(b));
        pixels.data[i+2] = 128+edge*(76*Math.cos(17*x-7*y)+42*Math.sin(9*x+19*y));
        pixels.data[i+3] = 255;
      }
    }
    ctx.putImageData(pixels,0,0);
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none';
    svg.innerHTML = `<defs>
      <filter id="med-water" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
        <feImage x="0" y="0" width="100%" height="100%" preserveAspectRatio="none"/>
        <feColorMatrix result="wave"/>
        <feDisplacementMap in="SourceGraphic" in2="wave" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>`;
    const image = svg.querySelector('feImage');
    image.setAttribute('href',field.toDataURL());
    const mix = svg.querySelector('feColorMatrix');
    const lens = svg.querySelector('feDisplacementMap');
    // Center the displacement at neutral gray, including the screen edges.
    const channel = (r,g,b) => [r,g,b,0,.5-(r+g+b)*128/255].join(' ');
    return {svg,update(t,strength) {
      // Pin the feathered edges to the viewport as cards change height.
      image.setAttribute('y',scrollY);
      image.setAttribute('height',innerHeight);
      const horizontal = channel(Math.cos(1.42*t),Math.sin(1.42*t),.12*Math.sin(.92*t));
      const vertical = channel(.16*Math.sin(1.26*t),.15*Math.cos(1.26*t),.32*Math.cos(.67*t));
      mix.setAttribute('values',horizontal+' '+vertical+' 0 0 0 0 0 0 0 0 1 0');
      lens.setAttribute('scale',Math.min(28,Math.max(16,innerWidth*.02))*strength);
    }};
  }

  const hold = 1200, washout = 5000;
  let lens, frame, start, lastPress, points = 0;
  function reset() {
    cancelAnimationFrame(frame);
    document.documentElement.classList.remove('med-underwater');
    lens?.svg.remove();
    mist.remove();
    bloom.remove();
    points = 0;
  }
  viewCleanup(reset);
  listen(reduced,'change',reset);
  listen(document,'visibilitychange',reset);
  listen(window,'keydown',e => { if (e.key === 'Escape') reset(); });

  function remaining(now) {
    if (!points) return 0;
    const t = Math.min(1,Math.max(0,(now-lastPress-hold)/washout));
    return points*(1-t*t*(3-2*t));
  }
  function paint(now) {
    const strength = remaining(now)/100;
    if (!strength) return reset();
    lens?.update((now-start)/1000,strength);
    const visibility = Math.min(1,Math.sqrt(strength*50));
    mist.style.setProperty('--strength',strength);
    mist.style.opacity = (.36+.64*strength)*visibility;
    bloom.style.opacity = (.075+.48*strength)*visibility;
  }
  function tick(now) {
    paint(now);
    if (points) frame = requestAnimationFrame(tick);
  }
  function pulse(entry) {
    if (reduced.matches) return;
    const now = performance.now();
    points = Math.min(100,remaining(now)+(entry.card.id === 'd-esketamine' ? 2 : 1));
    lastPress = now;
    for (const face of [entry.ripple,entry.link.querySelector('span')]) {
      for (const a of face.getAnimations()) if (a.id === 'med-press') a.cancel();
      face.animate({scale:['.95','1']},{id:'med-press',duration:150,easing:'ease-out'});
    }
    if (!mist.isConnected) {
      start = now;
      lens ??= makeLens();
      if (lens) {
        document.body.append(lens.svg);
        document.documentElement.classList.add('med-underwater');
      }
      document.body.append(mist,bloom);
      frame = requestAnimationFrame(tick);
    }
    paint(now);
  }

  for (const entry of entries) {
    if (!['d-ketamine','d-esketamine'].includes(entry.card.id)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'med-ripple-name';
    const label = [...entry.name.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
    label.replaceWith(button);
    button.append(label);
    entry.ripple = button;
    button.addEventListener('click',() => pulse(entry));
    entry.link.classList.add('med-ripple-row');
    entry.link.addEventListener('click',event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button) return;
      pulse(entry);
      if (location.hash === entry.link.hash) event.preventDefault();
    });
  }
  return entry => { if (entry.ripple) pulse(entry); };
}
