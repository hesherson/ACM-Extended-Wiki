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
    const wheel = panel.querySelector('.iv-clamp');
    const track = panel.querySelector('.iv-track');
    const toggle = panel.querySelector('.iv-toggle');
    const target = panel.querySelector('.iv-target');
    const warning = panel.querySelector('.iv-unreachable');
    const guide = panel.closest('.infusion-guide');
    const initial = Number(panel.dataset.position);
    let quantity = Number(panel.dataset.quantity), volume = Number(panel.dataset.volume);
    let concentration = quantity / volume;
    // A total dose does not specify how quickly to deliver it. Hold the
    // original example rate constant when changing the bag or drip set.
    const example = concentration * dropsFor(initial) / Number(set.querySelector('[selected]').value);
    let position = initial, suggested, desired, upper, canReach;
    if (weight) weight.value = kg;
    // Carry a mix between its card and guide in this tab. Always recalculate
    // the suggested wheel position against the current casualty on arrival.
    const mixKey = 'acme.infusion.B456.' + panel.dataset.recipe;
    function rememberMix() {
      if (panel.classList.contains('iv-invalid')) return;
      try {
        sessionStorage.setItem(mixKey, JSON.stringify({set:set.value, bag:bag?.value,
          amount:amount ? Number((quantity / Number(panel.dataset.scale)).toFixed(4)) : null}));
      } catch { /* Local files can be opened without storage. */ }
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem(mixKey));
      if (saved && [...set.options].some(o => o.value === saved.set)) {
        set.value = saved.set;
        if (bag && [...bag.options].some(o => o.value === saved.bag) &&
            Number.isFinite(saved.amount) && saved.amount >= Number(amount.min)) {
          bag.value = saved.bag;
          amount.value = saved.amount;
        }
      }
    } catch { /* Use the B456 example. */ }

    function readMix() {
      if (!amount) return true;
      const mass = amount.valueAsNumber;
      // The registry adds all draws to the saline already in the bag.
      // fn_infusionDrawResolve rounds syringe volume to hundredths of a mL.
      const draw = Math.round(mass / stock * 100 + 1e-9) / 100;
      const valid = mass >= Number(amount.min) && Number.isFinite(draw * stock * Number(panel.dataset.scale));
      panel.classList.toggle('iv-invalid',!valid);
      panel.querySelector('.iv-error').hidden = valid;
      if (!valid) return false;
      volume = Number(bag.value) + draw;
      const added = draw * stock;
      quantity = added * Number(panel.dataset.scale);
      concentration = quantity / volume;
      const label = String(Number(added.toFixed(4))) + massUnit;
      at(panel,'.iv-product b',label + '/' + fmt(volume) + 'mL');
      at(panel,'.iv-strength b',fmt(concentration) + unit + '/mL');
      at(panel,'.iv-eq-draw',label + ' ÷ ' + stock + massUnit + '/mL = ' + fmt(draw) + 'mL');
      at(panel,'.iv-eq-volume',bag.value + 'mL + ' + fmt(draw) + 'mL = ' + fmt(volume) + 'mL');
      at(panel,'.iv-concentration',fmt(quantity) + unit + ' ÷ ' + fmt(volume) + 'mL ≈ ' + fmt(concentration) + unit + '/mL');
      return true;
    }

    function refresh(keepWheel = false) {
      if (!readMix()) return;
      if (referenceDose) {
        const dose = interval(...referenceDose.split(' to '));
        at(panel,'[data-range]',dose);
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
      // Evaluate full precision against all achievable 5gtt/min steps.
      // Maintenance needs the first step at or above threshold. A bounded
      // interval may start below 5 or end above 120 and still contain steps.
      const required = desired * Number(set.value) / concentration;
      const last = band ? upper * Number(set.value) / concentration : required;
      // Avoid dropping half steps (7.5 becoming 7.499999999999999).
      const minimum = 5 * (maintenance || band ? Math.ceil(required / 5 - 1e-9) : Math.round(required / 5 + 1e-9));
      const maximum = band ? 5 * Math.floor(last / 5 + 1e-9) : minimum;
      const low = Math.max(5,minimum), high = Math.min(120,maximum);
      const above = required > 120 + 1e-9, below = last < 5 - 1e-9;
      canReach = !above && !below && low <= high;
      const closest = Math.max(5, Math.min(120, 5 * Math.round((required + last) / 10 + 1e-9)));
      const drops = canReach ? low : closest;
      suggested = pctFor(drops);
      target.hidden = !canReach;
      warning.hidden = canReach;
      const reasons = warning.querySelectorAll('b');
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
      at(panel,'.iv-flow',fmt(flow * 60) + 'mL/h');
      at(panel,'.iv-duration',time);
      toggle.firstElementChild.hidden = !drops;
      toggle.lastElementChild.hidden = !!drops;
      at(panel,'.iv-eq-clamp','120 × (' + percent + '%)² ≈ ' + drops + 'gtt/min');
      at(panel,'.iv-eq-flow',drops + ' ÷ ' + set.value + ' ≈ ' + fmt(flow) + 'mL/min');
      at(panel,'.iv-eq-dose',fmt(quantity) + ' ÷ ' + fmt(volume) + ' × ' + drops + ' ÷ ' + set.value + ' ≈ ' + rate);
      panel.querySelector('.iv-current').hidden = canReach && position === suggested;
      const under = delivered < desired - 1e-9, over = band && delivered > upper + 1e-9;
      panel.classList.toggle('iv-short', !canReach || !!((maintenance || band) && under || over));
      if (maintenance) panel.querySelector('.iv-below').hidden = !under || !canReach;
      if (band) {
        panel.querySelector('.iv-under').hidden = !canReach || !under;
        panel.querySelector('.iv-over').hidden = !canReach || !over;
        panel.querySelector('.iv-within').hidden = !canReach || under || over;
      }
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
    set.addEventListener('change',changeMix);
    if (amount) {
      bag.addEventListener('change',changeMix);
      amount.addEventListener('input',changeMix);
      amount.addEventListener('keydown', event => {
        if (event.key === 'Enter') amount.blur();
      });
      amount.addEventListener('blur', () => {
        if (panel.classList.contains('iv-invalid')) return;
        amount.value = Number((quantity / Number(panel.dataset.scale)).toFixed(4));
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
      set.value = set.querySelector('[selected]').value;
      if (amount) {
        amount.value = amount.defaultValue;
        bag.value = bag.querySelector('[selected]').value;
      }
      try { sessionStorage.removeItem(mixKey); } catch {}
      position = initial;
      if (weight) updateWeight(reference);
      else refresh();
    });
    // Match the default 10% wheel step. Coalesce relayed input per frame.
    // Restrict interception to the visible clamp, leaving page scrolling free.
    let pending = false, drag = null, latched = false;
    wheel.addEventListener('wheel', event => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      if (pending || drag || latched) return;
      pending = true;
      move(position - Math.sign(event.deltaY) * 10);
      requestAnimationFrame(() => { pending = false; });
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
      move(Math.round((.849 - (event.clientY - box.top) / box.height) * 100 / .663));
    }
    function release() {
      drag = null;
      latched = false;
      wheel.classList.remove('is-held');
    }
    wheel.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType === 'mouse') event.preventDefault();
      wheel.focus({preventScroll:true});
      if (latched) { seek(event); release(); return; }
      wheel.setPointerCapture(event.pointerId);
      drag = {id:event.pointerId, y:event.clientY, start:event.timeStamp, moved:false};
      wheel.classList.add('is-held');
      seek(event);
    });
    wheel.addEventListener('pointermove', event => {
      if (!latched && event.pointerId !== drag?.id) return;
      if (drag && Math.abs(event.clientY - drag.y) > 3) drag.moved = true;
      seek(event);
    });
    wheel.addEventListener('pointerup', event => {
      if (event.pointerId !== drag?.id) return;
      if (event.pointerType === 'mouse' && !drag.moved && event.timeStamp - drag.start < 250) {
        latched = true;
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
