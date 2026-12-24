// Browser-only practice estimates. Never execute a pupil's code or expressions.
export function hasAnswer(a = {}) {
  return Boolean(a.choice || a.text?.trim() || a.work?.trim() || a.ink?.length ||
    Object.values(a.cells || {}).some(v => typeof v === 'string' ? v.trim() : v));
}

const tidy = s => String(s ?? '').normalize('NFKC').toLowerCase().trim().replace(/[。.!]+$/, '').replace(/\s+/g, ' ');
const literal = s => tidy(s).replace(/^([01\s]+)$/, t => t.replace(/\s/g,''));
// Compare a complete printed SQL solution as text. Preserve string literals
// and never execute a query from a pupil or a mark scheme.
function queryText(s) {
  return s.trim().replace(/;\s*$/,'').split(/("[^"]*"|'[^']*')/g)
    .map((t,i)=>i%2 ? t : t.toLowerCase().replace(/\s+/g,' ').replace(/\s*([,()=<>])\s*/g,'$1')).join('');
}
function quantity(value) {
  const s = String(value).trim().replace(/⁻/g,'-').normalize('NFKC')
    .replace(/[−–]/g, '-').replace(/(?<=\d)[ ,](?=\d{3}(?:\D|$))/g,'')
    .replace(/\s/g,'').replace(/[xX×*]10\^?(-?\d+)/, 'e$1');
  const hit = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-Z°μΩ%][a-zA-Zμ°Ω%/·\d^-]*)?$/.exec(s);
  if (!hit || !Number.isFinite(+hit[1])) return null;
  return {value:+hit[1], unit:(hit[2] || '').replace(/\^/g,'')};
}
const stop = new Set('a an are and at be by can each for from has have in into is it may of on or so that the their then this to was when where which will with word words example e g equivalent owtte'.split(' '));
function tokens(s) {
  return [...new Set((tidy(s).match(/[a-z0-9]+/g) || [])
    .filter(t=>!stop.has(t)).map(t=>t.length>4?t.replace(/ies$/,'y').replace(/(?!ss)s$/,''):t))];
}
function matches(answer, point) {
  const text=tidy(answer);
  if (!text) return false;
  const words=new Set(tokens(text));
  const negative = s => /\b(?:never|not|no|cannot|without|isn't|can't|doesn't|don't)\b/.test(s);
  return point.split(/\s*\/\/\s*|\s+OR\s+/).some(candidate=>{
    const p=tidy(candidate).replace(/\s*\(1\)/g,'');
    if (text===p) return true;
    if (negative(text)!==negative(p) || /[=×÷<>]/.test(p)) return false;
    if (/\bunique identifier\b/.test(p) &&
      /\b(?:uniquely identifies|unique (?:for|to) each|each \w+ has a unique)\b/.test(text)) return true;
    const terms=tokens(p);
    if (terms.length===1) return terms[0].length>2 && words.has(terms[0]);
    return terms.length>1 && terms.filter(t=>words.has(t)).length>=Math.ceil(terms.length*0.78);
  });
}

// Pending means the remaining marks cannot safely be decided from a text match.
export function gradePart(form, key={}, answer={}) {
  const max=form.marks ?? null;
  const result=(score,reason,review=false,meta={})=>({max,score,reason,review,...meta});
  if (max===0) return result(0,'本题取消计分');
  if (!hasAnswer(answer)) return result(0,'未作答',max===null);
  if (max===null || key.manual) return result(null,'请按原评分表核分',true);
  const kind=answer.kind || form.kind;
  const cells=answer.cells || {};
  if (answer.ink?.length || kind==='draw') return result(null,'请对照原图、标注与过程核分',true);
  if (key.choice && /^[A-D]$/.test(key.choice)) {
    const mine=answer.choice || (answer.text||'').trim().toUpperCase();
    if (/^[A-D]$/.test(mine)) return result(mine===key.choice?max:0,'正确选项 '+key.choice);
  }
  if (kind===form.kind && (key.cells || key.checks)) {
    const correct=key.cells
      ? key.cells.map((v,i)=>(key.alternatives?.[i]||[v]).some(item=>literal(item)===literal(cells[i+'-0'])))
      : key.checks.map((v,r)=>Array.from({length:form.cols},(_,c)=>Boolean(cells[r+'-'+c])===v.includes(c)).every(Boolean));
    const n=correct.filter(Boolean).length;
    const score=key.thresholds?.filter(t=>n>=t).length ?? (n===correct.length ? max : null);
    return result(score,n+' / '+correct.length+' 行与参考答案一致',score===null,{correct});
  }
  if (key.exact && answer.text?.trim()) {
    const match=literal(answer.text)===literal(key.exact);
    const fixed=/^[01 ]{4,}$/.test(key.exact) || /^(?:\d+|[A-F0-9]{2})$/.test(key.exact);
    if (match || fixed) return result(match?max:0,'参考答案 '+key.exact);
  }
  if (key.numbers?.length && answer.text?.trim()) {
    const input=quantity(answer.text);
    const values=key.numbers.map(quantity).filter(Boolean);
    const same=values.filter(v=>input && Math.abs(v.value-input.value)<=Math.max(Math.abs(v.value)*1e-9,Number.MIN_VALUE));
    if (same.some(v=>v.unit===input.unit))
      return result(max,'数值与单位匹配，请核对有效数字和步骤',true);
    if (same.length) return result(null,'数值匹配，请核对单位和过程分',true);
    return result(null,'请核对数值、单位换算和过程分',true);
  }
  if (['truth','checks','table','ticks','choice'].includes(kind))
    return result(null,'请逐行对照评分表',true);
  if (kind==='code' && key.sql && queryText(answer.text||'')===queryText(key.sql))
    return result(max,'完整 SQL 与评分表示例匹配，请检查题目给定的内容',true);
  if (kind==='code' && max>=10)
    return result(null,'请对照评分等级检查逻辑、完整性和测试情况',true);
  const points=key.points || [];
  const hits=points.map(p=>matches([answer.text,answer.work].filter(Boolean).join(' '),p));
  const n=hits.filter(Boolean).length;
  if (!points.length || !n) return result(null,'未能可靠匹配，请对照原评分表',true,{hits});
  return result(Math.min(n,max),'匹配到 '+n+' 条参考表述，需复核语义和给分上限',true,{hits});
}

export function evaluate(form,key,answer,manual) {
  const result=gradePart(form,key,answer);
  if (Number.isInteger(manual) && manual>=0 && manual<=result.max && result.max!==null) {
    return {...result,score:manual,review:false,manual:true};
  }
  return result;
}

export function total(parts) {
  const sum = attr => parts.reduce((n,p)=>n+(p[attr]??0),0);
  const ungraded=parts.filter(p=>p.score===null);
  return {score:sum('score'),max:sum('max'),unknown:parts.filter(p=>p.max===null).length,
    pending:ungraded.reduce((n,p)=>n+(p.max??0),0),review:parts.filter(p=>p.review).length,
    marked:parts.filter(p=>p.manual).length};
}
