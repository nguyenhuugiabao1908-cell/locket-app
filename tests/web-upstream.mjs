// Locket giả cho bản web: node tests/web-upstream.mjs <cổng>. Worker gọi tới /<tên máy chủ>/<đường dẫn>.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const log = [], flags = {}; let count = 0;
const part = data => Buffer.from(JSON.stringify(data)).toString('base64url');
// Phiên đăng nhập ký thật như Google, để máy chủ kiểm tra được chữ ký khi Chụp chung.
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 }), other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const sign = (claims, header = {}, key = pair.privateKey) => { const text = `${part({ alg: 'RS256', kid: 'khoa-thu', typ: 'JWT', ...header })}.${part(claims)}`; return `${text}.${createSign('RSA-SHA256').update(text).sign(key).toString('base64url')}`; };
const MAILS = { 'ban1@example.com': 'uid-1', 'ban2@example.com': 'uid-2', 'ban3@example.com': 'uid-3' }, uidOf = mail => MAILS[mail] || 'uid-me';
const claims = (uid, more = {}) => { const now = Math.floor(Date.now() / 1000); return { iss: 'https://securetoken.google.com/locket-4252a', aud: 'locket-4252a', auth_time: now - 60, iat: now - 5, exp: now + 3600, sub: uid, user_id: uid, email: Object.keys(MAILS).find(mail => MAILS[mail] === uid) || flags.email || 'baonguyen@example.com', ...more }; };
const token = uid => sign(claims(uid));
const FORGED = { chuky: uid => sign(claims(uid), {}, other.privateKey), duan: uid => sign(claims(uid, { aud: 'du-an-khac', iss: 'https://securetoken.google.com/du-an-khac' })), hethan: uid => sign(claims(uid, { exp: Math.floor(Date.now() / 1000) - 10 })), khoala: uid => sign(claims(uid), { kid: 'khoa-la' }, other.privateKey), khongky: uid => `${part({ alg: 'none', kid: 'khoa-thu' })}.${part(claims(uid))}.`, sua: uid => { const [a, , c] = token('uid-2').split('.'); return `${a}.${part(claims(uid))}.${c}`; } };
const callerOf = request => { try { return JSON.parse(Buffer.from(request.headers.authorization.split('.')[1], 'base64url')).user_id; } catch (_) { return ''; } };
const talks = []; // tin nhắn riêng: { id, sender, receiver, text, at }
const talkOf = (a, b) => `c-${[a, b].sort().join('-')}`;
// Kết bạn: mọi tài khoản thử dùng chung, nên máy này gửi lời mời là máy kia thấy. Mã mời: 'M' + 27 chữ số + đuôi, uid-me là toàn số 9.
const NAMES = { 'uid-me': 'baonguyen', 'uid-3': 'minhanh.05', 'uid-4': 'kiet_2k' }, REAL = { 'uid-3': 'Minh Anh', 'uid-4': 'Tuấn Kiệt' }; // Locket trả tên của người lạ y như của bạn bè
const bonds = { 'uid-me': ['uid-0', 'uid-1', 'uid-2'], 'uid-1': ['uid-me', 'uid-0'], 'uid-2': ['uid-me', 'uid-0'], 'uid-3': [], 'uid-4': [] }, asks = [];
const inviteFor = uid => `M${(uid === 'uid-me' ? '9' : uid.split('-')[1]).padStart(27, uid === 'uid-me' ? '9' : '0')}abcXYZ`, invited = code => (/^M9{27}/.test(code) ? 'uid-me' : `uid-${Number(/^M(\d{27})/.exec(code)?.[1])}`);
function bond(what, me, { user_uid: uid, direction, invite_token: code }) {
  if (what === 'fetchUserForInviteToken') return bonds[invited(code)] ? { data: { user: { uid: invited(code) } }, status: 200 } : { errors: ['gone'], status: 404 };
  const cut = (from, to) => { const at = asks.findIndex(ask => ask.from === from && ask.to === to); return at >= 0 && asks.splice(at, 1).length > 0; };
  if (what === 'sendFriendRequest') { if (!asks.some(ask => ask.from === me && ask.to === uid)) asks.push({ from: me, to: uid, at: new Date().toISOString() }); return { data: {}, status: 200 }; }
  if (what === 'deleteFriendRequest') { cut(...(direction === 'incoming' ? [uid, me] : [me, uid])); return {}; }
  if (what === 'acceptFriendRequest') { if (!cut(uid, me)) return { errors: ['no request'], status: 404 }; bonds[me].push(uid); bonds[uid].push(me); return { data: { user_uid: uid } }; }
  bonds[me] = bonds[me].filter(id => id !== uid); bonds[uid] = bonds[uid]?.filter(id => id !== me); return { data: null }; // removeFriend
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const value = v => (Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v });
// Bài của bạn bè: 40 bài, bài thứ tư là video, bài thứ sáu là của mình.
const store = (name, kind = 'img') => `https://firebasestorage.googleapis.com/v0/b/locket-${kind}/o/users%2Fx%2Fmoments%2F${name}?alt=media&token=t`;
const posts = Array.from({ length: 40 }, (_, i) => ({ name: `projects/locket-4252a/databases/locket/documents/history/uid-me/entries/b${i}`, fields: {
  canonical_uid: value(`b${i}`), user: value(i === 5 ? 'uid-me' : `uid-${i % 3}`), date: { timestampValue: new Date(Date.now() - i * 5400_000 - 60_000).toISOString() }, thumbnail_url: value(store(`b${i}.webp`)),
  ...(i === 3 && { video_url: value(store('b3.mp4', 'video')) }), caption: value(i % 2 ? '' : `Bài số ${i}`) } }));
