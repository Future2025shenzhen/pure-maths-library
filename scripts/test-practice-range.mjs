import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseChapters,scopeLabel,matchesTopics,shuffledDeck,sessionItems} from '../dist/practice-range.js';
import {filterBank} from '../dist/answer-setup.js';
import {validAnswer} from '../dist/mcq-session.js';

const range=parseChapters('第１～３０章',36);
assert.deepEqual(range,Array.from({length:30},(_,i)=>i));
assert.deepEqual(parseChapters('1–3，2、5, 8 至 10',36),[0,1,2,4,7,8,9]);
for(const invalid of ['','2-1','0','36,37','1--3','2,','1x','2.5','3-9-10'])assert.equal(parseChapters(invalid,36),null);
const chapters=Array.from({length:36},(_,i)=>({ids:[String(i+1)]}));
const chosen=new Set(range.flatMap(i=>chapters[i].ids));
assert.equal(scopeLabel(chapters,chosen),'第 1–30 章');
assert.equal(scopeLabel(chapters,new Set(['1','2','4','6','7'])),'第 1–2、4、6–7 章');
assert.equal(scopeLabel([{ids:['x','y']}],new Set(['x'])),'第 1 章部分小节');
assert.equal(scopeLabel(chapters,null),'全部章节');
assert.equal(scopeLabel(chapters,new Set()),'未选章节');
assert(matchesTopics(['1','30'],true,chosen,false));
assert(!matchesTopics(['30','31'],true,chosen,false));
assert(!matchesTopics(['1'],false,chosen,false));
assert(matchesTopics(['30','31'],false,chosen,true));
assert(!matchesTopics(['31'],true,chosen,true));
assert(!matchesTopics(['1'],true,new Set(),true));
assert(matchesTopics([],false,null,false));

const a={id:'CS-A',year:2024,session:'s',group:'paper1',requiredSections:['1']};
const b={...a,id:'CS-B',requiredSections:['30','31']};
const c={...a,id:'PHY-C',year:2025,session:'m',group:'paper2',scopeComplete:false};
const questions=[a,b,c];
const forms={'CS-A':[{kind:'text'},{kind:'checks'}],'CS-B':[{kind:'code'}],'PHY-C':[{kind:'number'}]};
const base={groups:new Set(),years:new Set(),selection:null};
const pick=filter=>filterBank(questions,forms,{...base,...filter});
assert.deepEqual(pick({}),questions);
assert.deepEqual(pick({selection:chosen}),[a]);
assert.deepEqual(pick({selection:chosen,cross:true}),questions);
assert.deepEqual(pick({subset:new Set(['CS-B']),kind:'code'}),[b]);
assert.deepEqual(pick({kind:'table',groups:new Set(['paper1'])}),[a]);
assert.deepEqual(pick({groups:new Set(['paper1']),years:new Set([2025])}),[]);
assert.deepEqual(pick({session:'m',kind:'number',years:new Set([2025])}),[c]);
assert.deepEqual(pick({selection:new Set()}),[]);
assert.deepEqual(pick({subset:new Set()}),[]);
const ids=questions.map(q=>q.id);
let last;
for(let i=0;i<100;i++){
  const deck=shuffledDeck(ids,last);
  assert.notEqual(deck[0],last);
  assert.deepEqual([...deck].sort(),[...ids].sort());
  last=deck.at(-1);
}
assert.deepEqual(shuffledDeck(['a'],'a'),['a']);
const repeated=sessionItems([...ids,...ids,ids[0]],new Map(questions.map(q=>[q.id,q])));
assert.equal(new Set(repeated.map(q=>q.slot||q.id)).size,7);
assert.equal(repeated[3].id,a.id);
assert.equal(a.slot,undefined);
console.log('PASS inclusive ranges, chapter/section filters, question types, session and draw cycles');

if(process.argv.includes('--catalogue')){
  const read=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)));
  const economics=Object.values(read('extra-practice-economics')).flat().filter(q=>validAnswer(q.answer)&&q.q?.length);
  const match=economics.filter(q=>matchesTopics(q.topics?.map(String),q.scopeComplete,chosen,false));
  assert(match.length>0);
  assert(match.every(q=>q.topics.every(id=>Number(id)>=1&&Number(id)<=30)));
  assert.equal(match.length,economics.filter(q=>q.scopeComplete===true&&q.topics?.length&&q.topics.every(id=>id>=1&&id<=30)).length);
  console.log('Economics MCQ chapters 1-30:',match.length,'of',economics.length);
  for(const subject of ['cs','physics']){
    const bank=read(subject+'-practice'),data=read(subject+'-answer-forms');
    const rows=filterBank(bank.questions,data,base);
    assert.equal(rows.length,bank.questions.length);
    const papers=new Map(bank.papers.map(p=>[p.id,p]));
    assert(rows.every(q=>papers.get(q.paper)?.qp&&papers.get(q.paper)?.ms&&data[q.id]?.length));
    for(const group of new Set(bank.papers.map(p=>p.group))){
      const groupRows=filterBank(rows,data,{...base,groups:new Set([group])});
      assert.equal(groupRows.length,rows.filter(q=>q.group===group).length);
    }
    console.log(subject,'practice range and paper links:',rows.length);
  }
}
