// Nền caption chuyển động: mưa, tuyết, nắng (chuyển từ caption_motion.js của bản web).
import { canvasOf } from './media.js';
import { cssFont, fontById } from './fonts.js';

export const EFFECTS = [
  ['', 'Tắt'], ['rain', 'Mưa rơi'], ['snow', 'Tuyết rơi'], ['sun', 'Nắng rơi'],
  ['lixi', 'Lì xì'], ['tet', 'Ngày Tết'], ['mai', 'Hoa mai'], ['dao', 'Hoa đào'], ['thong', 'Cây thông'], ['noel', 'Giáng sinh'],
  ['tim', 'Tim rơi'], ['sao', 'Sao rơi'], ['dau', 'Dâu tây'], ['cung', 'Thú cưng'], ['long', 'Khủng long'],
];
/** Hiệu ứng rơi bằng nhãn dán: tên -> các hình trong img/nd. */
const PACKS = {
  lixi: ['lixi'], tet: ['lixi', 'mai', 'vang', 'dao', 'chung'], mai: ['mai'], dao: ['dao'], thong: ['thong'],
  noel: ['noel', 'thong', 'qua', 'tuanloc', 'keo', 'gung'], tim: ['tim'], sao: ['sao'], dau: ['dau'],
  cung: ['meo', 'chan', 'shiba', 'xuong'], long: ['long', 'trung'],
};
export const SLIDERS = [
  ['speed', 'Tốc độ', 50, 200, 100], ['density', 'Mật độ', 8, 56, 26], ['size', 'Kích thước', 50, 200, 100],
  ['opacity', 'Độ trong suốt', 10, 100, 62], ['light', 'Độ sáng', 30, 100, 90],
];
export const defaults = () => ({ effect: '', area: 'caption', ...Object.fromEntries(SLIDERS.map(s => [s[0], s[4]])) });
export const SIDE = 1080;
export const FPS = 30;
export const SECONDS = 5;

const rates = { rain: 1.35, snow: 0.29, sun: 0.42, ...Object.fromEntries(Object.keys(PACKS).map(name => [name, 0.3])) };
const random = seed => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
const particles = Array.from({ length: 56 }, (_, i) => ({
  x: random(i * 4 + 1), phase: random(i * 4 + 2), size: 0.45 + random(i * 4 + 3) * 0.85, speed: 0.55 + random(i * 4 + 4) * 0.9,
}));

// Rải đều, không dồn cụm: dùng cho nhãn dán và khi rơi trên cả ảnh.
const even = particles.map((p, i) => ({ ...p, x: (i * 0.618034 + 0.09 + p.x * 0.05) % 1, phase: (i * 0.754878 + p.phase * 0.06) % 1, speed: 0.8 + p.speed * 0.25 }));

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

/* Nhãn dán được tải một lần; chưa tải xong thì tạm thời không vẽ. */
const stickers = new Map();
function sticker(name) {
  if (!stickers.has(name)) {
    const entry = { image: null, ready: null };
    const image = new Image();
    image.src = `img/nd/${name}.webp`;
    entry.ready = image.decode().then(() => { entry.image = image; }, () => { stickers.delete(name); });
    stickers.set(name, entry);
  }
  return stickers.get(name);
}

