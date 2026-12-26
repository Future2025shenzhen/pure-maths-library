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
  r6: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE3dxi7Yq/AAB5/VUQYg50MdYvuL+1CuyIczNfDUrDjqKiUhFf2jguyEgInU/FPRkt98kKkPW5uHzlzBZJuaSXCA==',
  r7: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE8fJIdsFlNEmFcGwQr3hv/ceFnzdkXTFPskxZRzQWPoupDW46ThyrRqbM7nqAzK7sfuRV+YB53BgtP0QBF/qiEw==',
  r8: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAETjN2jXKqTCt0hHrdNSW/WkK0pJZ53z20uPeCD50dpsxEdTaUXCPFKznrh/QGG7UuhGUs3Mj2ehGRqnyo6dvcOg==',
  r9: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEN8FEsswF6ppEsBonLfC5Lmb5hbWZ4WqgjWgeqTCRXe7nisYGVrQ51z9K9WhDgbm22USyFZFLVSwPBaiPg+K/3A==',
  r10: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEdShRRE2SSMtMbuhtPkc5uV9e7lCQPOxsHXpv4CCYan2y8NgAtjaLlDu3kEz1PDf4feOfI0ItGw8HAff7sP1SBA==',
  r11: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAES3zxBC2KwfLPM0cIItqio8k/qM+WNTL2bpdfdLdWJeRfDUUKgr/M7njqaixZqcBYeziG3oe2wRignKjlVtZQZA==',
  r12: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEiOWuH+TsLraq02ZrbxSyVfc3gDT01BClJxMmRtHfIWOjm7uxiymlXkpDsI3GH/rg2cKbItzg6lOXjgWKDvQUKQ==',
  r13: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEE6UgQ2STcXHnrD4D2ZJbKoqoxhzE6/ciPlQihirl20qceS2joMmjfY/wDZK+isNeXONnc0Tft9FdhVasB7OXWA==',
  r14: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEwyxIq8ZeDrHtkSS/NUzMSnDT2Vq39YhgKSPTPWBSSi6WGHeWFLMSF5FqiH8K/SF2Ij56D79hm7EzdbvnBwmXvw==',
  r15: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEgKTR22/CTwMW4Zxl/bFOt0pfgDoysql1ggv9DHLBXalD/L1NSGi84tVyyEqVC3rVKFeN1rN0ixul9O66MBqqkQ=='
});

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const opening=window.ppFirstPaint;
let waiting=false;
function explainDelay(){
  if(waiting||!document.body||!opening||!session()?.user_id)return;
  waiting=true;
  opening.retry?.();
  const wrap=document.createElement('div');
  wrap.setAttribute('role','status');wrap.setAttribute('data-pp-retry','');
  wrap.style.cssText='visibility:visible;position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px;text-align:center;color:var(--pp-ink,#232325);background:var(--pp-bg,white);font:16px/1.5 system-ui';
  const detail=document.createElement('p');
  detail.textContent='连接暂时中断，请重试。';
  const retry=document.createElement('button');
  retry.type='button';retry.textContent='重新连接';
  retry.style.cssText='font:inherit;border:0;padding:12px 24px;border-radius:24px;color:var(--pp-bg,white);background:var(--pp-ink,#232325)';
  retry.onclick=()=>location.reload();
  const basic=document.createElement('button');
  basic.type='button';basic.textContent='打开基础界面';
  basic.style.cssText='font:inherit;color:inherit;padding:10px;background:none;border:none';
  basic.onclick=()=>{wrap.remove();opening.finish()};
  wrap.append(detail,retry,basic);document.body.append(wrap);
  retry.focus({preventScroll:true});
}

