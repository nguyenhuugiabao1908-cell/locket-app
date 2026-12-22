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

/* Bông tuyết và mặt trời được vẽ sẵn một lần rồi xoay, thu phóng khi rơi. */
const SPRITE = 160;
const sprites = new Map();

function snowflake(ctx, light) {
  const arms = (width, color) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const at = (r, side = 0) => [Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side];
      ctx.moveTo(0, 0);
      ctx.lineTo(...at(66));
      for (const [r, reach] of [[28, 15], [46, 17]]) {
        ctx.moveTo(...at(r + reach * 0.8, reach));
        ctx.lineTo(...at(r));
        ctx.lineTo(...at(r + reach * 0.8, -reach));
      }
    }
    ctx.stroke();
  };
  arms(17, `hsla(212, 95%, ${18 + light * 24}%, .55)`); // viền sậm để nổi trên nền sáng
  arms(9.5, `hsl(196, 100%, ${38 + light * 36}%)`);
}

function sun(ctx, light) {
  const glow = ctx.createRadialGradient(0, 0, 24, 0, 0, 78);
  glow.addColorStop(0, `hsla(46, 100%, ${40 + light * 24}%, .34)`);
  glow.addColorStop(1, 'hsla(46, 100%, 60%, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-80, -80, 160, 160);
  ctx.fillStyle = `hsl(42, 100%, ${30 + light * 25}%)`;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(42, -13);
    ctx.lineTo(i % 2 ? 66 : 76, 0);
    ctx.lineTo(42, 13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const face = ctx.createRadialGradient(-10, -12, 3, 0, 0, 35);
  face.addColorStop(0, `hsl(54, 100%, ${50 + light * 32}%)`);
  face.addColorStop(1, `hsl(45, 100%, ${32 + light * 24}%)`);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
}

function sprite(effect, light) {
  const key = `${effect}-${Math.round(light * 20)}`;
  if (!sprites.has(key)) {
    if (sprites.size > 40) sprites.clear();
    const canvas = canvasOf(SPRITE, SPRITE);
    const ctx = canvas.getContext('2d');
    ctx.translate(SPRITE / 2, SPRITE / 2);
    (effect === 'snow' ? snowflake : sun)(ctx, light);
    sprites.set(key, canvas);
  }
  return sprites.get(key);
}

export function drawParticles(ctx, width, height, time, config) {
  if (!rates[config.effect]) return;
  const rain = config.effect === 'rain';
  const speed = config.speed / 100, scale = config.size / 100, opacity = config.opacity / 100, light = config.light / 100;
  const fall = time * speed * rates[config.effect];
  const unit = Math.max(4, Math.min(height, width * 0.3));
  const image = rain ? null : sprite(config.effect, light);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (config.effect === 'sun') {
    // Nắng hắt từ góc trên bên trái, sáng tối nhẹ theo nhịp.
    const warm = ctx.createRadialGradient(0, 0, 0, 0, 0, width * 0.6);
    warm.addColorStop(0, `hsla(48, 100%, ${40 + light * 30}%, ${opacity * (0.7 + 0.12 * Math.sin(time * 1.6))})`);
    warm.addColorStop(1, 'hsla(44, 100%, 60%, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (let i = 0; i < config.density; i++) {
    const p = particles[i];
    const phase = p.phase + fall * p.speed;
    const y = (phase % 1) * (height + 2 * unit) - unit;
    const x = p.x * width + (rain ? -y * 0.16 : Math.sin(phase * 4 + i) * unit * 0.24);
    if (rain) {
      const radius = unit * p.size * scale * 0.053;
      ctx.globalAlpha = opacity * (0.3 + p.size * 0.25);
      ctx.strokeStyle = `hsl(199, 85%, ${45 + light * 48}%)`;
      ctx.lineWidth = Math.max(0.65, radius * 0.7);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - radius, y + radius * 4.4);
      ctx.stroke();
    } else {
      const side = unit * (0.13 + p.size * 0.2) * scale * (config.effect === 'sun' ? 1.34 : 1);
      ctx.globalAlpha = Math.min(1, opacity * (1.05 + p.size * 0.35));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.phase * 6 + time * speed * (i % 2 ? 0.7 : -0.5));
      ctx.drawImage(image, -side / 2, -side / 2, side, side);
      ctx.restore();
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

/* Cỡ chữ trên khung 1080px, bằng cỡ bản web dùng khi ghép video. */
const FONT = 44;
const MIN_FONT = 28;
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
