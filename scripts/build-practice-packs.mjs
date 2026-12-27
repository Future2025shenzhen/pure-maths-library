import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {applyClassification} from '../dist/classification.js';
import {applyPastScope} from '../dist/past-scope.js';

const dir=process.argv[2] || 'dist/data';
const file=name=>dir+'/'+name+'.json';
const read=name=>JSON.parse(readFileSync(file(name)));
const pack=(key,data)=>writeFileSync(file('start-'+key)+'.gz',gzipSync(JSON.stringify(data),{level:9}));
const marks=read('exam-analysis'),types=read('exam-types');
const coverage=new Set();
function register(paper,n){
  const id=paper+'#'+n;
  if(!marks[paper]?.[n-1] || coverage.has(id))throw Error('Unmatched or duplicate question '+id);
  coverage.add(id);
}
const chapters=read('maths-chapters'),archive=read('paper-archive');
const original=['P1','P2','P3'];
const scopes=Object.fromEntries(original.map(u=>[u,read(u.toLowerCase()+'-past-scope')]));
const bank=applyPastScope(applyClassification(read('past-bank'),read('classification')),scopes);
const layout=read('past-layout').questions;
const supplement=read('archive-supplement'),downloads=read('extra-downloads');
const extra=read('extra-papers'),topics=read('extra-topics');
const advanced=read('ial-papers'),ialTopics=read('ial-topics');
for(const unit of [...original,'P4','M1','S1']){
  const questions=bank.questions.filter(q=>q.stage===unit);
  for(const q of questions){
    register([q.stage,q.year,q.month,q.variant||'base'].join('-'),q.number);
    q.pages=layout[q.id]||q.pages;
    if(q.officialMarkScheme&&q.markSchemePages?.length){delete q.solutionZh;delete q.solutionSections;}
    delete q.scopeRequirements;
  }
  const files=Object.fromEntries(Object.entries(downloads).filter(([key])=>key.startsWith(unit+'-')));
  const name='extra-practice-'+unit;
  const additional=existsSync(file(name))?read(name):{};
  for(const [id,rows] of Object.entries(additional))for(const q of rows)register(id,q.n);
  if(!process.argv[2]){
    const previews=[...questions.flatMap(q=>q.pages.map(p=>p.preview)),...Object.values(additional).flatMap(rows=>rows.flatMap(q=>q.q))];
    if(previews.some(v=>v?.[1]!==1320))throw Error(unit+' has a missing or inconsistent maths preview');
    console.log('Verified '+unit+' widths for '+previews.length+' question previews');
  }
  const forUnit=table=>Object.fromEntries(Object.entries(table).filter(([k])=>k.startsWith(unit+'-')));
  const points=Object.fromEntries(Object.entries(marks).map(([k,rows])=>[k,rows.map(row=>[row[0]])]));
  pack(unit,{types:forUnit(types),points,questions,papers:bank.papers.filter(p=>p.stage===unit),external:bank.externalPapers.filter(p=>p.stage===unit),
    archive:archive.papers.filter(p=>p.stage===unit),chapters:chapters[unit],
    extra:[[{[unit]:extra[unit]},{[unit]:topics[unit],legacy:topics.legacy},{[unit]:supplement[unit]},files],additional]});
}
for(const key of ['physics','cs'])pack(key,{bank:read(key+'-practice'),taxonomy:read(key+'-chapters'),scope:key==='cs'?read('cs-past-scope'):null});
for(const key of ['biology','chemistry','economics','addmaths','esl','cambridge-maths','edexcel-further']){
  const isAdvanced=key in advanced;
  const catalog=isAdvanced?advanced:extra;
  const files=Object.fromEntries(Object.entries(downloads).filter(([id])=>id.startsWith(key+'-')));
  pack(key,{catalog:{[key]:catalog[key]},files,taxonomy:isAdvanced?ialTopics:topics,practice:read('extra-practice-'+key),supplement:{[key]:supplement[key]}});
}

for(const [paper,rows] of Object.entries(marks)){
  rows.forEach((_,i)=>{
    if(!coverage.has(paper+'#'+(i+1)))throw Error('Missing practice question '+paper+' Q'+(i+1));
  });
}
console.log('Verified '+coverage.size+' unique exam analysis links');

// Embed only the six maths catalogues so browsing papers never waits for account or download indexes.
if(!process.argv[2]){
  // Start the catalogue during HTML parsing. Expose nested module dependencies
  // to the preload scanner before module execution and avoid CSS request chains.
  const bootstrap=readFileSync('dist/practice-start.js','utf8');
  for(const page of ['past','index','extra-papers','analysis','books']){
    const path='dist/'+page+'.html';
    let html=readFileSync(path,'utf8');
    const script=/<script (?:async|defer) src="practice-start[.]js[?]v=2"><\/script>/;
    if(script.test(html)||page==='books'&&!html.includes('window.practicePack=')){
      html=html.replace(script,'').replace(/<meta charset="utf-8">/i,m=>m+'<script>'+bootstrap+'</script>');
    }
    const hints=new Set();
    for(const [,name] of html.matchAll(/<script type="module" src="([\w.-]+[.]js)(?:[?][^"]*)?">/g)){
      const source=readFileSync('dist/'+name,'utf8');
      for(const [,dep] of source.matchAll(/^import .*?from ['"]\.\/([\w.\-?=]+)['"]/gm))hints.add(dep);
    }
    if(page==='past'){
      hints.add('note-store.js?v=9');hints.add('p3-past-scope.js?v=1');
    }
    const links=[...hints].filter(dep=>!html.includes('href="'+dep+'"')).map(dep=>'<link rel="modulepreload" href="'+dep+'">').join('');
    html=html.replace(/<meta charset="utf-8">/i,m=>m+links);
    html=html.replace(/<link rel="stylesheet" href="([\w.-]+[.]css)(?:[?][^"]*)?">/g,(match,name)=>{
      const css=readFileSync('dist/'+name,'utf8');
      return css.length<80000&&!/@import|url\(|<\/style/i.test(css)?'<style>'+css+'</style>':match;
    });
    writeFileSync(path,html);
  }
  const units=new Set([...original,'P4','M1','S1']);
  const subset=table=>Object.fromEntries(Object.entries(table).filter(([key])=>units.has(key)));
  const compact={provisional:read('provisional-papers'),original:{papers:archive.papers.map(({stage,year,month,variant,pdf,markScheme,printPdf})=>
    ({stage,year,month,variant,pdf,markScheme,printPdf}))},extra:subset(extra),recent:subset(supplement),
    files:Object.fromEntries(Object.entries(downloads).filter(([key])=>units.has(key.split('-')[0])))};
  const payload=JSON.stringify(compact).replaceAll('<','\\u003c');
  for(const page of ['extra-papers','analysis']){
    const path='dist/'+page+'.html';
    const html=readFileSync(path,'utf8');
    writeFileSync(path,html.replace(/<!--MATH_ARCHIVE-->|<script id="math-archive" type="application\/json">.*?<\/script>/,
      ()=>'<script id="math-archive" type="application/json">'+payload+'</script>'));
  }
}
