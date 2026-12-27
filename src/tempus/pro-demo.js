// Local fixtures for the B455 screen. This frame never connects to a game.
(() => {
  const text = value => Array.from(value, x => x.codePointAt(0));
  const now = [2035, 6, 12, 14, 30, 0];
  const patient = [text('Taylor'), [[2, 480]], [[text('dressing'), [2035, 6, 12, 14, 24, 0]]], []];
  const vitals = { hr: 76, electricalHR: 76, rhythm: 0, code: 0, spo2: 97, resp: 15,
    etco2: 36, sys: 118, dia: 76, mean: 90, t1: 98.6, t2: 98.2, pi: 5.2,
    sphb: 13.2, spco: 2, spmet: 1 };
  window.practiceFill = () => tp.fill(patient);
  function boot() {
    tp.mode('dialog');
    tp.power(true, 12000, true);
    tp.clock(...now);
    tp.casualty('Sample 01');
    const time = Date.UTC(2035, 5, 12, 13, 0);
    tp.hist([{ id: 'sample02', startedAt: time, updatedAt: time + 600000,
      cas: 'Sample 02', card: { patient: { name: 'Walker' } } }]);
    tp.sensors([true, true, true, true, true, true]);
    tp.vitals(vitals);
    tp.lastBp(118, 76, 30000);
    tp.trend(Array.from({length: 60}, (_, i) => {
      const delta = Math.round(3 * Math.sin(i / 4) + 1.6 * Math.sin(i / 2));
      return [i * 60, 86 - Math.round(i / 6) + delta, 109 + Math.round(i / 7) - delta,
        74 + Math.round(i / 25), 97 - (i % 4 === 0 ? 1 : 0), 15 + (delta % 3), 36 + (delta % 2), 98.6];
    }), 3540);
    window.proReady = true;
  }
  window.addEventListener('load', () => setTimeout(boot, 100), { once: true });
})();
