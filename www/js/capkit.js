// Đồ nghề chung của các khung caption: nhịp chuyển động, màu, hình vẽ sẵn, tuyết, đèn, khối mềm.
import { canvasOf } from './media.js';
import { ART } from './kcmap.js';

export const TAU = Math.PI * 2;
export const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const smooth = value => { const v = clamp(value); return v * v * (3 - 2 * v); };
export const wave = (time, every, shift = 0) => Math.sin((time / every + shift) * TAU);
export const cycle = (time, every, shift = 0) => { const v = time / every + shift; return v - Math.floor(v); };
export const random = seed => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
/** Pha màu về trắng (amount > 0) hoặc đen (amount < 0). */
export const tint = (color, amount) => {
  const goal = amount > 0 ? 255 : 0, part = Math.abs(amount);
  return `#${[1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - part) + goal * part).toString(16).padStart(2, '0')).join('')}`;
};
/** Pha hai màu #rrggbb, part: phần của màu thứ hai. */
export const blend = (a, b, part) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('')}`;
export const linear = (ctx, x1, y1, x2, y2, ...colors) => {
  const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
};

/* ---------- Hình vẽ sẵn, gom trong một tấm img/kc.webp, tải khi mở tab Khung ---------- */
let sheet = null, loading = null;
/** Chờ tấm hình tải xong. */
export const artReady = () => (loading ??= (() => {
  const image = new Image();
  image.src = 'img/kc.webp';
  return image.decode().then(() => { sheet = image; }, () => { loading = null; });
})());
/** Dán một hình, gốc của hình nằm ở (x, y). squash: co bề ngang, để lật cánh bướm hay xoay đồng xu. */
export function stamp(ctx, name, x, y, scale = 1, angle = 0, alpha = 1, squash = 1) {
  if (!sheet || alpha <= 0) return;
  const [sx, sy, sw, sh, left, top, k] = ART[name];
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (scale !== 1 || squash !== 1) ctx.scale(scale * squash, scale);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(sheet, sx, sy, sw, sh, left, top, sw / k, sh / k);
  ctx.restore();
}

/* ---------- Nét vẽ dùng chung ---------- */
const glows = new Map();
/** Quầng sáng tròn, vẽ sẵn theo màu. */
export function glow(ctx, color, x, y, radius, alpha) {
  if (alpha <= 0.01) return;
  if (!glows.has(color)) {
    const canvas = canvasOf(96, 96), paint = canvas.getContext('2d'), fade = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
    fade.addColorStop(0, color);
    fade.addColorStop(0.35, `${color}88`);
    fade.addColorStop(1, `${color}00`);
    paint.fillStyle = fade;
    paint.fillRect(0, 0, 96, 96);
    glows.set(color, canvas);
  }
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.drawImage(glows.get(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}
export function disc(ctx, x, y, radius, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}
let soap = null;
/** Bong bóng xà phòng: giữa trong suốt, viền ánh cầu vồng. */
export function bubble(ctx, x, y, radius, alpha = 1) {
  if (alpha <= 0.01) return;
  if (!soap) {
    soap = canvasOf(160, 160);
    const paint = soap.getContext('2d'), arc = (r, from, to) => { paint.beginPath(); paint.arc(80, 80, r, from * TAU, to * TAU); paint.stroke(); };
    const film = paint.createRadialGradient(80, 80, 34, 80, 80, 76);
    [[0, 'rgba(255,255,255,.05)'], [0.55, 'rgba(214,236,255,.16)'], [0.8, 'rgba(205,190,255,.34)'], [0.92, 'rgba(255,190,224,.5)'], [1, 'rgba(255,255,255,.75)']].forEach(([at, color]) => film.addColorStop(at, color));
    paint.fillStyle = film; paint.beginPath(); paint.arc(80, 80, 76, 0, TAU); paint.fill();
    paint.lineCap = 'round';
    for (const [color, wide, r, from, to] of [['rgba(150,230,255,.75)', 7, 68, 0.03, 0.2], ['rgba(255,236,150,.65)', 6, 69, 0.24, 0.36], ['rgba(255,170,215,.7)', 7, 68, 0.52, 0.66], ['rgba(190,170,255,.7)', 6, 69, 0.8, 0.96]]) { paint.strokeStyle = color; paint.lineWidth = wide; arc(r, from, to); }
    paint.strokeStyle = 'rgba(255,255,255,.95)'; paint.lineWidth = 9; arc(54, 0.56, 0.68); paint.lineWidth = 8; arc(54, 0.725, 0.73);
    paint.strokeStyle = 'rgba(255,255,255,.55)'; paint.lineWidth = 5; arc(58, 0.08, 0.17);
  }
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.drawImage(soap, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}
/** Tia lấp lánh bốn cánh. */
export function spark(ctx, x, y, radius, alpha = 1, color = '#ffffff') {
  if (alpha <= 0.01 || radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  for (let i = 0; i < 4; i++) {
    const a = (i + 1) * Math.PI / 2 - Math.PI / 2, b = a - Math.PI / 4;
    ctx.quadraticCurveTo(Math.cos(b) * radius * 0.13, Math.sin(b) * radius * 0.13, Math.cos(a) * radius, Math.sin(a) * radius);
  }
  ctx.fill();
  ctx.restore();
}
/** Các tia sáng tắt dần rồi hiện lại, lệch nhịp nhau. */
export const twinkle = (ctx, time, still, spots, color) => spots.forEach(([x, y, radius], i) => {
  const power = still ? 0.8 : Math.max(0, wave(time, 2.5, i * 0.37));
  spark(ctx, x, y, radius * (0.5 + power * 0.5), power, color);
});

/** Bộ đồ nghề của một khung; k là tỉ lệ hình thật so với khung 1080 (thẻ xem thử dùng k nhỏ cho nhẹ). */
export const kitOf = k => ({
  k,
  used: [],
  /** Lớp vẽ sẵn một lần trong ô [trái, trên, phải, dưới]. Trả về hàm dán lớp đó. */
  layer([left, top, right, bottom], paint) {
    const canvas = canvasOf(Math.ceil((right - left) * k), Math.ceil((bottom - top) * k)), ctx = canvas.getContext('2d');
    this.used.push(canvas);
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(k, k);
    ctx.translate(-left, -top);
    paint(ctx);
    return target => target.drawImage(canvas, left, top, canvas.width / k, canvas.height / k);
  },
  /** Bóng không theo tỉ lệ của canvas, nên phải tự nhân. */
  shadow(ctx, color, blur, down) { ctx.shadowColor = color; ctx.shadowBlur = blur * k; ctx.shadowOffsetY = down * k; },
  /** Hình kiểu nhãn dán: bóng đổ, viền trắng, rồi tới màu. */
  sticker(ctx, path, fill, edge = 7) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = edge * 2;
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    this.shadow(ctx, 'rgba(38,14,34,.38)', 26, 11);
    ctx.stroke(path);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.fill(path);
    ctx.fillStyle = fill;
    ctx.fill(path);
  },
  /** Khối mềm như gối bông: không viền trắng, bóng dịu, mép trên hắt sáng, mép dưới tối dần. path phải là một đường liền. */
  puff(ctx, path, fill, { drop = 'rgba(64,26,54,.32)', far = 34, down = 15, dark = 'rgba(150,60,100,.42)', light = 'rgba(255,255,255,.9)', depth = 17 } = {}) {
    ctx.save();
    if (drop) this.shadow(ctx, drop, far, down);
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.restore();
    // Bóng của phần bên ngoài hắt vào trong hình: đủ hai phía là có độ phồng.
    const outside = new Path2D();
    outside.rect(-3000, -3000, 6000, 6000);
    outside.addPath(path);
    within(ctx, path, () => {
      for (const [color, side] of [[dark, -1], [light, 1]]) {
        if (!color) continue;
        this.shadow(ctx, color, depth * 1.7, depth * 0.72 * side);
        ctx.shadowOffsetX = depth * 0.34 * side * k;
        ctx.fillStyle = '#fff'; // phần này nằm ngoài hình, chỉ mép răng cưa lộ ra nên để trắng cho dịu
        ctx.fill(outside, 'evenodd');
      }
    });
  },
});
/** Vẽ bên trong một hình. */
export function within(ctx, path, paint) {
  ctx.save();
  ctx.clip(path);
  paint();
  ctx.restore();
}
/** Mặt trên sáng, chân tối, cho hình có độ phồng. */
export function volume(ctx, path, x, y, w, h, light = 0.3, dark = 0.16) {
  within(ctx, path, () => {
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, `rgba(255,255,255,${light})`, 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', `rgba(0,0,0,${dark})`);
    ctx.fillRect(x, y, w, h);
  });
}
/** Tuyết đọng trên một mép ngang: mặt trên gợn, chân nhỏ giọt. */
export function snowCap(x1, x2, y, thick, seed) {
  const path = new Path2D(), width = x2 - x1, count = Math.max(3, Math.round(width / 62)), step = width / count;
  path.moveTo(x1, y + thick * 0.35);
  path.quadraticCurveTo(x1, y - thick * 0.5, x1 + step * 0.35, y - thick * 0.6);
  for (let i = 1; i < count; i++) path.quadraticCurveTo(x1 + step * (i - 0.15), y - thick * (0.75 + random(seed + i) * 0.55), x1 + step * (i + 0.35), y - thick * (0.45 + random(seed + i + 40) * 0.2));
  path.quadraticCurveTo(x2, y - thick * 0.7, x2, y + thick * 0.35);
  for (let i = count; i > 0; i--) {
    const drip = thick * (0.35 + random(seed + i * 3 + 7) * 1.1);
    const right = x1 + step * i, left = x1 + step * (i - 1), mid = (left + right) / 2;
    path.bezierCurveTo(right - step * 0.1, y + drip, mid + step * 0.16, y + drip + thick * 0.2, mid, y + thick * 0.3);
    path.bezierCurveTo(mid - step * 0.14, y + thick * 0.75, left + step * 0.12, y + thick * 0.75, left, y + thick * 0.35);
  }
  path.closePath();
  return path;
}
/** Ụ tuyết dưới chân: mặt trên thoai thoải, đáy cong. */
export function snowBank(x1, x2, y, tall) {
  const path = new Path2D(), width = x2 - x1;
  path.moveTo(x1, y + tall * 0.55);
  path.bezierCurveTo(x1 + width * 0.02, y - tall * 0.2, x1 + width * 0.16, y - tall * 0.55, x1 + width * 0.26, y);
  path.bezierCurveTo(x1 + width * 0.4, y + tall * 0.2, x1 + width * 0.6, y + tall * 0.2, x1 + width * 0.74, y);
  path.bezierCurveTo(x1 + width * 0.84, y - tall * 0.55, x2 - width * 0.02, y - tall * 0.2, x2, y + tall * 0.55);
  path.bezierCurveTo(x2 - width * 0.01, y + tall * 1.12, x1 + width * 0.8, y + tall * 1.02, x1 + width * 0.5, y + tall * 1.06);
  path.bezierCurveTo(x1 + width * 0.2, y + tall * 1.02, x1 + width * 0.01, y + tall * 1.12, x1, y + tall * 0.55);
  path.closePath();
  return path;
}
/** Tuyết bay trong ô [x1, y1, x2, y2], mờ dần ở hai đầu. */
export function snowfall(ctx, time, still, [x1, y1, x2, y2], count, seed = 0) {
  for (let i = 0; i < count; i++) {
    const phase = cycle(still ? 0 : time, i % 3 ? 5 : 2.5, random(seed + i * 5));
    const x = x1 + random(seed + i * 5 + 1) * (x2 - x1) + wave(still ? 0 : time, 2.5, random(seed + i * 5 + 2)) * 13;
    disc(ctx, x, y1 + phase * (y2 - y1), 3 + random(seed + i * 5 + 3) * 4.6, '#ffffff', Math.min(1, phase * 6, (1 - phase) * 6) * 0.95);
  }
}
/** Các điểm cách đều trên mép hình chữ nhật bo góc quanh gốc: [x, y, góc hướng ra ngoài]. */
export function rimPoints(w, h, r, count) {
  const flat = w - 2 * r, tall = h - 2 * r, arc = r * Math.PI / 2, total = 2 * (flat + tall) + 4 * arc;
  const parts = [[flat, d => [-w / 2 + r + d, -h / 2, -Math.PI / 2]], [arc, d => corner(w / 2 - r, -h / 2 + r, -Math.PI / 2 + d / r)], [tall, d => [w / 2, -h / 2 + r + d, 0]], [arc, d => corner(w / 2 - r, h / 2 - r, d / r)],
    [flat, d => [w / 2 - r - d, h / 2, Math.PI / 2]], [arc, d => corner(-w / 2 + r, h / 2 - r, Math.PI / 2 + d / r)], [tall, d => [-w / 2, h / 2 - r - d, Math.PI]], [arc, d => corner(-w / 2 + r, -h / 2 + r, Math.PI + d / r)]];
  const corner = (cx, cy, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, a];
  return Array.from({ length: count }, (_, i) => {
    let left = i / count * total;
    for (const [length, at] of parts) { if (left <= length) return at(left); left -= length; }
    return parts[0][1](0);
  });
}
export const LAMPS = ['#ff4d5e', '#ffc93d', '#3fd18b', '#4fb4ff'];
