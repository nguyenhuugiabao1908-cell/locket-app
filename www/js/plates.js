// Tấm Chụp chung: hai ảnh trong khung trơn, dưới mỗi ảnh là tên có trang trí. Khung không vẽ gì thêm, mọi trang trí chỉ nằm ở dải tên.
import { canvasOf } from './media.js';
import { cssFont, fontById } from './fonts.js';
import { inkWidth } from './captext.js';
import { DENSE, PLATES } from './tenmap.js';

export const SIZE = 1080;
/**
 * windows: hai ô ảnh [x, y, rộng, cao];  strips: hai dải tên [giữa, trên, rộng, cao];
 * round: độ bo bốn góc của từng ô (trên trái, trên phải, dưới phải, dưới trái). Góc sát mép tấm ảnh bo nhiều hơn, vì Locket cũng bo góc cả tấm.
 */
export const LAYOUTS = {
  a: { label: 'Hai ảnh dọc', windows: [[30, 30, 499, 860], [551, 30, 499, 860]], strips: [[279.5, 890, 499, 190], [800.5, 890, 499, 190]], round: [[66, 20, 20, 20], [20, 66, 20, 20]] },
  b: { label: 'Hai ảnh ngang', windows: [[30, 26, 1020, 431], [30, 553, 1020, 431]], strips: [[540, 457, 1020, 96], [540, 984, 1020, 96]], round: [[66, 66, 20, 20], [20, 20, 20, 20]] },
};

/** paper: màu khung lúc vừa chọn;  ink: màu tên;  size: cỡ tên so với các phông khác;  airy: phông có dấu cách quá hẹp. */
export const STYLES = [
  { id: 'tim', label: 'Trái tim', paper: '#fff6f8', ink: '#d1497b', font: 'coveo' },
  { id: 'no', label: 'Nơ lụa', paper: '#fffafa', ink: '#b45878', font: 'thuphap', size: 0.86, airy: true },
  { id: 'hoa', label: 'Hoa nhỏ', paper: '#fffdf8', ink: '#5f7f68', font: 'baybuom' },
  { id: 'gau', label: 'Gấu thỏ', paper: '#fff9f1', ink: '#9a6140', font: 'tron' },
  { id: 'meo', label: 'Mèo con', paper: '#fff8ee', ink: '#c9733a', font: 'vuinhon' },
  { id: 'may', label: 'Mây sao', paper: '#f6f4ff', ink: '#7663c4', font: 'netbut' },
  { id: 'dau', label: 'Dâu kem', paper: '#fff4f5', ink: '#d8405f', font: 'keo' },
  { id: 'bien', label: 'Biển', paper: '#f3fbff', ink: '#3d86a8', font: 'viettay' },
  { id: 'noel', label: 'Noel', paper: '#fffaf3', ink: '#b8323f', font: 'codien' },
  { id: 'tet', label: 'Tết', paper: '#fff6ec', ink: '#c8322f', font: 'coveo' },
  { id: 'sinhnhat', label: 'Sinh nhật', paper: '#fffafd', ink: '#c2589a', font: 'tron' },
  { id: 'tron', label: 'Đơn giản', paper: '#ffffff', ink: '#5b4450', font: 'nghieng' },
];
export const styleOf = id => STYLES.find(style => style.id === id) || STYLES[0];
/** Màu khung chọn tay: [mã, màu, tên]. Mã rỗng là theo kiểu. */
export const PAPERS = [['', '', 'Theo kiểu'], ['trang', '#ffffff', 'Trắng'], ['kem', '#fff3e2', 'Kem'], ['hong', '#ffe1ea', 'Hồng'], ['tim', '#e9e2ff', 'Tím'], ['xanh', '#dff1ff', 'Xanh'], ['la', '#e2f5e6', 'Bạc hà'], ['den', '#2a222e', 'Đen']];

let sheet = null, loading = null;
export const platesReady = () => (loading ??= (() => {
  const image = new Image();
  image.src = 'img/ten.webp';
  return image.decode().then(() => { sheet = image; }, () => { loading = null; });
})());
/** Phông của kiểu đang dùng, phải tải xong mới vẽ được tên lên canvas. */
export const plateFont = (style, names) => { const font = fontById(style.font); return font.family ? document.fonts.load(cssFont(font, 60), names.join(' ') || 'a').catch(() => {}) : Promise.resolve(); };

