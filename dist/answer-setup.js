import {amountPicker,chapterPicker,matchesTopics,scopeLabel} from './practice-range.js?v=1';

const types={
  choice:['choice','ticks','checks'],
  table:['table','truth','checks'],
  text:['text','short'],
  number:['number'],
  draw:['draw'],
  code:['code']
};

export function filterBank(questions,forms,f){
  return questions.filter(q=>{
    if(f.subset&&!f.subset.has(q.id))return false;
    if(f.groups.size&&!f.groups.has(q.group) || f.years.size&&!f.years.has(q.year))return false;
    if(f.session&&f.session!==q.session)return false;
    if(f.kind&&!forms[q.id]?.some(part=>types[f.kind]?.includes(part.kind)))return false;
    return matchesTopics(q.requiredSections||q.sections,q.id.startsWith('CS-')||q.scopeComplete===true,f.selection,f.cross);
  });
}

function option(value,text){
  return '<option value="'+value+'">'+text+'</option>';
}
function choices(el,values,selected,describe,change){
  const buttons=[[null,'全部'],...values.map(v=>[v,describe(v)])];
  for(const [value,name] of buttons){
    const b=document.createElement('button');
    b.type='button';b.textContent=name;
    b.onclick=()=>{
      if(value===null)selected.clear();
      else if(selected.has(value))selected.delete(value);
      else selected.add(value);
      if(selected.size===values.length)selected.clear();
      paint();change();
    };
    el.append(b);
  }
  function paint(){
    [...el.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i?selected.has(buttons[i][0]):!selected.size)));
  }
  paint();
  return paint;
}

