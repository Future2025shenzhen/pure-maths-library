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

export function losses(attempts, catalog) {
  const topics = new Map(), reasons = new Map();
  for (const a of attempts) {
    a.questions.forEach((q,i) => {
      const [max,...tags] = catalog[a.paper][i];
      const lost = max - q.score;
      if (lost) {
        const reason = q.reason || '未分类';
        reasons.set(reason, (reasons.get(reason) || 0) + lost);
      }
      for (const tag of q.tags || tags) {
        const stat = topics.get(tag) || {tag, possible:0, lost:0, count:0};
        stat.possible += max;
        stat.lost += lost;
        stat.count++;
        topics.set(tag,stat);
      }
    });
  }
  return {
    topics: [...topics.values()].filter(t => t.lost).sort((a,b) => b.lost-a.lost || b.count-a.count),
    reasons: [...reasons].sort((a,b) => b[1]-a[1])
  };
}
