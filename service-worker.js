const CACHE="khel-khoj-shell-v17";
const FILES=["./","./index.html?mode=play&v=17","./index.html?mode=write&v=17","./index.html?mode=draw&v=17","./manifest.webmanifest","./interface/styles.css?v=17","./core/main.js?v=17","./core/experience-manager.js","./core/lifecycle.js","./core/input-manager.js","./core/storage.js","./core/offline.js","./experiences/game-01/experience.js?v=17","./experiences/game-01/manifest.json"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match("./index.html?mode=play&v=17"))));
});