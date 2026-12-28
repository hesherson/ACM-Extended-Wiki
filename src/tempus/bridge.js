// This opaque frame only accepts lesson commands from its own guide.
(() => {
  'use strict';
  const isLS = !!window.lsDemo;
  const tell = data => parent.postMessage({source:'tempusLesson', ...data}, '*');
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const text = el => clean(el?.getAttribute('aria-label') || el?.innerText || el?.textContent);
  const buttons = () => [...document.querySelectorAll('button,[role=button]')];
  const find = target => {
    if (!target || target.startsWith('#')) return null;
    if (target[0] === '@') return buttons().find(b => clean(b.innerText).startsWith(target.slice(1)));
    return document.querySelector(target);
  };
  function bounds(el) {
    if (!el?.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight];
  }
  let token = 0, busy = false, tracked;
  const panel = () => isLS ? {
    keyBounds:bounds(find('.ls-power')), lcdBounds:bounds(find('.ls-display-mount'))
  } : {};
  const ready = () => tell({type:'ready', device:isLS ? 'ls' : 'pro', ...panel()});
  // Keep the outline on the same control when the game rounds its new viewport.
  window.addEventListener('resize', () => requestAnimationFrame(() => {
    tell({type:'position', ...panel(), anchor:bounds(tracked)});
  }));

  const controls = 'button,[role=button],.ls-soft-label,.ls-capsule,.tc3-body-maps svg,.tc3-dialog input,.tc3-dialog textarea,.tc3-dialog select';
  // A pointer or key press inside an opaque frame cannot bubble up to
  // the shared player's pause handler. Programmatic tour clicks stay silent.
  for (const type of ['pointerdown','keydown']) document.addEventListener(type,event => {
    if (!event.isTrusted || !event.target.closest?.(controls)) return;
    if (type === 'keydown' && !['Enter',' '].includes(event.key) &&
        !event.target.matches('input,textarea,select')) return;
    tell({type:'manual'});
  },true);

  // In game the LS membrane key is handled by fn_tempusPowerKey, not the
  // shorter interval of the standalone React preview. Both units use 2.5s.
  if (isLS) {
    const press = event => {
      const key = event.target.closest('.ls-power');
      if (!key || (event.type === 'keydown' ? ![' ', 'Enter'].includes(event.key) : event.button !== 0)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.type === 'pointerdown') key.setPointerCapture(event.pointerId);
      tell({type:'powerKey', pressed:true});
    };
    const release = () => tell({type:'powerKey', pressed:false});
    document.addEventListener('pointerdown',press,true);
    document.addEventListener('keydown',press,true);
    for (const type of ['pointerup','pointercancel','lostpointercapture','keyup','focusout']) {
      document.addEventListener(type,event => {
        if (event.target.closest?.('.ls-power')) release();
      },true);
    }
    window.addEventListener('blur',release);
    document.addEventListener('pointermove',event => {
      const key = event.target.closest?.('.ls-power');
      if (key?.hasPointerCapture(event.pointerId)) {
        const r = key.getBoundingClientRect();
        const edge = event.pointerType === 'touch' ? 10 : 0;
        if (event.clientX < r.left-edge || event.clientX > r.right+edge ||
            event.clientY < r.top-edge || event.clientY > r.bottom+edge) key.releasePointerCapture(event.pointerId);
      }
    },true);
  }

  async function power(on) {
    const id = ++token;
    leave();
    busy = true;
    tracked = null;
    if (isLS) {
      tls.power(on);
      if (!on) lsDemo.setLink(false);
      // fn_tempusLsPower displays the self test message for 1.5s.
      if (on) await wait(1500);
    } else {
      tp.power(on, 0, false);
      if (on) {
        // Follow the actual backlight, logo, self test and patient choice.
        // The monitor itself handles its 60s default admission timeout.
        let sent;
        while (id === token) {
          await wait(40);
          if (id !== token) return;
          const choice = find('.startup-selection:not([inert])');
          if (choice) {
            const key = find('.startup-new-later,.startup-previous-list') || choice;
            if (sent !== key) {
              sent = tracked = key;
              tell({type:'admit', anchor:bounds(key), previous:key.matches('.startup-previous-list')});
            }
          } else if (!find('.startup-backlight,.startup-splash,.startup-selftest,.startup-selection,.startup-powered-off') &&
                     find('.monitor-home,.tc3-side-one')) break;
        }
      }
    }
    if (id !== token) return;
    tracked = null;
    busy = false;
    tell({type:'powered', on, patientForm:!!find('.tc3-dialog')});
  }
  async function locate(sel, id) {
    for (let n = 0; n < 40 && token === id; n++) {
      const el = find(sel);
      if (bounds(el) && !el.closest('[inert]') && !find('.startup-patient-transition')) return el;
      await wait(30);
    }
    return null;
  }
  async function open(item) {
    leave();
    const id = ++token;
    busy = true;
    tracked = null;
    const steps = item.path ? item.path.split('|') : [];
    if (isLS) {
      lsDemo.reset();
      await wait(100);
    } else {
      if (document.querySelector('.startup-powered-off,.startup-selection,.startup-patient-transition,.startup-selftest,.startup-splash,.startup-backlight')) {
        tp.power(true, 12000, true);
        await wait(80);
      }
      tp.key('home');
      await wait(45);
    }
    let missing = '';
    for (const action of steps) {
      if (id !== token) return;
      if (isLS && /^k\d$/.test(action)) tls.key('soft' + action[1]);
      else if (!isLS && /^[a-zA-Z0-9]+$/.test(action)) tp.key(action);
      else {
        const sel = /^r\d$/.test(action) ? '.ls-menu-row:nth-child(' + action[1] + ') button:first-child' : action;
        const el = await locate(sel, id);
        if (!el || el.disabled) { missing = action; break; }
        el.click();
      }
      await wait(action === '@New patient' ? 450 : isLS ? 70 : 45);
    }
    const hw = item.target.startsWith('#');
    const el = hw || missing ? null : await locate(item.target, id);
    if (id !== token) return;
    busy = false;
    tracked = el;
    tell({type:'stop', key:item.key, anchor:bounds(el),
      missing: missing || (!el && !hw ? item.target : '')});
  }
  const activeMenu = () => {
    if (isLS) return TLS_VIEW.s.mode + '/' + TLS_VIEW.ui.screen;
    const pages = [
      ['.tc3-dialog', '#tc3-dialog-title'], ['.d-limit-shell', '.d-editor-heading'],
      ['.startup-previous-list','Earlier patients'], ['.startup-selection','New patient'],
      ['.tc3-side-one','Patient record'], ['.tc3-interventions','Interventions'],
      ['.lead-panel','Waveform and lead'], ['.d-diagnostic-leads','12 lead preview'],
      ['.d-tabs','.d-tabs .selected'], ['.d-editor-heading','.d-editor-heading'],
      ['.menu-panel','.menu-title'], ['.monitor-home','Live readings']
    ];
    for (const [el, label] of pages) if (document.querySelector(el)) {
      if (!/^[.#]/.test(label)) return label;
      const value = text(document.querySelector(label));
      if (value) return value;
    }
    return '';
  };
  // Hover and focus never activate a control or change patient state.
  const leave = window.tempusHover(document.documentElement, controls, () => !busy, (el, pointer, entered) => {
    const row = el.closest('.setting-row,.ls-menu-row,.d-row,.tc3-mechanisms');
    const label = el.matches('input,textarea,select') ? clean(el.labels?.[0]?.textContent || el.getAttribute('aria-label') || 'Patient details') :
      text(el).replace(/^Hardware /,'').slice(0,80);
    tell({type:'preview', entered, pointer, label, context:clean(row?.innerText).slice(0,70),
      current:activeMenu(), anchor:pointer ? bounds(el) : null, hw:''});
  }, () => tell({type:'leave'}));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector('.tc3-dialog,.d-limit-shell')) tell({type:'escape'});
  }, true);

  let clickId = 0;
  function report(label, el, key = '') {
    const id = ++clickId, old = token;
    const row = el?.closest('.setting-row,.ls-menu-row,.d-row,.tc3-mechanisms');
    const context = row ? clean(row.innerText).slice(0,70) : '';
    setTimeout(() => {
      if (id !== clickId || busy || token !== old) return;
      const labelNow = text(el);
      tell({type:'click', label, context, current:activeMenu(), hw:key,
        value:labelNow !== label && labelNow.length < 50 ? labelNow : ''});
    }, 120);
  }
  document.addEventListener('click', event => {
    if (busy || !event.isTrusted) return;
    const el = event.target.closest('button,[role=button],.ls-soft-label,.ls-capsule,.tc3-body-maps svg');
    if (!el || el.matches('.ls-power')) return;
    const name = text(el).replace(/^Hardware /,'').slice(0,90);
    report(name, el);
  }, true);
  window.addEventListener('message', event => {
    const m = event.data;
    if (event.source !== parent || m?.source !== 'wikiLesson') return;
    if (m.type === 'outside') { leave(); return; }
    if (m.type === 'ping' && readySent) ready();
    if (m.type === 'power') power(m.on);
    if (m.type === 'holding' && isLS) find('.ls-power')?.classList.toggle('wiki-held',m.held);
    if (m.type === 'admit' && !isLS) find('.startup-new-later')?.click();
    if (m.type === 'open') open(m);
    if (m.type === 'explore') { tracked = null; if (busy) token++; busy = false; leave(); }
    if (m.type === 'key' && !isLS && !busy) {
      tp.key(m.key);
      report(m.name, null, m.key);
    }
    if (m.type === 'sample' && isLS) {
      const set = { rhythm:lsDemo.setRhythm, pads:lsDemo.setPads, ecg:lsDemo.setEcg, cpr:lsDemo.setCPR }[m.field];
      if (typeof set === 'function') set(m.value);
    }
  });
  let readySent = false;
  const initial = setInterval(() => {
    if (isLS ? window.TLS_VIEW && find('.ls-power') : window.proReady && find('.startup-powered-off')) {
      clearInterval(initial);
      readySent = true;
      ready();
    }
  }, 60);
})();
