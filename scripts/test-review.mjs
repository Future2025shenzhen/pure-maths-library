import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
for(const file of ['analysis.html','index.html','pp-home.js','account.html','answer.js','manifest.webmanifest','offline.html','sw.js']){
  assert.doesNotMatch(read(file),/复习中心|复习错题|按题目复习失分点|\breview\.html/,file);
}
// Old bookmarks still work. Original paper review and past-paper favourites remain.
assert.match(read('review.html'),/http-equiv="refresh" content="0;url=analysis.html"/);
assert.match(read('analysis.js'),/exam-review\.js/);
assert.doesNotMatch(read('pp-home.js'),/course=maths#saved/);
assert.match(read('index.html'),/location\.hash==='#saved'\?'&record=saved'/);
assert.match(read('pp-home.js'),/record=saved/);
assert.match(read('account-page.js'),/pp\.review\.v1/);
assert.match(read('offline.html'),/offline\.css/);
assert.match(read('sw.js'),/offline\.css/);
console.log('PASS retired review center, legacy bookmarks, saved lists and paper review');
