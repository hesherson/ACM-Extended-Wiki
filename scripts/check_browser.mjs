import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkGuideLayout, revealSection, selectMedication, waitForGuide } from "./reader.mjs";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const files = (await readdir(resolve(root, "docs"))).filter(f => f.endsWith(".html"));
const medicationData = JSON.parse(await readFile(resolve(root,'src/medication_cards.json'),'utf8'));
// Validate the displayed indications independently of the rendering code.
const firstUse = {
  'Low heart rate':'Low heart rate (HR)', 'Low blood pressure':'Low blood pressure (BP)',
  'IV leak':'Intravenous (IV) leak', 'Raised ICP':'Raised intracranial pressure (ICP)',
  'Regular SVT':'Regular supraventricular tachycardia (SVT)',
  'VF or pulseless VT':'Ventricular fibrillation (VF) or pulseless ventricular tachycardia (VT)',
  'VT with a pulse, VF or pulseless VT':'Ventricular tachycardia (VT) with a pulse, ventricular fibrillation (VF) or pulseless VT',
  'AFib with RVR, atrial tachycardia or SVT':'Atrial fibrillation (AFib) with rapid ventricular response (RVR), atrial tachycardia or supraventricular tachycardia (SVT)'
};
for (const card of Object.values(medicationData)) for (const indication of card.indications) {
  const key = Object.keys(firstUse).find(key => indication.use.startsWith(key));
  if (key) indication.use = indication.use.replace(key, firstUse[key]);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
let disclosures = 0;
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    await page.addInitScript(() => { if (window.top === window) localStorage.setItem('pillarStats', '1'); });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const file of files) {
      const url = pathToFileURL(resolve(root, "docs", file));
      if (file === "index.html") url.hash = "home";
      await page.goto(url.href);
      if (file === "index.html") assert(await page.locator("main.page-index .question-box").isVisible());
      await checkGuideLayout(page);
      if (file === 'medications.html' && width < 1200) {
        assert(await page.locator('.med-index').isVisible(), 'Show the medication list on entry');
        await page.keyboard.press('Escape');
      }
      assert.equal(await page.locator('main .copy-section-link, main [aria-label^="Copy link to "]').count(), 0,
        file + ": headings should not show copy controls");
      assert.equal(await page.locator('a[href*="ov_traps"]').count(), 0, file + ": removed page remains linked");
      assert(await page.locator(".brand-logo").evaluate(el => el.complete && el.naturalWidth > 0), file + ": logo failed to load");
      assert.equal(await page.locator('link[rel="icon"]').getAttribute("href"), "img/acme-favicon.png");
      assert.equal(await page.locator('.nav a[href="flight.html"]').textContent(), "Care in flight");
      if (file !== "index.html") {
        const link = await page.locator('.side nav a[href="' + file + '"]').first().textContent();
        const name = ({
          'access.html':'Intravenous (IV) and intraosseous (IO) access',
          'iv-sets.html':'Intravenous (IV) sets',
          'fluids.html':'Intravenous (IV) fluids',
          'cbrn.html':'Chemical, biological, radiological and nuclear (CBRN)',
          'tbi.html':'Traumatic brain injury (TBI)',
          'ov_bleeding.html':'Cardiopulmonary resuscitation (CPR)'
        })[file] || link;
        assert.equal((await page.locator('main h1').first().textContent()).trim(), name.trim(), file + " guide title");
      }
      if (!["medications.html", "circulation.html", "settings.html", "menu.html", "bleeding.html", "shock.html", "warming.html", "infusions.html", "drip.html", "chest.html", "breathing.html", "airway.html", "oxygen.html", "flight.html", "access.html", "ventilator.html", "accessibility.html"].includes(file)) continue;
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        file + ": page overflows at " + width);
      const summaries = page.locator("details.dd > summary");
      for (let i = 0; i < await summaries.count(); i++) {
        const summary = summaries.nth(i);
        await revealSection(summary);
        // Let the fragment scroll run before independently centering this disclosure.
        await page.evaluate(() => new Promise(r => requestAnimationFrame(r)));
        await summary.evaluate(el => {
          const stats = el.closest('.nerd-stats');
          if (stats) stats.open = true;
          el.parentElement.open = false;
          el.scrollIntoView({ block: "center", behavior: "instant" });
        });
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const before = await summary.boundingBox();
        const documentBefore = await summary.evaluate(el => el.getBoundingClientRect().top + scrollY);
        await summary.click();
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert(await summary.evaluate(el => el.parentElement.open), file + ": disclosure did not open");
        const after = await summary.boundingBox();
        const documentAfter = await summary.evaluate(el => el.getBoundingClientRect().top + scrollY);
        assert(Math.abs(documentAfter - documentBefore) < 1, file + ": opening moved summary in document");
        assert(Math.abs(after.y - before.y) < 1, file + ": opening moved summary in viewport");
        await summary.click();
        disclosures++;
      }
      if (await page.locator("#sbNow").isVisible()) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const button = page.locator("#sbNow");
        const before = await button.boundingBox();
        await button.click();
        assert(await page.locator("#sbList").isVisible(), "Section list did not open");
        const after = await button.boundingBox();
        assert(Math.abs(after.y - before.y) < 1 && Math.abs(after.height - before.height) < 1,
          "Section button moved when opened");
        await page.keyboard.press("Escape");
        assert(!(await page.locator("#sbList").isVisible()), "Section list did not close");
      }
    }
    await page.goto(pathToFileURL(resolve(root, "docs/medications.html")).href);
    assert.equal(await page.locator(".drug").count(), 32);
    const required = ["Route", "Dose", "Peak", "Plateau"];
    assert.equal(await page.locator('.med-timing:not([open])').count(),28);
    for (const card of await page.locator(".drug").all()) {
      for (const group of await card.locator('.med-indication').all()) {
        assert.deepEqual(await group.locator('.med-columns > span').allTextContents(),required);
        assert.equal(await group.locator('[role=table]').getAttribute('aria-labelledby'),
          await group.locator('.med-caption').getAttribute('id'));
      }
      const id = await card.getAttribute('id');
      const {interactions, push} = medicationData[id];
      // Read the full effect interval from each underlying B456 curve.
      // The same IM curve may apply to several device variants.
      const plateaus = await card.evaluate(el => {
        const curves=[...el.querySelectorAll('.med-curve')];
        const forRoute = row => {
          const route = row.querySelector('.med-route').textContent;
          const kind = /\bIM\b/.test(route) ? 'im' : 'iv';
          const curve = curves.length === 1 ? curves[0] : curves.find(c=>c.dataset.route === kind);
          const time = row.querySelector('.plateau-time').textContent;
          const seconds = [...time.matchAll(/(\d+)(min|s)/g)].reduce((sum,m)=>sum+Number(m[1])*(m[2]==='s'?1:60),0);
          return curve ? seconds === Number(curve.dataset.hold) : time === 'No plateau';
        };
        return [...el.querySelectorAll('.med-dose-row')].every(forRoute);
      });
      assert(plateaus, id + ': match the plateau to its route');
      const labels = ['Effect','Caution'];
      if (interactions || push) labels.push(push?.label || 'Interactions');
      assert.deepEqual(await card.locator('.med-label').allTextContents(),labels);
      if (interactions || push) {
        const notes = interactions || push.facts;
        const row = card.locator('.med-related .med-text');
        assert.equal(await row.count(),1);
        assert.equal(await row.locator('li').count(),notes.length > 1 ? notes.length : 0);
      }
      assert.equal(await card.locator('.game-action, .menu-close').count(),0);
      // Expand shared lists again so every indication is verified against the source.
      const actual = await card.locator('.med-indication').evaluateAll(groups => groups.flatMap(group => {
        const routes = [...group.querySelectorAll('.med-dose-row')].map(row => {
          const result = {
            route: row.querySelector('.med-route').textContent,
            dose: row.querySelector('.med-amount').textContent,
            peak: row.querySelector('.peak-time').textContent
          };
          const volume = row.querySelector('.med-volume');
          const guide = row.querySelector('.med-route a');
          if (volume) result.volume = volume.textContent;
          if (guide) result.guide = guide.hash.replace('#infusion-risk-', '');
          return result;
        });
        return [...group.querySelectorAll('.med-use')].map(use => ({use:use.textContent, routes}));
      }));
      assert.deepEqual(actual, medicationData[id].indications, id + ': preserve every route and amount');
    }
    assert.equal(await page.locator(".med-curve svg").count(), 38);
    for (const graph of await page.locator(".med-curve svg").all()) {
      const labels = await graph.locator("text").allTextContents();
      for (const label of ["0%", "50%", "100%"]) assert(labels.includes(label), "Missing graph axis mark");
    }
    if (width < 820) await page.locator("#mSearch").click();
    await page.locator("#q").fill("rocuronium sugammadex");
    assert(await page.locator('#qr a[href*="medications.html#d-rocuronium"]').count() > 0,
      "Medication interactions are missing from search");
    await page.keyboard.press("Escape");

    assert.equal(await page.locator(".med-card-grid").count(), 1);
    assert.equal(await page.locator(".drug .dn:visible").count(), 1);
    const medIndex = page.locator(".med-index");
    if (!await medIndex.isVisible()) await page.locator("#sbNow").click();
    const search = page.locator(".med-search input");
    await search.fill("Paracetamol");
    assert.equal(await medIndex.locator("a:visible").count(),1);
    await search.fill("adrenaline");
    assert.equal(await medIndex.locator("a:visible").count(),2);
    await search.fill("nonexistent");
    assert.equal(await medIndex.locator("a:visible").count(),0);
    await page.locator(".med-clear").click();
    assert.equal(await medIndex.locator('a:visible').count(),32);
    await search.fill("Cardiac");
    assert(await medIndex.locator('a[href="#d-adenosine"]').isVisible());
    await medIndex.locator('a[href="#d-adenosine"]').click();
    await page.locator("#d-adenosine .dn").waitFor({state:"visible"});
    assert.equal(await page.locator(".drug .dn:visible").count(),1);
    await page.goto(pathToFileURL(resolve(root, "docs/infusions.html")).href);
    assert.equal(await page.locator("tr[data-infusion]").count(), 32, "Incomplete medication infusion coverage");
    if (width < 820) await page.locator("#mSearch").click();
    for(const [term,target] of Object.entries({
      "field IV":"access.html#field-iv","tourniquet":"bleeding.html#hemorrhage-classes",
      "AAJT S":"bleeding.html#junctional-haemorrhage-amp-aajt-s",
      "HPMK I":"warming.html#hypothermia-amp-active-rewarming-hpmk",
      "LifeWarmer":"iv-sets.html#hang-bag","BVM":"breathing.html#positive-pressure-and-circulation",
      "ketamine":"medications.html#d-ketamine","paracetamol":"medications.html#d-paracetamol",
      "OTFC":"medications.html#d-fentanyl-lozenge","noradrenaline":"medications.html#d-norepinephrine"
    })){
      await page.locator("#q").fill(term);
      assert.equal(await page.locator("#qr a").first().getAttribute("href"),target,term);
    }
    await page.locator("#q").fill("propofol infusion");
    assert(await page.locator('#qr a[href="infusions.html#infusion-propofol"]').count()>0, "Infusion rows missing from search");
    await page.locator("#q").fill("magnesium push time");
    assert(await page.locator('#qr a[href="infusions.html#slow-push-magnesium"]').count()>0, "Individual push times missing from search");
    await page.locator("#q").fill("hardcore ventilation");
    const settingResult = page.locator('#qr a[href="settings.html#hardcore-ventilation"]');
    assert(await settingResult.count()>0, "Individual Hardcore settings missing from search");
    await settingResult.click();
    await waitForGuide(page, "settings.html#hardcore-ventilation");
    assert(await page.locator("#hardcore-ventilation").evaluate(el => el.open), "Search target setting did not expand");
    assert.equal(await page.locator("details[data-hardcore-setting]").count(), 21);
    await page.keyboard.press("Escape");
    await page.goto(pathToFileURL(resolve(root, "docs/accessibility.html")).href);
    assert.equal(await page.locator("h2").filter({hasText:/Screen brightness/i}).count(),0);
    await page.goto(pathToFileURL(resolve(root, "docs/ventilator.html")).href);
    assert.equal(await page.locator("#screen-brightness-amp-night-mode").count(),1);
    for (const injury of ['Pneumothorax','Hemothorax']) {
      const card = page.locator('.icard').filter({has:page.locator('.iname',{hasText:injury})}).first();
      assert.equal(await card.locator('.bdg.fixed').textContent(), 'Fixed shunt');
    }
    assert.match(await page.locator(".main").textContent(),/Air or blood trapped around a lung causes a fixed shunt that higher PEEP cannot clear/);
    await page.goto(pathToFileURL(resolve(root, "docs/oxygen.html")).href);
    const model = await page.evaluate(() => {
      const base={blood:6,saline:0,plasma:0,heartRate:75,saturation:97,peep:5,support:"none"};
      const shock={...base,blood:3.9,heartRate:130};
      return {baseline:ACMEWiki.calculateDO2(base),shock:ACMEWiki.calculateDO2(shock),
        saline:ACMEWiki.calculateDO2({...shock,saline:1}),blood:ACMEWiki.calculateDO2({...shock,blood:4.9}),
        ppv:ACMEWiki.calculateDO2({...shock,support:"vent"}),highPeep:ACMEWiki.calculateDO2({...shock,support:"vent",peep:15}),
        bvm:ACMEWiki.calculateDO2({...shock,support:"bvm",peep:15}),
        invalid:ACMEWiki.calculateDO2({...shock,blood:-1})};
    });
    assert(Math.abs(model.baseline.do2-1)<1e-9);
    assert(Math.abs(model.shock.do2-.6491900300)<1e-8);
    assert(Math.abs(model.saline.do2-.7444760403)<1e-8);
    assert(Math.abs(model.blood.do2-.9353673327)<1e-8);
    assert(Math.abs(model.ppv.do2-.5745465896)<1e-8);
    assert(Math.abs(model.highPeep.do2-.5372248694)<1e-8);
    assert.equal(model.bvm.do2,model.ppv.do2);
    assert.equal(model.invalid,null);
    const input=page.locator('[data-do2-calculator] input[name="blood"]');
    await revealSection(input);
    await input.fill("");
    assert(await page.locator('[data-do2-result="error"]').isVisible());
    assert.equal(await page.locator('[data-do2-result="delivery"]').textContent(),"Unavailable");
    await input.fill("3.9");
    assert(!(await page.locator('[data-do2-result="error"]').isVisible()));
    assert.equal(await page.locator('[data-do2-result="delivery"]').textContent(),"64.9%");
    let chartCount=0;
    for(const file of ["shock.html","oxygen.html","flight.html"]){
      await page.goto(pathToFileURL(resolve(root,"docs",file)).href);
      const charts=page.locator(".physiology-chart svg");chartCount+=await charts.count();
      for(const chart of await charts.all()){
        assert(await chart.locator(":scope > title").textContent());
        assert(await chart.locator(":scope > desc").textContent());
      }
    }
    assert.equal(chartCount,5,"Physiology graph count");

    // Curve readouts must track the plot and retain exact keyboard-entered time.
    await page.goto(pathToFileURL(resolve(root,"docs/medications.html")).href);
    assert.equal(await page.locator(".chart-inspector").count(),38);
    await selectMedication(page,"d-adenosine");
    const graph=page.locator("#d-adenosine .med-curve").first();
    await graph.evaluate(el=>el.closest("details").open=true);
    const time=graph.locator('input[type="number"]');
    await time.fill("0.5");
    assert((await graph.locator(".chart-readout").textContent()).includes("0.5s"));
    assert((await graph.locator(".chart-readout").textContent()).includes("6mg"));
    const half=await graph.locator(".chart-cursor circle").first().evaluate(el=>({x:+el.getAttribute("cx"),y:+el.getAttribute("cy")}));
    assert(Math.abs(half.x-(68+622*.5/15))<1e-7);
    assert(Math.abs(half.y-(184-144*.5))<1e-7);
    await time.fill("4");
    assert((await graph.locator(".chart-readout").textContent()).includes("Relative game effect: 50%"));
    await time.press("End");
    assert((await graph.locator(".chart-readout").textContent()).includes("Relative game effect: 0%"));
    await time.fill("");
    assert((await graph.locator(".chart-readout").textContent()).includes("Enter a value"));
    const svg=graph.locator("svg");
    await svg.scrollIntoViewIfNeeded();
    // Scroll containers and SVG viewBox scaling must not change pointer coordinates.
    await svg.evaluate(el=>{const p=el.createSVGPoint();p.x=379;p.y=110;const screen=p.matrixTransform(el.getScreenCTM());el.dispatchEvent(new PointerEvent("pointermove",{clientX:screen.x,clientY:screen.y,bubbles:true}));});
    assert(Math.abs(Number(await time.inputValue())-7.5)<.001);
    assert(await graph.locator(".chart-cursor").isVisible());
    await svg.dispatchEvent("pointerleave");
    assert(!(await graph.locator(".chart-cursor").isVisible()));
    await svg.evaluate(el=>{const p=el.createSVGPoint();p.x=223.5;p.y=100;const screen=p.matrixTransform(el.getScreenCTM());el.dispatchEvent(new PointerEvent("pointerdown",{pointerType:"touch",clientX:screen.x,clientY:screen.y,bubbles:true}));});
    assert(Math.abs(Number(await time.inputValue())-3.75)<.001);
    await selectMedication(page,"d-atropine");
    const groups=page.locator("#d-atropine .med-indication");
    assert.deepEqual(await groups.locator(".med-use").allTextContents(),["Low heart rate (HR)","Sarin exposure"]);
    assert.equal(await groups.count(),1, "Identical doses share a single route list");
    for(const group of await groups.all()){
      assert.deepEqual(await group.locator(".med-route").allTextContents(),["IV / IO","IM"]);
      assert.deepEqual(await group.locator(".med-amount").allTextContents(),["1mg","2mg"]);
      assert.deepEqual(await group.locator(".med-volume").allTextContents(),["1mL","2mL"]);
      assert.deepEqual(await group.locator(".peak-time").allTextContents(),["5s","30s"]);
    }
    assert.equal(await page.locator(".drug .dn:visible").count(),1);
    await page.goto(pathToFileURL(resolve(root,"docs/shock.html")).href);
    const definition=page.locator('.gl[data-t="afterload"]').first();
    assert(await definition.count()>0,"Afterload is missing its definition");
    await revealSection(definition);
    await definition.focus();await definition.press("Enter");
    assert(await page.locator("#glpop").isVisible());
    assert((await page.locator(".glpop-d").textContent()).includes("pressure and resistance"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    assert(!(await page.locator("#glpop").isVisible()));
    assert.equal(await page.locator('.nav a[href="ventilator.html"]').textContent(),"Ventway Sparrow");
    assert.equal(await page.locator(".nerd-stats .physiology-chart .chart-readout").count(),2);
    assert.equal(await page.locator('.nerd-stats .physiology-chart input[type="range"]').count(),2);
    assert.equal(await page.locator("a .gl,button .gl,summary .gl,svg .gl").count(),0,"Glossary links nested in controls");
    await page.goto(pathToFileURL(resolve(root,"docs/bleeding.html")).href);
    const placement = page.locator("table.t").filter({hasText: "Apply AAJT-S (Zone 3 REBOA)"});
    assert.equal(await placement.count(),1,"AAJT-S site controls must be present");
    await revealSection(placement);
    assert(await placement.locator("td,th").evaluateAll(cells=>cells.every(el=>el.scrollWidth<=el.clientWidth+1)), "Tourniquet and coverage labels must fit");
    await page.goto(pathToFileURL(resolve(root,"docs/warming.html")).href);
    assert.match(await page.locator(".sec:has(#hypothermia-amp-active-rewarming-hpmk) [data-gear~=ACME_HPMK]").textContent(), /\bHPMK-I\b/);
    assert.equal(await page.locator('section.sec:has(#hypothermia-amp-active-rewarming-hpmk) .game-action').filter({hasText:/^Prep HPMK$/}).count(),1,"Preserve the B456 action label");
    await page.goto(pathToFileURL(resolve(root,"docs/infusions.html")).href);
    const concentrations=await page.locator("[data-concentration-mg]").evaluateAll(cells=>cells.map(el=>({actual:+el.dataset.concentrationMg,text:el.textContent,title:el.title})));
    assert.equal(concentrations.length,14);
    for(const c of concentrations){const unit=c.text.includes("mcg")?1000:1;const shown=Number(c.text.match(/[\d.]+/)[0]);assert(Math.abs(shown-c.actual*unit)<=.005001);assert(c.title.includes("Unrounded"));}
    await page.goto(pathToFileURL(resolve(root,"docs/circulation.html")).href);
    for(const label of await page.locator(".rhythm-strip-label").allTextContents())assert(label.startsWith("Pulse: "));

    assert.deepEqual(errors, [], "Browser script errors");
    await page.close();
  }
  console.log("Checked " + files.length + " pages at desktop/mobile widths; " + disclosures +
    " disclosure openings; medication fields, graphs, section menus and interaction search passed.");
} finally {
  await browser.close();
}
