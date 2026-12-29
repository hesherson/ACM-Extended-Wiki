/* Load only the selected dictionary, from the wiki itself. Script tags also
   work when readers open the offline copy directly from disk. */
window.WikiPacks = (() => {
  const versions = /*LANGUAGES*/{};
  const cache = new Map(), pending = new Map(), abbreviations = new Map();
  const key = 'acmWikiLanguage';
  const english = code => code === 'en-US' || code === 'en-GB';
  const valid = code => english(code) || Object.hasOwn(versions,code);
  const requested = new URLSearchParams(location.search).get('wiki-language');
  function saved(){
    try {return localStorage.getItem(key);} catch {return null;}
  }
  function remember(code){
    try {localStorage.setItem(key,code);} catch {}
  }
  const previous = saved();
  const initial = valid(requested) ? requested : valid(previous) ? previous : 'en-US';
  function load(code){
    if (english(code)) return Promise.resolve({});
    if (!valid(code)) return Promise.resolve(null);
    if (cache.has(code)) return Promise.resolve(cache.get(code));
    if (pending.has(code)) return pending.get(code);
    const request = new Promise(resolve=>{
      const element=document.createElement('script');
      const finish=()=>{
        pending.delete(code);
        element.remove();
        resolve(cache.get(code) || null);
      };
      element.onload=element.onerror=finish;
      element.src='locales/'+code+'.js?v='+versions[code];
      document.head.append(element);
    });
    pending.set(code,request);
    return request;
  }
  function install(code,data,vocabulary){
    if(!valid(code))return;
    cache.set(code,data);
    abbreviations.set(code,vocabulary);
  }
  return {key,initial,load,install,abbreviations,remember,saved,valid,english};
})();
window.WikiPacks.load(window.WikiPacks.initial);
