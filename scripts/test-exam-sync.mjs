import assert from 'node:assert/strict';
import {reconcile} from '../dist/exam-sync.js';
const empty={rows:[],priority:{},deleted:[]};
const small=[{id:'same',updated:20},{id:'retake',updated:10}];
const big=[{id:'same',updated:10},{id:'second',updated:14},{id:'third',updated:16}];
for(const [a,b] of [[small,big],[big,small]]){
  const first=reconcile(a,null,empty).library;
  const merged=reconcile(b,null,first).library;
  assert.equal(merged.rows.length,4);
  assert.deepEqual(merged.rows.find(r=>r.id==='same'),big[0]);
  const base=merged.rows.map(r=>[r.id,r.updated]);
  const local=merged.rows.filter(r=>r.id!=='third').map(r=>r.id==='same'?{...r,updated:25}:r);
  assert.deepEqual(reconcile([],base,merged).library.rows,merged.rows);
  const saved=reconcile(local,base,merged,[['third',16]]).library;
  assert.equal(saved.rows.length,3);
  assert.deepEqual(saved.trash,[big[2]]);
  assert.equal(reconcile(big,base,saved,[['third','restore']]).library.rows.length,4);
  assert.equal(saved.rows.find(r=>r.id==='same').updated,25);
  assert.equal(reconcile(big,null,saved).changed,false);
  assert.equal(reconcile(merged.rows,base,saved).changed,false);
}
console.log('PASS exam sync, both migration orders, retakes, edits and deletions');

const day=86400000, now=1700000000000;
const row=big[0], remove=[[row.id,{updated:row.updated,at:now}]];
const deleted=reconcile([],null,empty,remove,now,[{...row,deletedAt:now}]).library;
assert.deepEqual(deleted.trash,[row]);
assert.equal(reconcile([row],null,deleted,[],now+29*day).library.trash.length,1);
const expired=reconcile([row],null,deleted,[],now+30*day).library;
assert.deepEqual(expired.trash,[]);
assert.deepEqual(reconcile([row],null,expired).library.rows,[]);
const restored=reconcile([row],null,deleted,[[row.id,'restore']],now+day).library;
assert.deepEqual(restored.rows,[row]);
assert.deepEqual(restored.removed,{});
assert.deepEqual(restored.trash,[]);
const newer={...row,updated:row.updated+1};
assert.deepEqual(reconcile([],null,{...empty,rows:[newer]},remove,now).library.rows,[newer]);
console.log('PASS offline delete, recovery, 30-day expiry, stale device and concurrent edit');

const legacy={id:'a',paper:'P3-2026-1-A',updated:40,questions:[{score:3,note:'new'}]};
const marked={...legacy,updated:10,questions:[{score:3,note:'old',tags:['x','y'],weak:['x']}]};
for(const [local,cloud,baseline] of [[marked,legacy,null],[legacy,marked,null],[marked,legacy,[['a',10]]]]){
  const next=reconcile([local],baseline,{...empty,rows:[cloud]},[],100);
  assert.deepEqual(next.library.rows[0].questions[0],{...marked.questions[0],note:'new'});
  assert.equal(reconcile(next.library.rows,[['a',100]],next.library).changed,false);
}
const cleared={...legacy,questions:[{score:3,weak:[]}]};
assert.deepEqual(reconcile([marked],null,{...empty,rows:[cleared]}).library.rows,[cleared]);
console.log('PASS missing checks repaired in both directions, newer notes and explicit clear preserved');
