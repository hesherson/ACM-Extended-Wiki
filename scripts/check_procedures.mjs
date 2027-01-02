import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readdir, readFile} from 'node:fs/promises';

const docs = new URL('../docs/', import.meta.url);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  const guides = (await readdir(docs)).filter(name=>name.endsWith('.html'));
  let count = 0;
  for (const name of guides) {
    const source = await readFile(new URL(name,docs),'utf8');
    if (!source.includes('class="skill-phase"')) continue;
    const checks = await page.evaluate(source=>{
      const article = new DOMParser().parseFromString(source,'text/html').querySelector('main');
      return [...article.querySelectorAll('.sec:has(.skill-phase)')].map(section=>{
        const phases = [...section.querySelectorAll('.skill-phase,.skill-help')];
        return {
          anchor:section.querySelector('.sec-head :is(h2,h3)').id,
          order:phases.map(e=>e.dataset.phase?.[0]||'h').join(''),
          gear:!!section.querySelector('.gear-icon'),
          prepared:[...section.querySelectorAll('.skill-help')].every(e=>e.matches('details:not([open])') &&
            e.firstElementChild.matches('summary') && e.childElementCount>1)
        };
      });
    },source);
    for (const {anchor,order,gear,prepared} of checks) {
      const note = name+'#'+anchor;
      assert(order.startsWith(gear ? 'er' : 'r'),note+' equipment and requirements');
      assert.match(order,/rp+ch/,note+' steps, confirmation and help');
      assert(prepared,note+' starts with troubleshooting closed');
      count++;
    }
  }
  assert(count>=24,'Keep procedure coverage across the guides');

  const topics = ['airway.html#inflate-cuff','airway.html#confirm-intubation','ventilator.html#ventway-startup',
    'access.html#ej-access','chest.html#needle-decompression','bleeding.html#junctional-haemorrhage-amp-aajt-s'];
  for (const [i,width] of [320,390,820,1200,1440,1920].entries()) {
    await page.setViewportSize({width,height:width===320?568:844});
    const url = new URL(topics[i],docs);
    await page.goto(url.href);
    await page.waitForSelector('html:not([data-preparing])');
    const title = page.locator(url.hash);
    await title.waitFor();
    const section = title.locator('xpath=ancestor::section[contains(concat(" ",normalize-space(@class)," ")," sec ")][1]');
    const help = section.locator('details.skill-help').first();
    assert.equal(await help.evaluate(el=>el.open),false);
    const summary = help.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert(await help.evaluate(el=>el.open));
    const facts = await section.evaluate(el=>[...el.querySelectorAll('.skill-phase, .skill-help, .skill-help summary')]
      .filter(el=>el.offsetWidth && el.scrollWidth>el.clientWidth+2).map(el=>el.textContent.slice(0,45)));
    assert.deepEqual(facts,[],topics[i]+' overflows at '+width);
    await summary.click();
    assert.equal(await help.evaluate(el=>el.open),false);
  }
  // A visible heading or the first line of a wrapped action is not enough.
  // Check actual topic landings, after fonts, practice controls and translations.
  const skills = [
    'breathing.html#positive-pressure-and-circulation',
    'access.html#iv-catheter-slideshow','access.html#field-iv','access.html#ej-access',
    'monitors.html#connect','monitors.html#field-mounts'
  ];
  for (const [width,height,language] of [[390,844,'en-US'],[1440,900,'en-US'],[320,640,'de']]) {
    await page.setViewportSize({width,height});
    for (const skill of skills) {
      const destination = new URL(skill,docs);
      destination.searchParams.set('wiki-language',language);
      await page.goto(destination.href);
      await page.waitForSelector('html:not([data-preparing])');
      await page.evaluate(async () => { await WikiLanguage.ready; await document.fonts.ready; });
      const section = page.locator('main .lesson-step:visible');
      const layout = await section.evaluate(el=>{
        const header = el.querySelector('.sec-head :is(h2,h3)');
        const phase = name=>el.querySelector('[data-phase="'+name+'"]');
        const first = phase('procedure').nextElementSibling;
        const step = first.querySelector('li') || first;
        const purpose = el.querySelector('.skill-purpose');
        const top = n => n.getBoundingClientRect().top;
        const areas = el.querySelectorAll('.gear-row,.gear-options,.game-action,.sensor-locations tr,.sensor-sites a,.skill-purpose,.vein-step');
        return {
          anchor:header.id, opening:purpose.textContent,
          before:top(header)<top(purpose) && top(purpose)<top(phase('equipment')),
          clipped:[...areas].filter(n=>n.offsetWidth && n.scrollWidth>n.clientWidth+2).map(n=>n.textContent.slice(0,45)),
          first:step.innerText, y:top(step), end:step.getBoundingClientRect().bottom,
          media:[...el.querySelectorAll('.procedure-video,.shot-pair')].every(n=>top(n)>top(step))
        };
      });
      const note = skill+' '+width+'px';
      assert.equal('#'+layout.anchor,destination.hash,note);
      assert(layout.before && layout.opening && layout.first && layout.media,note+' lead and sequence');
      assert.deepEqual(layout.clipped,[],note+' overflow');
      if (language==='en-US') {
        assert(layout.y>0 && layout.end<=height,note+' first step ends at '+layout.end);
      } else {
        assert.equal(await page.evaluate(()=>document.documentElement.lang),language,note);
        assert(!/^(A BVM |Use the neck |If the outer |Use the Pro |An IV |Secure a Tempus )/.test(layout.opening),note+' translate the purpose');
      }
      if (skill.endsWith('#iv-catheter-slideshow')) {
        assert.match(layout.first,/IV \/ Medication/);
        assert.doesNotMatch(await section.innerText(),/at least three times/);
        const vein = section.locator('.vein-step');
        assert.equal(await vein.getAttribute('data-clip-step'),'21.8,26.9');
        assert.equal(await vein.locator('kbd').textContent(),'LMB');
        const hand = await vein.locator('.hand-required').innerText();
        assert(hand && (hand==='Empty hand required')===(language==='en-US'),note+' empty hand cue');
        if (language==='en-US') {
          assert(await vein.locator('p').first().evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight),
            note+' show the control and hand requirement together');
        }
      }
      if (skill.endsWith('#connect')) {
        assert.equal(await section.locator('.sensor-locations tbody tr:visible').count(),4);
        assert.equal(await section.locator('.sensor-locations .game-action:visible').count(),7);
        const map = section.locator('.sensor-sites');
        assert.equal(await map.locator('a:visible').count(),3);
        // Include the narrow translated view. A leader ending on the wrong
        // line is worse than a wrapped label.
        await map.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const sites = await map.evaluate(el=>[...el.querySelectorAll('a')].map(link=>{
          const line = el.querySelector('g.'+link.className+' path');
          const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.getScreenCTM());
          const r = link.getBoundingClientRect();
          const row = document.getElementById(link.hash.slice(1));
          return [row.id, r.top>0 && r.bottom<=innerHeight, Math.abs(end.y-r.top-r.height/2)<2,
            Math.abs(end.x-r.left)<2, row.cells[1].querySelector('.table-value').innerText===link.querySelector('strong').innerText];
        }));
        assert.deepEqual(sites,['head','torso','arm'].map(site=>['tempus-'+site,true,true,true,true]),note+' map leaders');
        if (language==='en-US') {
          for (const site of ['arm','head','torso']) {
            await map.locator('a.site-'+site).click();
            await page.waitForFunction(id=>{
              const r = document.getElementById(id).getBoundingClientRect();
              return location.hash==='#'+id && r.top>60 && r.bottom<=innerHeight;
            },'tempus-'+site);
          }
        }
      }
    }
  }

  // Check game selections separately from translated labels and anatomy.
  const placements = [
    ['monitors.html#lifepak', ['head','torso','arms']],
    ['monitors.html#spot-checks', ['neck','torso','arms','wrists','groin']],
    ['menu.html#body-map-key', ['head','torso','arms','legs']],
    ['access.html#pressure-and-site-difficulty', ['neck','sternum','arms','legs']],
    ['access.html#io-access', ['shoulders','sternum','shins']],
    ['bleeding.html#item-aajt-s', ['axilla','abdomen','groin']],
    ['ventilator.html#start-and-reassess', ['head','torso']]
  ];
  for (const [topic,sites] of placements) {
    await page.goto(new URL(topic,docs).href);
    await page.waitForSelector('html:not([data-preparing])');
    await page.evaluate(async () => {await WikiLanguage.ready; await document.fonts.ready;});
    const panel = page.locator('main .lesson-step:visible .sensor-sites');
    await panel.waitFor();
    const marks = await panel.evaluate(el=>[...el.querySelectorAll('g')].map(group=>[
      group.classList[0].slice(5),group.querySelectorAll('circle:not(.hit)').length]));
    assert.deepEqual(marks,sites.map(site=>[site,/^(arms|legs|shoulders|shins|wrists|groin|axilla)$/.test(site)?2:1]),topic);
    for (const width of [320,1440]) {
      await page.setViewportSize({width,height:900});
      const ok = await panel.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const rows = [...el.children].slice(1);
        return [...el.querySelectorAll('g path')].every((line,i)=>{
          const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.getScreenCTM());
          const box = rows[i].getBoundingClientRect();
          return Math.abs(end.y-box.top-box.height/2)<2 && Math.abs(end.x-box.left)<2 &&
            rows[i].scrollWidth<=rows[i].clientWidth+2;
        });
      });
      assert(ok,topic+' leader alignment at '+width);
    }
    if (topic.endsWith('#lifepak')) {
      for (const site of sites) {
        await panel.locator('g.site-'+site+' circle.hit').last().click();
        await page.waitForFunction(id=>location.hash==='#'+id && document.getElementById(id).getBoundingClientRect().top<innerHeight,'lp15-'+site);
      }
    }
  }

  // Offline copies must support captions without a separate VTT request.
  const clips = [
    ['access.html#iv-catheter-slideshow','iv-start',1440,'#field-iv'],
    ['access.html#field-iv','field-iv',390,'#iv-catheter-slideshow'],
    ['chest.html#thoracostomy','finger-thoracostomy',320,'#needle-decompression']
  ];
  const media = [];
  page.on('request',request=>{ if (request.url().endsWith('.mp4')) media.push(request.url()); });
  for (const [topic,name,width,next] of clips) {
    await page.setViewportSize({width,height:844});
    const before = media.length;
    await page.goto(new URL(topic,docs).href);
    await page.waitForSelector('html:not([data-preparing])');
    const box = page.locator('main .procedure-video:visible');
    const player = box.locator('video');
    assert.equal(await player.getAttribute('src'),'video/'+name+'.mp4');
    assert.equal(await player.getAttribute('preload'),'none');
    assert(await player.evaluate(async el=>{
      const poster = new Image();
      poster.src = el.poster;
      await poster.decode();
      const r = el.getBoundingClientRect();
      return el.paused && el.playsInline && !el.autoplay && poster.naturalWidth > 0 &&
        r.left>=0 && r.right<=innerWidth && Math.abs(r.width*9/16-r.height)<1;
    }));
    assert.equal(media.length,before,'Opening a topic must not start a video transfer');
    const track = await player.locator('track[kind=captions][srclang=en]').getAttribute('src');
    assert.match(track,/^data:text\/vtt;base64,/);
    assert.match(Buffer.from(track.split(',')[1],'base64').toString(),/^WEBVTT\s+00:/);
    const section = page.locator('main .lesson-step:visible');
    const rows = section.locator('[data-clip-step]');
    const intervals = await rows.evaluateAll(els=>els.flatMap((row,i)=>row.dataset.clipStep.split(' ').map(range=>{
      const [start,end] = range.split(',').map(Number);
      return {i,start,end};
    })).sort((a,b)=>a.start-b.start));
    assert(intervals.length>=6);
    assert(intervals.every(({start,end},i)=>start>=0 && end>start && (!i || intervals[i-1].end<=start)),
      'Timed steps must have nonoverlapping intervals');
    assert.equal(await rows.locator('.step-seek').count(),await rows.count());
    assert.equal(await section.locator('.clip-current').count(),0);
    assert(await rows.evaluateAll(list=>list.every(el=>!el.offsetWidth ||
      (el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1))),
      'Step controls fit the guide');
    // The bundled Chromium on some platforms lacks the H.264 codec.
    if (await player.evaluate(el=>!!el.canPlayType('video/mp4; codecs="avc1.64002a"'))) {
      await player.evaluate(el=>{ el.muted=true; el.textTracks[0].mode='showing'; });
      const handle = await player.elementHandle();
      const target = intervals.find(c=>c.start>=20 && c.end-c.start>=3);
      const jump = rows.nth(target.i);
      if (name==='field-iv') await jump.click({position:{x:82,y:12}});
      else await jump.locator('.step-seek').press('Enter');
      await page.waitForFunction(({el,start})=>el.controls && !el.paused && !el.seeking &&
        el.currentTime>=start-.01 && el.textTracks[0].cues?.length,{el:handle,start:target.start});
      assert(await player.evaluate(el=>el.currentTime)<target.end);
      await player.evaluate(el=>el.pause());
      assert.equal(await jump.locator('.step-seek').getAttribute('aria-current'),'step');
      for (const {i,start,end} of [...intervals].reverse()) {
        assert(end<=await player.evaluate(el=>el.duration));
        await player.evaluate((el,t)=>new Promise(resolve=>{
          el.addEventListener('seeked',resolve,{once:true});
          el.currentTime=t;
        }),(start+end)/2);
        assert.equal(await section.locator('.clip-current').count(),1);
        assert.equal(await rows.nth(i).locator('.step-seek').getAttribute('aria-current'),'step');
        assert(await rows.nth(i).isVisible(),'The IV slideshow follows the video');
      }
      await player.evaluate(el=>el.play());
      await page.evaluate(hash=>{location.hash=hash;},next);
      await page.waitForFunction(el=>el.paused,handle);
    }
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('.procedure-video:visible,.step-seek:visible').count(),0);
    await page.emulateMedia({media:'screen'});
  }
  assert.deepEqual(errors,[]);
  console.log('Verified '+count+' procedures, anchored steps, keyboard and disclosure layout.');
} finally { await browser.close(); }
