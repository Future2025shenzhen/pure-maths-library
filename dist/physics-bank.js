import {readerEdition} from './paper-edition.js';
import {mountResume} from './practice-records.js?v=1';
import {practiceLinks,mountBankRange} from './answer-launch.js?v=3';
let quickRange;
import {offerSpeedQuiz} from './mcq.js?v=5';
import {validAnswer} from './mcq-session.js?v=3';
import {yearPicker} from './year-picker.js?v=2';
let picker;
import {loadPracticeData} from './practice-data.js?v=5';
import {createCropLoader,cropMarkup} from './pdf-crops.js?v=6';
import {physicsPapers,limitPhysicsBank} from './physics-scope.js?v=1';
import {shuffle} from './core.js?v=15';
import {ContinuousPdfViewer,loadPdfJs,openPdfDocument,warmPdfControls} from './continuous-pdf.js?v=5';
import {account,mountAccountLink} from './account-client.js';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const seasons={m:'2–3月',s:'5–6月',w:'10–11月'},groups=Object.fromEntries(physicsPapers.map(n=>[`paper${n}`,`Paper ${n}`]));
let bank,taxonomy,group='paper2',year='',session='',record='all',query='',allowCross=false,showAllScopes=true,selectedSections=[],limit=8,order=new Map();
const filterKey='pure-physics-filters-v1';
let practiceRecord='all';
let practiceData, searchReady=false, loadingSearch;
let accountPending=true;
const guest=()=>accountPending||account.enabled&&!account.user;
let state={saved:[],done:[]},notes={};const opened=new Set();
try{const value=JSON.parse(localStorage.getItem('pure-physics-records-v1')||'{}');if(Array.isArray(value.saved)&&Array.isArray(value.done))state=value}catch{}
try{const value=JSON.parse(localStorage.getItem('pure-physics-notes-v1')||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))notes=value}catch{}
function saveState(){if(guest())return;localStorage.setItem('pure-physics-records-v1',JSON.stringify(state));}
function saveNotes(){if(guest())return;localStorage.setItem('pure-physics-notes-v1',JSON.stringify(notes));}
function allSectionIds(){return taxonomy.chapters.flatMap(chapter=>chapter.sections.map(section=>section.id));}
function indexedSections(question){return question.requiredSections||[];}
function selectedMatch(question){
 if(showAllScopes)return true;
 const required=indexedSections(question);
 if(!selectedSections.length||!required.length)return false;
 return allowCross?required.some(id=>selectedSections.includes(id)):
  question.scopeComplete===true&&required.every(id=>selectedSections.includes(id));
}
const searchCache=new WeakMap();
function searchable(question){
 if(!searchCache.has(question))searchCache.set(question,[question.id,question.year,question.number,practiceData.text(question),...indexedSections(question),...taxonomy.chapters.flatMap(c=>c.sections.filter(s=>indexedSections(question).includes(s.id)).flatMap(s=>[s.title,s.zh]))].join(' ').toLowerCase());
 return searchCache.get(question);
}
function questionContext(){const term=query.trim().toLowerCase();return bank.questions.filter(question=>question.group===group&&picker.includes(question.year)&&(!session||question.session===session)&&(!term||searchable(question).includes(term)));}
function pool(context=questionContext(),allChapters=false){
 return context.filter(question=>(allChapters||selectedMatch(question))&&(record==='all'||record==='saved'&&state.saved.includes(question.id)||record==='done'&&state.done.includes(question.id)||record==='undone'&&!state.done.includes(question.id))).sort((a,b)=>order.get(a.id)-order.get(b.id));
}

