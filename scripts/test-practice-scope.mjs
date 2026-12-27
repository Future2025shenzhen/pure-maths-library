import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {edition,readerEdition} from '../dist/paper-edition.js';
import {practiceKey} from '../dist/practice-links.js';
import {shuffle,chapterMatches,filterQuestions} from '../dist/core.js';
import {applyClassification,linkedChapters} from '../dist/classification.js';
import {archivePapers,inYearRange,validateArchive} from '../dist/paper-archive.js';
import {Stopwatch} from '../dist/stopwatch.js';
import {applyPastScope} from '../dist/past-scope.js';
import {cropMarkup} from '../dist/pdf-crops.js';
const root=new URL('../dist/',import.meta.url),read=p=>fs.readFileSync(new URL(p,root),'utf8');
const bank=applyClassification(JSON.parse(read('data/bank.json')),JSON.parse(read('data/classification.json')));
for(const stage of ['P1','P2','P3'])for(const c of bank.chapters[stage]){
 const filters={stage,chapters:[c.id],allowCrossChapter:false,type:'',status:'all',search:''};
 const strict=filterQuestions(bank,filters,{saved:[],done:[]});
 assert(strict.every(q=>(q.requiredChapters||q.chapterLinks||q.chapters).every(n=>n===c.id)));
 const cross=filterQuestions(bank,{...filters,allowCrossChapter:true},{saved:[],done:[]});assert(cross.length>=strict.length);
}
assert(!chapterMatches({chapters:[2,6]},[2],false));assert(chapterMatches({chapters:[2,6]},[2],true));
assert(chapterMatches({chapters:[2,6]},[2,6],false));assert(!chapterMatches({chapters:[2]},[],true));
const input=Array.from({length:40},(_,i)=>i),randomized=shuffle(input,()=>0.25);assert.notDeepEqual(randomized,input);assert.deepEqual([...randomized].sort((a,b)=>a-b),input);assert.deepEqual(input,Array.from({length:40},(_,i)=>i));
// Initialization regression: use the real current HTML and an authenticated account stub.
// Removed optional prose must never prevent PDF reader controls from binding.
const html=read('past.html'),nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',textContent:'',innerHTML:'',hidden:false,listeners:{},setAttribute(){},removeAttribute(){},addEventListener(type,fn){this.listeners[type]=fn;},classList:{toggle(){},remove(){}},close(){},open:false}]));
let errors=[];
const fakeAccount={enabled:true,user:{nickname:'test'},ready:Promise.resolve(),getState:()=>({saved:[],done:[]}),addEventListener(){},activity:async()=>{}};
class ContinuousPdfViewerStub{constructor(){this.current=1;}open(){}go(){}setZoom(){}resize(){}destroyDocument(){}}
const filtersStorage=new Map();
const context={edition,readerEdition,practiceKey,cropMarkup,createCropLoader:()=>({disconnect(){},observe(){}}),console:{error:e=>errors.push(e)},account:fakeAccount,mountAccountLink:async()=>{},archivePapers,inYearRange,validateArchive,shuffle,chapterMatches,Stopwatch,ContinuousPdfViewer:ContinuousPdfViewerStub,applyClassification,linkedChapters,applyPastScope,improveMath:x=>x,renderMath(){},notePlaceholder:()=>'',warmPdfControls(){},mountNotes(){},localStorage:{getItem:()=>null},sessionStorage:{getItem:key=>filtersStorage.get(key),setItem:(key,value)=>filtersStorage.set(key,value)},innerWidth:1000,URLSearchParams,location:{search:''},document:{body:{classList:{toggle(){}}},querySelector:s=>s.startsWith('#')?nodes.get(s.slice(1))||null:null,addEventListener(){}},window:{addEventListener(){}},setInterval,clearInterval,setTimeout,clearTimeout,fetch:async url=>({ok:true,json:async()=>JSON.parse(read(url.split('?')[0]))})};
vm.createContext(context);let src=read('past.js').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('../dist/past.js',import.meta.url).href));src=src.replace(/init\(\);\s*$/,'globalThis.initialized=init();');vm.runInContext(src,context);await context.initialized;
assert.deepEqual(errors,[]);
const examTypes=JSON.parse(read('data/exam-types.json'));
const examRows=JSON.parse(read('data/exam-analysis.json'));
for(const [paper,rows] of Object.entries(examRows)){
 if(!/^P[123]-/.test(paper))continue;
 assert.equal(examTypes[paper]?.length,rows.length,paper);
 for(const tags of examTypes[paper]){
  assert(tags.length && new Set(tags).size===tags.length);
  assert(!tags.includes('其他')||tags.length===1);
 }
}
assert(examTypes['P3-2025-6-base'][9].includes('绝对值函数交点问题'));
assert(examTypes['P2-2026-1-base'][6].includes('指数与对数转换'));
assert.deepEqual(examTypes['P1-2026-1-base'][7],['P1导数','通过导函数求原函数']);
assert(examTypes['P1-2026-1-base'][0].includes('P1不定积分'));
assert(examTypes['P1-2021-1-base'][8].includes('通过导函数求原函数'));
assert(examTypes['P1-2021-1-base'][8].includes('P1不定积分'));
assert(examTypes['P3-2025-6-base'][9].includes('绝对值方程与不等式'));
assert(examTypes['P1-2026-1-base'][2].includes('区间R的范围'));
assert.equal(typeof nodes.get('reader-close').listeners.click,'function');assert.equal(typeof nodes.get('reader-full').listeners.click,'function');assert.equal(typeof nodes.get('timer-start').listeners.click,'function');assert(nodes.get('past-results').innerHTML.includes('question-card'));
assert(nodes.get('paper-directory').innerHTML.includes('2019'));assert(nodes.get('paper-directory').innerHTML.includes('2025'));assert(!nodes.get('paper-directory').innerHTML.includes('2026'));assert(!html.includes('reserve-directory'));
const from=nodes.get('past-year-from'),to=nodes.get('past-year-to');
from.value='2024';from.listeners.change();
to.value='2025';to.listeners.change();
const filtered=nodes.get('paper-directory').innerHTML;
assert(filtered.includes('2024')&&filtered.includes('2025')&&!filtered.includes('2023'));
assert(vm.runInContext('pool().some(q=>q.year===2024)&&pool().some(q=>q.year===2025)&&pool().every(q=>q.year>=2024)',context));
const firstCard=nodes.get('past-results').innerHTML.split('</article>')[0];
const [preview,answer]=firstCard.split('<section class="past-solution"');
assert(!preview.includes('所需章节')&&!preview.includes('主要考点'));
assert(answer.includes('hidden')&&answer.includes('所需章节')&&answer.includes('主要考点'));
assert.match(html,/<a id="cloud-account-link"[^>]*href="account.html"/);
assert(html.includes('past-shuffle'));assert.equal(typeof nodes.get('past-shuffle').listeners.click,'function');assert(!read('app.js').includes('data-action="shuffle"'));
assert(!read('past.js').includes('account.requireUser()'));assert(!read('past.js').includes('data-copy-question'));assert(read('past.js').includes('guest-mode'));
console.log('PASS strict/cross chapter scope, unbiased shuffle integrity, authenticated past initialization and PDF/timer control binding');

