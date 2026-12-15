// Paper key includes the variant: June A and the standard June paper are separate.
export const linkKey=(paper,n)=>paper+'#'+n;
export const practiceKey=q=>linkKey(q.extra?q.paper:[q.stage,q.year,q.month,q.variant||'base'].join('-'),q.number);
export const ownerKey=account=>'pure-exams-v1:'+(account.user?.id||'guest');

function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}
}
export function practiceIndex(attempts,marks,choices={}){
  const index=new Map();
  for(const attempt of attempts){
    const rows=marks[attempt.paper];
    if(!rows||!Array.isArray(attempt.questions))continue;
    attempt.questions.forEach((q,i)=>{
      const max=rows[i]?.[0];
      if(!q||!max||!Number.isInteger(q.score)||q.score<0||q.score>max)return;
      const id=linkKey(attempt.paper,i+1),entry=index.get(id)||{notes:[],times:{}};
      const time=q.bank?.at??attempt.created;
      const flags={done:q.bank?.done??true,saved:q.bank?.saved??(q.score<max?true:null)};
      for(const field of ['done','saved']){
        if(typeof flags[field]==='boolean'&&time>=(entry.times[field]||0)){
          entry[field]=flags[field];entry.times[field]=time;
        }
      }
      if(typeof q.note==='string'&&q.note.trim())entry.notes.push({text:q.note,date:attempt.date});
      index.set(id,entry);
    });
  }
  for(const [id,row] of index){
    for(const field of ['done','saved']){
      const manual=choices[id]?.[field];
      if(typeof manual?.value==='boolean' && manual.at>=(row.times[field]||0))row[field]=manual.value;
    }
  }
  return index;
}
function combine(a,b){
  const result={...a};
  for(const [key,choice] of Object.entries(b)){
    if(!/^(?:P[1-4]|M1|S1)-\d{4}-\d+-(?:base|A|R)#\d+$/.test(key))continue;
    const item={...result[key]};
    for(const field of ['saved','done']){
      if(choice?.[field]?.at>(item[field]?.at||0))item[field]=choice[field];
    }
    result[key]=item;
  }
  return result;
}
export function practiceBridge(account,marks,onChange){
  const owner=account.user?.id,key=ownerKey(account),store=key+':practice';
  let remote=null,choices=read(store,{}),previous='[]';
  const active=()=>owner===account.user?.id;
  function refresh(){
    if(!active())return;
    const base=new Map(read(key+':baseline',[]));
    const rows=new Map((remote||[]).map(a=>[a.id,a]));
    for(const local of read(key,[])){
      // Keep local edits until the analysis page has uploaded them.
      if(!remote||base.get(local.id)!==local.updated)rows.set(local.id,local);
    }
    for(const [id,action] of read(key+':actions',[]))if(action!=='restore')rows.delete(id);
    choices=combine(choices,read(store,{}));
    const index=practiceIndex(rows.values(),marks,choices);
    const serial=JSON.stringify([...index]);
    if(serial!==previous){previous=serial;onChange(index);}
  }
  async function sync(){
    if(!owner||!active())return;
    for(let retry=0;retry<3;retry++){
      const {library,revision}=await account.rpc('pp_sync_exams',{p_owner:owner});
      if(!active())return;
      const merged=combine(library.choices||{},read(store,{}));
      if(JSON.stringify(merged)!==JSON.stringify(library.choices||{})){
        try{await account.rpc('pp_sync_exams',{p_owner:owner,p_revision:revision,p_library:{...library,choices:merged}});}
        catch(e){if(e.status===409)continue;throw e;}
      }
      if(!active())return;
      remote=library.rows;
      localStorage.setItem(store,JSON.stringify(combine(merged,read(store,{}))));
      refresh();return;
    }
  }
  function reload(){refresh();sync().catch(()=>{});}
  window.addEventListener('storage',event=>{if(event.key===key||event.key===store)refresh();});
  window.addEventListener('pageshow',e=>{if(e.persisted)reload();});
  window.addEventListener('focus',reload);
  window.addEventListener('online',reload);
  reload();
  return (id,field,value)=>{
    if(!active())return;
    const data=read(store,{});
    data[id]={...data[id],[field]:{value,at:Date.now()}};
    localStorage.setItem(store,JSON.stringify(data));
    reload();
  };
}
