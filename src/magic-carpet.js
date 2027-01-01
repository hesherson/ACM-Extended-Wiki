// A single reader lifetime owns the flight, including its canvas and clock.
let cancelFlight;
viewCleanup(() => cancelFlight?.());
function flyCarpet() {
  cancelFlight?.();
  const stage = document.createElement('div');
  stage.className = 'carpet-stage';
  stage.setAttribute('aria-hidden','true');
  const canvas = document.createElement('canvas');
  canvas.dataset.magicCarpet = '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const root = document.documentElement;
  const rider = new Image();
  const sound = new Audio();
  const sky = document.createElement('div');
  const consoleLine = document.createElement('div');
  const events = new AbortController();
  const options = {signal:events.signal,capture:true};
  let size, side, left, width, height, frame;
  const start = performance.now();
  const duration = reduced.matches ? 450 : 12000;
  const deadline = setTimeout(stop,duration);
  function stop() {
    events.abort();
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    sound.pause();
    stage.remove();
    root.classList.remove('carpet-glitch');
    cancelFlight = null;
  }
  cancelFlight = stop;
  window.addEventListener('keydown',e => { if (e.key === 'Escape') stop(); },options);
  window.addEventListener('pointerdown',stop,options);
  window.addEventListener('pagehide',stop,options);
  document.addEventListener('visibilitychange',() => { if (document.hidden) stop(); },options);
  reduced.addEventListener('change',stop,options);
  if (!reduced.matches) {
    rider.src = 'img/carpet-medic.webp';
    // Start inside the search gesture. Both fades and 25% volume are baked in for mobile playback.
    sound.src = 'audio/carpet-flight.mp3';
    sound.play().catch(() => {}); // Browsers can disable sound for the site.
    sky.className = 'carpet-sky';
    consoleLine.className = 'carpet-log';
    consoleLine.translate = false;
    stage.append(sky,consoleLine);
    root.classList.add('carpet-glitch');
  }
  stage.append(canvas);
  document.body.append(stage);
  function resize() {
    height = stage.clientHeight;
    const rail = document.getElementById('sideNav')?.getBoundingClientRect();
    left = rail && rail.right < stage.clientWidth*.5 ? Math.max(0,rail.right) : 0;
    width = stage.clientWidth-left;
    // Crop the flight at the actual sidebar edge, including on wide monitors.
    stage.style.setProperty('--sun-x',(left+width*.28)+'px');
    size = reduced.matches ? 64 : Math.round(Math.min(418,width*.51,height*.52));
    side = size*1.6;
    const dpr = Math.min(devicePixelRatio,2);
    canvas.width = canvas.height = Math.ceil(side*dpr);
    canvas.style.width = canvas.style.height = side+'px';
    ctx.scale(dpr,dpr);
    ctx.translate(side/2,side/2);
  }
  resize();
  window.addEventListener('resize',resize,options);

  const tau = Math.PI*2;
  const ease = t => t*t*(3-2*t);
  const clamp = t => Math.max(0,Math.min(1,t));
  function sparkle(x,y,r,alpha) {
    if (r<=0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x,y);
    const glow = ctx.createRadialGradient(0,0,0,0,0,r*1.3);
    glow.addColorStop(0,'#fffbdad9');
    glow.addColorStop(.35,'#ffd27566');
    glow.addColorStop(1,'#ffcd6000');
    ctx.fillStyle = glow;
    ctx.fillRect(-2*r,-2*r,4*r,4*r);
    ctx.beginPath();
    for (let i=0;i<8;i++) {
      const radius = r*(i%2 ? .13 : 1);
      ctx.lineTo(Math.cos(i*tau/8)*radius,Math.sin(i*tau/8)*radius*1.2);
    }
    ctx.closePath();
    ctx.fillStyle = '#fffce3';
    ctx.fill();
    ctx.restore();
  }

  // Folded metal film keeps its creases as it flexes. Build a fixed slope
  // map once, then move reflections over it as the sheet banks.
  function makeFoil() {
    const w = size < 230 ? 256 : 448, h = w*9/16;
    const surface = document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    const paint = surface.getContext('2d');
    const image = paint.createImageData(w,h);
    const pixels = new Uint32Array(image.data.buffer);
    const slope = new Int16Array(w*h);
    let seed = 77;
    function random() {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed/4294967296 - .5;
    }
    // Piecewise planar wrinkles at several sizes, with the straight
    // creases left by unfolding the blanket from its packet.
    for (let step = w/8; step >= 1; step /= 2) {
      const stride = Math.ceil(w/step)+3;
      const amplitude = 81*Math.pow(step/(w/8),.32);
      const grid = Float32Array.from({length:stride*stride},random);
      for (let y=0,i=0; y<h; y++) {
        const b = (y+.19*step)/step, row = Math.floor(b), v = b-row;
        for (let x=0; x<w; x++,i++) {
          const a = (x+.37*step)/step, col = Math.floor(a), u = a-col;
          const k = row*stride+col;
          const tl = grid[k], tr = grid[k+1], bl = grid[k+stride], br = grid[k+stride+1];
          const facet = u+v<1 ? tl+(tr-tl)*u+(bl-tl)*v : br+(bl-br)*(1-u)+(tr-br)*(1-v);
          slope[i] += (facet+.65*Math.abs(facet))*amplitude;
        }
      }
    }
    function fold(a) {
      const d = a - Math.round(a);
      return (Math.floor(a)%2 ? 1 : -1)*(20+160*d/(.01+Math.abs(d))*Math.exp(-Math.abs(d)*26));
    }
    const columns = Float32Array.from({length:w},(_,x)=>fold(x*8/w));
    for (let y=0,i=0; y<h; y++) {
      const line = fold(y*4/h);
      for (let x=0; x<w; x++,i++) slope[i] += columns[x]+line;
    }
    // A cool silver face and the warm reverse where the thin edges curl.
    const silver = new Uint32Array(512), gold = new Uint32Array(512);
    const rgb = (r,g,b) => 0xff000000 | Math.min(255,b)<<16 | Math.min(255,g)<<8 | Math.min(255,r);
    for (let i=0;i<512;i++) {
      const a = i*tau/512;
      const light = clamp(.59+.30*Math.cos(a)+.19*Math.sin(3*a)+.10*Math.sin(6*a)+.045*Math.sin(10*a));
      const specular = 65*Math.pow(light,8);
      silver[i] = rgb(23+236*light,31+231*light,43+222*light);
      gold[i] = rgb(80+252*light,39+194*light+specular,9+81*light+specular*2);
    }
    return {surface,w,h,shade(phase,bank,yaw) {
      for (let x=0;x<w;x++) {
        const u = 2*x/w-1;
        const tilt = phase+4.4*u;
        const shine = Math.round(136*Math.cos(tilt)+111*u*u*u+120*bank+78*yaw);
        const lip = h*(.018+.102*Math.pow(Math.abs(u),7)+.014*Math.sin(tilt*2));
        const edge = h*(.012+.094*Math.pow(Math.max(0,-u),5));
        for (let y=0,i=x;y<h;y++,i+=w) {
          const reverse = y<lip || y>h-edge || x<2 || x>=w-2;
          pixels[i] = reverse ? gold[(slope[i]-shine)&511] : silver[(slope[i]+shine)&511];
        }
      }
      paint.putImageData(image,0,0);
    }};
  }
  let foil;
  function blanket(seconds,bank,turn) {
    foil ??= makeFoil();
    const phase = seconds*3.7, yaw = -.15 + turn*(Math.PI+.3);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const pitch = .46+.07*Math.sin(seconds*1.8);
    const up = Math.sin(pitch), depth = Math.cos(pitch);
    function point(u,v) {
      v *= 1+.009*Math.sin(47*u)+.006*Math.cos(89*u);
      const z = u*sn+v*cs;
      // The weight of the passenger steadies the center of the foil.
      const lift = .10*u*u*Math.sin(4.4*u+phase) + .13*u*u*u*u +
        v*(bank+.06*Math.cos(3*u+phase)) + .035*v*v +
        .014*Math.cos(17*u+phase*2)*v + .045*Math.sin(8*u-phase)*u*u;
      const k = size*.5/(1+(u*sn*depth-lift*up)*.18);
      return [(u*cs-v*sn)*k,-(z*up+lift*depth)*k];
    }
    foil.shade(phase,bank,yaw);
    // Draw narrow projected strips back to front so the folds can overlap.
    const strips = 64, sw = foil.w/strips;
    for (let i=0;i<strips;i++) {
      const j = sn>0 ? strips-1-i : i;
      const u = 2*j/strips-1, du = 2/strips;
      const [x,y] = point(u,.58);
      const [bx,by] = point(u,-.58);
      const [ax,ay] = point(u+du,0);
      const [mx,my] = point(u,0);
      ctx.save();
      ctx.transform(ax-mx,ay-my,bx-x,by-y,x,y);
      ctx.drawImage(foil.surface,j*sw,0,sw,foil.h,-.06,0,1.12,1);
      ctx.restore();
    }
    if (rider.naturalWidth) {
      // The knee and boot sit on the same projected plane as the foil. Turn
      // the rider about the vertical axis with the sheet on the return pass.
      const [kx,ky] = point(-.24,0), [fx,fy] = point(.35,0);
      ctx.save();
      ctx.translate((kx+fx)/2,(ky+fy)/2);
      ctx.rotate(Math.atan2((fy-ky)*cs,Math.abs(fx-kx)+size*.03));
      const shadow = ctx.createRadialGradient(0,0,0,0,0,size*.32);
      shadow.addColorStop(0,'#120b09de');
      shadow.addColorStop(1,'#120b0900');
      ctx.save();
      ctx.scale(.52+.48*Math.abs(cs),.22);
      ctx.fillStyle = shadow;
      ctx.fillRect(-size*.33,-size*.33,size*.66,size*.66);
      ctx.restore();
      const h = size*.665, w = h*rider.naturalWidth/rider.naturalHeight;
      ctx.scale(Math.sign(cs)*Math.max(.53,Math.abs(cs)),1);
      ctx.drawImage(rider,-w*.55,-h*.964,w,h);
      ctx.restore();
      // A glint hides the instant when the cutout changes facing.
      const wink = Math.pow(Math.sin(Math.PI*turn),12);
      if (wink>.01) sparkle(0,-h*.52,size*.29*wink,wink);
    }
    for (const [u,v,offset] of [[-.62,.23,.3],[.42,-.31,3.4],[.84,.45,2]]) {
      const flare = Math.pow(Math.max(0,Math.sin(phase+offset)),20);
      if (flare>.01) sparkle(...point(u,v),size*.034*flare,flare*.92);
    }
  }
  // The log is just part of the gag. Keep the wiki and its search index intact.
  const messages = [
    [0,'ACME > 0 bugs found'],
    [.97,'ACME > 1 bug found'],
    [2.1,'ACME > 1 bug fixed'],
    [3.7,'ACME > 65,535 new bugs'],
    [6.25,'ACME > Working as intended.'],
    [7.7,'']
  ];
  function draw(now) {
    const seconds = Math.max(0,(now-start)/1000);
    if (!stage.isConnected || now-start >= duration) return stop();
    const progress = (from,to) => clamp((seconds-from)/(to-from));
    ctx.clearRect(-side/2,-side/2,side,side);
    let x = width*.5, y = height*.45;
    if (!reduced.matches) {
      while (messages.length && seconds >= messages[0][0]) consoleLine.textContent = messages.shift()[1];
      // Accelerate out from behind the rail, dip, then kick up into a loop.
      const pass = progress(.15,7.87);
      const across = Math.sin(pass*Math.PI/2);
      const jump = Math.sin(Math.PI*progress(3.71,6.34));
      const flip = ease(progress(4.31,5.83));
      const turn = ease(progress(7.45,8.29));
      const away = ease(progress(8,11.33));
      const far = width*.84-size*.31;
      const arc = across*far-(1-across)*size*.64;
      x = arc+(width*.28-arc)*away;
      y = height*(.31+.31*Math.sin(pass*2.15)-.275*jump*jump+.035*Math.sin(seconds*1.94));
      y += (height*.31-y)*away;
      const scale = (.64+.37*Math.sin(pass*2.1)+.11*jump)*(1-away);
      const lean = .16*Math.cos(pass*3.7)+.10*Math.sin(seconds*2.14)-.19*Math.sin(turn*Math.PI);
      const bank = .095*Math.cos(seconds*1.46)+.22*Math.sin(turn*Math.PI);
      if (scale>.004) {
        ctx.save();
        if (x<side/2) {
          ctx.beginPath();
          ctx.rect(-x,-side/2,side,side);
          ctx.clip();
        }
        ctx.rotate(lean-tau*flip);
        ctx.scale(scale,scale);
        ctx.translate(0,size*.26);
        blanket(seconds,bank,turn);
        ctx.restore();
      }
      sky.style.opacity = ease(progress(6.76,9.95))*(1-ease(progress(10.89,12)));
    }
    canvas.style.transform = 'translate3d('+(left+x-side/2)+'px,'+(y-side/2)+'px,0)';
    const light = reduced.matches ? seconds/.45 : progress(11.1,12);
    if (light>0 && light<1) {
      const flash = Math.sin(Math.PI*light);
      sparkle(0,0,26*flash,flash);
      if (!reduced.matches) sparkle(-20,14,6*flash,flash*.85);
    }
    frame = requestAnimationFrame(draw);
  }
  draw(start);
}
