// Exercise the browser client against an in memory auth service. This test
// never requests a real session or touches the production database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const source = readFileSync(new URL('../src/bookmark-sync.js',import.meta.url),'utf8');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
const errors = [];

async function open({configured=true, enabled=true, required=false, returning=false, selection=null}={}) {
  const p = await browser.newPage();
  p.setDefaultTimeout(3500);
  p.on('pageerror',e=>errors.push(e.message));
  const endpoint = 'https://localtest.supabase.co';
  const requests = [];
  await p.route('**/*',route=>{
    const href = route.request().url();
    if (href.startsWith('http://localhost/')) return route.fulfill({contentType:'text/html',body:'<section hidden></section>'});
    requests.push(href);
    if (href === endpoint+'/auth/v1/settings') return route.fulfill({json:{external:{discord:enabled}}});
    return route.abort();
  });
  await p.goto('http://localhost/wiki/index.html'+(returning?'?code=pkce-return':''));
  await p.evaluate(({returning,selection})=>{
    const token = id=>({user:{id,app_metadata:{provider:'discord'}}});
    if (returning) sessionStorage.setItem('acm.discord.localtest.supabase.co.return','index.html');
    if (selection) sessionStorage.setItem('acm.discord.localtest.supabase.co.selection',JSON.stringify(selection));
    window.rows = [{href:'local.html',label:'On this device'}];
    window.state = {
      opened:0, library:structuredClone(rows), tables:{}, token, sdk:0,
      async settle() {
        for(let i=0;i<3;i++) await new Promise(resolve=>setTimeout(resolve,0));
      }
    };
    window.supabase = {createClient:(url,key,options)=>{
      state.sdk++; state.options = options;
      return {
        auth:{
          async getSession(){return {data:{session:null}};},
          async exchangeCodeForSession(code){state.code = code; return {data:{session:token('A')}};},
          async signInWithOAuth(args){state.oauth = args;return {};},
          async signOut(){return {};},
          onAuthStateChange(cb){state.event = cb;}
        },
        from(table) {
          if (table !== 'wiki_bookmarks') throw Error(table);
          const where = {};
          let patch, insert;
          return {
            select(){ return this; },
            insert(row){ patch = row; insert = true; return this; },
            update(row){ patch = row; return this; },
            eq(col,value){ where[col] = value; return this; },
            async maybeSingle(){
              const id = where.user_id || patch?.user_id;
              const row = state.tables[id];
              if (state.fail) return {error:{code:'500'}};
              if (!patch) return {data:structuredClone(row) || null};
              if (insert && row) return {error:{code:'23505'}};
              if (!insert && where.revision !== row?.revision) return {data:null};
              state.tables[id] = structuredClone(patch);
              return {data:{revision:patch.revision}};
            }
          };
        }
      };
    }};
    document.head.append = script=>{
      if (script.integrity.startsWith('sha384-') && script.crossOrigin === 'anonymous') script.onload();
      else script.onerror();
    };
  },{returning,selection});
  const config = configured ? {url:endpoint,publishableKey:'sb_publishable_fixture',requireSignIn:required} : {};
  const code = source.replace(/const config = \{.*?\};/,'const config = '+JSON.stringify(config)+';');
  await p.evaluate(code+'\nwindow.sync = wikiBookmarkSync({container:document.querySelector("section"),'+
    'get:()=>rows, replace:list=>{window.rows=list;},getDevice:()=>structuredClone(state.library),'+
    'pages:new Set(["index.html","local.html","menu.html","guide.html"]),open:()=>{state.opened++},t:s=>s});');
  await p.evaluate(()=>sync.opened());
  return {p,requests};
}

try {
  for (const configured of [false,true]) {
    const {p,requests}=await open({configured,enabled:false});
    assert.equal(requests.length,configured?1:0);
    assert.deepEqual(await p.evaluate(()=>[sync.account(),sync.canEdit(),sync.changed(),state.sdk]),[false,true,false,0]);
    assert.equal(await p.locator('section').isVisible(),false);
    await p.close();
  }
  const {p:login}=await open({required:true});
  assert.deepEqual(await login.evaluate(()=>[sync.canEdit(),state.opened,state.options.auth.flowType]),[false,1,'pkce']);
  const selection = {href:'menu.html#topic',label:'My first bookmark'};
  assert.equal(await login.evaluate(item=>sync.canEdit(item),selection),false);
  assert.equal(await login.locator('.requested-save').textContent(),selection.label);
  await login.getByText('Sign in with Discord').click();
  assert.deepEqual(await login.evaluate(()=>JSON.parse(sessionStorage.getItem('acm.discord.localtest.supabase.co.selection'))),selection);
  assert.deepEqual(await login.evaluate(()=>state.oauth),{provider:'discord',options:{redirectTo:'http://localhost/wiki/index.html'}});
  await login.close();
  const {p:redirected} = await open({required:true,returning:true,selection});
  await redirected.waitForFunction(()=>state.tables.A?.items.length===1);
  assert.deepEqual(await redirected.evaluate(()=>state.tables.A.items),[selection]);
  assert.equal(await redirected.evaluate(()=>sessionStorage.getItem('acm.discord.localtest.supabase.co.selection')),null);
  await redirected.close();

  const {p}=await open({returning:true,required:true});
  const status = p.getByRole('status');
  assert.deepEqual(await p.evaluate(()=>[state.code,location.search,sync.account(),sync.canEdit(),rows]),['pkce-return','',true,true,[]]);
  await p.getByText('Import device bookmarks').click();
  assert.deepEqual(await p.evaluate(()=>state.tables.A.items),[{href:'local.html',label:'On this device'}]);
  // A second device adds a guide while this device replaces the old bookmark
  // with a highlight. The conflict must retain both additions and the deletion.
  assert.equal(await p.evaluate(()=>{
    state.tables.A.items.push({href:'guide.html',label:'Guide'});
    state.tables.A.revision = crypto.randomUUID();
    rows = [{href:'menu.html#topic',label:'Excerpt',snippet:{
      id:crypto.randomUUID(),language:'en',scope:'topic',start:4,prefix:'',suffix:'',text:'Excerpt'
    }}];
    return sync.changed();
  }),true);
  assert.deepEqual(await p.evaluate(()=>state.tables.A.items.map(row=>row.label)),['Guide','Excerpt']);
  assert.equal(await status.textContent(),'Synced');
  await p.evaluate(()=>{ state.fail=true;rows.reverse();sync.changed(); });
  assert.equal(await status.textContent(),'Sync failed');
  await p.evaluate(()=>{ state.fail=false; });
  await p.getByText('Retry').click();
  assert.deepEqual(await p.evaluate(()=>state.tables.A.items.map(row=>row.label)),['Excerpt','Guide']);
  await p.evaluate(async()=>{
    state.tables.B={revision:crypto.randomUUID(),items:[{href:'javascript:alert(1)',label:'Unsafe'}]};
    state.event('SIGNED_IN',state.token('B'));
    await state.settle();
  });
  assert.deepEqual(await p.evaluate(()=>[rows,sync.canEdit()]),[[],false]);
  assert.equal(await status.textContent(),'Sync failed');
  await p.getByText('Sign out').click();
  assert.deepEqual(await p.evaluate(()=>[sync.account(),rows]),[false,[{href:'local.html',label:'On this device'}]]);
  assert.deepEqual(errors,[]);
  console.log('Bookmark sync passed. Device fallback, Discord PKCE, opt in import, concurrent edits, retry, account isolation, URL checks and sign out.');
} finally {
  await browser.close();
}
