let task,latest,frame;
const byId=id=>document.getElementById(id);
function release(){
 frame?.remove();frame=null;
 if(latest)URL.revokeObjectURL(latest.url);
 latest=null;
}
function stop(){
 task?.terminate();task=null;
 for(const id of ['paper-pdf','paper-print','paper-space','paper-back','paper-open'])byId(id).disabled=false;
 byId('paper-cancel').hidden=true;
}
function deliver(action,file){
 const link=byId('paper-file');
 link.hidden=false;
 link.href=file.url;
 link.textContent='打开 PDF';
 byId('paper-status').textContent=action==='pdf'?'PDF 已生成。':'若未弹出打印窗口，请打开 PDF 后打印。';
 if(action==='pdf'){
  const a=document.createElement('a');
  a.href=file.url;a.download=file.name;document.body.append(a);a.click();a.remove();
 }else{
  frame?.remove();
  const view=document.createElement('iframe');
  frame=view;view.title='试卷打印';view.className='paper-frame';
  view.onload=()=>{
   if(view!==frame)return;
   try{view.contentWindow.focus();view.contentWindow.print();}catch{}
  };
  view.src=file.url;document.body.append(view);
 }
}
export function exportPaper(action,items,space,title){
 if(task)return;
 const key=JSON.stringify([items.map(q=>[q.key,q.num]),space]);
 if(latest?.key===key)return deliver(action,latest);
 release();
 const status=byId('paper-status');
 status.textContent='正在读取原卷…';
 byId('paper-file').hidden=true;
 function fail(detail){
  stop();status.textContent='无法完成排版，请重试。'+detail;
 }
 try{
  const worker=new Worker(new URL('./paper-worker.js?v=2',import.meta.url));
  task=worker;
  for(const id of ['paper-pdf','paper-print','paper-space','paper-back','paper-open'])byId(id).disabled=true;
  byId('paper-cancel').hidden=false;
  byId('paper-cancel').onclick=()=>{stop();status.textContent='已取消。';};
  worker.onmessage=({data})=>{
   if(worker!==task)return;
   if(data.status){status.textContent=data.status;return;}
   if(data.error)return fail(data.error);
   stop();
   latest={key,url:URL.createObjectURL(new Blob([data.bytes],{type:'application/pdf'})),name:title+'.pdf'};
   deliver(action,latest);
  };
  worker.onerror=()=>{if(worker===task)fail('请检查网络连接。');};
  worker.postMessage({items,space,title});
 }catch(error){fail(error.message);}
}
