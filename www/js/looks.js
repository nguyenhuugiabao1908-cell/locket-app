// Bộ lọc màu và chỉnh ảnh. Safari không có ctx.filter nên tự tính từng điểm ảnh; lúc đang kéo thì giao diện xin cỡ nhỏ cho mượt.
// Video phải lên màu từng hình một, nên các vòng lặp lớn đều dùng số nguyên (dấu phẩy cố định, 65536 là 1) cho nhanh.
import { canvasOf, cropToCanvas } from './media.js';

/*
 * curve: độ sáng ra tại các mốc 0, ¼, ½, ¾, 1 của kênh đỏ, lục, lam;  sat: độ đậm màu;
 * shade, light: màu cộng vào vùng tối, vùng sáng;  glow: quầng sáng mờ ảo;  smooth: mịn da;  dim: tối góc;  grain: hạt phim;
 * mix: độ đậm lúc vừa chọn, không ghi thì là 80.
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
  { id: 'dentrang', label: 'Đen trắng', mix: 100, curve: [[0.02, 0.235, 0.52, 0.8, 1], [0.02, 0.235, 0.52, 0.8, 1], [0.02, 0.235, 0.52, 0.8, 1]], sat: 0, dim: 0.14, grain: 0.32 },
];
/** [khóa, nhãn, nhỏ nhất, lớn nhất, ban đầu] */
export const TUNES = [['mix', 'Độ đậm bộ lọc', 0, 100, 80], ['light', 'Sáng', -100, 100, 0], ['warm', 'Lạnh – ấm', -100, 100, 0], ['smooth', 'Mịn da', 0, 100, 0]];
export const plain = () => ({ id: '', ...Object.fromEntries(TUNES.map(([key, , , , start]) => [key, start])) });
/** Độ đậm lúc vừa chọn một bộ lọc. Đen trắng thì phải đủ 100 mới hết màu. */
export const mixOf = id => LOOKS.find(look => look.id === id)?.mix ?? TUNES[0][4];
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
const ONE = 65536, HALF = 32768, WEIGHTS = [0.299, 0.587, 0.114];
let made = { key: '', tables: null };
/**
 * Màu ra = own[màu vào] + tail[độ sáng]. own gộp ảnh gốc đã chỉnh sáng, ấm với màu của bộ lọc; tail giữ phần xám và màu cộng theo độ sáng.
 * sums: phần góp vào độ sáng của từng kênh. Độ sáng chia làm 1024 bậc.
 */
