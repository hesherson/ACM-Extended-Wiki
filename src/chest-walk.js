/* Chest workspace in B456 body coordinates, cropped to the treatment area.
   Positions in fn_chestSealInit, fingertip feedback in fn_chestSealTick.
   The example path is authored. No game session or network access required. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const text = key => WikiLanguage.text(key);
  const clamp = t => Math.min(1, Math.max(0,t));
  const ease = t => t*t*(3-2*t);
  const tint = (a,b,t) => 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')+')';
  const danger=[217,51,51], warning=[255,217,41], success=[51,255,77];
  const diameter=12.5/.78, spacing=diameter*.88;
  const sealArt='img/trauma/chest-seal.png';
  const art=name=>'img/chest-seal/'+name+'.webp';

  for (const player of document.querySelectorAll('[data-chest-walk]')) {
    const needle=player.dataset.chestWalk==='needle';
    const cues=needle
      ? ['Feel for the gap','5th intercostal space','Select the NAR SPEAR','Needle in place']
      : ['Sweep the chest','Wound revealed','Select the seal','Seal applied'];
    // A still interval at each stop keeps the in game cue visible while
    // the caption points to it. The controls can return to any exact stop.
    const stops=needle ? [0,3200,5950,8640] : [0,4850,7600,10290];
    const pauses=[1050,1650,1080,Infinity];
    const end=stops.at(-1)+650;
    const [tx,ty]=needle ? [574.21875,292.96875] : [553,267];
    const [sx,sy]=[749,needle?354:224];
    const path=needle
      ? [[0,574,219],[.55,574,281],[1,tx,ty]]
      : [[0,443,245],[.21,443,389],[.27,479,389],[.48,479,244],[.54,516,244],[.76,516,389],[.82,559,389],[1,559,ty+39]];
    const mask='walk-dot-'+player.dataset.chestWalk;
    player.innerHTML=`
      <div class="walk-frame">
        <svg viewBox="270 132 572 322" aria-hidden="true" class="walk-body">
          <defs><mask id="${mask}" maskContentUnits="objectBoundingBox" style="mask-type:alpha"><image href="${art('dot_grad_ca')}" width="1" height="1" preserveAspectRatio="none"/></mask></defs>
          <g class="walk-scene">
          <image href="${art('body_background')}" width="1000" height="1000"/>
          <image href="${art('cs_zone_front_ca')}" x="40" width="920" height="1000"/>
          <rect x="693" y="168" height="112" width="112" fill="#06090d" opacity=".81"/>
          <image href="${sealArt}" x="700" y="175" width="98" height="98"/>
          <rect x="693" y="298" height="112" width="112" fill="#06090d" opacity=".81"/>
          <image href="img/items/nar_spear_ca.png" x="700" y="305" width="98" height="98"/>
          <image class="walk-hole" href="${art('hole1_ca')}" x="${tx-11.5}" y="${ty-11.5}" width="23" height="23"/>
          <g class="walk-dots"></g>
          <image class="walk-tool" href="${needle?art('nar_spear_left_ca'):sealArt}" width="${needle?1000:50}" height="${needle?1000:50}"/>
          <image class="walk-placed" href="${needle?art('nar_spear_left_placed_ca'):sealArt}" x="${needle?0:tx-25}" y="${needle?0:ty-25}" width="${needle?1000:50}" height="${needle?1000:50}"/>
          <path class="walk-pointer" d="M0 0 2 27 9 20 15 32 21 29 15 17 25 17Z" fill="white" stroke="#0b0e10" stroke-width="2"/>
          </g>
          <g class="walk-guide" fill="none" stroke="currentColor" stroke-width="2">
            <circle r="23"/><path/>
          </g>
        </svg>
        <div class="walk-label" dir="auto"></div>
        <div class="walk-button" aria-hidden="true"><svg viewBox="0 0 24 30"><rect x="1" y="1" width="22" height="28" rx="10" fill="#fafafa"/><path d="M10 2A9 9 0 0 0 2 11v1h8Z" fill="#df422c"/><path d="M1 13h22M10 2v11M14 2v11" fill="none" stroke="#0b0e10" stroke-width="2"/></svg><b></b></div>
      </div>
      <div class="walk-bar">
        <button class="walk-play" type="button"><svg viewBox="0 0 20 20" aria-hidden="true"><path/></svg><span></span></button>
        <div class="walk-stops"></div>
        <output dir="auto"></output>
      </div>`;
    const get=s=>player.querySelector(s);
    const dots=get('.walk-dots'), guide=get('.walk-guide'), label=get('.walk-label');
    const button=get('.walk-button'), play=get('.walk-play'), tool=get('.walk-tool');
    const segments=get('.walk-stops');
    dots.innerHTML=Array(needle?1:4).fill('<rect width="'+diameter+'" height="'+diameter+'" mask="url(#'+mask+')"/>').join('');
    let now=0, last=0, pending=0, visible=false, paused=reduce.matches, current=-1;
    const jump=cues.map((key,i)=>{
      const step=document.createElement('button');
      step.type='button';
      step.addEventListener('click',()=>seek(i===3?end:stops[i]));
      segments.append(step);
      return step;
    });
    function toggleLabel() {
      const done=now===end;
      const caption=text(done?'Replay':paused?'Play':'Pause');
      play.querySelector('span').textContent=caption;
      play.querySelector('path').setAttribute('d',done?'M5 5V1L0 6l5 5V8a6 6 0 1 1-1 7l-2 2A9 9 0 1 0 5 5':paused?'M4 2 18 10 4 18Z':'M4 3h4v14H4zm8 0h4v14h-4z');
      play.setAttribute('aria-label',done?text('Replay demo'):caption);
    }
    function render() {
      const i=stops.findLastIndex(t=>now>=t);
      const elapsed=now-stops[i], hold=elapsed<pauses[i];
      const t=hold?0:clamp((elapsed-pauses[i])/(stops[i+1]-stops[i]-pauses[i]));
      let x=tx,y=ty;
      if (i===0) {
        const n=path.findIndex(point=>point[0]>t);
        const [p,a,b]=path[n-1], [q,c,d]=path[n];
        const k=ease((t-p)/(q-p));
        x=a+(c-a)*k;
        y=b+(d-b)*k;
      } else if (i===1) {
        x=tx+(sx-tx)*ease(t);
        y=ty+(sy-ty)*ease(t)+(needle?0:39*(1-ease(t)));
      } else if (i===2) {
        x=sx+(tx-sx)*ease(t);
        y=sy+(ty-sy)*ease(t);
      }
      const seating=needle && i===3 ? clamp(elapsed/235) : 1;
      const held=i===2 && elapsed>=pauses[i]-260 || seating<1;
      const feeling=i===0 || (i===1 && elapsed<550);
      const click=i===2 && hold || i===3 && elapsed<440;
      // Follow the tip in close at contact, then leave the seated overlay in view.
      const zoom=needle ? 1 + 1.32*(i===2?ease(t):i===3?1:0) : 1;
      get('.walk-scene').setAttribute('transform','translate('+tx+' '+ty+') scale('+zoom+') translate('+(-tx)+' '+(-ty)+')');
      const target=i===1||i===3;
      if (i!==current) {
        current=i;
        player.dataset.step=String(i+1);
        jump.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
        get('output').textContent=(i+1)+' / 4';
        label.textContent=text(cues[i]);
        const seat=needle && i===3;
        const ax=seat?560:target?tx:i===2?sx:x;
        const ay=seat?277:target?ty:i===2?sy:needle?y:y-39;

        label.style.right=i===2?'30%':'3%';
        label.style.top=i===2?(needle?'69%':'28%'):'20%';
        guide.firstElementChild.setAttribute('cx',ax);
        guide.firstElementChild.setAttribute('cy',ay);
        guide.firstElementChild.setAttribute('r',i===2?55:i===0&&!needle?31:seat?39:i===3?34:24);
        guide.lastElementChild.setAttribute('d',i===2?'M693 '+ay+'H656':'M'+(ax+21)+' '+(ay-12)+' L629 197 H675');
      }
      label.classList.toggle('shown',hold);
      guide.style.opacity=hold?'1':'0';
      button.hidden=!(feeling||click);
      const side=needle&&feeling?'RMB':'LMB';
      if (button.dataset.side!==side) {
        button.dataset.side=side;
        button.querySelector('b').textContent=side;
      }
      get('.walk-hole').style.opacity=!needle && (i>=1 || Math.hypot(x-6-tx,y-39-ty)<7.36)?'1':'0';
      get('.walk-pointer').setAttribute('transform','translate('+x+' '+y+')');
      get('.walk-pointer').style.opacity=i===3?'0':feeling&&needle?'.48':'1';
      dots.style.opacity=feeling?'1':'0';
      if (feeling) {
        const f=clamp(1-Math.abs(y-293)/15);
        [...dots.children].forEach((dot,j)=>{
          const u=needle?x:x+(j-.5*3)*.9*spacing;
          const v=needle?y:y-1.6*diameter-(j===1||j===2?1.02:.62)*spacing;
          const r=Math.hypot(u-tx,v-ty);
          dot.setAttribute('x',u-diameter/2);
          dot.setAttribute('y',v-diameter/2);
          dot.setAttribute('fill',needle?(f<.5?tint(danger,warning,2*f):tint(warning,success,2*f-1))
            :r<7.36?'#ffebb3':r<13.25?'#ff731f':'#d93333');
        });
      }
      const opacity=needle ? .5+.5*clamp((190-Math.hypot(x-tx,y-ty))/172) : .95;
      tool.style.opacity=held ? opacity*(i===3?1-ease(seating):1) : 0;
      if (held) {
        const slide=i===3 ? ease(seating)*36 : 0;
        tool.setAttribute('transform','translate('+(x-(needle?450.2:25)-slide)+' '+(y-(needle?497.1:25))+')');
      }
      get('.walk-placed').style.opacity=i===3 ? (needle?ease(seating):.95) : 0;
    }
    function frame(time) {
      pending=0;
      if (last) now=Math.min(end,now+Math.min(80,time-last));
      last=time;
      render();
      if (now===end) { paused=true; toggleLabel(); }
      else pending=requestAnimationFrame(frame);
    }
    function sync() {
      last=0;
      cancelAnimationFrame(pending);
      if (!paused && visible && !document.hidden) pending=requestAnimationFrame(frame);
      toggleLabel();
    }
    function seek(value) {
      now=value; paused=true; render(); sync();
    }
    function translate() {
      jump.forEach((b,j)=>b.title=text(cues[j]));
      jump.forEach(b=>b.setAttribute('aria-label',b.title));
      current=-1;
      render();
      toggleLabel();
    }
    play.addEventListener('click',()=>{
      if (now===end) now=0;
      paused=!paused;
      render(); sync();
    });
    listen(window,'wiki-language-change',translate);
    listen(document,'visibilitychange',sync);
    listen(reduce,'change',()=>seek(stops[current]));
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.intersectionRatio>=.4;
      sync();
    },{threshold:[0,.4]});
    player.hidden=false;
    translate();
    observer.observe(player);
    viewCleanup(()=>{observer.disconnect();cancelAnimationFrame(pending)});
  }
})();
