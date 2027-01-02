/* Rank the subject across guides, then choose the relevant fact inside it.
   Reuse the inverted index across article changes and never send a query out. */
const GuideAnswers = (() => {
  'use strict';
  const catalog = new Map(IDX.map(r => [r.f+'#'+r.a,r]));
  const aliases = new Map();
  const posting = new Map();
  const tables = new Map();
  let prepared = false;
  const key = s => s.toLowerCase().normalize('NFKC').replace(/[?¿؟!.,'’]/g,'').trim().replace(/\s+/g,' ');
  // Exact stock and option names retain blood group signs and variant sizes.
  // An option called "Seal Thoracostomy" must not match the shorter setting.
  const itemNames=new Map(), options=new Map(), headings=new Map();
  const literal=text=>key(text).replace(/\b(ab|a|b|o) ?([+-])(?= |$)/g,
    (_,group,sign)=>group+(sign==='-'?' negative':' positive')).replace(/[-:()]/g,' ').replace(/\s+/g,' ').trim();
  for (const r of IDX) {
    const title=literal(r.h);
    if (!title) continue;
    if (r.f==='items.html' && r.a) {
      itemNames.set(title,r);
      for (const part of r.h.split(/[()]/).map(literal)) {
        if (part.length>=3 && !itemNames.has(part)) itemNames.set(part,r);
      }
    } else if (r.a.startsWith('opt-')) {
      options.set(title,r);
    } else if (r.a && !r.a.startsWith('stats-') && r.f!=='settings.html' && r.f!=='infusions.html') {
      if (!headings.has(title) || r.f==='medications.html') headings.set(title,r);
    }
  }
  for (const r of IDX) {
    if (!r.a.startsWith('item-') || r.f==='items.html') continue;
    for (const part of r.h.split(/[()]/).map(literal)) {
      if (part.length>=3 && !headings.has(part)) headings.set(part,r);
    }
  }
  function equipment(text) {
    const name=literal(text).replace(/^(?:an? |the )/,'');
    const aliases={'aajt':'aajt s','hpmk':'hpmk i','warming blanket':'hpmk i',
      'tq':'tourniquet','cat tourniquet':'tourniquet','bvm':'bag valve mask','saline':'normal saline',
      'blood':'stored whole blood','plasmalyte':'plasmalyte a','bandage':'pressure bandage','wrap':'elastic wrap'};
    return itemNames.get(aliases[name]||name);
  }
  function named(q) {
    if (q.types.includes('setting')) {
      const title=literal(q.typed);
      const option=title.replace(/^(?:what is |whats |show |find )?(?:the )?(?:default )?(?:setting |option |value )?(?:for )?/,'');
      if (options.has(option)) return options.get(option);
      let longest='';
      for (const name of options.keys()) {
        if (name.length>longest.length && (' '+title+' ').includes(' '+name+' ')) longest=name;
      }
      if (longest.length>4) return options.get(longest);
    }
    if (q.types.includes('weight') || q.types.includes('location')) {
      const title=literal(q.typed).replace(/^(?:where|how much|how heavy|how) (?:(?:can|do|does|is|are|would|could) )?(?:(?:i|we|you) )?/, '')
        .replace(/^(?:find|locate|get|buy|carry) /,'').replace(/^(?:an?|the|my) /,'').replace(/ weighs?$/,'');
      if (equipment(title)) return equipment(title);
    }
    const short=literal(q.typed).replace(/^(?:(?:what|why|when|how) (?:is|are|does|would|should|can|do) (?:i |we |you )?)?(?:(?:the )?(?:benefits?|advantages?|disadvantages?|drawbacks?|limitations?|limits?|risks?) of )?(?:using |use |choose |apply |applying )?(?:an? |the )?/,'')
      .replace(/ (?:do|help me|used for|good for)$/,'');
    if (q.types.some(t=>['limit','warning','purpose','effect','requirements'].includes(t)) && !q.types.includes('setting')) {
      const topic=headings.get(short);
      if (topic?.facts && topic.a.startsWith('item-') && !q.raw.startsWith('what does ')) return topic;
      const gear=equipment(short);
      if (gear && q.kind==='effect') return gear;
    }
    const subject=literal(q.typed).replace(/^(?:tell me about|explain|what is the purpose of|what is the point of|what are the advantages of|what does|what is) (?:an? |the )?/,'')
      .replace(/ (?:do|used for|good for)$/,'');
    if (subject && subject!==literal(q.typed)) {
      const topic = headings.get(subject);
      if (topic?.a.startsWith('d-') && topic.f==='medications.html') return topic;
      const gear = equipment(subject);
      if (gear && /^(?:what does|what is .* used for)/.test(q.raw)) return gear;
      return topic || gear;
    }
  }
  const field = new Map();
  const intents = {
    action:'shock|defibrillate|cardiovert|treat|treatment|what (?:should|do) i do',
    release:'release|remove|stop holding',
    cause:'cause|causes|reason|trigger|because|due to',
    conversion:'converts?|conversion|converted|turns? into|counts? as|retains?|how much.*counts',
    limit:'limits?|limitations?|restrict(?:ion)?s?|blocked|cannot|can t|prevent|rule out',
    warning:'danger(?:ous)?|warnings?|caution|risks?|disadvantage|downside|drawbacks?|side effects?|go wrong|too much|worse|avoid',
    interaction:'interact(?:ions?|s)?|together|combine|combined',
    confirmation:'confirm(?:ation)?|successful|success|verify|worked|check placement|in place|how (?:do|can) (?:i|you) (?:tell|know)',
    requirements:'required|requirements?|prerequisites?|before|when (?:can|do|should)|what (?:do|would) (?:i|we|you) need',
    weight:'weighs?|weight|heavy|mass units?',
    setting:'defaults?|server|options?|configure|settings?|enable|disable|multiplier|cba',
    location:'find|where|located|inventory|arsenal|stock|supplies|what tab|which menu',
    peak:'peak|kick in|takes? effect|onset|start working',
    duration:'duration|lasts?|how long|how (?:often|fast|quickly|soon)|minutes?|seconds?|timing|expire[sd]?|shelf life',
    infusion:'maintenance|infusions?|drip rate|continuous|clamp|infuse',
    dose:'doses?|dosage|dosing|how much|how many',
    push:'push|bolus',
    effect:'effect|what happens|effectiveness|how (?:does|do (?!i |we |you ))|affects?|what does .* do',
    purpose:'why|gain|benefits?|advantages?|point|special|useful|purpose|used for|good for|what (?:is|are).* for',
    how:'how|steps?|actions?|perform|do i|how to|procedure|controls?|which (?:key|button)|keybind',
    definition:'what (?:is|are)|explain|means?|define'
  };
  for (const [type,re] of Object.entries(intents)) field.set(type,new RegExp('\\b(?:'+re+')\\b'));
  const labels = {
    action:['Action','Treatment','Procedure'], release:['Release','Remove the tube'], cause:['Cause'], limit:['Limit','Restrictions','Disadvantage'], warning:['Disadvantage','Caution','Limit','Restrictions'],
    how:['Procedure','How it’s used','Action','Controls'], purpose:['Why it’s used','Advantage','Effect','Use','What it is'],
    effect:['Effect','How it’s used','Advantage','Why it’s used'], definition:['What it is','Use','Effect'],
    duration:['Timing','Duration'], requirements:['Requirements','Availability','Indication'],
    location:['Location','Procedure','Requirements'], conversion:['Conversion','Effect'], setting:['Default','Availability'],
    confirmation:['Confirmation','Reassess','Recheck'], interaction:['Interactions'], dose:['Dose'], peak:['Peak']
  };
  const fillers = new Set(('vs versus compared over change happens happening unique great difference between better could across '+
    'way reason exactly important questions common tell does understand find where long often point start each much many '+
    'actually possible get make right some recommended need needs people caused cause causes give allowed available go '+
    'things really used purpose supposed anything using kind which look like effective work usual special sure advantage '+
    'myself casualty player patient other another benefit disadvantages problems problem know see choose something '+
    'would should typical doing name called about try trying limit limits uses exactly explain give help happening '+
    'might also still there being anyone teammate during setting settings benefit controls control rather already sure '+
    'somebody seems enough person get give effects side purpose disadvantage does want last help gives able anymore ' +
    'ago time every advantages limitations default tool simplest exact amount acme them their then him her now my would can should may').split(' '));
  const equivalents = {
    pupils:'pupil',bigger:'larger',packed:'pack',packing:'pack',converting:'convert',reopened:'reopen',reopening:'reopen',provider:'medic',providers:'medic',medics:'medic',person:'medic',
    blasts:'blast',second:'repeated',repeatedly:'repeated',shocks:'shock',shockable:'shock',
    steth:'stethoscope',sedated:'sedation',infiltrated:'infiltration',sats:'spo2',
    falling:'drop',falls:'drop',dropped:'drop',dropping:'drop',drops:'drop',slows:'slow',slower:'slow',
    fails:'fail',failed:'fail',failing:'fail',failure:'fail',stops:'stop',stopped:'stop',stopping:'stop',block:'stop',blocks:'stop',blocking:'stop',
    removed:'remove',removing:'remove',release:'remove',taking:'take',works:'work',lasting:'last',
    abdomen:'abdominal',limbs:'limb',arms:'arm',legs:'leg',hands:'hand',wounded:'wound',
    torso:'chest',bodymap:'map',dressings:'dressing',bandages:'bandage',clots:'clot',clotting:'clot',clotted:'clot',
    vent:'ventway',ventilator:'ventway',sparrow:'ventway',alarms:'alarm',monitors:'monitor',batteries:'battery',
    cuffed:'cuff',tubes:'tube',intubation:'intubate',intubated:'intubate',breathing:'breath',breathes:'breath',
    seals:'seal',shocking:'shock',shocked:'shock',vitals:'vital',rhythms:'rhythm',veins:'vein',
    filters:'filter',vehicles:'vehicle',injuries:'injury',aircraft:'flight',flying:'flight',flies:'flight',
    warming:'warm',temperature:'temp',oxygenation:'oxygen',stamina:'fatigue',symptoms:'sign',
    amounts:'amount',converts:'convert',conversion:'convert',converted:'convert',changes:'adjust',
    syringes:'syringe',infused:'infusion',flushing:'flush',flushed:'flush',pushed:'push',masks:'mask',
    adrenaline:'epinephrine',noradrenaline:'norepinephrine',paracetamol:'acetaminophen',tq:'tourniquet',
    'won':'not',cannot:'not',wont:'not',cant:'not',no:'not',without:'not',never:'not',wrong:'problem'
  };
  function canonical(phrase) {
    return phrase.replace(/\b(?:acme|going to|in the mod|in game|game|has|have|had|being|while|still|as|so|that|they|their|them|someone|myself)\b/g,' ')
      .replace(/\s+/g,' ')
      .replace(/\b(?:5th|fifth) (?:ics|intercostal(?: space)?|rib space)\b/g,'fifth rib space')
      .replace(/\b(?:truck|car|ambulance|hmmwv)\b/g,'vehicle')
      .replace(/\b(?:get rid of|remove the|clear out|clean|clear) (?:the )?gas\b/g,'contaminated')
      .replace(/\b(?:spo2|oxygen saturation|o2 sats?|oxygen) (?:has |is )?(?:low|lower|falling|dropping|dropped|drops|worse|fall|goes down)\b/g,'low oxygen')
      .replace(/\b(?:position|raise|elevate|lift) (?:the )?(?:casualty |patient )?(?:for (?:a )?head injury|head)\b/g,'raise head tbi')
      .replace(/\b(?:gone bad|goes bad|spoiled|expired)\b/g,'spoilage')
      .replace(/\b(?:warming (?:fluids?|blood|bags?)|fluid warmer|blood warmer|portable warmer)\b/g,'lifewarmer')
      .replace(/\b(?:warming blanket|space blanket|thermal blanket)\b/g,'hpmk')
      .replace(/\b(?:direct )?pressure (?:can i hold )?on (?:the )?(chest|torso|limb|arm|leg)\b/g,'direct pressure $1')
      .replace(/\b(?:non reactive|not reacting|unresponsive pupils)\b/g,'unreactive')
      .replace(/\b(?:tbi|head injury) position\b/g,'raise head tbi')
      .replace(/\b(?:chest|torso) compression(?:s)?\b/g,'cpr')
      .replace(/\b(?:getting less oxygen|low oxygen|oxygen (?:levels? )?drop|spo2 drop(?:ped)?)\b/g,'low oxygen')
      .replace(/\b(?:mid flight|during (?:the |my )?flight|while flying|in flight|on a flight)\b/g,'altitude')
      .replace(/\b(?:positioning|position) (?:someone |them |a casualty |a patient )?for (?:a )?tbi\b/g,'raise head tbi')
      .replace(/\b(?:chest|torso) pressure\b/g,'direct pressure chest')
      .replace(/\bpressure on (?:a |the )?(chest|torso|limb|arm|leg)\b/g,'direct pressure $1')
      .replace(/\b(?:switch over to|hand off to|change to) (?:another |the next )?(?:person|medic|player)\b/g,'switch providers')
      .replace(/\b(?:getting|being) pulled (?:off|out)\b/g,'snag')
      .replace(/\bturns? off\b/g,'turn off')
      .replace(/\b(?:cannot hear|not hear|hear nothing in|absent breath sounds on)\b/g,'quiet')
      .replace(/\b(?:blood loss|losing (?:a lot of |too much |some )?blood|lost (?:a lot of |too much |some )?blood)\b/g,'blood loss')
      .replace(/\b(?:turning off|switched off|switches it off|shuts off|turns off)\b/g,'turn off')
      .replace(/\b(?:set up|put in|start an|perform an) (?:an? )?iv\b/g,'place iv')
      .replace(/\b(?:turning|going|gone) bad\b/g,'expired')
      .replace(/\b(?:run|mix|prepare) (?:an? )?/g,'prepare ')
      .replace(/\b(?:bag valve mask|ambu bag|bagging)\b/g,'bvm')
      .replace(/\b(?:oxygen saturation|o2 sat|pulse ox reading)\b/g,'spo2')
      .replace(/\b(?:blood pressure)\b/g,'bp')
      .replace(/\bheart rate\b/g,'hr')
      .replace(/\b(?:end tidal (?:carbon dioxide|co2))\b/g,'etco2')
      .replace(/\bhead injury\b/g,'tbi').replace(/\b(?:air evacuation|in the air|in air)\b/g,'flight')
      .replace(/\b(?:turn on|power up|power on|switch on)\b/g,'startup')
      .replace(/\b(?:run out|runs out|running out)\b/g,'empty');
  }
  function tokens(text, helpers) {
    return [...new Set(helpers.concepts(canonical(helpers.rephrase(helpers.normalize(text))))
      .filter(w=>!fillers.has(w)).map(w=>equivalents[w] || w))];
  }
  function sourceText([label,template,...slots]) {
    return label+' '+template.replace(/\[(\d+)\]/g,(_,n)=>slots[n-1]||'');
  }
  function prepare(h) {
    if (prepared) return;
    for (const r of IDX) {
      const heading=tokens(r.h,h);
      const subject=new Set(heading);
      const context=tokens((r.parent||'')+' '+r.p,h);
      const entry={r,subject,context,parts:[],phrases:[]};
      tables.set(r,entry);
      function add(words, list) {
        if (!words.length) return;
        if (list) list.push(words);
        for (const w of words) {
          if (!posting.has(w)) posting.set(w,new Set());
          posting.get(w).add(entry);
        }
      }
      add(heading);
      for (const [query,index] of r.queries||[]) {
        const words=tokens(query,h);
        add(words);
        if (words.length) entry.phrases.push({words,index});
      }
      for (const phrase of r.phrases||[]) {
        const words=tokens(phrase,h);
        add(words);
        if (words.length) entry.phrases.push({words});
      }
      for (const fact of r.facts||[]) add(tokens(sourceText(fact),h),entry.parts);
      for (const line of r.answers?.purpose||[]) add(tokens(line,h),entry.parts);
    }
    prepared=true;
  }
  const weight=w=>1+Math.log(1+IDX.length/(posting.get(w)?.size||1))*.48;
  function overlap(words,wanted) {
    let n=0;
    for (const w of words) if (wanted.has(w)) n+=wanted.get(w);
    return n;
  }
  // "Where do I apply it" asks for a procedure. "Where do I find
  // it" asks for the inventory location.
  const placement=raw=>/\bwhere (?:(?:do|does|should|can|would|could|must) (?:i|we|you) |to )?(?:insert|attach|place|put|apply|position|stick)\b/.test(raw);
  function question(raw,typed,h) {
    const types=[];
    for (const [type,re] of field) if (re.test(raw)) types.push(type);
    if (placement(raw)) {
      types.splice(types.indexOf('location'),1);
      if (!types.includes('how')) types.push('how');
    }
    const wanted=tokens(raw,h);
    let kind=types[0] || '';
    if (/\b(?:not working|(?:won t|doesn t|will not|does not)(?: \w+){0,7} work|not reading|can t get|no reading|not showing)\b/.test(raw)) kind='limit';
    if (types.includes('duration') && /\bhow (?:long|often|soon)\b/.test(raw)) kind='duration';
    if (/\b(?:turn off|turning off|switch off)\b/.test(raw)) kind='cause';
    if (/\b(?:place|put|use)\b/.test(raw) && types.includes('how') && kind==='location') kind='how';
    return {raw,typed,wanted,kind,types};
  }
  function lookup(q,h) {
    prepare(h);
    if (!q.wanted.length || q.wanted.length>24) return [];
    const candidates=new Set(), wanted=new Map();
    for (let word of q.wanted) {
      if (!posting.has(word) && word.length>=5) {
        const matches=[];
        for (const w of posting.keys()) {
          if (WikiMatch.near(word,w)) matches.push(w);
          if (matches.length>1) break;
        }
        if (matches.length===1) word=matches[0];
      }
      if (!posting.has(word)) continue;
      wanted.set(word,weight(word));
      for (const e of posting.get(word)) candidates.add(e);
    }
    if (!wanted.size || wanted.size<q.wanted.length*.55) return [];
    const hits=[], total=[...wanted.values()].reduce((s,v)=>s+v,0);
    for (const e of candidates) {
      const {r,subject,context,phrases,parts}=e;
      const setting=r.f==='settings.html', gear=r.f==='items.html';
      if (setting && !q.types.includes('setting') && !/\b(?:configure|adjust|change)\b/.test(q.raw) && !q.raw.includes(h.normalize(r.h))) continue;
      if (r.a.startsWith('infusion-') && !q.types.includes('infusion')) continue;
      const topic=overlap(subject,wanted);
      const phrase=phrases.reduce((best,{words:row})=>{
        if (row.includes('not')!==wanted.has('not')) return best;
        const shared=overlap(row,wanted);
        return Math.max(best, shared/total*(.76+.24*wanted.size/Math.max(row.length,wanted.size)));
      },0);
      const remaining=new Map([...wanted].filter(([w])=>!subject.has(w)));
      const shared=overlap(context,remaining);
      const evidence=remaining.size ? parts.reduce((best,part)=>Math.max(best,overlap(part,remaining)),0) : 0;
      const fraction=Math.min(1,(topic+Math.max(shared,evidence))/total);
      // A specific multiword heading can survive a trailing qualifier.
      const namedTopic=subject.size>1 && [...subject].every(w=>wanted.has(w));
      if (!namedTopic && fraction<.57 && phrase<.57) continue;
      const precision=topic/Math.max(1,subject.size);
      let s=Math.max(phrase*183, fraction*105+topic/total*50+precision*7+Math.min(12,shared*2));
      if (namedTopic) s+=42;
      if (topic && evidence) s+=10;
      if (r.f==='infusions.html' && r.a.startsWith('part-') && !topic && !phrase) s-=36;
      if (topic===total && subject.size<=wanted.size+1) s+=14;
      if (topic && shared) s+=12;
      if (r.f==='quick-reference.html' && !/\b(chart|print|sheet)\b/.test(q.raw)) s-=50;
      if (q.raw.includes('zeus') && r.f==='zeus.html') s+=35;
      if (topic && r.f==='circulation.html' && q.kind==='action') s+=31;
      if (topic && q.kind==='purpose' && r.f==='physics.html') s+=10;
      if (!r.a) s-=12;
      if (r.a.startsWith('stats-')) s-=24;
      if (gear) s+=q.kind==='location'||q.kind==='weight'?25:-23;
      if (setting) s+=15;
      if (r.f==='troubleshooting.html' && (wanted.has('not')||wanted.has('fail'))) s+=14;
      if (r.f==='medications.html' && r.a.startsWith('d-') && topic) s+=10;
      if (s>=83) hits.push({r,s:q.types.length || /[?？؟]/.test(q.typed) ? Math.min(215,s) : Math.min(s,72)});
    }
    return hits;
  }

  function translate(s) {
    const local=WikiLanguage.text(s);
    if (local!==s || !/[·|>]/.test(s)) return local;
    return s.split(/( [·|>] )/).map(x=>x.length>3?WikiLanguage.text(x):x).join('');
  }
  function line([label,text,...values]) {
    const result=translate(text).replace(/\[(\d+)\]/g,(whole,i)=>values[i-1]?translate(values[i-1]):whole);
    if (!label || label==='Photo' || Object.values(labels).some(list=>list.includes(label))) return result;
    return translate(label)+' · '+result;
  }
  function bestFact(r,q,h) {
    if (!r.facts?.length) return;
    const subject=new Set(tokens(r.h,h));
    const wanted=new Set(q.wanted.filter(w=>!subject.has(w)));
    // Remember the passage that made a paraphrase relevant. Never transfer a
    // negative answer to its opposite or use a weak match as a direct answer.
    let target=passage(q.typed);
    let confidence=target?.r===r && target.index!==undefined ? 1 : .7;
    if (confidence<1) {
      const queryWords=new Set(q.wanted);
      for (const {words,index} of tables.get(r)?.phrases||[]) {
        if (index===undefined || queryWords.has('not')!==words.includes('not')) continue;
        const same=words.filter(w=>queryWords.has(w)).length;
        const score=2*same/(words.length+queryWords.size);
        if (same>=2 && score>confidence) {
          confidence=score;
          target={r,index};
        }
      }
    }
    if (target?.r===r && target.index!==undefined) {
      const row=r.facts[target.index], next=r.facts[target.index+1];
      if (row[0]==='Hand over CPR' && next?.[0]===row[0]) return [line(row),line(['',...next.slice(1)])];
      if (r.a==='cold-chain' && target.index>0 && target.index<7) return [line(r.facts[0]),line(row)];
      return [line(row)];
    }
    const ranked=r.facts.map((fact,i)=>{
      const label=fact[0], text=sourceText(fact);
      const words=tokens(text,h);
      let s=-Math.min(i,25)*.28;
      for (const w of words) if (wanted.has(w)) s+=w==='not'?3:10;
      for (const w of tokens(label,h)) if (wanted.has(w)) s+=7;
      const level=labels[q.kind]?.indexOf(label)??-1;
      if (level>=0) s+=18-level*2;
      if (q.kind==='purpose' && label==='Restrictions') s-=8;
      if (q.kind==='purpose' && label==='Advantage') s+=9;
      if (q.kind==='action' && label==='Action') s+=14;
      if (q.kind==='how' && label==='Requirements' && !r.facts.some(f=>f[0]==='Procedure')) s+=10;
      if (q.kind==='definition' && !label && i===0) s+=6;
      if (label==='Photo' && /wave height is relative/i.test(text)) s-=22;
      if (label==='Photo'||label==='Equipment') s-=8;
      if (q.kind==='cause' || q.kind==='purpose' && /\bwhy\b/.test(q.raw)) {
        if (label==='Cause' || /\b(?:because|prevents?|causes?|stops?|blocks?|triggers?)\b/i.test(text)) s+=6;
      }
      if (q.kind==='duration' && /\b\d+(?:\.\d+)?\s?(?:s|sec|seconds?|mins?|minutes?|h|hours?|days?|weeks?)\b/i.test(text)) s+=13;
      if (q.kind==='confirmation' && /\b(?:check|look|confirm|appears)\b/i.test(text)) s+=4;
      if (q.kind==='location' && text.includes('>')) s+=8;
      if (/\b(?:key|keybind|click|button|mouse)\b/.test(q.raw) && /\b(?:LMB|MMB|RMB|click|scroll|press|hold)\b/i.test(text)) s+=9;
      if (text.length>260) s-=3;
      return {fact,i,s};
    }).sort((a,b)=>b.s-a.s);
    const {fact,i}=ranked[0];
    const first=line(fact);
    if (r.a==='cold-chain' && i>0 && i<7) return [line(r.facts[0]),first];
    const next=r.facts[i+1];
    if (next && next[0]===fact[0] && ['Procedure','Action','Limit','Disadvantage'].includes(fact[0])
        && first.length+line(next).length<=175) return [first,line(next)];
    return [first];
  }
  function answer(url,q,h) {
    const href=url.replace(/\?practice=1/,'');
    const [left,right]=href.split('+');
    const r=catalog.get(left) || catalog.get(left+'#') || catalog.get(left.split('#')[0]+'#');
    if (!r) return;
    if (r.facts && passage(q.typed)?.index!==undefined) return bestFact(r,q,h);
    if (right) {
      const other=catalog.get(r.f+'#'+right);
      const pair=r.pairs?.[right] || other?.pairs?.[r.a];
      if (pair) return pair.map(translate);
      if (other?.answers?.purpose && r.answers?.purpose) {
        return [r,other].map(card=>translate(card.h)+' · '+translate(card.answers.purpose[0]));
      }
    }
    if (r.a==='choose-the-treatment-path' && /\b(?:shock|shocks|shocked|shockable|nonshockable|defibrillation|defibrillated?|defibrillating)\b/.test(q.raw)) {
      const label=/\b(?:non ?shockable|not|don t|doesn t|shouldn t|no|never|avoid|cannot|can t|without)\b/.test(q.raw) ? 'Nonshockable arrest' : 'Shockable arrest';
      const rhythm=r.facts.filter(row=>row[0]===label+' · Rhythms');
      if (rhythm.length) return [translate(label),...rhythm.map(([,text])=>translate(text))];
    }
    const data=r.answers;
    if (data) {
      if (r.f==='items.html' && q.types.includes('weight') && data.weight) {
        const size=q.raw.match(/\b(\d+) ?ml\b/);
        const match=size && data.weight[0].split(' · ').find(s=>s.toLowerCase().startsWith(size[1]+'ml '));
        return [match||data.weight[0]];
      }
      if (r.f==='settings.html' && q.types.includes('location') && data.location) return data.location.map(translate);
      if (data.infusion && data.purpose && /\b(?:what does .* do|what is .* for|point|benefits?|purpose)\b/.test(q.raw)) return data.purpose.map(translate);
      if (data.dose && q.types.includes('dose') && data.dose.length>1) {
        const name=tokens(r.h,h);
        const matching=data.dose.filter(dose=>tokens(dose.split(' · ')[0],h).some(w=>!name.includes(w) && q.wanted.includes(w)));
        if (matching.length===1) return matching.map(translate);
      }
      if (data.how && /\b(?:prepare|mix|preparing|recipe|dilute|dilution)\b/.test(q.raw)) return data.how.map(translate);
      const type=q.types.find(t=>data[t]);
      if (type) return data[type].map(translate);
      if (!r.facts || !q.kind || data.purpose && !r.facts.some(f=>labels[q.kind]?.includes(f[0]))) {
        const primary=data.purpose || data.effect || data.how || data.location || Object.values(data)[0];
        if (primary) return primary.map(translate);
      }
    }
    return bestFact(r,q,h);
  }
  for (const r of IDX) for (const [phrase,index] of r.queries||[]) aliases.set(key(phrase),{r,index});
  // A standalone oximeter, a LifePak and a Tempus use different menu sites.
  // Only route placement questions here. Faults and inventory have their own answers.
  const maps = new Map(IDX.filter(row=>row.a.endsWith('-sensors') || row.a.endsWith('-sites')).map(row=>[row.a,row]));
  function passage(text) {
    const query = key(text), direct = aliases.get(query);
    if (direct || !/\b(where|which arm|what arm|body part|attach|placement|place|put|connect|goes on)\b/.test(query) ||
        /\b(no|not|cant|cannot|wont|fail(?:ed|s)?|doesnt|why|remove|disconnect|missing|lost|error|inventory|arsenal|alarms?|settings?)\b/.test(query)) return direct;
    const lp = /\b(life\s*pak(?:\s*15)?|lp\s*15)\b/.test(query);
    const tempus = /\btempus\b/.test(query);
    if (lp && tempus) return;
    const map = maps.get(lp ? 'lifepak-sensors' : tempus ? 'tempus-sensors' : 'spot-sites');
    if (!map?.facts) return;
    let feature = '';
    if (lp || tempus) {
      if (/\b(pulse ox(?:imeter)?|oximeter|spo2|sats?|saturation|cuff|bp|blood pressure|nibp)\b/.test(query)) feature = 'cuff';
      else if (/\b(etco2|co2|capnography?)\b/.test(query)) feature = lp ? 'capnograph' : 'etco2';
      else if (/\bpads?\b/.test(query)) feature = 'pads';
      else if (tempus && /\b(temp(?:erature)?|thermometer)\b/.test(query)) feature = 'temperature';
      else if (tempus && /\b(ecg|ekg|leads?|electrodes?)\b/.test(query)) feature = /\bls\b/.test(query) ? 'ls ecg' : 'pro ecg';
    } else if (/\bpulse\b/.test(query)) {
      feature = query.match(/\b(carotid|radial|femoral)\b/)?.[0];
    }
    if (!feature) return;
    const index = map.facts.findIndex(row=>key(sourceText(row)).includes(feature));
    if (index>=0) return {r:map,index};
  }
  return {answer,lookup,equipment,named,question,placement,factText:row=>line(['',...row.slice(1)]),exact:text=>passage(text)?.r};
})();
