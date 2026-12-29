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
    // The bundled Chromium on some platforms lacks the H.264 codec.
    if (await player.evaluate(el=>!!el.canPlayType('video/mp4; codecs="avc1.64002a"'))) {
      await player.evaluate(el=>{ el.muted=true; el.textTracks[0].mode='showing'; });
      await box.locator('button').press('Enter');
      await page.waitForFunction(()=>[...document.querySelectorAll('video')].some(el=>
        el.controls && !el.paused && el.currentTime>0 && el.textTracks[0].cues?.length));
      const handle = await player.elementHandle();
      await page.evaluate(hash=>{location.hash=hash;},next);
      await page.waitForFunction(el=>el.paused,handle);
    }
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('.procedure-video:visible').count(),0);
    await page.emulateMedia({media:'screen'});
  }
  assert.deepEqual(errors,[]);
  console.log('Verified '+count+' procedures, anchored steps, keyboard and disclosure layout.');
} finally { await browser.close(); }
