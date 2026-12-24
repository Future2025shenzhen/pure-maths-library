import {applyClassification} from './classification.js?v=16';
import {validateBank} from './core.js?v=16';

const pending = new Map();
async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('题库暂时无法读取');
  return response.json();
}

async function fetchStage(stage) {
  try {
    const pack = await read('data/mock-'+stage+'.json?v=16-1');
    validateBank(pack);
    const known=new Set(pack.known);
    if (!pack.questions.length || !pack.questions.every(q=>q.stage===stage &&
        known.has(q.id) && q.chapterLinks?.length) || known.size !== pack.known.length ||
        !Object.keys(pack.chapters).every(unit=>pack.known.some(id=>id.startsWith(unit)))) throw Error('题库索引不完整');
    return pack;
  } catch {
    // Historical URLs, older browsers and local source-only builds keep working.
    const [bank,index] = await Promise.all([read('data/bank.json?v=16'),read('data/classification.json?v=16')]);
    applyClassification(validateBank(bank),index);
    return {...bank,known:bank.questions.map(q=>q.id),active:bank.questions.filter(q=>!q.withdrawn).length};
  }
}
export function loadStage(stage) {
  if(!['P1','P2','P3'].includes(stage))throw Error('请选择数学单元');
  if(!pending.has(stage))pending.set(stage,fetchStage(stage).catch(e=>{pending.delete(stage);throw e}));
  return pending.get(stage);
}
