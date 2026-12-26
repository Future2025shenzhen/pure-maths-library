// Optional local decoration. This local display helper never requests accounts or content.
// The offline reader is independent of the decoration and works even on failure.
const slot='pp.local.art.r8';
const auth='pure-account-session-v1';
const read=name=>{try{return JSON.parse(localStorage.getItem(name))}catch{return null}};
const key='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEuPrV26Zui70jnIGOOvNQ53ODc/F0psv8zlydFr0b105McYxfZI3NLQ0dJdBtRnx8uWrEj8qV6b+7WCjCCH0a9w==';
const bytes=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
const utf=s=>new TextEncoder().encode(s);
async function displayLocal(){
  const shelf=document.querySelector('body.hub #shelf');
  const launch=shelf&&/\/(?:index\.html)?$/.test(location.pathname);
  if(!shelf&&!/\/(?:admin|notes-setup|research|design|igcse-audit|igcse-reader)\.html$/.test(location.pathname))return;
  const asset=localStorage.getItem(slot),session=read(auth);
  if(!asset||asset.length>72000||!session?.access_token||!session.user_id||!crypto.subtle)return;
  const uid=session.user_id,exp=Number(session.expires_at)*1000;
  const pref='pp.interface.r1:'+uid;
  const valid=()=>{
    const s=read(auth);
    return s?.user_id===uid&&s.access_token===session.access_token&&Date.now()<exp&&read(pref)?.enabled!==false&&localStorage.getItem(slot)===asset;
  };
  if(!valid())return;
  const digest=await crypto.subtle.digest('SHA-256',utf('ui-r1/'+uid));
  if(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')!=='cf09ff94b198b708720fd90961d5504a307cd7a25529ad101e351aa5ce771e41')return;
  const {iv,body,signature}=JSON.parse(asset);
  const material=await crypto.subtle.importKey('raw',utf(session.access_token),'HKDF',false,['deriveKey']);
  const secret=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:bytes(iv),info:utf(slot)},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:utf(uid)},secret,bytes(body));
  const verify=await crypto.subtle.importKey('spki',bytes(key),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verify,bytes(signature),data)||!valid())return;
  const url=launch?URL.createObjectURL(new Blob([data],{type:'text/javascript'})):null;
  const life=new AbortController(),signal=life.signal;
  try{
    const mod=url?await import(url):null;
    if(!valid())return;
    const guard=()=>{if(!valid())life.abort()};
    window.addEventListener('storage',e=>{if(!e.key||[slot,auth,pref].includes(e.key))guard()},{signal});
    window.addEventListener('pageshow',guard,{signal});
    document.addEventListener('visibilitychange',guard,{signal});
    const timeout=setTimeout(()=>life.abort(),Math.max(0,Math.min(2147483646,exp-Date.now())));
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    // A stylesheet only, while the original verified session is still active.
    const style=document.createElement('style');
    style.textContent=`
@media screen {
  html:root:root{--pp-blue:#344254;--pp-tint:#e7edf4;--pp-ink:#1b1e24;--pp-muted:#586574;--pp-line:#dfe4eb;--pp-paper:white;--pp-bg:white;--pp-soft:#f2f4f7;
    --ink:var(--pp-ink);--text:var(--pp-ink);--bg:var(--pp-bg);--muted:var(--pp-muted);--line:var(--pp-line);--soft:var(--pp-soft);--hover:#364353;
    --silver:linear-gradient(173deg,#ffffff80,transparent 45%,#ffffff42),linear-gradient(111deg,#bcc6d2,#f8fafc 31%,#c6cdd6 54%,#edf1f6 81%,#c1cbd7);
    --rim:0 0 0 .7px #657a9438,0 7px 24px -9px #31455d24;
    --silver-font:-apple-system,BlinkMacSystemFont,"Helvetica Neue","PingFang SC",system-ui,sans-serif}
  html[data-pp-theme=dark]:root:root{--pp-blue:#d6e0ed;--pp-ink:#f4f5f8;--pp-paper:#202227;--pp-muted:#b7bfcb;--pp-bg:#151518;--pp-line:#39434e;--pp-soft:#2b3038}
  html body,html body:has(.account-main){font-family:var(--silver-font);background:linear-gradient(161deg,var(--pp-soft),transparent 365px),var(--pp-bg);color:var(--pp-ink)}
  html body>header,html body>header.topbar,html body.archive-page :is(header,.controls,details){background:var(--pp-paper);border-color:var(--line);box-shadow:0 1px var(--line)}
  html body>header a,html body .brand,html body.archive-page :is(header,.controls) :is(button,a){color:var(--pp-blue);font-family:var(--silver-font)}
  html body>header>a:first-child:not(.reader-back){font-weight:640;letter-spacing:-.04em;font-size:20px}
  html body h1{font-family:var(--silver-font);letter-spacing:-.04em;font-weight:650}
  html body :is(.panel,.result,.account-panel),html body.hub #shelf article{
    color:var(--pp-ink);background:var(--pp-paper);border-radius:20px;border:0;box-shadow:var(--rim)}
  html body.hub #shelf article{padding:16px 18px;margin:15px 0;overflow:hidden}
  html body.hub #shelf article h2{font-size:17px;margin:0}
  html body :is(.pill,.stat){background:var(--pp-soft);border-radius:12px}
  html body :is(p,.stat span,.result small,.result .notes,.filters label),html body.archive-page :is(#page,#zoom,#message:not(.error),details){color:var(--pp-muted)}
  html body :is(.filters input,.filters select,#more),html body.archive-page :is(.controls,header) button{
    color:var(--pp-ink);border-radius:18px;border-color:var(--line);background:var(--pp-soft)}
  html body.hub #shelf [data-action=remove]{background:var(--pp-soft);color:var(--pp-ink)}
  html body.hub #shelf :is([data-action=save],[data-action=read]),html body.archive-page header button.active,html body #more,html body.hub #install{
    background:var(--silver);color:#202731;border:0;box-shadow:inset 0 1px #fff,inset 0 -1px #fffa,0 0 0 .7px #65779066,0 4px 9px -3px #34455633;font-weight:560;min-width:72px}
  html body.archive-page #viewport{background:var(--pp-soft);scrollbar-color:var(--pp-muted) transparent}
}
`;
    document.head.append(style);
    signal.addEventListener('abort',()=>style.remove(),{once:true});
    if(mod)mod.default({signal,offline:true,motion:read(pref)?.motion!==false});
  } catch {life.abort()} finally{if(url)URL.revokeObjectURL(url)}
}
displayLocal().catch(()=>{});
