// Display only: keep source images, document downloads and saved answers intact.
(() => {
  if (new URLSearchParams(location.search).get('view') === 'archive') return;
  const key = 'pure-reading-mode-v1';
  const root = document.documentElement;
  const imageSelector = '.source-pdf-crop,.exam-preview img,.past-images img,.mcq-image img,.question-card img,img[src*="assets/extra-practice/"],img[src*="assets/practice-previews/"],.continuous-pdf-page canvas';
  const modes = ['auto','clear','original'];
  const table = Array.from({length:16}, (_,i) => i === 14 ? 1 : i/15).join(' ');
  const defs = document.createElement('div');
  defs.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  defs.setAttribute('aria-hidden','true');
  defs.innerHTML = `<svg width="0" height="0"><defs>
    <filter id="paper-white" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feComponentTransfer>${['R','G','B'].map(c=>'<feFunc'+c+' type="table" tableValues="'+table+'"/>').join('')}</feComponentTransfer>
    </filter></defs></svg>
    <style>
      html[data-reading=auto] .light-print,html[data-reading=clear] :is(${imageSelector}) {filter:url(#paper-white)}
      .compact-heading {flex-wrap:wrap}
      body select.paper-display {width:auto;max-width:100%;min-height:36px;font:500 14px/1.4 var(--sans,sans-serif);padding:5px 7px;border:1px solid var(--line,#ccd6d1);border-radius:8px;color:var(--ink,#243d35);background:white}
      .mcq-top:has(.paper-display) {flex-wrap:wrap}
      @media print {select.paper-display {display:none!important}}
    </style>`;
  document.body.append(defs);

  function apply(value) {
    root.dataset.reading = modes.includes(value) ? value : 'auto';
    document.querySelectorAll('.paper-display').forEach(s => s.value = root.dataset.reading);
  }
  function control(parent, before=null) {
    if (!parent || parent.querySelector('.paper-display')) return;
    const select = document.createElement('select');
    select.className = 'paper-display';
    select.setAttribute('aria-label','题图显示模式');
    select.title = '自动清晰会保留普通题图。浅色网格和阴影请切换原图核对。';
    ['自动清晰','强力清晰','原图'].forEach((label,i)=>select.add(new Option(label,modes[i])));
    select.value = root.dataset.reading;
    select.onchange = () => {
      apply(select.value);
      try { localStorage.setItem(key, select.value); } catch {}
    };
    parent.insertBefore(select,before);
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(saved);
  window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue);});
  control(document.querySelector('.compact-heading,.page-title'));
  control(document.querySelector('.pdf-toolbar'));
  const close = document.querySelector('.editor-head #close');
  if(close) control(close.parentElement,close);

  // Flat pale strokes cover adjacent pixels. Thin graph lines and the edges
  // of printed letters can have the same shade, but rarely fill a 3x3 block.
  const memo = new Map();
  const probe = document.createElement('canvas');
  const ctx = probe.getContext('2d',{willReadFrequently:true});
  function pale(source,w,h) {
    if (!ctx || !w || !h) return false;
    const scale = Math.min(1,1350/w,3600/h);
    probe.width = Math.round(w*scale);
    probe.height = Math.round(h*scale);
    const width=probe.width,height=probe.height;
    ctx.drawImage(source,0,0,width,height);
    const data = ctx.getImageData(0,0,width,height).data;
    const grey = i => data[i]>=235 && data[i]<=242 && data[i]===data[i+1] && data[i]===data[i+2] && data[i+3]===255;
    const stride=width*4;
    let hits=0;
    for(let y=1;y<height-1;y+=3){
      for(let x=1;x<width-1;x+=3){
        const i=y*stride+x*4;
        if(grey(i) && grey(i-4) && grey(i+4) && grey(i-stride) && grey(i+stride) &&
          grey(i-stride-4) && grey(i-stride+4) && grey(i+stride-4) && grey(i+stride+4) && ++hits>=3) return true;
      }
    }
    return false;
  }
  function inspect(source) {
    if(!source.matches(imageSelector))return;
    const url=source.currentSrc;
    try {
      let result=url ? memo.get(url) : undefined;
      if(result===undefined){
        result=pale(source,source.naturalWidth||source.width,source.naturalHeight||source.height);
        if(url) memo.set(url,result);
      }
      source.classList.toggle('light-print',result);
    } catch { source.classList.remove('light-print'); }
  }
  document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)inspect(e.target);},true);
  for(const image of document.images)if(image.complete && image.naturalWidth)inspect(image);
  new MutationObserver(changes=>{
    for(const {target,type} of changes){
      if(type==='attributes' && target instanceof HTMLCanvasElement && !target.hidden && (!target.hasAttribute('data-pdf-crop') || target.dataset.ready==='true'))inspect(target);
      if(type==='childList' && target instanceof Element && target.matches('dialog.mcq') && target.querySelector('.mcq-image'))
        control(target.querySelector('.mcq-top'),target.querySelector('.mcq-close'));
    }
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-ready']});
})();
