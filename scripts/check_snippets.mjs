import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];
const href = 'airway.html#tube-depth';
const mark = 'wiki-snippet';
const paragraph = page => page.locator('article:has(#tube-depth) > .info-body > p').first();
const ready = async page => {
  await page.locator('html:not([data-preparing],[data-resuming])').waitFor();
  await page.evaluate(async()=>{await WikiLanguage.ready; await document.fonts.ready;});
};
async function open(phone=false) {
  const page = await browser.newPage({
    viewport:phone ? {width:360,height:740} : {width:1440,height:960},
    isMobile:phone,hasTouch:phone,offline:true,reducedMotion:'reduce'
  });
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(new URL('../docs/'+href,import.meta.url).href);
  await ready(page);
  return page;
}
async function select(el,offset) {
  await el.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  return el.evaluate((e,i)=>{
    const range = document.createRange();
    range.selectNodeContents(e);
    if (i!==undefined) {
      range.setStart(e.firstChild,i);
      range.setEnd(e.firstChild,i+3);
    }
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(range);
    const r = range.getClientRects()[0];
    return [r.x+r.width/2,r.y+r.height/2];
  },offset);
}
async function saved(page,expected) {
  await page.waitForFunction(({name,size})=>(CSS.highlights.get(name)?.size || 0)===size,{name:mark,size:expected.length});
  const ranges = await page.evaluate(name=>Array.from(CSS.highlights.get(name) || [],range=>[range.toString(),range.startOffset]),mark);
  assert.deepEqual(ranges,expected);
}

// Check each line against the saved range, including a repeated word
// within one paragraph and inline glossary text wrapped on a phone.
async function focused(page,minimumLines=1) {
  await page.locator('.guide-wipe').nth(minimumLines-1).waitFor();
  const result = await page.evaluate(name=>{
    const range = [...CSS.highlights.get(name)][0];
    const rect = range.getBoundingClientRect();
    const bar = document.querySelector(innerWidth<1200 ? '#secbar' : '.lesson-title-bar');
    const center = (innerHeight + bar.getBoundingClientRect().bottom)/2;
    const fragments = [...range.getClientRects()].filter(r=>r.width && r.height);
    const wipes = [...document.querySelectorAll('.guide-wipe')].map(el=>el.getBoundingClientRect());
    // Inline elements can report overlapping rectangles for the same words.
    const contains = (box,r)=>box.top<=r.top && box.bottom>=r.bottom && box.left<=r.left && box.right>=r.right;
    return {
      offset:Math.abs((rect.top+rect.bottom)/2-center),
      covered:fragments.every(r=>wipes.some(box=>contains(box,r))),
      exact:wipes.every(box=>{
        const line = fragments.filter(r=>contains(box,r));
        return line.length>0 && Math.abs(box.left-Math.min(...line.map(r=>r.left))+3)<1.5 &&
          Math.abs(box.right-Math.max(...line.map(r=>r.right))-3)<1.5;
      })
    };
  },mark);
  assert(result.offset<2,'Center the exact selection below the pinned heading');
  assert(result.covered && result.exact,'Highlight only the saved words on each line');
}

// The shell stays mounted. A saved jump must reveal even a folded path,
// without discarding another branch that the reader left open.
async function revealed(page) {
  await page.locator('.open-topics[aria-pressed=true]').waitFor();
  await page.waitForFunction(()=>{
    const link=document.querySelector('.library .skill-links a.on[href="#tube-depth"]');
    if (!link || link.closest('[inert]')) return false;
    const r=link.getBoundingClientRect();
    return r.height>0 && [r.top+2,r.bottom-2].every(y=>link.contains(document.elementFromPoint(r.left+r.width/2,y)));
  });
  assert(await page.locator('.saved-topics').isHidden());
}

async function finderPadding(page,minimumLines) {
  await page.locator('html.finder .snippet-boxes i').nth(minimumLines-1).waitFor();
  assert(await page.evaluate(name=>{
    const text = [...CSS.highlights.get(name)][0].getBoundingClientRect();
    const boxes = [...document.querySelectorAll('.snippet-boxes i')].map(el=>el.getBoundingClientRect());
    return Math.min(...boxes.map(b=>b.left))<=text.left-3.5 && Math.max(...boxes.map(b=>b.right))>=text.right+3.5 &&
      boxes[0].top<=text.top-2 && boxes.at(-1).bottom>=text.bottom+2 &&
      boxes.every((box,i)=>!i || box.top>=boxes[i-1].bottom+.9);
  },mark),'Finder boxes must pad the text and leave a clear gap between wrapped lines');
}

