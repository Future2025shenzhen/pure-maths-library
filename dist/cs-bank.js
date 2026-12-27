import {readerEdition} from './paper-edition.js';
import {mountResume} from './practice-records.js?v=1';
import {practiceLinks,mountBankRange} from './answer-launch.js?v=3';
let quickRange;
import {yearPicker} from './year-picker.js?v=2';
let picker;
import {loadPracticeData} from './practice-data.js?v=5';
import {createCropLoader,cropMarkup} from './pdf-crops.js?v=6';
import {applyCsPastScope,csScopeMatches} from './cs-past-scope.js?v=1';
import {shuffle} from './core.js?v=15';
import {ContinuousPdfViewer,loadPdfJs,openPdfDocument,warmPdfControls} from './continuous-pdf.js?v=5';
import {account,mountAccountLink} from './account-client.js';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const seasons={m:'2–3月',s:'5–6月',w:'10–11月'},groups={all:'全部试卷',paper1:'Paper 1',paper2:'Paper 2'};
let bank,taxonomy,group='all',year='',session='',record='all',query='',allowCross=false,selectedSections=[],limit=8,order=new Map();
const filterKey='pure-cs-filters-v1';
let practiceRecord='all';
let practiceData, searchReady=false, loadingSearch;
let accountPending=true;
const guest=()=>accountPending||account.enabled&&!account.user;
let state={saved:[],done:[]},notes={};const opened=new Set();
try{const value=JSON.parse(localStorage.getItem('pure-cs-records-v1')||'{}');if(Array.isArray(value.saved)&&Array.isArray(value.done))state=value}catch{}
try{const value=JSON.parse(localStorage.getItem('pure-cs-notes-v1')||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))notes=value}catch{}
function saveState(){if(guest())return;try{localStorage.setItem('pure-cs-records-v1',JSON.stringify(state));}catch{alert('本浏览器未允许保存记录。');}}
function saveNotes(){if(guest())return;try{localStorage.setItem('pure-cs-notes-v1',JSON.stringify(notes));}catch{alert('本浏览器未允许保存备注。');}}
function matchesPaper(question){return group==='all'||question.group===group;}
function allSectionIds(){return taxonomy.chapters.flatMap(chapter=>chapter.sections.map(section=>section.id));}
function selectedMatch(question){return csScopeMatches(question,selectedSections,allowCross);}
const searchCache=new WeakMap();
function searchable(question){
 if(!searchCache.has(question))searchCache.set(question,[question.id,question.year,question.number,practiceData.text(question),...question.sections,...taxonomy.chapters.flatMap(c=>c.sections.filter(s=>question.sections.includes(s.id)).flatMap(s=>[s.title,s.zh]))].join(' ').toLowerCase());
 return searchCache.get(question);
}
function questionContext(){const term=query.trim().toLowerCase();return bank.questions.filter(question=>matchesPaper(question)&&picker.includes(question.year)&&(!session||question.session===session)&&(!term||searchable(question).includes(term)));}
function pool(context=questionContext()){
 return context.filter(question=>selectedMatch(question)&&(record==='all'||record==='saved'&&state.saved.includes(question.id)||record==='done'&&state.done.includes(question.id)||record==='undone'&&!state.done.includes(question.id))).sort((a,b)=>order.get(a.id)-order.get(b.id));
}

