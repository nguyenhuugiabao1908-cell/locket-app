// Đo và vẽ chữ caption: dùng chung cho viên caption thường và các khung có hình.
import { canvasOf } from './media.js';
import { cssFont, fontById } from './fonts.js';

/* Cỡ chữ trên khung 1080px, bằng cỡ bản web dùng khi ghép video. */
export const FONT = 44;
export const MIN_FONT = 28;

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

/** Bề rộng nét thật: phông bay bướm có nét thò ra ngoài bề rộng chữ. */
export function inkWidth(ctx, line) {
  const box = ctx.measureText(line);
  return Math.max(box.width, (box.actualBoundingBoxLeft || 0) + (box.actualBoundingBoxRight || 0));
}

/** Đường bao hình chữ nhật bo góc. */
export function roundPath(x, y, width, height, radius) {
  const r = Math.min(height / 2, width / 2, radius);
  const path = new Path2D();
  path.moveTo(x + r, y);
  path.arcTo(x + width, y, x + width, y + height, r);
  path.arcTo(x + width, y + height, x, y + height, r);
  path.arcTo(x, y + height, x, y, r);
  path.arcTo(x, y, x + width, y, r);
  path.closePath();
  return path;
}
export const pillPath = (x, y, width, height) => roundPath(x, y, width, height, 76);

/**
 * Xếp caption vào bề rộng cho phép; quá số dòng thì thu nhỏ chữ dần.
 * Trả về { size, lines, lineHeight, width, height, paint(ctx, giữa, trên) }, hoặc null khi không có chữ.
 */
export function fitText({ caption, icon, textColor, font: fontId }, { width: room, lines: most = 4, size: from = FONT, gap = 1.4, least = MIN_FONT, even = false }) {
  if (!caption.trim()) return null;
  const font = fontById(fontId);
  const text = [icon.trim(), caption.trim()].filter(Boolean).join(' ');
  const measure = canvasOf(1, 1).getContext('2d');
  let size = from, lines;
  for (;; size -= 4) {
    measure.font = cssFont(font, size);
    lines = wrap(measure, text, room);
    if (lines.length <= most || size - 4 < least) break;
  }
  if (even && lines.length > 1) { // chia chữ đều các dòng, để dòng cuối không lẻ loi một từ
    let low = room / 2, high = room;
    while (high - low > 6) { const middle = (low + high) / 2, tried = wrap(measure, text, middle); if (tried.length <= lines.length) { high = middle; lines = tried; } else low = middle; }
  }
  const lineHeight = Math.round(size * gap);
  return {
    size, lines, lineHeight, width: Math.ceil(Math.max(...lines.map(line => inkWidth(measure, line)))), height: lines.length * lineHeight,
    /** shadow: [màu, độ nhòe, lệch xuống] của bóng chữ. */
    paint(ctx, center, top, shadow = ['#211328aa', 3, 0]) {
      ctx.save();
      ctx.font = cssFont(font, size);
      ctx.textAlign = 'center';
      // Mỗi phông có chân chữ cao thấp khác nhau, nên canh giữa theo chiều cao chữ hoa và chữ thường thật.
      const rise = font.family ? (ctx.measureText('H').actualBoundingBoxAscent + ctx.measureText('x').actualBoundingBoxAscent) / 4 : 0;
      ctx.textBaseline = font.family ? 'alphabetic' : 'middle';
      ctx.fillStyle = textColor;
      [ctx.shadowColor, ctx.shadowBlur, ctx.shadowOffsetY] = shadow;
      if (font.bold) {
        ctx.strokeStyle = textColor;
        ctx.lineWidth = size * font.scale * font.bold;
        ctx.lineJoin = 'round';
        lines.forEach((line, i) => ctx.strokeText(line, center, top + (i + 0.5) * lineHeight + rise));
      }
      lines.forEach((line, i) => ctx.fillText(line, center, top + (i + 0.5) * lineHeight + rise));
      ctx.restore();
    },
  };
}
