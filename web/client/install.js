// Thêm vào màn hình chính, nhắc mở bằng Safari/Chrome, và giữ bản mới nhất.
import { $, el, openSheet, closeSheets, toast } from './ui.js';

const agent = navigator.userAgent;
const apple = /iPhone|iPad|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(agent);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** Trình duyệt nằm trong Zalo, Messenger…: không thêm được vào màn hình chính và hay chặn camera. */
const inside = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|TikTok|musical_ly|BytedanceWebview|; wv\)/i.test(agent);
document.documentElement.classList.toggle('installed', installed);

/* ---------- Cài đặt ---------- */
let offer = null; // lời mời cài của Chrome
addEventListener('beforeinstallprompt', event => { event.preventDefault(); offer = event; });

const step = (icon, ...text) => { const mark = el('span', { className: 'step-icon' }); mark.innerHTML = icon; return el('li', {}, mark, el('span', {}, ...text)); };
const bold = text => el('b', { textContent: text });
const SHARE = '<svg viewBox="0 0 24 24"><path d="M12 15V3.500M8 7l4-3.500L16 7M7 10.500H5.500v10h13v-10H17"/></svg>'.replaceAll('.500', '.5');
const PLUS = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.500v7M8.500 12h7"/></svg>'.replaceAll('.500', '.5');
const DOTS = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>';
const HOME = '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v9H4zM10 20v-5h4v5"/></svg>';

function steps() {
  if (inside) return [
    step(DOTS, 'Bạn đang mở trong một ứng dụng khác. Bấm nút menu ở góc màn hình.'),
    step(HOME, 'Chọn ', bold(apple ? 'Mở bằng Safari' : 'Mở bằng Chrome'), ', hoặc sao chép link rồi dán vào đó.'),
  ];
  if (apple) return [
    step(SHARE, 'Bấm nút ', bold('Chia sẻ'), ' trên thanh công cụ của trình duyệt.'),
    step(PLUS, 'Kéo xuống, chọn ', bold('Thêm vào MH chính'), '.'),
    step(HOME, 'Bấm ', bold('Thêm'), ', rồi mở Khoảnh Khắc từ màn hình chính và đăng nhập ở đó.'),
  ];
  return [
    step(DOTS, 'Bấm nút menu ', bold('⋮'), ' của trình duyệt.'),
    step(PLUS, 'Chọn ', bold('Thêm vào màn hình chính'), ' hoặc ', bold('Cài đặt ứng dụng'), '.'),
    step(HOME, 'Mở Khoảnh Khắc từ màn hình chính.'),
  ];
}
async function install() {
  if (offer) { offer.prompt(); const { outcome } = await offer.userChoice; offer = null; if (outcome === 'accepted') return; }
  $('installSteps').replaceChildren(...steps());
  $('installCopy').hidden = !inside;
  openSheet('installSheet');
}
for (const button of document.querySelectorAll('[data-install]')) { button.hidden = installed; button.onclick = install; }
$('installDone').onclick = closeSheets;
$('installCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin); toast('Đã sao chép link.'); } catch (_) { toast(location.origin); }
};
if (!apple && !android) for (const node of document.querySelectorAll('[data-install]')) node.hidden = installed || !('BeforeInstallPromptEvent' in window);

/* ---------- Bản mới: tải ngầm, lần mở sau dùng ngay ---------- */
if ('serviceWorker' in navigator) {
  const opened = Date.now();
  let replaced = false;
  navigator.serviceWorker.register('/sw.js').then(registration => {
    const refresh = worker => { if (worker && navigator.serviceWorker.controller && Date.now() - opened < 8000 && $('editor').hidden) { replaced = true; worker.postMessage('dung-ngay'); } };
    refresh(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed') refresh(worker); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (replaced) location.reload(); });
}
navigator.storage?.persist?.().catch(() => {});

// Safari mở dạng trang web vẫn phóng to cả trang khi chụm tay; khung ngắm tự xử lý việc đó.
addEventListener('gesturestart', event => event.preventDefault());
