import {practiceBridge,practiceKey} from './practice-links.js?v=1';
import {yearPicker} from './year-picker.js?v=1';
let picker;
import {createCropLoader,cropMarkup} from './pdf-crops.js?v=5';
import {applyPastScope} from './past-scope.js?v=1';
import {shuffle,chapterMatches} from './core.js?v=15';
import {Stopwatch} from './stopwatch.js?v=9';
import {applyClassification,linkedChapters} from './classification.js?v=15';
import {improveMath,renderMath} from './math-format.js?v=9';
import {archivePapers,inYearRange,validateArchive} from './paper-archive.js?v=16';
import {account,mountAccountLink} from './account-client.js';
import {notePlaceholder,mountNotes} from './question-notes.js?v=9';
import {ContinuousPdfViewer,loadPdfJs,openPdfDocument,warmPdfControls} from './continuous-pdf.js?v=5';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const math=renderMath;
let layout={},data,archive,chapters,stage='P1',yearFrom='',yearTo='',month='',chapter=[],record='all',query='',page=1;
let allowCrossChapter=false,showAllScopes=false,order=new Map();
const filterKey='pure-past-filters-v1';
let practiceRecord='all';
const extraUnits={P4:'WMA14',S1:'WST01',M1:'WME01'};
const loadedUnits=new Set();
let extraCatalog=null,stageChange=0,extraChapterMigration={};
const extraSaved=new Set(readList('pure-extra-saved-v1')),extraDone=new Set(readList('pure-extra-done-v1'));
function readList(key){try{const value=JSON.parse(localStorage.getItem(key));return Array.isArray(value)?value:[];}catch{return [];}}
let linked=new Map(),changeLink;
const linkedRow=q=>linked.size?linked.get(practiceKey(q)):undefined;
const isSaved=q=>linkedRow(q)?.saved??(q.extra?extraSaved.has(q.id):state.saved.includes(q.id));
const isDone=q=>linkedRow(q)?.done??(q.extra?extraDone.has(q.id):state.done.includes(q.id));
function examNotes(q){
 const notes=linkedRow(q)?.notes;
 if(!notes?.length)return '';
 return '<section class="exam-notes">'+notes.map(n=>'<small>整卷备注 · '+esc(n.date)+'</small>'+esc(n.text)).join('\n')+'</section>';
}
const SIZE=4,opened=new Set();let state={saved:[],done:[]};
try{const v=JSON.parse(localStorage.getItem('pure-past-records-v1'));if(v&&Array.isArray(v.saved)&&Array.isArray(v.done))state=v;}catch{}
let recordBusy=false, accountPending=true;
const isGuest=()=>accountPending||account.enabled&&!account.user;
async function save(){if(account.enabled){if(!account.user)throw Error('游客可以浏览真题；登录后才能收藏或保存已做记录。');try{await account.commitState('past',state);}catch(e){state=account.getState('past');render();throw e;}return;}try{localStorage.setItem('pure-past-records-v1',JSON.stringify(state));}catch{alert('本浏览器未允许保存记录。');}}
function scopeControls(){
 $('#past-p3-scope').hidden=false;$('#past-cross-scope').hidden=true;
 $('#past-all-mode-label').hidden=!Object.hasOwn(extraUnits,stage);
 $('#past-all-mode').checked=showAllScopes;
 $('#past-targeted-practice').checked=!allowCrossChapter&&!showAllScopes;$('#past-p3-cross-chapter').checked=allowCrossChapter;
 $('#past-cross-chapter').checked=allowCrossChapter;
 $('#past-scope-help').textContent=showAllScopes?'显示所有题目，包括尚未确认章节的题目。':allowCrossChapter?'包含所选章节即可，也可能需要其他未选章节的知识。':'整道题的必需考点都须在勾选范围内。';
}
function options(){
 const archiveLink=$('#math-full-nav');
 if(archiveLink)archiveLink.href=`extra-papers.html?unit=${stage}&view=archive`;
 $('#math-analysis-nav').href=`analysis.html?unit=${stage}`;
 $('#math-books-nav').href=`books.html?unit=${stage}`;
 $('#past-all-nav').href=`past.html?stage=${stage}`;
 $('#past-saved-nav').href=`past.html?stage=${stage}&record=saved`;
 for(const [id,active] of [['past-all-nav',record!=='saved'],['past-saved-nav',record==='saved']]){
  if(active)$('#'+id).setAttribute('aria-current','page');else $('#'+id).removeAttribute('aria-current');
 }
 scopeControls();
 $('#past-all-nav').classList.toggle('active',record!=='saved');$('#past-saved-nav').classList.toggle('active',record==='saved');
 const counts=chapterCounts(questionContext());
 $('#past-chapter').innerHTML=chapters[stage].map(c=>`<div class="chapter-row"><button class="chapter-pick ${chapter.includes(c.id)?'selected':''}" data-past-chapter="${c.id}" aria-pressed="${chapter.length===1&&chapter[0]===c.id}"><span>${c.id} · ${esc(c.zh)}<small class="chapter-english" lang="en">${esc(c.title)}</small></span><small data-chapter-count="${c.id}" title="涉及本章的题目（含跨章节）">${counts.get(c.id)}</small></button><label class="chapter-add"><input type="checkbox" value="${c.id}" ${chapter.includes(c.id)?'checked':''} aria-label="多选第${c.id}章"></label></div>`).join('');
 const papers=archivePapers(archive,{stage,from:yearFrom,to:yearTo,month,query}).filter(p=>!picker||picker.includes(p.year));
 const row=p=>{
  const local=p.pdf.startsWith('assets/');
  const open=local
   ? `<button class="text-button" data-doc="${p.pdf}" data-title="${esc(p.title)}">查看整卷试题 ↗</button> <button class="text-button" data-doc="${p.markScheme}" data-title="${esc(p.title)} · 官方评分标准">官方评分标准</button>`
   : `<a href="${p.pdf}" target="_blank" rel="noopener">打开题卷 PDF</a> · <a href="${p.markScheme}" target="_blank" rel="noopener">打开评分标准 PDF</a>`;
  const external=local?'':' target="_blank" rel="noopener"';
  return `<div class="paper-row"><b>${esc(p.title)}</b><br>${open} <a class="text-button" href="${p.pdf}" download${external}>下载题卷 PDF</a> <a class="text-button" href="${p.markScheme}" download${external}>下载评分标准 PDF</a><small>${p.questionPracticeAvailable?'附逐题官方答案与得分点':'整卷原件及官方评分标准'}</small></div>`;
 };
 $('#paper-directory-title').textContent=`历年整卷档案 · ${stage} · 当前筛选${papers.length}套`;
 $('#paper-directory').innerHTML=papers.map(row).join('')||'<p>此筛选下没有整卷档案。</p>';
 $('#archive-count').textContent=`${stage} · ${data.questions.filter(q=>q.stage===stage).length}道逐题练习`;

}
function questionContext(){
 const term=query.trim().toLowerCase();
 return data.questions.filter(q=>q.stage===stage&&(!picker||picker.includes(q.year))&&inYearRange(q.year,yearFrom,yearTo)&&(!month||q.month===+month)&&(!term||[q.id,q.titleZh,q.paper,q.searchText,...q.topics,...chapters[stage].filter(c=>linkedChapters(q).includes(c.id)).flatMap(c=>[c.zh,c.title,'第'+c.id+'章'])].join(' ').toLowerCase().includes(term)));
}
function chapterCounts(questions){
 return new Map(chapters[stage].map(c=>[c.id,questions.filter(q=>chapterMatches(q,[c.id],true)).length]));
}
function pool(questions=questionContext()){
 return questions.filter(q=>((q.extra&&showAllScopes)||((!q.extra||allowCrossChapter||q.scopeComplete)&&chapterMatches(q,chapter,allowCrossChapter)))&&(record==='all'||record==='saved'&&isSaved(q)||record==='done'&&isDone(q)||record==='undone'&&!isDone(q))).sort((a,b)=>order.get(a.id)-order.get(b.id));
}
function solutionSections(q){if(!q.solutionSections?.length)return `<p>${esc(improveMath(q.solutionZh)).replace(/\n/g,'</p><p>')}</p>`;return q.solutionSections.map(s=>`<section class="past-answer-section"><h4>${esc(s.label)}</h4>${s.approach?`<p class="answer-approach"><b>思路：</b>${esc(improveMath(s.approach))}</p>`:''}<ol class="solution-steps">${s.steps.map(t=>`<li>${esc(improveMath(t))}</li>`).join('')}</ol></section>`).join('');}
// Render the question crop from the original PDF and keep older images as a fallback.
function questionImages(q,p){return (layout[q.id]||q.pages).map(v=>{
 const label=`${p.title} 原卷第${q.number}题，第${v.page}页；点击查看完整原页`;
 const source=v.pdf||p.pdf;
 const image=v.image?`<img src="${v.image}" width="${v.width}" height="${v.height}" loading="lazy" decoding="async" alt="${esc(label)}">`:'';
 let preview=image;
 if(v.crop){
  const [x,y,w,h]=v.crop,ratio=(v.width*w)/(v.height*h);
  const usePdf=v.renderFromPdf||source.startsWith('assets/');
  const cropImage=v.image?`<span class="past-crop" ${usePdf?'data-crop-fallback hidden':''} style="aspect-ratio:${ratio}"><img src="${v.image}" loading="lazy" decoding="async" alt="${esc(label)}" style="width:${100/w}%;max-width:none;left:${-100*x/w}%;top:${-100*y/h}%"></span>`:'';
  const canvas=usePdf?cropMarkup({pdf:source,page:v.page,crop:v.crop,width:v.width,height:v.height,preview:v.preview},esc(label)):'';
  preview=canvas+cropImage;
 }
 return `<figure><button class="past-image-link" data-doc="${source}" data-page="${v.page}" data-title="${esc(p.title)} · Q${q.number}" aria-label="${esc(label)}">${preview}</button></figure>`;
}).join('');}
function officialMarkScheme(q,p){
 const images=(q.markSchemePages||[]).map(v=>{const label=`${p.title} 第${q.number}题官方评分标准，第${v.sourcePage||v.page}页`;return `<figure><button class="past-image-link" data-doc="${p.markScheme}" data-page="${v.sourcePage||v.page}" data-title="${esc(p.title)} · Q${q.number} · 官方评分标准" aria-label="${esc(label)}">${cropMarkup(v,esc(label))}</button></figure>`;}).join('');
 return `<div class="official-scheme-images">${images}</div>`;
}
const cropObserver=createCropLoader();
let typeRequest;
function typeSummary(q){
 if(!['P1','P2','P3'].includes(q.stage))return '';
 return `<p hidden class="past-required-scope" data-exam-type="${esc(practiceKey(q))}"></p>`;
}
async function showTypes(nodes){
 try{
  typeRequest??=fetch('data/exam-types.json?v=3').then(r=>{
   if(!r.ok)throw new Error('HTTP '+r.status);
   return r.json();
  });
  const types=await typeRequest;
  for(const node of nodes){
   const [paper,num]=node.dataset.examType.split('#');
   const labels=types[paper]?.[Number(num)-1];
   if(!labels?.length)continue;
   node.innerHTML='<b>题型：</b>'+labels.map(esc).join(' · ');
   node.hidden=false;
  }
 }catch(error){typeRequest=null;console.warn('题型暂未加载',error);}
}
function mountPdfCrops(root){
 if(!root?.querySelectorAll)return;
 const pending=root.querySelectorAll('.past-solution:not([hidden]) [data-exam-type][hidden]');
 if(pending.length)showTypes(pending);
 for(const canvas of root.querySelectorAll('[data-pdf-crop]:not([data-ready])'))cropObserver.observe(canvas);
}
function scopeSummary(q){return `<p class="past-required-scope"><b>${q.extra&&!q.scopeComplete?'已识别的章节：':'所需章节：'}</b>${chapters[q.stage].filter(c=>q.requiredChapters.includes(c.id)).map(c=>`第${c.id}章 ${esc(c.zh)}`).join('、')}</p>`;}
function extraImages(files,title){
 return files.map(([name,width,height,page])=>`<figure><a class="past-image-link" href="assets/extra-practice/${name}?v=clear1&rev=2" target="_blank" rel="noopener"><img src="assets/extra-practice/${name}?v=clear1&rev=2" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${esc(title)} · 原卷第 ${page} 页"></a></figure>`).join('');
}
function extraCard(q,p){
 const saved=isSaved(q),done=isDone(q),expanded=opened.has(q.id);
 return `<article class="question-card past-card" data-id="${q.id}" id="question-${q.id}">
 <div class="card-head"><div class="card-meta"><span class="q-number">Question ${q.number}</span><span class="tag">${esc(p.title)}</span></div><div class="card-actions"><button class="small-action" data-save="${q.id}" aria-pressed="${saved}">${saved?'已收藏':'收藏'}</button><button class="small-action" data-done="${q.id}" aria-pressed="${done}">${done?'已做':'未做'}</button></div></div>
 <div class="past-images">${extraImages(q.crops,'题目')}</div>
 <div class="card-footer"><button class="answer-toggle" data-answer="${q.id}" aria-expanded="${expanded}" aria-controls="solution-${q.id}">${expanded?'收起答案':'查看官方答案'}</button><a href="${p.pdf}#page=${q.sourcePages[0]}" target="_blank" rel="noopener">查看完整版题目</a><a href="${p.markScheme}" target="_blank" rel="noopener">完整评分标准</a></div>
 <section class="past-solution" id="solution-${q.id}" ${expanded?'':'hidden'}><h3>官方答案与评分标准</h3>${typeSummary(q)}${q.topics.length?scopeSummary(q):''}<p class="past-source">来源：${esc(p.title)} · ${extraUnits[q.stage] || "WMA1"+q.stage[1]}/01</p>
 <div class="official-scheme-images">${extraImages(q.answerCrops,'官方评分标准')}</div>${q.answerCrops.length?'':`<a href="${p.markScheme}" target="_blank" rel="noopener">打开完整评分标准核对本题</a>`}</section>${examNotes(q)}</article>`;
}
function card(q){const p=data.papers.find(p=>p.id===q.paper),saved=isSaved(q),done=isDone(q),official=q.officialMarkScheme&&q.markSchemePages?.length,guest=isGuest();if(q.extra)return extraCard(q,p);return `<article class="question-card past-card" data-id="${q.id}" id="question-${q.id}"><div class="card-head"><div class="card-meta"><span class="q-number">Question ${q.number}</span><span class="tag">${q.stage} · 真题</span><span class="q-id">${q.id}</span></div><div class="card-actions"><button class="small-action" data-save="${q.id}" aria-pressed="${saved}" ${guest&&!linkedRow(q)?'disabled title="登录后可收藏"':''}>${saved?'已收藏':'收藏'}</button><button class="small-action" data-done="${q.id}" aria-pressed="${done}" ${guest&&!linkedRow(q)?'disabled title="登录后可保存"':''}>${done?'已做':'未做'}</button></div></div><div class="past-images">${questionImages(q,p)}</div><div class="card-footer"><button class="answer-toggle" data-answer="${q.id}" aria-expanded="${opened.has(q.id)}" aria-controls="solution-${q.id}">${opened.has(q.id)?'收起答案':official?'查看官方答案':'查看解析'}</button><button class="text-button" data-doc="${p.pdf}" data-page="${q.sourcePages[0]}" data-title="${esc(p.title)} · Q${q.number}">查看完整版题目</button><button class="text-button" data-doc="${p.markScheme}" data-title="${esc(p.title)} · 官方评分标准">完整评分标准</button>${q.marks?`<span class="total-marks">Total <strong>${q.marks}</strong> marks</span>`:''}</div><section class="past-solution" id="solution-${q.id}" ${opened.has(q.id)?'':'hidden'}><h3>${official?'官方答案与评分标准':'中文分步解答'}</h3>${typeSummary(q)}${scopeSummary(q)}<p class="question-coverage"><b>考查范围：</b>${q.stage} · ${chapters[q.stage].filter(c=>linkedChapters(q).includes(c.id)).map(c=>`第${c.id}章 ${esc(c.zh)}`).join('、')}<br><b>主要考点：</b>${q.topics.map(esc).join('、')}</p><p class="past-source">来源：${esc(p.title)} · WMA1${q.stage.slice(1)}/01 · Question ${q.number}。题面及原图保持原样。</p>${official?officialMarkScheme(q,p):solutionSections(q)}<p class="past-source">${esc(q.verification)}${official?'':'。如需核对官方得分点，请打开本卷评分标准。'}</p></section>${examNotes(q)}${guest?'<section class="guest-save-note"><p class="note-status"><a href="account.html">登录后可保存收藏、已做记录和个人备注</a></p></section>':notePlaceholder(q.id)}</article>`;}
function render(){
 cropObserver.disconnect();
 try{sessionStorage.setItem(filterKey,JSON.stringify({stage,years:picker?.years,yearFrom,yearTo,month,chapter,query,allowCrossChapter,practiceRecord,showAllScopes,chapterVersion:2}));}catch{}
 const context=questionContext(),list=pool(context),counts=chapterCounts(context);
 for(const node of $('#past-chapter').querySelectorAll?.('[data-chapter-count]')||[]){
  node.textContent=counts.get(Number(node.dataset.chapterCount));
 }
 const pages=Math.max(1,Math.ceil(list.length/SIZE));page=Math.min(page,pages);
 $('#past-results').innerHTML=`<div class="result-row"><span>${stage} · ${chapter.length===chapters[stage].length?'全部章节':chapter.length?chapter.map(c=>'第'+c+'章').join('、'):'未选择章节'} · 当前筛选 <strong>${list.length}</strong> 道题</span><span class="past-stats">当前筛选已做 ${list.filter(isDone).length} / ${list.length}</span></div>${list.length?list.slice((page-1)*SIZE,page*SIZE).map(card).join(''):'<div class="empty"><h2>没有符合条件的真题</h2><p>请调整年份、章节或关键词。</p></div>'}<div class="pagination"><button class="secondary" data-turn="-1" ${page<=1?'disabled':''}>← 上一页</button><span>第 ${page} / ${pages} 页</span><button class="secondary" data-turn="1" ${page>=pages?'disabled':''}>下一页 →</button></div>`;
 const first=document.querySelector('.past-images img');if(first){first.fetchPriority='high';first.loading='eager';}
 for(const panel of $('#past-results').querySelectorAll?.('.past-solution:not([hidden])')||[])math(panel);mountPdfCrops($('#past-results'));Promise.resolve(mountNotes($('#past-results'))).catch(error=>console.error(error));}
