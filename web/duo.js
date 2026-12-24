// Chụp chung: giữ tạm ảnh của hai người để đưa cho nhau, rồi tự xóa.
// Ảnh bị xóa ngay khi cả hai đã xem tấm ghép, khi từ chối hay hủy, và muộn nhất là 24 giờ sau lúc mời.
import { DurableObject } from 'cloudflare:workers';
import { caller } from './owner.js';
import { newKeys, notify } from './push.js';

const HOUR = 3600_000, DAY = 24 * HOUR;
const MAX_SHOT = 1_500_000;   // một dòng SQLite của Durable Object chứa tối đa 2 MB
const MAX_SIDE = 2200;        // cạnh dài nhất của ảnh, để không ai gửi ảnh khổng lồ làm treo máy người kia
const OPEN_EACH = 5, OPEN_ALL = 300;
const PHONES = 5, FORGET = 90 * DAY;   // mỗi tài khoản nhận thông báo trên tối đa bấy nhiêu máy; lâu không mở web thì quên máy đó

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

export async function duo(request, env, url, helpers) {
  const { fail } = helpers;
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site'), app = origin === APP;
  if (!app && ((origin && origin !== url.origin) || (site && site !== 'same-origin'))) return fail('Chỉ dùng được từ trang Khoảnh Khắc.', 403);
  const open = app ? { 'access-control-allow-origin': APP, 'vary': 'origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...open, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const response = await answer(request, env, url, helpers).catch(() => fail('Máy chủ gặp lỗi. Thử lại sau.', 500));
  for (const [name, value] of Object.entries(open)) response.headers.set(name, value);
  return response;
}

async function answer(request, env, url, helpers) {
  const { json, fail, tooMany, later } = helpers;
  if (tooMany(`duo:${request.headers.get('cf-connecting-ip') || 'local'}`, 300, 60_000)) return fail('Quá nhiều yêu cầu, chờ một phút nhé.', 429);
  const me = await caller(request, env, helpers);
  if (me instanceof Response) return me;
  /** Báo ra màn hình khóa của người kia, nếu họ đã bật. Gửi sau khi trả lời xong, hỏng thì thôi. */
  const tell = (uid, kind, id) => { if (!me.blocked.has(uid)) later(notify(env, url.origin, uid, { kind, id, uid: me.uid }).catch(() => {})); };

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
    if (!made.full) tell(guest, 'moi', made.id);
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
    if (room) tell(room.host, 'xong', id);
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
      CREATE TABLE IF NOT EXISTS shots (room TEXT NOT NULL, side TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (room, side));
      CREATE TABLE IF NOT EXISTS phones (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS phones_uid ON phones (uid);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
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
    const { first } = this.sql.exec('SELECT MIN(at) AS first FROM rooms').one(), { quiet } = this.sql.exec('SELECT MIN(at) AS quiet FROM phones').one();
    const next = Math.min(first ? first + this.keep : Infinity, quiet ? quiet + FORGET : Infinity);
    if (next < Infinity) await this.ctx.storage.setAlarm(next); else await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    for (const { id } of this.sql.exec('SELECT id FROM rooms WHERE at <= ?', Date.now() - this.keep).toArray()) this.#erase(id);
    this.sql.exec('DELETE FROM phones WHERE at <= ?', Date.now() - FORGET);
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

  /* Máy nhận thông báo, xem push.js */
  async bell(uid, { endpoint, p256dh, auth }) {
    this.sql.exec('INSERT OR REPLACE INTO phones VALUES (?, ?, ?, ?, ?)', endpoint, uid, p256dh, auth, Date.now());
    this.sql.exec('DELETE FROM phones WHERE uid = ? AND endpoint NOT IN (SELECT endpoint FROM phones WHERE uid = ? ORDER BY at DESC, rowid DESC LIMIT ?)', uid, uid, PHONES);
    await this.#wake();
  }
  async hush(uid, endpoint) { this.sql.exec('DELETE FROM phones WHERE uid = ? AND endpoint = ?', uid, endpoint); await this.#wake(); }
  async lose(endpoints) { for (const endpoint of endpoints) this.sql.exec('DELETE FROM phones WHERE endpoint = ?', endpoint); await this.#wake(); }
  async phones(uid) {
    const list = this.sql.exec('SELECT endpoint, p256dh, auth FROM phones WHERE uid = ? AND at > ?', uid, Date.now() - FORGET).toArray();
    return { list, keys: list.length ? await this.#keys() : null };
  }
  async key() { return (await this.#keys()).open; }
  /** Cặp khóa ký thông báo, tạo một lần rồi giữ nguyên: đổi khóa là mọi máy phải bật lại. */
  async #keys() {
    const saved = () => this.sql.exec("SELECT value FROM settings WHERE key = 'thongbao'").toArray()[0]?.value;
    if (!saved()) this.sql.exec("INSERT OR IGNORE INTO settings VALUES ('thongbao', ?)", JSON.stringify(await newKeys()));
    return JSON.parse(saved());
  }
}
