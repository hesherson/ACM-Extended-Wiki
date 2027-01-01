// Compare excerpts from the same local guide index that supplies search answers.
// Require two named subjects so a partial query never invents a comparison.
const GuideComparison = (() => {
  const aliases = new Map(Object.entries({
    bandage:'pressure bandage',bandages:'pressure bandage',bandaging:'pressure bandage',
    dressings:'pressure bandage','pressure bandages':'pressure bandage','trauma dressing':'etd',
    pressure:'direct pressure','applying direct pressure':'direct pressure',
    cpr:'start cpr',ncd:'needle decompression','finger thoracostomy':'thoracostomy',
    'chest tube':'chest tube kit',bvm:'pocket bvm or bag valve mask',nrb:'non rebreather mask',
    tq:'tourniquet',tourniquets:'tourniquet','limb tourniquet':'tourniquet',
    'fresh blood':'fresh whole blood','stored blood':'stored whole blood',saline:'normal saline'
  }));
  let topics;
  function directory(normalize) {
    const map = new Map();
    for (const r of IDX) {
      if (!r.a || !r.facts?.length || /^(?:topic-|stats-|opt-)/.test(r.a)) continue;
      const short = r.h.match(/^(.+?) \(([A-Z0-9]{2,8})\)$/);
      for (const name of short ? [r.h,short[1],short[2]] : [r.h]) {
        const key = normalize(name);
        if (!map.has(key)) map.set(key,r);
      }
    }
    return map;
  }

  function resolve(part,normalize) {
    const name = part.trim().replace(/^(?:using |applying |giving )?(?:an? |the )/,'');
    const key = aliases.get(name) || name;
    topics ||= directory(normalize);
    const item = GuideAnswers.equipment(key);
    const record = topics.get(key) || item;
    if (!record) {
      const slug = WikiTerms.lookup(name).slug;
      const entry = slug && WikiTerms.definition(slug);
      if (!entry) return;
      const points = [...entry.body.querySelectorAll('li')];
      const rows = (points.length ? points : [entry.body]).map(el=>({label:'',text:el.textContent}));
      return {record:{f:'glossary.html',a:'term-'+slug},title:entry.title,rows,href:'glossary.html#term-'+slug};
    }
    const bandages = /^(?:bandages|dressings|bandaging)$/.test(name);
    const title = WikiLanguage.text(bandages ? 'Bandages' : record.h);
    const rows = (record.facts || []).filter(([label])=>!/^(\[HARDCORE\]|Photo|Equipment|Action$)/.test(label))
      .map(row=>({label:row[0],text:GuideAnswers.factText(row),source:row.slice(1).join(' ').toLowerCase()}));
    if (!rows.length && record.answers?.purpose) {
      for (const text of record.answers.purpose) rows.push({label:'Use',text:WikiLanguage.text(text)});
    }
    if (!rows.length) return;
    // Keep the two kinds of dressings distinct when the query names the family.
    if (bandages) {
      const etd = topics.get('etd');
      if (item?.answers?.purpose && etd) {
        rows.splice(0,rows.length,
          {label:record.h,text:WikiLanguage.text(item.answers.purpose[0])},
          ...etd.facts.filter(([label])=>label==='Advantage'||label==='Limit').map(row=>({
            label:etd.h,text:GuideAnswers.factText(row),href:etd.f+'#'+etd.a
          })));
      }
    }
    return {record,title,rows,item,bandages,name,href:record.f+'#'+record.a};
  }

  function choose(topic,other) {
    const common = new Set(other.rows.map(row=>row.text));
    const unique = topic.rows.filter(row=>!common.has(row.text));
    const facts = unique.length ? unique : topic.rows;
    const selected = [];
    const take = pattern => {
      if (selected.length>=3) return;
      const next = facts.find(row=>pattern.test(row.label) && !selected.some(s=>s.text===row.text));
      if (next) selected.push(next);
    };
    take(/^(Advantage|What it is|Use|Effect|Purpose|Indication|Pressure Bandage)$/);
    if (!selected.length) take(/^(Requirements|Cause|Action|Why it’s used|)$/);
    if (!selected.length) take(/./);
    // Prefer a line that actually relates the two subjects (holding
    // pressure while bandaging, for example). Match on the source, then
    // display the same fact from the reader's chosen language pack.
    const names = other.bandages || other.record.a==='item-pressure-bandage'
      ? ['bandage','dressing'] : [other.name,other.record.h?.toLowerCase()];
    for (const row of facts) {
      if (selected.length>=3 || !row.source || selected.includes(row)) continue;
      if (/\bmenu\b/.test(row.source)) continue;
      const words = ' '+row.source.replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
      if (names.some(name=>name && name.length>=3 && words.includes(' '+name+' ')))
        selected.push(row);
    }
    take(/^(Use|Effect|Why it’s used|Confirmation|Conversion|Emergency Trauma Dressing \(ETD\))$/);
    take(/^(Limit|Restrictions|Disadvantage|Caution|Warning|Emergency Trauma Dressing \(ETD\))$/);
    while (selected.length<Math.min(3,facts.length)) {
      const next = facts.find(row=>!selected.some(s=>s.text===row.text));
      if (!next) break;
      selected.push(next);
    }
    return {...topic,points:selected};
  }

  function find(raw,{normalize}) {
    if (!/\b(?:vs|versus|compare|differences?|different|differ|unique|better than|or)\b/.test(raw)) return;
    const text = raw.replace(/\s+/g,' ')
      .replace(/^(?:what makes|how are) (.+) (?:unique|different|special)$/,'$1')
      .replace(/^(?:what|which)(?: one)? is better /,'')
      .replace(/^(?:what|which) (?:are|is) (?:the )?(?:pros and cons|advantages and disadvantages) of /,'')
      .replace(/^(?:how (?:do|does|are) )?(.+?) (?:and|or) (.+?) (?:compare|differ)$/,'$1 vs $2')
      .replace(/ (?:and )?(?:what makes (?:them|each|the two)|how (?:do )?they differ|which (?:is|one)|pros and cons)\b.*$/,'')
      .replace(/^(?:.*?\b(?:compare|differences? between) |(?:why|when|what|how) (?:(?:would|should|can|do|does|is|are) )?(?:(?:i|we|you) )?(?:(?:use|give|choose|pick|apply) )?)/,'')
      .replace(/^(?:using |use |applying )/,'').trim();
    const divider = /\s+(?:vs|versus|better than|or)\s+/;
    const parts = text.split(divider.test(text) ? divider : /\s+(?:and|with|to)\s+/);
    if (parts.length!==2) return;
    const [left,right] = parts.map(part=>resolve(part,normalize));
    // Dedicated item and drug comparisons include inventory and dose controls.
    if (!left || !right || left.href===right.href ||
        left.item && right.item && !left.bandages && !right.bandages ||
        left.record.f==='fluids.html' && right.record.f==='fluids.html' && !/\b(?:fresh|stored)\b/.test(raw)) return;
    return [choose(left,right),choose(right,left)];
  }

  function preview(pair,esc) {
    return '<span class="tb-h">'+esc(WikiLanguage.text('Compare'))+'</span>'+
      '<span class="answer split-preview" translate="no">'+pair.map(topic=>
        '<span><strong>'+esc(topic.title)+'</strong>'+esc(topic.points[0].text)+'</span>').join('')+'</span>';
  }
  function open(view,pair,focusAnswer) {
    const dialog = document.createElement('dialog');
    dialog.className = 'search-split';
    dialog.setAttribute('aria-labelledby','split-title');
    dialog.setAttribute('translate','no');
    function add(parent,tag,text) {
      const el = document.createElement(tag);
      if (text) el.textContent = text;
      parent.append(el);
      return el;
    }
    const header = add(dialog,'header');
    add(header,'h2',WikiLanguage.text('Compare')).id = 'split-title';
    const close = add(header,'button',WikiLanguage.text('Close'));
    close.autofocus = true;
    close.onclick = () => dialog.close();
    const grid = add(dialog,'div');
    grid.className = 'split-grid';
    for (const topic of pair) {
      const column = add(grid,'section');
      column.className = 'split-topic';
      function link(parent,title,href,lines) {
        const a = add(parent,'a',title);
        a.href = href;
        a.onclick = ev => {
          if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
          focusAnswer(href,{typed:title},lines);
          dialog.close();
        };
      }
      link(add(column,'h3'),topic.title,topic.href,[topic.points[0].text]);
      topic.points.forEach(({label,text,href},i)=>{
        const group = add(column,'div');
        if (!i) group.className = 'search-hit';
        if (label && label!==topic.points[i-1]?.label) {
          const name = add(group,'strong');
          if (href) link(name,WikiLanguage.text(label),href,[text]);
          else name.textContent = WikiLanguage.text(label);
        }
        add(group,'p',text);
      });
    }
    const remove = ()=>dialog.remove();
    view.signal.addEventListener('abort',remove,{once:true});
    dialog.onclose = () => {
      view.signal.removeEventListener('abort',remove);
      remove();
    };
    dialog.onclick = ev => { if (ev.target===dialog) dialog.close(); };
    document.body.append(dialog);
    dialog.showModal();
  }
  return {find,preview,open};
})();
