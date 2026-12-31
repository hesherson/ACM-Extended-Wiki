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
    // Fragment changes do not load a new document. Wait for the card swap
    // and the viewport change to have run before measuring either bar.
    if (file === 'medications.html#d-fentanyl') {
      await page.waitForFunction(()=>document.querySelector('main:not(.comparing) #d-fentanyl:not([hidden])'));
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    }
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
  // Check the whole rotation and travel, including the shorter returning reader layout.
  for(const [width,height] of [[320,480],[390,844],[819,390],[820,580],[1024,768],[1300,720],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    const brand=await page.locator('.start-page h1').evaluate(async h=>{
      const logo=h.querySelector('.home-logo');
      await logo.decode();
      const mark=logo.getBoundingClientRect(), title=h.getBoundingClientRect();
      const text=document.createRange();
      text.selectNodeContents(h.lastChild);
      const field=document.querySelector('.question-box .tb-wrap');
      const search=field.getBoundingClientRect();
      return mark.right<=text.getBoundingClientRect().left && title.width<=h.parentElement.clientWidth+1 &&
        Math.abs(title.left+title.width/2-search.left-search.width/2)<2 &&
        !getComputedStyle(field,'::before').backgroundImage.includes('acme-logo');
    });
    assert(brand,'Center the logo to the left of the title and keep the search field clear at '+width);
    for(const returning of [false,true]){
      const clipped=await page.evaluate(async returning=>{
        document.querySelector('.home-personal').hidden=!returning;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const scene=document.querySelector('.home-drift');
        const frame=scene.getBoundingClientRect();
        const controls=[...document.querySelectorAll('.start-page :is(h1,.lede,.question-box,.home-motion)')]
          .map(node=>node.getBoundingClientRect());
        for(const item of scene.querySelectorAll('img')){
          if(!item.offsetWidth)continue;
          const [motion]=item.getAnimations();
          motion.pause();
          const {duration,delay}=motion.effect.getTiming();
          for(const t of [0,.24,.48,.74,1]){
            motion.currentTime=duration*t+delay;
            const box=item.getBoundingClientRect();
            if(box.left<frame.left || box.right>frame.right || box.top<frame.top || box.bottom>frame.bottom ||
               controls.some(c=>box.left<c.right && box.right>c.left && box.top<c.bottom && box.bottom>c.top))
              return item.getAttribute('src');
          }
          motion.play();
        }
        return null;
      },returning);
      assert.equal(clipped,null,'Keep home artwork clear of controls at '+width+' x '+height);
    }
  }
  await page.locator('.home-personal').evaluate(el=>el.hidden=true);
  await page.setViewportSize({width:1440,height:900});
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
  // Direct Pressure has ordinary bullets and a second list inside Effect and Limit.
  // Both should reach the same edge of the reading column, even when labels stack.
  await visit('bleeding.html#direct-pressure-over-a-fracture');
  const pressure=page.locator('.sec:has(#direct-pressure-over-a-fracture) .item-entry').first();
  await pressure.waitFor();
  for(const width of widths){
    await page.setViewportSize({width,height:844});
    await fits();
    const layout=await pressure.evaluate(entry=>{
      const section=entry.closest('.sec').getBoundingClientRect();
      const intro=[...entry.querySelectorAll('.info-body > .fact-list > li')];
      const facts=[...entry.querySelectorAll('.procedure-facts dd .fact-list > li')];
      const rows=[entry.querySelector('p'),...intro,...facts];
      return {
        fills:intro.length>0 && facts.length>0 && rows.every(el=>{
          const r=el.getBoundingClientRect();
          return r.left>=section.left && Math.abs(r.right-section.right)<2 && el.scrollWidth<=el.clientWidth+1;
        }),
        singleLine:intro.every(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1)
      };
    });
    assert(layout.fills,'Fill the Direct Pressure column without overflow at '+width);
    if(width===1920)assert(layout.singleLine,'Keep each introductory bullet on one line when space permits');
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
    assert.deepEqual(await drug.locator('.plateau-time').allTextContents(),['14mins','15mins']);
  }
  // The shared triangle already points down. A second rotation turns it left.
  const supplements=page.locator('.med-supplement > summary');
  assert.deepEqual(await supplements.locator('h2').allTextContents(),['Drug Interaction Chart','Delivery and settings']);
  const chart=page.locator('.med-supplement:has(#interaction-quick-reference)');
  const medReferences=page.locator('.med-references');
  for(const width of [320,390,820,1440]){
    await page.setViewportSize({width,height:844});
    await visit('medications.html#d-fentanyl');
    assert(await medReferences.evaluate(el=>{
      const bar=document.getElementById('secbar');
      const bounds=el.getBoundingClientRect();
      return bounds.top>=(innerWidth<1200?bar.getBoundingClientRect().bottom:0)-1 &&
        bounds.bottom<=document.getElementById('d-fentanyl').getBoundingClientRect().top;
    }),'Keep the chart above the selected medication and clear of the mobile header');
    for(const summary of await supplements.all()){
      const arrow=()=>summary.evaluate(el=>getComputedStyle(el,'::before').transform);
      assert.equal(await arrow(),'matrix(0, -1, 1, 0, 0, 0)','Collapsed triangle points right');
      await summary.click();
      assert.equal(await arrow(),'matrix(1, 0, 0, 1, 0, 0)','Expanded triangle points down');
      await fits();
      await summary.click();
    }
    await visit('medications.html#d-fentanyl+d-ketamine');
    await chart.locator('summary').click();
    assert.equal(await chart.locator('tbody tr').count(),10);
    await chart.locator('summary').press('Enter');
    assert.equal(await chart.getAttribute('open'),null);
    assert.deepEqual(await page.locator('.drug:not([hidden])').evaluateAll(cards=>cards.map(c=>c.id)),
      ['d-fentanyl','d-ketamine']);
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await visit('medications.html#d-fentanyl');
  await chart.locator('summary').click();
  await page.waitForFunction(()=>document.querySelector('.med-references').offsetHeight>500);
  await page.setViewportSize({width:390,height:880});
  await visit('medications.html#d-fentanyl');
  assert(await medReferences.evaluate(el=>el.getBoundingClientRect().top>=
    document.getElementById('secbar').getBoundingClientRect().bottom-1),
    'Close the chart before the browser measures a card anchor on resize');
  await page.emulateMedia({reducedMotion:'reduce'});
  await visit('quick-reference.html');
  await page.locator('.print-jump a[href="medications.html#interaction-quick-reference"]').click();
  await chart.locator('tbody tr').first().waitFor();
  assert.equal(await chart.getAttribute('open'),'');
  await visit('medications.html#other-osmotherapy-presentations');
  assert.equal(await page.locator('.med-supplement:has(#other-osmotherapy-presentations)').getAttribute('open'),'');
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
  // Short landscape screens need room for more than one topic at a time.
  await page.setViewportSize({width:820,height:380});
  await visit('airway.html?wiki-language=de');
  assert(await page.locator('.side').evaluate(side=>{
    const tree=side.querySelector('.library');
    return tree.clientHeight>160 && side.scrollHeight>side.clientHeight &&
      getComputedStyle(side).overflowY==='auto';
  }));
  await page.setViewportSize({width:820,height:690});
  await page.evaluate(()=>document.documentElement.style.fontSize='150%');
  await fits();
  await page.setViewportSize({width:1200,height:730});
  assert(await page.locator('main h1').evaluate(h=>h.scrollWidth<=h.clientWidth+1));
  await page.setViewportSize({width:568,height:320});
  await visit('medications.html?wiki-language=de');
  assert(await page.locator('.med-index').evaluate(index=>{
    const contents=index.closest('#sbList');
    return contents.scrollHeight>contents.clientHeight && index.scrollHeight<=index.clientHeight+1;
  }), 'Use one scroll area for medications in landscape');
  await page.setViewportSize({width:320,height:632});
  assert(await page.locator('.sb-cur').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await fits();
  assert.deepEqual(errors,[]);
  console.log('Home motion, word wrapping, vertical lists, five pupil reports and troubleshooting passed.');
} finally {
  await browser.close();
}
