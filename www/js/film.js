// Phim "Nhìn lại": xếp ảnh thành cảnh, rồi vẽ hình ở bất kỳ giây nào. Xem thử và video làm ra dùng chung một hàm vẽ nên luôn giống nhau.
// Mọi số đo tính theo khung 1080.
import { canvasOf } from './media.js';
import { cssFont, fontById } from './fonts.js';
import { fitText, inkWidth, roundPath } from './captext.js';
import { stamp } from './stick.js';

export const SIDE = 1080;
export const MOST = 40;            // số ảnh nhiều nhất trong một phim
const LONGEST = 58;                // Locket nhận video tới 60 giây
const HAND = 0.5;                  // thời gian hai cảnh gối lên nhau

/** paper: hai màu nền;  ink: màu chữ;  accent: màu nhãn;  bar: màu cột, không ghi thì như accent;  stamps: hình trang trí (www/js/stickmap.js);  night: nền tối. */
export const THEMES = [
  { id: 'kem', label: 'Kem hồng', paper: ['#fff6f8', '#ffd9e5'], ink: '#c2477a', accent: '#ff8fb4', font: 'keo', stamps: ['tim', 'no', 'hong', 'tulip', 'buom'] },
  { id: 'dem', label: 'Đêm sao', paper: ['#2b2459', '#6a53ab'], ink: '#fff0c4', accent: '#ffd07a', bar: '#a48de6', font: 'tron', stamps: ['trang', 'hanhtinh', 'laplanh', 'meodem', 'cu'], night: true },
  { id: 'lehoi', label: 'Lễ hội', paper: ['#fff5ec', '#ffd2c8'], ink: '#c23a4a', accent: '#ef6a7c', font: 'coveo', stamps: ['thong', 'qua', 'ly', 'phao', 'chuong'] },
  { id: 'tet', label: 'Tết', paper: ['#fff3da', '#ffcda8'], ink: '#c7303f', accent: '#f0a23a', font: 'coveo', stamps: ['lixi', 'dao', 'longden', 'de', 'mai'] },
  { id: 'troi', label: 'Trời xanh', paper: ['#eaf6ff', '#b9dcff'], ink: '#356fb5', accent: '#6bb0f3', font: 'vuinhon', stamps: ['may', 'cauvong', 'cavoi', 'khinhkhicau', 'nang'] },
  { id: 'trasua', label: 'Trà sữa', paper: ['#fdf4e8', '#ebd3b8'], ink: '#8a5436', accent: '#d79a6a', font: 'viettay', stamps: ['gau', 'trasua', 'banhkem', 'cuc', 'shiba'] },
  { id: 'matcha', label: 'Matcha', paper: ['#f2f9e8', '#c9e4bb'], ink: '#4a7a48', accent: '#86bf78', font: 'netbut', stamps: ['ech', 'coboncanh', 'cuc', 'vit', 'tulip2'] },
  { id: 'phim', label: 'Phim cũ', paper: ['#f6f0e4', '#d9cbb4'], ink: '#5a4636', accent: '#a98a62', font: 'codien', stamps: ['huongduong', 'bohoa', 'vo', 'cu', 'saobien'] },
];
export const themeOf = id => THEMES.find(theme => theme.id === id) || THEMES[0];
/** Tải phông và hình của một kiểu, để hình đầu tiên đã đúng. */
export const themeReady = (theme, words) => Promise.all([document.fonts.load(cssFont(fontById(theme.font), 90), words).catch(() => {}), document.fonts.load(cssFont(fontById('tron'), 44), words).catch(() => {}), ...theme.stamps.map(name => stamp(name).ready)]);

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const part = (t, from, long) => clamp((t - from) / long);
const soft = t => 1 - (1 - t) ** 3;
const both = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const bounce = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2);
const tint = (hex, alpha) => `${hex}${Math.round(clamp(alpha) * 255).toString(16).padStart(2, '0')}`;
const HEART = new Path2D('M0 44C-62 6-54-42-23-42-9-42-3-32 0-24 3-32 9-42 23-42 54-42 62 6 0 44Z');
/** Trái tim ghép bằng ảnh ở cảnh cuối: hàng nào có mấy ô. */
const MOSAIC = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'].flatMap((row, y) => [...row].flatMap((mark, x) => (mark === 'X' ? [[x - 3, y - 2.2]] : [])));

