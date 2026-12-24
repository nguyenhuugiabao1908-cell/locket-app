// Báo chụp chung ra màn hình khóa: phần của trình duyệt. Giao diện ở www/js/bell.js, máy chủ ở web/push.js, nơi hiện thông báo là sw.js.
import { shelf } from './store.js';
import { apple } from './native.js';

const OWNER = 'bao.owner', SENT = 'bao.sent', FRESH = 20 * 3600_000;
const read = key => { try { return localStorage.getItem(key) || ''; } catch (_) { return ''; } };
const write = (key, value) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch (_) { /* không nhớ được thì lần sau hỏi lại */ } };
const names = shelf('bao'); // tên bạn bè để gọi trong thông báo: chỉ nằm trên máy này, máy chủ không biết tên
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const toBytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const toText = data => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function ask(act, token, data = {}) {
  const response = await fetch(`/api/push/${act}`, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(reply.error || 'Máy chủ không phản hồi. Thử lại sau nhé.');
  return reply;
}
const manager = async () => (await navigator.serviceWorker.getRegistration())?.pushManager;
/** Địa chỉ nhận thông báo của máy này, hoặc null khi chưa bật. */
const current = async () => { try { return await (await manager())?.getSubscription() || null; } catch (_) { return null; } };
const addressOf = found => ({ endpoint: found.endpoint, p256dh: toText(found.getKey('p256dh')), auth: toText(found.getKey('auth')) });

async function join(uid, token) {
  const { key } = await ask('key', token);
  await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => setTimeout(() => reject(new Error('Trang chưa tải xong. Đóng hẳn rồi mở lại giúp mình nhé.')), 25_000))]);
  const place = await manager();
  let found = await place.getSubscription();
  if (found && toText(found.options.applicationServerKey || []) !== key) { await found.unsubscribe(); found = null; } // khóa của trang đã đổi
  found ??= await place.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  await ask('on', token, addressOf(found));
  write(OWNER, uid);
  write(SENT, String(Date.now()));
}
async function leave() {
  write(OWNER, '');
  write(SENT, '');
  await Promise.allSettled([current().then(found => found?.unsubscribe()), names.remove('ten')]);
}

export const bell = {
  /** on: đang báo cho tài khoản này;  off: bật được;  denied: máy đang chặn;  install: iPhone phải thêm vào màn hình chính trước;  old: iOS cũ;  none: trình duyệt không có. */
  async bellState({ uid }) {
    if (!able()) return { state: !apple ? 'none' : installed() ? 'old' : 'install' };
    if (Notification.permission === 'denied') return { state: 'denied' };
    return { state: read(OWNER) === uid && Notification.permission === 'granted' && await current() ? 'on' : 'off' };
  },
  /** token() lấy phiên đăng nhập. Safari chỉ cho hỏi quyền ngay trong cú chạm, nên hỏi trước rồi mới làm việc khác. */
  async bellOn({ uid, token }) {
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') return { state: answer === 'denied' ? 'denied' : 'off' };
    try { await join(uid, token); } catch (error) {
      if (error.name === 'NotAllowedError') return { state: 'denied' };
      throw error.name === 'AbortError' ? new Error('Trình duyệt chưa nối được với nơi phát thông báo. Thử lại sau nhé.') : error;
    }
    return { state: 'on' };
  },
  async bellOff({ token }) {
    const found = await current();
    if (found && read(OWNER)) await ask('off', token, { endpoint: found.endpoint }).catch(() => {}); // không báo được cho máy chủ thì địa chỉ này cũng hết dùng được ngay bên dưới
    await leave();
    return { state: 'off' };
  },
  async bellTry({ token }) {
    const found = await current();
    if (!found) throw new Error('Máy này chưa bật thông báo.');
    await ask('try', token, addressOf(found));
  },
  /** Mỗi lần vào app: mỗi ngày báo lại với máy chủ một lần để khỏi bị quên. Máy đã đổi sang tài khoản khác thì thôi nhận cho tài khoản cũ. */
  async bellKeep({ uid, token }) {
    const owner = read(OWNER);
    if (!owner || !able()) return;
    if (owner !== uid || Notification.permission !== 'granted') return leave();
    if (Date.now() - Number(read(SENT)) > FRESH || !await current()) await join(uid, token);
  },
  async bellNames({ uid, list }) { if (read(OWNER) === uid) await names.put({ id: 'ten', list }); },
  bellGuide() { document.querySelector('[data-install]')?.click(); },
  /** heard({ fresh }): có tin vừa tới;  heard({ open: mã }): người dùng vừa chạm vào thông báo. */
  bellWatch(heard) {
    navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data?.bao) heard({ fresh: true }); if (data?.mo) heard({ open: data.mo }); });
  },
};

/** Mở app ra là thấy rồi, nên dọn thông báo cũ và con số trên biểu tượng. */
async function tidy() {
  if (document.hidden || !able()) return;
  try {
    navigator.clearAppBadge?.().catch(() => {});
    for (const note of await (await navigator.serviceWorker.getRegistration())?.getNotifications() || []) note.close();
  } catch (_) { /* máy không cho thì thôi */ }
}
document.addEventListener('visibilitychange', tidy);
tidy();
