// Locket giả cho bản web: node tests/web-upstream.mjs <cổng>. Worker gọi tới /<tên máy chủ>/<đường dẫn>.
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
const log = [], flags = {}; let count = 0;
const part = data => Buffer.from(JSON.stringify(data)).toString('base64url');
const token = uid => `${part({ alg: 'none' })}.${part({ user_id: uid, email: flags.email || 'baonguyen@example.com' })}.ky`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const value = v => (Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v });
// Bài của bạn bè: 40 bài, bài thứ tư là video, bài thứ sáu là của mình.
const store = (name, kind = 'img') => `https://firebasestorage.googleapis.com/v0/b/locket-${kind}/o/users%2Fx%2Fmoments%2F${name}?alt=media&token=t`;
const posts = Array.from({ length: 40 }, (_, i) => ({ name: `projects/locket-4252a/databases/locket/documents/history/uid-me/entries/b${i}`, fields: {
  canonical_uid: value(`b${i}`), user: value(i === 5 ? 'uid-me' : `uid-${i % 3}`), date: { timestampValue: new Date(Date.now() - i * 5400_000 - 60_000).toISOString() }, thumbnail_url: value(store(`b${i}.webp`)),
  ...(i === 3 && { video_url: value(store('b3.mp4', 'video')) }), caption: value(i % 2 ? '' : `Bài số ${i}`) } }));
createServer(async (request, response) => {
  const chunks = []; for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks), url = new URL(request.url, 'http://x');
  const [, host, ...rest] = url.pathname.split('/'), path = `/${rest.join('/')}`;
  const send = (data, status = 200, headers = {}) => { response.writeHead(status, { 'content-type': 'application/json', ...headers }); response.end(Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  if (host === '_log') return send(log);
  if (host === '_flags') { Object.assign(flags, JSON.parse(body)); return send(flags); }
  if (host === '_khoa') return send({ khoa: Boolean(flags.khoa), loiNhan: 'Nghỉ Tết nha' });
  log.push({ host, path, search: url.search, method: request.method, headers: request.headers, size: body.length, body: body.length < 3000 ? body.toString() : '' });
  if (path.endsWith(':signInWithPassword')) { const b = JSON.parse(body); return b.password === 'dung-mat-khau' ? send({ localId: 'uid-me', email: b.email, idToken: token('uid-me'), refreshToken: 'R1', expiresIn: '3600' }) : send({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400); }
  if (host === 'securetoken.googleapis.com') return send({ id_token: token('uid-me'), refresh_token: 'R2', expires_in: '3600', user_id: 'uid-me' });
  if (path === '/getLatestMomentV2') return send({ result: { data: [], streak: { count: 6, last_updated_yyyymmdd: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10).replaceAll('-', '') }, status: 200 } });
  if (path === '/getMomentViews') return send({ result: { data: { moment_views: [{ user: 'uid-1', viewed_at: { _seconds: Math.floor(Date.now() / 1000) - 600 } }, { user: 'uid-2', viewed_at: { _seconds: Math.floor(Date.now() / 1000) - 60 } }] }, status: 200 } });
  if (path === '/deleteMomentV2') { const { moment_uid: id } = JSON.parse(body).data, at = posts.findIndex(p => p.fields.canonical_uid.stringValue === id); if (at >= 0) posts.splice(at, 1); return send({ result: { data: [id], status: 200 } }); }
  if (path.endsWith('/reactions')) return send({ documents: [{ name: 'x/r/1', fields: { user: value('uid-2'), string: value('😍'), intensity: value(900), created_at: { timestampValue: new Date().toISOString() } } }] });
  if (path.endsWith(':lookup')) return send({ users: [{ email: 'baonguyen@example.com', photoUrl: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/me?alt=media' }] });
  if (path === '/fetchUserV2') { const uid = JSON.parse(body).data.user_uid; return send({ result: { data: uid === 'uid-me' ? { uid, first_name: 'Bảo', last_name: 'Nguyễn' } : { uid, first_name: `Bạn ${uid.slice(-1)}` }, status: 200 } }); }
  if (path.includes('/databases/locket/documents/history/uid-me')) {
    if (path.endsWith('/entries')) return send({ documents: posts.slice(0, Number(url.searchParams.get('pageSize'))) });
    const q = JSON.parse(body).structuredQuery, who = q.where?.fieldFilter.value.stringValue, list = posts.filter(p => !who || p.fields.user.stringValue === who);
    const after = q.startAt ? list.findIndex(p => p.name === q.startAt.values[1].referenceValue) + 1 : 0;
    return send(list.slice(after, after + q.limit).map(document => ({ document })));
  }
  if (host === 'firestore.googleapis.com') return send(path.endsWith('/friends') ? { documents: [0, 1, 2].map(i => ({ name: `x/friends/uid-${i}`, fields: { uid: value(`uid-${i}`) } })) } : { documents: [] });
  if (host === 'firebasestorage.googleapis.com') {
    if (request.method === 'GET' && path.includes('locket-video')) return send(Buffer.concat([Buffer.from('\0\0\0\x18ftypmp42'), Buffer.alloc(3_000_000, 7)]), 200, { 'content-type': 'video/mp4' });
    if (request.method === 'GET') return send(png, 200, { 'content-type': 'image/png' });
    if (!url.searchParams.has('upload_id')) return flags.uploadFails ? send({}, 403) : send({}, 200, { 'x-goog-upload-url': `https://${host}${path}?uploadType=resumable&upload_id=${++count}` });
    writeFileSync(`/tmp/webtest/gui-${count}.${path.includes('locket-video') ? 'mp4' : 'webp'}`, body); return send({ downloadTokens: `T${count}` });
  }
  if (path === '/postMomentV2') return flags.rejects ? send({ error: { message: 'x' } }, 400) : send({ result: { data: { canonical_uid: 'moment-1' }, status: 200 } });
  return send({ result: { data: {}, status: 200 } });
}).listen(Number(process.argv[2]), '127.0.0.1');
