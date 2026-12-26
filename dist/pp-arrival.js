// A navigation-only first frame. Never cache HTML, session data or page contents.
// Build links from a small route vocabulary. Stored presentation is CSS only.
(()=>{
  const opening=window.ppFirstPaint;
  if(!opening?.matches)return;
  const root=document.documentElement;
  const active=()=>root.hasAttribute('data-pp-opening');
  const pageName=u=>u.pathname.split('/').pop();
  const supported=['past.html','analysis.html','books.html','cs-bank.html','physics-bank.html','extra-papers.html'];
  const subjects=['physics','cs','cambridge-maths','edexcel-further','addmaths','biology','chemistry','esl','economics'];
  const here=new URL(location.href);
  if(!supported.includes(pageName(here)))return;
  const within=u=>u.origin===here.origin&&u.pathname===new URL(pageName(u),here).pathname;
  function menu(u){
    const p=u.searchParams,page=pageName(u);
    if(!within(u)||!supported.includes(page))return;
    const archive=page==='extra-papers.html'&&p.get('view')==='archive';
    const unit=p.get('stage')||p.get('unit')||p.get('paper')?.split('-')[0]||p.get('q')?.split('-')[0];
    const subject=page==='physics-bank.html'?'physics':page==='cs-bank.html'?'cs':page==='extra-papers.html'?p.get('subject'):null;
    const saved=p.get('record')==='saved'||p.get('view')==='saved';
    const current=page==='analysis.html'?3:page==='books.html'?4:archive?2:saved?1:0;
    let urls;
    if(subject){
      if(!subjects.includes(subject))return;
      const group='extra-papers.html?subject='+subject;
      const school=subject==='physics'||subject==='cs';
      const bank=school?subject+'-bank.html':group;
      urls=[bank,bank+(school?'?record=saved':'&view=saved'),group+'&view=archive'];
      if(school)urls[5]='answer.html?subject='+subject+(archive?'&from=archive&mode=paper':saved?'&from=saved':'&from=bank');
    }else{
      if(page==='extra-papers.html'&&!unit)return;
      const code=/^(P[1-4]|M1|S1)$/.test(unit)?unit:'';
      const bank='past.html'+(code?'?stage='+code:'');
      const full=code?'?unit='+code:'';
      urls=[bank,bank+(code?'&':'?')+'record=saved','extra-papers.html?unit='+(code||'P1')+'&view=archive','analysis.html'+full,'books.html'+full];
    }
    return {urls,current};
  }
  let host,observer,expiry;
  const reset=()=>{
    clearTimeout(expiry);
    observer?.disconnect();observer=null;
    host?.remove();host=null;
    root.removeAttribute('data-pp-moving');
  };
  opening.clear=reset;
  opening.retry=()=>{if(host){host.style.height='64px';host.setAttribute('data-retry','')}};
  const make=(name,text='')=>{
    const el=document.createElement(name);el.textContent=text;return el;
  };
  const link=(title,href)=>{
    const a=make('a',title);a.href=href;return a;
  };
  const unmodified=e=>!e.defaultPrevented&&!e.button&&!e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey;
  function show(u,css,outbound){
    const m=menu(u);
    if(!m||!document.body||(!outbound&&!active()))return;
    reset();
    const labels=['真题','收藏','整卷','分析','教材','在线答题'];
    const tray=make('nav');
    tray.setAttribute('aria-label','学科导航');
    m.urls.forEach((href,i)=>{
      const el=link(labels[i],href);
      if(m.current===i){el.setAttribute('aria-current','page');el.href=u.href}
      else el.addEventListener('click',ev=>{
        if(unmodified(ev))show(new URL(href,here),css,true);
      });
      tray.append(el);
    });
    const bar=make('header'),back=link('‹ 学科','index.html#subjects'),account=link('个人账户','account.html');
    back.setAttribute('aria-label','返回学科选择');
    bar.append(back,tray,account);
    const status=make('div','正在加载'+labels[m.current]+'…');
    status.setAttribute('role','status');
    host=make('div');host.setAttribute('data-pp-arrival','');
    host.toggleAttribute('data-night',root.dataset.ppTheme==='dark');
    const content=host.attachShadow({mode:'open'});
    if(document.querySelector('[data-pp-retry]'))opening.retry();
    content.append(make('style',css),bar,status);
    document.body.append(host);
    root.setAttribute('data-pp-moving','');
    if(outbound){
      root.setAttribute('data-pp-opening','');
      // When a navigation is blocked, the original view remains recoverable.
      expiry=setTimeout(opening.finish,11000);
    }
  }
  async function restore(){
    if(!await opening.matches)return;
    const raw=v=>Uint8Array.from(atob(v),c=>c.charCodeAt(0));
    const current=()=>JSON.parse(localStorage.getItem('pure-account-session-v1'))?.user_id;
    const user=current();
    if(!user)return;

    const same=()=>{try{return current()===user}catch{return false}};
    const receive=async()=>{
      const value=sessionStorage.getItem('pp.navigation.v8');
      if(!value||value.length>10000)return;
      const {at,css,signature,edition}=JSON.parse(value);
      if(!Number.isSafeInteger(at)||Date.now()<at||Date.now()-at>43200000||typeof css!=='string')return;
      const key=await crypto.subtle.importKey('spki',raw(edition===14?'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEwyxIq8ZeDrHtkSS/NUzMSnDT2Vq39YhgKSPTPWBSSi6WGHeWFLMSF5FqiH8K/SF2Ij56D79hm7EzdbvnBwmXvw==':edition===13?'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEE6UgQ2STcXHnrD4D2ZJbKoqoxhzE6/ciPlQihirl20qceS2joMmjfY/wDZK+isNeXONnc0Tft9FdhVasB7OXWA==':edition===12?'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEiOWuH+TsLraq02ZrbxSyVfc3gDT01BClJxMmRtHfIWOjm7uxiymlXkpDsI3GH/rg2cKbItzg6lOXjgWKDvQUKQ==':edition===11?'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAES3zxBC2KwfLPM0cIItqio8k/qM+WNTL2bpdfdLdWJeRfDUUKgr/M7njqaixZqcBYeziG3oe2wRignKjlVtZQZA==':edition===10?'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEdShRRE2SSMtMbuhtPkc5uV9e7lCQPOxsHXpv4CCYan2y8NgAtjaLlDu3kEz1PDf4feOfI0ItGw8HAff7sP1SBA==':'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAETjN2jXKqTCt0hHrdNSW/WkK0pJZ53z20uPeCD50dpsxEdTaUXCPFKznrh/QGG7UuhGUs3Mj2ehGRqnyo6dvcOg=='),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
      if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,raw(signature),new TextEncoder().encode('navigation/v8\n'+css))||!same())return;
      opening.travel=href=>{
        if(!same()||!root.classList.contains('pp-beta'))return;
        show(new URL(href,here),css,true);
      };
      if(!active()||root.classList.contains('pp-beta'))return;
      if(document.body)show(here,css,false);
      else{
        observer=new MutationObserver(()=>{
          if(!document.body)return;
          observer.disconnect();observer=null;
          if(same())show(here,css,false);
        });
        observer.observe(root,{childList:true});
      }
    };
    window.addEventListener('pageshow',e=>{if(e.persisted&&host)opening.finish()});
    window.addEventListener('storage',e=>{if((!e.key||e.key==='pure-account-session-v1')&&!same())reset()});
    // On a first visit the validated interface can supply the signed theme later.
    opening.refresh=()=>receive().catch(()=>{});
    await receive();
  }
  restore().catch(()=>{});
})();
