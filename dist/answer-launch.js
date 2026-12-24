export function practiceLinks(subject,pool,bank){
  const start=document.getElementById('answer-start');
  start.addEventListener('click',()=>{
    const list=pool();
    const params=new URLSearchParams({subject});
    if(list.length)params.set('pool',list.slice(0,40).map(q=>q.id).join(','));
    const paper=bank.papers.find(p=>p.id===list[0]?.paper);
    if (paper) params.set('suggest',[paper.year,paper.session,paper.paper].join('-'));
    location.assign('answer.html?'+params);
  });
}
