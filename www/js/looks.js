// Bộ lọc màu và chỉnh ảnh. Safari không có ctx.filter nên tự tính từng điểm ảnh; lúc đang kéo thì giao diện xin cỡ nhỏ cho mượt.
import { canvasOf, cropToCanvas } from './media.js';

/*
 * curve: độ sáng ra tại các mốc 0, ¼, ½, ¾, 1 của kênh đỏ, lục, lam;  sat: độ đậm màu;
 * shade, light: màu cộng vào vùng tối, vùng sáng;  glow: quầng sáng mờ ảo;  smooth: mịn da;  dim: tối góc;  grain: hạt phim.
 */
export const LOOKS = [
  { id: '', label: 'Gốc' },
  { id: 'min', label: 'Sáng mịn', curve: [[0.02, 0.31, 0.585, 0.82, 1], [0.015, 0.3, 0.57, 0.805, 1], [0.02, 0.3, 0.57, 0.805, 1]], sat: 1.03, light: [3, 0, 1], smooth: 0.65 },
  { id: 'hong', label: 'Hồng phấn', curve: [[0.05, 0.325, 0.6, 0.83, 1], [0.03, 0.27, 0.53, 0.775, 0.985], [0.05, 0.3, 0.565, 0.8, 0.99]], sat: 1, shade: [9, 0, 7], light: [6, -3, 2], glow: 0.12 },
  { id: 'trong', label: 'Trong trẻo', curve: [[0.015, 0.265, 0.555, 0.82, 1], [0.02, 0.28, 0.57, 0.825, 1], [0.035, 0.305, 0.595, 0.84, 1]], sat: 1.12, glow: 0.1 },
  { id: 'am', label: 'Ấm áp', curve: [[0.02, 0.29, 0.565, 0.81, 1], [0.01, 0.265, 0.53, 0.775, 0.985], [0.01, 0.225, 0.46, 0.7, 0.92]], sat: 1.06, light: [8, 3, -6] },
  { id: 'film', label: 'Film', curve: [[0.07, 0.26, 0.53, 0.78, 0.965], [0.075, 0.265, 0.52, 0.765, 0.955], [0.1, 0.265, 0.49, 0.715, 0.9]], sat: 0.86, shade: [-6, 3, 8], light: [7, 3, -8], dim: 0.18, grain: 0.45 },
  { id: 'hoanghon', label: 'Hoàng hôn', curve: [[0.03, 0.285, 0.57, 0.82, 1], [0.015, 0.24, 0.49, 0.745, 0.965], [0.06, 0.265, 0.49, 0.715, 0.925]], sat: 1.08, shade: [13, -3, 20], light: [10, 0, -10] },
  { id: 'mo', label: 'Mơ màng', curve: [[0.06, 0.29, 0.54, 0.77, 0.97], [0.05, 0.265, 0.51, 0.75, 0.96], [0.09, 0.315, 0.565, 0.79, 0.985]], sat: 0.98, shade: [6, 1, 13], glow: 0.42 },
  { id: 'matcha', label: 'Matcha', curve: [[0.05, 0.26, 0.515, 0.765, 0.975], [0.055, 0.285, 0.545, 0.79, 0.985], [0.055, 0.25, 0.485, 0.73, 0.93]], sat: 0.9, shade: [-6, 7, -1], light: [4, 4, -8] },
  { id: 'bien', label: 'Biển xanh', curve: [[0.01, 0.22, 0.48, 0.75, 0.985], [0.02, 0.26, 0.53, 0.785, 0.995], [0.05, 0.31, 0.595, 0.835, 1]], sat: 1.08, shade: [-8, 2, 12] },
  { id: 'caphe', label: 'Cà phê', curve: [[0.07, 0.29, 0.54, 0.775, 0.97], [0.05, 0.255, 0.49, 0.72, 0.925], [0.045, 0.225, 0.435, 0.65, 0.85]], sat: 0.62, shade: [10, 3, -4], light: [5, 2, -6], dim: 0.16, grain: 0.25 },
  { id: 'dentrang', label: 'Đen trắng', curve: [[0.02, 0.235, 0.52, 0.8, 1], [0.02, 0.235, 0.52, 0.8, 1], [0.02, 0.235, 0.52, 0.8, 1]], sat: 0, dim: 0.14, grain: 0.32 },
];
/** [khóa, nhãn, nhỏ nhất, lớn nhất, ban đầu] */
export const TUNES = [['mix', 'Độ đậm bộ lọc', 0, 100, 80], ['light', 'Sáng', -100, 100, 0], ['warm', 'Lạnh – ấm', -100, 100, 0], ['smooth', 'Mịn da', 0, 100, 0]];
export const plain = () => ({ id: '', ...Object.fromEntries(TUNES.map(([key, , , , start]) => [key, start])) });
/** Ảnh có đang được lên màu hay chỉnh gì không. */
export const isOn = look => Boolean(look && ((look.id && look.mix) || look.light || look.warm || look.smooth));

