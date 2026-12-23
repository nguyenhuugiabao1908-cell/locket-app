// Vẽ đĩa xoay và lời chạy theo nhịp. Khung xem trước và video gửi đi dùng chung.
import { canvasOf } from './media.js';
import { cssFont, fontById } from './fonts.js';
import { wrap, inkWidth, pillPath } from './captext.js';
import { SIDE, drawParticles, isPale } from './motion.js';

export const TEXTS = [['fade', 'Mờ dần'], ['slide', 'Trượt lên'], ['type', 'Gõ chữ'], ['karaoke', 'Karaoke']];
export const DISCS = [['vinyl', 'Đĩa than'], ['cd', 'Đĩa CD'], ['wave', 'Sóng nhạc']];

const R = 98;              // bán kính đĩa
const INSET = 66;          // tâm đĩa cách mép trái viên chữ
const LEFT = INSET + R + 24; // chữ bắt đầu từ đây
const RIGHT = 50;
const WIDEST = SIDE - 72 - (R - INSET) - LEFT - RIGHT;
const PAD = 26;            // lề quanh hình chữ vẽ sẵn, chừa cho nét thò ra và bóng
const BOTTOM = 80;
const TITLE = 29;

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => { const v = clamp(value); return v * v * (3 - 2 * v); };
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------- Đĩa ---------- */
const circle = (ctx, r) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); };
function layer(paint) {
  const canvas = canvasOf(R * 2 + 60, R * 2 + 60);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(R + 30, R + 30);
  paint(ctx);
  return canvas;
}
/** Vệt sáng quét quanh tâm; máy cũ không có conic gradient thì bỏ qua. */
function sweep(ctx, stops) {
  if (!ctx.createConicGradient) return null;
  const gradient = ctx.createConicGradient(0.5, 0, 0);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  return gradient;
}
function photoRound(ctx, photo, r) {
  ctx.save();
  circle(ctx, r);
  ctx.clip();
  ctx.drawImage(photo, -r, -r, r * 2, r * 2);
  ctx.restore();
}
function shadowed(ctx, r, fill) {
  ctx.save();
  ctx.shadowColor = '#0009';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = fill;
  circle(ctx, r);
  ctx.fill();
  ctx.restore();
}

/** Mỗi đĩa có lớp đứng yên phía dưới, lớp xoay, và lớp ánh sáng đứng yên phía trên. */
function makeDisc(kind, photo) {
  if (kind === 'cd') return {
    under: layer(ctx => shadowed(ctx, R, '#e9e6f5')),
    spin: layer(ctx => {
      photoRound(ctx, photo, R - 4);
      ctx.fillStyle = '#ffffffb8'; circle(ctx, R * 0.3); ctx.fill();
      ctx.fillStyle = '#2a2140'; circle(ctx, R * 0.115); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffffffe0'; circle(ctx, R * 0.115); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff90'; circle(ctx, R * 0.3); ctx.stroke();
    }),
    over: layer(ctx => {
      const rainbow = sweep(ctx, [[0, '#ff6ab000'], [0.08, '#ff6ab066'], [0.13, '#ffe06a77'], [0.18, '#6affc266'], [0.24, '#6ab4ff55'], [0.31, '#b06aff00'], [0.5, '#ff6ab000'], [0.58, '#ff6ab055'], [0.63, '#ffe06a66'], [0.68, '#6affc255'], [0.74, '#6ab4ff44'], [0.81, '#b06aff00'], [1, '#ff6ab000']]);
      if (rainbow) { ctx.fillStyle = rainbow; circle(ctx, R - 2); ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2, true); ctx.fill(); }
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffffffd0'; circle(ctx, R - 2); ctx.stroke();
    }),
  };
  if (kind === 'wave') return {
    under: layer(ctx => { shadowed(ctx, R, '#1b1428e6'); }),
    spin: layer(ctx => {
      photoRound(ctx, photo, R * 0.62);
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffffffe6'; circle(ctx, R * 0.62); ctx.stroke();
    }),
    over: null, bars: true,
  };
  return {
    under: layer(ctx => {
      shadowed(ctx, R, '#17131f');
      for (let r = R * 0.5; r < R - 4; r += 4.2) { ctx.lineWidth = 1.1; ctx.strokeStyle = r % 3 < 1.4 ? '#ffffff24' : '#ffffff12'; circle(ctx, r); ctx.stroke(); }
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff40'; circle(ctx, R - 1.5); ctx.stroke();
      const shine = sweep(ctx, [[0, '#fff0'], [0.07, '#ffffff4a'], [0.14, '#fff0'], [0.5, '#fff0'], [0.57, '#ffffff3c'], [0.64, '#fff0'], [1, '#fff0']]);
      if (shine) { ctx.fillStyle = shine; circle(ctx, R - 3); ctx.fill(); }
    }),
    spin: layer(ctx => {
      photoRound(ctx, photo, R * 0.5);
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffffffe6'; circle(ctx, R * 0.5); ctx.stroke();
      ctx.fillStyle = '#17131f'; circle(ctx, 8); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; circle(ctx, 8); ctx.stroke();
      // Hai chấm trên rãnh để thấy đĩa đang quay.
      ctx.fillStyle = '#ffffff66';
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * R * 0.76, 0, 3.4, 0, Math.PI * 2); ctx.fill(); }
    }),
    over: null,
  };
}

