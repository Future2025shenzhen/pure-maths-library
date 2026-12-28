const SESSION_KEY='pure-account-session-v1';
export function normalizeNickname(value){const n=String(value).normalize('NFKC').trim();if(!/^[A-Za-z0-9_\u4e00-\u9fff]{2,20}$/.test(n))throw Error('昵称须为2—20个中文、英文字母、数字或下划线');return n;}
export async function nicknameIdentity(value){const n=normalizeNickname(value).toLowerCase(),hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n));return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')+'@accounts.example.com';}
// Keep credentials accepted by the original site unchanged. For shorter
// passwords and inputs over bcrypt's byte limit, use one account-bound
// representation across signup, password authentication and password changes.
async function authPassword(email, password) {
 const length = [...password].length;
 if (length < 5) throw Error('密码至少需要 5 个字符');
 const encoder = new TextEncoder(), bytes = encoder.encode(password);
 if (length >= 12 && bytes.length <= 72) return password;
 const key = await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits']);
 const bits = await crypto.subtle.deriveBits({
  name:'PBKDF2', salt:encoder.encode('pure-practice/v1/'+email), iterations:600000, hash:'SHA-256'
 },key,256);
 return 'Pp1!'+btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function timedFetch(url, options, ms){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),ms);
 try{
   const response=await fetch(url,{...options,signal:controller.signal});
   let value;
   try{value=await response.json();}catch(e){if(controller.signal.aborted)throw e;}
   return {response,value};
 }finally{clearTimeout(timeout);}
}
async function getConfig(){
 for(const cache of ['no-cache','force-cache']){
   try{
     const {response,value}=await timedFetch('account-config.json',{cache},4500);
     if(response.ok && typeof value?.enabled==='boolean')return value;
   }catch{}
 }
 throw Error('无法读取网站的登录配置，请检查网络后重试。');
}
export class CloudAccount extends EventTarget{
 constructor(){super();this.enabled=false;this.session=null;this.profile=null;this.records=new Map();this.paper={value:null,version:0};this.status='local';this.queue=Promise.resolve();this.refreshing=null;this.loading=null;this.ready=this.init();}
 emit(name,detail={}){this.dispatchEvent(new CustomEvent(name,{detail}));}
 setStatus(value,message=''){this.status=value;this.emit('status',{value,message});}
 get user(){return this.profile;}
 get device(){return innerWidth<650?'mobile':innerWidth<1000?'tablet':'desktop';}
 readSession(){try{return JSON.parse(localStorage.getItem(SESSION_KEY));}catch{return null;}}
 storeSession(data){if(!data.access_token||!data.refresh_token)throw Error('登录服务未返回有效会话，请确认已关闭此昵称账户项目的邮件确认');this.session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600),user_id:data.user?.id||this.session?.user_id};try{localStorage.setItem(SESSION_KEY,JSON.stringify(this.session));}catch{throw Error('浏览器未允许保存登录会话，请启用网站存储后重试');}}
 // A tab can be showing the previous owner while another tab signs in.
 // Bind every pending authenticated operation to the owner that started it.
 assertOwner(id){
  if(!id || this.session?.user_id!==id || this.readSession()?.user_id!==id ||
     (this.profile && this.profile.id!==id))throw Error('登录状态已变化，请刷新后再试。');
 }
 clearSession(){
  const token=this.session?.refresh_token;
  this.session=null;this.profile=null;this.records.clear();this.paper={value:null,version:0};try{if(token&&this.readSession()?.refresh_token===token)localStorage.removeItem(SESSION_KEY);}catch{}this.setStatus('signed-out');this.emit('logout');}
 async init(){try{this.error=null;const c=await getConfig();if(!c.enabled)return;const url=new URL(c.supabaseUrl);if(url.protocol!=='https:')throw Error('账户服务必须使用HTTPS');if(!c.publishableKey||c.publishableKey.startsWith('sb_secret_'))throw Error('账户服务须配置公共publishable或anon密钥');if(c.publishableKey.split('.').length===3){try{const payload=JSON.parse(atob(c.publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(payload.role!=='anon')throw Error('请勿配置服务端私密密钥');}catch(e){throw Error('账户公共密钥格式不正确');}}this.config={url:url.origin,key:c.publishableKey};this.enabled=true;this.session=this.readSession();if(this.session?.refresh_token){try{await this.load();}catch(e){if(e.status===401)this.clearSession();else{this.error=e;this.setStatus('error',e.message);}}}else this.setStatus('signed-out');
 window.addEventListener('storage',e=>{if(e.key!==null&&e.key!==SESSION_KEY)return;const next=this.readSession();if(!next||next.user_id!==this.session?.user_id){this.session=null;this.profile=null;this.records.clear();this.paper={value:null,version:0};this.emit('account-switch');}else this.session=next;});
 window.addEventListener('online',()=>{if(this.session)this.reload().catch(e=>this.setStatus('error',e.message));});
 window.addEventListener('focus',()=>{if(this.session&&document.visibilityState==='visible')this.reload().catch(e=>this.setStatus('error',e.message));});
 this.heartbeat=setInterval(()=>{if(this.user&&document.visibilityState==='visible')this.activity('heartbeat',this.pageName()).catch(()=>{});},60000);
 }catch(e){this.error=e;this.setStatus('error',e.message);}}
 async request(path,{method='POST',body,authenticated=false,retried=false}={}){if(!this.enabled)throw Error('云端账户尚未启用');const owner=this.session?.user_id;
  if(authenticated){this.assertOwner(owner);await this.ensureToken();this.assertOwner(owner);}
  const headers={apikey:this.config.key,'Content-Type':'application/json'};if(authenticated)headers.Authorization='Bearer '+this.session.access_token;let r,value;try{
   ({response:r,value}=await timedFetch(this.config.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)},path.endsWith('/pp_snapshot')?9000:20000));
 }catch{const e=Error('网络连接失败，本次更改未确认同步，请稍后重试');e.network=true;throw e;}
  if(authenticated)this.assertOwner(owner);
  if(r.status===401&&authenticated&&!retried){await this.refresh();this.assertOwner(owner);return this.request(path,{method,body,authenticated,retried:true});}if(!r.ok){const e=Error(this.message(r.status,value));e.status=r.status;throw e;}return value;}
 message(status,value){if(status===409)return'另一设备已修改记录，已重新读取云端，请重试本次操作';if(status===401)return'登录已失效或昵称、密码不正确，请重新登录';if(status===403)return'没有访问权限';if(status===429)return'操作过于频繁，请稍后重试';if(value?.code==='invalid_credentials'||value?.error_code==='invalid_credentials')return'昵称或密码不正确';if(value?.code==='weak_password'||value?.error_code==='weak_password')return'密码强度不足，请使用更长的密码';if(value?.code==='user_already_exists')return'该昵称已被注册';if(value?.msg?.includes('Database error')||value?.message?.includes('Database error'))return'昵称已被使用，或账户服务尚未配置完成';if(value?.code?.startsWith('PT')&&value.message)return value.message;return'账户服务请求失败，请稍后重试或联系管理员';}
 async ensureToken(){if(!this.session?.refresh_token){const e=Error('请先登录');e.status=401;throw e;}if(this.session.expires_at*1000<Date.now()+60000)await this.refresh();}
 async refresh(){
  if(this.refreshing)return this.refreshing;
  const owner=this.session?.user_id, token=this.session?.refresh_token;
  this.assertOwner(owner);
  const run=async()=>{
   this.assertOwner(owner);
   const latest=this.readSession();
   if(latest.refresh_token!==token){this.session=latest;return;}
   let data;
   try {
    data=await this.request('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:token}});
   } catch(e) {
    this.assertOwner(owner);
    const stored=this.readSession();
    if(stored.refresh_token!==token){this.session=stored;return;}
    if(e.status===400||e.status===401){this.clearSession();e.status=401;}
    throw e;
   }
   this.assertOwner(owner);
   if(data.user?.id && data.user.id!==owner)throw Error('会话身份不一致，请重新登录。');
   const current=this.readSession();
   if(current.refresh_token===token)this.storeSession(data);
   else this.session=current;
  };
  this.refreshing=(navigator.locks?navigator.locks.request('pure-account-refresh',run):run())
    .finally(()=>{this.refreshing=null});
  return this.refreshing;
 }
 async rpc(name,body={}){return this.request('/rest/v1/rpc/'+name,{body,authenticated:true});}
 async load(){if(this.loading)return this.loading;this.loading=(async()=>{const owner=this.session?.user_id;
   const v=await this.rpc('pp_snapshot');
   this.assertOwner(owner);
   if(v?.profile?.id!==owner||!Array.isArray(v.records))throw Error('账户数据格式不正确');this.error=null;this.profile=v.profile;this.records=new Map(v.records.map(r=>[r.question_id,r]));this.paper=v.paper||{value:null,version:0};this.setStatus('synced');return v;})().finally(()=>this.loading=null);return this.loading;}
 async reload(){await this.queue.catch(()=>{});const before=JSON.stringify({records:[...this.records],paper:this.paper});await this.load();if(before!==JSON.stringify({records:[...this.records],paper:this.paper}))this.emit('records',{external:true});}
 async retryConnection(){
   await this.ready;
   if(!this.enabled){this.ready=this.init();await this.ready;}
   else if(this.session?.refresh_token)await this.load();
   if(!this.enabled)throw this.error||Error('账户服务尚未启用');
 }
 async requireUser(){await this.ready;if(this.error)throw this.error;if(this.enabled&&!this.user){const next=location.pathname.split('/').pop()+location.search+location.hash;location.replace('account.html?next='+encodeURIComponent(next));throw Error('请先登录');}}
 async signup(nickname,password){await this.ready;if(!this.enabled)throw Error('云端账户尚未启用');const nick=normalizeNickname(nickname);const email=await nicknameIdentity(nick);password=await authPassword(email,password);const v=await this.request('/auth/v1/signup',{body:{email,password,data:{nickname:nick}}});this.storeSession(v);await this.load();this.emit('login');}
 async signin(nickname,password,kind='nickname'){
  await this.ready;
  const previous=this.readSession()?.user_id;
  const alias=kind==='nickname'?null:await (await import('./login-name.js?v=1')).resolveName(kind,nickname);
  const email=alias?.identity || await nicknameIdentity(nickname);
  password=await authPassword(email,password);
  let session;
  try {session=await this.request('/auth/v1/token?grant_type=password',{body:{email,password}});}
  catch(e){if(alias&&(e.status===400||e.status===401))throw Error('登录名或密码不正确。');throw e;}
  if(previous!==this.readSession()?.user_id)throw Error('另一标签页已切换账户，请刷新后登录。');
  if(alias&&session.user?.id!==alias.id)throw Error('登录名已失效，请用昵称登录。');
  this.storeSession(session);await this.load();this.emit('login');
 }
 async signout(){
  const owner=this.session?.user_id;
  await this.queue.catch(()=>{});
  // Never revoke another user's session, even if the tab went stale.
  if(!owner || this.session?.user_id!==owner || this.readSession()?.user_id!==owner)return;
  this.session=this.readSession();
  const access=this.session?.access_token;
  if(access&&this.config){
    // Start revocation before navigation. The browser can complete this
    // request in the background, even if the local connection is slow.
    fetch(this.config.url+'/auth/v1/logout?scope=local',{method:'POST',keepalive:true,
      headers:{apikey:this.config.key,Authorization:'Bearer '+access}}).catch(()=>{});
  }
  this.clearSession();
 }
 async changePassword(current,password){const owner=this.user?.id;this.assertOwner(owner);const email=await nicknameIdentity(this.user.nickname);[current,password]=await Promise.all([authPassword(email,current),authPassword(email,password)]);const v=await this.request('/auth/v1/token?grant_type=password',{body:{email,password:current}});this.assertOwner(owner);if(v.user?.id!==owner)throw Error('账户身份不一致，请重新登录。');this.storeSession(v);await this.request('/auth/v1/user',{method:'PUT',authenticated:true,body:{password,current_password:current}});}
 getState(kind){const rows=[...this.records.values()].filter(r=>kind==='original'?r.question_id.includes('-C'):!r.question_id.includes('-C'));return{version:1,saved:rows.filter(r=>r.saved).map(r=>r.question_id),done:rows.filter(r=>r.done).map(r=>r.question_id)};}
 commitState(kind,next){const owner=this.user?.id;const desired={saved:new Set(next.saved),done:new Set(next.done)};const run=async()=>{this.assertOwner(owner);this.setStatus('syncing');const current=this.getState(kind),all=new Set([...current.saved,...current.done,...desired.saved,...desired.done]),changes=[];for(const id of all){const old=this.records.get(id)||{saved:false,done:false,version:0},saved=desired.saved.has(id),done=desired.done.has(id);if(saved!==old.saved||done!==old.done){const row={question_id:id,base_version:old.version};if(saved!==old.saved)row.saved=saved;if(done!==old.done)row.done=done;changes.push(row);}}if(!changes.length){this.setStatus('synced');return;}try{const updated=await this.rpc('pp_apply_records',{p_changes:changes});for(const r of updated)this.records.set(r.question_id,r);this.setStatus('synced');}catch(e){if(e.status===409)await this.load();this.setStatus('error',e.message);throw e;}};const promise=this.queue.then(run);this.queue=promise.catch(()=>{});return promise;}
 setPaper(value){const owner=this.user?.id;const run=async()=>{this.assertOwner(owner);this.setStatus('syncing');try{this.paper=await this.rpc('pp_save_paper',{p_paper:value,p_base_version:this.paper.version});this.setStatus('synced');}catch(e){if(e.status===409)await this.load();this.setStatus('error',e.message);throw e;}};const p=this.queue.then(run);this.queue=p.catch(()=>{});return p;}
 pageName(){return location.pathname.endsWith('past.html')?'past':location.pathname.endsWith('admin.html')?'admin':location.pathname.endsWith('account.html')?'account':(['saved','papers','books'].includes(location.hash.slice(1))?location.hash.slice(1):'original');}
 async activity(kind,page=this.pageName(),id=null){if(!this.enabled||!this.user)return;await this.rpc('pp_activity_ping',{p_kind:kind,p_page:page,p_question_id:id,p_device:this.device});}
 async adminUsers(search='',offset=0){return this.rpc('pp_admin_users',{p_search:search,p_offset:offset,p_limit:30});}
 async adminActivity(id){return this.rpc('pp_admin_activity',{p_user_id:id});}
}
export const account=new CloudAccount();
export async function mountAccountLink(){await account.ready;let a=document.querySelector('#cloud-account-link');if(!a){const header=document.querySelector('.topbar');if(!header)return;a=document.createElement('a');a.id='cloud-account-link';a.className='account-link';a.href='account.html';header.append(a);}const render=()=>{const labels={local:'本机模式','signed-out':'登录 / 注册',syncing:'正在同步',synced:'云端已同步',error:'同步待确认'};a.textContent=account.user?account.user.nickname+' · '+labels[account.status]:(account.enabled?'登录 / 注册':'账户（待启用）');a.title=account.enabled?'个人账户与云端记录':'云端账户尚未启用';document.body.classList.toggle('cloud-enabled',account.enabled);};render();account.addEventListener('status',render);account.addEventListener('account-switch',()=>location.replace('account.html'));account.addEventListener('logout',()=>{if(location.pathname.endsWith('/analysis.html'))location.replace('account.html?expired=1&next='+encodeURIComponent('analysis.html'+location.search));else if(!location.pathname.endsWith('account.html'))location.replace('account.html');});}
