import assert from 'node:assert/strict';
import {Session, validAnswer} from '../dist/mcq-session.js';

const pool = ['A','C','D'].map((answer,id) => ({id,answer}));
for (const bad of [null, '', undefined, ['A'], 'Question Discounted', 'B or D']) {
  assert.equal(validAnswer(bad),false);
}
for (const bad of [0, -1, 4, 1.5, NaN]) assert.throws(() => new Session(pool,bad,false));
const batch = new Session(pool,3,false);
assert.equal(new Set(batch.items.map(item => item.question.id)).size,3);
batch.choose(0,'B');
assert.equal(batch.finish(),false);
batch.items.forEach(({question},index) => batch.choose(index,question.answer));
assert.equal(batch.answered,3);
assert(batch.finish());
assert.equal(batch.wrong.length,0);
assert(!batch.choose(0,'B'));
assert(!batch.finish());

const instant = new Session(pool,2,true);
assert(!instant.finish());
assert(instant.choose(0,'B'));
assert(!instant.choose(0,'A'));
assert(instant.finish());
assert.equal(instant.wrong.length,1);
assert.equal(instant.items.length,2);
assert.equal(instant.skipped.length,1);

const endless = new Session(pool,null,true);
for (let i=0;i<30;i++) {
  const current = endless.items[i].question;
  if (i) assert.notEqual(current.id,endless.items[i-1].question.id);
  if (i%3===2) assert.equal(new Set(endless.items.slice(-3).map(item=>item.question.id)).size,3);
  endless.choose(i,current.answer);
  endless.append();
}
assert(endless.finish());
assert.equal(endless.answered,30);
assert.equal(endless.skipped.length,1);
assert.equal(endless.items.length,31);

const free = new Session(pool,null,false);
free.append();
free.choose(1,free.items[1].question.answer);
free.append();
assert(free.finish(true));
assert.equal(free.skipped.length,2);
assert.equal(free.items.length,3);
assert.equal(free.wrong.length,0);
assert.equal(free.append(),false);
const skip = new Session(pool,3,false);
assert.equal(skip.append(),false);
assert(skip.finish(true));
assert.equal(skip.skipped.length,3);
assert.equal(skip.answered,0);
assert.equal(skip.wrong.length,0);
console.log('PASS MCQ grading, edits, limits, endless cycles and early finish');