/* ---------- Chữ ---------- */
function textSprite(cue, font, color, room, gap) {
  const measure = canvasOf(1, 1).getContext('2d');
  let size = 48, lines;
  for (;; size -= 2) {
    measure.font = cssFont(font, size);
    lines = wrap(measure, cue.text, WIDEST);
    if (lines.length * size * gap <= room || size <= 20) break;
  }
  const lineHeight = size * gap;
  const widths = lines.map(line => inkWidth(measure, line));
  const width = Math.ceil(Math.max(...widths)), height = Math.ceil(lines.length * lineHeight);
  const canvas = canvasOf(width + PAD * 2, height + PAD * 2);
  const ctx = canvas.getContext('2d');
  ctx.font = cssFont(font, size);
  const rise = font.family ? (ctx.measureText('H').actualBoundingBoxAscent + ctx.measureText('x').actualBoundingBoxAscent) / 4 : 0;
  ctx.textBaseline = font.family ? 'alphabetic' : 'middle';
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.shadowColor = '#21132899'; // bóng gọn dưới chân chữ, không tỏa ra để chữ khỏi nhòe
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * font.scale * (font.bold || 0);
  lines.forEach((line, i) => {
    const x = PAD + (ctx.measureText(line).actualBoundingBoxLeft > 0 ? ctx.measureText(line).actualBoundingBoxLeft : 0), y = PAD + (i + 0.5) * lineHeight + rise;
    if (font.bold) ctx.strokeText(line, x, y);
    ctx.fillText(line, x, y);
  });
  // Vị trí từng chữ, dùng cho kiểu gõ chữ và karaoke.
  const steps = lines.map(line => { let text = ''; return Array.from(line, letter => measure.measureText(text += letter).width); });
  const letters = steps.reduce((sum, row) => sum + row.length, 0);
  return { canvas, width, height, lineHeight, widths, steps, letters, total: widths.reduce((a, b) => a + b, 0) };
}

/** Chỉ cho hiện phần đầu của câu. typed: nhảy theo từng chữ; không thì chạy đều. */
function reveal(ctx, sprite, x, y, part, typed) {
  ctx.beginPath();
  let left = typed ? Math.round(part * sprite.letters) : part * sprite.total;
  sprite.widths.forEach((width, i) => {
    const row = sprite.steps[i];
    const size = typed ? (left <= 0 ? 0 : left >= row.length ? width + PAD : row[left - 1] + 2) : left >= width ? width + PAD : Math.max(0, left);
    left -= typed ? row.length : width;
    const top = y + i * sprite.lineHeight - (i ? 0 : PAD), bottom = y + (i + 1) * sprite.lineHeight + (i === sprite.widths.length - 1 ? PAD : 0);
    if (size > 0) ctx.rect(x - PAD, top, size + PAD, bottom - top);
  });
  ctx.clip();
}

function shorten(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  const letters = Array.from(text);
  while (letters.length && ctx.measureText(`${letters.join('')}…`).width > width) letters.pop();
  return `${letters.join('').trim()}…`;
}

/**
 * clip: { title, artist, cues, seconds }. options: { text, disc, title }. photo: ảnh vuông nằm trên đĩa.
 * Vòng quay và nốt nhạc được chia vừa khít độ dài đoạn, nên khi video lặp lại không bị giật.
 */
