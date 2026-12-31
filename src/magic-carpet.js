// A single reader lifetime owns the flight, including its canvas and clock.
let cancelFlight;
viewCleanup(() => cancelFlight?.());
function flyCarpet() {
  cancelFlight?.();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  canvas.dataset.magicCarpet = '';
  canvas.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:2000';
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const size = Math.round(Math.max(144,Math.min(336,innerWidth*.39,innerHeight*.52)));
  const side = size*2, dpr = Math.min(devicePixelRatio,2);
  canvas.width = canvas.height = Math.ceil(side*dpr);
  canvas.style.width = canvas.style.height = side+'px';
  ctx.scale(dpr,dpr);
  ctx.translate(size,size);
  document.body.append(canvas);
  const start = performance.now();
  let frame;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.remove();
    cancelFlight = null;
  }
  cancelFlight = stop;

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
  function blanket(t,scale,bank,turn) {
    foil ??= makeFoil();
    const phase = t*tau*4.3, yaw = -.24 + turn*1.94;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const pitch = .62+.14*Math.sin(t*tau*1.5);
    const up = Math.sin(pitch), depth = Math.cos(pitch);
    function point(u,v) {
      v *= 1+.009*Math.sin(47*u)+.006*Math.cos(89*u);
      const z = u*sn+v*cs;
      const height = .085*Math.sin(4.4*u+phase) + .13*u*u*u*u +
        v*(bank+.06*Math.cos(3*u+phase)) + .035*v*v +
        .014*Math.cos(17*u+phase*2)*v + .045*Math.sin(8*u-phase)*u*u;
      const k = size*.5*scale/(1+(u*sn*depth-height*up)*.18);
      return [(u*cs-v*sn)*k,-(z*up+height*depth)*k];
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
    for (const [u,v,offset] of [[-.62,.23,.3],[.42,-.31,3.4],[.84,.45,2]]) {
      const flare = Math.pow(Math.max(0,Math.sin(phase+offset)),20);
      if (flare>.01) sparkle(...point(u,v),size*.034*scale*flare,flare*.92);
    }
  }
  function draw(now) {
    const elapsed = now-start;
    const t = reduced.matches ? 1 : clamp(elapsed/4200);
    const turn = ease(clamp((t-.48)/.44));
    const away = ease(clamp((t-.59)/.41));
    const scale = (.78+.26*Math.sin(Math.PI*t))*(1-away);
    const x = innerWidth*(-.29+1.85*t-.81*t*t) - size*.35*(1-turn)*(1-t);
    const y = innerHeight*(.64-.14*t-.26*turn+.068*Math.sin(tau*(1.45*t-.08))*(1-turn));
    canvas.style.transform = 'translate3d('+(x-size)+'px,'+(y-size)+'px,0)';
    ctx.clearRect(-size,-size,side,side);
    if (t < 1) {
      const bank = .14*Math.cos(tau*t*1.35)+.37*Math.sin(turn*Math.PI);
      blanket(t,scale,bank,turn);
    }
    const light = reduced.matches ? elapsed/450 : (elapsed-4050)/640;
    if (light>0 && light<1) {
      const flash = Math.sin(Math.PI*light);
      sparkle(0,0,18*flash,flash);
      if (!reduced.matches) sparkle(-15,10,5*flash,flash*.85);
    }
    if (light >= 1 || !canvas.isConnected) return stop();
    frame = requestAnimationFrame(draw);
  }
  draw(start);
}
