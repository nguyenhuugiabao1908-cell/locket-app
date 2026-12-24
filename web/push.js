// Báo lời mời chụp chung ra màn hình khóa (Web Push). Chỉ bản web dùng được, và chỉ với máy mà người dùng tự bật.
// Máy chủ giữ địa chỉ nhận thông báo do trình duyệt cấp và mã tài khoản đã bật: tắt hay đăng xuất là xóa, 90 ngày không mở web cũng xóa.
// Nội dung gửi đi được khóa cho riêng máy đó mở (RFC 8291), bên trong chỉ có mã lời mời và mã người gửi, không có tên hay ảnh.
import { caller } from './owner.js';

const HOUR = 3600_000;
/** Nơi phát thông báo của Apple, Google, Mozilla, Microsoft. Ngoài danh sách này thì từ chối, để không ai mượn máy chủ gọi đi chỗ khác. */
const TOWERS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', namedCurve: 'P-256' };

const bytes = text => new TextEncoder().encode(text);
const unpack = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pack = data => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function join(...parts) {
  const whole = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) { whole.set(part, at); at += part.length; }
  return whole;
}

/* ---------- Khóa nội dung ---------- */
async function stretch(salt, secret, info, size) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, size * 8));
}
/** Khóa một đoạn chữ cho đúng một máy mở được. pair, salt chỉ truyền vào khi thử với ví dụ có sẵn. */
export async function seal(text, { p256dh, auth }, { pair, salt = crypto.getRandomValues(new Uint8Array(16)) } = {}) {
  pair ??= await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const theirs = unpack(p256dh), mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, CURVE, false, []) }, pair.privateKey, 256);
  const root = await stretch(unpack(auth), shared, join(bytes('WebPush: info\0'), theirs, mine), 32);
  const key = await stretch(salt, root, bytes('Content-Encoding: aes128gcm\0'), 16), nonce = await stretch(salt, root, bytes('Content-Encoding: nonce\0'), 12);
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), join(bytes(text), [2]));
  return join(salt, [0, 0, 16, 0, mine.length], mine, new Uint8Array(box));
}

/* ---------- Gửi ---------- */
/** Cặp khóa để các nơi phát thông báo biết tin là của trang này. */
export async function newKeys() {
  const pair = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']);
  return { open: pack(await crypto.subtle.exportKey('raw', pair.publicKey)), secret: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}
async function ticket(endpoint, { open, secret }, site) {
  const text = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site }].map(part => pack(bytes(JSON.stringify(part)))).join('.');
  const mark = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', secret, SIGN, false, ['sign']), bytes(text));
  return `vapid t=${text}.${pack(mark)}, k=${open}`;
}
async function send(phone, news, keys, site, env) {
  const { host, pathname, search } = new URL(phone.endpoint);
  const { status } = await fetch(env.TEST_PUSH ? `${env.TEST_PUSH}/${host}${pathname}${search}` : phone.endpoint, {
    method: 'POST', redirect: 'manual', body: await seal(JSON.stringify(news), phone),
    headers: { authorization: await ticket(phone.endpoint, keys, site), ttl: '86400', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ...(news.id && { topic: news.id }) }, // cùng một lời mời thì tin sau thay tin trước
  });
  return status;
}
/** Báo cho mọi máy đã bật của một người. Địa chỉ nào không còn thì bỏ luôn. Trả về kết quả từng máy. only: chỉ một máy này. */
export async function notify(env, site, uid, news, only = '') {
  const rooms = env.DUO.get(env.DUO.idFromName('main')), { list, keys } = await rooms.phones(uid), phones = list.filter(({ endpoint }) => !only || endpoint === only);
  const results = await Promise.all(phones.map(phone => send(phone, news, keys, site, env).catch(() => 0)));
  const gone = phones.filter((_, i) => results[i] === 404 || results[i] === 410).map(({ endpoint }) => endpoint);
  if (gone.length) await rooms.lose(gone);
  return results;
}

/* ---------- Bật và tắt ---------- */
function phoneOf(data) {
  const { endpoint = '', p256dh = '', auth = '' } = data || {};
  try {
    const url = new URL(endpoint), key = unpack(p256dh);
    if (url.protocol !== 'https:' || url.port || url.username || !TOWERS.test(url.hostname) || endpoint.length > 1000) return null;
    return key.length === 65 && key[0] === 4 && unpack(auth).length === 16 ? { endpoint, p256dh, auth } : null;
  } catch (_) { return null; }
}
/** /api/push/key: khóa công khai;  /api/push/on: bật cho một máy;  /api/push/off: tắt;  /api/push/try: gửi thử một tin tới chính máy đó. */
export async function push(request, env, url, helpers) {
  const { json, fail, tooMany } = helpers, act = url.pathname.slice('/api/push/'.length);
  if (request.method !== 'POST' || !['key', 'on', 'off', 'try'].includes(act)) return fail('Không có mục này.', 404);
  if (tooMany(`push:${request.headers.get('cf-connecting-ip') || 'local'}`, 60, 60_000)) return fail('Quá nhiều yêu cầu, chờ một phút nhé.', 429);
  const me = await caller(request, env, helpers);
  if (me instanceof Response) return me;
  const rooms = env.DUO.get(env.DUO.idFromName('main'));
  if (act === 'key') return json({ key: await rooms.key() });
  const text = await request.text(), data = text.length < 3000 ? (() => { try { return JSON.parse(text); } catch (_) { return null; } })() : null;
  if (act === 'off') { await rooms.hush(me.uid, String(data?.endpoint || '')); return json({ ok: true }); }
  const phone = phoneOf(data);
  if (!phone) return fail('Trình duyệt này chưa nhận được thông báo từ trang.', 400);
  if (tooMany(`push-${act}:${me.uid}`, act === 'try' ? 10 : 30, HOUR)) return fail('Bạn thử hơi nhiều rồi, nghỉ một lát nhé.', 429);
  if (act === 'on') { await rooms.bell(me.uid, phone); return json({ ok: true }); }
  const [status = 0] = await notify(env, url.origin, me.uid, { kind: 'thu' }, phone.endpoint);
  return status >= 200 && status < 300 ? json({ ok: true }) : fail(`Chưa gửi được thông báo thử (P${status}).`, 502);
}
