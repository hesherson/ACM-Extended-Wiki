import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import { revealSection } from './reader.mjs';
const root=resolve(import.meta.dirname,'..');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1905,height:1050},reducedMotion:'reduce'});
const screenshotDir=process.env.WIKI_SCREENSHOT_DIR;
const capture=(locator,name)=>screenshotDir?locator.screenshot({path:resolve(screenshotDir,name)}):Promise.resolve();
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const visit=file=>page.goto(pathToFileURL(resolve(root,'docs',file+'.html')).href);
const language=page.locator('#wiki-language');
const currentLanguage=language.locator('[data-language-current]');
const translations=['de','es','fr','it','nl','pl','pt','tr','ru','uk','ar','zh-CN','ja','ko'];
const languages=page.locator('[data-language-picker] button[data-language]');
const finder=page.locator('#nightBtn');
const articleColors=()=>page.locator('main .lede').evaluate(text=>({
 background:getComputedStyle(document.body).backgroundColor,
 filter:getComputedStyle(document.documentElement).filter,
 text:getComputedStyle(text).color
}));
const country={'en-US':'us','en-GB':'gb',uk:'ua',ar:'sa','zh-CN':'cn',ja:'jp',ko:'kr'};
const checkFlag=async locale=>{
 const flag=language.locator('.language-flag[aria-hidden="true"]');
 assert(await flag.isVisible());
 const expected='flags/'+(country[locale]||locale)+'.svg';
 const src=await flag.evaluate(async el=>{
  const image=new Image();
  image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
  await image.decode();
  return new URL(image.src).pathname;
 });
 assert(src.endsWith('/'+expected),locale+' should show '+expected);
 const box=await flag.boundingBox();
 assert(box && box.width===20 && box.height===15,'The flag must keep a fixed size');
};
const checkLanguage=async (locale,label)=>{
 await checkFlag(locale);
 assert.equal(await currentLanguage.textContent(),label);
 assert.equal(await currentLanguage.getAttribute('lang'),locale);
 assert.equal(await page.locator('[data-language][aria-pressed="true"]').getAttribute('data-language'),locale);
 assert.equal(await page.locator('html').getAttribute('lang'),locale);
};
const chooseLanguage=async locale=>{
 if(!await languages.first().isVisible())await language.click();
 await page.locator('button[data-language="'+locale+'"]').click();
 await page.waitForFunction(code=>document.documentElement.lang===code,locale);
 assert(!await languages.first().isVisible(),'Selecting a language closes the list immediately');
};
const checkFooter=async ()=>{
 const pickerBox=await language.boundingBox(),eye=await finder.boundingBox();
 const screen=page.viewportSize();
 assert(pickerBox && eye && pickerBox.x>=0 && eye.x+eye.width<=screen.width+1);
 assert(Math.abs(pickerBox.y-eye.y)<2 && pickerBox.x+pickerBox.width<=eye.x+1,'Language and Finder Mode must share a row');
 assert(pickerBox.y>screen.height*.8 && pickerBox.y+pickerBox.height<=screen.height+1,'Language must stay at the foot of the sidebar');
};
const loadImages=async selector=>{
 for(const image of await page.locator(selector).all()){
  await revealSection(image);
  await image.evaluate(img => {const panel=img.closest('details');if(panel)panel.open=true;});
  await image.scrollIntoViewIfNeeded();
  await image.evaluate(async image=>{await image.decode()});
 }
};
try{
 await visit('oxygen');
 const fields=page.locator('[data-do2-calculator] .ref-fields');
 await revealSection(fields);
 assert.equal(await fields.locator('label > .gl').count(),0,'Glossary terms must stay inside a grouped label caption');
 assert.equal(await fields.locator('label > .ref-label-text').count(),7);
 const positions=await fields.locator('input').evaluateAll(items=>Object.fromEntries(items.map(el=>[el.name,el.getBoundingClientRect().y])));
 assert(Math.abs(positions.blood-positions.heartRate)<1,'Perfusing heart rate input must align with other inputs in its row');
 assert((await fields.locator('label').filter({has:page.locator('[name="heartRate"]')}).textContent()).includes('Perfusing heart rate (BPM)'));
 const heartTerms=await fields.locator('[name="heartRate"]').evaluate(el=>[...el.closest('label').querySelectorAll('.gl')].map(term=>term.getBoundingClientRect().y));
 assert(Math.max(...heartTerms)-Math.min(...heartTerms)<2,'Heart-rate glossary words must not become separate rows');
 await capture(page.locator('[data-do2-calculator]'),'review-calculator-fixed.png');
 await checkFooter();
 assert(await finder.locator('svg').isVisible());
 await checkLanguage('en-US','English (US)');
 await language.click();
 assert.deepEqual(await languages.evaluateAll(buttons=>buttons.map(b=>b.dataset.language)),['en-US','en-GB',...translations]);
 assert.equal(await page.locator('button[data-language]:disabled').count(),0);
 const originalUrl=page.url();
 const sourceIntro=await page.locator('main .lede').innerText();
 await chooseLanguage('de');
 await checkLanguage('de','Deutsch');
 assert.equal(page.url(),originalUrl);
 assert.notEqual(await page.locator('main .lede').innerText(),sourceIntro);
 assert.equal(await page.evaluate(()=>localStorage.getItem('acmWikiLanguage')),'de');
 await page.reload();
 await page.evaluate(()=>window.WikiLanguage.ready);
 await checkLanguage('de','Deutsch');
 assert.equal(page.context().pages().length,1);
 await chooseLanguage('en-GB');
 await checkLanguage('en-GB','English (UK)');
 assert((await page.locator('[data-do2-calculator]').textContent()).includes('haemoglobin'));
 await chooseLanguage('en-US');
 await checkLanguage('en-US','English (US)');
 assert((await page.locator('[data-do2-calculator]').textContent()).includes('hemoglobin'));
 await page.setViewportSize({width:320,height:640});
 await page.locator('#navBtn').click();
 await checkFooter();
 await language.click();
 assert(await languages.evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)), 'Language names fit narrow screens');
 await page.keyboard.press('Escape');
 assert(!await languages.first().isVisible());
 assert.equal(await page.locator('#navBtn').getAttribute('aria-expanded'),'true','Escape should first dismiss the language list');
 await chooseLanguage('en-GB');
 await checkLanguage('en-GB','English (UK)');
 const dayColors=await articleColors();
 await finder.click();
 assert.equal(await finder.getAttribute('aria-pressed'),'true');
 const finderColors=await articleColors();
 assert.equal(finderColors.filter,'none','Finder keeps white highlights at full brightness');
 assert.equal(finderColors.background,'rgb(0, 0, 0)');
 const [red,green,blue]=finderColors.text.match(/\d+/g).map(Number);
 assert(red>Math.max(green,blue)*1.25,'Finder should use warm red text on the article');
 await page.reload();
 assert.equal(await finder.getAttribute('aria-pressed'),'true');
 assert.deepEqual(await articleColors(),finderColors,'Finder colors must survive a reload');
 await page.locator('#navBtn').click();
 await checkLanguage('en-GB','English (UK)');
 await finder.click();
 assert.equal(await finder.getAttribute('aria-pressed'),'false');
 assert.deepEqual(await articleColors(),dayColors,'The eye button must restore the original palette');
 await chooseLanguage('en-US');
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:1905,height:1050});

 await page.route('https://wiki.example.test/**',route=>{
  const path=new URL(route.request().url()).pathname.slice(1)||'index.html';
  return route.fulfill({path:resolve(root,'docs',path)});
 });
 await page.addInitScript(()=>{window.__opened=[];window.open=(...args)=>{window.__opened.push(args);return null;};});
 await page.goto('https://wiki.example.test/oxygen.html#spo2-and-poor-perfusion');
 for(const locale of translations){
  await chooseLanguage(locale);
  await checkFlag(locale);
  assert.equal(page.url(),'https://wiki.example.test/oxygen.html#spo2-and-poor-perfusion');
  assert.equal(await page.evaluate(()=>localStorage.getItem('acmWikiLanguage')),locale);
  assert.deepEqual(await page.evaluate(()=>window.__opened),[]);
  assert.equal(await currentLanguage.getAttribute('lang'),locale);
  assert.equal(await page.locator('html').getAttribute('lang'),locale);
 }
 await chooseLanguage('de');
 await page.goto('https://wiki.example.test/accessibility.html');
 await page.evaluate(()=>window.WikiLanguage.ready);
 await checkLanguage('de','Deutsch');
 assert.equal(await page.locator('main thead th').nth(1).textContent(),'Standard');
 await chooseLanguage('en-GB');
 await page.goto('https://wiki.example.test/ventilator.html');
 await checkLanguage('en-GB','English (UK)');
 assert(await page.locator('.gl[data-t="vti"]').count()>0);
 assert(await page.locator('.gl[data-t="vte"]').count()>0);
 await page.goto('https://wiki.example.test/circulation.html');
 assert(await page.locator('.gl[data-t="vt"]').count()>0,'VT must retain its ventricular tachycardia definition');
 assert.equal(await page.locator('.gl[data-t="tidal-volume"]').filter({hasText:/^VT$/}).count(),0);

 await visit('breathing');
 const capno=page.locator('[data-capnography]');
 await revealSection(capno);
 assert.equal(await capno.locator('#capno-pattern option').count(),4);
 await capno.locator('#capno-rate').fill('12');await capno.locator('#capno-peak').fill('40');
 await capno.locator('#capno-time').fill('1.3');
 const normal=Number(await capno.locator('[data-capno-dot]').getAttribute('data-co2'));
 assert(normal>35&&normal<=40);
 await capno.locator('#capno-pattern').selectOption('cleft');
 await capno.locator('#capno-severity').fill('100');
 await capno.locator('#capno-time').fill('1.3');
 const cleft=Number(await capno.locator('[data-capno-dot]').getAttribute('data-co2'));
 assert(cleft<normal*.3,'Curare cleft should visibly interrupt the plateau');
 await capno.locator('#capno-pattern').selectOption('flat');
 assert.equal(Number(await capno.locator('[data-capno-dot]').getAttribute('data-co2')),0);
 await capno.locator('#capno-pattern').selectOption('shark');
 await capno.locator('#capno-time').fill('1.3');
 assert(Number(await capno.locator('[data-capno-dot]').getAttribute('data-co2'))>0);
 const svg=capno.locator('[data-capno-wave]');await svg.scrollIntoViewIfNeeded();
 await svg.evaluate(el=>{const b=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:b.left+b.width*.5,clientY:b.top+b.height*.5}));el.dispatchEvent(new PointerEvent('pointerleave',{bubbles:true,pointerType:'touch'}));});
 assert(await capno.locator('[data-capno-cursor]').isVisible(),'Touch readout must remain visible after tapping');
 await capture(capno,'review-capnography-expanded.png');
 for(const width of [390,1905,5120]){
  await page.setViewportSize({width,height:1000});await svg.scrollIntoViewIfNeeded();
  const fit=await svg.evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.parentElement.clientWidth}));
  assert(fit.width<=fit.parent+1,'Capnography time axis must fit at '+width);
 }

 await page.setViewportSize({width:1905,height:1050});
 await visit('airway');
 await revealSection(page.locator('.suction-demo'));
 const suction=await page.locator('.suction-path').evaluate(path=>{
  const length=path.getTotalLength(),start=path.getPointAtLength(0),end=path.getPointAtLength(length);
  const points=Array.from({length:101},(_,i)=>path.getPointAtLength(length*i/100));
  return{start:start.y,end:end.y,width:Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x))};
 });
 assert(suction.start>suction.end,'Suction sweep must travel bottom to top');assert(suction.width>100,'Suction needs horizontal sweeping room');
 await capture(page.locator('.suction-demo'),'review-suction-upward.png');
 await visit('zeus');
 assert.equal(await page.locator('.zeus-screenshot').count(),2);
 await loadImages('.zeus-screenshot');
 assert(await page.locator('.zeus-screenshot').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)));
 await capture(page.locator('.zeus-media-grid'),'review-fridge-guide.png');
 await visit('debug');assert.equal(await page.locator('main .sec').count(),15);assert(await page.locator('tbody tr').count()>=195);
 await loadImages('img[src="img/debug/debug-menu.png"]');
 assert(await page.locator('img[src="img/debug/debug-menu.png"]').evaluate(image=>image.complete&&image.naturalWidth===1581));
 await revealSection(page.locator('.sec').first());
 await capture(page.locator('.sec').first(),'review-debug-reference.png');
 assert.deepEqual(errors,[]);
 console.log('Passed calculator captions, English modes, 14 local translations, VTi/VTe/VT definitions, capnography, upward suction, Zeus screenshots and debug coverage.');
}finally{await browser.close();}
