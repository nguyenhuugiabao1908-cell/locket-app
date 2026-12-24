// Chụp chung: giữ tạm ảnh của hai người để đưa cho nhau, rồi tự xóa.
// Ảnh bị xóa ngay khi cả hai đã xem tấm ghép, khi từ chối hay hủy, và muộn nhất là 24 giờ sau lúc mời.
import { DurableObject } from 'cloudflare:workers';

const PROJECT = 'locket-4252a';
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const HOUR = 3600_000, DAY = 24 * HOUR;
const MAX_SHOT = 1_500_000;   // một dòng SQLite của Durable Object chứa tối đa 2 MB
const MAX_SIDE = 2200;        // cạnh dài nhất của ảnh, để không ai gửi ảnh khổng lồ làm treo máy người kia
const OPEN_EACH = 5, OPEN_ALL = 300;

/* ---------- Đúng là tài khoản đó ---------- */
const part = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const claimsOf = text => JSON.parse(new TextDecoder().decode(part(text)));

let ring = { until: 0, asked: 0, keys: new Map() };
/**
 * Khóa công khai mà Google dùng để ký phiên đăng nhập. Google đổi khóa thường xuyên nên gặp mã lạ thì tải lại, tối đa mỗi phút một lần.
 * Chưa có khóa thì yêu cầu nào cũng tự tải, kẻo hai yêu cầu tới cùng lúc thì cái sau bị coi là người lạ.
 */
