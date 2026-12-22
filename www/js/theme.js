// Theme của app: bộ màu có sẵn, hoặc ảnh của người dùng (màu nút lấy từ chính ảnh đó).
import { $, el, toast, setRange } from './ui.js';
import { canvasOf, loadImage } from './media.js';

const PRESETS = [
  ['tim', 'Tím mộng', '#a55cf8', '#ff7ec8', '#17111f'],
  ['dao', 'Hồng đào', '#ff5c8a', '#ffa585', '#1f1017'],
  ['bien', 'Biển đêm', '#4a7dff', '#38cfd9', '#0b1323'],
  ['rung', 'Rừng sớm', '#1fa67a', '#8fd16a', '#0b1712'],
  ['hoang', 'Hoàng hôn', '#f2603f', '#ffb74d', '#1d110d'],
  ['dem', 'Đơn sắc', '#8a90a8', '#dfe3ee', '#0e0e12'],
];
const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; } };
const write = (key, value) => localStorage.setItem(key, value);

const settings = (() => {
  const base = { id: 'tim', blur: 6, dim: 45, colors: null };
  try { return { ...base, ...JSON.parse(read('theme.v1', '{}')) }; } catch (_) { return base; }
})();
let photo = read('theme.photo', null);

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = values => `#${values.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const luminance = values => {
  const [r, g, b] = values.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const hsl = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
};
const hueOf = ([r, g, b]) => {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return 0;
  return (60 * (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
};

/** Màu chữ dễ đọc trên dải màu a → b. */
export const onColor = (a, b) => (luminance(mix(rgb(a), rgb(b), 0.5)) > 0.34 ? '#1c1022' : '#ffffff');

/** Hai màu nổi nhất của ảnh và màu nền tối cùng tông. */
export function colorsOf(source) {
  const canvas = canvasOf(48, 48);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, 48, 48);
  const { data } = ctx.getImageData(0, 0, 48, 48);
  const bins = Array.from({ length: 24 }, () => 0);
  let sum = [0, 0, 0], vivid = 0;
  for (let i = 0; i < data.length; i += 4) {
    const pixel = [data[i], data[i + 1], data[i + 2]];
    sum = sum.map((v, k) => v + pixel[k]);
    const max = Math.max(...pixel), chroma = max - Math.min(...pixel);
    if (max < 45 || chroma < 28) continue;
    const weight = (chroma / 255) ** 1.4 * (max / 255);
    bins[Math.floor(hueOf(pixel) / 15) % 24] += weight;
    vivid += weight;
  }
  const average = sum.map(v => v / (48 * 48));
  const base = hex(mix(average, [10, 7, 16], 0.86));
  if (vivid < 12) return ['#8a90a8', '#dfe3ee', base]; // ảnh gần như đen trắng
  const smooth = bins.map((v, i) => v + 0.5 * (bins[(i + 23) % 24] + bins[(i + 1) % 24]));
  const first = smooth.indexOf(Math.max(...smooth));
  const far = smooth.map((v, i) => { const gap = Math.min((i - first + 24) % 24, (first - i + 24) % 24); return gap >= 2 ? v : 0; });
  const best = Math.max(...far);
  const h1 = first * 15 + 7.5;
  const h2 = best > smooth[first] * 0.22 ? far.indexOf(best) * 15 + 7.5 : h1 + 36;
  return [hex(hsl(h1, 0.78, 0.6)), hex(hsl(h2 % 360, 0.85, 0.7)), base];
}

function apply() {
  const usingPhoto = settings.id === 'photo' && photo;
  const preset = PRESETS.find(p => p[0] === settings.id) || PRESETS[0];
  const [a, b, base] = usingPhoto && settings.colors ? settings.colors : preset.slice(2);
  const root = document.documentElement.style;
  const A = rgb(a), B = rgb(b), G = rgb(base);
  const triplet = values => values.map(Math.round).join(' ');
  root.setProperty('--a', a);
  root.setProperty('--b', b);
  root.setProperty('--a-rgb', triplet(A));
  root.setProperty('--b-rgb', triplet(B));
  root.setProperty('--bg', base);
  root.setProperty('--bg-rgb', triplet(G));
  root.setProperty('--panel-rgb', triplet(mix(G, mix(A, B, 0.3), 0.13)));
  root.setProperty('--muted', hex(mix([200, 192, 212], mix(A, B, 0.5), 0.16)));
  root.setProperty('--on', onColor(a, b));
  $('wallImage').style.backgroundImage = usingPhoto ? `url("${photo}")` : 'none';
  $('wallImage').style.filter = usingPhoto && settings.blur ? `blur(${settings.blur}px)` : 'none';
  $('wall').classList.toggle('photo', Boolean(usingPhoto));
  root.setProperty('--dim', usingPhoto ? settings.dim / 100 : 0);

  $('themePhotoArt').style.backgroundImage = photo ? `url("${photo}")` : 'none';
  $('themePhoto').classList.toggle('has', Boolean(photo));
  $('themePhoto').setAttribute('aria-pressed', String(Boolean(usingPhoto)));
  $('themePhotoLabel').textContent = photo ? 'Ảnh của bạn' : 'Chọn ảnh làm theme';
  $('themePhotoHint').textContent = photo ? (usingPhoto ? 'Đang dùng · màu nút lấy từ ảnh' : 'Chạm để dùng ảnh này') : 'Ảnh làm nền, màu nút tự đổi theo ảnh';
  $('themeChange').hidden = $('themeRemove').hidden = !photo;
  $('themeSliders').hidden = !usingPhoto;
  setRange($('themeBlur'), settings.blur);
  setRange($('themeDim'), settings.dim);
  for (const button of $('themePresets').children) button.setAttribute('aria-pressed', String(!usingPhoto && button.dataset.theme === preset[0]));
}

function save() {
  try { write('theme.v1', JSON.stringify(settings)); } catch (_) { toast('Máy hết chỗ nên chưa lưu được theme.'); }
}

export async function usePhoto(file) {
  const media = await loadImage(file);
  // Đủ nét cho màn hình iPhone mà vẫn nhẹ để lưu trên máy.
  const scale = Math.min(1, 1400 / Math.max(media.width, media.height));
  const canvas = canvasOf(Math.round(media.width * scale), Math.round(media.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(media.element, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/jpeg', 0.8);
  const colors = colorsOf(canvas);
  write('theme.photo', data); // hết chỗ thì báo lỗi trước khi đổi giao diện
  photo = data;
  Object.assign(settings, { id: 'photo', colors });
  save();
  apply();
}

export function initTheme() {
  $('themePresets').append(...PRESETS.map(([id, name, a, b, base]) => {
    const swatch = el('i');
    swatch.style.background = `radial-gradient(circle at 30% 25%,${b},transparent 60%),radial-gradient(circle at 75% 80%,${a},transparent 65%),${base}`;
    const button = el('button', { type: 'button', onclick: () => { settings.id = id; save(); apply(); } }, swatch, el('small', { textContent: name }));
    button.dataset.theme = id;
    return button;
  }));
  $('themePhoto').onclick = () => {
    if (!photo) return $('themeInput').click();
    settings.id = 'photo';
    save();
    apply();
  };
  $('themeChange').onclick = () => $('themeInput').click();
  $('themeRemove').onclick = () => {
    photo = null;
    try { localStorage.removeItem('theme.photo'); } catch (_) { /* không sao */ }
    if (settings.id === 'photo') settings.id = 'tim';
    settings.colors = null;
    save();
    apply();
  };
  $('themeInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    $('themePhoto').classList.add('loading');
    try { await usePhoto(file); } catch (error) {
      toast(error?.name === 'QuotaExceededError' ? 'Máy hết chỗ nên chưa lưu được ảnh theme.' : error.message || 'Chưa dùng được ảnh này.');
    }
    $('themePhoto').classList.remove('loading');
  };
  $('themeBlur').oninput = () => { settings.blur = Number($('themeBlur').value); apply(); };
  $('themeDim').oninput = () => { settings.dim = Number($('themeDim').value); apply(); };
  $('themeBlur').onchange = $('themeDim').onchange = save;
  apply();
}
