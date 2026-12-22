// Kết nối Locket, chuyển từ thư viện Python "locketbao" (không chính thức).
import { call } from './bridge.js';

const API_KEY = 'AIzaSyCQngaaXQIfJaH0aS2l7REgIjD7nL431So';
const APP_ID = '1:641029076083:ios:cc8eb46290d69b234fa606';
const AUTH_URL = 'https://identitytoolkit.googleapis.com/v1/accounts';
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token';
const API = 'https://api.locketcamera.com';
const IMG_URL = 'https://firebasestorage.googleapis.com/v0/b/locket-img/o';
const VIDEO_URL = 'https://firebasestorage.googleapis.com/v0/b/locket-video/o';
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/locket-4252a/databases/(default)/documents';
const BUNDLE = 'com.locket.Locket';
const VERSION = '2.68.0';
const BUILD = '2523';
const MODELS = [
  ['iPhone14_2', '17.4.1'], ['iPhone14_5', '17.5.1'], ['iPhone15_2', '17.6.1'],
  ['iPhone15_3', '18.0.1'], ['iPhone16_1', '18.1.0'],
];
const SESSION_KEY = 'session';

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
    throw new LocketError('network', 'Không kết nối được. Kiểm tra mạng rồi thử lại.');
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

const failed = value => Boolean(value?.error || value?.errors || value?.success === false
  || (Number.isInteger(value?.status) && value.status >= 400));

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

export class Locket {
  constructor() {
    this.session = null;
    this.remember = false;
    this.refreshing = null;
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

  async api(endpoint, payload = {}, timeout = 30) {
    const token = await this.token();
    const d = this.session.device;
    const analytics = {
      ios_version: `${VERSION}.${BUILD}`,
      experiments: Object.fromEntries([['flag_18', '1203'], ['flag_7', '800'], ['flag_10', '505']]
        .map(([k, v]) => [k, { '@type': 'type.googleapis.com/google.protobuf.Int64Value', value: v }])),
      installation_id: d.installationId, platform: 'ios',
    };
    const response = await send({
      url: `${API}/${endpoint}`, method: 'POST', timeout,
      headers: this.headers({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' }),
      body: JSON.stringify({ data: { ...payload, analytics } }),
    });
    if (response.status === 401) throw new LocketError('auth', 'Phiên đã hết hạn. Hãy đăng nhập lại.', 401);
    if (response.status < 200 || response.status >= 300) throw new LocketError('rejected', `Máy chủ Locket báo lỗi (${response.status}).`, response.status);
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

  async friendIds() {
    const base = `${FIRESTORE}/users/${encodeURIComponent(this.session.uid)}/friends`;
    const ids = new Set();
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
        if (id) ids.add(id);
      }
      page = data.nextPageToken;
      if (!page) return [...ids];
    }
    throw new LocketError('response', 'Danh sách bạn bè chưa tải hết.');
  }

  /* ---------- Nhắn tin ---------- */

  async firestore(path, query = '', base = FIRESTORE) {
    const response = await send({
      url: `${base}/${path.map(encodeURIComponent).join('/')}${query}`, method: 'GET', timeout: 15,
      headers: { Authorization: `Bearer ${await this.token()}` },
    });
    if (response.status === 401) throw new LocketError('auth', 'Phiên đã hết hạn. Hãy đăng nhập lại.', 401);
    const data = parse(response);
    if (response.status !== 200 || failed(data)) throw new LocketError('rejected', `Chưa tải được tin nhắn (${response.status}).`, response.status);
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

  /** clientToken giữ nguyên khi gửi lại, để máy chủ nhận ra cùng một tin. */
  async sendMessage(receiver, text, clientToken, moment = null) {
    const result = await this.api('sendChatMessageV2', {
      receiver_uid: receiver, msg: text || '\u200b', moment_uid: moment, from_memory: false,
      intensity: { value: '0', '@type': 'type.googleapis.com/google.protobuf.Int64Value' }, client_token: clientToken,
    });
    return result.data?.conversation_uid || null;
  }

  /**
   * Đưa ảnh lên để gắn vào tin nhắn, chỉ cho đúng một người nhận.
   * Không dùng được chế độ "chỉ mình tôi": người nhận sẽ thấy "Locket này đã bị xóa".
   * Đăng xong đọc lại phạm vi người xem; nếu Locket mở cho mọi người thì xóa ngay.
   */
  async chatPhoto(thumbnail, receiver) {
    if (!receiver) throw new Error('Thiếu người nhận.');
    const id = await this.post({ thumbnail, video: null, caption: '', icon: '', colors: [], textColor: '#FFFFFF', private: false, only: receiver });
    if (id && (await this.audience(id)) === 'all') {
      await this.deleteMoment(id);
      const error = new LocketError('rejected', 'Locket mở ảnh này cho mọi người nên app đã xóa ngay.');
      error.leaked = true;
      throw error;
    }
    return id;
  }

  /** 'all' | 'limited' | null (không đọc được). Lấy từ lịch sử bài của chính mình. */
  async audience(moment) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const data = await this.firestore(['history', this.session.uid, 'entries'], `?pageSize=8&orderBy=${encodeURIComponent('date desc')}`, FIRESTORE.replace('(default)', 'locket'));
        const row = (data.documents || []).map(doc => ({ id: String(doc.name).split('/').pop(), ...plain(doc.fields) })).find(r => r.canonical_uid === moment || r.id === moment);
        if (row) return typeof row.sent_to_all === 'boolean' ? (row.sent_to_all ? 'all' : 'limited') : null;
      } catch (error) { if (error.kind === 'auth') throw error; return null; }
      await new Promise(resolve => setTimeout(resolve, 600));
    }
    return null;
  }

