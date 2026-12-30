// Personal reading preferences. The server never sees or consumes these values.
const WikiField = (() => {
  const rules = /*SERVER_RULES*/{};
  const ids = Object.keys(rules);
  const key = 'acme.guide.preferences.1';
  const html = document.documentElement;
  const tr = text => WikiLanguage.text(text);
  const button = document.getElementById('guidePreferences');
  const settings = document.createElement('dialog');
  settings.className = 'field-settings';
  settings.setAttribute('aria-labelledby','fieldTitle');
  settings.translate = false;
  settings.innerHTML = '<header><h2 id="fieldTitle" data-label="Reader settings"></h2><button type="button" class="field-close" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4l12 12M4 16L16 4"/></svg></button></header>' +
    '<label class="field-compact"><input type="checkbox" id="compactView"><span data-label="Compact view"></span></label>'+
    '<label for="profileChoice" class="field-label" data-label="Server profile"></label>'+
    '<select id="profileChoice"></select><p data-label="Only changes what the wiki shows."></p>'+
    '<details class="field-custom"><summary data-label="Hardcore settings"></summary>'+
    '<div class="field-switches"></div><div class="field-save"><input maxlength="36" type="text" autocomplete="off">'+
    '<button type="button" data-label="Save"></button></div><button type="button" class="field-delete" data-label="Delete profile"></button></details>'+
    '<a href="settings.html#build-changes"><span data-label="Build changes"></span><span>B455 &gt; B456</span></a>';
  document.body.append(settings);
  const find = sel => settings.querySelector(sel);
  const compact = find('#compactView');
  const choice = find('#profileChoice');
  const editor = find('details');
  const name = find('.field-save input');
  const save = find('.field-save button');
  const remove = find('.field-delete');
  const known = value => Array.isArray(value) ? ids.filter(id => value.includes(id)) : [];
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
  const profiles = new Map();
  if (Array.isArray(stored?.profiles)) {
    for (const entry of stored.profiles) {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !entry[0].trim()) continue;
      profiles.set(entry[0],known(entry[1]));
    }
  }
  const modes = {all:'All rules', standard:'Standard', hardcore:'Hardcore', custom:'Custom'};
  let mode = stored?.mode;
  if (typeof mode!=='string' || !(Object.hasOwn(modes,mode) || (mode.startsWith('server:') && profiles.has(mode.slice(7))))) mode='all';
  compact.checked = stored?.compact === true;
  let custom = known(stored?.custom);
  const picked = () => mode==='standard' ? [] : mode==='hardcore' ? ids : mode==='custom' ? custom : profiles.get(mode.slice(7)) || [];
  const label = () => mode.startsWith('server:') ? mode.slice(7) : tr(modes[mode]);
  function store() {
    try { localStorage.setItem(key,JSON.stringify({mode,compact:compact.checked,custom,profiles:[...profiles]})); } catch {}
  }
  name.value=mode.startsWith('server:')?mode.slice(7):'';
  const switches = new Map();
  for (const id of ids) {
    const line = document.createElement('label');
    const input = document.createElement('input');
    input.type='checkbox';
    input.value=id;
    input.checked=picked().includes(id);
    line.append(input,document.createElement('span'));
    find('.field-switches').append(line);
    switches.set(id,input);
    input.addEventListener('change',()=>{
      custom=ids.filter(k=>switches.get(k).checked);
      mode='custom';
      selectMode(false);
    });
  }
  function choices() {
    choice.replaceChildren();
    for (const [v,text] of Object.entries(modes)) choice.add(new Option(tr(text),v));
    for (const title of profiles.keys()) choice.add(new Option(title,'server:'+title));
    choice.value=mode;
  }
  function updateSave() {
    const title=name.value.trim();
    save.disabled=!title;
    save.textContent=tr(profiles.has(title)?'Update profile':'Save');
    remove.hidden=!profiles.has(title);
  }
  function keepPlace(update) {
    // A density or rules change can move a heading behind the sticky bar.
    // Keep the first visible line fixed even while the dialog has focus.
    const inset = Math.max(45,document.getElementById('mbar')?.getBoundingClientRect().bottom||0);
    const visible = document.querySelector('#mainContent .lesson-step:not([hidden])') ||
      document.getElementById('mainContent');
    const row = scrollY>2 && [...visible.querySelectorAll('.sec-head,.item-line,.skill-phase,li,p,dt,figure')].find(el=>{
      const rect=el.getBoundingClientRect();
      return rect.height && rect.top>=inset-1 && rect.top<innerHeight;
    });
    const before=row && row.getBoundingClientRect().top;
    update();
    if(row && row.isConnected && row.getClientRects().length) {
      window.scrollBy({top:row.getBoundingClientRect().top-before,behavior:'instant'});
    }
  }
  function selectMode(updateName=true) {
    choices();
    if (updateName) name.value=mode.startsWith('server:')?mode.slice(7):'';
    updateSave();
    for (const [id,input] of switches) input.checked=picked().includes(id);
    html.toggleAttribute('data-compact',compact.checked);
    html.toggleAttribute('data-profile',mode!=='all');
    button.title=tr('Reader settings')+(mode!=='all'?' · '+label():'');
    store();
    keepPlace(renderRules);
    window.dispatchEvent(new Event('wiki-profile-change'));
  }
  function shortLabel(id) {
    return tr(rules[id].label).replace(/^\s*\[[^\]]+\]\s*/,'').trim();
  }
  function localize() {
    for (const node of settings.querySelectorAll('[data-label]')) node.textContent=tr(node.dataset.label);
    for (const [id,input] of switches) {
      input.nextElementSibling.textContent=shortLabel(id);
    }
    name.placeholder=tr('Profile name');
    name.setAttribute('aria-label',name.placeholder);
    find('.field-close').setAttribute('aria-label',tr('Close'));
    button.setAttribute('aria-label',tr('Reader settings'));
    button.title=tr('Reader settings')+(mode!=='all'?' · '+label():'');
    choices();
    updateSave();
    for (const slot of document.querySelectorAll('.profile-name')) slot.textContent=label();
    for (const slot of document.querySelectorAll('.profile-rule-label')) slot.textContent=shortLabel(slot.dataset.id);
  }
  function open() {
    localize();
    settings.showModal();
    settings.scrollTop=0;
  }
  button.addEventListener('click',open);
  settings.addEventListener('click',e=>{
    const r=settings.getBoundingClientRect();
    if (e.target.closest('a,.field-close') || (e.target===settings &&
        (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom))) settings.close();
  });
  document.addEventListener('click',e=>{if(e.target.closest('[data-open-profile]')) open();});
  compact.addEventListener('change',()=>{
    keepPlace(()=>html.toggleAttribute('data-compact',compact.checked));
    store();
    window.dispatchEvent(new Event('resize'));
  });
  choice.addEventListener('change',()=>{
    mode=choice.value;
    editor.open=mode==='custom';
    selectMode();
  });
  name.addEventListener('input',updateSave);
  name.addEventListener('keydown',e=>{if(e.key==='Enter') save.click();});
  save.addEventListener('click',()=>{
    const title=name.value.trim();
    if(!title)return;
    profiles.set(title,[...picked()]);
    mode='server:'+title;
    editor.open=false;
    selectMode();
    choice.focus();
  });
  remove.addEventListener('click',()=>{
    const title=name.value.trim();
    profiles.delete(title);
    if(mode==='server:'+title) mode='all';
    selectMode();
  });
  const subjects={
    'direct-pressure-over-a-fracture':'direct-pressure',
    'junctional-haemorrhage-amp-aajt-s':'junctional',
    'hypothermia-amp-active-rewarming-hpmk':'hypothermia rewarming',
    'temperature-and-recovery':'hypothermia rewarming',
    'chest-seals-and-thoracostomy':'chest-seals',
    'burping-a-chest-seal':'chest-seals',
    'thoracostomy':'native-hemothorax',
    'how-pneumothorax-improves':'native-hemothorax',
    'positive-pressure-amp-venous-return':'nrb',
    'fluid-loss-at-a-compromised-site':'extravasation',
    'preparing-and-flushing-medication':'medications extravasation',
    'iv-catheter-slideshow':'extravasation',
    'delivery-and-addon-options':'medications',
    'topic-transfusion':'medications',
    'permissive-hypotension-amp-map-targets':'shock',
    'restore-circulation':'native-post-arrest',
    'burns':'burns','infection':'infection','eyes':'eyes',
    'fracture-inspection':'native-complex-fractures descriptors',
    'delayed-blast-lung':'blast-lung','ards-and-evacuation':'blast-lung',
    'tbi-and-junctional-bleeding':'tbi junctional',
    'choose-the-treatment-path':'rhythms','examine':'descriptors',
    'pulse-oximeter-game-behavior':'nrb',
    'ventway-tour':'ventilation'
  };
  const guides={flight:'flight','physics-flight':'flight',descriptors:'descriptors',
    tbi:'tbi',shock:'shock',circulation:'rhythms',ventilator:'ventilation'};
  const ruleVisible = el => {
    if (mode==='all') return !el.hasAttribute('data-profile-only');
    if (el.hasAttribute('data-no-profile'))return false;
    const id=el.dataset.ruleOn||el.dataset.ruleOff;
    return !id || picked().includes(id)===el.hasAttribute('data-rule-on');
  };
  let current;
  function renderRules() {
    const main=document.getElementById('mainContent');
    if (!current || !main) return;
    const active = mode!=='all';
    const on = new Set(picked());
    for (const old of main.querySelectorAll('.profile-rules')) old.remove();
    for (const el of main.querySelectorAll('[data-hardcore-setting] .quick-card')) {
      const container=el.closest('[data-hardcore-setting]');
      el.toggleAttribute('data-current-rule',active && on.has(container.id)===!!el.previousElementSibling);
    }
    for(const el of main.querySelectorAll('[data-rule-on],[data-rule-off],[data-no-profile]')) {
      el.toggleAttribute('data-rule-excluded',!ruleVisible(el));
    }
    for (const el of main.querySelectorAll('.push-card-note')) {
      el.toggleAttribute('data-rule-excluded',active && !on.has('hardcore-medications'));
    }
    if(!active) return;
    for (const head of main.querySelectorAll('.sec > .sec-head')) {
      const subject = head.querySelector('h2,h3')?.id;
      if (!subject) continue;
      const keys=new Set((subjects[subject]||guides[current]||'').split(' ').filter(Boolean)
        .map(slug=>slug.startsWith('native-') ? slug : 'hardcore-'+slug));
      for (const row of head.parentElement.querySelectorAll('[data-rule-on],[data-rule-off]')) {
        keys.add(row.dataset.ruleOn||row.dataset.ruleOff);
      }
      if (!keys.size) continue;
      const group=document.createElement('details');
      group.className='profile-rules wiki-disclosure';
      group.dataset.noGlossary='';
      const summary=document.createElement('summary');
      const title=document.createElement('bdi');
      title.className='profile-name';
      title.translate=false;
      title.textContent=label();
      summary.append(title);
      group.append(summary);
      for(const id of keys) {
        const state=on.has(id)?'On':'Off';
        const info=document.createElement('div');
        // The only HTML here is built from the reviewed Addon Options source.
        info.innerHTML=rules[id][state];
        const link=document.createElement('a');
        link.href='settings.html#'+id;
        link.textContent=rules[id].label;
        const flag=document.createElement('span');
        flag.textContent=state;
        const part=document.createElement('span');
        part.className='profile-rule-label';
        part.dataset.id=id;
        part.translate=false;
        part.textContent=shortLabel(id);
        summary.append(part,flag);
        info.append(link);
        group.append(info);
      }
      head.after(group);
    }
  }
  window.addEventListener('wiki-language-change',localize);
  html.toggleAttribute('data-compact',compact.checked);
  html.toggleAttribute('data-profile',mode!=='all');
  localize();
  return {
    mount(view) {
      current=view.slug;
      renderRules();
      view.cleanup(()=>{current=null; if(settings.open) settings.close();});
    },
    ruleVisible,
    enabled:id=>mode!=='all' && picked().includes(id)
  };
})();
