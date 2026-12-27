// These strings are alternate usernames only, never recovery destinations.
export function contactName(kind, input) {
  const raw=String(input??'').normalize('NFKC').trim();
  if(kind==='email'){
    const value=raw.toLowerCase();
    if(value.length>254||value.split('@')[0].length>64||
       !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)||
       /(^\.|\.\.|\.@|@accounts\.example\.com$)/.test(value))throw Error('请填写有效的邮箱地址');
    const [name,domain]=value.split('@');
    return {value,hint:name[0]+'•••@'+domain[0]+'•••.'+domain.split('.').at(-1).slice(0,8)};
  }
  if(kind!=='phone')throw Error('请选择手机号或邮箱');
  let value=raw.replace(/[\s()–-]/g,'').replace(/^00/,'+');
  if(/^1[3-9]\d{9}$/.test(value))value='+86'+value;
  if(/^861[3-9]\d{9}$/.test(value))value='+'+value;
  if(!/^\+[1-9]\d{7,14}$/.test(value)||value.startsWith('+86')&&!/^\+861[3-9]\d{9}$/.test(value))
    throw Error('请填写 11 位中国大陆手机号，其他地区请加国际区号');
  return {value,hint:value.slice(0,3)+' •••• '+value.slice(-4)};
}

// Local convenience only. These records are neither a session nor a way to
// recover an account. Never store a password, contact string or token here.
const slot='pp.device-login-names.v1';
function read(){
  let result;
  try { result=JSON.parse(localStorage.getItem(slot)); }
  catch { throw Error('请允许本机存储，或使用昵称登录。'); }
  if(!result)return {salt:crypto.randomUUID(),rows:[]};
  if(!result.salt||!Array.isArray(result.rows))throw Error('本机登录名不可用，请使用昵称登录。');
  return result;
}
function save(data) {
  try {
    if(data.rows.length)localStorage.setItem(slot,JSON.stringify(data));
    else localStorage.removeItem(slot);
  } catch { throw Error('保存失败，请检查本机存储权限。'); }
}
async function digest(salt,kind,value){
  const bytes=new TextEncoder().encode([salt,kind,value].join('|'));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    b=>b.toString(16).padStart(2,'0')).join('');
}
export function ownNames(id) {
  return read().rows.filter(row=>row.id===id);
}
export async function bindName(account,kind,input,identity){
  const {value,hint}=contactName(kind,input);
  const data=read(),id=account.user?.id;
  const hash=await digest(data.salt,kind,value);
  if(!id||id!==account.user?.id||id!==account.readSession()?.user_id)throw Error('请重新登录。');
  if(data.rows.some(row=>row.hash===hash&&row.id!==id))throw Error('此登录名在本机已被使用，请换一个。');
  data.rows=data.rows.filter(row=>row.id!==id||row.kind!==kind);
  data.rows.push({id,kind,hint,hash,identity});
  save(data);
}
export function unbindName(account,kind){
  const data=read(),id=account.user?.id;
  if(!id||id!==account.readSession()?.user_id)throw Error('请重新登录。');
  data.rows=data.rows.filter(row=>row.id!==id||row.kind!==kind);
  save(data);
}
export async function resolveName(kind,input){
  const {value}=contactName(kind,input),data=read();
  const hash=await digest(data.salt,kind,value);
  const row=data.rows.find(r=>r.kind===kind && r.hash===hash);
  if(!row?.id||!/^[a-f0-9]{64}@accounts\.example\.com$/.test(row.identity))
    throw Error('本机未绑定这个登录名。请先用昵称登录，在个人账户中绑定。');
  return row;
}
