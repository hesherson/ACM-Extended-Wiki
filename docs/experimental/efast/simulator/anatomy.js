// Project a visible sample from each structure into the same plane as the
// ultrasound image. No fixed scan positions, duplicate anatomy or extra rays.
(() => {
  'use strict';
  const A = USRender.structures;
  // In a crowded slice, show the chambers and valve leaflets before the wall.
  // Minimum areas refer to a 192 by 448 acquisition. Thin interfaces use
  // beam counts instead of area so switching quality keeps them visible.
  const structures = [
    [A.RV,'Right ventricle',92], [A.LV,'Left ventricle',92],
    [A.RA,'Right atrium',80], [A.LA,'Left atrium',80],
    [A.MITRAL,'Mitral valve',6], [A.TRICUSPID,'Tricuspid valve',6],
    [A.EFFUSION,'Pericardial fluid',90], [A.SEPTUM,'Ventricular septum',95],
    [A.SAC,'Pericardium',80],
    [A.TRACHEA,'Trachea',8,true], [A.RING,'Tracheal cartilage',65],
    [A.THYROID,'Thyroid',170], [A.CAROTID,'Carotid artery',100], [A.JUGULAR,'Jugular vein',100],
    [A.FLUID,'Pleural fluid',125], [A.LUNG,'Compressed lung',130],
    [A.RK,'Right kidney',135], [A.LK,'Left kidney',135],
    [A.LIVER,'Liver',175], [A.SPLEEN,'Spleen',175], [A.DIAPHRAGM,'Diaphragm',32],
    [A.AORTA,'Aorta',105], [A.CAVA,'Inferior vena cava',105],
    [A.PLEURA,'Pleural line',10,true], [A.SPINE,'Spine',12,true],
    [A.STERNUM,'Sternum',9,true], [A.RIB,'Rib',9,true],
    [A.CARTILAGE,'Costal cartilage',105], [A.MUSCLE,'Intercostal muscle',120]
  ];
  const svg = (type,props) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg',type);
    for (const key in props) node.setAttribute(key,props[key]);
    return node;
  };
  const limit = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const sq = x => x*x;
  const ctx = document.createElement('canvas').getContext('2d');
  const labels = new Map();
  const ids = Object.keys(A).length + 1;
  const counts = new Uint32Array(ids), lines = new Float64Array(ids), depths = new Float64Array(ids);
  const active = new Array(ids);
  function targets(r) {
    const {NL,NS,anatomy,pose} = r;
    counts.fill(0); lines.fill(0); depths.fill(0); active.fill(null);
    for (let l=0,i=0;l<NL;l++) {
      for (let s=0;s<NS;s++,i++) {
        const id=anatomy[i];
        if (id) { counts[id]++; lines[id]+=l; depths[id]+=s; }
      }
    }
    const points=[];
    for (const [id,name,min,thin] of structures) {
      const old=labels.get(id);
      const threshold=min*(NL/192)*(thin?1:NS/448);
      if (counts[id]<threshold*(old?.visible ? .6 : 1)) continue;
      const heart=points.some(p=>p.id<=A.TRICUSPID);
      // Keep chest wall clutter out of a cardiac or flank view.
      if (heart && id>A.EFFUSION) break;
      if (id>=A.RIB && id<=A.MUSCLE && points.some(p=>p.id>=A.LIVER && p.id<=A.DIAPHRAGM)) continue;
      const row=lines[id]/counts[id], col=depths[id]/counts[id];
      // Paired vessels can put their combined centroid midway across the neck.
      // Follow the same vessel until the beam leaves it.
      const near=old?.visible && old.NL===NL && Math.abs(pose.th-old.th)<8 &&
        Math.abs(pose.v-old.v)<.014 && Math.abs(pose.psi-old.psi)<22;
      const p={id,name,row,col,NL,th:pose.th,v:pose.v,psi:pose.psi,score:Infinity,previous:near?old:null};
      active[id]=p; points.push(p);
      if (points.length===6) break;
    }
    // The mean can land in a cavity, behind a rib or between two leaflets.
    // Snap to a real sample and favour the same leaflet on successive frames.
    for (let l=0,i=0;l<NL;l++) {
      for(let s=0;s<NS;s++,i++) {
        const p=active[anatomy[i]];
        if (!p) continue;
        const old=p.previous;
        const lateral = r.probe==='linear'?r.width:(r.Rc+(s+.5)*r.ds)*2*r.half;
        const dx=lateral/NL;
        let score=sq((l-p.row)*dx)+sq((s-p.col)*r.ds);
        // On the flanks two separated arcs of the diaphragm can be
        // visible. Prefer the chest wall arc that stays in view longer.
        if (p.id===A.DIAPHRAGM && Math.abs(pose.th)>60) score+=s*r.ds*160;
        if (p.id===A.SAC) score-=s*r.ds*52;
        if (old) score+=.62*(sq((l-old.l)*dx)+sq((s-old.s)*r.ds));
        if (score<p.score) { p.score=score; p.l=l; p.s=s; }
      }
    }
    return points;
  }

  function project(p,r,g,size,ox,oy) {
    const t=(p.l+.5)/r.NL, z=(p.s+.5)*r.ds, scale=size/640;
    const angle=(t-.5)*2*r.half, radial=(r.Rc+z)*g.scale;
    const linear=r.probe==='linear';
    p.x=ox+scale*(linear?g.x0+t*g.w:g.x0+Math.sin(angle)*radial);
    p.y=oy+scale*(g.y0+(linear?z*g.scale:Math.cos(angle)*radial-r.Rc*g.scale));
  }
  function makeLabel(id,name) {
    const group=svg('g',{'data-structure':name});
    const path=svg('path',{}), dot=svg('circle',{}), text=svg('text',{});
    group.append(path,dot,text);
    const item={group,path,dot,text};
    labels.set(id,item);
    return item;
  }
  function draw(view,p,left,edge,fs,allow) {
    const item=labels.get(p.id)||makeLabel(p.id,p.name);
    const {group,path,dot,text}=item;
    if (!item.visible) view.append(group);
    const dir=left?1:-1;
    const words=p.name.split(' '), rows=[];
    for(const word of words) {
      const i=rows.length-1;
      if(i>=0 && ctx.measureText(rows[i]+' '+word).width<=allow) rows[i]+=' '+word;
      else rows.push(word);
    }
    const width=Math.ceil(Math.max(...rows.map(line=>ctx.measureText(line).width)));
    const key=[rows.join('|'),edge,left,fs].join('/');
    if(item.key!==key) {
      item.key=key;
      text.setAttribute('text-anchor',left?'start':'end');
      text.setAttribute('font-size',fs);
      text.replaceChildren(...rows.map((line,i)=>{
        const t=svg('tspan',{x:0,y:(i-(rows.length-1)*.5)*fs*1.02+fs*.34});
        t.textContent=line;
        return t;
      }));
    }
    const y=Math.round(p.labelY);
    text.setAttribute('transform','translate('+edge+' '+y+')');
    const start=edge+dir*(width+6);
    const elbow=start+dir*limit((p.x-start)*dir*.38,3,34);
    path.setAttribute('d','M'+start+' '+y+'H'+elbow+'L'+p.x.toFixed(1)+' '+p.y.toFixed(1));
    dot.setAttribute('cx',p.x.toFixed(1)); dot.setAttribute('cy',p.y.toFixed(1));
    dot.setAttribute('r',fs<13?2.4:3.2);
    Object.assign(item,{visible:true,l:p.l,s:p.s,left,order:p.order,NL:p.NL,th:p.th,v:p.v,psi:p.psi,y});
  }
  function clear() {
    for (const item of labels.values()) {item.group.remove();item.visible=false;}
  }
  window.ScanLabels = {
    clear,
    render(view,r,g,size,height) {
      const width=view.clientWidth, h=view.clientHeight;
      if(!width || !h || !size) return;
      const ox=(width-size)/2, oy=(h-size)/2;
      const fs=limit(Math.round(width*.026),12,17), inset=limit(Math.round(width*.025),7,25);
      ctx.font='550 '+fs+'px "Roboto Condensed",sans-serif';
      const points=targets(r);
      for (const p of points) project(p,r,g,size,ox,oy);
      for(const [id,item] of labels) if (!active[id] && item.visible) {
        item.visible=false; item.group.remove();
      }
      const maxY=Math.min(h,oy+size*height/640+(height<640?0:oy));
      // Keep labels on their nearest margin with a stable ordering while the
      // heart beats. The motion strip below a B + M scan stays clear.
      const center=width/2;
      const flank=Math.abs(r.pose.th)>60 && !r.inNeck;
      const sideKey=p=>p.x+(p.previous?(p.previous.left?-1:1)*size*(flank ? .2 : .045):0);
      points.sort((a,b)=>sideKey(a)-sideKey(b));
      // When the diaphragm leaves the plane, keep the other organs on
      // their margins instead of rebalancing the list with each breath.
      const n=points.length, maxSide=flank && n>=4 ? 3 : Math.ceil(n/2);
      const split=limit(points.filter(p=>sideKey(p)<center).length,n-maxSide,maxSide);
      for (const left of [true,false]) {
        const side=left?points.slice(0,split):points.slice(split);
        if(!side.length)continue;
        const order=p=>p.y+(p.previous?p.previous.order*fs*.8:0);
        side.sort((a,b)=>order(a)-order(b));
        const margin=fs*1.25, gap=Math.min(Math.max(fs*2.48,size*.12),(maxY-2*margin)/Math.max(1,side.length-1));
        let last=margin-gap;
        side.forEach((p,i)=>{
          p.order=i;
          const target=p.y+(i-(side.length-1)/2)*size*.10;
          const prev=p.previous;
          const hold=prev && prev.left===left && Math.abs(prev.y-target)<size*.23;
          // Steady the text on a heartbeat. Only the pin must track the
          // current frame exactly, including the moving valve leaflets.
          const y=hold ? prev.y+(target-prev.y)*.17 : target;
          p.labelY=limit(y,last+gap,maxY-margin-(side.length-i-1)*gap);
          last=p.labelY;
          draw(view,p,left,left?inset:width-inset,fs,Math.min(width*.24,Math.max(70,(left?p.x:width-p.x)-inset-24)));
        });
      }
      const names=points.map(p=>p.name).join(', ')||'No visible landmarks';
      if(view.getAttribute('aria-label')!==names)view.setAttribute('aria-label',names);
    }
  };
})();
