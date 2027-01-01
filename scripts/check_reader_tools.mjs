import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {waitForGuide} from './reader.mjs';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const home = new URL('../docs/',import.meta.url);
try {
  for (const width of [390,1440]) {
    const phone = width === 390;
    const p = await browser.newPage({viewport:{width,height:780},hasTouch:phone,isMobile:phone,reducedMotion:'reduce'});
    p.on('pageerror',error=>errors.push(error.message));
    p.setDefaultTimeout(6000);
    const open = async name=>{
      await p.goto(new URL(name,home).href);
      await p.locator('html:not([data-preparing])').waitFor();
      await p.evaluate(()=>document.fonts.ready);
    };
    const here = () => p.evaluate(()=>scrollY);
    const checkY = async y=>p.waitForFunction(y=>Math.abs(scrollY-y)<3,y);
    const save = p.locator('main .lesson-step:visible .sec-head .reader-save').first();
    const saved = p.locator('.saved-row a');
    const location = async id=>p.waitForURL(url=>url.hash==='#'+id);
    await open('airway.html#endotracheal-tube-checks');
    if (phone) {
      const contents = p.locator('#sbNow');
      const last = p.locator('#sbList a:visible').last();
      await contents.click();
      await last.press('Escape');
      assert(await contents.evaluate(el=>document.activeElement === el));
      await contents.click();
      await last.press('Tab');
      assert(await save.evaluate(el=>document.activeElement === el));
      assert(await p.locator('#sbList').isHidden(),'Contents covered the focused article control');
    }
    // Returning from a sidebar guide should restore only the opened panel,
    // including when the guide has multiple Troubleshooting disclosures.
    const panels = p.locator('.lesson-step:visible .skill-help');
    const firstHelp = panels.first().locator('summary');
    await firstHelp.click();
    await firstHelp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const beforeMenu = await here();
    if (phone) await p.locator('#navBtn').click();
    const menu = p.locator('#page-menu');
    if (!await menu.isVisible()) await menu.locator('xpath=ancestor::details[1]/summary').click();
    await menu.click();
    await waitForGuide(p,'menu.html');
    await p.goBack();
    await waitForGuide(p,'airway.html#endotracheal-tube-checks');
    await checkY(beforeMenu);
    assert.deepEqual(await panels.evaluateAll(rows=>rows.map(el=>el.open)),[true,false]);
    await firstHelp.click();
    await save.click();
    assert.equal(await save.getAttribute('aria-pressed'),'true');
    await p.evaluate(()=>scrollTo({top:496,behavior:'instant'}));
    await p.locator('#sbList a.started').first().waitFor({state:'attached'});
    const y = await here();
    assert(y > 250);
    const progress = await p.locator('#secbar').evaluate(el=>parseFloat(el.style.getPropertyValue('--guide-progress')));
    assert(progress>0 && progress<1);
    await p.locator('.lesson-controls .topic-next').click();
    await location('surgical-airway');
    await save.click();
    await p.locator('.lesson-controls .topic-prev').click();
    await location('endotracheal-tube-checks');
    await checkY(y);
    await p.reload();
    await p.locator('html:not([data-preparing])').waitFor();
    if (phone) await p.locator('#navBtn').click();
    await p.locator('.open-bookmarks').click();
    const names = await saved.allTextContents();
    assert.equal(names.length,2);
    await p.locator('.saved-grip').first().press('ArrowDown');
    assert.deepEqual(await saved.allTextContents(),[names[1],names[0]]);
    if (!phone) {
      const a = await p.locator('.saved-grip').first().boundingBox();
      const b = await p.locator('.saved-grip').last().boundingBox();
      await p.mouse.move(a.x+10,a.y+10);
      await p.mouse.down();
      await p.mouse.move(b.x+10,b.y+b.height-5,{steps:5});
      await p.mouse.up();
      assert.deepEqual(await saved.allTextContents(),names);
    }
    await p.reload();
    await p.locator('html:not([data-preparing])').waitFor();
    if (phone) await p.locator('#navBtn').click();
    assert.deepEqual(await saved.allTextContents(),phone?[names[1],names[0]]:names);
    await p.locator('.open-bookmarks').click();
    await saved.nth(phone ? 0 : 1).click();
    await location('surgical-airway');
    await p.locator('[data-bookmark="airway.html#surgical-airway"][aria-pressed=true]').click();
    assert.equal(await saved.count(),1);

    // Cross a section boundary with a disclosure open. Previous must
    // restore the same paragraph even after the article was replaced.
    const help = p.locator('.lesson-step:visible .skill-help');
    await help.locator('summary').click();
    await p.evaluate(()=>scrollTo({top:328,behavior:'instant'}));
    const chapterY = await here();
    await p.locator('.lesson-controls .topic-next').click();
    await p.locator('main.page-breathing #breathing-assessment').waitFor();
    await p.locator('.lesson-controls .topic-prev').click();
    await p.locator('main.page-airway #surgical-airway').waitFor();
    await checkY(chapterY);
    assert(await help.evaluate(el=>el.open));

    await open('troubleshooting.html#iv-no-flow');
    const link = p.locator('main a[href="iv-sets.html#y-set"]').first();
    await link.scrollIntoViewIfNeeded();
    const from = await here();
    await link.click();
    await waitForGuide(p,'iv-sets.html#y-set');
    const back = p.locator('.reader-return');
    await back.click();
    await waitForGuide(p,'troubleshooting.html#iv-no-flow');
    await checkY(from);
    assert(await back.isHidden());
    await open('medications.html#d-fentanyl');
    await p.locator('#d-fentanyl .reader-save').click();
    await open('medications.html#d-esketamine+d-calcium-chloride');
    for (const name of ['esketamine','calcium-chloride']) {
      const mark = p.locator('#d-'+name+' .reader-save');
      await mark.click();
      assert.equal(await mark.getAttribute('aria-pressed'),'true');
      assert(await p.locator('#medPicker').isHidden());
      await mark.click();
    }
    await open('items.html#item-combat-gauze');
    await p.locator('#item-combat-gauze .reader-save').click();
    assert.equal(await saved.count(),3);

    for (const language of ['en-US','ar']) {
      await open('physics.html?wiki-language='+language+'#bernoulli');
      await p.evaluate(()=>WikiLanguage.ready);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Guide fits the viewport');
      const aligned = await p.evaluate(() => {
        const body = document.querySelector('#bernoulli+.info-body');
        const line = getComputedStyle(body,'::before');
        const axis = body.getBoundingClientRect().left + parseFloat(line.left) + parseFloat(line.width)/2;
        const marks = document.querySelectorAll('main .guide-save,.lesson-step:has(#bernoulli) .reader-save');
        return [...marks].map(mark => {
          const svg = mark.querySelector('svg').getBoundingClientRect();
          return {error:Math.abs(svg.left + svg.width/2 - axis),width:mark.offsetWidth,height:mark.offsetHeight};
        });
      });
      assert(aligned.length>=3 && aligned.every(mark=>mark.error<.5),'Center each heading bookmark over the content line');
      if (phone) assert(aligned.every(mark=>mark.width>=44 && mark.height>=44),'Preserve bookmark touch targets');
      if (phone && language==='en-US') {
        const starts = await p.locator('#bernoulli').evaluate(heading=>{
          const range = document.createRange();
          range.selectNodeContents(heading.lastChild);
          return [...range.getClientRects()].map(rect=>rect.left);
        });
        assert(starts.length>1 && starts.every(x=>Math.abs(x-starts[0])<.5),'Wrap heading text clear of the bookmark');
      }
    }
    await p.close();
    console.log('Saved entries, reorder, individual progress, return and topic memory passed at '+width+'px');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
