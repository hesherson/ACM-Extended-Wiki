(function () {
  'use strict';
  if (!window.USRender) {
    $('startup').textContent = 'Reload the page to restart the scan.';
    return;
  }
  const U = window.USRender;
  U.FONT = '"Roboto Condensed", "Arial Narrow", sans-serif';
  var frozen = false, savedBreaths = 16;
  var LUNG_EDGE = [[0, 15.5], [40, 17.4], [90, 21.9], [150, 27], [180, 27.5]];
  // Preserve the original six map shortcuts and add the left fifth space.
  const FRONT = [-17, -.030], SUBCOSTAL = [1, -.060];
  const POINTS = [[35, .056], [-35, .056], [100, -.135], [-100, -.135], SUBCOSTAL, [0, .153], FRONT];
  function interp(t, a) { for (var i = 1; i < t.length; i++) if (a <= t[i][0]) { var f = (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[i - 1][1] + f * (t[i][1] - t[i - 1][1]); } return t[t.length - 1][1]; }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function $(id) { return document.getElementById(id); }

  // ---------------------------------------------------------------- state
  var pose = { th: 35, v: 0.056, psi: 0 }, quality = 1;
  var st = { rhythm: 'sinus', hand: 0, bronchus: '', ptx: [0, 0], hemo: [0, 0], tension: false, blines: 0, rr: 16, hr: 78, contusion: 0, ards: false, aspiration: 0, edema: 0, still: '' };
  var userRR = 16, userHR = 78;
  let priorRhythm = 'sinus', priorPulse = 78;
  const rhythms = U.RHYTHMS;
  let group;
  for (const [id, cfg] of Object.entries(rhythms)) {
    if (cfg.group) {
      group = document.createElement('optgroup');
      group.label = cfg.group;
      $('rhythm').append(group);
    }
    group.append(new Option(cfg.name, id));
  }
  $('rhythm').value=st.rhythm;
  // Keep the native select as the single source of option names and values.
  const syncRhythmPicker = (() => {
    const select = $('rhythm'), label = select.labels[0];
    const button = document.createElement('button'), list = document.createElement('div');
    const items = [];
    let active = -1, search = '', typedAt = 0;
    button.id = 'rhythmButton';
    button.type = 'button';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'rhythmList');
    button.setAttribute('aria-describedby', 'rhythmNote');
    list.id = 'rhythmList';
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', label.textContent);
    for (const group of select.children) {
      const block = document.createElement('div'), heading = document.createElement('div');
      heading.className = 'rhythmGroupTitle';
      heading.id = 'rhythmGroup' + items.length;
      heading.textContent = group.label;
      block.setAttribute('role', 'group');
      block.setAttribute('aria-labelledby', heading.id);
      block.append(heading);
      const options = [...group.children].sort((a,b) => a.text.localeCompare(b.text, 'en', {sensitivity:'base'}));
      for (const option of options) {
        const item = document.createElement('div');
        item.id = 'rhythmChoice' + items.length;
        item.dataset.value = option.value;
        item.textContent = option.text;
        item.setAttribute('role', 'option');
        items.push(item);
        block.append(item);
      }
      list.append(block);
    }
    if (!items.length) return () => {};
    // Keep the options outside the patient panel so the entire list fits.
    document.body.append(list);
    select.after(button);
    label.htmlFor = button.id;
    select.hidden = true;
    function sync() {
      const next = select.selectedOptions[0]?.text || '';
      if (button.textContent === next) return;
      button.textContent = next;
      button.title = next;
      for (const item of items) item.setAttribute('aria-selected', String(item.dataset.value === select.value));
    }
    function close(commit = false) {
      if (list.hidden) return;
      list.hidden = true;
      search = '';
      button.setAttribute('aria-expanded', 'false');
      button.removeAttribute('aria-activedescendant');
      if (commit && items[active] && select.value !== items[active].dataset.value) {
        select.value = items[active].dataset.value;
        select.dispatchEvent(new Event('change', {bubbles:true}));
      }
    }
    function place() {
      if (list.hidden) return;
      const r = button.getBoundingClientRect(), vv = window.visualViewport;
      const x = vv?.offsetLeft || 0, y = vv?.offsetTop || 0;
      const width = vv?.width || document.documentElement.clientWidth;
      const height = vv?.height || window.innerHeight;
      const w = list.offsetWidth, h = list.offsetHeight;
      const top = r.top - y > h + 12 ? r.top - 5 - h : r.bottom + 5;
      list.style.left = clamp(r.right - w, x + 4, x + width - w - 4) + 'px';
      list.style.top = clamp(top, y + 4, y + height - h - 4) + 'px';
    }
    function highlight(index) {
      items[active]?.classList.remove('isCurrent');
      active = Math.max(0, Math.min(items.length - 1, index));
      const item = items[active];
      item.classList.add('isCurrent');
      button.setAttribute('aria-activedescendant', item.id);
    }
    function open() {
      button.focus({preventScroll:true});
      list.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      place();
      highlight(items.findIndex(i => i.dataset.value === select.value));
    }
    button.onclick = () => list.hidden ? open() : close();
    button.addEventListener('keydown', e => {
      if(list.hidden && /^[1-7+\-=]$/.test(e.key))return;
      e.stopPropagation();
      if (e.key === 'Tab') {close(true); return}
      if (e.key === 'Escape') {close(); return}
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const toggle = e.key === 'Enter' || e.key === ' ';
      const typing = !toggle && e.key.length === 1;
      if (!toggle && !typing && !['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
      e.preventDefault();
      if (toggle) {if (!e.repeat) list.hidden ? open() : close(true); return}
      if (list.hidden) open();
      if (typing) {
        const now = performance.now(), key = e.key.toLowerCase();
        search = now - typedAt < 700 && search !== key ? search + key : key;
        typedAt = now;
        for (let i = 0; i < items.length; i++) {
          const j = (active + i + (search.length === 1 ? 1 : 0)) % items.length;
          if (items[j].textContent.toLowerCase().startsWith(search)) {highlight(j); break}
        }
      } else {
        const target = {ArrowDown:active + 1, ArrowUp:active - 1, Home:0, End:items.length - 1};
        highlight(target[e.key]);
      }
    });
    list.onmousedown = e => {if (e.target.closest('[role=option]')) e.preventDefault()};
    list.onclick = e => {
      const index = items.indexOf(e.target.closest('[role=option]'));
      if (index < 0) return;
      highlight(index);
      close(true);
      button.focus({preventScroll:true});
    };
    function outside(e) {
      if (!list.hidden && e.target !== button && e.target !== label && !list.contains(e.target)) close();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('scroll', e=>{
      if(list.hidden || list.contains(e.target))return;
      const r=button.getBoundingClientRect();
      if(r.bottom<0 || r.top>innerHeight)close();
      else place();
    }, true);
    window.addEventListener('blur', () => close());
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    select.addEventListener('change', sync);
    sync();
    return sync;
  })();

  // Cardiac arrest is a shortcut for standstill. The selector also offers
  // pulseless examples that still have mechanical wall or valve motion.
  function setRhythm(id, pulse = null) {
    const next = rhythms[id], previous = rhythms[st.rhythm];
    if (next.arrest && !previous.arrest) {
      priorRhythm = st.rhythm; priorPulse = userHR || previous.rate;
      savedBreaths = userRR; userRR = 0;
    } else if (!next.arrest && previous.arrest && !userRR) {
      userRR = savedBreaths;
    }
    st.rhythm = id;
    $('rhythm').value = id;
    $('arr').checked = !!next.arrest;
    userHR = next.arrest ? 0 : (pulse ?? next.rate);
    readConds();
  }
  // Align the marker, shortcut and button on both valve planes.
  function viewHeart() { jumpTo(...SUBCOSTAL); }
  $('rhythm').onchange = e => setRhythm(e.target.value);
  $('showHeart').onclick = viewHeart;
  $('showFrontHeart').onclick = () => jumpTo(...FRONT);
  // Depth is measured from the carina in this model, not from the teeth.
  // The diagram retains the distal tip even when the neck slice only
  // intersects the shaft. Its distances come from the patient's tube model.
  function updateTubeBar() {
    $('tubeBar').hidden=!st.tubeOn;
    if(!st.tubeOn){$('tubeOverlay').hidden=true;return}
    const tip=st.tubeTip, side=st.bronchus;
    const label=side? (side==='right'?'Right bronchus':'Left bronchus') : tip===0?'Carina':'Trachea';
    $('tipWhere').textContent=label;
    $('tipDistance').textContent=$('tipO').textContent;
    const split=134, dir=side==='left'?1:-1;
    const x=split+Math.min(0,tip)*1.13+Math.max(0,tip)*1.36;
    const y=34+dir*Math.max(0,tip)*.74;
    $('tubePath').setAttribute('d',tip<=0?'M3 34 H'+x:'M3 34 H130 Q134 34 '+x+' '+y);
    $('tubeEnd').setAttribute('transform','translate('+x+' '+y+') rotate('+(tip>0?dir*28:0)+')');
    $('tubeCuff').setAttribute('cx',split+(tip-U.airway.cuffOffset)*1.13);
  }
  // Trace the actual tube/beam intersection on a separate transparent layer.
  // The grayscale echo, frozen image and M-mode history are never recolored.
  const overlay=$('tubeOverlay'), ink=overlay.getContext('2d');
  function drawTubeGuide(r,g,height) {
    if(!st.tubeOn || !r){overlay.hidden=true;return}
    const section=r.inNeck?r.tubeSection:null;
    const n=r.NL;
    let start=0,end=n-1;
    if(section){
      while(start<n && section[start*4]<0)start++;
      while(end>=start && section[end*4]<0)end--;
    }
    const tubeInSlice=!!section && end-start>=2;
    $('viewTube').hidden=tubeInSlice;
    overlay.hidden=!(tubeInSlice && $('tubeGuide').checked);
    if(overlay.hidden)return;
    ink.clearRect(0,0,SW,SH);
    const project=(l,z)=>{
      const p=(l+.5)/n;
      if(r.probe==='linear')return [g.x0+p*g.w,g.y0+z*g.scale];
      const a=(p-.5)*2*r.half;
      return [g.x0+Math.sin(a)*(r.Rc+z)*g.scale,g.y0+((r.Rc+z)*Math.cos(a)-r.Rc)*g.scale];
    };
    ink.save();ink.beginPath();ink.rect(0,0,SW,height);ink.clip();
    const wall=new Path2D();
    function edge(k) {
      let i=start,j=end;
      while(i<end && section[4*i+k]<0)i++;
      while(j>i && section[4*j+k]<0)j--;
      if(j<=i)return;
      wall.moveTo(...project(i,section[4*i+k]));
      for(let l=i+1;l<=j;l++)wall.lineTo(...project(l,section[4*l+k]));
      if(j===n-1)wall.moveTo(...project(j,section[4*j+k+1]));
      for(let l=j;l>=i;l--)wall.lineTo(...project(l,section[4*l+k+1]));
      if(i!==0)wall.lineTo(...project(i,section[4*i+k]));
    }
    // A filled contour and open ends at the field boundary.
    function band(k) {
      let a=start,b=end;
      while(a<end && section[a*4+k]<0)a++;
      while(b>a && section[b*4+k]<0)b--;
      if(a>=b)return;
      ink.moveTo(...project(a,section[a*4+k]));
      for(let l=a+1;l<=b;l++)ink.lineTo(...project(l,section[l*4+k]));
      for(let l=b;l>=a;l--)ink.lineTo(...project(l,section[l*4+k+1]));
      ink.closePath();
    }
    ink.beginPath();band(0);band(2);
    ink.fillStyle='rgba(34,191,238,.32)';ink.fill('evenodd');
    edge(0);edge(2);
    ink.lineWidth=4;ink.strokeStyle='rgba(2,17,25,.60)';ink.stroke(wall);
    ink.lineWidth=1.9;ink.strokeStyle='#83e6ff';ink.stroke(wall);
    const mid=(start+end)>>1;
    const [x,y]=project(mid,section[4*mid+1]);
    const size=clamp(14*SW/Math.max(250,overlay.clientWidth),16,29);
    const tx=clamp(x+size*1.1,SW*.2,SW*.72),ty=Math.min(height-size*1.4,y+2.4*size);
    ink.beginPath();ink.moveTo(x,y);ink.lineTo(x,ty);ink.lineTo(tx,ty);
    ink.lineWidth=4;ink.strokeStyle='#081821';ink.stroke();
    ink.lineWidth=2;ink.strokeStyle='#8fe7ff';ink.stroke();
    ink.font='550 '+size+'px "Roboto Condensed",sans-serif';ink.textBaseline='middle';
    const w=ink.measureText('Tube guide').width+size;
    ink.fillStyle='#0a202ceb';ink.fillRect(tx,ty-size*.8,w,1.6*size);
    ink.fillStyle='#a0eeff';ink.fillText('Tube guide',tx+size*.5,ty);
    ink.restore();
  }
  $('viewTube').onclick=()=>showNeck(0);
  $('tubeGuide').onchange=()=>{
    // Update only the transparent layer, even when the image is frozen.
    if(lastRenderer){
      const height=mMode?Math.round(SH*.54):SH;
      drawTubeGuide(lastRenderer,lastRenderer.geometry(SW,height),height);
    }
  };

  let tipSide='right';
  function updateTube() {
    const on=st.tubeOn=$('tube').checked;
    const tip=st.tubeTip=+$('tipDepth').value;
    st.bronchus=on && tip>0?tipSide:'';
    st.still=!st.bronchus?'':tipSide==='right'?'left':'right';
    $(tip>0?(tipSide==='right'?'tubeRight':'tubeLeft'):'tubeTrachea').checked=true;
    $('tubeSide').hidden=$('tubeKey').hidden=!on;
    $('tubeKey').textContent='Tube · '+(st.bronchus||'trachea');
    $('tipO').textContent=tip===0?'At carina':(Math.abs(tip)/10).toFixed(1)+' cm '+(tip>0?'past':'above')+' carina';
    updateTubeBar();
    $('tubeNote').textContent=st.bronchus?
      (userRR?'Only the '+tipSide+' lung receives breaths in this example.':'The tube enters the '+tipSide+' main bronchus while breaths are paused.'):
      tip===0?'The tip sits where the trachea divides.':
      (userRR?'The tube ends above the split and both lungs receive breaths.':'The tip sits above the split while breaths are paused.');
  }
  function showNeck(angle=90) {
    if(probePick==='curved') document.querySelector('[data-p=auto]').click();
    jumpTo(...POINTS[5]);
    if(angle!==90)setPsi(angle);
  }
  function openTubeExample(angle=90) {
    $('tube').checked=true;
    $('tipDepth').value=U.airway.defaultTip;
    readConds();
    showNeck(angle);
    document.querySelector('[data-tab=tubePanel]').click();
  }
  $('viewNeck').onclick=()=>showNeck();
  $('tipDepth').oninput=()=>readConds();
  $('pressureHeart').onclick=()=>$('showHeart').click();
  function readConds() {
    var pr = $('ptxR').checked, pl = $('ptxL').checked, hr2 = $('hemR').checked, hl = $('hemL').checked;
    $('tension').hidden = !pr && !pl && !hr2 && !hl;
    if ($('tension').hidden) $('ten').checked = false;
    var ten = $('ten').checked;
    for(const id of ['ptxSR','ptxSL','hemSR','hemSL']){
      const slider=$(id);
      if(ten && !slider.disabled){
        slider.dataset.previous=slider.value;
        slider.value=slider.max;
      } else if(!ten && slider.disabled) {
        slider.value=slider.dataset.previous??slider.defaultValue;
        delete slider.dataset.previous;
      }
      slider.disabled=ten;
    }
    // Preserve slider values while the severe tension example is active.
    st.ptx = [pr ? (ten ? 1 : +$('ptxSR').value / 100) : 0, pl ? (ten ? 1 : +$('ptxSL').value / 100) : 0];
    st.hemo = [hr2 ? (ten ? 1.5 : +$('hemSR').value) : 0, hl ? (ten ? 1.5 : +$('hemSL').value) : 0];
    const loadedRight=pr||hr2, loadedLeft=pl||hl;
    if(ten && !st.tension)st.tensionLevel=instant.matches ? 1 : .015;
    if(!ten)st.tensionLevel=0;
    $('shiftText').hidden=!ten;
    $('shiftText').textContent=loadedRight && loadedLeft?'Both sides compressed':loadedRight?'Heart shifts left':'Heart shifts right';
    st.tension = ten;
    st.ards = $('ards').checked;
    $('airKey').hidden = !pr && !pl;
    $('bloodKey').hidden = !hr2 && !hl;

    st.contusion = $('blast').checked ? +$('blastS').value / 100 : 0;
    st.aspiration = $('asp').checked ? 0.8 : 0;
    st.edema = $('ovl').checked ? +$('ovlS').value : 0;
    updateTube();
    $('mapKey').hidden = !pr && !pl && !hr2 && !hl && !st.tubeOn;
    $('phase').hidden = $('mapKey').hidden;
    var arr = $('arr').checked;
    st.hr = arr ? 0 : userHR; st.rr = userRR;

    syncRhythmPicker();
    const cfg = rhythms[st.rhythm];
    const sinus = ['sinus','brady','tachy'].includes(st.rhythm);
    const average = ['af','afRvr'].includes(st.rhythm);
    $('pulseLabel').textContent = average ? 'Avg pulse' : 'Pulse';
    $('hr').disabled = arr;
    $('hr').min = arr || sinus ? 0 : cfg.min;
    $('hr').max = arr || sinus ? 180 : cfg.max;
    $('hr').value = st.hr;
    $('rhythmNote').hidden = !(arr && cfg.rate);
    $('rhythmNote').textContent = arr && cfg.rate ?
      'Simulated electrical rate of ' + cfg.rate + ' bpm with no detectable pulse.' : '';
    $('rr').value = st.rr;
    $('rrO').textContent = st.rr + ' / min';
    $('hrO').textContent = st.hr + ' bpm';
    const count = document.querySelectorAll('#patient input[type=checkbox]:checked').length + (st.rhythm !== 'sinus' && !arr ? 1 : 0);
    $('count').textContent = count;
    $('count').hidden = count === 0;
    $('ptxOR').textContent = ten ? 'full' : $('ptxSR').value + '%'; $('ptxOL').textContent = ten ? 'full' : $('ptxSL').value + '%';
    if(ten) $('hemOR').textContent=$('hemOL').textContent='Large';
    else { $('hemOR').textContent = (+$('hemSR').value).toFixed(1) + ' L'; $('hemOL').textContent = (+$('hemSL').value).toFixed(1) + ' L'; }
    $('blastO').textContent = $('blastS').value + '%'; $('ovlO').textContent = (+$('ovlS').value).toFixed(1) + ' L';
    $('ptxRowR').classList.toggle('off', !pr); $('ptxRowL').classList.toggle('off', !pl); $('hemRowR').classList.toggle('off', !hr2); $('hemRowL').classList.toggle('off', !hl);

    mstrip = null;
    for (const r of Object.values(rend)) r.prev = null;
    $('blastRow').classList.toggle('off', !$('blast').checked); $('ovlRow').classList.toggle('off', !$('ovl').checked);
    changed();
  }
  var rend = {};
  var probePick = 'auto';
  let scanning = false, field = null;
  function targetField() {
    const p = U.costalProfile(pose.th, pose.v);
    if (probePick === 'linear') return {fan:0,cardiac:0,front:0};
    if (probePick === 'curved') p.fan = 1;
    return p;
  }
  function activeKind() { return targetField().fan >= .5 ? 'curved' : 'linear'; }
  function footprint() { return 38.4 + 23.6 * targetField().fan; }
  function getRend(dt) {
    const neck = U.neckWindow(pose.th,pose.v), target = targetField();
    // On fast drags, spread a large change in zoom or beam tilt across
    // successive acquisitions. Precise drags follow the contact point exactly.
    if (!field || !scanning || instant.matches || neck || lastRenderer?.inNeck) field = target;
    else {
      const step = Math.min(.22, dt / .27);
      for (const axis of ['fan','cardiac','front']) {
        const delta = target[axis] - field[axis];
        field[axis] = Math.abs(delta) <= step ? target[axis] : field[axis] + Math.sign(delta) * step;
      }
    }
    scanning = field.fan !== target.fan || field.cardiac !== target.cardiac || field.front !== target.front;
    const kind = field.fan ? 'curved' : 'linear';
    const key = (neck ? 'neck'+kind : 'trunk') + quality;
    const r = rend[key] ||= new U({probe:kind, depth:neck && kind==='linear'?56:undefined,
      lines:quality?192:128, samples:quality?448:320});
    if (!neck) {
      if (Math.abs(r.curvature - field.fan) > .25) r.prev = null;
      r.setAperture(field.fan);
      r.pose.cardiacTilt = field.cardiac;
      r.pose.frontTilt = field.front;
    }
    return r;
  }

  // ---------------------------------------------------------------- rib map
  var map = $('map'), mc = map.getContext('2d'), MW = map.width, MH = map.height;
  var THMAX = 105, VTOP = 168, VBOT = -200;
  // front view of the trunk, built from a scanned adult skeleton (BodyParts3D, (c) DBCLS, CC BY-SA 2.1 JP).
  // A point at angle th round the trunk axis and r mm from it draws at x = r sin(th KW), gently wrapped so the
  // flanks (to 105 degrees) stay in sight; vertical is true scale. cage.png is that skeleton rendered this way.
  // RE = how far the outside of the cage is from the trunk axis (mm): rows every 5 mm under the notch, columns every 3 deg.
  var KW = 90 / 114, msY = MH / (VTOP - VBOT), KX = msY, RAD = Math.PI / 180;
  var RE_D0 = -60, RE_DS = 5, RE_TS = 3, RE = [[41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41,41],[42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,42,43,43,43,43,43,43,43,42,42],[43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,43,44,44,45,46,47,47,47,47,47,46,46,45],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,46,46,47,48,49,50,51,52,53,53,54,53,53,52,51],[49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,50,51,52,54,55,57,58,59,60,61,62,62,61,60,60],[52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,52,53,54,56,58,59,61,63,64,66,67,69,69,70,70,69,68,68],[55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,55,56,57,58,60,62,64,67,68,70,72,74,75,76,77,77,76,75,74,74],[57,57,57,57,57,57,57,57,57,57,57,57,57,57,57,57,57,57,58,58,60,61,63,66,69,71,74,76,78,80,81,82,82,82,81,80,79,78,77],[59,59,59,59,59,59,59,59,59,59,59,59,59,59,59,59,60,60,61,62,64,66,69,72,75,78,81,83,85,86,87,87,86,86,84,83,82,81,81],[63,63,63,63,63,63,62,62,62,62,61,61,61,62,62,63,63,64,66,67,70,72,75,78,81,85,88,90,91,92,92,91,90,89,88,87,86,86,85],[68,68,68,68,68,67,67,66,65,65,65,65,65,66,66,67,68,70,71,73,75,78,81,84,88,91,93,95,95,95,95,94,94,93,92,91,91,90,90],[75,75,75,74,73,72,71,70,69,68,68,68,69,70,71,72,73,75,77,78,81,83,86,89,93,95,97,97,98,98,98,97,97,96,96,96,95,95,94],[80,80,80,79,78,76,75,73,72,71,71,72,73,74,75,76,78,80,82,84,86,88,91,93,96,97,98,99,100,100,100,100,100,100,100,99,99,98,98],[84,84,84,83,82,80,78,76,75,74,74,75,76,78,79,81,83,85,86,88,90,92,94,96,97,99,100,101,102,103,103,103,103,103,102,102,101,100,100],[88,88,87,86,85,83,81,80,78,78,78,79,80,82,84,85,87,89,90,92,93,95,96,98,100,101,103,104,105,105,105,105,105,105,104,103,102,102,101],[91,91,91,90,89,87,85,84,82,82,83,84,85,87,88,90,91,92,93,94,95,97,99,101,103,105,106,107,107,107,107,107,107,106,105,104,104,103,103],[96,95,95,94,93,91,90,88,87,88,88,90,91,91,92,93,94,94,95,97,98,100,102,105,106,108,108,109,109,109,109,108,108,107,106,105,105,104,104],[99,99,98,98,97,96,94,93,92,93,93,94,94,95,95,95,96,97,98,100,101,104,106,108,109,110,110,110,110,110,109,109,108,108,107,107,106,106,106],[101,101,101,100,100,99,97,97,96,97,97,97,97,97,97,98,99,100,101,103,105,107,108,110,110,111,111,111,111,111,110,110,110,109,109,109,108,108,107],[102,102,102,102,102,101,100,99,99,99,99,100,100,100,100,101,102,104,105,106,107,109,110,111,111,111,112,112,112,112,112,112,111,111,111,110,110,109,109],[104,104,104,104,103,102,101,101,101,101,102,102,103,103,104,105,106,107,108,108,109,110,111,112,112,112,113,113,114,114,114,113,113,113,112,112,111,110,110],[107,107,107,107,106,105,104,103,104,104,105,106,106,107,108,108,109,109,109,110,111,112,112,113,114,114,115,115,115,115,115,115,115,114,114,113,112,112,111],[110,110,110,109,108,107,106,106,107,107,108,109,109,110,110,110,110,110,111,112,113,114,115,115,116,117,117,117,117,117,117,116,116,115,115,114,114,114,114],[112,112,112,112,111,110,109,109,109,110,110,111,111,111,111,112,112,112,113,114,115,116,117,118,118,119,119,119,119,118,118,118,117,117,116,116,116,116,116],[113,113,113,113,112,112,111,111,111,111,112,112,112,112,113,113,114,115,116,117,118,119,120,120,120,120,120,120,120,120,119,119,119,119,118,118,118,118,118],[115,115,115,114,114,113,113,113,113,113,113,113,114,114,115,116,117,118,118,119,120,121,121,121,121,121,121,121,121,121,121,121,121,120,120,120,119,119,119],[116,116,116,116,115,115,115,115,115,115,115,116,116,117,118,119,120,120,121,121,121,122,122,122,122,122,122,123,123,123,123,123,122,122,121,121,120,120,119],[118,118,118,118,118,117,117,118,118,118,119,119,120,120,121,122,122,122,122,122,122,122,123,123,123,124,124,124,124,125,124,124,124,123,122,121,120,120,119],[119,119,120,120,120,120,120,121,121,122,122,123,123,123,123,124,123,123,123,123,123,124,124,124,125,126,126,126,126,126,126,125,125,124,123,122,121,120,120],[121,121,121,121,122,122,123,123,124,124,125,125,125,125,125,125,125,125,125,125,125,126,126,127,127,128,128,128,128,127,127,126,125,124,123,122,121,121,121],[123,123,123,123,124,124,125,125,125,126,126,126,126,126,126,126,126,126,126,127,127,128,129,129,129,129,129,129,129,128,128,127,126,125,124,123,123,122,122],[125,125,125,125,125,126,126,127,127,127,127,127,127,127,127,127,128,128,129,129,130,130,131,131,131,131,131,130,130,129,128,127,127,126,125,125,124,124,124],[127,127,127,127,127,127,127,128,128,128,128,128,128,129,129,129,130,131,131,132,132,133,133,133,133,132,132,131,130,129,129,128,128,127,127,127,126,126,125],[129,129,129,129,129,129,129,129,129,130,130,130,131,131,131,132,132,133,133,134,134,134,134,134,133,133,132,131,130,130,130,129,129,129,129,128,127,126,126],[131,131,131,131,131,131,131,131,131,132,132,133,133,134,134,134,135,135,135,135,135,135,135,134,134,133,133,132,131,131,131,131,130,130,130,129,128,127,127],[132,132,132,132,133,133,133,134,134,134,135,135,136,136,136,136,137,137,136,136,136,135,135,135,134,134,133,133,132,132,132,132,131,131,130,129,128,127,127],[133,133,134,134,134,135,136,136,137,137,138,138,138,138,138,138,138,138,137,137,136,136,135,135,135,134,134,134,134,134,133,133,132,131,130,129,128,127,127],[134,134,134,135,136,137,138,139,139,140,140,140,140,140,140,140,139,139,138,137,137,136,136,136,136,135,135,135,135,135,134,134,133,132,131,129,128,127,127],[134,134,135,135,136,138,139,140,141,141,142,142,142,142,141,141,140,139,139,138,137,137,137,137,137,137,137,136,136,136,135,134,133,132,131,129,128,127,127],[134,134,135,136,137,138,140,141,142,142,142,142,142,142,142,142,141,140,139,138,138,138,138,138,138,138,137,137,137,136,135,134,133,132,131,129,128,128,127],[134,134,135,136,138,139,140,141,142,142,143,143,143,143,142,142,141,140,139,139,139,139,139,139,138,138,138,138,137,136,135,134,133,132,131,129,128,128,127],[134,135,135,137,138,140,141,142,142,143,143,143,143,143,143,142,142,141,140,140,140,140,139,139,139,139,138,138,137,136,135,134,133,132,131,130,128,128,127],[134,135,136,137,139,141,142,142,143,143,143,143,144,144,144,143,143,142,142,141,141,141,140,140,140,139,139,138,137,137,136,134,133,132,131,130,128,128,127],[135,135,136,138,139,141,143,143,144,144,144,144,144,144,144,144,144,144,143,143,142,141,141,141,140,140,139,139,138,137,136,135,133,132,131,129,128,127,127],[135,135,136,138,140,142,143,144,145,145,145,145,145,145,145,145,145,145,144,144,143,142,142,141,141,140,140,139,139,138,137,135,133,132,130,129,127,126,126],[135,136,137,138,140,142,143,144,145,145,146,146,146,146,146,146,146,145,145,144,143,143,142,141,141,141,141,140,140,138,137,135,133,131,130,128,126,125,124],[136,136,137,138,140,142,143,144,145,146,146,146,146,146,146,146,146,146,145,144,144,143,142,142,142,141,141,141,140,139,137,135,133,131,129,127,125,123,122],[136,136,137,138,140,142,143,144,145,146,146,146,146,146,146,146,146,146,145,145,144,144,143,143,142,142,142,141,140,139,137,135,132,130,127,125,123,122,121],[136,137,137,138,140,142,143,144,145,146,146,146,146,146,147,147,147,146,146,146,145,145,144,143,143,143,142,141,140,139,137,134,131,129,126,124,122,121,120],[137,137,138,139,140,141,143,144,145,146,146,146,147,147,147,147,147,147,147,147,147,146,145,144,143,143,142,141,140,138,136,133,130,128,125,123,122,121,120],[138,138,138,139,140,141,143,144,145,145,146,146,147,147,147,148,148,148,148,148,147,146,145,144,144,143,142,141,140,138,135,132,129,127,125,123,122,120,120],[138,138,139,139,140,141,142,143,144,145,146,147,147,147,148,148,148,148,148,148,148,147,146,144,144,143,142,141,139,137,134,131,129,126,125,123,121,120,120],[139,139,139,140,140,141,142,143,144,145,146,147,147,148,148,148,148,148,148,148,148,147,146,144,143,142,141,140,138,136,134,131,129,126,124,123,121,120,120],[140,140,140,140,141,141,142,143,144,145,146,147,147,148,148,148,148,148,148,148,148,147,145,144,143,142,140,139,137,135,133,131,129,126,124,122,121,120,120],[141,141,141,141,142,142,143,143,144,145,146,147,147,148,148,148,148,148,148,148,147,146,145,144,143,141,140,138,137,135,133,131,129,126,124,122,121,120,120],[142,142,142,142,142,142,143,144,144,145,146,147,147,148,148,148,148,148,148,148,147,146,145,144,143,141,140,138,136,135,133,131,128,126,124,122,121,120,120],[143,143,143,143,143,143,143,144,144,145,146,147,147,147,148,148,148,148,147,147,146,145,145,144,143,141,140,138,136,135,133,131,128,126,124,123,121,120,120],[144,144,144,144,144,144,144,144,144,145,146,146,147,147,147,147,147,147,146,146,145,145,144,144,143,142,140,138,136,134,132,130,128,126,124,123,121,120,119],[144,144,144,144,144,144,144,144,144,145,145,146,146,146,146,146,146,146,145,145,145,145,144,144,143,141,140,138,136,134,131,129,127,126,124,123,121,120,119],[144,144,144,144,144,144,144,144,144,144,144,145,145,145,145,145,145,145,145,145,145,144,144,144,143,141,139,137,135,133,131,129,127,126,124,122,121,119,118],[144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,145,144,144,144,143,142,140,138,136,134,132,130,128,127,126,124,122,120,118,117],[144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,144,143,141,139,136,134,133,131,130,128,127,126,124,122,119,117,116],[143,143,143,143,143,143,143,143,143,143,143,143,143,143,143,143,143,143,143,144,144,143,143,141,139,137,135,134,132,131,130,128,127,125,123,121,118,116,115],[141,141,141,141,141,141,141,141,141,141,141,141,141,141,141,141,141,141,142,142,142,141,141,139,138,136,134,133,132,131,129,128,126,124,122,120,118,116,115],[139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,139,138,137,136,135,134,133,132,130,129,127,125,123,121,120,118,116,115],[136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,136,135,134,133,132,131,130,128,126,124,122,121,119,117,115,114],[135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,135,134,134,133,132,130,128,127,125,123,122,121,119,117,114,113],[134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,134,133,132,131,129,127,125,124,123,122,120,118,115,112,110],[132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,132,131,129,128,126,125,123,122,121,119,116,112,109,107],[130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,130,131,130,130,129,128,127,126,124,123,121,120,117,113,109,106,104],[128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,128,129,129,129,129,129,128,128,127,126,125,123,122,120,117,113,110,106,104,102],[127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,127,126,124,122,120,117,114,111,108,105,103,102],[126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,126,124,122,120,117,114,111,109,107,105,104,104],[124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,124,123,122,120,117,114,112,110,108,108,107,106,106],[120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,120,119,118,117,115,113,111,109,108,108,108,108,108],[115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,115,114,113,111,110,109,109,108,108,108,108],[113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,113,112,111,110,109,109,108,108,108,108]];
  function reAt(dmm, a) {
    var fi = clamp((dmm - RE_D0) / RE_DS, 0, RE.length - 1.001), fj = clamp(a / RE_TS, 0, RE[0].length - 1.001), i = Math.floor(fi), j = Math.floor(fj), u = fi - i, w = fj - j;
    return (RE[i][j] * (1 - w) + RE[i][j + 1] * w) * (1 - u) + (RE[i + 1][j] * (1 - w) + RE[i + 1][j + 1] * w) * u;
  }
  function halfX(a, d) {
    a=Math.min(114,Math.abs(a));
    const k=clamp(-d/1.8,0,1), r=reAt(d*10,a);
    return KX*(r+(42-r)*k)*Math.sin(a*KW*RAD);
  }
  function X(th, d) { if (d == null) d = 10; return MW / 2 - (th < 0 ? -1 : 1) * halfX(th, d); }   // casualty's right on the left
  function Y(vmm) { return (VTOP - vmm) * msY; }
  function dY(dcm) { return Y(110 - dcm * 10); }
  function thOfX(mx, d) {
    var t = MW / 2 - mx, s = t < 0 ? -1 : 1, lo = 0, hi = 114; t = Math.abs(t);
    if (t >= halfX(114, d)) return s * 114;
    for (var k = 0; k < 24; k++) { var m = (lo + hi) / 2; if (halfX(m, d) < t) lo = m; else hi = m; }
    return s * (lo + hi) / 2;
  }
  var cage = new Image();
  cage.onload = drawMap;
  cage.onerror = function () {
    document.querySelector('.hint').textContent = 'Reload the page to restore the rib map.';
  };
  cage.src = 'cage.png';
  // Anterior projection of the central airway. Coordinates are in the 640 x 600
  // rib map. The carina lies near the sternal angle, the patient's right is
  // screen left, and the right main bronchus is shorter and more vertical.
  const trachea = 'M319 11 C319 66 315 119 316 156';
  const bronchi = {
    right:'M316 152 Q301 174 296 190',
    left:'M316 152 C332 169 353 185 374 205'
  };
  const branches = [
    ['M296 190 Q285 182 267 179',12], ['M296 190 Q290 212 276 233',16],
    ['M285 216 L259 222',9], ['M279 229 L277 247',9],
    ['M374 205 Q379 191 388 188',11], ['M374 205 Q376 223 388 239',14],
    ['M379 222 L400 227',9], ['M384 234 L383 249',9]
  ];
  function drawAirway() {
    mc.save();
    mc.globalAlpha = st.tubeOn ? .96 : .70;
    mc.lineCap = 'round';
    const stroke = (path, width, color) => {
      mc.strokeStyle = color; mc.lineWidth = width; mc.stroke(new Path2D(path));
    };
    const paths = [...branches, [bronchi.right,23], [bronchi.left,19], [trachea,30]];
    for (const [path, width] of paths) stroke(path, width + 3, '#253a49');
    for (const [path, width] of paths) stroke(path, width, '#94acb9');
    for (const [path, width] of paths) stroke(path, width * .67, '#496374');
    // Cartilage rings follow the trachea, fading at the carina.
    mc.lineCap = 'butt';
    for (let i = 0; i < 16; i++) {
      const x = 319 - Math.min(3, i * .24), y = 12 + i * 8.6;
      stroke('M'+(x-12)+' '+y+' q12 5 24 0',3.3,'rgba(201,223,231,.63)');
    }
    if(st.tubeOn) {
      // Draw the actual model distances on the same projection used by the probe.
      const tip=st.tubeTip, right=st.bronchus==='right';
      const t=Math.max(tip,0)*msY;
      const sx=right?-.48:.74, sy=right?.875:.67;
      const tipX=316+sx*t, tipY=152+(tip>0?sy*t:tip*msY);
      const front=152+(tip-U.airway.cuffOffset)*msY;
      const cx=319-3*clamp(front/152,0,1);
      const path='M319 0 L'+(tip>0?'316 152 L'+tipX+' '+tipY:(319-3*tipY/152)+' '+tipY);
      mc.lineCap='butt';
      mc.lineJoin='round';
      stroke(path,15,'#0a2636');
      stroke(path,10,'#53d8ff');
      stroke(path,3,'#ddf7ff');
      mc.beginPath();
      mc.ellipse(cx,front,14,U.airway.cuffHalf*msY,.022,0,2*Math.PI);
      mc.fillStyle='#cee4ed55';mc.fill();
      mc.strokeStyle='#e2f8ff';mc.lineWidth=2;mc.stroke();
      const endX=tip>0?tipX:319-3*tipY/152;
      mc.save();mc.translate(endX,tipY);
      if(tip>0)mc.rotate(-Math.atan2(sx,sy));
      mc.fillStyle='#0a2636';mc.fillRect(-10,-4,20,8);
      mc.fillStyle='#a5efff';mc.fillRect(-8,-2.5,16,5);
      mc.restore();
      // Small landmarks belong to the anatomy diagram, never the scan.
      const scale=clamp(Math.max(MW/map.clientWidth,MH/map.clientHeight),1.3,3.4);
      function pointLabel(label,x,y,rightSide,baseline) {
        const sign=rightSide?1:-1, tx=320+sign*156;
        const px=12.5*scale;
        mc.font='500 '+px+'px "Roboto Condensed", sans-serif';
        mc.textBaseline='middle'; mc.textAlign='center';
        const width=mc.measureText(label).width+8*scale;
        const connector='M'+x+' '+y+' L'+(x+sign*42)+' '+baseline+' H'+tx;
        stroke(connector,3*scale,'#09141ace');
        stroke(connector,scale,'#83e3ff');
        mc.fillStyle='#0b1923f2';mc.fillRect(tx-width/2,baseline-.73*px,width,1.46*px);
        mc.fillStyle='#a6ebff';mc.fillText(label,tx,baseline);
      }
      pointLabel('Tip',endX,tipY,!right && tip>0,clamp(tipY-29,71,126));
      if(front>2)pointLabel('Cuff',cx,front,right||tip<=0,clamp(front+12,44,92));
    }
    mc.restore();
  }
  // Project the same heart displacement and reduced lung excursion as
  // the acoustic model. The skeletal landmarks and probe never move.
  let mapSqueeze=0;
  function drawChestShift(p) {
    if(!p)return;
    const dx=-p.shift*msY;
    mc.save();
    mc.globalAlpha=Math.min(1,st.tensionLevel*3);
    for(const side of [-1,1]){
      const right=side<0, force=right?p.right:p.left;
      const motion=st.still===(right?'right':'left')?0:mapInspiration*(right?p.rExcursion:p.lExcursion);
      const air=U.ptxOf(st,right)>0;
      const blood=U.fluidOf(st,right)>.02;
      const collapsed=force*(air ? .64 : .55);
      mc.save();
      // Trace the thorax first and leave the fluid or air outside the lung.
      mc.translate(320,110);mc.scale(side,1);
      const field=new Path2D('M44 -32 C99 -95 209 16 212 148 Q214 247 201 339 Q117 286 28 248 L21 107 Q12 11 44 -32Z');
      if(blood) {
        mc.fillStyle='rgba(172,54,55,.42)';
        if(air) {
          mc.save();mc.clip(field);mc.fillRect(0,170,230,190);mc.restore();
        } else mc.fill(field);
      }
      mc.translate(dx*side+24+force*17,100+force*18);
      mc.scale(1-collapsed-(1-force)*p.load*.24,1-collapsed*.88+motion*.065);
      mc.translate(-24,-100);
      mc.fillStyle=force?'rgba(113,141,155,.81)':'rgba(57,114,143,.40)';
      mc.strokeStyle=force?'#e0e7eb':'#94cce3';mc.lineWidth=3.5;
      mc.fill(field);mc.stroke(field);
      mc.restore();
    }
    // An oblique anterior outline with the apex toward the patient's left.
    mc.translate(341+dx,275+6*p.load);
    mc.scale(1-.17*p.load-.058*mapSqueeze,1-.055*p.load-.045*mapSqueeze);
    const sac=new Path2D('M-61 -48 Q-21 -84 23 -44 C68 -28 88 33 77 63 Q68 84 14 61 C-45 47 -101 6 -61 -48Z');
    mc.fillStyle='rgba(135,58,65,.92)';mc.fill(sac);
    mc.lineWidth=3.6;mc.strokeStyle='#f1b0ad';mc.stroke(sac);
    mc.beginPath();mc.moveTo(-34,-58);mc.bezierCurveTo(-34,-7,9,10,60,61);
    mc.strokeStyle='#d68c8f';mc.stroke();
    mc.restore();
  }

  let mapInspiration = 0;
  let onHandle;
  function drawMap() {
    mc.clearRect(0, 0, MW, MH);
    if (cage.complete && cage.naturalWidth) mc.drawImage(cage, 0, 0, MW, MH);
    function curve(fn, style, dash, w) {
      mc.beginPath();
      for (var t = -THMAX; t <= THMAX; t += 2) { var px = X(t, fn(Math.abs(t))), py = dY(fn(Math.abs(t))); if (t === -THMAX) mc.moveTo(px, py); else mc.lineTo(px, py); }
      mc.setLineDash(dash); mc.strokeStyle = style; mc.lineWidth = w; mc.stroke(); mc.setLineDash([]);
    }
    curve(function (a) { return interp(LUNG_EDGE, a); }, '#5f8fb0', [7, 6], 2);
    [1, -1].forEach(function (s1) {
      var pf = U.ptxOf(st, s1 > 0), fl = U.fluidOf(st, s1 > 0);
      if (pf > 0) {
        // Intersect the air pocket with the lower lung border, then trace
        // its lateral edge back up the chest at the current breath phase.
        const phase = !st.rr || st.still === (s1 > 0 ? 'right' : 'left') ? 0 : mapInspiration;
        const limitAt = d => Math.min(THMAX, U.airLimit(pf, d, phase, st.tension));
        let lower = interp(LUNG_EDGE, limitAt(16));
        for (let i = 0; i < 5; i++) lower = interp(LUNG_EDGE, limitAt(lower));
        mc.fillStyle = 'rgba(226,162,58,0.21)';
        mc.beginPath();
        for (let t = 6; t <= limitAt(lower); t += 2) {
          const d = interp(LUNG_EDGE, t);
          mc.lineTo(X(s1 * t, d), dY(d));
        }
        for (let i = 0; i <= 48; i++) {
          const d = lower + (1 - lower) * i / 48;
          mc.lineTo(X(s1 * limitAt(d), d), dY(d));
        }
        for (let d = 1; d < interp(LUNG_EDGE, 6); d += 0.5) mc.lineTo(X(s1 * 6, d), dY(d));
        mc.closePath(); mc.fill();
        if (pf < 1 && !st.tension) {
          mc.beginPath();
          for (let i = 0; i <= 48; i++) {
            const d = lower + (1 - lower) * i / 48;
            mc.lineTo(X(s1 * limitAt(d), d), dY(d));
          }
          mc.strokeStyle = 'rgba(255,181,71,.92)'; mc.lineWidth = 2.6; mc.stroke();
        }
      }
      if (fl > 0) {
        var a0 = 75 - 35 * Math.min(1, fl / 1.5), up = 1 + 6 * Math.min(1, fl / 1.5);
        mc.fillStyle = 'rgba(176,58,46,0.32)'; mc.beginPath();
        for (var t3 = a0; t3 <= THMAX; t3 += 3) mc.lineTo(X(s1 * t3, interp(LUNG_EDGE, t3)), dY(interp(LUNG_EDGE, t3) - up * (t3 - a0) / (THMAX - a0)));
        for (var t4 = THMAX; t4 >= a0; t4 -= 3) mc.lineTo(X(s1 * t4, interp(LUNG_EDGE, t4)), dY(interp(LUNG_EDGE, t4)));
        mc.closePath(); mc.fill();
      }
    });
    const pressure=U.pressureState(st);
    drawChestShift(pressure);
    mc.save();
    if(pressure)mc.transform(1,0,-pressure.shift*msY/232,1,0,0);
    drawAirway();mc.restore();
    // Maintain a legible footprint and touch targets even on the curved flanks.
    const displayScale = Math.min(map.clientWidth / MW, map.clientHeight / MH) || .55;
    const unit = clamp(1 / displayScale, 1.3, 2.9);
    const target=targetField();
    onHandle=window.drawProbe(mc,{
      ...mapPoint(),theta:pose.th,rotation:pose.psi,unit,length:footprint()*msY,
      aperture:target.fan,tilt:target.cardiac,front:target.front
    });
    // Keep every scan point reachable, including those under the cable.
    mc.save();
    mc.scale(unit, unit);
    POINTS.forEach(function ([th, v]) {
      if (Math.abs(th - pose.th) < 2 && Math.abs(v - pose.v) < .005) return;
      const x = X(th, (0.11 - v) * 100) / unit, y = Y(v * 1000) / unit;
      mc.beginPath();
      mc.rect(x - 6, y - 6, 12, 12);
      mc.fillStyle = 'rgba(16,23,30,.80)';
      mc.fill();
      mc.lineWidth = 1.8;
      mc.strokeStyle = '#f1f5fc';
      mc.stroke();
      mc.beginPath();
      mc.rect(x - 2, y - 2, 4, 4);
      mc.fillStyle = '#f1f5fc';
      mc.fill();
    });
    mc.restore();
  }
  // All pointer motion is measured in the displayed map plane. Keeping
  // the original grab offset avoids a snap when grabbing a corner.
  let drag = null, destination = null;
  const instant = matchMedia('(prefers-reduced-motion: reduce)');
  function mapPoint() {
    return {x:X(pose.th, (0.11-pose.v)*100), y:Y(pose.v*1000)};
  }
  function constrainPose() {
    const theta=pose.psi*RAD;
    const scale=Math.min(map.clientWidth/MW,map.clientHeight/MH)||.5;
    const unit=clamp(1/scale,1.3,2.9);
    const half=footprint()*.5*msY, w=Math.max(6*unit,6.6*msY);
    const margin=Math.abs(Math.cos(theta))*half + Math.abs(Math.sin(theta))*w + 1.5*unit;
    // Allow for the bevel of the housing as the grip tilts down the map.
    const v=clamp(pose.v,Math.max(-.19,(VBOT+(margin+10)/msY)/1000),(VTOP-(margin+2)/msY)/1000);
    if(v!==pose.v)pose.v=v;
  }
  function positionAt(x,y) {
    pose.v = clamp((VTOP-y/msY)/1000,-.19,.163);
    pose.th = clamp(thOfX(x,(.11-pose.v)*100),-THMAX,THMAX);
    constrainPose();
    changed(true);
  }
  function followProbe(now) {
    if(!destination) return;
    const t=destination;
    const dt=clamp(now-t.last,1,90);
    t.last=now;
    const gain=instant.matches?1:1-Math.exp(-dt/43);
    t.x+=(t.toX-t.x)*gain; t.y+=(t.toY-t.y)*gain;
    if(Math.hypot(t.toX-t.x,t.toY-t.y)<.24) {
      destination=null; t.x=t.toX; t.y=t.toY;
    }
    positionAt(t.x,t.y);
  }
  function stopFollowing() { destination=null; }
  map.addEventListener('pointerdown', e => {
    if (drag || e.button!==0 || !e.isPrimary) return;
    stopFollowing();
    const box=map.getBoundingClientRect(), scale=Math.min(box.width/MW,box.height/MH);
    const mx=(e.clientX-box.left-box.width/2)/scale+MW/2, my=(e.clientY-box.top-box.height/2)/scale+MH/2;
    const pos=mapPoint(), dx=mx-pos.x, dy=my-pos.y, a=pose.psi*RAD;
    const half=footprint()*.5*msY;
    const held=Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=Math.max(6.6*msY,8/scale)
      && Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=half+2/scale;
    if(!held) {
      const nearest=POINTS.map(([th,v])=>({th,v,d:Math.hypot(mx-X(th,(.11-v)*100),my-Y(v*1000))*scale})).sort((a,b)=>a.d-b.d)[0];
      if(nearest.d<16)jumpTo(nearest.th,nearest.v);
      else if(!onHandle?.(mx,my))positionAt(mx,my);
    }
    drag={id:e.pointerId,scale,origin:mapPoint(),x:e.clientX,y:e.clientY,dx:e.clientX,dy:e.clientY,time:e.timeStamp,fine:e.shiftKey};
    map.classList.add('drag');
    map.setPointerCapture(e.pointerId);
  });
  function moveProbe(e) {
    if(!drag || drag.id!==e.pointerId || (e.clientX===drag.dx && e.clientY===drag.dy))return;
    const g=drag;
    // The first few pixels of a gesture give sub-pixel placement. A long
    // sweep catches up to the pointer. Pause, or hold Shift, for fine edits.
    if(e.timeStamp-g.time>160 || g.fine!==e.shiftKey) {
      g.origin=destination?{x:destination.toX,y:destination.toY}:mapPoint();
      g.x=g.dx; g.y=g.dy; g.fine=e.shiftKey;
    }
    g.dx=e.clientX; g.dy=e.clientY; g.time=e.timeStamp;
    const dx=g.dx-g.x,dy=g.dy-g.y;
    const gain=(g.fine ? .2 : 1-.67*Math.exp(-(dx*dx+dy*dy)/252))/g.scale;
    const toX=g.origin.x+dx*gain,toY=g.origin.y+dy*gain;
    const v=clamp((VTOP-toY/msY)/1000,-.19,.163);
    const reach=halfX(THMAX,(.11-v)*100);
    if(!destination)destination={...mapPoint(),last:performance.now()};
    destination.toX=clamp(toX,MW/2-reach,MW/2+reach);
    destination.toY=Y(v*1000);
    if(frozen)setFrozen(false);
    if(instant.matches)followProbe(performance.now());
  }
  map.addEventListener('pointermove',moveProbe);
  function endDrag(e) {
    if (!drag || (e.pointerId!=null && e.pointerId!==drag.id)) return;
    if(e.type==='pointerup')moveProbe(e);
    else stopFollowing();
    drag=null;
    map.classList.remove('drag');
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(type,endDrag);
  window.addEventListener('blur',endDrag);
  // Pointer capture keeps drag events on the canvas, but wheel events can
  // still go to the element under the cursor. Handle both cases only once.
  window.addEventListener('wheel', e => {
    if ((!drag && e.target !== map) || !e.deltaY || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    setPsi(pose.psi + Math.sign(e.deltaY) * 15);
  }, {capture: true, passive: false});
  map.addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [3, 0], ArrowRight: [-3, 0], ArrowUp: [0, 0.005], ArrowDown: [0, -0.005] }[e.key]; if (!d) return;
    e.preventDefault(); stopFollowing();
    const stride=e.shiftKey ? .2 : 1;
    pose.th=clamp(pose.th+d[0]*stride,-THMAX,THMAX);
    pose.v+=d[1]*stride;
    constrainPose(); changed(true);
  });
  function jumpTo(th,v) {
    stopFollowing();
    pose.th = th; pose.v = v;
    mstrip = null;
    // Cardiac shortcuts request a deep transverse scan. Free movement
    // still respects an explicitly selected linear probe.
    const heart = [FRONT,SUBCOSTAL].some(([x,y])=>th===x && v===y);
    if (heart && probePick==='linear') document.querySelector('[data-p=auto]').click();
    setPsi(v > .11 || heart ? 90 : 0);
  }
  function setPsi(p) { pose.psi = ((p % 180) + 180) % 180; $('psi').value = pose.psi; $('psiO').textContent = pose.psi + '\u00b0'; changed(); }
  $('psi').addEventListener('input', function () { setPsi(+this.value); });
  $('less').onclick = () => setPsi(pose.psi - 15);
  $('more').onclick = () => setPsi(pose.psi + 15);
  document.querySelectorAll('#patient input[type=checkbox], #tubeSide input').forEach(input => {
    input.addEventListener('change', () => {
      if (input.name==='bronchus') {
        if(input.id==='tubeTrachea') $('tipDepth').value=U.airway.defaultTip;
        else {
          tipSide=input.value;
          if(+$('tipDepth').value<=0)$('tipDepth').value=18;
        }
      }
      if (input.id === 'arr') {
        if (input.checked) setRhythm('asystole');
        else setRhythm(priorRhythm, priorPulse);
        return;
      }
      readConds();
      if(input.id==='tube' && input.checked) {
        showNeck(0);
      }
    });
  });
  ['ptxSR', 'ptxSL', 'hemSR', 'hemSL', 'blastS', 'ovlS'].forEach(function (id) { $(id).addEventListener('input', readConds); });
  Array.prototype.forEach.call(document.querySelectorAll('.mseg button'), function (b) {
    b.addEventListener('click', function () {
      mMode = b.getAttribute('data-m') === 'm'; mstrip = null; changed();
      Array.prototype.forEach.call(document.querySelectorAll('.mseg button'), function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.pseg button'), function (b) {
    b.addEventListener('click', function () {
      probePick = b.getAttribute('data-p'); mstrip = null;
      Array.prototype.forEach.call(document.querySelectorAll('.pseg button'), function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      changed();
    });
  });
  $('rr').addEventListener('input', function () { userRR = +this.value; readConds(); });
  $('hr').addEventListener('input', function () {
    const bpm = this.valueAsNumber;
    if (['sinus','brady','tachy'].includes(st.rhythm)) {
      if (!bpm) setRhythm('asystole');
      else setRhythm(bpm < 60 ? 'brady' : bpm > 100 ? 'tachy' : 'sinus', bpm);
    } else {
      userHR = bpm;
      readConds();
    }
  });

  function resetPatient() {
    tipSide="right";
    document.querySelectorAll('#patient input').forEach(input => {
      if (input.type === 'checkbox' || input.type === 'radio') input.checked = input.defaultChecked;
      else {
        input.value=input.defaultValue;
        if(input.dataset.previous!==undefined)input.dataset.previous=input.defaultValue;
      }
    });
    savedBreaths = userRR = 16;
    priorRhythm = st.rhythm = $('rhythm').value = 'sinus';
    priorPulse = userHR = 78;
    mstrip = null;
    readConds();
  }
  $('clear').onclick = resetPatient;
  $('reset').onclick = () => {
    stopFollowing();
    $('tubeGuide').checked=true;
    if (showLabels) toggleLabels();
    pose = {th: POINTS[0][0], v: POINTS[0][1], psi: 0};
    document.querySelector('[data-p=auto]').click();
    document.querySelector('[data-m=b]').click();
    document.querySelector('.reading').open = true;
    setPsi(0);
    resetPatient();
  };
  function setFrozen(value) {
    if(value)stopFollowing();
    frozen = value;
    lastT = 0;
    $('status').textContent = frozen ? 'Frozen' : 'Live';
    $('status').classList.toggle('frozen', frozen);
    const name = frozen ? 'Resume' : 'Freeze';
    $('freeze').querySelector('span').textContent = name;
    $('freeze').querySelector('use').setAttribute('href', frozen ? '#playIcon' : '#pauseIcon');
    $('freeze').setAttribute('aria-label', name + ' scan');
    $('freeze').title = name + ' scan (Space)';
  }
  $('freeze').onclick = () => setFrozen(!frozen);
  function expand(value) {
    $('monitor').classList.toggle('expanded',value);
    document.querySelector('aside').inert = value;
    document.querySelector('.top').inert = value;
    $('expand').querySelector('use').setAttribute('href', value ? '#smallIcon' : '#fullIcon');
    const label = value ? 'Exit expanded scan' : 'Expand scan';
    $('expand').title = label + (value ? ' (Esc)' : ' (F)');
    $('expand').setAttribute('aria-label',label);
    if (value) $('expand').focus({preventScroll:true});
    fit();
  }
  $('expand').onclick = () => expand(!$('monitor').classList.contains('expanded'));
  $('help').onclick = () => $('guide').showModal();
  $('close').onclick = () => $('guide').close();
  document.addEventListener('keydown', e => {
    if ($('guide').open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.tagName === 'SELECT') return;
    if(e.key.toLowerCase()==='l') { if(!e.repeat) toggleLabels(); }
    else if(e.key==='6')showNeck();
    else if (/^[1-57]$/.test(e.key)) {
      jumpTo(...POINTS[Number(e.key) - 1]);
    } else if (e.key === '+' || e.key === '=') setPsi(pose.psi + 15);
    else if (e.key === '-' || e.key === '_') setPsi(pose.psi - 15);
    else if (e.key === ' ' && !e.target.closest('button, input, summary')) {
      e.preventDefault();
      if (!e.repeat) setFrozen(!frozen);
    } else if (e.key.toLowerCase() === 'f' && !e.repeat) $('expand').click();
    else if (e.key === 'Escape' && $('monitor').classList.contains('expanded')) expand(false);
  });

  // ---------------------------------------------------------------- text
  // Use one window for the monitor, findings and view controls. The
  // location previews the view until the first scan confirms the tissue.
  function heartWindow(kind, view) {
    if (kind !== 'curved' || Math.abs(pose.th) >= 30) return '';
    const u = U.under(pose.th,pose.v);
    if (u.view === 'bone') return '';
    const profile = U.costalProfile(pose.th,pose.v);
    if (profile.front >= .45 && (!view || view.frontHeart)) return 'front';
    if (u.view === 'sub' || (view?.heart && profile.cardiac > .25)) return 'under';
    return '';
  }
  function caption(kind, view, windowName) {
    var u = U.under(pose.th, pose.v), side = pose.th >= 0 ? 'right' : 'left', a = Math.abs(pose.th);
    if(u.view==='neck'){
      const long=Math.abs(Math.cos(pose.psi*RAD))>.88;
      if(view && !view.trachea)return ['Side of the neck', 'Move toward the middle of the neck to find the trachea.'];
      if(st.tubeOn && view && !view.cuff)return ['Trachea','The cuff is outside this slice, and the diagram shows where the tip ends.'];
      if(st.tubeOn)return ['Air-filled cuff','Air reflects the beam before it can show the tube wall clearly.'];
      return ['Trachea',long?'Dark cartilage rings line the bright edge of the airway.':'The curved tracheal cartilage sits above the bright line where tissue meets air.'];
    }
    const deep = kind === 'curved', dcm = (0.11 - pose.v) * 100;
    const breathing = st.rr > 0 && st.still !== side;
    const air = view && (view.airBeams || view.lungBeams)
      ? (view.airBeams ? (view.lungBeams ? 'edge' : 'air') : 'lung')
      : U.airView(st, pose, kind);
    const fluid = U.fluidOf(st, side === 'right') > 0.02;
    const flank = a >= 60 && (u.view === 'sub' || dcm >= 17);
    if (u.view === 'bone') return ['Breastbone', 'The breastbone blocks the scan. Select Vitals > Front to see the heart between the ribs.'];
    if (u.view === 'sub' && !deep) return ['Below the rib cage', 'The shallow view shows the abdominal wall below the ribs.'];
    const demo = st.rhythm && st.rhythm !== 'sinus' ? U.RHYTHMS[st.rhythm] : null;
    if (windowName) {
      if (view && !view.heart) return ['Below the heart', 'Move the probe closer to the rib cage to bring the heart into view.'];
      if(st.tension) {
        const p=U.pressureState(st);
        if(p)return [p.shift?'Mediastinal shift':'Bilateral compression',p.shift?
          'Pressure pushes the heart toward the patient’s '+(p.shift>0?'right':'left')+' and leaves less room for filling.':
          'Pressure on both sides limits heart filling without a large sideways shift.'];
      }
      if (demo) return [demo.name, demo.text];
      if (windowName === 'front') return ['Parasternal heart', 'The probe looks between the ribs on the patient’s left. Rotate it to change the slice through the chambers.'];
      if (st.hr === 0) return ['Heart from under the ribs', 'The heart walls and valves stay still.'];
      return ['Heart from under the ribs', 'The heart contracts inside its bright outer lining as the valves open and close.'];
    }
    if (fluid && (view ? view.fluid : flank && deep)) {
      if(st.tension)return ['Tension hemothorax','A large collection of blood compresses the lung above the lowered diaphragm.'];
      return ['Blood above the diaphragm', 'Blood forms a dark pocket between the lung and the diaphragm.'];
    }
    if (deep && flank && (!view || view.dia || view.kidney || !view.chest)) {
      const organ = side === 'right' ? 'liver' : 'spleen';
      if (view && !view.dia && view.chest && breathing && air === 'lung') return ['Lung base', 'The lung moves over the diaphragm as the patient breathes in.'];
      if (view && !view.dia) return ['Flank view', 'The diaphragm is out of view at this angle.'];
      if (view && !view.kidney) return ['Diaphragm', 'The diaphragm appears as a bright curve above the ' + organ + '.'];
      if (!breathing || air !== 'lung') return ['Diaphragm and kidney', 'The bright curve of the diaphragm sits above the ' + organ + ' and kidney.'];
      return ['Diaphragm and kidney', 'The diaphragm moves down toward the ' + organ + ' and kidney as the patient breathes in.'];
    }
    if (deep && u.view === 'sub') return ['Deep view from the front', 'The curved probe shows the abdominal organs and large blood vessels.'];
    if (view && !view.chest) {
      if (view.heart && demo) return [demo.name, demo.text];
      if (view.heart) return ['Heart', st.hr ? 'The heart contracts beneath the chest wall.' : 'The heart walls stay still.'];
      if (u.view === 'rib') return ['Rib shadow', 'Move between the ribs to see the pleural line.'];
      return ['Chest wall', 'The pleural line is out of view at this angle.'];
    }
    if (air === 'air' && st.tension) return ['Tension pneumothorax', 'The pleural line stays still across this side of the chest.'];
    if (air === 'air') return ['No sliding at the bright pleural line', 'The pleural line stays still where air separates the lung from the chest wall.'];
    if (air === 'edge' && breathing)
      return ['Lung point', 'Sliding returns at the edge of the air pocket as the patient breathes in.'];
    const lf = U.lungFindings(st, pose.th, dcm);
    const solid = view ? view.solid : lf.cons > 6;
    const white = view ? view.white : lf.b > 0.8;
    const streaks = view ? view.streaks : lf.b > 0.12;
    const rough = view ? view.rough : lf.irr > 0.25;
    if (solid) return ['Consolidation', 'A patch of lung looks solid beneath the pleural line, with bright flecks of air inside it.'];
    if (white) return ['White lung', rough ? 'Bright streaks merge beneath a thick, uneven pleural line.' : 'Bright streaks merge beneath a smooth pleural line and obscure the horizontal A-lines.'];
    if (streaks) {
      if (!breathing) return ['B-lines', 'Bright streaks extend down from the pleural line without the usual sliding of a breath.'];
      if (rough) return ['B-lines', 'Bright streaks extend down from the uneven pleural line.'];
      return ['B-lines', 'Bright vertical streaks move with each breath and reach the bottom of the scan.'];
    }
    if (st.still === side && st.hr > 0 && st.rr > 0)
      return ['Tube too deep', 'The ' + side + ' pleural line pulses with each heartbeat but shows no breathing motion.'];
    if (!breathing && st.hr > 0) return ['Lung pulse', 'With breathing paused, the pleural line twitches with each heartbeat.'];
    if (!breathing) return ['No movement at the pleural line', 'The pleural line shows no sliding or pulse.'];
    if (rough) return ['Uneven pleural line', 'The pleural line looks uneven and slides less with each breath.'];
    if (!deep) return ['Normal lung sliding', 'With each breath, the bright pleural line shimmers between the dark shadows cast by the ribs.'];
    return ['Normal lung', 'Evenly spaced A-lines fade with depth below the sliding pleural line.'];
  }
  let visible = null;
  function describe(kind, view) {
    const windowName = heartWindow(kind, view);
    $('showFrontHeart').setAttribute('aria-pressed', String(windowName==='front'));
    $('showHeart').setAttribute('aria-pressed', String(windowName==='under'));
    const [heading, description] = caption(kind, view, windowName);
    if ($('finding').textContent === heading && $('cap').textContent === description && view) return;
    $('finding').textContent = heading;
    $('cap').textContent = description;
    scr.setAttribute('aria-label', 'Simulated ultrasound of ' + $('where').textContent.toLowerCase() + ', ' + heading.toLowerCase());
  }
  function observe(r) {
    // Accumulate signs visible over a breath to avoid flickering captions as ribs obscure them.
    const f = r.seen, n = r.NL, samples = n * r.NS, open = Math.max(1,f.chest);
    if(f.neck) {
      visible={trachea:f.trachea>1, cuff:f.cuff>2};
      describe(r.probe,visible);
      return;
    }
    const signs = {
      airBeams: f.airBeams >= Math.max(2,open * 0.025), lungBeams: f.lungBeams >= Math.max(2,open * 0.025),
      fluid: f.fluid > samples * 0.001, dia: f.dia > samples * 0.00045,
      kidney: f.kidney > samples * 0.002, heart: f.heart > samples * 0.003, chest: f.chest >= n * 0.03,
      streaks: f.streaks >= Math.max(2, open * 0.045), white: f.white > open * 0.45,
      solid: f.solid >= Math.max(3, open * 0.12), rough: f.rough > open * 0.18
    };
    // A few lung rays at the sector edge must not hide the heart. Require
    // actual myocardium in the slice, with hysteresis through contraction.
    // Never latch this flag when a pressure shift moves the heart away.
    const frontHeart = f.heart > samples * (visible?.frontHeart ? .012 : .02);
    let update = !visible || visible.frontHeart !== frontHeart;
    if (!visible) visible = {};
    visible.frontHeart = frontHeart;
    for (const key in signs) if (signs[key] && !visible[key]) {visible[key] = true; update = true;}
    if (update) describe(activeKind(), visible);
  }
  function changed(moving=false) {
    scanning = moving;
    constrainPose();
    if (frozen) setFrozen(false);
    const kind = activeKind(), u = U.under(pose.th, pose.v);
    const side = Math.abs(pose.th) < 6 || u.view === 'bone' ? '' : pose.th > 0 ? 'Right ' : 'Left ';
    const initial = s => s.charAt(0).toUpperCase() + s.slice(1);
    const atFlank = u.name.includes(' (below the lung)');
    const location = u.view==='neck' ? initial(side+u.name)+' · '+(pose.psi===90?'transverse':!pose.psi?'longitudinal':'oblique') : initial(side + u.name);
    $('where').textContent = atFlank ? location.replace(' (below the lung)', '') : location;
    $('where').title = location;
    visible = null;
    // During drags update the finding with the image. Keyboard steps and
    // explicit scan points get immediate feedback, even between frames.
    if (!moving || (!destination && !drag)) describe(kind);
    map.setAttribute('aria-description', $('where').textContent + ', ' + pose.psi + ' degrees' +
      (st.bronchus ? ', tube in the ' + st.bronchus + ' main bronchus' : ''));
    if(!moving)document.querySelectorAll('input[type=range]').forEach(input => {
      const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
      input.style.setProperty('--value', (100 * fraction) + '%');
      const out = input.parentElement.querySelector('output');
      if (out) input.setAttribute('aria-valuetext',out.textContent);
    });
    $('psi').setAttribute('aria-valuetext',pose.psi + ' degrees');
    drawMap();
  }

  // ---------------------------------------------------------------- screen
  var scr = $('scr'), sc = scr.getContext('2d'), SW = scr.width, SH = scr.height, stage = $('stage');
  const anatomy=$('anatomy');
  let showLabels=false, scanSize=0, acquisition=null;
  function fit() {
    scanSize=Math.max(0,Math.floor(Math.min(stage.clientWidth,stage.clientHeight))-2);
    overlay.style.width=overlay.style.height=scr.style.width=scr.style.height=scanSize+'px';
    if (showLabels && acquisition) annotate();
  }
  function annotate() {
    const {r,g,Ht}=acquisition;
    ScanLabels.render(anatomy,r,g,scanSize,Ht);
  }
  function toggleLabels() {
    showLabels=!showLabels;
    $('labels').setAttribute('aria-pressed',String(showLabels));
    anatomy.setAttribute('aria-hidden',String(!showLabels));
    if (!showLabels) ScanLabels.clear();
    // Repaint the very same acquisition when paused. In particular, toggling
    // on and off cannot advance a valve or append samples to the motion strip.
    if (acquisition) present();
  }
  $('labels').onclick=toggleLabels;
  function present() {
    const {r,g,Ht,motion,mx,my,mw,mh,preset,fps}=acquisition;
    sc.putImageData(img,0,0);
    if (motion) r.moverlay(sc,g,SW,Ht,mx,my,mw,mh);
    r.overlay(sc,g,SW,Ht,{fH:SH,fps,preset,labels:showLabels});
    if (showLabels) annotate();
  }
  window.addEventListener('resize', fit);
  if (window.ResizeObserver) {
    new ResizeObserver(fit).observe(stage);
    new ResizeObserver(drawMap).observe(map);
  }
  var img = sc.createImageData(SW, SH), gray = new Uint8Array(SW * SH), px32 = new Uint32Array(img.data.buffer);
  var lastT = 0, ema = 0, nFrames = 0, dtAvg = 50, mMode = false, mstrip = null;
  let lastRenderer = null;
  function frame(now) {
    requestAnimationFrame(frame);
    if(destination && !document.hidden)followProbe(now);
    if ((frozen && nFrames > 0) || document.hidden) return;
    if (!lastT) { lastT = now; return; }
    var dt = (now - lastT) / 1000; if (dt < 0.042) return;
    lastT = now; if (dt > 0.2) dt = 0.2; dtAvg = dtAvg * 0.9 + dt * 1000 * 0.1;
    var kind = activeKind(), r = getRend(dt);
    if (scanning) visible = null;
    if (lastRenderer && lastRenderer !== r) {
      for (const key of ['time','breathPhase','heartPhase','insp','evo','lastRhythm']) r[key] = lastRenderer[key];
      r.prev = null; visible = null; mstrip=null;
    }
    if (Math.abs(r.pose.th - pose.th) > 10 || Math.abs(r.pose.v - pose.v) > 0.025 || r.pose.psi !== pose.psi) r.prev = null;
    lastRenderer = r;
    if(st.tension && st.tensionLevel<1)st.tensionLevel=Math.min(1,st.tensionLevel+dt/.55);
    r.setPose(pose); r.setState(st);
    if(U.neckWindow(pose.th,pose.v))r.pose.neckX=(MW/2-mapPoint().x)/msY;
    var t0 = performance.now();
    r.tick(dt);
    r.render();
    observe(r);
    if (!$('phase').hidden) {
      const p = r.breathPhase % 1;
      const label = !st.rr ? 'No breaths' : p < 0.38 ? 'Inhaling' : p < 0.85 ? 'Exhaling' : 'Pause';
      if ($('phase').textContent !== label) $('phase').textContent = label;
    }
    if(st.tension) {
      mapSqueeze=r.contraction||0;mapInspiration=r.insp;drawMap();
    } else if (mapInspiration !== r.insp) {
      mapInspiration = r.insp;
      if (!st.tension && st.ptx.some(f => f > 0 && f < 1)) drawMap();
    }
    // B + M: the picture on top, the M-mode strip of its middle beam below
    var Ht = mMode ? Math.round(SH * 0.54) : SH, mx = Math.round(SW * 0.1), my = Ht + Math.round(SH * 0.03), mw = SW - mx - Math.round(SW * 0.14), mh = SH - my - Math.round(SH * 0.06);
    var g = r.raster(SW, Ht, gray);
    if (mMode) { if (!mstrip) mstrip = new U.MStrip(mw, mh, 3); mstrip.push(r, dt); }
    var ms1 = performance.now() - t0;
    ema = nFrames ? ema * 0.9 + ms1 * 0.1 : ms1; nFrames++;
    if (quality && nFrames > 12 && ema > 70) { quality = 0; nFrames = 0; }
    for (var i = 0, n = SW * Ht; i < n; i++) { var q = gray[i]; px32[i] = 0xff000000 | (q << 16) | (((q * 250) >> 8) << 8) | ((q * 244) >> 8); }
    if (mMode) { for (var k2 = SW * Ht; k2 < SW * SH; k2++) px32[k2] = 0xff000000; mstrip.blit(px32, SW, mx, my); }
    if (!$('startup').hidden) $('startup').hidden = true;
    const below = U.under(pose.th, pose.v).view === 'sub', angle = Math.abs(pose.th);
    const preset = r.inNeck ? 'Airway' : kind === 'linear' ? 'Lung'
      : heartWindow(kind, visible) ? 'Cardiac'
      : below || angle >= 60 ? 'Abdomen' : 'Lung';
    acquisition={r,g,Ht,motion:mMode,mx,my,mw,mh,preset,fps:1000 / Math.max(16,dtAvg)};
    present();
    drawTubeGuide(r,g,Ht);
  }
  // Share the exact fixed probe positions used to compare motion.
  function openExample() {
    const id = location.hash.slice(1);
    const rhythm = id.startsWith('rhythm-') ? id.slice(7) : '';
    const cardiac = Object.prototype.hasOwnProperty.call(rhythms, rhythm);
    if (!cardiac && !['lung-point', 'mainstem-right', 'mainstem-left', 'valves', 'parasternal', 'airway', 'airway-long', 'airway-air', 'neck', 'tension-air', 'tension-blood'].includes(id)) return;
    $('reset').click();
    if(id==='tension-air'||id==='tension-blood'){
      $(id==='tension-air'?'ptxR':'hemL').checked=true;
      $('ten').checked=true;viewHeart();
    } else if(id==='airway'||id==='airway-long'||id==='airway-air'){
      openTubeExample(id==='airway-long'?0:90);
    } else if(id==='neck')showNeck();
    else if (id === 'lung-point') {
      $('ptxR').checked = true;
      jumpTo(59, 0.006);
    } else if (id === 'parasternal') {
      jumpTo(...FRONT);
    } else if (id === 'valves' || cardiac) {
      if (cardiac) setRhythm(rhythm);
      viewHeart();
    } else {
      const right = id === 'mainstem-right';
      $('tube').checked = true;
      $('tipDepth').value=18;
      tipSide=right?'right':'left';
      jumpTo(...POINTS[right ? 1 : 0]);
    }
    readConds();
  }
  fit();
  resetPatient();
  setPsi(0);
  openExample();
  window.addEventListener('hashchange', openExample);
  requestAnimationFrame(frame);
})();
