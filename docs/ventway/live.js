// B455 fn_ventPanelInit, fn_ventPanelRefresh and fn_ventPanelTick.
// Illustrative readings assume normal compliance and the base leak in fn_ventDriveTick.
(() => {
  "use strict";

  const reading = (field, content, extra = "") =>
    `<button type="button" data-vw="${field.key}" data-label="${field.label}" data-help="${field.help}" class="vw-reading ${extra}">${content}</button>`;
  const row = (field, value, caption = field.label) => reading(field,
    `<span class="vw-read-name">${caption}</span><span class="vw-read-value">${value}</span>`, "vw-read-row");
  const digits = n => String(Math.round(n)).padStart(4, "0");

  function gauge(s, peak, simple) {
    const duration = 60 / s.bpm;
    const floor = simple ? 5 / 60 : 0.12;
    const top = Math.min(1, Math.max(0.15, peak / 60));
    const held = Math.max(floor, top - duration * 0.45 * 0.04);
    const ticks = [60, 50, 40, 30, 20, 10, 0].map((n, i) =>
      `<span class="vw-read-tick" style="top:${5 + i * 15}%">${n}</span>`).join("");
    const color = peak >= 35 ? "vw-read-danger" : peak >= 30 ? "vw-read-caution" : "";
    const bars = s.running ? `<span class="vw-read-track ${color}"
      style="--low:${floor};--high:${top};--held:${held};--cycle:${duration}s">
      <span class="vw-read-peak"></span><span class="vw-read-pressure"></span></span>` : "";
    return reading({key: "liveGauge", label: "Airway pressure",
      help: "The upper segment marks peak pressure in cmH2O. The bar turns amber at 30 and red at 35."},
      ticks + bars, "vw-read-gauge");
  }

  window.ventExample = s => {
    const control = window.ventFields.fields("live", s)[1];
    const simple = !control;
    const pc = control?.key === "pinsp";
    const cpap = !simple && s.mode === "CPAP PS HF";
    const cpr = !simple && s.mode === "IMV VC (CPR)";
    const peep = simple ? 5 : cpr && s.running ? 0 : s.peep;
    const auto = s.running ? s.autoPeep || 0 : 0;
    const ie = simple ? 2 : s.ie;
    const measured = s.measBpm ?? (!s.running ? 0 : cpr ? 10 : cpap ? 12 : s.bpm);
    const pinsp = pc ? parseInt(control.value, 10) : 0;
    const setVolume = simple ? 500 : pc ? 500 * (pinsp - peep) / 15 : s.vt;

    // Running CPR uses its own volume. CPAP illustrates spontaneous breaths at 12 BPM.
    const effort = 0.8 + 0.35 * (12 - 4) / 26;
    const target = cpr ? Math.min(500, Math.max(300, s.weight * 6))
      : cpap ? Math.min(1000, (280 + 22 * s.psup) * effort)
      : Math.min(setVolume, 1500);
    const pressure = pc ? pinsp : cpap ? peep + s.psup : 8 + 12 * target / 500;
    const limit = simple ? 35 : s.pLimit;
    const peak = s.pip ?? Math.round(Math.max(cpr ? 0 : peep, Math.min(limit, pressure + auto)));
    const vti = s.vti ?? target * Math.min(1, Math.max(0, limit - auto) / Math.max(0.1, pressure));
    const vte = s.vte ?? vti * 0.97;
    const mv = s.running ? measured * vte / 1000 : s.bpm * setVolume / 1000;
    return {bpm: measured, vti, vte, mv, pip: peak, peep, ie, auto, pressure, limit, target};
  };

  window.ventLive = s => {
    const [rate, control] = window.ventFields.fields("live", s);
    const {bpm, vti, vte, mv, pip, peep, ie, auto} = window.ventExample(s);
    const ratio = ie >= 1 ? "1:" + ie.toFixed(1) : (1 / ie).toFixed(1) + ":1";
    const inspired = s.dispType === "VTI";
    let volume;
    if (!control) {
      volume = row({key: "liveVt", label: inspired ? "VTi" : "VTe",
        help: "Simple mode controls the volume of each breath, shown in mL."},
        s.running ? Math.round(inspired ? vti : vte) : "AUTO");
    } else if (control.key === "pinsp") {
      volume = row(control, control.value.split(" ")[0]);
    } else {
      const editPair = (normal, editing) =>
        `<span class="vw-read-normal">${normal}</span><span class="vw-read-edit">${editing}</span>`;
      volume = row(control, editPair(digits(s.running ? (inspired ? vti : vte) : s.vt), digits(s.vt)),
        editPair(control.label, "VTi"));
    }
    const mvField = {key: "liveMv", label: "Minute volume", help: s.running ?
      "A leak or pressure limit can reduce the exhaled volume shown in litres per minute." :
      "Until ventilation starts, the display estimates litres per minute from the current settings."};
    const peepField = {key: "livePeep", label: "PEEP",
      help: "PEEP shows pressure at the end of exhalation in cmH2O, with extra pressure from trapped air in parentheses."};
    const ieField = {key: "liveIe", label: "I:E",
      help: "At an I:E ratio of 1:2.0, exhalation lasts twice as long as inhalation."};
    return `<div class="vw-live">
      ${row(rate, `${s.bpm} (${Math.round(bpm)})`)}
      ${row(mvField, mv.toFixed(2).padStart(5, "0"), "M.V")}
      ${volume}
      ${reading(peepField, `<span>PEEP ${peep.toFixed(1)}</span>${auto > 0.3 ? `<small>(+${auto.toFixed(1)})</small>` : ""}`,
        "vw-read-peep" + (auto > 3 ? " vw-read-warn" : ""))}
      ${reading(ieField, `<span>I:E ${ratio}</span>`, "vw-read-ie")}
      ${gauge(s, pip, !control)}
    </div>`;
  };
})();
