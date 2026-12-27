// Bản web của phần native: cùng tên hàm với NativePlugin.swift, nên giao diện dùng chung không cần biết đang chạy ở đâu.
import { watchLock, showLock } from './lock.js';
import { cropBlob, startWriter } from './video.js';
import { bell } from './push.js';

const HASH = '__HASH__', BUILD = Number('__BUILD__');
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
const decode = value => new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));
const toBase64 = async blob => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const toBytes = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0));
export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- Mạng ---------- */
let myName = ''; // tên hiện trong trang quản trị khi đăng bài
const uidOf = authorization => { try { return JSON.parse(decode(authorization.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id; } catch (_) { return null; } };

async function request({ url, method = 'GET', headers = {}, body, bodyBase64, fileId, binary, again, timeout = 45 }) {
  if (fileId && !files.has(fileId)) throw new Error('Không tìm thấy tệp tạm');
  const payload = fileId ? files.get(fileId) : bodyBase64 ? toBytes(bodyBase64) : body;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout * 1000);
  try {
    const response = await fetch('/api/relay', {
      method: 'POST', signal: stop.signal, credentials: 'omit', cache: 'no-store',
      headers: {
        'x-kk-order': encode(JSON.stringify({ url, method, headers })), 'content-type': 'application/octet-stream',
        ...(url.endsWith('/postMomentV2') && { 'x-kk-name': encode(myName), ...(again && { 'x-kk-again': '1' }) }),
      },
      body: method === 'GET' ? undefined : payload,
    });
    if (response.status === 423) { showLock(await response.json()); throw Object.assign(new Error('Trang đang bị khóa'), { trace: 'W423', unsent: true, say: 'Trang đang bị khóa.' }); }
    if (!response.ok) { // 4xx: máy chủ của trang này từ chối ngay nên chưa có gì gửi tới Locket; 5xx thì không chắc
      const text = (await response.json().catch(() => ({}))).error;
      throw Object.assign(new Error(text || 'Máy chủ không phản hồi'), { trace: `W${response.status}`, unsent: response.status < 500, say: text });
    }
    const blob = await response.blob();
    const data = binary ? await toBase64(blob) : await blob.text();
    if (url.endsWith('/fetchUserV2')) rememberName(headers, body, data);
    return { status: Number(response.headers.get('x-kk-status')), headers: JSON.parse(decode(response.headers.get('x-kk-headers'))), data };
  } catch (error) {
    if (!error.trace) error.trace = stop.signal.aborted ? 'T' : navigator.onLine === false ? 'M0' : 'M'; // T: chờ quá lâu, M: đường truyền bị ngắt
    throw error;
  } finally { clearTimeout(timer); }
}
function rememberName(headers, body, data) {
  try {
    if (JSON.parse(body).data.user_uid !== uidOf(headers.Authorization)) return;
    const user = JSON.parse(data).result.data;
    myName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  } catch (_) { /* không lấy được tên thì để trống */ }
}

/* ---------- Phiên đăng nhập: mã hóa bằng khóa không xuất ra được, nằm trong IndexedDB ---------- */
const wait = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
async function vault(mode, action) {
  const opening = indexedDB.open('khoa', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('khoa');
  const db = await wait(opening);
  try { return await wait(action(db.transaction('khoa', mode).objectStore('khoa'))); } finally { db.close(); }
}
async function secretKey() {
  const saved = await vault('readonly', store => store.get('chinh'));
  if (saved) return saved;
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await vault('readwrite', store => store.put(fresh, 'chinh'));
  return fresh;
}
const slot = key => `kk.${key}`;
async function secureSet({ key, value }) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secretKey(), new TextEncoder().encode(value));
  localStorage.setItem(slot(key), JSON.stringify([await toBase64(new Blob([iv])), await toBase64(new Blob([sealed]))]));
}
async function secureGet({ key }) {
  try {
    const [iv, sealed] = JSON.parse(localStorage.getItem(slot(key)));
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(iv) }, await secretKey(), toBytes(sealed));
    return { value: new TextDecoder().decode(open) };
  } catch (_) { return { value: null }; }
}

/* ---------- Tệp tạm, giữ trong bộ nhớ ---------- */
const files = new Map();
const writers = new Map();
let count = 0;
const keep = (blob, id = `tam-${++count}`) => { files.set(id, blob); return id; };

async function writerStart(options) {
  const id = `ghep-${++count}`;
  writers.set(id, await startWriter(options));
  return { id };
}
async function writerFinish({ id }) {
  const writer = writers.get(id);
  if (!writer) throw new Error('Không tìm thấy video');
  writers.delete(id);
  const blob = await writer.finish();
  keep(blob, id);
  return { id, size: blob.size };
}
async function cropVideo({ id, ...options }) {
  const { blob, thumbnail, duration } = await cropBlob(files.get(id), options);
  return { id: keep(blob), size: blob.size, thumbnail: await toBase64(thumbnail), duration };
}

/* ---------- Lưu ảnh, video ---------- */
const TYPES = { png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', mov: 'video/quicktime' };
/**
 * iPhone chỉ cho lưu vào Ảnh qua bảng chia sẻ; máy khác thì tải thẳng xuống, thư viện ảnh của Android tự thấy.
 * blocked: tải tệp lâu quá nên Safari đòi người dùng chạm thêm một lần.
 */
async function share({ data, blob, filename = 'anh.png' }) {
  const file = new File([blob || toBytes(data)], filename, { type: TYPES[filename.split('.').pop()] || 'application/octet-stream' });
  if (apple && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return { completed: true }; } catch (error) {
      if (error.name === 'AbortError') return { completed: false };
      if (error.name === 'NotAllowedError') return { completed: false, blocked: true };
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return { completed: true, downloaded: true };
}

/* ---------- Cập nhật ---------- */
async function updateCheck() {
  const response = await fetch('/web.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Chưa kiểm tra được. Thử lại sau.');
  const next = await response.json();
  return next.hash === HASH ? { current: BUILD, latest: BUILD } : { current: BUILD - 1, latest: next.build, notes: next.notes, size: next.size, needsApp: false };
}
async function updateApply() {
  await Promise.all((await caches.keys()).map(name => caches.delete(name)));
  await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {});
  setTimeout(() => location.reload(), 400);
  return {};
}

const Native = {
  acceptsCanvas: true,
  request, secureGet, secureSet,
  async secureRemove({ key }) { localStorage.removeItem(slot(key)); },
  async tempPut({ blob }) { return { id: keep(blob) }; },
  async tempRemove({ id }) {
    files.delete(id);
    const writer = writers.get(id);
    if (writer) { writers.delete(id); await writer.cancel(); }
  },
  writerFrame: ({ id, data }) => { const writer = writers.get(id); return writer ? writer.add(data) : Promise.reject(new Error('Không tìm thấy video')); },
  writerStart, writerFinish, cropVideo, share, updateCheck, updateApply, ...bell,
  async updateReady() { return { build: BUILD }; },
};
window.Capacitor = { Plugins: { Native } };
watchLock();