function refreshSectionCounts(context){
 const counts=new Map();
 for(const question of context)for(const id of new Set(indexedSections(question)))counts.set(id,(counts.get(id)||0)+1);
 for(const label of $('#physics-chapters').querySelectorAll('[data-involves]'))label.textContent=counts.get(label.dataset.involves)||0;
}
function sectionName(id){for(const chapter of taxonomy.chapters){const section=chapter.sections.find(item=>item.id===id);if(section)return `${id} ${section.zh}`;}return id;}
function chapterControls(){const counts=new Map(allSectionIds().map(id=>[id,bank.questions.filter(q=>q.group===group&&indexedSections(q).includes(id)).length]));$('#physics-chapters').innerHTML=taxonomy.chapters.map(chapter=>{const ids=chapter.sections.map(section=>section.id),all=ids.every(id=>selectedSections.includes(id)),some=ids.some(id=>selectedSections.includes(id));return `<section class="physics-section"><div class="physics-chapter-head"><label><input type="checkbox" data-chapter-toggle="${chapter.id}" ${all?'checked':''} ${some&&!all?'data-indeterminate="true"':''}><span>${chapter.id} · ${esc(chapter.zh)}<small class="chapter-english" lang="en">${esc(chapter.title)}</small></span></label><button type="button" class="text-button" data-chapter-only="${chapter.id}">只看本章</button></div><details open><summary>展开或收起 ${chapter.sections.length} 个小节</summary><div class="physics-section-list">${chapter.sections.map(section=>`<label><input type="checkbox" value="${section.id}" ${selectedSections.includes(section.id)?'checked':''}><span>${section.id} · ${esc(section.zh)}<small>${esc(section.title)} · 涉及 <span data-involves="${section.id}">${counts.get(section.id)}</span> 题</small></span></label>`).join('')}</div></details></section>`;}).join('');for(const input of document.querySelectorAll('[data-indeterminate]'))input.indeterminate=true;}
let pdfjs=null;const cropObserver=createCropLoader();
function cropImages(pages,title){return pages.map(page=>{const label=`${title}，原文件第${page.page}页`;return `<figure><button class="past-image-link" data-doc="${page.pdf}" data-page="${page.page}" data-title="${esc(title)}" aria-label="${esc(label)}">${cropMarkup(page,esc(label))}</button></figure>`;}).join('');}
function note(question){if(guest())return '<section class="physics-note"><p><a href="account.html">登录后可保存收藏、已做记录和个人备注</a></p></section>';return `<section class="physics-note" data-note-id="${question.id}"><details ${notes[question.id]?'open':''}><summary>我的备注${notes[question.id]?' · 编辑':' · 添加'}</summary><textarea maxlength="10000" rows="4" placeholder="记录错因、思路或需要复习的内容">${esc(notes[question.id]||'')}</textarea><small>${(notes[question.id]||'').length}/10000 · 自动保存在本机</small></details></section>`;}
function card(question){const paper=bank.papers.find(item=>item.id===question.paper),saved=state.saved.includes(question.id),done=state.done.includes(question.id),type=`Paper ${question.paperType}`,visitor=guest();return `<article class="question-card past-card" data-id="${question.id}" id="question-${question.id}"><div class="card-head"><div class="card-meta"><span class="q-number">Question ${question.number}</span><span class="tag">${type} · 真题</span><span class="q-id">${question.id}</span></div><div class="card-actions"><a class="write-answer" href="answer.html?subject=physics&amp;from=${record==='saved'?'saved':'bank'}&amp;q=${encodeURIComponent(question.id)}">在线作答</a><button class="small-action ${saved?'on':''}" data-save="${question.id}" aria-pressed="${saved}" ${visitor?'disabled title="登录后可收藏"':''}>${saved?'已收藏':'收藏'}</button><button class="small-action ${done?'on':''}" data-done="${question.id}" aria-pressed="${done}" ${visitor?'disabled title="登录后可保存"':''}>${done?'已做':'未做'}</button></div></div><div class="past-images">${cropImages(question.pages,`Physics 0625 · Question ${question.number}`)}</div><div class="card-footer"><button class="answer-toggle" data-answer="${question.id}" aria-controls="solution-${question.id}" aria-expanded="${opened.has(question.id)}">${opened.has(question.id)?'收起答案':'查看官方答案'}</button><button class="text-button" data-doc="${paper.qp}" data-page="${question.pages[0].page}" data-title="${esc(paper.title)} · Question ${question.number}">查看原题</button><button class="text-button" data-doc="${paper.ms}" data-page="${question.markSchemePages[0].page}" data-title="${esc(paper.title)} · 官方评分标准">完整评分标准</button>${question.marks?`<span class="total-marks">Total <strong>${question.marks}</strong> marks</span>`:''}</div><section class="past-solution" id="solution-${question.id}" ${opened.has(question.id)?'':'hidden'}><h3>官方答案与评分标准</h3><p class="question-coverage"><b>${question.scopeComplete?'考查范围：':'已识别的考点：'}</b>${indexedSections(question).map(sectionName).join('、')||'尚未确认'}</p><p class="physics-question-source">来源：${esc(paper.title)} · 0625/${paper.paper} · Question ${question.number}</p>${question.answer?`<p class="physics-answer-key">答案：${esc(question.answer==='Question Discounted'?'本题取消计分（Question Discounted）':question.answer)}</p>`:''}<div class="official-scheme-images">${cropImages(question.markSchemePages,`${paper.title} · Question ${question.number} · 官方评分标准`)}</div><p class="physics-question-source">${esc(question.verification)}</p></section>${note(question)}</article>`;}
function mountCrops(root=document){for(const canvas of root.querySelectorAll('[data-pdf-crop]:not([data-ready])'))cropObserver.observe(canvas);}
function offerQuiz(list) {
  const isEligible = q => q.group === 'paper2' && validAnswer(q.answer) && q.pages.length;
  const start = $('#mcq-start');
  const print=q=>readerEdition(bank.papers,q.pages[0].pdf,q.pages[0].page,'qp');
  const project=q => ({
      scheme:q.markSchemePages,qp:print(q).url,ms:q.markSchemePages?.[0]?.pdf,qPage:print(q).start,aPage:q.markSchemePages?.[0]?.page,
      topics:indexedSections(q).map(String), complete:q.scopeComplete===true, id: q.id, answer: q.answer, pages: q.pages, paper: `2${q.variant}`,
      label: `${q.year} 年 · ${seasons[q.session]} · Paper 2${q.variant} · Question ${q.number}`
    });
  const eligible=list.filter(isEligible);
  offerSpeedQuiz(start,'physics',eligible.length,()=>({
    destination:record==='saved'?'真题收藏':'物理题库',
    catalogue:()=>bank.questions.filter(isEligible).map(project),
    tiers: true,
    chapters: taxonomy.chapters.map(c=>({name:c.id+' · '+c.zh,ids:c.sections.map(s=>String(s.id))})),
    initialChapters: showAllScopes ? null : selectedSections.map(String),
    cross: !showAllScopes && allowCross,
    pool:eligible.map(project),
    renderQuestion(target, question) {
      target.innerHTML = question.pages.map(page => cropMarkup(page,esc(question.label))).join('');
      mountCrops(target);
    },
    renderScheme(target, question) {
      target.innerHTML=question.scheme.map(page=>cropMarkup(page,'官方评分标准')).join('');
      mountCrops(target);
    },
    save: guest() ? null : updates => {
      for (const key of ['saved','done']) {
        if (updates[key].length) state[key] = [...new Set([...state[key],...updates[key]])];
      }
      saveState();
    },
    refresh: render
  }));
}
function render(){
 quickRange?.sync(showAllScopes?null:new Set(selectedSections));
 $('#mcq-start').hidden = true;
 if(query.trim()&&practiceData.loadSearch&&!searchReady){
  $('#answer-start').disabled=$('#answer-draw').disabled=true;
  if(!loadingSearch){
   $('#physics-count').textContent='正在读取搜索索引…';
   loadingSearch=Promise.resolve(practiceData.loadSearch()).then(()=>{searchReady=true;render();})
    .catch(()=>{$('#physics-count').textContent='搜索暂未载入，请重新输入关键词重试。';})
    .finally(()=>{loadingSearch=null;});
  }
  return;
 }
 cropObserver.disconnect();moreObserver.disconnect();
 try{sessionStorage.setItem(filterKey,JSON.stringify({group,year,years:picker.years,session,query,allowCross,showAllScopes,selectedSections,practiceRecord}));}catch{}
 $('#physics-all-mode').checked=showAllScopes;
 $('#physics-targeted-practice').checked=!showAllScopes&&!allowCross;
 $('#physics-cross-chapter').checked=allowCross&&!showAllScopes;
 $('#physics-scope-help').textContent=showAllScopes?'显示所有题目，包括尚未确认章节的题目。':allowCross?'至少涉及一个勾选小节，也可能用到其他知识。':'整道题的必需考点都须在勾选范围内。';
 const context=questionContext();refreshSectionCounts(context);
 const list=pool(context),visible=list.slice(0,limit);
 $('#answer-start').disabled=false;
 $('#answer-draw').disabled=!list.length;
 offerQuiz(pool(context,true));
 $('#physics-count').textContent=`2019—2026 · ${list.length} 道题`;$('#physics-heading').textContent=`${groups[group]} · 逐题练习`;$('#physics-all-nav').classList.toggle('active',record!=='saved');$('#physics-saved-nav').classList.toggle('active',record==='saved');for(const [id,active] of [['physics-all-nav',record!=='saved'],['physics-saved-nav',record==='saved']]){if(active)$('#'+id).setAttribute('aria-current','page');else $('#'+id).removeAttribute('aria-current');}$('#physics-results').innerHTML=`<div class="result-row"><span>当前筛选 <strong>${list.length}</strong> 道题</span><span id="physics-shown">已显示 ${visible.length} 道</span></div>${visible.length?visible.map(card).join(''):'<div class="empty"><h2>没有符合条件的真题</h2><p>请调整章节、年份或记录筛选。</p></div>'}${visible.length<list.length?'<div id="physics-more" class="physics-load-sentinel">继续向下滑动加载…</div>':''}`;const first=document.querySelector('.past-images img');if(first){first.fetchPriority='high';first.loading='eager';}mountCrops();const more=$('#physics-more');if(more)moreObserver.observe(more);}