/** Chờ phông và nhãn dán sẵn sàng, để hình đầu tiên đã đúng. */
export function ready(style, config, clip) {
  const font = fontById(style.font);
  return Promise.all([
    font.family ? document.fonts.load(cssFont(font, FONT), [style.caption, ...(clip?.cues || []).map(cue => cue.text)].join(' ') || 'a').catch(() => {}) : null,
    ...(PACKS[config?.effect] || []).map(name => sticker(name).ready),
  ]);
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

/** full: rơi trên cả ảnh thay vì trong viên caption. */
export function drawParticles(ctx, width, height, time, config, full = false) {
  if (!rates[config.effect]) return;
  const pack = PACKS[config.effect];
  const rain = config.effect === 'rain';
  const speed = config.speed / 100, scale = config.size / 100, opacity = config.opacity / 100, light = config.light / 100;
  const fall = time * speed * rates[config.effect] * (full ? 0.5 : 1);
  const unit = full ? (rain ? 150 : 250) : Math.max(4, Math.min(height, width * 0.3));
  const image = rain || pack ? null : sprite(config.effect, light);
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
    const p = pack || full ? even[i] : particles[i];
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
    } else if (pack) {
      const picture = sticker(pack[i % pack.length]).image;
      if (!picture) continue;
      const side = unit * (0.27 + p.size * 0.16) * scale;
      ctx.globalAlpha = Math.min(1, opacity * 1.65);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(time * speed * 1.7 + i * 2.1) * 0.42); // đung đưa khi rơi, không xoay ngược đầu
      ctx.drawImage(picture, -side / 2, -side / 2, side, side);
      ctx.restore();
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

export function wrap(ctx, text, maxWidth) {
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

export function pillPath(x, y, width, height) {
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

/** Bề rộng nét thật: phông bay bướm có nét thò ra ngoài bề rộng chữ. */
export function inkWidth(ctx, line) {
  const box = ctx.measureText(line);
  return Math.max(box.width, (box.actualBoundingBoxLeft || 0) + (box.actualBoundingBoxRight || 0));
}

/**
 * Viên caption vẽ sẵn thành hai lớp (nền và chữ), hạt chuyển động nằm giữa.
 * Khung xem trước và video gửi đi dùng chung hàm này nên luôn giống nhau.
 * lift: nâng viên lên để chừa chỗ cho đĩa nhạc bên dưới.
 */
export function createPill({ caption, icon, colorA, colorB, textColor, font: fontId }, lift = 0) {
  if (!caption.trim()) return null;
  const font = fontById(fontId);
  const fontOf = size => cssFont(font, size);
  const text = [icon.trim(), caption.trim()].filter(Boolean).join(' ');
  const measure = canvasOf(1, 1).getContext('2d');
  let size = FONT, lines;
  for (;; size -= 4) {
    measure.font = fontOf(size);
    lines = wrap(measure, text, SIDE * 0.8);
    if (lines.length <= 4 || size - 4 < MIN_FONT) break;
  }
  const lineHeight = Math.round(size * 1.4);
  const width = Math.min(SIDE - 60, Math.ceil(Math.max(...lines.map(line => inkWidth(measure, line))) + size * 2.3));
  const height = lines.length * lineHeight + Math.round(size * 1.26);
  const left = Math.round((SIDE - width) / 2);
  const top = SIDE - height - 80 - lift;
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
  // Mỗi phông có chân chữ cao thấp khác nhau, nên canh giữa theo chiều cao chữ hoa và chữ thường thật.
  const rise = font.family ? (ctx.measureText('H').actualBoundingBoxAscent + ctx.measureText('x').actualBoundingBoxAscent) / 4 : 0;
  ctx.textBaseline = font.family ? 'alphabetic' : 'middle';
  ctx.fillStyle = textColor;
  ctx.shadowColor = '#211328aa';
  ctx.shadowBlur = 3;
  const first = (height - lines.length * lineHeight) / 2;
  if (font.bold) {
    ctx.strokeStyle = textColor;
    ctx.lineWidth = size * font.scale * font.bold;
    ctx.lineJoin = 'round';
    lines.forEach((line, i) => ctx.strokeText(line, width / 2, first + (i + 0.5) * lineHeight + rise));
  }
  lines.forEach((line, i) => ctx.fillText(line, width / 2, first + (i + 0.5) * lineHeight + rise));

  // Quầng sau chữ, để nhãn dán bay qua vẫn đọc được. Chữ tối thì quầng sáng và ngược lại.
  let halo = null;
  const makeHalo = () => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(textColor.slice(i, i + 2), 16));
    halo = canvasOf(width, height);
    const glow = halo.getContext('2d');
    glow.shadowColor = r * 0.3 + g * 0.59 + b * 0.11 > 130 ? 'rgba(40,14,52,.85)' : 'rgba(255,255,255,.9)';
    for (const blur of [14, 6]) { glow.shadowBlur = blur; glow.drawImage(front, 0, 0); }
    return halo;
  };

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
      target.drawImage(PACKS[config?.effect] ? halo || makeHalo() : front, left, top);
    },
  };
}

/** Vẽ hiệu ứng và viên caption lên khung 1080. Cả ảnh: hạt rơi trước ảnh, caption nằm trên cùng cho dễ đọc. */
export function paintOverlay(ctx, pill, time, config, player = null) {
  const full = config?.effect && config.area === 'full';
  if (full) drawParticles(ctx, SIDE, SIDE, time, config, true);
  player?.draw(ctx, time, full ? null : config);
  pill?.draw(ctx, time, full ? null : config);
}

/** Độ mịn và cỡ khung theo độ dài: đoạn dài thì giảm nhẹ để tạo nhanh và vẫn nhẹ dưới 6 MB. */
export function plan(seconds) {
  return { side: seconds > 30 ? 720 : SIDE, fps: Math.round(Math.min(FPS, Math.max(20, 1200 / seconds))) };
}

/** Ảnh nền + viên caption + đĩa nhạc: { canvas, draw(time) }. Dùng cho xem trước khi đăng và cho video. */
export function compose(background, style, config, player = null, side = SIDE) {
  const canvas = canvasOf(side, side);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.scale(side / SIDE, side / SIDE);
  ctx.imageSmoothingQuality = 'high';
  const pill = createPill(style, player?.height);
  const draw = time => {
    ctx.drawImage(background, 0, 0, SIDE, SIDE);
    paintOverlay(ctx, pill, time, config, player);
  };
  draw(0);
  return { canvas, draw };
}
