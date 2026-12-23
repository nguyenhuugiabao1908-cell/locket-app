// Hiệu ứng caption kiểu mềm: bong bóng, cánh hoa, đom đóm, cực quang… Dùng chung cho viên caption, khung có hình và cả tấm ảnh.
// Mỗi hạt đi trọn số vòng trong 5 giây, nên video chạy lặp không bị giật.
import { canvasOf } from './media.js';
import { TAU, clamp, random, blend, linear, bubble } from './capkit.js';

const LOOP = 5;
const spots = Array.from({ length: 96 }, (_, i) => ({ x: (i * 0.7548777 + 0.09) % 1, y: (i * 0.5698403 + 0.31) % 1, g: (i * 0.618034 + 0.2) % 1, a: random(i * 4 + 1), b: random(i * 4 + 2), c: random(i * 4 + 3), d: random(i * 4 + 4) }));
/** Số vòng trọn trong 5 giây, ít nhất một vòng. */
const turns = rate => Math.max(1, Math.round(rate * LOOP));
/** Phần đã đi của một hạt, từ 0 tới 1. */
const travel = (t, late, rate) => { const v = late + t * turns(rate) / LOOP; return v - Math.floor(v); };
const beat = (t, late, rate) => Math.sin((late + t * turns(rate) / LOOP) * TAU);
const edge = (p, soft = 7) => clamp(Math.min(p, 1 - p) * soft);

