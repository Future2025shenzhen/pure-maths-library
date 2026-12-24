import {evaluate,hasAnswer} from './answer-marking.js?v=2';
import {sessionItems} from './practice-range.js?v=1';
import {practiceIndex} from './practice-links.js';

// This view is derived. Never write into a paper, sheet, grade or saved list.
export function combineRows(local,remote,baseline,actions){
  const rows=new Map((remote??[]).map(a=>[a.id,a]));
  const stamps=new Map(baseline);
  for(const a of local)if(!remote||stamps.get(a.id)!==a.updated)rows.set(a.id,a);
  for(const [id,action] of actions)if(action!=='restore')rows.delete(id);
  return [...rows.values()].filter(a=>!a.draft);
}

export function mathRows(attempts,marks,index,saved,choices={}){
  const result=new Map(),byId=new Map(Object.entries(index).map(([k,v])=>[v,k]));
  const state=practiceIndex(attempts,marks,choices);
  function ensure(key,id=index[key]){
    if(result.has(key))return result.get(key);
    const [paper,num]=key.split('#'),[unit,year,month,variant]=paper.split('-');
    const header=num?[unit,year+' 年 '+month+' 月',variant==='base'?'':variant+' 卷','Q'+num].filter(Boolean).join(' · '):id;
    const row={id:id||key,subject:unit,title:header,at:0,miss:0,
      saved:state.get(key)?.saved??saved.has(id),tags:(marks[paper]?.[+num-1]||[]).slice(1).join(' · '),
      href:id?'past.html?stage='+unit+'&mode=cross&q='+encodeURIComponent(id):
        'extra-papers.html?unit='+unit+'&view=archive',archive:!id};
    result.set(key,row);return row;
  }
  for(const id of saved){
    if(!/^(P[1-4]|M1|S1)-/.test(id))continue;
    if(id.includes('-C')){
      result.set(id,{id,subject:id.slice(0,2),title:'模拟题 · '+id,at:0,saved:true,
        href:'index.html?course=maths&stage='+id.slice(0,2)+'&q='+encodeURIComponent(id)});
    }else ensure(byId.get(id)||id,id);
  }
  for(const a of attempts){
    if(!marks[a.paper]||!Array.isArray(a.questions))continue;
    a.questions.forEach((q,i)=>{
      const max=marks[a.paper][i]?.[0];
      if(!max||!Number.isInteger(q?.score)||q.score<0||q.score>max)return;
      const row=ensure(a.paper+'#'+(i+1)),at=Number(a.created)||1;
      if(q.score<max)row.miss=Math.max(row.miss,at);
      if(at>=row.at){
        row.at=at;row.score=q.score+' / '+max;
        row.note=[q.reason,...(Array.isArray(q.reasons)?q.reasons:[]),q.note].filter(Boolean).join(' · ');
        row.correct=q.score===max;
      }
    });
  }
  return [...result.values()].filter(r=>r.saved||r.miss);
}

export function sheetRows(subject,sheets,forms,keys){
  const result=new Map();
  const name=subject==='cs'?'计算机':'物理';
  for(const run of sheets){
    if(!run.finished)continue;
    const refs=new Map(run.ids.map(id=>[id,{id}]));
    for(const {id,slot=id} of sessionItems(run.ids,refs)){
      if(!Array.isArray(forms[id]))continue;
      let wrong=false,check=false,answered=0,score=0,max=0;
      forms[id].forEach((form,i)=>{
        const field=slot+':'+i,answer=run.answers?.[field]||{},manual=run.marks?.[field];
        if(!hasAnswer(answer)&&!Number.isInteger(manual))return;
        const r=evaluate(form,keys[id]?.[i]||{manual:true},answer,manual);
        if(r.max===0)return;
        answered++;
        if(r.review||r.score==null||r.max==null)check=true;
        else {wrong ||= r.score<r.max;score+=r.score;max+=r.max;}
      });
      if(!answered)continue;
      const at=Number(run.updated)||1;
      const row=result.get(id)||{id,subject,title:name+' · '+id,at:0,miss:0,
        href:'answer.html?subject='+subject+'&from=review&q='+encodeURIComponent(id)};
      if(wrong)row.miss=Math.max(row.miss,at);
      if(at>=row.at)Object.assign(row,{at,check,correct:!wrong&&!check&&answered===forms[id].length,
        score:check?'有小问待核':score+' / '+max+' 已答分值',tags:run.title,
        source:'answer.html?subject='+subject+'&from=review&run='+encodeURIComponent(run.id)});
      result.set(id,row);
    }
  }
  return [...result.values()].filter(r=>r.miss||r.check);
}
export function reviewed(row,time){
  return !!time&&time>=Math.max(row.miss||0,row.check?row.at:0);
}
