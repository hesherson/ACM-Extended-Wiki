import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { waitForGuide } from './reader.mjs';

const root = resolve(import.meta.dirname, '..');
const home = pathToFileURL(resolve(root, 'docs/index.html')).href;
const explicitHome = home + '#home';
const tasks = JSON.parse(await readFile(resolve(root, 'src/search_questions.json'), 'utf8'));
assert(tasks.length, 'Missing curated search questions');
const queries = tasks.flatMap(({ ask, href, aliases }) => {
  const full = ask.endsWith('?') ? ask : 'How do I ' + ask + '?';
  return [...new Set([full, ask, ...aliases])].map(query => ({ query, href }));
});
// Keep uncurated searches working when the question list changes.
queries.push(
  {query:'Why is direct pressure special?', href:'bleeding.html#direct-pressure-over-a-fracture'},
  {query:'What makes holding pressure useful?', href:'bleeding.html#direct-pressure-over-a-fracture'},
  {query:'Can I do something else while applying pressure?', href:'bleeding.html#direct-pressure-over-a-fracture'},
  {query:'What is the point of a calcium infusion over push dose?', href:'fluids.html#calcium-delivery'},
  {query:'Calcium gluconate bolus vs drip', href:'fluids.html#calcium-delivery'},
  {query:'What if I infuse calcium instead of pushing it?', href:'fluids.html#calcium-delivery'},
  {query:'Why is my IV dripping so slowly?', href:'flight.html#poiseuille'},
  {query:'How do I control the drip rate on my IV?', href:'drip.html#pfc-and-tfc'},
  {query:'What is the purpose of a chest seal?', href:'chest.html#chest-seal'},
  {query:'Why should I choose ketamine instead of fentanyl?', href:'medications.html#d-ketamine+d-fentanyl'},
  {query:'pressure bandage vs elastic wrap', href:'items.html#item-pressure-bandage+item-elastic-wrap'},
  {query:'bandage vs wrap', href:'items.html#item-pressure-bandage+item-elastic-wrap'},
  {query:'fentanly', href:'medications.html#d-fentanyl'},
  {query:'ketamine', href:'medications.html#d-ketamine'},
  {query:'ketamine maintenance infusion rate', href:'medications.html#infusion-ketamine'},
  {query:'ketamine sedation infusion', href:'medications.html#infusion-ketamine'},
  {query:'ketamine maintenance dose', href:'medications.html#infusion-ketamine'},
  {query:'Ketamin Infusionsrate', href:'medications.html#infusion-ketamine'},
  {query:'propofol drip', href:'medications.html#infusion-propofol'},
  {query:'norepinephrine infusion', href:'medications.html#infusion-norepinephrine'},
  {query:'norepi infusion', href:'medications.html#infusion-norepinephrine'},
  {query:'ketamine infusion recipe', href:'infusions.html#infusion-ketamine'},
  {query:'cardiac epinephrine infusion', href:'infusions.html#infusion-epinephrine-cardiac-vial'},
  {query:'CPR stamina drain per minute', href:'settings.html#opt-cpr-stamina-rate'},
  {query:'CPR endurance', href:'settings.html#opt-cpr-endurance'},
  {query:'circuit disconnect', href:'troubleshooting.html#vent-circuit-disconnect'},
  {query:'TQ', href:'bleeding.html#hemorrhage-classes'}
);
const needle = 'What keybind do I press to release the IV from the catheter?';
const dose = "What is fentanyl's dose?";

async function checkRankings(page) {
  // Search updates synchronously. Exercise the real input listener in one browser
  // call and report every ranking failure together.
  const failures = await page.locator('#q').evaluate((input, cases) => {
    const results = document.getElementById('qr');
    const failures = [];
    input.focus();
    for (const { query, href } of cases) {
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const first = results.querySelector('a[href]');
      const actual = results.hidden ? null : first?.getAttribute('href');
      if (actual !== href) failures.push({ query, expected: href, actual });
    }
    return failures;
  }, queries);
  assert.deepEqual(failures, [], 'Unexpected first results at ' + page.viewportSize().width + 'px');
}

