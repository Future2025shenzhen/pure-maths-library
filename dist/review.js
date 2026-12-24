import {account,mountAccountLink} from './account-client.js';
import {practiceStore} from './practice-records.js?v=1';
import {combineRows,mathRows,sheetRows,reviewed} from './review-data.js?v=1';
const $=id=>document.getElementById(id);
function node(tag,text,href){
  const el=document.createElement(tag);el.textContent=text;
  if(href)el.href=href;
  return el;
}
const units=['P1','P2','P3','P4','M1','S1'];
const names={physics:'物理',cs:'计算机'};
for(const unit of units)$('old').append(node('a',unit,'past.html?record=saved&stage='+unit));
for(const [subject,name] of Object.entries({...names,chemistry:'化学',biology:'生物',economics:'经济',addmaths:'附加数学',esl:'英语','edexcel-further':'进阶数学','cambridge-maths':'剑桥数学'})){
  $('old').append(node('a',name,subject in names?subject+'-bank.html?record=saved':'extra-papers.html?subject='+subject+'&view=saved'));
}
const load=async path=>{
  const r=await fetch('data/'+path);
  if(!r.ok)throw Error('资料暂时不可用');
  return r.json();
};
const read=(key,fallback)=>JSON.parse(localStorage.getItem(key))??fallback;
let owner,prefix,rows=[],limit=20,mode='all';
function valid(){
  try{return owner===(account.user?.id||'guest')&&owner===(read('pure-account-session-v1',null)?.user_id||'guest');}
  catch{return false;}
}
function hide(){
  rows=[];$('rows').replaceChildren();$('summary').textContent='';
  $('identity').textContent='账户状态已变化，请重新打开复习中心。';$('more').hidden=true;
}
function warn(s){$('warning').textContent+=s+' ';}
const normalize=s=>s.normalize('NFKC').toLowerCase();
function render(reset=true){
  if(!valid())return hide();
  if(reset)limit=20;
  const terms=normalize($('query').value.trim()).split(/\s+/);
  const chosen=$('subject').value;
  const matches=rows.filter(r=>(!chosen||chosen===r.subject)&&terms.every(t=>r.search.includes(t)));
  const show=matches.filter(r=>mode==='all'||(mode==='todo'?!r.done:!!r[mode]));
  $('summary').textContent=show.length?'共 '+show.length+' 题 · '+matches.filter(r=>!r.done).length+' 题待复习':
    rows.length?'没有匹配题目，请试试其他条件。':'还没有可显示的题目。完成一套试卷或收藏数学题后，再回来看看。';
  $('rows').replaceChildren();
  for(const r of show.slice(0,limit)){
    const item=node('article','');
    const status=[r.saved?'收藏':'',r.miss?'曾失分':'',r.check?'待核':'',r.correct?'最近答对':'',r.done?'已复习':''].filter(Boolean);
    item.append(node('small',status.join(' · ')),node('h2',r.title));
    const info=[r.score,r.tags].filter(Boolean).join('　');
    if(info)item.append(node('p',info));
    if(r.note)item.append(node('p',r.note));
    const actions=node('div','');actions.className='actions';
    actions.append(node('a',r.archive?'查找原卷':'重新练习',r.href));
    if(r.source)actions.append(node('a','原作答',r.source));
    const button=node('button',r.done?'撤回复习标记':'标为已复习');
    button.onclick=()=>{
      if(!valid())return hide();
      try{
        if(r.done)localStorage.removeItem(prefix+r.id);
        else localStorage.setItem(prefix+r.id,String(Date.now()));
        r.done=reviewed(r,Number(localStorage.getItem(prefix+r.id)));
        render(false);
      }catch{warn('浏览器无法写入复习标记。请检查存储空间。');}
    };
    actions.append(button);item.append(actions);$('rows').append(item);
  }
  $('more').hidden=show.length<=limit;
}
$('more').onclick=()=>{limit+=20;render(false);};
$('query').oninput=$('subject').onchange=()=>render();
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
  mode=b.dataset.mode;
  for(const el of document.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',String(b===el));
  render();
};
addEventListener('pageshow',e=>{if(e.persisted){hide();location.reload();}});
addEventListener('storage',e=>{
  if(!valid())return hide();
  if(prefix&&e.key?.startsWith(prefix)){
    const r=rows.find(r=>prefix+r.id===e.key);
    if(r){r.done=reviewed(r,Number(e.newValue));render(false);}
  }
});
account.addEventListener('logout',hide);
account.addEventListener('account-switch',hide);
async function maths(){
  const key='pure-exams-v1:'+owner;
  const local=read(key,[]),choices=read(key+':practice',{});
  let remote;
  if(account.user){
    try{
      const {library}=await account.rpc('pp_sync_exams',{p_owner:owner});
      remote=library.rows;
      for(const [id,fields] of Object.entries(library.choices||{})){
        for(const field of ['saved','done'])if(fields[field]?.at>(choices[id]?.[field]?.at||0)){
          (choices[id]??={})[field]=fields[field];
        }
      }
    }catch{warn('云端成绩暂时无法读取，当前只整理本机成绩。');}
  }
  if(!valid())return [];
  const attempts=combineRows(local,remote,read(key+':baseline',[]),read(key+':actions',[]));
  const saved=new Set([...account.getState('past').saved,...account.getState('original').saved]);
  if(!attempts.length&&!saved.size)return [];
  const [marks,index]=await Promise.all([load('exam-analysis.json?v=3'),load('review-index.json?v=1')]);
  return mathRows(attempts,marks,index,saved,choices);
}
async function sheets(subject){
  const runs=practiceStore(subject).list().filter(r=>r.finished);
  if(!runs.length)return [];
  const [forms,keys]=await Promise.all(['forms','keys'].map(k=>load(subject+'-answer-'+k+'.json?v=2')));
  return sheetRows(subject,runs,forms,keys);
}
async function init(){
  await mountAccountLink();
  owner=account.user?.id||'guest';
  if(!valid())return hide();
  prefix='pp.review.v1:'+owner+':';
  $('identity').textContent=account.user?'数学收藏与成绩 · 本机在线答题':'访客 · 仅本机记录，登录后可查看账户中的数学收藏与成绩。';
  $('summary').textContent='正在整理题目…';
  const groups=await Promise.allSettled([maths(),sheets('physics'),sheets('cs')]);
  if(!valid())return hide();
  groups.forEach((g,i)=>{
    if(g.status==='fulfilled')rows.push(...g.value);
    else warn(['数学','物理','计算机'][i]+'资料读取不完整，请联网刷新。');
  });
  for(const r of rows){
    r.search=normalize([names[r.subject],r.title,r.id,r.tags,r.note].join(' '));
    r.done=reviewed(r,Number(localStorage.getItem(prefix+r.id)));
  }
  rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
  for(const key of [...units,...Object.keys(names)])if(rows.some(r=>r.subject===key))$('subject').add(new Option(names[key]||key,key));
  render();
}
init().catch(()=>{hide();warn('资料未能打开，原记录保持不变。');});
