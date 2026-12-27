// Local Ventway Sparrow panel. B455 menu order and locks follow fn_ventPanel*.
(() => {
  'use strict';
  const box = document.querySelector('.vw-guide');
  if (!box) return;
  const $ = q => box.querySelector(q);
  const $$ = q => Array.from(box.querySelectorAll(q));
  const stage = $('.vw-stage'), body = $('.vw-body'), lcd = $('.vw-lcd');
  const modal = $('.vw-modal'), tray = $('.vw-bottom'), index = $('#vw-index');
  const {fields, change, initial} = window.ventFields;
  const art = src => 'ventway/art/' + src + '.webp';
  const esc = value => String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  const button = (key, label, help, html, cls='') => '<button type="button" class="' + cls +
    '" data-vw="' + key + '" aria-label="' + esc(label) + '" data-help="' + esc(help) + '">' + html + '</button>';
  const row = (key,label,help,value='') => ({key,label,help,value});
  const demo = kind => ({...initial, simple:kind==='simple', mask:kind==='mask', preset:kind==='preset',
    mode:kind==='mask' ? 'CPAP PS HF' : 'SIMV VC PS', iface:kind==='mask' ? 'NON INVASIVE' : 'INVASIVE',
    mixer:true, running:kind!=='preset', configured:true, charge:82, spare:true, silentUntil:0, unlocked:false});
  let s = demo('airway'), page = 'live', view = 'screen', selected = '', editing = '', popup = '';
  let logPage = 0, alarmPage = 0, graph = 'PRESSURE', confirm = '', fromParams = false;
  let guided = true, stop = 0, pinned = '', highlighted = '', note = '', lastView = 'screen';
  let toastTimer, wheelTimer, bootTimer, holding, muteTimer, swapTimer, lastWheel = 0, holdDone = false;
  const logDefault = ['Power on','Self test complete','Patient weight 70 kg','Mode SIMV VC PS','Interface INVASIVE','Oxygen attached','Ventilation started'];
  let history = [];
  const record = entry => {
    const now = new Date();
    history.unshift([now.toTimeString().slice(0,5),entry]);
    logPage = 0;
  };
  const modes = [
    row('vc','SIMV VC PS','The ventilator targets a set volume and adds pressure support for spontaneous breaths.'),
    row('cpr','IMV VC (CPR)','The ventilator uses the CPR rate and volume with zero PEEP.'),
    row('pc','SIMV PC','Set inspiratory pressure, then check the volume delivered with each breath.'),
    row('cpap','CPAP PS HF','CPAP supports patient effort but provides no backup breaths with a mask.')
  ];
  const interfaces = [
    row('invasive','INVASIVE','Use the secured airway circuit.'),
    row('niv','NON INVASIVE','The CPAP mask circuit supports only CPAP PS HF.'),
    row('neb','NEBULIZER','The preset shows a nebulizer without delivering medication.')
  ];
  const weight = [15,20,30,40,50,60,70].map(n => row('kg'+n,n===70?'70+':String(n),
    n===70?'Select 70 kg+ to use the adult weight of 70 kg.':'Only 70 kg+ can be selected in this build.'));
  const serviceHelp = 'This option has no effect in this version.';
  const titles = {live:'', menu:'MENU', weight:'WEIGHT', mode:'VENT. MODE', interface:'PAT. INT.', connect:'CONNECT',
    params:'PARAMS (1/2)', params2:'PARAMS (2/2)', o2:'O2 ENRICHMENT', alerts:'ALERTS (1/2)', alerts2:'ALERTS (2/2)',
    advset:'ADV. SETTINGS', ventdisp:'VENT. DISPLAY', tech:'TECH (1/2)', tech2:'TECH (2/2)', logbook:'LOGBOOK',
    graph:'', selftest:'SELF TEST', startup:'', off:''};
  const nav = {
    live:['bell','graphs','breath','menu'], weight:['next','home'], connect:['ok','home','back'],
    params:['next','home','back'], params2:['next','home','back'], alerts:['next','home','back'],
    tech:['next','home','back'], graph:['back'], o2:['back'], startup:[],selftest:[],off:[]
  };
  const icons = {
    bell:['Alarms','Review active alerts or press X to silence them for 60 seconds.','alarm'],
    graphs:['Graphs','Switch between sample pressure and flow traces.','graphs'],
    breath:['Manual breath','Request one breath while ventilation is running.','breath'],
    menu:['Menu','Start or stop ventilation, set up a patient or open settings.','menu'],
    next:['Next page','Move to the next page of this menu.','next'],
    ok:['OK','Confirm the circuit and start ventilation. A preset only stores the setup.','confirm'],
    home:['Home','Return to the live display after setup.','home'],
    back:['Back','Return to the previous menu.','return']
  };
  const settings = key => fields(key,s);
  function rows() {
    switch (page) {
      case 'weight': return weight;
      case 'mode': return s.mask ? modes.slice(3) : modes;
      case 'interface': return s.preset ? interfaces : [interfaces[s.mask ? 1 : 0]];
      case 'menu': return [
        row('start',s.running?'STOP VENT':'START VENT',s.running?'Stop ventilation before choosing New Patient or Self Test.':'Start ventilation with the current settings. A preset needs a casualty.'),
        row('new','NEW PATIENT','Stop ventilation before clearing the setup and returning to patient selection.'),
        row('params','VENT. PARAMS','Change oxygen, breath timing, pressure support and trigger sensitivity.'),
        row('alerts','ALERT SETTINGS','Open both pages of alarm thresholds.'),
        row('advset','ADV. SETTINGS','Change brightness, alarm volume and display, or open Tech Mode.')];
      case 'params2': return [
        row('mode','MODE','Choose a ventilation mode.',s.simple?'SIMPLE':s.mode),
        row('interface','INTERFACE','The attached circuit determines the choices.',s.simple?'AUTO':s.iface),
        row('weight','WEIGHT','Return to the weight selector.',s.simple?'AUTO':'70 kg')
      ].map(r=>s.simple ? {...r,disabled:true,help:'Simple mode controls this setting.'} : r);
      case 'o2': return [...settings('o2'), row('oxygen',s.mixer?'DISCONNECT OXYGEN':'ATTACH OXYGEN',
        s.mixer?'Disconnect the tank to run the turbine on room air at 21% oxygen.':'Attach a sample oxygen tank to enable enrichment.')];
      case 'advset': return [...settings('advset'),
        row('ventdisp','VENT. DISPLAY','Choose inspired or exhaled volume for the live display.'),
        row('tech','TECH MODE','Review the logbook, self test and service options.')];
      case 'ventdisp': return [row('VTI','VTI','Show inspired volume.'),row('VTE','VTE','Show exhaled volume.')];
      case 'tech': return [row('time','SET TIME',serviceHelp),row('calibrate','CALIBRATION','Stop ventilation, unlock technician access and confirm. The demo skips calibration.'),
        row('hours','WORK HOURS',serviceHelp),row('test','SELF TEST','Stop ventilation to run the eight step self test.'),
        row('logbook','LOGBOOK','Review six events per page, newest first.')];
      case 'tech2': return [row('export','EXPORT LOG',serviceHelp),row('version','SW VERSION',serviceHelp),
        row('update','SW UPDATE','Stop ventilation, unlock technician access and confirm. The demo installs no software.'),
        row('system','SYSTEM MODE',serviceHelp),{...row('altitude','ALTITUDE','The tour shows a sample altitude above sea level.','120 M'),disabled:true}];
      case 'graph': return [row('pressure','PRESSURE','View the pressure trace for this example.'),row('flow','FLOW','View air movement during inspiration and expiration.')];
      default: return settings(page);
    }
  }
  function bottomKeys() {
    if (page==='logbook') return history.length>6 ? ['next','back'] : ['back'];
    return nav[page] || ['home','back'];
  }
  function alarmList() {
    const a = [];
    if (s.running) {
      const sample = window.ventExample(s);
      const bpm = sample.bpm ?? s.bpm, mv = sample.vte*bpm/1000;
      if (bpm<s.rrLow) a.push('LOW RR');
      if (bpm>s.rrHigh) a.push('HIGH RR');
      if (sample.pip>=s.pAlert) a.push('HIGH AIRWAY PRESSURE');
      if (mv<s.mvLow) a.push('LOW MV');
      if (mv>=s.mvHigh) a.push('HIGH MV');
    }
    if (s.charge<=25) a.push('LOW BATTERY');
    return a;
  }
  function selectable() {
    if (view==='rear') return ['power','swap'];
    if (popup==='alarms') return alarmList().length>1?['more','mute']:['mute'];
    if (popup==='access') return ['unlock','cancel'];
    if (popup) return ['apply'];
    return [...rows().filter(r=>!r.disabled).map(r=>r.key), ...bottomKeys()];
  }
  function title() {
    const txt = page==='live' ? (s.simple?'SIMPLE':s.mode) : page==='graph'?graph:titles[page];
    return button('battery','Battery','Check the remaining charge or flip the device to replace the battery.',
      '<span class="vw-cell"><i style="width:'+s.charge+'%"></i></span>','vw-batt') +
      (page==='live'?button('triggerInfo','Trigger','Shows patient effort on the live display.','<span></span>','vw-trigger'):'')+
      '<strong>'+esc(txt)+'</strong>';
  }
  function drawRows(data) {
    return data.map(r=>button(r.key,r.label,r.help,'<span>'+esc(r.label)+'</span>'+
      (r.value!==''?'<b>'+esc(r.value)+'</b>':''),'vw-row'+(r.disabled||page==='weight'&&r.key!=='kg70'?' vw-locked':''))).join('');
  }
  function interior() {
    const data = rows();
    switch (page) {
      case 'live': return window.ventLive(s);
      case 'weight': return '<div class="vw-weight">'+drawRows(data)+'</div><span class="vw-kg">WEIGHT &nbsp; 70 kg</span>';
      case 'connect': return button('confirmConnect','Connect patient',icons.ok[1],'CONNECT PATIENT<br>AND PRESS OK','vw-connect');
      case 'o2': return '<div class="vw-list vw-oxygen">'+drawRows(data) +
        button('tank','Oxygen supply','Check the connected oxygen supply here. Without a supply, FiO₂ stays at 21%.',
          '<img src="'+art('oxygen')+'" alt=""> OXYGEN &nbsp; '+(s.mixer?'80%':'NONE'),'vw-source')+'</div>';
      case 'graph': return '<div class="vw-plot"></div>';
      case 'logbook': return '<div class="vw-log">'+history.slice(logPage*6,logPage*6+6).map(([time,event],i)=>
        button('event'+i,'Log entry',event,'<time>'+time+'</time><span>'+esc(event)+'</span>')).join('')+'</div>';
      case 'startup': return '<img class="vw-splash" src="'+art('splash')+'" alt="Ventway startup">';
      case 'selftest': return '<div class="vw-test">SELF TEST<progress max="8" value="0"></progress><span>0%</span></div>';
      case 'off': return button('wake','Power off','Flip the unit and select Power to restart.','POWER OFF','vw-connect');
      default: return '<div class="vw-list" style="--rows:'+Math.max(5,data.length)+'">'+drawRows(data)+'</div>';
    }
  }
  function pop() {
    modal.hidden = !popup;
    if (!popup) return '';
    const a = alarmList();
    if (popup==='alarms') return '<strong>ALARMS</strong><span>'+esc(a[alarmPage%a.length] || 'NO ACTIVE ALARMS')+'</span><div>'+
      (a.length>1 ? button('more','Next alarm','Read the next active alarm.','Next') : '')+
      button('mute','Silence','Mute active alarms for 60 seconds and close this window.','X')+'</div>';
    if (popup==='access') return '<strong>TECHNICIAN ACCESS</strong><input type="text" autocomplete="off" maxlength="12" placeholder="0000" aria-label="Demo code" data-vw="code" data-help="Enter the sample code 0000. Missions can set a different code."><div>'+
      button('unlock','Unlock','Use the demo code 0000. Missions can change the code.','UNLOCK')+button('cancel','Cancel','Return without unlocking.','CANCEL')+'</div>';
    const field = settings('advset').find(f=>f.key===popup);
    return '<strong>'+field.label+'</strong><div class="vw-level">'+[1,2,3,4].map(i=>
      button('level'+i,field.label+' '+i,field.help,String(i),i<=s[popup]?'lit':'')).join('')+'</div>'+
      button('apply','OK','Keep the selected level and return to settings.','OK');
  }
  function draw() {
    const focus = document.activeElement?.dataset?.vw;
    box.dataset.view = view;
    box.dataset.screen = page;
    box.dataset.popup = popup;
    box.dataset.editing = editing;
    for(const b of $$('[data-view-btn]')) b.setAttribute('aria-pressed', b.dataset.viewBtn===view);
    $('.vw-shell').src = art(view==='rear'?'back':'front');
    $('.vw-status').textContent = page==='off'?'Power off':s.preset?'Preset':s.running?'Running':'Stopped';
    $('.vw-dial').hidden = view==='rear';
    lcd.dataset.page=page;
    lcd.style.setProperty('--lcd-light',[1,.44,.76,.92,1][s.brightness]);
    $('.vw-head').innerHTML=title();
    body.innerHTML=interior();
    if (page==='graph') window.ventPlot.mount($('.vw-plot'),s,graph);
    tray.innerHTML=bottomKeys().map(key=>{
      const [name,help,img]=icons[key], icon=key==='bell'&&s.silentUntil>Date.now()?'silenced':img;
      return button(key, name, key==='next'&&page==='weight'?'Confirm the supported adult weight.':help,
        '<img src="'+art(icon)+'" alt="">','vw-icon vw-'+key);
    }).join('');
    if(page==='graph') tray.insertAdjacentHTML('afterbegin',rows().map(r=>button(r.key,r.label,r.help,r.label,'vw-graph-btn')).join(''));
    modal.innerHTML=pop();
    const list=selectable();
    if(!list.includes(selected)) selected=list[0] || '';
    for (const b of $$('[data-vw]')) {
      const dim = popup && !modal.contains(b);
      if(dim) b.tabIndex=-1;
      if(!dim && b.dataset.vw===selected) b.classList.add('vw-active');
      if(!dim && b.dataset.vw===editing) b.classList.add('vw-editing');
    }
    if(focus && !popup) control(focus)?.focus({preventScroll:true});
    if(popup==='access') modal.querySelector('input').focus({preventScroll:true});
    requestAnimationFrame(pointer);
  }


  function toast(msg) {
    const el=$('.vw-toast');
    clearTimeout(toastTimer);
    el.textContent=msg;
    el.hidden=!msg;
    if(msg) toastTimer=setTimeout(()=>{el.hidden=true;},2450);
  }
  function go(target, key='') {
    page=target;
    selected=key;
    editing=popup=confirm='';
    if(page==='weight') selected='kg70';
    if(page==='mode') selected=modes.find(r=>r.label===s.mode)?.key;
    if(page==='interface') selected=interfaces.find(r=>r.label===s.iface)?.key;
    if(page==='ventdisp') selected=s.dispType;
    if(page==='graph') selected=graph.toLowerCase();
    if(page==='logbook') logPage=0;
    draw();
  }
  function finishSetup(next) {
    if(fromParams) {fromParams=false;go('params2');}
    else go(next);
  }
  function back() {
    if (popup) { popup='';draw();return; }
    if (fromParams && ['weight','mode','interface'].includes(page)) return finishSetup();
    const routes={mode:'weight',interface:'mode',connect:s.simple?'menu':'interface',menu:'live',params:'menu',
      params2:'params',o2:'params',alerts:'menu',alerts2:'alerts',advset:'menu',ventdisp:'advset',
      tech:'advset',tech2:'tech',logbook:'tech',graph:'live'};
    go(routes[page] || 'live');
  }
  function start() {
    s.configured=true;
    if(s.preset){go('menu');toast('Connect the device to a casualty to use the saved preset.');return;}
    s.running=true;record('Ventilation started');go('live');
  }
  function boot(startup=true) {
    clearTimeout(bootTimer);
    if(startup) {
      s.running=s.configured=false;
      view='screen';go('startup');
      bootTimer=setTimeout(()=>boot(false),1250);return;
    }
    const service=s.configured;
    go('selftest');
    let n=0;
    function tick() {
      const el=$('.vw-test progress');
      if(!el) return;
      if(n===8) {
        record('Self test complete');
        go(service?'tech':s.simple?'connect':'weight');
        pinned=selected; showSelected(); return;
      }
      el.value=++n;
      el.nextElementSibling.textContent=Math.floor(n*12.5)+'%';
      bootTimer=setTimeout(tick,680);
    }
    bootTimer=setTimeout(tick,680);
  }
  function switchOff() {
    clearTimeout(bootTimer);
    s.running=s.configured=false;s.unlocked=false;
    record('Power off');go('off');toast('Power off');
  }
  function changeView(next) {
    if(swapTimer) return;
    if(next==='rear'&&view!=='rear') lastView=view;
    view=next;
    box.dataset.view=next;
    if(view!=='rear' && page!=='off') {
      if(selected==='power'||selected==='swap') selected=selectable()[0];
    }
    pinned=view==='rear'?'power':view==='front'?'knob':selected;
    highlighted='';note='';
    draw();showSelected();
  }
  function stepPage() {
    if(page==='weight') {record('Patient weight 70 kg');return finishSetup('mode');}
    if(page==='logbook') {
      logPage=(logPage+1)%Math.max(1,Math.ceil(history.length/6));
      draw();return;
    }
    go({params:'params2',params2:'params',alerts:'alerts2',tech:'tech2'}[page] || 'menu');
  }
  function service(key) {
    if(s.running) return toast('Stop ventilation first.');
    if(!s.unlocked) {popup='access';confirm=key;draw();return;}
    if(confirm!==key) {confirm=key;toast('Press again to confirm.');return;}
    confirm='';toast('Display only in this build.');
  }
  function act(key) {
    if(swapTimer) return;
    if(key==='power') {
      if(page==='off') { record('Power on');boot(); }
      else switchOff();
      return;
    }
    if(key==='swap') {
      if(!s.spare) return toast('No spare battery.');
      switchOff();toast('Swapping battery…');
      $('.vw-status').textContent='Swapping…';
      swapTimer=setTimeout(()=>{
        swapTimer=null;s.charge=100;s.spare=false;record('Battery replaced');draw();toast('Switch on the device with the new battery.');
      },4375);
      return;
    }
    if(key==='knob') return activate(selected);
    if(key==='wake') return changeView('rear');
    if(['off','selftest','startup'].includes(page)) return;
    if(popup) {
      if(key==='more') {alarmPage++;draw();return;}
      if(key==='mute') {
        if(alarmList().length) {
          s.silentUntil=Date.now()+60000;record('Alarms silenced');
          clearTimeout(muteTimer);
          muteTimer=setTimeout(()=>{s.silentUntil=0;if(page==='live'&&!popup) draw();},60000);
        }
        popup='';selected='bell';draw();return;
      }
      if(key==='unlock') {
        if(modal.querySelector('input').value!=='0000') return toast('Demo code 0000');
        s.unlocked=true;selected=confirm;confirm='';popup='';draw();toast('Select the unlocked item twice to confirm.');return;
      }
      if(key==='cancel') {popup='';selected=confirm;confirm='';draw();return;}
      if(key.startsWith('level')) {
        const target=Number(key.at(-1));
        for(let i=0;i<4 && target!==s[popup];i++) change('advset',s,popup,Math.sign(target-s[popup]));
        draw();return;
      }
      if(key==='apply') {record(popup==='brightness'?'Brightness '+s.brightness:'Alarm volume '+s.alarmVol); selected=popup;popup='';draw();}
      return;
    }
    if(key==='back') return back();
    if(key==='home') {fromParams=false;return go(s.configured?'live':'menu');}
    if(key==='next') return stepPage();
    if(key==='ok'||key==='confirmConnect') return start();
    if(key==='bell') {alarmPage=0;popup='alarms';draw();return;}
    if(key==='graphs') return go('graph');
    if(key==='breath') {
      if(s.running) record('Manual breath');
      return toast(s.running?'Manual breath requested.':'Start ventilation first.');
    }
    if(key==='menu') return go('menu');
    if(key==='pressure'||key==='flow') {graph=key.toUpperCase();return go('graph');}
    if(key==='start') {
      if(s.running) {s.running=false;record('Ventilation stopped');go('live');}
      else start();
      return;
    }
    if(key==='new') {
      if(s.running) return toast('Stop ventilation first.');
      const {brightness,alarmVol,charge,spare,mixer}=s;
      s={...demo($('#vw-circuit').value), brightness,alarmVol,charge,spare,mixer,running:false,configured:false};
      record('New patient');go(s.simple?'connect':'weight');return;
    }
    if(key==='test') {
      if(s.running) return toast('Stop ventilation first.');
      boot(false); return;
    }
    if(key==='calibrate'||key==='update') return service(key);
    if(['export','version','hours','system','time'].includes(key)) return toast(serviceHelp);
    if(key==='oxygen') {
      s.mixer=!s.mixer;editing='';s.fio2=21;record(s.mixer?'Oxygen attached':'Oxygen disconnected');draw();return;
    }
    if(['brightness','alarmVol'].includes(key)) {popup=key;draw();return;}
    if(['VTI','VTE'].includes(key)) {s.dispType=key;record('Display '+key);go('advset','ventdisp');return;}
    const item=rows().find(r=>r.key===key);
    if(!item || item.disabled) return;
    if(page==='weight') return key==='kg70'?stepPage():toast('Only 70 kg+ is available.');
    if(page==='mode') {
      s.mode=item.label;
      if(key==='pc') s.pinsp=Math.max(11,s.peep+1,s.pinsp);
      record('Mode '+s.mode);finishSetup(s.running?'live':'interface');return;
    }
    if(page==='interface') {
      s.iface=item.label;record('Interface '+s.iface);finishSetup('connect');
      if(key==='neb') toast('Display only.');return;
    }
    if(page==='params2') {fromParams=true;go(key);return;}
    if(page==='params' && key==='fio2') return go('o2');
    if(['params','alerts','advset','ventdisp','tech','logbook'].includes(key)) return go(key);
    if(key==='invIE') {change(page,s,key,1);record('INV I:E '+(s.invIE?'ON':'OFF'));draw();return;}
    if(settings(page).some(r=>r.key===key)) {
      if(editing===key) {editing='';record(item.label+' '+item.value);}
      else editing=key;
      selected=key;draw();
    }
  }
  function activate(key) {
    if(!key || key==='code') return;
    const prev=control(key), prevHelp=prev?.dataset.help;
    if(key!=='knob' && !popup && selectable().includes(key)) selected=key;
    toast('');highlighted='';note='';
    const was=page;
    act(key);
    if(key==='knob') return;
    pinned=popup?(popup==='access'?'code':selected):was===page&&control(key)?.offsetWidth?key:selected;
    if(!pinned) pinned=view==='rear'?'power':'';
    if(!control(pinned) && prevHelp && was===page) note=prevHelp;
    showSelected();
  }
  function turn(dir) {
    if(!dir || view==='rear'||['off','startup','selftest'].includes(page)||popup==='access') return;
    const dial=$('.vw-turn');
    clearTimeout(wheelTimer);dial.src=art(dir>0?'knob-left':'knob-right');dial.hidden=false;
    wheelTimer=setTimeout(()=>{dial.hidden=true;},180);
    if(popup==='brightness'||popup==='alarmVol') change('advset',s,popup,dir);
    else if(editing) change(page,s,editing,dir);
    else {
      const keys=selectable();
      if(!keys.length) return;
      selected=keys[(Math.max(0,keys.indexOf(selected))-dir+keys.length)%keys.length];
      if(page==='graph' && selected!=='back') graph=selected.toUpperCase();
    }
    highlighted='';note='';pinned=editing||selected;
    draw();showSelected();
  }


  // Each jump loads a stable example. Explore keeps edits until a reset or setup change.
  const stops=[];
  let chapter, group;
  function section(label) {
    chapter=label;
    group=document.createElement('optgroup');group.label=label;index.append(group);
  }
  function add(name,screen,target,help='',options={}) {
    group.append(new Option(name,String(stops.length)));
    stops.push({name,screen,target,help,chapter,...options});
  }
  section('Live display');
  add('Live readings','live','bpm','Hover for details. Select a value, scroll to adjust it and press MMB to confirm.');
  add('Tidal volume','live','vt');
  add('Minute volume','live','liveMv');
  add('Airway pressure','live','liveGauge');
  add('Manual breath','live','breath');
  add('Alarms','live','bell','Select the bell to review both active alerts in this example.',{alarms:true});
  add('Read and silence','live','mute','Next cycles through warnings. X closes the window and silences the alarms for 60 seconds.',{alarms:true,popup:'alarms'});
  add('Pressure graph','graph','pressure','In this sample, pressure rises during inspiration and falls toward PEEP. Scroll to switch traces.');
  add('Flow graph','graph','flow','Positive flow shows inspiration and negative flow shows expiration. Select Back to return.',{graph:'FLOW'});
  section('Setup');
  add('Main menu','menu','start');
  add('New patient','menu','new','With ventilation stopped, New Patient resets the setup.',{stopped:true});
  add('Weight','weight','kg70','Choose 70 kg+, the only active weight button.',{setup:true});
  add('Ventilation mode','mode','vc','Choose a volume, CPR, pressure or CPAP mode. The connected circuit limits the list.',{setup:true});
  add('Pressure control','live','pinsp','SIMV PC replaces the volume setting with inspiratory pressure.',{mode:'SIMV PC'});
  add('Patient interface','interface','invasive','A secured airway offers Invasive. Choose Preset only to view all three interfaces.',{setup:true});
  add('Mask circuit','mode','cpap','A mask restricts the mode to CPAP PS HF and the interface to Non Invasive.',{kind:'mask',setup:true});
  add('Preset options','interface','neb','A preset stores settings without connecting a casualty. Nebulizer is cosmetic.',{kind:'preset',setup:true});
  add('Connect','connect','ok','Confirm the circuit to start ventilation, then check the live readings.',{setup:true});
  add('Simple mode','params','fio2','Set the rate on the live screen and oxygen here. The game controls the remaining settings.',{kind:'simple'});
  section('Ventilation parameters');
  add('Parameters','params','fio2','Select an editable value and turn the dial. Next opens mode, interface and weight.');
  add('Oxygen supply','o2','oxygen','Attach oxygen here. The turbine works on room air without a tank.',{room:true});
  add('Oxygen enrichment','o2','fio2');
  for (const r of settings('params').slice(1)) add(({ie:'I:E ratio',peep:'PEEP',psup:'Pressure support',trigger:'Trigger'})[r.key],'params',r.key);
  add('Mode and circuit','params2','mode','Select Mode, Interface or Weight. A selection returns to this page.');
  section('Alert settings');
  for (const screen of ['alerts','alerts2']) for (const r of settings(screen)) add(r.label,screen,r.key);
  section('Advanced settings');
  add('Advanced settings','advset','brightness','Change brightness, alarm volume, the displayed volume or technician settings.');
  add('Brightness','advset','level1','Select a level or turn the dial. Level 1 also sets alarm volume to 1.',{popup:'brightness'});
  add('Alarm volume','advset','level3','Choose one of four volume levels and press OK to save it.',{popup:'alarmVol'});
  add('Ventilation display','ventdisp','VTE','VTi shows inspired volume and VTe shows exhaled volume.');
  add('Tech mode','tech','test','Stop ventilation before running Self Test. Logbook remains available while running.',{stopped:true});
  add('Technician access','tech','code','Use 0000 in this example. After unlocking, select the item twice to confirm.',{stopped:true,popup:'access'});
  add('Logbook','logbook','next','Each page holds six entries. Next returns to the first page after the last.');
  add('Service options','tech2','altitude','Check the altitude reading here. The other items on this page have no effect.',{stopped:true});
  section('Device');
  add('Dial','live','knob','Scroll to move and press MMB to select. Press F to flip the device.',{view:'front'});
  add('Rear power','live','power','Press the rear power switch to run the self test before setup.',{view:'rear'});
  add('Battery change','live','swap','Select the hatch to fit a spare battery. This stops ventilation, so switch the device back on after the swap.',{view:'rear'});

  function control(key) {
    if(!key) return null;
    return $$('[data-vw]').find(b=>b.dataset.vw===key && b.offsetWidth);
  }
  function pointer() {
    const target=control(highlighted||pinned), grid=$('.tp-grid');
    const edge=$('.tp-target'),line=$('.tp-line');
    box.dataset.target=target?.dataset.vw||'';
    edge.style.display=line.style.display=target?'block':'none';
    if(!target) return;
    const g=grid.getBoundingClientRect(), t=target.getBoundingClientRect();
    const d=$('.tp-device').getBoundingClientRect(), label=$('.tp-stop').getBoundingClientRect();
    const x=t.left-g.left, y=t.top-g.top;
    Object.assign(edge.style,{left:x+'px',top:y+'px',width:t.width+'px',height:t.height+'px'});
    const px=x+t.width,py=y+t.height/2,tx=label.left-g.left+1;
    const side=label.left>d.right;
    const bend=side?(d.right+label.left)/2-g.left:d.right-g.left+6;
    const path='M'+px+' '+py+' H'+bend+' V'+(side?label.top-g.top+18:d.bottom-g.top+7)+' H'+tx+(side?'':' V'+(label.top-g.top));
    for(const p of line.querySelectorAll('path')) p.setAttribute('d',path);
    line.querySelector('circle').setAttribute('cx',px);
    line.querySelector('circle').setAttribute('cy',py);
    if(line.dataset.key!==box.dataset.target && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('.tp-pointer').animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:300,easing:'ease-out'});
    }
    line.dataset.key=box.dataset.target;
  }
  function showSelected() {
    const t=stops[stop],el=control(highlighted||pinned);
    const preview=Boolean(highlighted),lesson=guided&&!preview&&note==='lesson';
    const caption=el?.dataset.label||el?.getAttribute('aria-label')||'';
    const sectionName=page==='off'?'Power off':page==='startup'?'Startup':page==='selftest'?'Self test':'Select a control';
    const bodyText=el?.dataset.help || (page==='selftest'?'The panel runs eight checks before setup.':'Select a control for details. Scroll to move and press MMB to select.');
    $('.tp-count').textContent=preview?'Control preview':guided?(lesson?t.chapter:'Tour paused')+'  ·  '+(stop+1)+' / '+stops.length:'Explore';
    $('.tp-name').textContent=lesson?t.name:caption||sectionName;
    $('.tp-note').textContent=lesson?t.help||bodyText:bodyText;
    if(editing && !preview) $('.tp-note').textContent='Scroll to adjust and press the dial to finish. '+bodyText;
    const noteEl=$('.tp-note');
    // Keep the tour's mouse prompt consistent with the static control guide.
    const [before,after]=noteEl.textContent.split('MMB');
    if (after!==undefined) {
      const key=document.querySelector('.main .sec:not(:has(.vw-guide)) .mouse-key[title="Middle mouse button"]');
      if(key) noteEl.replaceChildren(before,key.cloneNode(true),after);
    }
    pointer();
  }
  function reset(kind) {
    clearTimeout(muteTimer);clearTimeout(bootTimer);clearTimeout(holding);clearTimeout(swapTimer);swapTimer=null;
    s=demo(kind);$('#vw-circuit').value=kind;
    logPage=alarmPage=0;history=logDefault.slice(0,s.running?7:6).map((label,i)=>['14:0'+i,label]).reverse();
    history.find(r=>r[1].startsWith('Mode'))[1]='Mode '+(s.simple?'SIMPLE':s.mode);
    history.find(r=>r[1].startsWith('Interface'))[1]='Interface '+s.iface;
    fromParams=false;selected=editing=popup=confirm=highlighted=note='';
    view=lastView='screen';graph='PRESSURE';toast('');
  }
  function status() {
    box.dataset.guided=String(guided);
    for(const b of $$('[data-mode]')) b.setAttribute('aria-pressed',guided===(b.dataset.mode==='tour'));
    $('.tp-next').hidden=!guided;
    $('[data-step="-1"]').disabled=stop===0;
    $('[data-step="1"]').textContent=stop===stops.length-1?'Finish':'Next';
  }
  function jump(i) {
    stop=i;guided=true;index.value=i;
    const t=stops[i];
    reset(t.kind||'airway');
    if(t.alarms) {s.rrLow=14;s.mvLow=7;}
    if(t.room) s.mixer=false;
    if(t.mode) s.mode=t.mode;
    if(t.stopped||t.setup) s.running=false;
    if(t.setup) s.configured=false;
    if(t.popup==='access') confirm='calibrate';
    graph=t.graph||'PRESSURE';page=t.screen;view=t.view||'screen';popup=t.popup||'';
    selected=pinned=t.target;note='lesson';
    status();draw();showSelected();
  }
  function explore() {
    guided=false;highlighted=note='';pinned=selected;
    status();showSelected();
  }
  function rotate() {changeView(view==='rear'?lastView:'rear');}
  index.onchange=()=>jump(Number(index.value));
  for(const b of $$('[data-view-btn]')) b.onclick=()=>changeView(b.dataset.viewBtn);
  $('[data-mode="tour"]').onclick=()=>jump(stop);
  $('[data-mode="explore"]').onclick=explore;
  for(const b of $$('[data-step]')) b.onclick=()=>{
    const next=stop+Number(b.dataset.step);
    if(next>=stops.length) {stop=0;index.value=0;explore();} else jump(next);
  };
  for(const b of $$('[data-dial]')) b.onclick=()=>Number(b.dataset.dial)?turn(Number(b.dataset.dial)):activate(selected);
  $('.vw-flip').onclick=rotate;
  $('.tp-reset').onclick=()=>jump(0);
  $('#vw-circuit').onchange=e=>{
    reset(e.target.value);
    go(s.preset?'weight':'live');explore();
  };
  function zoom(on) {
    box.classList.toggle('tp-full',on);
    document.documentElement.classList.toggle('tp-open',on);
    box.setAttribute('role',on?'dialog':'region');
    if(on) box.setAttribute('aria-modal','true'); else box.removeAttribute('aria-modal');
    $('.tp-zoom').textContent=on?'Close':'Expand';
    $('.tp-zoom').setAttribute('aria-pressed',on);
    box.scrollTop=0;$('.tp-zoom').focus({preventScroll:true});requestAnimationFrame(pointer);
  }
  $('.tp-zoom').onclick=()=>zoom(!box.classList.contains('tp-full'));
  function preview(e) {
    const btn=e.target.closest('[data-vw]');
    if(!btn || e.pointerType==='touch' || (popup&&!modal.contains(btn)) || e.type==='focusin'&&!btn.matches(':focus-visible'))return;
    if(highlighted!==btn.dataset.vw){highlighted=btn.dataset.vw;showSelected();}
  }
  function restore(e) {
    if(!highlighted || e.target.closest('[data-vw]')?.contains(e.relatedTarget)) return;
    highlighted='';showSelected();
  }
  stage.addEventListener('pointerover',preview);
  stage.addEventListener('pointerout',restore);
  stage.addEventListener('focusin',preview);
  stage.addEventListener('focusout',restore);
  stage.addEventListener('click',e=>{
    const btn=e.target.closest('[data-vw]');
    if(btn) activate(btn.dataset.vw);
  });
  stage.addEventListener('wheel',e=>{
    if(view==='rear'||e.ctrlKey||!e.deltaY) return;
    e.preventDefault();
    if(performance.now()-lastWheel>=65) {lastWheel=performance.now();turn(e.deltaY<0?1:-1);}
  },{passive:false});
  stage.addEventListener('mousedown',e=>{
    if(e.button!==1) return;
    e.preventDefault();holdDone=false;clearTimeout(holding);
    if(view!=='rear'&&page!=='off') holding=setTimeout(()=>{holdDone=true;switchOff();pinned='wake';showSelected();},4000);
  });
  document.addEventListener('mouseup',e=>{if(e.button===1) clearTimeout(holding);});
  window.addEventListener('blur',()=>clearTimeout(holding));
  stage.addEventListener('auxclick',e=>{
    if(e.button!==1)return;
    e.preventDefault();
    if(!holdDone)activate(view==='rear'?e.target.closest('[data-vw]')?.dataset.vw:selected);
  });
  document.addEventListener('keydown',e=>{
    const expanded=box.classList.contains('tp-full');
    if(e.key==='Escape'&&expanded) {zoom(false);return;}
    if(!box.contains(e.target)&&!stage.matches(':hover')&&!expanded) return;
    if(expanded&&e.key==='Tab') {
      const tabbable=$$('button,select,input,[tabindex]').filter(x=>x.offsetWidth&&x.tabIndex>=0&&!x.disabled);
      const last=tabbable.at(-1),first=tabbable[0];
      if(e.shiftKey&&e.target===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus();}
    }
    if(e.key==='Escape'&&popup){back();pinned=selected;showSelected();return;}
    if(e.target.matches('input,textarea,select')) {
      if(popup==='access'&&e.key==='Enter') activate('unlock');
      return;
    }
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key.toLowerCase()==='f') {e.preventDefault();rotate();}
    else if(['ArrowDown','ArrowUp'].includes(e.key)) {e.preventDefault();turn(e.key==='ArrowUp'?1:-1);stage.focus({preventScroll:true});}
    else if(['Enter',' '].includes(e.key)&&!e.target.closest('button')) {e.preventDefault();activate(selected);}
  });
  const observer=new ResizeObserver(pointer);
  observer.observe($('.tp-grid'));observer.observe(stage);observer.observe($('.tp-stop'));
  jump(0);
})();
