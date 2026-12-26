// Public files only. The shelf page controls the separate, opt-in PDF cache.
// Never proxy account traffic, APIs, range requests, POST or other Pages apps.
const scope=self.registration.scope;
const absolute=path=>new URL(path,scope).href;
const prefix='pure-practice:shell:'+scope+':';
const shell=prefix+'10';
const files=['offline.html','local-surface.js?v=10','offline.js?v=1','pp-shell.css?v=3','offline.css?v=1','pwa.js?v=1','manifest.webmanifest?v=3','pure-180.png?v=3','pure-192.png?v=3'];
const resources=new Set(files.map(absolute));
const reader=new Set(['continuous-pdf.js?v=5','assets/pdfjs/pdf.mjs','assets/pdfjs/pdf.worker.mjs'].map(absolute));
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(shell).then(c=>c.addAll(files.map(f=>new Request(absolute(f),{cache:'reload',credentials:'omit'})))));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==shell)await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(scope)||r.headers.has('Authorization')||r.headers.has('Range'))return;
  const u=new URL(r.url);
  const navigate=r.mode==='navigate'&&(/^(?:[a-z-]+\.html)?$/.test(u.pathname.slice(new URL(scope).pathname.length)));
  if(!navigate&&!resources.has(r.url)&&!reader.has(r.url))return;
  // Online navigation never reads a stored HTML response. An offline launch
  // gets the public shelf only, with no account scripts or saved form fields.
  e.respondWith(fetch(r).catch(async()=>{
    const bucket=await caches.open(reader.has(r.url)?'pure-practice:reader:'+scope+':1':shell);
    return await bucket.match(navigate?absolute('offline.html'):r.url)||Response.error();
  }));
});