function tablesOf(preset, { light, warm }, mix) {
  const key = `${preset.id} ${light} ${warm} ${mix}`;
  if (made.key === key) return made.tables;
  const bright = 2 ** (-0.8 * light / 100), w = warm / 100, sat = preset.sat ?? 1, owns = [], sums = [], tails = [];
  for (let channel = 0; channel < 3; channel++) {
    const own = new Int32Array(256), sum = new Int32Array(256), tail = new Int32Array(1024);
    const pull = [2 ** (-0.2 * w), 2 ** (-0.03 * w), 2 ** (0.26 * w)][channel], gain = channel === 0 ? 1 + 0.08 * Math.min(0, w) : channel === 2 ? 1 - 0.1 * Math.max(0, w) : 1;
    const curve = preset.curve ? curveOf(preset.curve[channel]) : value => value;
    for (let i = 0; i < 256; i++) {
      const base = clip((i / 255) ** (bright * pull) * gain), goal = clip(curve(base));
      own[i] = Math.round(255 * ONE * (base * (1 - mix) + goal * sat * mix));
      sum[i] = Math.round(255 * ONE * goal * WEIGHTS[channel]);
    }
    for (let i = 0; i < 1024; i++) {
      const tone = Math.min(1, (i + 0.5) / 1020);
      tail[i] = Math.round(ONE * mix * (255 * tone * (1 - sat) + (preset.shade?.[channel] || 0) * (1 - tone) ** 2 + (preset.light?.[channel] || 0) * tone ** 2)) + HALF;
    }
    owns.push(own); sums.push(sum); tails.push(tail);
  }
  made = { key, tables: { owns, sums, tails } };
  return made.tables;
}
function paintTone(data, { owns: [ownR, ownG, ownB], sums: [sumR, sumG, sumB], tails: [tailR, tailG, tailB] }) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], tone = (sumR[r] + sumG[g] + sumB[b]) >> 14;
    data[i] = (ownR[r] + tailR[tone]) >> 16;
    data[i + 1] = (ownG[g] + tailG[tone]) >> 16;
    data[i + 2] = (ownB[b] + tailB[tone]) >> 16;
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
/** Phóng một hàng từ few ô lên many điểm: ô bên trái của từng điểm, và phần lệch sang ô bên phải (0..256). */
function spread(many, few) {
  const left = new Int32Array(many), part = new Int32Array(many);
  for (let x = 0; x < many; x++) { const u = Math.max(0, Math.min(few - 1, (x + 0.5) * few / many - 0.5)); left[x] = u; part[x] = Math.round((u - left[x]) * 256); }
  return [left, part];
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
  // Đoạn này để số thực: máy ảo JavaScript của iPhone chạy bản số nguyên chậm hơn hẳn.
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
// Tính thẳng trên điểm ảnh thay vì nhờ canvas trộn màu: trên iPhone nhanh hơn nhiều lần, và máy nào cũng ra đúng một màu.
const HAZE = 90;
/** Ảnh thu còn 90×90, chỉ giữ chỗ sáng rồi làm nhòe: ba bảng đỏ, lục, lam. */
function hazeOf(data, w, h) {
  const maps = [0, 1, 2].map(() => new Float32Array(HAZE * HAZE));
  for (let v = 0, at = 0; v < HAZE; v++) {
    const y0 = Math.floor(v * h / HAZE), y1 = Math.max(y0 + 1, Math.floor((v + 1) * h / HAZE)), dy = Math.max(1, (y1 - y0) >> 2);
    for (let u = 0; u < HAZE; u++, at++) {
      const x0 = Math.floor(u * w / HAZE), x1 = Math.max(x0 + 1, Math.floor((u + 1) * w / HAZE)), dx = Math.max(1, (x1 - x0) >> 2);
      let r = 0, g = 0, b = 0, count = 0;
      for (let y = y0; y < y1; y += dy) for (let x = x0; x < x1; x += dx) { const i = (y * w + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; count++; }
      count *= count * 255; // bình phương độ sáng, nên chỗ sáng mới tỏa
      maps[0][at] = r * r / count; maps[1][at] = g * g / count; maps[2][at] = b * b / count;
    }
  }
  for (const map of maps) for (const r of [3, 3]) average(map, HAZE, HAZE, r);
  return maps;
}
/** Rọi quầng sáng lên ảnh theo kiểu "screen". */
function paintHaze(data, w, h, power) {
  const maps = hazeOf(data, w, h), [left, part] = spread(w, HAZE), rows = maps.map(() => new Int32Array(HAZE + 1)), [rowR, rowG, rowB] = rows, scale = ONE * power / 255;
  for (let y = 0, i = 0; y < h; y++) {
    const v = Math.max(0, Math.min(HAZE - 1, (y + 0.5) * HAZE / h - 0.5)), top = Math.floor(v), low = Math.min(HAZE - 1, top + 1), f = v - top;
    for (let channel = 0; channel < 3; channel++) {
      const row = rows[channel], map = maps[channel];
      for (let u = 0; u < HAZE; u++) row[u] = (map[top * HAZE + u] * (1 - f) + map[low * HAZE + u] * f) * scale;
      row[HAZE] = row[HAZE - 1];
    }
    for (let x = 0; x < w; x++, i += 4) {
      const u = left[x], p = part[x], r = data[i], g = data[i + 1], b = data[i + 2];
      data[i] = r + (((rowR[u] + ((rowR[u + 1] - rowR[u]) * p >> 8)) * (255 - r) + HALF) >> 16);
      data[i + 1] = g + (((rowG[u] + ((rowG[u + 1] - rowG[u]) * p >> 8)) * (255 - g) + HALF) >> 16);
      data[i + 2] = b + (((rowB[u] + ((rowB[u + 1] - rowB[u]) * p >> 8)) * (255 - b) + HALF) >> 16);
    }
  }
}
const fades = new Map();
/** Độ tối của từng điểm, 0 ở giữa tới 255 ở góc. Nhớ vài cỡ hay dùng. */
function fadeOf(w, h) {
  const key = `${w} ${h}`;
  if (!fades.has(key)) {
    if (fades.size > 2) fades.delete(fades.keys().next().value);
    const map = new Uint8Array(w * h);
    for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++, at++) map[at] = 255 * clip((Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2) / w - 0.36) / 0.4) + 0.5;
    fades.set(key, map);
  }
  return fades.get(key);
}
let dust = null;
/** Ô hạt phim lặp lại được, giá trị -256..256, cỡ hạt theo cỡ ảnh. */
function dustOf(w) {
  const side = Math.max(8, Math.round(256 * 1.7 * w / 1080));
  if (dust?.side === side) return dust;
  const raw = new Float32Array(256 * 256), map = new Int16Array(side * side);
  let seed = 7;
  const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < raw.length; i++) raw[i] = next() + next() - 1;
  for (let y = 0, at = 0; y < side; y++) for (let x = 0; x < side; x++, at++) {
    const u = x * 256 / side, v = y * 256 / side, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, c = (a + 1) & 255, low = ((b + 1) & 255) * 256, top = b * 256;
    map[at] = Math.round(256 * ((raw[top + a] * (1 - f) + raw[top + c] * f) * (1 - g) + (raw[low + a] * (1 - f) + raw[low + c] * f) * g));
  }
  return dust = { side, map };
}
/** Tối bốn góc rồi rắc hạt phim (kiểu "soft light"). beat: hình thứ mấy của video; hạt đổi chỗ theo từng hình như phim thật, ảnh thì để 0. */
function paintEdge(data, w, h, dim, grain, beat) {
  const fade = fadeOf(w, h), { side, map } = dustOf(w), deep = Math.round(dim * ONE / 255), [shadeR, shadeG, shadeB] = [24, 12, 26];
  const table = new Int32Array(512); // độ đổi màu khi hạt tối (nửa đầu) và hạt sáng (nửa sau) phủ lên
  for (let i = 0; i < 256; i++) { const c = i / 255; table[i] = c * (1 - c) * 255 * grain * 256; table[256 + i] = ((c <= 0.25 ? ((16 * c - 12) * c + 4) * c : Math.sqrt(c)) - c) * 255 * grain * 256; }
  const slipX = Math.floor((beat * 0.755) % 1 * side), slipY = Math.floor((beat * 0.618) % 1 * side);
  for (let y = 0, i = 0, at = 0; y < h; y++) {
    const line = (y + slipY) % side * side;
    for (let x = 0, t = slipX; x < w; x++, i += 4, at++) {
      const a = fade[at] * deep, k = map[line + t], half = k < 0 ? 0 : 256;
      const r = data[i] + (((shadeR - data[i]) * a + HALF) >> 16), g = data[i + 1] + (((shadeG - data[i + 1]) * a + HALF) >> 16), b = data[i + 2] + (((shadeB - data[i + 2]) * a + HALF) >> 16);
      data[i] = r + ((table[half + r] * k + HALF) >> 16);
      data[i + 1] = g + ((table[half + g] * k + HALF) >> 16);
      data[i + 2] = b + ((table[half + b] * k + HALF) >> 16);
      if (++t === side) t = 0;
    }
  }
}

