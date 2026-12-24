(() => {
  'use strict';
  if(!document.body.classList.contains('course-home')||!window.ppUI)return;
  const {read,write,play,reduce,segmented,units,groups,owner,key,theme}=window.ppUI;
  const $=id=>document.getElementById(id);
  const shapes={
    star:'<path d="m12 2.6 3 6 6.7 1-4.9 4.7 1.2 6.6-6-3.1-6 3.1 1.2-6.6-4.9-4.7 6.7-1z"/>',
    home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2z"/>',
    study:'<path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/>',
    save:'<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5z"/>',
    analysis:'<path d="M4 20V12M12 20V4M20 20V8" stroke-width="3.1"/>',
    moon:'<path d="M20.6 14.9A9 9 0 0 1 9.3 3.4a9 9 0 1 0 11.3 11.5z"/>',
    sun:'<circle cx="12" cy="12" r="4.6"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.2 2.2M18 18l2 2M20 4l-2 2M6 18l-2 2"/>',
    play:'<path d="M6 4Q6 2 8 3l13 8q1.5 1 0 2L8 21q-2 1-2-1z"/>',
    search:'<circle cx="10.6" cy="10.6" r="7.5"/><path d="M16.5 16.5 21 21"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    right:'<path d="m9 4 8 8-8 8" stroke-width="2.4"/>'
  };
  const glyph=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+shapes[name]+'</svg>';
  document.querySelectorAll('#course-landing [data-glyph]').forEach(el=>el.insertAdjacentHTML('afterbegin',glyph(el.dataset.glyph)));
  const rows=[...$('pp-rows').children];
  const catalogue=new Map(rows.map(el=>{
    const anchor=el.querySelector('a');
    return [el.dataset.key,{el,anchor,name:anchor.querySelector('strong').textContent,board:anchor.querySelector('span').textContent,code:anchor.querySelector('small').textContent}];
  }));
  const pinsKey='pp.pins.v1';
  const saved=read(pinsKey);
  const pins=new Set((Array.isArray(saved)?saved:['math','physics','cs']).filter(k=>catalogue.has(k)));
  const modes=['pins','a','ig'];
  let board='pins',unit='P3',timeout;
  const panel=$('pp-panel'),list=$('pp-panel-list'),tools=$('pp-panel-tools');
  const wb='pp.group.v1';
  function showToast(str) {
    const x=$('pp-live');x.textContent=str;x.hidden=false;
    play(x,[{opacity:.1,transform:'translateY(10px)'},{opacity:1,transform:'none'}],280);
    clearTimeout(timeout);timeout=setTimeout(()=>x.hidden=true,1350);
  }
  const getUnit=()=>units.includes(read('pp.lastUnit'))?read('pp.lastUnit'):'P3';
  function link(subject,mode,u=unit){
    if(mode==='mock')return 'index.html?course=maths';
    if(mode==='write')return 'answer.html?subject='+subject;
    if(subject==='math'){
      if(mode==='archive')return 'extra-papers.html?unit='+u+'&view=archive';
      return 'past.html?stage='+u+(mode==='saved'?'&record=saved':'');
    }
    if(mode==='archive')return 'extra-papers.html?subject='+subject+'&view=archive';
    const raw=catalogue.get(subject).anchor.getAttribute('href');
    return raw+(mode==='saved'?(raw.includes('?')?'&view=saved':'?record=saved'):'');
  }
  function resume(){
    unit=getUnit();
    const button=$('pp-resume');
    const recent=read(key()),valid=recent&&groups.includes(recent.subject);
    const subject=valid?recent.subject:'math';
    const mode=valid?recent.mode:'practice';
    const item=catalogue.get(subject);
    let href=link(subject,mode);
    let verb=valid?({saved:'继续复习',archive:'查看整卷',write:'在线答题'}[mode]||'继续练习'):'开始练习';
    let text=subject==='math'?(mode==='mock'?'数学 · 模拟题':'数学 · '+unit):subject==='cambridge-maths'?'剑桥数学':item.name;
    if(mode==='write'&&/^[a-z0-9-]{4,64}$/i.test(recent.run||'')){
      const run=read('pure-sheets-v1:'+owner()+':'+subject+':'+recent.run);
      if(run?.id===recent.run&&Array.isArray(run.ids)&&run.ids.length){
        href+='&run='+encodeURIComponent(recent.run);
        verb=run.finished?'查看批改':'继续作答';
        if(!run.finished&&Number.isInteger(run.at))text+=' · 第 '+(run.at+1)+' 题';
      }
    }
    button.href=href;button.querySelector('b').textContent=verb;button.querySelector('span').textContent=text;
    document.querySelector('[data-tab=analysis]').href='analysis.html?unit='+unit;
    catalogue.get('math').anchor.href=link('math','practice');
  }
  function showGroup(i,anim=true){
    board=modes[i];write(wb,board);
    const box=$('pp-rows'),before=box.offsetHeight;
    let n=0;
    for(const [id,item] of catalogue){
      const {el,name,board:provider}=item;
      const pin=el.querySelector('button');
      pin.setAttribute('aria-pressed',String(pins.has(id)));
      pin.setAttribute('aria-label',(pins.has(id)?'移出常用 · ':'设为常用 · ')+name+' '+provider);
      el.hidden=board==='pins'?!pins.has(id):board!==el.dataset.group;
      if(!el.hidden&&anim){
        const a=play(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],295);
        a?.effect.updateTiming({delay:n++*20,fill:'backwards'});
      }
    }
    $('pp-unpinned').hidden=board!=='pins'||pins.size>0;
    if(anim&&before!==box.offsetHeight){
      const a=play(box,[{height:before+'px',overflow:'clip'},{height:box.offsetHeight+'px',overflow:'clip'}],335);
      if(a)box.getAnimations().filter(v=>v!==a).forEach(v=>v.cancel());
    }
  }
  const initial=Math.max(0,modes.indexOf(read(wb,pins.size?'pins':'a')));
  const fitBoard=segmented($('pp-board'),initial,i=>{if(modes[i]!==board)showGroup(i)});
  showGroup(initial,false);
  $('pp-rows').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const id=b.parentNode.dataset.key;
    if(pins.has(id))pins.delete(id);else pins.add(id);
    write(pinsKey,[...pins]);showGroup(modes.indexOf(board),board==='pins');
    play(b.firstElementChild,[{transform:'scale(.65)'},{transform:'scale(1.23)',offset:.45},{transform:'none'}],360);
    showToast(pins.has(id)?'已添加到常用':'已从常用移除');
  });
  function themeButton(){
    const dark=document.documentElement.dataset.ppTheme==='dark';
    $('pp-appearance').innerHTML=glyph(dark?'sun':'moon');
    $('pp-appearance').setAttribute('aria-label',dark?'切换浅色外观':'切换深色外观');
  }
  $('pp-appearance').onclick=()=>{
    const root=document.documentElement, next=root.dataset.ppTheme==='dark'?'light':'dark';
    const set=()=>{root.dataset.ppTheme=next;theme();themeButton();try{localStorage.setItem('pp.appearance',next)}catch{}};
    if(document.startViewTransition&&!reduce())document.startViewTransition(set);
    else set();
  };
  function row(title,detail,href,container=list) {
    const a=document.createElement('a');a.className='pp-choice';a.href=href;
    const name=document.createElement('span'),info=document.createElement('small');
    name.textContent=title;info.textContent=detail;
    a.append(name,info);a.insertAdjacentHTML('beforeend',glyph('right'));container.append(a);
  }
  function addLabel(text){
    const h=document.createElement('h3');h.textContent=text;list.append(h);
  }
  function links(mode,filter=''){
    const match=s=>filter.split(/\s+/).every(part=>s.toLowerCase().includes(part));
    list.replaceChildren();
    if(mode==='search'){
      const options=[];
      const target=filter.match(/^(p[1-4]|m1|s1)\s*(20\d{2})(?:[年\s.\/-]+(1|6|10)月?)?$/i);
      if(target){
        const [,code,year,month]=target,u=code.toUpperCase();
        options.push([u+' · '+year+' 年'+(month?' '+month+' 月':''),'按时间找真题',link('math','practice',u)+'&year='+year+(month?'&month='+month:'')]);
      }
      for(const u of units){
        for(const [label,url] of [['真题',link('math','practice',u)],['整卷',link('math','archive',u)],['试卷分析','analysis.html?unit='+u]]){
          if(match('爱德思 数学 Edexcel IAL '+u+' '+label))options.push([u+' · '+label,'数学',url]);
        }
      }
      for(const entry of [['数学教材','P1 · P2 · P3','books.html'],['数学模拟题','原创题库',link('math','mock')],['复习中心','收藏 · 错题 · 待核','review.html'],['个人账户','登录与备份','account.html']]){
        if(match(entry[0]+' '+entry[1]))options.push(entry);
      }
      const group=[];
      for(const [id,{name,board,code}] of catalogue){
        const title=id==='cambridge-maths'?'剑桥数学':name;
        const search=[title,board,code,id,id==='math'?'爱德思':id==='esl'?'ESL':''].join(' ');
        const choices=['practice','saved','archive'];
        if(['physics','cs'].includes(id))choices.push('write');
        for(const action of choices){
          const type={practice:'真题',saved:'真题收藏',archive:'整卷',write:'在线答题'}[action];
          if(match(search+' '+type))group.push([title+' · '+type,id==='math'?'Edexcel IAL':code,link(id,action)]);
        }
      }
      for(const entry of (filter?[...options,...group]:[...group.filter(g=>g[0].endsWith('· 真题')),...options]))row(...entry);
      if(!list.childElementCount){
        const msg=document.createElement('p');msg.className='pp-empty';msg.textContent='找不到匹配的入口。试试「P3 整卷」「计算机」或「0455」。';list.append(msg);
      }
    }else if(mode==='write'){
      row('物理','0625',link('physics','write'));
      row('计算机科学','0478',link('cs','write'));
    }else{
      if(mode==='saved'){
        row('复习中心','错题 · 收藏 · 待复习','review.html');
        row('数学模拟题','收藏夹','index.html?course=maths#saved');
      }
      addLabel('爱德思数学');
      const shortcuts=document.createElement('div');shortcuts.className='pp-shortcuts';
      for(const u of units){
        const a=document.createElement('a');a.href=link('math',mode,u);a.textContent=u;
        a.classList.toggle('is-current',unit===u);shortcuts.append(a);
      }
      list.append(shortcuts);
      addLabel('其他学科');
      for(const [id,{name,code}] of catalogue){
        if(id==='math')continue;
        row(id==='cambridge-maths'?'剑桥数学':name,code,link(id,mode));
      }
      if(mode==='practice')row('数学模拟题','原创题库',link('math','mock'));
    }
    list.scrollTop=0;
    play(list,[{opacity:.38,transform:'translateY(6px)'},{opacity:1,transform:'none'}],250);
  }
  let closing=false,drag;
  function open(mode){
    if(panel.open)return;
    closing=false;
    $('pp-title').textContent=mode==='search'?'搜索':mode==='saved'?'收藏与复习':'选择练习';
    panel.classList.remove('pp-out');panel.style.transform='';
    tools.replaceChildren();
    if(mode==='search'){
      tools.innerHTML='<input type="search" id="pp-query" autocomplete="off" aria-label="搜索学科或功能" placeholder="试试 P3 2025 6、物理、错题或 0455">';
      const q=$('pp-query');
      q.oninput=()=>links('search',q.value.normalize('NFKC').trim().toLowerCase());
      q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)list.querySelector('a')?.click()};
    }else if(mode!=='saved'){
      tools.innerHTML='<div class="pp-tabs" role="group" aria-label="练习类型"><button>真题</button><button>整卷</button><button>在线答题</button></div>';
    }
    links(mode);panel.showModal();
    if(mode==='search')$('pp-query').focus({preventScroll:true});
    if(tools.firstChild?.classList.contains('pp-tabs')){
      const options=['practice','archive','write'];
      segmented(tools.firstChild,options.indexOf(mode),i=>links(options[i]));
    }
    play(panel,[{transform:'translateY(100%)'},{transform:'translateY(0)'}],420,'cubic-bezier(.2,.88,.21,1.025)');
  }
  function close(){
    if(!panel.open||closing)return;
    closing=true;
    panel.classList.add('pp-out');
    const a=play(panel,[{transform:panel.style.transform||'translateY(0)'},{transform:'translateY(105%)'}],225,'cubic-bezier(.4,0,.65,.4)');
    const done=()=>{panel.close();panel.style.transform='';closing=false;panel.classList.remove('pp-out')};
    if(a)a.onfinish=done;else done();
  }
  const fitNav=segmented($('pp-tabs'),0,(i,b)=>{
    if(i===0)window.scrollTo({top:0,behavior:reduce()?'auto':'smooth'});
    if(i===1||i===2)open(i===1?'practice':'saved');
    if(i===3)location.assign(b.href);
  });
  panel.onclose=()=>{tools.firstChild?.dispatchEvent(new Event('pp-dispose'));fitNav(0)};
  panel.oncancel=e=>{e.preventDefault();close()};
  panel.onclick=e=>{if(e.target===panel)close()};
  $('pp-close').onclick=close;
  $('pp-find').onclick=()=>open('search');
  document.querySelectorAll('[data-section]').forEach(anchor=>anchor.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();fitNav(1);open(anchor.dataset.section);
  });
  const grip=$('pp-grip');
  grip.onpointerdown=e=>{if(!e.isPrimary||closing)return;drag={y:e.clientY,t:performance.now()};grip.setPointerCapture(e.pointerId)};
  grip.onpointermove=e=>{if(drag&&!reduce())panel.style.transform='translateY('+Math.max(0,e.clientY-drag.y)+'px)'};
  grip.onpointerup=grip.onpointercancel=e=>{
    if(!drag)return;
    const dy=e.clientY-drag.y,ms=performance.now()-drag.t;drag=null;
    if(e.type==='pointerup'&&(dy>85||(dy>22&&dy>ms*.53)))close();
    else{play(panel,[{transform:panel.style.transform||'none'},{transform:'none'}],330,'cubic-bezier(.18,1.13,.3,1)');panel.style.transform=''}
  };
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open('search')}
  });
  const header=document.querySelector('.pp-head');
  const headline=document.querySelector('.pp-hero h1');
  const scroll=()=>header.classList.toggle('compact',scrollY>headline.offsetTop);
  addEventListener('scroll',scroll,{passive:true});
  addEventListener('pageshow',e=>{
    if(e.persisted){
      if(panel.open)panel.close();
      fitNav(0,false);fitBoard(modes.indexOf(board),false);
    }
    resume();themeButton();scroll();
  });
  resume();themeButton();
})();
