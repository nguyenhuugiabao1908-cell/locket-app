// Locket giả cho bản web: node tests/web-upstream.mjs <cổng>. Worker gọi tới /<tên máy chủ>/<đường dẫn>.
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
const log = [], flags = {}; let count = 0;
const part = data => Buffer.from(JSON.stringify(data)).toString('base64url');
const token = uid => `${part({ alg: 'none' })}.${part({ user_id: uid, email: 'baonguyen@example.com' })}.ky`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const value = v => (Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v });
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
  if (host === 'securetoken.googleapis.com') return send({ id_token: token('uid-me'), refresh_token: 'R2', expires_in: '3600' });
  if (path.endsWith(':lookup')) return send({ users: [{ email: 'baonguyen@example.com', photoUrl: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/me?alt=media' }] });
  if (path === '/fetchUserV2') { const uid = JSON.parse(body).data.user_uid; return send({ result: { data: uid === 'uid-me' ? { uid, first_name: 'Bảo', last_name: 'Nguyễn' } : { uid, first_name: `Bạn ${uid.slice(-1)}` }, status: 200 } }); }
  if (host === 'firestore.googleapis.com') return send(path.endsWith('/friends') ? { documents: [0, 1, 2].map(i => ({ name: `x/friends/uid-${i}`, fields: { uid: value(`uid-${i}`) } })) } : { documents: [] });
  if (host === 'firebasestorage.googleapis.com') {
    if (request.method === 'GET') return send(png, 200, { 'content-type': 'image/png' });
    if (!url.searchParams.has('upload_id')) return flags.uploadFails ? send({}, 403) : send({}, 200, { 'x-goog-upload-url': `https://${host}${path}?uploadType=resumable&upload_id=${++count}` });
    writeFileSync(`/tmp/webtest/gui-${count}.${path.includes('locket-video') ? 'mp4' : 'webp'}`, body); return send({ downloadTokens: `T${count}` });
  }
  if (path === '/postMomentV2') return flags.rejects ? send({ error: { message: 'x' } }, 400) : send({ result: { data: { canonical_uid: 'moment-1' }, status: 200 } });
  return send({ result: { data: {}, status: 200 } });
}).listen(Number(process.argv[2]), '127.0.0.1');