function refreshSectionCounts(context){
 const counts=new Map();
 for(const question of context)for(const id of new Set(question.requiredSections))counts.set(id,(counts.get(id)||0)+1);
 for(const label of $('#cs-chapters').querySelectorAll('[data-involves]'))label.textContent=counts.get(label.dataset.involves)||0;
}
function sectionName(id){for(const chapter of taxonomy.chapters){const section=chapter.sections.find(item=>item.id===id);if(section)return `${id} ${section.zh}`;}return id;}
function chapterControls(){
 const counts=new Map(allSectionIds().map(id=>[id,0]));
 for(const question of bank.questions){
  if(matchesPaper(question))for(const id of question.requiredSections)counts.set(id,counts.get(id)+1);
 }
 $('#cs-chapters').innerHTML=taxonomy.chapters.map(chapter=>{
  const ids=chapter.sections.map(section=>section.id);
  const all=ids.every(id=>selectedSections.includes(id)),some=ids.some(id=>selectedSections.includes(id));
  const outsidePaper=group!=='all'&&ids.every(id=>counts.get(id)===0);
  return `<section class="cs-section"><div class="cs-chapter-head"><label><input type="checkbox" data-chapter-toggle="${chapter.id}" ${all?'checked':''} ${some&&!all?'data-indeterminate="true"':''}><span>${chapter.id} · ${esc(chapter.zh)}<small class="chapter-english" lang="en">${esc(chapter.title)}</small>${outsidePaper?'<small class="chapter-english">本卷暂无相关题</small>':''}</span></label><button type="button" class="text-button" data-chapter-only="${chapter.id}">只看本章</button></div><details open><summary>展开或收起 ${chapter.sections.length} 个小节</summary><div class="cs-section-list">${chapter.sections.map(section=>`<label><input type="checkbox" value="${section.id}" ${selectedSections.includes(section.id)?'checked':''}><span>${section.id} · ${esc(section.zh)}<small>${esc(section.title)} · 涉及 <span data-involves="${section.id}">${counts.get(section.id)}</span> 题</small></span></label>`).join('')}</div></details></section>`;
 }).join('');
 for(const input of document.querySelectorAll('[data-indeterminate]'))input.indeterminate=true;
}
let pdfjs=null;const cropObserver=createCropLoader();
function cropImages(pages,title){return pages.map(page=>{const label=`${title}，原文件第${page.page}页`;return `<figure><button class="past-image-link" data-doc="${page.pdf}" data-page="${page.page}" data-title="${esc(title)}" aria-label="${esc(label)}">${cropMarkup(page,esc(label))}</button></figure>`;}).join('');}
function note(question){if(guest())return '<section class="cs-note"><p><a href="account.html">登录后可保存收藏、已做记录和个人备注</a></p></section>';return `<section class="cs-note" data-note-id="${question.id}"><details ${notes[question.id]?'open':''}><summary>我的备注${notes[question.id]?' · 编辑':' · 添加'}</summary><textarea maxlength="10000" rows="4" placeholder="记录错因、思路或需要复习的内容">${esc(notes[question.id]||'')}</textarea><small>${(notes[question.id]||'').length}/10000 · 自动保存在本机</small></details></section>`;}
function card(question){const paper=bank.papers.find(item=>item.id===question.paper),saved=state.saved.includes(question.id),done=state.done.includes(question.id),type=`Paper ${question.paperType}`,visitor=guest();return `<article class="question-card past-card" data-id="${question.id}" id="question-${question.id}"><div class="card-head"><div class="card-meta"><span class="q-number">Question ${question.number}</span><span class="tag">${type} · 真题</span><span class="q-id">${question.id}</span></div><div class="card-actions"><a class="write-answer" href="answer.html?subject=cs&amp;from=${record==='saved'?'saved':'bank'}&amp;q=${encodeURIComponent(question.id)}">在线作答</a><button class="small-action ${saved?'on':''}" data-save="${question.id}" aria-pressed="${saved}" ${visitor?'disabled title="登录后可收藏"':''}>${saved?'已收藏':'收藏'}</button><button class="small-action ${done?'on':''}" data-done="${question.id}" aria-pressed="${done}" ${visitor?'disabled title="登录后可保存"':''}>${done?'已做':'未做'}</button></div></div><p class="past-required-scope"><b>所需章节与小节：</b>${question.requiredSections.map(id=>esc(sectionName(id))).join("、")}</p><div class="past-images">${question.contextPages?'<p class="cs-question-source">本题引用的预发布材料已附在题目前。</p>':''}${cropImages(question.pages,`Computer Science 0478 · Question ${question.number}`)}</div><div class="card-footer"><button class="answer-toggle" data-answer="${question.id}" aria-controls="solution-${question.id}" aria-expanded="${opened.has(question.id)}">${opened.has(question.id)?'收起答案':'查看官方答案'}</button><button class="text-button" data-doc="${paper.qp}" data-page="${question.pages[0].page}" data-title="${esc(paper.title)} · Question ${question.number}">查看原题</button><button class="text-button" data-doc="${paper.ms}" data-page="${question.markSchemePages[0].page}" data-title="${esc(paper.title)} · 官方评分标准">完整评分标准</button>${question.marks?`<span class="total-marks">Total <strong>${question.marks}</strong> marks</span>`:''}</div><section class="past-solution" id="solution-${question.id}" ${opened.has(question.id)?'':'hidden'}><h3>官方答案与评分标准</h3><p class="question-coverage"><b>考查范围：</b>${question.sections.map(id=>esc(sectionName(id))).join('、')}</p><p class="cs-question-source">来源：${esc(paper.title)} · 0478/${paper.paper} · Question ${question.number}</p>${question.answer?`<p class="cs-answer-key">答案：${esc(question.answer==='Question Discounted'?'本题取消计分（Question Discounted）':question.answer)}</p>`:''}<div class="official-scheme-images">${cropImages(question.markSchemePages,`${paper.title} · Question ${question.number} · 官方评分标准`)}</div><p class="cs-question-source">${esc(question.verification)}</p></section>${note(question)}</article>`;}
function mountCrops(root=document){for(const canvas of root.querySelectorAll('[data-pdf-crop]:not([data-ready])'))cropObserver.observe(canvas);}
function render(){
 quickRange?.sync(new Set(selectedSections));
 if(query.trim()&&practiceData.loadSearch&&!searchReady){
  $('#answer-start').disabled=$('#answer-draw').disabled=true;
  if(!loadingSearch){
   $('#cs-count').textContent='正在读取搜索索引…';
   loadingSearch=Promise.resolve(practiceData.loadSearch()).then(()=>{searchReady=true;render();})
    .catch(()=>{$('#cs-count').textContent='搜索暂未载入，请重新输入关键词重试。';})
    .finally(()=>{loadingSearch=null;});
  }
  return;
 }
 cropObserver.disconnect();moreObserver.disconnect();
 try{sessionStorage.setItem(filterKey,JSON.stringify({group,year,years:picker.years,session,query,allowCross,selectedSections,practiceRecord,chapterMenuVersion:2}));}catch{}
 $('#cs-targeted-practice').checked=!allowCross;$('#cs-cross-chapter').checked=allowCross;$('#cs-scope-help').textContent=allowCross?'包含勾选的章节或小节即可，也可能需要其他未选章节的知识。':'可以综合勾选的章节与小节，但整道题不包含范围外的必需考点。';const context=questionContext();refreshSectionCounts(context);
 const list=pool(context),visible=list.slice(0,limit);
 $('#answer-start').disabled=false;
 $('#answer-draw').disabled=!list.length;
 $('#cs-count').textContent=`2019—2026 · ${list.length} 道题`;$('#cs-heading').textContent=`${groups[group]} · 逐题练习`;$('#cs-all-nav').classList.toggle('active',record!=='saved');$('#cs-saved-nav').classList.toggle('active',record==='saved');for(const [id,active] of [['cs-all-nav',record!=='saved'],['cs-saved-nav',record==='saved']]){if(active)$('#'+id).setAttribute('aria-current','page');else $('#'+id).removeAttribute('aria-current');}$('#cs-results').innerHTML=`<div class="result-row"><span>当前筛选 <strong>${list.length}</strong> 道题</span><span id="cs-shown">已显示 ${visible.length} 道</span></div>${visible.length?visible.map(card).join(''):'<div class="empty"><h2>没有符合条件的真题</h2><p>请调整章节、年份或记录筛选。</p></div>'}${visible.length<list.length?'<div id="cs-more" class="cs-load-sentinel">继续向下滑动加载…</div>':''}`;const first=document.querySelector('.past-images img');if(first){first.fetchPriority='high';first.loading='eager';}mountCrops();const more=$('#cs-more');if(more)moreObserver.observe(more);}
