// Lưu sẵn giao diện để mở nhanh. Mỗi bản một kho riêng, không bao giờ trộn hai bản.
const CACHE = 'kk-__HASH__';
const CORE = __CORE__;
addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE.map(path => new Request(path, { cache: 'reload' }))))));
addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('kk-') && name !== CACHE) await caches.delete(name);
  await clients.claim();
})()));
addEventListener('message', event => { if (event.data === 'dung-ngay') skipWaiting(); });
addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin') || url.pathname === '/web.json') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? '/' : request;
    const saved = await cache.match(key, { ignoreSearch: true });
    if (saved) return saved;
    const response = await fetch(request);
    if (response.ok && request.mode !== 'navigate') cache.put(request, response.clone());
    return response;
  })());
});
