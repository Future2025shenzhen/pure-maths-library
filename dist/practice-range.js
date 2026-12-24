import {shuffle} from './core.js?v=15';

export function parseChapters(value,size) {
  const raw=String(value).normalize('NFKC').replace(/[~～—–－至到﹣−]/g,'-')
    .replace(/[第章\s]/g,'').replace(/[、，;；]/g,',');
  if (!raw) return null;
  const indexes=new Set();
  for(const token of raw.split(',')){
    const part=/^(\d+)(?:-(\d+))?$/.exec(token);
    if(!part)return null;
    const start=Number(part[1]),end=Number(part[2]??part[1]);
    if(start<1 || end>size || start>end)return null;
    for(let i=start;i<=end;i++)indexes.add(i-1);
  }
  return [...indexes].sort((a,b)=>a-b);
}

export function scopeLabel(chapters,selected){
  if(selected===null)return '全部章节';
  const groups=[],parts=[];
  chapters.forEach((c,i)=>{
    const n=c.ids.filter(id=>selected.has(id)).length;
    if(n && n===c.ids.length){
      const prev=groups.at(-1);
      if(prev && prev[1]===i)prev[1]++;
      else groups.push([i+1,i+1]);
    }else if(n)parts.push(i+1);
  });
  const ranges=groups.map(([a,b])=>a===b?a:a+'–'+b);
  const detail=parts.length?'第 '+parts.join('、')+' 章部分小节':'';
  return [ranges.length?'第 '+ranges.join('、')+' 章':'',detail].filter(Boolean).join('，')||'未选章节';
}

// The numbers refer to the order of the printed chapter list. The caller keeps
// its own section IDs, including partial chapters selected in the question bank.
export function rangeBar(el,chapters,change,{compact=false}={}){
  const length=chapters.length;
  const ends=length>=10?[10,20,30].filter(v=>v<length):[];
  el.classList.add('range-bar');
  const example=length>=33?'1-30,33':length>=6?'1-3,5':'1-2';
  el.innerHTML=`<div class="range-top"><strong>章节范围</strong><span role="status"></span></div>
    <div class="range-entry"><input aria-label="输入章节范围" type="text" placeholder="例如 ${example}" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="200"><button type="button" class="apply-range">选定</button></div>
    <div class="range-actions">${!compact?'<button type="button" data-unset>全部章节</button>':''}
    ${ends.map(n=>`<button type="button" data-end="${n}">1–${n} 章</button>`).join('')}
    ${!compact?'<button type="button" data-empty>清空</button>':''}</div>
    <small role="alert" hidden></small>`;
  const input=el.querySelector('input'),error=el.querySelector('small');
  let dirty=false;
  const fail=()=>{
    error.hidden=false;
    error.textContent=`请输入 1–${length} 以内的章节，如 ${example}`;
    input.setAttribute('aria-invalid','true');
    return false;
  };
  function clear(){
    dirty=false;
    input.value='';
    error.hidden=true;
    input.removeAttribute('aria-invalid');
  }
  function apply(force=false){
    if(!dirty&&!force)return true;
    const indexes=parseChapters(input.value,length);
    if(!indexes)return fail();
    clear();
    change(new Set(indexes.flatMap(i=>chapters[i].ids)));
    return true;
  }
  for(const evt of ['change','input'])input.addEventListener(evt,e=>e.stopPropagation());
  input.oninput=()=>{
    dirty=Boolean(input.value.trim());
    input.removeAttribute('aria-invalid');error.hidden=true;
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();apply(true)}
    if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();clear()}
  };
  input.onchange=()=>apply();
  el.querySelector('.apply-range').onclick=()=>{if(dirty)apply()};
  for(const button of el.querySelectorAll('[data-end]'))button.onclick=()=>{
    clear();change(new Set(chapters.slice(0,+button.dataset.end).flatMap(c=>c.ids)));
  };
  const all=el.querySelector('[data-unset]'),none=el.querySelector('[data-empty]');
  if(all)all.onclick=()=>{clear();change(null)};
  if(none)none.onclick=()=>{clear();change(new Set())};
  function sync(selected){
    const label=scopeLabel(chapters,selected);
    el.querySelector('[role=status]').textContent=label;
    all?.setAttribute('aria-pressed',String(selected===null));
    for(const b of el.querySelectorAll('[data-end]')){
      b.setAttribute('aria-pressed',String(label==='第 1–'+b.dataset.end+' 章'));
    }
  }
  return {sync,clear,apply:()=>{if(apply())return true;input.focus();return false}};
}

