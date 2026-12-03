import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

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