const moreObserver=new IntersectionObserver(entries=>{
 const sentinel=$('#cs-more');
 if(!sentinel||!entries.some(entry=>entry.target===sentinel&&entry.isIntersecting))return;
 const list=pool();
 const next=list.slice(limit,limit+8);
 limit+=next.length;
 const fragment=document.createElement('template');
 fragment.innerHTML=next.map(card).join('');
 sentinel.before(fragment.content);
 mountCrops(sentinel.parentElement);
 const count=$('#cs-shown');
 if(count)count.textContent=`已显示 ${limit} 道`;
 if(limit>=list.length){moreObserver.unobserve(sentinel);sentinel.remove();}
 else{moreObserver.unobserve(sentinel);moreObserver.observe(sentinel);}
},{rootMargin:'180px 0px'});
function reset(){picker.set([]);group='all';$('#cs-group').value=group;year=session=query='';record=practiceRecord='all';allowCross=false;selectedSections=allSectionIds();limit=8;$('#cs-year').value='';$('#cs-session').value='';$('#cs-record').value='all';$('#cs-search').value='';$('#cs-cross-chapter').checked=false;chapterControls();render();}
let loadingTask=null,scale=1,token=0;const viewer=new ContinuousPdfViewer({container:$('#reader-scroll'),pagesRoot:$('#reader-pages'),pageLabel:$('#reader-page'),error:error=>{console.error(error);$('#reader-message').textContent='部分页面暂时无法显示，可打开原文件阅读。';}});
async function openDoc(url,title,page=1){
 const original=url+'#page='+page;
 const file=readerEdition(bank.papers,url,page,'qp');
 if(file.print){url=file.url;page=file.start;title+=' · 省纸版'}
 if(url.startsWith('https://')){window.open(url+'#page='+page,'_blank','noopener');return;}
 const current=++token;if(!$('#cs-reader').open)$('#cs-reader').showModal();$('#reader-title').textContent=title;$('#reader-download').href=url;$('#reader-source').href=original;$('#reader-message').textContent='正在读取原文件…';scale=1;viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;try{pdfjs??=await loadPdfJs();if(current!==token)return;loadingTask=openPdfDocument(pdfjs,url);const next=await loadingTask.promise;if(current!==token){next.destroy();return;}$('#reader-message').textContent='';await viewer.open(next,{page,zoom:scale});}catch(error){if(current!==token)return;$('#reader-message').textContent='内嵌阅读暂未载入，可点击“原文件”打开。';console.error(error);}}