// Exercise the real P3 page initialization and mode handlers against its HTML.
await nodes.get('past-stage').listeners.change({target:{value:'P3'}});
assert.equal(nodes.get('past-targeted-practice').checked,true);
assert.equal(nodes.get('past-p3-cross-chapter').checked,false);
assert.equal(nodes.get('past-p3-scope').hidden,false);
assert.equal(nodes.get('past-cross-scope').hidden,true);
await nodes.get('past-chapter').listeners.click({target:{closest:()=>({dataset:{pastChapter:'6'}})}});
let p3Ids=JSON.parse(vm.runInContext('JSON.stringify(pool().map(q=>q.id))',context));
assert(p3Ids.includes('P3-2024-01-Q06'),'basic trig differentiation stays in differentiation');
assert(p3Ids.includes('P3-2025-01-Q10'),'a multiple-angle argument alone is not a double-angle identity');
assert(!p3Ids.includes('P3-2021-10-Q06'),'required double-angle formula excludes this from chapter 6 alone');
assert(!p3Ids.includes('P3-2021-01-Q10'),'a required sec/tan identity needs chapter 3');
await nodes.get('past-p3-cross-chapter').listeners.change({target:{checked:true}});
assert.equal(nodes.get('past-targeted-practice').checked,false);
assert.equal(nodes.get('past-p3-cross-chapter').checked,true);
assert(vm.runInContext("pool().some(q=>q.id==='P3-2021-10-Q06')",context));
vm.runInContext("state.done=['P3-2021-10-Q06','P3-2024-01-Q06'];options();render();",context);
const chapterSixCount = () => Number(nodes.get('past-chapter').innerHTML.match(/data-chapter-count="6"[^>]*>(\d+)</)[1]);
const crossCount = chapterSixCount();
assert.equal(crossCount, vm.runInContext('pool().length', context));
assert.match(nodes.get('past-results').innerHTML, new RegExp(`当前筛选已做 2 / ${crossCount}`));
await nodes.get('past-targeted-practice').listeners.change({target:{checked:true}});
const strictCount = vm.runInContext('pool().length', context);
assert(strictCount < crossCount);
assert.equal(chapterSixCount(), crossCount);
assert.match(nodes.get('past-results').innerHTML, new RegExp(`当前筛选已做 1 / ${strictCount}`));
vm.runInContext("yearFrom='2024';yearTo='2024';options();render();", context);
assert(chapterSixCount() < crossCount);
assert.match(nodes.get('past-results').innerHTML, /当前筛选已做 1 \/ \d+/);
vm.runInContext("yearFrom='';yearTo='';state.done=[];chapter=[3,4];options();render();",context);
assert(vm.runInContext('pool().length>0&&pool().every(q=>q.requiredChapters.every(n=>[3,4].includes(n)))',context));
assert(vm.runInContext('pool().some(q=>q.requiredChapters.includes(3)&&q.requiredChapters.includes(4))',context));
assert(nodes.get('past-results').innerHTML.includes('所需章节'));
await nodes.get('past-reset').listeners.click();
assert.equal(nodes.get('past-targeted-practice').checked,true);
assert.equal(nodes.get('past-p3-cross-chapter').checked,false);
await nodes.get('past-stage').listeners.change({target:{value:'P1'}});
assert.equal(nodes.get('past-p3-scope').hidden,false);
assert.equal(nodes.get('past-cross-scope').hidden,true);
assert.equal(nodes.get('past-targeted-practice').checked,true);
assert.equal(nodes.get('past-p3-cross-chapter').checked,false);
for(const stage of ['P1','P2']){
 await nodes.get('past-stage').listeners.change({target:{value:stage}});
 vm.runInContext('chapter=[7,8];options();render();',context);
 assert(vm.runInContext('pool().length>0&&pool().every(q=>q.requiredChapters.every(n=>[7,8].includes(n)))',context));
 await nodes.get('past-p3-cross-chapter').listeners.change({target:{checked:true}});
 assert.equal(nodes.get('past-targeted-practice').checked,false);
 await nodes.get('past-reset').listeners.click();
 assert.equal(nodes.get('past-targeted-practice').checked,true);
}
assert.deepEqual(errors,[]);
console.log('PASS P3 targeted defaults, exclusive modes, actual trig/calculus cases, selected chapter unions, reset and P1 compatibility');

