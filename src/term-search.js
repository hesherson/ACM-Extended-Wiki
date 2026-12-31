/* Read terms with the same first use rules in articles, popups and search. */
window.WikiTerms = (() => {
  'use strict';
  const clean = value => value.normalize('NFKC').toLowerCase().replace(/['’]s\b/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
  let language;
  const names = new Map(), slugs = new Map();
  const singular = {IVline:'IV', IOline:'IO', IVs:'IV', OPAs:'OPA', NPAs:'NPA'};
  function index() {
    if (language === WikiLanguage.current) return;
    language = WikiLanguage.current;
    names.clear();
    slugs.clear();
    const local = WikiPacks.abbreviations.get(language);
    const add = (form,code) => {
      if (form) names.set(clean(form),singular[code] || code);
    };
    for (const [code,label] of Object.entries(WikiAbbreviations.english)) {
      if (code === 'BPMbreath') continue;
      add(label,code);
      add(local?.terms[code],code);
      if (!Object.hasOwn(singular,code)) add(code,code);
    }
    for (const [alias,code] of Object.entries({EKG:'ECG',...local?.aliases})) add(alias,code);
    for (const [slug,[title]] of Object.entries(TERMS)) {
      const short = title.match(/^(.*?) \(([^)]+)\)$/);
      const long = short?.[1] || title;
      const code = names.get(clean(short?.[2] || title)) || names.get(clean(long));
      const localTitle = WikiLanguage.text(title);
      const parts = localTitle.normalize('NFKC').match(/^(.*?)\s*\(([^)]+)\)$/);
      for (const word of [title,long,short?.[2],localTitle,parts?.[1],parts?.[2],code]) {
        if (word) slugs.set(clean(word),slug);
      }
    }
  }
  function lookup(query) {
    index();
    const key = clean(query);
    let target = key.replace(/^(?:what (?:is|are|does)|what s|define|definition of|meaning of) (?:an? |the )?/,'')
      .replace(/ (?:mean|meaning|definition|stand for|stands for|full form)$/,'');
    const asked = target !== key;
    // Readers also paste complete headings, including the abbreviation.
    const pair = target.match(/^(.+) ([^ ]+)$/);
    if (pair && names.has(pair[1]) && names.get(pair[1]) === names.get(pair[2])) target = pair[1];
    const code = names.get(target);
    const slug = slugs.get(target) || (code && slugs.get(clean(code))) ||
      slugs.get(WikiLanguageSearch.medication(target));
    return {code,slug,asked};
  }
  function definition(slug) {
    const term = TERMS[slug];
    if (!term) return;
    const row = document.createElement('div');
    row.className = 'gitem';
    const title = document.createElement('div'), body = document.createElement('div');
    title.className = 'gt';
    title.textContent = term[0];
    body.className = 'gd';
    const points = term[1].split('\n');
    if (points.length === 1) body.textContent = points[0];
    else {
      const list = document.createElement('ul');
      list.className = 'fact-list';
      for (const point of points) {
        const li = document.createElement('li');
        li.textContent = point;
        list.append(li);
      }
      body.append(list);
    }
    row.append(title,body);
    WikiLanguage.preview(row);
    return {title:title.textContent,body};
  }
  return {lookup,definition};
})();
