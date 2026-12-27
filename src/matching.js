/* Shared by the wiki, the medication list and Items. Retain blood type
   signs and sizes so a search for A negative never selects A positive. */
window.WikiMatch = (() => {
  'use strict';
  const normalize = text => String(text || '').toLowerCase()
    .replace(/₂/g,'2').replace(/['’]s\b/g,'').replace(/haem/g,'hem').replace(/oedem/g,'edem')
    .replace(/\b(ab|a|b|o)\s*(positive|negative|pos|neg)\b/g, (_, t, s) => t + (s.startsWith('n') ? '-' : '+'))
    .replace(/\b(ab|a|b|o)\s+([+-])(?=\s|$)/g,'$1$2')
    .replace(/([a-z])-(?=[a-z])/g,'$1').replace(/(\d)\s+(?=ml|mg|mcg|g\b)/g,'$1')
    .replace(/[^a-z0-9+%-]+/g,' ').trim();
  const synonyms = [
    [/\b(?:tq|cat tq|cat tourniquet|tourniquets)\b/g,'tourniquet'],
    [/\b(?:nasal airway|nose trumpet|nasal trumpet|nasopharyngeal airway)\b/g,'npa'],
    [/\b(?:oral airway|oropharyngeal airway)\b/g,'opa'],
    [/\b(?:ambu bag|bag valve mask|bagging)\b/g,'bvm'],
    [/\b(?:narcan)\b/g,'naloxone'], [/\b(?:adrenaline|epipen)\b/g,'epinephrine'],
    [/\b(?:noradrenaline|norepi)\b/g,'norepinephrine'],
    [/\b(?:paracetamol|tylenol)\b/g,'acetaminophen'],
    [/\b(?:tranexamic acid|tranexamic)\b/g,'txa'],
    [/\b(?:painkillers?|pain relief)\b/g,'pain'],
    [/\b(?:blood bags?|blood units?)\b/g,'whole blood'],
    [/\bblood loss\b/g,'bleeding'], [/\biv drip\b/g,'iv line'],
    [/\b(?:iv cannula|cannula)\b/g,'iv catheter'],
    [/\bi gel\b/g,'igel'], [/\bquick ?clot\b/g,'quikclot'],
    [/\baajt s\b/g,'aajts'], [/\bhpmk i\b/g,'hpmki'],
    [/\b(?:life warmer|blood warmer)\b/g,'lifewarmer'],
    [/\bplasma lyte\b/g,'plasmalyte'], [/\b(?:ventilator|ventway sparrow)\b/g,'ventway'],
    [/\b(?:defib|defibrillators)\b/g,'defibrillator'], [/\bekg\b/g,'ecg']
  ];
  let last, language, expanded;
  function expand(text) {
    const current = document.documentElement.lang;
    if (text !== last || language !== current) {
      last = text;
      language = current;
      const query = window.WikiLanguageSearch?.(text) ?? text;
      expanded = synonyms.reduce((s,[re,to]) => s.replace(re,to), normalize(query));
    }
    return expanded;
  }
  // One inserted, dropped, substituted or transposed letter. No fuzzy doses.
  function near(word, candidate) {
    if (word.length < 5 || candidate.length < 5 || Math.abs(word.length-candidate.length) > 1 ||
        /[^a-z]/.test(word + candidate)) return false;
    if (candidate.length > word.length) [word,candidate] = [candidate,word];
    let i = 0;
    while (i < candidate.length && word[i] === candidate[i]) i++;
    if (word.length !== candidate.length) return word.slice(i+1) === candidate.slice(i);
    return word.slice(i+1) === candidate.slice(i+1) ||
      (word[i] === candidate[i+1] && word[i+1] === candidate[i] && word.slice(i+2) === candidate.slice(i+2));
  }
  function fields(entry) {
    return [entry.name,entry.aliases,entry.variants,entry.body].map(s => normalize(s).split(' '));
  }
  function rank(query, entry) {
    const phrase = expand(query);
    if (!phrase) return 0;
    const values = Array.isArray(entry) ? entry : fields(entry);
    const name = values[0].join(' ');
    let score = name === phrase ? 150 : name.startsWith(phrase + ' ') ? 65 : 0;
    for (const word of phrase.split(' ')) {
      let best = 0;
      for (let i = 0; i < values.length; i++) {
        const weight = [50,36,22,9][i];
        if (values[i].includes(word)) { best = Math.max(best, weight); break; }
        if (word.length >= 3 && !/^(?:cat|tq|txa|bvm|npa|opa|cpr|aed|ett|hts|ncd)$/.test(word) &&
          !/[0-9+%-]/.test(word) && values[i].some(t => t.startsWith(word))) best = Math.max(best, weight-6);
        if (i < 2 && word.length >= 5 && values[i].some(t => near(word,t))) best = Math.max(best, 3);
      }
      if (!best) return -1;
      score += best;
    }
    return score;
  }
  return {normalize,expand,fields,rank,near};
})();
