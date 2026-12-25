// The regular site never waits for an optional release. No role, local setting
// or URL can grant access. Only accept the server's row and a signed bundle.
const sessionKey = 'pure-account-session-v1';
function session() {
  try { return JSON.parse(localStorage.getItem(sessionKey)); } catch { return null; }
}
const raw = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const algorithm = {name:'ECDSA', namedCurve:'P-256'};
const releaseKeys = Object.freeze({
  r1: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhLrBVGGztkefg81z7jaTHJNDAQ4PwoR5szTXTnNo0qBapAu2vNprWbtObrdE70wtzYXYzr3xiZrN5vq6pHagCA==',
  r2: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEa7bM+gxky/sf7glp1v6klE+MjQ6AIpePgAPebft7JZ6ndB/6g/S79d0SmMJXFhEgd1Af/tiCmY6Tv1FmH9J09A==',
  r3: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE4PWLl41LVH1udb33jFSejjVCOFjR5CpKqq2Iq8d5JfFb1XeuBYrFo+7aMMLGgAAKkihdgDR+bx6WXS25II7efQ==',
  r4: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE4LEwqLMOE2QaBf/3S8g/gsR7EvMPYBGBldvjgQFGh9b7who7O4IJf/mIf8IA4fDzbRXWf9EhL0FZ8a7whgUnBQ==',
  r5: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQbY3Uf4udNHI/PJiUASO4UNWAj1InKYs5rW/hWZhnn0SsmlJoEIJvbpv1GmcYPbKgUcEwa9uAZVhr+UbaPfnzw==',
  r6: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE3dxi7Yq/AAB5/VUQYg50MdYvuL+1CuyIczNfDUrDjqKiUhFf2jguyEgInU/FPRkt98kKkPW5uHzlzBZJuaSXCA=='
});

async function optionalInterface() {
  const id = session()?.user_id;
  if(!id){await signedAppearance();return}
  if (!id || !crypto.subtle || !window.DecompressionStream) return;
  // Avoid even starting the account client on stand-alone tools for other users.
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ui-r1/'+id));
  const tag = Array.from(new Uint8Array(digest), n=>n.toString(16).padStart(2,'0')).join('');
  if(tag !== 'cf09ff94b198b708720fd90961d5504a307cd7a25529ad101e351aa5ce771e41'){
    try{sessionStorage.removeItem('pp.presentation.v6')}catch{}
    return;
  }
  const page = location.pathname.split('/').pop() || 'index.html';
  // Avoid flashing two competing start pages while restoring the session.
  let cover, timer;
  if(page==='index.html' && document.querySelector('#course-landing') && document.head){
    cover=document.createElement('style');
    cover.textContent='html:not(.pp-beta) body.course-home #course-landing{visibility:hidden}html:not(.pp-beta) body.course-home::after{content:"Pure Practice";position:fixed;inset:0;display:grid;place-items:center;color:var(--pp-ink);font:630 clamp(38px,10vw,80px)/1.1 system-ui;letter-spacing:-.055em;pointer-events:none}';
    document.head.append(cover);
    timer=setTimeout(()=>cover.remove(),2600);
  }
  try{
  const {account} = await import(page === 'index.html' ? './account-client.js?v=2' : './account-client.js');
  await account.ready;
  if(!session()){await signedAppearance();return}
  // Only a performance shortcut. The RLS policy makes the decision using auth.uid().
  if (account.user?.id !== id || account.user?.is_admin !== true) return;
  const life = new AbortController();
  const {signal} = life;
  const current = () => !signal.aborted && account.user?.id === id &&
    account.session?.user_id === id && session()?.user_id === id;
  let mounted = false;
  function end() {
    if(signal.aborted) return;
    life.abort();
    try{if(session()?.user_id!==id){for(const v of ['r4','r5','r6'])localStorage.removeItem('pp.local.art.'+v)}}catch{}
    if(!mounted) return;
    document.documentElement.classList.remove('pp-beta');
    // Prevent cached tabs from revealing a previous account's UI or notes.
    document.documentElement.style.visibility='hidden';
    location.replace('account.html');
  }
  for(const name of ['logout','account-switch']) account.addEventListener(name,end,{signal});
  const guard = () => { if(!current()) end(); };
  window.addEventListener('storage', e=>{if(e.key===null||e.key===sessionKey)guard();},{signal});
  window.addEventListener('pageshow',guard,{signal});
  document.addEventListener('visibilitychange',guard,{signal});
  if(!current()) return;
  const response = await fetch(account.config.url+'/rest/v1/pp_ui_channel?select=release,payload,signature&release=in.(r1,r2,r3,r4,r5,r6)&order=release.desc&limit=1',{
    headers:{apikey:account.config.key,Authorization:'Bearer '+account.session.access_token},
    signal, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'
  });
  if(!response.ok || !current()) return;
  const [item] = await response.json();
  try{for(const v of ['r4','r5','r6'])if(item?.release!==v)localStorage.removeItem('pp.local.art.'+v)}catch{}
  if(item?.release!=='r6'){try{sessionStorage.removeItem('pp.presentation.v6')}catch{}}
  if(!item?.payload || item.payload.length > 500000 || !Object.hasOwn(releaseKeys,item.release)) return;
  const verificationKey = releaseKeys[item.release];
  const key = await crypto.subtle.importKey('spki',raw(verificationKey),algorithm,false,['verify']);
  const bytes = raw(item.payload);
  if(!await crypto.subtle.verify({name:'ECDSA', hash:'SHA-256'},key,raw(item.signature),bytes)) return;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const source = await new Response(stream).text();
  if(!current()) return;
  const url = URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try {
    const mod = await import(url);
    if (!current()) return;
    mounted = true;
    await mod.default({account,signal,page});
  } finally { URL.revokeObjectURL(url); }
  } finally { if(cover){clearTimeout(timer);cover.remove()} }
}
optionalInterface().catch(()=>{ /* No access or unavailable: keep the standard interface. */ });

// One navigation of presentation continuity after an opted-in user's own
// sign-out. Only a signed stylesheet can cross this boundary, never JS,
// profile fields or a token. No network, persistent flag or URL override.
async function signedAppearance(){
  const home=/\/(?:index\.html)?$/.test(location.pathname);
  if(!home&&!location.pathname.endsWith('/account.html'))return;
  const name='pp.presentation.v6';
  const value=sessionStorage.getItem(name);
  if(!value)return;
  sessionStorage.removeItem(name);
  if(value.length>19000||session()||!crypto.subtle)return;
  const {css,signature,at}=JSON.parse(value);
  const valid=()=>Number.isSafeInteger(at)&&Date.now()>=at&&Date.now()-at<43200000&&!session();
  if(!valid()||typeof css!=='string'||typeof signature!=='string')return;
  const key=await crypto.subtle.importKey('spki',raw(releaseKeys.r6),algorithm,false,['verify']);
  const data=new TextEncoder().encode('presentation/v6\n'+css);
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,raw(signature),data)||!valid())return;
  if(home){
    // The original top-level sign-in form is the only credential UI.
    // Carry the stylesheet exactly once, in this tab, never in the URL.
    sessionStorage.setItem(name,value);
    location.replace(location.hash==='#subjects'?'account.html?next=index.html%23subjects':'account.html');
    return;
  }
  const style=document.createElement('style');
  style.textContent=css;
  document.head.append(style);
  const stop=()=>{style.remove();window.removeEventListener('storage',changed)};
  const changed=e=>{if(e.key===sessionKey||e.key===null)stop()};
  window.addEventListener('storage',changed);
  window.addEventListener('pagehide',stop,{once:true});
}

