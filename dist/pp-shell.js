// Shared controls. The original pages remain responsible for filtering, answers and storage.
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const root = document.documentElement;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const read = (key, fallback = null) => {
    try {return JSON.parse(localStorage.getItem(key)) ?? fallback} catch {return fallback}
  };
  const write = (key, val) => {try {localStorage.setItem(key,JSON.stringify(val))} catch {}};
  const play = (el, frames, ms = 300, curve = 'cubic-bezier(.2,.78,.2,1)') =>
    !reduce() && el?.animate ? el.animate(frames,{duration:ms,easing:curve}) : null;
  const units = ['P1','P2','P3','P4','S1','M1'];
  const groups = ['math','cambridge-maths','edexcel-further','physics','cs','chemistry','addmaths','biology','economics','esl'];
  const owner = () => read('pure-account-session-v1')?.user_id || 'guest';
  const key = () => 'pp.recent.v1:' + owner();
  function theme() {
    const dark = root.dataset.ppTheme === 'dark';
    const meta = $('meta[name=theme-color]');
    if(meta)meta.content = dark ? '#151518' : '#ffffff';
  }
  theme();
  addEventListener('pageshow', () => {
    try {root.dataset.ppTheme = localStorage.getItem('pp.appearance')==='dark'?'dark':'light'}catch{}
    theme();
  });
  // Drag the selection itself. Only commit a tab on release, so moving across a tab
  // never starts a navigation or a new catalogue request.
  function segmented(container, current, onChoose) {
    const buttons = [...container.querySelectorAll(':scope > button,:scope > a')];
    const knob = document.createElement('i');
    knob.className='pp-thumb';
    knob.ariaHidden='true';
    container.prepend(knob);
    let selected=0, drag=null, stamp=0;
    const fit = (i,anim=true) => {
      if(i<0||!buttons[i])return;
      selected=i;
      buttons.forEach((b,k)=>{
        b.classList.toggle('is-current',i===k);
        if(!b.hasAttribute('data-tab'))b.setAttribute('aria-pressed',String(i===k));
      });
      const b=buttons[i];
      if(!anim)knob.style.transition='none';
      knob.style.width=b.offsetWidth+'px';
      knob.style.transform='translate3d('+b.offsetLeft+'px,0,0)';
      if(!anim){void knob.offsetWidth;knob.style.transition=''}
    };
    function cancel(){
      if(!drag)return;
      drag=null;container.classList.remove('pp-tracking');fit(selected);
    }
    function commit(i){fit(i);onChoose(i,buttons[i])}
    container.addEventListener('click',e=>{
      const i=buttons.indexOf(e.target.closest('button,a'));
      if(i<0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      if(buttons[i].tagName==='A'&&(!e.detail||performance.now()>stamp))return;
      e.preventDefault();
      if(!e.detail||performance.now()>stamp)commit(i);
    });
    container.addEventListener('dragstart',e=>e.preventDefault());
    container.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,left:container.getBoundingClientRect().left,i:selected,moved:false};
    });
    container.addEventListener('pointermove',e=>{
      if(drag?.id!==e.pointerId||(!drag.moved&&Math.abs(e.clientX-drag.x)<6))return;
      if(!drag.moved){container.setPointerCapture(e.pointerId);drag.moved=true;container.classList.add('pp-tracking')}
      const x=e.clientX-drag.left;
      let min=Infinity;
      buttons.forEach((b,i)=>{const distance=Math.abs(b.offsetLeft+b.offsetWidth/2-x);if(distance<min){min=distance;drag.i=i}});
      const w=buttons[drag.i].offsetWidth;
      const pos=Math.max(2,Math.min(x-w/2,container.clientWidth-w-2));
      knob.style.width=w+'px';
      knob.style.transform='translate3d('+pos+'px,0,0) scale(1.07,1.07)';
    });
    container.addEventListener('pointerup',e=>{
      if(drag?.id!==e.pointerId)return;
      const {moved,i}=drag;drag=null;
      if(moved){stamp=performance.now()+300;container.classList.remove('pp-tracking');commit(i)}
    });
    container.addEventListener('pointercancel',cancel);
    container.addEventListener('lostpointercapture',e=>{if(drag?.moved)cancel()});
    container.addEventListener('pointerleave',()=>{if(!drag?.moved)cancel()});
    container.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      const i=buttons.indexOf(e.target);
      if(i<0)return;
      e.preventDefault();
      const next=(i+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
      buttons[next].focus();
      if(!buttons[i].hasAttribute('data-tab'))commit(next);
    });
    fit(current,false);
    const update=()=>fit(selected,false);
    if(window.ResizeObserver){
      const ro=new ResizeObserver(update);ro.observe(container);
      container.addEventListener('pp-dispose',()=>ro.disconnect(),{once:true});
    }else addEventListener('resize',update);
    return fit;
  }
  window.ppUI={read,write,play,reduce,segmented,units,groups,owner,key,theme};
  if(document.body.classList.contains('course-home'))return;
  const page=location.pathname.split('/').pop();
  const initialOwner=owner();
  function remember(){
    if(owner()!==initialOwner)return;
    const p=new URLSearchParams(location.search);
    let subject=p.get('subject'), mode='practice', unit=p.get('stage'), run;
    if(page==='past.html'){
      subject='math';
      unit=$('#past-stage')?.value||unit;
      if(p.get('record')==='saved')mode='saved';
    }else if(['cs-bank.html','physics-bank.html'].includes(page)){
      subject=page.split('-')[0];
      if(p.get('record')==='saved')mode='saved';
    }else if(page==='extra-papers.html'){
      if(p.get('unit')){subject='math';unit=p.get('unit').toUpperCase()}
      if(['archive','saved'].includes(p.get('view')))mode=p.get('view');
    }else if(page==='answer.html'){
      mode='write';run=p.get('run');
      if(!['physics','cs'].includes(subject))return;
      if(!run&&read(key())?.run)return;
    }else if(p.get('course')==='maths'){subject='math';mode='mock'}
    else return;
    if(!groups.includes(subject))return;
    if(subject==='math'&&units.includes(unit))write('pp.lastUnit',unit);
    write(key(),{subject,mode,unit,run});
  }
  let remembered=false;
  function exitPage(){if(!remembered){remember();remembered=true}}
  addEventListener('pagehide',exitPage);
  addEventListener('pageshow',()=>{remembered=false});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)exitPage();else remembered=false;
  });
  if(page!=='past.html'&&page!=='answer.html')remember();

  const select=$('#past-stage'),title=$('#past-main .compact-heading');
  if(select&&title){
    const tabs=document.createElement('div');
    tabs.className='pp-tabs';tabs.id='pp-units';
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','切换数学单元');
    units.forEach(v=>{const b=document.createElement('button');b.textContent=v;b.type='button';tabs.append(b)});
    let ready=false;
    const activate=()=>{
      if(!ready){
        if(!$('#past-results .past-card')&&!$('#past-chapter input')&&!$('#past-results .empty'))return;
        ready=true;
        title.after(tabs);
        const label=select.closest('label');
        if(label){label.classList.add('pp-filter-original');label.hidden=true}
        const fit=segmented(tabs,units.indexOf(select.value),i=>{
          if(select.value===units[i])return;
          select.value=units[i];select.dispatchEvent(new Event('change',{bubbles:true}));
          setTimeout(()=>fit(units.indexOf(select.value)),1000);
        });
        select.addEventListener('change',()=>fit(units.indexOf(select.value)));
        tabs.syncValue=()=>fit(units.indexOf(select.value));
      } else tabs.syncValue();
      remember();
    };
    const results=$('#past-results');
    if(results&&window.MutationObserver)new MutationObserver(activate).observe(results,{childList:true});
    activate();
  }
  const nav=$('.study-topbar nav');
  if(nav){
    const align=()=>{
      const active=nav.querySelector('.active:not([hidden])');
      if(active && nav.scrollWidth>nav.clientWidth){
        const a=active.getBoundingClientRect(),r=nav.getBoundingClientRect();
        if(a.left<r.left||a.right>r.right)nav.scrollLeft+=a.left-r.left-(r.width-a.width)/2;
      }
    };
    if(window.MutationObserver)new MutationObserver(align).observe(nav,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
    align();
  }
})();
