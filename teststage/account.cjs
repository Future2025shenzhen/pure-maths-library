const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const base='http://127.0.0.1:4173/';
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const p=await c.newPage();
 const errs=[];let current,logouts=0;
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>{errs.push(e.message);console.error(e.message)});
 p.on('dialog',d=>d.accept());
 await c.route('https://*.supabase.co/**',async r=>{
   const req=r.request(),s=new URL(req.url()).pathname;
   let value={};
   if(s.endsWith('/token')){
     const creds=req.postDataJSON();
     assert.match(creds.email,/^[a-f0-9]{64}@accounts.example.com$/);
     if(current)assert.deepEqual(creds,current);
     else current=creds;
     value={access_token:'sample',refresh_token:'mock',expires_in:3600,user:{id:'u1'}};
   }else if(s.endsWith('pp_snapshot'))value={profile:{id:'u1',nickname:'星河'},records:[]};
   else if(s.endsWith('/logout')){assert.equal(new URL(req.url()).search,'?scope=local');logouts++}
   else if(s.endsWith('/pp_sync_exams'))value={library:{rows:[]}};
   await r.fulfill({json:value,headers:{'access-control-allow-origin':'*'}});
 });
 const login=async(kind,value)=>{
  await p.goto(base+'account.html');
  await p.locator('[data-kind="'+kind+'"]').click();
  await p.fill('#nickname',value);await p.fill('#password','Example Only 2026');await p.click('#auth-form [type=submit]');
  await p.waitForURL(/index\.html/);await p.goto(base+'account.html');
  await p.waitForSelector('#signout');assert.ok((await p.locator('.identity-line').textContent()).includes('星河'));
  console.log('Account test',kind,await p.locator('#signout').boundingBox(),await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]));
 };
 const logout=async()=>{
   await p.click('#signout');await p.waitForSelector('#auth-form');
   assert.equal(await p.evaluate(()=>localStorage.getItem('pure-account-session-v1')),null);
 };
 await login('nickname','星河');
 for(const [kind,val] of [['email','test@example.net'],['phone','13800001234']]){
   await p.fill('#bind-'+kind,val);await p.click('[data-name="'+kind+'"] [type=submit]');
   await p.waitForFunction(k=>document.querySelector('[data-name="'+k+'"] output').textContent.includes('•••'),kind);
 }
 const saved=await p.evaluate(()=>localStorage.getItem('pp.device-login-names.v1'));
 assert.doesNotMatch(saved,/test@example|13800001234|Example Only|access_token|refresh_token/);
 await logout();await login('email','TEST@example.net');
 await p.click('[data-name="email"] [type=button]');
 assert.equal(await p.innerText('[data-name="email"] output'),'未绑定');
 await logout();await login('phone','+86 138 0000 1234');
 await logout();assert.equal(logouts,3);
 await p.goto(base+'extra-papers.html?unit=P3&view=archive');
 const q=p.locator('.pa-paper:has(ial-grade[paper="P3-2025-6-A"])');
 const y=p.locator('.pa-year').filter({hasText:'2025'}).first();
 if(!await y.evaluate(e=>e.open))await y.locator('summary').click();
 const a=q.locator('.pa-open');
 await a.waitFor();
 console.log('reader link',await a.getAttribute('href'));
 assert.match(await a.getAttribute('href'),/print-v2.pdf/);
 await a.click();await p.locator('.ba-reader .ba-download').waitFor();
 assert.equal(await p.locator('.ba-reader .ba-bar a').count(),0);
 assert.equal(await a.getAttribute('data-original'),null);
 await p.locator('.ba-reader .ba-body canvas').first().waitFor({timeout:12000});
 await p.locator('.ba-reader .ba-download').click();
 await p.getByText('下载省纸版 PDF',{exact:true}).first().waitFor();
 const links=await p.locator('dialog.pa-sheet[open] a').evaluateAll(els=>els.map(a=>({href:a.href,label:a.textContent})));
 assert.ok(links.some(l=>l.href.includes('-print-v2.pdf')));
 assert.ok(links.some(l=>l.label.includes('评分标准')));
 assert.ok(!links.some(l=>l.label.includes('原卷')||l.href.includes('p3-jun-2025-a.pdf')));
 console.log('PASS print only, mark scheme retained, guest reader, PDF rendering, downloads inside, login names and logout');
 assert.deepEqual(errs,[]);await browser.close();
})().catch(e=>{console.error(e);process.exit(1)})
