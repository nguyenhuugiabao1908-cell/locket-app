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

/** Trả về { canvas, draw(time) } để ghi từng khung hình của video 5 giây. */
export function compose(background, { caption, icon, colorA, colorB, textColor }, config) {
  const canvas = canvasOf(SIDE, SIDE);
  const base = canvasOf(SIDE, SIDE);
  const paint = base.getContext('2d');
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(background, 0, 0, SIDE, SIDE);
  const ctx = canvas.getContext('2d');
  const text = [icon.trim(), caption.trim()].filter(Boolean).join(' ');
  const font = '700 43px system-ui, "Apple Color Emoji", sans-serif';
  const lineHeight = 54;
  ctx.font = font;
  const lines = wrap(ctx, text, SIDE * 0.8);
  const width = Math.ceil(Math.max(...lines.map(line => ctx.measureText(line).width)) + 72);
  const height = lines.length * lineHeight + 32;
  const left = Math.round((SIDE - width) / 2);
  const top = SIDE - height - 60;
  const path = new Path2D();
  const r = Math.min(height / 2, 50);
  path.moveTo(left + r, top);
  path.arcTo(left + width, top, left + width, top + height, r);
  path.arcTo(left + width, top + height, left, top + height, r);
  path.arcTo(left, top + height, left, top, r);
  path.arcTo(left, top, left + width, top, r);
  path.closePath();
  const gradient = paint.createLinearGradient(left, top, left + width, top + height * 0.35);
  gradient.addColorStop(0, colorA);
  gradient.addColorStop(1, colorB);
  paint.fillStyle = gradient;
  paint.fill(path);
  const draw = time => {
    ctx.drawImage(base, 0, 0);
    ctx.save();
    ctx.clip(path);
    ctx.translate(left, top);
    drawParticles(ctx, width, height, time, config);
    ctx.restore();
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.shadowColor = '#211328aa';
    ctx.shadowBlur = 3;
    lines.forEach((line, i) => ctx.fillText(line, SIDE / 2, top + 16 + (i + 0.5) * lineHeight));
    ctx.restore();
  };
  return { canvas, draw };
}