function reset(){picker?.set([]);showAllScopes=Object.hasOwn(extraUnits,stage);allowCrossChapter=false;yearFrom=yearTo=month=query='';chapter=chapters[stage].map(c=>c.id);record=practiceRecord='all';page=1;$('#past-year-from').value=$('#past-year-to').value='';$('#past-month').value='';$('#past-record').value='all';$('#past-search').value='';options();render();}
const watch=new Stopwatch();let timerKey=null,timerTick=null;
function drawTimer(){const el=$('#timer-value');if(!el)return;el.value=watch.format();el.textContent=watch.format();$('#timer-start').disabled=watch.running;$('#timer-start').textContent=watch.milliseconds>0?'继续':'开始';$('#timer-pause').disabled=!watch.running;}
function persistTimer(){if(!timerKey)return;try{sessionStorage.setItem('pure-paper-timer:'+timerKey,JSON.stringify({milliseconds:watch.milliseconds}));}catch{}}
function pauseTimer(){watch.pause();clearInterval(timerTick);timerTick=null;persistTimer();drawTimer();}
function chooseTimer(url){const paper=archive.papers.find(p=>p.pdf===url||p.markScheme===url),external=data.externalPapers.find(p=>p.url===url||p.markScheme===url),key=paper?.id||(external?`external-${external.stage}-${external.year}-${external.month}`:url);if(key===timerKey){drawTimer();return;}pauseTimer();timerKey=key;let ms=0;try{ms=JSON.parse(sessionStorage.getItem('pure-paper-timer:'+key))?.milliseconds||0;}catch{}watch.restore(ms);drawTimer();}
let pdfjs=null,loadingTask=null,scale=1,token=0;
const viewer=new ContinuousPdfViewer({container:$('#reader-scroll'),pagesRoot:$('#reader-pages'),pageLabel:$('#reader-page'),error:error=>{console.error(error);$('#reader-message').textContent='部分页面暂时无法显示，可打开原文件阅读。';}});
async function openDoc(url,title,start=1){account.activity('book','past').catch(()=>{});const n=++token;chooseTimer(url);if(!$('#past-reader').open)$('#past-reader').showModal();$('#reader-title').textContent=title;$('#reader-download').href=url;$('#reader-source').href=url+'#page='+start;$('#reader-message').textContent='正在读取原文件…';viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;scale=1;$('#reader-zoom').textContent='适合宽度';$('#reader-page').textContent='—';
 try{pdfjs??=await loadPdfJs();if(n!==token)return;loadingTask=openPdfDocument(pdfjs,url);const next=await loadingTask.promise;if(n!==token){next.destroy();return;}$('#reader-message').textContent='';await viewer.open(next,{page:start,zoom:scale});}catch(e){if(n!==token)return;$('#reader-message').textContent='内嵌阅读暂未载入，可点击“原文件”用浏览器打开。';console.error(e);}}
