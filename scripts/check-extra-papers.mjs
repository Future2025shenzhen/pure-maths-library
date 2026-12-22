import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {igcseArchive} from '../dist/igcse-archive.js';

const root = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const data = JSON.parse(read('data/extra-papers.json'));
const codes = {P4:'WMA14', M1:'WME01', S1:'WST01', chemistry:'0620', biology:'0610', economics:'0455', esl:'0510', addmaths:'0606'};
assert.deepEqual(Object.keys(data).sort(), Object.keys(codes).sort());
for (const [subject, code] of Object.entries(codes)) {
  const rows = data[subject];
  const math = /^[A-Z]/.test(subject);
  assert(rows.length && rows.some(p => p.year === 2025 && p.month === 6), subject);
  if (subject !== 'P4') assert(rows.some(p => p.year === 2019), subject);
  assert.equal(new Set(rows.map(p => `${p.year}-${p.month}-${p.paper}`)).size, rows.length);
  for (const row of rows) {
    assert(row.year >= 2019 && row.year <= 2025 && (row.year !== 2025 || row.month <= 6));
    if (math) assert(/^[AR]?$/.test(row.paper) && [1,6,10].includes(row.month));
    else {
      assert(/^[1-6][1-3]$/.test(row.paper) && [3,6,10].includes(row.month));
      if (subject === 'esl') assert(row.year >= 2024 ? row.paper[0] === '1' : '12'.includes(row.paper[0]));
      if (['economics', 'addmaths'].includes(subject)) assert('12'.includes(row.paper[0]));
    }
    for (const type of ['qp', 'ms']) {
      assert(!/\s/.test(row[type]));
      const url = new URL(row[type]);
      assert.equal(url.protocol, 'https:');
      const name = url.pathname.split('/').pop().toLowerCase();
      if (math) {
        assert(!name.includes('c34'));
        if (url.hostname === 'qualifications.pearson.com') {
          assert(new RegExp(`^${code.toLowerCase()}[-_]01${row.paper.toLowerCase()}[-_]${type === 'qp' ? 'que' : '(?:rms|msc)'}[-_]`).test(name));
        } else {
          assert.equal(url.hostname, 'edemat.alevelclouds.com');
          assert.equal(name, `${String(row.year).slice(-2)}_${String(row.month).padStart(2,'0')}_${type}_${subject.toLowerCase()}${row.paper.toLowerCase()}.pdf`);
        }
      } else {
        const session = {3:'m',6:'s',10:'w'}[row.month];
        assert.equal(name, `${code}_${session}${String(row.year).slice(-2)}_${type}_${row.paper}.pdf`);
      }
    }
  }
  const key = math ? 'unit' : 'subject';
  assert(math ? read('past.html').includes(`<option>${subject}</option>`) : read('index.html').includes(`extra-papers.html?${key}=${subject}`));
}
assert.equal(data.addmaths.length, 92);
console.log('PASS paired exam archive, date cutoffs, current maths units and ESL reading/writing scope');

const topics = JSON.parse(read('data/extra-topics.json'));
for (const [unit, count] of Object.entries({P4:7, S1:7, M1:8, biology:20, chemistry:22, economics:36, esl:7, addmaths:17})) {
  assert.equal(topics[unit].length, count);
  assert(topics[unit].every(([zh,title]) => zh && /[A-Za-z]/.test(title) && title !== zh));
  assert(topics.sources[unit].startsWith('https://'));
  assert(topics.legacy[unit].flat().every(id => id >= 1 && id <= count));
}
assert.deepEqual(topics.P4.slice(0,2).map(chapter => chapter[1]), ['Proof','Partial fractions']);
assert.deepEqual(topics.S1.slice(1,3).map(chapter => chapter[1]), ['Measures of location and spread','Representations of data']);

const ialPapers = JSON.parse(read('data/ial-papers.json'));
const ialTopics = JSON.parse(read('data/ial-topics.json'));
const ialCodes = {FP1:'WFM01', FP2:'WFM02', FP3:'WFM03', M2:'WME02', M3:'WME03',
  S2:'WST02', S3:'WST03', D1:'WDM11'};
