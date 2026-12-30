// The scenarios are small decision trees, not a clinical simulator. Each
// transition changes the next available treatment, image and explanation.
(() => {
  if(view.slug!=='index') return;
  const practice=document.getElementById('practice');
  if(!practice)return;
  const tr=s=>WikiLanguage.text(s);
  const stories=[
    {
      title:'Junctional bleeding', href:'bleeding.html#junctional-haemorrhage-amp-aajt-s',
      steps:{
        start:['junction-open','The wound is above the arm tourniquet. Bleeding continues.',
          ['Apply Tourniquet','miss'],['Pack Wound (Combat Gauze)','packed']],
        miss:['junction-open','A limb tourniquet cannot stop bleeding above it.',['Pack Wound (Combat Gauze)','packed']],
        packed:['junction-packed','Packing cuts bleeding in half.',
          ['Dress Junctional Wound','done'],['Pack Wound (Combat Gauze)','blocked']],
        blocked:['junction-packed','Only open junctional wounds can be packed.',['Dress Junctional Wound','done']],
        done:['junction-wrapped','The dressing stops the bleeding.']
      }
    },
    {
      title:'Blood type compatibility',href:'fluids.html#blood-mismatch',
      steps:{
        start:['blood','The casualty is O-. Select a 500mL unit.',['Blood Bag O+ (500ml)','reaction'],['Blood Bag O- (500ml)','done']],
        reaction:['blood','ACME treats only the incompatible blood that enters circulation as saline.',
          ['Stop transfusion','stopped'],['Calcium chloride','continued']],
        continued:['blood','Calcium cannot prevent a hemolytic reaction.',['Stop transfusion','stopped']],
        stopped:['blood','That volume counts toward effective blood volume as it converts to blood at [1].',['Blood Bag O- (500ml)','done']],
        done:['blood','Compatible blood replaces red cells and counts in full toward effective blood volume immediately.']
      }
    },
    {
      title:'HPMK-I',href:'warming.html#hypothermia-amp-active-rewarming-hpmk',
      steps:{
        start:['hpmk-wrapped','Expose the left arm while keeping the casualty warm.',
          ['Partially Expose Chest','exposed'],['Unwrap HPMK','cold']],
        cold:['hpmk-prepped','Unwrapping stops warming.',['Wrap in HPMK','start']],
        exposed:['hpmk-exposed','The arm is accessible. Restore full warming after treatment.',
          ['Unwrap HPMK','cold'],['Cover Chest','done']],
        done:['hpmk-wrapped','The closed kit warms at 100% of its normal rate.']
      }
    }
  ];
  const box=document.createElement('details');
  box.className='case-study wiki-disclosure';
  box.translate=false;
  box.innerHTML='<summary></summary><div class="case-top"><select></select><button type="button"></button></div>'+
    '<div class="case-stage"><img alt="" width="576" height="1024"><div><p role="status" tabindex="-1"></p><div class="case-actions"></div></div></div>';
  practice.append(box);
  const el=s=>box.querySelector(s);
  const menu=el('select'), status=el('p'), actions=el('.case-actions'), art=el('img');
  let stage='start';
  let idx=0;
  function show(target,focus=false){
    stage=target;
    const story=stories[idx];
    let [key,prompt,...choices]=story.steps[stage];
    if(stage==='packed' && WikiField.enabled('hardcore-junctional'))prompt='Packing slows bleeding to 65% of the original rate.';
    art.src=key==='blood'?'img/items/bloodiv_ca.png':'img/map/'+key+'.webp';
    art.dataset.state=key;
    status.textContent=tr(prompt).replace('[1]','42mL/min');
    actions.replaceChildren();
    for(const [label,next] of choices){
      const pick=document.createElement('button');
      pick.type='button';
      pick.textContent=label==='Stop transfusion'?tr(label):label;
      pick.addEventListener('click',()=>show(next,true));
      actions.append(pick);
    }
    if (!choices.length){
      const finish=document.createElement('a');
      finish.href=story.href;
      finish.textContent=tr(story.title);
      actions.append(finish);
    }
    if(focus)status.focus({preventScroll:true});
  }
  function labels(){
    const label=tr('Casualty scenarios');
    el('summary').textContent=label;
    menu.setAttribute('aria-label',label);
    menu.replaceChildren(...stories.map((item,index)=>new Option(tr(item.title),index)));
    menu.value=String(idx);
    el('.case-top button').textContent=tr('Restart');
    if(box.open)show(stage);
  }
  menu.addEventListener('change',()=>{idx=menu.selectedIndex;show('start');});
  el('.case-top button').addEventListener('click',()=>show('start',true));
  box.addEventListener('toggle',()=>{if(box.open)show(stage);});
  listen(window,'wiki-language-change',labels);
  listen(window,'wiki-profile-change',()=>{if (box.open)show(stage);});
  if (new URL(location.href).searchParams.get('practice')==='1' && location.hash==='#practice') box.open=true;
  labels();
})();
