import assert from 'node:assert/strict';
import {gradePart,evaluate,hasAnswer,total} from '../dist/answer-marking.js';
const choice={kind:'choice',marks:1},key={choice:'B'},a={choice:'A'};
assert.equal(gradePart(choice,key,a).score,0);
assert.equal(gradePart(choice,key,{choice:'B'}).score,1);
assert.equal(gradePart(choice,key,{}).score,0);
assert.equal(gradePart({...choice,marks:0},key,a).score,0);
assert.equal(gradePart({kind:'short',marks:1},{exact:'00101101'},{text:'10 1101'}).score,0);
assert.equal(gradePart({kind:'short',marks:1},{exact:'00101101'},{text:'0010 1101'}).score,1);
for(const text of ['7.1e5 J','7.1 × 10^5 J','710 000 J']){
  assert.equal(gradePart({kind:'number',marks:2},{numbers:['710000 J']},{text}).score,2);
}
assert.equal(gradePart({kind:'number',marks:2},{numbers:['3 mA']},{text:'3 MA'}).score,null);
assert.equal(gradePart({kind:'number',marks:2},{numbers:['3 mA']},{text:'3'}).score,null);
assert.equal(gradePart({kind:'text',marks:2},{points:['constant speed','stationary']},{text:'constant speed and stationary'}).score,2);
assert.equal(gradePart({kind:'short',marks:1},{points:['constant speed']},{text:'not constant speed'}).score,null);
assert.equal(gradePart({kind:'code',marks:15},{points:['input']},{text:'input'}).score,null);
assert.equal(gradePart({kind:'truth',marks:2},{cells:['0','0','1','0'],thresholds:[2,4]},{cells:{'0-0':'0','1-0':'0','2-0':'1'}}).score,1);
assert.equal(gradePart({kind:'checks',cols:3,marks:2},{checks:[[0,2],[2]],thresholds:[1,2]},{cells:{'0-0':true,'0-2':true,'1-1':true,'1-2':true}}).score,1);
assert.equal(gradePart({kind:'draw',marks:2},{},{ink:[{}]}).score,null);
assert.equal(hasAnswer({cells:{'0-0':false}}),false);
assert.equal(hasAnswer({text:'  '}),false);
assert.equal(evaluate(choice,key,a,9).score,0);
assert.equal(evaluate(choice,key,a,1).score,1);
assert.deepEqual(total([evaluate(choice,key,a,1),gradePart({marks:4,kind:'code'},{},{text:'code'})]),{score:1,max:5,unknown:0,pending:4,review:1,marked:1});
console.log('PASS online marking, unresolved marks, corrections and totals');

if(process.argv.includes('--catalogue')){
  const {readFileSync}=await import('node:fs');
  for(const subject of ['cs','physics']){
    const read=file=>JSON.parse(readFileSync(new URL('../dist/data/'+subject+'-'+file+'.json',import.meta.url)));
    const bank=read('practice'),forms=read('answer-forms'),keys=read('answer-keys');
    let unknown=0,manual=0,targets=0;
    for(const q of bank.questions){
      const fs=forms[q.id],ks=keys[q.id];
      assert(fs?.length&&ks?.length===fs.length,q.id);
      fs.forEach((f,i)=>{
        assert(f.marks===null||Number.isInteger(f.marks)&&f.marks>=0,q.id);
        assert.equal(gradePart(f,ks[i],{}).score,0);
        if(f.marks===null)unknown++;
        if(ks[i].manual)manual++;
        if(f.targets)targets+=f.targets.length;
      });
    }
    const probe=subject==='cs'?'CS-2024-M-12-Q01':'PHY-2024-M-42-Q01';
    assert.equal(forms[probe].reduce((sum,f)=>sum+f.marks,0),8);
    if(subject==='cs'){
      assert.equal(keys[probe][0].choice,'B');
      assert.equal(keys[probe][2].exact,'01001110');
      assert.deepEqual(keys['CS-2024-M-22-Q07'][1].cells,['0','0','0','0','0','1','0','0']);
    }else{
      assert.equal(gradePart(forms[probe][1],keys[probe][1],{text:'710 kJ'}).score,2);
    }
    console.log(subject,bank.papers.length,'papers,',bank.questions.length,'questions,',unknown,'unknown marks,',manual,'manual parts,',targets,'printed boxes');
  }
}
