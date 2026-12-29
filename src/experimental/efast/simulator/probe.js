// Orthographic transducer for the anterior map. The small depth buffer belongs
// to the instrument only. There is no second animation loop or WebGL context.
(() => {
  'use strict';
  const pad = [51, 65, 76], seam = [82, 94, 103], shell = [228, 227, 217];
  const boot = [124, 139, 148], index = [14, 120, 217];
  const sides = 40, directions = Array.from({length:sides}, (_, i) => {
    const t = i * Math.PI * 2 / sides;
    return [Math.cos(t), Math.sin(t)];
  });
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const size = 480, image = document.createElement('canvas');
  image.width = image.height = size;
  const surface = image.getContext('2d'), pixels = surface.createImageData(size,size);
  const depth = new Float32Array(size*size);
  let lastKey = '', bounds;

  // Loft sections from the acoustic face to the cord. Dimensions are in mm.
  // The convex array fans out at the foot and curves along its long axis.
  function profile(aperture, width) {
    const w = width / 2, a = aperture, arc = 9 * a;
    const rings = [
      // height, half thickness, half width, material, curvature, roundedness
      [0, 5.9, w-1, pad, arc, 4],
      [1, 6.9, w, pad, arc, 4],
      [4, 7.3, w+.5, seam, arc, 4],
      [4.5, 8.3, w+1, shell, arc, 4],
      [6.5, 9, w+1.3, shell, arc, 4],
      [11, 9.6, w+1, shell, arc*.9, 4],
      [17, 10, w-.2-a, shell, arc*.65, 3.6],
      [21, 10.2, w-1-a*2, seam, arc*.5, 3.6],
      [21.8, 10.2, w-1-a*2, shell, arc*.5, 3.6],
      [26, 10.3, w-2-3*a, shell, arc*.33, 3.4],
      [34, 10.4, 15.5+4*a, shell],
      [44, 10.9, 14+1.2*a, shell],
      [58, 11.4, 13.3, shell],
      [73, 11.5, 13.8, shell],
      [82, 11.2, 13.3, shell],
      [86, 10.6, 12.4, shell],
      [89, 9.5, 11.6, shell],
      [91, 7.5, 9.2, shell],
      [91.4, 5.9, 6.3, seam],
      [92, 5.7, 5.7, boot],
      [94, 5.7, 5.7, boot]
    ];
    for (let i=0; i<5; ++i) {
      const z = 94.5 + 3*i, r = 5.6 - .45*i;
      rings.push([z,r-.55,r-.55,seam],[z+1,r-.55,r-.55,boot],[z+1.3,r,r,boot]);
    }
    rings.push([111,3.3,3.3,boot],[113,3,3,pad],[113,0,0,pad]);
    return rings;
  }

  // Gouraud shading with a fixed soft key, fill from the right and edge light.
  function illuminate(p,u,v,w) {
    const l = Math.hypot(u,v,w) || 1;
    const key = Math.max(0,(-.49*u-.65*v+.58*w)/l);
    const fill = Math.max(0,(.88*u-.25*v+.4*w)/l);
    p.light = .34 + .64*key + .25*fill;
    p.shine = 33*Math.pow(Math.max(0,(-.28*u-.37*v+.886*w)/l),22)
      + 21*Math.pow(1 - Math.min(1,Math.abs(w/l)),3);
  }

  function triangle(a,b,c,color) {
    const x0 = Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
    const x1 = Math.min(size-1,Math.floor(Math.max(a.x,b.x,c.x)));
    const y0 = Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)));
    const y1 = Math.min(size-1,Math.floor(Math.max(a.y,b.y,c.y)));
    const bx=b.x-a.x, by=b.y-a.y, cx=c.x-a.x, cy=c.y-a.y;
    const area=bx*cy-cx*by;
    if (area <= 1e-6) return;
    const data = pixels.data;
    const handle = a.height>=26 && a.height<86;
    for (let y=y0; y<=y1; ++y) {
      for (let x=x0; x<=x1; ++x) {
        const s=((x-a.x)*cy-(y-a.y)*cx)/area, t=((y-a.y)*bx-(x-a.x)*by)/area;
        if (s< -1e-5 || t< -1e-5 || s+t>1.00001) continue;
        const f=1-s-t, z=f*a.z+s*b.z+t*c.z, i=y*size+x;
        if (depth[i]>=z) continue;
        depth[i]=z;
        const p=i*4, light=f*a.light+s*b.light+t*c.light, shine=f*a.shine+s*b.shine+t*c.shine;
        let red=light*color[0]+shine, green=light*color[1]+shine+3, blue=light*color[2]+shine+7;
        if (handle) {
          // The inset follows the curved sides of the shell in object space.
          const h=f*a.height+s*b.height+t*c.height;
          const u=(f*a.local+s*b.local+t*c.local)/6.8, v=(h-56)/23;
          const edge=u*u+v*v*v*v;
          if (edge < 1.08) {
            const rib=h>47 && h<66 && Math.abs(u)<.69 && h%4<1.5;
            const shade=edge>.86 || rib ? .65 : 1;
            red*=.34*shade;green*=.395*shade;blue*=.465*shade;
          } else if (edge<1.34) {
            red+=19;green+=19;blue+=19;
          }
        }
        data[p]=red;data[p+1]=green;data[p+2]=blue;
        data[p+3]=255;
      }
    }
  }

  function render(aperture, width, scale, rotation, dx, dy) {
    const dz = Math.sqrt(1-dx*dx-dy*dy), k=1/(1+dz);
    const cosine=Math.cos(rotation), sine=Math.sin(rotation);
    const rings = profile(aperture,width);
    // Rotate about the acoustic axis, then tip the entire instrument toward
    // the camera along the local chest normal. The contact point stays fixed.
    const mesh = rings.map(([h,r,w,,arc=0,n=2.55]) => directions.map(([c,s]) => {
      const q=Math.pow(Math.abs(c)**n+Math.abs(s)**n,-1/n);
      const x=r*c*q, y=w*s*q, z=h+arc*(s*q)**2;
      const u=x*cosine+y*sine, v=y*cosine-x*sine, dot=u*dx+v*dy;
      return {height:h,local:y,x:size/2+scale*(u+dx*(z-dot*k)),y:size/2+scale*(v+dy*(z-dot*k)),z:scale*(z*dz-dot)};
    }));
    depth.fill(-Infinity); pixels.data.fill(0);
    let left=size, top=size, right=0, bottom=0;
    for (let j=0;j<mesh.length;j++) {
      for (let i=0;i<sides;i++) {
        const p=mesh[j][i], a=mesh[j][(i+sides-1)%sides], b=mesh[j][(i+1)%sides];
        const c=mesh[Math.max(0,j-1)][i], d=mesh[Math.min(j+1,mesh.length-1)][i];
        const ux=b.x-a.x, uy=b.y-a.y, uz=b.z-a.z;
        const vx=d.x-c.x, vy=d.y-c.y, vz=d.z-c.z;
        illuminate(p,uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
        left=Math.min(left,p.x);top=Math.min(top,p.y);
        right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);
      }
    }
    for (let j=0;j<rings.length-1;j++) {
      for (let i=0;i<sides;i++) {
        const next=(i+1)%sides;
        const a=mesh[j][i], b=mesh[j][next], c=mesh[j+1][next], d=mesh[j+1][i];
        const h=rings[j][0], s=(directions[i][1]+directions[next][1])/2;
        let color=rings[j][3];
        if (h>=4.5 && h<17 && s<-.68) color=index;
        triangle(a,b,c,color); triangle(c,d,a,color);
      }
    }
    bounds = [Math.floor(left)-1, Math.floor(top)-1, Math.ceil(right-left)+3, Math.ceil(bottom-top)+3];
    surface.putImageData(pixels,0,0,...bounds);
  }

  function cable(ctx,x,y,dx,dy,scale) {
    // A stiff boot leads into a free bend. Let the cord leave the display
    // without a flip when the probe crosses the sternum.
    const tipX=x+dx*110*scale, tipY=y+dy*110*scale;
    ctx.beginPath(); ctx.moveTo(tipX,tipY);
    const sweep=200*Math.tanh((tipX-272)/110);
    ctx.bezierCurveTo(tipX+dx*80,tipY+dy*80,tipX+sweep*1.35,tipY+127,tipX+sweep,650);
    ctx.shadowOffsetX=3;ctx.shadowOffsetY=6;ctx.shadowBlur=6;ctx.shadowColor='rgba(0,0,0,.46)';
    for (const [width,color] of [[5.5,'#172026'],[4.6,'#58636c'],[3.2,'#8c979d'],[1.4,'#b9c0c3']]) {
      ctx.strokeStyle=color;
      ctx.lineWidth=width*scale;
      ctx.stroke(); ctx.shadowColor='transparent';
    }
  }

  window.drawProbe = function(ctx,{x,y,theta,rotation,aperture,length,unit,tilt=0,front=0}) {
    const scale=1.63+.06*(unit-1.7), angle=rotation*Math.PI/180;
    const width=length/scale, reach=113*scale;
    // The rib map wraps the circumference to keep both flanks in view.
    const outward=Math.sin(-theta*Math.PI/180*(90/114));
    let dx=.077+1.02*outward+.17*front;
    let dy=.57+.19*tilt-.16*outward*outward;
    dx=clamp(dx,Math.min(0,(19-x)/reach),Math.max(0,(ctx.canvas.width-x-19)/reach));
    dy=clamp(dy,-.55,(ctx.canvas.height-y-21)/reach);
    const ratio=Math.max(1,Math.hypot(dx,dy)/.84);
    dx/=ratio; dy/=ratio;
    // The chest and cord can move while the projected shape stays unchanged.
    const key=[dx,dy,rotation,aperture,length,unit].join();
    const aa=1.4;
    if (key!==lastKey) {
      render(aperture,width,scale*aa,angle,dx,dy);
      lastKey=key;
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(1.09,1.2);
    const shadow=ctx.createRadialGradient(0,5,0,0,5,length*.71);
    shadow.addColorStop(0,'rgba(0,0,0,.8)');
    shadow.addColorStop(.62,'rgba(0,0,0,.42)');
    shadow.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=shadow; ctx.fillRect(-length,-length,length*2,length*2);
    ctx.restore();

    ctx.save();
    ctx.translate(x+dx*reach*.5+8,y+dy*reach*.5+14);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.scale(2.25,1);
    const shade=ctx.createRadialGradient(0,0,0,0,0,44);
    shade.addColorStop(0,'rgba(0,0,0,.54)');
    shade.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=shade; ctx.fillRect(-44,-44,88,88);
    ctx.restore();

    ctx.save();
    cable(ctx,x,y,dx,dy,scale);
    ctx.translate(x,y); ctx.rotate(-angle);
    ctx.lineCap='butt';
    ctx.beginPath();ctx.moveTo(0,-length/2-2*unit);ctx.lineTo(0,length/2+unit);
    ctx.strokeStyle='#271c0c';ctx.lineWidth=17*scale;ctx.stroke();
    ctx.strokeStyle='#ffb43c';ctx.lineWidth=14*scale;ctx.stroke();
    ctx.fillStyle='#16202c';ctx.fillRect(-3,-length/2-unit,6,6);
    ctx.restore();
    const [u,v,w,h]=bounds;
    ctx.drawImage(image,u,v,w,h,x+(u-size/2)/aa,y+(v-size/2)/aa,w/aa,h/aa);

    // Only the housing is draggable. The cable and cast shadows are clear.
    return (mx,my) => {
      const ix=Math.round((mx-x)*aa+size/2), iy=Math.round((my-y)*aa+size/2);
      return ix>=0 && iy>=0 && ix<size && iy<size && depth[iy*size+ix]!==-Infinity;
    };
  };
})();
