// Empty selection means all years. Dragging adds an interval to the current set.
export function yearPicker(anchor,years,initial,change){
  const values=[...new Set(years.map(Number).filter(Boolean))].sort((a,b)=>a-b);
  let selected=new Set(), drag, suppress=false;
  const root=document.createElement('section');
  root.className='year-picker';
  root.innerHTML=`<header><strong>年份</strong><button type="button">全部</button></header>
    <div role="group" aria-label="年份，可多选">${values.map(y=>`<button data-y="${y}" type="button">${y}</button>`).join('')}</div>
    <small>点选年份，拖动可连续多选</small>`;
  anchor.before(root);
  const grid=root.querySelector('div'),buttons=[...grid.children],all=root.querySelector('header button');
  const mobile=mobileYears(root,values,()=>selected,years=>set(years,true));
  function draw(set){
    all.setAttribute('aria-pressed',String(!set.size));
    for(const b of buttons)b.setAttribute('aria-pressed',String(set.has(+b.dataset.y)));
    const runs=[];
    for(const y of values.filter(v=>set.has(v))){
      if(runs.at(-1)?.[1]===y-1)runs.at(-1)[1]=y;else runs.push([y,y]);
    }
    root.querySelector('small').textContent=runs.length?runs.map(([a,b])=>a===b?a:a+'–'+b).join('、'):'点选年份，拖动可连续多选';
  }
  function set(list,emit=false){
    selected=new Set(values.filter(y=>list?.includes(y)));
    if(selected.size===values.length)selected.clear();
    draw(selected);
    mobile?.();
    if(emit)change([...selected]);
  }
  all.onclick=()=>set([],true);
  function range(a,b){
    return values.filter(y=>selected.has(y)||y>=Math.min(a,b)&&y<=Math.max(a,b));
  }
  let last;
  grid.onclick=e=>{
    const y=+e.target.dataset.y;
    if(!y||suppress&&e.detail)return;
    if(e.shiftKey&&last)set(range(last,y),true);
    else set(selected.has(y)?[...selected].filter(v=>v!==y):[...selected,y],true);
    last=y;
  };
  grid.onpointerdown=e=>{
    if(e.pointerType==="touch"||e.button||!e.target.dataset.y)return;
    suppress=false;
    drag={start:+e.target.dataset.y,end:+e.target.dataset.y,id:e.pointerId};
    e.target.setPointerCapture(e.pointerId);
  };
  grid.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const node=document.elementFromPoint(e.clientX,e.clientY);
    if(!node?.dataset.y||!grid.contains(node))return;
    drag.end=+node.dataset.y;
    draw(new Set(range(drag.start,drag.end)));
  };
  grid.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.start!==drag.end){
      suppress=true;last=drag.end;
      set(range(drag.start,drag.end),true);
    }else draw(selected);
    drag=null;
  };
  grid.onpointercancel=()=>{drag=null;draw(selected);};
  set(initial);
  return {set,includes:y=>!selected.size||selected.has(+y),get years(){return [...selected];}};
}

// Keep phone controls outside the collapsible filters and reuse the same state.
function mobileYears(root, values, selection, apply) {
  const shell = root.closest('.past-shell');
  const filters = root.closest('.past-aside > details');
  if (!shell || !filters || !values.length) return;
  const phone = matchMedia('(max-width: 650px)');
  const bar = document.createElement('div');
  bar.className = 'mobile-years';
  bar.innerHTML = `
    <button type="button" aria-label="上一年">‹</button>
    <button type="button" aria-haspopup="dialog"></button>
    <button type="button" aria-label="下一年">›</button>
    <button type="button" aria-controls="${filters.id}">更多筛选</button>`;
  shell.prepend(bar);
  const [prev, pick, next, toggle] = bar.children;
  const sheet = document.createElement('dialog');
  sheet.className = 'year-sheet';
  sheet.setAttribute('aria-label','选择年份');
  sheet.innerHTML = `
    <header><strong>选择年份</strong><button type="button" class="cancel">取消</button></header>
    <label><input type="checkbox"> 多选年份</label>
    <div>${[...values].reverse().map(y=>`<button type="button" data-year="${y}">${y}</button>`).join('')}</div>
    <footer><button type="button" class="all-years">全部年份</button>
      <button type="button" class="confirm">确定</button></footer>`;
  document.body.append(sheet);
  const multi = sheet.querySelector('input');
  const confirm = sheet.querySelector('.confirm');
  let draft;
  function preview() {
    for (const button of sheet.querySelectorAll('[data-year]')) {
      button.setAttribute('aria-pressed',String(draft.has(+button.dataset.year)));
    }
    confirm.hidden = !multi.checked;
    confirm.disabled = !draft.size;
    confirm.textContent = draft.size ? `确定（${draft.size}）` : '请选择年份';
  }
  function showResults(years) {
    if (sheet.open) sheet.close();
    filters.open = false;
    apply(years);
    window.scrollTo({top:0,behavior:'instant'});
  }
  pick.onclick = () => {
    draft = new Set(selection());
    multi.checked = draft.size > 1;
    preview();
    sheet.showModal();
  };
  multi.onchange = () => {
    if (!multi.checked) draft.clear();
    preview();
  };
  sheet.querySelector('div').onclick = e => {
    const year = +e.target.dataset.year;
    if (!year) return;
    if (!multi.checked) return showResults([year]);
    if (draft.has(year)) draft.delete(year);
    else draft.add(year);
    preview();
  };
  sheet.querySelector('.cancel').onclick = () => sheet.close();
  sheet.querySelector('.all-years').onclick = () => showResults([]);
  confirm.onclick = () => showResults([...draft]);
  function syncFilters() {
    toggle.textContent = filters.open ? '查看结果' : '更多筛选';
    toggle.setAttribute('aria-expanded',String(filters.open));
  }
  toggle.onclick = () => {
    filters.open = !filters.open;
    syncFilters();
    window.scrollTo({top:0,behavior:'instant'});
  };
  filters.addEventListener('toggle',syncFilters);
  function resize() {
    if (sheet.open) sheet.close();
    filters.open = !phone.matches;
    syncFilters();
  }
  phone.addEventListener('change', resize);
  resize();
  return () => {
    const years = [...selection()];
    pick.textContent = (!years.length ? '全部年份' : years.length <= 2 ? years.join('、') + ' 年' : `已选 ${years.length} 个年份`) + ' ▾';
    const left = years.length ? values.indexOf(years[0])-1 : values.length-1;
    const right = years.length ? values.indexOf(years.at(-1))+1 : 0;
    prev.disabled = left < 0;
    next.disabled = right >= values.length;
    prev.onclick = () => showResults([values[left]]);
    next.onclick = () => showResults([values[right]]);
  };
}