await nodes.get('past-stage').listeners.change({target:{value:'P3'}});
vm.runInContext("chapter=[3,4];yearFrom='2021';yearTo='2024';options();render();",context);
nodes.get('past-record').listeners.change({target:{value:'undone'}});
nodes.get('past-saved-nav').listeners.click();
assert.equal(nodes.get('past-record').value,'saved');
let prevented=false;
nodes.get('past-all-nav').listeners.click({button:0,preventDefault(){prevented=true;}});
assert(prevented);
assert.equal(nodes.get('past-record').value,'undone');
assert(vm.runInContext("stage==='P3'&&String(chapter)==='3,4'&&yearFrom==='2021'&&yearTo==='2024'",context));
const restored=vm.createContext({...context});
vm.runInContext(src,restored);
await restored.initialized;
assert(vm.runInContext("stage==='P3'&&String(chapter)==='3,4'&&yearFrom==='2021'&&yearTo==='2024'&&record==='undone'",restored));
assert.deepEqual(errors,[]);
console.log('PASS math question filters survive switching to favorites and a fresh page load');

const extraCatalog = JSON.parse(read('data/extra-papers.json'));
const originalFetch = context.fetch;
context.fetch = restored.fetch = async url => {
 if(url.startsWith('data/extra-practice-P4.json')){
  const first=extraCatalog.P4[0],key=`P4-${first.year}-${first.month}-${first.paper||'base'}`;
  const crop=['fixture.webp',1048,300,2];
  return {ok:true,json:async()=>({[key]:[{n:1,topics:[2],scopeComplete:true,q:[crop],a:[crop],qPage:2},{n:2,topics:[],q:[crop],a:[],qPage:2}]})};
 }
 return originalFetch(url);
};
restored.alert=message=>{throw Error(message);};
await nodes.get('past-stage').listeners.change({target:{value:'P4'}});
assert.equal(vm.runInContext('stage', restored),'P4');
assert.equal(vm.runInContext('pool().length', restored),2);
assert.match(nodes.get('past-results').innerHTML,/fixture\.webp\?v=clear1/);
assert.match(nodes.get('past-chapter').innerHTML,/部分分式/);
await nodes.get('past-chapter').listeners.click({target:{closest:()=>({dataset:{pastChapter:'2'}})}});
assert.equal(vm.runInContext('pool().length', restored),1);
await nodes.get('past-stage').listeners.change({target:{value:'P3'}});
assert(vm.runInContext("stage==='P3'&&pool().length>2",restored));
assert.deepEqual(errors,[]);
console.log('PASS additional maths units use the original sidebar and question list');


