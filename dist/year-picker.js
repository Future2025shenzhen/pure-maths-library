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
    if(e.button||!e.target.dataset.y)return;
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
