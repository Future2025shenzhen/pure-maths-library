import {cropMarkup,createCropLoader} from './pdf-crops.js?v=5';
import {practiceKey} from './practice-links.js?v=1';

const loaders=new Map(), banks=new Map();
async function lookup(paper,n) {
  const unit=paper.split('-')[0], key=unit+(native.has(paper)?'-original':'-extra');
  if(!banks.has(key))banks.set(key,(async()=>{
    const pack=await window.practicePack?.(unit);
    if(pack)return pack;
    const read=async url=>{
      const r=await fetch('data/'+url);
      if(!r.ok)throw Error();
      return r.json();
    };
    if(!/^P[123]$/.test(unit) || !native.has(paper)){
      return {extra:[null,await read('extra-practice-'+unit+'.json?v=8')]};
    }
    const [bank,layout]=await Promise.all([read('past-bank.json?v=22'),read('past-layout.json?v=21')]);
    return {questions:bank.questions.map(q=>({...q,pages:layout.questions[q.id]||q.pages}))};
  })().catch(e=>{banks.delete(key);throw e;}));
  const bank=await banks.get(key);
  const row=bank.extra?.[1]?.[paper]?.find(q=>+q.n===n);
  if(row)return [row.q,row.a];
  const q=bank.questions?.find(q=>practiceKey(q)===paper+'#'+n);
  if(q)return [q.pages,q.markSchemePages];
  throw Error();
}
let native;
function picture(v,label,source){
  if(Array.isArray(v))return cropMarkup({image:[v[0]+'?v=clear1&rev=2',v[1],v[2]]},label);
  if(typeof v.image!=='string')return cropMarkup({pdf:source,...v},label);
  if(!v.crop)return '<img loading="lazy" alt="'+label+'" src="'+v.image+'">';
  const [x,y,w,h]=v.crop;
  const fallback='<span class="exam-crop" data-crop-fallback hidden style="aspect-ratio:'+v.width*w/(v.height*h)+'"><img alt="'+label+'" src="'+v.image+'" style="width:'+100/w+'%;left:'+-100*x/w+'%;top:'+-100*y/h+'%"></span>';
  const {image,...crop}=v;
  return cropMarkup({pdf:source,...crop},label)+fallback;
}
export function mountPreviews(sources,nativePapers){
  native=nativePapers;
  for(const root of [document.getElementById('history'),document.getElementById('questions')]){
    const loader=createCropLoader();
    loaders.set(root,loader);
    root.addEventListener('click',async e=>{
      const button=e.target.closest('[data-preview]');
      if(!button)return;
      const group=button.closest('[data-paper-key]');
      const panel=group.querySelector('.exam-preview');
      const paper=group.dataset.paperKey,n=Number(button.dataset.preview);
      const close=button.getAttribute('aria-expanded')==='true';
      for(const b of group.querySelectorAll('[data-preview]'))b.setAttribute('aria-expanded','false');
      panel.replaceChildren();
      panel.hidden=close;
      if(close)return;
      button.setAttribute('aria-expanded','true');
      const message=document.createElement('div');
      message.textContent='正在载入 Q'+n+'…';
      panel.append(message);
      const source=sources.get(paper);
      const qp=source.downloadQp||source.qp,ms=source.downloadMs||source.ms;
      function link(url,label){
        const a=document.createElement('a');
        a.href=url;a.target='_blank';a.rel='noopener';a.textContent=label+' ↗';
        panel.append(a);
      }
      try{
        const [questions,answers]=await lookup(paper,n);
        if(!message.isConnected)return;
        if(!questions?.length)throw Error();
        const render=(target,items,label,url)=>{
          target.innerHTML=items.map(v=>picture(v,'Q'+n+' '+label,url)).join('');
          for(const crop of target.querySelectorAll('[data-pdf-crop]'))loader.observe(crop);
        };
        render(message,questions,'原题',qp);
        if(answers?.length){
          const toggle=document.createElement('button'),answer=document.createElement('div');
          toggle.type='button';toggle.textContent='查看官方答案';
          toggle.setAttribute('aria-expanded','false');
          answer.hidden=true;
          toggle.onclick=()=>{
            answer.hidden=!answer.hidden;
            toggle.setAttribute('aria-expanded',String(!answer.hidden));
            toggle.textContent=answer.hidden?'查看官方答案':'收起答案';
            if(answer.hidden)answer.replaceChildren();
            else render(answer,answers,'官方评分标准',ms);
          };
          panel.append(toggle,answer);
        }
      }catch{message.textContent='暂时无法载入裁图，可重新展开或打开原卷。';}
      link(source.printPdf || qp,source.printPdf?'省纸版':'完整题卷');link(ms,'评分标准');
    });
  }
}
export function clearPreviews(root){loaders.get(root)?.disconnect();}
