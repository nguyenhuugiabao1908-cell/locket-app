// Nền caption chuyển động: mưa, tuyết, nắng (chuyển từ caption_motion.js của bản web).
import { canvasOf } from './media.js';

export const EFFECTS = [['', 'Tắt'], ['rain', 'Mưa rơi'], ['snow', 'Tuyết rơi'], ['sun', 'Nắng rơi']];
export const SLIDERS = [
  ['speed', 'Tốc độ', 50, 200, 100], ['density', 'Mật độ', 8, 56, 26], ['size', 'Kích thước', 50, 200, 100],
  ['opacity', 'Độ trong suốt', 10, 100, 62], ['light', 'Độ sáng', 30, 100, 90],
];
export const defaults = () => ({ effect: '', ...Object.fromEntries(SLIDERS.map(s => [s[0], s[4]])) });
export const SIDE = 1080;
export const FPS = 30;
export const SECONDS = 5;

const rates = { rain: 1.35, snow: 0.29, sun: 0.42 };
const random = seed => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
const particles = Array.from({ length: 56 }, (_, i) => ({
  x: random(i * 4 + 1), phase: random(i * 4 + 2), size: 0.45 + random(i * 4 + 3) * 0.85, speed: 0.55 + random(i * 4 + 4) * 0.9,
}));

export function drawParticles(ctx, width, height, time, config) {
  if (!rates[config.effect]) return;
  const rain = config.effect === 'rain';
  const sun = config.effect === 'sun';
  const speed = config.speed / 100, scale = config.size / 100, opacity = config.opacity / 100, light = config.light / 100;
  const fall = time * speed * rates[config.effect];
  const unit = Math.max(4, Math.min(height, width * 0.3));
  ctx.save();
  for (let i = 0; i < config.density; i++) {
    const p = particles[i];
    const phase = p.phase + fall * p.speed;
    const y = (phase % 1) * (height + 2 * unit) - unit;
    const x = p.x * width + (rain ? -y * 0.16 : Math.sin(phase * 4 + i) * unit * 0.24);
    const radius = unit * p.size * scale * 0.053;
    ctx.globalAlpha = opacity * (0.3 + p.size * 0.25);
    ctx.fillStyle = `hsl(199, 85%, ${45 + light * 48}%)`;
    if (rain) {
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = Math.max(0.65, radius * 0.7);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - radius, y + radius * 4.4);
      ctx.stroke();
    } else {
      if (sun) {
        ctx.beginPath();
        ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
        ctx.globalAlpha *= 0.26;
        ctx.fill();
        ctx.globalAlpha = opacity * (0.18 + 0.31 * (1 + Math.sin(i + time * 2)) / 2);
      }
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function wrap(ctx, text, maxWidth) {
  return text.split('\n').flatMap(paragraph => {
    const lines = [];
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const character of Array.from(word)) {
        if (line && ctx.measureText(line + character).width > maxWidth) { lines.push(line); line = ''; }
        line += character;
      }
    }
    return [...lines, line];
  });
}

/* Tỉ lệ viên caption lấy theo khung xem trước của bản web (chữ 16–18px trên khung 313–379px). */
const FONT = 54;
const MIN_FONT = 32;
const fontOf = size => `700 ${size}px system-ui, -apple-system, "Apple Color Emoji", sans-serif`;

function pillPath(x, y, width, height) {
  const r = Math.min(height / 2, 76);
  const path = new Path2D();
  path.moveTo(x + r, y);
  path.arcTo(x + width, y, x + width, y + height, r);
  path.arcTo(x + width, y + height, x, y + height, r);
  path.arcTo(x, y + height, x, y, r);
  path.arcTo(x, y, x + width, y, r);
  path.closePath();
  return path;
}

/**
 * Viên caption vẽ sẵn thành hai lớp (nền và chữ), hạt chuyển động nằm giữa.
 * Khung xem trước và video gửi đi dùng chung hàm này nên luôn giống nhau.
 */
export function createPill({ caption, icon, colorA, colorB, textColor }) {
  if (!caption.trim()) return null;
  const text = [icon.trim(), caption.trim()].filter(Boolean).join(' ');
  const measure = canvasOf(1, 1).getContext('2d');
  let size = FONT, lines;
  for (;; size -= 4) {
    measure.font = fontOf(size);
    lines = wrap(measure, text, SIDE * 0.8);
    if (lines.length <= 4 || size - 4 < MIN_FONT) break;
  }
  const lineHeight = Math.round(size * 1.4);
  const width = Math.min(SIDE - 60, Math.ceil(Math.max(...lines.map(line => measure.measureText(line).width)) + size * 2.3));
  const height = lines.length * lineHeight + Math.round(size * 1.26);
  const left = Math.round((SIDE - width) / 2);
  const top = SIDE - height - 80;
  const margin = 80; // chừa chỗ cho bóng đổ

  const back = canvasOf(width + margin * 2, height + margin * 2);
  let ctx = back.getContext('2d');
  const shape = pillPath(margin, margin, width, height);
  const gradient = ctx.createLinearGradient(margin, margin, margin + width, margin + height * 0.35);
  gradient.addColorStop(0, colorA);
  gradient.addColorStop(1, colorB);
  ctx.save();
  ctx.shadowColor = '#0000005c';
  ctx.shadowBlur = 56;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = gradient;
  ctx.fill(shape);
  ctx.restore();
  ctx.fillStyle = gradient;
  ctx.fill(shape);

  const front = canvasOf(width, height);
  ctx = front.getContext('2d');
  ctx.font = fontOf(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.shadowColor = '#211328aa';
  ctx.shadowBlur = 3;
  const first = (height - lines.length * lineHeight) / 2;
  lines.forEach((line, i) => ctx.fillText(line, width / 2, first + (i + 0.5) * lineHeight));

  const clip = pillPath(left, top, width, height);
  return {
    left, top, width, height,
    area: [left - margin, top - margin, width + margin * 2, height + margin * 2],
    draw(target, time, config) {
      target.drawImage(back, left - margin, top - margin);
      if (config?.effect) {
        target.save();
        target.clip(clip);
        target.translate(left, top);
        drawParticles(target, width, height, time, config);
        target.restore();
      }
      target.drawImage(front, left, top);
    },
  };
}

/** Ảnh nền + viên caption: { canvas, draw(time) }. Dùng cho xem trước khi đăng và cho video 5 giây. */
export function compose(background, style, config) {
  const canvas = canvasOf(SIDE, SIDE);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const pill = createPill(style);
  const draw = time => {
    ctx.drawImage(background, 0, 0, SIDE, SIDE);
    pill?.draw(ctx, time, config);
  };
  draw(0);
  return { canvas, draw };
}
