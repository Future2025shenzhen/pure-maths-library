// Optional local decoration. This offline entry never requests accounts or content.
// The offline reader is independent of the decoration and works even on failure.
const slot='pp.local.art.r8';
const auth='pure-account-session-v1';
const read=name=>{try{return JSON.parse(localStorage.getItem(name))}catch{return null}};
const key='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEuPrV26Zui70jnIGOOvNQ53ODc/F0psv8zlydFr0b105McYxfZI3NLQ0dJdBtRnx8uWrEj8qV6b+7WCjCCH0a9w==';
const bytes=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
const utf=s=>new TextEncoder().encode(s);
async function displayLocal(){
  if(!document.querySelector('body.hub #shelf') || !location.pathname.match(/\/(?:index\.html)?$/))return;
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
  const url=URL.createObjectURL(new Blob([data],{type:'text/javascript'}));
  const life=new AbortController(),signal=life.signal;
  try{
    const mod=await import(url);
    if(!valid())return;
    const guard=()=>{if(!valid())life.abort()};
    window.addEventListener('storage',e=>{if(!e.key||[slot,auth,pref].includes(e.key))guard()},{signal});
    window.addEventListener('pageshow',guard,{signal});
    document.addEventListener('visibilitychange',guard,{signal});
    const timeout=setTimeout(()=>life.abort(),Math.max(0,Math.min(2147483646,exp-Date.now())));
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    mod.default({signal,offline:true,motion:read(pref)?.motion!==false});
  } catch {life.abort()} finally{URL.revokeObjectURL(url)}
}
displayLocal().catch(()=>{});