const home = read('index.html');
const subjectTemplate = read('extra-papers.html');
assert(home.includes('<title>Pure Practice · Mathematics / Physics / Computer Science</title>'));
for (const id of ['subject-tab', 'saved-tab', 'archive-tab', 'cloud-account-link', 'chapter-filter']) {
  assert(subjectTemplate.includes(`id="${id}"`), id);
}
for (const [subject, rows] of Object.entries(ialPapers)) {
  assert(home.includes(`extra-papers.html?subject=${subject}`));
  assert(rows.length > 100 && rows.some(row => row.year === 2019) && rows.some(row => row.year === 2025 && row.month === 6));
  assert.equal(new Set(rows.map(row => `${row.year}-${row.month}-${row.paper}`)).size, rows.length);
  assert.equal(ialTopics[subject].length, ialTopics.rules[subject].length);
  assert(ialTopics[subject].every(([zh, en]) => zh && /[A-Za-z]/.test(en) && zh !== en));
  for (const {year, month, paper, qp, ms} of rows) {
    assert(year >= 2019 && year <= 2025 && (year !== 2025 || month <= 6));
    for (const [kind, href] of [['qp', qp], ['ms', ms]]) {
      const url = new URL(href);
      const name = url.pathname.split('/').at(-1).toLowerCase();
      assert.equal(url.protocol, 'https:');
      if (subject === 'cambridge-maths') {
        assert(/^[1-7][1235]$/.test(paper) && (year === 2019 || paper[0] !== '7'));
        assert.equal(name, `9709_${{3:'m',6:'s',10:'w'}[month]}${String(year).slice(-2)}_${kind}_${paper}.pdf`);
      } else {
        const module = paper.replace(/[AR]$/, '');
        const variant = paper.slice(module.length).toLowerCase();
        assert(ialCodes[module] && [1, 6, 10].includes(month));
        if (module === 'D1' && year === 2019) assert(month >= 6);
        if (url.hostname === 'qualifications.pearson.com') {
          const type = kind === 'qp' ? 'que' : '(?:rms|msc)';
          assert(new RegExp(`^${ialCodes[module].toLowerCase()}[-_]01${variant}[-_]${type}[-_]`).test(name), name);
        } else {
          assert.equal(url.hostname, 'edemat.alevelclouds.com');
          assert.equal(name, `${String(year).slice(-2)}_${String(month).padStart(2,'0')}_${kind}_${paper.toLowerCase().replace('fp','f')}.pdf`);
        }
      }
    }
  }
}
assert.deepEqual([...new Set(ialPapers['edexcel-further'].map(row => row.paper.replace(/[AR]$/, '')))].sort(), Object.keys(ialCodes).sort());
const remainingChapters = ialTopics.chapterIds['edexcel-further'];
assert.equal(remainingChapters.length, ialTopics['edexcel-further'].length);
assert.equal(new Set(remainingChapters).size, remainingChapters.length);
assert(ialTopics.rules['edexcel-further'].every(([unit]) => Object.hasOwn(ialCodes, unit)));
for (const unit of ['S1', 'M1']) {
  assert(data[unit].length && read('past.html').includes(`<option>${unit}</option>`));
}
console.log('PASS independent 9709 and YFM01 routes, shared template, syllabus indexes and paired whole-paper archives');

