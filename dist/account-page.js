
import {account,normalizeNickname,nicknameIdentity} from './account-client.js?v=3';
import {ownNames,bindName,unbindName} from './login-name.js?v=1';
const field={
 nickname:['昵称','text','注册时的昵称'],
 phone:['手机号','tel','大陆手机号或带区号的号码'],
 email:['邮箱','email','邮箱地址']
};
function loginChoices(){
 const input=main.querySelector('#nickname'),caption=main.querySelector('#login-caption'),note=main.querySelector('#login-note');
 const methods=[...main.querySelectorAll('[data-kind]')];
 for(const button of methods)button.onclick=()=>{
   const kind=button.dataset.kind;
   for(const option of methods)option.setAttribute('aria-pressed',String(option===button));
   const [label,type,placeholder]=field[kind];
   input.type=type;input.maxLength=kind==='nickname'?20:254;input.placeholder=placeholder;
   caption.textContent=label;input.dataset.kind=kind;input.value='';
   note.textContent=kind==='nickname'?'忘记密码请联系管理员。':'使用本机已绑定的'+label+'和原账户密码。新设备请先用昵称登录。';
   message('',false);input.focus();
 };
}
function mountNames(){
 const panel=document.getElementById('login-names'),owner=account.user.id;
 const status=panel.querySelector('[role=status]');
 function render(){
  let names=[];
  try{names=ownNames(owner)}catch(e){status.textContent=e.message}
  for(const form of panel.querySelectorAll('form')){
   const kind=form.dataset.name,alias=names.find(row=>row.kind===kind);
   form.querySelector('output').textContent=alias?.hint||'未绑定';
   form.querySelector('[type=submit]').textContent=alias?'更换':'绑定';
   form.querySelector('[type=button]').hidden=!alias;
   form.reset();
  }
 }
 for(const form of panel.querySelectorAll('form')){
  const kind=form.dataset.name,label=field[kind][0];
  form.onsubmit=async e=>{
   e.preventDefault();
   const b=form.querySelector('[type=submit]');b.disabled=true;
   try{
    if(owner!==account.user?.id)throw Error('请重新登录。');
    const identity=await nicknameIdentity(account.user.nickname);
    await bindName(account,kind,form.querySelector('input').value,identity);
    status.textContent='已绑定'+label+'，下次可在本机选择「'+label+'」登录。';
    render();
   }catch(e){status.textContent=e.message}finally{b.disabled=false}
  };
  form.querySelector('[type=button]').onclick=()=>{
   if(!confirm('解除本机的'+label+'登录？仍可用昵称和密码登录。'))return;
   try{unbindName(account,kind);status.textContent='已解除本机的'+label+'登录。';render()}
   catch(e){status.textContent=e.message}
  };
 }
 render();
}
function namesPanel(){
 return `<section id="login-names" class="account-panel"><h2>登录方式</h2>
 <p class="account-small">可在这台设备上用手机号或邮箱加原密码登录。仅在当前浏览器保存登录名，不发送验证码，也不能用来找回密码。换设备或清除网站数据后，请先用昵称登录。</p>
 ${['phone','email'].map(kind=>`<form data-name="${kind}" autocomplete="off">
 <div><label for="bind-${kind}">${field[kind][0]}</label><output>未绑定</output><button class="secondary" type="button" hidden>解除</button></div>
 <div><input id="bind-${kind}" type="${field[kind][1]}" maxlength="254" placeholder="${field[kind][2]}" required><button type="submit" class="secondary">绑定</button></div>
 </form>`).join('')}<p role="status" aria-live="polite"></p></section>`;
}
const main=document.querySelector('#account-content'),esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let tab='signin';
function nextUrl(){const next=new URLSearchParams(location.search).get('next');if(!next)return'index.html';try{const u=new URL(next,location.href);for(const p of ['index.html','past.html','admin.html','analysis.html'])if(u.origin===location.origin&&u.pathname===new URL(p,location.href).pathname)return u.href;}catch{}return'index.html';}
function message(text,error=true){const e=document.querySelector('#account-message');if(e){e.textContent=text;e.className='form-message '+(error?'error':'success');}}
function authForm(){main.innerHTML=`<h1>个人账户</h1><p class="account-intro">${location.search.includes('expired=1')?'登录已过期，请登录后重试。':'登录后同步收藏、已做记录、练习卷和整卷成绩。'}</p><p class="account-small"><a href="past.html">访客浏览真题</a>　<a href="extra-papers.html?unit=P3&amp;view=archive">直接看整卷</a></p>${account.error||!account.enabled?'<div class="account-notice">'+(account.enabled?'上次登录状态未能恢复。可重新连接或直接登录。':account.error?'登录配置加载失败，请重新连接。':'云端账户尚未启用。')+' <button type="button" class="secondary" id="reconnect">重新连接</button></div>':''}<div class="auth-grid"><section class="auth-panel"><div class="auth-tabs"><button class="secondary ${tab==='signin'?'active':''}" data-tab="signin">登录</button><button class="secondary ${tab==='signup'?'active':''}" data-tab="signup">注册</button></div><form class="account-form" id="auth-form">${tab==='signin'?'<div id="login-choices" role="group" aria-label="选择登录方式"><button type="button" data-kind="nickname" aria-pressed="true">昵称</button><button type="button" data-kind="phone" aria-pressed="false">手机号</button><button type="button" data-kind="email" aria-pressed="false">邮箱</button></div>':''}<label><span id="login-caption">昵称</span><input id="nickname" autocapitalize="none" autocorrect="off" name="username" autocomplete="username" required minlength="2" maxlength="20" placeholder="2—20个中文、字母、数字或下划线"></label><label>密码<input id="password" name="password" type="password" autocomplete="${tab==='signup'?'new-password':'current-password'}" required ${tab==='signup'?'minlength="5"':''} placeholder="${tab==='signup'?'至少 5 个字符':'输入你的密码'}"></label>${tab==='signup'?'<label>确认密码<input id="password-again" type="password" autocomplete="new-password" required></label><p class="account-small">昵称不区分英文字母大小写，注册后作为固定登录名。管理员可查看昵称、访问时间与学习记录统计，不能查看密码。</p>':''}<button type="submit" class="primary" ${!account.enabled?'disabled':''}>${tab==='signup'?'免费创建账户':'登录并继续'}</button><p id="account-message" class="form-message" role="status" aria-live="polite"></p></form><p id="login-note" class="account-small">${tab==='signin'?'忘记密码请联系管理员。':'请妥善保存昵称和密码。当前使用昵称注册，不提供邮件自动找回。'}</p></section></div>`;
 if(tab==='signin')loginChoices();
 const retry=main.querySelector('#reconnect');
 if(retry)retry.onclick=async()=>{
   retry.disabled=true;
   const submit=main.querySelector('button[type=submit]');
   submit.disabled=true;
   message('正在连接…',false);
   try{
     if(!account.retryConnection){location.reload();return;}await account.retryConnection();
     if(account.user){profile();return;}
     retry.parentElement.remove();message('可以重新登录。',false);
   }catch(e){message(e.message);}
   finally{retry.disabled=false;submit.disabled=!account.enabled;}
 };
 main.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;authForm();});document.querySelector('#auth-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button[type=submit]');b.disabled=true;if(retry)retry.disabled=true;message('正在处理…',false);try{const input=document.querySelector('#nickname'),n=tab==='signup'?normalizeNickname(input.value):input.value,password=document.querySelector('#password').value;if(tab==='signup'){if(password!==document.querySelector('#password-again').value)throw Error('两次密码不一致');await account.signup(n,password);}else await account.signin(n,password,input.dataset.kind);e.target.reset();location.replace(nextUrl());}catch(err){message(err.network?(account.session?.access_token&&!account.user?'暂时无法恢复账号数据，请检查网络后重新连接。':'登录服务连接超时或网络不可用，请稍后重试。'):err.message);b.disabled=false;if(retry)retry.disabled=false;}};}