/* ---------- Hình nhỏ, vẽ sẵn một lần ---------- */
const drawn = new Map();
function sprite(name, side, paint) {
  if (!drawn.has(name)) {
    if (drawn.size > 60) drawn.clear();
    const canvas = canvasOf(side, side), ctx = canvas.getContext('2d');
    ctx.translate(side / 2, side / 2);
    ctx.lineCap = ctx.lineJoin = 'round';
    paint(ctx);
    drawn.set(name, canvas);
  }
  return drawn.get(name);
}
function put(ctx, image, x, y, size, turn = 0, alpha = 1, flipX = 1, flipY = 1) {
  if (alpha <= 0.01 || size < 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  if (flipX !== 1 || flipY !== 1) ctx.scale(flipX, flipY);
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.drawImage(image, -size, -size, size * 2, size * 2);
  ctx.restore();
}
const halo = color => sprite(`halo${color}`, 128, ctx => {
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
  [[0, 'ff'], [0.16, 'd8'], [0.4, '66'], [0.7, '1c'], [1, '00']].forEach(([at, alpha]) => fade.addColorStop(at, color + alpha));
  ctx.fillStyle = fade;
  ctx.fillRect(-64, -64, 128, 128);
});
/** Tia sáng bốn cánh có quầng mềm. core: màu lõi, mặc định là trắng. */
const glint = (color, core = '#ffffff') => sprite(`glint${color}${core}`, 128, ctx => {
  ctx.globalAlpha = 0.55;
  ctx.drawImage(halo(color), -34, -34, 68, 68);
  ctx.globalAlpha = 1;
  for (const [tone, reach, wide] of [[color, 60, 9], [core, 46, 6]]) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? wide : i % 4 ? reach * 0.72 : reach, a = i * TAU / 8 - TAU / 4; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
    ctx.fill();
  }
});
const petal = (from, to) => sprite(`petal${from}${to}`, 96, ctx => {
  ctx.fillStyle = linear(ctx, -40, -12, 40, 14, to, from);
  ctx.beginPath();
  ctx.moveTo(-42, 2);
  ctx.bezierCurveTo(-26, -34, 16, -34, 40, -12);
  ctx.quadraticCurveTo(32, -3, 42, 6);
  ctx.bezierCurveTo(20, 32, -24, 32, -42, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-30, 1); ctx.quadraticCurveTo(0, -7, 26, -4); ctx.stroke();
});
/** Lông vũ cong nhẹ: sống lông ở giữa, hai bên tơ mềm có vài kẽ hở. */
const plume = tone => sprite(`plume${tone}`, 224, ctx => {
  const spine = u => [Math.sin(u * 2.1 - 0.5) * 17 - 3, 92 - u * 184], wide = (u, side) => Math.sin(Math.pow(clamp((u - 0.12) / 0.88), 0.72) * Math.PI) * (side > 0 ? 33 : 25), gaps = { 1: [0.34, 0.62], '-1': [0.46, 0.76] };
  const vane = side => {
    const path = new Path2D();
    path.moveTo(...spine(0.12));
    for (let i = 0; i <= 44; i++) { const u = 0.12 + i / 44 * 0.88, [x, y] = spine(u), near = Math.min(...gaps[side].map(gap => Math.abs(u - gap))), notch = near < 0.022 ? 0.3 + near * 20 : 1; path.lineTo(x + side * wide(u, side) * notch, y - wide(u, side) * 0.5 * notch); } // tơ hướng lên ngọn
    for (let i = 20; i >= 0; i--) path.lineTo(...spine(0.12 + i / 20 * 0.88));
    path.closePath();
    return path;
  };
  for (const side of [-1, 1]) {
    const path = vane(side);
    ctx.fillStyle = linear(ctx, 0, 80, 0, -96, '#ffffff', '#ffffff', blend('#ffffff', tone, side > 0 ? 0.95 : 0.7)); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 3; ctx.fill(path); ctx.stroke(path);
    ctx.save(); ctx.clip(path); ctx.strokeStyle = tone; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.3;
    for (let u = 0.14; u < 1; u += 0.034) { const [x, y] = spine(u); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + side * 16, y - 4, x + side * 40, y - 26); ctx.stroke(); }
    ctx.restore();
  }
  ctx.strokeStyle = blend(tone, '#8a6f9a', 0.35); ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i <= 20; i++) ctx[i ? 'lineTo' : 'moveTo'](...spine(i / 21)); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const [x, y] = spine(i / 22); ctx[i ? 'lineTo' : 'moveTo'](x - 1, y); } ctx.stroke();
});
const heart = (from, to) => sprite(`heart${from}${to}`, 128, ctx => {
  const path = new Path2D('M0 48C-66 8-58-46-26-46-10-46-3-36 0-26 3-36 10-46 26-46 58-46 66 8 0 48Z');
  const body = ctx.createRadialGradient(-18, -22, 4, 0, 0, 62); body.addColorStop(0, '#ffffff'); body.addColorStop(0.3, from); body.addColorStop(1, to);
  ctx.fillStyle = body; ctx.fill(path);
  ctx.save(); ctx.clip(path); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 7; ctx.stroke(path); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(-26, -24, 10, 6, -0.7, 0, TAU); ctx.fill();
});
/** Cánh bướm bên phải, thân ở giữa mép trái. */
const wing = (from, to) => sprite(`wing${from}${to}`, 160, ctx => {
  const upper = new Path2D('M0 4C8-36 42-74 66-64 84-50 70-8 0 8Z'), lower = new Path2D('M0 6C26 2 58 14 56 40 50 64 16 58 0 12Z');
  ctx.fillStyle = linear(ctx, 0, 0, 58, 52, to, from); ctx.fill(lower);
  ctx.fillStyle = linear(ctx, 0, 6, 70, -60, to, from); ctx.fill(upper);
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; for (const path of [upper, lower]) { ctx.save(); ctx.clip(path); ctx.stroke(path); ctx.restore(); }
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[60, -50, 4.4], [66, -36, 3.2], [46, 38, 3.8]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(34, -26, 22, 9, -0.85, 0, TAU); ctx.fill();
});
const note = (kind, from, to) => sprite(`note${kind}${from}`, 128, ctx => {
  const paint = (style, wide) => {
    ctx.strokeStyle = ctx.fillStyle = style; ctx.lineWidth = wide;
    const head = (x, y) => { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.36); ctx.beginPath(); ctx.ellipse(0, 0, 15 + wide * 0.18, 11.5 + wide * 0.18, 0, 0, TAU); ctx.fill(); ctx.restore(); };
    if (kind) { head(-24, 34); head(24, 26); ctx.beginPath(); ctx.moveTo(-11, 32); ctx.lineTo(-11, -30); ctx.lineTo(37, -38); ctx.lineTo(37, 24); ctx.stroke(); ctx.lineWidth = wide + 8; ctx.beginPath(); ctx.moveTo(-11, -28); ctx.lineTo(37, -36); ctx.stroke(); } else { head(-8, 34); ctx.beginPath(); ctx.moveTo(5, 32); ctx.lineTo(5, -42); ctx.bezierCurveTo(8, -20, 34, -18, 26, 8); ctx.stroke(); }
  };
  paint('rgba(255,255,255,.95)', 15); paint(linear(ctx, 0, -46, 0, 46, from, to), 6.5);
});
const cloud = shade => sprite(`cloud${shade}`, 256, ctx => {
  const path = new Path2D('M-84 44C-122 44-124-4-88-8-90-52-36-66-10-38 6-68 68-56 66-14 110-18 116 44 76 44Z');
  ctx.fillStyle = linear(ctx, 0, -60, 0, 46, '#ffffff', blend('#ffffff', shade, 0.25), shade); ctx.fill(path);
  ctx.save(); ctx.clip(path); for (const [x, y, r] of [[-44, -34, 40], [34, -34, 44], [-86, 14, 34], [80, 10, 34]]) { const puff = ctx.createRadialGradient(x - 6, y - 10, 2, x, y, r); puff.addColorStop(0, 'rgba(255,255,255,1)'); puff.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = puff; ctx.fillRect(x - r, y - r, r * 2, r * 2); } ctx.restore();
});
const PAPER = ['#ff9db8', '#ffd97a', '#9fdcff', '#c9b3ff', '#a8eccb', '#ffb894'];

