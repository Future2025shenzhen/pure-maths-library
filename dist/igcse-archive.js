import {isPublishedExamFile} from './physics-scope.js?v=1';

const months = {m: 3, s: 6, w: 10};
const attachments = {ci: '实验说明', pm: '预发布材料'};
const supplements = {er: '考官报告', gt: '分数线'};

export function igcseArchive(manifest, subject) {
  const pairs = new Map();
  const materials = [];
  for (const file of manifest.files) {
    if (file.subject !== subject || !isPublishedExamFile(file)) continue;
    const month = months[file.session];
    if (Object.hasOwn(supplements, file.type)) {
      materials.push({year: file.year, month, label: supplements[file.type], path: file.path});
      continue;
    }
    if (!file.paper) continue;
    const key = `${file.year}-${month}-${file.paper}`;
    if (!pairs.has(key)) pairs.set(key, {year: file.year, month, paper: file.paper, attachments: []});
    const row = pairs.get(key);
    if (file.type === 'qp' || file.type === 'ms') row[file.type] = file.path;
    if (Object.hasOwn(attachments, file.type)) row.attachments.push({label: attachments[file.type], path: file.path});
  }
  const sorted = (a, b) => b.year - a.year || b.month - a.month;
  return {
    papers: [...pairs.values()].filter(row => row.qp || row.ms).sort((a,b) => sorted(a,b) || a.paper.localeCompare(b.paper)),
    materials: materials.sort(sorted)
  };
}
