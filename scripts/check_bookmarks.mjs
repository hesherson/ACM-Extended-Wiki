import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const guide = 'airway.html', section = guide+'#endotracheal-tube-checks', leaf = guide+'#tube-depth';

async function open(phone) {
  const page = await browser.newPage({
    viewport:phone ? {width:320,height:640} : {width:1440,height:1000},
    offline:true, hasTouch:phone, isMobile:phone, reducedMotion:'reduce'
  });
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>errors.push(e.message));
  const url = new URL('../docs/'+leaf,import.meta.url);
  if (phone) url.searchParams.set('wiki-language','ar');
  await page.goto(url.href);
  await page.locator(phone?'html[lang=ar]:not([data-preparing])':'html:not([data-preparing])').waitFor();
  await page.evaluate(async()=>{ await WikiLanguage.ready; await document.fonts.ready; });
  return page;
}

async function entries(page, expected) {
  const links = page.locator('.saved-topics .saved-row a');
  const paths = await links.evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
  assert.deepEqual(paths.sort(),[...expected].sort(),'Each bookmark must appear exactly once');
  assert.equal(await page.locator('.open-bookmarks small').textContent(),String(expected.length || ''));
}

// Use the hosted login path and an empty test account without contacting Discord.
async function signedOut(phone) {
  const page = await browser.newPage({
    viewport:phone ? {width:360,height:640} : {width:1366,height:768},
    hasTouch:phone,isMobile:phone,reducedMotion:'reduce',serviceWorkers:'block'
  });
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin==='https://wiki.test') return route.fulfill({path:resolve(import.meta.dirname,'../docs',url.pathname.slice(1))});
    if (url.hostname.endsWith('.supabase.co') && url.pathname==='/auth/v1/settings')
      return route.fulfill({json:{external:{discord:true}},headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey'}});
    return route.abort();
  });
  await page.addInitScript(()=>{
    const append = HTMLHeadElement.prototype.append;
    HTMLHeadElement.prototype.append = function(...nodes) {
      const script = nodes[0];
      if (script instanceof HTMLScriptElement && script.src.endsWith('/supabase.js')) return script.onload();
      return append.apply(this,nodes);
    };
    window.supabase = {createClient:()=>({auth:{
      async getSession(){return {data:{session:null}};},
      onAuthStateChange(cb){window.signedOutReady = cb;}
    },from:()=>({
      select(){return this;},eq(){return this;},async maybeSingle(){return {data:null};}
    })})};
  });
  await page.goto('https://wiki.test/'+leaf);
  await page.locator('html:not([data-preparing])').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const topics = page.locator('.topic-bar .library-switch .open-topics');
  const bookmarks = page.locator('.topic-bar .library-switch .open-bookmarks');
  const save = page.locator('.sec-head [data-bookmark="'+section+'"]');
  const login = page.locator('.discord-login');
  const preview = page.locator('.bookmark-preview');
  assert.equal(await topics.getAttribute('aria-pressed'),'true');
  if (phone) await save.tap();
  else await bookmarks.click();
  await page.waitForFunction(()=>window.signedOutReady);
  await login.waitFor();
  assert.equal(await bookmarks.getAttribute('aria-pressed'),'true');
  assert.equal(await topics.getAttribute('aria-pressed'),'false');
  if (phone) await page.locator('.requested-save').waitFor();
  assert.equal(await save.getAttribute('aria-pressed'),'false');
  const first = page.locator('.saved-empty');
  assert(await preview.isVisible());
  assert(await first.isHidden(),'Show only the sign in prompt while signed out');
  assert(await preview.evaluate(el=>el.inert && el.childElementCount>0 && getComputedStyle(el).pointerEvents==='none'),
    'Sample bookmarks must be inert');
  assert(await bookmarks.evaluate(button=>{
    const track = button.parentElement;
    const indicator = getComputedStyle(track,'::before');
    const left = track.getBoundingClientRect().left+track.clientLeft+parseFloat(indicator.left)+new DOMMatrix(indicator.transform).e;
    const bounds = button.getBoundingClientRect();
    return Math.abs(bounds.left-left)<1 && Math.abs(bounds.width-parseFloat(indicator.width))<1;
  }), 'The slider must line up with the selected button');
  assert.match(await login.locator('img').getAttribute('src'),/discord-symbol\.svg$/);
  await login.locator('img').evaluate(img=>img.decode());
  assert(await login.locator('img').isVisible());
  for (const el of [topics,bookmarks,login,page.locator('.bookmark-sync [role=status]')]) {
    assert(await el.evaluate(node=>{
      const rect = node.getBoundingClientRect();
      return rect.width>0 && rect.height>0 && rect.left>=0 && rect.right<=innerWidth &&
        rect.top>=0 && rect.bottom<=innerHeight && node.scrollWidth<=node.clientWidth+1 &&
        node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    }), 'The library controls and login must fit without clipping or overlap');
  }
  await topics.click();
  assert.equal(await bookmarks.getAttribute('aria-pressed'),'false');
  const tree = page.locator('.side .library');
  assert(await tree.isVisible());
  const treeState = ()=>tree.evaluate(el=>[el.scrollTop,...Array.from(el.querySelectorAll('details'),d=>d.open)]);
  const before = await treeState();
  await bookmarks.click();
  await page.evaluate(()=>window.signedOutReady('SIGNED_IN',{user:{id:'fixture',app_metadata:{provider:'discord'}}}));
  await first.waitFor();
  assert.equal(await first.textContent(),'Go make your first bookmark!');
  const sync = page.locator('.bookmark-sync');
  const symbol = sync.locator('[role=status] img[alt="Discord"]');
  await symbol.evaluate(img=>img.decode());
  assert(await symbol.isVisible());
  assert.equal(await sync.locator('[role=status]').textContent(),'Synced');
  assert(await sync.evaluate(el=>{
    const r = el.getBoundingClientRect(), status = el.firstElementChild.getBoundingClientRect();
    const button = el.lastElementChild.getBoundingClientRect();
    const prompt = el.parentElement.querySelector('.saved-empty').getBoundingClientRect();
    return status.left>r.left && status.right<button.left && r.right-button.right<10 &&
      prompt.top>=r.bottom && prompt.top-r.bottom<12 && prompt.bottom<=innerHeight;
  }),'Discord status and sign out align right above the first bookmark prompt');
  if (phone) await first.tap();
  else await first.click();
  assert(await tree.isVisible());
  assert.equal(await topics.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await treeState(),before,'Returning to Topics preserves the expanded branches and scroll');
  await page.close();
}

