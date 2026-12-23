// Kéo một màn vào thay màn đang mở, đi theo ngón tay như hai trang liền nhau. Dùng cho màn chụp và màn bài của bạn bè.
import { calm } from './ui.js';

const EASE = 'transform .38s cubic-bezier(.22,1,.36,1)';

/**
 * area: màn đang mở, cũng là nơi bắt cử chỉ. next: màn sẽ vào. side: 1 khi màn mới nằm dưới (vuốt lên), -1 khi nằm trên (vuốt xuống).
 * allow(event): có nhận cử chỉ này không. prepare(): cho màn mới hiện ra. done(): đã chuyển xong. cancel(): thả tay giữa chừng, ở lại.
 * Trả về { run() } để nút bấm cũng chuyển màn bằng đúng chuyển động đó.
 */
export function pullBetween(area, next, side, { allow, prepare, done, cancel }) {
  let track = null;     // ngón tay đang theo dõi: { id, x, y, own, offset, at, speed }
  let moving = false;   // đang tự trượt nốt

  const place = (offset, glide) => {
    const height = innerHeight;
    area.style.transition = next.style.transition = glide ? EASE : 'none';
    area.style.transform = `translate3d(0,${-side * offset}px,0)`;
    next.style.transform = `translate3d(0,${side * (height - offset)}px,0)`;
  };
  const clear = () => { for (const node of [area, next]) node.style.transition = node.style.transform = ''; };
  const begin = () => {
    for (const node of [area, next]) node.classList.add('still');
    prepare();
    place(0, false);
  };
  const settle = complete => {
    moving = true;
    void next.offsetHeight; // để vị trí vừa đặt có hiệu lực trước khi trượt
    place(complete ? innerHeight : 0, true);
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      next.removeEventListener('transitionend', finish);
      moving = false;
      clear();
      if (complete) done(); else cancel();
    };
    const finish = event => { if (event.target === next) end(); };
    next.addEventListener('transitionend', finish);
    setTimeout(end, calm() ? 0 : 460);
  };

  area.addEventListener('touchstart', event => {
    if (track?.own || moving) return;
    const touch = event.touches[0];
    track = event.touches.length === 1 && allow(event) ? { id: touch.identifier, x: touch.clientX, y: touch.clientY, own: false, offset: 0, at: event.timeStamp, speed: 0 } : null;
    // Nghe trên chính chỗ được chạm, để chỗ đó có bị thay mới giữa chừng thì vẫn biết lúc nhấc tay.
    if (track) for (const name of ['touchend', 'touchcancel']) event.target.addEventListener(name, release);
  }, { passive: true });

  area.addEventListener('touchmove', event => {
    if (!track) return;
    if (event.touches.length > 1) { if (track.own) settle(false); track = null; return; } // chụm hai ngón để zoom
    const touch = event.touches[0], dx = touch.clientX - track.x, dy = touch.clientY - track.y;
    if (!track.own) {
      const right = dy * side < 0 && Math.abs(dy) > Math.abs(dx);
      if (!right) { if (Math.hypot(dx, dy) > 6) track = null; return; }
      if (event.cancelable) event.preventDefault(); // chặn trình duyệt cuộn ngay từ đầu, muộn hơn thì không giành lại được
      if (Math.abs(dy) < 8) return;
      if (!allow(event)) { track = null; return; } // trong lúc đó đã chuyển sang việc khác, ví dụ giữ nút để quay
      track.own = true;
      begin();
    }
    if (event.cancelable) event.preventDefault();
    const offset = Math.min(innerHeight, Math.max(0, -dy * side));
    const spent = Math.max(1, event.timeStamp - track.at);
    track.speed = track.speed * 0.4 + (offset - track.offset) / spent * 0.6; // điểm mỗi mili giây
    track.offset = offset;
    track.at = event.timeStamp;
    place(offset, false);
  }, { passive: false });

  const release = event => {
    if (!event.touches.length) for (const name of ['touchend', 'touchcancel']) event.target.removeEventListener(name, release);
    if (!track || [...event.touches].some(touch => touch.identifier === track.id)) return;
    const { own, offset, speed } = track, rested = event.timeStamp - track.at > 120; // giữ yên rồi mới thả thì không tính đà
    track = null;
    if (own) settle(event.type === 'touchend' && (offset > innerHeight * 0.28 || (!rested && speed > 0.45 && offset > 24)));
  };

  return {
    get busy() { return moving || Boolean(track?.own); },
    run() {
      if (moving || track?.own) return;
      track = null;
      begin();
      settle(true);
    },
  };
}