// Một năm bài của chính mình, chỉ có khi bật flags.nam: để thử màn Nhìn lại.
const YEAR = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear(), first = +new Date(YEAR, 0, 1), late = Math.min(Date.now(), +new Date(YEAR + 1, 0, 1));
const year = Array.from({ length: 36 }, (_, i) => ({ name: `projects/locket-4252a/databases/locket/documents/history/uid-me/entries/n${i}`, fields: { canonical_uid: value(`n${i}`), user: value('uid-me'), date: { timestampValue: new Date(late - (i + 0.5) * (late - first) / 36).toISOString() }, thumbnail_url: value(store(`n${i}.webp`)), caption: value(i % 4 ? '' : `Khoảnh khắc ${i}`) } }));
createServer(async (request, response) => {
  const chunks = []; for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks), url = new URL(request.url, 'http://x');
  const [, host, ...rest] = url.pathname.split('/'), path = `/${rest.join('/')}`;
  const send = (data, status = 200, headers = {}) => { response.writeHead(status, { 'content-type': 'application/json', ...headers }); response.end(Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  if (host === '_log') return send(log);
  if (host === '_flags') { Object.assign(flags, JSON.parse(body)); return send(flags); }
  if (host === '_keys') return send({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), use: 'sig', alg: 'RS256', kid: 'khoa-thu' }] }, 200, { 'cache-control': 'public, max-age=20000' });
  if (host === '_token') { const uid = url.searchParams.get('uid'), kind = url.searchParams.get('gia'); return send({ token: kind ? FORGED[kind](uid) : token(uid) }); }
  if (host === '_khoa') return send({ khoa: Boolean(flags.khoa), loiNhan: 'Nghỉ Tết nha' });
  // Nơi phát thông báo giả: ghi lại nguyên gói tin để phần thử mở ra xem. flags.push: mã trả lời của từng địa chỉ.
  if (/^(web\.push\.apple\.com|fcm\.googleapis\.com)$/.test(host)) { log.push({ host, path, method: request.method, headers: request.headers, raw: body.toString('base64') }); await new Promise(r => setTimeout(r, flags.slowPush || 0)); return send({}, flags.push?.[path] || 201); }
  log.push({ host, path, search: url.search, method: request.method, headers: request.headers, size: body.length, body: body.length < 3000 ? body.toString() : '' });
  if (path.endsWith(':signInWithPassword')) { const b = JSON.parse(body); return b.password === 'dung-mat-khau' ? send({ localId: uidOf(b.email), email: b.email, idToken: token(uidOf(b.email)), refreshToken: `R1.${uidOf(b.email)}`, expiresIn: '3600' }) : send({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400); }
  if (host === 'securetoken.googleapis.com') { const uid = /R\d\.([\w-]+)/.exec(body.toString())?.[1] || 'uid-me'; return send({ id_token: token(uid), refresh_token: `R2.${uid}`, expires_in: '3600', user_id: uid }); }
  if (path === '/getLatestMomentV2') return send({ result: { data: [], streak: { count: 6, last_updated_yyyymmdd: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10).replaceAll('-', '') }, status: 200 } });
  if (path === '/getMomentViews') return send({ result: { data: { moment_views: [{ user: 'uid-1', viewed_at: { _seconds: Math.floor(Date.now() / 1000) - 600 } }, { user: 'uid-2', viewed_at: { _seconds: Math.floor(Date.now() / 1000) - 60 } }] }, status: 200 } });
  if (path === '/deleteMomentV2') { const { moment_uid: id } = JSON.parse(body).data, at = posts.findIndex(p => p.fields.canonical_uid.stringValue === id); if (at >= 0) posts.splice(at, 1); return send({ result: { data: [id], status: 200 } }); }
  if (path.endsWith('/reactions')) return send({ documents: [{ name: 'x/r/1', fields: { user: value('uid-2'), string: value('😍'), intensity: value(900), created_at: { timestampValue: new Date().toISOString() } } }] });
  if (path.endsWith(':lookup')) return send({ users: [{ email: 'baonguyen@example.com', photoUrl: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/me?alt=media' }] });
  if (path === '/fetchUserV2') { const uid = JSON.parse(body).data.user_uid; return send({ result: { data: { uid, ...(uid === 'uid-me' ? { first_name: 'Bảo', last_name: 'Nguyễn' } : { first_name: REAL[uid] || `Bạn ${uid.slice(-1)}` }), ...(NAMES[uid] && { username: NAMES[uid] }) }, status: 200 } }); }
  if (/^\/(sendFriendRequest|acceptFriendRequest|deleteFriendRequest|removeFriend|fetchUserForInviteToken)$/.test(path)) return path === '/sendFriendRequest' && flags.khoaMoi ? send({ error: { message: 'Unauthenticated', status: 'UNAUTHENTICATED' } }, 401) : send({ result: bond(path.slice(1), callerOf(request), JSON.parse(body).data) });
  // Trang công khai locket.cam/<tên>. flags.trang: mã lỗi mà trang trả về; flags.kieu: cách trang ghi link mời.
  if (host === 'locket.cam') {
    const uid = Object.keys(NAMES).find(id => NAMES[id] === decodeURIComponent(path.slice(1))), link = uid && `https://locket.camera/invites/${inviteFor(uid)}`;
    if (flags.kieu === 'chuyen' && uid) { response.writeHead(302, { location: `/${link.slice(8)}?type=x` }); return response.end(); }
    response.writeHead(flags.trang || (uid ? 200 : 404), { 'content-type': 'text/html' });
    return response.end(!uid || flags.trang ? '<html>Not found</html>' : flags.kieu === 'json' ? `<script>{"url":"${link.replaceAll('/', '\\/')}"}</script>` : `<html><a href="https://locket.onelink.me/x?deep_link_value=${flags.kieu === 'hai' ? encodeURIComponent(encodeURIComponent(link)) : encodeURIComponent(link)}%3Ftype%3DUsernameLink">Add</a></html>`);
  }
  if (path.includes('/databases/locket/documents/history/uid-me')) {
    if (path.endsWith('/entries')) return send({ documents: posts.slice(0, Number(url.searchParams.get('pageSize'))) });
    const q = JSON.parse(body).structuredQuery, who = q.where?.fieldFilter.value.stringValue, list = flags.nam && who === 'uid-me' ? year : posts.filter(p => !who || p.fields.user.stringValue === who);
    const after = q.startAt ? list.findIndex(p => p.name === q.startAt.values[1].referenceValue) + 1 : 0;
    return send(list.slice(after, after + q.limit).map(document => ({ document })));
  }
  if (path === '/sendChatMessageV2') { const data = JSON.parse(body).data, sender = callerOf(request); talks.push({ id: `m${talks.length}`, sender, receiver: data.receiver_uid, text: data.msg, token: data.client_token, at: new Date().toISOString() }); return send({ result: { data: { conversation_uid: talkOf(sender, data.receiver_uid) }, status: 200 } }); }
  if (/\/users\/[\w-]+\/conversations$/.test(path)) {
    const me = path.split('/').at(-2), mine = talks.filter(t => t.sender === me || t.receiver === me), last = new Map(mine.map(t => [talkOf(t.sender, t.receiver), t]));
    return send({ documents: [...last].map(([id, t]) => ({ name: `x/conversations/${id}`, fields: { members: value([t.sender, t.receiver]), unread_count: value(t.receiver === me ? 1 : 0), latest_message: { mapValue: { fields: { body: value(t.text), sender: value(t.sender), created_at: { timestampValue: t.at } } } } } })) });
  }
  const tally = /\/conversations\/(c-[\w-]+):runAggregationQuery$/.exec(path)?.[1];
  if (tally) return send([{ result: { aggregateFields: { n: { integerValue: String(talks.filter(t => talkOf(t.sender, t.receiver) === tally).length) } } } }]);
  if (/\/conversations\/c-[\w-]+\/messages$/.test(path)) { const id = path.split('/').at(-2); return send({ documents: talks.filter(t => talkOf(t.sender, t.receiver) === id).reverse().map(t => ({ name: `x/messages/${t.id}`, createTime: t.at, fields: { body: value(t.text), sender: value(t.sender), client_token: value(t.token || ''), created_at: { timestampValue: t.at } } })) }); }
  const listOf = /\/users\/([\w-]+)\/(friends|incoming_friend_requests|outgoing_friend_requests)$/.exec(path);
  if (listOf?.[2] === 'friends') return send({ documents: (bonds[listOf[1]] || bonds['uid-me']).map(uid => ({ name: `x/friends/${uid}`, createTime: '2026-06-01T03:00:00.123456Z', fields: { uid: value(uid) } })) });
  if (listOf) { const mine = listOf[2].startsWith('in') ? 'to' : 'from'; return send({ documents: asks.filter(ask => ask[mine] === listOf[1]).map(ask => ({ name: `x/${listOf[2]}/${ask[mine === 'to' ? 'from' : 'to']}`, createTime: ask.at, fields: { requesting_user: value(ask.from), requested_user: value(ask.to), created_at: { timestampValue: ask.at } } })) }); }
  if (host === 'firestore.googleapis.com') return send({ documents: [] });
  if (host === 'firebasestorage.googleapis.com') {
    if (request.method === 'GET' && path.includes('locket-video')) return send(Buffer.concat([Buffer.from('\0\0\0\x18ftypmp42'), Buffer.alloc(3_000_000, 7)]), 200, { 'content-type': 'video/mp4' });
    if (request.method === 'GET' && flags.nam) return send(readFileSync(`/tmp/bai/${/%2Fn(\d+)/.exec(path)?.[1] % 8 || 0}.jpg`), 200, { 'content-type': 'image/jpeg' });
    if (request.method === 'GET') return send(png, 200, { 'content-type': 'image/png' });
    if (!url.searchParams.has('upload_id')) return flags.uploadFails ? send({}, 403) : send({}, 200, { 'x-goog-upload-url': `https://${host}${path}?uploadType=resumable&upload_id=${++count}` });
    writeFileSync(`/tmp/webtest/gui-${count}.${path.includes('locket-video') ? 'mp4' : 'webp'}`, body); return send({ downloadTokens: `T${count}`, md5Hash: createHash('md5').update(body).digest('base64') });
  }
  if (!flags.luu) while (posts[0].name.startsWith('x/entries/luu')) posts.shift();
  if (path === '/postMomentV2' && flags.luu && !flags.hong) posts.unshift({ name: `x/entries/luu${posts.length}`, fields: { canonical_uid: value(`luu${posts.length}`), user: value('uid-me'), date: { timestampValue: new Date().toISOString() }, thumbnail_url: value(JSON.parse(body).data.thumbnail_url) } });
  if (path === '/postMomentV2') return flags.hong ? (flags.hong--, send('<html><title>502 Bad Gateway</title></html>', 502)) : flags.rejects ? send({ error: { message: 'x' } }, 400) : send({ result: { data: { canonical_uid: 'moment-1' }, status: 200 } });
  return send({ result: { data: {}, status: 200 } });
}).listen(Number(process.argv[2]), '127.0.0.1');