async function optionalInterface() {
  const id=session()?.user_id;
  if(!id){await signedAppearance();return}
  if(!crypto.subtle||!window.DecompressionStream)return;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ui-r1/'+id));
  const tag=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(tag!=='cf09ff94b198b708720fd90961d5504a307cd7a25529ad101e351aa5ce771e41'){
    try{sessionStorage.removeItem('pp.navigation.v8');sessionStorage.removeItem('pp.presentation.v8')}catch{}
    return;
  }
  const page=location.pathname.split('/').pop()||'index.html';
  let optedIn=true;
  try{optedIn=JSON.parse(localStorage.getItem('pp.interface.r1:'+id))?.enabled!==false}catch{}
  if(!optedIn&&page!=='account.html')return;
  const {account} = await import(page === 'index.html' ? './account-client.js?v=2' : './account-client.js');
  opening?.claimed();
  const life=new AbortController(),signal=life.signal;
  const same=()=>!signal.aborted&&session()?.user_id===id&&account.session?.user_id===id;
  const current=()=>same()&&account.user?.id===id&&account.user?.is_admin===true;
  let mounted=false;
  function end(){
    if(signal.aborted)return;
    life.abort();
    try{if(session()?.user_id!==id)for(const v of ['r4','r5','r6','r7','r8'])localStorage.removeItem('pp.local.art.'+v)}catch{}
    opening?.clear?.();
    if(!mounted)return;
    document.documentElement.classList.remove('pp-beta');
    document.documentElement.style.visibility='hidden';
    location.replace('account.html');
  }
  for(const name of ['logout','account-switch'])account.addEventListener(name,end,{signal});
  const guard=()=>{if(session()?.user_id!==id||(mounted&&!current()))end()};
  window.addEventListener('storage',e=>{if(e.key===null||e.key===sessionKey)guard()},{signal});
  window.addEventListener('pageshow',guard,{signal});
  document.addEventListener('visibilitychange',guard,{signal});
  // Overlap the release request with the profile snapshot only for a current
  // session. The response is never mounted before the verified profile arrives.
  async function request(token,legacy=false){
    if(!same()||!token||!account.config)return null;
    const network=new AbortController();
    const cancel=()=>network.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const expiry=setTimeout(cancel,6500);
    try{
      // Compare only equal-width versions. Retain the preceding signed release as fallback.
      const releases=page==='index.html'?'r1,r2,r3,r4,r5,r6,r7,r8,r9':'r1,r2,r3,r4,r5,r6,r7,r8';
      const selection=legacy?'in.('+releases+')&order=release.desc':'in.(r10,r11,r12,r13,r14,r15)&order=release.desc';
      const response=await fetch(account.config.url+'/rest/v1/pp_ui_channel?select=release,payload,signature&release='+selection+'&limit=1',{
        headers:{apikey:account.config.key,Authorization:'Bearer '+token},
        signal:network.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
      });
      if(!response.ok)return null;
      const items=await response.json();
      if(!legacy&&Array.isArray(items)&&!items.length&&same())return request(token,true);
      return Array.isArray(items)?items:null;
    }catch{return null}finally{clearTimeout(expiry);signal.removeEventListener('abort',cancel)}
  }
  let settled=false;
  const ready=Promise.resolve(account.ready).then(()=>{settled=true});
  for(const ms of [12,25,55,110,200,350,500]){
    if(settled||signal.aborted||account.config)break;
    await Promise.race([ready,delay(ms)]);
  }
  const initial=account.session;
  const early=!settled&&!account.user&&account.config&&same()&&initial.expires_at*1000>Date.now()+60000;
  const ahead=early?request(initial.access_token):null;
  let stall;
  try{
    await Promise.race([ready,new Promise(resolve=>{stall=setTimeout(resolve,26000)})]);
    if(!settled){if(optedIn&&!signal.aborted&&session()?.user_id===id)explainDelay();return}
  }finally{clearTimeout(stall)}
  if(!session()){await signedAppearance();return}
  if(!current()){
    if(!signal.aborted&&session()?.user_id===id&&account.error&&optedIn)explainDelay();
    return;
  }
  let rows=ahead?await ahead:null;
  if(!current())return;
  if(!rows||initial?.access_token!==account.session.access_token)rows=await request(account.session.access_token);
  if(!rows&&!ahead&&current()){
    await delay(160);
    if(current())rows=await request(account.session.access_token);
  }
  if(!current())return;
  if(!rows){if(optedIn)explainDelay();return}
  const [item]=rows;
  if(item?.release==='r9'&&page!=='index.html')return;
  // The session storage protocol and signed offline renderer are shared with r8.
  const sharedRelease=(item?.release==='r9'||item?.release==='r10'||item?.release==='r11'||item?.release==='r12'||item?.release==='r13'||item?.release==='r14'||item?.release==='r15')?'r8':item?.release;
  try{for(const v of ['r4','r5','r6','r7','r8'])if(sharedRelease!==v)localStorage.removeItem('pp.local.art.'+v)}catch{}
  if(sharedRelease!=='r8'){try{sessionStorage.removeItem('pp.presentation.v8')}catch{}}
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

}
optionalInterface().catch(()=>{}).finally(()=>{if(!waiting)opening?.finish()});

// A short-lived presentation in the opted-in tab after sign-out. Only a signed stylesheet can cross this boundary, never JS,
// profile fields or a token. No network, persistent flag or URL override.
async function signedAppearance(){
  const signin=location.pathname.endsWith('/account.html');
  const name='pp.presentation.v8';
  const value=sessionStorage.getItem(name);
  if(!value)return;
  sessionStorage.removeItem(name);
  if(value.length>51000||session()||!crypto.subtle)return;
  const {css,signature,at,edition}=JSON.parse(value);
  const valid=()=>Number.isSafeInteger(at)&&Date.now()>=at&&Date.now()-at<43200000&&!session();
  if(!valid()||typeof css!=='string'||typeof signature!=='string')return;
  const key=await crypto.subtle.importKey('spki',raw(edition===10?releaseKeys.r10:releaseKeys.r8),algorithm,false,['verify']);
  const data=new TextEncoder().encode('presentation/v8\n'+css);
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,raw(signature),data)||!valid())return;
  // Keep the original sign-in page and local allowlist of return URLs.
  sessionStorage.setItem(name,value);
  if(!signin){
    const deep=/\/(?:past|analysis)\.html$/.test(location.pathname);
    const next=deep?location.pathname.split('/').pop()+location.search:'index.html#subjects';
    waiting=true;
    location.replace('account.html?next='+encodeURIComponent(next));
    return;
  }
  const style=document.createElement('style');
  style.textContent=css;
  document.head.append(style);
  const stop=()=>{style.remove();window.removeEventListener('storage',changed)};
  const changed=e=>{
    if((e.type==='pageshow'||e.key===sessionKey||e.key===null)&&session()){
      sessionStorage.removeItem(name);
      stop();location.replace('index.html#subjects');
    }
  };
  window.addEventListener('storage',changed);
  window.addEventListener('pageshow',changed);
  window.addEventListener('pagehide',e=>{if(!e.persisted)stop()});
}

