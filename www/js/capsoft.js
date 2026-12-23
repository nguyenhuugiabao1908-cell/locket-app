// Các khung caption kiểu mềm: lụa, thú bông, hoa, kem, len, pháo hoa… Cách viết giống các khung trong capframes.js.
import { roundPath } from './captext.js';
import { TAU, clamp, smooth, wave, cycle, random, tint, blend, linear, stamp, glow, disc, spark, twinkle, within, rimPoints, bubble } from './capkit.js';

/** Số điểm chia đều quanh một viên bo góc, cách nhau khoảng step. */
export const around = (w, h, r, step) => Math.max(12, Math.round((2 * (w + h) - 8 * r + TAU * r) / step));

/** Dải lụa bay: centre(u) là tâm dải tại u (0 tới 1). Khúc nào dốc lên thì sáng, dốc xuống thì tối. */
function silk(ctx, centre, half, tones, steps = 28) {
  const rows = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, [ax, ay] = centre(Math.max(0, u - 0.015)), [bx, by] = centre(Math.min(1, u + 0.015)), [x, y] = centre(u);
    const n = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / n, dy = (by - ay) / n, wide = half * (0.78 + 0.22 * Math.sin(u * 9 + 1));
    rows.push([x - dy * wide, y + dx * wide, x + dy * wide, y - dx * wide, clamp(0.56 - dy * 0.95), x - dx * half * 0.9, y - dy * half * 0.9]);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  if (tones.length < 2) { // bóng của dải: một mảng liền
    ctx.fillStyle = tones[0];
    ctx.beginPath();
    rows.forEach(row => ctx.lineTo(row[0], row[1]));
    ctx.lineTo(rows[steps][5], rows[steps][6]);
    rows.reverse().forEach(row => ctx.lineTo(row[2], row[3]));
    ctx.fill();
    return ctx.restore();
  }
  for (let i = 0; i < steps; i++) {
    const a = rows[i], b = rows[i + 1], last = i === steps - 1;
    ctx.fillStyle = ctx.strokeStyle = tones[Math.round((a[4] + b[4]) / 2 * (tones.length - 1))];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    if (last) ctx.lineTo(b[5], b[6]); // đuôi dải cắt chữ V
    ctx.lineTo(b[2], b[3]);
    ctx.lineTo(a[2], a[3]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = 1.8;
  for (const side of [0, 2]) { ctx.beginPath(); rows.forEach((row, i) => (i ? ctx.lineTo(row[side], row[side + 1]) : ctx.moveTo(row[side], row[side + 1]))); ctx.stroke(); }
  ctx.restore();
}
const scale = (from, to, count = 14) => Array.from({ length: count }, (_, i) => blend(from, to, i / (count - 1)));

/** Đường viền gối: bốn góc nhọn mềm hơi nhô ra, cạnh hơi lõm. */
function pillowPath(x, y, w, h) {
  const path = new Path2D(), X = x + w, Y = y + h, c = Math.min(54, h * 0.36);
  path.moveTo(x + c, y + 3);
  path.quadraticCurveTo(x + w / 2, y + 13, X - c, y + 3);
  path.bezierCurveTo(X - c * 0.4, y - 5, X + 9, y - 9, X + 8, y + 8);
  path.bezierCurveTo(X + 7, y + c * 0.5, X - 4, y + c * 0.8, X - 5, y + c);
  path.quadraticCurveTo(X - 11, y + h / 2, X - 5, Y - c);
  path.bezierCurveTo(X - 4, Y - c * 0.8, X + 7, Y - c * 0.5, X + 8, Y - 8);
  path.bezierCurveTo(X + 9, Y + 9, X - c * 0.4, Y + 5, X - c, Y - 3);
  path.quadraticCurveTo(x + w / 2, Y - 11, x + c, Y - 3);
  path.bezierCurveTo(x + c * 0.4, Y + 5, x - 9, Y + 9, x - 8, Y - 8);
  path.bezierCurveTo(x - 7, Y - c * 0.5, x + 4, Y - c * 0.8, x + 5, Y - c);
  path.quadraticCurveTo(x + 11, y + h / 2, x + 5, y + c);
  path.bezierCurveTo(x + 4, y + c * 0.8, x - 7, y + c * 0.5, x - 8, y + 8);
  path.bezierCurveTo(x - 9, y - 9, x + c * 0.4, y - 5, x + c, y + 3);
  path.closePath();
  return path;
}
/** Đường chỉ khâu. */
export function stitch(ctx, path, color, wide = 3, dash = [11, 10]) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.lineCap = 'round';
  ctx.lineWidth = wide;
  ctx.strokeStyle = color;
  ctx.stroke(path);
  ctx.restore();
}
/** Chữ z bay lên khi ngủ. */
function zed(ctx, x, y, size, alpha, color) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.16);
  ctx.globalAlpha *= alpha;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [wide, tone] of [[size * 0.52, '#ffffff'], [size * 0.25, color]]) {
    ctx.lineWidth = wide; ctx.strokeStyle = tone;
    ctx.beginPath(); ctx.moveTo(-size * 0.42, -size * 0.45); ctx.lineTo(size * 0.42, -size * 0.45); ctx.lineTo(-size * 0.42, size * 0.45); ctx.lineTo(size * 0.42, size * 0.45); ctx.stroke();
  }
  ctx.restore();
}
/** Ngọn lửa nến, chân lửa ở (x, y). */
function flame(ctx, x, y, size, time, still, shift) {
  const lick = still ? 0 : wave(time, 0.5, shift) * 0.09 + wave(time, 1.25, shift * 2.3) * 0.07, lean = still ? 0 : wave(time, 1.25, shift * 1.7) * 0.12;
  glow(ctx, '#ffcf6b', x, y - size * 0.6, size * 2.7, 0.5 + lick);
  for (const [part, color] of [[1, '#ffa53d'], [0.72, '#ffd35c'], [0.42, '#fff6cf']]) {
    const tall = size * 1.55 * part * (1 + lick), wide = size * 0.44 * part;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -tall);
    ctx.bezierCurveTo(wide * 0.5, -tall * 0.62, wide * 1.15, -tall * 0.42, wide, -tall * 0.2);
    ctx.bezierCurveTo(wide * 0.8, tall * 0.04, -wide * 0.8, tall * 0.04, -wide, -tall * 0.2);
    ctx.bezierCurveTo(-wide * 1.15, -tall * 0.42, -wide * 0.5, -tall * 0.62, 0, -tall);
    ctx.fill();
    ctx.restore();
  }
}
/** Hai cánh bướm vỗ quanh thân. */
function butterfly(ctx, x, y, size, turn, beat) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  stamp(ctx, 'buom', 0, 0, size, 0, 1, beat);
  stamp(ctx, 'buom', 0, 0, size, 0, 1, -beat);
  ctx.strokeStyle = '#7a5a78'; ctx.lineCap = 'round';
  ctx.lineWidth = 5 * size; ctx.beginPath(); ctx.moveTo(0, -12 * size); ctx.lineTo(0, 22 * size); ctx.stroke();
  ctx.lineWidth = 2.2 * size; ctx.beginPath(); ctx.moveTo(0, -12 * size); ctx.quadraticCurveTo(-4 * size, -30 * size, -14 * size, -34 * size); ctx.moveTo(0, -12 * size); ctx.quadraticCurveTo(4 * size, -30 * size, 14 * size, -34 * size); ctx.stroke();
  ctx.restore();
}
/** Cánh hoa xoay lật khi rơi. */
export function petal(ctx, x, y, size, turn, flip, alpha, color = '#ffc2d3') {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(1, 0.35 + 0.65 * Math.abs(flip));
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = flip > 0 ? color : tint(color, 0.35);
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.bezierCurveTo(-size * 0.5, -size * 0.85, size * 0.6, -size * 0.8, size, -size * 0.16);
  ctx.quadraticCurveTo(size * 0.72, 0, size, size * 0.16);
  ctx.bezierCurveTo(size * 0.6, size * 0.8, -size * 0.5, size * 0.85, -size, 0);
  ctx.fill();
  ctx.restore();
}

