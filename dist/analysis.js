import {openReview} from './exam-review.js?v=2';
import {previousTypes} from './previous-types.js?v=1';
import {startSync, retention, recoverChecks} from './exam-sync.js?v=5';
import {mountPreviews,clearPreviews} from './exam-preview.js?v=2';
import {account, mountAccountLink} from './account-client.js';
import {total, selectAttempts, losses, causes, reviewTags, topicName, questionTopics, sortHistory} from './exam-stats.js?v=8';

const $ = id => document.getElementById(id);
const units = ['P1','P2','P3','P4','S1','M1'];
const reasons = ['概念不清','方法不熟','计算失误','审题疏漏','时间不足','步骤不全','其他'];
const params = new URLSearchParams(location.search);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateString = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const average = values => values.length ? +(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1) : '—';
const compare = (a,b) => a.date.localeCompare(b.date) || a.created-b.created;
const sourceMap = new Map(), nativePapers=new Set();
// Older P1–P3 records are also part of the original account's question catalogue.
async function syncNative(entry){
  if(!account.user || !nativePapers.has(entry.paper))return;
  const [unit,year,month,variant]=entry.paper.split('-');
  const state=account.getState('past');
  entry.questions.forEach((q,i)=>{
    if(q.bank?.at!==entry.updated)return;
    const id=unit+'-'+year+'-'+month.padStart(2,'0')+(variant==='base'?'':variant)+'-Q'+String(i+1).padStart(2,'0');
    for(const field of ['done','saved']){
      if(q.bank[field]===true&&!state[field].includes(id))state[field].push(id);
      if(q.bank[field]===false)state[field]=state[field].filter(v=>v!==id);
    }
  });
  await account.commitState('past',state);
}
let catalog, types, storageKey, attempts = [], editing, dirty = false, visible = [], orderedKeys;
function paperName(key) {
  const [unit,year,month,variant] = key.split('-');
  return unit + ' · ' + year + ' 年 ' + month + ' 月' + (variant==='base' ? '' : ' ' + variant + ' 卷');
}
function validDate(date) {
  return typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}