  deleteMoment(moment) { return this.api('deleteMomentV2', { moment_uid: moment, canonical_uid: moment }); }

  markRead(conversation) { return this.api('markAsRead', { conversation_uid: conversation, send_read_receipt: true }); }
  deleteMessage(conversation, message) { return this.api('deleteChatMessage', { conversation_uid: conversation, message_uid: message }); }
  react(conversation, message, emoji) {
    const target = { conversation_id: conversation, message_id: message };
    return emoji ? this.api('sendChatMessageReaction', { ...target, emoji }) : this.api('removeChatMessageReaction', target);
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
    const contentType = video ? 'video/mp4' : 'image/webp';
    const path = `users/${uid}/moments/${video ? 'videos' : 'thumbnails'}/${randomId(20)}.${video ? 'mp4' : 'webp'}`;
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
    let download = crypto.randomUUID();
    try { download = JSON.parse(done.data).downloadTokens?.split(',')[0] || download; } catch (_) { /* giữ mã tạm */ }
    return `${base}/${encoded}?alt=media&token=${download}`;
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
   * onStage('upload' | 'post') cho biết đã tới đâu; sau 'post' thì không được tự gửi lại.
   */
  async post({ thumbnail, video, caption, icon, colors, textColor, private: onlyMe, only = null }, onStage) {
    if (only && onlyMe) throw new Error('Người nhận không hợp lệ.');
    onStage?.('upload');
    const thumbnailUrl = await this.upload('image', thumbnail, thumbnail.size);
    const videoUrl = video ? await this.upload('video', video, video.size) : null;
    const overlays = caption
      ? [Locket.overlay({ caption, icon: icon || null, colors: colors.map(c => c.toUpperCase()), textColor: textColor.toUpperCase() })]
      : [];
    const payload = {
      thumbnail_url: thumbnailUrl, overlays, sent_to_self_only: onlyMe, sent_to_all: !onlyMe && !only,
      recipients: only ? [only] : [], md5: `${randomHex(32)}_${Math.floor(Date.now() / 1000)}`,
    };
    if (videoUrl) payload.video_url = videoUrl;
    onStage?.('post');
    const result = await this.api('postMomentV2', payload, 45);
    const data = result.data ?? result;
    if (!data || typeof data !== 'object' || failed(data)) throw new LocketError('rejected', 'Locket từ chối bài đăng.');
    return data.canonical_uid || data.id || null;
  }
}
