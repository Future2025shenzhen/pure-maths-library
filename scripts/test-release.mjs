import {readFileSync,existsSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
const text=path=>readFileSync('dist/'+path,'utf8');
const json=path=>JSON.parse(text(path));
for(const page of ['index','past','cs-bank','physics-bank','answer','books','analysis','account','extra-papers','offline']){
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
// Ignore the cache revision when checking the actual file on disk.
function checkIcon(src,sizes){
  const bytes=readFileSync('dist/'+src.split('?')[0]);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a',src);
  assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),sizes,src);
}
checkIcon('pure-180.png','180x180');
for(const icon of manifest.icons)checkIcon(icon.src,icon.sizes);
const bank=json('data/bank.json');
const ids=new Set(bank.questions.map(q=>q.id));
assert.equal(ids.size,bank.questions.length);
for(const path of ['app.js','mock-data.js','data/mock-P1.json','data/mock-P2.json','data/mock-P3.json']){
  assert(!existsSync('dist/'+path),path+' should stay out of published files');
}
assert(!existsSync('dist/review.js')&&!existsSync('dist/review-data.js'));
assert(!existsSync('dist/data/review-index.json'));
console.log('Offline book sizes and launch paths OK.',ids.size,'historical IDs preserved.');
