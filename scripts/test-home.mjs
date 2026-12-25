import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const home=read('index.html');
for(const name of ['index.html','entry.js','pp-home.js','pp-shell.js']){
  assert.doesNotMatch(read(name),/模拟题|原创题库|course=maths|\bmock\b|\bapp\.js/i,name);
}
assert.match(home,/id="cloud-account-link"/);
assert.match(home,/href="past\.html\?stage=P3"/);
const route=home.match(/<script id="legacy-destination">([\s\S]*?)<\/script>/)[1];
function target(path,lastUnit){
  const url=new URL(path,'https://example.test/');
  let href;
  runInNewContext(route,{
    URLSearchParams,location:{search:url.search,hash:url.hash,replace:s=>{href=s}},
    localStorage:{getItem(key){assert.equal(key,'pp.lastUnit');return JSON.stringify(lastUnit)}}
  });
  return href;
}
assert.equal(target('index.html'),undefined);
assert.equal(target('index.html?course=maths#books'),'books.html');
assert.equal(target('index.html?course=maths#library','P2'),'past.html?stage=P2');
assert.equal(target('index.html?course=maths&stage=P1#saved','P2'),'past.html?stage=P1&record=saved');
assert.equal(target('index.html?course=maths&stage=invalid#papers'),'past.html?stage=P3');
console.log('PASS home links and retired maths bookmarks');
