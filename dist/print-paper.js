import {loadPdfJs,openPdfDocument} from './continuous-pdf.js?v=5';

// Printed questions are independent of the visible cards and lazy canvas eviction.
async function raster(node){
 const {pdf,page,crop:[x,y,w,h]}=JSON.parse(decodeURIComponent(node.dataset.pdfCrop));
 const engine=await loadPdfJs(),task=openPdfDocument(engine,pdf,'preview');
 try{
  const pdfPage=await (await task.promise).getPage(page);
  const natural=pdfPage.getViewport({scale:1});
  const scale=Math.min(1600/(natural.width*w),Math.sqrt(3000000/(natural.width*w*natural.height*h)));
  const viewport=pdfPage.getViewport({scale}),canvas=document.createElement('canvas');
  canvas.width=Math.round(viewport.width*w);
  canvas.height=Math.round(viewport.height*h);
  await pdfPage.render({canvasContext:canvas.getContext('2d'),viewport,transform:[1,0,0,1,-x*viewport.width,-y*viewport.height]}).promise;
  const image=new Image();
  image.src=canvas.toDataURL('image/png');
  await image.decode();
  return image;
 }finally{await task.destroy();}
}
async function prepare(node){
 if(node.tagName==='IMG'){
  node.loading='eager';
  try{await node.decode();return node;}
  catch(error){if(!node.dataset.pdfCrop)throw error;}
 }
 return raster(node);
}
export async function printPaper(items,title,source,images){
 const area=document.getElementById('paper-printout');
 area.replaceChildren();
 const heading=document.createElement('h2');
 heading.textContent=title;
 area.append(heading);
 try{
  for(const [i,q] of items.entries()){
   const article=document.createElement('article'),label=document.createElement('h3');
   label.textContent='第 '+(i+1)+' 题　'+source(q);
   article.append(label);
   const temp=document.createElement('div');
   temp.innerHTML=images(q);
   const figures=temp.querySelectorAll('figure');
   if(!figures.length)throw Error('Missing question '+q.id);
   for(const figure of figures){
    const node=figure.querySelector('[data-pdf-crop],img');
    if(!node)throw Error('Missing image '+q.id);
    try{const image=await prepare(node);article.append(image.parentElement?.classList.contains('past-crop')?image.parentElement:image);}
    catch(error){
     const fallback=figure.querySelector('[data-crop-fallback] img');
     if(!fallback)throw error;
     await prepare(fallback);
     const holder=fallback.parentElement;
     holder.hidden=false;article.append(holder);
    }
   }
   area.append(article);
  }
  document.body.classList.add('printing');
  window.print();
 }finally{
  document.body.classList.remove('printing');
  area.replaceChildren();
 }
}