async function init(){try{
 const fast=await window.practicePack?.('cs');
 let selectedYears;
 const response=data=>({ok:true,json:async()=>data});
 const [loaded,taxonomyResponse,scopeResponse]=await Promise.all([loadPracticeData('cs','data/cs-question-bank.json?v=4'),fast?response(fast.taxonomy):fetch('data/cs-chapters.json?v=2'),fast?response(fast.scope):fetch('data/cs-past-scope.json?v=1')]);if(!taxonomyResponse.ok)throw Error('题库文件不可用');practiceData=loaded;bank=loaded.bank;taxonomy=await taxonomyResponse.json();if(!scopeResponse.ok)throw Error('针对练习章节索引不可用');const scope=await scopeResponse.json();
 for(const q of bank.questions){
  if(q.pages[0]?.image)scope.questions[q.id]={requiredSections:q.requiredSections};
 }
 bank=applyCsPastScope(bank,scope,taxonomy);selectedSections=allSectionIds();order=new Map(shuffle(bank.questions.map(q=>q.id)).map((id,index)=>[id,index]));const params=new URLSearchParams(location.search);if(Object.hasOwn(groups,params.get('group')))group=params.get('group');$('#cs-group').value=group;const directId=params.get('q'),direct=bank.questions.find(question=>question.id===directId);if(direct){group=direct.group;$('#cs-group').value=group;order.set(direct.id,-1);}selectedSections=allSectionIds();const requestedSections=params.get('sections')?.split(',');if(requestedSections?.length&&requestedSections.every(id=>selectedSections.includes(id)))selectedSections=[...new Set(requestedSections)];allowCross=params.get('mode')==='cross';$('#cs-year').innerHTML='<option value="">全部年份</option>'+[...new Set(bank.papers.map(p=>p.year))].sort((a,b)=>b-a).map(value=>`<option>${value}</option>`).join('');if([...params.keys()].every(key=>key==='record')){
 let previous;
 try{previous=JSON.parse(sessionStorage.getItem(filterKey));}catch{}
 if(previous&&Object.hasOwn(groups,previous.group)){
  group=previous.group;$('#cs-group').value=group;
  const validSections=allSectionIds();
  const savedSections=previous.selectedSections;
  const oldVisibleChapters=new Set(bank.questions.filter(matchesPaper).flatMap(q=>q.chapters));
  const oldDefaults=taxonomy.chapters.filter(c=>oldVisibleChapters.has(c.id)).flatMap(c=>c.sections.map(s=>s.id));
  const oldAll=previous.chapterMenuVersion!==2&&Array.isArray(savedSections)&&
    savedSections.length===oldDefaults.length&&oldDefaults.every(id=>savedSections.includes(id));
  selectedSections=!oldAll&&Array.isArray(savedSections)&&savedSections.every(id=>validSections.includes(id))?savedSections:validSections;
  selectedYears=previous.years;
  year=bank.papers.some(p=>String(p.year)===previous.year)?previous.year:'';
  session=Object.hasOwn(seasons,previous.session)?previous.session:'';
  query=typeof previous.query==='string'?previous.query:'';
  allowCross=previous.allowCross===true;
  practiceRecord=['done','undone'].includes(previous.practiceRecord)?previous.practiceRecord:'all';record=practiceRecord;
  $('#cs-year').value=year;$('#cs-session').value=session;$('#cs-search').value=query;
  $('#cs-record').value=record;$('#cs-cross-chapter').checked=allowCross;
 }
}
const yearInput=$('#cs-year');
picker=yearPicker(yearInput.parentElement,bank.papers.map(p=>p.year),selectedYears||[+year],()=>{year='';limit=8;render();});
yearInput.parentElement.hidden=true;
if(new URLSearchParams(location.search).get('record')==='saved'){record='saved';$('#cs-record').value=record;}chapterControls();render();
quickRange=mountBankRange('cs',taxonomy,ids=>{
 selectedSections=ids;
 limit=8;chapterControls();render();
});
quickRange.sync(new Set(selectedSections));
practiceLinks('cs',()=>pool(),bank,()=>({group,years:picker.years,session,query,record,cross:allowCross,
 sections:selectedSections.length===allSectionIds().length?null:selectedSections}));
mountAccountLink().catch(console.error).then(()=>{
 accountPending=false;
 if(account.enabled&&!account.user){state={saved:[],done:[]};notes={};document.body.classList.add('guest-mode');}
 render();
});
const syncResume=mountResume('cs');
function switchRecord(value){
 const url=new URL(location.href);
 if(value==='saved')url.searchParams.set('record','saved');else url.searchParams.delete('record');
 history.replaceState(history.state,'',url);syncResume();
 record=value;if(value!=='saved')practiceRecord=value;$('#cs-record').value=value;limit=8;render();}
$('#cs-all-nav').onclick=event=>{
 if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 if(record==='saved')switchRecord(practiceRecord);
};
$('#cs-saved-nav').onclick=event=>{
 if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();switchRecord('saved');
};$('#cs-group').onchange=e=>{group=e.target.value;limit=8;chapterControls();render();};$('#cs-year').onchange=e=>{year=e.target.value;picker.set([+year]);limit=8;render();};$('#cs-session').onchange=e=>{session=e.target.value;limit=8;render();};$('#cs-record').onchange=e=>switchRecord(e.target.value);$('#cs-search').oninput=e=>{query=e.target.value;limit=8;render();};for(const id of ['cs-targeted-practice','cs-cross-chapter'])$('#'+id).onchange=e=>{if(!e.target.checked)return;allowCross=id==='cs-cross-chapter';limit=8;render();};$('#cs-reset').onclick=reset;$('#cs-shuffle').onclick=()=>{order=new Map(shuffle(bank.questions.map(q=>q.id)).map((id,index)=>[id,index]));limit=8;render();$('#cs-results').scrollIntoView({behavior:'smooth'});};$('#cs-all').onclick=()=>{selectedSections=allSectionIds();chapterControls();limit=8;render();};$('#cs-clear').onclick=()=>{selectedSections=[];chapterControls();limit=8;render();};$('#cs-chapters').onclick=event=>{const only=event.target.closest('[data-chapter-only]');if(!only)return;const chapter=taxonomy.chapters.find(item=>item.id===+only.dataset.chapterOnly);selectedSections=chapter.sections.map(section=>section.id);
 if(group!=='all'&&!bank.questions.some(q=>matchesPaper(q)&&selectedMatch(q))&&bank.questions.some(selectedMatch)){
  group='all';$('#cs-group').value=group;
 }
 limit=8;chapterControls();render();};$('#cs-chapters').onchange=event=>{const chapterToggle=event.target.closest('[data-chapter-toggle]');if(chapterToggle){const chapter=taxonomy.chapters.find(item=>item.id===+chapterToggle.dataset.chapterToggle),ids=chapter.sections.map(section=>section.id);selectedSections=chapterToggle.checked?[...new Set([...selectedSections,...ids])]:selectedSections.filter(id=>!ids.includes(id));}else selectedSections=[...document.querySelectorAll('#cs-chapters input[value]:checked')].map(input=>input.value);limit=8;chapterControls();render();};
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
}if(button.dataset.doc)openDoc(button.dataset.doc,button.dataset.title,+button.dataset.page||1);});document.addEventListener('input',event=>{if(!event.target.matches('.cs-note textarea'))return;const id=event.target.closest('[data-note-id]').dataset.noteId,value=event.target.value;value?notes[id]=value:delete notes[id];saveNotes();event.target.nextElementSibling.textContent=`${value.length}/10000 · 自动保存在本机`;});
warmPdfControls(document);
$('#reader-close').onclick=()=>$('#cs-reader').close();$('#reader-prev').onclick=()=>viewer.go(viewer.current-1);$('#reader-next').onclick=()=>viewer.go(viewer.current+1);$('#reader-plus').onclick=()=>{scale=Math.min(2.5,scale+.2);viewer.setZoom(scale);$('#reader-zoom').textContent=Math.round(scale*100)+'%';};$('#reader-minus').onclick=()=>{scale=Math.max(.6,scale-.2);viewer.setZoom(scale);$('#reader-zoom').textContent=scale===1?'适合宽度':Math.round(scale*100)+'%';};$('#reader-full').onclick=async()=>{const on=$('#cs-reader').classList.toggle('expanded');$('#reader-full').textContent=on?'退出全屏':'全屏阅读';try{if(on&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!on&&document.fullscreenElement)await document.exitFullscreen();}catch{}viewer.resize();};$('#cs-reader').addEventListener('close',()=>{token++;viewer.destroyDocument();loadingTask?.destroy().catch(()=>{});loadingTask=null;});}catch(error){console.error(error);$('#cs-results').textContent='计算机科学真题题库未能载入，请刷新页面重试。';}}
init();
