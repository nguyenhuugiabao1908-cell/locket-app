// Báo chụp chung ra màn hình khóa: bật, tắt, gửi thử. Chỉ bản web đã thêm vào màn hình chính nhận được (web/client/push.js);
// app cài bằng chứng chỉ riêng thì Apple không cho nhận thông báo, nên ở đó chỉ hướng dẫn sang bản web.
import { $, ask, modalState, toast } from './ui.js';
import { call, can } from './bridge.js';
import { person, watchPeople } from './people.js';

let env = null;          // { locket, friends(), site(), changed() }
let state = '';          // 'on' | 'off' | 'denied' | 'install' | 'old' | 'none', hoặc 'app' khi đang ở app iPhone
const token = () => env.locket.token();
const me = () => env.locket.session?.uid || '';
const LABELS = { on: 'Đang bật', off: 'Đang tắt', denied: 'Đang bị chặn', install: 'Chưa bật', old: 'Cần iOS 16.4', app: 'Bản web' };

/** Đang báo ra màn hình khóa của máy này. */
export const bellOn = () => state === 'on';
/** Có thể mời bật không: trình duyệt nào không nhận được thông báo thì thôi, khỏi nhắc. */
export const bellOffer = () => ['off', 'install'].includes(state);
function set(next) {
  state = next;
  $('bellRow').hidden = !LABELS[state];
  $('bellLabel').textContent = LABELS[state] || '';
  if (state === 'on') names();
  env.changed();
}
async function check() { set(can('bellState') ? (await call('bellState', { uid: me() }).catch(() => ({}))).state || 'none' : 'app'); }

let naming = 0;
/** Cất tên bạn bè trên máy này để thông báo gọi được tên. */
function names() {
  clearTimeout(naming);
  naming = setTimeout(() => { if (state === 'on') call('bellNames', { uid: me(), list: Object.fromEntries(env.friends().map(({ uid }) => [uid, (person(uid).first || person(uid).name || '').trim()]).filter(([, name]) => name)) }).catch(() => {}); }, 1500);
}

const about = { sticker: 'tenlua', around: ['tim', 'sao', 'may', 'no'] };
const DENIED = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'Mở Cài đặt của iPhone → Thông báo → Khoảnh Khắc, bật "Cho phép thông báo" rồi quay lại đây.' : 'Bấm biểu tượng cạnh địa chỉ trang, cho phép Thông báo rồi tải lại trang.');
/** Bấm vào dòng "Báo chụp chung" ở Menu hoặc lời nhắc ở màn chờ. */
export async function openBell() {
  if (state === 'app') {
    const copy = await ask({ ...about, title: 'Chỉ có trên bản web', text: 'App cài bằng chứng chỉ riêng không nhận được thông báo của Apple. Muốn được báo ra màn hình khóa thì mở bản web bằng Safari, thêm vào màn hình chính rồi bật ở đó.', note: env.site(), actions: [['Chép link bản web', true, 'primary'], ['Đóng', false]] });
    if (copy) try { await navigator.clipboard.writeText(env.site()); toast('Đã chép link.'); } catch (_) { toast(env.site()); }
    return;
  }
  if (state === 'install') {
    if (await ask({ ...about, title: 'Thêm vào màn hình chính trước nhé', text: 'iPhone chỉ báo ra màn hình khóa cho trang đã nằm ngoài màn hình chính. Thêm xong, mở Khoảnh Khắc từ đó rồi bật ở Menu.', actions: [['Xem cách thêm', true, 'primary'], ['Để sau', false]] })) call('bellGuide');
    return;
  }
  if (state === 'denied' || state === 'old') return void await ask({ ...about, sticker: 'mua', title: state === 'old' ? 'Cần iOS 16.4 trở lên' : 'Máy đang chặn thông báo', text: state === 'old' ? 'Cập nhật iPhone rồi mở lại Khoảnh Khắc từ màn hình chính nhé.' : DENIED(), actions: [['Đã hiểu', true, 'primary']] });
  if (state === 'on') {
    const next = await ask({ ...about, tone: 'success', title: 'Đang báo ra màn hình khóa', text: 'Có ai mời chụp chung, hoặc bạn ấy chụp xong, là máy này nhận được thông báo.', pair: true, actions: [['Để nguyên', '', 'primary'], ['Gửi thử', 'try'], ['Tắt', 'off']] });
    if (next === 'off') { set((await call('bellOff', { token })).state); toast('Đã tắt. Máy chủ không còn giữ địa chỉ của máy này.'); }
    if (next === 'try') try { await call('bellTry', { token }); toast('Đã gửi thử, thông báo sẽ hiện trong giây lát.'); } catch (error) { toast(error.message); }
    return;
  }
  const yes = await ask({ ...about, title: 'Báo chụp chung ra màn hình khóa?', text: 'Có ai mời bạn chụp chung, hoặc bạn ấy chụp xong, là máy báo ngay dù bạn không mở Khoảnh Khắc.', note: 'Máy chủ giữ địa chỉ nhận thông báo của máy này và mã tài khoản Locket của bạn cho tới khi bạn tắt hoặc đăng xuất.', actions: [['Bật thông báo', true, 'primary'], ['Để sau', false]] });
  if (!yes) return;
  const asking = call('bellOn', { uid: me(), token }); // gọi liền trong cú chạm, vì Safari chỉ cho hỏi quyền lúc đó
  modalState({ ...about, tone: 'working', title: 'Đang bật thông báo…', text: 'Máy hỏi thì chọn "Cho phép" nhé.' });
  try {
    set((await asking).state);
    $('modal').hidden = true;
    if (state === 'denied') return openBell();
    if (state !== 'on') return toast('Chưa bật thông báo.');
    await call('bellTry', { token });
    toast('Đã bật. Bạn sẽ thấy một thông báo thử ngay bây giờ 💌');
  } catch (error) {
    $('modal').hidden = true;
    if (error.kind === 'auth') return env.expired();
    await check();
    await ask({ ...about, sticker: 'mua', tone: 'error', title: state === 'on' ? 'Đã bật, nhưng chưa gửi thử được' : 'Chưa bật được thông báo', text: error.message || 'Thử lại sau nhé.', actions: [['Đóng', true, 'primary']] });
  }
}

/** Gọi sau khi đăng nhập xong. */
export async function startBell() {
  if (can('bellKeep')) await call('bellKeep', { uid: me(), token }).catch(() => {});
  await check();
}
/** Bấm đăng xuất: máy này thôi nhận thông báo của tài khoản cũ. Mạng chậm thì không chờ quá 4 giây. */
export async function stopBell() {
  if (state !== 'on') return;
  await Promise.race([call('bellOff', { token }).catch(() => {}), new Promise(resolve => setTimeout(resolve, 4000))]);
  state = 'off';
}
/** heard({ fresh, open }): tin vừa tới hoặc thông báo vừa được chạm, để màn Chụp chung cập nhật ngay. */
export function initBell(handlers, heard) {
  env = handlers;
  watchPeople(() => { if (state === 'on') names(); });
  if (can('bellWatch')) call('bellWatch', heard);
}