async function importLegacy(){const [a,b]=await Promise.all([fetch('data/bank.json').then(r=>r.json()),fetch('data/past-bank.json').then(r=>r.json())]);const sources=[['original','pure-practice-state-v1',new Set(a.questions.map(q=>q.id))],['past','pure-past-records-v1',new Set(b.questions.map(q=>q.id))]];let found=0;const jobs=[];for(const [kind,key,ids]of sources){let old;try{old=JSON.parse(localStorage.getItem(key));}catch{}if(!old||!Array.isArray(old.saved)||!Array.isArray(old.done))continue;const own=account.getState(kind),saved=old.saved.filter(x=>ids.has(x)),done=old.done.filter(x=>ids.has(x));found+=new Set([...saved,...done]).size;jobs.push([kind,{saved:[...new Set([...own.saved,...saved])],done:[...new Set([...own.done,...done])]}]);}if(!found){message('这台设备没有可导入的旧记录。',false);return;}if(!confirm(`将这台设备的 ${found} 道旧题记录合并到“${account.user.nickname}”账户？请确认这些记录属于你。`))return;for(const [kind,next]of jobs)await account.commitState(kind,next);await account.load();profile();message('旧记录已合并到当前账户。',false);}
function profile(){const o=account.getState('original'),p=account.getState('past');main.innerHTML=`<div class="identity-line"><h1>${esc(account.user.nickname)}</h1><button class="secondary" type="button" id="signout">退出登录</button></div><p class="account-intro">登录同一账户，在手机和电脑之间继续练习。当前状态：<b id="cloud-status">云端已同步</b>。</p><section class="account-panel"><h2>我的学习记录</h2><div class="account-metrics"><div><b>${o.done.length}</b><span>练习题已做</span></div><div><b>${p.done.length}</b><span>真题已做</span></div><div><b>${o.saved.length+p.saved.length}</b><span>收藏题目</span></div></div><div class="account-buttons"><a class="primary button" href="${esc(nextUrl())}">继续浏览题库</a><button class="secondary" id="refresh-cloud">刷新云端记录</button><button class="secondary" id="import-legacy">导入这台设备的旧记录</button><button class="secondary" id="export-cloud">导出自己的记录</button>${account.user.is_admin?'<a class="secondary button" href="admin.html">管理员后台 ↗</a>':''}</div><p class="account-small">旧记录导入采用合并，不删除已有云端记录。退出后，这台设备不会继续显示账户记录。</p><p id="account-message" class="form-message" role="status"></p></section>${namesPanel()}<section class="account-panel"><h2>修改密码</h2><form id="password-form" class="account-form"><label>当前密码<input id="current-password" type="password" autocomplete="current-password" required></label><label>新密码<input id="new-password" type="password" autocomplete="new-password" minlength="5" required></label><label>再次输入新密码<input id="new-password-again" type="password" autocomplete="new-password" required></label><button class="primary" type="submit">更新密码</button></form></section>`;
 mountNames();
 document.querySelector('#refresh-cloud').onclick=async()=>{try{await account.reload();profile();message('已读取最新云端记录。',false);}catch(e){message(e.message);}};document.querySelector('#import-legacy').onclick=()=>importLegacy().catch(e=>message(e.message));document.querySelector('#export-cloud').onclick=async()=>{const {notes}=await import('./question-notes.js?v=9');await notes.ready;const value={version:1,nickname:account.user.nickname,original:account.getState('original'),past:account.getState('past'),paper:account.paper.value,notes:notes.export(),exportedAt:new Date().toISOString()},url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='pure-practice-account-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};document.querySelector('#signout').onclick=async e=>{
 if(!confirm('退出这台设备上的登录？云端学习记录会保留。'))return;
 e.currentTarget.disabled=true;
 await account.signout();location.replace('account.html');
};document.querySelector('#password-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const password=document.querySelector('#new-password').value;if(password!==document.querySelector('#new-password-again').value)throw Error('两次新密码不一致');await account.changePassword(document.querySelector('#current-password').value,password);e.target.reset();message('密码已更新。',false);}catch(err){message(err.message);}finally{b.disabled=false;}};}
await account.ready;if(account.user)profile();else authForm();account.addEventListener('status',e=>{const el=document.querySelector('#cloud-status');if(el)el.textContent=({synced:'云端已同步',syncing:'正在同步',error:'同步待确认'})[e.detail.value]||'请重新登录';});account.addEventListener('account-switch',()=>location.reload());account.addEventListener('records',()=>{if(account.user)profile();});

// An additional read-only export. Never include authentication keys, notes from
// shared browsers, or the records of another signed-in account.
const exportLocal=document.getElementById('export-local');
const localStatus=document.getElementById('local-status');
function identify(){
  const owner=account.user?.id||'guest';
  if((JSON.parse(localStorage.getItem('pure-account-session-v1'))?.user_id||'guest')!==owner)throw Error();
  return owner;
}
if(exportLocal){
  exportLocal.disabled=false;
  exportLocal.onclick=()=>{
    try{
      const owner=identify(),records=[];
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        for(const group of ['pure-sheets-v1','pure-quiz-v1','pp.review.v1']){
          const prefix=group+':'+owner+':';
          if(!key?.startsWith(prefix))continue;
          const id=key.slice(prefix.length);
          const value=JSON.parse(localStorage.getItem(key));
          if(group==='pp.review.v1'?Number.isSafeInteger(value):value?.id&&id.endsWith(':'+value.id)&&Array.isArray(value.ids)){
            records.push({group,id,value});
          }
        }
      }
      if(identify()!==owner)throw Error();
      if(!records.length){localStatus.textContent='当前身份还没有本机学习记录。';return;}
      const data={version:1,exportedAt:new Date().toISOString(),records};
      const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;link.download='pure-practice-local.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      localStatus.textContent='已生成 '+records.length+' 条本机记录的 JSON 文件。文件包含作答内容，请妥善保存。目前仅供存档，不支持一键导入。';
    }catch{localStatus.textContent='无法确认账户或读取完整记录，未导出。请检查登录及存储状态。';}
  };
}