const WHOLE = { zoom: 1, x: 0.5, y: 0.5 };
/** Lên màu thẳng trên canvas. rough: ảnh thu nhỏ để chọn bộ lọc, bỏ những bước không thấy được ở cỡ đó. beat: hình thứ mấy của video. */
export function develop(canvas, look, rough = false, beat = 0) {
  const { width, height } = canvas, ctx = canvas.getContext('2d');
  const preset = LOOKS.find(entry => entry.id === look.id) || LOOKS[0], mix = preset.id ? look.mix / 100 : 0;
  const image = ctx.getImageData(0, 0, width, height), soft = rough ? 0 : Math.max(look.smooth / 100, (preset.smooth || 0) * mix);
  const glow = (preset.glow || 0) * mix, dim = (preset.dim || 0) * mix, grain = rough ? 0 : (preset.grain || 0) * mix;
  if (soft > 0) smoothSkin(image.data, width, height, soft);
  paintTone(image.data, tablesOf(preset, look, mix));
  if (glow) paintHaze(image.data, width, height, glow);
  if (dim || grain) paintEdge(image.data, width, height, dim, grain, beat);
  ctx.putImageData(image, 0, 0);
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
  const base = booth ? cropToCanvas({ element: media.photos, width: media.width, height: media.height }, WHOLE, side) : cropToCanvas(kind === 'video' ? media : lighter(media), crop, side);
  for (const [id, canvas] of cards) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(base, 0, 0);
    if (id) develop(canvas, { ...plain(), id, mix: mixOf(id) }, true);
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