let sky = null; // tấm nhỏ để pha màu cực quang

/* ---------- Các hiệu ứng ---------- */
/* w, h: ô vẽ; u: cỡ chuẩn của hạt; t: giây; n: mật độ; v: tốc độ; k: kích thước; o: độ đậm; l: độ sáng; full: chạy trên cả ảnh;
   pale: nền sau hiệu ứng màu nhạt, nên ánh sáng và vật trắng phải ngả màu đậm hơn mới thấy. */
export const SOFT_EFFECTS = {
  bongbong(ctx, { w, h, u, t, n, v, k, o, l }) {
    for (const s of spots.slice(0, Math.ceil(n * 0.75))) {
      const r = u * (0.07 + s.a * s.a * 0.17) * k, p = travel(t, s.y, 0.2 * v * (0.75 + s.b * 0.8)), pop = clamp((p - 0.92) / 0.08);
      const x = s.x * w + Math.sin(p * TAU * 1.6 + s.c * TAU) * u * 0.12, y = h + r - p * (h + r * 1.6);
      bubble(ctx, x, y, r * (1 + pop * 0.3), Math.min(1, o * 1.6) * (0.55 + 0.45 * l) * clamp(p * 9) * (1 - pop));
      if (pop > 0) put(ctx, glint('#ffffff'), x, y, r * (0.6 + pop * 0.5), 0.4, (1 - pop) * o);
    }
  },
  canhhoa(ctx, { w, h, u, t, n, v, k, o, l }) {
    const tones = [['#ffe3ea', '#ff9db9'], ['#fff3f5', '#ffc0d0'], ['#ffd9e4', '#fa8fb2']].map(pair => pair.map(color => blend(color, '#7a3050', (1 - l) * 0.5)));
    for (const [i, s] of spots.slice(0, n).entries()) {
      const p = travel(t, s.y, 0.22 * v * (0.75 + s.b * 0.6)), size = u * (0.075 + s.a * 0.08) * k;
      const drift = Math.min(w * 0.35, h * 0.9), x = s.x * (w + drift) - drift + p * drift + Math.sin(p * TAU * 1.5 + s.c * TAU) * u * 0.16, y = -size + p * (h + size * 2);
      put(ctx, petal(...tones[i % 3]), x, y, size, s.d * TAU + p * TAU * (i % 2 ? 0.8 : -0.6), Math.min(1, o * 1.55), 1, 0.25 + 0.75 * Math.abs(Math.cos(p * TAU * 1.5 + s.a * 6)));
    }
  },
  domdom(ctx, { w, h, u, t, n, v, k, o, l, pale }) {
    for (const [i, s] of spots.slice(0, Math.ceil(n * 0.8)).entries()) {
      const shine = Math.pow(Math.max(0, beat(t, s.c, (i % 3 ? 0.4 : 0.6) * v)), 1.3), size = u * (0.12 + s.a * 0.16) * k;
      const x = s.x * w + beat(t, s.a, 0.2 * v) * u * 0.3 + beat(t, s.b, 0.4 * v) * u * 0.1, y = s.y * h + beat(t, s.d + 0.25, 0.2 * v) * u * 0.24;
      put(ctx, halo(pale ? i % 4 ? '#ffb52e' : '#a4cc3c' : i % 4 ? '#ffe27a' : '#d9f58a'), x, y, size * (0.8 + shine * 0.4), 0, shine * Math.min(1, o * 1.7) * (0.4 + 0.6 * l));
      put(ctx, halo('#fffde6'), x, y, size * 0.42, 0, shine * Math.min(1, o * 1.8));
    }
  },
  kimtuyen(ctx, { w, h, u, t, n, v, k, o, l, full, pale }) {
    const tones = pale ? ['#f5b53d', '#ff8fbd', '#b48bf7', '#7fbdf7'] : ['#ffffff', '#ffefb8', '#ffd3e8', '#d6efff'];
    for (const [i, s] of spots.slice(0, Math.min(96, Math.ceil(n * 1.7))).entries()) {
      const shine = Math.pow(Math.max(0, beat(t, s.c, (i % 3 + 1) * 0.2 * v)), 2.4), big = i % 3 === 0, size = u * (big ? 0.13 + s.a * 0.12 : 0.045 + s.a * 0.03) * k;
      put(ctx, big ? glint(tones[i % 4], pale ? blend(tones[i % 4], '#ffffff', 0.3) : '#ffffff') : halo(tones[i % 4]), s.x * w, s.y * h, size * (0.55 + shine * 0.5), big ? s.d * 0.5 : 0, (big ? shine : 0.25 + shine * 0.75) * Math.min(1, o * 1.6) * (0.4 + 0.6 * l));
    }
    const p = travel(t, 0, 0.2 * v), wide = Math.max(h * 0.7, w * 0.16), x = -wide * 2 + clamp(p * 1.5) * (w + wide * 4); // vệt sáng lướt chéo
    ctx.save(); ctx.transform(1, 0, -0.45, 1, h * 0.22, 0);
    ctx.fillStyle = linear(ctx, x - wide, 0, x + wide, 0, 'rgba(255,255,255,0)', `rgba(255,250,236,${(full ? 0.22 : 0.42) * o * l * 1.4})`, 'rgba(255,255,255,0)');
    ctx.fillRect(x - wide, -2, wide * 2, h + 4); ctx.restore();
  },
  cucquang(ctx, { w, h, t, n, v, k, o, l, full, pale }) {
    const tones = ['#ff8fd0', '#8f7bff', '#62ccff', '#ffb4a2', '#7fe6e6', '#ff86ac', '#a98cff', '#ffcf9a'].map(color => blend(color, '#1c1240', (1 - l) * 0.7));
    // Mảng màu rất mềm nên vẽ ở cỡ nhỏ rồi phóng ra, nhẹ máy hơn nhiều.
    const small = 8, W = Math.max(8, Math.ceil(w / small)), H = Math.max(8, Math.ceil(h / small)), light = sky ??= canvasOf(W, H), paint = light.getContext('2d');
    if (light.width !== W || light.height !== H) { light.width = W; light.height = H; }
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.clearRect(0, 0, W, H);
    paint.scale(1 / small, 1 / small);
    for (let i = 0, count = clamp(Math.round(2 + n / 7), 3, 8); i < count; i++) {
      const s = spots[i], r = Math.max(w * 0.32, h * 0.85) * (0.8 + s.a * 0.5) * (0.45 + 0.55 * k), rate = 0.2 * v * (i % 3 === 2 ? 2 : 1);
      put(paint, halo(tones[i]), w * (0.5 + 0.52 * beat(t, i / count, rate)), h * (0.5 + 0.55 * beat(t, i / count * 1.7 + 0.2, 0.2 * v)), r, 0, Math.min(1, o * (full ? 0.75 : pale ? 0.8 : 1.35)));
    }
    ctx.save();
    if (full) ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(light, 0, 0, w, h);
    ctx.restore();
  },
  saobang(ctx, { w, h, u, t, n, v, k, o, l, pale }) {
    const [dust, star, warm, core] = pale ? ['#b79af5', '#f7b740', '#ffb84a', '#ffa62e'] : ['#ffffff', '#fff3c4', '#fff2c0', '#ffffff'];
    for (const [i, s] of spots.slice(0, n).entries()) put(ctx, i % 6 ? halo(dust) : glint(star, pale ? '#ffe3a6' : '#ffffff'), s.x * w, s.y * h, u * (i % 6 ? 0.022 + s.a * 0.02 : 0.075 + s.a * 0.05) * k, 0, (0.45 + 0.55 * beat(t, s.c, (0.2 + 0.2 * (i % 3)) * v)) * Math.min(1, o * 1.4) * (0.4 + 0.6 * l));
    for (let i = 0, count = 2 + Math.round(n / 13); i < count; i++) {
      const s = spots[i + 60], p = travel(t, i / count + s.a * 0.12, 0.4 * v) / 0.52;
      if (p >= 1) continue;
      const long = u * (0.9 + s.b * 0.7) * k, reach = Math.max(h * 1.5, u * 2), fast = p * p * (3 - 2 * p), x = w * (0.18 + s.x * 0.95) - fast * reach * 0.9, y = h * (-0.12 + s.c * 0.5) + fast * reach * 0.52, power = Math.sin(p * Math.PI) * Math.min(1, o * 1.6);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(0.52, -0.9)); ctx.globalAlpha *= clamp(power);
      const thick = u * 0.02 * k; ctx.fillStyle = linear(ctx, -long, 0, 0, 0, `${warm}00`, `${warm}80`, core);
      ctx.beginPath(); ctx.moveTo(-long, 0); ctx.quadraticCurveTo(-long * 0.3, -thick, 0, -thick); ctx.arc(0, 0, thick, -TAU / 4, TAU / 4); ctx.quadraticCurveTo(-long * 0.3, thick, -long, 0); ctx.fill(); ctx.restore();
      put(ctx, halo(warm), x, y, u * 0.17 * k, 0, power * (0.4 + 0.6 * l));
      put(ctx, glint(core), x, y, u * 0.12 * k, p * 2, power);
    }
  },
  phaohoa(ctx, { w, h, u, t, n, v, k, o, l }) {
    const sets = [['#ffcf6b', '#fff6d2'], ['#ff93bd', '#ffe6ef'], ['#86d2ff', '#e6f6ff'], ['#bda2ff', '#f1eaff'], ['#90ebba', '#e9fff2']];
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0, count = 2 + Math.round(n / 9); i < count; i++) {
      const laps = turns(0.4 * v), flow = spots[i].x + t * laps / LOOP, p = flow - Math.floor(flow), lap = Math.floor(flow) % laps, seed = i * 13 + lap * 7; // mỗi vòng nổ ở một chỗ khác
      const x = w * (0.06 + 0.88 * random(seed + 1)), y = h * (0.12 + 0.66 * random(seed + 2)), size = u * (0.34 + random(seed + 3) * 0.3) * k, [tone, core] = sets[(i + lap) % 5], reach = size * (1 - Math.pow(1 - p, 3)), fade = Math.min(1, (1 - p) * 1.6) * Math.min(1, o * 1.6), rays = 14 + (i % 3) * 4;
      put(ctx, halo(tone), x, y, size * (0.8 + p * 0.5), 0, Math.max(0, 0.7 - p) * o * l * 1.4);
      for (let r = 0; r < rays; r++) {
        const a = (r + (r % 2) * 0.2) / rays * TAU, far = reach * (r % 2 ? 1 : 0.66), near = far * (0.52 + p * 0.34), dx = Math.cos(a), dy = Math.sin(a), sink = p * p * size * 0.3;
        ctx.globalAlpha = clamp(fade * (p > 0.5 ? 0.5 + 0.5 * Math.abs(Math.sin(p * 30 + r * 2.4)) : 1)); ctx.strokeStyle = tone; ctx.lineWidth = Math.max(1, size * 0.045 * (1 - p * 0.45));
        ctx.beginPath(); ctx.moveTo(x + dx * near, y + dy * near + sink * 0.8); ctx.lineTo(x + dx * far, y + dy * far + sink); ctx.stroke();
        ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x + dx * far, y + dy * far + sink, Math.max(0.8, size * 0.036), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  },
  phaogiay(ctx, { w, h, u, t, n, v, k, o, l }) {
    for (const [i, s] of spots.slice(0, Math.min(96, Math.ceil(n * 1.35))).entries()) {
      const size = u * (0.045 + s.a * 0.035) * k, p = travel(t, s.y, 0.24 * v * (0.75 + s.b * 0.7)), x = s.x * w + Math.sin(p * TAU * 1.5 + s.c * TAU) * u * 0.13, y = -size * 2 + p * (h + size * 4), flip = Math.cos(p * TAU * (2 + i % 3) + s.d * TAU);
      ctx.save(); ctx.translate(x, y); ctx.rotate(s.d * TAU + p * TAU * (i % 2 ? 1 : -1)); ctx.globalAlpha *= Math.min(1, o * 1.6);
      ctx.fillStyle = ctx.strokeStyle = blend(flip > 0 ? PAPER[i % 6] : blend(PAPER[i % 6], '#ffffff', 0.35), '#3a2140', (1 - l) * 0.5);
      if (i % 5 === 4) { ctx.lineWidth = size * 0.42; ctx.lineCap = 'round'; ctx.beginPath(); for (let c = 0; c <= 8; c++) { const cx = (c / 4 - 1) * size * 1.7, cy = Math.sin(c * 1.5 + p * 9) * size * 0.5; ctx[c ? 'lineTo' : 'moveTo'](cx, cy); } ctx.stroke(); } else { // dải ruy băng xoắn
        ctx.scale(1, 0.28 + 0.72 * Math.abs(flip)); ctx.beginPath();
        if (i % 5 === 3) ctx.arc(0, 0, size * 0.78, 0, TAU); else { const a = size * 1.15, b = size * 0.72, r = size * 0.24; ctx.moveTo(-a + r, -b); ctx.arcTo(a, -b, a, b, r); ctx.arcTo(a, b, -a, b, r); ctx.arcTo(-a, b, -a, -b, r); ctx.arcTo(-a, -b, a, -b, r); }
        ctx.fill();
      }
      ctx.restore();
    }
  },
  buom(ctx, { w, h, u, t, n, v, k, o, l }) {
    const sets = [['#e3d3ff', '#ff9fcb'], ['#d3f0ff', '#8fb6ff'], ['#fff0c4', '#ffb08a']];
    for (let i = 0, count = clamp(Math.round(n / 5.5), 2, 10); i < count; i++) {
      const s = spots[i + 3], way = i % 2 ? 1 : -1, p = travel(t, s.g, 0.2 * v), size = u * (0.17 + s.a * 0.12) * k, x = (way > 0 ? p : 1 - p) * (w + size * 4) - size * 2, sway = p * TAU * 2 + s.c * TAU, y = h * (0.2 + 0.6 * s.y) + Math.sin(sway) * h * 0.2, flap = 0.22 + 0.78 * Math.abs(beat(t, s.d, 0.8 * (0.6 + 0.4 * v))), lean = way * (0.5 + Math.cos(sway) * 0.35), pair = sets[i % 3].map(color => blend(color, '#3c2060', (1 - l) * 0.5)), alpha = Math.min(1, o * 1.6);
      put(ctx, wing(...pair), x, y, size, lean, alpha, flap); put(ctx, wing(...pair), x, y, size, lean, alpha, -flap);
      ctx.save(); ctx.translate(x, y); ctx.rotate(lean); ctx.globalAlpha *= alpha; ctx.strokeStyle = '#7d5a7e'; ctx.lineCap = 'round'; ctx.lineWidth = size * 0.075; ctx.beginPath(); ctx.moveTo(0, -size * 0.18); ctx.lineTo(0, size * 0.34); ctx.stroke();
      ctx.lineWidth = size * 0.032; for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -size * 0.18); ctx.quadraticCurveTo(side * size * 0.06, -size * 0.44, side * size * 0.2, -size * 0.5); ctx.stroke(); } ctx.restore();
    }
  },
  longvu(ctx, { w, h, u, t, n, v, k, o, l, pale }) {
    const tones = (pale ? ['#ff9dbd', '#93b4ff', '#c39bff'] : ['#ffc9da', '#c9d8ff', '#e2ceff']).map(color => blend(color, '#5a4a70', (1 - l) * 0.5));
    for (const [i, s] of spots.slice(0, Math.ceil(n * 0.42)).entries()) {
      const size = u * (0.23 + s.a * 0.16) * k, p = travel(t, s.y, 0.2 * v * (0.8 + s.b * 0.4)), sway = p * TAU * 2 + s.c * TAU; // đảo qua lại như chiếc lông thật
      put(ctx, plume(tones[i % 3]), s.x * w + Math.sin(sway) * u * 0.3, -size + p * (h + size * 2) - Math.abs(Math.cos(sway)) * u * 0.07, size, (i % 2 ? 1 : -1) * 1.05 + Math.cos(sway) * 0.62, Math.min(1, o * 1.6), 0.72 + 0.28 * Math.cos(sway + 1));
    }
  },
  timbay(ctx, { w, h, u, t, n, v, k, o, l }) {
    const tones = [['#ffd3e2', '#ff7aa6'], ['#ffe3ec', '#ffa9c6'], ['#f3d6ff', '#c58cf5']].map(pair => pair.map(color => blend(color, '#5a1c40', (1 - l) * 0.5)));
    for (const [i, s] of spots.slice(0, Math.ceil(n * 0.8)).entries()) {
      const p = travel(t, s.y, 0.22 * v * (0.7 + s.b * 0.8)), size = u * (0.06 + s.a * s.a * 0.15) * k * clamp(0.4 + p * 4);
      put(ctx, heart(...tones[i % 3]), s.x * w + Math.sin(p * TAU * 1.5 + s.c * TAU) * u * 0.13, h + size - p * (h + size * 2), size, Math.sin(p * TAU * 1.5 + s.d * TAU) * 0.32, Math.min(1, o * 1.45) * edge(p, 5));
    }
  },
  notnhac(ctx, { w, h, u, t, n, v, k, o, l, pale }) {
    const flowing = (x, lane) => h * 0.5 + Math.sin(x / w * TAU * 1.2 + t * TAU / LOOP * turns(0.2 * v)) * h * 0.16 + (lane - 2) * Math.min(h * 0.1, u * 0.12);
    ctx.save(); ctx.strokeStyle = pale ? '#b495f0' : '#ffffff'; ctx.lineWidth = Math.max(1, u * 0.012); ctx.globalAlpha *= 0.42 * Math.min(1, o * 1.3); // năm dòng kẻ uốn lượn
    for (let lane = 0; lane < 5; lane++) { ctx.beginPath(); for (let i = 0; i <= 24; i++) ctx[i ? 'lineTo' : 'moveTo'](i / 24 * w, flowing(i / 24 * w, lane)); ctx.stroke(); }
    ctx.restore();
    const sets = [['#ff9fc4', '#e8619a'], ['#9fc4ff', '#5f86e8'], ['#ffcf7a', '#f09a3a'], ['#b8a2ff', '#7f62e0']].map(pair => pair.map(color => blend(color, '#2a1a40', (1 - l) * 0.5)));
    for (const [i, s] of spots.slice(0, Math.ceil(n * 0.42)).entries()) {
      const size = u * (0.15 + s.a * 0.09) * k, p = travel(t, s.g, 0.2 * v), x = -size + p * (w + size * 2);
      put(ctx, note(i % 3 ? 0 : 1, ...sets[i % 4]), x, flowing(clamp(x, 0, w), 2 + (s.y - 0.5) * 7) - Math.abs(beat(t, s.c, 0.4 * v)) * u * 0.08, size, beat(t, s.d, 0.4 * v) * 0.2, Math.min(1, o * 1.6) * edge(p, 9));
    }
  },
  maytroi(ctx, { w, h, u, t, n, v, k, o, l, pale }) {
    for (const [i, s] of spots.slice(0, 6).entries()) put(ctx, glint(pale ? '#ffc65c' : '#fffbe0', pale ? '#fff0cc' : '#ffffff'), s.x * w, s.y * h * 0.6, u * (0.07 + s.a * 0.05) * k, 0, (0.4 + 0.6 * beat(t, s.c, 0.4 * v)) * o * l * 1.4);
    for (let i = 0, count = clamp(Math.round(n / 4), 3, 14); i < count; i++) {
      const s = spots[i + 9], deep = i / count, size = u * (0.26 + deep * 0.34 + s.a * 0.08) * k, p = travel(t, s.g, 0.2 * (deep > 0.55 ? Math.max(1, v * 1.4) : v));
      put(ctx, cloud(pale ? '#b3c5ff' : '#dfe3ff'), -size + p * (w + size * 2), h * (0.16 + deep * 0.86) + beat(t, s.c, 0.2) * u * 0.03, size, 0, Math.min(1, o * (0.85 + deep * 0.6)) * (0.35 + 0.65 * l));
    }
  },
};
/** Có vật bay ngang qua chữ, nên chữ cần quầng nền cho dễ đọc. */
export const CROSSING = new Set(['bongbong', 'canhhoa', 'phaogiay', 'buom', 'longvu', 'timbay', 'notnhac', 'maytroi']);
