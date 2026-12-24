import {ContinuousPdfViewer,loadPdfJs,openPdfDocument} from './continuous-pdf.js?v=5';
import {total,causes} from './exam-stats.js?v=8';

const esc = text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pageIndex;
function getIndex(){
  return pageIndex??=fetch('data/review-pages.json?v=1').then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).catch(()=>{pageIndex=null;return {}});
}

export function reviewNotes(row, marks, defaults) {
  const answered=row.questions.filter(q=>q.score!==null).length;
  const missed=row.questions.filter((q,i)=>q.score!==null&&q.score<marks[i][0]).length;
  const annotated=row.questions.filter(q=>q.note.trim()).length;
  const duration=row.duration?'共 '+row.duration+' 分钟':'未登记用时';
  const timing=row.review==null?'':' · 做题 '+(row.duration-row.review)+' 分钟 · 检查 '+row.review+' 分钟';
  const score=row.draft?'草稿 · 已填 '+answered+' / '+row.questions.length+' 题':total(row)+' / 75';
  return `<div class="review-overview">
    <div class="review-marks"><h3>本次作答</h3><strong>${score}</strong></div>
    <p>${duration}${timing}</p>
    ${row.draft?'':`<ial-grade paper="${esc(row.paper)}" score="${total(row)}"></ial-grade>`}
    <h3>整卷复盘</h3>
    <p class="review-text">${esc(row.reflection.trim()||'这次没有填写整卷复盘。')}</p>
  </div>
  <div class="review-tabs" role="group" aria-label="筛选逐题记录">
    <button data-filter="all" aria-pressed="true">全部 ${row.questions.length}</button>
    <button data-filter="lost" aria-pressed="false">失分 ${missed}</button>
    <button data-filter="noted" aria-pressed="false">有备注 ${annotated}</button>
  </div>
  <div class="review-listing">${row.questions.map((q,i)=>{
    const max=marks[i][0], lost=q.score!=null&&q.score<max;
    const tags=q.tags||defaults[i], why=causes(q);
    const state=[q.bank?.done?'已做':'',q.bank?.saved?'已收藏':''].filter(Boolean).join(' · ');
    return `<article data-q="${i}" class="review-question${lost?' lost':''}${q.note.trim()?' noted':''}">
      <div class="review-marks"><h3>Q${i+1}</h3><span>${q.score==null?'未填分':q.score+' / '+max+' 分'}${lost?' · 失 '+(max-q.score)+' 分':''}</span>
        <button class="jump-question" hidden aria-label="定位第 ${i+1} 题">定位原题</button></div>
      ${tags.length?`<p>${tags.map(esc).join('、')}</p>`:''}
      ${why.length?`<p class="review-cause">错因 · ${why.map(esc).join('、')}</p>`:''}
      ${q.weak?.length?`<p class="review-cause">薄弱题型 · ${q.weak.map(esc).join('、')}</p>`:''}
      ${q.note.trim()?`<p class="review-text">${esc(q.note)}</p>`:''}
      ${state?`<small>${state}</small>`:''}
    </article>`;
  }).join('')}<p role="status" hidden></p></div>`;
}