try {
  const p = await open();
  const text = paragraph(p);
  const save = p.locator('.snippet-save');
  const row = p.locator('.saved-topics .saved-row[data-snippet]');
  // The second occurrence of "the" must stay at the same offset.
  const offset = await text.evaluate(e=>e.firstChild.data.lastIndexOf('the'));
  assert.ok(offset>5);
  await p.mouse.click(...await select(text,offset),{button:'right'});
  await save.click();
  await saved(p,[['the',offset]]);
  const airway=p.locator('.library details:has(#page-airway)>summary');
  const other=p.locator('.library button[aria-controls="sections-breathing"]');
  await airway.click();
  await p.locator('.library details:has(#page-breathing)>summary').click();
  await other.click();
  // Reopening the same fragment must replay the effect, even without hashchange.
  for (let i=0;i<2;i++) {
    await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await p.locator('.open-bookmarks').click();
    await row.locator('a').click();
    await focused(p);
    await revealed(p);
    assert.equal(await other.getAttribute('aria-expanded'),'true');
    assert(await other.isVisible(),'A saved jump closed the other topic');
  }
  await p.reload();
  await ready(p);
  await saved(p,[['the',offset]]);
  await select(text,offset);
  await p.keyboard.press('Shift+F10');
  assert.equal(await save.textContent(),'Remove highlight');
  await p.keyboard.press('Enter');
  await saved(p,[]);

  // Select across an inline glossary term, navigate away and reopen the quote.
  const quote = await text.textContent();
  const point = await select(text);
  await p.mouse.click(...point,{button:'right'});
  await save.click();
  await saved(p,[[quote,0]]);
  await p.mouse.click(...point,{button:'right'});
  await save.waitFor();
  assert.equal(await save.textContent(),'Remove highlight');
  await save.click();
  await saved(p,[]);
  await p.mouse.click(...await select(text),{button:'right'});
  await save.click();
  await saved(p,[[quote,0]]);
  assert.equal(await text.locator('.gl').count(),1);
  for (const code of ['de','en-US']) {
    await p.locator('[data-language="'+code+'"]').evaluate(button=>button.click());
    await p.waitForFunction(id=>document.documentElement.lang===id,code);
    await saved(p,code==='de' ? [] : [[quote,0]]);
  }
  await p.locator('.shortcuts a[href="index.html"]').click();
  const homeClip = p.locator('.home-saved [data-snippet]');
  await homeClip.locator('.snippet-scissors').waitFor();
  assert.equal(await homeClip.locator('span').textContent(),quote);
  assert.equal(await homeClip.evaluate(el=>getComputedStyle(el,'::before').display),'none');
  await homeClip.click();
  await saved(p,[[quote,0]]);
  await focused(p);
  await p.locator('.shortcuts a[href="items.html"]').click();
  await p.locator('.page-items').waitFor();
  await saved(p,[]);
  await airway.click();
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('.open-bookmarks').click();
  assert(await row.locator('.snippet-scissors').isVisible());
  assert.match(await row.locator('a').getAttribute('aria-label'),/^Snippet/);
  await row.locator('a').click();
  await saved(p,[[quote,0]]);
  await p.locator('html:not([data-guide-turn])').waitFor();
  await focused(p);
  await revealed(p);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator('#nightBtn').click();
  await finderPadding(p,1);
  assert.equal(await text.evaluate((e,name)=>getComputedStyle(e,'::highlight('+name+')').color,mark),'rgb(255, 255, 255)');
  await p.locator('.open-bookmarks').click();
  await row.locator('.saved-remove').click();
  await saved(p,[]);
  await p.reload();
  await ready(p);
  await saved(p,[]);
  await p.close();

  const phone = await open(true);
  const narrow = paragraph(phone);
  await narrow.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true});
  await select(narrow);
  await phone.locator('.snippet-save').tap();
  await saved(phone,[[quote,0]]);
  await phone.evaluate(()=>document.documentElement.classList.add('finder'));
  await phone.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await phone.locator('#navBtn').tap();
  await phone.locator('.open-bookmarks').tap();
  await phone.locator('.saved-row[data-snippet] a').tap();
  await focused(phone,2);
  await finderPadding(phone,2);
  assert.equal(await phone.locator('.snippet-boxes').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  await phone.locator('#navBtn').tap();
  await revealed(phone);
  assert.deepEqual(errors,[]);
  console.log('Verified saved text, reload, keyboard removal, navigation, Finder outlines and touch selection.');
} finally {
  await browser.close();
}
