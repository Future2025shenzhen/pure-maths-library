import './pp-shell.js?v=3';
import './pp-home.js?v=5';
import activate from './ui-release-r15.js?v=3';

// The cover and subject links already work without scripts. Only pass a
// verified profile to enhancements, never block navigation on account sync.
const sessionKey='pure-account-session-v1';
function owner(){
  try{return JSON.parse(localStorage.getItem(sessionKey))?.user_id||null}
  catch{return null}
}
const id=owner();
const life=new AbortController();
function guard(){
  if(owner()===id||life.signal.aborted)return;
  life.abort();
  location.reload();
}
window.addEventListener('storage',guard);
window.addEventListener('pageshow',guard);
async function profile(){
  if(!id || !navigator.onLine)return null;
  const {account}=await import('./account-client.js?v=2');
  account.addEventListener('logout',guard);
  account.addEventListener('account-switch',guard);
  await account.ready;
  return owner()===id && account.session?.user_id===id && account.user?.id===id ? account : null;
}
async function boot(){
  // Local display choices can be applied immediately. Only history needs a verified user.
  guard();
  if(life.signal.aborted)return;
  await activate({account:null,appearanceOwner:id,resolveAccount:()=>profile().catch(()=>null),
    signal:life.signal,page:'index.html'});
  const landing=document.getElementById('course-landing');
  if(life.signal.aborted||!landing.querySelector('.nb-start')||!landing.querySelector('#nb-subjects .nb-subject'))return;
  if(!document.documentElement.matches('.nb-front,.nb-directory'))return;
  landing.setAttribute('data-live-home','');
  window.ppAttachDiamond?.();
  document.getElementById('launch')?.remove();
  window.dispatchEvent(new Event('resize'));
}
boot().catch(()=>console.warn('Using built-in home links'));
