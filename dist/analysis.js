import {account, mountAccountLink} from './account-client.js';
import {total, selectAttempts, losses} from './exam-stats.js';

const $ = id => document.getElementById(id);
const units = ['P1','P2','P3','P4','S1','M1'];
const reasons = ['概念不清','方法不熟','计算失误','审题疏漏','时间不足','步骤不全','其他'];
const params = new URLSearchParams(location.search);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateString = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const average = values => values.length ? +(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1) : '—';
const compare = (a,b) => a.date.localeCompare(b.date) || a.created-b.created;
const sourceMap = new Map();
let catalog, storageKey, attempts = [], editing, dirty = false, visible = [], orderedKeys;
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
    a.questions.every((q,i) => typeof q?.note === 'string' && (q.reason === '' || reasons.includes(q.reason)) &&
      (q.tags === undefined || (Array.isArray(q.tags) && q.tags.length && q.tags.every(tag=>typeof tag==='string' && tag.trim()))) &&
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
function write(list) {
  localStorage.setItem(storageKey, JSON.stringify(checkedList(list)));
  attempts = list;
}
function notify(text) {
  $('status').hidden = !text;
  $('status').textContent = text;
}
function nav() {
  const unit = $('unit').value || 'P1';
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
    return `<g role="button" tabindex="0" data-edit="${a.id}" aria-label="${label}"><title>${label}</title>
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
  const {topics,reasons:errors} = losses(list,catalog);
  const lost = errors.reduce((sum,[,count])=>sum+count,0);
  const timed = list.filter(a=>a.duration && a.duration<=90).length;
  const metrics = [['平均分',average(scores),'/ 75'],['最高分',Math.max(...scores),'/ 75'],['平均总用时',average(times),'分钟'],['已完成',list.length,'次']];
  return `<div class="metrics">${metrics.map(([label,n,unit])=>`<div><span>${label}</span><strong>${n}</strong> <small>${unit}</small></div>`).join('')}</div>
    <div class="charts"><section class="panel"><div class="panel-heading"><h2>成绩走势</h2><small>按作答日期 · 满分 75</small></div>${trend(list)}${times.length?`<small>已填写用时的 ${times.length} 次中，${timed} 次在 90 分钟内完成。</small>${breakdown}`:''}</section>
    <section class="panel"><h2>失分原因</h2>${lost ? `<div class="reason-bar">${errors.map(([,n],i)=>`<span style="width:${100*n/lost}%;background:var(--c${i})"></span>`).join('')}</div>
    ${errors.map(([name,n],i)=>`<div class="reason"><i style="background:var(--c${i})"></i>${name}<b>${n} 分</b><small>${Math.round(n*100/lost)}%</small></div>`).join('')}` : '<p>全部满分，没有失分记录。</p>'}</section></div>
    ${topics.length ? `<section class="panel weak"><div class="panel-heading"><h2>优先复习</h2><small>按涉及该考点的题目失分排序，同题可涉及多个考点</small></div>
      ${topics.slice(0,6).map(t=>`<button data-topic="${esc(t.tag)}"><span>${esc(t.tag)}</span><div class="track"><div style="width:${t.lost*100/topics[0].lost}%"></div></div><b>失 ${t.lost} 分</b><small>${t.count} 题 · 得分率 ${Math.round(100-100*t.lost/t.possible)}%</small></button>`).join('')}</section>` : ''}`;
}
function historyRows() {
  const term = $('search').value.trim().toLowerCase();
  const rows = visible.filter(a=>[a.paper,paperName(a.paper),a.date,a.reflection,...a.questions.flatMap((q,i)=>[q.note,q.reason,...(q.tags || catalog[a.paper][i].slice(1))])].join(' ').toLowerCase().includes(term));
  $('history').innerHTML = rows.map(a=>{
    const runs = attempts.filter(r=>r.paper===a.paper && !r.draft).sort(compare);
    const index = runs.findIndex(r=>r.id===a.id);
    const diff = index>0 ? total(a)-total(runs[index-1]) : null;
    const timeDiff = index>0 && a.duration && runs[index-1].duration ? a.duration-runs[index-1].duration : null;
    const timing = timeDiff===null ? '' : ' · 用时 '+(timeDiff>0?'+':'')+timeDiff+' 分钟';
    const delta = diff===null ? '' : `<small class="delta ${diff<0?'down':''}">较上次 ${diff>0?'+':''}${diff} 分${timing}</small>`;
    return `<article class="history-item"><div><strong>${paperName(a.paper)}</strong><small>${a.date} · ${a.draft?'草稿':'第 '+(index+1)+' 次'}${a.duration?' · 共 '+a.duration+' 分钟':''}${a.review!==undefined?'（做题 '+(a.duration-a.review)+'，检查 '+a.review+'）':''}</small></div>
      <div><b>${a.draft?a.questions.filter(q=>q.score!==null).length+' 题已填':total(a)+' / 75'}</b>${delta}</div>
      <div class="row-tools"><button data-edit="${a.id}">${a.draft?'继续录入':'查看与编辑'}</button>${a.draft?'':`<button data-again="${a.paper}">再做一次</button>`}<button data-delete="${a.id}">删除</button></div>
      ${a.draft?'':`<div class="score-strip" aria-label="逐题得分，点击查看该题">${a.questions.map((q,i)=>{
        const max=catalog[a.paper][i][0];
        return `<button data-edit="${a.id}" data-index="${i}" aria-label="第 ${i+1} 题得 ${q.score} 分，满分 ${max}" style="--rate:${100*q.score/max}%"><span>Q${i+1}</span>${q.score}/${max}</button>`;
      }).join('')}</div>`}
      ${a.reflection?`<p>${esc(a.reflection)}</p>`:''}</article>`;
  }).join('') || '<p class="no-history">暂无符合条件的作答记录</p>';
}
function render() {
  nav();
  const {from,to}=limits(), unit=$('unit').value;
  if (from && to && from>to) {
    $('dashboard').innerHTML='<p role="alert">开始日期应早于或等于结束日期。</p>';
    visible=[];
  } else {
    const list=selectAttempts(attempts,{unit,from,to,scope:$('scope').value});
    const drafts=attempts.filter(a=>a.draft && (!unit||a.paper.startsWith(unit+'-')) && (!from||a.date>=from) && (!to||a.date<=to));
    visible=[...drafts,...list].sort(compare).reverse();
    $('dashboard').innerHTML=dashboard(list);
  }
  historyRows();
}
function fillPapers(unit) {
  $('paper').replaceChildren(...orderedKeys.filter(k=>k.startsWith(unit+'-')).map(k=>new Option(paperName(k).split(' · ')[1],k)));
}
function buildRows(a) {
  const key=$('paper').value, source=sourceMap.get(key);
  $('source').href=source.downloadQp || source.qp;
  $('scheme').href=source.downloadMs || source.ms;

  $('questions').innerHTML=catalog[key].map(([max,...tags],i)=>{
    const q=a?.questions[i], skills=q?.tags || tags, label='第 '+(i+1)+' 题';
    return `<div class="question">
      <div class="question-label"><strong>Q${i+1}</strong><button type="button" class="tags" title="修改本次作答的考点" aria-label="${label}考点，点击修改">${skills.map(esc).join(' · ')}</button>
      <input class="custom-tags" hidden aria-label="${label}考点" placeholder="多个考点用顿号分开" value="${esc(skills.join('、'))}">
      </div>
      <label class="mark"><input aria-label="${label}得分" class="score" type="number" inputmode="numeric" min="0" max="${max}" required value="${q?.score??''}"> / ${max}</label>
      <select class="cause" aria-label="${label}失分原因"><option value="">失分原因</option>${reasons.map(reason=>`<option ${q?.reason===reason?'selected':''}>${reason}</option>`).join('')}</select>
      <textarea class="note" rows="1" aria-label="${label}备注" placeholder="逐题备注">${esc(q?.note||'')}</textarea></div>`;
  }).join('');
  $('date').onchange();
  updateScore();
}
function updateScore() {
  let sum=0, filled=0;
  const scores=$('questions').querySelectorAll('.score');
  for(const input of scores) {
    const cause=input.closest('.question').querySelector('.cause');
    cause.disabled=input.value!=='' && input.valueAsNumber===Number(input.max);
    if(input.validity.valid){sum+=input.valueAsNumber;filled++;}
  }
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
  const unit=key?.split('-')[0] || $('unit').value || 'P1';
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
  buildRows(attempt);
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
      const cause=row.querySelector('.cause');
      const tags=[...new Set(row.querySelector('.custom-tags').value.split(/[、,，]/).map(tag=>tag.trim()).filter(Boolean))];
      const q={score:input.value===''?null:input.valueAsNumber,reason:cause.disabled?'':cause.value,note:row.querySelector('.note').value};
      if(tags.length && tags.join('、')!==catalog[$('paper').value][questions.length].slice(1).join('、')) q.tags=tags;
      questions.push(q);
    }
    const now=Date.now();
    const entry={id:editing?.id||crypto.randomUUID(),created:editing?.created||now,updated:now,
      date:$('date').value,paper:$('paper').value,duration,
      review:duration && !$('review-field').hidden ? Number($('review').value) : undefined,
      reflection:$('reflection').value,questions,draft};
    const current=read();
    if (editing && current.find(r=>r.id===editing.id)?.updated!==editing.updated) throw Error('该记录已在另一页面更新，请重新打开后编辑。');
    write([...current.filter(a=>a.id!==entry.id),entry]);
    dirty=false;
    $('editor').close();
    $('search').value='';
    render();
    if (!visible.some(a=>a.id===entry.id)) reset();
    window.scrollTo(0,0);
    notify(draft?'草稿已保存，尚未计入统计。':'成绩已保存。');
  } catch(e) { problem(e); }
}
function reset() {
  $('unit').value=''; $('range').value='0'; $('scope').value='all'; $('search').value='';
  render();
}
function wire() {
  for(const id of ['unit','range','from','to','scope']) $(id).onchange=render;
  $('search').oninput=historyRows;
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
    const tag=e.target.closest('button.tags');
    if(!tag)return;
    const field=tag.nextElementSibling;
    field.hidden=false;
    tag.hidden=true;
    field.focus();
    field.onblur=()=>{
      const index=[...$('questions').children].indexOf(field.closest('.question'));
      tag.textContent=field.value.trim() || catalog[$('paper').value][index].slice(1).join(' · ');
      field.hidden=true;
      tag.hidden=false;
    };
    field.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();field.blur();}};
  };
  $('reveal').onclick=()=>{
    const hidden=$('questions').classList.toggle('hide-tags');
    $('reveal').textContent=hidden?'显示考点':'隐藏考点';
    $('reveal').setAttribute('aria-pressed',String(hidden));
  };
  $('dashboard').onkeydown=e=>{
    if(e.target.dataset.edit && ['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
  };
  $('workspace').onclick=e=>{
    const target=e.target.closest('button,[data-edit]');
    if(!target)return;
    const data=target.dataset;
    if(data.edit){
      const a=attempts.find(r=>r.id===data.edit);
      openEditor(a.paper,a);
      if(data.index!==undefined){
        const field=$('questions').children[Number(data.index)].querySelector('.score');
        field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
      }
    }
    if(data.again)openEditor(data.again);
    if(data.unit)openEditor(orderedKeys.find(k=>k.startsWith(data.unit+'-')));
    if('start' in data)openEditor();
    if('reset' in data)reset();
    if(data.topic){
      $('search').value=data.topic;historyRows();
      $('search').scrollIntoView({block:'center'});
    }
    if(data.delete && confirm('删除这次作答和对应的全部备注？')){
      try {
        const current=read();
        if(current.find(a=>a.id===data.delete)?.updated!==attempts.find(a=>a.id===data.delete)?.updated)throw Error('记录已更新，请刷新后重试。');
        write(current.filter(a=>a.id!==data.delete));render();notify('已删除该次作答。');
      } catch(err){notify(err.message);}
    }
  };
  $('backup').onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,attempts:read()})],{type:'application/json'}));
    link.download='Pure-Practice-'+dateString(new Date())+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  $('restore').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    try{
      const file=$('file').files[0];if(!file)return;
      const imported=JSON.parse(await file.text());
      if(imported.version!==1)throw Error('备份版本无法识别。');
      const current=read(), ids=new Set(current.map(a=>a.id));
      const fresh=checkedList(imported.attempts).filter(a=>!ids.has(a.id));
      if(fresh.length)write([...current,...fresh]);
      reset();notify(`导入 ${fresh.length} 条，跳过 ${imported.attempts.length-fresh.length} 条已有记录。`);
    }catch(err){notify('无法导入，请检查备份。'+err.message);}
    finally{$('file').value='';}
  };
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  window.addEventListener('storage',e=>{if(e.key===storageKey){attempts=read();render();}});
}
async function init(){
  const load=async file=>{
    const response=await fetch('data/'+file+'.json'+(file==='exam-analysis'?'?v=3':''));
    if(!response.ok)throw Error('暂时无法读取试卷，请刷新页面。');
    return response.json();
  };
  const [data,original,extra,recent,local]=await Promise.all([load('exam-analysis'),load('paper-archive'),load('extra-papers'),load('archive-supplement'),load('extra-downloads').catch(()=>({})),mountAccountLink()]);
  catalog=data;
  for(const r of original.papers)sourceMap.set([r.stage,r.year,r.month,r.variant||'base'].join('-'),{qp:r.pdf,ms:r.markScheme});
  for(const u of units){
    for(const r of [...extra[u]||[],...recent[u]||[]])sourceMap.set([u,r.year,r.month,r.paper||'base'].join('-'),r);
    for(const id of ['unit','module'])$(id).add(new Option(u,u));
  }
  for(const [key,files] of Object.entries(local)){
    if(sourceMap.has(key))Object.assign(sourceMap.get(key),files);
  }
  orderedKeys=Object.keys(catalog).sort((a,b)=>b.split('-')[1]-a.split('-')[1]||b.split('-')[2]-a.split('-')[2]||b.endsWith('base')-a.endsWith('base'));
  const key=params.get('paper');
  const unit=Object.hasOwn(catalog,key)?key.split('-')[0]:params.get('unit');
  if(units.includes(unit))$('unit').value=unit;
  storageKey='pure-exams-v1:'+(account.user?.id||'guest');
  $('storage-note').textContent=(account.user?'当前账号':'访客')+' · 记录保存在此浏览器，换设备前请导出备份。';
  attempts=read();
  wire();render();notify('');
  $('create').disabled=false;$('workspace').hidden=false;
  if(Object.hasOwn(catalog,key)){
    openEditor(key);
    history.replaceState(null,'','analysis.html?unit='+unit);
  }
}
init().catch(e=>notify('载入失败。'+e.message));