/* ---------- Xếp cảnh ---------- */
const LONG = { single: 1.75, pair: 2.3, strip: 2.9, grid: 2.6 }, NEED = { single: 1, pair: 2, strip: 3, grid: 4 };
const CROWDS = ['grid', 'pair', 'strip'];
/** Ảnh cùng tháng thì mới nằm chung một cảnh. Cảnh nhiều ảnh và cảnh một ảnh xen nhau cho đỡ đều đều. */
function plan(shots) {
  const scenes = [];
  let turn = 0, i = 0;
  while (i < shots.length) {
    const left = shots.slice(i).findIndex(shot => shot.group !== shots[i].group), count = left < 0 ? shots.length - i : left;
    let kind = 'single';
    if (scenes.length && scenes.at(-1).kind === 'single') { // vừa có cảnh một ảnh: tới lượt cảnh nhiều ảnh, nếu tháng này đủ
      const at = [0, 1, 2].find(step => NEED[CROWDS[(turn + step) % 3]] <= count);
      if (at !== undefined) { kind = CROWDS[(turn + at) % 3]; turn += at + 1; }
    }
    scenes.push({ kind, shots: shots.slice(i, i += NEED[kind]), long: LONG[kind] });
  }
  return scenes;
}
const INTRO = 3.1, FACTS = 4.8, END = 4.2;
const REST = { intro: 1.35, single: 0.52, pair: 0.95, grid: 0.92, strip: 0.52, facts: 2.8, end: 2.2 }; // vào cảnh bao lâu thì mọi thứ đứng yên
/** Cảnh ảnh và hệ số kéo dài hay rút ngắn, để cả phim không quá trần. */
function timing(shots, facts, pace) {
  const scenes = plan(shots), sum = scenes.reduce((all, { long }) => all + long, 0), rest = INTRO + (facts ? FACTS : 0) + END;
  return { scenes, k: Math.min(pace, (LONGEST - rest) / sum), sum, rest };
}
/** Phim dài bao nhiêu giây, tính trước khi tải ảnh. shots chỉ cần có group. */
export const lengthOf = (shots, facts, pace = 1) => { const { k, sum, rest } = timing(shots, facts, pace); return sum * k + rest; };

