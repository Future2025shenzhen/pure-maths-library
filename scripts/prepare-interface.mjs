// Overlay only front-end files on a restored Pages package. Never replace existing
// catalogues, PDFs, account configuration, downloadable files or generated images.
import {readFileSync as read, writeFileSync as write, readdirSync, copyFileSync, existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {applyClassification} from '../dist/classification.js';
import {validateBank} from '../dist/core.js';
const source=resolve('dist'), root=resolve(process.argv[2]||'dist');
const get=path=>read(join(root,path),'utf8');
const put=(path,text)=>write(join(root,path),text);
const json=path=>JSON.parse(get('data/'+path+'.json'));
const archive=/<script id="math-archive" type="application\/json">.*?<\/script>/s;
// On normal full builds these are the freshly generated pages. On interface
// releases restore only the audited catalogue block, with the new templates.
const block=get('analysis.html').match(archive)?.[0];
assert(block && block === get('extra-papers.html').match(archive)?.[0],'Check both embedded paper catalogues');
if(root!==source){
  for(const name of readdirSync(source)){
    if(!/\.(html|js|css|webmanifest|png)$/.test(name))continue;
    copyFileSync(join(source,name),join(root,name));
  }
}
const bank=applyClassification(validateBank(json('bank')),json('classification'));
const known=bank.questions.map(q=>q.id), active=bank.questions.filter(q=>!q.withdrawn).length;
const all=[];
for(const stage of Object.keys(bank.chapters)){
  const questions=bank.questions.filter(q=>q.stage===stage);
  const pack={version:bank.version,chapters:bank.chapters,questions,known,active};
  assert(questions.length && questions.every(q=>q.chapterLinks.length));
  const path='data/mock-'+stage+'.json';
  put(path,JSON.stringify(pack));
  all.push(...JSON.parse(get(path)).questions.map(q=>q.id));
}
assert.deepEqual(all.sort(),known.sort());
for(const page of ['past','index','extra-papers','analysis','books','physics-bank','cs-bank','answer','account']){
  const path=page+'.html';
  let html=get(path);
  if(['extra-papers','analysis'].includes(page)) html=html.replace('<!--MATH_ARCHIVE-->',()=>block);
  const startup=/<script (?:async|defer) src="practice-start[.]js[^"]*"><\/script>/;
  if(startup.test(html)){
    html=html.replace(startup,'').replace(/<meta charset="utf-8">/i,tag=>tag+'<script>'+get('practice-start.js')+'</script>');
  }
  const hints=new Set();
  for(const [,name] of html.matchAll(/<script type="module" src="([\w.-]+[.]js)(?:[?][^"]*)?">/g)){
    for(const [,dep] of get(name).matchAll(/^import .*?from ['"]\.\/([\w.\-?=]+)['"]/gm))hints.add(dep);
  }
  if(['index','past'].includes(page))hints.add('account-client.js');
  if(page==='past')hints.add('note-store.js?v=9');
  const links=[...hints].filter(dep=>!html.includes('href="'+dep+'"')).map(dep=>'<link rel="modulepreload" href="'+dep+'">').join('');
  html=html.replace(/<meta charset="utf-8">/i,tag=>tag+links);
  // Avoid making the phone wait for a waterfall of small, render-blocking sheets.
  html=html.replace(/<link rel="stylesheet" href="([\w.-]+[.]css)(?:[?][^"]*)?">/g,(tag,name)=>{
    const css=get(name);
    return !/@import|url\(|<\/style/i.test(css)?'<style>'+css+'</style>':tag;
  });
  put(path,html);
}
console.log('Prepared mobile pages and verified all '+known.length+' original question identities');

// Cross-reference actual question identities, including regional variants and
// supplements. Validate in memory without publishing a separate lookup file.
const {gunzipSync}=await import('node:zlib');
const links={};
for(const unit of ['P1','P2','P3','P4','S1','M1']){
  const pack=JSON.parse(gunzipSync(read(join(root,'data/start-'+unit+'.json.gz'))));
  for(const q of pack.questions){
    const paper=[unit,q.year,q.month,q.variant||'base'].join('-');
    links[paper+'#'+q.number]=q.id;
  }
  for(const [paper,rows] of Object.entries(pack.extra[1])){
    for(const q of rows)links[paper+'#'+q.n]??=paper+'-'+q.n;
  }
}
assert(Object.keys(links).length>500 && links['P3-2020-1-base#1']==='P3-2020-01-Q01');
const marks=json('exam-analysis');
for(const [key,id] of Object.entries(links)){
  const [paper,q]=key.split('#');
  assert(marks[paper]?.[+q-1],id+' score lookup');
}
assert.equal(new Set(Object.values(links)).size,Object.keys(links).length);
console.log(Object.keys(links).length,'question links checked.');
