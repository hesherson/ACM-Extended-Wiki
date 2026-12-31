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

  function rug(t,scale,bank,turn) {
    const phase = t*tau*4.3, yaw = -.24 + turn*1.94;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const pitch = .62+.14*Math.sin(t*tau*1.5);
    const up = Math.sin(pitch), depth = Math.cos(pitch);
    // Project the woven surface, border and fringes with the same moving
    // cross sections. Positive u is the leading edge.
    function point(u,v) {
      const z = u*sn+v*cs;
      const height = .085*Math.sin(4.4*u+phase) + .13*u*u*u*u +
        v*(bank+.06*Math.cos(3*u+phase)) + .035*v*v;
      const k = size*.5*scale/(1+(z*depth-height*up)*.18);
      return [(u*cs-v*sn)*k,-(z*up+height*depth)*k];
    }
    function patch(color,points) {
      ctx.beginPath();
      for (const [u,v] of points) ctx.lineTo(...point(u,v));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    function panel(color,length,width) {
      const vertices = [];
      for (let i=-24;i<=24;i++) vertices.push([length*i/24,width]);
      for (let i=24;i>=-24;i--) vertices.push([length*i/24,-width]);
      patch(color,vertices);
    }
    function diamond(color,x,y,w,h) {
      patch(color,[[x-w,y],[x,y-h],[x+w,y],[x,y+h]]);
    }
    const gold='#efb94f', ink='#102e4f', red='#a83348', cream='#fff1bf';
    for (const end of [-1,1]) {
      for (let j=-10;j<=10;j++) {
        const v = j*.054, u = end*(1.1+.022*Math.cos(j+phase));
        const tip = v+.018*Math.sin(j*1.5+phase);
        patch(j%2 ? gold : cream,[[end*.98,v-.009],[end*.98,v+.009],[u,tip+.015],[u,tip-.015]]);
      }
    }
    panel('#632139',1,.58);
    panel(gold,.985,.565);
    panel(ink,.965,.545);
    for (const sign of [-1,1]) {
      for (let j=-9;j<=9;j++) diamond(j%2 ? gold : '#6dc9c1',j*.093,sign*.5,.043,.03);
      for (let j=-5;j<=5;j++) diamond(j%2 ? gold : cream,sign*.916,j*.094,.034,.042);
    }
    panel(gold,.865,.447);
    panel(red,.845,.427);
    for (const end of [-1,1]) {
      diamond('#6d203a',end*.625,0,.19,.36);
      diamond(gold,end*.625,0,.135,.245);
      diamond(ink,end*.625,0,.111,.198);
      diamond(cream,end*.625,0,.04,.076);
      for (let j=-2;j<=2;j++) diamond(gold,j*.24,end*.33,.046,.04);
    }
    diamond(cream,0,0,.46,.392);
    diamond(gold,0,0,.43,.36);
    diamond(ink,0,0,.39,.327);
    diamond('#287084',0,0,.33,.27);
    patch(cream,[[-.155,-.047],[.155,-.047],[.155,.047],[-.155,.047]]);
    patch(cream,[[-.047,-.155],[.047,-.155],[.047,.155],[-.047,.155]]);
    // The shade travels along the folds, from nose to trailing edge.
    for (let i=-22;i<22;i++) {
      const u = i/22, next = (i+1)/22;
      const slope = Math.cos(4.4*u+phase);
      patch(slope<0 ? 'rgba(24,4,20,'+(-slope*.32)+')' : 'rgba(255,230,153,'+(slope*.21)+')',
        [[u,-.58],[u,.58],[next,.58],[next,-.58]]);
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
      rug(t,scale,bank,turn);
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
