// Màn "Trang đã bị khóa" của bản web.
let shown = false;
export function showLock({ locked = true, message = '' } = {}) {
  let screen = document.getElementById('webLock');
  if (!locked) { if (shown) location.reload(); return; }
  shown = true;
  for (const media of document.querySelectorAll('video')) media.srcObject?.getTracks().forEach(track => track.stop());
  if (!screen) {
    screen = document.createElement('section');
    screen.id = 'webLock';
    const picture = Object.assign(document.createElement('img'), { src: 'img/nd/mua.webp', alt: '' });
    const again = Object.assign(document.createElement('button'), { className: 'primary', textContent: 'Kiểm tra lại', onclick: check });
    screen.append(picture, Object.assign(document.createElement('h2'), { textContent: 'Trang đã bị khóa' }), document.createElement('p'), again);
    document.body.append(screen);
  }
  screen.querySelector('p').textContent = message || 'Chủ trang đã tạm ngừng chia sẻ trang này.';
}
async function check() {
  try {
    const response = await fetch('/api/status', { cache: 'no-store' });
    if (response.ok) showLock(await response.json());
  } catch (_) { /* mất mạng thì giữ nguyên */ }
}
export function watchLock() {
  check();
  setInterval(() => { if (!document.hidden) check(); }, 120_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
