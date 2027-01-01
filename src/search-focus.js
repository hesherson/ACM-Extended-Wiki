// Search intent lasts for one navigation, including a change of guide in
// the offline reader. Never store the highlight in history or saved text.
const SearchFocus = (() => {
  let pending;
  const rows = 'p,li,dd,td,.table-value,figcaption,.gd,.item-actions,.gear-weight,.item-place,.med-brief,.med-dose-row,.iv-estimate,.iv-quick-clamp,.iv-quick-set,.med-use,.pair-interaction,#opt-text';
  const clean = s => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/[^\p{L}\p{N}%]+/gu,' ').trim();
  const words = s => new Set(clean(s).split(' ').filter(t=>t.length>1 && !/^(?:of|an|in|to|on|and|the|is|for|can|it|with|you|your|or|as|are|how|do|what)$/.test(t)));
  function similarity(a,b) {
    if (!a.size || !b.size) return 0;
    let shared = 0;
    for (const word of a) if (b.has(word)) shared++;
    return 2*shared/(a.size+b.size);
  }
  function select(scope,request) {
    const {kind,answers,terms} = request;
    // Preserve inline glossary links, button targets and snippet ranges.
    const candidates = [...scope.querySelectorAll(rows)].filter(node =>
      !node.closest('nav,aside,button,summary:not(.item-card),.reader-save,.related-links') &&
      !node.querySelector(rows) && node.getClientRects().length && node.textContent.trim());
    const visible = selector => [...scope.querySelectorAll(selector)].filter(n=>n.getClientRects().length);
    const drug = scope.matches('.drug');
    const selector = {
      dose:'.med-dose',peak:'.med-peak',duration:'.med-plateau',warning:'.med-caution',
      interaction:'.med-related',infusion:'.iv-estimate',effect:'.med-effect',purpose:'.med-effect'
    }[kind];
    let targets = [];
    if (request.anchor?.id.startsWith('opt-') && scope.querySelector('#opt-text')) {
      targets = visible('#opt-meta span:first-child,#opt-text');
    } else if (drug) {
      const estimates = visible('.iv-estimate');
      if (estimates.length && !['warning','interaction','effect'].includes(kind)) {
        targets = estimates;
      } else if (['dose','peak','duration'].includes(kind)) {
        const indications = visible('.med-indication');
        const matches = indications.filter(group => {
          const title = clean(group.querySelector('.med-use')?.textContent || '');
          return title && answers.some(line => line.startsWith(title));
        });
        const groups = matches.length ? matches : indications;
        targets = groups.flatMap(group => [...group.querySelectorAll(selector)]).filter(el=>el.getClientRects().length);
      } else targets = visible(selector || '.med-effect');
    } else if (scope.matches('.item-panel,.item-slot')) {
      targets = visible(kind === 'weight' ? '.gear-weight' : kind === 'location' ?
        '.item-place,[id$="-places"]' : '.item-use,[id$="-purpose"]');
    }
    if (!targets.length) {
      const cues = answers.map(words);
      const phrases = new Set();
      for (const cue of cues) {
        const list = [...cue];
        for (let i=2;i<list.length;i++) phrases.add(list.slice(i-2,i+1).join(' '));
      }
      const query = words(terms);
      const ranked = candidates.map(node => {
        const text = clean(node.innerText);
        const tokens = words(text);
        const direct = text.length>9 && answers.some(a=>a===text || a.includes(text) || text.includes(a));
        const match = Math.max(0,...cues.map(cue=>similarity(cue,tokens)));
        // Captions and menu buttons repeat the topic name. Give prose the
        // lead unless a reader actually asked for an action or photo.
        const ancillary = node.matches('figcaption,.item-actions') && !['action','how'].includes(kind);
        const sequence = [...tokens].join(' ');
        const phrase = [...phrases].some(group=>sequence.includes(group));
        const score = match + (phrase ? .35 : 0) + similarity(query,tokens)*(cues.length ? .22 : .7);
        return {node,score:(direct ? 2 : 0)+score*(ancillary ? .28 : 1)};
      }).sort((a,b)=>b.score-a.score);
      const best = ranked[0]?.score || 0;
      if (best>.18) {
        const start = ranked[0].node.getBoundingClientRect().top;
        targets = ranked.filter(r=>r.score>=best*.76 &&
          Math.abs(r.node.getBoundingClientRect().top-start)<innerHeight*.55).slice(0,2).map(r=>r.node);
      }
      else {
        const heading = request.anchor?.matches('h1,h2,h3,h4,dt,summary') ? request.anchor : null;
        if (heading) targets = [heading];
      }
    }
    const peers = candidates.filter(node=>!targets.some(t=>t.contains(node)||node.contains(t)));
    // Don't dim unrelated medication cards, or another procedure under
    // the same lesson when a broad search chose a particular item.
    const block = targets[0]?.closest('.item-entry,.gitem,#opt-meta') || scope;
    return {targets,peers:peers.filter(node=>block.contains(node))};
  }

  function mount(view) {
    let marked = [], timer;
    function clear() {
      view.clearTimeout(timer);
      for (const el of marked) el.classList.remove('search-hit','search-muted');
      marked = [];
      view.searchJump = false;
    }
    function receive() {
      const job = pending;
      if (!job || job.file!==view.slug+'.html' || location.hash!==job.hash) return;
      pending = null;
      clear();
      view.searchJump = true;
      // The guide expands the requested lesson, positions its anchor and
      // translates it before we measure the selected sentence.
      function selectAnswer() {
        if (location.hash!==job.hash || performance.now()-job.time>4000) return clear();
        let first;
        const pair = job.hash.includes('+');
        const interaction = pair && document.querySelector('.pair-interaction[data-pair]:not([hidden])');
        if (interaction && interaction.getClientRects().length && interaction.textContent.trim()) {
          interaction.classList.add('search-hit');
          marked.push(interaction);
          first = interaction;
        }
        const panels = document.querySelectorAll('#item-detail[open] .item-panel');
        const scopes = new Set();
        for (const [i,id] of job.hash.slice(1).split('+').entries()) {
          const anchor = document.getElementById(id);
          if (!anchor) continue;
          const scope = panels[i] || anchor.closest('.item-entry,.item-slot,.drug,.gitem,.lesson-step,.sec') ||
            anchor.closest('article,section') || anchor;
          if (scopes.has(scope)) continue;
          scopes.add(scope);
          const {targets,peers} = select(scope,{...job,anchor});
          if (!targets.length) continue;
          const focused = targets.find(node=>node.matches('dd,dd *'));
          const label = focused?.closest('dd')?.previousElementSibling;
          if (label?.matches('dt')) targets.push(label);
          for (const node of targets) node.classList.add('search-hit');
          for (const node of peers) node.classList.add('search-muted');
          marked.push(...targets,...peers);
          first ||= targets[0];
        }
        if (!first) return clear();
        if (!pair && !first.closest('dialog')) {
          const box = first.getBoundingClientRect();
          const top = window.innerWidth<1200 ? document.querySelector('#secbar')?.getBoundingClientRect().bottom || 90 : 56;
          if (first.closest('.lesson-active,.page-glossary')) {
            window.scrollBy({top:box.top-Math.max(top+8,(innerHeight+top-box.height)/2),behavior:'instant'});
            view.flashText(marked.filter(node=>node.classList.contains('search-hit')));
          } else if (box.top<top || box.bottom>innerHeight-20) {
            first.scrollIntoView({block:'center',behavior:'instant'});
          }
        }
        timer = view.setTimeout(clear,2700);
      }
      if (document.querySelector('main.lesson-active') || document.documentElement.dataset.linkMove === 'layout') view.atLanding(selectAnswer);
      else view.requestAnimationFrame(() => view.requestAnimationFrame(selectAnswer));
    }
    view.cleanup(clear);
    view.listen(window,'hashchange',()=>{clear();receive();});
    view.listen(window,'keydown',event=>{if(event.key==='Escape') clear();});
    view.listen(document,'pointerdown',clear,{passive:true});
    view.afterMount(receive);
    return (href,question,lines) => {
      const url = new URL(href,location.href);
      if (!url.hash) return;
      const answers = lines.map(clean).filter(Boolean);
      pending = {file:url.pathname.split('/').pop(),hash:url.hash,answers,time:performance.now(),
        kind:question.kind,terms:question.typed};
      // Repeat links within a guide also pass through the reader's landing event.
      if (!document.getElementById(url.hash.slice(1))?.closest('main.lesson-active,main.page-glossary')) receive();
    };
  }
  return {mount};
})();
