// Đúng là tài khoản đó: kiểm tra chữ ký của phiên đăng nhập Locket.
// Khác với phần nhật ký, những nơi dùng tới đây phải chắc chắn tuyệt đối, vì sai một li là đưa ảnh hay thông báo cho người lạ.
const PROJECT = 'locket-4252a';
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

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

/** Chủ của phiên đăng nhập: { uid, email }, hoặc { wrong: mã lỗi ngắn }. */
async function ownerOf(authorization, env) {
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

/** Người đang gọi: { uid, blocked } khi được vào, hoặc câu trả lời từ chối (trang đang khóa, phiên không hợp lệ, tài khoản bị chặn). blocked: mã những tài khoản bị chặn. */
export async function caller(request, env, { json, fail, gate, mailKey }) {
  const { lock, mails, uids } = await gate(env);
  if (lock.locked) return json(lock, 423);
  let me;
  try { me = await ownerOf(request.headers.get('authorization'), env); } catch (_) { return fail('Chưa kiểm tra được tài khoản. Thử lại sau ít phút nhé.', 503); }
  if (me.wrong) return fail(`Máy chủ chưa nhận ra tài khoản của bạn (${me.wrong}). Đăng xuất rồi đăng nhập lại nhé.`, 401);
  if (uids.has(me.uid) || (me.email && mails.has(mailKey(me.email)))) return fail('Tài khoản này không dùng được ở đây nữa.', 403);
  return { uid: me.uid, blocked: uids };
}

/** App trên iPhone chạy ở địa chỉ riêng này nên là khách khác nguồn; mọi trang web khác đều bị từ chối. */
const APP = 'capacitor://localhost';
/** Trả lời cho chính trang này và cho app, kèm phần đầu mà app (khác nguồn) cần để đọc được câu trả lời. */
export async function serve(request, url, { fail }, methods, answer) {
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site'), app = origin === APP;
  if (!app && ((origin && origin !== url.origin) || (site && site !== 'same-origin'))) return fail('Chỉ dùng được từ trang Khoảnh Khắc.', 403);
  const open = app ? { 'access-control-allow-origin': APP, 'vary': 'origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...open, 'access-control-allow-methods': methods, 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const response = await answer().catch(() => fail('Máy chủ gặp lỗi. Thử lại sau.', 500));
  for (const [name, value] of Object.entries(open)) response.headers.set(name, value);
  return response;
}