const moreObserver=new IntersectionObserver(entries=>{
 const sentinel=$('#physics-more');
 if(!sentinel||!entries.some(entry=>entry.target===sentinel&&entry.isIntersecting))return;
 const list=pool();
 const next=list.slice(limit,limit+8);
 limit+=next.length;
 const fragment=document.createElement('template');
 fragment.innerHTML=next.map(card).join('');
 sentinel.before(fragment.content);
 mountCrops(sentinel.parentElement);
 const count=$('#physics-shown');
 if(count)count.textContent=`已显示 ${limit} 道`;
 if(limit>=list.length){moreObserver.unobserve(sentinel);sentinel.remove();}
 else{moreObserver.unobserve(sentinel);moreObserver.observe(sentinel);}
},{rootMargin:'180px 0px'});
function reset(){picker.set([]);year=session=query='';record=practiceRecord='all';allowCross=false;showAllScopes=true;selectedSections=allSectionIds();limit=8;$('#physics-year').value='';$('#physics-session').value='';$('#physics-record').value='all';$('#physics-search').value='';$('#physics-cross-chapter').checked=true;chapterControls();render();}
let loadingTask=null,scale=1,token=0;const viewer=new ContinuousPdfViewer({container:$('#reader-scroll'),pagesRoot:$('#reader-pages'),pageLabel:$('#reader-page'),error:error=>{console.error(error);$('#reader-message').textContent='部分页面暂时无法显示，可打开原文件阅读。';}});
async function openDoc(url,title,page=1){
 const original=url+'#page='+page;
 const file=readerEdition(bank.papers,url,page,'qp');
 if(file.print){url=file.url;page=file.start;title+=' · 省纸版'}
 if(url.startsWith('https://')){window.open(url+'#page='+page,'_blank','noopener');return;}
 const current=++token;if(!$('#physics-reader').open)$('#physics-reader').showModal();$('#reader-title').textContent=title;$('#reader-download').href=url;$('#reader-source').href=original;$('#reader-message').textContent='正在读取原文件…';scale=1;viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;try{pdfjs??=await loadPdfJs();if(current!==token)return;loadingTask=openPdfDocument(pdfjs,url);const next=await loadingTask.promise;if(current!==token){next.destroy();return;}$('#reader-message').textContent='';await viewer.open(next,{page,zoom:scale});}catch(error){if(current!==token)return;$('#reader-message').textContent='内嵌阅读暂未载入，可点击“原文件”打开。';console.error(error);}}
