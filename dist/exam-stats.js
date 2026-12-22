export function total(attempt) {
  return attempt.questions.reduce((sum, q) => sum + Number(q.score), 0);
}

export function selectAttempts(attempts, {unit, from, to, scope}) {
  const ordered = attempts.filter(a => !a.draft && (!unit || a.paper.startsWith(unit + '-')))
    .sort((a,b) => a.date.localeCompare(b.date) || a.created - b.created);
  const byPaper = new Map();
  for (const a of ordered) {
    if (scope === 'last' || !byPaper.has(a.paper)) byPaper.set(a.paper, a);
  }
  return ordered.filter(a => (scope === 'all' || a === byPaper.get(a.paper)) &&
    (!from || a.date >= from) && (!to || a.date <= to));
}

export function causes(q) {
  return q.reasons ?? (q.reason ? [q.reason] : []);
}

// The original backup format only has question tags, without explicit weak points.
export function reviewTags(q, defaults) {
  return q.weak ?? q.tags ?? defaults;
}

// Only normalize display groups. Personal tags and backups keep the original spelling.
const aliases = new Map([
  ['区间的范围','区间R的范围'],['指数与对数应用题','指数与对数模型'],
  ['绝对值方程','绝对值方程与不等式'],['绝对值不等式','绝对值方程与不等式'],
  ['三角函数的性质','三角函数的性质或图像'],['绝对值函数交点个数','绝对值函数交点问题'],
  ['求导','导数'],['微分','导数'],['函数图像','函数的图像'],['函数值域','函数的范围'],
  ['指对数应用题','指数与对数模型'],['三角恒等式证明','三角函数的证明']
]);
export function topicName(tag) {
  return aliases.get(tag) || tag;
}

export function sortHistory(rows, order) {
  const date = (a,b) => a.date.localeCompare(b.date) || a.created-b.created;
  const session = a => {
    const [,year,month] = a.paper.split('-');
    return Number(year)*12+Number(month);
  };
  return [...rows].sort((a,b)=>{
    if (order==='earliest') return date(a,b);
    if (order==='newest' || order==='oldest') {
      return (session(a)-session(b))*(order==='newest'?-1:1) || date(b,a);
    }
    if (order==='high' || order==='low') {
      if (a.draft!==b.draft) return a.draft?1:-1;
      if (!a.draft) return (total(a)-total(b))*(order==='high'?-1:1) || date(b,a);
    }
    return date(b,a);
  });
}

// The mark belongs to the whole question. Count it once per distinct topic,
// including when two aliases on the same question resolve to the same label.
export function questionTopics(q, defaults) {
  return [...new Set([...(q.tags ?? defaults), ...(q.weak ?? [])].map(topicName))];
}

export function losses(attempts, catalog, types={}) {
  const scores = new Map();
  const topics = new Map(), selectedTopics = new Map(), oldTopics = new Map(), reasons = new Map();
  let missed=0, legacy=false;
  for (const a of attempts) {
    if (a.draft) continue;
    a.questions.forEach((q,i) => {
      const [max,...defaults] = catalog[a.paper][i];
      const lost = max - q.score;
      const tags = types[a.paper]?.[i] || defaults;
      for (const tag of questionTopics(q,tags)) {
        const row = scores.get(tag) || {tag, earned:0, possible:0, questions:0};
        row.possible += max;
        row.earned += q.score;
        row.questions++;
        scores.set(tag,row);
      }
      if (!lost) return;
      missed++;
      const selected = causes(q);
      for (const name of new Set(selected.length ? selected : ['未分类'])) {
        reasons.set(name,(reasons.get(name)||0)+1);
      }
      if (q.weak===undefined) legacy=true;
      const labels = reviewTags(q,tags);
      for (const tag of new Set(labels.map(topicName))) {
        for (const group of [topics, q.weak===undefined ? oldTopics : selectedTopics]) {
          const stat = group.get(tag) || {tag, lost:0, count:0};
          stat.lost += lost;
          stat.count++;
          group.set(tag,stat);
        }
      }
    });
  }
  const sorted=group=>[...group.values()].sort((a,b) => b.count-a.count || b.lost-a.lost);
  return {
    topicScores: [...scores.values()].map(row => ({
      // Actual scores cover all related questions. Only explicit checks assign losses.
      ...row, rate: row.earned/row.possible,
      lost: selectedTopics.get(row.tag)?.lost || 0,
      marked: selectedTopics.get(row.tag)?.count || 0
    })),
    missed, legacy, topics:sorted(topics), selectedTopics:sorted(selectedTopics), oldTopics:sorted(oldTopics),
    reasons: [...reasons].sort((a,b) => b[1]-a[1])
  };
}
