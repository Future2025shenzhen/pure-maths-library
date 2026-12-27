// The UI package is public, but account data always uses the existing client.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
const read=file=>readFileSync('dist/'+file,'utf8');
const loader=read('ui-channel.js'), ui=read('ui-release-r15.js');
const local=read('local-surface.js');
assert.match(loader,/import activate from '\.\/ui-release-r15\.js\?v=2'/);
assert.match(loader,/await account\.ready/);
assert.match(loader,/account\.user\?\.id===id/);
assert.match(loader,/account\?\.session\?\.user_id===id/);
assert.doesNotMatch(loader+ui+local,/pp_ui_channel|ui-r1\/|is_admin|内测设置/);
assert.match(ui,/\['silver','铂金银'\],\['blue','经典蓝'\]/);
assert.match(ui,/account\.readSession\(\)\?\.user_id===uid/);
assert.match(local,/crypto\.subtle\.verify/);
assert.match(read('account-page.js'),/account\.user\.is_admin\?/);
assert.doesNotMatch(ui+loader+local,/切换到基础版|options\.enabled|prefs?\?\.enabled|read\(pref\)\?\.enabled/);
assert.ok(ui.includes("const atPicker=()=>location.hash==='#subjects'"));
assert.ok(ui.includes("start=button('开始练习'"));
const pages=readdirSync('dist').filter(name=>name.endsWith('.html'));
for(const page of ['index','past','cs-bank','physics-bank','answer','books','analysis','account','extra-papers']){
  const html=read(page+'.html');
  assert.doesNotMatch(html,/pp\.interface\.r1:/);
  if(page!=='index')assert.ok(html.includes('href="index.html#subjects"'),page);
  if(page==='index'){
    assert.match(html,/home-start\.js\?v=1/);
    assert.match(html,/href="#subjects">开始练习/);
    assert.doesNotMatch(html,/id="pp-tabs"|id="pp-board"|class="pp-pin"|登录 \/ 注册/);
    assert.match(read('home-start.js'),/account\.user\?\.id===id/);
    assert.match(read('home-start.js'),/import activate from '\.\/ui-release-r15\.js\?v=2'/);
    continue;
  }
  assert.ok(html.includes('src="ui-channel.js?v=17"'),page);
  assert.ok(html.includes('href="ui-release-r15.js?v=2"'),page);
  assert.doesNotMatch(html,/ui-r1\//);
}
for(const page of pages){
  for(const [,url] of read(page).matchAll(/src="(local-surface\.js[^"]*)"/g))assert.ok(read('sw.js').includes("'"+url+"'"),page);
}
console.log('Public r15 routes, palette, profile checks and offline references OK.');
