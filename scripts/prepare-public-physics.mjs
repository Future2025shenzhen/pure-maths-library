import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { isPublishedExamFile, limitPhysicsBank, physicsPapers } from '../dist/physics-scope.js';

const dist = new URL('../dist/', import.meta.url);
const manifestPath = new URL('data/igcse-online-files.json', dist);
const bankPath = new URL('data/physics-question-bank.json', dist);
const manifest = JSON.parse(readFileSync(manifestPath));
const kept = manifest.files.filter(isPublishedExamFile);
for (const file of manifest.files.filter(file => !isPublishedExamFile(file))) {
  if (!/^assets\/igcse\/0625_[a-z0-9_]+\.pdf$/.test(file.path)) {
    throw new Error(`Unexpected Physics asset path: ${file.path}`);
  }
  rmSync(new URL(file.path, dist), { force: true });
}
manifest.files = kept;
manifest.knownGaps = manifest.knownGaps.filter(name => {
  const number = /^0625_[a-z0-9]+_[a-z]+_([1-6])\d\.pdf$/.exec(name)?.[1];
  return !number || physicsPapers.includes(Number(number));
});
const bank = limitPhysicsBank(JSON.parse(readFileSync(bankPath)));
writeFileSync(manifestPath, JSON.stringify(manifest));
writeFileSync(bankPath, JSON.stringify(bank));
console.log(`Published Physics papers 2, 4 and 6: ${bank.papers.length} papers, ${bank.questions.length} questions.`);

for (const [subject, original] of [
  ['physics', bank],
  ['cs', JSON.parse(readFileSync(new URL('data/cs-question-bank.json', dist)))]
]) {
  const search = {};
  const questions = original.questions.map(({searchText, ...question}) => {
    search[question.id] = searchText;
    return question;
  });
  const practice = JSON.stringify({...original, questions});
  writeFileSync(new URL(`data/${subject}-practice.json`, dist), practice);
  writeFileSync(new URL(`data/${subject}-practice-search.json`, dist), JSON.stringify(search));
  console.log(`Published ${subject} practice catalogue (${Buffer.byteLength(practice)} bytes) with a separate search index.`);
}
