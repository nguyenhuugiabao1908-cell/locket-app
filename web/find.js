// Đổi tên người dùng Locket thành mã mời kết bạn. Locket có trang công khai locket.cam/<tên> để người ta chia sẻ link của mình, trong đó có mã mời.
// Trình duyệt không đọc được trang khác tên miền nên phải nhờ máy chủ. Chỉ trả về mã mời; không ghi lại ai tìm ai.
import { caller, serve } from './owner.js';

const NAME = /^[\w.-]{2,40}$/;
const INVITE = /locket\.cam(?:era)?(?:\\?\/|%(?:25)*2F)invites(?:\\?\/|%(?:25)*2F)([\w-]{20,90})/i; // để trần, trong JSON, hoặc đã mã hóa trong một địa chỉ khác
const AGENT = 'com.locket.Locket/2.68.0 iPhone/18.1.0 hw/iPhone16_1';
const MOST = 600_000; // trang của Locket chỉ vài chục KB; dài hơn mức này thì phần sau không cần đọc

export const find = (request, env, url, helpers) => serve(request, url, helpers, 'POST', () => answer(request, env, helpers));

async function answer(request, env, helpers) {
  const { json, fail, tooMany } = helpers;
  if (request.method !== 'POST') return fail('Không có mục này.', 404);
  if (tooMany(`find-ip:${request.headers.get('cf-connecting-ip') || 'local'}`, 120, 60_000)) return fail('Quá nhiều yêu cầu, chờ một phút nhé.', 429);
  const me = await caller(request, env, helpers);
  if (me instanceof Response) return me;
  if (tooMany(`find:${me.uid}`, 40, 600_000)) return fail('Bạn tìm hơi nhiều rồi, nghỉ vài phút rồi tìm tiếp nhé.', 429);
  const { name } = await request.json().catch(() => ({}));
  if (typeof name !== 'string' || !NAME.test(name)) return fail('Tên người dùng không hợp lệ.', 400);

  let page;
  try {
    page = await fetch(`${env.TEST_UPSTREAM ? `${env.TEST_UPSTREAM}/locket.cam` : 'https://locket.cam'}/${encodeURIComponent(name)}`, { headers: { 'user-agent': AGENT, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(12_000) });
  } catch (_) { return fail('Trang của Locket không trả lời (L0). Thử lại sau nhé.', 502); }
  // Mã mời nằm trong nội dung trang, hoặc ngay trên địa chỉ mà trang chuyển tới.
  const token = INVITE.exec(`${page.url}\n${(await page.text().catch(() => '')).slice(0, MOST)}`)?.[1];
  if (token) return json({ token });
  return page.ok || page.status === 404 || page.status === 410 ? json({ token: null }) : fail(`Trang của Locket chưa trả lời (L${page.status}). Thử lại sau nhé.`, 502);
}