async function search(page, query, href) {
  await page.goto(explicitHome);
  const input = page.locator('.question-box #q');
  await input.fill(query);
  const first = page.locator('#qr a[href]').first();
  await first.waitFor({ state: 'visible' });
  assert.equal(await first.getAttribute('href'), href, query);
  assert.doesNotMatch(await first.innerText(), /How do I (?:How|What|When|Where|Which|Why)\b|\?\?/i, query);
  for (const item of [input, first]) {
    const box = await item.boundingBox();
    assert(box && box.x >= -1 && box.x + box.width <= page.viewportSize().width + 1,
      'Search extends past the viewport for ' + query);
  }
  return first;
}

async function checkQuestionAnswers(page) {
  const pressure = await search(page,'Why is direct pressure special?', 'bleeding.html#direct-pressure-over-a-fracture');
  assert.match(await pressure.locator('.answer').innerText(),/one hand free.*both hands/);
  const calcium = await search(page,'What is the point of a calcium infusion over push dose?', 'fluids.html#calcium-delivery');
  assert.match(await calcium.locator('.answer').innerText(),/roller clamp.*elemental calcium/);
  await calcium.click();
  await waitForGuide(page,'fluids.html#calcium-delivery');
  await page.locator('#calcium-delivery').waitFor({state:'visible'});
}

async function checkKeyboard(page) {
  await page.goto(home);
  const input = page.locator('.question-box #q');
  await input.focus();
  const results = page.locator('#qr a[href]');
  await results.nth(1).waitFor({ state: 'visible' });
  for (const [key, item] of [['ArrowDown', results.first()], ['ArrowDown', results.nth(1)],
    ['ArrowUp', results.first()], ['ArrowUp', input]]) {
    await page.keyboard.press(key);
    assert(await item.evaluate(el => document.activeElement === el), 'Incorrect search focus after ' + key);
  }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert(await page.locator('#qr').isHidden(), 'Escape should close results');
  assert(await input.evaluate(el => document.activeElement === el), 'Escape should return to search');

  const ivLink = 'access.html#iv-step-12';
  const first = await search(page, needle, ivLink);
  await page.keyboard.press('ArrowDown');
  assert(await first.evaluate(el => document.activeElement === el));
  await page.keyboard.press('Enter');
  await waitForGuide(page, ivLink);
  const control = page.locator('[data-slide][aria-labelledby="iv-step-12"] .iv-control');
  await control.waitFor({ state: 'visible' });
  assert.match(await control.innerText(), /MMB\s*Middle click/i);

  const doseLink = 'medications.html#d-fentanyl';
  await search(page, dose, doseLink);
  await page.keyboard.press('Enter');
  await waitForGuide(page, doseLink);
  const answer = page.locator('#d-fentanyl .med-indication .med-dose-row .med-amount').first();
  await answer.waitFor({ state: 'visible' });
  assert.equal(await answer.textContent(), '1mcg/kg');
  assert(await page.locator('#d-fentanyl-lozenge').isHidden());

  const infusionLink = 'medications.html#infusion-ketamine';
  await search(page, 'ketamine maintenance infusion rate', infusionLink);
  assert.equal(await page.locator('#qr a[href="infusions.html#infusion-ketamine"]').count(), 1);
  await page.keyboard.press('Enter');
  await waitForGuide(page, infusionLink);
  await page.locator('#d-ketamine #infusion-ketamine').waitFor({ state: 'visible' });
}

async function checkPair(page, query, left, right) {
  const href = 'medications.html#' + left + '+' + right;
  const link = await search(page, query, href);
  await link.click();
  await waitForGuide(page, href);
  for (const [side, id] of [['left', left], ['right', right]]) {
    const picker = page.locator('button[data-compare-' + side + ']');
    await picker.waitFor({ state: 'visible' });
    assert.equal(await picker.getAttribute('value'), id, query);
    assert(await page.locator('#' + id + ' .dn').isVisible(), query);
  }
  assert.equal(await page.locator('.drug:visible').count(), 2, query);
}

