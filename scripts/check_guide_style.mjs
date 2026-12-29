import {revealSection} from './reader.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const base=pathToFileURL(resolve(import.meta.dirname,'../docs/index.html'));
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e=>errors.push(e.message));
  const visit=async file=>{
    await page.goto(new URL(file,base).href);
    await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-preparing'));
    await page.evaluate(()=>document.fonts.ready);
  };
  const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
    page.url()+' horizontal overflow at '+page.viewportSize().width);
  await visit('index.html');
  const gear=page.locator('.home-drift img').first();
  const state=()=>gear.evaluate(image=>getComputedStyle(image).animationPlayState);
  const motion=page.locator('.home-motion');
  assert.equal(await gear.evaluate(img=>img.complete && img.naturalWidth>0 && getComputedStyle(img).animationName!=='none'),true);
  await motion.click();
  assert.equal(await state(),'paused');
  await page.reload();
  await motion.waitFor();
  assert.equal(await state(),'paused');
  await motion.click();
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.home-drift img')).animationPlayState==='running');
  await page.locator('#q').focus();
  assert.equal(await state(),'paused');
  await page.emulateMedia({reducedMotion:'reduce'});
  await motion.waitFor({state:'hidden'});
  assert.equal(await gear.evaluate(img=>img.getAnimations().length),0);
  const widths=[320,390,820,1080,1200,1440,1920];
  for(const width of widths){
    await page.setViewportSize({width,height:844});
    await fits();
  }
  // Check individual word boundaries, including the former "DEFAUL / T" split.
  for(const file of ['accessibility','settings','obtunded']){
    await visit(file+'.html');
    for(const section of await page.locator('main .sec').all()){
      await revealSection(section);
      for(const width of widths){
        await page.setViewportSize({width,height:844});
        await fits();
        const split=await page.evaluate(()=>{
          const broken=[];
          for(const el of document.querySelectorAll('table.t thead th,table.t tbody th .table-value,.mobile-column-label,.dd-tag')){
            if(!el.offsetWidth || el.closest('thead')?.offsetWidth<10)continue;
            const text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
            while(text.nextNode()){
              for(const token of text.currentNode.data.matchAll(/[A-Za-z]{3,}/g)){
                const range=new Range();
                range.setStart(text.currentNode,token.index);
                range.setEnd(text.currentNode,token.index+token[0].length);
                if(new Set([...range.getClientRects()].map(r=>Math.round(r.top))).size>1)broken.push(token[0]);
              }
            }
          }
          return broken;
        });
        assert.deepEqual(split,[],file+' at '+width);
        if(file==='accessibility' && await section.locator('#medical-menu-options').count()){
          const table=page.locator('.scroll table.t').first();
          assert.equal(await table.locator('thead th').nth(1).textContent(),'Default');
          if(width<=390){
            assert(await table.locator('tbody td .mobile-column-label').first().isVisible());
            assert(await table.locator('tbody tr').first().evaluate(el=>el.getBoundingClientRect().height<170));
          }
        }
      }
    }
  }
  await visit('medications.html#d-fentanyl');
  const drug=page.locator('#d-fentanyl');
  for(const width of widths){
    await page.setViewportSize({width,height:850});
    await fits();
    const rows=await drug.locator('.med-dose-row').evaluateAll(list=>list.map(el=>{
      const box=el.getBoundingClientRect();
      return [box.y,box.bottom,el.querySelector('.med-amount').getBoundingClientRect().x];
    }));
    assert.equal(rows.length,2);
    rows.forEach(([top,bottom,left],i)=>{
      assert(bottom>top && (!i || top>=rows[i-1][1]-1),'Stack each route');
      assert(Math.abs(left-rows[0][2])<1,'Align doses at '+width);
    });
    assert.deepEqual(await drug.locator('.peak-time').allTextContents(),['10s','30s']);
  }
  await visit('tbi.html#pupil-findings');
  assert.doesNotMatch(await page.locator('main').innerText(),/\b(?:PerfOK|Autoreg)\b/);
  for(const kind of ['normal','slow','unequal','one','both']){
    const image=page.locator('main img[src$="pupil_'+kind+'.png"]').first();
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(img=>img.decode());
    assert(await image.isVisible());
  }
  await visit('troubleshooting.html');
  assert.deepEqual(await page.locator('main h2').evaluateAll(list => list.map(h => h.id)),
    ['iv-no-flow','iv-volume-flat','transfusion-reaction','pressure-dropping','tempus-signal','ventway-alarms','bleeding-restarts','no-chest-rise']);
  for(const width of widths){
    await page.setViewportSize({width,height:844});
    await fits();
  }
  assert.deepEqual(errors,[]);
  console.log('Home motion, word wrapping, vertical lists, five pupil reports and troubleshooting passed.');
} finally {
  await browser.close();
}