async function keyOf(kid, env) {
  const now = Date.now();
  if (now > ring.until || (!ring.keys.has(kid) && now - ring.asked > 60_000)) {
    const response = await fetch(env.TEST_KEYS || KEYS);
    if (!response.ok) throw new Error('keys');
    const { keys = [] } = await response.json(), fresh = new Map();
    for (const { kid: name, n, e, kty } of keys) if (kty === 'RSA') fresh.set(name, await crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    if (!fresh.size) throw new Error('keys');
    const age = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') || '')?.[1] || 3600);
    ring = { until: now + Math.min(age, 86400) * 1000, asked: now, keys: fresh };
  }
  return ring.keys.get(kid) || null;
}

/**
 * Chủ của phiên đăng nhập: { uid, email }, hoặc { wrong: mã lỗi ngắn }.
 * Khác với phần nhật ký, ở đây phải kiểm tra chữ ký, vì sai một li là đưa ảnh cho người lạ.
 */
export async function ownerOf(authorization, env) {
  const [head, body, mark, more] = String(authorization || '').replace(/^Bearer /, '').split('.');
  if (!head || !body || !mark || more !== undefined) return { wrong: 'T1' };
  let header, claims, signature;
  try { header = claimsOf(head); claims = claimsOf(body); signature = part(mark); } catch (_) { return { wrong: 'T2' }; }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return { wrong: 'T3' };
  const key = await keyOf(header.kid, env);
  if (!key) return { wrong: 'T4' };
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, new TextEncoder().encode(`${head}.${body}`))) return { wrong: 'T5' };
  const now = Date.now() / 1000;
  if (claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}`) return { wrong: 'T6' };
  if (!(claims.exp > now) || !(claims.iat < now + 300)) return { wrong: 'T7' };
  if (typeof claims.sub !== 'string' || !/^[\w-]{1,128}$/.test(claims.sub)) return { wrong: 'T8' };
  return { uid: claims.sub, email: typeof claims.email === 'string' ? claims.email : '' };
}

/* ---------- Ảnh ---------- */
/** [rộng, cao] của ảnh JPEG, hoặc null nếu không phải JPEG. */
export function jpegSize(bytes) {
  if (bytes.length < 16 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return null;
    const mark = bytes[at + 1];
    if (mark === 0xff) { at++; continue; }
    if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return [bytes[at + 7] * 256 + bytes[at + 8], bytes[at + 5] * 256 + bytes[at + 6]];
    if (mark === 0xda || mark === 0xd9) return null;
    at += 2 + (mark >= 0xd0 && mark <= 0xd7 || mark === 0x01 ? 0 : bytes[at + 2] * 256 + bytes[at + 3]);
  }
  return null;
}
/** Đọc nội dung gửi lên, dừng ngay khi quá cỡ để một yêu cầu khổng lồ không chiếm hết bộ nhớ. */
async function bodyOf(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body || []) {
    size += chunk.byteLength;
    if (size > MAX_SHOT) return null;
    chunks.push(chunk);
  }
  const data = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { data.set(chunk, at); at += chunk.byteLength; }
  return data;
}
async function shotFrom(request, fail) {
  const data = Number(request.headers.get('content-length') || 0) > MAX_SHOT ? null : await bodyOf(request);
  if (!data) return fail('Ảnh quá nặng.', 413);
  const size = jpegSize(data);
  if (!size || size.some(side => side < 64 || side > MAX_SIDE)) return fail('Ảnh không hợp lệ.', 400);
  return data.buffer;
}

/* ---------- Lời gọi từ app và web ---------- */
/** App trên iPhone chạy ở địa chỉ riêng này nên là khách khác nguồn; mọi trang web khác đều bị từ chối. */
const APP = 'capacitor://localhost';
const ID = /^[\w-]{22}$/, PERSON = /^[\w-]{1,128}$/;
const GONE = 'Lời mời này không còn nữa: đã xong, đã hủy, hoặc quá 24 giờ.';

export async function duo(request, env, url, { json, fail, gate, mailKey, tooMany }) {
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site'), app = origin === APP;
  if (!app && ((origin && origin !== url.origin) || (site && site !== 'same-origin'))) return fail('Chỉ dùng được từ trang Khoảnh Khắc.', 403);
  const open = app ? { 'access-control-allow-origin': APP, 'vary': 'origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...open, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const response = await answer(request, env, url, { json, fail, gate, mailKey, tooMany }).catch(() => fail('Máy chủ gặp lỗi. Thử lại sau.', 500));
  for (const [name, value] of Object.entries(open)) response.headers.set(name, value);
  return response;
}

async function answer(request, env, url, { json, fail, gate, mailKey, tooMany }) {
  if (tooMany(`duo:${request.headers.get('cf-connecting-ip') || 'local'}`, 300, 60_000)) return fail('Quá nhiều yêu cầu, chờ một phút nhé.', 429);
  const { lock, mails, uids } = await gate(env);
  if (lock.locked) return json(lock, 423);
  let me;
  try { me = await ownerOf(request.headers.get('authorization'), env); } catch (_) { return fail('Chưa kiểm tra được tài khoản. Thử lại sau ít phút nhé.', 503); }
  if (me.wrong) return fail(`Máy chủ chưa nhận ra tài khoản của bạn (${me.wrong}). Đăng xuất rồi đăng nhập lại nhé.`, 401);
  if (uids.has(me.uid) || (me.email && mails.has(mailKey(me.email)))) return fail('Tài khoản này không dùng được ở đây nữa.', 403);

  const rooms = env.DUO.get(env.DUO.idFromName('main')), get = request.method === 'GET', post = request.method === 'POST';
  const [, id = '', act = '', side = ''] = url.pathname.slice('/api/duo'.length).split('/');
  if (!id) {
    if (get) return json({ rooms: await rooms.list(me.uid) });
    if (!post) return fail('Không có mục này.', 404);
    const guest = url.searchParams.get('guest') || '', layout = url.searchParams.get('layout'), style = url.searchParams.get('style') || '', paper = url.searchParams.get('paper') || '';
    if (!PERSON.test(guest) || guest === me.uid || !['a', 'b'].includes(layout) || !/^[a-z]{1,12}$/.test(style) || !/^[a-z]{0,12}$/.test(paper)) return fail('Lời mời không hợp lệ.', 400);
    if (tooMany(`duo-new:${me.uid}`, 30, HOUR)) return fail('Bạn mời hơi nhiều rồi, nghỉ một lát rồi mời tiếp nhé.', 429);
    const shot = await shotFrom(request, fail);
    if (shot instanceof Response) return shot;
    const made = await rooms.open({ host: me.uid, guest, layout, style, paper }, shot);
    return made.full ? fail(made.full === 'me' ? `Bạn đang có ${OPEN_EACH} lời mời chưa xong. Hủy bớt rồi mời tiếp nhé.` : 'Đang có quá nhiều người chụp chung. Lát nữa thử lại nhé.', 409) : json({ room: made });
  }
  if (!ID.test(id)) return fail(GONE, 404);
  if (get && act === 'shot') {
    const data = ['host', 'guest'].includes(side) ? await rooms.shot(id, me.uid, side) : null;
    return data ? new Response(data, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }) : fail(GONE, 404);
  }
  let room = null;
  if (get && !act) room = await rooms.room(id, me.uid);
  else if (post && act === 'accept') room = await rooms.accept(id, me.uid);
  else if (post && act === 'seen') room = await rooms.seen(id, me.uid);
  else if (post && act === 'drop') room = await rooms.drop(id, me.uid);
  else if (post && act === 'shot') {
    const shot = await shotFrom(request, fail);
    if (shot instanceof Response) return shot;
    room = await rooms.finish(id, me.uid, shot);
  } else return fail('Không có mục này.', 404);
  return room ? json({ room }) : fail(GONE, 404);
}

/* ---------- Nơi giữ tạm ---------- */
/** Các lượt chụp chung đang dở. state: invited (mới mời) → accepted (đang chụp) → done (đủ hai ảnh); declined: người kia từ chối. */
export class Duo extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.keep = Number(env.TEST_DAY) || DAY; // chỉ lúc chạy thử mới rút ngắn
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, at INTEGER NOT NULL, host TEXT NOT NULL, guest TEXT NOT NULL, layout TEXT NOT NULL, style TEXT NOT NULL, paper TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT 'invited', host_seen INTEGER NOT NULL DEFAULT 0, guest_seen INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS rooms_host ON rooms (host);
      CREATE INDEX IF NOT EXISTS rooms_guest ON rooms (guest);
      CREATE TABLE IF NOT EXISTS shots (room TEXT NOT NULL, side TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (room, side))`);
  }
  /** Chỉ người mời và người được mời mới thấy; người khác nhận câu trả lời y như lời mời không tồn tại. */
  #find(id, uid) {
    return this.sql.exec('SELECT * FROM rooms WHERE id = ? AND at > ? AND (host = ? OR guest = ?)', id, Date.now() - this.keep, uid, uid).toArray()[0] || null;
  }
  #view(row, uid) {
    if (!row) return null;
    const { id, host, guest, layout, style, paper, state } = row, mine = host === uid ? 'host' : 'guest';
    return { id, host, guest, layout, style, paper, state, mine, at: row.at, until: row.at + this.keep, seen: Boolean(row[`${mine}_seen`]) };
  }
  #erase(id) {
    this.sql.exec('DELETE FROM shots WHERE room = ?', id);
    this.sql.exec('DELETE FROM rooms WHERE id = ?', id);
  }
  async #wake() {
    const { first } = this.sql.exec('SELECT MIN(at) AS first FROM rooms').one();
    if (first) await this.ctx.storage.setAlarm(first + this.keep); else await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    for (const { id } of this.sql.exec('SELECT id FROM rooms WHERE at <= ?', Date.now() - this.keep).toArray()) this.#erase(id);
    await this.#wake();
  }

  list(uid) {
    const rows = this.sql.exec('SELECT * FROM rooms WHERE at > ? AND (host = ? OR guest = ?) ORDER BY at DESC LIMIT 60', Date.now() - this.keep, uid, uid).toArray();
    return rows.filter(row => !(row.state === 'declined' && row.guest === uid)).map(row => this.#view(row, uid)).filter(room => !room.seen);
  }
  room(id, uid) { return this.#view(this.#find(id, uid), uid); }
  async open({ host, guest, layout, style, paper }, shot) {
    // Mời lại đúng người đó khi họ chưa trả lời thì lời mời mới thay lời mời cũ.
    for (const { id } of this.sql.exec("SELECT id FROM rooms WHERE host = ? AND guest = ? AND state IN ('invited', 'declined')", host, guest).toArray()) this.#erase(id);
    const busy = "state IN ('invited', 'accepted')";
    if (this.sql.exec(`SELECT COUNT(*) AS n FROM rooms WHERE host = ? AND ${busy}`, host).one().n >= OPEN_EACH) return { full: 'me' };
    if (this.sql.exec('SELECT COUNT(*) AS n FROM rooms').one().n >= OPEN_ALL) return { full: 'all' };
    const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    this.sql.exec('INSERT INTO rooms (id, at, host, guest, layout, style, paper) VALUES (?, ?, ?, ?, ?, ?, ?)', id, Date.now(), host, guest, layout, style, paper);
    this.sql.exec('INSERT INTO shots VALUES (?, ?, ?)', id, 'host', shot);
    await this.#wake();
    return this.room(id, host);
  }
  accept(id, uid) {
    const row = this.#find(id, uid);
    if (row?.guest !== uid || row.state === 'declined') return null;
    if (row.state === 'invited') this.sql.exec("UPDATE rooms SET state = 'accepted' WHERE id = ?", id);
    return this.room(id, uid);
  }
  finish(id, uid, shot) {
    const row = this.#find(id, uid);
    if (row?.guest !== uid || !['invited', 'accepted'].includes(row.state)) return null;
    this.sql.exec('INSERT OR REPLACE INTO shots VALUES (?, ?, ?)', id, 'guest', shot);
    this.sql.exec("UPDATE rooms SET state = 'done' WHERE id = ?", id);
    return this.room(id, uid);
  }
  shot(id, uid, side) {
    const row = this.#find(id, uid);
    return row ? this.sql.exec('SELECT data FROM shots WHERE room = ? AND side = ?', id, side).toArray()[0]?.data || null : null;
  }
  /** Đã xem tấm ghép (ảnh đã nằm trên máy người đó). Cả hai cùng xem rồi thì xóa ảnh khỏi đây luôn. */
  async seen(id, uid) {
    const row = this.#find(id, uid);
    if (row?.state !== 'done') return null;
    const mine = row.host === uid ? 'host' : 'guest', other = mine === 'host' ? 'guest' : 'host', room = { ...this.#view(row, uid), seen: true };
    if (row[`${other}_seen`]) { this.#erase(id); await this.#wake(); } else this.sql.exec(`UPDATE rooms SET ${mine}_seen = 1 WHERE id = ?`, id);
    return room;
  }
  /** Người mời hủy, người được mời từ chối, hoặc bỏ tấm đã xong. Ảnh bị xóa ngay. */
  async drop(id, uid) {
    const row = this.#find(id, uid);
    if (!row) return null;
    if (row.state === 'done') return this.seen(id, uid);
    if (row.host === uid) { this.#erase(id); await this.#wake(); return { ...this.#view(row, uid), state: 'cancelled' }; }
    this.sql.exec('DELETE FROM shots WHERE room = ?', id);
    this.sql.exec("UPDATE rooms SET state = 'declined' WHERE id = ?", id);
    return this.room(id, uid);
  }
}