/* ---------- Bảng màu ---------- */
/** Đường cong mượt qua năm mốc, không vọt quá mốc hai bên. */
function curveOf(points) {
  const slope = i => points[i + 1] - points[i], bend = points.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === points.length - 1) return slope(i - 1);
    const a = slope(i - 1), b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return value => {
    const at = Math.min(points.length - 2, Math.floor(value * (points.length - 1))), u = value * (points.length - 1) - at, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * points[at] + (u3 - 2 * u2 + u) * bend[at] + (3 * u2 - 2 * u3) * points[at + 1] + (u3 - u2) * bend[at + 1];
  };
}
const clip = value => Math.max(0, Math.min(1, value));
let made = { key: '', tables: null };
/** base: ảnh gốc sau khi chỉnh sáng và ấm; goal: thêm màu của bộ lọc; add: màu cộng theo độ sáng. */
function tablesOf(preset, { light, warm }) {
  const key = `${preset.id} ${light} ${warm}`;
  if (made.key === key) return made.tables;
  const bright = 2 ** (-0.8 * light / 100), w = warm / 100, bases = [], goals = [], adds = [];
  for (let channel = 0; channel < 3; channel++) {
    const base = new Float32Array(256), goal = new Float32Array(256), add = new Float32Array(256);
    const pull = [2 ** (-0.2 * w), 2 ** (-0.03 * w), 2 ** (0.26 * w)][channel], gain = channel === 0 ? 1 + 0.08 * Math.min(0, w) : channel === 2 ? 1 - 0.1 * Math.max(0, w) : 1;
    const curve = preset.curve ? curveOf(preset.curve[channel]) : value => value;
    for (let i = 0; i < 256; i++) {
      const value = clip((i / 255) ** (bright * pull) * gain), tone = i / 255;
      base[i] = value * 255;
      goal[i] = clip(curve(value)) * 255;
      add[i] = (preset.shade?.[channel] || 0) * (1 - tone) ** 2 + (preset.light?.[channel] || 0) * tone ** 2;
    }
    bases.push(base); goals.push(goal); adds.push(add);
  }
  made = { key, tables: { bases, goals, adds } };
  return made.tables;
}
function paintTone(data, { bases: [r1, g1, b1], goals: [r2, g2, b2], adds: [r3, g3, b3] }, mix, sat) {
  const rest = 1 - mix;
  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
    if (!mix) { data[i] = r1[r0]; data[i + 1] = g1[g0]; data[i + 2] = b1[b0]; continue; }
    const r = r2[r0], g = g2[g0], b = b2[b0], y = r * 0.299 + g * 0.587 + b * 0.114, q = y | 0;
    data[i] = r1[r0] * rest + (y + (r - y) * sat + r3[q]) * mix;
    data[i + 1] = g1[g0] * rest + (y + (g - y) * sat + g3[q]) * mix;
    data[i + 2] = b1[b0] * rest + (y + (b - y) * sat + b3[q]) * mix;
  }
}

/* ---------- Mịn da ---------- */
/** Trung bình trong ô vuông bán kính r, ngang rồi dọc. */
function average(map, w, h, r) {
  const line = new Float32Array(Math.max(w, h));
  const run = (start, step, length) => {
    let sum = 0, count = 0;
    for (let i = 0; i < Math.min(r, length); i++) { sum += map[start + i * step]; count++; }
    for (let i = 0; i < length; i++) {
      if (i + r < length) { sum += map[start + (i + r) * step]; count++; }
      if (i - r > 0) { sum -= map[start + (i - r - 1) * step]; count--; }
      line[i] = sum / count;
    }
    for (let i = 0; i < length; i++) map[start + i * step] = line[i];
  };
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  for (let x = 0; x < w; x++) run(x, w, h);
  return map;
}
const ramp = (value, from, to) => clip((value - from) / (to - from));
/** Màu càng giống da thì càng gần 1. */
function skin(r, g, b) {
  const top = Math.max(r, 1), rg = (r - g) / top, rb = (r - b) / top;
  return ramp(rg, 0.02, 0.09) * (1 - ramp(rg, 0.4, 0.54)) * ramp(rb, 0.06, 0.17) * (1 - ramp(rb, 0.7, 0.86)) * ramp(r, 45, 90);
}
/**
 * Làm mịn mà vẫn giữ nét mắt, môi, tóc (bộ lọc dẫn hướng, tính ở cỡ nhỏ rồi phóng lên).
 * Chỉ đổi độ sáng nên màu da giữ nguyên; chỗ không phải da thì gần như không đụng tới.
 */
