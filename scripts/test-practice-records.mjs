import assert from 'node:assert/strict';
import {practiceStore,isWholePaper} from '../dist/practice-records.js';
import {Session} from '../dist/mcq-session.js';
import {reviewNotes} from '../dist/exam-review.js';

const data=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  get length(){return data.size},
  key:i=>[...data.keys()][i],
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>data.set(key,value),
  removeItem:key=>data.delete(key)
}});

const physics=practiceStore('physics');
const paper={id:'test',title:'2026 年 5–6 月 · Paper 21',ids:['a','b'],at:1,answers:{a:{choice:'A',ink:[[1,23,56]]}},flags:{a:true},ms:15000};
physics.save(paper);
assert.ok(isWholePaper(paper));
assert.ok(!isWholePaper({...paper,title:paper.title+' · Q1'}));
assert.ok(!isWholePaper({...paper,draw:{}}));
assert.deepEqual(physics.list(),[paper]);
assert.equal(practiceStore('cs').list().length,0);
assert.equal(practiceStore('physics',true).list().length,0);
const old=physics.list()[0];
paper.finished=true;
physics.save(paper);
assert.throws(()=>physics.save(old));
assert.throws(()=>physics.remove(old));
const other={...paper,id:'retake',updated:undefined};
physics.save(other);
physics.remove(paper);
assert.throws(()=>physics.save(paper));
assert.deepEqual(physics.list(),[other]);
localStorage.setItem('pure-account-session-v1',JSON.stringify({user_id:'different'}));
assert.throws(()=>physics.remove(other));
assert.throws(()=>physics.save(other));
assert.deepEqual(physics.list(),[]);
assert.deepEqual(practiceStore('physics').list(),[]);
localStorage.removeItem('pure-account-session-v1');
assert.deepEqual(physics.list(),[other]);

const bank=['A','B','C','D'].map((answer,id)=>({id,answer}));
for(const instant of [true,false])for(const count of [null,3]){
  const round=new Session(bank,count,instant);
  round.choose(0,'A');
  if(count===null)for(let i=0;i<5;i++)round.append();
  round.choose(2,'C');
  const saved=round.snapshot(1,{saved:true});
  const copy=Session.restore(JSON.parse(JSON.stringify(saved)),[...bank].reverse());
  assert.equal(copy.answered,2);
  assert.deepEqual(copy.items,round.items);
  if(count===null)assert.deepEqual(copy.deck,round.deck);
  assert.equal(copy.choose(0,'B'),!instant);
  assert.throws(()=>Session.restore(saved,[]));
  if(count===null){
    copy.append();round.append();
    assert.equal(copy.items.at(-1).question.id,round.items.at(-1).question.id);
  }
}
const row={paper:'P3-2024-10-base',duration:88,review:15,reflection:'test <img>',questions:[
  {score:3,note:'自填备注',reasons:['计算失误','审题疏漏'],weak:['积分']},
  {score:5,note:'全对题备注',reason:''}]};
const notes=reviewNotes(row,[[6],[5]],[['积分'],['函数']]);
for(const label of ['test &lt;img&gt;','做题 73 分钟','检查 15 分钟','自填备注','全对题备注','计算失误、审题疏漏','失分 1','有备注 2','薄弱题型 · 积分'])assert(notes.includes(label),label);
assert(!notes.includes('<img>'));
console.log('PASS resuming, account isolation, stale writes, paper classification, retakes and per-attempt review');
