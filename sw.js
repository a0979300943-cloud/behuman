/* behuman service worker：让专注在断网时也能开始和结束 */
const VERSION = 'bh-v2.59';

/* 预缓存不带 ?v= 的原始地址；页面请求带版本号时再单独缓存 */
const CORE = [
  './',
  'index.html',
  'css/style.css',
  'js/story.js',
  'js/articles.js',
  'js/app.js',
  'assets/avatar.svg',
  'assets/menubg.svg',
  'assets/scene1.svg',
  'assets/scene2.svg',
  'assets/scene3.svg',
  'assets/scene4.svg',
  'assets/scene5.svg',
  'assets/scene6.svg',
  'assets/rest-room.svg',
  'assets/rest-room-mobile.svg',
  'manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('bh-') && key !== VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // 页面导航：先走网络，失败时回退到缓存的入口页
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put('index.html', copy));
          return res;
        })
        .catch(() => caches.match('index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // 带 ?v= 的资源：网络优先，保证发布后立刻拿到新文件；断网再退回旧缓存
  if (url.searchParams.has('v')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(req, { ignoreSearch: true })))
    );
    return;
  }

  // 其他静态资源：缓存优先，后台更新
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
