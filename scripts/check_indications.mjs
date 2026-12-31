import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = new URL(process.argv[2] || new URL('../docs/', import.meta.url));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const issues = [];
const byUse = {
  'Pain relief':['paracetamol','esketamine','fentanyl','fentanyl-lozenge','ketamine','lidocaine','morphine','penthrox'],
  'Sedation':['ketamine','midazolam','propofol'],
  'Paralysis':['rocuronium'],
  'Paralysis reversal':['sugammadex'],
  'Seizures':['midazolam'],
  'Arrhythmias':['adenosine','amiodarone','atropine','epinephrine','esmolol','lidocaine','magnesium-sulfate'],
  'Cardiac arrest':['amiodarone','epinephrine','epinephrine-cardiac-vial','lidocaine'],
  'Low blood pressure':['epinephrine','epinephrine-cardiac-vial','norepinephrine'],
  'Raised intracranial pressure':['hypertonic-saline-3','mannitol'],
  'IV leaks':['hyaluronidase','phentolamine']
};
const options = p => p.locator('.med-filter select');
const rows = p => p.locator('.med-index > a:visible').evaluateAll(links => links.map(a => a.hash.slice(3)));
const checkFit = async (p, area) => assert(await p.locator(area).evaluate(el =>
  el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1),area);
