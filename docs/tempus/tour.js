// One stop per control or menu. Sequences use the same buttons as free exploration.
(() => {
  // Keep the body at its original aspect ratio. Only the leaders change
  // when a translated label wraps or the setup section becomes visible.
  const map = document.querySelector('.sensor-body');
  if (map) {
    const sites = [...map.querySelectorAll('g')].map(group => ({
      path:group.querySelector('path'), dot:group.querySelector('circle'),
      label:map.parentElement.querySelector('a.' + group.getAttribute('class'))
    }));
    const align = new ResizeObserver(() => {
      const rect = map.getBoundingClientRect();
      if (!rect.width) return;
      const view = map.viewBox.baseVal;
      const targets = sites.map(({label}) => {
        const box = label.getBoundingClientRect();
        return view.y + (box.top + box.height / 2 - rect.top) * view.width / rect.width;
      });
      sites.forEach(({path,dot}, i) => {
        const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
        const end = view.x + view.width, target = Math.round(targets[i]);
        const bend = Math.min(end - 32, x + Math.abs(target - y));
        path.setAttribute('d', 'M'+x+' '+y+'L'+bend+' '+target+'H'+end);
      });
    });
    align.observe(map);
    for (const {label} of sites) align.observe(label);
  }
  const box = document.querySelector('.tp-guide');
  if (!box) return;
  const $ = sel => box.querySelector(sel);
  const $$ = sel => Array.from(box.querySelectorAll(sel));
  const pro = [], ls = [];
  let group;
  function add(title, note, path, target) { group.push({title, note, path, target}); }
  function chapter(device, name) { group = []; device.push({name, stops: group}); }
  chapter(pro, 'Monitor');
  add('Live readings', 'Hover over a trace for details or select it for settings. Green shows ECG, blue shows pulse and yellow shows CO₂.', '', '.wave-settings-target');
  add('Main menu', 'Choose a sensor on the left. The keys on the right open alarms, trends, records and display settings.', 'main', '.menu-row');
  add('Blood pressure', 'Press Start to run one cuff cycle or press it again to stop. The time below NIBP marks the last reading.', '', '.cuff-button');
  add('Snapshot', 'Save the current readings to the patient record and check the time in Events.', '', '#snapshot');
  add('Previous screen', 'Return to the last menu you opened. Home always returns to the live traces.', 'ecg|main', '#previous');
  chapter(pro, 'Sensor settings');
  add('ECG', 'Choose lead I or II for heart rate. Select Pulse to show PR from the oximeter.', 'ecg', '@Lead II');
  add('Waveform and lead', 'Select a row, then a lead or trace. Row one requires ECG. Save & Back applies the layout.', 'leads', '.lead-list button');
  add('ECG gain', 'Adjust the height of the ECG trace without changing the rate.', 'ecg', '[aria-label="Increase ECG gain"]');
  add('ECG page 2', 'Switch arrhythmia analysis on or off. Wave speed changes how fast the trace moves.', 'ecg|[aria-label="Next menu page"]', '[aria-label="Arrhythmia analysis"]');
  add('NIBP', 'Use Manual for one reading, Auto for timed readings or Rapid Cuff for repeated measurements.', '.nibp-settings-target', '.nibp-choices');
  add('Pulse oximeter', 'Set SpO₂ and SpHb limits, change the rate source or enlarge the pulse trace.', 'spo2', '[aria-label="Large pleth waveform"]');
  add('Capnometer', 'Change CO₂ units, scale and sweep speed. No breaths sets the delay before an alert.', 'co2', '@kPa');
  add('Temperature', 'Choose Celsius or Fahrenheit for T1 readings and limits.', 'temp', '@°C');
  add('Display', 'Toggle High contrast or adjust the speeds of the cardiac and breathing traces separately.', 'display', '[aria-label="High contrast"]');
  chapter(pro, 'Alarms');
  add('All alarms', 'Open the bell for four pages of limits. Use the page controls to move between sensor groups.', 'alarms', '.d-arrow.down');
  add('Trigger delay', 'Change how long a reading must stay outside its limits before the alarm starts.', 'alarms', '.d-row');
  add('Pulse alarms', 'Page 2 sets oxygen saturation and hemoglobin limits. The switch controls pulse oximeter alarms.', 'alarms|.d-arrow.down', '.d-row');
  add('Breathing and temperature', 'Page 3 groups CO₂, missed breaths, breathing rate and T1. Each switch controls its own group.', 'alarms|.d-arrow.down|.d-arrow.down', '.d-row');
  add('Pressure alarms', 'Page 4 sets separate limits for systolic, mean and diastolic pressure.', 'alarms|.d-arrow.down|.d-arrow.down|.d-arrow.down', '.d-row');
  chapter(pro, 'Limit editors');
  for (const [name, route, units] of [
    ['Heart rate','hrLimits','bpm'], ['SpO₂','spo2Limits','percent'], ['SpHb','sphbLimits','g/dL'],
    ['End tidal CO₂','co2Limits','the selected CO₂ unit'], ['Respiration','respLimits','breaths per minute'],
    ['T1 temperature','temperatureLimits','the selected temperature unit'], ['Systolic pressure','bpLimits','mmHg'],
    ['Mean pressure','bpMeanLimits','mmHg'], ['Diastolic pressure','bpDiaLimits','mmHg']
  ]) add(name + ' limits', 'Set the lower and upper limits in ' + units + '. Save & Back applies both values.', route, '.d-number-field');
  add('No breaths', 'Enter the delay in seconds and select Save & Back.', 'apnoea', '.d-number-field');
  chapter(pro, '12 lead ECG');
  add('12 lead preview', 'Check all twelve leads together before recording.', 'diagnostic', '.d-diagnostic-leads');
  add('Record and review', 'Start Record captures ten seconds. Use Earlier and Later to move through the strip. Start Mon. returns to live monitoring.', 'diagnostic', '.d-record-button');
  add('Previous recording', 'After recording a strip, use this key to reopen the last completed recording for this patient.', 'diagnostic', '.d-previous-recording');
  chapter(pro, 'Trends and events');
  add('Trend graph', 'Select up to two readings. Zoom changes the time span. Now returns to the latest sample.', 'trends|@Graph', '.d-vital-choices');
  add('Trend table', 'Choose intervals of one or five minutes and use Earlier and Later to review the readings.', 'trends|@Table', '.d-time-choices');
  add('Events', 'Review timed entries from the patient card, snapshots and the paired LS.', 'events', '.d-tabs button:nth-child(3)');
  chapter(pro, 'TC3 card');
  const one = 'tc3|@TC3 Card Side 1', two = 'tc3|@TC3 Card Side 2';
  add('Patient record', 'Side 1 holds identity, evacuation priority, injury sites and observations.', one, '.tc3-patient');
  add('Update from patient', 'Fill missing entries from the casualty. Try it here with a sample name, dressing and tourniquet.', one, '.tc3-fill');
  add('Patient details', 'Edit identity, unit and allergies. Save & Back updates the card.', one + '|.tc3-patient', '.tc3-dialog-fields');
  add('Injuries and tourniquets', 'Choose a mechanism or TQ, then mark the front or back. Select a mark to remove it.', one, '.tc3-map-tools');
  add('AVPU and pain', 'New adds an observation with the current readings, responsiveness and pain score.', one + '|.tc3-observation-heading button', '.tc3-dialog-fields');
  add('Interventions', 'On side 2, select a treatment once to mark it or again to clear it.', two, '.tc3-interventions');
  add('Fluid', 'Record the fluid and amount. Select an existing row to remove it.', two + '|@Fluid', '.tc3-dialog-fields');
  add('Drug', 'Enter the drug, dose and route, then select Save & Back to update the card.', two + '|@Drug', '.tc3-dialog-fields');
  add('Medics', 'Enter the names of the medics on this record.', two + '|@Medics', '.tc3-dialog-fields');
  add('TC3 notes', 'Add handoff details that do not fit the other fields.', two + '|@TC3 Notes', '.tc3-dialog-fields');
  chapter(pro, 'Admission');
  add('New patient', 'Admit a new patient now or enter details later. Still monitoring keeps the current record.', 'tc3|@New patient', '.startup-new-later');
  add('Earlier patients', 'Select a saved record to resume it. Check the name before entering new readings.', 'tc3|@New patient|@Switch to a previous patient', '.startup-previous-list');
  chapter(ls, 'Manual');
  const soft = i => '.ls-soft-label:nth-child(' + i + ')';
  const row = i => '.ls-menu-row:nth-child(' + i + ') button:first-child';
  add('LS controls', 'The five keys beside the display change with the current mode. Menu opens the settings for that mode.', '', soft(5));
  add('Energy', 'Use the rocker to adjust the energy in joules shown on screen.', '', '.ls-energy-rocker');
  add('Charge and shock', 'Charge prepares the selected energy. The shock key activates when ready. Disarm cancels the charge.', '', '.ls-charge');
  add('Sync', 'Select Sync, charge and hold the shock key until delivery. Releasing early cancels the hold.', '', soft(3));
  add('Tactical', 'Reduce volume and turn off the lamps. Press again to restore the normal display.', '', soft(4));
  chapter(ls, 'Settings');
  add('Manual menu', 'Select a row with Up or Down. Use Set to change its value or open a submenu and Back to return.', 'k5', '.ls-menu-row');
  add('Metronome', 'Turn on the metronome and choose 30:2, 15:2 or continuous beats in the next row.', 'k5', row(1));
  add('Sync mode', 'Toggle synchronization from the Manual menu or the Sync key.', 'k5', row(3));
  add('ECG settings', 'Choose pads or lead I, II or III. Adjust trace height with Amplitude and the time scale with Sweep speed.', 'k5|r4', row(1));
  add('Volume', 'Choose Low, Mid or High. Tactical mode reduces the selected volume.', 'k5', row(5));
  add('Brightness', 'Choose Low, Mid or High for the display.', 'k5', row(6));
  add('Patient', 'Choose Adult or Child. New Patient clears the previous shock count.', 'k5|r7', row(1));
  add('System and pairing', 'Select Tempus Pro to request pairing. This demo simulates the connection locally.', 'k5|r8', row(2));
  add('Device information', 'Review device details and use Back to return to System.', 'k5|r8|r3', '.ls-info');
  chapter(ls, 'AED');
  add('AED analysis', 'Select Analyse to check the sample rhythm. CPR interrupts analysis.', 'k1', soft(3));
  add('AED menu', 'Open ECG, sound, display, patient or system settings while AED mode stays active.', 'k1|k5', '.ls-menu-row');
  add('Return to Manual', 'Confirm the switch to Manual or select No to stay in AED.', 'k1|k1', '.ls-confirm');
  chapter(ls, 'Pacer');
  add('Pacer', 'Connect pads and ECG, then use the middle key to start or pause pacing. Watch for CAPTURE or NO CAPTURE.', 'k2', soft(3));
  add('Rate and current', 'Use keys 1 and 2 for rate, 3 and 4 for current and Back to return to the pacer.', 'k2|k2', soft(3));
  add('Pacer mode', 'Select Fix or On Demand. In On Demand, STANDBY means the patient rate meets or exceeds the set rate.', 'k2|k5', row(1));


  const grid = $('.tp-grid'), screen = $('.tp-screen'), frame = $('iframe');
  const index = $('#tp-index'), note = $('.tp-note'), head = $('.tp-name');
  const pointTo = view.createTourCallout(grid);
  const menu = { pro, ls };
  let device = 'pro', list = [], pos = 0, guided = true, ready = false, serial = 0;
  let anchor = null, hardware = '', lastFocus;
  let phase = 'off', lsPower, lsLCD, admission, hold, autoHold, autoAdmit, admitTimer;
  const powerButton = $('[data-key=power]');
  const powerTip = 'Hold the green power key for 2.5s to turn the monitor on or off.';
  const unitName = () => 'Tempus ' + (device === 'ls' ? 'LS' : 'Pro');
  const isStarting = () => ['boot','admit','previous'].includes(phase);
  const powerAnchor = () => device === 'ls' ? lsPower : null;
  function send(data) {
    frame.contentWindow?.postMessage({source:'wikiLesson', ...data}, '*');
  }
  function draw() {
    const f = screen.getBoundingClientRect();
    const button = hardware && $$('[data-key]').find(b => b.dataset.key === hardware);
    const r = button ? button.getBoundingClientRect() : anchor ? {
      left:f.left + f.width*anchor[0], top:f.top + f.height*anchor[1],
      width:f.width*anchor[2], height:f.height*anchor[3]
    } : null;
    pointTo(r, device);
  }
  function fit() {
    // Give the game an exact 4:3 viewport. Its React renderer scales both
    // axes from the frame size, including when the browser zoom changes.
    const width = Math.floor(screen.parentElement.getBoundingClientRect().width);
    const fit = device === 'pro' ? 4 * Math.floor(width / 4) : width;
    screen.style.width = fit + 'px';
    screen.style.marginInline = 'auto';
    frame.width = fit;
    frame.height = Math.round(fit * (device === 'pro' ? 3/4 : 866/978));
    draw();
  }
  new ResizeObserver(fit).observe(grid);
  new ResizeObserver(fit).observe(screen.parentElement);
  const show = (title, text, count) => {
    head.textContent = title;
    note.textContent = text;
    $('.tp-count').textContent = count;
  };
  // The membrane command toggles only after a continuous 2.5s press.
  // Starting playback simulates the same press for keyboard and touch users.
  function endHold() {
    if (!hold) return;
    clearTimeout(hold);
    hold = null;
    autoHold = false;
    box.dataset.holding = 'false';
    if (device === 'ls') send({type:'holding',held:false});
    if (!isStarting()) box.dataset.power = phase;
    if (phase === 'off' && !guided) { anchor = null; hardware = ''; draw(); }
  }
  function cancelStart() {
    if (autoHold) endHold();
    clearTimeout(admitTimer);
    autoAdmit = false;
  }
  function startHold(automatic = false, admit = false) {
    if (hold || !ready) return;
    autoHold = automatic;
    box.dataset.holding = 'true';
    if (device === 'ls') send({type:'holding',held:true});
    if (phase === 'off') {
      box.dataset.power = 'starting';
      anchor = powerAnchor();
      hardware = device === 'pro' ? 'power' : '';
      draw();
    }
    hold = setTimeout(() => {
      const on = phase === 'off';
      endHold();
      cancelStart();
      stopAudio();
      autoAdmit = admit && on;
      phase = on ? 'boot' : 'off';
      pos = 0;
      ++serial;
      send({type:'power',on});
      lesson();
    },2500);
  }
  function release() {
    if (!autoHold) endHold();
  }
  function choosePatient() {
    clearTimeout(admitTimer);
    if (autoAdmit && phase === 'admit') {
      admitTimer = setTimeout(() => send({type:'admit'}),2200);
    }
  }
  powerButton.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    powerButton.setPointerCapture(event.pointerId);
    startHold();
  });
  powerButton.addEventListener('pointermove', event => {
    if (!powerButton.hasPointerCapture(event.pointerId)) return;
    const r = powerButton.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom) release();
  });
  powerButton.addEventListener('keydown',event => {
    if (['Enter',' '].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) startHold();
    }
  });
  for (const event of ['keyup','blur','pointerup','pointercancel','lostpointercapture']) {
    powerButton.addEventListener(event,release);
  }
  powerButton.addEventListener('contextmenu',event=>event.preventDefault());
  view.on(window, 'blur',release);
  view.on(document, 'visibilitychange',() => {
    if (document.hidden) { endHold(); stopAudio(); }
  });

  // The frame reports the same charge, analysis and metronome events as
  // fn_tempusLsSound. Only these local clips can be played by the guide.
  const clips = { charge:'aed_charging', ready:'aed_alarm', drop:null, disarm:'aed_3beep',
    analyse:'aed_analyzingnow', advised:'aed_shockadvised', noShock:'aed_noshockadvised',
    cpr:'aed_startcpr', clear:'aed_standclear_pushtoshock', shock:'shock_jolt1', tick:'aed_cprtick' };
  let soundTimer;
  function stopAudio() {
    clearTimeout(soundTimer);
    view.deviceAudio?.stop();
  }
  function cue(name,gain) {
    if (!Object.hasOwn(clips,name) || document.hidden || device !== 'ls' || phase !== 'on') return;
    gain = Math.min(1.6, Math.max(.1, Number(gain) || 1));
    if (name === 'tick') {
      view.deviceAudio?.play('tempus/audio/' + clips.tick + '.wav',{gain,channel:'tick'});
      return;
    }
    stopAudio();
    if (name === 'drop') return;
    const play = sound => view.deviceAudio?.play('tempus/audio/' + clips[sound] + '.wav',
      {gain,loop:sound === 'ready'});
    if (name !== 'ready') play(name);
    if (name === 'ready' || name === 'clear') soundTimer = setTimeout(() => play('ready'),530);
    if (name === 'noShock') soundTimer = setTimeout(() => play('cpr'),2200);
  }
  function startup() {
    const off = phase === 'off', picking = phase === 'admit' || phase === 'previous';
    index.selectedIndex = -1;
    $('[data-step="-1"]').disabled = true;
    $('[data-step="1"]').textContent = off ? 'Turn on' : picking ? 'Next' : 'Skip startup';
    box.dataset.pending = String(!ready);
    if (off) {
      show('Power', powerTip, unitName());
      if (guided && ready) {
        anchor = powerAnchor();
        hardware = device === 'pro' ? 'power' : '';
      }
    } else if (picking) {
      const earlier = phase === 'previous';
      show(earlier ? 'Earlier patients' : 'New patient', earlier ?
        list.find(step => step.title === 'Earlier patients').note :
        'Select Enter details later to start monitoring, or Enter details now to open the patient record.', unitName());
      if (guided) anchor = admission;
    } else {
      show(device === 'ls' ? 'Tempus LS self test' : 'Startup', 'Wait for the self test to finish.', unitName());
      if (guided) anchor = device === 'ls' ? lsLCD : [0,0,1,1];
    }
    fit();
  }
  function lesson() {
    clearKeys();
    saved = null;
    anchor = hardware = null;
    const step = list[pos];
    box.dataset.power = isStarting() || hold ? 'starting' : phase;
    powerButton.disabled = !ready;
    powerButton.setAttribute('aria-pressed',phase !== 'off');
    for (const control of $$('.tp-keys button,[data-field]')) control.disabled = phase !== 'on';
    for (const control of $$('[data-step]')) control.disabled = !ready;
    index.disabled = !ready;
    box.dataset.guided = String(guided);
    for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', (b.dataset.mode === 'tour') === guided);
    box.wikiPlayer.render();
    if (phase !== 'on') return startup();
    index.value = pos;
    $('[data-step="-1"]').disabled = !pos;
    $('[data-step="1"]').textContent = pos === list.length-1 ? 'Finish' : 'Next';
    draw();
    if (guided) {
      show(step.title, step.note, step.group + '  ·  ' + (pos+1) + ' / ' + list.length);
      box.dataset.pending = 'true';
      if (ready) {
        if (device === 'ls') { stopAudio(); resetSample(); }
        send({type:'open', path:step.path, target:step.target, key:++serial});
      }
    } else {
      box.dataset.pending = 'false';
      show('Choose a control', 'Hover over a control or focus it for details before selecting it.', 'Explore');
      if (ready) send({type:'explore'});
    }
    fit();
  }
  function resetSample() {
    $('[data-field="rhythm"]').value = 'sinus';
    for (const input of $$('input[data-field]')) input.checked = input.dataset.field !== 'cpr';
  }
  function select(name, reload = true) {
    endHold();
    cancelStart();
    stopAudio();
    guided = true;
    ++serial;
    phase = 'off'; lsPower = lsLCD = admission = null;
    box.dataset.device = device = name;
    list = []; pos = 0; ready = false;
    for (const b of $$('[data-unit]')) b.setAttribute('aria-pressed', b.dataset.unit === name);
    $('.tp-keys').hidden = name !== 'pro';
    $('.tp-samples').hidden = name !== 'ls';
    frame.title = unitName() + ' with sample readings';
    index.replaceChildren();
    for (const section of menu[name]) {
      const opt = document.createElement('optgroup'); opt.label = section.name;
      for (const step of section.stops) {
        opt.append(new Option(step.title, list.length));
        list.push({...step, group:section.name});
      }
      index.append(opt);
    }
    resetSample();
    if (reload) frame.src = 'tempus/' + name + '.html';
    lesson();
  }
  const shortcuts = {home:'Live readings', main:'Main menu', previous:'Previous screen', alarms:'All alarms', display:'Display', tc3:'Patient record', events:'Events', snapshot:'Snapshot'};
  const hints = [
    [/previous recording/i,'Previous recording'], [/start ecg|stop ecg|earlier ecg|later ecg|start mon/i,'Record and review'],
    [/12 lead/i,'12 lead preview'], [/nibp measurement/i,'Blood pressure'], [/nibp settings|^NIBP$|cuff|interval/i,'NIBP'],
    [/lead selection|^waveform \d/i,'Waveform and lead'], [/gain/i,'ECG gain'], [/ecg settings|^ECG$/i,'ECG'],
    [/pulse ox|spo2 settings|pleth/i,'Pulse oximeter'], [/CO2 settings|capno/i,'Capnometer'], [/temp.*settings|^Temperature$/i,'Temperature'],
    [/^all alarms|alarm page/i,'All alarms'], [/trigger delay/i,'Trigger delay'], [/^graph|^zoom|^trends/i,'Trend graph'],
    [/^table|earlier readings|later readings/i,'Trend table'], [/^events/i,'Events'], [/update from patient/i,'Update from patient'],
    [/patient details/i,'Patient details'], [/^new patient|enter details/i,'New patient'], [/previous patient/i,'Earlier patients'],
    [/^new$|AVPU/i,'AVPU and pain'], [/^drug/i,'Drug'], [/^fluid/i,'Fluid'], [/medics/i,'Medics'], [/TC3 notes/i,'TC3 notes'],
    [/injuries|^TQ$|^GSW$|^IED$|^fall$|^burn$/i,'Injuries and tourniquets'], [/TC3 card side 2/i,'Interventions'],
    [/patient record|TC3 card side 1/i,'Patient record'], [/high contrast|display/i,'Display'],
    [/^start manual/i,'Return to Manual'], [/rate.*current/i,'Rate and current'], [/pacer|pacing/i,'Pacer'],
    [/aed|analys/i,'AED analysis'], [/metronome/i,'Metronome'], [/energy|joules/i,'Energy'], [/charge|shock/i,'Charge and shock'],
    [/tactical/i,'Tactical'], [/sync/i,'Sync'], [/brightness/i,'Brightness'], [/^volume/i,'Volume'], [/^system|tempus pro/i,'System and pairing'],
    [/^device info/i,'Device information'], [/menu/i,'Manual menu']
  ];
  function explain(m) {
    const label = m.label.replace(/\s*[‐‑–—-]\s*/g, ' ').replace(/\s+/g,' ').trim();
    const limitLabel = label.toLowerCase().replace(/spo2/g,'spo₂').replace(/etco2/g,'end tidal').replace(/heart rate/,'heart');
    const limits = /limit/i.test(label) && list.find(s => s.title.endsWith(' limits') && limitLabel.includes(s.title.split(' ')[0].toLowerCase()));
    const matched = hints.find(([rx,title]) => rx.test(label) && list.some(step => step.title === title));
    const lsState = {menu:'Manual menu', ecg:'ECG settings', patient:'Patient', system:'System and pairing', info:'Device information', rate:'Rate and current',confirm:'Return to Manual'}[m.current.split('/')[1]];
    const name = shortcuts[m.hw] || matched?.[1] || lsState || m.current;
    const desc = limits || list.find(s => s.title === name) || list.find(s => s.title === m.current);
    const context = m.type === 'preview' ? 'Control preview' : guided ? 'Tour paused  ·  ' + (pos + 1) + ' / ' + list.length : 'Explore';
    let heading = desc?.title || label.slice(0,42) || 'Monitor';
    let message = desc?.note || 'Choose another setting or use Back to return.';
    if (/^back|save & back|^cancel|^close/i.test(label)) {
      heading = label; message = /^save/i.test(label) ? 'Save changes and return to the previous screen.' : 'Return to the previous screen.';
    } else if (m.hw === 'power') {
      heading = 'Power'; message = powerTip;
    } else if (/lower limit|upper limit|limit \d|increase lower|decrease lower/i.test(label)) {
      heading = 'Edit limits'; message = 'Enter a value within the range shown and select Save & Back.';
    } else if (!matched && m.context && !m.hw && label.length < 24) {
      heading = label || heading; message = m.context.replace(/\s+-\s+/g,' ');
    }
    const tips = [
      [/^hold to power/i,'Power',powerTip],
      [/^unused/i,'Inactive key','This mode has no action on this key.'],
      [/^up$|^down$/i,'Select a row','Move the highlight one row. Set opens or changes the selected item.'],
      [/^set$/i,'Set','Change the highlighted value or enter its submenu.'],
      [/^main screen$/i,'Main screen','Return to the live waveform and mode controls.'],
      [/^start aed/i,'Start AED','Switch to AED. Analyse checks the rhythm when pads are connected.'],
      [/^start pacer/i,'Start Pacer','Switch to the pacing controls. Connect both pads and ECG for pacing.'],
      [/^exit pacer/i,'Exit Pacer','Leave pacing and return to Manual.'],
      [/^disarm/i,'Disarm','Cancel the charge without delivering a shock.'],
      [/^trigger|alarm trigger/i,'Trigger delay','Adjust how long an out of range value must persist before an alarm.'],
      [/^reset to defaults/i,'Alarm defaults','Restore the original alarm settings.'],
      [/^all alarms on/i,'Enable alarms','Turn on every alarm group without changing individual limits.'],
      [/^previous alarm|^next alarm/i,'Alarm pages','Move between heart, pulse, breathing and pressure limits.'],
      [/^next menu|^previous menu/i,'ECG pages','Page 1 sets leads, source and gain. Page 2 sets analysis and speed.'],
      [/^auto$|NIBP interval/i,'Automatic cuff','Choose Auto and set the minutes between readings.'],
      [/^manual$/i,'Manual cuff','Use Start for each pressure reading.'],
      [/^rapid cuff$/i,'Rapid Cuff','Repeat cuff readings without waiting for the Auto interval.'],
      [/^pulse$/i,'Pulse rate','Show the pulse oximeter rate as PR.'],
      [/^lead [i]+$/i,'Heart rate lead','Select the ECG lead used for the rate.'],
      [/^arrhythmia/i,'Arrhythmia analysis','Toggle rhythm analysis on the monitor.'],
      [/^large pleth/i,'Pulse trace','Toggle the larger pulse waveform.'],
      [/^no breaths/i,'No breaths','Set the delay before the monitor flags a missing breath.'],
      [/^°[FC]/,'Temperature unit','Change the unit for T1 and its alarm limits.'],
      [/^kPa$|^mmHg$/i,'CO₂ unit','Select the unit for the CO₂ reading and limits.'],
      [/^Trend events/i,'Show events','Toggle event marks on the trend graph.'],
      [/^(Now|Earlier|Later)$/i,'Trend time','Move through past readings or return to the newest sample with Now.'],
      [/^Still monitoring/i,'Continue monitoring','Keep the current patient and record.'],
      [/^(urgent|priority|routine)$/i,'Evacuation priority','Set the evacuation priority on the TC3 card.'],
      [/^enter details now/i,'Enter details now','Start a new record and open the patient form.'],
      [/^enter details later/i,'Enter details later','Start a new record and go straight to monitoring.'],
      [/^(I|II|III|aVR|aVL|aVF|V[1-6])$/,'ECG lead','Assign this lead to the selected waveform row.'],
      [/^earlier ecg|^later ecg/i,'Review recording','Move through the saved trace in half second steps.']
    ];
    const topic = device === 'ls' && /^(Off|On|Low|Mid|High|>>>|30:2|15:2|Cont)$/.test(label) ? m.context : label;
    const tip = tips.find(([rx]) => rx.test(topic));
    if (tip) { heading = tip[1]; message = tip[2]; }
    else if (device === 'ls' && /ECG settings|ECG source|amplitude|sweep speed/i.test(topic)) {
      heading = 'ECG settings'; message = 'Choose the signal source, waveform height and sweep speed.';
    } else if (device === 'ls' && /^patient/i.test(topic)) {
      heading = 'Patient'; message = 'Select Adult or Child. New Patient clears the prior shock count.';
    } else if (device === 'ls' && /^menu$/i.test(topic) && /home/.test(m.current)) {
      heading = 'Menu'; message = 'Open settings for ' + m.current.split('/')[0] + ' mode.';
    } else if (/^(ecg|temp|capno|pulse ox.|resp|nibp) alarms/i.test(label)) {
      heading = label; message = 'Toggle this alarm group without changing its saved limits.';
    } else if (m.current === 'Interventions' && !desc?.title?.match(/TC3 notes|Medics|Fluid|Drug/) && !matched && !m.hw) {
      heading = label; message = 'Select this intervention once to mark it on the TC3 card or again to remove it.';
    } else if (topic !== label) {
      const related = hints.find(([rx,title]) => rx.test(topic) && list.some(step => step.title === title));
      const found = list.find(step => step.title === related?.[1]);
      if (found) { heading = found.title; message = found.note; }
    }

    show(heading, message, context);
    // A step, click or keyboard focus can change the copy without drawing a pointer.
    const hover = m.type === 'preview' && m.pointer;
    anchor = hover ? m.anchor : null;
    hardware = hover ? m.hw : '';
    draw();
  }
  let saved = null;
  function restore(source) {
    if (!saved || source!==saved.source) return;
    show(saved.title, saved.note, saved.count);
    ({anchor,hardware} = saved); saved=null;
    draw();
  }
  let lastOutside = 0;
  function outside() {
    lastOutside = Date.now();
    restore('screen');
    send({type:'outside'});
  }
  frame.addEventListener('pointerleave',outside);
  // Some browsers omit pointerout when crossing a sandbox boundary.
  view.on(document, 'pointermove', e => {
    if (e.target === frame) return;
    lastOutside = Date.now();
    if (saved?.source==='screen' || e.relatedTarget === frame) outside();
  }, {passive:true});
  // Focusing an LS key can scroll the parent document. There is no
  // pointer to reposition or clear for a keyboard description.
  view.on(window, 'scroll', () => {
    if (saved?.pointer) outside();
  },{capture:true,passive:true});
  view.on(window, 'resize',outside);
  function preview(m) {
    if (m.pointer && !m.hw && lastOutside > m.entered) return;
    if (box.dataset.playing === 'true' || box.dataset.pending === 'true' || phase !== 'on' || hold) return;
    if (!saved) saved = {anchor,hardware,title:head.textContent, note:note.textContent, count:$('.tp-count').textContent};
    saved.source = m.hw ? 'keys' : 'screen';
    saved.pointer = m.pointer;
    explain(m);
  }
  const clearKeys = view.tempusHover(box,'[data-key]:not(:disabled)',()=>box.dataset.pending!=='true', (key,pointer)=>{
    preview({type:'preview',pointer,label:key.textContent,hw:key.dataset.key,current:'',context:''});
  },()=>restore('keys'));
  frame.addEventListener('pointerenter',clearKeys);

  view.on(window, 'message', e => {
    const m = e.data;
    if (e.source !== frame.contentWindow || m?.source !== 'tempusLesson') return;
    if (m.type === 'ready' && !ready && m.device === device) {
      ready = true; lsPower = m.keyBounds; lsLCD = m.lcdBounds; lesson();
    }
    if (m.type === 'position') {
      lsPower = m.keyBounds; lsLCD = m.lcdBounds;
      if (phase === 'admit' || phase === 'previous') admission = m.anchor;
      if (guided && !saved && box.dataset.pending === 'false') {
        if (phase === 'off') anchor = powerAnchor();
        else if (device === 'ls' && phase === 'boot') anchor = lsLCD;
        else if (m.anchor && !hardware) anchor = m.anchor;
        draw();
      }
    }
    if (m.type === 'manual') box.wikiPlayer.interrupt();
    if (m.type === 'powerKey' && device === 'ls') m.pressed ? startHold() : release();
    if (m.type === 'sound') cue(m.name,m.gain);
    if (m.type === 'admit' && isStarting()) {
      phase = m.previous ? 'previous' : 'admit';
      admission = m.anchor;
      lesson();
      choosePatient();
    }
    if (m.type === 'powered' && m.on && isStarting()) {
      cancelStart();
      phase = 'on';
      if (m.patientForm) guided = false;
      lesson();
    }
    if (m.type === 'stop' && m.key === serial && guided) {
      saved = null;
      box.dataset.pending = 'false';
      box.dataset.missing = m.missing || '';
      anchor = m.anchor;
      hardware = list[pos].target.startsWith('#') ? list[pos].target.slice(1) : '';
      if (m.missing) note.textContent = 'Reset the monitor to open this menu again.';
      draw();
    }
    if (m.type === 'preview') preview(m);
    if (m.type === 'leave') restore('screen');
    if (m.type === 'click' && phase === 'on' && box.dataset.pending !== 'true') {
      if (guided) { guided = false; lesson(); }
      if (!saved) explain(m);
    }
    if (m.type === 'escape' && box.classList.contains('tp-full')) expand(false);
  });
  for (const button of $$('.tp-keys [data-key]')) button.onclick = () => send({type:'key',key:button.dataset.key,name:button.textContent});
  for (const b of $$('[data-unit]')) b.onclick = () => { if (device !== b.dataset.unit) select(b.dataset.unit); };
  for (const b of $$('[data-mode]')) b.onclick = () => {
    cancelStart();
    guided = b.dataset.mode === 'tour';
    lesson();
  };
  function jump(next) {
    endHold();
    cancelStart();
    phase = 'on';
    guided = true;
    pos = next;
    lesson();
  }
  box.wikiTour = {
    explore() { guided = false; lesson(); },
    resume(saved) {
      if (saved >= 0 || phase === 'on') jump(Math.max(0,saved));
      else { guided = true; lesson(); }
    },
    advance() {
      if (!ready || box.dataset.pending === 'true') return true;
      if (phase === 'off') startHold(true, true);
      else if (isStarting()) {
        autoAdmit = true;
        choosePatient();
      } else if (pos === list.length - 1) return false;
      else jump(pos+1);
      return true;
    },
    cancelStart
  };
  for (const b of $$('[data-step]')) b.onclick = () => {
    if (phase === 'off') startHold(true);
    else if (phase === 'admit') send({type:'admit'});
    else if (isStarting()) jump(0);
    else if (pos + Number(b.dataset.step) >= list.length) { pos = 0; guided = false; lesson(); }
    else jump(pos + Number(b.dataset.step));
  };
  for (const el of $$('[data-field]')) el.onchange = () => send({type:'sample',field:el.dataset.field,value:el.tagName === 'INPUT' ? el.checked : el.value});
  index.onchange = () => jump(Number(index.value));
  $('.tp-reset').onclick = () => select(device);
  const zoom = $('.tp-zoom');
  function expand(reveal) {
    box.classList.toggle('tp-full', reveal);
    document.documentElement.classList.toggle('tp-open', reveal);
    zoom.setAttribute('aria-pressed', reveal);
    zoom.textContent = reveal ? 'Close' : 'Expand';
    if (reveal) {
      lastFocus = document.activeElement;
      box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
      box.scrollTop = 0; zoom.focus({preventScroll:true});
    } else {
      box.setAttribute('role','region'); box.removeAttribute('aria-modal');
      lastFocus?.focus({preventScroll:true});
    }
    requestAnimationFrame(fit);
  }
  zoom.onclick = () => expand(!box.classList.contains('tp-full'));
  view.on(document, 'keydown', e => {
    if (!box.classList.contains('tp-full')) return;
    if (e.key === 'Escape') { e.preventDefault(); expand(false); }
    if (e.key === 'Tab') {
      const keys = $$('button,iframe,select,input').filter(el => el.offsetWidth && !el.disabled);
      if (e.shiftKey && document.activeElement === keys[0]) { e.preventDefault(); keys.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === keys.at(-1)) { e.preventDefault(); keys[0].focus(); }
    }
  });
  select('pro', false);
  send({type:'ping'});
})();
