import {account,mountAccountLink} from './account-client.js';
import {ContinuousPdfViewer,loadPdfJs,openPdfDocument} from './continuous-pdf.js?v=5';
const $=s=>document.querySelector(s);let task=null,scale=1,token=0;
const viewer=new ContinuousPdfViewer({container:$('#book-scroll'),pagesRoot:$('#book-pages'),pageLabel:$('#book-page'),error:error=>{console.error(error);$('#book-message').textContent='部分页面暂时无法显示，可打开原文件阅读。';}});
function releaseBook(){
  viewer.destroyDocument();
  task?.destroy().catch(()=>{});
  task=null;
}
async function openBook(unit){
  const n=++token,url='assets/'+unit.toLowerCase()+'.pdf';
  releaseBook();
  if(!$('#book-reader').open)$('#book-reader').showModal();
  $('#book-title').textContent=unit+' · Pure Mathematics '+unit.slice(1);
  $('#book-original').href=url;
  $('#book-message').textContent='正在载入连续页面…';
  $('#book-zoom').textContent='适合宽度';
  scale=1;
  try{
    const pdfjs=await loadPdfJs();
    if(n!==token)return;
    task=openPdfDocument(pdfjs,url,'book');
    const doc=await task.promise;
    if(n!==token)return;
    $('#book-message').textContent='';
    await viewer.open(doc,{zoom:scale});
    account.activity('book','books').catch(()=>{});
  }catch(error){
    if(n!==token)return;
    $('#book-message').textContent='内嵌阅读暂未载入，请点击“原文件”打开。';
    console.error(error);
  }
}
function init(){try{
 mountAccountLink().then(()=>account.activity('visit','books')).catch(console.error);
 document.addEventListener('click',e=>{const button=e.target.closest('[data-book]');if(button)openBook(button.dataset.book);});$('#book-close').addEventListener('click',()=>$('#book-reader').close());$('#book-prev').addEventListener('click',()=>viewer.go(viewer.current-1));$('#book-next').addEventListener('click',()=>viewer.go(viewer.current+1));$('#book-plus').addEventListener('click',()=>{scale=Math.min(2.5,scale+.2);viewer.setZoom(scale);$('#book-zoom').textContent=Math.round(scale*100)+'%';});$('#book-minus').addEventListener('click',()=>{scale=Math.max(.6,scale-.2);viewer.setZoom(scale);$('#book-zoom').textContent=scale===1?'适合宽度':Math.round(scale*100)+'%';});$('#book-full').addEventListener('click',async()=>{const el=$('#book-reader'),on=el.classList.toggle('expanded');$('#book-full').textContent=on?'退出全屏':'全屏阅读';try{if(on&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!on&&document.fullscreenElement)await document.exitFullscreen();}catch{}viewer.resize();});$('#book-reader').addEventListener('close',()=>{token++;releaseBook();$('#book-reader').classList.remove('expanded');$('#book-full').textContent='全屏阅读';if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>viewer.resize(),150);});}catch(error){console.error(error);$('.books-main').innerHTML='<div class="empty"><h1>教材暂时无法载入</h1><p>请刷新页面重试。</p></div>';}}
init();
