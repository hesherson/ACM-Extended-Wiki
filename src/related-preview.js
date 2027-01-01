// Read only the linked paragraph from the local guide catalog. Never
// navigate, play a video or request the destination's media on hover.
(() => {
  const main=document.getElementById('mainContent');
  let link, timer, peek, last, article;
  function hide() {
    clearTimeout(timer);
    if(peek) peek.remove();
    if (link?.getAttribute('aria-describedby')==='relatedPeek') link.removeAttribute('aria-describedby');
    peek=link=null;
  }
  function show(file,anchor) {
    const record=window.WikiGuides?.[file];
    if(!record || !link || !link.isConnected || document.querySelector('dialog[open]'))return;
    if(file!==last) {
      const template=document.createElement('template');
      template.innerHTML=record.html;
      article=template.content;
      last=file;
    }
    const dest=article.getElementById(anchor);
    const block=dest?.closest('.item-entry,.drug,.gitem,.sec');
    if(!block)return;
    const heading=dest.matches('h2,h3,h4') ? dest : block.querySelector('h2,h3,.dn,.gt');
    if(!heading)return;
    const copy=block.querySelectorAll('p,dd,li,.med-use,.gd');
    const point=[...copy].find(el=> (dest.contains(el) || (dest.compareDocumentPosition(el)&4)) &&
      !el.closest('.source-note,details,.item-actions,.gear-set,.procedure-facts dt,[data-extra-stats],figure,.table-value') && WikiField.ruleVisible(el.closest('[data-rule-on],[data-rule-off],[data-no-profile]')||el) &&
      !el.querySelector('img:not(.clinical-icon),video,button,ol,ul') && el.textContent.trim().length>16 && el.textContent.length<220);
    if (!point) return;
    const sample=document.createElement('div');
    sample.append(heading.cloneNode(true),point.cloneNode(true));
    sample.querySelectorAll('.map-mark,.step-seek,button,svg').forEach(el=>el.remove());
    WikiLanguage.preview(sample);
    peek=document.createElement('aside');
    peek.className='related-peek';
    peek.id='relatedPeek';
    peek.translate=false;
    peek.setAttribute('role','tooltip');
    const title=document.createElement('strong');
    title.textContent=sample.firstChild.textContent.trim();
    peek.append(title,sample.lastChild.textContent.trim());
    document.body.append(peek);
    if(!link.hasAttribute('aria-describedby'))link.setAttribute('aria-describedby','relatedPeek');
    const r=link.getBoundingClientRect();
    const x=Math.max(10,Math.min(innerWidth-peek.offsetWidth-18,r.left));
    const y=r.bottom+10+peek.offsetHeight<=innerHeight-10?r.bottom+10:r.top-peek.offsetHeight-10;
    if (y<0) {hide();return;}
    peek.style.left=x+'px';
    peek.style.top=y+'px';
  }
  function queue(e) {
    if (e.type==='pointerover' && e.pointerType!=='mouse')return;
    const hit=e.target.closest('a[href*="#"]');
    if (!hit || hit===link || !hit.closest('.sec p,.sec li,.sec dd,.sec td') ||
        hit.closest('.map-mark,.lesson-tail,.source-note,.stats-sqf,.gl,.shot-view,nav,.profile-rules,.g-link,figure,.gear-set'))return;
    const match=hit.getAttribute('href').match(/^([\w-]+\.html)?#([\w-]+)$/);
    if(!match || match[1]==='glossary.html')return;
    hide();
    link=hit;
    timer=setTimeout(()=>show(match[1]||view.slug+'.html',match[2]),390);
  }
  listen(main,'pointerover',queue);
  listen(main,'focusin',e=>{if(e.target.matches(':focus-visible'))queue(e);});
  for(const event of ['pointerout','focusout']) listen(main,event,e=>{
    if(link?.contains(e.target) && !link.contains(e.relatedTarget)) hide();
  });
  listen(document,'keydown',e=>{if(e.key==='Escape')hide();});
  listen(document,'pointerdown',hide);
  listen(window,'wiki-language-change',hide);
  listen(window,'resize',hide);
  listen(window,'scroll',()=>{
    // Scrolling a link into reach can dispatch the final scroll event
    // just after pointerover. Keep its pending preview under the pointer.
    if (peek || !link?.matches(':hover')) hide();
  },{capture:true,passive:true});
  viewCleanup(hide);
})();