export function mountSetup(el,{subject,params,questions,forms,taxonomy,series,season,title,paperKey,openPaper,start,message,direct}){
  const physics=subject==='physics', $=sel=>el.querySelector(sel);
  const chapters=taxonomy.chapters.map(c=>({name:c.id+' · '+c.zh,ids:c.sections.map(s=>s.id)}));
  const years=[...new Set(series.map(p=>p.year))].sort((a,b)=>b-a);
  const groups=[...new Set(series.map(p=>p.group))].sort();
  const f={groups:new Set(groups.filter(v=>v===params.get('group'))),
    years:new Set(years.filter(y=>(params.get('years')||'').split(',').includes(String(y)))),
    session:season[params.get('session')]?params.get('session'):'',kind:'',
    cross:params.has('cross'),selection:params.has('sections')?new Set(params.get('sections').split(',').filter(Boolean)):null,
    subset:null};
  let constraint='',contextLost=false;
  if(params.has('pool')){
    f.subset=new Set(params.get('pool').split(','));
    constraint='上次筛选的题目';
  }else if(params.has('subset')){
    try{
      const data=JSON.parse(sessionStorage.getItem('pure-answer-filter:'+subject));
      if(data?.key!==params.get('subset')||!Array.isArray(data.ids))throw Error();
      f.subset=new Set(data.ids);constraint=data.label;
    }catch{contextLost=true;f.subset=new Set();constraint='上次筛选已失效，请重选或解除限制'}
  }else if(params.has('only')){
    f.subset=new Set(params.get('only').split('.').map(i=>questions[parseInt(i,36)]?.id).filter(Boolean));
    constraint='题库筛选结果';
  }
  el.innerHTML=`<header class="intro"><h1>${physics?'物理 0625':'计算机科学 0478'} · 在线答题</h1><p class="warn" role="alert" hidden></p></header>
    <nav class="practice-tabs" aria-label="选择练习方式">
      <button data-mode="mix">题库抽题</button><button data-mode="paper">整卷作答</button><button data-mode="records">作答记录</button>
    </nav>
    <div class="mix-layout" data-view="mix">
      <section class="scope-card">
        <header><h2>选题范围</h2><button class="plain" id="clear-scope">重置范围</button></header>
        <div class="scope-filter" hidden><span></span><button class="plain">解除限制</button></div>
        <div class="chip-field"><strong>卷别</strong><div role="group" aria-label="卷别，可多选" class="picks groups"></div></div>
        <div class="chip-field"><strong>年份</strong><div role="group" aria-label="年份，可多选" class="picks years"></div></div>
        <div class="selects">
          <label>考季<select id="sitting">${option('','全部考季')}${Object.entries(season).map(([k,t])=>option(k,t)).join('')}</select></label>
          <label>包含题型<select id="kind">${option('','全部题型')}${option('choice','选择与勾选')}${option('text','填空与简答')}${option('table','表格与真值表')}${physics?option('number','计算题'):option('code','程序与 SQL')}${option('draw','作图与连线')}</select></label>
        </div>
        <div id="topic-editor"></div>
        <label class="cross"><input type="checkbox" id="include-cross"> 允许跨章节 <small>只要涉及所选范围即可抽到</small></label>
      </section>
      <section class="scope-card play-card">
        <h2>随机抽题</h2>
        <p id="range-description"></p>
        <div id="draw-amount"></div>
        <div class="start-row"><span></span><button class="primary" id="mix">开始抽题</button></div>
        <a class="bank-link" href="${subject}-bank.html">去题库按小节或关键词选题 ↗</a>
      </section>
    </div>
    <section class="scope-card full-setup" data-view="paper" hidden>
      <h2>整卷作答</h2><p>按原卷顺序作答，可跳题。交卷按整卷计分。</p>
      <label class="paper-finder"><input type="search" aria-label="搜索试卷" id="paper-find" placeholder="年份、考季或卷号，如 2025 42"><span id="paper-total" role="status"></span></label>
      <div class="setup"><select id="series" aria-label="选择试卷"></select><button id="full" class="primary">开始整卷</button></div>
      <h2 class="whole-title">整卷记录</h2><div id="whole-rows"></div>
    </section>
    <section class="scope-card" data-view="records" hidden>
      <header><h2>作答记录</h2><div class="record-filter" role="group" aria-label="记录类型">
        <button data-history-filter="all">全部</button><button data-history-filter="whole">仅整卷</button>
      </div></header>
      <p>记录保存在当前浏览器。未交卷的练习可以继续作答。</p>
      <div id="session-rows"></div>
    </section>`;
  if(message){$('.warn').hidden=false;$('.warn').textContent=message}
  function mode(value){
    for(const b of el.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(value===b.dataset.mode));
    for(const section of el.querySelectorAll('[data-view]'))section.hidden=value!==section.dataset.view;
  }
  for(const b of el.querySelectorAll('[data-mode]'))b.onclick=()=>mode(b.dataset.mode);
  mode(params.has('history')?'records':params.has('paper')||params.get('mode')==='paper'?'paper':'mix');
  const suggested=params.get('suggest');
  function filterPapers(){
    const terms=$('#paper-find').value.normalize('NFKC').trim().toLowerCase().split(/\s+/);
    const list=$('#series'),keep=list.value||suggested;
    const found=series.filter(p=>{
      const hay=(title(p)+' '+paperKey(p)).toLowerCase();
      return terms.every(term=>hay.includes(term));
    });
    list.replaceChildren(...found.map(p=>new Option(title(p),paperKey(p),false,keep===paperKey(p))));
    if(!found.length)list.add(new Option('没有匹配的试卷',''));
    if(found.length&&list.selectedIndex<0)list.selectedIndex=0;
    $('#paper-total').textContent=found.length+' 套';
    list.disabled=$('#full').disabled=!found.length;
  }
  $('#paper-find').oninput=filterPapers;
  filterPapers();
  $('#full').onclick=()=>openPaper($('#series').value);
  const groupName=g=>'Paper '+g.slice(5);
  const paperButtons=choices($('.groups'),groups,f.groups,groupName,update);
  const yearButtons=choices($('.years'),years,f.years,String,update);
  $('#sitting').value=f.session;
  $('#sitting').onchange=e=>{f.session=e.target.value;update()};
  $('#kind').onchange=e=>{f.kind=e.target.value;update()};
  $('#include-cross').checked=f.cross;
  $('#include-cross').onchange=e=>{f.cross=e.target.checked;update()};
  const topics=chapterPicker($('#topic-editor'),chapters,f.selection,set=>{f.selection=set;update()});
  const amount=amountPicker($('#draw-amount'),(count,label)=>{
    $('.start-row span').textContent=count?label+' · 可抽 '+count+' 道':'请调整选题范围';
  });
  let rows,summary;
  function update(){
    rows=filterBank(questions,forms,f);
    $('.scope-filter').hidden=!f.subset;
    $('.scope-filter span').textContent=constraint;
    $('.cross').hidden=f.selection===null;
    summary=[f.groups.size?[...f.groups].map(groupName).join('、'):'全部卷别',f.years.size?[...f.years].sort().join('、')+' 年':'全部年份',
      f.subset?constraint:'',season[f.session],scopeLabel(chapters,f.selection),f.selection&&f.cross?'允许跨章节':'',f.kind?$('#kind').selectedOptions[0].text:''].filter(Boolean).join(' · ');
    $('#range-description').textContent=summary;
    amount.sync(rows.length);
    $('#mix').disabled=rows.length===0;
  }
  $('.scope-filter button').onclick=()=>{f.subset=null;update()};
  $('#clear-scope').onclick=()=>{
    f.subset=null;f.groups.clear();f.years.clear();f.cross=false;
    f.kind=f.session=$('#kind').value=$('#sitting').value='';
    $('#include-cross').checked=false;yearButtons();paperButtons();topics.select(null);
  };
  $('#mix').onclick=()=>{
    if(topics.apply()&&amount.validate()&&rows.length)start(rows.map(q=>q.id),amount.value,summary);
  };
  update();
  if(direct&&rows.length&&!contextLost)$('#mix').click();
}
