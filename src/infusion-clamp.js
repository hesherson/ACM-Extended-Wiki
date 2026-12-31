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
  const fmt = n => String(Number(n < 1 ? n.toPrecision(3) : n.toFixed(2)));
  const rounded = n => String(Number(n.toPrecision(3)));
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
    const {quantity, volume, unit, maintenance, weighted, perKg, referenceUnit} = panel.dataset;
    const concentration = Number(quantity) / Number(volume);
    const band = panel.dataset.band?.split(',').map(Number);
    const referenceDose = panel.querySelector('[data-range]')?.dataset.range;
    const interval = (a,b) => !b || a === b ? a :
      WikiLanguage.text('[1] to [2]').replace('[1]',a).replace('[2]',b);
    const pctFor = drops => Math.round(100 * Math.sqrt(drops / 120));
    const weight = panel.querySelector('.iv-weight');
    const set = panel.querySelector('.iv-set');
    const wheel = panel.querySelector('.iv-clamp');
    const track = panel.querySelector('.iv-track');
    const toggle = panel.querySelector('.iv-toggle');
    const target = panel.querySelector('.iv-target');
    const warning = panel.querySelector('.iv-unreachable');
    const guide = panel.closest('.infusion-guide');
    const initial = Number(panel.dataset.position);
    let position = initial, suggested, desired, required, canReach;
    if (weight) weight.value = kg;
    function updateRange() {
      if (!referenceDose) return;
      const dose = interval(...referenceDose.split(' to '));
      at(panel,'[data-range]',dose);
      if (perKg) {
        const values = perKg.split(',').map(value => fmt(Number(value) * kg));
        const amount = interval(...values) + referenceUnit;
        at(panel,'.iv-scaled bdi',amount);
        at(panel,'.iv-eq-weight',fmt(kg) + 'kg × (' + dose + ') ≈ ' + amount);
      }
      if (band) {
        const factor = Number(set.value) * (perKg ? kg : 1) / concentration;
        const low = 5 * Math.ceil(band[0] * factor / 5 - 1e-9);
        const high = Math.min(120, 5 * Math.floor(band[1] * factor / 5 + 1e-9));
        canReach = low <= high;
        warning.hidden = canReach;
        target.hidden = !canReach;
        if (!canReach) return;
        suggested = pctFor(low);
        at(target,'b',interval(pctFor(low) + '%',pctFor(high) + '%') + ' · ' +
          interval(String(low),String(high)) + 'gtt/min');
      }
    }
    if (referenceDose?.includes(' to ')) listen(window,'wiki-language-change',updateRange);
    function refresh() {
      updateRange();
      if (maintenance) {
        // Native medicationLocal normalizes ketamine and propofol by body
        // weight. Midazolam_IV has weightEffect=0. Bag concentration is fixed.
        desired = Number(maintenance) * (weighted === '1' ? kg / reference : 1);
        required = desired / concentration * Number(set.value);
        // First attainable 5gtt/min increment meeting the estimate. Invert
        // the default curve as fn_dropsToClampPosition does, then verify
        // the rounded percent against the same curve used by the wheel.
        const drops = Math.ceil(required / 5) * 5;
        canReach = drops <= 120;
        suggested = canReach ? pctFor(drops) : 100;
        const estimate = '≈' + rounded(desired) + 'mg/min';
        at(panel,'.iv-estimate strong',estimate);
        if (guide) at(guide,'.infusion-summary b',estimate);
        target.hidden = !canReach;
        warning.hidden = canReach;
        warning.querySelector('span').hidden = set.value === '10' || desired / concentration * 10 > 120;
        at(target,'b',suggested + '% · ' + dropsFor(suggested) + 'gtt/min');
        at(panel,'.iv-eq-target',(weighted === '1'
          ? fmt(kg) + 'kg × ' + Number((Number(maintenance) / reference).toPrecision(5)) + 'mg/kg/min ' : '')
          + estimate + ' ≈ ' + rounded(desired * 60) + 'mg/h');
        at(panel,'.iv-eq-required',rounded(desired) + ' ÷ ' + fmt(concentration) + ' × ' +
          set.value + ' ≈ ' + fmt(required) + 'gtt/min');
        at(panel,'.iv-eq-setting',canReach ?
          drops + 'gtt/min · √(' + drops + ' ÷ 120) ≈ ' + suggested + '%' : fmt(required) + 'gtt/min > 120gtt/min');
        move(suggested);
      } else move(band && canReach ? suggested : position);
    }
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
      at(panel,'.iv-eq-dose',fmt(concentration) + ' × ' + fmt(flow) + ' ≈ ' + rate);
      if (guide && !maintenance) at(guide,'.infusion-summary b',rate);
      const under = maintenance && delivered < desired;
      panel.classList.toggle('iv-short',!!under);
      const status = panel.querySelector('.iv-below');
      if (status) status.hidden = !under || !canReach;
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
    set.addEventListener('change',refresh);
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
