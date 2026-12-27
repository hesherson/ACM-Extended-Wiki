import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(resolve(root, 'src/items.json'), 'utf8'));
const entries = Object.values(catalog).flat();
const variants = entries.flatMap(item => item.variants);
const keys = new Set(variants.map(v => v.key));
const pictures = [...new Set(variants.map(v => v.image))];
assert(entries.length >= 120);
assert.equal(keys.size, variants.length, 'Duplicate inventory class');
for (const item of entries) {
  assert(item.title.trim() && item.use.trim() && item.variants.length);
  for (const v of item.variants) {
    assert(v.key && v.name.trim() && v.image && v.where.length && v.where.every(s => s.trim()), item.title);
  }
}

// B455 classes visible in the Arsenal or present in the full medical chest.
// Additional prepared items, equipment and mission supplies are welcome.
const required = new Set(['FirstAidKit', 'Medikit']);
function requireClasses(prefix, names) {
  for (const name of names.trim().split(/\s+/)) required.add(prefix + name);
}
requireClasses('ACE_', [
  'bodyBag bodyBag_blue bodyBag_white elasticBandage epinephrine fieldDressing morphine',
  'packingBandage personalAidKit plasmaIV plasmaIV_250 plasmaIV_500 quikclot salineIV',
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
assert.equal(required.size, 179);
assert.deepEqual([...required].filter(k => !keys.has(k)), [], 'Missing public or stocked items');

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
    const clotting = page.locator('.nav-topic a[href="bleeding.html"] + a[href="clotting.html"]');
    assert.equal(await clotting.count(), 1);
    const cards = page.locator('summary.item-card:visible');
    const search = page.locator('#item-search');
    const reset = page.locator('#item-reset');
    await search.waitFor();
    assert.equal(await cards.count(), entries.length);
    assert.equal(await cards.locator('img').count(), entries.length);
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
      await fits();
      await reset.click();
      assert.equal(await cards.count(), entries.length);
    };
    await filter('#item-group', 'Blood & storage');
    await filter('#item-source', '05 (PAD)');
    assert(await page.locator('#item-source optgroup').count() >= 5);
    for (const [term,title] of [
      ['TXA','TXA Vial'],['TQ','CAT Tourniquet'],['CAT','CAT Tourniquet'],
      ['blood bag','Stored Whole Blood'],['nasal airway','NPA'],['IV','IV Start Kit'],
      ['Narcan','Naloxone Nasal Spray'],['O negative 500 mL','Stored Whole Blood']
    ]) {
      await search.fill(term);
      assert.equal(await cards.first().locator('strong').innerText(),title,term);
      if (term === 'CAT') assert.equal(await cards.count(),1);
    }
    await reset.click();
    const guideLinks = page.locator('.item-slot a.item-guide');
    assert(await guideLinks.evaluateAll(links => links.every(a => a.hash && a.innerText !== 'Open guide')));
    assert.equal(await page.locator('#item-pocket-bvm a.item-guide').getAttribute('href'),'airway.html#bvm-controls');
    for (const term of ['14G', 'XStat']) {
      await search.fill(term);
      assert((await cards.count()) < entries.length);
      assert(await cards.filter({hasText:term}).count(), term);
    }
    await search.fill('no_such_inventory_item_530');
    assert.equal(await cards.count(), 0);
    await reset.click();
    assert.equal(await cards.count(), entries.length);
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
    await page.waitForURL('**/iv-sets.html#choose-blood');
    await page.goBack();
    await blood.locator('.item-inline').waitFor();
    assert.equal(await search.inputValue(),'Stored Whole Blood');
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
    assert.equal(await page.locator('#item-other-title').textContent(),'Emergency Trauma Dressing');
    const firstCol = await page.locator('#item-purpose').boundingBox();
    const secondCol = await page.locator('#item-other-purpose').boundingBox();
    assert(firstCol.width > 100 && firstCol.x + firstCol.width < secondCol.x);
    assert(Math.abs(firstCol.y - secondCol.y) < 2, 'Compare the same field side by side');
    await page.locator('#item-mode').click();
    await bandage.locator('.item-alternate a').click();
    await dialog.waitFor();
    assert(await page.locator('#item-other-panel').isVisible());
    await page.locator('#item-places button').filter({hasText:'05 (PAD)'}).click();
    assert.equal(await cards.count(),16);
    await page.goBack();
    await dialog.waitFor();
    assert.equal(await page.locator('#item-title').textContent(),'Pressure Bandage');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.goto(new URL('#item-medical-chest-05-pad', url).href);
    const chest = page.locator('#item-medical-chest-05-pad .item-card');
    await page.waitForFunction(() => document.querySelector('#item-medical-chest-05-pad').getBoundingClientRect().top >=
      document.querySelector('.item-tools').getBoundingClientRect().bottom);
    assert(await chest.evaluate(s => s.parentElement.open));
    const chestY = await page.evaluate(() => scrollY);
    const contents = page.locator('#item-medical-chest-05-pad .item-stock');
    await contents.click();
    assert.equal(await page.locator('#item-source').inputValue(), 'Medical Chest 05 (PAD)');
    assert.equal(await cards.count(), 16);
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
    await page.waitForURL('**/items.html#item-xstat-30');
    assert.equal(await page.locator('#veil.on').count(), 0);
    const xstat = page.locator('#item-xstat-30');
    await xstat.locator('.item-inline').waitFor();
    assert.match(await xstat.locator('.item-places').innerText(), /ACE Arsenal/);
    await xstat.locator('summary').press('Escape');
    await page.goto(new URL(await clotting.getAttribute('href'), url).href);
    const main = page.locator('main.page-clotting');
    await main.locator('#read-the-wound-list').waitFor();
    assert.equal(await main.locator('h2[id]').count(), 6);
    assert.equal(await main.locator('#clot-strength').count(), 1);
    const screenshots = main.locator('figure.game-shot img');
    assert(await screenshots.count() >= 4);
    await screenshots.evaluateAll(images => Promise.all(images.map(img => { img.loading = 'eager'; return img.decode(); })));
    await fits();
    assert.deepEqual(errors, []);
    await page.close();
  }
  const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:700}});
  await plain.goto(url);
  assert(await plain.locator('.item-tools').isHidden());
  const blood = plain.locator('#item-stored-whole-blood');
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
console.log('Checked', entries.length, 'items,', keys.size, 'variants,', pictures.length, 'pictures and the clotting guide.');
