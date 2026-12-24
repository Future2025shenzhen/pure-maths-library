// Progressive enhancement only. The stock chart and its native data-edit handlers
// remain authoritative. No storage, network request or grade conversion here.
(() => {
  'use strict';
  const element = (name, cls, text) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const makeButton = text => {
    const button = element('button', '', text);
    button.type = 'button';
    return button;
  };
  const svgElement = name => document.createElementNS('http://www.w3.org/2000/svg', name);
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function enhance(chart) {
    const groups = [...chart.querySelectorAll('g[data-edit]')];
    const points = groups.map(group => {
      const circle = group.querySelector('circle');
      const label = group.getAttribute('aria-label') || '';
      const parts = /^(\d{4}-\d{2}-\d{2}) (.+) (\d+) 分$/.exec(label);
      if (!circle || !parts || +parts[3] > 75) return null;
      return {
        group, circle, label, id:group.dataset.edit, date:parts[1], paper:parts[2],
        raw:+parts[3], x:+circle.getAttribute('cx'), y:+circle.getAttribute('cy'), ums:null
      };
    });
    const poly = chart.querySelector('polyline');
    const fill = chart.querySelector('polygon');
    const axis = [...chart.children].filter(n => n.localName === 'text' && n.getAttribute('x') === '3');
    if (!points.length || !poly || !fill || axis.length !== 4 ||
        points.some(p => !p || !Number.isFinite(p.x+p.y))) return;
    const base = +axis[0].getAttribute('y') - 5;
    const peak = +axis[3].getAttribute('y') - 5;
    const topTick = axis[3].cloneNode(true);
    const topGuide = axis[3].nextElementSibling.cloneNode(false);
    topTick.textContent='100';
    topTick.classList.add('pa-max');
    const header = chart.parentNode.querySelector('.panel-heading small');
    const rawTitle = header?.textContent;
    let selected = points.length - 1, ums = false, drag = null, blockClick = false;
    const readout = element('div','pa-readout');
    const values = element('div');
    const score = element('strong');
    const denominator = element('span','','/ 75');
    const other = element('span','pa-other');
    values.append(score,denominator,other);
    const tabs = element('div','pa-switch');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','走势纵轴');
    const rawBtn = makeButton('原始分'), umsBtn = makeButton('UMS');
    tabs.hidden = true;
    tabs.append(rawBtn,umsBtn);
    readout.append(values,tabs);
    const meta = element('div','pa-meta');
    const title = element('span'), when = element('span');
    meta.append(title,when);
    const actions = element('div','pa-actions');
    const edit = makeButton('查看与编辑');
    actions.append(element('small','',points.length>1?'拖动查看分数，轻点圆点打开记录':'轻点圆点打开记录'),edit);
    chart.before(readout,meta);
    chart.after(actions);
    const cursor = svgElement('line');
    cursor.setAttribute('class','pa-cursor');
    cursor.setAttribute('y1',peak);
    cursor.setAttribute('y2',base);
    chart.insertBefore(cursor,poly);
    const halo = svgElement('circle');
    halo.setAttribute('class','pa-halo');
    halo.setAttribute('r','13');
    halo.setAttribute('aria-hidden','true');
    chart.insertBefore(halo,poly);
    chart.classList.add('pa-ready');
    if (points.length>12 || points.length>7 && chart.clientWidth<470) chart.classList.add('pa-many');
    function renderScore() {
      const point = points[selected];
      score.textContent = ums ? point.ums : point.raw;
      denominator.textContent = ums ? '/ 100' : '/ 75';
      other.textContent = ums ? '原始分 '+point.raw : point.ums == null ? '' : point.ums+' UMS';
      title.textContent = point.paper;
      when.textContent = '作答于 '+point.date;
      edit.dataset.edit = point.id;
      cursor.setAttribute('x1',point.x);
      cursor.setAttribute('x2',point.x);
      halo.setAttribute('cx',point.x);
      halo.setAttribute('cy',ums ? base-(base-peak)*point.ums/100 : point.y);
      point.group.classList.add('pa-current');
    }
    function select(i) {
      if (selected===i || !points[i]) return;
      points[selected].group.classList.remove('pa-current');
      selected=i;
      renderScore();
    }
    function chooseMetric(useUMS) {
      if (ums === useUMS || useUMS && points.some(p=>p.ums==null)) return;
      ums = useUMS;
      tabs.dataset.mode = ums ? 'ums' : 'raw';
      rawBtn.setAttribute('aria-pressed',String(!ums));
      umsBtn.setAttribute('aria-pressed',String(ums));
      chart.classList.add('pa-touched');
      if (header) header.textContent = ums ? '按作答日期 · 满分 100 UMS' : rawTitle;
      // Keep 25-point grid intervals in both modes.
      axis.forEach((text,i)=>{
        for(const node of [text,text.nextElementSibling]){
          if(ums)node.setAttribute('transform','translate(0 '+((base-peak)*i/12)+')');
          else node.removeAttribute('transform');
        }
      });
      if(ums)axis[0].before(topTick,topGuide);
      else{topTick.remove();topGuide.remove()}
      const coords = points.map(p => {
        const y = ums ? base-(base-peak)*p.ums/100 : p.y;
        const label = ums ? p.date+' '+p.paper+' '+p.ums+' UMS' : p.label;
        p.group.setAttribute('aria-label',label);
        const tooltip=p.group.querySelector('title'), value=p.group.querySelector('text');
        if(tooltip) tooltip.textContent=label;
        if(value) value.textContent=ums?p.ums:p.raw;
        if(ums) p.group.setAttribute('transform','translate(0 '+(y-p.y)+')');
        else p.group.removeAttribute('transform');
        return p.x+','+y;
      }).join(' ');
      poly.setAttribute('points',coords);
      fill.setAttribute('points',points[0].x+','+base+' '+coords+' '+points[points.length-1].x+','+base);
      renderScore();
      if(motion() && chart.animate){
        chart.animate([{opacity:.5,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
        score.animate([{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:190});
      }
    }
    rawBtn.onclick=()=>chooseMetric(false);
    umsBtn.onclick=()=>chooseMetric(true);
    rawBtn.setAttribute('aria-pressed','true');
    umsBtn.setAttribute('aria-pressed','false');
    points.forEach((p,i)=>{
      const target = svgElement('rect');
      const half = Math.min(22, Math.max(2, (points[1]?.x-points[0].x || 44)/2));
      target.setAttribute('class','pa-target');
      target.setAttribute('x',p.x-half);
      target.setAttribute('y',p.y-20);
      target.setAttribute('width',2*half);
      target.setAttribute('height',40);
      p.group.append(target);
      p.group.addEventListener('focus',()=>select(i));
      p.group.addEventListener('keydown',e=>{
        const positions={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:points.length-1};
        if(!Number.isInteger(positions[e.key]))return;
        e.preventDefault();
        const next=Math.max(0,Math.min(points.length-1,positions[e.key]));
        select(next);
        points[next].group.focus({preventScroll:true});
      });
    });
    renderScore();
    // Source only UMS already rendered for this exact saved attempt. No estimates
    // and no series interpolation if any exam has no verified conversion.
    function readGrades() {
      if(!chart.isConnected)return;
      const byID = new Map([...document.querySelectorAll('#history details[data-id]')].map(row=>[row.dataset.id,row.querySelector('ial-grade')]));
      for(const p of points){
        const grade = byID.get(p.id);
        if(!grade || grade.getAttribute('score')!==String(p.raw))continue;
        const label = grade.shadowRoot?.querySelector('summary span')?.textContent || '';
        const found = /\b(\d{1,3})\s+UMS\b/.exec(label);
        if(found && +found[1]<=100)p.ums=+found[1];
      }
      tabs.hidden = !points.every(p=>p.ums!=null);
      renderScore();
    }
    readGrades();
    // A custom element may not have finished loading its local converter yet.
    const pending = [...document.querySelectorAll('#history ial-grade')]
      .map(g=>g.shadowRoot).find(root=>root && !root.querySelector('details'));
    if(!pending && !customElements.get('ial-grade')){
      customElements.whenDefined('ial-grade').then(()=>{if(chart.isConnected)readGrades()});
    }
    const gradeWatcher=new MutationObserver(()=>{
      gradeWatcher.disconnect();
      queueMicrotask(readGrades);
    });
    if(pending) gradeWatcher.observe(pending,{childList:true});
    function track(clientX) {
      const box=chart.getBoundingClientRect();
      if(!box.width || points.length<2)return;
      const x=(clientX-box.left)*chart.viewBox.baseVal.width/box.width;
      const first=points[0].x,last=points[points.length-1].x;
      select(Math.max(0,Math.min(points.length-1,Math.round((x-first)*(points.length-1)/(last-first)))));
    }
    chart.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      chart.classList.add('pa-touched');
      blockClick=false;
      drag={id:e.pointerId,x:e.clientX,previous:selected,moved:false};
      track(e.clientX);
    });
    chart.addEventListener('pointermove',e=>{
      if(!drag || drag.id!==e.pointerId)return;
      if(!drag.moved && Math.abs(e.clientX-drag.x)>5){
        drag.moved=true;
        if(chart.setPointerCapture && e.buttons)chart.setPointerCapture(e.pointerId);
      }
      if(drag.moved)track(e.clientX);
    });
    chart.addEventListener('pointerup',e=>{
      if(!drag || drag.id!==e.pointerId)return;
      blockClick=drag.moved;
      if(drag.moved)track(e.clientX);
      drag=null;
    });
    chart.addEventListener('pointercancel',()=>{
      if(drag) select(drag.previous);
      drag=null;
    });
    chart.addEventListener('pointerleave',()=>{if(drag&&!drag.moved)drag=null});
    chart.addEventListener('click',e=>{
      if(blockClick && e.detail>0){blockClick=false;e.preventDefault();e.stopPropagation();return}
      const group=e.target.closest('g[data-edit]');
      if(group)select(groups.indexOf(group));
    },true);
    return ()=>gradeWatcher.disconnect();
  }
  // Keep the native inputs, identifiers and delegated listeners intact.
  // Closed filters always describe the actual selection, including custom dates.
  function organize(dashboard){
    const workspace=dashboard.closest('#workspace');
    if(!workspace)return ()=>{};
    const filters=workspace.querySelector('.filters');
    const papers=workspace.querySelector('#paper-filter');
    if(!filters || !papers)return ()=>{};
    const range=filters.querySelector('#range'), scope=filters.querySelector('#scope');
    const panel=element('details','pa-filters');
    const summary=element('summary'), selection=element('span');
    summary.append(selection,element('b','','筛选'));
    filters.before(panel);
    panel.append(summary,filters,papers);
    const display = document.querySelector('.page-title select.paper-display');
    if(display) {
      const label=element('label','pa-display','题图显示');
      label.append(display);
      panel.append(label);
    }
    const manage=workspace.querySelector('footer>div');
    if(manage){
      const menu=element('details','pa-manage');
      manage.before(menu);
      menu.append(element('summary','','备份、恢复与最近删除'),manage);
    }
    return ()=>{
      const empty=!!dashboard.querySelector('.welcome');
      workspace.classList.toggle('pa-welcome',empty);
      const units=[...filters.querySelectorAll('#unit-filter [aria-pressed=true]')].map(b=>b.textContent);
      const dates=range?.value==='custom'
        ? [filters.querySelector('#from')?.value || '开始',filters.querySelector('#to')?.value || '至今'].join(' – ')
        : range?.selectedOptions[0]?.textContent;
      const count=papers.querySelectorAll('input:checked').length;
      selection.textContent=[units.join('、'), dates,scope?.selectedOptions[0]?.textContent,
        count ? '已选 '+count+' 套' : ''].filter(Boolean).join('  ·  ');
      if(dashboard.querySelector('[role=alert]'))panel.open=true;
    };
  }
  function showProgress(){
    const progress=document.getElementById('progress');
    const footer=progress?.closest('.editor-foot');
    if(!footer)return;
    function update(){
      const parts=progress.textContent.match(/(\d+)\s*\/\s*(\d+)/);
      const ratio=parts && +parts[2] ? Math.min(1,+parts[1]/+parts[2]) : 0;
      footer.style.setProperty('--pa-complete',String(ratio));
    }
    new MutationObserver(update).observe(progress,{childList:true,characterData:true,subtree:true});
    update();
  }
  function init(){
    const dashboard=document.querySelector('body.analysis #dashboard');
    if(!dashboard)return;
    const updateLayout=organize(dashboard);
    showProgress();
    let cleanup;
    const refresh=()=>{
      cleanup?.();
      updateLayout();
      const chart=dashboard.querySelector('svg.trend');
      cleanup=chart && !chart.classList.contains('pa-ready') ? enhance(chart) : null;
    };
    new MutationObserver(refresh).observe(dashboard,{childList:true});
    refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
