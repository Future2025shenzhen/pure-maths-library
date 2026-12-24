import {rangeBar} from './practice-range.js?v=1';

export function mountBankRange(subject,taxonomy,onRange){
  const control=document.createElement('div');
  document.getElementById(subject+'-chapters').before(control);
  const chapters=taxonomy.chapters.map(c=>({name:c.zh,ids:c.sections.map(s=>s.id)}));
  return rangeBar(control,chapters,ids=>onRange([...ids]),{compact:true});
}

// Pass only filters through the URL. The optional search and record filters
// are restricted to this tab and are never sent to an external service.
export function practiceLinks(subject,pool,bank,getScope){
  const start=document.getElementById('answer-start');
  const quick=document.getElementById('answer-draw');
  function launch(direct){
    const scope=getScope();
    const params=new URLSearchParams({subject,from:scope.record==='saved'?'saved':'bank'});
    if(scope.group && scope.group!=='all')params.set('group',scope.group);
    if(scope.years.length)params.set('years',scope.years.join(','));
    if(scope.session)params.set('session',scope.session);
    if(scope.sections!==null)params.set('sections',scope.sections.join(','));
    if(scope.cross)params.set('cross','1');
    const filtered=pool();
    if(scope.query.trim()||scope.record!=='all'){
      const label=({'saved':'已收藏','done':'已做','undone':'未做'}[scope.record]||'');
      const context={ids:filtered.map(q=>q.id),label:[scope.query.trim()?'搜索结果':'',label].filter(Boolean).join(' · ')};
      try{
        const key='bank-'+Date.now().toString(36);
        sessionStorage.setItem('pure-answer-filter:'+subject,JSON.stringify({...context,key}));
        params.set('subset',key);
      }catch{
        // Indexes are stable for a particular release, unlike the random order.
        const ids=new Set(context.ids);
        params.set('only',bank.questions.flatMap((q,i)=>ids.has(q.id)?[i.toString(36)]:[]).join('.'));
      }
    }
    const paper=bank.papers.find(p=>p.id===filtered[0]?.paper);
    if(paper)params.set('suggest',[paper.year,paper.session,paper.paper].join('-'));
    if(direct)params.set('draw','1');
    location.assign('answer.html?'+params);
  }
  start.onclick=()=>launch(false);
  quick.onclick=()=>launch(true);
}