/** Dán một hình trang trí, gốc hình ở (x, y), nhích và thu nhỏ vừa đủ để nằm gọn từ low tới high. */
function stick(ctx, [sx, sy, sw, sh, left, top], x, y, [low, high], flip = false) {
  if (!sheet) return;
  const w = sw / DENSE, h = sh / DENSE, k = Math.min(1, (high - low) / h);
  ctx.save();
  ctx.translate(x, Math.min(Math.max(y, low - top * k), high - (top + h) * k));
  ctx.scale(flip ? -k : k, k);
  ctx.drawImage(sheet, sx, sy, sw, sh, left, top, w, h);
  ctx.restore();
}
/** Cỡ chữ lớn nhất mà tên còn vừa bề ngang room và bề cao tall. */
function sizeFor(ctx, name, font, size, room, tall) {
  for (; size > 24; size -= 2) {
    ctx.font = cssFont(font, size);
    const box = ctx.measureText(name);
    if (inkWidth(ctx, name) <= room && (box.actualBoundingBoxAscent || 0) + (box.actualBoundingBoxDescent || 0) <= tall) break;
  }
  return size;
}
/** Viết tên quanh (x, y) và không để dấu mũ thò lên quá top. Trả về bề ngang thật của chữ. */
function write(ctx, name, font, size, ink, x, y, room, top) {
  ctx.font = cssFont(font, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  const line = Math.max(y + (ctx.measureText('H').actualBoundingBoxAscent + ctx.measureText('x').actualBoundingBoxAscent) / 4, top + (ctx.measureText(name).actualBoundingBoxAscent || 0));
  if (font.bold) { ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineWidth = size * font.scale * font.bold; ctx.strokeText(name, x, line, room); }
  ctx.fillText(name, x, line, room);
  return Math.min(inkWidth(ctx, name), room);
}
const dark = color => parseInt(color.slice(1, 3), 16) * 0.3 + parseInt(color.slice(3, 5), 16) * 0.59 + parseInt(color.slice(5, 7), 16) * 0.11 < 110;
const lighter = color => `#${[1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.35 + 255 * 0.65).toString(16).padStart(2, '0')).join('')}`;

/** Bạn thú bông ngồi giữ chỗ ở ghế i khi chưa có ảnh, vẽ quanh (x, y). */
export function doll(ctx, i, x, y, k = 1) {
  if (!sheet) return;
  const [sx, sy, sw, sh, left, top] = PLATES[['ghe1', 'ghe2'][i]].duoi;
  ctx.drawImage(sheet, sx, sy, sw, sh, x + left * k, y + top * k, sw / DENSE * k, sh / DENSE * k);
}
export const paperOf = (style, paper) => PAPERS.find(([id]) => id && id === paper)?.[1] || style.paper;
/** Đường viền ô ảnh thứ i. */
export function windowPath(layout, i) {
  const { windows: { [i]: [x, y, w, h] }, round: { [i]: [a, b, c, d] } } = LAYOUTS[layout], path = new Path2D();
  path.moveTo(x + a, y);
  path.arcTo(x + w, y, x + w, y + h, b);
  path.arcTo(x + w, y + h, x, y + h, c);
  path.arcTo(x, y + h, x, y, d);
  path.arcTo(x, y, x + w, y, a);
  path.closePath();
  return path;
}

/** Tấm khung có hai ô trong suốt và tên hai người, cỡ 1080. */
export function plateOf({ layout, style: id, paper = '', names }, canvas = canvasOf(SIZE, SIZE)) {
  const ctx = canvas.getContext('2d'), style = styleOf(id), color = paperOf(style, paper), ink = dark(color) ? lighter(style.ink) : style.ink, art = PLATES[style.id];
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const i of [0, 1]) ctx.fill(windowPath(layout, i));
  ctx.restore();
  ctx.imageSmoothingQuality = 'high';
  // Hai tên cùng một cỡ chữ cho cân; tên nào quá dài thì chỉ tên đó nhỏ thêm.
  const tallest = layout === 'a', font = fontById(style.font), wanted = Math.round((tallest ? 62 : 56) * (style.size || 1)), room = tallest ? 465 : 560;
  const words = names.map(name => { const text = String(name || '').trim(); return style.airy ? text.replace(/ /g, '  ') : text; });
  const sizes = words.map(name => (name ? sizeFor(ctx, name, font, wanted, room, tallest ? 86 : 84) : wanted)), shared = Math.max(Math.min(...sizes), Math.round(wanted * 0.74));
  LAYOUTS[layout].strips.forEach(([x, y, , h], i) => {
    const draw = (cy, top) => (words[i] ? write(ctx, words[i], font, Math.min(sizes[i], shared), ink, x, cy, room, top) : 0);
    if (tallest) {
      stick(ctx, art.duoi, x, y + 134, [y + 70, y + h - 5]);
      draw(y + 50, y + 8);
    } else {
      const far = draw(y + h / 2 + 1, y + 6) / 2 + 26, middle = y + h / 2, room = [y + 3, y + h - 4];
      stick(ctx, art.trai, x - far, middle, room);
      stick(ctx, art.phai || art.trai, x + far, middle, room, !art.phai);
    }
  });
  return canvas;
}

/** Thẻ chọn kiểu: tên và hình trang trí của kiểu đó, vẽ vừa canvas. */
export function plateCard(canvas, id, name) {
  const ctx = canvas.getContext('2d'), style = styleOf(id), k = canvas.width / 480, h = canvas.height / k, font = fontById(style.font);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = style.paper;
  ctx.fillRect(0, 0, 480, h);
  ctx.imageSmoothingQuality = 'high';
  stick(ctx, PLATES[style.id].duoi, 240, h * 0.7, [h * 0.42, h - 12]);
  write(ctx, name, font, sizeFor(ctx, name, font, Math.round(82 * (style.size || 1)), 400, 104), style.ink, 240, h * 0.27, 400, 8);
}