function smoothSkin(data, w, h, power) {
  const s = Math.max(1, Math.round(Math.min(w, h) / 270)), sw = Math.ceil(w / s), sh = Math.ceil(h / s), n = sw * sh;
  const y1 = new Float32Array(n), y2 = new Float32Array(n), face = new Float32Array(n), half = s >> 1;
  for (let v = 0, at = 0; v < sh; v++) for (let u = 0; u < sw; u++, at++) {
    let r = 0, g = 0, b = 0;
    for (const dy of [0, half]) for (const dx of [0, half]) { const i = (Math.min(h - 1, v * s + dy) * w + Math.min(w - 1, u * s + dx)) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; }
    const y = (r * 0.299 + g * 0.587 + b * 0.114) / 1020;
    y1[at] = y; y2[at] = y * y; face[at] = skin(r / 4, g / 4, b / 4);
  }
  const r = Math.max(2, Math.round(4 * 270 / Math.min(sw, sh) > 6 ? 2 : 4)), even = 0.0016 + 0.0044 * power;
  average(y1, sw, sh, r); average(y2, sw, sh, r); average(face, sw, sh, 2);
  for (let i = 0; i < n; i++) { const mean = y1[i], spread = Math.max(0, y2[i] - mean * mean), a = spread / (spread + even); y2[i] = mean * (1 - a); y1[i] = a; }
  average(y1, sw, sh, r); average(y2, sw, sh, r);
  for (let i = 0; i < n; i++) { const k = (0.12 + 0.88 * face[i]) * power * 0.92; y1[i] = (y1[i] - 1) * k; y2[i] *= k * 255; } // gộp sẵn: thêm = y1 × độ sáng + y2
  const left = new Int32Array(w), part = new Float32Array(w), rowA = new Float32Array(sw + 1), rowB = new Float32Array(sw + 1);
  for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(sw - 1, (x + 0.5) / s - 0.5)); left[x] = u; part[x] = u - left[x]; }
  for (let y = 0, i = 0; y < h; y++) {
    const v = Math.max(0, Math.min(sh - 1, (y + 0.5) / s - 0.5)), top = Math.floor(v), low = Math.min(sh - 1, top + 1), f = v - top;
    for (let u = 0; u < sw; u++) { rowA[u] = y1[top * sw + u] * (1 - f) + y1[low * sw + u] * f; rowB[u] = y2[top * sw + u] * (1 - f) + y2[low * sw + u] * f; }
    rowA[sw] = rowA[sw - 1]; rowB[sw] = rowB[sw - 1];
    for (let x = 0; x < w; x++, i += 4) {
      const u = left[x], p = part[x], more = (rowA[u] + (rowA[u + 1] - rowA[u]) * p) * (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) + rowB[u] + (rowB[u + 1] - rowB[u]) * p;
      data[i] += more; data[i + 1] += more; data[i + 2] += more;
    }
  }
}

/* ---------- Quầng sáng, tối góc, hạt phim ---------- */
const HAZE = 90;
let haze = null, dust = null;
function paintHaze(ctx, canvas, power) {
  haze ??= canvasOf(HAZE, HAZE);
  const small = haze.getContext('2d', { willReadFrequently: true });
  small.imageSmoothingQuality = 'high';
  small.drawImage(canvas, 0, 0, HAZE, HAZE);
  const image = small.getImageData(0, 0, HAZE, HAZE), { data } = image;
  for (let channel = 0; channel < 3; channel++) {
    const map = new Float32Array(HAZE * HAZE);
    for (let i = 0; i < map.length; i++) { const value = data[i * 4 + channel]; map[i] = value * value / 255; } // chỗ sáng mới tỏa
    for (const r of [3, 3]) average(map, HAZE, HAZE, r);
    for (let i = 0; i < map.length; i++) data[i * 4 + channel] = map[i];
  }
  small.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = power;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(haze, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}
function paintCorners(ctx, w, h, power) {
  const shade = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.76);
  shade.addColorStop(0, 'rgba(24,12,26,0)');
  shade.addColorStop(1, `rgba(24,12,26,${power})`);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}