async function page(width) {
  const p = await browser.newPage({viewport:{width,height:width===320?568:820},hasTouch:width<800,reducedMotion:'reduce'});
  p.on('pageerror',e=>issues.push(e.message));
  p.setDefaultTimeout(6000);
  return p;
}
async function visit(p, route) {
  await p.goto(new URL(route,base).href);
  await p.evaluate(async()=>{await WikiLanguage.ready;await document.fonts.ready});
}
try {
  for (const width of [1440,390,320]) {
    const p = await page(width);
    await visit(p,'medications.html');
    const select = options(p);
    await select.waitFor();
    const list = await rows(p);
    assert.equal(list.length,32);
    const keys = await select.locator('option').evaluateAll(els => els.map(o=>o.value));
    assert.equal(keys[0],'');
    const all = new Set();
    for (const key of keys.slice(1)) {
      await select.selectOption(key);
      const drugs = await rows(p);
      assert(drugs.length,key);
      drugs.forEach(id => all.add(id));
      assert.deepEqual(drugs,list.filter(id=>drugs.includes(id)),key+' keeps alphabetical order');
      if (byUse[key]) assert.deepEqual(drugs,byUse[key],key);
      assert.equal(await p.locator('.med-clear').isVisible(),true);
      await checkFit(p,'.med-filter');
    }
    assert.deepEqual(all,new Set(list),'Every medication must have a documented indication');
    await select.selectOption('Pain relief');
    const search = p.locator('.med-search input');
    await search.fill('Fentanyl');
    assert.deepEqual(await rows(p),['fentanyl','fentanyl-lozenge']);
    await search.fill('Adenosine');
    assert.deepEqual(await rows(p),[]);
    await p.locator('.med-clear').click();
    assert.deepEqual((await rows(p)).sort(),[...list].sort(),'Keep the same medicines when names reorder');
    assert.equal(await select.inputValue(),'');
    await select.selectOption('Seizures');
    await p.locator('.med-index a[href="#d-midazolam"]').click();
    const matches = p.locator('#d-midazolam .med-match');
    assert.equal(await matches.count(),1);
    assert.match(await matches.innerText(),/Seizures/);
    assert.equal(await p.locator('#d-midazolam .med-use:visible').count(),2,'Keep both uses readable');
    await p.locator('[data-compare-with]').click();
    const popup = p.locator('#medPicker');
    await popup.getByRole('combobox').fill('Paralysis');
    assert.deepEqual(await popup.locator('[data-drug]:visible').evaluateAll(els=>els.map(e=>e.dataset.drug)),['d-rocuronium']);
    await popup.getByRole('combobox').press('Escape');
    await visit(p,'medications.html#infusion-ketamine');
    assert.equal(await p.locator('.med-infusion').count(),18);
    assert.equal(await p.locator('.med-mode').count(),16);
    const card = p.locator('#d-ketamine');
    const iv = card.locator('.med-infusion');
    assert(await iv.isVisible());
    assert.equal(await card.locator('.med-single').isVisible(),false);
    const top = (await card.locator('.med-mode').boundingBox()).y;
    assert(top >= (width < 800 ? 104 : 0) && top < (width < 390 ? 520 : 680), 'Keep the switch in view at '+width);
    assert.equal(await iv.locator('.iv-estimate strong').textContent(),'≈0.92mg/min');
    assert.equal(await iv.locator('.iv-rate').textContent(),'0.99mg/min');
    assert.equal(await iv.locator('.iv-flow').textContent(),'120mL/h');
    assert.equal(await iv.locator('.iv-duration').textContent(),'50mins 30s');
    const weight = iv.locator('.iv-weight');
    const wheel = iv.locator('.iv-clamp');
    const read = selector => iv.locator(selector).textContent();
    assert.equal(await weight.inputValue(),'83');
    assert.equal(await read('.iv-target b'),'58% · 40gtt/min');
    const rateState = () => iv.locator('.iv-workspace').getAttribute('data-rate-state');
    assert.equal(await rateState(),'match');
    assert.equal(await read('.iv-size'),'100mL');
    assert.equal(await read('.iv-added .iv-mass'),'50mg');
    for (const reading of ['.iv-percent','.iv-target','.iv-drops','.iv-rate']) {
      assert(await iv.locator(reading).isVisible(),reading+' must stay visible with Edit mix closed');
    }
    assert.equal(await read('.iv-target>span'),'Ideal setting');
    const checkStack = async () => {
      assert(await iv.locator('.iv-quick-clamp').evaluate(group => {
        const [percent,rate,track] = ['.iv-percent','.iv-drops','.iv-track'].map(key=>
          group.querySelector(key).getBoundingClientRect());
        const center = rect => rect.left + rect.width/2;
        return percent.bottom < rate.top && rate.bottom < track.top && track.width > 0 &&
          Math.abs(center(percent)-center(track)) < 1 && Math.abs(center(rate)-center(track)) < 1;
      }), 'Center the roller below the live percent and drip rate at '+width);
    };
    await checkStack();
    const height = (await iv.boundingBox()).height;
    await iv.locator('[data-step="1"]').click();
    assert.equal(await read('.iv-percent'),'59%');
    assert.equal(await read('.iv-drops'),'40gtt/min','Clamp steps are finer than drip steps');
    await iv.locator('[data-step="1"]').click();
    assert.equal(await read('.iv-percent'),'60%');
    assert.equal(await read('.iv-drops'),'45gtt/min');
    assert.equal(await read('.iv-rate'),'1.11mg/min');
    assert.equal(await read('.iv-target b'),'58% · 40gtt/min');
    assert.equal((await iv.boundingBox()).height,height,'Changing the wheel should not insert a second readout');
    await iv.locator('[data-step="-1"]').click();
    assert.equal(await read('.iv-percent'),'59%');
    await iv.locator('.iv-target').click();
    assert.equal(await read('.iv-percent'),'58%');
    assert.equal(await iv.locator('.iv-values>div').count(),3);
    assert.equal(await p.locator('#infusion-calcium-chloride .iv-reference strong').textContent(),'1g');
    assert.equal(await p.locator('#infusion-calcium-chloride .iv-size').textContent(),'100mL');
    assert.equal(await p.locator('#infusion-calcium-chloride .iv-product b').textContent(),'1g/110mL');
    const chloride = p.locator('#infusion-calcium-chloride');
    const into = chloride.locator('.iv-into');
    assert.equal(await into.getAttribute('hidden'),null);
    assert.notEqual(await iv.locator('.iv-into').getAttribute('hidden'),null,'A rate cannot go into a bag');
    await chloride.locator('.iv-amount').evaluate(field=>{
      field.value = '2';
      field.dispatchEvent(new Event('input'));
    });
    assert.notEqual(await into.getAttribute('hidden'),null);
    assert.equal(await chloride.locator('.iv-mass').textContent(),'2g');
    await chloride.locator('.iv-reset').evaluate(button=>button.click());
    assert.equal(await into.getAttribute('hidden'),null);
    assert.equal(await p.locator('#infusion-propofol .iv-quick-bag>span').textContent(),'Bottle');
    assert.equal(await p.locator('#infusion-propofol .iv-quick-bag strong').textContent(),'500mg/50mL');
    const morphine = p.locator('#infusion-morphine');
    await morphine.locator('.iv-set').evaluate(select => {
      select.value = '15';
      select.dispatchEvent(new Event('change'));
    });
    assert.equal(await morphine.locator('.iv-drops').textContent(),'10gtt/min', 'Round the exact 7.5 tie consistently');
    await morphine.locator('.iv-reset').evaluate(button => button.click());
    const bag = iv.locator('.iv-bag');
    const added = iv.locator('.iv-amount');
    assert(await card.locator('.med-effect').isVisible());
    assert(await card.locator('.med-caution').isVisible());
    assert.equal(await p.locator('.med-infusion .iv-amount').count(),13);
    assert.equal(await p.locator('.med-infusion .iv-bag').count(),13);
    assert.equal(await read('.iv-quick-set strong'),'20gtt/mL');
    assert.equal(await read('.iv-quick-rate strong'),'40gtt/min');
    assert(!await bag.isVisible());
    await iv.locator('.iv-editor>summary').click();
    await checkStack();
    assert(!await iv.locator('.iv-moving').count(),'Skip editor motion when reduced motion is on');
    // Verify each proposed change against the resulting real wheel, not just
    // the preview. A one field correction must preserve the other settings.
    const verifyFix = async field => {
      const action = iv.locator('.iv-fix');
      assert(await action.isVisible());
      const preview = await read('.iv-fix-result');
      assert(await action.locator('.iv-fix-' + field).isVisible());
      await action.click();
      assert(!await iv.locator('.iv-unreachable').isVisible());
      assert.equal(preview, (await read('.iv-drops'))+' · '+(await read('.iv-percent'))+' · '+(await read('.iv-rate')));
      assert.equal(await read('.iv-quick-rate strong'),await read('.iv-drops'));
      assert.equal(await read('.iv-quick-set strong'),(await iv.locator('.iv-set').inputValue())+'gtt/mL');
    };
    await bag.selectOption('1000');
    await verifyFix('bag');
    assert.equal(await added.inputValue(),'50');
    assert.equal(await iv.locator('.iv-set').inputValue(),'20');
    await bag.selectOption('100');
    await added.fill('1');
    await verifyFix('mass');
    assert.equal(await bag.inputValue(),'100');
    assert.equal(await iv.locator('.iv-set').inputValue(),'20');
    await bag.selectOption('250');
    await added.fill('100');
    assert.equal(await read('.iv-product b'),'100mg/252mL');
    assert.equal(await read('.iv-size'),'250mL');
    assert.equal(await read('.iv-original bdi'),'100mL');
    assert(await iv.locator('.iv-original').isVisible());
    assert.equal(await read('.iv-strength b'),'0.4mg/mL');
    assert.equal(await read('.iv-target b'),'65% · 50gtt/min');
    assert.equal(await read('.iv-percent'),'65%');
    assert.equal(await read('.iv-duration'),'100mins 48s');
    assert.equal(await read('.iv-eq-volume'),'250mL + 2mL = 252mL');
    await bag.selectOption('50');
    assert.equal(await read('.iv-target b'),'29% · 10gtt/min');
    assert.equal(await read('.iv-rate'),'0.96mg/min');
    await added.fill('500');
    assert.match(await iv.locator('.iv-unreachable').innerText(),/smallest drip step/);
    await added.fill('0');
    assert(await iv.locator('.iv-error').isVisible());
    assert(!await iv.locator('.iv-rate').isVisible());
    await iv.locator('.iv-reset').click();
    assert.equal(await added.inputValue(),'50');
    assert.equal(await bag.inputValue(),'100');
    await weight.fill('');
    assert(!await iv.locator('.iv-target').isVisible());
    await weight.blur();
    assert.equal(await weight.inputValue(),'83');
    await weight.fill('100');
    assert.equal(await p.locator('#infusion-midazolam .iv-weight').count(),0);
    assert.equal(await p.locator('#infusion-fentanyl .iv-scaled bdi').textContent(),'50 to 100mcg');
    assert.equal(await read('.iv-estimate strong'),'≈1.11mg/min');
    assert.equal(await read('.iv-target b'),'61% · 45gtt/min');
    assert.equal(await read('.iv-drops'),'45gtt/min');
    await iv.locator('.iv-set').selectOption('60');
    assert.equal(await read('.iv-percent'),'100%');
    assert.equal(await read('.iv-drops'),'120gtt/min');
    assert(await iv.locator('.iv-unreachable').isVisible());
    assert(!await iv.locator('.iv-target').isVisible());
    const lockBag = iv.locator('.iv-lock-bag'), lockSet = iv.locator('.iv-lock-set');
    const set = iv.locator('.iv-set');
    await lockBag.click();
    assert(await bag.isDisabled());
    assert(await iv.locator('.iv-fix-set').isVisible());
    await lockBag.click();
    await lockSet.press('Enter');
    assert(await set.isDisabled());
    assert.equal(await lockSet.getAttribute('aria-pressed'),'true');
    assert(!await iv.locator('.iv-fix-set').isVisible());
    assert.equal(await read('.iv-fix-bag bdi'),'50mL');
    await lockBag.click();
    assert(await iv.locator('.iv-auto-amount').isVisible());
    assert(!await added.isVisible());
    assert(!await iv.locator('.iv-unreachable').isVisible());
    assert.equal(await read('.iv-rate'),'1.11mg/min');
    const checkDraw = async () => {
      const mass = parseFloat(await read('.iv-add'));
      const draw = parseFloat(await read('.iv-draw'));
      const drip = parseInt(await read('.iv-drops'));
      const pct = parseInt(await read('.iv-percent'));
      assert.equal(mass, Number(await added.inputValue()));
      assert(Math.abs(mass - 50 * draw) < 1e-8);
      assert(Math.abs(draw*100 - Math.round(draw*100)) < 1e-8);
      assert.equal(drip, Math.round(24*(pct/100)**2)*5);
      const actual = drip / 60 * mass / (Number(await bag.inputValue()) + draw);
      const aim = Number(await iv.locator('.iv-workspace').getAttribute('data-maintenance')) * Number(await weight.inputValue()) / 83;
      assert(actual >= aim && actual < aim * 1.01, 'Verify the unrounded B456 maintenance estimate');
      assert.equal(await read('.iv-quick-set strong'),'60gtt/mL');
      assert.equal(await read('.iv-quick-rate strong'),drip+'gtt/min');
    };
    await checkDraw();
    await lockBag.click();
    await bag.selectOption('1000');
    await lockBag.click();
    await weight.fill('105');
    await checkDraw();
    assert(parseFloat(await read('.iv-draw'))>10, 'Repeated draws must be possible');
    await iv.locator('.iv-reset').click();
    assert.equal(await weight.inputValue(),'83');
    assert.equal(await bag.inputValue(),'1000');
    assert.equal(await set.inputValue(),'60');
    assert(await bag.isDisabled() && await set.isDisabled());
    await checkDraw();
    await lockBag.click();
    await lockSet.click();
    assert(await added.isEditable());
    await iv.locator('.iv-reset').click();
    await weight.fill('100');
    await set.selectOption('60');
    await verifyFix('set');
    assert.equal(await bag.inputValue(),'100');
    assert.equal(await added.inputValue(),'50');
    assert.equal(await read('.iv-quick-rate strong'),'45gtt/min');
    await iv.locator('.iv-set').selectOption('60');
    await weight.fill('83');
    assert.equal(await p.locator('#infusion-magnesium-sulfate .iv-band b').textContent(),'91% to 100% · 100 to 120gtt/min');
    assert.equal(await read('.iv-target b'),'98% · 115gtt/min');
    assert.equal(await read('.iv-rate'),'0.95mg/min');
    await wheel.press('PageDown');
    assert.equal(await read('.iv-percent'),'88%');
    assert(await iv.locator('.iv-below').isVisible());
    await iv.locator('.iv-target').click();
    assert.equal(await read('.iv-percent'),'98%');
    await iv.locator('.iv-toggle').click();
    assert.equal(await read('.iv-rate'),'0mg/min');
    assert.equal(await rateState(),'off');
    assert.equal(await read('.iv-duration'),'—');
    await iv.locator('.iv-toggle').click();
    assert.equal(await read('.iv-percent'),'100%');
    await iv.locator('.iv-reset').click();
    assert.equal(await read('.iv-rate'),'0.99mg/min');
    await wheel.hover();
    await p.mouse.wheel(0,-100);
    await p.waitForFunction(()=>document.querySelector('#infusion-ketamine .iv-percent').textContent==='59%');
    await wheel.press('ArrowUp');
    assert.equal(await read('.iv-percent'),'60%');
    await iv.locator('.iv-math summary').click();
    assert.match(await read('.iv-eq-clamp'),/60%.*45gtt/);
    assert.match(await read('.iv-eq-setting'),/40gtt.*58%/);
    await iv.locator('.iv-math summary').click();
    await iv.locator('.iv-reset').click();
    if (width === 390) {
      const client = await p.context().newCDPSession(p);
      // A partly visible wheel can be covered by the sticky medication list.
      await wheel.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      const {x,y,width:w,height:h} = await iv.locator('.iv-track').boundingBox();
      const touch = (type, f) => client.send('Input.dispatchTouchEvent',
        {type, touchPoints:f ? [{x:x+w/2,y:y+h*f}] : []});
      const start = await p.evaluate(()=>scrollY);
      await touch('touchStart', .46);
      for (const f of [.55,.7,.8,.9]) await touch('touchMove',f);
      await touch('touchEnd');
      assert.equal(await read('.iv-percent'),'0%');
      assert.equal(await p.evaluate(()=>scrollY),start);
      await iv.locator('.iv-target').tap();
      assert.equal(await read('.iv-percent'),'58%');
      await client.detach();
    }
    await card.locator('.med-mode button:first-child').click();
    assert(await card.locator('.med-single').isVisible());
    assert.equal(await iv.isVisible(),false);
    assert.equal(new URL(p.url()).hash,'#d-ketamine');
    await card.locator('.med-mode button:last-child').press('Enter');
    assert.equal(new URL(p.url()).hash,'#infusion-ketamine');
    assert.equal(await card.locator('.med-mode [aria-pressed=true]').textContent(),'Infusion');
    assert.equal(await iv.evaluate(el=>el.getAnimations().length),0,'Respect reduced motion');
    await checkFit(p,'#infusion-ketamine');
    await visit(p,'medications.html#d-ketamine+d-propofol');
    const prop = p.locator('#d-propofol');
    await card.locator('.med-mode button:last-child').click();
    assert(await prop.locator('.med-single').isVisible());
    await prop.locator('.med-mode button:last-child').click();
    await prop.locator('.iv-editor>summary').click();
    await prop.locator('.iv-weight').fill('100');
    assert.equal(await weight.inputValue(),'100');
    assert.equal(await prop.locator('.iv-estimate strong').textContent(),'≈3.61mg/min');
    await prop.locator('.iv-weight').fill('83');
    await prop.locator('.iv-clamp').press('PageUp');
    assert.equal(await prop.locator('.iv-drops').textContent(),'30gtt/min');
    await prop.locator('.iv-clamp').press('ArrowDown');
    await prop.locator('.iv-clamp').press('ArrowDown');
    await prop.locator('.iv-clamp').press('ArrowDown');
    await prop.locator('.iv-clamp').press('ArrowDown');
    assert.equal(await prop.locator('.iv-estimate strong').textContent(),'≈3mg/min');
    assert.equal(await prop.locator('.iv-rate').textContent(),'4.17mg/min');
    assert.equal(await iv.locator('.iv-rate').textContent(),'0.99mg/min');
    assert.equal(new URL(p.url()).hash,'#d-ketamine+d-propofol');
    await checkFit(p,'#infusion-ketamine');
    await checkFit(p,'#infusion-propofol');
    await visit(p,'items.html#item-pressure-bandage+item-emergency-trauma-dressing');
    const facts = p.locator('#item-detail .item-differences:visible strong');
    const weights = p.locator('#item-detail .weight-difference:visible');
    assert.deepEqual(await facts.allTextContents(),['Yes','No']);
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await checkFit(p,'#item-detail');
    await p.locator('#item-choice').selectOption('item-normal-saline');
    assert.equal(await facts.count(),0,'Unrelated items must not inherit a comparison');
    await p.locator('#item-other-choice').selectOption('item-plasma');
    assert.deepEqual(await facts.allTextContents(),['0%','30%']);
    await p.locator('#item-choice').selectOption('item-stored-whole-blood');
    assert.deepEqual(await facts.allTextContents(),['100% if accepted','30%']);
    await p.locator('#item-other-choice').selectOption('item-stored-whole-blood');
    const first = p.locator('#item-variant'), other = p.locator('#item-other-variant');
    await other.selectOption(await first.inputValue());
    assert.equal(await weights.count(),0);
    assert.equal(await facts.count(),0);
    await other.selectOption('ACME_BloodBag_O_1000');
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await p.reload();
    await p.locator('dialog[open]').waitFor();
    assert.deepEqual(await weights.allTextContents(),['Lighter','Heavier']);
    await p.locator('#item-choice').selectOption('item-iv-start-kit');
    await p.locator('#item-other-choice').selectOption('item-20g-iv-catheter');
    assert.deepEqual(await facts.allTextContents(),['375mL/min','87.5mL/min']);
    await first.selectOption('ACME_IVStartKit_20g');
    assert.equal(await facts.count(),0,'Equal base flow must not be highlighted');
    await checkFit(p,'#item-detail');
    await p.close();
  }
  const p = await page(1440);
  await visit(p,'medications.html');
  await options(p).selectOption('Raised intracranial pressure');
  const list = await rows(p);
  for (const lang of ['de','fr','zh-CN','ar','en-US']) {
    await p.locator('#wiki-language').click();
    await p.locator('button[data-language="'+lang+'"]').click();
    await p.waitForFunction(code=>document.documentElement.lang===code,lang);
    assert.equal(await options(p).inputValue(),'Raised intracranial pressure');
    assert.equal(await p.locator('.med-filter span').innerText(), await options(p).locator('option:checked').textContent());
    assert.deepEqual((await rows(p)).sort(),[...list].sort(),'Keep the same medicines when names reorder');
    await checkFit(p,'.med-filter');
  }
  await p.close();
  const unavailable = await page(390);
  await visit(unavailable,'medications.html#infusion-calcium-gluconate');
  const example = unavailable.locator('#infusion-calcium-gluconate');
  await example.locator('.iv-editor>summary').click();
  await example.locator('.iv-set').selectOption('60');
  await example.locator('.iv-amount').fill('2');
  await example.locator('.iv-amount').fill('');
  await example.locator('.iv-lock-set').click();
  await unavailable.reload();
  await example.waitFor();
  if (!(await example.locator('.iv-editor').evaluate(el=>el.open))) {
    await example.locator('.iv-editor>summary').click();
  }
  assert(await example.locator('.iv-set').isDisabled());
  assert.equal(await example.locator('.iv-amount').inputValue(),'2');
  await example.locator('.iv-lock-bag').click();
  assert(await example.locator('.iv-blocked').isVisible());
  assert.equal(await example.locator('.iv-alternative:not([hidden]) bdi').textContent(),'10gtt/mL');
  assert.equal(await example.locator(':is(.iv-auto-amount,.iv-fix,.iv-device,.iv-mix,.iv-readout,.iv-math):visible').count(),0);
  await example.locator('.iv-lock-bag').click();
  assert.equal(await example.locator('.iv-amount').inputValue(),'2');
  assert(await example.locator('.iv-mix').isVisible());
  await unavailable.close();
  // Both directions, the stacked comparison switch, and an RTL row.
  for (const [width,lang,pair] of [[1440,'en-US',false],[485,'en-US',false],[390,'en-US',false],[390,'ar',false],[390,'en-US',true]]) {
    const motion = await page(width);
    await motion.emulateMedia({reducedMotion:'no-preference'});
    await visit(motion,'medications.html?wiki-language='+lang+'#d-ketamine'+(pair ? '+d-propofol' : ''));
    const mode = motion.locator('#d-ketamine .med-mode');
    await mode.waitFor();
    const test = await mode.evaluate(async el=>{
      const card = el.closest('.drug');
      const box = () => el.getBoundingClientRect();
      const active = () => el.querySelector('[aria-pressed=true]');
      function aligned() {
        const bar = getComputedStyle(el,'::before');
        const button = active().getBoundingClientRect();
        return Math.abs(parseFloat(bar.left) + box().left + el.clientLeft - button.left) < 1.1 &&
          Math.abs(parseFloat(bar.top) + box().top + el.clientTop - button.top) < 1.1;
      }
      const first = aligned();
      el.lastElementChild.click();
      const moving = card.querySelector('.med-infusion').getAnimations().some(a=>
        a.effect.getKeyframes().some(k=>k.height && !k.clipPath));
      el.firstElementChild.click();
      el.lastElementChild.click();
      await Promise.allSettled(card.getAnimations({subtree:true}).map(a=>a.finished));
      return [first,moving,aligned(),el.querySelectorAll('[aria-pressed=true]').length,
        card.querySelector('.med-infusion').getAnimations().length,
        card.querySelector('.med-single').getClientRects().length];
    });
    assert.deepEqual(test,[true,true,true,1,0,0],lang+' dose morph at '+width);
    const frames = await motion.locator('#infusion-ketamine .iv-workspace').evaluate(async iv => {
      const editor = iv.querySelector('.iv-editor');
      const summary = editor.querySelector('summary');
      const active = () => iv.getAnimations({subtree:true}).filter(a=>a.id==='mix-disclosure');
      const rect = sel => iv.querySelector(sel).getBoundingClientRect();
      const rtl = getComputedStyle(iv).direction==='rtl';
      function frame() {
        const panel = iv.getBoundingClientRect();
        const pos = sel => rtl ? panel.right - rect(sel).right : rect(sel).left - panel.left;
        return {
          height:panel.height, top:rect('.iv-track').top-panel.top, row:rect('.iv-percent').top-panel.top,
          set:pos('.iv-quick-set strong'), rate:pos('.iv-percent'),
          width:rect('.iv-track').width, size:rect('.iv-track').height
        };
      }
      const snap = ms=>{
        for(const a of active()) { a.pause(); a.currentTime=ms; }
        return frame();
      };
      const wait = async()=>{
        const animations = active();
        animations.forEach(a=>a.finish());
        await Promise.allSettled(animations.map(a=>a.finished));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      };
      const compact = frame();
      summary.click();
      const first = snap(0), lead = snap(75), push = snap(125), spread = snap(200);
      await wait();
      const open = frame();
      const inset = () => [...iv.querySelectorAll('.iv-lock svg')].every(svg=>{
        const extent = svg.getBoundingClientRect();
        const path = svg.querySelector('.iv-shackle').getBoundingClientRect();
        return path.top-extent.top > extent.height/26 && path.right < extent.right && path.left > extent.left;
      });
      const locks = inset();
      summary.click();
      const reverse = snap(200);
      summary.click();
      const resume = frame();
      summary.click();
      await wait();
      return {compact,first,lead,push,spread,open,locks,reverse,resume,last:frame(),idle:!editor.open && !editor.classList.contains('iv-moving') && !active().length};
    });
    const {compact,first,lead,push,spread,open,locks,reverse,resume,last,idle} = frames;
    const near = (x,y) => Math.abs(x-y)<.5;
    assert(locks && idle,'Shackles fit the SVG and repeated taps leave no animations');
    for (const key of ['height','set','rate']) {
      assert(near(first[key],compact[key]) && near(last[key],compact[key]),'Stable compact '+key);
      assert(near(spread[key],reverse[key]) && near(resume[key],reverse[key]),'Reversible '+key);
    }
    if (compact.width) {
      assert(near(first.top,compact.top) && lead.size>compact.size && lead.size<open.size,'Roller grows below its readings');
      for (const f of [first,lead,push,spread,open]) {
        assert(near(compact.row,f.row) && near(compact.set,f.set) && near(compact.rate,f.rate),
          'Keep the clamp percentage and drip set anchored as the editor opens');
      }
      assert(near(reverse.top,spread.top) && near(resume.top,spread.top));
      assert(near(lead.width/lead.size,open.width/open.size),'Clamp keeps its proportions');
    }
    await motion.close();
  }
  assert.deepEqual(issues,[]);
  console.log('Checked filters for all 32 medications, matching uses, language changes, item differences and variants.');
} finally {
  await browser.close();
}
