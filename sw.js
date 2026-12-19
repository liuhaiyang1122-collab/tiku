/* SECTION: service-worker
   离线缓存 v24
   关键改动：页面/清单走「网络优先」，保证每次更新后联网打开就是最新版；
   只有断网时才回退到缓存，图标等静态资源继续用「缓存优先」。 */
var CACHE_VER = 'stq-offline-v24';
var BASE = new URL('./', self.location).pathname;
var STATIC = [
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE_VER)
      .then(function (c) { return c.addAll(STATIC.map(function (p) { return new URL(p, self.location); })); })
      .catch(function () { /* 图标缺失不阻塞安装 */ })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_VER; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isPageReq(url, req) {
  if (req.mode === 'navigate') return true;
  var p = url.pathname;
  return p === BASE || p.endsWith('/') || p.endsWith('.html') || p.endsWith('.webmanifest');
}

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var cacheP = caches.open(CACHE_VER);

  if (isPageReq(url, req)) {
    ev.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          cacheP.then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true })
          .then(function (hit) {
            if (hit) return hit;
            return caches.match(new URL('./index.html', self.location), { ignoreSearch: true })
              .then(function (fallback) { return fallback || Response.error(); });
          });
      })
    );
    return;
  }

  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          cacheP.then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return Response.error(); });
    })
  );
});
