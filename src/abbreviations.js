/* One vocabulary per reading unit. Run on translated copy before the
   glossary splits sentences. Keep controls and menu paths verbatim. */
const WikiAbbreviations = (() => {
  'use strict';
  const english = /*ABBREVIATIONS*/{};
  const live = '.tp-note,#opt-text,#item-purpose,#item-other-purpose,[data-practice-label]';
  const scopes = '.sec,.drug,.gitem,details,[data-extra-stats],.print-pack,.print-sheet,' + live;
  const skip = [
    'script','style','svg','pre','code','nav','footer','iframe','input','select','textarea','output',
    'button:not(.gl)','kbd','[translate=no]','.notranslate','.source-note','.topic-anchor','.topic-group>h2',
    '.lesson-tail','#next-guide','.mobile-column-label','.print-entry','.reader-save','.game-action','.item-actions','.item-card','.item-name','.item-identity',
    '.item-places','.item-place','.item-switch','.item-section-head','.item-fan','.item-intro','.item-alternate',
    '.item-preview','.item-guide','.med-index','.dn','.dc','.med-dose','.med-route','.med-peak','.med-plateau','.med-label',
    '.med-picker','.med-search','.med-plot-name','.tp-device','.tp-tabs','.tp-name','.tp-bar','.tp-count',
    '.vw-display','.vw-device','.vw-panel','.tp-controls','#opt-targets','.option-guide',
    'label','legend','.chart-inspector','.rhythm-rate','.ref-results','.sk','.sv','.print-sheet','.gl[role=button]',
    '.page-settings th[scope=row]','.page-debug th','.equipment-name','.page-index'
  ].join(',');
  const synonyms = {
    'non rebreather mask':'NRB','non-rebreather mask':'NRB','nonrebreather mask':'NRB',
    'bag-valve-mask':'BVM','end-tidal carbon dioxide':'EtCO₂','exhaled tidal volume':'VTe',
    'exhaled volume':'VTe','delivered oxygen fraction':'FiO₂','fraction of inspired oxygen':'FiO₂',
    'oxygen saturation':'SpO₂','arterial pressure of carbon dioxide':'PaCO₂','non invasive blood pressure':'NIBP',
    'non-invasive blood pressure':'NIBP','positive end-expiratory pressure':'PEEP','above ground':'AGL',
    'end tidal CO₂':'EtCO₂','end tidal CO2':'EtCO₂','intravenous line':'IV','intraosseous line':'IO'
  };
  // Do not change everyday language into a device code, a route or a chemical symbol.
  const shortOnly = new Set(['O₂','TQ','AT','NAR','CaCl₂','NaCl','IN','INH','BUC','PO','AV','AI','AC',
    'PR','TPTX','PTX','HTX','BPM','NCD','HTS','GABA','NMDA','CAT','PERRL','PInsp',
    'AGL','ASL','SpHb','NRB','I:E','EJ']);
  const internal = new Set(['ACM','ACME','ACE','BPMbreath','IVline','IOline']);
  const singular = {IVs:'IV',OPAs:'OPA',NPAs:'NPA'};
  const literal = /^(?:(?:SIMV|CPAP|IMV) (?:VC|PC|PS)(?: PS| HF| \(CPR\))?|PO \/ IN \/ BUC|EZ[ -]IO|IV Start Kit|Blood and IV|PO|IN|BUC|Pressor MAP cap \(mmHg\)|NAR (?:SPEAR|BOA|HPMK|AAJT-S)\b.*|Tourniquet \(CAT\))$/;
  // Preserve complete localized labels and the Roman numeral in the
  // hemorrhage classification. Word order varies between languages.
  const exact = [
    'O2 SUPPLY','No cuff / NIBP failed','AED Distance Limit','Place IV','Pupils: PERRL.',
    'BVM ventilation visual cue','Watch during CPR and bagging','Severe hypoxia or class IV hemorrhage'
  ];
  const escape = text => text.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
  const cache = new Map();
  function vocabulary(code,textFor) {
    if (cache.has(code)) return cache.get(code);
    const pack = WikiPacks.abbreviations.get(code);
    const names = pack?.terms || Object.fromEntries(Object.entries(english).map(([k,v])=>[k,textFor(v)]));
    const en = WikiPacks.english(code);
    const shorts = new Map(), words = new Map();
    const fold = t => t.toLocaleLowerCase(code);
    for (const [key,value] of Object.entries(names)) {
      if (internal.has(key)) continue;
      shorts.set(key,key);
      if (key.includes('₂')) shorts.set(key.replace('₂','2'),key);
      if (!shortOnly.has(key) && value.length>2) words.set(fold(value),key);
    }
    if (en) for (const [name,key] of Object.entries(synonyms)) words.set(fold(name),key);
    if (code==='ar') words.set('تشبع الأكسجين','SpO₂');
    for (const [alias,key] of Object.entries({VTach:'VT',VFib:'VF',EKG:'ECG',...pack?.aliases})) {
      if (!shorts.has(alias)) shorts.set(alias,key);
    }
    const all = [...shorts.keys(),...words.keys()].sort((a,b)=>b.length-a.length).map(escape);
    // Latin abbreviations can touch a character or a particle in these languages.
    const letters = /^(?:zh|ja|ko|ar)/.test(code) ? '\\p{Script=Latin}\\p{Script=Cyrillic}\\d₂' : '\\p{L}\\p{N}';
    const pattern = new RegExp('(?<!['+letters+'_])('+all.join('|')+')(?!['+letters+'_])','giu');
    const verbatim = new Set([...exact,...exact.map(textFor)]);
    const terms = {en,names,fold,shorts,words,pattern,code,verbatim};
    cache.set(code,terms);
    return terms;
  }
  function scan(text,dict,vent) {
    const {en,fold,shorts,words,pattern} = dict;
    const matches = [];
    for (const match of text.matchAll(pattern)) {
      const token = match[0], start = match.index, end = start+token.length;
      const before = text.slice(0,start), rest = text.slice(end);
      const short = shorts.get(token);
      const key = short || words.get(fold(token));
      // Blood pressure support and ventilator pressure support differ.
      if (key==='PS' && !short && !vent) continue;
      if (key==='IV' && (/\b(?:class|grade|stage|type|level) $/i.test(before) ||
          before.endsWith('Blood and ') || before.endsWith('Prepared ') && /^ sets\b/.test(rest))) continue;
      if (key==='NIBP' && before.endsWith('Measure ')) continue;
      if (key==='TBI' && /^(?: affects vitals| progression threshold)/.test(rest)) continue;
      if (!key || /(?:EZ[ -]|FAST1 |ACM:)$/.test(before)) continue;
      if (short && (/^(?:SIMV|CPAP|IMV) (?:PC|PS|VC)/.test(text.slice(start)) ||
                    /(?:SIMV|IMV|CPAP|SIMV VC) $/.test(before))) continue;
      if (en && !short) {
        if (['oxygen saturation','exhaled volume','above ground'].includes(fold(token)) && !/^\s*\(/.test(rest)) continue;
        if (key==='BP' && /(?:systolic|diastolic|invasive) $/i.test(before)) continue;
        if (key==='DO₂' && /^ calculator/i.test(rest)) continue;
      }
      if (key==='IN') continue; // Inhaled in the exam menu, intranasal in the print key.
      const id = singular[key] || key;
      const previous = matches.at(-1);
      if (previous?.id===id && /^\s*[(（]\s*$/.test(text.slice(previous.end,start)) && /^[)）]/.test(rest)) {
        previous.end = end+1;
        previous.label = token;
        previous.pair = true;
        continue;
      }
      const pair = short && /[(（]$/.test(before) && /^[)）]/.test(rest);
      let name = key;
      if (key==='BPM' && vent) name='BPMbreath';
      if (en && short && (key==='IV'||key==='IO') &&
          /^(?:[.,;:]|$|\s+(?:is|was|loses|also|before|without|with|on|in|into|at|for|through|from|to|higher|above|below|but|or IO(?:$| but))\b)/i.test(rest) &&
          !/(?:\/\s*|(?:^|[^a-z])(?:via|by|give|push|mg|mcg|kg|g|mL|units) )$/i.test(before)) name=key+'line';
      matches.push({start,end,key,id,name,token,label:short ? token : key,pair,long:!short});
    }
    return matches;
  }
  const cap = (s,code) => s[0].toLocaleUpperCase(code)+s.slice(1);
  function format(node,seen,dict,vent) {
    const text = node.data;
    if (dict.verbatim.has(text.trim()) || literal.test(text.trim()) || /(?:^ACME: |\[HARDCORE\]|\[BETA\])/.test(text)) return text;
    if (text.includes(' > ') && !text.endsWith(' > ')) return text;
    if (text==='PERRL' && node.parentElement.matches('dt,b,strong')) return text;
    if (node.parentElement.matches('b,strong') &&
        /^(?:Enable CBRN|Clotting for AI|TBI progression threshold|IV Start Kit|(?:Neck|Left|Right) \(EJ\))$/.test(text)) return text;
    const {en,names,code} = dict;
    const matches = scan(text,dict,vent);
    if (!matches.length) return text;
    const parent = node.parentElement;
    const block = parent.closest('h1,h2,h3,h4,h5,p,li,td,th,dt,dd,figcaption,.med-use,.med-text,.gd,.tp-note,.table-value') || parent;
    const startOfLine = block.textContent.trimStart().startsWith(text.trimStart());
    const study = block.matches('h3') && block.closest('.sec')?.querySelector('.study-facts');
    let result = '', cursor = 0;
    for (const m of matches) {
      let prefix = text.slice(cursor,m.start);
      const rest = text.slice(m.end);
      const first = !seen.has(m.id);
      // Glossary entries often begin with a one sentence expansion.
      // When it is now the title, keep just the explanation underneath.
      if (m.long && !first && !m.start && parent.closest('.gd') &&
          parent.closest('.gitem')?.querySelector('.gt')?.textContent.endsWith('('+m.label+')')) {
        const definition = rest.match(/^(?: access)?\.(?:\s+|$)/);
        if (definition) {
          cursor=m.end+definition[0].length;
          continue;
        }
        if (en && rest.startsWith(', the ')) {
          result='The ';
          cursor=m.end+', the '.length;
          continue;
        }
      }
      const label = seen.get(m.id) || m.label;
      if (study && !m.pair) continue;
      if (first) seen.set(m.id,singular[m.key] || label);
      let replacement = singular[m.key] ? m.key : label;
      if (m.pair && (first || study)) {
        replacement = text.slice(m.start,m.end);
      } else if (first) {
        let full = m.long ? m.token : names[m.name];
        if (code==='de' && /\b(?:den|einen|einem) $/.test(prefix) && /er Tubus$/.test(full))
          full=full.replace(/er Tubus$/,'en Tubus');
        if (en && m.key==='BPM' && /\b1 $/.test(prefix) && !vent) full='beat per minute';
        if (en && m.key==='I:E' && rest.startsWith(' ratio')) m.end+=' ratio'.length;
        if (en && m.key==='PEEP' && /\bauto $/i.test(prefix)) {
          prefix=prefix.slice(0,-5);
          full='intrinsic '+full;
          m.label='auto PEEP';
        }
        if (m.key==='NRB' && en && !m.long && !/^ mask/i.test(rest)) full += ' mask';
        if ((startOfLine && !prefix.trim() && !cursor || /[.!?]\s+$/.test(prefix)) && full)
          full = cap(full,code);
        replacement = full+' ('+m.label+')';
      }
      if (code==='ko' && !first && /^[은이가을를와과]/.test(rest) && /[A-Z]$/.test(replacement)) {
        const particle = /[FLMNRSX]$/.test(replacement) ? {'는':'은','가':'이','를':'을','와':'과'} : {'은':'는','이':'가','을':'를','과':'와'};
        if (particle[rest[0]]) { replacement+=particle[rest[0]]; m.end++; }
      }
      if (en && /\b[Aa]n? $/.test(prefix)) {
        const useAn = /^(?:[A-Z]{2}|SpO)/.test(replacement) ? /^[AEFHILMNORSX]/.test(replacement) && !/^(?:MAP|ROSC|PERRL|FAST|SALAD|NAR)/.test(replacement) : /^[aeiou]/i.test(replacement);
        prefix=prefix.replace(/\b([Aa])n? $/,useAn?'$1n ':'$1 ');
      }
      result += prefix+replacement;
      cursor = m.end;
    }
    return result+text.slice(cursor);
  }
  function apply(root,code,textFor,set) {
    if (!root || root.matches('.page-index')) return;
    const dict = vocabulary(code,textFor);
    // The title and introduction lead straight into the first lesson.
    // A second lesson can be opened without ever visiting the first.
    const lead = new Map();
    const states = new Map([[root,lead],[root.querySelector('.sec'),lead]]);
    const vent = !!root.closest('.page-ventilator');
    for (const key of root.querySelectorAll('[data-terms]')) {
      const entries = key.dataset.terms.split(' ');
      const scope = key.closest(scopes);
      const known = new Map(entries.map(k=>[k,k]));
      states.set(scope,known);
      // The route key stays visible above the timing panel. Reuse only
      // those terms, leaving the rest of each disclosure independent.
      if (key.matches('.med-route-key')) {
        for (const panel of scope.querySelectorAll('.med-timing')) states.set(panel,new Map(known));
      }
      const labels = entries.map(k=>cap(dict.names[k],code)+' ('+k+')');
      if (key.matches('.print-terms')) {
        key.setAttribute('role','list');
        key.replaceChildren(...labels.map(label => {
          const item = document.createElement('span');
          item.setAttribute('role','listitem');
          item.textContent = label;
          return item;
        }));
      } else if (key.matches('.med-route-key') && entries.at(-1)==='IM' && scope.querySelector('.med-mode')) {
        // IM belongs to the single dose view. Keep the translated legend in sync.
        const im = document.createElement('span');
        im.className = 'med-route-im';
        im.textContent = ' · ' + labels.pop();
        key.replaceChildren(labels.join(' · '),im);
      } else if (key.textContent!==labels.join(' · ')) key.textContent=labels.join(' · ');
    }
    const walker = document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(node) {
        if (node.nodeType===3) return node.data.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;
        if (node.matches(skip) || node.hasAttribute('data-terms')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      }
    });
    for (let node; (node=walker.nextNode()); ) {
      const el = node.parentElement;
      const scope = el.closest(scopes) || root;
      if (!states.has(scope)) {
        // A fix immediately under a skill can reuse its already visible terms.
        // Never let words hidden in a disclosure suppress a later definition.
        const parent = scope.matches('details.skill-help:not([id])')
          ? scope.parentElement?.closest(scopes) : null;
        states.set(scope,new Map(states.get(parent)));
      }
      const seen = states.get(scope);
      const shown = format(node,seen,dict,vent);
      if (shown!==node.data) set(node,shown);
      if (el.matches('.gd li')) el.hidden = !el.textContent.trim();
    }
    // On phones the table header is visually hidden. Mirror its first
    // use into the first row's label and leave the other rows compact.
    for (const table of root.querySelectorAll('table:has(.mobile-column-label)')) {
      const first=table.tBodies[0]?.rows[0], head=table.tHead?.rows[0];
      if (!head || !first || first.cells.length!==head.cells.length) continue;
      for (const cell of first.cells) {
        const label=cell.querySelector(':scope > .mobile-column-label')?.firstChild;
        const title=head.cells[cell.cellIndex].textContent.trim();
        if (label?.nodeType===3 && title.includes('(') && label.data!==title) set(label,title);
      }
    }
    for (const note of root.querySelectorAll('.option-guide #opt-text')) apply(note,code,textFor,set);
    // In guide Next links use the same title as the destination, even
    // when the first occurrence belongs to that heading.
    for (const link of root.querySelectorAll('.lesson-tail > a[href^="#"]')) {
      const title = document.getElementById(link.hash.slice(1));
      const label = link.querySelector('strong')?.firstChild;
      if (title && label?.nodeType===3) set(label,title.textContent.trim());
    }
  }
  return {apply, live, english};
})();
