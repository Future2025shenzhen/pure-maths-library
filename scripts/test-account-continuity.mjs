// No production endpoints. Exercise the public client with an existing v1 session.
import assert from 'node:assert/strict';
import {bindName,unbindName} from '../dist/login-name.js';
const old='pure-account-session-v1', paperKey='pure-exams-v1:u1', draftKey='pp.notes.u1';
const session=(id,expired=false)=>({access_token:'example-'+id,refresh_token:'mock-'+id,
  user_id:id,expires_at:Math.floor(Date.now()/1000)+(expired?-10:3600)});
const stored=new Map([[old,JSON.stringify(session('u1'))],[paperKey,'[{"id":"saved-score"}]'],[draftKey,'draft']]);
const initial=new Map(stored);
globalThis.localStorage={getItem:key=>stored.get(key)??null,
 setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
globalThis.window=new EventTarget();
const snapshot={profile:{id:'u1',nickname:'测试用户'},records:[{question_id:'P3-2025-01-Q01',done:true,saved:true,version:4}],
 paper:{value:{questions:['Q1']},version:3}};
const calls=[];
let pause,fail=false,wrong=false;
globalThis.fetch=async(url,opts={})=>{
 if(url==='account-config.json')return Response.json({enabled:true,supabaseUrl:'https://local.invalid',publishableKey:'stub'});
 const path=new URL(url);
 assert.equal(path.origin,'https://local.invalid');
 calls.push(path.pathname+path.search);
 if(path.pathname.endsWith('pp_snapshot')){
   assert.equal(opts.headers.Authorization,'Bearer example-u1');
   if(pause)await pause();
   if(fail)return Response.json({}, {status:503});
   return Response.json(wrong?{...snapshot,profile:{id:'u2'}}:snapshot);
 }
 if(path.pathname==='/auth/v1/logout'){
   assert.equal(path.search,'?scope=local');
   assert.equal(opts.headers.Authorization,'Bearer example-u1');
   return Response.json({});
 }
 if(path.search==='?grant_type=refresh_token'){
   if(pause)await pause();
   return Response.json({...session('u1'),user:{id:'u1'}});
 }
 if(path.search==='?grant_type=password'){
   const {email}=JSON.parse(opts.body);
   assert.equal(email,await nicknameIdentity('测试用户'));
   return Response.json({...session('u1'),user:{id:'u1'}});
 }
 throw Error('Unexpected operation '+path.pathname);
};
const {account:a,nicknameIdentity}=await import('../dist/account-client.js');
try {
 await a.ready;
 assert.deepEqual(a.user,snapshot.profile);
 assert.deepEqual(a.getState('past'),{version:1,done:['P3-2025-01-Q01'],saved:['P3-2025-01-Q01']});
 assert.deepEqual(a.paper,snapshot.paper);
 assert.deepEqual(stored,initial);
 const identity=await nicknameIdentity(a.user.nickname);
 await bindName(a,'email','test@example.net',identity);
 await bindName(a,'phone','13800001234',identity);
 assert.equal(calls.length,1);
 assert.equal(stored.get(old),initial.get(old));
 await a.signout();
 assert(!stored.has(old));
 assert.equal(stored.get(paperKey),initial.get(paperKey));
 assert.equal(stored.get(draftKey),initial.get(draftKey));
 await a.signin('test@example.net','dummy-example','email');
 assert.deepEqual(a.paper,snapshot.paper);
 unbindName(a,'email');unbindName(a,'phone');
 await a.signout();
 await a.signin('测试用户','dummy-example');
 assert.deepEqual(stored.get(paperKey),initial.get(paperKey));
 assert.deepEqual(a.user,snapshot.profile);
 fail=true;
 await assert.rejects(a.load());
 assert(a.user&&stored.get(old));assert.equal(a.records.size,1);
 fail=false;wrong=true;
 await assert.rejects(a.load());assert.equal(a.user.id,'u1');wrong=false;
 const replace=(id,expired=false)=>stored.set(old,JSON.stringify(session(id,expired)));
 const during=async(operation,mutate)=>{
   const hold=Promise.withResolvers(),started=Promise.withResolvers();
   pause=()=>{started.resolve();return hold.promise};
   const work=operation();await started.promise;mutate();hold.resolve();
   await assert.rejects(work);pause=null;
 };
 await during(()=>a.load(),()=>replace('u2'));
 await assert.rejects(a.setPaper({questions:[]}));
 await assert.rejects(a.commitState('past',{saved:[],done:[]}));
 await a.signout();
 assert.equal(JSON.parse(stored.get(old)).user_id,'u2');
 replace('u1',true);a.session=a.readSession();
 await during(()=>a.refresh(),()=>replace('u2'));
 assert.equal(JSON.parse(stored.get(old)).user_id,'u2');
 replace('u1',true);a.session=a.readSession();
 await during(()=>a.refresh(),()=>stored.delete(old));
 assert(!stored.has(old));
 assert(!calls.some(p=>/signup|\/auth\/v1\/user|pp_save|pp_apply/.test(p)));
 assert.equal(stored.get(paperKey),initial.get(paperKey));
 assert.equal(stored.get(draftKey),initial.get(draftKey));
 console.log('PASS v1 session re-entry, original nickname, alias removal, local sign-out, drafts, refresh races, tab ownership and stale write protection');
} finally {clearInterval(a.heartbeat)}
