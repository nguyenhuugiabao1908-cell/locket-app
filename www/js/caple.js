// Khung caption mùa lễ kiểu mềm: ông già Noel, tuần lộc, dê con, đèn lồng. Cách viết giống www/js/capsoft.js.
import { roundPath } from './captext.js';
import { TAU, clamp, wave, cycle, random, tint, linear, stamp, glow, disc, twinkle, within, rimPoints, snowfall } from './capkit.js';
import { around, stitch, petal } from './capsoft.js';

const GOLD = ['#fff0c0', '#e9ab4c', '#fff3cf', '#e2a040'];
/** Cánh hoa rơi quanh khung. */
const fallOf = (w, colors, count = 9) => Array.from({ length: count }, (_, i) => ({ x: (random(i + 7) - 0.5) * (w + 170), late: random(i + 23), size: 8 + random(i + 43) * 6, turn: random(i + 63) * 6, color: colors[i % colors.length] }));
function shed(ctx, falls, time, still, top, long) {
  for (const fall of falls) { const p = still ? fall.late : cycle(time, 5, fall.late); petal(ctx, fall.x + (still ? 0 : wave(time, 2.5, fall.late) * 26), top + p * long, fall.size, fall.turn + p * 7, Math.sin(p * 17 + fall.turn), Math.min(1, p * 6, (1 - p) * 6) * 0.95, fall.color); }
}
/** Viền lông trắng xù quanh tấm bảng. */
function fluff(ctx, kit, rim, size = 17) {
  const fur = new Path2D();
  rim.forEach(([px, py], i) => { const r = size * (0.8 + random(i) * 0.4), dx = (random(i + 90) - 0.5) * 8, dy = (random(i + 140) - 0.5) * 8; fur.moveTo(px + dx + r, py + dy); fur.arc(px + dx, py + dy, r, 0, TAU); });
  ctx.save(); kit.shadow(ctx, 'rgba(80,16,44,.34)', 32, 14); ctx.fillStyle = '#fbf8fd'; ctx.fill(fur); ctx.restore();
  ctx.save(); // sợi lông ngắn, phía dưới hơi tím cho có khối
  ctx.lineCap = 'round';
  rim.forEach(([px, py], i) => { for (let n = 0; n < 9; n++) {
    const seed = i * 9 + n, a = random(seed) * TAU, far = random(seed + 500) * size * 0.95, turn = a + (random(seed + 900) - 0.5) * 1.6, long = 5 + random(seed + 300) * 5, sx = px + Math.cos(a) * far, sy = py + Math.sin(a) * far;
    ctx.strokeStyle = Math.sin(a) * far > size * 0.25 && n % 3 ? '#e9dff1' : n % 4 === 0 ? '#f3eef8' : '#ffffff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(turn) * long, sy + Math.sin(turn) * long); ctx.stroke();
  } });
  ctx.restore();
}

