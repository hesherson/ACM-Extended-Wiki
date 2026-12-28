// Ventway graph, B455 (33f73f1a). fn_ventPanelShowScreen and fn_ventPanelTick
// use 140 columns, one sample per 40 ms, with three seconds of sensor zeroing.
(() => {
  "use strict";
  const count = 140, interval = 40, zeroing = 3000;
  const sessions = new WeakMap();
  const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
  const digits = n => String(Math.round(n)).padStart(4, "0");

  // The same sample circuit drives the live LCD and both graph views.
  function example(s) {
    const {bpm, vti, vte, peep, pip, ie} = window.ventExample(s);
    return {
      bpm, vti, vte, peep,
      pip: pip > peep ? pip : peep + 10,
      ti: clamp(1 / (1 + ie), 0.12, 0.7),
      amplitude: clamp(0.6 + 0.4 * (vti - 300) / 500, 0.5, 1.15)
    };
  }

  function pressureAt(phase, {peep, pip, ti}) {
    // The B455 panel labels the upper line 20 but scales the trace against 50.
    const floor = peep / 50;
    const peak = Math.min(1, pip / 50);
    const plateau = Math.min(1, (peep + (pip - peep) * 0.78) / 50);
    if (phase >= ti) {
      return floor + (plateau - floor) * Math.exp(-3.2 * (phase - ti) / (1 - ti));
    }
    const u = phase / ti;
    if (u < 0.3) return floor + (peak - floor) * Math.sin(u / 0.3 * Math.PI / 2);
    const k = (u - 0.3) / 0.7;
    if (k < 0.18) return plateau + (peak - plateau) * (1 - k / 0.18) ** 2;
    return plateau - (plateau - floor) * 0.05 * (k - 0.18) / 0.82;
  }

  function flowAt(phase) {
    if (phase < 0.02) return phase / 0.02;
    if (phase < 0.35) return (0.35 - phase) / 0.33;
    if (phase < 0.40) return 0;
    if (phase < 0.44) return -0.85 * (phase - 0.40) / 0.04;
    if (phase < 0.62) return -0.85 * (0.62 - phase) / 0.18;
    return 0;
  }

  // Keep hatch marks fixed in plot coordinates as each new sample replaces them.
  function hatching(start, end) {
    let path = "";
    for (let k = 1; k <= 13; k++) {
      const x = Math.max(start, (k / 3 - 1) * 40);
      const stop = Math.min(end, k / 3 * 40);
      if (stop > x) path += "M" + x * 3 + " " + (k / 3 - x / 40) * 230 +
        "L" + stop * 3 + " " + (k / 3 - stop / 40) * 230;
    }
    return path;
  }

  function mount(element, state, type) {
    const flow = type === "FLOW";
    const labels = flow ? ["40", "20", "0", "−20", "−40"] : ["20", "10", "0"];
    const axis = flow ? 115 : 230;
    const grid = labels.map((label, i) => {
      const y = 230 * i / (labels.length - 1);
      return '<path d="M0 ' + y + 'h420" stroke="#f2f7ff" stroke-opacity="' + (y === axis ? 0.85 : 0.45) +
        '" vector-effect="non-scaling-stroke"/><text x="-7" y="' + (y + 9) + '" text-anchor="end">' + label + '</text>';
    }).join("");
    element.innerHTML =
      '<svg viewBox="0 0 500 300" preserveAspectRatio="xMidYMid meet" role="img" width="100%" height="100%" ' +
      'style="display:block;font:400 28px &quot;Roboto Condensed&quot;,Arial,sans-serif;font-variant-numeric:tabular-nums" fill="#f2f7ff">' +
      '<g transform="translate(68 18)"><rect width="420" height="230" fill="#111214"/>' + grid +
      '<path data-hatch fill="none" stroke="#8cb3e0" stroke-opacity=".85" stroke-width="1.25" vector-effect="non-scaling-stroke"/>' +
      '<path data-fill fill="#0000fe"/><path data-wave fill="none" stroke="#f2f7ff" stroke-width="1.3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
      '<rect width="420" height="230" fill="none" stroke="#f2f7ff" stroke-width="1.25" vector-effect="non-scaling-stroke"/>' +
      '<path data-sweep d="M0 0V230" stroke="#f2f7ff" stroke-width="1.8" vector-effect="non-scaling-stroke"/>' +
      '<text data-volumes y="269" style="white-space:pre;font-size:32px"></text></g></svg>';
    const svg = element.firstElementChild;
    const hatch = svg.querySelector("[data-hatch]");
    const fill = svg.querySelector("[data-fill]");
    const wave = svg.querySelector("[data-wave]");
    const sweep = svg.querySelector("[data-sweep]");
    const volumes = svg.querySelector("[data-volumes]");

    // Changing graph type preserves the sample clock and the sweep position.
    const old = sessions.get(state);
    if (old) cancelAnimationFrame(old.frame);
    const session = {start: old ? old.start : performance.now(), frame: 0};
    sessions.set(state, session);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = -1;
    function draw(now) {
      if (sessions.get(state) !== session) return;
      if (!svg.isConnected && last !== -1) {
        sessions.delete(state);
        return;
      }
      if (!still) session.frame = requestAnimationFrame(draw);
      // Park the static example at the last column so the full breath stays visible.
      const tick = still ? 2 * count - 1 : Math.max(0, Math.floor((now - session.start) / interval));
      if (tick === last) return;
      last = tick;
      const model = example(state);
      const cursor = tick % count;
      const start = Math.max(0, tick - count + 2);
      let trace = "", area = "", marks = "";
      // Split at the cursor, the erase gap and sensor zeroing. No path crosses a gap.
      for (let t = start; t < tick;) {
        const i = t % count;
        const blank = !state.running || t * interval < zeroing;
        const end = Math.min(tick, t + count - i, blank && state.running ? zeroing / interval : Infinity);
        if (blank) {
          marks += hatching(i, i + end - t);
        } else {
          let line = "", y;
          for (let j = t; j < end; j++) {
            const phase = ((j * interval - zeroing) * model.bpm / 60000) % 1;
            const v = flow ? clamp(flowAt(phase) * model.amplitude, -1, 1) : pressureAt(phase, model);
            y = (axis * (1 - v)).toFixed(2);
            line += (j === t ? "M" : "L") + (j % count * 3) + " " + y;
          }
          line += "h3";
          trace += line;
          area += line + "V" + axis + "H" + i * 3 + "Z";
        }
        t = end;
      }
      hatch.setAttribute("d", marks);
      fill.setAttribute("d", area);
      wave.setAttribute("d", trace);
      sweep.setAttribute("transform", "translate(" + cursor * 3 + " 0)");
      const text = state.running ? "VTE " + digits(model.vte) + "  I " + digits(model.vti) : "VTE ----  I ----";
      if (volumes.textContent !== text) {
        volumes.textContent = text;
        svg.setAttribute("aria-label", (flow ? "Flow" : "Pressure") + " graph. " +
          (state.running ? "Illustrative trace. " + text : "No input."));
      }
    }
    draw(performance.now());
  }

  window.ventPlot = {mount};
})();
