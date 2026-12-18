// Run parsing, page copying and compression off the UI thread. No raster fallback.
importScripts('vendor/pdf-lib-1.17.1.min.js');
const {PDFDocument,PageSizes,rgb}=PDFLib;
const [W,H]=PageSizes.A4;
const ink=rgb(.18,.23,.34);
async function getFile(path,json=false){
 const url=new URL(path,self.location.href);
 if(url.origin!==self.location.origin)throw Error('原卷暂未收录');
 const r=await fetch(url,{signal:AbortSignal.timeout?.(45000)});
 if(!r.ok)throw Error('文件下载失败 ('+r.status+')');
 return json?r.json():r.arrayBuffer();
}
function header(page,text){
 page.drawText(text,{x:30,y:page.getHeight()-25,size:10,color:ink});
}
function rules(page,top){
 for(let y=top;y>=42;y-=24)
  page.drawLine({start:{x:43,y},end:{x:W-43,y},color:rgb(.76,.79,.83),thickness:.45});
}
// Keep source PDF points at 1:1. Use the same interior column as the
// on-screen question, including when copying answer lines or a separate book.
async function placeSheet(out,source,item,n){
 const box=source.getCropBox();
 const bounds=item.windows?.[n];
 if(!bounds)throw Error(item.key+' 第 '+n+' 页缺少原卷边界');
 const [x,y,right,bottom]=bounds;
 const fragment=await out.embedPage(source,{
  left:box.x+x,top:box.y+box.height-y,right:box.x+right,bottom:box.y+box.height-bottom
 });
 const page=out.addPage([W,H]);
 page.drawPage(fragment,{x:(W-item.column)/2,y:H-y-fragment.height});
}
async function compose(out,item,pages,space){
 const {parts,extra,label,whole}=item;
 const original=n=>pages.get(n);
 let remaining=0;
 if(space&&whole){
  // Preserve writing lines and diagrams in their original page order.
  const order=[...new Set([...parts.map(([n])=>n),...extra])].sort((a,b)=>a-b);
  for(const n of order){
   const page=original(n),b=page.getCropBox();
   await placeSheet(out,page,item,n);
   const ends=parts.filter(([page])=>page===n).map(([,r])=>r[1]+r[3]);
   remaining=(1-Math.max(0,...ends))*b.height-45;
  }
 }else{
  // Reuse the vector contents as Form XObjects. Each source point stays one PDF point.
  let page,top;
  for(const [n,[x,y,w,h]] of parts){
   const src=original(n),box=src.getCropBox();
   if(src.getRotation().angle%360!==0)throw Error('原卷页面方向异常');
   const left=box.x+box.width*x, high=box.y+box.height*(1-y);
   const fragment=await out.embedPage(src,{left,top:high,right:left+w*box.width,bottom:high-h*box.height});
   if(!page||top-fragment.height<24){
    const width=Math.max(W,fragment.width+30),height=Math.max(H,fragment.height+64);
    page=out.addPage([width,height]);
    header(page,label+(top?'   (continued)':''));
    top=height-39;
   }
   top-=fragment.height;
   page.drawPage(fragment,{x:(page.getWidth()-item.column)/2,y:top});
   top-=8;
  }
  remaining=top-42;
  if(space&&!extra.length)rules(page,top-13);
 }
 if(space){
  for(const n of whole?[]:extra){
   await placeSheet(out,original(n),item,n);
  }
  if(!extra.length && remaining<Math.max(144,Number(item.marks||6)*27)){
   const sheet=out.addPage([W,H]);
   header(sheet,label+'   /   Working space');
   rules(sheet,H-65);
  }
 }
}
async function generate({items,space,title}){
 const out=await PDFDocument.create();
 out.setTitle(title);out.setCreator('Pure Practice');
 const sheets=space?await getFile('data/answer-sheets.json?v=2',true):{};
 const groups=new Map();
 for(const item of items){
  if(!item.parts?.length||!item.pdf)throw Error(item.label+' 缺少原卷定位');
  if(!groups.has(item.key))groups.set(item.key,[]);
  groups.get(item.key).push(item);
 }
 let done=0;
 const queue=[...groups.values()];
 async function collect(){
  while(queue.length){
   const group=queue.shift(),first=group[0];
   try{
    const doc=await PDFDocument.load(await getFile(first.pdf),{updateMetadata:false});
    const used=new Set();
    for(const item of group){
     const info=sheets[item.key]?.[item.num],body=new Set(item.parts.map(([n])=>n));
     item.windows=sheets[item.key]?.windows;
     item.column=sheets[item.key]?.column||518;
     item.extra=(info?.pages||[]).filter(n=>!body.has(n)&&!item.occupied.includes(n));
     item.whole=!item.shared&&!info?.book;
     for(const n of [...body,...item.extra]){
      if(!Number.isInteger(n)||n<1||n>doc.getPageCount())throw Error('页码与原卷不符');
      used.add(n);
     }
    }
    const numbers=[...used];
    const copied=await out.copyPages(doc,numbers.map(n=>n-1));
    const map=new Map(numbers.map((n,i)=>[n,copied[i]]));
    for(const item of group)item.pages=map;
    self.postMessage({status:'已读取原卷 '+(++done)+' / '+groups.size});
   }catch(error){throw Error(first.key+' · '+error.message);}
  }
 }
 await Promise.all([collect(),collect(),collect()]);
 for(const [i,item] of items.entries()){
  self.postMessage({status:'正在排版 '+(i+1)+' / '+items.length});
  await compose(out,item,item.pages,space);
 }
 self.postMessage({status:'正在保存 PDF…'});
 return out.save({objectsPerTick:100});
}
self.onmessage=async e=>{
 try{
  const bytes=await generate(e.data);
  self.postMessage({bytes},[bytes.buffer]);
 }catch(error){self.postMessage({error:error.message});}
};
