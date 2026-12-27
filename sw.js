const version='codeatlas-v2.0.0';
const urls=['./','./index.html','./style.css','./mark.svg','./app.webmanifest','./data/cover.svg','./data/packetforge.json',
  './vendor/acorn.mjs',...['analysis','app','city','icons','intelligence','motion','performance','replay','repository','studio','views','worker'].map(name=>'./src/'+name+'.mjs')];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(c=>c.addAll(urls.map(u=>new Request(new URL(u,self.location),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('codeatlas-v')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()));
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
  e.respondWith(caches.open(version).then(async cache=>await cache.match(e.request,{ignoreSearch:true})||fetch(e.request)));
});
