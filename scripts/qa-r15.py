from playwright.sync_api import sync_playwright
from pathlib import Path
import time,json,sys
base='http://127.0.0.1:8351/'
testfiles=Path('dist')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader'])
 def new(width=1024,height=840,reference=False):
  c=b.new_context(viewport={'width':width,'height':height},service_workers='block',reduced_motion='reduce',locale='zh-CN')
  p=c.new_page()
  p.set_default_timeout(4500)
  errors=[]; calls=[]
  p.on('pageerror',lambda e: errors.append(str(e)))
  p.on('console',lambda m: errors.append(m.text) if m.type=='warning' and ('unavailable' in m.text or 'TypeError' in m.text) else None)
  def route(r):
   req=r.request;url=req.url
   if url==base+'account-config.json':
    return r.fulfill(json={'enabled':True,'supabaseUrl':'https://local-test.invalid','publishableKey':'local-testing-only'})
   if url.startswith('https://local-test.invalid/'):
    rpc=url.split('/')[-1]
    who=req.headers.get('authorization','').split(' ')[-1]
    calls.append((rpc,who))
    v={}
    if rpc=='pp_snapshot':v={'profile':{'id':who,'nickname':'test-'+who,'is_admin':who=='staff'},'records':[{'question_id':'test-1','done':True}] if who=='A' else []}
    if rpc=='pp_sync_exams':
     if req.post_data_json['p_owner']!=who: errors.append('owner mismatch')
     v={'library':{'rows':[]}}
    if rpc not in ['pp_snapshot','pp_activity_ping','pp_sync_exams','logout?scope=local']:errors.append('unexpected RPC '+rpc)
    return r.fulfill(json=v,headers={'access-control-allow-origin':'*'})
   if not url.startswith(base): return r.abort()
   name=url.split('?')[0].split('/')[-1]
   if reference and name=='ui-channel.js':
    return r.fulfill(content_type='text/javascript',body=(testfiles/name).read_text().replace("'./ui-release-r15.js'","'./reference.mjs'"))
   if name.endswith('.js') and name not in ["local-surface.js","sw.js","ui-channel.js","pp-arrival.js","account-client.js","account-page.js","entry.js","pp-home.js","pp-shell.js","practice-start.js","pp-study.js","pp-analysis.js","pp-answer.js","pwa.js","reading-mode.js","offline.js","books.js","exam-sync.js","ui-release-r15.js","continuous-pdf.js"]:
    return r.fulfill(body='',content_type='text/javascript')
   if url.startswith(base+'data/'):
    return r.fulfill(json={})
   return r.continue_()
  c.route('**/*',route)
  return c,p,errors,calls
 def session(id):
  return dict(user_id=id,access_token=id,refresh_token='test',expires_at=int(time.time()+3600))
 def initialize(p,uid):
  p.goto(base+'entry.js')
  if uid:p.evaluate("v=>localStorage.setItem('pure-account-session-v1',JSON.stringify(v))",session(uid))
 def visit(p,path):
  p.goto(base+path)
  p.wait_for_function("!document.documentElement.hasAttribute('data-pp-opening')")
  p.wait_for_timeout(100)
 def snap(p):
  return p.evaluate("""()=>({classes:document.documentElement.className,accent:document.documentElement.dataset.ppAccent,subjects:document.querySelectorAll('.nb-subject').length,header:document.querySelectorAll('.nb-head').length,overflow:document.body.scrollWidth-innerWidth})""")
 def check(p,errors):
  assert not errors,errors
  assert p.locator('html').get_attribute('data-pp-accent') in ['blue','silver'],(p.url,snap(p))
 if 'pages' not in sys.argv:
  for uid,width,ref in [('staff',1024,True),('A',1024,False),(None,390,False)]:
   c,p,errors,calls=new(width,840,ref)
   initialize(p,uid);visit(p,'index.html#subjects')
   print('home',uid,ref,snap(p),errors,calls,flush=True)
   check(p,errors)
   assert snap(p)['subjects']==10
   assert snap(p)['overflow']<=1
   assert p.locator('.nb-level').all_text_contents()[0].startswith('A Level')
   assert p.locator('.nb-level').all_text_contents()[1].startswith('IGCSE')
   p.screenshot(path='home-'+str(uid)+'.png',animations='disabled')
   p.locator('button.pp-tone-trigger').click()
   assert p.locator('button[data-tone]').all_text_contents()==['铂金银','经典蓝']
   p.locator('button[data-tone=blue]').click()
   assert snap(p)['accent']=='blue'
   p.keyboard.press('Escape')
   p.locator('.nb-index').click()
   p.wait_for_selector('button.nb-start')
   p.locator('button.nb-start').click()
   p.wait_for_selector('.nb-subject')
   p.locator('#pp-find').click()
   p.locator('#pp-query').fill('Further')
   p.wait_for_selector('.nb-plain-results .pp-choice')
   p.keyboard.press('Escape')
   visit(p,'index.html?v=16#subjects');check(p,errors)
   assert snap(p)['accent']=='blue'
   print('theme, art, search, reload OK',uid,flush=True)
   if uid:
    p.wait_for_function("!!localStorage.getItem('pp.local.art.r8')")
    visit(p,'offline.html')
    p.wait_for_function("getComputedStyle(document.documentElement).getPropertyValue('--silver').trim()==='#0066cc'")
    print('signed offline style OK',uid, flush=True)
   visit(p,'account.html')
   if not uid:
    assert p.locator('#auth-form').is_visible()
    assert not p.locator('a[href="admin.html"]').count()
    p.locator('[data-tab=signup]').click()
    assert p.locator('#password-again').is_visible()
    assert not calls,calls
   else:
    check(p,errors)
    assert p.locator('a[href="admin.html"]').count()==int(uid=='staff')
    assert p.locator('#pp-experiments').is_visible()
    if not ref:
     assert '内测' not in p.locator('body').inner_text()
     assert p.locator('.account-metrics b').all_text_contents()[1]=='1'
     p.locator('#signout').click()
     p.wait_for_selector('#auth-form')
     assert not p.locator('.account-metrics').count()
     assert not p.evaluate("localStorage.getItem('pure-account-session-v1')")
     initialize(p,'B')
     visit(p,'account.html')
     check(p,errors)
     assert p.locator('.account-metrics b').all_text_contents()[1]=='0'
     assert snap(p)['accent']=='silver'
     assert not p.locator('a[href="admin.html"]').count()
     print('signout/new account separation OK',flush=True)
   print('account OK',uid,errors,calls,flush=True)
   assert not errors,errors
   c.close()
  print('Home pixel comparison:',Path('home-A.png').read_bytes()==Path('home-staff.png').read_bytes(),flush=True)
 else:
  for uid in ['A',None]:
   c,p,errors,calls=new(820,980)
   initialize(p,uid)
   for path in ['past.html?stage=P3','physics-bank.html','cs-bank.html','extra-papers.html?unit=P3&view=archive','extra-papers.html?subject=economics','analysis.html?unit=P3','books.html','answer.html?subject=physics']:
    visit(p,path)
    print(uid,path,snap(p),errors,flush=True)
    check(p,errors)
   if not uid: assert not calls
   print('APIs',calls,flush=True)
   c.close()
 b.close()