// A topic selection is an intersection, independent of both chapter scope switches.
const checkPractice=expr=>vm.runInContext(expr,restored);
checkPractice("reset();chapter=[];options();render()");
assert.equal(checkPractice("pool().length"),0);
nodes.get('by-type').listeners.click();
assert.equal(nodes.get('past-p3-scope').hidden,true);
const choose=value=>nodes.get('type-list').listeners.change({target:{value,checked:true}});
choose('反函数');
choose('复合函数');
assert(checkPractice("pool().length>0 && pool().every(q=>tagsFor(q).includes('反函数')&&tagsFor(q).includes('复合函数'))"));
assert(checkPractice("new Set(pool().map(q=>q.id)).size===pool().length"));
assert(checkPractice("pool().length===questionContext().filter(q=>tagsFor(q).includes('反函数')&&tagsFor(q).includes('复合函数')).length"));
assert(checkPractice('drawQuestions(2) && drawQuestions(1) && new Set(picked).size===3'));
assert(checkPractice('!drawQuestions(9999) && picked.length===3'));
assert(checkPractice('selectedQuestions().every(q=>chosenTypes.every(t=>tagsFor(q).includes(t)))'));
choose('迭代法求根');
assert.equal(checkPractice('pool().length'),0);
assert(checkPractice('!drawQuestions(1) && picked.length===3'));
assert.match(nodes.get('past-results').innerHTML,/没有同时包含/);
nodes.get('past-clear').listeners.click();
assert.equal(checkPractice('chosenTypes.length'),0);
nodes.get('by-chapter').listeners.click();
assert.equal(checkPractice('pool().length'),0);
assert.equal(nodes.get('past-p3-scope').hidden,false);
nodes.get('past-reset').listeners.click();
assert(checkPractice('!typeMode && !chosenTypes.length && picked.length===3'));
assert(checkPractice("query='绝对值函数交点问题';questionContext().some(q=>tagsFor(q).includes(query))"));
console.log('PASS separate chapter/type selections, type search and distinct paper draws');