function paintGrain(ctx, w, h, power) {
  if (!dust) {
    dust = canvasOf(256, 256);
    const paint = dust.getContext('2d'), image = paint.createImageData(256, 256);
    let seed = 7;
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < image.data.length; i += 4) { image.data[i] = image.data[i + 1] = image.data[i + 2] = 128 + (next() + next() - 1) * 127; image.data[i + 3] = 255; }
    paint.putImageData(image, 0, 0);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = power;
  const side = 256 * 1.7 * w / 1080;
  for (let y = 0; y < h; y += side) for (let x = 0; x < w; x += side) ctx.drawImage(dust, x, y, side, side);
  ctx.restore();
}

const WHOLE = { zoom: 1, x: 0.5, y: 0.5 };
/** Lên màu thẳng trên canvas. rough: ảnh thu nhỏ để chọn bộ lọc, bỏ những bước không thấy được ở cỡ đó. */
export function develop(canvas, look, rough = false) {
  const { width, height } = canvas, ctx = canvas.getContext('2d');
  const preset = LOOKS.find(entry => entry.id === look.id) || LOOKS[0], mix = preset.id ? look.mix / 100 : 0;
  const image = ctx.getImageData(0, 0, width, height), soft = rough ? 0 : Math.max(look.smooth / 100, (preset.smooth || 0) * mix);
  if (soft > 0) smoothSkin(image.data, width, height, soft);
  paintTone(image.data, tablesOf(preset, look), mix, preset.sat ?? 1);
  ctx.putImageData(image, 0, 0);
  if (preset.glow && mix) paintHaze(ctx, canvas, preset.glow * mix);
  if (preset.dim && mix) paintCorners(ctx, width, height, preset.dim * mix);
  if (preset.grain && mix && !rough) paintGrain(ctx, width, height, preset.grain * mix);
  return canvas;
}

/** Bản thu nhỏ của ảnh, để lúc đang kéo khỏi đọc lại tấm ảnh gốc cả chục triệu điểm ảnh. */
function lighter(media) {
  const long = Math.max(media.width, media.height), k = 1400 / long;
  if (long <= 1600) return media;
  if (!media.small) {
    const element = canvasOf(Math.round(media.width * k), Math.round(media.height * k)), ctx = element.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(media.element, 0, 0, element.width, element.height);
    media.small = { element, width: element.width, height: element.height };
  }
  return media.small;
}
/** Vẽ ảnh của bài qua từng bộ lọc lên các thẻ chọn. cards: [[mã bộ lọc, canvas vuông]]. */
export function sampleLooks({ kind, media, crop }, cards) {
  const side = cards[0][1].width, booth = kind === 'booth' && media.photos;
  const base = booth ? cropToCanvas({ element: media.photos, width: media.width, height: media.height }, WHOLE, side) : cropToCanvas(lighter(media), crop, side);
  for (const [id, canvas] of cards) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(base, 0, 0);
    if (id) develop(canvas, { ...plain(), id }, true);
    if (booth) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(media.cover, 0, 0, side, side); }
  }
  base.width = base.height = 0;
}

/**
 * Ảnh của bài, cắt vuông cỡ edge và đã lên màu. PhotoBooth chỉ lên màu phần ảnh, khung mẫu giữ nguyên màu.
 * canvas: dùng lại canvas cũ, vì Safari giới hạn tổng bộ nhớ canvas. quick: đang kéo, lấy từ bản thu nhỏ cho nhanh.
 */
export function photoOf({ kind, media, crop, look }, edge, canvas = null, quick = false) {
  if (kind !== 'booth') {
    const photo = cropToCanvas(quick ? lighter(media) : media, crop, edge, canvas, isOn(look));
    return isOn(look) ? develop(photo, look) : photo;
  }
  if (!isOn(look) || !media.photos) return media.element;
  const photo = cropToCanvas({ element: media.photos, width: media.width, height: media.height }, WHOLE, edge || media.width, canvas, true);
  develop(photo, look).getContext('2d').drawImage(media.cover, 0, 0, photo.width, photo.height);
  return photo;
}
