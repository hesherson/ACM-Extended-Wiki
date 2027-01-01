/* Shared offline search for the start page and the guide directory. */
(() => {
  'use strict';
  const focusAnswer = SearchFocus.mount(view);
  var q=document.getElementById('q'), qr=document.getElementById('qr');
  function esc(s){return s.replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});}
  // Keep short action names such as IV and IO distinct from word fragments.
  function normalize(text){
    return text.toLowerCase().normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1')
      .replace(/₂/g,'2').replace(/δ/g,'delta ').replace(/æ/g,'ae')
      .replace(/haem/g,'hem').replace(/volaem/g,'volem').replace(/oedem/g,'edem')
      .replace(/['’]s\b/g,'').replace(/\bkey bind\b/g,'keybind')
      .replace(/[^a-z0-9]+/g,' ').trim();
  }
  var definitions=Object.entries(TERMS).map(function(entry){
    return {p:'Glossary',f:'glossary.html',a:'term-'+entry[0],h:entry[1][0],t:entry[1][1]};
  });
  const gear = [];
  // Dose panels and preparation rows share an anchor but live on different pages.
  // Keep panels out of ordinary results so a medication name shows one card.
  const isInfusionPanel = r => r.f === 'medications.html' && r.a.startsWith('infusion-');
  const infusionPanels = new Map(IDX.filter(isInfusionPanel).map(r => ['d-' + r.a.slice('infusion-'.length),r]));
  var search=IDX.concat(definitions).filter(r => !isInfusionPanel(r)).map(function(r){
    if (r.f === 'items.html' && r.a) {
      gear.push({r, fields:WikiMatch.fields({name:r.h, aliases:r.aliases, body:r.t})});
    }
    return {record:r, heading:normalize(r.h), title:normalize(r.p), aliases:normalize(r.aliases || ""), body:normalize(r.t)};
  });
  const box = document.querySelector('.question-box');
  const field = q.closest('.tb-wrap');
  const stopWords = new Set('how can do does did i we you is my me the are am a an to for on of in from at with where what when why it this and please should would could get'.split(' '));
  const wordsOf = text => normalize(text).split(' ').filter(t => t && !stopWords.has(t));
  const tasks = QUESTIONS.map(task => {
    const [file, anchor = ''] = task.href.split('#');
    const page = IDX.find(r => r.f === file && !r.a);
    const terms = [task.ask, ...task.aliases].map(phrase => ({
      phrase:normalize(phrase), words:wordsOf(phrase)
    }));
    const r = {p:page?.p || 'Guide', h:task.ask.endsWith('?') ? task.ask : 'How do I ' + task.ask + '?', f:file, a:anchor};
    return {r, terms, ask:task.ask, href:task.href};
  });
  // Match whole observations separately from partial title matches.
  // Keep negation and qualifiers so e.g. CPR endurance remains a setting.
  function observation(text) {
    return wordsOf(text.toLowerCase()
      .replace(/\b(?:isn|aren|doesn|didn|wasn)['’ ]?t\b/g, 'not')
      .replace(/\bwon['’ ]?t\b/g, 'will not')
      .replace(/\bcan['’ ]?t\b/g, 'cannot')
      .replace(/\b(?:patient|casualty|teammate|soldier|friend|someone|buddy|player|person|guy|he|she|they|his|her|their|our|him|them|if|while|keep|keeps|still|just)\b/gi,' '))
      .join(' ');
  }
  const routes = new Map();
  for (const record of IDX) {
    for (const phrase of record.phrases || []) {
      const key = observation(phrase);
      if (key.length >= 2) routes.set(key, record);
    }
  }
  function findRoute(text, raw) {
    const key = observation(text);
    return routes.get(observation(raw)) || routes.get(key) ||
      routes.get(key.replace(/^(?:help|treat|check|fix|deal|handle|manage|perform|use|see|think|start|learn|find|diagnose) /, ''));
  }
  const examplePaths = ['access.html#iv-catheter-slideshow','ventilator.html#ventway-tour',
    'iv-sets.html#y-set','monitors.html#tempus-tour','medications.html#medication-cards'];
  const examples = examplePaths.map(href => tasks.find(x => x.href === href)).filter(Boolean);
  const defaults = [...new Set([...examples,...tasks])].slice(0,5);
  const directQuestions = tasks.filter(t => t.ask.endsWith('?'));
  const fromPage = href => directQuestions.find(t => t.href === href);
  const prompts = [...new Set([
    examples[0], fromPage('medications.html#d-fentanyl'), fromPage('access.html#iv-step-12'),
    fromPage('monitors.html#records'), fromPage('blood.html#cold-chain'), examples[1],
    fromPage('monitors.html#tempus-pro'), examples[2], fromPage('ventilator.html#start-and-reassess'),
    examples[3], fromPage('medications.html#d-tranexamic-acid-txa'), examples[4], ...directQuestions,
    ...tasks.filter(t => t.ask.length < 16)
  ].filter(Boolean))];
  // A translator cannot reliably translate text animated one letter at a time.
  // Each localized prompt keeps its English guide destination.
  const translations = JSON.parse(document.getElementById('localized-prompts')?.textContent || '{}');
  let locale = 'en-US';
  const homeExamples = [examples[0],fromPage('medications.html#d-fentanyl'),examples[1],examples[2],examples[3]];
  const englishPrompts=prompts.slice();
  let startPrompt='How do I ____?';
  const exactExamples = new Map();
  for (const phrases of Object.values(translations)) {
    phrases.slice(1).forEach((phrase,i)=>exactExamples.set(phrase.toLowerCase(),homeExamples[i]));
  }
  // Readers may repeat a translated suggestion on any page. Match the
  // actual wording, including non-Latin scripts, before English ranking.
  const localQuestions = new Map();
  const questionKey = value => value.normalize('NFC').toLowerCase().replace(/[¿?？؟]/g,'').trim();
  listen(window, 'wiki-language-change', () => {
    localQuestions.clear();
    for (const record of new Set(routes.values())) {
      for (const key of [record.h, ...record.phrases]) {
        const label = window.WikiLanguage.text(key);
        if (label !== key) localQuestions.set(questionKey(label), {r:record});
      }
    }
    for (const task of tasks) {
      const label = window.WikiLanguage.text(task.r.h);
      if (label !== task.r.h) localQuestions.set(questionKey(label),task);
    }
    for (const route of shortcuts) {
      if (route.example) localQuestions.set(questionKey(WikiLanguage.text(route.example)),route);
    }
  });
  // Match a device and an intent together. Describing a symptom in a
  // different word order should lead to the same step, even offline.
  const shortcuts = QUICK.map(item => {
    const [file,a] = item.href.split('#');
    const page = IDX.find(r => !r.a && r.f === file.split('?')[0]);
    const groups = item.match.map(group => new RegExp('(?:^| )(?:'+group+')(?: |$)'));
    return {...item,groups,r:{p:page?.p || 'Guide',f:file,a,h:item.title}};
  });
  // An instructor is looking for the control for setting up an exercise.
  const moduleQuery = /\b(?:zeus|eden)\b|^inflict /;
  function quickMatch(raw,entered) {
    const phrase = questionKey(entered);
    if (/\b(?:settings?|configure|multiplier|inventory|arsenal|stock|weight)\b/.test(raw)) return;
    const compare = /\b(?:versus|vs|compare|difference between)\b/.test(raw);
    const inEditor = moduleQuery.test(phrase);
    return shortcuts.find(route => {
      if (inEditor && route.r.f !== 'zeus.html') return false;
      if (route.delivery) {
        if (/\b(?:chloride|cacl2)\b.*\bgluconate\b|\bgluconate\b.*\b(?:chloride|cacl2)\b/.test(raw)) return false;
        if (namedDrugs(raw).some(({r})=> !r.a.startsWith('d-calcium-'))) return false;
      } else if (compare) return false;
      return (route.example && questionKey(WikiLanguage.text(route.example)) === phrase) ||
      route.groups.every(group=>group.test(raw)) ||
      (route.title.length > 5 && questionKey(WikiLanguage.text(route.title)) === phrase);
    });
  }
  function answerFor(href) {
    const shortcut = shortcuts.find(entry=>entry.href === href);
    const request = query || GuideAnswers.question(normalize(q.value), q.value.trim(), questionTools);
    const lines = GuideAnswers.answer(href,request,questionTools);
    const asksDetail = /\b(?:cpr|clots?|clotting|interrupted?|pauses?|release|stop|move|moving|bandaging|drag|chest|torso|abdomen)\b/.test(request.raw);
    const specific = href.endsWith('#direct-pressure-over-a-fracture') && asksDetail || ['duration','release','limit','warning','cause','setting','confirmation','weight'].includes(request.kind);
    if (lines?.length && (!shortcut?.answer || GuideAnswers.exact(request.typed) || specific && !shortcut.delivery && !href.startsWith('troubleshooting.html'))) {
      const group = lines.length>1 ? ' answer-list' : '';
      return '<span class="answer'+group+'" translate="no">'+lines.map(s=>'<span>'+esc(s)+'</span>').join(' ')+'</span>';
    }
    const answer = shortcut?.answer;
    if (!answer) return '';
    const sentences = answer.map(([key,...values]) => WikiLanguage.text(key)
      .replace(/\[(\d+)\]/g,(_,n)=>WikiLanguage.text(values[n-1])));
    return '<span class="answer" translate="no">'+esc(sentences.join(' '))+'</span>';
  }
  // Match by destination, not by rank. Measure the current animated position
  // before cancelling so another keystroke can redirect a moving result.
  const reduceResults = matchMedia('(prefers-reduced-motion: reduce)');
  const resultMotion = new Set();
  function stopResults() {
    for (const effect of resultMotion) effect.cancel();
    resultMotion.clear();
  }
  viewCleanup(stopResults);
  listen(reduceResults,'change',stopResults);
  function placeMatches(selected) {
    const animate = !reduceResults.matches && !qr.hidden && qr.clientHeight > 0;
    const rows = new Map();
    const previous = new Map();
    for (const row of qr.querySelectorAll(':scope > a')) {
      const href = row.getAttribute('href');
      if (!row.hasAttribute('data-suggestion')) rows.set(href,row);
      if (animate) previous.set(row,row.getBoundingClientRect().top);
    }
    stopResults();
    const next = selected.map(({href,html,comparison,neckJoke}) => {
      const row = rows.get(href) || document.createElement('a');
      if (!row.hasAttribute('href')) row.setAttribute('href',href);
      row.topicPair = comparison;
      row.toggleAttribute('data-neck-joke',!!neckJoke);
      if (comparison || neckJoke) row.setAttribute('aria-haspopup','dialog');
      else row.removeAttribute('aria-haspopup');
      // Leave the translated spans alone for a result whose text didn't change.
      if (row.resultMarkup !== html) {
        row.innerHTML = html;
        row.resultMarkup = html;
      }
      return row;
    });
    if (!next.length) {
      qr.innerHTML = '<div class="tb-none">No matches</div>' +
        ['index.html#symptoms','index.html#start-here','items.html'].map((href,i) =>
          '<a data-suggestion href="' + href + '"><span class="tb-h">' +
          ['Symptoms','Start here','Items'][i] + '</span></a>').join('');
    } else {
      qr.replaceChildren(...next);
    }
    qr.hidden = false;
    placeRes();
    qr.scrollTop = 0;
    if (reduceResults.matches) return;
    const bounds = qr.getBoundingClientRect();
    const positions = next.map(row => row.getBoundingClientRect());
    next.forEach((row,i) => {
      const prior = previous.get(row);
      const box = positions[i];
      if (box.top >= bounds.bottom && (prior === undefined || prior >= bounds.bottom)) return;
      const dy = prior === undefined ? 8 : prior - box.top;
      if (Math.abs(dy) < 1) return;
      const distance = Math.min(150,Math.max(-150,dy));
      const lift = prior !== undefined && dy > 0;
      const effect = row.animate([
        {transform:'translateY('+distance+'px)',opacity:prior === undefined ? .18 : 1,
          zIndex:lift ? 2 : 1,backgroundColor:lift ? 'var(--active-bg)' : 'var(--panel-bg)'},
        {transform:'none',opacity:1,zIndex:lift ? 2 : 1}
      ],{id:'search-reorder',duration:prior === undefined ? 145 : 225,easing:'cubic-bezier(.21,.77,.22,1)'});
      resultMotion.add(effect);
      effect.onfinish = effect.oncancel = () => resultMotion.delete(effect);
    });
  }
  let example = null;
  function render(items) {
    const unique = new Set();
    const selected = [];
    for (const hit of items) {
      const href = hit.r.f + (hit.r.a ? '#' + hit.r.a : '');
      if (unique.has(href)) continue;
      unique.add(href);
      const term = hit.r.f === 'glossary.html' && hit.r.a.startsWith('term-') &&
        WikiTerms.definition(hit.r.a.slice(5));
      const firstPoint = term && (term.body.querySelector('li:not([hidden])') || term.body).textContent;
      const answer = !selected.length && q.value.trim() && (firstPoint
        ? '<span class="answer" translate="no">'+esc(firstPoint)+'</span>' : answerFor(href));
      const snippet = answer || (!box && hit.sn ? '<span class="tb-s">' + esc(hit.sn) + '</span>' : '');
      const context = hit.r.p === hit.r.h ? '' : '<span class="tb-p">'+esc(hit.r.p)+'</span>';
      selected.push({href,html:context +
        (term ? '<span class="tb-h" translate="no">'+esc(term.title) : '<span class="tb-h">'+esc(hit.r.h)) +
        '</span>' + (term && !answer ? '' : snippet)});
      if (selected.length === (box ? 8 : 12)) break;
    }
    placeMatches(selected);
  }
  function questionHits(raw, text, words) {
    const hits = [];
    for (const task of tasks) {
      let best = 0;
      for (const term of task.terms) {
        if (term.phrase === raw || term.phrase === text) {
          best = Math.max(best, term.phrase === raw ? 340 : 280);
          continue;
        }
        const matches = words.filter(w => term.words.some(t => w === t || (w.length >= 3 && t.startsWith(w))));
        if (!matches.length) continue;
        if (matches.length === words.length) {
          const complete = words.every(w => term.words.includes(w)) && words.length === term.words.length;
          const score = complete && words.length > 1 ? 210 : words.length === 1 ? 19 : 92;
          best = Math.max(best, score + matches.length * 3 - Math.abs(words.length - term.words.length));
        } else if (words.length >= 3 && matches.length >= 2 && matches.length >= words.length * .6) {
          best = Math.max(best, matches.length * 4);
        }
      }
      if (best > 0) hits.push({r: task.r, s:best});
    }
    return hits;
  }
  // Rank the concepts in a question even when its wording or order differs
  // from a heading. Use the same catalog offline, without fetching an answer.
  const conversational = /\b(?:why|how|what|which|when|where|explain|wondering|point|purpose|difference|advantage|benefit|special|instead|rather|help me|can i|could i|should i)\b/;
  const filler = new Set(('about actually again also anyone anybody basically best better could different exactly explain '+
    'game give good happen happens having help hey just know like makes mean means need point purpose really reason '+
    'special tell there thing things useful using use want way which wondering work works benefit benefits advantage advantages '+
    'supposed meant someone player guys something understand').split(' '));
  const equivalents = {
    applying:'apply',applied:'apply',put:'apply',putting:'apply',holding:'hold',keeping:'keep',
    bleeding:'bleed',bleeds:'bleed',hemorrhage:'bleed',wounds:'wound',
    bags:'bag',fluids:'fluid',lines:'line',sizes:'gauge',veins:'vein',
    choosing:'choose',pick:'choose',picking:'choose',select:'choose',size:'gauge',bore:'gauge',
    placement:'place',inserting:'place',insert:'place',setting:'set',adjusting:'adjust',change:'adjust',
    bolus:'push',pushing:'push',drip:'infusion',infuse:'infusion',infusing:'infusion',infusions:'infusion',
    medications:'medication',meds:'medication',drug:'medication',dosing:'dose',dosage:'dose',
    tourniquets:'tourniquet',patients:'casualty',patient:'casualty',teammate:'casualty',
    breaths:'breath',lungs:'lung',readings:'reading',sounds:'sound',masks:'mask',devices:'device'
  };
  function concepts(phrase) {
    return [...new Set(wordsOf(phrase).filter(w=>!filler.has(w)).map(w=>equivalents[w] || w))];
  }
  function rephrase(text) {
    return text.replace(/\b(?:instead of|rather than|compared (?:with|to)|as opposed to|different from|different than)\b/g,' vs ')
      .replace(/\b(?:speed up|slow down|turn up|turn down)\b/g,'adjust')
      .replace(/\b(?:giving|give|run|running) (?:an? )?drip\b/g,'infusion')
      .replace(/\b(?:drops? per minute|gtt min)\b/g,'drip rate')
      .replace(/\b(?:pressing|press|pushing) (?:down )?(?:directly )?on (?:a |the )?(?:bleed|wound)\b/g,'direct pressure')
      .replace(/\b(?:finger|manual) pressure\b/g,'direct pressure')
      .replace(/\b(?:quick shot|single dose|iv push)\b/g,'push')
      .replace(/\b(?:can t|won t|isn t|aren t|doesn t|didn t|unable to|cannot)\b/g,'not')
      .replace(/\b(?:getting|turning|going) (?:any )?worse\b/g,'worsening');
  }
  const questionTools = {normalize,rephrase,concepts};
  let query;
  const medications = IDX.filter(r => r.f === 'medications.html' && r.a.startsWith('d-'));
  // English ranking strips non-Latin letters. Match the visible prefix
  // while the reader is still typing, before a full alias is available.
  const localDrugs = new Map();
  listen(window, 'wiki-language-change', () => {
    localDrugs.clear();
    for (const card of medications) {
      const title = WikiLanguage.text(card.h);
      if (title !== card.h) localDrugs.set(questionKey(title),card);
    }
  });
  // Only medication names belong in comparisons. Card aliases also
  // include indications such as pain or VF, which can match many drugs.
  const drugAliases = new Set(['paracetamol','otfc','adrenaline','epi','epipen','noradrenaline',
    'cardiac epinephrine','epinephrine 1 10 000','epinephrine 1 10000','norepi','methoxyflurane',
    'lignocaine','txa','hts','cacl2','mgso4','magnesium sulphate','3 saline','nacl']);
  const drugNames = new Map();
  for (const r of medications) {
    drugNames.set(normalize(r.h).replace(/ txa$/,''),r);
    const aliases = ' '+normalize(r.aliases)+' ';
    for (const name of drugAliases) {
      if (aliases.includes(' '+name+' ') && !drugNames.has(name)) drugNames.set(name,r);
    }
  }
  function namedDrugs(query) {
    const names = [];
    const text = ' '+query+' ';
    for (const [name,r] of drugNames) {
      // A name may also occur inside the other drug's longer label.
      for (let at=0; (at=text.indexOf(' '+name+' ',at)) >= 0; at+=name.length+1) {
        names.push({r,name,match:at});
      }
    }
    return names.sort((a,b) => a.match-b.match || b.name.length-a.name.length);
  }
  function pairHit(query) {
    if (!/\b(vs|versus|compare|difference|and|or)\b/.test(query)) return null;
    const names = namedDrugs(query);
    const first = names[0];
    if (!first) return null;
    const rest = names.filter(n => n.match > first.match + first.name.length);
    const next = rest.find(n => n.r !== first.r);
    if (!next) return rest.length ? {s:500,r:first.r} : null;
    return {s:500, r:{f:'medications.html', a:first.r.a+'+'+next.r.a, p:'Medications',
      h:'Compare ' + first.r.h + ' and ' + next.r.h}};
  }
  const vocabulary = new Set(search.flatMap(s => s.heading.split(' ')).filter(w => w.length > 4));
  function equipmentPair(raw) {
    const parts = raw.replace(/\b(?:over|versus)\b/,'vs')
      .replace(/^(?:what makes|why is|what is|how is|why use|why give|when use|why choose|why would i pick|why should i give|which is better) /,'')
      .replace(/\b(?:better than|better for|different to)\b/,'vs').replace(/^.*\b(?:compare|difference between)\s+/, '')
      .replace(/^(?:why|when|what|how) (?:would |should |can |do )?(?:i |we |you )?(?:use |choose |pick |apply )?/,'')
      .split(/\s+(?:vs|versus|or|and|with)\s+/);
    if (parts.length !== 2 || !/\b(?:vs|versus|compare|difference|or|over|better than)\b/.test(raw)) return null;
    const choices = parts.map(part => {
      const phrase = wordsOf(part).filter(w=>!['using','give','take','pick','choose','use','better','between','compared'].includes(w)).join(' ');
      const named = GuideAnswers.equipment(phrase);
      if (named) return named;
      const alias = {tourniquet:'tourniquet cat',bandage:'pressure bandage', wrap:'elastic wrap', 'trauma dressing':'emergency trauma dressing',
        blood:'stored whole blood', saline:'normal saline'};
      const requested = alias[phrase] || phrase;
      if (!requested) return null;
      return gear.map(({r,fields}) => ({r, score: WikiMatch.rank(requested,fields)}))
        .filter(x => x.score >= 36).sort((a,b) => b.score - a.score)[0]?.r;
    });
    const [left,right] = choices;
    if (!left || !right || left.a === right.a) return null;
    return {s:500, r:{f:'items.html', a:left.a+'+'+right.a, p:'Items', h:'Compare '+left.h+' and '+right.h}};
  }
  function run(){
    const entered = q.value.trim();
    query = null;
    if (/^magic\s+carpet$/i.test(entered)) {
      stopResults();
      qr.replaceChildren();
      q.value = '';
      dismiss();
      flyCarpet();
      return;
    }
    // Wound markers are single letters, which the general search omits.
    const marker = entered.match(/\[\s*([cws])\s*\]/i);
    if (marker) {
      const type = marker[1].toUpperCase();
      const meaning = {C:'Clotted wound', W:'Wrapped wound', S:'Stitched wound'}[type];
      render([{r:{p:'Clotting', f:'clotting.html', a:type === 'C' ? 'read-the-wound-list' : 'secure-a-clot',
        h:'[' + type + '] ' + meaning}}, ...tasks.filter(t => t.r.f === 'clotting.html')]);
      return;
    }
    if (NeckJoke.matches(normalize(entered))) {
      return placeMatches([{href:'index.html#home',neckJoke:true,
        html:'<span class="tb-p">Bleeding control</span><span class="tb-h">Neck Tourniquet</span>'}]);
    }
    const directExample = exactExamples.get(entered.toLowerCase()) || localQuestions.get(questionKey(entered));
    if (directExample) {render([directExample]);return;}
    const translated = window.WikiLanguageSearch?.(entered) ?? entered;
    const compareText = rephrase(normalize(translated));
    const comparison = !pairHit(compareText) && GuideComparison.find(compareText,questionTools);
    if (comparison) return placeMatches([{
      href:comparison[0].href,html:GuideComparison.preview(comparison,esc),comparison
    }]);
    const term = WikiTerms.lookup(entered);
    const definition = term.slug && definitions.find(r => r.a === 'term-'+term.slug);
    if (term.asked && definition) return render([{r:definition}]);
    let raw = normalize(translated);
    // Make the translated tab name searchable, including scripts that join
    // it to the drug name without a space. Leave general IV queries intact.
    if (WikiLanguage.current !== 'en-US') {
      const label = questionKey(WikiLanguage.text('Infusion'));
      const local = questionKey(entered);
      if (label && local.includes(label)) {
        const name = local.replace(label,'').trim();
        const drug = medications.find(r => questionKey(WikiLanguage.text(r.h)) === name);
        const query = drug ? drug.h + ' infusion' : local.replace(label,' infusion ');
        const candidate = normalize(window.WikiLanguageSearch?.(query) ?? query);
        if (drug || (!/\b(?:drip|infusion)\b/.test(raw) && namedDrugs(candidate).length)) raw = candidate;
      }
    }
    const code = term.code && normalize(term.code);
    // A question about stock should lead to the item, while a treatment
    // search should still lead to the procedure or medication card.
    const inEditor = moduleQuery.test(raw);
    const lookingForGear = !inEditor && !GuideAnswers.placement(raw) && /\b(?:where|find|arsenal|inventory|items?|gear|picture|supplies)\b/.test(raw);
    const shortQuery = code && code !== raw && !['in','at','ac','pr','o2'].includes(code);
    const queryWords = wordsOf(shortQuery && !definition ? code : raw);
    const gearWords = queryWords.filter(word => !/^(?:find|inventory|items?|gear|picture|supplies)$/.test(word));
    const words = lookingForGear && gearWords.length ? gearWords : queryWords;
    const v = words.join(' ');
    const prefix = questionKey(entered);
    const suggestions = [];
    if (prefix.length >= 2 && !lookingForGear) {
      for (const [title,r] of localDrugs) {
        if (title.startsWith(prefix)) suggestions.push({r,s:title === prefix ? 155 : 60});
      }
    }
    if (v.length < 2 && !definition) {
      if (suggestions.length) return render(suggestions);
      const quick = entered && quickMatch(raw,entered);
      if (quick) return render([quick]);
      if (entered && !raw) {
        render([]);
      } else if (box && (!raw || !words.length)) {
        render(example ? [example,...defaults] : defaults);
      } else {
        qr.hidden = true;
        qr.replaceChildren();
      }
      return;
    }
    query = GuideAnswers.question(raw,entered,questionTools);
    const stripped = raw.replace(/^(?:how|where|what) (?:(?:do|can|should|would|could) (?:i|we|you) |to )?/, '');
    const hits = questionHits(raw, stripped, words);
    hits.push(...suggestions);
    const destination = findRoute(entered, translated) || (shortQuery && findRoute(code,code));
    if (definition) hits.push({r:definition,s:term.code ? 120 : 30});
    const drug = drugNames.get(v) || (shortQuery && drugNames.get(code));
    if (drug && !lookingForGear) hits.push({r:drug,s:155});
    const asking = conversational.test(raw) || /[?？؟]/.test(entered);
    const intent = asking ? rephrase(raw) : raw;
    const quick = quickMatch(raw,entered) || (shortQuery && quickMatch(code,entered)) ||
      (intent !== raw && quickMatch(intent,entered));
    const precise = GuideAnswers.exact(entered) || GuideAnswers.named(query);
    if (precise) return render([{r:precise}]);
    const exactTask = !!destination || hits.some(h => h.s >= 280);
    if (quick && !exactTask && !definition) {
      // When the step is unambiguous, unrelated partial questions add noise.
      render([quick]);
      return;
    }
    if (quick && !exactTask && definition) hits.push({...quick,s:170});
    if (destination) {
      hits.push({r:destination, s:270});
      // For broad observations, offer related checks before incidental mentions.
      if (destination.a === 'start-cpr') {
        for (const [i, anchor] of ['cpr-fatigue','bvm-controls','rosc-and-reversible-causes'].entries()) {
          const related = IDX.find(item => item.a === anchor && item.f !== 'settings.html');
          if (related) hits.push({r:related,s:135-i});
        }
      }
    }
    const expanded = WikiMatch.expand(v);
    if (expanded !== v && !exactTask) {
      const extra = questionHits(normalize(expanded), '', wordsOf(expanded));
      hits.push(...extra.map(hit => ({...hit,s:Math.min(146,hit.s)})));
    }
    // Curated phrases such as “blood vs plasma” have a dedicated explanation.
    // Only infer a pair when the question has no exact destination.
    const pair = exactTask ? null : pairHit(intent) || equipmentPair(intent);
    if (asking && !exactTask && !pair && !definition && !drug) {
      hits.push(...GuideAnswers.lookup(query,questionTools));
    }
    if (!pair && !exactTask) {
      const explicitStock = /\b(?:find|inventory|arsenal|supplies|items?|gear|locate|weighs?|heavy|weight)\b/.test(raw);
      const requestedDrug = namedDrugs(raw)[0]?.r;
      if (requestedDrug && !explicitStock && !query.types.includes('setting') &&
          !/\b(?:infuse|infusions?|drip|bag|prepare|recipe|mix)\b/.test(raw) &&
          query.types.some(type=>['dose','purpose','duration','effect','peak','warning','interaction','push'].includes(type))) {
        hits.push({r:requestedDrug,s:228});
      }
      if (/\b(?:rhythms?|arrests?)\b/.test(raw) && /\b(?:shock|shocks|shocked|shockable|nonshockable|defibrillation|defibrillated?|defibrillating)\b/.test(raw)) {
        hits.push({r:IDX.find(r=>r.a==='choose-the-treatment-path'),s:228});
      }
    }
    if (pair) hits.push(pair);
    else if (/\b(dose|doses|dosage)\b/.test(raw)) {
      for (const [name,r] of drugNames) {
        if ((' ' + raw + ' ').includes(' ' + name + ' ')) hits.push({r,s:175 + name.length});
      }
    }
    if (!pair && !lookingForGear && /\b(?:bag|prepare|recipe|mix|infusions?|infuse|infusing|drips?|maintenance|maintain(?:ing)?|continuous|dose rate)\b/.test(raw)) {
      const card = namedDrugs(raw)[0]?.r;
      if (card) {
        const panel = infusionPanels.get(card.a);
        const recipe = IDX.find(r => r.f === 'infusions.html' && r.a === 'infusion-' + card.a.slice(2));
        const preparing = /\b(?:prepare|preparing|preparation|recipes?|mix|mixing|dilute|dilution|concentration)\b/.test(raw);
        if (panel) hits.push({r:panel,s:preparing ? 130 : 240});
        if (recipe) hits.push({r:recipe,s:preparing || !panel ? 240 : 130});
      }
    }
    // Exact alternate medication names outrank definitions. General uses
    // still yield the procedure heading before related medication cards.
    for(var i=0;v && i<search.length;i++){
      var item=search[i], r=item.record, sc=0, ok=true;
      var hay=' '+item.heading+' '+item.title+' '+item.body+' '+item.aliases+' ';
      if((' '+item.aliases+' ').includes(' '+v+' '))sc+=22;
      if(r.f==='glossary.html' && r.a.startsWith('term-') && !item.heading.includes(v))continue;
      if(item.heading===v)sc+=r.f==='glossary.html' ? 38 : 75;
      else if((' '+item.heading+' ').includes(' '+v+' '))sc+=34;
      else if(item.heading.startsWith(v))sc+=14;
      if((' '+item.body+' ').includes(' '+v+' '))sc+=8;
      if(r.f==='glossary.html' && r.a)sc-=14;
      if (r.f === 'items.html' && r.a) {
        if (lookingForGear && gearWords.length) sc += 110;
        else if (item.heading !== v) sc -= 39;
      }
      if(r.f==='index.html')sc-=22;
      if(r.f==='quick-reference.html' && r.a)sc-=4;
      for(var w=0;w<words.length;w++){
        var word=words[w], whole=' '+word+' ';
        if(!hay.includes(word)||(word.length<=2&&!hay.includes(whole))){ok=false;break;}
        if((' '+item.heading+' ').includes(whole))sc+=15;
        else if(item.heading.includes(word))sc+=4;
        if((' '+item.title+' ').includes(whole))sc+=5;
        if(hay.includes(whole))sc+=2;
      }
      if(ok){
        var k=r.t.toLowerCase().indexOf(words[0]);
        var sn=k<0?r.t.slice(0,120):r.t.slice(Math.max(0,k-50),k+90);
        hits.push({r:r,s:sc,sn:sn});
      }
    }
    // A short final word may still be in progress. Keep matching headings
    // visible between “blood l” and “blood loss” without matching a short
    // medical abbreviation inside an unrelated word.
    if (words.length > 1 && words.at(-1).length <= 2 && !exactTask && !pair) {
      for (const item of search) {
        const title = ' '+item.heading+' ';
        if (title.includes(' '+v)) hits.push({r:item.record,s:65,sn:item.record.t});
      }
    }
    // Give named equipment priority for location searches. Keep explicit
    // procedure answers first and offer a typo correction when nothing fits.
    if (v && !pair && (!exactTask || lookingForGear || query.types.includes('weight'))) {
      const stockQuery = gearWords.filter(w => !['locate','buy','carry','use','called','much','weigh','weighs','heavy','weight','get'].includes(w)).join(' ');
      if (stockQuery) {
        for (const {r, fields} of gear) {
          const match = WikiMatch.rank(stockQuery,fields);
          if (match < 0) continue;
          const priority = (lookingForGear || query.types.includes('weight')) && match >= 20 ? 185 : 0;
          hits.push({r,s:priority + Math.min(88,match*.64),sn:r.t});
        }
      }
    }
    if (!asking && !hits.length && words.length>=2) hits.push(...GuideAnswers.lookup(query,questionTools));
    if (!hits.length || hits.every(hit => hit.s < 6)) {
      const corrections = new Map();
      for (const word of words) {
        if (word.length < 5 || vocabulary.has(word)) continue;
        for (const key of vocabulary) {
          if (WikiMatch.near(word,key)) { corrections.set(word,key); break; }
        }
      }
      if (corrections.size) {
        const fixed = words.map(w => corrections.get(w) || w);
        hits.push(...questionHits(fixed.join(' '),'',fixed));
        for (const item of search) {
          const title = (' '+item.heading+' '+item.aliases+' ');
          if (fixed.every(w => title.includes(' '+w+' '))) {
            hits.push({r:item.record,s:item.heading === fixed.join(' ') ? 100 : 25});
          }
        }
      }
    }
    // General skill searches should leave room for treatment steps.
    // Exact option names and explicit configuration searches keep their rank.
    if (query.types.includes('setting') || /\b(?:adjust|change)\b/.test(raw)) {
      const label=' '+raw+' ';
      for (const item of search) {
        if (item.record.a.startsWith('opt-') && label.includes(' '+item.heading+' ')) {
          hits.push({r:item.record,s:246+Math.min(19,item.heading.length)});
        }
      }
    }
    const configuring = /\b(?:settings?|options?|configure|configuration|cba|addon|enable|disable|server|multiplier)\b/.test(raw);
    if (!configuring) {
      for (const hit of hits) {
        if (hit.r.f === 'settings.html' && hit.s < 280 && normalize(hit.r.h) !== v) hit.s -= 22;
      }
    }
    if (inEditor && !exactTask) {
      for (const hit of hits) if (hit.r.f === 'zeus.html') hit.s += 100;
    }
    hits.sort(function(a,b){return b.s-a.s;});
    render(hits);
  }
  var veil=document.getElementById('veil');
  function focusMode(on){ veil.classList.toggle('on',on && !box); }
  function dismiss(){ qr.hidden=true; focusMode(false); q.blur(); }

  // RESET ON ARRIVAL. A page restored from the back/forward cache keeps the DOM exactly as it was left,
  // including a focused search box and a lit veil, which locked the page until a manual reload. Clearing
  // on pageshow covers both a fresh load and a restore.
  listen(window, 'pageshow',function(){
    qr.hidden=true; veil.classList.remove('on');
    if(document.activeElement===q) q.blur();
  });

  // SEARCH PANEL PLACEMENT. Fixed positioning escapes the sidebar's overflow clipping, but fixed
  // coordinates are viewport relative, so the panel has to be told where the input is. The input
  // moves when the sidebar scrolls or the window resizes, hence the listeners.
  function placeRes(){
    if (box) return;
    if(window.innerWidth < 820){ qr.style.left=''; qr.style.top=''; return; }
    var r=q.getBoundingClientRect();
    qr.style.left=Math.round(r.left)+'px';
    qr.style.top=Math.round(r.bottom+6)+'px';
  }
  var sideEl=document.querySelector('.side');
  if(sideEl) listen(sideEl, 'scroll',function(){ if(!qr.hidden) placeRes(); },{passive:true});
  listen(window, 'resize',function(){ if(!qr.hidden) placeRes(); });

  if (box) {
    const prompt = box.querySelector('.question-prompt');
    const morph = prompt.querySelector('.morph-words');
    const button = box.querySelector('.question-go');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    q.placeholder = startPrompt;
    prompt.setAttribute('translate','no');
    prompt.classList.add('notranslate');
    function languageChanged() {
      locale=window.WikiLanguage.current;
      const localized=translations[locale];
      const phrases=localized ? homeExamples.map((hit,i)=>({...hit,r:{...hit.r,h:localized[i+1]}})) : englishPrompts;
      prompts.splice(0,prompts.length,...phrases);
      startPrompt=localized?.[0] || 'How do I ____?';
      prompt.lang=locale;
      q.placeholder=startPrompt;
      q.setAttribute('aria-label',startPrompt+' '+window.WikiLanguage.text('Search the wiki'));
      reset();
    }
    listen(window, 'wiki-language-change',languageChanged);
    q.setAttribute('aria-controls', 'qr');
    qr.setAttribute('aria-label','Search results');
    // Keep the shortcut and topic rows in the same place on Home. The
    // sidebar control takes readers to the one live search field.
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'tb-wrap tb-q search-jump';
    jump.textContent = 'Search the wiki';
    jump.addEventListener('click', () => {
      if (document.body.classList.contains('nav-open')) document.getElementById('navScrim').click();
      q.focus({preventScroll:true});
      q.scrollIntoView({block:'center',behavior:'instant'});
    });
    field.before(jump);
    view.cleanup(() => {
      prompt.remove();
      button.remove();
      jump.replaceWith(field);
      document.getElementById('mSearch').style.visibility = '';
    });
    box.prepend(field);
    field.insertBefore(prompt, qr);
    field.append(button);
    box.hidden = false;
    document.querySelector('.start-page').classList.add('ready');
    // Keep the pause between questions separate from the letter animation.
    const firstDelay = 1200, questionInterval = 3000, resumeDelay = 2450;
    let timer = 0, index = -1;
    const idle = () => !box.closest('.start-page').classList.contains('motion-paused') && !document.hidden && !reduced.matches && !q.value && !field.matches(':focus-within,:hover');
    function swapText(text, minSize) {
      const old = morph.querySelector('.live-letters');
      const chunk = document.createElement('span');
      chunk.className = 'live-letters';
      const prefix = text.match(/^(?:How do I|How long does|How do|What is|What keybind|What happens if|Which|Where can I|When does|Why does|Why is|What)\s/)?.[0] || '';
      // Keep joined Arabic letters together.
      if (locale==='ar') chunk.dir='rtl';
      for (const letter of locale==='ar' ? [text] : text) {
        const glyph = document.createElement('span');
        if (chunk.childElementCount < prefix.length) glyph.className = 'question-lead';
        glyph.textContent = letter;
        chunk.append(glyph);
      }
      if (minSize) {
        // Measure the separate glyphs so the animated phrase fits without clipping.
        morph.append(chunk);
        const size = parseFloat(getComputedStyle(prompt).fontSize);
        // Font hinting rounds each animated glyph independently. Check the
        // rendered result as well as the estimate on long questions.
        const available = prompt.clientWidth - 6;
        let width = chunk.offsetWidth, fitted = size;
        for (let attempt = 0; width > available && fitted > minSize && attempt < 3; attempt++) {
          fitted = Math.max(minSize,fitted * available / width - .1);
          chunk.style.fontSize = fitted+'px';
          width = chunk.offsetWidth;
        }
        if (width > prompt.clientWidth) {chunk.remove();return false;}
      }
      if (!old) {
        morph.replaceChildren(chunk);
        return true;
      }
      const width = old.offsetWidth;
      old.className = 'leaving-letters';
      morph.append(chunk);
      const timing = {duration:310, easing:'cubic-bezier(.22,.7,.24,1)',fill:'both'};
      const animate = (node,from,to) => [...node.children].forEach((glyph,i) =>
        glyph.animate([from,to],{...timing,delay:Math.min(i,22)*11}));
      animate(old, {opacity:1,transform:'translateY(0)',filter:'blur(0)'},
        {opacity:0,transform:'translateY(-.32em)',filter:'blur(3px)'});
      animate(chunk, {opacity:0,transform:'translateY(.33em)',filter:'blur(3px)'},
        {opacity:1,transform:'translateY(0)',filter:'blur(0)'});
      morph.animate([{width:width+'px'}, {width:chunk.offsetWidth+'px'}],{duration:460,easing:timing.easing});
      setTimeout(() => old.remove(), 600);
      return true;
    }
    function cycle() {
      if (!idle()) return;
      // Keep the real prompt still while the tour types its example.
      if (document.documentElement.classList.contains('tour-open')) return schedule();
      // Choose only complete questions that fit the input at its current width.
      const minimum = Math.min(17, parseFloat(getComputedStyle(prompt).fontSize) * .9);
      for (let attempt = 0; attempt < prompts.length; attempt++) {
        index = (index + 1) % prompts.length;
        const next = prompts[index];
        if (next !== example && swapText(next.r.h, minimum)) {
          example = next;
          break;
        }
      }
      timer = setTimeout(cycle, questionInterval);
    }
    function schedule() {
      clearTimeout(timer);
      if (idle()) timer = setTimeout(cycle, example ? resumeDelay : firstDelay);
    }
    function reset() {
      example = null;
      index = -1;
      morph.replaceChildren();
      swapText(startPrompt);
      schedule();
    }
    reset();
    listen(field, 'pointerenter',schedule);
    listen(field, 'pointerleave',schedule);
    listen(field, 'focusin',schedule);
    listen(field, 'focusout', () => setTimeout(() => {
      if (!field.matches(':focus-within')) qr.hidden = true;
      schedule();
    }, 0));
    listen(document, 'visibilitychange',schedule);
    listen(window, 'resize',reset);
    listen(reduced, 'change',reset);
    listen(window, 'home-motion',schedule);
    button.addEventListener('click', () => {
      if (!q.value && !example) {q.focus();run();return;}
      run();
      const first = qr.querySelector('a');
      if (first && !first.hasAttribute("data-suggestion")) first.click();
      else q.focus();
    });
  }
  listen(q, 'input',run);
  listen(q, 'focus',function(){ focusMode(true); run(); });
  listen(q, 'blur',function(){ setTimeout(function(){
    if(!qr.matches(':hover') && !field.matches(':focus-within')) focusMode(false);
  },120); });
  listen(veil, 'click',dismiss);
  // Fragment links stay in the current document, so pageshow will not clear the overlay.
  listen(qr, 'click', ev => {
    const link = ev.target.closest('a[href]');
    if (!link || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    if (link.topicPair || link.hasAttribute('data-neck-joke')) {
      ev.preventDefault();
      dismiss();
      if (link.topicPair) GuideComparison.open(view,link.topicPair,focusAnswer);
      else {
        q.value = '';
        NeckJoke.open(view);
      }
      return;
    }
    if (q.value.trim() && !link.hasAttribute('data-suggestion')) {
      const request = query || GuideAnswers.question(normalize(q.value),q.value.trim(),questionTools);
      const href = link.getAttribute('href');
      const lines = [...link.querySelectorAll('.answer > span')].map(el=>el.textContent);
      const answer = link.querySelector('.answer')?.textContent;
      if (!lines.length && answer) lines.push(...answer.split(/(?<=[.!?])\s+/));
      focusAnswer(href,request,lines.length ? lines : GuideAnswers.answer(href,request,questionTools) || []);
    }
    dismiss();
  });
  listen(document, 'click',function(ev){
    if(!ev.target.closest('.tb-wrap') && !ev.target.closest('.tb-veil,#mSearch')) { qr.hidden=true; focusMode(false); }
  });
  listen(q, 'keydown',function(ev){
    if(ev.key==='Escape') dismiss();
    const first=qr.querySelector('a');
    if(!qr.hidden && first && ['ArrowDown','Enter'].includes(ev.key)){
      ev.preventDefault();
      if(ev.key==='ArrowDown') first.focus();
      else if(!first.hasAttribute('data-suggestion')) first.click();
    }
  });
  listen(qr, 'keydown',function(ev){
    const a=ev.target.closest('a');
    if(!a)return;
    if(ev.key==='Escape'){dismiss();q.focus();qr.hidden=true;focusMode(false);return;}
    if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
      ev.preventDefault();
      const next=ev.key==='ArrowDown' ? a.nextElementSibling : a.previousElementSibling;
      if(next?.matches('a'))next.focus();else if(ev.key==='ArrowUp')q.focus();
    }
  });

})();
