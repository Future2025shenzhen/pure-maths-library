const $=id=>document.getElementById(id);
const status=s=>$('status').textContent=s;
const base=new URL('./',location.href).href;
const url=path=>new URL(path,base).href;
const readerCache='pure-practice:reader:'+base+':1';
const bookCache='pure-practice:books:'+base+':1';
const dependencies=['continuous-pdf.js?v=5','assets/pdfjs/pdf.mjs','assets/pdfjs/pdf.worker.mjs'].map(url);
const books=[['P1',24980915],['P2',24813118],['P3',14362757]];
const megabytes=n=>(n/1048576).toFixed(1)+' MB';
const path=id=>url('assets/'+id.toLowerCase()+'.pdf');
function network(){
  $('network').textContent=navigator.onLine?'网络已连接':'离线';
}
network();
addEventListener('offline',network);
addEventListener('online',()=>{network();status('网络已恢复，可返回首页查看同步状态。');});
addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();$('install').hidden=false;
  $('install').onclick=async()=>{$('install').hidden=true;await e.prompt();};
});
let task,viewer,zoom,token=0;
function release(){
  token++;
  viewer?.destroyDocument();
  task?.destroy().catch(()=>{});
  task=null;
}
$('close').onclick=()=>$('reader').close();
$('reader').onclose=release;
$('prev').onclick=()=>viewer?.go(viewer.current-1);
$('next').onclick=()=>viewer?.go(viewer.current+1);
function resize(step){zoom=Math.max(.6,Math.min(2.6,zoom+step));viewer?.setZoom(zoom);}
$('minus').onclick=()=>resize(-.2);
$('plus').onclick=()=>resize(.2);
addEventListener('resize',()=>{if($('reader').open)viewer?.resize();});
async function openBook(id){
  const n=++token;
  const [{ContinuousPdfViewer,loadPdfJs},response]=await Promise.all([
    import('./continuous-pdf.js?v=5'),caches.open(bookCache).then(c=>c.match(path(id)))
  ]);
  if(!response)throw Error();
  const [pdfjs,data]=await Promise.all([loadPdfJs(),response.arrayBuffer()]);
  if(n!==token)return;
  viewer??=new ContinuousPdfViewer({container:$('book-area'),pagesRoot:$('pages'),pageLabel:$('page'),
    error:()=>{$('page').textContent='页面未能加载';}});
  task=pdfjs.getDocument({data,isEvalSupported:false});
  const doc=await task.promise;
  if(n!==token)return;
  $('reader').showModal();zoom=1;
  await viewer.open(doc,{zoom});
}
async function save(id,size){
  const resources=await caches.open(readerCache);
  const missing=[];
  for(const dep of dependencies)if(!await resources.match(dep))missing.push(new Request(dep,{credentials:'omit'}));
  if(missing.length)await resources.addAll(missing);
  const r=await fetch(path(id),{credentials:'omit',cache:'no-store'});
  if(r.status!==200||r.redirected)throw Error();
  const blob=await r.blob();
  if(blob.size!==size||!((await blob.slice(0,5).text())==='%PDF-')||!(await blob.slice(-1024).text()).includes('%%EOF'))throw Error();
  await (await caches.open(bookCache)).put(path(id),new Response(blob,{headers:{'Content-Type':'application/pdf'}}));
}
let busy=false;
async function act(id,size,action){
  if(busy)return;
  if(action==='remove'&&!confirm('移除 '+id+' 的离线副本？联网后仍可阅读和重新下载。'))return;
  busy=true;
  for(const b of $('shelf').querySelectorAll('button'))b.disabled=true;
  try{
    if(action==='read'){
      status('正在载入 '+id+'…');await openBook(id);status(id+' 已在本机打开。');
    }else if(action==='save'){
      status('正在下载并检查 '+id+'，请保留本页…');await save(id,size);status(id+' 已保存，可断网阅读。');
    }else{
      await (await caches.open(bookCache)).delete(path(id));status('已移除 '+id+' 的离线副本。');
    }
  }catch{
    if(action==='read'){if($('reader').open)$('reader').close();else release();}
    status('操作未完成。请检查网络与可用空间，联网后重试。');
  }finally{busy=false;await render();}
}
async function render(){
  const data=await caches.open(bookCache),resources=await caches.open(readerCache);
  const ready=(await Promise.all(dependencies.map(u=>resources.match(u)))).every(Boolean);
  $('shelf').replaceChildren();
  for(const [id,size] of books){
    const saved=!!await data.match(path(id));
    const row=document.createElement('article');
    row.dataset.id=id;
    row.innerHTML='<div><h2>'+id+' · Pure Mathematics</h2><p>'+megabytes(size)+(saved?(ready?' · 已下载':' · 阅读器待恢复'):'')+'</p></div><div class="actions"></div>';
    for(const [action,title] of (saved?[[ready?'read':'save',ready?'离线阅读':'恢复下载'],['remove','移除']]:[['save','下载']])){
      const button=document.createElement('button');
      button.dataset.action=action;button.textContent=title;button.onclick=()=>act(id,size,action);
      row.lastChild.append(button);
    }
    $('shelf').append(row);
  }
  const estimate=await navigator.storage?.estimate?.().catch(()=>null);
  if(estimate?.quota)$('space').textContent='网站存储估计剩余 '+megabytes(estimate.quota-estimate.usage);
}
try{
  if(!('caches' in window)||!('serviceWorker' in navigator))throw Error();
  const registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,15000))]);
  if(registration.scope!==base)throw Error();
  status('只下载你选中的教材。');
  await render();
}catch{status('当前无法启用离线存储。请在支持的浏览器中联网打开，或使用在线教材。');}