export function openReview({row, marks, defaults, name, attempt, source, edit}){
  if(document.getElementById('exam-review'))return;
  const review=document.createElement('dialog');
  review.id='exam-review';
  review.setAttribute('aria-labelledby','review-heading');
  review.innerHTML=`<header class="review-head">
    <div><h2 id="review-heading">${esc(name)}</h2><small>${esc(row.date)} · ${esc(attempt)}</small></div>
    <button class="review-edit">编辑记录</button><button class="review-back" autofocus>返回试卷分析</button>
  </header>
  <div class="review-split">
    <section class="review-document" aria-label="原试卷">
      <div class="review-toolbar">
        <a class="review-file" target="_blank" rel="noopener"></a>
        <div class="review-pager"><button data-step="-1" aria-label="上一页">上一页</button>
          <span aria-live="polite">加载中</span><button data-step="1" aria-label="下一页">下一页</button></div>
        <div class="review-zoom"><button data-zoom="-1" aria-label="缩小">−</button><button data-zoom="0" aria-label="适合宽度">100%</button><button data-zoom="1" aria-label="放大">＋</button></div>
      </div>
      <p class="review-tip" role="status" hidden></p>
      <div class="review-pages" tabindex="0" aria-label="试卷，可连续滚动"><div></div></div>
    </section>
    <section class="review-notes" tabindex="0" aria-label="本次登记和逐题备注">${reviewNotes(row,marks,defaults)}</section>
  </div>`;
  const $=s=>review.querySelector(s);
  const notes=$('.review-notes'), pane=$('.review-pages'), label=$('.review-pager span');
  const file=$('.review-file'), tip=$('.review-tip');
  const questions=[...notes.querySelectorAll('article')];
  const buttons=[...review.querySelectorAll('.review-toolbar button')];
  let original=source?.downloadQp||source?.qp, task, zoom=1, ready=false, generation=0;
  let pages=[], count=0;
  const flash=text=>{tip.hidden=!text;tip.textContent=text};
  function markPage(n){
    $('[data-step="-1"]').disabled=n<=1;
    $('[data-step="1"]').disabled=n>=count;
    for(const q of questions)q.classList.toggle('on-page',pages[+q.dataset.q]===n);
  }
  const viewer=new ContinuousPdfViewer({
    container:pane,pagesRoot:pane.firstElementChild,pageLabel:label,onPage:markPage,
    error:()=>flash('部分页面未能显示，请点上方 PDF 链接查看。')
  });
  function enableJumps(){
    for(const q of questions){
      const n=pages[+q.dataset.q];
      const jump=q.querySelector('button');
      jump.hidden=!ready||!Number.isInteger(n)||n<1||n>count;
      jump.onclick=()=>{pane.scrollLeft=0;viewer.go(n)};
    }
    if(ready)markPage(viewer.current);
  }
  $('.review-tabs').onclick=e=>{
    const filter=e.target.closest('button')?.dataset.filter;
    if(!filter)return;
    for(const b of $('.review-tabs').children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    for(const q of questions)q.hidden=filter!=='all'&&!q.classList.contains(filter);
    const empty=$('.review-listing [role=status]');
    empty.textContent=filter==='lost'?'这次没有登记失分题。':'这次没有填写逐题备注。';
    empty.hidden=questions.some(q=>!q.hidden);
    const tabs=$('.review-tabs');
    notes.scrollTop=$('.review-overview').offsetHeight;
    tabs.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  };
  for(const b of buttons){
    b.disabled=true;
    b.onclick=()=>{
      if(b.dataset.step)return viewer.go(viewer.current+Number(b.dataset.step));
      const step=Number(b.dataset.zoom);
      zoom=step?Math.min(2.5,Math.max(.75,zoom+step*.25)):1;
      if(zoom<=1)pane.scrollLeft=0;
      viewer.setZoom(zoom);
      $('[data-zoom="0"]').textContent=Math.round(zoom*100)+'%';
      $('[data-zoom="-1"]').disabled=zoom<=.75;
      $('[data-zoom="1"]').disabled=zoom>=2.5;
    };
  }
  function clearPdf(){
    ready=false;
    viewer.destroyDocument();
    if(task)task.destroy().catch(()=>{});
    task=null;
  }
  async function load(print){
    const token=++generation;
    const url=print?source.printPdf:original;
    file.textContent=print?'省纸版 PDF':'原卷 PDF';
    file.hidden=!url;
    if(url)file.href=url;
    flash(print?'':'省纸版暂不可用，已切换到完整原卷。');
    getIndex().then(index=>{
      if(token!==generation)return;
      pages=index[row.paper]?.[print?'print':'original']||[];
      enableJumps();
    });
    try{
      if(!url)throw Error();
      const js=await loadPdfJs();
      if(token!==generation)return;
      task=openPdfDocument(js,url,'exam-review');
      const pdf=await task.promise;
      if(token!==generation)return;
      count=pdf.numPages;
      await viewer.open(pdf,{page:pages.find(n=>Number.isInteger(n)&&n>=1&&n<=count)||1});
      if(token!==generation)return;
      ready=true;
      for(const b of buttons)b.disabled=false;
      enableJumps();
    }catch{
      if(token!==generation)return;
      clearPdf();
      if(print&&original&&original!==url)return load(false);
      label.textContent='未载入';
      flash(url?'试卷暂时无法显示，可点上方 PDF 链接打开。':'暂未找到对应原卷。');
    }
  }
  let width=0;
  const resize=new ResizeObserver(()=>{
    if(pane.clientWidth===width||!review.open)return;
    width=pane.clientWidth;
    if(ready)viewer.resize();
  });
  function close(){
    if(!review.isConnected)return;
    generation++;
    resize.disconnect();
    clearPdf();
    viewer.destroy();
    review.close();
    review.remove();
  }
  review.oncancel=e=>{e.preventDefault();close()};
  $('.review-back').onclick=close;
  $('.review-edit').onclick=()=>{close();edit()};
  document.body.append(review);
  review.showModal();
  resize.observe(pane);
  load(Boolean(source?.printPdf));
}