const triple = async el=>{
  await el.evaluate(a=>a.scrollIntoView({block:'center',behavior:'instant'}));
  await el.click({clickCount:3});
};

// Returning to Topics must restore earlier branches at full height. A
// bookmark farther down the tree must be measured below those branches.
async function followBookmarks() {
  const page = await open(false);
  await page.setViewportSize({width:1440,height:700});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const links = ['physics.html#pendulum','fluids.html#calcium-delivery',leaf];
  await page.evaluate(links=>{
    localStorage.setItem('acm.saved.1:'+new URL('.',location.href).pathname,
      JSON.stringify(links.map(href=>({href,label:href}))));
  },links);
  await page.reload();
  await page.waitForSelector('html:not([data-preparing])');
  for (const href of links) {
    await page.locator('.open-bookmarks').click();
    await page.locator('.saved-row a[href="'+href+'"]').click();
    const hash = new URL(href,page.url()).hash;
    await page.waitForFunction(hash=>location.hash===hash && !document.documentElement.hasAttribute('data-guide-turn'),hash);
    const row=page.locator('.library .skill-links a.on[href="'+hash+'"]');
    await row.waitFor();
    assert(await row.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
    }),'The exact bookmark must clear the pinned rows and footer at '+href);
  }
  for (const href of links) {
    const link=page.locator('.library .skill-links a[href$="'+new URL(href,page.url()).hash+'"]');
    assert(await link.isVisible(),'Keep the other saved paths open');
  }
  await page.close();
}

