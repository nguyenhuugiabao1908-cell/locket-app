// Máy chủ của bản web: chuyển tiếp yêu cầu tới Locket, ghi ai đã đăng, khóa web, trang quản trị.
// Mật khẩu, token, ảnh, video, caption và tin nhắn chỉ đi qua, không được lưu hay ghi ra nhật ký.
// Riêng ảnh Chụp chung phải nằm tạm ở đây để hai người đưa cho nhau, xem duo.js; ai bật báo ra màn hình khóa thì giữ thêm địa chỉ nhận thông báo, xem push.js.
import { DurableObject } from 'cloudflare:workers';
import { duo } from './duo.js';
import { find } from './find.js';
import { push } from './push.js';
export { Duo } from './duo.js';

const FIRESTORE = '/v1/projects/locket-4252a/databases/(default)/documents/';
/** Danh sách bài mà một tài khoản được xem: đọc theo trang (GET) hoặc truy vấn có lọc (POST). Ảnh và video thì trình duyệt tải thẳng, không qua đây. */
const HISTORY = /^\/v1\/projects\/locket-4252a\/databases\/locket\/documents\/history\/[\w-]{1,128}(\/entries|:runQuery)$/;
/** Đếm số tin nhắn trong một cuộc trò chuyện: Firestore chỉ trả về con số. */
const COUNT = /^\/v1\/projects\/locket-4252a\/databases\/\(default\)\/documents\/conversations\/[\w-]{1,128}:runAggregationQuery$/;
/** Chỉ những địa chỉ app cần. Ngoài danh sách này thì từ chối, để không ai mượn máy chủ làm việc khác. */
const ROUTES = {
  'identitytoolkit.googleapis.com': { methods: ['POST'], path: /^\/v1\/accounts:(signInWithPassword|lookup)$/ },
  'securetoken.googleapis.com': { methods: ['POST'], path: /^\/v1\/token$/ },
  'api.locketcamera.com': { methods: ['POST'], path: /^\/(fetchUserV2|postMomentV2|sendChatMessageV2|markAsRead|deleteChatMessage|sendChatMessageReaction|removeChatMessageReaction|getLatestMomentV2|markMomentAsViewed|deleteMomentV2|reactToMoment|getMomentViews|acceptFriendRequest|deleteFriendRequest|removeFriend|sendFriendRequest|fetchUserForInviteToken)$/ },
  'firestore.googleapis.com': { methods: ['GET', 'POST'], path: { test: (path, method) => (method === 'POST' ? HISTORY.exec(path)?.[1] === ':runQuery' || COUNT.test(decodeURIComponent(path)) : HISTORY.exec(path)?.[1] === '/entries' || decodeURIComponent(path).startsWith(FIRESTORE)) } },
  'firebasestorage.googleapis.com': { methods: ['GET', 'POST', 'PUT'], path: /^\/v0\/b\/locket-(img|video)\/o(\/|$)/ },
};
const SEND = new Set(['authorization', 'content-type', 'accept', 'user-agent', 'x-ios-bundle-identifier', 'x-goog-upload-protocol', 'x-goog-upload-command',
  'x-goog-upload-offset', 'x-goog-upload-content-type', 'x-goog-upload-content-length', 'x-firebase-storage-version', 'x-firebase-gmpid',
  'x-firebase-appcheck', 'firebase-instance-id-token']);
const RECEIVE = ['content-type', 'x-goog-upload-url', 'x-goog-upload-status'];
const MAX_BODY = 8 * 1024 * 1024;
const LOCK_FILE = 'https://raw.githubusercontent.com/nguyenhuugiabao1908-cell/locket-app/main/khoa-app.json';
const HOUR = 3600_000;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const fail = (message, status) => json({ error: message }, status);
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
const decode = value => new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));
const book = env => env.BOOK.get(env.BOOK.idFromName('main'));

/* ---------- Giới hạn tần suất, tính theo từng máy đang phục vụ ---------- */
const visits = new Map();
function tooMany(key, limit, span) {
  const now = Date.now();
  if (visits.size > 5000) for (const [name, entry] of visits) if (entry.until < now) visits.delete(name);
  let entry = visits.get(key);
  if (!entry || entry.until < now) visits.set(key, entry = { count: 0, until: now + span });
  return ++entry.count > limit;
}

