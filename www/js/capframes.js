// Khung caption có hình (cây thông, lì xì, mèo…). Khung tự co giãn theo chữ, có bản đứng yên và bản chuyển động.
// Gốc tọa độ (0, 0) là giữa khối chữ. Mọi chuyển động lặp khớp trong 5 giây, nên video chạy vòng không bị giật.
import { canvasOf } from './media.js';
import { fitText, roundPath } from './captext.js';

const TAU = Math.PI * 2;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = value => { const v = clamp(value); return v * v * (3 - 2 * v); };
const wave = (time, every, shift = 0) => Math.sin((time / every + shift) * TAU);
const cycle = (time, every, shift = 0) => { const v = time / every + shift; return v - Math.floor(v); };
const random = seed => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
/** Pha màu về trắng (amount > 0) hoặc đen (amount < 0). */
const tint = (color, amount) => {
  const goal = amount > 0 ? 255 : 0, part = Math.abs(amount);
  return `#${[1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - part) + goal * part).toString(16).padStart(2, '0')).join('')}`;
};
const linear = (ctx, x1, y1, x2, y2, ...colors) => {
  const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
};

/* ---------- Hình vẽ sẵn trong img/kc, tải khi chọn khung ---------- */
/** Nửa cạnh ô vẽ của từng hình, khớp với CAPTION trong tools/khung.py. */
const HALF = { thong: 132, sao: 72, nguoituyet: 86, qua: 80, nha: 74, mu: 84, nhua: 80, no: 72, xu: 50, thoi: 74, mai: 62, dao: 62, canh: 88, tua: 68, meo: 80, meo2: 80, chan: 34, len: 74, may: 92, tim: 66 };
const pictures = new Map();
function picture(name) {
  if (!pictures.has(name)) {
    const entry = { image: null, ready: null }, image = new Image();
    image.src = `img/kc/${name}.webp`;
    entry.ready = image.decode().then(() => { entry.image = image; }, () => { pictures.delete(name); });
    pictures.set(name, entry);
  }
  return pictures.get(name);
}
function stamp(ctx, name, x, y, scale = 1, angle = 0, alpha = 1) {
  const { image } = picture(name);
  if (!image || alpha <= 0) return;
  const half = HALF[name] * scale;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(image, -half, -half, half * 2, half * 2);
  ctx.restore();
}