export const SOFT_FRAMES = {
  nolua: {
    label: 'Nơ lụa', look: { colorA: '#FFF5F8', colorB: '#FFD2E0', textColor: '#B8507A', font: 'nghieng' }, size: 52, room: 680, pose: 0.4,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(350, text.width + 140), h = text.height + 84, x = -w / 2, y = -h / 2 - 6, r = Math.min(h / 2, 70), path = roundPath(x, y, w, h, r);
      const deep = tint(colorB, -0.3), size = clamp(w / 640, 0.6, 0.8), knot = y - 8, reach = w / 2 + 26;
      const rim = rimPoints(w, h, r, around(w, h, r, 29)).map(([px, py, angle]) => [px, py - 6, Math.cos(angle), Math.sin(angle)]);
      const card = kit.layer([x - 60, y - 60, -x + 60, y + h + 80], ctx => {
        const lace = new Path2D(); // ren: vòng cung trắng quanh mép, mỗi vòng có một lỗ nhỏ
        for (const [px, py, dx, dy] of rim) { lace.moveTo(px + dx * 8 + 18.5, py + dy * 8); lace.arc(px + dx * 8, py + dy * 8, 18.5, 0, TAU); }
        ctx.save(); kit.shadow(ctx, 'rgba(90,30,62,.3)', 30, 13); ctx.fillStyle = '#fffafc'; ctx.fill(lace); ctx.restore();
        ctx.lineWidth = 2; ctx.strokeStyle = tint(colorB, -0.06); ctx.globalAlpha = 0.5; ctx.stroke(lace); ctx.globalAlpha = 1;
        for (const [px, py, dx, dy] of rim) disc(ctx, px + dx * 5, py + dy * 5, 15, '#fffafc');
        for (const [px, py, dx, dy] of rim) { disc(ctx, px + dx * 17, py + dy * 17, 4.3, tint(colorB, -0.09), 0.85); for (const side of [-1, 1]) disc(ctx, px + dx * 11 - dy * side * 9.5, py + dy * 11 + dx * side * 9.5, 2.3, tint(colorB, -0.09), 0.7); }
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { drop: 'rgba(150,60,100,.3)', far: 12, down: 4, dark: `${deep}77`, depth: 16 });
        within(ctx, path, () => { // ánh lụa chéo
          for (const [at, wide, power] of [[0.12, 60, 0.5], [0.3, 26, 0.35], [0.66, 90, 0.42], [0.9, 34, 0.4]]) {
            const sx = x + at * w;
            ctx.save(); ctx.transform(1, 0, -0.5, 1, 0, 0);
            ctx.fillStyle = linear(ctx, sx - wide, 0, sx + wide, 0, 'rgba(255,255,255,0)', `rgba(255,255,255,${power})`, 'rgba(255,255,255,0)');
            ctx.fillRect(sx - wide, y - 10, wide * 2, h + 20); ctx.restore();
          }
        });
        stitch(ctx, roundPath(x + 13, y + 13, w - 26, h - 26, r - 13), `${deep}99`, 2.6, [2, 10]);
      });
      const tones = scale('#F08FB2', '#FFE9F0'), wind = (time, still, u, side) => (still ? Math.sin(u * 8.2 + 0.6) : wave(time, 2.5, side * 0.12 - u * 1.35) + 0.35 * wave(time, 1.25, side * 0.2 - u * 2.1)) * (4 + 15 * u);
      const tail = side => (time, still) => u => [side * (12 + u * reach), knot - 8 - 34 * Math.sin(Math.min(1, u * 1.12) * Math.PI) * (1 - u * 0.45) + 74 * Math.pow(u, 5) + wind(time, still, u, side)];
      return {
        bounds: [x - 44, y - 78 * size - 20, -x + 44, y + h + 34], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.9)', 4, 1],
        under(ctx) { card(ctx); },
        over(ctx, time, still) {
          ctx.save(); ctx.globalAlpha *= 0.16; ctx.translate(2, 8); for (const side of [-1, 1]) silk(ctx, tail(side)(time, still), 15 + size * 9, ['#8a2f57'], 16); ctx.restore(); // bóng dải lụa
          for (const side of [-1, 1]) silk(ctx, tail(side)(time, still), 14 + size * 9, tones);
          stamp(ctx, 'nolua', 0, knot, size * (still ? 1 : 1 + wave(time, 2.5) * 0.014), still ? 0 : wave(time, 5) * 0.02);
          twinkle(ctx, time, still, [[x + 34, y + h - 18, 17], [-x - 26, y + 26, 20], [-x - 74, y + h + 6, 13], [x + w * 0.2, y + 14, 12]], '#ffffff');
        },
      };
    },
  },

  tho: {
    label: 'Thỏ ngủ', look: { colorA: '#F4EEFF', colorB: '#C2B5F5', textColor: '#574A9E', font: 'tron' }, size: 48, room: 700, pose: 1.6,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 130), h = text.height + 76, x = -w / 2, y = -h / 2, path = pillowPath(x, y, w, h), deep = tint(colorB, -0.42);
      const pillow = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}88`, depth: 22, far: 38, down: 17 });
        within(ctx, path, () => { for (let i = 0; i < w / 38; i++) { // sao và chấm nhỏ in trên vải
          const px = x + (i + 0.5) * 38 + (random(i) - 0.5) * 20, py = y + (i % 2 ? 0.2 : 0.8) * h + (random(i + 50) - 0.5) * 24;
          if (i % 3) disc(ctx, px, py, 3.4, '#ffffff', 0.75); else spark(ctx, px, py, 13, 0.8);
        } });
        stitch(ctx, pillowPath(x + 15, y + 15, w - 30, h - 30), 'rgba(255,255,255,.95)', 3);
      });
      const rest = [x + 166, y + 12], sky = [-x - 92, y - 112];
      const stars = [[-46, 26, 0.44], [-6, 40, 0.5], [36, 34, 0.4]];
      return {
        bounds: [x - 18, sky[1] - 78, -x + 18, y + h + 24], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.85)', 5, 1],
        under(ctx, time, still) {
          const swing = still ? 0 : wave(time, 5) * 0.05;
          glow(ctx, '#fff0b8', sky[0], sky[1], 132, still ? 0.5 : 0.5 + wave(time, 2.5) * 0.12);
          stars.forEach(([dx, long, size], i) => { // sao treo dưới vầng trăng, đung đưa
            const top = [sky[0] + dx, sky[1] + 40 - Math.abs(dx) * 0.3], sway = still ? 0 : wave(time, 2.5, i * 0.31) * 0.16;
            ctx.save(); ctx.translate(...top); ctx.rotate(sway);
            ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, long); ctx.stroke();
            glow(ctx, '#ffe48a', 0, long + 14, 60 * size, still ? 0.6 : 0.5 + 0.4 * wave(time, 2.5, i * 0.31));
            stamp(ctx, 'treo', 0, long + 40 * size, size, sway * 0.6); ctx.restore();
          });
          stamp(ctx, 'trang', sky[0], sky[1], 0.64, -0.2 + swing);
          pillow(ctx);
        },
        over(ctx, time, still) {
          const breath = still ? 0 : wave(time, 2.5);
          ctx.save();
          ctx.translate(...rest);
          ctx.scale(1 - breath * 0.006, 1 + breath * 0.026); // thở đều
          stamp(ctx, 'tho', 0, -62, 0.86);
          ctx.restore();
          for (let i = 0; i < 3; i++) { const p = still ? [0.24, 0.5, 0.78][i] : cycle(time, 2.5, i / 3); zed(ctx, rest[0] - 38 + p * 66 + Math.sin(p * 9 + i) * 7, rest[1] - 134 - p * 84, 12 + p * 15, Math.min(1, p * 5, (1 - p) * 3.4), '#8f7ee0'); }
          stamp(ctx, 'dam', x + 34 + (still ? 0 : wave(time, 5) * 9), y + h - 2, 0.58); stamp(ctx, 'dam', -x - 40 - (still ? 0 : wave(time, 5, 0.2) * 9), y + h + 4, 0.7);
          twinkle(ctx, time, still, [[x + 40, y - 40, 14], [rest[0] + 190, y - 34, 12], [-x + 2, y + 18, 14]], '#fff6d0');
        },
      };
    },
  },

  hoa: {
    label: 'Vườn hoa', look: { colorA: '#FFFEFA', colorB: '#FFEFE6', textColor: '#96566E', font: 'viettay' }, size: 54, room: 630, pose: 0.9,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 200), h = text.height + 84, x = -w / 2, y = -h / 2, r = Math.min(h / 2, 58), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.36);
      const card = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}55`, depth: 14 });
        ctx.lineWidth = 2.6; ctx.strokeStyle = '#eec4a4'; ctx.stroke(roundPath(x + 12, y + 12, w - 24, h - 24, r - 12));
        ctx.lineWidth = 1.4; ctx.strokeStyle = '#f3b9c6'; ctx.stroke(roundPath(x + 18, y + 18, w - 36, h - 36, r - 18));
      });
      const stems = [['canh2', x + w * 0.3, 0.8, -0.16], ['canh1', x + w * 0.4, 0.92, 0.05], ['canh2', x + w * 0.52, 0.74, 0.2]];
      const falls = Array.from({ length: 9 }, (_, i) => ({ x: (random(i + 4) - 0.5) * (w + 150), late: random(i + 20), size: 8 + random(i + 40) * 6, turn: random(i + 60) * 6, color: ['#ffc2d3', '#ffd9c0', '#dccbfa'][i % 3] }));
      return {
        bounds: [x - 104, y - 150, -x + 88, y + h + 64], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.9)', 4, 1],
        under(ctx, time, still) {
          stems.forEach(([name, sx, size, lean], i) => stamp(ctx, name, sx, y + 24, size, lean + (still ? 0 : wave(time, 2.5, i * 0.22) * 0.045)));
          card(ctx);
          for (const fall of falls) { const p = still ? fall.late : cycle(time, 5, fall.late); petal(ctx, fall.x + (still ? 0 : wave(time, 2.5, fall.late) * 26), y - 130 + p * (h + 190), fall.size, fall.turn + p * 7, Math.sin(p * 17 + fall.turn), Math.min(1, p * 6, (1 - p) * 6) * 0.95, fall.color); }
        },
        over(ctx, time, still) {
          const sway = still ? 0 : wave(time, 5) * 0.022;
          stamp(ctx, 'bo1', x + 26, y + h - 22, 0.84, sway); stamp(ctx, 'bo2', -x - 26, y + 14, 0.86, -sway);
          const t = still ? 0.12 : cycle(time, 5), bx = -x - 150 + Math.sin(t * TAU) * 78, by = y - 74 + Math.sin(t * TAU * 2) * 26; // bướm lượn hình số tám
          butterfly(ctx, bx, by, 0.62, 0.3 + Math.cos(t * TAU) * 0.35, still ? 0.86 : 0.3 + 0.7 * Math.abs(wave(time, 0.625)));
        },
      };
    },
  },

  banh: {
    label: 'Bánh kem', look: { colorA: '#FFE3EC', colorB: '#FFB9CE', textColor: '#A93A63', font: 'keo' }, size: 50, room: 700, pose: 0.3,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 112), h = text.height + 84, x = -w / 2, y = -h / 2 - 8, path = roundPath(x, y, w, h, 30), foot = y + h, deep = tint(colorB, -0.36);
      // Lớp kem phủ mặt bánh, chảy xuống thành giọt dài ngắn.
      const cream = new Path2D(), drips = Math.max(6, Math.round(w / 62)), step = (w + 16) / drips;
      cream.moveTo(x - 8, y + 12);
      cream.bezierCurveTo(x - 12, y - 22, x + 26, y - 26, x + 60, y - 25);
      cream.lineTo(-x - 60, y - 25);
      cream.bezierCurveTo(-x - 26, y - 26, -x + 12, y - 22, -x + 8, y + 12);
      for (let i = drips; i > 0; i--) {
        const right = x - 8 + step * i, left = right - step, long = 8 + (i % 2 ? 1 : 0.25) * (12 + random(i + 7) * 12), mid = (left + right) / 2;
        cream.bezierCurveTo(right - 1, y + 14 + long, mid + step * 0.24, y + 18 + long, mid + step * 0.16, y + 14 + long * 0.4);
        cream.bezierCurveTo(mid + step * 0.04, y + 6, mid - step * 0.2, y + 4, left, y + 12);
      }
      cream.closePath();
      const spots = Array.from({ length: Math.max(4, Math.floor((w - 40) / 84)) }, (_, i, all = Math.max(4, Math.floor((w - 40) / 84))) => x + 20 + (i + 0.5) * (w - 40) / all);
      const cake = kit.layer([x - 90, y - 120, -x + 90, foot + 90], ctx => {
        const plate = new Path2D(); plate.ellipse(0, foot + 12, w / 2 + 52, 25, 0, 0, TAU);
        kit.puff(ctx, plate, linear(ctx, 0, foot - 10, 0, foot + 38, '#ffffff', '#f6e3ea'), { dark: 'rgba(150,70,110,.3)', depth: 8, far: 30, down: 14 });
        ctx.lineWidth = 2.4; ctx.strokeStyle = '#efc79a'; ctx.beginPath(); ctx.ellipse(0, foot + 10, w / 2 + 40, 17, 0, 0, Math.PI); ctx.stroke();
        kit.puff(ctx, path, linear(ctx, 0, y, 0, foot, colorA, colorB), { drop: 'rgba(150,60,100,.28)', far: 14, down: 6, dark: `${deep}66`, light: null, depth: 18 });
        within(ctx, path, () => { ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < w / 26; i++) disc(ctx, x + random(i) * w, foot - 44 + random(i + 60) * 26, 2.6, '#ffffff', 0.55); });
        const pearl = new Path2D(), count = Math.round((w + 12) / 33); // viền kem quanh chân bánh
        for (let i = 0; i <= count; i++) { const px = x - 6 + i * (w + 12) / count; pearl.moveTo(px + 18, foot + 2); pearl.arc(px, foot + 2, 18, 0, TAU); }
        ctx.save(); kit.shadow(ctx, 'rgba(150,60,100,.32)', 9, 4); ctx.fillStyle = '#fff6fa'; ctx.fill(pearl); ctx.restore();
        for (let i = 0; i <= count; i++) { const px = x - 6 + i * (w + 12) / count, ball = ctx.createRadialGradient(px - 5, foot - 5, 1, px, foot + 2, 18); ball.addColorStop(0, '#ffffff'); ball.addColorStop(0.55, '#fff4f8'); ball.addColorStop(1, '#ffd5e2'); ctx.fillStyle = ball; ctx.beginPath(); ctx.arc(px, foot + 2, 17.5, 0, TAU); ctx.fill(); }
        kit.puff(ctx, cream, linear(ctx, 0, y - 26, 0, y + 40, '#ffffff', '#fff1f6'), { drop: 'rgba(150,60,100,.3)', far: 12, down: 6, dark: 'rgba(214,120,160,.5)', depth: 8 });
        within(ctx, cream, () => { for (let i = 0; i < w / 15; i++) { // cốm màu
          ctx.save(); ctx.translate(x + random(i + 3) * w, y - 12 + random(i + 90) * 26); ctx.rotate(random(i + 40) * 3); ctx.lineCap = 'round'; ctx.lineWidth = 4.6; ctx.strokeStyle = ['#ff9db8', '#8fd3ff', '#ffd76b', '#b8e59a', '#c9b3ff'][i % 5]; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke(); ctx.restore();
        } });
      });
      const candles = [-1, 0, 1].map(i => ({ x: i * Math.min(74, w * 0.16), y: y - 57 - (i ? 0 : 6), art: ['nen1', 'nen2', 'nen3'][i + 1], late: i * 0.3 + 0.4 }));
      const topping = kit.layer([x - 30, y - 110, -x + 30, y + 20], ctx => {
        spots.forEach((px, i) => { if (Math.abs(px) > Math.min(74, w * 0.16) + 40) stamp(ctx, i % 2 ? 'dautay' : 'kem', px, y - (i % 2 ? 44 : 34), i % 2 ? 0.86 : 0.8, i % 2 ? (random(i) - 0.5) * 0.4 : 0); });
      });
      const base = kit.layer([-130, y - 70, 130, y + 20], ctx => { for (const px of [-1.5, -0.5, 0.5, 1.5]) stamp(ctx, 'kem', px * Math.min(74, w * 0.16), y - 26, 0.56); });
      const paper = Array.from({ length: 18 }, (_, i) => ({ x: (random(i + 2) - 0.5) * (w + 80), late: random(i + 21), color: ['#ff9db8', '#8fd3ff', '#ffd76b', '#b8e59a', '#c9b3ff'][i % 5], turn: random(i + 40) * 6 }));
      return {
        bounds: [x - 54, y - 156, -x + 54, foot + 40], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.8)', 5, 1],
        under(ctx, time, still) {
          for (const bit of paper) { // giấy màu rơi phía sau
            const p = still ? bit.late : cycle(time, 5, bit.late);
            ctx.save(); ctx.translate(bit.x + (still ? 0 : wave(time, 2.5, bit.late) * 16), y - 158 + p * 150); ctx.rotate(bit.turn + p * 5); ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(p * 14 + bit.turn)));
            ctx.globalAlpha *= Math.min(1, p * 5, (1 - p) * 4); ctx.fillStyle = bit.color; ctx.fill(roundPath(-7, -4.5, 14, 9, 3)); ctx.restore();
          }
          for (const { x: cx, y: cy, art } of candles) stamp(ctx, art, cx, cy, 1);
          for (const { x: cx, y: cy, late } of candles) flame(ctx, cx, cy - 56, 19, time, still, late);
          topping(ctx); base(ctx); cake(ctx);
        },
        over(ctx, time, still) { twinkle(ctx, time, still, [[x - 26, y + 6, 17], [-x + 18, y + h * 0.4, 19], [w * 0.3, y - 92, 13], [-w * 0.33, y - 104, 15]], '#fff6cf'); },
      };
    },
  },

  gau: {
    label: 'Gấu bông', look: { colorA: '#FFFCF6', colorB: '#FFE4CB', textColor: '#8A5232', font: 'vuinhon' }, size: 47, room: 700, pose: 0.3,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(420, text.width + 122), h = text.height + 82, x = -w / 2, y = -h / 2 - 8, r = Math.min(h / 2, 58), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.42);
      const board = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}66`, depth: 18 });
        within(ctx, path, () => { for (let i = 0; i < w / 64; i++) { // trái tim chìm trên vải
          const px = x + (i + 0.5) * 64, py = y + (i % 2 ? 0.24 : 0.78) * h; ctx.save(); ctx.translate(px, py); ctx.rotate((random(i) - 0.5) * 0.8); ctx.scale(0.3, 0.3); ctx.globalAlpha = 0.5; ctx.fillStyle = tint(colorB, -0.06);
          ctx.beginPath(); ctx.moveTo(0, 40); ctx.bezierCurveTo(-52, 6, -46, -36, -20, -36); ctx.bezierCurveTo(-8, -36, -2, -28, 0, -20); ctx.bezierCurveTo(2, -28, 8, -36, 20, -36); ctx.bezierCurveTo(46, -36, 52, 6, 0, 40); ctx.fill(); ctx.restore();
        } });
        stitch(ctx, roundPath(x + 13, y + 13, w - 26, h - 26, r - 13), `${tint(colorB, -0.26)}`, 3);
      });
      const hearts = Array.from({ length: 5 }, (_, i) => ({ dx: [-34, 46, 8, 74, -6][i], late: i / 5, size: 0.22 + random(i + 12) * 0.16 }));
      return {
        bounds: [x - 14, y - 172, -x + 14, y + h + 44], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.8)', 5, 1],
        under(ctx, time, still) {
          const hi = still ? 0.1 : wave(time, 0.625) * 0.2 * smooth(Math.sin(cycle(time, 5) * TAU) * 1.6 + 0.5); // vẫy rồi nghỉ
          stamp(ctx, 'vay', 104, y + 6, 0.98, 0.56 + hi);
          if (!still) for (const heart of hearts) { const p = cycle(time, 2.5, heart.late); stamp(ctx, 'timmem', 186 + heart.dx * p, y - 96 - p * 74, heart.size * Math.min(1, 0.4 + p * 2), wave(time, 2.5, heart.late) * 0.3, Math.min(1, p * 6, (1 - p) * 3)); }
          else [[176, -128, 0.34], [214, -92, 0.24]].forEach(([hx, hy, size]) => stamp(ctx, 'timmem', hx, y + hy, size, 0.2));
          stamp(ctx, 'gau', 0, y - 62 + (still ? 0 : wave(time, 2.5) * 3), 0.98, still ? 0.02 : wave(time, 5, 0.1) * 0.045);
          board(ctx);
        },
        over(ctx, time, still) {
          stamp(ctx, 'om', -112, y - 9 + (still ? 0 : wave(time, 2.5) * 1.5), 0.82, 0.06);
          const kick = still ? 0 : wave(time, 1.25) * 0.09;
          stamp(ctx, 'gan', -72, y + h + 4, 0.92, -0.16 + kick); stamp(ctx, 'gan', 72, y + h + 4, 0.92, 0.16 + kick);
        },
      };
    },
  },

  vit: {
    label: 'Vịt tắm', look: { colorA: '#FFFFFF', colorB: '#CDE8FF', textColor: '#3E7AB8', font: 'tron' }, size: 48, room: 660, pose: 0.7,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 140), h = text.height + 92, x = -w / 2, y = -h / 2 - 12, deep = tint(colorB, -0.4), bend = Math.min(h * 0.72, 104);
      const tub = new Path2D();
      tub.moveTo(x, y);
      tub.lineTo(-x, y);
      tub.bezierCurveTo(-x - 2, y + h - bend * 0.5, -x - bend * 0.4, y + h, -x - bend, y + h);
      tub.lineTo(x + bend, y + h);
      tub.bezierCurveTo(x + bend * 0.4, y + h, x + 2, y + h - bend * 0.5, x, y);
      tub.closePath();
      const rail = roundPath(x - 26, y - 20, w + 52, 36, 18);
      const bath = kit.layer([x - 90, y - 60, -x + 90, y + h + 90], ctx => {
        for (const side of [-1, 1]) { const leg = new Path2D(), lx = side * (w / 2 - bend * 0.9); leg.ellipse(lx, y + h + 4, 24, 20, side * 0.3, 0, TAU); kit.puff(ctx, leg, linear(ctx, 0, y + h - 14, 0, y + h + 26, '#ffe3c4', '#f0b089'), { dark: 'rgba(160,80,50,.5)', depth: 7, far: 20, down: 9 }); }
        kit.puff(ctx, tub, linear(ctx, 0, y, 0, y + h, colorA, tint(colorB, 0.35), colorB), { dark: `${deep}66`, light: null, depth: 20 });
        within(ctx, tub, () => { ctx.fillStyle = linear(ctx, 0, y + 12, 0, y + 48, `${deep}55`, `${deep}00`); ctx.fillRect(x, y + 12, w, 40); }); // bóng của vành bồn
        kit.puff(ctx, rail, linear(ctx, 0, y - 20, 0, y + 16, '#ffffff', tint(colorB, 0.55)), { drop: `${deep}66`, far: 10, down: 5, dark: `${deep}66`, depth: 7 });
      });
      /** Bọt xà phòng: nhiều cụm tròn chồng nhau. */
      const foam = (seed, base, lift, low, high) => {
        const balls = []; for (let i = 0, count = Math.round(w / 31); i <= count; i++) { const u = i / count, dome = Math.sin(clamp(u, 0.04, 0.96) * Math.PI); balls.push([x + 8 + u * (w - 16) + (random(seed + i) - 0.5) * 20, base - lift * (0.35 + dome * 0.65) * (0.4 + random(seed + i + 30) * 0.8), low + random(seed + i + 60) * (high - low)]); }
        return kit.layer([x - 60, base - lift - high - 40, -x + 60, base + high + 50], ctx => {
          const all = new Path2D(); for (const [bx, by, br] of balls) { all.moveTo(bx + br, by); all.arc(bx, by, br, 0, TAU); }
          ctx.save(); kit.shadow(ctx, 'rgba(70,110,170,.3)', 16, 7); ctx.fillStyle = '#ffffff'; ctx.fill(all); ctx.restore();
          for (const [bx, by, br] of balls) { const ball = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.4, br * 0.1, bx, by, br); ball.addColorStop(0, '#ffffff'); ball.addColorStop(0.62, '#fbfdff'); ball.addColorStop(1, '#d6e9fd'); ctx.fillStyle = ball; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill(); }
          for (const [bx, by, br] of balls) { ctx.globalAlpha = 0.9; disc(ctx, bx - br * 0.36, by - br * 0.44, br * 0.13, '#ffffff'); }
        });
      };
      const behind = foam(3, y - 14, 36, 22, 38), front = foam(41, y - 8, 14, 15, 27);
      const float = Array.from({ length: 11 }, (_, i) => ({ x: (random(i + 6) - 0.5) * (w + 60), late: random(i + 16), r: 9 + random(i + 26) * 17, sway: random(i + 36) }));
      const seat = [x + w * 0.27, y - 62], tap = [-x - 82, y - 26];
      return {
        bounds: [x - 40, y - 184, -x + 40, y + h + 28], body: { path: tub, x, y, w, h }, ink: ['rgba(255,255,255,.95)', 5, 1],
        under(ctx, time, still) {
          stamp(ctx, 'voi', tap[0], tap[1], 1.06);
          behind(ctx);
          const bob = still ? 0 : wave(time, 2.5);
          stamp(ctx, 'vit', seat[0] + (still ? 0 : wave(time, 5) * 12), seat[1] + bob * 6, 0.92, still ? -0.04 : -0.02 + wave(time, 2.5, 0.2) * 0.07);
          const drop = still ? 0.3 : cycle(time, 1.25); // giọt nước rơi từ vòi
          if (drop < 0.62) { const dy = tap[1] - 66 + Math.pow(drop / 0.62, 2) * 52; ctx.save(); ctx.globalAlpha *= 0.9; ctx.fillStyle = '#9fd4ff'; ctx.beginPath(); ctx.moveTo(tap[0] - 64, dy - 12); ctx.quadraticCurveTo(tap[0] - 55, dy + 2, tap[0] - 64, dy + 5); ctx.quadraticCurveTo(tap[0] - 73, dy + 2, tap[0] - 64, dy - 12); ctx.fill(); ctx.restore(); }
          bath(ctx);
          ctx.save(); ctx.translate(still ? 0 : wave(time, 5, 0.3) * 4, 0); front(ctx); ctx.restore();
        },
        over(ctx, time, still) {
          for (const ball of float) { const p = still ? ball.late * 0.8 : cycle(time, ball.r > 18 ? 5 : 2.5, ball.late); bubble(ctx, ball.x + (still ? 0 : wave(time, 2.5, ball.sway) * 13), y - 12 - p * 158, ball.r * (0.5 + 0.5 * Math.min(1, p * 4)), Math.min(1, p * 6, (1 - p) * 7)); }
        },
      };
    },
  },

  len: {
    label: 'Len ấm', look: { colorA: '#F9BCC6', colorB: '#E68FA2', textColor: '#A8435F', font: 'vuinhon' }, size: 47, room: 620, pose: 0.8,
    build(kit, text, { colorA, colorB }) {
      const pw = Math.max(290, text.width + 76), ph = text.height + 32, w = pw + 104, h = ph + 122, x = -w / 2, y = -h / 2, path = roundPath(x, y, w, h, 44), patch = roundPath(-pw / 2, -ph / 2, pw, ph, 28);
      const sw = w / Math.round(w / 17 / 6) / 6, sh = 12.2, deep = tint(colorB, -0.36);
      /** Một mũi đan hình chữ V, vẽ sẵn theo màu rồi dán lại nhiều lần. */
      const knot = color => kit.layer([-sw * 0.75, -sh * 1.1, sw * 0.75, sh * 1.1], ctx => {
        for (const side of [-1, 1]) {
          ctx.save(); ctx.translate(side * sw * 0.25, 0); ctx.rotate(side * 0.46);
          ctx.fillStyle = linear(ctx, -sw * 0.26, 0, sw * 0.26, 0, tint(color, 0.34), color, tint(color, -0.2));
          ctx.beginPath(); ctx.ellipse(0, 0, sw * 0.255, sh * 0.82, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-sw * 0.07, -sh * 0.5); ctx.lineTo(-sw * 0.05, sh * 0.42); ctx.stroke();
          ctx.restore();
        }
      });
      const HEART = ['.X.X..', 'XXXXX.', '.XXX..', '..X...'], rows = Math.ceil(h / sh) + 1, cols = Math.ceil(w / sw), low = Math.round((h - 57) / sh);
      const plain = Array.from({ length: 6 }, (_, i) => knot(blend(colorA, colorB, i / 5))), white = knot('#FFF6EE');
      const wool = kit.layer([x - 50, y - 50, -x + 50, y + h + 70], ctx => {
        ctx.save(); kit.shadow(ctx, 'rgba(64,26,54,.34)', 34, 15); ctx.fillStyle = tint(colorB, -0.16); ctx.fill(path); ctx.restore();
        within(ctx, path, () => {
          for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
            const band = row >= 1 && row < 5 ? row - 1 : row >= low && row < low + 4 ? row - low : -1;
            const mark = band >= 0 && HEART[band][col % 6] === 'X', put = mark ? white : plain[Math.min(5, Math.floor(row / rows * 6))];
            ctx.save(); ctx.translate(x + (col + 0.5) * sw, y + row * sh + 4); put(ctx); ctx.restore();
          }
        });
        kit.puff(ctx, path, 'rgba(0,0,0,0)', { drop: null, dark: `${deep}99`, light: 'rgba(255,255,255,.55)', depth: 15 });
        kit.puff(ctx, patch, linear(ctx, 0, -ph / 2, 0, ph / 2, '#FFFDF8', '#FBEDE2'), { drop: `${deep}88`, far: 14, down: 6, dark: 'rgba(190,120,100,.3)', depth: 8 });
        stitch(ctx, roundPath(-pw / 2 + 10, -ph / 2 + 10, pw - 20, ph - 20, 20), tint(colorB, -0.08), 3.4, [9, 9]);
      });
      const drops = Array.from({ length: Math.round((w - 40) / 74) }, (_, i, all) => ({ x: x + 20 + (i + 0.5) * (w - 40) / Math.round((w - 40) / 74), art: i % 2 ? 'cuc2' : 'cuc1', late: i * 0.13, long: 16 + (i % 2) * 7 }));
      const ball = [-x - 34, y - 6];
      return {
        bounds: [x - 16, y - 92, -x + 34, y + h + 66], body: { path: patch, x: -pw / 2, y: -ph / 2, w: pw, h: ph }, ink: ['rgba(255,255,255,.8)', 4, 1],
        under(ctx, time, still) {
          for (const drop of drops) { // dây quả bông dưới chân, đung đưa lần lượt
            ctx.save(); ctx.translate(drop.x, y + h - 6); ctx.rotate(still ? 0 : wave(time, 2.5, drop.late) * 0.2);
            ctx.strokeStyle = '#FFF1E6'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, drop.long); ctx.stroke();
            stamp(ctx, drop.art, 0, drop.long + 18, 0.56); ctx.restore();
          }
          const roll = still ? 0 : wave(time, 5) * 0.2;
          stamp(ctx, 'que', ball[0] - 6, ball[1] - 20, 0.72, 0.1 + roll * 0.25);
          wool(ctx);
        },
        over(ctx, time, still) {
          const roll = still ? 0 : wave(time, 5) * 0.2;
          ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#F3D3C0'; ctx.lineWidth = 5; // sợi len thả xuống
          ctx.beginPath(); ctx.moveTo(ball[0] - 34, ball[1] + 24); ctx.bezierCurveTo(ball[0] - 74, ball[1] + 62 + roll * 30, ball[0] - 96, ball[1] - 4, ball[0] - 132, ball[1] + 20); ctx.stroke(); ctx.restore();
          stamp(ctx, 'cuonlen', ball[0], ball[1], 0.98, roll);
          twinkle(ctx, time, still, [[x + 22, y - 6, 15], [x - 4, y + h * 0.5, 13], [ball[0] - 60, y - 40, 12]], '#ffffff');
        },
      };
    },
  },

  phao: {
    label: 'Pháo hoa', look: { colorA: '#3F468F', colorB: '#7A55B0', textColor: '#FFF1C6', font: 'coveo' }, size: 54, room: 690, pose: 1.1,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(400, text.width + 150), h = text.height + 78, x = -w / 2, y = -h / 2, r = Math.min(h / 2, 66), path = roundPath(x, y, w, h, r), gold = ctx => linear(ctx, x, y, -x, y + h, '#f6c56a', '#fff3c4', '#eeb65c', '#fff0bd', '#f1bd62');
      const card = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, x, y, -x, y + h, colorA, colorB), { drop: 'rgba(30,16,60,.4)', dark: 'rgba(20,10,50,.5)', light: 'rgba(214,200,255,.55)', depth: 18 });
        within(ctx, path, () => { for (let i = 0; i < w / 9; i++) { const dx = random(i + 1), dy = random(i + 70); disc(ctx, x + dx * w, y + dy * h, 1 + random(i + 140) * 2, i % 3 ? '#ffe7a8' : '#ffffff', 0.25 + random(i + 210) * 0.5); } }); // bụi vàng
        ctx.lineWidth = 6; ctx.strokeStyle = gold(ctx); ctx.stroke(path);
        ctx.lineWidth = 1.8; ctx.globalAlpha = 0.75; ctx.stroke(roundPath(x + 12, y + 12, w - 24, h - 24, r - 12)); ctx.globalAlpha = 1;
      });
      const bursts = [[-0.34, 142, 112, ['#ffc857', '#fff3c9'], 0], [0.03, 214, 146, ['#ff8fbb', '#ffe1ec'], 0.4], [0.38, 150, 116, ['#7fccff', '#e0f4ff'], 0.72], [-0.2, 268, 78, ['#b79bff', '#efe6ff'], 0.56], [0.22, 104, 70, ['#8fe8b8', '#e6fff1'], 0.18]]
        .map(([dx, up, size, colors, late], i) => ({ x: dx * w, y: y - up, size, colors, late, rays: Array.from({ length: size > 80 ? 30 : 20 }, (_, n, all) => ({ turn: (n + random(n + i * 40) * 0.5) / (size > 80 ? 30 : 20) * TAU, far: n % 2 ? 1 : 0.62 + random(n + i * 9) * 0.16, blink: random(n + i * 17) })) }));
      const bits = Array.from({ length: 16 }, (_, i) => ({ turn: -2.1 + (random(i + 8) - 0.5) * 1.1, speed: 110 + random(i + 28) * 130, late: random(i + 48) * 0.16, color: ['#ff9db8', '#ffe08a', '#9fdcff', '#c9b3ff', '#b6f0cf'][i % 5], spin: random(i + 68) * 6 }));
      return {
        bounds: [x - 88, y - 340, -x + 66, y + h + 34], body: { path, x, y, w, h }, ink: ['rgba(26,12,56,.7)', 5, 2],
        under(ctx, time, still) {
          ctx.save();
          ctx.lineCap = 'round';
          bursts.forEach((burst, n) => {
            const p = still ? [0.62, 0.5, 0.56, 0.7, 0.44][n] : cycle(time, 2.5, burst.late);
            if (p < 0.2) { // vệt sáng bay lên
              const q = p / 0.2, top = y + (burst.y - y) * (1 - Math.pow(1 - q, 2));
              ctx.strokeStyle = burst.colors[1]; ctx.globalAlpha = 0.85; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(burst.x, top); ctx.lineTo(burst.x, Math.min(y, top + 26)); ctx.stroke(); glow(ctx, burst.colors[0], burst.x, top, 20, 0.9);
              return;
            }
            const q = (p - 0.2) / 0.8, reach = burst.size * (1 - Math.pow(1 - q, 3)), fade = Math.min(1, Math.pow((1 - q) * 1.45, 1.2));
            glow(ctx, burst.colors[0], burst.x, burst.y, burst.size * (0.75 + q * 0.6), Math.max(0, 0.8 - q));
            for (const ray of burst.rays) {
              const dx = Math.cos(ray.turn), dy = Math.sin(ray.turn), far = reach * ray.far, near = far * (0.6 + q * 0.28), sink = q * q * 40, light = fade * (q > 0.45 ? 0.45 + 0.55 * Math.abs(Math.sin(q * 26 + ray.blink * 9)) : 1);
              if (light < 0.03) continue;
              ctx.globalAlpha = light; ctx.strokeStyle = burst.colors[0]; ctx.lineWidth = 5.6 * (1 - q * 0.45);
              ctx.beginPath(); ctx.moveTo(burst.x + dx * near, burst.y + dy * near + sink * 0.8); ctx.lineTo(burst.x + dx * far, burst.y + dy * far + sink); ctx.stroke();
              ctx.fillStyle = burst.colors[1]; ctx.beginPath(); ctx.arc(burst.x + dx * far, burst.y + dy * far + sink, 4.6 * (1 - q * 0.35), 0, TAU); ctx.fill();
            }
          });
          ctx.restore();
          card(ctx);
          within(ctx, path, () => { // ánh vàng lướt qua
            const p = still ? 0.3 : cycle(time, 5) * 1.7; if (p >= 1) return;
            const sx = x - 150 + p * (w + 300); ctx.transform(1, 0, -0.45, 1, 0, 0); ctx.fillStyle = linear(ctx, sx - 70, 0, sx + 70, 0, 'rgba(255,240,196,0)', 'rgba(255,240,196,.34)', 'rgba(255,240,196,0)'); ctx.fillRect(sx - 70, y - 10, 140, h + 20);
          });
        },
        over(ctx, time, still) {
          const mouth = [x - 22, y + h - 66]; // giấy màu bắn ra từ ống
          for (const bit of bits) {
            const p = still ? 0.2 + bit.late * 3 : (cycle(time, 2.5, 0.1) - bit.late) / 0.8; if (p <= 0 || p >= 1) continue;
            const q = 1 - Math.pow(1 - p, 2.4), bx = mouth[0] + Math.cos(bit.turn) * bit.speed * q * 0.62, by = mouth[1] + Math.sin(bit.turn) * bit.speed * q + p * p * 90;
            ctx.save(); ctx.translate(bx, by); ctx.rotate(bit.spin + p * 9); ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(p * 12 + bit.spin))); ctx.globalAlpha = Math.min(1, (1 - p) * 3); ctx.fillStyle = bit.color; ctx.fill(roundPath(-7, -4.5, 14, 9, 3)); ctx.restore();
          }
          const kick = still ? 0 : Math.max(0, 1 - cycle(time, 2.5, 0.1) * 7) * 0.12;
          ctx.save(); ctx.translate(x + 8, y + h - 30); ctx.scale(-1, 1); stamp(ctx, 'phao', 0, 0, 0.82, -0.1 - kick); ctx.restore();
          const clink = still ? 0 : wave(time, 2.5) * 0.045;
          stamp(ctx, 'ly', -x - 6, y + h - 44, 0.8, 0.06 + clink);
          twinkle(ctx, time, still, [[-x - 70, y + 8, 19], [x + w * 0.22, y + 2, 14], [x + w * 0.6, y + h - 2, 16]], '#fff6d6');
        },
      };
    },
  },

  thu: {
    label: 'Thư có cánh', look: { colorA: '#FFD3DF', colorB: '#F79DB9', textColor: '#B24C72', font: 'viettay' }, size: 54, room: 600, pose: 0.5,
    build(kit, text, { colorA, colorB }) {
      const lw = Math.max(310, text.width + 92), top = -text.height / 2 - 48, mouth = text.height / 2 + 4, ew = lw + 60, bottom = mouth + 122, x = -ew / 2, deep = tint(colorB, -0.36);
      const letter = roundPath(-lw / 2, top, lw, mouth + 70 - top, 16), back = roundPath(x, mouth - 6, ew, bottom - mouth + 6, 24);
      const peak = Math.max(top + 12, mouth - 144), flap = new Path2D(); flap.moveTo(x + 8, mouth + 6); flap.quadraticCurveTo(x + 2, mouth - 8, x + 20, mouth - 18); flap.lineTo(-24, peak + 16); flap.quadraticCurveTo(0, peak, 24, peak + 16); flap.lineTo(-x - 20, mouth - 18); flap.quadraticCurveTo(-x - 2, mouth - 8, -x - 8, mouth + 6); flap.closePath();
      const pocket = new Path2D(); pocket.moveTo(x, mouth + 4); pocket.quadraticCurveTo(x, mouth - 10, x + 14, mouth - 3); pocket.lineTo(-22, mouth + 62); pocket.quadraticCurveTo(0, mouth + 76, 22, mouth + 62); pocket.lineTo(-x - 14, mouth - 3); pocket.quadraticCurveTo(-x, mouth - 10, -x, mouth + 4);
      pocket.lineTo(-x, bottom - 24); pocket.quadraticCurveTo(-x, bottom, -x - 24, bottom); pocket.lineTo(x + 24, bottom); pocket.quadraticCurveTo(x, bottom, x, bottom - 24); pocket.closePath();
      const paper = kit.layer([x - 50, Math.min(top, mouth - 150) - 50, -x + 50, bottom + 70], ctx => {
        kit.puff(ctx, back, tint(colorB, -0.05), { dark: `${deep}88`, depth: 12 });
        kit.puff(ctx, flap, linear(ctx, 0, mouth - 144, 0, mouth, tint(colorA, -0.03), colorB), { drop: 'rgba(120,40,80,.26)', far: 18, down: 8, dark: `${deep}66`, depth: 10 });
        kit.puff(ctx, letter, linear(ctx, 0, top, 0, mouth + 60, '#FFFFFF', '#FFF5F0'), { drop: 'rgba(120,40,80,.34)', far: 22, down: 8, dark: 'rgba(200,120,130,.22)', depth: 8 });
        ctx.strokeStyle = '#F9D3DD'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; // dòng kẻ mờ
        for (let line = -text.height / 2 + text.lineHeight - 7; line < mouth + 40; line += text.lineHeight) { ctx.beginPath(); ctx.moveTo(-lw / 2 + 26, line); ctx.lineTo(lw / 2 - 26, line); ctx.stroke(); }
        const sx = lw / 2 - 62, sy = top + 6, tag = new Path2D(roundPath(sx - 30, sy - 34, 60, 68, 4)); // con tem răng cưa có đầu gấu
        for (let i = 0; i <= 6; i++) { tag.moveTo(sx - 30 + i * 10 + 4, sy - 34); tag.arc(sx - 30 + i * 10, sy - 34, 4, 0, TAU); tag.moveTo(sx - 30 + i * 10 + 4, sy + 34); tag.arc(sx - 30 + i * 10, sy + 34, 4, 0, TAU); }
        for (let i = 0; i <= 7; i++) { tag.moveTo(sx - 26, sy - 34 + i * 9.7); tag.arc(sx - 30, sy - 34 + i * 9.7, 4, 0, TAU); tag.moveTo(sx + 34, sy - 34 + i * 9.7); tag.arc(sx + 30, sy - 34 + i * 9.7, 4, 0, TAU); }
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.1); ctx.translate(-sx, -sy); ctx.save(); kit.shadow(ctx, 'rgba(120,40,80,.35)', 9, 4); ctx.fillStyle = '#ffffff'; ctx.fill(tag); ctx.restore();
        ctx.fillStyle = linear(ctx, 0, sy - 28, 0, sy + 28, '#CFE8FF', '#FFE3EC'); ctx.fill(roundPath(sx - 24, sy - 28, 48, 56, 5)); stamp(ctx, 'gau', sx, sy + 6, 0.2); ctx.restore();
      });
      const front = kit.layer([x - 50, mouth - 60, -x + 50, bottom + 70], ctx => {
        kit.puff(ctx, pocket, linear(ctx, 0, mouth, 0, bottom, colorA, colorB), { drop: 'rgba(120,40,80,.3)', far: 16, down: -3, dark: `${deep}66`, depth: 13 });
        ctx.lineWidth = 2.4; ctx.strokeStyle = `${deep}44`; ctx.beginPath(); ctx.moveTo(x + 20, bottom - 14); ctx.quadraticCurveTo(-ew * 0.2, mouth + 78, -26, mouth + 68); ctx.moveTo(-x - 20, bottom - 14); ctx.quadraticCurveTo(ew * 0.2, mouth + 78, 26, mouth + 68); ctx.stroke();
      });
      const hearts = Array.from({ length: 8 }, (_, i) => ({ side: i % 2 ? 1 : -1, dx: random(i + 5) * 46, late: i * 0.381966 % 1, size: 0.24 + random(i + 15) * 0.2 }));
      return {
        bounds: [x - 118, top - 40, -x + 118, bottom + 18], body: { path: letter, x: -lw / 2, y: top, w: lw, h: mouth + 70 - top }, ink: ['rgba(255,255,255,.9)', 3, 1],
        move(ctx, time) { ctx.translate(0, wave(time, 2.5) * 7); },
        under(ctx, time, still) {
          const flapping = still ? -0.12 : -0.1 + wave(time, 1.25) * 0.26;
          for (const side of [-1, 1]) { ctx.save(); ctx.translate(side * (ew / 2 - 14), mouth + 26); ctx.scale(side, 1); stamp(ctx, 'canhthu', 0, 0, 0.94, flapping); ctx.restore(); }
          for (const heart of hearts) { const p = still ? 0.2 + heart.late * 0.6 : cycle(time, 2.5, heart.late); stamp(ctx, 'timmem', heart.side * (lw / 2 + 6 + heart.dx) + (still ? 0 : wave(time, 2.5, heart.late) * 10), mouth + 20 - p * 170, heart.size * (0.6 + 0.4 * Math.min(1, p * 3)), wave(p, 1) * 0.3, Math.min(1, p * 5, (1 - p) * 3)); }
          paper(ctx);
        },
        over(ctx, time, still) {
          front(ctx);
          const beat = still ? 0 : Math.max(0, wave(time, 1.25)) * 0.07;
          stamp(ctx, 'timmem', 0, mouth + 66, 0.82 + beat, 0);
          twinkle(ctx, time, still, [[-lw / 2 + 12, top + 8, 17], [x + 34, bottom - 22, 13], [ew * 0.3, mouth + 84, 14]], '#ffffff');
        },
      };
    },
  },

  bong: {
    label: 'Bong bóng', look: { colorA: '#DDF1FF', colorB: '#F0DDFF', textColor: '#5550B4', font: 'tron' }, size: 51, room: 700, pose: 0.9,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(360, text.width + 138), h = text.height + 74, x = -w / 2, y = -h / 2, r = Math.min(h / 2, 84), path = roundPath(x, y, w, h, r);
      const glass = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        ctx.save(); // bóng chỉ đổ ra ngoài, lòng bong bóng vẫn trong
        const outside = new Path2D(); outside.rect(x - 60, y - 50, w + 120, h + 130); outside.addPath(path); ctx.clip(outside, 'evenodd');
        kit.shadow(ctx, 'rgba(70,60,140,.36)', 34, 15); ctx.fillStyle = '#000'; ctx.fill(path); ctx.restore();
        ctx.fillStyle = linear(ctx, x, y, -x, y + h, `${colorA}c4`, `${blend(colorA, '#ffffff', 0.5)}a0`, `${colorB}c4`); ctx.fill(path);
        within(ctx, path, () => {
          ctx.fillStyle = linear(ctx, 0, y, 0, y + h * 0.55, 'rgba(255,255,255,.85)', 'rgba(255,255,255,0)'); ctx.fillRect(x, y, w, h * 0.55);
          const pool = ctx.createRadialGradient(0, y + h + 30, 10, 0, y + h + 30, w * 0.5); pool.addColorStop(0, 'rgba(255,255,255,.7)'); pool.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = pool; ctx.fillRect(x, y, w, h);
        });
      });
      const gleam = kit.layer([x - 10, y - 10, -x + 10, y + h + 10], ctx => within(ctx, path, () => {
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.stroke(path);
        ctx.lineCap = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.beginPath(); ctx.arc(x + r, y + r, r - 17, Math.PI * 1.12, Math.PI * 1.4); ctx.stroke(); ctx.beginPath(); ctx.arc(x + r, y + r, r - 17, Math.PI * 1.47, Math.PI * 1.475); ctx.stroke();
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(-x - r, y + h - r, r - 15, Math.PI * 0.12, Math.PI * 0.36); ctx.stroke();
      }));
      const RAINBOW = ['#9fe8ff', '#c7b4ff', '#ffb0dc', '#ffe9a0', '#b4f5d0', '#9fe8ff', '#c7b4ff', '#ffb0dc', '#ffe9a0', '#b4f5d0', '#9fe8ff'];
      const float = Array.from({ length: 12 }, (_, i) => ({ x: (random(i + 11) - 0.5) * (w + 130), late: i * 0.618034 % 1, r: 10 + random(i + 31) * 20, sway: random(i + 41) }));
      const friends = [[x - 4, y + h - 10, 38, 0], [x + 46, y + h + 12, 20, 0.3], [-x - 14, y + 2, 46, 0.55], [-x + 34, y + 44, 19, 0.8], [-x - 72, y - 18, 17, 0.2]];
      return {
        bounds: [x - 48, y - 128, -x + 54, y + h + 34], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.95)', 7, 0],
        move(ctx, time) { const puff = wave(time, 2.5); ctx.translate(0, wave(time, 5) * 5); ctx.scale(1 + puff * 0.007, 1 - puff * 0.014); },
        under(ctx, time, still) {
          for (const ball of float) { const p = still ? ball.late * 0.8 : cycle(time, ball.r > 20 ? 5 : 2.5, ball.late), pop = Math.max(0, (p - 0.93) / 0.07); bubble(ctx, ball.x + (still ? 0 : wave(time, 2.5, ball.sway) * 15), y + h - p * (h + 150), ball.r * (1 + pop * 0.35), Math.min(1, p * 6) * (1 - pop)); if (pop > 0) spark(ctx, ball.x, y + h - p * (h + 150), ball.r * 0.9 * pop, 1 - pop); }
          glass(ctx);
          within(ctx, path, () => { // màng xà phòng đổi màu chậm quanh viền
            const slide = still ? 0.2 : cycle(time, 5), span = w + h, from = x - span * slide; ctx.strokeStyle = linear(ctx, from, y, from + span * 2, y + h * 0.4, ...RAINBOW);
            ctx.globalAlpha = 0.34; ctx.lineWidth = 46; ctx.stroke(path); ctx.globalAlpha = 0.5; ctx.lineWidth = 24; ctx.stroke(path); ctx.globalAlpha = 0.8; ctx.lineWidth = 10; ctx.stroke(path);
          });
          gleam(ctx);
        },
        over(ctx, time, still) {
          for (const [bx, by, br, late] of friends) bubble(ctx, bx + (still ? 0 : wave(time, 5, late) * 5), by + (still ? 0 : wave(time, 2.5, late) * 5), br);
          twinkle(ctx, time, still, [[x + 26, y - 6, 17], [-x - 40, y + h - 4, 18], [w * 0.12, y + 4, 12]], '#ffffff');
        },
      };
    },
  },

  tra: {
    label: 'Trà sữa', look: { colorA: '#FFF1DF', colorB: '#E8BE98', textColor: '#7A4630', font: 'keo' }, size: 48, room: 660, pose: 0.6,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(400, text.width + 150), x = -w / 2, y = -text.height / 2 - 46, h = text.height + 124, foot = y + h, r = 60, wall = roundPath(x, y, w, h, r), tea = roundPath(x + 9, y + 4, w - 18, h - 13, r - 9), deep = tint(colorB, -0.45), sugar = blend(colorB, '#7C3414', 0.72);
      const foam = new Path2D(), puffs = Math.max(5, Math.round(w / 86)), step = (w + 24) / puffs; // lớp kem sữa phồng trên miệng ly
      foam.moveTo(x - 12, y + 16);
      for (let i = 0; i < puffs; i++) { const left = x - 12 + i * step, dome = 24 + Math.sin((i + 0.5) / puffs * Math.PI) * 20 + random(i + 5) * 8; foam.bezierCurveTo(left - (i ? 0 : 8), y - dome, left + step + (i === puffs - 1 ? 8 : 0), y - dome, left + step, y + (i === puffs - 1 ? 16 : -8)); }
      for (let i = puffs; i > 0; i--) { const right = x - 12 + i * step, left = right - step, drip = 16 + random(i + 25) * 16; foam.bezierCurveTo(right - step * 0.12, y + drip + 14, left + step * 0.6, y + drip + 16, left + step * 0.5, y + 22); foam.bezierCurveTo(left + step * 0.36, y + 12, left + step * 0.14, y + 12, left, y + 16); }
      foam.closePath();
      const cup = kit.layer([x - 60, y - 60, -x + 60, foot + 80], ctx => {
        ctx.save(); kit.shadow(ctx, 'rgba(80,40,24,.36)', 34, 15); ctx.fillStyle = tint(colorA, 0.4); ctx.fill(wall); ctx.restore();
        ctx.fillStyle = linear(ctx, 0, y, 0, foot, colorA, blend(colorA, colorB, 0.35), colorB); ctx.fill(tea);
        within(ctx, tea, () => { // vệt đường nâu chảy ở hai đầu ly
          ctx.lineCap = 'round';
          for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
            const sx = side * (w / 2 - 16 - i * 21); ctx.lineWidth = 15 - i * 2.4; ctx.strokeStyle = linear(ctx, 0, y, 0, y + h * (0.86 - i * 0.12), `${sugar}bb`, `${sugar}77`, `${sugar}00`);
            ctx.beginPath(); ctx.moveTo(sx, y - 10); ctx.bezierCurveTo(sx + 14, y + h * 0.25, sx - 14, y + h * 0.45, sx + side * 4, y + h * (0.84 - i * 0.12)); ctx.stroke();
          }
        });
        kit.puff(ctx, wall, 'rgba(255,255,255,0)', { drop: null, dark: `${deep}66`, light: 'rgba(255,255,255,.9)', depth: 12 });
      });
      const gleam = kit.layer([x - 20, y - 70, -x + 20, foot + 20], ctx => {
        within(ctx, wall, () => { ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x + 22, y + 62); ctx.lineTo(x + 22, foot - 66); ctx.stroke(); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-x - 20, foot - 84); ctx.lineTo(-x - 20, foot - 62); ctx.stroke(); });
        kit.puff(ctx, foam, linear(ctx, 0, y - 46, 0, y + 40, '#FFFFFF', '#FFF3E6'), { drop: 'rgba(110,60,36,.3)', far: 14, down: 6, dark: 'rgba(206,150,112,.5)', depth: 10 });
        for (let i = 0; i < w / 22; i++) disc(ctx, x + 14 + random(i + 3) * (w - 28), y - 26 + random(i + 80) * 34, 1.6 + random(i + 120) * 2.2, '#B9774C', 0.7); // bột ca cao
      });
      const pearls = []; // trân châu xếp hai lớp dưới đáy
      for (let row = 0; row < 2; row++) { const count = Math.round((w - 96 - row * 60) / 34); for (let i = 0; i < count; i++) pearls.push({ x: x + 48 + row * 30 + (i + 0.5) * (w - 96 - row * 60) / count + (random(i + row * 30) - 0.5) * 6, y: foot - 30 - row * 25 + (random(i + row * 50) - 0.5) * 5, late: random(i + row * 70), face: row === 1 && i % 5 === 2 }); }
      const grain = kit.layer([-22, -22, 22, 22], ctx => { const ball = ctx.createRadialGradient(-5, -7, 1, 0, 0, 17); ball.addColorStop(0, '#9A6148'); ball.addColorStop(0.45, '#5C3526'); ball.addColorStop(1, '#3B1F17'); ctx.fillStyle = ball; ctx.beginPath(); ctx.arc(0, 0, 16.5, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(-6, -8, 4.6, 2.7, -0.6, 0, TAU); ctx.fill(); });
      const straw = { x: -x - 98, y: y + 2, turn: 0.22, long: 150 };
      return {
        bounds: [x - 18, y - 124, -x + 18, foot + 20], body: { path: tea, x, y, w, h }, ink: ['rgba(255,250,242,.9)', 5, 1],
        under(ctx, time, still) {
          cup(ctx);
          for (const pearl of pearls) {
            const hop = still ? 0 : Math.max(0, wave(time, 1.25, pearl.late)) * 4.5; ctx.save(); ctx.translate(pearl.x + (still ? 0 : wave(time, 2.5, pearl.late) * 1.6), pearl.y - hop); grain(ctx);
            if (pearl.face) { for (const side of [-1, 1]) { disc(ctx, side * 5.4, 1, 2.1, '#ffffff'); disc(ctx, side * 9.4, 5, 2.4, '#ff9d9d', 0.7); } ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 3.4, 2.6, 0.3, Math.PI - 0.3); ctx.stroke(); }
            ctx.restore();
          }
          ctx.save(); // ống hút, có hạt trân châu trôi lên
          ctx.translate(straw.x, straw.y); ctx.rotate(straw.turn + (still ? 0 : wave(time, 5) * 0.025));
          const pipe = roundPath(-15, -straw.long, 30, straw.long + 30, 6);
          ctx.fillStyle = linear(ctx, -15, 0, 15, 0, 'rgba(255,214,226,.95)', 'rgba(255,240,245,.9)', 'rgba(247,150,182,.95)'); ctx.fill(pipe);
          within(ctx, pipe, () => { ctx.fillStyle = 'rgba(255,255,255,.62)'; for (let sy = -straw.long - 20; sy < 40; sy += 34) { ctx.beginPath(); ctx.moveTo(-18, sy + 16); ctx.lineTo(18, sy - 4); ctx.lineTo(18, sy + 12); ctx.lineTo(-18, sy + 32); ctx.fill(); } const up = still ? 0.45 : cycle(time, 2.5); ctx.translate(0, 20 - up * (straw.long + 50)); ctx.scale(0.82, 0.82); ctx.globalAlpha = 0.85; grain(ctx); });
          ctx.fillStyle = '#fff3f7'; ctx.beginPath(); ctx.ellipse(0, -straw.long, 15, 5, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#d9809f'; ctx.beginPath(); ctx.ellipse(0, -straw.long, 10.5, 3.2, 0, 0, TAU); ctx.fill();
          ctx.restore();
          gleam(ctx);
        },
        over(ctx, time, still) {
          stamp(ctx, 'dautay', x + 74, y - 44 + (still ? 0 : wave(time, 2.5) * 3), 0.92, -0.2 + (still ? 0 : wave(time, 2.5, 0.2) * 0.05));
          stamp(ctx, 'timmem', x + 130, y - 38 + (still ? 0 : wave(time, 2.5, 0.3) * 3), 0.42, 0.24);
          twinkle(ctx, time, still, [[x - 6, y + h * 0.5, 15], [-x - 24, y - 20, 17], [x + w * 0.45, y - 46, 12]], '#ffffff');
        },
      };
    },
  },
};