async function init(){try{
 const fast=await window.practicePack?.('physics');
 let selectedYears;
 const response=data=>({ok:true,json:async()=>data});
 const [loaded,taxonomyResponse]=await Promise.all([loadPracticeData('physics','data/physics-question-bank.json?v=6'),fast?response(fast.taxonomy):fetch('data/physics-chapters.json?v=1')]);if(!taxonomyResponse.ok)throw Error('题库文件不可用');practiceData=loaded;bank=limitPhysicsBank(loaded.bank);taxonomy=await taxonomyResponse.json();selectedSections=allSectionIds();order=new Map(shuffle(bank.questions.map(q=>q.id)).map((id,index)=>[id,index]));const directId=new URLSearchParams(location.search).get('q'),direct=bank.questions.find(question=>question.id===directId);if(direct){group=direct.group;$('#physics-group').value=group;order.set(direct.id,-1);}$('#physics-year').innerHTML='<option value="">全部年份</option>'+[...new Set(bank.papers.map(p=>p.year))].sort((a,b)=>b-a).map(value=>`<option>${value}</option>`).join('');if(!location.search||new URLSearchParams(location.search).get('record')==='saved'){
 let previous;
 try{previous=JSON.parse(sessionStorage.getItem(filterKey));}catch{}
 if(previous&&Object.hasOwn(groups,previous.group)){
  group=previous.group;$('#physics-group').value=group;
  const validSections=allSectionIds();
  selectedSections=Array.isArray(previous.selectedSections)&&previous.selectedSections.every(id=>validSections.includes(id))?previous.selectedSections:validSections;
  selectedYears=previous.years;
  year=bank.papers.some(p=>String(p.year)===previous.year)?previous.year:'';
  session=Object.hasOwn(seasons,previous.session)?previous.session:'';
  query=typeof previous.query==='string'?previous.query:'';
  showAllScopes=previous.showAllScopes??(selectedSections.length===validSections.length);
  allowCross=!showAllScopes&&previous.allowCross===true;
  practiceRecord=['done','undone'].includes(previous.practiceRecord)?previous.practiceRecord:'all';record=practiceRecord;
  $('#physics-year').value=year;$('#physics-session').value=session;$('#physics-search').value=query;
  $('#physics-record').value=record;$('#physics-cross-chapter').checked=allowCross;
 }
}
const yearInput=$('#physics-year');
picker=yearPicker(yearInput.parentElement,bank.papers.map(p=>p.year),selectedYears||[+year],()=>{year='';limit=8;render();});
yearInput.parentElement.hidden=true;
if(new URLSearchParams(location.search).get('record')==='saved'){record='saved';$('#physics-record').value=record;}chapterControls();render();
quickRange=mountBankRange('physics',taxonomy,ids=>{
 selectedSections=ids;
 showAllScopes=false;
 limit=8;chapterControls();render();
});
quickRange.sync(showAllScopes?null:new Set(selectedSections));
practiceLinks('physics',()=>pool(),bank,()=>({group,years:picker.years,session,query,record,cross:allowCross,
 sections:showAllScopes?null:selectedSections}));
mountAccountLink().catch(console.error).then(()=>{
 accountPending=false;
 if(account.enabled&&!account.user){state={saved:[],done:[]};notes={};document.body.classList.add('guest-mode');}
 render();
});
const syncResume=mountResume('physics');
function switchRecord(value){
 const url=new URL(location.href);
 if(value==='saved')url.searchParams.set('record','saved');else url.searchParams.delete('record');
 history.replaceState(history.state,'',url);syncResume();
 record=value;if(value!=='saved')practiceRecord=value;$('#physics-record').value=value;limit=8;render();}
$('#physics-all-nav').onclick=event=>{
 if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 if(record==='saved')switchRecord(practiceRecord);
};
$('#physics-saved-nav').onclick=event=>{
 if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();switchRecord('saved');
};$('#physics-group').onchange=e=>{group=e.target.value;selectedSections=allSectionIds();limit=8;chapterControls();render();};$('#physics-year').onchange=e=>{year=e.target.value;picker.set([+year]);limit=8;render();};$('#physics-session').onchange=e=>{session=e.target.value;limit=8;render();};$('#physics-record').onchange=e=>switchRecord(e.target.value);$('#physics-search').oninput=e=>{query=e.target.value;limit=8;render();};for(const id of ['physics-all-mode','physics-targeted-practice','physics-cross-chapter'])$('#'+id).onchange=e=>{if(!e.target.checked)return;allowCross=id==='physics-cross-chapter';showAllScopes=id==='physics-all-mode';limit=8;render();};$('#physics-reset').onclick=reset;$('#physics-shuffle').onclick=()=>{order=new Map(shuffle(bank.questions.map(q=>q.id)).map((id,index)=>[id,index]));limit=8;render();$('#physics-results').scrollIntoView({behavior:'smooth'});};$('#physics-all').onclick=()=>{selectedSections=allSectionIds();showAllScopes=false;chapterControls();limit=8;render();};$('#physics-clear').onclick=()=>{selectedSections=[];showAllScopes=false;chapterControls();limit=8;render();};$('#physics-chapters').onclick=event=>{const only=event.target.closest('[data-chapter-only]');if(!only)return;const chapter=taxonomy.chapters.find(item=>item.id===+only.dataset.chapterOnly);selectedSections=chapter.sections.map(section=>section.id);showAllScopes=false;limit=8;chapterControls();render();};$('#physics-chapters').onchange=event=>{const chapterToggle=event.target.closest('[data-chapter-toggle]');if(chapterToggle){const chapter=taxonomy.chapters.find(item=>item.id===+chapterToggle.dataset.chapterToggle),ids=chapter.sections.map(section=>section.id);selectedSections=chapterToggle.checked?[...new Set([...selectedSections,...ids])]:selectedSections.filter(id=>!ids.includes(id));}else selectedSections=[...document.querySelectorAll('#physics-chapters input[value]:checked')].map(input=>input.value);showAllScopes=false;limit=8;chapterControls();render();};
document.addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.answer){
 const id=button.dataset.answer,panel=document.getElementById('solution-'+id);
 if(panel){
  const expand=panel.hidden;
  if(expand)opened.add(id);else opened.delete(id);
  panel.hidden=!expand;
  button.textContent=expand?'收起答案':'查看官方答案';
  button.setAttribute('aria-expanded',String(expand));
  if(expand)mountCrops(panel);
 }
}for(const [field,key] of [['save','saved'],['done','done']])if(button.dataset[field]&&!guest()){const id=button.dataset[field];state[key]=state[key].includes(id)?state[key].filter(item=>item!==id):[...state[key],id];saveState();
 const affectsList=field==='save'?record==='saved':record==='done'||record==='undone';
 if(affectsList)render();
 else{
  const active=state[key].includes(id);
  button.classList.toggle('on',active);
  button.setAttribute('aria-pressed',String(active));
  button.textContent=field==='save'?(active?'已收藏':'收藏'):(active?'已做':'未做');
 }
}if(button.dataset.doc)openDoc(button.dataset.doc,button.dataset.title,+button.dataset.page||1);});document.addEventListener('input',event=>{if(!event.target.matches('.physics-note textarea'))return;const id=event.target.closest('[data-note-id]').dataset.noteId,value=event.target.value;value?notes[id]=value:delete notes[id];saveNotes();event.target.nextElementSibling.textContent=`${value.length}/10000 · 自动保存在本机`;});
warmPdfControls(document);
$('#reader-close').onclick=()=>$('#physics-reader').close();$('#reader-prev').onclick=()=>viewer.go(viewer.current-1);$('#reader-next').onclick=()=>viewer.go(viewer.current+1);$('#reader-plus').onclick=()=>{scale=Math.min(2.5,scale+.2);viewer.setZoom(scale);$('#reader-zoom').textContent=Math.round(scale*100)+'%';};$('#reader-minus').onclick=()=>{scale=Math.max(.6,scale-.2);viewer.setZoom(scale);$('#reader-zoom').textContent=scale===1?'适合宽度':Math.round(scale*100)+'%';};$('#reader-full').onclick=async()=>{const on=$('#physics-reader').classList.toggle('expanded');$('#reader-full').textContent=on?'退出全屏':'全屏阅读';try{if(on&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!on&&document.fullscreenElement)await document.exitFullscreen();}catch{}viewer.resize();};$('#physics-reader').addEventListener('close',()=>{token++;viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;});}catch(error){console.error(error);$('#physics-results').textContent='物理真题题库未能载入，请刷新页面重试。';}}
init();