/* ---------- Vẽ ---------- */
/** shots: [{ image, thumb, group, day, month, caption }], thumb là ảnh nhỏ cho cảnh cuối;  title: [dòng nhỏ, chữ to];  name: tên người;  facts: số liệu hoặc null;  goodbye: câu cuối;  lively: ảnh phóng nhẹ và hình đung đưa;  pace: 1 là vừa, nhỏ hơn thì ảnh qua nhanh hơn. */
export function createFilm({ shots, theme, title, name, facts, goodbye, lively = true, captions = true, pace = 1 }) {
  const { scenes, k } = timing(shots, facts, pace);
  for (const scene of scenes) scene.long *= k;
  const line = [{ kind: 'intro', long: INTRO }, ...scenes, ...(facts ? [{ kind: 'facts', long: FACTS }] : []), { kind: 'end', long: END }];
  let clock = 0, singles = 0;
  for (const scene of line) {
    scene.from = clock;
    clock += scene.long;
    scene.enter = scene.kind === 'single' ? ['rise', 'heart', 'side', 'fade'][singles++ % 4] : 'parts';
    scene.corner = singles % 4;
  }
  const seconds = clock, display = fontById(theme.font), plain = fontById('tron'), art = theme.stamps.map(stamp);
  const made = new Map(), keep = (key, make) => { if (!made.has(key)) made.set(key, make()); return made.get(key); };

  /* Nền: hai màu chuyển, vài quầng sáng và chấm nhỏ. Vẽ một lần. */
  const wall = canvasOf(SIDE, SIDE);
  {
    const ctx = wall.getContext('2d', { alpha: false }), tone = ctx.createLinearGradient(0, 0, SIDE * 0.35, SIDE);
    tone.addColorStop(0, theme.paper[0]);
    tone.addColorStop(1, theme.paper[1]);
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, SIDE, SIDE);
    for (const [x, y, r, color, alpha] of [[120, 160, 420, '#ffffff', theme.night ? 0.12 : 0.6], [980, 300, 380, theme.accent, theme.night ? 0.2 : 0.22], [860, 980, 460, '#ffffff', theme.night ? 0.1 : 0.42], [60, 900, 360, theme.accent, 0.18]]) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, tint(color, alpha));
      glow.addColorStop(1, tint(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, SIDE, SIDE);
    }
    ctx.fillStyle = tint(theme.night ? '#ffffff' : theme.accent, theme.night ? 0.34 : 0.22);
    for (let i = 0; i < 80; i++) { const x = (i * 0.618034 % 1) * SIDE, y = (i * 0.754878 % 1) * SIDE; ctx.beginPath(); ctx.arc(x, y, theme.night ? 1.6 + i % 3 * 1.2 : 5 + i % 3 * 2, 0, 7); ctx.fill(); }
  }

  /** Bóng mờ dưới tấm ảnh, vẽ sẵn cho từng cỡ. */
  const shade = (w, h, r) => keep(`shade ${w} ${h} ${r}`, () => {
    const room = 70, canvas = canvasOf(w + room * 2, h + room * 2), ctx = canvas.getContext('2d');
    ctx.shadowColor = theme.night ? '#0a0524a6' : '#5a2b4a59';
    ctx.shadowBlur = 44;
    ctx.shadowOffsetY = 16;
    const path = roundPath(room, room, w, h, r);
    ctx.fill(path);
    ctx.shadowColor = 'transparent';
    ctx.globalCompositeOperation = 'destination-out'; // chỉ giữ phần bóng tỏa ra ngoài
    ctx.fill(path);
    return canvas;
  });
  /** Ảnh cắt vừa ô, góc bo tròn, tâm ở gốc. rim: viền trắng;  foot: phần giấy trắng phía dưới của tấm polaroid;  zoom: phóng ảnh trong ô. */
  function card(ctx, shot, x, y, w, h, { r = 56, rim = 0, foot = 0, tilt = 0, size = 1, zoom = 1, note = '' } = {}) {
    const { image } = shot, whole = w + rim * 2, tall = h + rim * 2 + foot, width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(size, size);
    ctx.drawImage(shade(whole, tall, r + rim * 0.6), -whole / 2 - 70, -tall / 2 - 70);
    if (rim) { ctx.fillStyle = '#ffffff'; ctx.fill(roundPath(-whole / 2, -tall / 2, whole, tall, r + rim * 0.6)); }
    if (note) write(ctx, label(note, display, 46, theme.night ? '#5b4a94' : theme.ink), 0, -tall / 2 + rim + h + (rim + foot) / 2 - 1);
    ctx.clip(roundPath(-w / 2, -tall / 2 + rim, w, h, r));
    const s = Math.max(w / width, h / height) * zoom;
    ctx.drawImage(image, -width * s / 2, -tall / 2 + rim + h / 2 - height * s / 2, width * s, height * s);
    ctx.restore();
  }
  /** Một dòng chữ vẽ sẵn, tâm ở giữa. like: các chữ cái vẽ rời thì đo theo cả cụm, để cùng một chân chữ. */
  const label = (text, font, size, color, room = 940, like = text) => keep(`label ${text} ${font.id} ${size} ${color}`, () => {
    const probe = canvasOf(1, 1).getContext('2d');
    probe.textAlign = 'center';
    let fit = size;
    for (; fit > 20; fit -= 2) { probe.font = cssFont(font, fit); if (inkWidth(probe, text) <= room) break; }
    const box = probe.measureText(text), line = probe.measureText(like), w = Math.ceil(inkWidth(probe, text) + 24), up = Math.ceil((line.actualBoundingBoxAscent || fit) + 12), h = up + Math.ceil((line.actualBoundingBoxDescent || fit * 0.3) + 12), canvas = canvasOf(w, h), ctx = canvas.getContext('2d');
    ctx.font = cssFont(font, fit);
    ctx.textAlign = 'center';
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    const middle = w / 2 + ((box.actualBoundingBoxLeft || 0) - (box.actualBoundingBoxRight || 0)) / 2;
    if (font.bold) { ctx.lineWidth = fit * font.scale * font.bold; ctx.strokeText(text, middle, up); }
    ctx.fillText(text, middle, up);
    return { canvas, w, h };
  });
  const write = (ctx, words, x, y, size = 1, alpha = 1) => { if (alpha <= 0 || size <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(size, size); ctx.drawImage(words.canvas, -words.w / 2, -words.h / 2); ctx.restore(); };
  /** Hình trang trí thứ i của kiểu. */
  function deco(ctx, i, x, y, wide, t, { from = 0, tilt = 0 } = {}) {
    const { image, w, h } = art[i % art.length], size = bounce(part(t, from, 0.55)), s = wide / Math.max(w, h) * size;
    if (!image || size <= 0) return;
    ctx.save();
    ctx.translate(x, y + (lively ? Math.sin(t * 2.1 + i * 1.7) * 7 : 0));
    ctx.rotate(tilt + (lively ? Math.sin(t * 1.6 + i) * 0.06 : 0));
    ctx.drawImage(image, -w * s / 2, -h * s / 2, w * s, h * s);
    ctx.restore();
  }
  /** Nhãn ngày nằm trên góc ảnh. */
  function chip(ctx, text, x, y, size) {
    const words = label(text, plain, 42, theme.night ? '#4a3a86' : theme.ink), w = words.w + 34, h = 78;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = '#fffffff0';
    ctx.fill(roundPath(0, 0, w, h, 39));
    ctx.drawImage(words.canvas, 17, h / 2 - words.h / 2);
    ctx.restore();
  }
  const note = text => keep(`note ${text}`, () => {
    const words = fitText({ caption: text, icon: '', textColor: '#ffffff', font: '' }, { width: 720, lines: 2, size: 42, least: 30, even: true });
    if (!words) return null;
    const w = words.width + 76, h = words.height + 34, canvas = canvasOf(w, h), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d1228a6';
    ctx.fill(roundPath(0, 0, w, h, 44));
    words.paint(ctx, w / 2, 17);
    return { canvas, w, h };
  });

  /* Từng cảnh. t: số giây từ đầu cảnh. */
  const draws = {
    intro(ctx, t) {
      const picks = [shots[0], shots[shots.length >> 1], shots.at(-1)];
      [[290, 742, -0.17, 0.2], [790, 742, 0.16, 0.34], [540, 716, -0.02, 0.5]].forEach(([x, y, tilt, from], i) => {
        const go = part(t, from, 0.8), up = bounce(go);
        if (go > 0) card(ctx, picks[i], x, y + (1 - up) * 760, 372, 372, { r: 22, rim: 20, foot: 52, tilt: tilt * (0.3 + 0.7 * up) });
      });
      write(ctx, label(title[0], display, 86, theme.ink), 540, 116, 1, soft(part(t, 0.1, 0.5)));
      const big = [...title[1]].map(letter => label(letter, display, title[1].length > 6 ? 150 : 236, theme.ink, 940, title[1])), gap = title[1].length > 6 ? -14 : -8, wide = big.reduce((sum, { w }) => sum + w + gap, -gap);
      let x = 540 - wide / 2;
      const fit = Math.min(1, 940 / wide);
      ctx.save();
      ctx.translate(540, 296);
      ctx.scale(fit, fit);
      ctx.translate(-540, -296);
      big.forEach((words, i) => { write(ctx, words, x + words.w / 2, 296, bounce(part(t, 0.35 + i * 0.08, 0.6))); x += words.w + gap; });
      ctx.restore();
      deco(ctx, 0, 122, 170, 176, t, { from: 0.8, tilt: -0.2 });
      deco(ctx, 1, 962, 178, 186, t, { from: 0.95, tilt: 0.18 });
      deco(ctx, 2, 104, 948, 170, t, { from: 1.1, tilt: -0.1 });
      deco(ctx, 3, 984, 946, 176, t, { from: 1.25, tilt: 0.12 });
      if (name) {
        const words = label(name, display, 58, '#ffffff', 460), size = bounce(part(t, 1.15, 0.5));
        ctx.save();
        ctx.translate(540, 1004);
        ctx.scale(size, size);
        ctx.fillStyle = theme.night ? '#8f74d8' : theme.accent;
        ctx.fill(roundPath(-words.w / 2 - 28, -44, words.w + 56, 88, 44));
        ctx.drawImage(words.canvas, -words.w / 2, -words.h / 2);
        ctx.restore();
      }
    },
    single(ctx, t, { shots: [shot], long, corner }) {
      card(ctx, shot, 540, 540, 996, 996, { r: 92, zoom: lively ? 1.0 + 0.055 * clamp(t / (long + HAND)) : 1 });
      if (shot.day) chip(ctx, shot.day, 82, 82, bounce(part(t, 0.32, 0.45)));
      const words = captions && shot.caption && note(shot.caption), show = soft(part(t, 0.38, 0.4));
      if (words) { ctx.save(); ctx.globalAlpha *= show; ctx.drawImage(words.canvas, 540 - words.w / 2, 990 - words.h + (1 - show) * 26); ctx.restore(); }
      else deco(ctx, corner + 1, corner % 2 ? 150 : 936, 936, 178, t, { from: 0.45, tilt: corner % 2 ? -0.16 : 0.16 });
    },
    pair(ctx, t, { shots: two }) {
      [[334, 356, -0.085, 0], [748, 724, 0.07, 0.3]].forEach(([x, y, tilt, from], i) => {
        const go = part(t, from, 0.62), up = bounce(go);
        if (go > 0) card(ctx, two[i], x + (1 - up) * (i ? 620 : -620), y + (1 - up) * 180, 548, 548, { r: 20, rim: 24, foot: 70, tilt: tilt + (1 - up) * (i ? 0.4 : -0.4), note: two[i].day });
      });
      deco(ctx, 1, 904, 176, 216, t, { from: 0.7, tilt: 0.14 });
      deco(ctx, 4, 176, 916, 206, t, { from: 0.8, tilt: -0.14 });
    },
    grid(ctx, t, { shots: four }) {
      four.forEach((shot, i) => { const size = bounce(part(t, i * 0.13, 0.5)); if (size > 0) card(ctx, shot, i % 2 ? 791 : 289, i > 1 ? 791 : 289, 482, 482, { r: 60, size, zoom: lively ? 1 + 0.035 * clamp(t / 3) : 1 }); });
      if (!four[0].month) return;
      const words = label(four[0].month, plain, 46, '#ffffff'), size = bounce(part(t, 0.62, 0.5));
      ctx.save();
      ctx.translate(540, 540);
      ctx.scale(size, size);
      ctx.fillStyle = theme.night ? '#8f74d8' : theme.accent;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 12;
      const badge = roundPath(-words.w / 2 - 30, -52, words.w + 60, 104, 52);
      ctx.stroke(badge);
      ctx.fill(badge);
      ctx.drawImage(words.canvas, -words.w / 2, -words.h / 2);
      ctx.restore();
    },
    strip(ctx, t, { shots: three, long }) {
      const go = both(part(t, 0.25, long - 0.3)), enter = soft(part(t, 0, 0.5)), pitch = 640, x0 = 330 - go * 860;
      ctx.save();
      ctx.translate(540, 540 + (1 - enter) * 900);
      ctx.rotate(-0.055);
      ctx.translate(-540, -540);
      ctx.fillStyle = theme.night ? '#171038' : '#ffffff';
      ctx.fillRect(-80, 176, 1240, 728);
      ctx.fillStyle = tint(theme.night ? '#ffd98a' : theme.accent, 0.62);
      for (let i = -1; i < 17; i++) for (const y of [196, 850]) ctx.fill(roundPath(i * 76 + (x0 * 1.0 % 76) - 10, y, 40, 34, 10));
      three.forEach((shot, i) => {
        const x = x0 + i * pitch;
        if (x < -360 || x > 1440) return;
        ctx.save();
        ctx.clip(roundPath(x - 300, 250, 600, 580, 26));
        const { image } = shot, width = image.naturalWidth || image.width, height = image.naturalHeight || image.height, s = Math.max(600 / width, 580 / height);
        ctx.drawImage(image, x - width * s / 2, 540 - height * s / 2, width * s, height * s);
        ctx.restore();
        if (shot.day) chip(ctx, shot.day, x - 276, 274, 0.82);
      });
      ctx.restore();
      deco(ctx, 0, 150, 108, 170, t, { from: 0.5, tilt: -0.12 });
      deco(ctx, 2, 940, 966, 176, t, { from: 0.62, tilt: 0.12 });
    },
    facts(ctx, t) {
      const paper = roundPath(56, 56, 968, 968, 90), enter = soft(part(t, 0, 0.5));
      ctx.save();
      ctx.globalAlpha *= enter;
      ctx.translate(0, (1 - enter) * 120);
      ctx.drawImage(shade(968, 968, 90), 56 - 70, 56 - 70);
      ctx.fillStyle = theme.night ? '#372c6bf5' : '#fffffff2';
      ctx.fill(paper);
      const digits = [...String(Math.round(facts.total * soft(part(t, 0.3, 1.3))))].map(digit => label(digit, display, 210, theme.ink, 940, '0123456789')), whole = digits.reduce((sum, { w }) => sum + w - 10, 10);
      digits.reduce((x, words) => { write(ctx, words, x + words.w / 2, 188); return x + words.w - 10; }, 540 - whole / 2);
      write(ctx, label(facts.unit, plain, 48, theme.night ? '#d9cdf7' : theme.ink), 540, 322, 1, soft(part(t, 0.5, 0.4)));
      const top = Math.max(1, ...facts.bars), n = facts.bars.length, room = 800 / n, wide = Math.min(46, room * 0.68);
      facts.bars.forEach((value, i) => {
        const x = 140 + room * (i + 0.5), h = Math.max(10, 226 * value / top) * bounce(part(t, 0.7 + i * (0.7 / n), 0.6)), best = i === facts.best;
        ctx.fillStyle = best ? theme.night ? theme.accent : theme.ink : tint(theme.bar || theme.accent, value ? 0.68 : 0.25);
        if (h > 1) ctx.fill(roundPath(x - wide / 2, 672 - h, wide, h, wide / 2));
        if (facts.marks[i]) write(ctx, label(facts.marks[i], plain, 30, theme.night ? '#b9a9ea' : tint(theme.ink, 0.72), 940, '0123456789'), x, 702);
      });
      if (facts.best >= 0) deco(ctx, 0, 140 + room * (facts.best + 0.5), 672 - 226 - 42, 92, t, { from: 1.7 });
      facts.lines.forEach((text, i) => {
        const go = bounce(part(t, 1.7 + i * 0.28, 0.5)), words = label(text, plain, 40, theme.night ? '#fff0c4' : theme.ink, 760), y = 782 + i * 79;
        if (go <= 0) return;
        ctx.save();
        ctx.translate(540, y);
        ctx.scale(go, go);
        ctx.fillStyle = theme.night ? '#ffffff24' : tint(theme.accent, 0.24);
        ctx.fill(roundPath(-words.w / 2 - 22, -33, words.w + 44, 66, 33));
        ctx.drawImage(words.canvas, -words.w / 2, -words.h / 2);
        ctx.restore();
      });
      ctx.restore();
    },
    end(ctx, t) {
      const cell = 136, order = MOSAIC.map((at, i) => [Math.hypot(...at), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i), beat = lively ? 1 + 0.022 * Math.max(0, Math.sin((t - 1.6) * 4.4)) * part(t, 1.6, 0.4) : 1;
      ctx.save();
      ctx.translate(540, 440);
      ctx.scale(beat, beat);
      MOSAIC.forEach(([x, y], i) => {
        const turn = order.indexOf(i), size = bounce(part(t, 0.1 + turn * 0.045, 0.5));
        if (size <= 0) return;
        const shot = shots[shots.length < MOSAIC.length ? i % shots.length : Math.floor(i * shots.length / MOSAIC.length)];
        card(ctx, { image: shot.thumb || shot.image }, x * cell, y * cell, cell - 10, cell - 10, { r: 30, size });
      });
      ctx.restore();
      write(ctx, label(goodbye, display, 96, theme.ink), 540, 958, bounce(part(t, 1.5, 0.6)));
      deco(ctx, 0, 108, 112, 146, t, { from: 1.7, tilt: -0.16 });
      deco(ctx, 1, 972, 112, 156, t, { from: 1.8, tilt: 0.16 });
      deco(ctx, 3, 176, 786, 190, t, { from: 1.9, tilt: -0.12 });
      deco(ctx, 4, 906, 786, 196, t, { from: 2, tilt: 0.12 });
    },
  };

  /** Cảnh đang rời đi: lùi ra sau và mờ dần. */
  function leave(ctx, scene, t, go, next) {
    ctx.save();
    const covered = next === 'rise' || next === 'heart', gone = soft(clamp(covered ? go : go * 1.5)); // sắp bị che kín thì khỏi mờ đi
    if (next === 'side') ctx.translate(-gone * 1150, 0);
    else { ctx.globalAlpha = covered ? 1 : 1 - gone; ctx.translate(540, 540); ctx.scale(1 - 0.12 * gone, 1 - 0.12 * gone); ctx.translate(-540, -540); }
    if (gone < 1 || covered) draws[scene.kind](ctx, t, scene);
    ctx.restore();
  }
  function arrive(ctx, scene, t, go) {
    ctx.save();
    const near = soft(go);
    if (go < 1 && scene.enter === 'rise') ctx.translate(0, (1 - near) * 1150);
    if (go < 1 && scene.enter === 'side') ctx.translate((1 - near) * 1150, 0);
    if (go < 1 && scene.enter === 'fade') { ctx.globalAlpha = near; ctx.translate(540, 540); ctx.scale(1.08 - 0.08 * near, 1.08 - 0.08 * near); ctx.translate(-540, -540); }
    if (go < 1 && scene.enter === 'heart') {
      const size = 0.4 + 26 * go ** 2.2, path = new Path2D();
      path.addPath(HEART, new DOMMatrix([size, 0, 0, size, 540, 540]));
      ctx.lineWidth = 34;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffffffcc';
      ctx.stroke(path);
      ctx.clip(path);
      ctx.drawImage(wall, 0, 0);
    }
    draws[scene.kind](ctx, t, scene);
    ctx.restore();
  }
  return {
    seconds, scenes: line,
    /** Những lúc cảnh vừa đứng yên: video nên ghi trọn hình ở đó cho ảnh nét. */
    rests: line.map(({ kind, from }) => from + REST[kind]),
    /** Giây có hình đẹp nhất để làm ảnh bìa. */
    poster: Math.min(2.7, seconds),
    draw(ctx, time) {
      const t = clamp(time, 0, seconds - 0.001), i = line.reduce((last, scene, at) => (scene.from <= t ? at : last), 0), scene = line[i], since = t - scene.from, go = i ? clamp(since / HAND) : 1;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = 1;
      ctx.drawImage(wall, 0, 0);
      if (go < 1) leave(ctx, line[i - 1], line[i - 1].long + since, go, scene.enter);
      arrive(ctx, scene, since, go);
    },
    /** Trả bộ nhớ của mọi hình vẽ sẵn, vì Safari giới hạn tổng bộ nhớ canvas. */
    dispose() { for (const canvas of [wall, ...[...made.values()].map(entry => entry?.canvas || entry)]) if (canvas) canvas.width = canvas.height = 0; made.clear(); },
  };
}
