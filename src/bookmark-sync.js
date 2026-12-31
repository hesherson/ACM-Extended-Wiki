// Only public project configuration belongs here. See SUPABASE.md.
function wikiBookmarkSync({container, get, replace, getDevice, pages, open, t}) {
  const config = {url:'https://nfonchrbeeiktepahpdy.supabase.co', publishableKey:'sb_publishable_Cyke5iO4RoAVsJYQrhzk9Q_cLS_8GdN', requireSignIn:true};
  const {url, publishableKey, requireSignIn} = config;
  const device = {canEdit:()=>true, changed:()=>false, account:()=>false, opened() {}};
  container.hidden = true;
  if (location.protocol === 'file:' || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
      !/^sb_publishable_[\w-]+$/.test(publishableKey)) return device;

  const key = 'acm.discord.'+new URL(url).hostname;
  const callback = new URL('index.html',location.href);
  const here = new URL(location.href);
  const table = 'wiki_bookmarks';
  const id = row => row.snippet ? 'snippet:'+row.snippet.id : (row.topic ? 'topic:' : '')+row.href;
  const unique = list => [...new Map(list.map(row=>[id(row),row])).values()];
  const deviceRows = () => getDevice().filter(valid);
  function valid(row) {
    if (typeof row?.label !== 'string' || typeof row.href !== 'string' ||
        !/^[\w-]+\.html(?:#[\w-]+)?$/.test(row.href) || !pages.has(row.href.split('#')[0])) return false;
    const s = row.snippet;
    return (!row.topic || row.topic === true) && (!s || (
      !row.topic && /^[\da-f-]{36}$/i.test(s.id) && Number.isSafeInteger(s.start) && s.start >= 0 &&
      ['language','scope','text','prefix','suffix'].every(k=>typeof s[k] === 'string')
    ));
  }
  // Preserve deletions on either device and additions on both. A local reorder
  // changes the order of shared entries only when the user really moved them.
  function reconcile(before, local, remote) {
    const base = new Set(before.map(id)), mine = new Set(local.map(id)), theirs = new Set(remote.map(id));
    const kept = row => !base.has(id(row)) || (mine.has(id(row)) && theirs.has(id(row)));
    const order = list => list.filter(row=>base.has(id(row)) && kept(row)).map(id).join('|');
    const moved = order(before) !== order(local);
    return unique((moved ? local.concat(remote) : remote.concat(local)).filter(kept));
  }

  let client, connecting, account, failure, requested, signingIn = false;
  function dismissed() { requested = null; }
  const status = document.createElement('span');
  status.setAttribute('role','status');
  function action(label, fn) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(label);
    button.addEventListener('click',fn);
    return button;
  }
  // Unmodified white symbol from Discord's official brand assets.
  function discordLogo(width) {
    const logo = document.createElement('img');
    logo.src = 'img/discord-symbol.svg';
    logo.alt = '';
    logo.width = width;
    logo.height = width * .75;
    return logo;
  }
  function paint() {
    const a = account;
    container.hidden = !client && !failure && !requireSignIn;
    container.toggleAttribute('data-locked',!a && requireSignIn);
    container.toggleAttribute('data-loading',!!a && !a.loaded);
    status.textContent = failure ? t('Sync failed') :
      a ? t(a.dirty || !a.loaded ? 'Syncing' : 'Synced') : '';
    container.replaceChildren(status);
    if (failure) container.append(action('Retry',opened));
    if (!a) {
      if ((client || requireSignIn) && !failure) {
        status.textContent = t('Save topics and highlights across devices.');
        const button = action('Sign in with Discord',signIn);
        button.className = 'discord-login';
        button.disabled = signingIn;
        button.prepend(discordLogo(24));
        container.append(button);
        if (requested) {
          const target = document.createElement('span');
          target.className = 'requested-save';
          target.textContent = requested.label;
          container.append(target);
        }
      }
      return;
    }
    const logo = discordLogo(16);
    logo.alt = 'Discord';
    status.prepend(logo);
    if (a.loaded && !a.dirty && deviceRows().some(row=>!a.items.some(other=>id(other) === id(row)))) {
      const importButton = action('Import device bookmarks',()=>{
        replace(unique(deviceRows().concat(get())));
        changed();
      });
      importButton.className = 'bookmark-import';
      container.append(importButton);
    }
    if (!a.dirty) container.append(action('Sign out',async()=>{
      const {error} = await client.auth.signOut({scope:'local'});
      if (error) {failure = true; paint();}
      else setAccount(null);
    }));
  }
  async function signIn() {
    if (signingIn) return;
    if (!client) {
      await opened();
      if (!client || account || signingIn) return;
    }
    signingIn = true;
    paint();
    try {
      // Carry only the one selection that prompted this sign in. Existing
      // device saves are imported only by the explicit import button.
      if (requested) sessionStorage.setItem(key+'.selection',JSON.stringify(requested));
      else sessionStorage.removeItem(key+'.selection');
      const path = location.pathname.split('/').pop() || 'index.html';
      sessionStorage.setItem(key+'.return',path+location.hash);
      const {error} = await client.auth.signInWithOAuth({provider:'discord',options:{redirectTo:callback.href}});
      if (error) throw error;
    } catch {
      signingIn = false;
      failure = true;
      paint();
    }
  }

  // Each task belongs to exactly one session. Ignore a late network response if
  // sign out or an account switch has invalidated the original task.
  async function read(a) {
    const {data,error} = await client.from(table).select('items,revision').eq('user_id',a.id).maybeSingle();
    if (error || (data && (!Array.isArray(data.items) || !data.items.every(valid)))) throw new Error('Read failed');
    return data || {items:[],revision:null};
  }
  async function run(a) {
    if (!a || a !== account || a.busy) return;
    a.busy = true;
    failure = false;
    paint();
    try {
      // Read on opening the panel, switching tabs or retrying a failed write.
      if (!a.dirty) {
        const remote = await read(a);
        if (a !== account) return;
        if (!a.dirty && (!a.loaded || a.revision !== remote.revision)) {
          Object.assign(a,remote,{loaded:true});
          const add = a.selection && !a.items.some(row=>id(row) === id(a.selection));
          replace(add ? a.items.concat(a.selection) : a.items.slice());
          if (add) a.dirty = true;
          delete a.selection;
        }
      }
      let conflicts = 0;
      while (a === account && a.dirty) {
        const items = get().slice(), revision = crypto.randomUUID();
        const write = a.revision
          ? client.from(table).update({items,revision}).eq('user_id',a.id).eq('revision',a.revision)
          : client.from(table).insert({items,revision,user_id:a.id});
        const {data,error} = await write.select('revision').maybeSingle();
        if (a !== account) return;
        if (error && error.code !== '23505') throw error;
        if (data?.revision === revision) {
          Object.assign(a,{revision,items,dirty:JSON.stringify(items)!==JSON.stringify(get())});
          continue;
        }
        if (++conflicts > 3) throw new Error('Concurrent changes');
        const remote = await read(a);
        if (a !== account) return;
        const merged = reconcile(a.items,get(),remote.items);
        Object.assign(a,remote);
        replace(merged);
      }
    } catch {
      if (a === account) failure = true;
    } finally {
      a.busy = false;
      if (a === account) paint();
    }
  }
  function changed() {
    if (!account) return requireSignIn;
    account.dirty = true;
    run(account);
    return true;
  }
  function setAccount(session,selection) {
    const user = session?.user;
    const owner = user?.app_metadata?.provider === 'discord' && user.id;
    if (owner && account?.id === owner) return;
    if (owner || account) {
      account = owner ? {id:owner, items:[], selection} : null;
      requested = null;
      replace(owner ? [] : deviceRows());
    }
    failure = false;
    paint();
    if (account) return run(account);
  }

  function loadClient() {
    return new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      script.integrity = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  async function connect() {
    // A configured database can precede Discord provider setup by many days.
    // Keep the entire optional login surface hidden until the provider is on.
    const response = await fetch(url+'/auth/v1/settings',{headers:{apikey:publishableKey},referrerPolicy:'no-referrer'});
    if (!response.ok) throw new Error('Auth settings unavailable');
    if ((await response.json()).external?.discord !== true) {
      if (requireSignIn) throw new Error('Discord unavailable');
      return;
    }
    await loadClient();
    const sdk = window.supabase.createClient(url,publishableKey,{auth:{
      flowType:'pkce', storageKey:key, detectSessionInUrl:false,
      // The wiki never calls the Discord API. Keep its tokens out of storage.
      storage:{
        getItem:k=>localStorage.getItem(k),
        removeItem:k=>localStorage.removeItem(k),
        setItem(k,v) {
          if (k === key) {
            const session = JSON.parse(v);
            delete session.provider_token;
            delete session.provider_refresh_token;
            v = JSON.stringify(session);
          }
          localStorage.setItem(k,v);
        }
      }
    }});
    const code = here.searchParams.get('code');
    const returning = here.pathname === callback.pathname && code && sessionStorage.getItem(key+'.return');
    const {data,error} = returning
      ? await sdk.auth.exchangeCodeForSession(code,here.searchParams.has('sb_flow_id') ?
        {flowId:here.searchParams.get('sb_flow_id')} : undefined)
      : await sdk.auth.getSession();
    if (error) {
      // A failed exchange must allow a new sign in with a fresh verifier.
      if (!returning) throw error;
      sessionStorage.removeItem(key+'.return');
    }
    client = sdk;
    let selection;
    if (returning) {
      try {
        const item = JSON.parse(sessionStorage.getItem(key+'.selection'));
        if (valid(item)) selection = item;
      } catch { /* The original page can still be reopened. */ }
      sessionStorage.removeItem(key+'.selection');
    }
    const ready = setAccount(data.session,selection);
    if (error) { open(); failure = true; paint(); }
    sdk.auth.onAuthStateChange((event,session)=>{
      // Supabase holds its session lock during this callback.
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') setTimeout(()=>setAccount(session),0);
    });
    if (returning && data.session) {
      sessionStorage.removeItem(key+'.return');
      if (selection) await ready;
      if (!account || failure) { open(); return; }
      if (/^[\w-]+\.html(?:#[\w-]+)?$/.test(returning) && pages.has(returning.split('#')[0]) &&
          returning !== 'index.html') location.replace(new URL(returning,callback));
      else open();
    }
  }
  function opened() {
    if (client) {
      if (account) return run(account);
      failure = false;
      paint();
      return;
    }
    if (connecting) return connecting;
    failure = false;
    paint();
    connecting = connect().catch(()=>{
      failure = requireSignIn || !!here.searchParams.get('code');
      paint();
    }).finally(()=>{connecting = null;});
    return connecting;
  }
  function canEdit(item) {
    if (account ? account.loaded : !requireSignIn) return true;
    if (!account) {
      requested = valid(item) ? item : null;
      paint();
    }
    open();
    return false;
  }
  window.addEventListener('wiki-language-change',paint);
  window.addEventListener('online',()=>run(account));
  window.addEventListener('beforeunload',event=>{
    if (account?.dirty) { event.preventDefault(); event.returnValue = true; }
  });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) run(account); });
  try {
    if (here.pathname === callback.pathname && here.searchParams.has('error') && sessionStorage.getItem(key+'.return')) {
      sessionStorage.removeItem(key+'.return');
      sessionStorage.removeItem(key+'.selection');
      history.replaceState(history.state,'',callback);
      queueMicrotask(()=>{open();opened();});
    } else if (here.pathname === callback.pathname && here.searchParams.has('code') && sessionStorage.getItem(key+'.return')) {
      history.replaceState(history.state,'',callback);
      opened();
    } else if (localStorage.getItem(key)) opened();
  } catch { /* Keep reading available when storage is disabled. */ }
  return {canEdit, changed, account:()=>!!account, opened, dismissed};
}
