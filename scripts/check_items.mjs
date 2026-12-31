import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const root = resolve(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(resolve(root, 'src/items.json'), 'utf8'));
const alphabetic = new Intl.Collator('en', {numeric:true, sensitivity:'base'}).compare;
const categories = Object.keys(catalog).sort(alphabetic);
const ordered = categories.map(name => [name,catalog[name].map(item => item.title).sort(alphabetic)]);
const entries = Object.values(catalog).flat();
const variants = entries.flatMap(item => item.variants);
const keys = new Set(variants.map(v => v.key));
const pictures = [...new Set(variants.map(v => v.image))];
const padContents = entries.filter(item => item.variants.some(v => v.where.includes('Medical Chest 05 (PAD)')));
assert.equal(padContents.length,12);
assert(entries.length >= 120);
assert.equal(keys.size, variants.length, 'Duplicate inventory class');
for (const item of entries) {
  assert(item.title.trim() && item.use.trim() && item.variants.length);
  for (const v of item.variants) {
    assert(v.key && v.name.trim() && v.image && v.where.length && v.where.every(s => s.trim()), item.title);
  }
}

// Chest stock includes ACE dressings that are outside the ACM:E catalog.
for (const key of ['ACE_fieldDressing','ACE_packingBandage','ACE_elasticBandage','ACE_quikclot']) {
  assert(!keys.has(key), 'Exclude ACE dressing ' + key);
}
// B456 classes visible in the Arsenal or present in the full medical chest.
// Additional prepared items, equipment and mission supplies are welcome.
const required = new Set(['FirstAidKit', 'Medikit']);
function requireClasses(prefix, names) {
  for (const name of names.trim().split(/\s+/)) required.add(prefix + name);
}
requireClasses('ACE_', [
  'bodyBag bodyBag_blue bodyBag_white epinephrine morphine',
  'personalAidKit plasmaIV plasmaIV_250 plasmaIV_500 salineIV',
  'salineIV_250 salineIV_500 surgicalKit suture tourniquet'
].join(' '));
requireClasses('ACME_', [
  'AAJT_S ACCUVAC AED AlcoholPrepPad AmmoniaInhalant Autoinjector_ATNA Autoinjector_Midazolam',
  'BloodCooler_CSWB1U BloodCooler_CSWB2U BloodCooler_CSWB4U BloodWarmer BurnCream ChestSeal',
  'ChestTubeKit CombatGauze CricKit DragStraps EMMA ETTube ElasticWrap EmergencyTraumaDressing',
  'EsmololBag ExamGloves_Black_0 ExamGloves_Blue_0 ExamGloves_Grey_0 ExamGloves_Khaki_0',
  'ExamGloves_Purple_0 EyeCover Eyewasher FieldBloodTransfusionKit_250 FieldBloodTransfusionKit_500',
  'GasMaskFilter Grenade_CS Grenade_Shell_CS HPMK HTSBag HTSBullet IGel IO_EZ IO_FAST IVExtension IVLine',
  'IVStartKit_14g IVStartKit_16g IVStartKit_18g IVStartKit_20g IV_14g IV_16g IV_18g IV_20g',
  'Inhaler_Penthrox Laryngoscope Lozenge_Fentanyl MagnesiumBag MannitolBag MannitolVial',
  'Mortar_Shell_8Rnd_CS Mortar_Shell_8Rnd_Chlorine Mortar_Shell_8Rnd_Lewisite Mortar_Shell_8Rnd_Sarin',
  'Moxifloxacin NARBOA NARSPEAR NCDKit NPA NRBMask OPA OxygenTank_255 OxygenTank_425 Paracetamol',
  'PlasmaLyteBag PlasmaLyteBag_100 PlasmaLyteBag_250 PlasmaLyteBag_500 PocketBVM PocketBVM_Stored',
  'PressureBandage PressureCuff PressureInfuser PulseOximeter SAMSplint SKEDCarryBag SKED_Item',
  'SalineBag_100 SalineBag_50 SalineFlush_10 SalineLock SilverNylonDressing SpoiledBlood',
  'SpoiledBlood_1000 SpoiledBlood_250 SpoiledBlood_500 Spray_Esketamine Spray_Naloxone Stethoscope',
  'SuctionBag Syringe_1 Syringe_10 Syringe_3 Syringe_5 TalonCarryBag Tegaderm TempusLS_Item',
  'TempusPro_Item TestZone_Talon Thermometer ThoracostomyKit VentBattery Ventilator XStat YTubing'
].join(' '));
requireClasses('ACME_Vial_', [
  'Adenosine Amiodarone Atropine CalciumChloride CalciumGluconate Ceftriaxone Epinephrine',
  'EpinephrineCardiac Ertapenem Esmolol Fentanyl Hyaluronidase Ketamine Lidocaine Midazolam',
  'Morphine Norepinephrine Ondansetron Phentolamine Propofol Rocuronium Sugammadex TXA'
].join(' '));
for (const type of ['A', 'AN', 'AB', 'ABN', 'B', 'BN', 'O', 'ON']) {
  requireClasses('ACME_BloodBag_' + type + '_', '250 500 1000');
}
assert.equal(required.size, 175);
assert.deepEqual([...required].filter(k => !keys.has(k)), [], 'Missing public or stocked items');

