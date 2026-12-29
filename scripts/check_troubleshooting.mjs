import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// B456 fn_ventAlarmTick, fn_ventAlarmLetter, fn_ventAlarmSeverity and fn_ventAlarmWindow.
const tiers = {
  ALARM: {'CIRCUIT DISCONNECT':'DC', 'APNEA':'A', 'HIGH AIRWAY PRESSURE':'P', 'GAS TRAPPING':'AP', 'NO SPONT. EFFORT':'SP'},
  WARNING: {'LOW MINUTE VOLUME':'lV', 'HIGH MINUTE VOLUME':'hV', 'LOW EXHALED VOLUME':'VE',
    'HIGH RESP RATE':'hR', 'LOW RESP RATE':'lR', 'O2 SUPPLY':'O2'},
  ALERT: {'ENDOBRONCHIAL TUBE':'!', 'PATIENT FIGHTING VENT':'!', 'LOW BATTERY':'!', 'BATTERY CRITICAL':'!'}
};
const guide = new URL('../docs/troubleshooting.html',import.meta.url);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  for (const [width,language] of [[1440,'en-US'],[390,'de'],[320,'ar']]) {
    const page = await browser.newPage({viewport:{width,height:812},reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    const url = new URL(guide);
    if (language !== 'en-US') url.searchParams.set('wiki-language',language);
    url.hash = 'vent-high-airway-pressure';
    await page.goto(url.href);
    await page.waitForSelector('html:not([data-preparing])');
    const fault = page.locator('main .fault[open]');
    assert.deepEqual(await fault.locator('h3').evaluateAll(nodes=>nodes.map(el=>el.id)),[url.hash.slice(1)]);
    assert.equal(await fault.locator('[role=img]').getAttribute('data-tier'),'ALARM');
    await page.locator('#vent-high-airway-pressure').click();
    assert.equal(await fault.count(),0);
    const cases = page.locator('main .fault:has(summary h3[id^="vent-"])');
    assert.equal(await cases.count(),15);
    const found = new Set();
    for (const entry of await cases.all()) {
      const title = await entry.locator('summary h3').textContent();
      const tier = Object.keys(tiers).find(key=>Object.hasOwn(tiers[key],title));
      assert(tier,title);
      assert.equal(await entry.locator('summary bdi').textContent(),tiers[tier][title]);
      found.add(title);
      await entry.locator('summary').click();
      await entry.locator('.fault-result').waitFor();
      if (title==='CIRCUIT DISCONNECT') {
        await entry.locator('.menu-frame img[src="img/menus/vent_disconnect.png"]').evaluate(img=>img.decode());
      } else {
        const display=entry.locator('.fault-vent');
        assert.equal(await display.getAttribute('data-tier'),tier);
        const panel=display.locator('.fault-screen>div');
        assert.equal((await panel.innerText()).replace(/\s+/g,' '),title+(tier==='ALARM'?'!!!':''));
        assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1),title);
      }
      await entry.locator('summary').click();
    }
    assert.equal(found.size,15);
    const target = async id => {
      await page.evaluate(id=>{location.hash=id;},id);
      await page.locator('#'+id).waitFor();
      await page.waitForFunction(id=>{
        const el=document.getElementById(id);
        return el.checkVisibility() && (!el.closest('details') || el.closest('details').open);
      },id);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    for (const id of ['tempus-spo2','tempus-nibp','tempus-ecg','tempus-co2','tempus-shock','tube-placement']) {
      await target(id);
      const panel=page.locator('main details.fault:has(#'+id+')');
      await panel.locator('.menu-frame img').evaluate(el=>el.decode());
      assert.equal(await panel.locator('.action-label').count(),id==='tube-placement'?0:1);
    }
    for (const id of ['iv-leak','transfusion-reaction','tube-too-deep','iv-no-flow']) {
      await target(id);
      await page.locator('main .lesson-step:visible .menu-frame img').first().evaluate(el=>el.decode());
    }
    await page.close();
    console.log('Verified 15 Ventway alarms, Tempus, airway, IV and transfusion at '+width+'px in '+language+'.');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
