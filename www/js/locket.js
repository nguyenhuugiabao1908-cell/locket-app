// Kết nối Locket, chuyển từ thư viện Python "locketbao" (không chính thức).
import { call, base64ToBytes } from './bridge.js';

const API_KEY = 'AIzaSyCQngaaXQIfJaH0aS2l7REgIjD7nL431So';
const APP_ID = '1:641029076083:ios:cc8eb46290d69b234fa606';
const AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts';
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token';
const API = 'https://api.locketcamera.com';
const IMG_URL = 'https://firebasestorage.googleapis.com/v0/b/locket-img/o';
const VIDEO_URL = 'https://firebasestorage.googleapis.com/v0/b/locket-video/o';
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/locket-4252a/databases/(default)/documents';
const HISTORY = 'https://firestore.googleapis.com/v1/projects/locket-4252a/databases/locket/documents/history';
const REACTIONS = `${FIRESTORE}/moments`;
const LATEST = { excluded_users: [], fetch_streak: true, should_count_missed_moments: true };
const BUNDLE = 'com.locket.Locket';
const VERSION = '2.68.0';
const BUILD = '2523';
const MODELS = [
  ['iPhone14_2', '17.4.1'], ['iPhone14_5', '17.5.1'], ['iPhone15_2', '17.6.1'],
  ['iPhone15_3', '18.0.1'], ['iPhone16_1', '18.1.0'],
];
const SESSION_KEY = 'session';
const INVITE = /locket\.cam(?:era)?(?:\\?\/|%(?:25)*2F)invites(?:\\?\/|%(?:25)*2F)([\w-]{20,90})/i; // link mời kết bạn của Locket: để trần, trong JSON, hoặc đã mã hóa trong một địa chỉ khác

export class LocketError extends Error {
  /** kind: auth | network | rejected | response */
  constructor(kind, message, status) { super(message); this.kind = kind; this.status = status; }
}

const randomHex = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), b => (b % 16).toString(16)).join('');
const randomId = length => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), b => alphabet[b % alphabet.length]).join('');
};
const newDevice = () => {
  const [model, ios] = MODELS[Math.floor(Math.random() * MODELS.length)];
  return { installationId: randomHex(22), model, ios };
};

async function send(options) {
  let response;
  try {
    response = await call('request', options);
  } catch (error) {
    // trace: mã ngắn cho biết hỏng ở đâu; unsent: chắc chắn chưa gửi gì tới Locket (xem web/client/native.js)
    const { trace = '', unsent = false, say } = error || {};
    throw Object.assign(new LocketError('network', (unsent && say) || 'Không kết nối được. Kiểm tra mạng rồi thử lại.'), { trace, unsent });
  }
  const headers = {};
  for (const [key, value] of Object.entries(response.headers || {})) headers[key.toLowerCase()] = value;
  return { status: response.status, headers, data: response.data ?? '' };
}

function parse(response) {
  try {
    const value = JSON.parse(response.data);
    if (value && typeof value === 'object') return value;
  } catch (_) { /* rơi xuống báo lỗi */ }
  throw new LocketError('response', 'Máy chủ trả dữ liệu lạ. Có thể Locket đã thay đổi.', response.status);
}

const any = value => (Array.isArray(value) ? value.length > 0 : Boolean(value)); // máy chủ có lúc trả errors: [] khi không có lỗi nào
const failed = value => Boolean(any(value?.error) || any(value?.errors) || value?.success === false
  || (Number.isInteger(value?.status) && value.status >= 400));

/** Lời giải thích ngắn trong câu trả lời lỗi, để chụp màn hình là biết vì sao. */
function reasonOf(text) {
  let words = String(text ?? '');
  try { const { error } = JSON.parse(words); words = [error?.status, error?.message || (typeof error === 'string' ? error : '')].filter(Boolean).join(' '); }
  catch (_) { words = words.replace(/<(style|script)[^]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '); }
  return words.replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);
}

/** Đổi kiểu dữ liệu của Firestore sang giá trị thường. */
function plain(fields) {
  const value = v => {
    if (!v || typeof v !== 'object') return null;
    if ('mapValue' in v) return plain(v.mapValue.fields);
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
    if ('nullValue' in v) return null;
    if ('integerValue' in v) return Number(v.integerValue);
    return Object.values(v)[0];
  };
  return Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, value(v)]));
}

