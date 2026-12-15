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

export function losses(attempts, catalog) {
  const topics = new Map(), reasons = new Map();
  let missed=0, legacy=false;
  for (const a of attempts) {
    if (a.draft) continue;
    a.questions.forEach((q,i) => {
      const [max,...defaults] = catalog[a.paper][i];
      const lost = max - q.score;
      if (!lost) return;
      missed++;
      const selected = causes(q);
      for (const name of new Set(selected.length ? selected : ['未分类'])) {
        reasons.set(name,(reasons.get(name)||0)+1);
      }
      if (q.weak===undefined) legacy=true;
      for (const tag of new Set(reviewTags(q,defaults))) {
        const stat = topics.get(tag) || {tag, lost:0, count:0};
        stat.lost += lost;
        stat.count++;
        topics.set(tag,stat);
      }
    });
  }
  return {
    missed, legacy,
    topics: [...topics.values()].sort((a,b) => b.count-a.count || b.lost-a.lost),
    reasons: [...reasons].sort((a,b) => b[1]-a[1])
  };
}