export const FEAST_FRAMES = {
  santa: {
    label: 'Ông Noel', look: { colorA: '#FF979F', colorB: '#DF4459', textColor: '#FFFFFF', font: 'vuinhon' }, size: 48, room: 680, pose: 0.6,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 132), h = text.height + 96, x = -w / 2, y = -h / 2 - 12, r = Math.min(h / 2, 62), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.45);
      const board = kit.layer([x - 70, y - 60, -x + 70, y + h + 80], ctx => {
        fluff(ctx, kit, rimPoints(w, h, r, around(w, h, r, 13)).map(([px, py]) => [px, py - 12]));
        const inner = roundPath(x + 9, y + 9, w - 18, h - 18, r - 9);
        kit.puff(ctx, inner, linear(ctx, 0, y, 0, y + h, colorA, colorB), { drop: 'rgba(110,20,50,.35)', far: 12, down: 4, dark: `${deep}88`, depth: 17 });
        within(ctx, inner, () => { for (let i = 0; i < w / 30; i++) disc(ctx, x + (i + 0.5) * 30, y + (0.16 + random(i + 3) * 0.72) * h, 2 + random(i) * 2.6, '#ffffff', 0.3); }); // tuyết lấm tấm trên nhung
        stitch(ctx, roundPath(x + 21, y + 21, w - 42, h - 42, r - 21), 'rgba(255,255,255,.6)', 2.6);
      });
      return {
        bounds: [x - 24, y - 190, -x + 24, y + h + 26], body: { path: roundPath(x + 9, y + 9, w - 18, h - 18, r - 9), x: x + 9, y: y + 9, w: w - 18, h: h - 18 }, ink: [`${deep}88`, 5, 2],
        under(ctx, time, still) {
          snowfall(ctx, time, still, [x - 10, y - 170, -x + 10, y + h], 14, 5);
          board(ctx);
        },
        over(ctx, time, still) {
          const nod = still ? 0 : wave(time, 2.5);
          ctx.save();
          ctx.translate(0, y + 20);
          ctx.rotate(still ? -0.02 : wave(time, 5) * 0.05);
          stamp(ctx, 'onggia', 0, -92 + nod * 3, 0.86);
          ctx.restore();
          stamp(ctx, 'ruoi', x + 26, y + h - 16, 0.78, -0.3 + (still ? 0 : wave(time, 2.5) * 0.05));
          const ring = still ? 0 : wave(time, 1.25) * 0.16 * clamp(wave(time, 5) * 2 + 0.6); // chuông rung từng đợt
          ctx.save(); ctx.translate(-x - 26, y - 22); ctx.rotate(0.1 + ring); stamp(ctx, 'chuong', 0, 44, 0.66); ctx.restore();
          twinkle(ctx, time, still, [[x + 22, y - 20, 16], [-x - 74, y - 34, 13], [-x + 2, y + h - 10, 17], [-w * 0.24, y - 104, 12]], '#fff6cf');
        },
      };
    },
  },

  tuanloc: {
    label: 'Tuần lộc', look: { colorA: '#F1FAF1', colorB: '#B3DDC4', textColor: '#2E6E57', font: 'tron' }, size: 47, room: 690, pose: 0.7,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(440, text.width + 128), h = text.height + 82, x = -w / 2, y = -h / 2 - 14, r = Math.min(h / 2, 58), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.45);
      const board = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}66`, depth: 18 });
        within(ctx, path, () => { // bông tuyết chìm trên nỉ
          ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round';
          for (let i = 0; i < w / 58; i++) { const px = x + (i + 0.5) * 58, py = y + (i % 2 ? 0.24 : 0.78) * h, size = 9 + random(i) * 6; ctx.globalAlpha = 0.75; ctx.lineWidth = 2.6; for (let a = 0; a < 3; a++) { const dx = Math.cos(a * TAU / 6 + 0.4) * size, dy = Math.sin(a * TAU / 6 + 0.4) * size; ctx.beginPath(); ctx.moveTo(px - dx, py - dy); ctx.lineTo(px + dx, py + dy); ctx.stroke(); } }
        });
        stitch(ctx, roundPath(x + 13, y + 13, w - 26, h - 26, r - 13), `${tint(colorB, -0.24)}`, 3);
      });
      // Dây đèn thả dưới bảng: các bóng sáng lần lượt.
      const tones = ['#ffd76a', '#ff8f9c', '#8fdcae', '#8fc8ff', '#ffb56a'], count = Math.max(6, Math.round(w / 62)), droop = t => [x + 26 + (w - 52) * t, y + h - 6 + 74 * t * (1 - t) + 12 * Math.abs(Math.sin(t * Math.PI * 3))];
      return {
        bounds: [x - 24, y - 206, -x + 24, y + h + 48], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.85)', 5, 1],
        under(ctx, time, still) {
          snowfall(ctx, time, still, [x, y - 190, -x, y + h], 12, 9);
          const nod = still ? 0 : wave(time, 2.5), power = still ? 0.6 : 0.45 + 0.35 * wave(time, 1.25);
          ctx.save();
          ctx.translate(0, y);
          ctx.rotate(still ? 0.02 : wave(time, 5, 0.1) * 0.05);
          stamp(ctx, 'huou', 0, -64 + nod * 3, 0.84);
          glow(ctx, '#ff6b6b', 0, -40 + nod * 3, 52, power); // mũi đỏ sáng lên
          ctx.restore();
          board(ctx);
        },
        over(ctx, time, still) {
          stamp(ctx, 'thongmem', x + 34, y + h + 10, 0.5, -1.05); stamp(ctx, 'thongmem', x + 24, y + h + 2, 0.46, -0.35); stamp(ctx, 'ruoi', x + 30, y + h - 4, 0.72, -0.2);
          stamp(ctx, 'thongmem', -x - 34, y + h + 10, 0.5, 1.05); stamp(ctx, 'thongmem', -x - 24, y + h + 2, 0.46, 0.35); stamp(ctx, 'ruoi', -x - 30, y + h - 4, 0.72, 0.2);
          ctx.save();
          ctx.strokeStyle = '#4f8a70'; ctx.lineWidth = 3.4; ctx.beginPath(); for (let i = 0; i <= 40; i++) ctx[i ? 'lineTo' : 'moveTo'](...droop(0.1 + i / 40 * 0.8)); ctx.stroke();
          for (let i = 0; i < count; i++) {
            const [bx, by] = droop(0.1 + (i + 0.5) / count * 0.8), lit = still ? 0.8 : 0.35 + 0.65 * Math.max(0, wave(time, 1.25, -i / count * 2)), tone = tones[i % 5];
            glow(ctx, tone, bx, by + 13, 34, lit * 0.95);
            ctx.fillStyle = linear(ctx, bx - 7, by, bx + 7, by + 26, '#ffffff', tone); ctx.beginPath(); ctx.moveTo(bx - 5, by + 5); ctx.bezierCurveTo(bx - 12, by + 17, bx - 5, by + 26, bx, by + 27); ctx.bezierCurveTo(bx + 5, by + 26, bx + 12, by + 17, bx + 5, by + 5); ctx.fill();
            ctx.fillStyle = '#6ea88c'; ctx.fillRect(bx - 4.5, by - 1, 9, 7);
          }
          ctx.restore();
          twinkle(ctx, time, still, [[x + 34, y - 18, 15], [-x - 40, y - 26, 13], [w * 0.27, y - 126, 14], [-w * 0.27, y - 108, 11]], '#fff6cf');
        },
      };
    },
  },

  decon: {
    label: 'Dê con', look: { colorA: '#FFFDF8', colorB: '#FFD3D3', textColor: '#B4465C', font: 'vuinhon' }, size: 47, room: 690, pose: 0.4,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(430, text.width + 126), h = text.height + 82, x = -w / 2, y = -h / 2 - 8, r = Math.min(h / 2, 58), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.4);
      const board = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}66`, depth: 17 });
        ctx.lineWidth = 3; ctx.strokeStyle = linear(ctx, x, y, -x, y + h, ...GOLD); ctx.stroke(roundPath(x + 12, y + 12, w - 24, h - 24, r - 12));
        ctx.lineWidth = 1.4; ctx.globalAlpha = 0.7; ctx.stroke(roundPath(x + 19, y + 19, w - 38, h - 38, r - 19));
      });
      const falls = fallOf(w, ['#ffb6cb', '#ffd9e2', '#ffe08a']);
      return {
        bounds: [x - 40, y - 178, -x + 40, y + h + 46], body: { path, x, y, w, h }, ink: ['rgba(255,255,255,.9)', 5, 1],
        under(ctx, time, still) {
          shed(ctx, falls, time, still, y - 150, h + 210);
          const nod = still ? 0 : wave(time, 2.5);
          ctx.save();
          ctx.translate(0, y);
          ctx.rotate(still ? -0.02 : wave(time, 5) * 0.055);
          ctx.scale(1 - nod * 0.006, 1 + nod * 0.012); // thở nhẹ
          stamp(ctx, 'decon', 0, -68, 0.84);
          ctx.restore();
          board(ctx);
        },
        over(ctx, time, still) {
          const sway = still ? 0 : wave(time, 5) * 0.05;
          for (const [name, px, py, size, turn] of [['daomem', x + 10, y + h - 6, 0.98, 0.2], ['maimem', x + 58, y + h + 8, 0.66, 0.9], ['daomem', x - 14, y + h - 50, 0.6, 1.2], ['maimem', -x - 12, y + h - 8, 0.92, 0.5], ['daomem', -x - 58, y + h + 8, 0.66, 0.1], ['daomem', -x + 12, y + h - 50, 0.56, 0.7]]) stamp(ctx, name, px, py, size, turn + sway * (px < 0 ? 1 : -1));
          twinkle(ctx, time, still, [[x + 30, y - 12, 15], [-x - 34, y - 16, 14], [w * 0.28, y - 96, 13]], '#ffe9a8');
        },
      };
    },
  },

  longden: {
    label: 'Đèn lồng', look: { colorA: '#F5777A', colorB: '#CC3A4F', textColor: '#FFF1C8', font: 'coveo' }, size: 52, room: 560, pose: 0.5,
    build(kit, text, { colorA, colorB }) {
      const w = Math.max(400, text.width + 150), h = text.height + 84, x = -w / 2, y = -h / 2, r = Math.min(h / 2, 50), path = roundPath(x, y, w, h, r), deep = tint(colorB, -0.5);
      const card = kit.layer([x - 60, y - 50, -x + 60, y + h + 80], ctx => {
        kit.puff(ctx, path, linear(ctx, 0, y, 0, y + h, colorA, colorB), { dark: `${deep}88`, depth: 17 });
        within(ctx, path, () => { // ánh lụa chéo
          for (const [at, wide, power] of [[0.18, 70, 0.22], [0.52, 40, 0.14], [0.82, 90, 0.2]]) { const sx = x + at * w; ctx.save(); ctx.transform(1, 0, -0.5, 1, 0, 0); ctx.fillStyle = linear(ctx, sx - wide, 0, sx + wide, 0, 'rgba(255,255,255,0)', `rgba(255,255,255,${power})`, 'rgba(255,255,255,0)'); ctx.fillRect(sx - wide, y - 10, wide * 2, h + 20); ctx.restore(); }
        });
        ctx.lineWidth = 4.4; ctx.strokeStyle = linear(ctx, x, y, -x, y + h, ...GOLD); ctx.stroke(roundPath(x + 11, y + 11, w - 22, h - 22, r - 11));
        ctx.lineWidth = 1.6; ctx.stroke(roundPath(x + 20, y + 20, w - 40, h - 40, r - 20));
      });
      const falls = fallOf(w + 120, ['#ffb6cb', '#ffd3df', '#ffe08a']), lamps = [[x - 40, y - 34, 0.92, 0], [-x + 40, y - 34, 0.92, 0.27]];
      return {
        bounds: [x - 100, y - 104, -x + 100, y + h + 40], body: { path, x, y, w, h }, ink: [`${deep}99`, 5, 2],
        under(ctx, time, still) {
          shed(ctx, falls, time, still, y - 130, h + 190);
          card(ctx);
        },
        over(ctx, time, still) {
          const sway = still ? 0 : wave(time, 5) * 0.012;
          const twig = clamp(w / 860, 0.46, 0.62); // hai cành đào vắt trên mép, đèn treo ở đầu cành
          for (const side of [1, -1]) { ctx.save(); ctx.translate(side * (x - 58), y - 26); ctx.scale(side, 1); ctx.rotate(0.05 + sway); stamp(ctx, 'canhdao', 0, 0, twig); ctx.restore(); }
          for (const [lx, ly, size, late] of lamps) { // đèn lồng đung đưa, sáng dịu
            const swing = still ? 0 : wave(time, 2.5, late) * 0.09, light = still ? 0.6 : 0.5 + 0.2 * wave(time, 2.5, late + 0.3);
            ctx.save(); ctx.translate(lx, ly); ctx.rotate(swing);
            glow(ctx, '#ffb35c', 0, 84, 108, light); stamp(ctx, 'longden', 0, 84, size); glow(ctx, '#ffe2a0', 0, 84, 42, light * 0.8);
            ctx.restore();
          }
          twinkle(ctx, time, still, [[x + 26, y + h - 12, 15], [-x - 30, y + h - 14, 17], [0, y - 8, 12]], '#fff0b8');
        },
      };
    },
  },
};
