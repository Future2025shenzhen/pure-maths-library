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
// Prior question IDs still belong to historical account imports and backups.
const known=bank.questions.map(q=>q.id);
assert.equal(new Set(known).size,known.length);
assert(bank.questions.every(q=>bank.chapters[q.stage] && q.chapterLinks.length));
for(const page of ['past','index','extra-papers','analysis','books','physics-bank','cs-bank','answer','account']){
  const path=page+'.html';
  let html=get(path);
  if(['extra-papers','analysis'].includes(page)) html=html.replace('<!--MATH_ARCHIVE-->',()=>block);
  const startup=/<script (?:async|defer) src="practice-start[.]js[^"]*"><\/script>/;
  if(startup.test(html)){
    html=html.replace(startup,'').replace(/<meta charset="utf-8">/i,tag=>tag+'<script>'+get('practice-start.js')+'</script>');
  }
  // Keep the navigation frame available even while a page module downloads.
  html=html.replace('<script async src="pp-arrival.js?v=8"></script>',()=>'<script>'+get('pp-arrival.js')+'</script>');
  const hints=new Set();
  for(const [,name] of html.matchAll(/<script type="module" src="([\w.-]+[.]js)(?:[?][^"]*)?">/g)){
    for(const [,dep] of get(name).matchAll(/^import .*?from ['"]\.\/([\w.\-?=]+)['"]/gm))hints.add(dep);
  }
  if(page==='past')hints.add('account-client.js');
  if(page==='past')hints.add('note-store.js?v=9');
  const links=[...hints].filter(dep=>!html.includes('href="'+dep+'"')).map(dep=>'<link rel="modulepreload" href="'+dep+'">').join('');
  html=html.replace(/<meta charset="utf-8">/i,tag=>tag+links);
  // Avoid making the phone wait for a waterfall of small, render-blocking sheets.
  html=html.replace(/<link rel="stylesheet" href="([\w.-]+[.]css)(?:[?][^"]*)?">/g,(tag,name)=>{
    const css=get(name);
    return !/@import|url\(|<\/style/i.test(css)?'<style>'+css+'</style>':tag;
  });
  if(page==='index'){
    const engine=get('diamond.js');
    assert(!/<\/script/i.test(engine));
    html=html.replace('<script src="diamond.js?v=1"></script>',()=>'<script>'+engine+'</script>');
    // Ship the public UI in the HTML, independent of cached JS or account APIs.
    const ui=get('ui-release-r15.js').replace('export default async function activate','async function activate');
    const main=get('home-start.js').replace(/^import .*;$/gm,'');
    const sourceText=[get('pp-shell.js'),get('pp-home.js'),ui,main].join('\n;\n');
    assert(!/<\/script/i.test(sourceText));
    const marker='<script type="module" src="home-start.js?v=1"></script>';
    assert(html.includes(marker));
    html=html.replace(marker,()=>'<script type="module">'+sourceText+'</script>');
    // The UI module is now inline. No duplicate fetch while starting offline.
    html=html.replace(/<link rel="modulepreload"[^>]+>/g,'');
    // Inline the small registration too, so the cached cover needs no subrequests.
    html=html.replace('<script defer src="pwa.js?v=1"></script>',()=>'<script data-file="pwa.js?v=1">'+get('pwa.js')+'</script>');
  }
  put(path,html);
}
// Tie the service worker revision to the actual public files, including
// future home edits. Otherwise a cache-first HTML page could stay stale.
const {createHash}=await import('node:crypto');
const shellHash=createHash('sha256');
for(const name of ['index.html','offline.html','offline.js','pwa.js','pp-shell.css','offline.css','manifest.webmanifest','local-surface.js','pure-180.png','pure-192.png'])shellHash.update(get(name));
put('sw.js',get('sw.js').replace(/const shell=prefix\+'[^']+';/,"const shell=prefix+'"+shellHash.digest('hex').slice(0,16)+"';"));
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

// Publish a checksummed inventory with the Pages build for the Tencent mirror.
if(process.env.GITHUB_ACTIONS==='true' && process.env.GITHUB_REF==='refs/heads/main'){
  const {writeInventory}=await import('./release-inventory.mjs');
  writeInventory(root,process.env);
}
