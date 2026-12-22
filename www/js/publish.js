// Cảnh tên lửa đưa bài lên Locket. Vị trí tên lửa đi theo tiến độ thật, không phải đoạn phim lặp.
import { $, el, calm, wait } from './ui.js';

// Đường bay trong khung 320 × 150 (đường cong bậc hai).
const P0 = [40, 112], P1 = [150, 8], P2 = [258, 70];
const point = t => [0, 1].map(i => (1 - t) ** 2 * P0[i] + 2 * (1 - t) * t * P1[i] + t * t * P2[i]);
const angle = t => {
  const [dx, dy] = [0, 1].map(i => 2 * (1 - t) * (P1[i] - P0[i]) + 2 * t * (P2[i] - P1[i]));
  return Math.atan2(dy, dx) * 180 / Math.PI + 90;
};
const ARRIVE = 0.74; // chỗ chờ ngay trước đích
const MIN_FLIGHT = 2200;

let frame = 0, shown = 0, target = 0, pace = 1100, started = 0, last = 0, dusted = 0, flying = false;

function place(t, scale = 1, opacity = 1) {
  const [x, y] = point(t);
  $('rocket').setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle(t).toFixed(1)}) scale(${scale.toFixed(3)})`);
  $('rocket').style.opacity = opacity;
  for (const id of ['trailGlow', 'trailCore']) $(id).style.strokeDashoffset = 1 - t;
}

function dust(now) {
  if (now - dusted < 110) return;
  dusted = now;
  const [x, y] = point(Math.max(0, shown * ARRIVE - 0.07));
  const piece = el('span', { className: 'dust', textContent: ['✦', '💗', '✨', '★'][Math.floor(Math.random() * 4)] });
  piece.style.left = `${x / 3.2}%`;
  piece.style.top = `${y / 1.5}%`;
  piece.style.setProperty('--dx', `${-14 - Math.random() * 26}px`);
  piece.style.setProperty('--dy', `${6 + Math.random() * 24}px`);
  piece.style.color = ['#ff9be2', '#d29eff', '#8ef7d0', '#ffd67a'][Math.floor(Math.random() * 4)];
  $('dust').append(piece);
  setTimeout(() => piece.remove(), 1200);
}

function step(now) {
  if (!flying) return;
  const passed = Math.min(64, now - last);
  last = now;
  shown += (target - shown) * (1 - Math.exp(-passed / pace));
  place(shown * ARRIVE);
  dust(now);
  frame = requestAnimationFrame(step);
}

export const flight = {
  start() {
    cancelAnimationFrame(frame);
    $('modal').classList.remove('docking');
    $('dust').replaceChildren();
    shown = 0;
    target = 0.12;
    pace = 1100;
    started = last = performance.now();
    flying = true;
    place(calm() ? 0.5 : 0);
    if (!calm()) frame = requestAnimationFrame(step);
  },
  /** Mốc tiến độ 0..1; tên lửa trôi dần tới đó. */
  to(value) { target = Math.max(target, value); },
  stop() { flying = false; cancelAnimationFrame(frame); },
  /** Bay nốt tới đích rồi chui vào biểu tượng. */
  async dock() {
    if (calm()) return this.stop();
    target = 1;
    pace = 260;
    await wait(Math.max(700, MIN_FLIGHT - (performance.now() - started)));
    this.stop();
    $('modal').classList.add('docking');
    const from = shown * ARRIVE, begin = performance.now();
    await new Promise(resolve => {
      const guard = setTimeout(resolve, 900); // app bị tạm ẩn thì vẫn đi tiếp
      const land = now => {
        const k = Math.min(1, Math.max(0, (now - begin) / 520));
        const ease = 1 - (1 - k) ** 3;
        place(from + (1 - from) * ease, 1 - 0.7 * ease, k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
        if (k < 1) requestAnimationFrame(land); else { clearTimeout(guard); resolve(); }
      };
      requestAnimationFrame(land);
    });
    $('modal').classList.remove('docking');
  },
};