async function checkFans(page, initial = false) {
  const rows = await page.locator('details.item-group:visible').evaluateAll(async (groups,initial) => {
    const selector = 'summary.item-section-head .item-fan[aria-hidden="true"] img';
    if (initial) await Promise.all(groups.flatMap(g => [...g.querySelectorAll(selector)].map(img => {
      img.loading = 'eager';
      return img.decode();
    })));
    return groups.map(g => {
      const fan = [...g.querySelectorAll(selector)];
      const count = g.querySelector('.item-group-count');
      return {
        name:g.dataset.group, left:g.querySelector('.item-section-head h2').offsetLeft,
        images:fan.map(img => img.getAttribute('src')),
        countLines:Math.round(count.offsetHeight/parseFloat(getComputedStyle(count).lineHeight)),
        shown:fan.every(img => img.offsetWidth && img.offsetHeight),
        matches:[...g.querySelectorAll('.item-slot:not([hidden]) .item-card img')].map(img => img.getAttribute('src'))
      };
    });
  },initial);
  if (initial) assert.equal(rows.length,16);
  assert(rows.every(row => Math.abs(row.left-rows[0].left) <= 1),'Align all category titles');
  for (const {name,images,shown,matches,countLines} of rows) {
    assert.equal(countLines,1,name+' count should fit on one line');
    const available = new Set(matches);
    assert.equal(images.length,Math.min(4,available.size),name);
    assert.equal(new Set(images).size,images.length,'Duplicate category image in '+name);
    assert(images.every(src => src && available.has(src)),name+' must show only matching items');
    assert(shown && images.length>0,name);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'Category overflow');
}

// Click where the pictures are, including when they pass pointer events through to the summary.
async function openFromFan(group) {
  const fan = group.locator('summary.item-section-head .item-fan');
  await fan.evaluate(el => el.scrollIntoView({block:'center'}));
  const box = await fan.boundingBox();
  await group.page().mouse.click(box.x+box.width/2,box.y+box.height/2);
  assert(await group.evaluate(el => el.open),'The pictures activate the native disclosure');
}