try {
  await followBookmarks();
  const p = await open(false);
  const step = p.locator('#sections-airway .skill-links a[href="#tube-depth"]');
  const skill = p.locator('#jump-airway-endotracheal-tube-checks');
  const title = p.locator('#page-airway');
  const topic = p.locator('.library details:has(#page-airway)>summary');
  const breathing = p.locator('.library details:has(#page-breathing)>summary');
  const dialog = p.locator('.saved-topics');
  const filter = dialog.locator('.saved-filter');
  const save = p.locator('.sec-head [data-bookmark="'+section+'"]');

  await triple(step);
  await entries(p,[leaf]);
  for (const row of [topic,title,skill,p.locator('#sbList [data-a="endotracheal-tube-checks"]')]) {
    assert.equal(await row.getAttribute('data-pin'),'inside');
    assert.equal(await row.locator('>.tree-pin svg').evaluate(el=>getComputedStyle(el).fill),'none');
  }
  for (const row of [step,p.locator('#sbList a[href="#tube-depth"]')]) {
    assert.equal(await row.getAttribute('data-pin'),'exact');
    assert.notEqual(await row.locator('>.tree-pin svg').evaluate(el=>getComputedStyle(el).fill),'none');
  }
  await triple(step);
  await entries(p,[]);
  assert.equal(await p.locator('.tree-pin').count(),0);
  await triple(step);
  await triple(skill);
  assert.equal(await save.getAttribute('aria-pressed'),'true');
  await save.click();
  await entries(p,[leaf]);
  assert.equal(await skill.getAttribute('data-pin'),'inside','Keep the child when clearing its parent');
  await save.click();
  await triple(title);
  await triple(breathing);
  await p.reload();
  await p.locator('html:not([data-preparing],[data-resuming])').waitFor();
  await entries(p,[leaf,section,guide,'breathing.html']);
  for (const row of [title,skill,step,breathing]) assert.equal(await row.getAttribute('data-pin'),'exact');
  assert.equal(await topic.getAttribute('data-pin'),'inside');

  await p.locator('#nightBtn').click();
  assert.equal(await save.evaluate(btn=>getComputedStyle(btn.parentElement.querySelector('h2,h3')).color),'rgb(255, 255, 255)');
  await p.locator('.open-bookmarks').click();
  assert(await p.locator('.side .library').isHidden(),'Bookmarks replace the topic tree');
  await p.locator('.open-topics').click();
  assert(await p.locator('.side .library').isVisible());
  await p.locator('.open-bookmarks').click();
  assert(await dialog.locator('.saved-empty').isHidden());
  assert.deepEqual(await filter.locator('option').allTextContents(),['All topics','Airway','Breathing']);
  await filter.selectOption({label:'Breathing'});
  const visible = dialog.locator('.saved-row:visible');
  assert.equal(await visible.count(),1);
  assert.equal(await visible.locator('a').getAttribute('href'),'breathing.html');
  await visible.locator('.saved-remove').click();
  assert(await filter.isHidden());
  assert.equal(await visible.count(),3,'Removing the last entry in a filter reveals the remaining topics');
  for (let i=0; i<3; i++) await visible.first().locator('.saved-remove').click();
  await entries(p,[]);
  assert(await dialog.locator('.saved-empty').isVisible());
  await dialog.locator('.saved-empty').click();
  assert(await p.locator('.open-topics').evaluate(el=>el===document.activeElement));
  assert.equal(await p.locator('.tree-pin').count(),0);
  await p.goto(new URL('../docs/menu.html#acme-functions',import.meta.url).href);
  const numbered = p.locator('.sec-head:has(#acme-functions)');
  await numbered.locator('.reader-save').click();
  assert.equal(await numbered.locator('h2').evaluate(h=>getComputedStyle(h).color),'rgb(255, 255, 255)',
    'Section numbers must not interrupt Finder highlighting');
  await p.close();

  const phone = await open(true);
  const button = phone.locator('.sec-head [data-bookmark="'+section+'"]');
  assert.equal(await phone.locator('html').getAttribute('lang'),'ar');
  assert(await button.evaluate(el=>{
    const b=el.getBoundingClientRect(), h=el.parentElement.querySelector('h2,h3').getBoundingClientRect();
    return b.width>=44 && b.height>=44 && b.left>=0 && b.right<=innerWidth && (b.right<=h.left || b.left>=h.right);
  }),'A narrow Arabic heading must leave room for its bookmark');
  await button.tap();
  await phone.locator('#navBtn').tap();
  const mobileStep = phone.locator('#sections-airway .skill-links a[href="#tube-depth"]');
  await mobileStep.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const session = await phone.context().newCDPSession(phone);
  for (const saved of [true,false]) {
    const box = await mobileStep.boundingBox();
    const touchPoints = [{x:box.x+box.width/2,y:box.y+box.height/2}];
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
    await phone.waitForFunction(on=>document.querySelectorAll('.saved-row').length===(on?2:1),saved);
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await entries(phone,saved?[section,leaf]:[section]);
    assert.equal(await phone.locator('#navBtn').getAttribute('aria-expanded'),'true','A hold must leave the drawer open');
    assert.equal(await mobileStep.getAttribute('data-pin'),saved?'exact':null);
  }
  await phone.locator('.open-bookmarks').tap();
  const panel = phone.locator('.saved-topics[open]');
  assert.equal(await panel.evaluate(el=>getComputedStyle(el).direction),'rtl');
  assert.match(await panel.locator('h2').innerText(),/\p{Script=Arabic}/u);
  assert.match(await panel.locator('.saved-row a').innerText(),/\p{Script=Arabic}/u);
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth));
  await phone.close();
  await signedOut(false);
  await signedOut(true);
  assert.deepEqual(errors,[]);
  console.log('Bookmark gestures, parent markers, persistence, filters, Arabic drawer and signed out preview passed.');
} finally {await browser.close();}