/* ---------- Nét vẽ dùng chung ---------- */
const glows = new Map();
/** Quầng sáng tròn, vẽ sẵn theo màu. */
function glow(ctx, color, x, y, radius, alpha) {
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
function disc(ctx, x, y, radius, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}
/** Tia lấp lánh bốn cánh. */
function spark(ctx, x, y, radius, alpha = 1, color = '#ffffff') {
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
const twinkle = (ctx, time, still, spots, color) => spots.forEach(([x, y, radius], i) => {
  const power = still ? 0.8 : Math.max(0, wave(time, 2.5, i * 0.37));
  spark(ctx, x, y, radius * (0.5 + power * 0.5), power, color);
});

/** Bộ đồ nghề của một khung; k là tỉ lệ hình thật so với khung 1080 (thẻ xem thử dùng k nhỏ cho nhẹ). */
const kitOf = k => ({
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
});
/** Vẽ bên trong một hình. */
function within(ctx, path, paint) {
  ctx.save();
  ctx.clip(path);
  paint();
  ctx.restore();
}
/** Mặt trên sáng, chân tối, cho hình có độ phồng. */
function volume(ctx, path, x, y, w, h, light = 0.3, dark = 0.16) {
  within(ctx, path, () => {
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, `rgba(255,255,255,${light})`, 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', `rgba(0,0,0,${dark})`);
    ctx.fillRect(x, y, w, h);
  });
}
/** Tuyết đọng trên một mép ngang: mặt trên gợn, chân nhỏ giọt. */
function snowCap(x1, x2, y, thick, seed) {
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
function snowBank(x1, x2, y, tall) {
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
function snowfall(ctx, time, still, [x1, y1, x2, y2], count, seed = 0) {
  for (let i = 0; i < count; i++) {
    const phase = cycle(still ? 0 : time, i % 3 ? 5 : 2.5, random(seed + i * 5));
    const x = x1 + random(seed + i * 5 + 1) * (x2 - x1) + wave(still ? 0 : time, 2.5, random(seed + i * 5 + 2)) * 13;
    disc(ctx, x, y1 + phase * (y2 - y1), 3 + random(seed + i * 5 + 3) * 4.6, '#ffffff', Math.min(1, phase * 6, (1 - phase) * 6) * 0.95);
  }
}
/** Các điểm cách đều trên mép hình chữ nhật bo góc quanh gốc: [x, y, góc hướng ra ngoài]. */
function rimPoints(w, h, r, count) {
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
const LAMPS = ['#ff4d5e', '#ffc93d', '#3fd18b', '#4fb4ff'];

/* ---------- Các khung ---------- */
/*
 * build(kit, text, look) trả về:
 *   bounds: [trái, trên, phải, dưới] của cả hình;  body: { path, x, y, w, h } là phần chứa chữ (hiệu ứng rơi nằm trong đây);
 *   under(ctx, time, still): phía sau chữ;  over(...): phía trước chữ;  move(ctx, time): cả khung cùng chuyển động;
 *   reveal(ctx, time): chỉ cho hiện một phần chữ;  ink: bóng chữ.
 */
const FRAMES = {
  thong: {
    label: 'Cây thông', look: { colorA: '#C88B4E', colorB: '#8A5630', textColor: '#FFF6E0', font: 'coveo' }, size: 50, room: 690, art: ['thong', 'sao', 'nguoituyet', 'qua'], pose: 0.6,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(440, text.width + 168), h = text.height + 62, x = -w / 2, y = -h / 2, foot = y + Math.min(h * 0.78, 92);
      const path = roundPath(x, y, w, h, 26);
      const trees = [[0, 1.22], [-w * 0.26, 0.9], [w * 0.25, 0.98], ...(w > 520 ? [[-w * 0.42, 0.62], [w * 0.41, 0.66]] : [])].map(([cx, s]) => ({ x: cx, s, y: foot - 112 * s }));
      const top = trees[0].y - 122 * trees[0].s - 46;
      // Đèn nằm trên dây kim tuyến của từng tầng lá.
      const lamps = trees.flatMap(tree => [[84, 78], [44, 66], [6, 53], [-30, 40], [-62, 27]].flatMap(([tier, half], row) => (row > 3 ? [0.5] : row > 1 ? [0.22, 0.74] : [0.12, 0.42, 0.74]).map((u, i) => {
        const at = u + (row % 2 ? 0.07 : 0);
        return { x: tree.x + (at - 0.5) * half * tree.s, y: tree.y + (tier - 9 + 30 * at * (1 - at)) * tree.s, r: 6.6 * tree.s, color: LAMPS[(row + i) % 4], beat: (row + i) % 2 };
      })));
      const back = kit.layer([x - 80, top - 20, -x + 80, y + h + 40], ctx => {
        for (const tree of [...trees].sort((a, b) => b.s - a.s)) stamp(ctx, 'thong', tree.x, tree.y, tree.s);
      });
      const board = kit.layer([x - 90, y - 50, -x + 90, y + h + 70], ctx => {
        const ground = snowBank(x - 44, -x + 44, y + h - 10, 40); // ụ tuyết đỡ bảng gỗ
        ctx.save(); kit.shadow(ctx, 'rgba(38,14,34,.35)', 24, 10); ctx.fillStyle = linear(ctx, 0, y + h - 24, 0, y + h + 32, '#ffffff', '#d3e2f6'); ctx.fill(ground); ctx.restore();
        kit.sticker(ctx, path, linear(ctx, 0, y, 0, y + h, tint(colorA, 0.12), colorA, colorB), 6);
        within(ctx, path, () => {
          const rows = Math.max(2, Math.round(h / 58));
          for (let i = 1; i < rows; i++) {
            const line = y + h * i / rows;
            ctx.lineWidth = 3; ctx.strokeStyle = tint(colorB, -0.42); ctx.globalAlpha = 0.55;
            ctx.beginPath(); ctx.moveTo(x, line); ctx.bezierCurveTo(x + w * 0.3, line + 3, x + w * 0.7, line - 3, x + w, line); ctx.stroke();
            ctx.lineWidth = 2; ctx.strokeStyle = tint(colorA, 0.45); ctx.globalAlpha = 0.5;
            ctx.beginPath(); ctx.moveTo(x, line + 3); ctx.bezierCurveTo(x + w * 0.3, line + 6, x + w * 0.7, line, x + w, line + 3); ctx.stroke();
          }
          ctx.lineWidth = 2; ctx.strokeStyle = tint(colorB, -0.35); ctx.globalAlpha = 0.22; // vân gỗ
          for (let i = 0; i < w / 34; i++) {
            const gx = x + random(i + 3) * w, gy = y + 8 + random(i + 60) * (h - 16), long = 40 + random(i + 90) * 90;
            ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + long / 2, gy + (random(i) - 0.5) * 10, gx + long, gy); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        });
        volume(ctx, path, x, y, w, h, 0.2, 0.22);
        for (const nx of [x + 22, -x - 22]) for (const ny of [y + 36]) { disc(ctx, nx, ny, 5.5, tint(colorB, -0.55)); disc(ctx, nx - 1.6, ny - 1.8, 1.9, '#ffffff', 0.6); }
        const cap = snowCap(x - 8, -x + 8, y + 4, 21, 3);
        within(ctx, path, () => { ctx.save(); ctx.translate(0, 7); ctx.fillStyle = 'rgba(60,26,8,.28)'; ctx.fill(cap); ctx.restore(); });
        ctx.fillStyle = linear(ctx, 0, y - 18, 0, y + 30, '#ffffff', '#dfeafa'); ctx.fill(cap);
      });
      return {
        bounds: [x - 62, top, -x + 52, y + h + 34], body: { path, x, y, w, h }, ink: ['rgba(60,26,8,.6)', 3, 3],
        under(ctx, time, still) {
          back(ctx);
          for (const lamp of lamps) {
            const power = still ? 0.9 : 0.5 + 0.5 * wave(time, 1.25, lamp.beat / 2);
            glow(ctx, lamp.color, lamp.x, lamp.y, lamp.r * 4, power * 0.72);
            disc(ctx, lamp.x, lamp.y, lamp.r, power > 0.45 ? tint(lamp.color, 0.22) : tint(lamp.color, -0.3));
            disc(ctx, lamp.x - lamp.r * 0.3, lamp.y - lamp.r * 0.35, lamp.r * 0.34, '#ffffff', 0.4 + power * 0.6);
          }
          trees.slice(0, 3).forEach((tree, i) => {
            const beat = still ? 0.7 : 0.5 + 0.5 * wave(time, 2.5, i * 0.3), sx = tree.x, sy = tree.y - 122 * tree.s;
            glow(ctx, '#ffd95e', sx, sy, (52 + beat * 26) * tree.s, 0.45 + beat * 0.45);
            stamp(ctx, 'sao', sx, sy, 0.47 * tree.s * (0.94 + beat * 0.12), still ? 0 : wave(time, 2.5, i * 0.3) * 0.12);
          });
          board(ctx);
        },
        over(ctx, time, still) {
          stamp(ctx, 'qua', -x - 4, y + h - 24, 0.84, still ? 0.06 : 0.06 + wave(time, 1.25) * 0.03);
          ctx.save();
          ctx.translate(x - 4, y + h + 18);
          ctx.rotate(still ? 0 : wave(time, 2.5) * 0.05);
          stamp(ctx, 'nguoituyet', 0, -64, 0.86);
          ctx.restore();
          snowfall(ctx, time, still, [x - 56, top + 6, -x + 56, y - 8], 22, 5);
        },
      };
    },
  },

  den: {
    label: 'Dây đèn', look: { colorA: '#1FA06C', colorB: '#0C5E43', textColor: '#FFFFFF', font: 'codien' }, size: 50, room: 740, art: ['mu', 'nhua'], pose: 0,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(330, text.width + 128), h = text.height + 62, x = -w / 2, y = -h / 2, r = Math.min(h / 2, 66);
      const path = roundPath(x, y, w, h, r);
      const count = Math.max(12, Math.round((2 * (w + h) - 8 * r + TAU * r) / 46 / 4) * 4);
      const bulbs = rimPoints(w, h, r, count).map(([px, py, angle], i) => ({ x: px, y: py, angle, color: LAMPS[i % 4], i }));
      const back = kit.layer([x - 60, y - 60, -x + 60, y + h + 70], ctx => {
        kit.sticker(ctx, path, linear(ctx, x, y, x + w, y + h, colorA, colorB), 8);
        within(ctx, path, () => {
          ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.globalAlpha = 0.17;
          for (let i = 0; i < w / 60; i++) { // bông tuyết chìm trên nền
            const size = 11 + random(i + 8) * 13;
            ctx.save(); ctx.translate(x + (i + 0.5) * 60 + (random(i) - 0.5) * 26, y + (i % 2 ? 0.25 : 0.76) * h); ctx.rotate(random(i + 30)); ctx.lineWidth = 2.6;
            for (let arm = 0; arm < 6; arm++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -size); ctx.moveTo(0, -size * 0.55); ctx.lineTo(-size * 0.28, -size * 0.85); ctx.moveTo(0, -size * 0.55); ctx.lineTo(size * 0.28, -size * 0.85); ctx.stroke(); }
            ctx.restore();
          }
        });
        volume(ctx, path, x, y, w, h, 0.26, 0.2);
        ctx.lineWidth = 5; ctx.strokeStyle = '#174a38'; ctx.stroke(path);
      });
      return {
        bounds: [x - 48, y - 86, -x + 36, y + h + 44], body: { path, x, y, w, h }, ink: ['rgba(0,34,22,.6)', 4, 2],
        under(ctx, time, still) {
          back(ctx);
          for (const bulb of bulbs) {
            const power = still ? 1 : Math.pow(0.5 + 0.5 * wave(time, 1.25, -bulb.i / 4), 1.4); // sáng đuổi quanh viền
            const bx = bulb.x + Math.cos(bulb.angle) * 9, by = bulb.y + Math.sin(bulb.angle) * 9;
            glow(ctx, bulb.color, bx, by, 34, 0.1 + power * 0.8);
            ctx.save();
            ctx.translate(bulb.x, bulb.y);
            ctx.rotate(bulb.angle);
            ctx.fillStyle = '#174a38';
            ctx.fillRect(-4, -5, 8, 10);
            ctx.fillStyle = power > 0.4 ? tint(bulb.color, 0.12 + power * 0.2) : tint(bulb.color, -0.22);
            ctx.beginPath();
            ctx.ellipse(12, 0, 11, 8, 0, 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.globalAlpha = 0.35 + power * 0.6;
            ctx.beginPath();
            ctx.ellipse(14, -3, 3.8, 2, -0.3, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
        },
        over(ctx, time, still) {
          stamp(ctx, 'nhua', -x - 40, y + h + 2, 0.84, still ? 0.06 : 0.06 + wave(time, 2.5) * 0.05);
          ctx.save();
          ctx.translate(x + 38, y + 4);
          ctx.rotate(-0.34 + (still ? 0 : wave(time, 2.5, 0.2) * 0.055));
          stamp(ctx, 'mu', 0, -10, 1.18);
          ctx.restore();
          twinkle(ctx, time, still, [[-x - 86, y - 22, 17], [x + w * 0.42, y - 30, 13], [x + 96, y + h + 26, 14]], '#fff6c9');
        },
      };
    },
  },

  qua: {
    label: 'Hộp quà', look: { colorA: '#FF7F98', colorB: '#DB3A63', textColor: '#B02A50', font: 'tron' }, size: 46, room: 640, art: ['no', 'sao', 'tim'], pose: 0,
    build(kit, text, { colorA, colorB }) {
      const lw = Math.max(290, text.width + 76), lh = text.height + 30, w = lw + 74, h = lh + 66, x = -w / 2, y = -h / 2;
      const path = roundPath(x, y, w, h, 24), label = roundPath(-lw / 2, -lh / 2, lw, lh, 24);
      const lidX = x - 18, lidY = y - 34, lidW = w + 36, lidH = 56, lid = roundPath(lidX, lidY, lidW, lidH, 18);
      const ribbon = (ctx, top, height) => {
        ctx.fillStyle = linear(ctx, -27, 0, 27, 0, '#f0a83a', '#ffe9a6', '#ffd676', '#e99a2c');
        ctx.fillRect(-27, top, 54, height);
      };
      const box = kit.layer([x - 50, y - 50, -x + 50, y + h + 60], ctx => {
        kit.sticker(ctx, path, linear(ctx, x, y, x + w * 0.4, y + h, colorA, colorB));
        within(ctx, path, () => {
          for (let row = 0, dy = y + 22; dy < y + h; row++, dy += 34) for (let dx = x + (row % 2 ? 18 : 38); dx < -x; dx += 40) disc(ctx, dx, dy, 6, '#ffffff', 0.22);
          ribbon(ctx, y, h);
          ctx.fillStyle = 'rgba(90,10,40,.2)'; ctx.fillRect(x, y, w, 30); // bóng của nắp
        });
        volume(ctx, path, x, y, w, h, 0.1, 0.16);
        ctx.save(); kit.shadow(ctx, 'rgba(90,10,40,.35)', 12, 4); ctx.fillStyle = '#fffaf0'; ctx.fill(label); ctx.restore();
        ctx.save(); ctx.setLineDash([11, 9]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = tint(colorA, 0.25); ctx.stroke(roundPath(-lw / 2 + 9, -lh / 2 + 9, lw - 18, lh - 18, 17)); ctx.restore();
      });
      const cover = kit.layer([lidX - 40, lidY - 140, lidX + lidW + 40, lidY + lidH + 40], ctx => {
        kit.sticker(ctx, lid, linear(ctx, lidX, 0, lidX + lidW, 0, tint(colorA, 0.1), colorA, tint(colorB, 0.06)));
        within(ctx, lid, () => ribbon(ctx, lidY, lidH));
        volume(ctx, lid, lidX, lidY, lidW, lidH, 0.34, 0.14);
        stamp(ctx, 'no', 0, lidY - 26, 1.32);
      });
      /** Nắp nhún lấy đà, bật lên, lơ lửng lúc quà bay ra rồi rơi xuống nảy nhẹ; mỗi 2,5 giây một lần. */
      const jump = time => {
        const p = cycle(time, 2.5);
        if (p < 0.08) return -6 * Math.sin(p / 0.08 * Math.PI);
        if (p < 0.2) return 64 * (1 - Math.pow(1 - (p - 0.08) / 0.12, 3));
        if (p < 0.48) return 64 + 6 * Math.sin((p - 0.2) / 0.28 * TAU);
        if (p < 0.58) return 64 * (1 - Math.pow((p - 0.48) / 0.1, 2));
        return p < 0.68 ? 9 * Math.sin((p - 0.58) / 0.1 * Math.PI) : 0;
      };
      const gifts = Array.from({ length: 13 }, (_, i) => {
        const spread = (i * 0.618034 + 0.07) % 1 * 2 - 1, side = Math.sign(spread) * (0.1 + Math.abs(spread) * 0.9); // rải đều hai bên
        // Món bay gần giữa thì bay cao hơn, để không núp sau cái nơ.
        return { name: i % 2 ? 'sao' : 'tim', side, tall: 170 + random(i + 20) * 90 + (1 - Math.abs(side)) * 110, late: (i * 0.381966) % 1 * 0.14, size: 0.28 + random(i + 70) * 0.17 };
      });
      return {
        bounds: [lidX - 12, lidY - 118, lidX + lidW + 12, y + h + 14], body: { path: label, x: -lw / 2, y: -lh / 2, w: lw, h: lh }, ink: ['rgba(0,0,0,0)', 0, 0],
        under(ctx, time, still) {
          const up = still ? 0 : jump(time);
          if (!still) {
            // Quà bay ra khi nắp mở.
            for (const gift of gifts) {
              const p = (cycle(time, 2.5) - 0.1 - gift.late) / 0.46;
              if (p <= 0 || p >= 1) continue;
              stamp(ctx, gift.name, gift.side * (w * 0.14 + p * w * 0.46), y + 20 - 4 * p * (1 - p) * gift.tall, gift.size * Math.min(1, 0.5 + p * 1.6), gift.side * p * 3, Math.min(1, (1 - p) * 4));
            }
            ctx.save();
            ctx.beginPath(); ctx.rect(-w, y - w, w * 2, w + 12); ctx.clip(); // ánh sáng từ miệng hộp chỉ hắt lên
            glow(ctx, '#fff0a8', 0, y - 4, w * 0.54, clamp(up / 64) * 0.95);
            ctx.restore();
          }
          box(ctx);
          ctx.save();
          ctx.translate(0, -up);
          ctx.rotate(up > 0 && !still ? wave(time, 2.5, -0.05) * 0.03 : 0);
          cover(ctx);
          ctx.restore();
        },
        over(ctx, time, still) { twinkle(ctx, time, still, [[x - 4, y + h * 0.72, 17], [-x + 6, y + 44, 20], [-x - 40, y + h + 2, 13]], '#fff3b8'); },
      };
    },
  },

  cau: {
    label: 'Cầu tuyết', look: { colorA: '#C4553E', colorB: '#7C2A20', textColor: '#FFF1D2', font: 'coveo' }, size: 50, room: 660, art: ['thong', 'nha', 'nguoituyet'], pose: 0.4,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(390, text.width + 118), h = text.height + 58, y = -h / 2, R = 142, cy = y - R + 26, slope = 22;
      const base = new Path2D();
      base.moveTo(-w / 2 + slope + 14, y);
      base.lineTo(w / 2 - slope - 14, y);
      base.quadraticCurveTo(w / 2 - slope, y, w / 2 - slope + 3, y + 14);
      base.lineTo(w / 2 - 3, y + h - 18);
      base.quadraticCurveTo(w / 2, y + h, w / 2 - 18, y + h);
      base.lineTo(-w / 2 + 18, y + h);
      base.quadraticCurveTo(-w / 2, y + h, -w / 2 + 3, y + h - 18);
      base.lineTo(-w / 2 + slope - 3, y + 14);
      base.quadraticCurveTo(-w / 2 + slope, y, -w / 2 + slope + 14, y);
      base.closePath();
      const ball = new Path2D();
      ball.arc(0, cy, R, 0, TAU);
      const scene = kit.layer([-R - 60, cy - R - 60, R + 60, cy + R + 60], ctx => {
        kit.sticker(ctx, ball, linear(ctx, 0, cy - R, 0, cy + R, '#26407f', '#5b86cf', '#bfe0ff'), 8);
        within(ctx, ball, () => {
          disc(ctx, 62, cy - 78, 22, '#fff6d2'); disc(ctx, 71, cy - 84, 19, '#3a5da6'); // trăng khuyết
          for (let i = 0; i < 16; i++) disc(ctx, (random(i + 2) - 0.5) * R * 1.8, cy - R * 0.95 + random(i + 33) * R * 0.9, 1.4 + random(i) * 1.6, '#ffffff', 0.85);
          const hill = (dx, dy, rx, ry, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, TAU); ctx.fill(); };
          hill(-70, cy + 116, 130, 70, '#d5e6fa'); hill(84, cy + 122, 130, 78, '#e6f1ff');
          stamp(ctx, 'thong', -66, cy + 14, 0.6); stamp(ctx, 'thong', 88, cy + 32, 0.42);
          stamp(ctx, 'nha', 22, cy + 30, 0.94);
          hill(0, cy + 128, 160, 62, '#ffffff');
          stamp(ctx, 'nguoituyet', -18, cy + 74, 0.4);
        });
      });
      const glass = kit.layer([-R - 10, cy - R - 10, R + 10, cy + R + 10], ctx => within(ctx, ball, () => {
        const rim = ctx.createRadialGradient(0, cy, R * 0.72, 0, cy, R);
        rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(214,234,255,.62)');
        ctx.fillStyle = rim; ctx.fillRect(-R, cy - R, R * 2, R * 2);
        ctx.lineCap = 'round'; ctx.strokeStyle = '#fff';
        ctx.globalAlpha = 0.85; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(0, cy, R - 24, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, cy, R - 24, Math.PI * 1.43, Math.PI * 1.46); ctx.stroke();
        ctx.globalAlpha = 0.4; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, cy, R - 18, Math.PI * 0.08, Math.PI * 0.24); ctx.stroke();
      }));
      const stand = kit.layer([-w / 2 - 50, y - 40, w / 2 + 50, y + h + 60], ctx => {
        kit.sticker(ctx, base, linear(ctx, -w / 2, 0, w / 2, 0, colorB, colorA, tint(colorA, 0.16), colorA, colorB));
        within(ctx, base, () => {
          for (const [top, height] of [[y, 11], [y + h - 15, 15]]) { ctx.fillStyle = linear(ctx, -w / 2, 0, w / 2, 0, '#c98326', '#ffe7a0', '#f6bb4a', '#ffe7a0', '#c98326'); ctx.fillRect(-w / 2, top, w, height); }
          ctx.fillStyle = 'rgba(40,6,4,.22)'; ctx.fillRect(-w / 2, y + 11, w, 5);
        });
        volume(ctx, base, -w / 2, y, w, h, 0.12, 0.14);
        const pile = snowCap(-R * 0.86, R * 0.86, y + 3, 14, 21); // tuyết đọng chỗ quả cầu chạm đế
        ctx.fillStyle = linear(ctx, 0, y - 14, 0, y + 20, '#ffffff', '#dbe8f8'); ctx.fill(pile);
      });
      const flakes = Array.from({ length: 34 }, (_, i) => ({ x: (random(i + 1) - 0.5) * 1.9, late: random(i + 40), every: i % 3 ? 5 : 2.5, r: 2.4 + random(i + 80) * 3.6, sway: random(i + 120) }));
      return {
        bounds: [-w / 2 - 12, cy - R - 14, w / 2 + 12, y + h + 14], body: { path: base, x: -w / 2, y, w, h }, ink: ['rgba(50,8,4,.65)', 3, 3],
        under(ctx, time, still) {
          scene(ctx);
          within(ctx, ball, () => {
            glow(ctx, '#ffdf7a', 4, cy + 42, 44, still ? 0.6 : 0.5 + 0.2 * wave(time, 1.25)); // cửa sổ sáng đèn
            for (const flake of flakes) {
              const fall = cycle(still ? 0 : time, flake.every, flake.late);
              disc(ctx, flake.x * R + (still ? 0 : wave(time, 2.5, flake.sway) * 16), cy - R + fall * R * 2, flake.r, '#ffffff', 0.95);
            }
          });
          glass(ctx);
          stand(ctx);
        },
        over(ctx, time, still) { twinkle(ctx, time, still, [[R * 0.86, cy - R * 0.72, 20], [-R - 6, cy + 30, 14], [w / 2 - 24, y - 8, 15]]); },
      };
    },
  },

  lixi: {
    label: 'Lì xì', look: { colorA: '#F2453F', colorB: '#B3122A', textColor: '#FFE9A6', font: 'codien' }, size: 50, room: 660, art: ['mai', 'dao', 'xu', 'thoi'], pose: 0,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(420, text.width + 124), top = -text.height / 2 - 98, bottom = text.height / 2 + 42, h = bottom - top, x = -w / 2;
      const path = roundPath(x, top, w, h, 28), fold = 66;
      const flap = new Path2D();
      flap.moveTo(x, top - 2);
      flap.lineTo(-x, top - 2);
      flap.lineTo(-x, top + 26);
      flap.bezierCurveTo(w * 0.27, top + 34, w * 0.13, top + fold, 0, top + fold);
      flap.bezierCurveTo(-w * 0.13, top + fold, -w * 0.27, top + 34, x, top + 26);
      flap.closePath();
      const paper = kit.layer([x - 60, top - 50, -x + 60, bottom + 70], ctx => {
        kit.sticker(ctx, path, linear(ctx, x, top, x + w * 0.35, bottom, colorA, colorB));
        within(ctx, path, () => {
          ctx.strokeStyle = '#ffd36b'; ctx.globalAlpha = 0.17; ctx.lineWidth = 2.6; // vảy sóng chìm
          for (let row = 0, py = top + 40; py < bottom + 30; row++, py += 25) for (let px = x + (row % 2 ? 0 : 27); px < -x + 40; px += 54) for (const r of [25, 16, 7]) { ctx.beginPath(); ctx.arc(px, py, r, Math.PI, TAU); ctx.stroke(); }
          ctx.globalAlpha = 1;
        });
        ctx.lineWidth = 3.4; ctx.strokeStyle = '#ffd36b'; ctx.stroke(roundPath(x + 13, top + 13, w - 26, h - 26, 19));
        within(ctx, path, () => {
          ctx.save(); kit.shadow(ctx, 'rgba(70,0,12,.5)', 14, 6); ctx.fillStyle = linear(ctx, 0, top, 0, top + fold, tint(colorA, 0.2), colorA); ctx.fill(flap); ctx.restore();
          ctx.lineWidth = 5; ctx.strokeStyle = '#ffd36b'; ctx.stroke(flap);
        });
        volume(ctx, path, x, top, w, h, 0.12, 0.18);
        disc(ctx, 0, top + fold - 4, 29, '#ffffff'); disc(ctx, 0, top + fold - 4, 25, '#f6b93c'); disc(ctx, 0, top + fold - 4, 20, '#ffe08a');
        stamp(ctx, 'mai', 0, top + fold - 4, 0.36);
      });
      const coins = Array.from({ length: 9 }, (_, i) => ({ side: (i - 4) / 4 + (random(i) - 0.5) * 0.12, tall: 78 + random(i + 9) * 74, late: random(i + 30) * 0.22, turn: random(i + 60) * 4 - 2, size: 0.5 + random(i + 90) * 0.24 }));
      return {
        bounds: [x - 40, top - 118, -x + 44, bottom + 40], body: { path, x, y: top, w, h }, ink: ['rgba(80,0,14,.7)', 3, 3],
        move(ctx, time) {
          const shake = cycle(time, 2.5); // lắc lắc bao lì xì rồi đứng yên cho dễ đọc
          ctx.rotate(shake < 0.34 ? Math.sin(shake / 0.34 * TAU * 2) * 0.026 * Math.sin(shake / 0.34 * Math.PI) : 0);
        },
        under(ctx, time, still) {
          if (still) [[-0.62, 26, -0.3, 0.62], [-0.2, 40, 0.2, 0.7], [0.24, 34, -0.16, 0.6], [0.66, 24, 0.35, 0.68]].forEach(([side, up, turn, size]) => stamp(ctx, 'xu', side * w * 0.42, top - up + 14, size, turn));
          else for (const coin of coins) { // đồng xu văng lên từ sau bao
            const p = (cycle(time, 2.5) - 0.08 - coin.late) / 0.6;
            if (p <= 0 || p >= 1) continue;
            const rise = Math.sin(p * Math.PI);
            stamp(ctx, 'xu', coin.side * w * (0.22 + p * 0.24), top + 40 - rise * (coin.tall + 40), coin.size, coin.turn * p * 3);
          }
          paper(ctx);
          if (!still) within(ctx, path, () => { // vệt sáng lướt qua
            const p = (cycle(time, 5) - 0.42) / 0.2;
            if (p <= 0 || p >= 1) return;
            const sx = x - 120 + p * (w + 240);
            ctx.transform(1, 0, -0.45, 1, 0, 0);
            ctx.fillStyle = linear(ctx, sx - 60, 0, sx + 60, 0, 'rgba(255,240,190,0)', 'rgba(255,240,190,.5)', 'rgba(255,240,190,0)');
            ctx.fillRect(sx - 60, top - 20, 120, h + 40);
          });
        },
        over(ctx, time, still) {
          const breath = still ? 0 : wave(time, 2.5) * 0.06;
          stamp(ctx, 'dao', x + 6, bottom - 62, 0.52, 0.3 - breath); stamp(ctx, 'mai', x + 76, bottom - 4, 0.56, breath); stamp(ctx, 'dao', x + 128, bottom + 8, 0.36, 0.5 + breath); stamp(ctx, 'mai', x + 14, bottom - 10, 0.82, -breath);
          stamp(ctx, 'xu', -x - 86, bottom - 2, 0.66, -0.2); stamp(ctx, 'thoi', -x - 24, bottom - 14, 0.92, still ? 0.05 : 0.05 + wave(time, 1.25) * 0.03);
          stamp(ctx, 'mai', -x - 18, top + 6, 0.56, 0.2 + breath); stamp(ctx, 'dao', -x - 64, top - 4, 0.42, breath);
          twinkle(ctx, time, still, [[x + 30, top + 6, 18], [-x + 10, 0, 17], [w * 0.16, bottom + 4, 13]], '#fff3b8');
        },
      };
    },
  },

  cuon: {
    label: 'Cuốn thư', look: { colorA: '#E23B36', colorB: '#A30F26', textColor: '#FFE7A0', font: 'coveo' }, size: 54, room: 680, art: ['canh', 'tua', 'mai', 'dao'], pose: 2,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 124), h = text.height + 78, x = -w / 2, y = -h / 2, rod = 40;
      const sheet = roundPath(x, y, w, h, 4);
      const silk = kit.layer([x - 40, y - 40, -x + 40, y + h + 50], ctx => {
        kit.sticker(ctx, sheet, linear(ctx, 0, y, 0, y + h, colorA, colorB), 6);
        within(ctx, sheet, () => {
          ctx.strokeStyle = '#ffd36b'; ctx.globalAlpha = 0.14; ctx.lineWidth = 2.4;
          for (let row = 0, py = y + 10; py < y + h + 24; row++, py += 23) for (let px = x + (row % 2 ? 0 : 25); px < -x + 30; px += 50) for (const r of [23, 14, 6]) { ctx.beginPath(); ctx.arc(px, py, r, Math.PI, TAU); ctx.stroke(); }
          ctx.globalAlpha = 1;
          for (const edge of [y, y + h - 13]) { ctx.fillStyle = linear(ctx, 0, edge, 0, edge + 13, '#ffe9a6', '#eba83a'); ctx.fillRect(x, edge, w, 13); }
          ctx.lineWidth = 3; ctx.strokeStyle = '#ffd36b'; ctx.strokeRect(x + 6, y + 21, w - 12, h - 42);
        });
      });
      // Trục cuốn: thân gỗ bọc lụa, hai đầu bịt vàng.
      const roller = kit.layer([-rod - 30, y - 60, rod + 30, y + h + 70], ctx => {
        const body = roundPath(-rod / 2, y - 14, rod, h + 28, 9), knob = top => roundPath(-rod / 2 - 5, top, rod + 10, 17, 8), tip = top => roundPath(-10, top, 20, 14, 7);
        for (const part of [tip(y - 38), tip(y + h + 24), knob(y - 27), knob(y + h + 10), body]) kit.sticker(ctx, part, '#c98326', 5.5);
        for (const part of [tip(y - 38), tip(y + h + 24), knob(y - 27), knob(y + h + 10)]) { ctx.fillStyle = linear(ctx, -rod / 2 - 5, 0, rod / 2 + 5, 0, '#b8731c', '#fff0b4', '#f3b544', '#b8731c'); ctx.fill(part); }
        ctx.fillStyle = linear(ctx, -rod / 2, 0, rod / 2, 0, tint(colorB, -0.28), tint(colorA, 0.32), colorA, tint(colorB, -0.34)); ctx.fill(body);
        within(ctx, body, () => { for (const edge of [y - 14, y + h + 4]) { ctx.fillStyle = '#ffd36b'; ctx.fillRect(-rod, edge, rod * 2, 10); } });
      });
      /** 0: đang cuộn kín, 1: mở hết. Mở ra ở đầu, cuộn lại ở cuối vòng 5 giây. */
      const opened = time => { const t = cycle(time, 5) * 5; return 0.03 + 0.97 * (t < 4.4 ? 1 - Math.pow(1 - clamp(t / 1.05), 3) : 1 - smooth((t - 4.4) / 0.6)); };
      const slit = (ctx, time) => { const half = w / 2 * opened(time) + 1; ctx.beginPath(); ctx.rect(-half, y - 80, half * 2, h + 160); ctx.clip(); };
      return {
        bounds: [x - rod - 26, y - 92, -x + rod + 26, y + h + 96], body: { path: sheet, x, y, w, h }, ink: ['rgba(80,0,14,.7)', 3, 3],
        reveal: slit,
        under(ctx, time, still) { ctx.save(); if (!still) slit(ctx, time); silk(ctx); ctx.restore(); },
        over(ctx, time, still) {
          const open = still ? 1 : opened(time), side = w / 2 * open + rod * 0.3, swing = still ? 0 : wave(time, 2.5) * 0.12 + (cycle(time, 5) < 0.2 ? wave(time, 0.5) * 0.12 : 0);
          for (const s of [-1, 1]) {
            ctx.save(); ctx.translate(s * side, y + h + 32); ctx.rotate(swing * s); stamp(ctx, 'tua', 0, 40, 0.78); ctx.restore();
            ctx.save(); ctx.translate(s * side, 0); roller(ctx); ctx.restore();
          }
          const show = still ? 1 : smooth((open - 0.55) / 0.4);
          stamp(ctx, 'canh', x + 34, y - 16, 0.92 * (0.7 + 0.3 * show), -0.12 + swing * 0.3, show);
          stamp(ctx, 'mai', -x - 48, y + h - 2, 0.6 * (0.7 + 0.3 * show), swing * 0.5, show); stamp(ctx, 'dao', -x - 94, y + h + 10, 0.44 * (0.7 + 0.3 * show), -swing * 0.5, show);
          if (show > 0.5) twinkle(ctx, time, still, [[x + 120, y + 4, 16], [-x - 30, y + 6, 20], [0, y + h + 6, 14]], '#fff3b8');
        },
      };
    },
  },

  meo: {
    label: 'Mèo ló đầu', look: { colorA: '#FFF3E0', colorB: '#FFD5A6', textColor: '#7A4326', font: 'vuinhon' }, size: 46, room: 720, art: ['meo', 'meo2', 'chan', 'len'], pose: 0,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(340, text.width + 118), h = text.height + 66, x = -w / 2, y = -h / 2 - 4, r = Math.min(h / 2, 62), head = Math.max(x + 128, -w * 0.24);
      const path = roundPath(x, y, w, h, r);
      const cushion = kit.layer([x - 60, y - 50, -x + 60, y + h + 70], ctx => {
        kit.sticker(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), 8);
        within(ctx, path, () => {
          ctx.fillStyle = tint(colorB, -0.12); // dấu chân chìm
          for (const [px, py, size, turn] of [[-x - 44, y + 34, 0.62, 0.4], [-x - 88, y + h - 20, 0.5, -0.2], [x + 40, y + h - 26, 0.5, -0.5]]) {
            ctx.save(); ctx.translate(px, py); ctx.rotate(turn); ctx.scale(size, size); ctx.globalAlpha = 0.6;
            for (const [dx, dy, rx, ry] of [[0, 8, 15, 12], [-17, -8, 6, 8], [-6, -16, 6, 8], [7, -16, 6, 8], [18, -7, 6, 8]]) { ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, TAU); ctx.fill(); }
            ctx.restore();
          }
        });
        volume(ctx, path, x, y, w, h, 0.35, 0.07);
        ctx.lineWidth = 3; ctx.setLineDash([12, 10]); ctx.lineCap = 'round'; ctx.strokeStyle = tint(colorB, -0.18); ctx.stroke(roundPath(x + 11, y + 11, w - 22, h - 22, Math.max(8, r - 11)));
      });
      const tail = (ctx, time, still) => {
        const sway = still ? 0.3 : wave(time, 2.5), tipX = -x + 34 + sway * 26, tipY = y - 92 + Math.abs(sway) * 8;
        const line = () => { ctx.beginPath(); ctx.moveTo(-x - 74, y + 34); ctx.bezierCurveTo(-x + 24, y + 26, -x + 20 - sway * 26, y - 46, tipX, tipY); };
        ctx.save();
        ctx.lineCap = 'round';
        kit.shadow(ctx, 'rgba(38,14,34,.3)', 12, 6);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 42; line(); ctx.stroke();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#f7ac5c'; ctx.lineWidth = 29; line(); ctx.stroke();
        ctx.strokeStyle = '#dd7a2f'; ctx.lineCap = 'butt'; ctx.setLineDash([9, 21]); ctx.lineDashOffset = -34; ctx.lineWidth = 29; line(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineCap = 'round'; ctx.strokeStyle = '#fff4e2'; ctx.lineWidth = 27; ctx.beginPath(); ctx.moveTo(tipX - 1, tipY + 5); ctx.lineTo(tipX, tipY); ctx.stroke();
        ctx.restore();
      };
      return {
        bounds: [x - 16, y - 136, -x + 84, y + h + 34], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.75)', 5, 1],
        under(ctx, time, still) {
          tail(ctx, time, still);
          const blink = !still && [0.9, 1.15, 3.4].some(at => { const t = cycle(time, 5) * 5; return t > at && t < at + 0.13; });
          ctx.save();
          ctx.translate(head, y + 26);
          ctx.rotate(still ? 0 : wave(time, 5, 0.1) * 0.07);
          stamp(ctx, blink ? 'meo2' : 'meo', 0, -60 + (still ? 0 : wave(time, 2.5) * 4), 1.24);
          ctx.restore();
          cushion(ctx);
        },
        over(ctx, time, still) {
          const tap = still ? 0 : Math.max(0, wave(time, 1.25)) * (cycle(time, 5) > 0.5 ? 7 : 0); // gõ gõ chân
          stamp(ctx, 'chan', head - 50, y + 6 - tap, 1.2, 0.05); stamp(ctx, 'chan', head + 50, y + 6, 1.2, -0.05);
          stamp(ctx, 'len', -x - 30, y + h - 8, 0.82, still ? 0 : wave(time, 2.5, 0.25) * 0.22);
        },
      };
    },
  },

  may: {
    label: 'Đám mây', look: { colorA: '#FFFFFF', colorB: '#CFE3FF', textColor: '#4F63B4', font: 'tron' }, size: 50, room: 660, art: ['may', 'sao', 'tim'], pose: 0,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(330, text.width + 104), h = text.height + 34, x = -w / 2, y = -h / 2;
      // Mây ghép từ nhiều cụm tròn quanh khối chữ.
      const puffs = [];
      const upper = Math.max(3, Math.round(w / 122)), lower = Math.max(3, Math.round(w / 118));
      for (let i = 0; i < upper; i++) { // ở giữa phồng cao hơn hai bên, to nhỏ xen kẽ cho tự nhiên
        const dome = Math.sin((i + 0.5) / upper * Math.PI);
        puffs.push([x + (i + 0.5) * w / upper + (random(i + 6) - 0.5) * 18, y + 22 - dome * 14, Math.min(84, w / upper * (0.5 + dome * 0.14 + (i % 2 ? 0.1 : 0)))]);
      }
      for (let i = 0; i < lower; i++) puffs.push([x + (i + 0.5) * w / lower, y + h - 12, w / lower * (0.5 + random(i + 17) * 0.14)]);
      const side = Math.min(h * 0.4 + 20, 84);
      puffs.push([x + 2, 8, side], [-x - 2, 8, side]);
      const shape = grow => { const path = new Path2D(); for (const [px, py, pr] of puffs) { path.moveTo(px + pr + grow, py); path.arc(px, py, pr + grow, 0, TAU); } path.addPath(roundPath(x - grow, y - grow, w + 2 * grow, h + 2 * grow, 40)); return path; };
      const path = shape(0), top = Math.min(...puffs.map(([, py, pr]) => py - pr)), bottom = Math.max(...puffs.map(([, py, pr]) => py + pr)), left = Math.min(...puffs.map(([px, , pr]) => px - pr)), right = -Math.min(...puffs.map(([px, , pr]) => -px - pr));
      const bow = [w / 2 - 86, y + 40, 172];
      const rainbow = kit.layer([bow[0] - 200, bow[1] - 200, bow[0] + 200, bow[1] + 30], ctx => {
        const arc = r => { ctx.beginPath(); ctx.arc(bow[0], bow[1], r, Math.PI, TAU); };
        ctx.save(); kit.shadow(ctx, 'rgba(38,14,34,.28)', 16, 6); ctx.strokeStyle = '#fff'; ctx.lineWidth = 88; arc(bow[2] - 40); ctx.stroke(); ctx.restore();
        ['#ff8f9f', '#ffc078', '#ffe680', '#9fe3a8', '#8fc7ff'].forEach((color, i) => { ctx.strokeStyle = color; ctx.lineWidth = 15.5; arc(bow[2] - 11 - i * 14.6); ctx.stroke(); });
      });
      const cloud = kit.layer([left - 50, top - 50, right + 50, bottom + 70], ctx => {
        ctx.save(); kit.shadow(ctx, 'rgba(48,44,110,.36)', 28, 12); ctx.fillStyle = '#fff'; ctx.fill(shape(6)); ctx.restore();
        ctx.fillStyle = linear(ctx, 0, top, 0, bottom, colorA, tint(colorA, -0.02), colorB); ctx.fill(path);
        within(ctx, path, () => { for (const [px, py, pr] of puffs.slice(0, upper)) { // mỗi cụm mây phồng lên một chút
          const light = ctx.createRadialGradient(px - pr * 0.2, py - pr * 0.45, 0, px - pr * 0.2, py - pr * 0.45, pr * 0.95);
          light.addColorStop(0, 'rgba(255,255,255,.9)'); light.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = light; ctx.fillRect(px - pr * 1.4, py - pr * 1.6, pr * 2.8, pr * 2.4);
        } });
      });
      const hearts = Array.from({ length: 6 }, (_, i) => ({ x: (i - 2.5) / 5 * w * 0.9, late: random(i + 3), size: 0.2 + random(i + 13) * 0.14 }));
      return {
        bounds: [left - 60, Math.min(top - 20, bow[1] - bow[2] - 8), Math.max(right, bow[0] + bow[2] + 20) + 20, bottom + 16], body: { path, x: left, y: top, w: right - left, h: bottom - top }, ink: ['rgba(255,255,255,.9)', 6, 0],
        move(ctx, time) { ctx.translate(0, wave(time, 5) * 7); },
        under(ctx, time, still) {
          rainbow(ctx);
          if (!still) for (const heart of hearts) { const p = cycle(time, 5, heart.late); stamp(ctx, 'tim', heart.x + wave(time, 2.5, heart.late) * 12, y - 10 - p * 170, heart.size, wave(time, 2.5, heart.late) * 0.3, Math.min(1, p * 5, (1 - p) * 3)); }
          cloud(ctx);
        },
        over(ctx, time, still) {
          const drift = still ? 0 : wave(time, 5, 0.2) * 14;
          stamp(ctx, 'may', left + 6 + drift, bottom - 22, 0.66); stamp(ctx, 'may', bow[0] + bow[2] - 40 - drift * 0.5, bow[1] + 6, 0.84);
          [[left + 70, top + 6, 0.56], [left + 18, top + 58, 0.34], [-w * 0.02, top - 14, 0.4]].forEach(([sx, sy, size], i) => { const beat = still ? 0.6 : 0.5 + 0.5 * wave(time, 2.5, i * 0.33); glow(ctx, '#ffe680', sx, sy, 70 * size, beat * 0.8); stamp(ctx, 'sao', sx, sy, size * (0.86 + beat * 0.2), (still ? 0 : wave(time, 2.5, i * 0.33) * 0.16) - 0.12); });
        },
      };
    },
  },
};

