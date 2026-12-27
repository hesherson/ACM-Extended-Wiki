// ACM Extended v1.5 B455 (33f73f1a). fn_ventCustomLayout and fn_ventPanelRefresh
// define the labels and order. Values are stored settings, not patient readings.
(() => {
  "use strict";

  const initial = {
    bpm: 12, vt: 500, pinsp: 20, fio2: 21, ie: 2, peep: 5, psup: 10, trigger: -2,
    rrLow: 6, rrHigh: 25, pLimit: 40, pAlert: 40, invIE: true,
    lowTVe: 85, leak: 100, apnea: 30, mvLow: 3, mvHigh: 10, peepAlert: 5,
    brightness: 3, alarmVol: 3, dispType: "VTE", weight: 70
  };

  // fn_ventPanelKnob, fn_ventPanelLiveEdit and fn_ventMVLimits.
  const ranges = {
    bpm: [4, 60], vt: [50, 1500, 10], fio2: [21, 95], peep: [0, 20], psup: [0, 50],
    rrLow: [2, 15], rrHigh: [16, 60], pLimit: [20, 60], pAlert: [20, 60],
    lowTVe: [50, 95], leak: [50, 100, 5], apnea: [10, 60, 5], peepAlert: [0, 20, 0.5],
    brightness: [1, 4], alarmVol: [1, 4]
  };
  const ratios = [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.33];
  const triggers = [0, -0.25, -0.5, -1, -1.5, -2, -3, -4, -5, -7, -10];
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const pressureFloor = s => Math.max(11, s.peep + 1);
  const formatIE = n => n >= 1 ? "1:" + n.toFixed(1) : (1 / n).toFixed(1) + ":1";
  const row = (key, label, value, help) => ({key, label, value: String(value), help});

  function fields(screen, s) {
    const simple = s.simple && !s.mask;
    const auto = field => simple ? {...field, value: "AUTO", disabled: true,
      help: "Simple mode controls this setting automatically."} : field;
    const cpr = !simple && s.mode === "IMV VC (CPR)";
    const cpap = !simple && s.mode === "CPAP PS HF";
    switch (screen) {
      case "live": {
        const rate = row("bpm", "BPM", s.bpm + " BPM",
          cpr ? "CPR uses its own rate, normally 10 BPM." :
          cpap ? "CPAP follows patient effort while keeping the set rate in memory." :
          "Set mandatory breaths per minute and compare with the measured rate in parentheses.");
        if (simple) return [rate];
        if (s.mode === "SIMV PC") {
          const pressure = clamp(s.pinsp, pressureFloor(s), 60);
          return [rate, row("pinsp", "PInsp", String(pressure).padStart(3, "0") + " cmH2O",
            "Set inspiratory pressure to at least " + pressureFloor(s) + " cmH2O at this PEEP.")];
        }
        return [rate, row("vt", s.dispType === "VTI" ? "VTi" : "VTe", String(s.vt).padStart(4, "0") + " mL",
          cpr ? "CPR uses its own volume, normally 420 mL at 70 kg." :
          cpap && s.mask ? "Mask CPAP stores this volume but provides no backup breaths." :
          cpap ? "Sets backup breath volume for a secured airway." :
          "Adjust tidal volume in 10 mL steps while the display shows VTi.")];
      }
      case "params":
      case "ie":
      case "peep":
      case "o2": {
        const oxygen = row("fio2", "O2 ENRICHMENT", (s.mixer ? s.fio2 : 21) + "%",
          screen === "params" ? "Opens oxygen supply and enrichment controls." :
          s.mixer ? "Sets requested oxygen from 21% to 95%." : "Connect a usable tank to raise oxygen above 21%.");
        if (screen === "o2") return [s.mixer ? oxygen : {...oxygen, disabled: true}];
        const ie = auto(row("ie", screen === "ie" ? "I:E" : "I:E RATIO", formatIE(s.ie),
          "Changes the time split between inhalation and exhalation."));
        const peep = auto(row("peep", "PEEP", s.peep + " cmH2O",
          cpr ? "CPR uses zero PEEP without changing the stored value." : "Sets the pressure left at the end of exhalation."));
        if (screen === "ie") return [ie];
        if (screen === "peep") return [peep];
        return [oxygen, ie, peep,
          auto(row("psup", "P. SUPPORT", s.psup + " cmH2O", "Adds pressure above PEEP for spontaneous breaths.")),
          auto(row("trigger", "TRIGGER", s.trigger === 0 ? "OFF" : "−" + Math.abs(s.trigger) + " cmH2O",
            "More negative values require stronger effort. OFF disables triggering."))
        ];
      }
      case "alerts":
        return [
          row("rrLow", "LOW RR", s.rrLow + " BPM", "Warns when a measured breathing rate falls below this value."),
          row("rrHigh", "HIGH RR", s.rrHigh + " BPM", "Warns above this measured breathing rate."),
          auto(row("pLimit", "PRESSURE LIMIT", s.pLimit + " cmH2O", "Reduces delivered volume to limit pressure.")),
          row("pAlert", "PRESSURE ALERT", s.pAlert + " cmH2O", "Raises HIGH AIRWAY PRESSURE at this value or above."),
          row("invIE", "INV I:E", s.invIE ? "ON" : "OFF", "Allows the 2:1 and 3:1 steps on the I:E dial.")
        ];
      case "alerts2":
        // fn_ventAlarmTick only reads the two MV fields on this page.
        return [
          row("lowTVe", "LOW TVe", s.lowTVe + "%", "The panel saves this setting, but the alarm still uses 70% of reference volume by default."),
          row("leak", "LEAK", s.leak + "%", "The panel saves the percentage without triggering a separate leak alarm."),
          row("apnea", "APNEA T.", s.apnea + " s", "The panel saves this time, but APNEA checks breathing rate and recent manual breaths."),
          row("mvLow", "LOW MV", s.mvLow.toFixed(1) + " L/min", "Warns below this exhaled minute volume after startup."),
          row("mvHigh", "HIGH MV", s.mvHigh.toFixed(1) + " L/min", "Warns at or above this exhaled minute volume after startup."),
          row("peepAlert", "PEEP", s.peepAlert.toFixed(1) + " cmH2O", "The panel saves this value, but GAS TRAPPING uses a separate pressure threshold.")
        ];
      case "advset":
        return [
          row("brightness", "BRIGHTNESS", s.brightness, "Entering level 1 also sets alarm volume to 1."),
          row("alarmVol", "ALARM VOLUME", s.alarmVol, "Sets alarm volume from 1 to 4, even in night mode.")
        ];
      default:
        // Weight and VTI/VTE are menu choices, with no dial edits.
        return [];
    }
  }

  function change(screen, s, key, dir) {
    const current = fields(screen, s).find(field => field.key === key);
    const step = Math.sign(dir);
    if (!step || !current || current.disabled || (key === "fio2" && !s.mixer)) return false;
    const before = s[key];
    if (key === "invIE") {
      s.invIE = !before;
    } else if (key === "ie" || key === "trigger") {
      const ladder = key === "trigger" ? triggers : s.invIE ? ratios : ratios.slice(0, 6);
      // Disabling inverse ratios leaves the stored ratio alone until the next edit.
      let i = ladder.findIndex(v => Math.abs(v - before) < 0.01);
      if (i < 0) i = ladder.indexOf(initial[key]);
      s[key] = ladder[clamp(i + step, 0, ladder.length - 1)];
    } else {
      let bounds = ranges[key];
      if (key === "pinsp") bounds = [pressureFloor(s), 60];
      if (key === "mvLow") bounds = [0, s.mvHigh - 0.5, 0.5];
      if (key === "mvHigh") bounds = [s.mvLow + 0.5, 30, 0.5];
      const [lo, hi, increment = 1] = bounds;
      s[key] = Math.round(clamp(before + step * increment, lo, hi) * 10) / 10;
      if (key === "brightness" && before > 1 && s.brightness === 1) s.alarmVol = 1;
    }
    return s[key] !== before;
  }

  window.ventFields = {initial, fields, change};
})();