async function loadBank(){
 const read=async(path,optional=false)=>{
  const response=await fetch(path);
  if(!response.ok){
   if(optional)return null;
   throw Error('题库文件不可用：'+path);
  }
  return response.json();
 };
 const stages=['P1','P2','P3'];
 const [bank,chapterIndex,papers,pictureLayout,classification,stageScopes]=await Promise.all([
  read('data/past-bank.json?v=22'),
  read('data/maths-chapters.json?v=1'),
  read('data/paper-archive.json?v=18'),
  read('data/past-layout.json?v=21',true),
  read('data/classification.json?v=15'),
  Promise.all(stages.map(unit=>read(`data/${unit.toLowerCase()}-past-scope.json?v=1`)))
 ]);
 const scopes=Object.fromEntries(stages.map((unit,index)=>[unit,stageScopes[index]]));
 data=applyPastScope(applyClassification(bank,classification),scopes);
 archive=validateArchive(papers);
 chapters=chapterIndex;
 layout=pictureLayout?.questions||{};
}
function readExtraUnit(unit){
 const read=async url=>{const response=await fetch(url);if(!response.ok)throw Error('无法载入 '+unit);return response.json();};
 extraCatalog??=Promise.all([read('data/extra-papers.json?v=2'),read('data/extra-topics.json?v=3'),read('data/archive-supplement.json?v=1').catch(()=>({})),read('data/extra-downloads.json?v=5').catch(()=>({}))]).catch(error=>{extraCatalog=null;throw error;});
 return Promise.all([extraCatalog,read(`data/extra-practice-${unit}.json?v=8`).catch(error=>{if(extraUnits[unit])throw error;return {};})]);
}
async function loadExtraUnit(unit,preload){
 if(loadedUnits.has(unit))return;
 let pack=preload;
 if(!pack && !chapters[unit])pack=await window.practicePack?.(unit);
 if(loadedUnits.has(unit))return;
 if(pack?.extra){
  data.questions.push(...pack.questions);data.papers.push(...pack.papers);
  data.externalPapers.push(...pack.external);archive.papers.push(...pack.archive);
  if(pack.chapters)chapters[unit]=pack.chapters;
  pack=pack.extra;
 }else if(!chapters[unit]&&!extraUnits[unit]){
  // A partial deployment may still have the full archive as fallback.
  const old={data,archive,chapters};
  await loadBank();
  const full=data,allPapers=archive,allChapters=chapters;
  data=old.data;archive=old.archive;chapters=old.chapters;
  data.questions.push(...full.questions.filter(q=>q.stage===unit));
  data.papers.push(...full.papers.filter(q=>q.stage===unit));
  archive.papers.push(...allPapers.papers.filter(q=>q.stage===unit));chapters[unit]=allChapters[unit];
 }
 const [[catalog,topics,supplement,downloads],bank]=await (pack||readExtraUnit(unit));
 if(loadedUnits.has(unit))return;
 if(extraUnits[unit])chapters[unit]=topics[unit].map(([zh,title],i)=>({id:i+1,zh,title}));
 extraChapterMigration=topics.legacy;
 for(const entry of [...(catalog[unit]||[]),...(supplement[unit]||[])]){
  const id=`${unit}-${entry.year}-${entry.month}-${entry.paper || 'base'}`;
  if(!bank[id]&&!extraUnits[unit])continue;
  const title=`${unit} · ${entry.year}年${entry.month}月${entry.paper?' · '+entry.paper+'卷':''}`;
  const paper={...entry,id,title,stage:unit,variant:entry.paper,pdf:downloads[id]?.downloadQp||entry.qp,markScheme:downloads[id]?.downloadMs||entry.ms,extra:true};
  archive.papers.push(paper);data.papers.push(paper);
  for(const row of bank[id]||[]){
   const requiredChapters=(row.topics||[]).filter(id=>chapters[unit][id-1]);
   const q={id:`${id}-${row.n}`,stage:unit,year:entry.year,month:entry.month,paper:id,number:row.n,extra:true,
    chapters:requiredChapters,requiredChapters,scopeComplete:row.scopeComplete===true,topics:requiredChapters.map(c=>chapters[unit][c-1].zh),
    crops:row.q,answerCrops:row.a,sourcePages:[row.qPage]};
   data.questions.push(q);
  }
 }
 const ids=data.questions.filter(q=>q.stage===unit).map(q=>q.id);
 shuffle(ids).forEach((id,index)=>order.set(id,index));
 loadedUnits.add(unit);
}
async function init(){try{
 const params=new URLSearchParams(location.search),directId=params.get('q');
 let previous={};
 if(!['q','year','chapters','mode'].some(key=>params.has(key))){
  try{previous=JSON.parse(sessionStorage.getItem(filterKey))||{};}catch{}
 }
 const requestedStage=params.get('stage')||(/^(P[1-4]|S1|M1)-/.test(directId||'')?directId.slice(0,2):previous.stage);
 const initialUnit=['P1','P2','P3','P4','S1','M1'].includes(requestedStage)?requestedStage:stage;
 const firstPack=await window.practicePack?.(initialUnit);
 if(firstPack){
  data={questions:[],papers:[],externalPapers:[]};archive={papers:[]};chapters={};
  await loadExtraUnit(initialUnit,firstPack);
 }else{
  const [,preload]=await Promise.all([loadBank(),readExtraUnit(initialUnit)]);
  await loadExtraUnit(initialUnit,preload);
 }
 const years=[...new Set([2019,2020,2021,2022,2023,2024,2025,2026,...archive.papers.map(p=>p.year)])].sort((a,b)=>a-b);for(const id of ['past-year-from','past-year-to'])$('#'+id).innerHTML='<option value="">不限</option>'+years.map(y=>`<option>${y}</option>`).join('');order=new Map(shuffle(data.questions.map(q=>q.id)).map((id,i)=>[id,i]));if(innerWidth<=650)$('#past-filters').open=false;
 if(Object.hasOwn(chapters,requestedStage))stage=requestedStage;
 const all=chapters[stage].map(c=>c.id),requestedChapters=params.get('chapters');
 let selection=requestedChapters&&/^\d+(,\d+)*$/.test(requestedChapters)?[...new Set(requestedChapters.split(',').map(Number))]:(previous.stage===stage?previous.chapter:undefined);
 if(!requestedChapters&&previous.chapterVersion!==2&&extraChapterMigration[stage]&&Array.isArray(selection)){
  const legacy=extraChapterMigration[stage];
  selection=selection.length===legacy.length?all:[...new Set(selection.flatMap(id=>legacy[id-1]||[]))];
 }
 chapter=Array.isArray(selection)&&selection.every(id=>all.includes(id))?selection:all;
 const requestedYear=params.get('year');
 yearFrom=years.includes(Number(requestedYear??previous.yearFrom))?String(requestedYear??previous.yearFrom):'';
 yearTo=years.includes(Number(requestedYear??previous.yearTo))?String(requestedYear??previous.yearTo):'';
 month=['1','6','10'].includes(previous.month)?previous.month:'';
 query=directId??(typeof previous.query==='string'?previous.query:'');
 allowCrossChapter=params.get('mode')==='cross'||previous.allowCrossChapter===true;
 showAllScopes=Object.hasOwn(extraUnits,stage)&&!allowCrossChapter&&!requestedChapters&&
  (previous.stage!==stage||previous.showAllScopes===true||(previous.showAllScopes==null&&chapter.length===all.length));
 practiceRecord=['done','undone'].includes(previous.practiceRecord)?previous.practiceRecord:'all';
 if(['done','undone'].includes(params.get('record')))practiceRecord=params.get('record');
 record=params.get('record')==='saved'?'saved':practiceRecord;
 const rangeBox=document.querySelector('.past-year-range');
 if(rangeBox){
  picker=yearPicker(rangeBox,years,previous.years||years.filter(y=>inYearRange(y,yearFrom,yearTo)),()=>{
    yearFrom=yearTo='';page=1;options();render();
  });
  rangeBox.hidden=true;
 }
 $('#past-record').value=record;$('#past-stage').value=stage;$('#past-year-from').value=yearFrom;$('#past-year-to').value=yearTo;$('#past-month').value=month;$('#past-search').value=query;options();render();
 const from=$('#past-year-from'),to=$('#past-year-to');
 for(const input of [from,to])input.addEventListener('change',()=>{
  if(from.value&&to.value&&Number(from.value)>Number(to.value)){
   if(input===from)to.value=from.value;else from.value=to.value;
  }
  yearFrom=from.value;yearTo=to.value;picker?.set(years.filter(y=>inYearRange(y,yearFrom,yearTo)));page=1;options();render();
 });
 function switchRecord(value){
  record=value;
  if(value!=='saved')practiceRecord=value;
  if(location.href){
   const url=new URL(location.href);
   if(record==='saved')url.searchParams.set('record','saved');else url.searchParams.delete('record');
   history.replaceState(history.state,'',url);
  }
  $('#past-record').value=value;
  page=1;options();render();
 }
 $('#past-all-nav').addEventListener('click',event=>{
  if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(record==='saved')switchRecord(practiceRecord);
 });
 $('#past-saved-nav').addEventListener('click',event=>{
  if(event?.button||event?.ctrlKey||event?.metaKey||event?.shiftKey||event?.altKey)return;
  event?.preventDefault();switchRecord('saved');
 });
 $('#past-record').addEventListener('change',event=>switchRecord(event.target.value));
 $('#past-chapter').addEventListener('click',e=>{const b=e.target.closest('[data-past-chapter]');if(!b)return;chapter=[+b.dataset.pastChapter];showAllScopes=false;page=1;options();render();});
 $('#past-chapter').addEventListener('change',()=>{chapter=[...document.querySelectorAll('#past-chapter input:checked')].map(x=>+x.value);showAllScopes=false;page=1;options();render();});
 for(const id of ['past-all','past-clear'])$('#'+id).addEventListener('click',()=>{chapter=id==='past-all'?chapters[stage].map(c=>c.id):[];showAllScopes=false;page=1;options();render();});
 $('#past-stage').addEventListener('change',async e=>{
  const unit=e.target.value,request=++stageChange;
  try{
   await loadExtraUnit(unit);
   if(request!==stageChange)return;
   stage=unit;const previousRecord=record;reset();
   if(previousRecord==='saved')switchRecord('saved');
   if(location.href){const url=new URL(location.href);url.searchParams.set('stage',stage);url.searchParams.delete('q');url.searchParams.delete('chapters');history.replaceState(null,'',url);}
  }catch(error){if(request===stageChange){e.target.value=stage;alert(error.message);}}
 });$('#past-shuffle').addEventListener('click',()=>{order=new Map(shuffle(data.questions.map(q=>q.id)).map((id,i)=>[id,i]));page=1;render();$('#past-results').scrollIntoView({block:'start',behavior:'smooth'});});for(const [id,set] of [['past-month',v=>month=v]])$('#'+id).addEventListener('change',e=>{set(e.target.value);page=1;options();render();});$('#past-search').addEventListener('input',e=>{query=e.target.value;page=1;options();render();});$('#past-reset').addEventListener('click',reset);$('#past-cross-chapter').addEventListener('change',e=>{allowCrossChapter=e.target.checked;page=1;options();render();});for(const id of ['past-all-mode','past-targeted-practice','past-p3-cross-chapter'])$('#'+id).addEventListener('change',e=>{if(!e.target.checked)return;allowCrossChapter=id==='past-p3-cross-chapter';showAllScopes=id==='past-all-mode';page=1;options();render();});
 // Extra-paper answers are linked images, without the PDF renderer's fallback.
 document.addEventListener('error',event=>{
   const image=event.target;
   if(!image?.matches?.('.past-solution .official-scheme-images a.past-image-link > img'))return;
   const link=image.parentElement;
   const retry=document.createElement('button');
   retry.type='button';
   retry.className='text-button';
   retry.textContent=image.alt+'加载失败，点击重试';
   retry.onclick=()=>{
     const url=new URL(link.href);
     url.searchParams.set('retry',String(Date.now()));
     image.src=url.href;
     retry.replaceWith(link);
   };
   link.replaceWith(retry);
 },true);
 document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.answer){const id=b.dataset.answer;opened.has(id)?opened.delete(id):opened.add(id);const panel=$('#solution-'+id);panel.hidden=!opened.has(id);b.setAttribute('aria-expanded',String(opened.has(id)));b.textContent=opened.has(id)?'收起答案':'查看官方答案';math(panel);mountPdfCrops(panel);if(opened.has(id))account.activity('solution','past',id).catch(()=>{});}for(const [field,key] of [['save','saved'],['done','done']])if(b.dataset[field]){if(recordBusy)return;recordBusy=true;try{const id=b.dataset[field];
 const q=data.questions.find(row=>row.id===id);
 if(q&&linkedRow(q)){
  const next=!(key==='saved'?isSaved(q):isDone(q));
  changeLink(practiceKey(q),key,next);
  if(!q.extra&&account.user&&state[key].includes(id)!==next){
   state[key]=next?[...state[key],id]:state[key].filter(v=>v!==id);
   await save();
  }
  continue;
 }
 if(q?.extra){
  const set=key==='saved'?extraSaved:extraDone;
  if(set.has(id))set.delete(id);else set.add(id);
  localStorage.setItem(key==='saved'?'pure-extra-saved-v1':'pure-extra-done-v1',JSON.stringify([...set]));render();continue;
 }
 if(isGuest())continue;
 state[key]=state[key].includes(id)?state[key].filter(x=>x!==id):[...state[key],id];await save();render();}catch(error){alert(error.message);}finally{recordBusy=false;}}if(b.dataset.turn){page+=+b.dataset.turn;render();$('#past-results').scrollIntoView({block:'start'});}if(b.dataset.doc)openDoc(b.dataset.doc,b.dataset.title,+b.dataset.page||1);});
 mountAccountLink().catch(console.error).then(()=>{
  accountPending=false;
  if(typeof practiceBridge==='function'&&(account.user||!account.readSession()?.user_id)){
   fetch('data/exam-analysis.json?v=3').then(r=>r.json()).then(marks=>{
    changeLink=practiceBridge(account,marks,index=>{linked=index;render();});
   }).catch(console.error);
  }
  if(account.user)state=account.getState('past');
  else if(account.enabled)state={saved:[],done:[]};
  document.body.classList.toggle('guest-mode',account.enabled&&!account.user);
  if(account.enabled){
   account.addEventListener('records',()=>{state=account.getState('past');render();});
   account.activity('visit','past').catch(()=>{});
  }
  render();
 });
 $('#timer-start').addEventListener('click',()=>{watch.start();clearInterval(timerTick);timerTick=setInterval(()=>{drawTimer();persistTimer();},250);drawTimer();});$('#timer-pause').addEventListener('click',pauseTimer);$('#timer-reset').addEventListener('click',()=>{pauseTimer();watch.reset();persistTimer();drawTimer();});window.addEventListener('pagehide',pauseTimer);
 warmPdfControls(document);
 $('#reader-close').addEventListener('click',()=>$('#past-reader').close());$('#reader-prev').addEventListener('click',()=>viewer.go(viewer.current-1));$('#reader-next').addEventListener('click',()=>viewer.go(viewer.current+1));$('#reader-plus').addEventListener('click',()=>{scale=Math.min(2.5,scale+.2);viewer.setZoom(scale);$('#reader-zoom').textContent=Math.round(scale*100)+'%';});$('#reader-minus').addEventListener('click',()=>{scale=Math.max(.6,scale-.2);viewer.setZoom(scale);$('#reader-zoom').textContent=scale===1?'适合宽度':Math.round(scale*100)+'%';});$('#reader-full').addEventListener('click',async()=>{const el=$('#past-reader'),on=el.classList.toggle('expanded');$('#reader-full').textContent=on?'退出全屏':'全屏阅读';try{if(on&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!on&&document.fullscreenElement)await document.exitFullscreen();}catch{}viewer.resize();});$('#past-reader').addEventListener('close',()=>{pauseTimer();token++;viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;$('#past-reader').classList.remove('expanded');$('#reader-full').textContent='全屏阅读';if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>{if($('#past-reader').open)viewer.resize();},150);});}catch(e){console.error(e);$('#past-results').textContent=account.error?.message||'题库未能载入，请刷新页面重试。';}}
init();
