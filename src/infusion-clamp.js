// B456 roller clamp. The wheel controls position, never a continuous drug rate.
// Both the medication directory and infusion guide mount this same control.
(() => {
  'use strict';
  const panels = [...document.querySelectorAll('.iv-workspace')];
  if (!panels.length) return;
  const reference = 83;
  const storage = 'acme.infusion.weight';
  let kg = reference;
  try {
    const saved = Number(sessionStorage.getItem(storage));
    if (Number.isFinite(saved) && saved > 0) kg = saved;
  } catch { /* A local file can be opened without storage. */ }
  const clamp = n => Math.max(0, Math.min(100, n));
  const dropsFor = pct => pct <= 1 ? 0 : 5 * Math.round(24 * (pct / 100) ** 2);
  // Use at most two decimals, except for small values such as midazolam.
  // Never pass a display value back into a concentration or clamp calculation.
  const fmt = n => String(Number(n > 0 && n < .1 ? n.toPrecision(2) :
    (n + Number.EPSILON * n).toFixed(2)));
  const at = (node, selector, value) => {
    const el = node.querySelector(selector);
    if (el && el.textContent !== value) el.textContent = value;
  };
  // One forward calculation for the card, wheel and every proposed change.
  // Maintenance uses the first step at threshold. Ranges accept any step
  // inside the interval. Other rates are examples rounded to the nearest step.
  function solve(concentration, factor, desired, upper, maintenance) {
    const required = desired * factor / concentration;
    const last = upper == null ? required : upper * factor / concentration;
    const minimum = 5 * (maintenance || upper != null
      ? Math.ceil(required / 5 - 1e-9) : Math.round(required / 5 + 1e-9));
    const maximum = upper == null ? minimum : 5 * Math.floor(last / 5 + 1e-9);
    const low = Math.max(5,minimum), high = Math.min(120,maximum);
    const above = required > 120 + 1e-9, below = last < 5 - 1e-9;
    const valid = !above && !below && low <= high;
    const closest = Math.max(5, Math.min(120, 5 * Math.round((required + last) / 10 + 1e-9)));
    const drops = valid ? low : closest;
    const percent = Math.round(100 * Math.sqrt(drops / 120));
    return {valid, above, below, low, high, required, last, drops, percent,
      delivered:dropsFor(percent) / factor * concentration};
  }

  // Prefer a single change, keeping the prepared bag intact if possible.
  // A proposed amount is the total in a fresh mix, never an extra push.
  function findSetup(current, sets, bags, stock, scale, exampleMass, desired, upper, maintenance) {
    // Zero mass asks for a fresh mix, independent of an earlier manual entry.
    const fresh = current.bag > 0 && current.mass === 0;
    const rateTarget = maintenance || upper != null;
    let best;
    function consider(factor, bag, mass) {
      if (bag && !mass) return;
      const changeSet = current.factor !== factor;
      const changeBag = current.bag !== bag;
      const changeMass = current.mass !== mass;
      const changes = Number(changeSet) + Number(changeBag) + Number(changeMass);
      if (!changes || (best && changes > best.changes)) return;
      const c = bag ? mass * scale / (bag + mass / stock) : current.concentration;
      const match = solve(c, factor, desired, upper, maintenance);
      if (!match.valid || dropsFor(match.percent) !== match.low) return;
      const error = upper == null ? Math.abs(match.delivered / desired - 1) : 0;
      const cost = (changeMass ? 2 : changeBag ? 1 : 0) + (fresh ? 32 : 8) * error +
        (changeMass ? (fresh ? .06 : .25) * Math.abs(Math.log(mass / exampleMass)) : 0) +
        (changeBag ? .1 * Math.abs(Math.log(bag / current.bag)) : 0) +
        (changeSet ? .1 * Math.abs(Math.log(factor / current.factor)) : 0);
      if (!best || changes < best.changes || cost < best.cost) {
        best = {factor,bag,mass,match,changes,cost,changeSet,changeBag,changeMass};
      }
    }
    for (const factor of sets) consider(factor,current.bag,current.mass);
    if (!bags.length) return best;
    for (const size of bags) consider(current.factor,size,current.mass);
    if (best && best.cost < 2) return best;

    function checkDraws(factor,size) {
      consider(factor,size,exampleMass);
      // Invert R = (stock × draw / (bag + draw)) × drops / factor.
      // Check both sides of each 0.01mL syringe step at the rate boundaries.
      // A reference dose alone never justifies increasing the total to
      // reproduce an example rate. Real rate targets allow repeated draws.
      const headroom = stock * scale * 120 / factor - desired;
      if (headroom <= 0) return;
      const minimumDraw = size * desired / headroom;
      const maxDraw = rateTarget
        ? Math.max(exampleMass / stock,Math.ceil(minimumDraw))
        : exampleMass / stock;
      const seen = new Set();
      for (let drops = 5; drops <= 120; drops += 5) {
        for (const rate of upper == null ? [desired] : [desired,upper]) {
          const delta = stock * scale * drops / factor - rate;
          if (delta <= 0) continue;
          const draw = size * rate / delta;
          for (const step of [1,.5,.1,.01]) {
            for (const rounded of [Math.floor(draw / step),Math.ceil(draw / step)]) {
              const ml = Math.round(rounded * step * 100) / 100;
              if (ml <= 0 || ml > maxDraw + 1e-9 || seen.has(ml)) continue;
              seen.add(ml);
              consider(factor,size,Number((stock * ml).toFixed(4)));
            }
          }
        }
      }
    }
    checkDraws(current.factor,current.bag);
    if (best) return best;
    for (const factor of sets) {
      for (const size of bags) {
        consider(factor,size,current.mass);
        if (factor === current.factor || size === current.bag) checkDraws(factor,size);
      }
    }
    if (!best) for (const factor of sets) for (const size of bags) checkDraws(factor,size);
    return best;
  }

  // Use the expanded layout as the drawing surface in both directions.
  // The clamp clears the setup row before the readings spread out.
  function setupEditorMotion(panel, editor, wheel) {
    if (!CSS.supports('selector(details::details-content)') || !panel.animate) return;
    const summary = editor.querySelector('summary');
    const fields = [...panel.querySelectorAll('.iv-values>div,.iv-edit-name,.iv-unreachable')];
    const caption = panel.querySelector('.iv-device>span');
    let running;
    function measure() {
      const box = panel.getBoundingClientRect();
      const rtl = getComputedStyle(panel).direction === 'rtl';
      function bounds(el) {
        const r = el.getBoundingClientRect();
        return {left:r.left-box.left,top:r.top-box.top,height:r.height,width:r.width,
          edge:rtl ? r.right-box.right : r.left-box.left};
      }
      return {height:box.height,clamp:bounds(wheel),cells:fields.map(bounds)};
    }
    function settle() {
      if (!running) return;
      running.forEach(animation => animation.cancel());
      running = null;
      editor.classList.remove('iv-moving');
    }
    summary.addEventListener('click', event => {
      if (event.defaultPrevented || matchMedia('(prefers-reduced-motion: reduce)').matches ||
          !summary.getClientRects().length) {
        settle();
        return;
      }
      event.preventDefault();
      if (running) {
        editor.open = !editor.open;
        running.forEach(animation => animation.reverse());
        return;
      }
      // A tap may arrive before the single dose switch has settled.
      const card = panel.closest('.med-indications');
      if (card?.querySelector('.med-mode.is-changing')) {
        for (const animation of card.getAnimations({subtree:true})) {
          if (animation.id === 'dose-switch') animation.finish();
        }
      }
      const before = measure();
      editor.open = !editor.open;
      const after = measure();
      const [small,large] = editor.open ? [before,after] : [after,before];
      editor.classList.add('iv-moving');
      const total = 380;
      running = [];
      function tween(el, from, to, delay, duration, easing = 'cubic-bezier(.32,.08,.2,1)') {
        const animation = el.animate([from,to],{
          duration,delay,endDelay:total-delay-duration,easing,fill:'both',id:'mix-disclosure'
        });
        if (!editor.open) {
          animation.currentTime = total;
          animation.playbackRate = -1;
          animation.play();
        }
        running.push(animation);
      }
      tween(panel,{height:small.height+'px'},{height:large.height+'px'},0,total);
      const a = small.clamp, b = large.clamp;
      if (b.height) {
        // The artwork and its pointer target share a center and scale.
        const x = a.left-b.left+(a.width-b.width)/2;
        const y = a.top-b.top+(a.height-b.height)/2;
        const start = a.height
          ? {transform:'translate('+x+'px,'+y+'px) scale('+a.height/b.height+')',opacity:1}
          : {transform:'translateY(-16px) scale(.85)',opacity:0};
        tween(wheel,start,{transform:'none',opacity:1},0,330);
        tween(caption,{opacity:0},{opacity:1},205,160);
      }
      fields.forEach((el,i) => {
        const from = small.cells[i], to = large.cells[i];
        if (!from.height || !to.height) return;
        const x = from.edge-to.edge, y = from.top-to.top;
        if (Math.abs(x)+Math.abs(y) < .25) return;
        const delay = el.matches('.iv-quick-clamp') ? 95 : el.matches('.iv-quick-set') ? 135 :
          el.matches('.iv-quick-bag') ? 155 : 0;
        tween(el,{transform:'translate('+x+'px,'+y+'px)'},{transform:'none'},delay,total-delay);
      });
      for (const el of panel.querySelectorAll('.iv-console,.iv-tools,.iv-math')) {
        tween(el,{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'none'},65,220);
      }
      running[0].onfinish = settle;
    });
  }

  // A casualty has one weight. Each medication keeps its own tubing and wheel.
  const controls = panels.map(init);
  function updateWeight(value, field) {
    kg = value;
    try { sessionStorage.setItem(storage, String(kg)); } catch {}
    for (const item of controls) {
      if (!item.weight) continue;
      if (item.weight !== field) item.weight.value = kg;
      item.refresh();
    }
  }
  function init(panel) {
    const {unit, maintenance, weighted, perKg, referenceUnit} = panel.dataset;
    const band = panel.dataset.band?.split(',').map(Number);
    const referenceDose = panel.querySelector('[data-range]')?.dataset.range;
    const interval = (a,b) => !b || a === b ? a :
      WikiLanguage.text('[1] to [2]').replace('[1]',a).replace('[2]',b);
    const pctFor = drops => Math.round(100 * Math.sqrt(drops / 120));
    const weight = panel.querySelector('.iv-weight');
    const set = panel.querySelector('.iv-set');
    const bag = panel.querySelector('.iv-bag');
    const amount = panel.querySelector('.iv-amount');
    const massUnit = amount?.nextElementSibling.textContent;
    const stock = Number(panel.dataset.stock);
    const scale = Number(panel.dataset.scale);
    const referenceMass = Number(amount?.defaultValue);
    const initialBag = bag?.querySelector('[selected]').value;
    const states = panel.querySelectorAll('.iv-status span');
    const locks = [...panel.querySelectorAll('.iv-lock')];
    const locked = () => set.disabled && bag?.disabled;
    function labelLocks() {
      for (const button of locks) {
        const forSet = button.classList.contains('iv-lock-set');
        const held = (forSet ? set : bag).disabled;
        const key = forSet ? (held ? 'Unlock drip set' : 'Lock drip set')
          : (held ? 'Unlock saline bag' : 'Lock saline bag');
        button.setAttribute('aria-pressed',String(held));
        button.title = WikiLanguage.text(key);
        button.setAttribute('aria-label',button.title);
      }
    }
    const wheel = panel.querySelector('.iv-clamp');
    const track = panel.querySelector('.iv-track');
    const stepButtons = panel.querySelectorAll('.iv-stepper button');
    for (const button of stepButtons) {
      button.addEventListener('click', () => move(position + Number(button.dataset.step)));
    }
    const toggle = panel.querySelector('.iv-toggle');
    const target = panel.querySelector('.iv-target');
    const warning = panel.querySelector('.iv-unreachable');
    const guide = panel.closest('.infusion-guide');
    const editor = panel.querySelector('.iv-editor');
    setupEditorMotion(panel,editor,wheel);
    const fix = panel.querySelector('.iv-fix');
    const factors = [...set.options].map(option => Number(option.value));
    const sizes = bag ? [...bag.options].map(option => Number(option.value)) : [];
    let correction;
    function offerFix() {
      const current = {factor:Number(set.value),bag:Number(bag?.value || 0),
        mass:amount ? Number((quantity / scale).toFixed(4)) : 0,concentration};
      correction = findSetup(current,set.disabled ? [current.factor] : factors,
        bag?.disabled ? [current.bag] : sizes,stock,scale,referenceMass,desired,upper,maintenance);
      const blocked = !correction && (set.disabled || bag?.disabled);
      fix.hidden = !correction;
      // If a lock prevents a match, show the alternative as text only.
      // No click on a suggested mix can ever override a locked supply.
      const choice = blocked ? findSetup(current,factors,sizes,stock,scale,referenceMass,
        desired,upper,maintenance) : correction;
      warning.querySelector('.iv-blocked').hidden = !blocked || !choice;
      warning.querySelector('.iv-no-fix').hidden = !!choice;
      const alternatives = warning.querySelectorAll('.iv-alternative');
      alternatives.forEach(row => { row.hidden = true; });
      if (!choice) return;
      const {factor,bag:size,mass,match,changeSet,changeBag,changeMass} = choice;
      let i = 0;
      for (const [key,changed,value] of [['set',changeSet,factor + 'gtt/mL'],
        ['bag',changeBag,size + 'mL'],['mass',changeMass,changeMass ? mass + massUnit + ' (' + fmt(mass / stock) + 'mL)' : '']]) {
        const row = blocked ? alternatives[i++] : fix.querySelector('.iv-fix-' + key);
        row.hidden = !changed;
        at(row,'bdi',value);
      }
      if (blocked) return;
      at(fix,'.iv-fix-result',match.drops + 'gtt/min · ' + match.percent + '% · ' +
        fmt(match.delivered) + unit + '/min');
    }
    fix.addEventListener('click', () => {
      if (!correction || canReach || panel.classList.contains('iv-invalid')) return;
      if (!set.disabled) set.value = correction.factor;
      if (bag) {
        if (!bag.disabled) bag.value = correction.bag;
        amount.value = correction.mass;
      }
      changeMix();
      editor.querySelector('summary').focus({preventScroll:true});
    });
    const initial = Number(panel.dataset.position);
    let quantity = Number(panel.dataset.quantity), volume = Number(panel.dataset.volume);
    let concentration = quantity / volume;
    // A total dose does not specify how quickly to deliver it. Hold the
    // original example rate constant when changing the bag or drip set.
    const example = concentration * dropsFor(initial) / Number(set.querySelector('[selected]').value);
    let position = initial, suggested, desired, upper, canReach, lowStep, highStep;
    if (weight) weight.value = kg;
    // Carry a mix between its card and guide in this tab. Always recalculate
    // the suggested wheel position against the current casualty on arrival.
    const mixKey = 'acme.infusion.B456.' + panel.dataset.recipe;
    // Save the last valid manual amount even while the field is empty.
    // A fresh calculation is derived from the supplies on arrival.
    let manualMass = referenceMass;
    function rememberMix() {
      try {
        sessionStorage.setItem(mixKey, JSON.stringify({set:set.value, bag:bag?.value,
          setLocked:set.disabled, bagLocked:bag?.disabled,
          amount:amount ? manualMass : null}));
      } catch { /* Local files can be opened without storage. */ }
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem(mixKey));
      if (saved && [...set.options].some(o => o.value === saved.set)) {
        set.value = saved.set;
        set.disabled = saved.setLocked === true;
        if (bag && [...bag.options].some(o => o.value === saved.bag) &&
            Number.isFinite(saved.amount) && saved.amount >= Number(amount.min)) {
          bag.value = saved.bag;
          bag.disabled = saved.bagLocked === true;
          manualMass = saved.amount;
          amount.value = manualMass;
        }
      }
    } catch { /* Use the B456 example. */ }

    function readMix() {
      if (!amount) return true;
      const mass = amount.valueAsNumber;
      // The registry adds all draws to the saline already in the bag.
      // fn_infusionDrawResolve rounds syringe volume to hundredths of a mL.
      const draw = Math.round(mass / stock * 100 + 1e-9) / 100;
      const valid = mass >= Number(amount.min) && Number.isFinite(draw * stock * scale);
      panel.classList.toggle('iv-invalid',!valid);
      panel.querySelector('.iv-error').hidden = valid;
      if (!valid) return false;
      volume = Number(bag.value) + draw;
      const added = draw * stock;
      if (!locked()) manualMass = Number(added.toFixed(4));
      quantity = added * scale;
      concentration = quantity / volume;
      const label = String(Number(added.toFixed(4))) + massUnit;
      at(panel,'.iv-mass',label);
      panel.querySelector('.iv-added').hidden = label === referenceDose;
      panel.querySelector('.iv-into').hidden = label !== referenceDose;
      panel.querySelector('.iv-original').hidden = bag.value === initialBag;
      at(panel,'.iv-add',label);
      at(panel,'.iv-draw',fmt(draw) + 'mL');
      at(panel,'.iv-size',bag.value + 'mL');
      at(panel,'.iv-product b',label + '/' + fmt(volume) + 'mL');
      at(panel,'.iv-strength b',fmt(concentration) + unit + '/mL');
      at(panel,'.iv-eq-draw',label + ' ÷ ' + stock + massUnit + '/mL = ' + fmt(draw) + 'mL');
      at(panel,'.iv-eq-volume',bag.value + 'mL + ' + fmt(draw) + 'mL = ' + fmt(volume) + 'mL');
      at(panel,'.iv-concentration',fmt(quantity) + unit + ' ÷ ' + fmt(volume) + 'mL ≈ ' + fmt(concentration) + unit + '/mL');
      return true;
    }

    function refresh(keepWheel = false) {
      labelLocks();
      if (referenceDose) {
        const dose = interval(...referenceDose.split(' to '));
        // Let a narrow dose column wrap before the unit, never inside it.
        const label = panel.querySelector('[data-range]');
        const unitStart = dose.search(/(?:mcg|mg|mL|g)(?:\/|$)/);
        if (unitStart > 0) {
          if (label.textContent !== dose || !label.querySelector('wbr')) {
            label.replaceChildren(dose.slice(0,unitStart),document.createElement('wbr'),dose.slice(unitStart));
          }
        } else at(panel,'[data-range]',dose);
        if (guide) at(guide,'.infusion-summary b',dose);
        if (perKg) {
          const values = perKg.split(',').map(value => fmt(Number(value) * kg));
          const scaled = interval(...values) + referenceUnit;
          at(panel,'.iv-scaled bdi',scaled);
          at(panel,'.iv-eq-weight',fmt(kg) + 'kg × (' + dose + ') ≈ ' + scaled);
        }
      }
      desired = example;
      if (maintenance) {
        desired = Number(maintenance) * (weighted === '1' ? kg / reference : 1);
        const estimate = '≈' + fmt(desired) + 'mg/min';
        at(panel,'.iv-estimate strong',estimate);
        if (guide) at(guide,'.infusion-summary b',estimate);
        at(panel,'.iv-eq-target',(weighted === '1'
          ? fmt(kg) + 'kg ÷ 83kg × ' + fmt(Number(maintenance)) + 'mg/min ' : '')
          + estimate + ' ≈ ' + fmt(desired * 60) + 'mg/h');
      } else if (band) {
        desired = band[0] * (perKg ? kg : 1);
        upper = band[1] * (perKg ? kg : 1);
      }
      if (amount) {
        const auto = locked();
        if (auto) {
          const factor = Number(set.value), size = Number(bag.value);
          const recipe = findSetup({factor,bag:size,mass:0},[factor],[size],
            stock,scale,referenceMass,desired,upper,maintenance);
          // Without a solution, retain the reference for the flow warning.
          amount.value = recipe?.mass ?? referenceMass;
        } else if (panel.classList.contains('iv-no-recipe')) {
          amount.value = manualMass;
        }
        amount.readOnly = auto;
        panel.querySelector('.iv-manual-amount').hidden = auto;
        panel.querySelector('.iv-lock-hint').hidden = auto;
        panel.querySelector('.iv-auto-amount').hidden = !auto;
      }
      if (!readMix()) return;
      const solution = solve(concentration,Number(set.value),desired,upper,maintenance);
      const {required,last,low,high,above,below,drops} = solution;
      canReach = solution.valid;
      suggested = solution.percent;
      lowStep = low;
      highStep = high;
      at(panel,'.iv-kg',fmt(kg) + 'kg');
      at(panel,'.iv-quick-set strong',set.value + 'gtt/mL');
      for (const button of stepButtons) {
        button.setAttribute('aria-label',WikiLanguage.text('Clamp') + (button.dataset.step === '1' ? ' +1%' : ' −1%'));
      }
      const noRecipe = !!locked() && !canReach;
      panel.classList.toggle('iv-no-recipe',noRecipe);
      if (noRecipe) {
        at(panel,'.iv-add','—');
        at(panel,'.iv-draw','');
      }
      correction = null;
      if (!canReach) offerFix();
      target.hidden = !canReach;
      warning.hidden = canReach;
      const reasons = warning.querySelectorAll('.iv-reason b');
      reasons[0].hidden = !above;
      reasons[1].hidden = !below;
      reasons[2].hidden = above || below;
      const limits = (a,b,suffix='') => interval(fmt(a) + suffix,fmt(b) + suffix);
      at(target,'b',canReach ? limits(suggested,pctFor(high),'%') + ' · ' + limits(low,high) + 'gtt/min' : '');
      at(panel,'.iv-eq-required','(' + limits(desired,upper ?? desired) + ' × ' + fmt(volume) +
        ' ÷ ' + fmt(quantity) + ') × ' + set.value + ' ≈ ' + limits(required,last) + 'gtt/min');
      at(panel,'.iv-eq-setting',canReach ? limits(low,high) + 'gtt/min · √(' + drops + ' ÷ 120) ≈ ' + suggested + '%' :
        WikiLanguage.text('No matching setting'));
      move(keepWheel ? position : suggested);
    }
    listen(window,'wiki-language-change', () => refresh(true));
    function move(value) {
      position = clamp(value);
      const drops = dropsFor(position);
      const flow = drops / Number(set.value);
      const delivered = flow * concentration;
      const rate = fmt(delivered) + unit + '/min';
      const percent = Math.round(position);
      const seconds = flow ? Math.round(Number(volume) * 60 / flow) : 0;
      const mins = Math.floor(seconds / 60), rest = seconds % 60;
      const time = flow ? mins + (mins === 1 ? 'min' : 'mins') + (rest ? ' ' + rest + 's' : '') : '—';
      track.style.setProperty('--wheel-y', (84.9 - .663 * position) + '%');
      wheel.setAttribute('aria-valuenow', String(percent));
      wheel.setAttribute('aria-valuetext', percent + '% · ' + drops + 'gtt/min · ' + rate);
      at(panel,'.iv-percent',percent + '%');
      at(panel,'.iv-drops',drops + 'gtt/min');
      at(panel,'.iv-rate',rate);
      stepButtons[0].disabled = percent === 0;
      stepButtons[1].disabled = percent === 100;
      at(panel,'.iv-flow',fmt(flow * 60) + 'mL/h');
      at(panel,'.iv-duration',time);
      toggle.firstElementChild.hidden = !drops;
      toggle.lastElementChild.hidden = !!drops;
      at(panel,'.iv-eq-clamp','120 × (' + percent + '%)² ≈ ' + drops + 'gtt/min');
      at(panel,'.iv-eq-flow',drops + ' ÷ ' + set.value + ' ≈ ' + fmt(flow) + 'mL/min');
      at(panel,'.iv-eq-dose',fmt(quantity) + ' ÷ ' + fmt(volume) + ' × ' + drops + ' ÷ ' + set.value + ' ≈ ' + rate);
      // Distance is in B456 drip steps, never an invented dose margin.
      // Compare a band against both ends, or a single example against the
      // closest setting computed above. A closed or blocked line cannot match.
      const delta = drops < lowStep ? drops - lowStep : drops > highStep ? drops - highStep : 0;
      const steps = Math.abs(delta) / 5;
      const state = !canReach || !drops || steps > 1 ? 'off' : steps ? 'near' : 'match';
      panel.dataset.rateState = state;
      panel.style.setProperty('--rate-tint', !canReach || !drops ? '23%' : Math.min(23, 12 + 2 * steps) + '%');
      states.forEach((el,i) => { el.hidden = !canReach || i !== 1 + Math.sign(delta); });
    }
    if (weight) {
      weight.addEventListener('input', () => {
        if (weight.validity.valid) updateWeight(weight.valueAsNumber, weight);
      });
      weight.addEventListener('blur', () => { weight.value = kg; });
      weight.addEventListener('keydown', event => {
        if (event.key === 'Enter') weight.blur();
      });
    }
    function changeMix() {
      refresh();
      rememberMix();
    }
    for (const button of locks) {
      const field = button.classList.contains('iv-lock-set') ? set : bag;
      button.addEventListener('click', () => {
        field.disabled = !field.disabled;
        changeMix();
      });
    }
    set.addEventListener('change',changeMix);
    if (amount) {
      bag.addEventListener('change',changeMix);
      amount.addEventListener('input',changeMix);
      amount.addEventListener('keydown', event => {
        if (event.key === 'Enter') amount.blur();
      });
      amount.addEventListener('blur', () => {
        if (panel.classList.contains('iv-invalid')) return;
        amount.value = Number((quantity / scale).toFixed(4));
      });
    }
    if (target) {
      target.addEventListener('click', () => move(suggested));
      // A fast flick on the clamp can suppress the next synthetic click on
      // phones. Accept a deliberate tap, but never a pan across the target.
      let tap;
      target.addEventListener('pointerdown', event => {
        tap = event.pointerType === 'touch' && event.isPrimary ? event : null;
      });
      target.addEventListener('pointercancel', () => { tap = null; });
      target.addEventListener('pointerup', event => {
        if (tap?.pointerId === event.pointerId &&
            Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) < 8) move(suggested);
        tap = null;
      });
    }
    toggle.addEventListener('click', () => move(dropsFor(position) ? 0 : 100));
    panel.querySelector('.iv-reset').addEventListener('click', () => {
      if (!set.disabled) set.value = set.querySelector('[selected]').value;
      if (amount) {
        manualMass = referenceMass;
        amount.value = manualMass;
        if (!bag.disabled) bag.value = bag.querySelector('[selected]').value;
      }
      try { sessionStorage.removeItem(mixKey); } catch {}
      position = initial;
      if (weight) updateWeight(reference);
      else refresh();
      if (set.disabled || bag?.disabled) rememberMix();
    });
    // Use B456's finest Scroll step (0.01). The browser delivers each
    // tick to this one handler, so rapid ticks need no duplicate filtering.
    let drag = null, latched = null;
    wheel.addEventListener('wheel', event => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      if (drag || latched) return;
      move(position - Math.sign(event.deltaY));
    },{passive:false});
    wheel.addEventListener('keydown', event => {
      const values = {ArrowUp:position+1, ArrowRight:position+1, ArrowDown:position-1,
        ArrowLeft:position-1, PageUp:position+10, PageDown:position-10, Home:0, End:100};
      if (!(event.key in values) || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      move(values[event.key]);
    });
    function seek(event) {
      const box = track.getBoundingClientRect();
      if (!box.height) return;
      // Grabbing the wheel keeps its initial setting. On the compact track,
      // allow one pixel per percent so every setting can be reached.
      const held = drag || latched;
      if (held?.grip != null) {
        const travel = Math.max(100, .663 * box.height);
        move(Math.round(held.grip + (held.y - event.clientY) * 100 / travel));
        return;
      }
      move(Math.round((.849 - (event.clientY - box.top) / box.height) * 100 / .663));
    }
    function release() {
      drag = null;
      latched = null;
      wheel.classList.remove('is-held');
    }
    wheel.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType === 'mouse') event.preventDefault();
      wheel.focus({preventScroll:true});
      if (latched) { seek(event); release(); return; }
      wheel.setPointerCapture(event.pointerId);
      drag = {id:event.pointerId, y:event.clientY, start:event.timeStamp, moved:false};
      const box = track.getBoundingClientRect();
      const center = box.top + box.height * (.849 - .00663 * position);
      if (Math.abs(event.clientY - center) <= box.height * .08) drag.grip = position;
      wheel.classList.add('is-held');
      seek(event);
    });
    wheel.addEventListener('pointermove', event => {
      if (!latched && event.pointerId !== drag?.id) return;
      const before = position;
      seek(event);
      if (drag && (position !== before || Math.abs(event.clientY - drag.y) > 3)) drag.moved = true;
    });
    wheel.addEventListener('pointerup', event => {
      if (event.pointerId !== drag?.id) return;
      if (event.pointerType === 'mouse' && !drag.moved && event.timeStamp - drag.start < 250) {
        latched = drag;
        drag = null;
      } else release();
    });
    wheel.addEventListener('pointercancel',release);
    wheel.addEventListener('pointerleave', () => { if (latched) release(); });
    wheel.addEventListener('blur',release);
    wheel.addEventListener('keydown', event => { if (event.key === 'Escape') release(); });
    panel.classList.add('iv-ready');
    refresh();
    return {weight,refresh};
  }
})();
