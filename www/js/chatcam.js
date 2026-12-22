// Camera riêng của cuộc trò chuyện: chụp, xem lại, thêm lời nhắn rồi gửi. Không đi qua màn đăng bài.
import { $, show, toast, countdown, flashOver } from './ui.js';
import { createCamera } from './camera.js';
import { canvasOf, loadImage } from './media.js';

let camera, shot = null, done = null, cancel = null, timer = 0, counting = false;
const visible = () => !$('chatCam').hidden;

function aim() {
  shot = null;
  $('ccShot').hidden = $('ccReview').hidden = true;
  $('ccShoot').hidden = false;
  $('ccText').value = '';
  camera.start();
}

/** Thu về cạnh dài 1080 và cắt vuông như ảnh Locket. */
function preview(media) {
  const side = Math.min(media.width, media.height), size = Math.min(1080, side);
  shot = canvasOf(size, size);
  const context = shot.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(media.element, (media.width - side) / 2, (media.height - side) / 2, side, side, 0, 0, size, size);
  const canvas = $('ccShot');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(shot, 0, 0);
  canvas.hidden = $('ccReview').hidden = false;
  $('ccShoot').hidden = true;
  camera.stop();
}

/** onSend(canvas, text) khi bấm gửi; onCancel khi thoát. */
export function openChatCam(name, onSend, onCancel) {
  done = onSend;
  cancel = onCancel;
  $('ccName').textContent = name;
  $('ccTo').textContent = `Gửi riêng cho ${name}`;
  show('chatCam');
  aim();
}
export function closeChatCam() {
  camera.stop();
  shot = done = cancel = null;
}

export function initChatCam() {
  camera = createCamera($('ccVideo'), { onStart: () => { $('ccOff').hidden = true; }, onError: () => { $('ccOff').hidden = false; } });
  $('ccRetry').onclick = () => camera.start();
  $('ccFlip').onclick = () => camera.flip();
  $('ccPick').onclick = () => $('ccInput').click();
  $('ccAgain').onclick = aim;
  $('ccClose').onclick = () => { const back = cancel; closeChatCam(); back?.(); };
  $('ccTimer').onclick = () => { timer = { 0: 3, 3: 10, 10: 0 }[timer]; $('ccTimerLabel').textContent = timer ? `${timer}s` : 'Tắt'; };
  $('ccShutter').onclick = async () => {
    if (counting || shot) return;
    if (!camera.ready) return toast('Camera chưa sẵn sàng.');
    const token = camera.token;
    counting = true;
    await countdown($('ccCount'), timer, () => token === camera.token);
    counting = false;
    if (token !== camera.token || !camera.ready) return;
    flashOver($('ccFlash'));
    preview(camera.grab(true));
  };
  $('ccInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { const media = await loadImage(file); if (visible()) preview(media); } catch (error) { toast(error.message || 'Không mở được ảnh.'); }
  };
  $('ccSend').onclick = () => {
    if (!shot || !done) return;
    const send = done, canvas = shot, text = $('ccText').value.trim();
    closeChatCam();
    send(canvas, text);
  };
  document.addEventListener('visibilitychange', () => {
    if (!visible()) return;
    if (document.hidden) camera.stop(); else if (!shot) camera.start();
  });
}
