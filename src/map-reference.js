// Use the same B456 textures and zoom coordinates as each procedure.
(() => {
  const regions = {H:'Head',T:'Torso',A:'Arms',L:'Legs'};
  const exact = new Set(['OPA','NPA','i-gel','Non-Rebreather Mask','LP15 Capnograph','LP15 Pads','FAST1 IO','AAJT-S · Zone 3','[packed]','[Wrapped]','[XStat]','AAJT-S · Inguinal','SAM Splint','Pressure Cuff','LP15 Pressure Cuff','LP15 Pulse Oximeter','EZ-IO']);
  const marks = [
    // Region, marker texture, menu item or finding, meaning, guide destination.
    ['H','opa','OPA','Holds a mildly collapsed airway open through the mouth. Vomiting ejects it.','airway.html#opa'],
    ['H','npa','NPA','Supports a mildly collapsed airway through the nose and stays in during vomiting.','airway.html#npa'],
    ['H','igel','i-gel','Keeps the airway open even with severe collapse and accepts a BVM.','airway.html#i-gel'],
    ['H','ett','Tube without a collar','Secure the collar and compare the marking at the lips before and after transport.','airway.html#endotracheal-tube-checks'],
    ['H','ett-secure','Tube secured with a collar','Compare the marking at the lips before and after transport.','airway.html#tube-depth'],
    ['H','cric','Loose strap','A loose strap reduces airflow.','airway.html#surgical-airway'],
    ['H','cric-secure','Secured strap','Check that the stylet is out, the cuff is inflated and the strap is secure.','airway.html#surgical-airway'],
    ['H','mask','Non-Rebreather Mask','Supplies oxygen from a tank while the casualty breathes on their own.','breathing.html#nrb-mask'],
    ['H','capno','LP15 Capnograph','The capnograph appears on the face only when the mouth is clear of devices and there is no surgical airway.','monitors.html#lifepak'],
    ['H','lozenge','Fentanyl lozenge','An awake casualty absorbs fentanyl through the cheek for pain relief.','medications.html#d-fentanyl-lozenge'],
    ['H','ej','External jugular IV','The EJ accepts a 14G and stays open under a limb tourniquet.','access.html#ej-access'],
    ['T','seal','Chest seal','Covers a hole in the chest wall to stop air entering through the wound.','chest.html#chest-seal'],
    ['T','tube','Chest tube','Drains air and blood through an existing thoracostomy.','chest.html#chest-tube'],
    ['T','bruising','Chest bruising','Purple bruising can indicate blast lung, blood in the chest or internal bleeding in the torso.','chest.html#how-pneumothorax-improves'],
    ['T','pads','LP15 Pads','The pads connect the chest to the defibrillator.','monitors.html#lifepak'],
    ['T','fast','FAST1 IO','Provides access through the sternum at 162.5 mL/min. Limb tourniquets do not block it.','access.html#item-fast1'],
    ['T','zone3','AAJT-S · Zone 3','Blocks flow in both legs.','bleeding.html#item-aajt-s'],
    ['T','hpmk-prepped','HPMK-I · Prepared','Warming starts when you wrap the casualty.','warming.html#item-hpmk'],
    ['T','hpmk-exposed','HPMK-I · Chest exposed','The kit warms at 80% while the head, torso and left arm remain accessible.','warming.html#item-hpmk'],
    ['T','hpmk-wrapped','HPMK-I · Fully wrapped','The kit warms at full speed. Only the head remains accessible.','warming.html#item-hpmk'],
    ['AL','cat','Limb tourniquet','Stops bleeding below the tourniquet on an arm or leg.','bleeding.html#item-limb-tourniquet'],
    ['AL','junction-open','Junctional wound','An open wound at the armpit or groin needs separate treatment.','bleeding.html#junctional-haemorrhage-amp-aajt-s'],
    ['AL','junction-packed','[packed]','Apply a Pressure Bandage or Elastic Wrap over the packing.','bleeding.html#item-pack-and-dress'],
    ['AL','junction-wrapped','[Wrapped]','The dressing has stopped junctional bleeding.','bleeding.html#item-pack-and-dress'],
    ['AL','junction-xstat','[XStat]','Bleeding stops over 12s as the sponges expand.','bleeding.html#item-xstat-30'],
    ['A','axilla-r','AAJT-S · Right arm','Blocks flow in the right arm.','bleeding.html#item-aajt-s'],
    ['A','axilla-l','AAJT-S · Left arm','Blocks flow in the left arm.','bleeding.html#item-aajt-s'],
    ['L','inguinal','AAJT-S · Inguinal','Blocks flow in the selected leg.','bleeding.html#item-aajt-s'],
    ['AL','fracture','Fracture','A red bone marks a fracture when Show Fracture is on.','descriptors.html#fracture-inspection'],
    ['AL','splint','SAM Splint','A blue bone marks a splinted limb.','descriptors.html#fracture-inspection'],
    ['A','ox','Pulse oximeter','Displays pulse rate and oxygen saturation on the selected limb.','monitors.html#pulse-oximeter'],
    ['A','cuff','Pressure Cuff','Measures blood pressure on a limb.','monitors.html#bp-cuff'],
    ['A','lp-ox','LP15 Pulse Oximeter','Displays pulse rate and oxygen saturation on the selected limb.','monitors.html#lifepak'],
    ['A','lp-cuff','LP15 Pressure Cuff','Measures blood pressure on a limb.','monitors.html#lifepak'],
    ['A','iv-arm','Arm IV','Each green catheter marks a separate access site.','access.html#item-arm-iv'],
    ['L','iv-leg','Leg IV','Each green catheter marks a separate access site.','access.html#item-leg-iv'],
    ['AL','io','EZ-IO','Provides access through the upper arm or shin at 137.5 mL/min before modifiers.','access.html#item-ez-io'],
    ['AL','im','Intramuscular injection','In IM mode, blue highlights the limbs you can select.','infusions.html#body-map'],
    ['AL','syringe','Injection site','Green marks an IV or IO site.','infusions.html#body-map'],
    ['AL','flush','Saline flush','Yellow marks a dose waiting for a flush.','infusions.html#body-map'],
    ['AL','selected','Selected site','A white outline marks the selected site.','drip.html#choose-fluids'],
    ['AL','hover','Site under the pointer','A pale green outline follows the pointer.','drip.html#choose-fluids'],
    ['AL','bag','Primary bag','The line connects each bag label to its IV or IO site.','drip.html#choose-fluids'],
    ['AL','secondary','Secondary bag','The primary bag pauses until the secondary bag empties.','iv-sets.html#piggyback'],
    ['HTAL','bleeding','Open wounds','Yellow turns red as bleeding increases.','clotting.html#read-the-wound-list'],
    ['HTAL','damage','Tissue damage','When open wounds stop bleeding, darker blue indicates more damage.','menu.html#body-map-key'],
    ['HTAL','outline','Selected body part','A white outline marks the selected body part.','menu.html#body-map-key']
  ];
  const root = document.querySelector('.map-reference');
  if (!root) return;
  const focus = /*MAP_FOCUS*/{};
  const parts = root.querySelector('.map-parts');
  const list = root.querySelector('.map-markers');
  const picture = root.querySelector('.map-body img');
  const count = root.querySelector('.map-position');
  const title = root.querySelector('.map-detail strong');
  const note = root.querySelector('.map-detail > span');
  const link = root.querySelector('.map-detail a');
  const zoom = root.querySelector('.map-zoom');
  const text = key => WikiLanguage.text(key);
  const marked = new Map(marks.map(row => [row[1],row]));
  const junction = {'junction-open':'junctionalwound','junction-packed':'junctionalwound_packed',
    'junction-wrapped':'junctionalwrap','junction-xstat':'junctionalwound_xstat'};
  const saved = 'acme.map.reference';
  let region = 'H', selected;
  try {
    const [part,key] = JSON.parse(sessionStorage.getItem(saved));
    if (Object.hasOwn(regions,part) && marked.get(key)?.[0].includes(part)) {
      region = part;
      selected = key;
    }
  } catch {}
  const button = (parent,key,value) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset[key] = value;
    parent.append(el);
    return el;
  };
  for (const part of Object.keys(regions)) button(parts,'region',part);
  for (const [,key] of marks) {
    const row = button(list,'marker',key);
    const art = document.createElement('span');
    const icon = new Image();
    icon.alt = '';
    icon.loading = 'lazy';
    icon.decoding = 'async';
    icon.src = junction[key] ? 'img/mod/'+junction[key]+'_rightarm_ca.png' : 'img/map/'+key+'.png';
    art.append(icon);
    row.append(art, document.createElement('span'));
  }

  function show(key) {
    selected = key;
    const [, , label, meaning, href] = marked.get(key);
    const name = exact.has(label) ? label : text(label);
    const prefix = key.startsWith('cric') ? text('Surgical airway') : key.startsWith('ett') ? 'ETT' : '';
    // Keep manufacturer model names intact just as they appear in inventory.
    title.translate = !/^(?:AAJT-S|HPMK-I|FAST1|EZ-IO)/.test(label);
    title.textContent = prefix ? prefix+' · '+name : name;
    note.textContent = text(meaning);
    note.translate = true;
    WikiAbbreviations.apply(title.parentElement,WikiLanguage.current,text,(node,shown)=>node.data=shown);
    const visible = [...list.children].filter(row => !row.hidden);
    count.textContent = (1+visible.findIndex(row=>row.dataset.marker === key))+' / '+visible.length;
    link.href = href;
    link.textContent = text('Open guide');
    picture.alt = title.textContent;
    picture.src = 'img/map/'+key+'.webp';
    if (focus[key]) picture.dataset.focus = focus[key].join(' ');
    else delete picture.dataset.focus;
    for (const row of list.children) row.setAttribute('aria-pressed',row.dataset.marker === key);
    try { sessionStorage.setItem(saved,JSON.stringify([region,key])); } catch {}
  }
  function choose(part, key) {
    region = part;
    for (const el of parts.children) el.setAttribute('aria-pressed',part === el.dataset.region);
    for (const zone of root.querySelectorAll('[data-zone]')) zone.classList.toggle('current',zone.dataset.zone === part);
    for (const row of list.children) {
      const [areas] = marked.get(row.dataset.marker);
      row.hidden = !areas.includes(part);
      if (junction[row.dataset.marker]) {
        row.querySelector('img').src = 'img/mod/'+junction[row.dataset.marker]+(part === 'A' ? '_rightarm_ca.png' : '_leftleg_ca.png');
      }
    }
    const next = key || list.querySelector('button:not([hidden])').dataset.marker;
    show(next);
    // Keep the selected row in view without moving the guide.
    centerRow();
  }
  function centerRow() {
    const row = list.querySelector('[aria-pressed=true]');
    if (row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight)/2;
  }
  function translate() {
    for (const el of parts.children) el.textContent = text(regions[el.dataset.region]);
    for (const row of list.children) {
      const label = marked.get(row.dataset.marker)[2];
      row.lastChild.textContent = exact.has(label) ? label : text(label);
    }
    zoom.querySelector('span').textContent = text('Click to zoom');
    choose(region,selected);
  }

  root.addEventListener('click',event => {
    const hit = event.target.closest('[data-region],[data-zone],[data-marker],.map-zoom');
    if (!hit) return;
    const {region:part,zone,marker} = hit.dataset;
    if (part || zone) choose(part || zone);
    else if (marker) show(marker);
    else picture.click();
  });
  // Only cycle within the focused group. Other keys still belong to the reader.
  root.addEventListener('keydown',event => {
    const row = event.target.closest('[data-region],[data-marker]');
    if (!row || event.ctrlKey || event.altKey || event.metaKey) return;
    const rows = [...row.parentNode.querySelectorAll('button:not([hidden])')];
    const dir = row.parentNode === parts && getComputedStyle(parts).direction === 'rtl' ? -1 : 1;
    const step = {ArrowUp:-1,ArrowDown:1,ArrowLeft:-dir,ArrowRight:dir}[event.key];
    if (!step && !['Home','End'].includes(event.key)) return;
    event.stopPropagation();
    event.preventDefault();
    const next = step ? rows[(rows.indexOf(row)+step+rows.length)%rows.length] :
      rows[event.key === 'End' ? rows.length-1 : 0];
    next.focus();
    next.click();
  });
  // The reader can restore this guide while its section is still hidden.
  new ResizeObserver(centerRow).observe(list);
  listen(window,'wiki-language-change',translate);
  translate();
})();
