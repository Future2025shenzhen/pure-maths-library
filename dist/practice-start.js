// Start the current subject's compact catalogue while the page modules load.
(()=>{
  const pending=new Map();
  const pack=async key=>{
    const response=await fetch('data/start-'+key+'.json.gz?v=4',{priority:'high'});
    if(!response.ok)throw Error('Missing catalogue');
    const bytes=await response.arrayBuffer();
    if(new Uint8Array(bytes)[0]!==31)return JSON.parse(new TextDecoder().decode(bytes));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  };
  window.practicePack=key=>{
    if(!pending.has(key))pending.set(key,pack(key).catch(()=>null));
    return pending.get(key);
  };
  function warm(url){
    const path=url.pathname.split('/').pop(),p=url.searchParams;
    let key;
    if(path==='answer.html')key=p.get('subject')==='physics'?'physics':'cs';
    else if(path==='past.html'){
      let previous;
      try{previous=JSON.parse(sessionStorage.getItem('pure-past-filters-v1'))?.stage;}catch{}
      key=p.get('stage')||p.get('q')?.slice(0,2)||previous||'P1';
    }else if(path==='cs-bank.html'||path==='physics-bank.html')key=path.split('-')[0];
    else if(path==='extra-papers.html'&&p.get('view')!=='archive')key=p.get('subject');
    if(key&&/^(P[1-4]|S1|M1|physics|cs|biology|chemistry|economics|esl|addmaths|cambridge-maths|edexcel-further)$/.test(key))window.practicePack(key);
  }
  warm(new URL(location.href));
  if(!navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType||'')){
    const seen=new Set();
    let timer;
    function hover(e){
      const a=e.target.closest?.('a[href]');
      if(!a||a.origin!==location.origin||a.download||seen.has(a.href))return;
      const url=new URL(a.href);
      if(!/\/(?:past|extra-papers|analysis|books|index|cs-bank|physics-bank)\.html$/.test(url.pathname))return;
      if(e.type==='pointerover'){
        clearTimeout(timer);
        if(e.pointerType==='touch')return;
        timer=setTimeout(()=>{if(a.matches(':hover'))hover({target:a,type:'intent'})},180);
        return;
      }
      seen.add(a.href);
      warm(url);
      if(url.pathname===location.pathname)return;
      const hint=document.createElement('link');
      hint.rel='prefetch';hint.as='document';hint.href=url.href;document.head.append(hint);
    }
    for(const name of ['pointerover','focusin','touchstart'])document.addEventListener(name,hover,{passive:true});
  }
})();
