/* English spelling is local. Other choices explicitly open Google's live website translator. */
(function () {
  'use strict';
  const picker=document.querySelector('[data-language-picker]');
  if(!picker)return;
  const trigger=picker.querySelector('summary');
  const current=trigger.querySelector('[data-language-current]');
  const buttons=[...picker.querySelectorAll('button[data-language]')];
  const note=picker.querySelector('[data-language-note]');
  const key='acmWikiLanguage';
  const params=new URLSearchParams(location.search);
  const proxyLanguage=params.get('_x_tr_tl');
  const isProxy=location.hostname.endsWith('.translate.goog');
  const isEnglish=locale=>locale==='en-US'||locale==='en-GB';
  let english='en-US';
  try{const saved=localStorage.getItem(key);if(isEnglish(saved))english=saved;}catch(error){}
  function remember(locale){
    english=locale;
    try{localStorage.setItem(key,locale);}catch(error){}
  }
  if(!isProxy&&isEnglish(params.get('wiki-language')))remember(params.get('wiki-language'));
  const original=new WeakMap();
  const pairs=[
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
    ['color','colour'],['colors','colours'],['colored','coloured'],['coloring','colouring'],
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
  function translateEnglish(root=document.body){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(node){
      return node.parentElement&&!node.parentElement.closest('script,style,code,pre,kbd,input,textarea,[translate="no"],.notranslate')
        ?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;
    }});
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    nodes.forEach(node=>{
      if(!original.has(node))original.set(node,node.textContent);
      const text=spelling(original.get(node),english);
      if(node.textContent!==text)node.textContent=text;
    });
    root.querySelectorAll('[aria-label], [title], [placeholder]').forEach(element=>{
      if(element.closest('[translate="no"],.notranslate,code,pre,kbd'))return;
      for(const name of ['aria-label','title','placeholder'])if(element.hasAttribute(name)){
        element.setAttribute(name,spelling(element.getAttribute(name),english));
      }
    });
    if(!isProxy)document.documentElement.lang=english;
  }
  function sourceUrl(){
    // Send only a published page and a public section identifier. Never send
    // local paths, server credentials, filter values or private URL parameters.
    const canonical=document.querySelector('link[rel="canonical"]')?.href;
    if(!canonical)return null;
    const url=new URL(canonical);
    if(url.protocol!=='https:' || url.hostname.endsWith('.translate.goog'))return null;
    url.search='';
    if(/^#[a-z0-9_+.-]+$/i.test(location.hash))url.hash=location.hash;
    return url;
  }
  function describe(){
    const online=!!sourceUrl();
    const active=isProxy&&buttons.some(b=>b.dataset.language===proxyLanguage)?proxyLanguage:english;
    for(const button of buttons){
      const locale=button.dataset.language;
      const selected=locale===active;
      button.disabled=!online&&(isProxy||!isEnglish(locale));
      button.setAttribute('aria-pressed',String(selected));
      if(selected){
        current.textContent=button.textContent;
        current.lang=locale;
      }
    }
    note.textContent=online?'Google Translate opens the published guide in a new tab.':'Translation needs the published website.';
  }
  function close(){
    picker.open=false;
    trigger.focus({preventScroll:true});
  }
  picker.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!picker.open)return;
    // On phones, close the language list before closing the navigation drawer.
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  for(const button of buttons)button.addEventListener('click',()=>{
    const locale=button.dataset.language;
    close();
    if(isEnglish(locale)&&!isProxy){
      remember(locale);
      translateEnglish();
      describe();
      return;
    }
    // Translation opens a separate page. This tab keeps its current spelling and label.
    const source=sourceUrl();
    if(!source)return;
    if(isEnglish(locale)){
      source.searchParams.set('wiki-language',locale);
      window.open(source.href,'_blank','noopener,noreferrer');
      return;
    }
    const url=new URL('https://translate.google.com/translate');
    url.searchParams.set('sl','en');url.searchParams.set('tl',locale);
    url.searchParams.set('hl',locale);url.searchParams.set('u',source.href);
    window.open(url.href,'_blank','noopener,noreferrer');
  });
  document.querySelectorAll("code,pre,kbd,.game-action,.mouse-key,.med-identity .dc,.opt-game").forEach(element=>element.setAttribute("translate","no"));
  if(!isProxy)translateEnglish();
  // Dynamic definitions and search results receive the same English spelling preference.
  for(const id of ['glpop','qr']){
    const target=document.getElementById(id);if(!target)continue;
    const observer=new MutationObserver(()=>{
      if(isProxy)return;
      observer.disconnect();translateEnglish(target);observer.observe(target,{childList:true,subtree:true});
    });observer.observe(target,{childList:true,subtree:true});
  }
  describe();
})();