const url = process.argv[2] || pathToFileURL(resolve(root, 'docs/items.html')).href;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport:{width,height:860},hasTouch:width<600,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const fits = async () => assert(await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow at ' + width);
    await page.goto(url);
    assert.equal(await page.locator('.shortcuts a[href="glossary.html"] + a[href="items.html"]').count(), 1);
    const clotting = page.locator('.nav-topic:has(a[href="bleeding.html"]) a[href="clotting.html"]');
    assert.equal(await clotting.count(), 1);
    const cards = page.locator('summary.item-card:visible');
    const search = page.locator('#item-search');
    const reset = page.locator('#item-reset');
    const groups = page.locator('details.item-group.wiki-disclosure[data-group]:visible');
    const heads = groups.locator('summary.item-section-head');
    const expanded = () => groups.evaluateAll(list => list.filter(g => g.open).map(g => g.dataset.group));
    const checkOrder = async () => {
      assert.deepEqual(await groups.evaluateAll(list => list.map(group => [
        group.querySelector('.item-section-head h2').textContent,
        [...group.querySelectorAll('.item-card strong')].map(el => el.textContent)
      ])),ordered,'Alphabetize category headings and their items with numeric sizes in order');
      assert.deepEqual(await page.locator('#item-group option:not([value=""])').allTextContents(),categories);
      for (const side of ['#item-choice','#item-other-choice']) {
        assert.deepEqual(await page.locator(side + ' optgroup').evaluateAll(list => list.map(group => [
          group.label,[...group.querySelectorAll('option')].map(option => option.text)
        ])),ordered,side + ' comparison options must follow the catalog order');
      }
    };
    const checkMatches = async () => {
      await checkFans(page);
      const rows = await groups.evaluateAll(list => list.map(g => ({
        name:g.dataset.group, open:g.open,
        count:Number(g.querySelector('.item-group-count').textContent),
        items:[...g.querySelectorAll('.item-slot:not([hidden]) .item-card strong')].map(s => s.textContent)
      })));
      assert(rows.length);
      for (const {name,open,count,items} of rows) {
        assert(open && count > 0 && count === items.length, 'Expand only matching categories and count their matches');
        assert(items.every(title => catalog[name].some(item => item.title === title)), name);
      }
      assert(await groups.evaluateAll(list => list.every(group => {
        const visible = [...group.querySelectorAll('.item-slot:not([hidden])')];
        return visible.every((slot, i) => {
          const rail = getComputedStyle(slot, '::after');
          const branch = getComputedStyle(slot.querySelector('.item-card'), '::after');
          return branch.borderBottomWidth === '1px' && (rail.content !== 'none') === (i < visible.length - 1);
        });
      })), 'Each filtered category must end at the last visible item');
      const total = rows.reduce((sum,group) => sum + group.count,0);
      assert.equal(await cards.count(),total);
      assert.equal(parseInt(await page.locator('#item-count').textContent(),10),total);
    };
    await search.waitFor();
    await checkFans(page,true);
    assert.equal(await heads.count(),Object.keys(catalog).length);
    assert.deepEqual(await expanded(),[]);
    assert.equal(await cards.count(),0);
    assert.equal(await groups.locator('summary.item-card').count(),entries.length);
    assert.equal(await groups.locator('summary.item-card img').count(),entries.length);
    await checkOrder();
    assert.deepEqual((await heads.locator('.item-group-count').allTextContents()).map(Number),
      categories.map(name => catalog[name].length));
    await fits();
    if (width === 1440) {
      // Small batches keep memory bounded even with full screen equipment photos.
      await page.evaluate(async files => {
        for (let i = 0; i < files.length; i += 6) {
          await Promise.all(files.slice(i, i + 6).map(async src => {
            const img = new Image();
            img.src = src;
            try { await img.decode(); } catch { throw new Error('Unreadable item picture ' + src); }
          }));
        }
      }, pictures);
    }
    const filter = async (id, label) => {
      await page.locator(id).selectOption({label});
      const count = await cards.count();
      assert(count > 0 && count < entries.length, label);
      await checkMatches();
      if (id === '#item-group') assert.deepEqual(await expanded(),[label]);
      await fits();
      await reset.click();
      assert.deepEqual(await expanded(),[]);
      assert.equal(await cards.count(),0);
    };
    await filter('#item-group', 'Blood & storage');
    await filter('#item-source', '05 (PAD)');
    await openFromFan(groups.first());
    await heads.first().press('Enter');
    assert.deepEqual(await expanded(),[]);
    assert(await page.locator('#item-source optgroup').count() >= 5);
    const bleedingHead = page.locator('.item-group[data-group="Bleeding & dressings"] > summary');
    const airwayHead = page.locator('.item-group[data-group="Airway"] > summary');
    const marker = () => bleedingHead.evaluate(s => {
      const before = getComputedStyle(s,'::before');
      return {
        angle:before.transform, shape:before.clipPath,
        leading:parseFloat(before.width) > 0 &&
          s.querySelector('h2').getBoundingClientRect().left >= s.getBoundingClientRect().left + parseFloat(before.width)
      };
    });
    const closedMarker = await marker();
    assert.match(closedMarker.shape,/^polygon/);
    assert(closedMarker.leading,'Put the category arrow before the title');
    await bleedingHead.press('Enter');
    assert.notEqual((await marker()).angle,closedMarker.angle);
    await airwayHead.press('Space');
    const manual = ['Airway','Bleeding & dressings'];
    assert.deepEqual(await expanded(),manual);
    await page.reload();
    await search.waitFor();
    assert.deepEqual(await expanded(),manual);
    await search.fill('IV');
    await checkMatches();
    assert((await groups.count()) > 1);
    await search.fill('');
    assert.deepEqual(await expanded(),manual,'Clearing search restores the categories the reader opened');
    await checkOrder();
    for (const [term,title] of [
      ['TXA','TXA Vial'],['TQ','Tourniquet (CAT)'],['CAT','Tourniquet (CAT)'],
      ['blood bag','Stored Whole Blood'],['nasal airway','NPA'],['IV','IV Start Kit'],
      ['Narcan','Naloxone Nasal Spray'],['O negative 500 mL','Stored Whole Blood']
    ]) {
      await search.fill(term);
      await checkMatches();
      assert.equal(await cards.first().locator('strong').innerText(),title,term);
      if (term === 'CAT') assert.equal(await cards.count(),1);
    }
    await reset.click();
    await checkOrder();
    const guideLinks = page.locator('.item-slot a.item-guide');
    assert(await guideLinks.evaluateAll(links => links.every(a => a.hash && a.innerText !== 'Open guide')));
    assert.equal(await page.locator('#item-pocket-bvm a.item-guide').getAttribute('href'),'breathing.html#bvm-controls');
    for (const term of ['14G', 'XStat']) {
      await search.fill(term);
      assert((await cards.count()) < entries.length);
      assert(await cards.filter({hasText:term}).count(), term);
    }
    await search.fill('no_such_inventory_item_530');
    assert.equal(await cards.count(), 0);
    assert.equal(await groups.count(),0);
    assert(await page.locator('#item-empty').isVisible());
    await reset.click();
    assert.deepEqual(await expanded(),manual);
    assert.equal(await cards.count(),manual.reduce((count,name) => count + catalog[name].length,0));
    const dialog = page.locator('dialog#item-detail');
    const opened = page.locator('.item-disclosure[open]');
    const cat = page.locator('#item-cat-tourniquet');
    const bandage = page.locator('#item-pressure-bandage');
    const triangle = () => cat.locator('summary').evaluate(s => getComputedStyle(s,'::before').transform);
    const closedAngle = await triangle();
    await cat.locator('summary').press('Enter');
    await cat.locator('.item-inline').waitFor();
    assert.notEqual(await triangle(),closedAngle);
    assert(await dialog.isHidden());
    await bandage.locator('summary').press('Space');
    assert.equal(await opened.count(),2);
    await cat.locator('summary').click();
    assert.equal(await opened.count(),1);
    await bandage.locator('.item-inline-close').click();
    assert.equal(await opened.count(),0);
    await search.fill('Stored Whole Blood');
    const blood = page.locator('#item-stored-whole-blood');
    await blood.locator('summary').click();
    await blood.locator('.item-inline').waitFor();
    assert(await dialog.isHidden());
    const picker = blood.locator('select.item-variant');
    const names = await picker.locator('option').allTextContents();
    assert.equal(names.length,24);
    assert(names.some(n => /O-\s*\(500\s*ml\)/i.test(n)));
    const index = await picker.evaluate(el => (el.selectedIndex + 1) % el.length);
    await picker.selectOption({index});
    assert.equal(await picker.evaluate(el => el.selectedIndex),index);
    const savedVariant = await picker.inputValue();
    await blood.locator('.item-guide').scrollIntoViewIfNeeded();
    const start = await page.evaluate(() => scrollY);
    await blood.locator('.item-guide').click();
    await waitForGuide(page, 'blood.html#choose-blood');
    await page.goBack();
    await blood.locator('.item-inline').waitFor();
    assert.equal(await search.inputValue(),'Stored Whole Blood');
    await checkMatches();
    assert.equal(await picker.inputValue(),savedVariant);
    assert(Math.abs(await page.evaluate(() => scrollY) - start) < 3);
    await blood.locator('.item-inline-compare').click();
    await dialog.waitFor();
    assert.equal(await page.locator('#item-variant').inputValue(),savedVariant);
    await page.locator('#item-other-choice').selectOption('item-stored-whole-blood');
    const second = page.locator('#item-other-variant');
    await second.selectOption('ACME_BloodBag_O_1000');
    await page.reload();
    await dialog.waitFor();
    assert.equal(await page.locator('#item-variant').inputValue(),savedVariant);
    assert.equal(await second.inputValue(),'ACME_BloodBag_O_1000');
    assert.equal(await second.evaluate(e => e.selectedOptions[0].label),'O+ · 1000 mL');
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await fits();
    await page.locator('#item-mode').click();
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(() => !location.hash.includes('+item-'));
    assert(await blood.locator('.item-inline').isVisible());
    assert.equal(await picker.inputValue(),savedVariant);
    await blood.locator('summary').press('Escape');
    assert.equal(await opened.count(),0);
    await reset.click();
    await page.goto(new URL('#item-pressure-bandage+item-emergency-trauma-dressing',url).href);
    await dialog.waitFor();
    assert.equal(await page.locator('#item-title').textContent(),'Pressure Bandage');
    assert.equal(await page.locator('#item-other-title').textContent(),'Emergency Trauma Dressing (ETD)');
    const firstCol = await page.locator('#item-purpose').boundingBox();
    const secondCol = await page.locator('#item-other-purpose').boundingBox();
    assert(firstCol.width > 100 && firstCol.x + firstCol.width < secondCol.x);
    assert(Math.abs(firstCol.y - secondCol.y) < 2, 'Compare the same field side by side');
    await page.locator('#item-mode').click();
    await bandage.locator('.item-alternate a').click();
    await dialog.waitFor();
    assert(await page.locator('#item-other-panel').isVisible());
    await page.locator('#item-places button').filter({hasText:'05 (PAD)'}).click();
    assert.equal(await cards.count(),padContents.length);
    await page.goBack();
    await dialog.waitFor();
    assert.equal(await page.locator('#item-title').textContent(),'Pressure Bandage');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    const firstBloodItem = page.locator('.item-group[data-group="Blood & storage"] .item-slot').first();
    const firstId = await firstBloodItem.getAttribute('id');
    await page.goto(new URL('#' + firstId,url).href);
    await firstBloodItem.locator('.item-inline').waitFor();
    await page.waitForFunction(id => document.getElementById(id)
      .closest('.item-group').getBoundingClientRect().top >= document.querySelector('.item-tools').getBoundingClientRect().bottom,firstId);
    await page.goto(new URL('#item-medical-chest-05-pad', url).href);
    const chest = page.locator('#item-medical-chest-05-pad .item-card');
    await page.waitForFunction(() => document.querySelector('#item-medical-chest-05-pad').getBoundingClientRect().top >=
      document.querySelector('.item-tools').getBoundingClientRect().bottom);
    assert(await chest.evaluate(s => s.parentElement.open && s.closest('.item-group').open));
    const chestY = await page.evaluate(() => scrollY);
    const contents = page.locator('#item-medical-chest-05-pad .item-stock');
    await contents.click();
    assert.equal(await page.locator('#item-source').inputValue(), 'Medical Chest 05 (PAD)');
    assert.equal(await cards.count(),padContents.length);
    assert(await page.evaluate(() => scrollY < 300),'Chest contents must start at the first item');
    await page.goBack();
    await contents.waitFor();
    assert(Math.abs(await page.evaluate(() => scrollY) - chestY) < 3,'Return to the expanded chest');
    await contents.click();
    // A global search can point outside the visible stock while staying on this page.
    if (width < 820) await page.locator('#mSearch').click();
    await page.locator('#q').fill('where do I find XStat');
    const result = page.locator('#qr a').first();
    assert.equal(await result.getAttribute('href'), 'items.html#item-xstat-30');
    await result.click();
    await waitForGuide(page, 'items.html#item-xstat-30');
    assert.equal(await page.locator('#veil.on').count(), 0);
    const xstat = page.locator('#item-xstat-30');
    await xstat.locator('.item-inline').waitFor();
    assert(await xstat.evaluate(row => row.closest('.item-group').open));
    assert.match(await xstat.locator('.item-places').innerText(), /ACE Arsenal/);
    await xstat.locator('summary').press('Escape');
    await page.goto(new URL(await clotting.getAttribute('href'), url).href);
    const main = page.locator('main.page-clotting');
    await main.locator('#read-the-wound-list').waitFor();
    assert.deepEqual(await main.locator('h2[id]').evaluateAll(list => list.map(h => h.id)),
      ['read-the-wound-list','how-clots-form','secure-a-clot','clot-strength','clotting-settings']);
    assert.equal(await main.locator('#how-clots-form').evaluate(h =>
      h.closest('.sec').querySelector('a[href="bleeding.html#direct-pressure-over-a-fracture"]') !== null), true);
    assert.equal(await main.locator('#clot-strength').count(), 1);
    const screenshots = main.locator('figure.game-shot img');
    assert(await screenshots.count() >= 4);
    await screenshots.evaluateAll(images => Promise.all(images.map(img => { img.loading = 'eager'; return img.decode(); })));
    await fits();
    assert.deepEqual(errors, []);
    await page.close();
  }
  const motion = await browser.newPage({viewport:{width:390,height:800},hasTouch:true});
  for (const preference of ['no-preference','reduce']) {
    await motion.emulateMedia({reducedMotion:preference});
    await motion.goto(url);
    const samples = await motion.locator('#item-results').evaluate(list => {
      const group = list.querySelector('.item-group:has(.item-slot + .item-slot)');
      const rows = group.querySelectorAll('.item-card');
      const active = node => node.getAnimations({subtree:true}).filter(a => a.id === 'item-reveal');
      const delays = node => active(node).map(a => a.effect.getTiming().delay);
      group.querySelector('summary').click();
      const first = delays(rows[0]), second = delays(rows[1]);
      rows[0].click();
      const facts = delays(group.querySelector('.item-inline'));
      const search = document.getElementById('item-search');
      search.value = 'blood';
      search.dispatchEvent(new Event('input',{bubbles:true}));
      return {first,second,facts,filtered:active(list).length};
    });
    assert.equal(samples.filtered,0,'Filtering cancels pending row motion');
    if (preference === 'reduce') {
      assert.deepEqual(samples,{first:[],second:[],facts:[],filtered:0});
    } else {
      assert(samples.first[0]>0 && samples.second[0]>samples.first[0],'Rows follow the heading in order');
      assert(new Set(samples.facts).size>1,'The item preview and facts arrive in sequence');
    }
  }
  await motion.close();
  const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:700}});
  await plain.goto(url);
  await checkFans(plain,true);
  assert(await plain.locator('.item-tools').isHidden());
  const blood = plain.locator('#item-stored-whole-blood');
  assert(await blood.locator('summary').isHidden());
  const bloodGroup = plain.locator('.item-group:has(#item-stored-whole-blood)');
  await openFromFan(bloodGroup);
  // The last row is laid out before the native opening animation reveals it.
  await bloodGroup.evaluate(group => Promise.all(group.getAnimations({subtree:true}).map(a => a.finished)));
  await blood.locator('summary').click();
  await blood.locator('.item-use').waitFor();
  assert.equal(await blood.locator('.item-fallback img').count(),23);
  assert(await blood.locator('.item-guide').isVisible());
  await plain.emulateMedia({media:'print'});
  assert.equal(await plain.locator('.item-use:visible').count(),entries.length);
  await plain.close();
} finally {
  await browser.close();
}
console.log('Checked', Object.keys(catalog).length, 'categories,', entries.length, 'items,', keys.size, 'variants,', pictures.length, 'pictures and the clotting guide.');
