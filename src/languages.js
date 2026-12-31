/* In place localization of static guides and live controls. */
(function () {
  'use strict';
  const picker=document.querySelector('[data-language-picker]');
  if(!picker)return;
  const trigger=picker.querySelector('summary');
  const current=trigger.querySelector('[data-language-current]');
  const buttons=[...picker.querySelectorAll('button[data-language]')];
  const note=picker.querySelector('[data-language-note]');
  // Match whole names in mixed labels too, with the specific presentation
  // before its ingredient. IDs, game actions and source code remain literal.
  const medicines = /*MEDICATION_KEYS*/[];
  const titles = new Map(medicines.map(name => [name.toLowerCase(),name]));
  const names = new RegExp('\\b(?:'+medicines.sort((a,b)=>b.length-a.length)
    .map(name=>name.replace(/[()]/g,'\\$&')).join('|')+')(?![a-z])','gi');
  function localNames(text) {
    if(active==='en-US')return text;
    if(active==='en-GB')return spelling(text,active);
    return text.replace(names,word=>{
      const name=titles.get(word.toLowerCase());
      return read(word===word.toLowerCase()?name.toLowerCase():name)||word;
    });
  }
  const pairs=[
    ['acetaminophen','paracetamol'],['epinephrine','adrenaline'],['norepinephrine','noradrenaline'],
    ['hemorrhage','haemorrhage'],['hemorrhages','haemorrhages'],['hemorrhagic','haemorrhagic'],
    ['hemorrhaging','haemorrhaging'],['hemorrhaged','haemorrhaged'],['hemoglobin','haemoglobin'],['hemothorax','haemothorax'],
    ['hemolysis','haemolysis'],['hemolytic','haemolytic'],['edema','oedema'],['edematous','oedematous'],
    ['hypovolemia','hypovolaemia'],['hypovolemic','hypovolaemic'],['hypervolemia','hypervolaemia'],
    ['hypoxemia','hypoxaemia'],['hypoxemic','hypoxaemic'],['anemia','anaemia'],['anemic','anaemic'],
    ['anesthesia','anaesthesia'],['anesthetic','anaesthetic'],['anesthetics','anaesthetics'],
    ['ischemia','ischaemia'],['ischemic','ischaemic'],['apnea','apnoea'],['dyspnea','dyspnoea'],
    ['liter','litre'],['liters','litres'],['milliliter','millilitre'],['milliliters','millilitres'],
    ['millimeter','millimetre'],['millimeters','millimetres'],['hypocalcemia','hypocalcaemia'],
    ['hypokalemia','hypokalaemia'],['hyperkalemia','hyperkalaemia'],['hypernatremia','hypernatraemia'],
    ['hemodilution','haemodilution'],['hematocrit','haematocrit'],['hemostasis','haemostasis'],
    ['color','colour'],['colorblind','colourblind'],['colors','colours'],['colored','coloured'],['coloring','colouring'],
    ['center','centre'],['centered','centred'],['centers','centres'],['fiber','fibre'],['fibers','fibres'],
    ['behavior','behaviour'],['behaviors','behaviours'],['analyze','analyse'],['analyzing','analysing'],
    ['visualize','visualise'],['visualized','visualised'],['visualization','visualisation'],
    ['stabilize','stabilise'],['stabilized','stabilised'],['stabilization','stabilisation'],
    ['normalization','normalisation'],['organized','organised'],['organize','organise']
  ];
  const lookup=new Map();pairs.forEach(pair=>pair.forEach(word=>lookup.set(word,pair)));
  const pattern=new RegExp('\\b('+[...lookup.keys()].sort((a,b)=>b.length-a.length).join('|')+')\\b','gi');
  function spelling(text,locale){
    return text.replace(pattern,word=>{
      const pair=lookup.get(word.toLowerCase());let replacement=pair[locale==='en-GB'?1:0];
      if(word===word.toUpperCase())replacement=replacement.toUpperCase();
      else if(word[0]===word[0].toUpperCase())replacement=replacement[0].toUpperCase()+replacement.slice(1);
      return replacement;
    });
  }

  const root=document.documentElement;
  const packs=window.WikiPacks;
  const skip='script,style,code,pre,noscript,kbd,svg,textarea,iframe,[translate="no"],.notranslate,.game-action,.mouse-key,.question-prompt,.ver,.brand-name,.dn,.med-identity .dc,.item-copy strong,.item-place,.item-variant option,.item-preview,#opt-targets,.med-index,.item-intro b,.item-name,.item-switch option,#item-variant option,#item-other-variant option,.item-alternate a,.item-alternate button,.item-group .item-section-head span,.item-places,#item-places,#item-other-places,#item-source optgroup option,#item-origin';
  const inventory='.med-curve svg title,.item-places li,#item-places li,#item-other-places li,#item-origin,.item-copy strong,.item-place,.item-variant option,.item-name,.item-identity>h2,.item-identity>span,.item-switch option,#item-variant option,#item-other-variant option,.item-alternate button,#item-source optgroup option,.skill-links [translate="no"],.rail-parts [translate="no"]';
  const labels=['aria-label','aria-valuetext','title','placeholder','alt','label'];
  const records=new WeakMap();
  let active='en-US', terms={}, revision=0;
  const clean=text=>text.replace(/\s+/gu,' ').trim();
  const read=key=>Object.hasOwn(terms,key)?terms[key]:null;
  // Inflect the noun for the actual count. Singular and plural alone
  // cannot distinguish, for example, Russian counts of 2, 5 and 21.
  const nouns = {
    pl: {item:['przedmiot','przedmioty','przedmiotów'],term:['termin','terminy','terminów'],medication:['lek','leki','leków']},
    ru: {item:['предмет','предмета','предметов'],term:['термин','термина','терминов'],medication:['препарат','препарата','препаратов']},
    uk: {item:['предмет','предмети','предметів'],term:['термін','терміни','термінів'],medication:['препарат','препарати','препаратів']},
    ar: {item:['عنصر واحد','عنصران','عناصر','عنصرًا','عنصر'],term:['مصطلح واحد','مصطلحان','مصطلحات','مصطلحًا','مصطلح'],medication:['دواء واحد','دواءان','أدوية','دواءً','دواء']},
    ja: {item:'点',term:'件',medication:'種類の薬剤'},
    ko: {item:'개',term:'개 용어',medication:'개 약물'},
    'zh-CN': {item:'件物品',term:'个术语',medication:'种药物'}
  };
  function quantity(number,key){
    const forms=nouns[active]?.[key.replace(/s$/,'')];
    if(!forms)return number+' '+(read(key)||key);
    if(typeof forms==='string')return number+forms;
    const rule=new Intl.PluralRules(active).select(Number(number));
    if(active==='ar'){
      if(rule==='one'||rule==='two')return forms[rule==='one'?0:1];
      return number+' '+forms[rule==='few'?2:rule==='many'?3:4];
    }
    return number+' '+forms[rule==='one'?0:rule==='few'?1:2];
  }
  function textFor(input) {
    if(active==='en-US')return input;
    if(active==='en-GB')return input.trim()==='Acetaminophen (paracetamol)' ?
      input.replace('Acetaminophen (paracetamol)','Paracetamol (acetaminophen)') : spelling(input,active);
    const key=clean(input);
    if(!key || /^(?:Tempus Pro, Tempus LS & LifePak$|Ventway Sparrow$|LifeWarmer Quantum$|Medical Chest |ACE Arsenal > |ACME: |(?:Basic|Advanced) Medical Supply Crate$)/.test(key))return input;
    // Use the same wording at every step and every slider position.
    const tour = key.match(/^(.+?)(\s*·\s*\d+\s*\/\s*\d+)$/);
    if(tour) return (read(tour[1]) || tour[1]) + tour[2];
    const step = key.match(/^Step (\d+) of (\d+)$/);
    const amount = key.match(/^In ([\d.,]+) mL of the prepared syringe$/);
    if(step || amount){
      const label=read(step ? 'Step [1] of [2]' : 'In [1] mL of the prepared syringe');
      if(label)return label.replace(/\[(\d+)\]/g,(_,i)=>(step||amount)[i]);
    }
    let value=/^\d+ (?:of \d+|items?|medications?|terms?)$/.test(key) ? null : read(key);
    if(!value){
      const count=key.match(/^(\d+) (items?|medications?|terms?)$/);
      const pos=key.match(/^(\d+) of (\d+)$/);
      const prefix=key.match(/^(Default|Preview|Show menu for|Compare with|Viewed) (.*)$/);
      if(pos)value=pos[1]+' '+(read('of')||'of')+' '+pos[2];
      else if(count)value=quantity(count[1],count[2]);
      else if(prefix)value=(read(prefix[1])||prefix[1])+' '+(read(prefix[2])||prefix[2]);
      else if(key.includes(' > '))value=key.split(' > ').map(part=>read(part)||part).join(' > ');
    }
    return value ? input.replace(/\S[\s\S]*\S|\S/u,()=>value) : localNames(input);
  }

  // Values set by an interaction become the new source. Previous translations
  // never become the input to the next language.
  function source(node,attr=''){
    const value=attr?node.getAttribute(attr):node.data;
    const old=records.get(node)?.[attr];
    return old && old.shown===value ? old.original : value;
  }
  function update(node,attr,original,shown){
    const value=attr?node.getAttribute(attr):node.data;
    if(shown===value)return;
    if(!records.has(node))records.set(node,Object.create(null));
    records.get(node)[attr]={original,shown};
    if(attr)node.setAttribute(attr,shown);
    else node.data=shown;
  }
  // The translator can place words around an existing link or button. Only
  // text nodes change. Control identity, keyboard focus and listeners survive.
  function sentence(el) {
    if(!el.childElementCount||packs.english(active)||
       !el.matches('p,li,dt,dd,figcaption,td,th,h2,h3,h4,h5,.table-value,.gd,.reading-label,.lede'))return false;
    // Decorative markers and video controls do not occupy translation
    // slots or move an action into a different sentence.
    const nodes=[...el.childNodes].filter(n=>!n.matches?.('.map-mark,.step-seek'));
    const controls=nodes.filter(n=>n.nodeType===1);
    const slots=[null], pieces=[''];
    // Translate the lead of a step separately from its nested list. The
    // list stays in place and visit() handles each of its rows in order.
    if(el.matches('li') && el.lastElementChild.matches('ol,ul')){
      const start=nodes.indexOf(el.lastElementChild);
      if(nodes.slice(start+1).some(n=>n.nodeType!==3 || n.data.trim()))return false;
      nodes.length=start;
    }
    let i=0;
    for(const node of nodes){
      if(node.nodeType===3){
        if(slots[i])return false;
        slots[i]=node;
        pieces[i]=source(node);
      }else if(node.nodeType===1 && node.matches('a,b,strong,em,span,i,sup,kbd,abbr,small,sub,code,button,img.clinical-icon,img.item-art')){
        i++;slots.push(null);pieces.push('');
      }else return false;
    }
    let key=pieces[0];
    for(let j=1;j<=i;j++)key+='['+j+']'+pieces[j];
    const localized=read(clean(key));
    if(!localized)return false;
    const parts=localized.split(/\[\d+\]/);
    if(parts.length!==slots.length)return false;
    for(let j=0;j<parts.length;j++){
      if(!slots[j] && !parts[j])continue;
      const node=slots[j]||el.insertBefore(document.createTextNode(''),controls[j]||null);
      update(node,'',pieces[j],parts[j]);
    }
    return true;
  }
  function visit(el) {
    if(el.matches('.mouse-key')) {
      const key=el.firstChild;
      if(key?.nodeType===3)update(key,'',source(key),source(key));
      return;
    }
    if(el.matches('.med-curve svg,.item-places,#item-places,#item-other-places')) {
      for (const label of el.querySelectorAll('title,li,a'))visit(label);
      return;
    }
    if(el.matches(inventory)) {
      // Change only the drug in a game label, retaining strength, package,
      // inventory spelling and the value used by the variant selector.
      if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.value=el.value;
      for(const node of el.childNodes)if(node.nodeType===3){
        const key=source(node);
        update(node,'',key,localNames(key));
      }
      return;
    }
    if(el.matches(skip))return;
    // Missing value attributes normally inherit their visible label.
    if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.value=el.value;
    for(const attr of labels){
      if(!el.hasAttribute(attr))continue;
      const before=source(el,attr);
      update(el,attr,before,textFor(before));
    }
    const grouped=sentence(el);
    for(const node of el.childNodes){
      if(node.nodeType===1)visit(node);
      else if(!grouped && node.nodeType===3){
        const before=source(node);
        if(before.trim() || records.has(node))update(node,'',before,textFor(before));
      }
    }
  }
  // Keep the source sentence in the same record as its translation so a
  // language switch always starts from the original, even after expansion.
  function introduce(root) {
    WikiAbbreviations.apply(root,active,textFor,(node,shown)=>update(node,'',source(node),shown));
  }
  function finishArticle() {
    introduce(document.getElementById('mainContent'));
    window.WikiGlossary?.link(textFor);
  }
  const observer=new MutationObserver(changes=>{
    const pending=new Set(), explanations=new Set();
    for(const change of changes){
      const target=change.target.nodeType===1?change.target:change.target.parentElement;
      if(!target?.isConnected||(target.closest(skip)&&!target.matches(inventory+',.item-places,#item-places,#item-other-places')))continue;
      // A translated preview is already complete. Attaching it should not
      // trigger a second translation of the whole document during a drag.
      if(change.type==='childList' && [...change.addedNodes].every(node=>node.nodeType===1 && node.matches('[translate="no"]')))continue;
      const live=target.closest(WikiAbbreviations.live);
      if(live)explanations.add(live);
      pending.add(target);
    }
    if(!pending.size)return;
    observer.disconnect();
    try {
      for(const node of pending)if(!pending.has(node.parentElement))visit(node);
      for(const note of explanations)introduce(note);
    } finally {observe();}
  });
  function observe(){
    if(active!=='en-US')observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:labels});
    else for(const note of document.querySelectorAll(WikiAbbreviations.live))
      observer.observe(note,{subtree:true,childList:true,characterData:true});
  }
  function describe(){
    for(const button of buttons){
      const code=button.dataset.language;
      button.disabled=false;
      button.setAttribute('aria-pressed',String(code===active));
      if(code===active){
        current.textContent=button.textContent;
        current.lang=code;
        trigger.querySelector('[data-language-short]').textContent=code.split('-')[0].toUpperCase();
      }
    }
    trigger.title=textFor('Choose language');
    picker.querySelector('.language-options').setAttribute('aria-label',trigger.title);
    trigger.querySelector('.wiki-visually-hidden').textContent=textFor('Language');
    note.textContent=packs.english(active)?'':textFor('Automatic translation');
    note.hidden=packs.english(active);
  }
  function close(){
    picker.open=false;
    trigger.focus({preventScroll:true});
  }
  function reference(){
    if(scrollY<12)return null;
    const top=document.querySelector('#sbNow')?.getBoundingClientRect().bottom||0;
    const candidates=document.querySelectorAll('main :is(.item-disclosure[open],.med-indication,.med-brief,h2,h3,p,li,figure,.procedure-facts dd)');
    for(const node of candidates){
      const rect=node.getBoundingClientRect();
      if(rect.height&&rect.top>=top && rect.top<innerHeight)return {node,offset:rect.top};
    }
    return null;
  }
  let initialTitle=document.title;
  async function choose(code,persist=false){
    if(!packs.valid(code))return;
    const task=++revision;
    trigger.setAttribute('aria-busy','true');
    const dict=await packs.load(code);
    if(task!==revision)return;
    trigger.removeAttribute('aria-busy');
    if(!dict){
      describe();
      note.hidden=false;
      note.textContent='Language file unavailable. Try again.';
      picker.open=true;
      return;
    }
    const anchor=reference();
    const previous=active;
    active=code;
    terms=dict;
    if(persist) {
      packs.remember(code);
      if(location.search.includes('wiki-language=')){
        const url=new URL(location.href);
        url.searchParams.delete('wiki-language');
        history.replaceState(history.state,'',url);
      }
    }
    root.lang=active;
    observer.disconnect();
    try {
      describe();
      if(previous!==active){
        window.WikiGlossary?.restore();
        visit(document.body);
        finishArticle();
      }
      document.title=initialTitle.split(' | ').map(textFor).join(' | ');
      window.dispatchEvent(new CustomEvent('wiki-language-change',{detail:active}));
    } finally {observe();}
    if(anchor?.node.isConnected) {
      const shift=anchor.node.getBoundingClientRect().top-anchor.offset;
      if(Math.abs(shift)>1)window.scrollBy({top:shift,behavior:'instant'});
    }
  }
  function mount(title) {
    observer.disconnect();
    try {
      if (title) {
        initialTitle = title;
        document.title = title.split(' | ').map(textFor).join(' | ');
      }
      if (active !== 'en-US') {
        for (const node of document.querySelectorAll('#secbar,main,.tb-wrap,.med-picker')) visit(node);
      }
      finishArticle();
      if (title) window.dispatchEvent(new CustomEvent('wiki-language-change',{detail:active}));
    } finally { observe(); }
  }
  function carryLanguage(url) {
    if (url.protocol==='file:' && (active!=='en-US' || packs.saved())) {
      url.searchParams.set('wiki-language',active);
    }
  }
  window.WikiLanguage={text:textFor,localNames,mount,carryLanguage,get current(){return active;},
    preview(el){if(active!=='en-US')visit(el);introduce(el);}
  };
  // Scroll only the popup. Native focus scrolling can pull the entire phone drawer along.
  const options=picker.querySelector('.language-options');
  function showChoice(button,focus){
    if(!button)return;
    if(focus)button.focus({preventScroll:true});
    const box=options.getBoundingClientRect(),row=button.getBoundingClientRect();
    if(row.top<box.top+5)options.scrollTop+=row.top-box.top-5;
    else if(row.bottom>box.bottom-5)options.scrollTop+=row.bottom-box.bottom+5;
  }
  picker.addEventListener('toggle',()=>{
    if(!picker.open)return;
    const focused=buttons.includes(document.activeElement) && document.activeElement;
    if(!focused)options.scrollTop=0;
    showChoice(focused || buttons.find(button=>button.dataset.language===active),false);
    const columns=buttons[0].offsetTop===buttons[1]?.offsetTop ? 2 : 1;
    const box=options.getBoundingClientRect();
    const visible=buttons.filter(button=>{
      const row=button.getBoundingClientRect();
      return row.top<box.bottom && row.bottom>box.top;
    });
    revealWikiRows(visible,{columns,parts:true,upward:true});
  });
  picker.addEventListener('keydown',event=>{
    if(event.altKey || event.ctrlKey || event.metaKey || event.isComposing)return;
    const key=event.key;
    if(key==='Escape' && picker.open){
      event.preventDefault();event.stopPropagation();close();
      return;
    }
    const i=buttons.indexOf(event.target);
    if(i<0 && !['ArrowUp','ArrowDown'].includes(key))return;
    if(!['Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key))return;
    event.preventDefault();event.stopPropagation();
    if(i<0){
      picker.open=true;
      showChoice(buttons.find(button=>button.dataset.language===active),true);
      return;
    }
    const columns=buttons[0].offsetTop===buttons[1].offsetTop?2:1;
    const next={Home:0,End:buttons.length-1,ArrowUp:i-columns,ArrowDown:i+columns,
      ArrowLeft:i-1,ArrowRight:i+1}[key];
    showChoice(buttons[next],true);
  });
  for(const button of buttons)button.addEventListener('click',()=>{
    close();choose(button.dataset.language,true);
  });
  window.addEventListener('storage',event=>{
    if(event.key===packs.key && packs.valid(event.newValue))choose(event.newValue);
  });
  window.addEventListener('pageshow',event=>{
    const saved=packs.saved();
    if(event.persisted && saved!==active && packs.valid(saved))choose(saved);
  });
  // Browsers can isolate storage for each file in an extracted offline wiki.
  if(location.protocol==='file:')document.addEventListener('click',event=>{
    const link=event.target.closest('a[href]');
    // The reader carries the language on its own URL for ordinary clicks.
    // Never rewrite a persistent sidebar link while a guide is switching.
    if(!link || event.defaultPrevented || (!link.target && !event.button && !event.altKey &&
        !event.ctrlKey && !event.shiftKey && !event.metaKey) ||
        link.protocol!=='file:' || link.pathname===location.pathname ||
        !link.pathname.endsWith('.html') || (active==='en-US'&&!packs.saved()))return;
    const source=link.getAttribute('href');
    const next=new URL(link.href);
    carryLanguage(next);
    link.href=next.href;
    setTimeout(()=>link.setAttribute('href',source),0);
  });
  window.WikiLanguage.ready=new Promise(resolve=>{
    document.addEventListener('DOMContentLoaded',async()=>{
      try {await choose(packs.initial,new URLSearchParams(location.search).has('wiki-language'));}
      finally {resolve();}
    },{once:true});
  });
})();
