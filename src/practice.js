// Practice stays with the skill. The same monitor, traces and catheter
// frames remain available when the reader returns to the instructions.
(() => {
  const main = document.getElementById('mainContent');
  const paths = {
    monitors: ['tempus-tour','Tempus practice','Tempus Pro'],
    ventilator: ['ventway-tour','Ventway practice','Ventway Sparrow'],
    circulation: ['choose-the-treatment-path','Rhythm practice','Cardiac rhythms'],
    access: ['iv-catheter-slideshow','IV practice','IV placement']
  };
  const text = s => WikiLanguage.text(s);
  const make = (tag,cls,label) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (tag === 'button') el.type = 'button';
    if (label) write(el,label);
    return el;
  };
  function write(el,label) {
    el.dataset.practiceLabel = label;
    el.textContent = label ? text(label) : '';
  }
  function localize(panel) {
    panel.translate = false;
    listen(window,'wiki-language-change',() => {
      for (const el of panel.querySelectorAll('[data-practice-label]')) {
        el.textContent = text(el.dataset.practiceLabel);
      }
    });
  }
  if (view.slug === 'index' || view.slug === 'zeus') {
    const group = main.querySelector('#practice, [data-training-drills]');
    if (!group) return;
    localize(group);
    const list = make('ul','practice-links');
    if (view.slug === 'index') group.append(make('h2','practice-heading','Practice'));
    group.append(list);
    for (const [slug,[id,,label]] of Object.entries(paths)) {
      const row = make('li','');
      const link = make('a','',label);
      link.href = slug+'.html?practice=1#'+id;
      row.append(link);
      list.append(row);
    }
    return;
  }
  const path = paths[view.slug];
  if (!path) return;
  const [id,label] = path;
  const section = document.getElementById(id)?.closest('.sec');
  if (!section) return;
  const box = section.querySelector('.tp-guide');
  const practice = make('div','skill-practice');
  localize(practice);
  const top = make('div','practice-bar');
  const toggle = make('button','practice-toggle');
  toggle.setAttribute('aria-controls','practice-task');
  toggle.setAttribute('aria-expanded','false');
  toggle.append(make('span','',label));
  const reset = make('button','practice-reset','Restart');
  reset.hidden = true;
  top.append(toggle,reset);
  const task = make('div','practice-task');
  task.id = 'practice-task';
  task.hidden = true;
  const copy = make('div','practice-copy');
  const prompt = make('strong','practice-prompt');
  const count = make('bdi','practice-count');
  const feedback = make('span','practice-feedback');
  copy.setAttribute('role','status');
  copy.setAttribute('aria-atomic','true');
  copy.append(count,prompt,feedback);
  task.append(copy);
  practice.append(top,task);
  if (box) box.querySelector('.tp-bar').after(practice);
  else if (view.slug === 'access' && new URL(location.href).searchParams.get('practice') !== '1') {
    section.querySelector('.iv-slideshow').before(practice);
  }
  else section.querySelector('.sec-head').after(practice);

  let active = false;
  const message = (label='',result='') => {
    feedback.replaceChildren();
    if (result === 'retry') feedback.append(make('strong','practice-retry','Try again'),' ');
    if (label) feedback.append(make('span','',label));
    feedback.hidden = !label;
    feedback.dataset.result = result === 'retry' ? 'hint' : result;
  };
  function show(index,total,label,tip='',result='') {
    count.textContent = index+' / '+total;
    write(prompt,label);
    message(tip,result);
  }
  const run = box ? device() : view.slug === 'access' ? catheter() : rhythm();
  function activate(open) {
    if (active === open) return;
    active = open;
    task.hidden = reset.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    if (open) run.start();
    else run.stop?.();
  }
  function switchMode(open) {
    const url = new URL(location.href);
    if (open) {
      url.searchParams.set('practice','1');
      url.hash = id;
    } else url.searchParams.delete('practice');
    history.replaceState(history.state,'',url);
    activate(open);
  }
  function follow() {
    activate(new URL(location.href).searchParams.get('practice') === '1' && location.hash === '#'+id);
  }
  toggle.addEventListener('click',() => switchMode(!active));
  reset.addEventListener('click',() => run.start());
  listen(window,'hashchange',follow);
  listen(window,'popstate',follow);
  view.afterMount(follow);

  function device() {
    const vent = view.slug === 'ventilator';
    const frame = box.querySelector('iframe');
    const index = box.querySelector('.tp-select select');
    let waiting, preparing, step;
    const goals = vent ? [
      'Open the active alarms.',
      'Read the second alarm.',
      'Silence the alarms for 60s.'
    ] : [
      'Save the current readings to the patient record.',
      'Find the time of the snapshot.'
    ];
    const hints = vent ? [
      'The bell opens the list of active alarms.',
      'Select Next to read the second alarm.',
      'The crossed bell silences both alarms.'
    ] : [
      'Snapshot saves a copy of the readings.',
      'Events lists the snapshots in time order.'
    ];
    function advance() {
      step++;
      if (step < goals.length) {
        const tip = vent ? (step === 1 ? 'The breathing rate is below the alarm limit.' :
          'Minute volume is below the alarm limit.') : hints[0];
        show(step+1,goals.length,goals[step],tip,'correct');
      }
      else show(step,step,'Complete',vent ? 'The alarms are silent for 60s. Their causes are unchanged.' : hints[1],'correct');
    }
    function wrong() { message(hints[step],'hint'); }
    function start() {
      step = 0;
      show(1,goals.length,goals[0]);
      // Use the existing live sample stop and switch to Explore after
      // the simulator has finished opening it. Never play a tour for a task.
      box.wikiPlayer.interrupt();
      if (!vent && box.dataset.device !== 'pro') box.querySelector('[data-unit="pro"]').click();
      waiting = true;
      prepare();
    }
    function prepare() {
      if (!active) return;
      if (waiting && !index.disabled) {
        waiting = false;
        preparing = true;
        if (vent) box.wikiTour.practiceAlarms();
        else box.wikiTour.resume(0);
      }
      if (preparing && box.dataset.pending === 'false' && box.dataset.power === 'on') {
        preparing = false;
        box.wikiTour.explore();
      }
    }
    const state = new MutationObserver(prepare);
    state.observe(index,{attributes:true,attributeFilter:['disabled']});
    state.observe(box,{attributes:true,attributeFilter:['data-pending','data-power']});
    // Navigation back to the guide ends practice. Changing volume or
    // opening the larger screen must leave the task alone.
    box.addEventListener('click',e => {
      if (!active || e.target.closest('.skill-practice')) return;
      if (e.target.closest('[data-mode],[data-step],.tour-play,.tp-reset,[data-unit],[data-key=power],[data-vw=power]') && e.isTrusted) switchMode(false);
    },true);
    box.addEventListener('change',e => {
      if (active && (e.target === index || e.target.matches('#vw-circuit'))) switchMode(false);
    });
    if (!vent) {
      // The frame batches screen descriptions. Handle the real membrane
      // keys directly so two quick presses never lose the first action.
      box.querySelector('.tp-keys').addEventListener('click',e => {
        const key = e.target.closest('[data-key]')?.dataset.key;
        if (!active || waiting || preparing || step >= goals.length || !key) return;
        if (key === (step ? 'events' : 'snapshot')) advance();
        else wrong();
      });
      listen(window,'message',e => {
        if (!active || waiting || preparing || step >= goals.length || e.source !== frame.contentWindow) return;
        const m = e.data;
        if (m?.source !== 'tempusLesson' || m.type !== 'click' || m.hw) return;
        if (step === 1 && m.current === 'Events') advance();
        else wrong();
      });
    } else {
      // Read the actual alarm screen after the device updates. Dial, mouse,
      // touch and keyboard all go through the same controls.
      box.addEventListener('ventway-action',e => {
        if (!active || waiting || preparing || step >= goals.length) return;
        const {key,popup,alarmPage,silenced} = e.detail;
        if (step === 0 && popup === 'alarms') advance();
        else if (step === 1 && key === 'more' && alarmPage === 1) advance();
        else if (step === 2 && key === 'mute' && silenced) advance();
        else if (step === 1 && key === 'mute') {
          start();
          message('Read both alarms before silencing them.','hint');
        } else wrong();
      });
    }
    return {start,stop() { waiting = preparing = false; }};
  }

  function rhythm() {
    const cases = [
      ['vf','VF','VF has no repeating QRS complexes.'],
      ['pulseless-vt','VT','VT has fast, broad complexes. This casualty has no pulse.'],
      ['pea','PEA','PEA shows organized electrical activity without a pulse.'],
      ['asystole','Asystole','Asystole has no organized complexes. Only baseline noise remains.']
    ];
    const screen = make('div','practice-ecg');
    const answers = make('div','practice-options');
    const next = make('button','practice-next','Next strip');
    const choices = cases.map(([key,name]) => {
      const button = make('button','',name);
      button.addEventListener('click',() => check(key));
      answers.append(button);
      return button;
    });
    task.append(screen,answers,next);
    let order,index;
    function load() {
      const [key] = order[index];
      const source = main.querySelector('[data-rhythm="'+key+'"] .rhythm-ecg');
      const strip = source.cloneNode(true);
      strip.querySelectorAll('title,desc,.rhythm-cursor').forEach(el => el.remove());
      strip.removeAttribute('aria-labelledby');
      strip.removeAttribute('tabindex');
      strip.setAttribute('aria-label','ECG');
      screen.replaceChildren(strip);
      for (const button of choices) {
        button.disabled = false;
        delete button.dataset.result;
      }
      next.hidden = true;
      show(index+1,order.length,'No pulse. Identify the rhythm.');
    }
    function check(key) {
      const [answer,name,fact] = order[index];
      const correct = key === answer;
      const choice = choices[cases.findIndex(([k])=>k===key)];
      choice.dataset.result = correct ? 'correct' : 'hint';
      choice.disabled = true;
      if (!correct) {
        message(cases.find(([k])=>k===key)[2],'retry');
        return;
      }
      for (const button of choices) button.disabled = true;
      next.hidden = index === order.length-1;
      show(index+1,order.length,next.hidden?'Complete':name,fact,'correct');
      (next.hidden ? reset : next).focus({preventScroll:true});
    }
    next.addEventListener('click',() => {
      index++;
      load();
      choices[0].focus({preventScroll:true});
    });
    return {start() {
      order = cases.slice();
      for (let i=order.length-1;i>0;i--) {
        const j = Math.floor(Math.random()*(i+1));
        [order[i],order[j]] = [order[j],order[i]];
      }
      index = 0;
      load();
    }};
  }

  function catheter() {
    // Reuse the fifteen original game frames. Frame six is where needle
    // advancement stops. Each notch threads one fifth of the catheter.
    const frames = [...section.querySelectorAll('.iv-slide .iv-art img')];
    const work = make('div','practice-iv');
    const art = make('div','practice-iv-art');
    const image = make('img','');
    image.alt = '18G';
    image.width = 263;
    image.height = 698;
    image.draggable = false;
    art.append(image);
    art.tabIndex = 0;
    art.setAttribute('role','group');
    art.setAttribute('aria-label','18G IV');
    const controls = make('div','practice-options');
    const percent = make('bdi','practice-percent');
    const up = make('button','','Scroll up');
    const down = make('button','','Scroll down');
    const retract = make('button','');
    const band = make('button','');
    for (const [button,id] of [[retract,'iv-step-12'],[band,'iv-step-14']]) {
      const icon = document.getElementById(id).closest('[data-slide]').querySelector('.mouse-key');
      button.append(icon.cloneNode(true));
    }
    const boa = make('img','practice-band');
    boa.src = 'img/items/nar_boa_ca.png';
    boa.alt = 'NAR BOA Constricting Band';
    boa.width = boa.height = 32;
    boa.draggable = false;
    band.prepend(boa);
    controls.append(percent,up,down,retract,band);
    work.append(art,controls);
    task.append(work);
    let frame,withdrawal;
    function draw(n) {
      frame = n;
      image.src = frames[frame].src;
      percent.textContent = (Math.min(5,frame-6)*20)+'%';
      up.disabled = frame >= 11;
      down.disabled = frame <= 6 || frame > 11;
      retract.disabled = frame >= 12;
      band.disabled = frame >= 14;
      if (frame < 11) show(1,3,'The needle is seated. Thread the catheter.');
      else if (frame === 11) show(2,3,'Retract the needle.');
      else if (frame === 12) show(2,3,'Wait for the needle to clear the hub.');
      else if (frame === 13) show(3,3,'Remove the band.','The needle has cleared the hub.','correct');
      else show(3,3,'Complete','Removing the band restores flow.','correct');
    }
    function turn(dir) {
      if (!active || frame >= 12) return;
      draw(Math.min(11,Math.max(6,frame+dir)));
      if (dir < 0) message('Scrolling down withdraws the catheter.','hint');
    }
    function withdraw() {
      if (frame < 11) return message('Fully thread the catheter before retracting the needle.','hint');
      if (frame !== 11) return;
      draw(12);
      withdrawal = setTimeout(() => { if (frame === 12 && active) draw(13); },380);
    }
    function remove() {
      if (frame < 13) return message('Wait for the needle to clear the hub.','hint');
      draw(14);
    }
    up.addEventListener('click',() => turn(1));
    down.addEventListener('click',() => turn(-1));
    retract.addEventListener('click',withdraw);
    band.addEventListener('click',remove);
    art.addEventListener('wheel',e => {
      if (!e.deltaY || e.ctrlKey || e.metaKey || frame > 11) return;
      e.preventDefault();
      turn(-Math.sign(e.deltaY));
    },{passive:false});
    art.addEventListener('mousedown',e => {
      if (e.button === 1) { e.preventDefault(); withdraw(); }
    });
    art.addEventListener('keydown',e => {
      if (e.key === ' ') { e.preventDefault(); withdraw(); }
    });
    art.addEventListener('contextmenu',e => { e.preventDefault(); withdraw(); });
    band.addEventListener('contextmenu',e => { e.preventDefault(); remove(); });
    return {start() { clearTimeout(withdrawal); draw(6); }};
  }
})();
