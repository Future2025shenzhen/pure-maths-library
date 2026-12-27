// Public files only. The shelf page controls the separate, opt-in PDF cache.
// Never proxy account traffic, APIs, range requests, POST or other Pages apps.
const scope=self.registration.scope;
const absolute=path=>new URL(path,scope).href;
const prefix='pure-practice:shell:'+scope+':';
const shell=prefix+'15';
const home=absolute('index.html');
const files=['index.html','offline.html','local-surface.js?v=13','offline.js?v=1','pp-shell.css?v=3','offline.css?v=1','pwa.js?v=1','manifest.webmanifest?v=3','pure-180.png?v=3','pure-192.png?v=3'];
const resources=new Set(files.map(absolute));
const reader=new Set(['continuous-pdf.js?v=5','assets/pdfjs/pdf.mjs','assets/pdfjs/pdf.worker.mjs'].map(absolute));
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(shell);
    const reload=path=>new Request(absolute(path),{cache:'reload',credentials:'omit'});
    // Save the self-contained public page first. Optional book assets must
    // not hold up an offline launch or expose private API responses.
    await c.add(reload('index.html'));
    await c.addAll(files.slice(1).map(reload));
    await self.skipWaiting();
  })());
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
  if(navigate && (u.pathname===new URL(scope).pathname || u.pathname===new URL(home).pathname)){
    // A clean URL is the only cache key. Never cache a query, credential or
    // private response. The hero can paint even on a stalled connection.
    const cached=caches.open(shell).then(c=>c.match(home));
    e.respondWith(cached.then(hit=>hit||fetch(r)));
    // The browser checks the worker on navigation. Each new release updates
    // this shell atomically along with its companion offline shelf.
    return;
  }
  if(resources.has(r.url)){
    e.respondWith(caches.open(shell).then(async c=>await c.match(r.url)||fetch(r)));
    return;
  }
  // Unsupported offline destinations retain the public bookshelf fallback.
  e.respondWith(fetch(r).catch(async()=>{
    const bucket=await caches.open(reader.has(r.url)?'pure-practice:reader:'+scope+':1':shell);
    return await bucket.match(navigate?absolute('offline.html'):r.url)||Response.error();
  }));
});