async function checkSearchFocus(width) {
  const page = await browser.newPage({viewport:{width,height:900},hasTouch:width<820,reducedMotion:'no-preference'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.clock.install();
  const dialog = page.locator('dialog.search-split');
  for (const query of ['Direct Pressure vs Bandages and what makes them unique',
      'CPR vs Direct Pressure','IV vs IO','How are a tourniquet and bandages different?']) {
    await page.goto(explicitHome);
    const input = page.locator('.question-box #q');
    await input.fill(query);
    await input.press('Enter');
    await dialog.waitFor();
    const topics = dialog.locator('.split-topic:visible');
    assert.equal(await topics.count(),2,query);
    const links = new Set();
    for (const topic of await topics.all()) {
      assert(await topic.locator('.search-hit:visible').count(),query);
      const href = await topic.locator('a[href*=".html#"]:visible').first().getAttribute('href');
      assert.match(href,/\.html#.+/,query);
      links.add(href);
    }
    assert.equal(links.size,2,'Each column links to its own guide topic');
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'The split view fits the viewport');
    if (query.startsWith('CPR')) assert.match(await topics.last().innerText(),/CPR or bagging/);
    if (query.startsWith('Direct Pressure')) {
      assert.match(await topics.first().locator('.search-hit').innerText(),/28%/);
      assert.match(await topics.last().innerText(),/another player/i);
      await topics.last().locator('a[href$="#item-trauma-dressing"]').click();
      await waitForGuide(page,'bleeding.html#item-trauma-dressing');
      const hit = page.locator('main .search-hit').filter({hasText:'One dressing covers several wounds'});
      await hit.waitFor();
      assert(await hit.evaluate(el=>el.getBoundingClientRect().top<innerHeight),'The linked passage is in view');
      continue;
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
  }
  const pressure = 'bleeding.html#direct-pressure-over-a-fracture';
  await search(page,'Why is direct pressure special?',pressure);
  await page.keyboard.press('Enter');
  await waitForGuide(page,pressure);
  await page.locator('main .search-hit:visible').first().waitFor();
  assert(await page.locator('main .search-muted:visible').count(),'The surrounding text dims briefly');
  const highlights = await page.locator('main .search-hit').allTextContents();
  assert.match(highlights.join(' '),/one hand free/);
  assert.match(highlights.join(' '),/both hands/);
  assert.equal(await page.locator('main figcaption.search-hit').count(),0);
  await page.clock.fastForward(3100);
  assert.equal(await page.locator('main :is(.search-hit,.search-muted)').count(),0,'Clear the search focus');
  const fentanyl = 'medications.html#d-fentanyl';
  await search(page,'What is fentanyl’s dose?',fentanyl);
  await page.keyboard.press('Enter');
  await waitForGuide(page,fentanyl);
  await page.locator('#d-fentanyl .search-hit:visible').first().waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
}

async function checkNeckJoke() {
  const page = await browser.newPage({viewport:{width:1440,height:860},reducedMotion:'no-preference'});
  page.setDefaultTimeout(5000);
  await page.clock.install();
  await page.goto(new URL('bleeding.html',home).href);
  // Playwright's clock advances the dialog timers, not media or compositor time.
  await page.evaluate(() => {
    window.slams = {tracks:0, peaks:[]};
    HTMLMediaElement.prototype.play = async function() {
      if (this.src.endsWith('/audio/neck-slam.mp3')) slams.tracks++;
    };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function(...args) {
      const animation = animate.apply(this,args);
      if (animation.id === 'neck-shake' && this.matches('.neck-message')) {
        let peak = 0;
        for (const {transform} of animation.effect.getKeyframes()) {
          const {m41,m42} = new DOMMatrix(transform === 'none' ? undefined : transform);
          if (!m41 && !m42 && peak) { slams.peaks.push(peak); peak = 0; }
          peak = Math.max(peak,Math.hypot(m41,m42));
        }
      }
      return animation;
    };
  });
  const input = page.locator('#q');
  const result = page.locator('#qr a[data-neck-joke]');
  const dialog = page.locator('dialog.neck-joke[open]');
  const phrases = ['How do i tourniquet the neck?', 'Can I tourniquet the neck?', 'Neck tourniquet'];
  for (const [i,ordinary] of ['neck injury','limb tourniquet','tourniquet'].entries()) {
    await input.fill(phrases[i]);
    assert(await result.isVisible(),phrases[i]);
    assert.equal(await result.getAttribute('href'),'index.html#home');
    await input.fill(ordinary);
    assert.equal(await result.count(),0,ordinary);
    assert(await page.locator('#qr a[href]').first().isVisible(),ordinary);
  }
  await input.fill(phrases[0]);
  assert.equal(await dialog.count(),0,'Typing alone should not interrupt the guide');
  await input.press('Enter');
  await dialog.locator('.neck-guide').waitFor();
  assert.equal(await page.evaluate(() => slams.tracks),1,'Start the impact track with the guide');
  assert.equal(await dialog.locator('.neck-guide h2').textContent(),'Neck Tourniquet');
  await page.clock.fastForward(3600);
  const message = await dialog.locator('.neck-message > span').allTextContents();
  assert.equal(message.join(' '),"NO YOU CAN'T TQ THE NECK DUMBASS!");
  const peaks = await page.evaluate(() => slams.peaks);
  assert.equal(peaks.length,message.length,'One shake for each word');
  assert(peaks.at(-1) > Math.max(...peaks.slice(0,-1)),'The last word shakes hardest');
  await page.clock.fastForward(2000);
  await page.locator('dialog.neck-joke').waitFor({state:'detached'});
  await page.locator('.question-box #q').waitFor();
  assert.equal(await input.inputValue(),'');
  await page.emulateMedia({reducedMotion:'reduce'});
  await input.fill(phrases[2]);
  await result.click();
  await dialog.waitFor();
  await page.clock.fastForward(2000);
  assert.deepEqual(await page.evaluate(() => slams),{tracks:1,peaks},'Reduced motion skips sound and shake');
  await page.keyboard.press('Escape');
  await page.locator('dialog.neck-joke').waitFor({state:'detached'});
  assert.equal(await page.locator('#veil.on, body.nav-open, main[inert]').count(),0);
  await page.close();
}

async function checkRecovery(page, touch) {
  const input = page.locator('#q');
  const results = page.locator('#qr');
  const links = results.locator('a[href]');
  const ranking = () => links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href')));
  const scroll = () => results.evaluate(el => el.scrollTop);
  const closed = async () => {
    assert(await results.isHidden(), 'Results covered the answer');
    assert.equal(await page.locator('#veil.on, body.nav-open, main[inert]').count(), 0);
  };
  // Exercise a home search, the guide drawer and a link within the same document.
  for (const file of ['index.html','access.html','bleeding.html']) {
    const samePage = file === 'bleeding.html';
    const atHome = file === 'index.html';
    const start = atHome ? explicitHome : new URL(file, home).href;
    await page.goto(start);
    if (atHome) assert(await page.locator('.question-box #q').isVisible());
    await page.evaluate(() => {
      history.replaceState({...history.state, otherState:17}, '');
      return document.fonts.ready;
    });
    assert.equal(await input.inputValue(), '', 'New visit kept the old search');
    await closed();
    if (touch && !atHome) {
      await page.locator('#mSearch').tap();
      await page.waitForFunction(() => document.querySelector('#q:focus'));
    }
    const query = samePage ? 'TQ' : 'blood';
    await input.fill(query);
    const expected = await ranking();
    const selected = samePage ? links.first() : links.last();
    const href = await selected.getAttribute('href');
    if (samePage) assert(href.startsWith(file + '#'));
    else {
      assert(expected.length > 1);
      await selected.scrollIntoViewIfNeeded();
    }
    const top = await scroll();
    if (!samePage) assert(top > 0, 'Exercise a scrolled list of alternatives');
    if (touch) await selected.tap();
    else if (samePage) await input.press('Enter');
    else await selected.press('Enter');
    await waitForGuide(page, href);
    await closed();

    await page.goBack();
    await page.waitForURL(start);
    await results.waitFor({state:'visible'});
    assert.equal(await input.inputValue(), query);
    assert.deepEqual(await ranking(), expected, 'Back changed the ranked alternatives');
    assert.equal(await scroll(), top, 'Back lost the result list position');
    assert(await selected.evaluate(el => document.activeElement === el && !el.closest('[inert]')));
    assert.equal(await page.locator('#veil.on').count(), 0);
    assert.equal(await page.evaluate(() => history.state.otherState), 17);
    if (samePage) {
      await page.goForward();
      await closed();
      await page.goBack();
      await results.waitFor({state:'visible'});
    }
    await page.keyboard.press('Escape');
    await closed();
    await page.goForward();
    await page.goBack();
    await closed();
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
try {
  const motion = await browser.newPage({ viewport:{width:1440,height:860} });
  await motion.goto(home);
  await motion.evaluate(()=>document.fonts.ready);
  for (const enabled of [true,false]) {
    await motion.emulateMedia({reducedMotion:enabled?'no-preference':'reduce'});
    await motion.locator('#q').fill('air');
    await motion.evaluate(()=>Promise.allSettled(document.querySelector('#qr').getAnimations({subtree:true}).map(a=>a.finished)));
    const state = await motion.locator('#q').evaluate(input=>{
      const list=document.querySelector('#qr');
      const rows=()=>[...list.querySelectorAll(':scope > a')];
      const previous = rows();
      input.value='airw';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      const moved = rows().find((row,i)=>previous.indexOf(row)>i);
      return {retained:!!moved, sliding:moved?.getAnimations().some(a=>a.id==='search-reorder')};
    });
    assert.deepEqual(state,{retained:true,sliding:enabled});
    await motion.locator('#q').fill('blood lo');
    assert(await motion.locator('#qr > a:not([data-suggestion])').count()>0);
  }
  await motion.close();
  const animated = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await animated.clock.install();
  await animated.goto(home);
  await animated.evaluate(() => document.fonts.ready);
  const prompt = animated.locator('.question-prompt .live-letters');
  assert.equal(await prompt.textContent(), 'How do I ____?');
  for (const [i, text] of ['How do I place an IV?', dose, needle].entries()) {
    await animated.clock.fastForward(i ? 3000 : 1200);
    assert.equal(await prompt.textContent(), text);
    assert(await prompt.evaluate(el => el.offsetWidth <= el.closest('.question-prompt').clientWidth));
  }
  await animated.locator('.question-go').click();
  await waitForGuide(animated, 'access.html#iv-step-12');
  const outline = animated.locator('#sbList .nav-topic');
  const opened = animated.locator('#sbList .nav-topic[open]');
  const count = await opened.count();
  assert.equal(count, await outline.count(), 'All skill headings are available on entry');
  await outline.first().locator('summary').click();
  assert.equal(await opened.count(), count - 1, 'Closing one guide topic leaves the rest open');
  await outline.first().locator('summary').click();
  assert.equal(await opened.count(), count, 'Guide topics expand independently');
  await animated.close();
  const flight = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  await flight.clock.install();
  await flight.goto(home);
  // The virtual clock advances canvas frames but not the browser's audio clock.
  await flight.evaluate(()=>{
    const playing = new Set();
    let starts = 0;
    HTMLMediaElement.prototype.play = async function() {
      if (this.src.endsWith('/audio/carpet-flight.mp3')) {
        starts++;
        playing.add(this);
      }
    };
    HTMLMediaElement.prototype.pause = function() { playing.delete(this); };
    window.flightAudio = () => ({starts, playing:playing.size});
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
      if (image.src?.endsWith('/img/carpet-medic.webp')) window.riderDrawn = true;
      // A local file image taints the destination. Sample the foil before compositing.
      if (this.canvas.hasAttribute('data-magic-carpet') && image instanceof HTMLCanvasElement)
        window.foilSurface = image;
      return draw.call(this,image,...args);
    };
  });
  const blanket = flight.locator('canvas[data-magic-carpet]');
  const trigger = (text='magic carpet') => flight.locator('#q').fill(text);
  async function checkFlight(active, starts) {
    if (active) await flight.locator('html.carpet-glitch canvas[data-magic-carpet]').waitFor({state:'attached',timeout:5000});
    assert.equal(await blanket.count(), active ? 1 : 0);
    assert.equal(await flight.locator('html.carpet-glitch').count(), active ? 1 : 0);
    assert.deepEqual(await flight.evaluate(()=>window.flightAudio()), {starts, playing:active ? 1 : 0});
  }
  await trigger('Magic Carpet');
  await flight.waitForFunction(()=>window.riderDrawn, null, {timeout:5000});
  await flight.clock.fastForward(3000);
  await checkFlight(true,1);
  assert(await flight.evaluate(()=>{
    const c=window.foilSurface;
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let silver=0, gold=0;
    for (let i=0;i<pixels.length;i+=4) {
      if (pixels[i+3]<240) continue;
      if (pixels[i]>145 && Math.abs(pixels[i]-pixels[i+2])<22) silver++;
      if (pixels[i]-pixels[i+2]>75) gold++;
    }
    return silver>gold && gold>50;
  }), 'The blanket has a silver face and a gold reverse');
  await flight.clock.fastForward(9000);
  await checkFlight(false,1);
  await flight.clock.pauseAt(new Date(await flight.evaluate(()=>Date.now()+2000)));
  await trigger();
  await flight.clock.fastForward(11999);
  await checkFlight(true,2);
  await flight.clock.fastForward(1);
  await checkFlight(false,2);
  await trigger();
  await trigger();
  await checkFlight(true,4);
  await flight.keyboard.press('Escape');
  await checkFlight(false,4);
  await flight.emulateMedia({reducedMotion:'reduce'});
  await trigger();
  await flight.clock.fastForward(550);
  await checkFlight(false,4);
  await flight.emulateMedia({reducedMotion:'no-preference'});
  await trigger();
  await checkFlight(true,5);
  await flight.locator('#q').fill('Fentanyl');
  await flight.locator('#q').press('Enter');
  await flight.locator('main.page-medications').waitFor();
  await checkFlight(false,5);
  await flight.close();
  await checkNeckJoke();
  for (const width of [1440, 390]) {
    await checkSearchFocus(width);
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch:width < 820 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(home);
    await checkRankings(page);
    await checkKeyboard(page);
    await checkQuestionAnswers(page);
    await checkPair(page, 'Compare ketamine and propofol', 'd-ketamine', 'd-propofol');
    await checkPair(page, 'Morphine vs fentanyl', 'd-morphine', 'd-fentanyl');
    await checkRecovery(page, width < 820);
    if (width < 820) {
      await page.goto(explicitHome);
      await page.locator('.question-box #q').fill('Fentanyl');
      await page.locator('#q').press('Enter');
      await page.locator('main.page-medications').waitFor();
      await page.locator('#mSearch').tap();
      await page.locator('#q').fill('intubation');
      await page.locator('#q').press('Enter');
      await page.locator('main.page-airway').waitFor();
      await page.goBack();
      await page.locator('.side #qr:visible').waitFor();
      assert.equal(await page.locator('#q').inputValue(),'intubation');
      await page.goBack();
      await page.locator('.question-box #qr:visible').waitFor();
      assert.equal(await page.locator('#q').inputValue(),'Fentanyl');
      assert.equal(await page.locator('body.nav-open,main[inert]').count(),0);
      await page.goForward();
      await page.goForward();
      await page.locator('main.page-airway').waitFor();
      assert.equal(await page.locator('body.nav-open,main[inert]').count(),0);
    }
    assert.deepEqual(errors, [], 'Search page errors at ' + width + 'px');
    await page.close();
    console.log(width + 'px checked ' + queries.length + ' search phrases, keyboard controls, answers, comparisons and Back');
  }
} finally {
  await browser.close();
}