/* ---------- Khóa cả trang (nút trong trang quản trị, hoặc workflow "Khóa hoặc mở app") và chặn từng tài khoản ---------- */
const OPEN = { locked: false, message: '' };
let known = { at: 0, lock: OPEN, mails: new Set(), uids: new Set() };
async function gate(env) {
  if (Date.now() - known.at < 30_000) return known;
  const [own, shared] = await Promise.all([
    book(env).gate().catch(() => ({ lock: known.lock, mails: known.mails, uids: known.uids })),
    fetch(env.TEST_LOCK_FILE || LOCK_FILE, { cf: { cacheTtl: 60 } }).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  const lock = own.lock.locked ? own.lock : shared.khoa === true ? { locked: true, message: String(shared.loiNhan || '') } : OPEN;
  known = { at: Date.now(), lock, mails: new Set(own.mails), uids: new Set(own.uids) };
  return known;
}
/** Gmail coi b.a.o+x@gmail.com và bao@gmail.com là một hòm thư, nên so theo dạng đã gộp. */
function mailKey(email) {
  const [name, host = ''] = String(email || '').trim().toLowerCase().split('@');
  if (!name || !host) return '';
  return /^(gmail|googlemail)\.com$/.test(host) ? `${name.split('+')[0].replaceAll('.', '')}@gmail.com` : `${name}@${host}`;
}
const readJson = text => { try { return JSON.parse(text) || {}; } catch (_) { return {}; } };
/** Trả lời thay Locket cho tài khoản bị chặn: app hiểu là hết phiên nên tự đăng xuất, đăng nhập lại thì báo rõ. */
const refuse = status => new Response(JSON.stringify({ error: { message: 'KK_BLOCKED' } }), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-kk-status': String(status), 'x-kk-headers': encode('{}') } });

/* ---------- Chuyển tiếp ---------- */
/** Người gửi, đọc từ token mà Locket vừa chấp nhận. */
function senderOf(authorization) {
  try {
    const part = authorization.replace(/^Bearer /, '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(decode(part));
    return { uid: String(claims.user_id || claims.sub || '').slice(0, 64), email: hideEmail(claims.email || ''), mail: mailKey(claims.email) };
  } catch (_) { return { uid: '', email: '', mail: '' }; }
}
/** baonguyen@gmail.com -> bao•••@gmail.com */
function hideEmail(email) {
  const [name, host] = String(email).split('@');
  return host ? `${name.slice(0, Math.min(3, Math.ceil(name.length / 2)))}•••@${host.slice(0, 60)}` : '';
}

async function relay(request, env, context) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const { lock, mails, uids } = await gate(env);
  if (lock.locked) return json(lock, 423);

  let order, target;
  try {
    order = JSON.parse(decode(request.headers.get('x-kk-order') || ''));
    target = new URL(order.url);
  } catch (_) { return fail('Yêu cầu không hợp lệ.', 400); }
  const route = target.protocol === 'https:' && !target.port && !target.username && ROUTES[target.hostname];
  if (!route || !route.methods.includes(order.method) || !route.path.test(target.pathname, order.method)) return fail('Địa chỉ không được phép.', 403);
  // Đăng bài tính riêng, để những việc chạy ngầm như đếm tin nhắn không chiếm mất lượt.
  const posting = target.pathname === '/postMomentV2' || target.hostname === 'firebasestorage.googleapis.com';
  if (tooMany(`${posting ? 'dang' : 'all'}:${ip}`, posting ? 240 : 600, 60_000)) return fail('Quá nhiều yêu cầu, chờ một phút nhé.', 429);
  if (target.pathname.endsWith(':signInWithPassword') && tooMany(`login:${ip}`, 20, 10 * 60_000)) return fail('Đăng nhập quá nhiều lần, chờ 10 phút nhé.', 429);

  const headers = new Headers();
  for (const [name, value] of Object.entries(order.headers || {})) if (SEND.has(name.toLowerCase()) && typeof value === 'string') headers.set(name, value);
  let body;
  if (order.method !== 'GET') {
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fail('Tệp quá lớn.', 413);
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY) return fail('Tệp quá lớn.', 413);
  }

  const entering = target.pathname.endsWith(':signInWithPassword'), renewing = target.hostname === 'securetoken.googleapis.com';
  const who = entering ? { uid: '', mail: mailKey(readJson(new TextDecoder().decode(body)).email) } : senderOf(headers.get('authorization') || '');
  /** Chặn theo email hay theo mã tài khoản đều được; biết thêm được cái kia thì ghi lại, để đổi email cũng không lách được. */
  const banned = (uid, mail) => {
    const byMail = mails.has(mail), byUid = uids.has(uid);
    if (uid && mail && byMail !== byUid) context.waitUntil(book(env).learn(uid, mail).then(() => { known.at = 0; }).catch(() => {}));
    return byMail || byUid;
  };
  if (banned(who.uid, who.mail)) return refuse(entering ? 403 : 401);

  const url = env.TEST_UPSTREAM ? `${env.TEST_UPSTREAM}/${target.hostname}${target.pathname}${target.search}` : target.href;
  let upstream;
  try { upstream = await fetch(url, { method: order.method, headers, body, redirect: 'manual' }); } catch (_) { return fail('Không gọi được Locket.', 502); }

  const back = {};
  for (const name of RECEIVE) if (upstream.headers.has(name)) back[name] = upstream.headers.get(name);
  let answer = upstream.body;
  if ((entering || renewing) && uids.size) { // chặn theo mã tài khoản thì lúc này mới biết là ai
    answer = await upstream.text();
    const reply = readJson(answer);
    if (banned(String(reply.localId || reply.user_id || ''), who.mail)) return refuse(403);
  }
  if (target.hostname === 'api.locketcamera.com' && target.pathname === '/postMomentV2') {
    answer = await upstream.text();
    context.waitUntil(book(env).add(postRow(request, headers, body, upstream.status, answer)).catch(() => {}));
  }
  return new Response(answer, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-kk-status': String(upstream.status), 'x-kk-headers': encode(JSON.stringify(back)) } });
}

/** Một dòng nhật ký: ai, lúc nào, ảnh hay video, gửi cho ai, kết quả. Không có caption hay đường dẫn ảnh. */
function postRow(request, headers, body, status, answer) {
  let data = {}, result = {};
  try { data = JSON.parse(new TextDecoder().decode(body)).data || {}; } catch (_) { /* không đọc được thì để trống */ }
  try { result = JSON.parse(answer).result || {}; } catch (_) { /* như trên */ }
  let name = '';
  try { name = decode(request.headers.get('x-kk-name') || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60); } catch (_) { /* không có tên */ }
  const moment = result.data?.canonical_uid || result.data?.id, sender = senderOf(headers.get('authorization') || '');
  return {
    uid: sender.uid, email: sender.email, name, again: request.headers.get('x-kk-again') === '1',
    media: data.video_url ? 'video' : 'image', target: data.sent_to_self_only ? 'self' : data.sent_to_all === false ? 'some' : 'friends',
    outcome: status === 200 && moment ? 'confirmed' : status >= 500 || status === 200 ? 'unknown' : 'rejected',
  };
}

/* ---------- Quản trị ---------- */
const bytes = text => new TextEncoder().encode(text);
async function sign(password, text) {
  const key = await crypto.subtle.importKey('raw', bytes(`khoanh-khac:${password}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
/** So sánh qua chữ ký để thời gian không lộ độ giống nhau. */
async function same(a, b) {
  const [x, y] = await Promise.all([sign('so-sanh', a), sign('so-sanh', b)]);
  let different = 0;
  for (let i = 0; i < x.length; i++) different |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return different === 0;
}
const cookie = (value, age) => `kk_admin=${value}; Path=/api/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function admin(request, env, path) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const password = env.ADMIN_PASSWORD || '';
  if (password.length < 8) return fail('Chưa đặt mật khẩu quản trị. Vào Cloudflare → baobao5 → Settings → Variables and Secrets, thêm Secret tên ADMIN_PASSWORD (ít nhất 8 ký tự).', 503);
  const store = book(env);
  if (path === 'login' && request.method === 'POST') {
    if (!await store.mayTry(ip)) return fail('Sai quá nhiều lần. Chờ 10 phút rồi thử lại.', 429);
    const { password: given = '' } = await request.json().catch(() => ({}));
    if (!await same(String(given), password)) { await store.failed(ip); return fail('Mật khẩu quản trị không đúng.', 403); }
    const until = String(Date.now() + 12 * HOUR);
    return json({ ok: true }, 200, { 'set-cookie': cookie(`${until}.${await sign(password, until)}`, 12 * 3600) });
  }
  const [until, mark] = (request.headers.get('cookie') || '').match(/(?:^|;\s*)kk_admin=(\d+)\.([0-9a-f]{64})/)?.slice(1) || [];
  if (!until || Number(until) < Date.now() || !await same(mark, await sign(password, until))) return fail('Cần đăng nhập quản trị.', 401);

  if (path === 'logout' && request.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  if (path === 'overview' && request.method === 'GET') return json(await store.overview());
  if (path === 'posts' && request.method === 'GET') {
    const query = new URL(request.url).searchParams;
    return json(await store.posts(Number(query.get('before')) || 0, String(query.get('uid') || '')));
  }
  if (path === 'lock' && request.method === 'POST') {
    const { locked, message = '' } = await request.json().catch(() => ({}));
    await store.setLock(locked === true, String(message).slice(0, 200));
    known.at = 0;
    return json(await store.lock());
  }
  if ((path === 'block' || path === 'unblock') && request.method === 'POST') {
    const { email = '', uid = '', id = 0 } = await request.json().catch(() => ({})), text = String(email).trim().slice(0, 120);
    if (path === 'unblock') await store.unblock(Number(id) || 0);
    else if (uid) await store.block({ uid: String(uid).slice(0, 64) });
    else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) await store.block({ mail: mailKey(text), label: text });
    else return fail('Email chưa đúng. Ví dụ: ten@gmail.com', 400);
    known.at = 0;
    return json(await store.overview());
  }
  if (path === 'clear' && request.method === 'POST') { await store.clear(); return json({ ok: true }); }
  return fail('Không có mục này.', 404);
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const helpers = { json, fail, gate, mailKey, tooMany, later: work => context.waitUntil(work) };
    if (/^\/api\/duo(\/|$)/.test(url.pathname)) return duo(request, env, url, helpers);
    if (url.pathname === '/api/find') return find(request, env, url, helpers);
    // Chỉ nhận lời gọi từ chính trang này.
    const origin = request.headers.get('origin');
    const site = request.headers.get('sec-fetch-site');
    if ((origin && origin !== url.origin) || (site && site !== 'same-origin')) return fail('Chỉ dùng được từ trang Khoảnh Khắc.', 403);
    try {
      if (url.pathname === '/api/status') return json((await gate(env)).lock);
      if (url.pathname === '/api/relay' && request.method === 'POST') return await relay(request, env, context);
      if (url.pathname.startsWith('/api/push/')) return await push(request, env, url, helpers);
      if (url.pathname.startsWith('/api/admin/')) return await admin(request, env, url.pathname.slice(11));
    } catch (_) { return fail('Máy chủ gặp lỗi. Thử lại sau.', 500); }
    return fail('Không có mục này.', 404);
  },
};

/** Sổ nhật ký, nằm trong một Durable Object có SQLite. */
export class Book extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, uid TEXT, name TEXT, email TEXT, media TEXT, target TEXT, outcome TEXT);
      CREATE INDEX IF NOT EXISTS posts_uid ON posts (uid, id);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS blocked (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, mail TEXT NOT NULL DEFAULT '', uid TEXT NOT NULL DEFAULT '', label TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '')`);
  }
  get(key, fallback) { const row = this.sql.exec('SELECT value FROM settings WHERE key = ?', key).toArray()[0]; return row ? JSON.parse(row.value) : fallback; }
  set(key, value) { this.sql.exec('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, JSON.stringify(value)); }

  add({ uid, name, email, media, target, outcome, again }) {
    // web tự gửi lại một bài mà Locket chưa nhận: vẫn là một lượt, chỉ cập nhật kết quả
    const before = again && uid && this.sql.exec('SELECT id, outcome FROM posts WHERE uid = ? AND at > ? ORDER BY id DESC LIMIT 1', uid, Date.now() - 5 * 60_000).toArray()[0];
    if (before?.outcome === 'unknown') { this.sql.exec('UPDATE posts SET outcome = ?, at = ? WHERE id = ?', outcome, Date.now(), before.id); return; }
    const { id } = this.sql.exec('INSERT INTO posts (at, uid, name, email, media, target, outcome) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id', Date.now(), uid, name, email, media, target, outcome).one();
    if (id % 200 === 0) this.sql.exec('DELETE FROM posts WHERE id <= ?', id - 10000);
  }
  overview() {
    const people = this.sql.exec(`SELECT uid, COUNT(*) AS posts, SUM(outcome = 'confirmed') AS confirmed, MIN(at) AS first, MAX(at) AS last, MAX(id) AS newest FROM posts GROUP BY uid ORDER BY last DESC LIMIT 500`).toArray()
      .map(({ newest, ...row }) => ({ ...row, ...this.sql.exec('SELECT name, email FROM posts WHERE id = ?', newest).one() }));
    const { total } = this.sql.exec('SELECT COUNT(*) AS total FROM posts').one();
    const { today } = this.sql.exec('SELECT COUNT(*) AS today FROM posts WHERE at >= ?', Math.floor((Date.now() + 7 * HOUR) / (24 * HOUR)) * 24 * HOUR - 7 * HOUR).one(); // ngày theo giờ Việt Nam
    const blocked = this.sql.exec('SELECT id, at, uid, label, name FROM blocked ORDER BY id DESC').toArray(), shut = new Set(blocked.map(row => row.uid).filter(Boolean));
    return { people: people.map(row => ({ ...row, blocked: shut.has(row.uid) })), total, today, lock: this.lock(), blocked: blocked.map(({ uid, ...row }) => row) };
  }
  posts(before, uid) {
    const rows = this.sql.exec(`SELECT * FROM posts WHERE (? = 0 OR id < ?) AND (? = '' OR uid = ?) ORDER BY id DESC LIMIT 51`, before, before, uid, uid).toArray();
    return { rows: rows.slice(0, 50), more: rows.length > 50 };
  }
  clear() { this.sql.exec('DELETE FROM posts'); }
  gate() {
    const rows = this.sql.exec('SELECT mail, uid FROM blocked').toArray();
    return { lock: this.lock(), mails: rows.map(row => row.mail).filter(Boolean), uids: rows.map(row => row.uid).filter(Boolean) };
  }
  block({ mail = '', uid = '', label = '' }) {
    if (this.sql.exec("SELECT id FROM blocked WHERE (mail <> '' AND mail = ?) OR (uid <> '' AND uid = ?)", mail, uid).toArray().length) return;
    const seen = uid ? this.sql.exec('SELECT name, email FROM posts WHERE uid = ? ORDER BY id DESC LIMIT 1', uid).toArray()[0] : null;
    this.sql.exec('INSERT INTO blocked (at, mail, uid, label, name) VALUES (?, ?, ?, ?, ?)', Date.now(), mail, uid, label || seen?.email || '', seen?.name || '');
    this.sql.exec('DELETE FROM blocked WHERE id <= (SELECT MAX(id) FROM blocked) - 1000');
  }
  unblock(id) { this.sql.exec('DELETE FROM blocked WHERE id = ?', id); }
  /** Người bị chặn vừa vào bằng một tài khoản biết được cả email lẫn mã: ghi đủ cả hai. */
  learn(uid, mail) {
    this.sql.exec("UPDATE blocked SET uid = ? WHERE mail = ? AND uid = ''", uid, mail);
    this.sql.exec("UPDATE blocked SET mail = ? WHERE uid = ? AND mail = ''", mail, uid);
    const seen = this.sql.exec('SELECT name FROM posts WHERE uid = ? ORDER BY id DESC LIMIT 1', uid).toArray()[0];
    if (seen?.name) this.sql.exec("UPDATE blocked SET name = ? WHERE uid = ? AND name = ''", seen.name, uid);
  }
  lock() { return this.get('lock', { locked: false, message: '' }); }
  setLock(locked, message) { this.set('lock', { locked, message }); }
  // Đếm riêng từng nơi truy cập, để người khác dò mật khẩu không làm chủ trang bị chặn lây.
  mayTry(ip) {
    this.sql.exec("DELETE FROM settings WHERE key LIKE 'tries:%' AND json_extract(value, '$.until') < ?", Date.now());
    return this.get(`tries:${ip}`, { count: 0 }).count < 5;
  }
  failed(ip) { this.set(`tries:${ip}`, { count: this.get(`tries:${ip}`, { count: 0 }).count + 1, until: Date.now() + 600_000 }); }
}
