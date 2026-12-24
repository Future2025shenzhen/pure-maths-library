import {readFileSync,existsSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
const text=path=>readFileSync('dist/'+path,'utf8');
const json=path=>JSON.parse(text(path));
for(const page of ['index','past','cs-bank','physics-bank','answer','books','analysis','account','extra-papers','review','offline']){
  const source=text(page+'.html');
  for(const part of ['manifest.webmanifest','pwa.js?v=1','pure-180.png'])assert(source.includes(part),page+' '+part);
  for(const [,path] of source.matchAll(/(?:src|href)="([a-z\d.-]+\.(?:js|css|html|png|webmanifest))(?:[?#][^"]*)?"/ig)){
    assert(existsSync('dist/'+path),page+' '+path);
  }
}
for(const [unit,bytes] of [['p1',24980915],['p2',24813118],['p3',14362757]]){
  assert.equal(statSync('dist/assets/'+unit+'.pdf').size,bytes,unit+' offline download metadata');
}
for(const page of ['analysis','extra-papers'])assert(text(page+'.html').includes('id="math-archive"'));
for(const path of ['assets/pdfjs/pdf.mjs','assets/pdfjs/pdf.worker.mjs','sw.js','data/review-pages.json','data/extra-practice-chemistry.json'])assert(statSync('dist/'+path).size);
const manifest=json('manifest.webmanifest');
assert.equal(manifest.scope,'./');
for(const icon of manifest.icons)assert(statSync('dist/'+icon.src).size>0);
const bank=json('data/bank.json');
const ids=bank.questions.map(q=>q.id).sort();
for(const stage of ['P1','P2','P3']){
  const pack=json('data/mock-'+stage+'.json');
  assert.deepEqual(pack.known.sort(),ids);
  assert(pack.questions.every(q=>q.stage===stage));
}
const map=json('data/review-index.json');
const marks=json('data/exam-analysis.json');
for(const [key,id] of Object.entries(map)){
  const [paper,q]=key.split('#');
  assert(marks[paper]?.[+q-1],id+' score lookup');
}
assert.equal(new Set(Object.values(map)).size,Object.keys(map).length);
console.log('Offline book sizes and launch paths OK.',ids.length,'mock IDs and',Object.keys(map).length,'question links checked.');