export function chapterPicker(root,chapters,initial,change){
  let chosen=initial==null?null:new Set(initial);
  root.innerHTML='<div></div><details class="chapter-more"><summary>逐章选择</summary><div class="chapter-picks"></div></details>';
  const list=root.querySelector('.chapter-picks');
  const bar=rangeBar(root.firstElementChild,chapters,select);
  const boxes=chapters.map(c=>{
    const label=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';
    label.append(box,document.createTextNode(c.name));
    list.append(label);
    box.onchange=()=>{
      if(chosen===null)chosen=new Set();
      for(const id of c.ids)if(box.checked)chosen.add(id);else chosen.delete(id);
      select(chosen);
    };
    return box;
  });
  function sync(){
    bar.sync(chosen);
    boxes.forEach((box,i)=>{
      const ids=chapters[i].ids;
      box.checked=chosen!==null && ids.every(id=>chosen.has(id));
      box.indeterminate=chosen!==null && !box.checked && ids.some(id=>chosen.has(id));
    });
  }
  function select(ids){
    chosen=ids;bar.clear();sync();change(chosen);
  }
  sync();
  return {get selection(){return chosen},select,apply:bar.apply};
}

export function matchesTopics(topics,complete,chosen,cross){
  if(chosen===null)return true;
  if(!topics?.length||!chosen.size)return false;
  return cross?topics.some(s=>chosen.has(s)):complete===true&&topics.every(s=>chosen.has(s));
}

export function amountPicker(root,onChange=()=>{}){
  root.classList.add('amount-picker');
  root.innerHTML=`<div class="amount-heading"><label>题量 <input name="amount" type="number" inputmode="numeric" placeholder="不限" aria-label="题量" min="1" step="1"> 道</label>
     <span class="available" role="status"></span></div>
    <div class="amount-options">${['',5,10,20,30,40].map(n=>`<button type="button" data-n="${n}">${n||'不限'}</button>`).join('')}</div>
    <small></small>`;
  const input=root.querySelector('input'),buttons=[...root.querySelectorAll('[data-n]')],hint=root.querySelector('small');
  let max=0;
  function sync(count=max){
    max=count;
    input.max=String(max);
    for(const b of buttons){
      b.hidden=Number(b.dataset.n)>max;
      b.setAttribute('aria-pressed',String(b.dataset.n===input.value));
    }
    root.querySelector('.available').textContent='可抽 '+max+' 道';
    const invalid=max>0&&!input.validity.valid;
    onChange(max,invalid?'请调整题量':input.value?'本次 '+input.value+' 道':'不限题量');
    hint.classList.toggle('bad',invalid||!max);
    hint.textContent=!max?'范围内没有可抽的题，请调整筛选。':invalid?'本次可抽 1–'+max+' 道，也可以留空。':
      input.value?'随机抽取，本轮不重复。可跳题，随时交卷。':'留空即可一直抽题，抽完一轮再打乱。随时可交卷。';
  }
  input.oninput=()=>sync();
  for(const b of buttons)b.onclick=()=>{input.value=b.dataset.n;sync()};
  sync();
  return {sync,get value(){return input.value===''?null:input.valueAsNumber},
    validate(){return max>0&&input.reportValidity()}};
}

export function shuffledDeck(items,previous){
  const deck=shuffle(items);
  if(deck.length>1&&deck[0]===previous)deck.push(deck.shift());
  return deck;
}

// Repeated questions after a complete pass must not share answers or flags.
export function sessionItems(ids,lookup){
  const seen=new Map();
  return ids.map(id=>{
    const q=lookup.get(id),count=seen.get(id)||0;
    seen.set(id,count+1);
    return count?{...q,slot:id+'~'+count}:q;
  });
}