export function createPlayer(clip, options, style, photo) {
  const font = fontById(style.font);
  const named = options.title && clip.title;
  const height = named ? 178 : 144;
  const room = height - 26 - (named ? TITLE + 12 : 0);
  const top = SIDE - BOTTOM - height;
  const turns = Math.max(1, Math.round(clip.seconds * 0.32)) * Math.PI * 2 / clip.seconds;
  const beat = Math.max(1, Math.round(clip.seconds * 0.3)) / clip.seconds;
  const sprites = new Map();
  const spriteOf = cue => {
    if (!sprites.has(cue)) {
      if (sprites.size > 16) sprites.delete(sprites.keys().next().value);
      sprites.set(cue, textSprite(cue, font, style.textColor, room, 1.26));
    }
    return sprites.get(cue);
  };
  const widthOf = (() => { const known = new Map(); return cue => { if (!known.has(cue)) known.set(cue, spriteOf(cue).width); return known.get(cue); }; })();

  let name = null;
  if (named) {
    const measure = canvasOf(1, 1).getContext('2d');
    const face = `600 ${TITLE}px system-ui, -apple-system, sans-serif`;
    measure.font = face;
    const text = shorten(measure, [clip.title, clip.artist].filter(Boolean).join(' · '), 480);
    const width = Math.ceil(measure.measureText(text).width);
    name = canvasOf(width + 8, TITLE + 14);
    const ctx = name.getContext('2d');
    ctx.font = face;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = style.textColor;
    ctx.fillText(text, 4, TITLE / 2 + 7);
  }
  const note = ['♪', '♫'].map(sign => {
    const canvas = canvasOf(64, 64), ctx = canvas.getContext('2d');
    ctx.font = '700 44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#0008';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#fff';
    ctx.fillText(sign, 32, 32);
    return canvas;
  });
  let disc = makeDisc(options.disc, photo);

  function drawDisc(ctx, x, y, time) {
    const half = R + 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.drawImage(disc.under, -half, -half);
    if (disc.bars) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = style.colorB;
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2;
        const level = 0.5 + 0.5 * Math.sin(time * turns * 7 + i * 1.9) * Math.cos(time * turns * 4 + i * 0.8);
        const from = R * 0.72, to = from + 3 + level * R * 0.17;
        ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
        ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      }
      ctx.stroke();
    }
    ctx.rotate(time * turns);
    ctx.drawImage(disc.spin, -half, -half);
    ctx.rotate(-time * turns);
    if (disc.over) ctx.drawImage(disc.over, -half, -half);
    ctx.restore();
  }

  return {
    clip, height: height + 34,
    setPhoto(next) { disc = makeDisc(options.disc, next); },
    /** config: hiệu ứng rơi trong viên chữ (nếu có). */
    draw(ctx, now, config) {
      const time = ((now % clip.seconds) + clip.seconds) % clip.seconds;
      let index = 0;
      while (index + 1 < clip.cues.length && clip.cues[index + 1].start <= time) index++;
      const cue = clip.cues[index], length = cue.end - cue.start;
      const since = time - cue.start, left = cue.end - time;
      const quick = Math.min(0.35, length * 0.25);
      const enter = index === 0 && options.text !== 'type' ? 1 : ease(since / quick), leave = index === clip.cues.length - 1 && left >= 0 ? 1 : ease(left / Math.min(0.28, length * 0.2));

      const wide = Math.max(widthOf(cue), name ? name.width - 8 : 0);
      const before = index ? Math.max(widthOf(clip.cues[index - 1]), name ? name.width - 8 : 0) : wide;
      const textWidth = lerp(before, wide, ease(since / Math.min(0.45, length * 0.4)));
      const width = LEFT + textWidth + RIGHT;
      const x = (SIDE - width + (R - INSET)) / 2;
      const shape = pillPath(x, top, width, height);
      const gradient = ctx.createLinearGradient(x, top, x + width, top + height * 0.35);
      gradient.addColorStop(0, style.colorA);
      gradient.addColorStop(1, style.colorB);
      ctx.save();
      ctx.shadowColor = '#0000005c';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
      ctx.fillStyle = gradient;
      ctx.fill(shape);
      ctx.restore();

      ctx.save();
      ctx.clip(shape);
      if (config?.effect) {
        ctx.save();
        ctx.translate(x, top);
        drawParticles(ctx, width, height, now, config, false, isPale(style));
        ctx.restore();
      }
      if (left > 0) {
        const sprite = spriteOf(cue);
        const textX = x + LEFT, textY = top + 13 + (room - sprite.height) / 2;
        const paint = () => ctx.drawImage(sprite.canvas, textX - PAD, textY - PAD);
        ctx.save();
        ctx.globalAlpha = leave * (options.text === 'type' ? 1 : enter);
        if (cue.rest) {
          ctx.globalAlpha *= 0.65 + 0.35 * Math.sin(now * 5);
          paint();
        } else if (options.text === 'slide') {
          ctx.translate(0, (1 - enter) * 34 - (1 - leave) * 34);
          paint();
        } else if (options.text === 'type') {
          reveal(ctx, sprite, textX, textY, clamp(since / Math.min(length * 0.62, sprite.letters * 0.07)), true);
          paint();
        } else if (options.text === 'karaoke') {
          const shown = ctx.globalAlpha;
          ctx.globalAlpha = shown * 0.42;
          paint();
          ctx.globalAlpha = shown;
          reveal(ctx, sprite, textX, textY, clamp(since / (length * 0.9)), false);
          paint();
        } else paint();
        ctx.restore();
      }
      if (name) {
        ctx.globalAlpha = 0.78;
        ctx.drawImage(name, x + LEFT - 4, top + height - TITLE - 24);
      }
      ctx.restore();

      const centerX = x + INSET, centerY = top + height / 2;
      drawDisc(ctx, centerX, centerY, time);
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const phase = (time * beat + i / 3) % 1;
        const size = 44 + 18 * phase;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.95;
        ctx.save();
        ctx.translate(centerX + (i - 1) * 34 + Math.sin(phase * 5 + i * 2) * 16, centerY - R * 0.75 - phase * 120);
        ctx.rotate(Math.sin(phase * 4 + i) * 0.3);
        ctx.drawImage(note[i % 2], -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.restore();
    },
  };
}