function valid(a) {
  const rows = catalog[a?.paper];
  return Array.isArray(rows) && typeof a.id === 'string' && /^[\w-]+$/.test(a.id) &&
    Number.isSafeInteger(a.created) && Number.isSafeInteger(a.updated) && validDate(a.date) &&
    typeof a.draft === 'boolean' && typeof a.reflection === 'string' &&
    (a.duration === null || (Number.isInteger(a.duration) && a.duration > 0 && a.duration <= 1440)) &&
    (a.review === undefined || (Number.isInteger(a.review) && a.review >= 0 && a.review < a.duration)) &&
    Array.isArray(a.questions) && a.questions.length === rows.length &&
    a.questions.every((q,i) => (q?.bank===undefined || (Number.isSafeInteger(q.bank?.at)&&typeof q.bank.done==='boolean'&&
      (q.bank.saved===null||typeof q.bank.saved==='boolean'))) && typeof q?.note === 'string' && (q.reason === '' || reasons.includes(q.reason)) &&
      (q.tags === undefined || (Array.isArray(q.tags) && q.tags.length && q.tags.every(tag=>typeof tag==='string' && tag.trim()))) &&
      (q.reasons === undefined || (Array.isArray(q.reasons) && q.reasons.every(r=>reasons.includes(r)))) &&
      (q.weak === undefined || (Array.isArray(q.weak) && q.weak.every(t=>(q.tags||rows[i].slice(1)).includes(t)))) &&
      ((a.draft && q.score === null) || (Number.isInteger(q.score) && q.score >= 0 && q.score <= rows[i][0])));
}
function checkedList(list) {
  if (!Array.isArray(list) || !list.every(valid) || new Set(list.map(a=>a.id)).size !== list.length) {
    throw Error('记录格式或分值不正确，请核对备份。');
  }
  return list;
}
function read() {
  return checkedList(JSON.parse(localStorage.getItem(storageKey) || '[]'));
}
let requestSync;
function readTrash(){
  const key=storageKey+':trash';
  const all=checkedList(JSON.parse(localStorage.getItem(key)||'[]'));
  const rows=all.filter(a=>a.deletedAt+retention>Date.now());
  if(rows.length!==all.length)localStorage.setItem(key,JSON.stringify(rows));
  return rows;
}
function cacheTrash(rows){
  localStorage.setItem(storageKey+':trash',JSON.stringify(checkedList(rows)));
}
function write(list, remote=false, actions=[]) {
  const text=JSON.stringify(checkedList(list));
  const queue=storageKey+':actions';
  const old=localStorage.getItem(queue);
  const oldTrash=localStorage.getItem(storageKey+':trash');
  try{
    if(actions.length){
      const bin=new Map(readTrash().map(row=>[row.id,row]));
      for(const [id,value] of actions){
        if(value==='restore')bin.delete(id);
        else bin.set(id,{...value.row,deletedAt:value.at});
      }
      cacheTrash([...bin.values()]);
    }
    if(account.user && actions.length){
      const pending=new Map(JSON.parse(old)||[]);
      for(const [id,value] of actions)pending.set(id,value==='restore'?value:{updated:value.row.updated,at:value.at});
      localStorage.setItem(queue,JSON.stringify([...pending]));
    }
    localStorage.setItem(storageKey,text);
  }
  catch(e){
    if(oldTrash===null)localStorage.removeItem(storageKey+':trash');
    else localStorage.setItem(storageKey+':trash',oldTrash);
    if(old===null)localStorage.removeItem(queue);
    else localStorage.setItem(queue,old);
    throw e;
  }
  attempts = list;
  if(!remote)requestSync?.();
}
function notify(text) {
  $('status').hidden = !text;
  $('status').textContent = text;
}
const chosenUnits = new Set(), chosenPapers = new Set();
const unitMatches = key => !chosenUnits.size || chosenUnits.has(key.split('-')[0]);
function updateFilters() {
  for(const b of $('unit-filter').children)
    b.setAttribute('aria-pressed',String(b.value ? chosenUnits.has(b.value) : !chosenUnits.size));
  const completed=new Set(attempts.filter(a=>!a.draft && unitMatches(a.paper)).map(a=>a.paper));
  for(const key of chosenPapers)if(!completed.has(key))chosenPapers.delete(key);
  $('paper-filter').querySelector('summary').textContent='已做试卷 · '+(chosenPapers.size?'已选 '+chosenPapers.size:'全部')+' / '+completed.size+' 套';
  const options=$('paper-options');
  const keys=orderedKeys.filter(key=>completed.has(key));
  if(options.dataset.keys!==keys.join(',')){
    options.dataset.keys=keys.join(',');
    options.innerHTML=keys.map(k=>`<label><input type="checkbox" value="${esc(k)}">${esc(paperName(k))}</label>`).join('') || '该范围尚未完成试卷';
  }
  for(const input of options.querySelectorAll('input'))input.checked=chosenPapers.has(input.value);
  $('papers-all').setAttribute('aria-pressed',String(!chosenPapers.size));
}
function nav() {
  const unit = [...chosenUnits][0] || 'P1';
  $('practice').href = 'past.html?stage=' + unit;
  $('saved').href = 'past.html?stage=' + unit + '&record=saved';
  $('archive').href = 'extra-papers.html?unit=' + unit + '&view=archive';
  $('books').href = 'books.html?unit=' + unit;
}
function limits() {
  const range = $('range').value;
  $('dates').hidden = range !== 'custom';
  if (range === 'custom') return {from:$('from').value,to:$('to').value};
  if (range === '0') return {};
  const first = new Date();
  first.setDate(first.getDate() - Number(range) + 1);
  return {from:dateString(first),to:dateString(new Date())};
}
function trend(list) {
  const points = list.map((a,i) => ({
    x:list.length === 1 ? 300 : 42 + 530*i/(list.length-1), y:185 - 161*total(a)/75,
    a, score:total(a)
  }));
  const coords = points.map(p => p.x + ',' + p.y).join(' ');
  const guides = [0,25,50,75].map(n => {
    const y = 185 - 161*n/75;
    return `<text x="3" y="${y+5}">${n}</text><path class="guide" d="M34 ${y}H582"/>`;
  }).join('');
  const dots = points.map(({x,y,a,score},i) => {
    const label = a.date + ' ' + paperName(a.paper) + ' ' + score + ' 分';
    return `<g role="button" tabindex="0" data-edit="${a.id}" data-paper="${a.paper}" aria-label="${label}"><title>${label}</title>
      <circle cx="${x}" cy="${y}" r="5"/>${list.length<=12||i===points.length-1?`<text x="${x}" y="${y-11}" text-anchor="middle">${score}</text>`:''}</g>`;
  }).join('');
  const dates = points.map(({x,a},i) => {
    if (i && i !== points.length-1 && (i%Math.ceil(points.length/6) || points.length-1-i < points.length/8)) return '';
    return `<text x="${x}" y="211" text-anchor="middle">${a.date.slice(5).replace('-','/')}</text>`;
  }).join('');
  return `<svg viewBox="0 0 605 225" aria-label="按作答日期排列的成绩，选择数据点查看作答" class="trend">
    <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#527e91" stop-opacity=".32"/><stop offset="1" stop-color="#527e91" stop-opacity="0"/></linearGradient></defs>
    ${guides}<polygon fill="url(#fill)" points="${points[0].x},185 ${coords} ${points.at(-1).x},185"/>
    <polyline points="${coords}"/>${dots}${dates}</svg>`;
}
let topicOrder = 'lost', topicStats = [], topicExpanded = true;
const percentage = rate => +(rate * 100).toFixed(1) + '%';
function topicRows() {
  const ordered = [...topicStats].sort((a,b) => {
    const primary = topicOrder === 'rate' ? a.rate-b.rate : b[topicOrder]-a[topicOrder];
    return primary || b.lost-a.lost || a.rate-b.rate || b.possible-a.possible;
  });
  const rows = ordered.map(t => `<button type="button" data-topic="${esc(t.tag)}">
    <span class="topic-label">${esc(t.tag)}
      <small>共 ${t.questions} 题 · 勾选 ${t.marked} 题</small>
    </span>
    <span class="topic-marks">${t.earned} / ${t.possible} 分</span>
    <span class="topic-loss${t.lost?"":" full"}"><span>勾选失分 </span>${t.lost} 分</span>
    <span class="track"><span style="width:${100*t.rate}%"></span></span>
    <b>${percentage(t.rate)}</b>
  </button>`);
  return rows.slice(0,6).join('') + (rows.length>6 ?
    `<details><summary>其余 ${rows.length-6} 个题型</summary>${rows.slice(6).join('')}</details>` : '');
}
function topicPanel(items, earned, possible) {
  topicStats = items;
  const orders = [['lost','勾选失分最多'],['rate','得分率最低'],['marked','勾选最多'],['possible','总分最高']];
  return `<section class="panel weak">
    <div class="panel-heading"><h2><button type="button" id="topic-toggle" aria-expanded="${topicExpanded}" aria-controls="topic-content">
        优先复习 <span>${topicExpanded?'收起 ▴':'展开 ▾'}</span>
      </button></h2>
      <select id="topic-order" ${topicExpanded?"":"hidden"} aria-label="题型排序">${orders.map(([key,label]) =>
        `<option value="${key}" ${topicOrder===key?'selected':''}>${label}</option>`).join('')}</select>
    </div>
    <div id="topic-content" ${topicExpanded?"":"hidden"}>
    <div class="topic-overview"><span>整卷合计 <strong>${earned} / ${possible} 分</strong></span>
      <span>得分率 <strong>${percentage(earned/possible)}</strong></span><span>共 ${items.length} 个题型</span></div>
    <small>只给勾选的「不熟练的题型」记失分。多选时每个题型都记整题失分，整卷只扣一次。</small>
    <small>题型得分 = 相关题满分之和 − 勾选失分。未勾选时得分率为 100%。点击题型可查看原题实际得分。</small>
    <div class="topic-columns"><span>题型</span><span>题型得分 / 满分</span><span>勾选失分</span><span>得分率</span></div>
    <div id="topic-rows">${topicRows()}</div>
    </div>
  </section>`;
}
function dashboard(list) {
  if (!list.length) {
    if (attempts.some(a=>!a.draft)) return '<div class="panel empty-state">筛选范围内还没有完整成绩。<button data-reset>清除筛选</button></div>';
    return `<section class="panel welcome"><div><h2>从一套试卷开始</h2>
      <p>选卷后逐题填分，系统会计算总分、追踪重做进步，并汇总常见失分原因。</p>
      <button class="primary" data-start>选择试卷</button></div>
      <div class="unit-list">${units.map(u=>`<button data-unit="${u}"><b>${u}</b><span>${orderedKeys.filter(k=>k.startsWith(u+'-')).length} 套</span></button>`).join('')}</div></section>`;
  }
  const scores = list.map(total);
  const times = list.map(a=>a.duration).filter(Boolean);
  const split = list.filter(a=>a.review !== undefined);
  const breakdown = split.length ? `<small>分项记录 ${split.length} 次 · 平均做题 ${average(split.map(a=>a.duration-a.review))} 分钟，检查 ${average(split.map(a=>a.review))} 分钟</small>` : '';
  const {topicScores,reasons:errors,missed} = losses(list,catalog,types);
  const timed = list.filter(a=>a.duration && a.duration<=90).length;
  const metrics = [['平均分',average(scores),'/ 75'],['最高分',Math.max(...scores),'/ 75'],['平均总用时',average(times),'分钟'],['已完成',list.length,'次']];
  return `<div class="metrics">${metrics.map(([label,n,unit])=>`<div><span>${label}</span><strong>${n}</strong> <small>${unit}</small></div>`).join('')}</div>
    <div class="charts"><section class="panel"><div class="panel-heading"><h2>成绩走势</h2><small>按作答日期 · 满分 75</small></div>${trend(list)}${times.length?`<small>已填写用时的 ${times.length} 次中，${timed} 次在 90 分钟内完成。</small>${breakdown}`:''}</section>
    <section class="panel"><h2>失分原因</h2>${missed ? `<small>共 ${missed} 道失分题 · 点击错因查看对应题目 · 同一题可有多个原因</small>
    ${errors.map(([name,n])=>`<button type="button" class="reason" data-cause="${esc(name)}"><span>${esc(name)}</span><div class="track"><div style="width:${100*n/missed}%"></div></div><b>${n} 题</b></button>`).join('')}` : '<p>全部满分，没有失分记录。</p>'}</section></div>
    ${topicPanel(topicScores,scores.reduce((sum,n)=>sum+n,0),list.length*75)}`;
}
const searchText=new WeakMap();
const detailsById=new Map();
function revealHistory(card){
  const renderBody=detailsById.get(card.dataset.id);
  if(!card.open||!renderBody)return;
  card.insertAdjacentHTML('beforeend',renderBody());
  detailsById.delete(card.dataset.id);
}
let causeFilter='', reviewFilter='';
function syncExpand() {
  const rows=[...$('history').querySelectorAll('details')];
  $('expand-all').disabled=!rows.length;
  $('expand-all').textContent=rows.length && rows.every(row=>row.open)?'全部收起':'全部展开';
}
function historyRows() {
  const open=new Set([...$('history').querySelectorAll('details[open]')].map(row=>row.dataset.id));
  const term = $('search').value.trim().toLowerCase();
  const related = new Map();
  const scope = $('topic-scope').value;
  $('topic-history').hidden = !reviewFilter && !causeFilter;
  $('topic-scope').hidden=!!causeFilter;
  $('topic-history').querySelector('strong').textContent = causeFilter || reviewFilter;
  const matches=visible.filter(a=>{
    if(reviewFilter||causeFilter){
      if(a.draft)return false;
      const indices = new Set();
      a.questions.forEach((q,i)=>{
        const max=catalog[a.paper][i][0];
        if(causeFilter){
          const names=causes(q);
          if(q.score<max && (names.length?names:['未分类']).includes(causeFilter))indices.add(i);
          return;
        }
        if(scope!=='all' && q.score===max)return;
        if(scope==='marked' && !q.weak?.map(topicName).includes(reviewFilter))return;
        if(questionTopics(q,defaultTypes(a.paper,i)).includes(reviewFilter))indices.add(i);
      });
      related.set(a.id,indices);
      return indices.size>0;
    }
    if(!term)return true;
    if(!searchText.has(a))searchText.set(a,[a.paper,paperName(a.paper),a.date,a.reflection,...a.questions.flatMap((q,i)=>[q.note,...causes(q),...(q.tags||catalog[a.paper][i].slice(1)),...reviewTags(q,defaultTypes(a.paper,i)).map(topicName)])].join(' ').toLowerCase());
    return searchText.get(a).includes(term);
  });
  const rows=sortHistory(matches,'newest');
  $('row-count').textContent=rows.length;
  clearPreviews($('history'));
  detailsById.clear();
  const byPaper=new Map(),positions=new Map();
  for(const a of attempts){
    if(a.draft)continue;
    if(!byPaper.has(a.paper))byPaper.set(a.paper,[]);
    byPaper.get(a.paper).push(a);
  }
  for(const runs of byPaper.values())runs.sort(compare).forEach((r,i)=>positions.set(r.id,i));
  $('history').innerHTML = rows.map(a=>{
    const runs = byPaper.get(a.paper)||[];
    const index = positions.get(a.id)??-1;
    const diff = index>0 ? total(a)-total(runs[index-1]) : null;
    const timeDiff = index>0 && a.duration && runs[index-1].duration ? a.duration-runs[index-1].duration : null;
    const timing = timeDiff===null ? '' : ' · 用时 '+(timeDiff>0?'+':'')+timeDiff+' 分钟';
    const delta = diff===null ? '' : `<small class="delta ${diff<0?'down':''}">较上次 ${diff>0?'+':''}${diff} 分${timing}</small>`;
    const indices=related.get(a.id);
    const detail=indices ? [...indices].map(i=>
      'Q'+(i+1)+' '+a.questions[i].score+'/'+catalog[a.paper][i][0]+' 分').join(' · ') : '';
    detailsById.set(a.id,()=>{
    const review=a.questions.map((q,i)=>{
      const [max]=catalog[a.paper][i];
      if(q.score===null || q.score===max || (indices && !indices.has(i)))return '';
      const labels=reviewTags(q,defaultTypes(a.paper,i));
      return `<li><b>Q${i+1}</b><span>${causes(q).map(esc).join('、')||'未标错因'}</span>
        ${labels.length?`<span class="review-tags">${q.weak===undefined?'题型':'复习'} · ${labels.map(esc).join('、')}</span>`:''}</li>`;
    }).join('');
    return `
      ${a.review!==undefined?`<small>做题 ${a.duration-a.review} 分钟 · 检查 ${a.review} 分钟</small>`:''}
      <ial-grade paper="${a.paper}" score="${a.draft?'':total(a)}"></ial-grade>
      <div class="row-tools"><button type="button" data-review="${a.id}">复盘试卷</button><button data-edit="${a.id}">${a.draft?'继续录入':'查看与编辑'}</button>${a.draft?'':`<button data-again="${a.paper}">再做一次</button>`}<button data-delete="${a.id}">删除</button></div>
      <small>点击题号查看原题和答案</small><div class="score-strip" aria-label="逐题得分，点击查看该题">${a.questions.map((q,i)=>{
        const max=catalog[a.paper][i][0];
        return `<button type="button" data-preview="${i+1}" ${indices?.has(i)?'class="topic-match"':''} aria-expanded="false" aria-label="查看第 ${i+1} 题原题，得 ${q.score??"—"} 分，满分 ${max}" style="--rate:${100*q.score/max}%"><span>Q${i+1}</span>${q.score??"—"}/${max}</button>`;
      }).join('')}</div><div class="exam-preview" hidden></div>
      ${review?`<ul class="review-list">${review}</ul>`:""}
      ${a.reflection?`<p>${esc(a.reflection)}</p>`:''}
      <div class="row-bottom"><button type="button" data-collapse>收起</button></div>`;
    });
    return `<details class="history-item" data-paper-key="${a.paper}" data-id="${a.id}" ${open.has(a.id)?'open':''}><summary><span><strong>${paperName(a.paper)}</strong><small>${a.date} · ${a.draft?'草稿':'第 '+(index+1)+' 次'}${a.duration?' · 共 '+a.duration+' 分钟':''}</small>${detail?`<small class="topic-detail">${detail}</small>`:''}</span>
      <span class="run-score"><b>${a.draft?a.questions.filter(q=>q.score!==null).length+' 题已填':total(a)+' / 75'}</b>${delta}</span></summary></details>`;
  }).join('') || '<p class="no-history">暂无符合条件的作答记录</p>';
  $('history').querySelectorAll('details[open]').forEach(revealHistory);
  syncExpand();
}
// Project old labels for display only. The stored record remains the source for edits and backups.
function displayAttempt(a) {
  if(!a || !previousTypes[a.paper] || !types[a.paper])return a;
  const questions=a.questions.map((q,i)=>{
    const current=defaultTypes(a.paper,i), original=catalog[a.paper][i].slice(1);
    const tags=q.tags||original;
    const same=xs=>xs.length===tags.length && xs.every((x,j)=>x===tags[j]);
    const splitIntegral=current.includes('通过导函数求原函数') && current.includes('P1不定积分')
      && same(current.filter(t=>t!=='通过导函数求原函数'));
    const system=!same(current) && (splitIntegral || same(previousTypes[a.paper][i]) || same(original));
    const unique=xs=>[...new Set(xs)];
    const convert=t=>{
      if(t==='P1不定积分' && current.includes('通过导函数求原函数') && !current.includes(t))return '通过导函数求原函数';
      if(current.includes(topicName(t)) || ['区间的范围','指数与对数应用题','绝对值方程','绝对值不等式','三角函数的性质'].includes(t))return topicName(t);
      if(system){
        const choices=({'积分':['P1不定积分','通过导函数求原函数','三角函数积分','定积分求面积'],
          '导数':['P1导数','P2导数','P3导数','求导化为指定形式'],'切线与法线':['P1导数'],
          '函数':['P3函数'],'函数的范围':['P3函数'],'迭代公式':['迭代法求根'],
          '不等式':['区间R的范围'],'三角函数图像':['三角函数的图像']})[t];
        return choices?.find(x=>current.includes(x))||t;
      }
      return t;
    };
    const all=q.weak?.length && tags.every(t=>q.weak.includes(t));
    const weak=all && system ? current : q.weak?.map(convert);
    const labels=system ? unique([...current,...(weak||[])]) : unique(tags.map(convert));
    return {...q,tags:labels,...(weak?{weak:unique(weak)}:{})};
  });
  return {...a,questions};
}
function render() {
  nav();
  updateFilters();
  const {from,to}=limits();
  const filtered=attempts.filter(a=>unitMatches(a.paper)&&(!chosenPapers.size||chosenPapers.has(a.paper)));
  if (from && to && from>to) {
    $('dashboard').innerHTML='<p role="alert">开始日期应早于或等于结束日期。</p>';
    visible=[];
  } else {
    const list=selectAttempts(filtered,{from,to,scope:$('scope').value}).map(displayAttempt);
    const drafts=filtered.filter(a=>a.draft && (!from||a.date>=from) && (!to||a.date<=to));
    visible=[...drafts.map(displayAttempt),...list].sort(compare).reverse();
    $('dashboard').innerHTML=dashboard(list);
  }
  historyRows();
}
function fillPapers(unit) {
  $('paper').replaceChildren(...orderedKeys.filter(k=>k.startsWith(unit+'-')).map(k=>new Option(paperName(k).split(' · ')[1],k)));
}
function defaultTypes(key,i) {
  return types[key]?.[i] || catalog[key][i].slice(1);
}
function checkboxes(options,checked,kind) {
  return options.map(value=>`<label class="choice"><input type="checkbox" class="${kind}" value="${esc(value)}" ${checked.includes(value)?'checked':''}><span>${esc(value)}</span></label>`).join('');
}
function checked(row,kind) {
  return [...row.querySelectorAll('.'+kind+':checked')].map(el=>el.value);
}
function parseTypes(input) {
  return [...new Set(input.value.split(/[、,，]/).map(t=>t.trim()).filter(Boolean))];
}
function syncTypes(row) {
  const field=row.querySelector('.custom-tags');
  const labels=parseTypes(field);
  field.setCustomValidity(labels.length?'':'至少保留一个题型');
  const weak=checked(row,'weak-type');
  const previous=[...row.querySelectorAll('.weak-type')].map(box=>box.value);
  const removed=previous.filter(t=>!labels.includes(t));
  const added=labels.filter(t=>!previous.includes(t));
  if(removed.length===1 && added.length===1){
    if(weak.includes(removed[0]))weak.push(added[0]);
  }else weak.push(...added);
  row.querySelector('.types').textContent=labels.join(' · ');
  row.querySelector('.weak-types').innerHTML=checkboxes(labels,weak,'weak-type');
  for(const option of row.querySelectorAll('.preset'))option.checked=labels.includes(option.value);
}
const unitGroups={
 "P1": [
  [
   "常用题型",
   [
    "基础代数",
    "坐标几何",
    "区间R的范围",
    "数形结合",
    "三角基本运算与定理",
    "三角函数的图像",
    "三角函数交点个数",
    "弧度制",
    "P1导数",
    "P1不定积分",
    "通过导函数求原函数",
    "其他"
   ]
  ]
 ],
 "P2": [
  [
   "常用题型",
   [
    "数学证明",
    "P2长除法",
    "圆的坐标几何",
    "对数与指数运算",
    "指数与对数转换",
    "二项式展开",
    "二项式展开相乘",
    "数列应用题",
    "递推数列",
    "级数",
    "解三角方程",
    "三角函数的证明",
    "三角函数的性质或图像",
    "微分应用题",
    "P2导数",
    "梯形法则",
    "定积分求面积",
    "其他"
   ]
  ]
 ],
 "P3": [
  [
   "函数与图像",
   [
    "P3函数",
    "反函数",
    "复合函数",
    "函数上点坐标的变化"
   ]
  ],
  [
   "绝对值",
   [
    "绝对值函数",
    "绝对值方程与不等式",
    "绝对值函数交点问题"
   ]
  ],
  [
   "三角函数",
   [
    "三角函数的图像",
    "辅助角公式",
    "三角函数的证明",
    "解三角方程"
   ]
  ],
  [
   "微积分",
   [
    "P3导数",
    "求导化为指定形式",
    "积分",
    "三角函数积分"
   ]
  ],
  [
   "数值解",
   [
    "根的区间",
    "迭代法求根"
   ]
  ],
  [
   "代数与应用",
   [
    "P3长除法",
    "指数与对数模型",
    "其他"
   ]
  ]
 ]
};
let groups;
function showOptions(row){
  const selected=parseTypes(row.querySelector('.custom-tags'));
  const known=new Set(groups.flatMap(([,tags])=>tags));
  const custom=new Set();
  const collect=t=>{if(!known.has(t)&&(!known.has(topicName(t))||selected.includes(t)))custom.add(t);};
  const unit=$('module').value;
  for(const r of attempts){
    if(r.paper.startsWith(unit+'-'))for(const q of displayAttempt(r).questions)q.tags?.forEach(collect);
  }
  $('questions').querySelectorAll('.custom-tags').forEach(input=>parseTypes(input).forEach(collect));
  row.querySelector('.type-groups').innerHTML=[...groups,['我的标签',[...custom]]].filter(([,tags])=>tags.length)
    .map(([label,tags])=>`<fieldset><legend>${label}</legend><div class="choices">${checkboxes(tags,selected,'preset')}</div></fieldset>`).join('');
}
function buildRows(a) {
  const key=$('paper').value, source=sourceMap.get(key);
  $('source').hidden=!source.printPdf;
  if(source.printPdf)$('source').href=source.printPdf;
  else $('source').removeAttribute('href');
  $('source').textContent='打开省纸版';
  $('scheme').href=source.downloadMs || source.ms;
  const unit=key.split('-')[0];
  groups=unitGroups[unit] || [['常用题型',[...new Set(orderedKeys.filter(k=>k.startsWith(unit+'-')).flatMap(k=>catalog[k].flatMap((_,i)=>defaultTypes(k,i))))]]];
  const previous=attempts.filter(r=>r.paper===key).sort((a,b)=>b.updated-a.updated);
  clearPreviews($('questions'));
  $('questions').innerHTML=catalog[key].map(([max,...original],i)=>{
    const q=a?.questions[i], label='第 '+(i+1)+' 题';
    const prior=previous.find(r=>r.questions[i].tags)?.questions[i];
    const skills=q ? q.tags||original : (unitGroups[unit] ? defaultTypes(key,i) : prior?.tags||defaultTypes(key,i));
    const reference=q && unitGroups[unit] && skills.join('、')!==defaultTypes(key,i).join('、')
      ? '<small>本卷题型　'+defaultTypes(key,i).map(esc).join(' · ')+'</small>' : '';
    // Unscored drafts and full marks have no previous mistake selections.
    const weak=(!q || q.score===null || q.score===max) ? skills : (q.weak ?? []);
    return `<div class="question" data-paper-key="${key}" role="group" aria-label="${label}">
      <div class="question-label"><strong>Q${i+1}</strong><button class="preview-toggle" type="button" aria-expanded="false" data-preview="${i+1}">原题</button> <span class="types">${skills.map(esc).join(' · ')}</span>${reference}</div>
      <label class="mark"><input aria-label="${label}得分" class="score" type="number" inputmode="numeric" min="0" max="${max}" required value="${q?.score??''}"> / ${max}</label>
      <textarea class="note" rows="1" aria-label="${label}备注" placeholder="逐题备注">${esc(q?.note||'')}</textarea>
      <div class="bank-flags" role="group" aria-label="${label}题库标记">
        <label><input type="checkbox" class="bank-done" aria-label="${label}在题库中标为已做">已做</label>
        <label><input type="checkbox" class="bank-saved" aria-label="${label}在题库中收藏">收藏</label>
      </div>
      <button class="edit-types" type="button" aria-expanded="false" aria-label="${label}编辑题型">编辑题型</button>
      <div class="exam-preview" hidden></div>
      <div class="type-editor" hidden>
       <label>本题标签 · 用顿号分隔，可直接修改或添加
        <input class="custom-tags" aria-label="${label}题型标签" value="${esc(skills.join('、'))}">
       </label>
       <div class="type-groups"></div>
      </div>
      <div class="mistakes" hidden>
       <fieldset><legend>失分原因 · 多选</legend><div class="choices">${checkboxes(reasons,q?causes(q):[],'cause')}</div></fieldset>
       <fieldset class="weak-field"><legend>不熟练的题型</legend><div class="choices weak-types">${checkboxes(skills,weak,'weak-type')}</div></fieldset>
      </div>
    </div>`;
  }).join('');
  $('date').onchange();
  updateScore();
  const overrides=JSON.parse(localStorage.getItem(storageKey+':practice')||'{}');
  for(const [i,row] of [...$('questions').children].entries()){
    const flags=a?.questions[i]?.bank;
    if(flags){
      row.querySelector('.bank-done').checked=flags.done;
      row.querySelector('.bank-saved').checked=!!flags.saved;
      if(!flags.done)row.dataset.doneOverride='1';
      if(flags.saved!==null&&flags.saved!==!row.querySelector('.mistakes').hidden)row.dataset.savedOverride='1';
    }
    if(a){
      const manual=overrides[key+'#'+(i+1)];
      for(const field of ['done','saved']){
        if(manual?.[field]?.at>=(flags?.at??a.created)){
          row.querySelector('.bank-'+field).checked=manual[field].value;
          row.dataset[field+'Override']='1';
        }
      }
    }
  }
}
function updateScore() {
  let sum=0, filled=0;
  const scores=$('questions').querySelectorAll('.score');
  for(const input of scores) {
    const row=input.closest('.question'),valid=input.validity.valid;
    const lost=valid&&input.valueAsNumber<Number(input.max);
    row.querySelector('.mistakes').hidden=!lost;
    const done=row.querySelector('.bank-done'),saved=row.querySelector('.bank-saved');
    done.disabled=saved.disabled=!valid;
    if(!row.dataset.doneOverride)done.checked=valid;
    if(!row.dataset.savedOverride)saved.checked=lost;
    if(input.validity.valid){sum+=input.valueAsNumber;filled++;}
  }
  const panel=$('grade-panel');
  if(panel && panel.getAttribute('paper')!==$('paper').value)panel.setAttribute('paper',$('paper').value);
  panel?.setAttribute('score',filled===scores.length?String(sum):'');
  $('total').textContent=sum+' / 75 分';
  $('progress').textContent=`已填 ${filled} / ${scores.length} 题`;
}
// Old backups contain a total only. Keep the split unknown until explicitly entered.
function setTiming(attempt) {
  const legacy = Boolean(attempt?.duration && attempt.review === undefined);
  $('split-time').hidden = !legacy;
  $('review-field').hidden = legacy;
  $('solve-label').textContent = legacy ? '原总用时（分钟）' : '做题用时（分钟）';
  $('duration').required=false;
  $('duration').placeholder='选填';
  $('duration').value = attempt?.duration ? attempt.duration - (attempt.review ?? 0) : '';
  $('review').value = attempt?.review ?? '';
  updateTime();
}
function updateTime() {
  const solve = $('duration'), review = $('review');
  const minutes = solve.valueAsNumber || 0, check = review.valueAsNumber || 0;
  solve.setCustomValidity(review.value && !solve.value ? '请先填写做题用时' : '');
  review.setCustomValidity(minutes + check > 1440 ? '总用时不能超过 1440 分钟' : '');
  const duration = minutes && solve.validity.valid && review.validity.valid ? minutes + check : null;
  $('elapsed').textContent = duration ? '合计 '+duration+' 分钟' : '合计 —';
  return duration;
}
function openEditor(key, attempt) {
  editing=attempt;
  dirty=false;
  const unit=key?.split('-')[0] || [...chosenUnits][0] || 'P1';
  $('module').value=unit;
  fillPapers(unit);
  if(key) $('paper').value=key;
  $('date').max=dateString(new Date());
  $('date').value=attempt?.date||dateString(new Date());
  setTiming(attempt);
  $('reflection').value=attempt?.reflection||'';
  $('module').disabled=$('paper').disabled=Boolean(attempt);
  $('editor-title').textContent=attempt?(attempt.draft?'继续录入':'作答详情'):'录入成绩';
  $('draft').hidden=Boolean(attempt&&!attempt.draft);
  $('error').hidden=true;
  buildRows(displayAttempt(attempt));
  $('editor').showModal();
  $('editor').scrollTop=0;
}
function closeEditor() {
  if (dirty&&!confirm('放弃这次未保存的修改？')) return;
  dirty=false;
  $('editor').close();
}
function problem(e) {
  $('error').textContent=e.message;
  $('error').hidden=false;
  $('error').scrollIntoView({block:'nearest'});
}
function save(draft) {
  try {
    const duration=updateTime();
    if (!['date','duration','review'].every(id=>$(id).reportValidity())) return;
    const questions=[];
    for(const row of $('questions').children) {
      const input=row.querySelector('.score');
      if (!(draft && !input.value && !input.validity.badInput) && !input.reportValidity()) return;
      const tags=parseTypes(row.querySelector('.custom-tags'));
      if(!tags.length)throw Error('请给第 '+(questions.length+1)+' 题至少保留一个题型');
      const lost=!row.querySelector('.mistakes').hidden;
      const selected=lost?checked(row,'cause'):[];
      const score=input.value===''?null:input.valueAsNumber;
      const prior=editing?.questions[questions.length];
      if(prior && !row.dataset.changed && prior.score===score && !row.dataset.causeChanged){
        questions.push({...prior,note:row.querySelector('.note').value});
        continue;
      }
      const q={score,reason:selected[0]||'',reasons:selected,note:row.querySelector('.note').value};
      if(!prior || row.dataset.typesChanged || previousTypes[editing?.paper])q.tags=tags;
      else if(prior.tags)q.tags=prior.tags;
      if(!prior || prior.weak!==undefined || row.dataset.changed || prior.score!==score)
        q.weak=lost?checked(row,'weak-type'):[];
      questions.push(q);
    }
    const now=Date.now();
    questions.forEach((q,i)=>{
      const row=$('questions').children[i],old=editing?.questions[i];
      if(q.score===null){delete q.bank;return;}
      if(old && q.score===old.score && !row.dataset.bankChanged){
        if(old.bank)q.bank=old.bank;
        return;
      }
      const saved=row.querySelector('.bank-saved').checked;
      q.bank={at:now,done:row.querySelector('.bank-done').checked,
        saved:saved||row.dataset.savedOverride||q.score<catalog[$('paper').value][i][0]?saved:null};
    });
    const entry={id:editing?.id||crypto.randomUUID(),created:editing?.created||now,updated:now,
      date:$('date').value,paper:$('paper').value,duration,
      review:duration && !$('review-field').hidden ? Number($('review').value) : undefined,
      reflection:$('reflection').value,questions,draft};
    const current=read();
    if (editing && current.find(r=>r.id===editing.id)?.updated!==editing.updated) throw Error('该记录已在另一页面更新，请重新打开后编辑。');
    write([...current.filter(a=>a.id!==entry.id),entry]);
    syncNative(entry).catch(()=>notify('成绩已保存在本机，题库账号标记暂未确认同步。'));
    dirty=false;
    $('editor').close();
    causeFilter=reviewFilter='';$('search').value='';
    render();
    if (!visible.some(a=>a.id===entry.id)) reset();
    window.scrollTo(0,0);
    notify(draft?'草稿已保存，尚未计入统计。':'成绩已保存。');
  } catch(e) { problem(e); }
}
function reset() {
  chosenUnits.clear();chosenPapers.clear(); $('range').value='0'; $('scope').value='all'; causeFilter=reviewFilter='';$('search').value='';
  render();
}
function wire() {
  $('unit-filter').innerHTML=['',...units].map(u=>`<button type="button" value="${u}">${u||'全部单元'}</button>`).join('');
  $('unit-filter').onclick=e=>{
    if(!e.target.matches('button'))return;
    const key=e.target.value;
    if(!key)chosenUnits.clear();
    else if(chosenUnits.has(key))chosenUnits.delete(key);
    else chosenUnits.add(key);
    chosenPapers.clear();render();
  };
  $('paper-options').onchange=({target})=>{
    if(target.checked)chosenPapers.add(target.value);
    else chosenPapers.delete(target.value);
    render();
  };
  $('papers-all').onclick=()=>{chosenPapers.clear();render();};
  for(const id of ['range','from','to','scope']) $(id).onchange=render;
  $('search').oninput=()=>{causeFilter=reviewFilter='';historyRows();};
  $('topic-scope').onchange=historyRows;
  $('topic-clear').onclick=()=>{causeFilter=reviewFilter='';$('search').value='';historyRows();$('search').focus();};
  $('dashboard').onchange=e=>{
    if(e.target.id!=='topic-order')return;
    topicOrder=e.target.value;
    $('topic-rows').innerHTML=topicRows();
  };
  $('history').addEventListener('toggle',e=>{if(e.target.matches('.history-item')){revealHistory(e.target);syncExpand();}},true);
  $('expand-all').onclick=()=>{
    const rows=[...$('history').querySelectorAll('details')];
    const expand=rows.some(r=>!r.open);
    for(const row of rows){row.open=expand;if(expand)revealHistory(row);}
    syncExpand();
  };
  $('date').onchange=()=>{
    if (!$('date').value) return;
    const runs=attempts.filter(a=>a.paper===$('paper').value && !a.draft && a.id!==editing?.id &&
      compare(a,{date:$('date').value,created:editing?.created||Date.now()})<0).sort(compare);
    $('questions').querySelectorAll('.question-label').forEach((label,i)=>{
      label.querySelector('small')?.remove();
      if (!runs.length)return;
      const previous=document.createElement('small');
      previous.textContent='上次 '+runs.at(-1).questions[i].score+' / '+catalog[$('paper').value][i][0];
      label.append(previous);
    });
  };
  $('split-time').onclick=()=>{
    $('split-time').hidden=true;
    $('review-field').hidden=false;
    $('solve-label').textContent='做题用时（分钟）';
    $('duration').value='';
    $('duration').required=true;
    $('duration').placeholder='原合计 '+editing.duration+' 分钟';
    $('duration').focus();
    updateTime();
    dirty=true;
  };
  $('create').onclick=()=>openEditor();
  $('close').onclick=closeEditor;
  $('editor').oncancel=e=>{e.preventDefault();closeEditor();};
  $('questions').onkeydown=e=>{
    if(e.key==='Enter' && !e.isComposing && e.target.matches('.custom-tags')){
      e.preventDefault();e.target.closest('.question').querySelector('.edit-types').click();return;
    }
    if (e.key==='Enter' && e.target.classList.contains('score')){
      e.preventDefault();
      const next=e.target.closest('.question').nextElementSibling;
      if(next)next.querySelector('.score').focus();
      else $('reflection').focus();
    }
  };
  $('score-form').onsubmit=e=>{e.preventDefault();save(false);};
  $('draft').onclick=()=>save(true);
  $('score-form').oninput=e=>{
    if (['paper','module'].includes(e.target.id)) return;
    dirty=true;
    if(['duration','review'].includes(e.target.id))updateTime();
    if(e.target.classList.contains('score'))updateScore();
  };
  let lastKey;
  for (const id of ['module','paper']) {
    $(id).onfocus=()=>{lastKey=$('paper').value;};
    $(id).onchange=()=>{
      if(dirty&&!confirm('切换试卷会清空当前录入的内容，继续吗？')){
        $('module').value=lastKey.split('-')[0];$('paper').value=lastKey;return;
      }
      if(id==='module')fillPapers($('module').value);
      lastKey=$('paper').value;
      $('reflection').value='';setTiming();dirty=false;buildRows();
    };
  }
  $('questions').onclick=e=>{
    const button=e.target.closest('.edit-types');
    if (!button) return;
    const row=button.closest('.question'), panel=row.querySelector('.type-editor');
    const input=row.querySelector('.custom-tags');
    if (!panel.hidden && !input.reportValidity()) return;
    panel.hidden=!panel.hidden;
    button.setAttribute('aria-expanded',String(!panel.hidden));
    button.textContent=panel.hidden?'编辑题型':'完成编辑';
    if(!panel.hidden){
      showOptions(row);
      input.focus();
    }
  };
  $('questions').oninput=e=>{
    const row=e.target.closest('.question');
    if (e.target.matches('.preset')) {
      const field=row.querySelector('.custom-tags'), selected=new Set(parseTypes(field));
      if(e.target.checked)selected.add(e.target.value);
      else selected.delete(e.target.value);
      field.value=[...selected].join('、');
      syncTypes(row);
    }
    if (e.target.matches('.custom-tags'))syncTypes(row);
    if(e.target.matches('.bank-done,.bank-saved')){
      row.dataset.bankChanged='1';
      row.dataset[e.target.matches('.bank-done')?'doneOverride':'savedOverride']='1';
    }
    if(e.target.matches('.cause'))row.dataset.causeChanged='1';
    if(e.target.matches('.custom-tags,.preset'))row.dataset.typesChanged='1';
    if (e.target.matches('.custom-tags,.preset,.weak-type'))row.dataset.changed='1';
  };
  $('reveal').onclick=()=>{
    const invalid=$('questions').querySelector('.custom-tags:invalid');
    if(invalid){invalid.reportValidity();return;}
    const hidden=$('questions').classList.toggle('hide-tags');
    $('reveal').textContent=hidden?'显示题型':'隐藏题型';
    $('reveal').setAttribute('aria-pressed',String(hidden));
  };
  $('dashboard').onkeydown=e=>{
    if(e.target.dataset.edit && ['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
  };
  $('workspace').onclick=e=>{
    const target=e.target.closest('button,[data-edit]');
    if(!target)return;
    const data=target.dataset;
    if('collapse' in data){
      const card=target.closest('.history-item');
      card.open=false;
      syncExpand();
      const summary=card.querySelector('summary');
      summary.focus({preventScroll:true});
      summary.scrollIntoView({block:'nearest',behavior:'instant'});
      return;
    }
    if(data.review){
      const row=visible.find(r=>r.id===data.review);
      if(!row)return;
      const index=attempts.filter(a=>!a.draft&&a.paper===row.paper).sort(compare).findIndex(a=>a.id===row.id);
      openReview({
        row, marks:catalog[row.paper], defaults:row.questions.map((_,i)=>defaultTypes(row.paper,i)),
        name:paperName(row.paper),attempt:row.draft?'草稿':'第 '+(index+1)+' 次作答',
        source:sourceMap.get(row.paper),
        edit(){
          const latest=attempts.find(a=>a.id===row.id);
          if(latest)openEditor(latest.paper,latest);
          else notify('该记录已被删除。');
        }
      });
      return;
    }
    if(data.edit){
      const a=attempts.find(r=>r.id===data.edit);
      openEditor(a.paper,a);

    }
    if(data.again)openEditor(data.again);
    if(data.unit)openEditor(orderedKeys.find(k=>k.startsWith(data.unit+'-')));
    if('start' in data)openEditor();
    if('reset' in data)reset();
    if(target.id==='topic-toggle'){
      topicExpanded=!topicExpanded;
      target.setAttribute('aria-expanded',String(topicExpanded));
      target.querySelector('span').textContent=topicExpanded?'收起 ▴':'展开 ▾';
      $('topic-content').hidden=$('topic-order').hidden=!topicExpanded;
    }
    if(data.cause){
      reviewFilter='';causeFilter=data.cause;$('search').value=data.cause;historyRows();
      $('topic-history').scrollIntoView({block:'center'});
    }
    if(data.topic){
      causeFilter='';
      $('topic-scope').value=['lost','marked'].includes(topicOrder) && topicStats.some(t=>t.tag===data.topic && t.marked) ? 'marked' : 'all';
      reviewFilter=data.topic;$('search').value=data.topic;historyRows();
      $('search').scrollIntoView({block:'center'});
    }
    if(data.delete){
      const row=attempts.find(a=>a.id===data.delete);
      if(!row||!confirm(`确定删除 ${paperName(row.paper)} 吗？
${row.date} · ${row.draft?'草稿':total(row)+' / 75'}
本次作答及备注可在「最近删除」中恢复，30 天后自动清除。`))return;
      try {
        const current=read();
        if(current.find(a=>a.id===row.id)?.updated!==row.updated)throw Error('记录已更新，请刷新后重试。');
        write(current.filter(a=>a.id!==row.id),false,[[row.id,{row,at:Date.now()}]]);
        render();notify('已移到最近删除，30 天内可恢复。');
      } catch(err){notify(err.message);}
    }
  };
  $('original-backup').onclick=()=>download(true);
  $('backup').onclick=()=>download(false);
  function download(original){
    const data=original?checkedList(JSON.parse(localStorage.getItem(storageKey+':before-sync'))):read();
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,attempts:data})],{type:'application/json'}));
    link.download=(original?'Pure-Practice-before-sync-':'Pure-Practice-')+dateString(new Date())+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  let candidates=[];
  function preview(rows,bin=false){
    const ids=new Map(read().map(a=>[a.id,a]));
    candidates=checkedList(rows).filter(a=>!ids.has(a.id)||(!bin&&recoverChecks(ids.get(a.id),a)!==ids.get(a.id)));
    $('preview-note').textContent=(account.user?account.user.nickname:'本机访客')+' · 可恢复 '+candidates.length+' 条，跳过 '+(rows.length-candidates.length)+' 条无需更改的记录。';
    if(bin)$('preview-note').textContent=candidates.length?'删除后保留 30 天，勾选要恢复的作答。':'最近 30 天没有可恢复的作答。';
    $('preview-list').innerHTML=candidates.map(a=>`<label><input type="checkbox" ${bin&&candidates.length>1?"":"checked"} value="${a.id}"><span>${paperName(a.paper)}${ids.has(a.id)?" · 仅补回缺失勾选":""}<small>${a.date}${bin?" · 剩余 "+Math.ceil((a.deletedAt+retention-Date.now())/86400000)+" 天":""}</small></span><b>${a.draft?'草稿':total(a)+' / 75'}</b></label>`).join('');
    $('merge').disabled=!$('preview-list').querySelector(':checked');
  }
  function parseBackup(){
    const text=$('backup-text').value.trim();
    try{
      const data=JSON.parse(text);
      if(data?.version!==1)throw Error();
      preview(data.attempts);
    }catch{
      $('preview-note').textContent=text?'备份不完整或分值不符，请检查原文。':'可补回作答和缺失的薄弱题型勾选，保留现有勾选。';
      $('preview-list').replaceChildren();
      $('merge').disabled=true;
      candidates=[];
    }
  }
  function recovery(text='',bin=false){
    $('backup-text').value=text;
    $('backup-text').hidden=bin;
    $('recovery-title').textContent=bin?'最近删除':'粘贴备份';
    $('merge').textContent=account.user?'合并到当前账号':'恢复到此浏览器';
    if(bin){
      $('merge').textContent='恢复所选';
      preview(readTrash().sort((a,b)=>b.deletedAt-a.deletedAt),true);
    }else parseBackup();
    $('recovery').showModal();
  }
  $('paste').onclick=()=>recovery();
  $('bin').onclick=()=>recovery('',true);
  $('dismiss').onclick=()=>$('recovery').close();
  $('recovery').onclose=()=>{$('backup-text').value='';$('preview-list').replaceChildren();candidates=[];};
  $('backup-text').oninput=parseBackup;
  $('preview-list').onchange=()=>{$('merge').disabled=!$('preview-list').querySelector(':checked');};
  $('merge').onclick=()=>{
    try{
      const selected=new Set([...$('preview-list').querySelectorAll(':checked')].map(el=>el.value));
      const current=read(), ids=new Set(current.map(a=>a.id));
      const available=$('backup-text').hidden?readTrash():candidates;
      const fresh=available.filter(a=>selected.has(a.id)&&!ids.has(a.id)).map(({deletedAt,...a})=>a);
      const copies=new Map(available.filter(a=>selected.has(a.id)).map(a=>[a.id,a]));
      const repaired=$('backup-text').hidden?current:current.map(a=>recoverChecks(a,copies.get(a.id)));
      const count=repaired.filter((a,i)=>a!==current[i]).length;
      if(fresh.length||count)write([...repaired,...fresh],false,fresh.map(a=>[a.id,'restore']));
      $('recovery').close();reset();notify('已补入 '+fresh.length+' 条作答，补回 '+count+' 条作答的勾选。');
    }catch(e){$('preview-note').textContent='恢复失败。'+e.message;}
  };
  $('restore').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    try{
      const file=$('file').files[0];if(file)recovery(await file.text());
    }catch{notify('读取失败，请检查备份文件。');}
    finally{$('file').value='';}
  };
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  window.addEventListener('storage',e=>{if(e.key===storageKey){attempts=read();render();}});
}
const loginURL='account.html?next='+encodeURIComponent('analysis.html'+location.search);
const hadSession=!!account.readSession()?.user_id;
function showAccountNotice(){
  if(account.user)return;
  const waiting=!!account.readSession()?.user_id;
  const expired=hadSession&&!waiting;
  $('guest-info').hidden=false;
  $('guest-login').href=$('sign-in').href=$('cloud-account-link').href=loginURL;
  $('account-retry').onclick=()=>location.reload();
  $('account-retry').hidden=!waiting&&!account.error;
  if(waiting){
    notify('');
    $('guest-text').textContent=account.error?.network?'暂时连不上账户服务，记录仍保留。请联网后重新连接。':'暂时无法确认账号，请登录后重试。已有记录仍保留。';
    return;
  }
  $('guest-text').textContent=account.error?'账户服务暂时不可用，访客记录仅保存在本机。':'访客模式 · 成绩仅保存在此浏览器。登录后可查看云端记录。';
  if(account.error)return;
  const tip=$('login-tip');
  if(expired)$('login-title').textContent='登录已过期，请登录后重试';
  try{if(!expired&&sessionStorage.getItem('analysis-guest-notice'))return;}catch{}
  $('guest-continue').onclick=()=>tip.close();
  tip.onclose=()=>{try{sessionStorage.setItem('analysis-guest-notice','1');}catch{}};
  tip.showModal();
}
async function init(){
  const load=async file=>{
    const response=await fetch('data/'+file+'.json'+(file==='exam-analysis'?'?v=3':file==='exam-types'?'?v=4':file==='extra-downloads'?'?v=6':''));
    if(!response.ok)throw Error('暂时无法读取试卷，请刷新页面。');
    return response.json();
  };
  const embedded=$('math-archive');
  const source=embedded?JSON.parse(embedded.textContent):null;
  const [data,labels,original,extra,recent,local]=await Promise.all([
    load('exam-analysis'),load('exam-types'),source?.original??load('paper-archive'),
    source?.extra??load('extra-papers'),source?.recent??load('archive-supplement'),
    source?.files??load('extra-downloads').catch(()=>({})),mountAccountLink()
  ]);
  catalog=data;types=labels;
  for(const r of original.papers)nativePapers.add([r.stage,r.year,r.month,r.variant||'base'].join('-'));
  for(const r of original.papers)sourceMap.set([r.stage,r.year,r.month,r.variant||'base'].join('-'),{qp:r.pdf,ms:r.markScheme,printPdf:r.printPdf});
  for(const u of units){
    for(const r of [...extra[u]||[],...recent[u]||[]])sourceMap.set([u,r.year,r.month,r.paper||'base'].join('-'),r);
    $('module').add(new Option(u,u));
  }
  for(const [key,files] of Object.entries(local)){
    if(sourceMap.has(key))Object.assign(sourceMap.get(key),files);
  }
  orderedKeys=Object.keys(catalog).sort((a,b)=>b.split('-')[1]-a.split('-')[1]||b.split('-')[2]-a.split('-')[2]||b.endsWith('base')-a.endsWith('base'));
  const key=params.get('paper');
  const unit=Object.hasOwn(catalog,key)?key.split('-')[0]:params.get('unit');
  if(units.includes(unit))chosenUnits.add(unit);
  storageKey='pure-exams-v1:'+(account.user?.id||'guest');
  $('storage-note').textContent=account.user?'同步状态见页首。可随时导出或粘贴备份。':'访客记录仅保存在此浏览器。';
  if(!account.user && account.readSession()?.user_id)return showAccountNotice();
  attempts=read();
  let recoveryNote='';
  try{
    const copies=new Map(checkedList(JSON.parse(localStorage.getItem(storageKey+':before-sync')||'[]')).map(a=>[a.id,a]));
    const repaired=attempts.map(a=>recoverChecks(a,copies.get(a.id)));
    const count=repaired.filter((a,i)=>a!==attempts[i]).length;
    if(count){
      write(repaired);
      recoveryNote='已从本机合并前备份补回 '+count+' 条作答的薄弱题型勾选。';
    }
  }catch{recoveryNote='暂时无法核对合并前备份，已保留原记录。';}
  mountPreviews(sourceMap,nativePapers);
  readTrash();
  setInterval(()=>{if(!document.hidden)readTrash();},60000);
  wire();render();notify(recoveryNote);
  if(account.user){
    $('sync-bar').hidden=false;
    requestSync=startSync({account,key:storageKey,read,validate:checkedList,
      showTrash:cacheTrash,
      apply(rows){write(rows,true);render();},
      status(message){
        $('sync-state').textContent=message;
        if(account.user)$('cloud-account-link').textContent=account.user.nickname;
        $('original-backup').hidden=!localStorage.getItem(storageKey+':before-sync');
      }});
    $('sync-now').onclick=requestSync;
  }
  $('create').disabled=false;$('workspace').hidden=false;
  if(location.hash==='#history')$('history').scrollIntoView({block:'start'});
  if(Object.hasOwn(catalog,key)){
    openEditor(key);
    history.replaceState(null,'','analysis.html?unit='+unit);
  }
  showAccountNotice();
}
init().catch(e=>notify('试卷资料暂时无法读取，请检查网络后刷新。'+e.message));