const supplement = JSON.parse(read('data/archive-supplement.json'));
const schoolCatalog = JSON.parse(read('data/igcse-online-files.json'));
const originalCatalog = JSON.parse(read('data/paper-archive.json'));
const archives = {...data, ...ialPapers};
for (const subject of ['physics', 'cs']) archives[subject] = igcseArchive(schoolCatalog, subject).papers;
for (const unit of ['P1', 'P2', 'P3']) {
  archives[unit] = originalCatalog.papers.filter(row => row.stage === unit)
    .map(row => ({...row, paper: row.variant}));
}
assert.deepEqual(Object.keys(supplement).sort(), Object.keys(archives).sort());
const identity = ({year, month, paper}) => `${year}-${month}-${paper}`;
for (const [subject, rows] of Object.entries(supplement)) {
  const seen = new Set(archives[subject].map(identity));
  assert(rows.some(row => row.year === 2025 && row.month === 10), subject);
  assert(rows.some(row => row.year === 2026 && row.month === 6), subject);
  if (/^[A-Z]/.test(subject)) assert(rows.some(row => row.year === 2026 && row.month === 1), subject);
  for (const row of rows) {
    assert(!seen.has(identity(row)), `${subject} ${identity(row)}`);
    seen.add(identity(row));
    assert(row.year >= 2019);
    if (subject === 'physics') assert(/^[246][123]$/.test(row.paper));
    if (subject === 'cs') assert(/^[12][123]$/.test(row.paper));
    if (subject === 'esl') assert(/^1[123]$/.test(row.paper));
    if (subject === 'edexcel-further') assert(Object.hasOwn(ialCodes, row.paper.replace(/[AR]$/, '')));
    for (const url of [row.qp, row.ms]) {
      const {protocol, pathname} = new URL(url);
      assert.equal(protocol, 'https:');
      assert.match(pathname, /[.]pdf$/i);
      assert.doesNotMatch(pathname, /C34/i);
    }
    assert.notEqual(row.qp, row.ms);
  }
}
console.log('PASS recent whole-paper supplement, paired links, no duplicates, subject boundaries and date isolation');

const breakdown = JSON.parse(read('data/exam-analysis.json'));
const examKeys = [];
for (const unit of ['P1','P2','P3','P4','M1','S1']) {
  for (const entry of [...archives[unit], ...supplement[unit]]) {
    const key = [unit,entry.year,entry.month,entry.paper || 'base'].join('-');
    examKeys.push(key);
    const questions = breakdown[key];
    assert(questions?.length, key);
    assert.equal(questions.reduce((sum, [marks]) => sum + marks, 0), 75, key);
    for (const [marks,...tags] of questions) {
      assert(Number.isInteger(marks) && marks > 0, key);
      assert(tags.length && tags.every(tag => typeof tag === 'string' && tag.trim()), key);
    }
  }
}
assert.deepEqual(Object.keys(breakdown).sort(), examKeys.sort());
const {selectAttempts, losses, total} = await import('../dist/exam-stats.js');
const paper=examKeys.find(key=>key.startsWith('P1-'));
const run=(date,penalty,draft=false)=>({
  date, paper, draft, questions:breakdown[paper].map(([max],i)=>({score:i ? max : max-penalty}))
});
const runs=[run('2026-01-10',1),run('2026-02-10',0),run('2026-02-15',2,true)];
assert.equal(total(runs[0]),74);
assert.deepEqual(selectAttempts(runs,{scope:'first'}), [runs[0]]);
assert.deepEqual(selectAttempts(runs,{scope:'last'}), [runs[1]]);
assert.deepEqual(selectAttempts(runs,{scope:'all',from:'2026-02-10',to:'2026-02-10'}), [runs[1]]);
assert.deepEqual(selectAttempts(runs,{scope:'all',unit:'M1'}), []);
assert.equal(losses(runs.slice(0,2), breakdown).topics[0].lost,1);
console.log('PASS Edexcel analysis catalogue, totals, retakes, dates and draft exclusion');

