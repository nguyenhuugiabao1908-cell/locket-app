// Lưu sẵn giao diện để mở nhanh. Mỗi bản một kho riêng, không bao giờ trộn hai bản.
const CACHE = 'kk-__HASH__';
const CORE = __CORE__;
addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE.map(path => new Request(path, { cache: 'reload' }))))));
addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('kk-') && name !== CACHE) await caches.delete(name);
  await clients.claim();
})()));
addEventListener('message', event => { if (event.data === 'dung-ngay') skipWaiting(); });

/* ---------- Báo chụp chung ra màn hình khóa ---------- */
/** Tên bạn bè mà trang đã cất trên máy này. Tin từ máy chủ chỉ có mã người gửi. */
const friends = () => new Promise(resolve => {
  const open = indexedDB.open('bao', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('bao', { keyPath: 'id' });
  open.onerror = () => resolve({});
  open.onsuccess = () => {
    const db = open.result, found = db.transaction('bao').objectStore('bao').get('ten');
    found.onsuccess = () => { db.close(); resolve(found.result?.list || {}); };
    found.onerror = () => { db.close(); resolve({}); };
  };
});
const pages = async () => (await clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(page => new URL(page.url).pathname === '/');
addEventListener('push', event => event.waitUntil((async () => {
  let news = {};
  try { news = event.data.json(); } catch (_) { /* tin lạ thì vẫn phải hiện một thông báo, nếu không iPhone sẽ tắt quyền của trang */ }
  const name = (await friends().catch(() => ({})))[news.uid];
  const [title, body] = {
    moi: [`${name || 'Có người'} mời bạn chụp chung 📸`, 'Chạm để xem ảnh và chụp phần của bạn.'],
    xong: [`${name || 'Bạn ấy'} chụp xong rồi! 💖`, 'Chạm để xem tấm ảnh chung của hai bạn.'],
    thu: ['Đã bật báo chụp chung 💌', 'Có ai mời bạn chụp chung là mình báo ở đây.'],
  }[news.kind] || ['Khoảnh Khắc', 'Có tin mới về chụp chung.'];
  await registration.showNotification(title, { body, icon: '/icons/192.png', badge: '/icons/bao.png', tag: news.id || 'bao', data: { id: news.id || '' } });
  navigator.setAppBadge?.((await registration.getNotifications()).length || 1).catch(() => {});
  for (const page of await pages()) page.postMessage({ bao: news.kind || 'la' });
})()));
addEventListener('notificationclick', event => {
  event.notification.close();
  const id = event.notification.data?.id || '';
  event.waitUntil((async () => {
    const [page] = await pages();
    if (!page) return clients.openWindow(id ? `/?moi=${id}` : '/');
    await page.focus().catch(() => {});
    if (id) page.postMessage({ mo: id });
  })());
});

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