/** Danh sách cho màn chọn khung: [mã, tên]. */
export const FRAME_LIST = Object.entries(FRAMES).map(([id, { label }]) => [id, label]);
/** Màu và phông gốc của khung. */
export const frameLook = id => ({ ...FRAMES[id].look });
/** Chờ hình của khung tải xong. */
export const frameReady = id => (FRAMES[id] ? Promise.all(FRAMES[id].art.map(name => picture(name).ready)) : null);

/**
 * Dựng khung cho một caption trên ảnh vuông cạnh side. lift: nâng lên để chừa chỗ cho đĩa nhạc.
 * k: tỉ lệ hình thật (thẻ xem thử dùng k nhỏ). Trả về cùng kiểu với createPill, hoặc null khi không có chữ.
 */
export function createFrame(style, { side, lift = 0, k = 1 }) {
  const frame = FRAMES[style.frame], text = frame && fitText(style, { width: frame.room, lines: 3, size: frame.size });
  if (!text) return null;
  const kit = kitOf(k), made = frame.build(kit, text, style);
  const [left, top, right, bottom] = made.bounds;
  const x = side / 2 - clamp((left + right) / 2, -46, 46), y = side - 50 - lift - bottom; // lệch một chút nếu hình hai bên không cân
  const box = [-text.width / 2 - 24, -text.height / 2 - 16, text.width / 2 + 24, text.height / 2 + 24];
  const letters = kit.layer(box, ctx => text.paint(ctx, 0, -text.height / 2, [made.ink[0], made.ink[1] * k, made.ink[2] * k]));
  let halo = null; // quầng sau chữ khi có nhãn dán rơi qua
  const makeHalo = () => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(style.textColor.slice(i, i + 2), 16)), color = r * 0.3 + g * 0.59 + b * 0.11 > 130 ? 'rgba(40,14,52,.85)' : 'rgba(255,255,255,.95)';
    return kit.layer(box, ctx => { for (const blur of [14, 6]) text.paint(ctx, 0, -text.height / 2, [color, blur * k, 0]); });
  };
  return {
    left: x + left, top: y + top, width: right - left, height: bottom - top,
    /** Trả bộ nhớ ngay, không chờ trình duyệt dọn: Safari giới hạn tổng bộ nhớ canvas mà mỗi lần gõ chữ lại dựng khung mới. */
    dispose() { for (const canvas of kit.used) canvas.width = canvas.height = 0; },
    /** inside(ctx, w, h): vẽ hiệu ứng rơi trong lòng khung. */
    draw(ctx, now, inside = null, stickers = false) {
      const still = !style.alive, time = still ? frame.pose : now;
      ctx.save();
      ctx.translate(x, y);
      if (!still) made.move?.(ctx, time);
      made.under(ctx, time, still);
      if (inside) within(ctx, made.body.path, () => { if (!still) made.reveal?.(ctx, time); ctx.translate(made.body.x, made.body.y); inside(ctx, made.body.w, made.body.h); });
      ctx.save();
      if (!still) made.reveal?.(ctx, time);
      (inside && stickers ? halo ??= makeHalo() : letters)(ctx);
      ctx.restore();
      made.over(ctx, time, still);
      ctx.restore();
    },
  };
}