const compactTypes=JSON.parse(read('data/exam-types.json'));
for(const [key,rows] of Object.entries(compactTypes)){
  assert.equal(rows.length,breakdown[key].length,key);
  for(const tags of rows)assert(tags.length && new Set(tags).size===tags.length,key);
}
const {sortHistory}=await import('../dist/exam-stats.js');
const original=run('2026-02-01',1);
Object.assign(original.questions[0],{tags:['求导','微分'],reason:'计算失误'});
const marked=run('2026-02-02',2);
Object.assign(marked.questions[0],{tags:['导数','积分'],weak:['积分'],reasons:['计算失误','方法不熟']});
const blank=run('2026-02-03',1);
Object.assign(blank.questions[0],{tags:['导数'],weak:[],reasons:[]});
const samples=[original,marked,blank];
const copy=structuredClone(samples);
const result=losses(samples,breakdown,compactTypes);
assert.equal(result.missed,3);
assert.deepEqual(result.selectedTopics,[{tag:'积分',count:1,lost:2}]);
assert.deepEqual(result.oldTopics,[{tag:'导数',count:1,lost:1}]);
assert.equal(new Map(result.reasons).get('计算失误'),2);
assert.equal(new Map(result.reasons).get('方法不熟'),1);
assert.equal(sortHistory(samples,'low')[0],marked);
assert.deepEqual(samples,copy);
console.log('PASS compact question types, multiple causes, selected weaknesses, preserved legacy data');

// Only explicitly selected losses reduce topic scores. Different question
// weights, aliases and overlapping tags must not distort a type's denominator.
const typeCatalog={'P1-2025-1-base':[[3,'旧分类'],[7,'积分'],[6,'图像']]};
const testPaper=Object.keys(typeCatalog)[0];
const testTypes={[testPaper]:[['导数'],['积分'],['图像']]};
const firstTry={paper:testPaper,date:'2026-01-01',questions:[
  {score:0,weak:['导数'],tags:['求导','导数','积分']},
  {score:7,weak:[]},
  {score:3,weak:[],tags:['自定义']}
]};
const lastTry={paper:testPaper,date:'2026-01-02',questions:[
  {score:3},{score:5},{score:6}
]};
const scoreRuns=[firstTry,lastTry,{...firstTry,draft:true}];
const byType=rows=>new Map(losses(rows,typeCatalog,testTypes).topicScores.map(t=>[t.tag,t]));
const stats=byType(scoreRuns);
assert.deepEqual(stats.get('积分'),{tag:'积分',earned:17,possible:17,rate:1,lost:0,questions:3,marked:0});
assert.deepEqual(stats.get('导数'),{tag:'导数',earned:3,possible:6,rate:0.5,lost:3,questions:2,marked:1});
assert.equal(stats.get('图像').rate,1);
assert.equal(stats.get('自定义').rate,1);
assert.equal(byType(selectAttempts(scoreRuns,{scope:'first'})).get('导数').rate,0);
assert.equal(byType(selectAttempts(scoreRuns,{scope:'last'})).get('积分').rate,1);
assert.equal(byType([{...firstTry,draft:true}]).size,0);
console.log('PASS weighted scores by type, aliases, overlapping tags, full marks, retakes and drafts');

// One 9-mark question, four marks lost. Unchecked and legacy tags carry no loss.
const trig=['辅助角公式','解三角方程'];
for (const [weak,expected] of [[undefined,[0,0]],[[],[0,0]],[[trig[0]],[4,0]],[trig,[4,4]]]) {
  const attempt={paper:testPaper,questions:[{score:5,tags:trig,weak}]};
  const report=losses([attempt],{[testPaper]:[[9,...trig]]});
  assert.deepEqual(report.topicScores.map(t=>t.lost),expected);
  assert(report.topicScores.every((t,i)=>t.rate===(9-expected[i])/9 && t.earned===9-expected[i] && t.possible===9));
  assert.equal(report.missed,1);
  assert.equal(total(attempt),5);
}
console.log('PASS full loss per checked topic, consistent topic rates and unchanged paper total');

// Unmarked losses on other questions must not reduce a partially marked topic.
const mixedRows = losses([{paper:testPaper, questions:[
  {score:48,weak:['P3导数']}, {score:48,weak:[]}, {score:81,weak:[]}
]}],{[testPaper]:[[50,'P3导数'],[52,'P3导数','解三角方程'],[85,'解三角方程']]}).topicScores;
assert.deepEqual(mixedRows.map(t=>[t.earned,t.possible,t.lost,t.rate]),[
  [100,102,2,100/102],[137,137,0,1]
]);
