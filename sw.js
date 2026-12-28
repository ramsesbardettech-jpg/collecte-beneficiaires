var CACHE = "ramscod-collecte-v2";
var FICHIERS = ["./", "./index.html", "./manifest.webmanifest"];

self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(FICHIERS); }).then(function(){ self.skipWaiting(); }));
});

self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(cles){
    return Promise.all(cles.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ self.clients.claim(); }));
});

self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(function(repondu){
      if(repondu) return repondu;
      return fetch(e.request).then(function(r){
        var copie = r.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copie); });
        return r;
      }).catch(function(){
        return caches.match("./index.html");
      });
    })
  );
});
