const CACHE_NAME = "sakina-prayer-pwa-1.0.45";
const APP_SHELL = ["./","./index.html","./style.css","./app.js","./adhkar-data.js","./locations-data.js","./update-check.js","./native-alarm.js","./floating-dhikr.js","./adhkar-bubble.js","./wird.js","./version.js","./fonts/UthmanicHafs-v-3.0.ttf","./fonts/UthmanicWarsh-v-3.0-dots.ttf","./data/quran-hafs-rasm_uthmani-rasm_imlai.json","./data/quran-hafs-divisions.json","./data/quran-warsh-rasm_uthmani.json","./data/quran-warsh-divisions.json","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET" || url.origin!==self.location.origin || url.searchParams.has("nc"))return;
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match("./index.html"))));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if("focus" in client)return client.focus();}
    return self.clients.openWindow("./");
  }));
});
