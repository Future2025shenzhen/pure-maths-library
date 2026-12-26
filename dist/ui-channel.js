// The public release is a same-origin static module, pinned with this build.
// No access to private UI channels or admin privileges is needed to render it.
import activate from './ui-release-r15.js';

const page=location.pathname.split('/').pop()||'index.html';
const sessionKey='pure-account-session-v1';
const read=key=>{
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
};
const owner=()=>read(sessionKey)?.user_id || null;
const id=owner();
const opening=window.ppFirstPaint;
const life=new AbortController();
const {signal}=life;
let account=null, mounted=false;
function leave(){
  if(signal.aborted)return;
  life.abort();
  opening?.clear?.();
  try{
    sessionStorage.removeItem('pp.navigation.v8');
    sessionStorage.removeItem('pp.presentation.v8');
    if(id && !owner())localStorage.removeItem('pp.local.art.r8');
  }catch{}
  if(!mounted)return;
  document.documentElement.style.visibility='hidden';
  location.replace('account.html');
}
const matches=()=>owner()===id && (!id ||
  (account?.session?.user_id===id && account.user?.id===id));
function guard(){
  if(owner()!==id || (mounted && !matches()))leave();
}
window.addEventListener('storage',e=>{
  if(e.key===null || e.key===sessionKey)guard();
},{signal});
window.addEventListener('pageshow',guard,{signal});
document.addEventListener('visibilitychange',guard,{signal});

async function start(){
  if(id){
    if(page!=='account.html' && read('pp.interface.r1:'+id)?.enabled===false)return;
    // Share the existing page's client and wait for its verified profile before
    // attaching account state. Never grant privileges from local storage.
    ({account}=await import(page==='index.html'?'./account-client.js?v=2':'./account-client.js'));
    for(const name of ['logout','account-switch'])account.addEventListener(name,leave,{signal});
    await account.ready;
  }
  if(signal.aborted || !matches())return;
  // A slow connection may already have revealed the standard view. Do not
  // replace an interactive page while someone is typing or answering a paper.
  if(opening && !document.documentElement.hasAttribute('data-pp-opening') &&
     document.querySelector('dialog[open],#desk:not([hidden]),input:focus,textarea:focus,[contenteditable]:focus'))return;
  mounted=true;
  await activate({account,signal,page});
}
start().catch(()=>console.warn('Interface unavailable')).finally(()=>opening?.finish());