/* ---------- Đọc một bài đăng ---------- */
const MEDIA_HOSTS = ['firebasestorage.googleapis.com', 'cdn.locketcamera.com'];
/** Chỉ nhận ảnh, video nằm trong kho của Locket. */
function mediaUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && MEDIA_HOSTS.includes(url.hostname) ? url.href : null; } catch (_) { return null; }
}
/** Ngày của bài: chuỗi ISO, số giây, hoặc { _seconds } tùy đường lấy. Trả về ISO, hoặc null nếu không đọc được. */
function isoTime(value) {
  const seconds = value?._seconds ?? value?.seconds;
  const date = new Date(seconds !== undefined ? Number(seconds) * 1000 : typeof value === 'number' ? value * (value < 1e11 ? 1000 : 1) : value || NaN);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
/** Người đăng: mã trần, đường dẫn .../users/<mã>, hoặc { uid }. */
function ownerOf(value) {
  const text = String((value && typeof value === 'object' ? value.uid : value) || '').trim();
  const id = text.includes('/') ? /\/users\/([^/]+)$/.exec(text)?.[1] || '' : text;
  return /^[\w-]{1,128}$/.test(id) ? id : null;
}

// Locket dùng ký hiệu riêng của iOS (SF Symbols) cho vài loại caption; đổi sang emoji gần nhất.
const SYMBOLS = [[/clock|alarm|timer/, '🕐'], [/location|mappin|map/, '📍'], [/music|headphones/, '🎵'], [/bolt/, '⛈️'], [/snow|sleet|hail/, '❄️'], [/rain|drizzle|umbrella/, '🌧️'], [/fog|smoke|haze/, '🌫️'], [/wind|tornado|hurricane/, '💨'],
  [/cloud\.sun/, '⛅'], [/sun|light/, '☀️'], [/cloud/, '☁️'], [/moon|night/, '🌙'], [/battery/, '🔋'], [/flame|fire/, '🔥'], [/heart/, '💛'], [/star/, '⭐'], [/camera|photo/, '📷'], [/thermometer/, '🌡️']];
const KIND_ICONS = { music: '🎵', time: '🕐', location: '📍', weather: '🌤️', streak: '🔥', battery: '🔋', heart: '💛' };
const COLOR = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Caption của bài: { text, kind, icon, colors, color } hoặc null. Loại lạ thì vẫn lấy được phần chữ. */
function captionOf(overlays, plainText) {
  const overlay = (Array.isArray(overlays) ? overlays : []).find(o => o && typeof o === 'object' && (o.data || o.alt_text));
  const data = overlay?.data && typeof overlay.data === 'object' ? overlay.data : {};
  const kind = String(data.type || '').toLowerCase(), payload = data.payload && typeof data.payload === 'object' ? data.payload : {};
  const icon = data.icon && typeof data.icon === 'object' ? data.icon : { type: 'emoji', data: data.icon };
  const name = typeof icon.data === 'string' ? icon.data : '';
  let text = typeof data.text === 'string' ? data.text.trim() : '', sign = '';
  if (kind === 'review' && Number(payload.rating) > 0) {
    const stars = Math.min(5, Math.round(Number(payload.rating)));
    text = `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}${payload.comment ? ` “${String(payload.comment).trim()}”` : ''}`;
  } else if (kind === 'music' && !text) text = [payload.song_title, payload.artist].filter(Boolean).join(' - ');
  if (!text) text = String(overlay?.alt_text || plainText || '').trim(); // chữ thay thế đã có sẵn biểu tượng
  else if (/sf_?symbol|system/i.test(icon.type || '')) sign = SYMBOLS.find(([pattern]) => pattern.test(name))?.[1] || KIND_ICONS[kind] || '';
  else if (name && name.length <= 16 && !/^[\w:/.-]+$/.test(name)) sign = name;
  else if (kind !== 'review') sign = KIND_ICONS[kind] || '';
  if (!text) return null;
  const colors = (Array.isArray(data.background?.colors) ? data.background.colors : []).filter(c => COLOR.test(c)).slice(0, 4);
  return { text: Array.from(text).slice(0, 400).join(''), kind, icon: kind === 'music' ? '' : sign, colors, color: COLOR.test(data.text_color) ? data.text_color : '#FFFFFF' };
}

/** { id, user, at, photo, video, caption, onlyMe, some }, hoặc null khi thiếu người đăng, ngày hoặc ảnh. */
function momentOf(row, id, createdAt) {
  const user = ownerOf(row.user) || ownerOf(row.user_uid), at = isoTime(row.date) || isoTime(createdAt);
  const photo = mediaUrl(row.thumbnail_url) || mediaUrl(row.image_url), video = mediaUrl(row.video_url);
  if (!user || !at || !(photo || video)) return null;
  return { id: String(row.canonical_uid || row.moment_uid || row.id || id), user, at, photo, video, caption: captionOf(row.overlays, row.caption), onlyMe: row.sent_to_self_only === true, some: row.sent_to_all === false && row.sent_to_self_only !== true };
}

export class Locket {
  constructor() {
    this.session = null;
    this.remember = false;
    this.refreshing = null;
    this.feedWay = {};         // đường lấy bài đã chạy được: { all, one }
    this.sent = null;          // bài vừa gửi: xem deliver(), để tìm lại khi không nhận được câu trả lời
    this.posted = new Set();   // mã những bài đã biết là đăng xong
    this.posting = false;      // đang đăng: việc đọc tin nhắn chạy ngầm phải nhường đường
    this.authors = new Set();  // những người đã thấy có bài
  }

  get loggedIn() { return Boolean(this.session?.idToken && this.session?.uid); }

  get userAgent() {
    const d = this.session?.device || this.device;
    return `${BUNDLE}/${VERSION} iPhone/${d.ios} hw/${d.model}`;
  }

  headers(extra = {}) {
    return { 'User-Agent': this.userAgent, 'x-ios-bundle-identifier': BUNDLE, Accept: '*/*', ...extra };
  }

  /** Khôi phục phiên đã bật "Nhớ đăng nhập". */
  async restore() {
    const { value } = await call('secureGet', { key: SESSION_KEY });
    if (!value) return false;
    try {
      const saved = JSON.parse(value);
      if (!saved.uid || !saved.refreshToken) throw new Error('bad');
      this.session = saved;
      this.remember = true;
      return true;
    } catch (_) {
      await call('secureRemove', { key: SESSION_KEY });
      return false;
    }
  }

  async persist() {
    try {
      if (this.remember && this.session) await call('secureSet', { key: SESSION_KEY, value: JSON.stringify(this.session) });
      else await call('secureRemove', { key: SESSION_KEY });
    } catch (_) {
      this.remember = false; // Không ghi được Keychain thì vẫn dùng phiên trong lần mở này.
    }
  }

  async login(email, password, remember) {
    this.device = newDevice();
    this.session = null;
    const response = await send({
      url: `${AUTH_URL}:signInWithPassword?key=${API_KEY}`, method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const data = parse(response);
    if (response.status !== 200 || !data.idToken) {
      const code = String(data.error?.message || '');
      if (code === 'KK_BLOCKED') throw new LocketError('auth', 'Tài khoản này không dùng được ở đây nữa. Có nhầm lẫn thì nhắn chủ trang nhé.');
      if (code.startsWith('TOO_MANY_ATTEMPTS')) throw new LocketError('auth', 'Thử quá nhiều lần. Hãy chờ vài phút.');
      throw new LocketError('auth', 'Đăng nhập không thành công. Kiểm tra email và mật khẩu.');
    }
    this.session = {
      uid: data.localId, email: data.email, idToken: data.idToken, refreshToken: data.refreshToken,
      expiresAt: Date.now() + Number(data.expiresIn) * 1000, device: this.device,
    };
    this.remember = remember;
    await this.persist();
  }

  async logout() {
    this.session = null;
    this.remember = false;
    this.feedWay = {};
    this.authors = new Set();
    await call('secureRemove', { key: SESSION_KEY });
  }

  async token() {
    if (!this.loggedIn) throw new LocketError('auth', 'Bạn cần đăng nhập.');
    if (Date.now() >= this.session.expiresAt - 60000) {
      this.refreshing ||= this.refresh().finally(() => { this.refreshing = null; });
      await this.refreshing;
    }
    if (!this.session) throw new LocketError('auth', 'Bạn đã đăng xuất.');
    return this.session.idToken;
  }

  async refresh() {
    const session = this.session;
    const response = await send({
      url: `${TOKEN_URL}?key=${API_KEY}`, method: 'POST',
      headers: { 'User-Agent': this.userAgent, 'X-Ios-Bundle-Identifier': BUNDLE, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refreshToken }).toString(),
    });
    const data = parse(response);
    if (response.status !== 200 || !data.id_token) throw new LocketError('auth', 'Phiên đã hết hạn. Hãy đăng nhập lại.', 401);
    if (this.session !== session) return; // đã đăng xuất hoặc đổi tài khoản trong lúc chờ
    session.idToken = data.id_token;
    session.refreshToken = data.refresh_token;
    session.expiresAt = Date.now() + Number(data.expires_in) * 1000;
    await this.persist();
  }

  get analytics() {
    return {
      ios_version: `${VERSION}.${BUILD}`,
      experiments: Object.fromEntries([['flag_18', '1203'], ['flag_7', '800'], ['flag_10', '505']]
        .map(([k, v]) => [k, { '@type': 'type.googleapis.com/google.protobuf.Int64Value', value: v }])),
      installation_id: this.session.device.installationId, platform: 'ios',
    };
  }

  async api(endpoint, payload = {}, timeout = 30, extra = {}) {
    const token = await this.token();
    const response = await send({
      url: `${API}/${endpoint}`, method: 'POST', timeout,
      headers: this.headers({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' }),
      body: JSON.stringify({ data: { ...payload, analytics: this.analytics } }), ...extra,
    });
    if (response.status === 401) throw new LocketError('auth', 'Phiên đã hết hạn. Hãy đăng nhập lại.', 401);
    if (response.status < 200 || response.status >= 300) throw Object.assign(new LocketError('rejected', `Máy chủ Locket báo lỗi (${response.status}).`, response.status), { detail: reasonOf(response.data) });
    const data = parse(response);
    const result = data.result ?? data;
    if (!result || typeof result !== 'object') throw new LocketError('response', 'Máy chủ trả dữ liệu lạ.');
    if (failed(data) || failed(result)) throw new LocketError('rejected', 'Locket từ chối yêu cầu.');
    return result;
  }

  async userData(uid = this.session.uid) {
    const result = await this.api('fetchUserV2', { user_uid: uid }, 15);
    const profile = result.data ?? result;
    if (!profile || failed(profile)) throw new LocketError('response', 'Không đọc được hồ sơ.');
    return profile;
  }

  async profile() {
    const profile = await this.userData();
    try {
      const response = await send({
        url: `${AUTH_URL}:lookup?key=${API_KEY}`, method: 'POST', timeout: 8,
        headers: { 'User-Agent': this.userAgent, 'X-Ios-Bundle-Identifier': BUNDLE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: await this.token() }),
      });
      const user = parse(response).users?.[0];
      if (user?.photoUrl) profile.profile_picture_url = user.photoUrl;
      if (user?.email) profile.email = user.email;
    } catch (_) { /* hồ sơ từ Locket là đủ */ }
    return profile;
  }

  /** Mã của mọi người bạn. */
  async friendIds() { return (await this.friendRows()).map(row => row.uid); }

  /** [{ uid, since }]. since: lúc Locket ghi hai người là bạn bè, rỗng khi không rõ. */
  async friendRows() {
    const base = `${FIRESTORE}/users/${encodeURIComponent(this.session.uid)}/friends`;
    const rows = new Map();
    let page = '';
    for (let i = 0; i < 20; i++) {
      const response = await send({
        url: page ? `${base}?pageToken=${encodeURIComponent(page)}` : base, method: 'GET', timeout: 15,
        headers: { Authorization: `Bearer ${await this.token()}` },
      });
      if (response.status === 401) throw new LocketError('auth', 'Phiên đã hết hạn.', 401);
      const data = parse(response);
      if (response.status !== 200 || failed(data)) throw new LocketError('rejected', 'Chưa tải được danh sách bạn bè.');
      for (const doc of data.documents || []) {
        const id = String(doc.name || '').split('/').pop();
        if (id) rows.set(id, { uid: id, since: isoTime(doc.createTime) || '' });
      }
      page = data.nextPageToken;
      if (!page) return [...rows.values()];
    }
    throw new LocketError('response', 'Danh sách bạn bè chưa tải hết.');
  }

  /* ---------- Kết bạn ---------- */

  /** Lời mời kết bạn, mới nhất ở đầu: [{ uid, at }]. side 'incoming': người khác mời mình; 'outgoing': mình đã mời. */
  async requests(side) {
    const me = this.session.uid, found = new Map();
    let page = '';
    for (let i = 0; i < 20; i++) {
      const data = await this.firestore(['users', me, `${side}_friend_requests`], `?pageSize=100${page && `&pageToken=${encodeURIComponent(page)}`}`, 'lời mời kết bạn');
      for (const doc of data.documents || []) {
        const row = plain(doc.fields), uid = ownerOf(side === 'incoming' ? row.requesting_user : row.requested_user) || ownerOf(String(doc.name).split('/').pop());
        if (uid && uid !== me) found.set(uid, { uid, at: isoTime(row.created_at) || isoTime(doc.createTime) || '' });
      }
      page = data.nextPageToken || '';
      if (!page) break;
    }
    return [...found.values()].sort((a, b) => b.at.localeCompare(a.at));
  }

  /**
   * Những việc về kết bạn. Có việc Locket chỉ nhận từ app của họ và trả 401 y như lúc phiên hết hạn, nên gặp 401 thì
   * làm thử một việc chắc chắn được: làm được tức là Locket không nhận việc này (kind 'closed'), chứ người dùng không bị đăng xuất.
   */
  async bond(endpoint, payload) {
    try { return await this.api(endpoint, payload, 20); } catch (error) {
      if (error.status !== 401 || !this.loggedIn) throw error;
      await this.userData(); // phiên hỏng thật thì lỗi đăng nhập văng ra từ đây
      throw new LocketError('closed', 'Locket chỉ nhận việc này từ app Locket.', 401);
    }
  }
  acceptFriend(uid) { return this.bond('acceptFriendRequest', { user_uid: uid }); }
  /** side như ở requests(): bỏ lời mời của người khác, hoặc thu hồi lời mời của mình. */
  dropRequest(uid, side) { return this.bond('deleteFriendRequest', { user_uid: uid, direction: side }); }
  removeFriend(uid) { return this.bond('removeFriend', { user_uid: uid }); }

  /** Gửi lời mời, rồi xem Locket đã ghi lại chưa: có lúc máy chủ trả lời bình thường mà không làm gì. Trả về 'sent' hoặc 'friends'. */
  async addFriend(uid) {
    await this.bond('sendFriendRequest', {
      user_uid: uid, source: 'inviteCardPopup', platform: 'iOS', share_history_eligible: true, create_ofr_for_temp_users: false,
      get_reengagement_status: false, prompted_reengagement: false, rollcall: false, invite_variant: { value: '1002', '@type': 'type.googleapis.com/google.protobuf.Int64Value' },
    });
    for (const pause of [0, 900, 2000]) {
      await new Promise(done => setTimeout(done, pause));
      const [sent, friends] = await Promise.allSettled([this.requests('outgoing'), this.friendIds()]);
      if (friends.value?.includes(uid)) return 'friends';
      if (!sent.value || sent.value.some(row => row.uid === uid)) return 'sent'; // không đọc lại được thì tin câu trả lời của máy chủ
    }
    throw new LocketError('closed', 'Locket chưa ghi lại lời mời này.');
  }

  /** Mã mời của một tên người dùng, đọc thẳng từ trang locket.cam/<tên>. Chỉ app trên iPhone làm được; bản web thì nhờ máy chủ. */
  async inviteOf(name) {
    const response = await send({ url: `https://locket.cam/${encodeURIComponent(name)}`, method: 'GET', timeout: 15, headers: { 'User-Agent': this.userAgent, Accept: 'text/html' } });
    const token = INVITE.exec(`${response.headers.location || ''}\n${response.data}`)?.[1];
    if (token || response.status === 200 || response.status === 404) return token || null;
    throw new LocketError('rejected', `Chưa mở được trang của người này (${response.status}).`, response.status);
  }

  /** Hồ sơ của người đứng sau một mã mời, hoặc null. */
  async invited(token) {
    let uid = null;
    try {
      const { data, user } = await this.bond('fetchUserForInviteToken', { invite_token: token }), who = data?.user ?? user ?? data;
      uid = ownerOf(who?.uid ?? who?.user_uid);
    } catch (error) { if (error.kind === 'network' || error.kind === 'auth') throw error; }
    uid ||= /^[A-Za-z0-9]{28}/.exec(token)?.[0] || null; // không hỏi được thì đọc từ chính mã mời: phần đầu là mã tài khoản
    return uid ? { ...await this.userData(uid), uid } : null;
  }

  /* ---------- Nhắn tin ---------- */

  async firestore(path, query = '', what = 'tin nhắn') {
    const response = await send({
      url: `${FIRESTORE}/${path.map(encodeURIComponent).join('/')}${query}`, method: 'GET', timeout: 15,
      headers: { Authorization: `Bearer ${await this.token()}` },
    });
    if (response.status === 401) throw new LocketError('auth', 'Phiên đã hết hạn. Hãy đăng nhập lại.', 401);
    const data = parse(response);
    if (response.status !== 200 || failed(data)) throw new LocketError('rejected', `Chưa tải được ${what} (${response.status}).`, response.status);
    return data;
  }

  /** [{ id, peer, unread, seenAt, last: { text, sender, at } }], mới nhất ở đầu. Chỉ lấy chat hai người. */
  async conversations() {
    const me = this.session.uid;
    const documents = [];
    let page = '';
    for (let i = 0; i < 10; i++) {
      const data = await this.firestore(['users', me, 'conversations'], `?pageSize=100${page && `&pageToken=${encodeURIComponent(page)}`}`);
      documents.push(...(data.documents || []));
      page = data.nextPageToken || '';
      if (!page) break;
    }
    const list = await Promise.all(documents.map(async doc => {
      const id = String(doc.name).split('/').pop();
      const row = plain(doc.fields);
      let members = row.members;
      if (!Array.isArray(members)) {
        try { members = plain((await this.firestore(['conversations', id])).fields).members; } catch (error) { if (error.kind === 'auth') throw error; }
      }
      const others = (Array.isArray(members) ? members : []).filter(uid => uid && uid !== me);
      if (others.length !== 1) return null;
      const last = row.latest_message;
      return {
        id, peer: others[0], unread: Number(row.unread_count || 0) > 0 || row.is_read === false, seenAt: row.other_last_read_at || null,
        last: last ? { text: last.body || '', sender: last.sender, at: last.created_at } : null,
      };
    }));
    return list.filter(Boolean).sort((a, b) => String(b.last?.at || '').localeCompare(String(a.last?.at || '')));
  }

  /** Một trang tin nhắn, cũ ở đầu. next là mã để tải trang cũ hơn. */
  async messages(conversation, next = '') {
    const path = ['conversations', conversation, 'messages'];
    const page = next && `&pageToken=${encodeURIComponent(next)}`;
    let documents, more = null;
    try {
      if (this.unsorted) throw new LocketError('rejected', '', 400);
      const data = await this.firestore(path, `?pageSize=40&orderBy=${encodeURIComponent('created_at desc')}${page}`);
      documents = data.documents || [];
      more = data.nextPageToken || null;
    } catch (error) {
      if (![400, 403].includes(error.status)) throw error;
      // Máy chủ không cho sắp xếp: tải như thư viện gốc rồi tự xếp.
      documents = [];
      let token = '';
      for (let i = 0; i < 10; i++) {
        const data = await this.firestore(path, `?pageSize=200${token && `&pageToken=${encodeURIComponent(token)}`}`);
        documents.push(...(data.documents || []));
        token = data.nextPageToken || '';
        if (!token) break;
      }
      this.unsorted = true;
      const time = doc => doc.fields?.created_at?.timestampValue || doc.createTime || '';
      documents.sort((a, b) => time(b).localeCompare(time(a)));
    }
    const items = documents.map(doc => {
      const row = plain(doc.fields);
      return {
        id: String(doc.name).split('/').pop(), token: row.client_token || null, sender: row.sender, text: row.body || '',
        at: row.created_at || doc.createTime, moment: Boolean(row.reply_moment || row.moment_uid || row.thumbnail_url), photo: typeof row.thumbnail_url === 'string' ? row.thumbnail_url : null,
        reactions: (Array.isArray(row.reactions) ? row.reactions : []).filter(r => r?.emoji).map(r => ({ sender: r.sender, emoji: r.emoji })),
      };
    });
    return { items: items.reverse(), next: more };
  }

  /**
   * Đi ngược một cuộc trò chuyện từ tin mới nhất để đếm: chỉ hỏi người gửi và giờ gửi, không tải nội dung.
   * onPage nhận [{ id, at, mine }] (at là mili giây, mới nhất ở đầu); trả về true thì dừng. Trả về true khi đã tới tin đầu tiên.
   */
  async walk(conversation, onPage) {
    const path = ['conversations', conversation, 'messages'], fields = '&mask.fieldPaths=sender&mask.fieldPaths=created_at', me = this.session.uid;
    const rowsOf = data => (data.documents || []).map(doc => { const row = plain(doc.fields); return { id: String(doc.name).split('/').pop(), at: Date.parse(isoTime(row.created_at) || doc.createTime), mine: row.sender === me }; }).filter(row => row.at > 0);
    let page = '';
    for (let turn = 0; turn < 2000 && !this.unsorted; turn++) {
      let data;
      if (turn > 2) await new Promise(resolve => setTimeout(resolve, 250)); // nhắn tin nhiều nghìn tin thì đọc thong thả, đừng dồn dập
      while (this.posting) await new Promise(resolve => setTimeout(resolve, 500));
      try { data = await this.firestore(path, `?pageSize=200&orderBy=${encodeURIComponent('created_at desc')}${fields}${page && `&pageToken=${encodeURIComponent(page)}`}`); } catch (error) {
        if (turn || ![400, 403].includes(error.status)) throw error;
        break; // máy chủ không cho xếp theo giờ: tải hết rồi tự xếp
      }
      page = data.nextPageToken || '';
      const rows = rowsOf(data);
      if (rows.length && onPage(rows)) return !page;
      if (!page) return true;
    }
    if (page) return false;
    const rows = [];
    for (let turn = 0; turn < 2000; turn++) {
      const data = await this.firestore(path, `?pageSize=200${page && `&pageToken=${encodeURIComponent(page)}`}`);
      rows.push(...rowsOf(data));
      page = data.nextPageToken || '';
      if (!page) break;
    }
    if (rows.length) onPage(rows.sort((a, b) => b.at - a.at));
    return !page;
  }

  /** Số tin đang có trong cuộc trò chuyện, do Firestore đếm sẵn. null khi máy chủ không cho đếm kiểu này. */
  async tally(conversation) {
    const response = await send({
      url: `${FIRESTORE}/conversations/${encodeURIComponent(conversation)}:runAggregationQuery`, method: 'POST', timeout: 15,
      headers: { Authorization: `Bearer ${await this.token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'messages' }] }, aggregations: [{ alias: 'n', count: {} }] } }),
    });
    const data = response.status === 200 ? parse(response) : null, count = Number((Array.isArray(data) ? data[0] : data)?.result?.aggregateFields?.n?.integerValue);
    return Number.isInteger(count) ? count : null;
  }

  /** clientToken giữ nguyên khi gửi lại, để máy chủ nhận ra cùng một tin. moment: mã bài đang được trả lời, nếu có. */
  async sendMessage(receiver, text, clientToken, moment = null) {
    const result = await this.api('sendChatMessageV2', {
      receiver_uid: receiver, msg: text, moment_uid: moment, from_memory: false,
      intensity: { value: '0', '@type': 'type.googleapis.com/google.protobuf.Int64Value' }, client_token: clientToken,
    });
    return result.data?.conversation_uid || null;
  }

  markRead(conversation) { return this.api('markAsRead', { conversation_uid: conversation, send_read_receipt: true }); }
  deleteMessage(conversation, message) { return this.api('deleteChatMessage', { conversation_uid: conversation, message_uid: message }); }
  react(conversation, message, emoji) {
    const target = { conversation_id: conversation, message_id: message };
    return emoji ? this.api('sendChatMessageReaction', { ...target, emoji }) : this.api('removeChatMessageReaction', target);
  }

  /* ---------- Bài của bạn bè ---------- */

  /**
   * Một trang bài mà tài khoản này được xem, mới nhất ở đầu: { items, next }. from: chỉ lấy bài của một người.
   * Có ba đường: truy vấn có lọc, đọc lần lượt rồi tự lọc, và danh sách ngắn mà widget của Locket dùng. Đường nào bị từ chối thì thử đường kế.
   */
  async moments({ from = '', next = null, size = 24 } = {}) {
    await this.token(); // phiên hết hạn thì báo ngay ở đây; còn 401 của riêng các đường bên dưới chỉ là bị từ chối, không phải lý do để đăng xuất
    const ways = { query: this.feedQuery, list: this.feedList, latest: this.feedLatest }, slot = from ? 'one' : 'all', known = this.feedWay[slot];
    const order = next ? [next.way] : [...new Set([known, 'query', 'list', 'latest'].filter(Boolean))];
    const refused = [];
    let empty = null;
    for (const way of order) {
      try {
        const page = await ways[way].call(this, from, next, size);
        for (const post of page.items) this.authors.add(post.user);
        if (!next && !page.items.length && (!from || this.authors.has(from))) { empty = page; continue; } // trống thì chưa chắc: hỏi thêm đường khác rồi mới kết luận
        if (!next && way !== 'latest') this.feedWay[slot] = way; // danh sách ngắn chỉ để chữa cháy, lần sau vẫn hỏi đường đầy đủ trước
        return page;
      } catch (error) {
        if (error.kind === 'network') throw error;
        refused.push(`${{ query: 'Q', list: 'L', latest: 'W' }[way]}${error.status || '?'}`); // mã ngắn để nhìn ảnh chụp màn hình là biết đường nào hỏng
        // Đường quen thuộc chỉ trục trặc nhất thời thì đừng đổi sang danh sách ngắn, để lần sau thử lại.
        if (way === known && !(error.status >= 400 && error.status < 500 && error.status !== 429)) break;
      }
    }
    if (empty) return empty;
    throw new LocketError('rejected', `Chưa tải được bài (${refused.join(' ')}). Thử lại sau nhé.`);
  }

  async feedRequest(path, options = {}) {
    const token = await this.token();
    const response = await send({
      url: `${HISTORY}/${encodeURIComponent(this.session.uid)}${path}`, method: 'GET', timeout: 20, ...options,
      headers: this.headers({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    });
    if (response.status !== 200) throw new LocketError('rejected', '', response.status);
    const data = parse(response);
    if (failed(Array.isArray(data) ? data[0] : data)) throw new LocketError('rejected', '', 200);
    return data;
  }

  async feedQuery(from, next, size) {
    const down = fieldPath => ({ field: { fieldPath }, direction: 'DESCENDING' });
    const structuredQuery = {
      from: [{ collectionId: 'entries' }], orderBy: [down('date'), down('__name__')], limit: size,
      ...(from && { where: { fieldFilter: { field: { fieldPath: 'user' }, op: 'EQUAL', value: { stringValue: from } } } }),
      ...(next && { startAt: { values: [{ timestampValue: next.date }, { referenceValue: next.name }], before: false } }),
    };
    const rows = await this.feedRequest(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery }) });
    const documents = (Array.isArray(rows) ? rows : []).map(row => row?.document).filter(Boolean), last = documents.at(-1);
    const date = last?.fields?.date?.timestampValue;
    return { items: Locket.readMoments(documents), next: documents.length === size && date ? { way: 'query', date, name: last.name } : null };
  }

  /** Đọc theo trang. Khi lọc một người thì lướt tối đa 5 trang mỗi lần, vì mỗi trang chỉ có vài bài của họ. */
  async feedList(from, next, size) {
    const items = [];
    let page = next?.page || '';
    for (let turn = 0; turn < (from ? 5 : 1); turn++) {
      const data = await this.feedRequest(`/entries?pageSize=${from ? 60 : size}&orderBy=${encodeURIComponent('date desc')}${page && `&pageToken=${encodeURIComponent(page)}`}`);
      items.push(...Locket.readMoments(data.documents || []).filter(post => !from || post.user === from));
      page = data.nextPageToken || '';
      if (!page || items.length >= size) break;
    }
    return { items, next: page ? { way: 'list', page } : null };
  }

  /** Danh sách ngắn của widget: chỉ có các bài gần đây, không lướt về cũ hơn được. */
  async feedLatest(from) {
    const { data } = await this.api('getLatestMomentV2', LATEST, 20);
    const items = (Array.isArray(data) ? data : []).map(row => momentOf(row || {}, '', null)).filter(post => post && (!from || post.user === from));
    return { items: items.sort((a, b) => (a.at < b.at ? 1 : -1)), next: null, short: true };
  }

  /** Chuỗi ngày đăng liên tiếp: { count, day: '20261223' là ngày đăng gần nhất } hoặc null. */
  async streak() {
    const { streak } = await this.api('getLatestMomentV2', LATEST, 20), count = Number(streak?.count);
    return count > 0 ? { count, day: String(streak.last_updated_yyyymmdd || '') } : null;
  }

  /** Những yêu cầu mà tiện ích ngoài màn hình chính tự gửi để lấy ảnh mới. Soạn ở đây để khi Locket thay đổi thì chỉ cần cập nhật giao diện. */
  errands() {
    return {
      uid: this.session.uid, refreshToken: this.session.refreshToken,
      refresh: { url: `${TOKEN_URL}?key=${API_KEY}`, headers: { 'User-Agent': this.userAgent, 'X-Ios-Bundle-Identifier': BUNDLE, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token={refresh}' },
      latest: { url: `${API}/getLatestMomentV2`, headers: this.headers({ Authorization: 'Bearer {token}', 'Content-Type': 'application/json; charset=utf-8' }), body: JSON.stringify({ data: { ...LATEST, analytics: this.analytics } }) },
    };
  }

  /** Ai đã xem và thả gì vào bài của mình: [{ user, at, emoji, power }], người thả cảm xúc đứng trước. */
  async audience(moment) {
    const path = `${REACTIONS}/${encodeURIComponent(moment)}/reactions?pageSize=100`;
    const [views, marks] = await Promise.allSettled([
      this.api('getMomentViews', { moment_uid: moment }, 20),
      this.token().then(token => send({ url: path, method: 'GET', timeout: 20, headers: this.headers({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }) })).then(response => { if (response.status !== 200) throw new LocketError('rejected', '', response.status); return parse(response); }),
    ]);
    if (views.status === 'rejected' && marks.status === 'rejected') throw views.reason;
    const people = new Map(), at = value => people.get(value) || people.set(value, { user: value, at: null, emoji: '', power: 0 }).get(value);
    const rows = views.value?.data?.moment_views ?? views.value?.moment_views;
    for (const row of Array.isArray(rows) ? rows : []) { const user = ownerOf(row?.user) || ownerOf(row?.user_uid); if (user) at(user).at = isoTime(row.viewed_at); }
    for (const doc of marks.value?.documents || []) {
      const row = plain(doc.fields || {}), user = ownerOf(row.user), emoji = [row.string, row.reaction, row.emoji].find(e => typeof e === 'string' && e && e.length <= 16);
      if (user && emoji) Object.assign(at(user), { emoji, power: Number(row.intensity) || 0, at: at(user).at || isoTime(row.created_at) || isoTime(doc.createTime) });
    }
    people.delete(this.session.uid);
    return [...people.values()].sort((a, b) => Number(Boolean(b.emoji)) - Number(Boolean(a.emoji)) || ((a.at || '') < (b.at || '') ? 1 : -1));
  }

  static readMoments(documents) {
    return documents.map(doc => momentOf(plain(doc.fields), String(doc.name).split('/').pop(), doc.createTime)).filter(Boolean);
  }

  /** Báo cho người đăng là mình đã xem, như app Locket. notify: false để máy họ không kêu lên mỗi lần. */
  viewed(moment) { return this.api('markMomentAsViewed', { moment_uid: moment, notify: false }, 15); }

  /** Xóa hẳn một bài của mình, ở cả máy những bạn đã nhận. */
  async erase(moment) {
    try {
      await this.api('deleteMomentV2', { moment_uid: moment, owner_uid: this.session.uid, delete_globally: true }, 20);
    } catch (error) {
      if (error.kind !== 'rejected') throw error;
      await this.api('deleteMomentV2', { moment_uid: moment, canonical_uid: moment }, 20); // bản Locket khác nhận bài theo kiểu này
    }
  }

  /** Thả cảm xúc vào bài của bạn bè. power từ 0 đến 1000: giữ càng lâu thì bên kia thấy càng nhiều. */
  async cheer(moment, emoji, power = 0) {
    const basic = { moment_uid: moment, reaction: emoji };
    try {
      await this.api('reactToMoment', { ...basic, from_memory: false, intensity: { value: String(Math.round(power)), '@type': 'type.googleapis.com/google.protobuf.Int64Value' } }, 20);
    } catch (error) {
      if (error.kind !== 'rejected') throw error;
      await this.api('reactToMoment', basic, 20); // bản Locket khác không nhận mức giữ lâu thì thả bình thường
    }
  }

  /** Tải nguyên tệp ảnh hoặc video của một bài: { base64, type }. */
  async download(url) {
    const from = mediaUrl(url) && new URL(url);
    if (!from) throw new LocketError('response', 'Không đọc được địa chỉ của tệp này.');
    from.hostname = MEDIA_HOSTS[0]; // phần native chỉ được phép tải từ kho gốc
    const response = await send({ url: from.href, method: 'GET', binary: true, timeout: 90, headers: {} });
    if (response.status !== 200 || !response.data) throw new LocketError('rejected', response.status === 404 || response.status === 403 ? 'Bài này không còn trên Locket nữa.' : `Chưa tải được tệp (${response.status}).`, response.status);
    if (response.data.length > 60_000_000) throw new LocketError('response', 'Tệp này lớn quá, không lưu được.');
    return { base64: response.data, type: String(response.headers['content-type'] || '').split(';')[0] };
  }
  /** Tải hộ một video khi trình duyệt không mở thẳng được. */
  async clip(url) {
    const { base64, type } = await this.download(url);
    return new Blob([base64ToBytes(base64)], { type: type || 'video/mp4' });
  }

  /** Ảnh đại diện: chỉ tải từ Firebase Storage hoặc locket.cam. */
  async image(url) {
    let parsed;
    try { parsed = new URL(url); } catch (_) { return null; }
    if (parsed.protocol !== 'https:' || !['firebasestorage.googleapis.com', 'locket.cam'].includes(parsed.hostname)) return null;
    try {
      const response = await send({ url, method: 'GET', binary: true, timeout: 15, headers: {} });
      if (response.status !== 200 || !response.data || response.data.length > 7_000_000) return null;
      const type = String(response.headers['content-type'] || 'image/jpeg').split(';')[0];
      return type.startsWith('image/') ? `data:${type};base64,${response.data}` : null;
    } catch (_) {
      return null;
    }
  }

  /** Tải lên kiểu "resumable" của Firebase Storage. source = { base64 } hoặc { fileId }. */
  async upload(kind, source, size) {
    const token = await this.token();
    const uid = this.session.uid;
    const video = kind === 'video';
    const [contentType, tail] = video ? ['video/mp4', 'mp4'] : kind === 'jpeg' ? ['image/jpeg', 'jpg'] : ['image/webp', 'webp'];
    const path = `users/${uid}/moments/${video ? 'videos' : 'thumbnails'}/${randomId(20)}.${tail}`;
    const encoded = encodeURIComponent(path);
    const base = video ? VIDEO_URL : IMG_URL;
    const start = await send({
      url: `${base}/${encoded}?uploadType=resumable&name=${encoded}`, method: 'POST', timeout: 45,
      headers: {
        'Content-Type': 'application/json; charset=UTF-8', Authorization: `Firebase ${token}`,
        'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start',
        'x-goog-upload-content-type': contentType, 'x-goog-upload-content-length': String(size),
        'x-firebase-storage-version': 'ios/12.12.1', 'x-firebase-gmpid': APP_ID,
        'User-Agent': `${this.userAgent} (GTMSUF/1)`,
      },
      body: JSON.stringify({ bucket: '', contentType, name: path, metadata: { visibility: 'private', creator: uid }, cacheControl: 'public, max-age=604800' }),
    });
    const uploadUrl = start.headers['x-goog-upload-url'];
    if (start.status !== 200 || !uploadUrl) throw new LocketError('rejected', `Không bắt đầu tải lên được (${start.status}).`);
    const done = await send({
      url: uploadUrl, method: 'PUT', timeout: video ? 180 : 120,
      headers: {
        'Content-Type': 'application/octet-stream', 'x-goog-upload-protocol': 'resumable',
        'x-goog-upload-command': 'upload, finalize', 'x-goog-upload-offset': '0',
        'x-goog-upload-content-length': String(size),
      },
      ...(source.fileId ? { fileId: source.fileId } : { bodyBase64: source.base64 }),
    });
    if (done.status !== 200) throw new LocketError('rejected', `Tải lên thất bại (${done.status}).`);
    let download = crypto.randomUUID(), md5 = '';
    try {
      const saved = JSON.parse(done.data);
      download = saved.downloadTokens?.split(',')[0] || download;
      md5 = Array.from(atob(saved.md5Hash || ''), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    } catch (_) { /* giữ mã tạm */ }
    return { url: `${base}/${encoded}?alt=media&token=${download}`, md5 };
  }

  static overlay({ caption, icon, colors, textColor }) {
    const data = {
      text: caption, type: 'standard', text_color: textColor || '#FFFFFFE6',
      max_lines: { value: '4', '@type': 'type.googleapis.com/google.protobuf.Int64Value' },
      background: { material_blur: colors?.length ? 'regular' : 'ultra_thin', colors: colors || [] },
    };
    if (icon) data.icon = { data: icon, type: 'emoji' };
    return { overlay_type: 'caption', overlay_id: 'caption:standard', alt_text: icon ? `${icon} ${caption}` : caption, data };
  }

  /**
   * Đăng bài. thumbnail = { base64, size }, video = { fileId, size } (nếu là video).
   * to: 'self', 'friends' hoặc danh sách mã của những người được xem.
   * onStage('upload' | 'post') cho biết đã tới đâu; sau 'post' thì không được tự gửi lại.
   * Trả về { id, everyone }: everyone là Locket ghi bài này gửi cho tất cả bạn bè.
   */
  async post(job, onStage) {
    this.posting = true;
    try { return await this.deliver(job, onStage); } finally { this.posting = false; }
  }
  /**
   * Cách soạn bài. Từ 27/12/2026 máy chủ của Locket hay hỏng (502) khi nhận video soạn theo cách cũ, nên mỗi lần gửi lại thử một cách, cách sau gồm cả cách trước:
   * A như cũ, B mã md5 thật của tệp và có trường caption, C video nhẹ cỡ 720, D ảnh bìa JPEG. Cách nào được thì lần sau dùng luôn.
   */
  static ways(video) {
    if (!video) return ['A'];
    let known = null;
    try { known = localStorage.getItem('kc.cach-video'); } catch (_) { /* không nhớ được thì thử từ đầu */ }
    return [...new Set([known, 'A', 'B', 'C', 'D'].filter(way => /^[A-D]$/.test(way || '')))];
  }
  async deliver(job, onStage) {
    onStage?.('upload');
    this.sent = { job, way: Locket.ways(job.video)[0], files: {}, keys: [], at: Date.now(), md5: `${randomHex(32)}_${Math.floor(Date.now() / 1000)}` };
    const payload = await this.shape(this.sent.way).catch(error => {
      if (this.sent.way === 'A' || error.kind === 'auth') throw error;
      return this.shape(this.sent.way = 'A');
    });
    await this.token(); // làm mới phiên trước, để nếu hỏng thì biết chắc là chưa gửi
    this.sent.at = Date.now();
    onStage?.('post');
    return this.publish(payload);
  }
  async shape(way) {
    const { job, files, keys } = this.sent, { thumbnail, video, caption, icon, colors, textColor, to } = job;
    const light = video && way >= 'C', jpeg = video && way === 'D';
    const put = async (name, kind, make) => {
      if (!files[name]) { const source = await make(); files[name] = await this.upload(kind, source, source.size); }
      return files[name];
    };
    const cover = await put(jpeg ? 'jpg' : 'webp', jpeg ? 'jpeg' : 'image', () => (jpeg ? job.jpeg() : thumbnail));
    const key = /%2F(\w{20})\.(?:webp|jpg)/.exec(cover.url)?.[1];
    if (key && !keys.includes(key)) keys.push(key);
    const clip = video ? await put(light ? 'light' : 'clip', 'video', () => (light ? job.light() : video)) : null;
    const overlays = caption
      ? [Locket.overlay({ caption, icon: icon || null, colors: colors.map(c => c.toUpperCase()), textColor: textColor.toUpperCase() })]
      : [];
    return {
      thumbnail_url: cover.url, overlays, sent_to_self_only: to === 'self', sent_to_all: to === 'friends',
      recipients: Array.isArray(to) ? to : [], md5: (way >= 'B' && clip?.md5) || this.sent.md5,
      ...(clip && { video_url: clip.url }), ...(way >= 'B' && { caption: caption || '' }),
    };
  }
  /** Gửi lại bài vừa rồi; turn: lần gửi lại thứ mấy, video thì mỗi lần một cách. Tệp đã nằm trên Locket thì không tải lên lần nữa. Chỉ gọi sau khi landed() nói là chưa có bài. */
  async again(turn = 0) {
    this.posting = true;
    try {
      const ways = Locket.ways(this.sent.job.video), way = this.sent.way = ways[turn % ways.length];
      let payload;
      try { payload = await this.shape(way); } catch (error) { throw Object.assign(error, { skipped: true }); } // chưa gửi gì: bỏ qua cách này
      return await this.publish(payload, { again: true });
    } finally { this.posting = false; }
  }
  async publish(payload, extra) {
    const result = await this.api('postMomentV2', payload, 45, extra);
    const data = result.data ?? result;
    if (!data || typeof data !== 'object' || failed(data)) throw new LocketError('rejected', 'Locket từ chối bài đăng.');
    const id = data.canonical_uid || data.id || null;
    if (id) this.posted.add(id);
    if (id && payload.video_url) try { localStorage.setItem('kc.cach-video', this.sent.way); } catch (_) { /* không nhớ được thì lần sau thử lại từ đầu */ }
    return { id, everyone: data.sent_to_all === true };
  }

  /** Không rõ bài vừa gửi đã tới chưa thì tìm nó trong các bài của mình. Trả về mã bài; null là đã xem kỹ mà không thấy; undefined là không xem được. */
  async landed() {
    const { keys, at } = this.sent, page = await this.moments({ from: this.session.uid, size: 6 });
    const mine = page.items.filter(post => post.user === this.session.uid && !this.posted.has(post.id));
    // Ảnh mang tên tệp mình đặt thì so đúng tên; chỉ khi Locket đã đổi tên tệp mới đoán theo giờ đăng.
    const named = post => /thumbnails%2F\w{20}\.(webp|jpg)/.test(post.photo || '');
    const found = mine.find(post => keys.some(key => post.photo?.includes(key))) || mine.find(post => !named(post) && Date.parse(post.at) >= at - 5000);
    if (found) this.posted.add(found.id);
    return found ? found.id : page.short ? undefined : null;
  }
}
