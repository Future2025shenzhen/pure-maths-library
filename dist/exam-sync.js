// Identity is per attempt. Two sittings of the same paper may even share a date.
export function reconcile(local, base, remote, actions=[]) {
  const rows = new Map(remote.rows.map(a=>[a.id,a]));
  const deleted = new Set(remote.deleted);
  const priority = new Map(Object.entries(remote.priority));
  const trash = new Map((remote.trash || []).map(a=>[a.id,a]));
  const pending = new Map(actions);
  const seen = new Map(base || []);
  const count = local.filter(a=>!a.draft).length;
  let changed = false;
  for (const a of local) {
    const previous = seen.get(a.id);
    seen.delete(a.id);
    // Legacy deletion markers had no recoverable copy. Keep a surviving record.
    if (trash.has(a.id) && pending.get(a.id)!=='restore') continue;
    if (deleted.delete(a.id)) {trash.delete(a.id);changed=true;}
    if (previous === a.updated && rows.has(a.id)) continue;
    const other = rows.get(a.id);
    // Only compare library sizes on initial migration. Explicit later edits win.
    const rank = base === null ? count : Number.MAX_SAFE_INTEGER;
    const prior = priority.get(a.id) ?? 0;
    if (other && (rank < prior || (rank === prior && other.updated >= a.updated))) continue;
    rows.set(a.id,a);
    priority.set(a.id,rank);
    changed = true;
  }
  // An empty cache, missing key or partial backup must never erase the account.
  const present = new Set(local.map(a=>a.id));
  for (const [id,updated] of pending) {
    if (present.has(id) || rows.get(id)?.updated !== updated) continue;
    trash.set(id,rows.get(id));
    rows.delete(id);
    priority.delete(id);
    deleted.add(id);
    changed = true;
  }
  return {changed,library:{...remote,rows:[...rows.values()],priority:Object.fromEntries(priority),deleted:[...deleted],trash:[...trash.values()]}};
}

export function startSync({account,key,read,validate,apply,status,showTrash}) {
  const owner=account.user.id, stamp=key+':baseline', backup=key+':before-sync', queue=key+':actions';
  const active=()=>account.user?.id===owner && account.readSession()?.user_id===owner;
  const rpc=async params=>{
    if(!active()) throw Error('账号已切换');
    const result=await account.rpc('pp_sync_exams',{p_owner:owner,...params});
    if(!active() || !Number.isSafeInteger(result?.revision))throw Error('同步未确认');
    validate(result.library.rows);
    validate(result.library.trash||[]);
    return result;
  };
  async function sync(){
    for(let retry=0;retry<5;retry++){
      const {revision,library}=await rpc({});
      const before=localStorage.getItem(key);
      const mark=localStorage.getItem(stamp);
      const local=read();
      const actions=localStorage.getItem(queue);
      if(!mark && local.length && !localStorage.getItem(backup))localStorage.setItem(backup,before);
      const next=reconcile(local,JSON.parse(mark),library,JSON.parse(actions)||[]);
      validate(next.library.rows);
      if(next.changed){
        try{await rpc({p_revision:revision,p_library:next.library});}
        catch(e){if(e.status===409)continue;throw e;}
      }
      if(before!==localStorage.getItem(key) || mark!==localStorage.getItem(stamp) || actions!==localStorage.getItem(queue))continue;
      const rows=next.library.rows;
      const newMark=JSON.stringify(rows.map(a=>[a.id,a.updated]));
      if(before===null || newMark!==mark || JSON.stringify(local)!==JSON.stringify(rows)){
        // Never leave an old baseline against a newer list if storage fills up.
        localStorage.removeItem(stamp);
        apply(rows);
        localStorage.setItem(stamp,newMark);
      }
      if(actions)localStorage.removeItem(queue);
      showTrash(next.library.trash);
      status('已同步 · '+rows.filter(a=>!a.draft).length+' 次作答 · '+rows.filter(a=>a.draft).length+' 份草稿');
      return;
    }
    throw Error('同步繁忙');
  }
  let running=false,pending=false;
  async function request(){
    if(!active())return;
    if(running){pending=true;return;}
    running=true;
    status('正在同步试卷记录…');
    try{
      if(navigator.locks)await navigator.locks.request(key,sync);
      else await sync();
    }catch(e){
      status(e.status===404?'云端尚未启用 · 记录仅在本机':e.name==='QuotaExceededError'?'本机空间不足，请先导出备份':'同步未完成 · 已保留本机记录');
    }finally{
      running=false;
      if(pending){pending=false;request();}
    }
  }
  window.addEventListener('online',request);
  window.addEventListener('focus',request);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)request();});
  setInterval(()=>{if(!document.hidden)request();},30000);
  request();
  return request;
}
