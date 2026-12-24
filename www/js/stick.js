// Sticker và nét vẽ tay nằm trên ảnh, dưới caption. Thứ dán sau nằm trên thứ dán trước; bước nào cũng hoàn tác được.
import { $, el, setRange, toast } from './ui.js';
import { canvasOf, loadImage } from './media.js';
import { roundPath } from './captext.js';
import { ACROSS, DOWN, SETS, SHEETS } from './stickmap.js';

const SIDE = 1080;                    // mọi số đo tính theo cạnh ảnh 1080
const SMALLEST = 70, LARGEST = 2200;  // bề rộng nhỏ nhất và lớn nhất của một sticker
const STEPS = 60;                     // nhớ bao nhiêu bước để hoàn tác
const CELL = 150, INNER = 136;        // ô hình nhỏ trong img/dan0.webp, và phần hình nằm giữa ô
const RECENT = 'stick.recent';

let env = null;                       // { active(): đang ở tab Sticker, open(): mở tab đó, emoji(pick): mượn bảng emoji, changed() }
let layer = [];                       // từ dưới lên trên. Không sửa tại chỗ: đổi gì thì thay bằng bản mới, nên hoàn tác chỉ là lấy lại mảng cũ
let past = [];
let chosen = 0;                       // mã sticker đang chọn, 0 là không có
let tool = 'stick';                   // 'stick' | 'draw'
let pen = { kind: 'muc', color: '#ff6fb5', size: 18 };
let serial = 0;
let hand = null;                      // cử chỉ đang diễn ra: { type: 'move' | 'turn' | 'idle' | 'ink' | 'rub', … }
let pop = null;                       // sticker vừa dán đang nảy lên: { id, from }
let live = 0;                         // thứ đang động: phần dưới và phần trên nó đã vẽ sẵn vào base, roof

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const itemOf = id => layer.find(item => item.id === id);
const swap = (id, values) => { layer = layer.map(item => (item.id === id ? { ...item, ...values } : item)); };

/* ---------- Hình ---------- */
const STAMPS = new Map(SETS.flatMap(([, , items]) => items).map(([name, label, sheet, x, y, w, h], i) => [name, { name, label, sheet, x, y, w, h, i }]));
const sheets = new Map();
/** Tấm hình lớn, chỉ tải khi có người dùng tới. */
function sheetOf(name) {
  if (!sheets.has(name)) {
    const entry = { image: null, ready: null }, image = new Image();
    image.src = `img/${name}.webp`;
    entry.ready = image.decode().then(() => { entry.image = image; return image; }, error => { sheets.delete(name); throw error; });
    sheets.set(name, entry);
  }
  return sheets.get(name);
}
const arts = new Map();
/** Một sticker có sẵn: { w, h, draw(ctx) }, gốc ở giữa hình. Trong lúc chờ tấm lớn thì vẽ tạm bằng hình nhỏ của bảng chọn. */
function artOf(name) {
  if (arts.has(name)) return arts.get(name);
  const { sheet, x, y, w, h, i } = STAMPS.get(name), k = Math.min(INNER / w, INNER / h);
  const art = {
    w, h, name, image: null,
    draw(ctx) {
      const small = sheets.get('dan0')?.image;
      if (art.image) ctx.drawImage(art.image, -w / 2, -h / 2);
      else if (small) ctx.drawImage(small, i % ACROSS * CELL + (CELL - w * k) / 2, Math.floor(i / ACROSS) * CELL + (CELL - h * k) / 2, w * k, h * k, -w / 2, -h / 2, w, h);
    },
  };
  art.ready = sheetOf(SHEETS[sheet]).ready.then(image => {
    art.image = canvasOf(w, h);
    art.image.getContext('2d').drawImage(image, x, y, w, h, 0, 0, w, h); // cắt riêng ra để khỏi phải giữ cả tấm lớn trong bộ nhớ
    if (!layer.some(item => item.art === art)) return;
    if (!hand) live = 0;
    paint();
  }).catch(() => { arts.delete(name); });
  arts.set(name, art);
  return art;
}
/** Bỏ phần trong suốt quanh hình. wide: cạnh dài nhất lúc vừa dán. */
function trimmed(canvas, wide) {
  const { width, height } = canvas, data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1, clear = 0;
  for (let y = 0, i = 3; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    if (data[i] < 9) { clear++; continue; }
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    bottom = y;
  }
  if (right < 0) return null;
  const image = canvasOf(right - left + 1, bottom - top + 1), s = wide / Math.max(image.width, image.height), w = image.width * s, h = image.height * s;
  image.getContext('2d').drawImage(canvas, -left, -top);
  return { w, h, image, clear: clear / (width * height), draw(ctx) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(image, -w / 2, -h / 2, w, h); } };
}
function emojiArt(text) {
  const canvas = canvasOf(360, 360), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = '256px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 180, 190);
  return trimmed(canvas, 250);
}
/** Ảnh của người dùng: hình đã tách nền thì giữ nguyên đường viền, ảnh thường thì bo góc. */
async function ownArt(blob) {
  const { element, width, height } = await loadImage(blob), k = Math.min(1, 900 / Math.max(width, height)), canvas = canvasOf(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(element, 0, 0, canvas.width, canvas.height);
  const art = trimmed(canvas, 420);
  if (!art) throw new Error('Ảnh này trống trơn, chọn ảnh khác nhé.');
  if (art.clear > 0.02) return art;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fill(roundPath(0, 0, canvas.width, canvas.height, Math.min(canvas.width, canvas.height) * 0.1));
  return trimmed(canvas, 420);
}

/** Hình của một sticker để nơi khác dùng: { image, w, h, ready }. */
export const stamp = artOf;

/* ---------- Bút ---------- */
const mixed = (hex, other, part) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + parseInt(other.slice(i, i + 2), 16) * part)).join()})`;
/** Đường mềm đi qua giữa từng cặp điểm. */
function trail(points) {
  const path = new Path2D(), last = points.at(-1);
  path.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) path.quadraticCurveTo(points[i][0], points[i][1], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
  path.lineTo(last[0] + (points.length === 1 ? 0.01 : 0), last[1]);
  return path;
}
/** Đi dọc nét vẽ, cứ step thì gọi visit(x, y, góc, thứ tự). */
function walk(points, step, visit) {
  let left = 0, count = 0;
  if (points.length === 1) return visit(points[0][0], points[0][1], 0, 0);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], dx = points[i][0] - x, dy = points[i][1] - y, long = Math.hypot(dx, dy);
    for (; left <= long; left += step) visit(x + dx * left / (long || 1), y + dy * left / (long || 1), Math.atan2(dy, dx), count++);
    left -= long;
  }
}
const made = new Map();
const keep = (key, make) => { if (!made.has(key)) { if (made.size > 60) made.clear(); made.set(key, make()); } return made.get(key); };
const HEART = new Path2D('M0 40C-52 6-46-36-20-36-8-36-2-28 0-20 2-28 8-36 20-36 46-36 52 6 0 40Z');
const STAR = new Path2D(`M${Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 19 : 36, a = i * Math.PI / 5; return `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`; }).join('L')}Z`);
/** Trái tim, ngôi sao nhỏ hơi phồng, vẽ sẵn rồi rải dọc nét vẽ. */
const bead = (shape, color) => keep(`${shape} ${color}`, () => {
  const canvas = canvasOf(110, 110), ctx = canvas.getContext('2d'), path = shape === 'tim' ? HEART : STAR;
  ctx.translate(55, 55);
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#4a1f3a4d';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 4;
  const tone = ctx.createRadialGradient(-12, -16, 4, 0, 0, 52);
  tone.addColorStop(0, mixed(color, '#ffffff', 0.62));
  tone.addColorStop(1, color);
  ctx.fillStyle = ctx.strokeStyle = tone;
  ctx.lineWidth = shape === 'tim' ? 4 : 13;
  ctx.stroke(path);
  ctx.shadowColor = 'transparent';
  ctx.fill(path);
  ctx.fillStyle = '#ffffffa6';
  ctx.beginPath();
  ctx.ellipse(-15, -16, 7, 4.4, -0.6, 0, 7);
  ctx.fill();
  return canvas;
});
/** Mảng hạt lấm tấm như phấn, lặp lại được. */
const chalk = color => keep(`phan ${color}`, () => {
  const side = 176, canvas = canvasOf(side, side), ctx = canvas.getContext('2d'), image = ctx.createImageData(side, side), rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  let seed = 11;
  const next = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, rough = Array.from({ length: 44 * 44 }, next);
  for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++, i += 4) {
    const grain = rough[(y >> 2) * 44 + (x >> 2)] * 0.55 + next() * 0.45;
    image.data.set([...rgb, clamp((grain - 0.24) * 3.1, 0, 1) * 240], i);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
});
const line = (ctx, path, width, style, alpha = 1) => { ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke(path); };
const PENS = {
  muc: { label: 'Bút lông', draw(ctx, { points, size, color }) {
    ctx.strokeStyle = ctx.fillStyle = color;
    if (points.length < 3) return line(ctx, trail(points), size * 1.15, color);
    const n = points.length, wide = i => size * points[i][2] * 1.2 * Math.min(1, 0.45 + i * 0.2, 0.3 + (n - 1 - i) * 0.18);
    let [x, y] = points[0];
    for (let i = 1; i < n; i++) { // mỗi đoạn một độ dày: đi nhanh thì mảnh, đi chậm thì đậm
      const [a, b] = points[i], [c, d] = i < n - 1 ? [(a + points[i + 1][0]) / 2, (b + points[i + 1][1]) / 2] : [a, b];
      ctx.lineWidth = wide(i);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(a, b, c, d);
      ctx.stroke();
      [x, y] = [c, d];
    }
  } },
  neon: { label: 'Neon', draw(ctx, { points, size, color }) {
    const path = trail(points);
    for (const [k, alpha] of [[4.2, 0.07], [3.2, 0.1], [2.4, 0.15], [1.75, 0.26], [1.25, 0.72]]) line(ctx, path, size * k, color, alpha);
    line(ctx, path, size * 0.62, mixed(color, '#ffffff', 0.86));
  } },
  da: { label: 'Dạ quang', draw(ctx, { points, size, color }) { line(ctx, trail(points), size * 2.5, color, 0.46); } },
  phan: { label: 'Phấn', draw(ctx, { points, size, color }) {
    const path = trail(points);
    line(ctx, path, size * 0.95, color, 0.36);
    line(ctx, path, size * 1.6, ctx.createPattern(chalk(color), 'repeat'));
  } },
  vong: { label: 'Cầu vồng', plain: true, draw(ctx, { points, size }) {
    let from = null, run = 0;
    ctx.lineWidth = size * 1.25;
    walk(points, Math.max(3, size * 0.3), (x, y) => {
      ctx.strokeStyle = `hsl(${run * 0.42 % 360} 94% 72%)`;
      ctx.beginPath();
      ctx.moveTo(...(from || [x, y]));
      ctx.lineTo(x + 0.01, y);
      ctx.stroke();
      if (from) run += Math.hypot(x - from[0], y - from[1]);
      from = [x, y];
    });
  } },
  tim: { label: 'Chuỗi tim', draw: (ctx, stroke) => string(ctx, stroke, 'tim') },
  sao: { label: 'Chuỗi sao', draw: (ctx, stroke) => string(ctx, stroke, 'sao') },
  tay: { label: 'Tẩy nét', plain: true },
};
function string(ctx, { points, size, color }, shape) {
  const picture = bead(shape, color), side = size * 3.3;
  walk(points, side * 0.74, (x, y, angle, i) => {
    const s = side * (i % 2 ? 0.72 : 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate([-0.16, 0.2, 0.1, -0.24][i % 4]);
    ctx.drawImage(picture, -s / 2, -s / 2, s, s);
    ctx.restore();
  });
}
const COLORS = ['#ffffff', '#ffe98a', '#ffc83d', '#ff8a5c', '#ff5c7a', '#ff6fb5', '#ffb3cf', '#c9a6ff', '#9b6bff', '#5b6cff', '#5aa9ff', '#4fd1d9', '#4cc38a', '#a4dd6c', '#a9744f', '#2f2433'];

/* ---------- Vẽ lên khung ---------- */
let base = null, roof = null, roofed = false;
function drawItem(ctx, item) {
  ctx.save();
  if (item.kind === 'ink') {
    ctx.lineCap = ctx.lineJoin = 'round';
    PENS[item.pen].draw(ctx, item);
  } else {
    const age = pop?.id === item.id ? Math.min(1, (performance.now() - pop.from) / 300) : 1;
    const k = item.k * (age < 1 ? 1 + 2.1 * (age - 1) ** 3 + 1.1 * (age - 1) ** 2 : 1); // nảy nhẹ lúc vừa dán
    ctx.translate(item.x, item.y);
    ctx.rotate(item.r);
    ctx.scale(item.flip ? -k : k, k);
    ctx.imageSmoothingQuality = 'high';
    item.art.draw(ctx);
  }
  ctx.restore();
}
const wipe = canvas => { const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, SIDE, SIDE); return ctx; };
/** Vẽ sẵn mọi thứ nằm dưới và nằm trên một sticker, để lúc kéo chỉ còn vẽ lại đúng nó. */
function split(id) {
  const at = layer.findIndex(item => item.id === id), over = layer.slice(at + 1);
  const under = wipe(base ??= canvasOf(SIDE, SIDE));
  for (const item of layer.slice(0, at)) drawItem(under, item);
  roofed = over.length > 0;
  if (roofed) { const top = wipe(roof ??= canvasOf(SIDE, SIDE)); for (const item of over) drawItem(top, item); }
  live = id;
}
let due = 0;
const soon = () => { due ||= requestAnimationFrame(() => { due = 0; paint(); }); };
function paint() {
  const ctx = wipe($('decorCanvas'));
  if (live) {
    const item = hand?.stroke || itemOf(live);
    ctx.drawImage(base, 0, 0);
    if (item) drawItem(ctx, item);
    if (roofed) ctx.drawImage(roof, 0, 0);
  } else for (const item of layer) drawItem(ctx, item);
  if (pop && performance.now() - pop.from < 300) soon(); else if (pop) { pop = null; if (!hand) live = 0; }
  paintBox();
}
/** Khung nét đứt quanh sticker đang chọn, kèm nút xóa và nút kéo để xoay. */
function paintBox() {
  const item = itemOf(chosen), box = $('stickBox');
  box.hidden = !item || !env.active() || tool !== 'stick';
  $('stickMidX').hidden = !(hand?.type === 'move' && hand.midX);
  $('stickMidY').hidden = !(hand?.type === 'move' && hand.midY);
  if (box.hidden) return;
  const s = $('stage').clientWidth / SIDE;
  Object.assign(box.style, { width: `${Math.max(60, item.art.w * item.k * s + 8)}px`, height: `${Math.max(60, item.art.h * item.k * s + 8)}px`, transform: `translate(${item.x * s}px,${item.y * s}px) translate(-50%,-50%) rotate(${item.r}rad)` });
}

/* ---------- Các bước ---------- */
/** before: lớp trước khi đổi. Ghi lại một bước để hoàn tác. */
function commit(before) {
  if (layer === before) return;
  past.push(before);
  if (past.length > STEPS) past.shift();
  env.changed();
  paintBar();
}
function undo() {
  if (!past.length || hand) return;
  layer = past.pop();
  live = 0;
  pop = null;
  if (!itemOf(chosen)) chosen = 0;
  paint();
  env.changed();
  paintBar();
}
function choose(id) {
  if (chosen === id) return;
  chosen = id;
  paintBox();
  paintBar();
}
function add(art) {
  const before = layer, id = ++serial, i = layer.filter(item => item.kind === 'stick').length % 5;
  layer = [...layer, { id, kind: 'stick', art, x: SIDE / 2 + [0, 46, -52, 70, -30][i], y: 470 + [0, 54, 84, -46, -70][i], k: 1, r: 0, flip: false }];
  chosen = id;
  split(id);
  pop = { id, from: performance.now() };
  paint();
  commit(before);
}
function change(values) {
  const before = layer;
  swap(chosen, values);
  live = 0;
  paint();
  commit(before);
}
function drop() {
  const before = layer;
  layer = tool === 'draw' ? layer.filter(item => item.kind !== 'ink') : layer.filter(item => item.id !== chosen);
  if (tool === 'stick') chosen = 0;
  live = 0;
  paint();
  commit(before);
}
function twin() {
  const item = itemOf(chosen), before = layer, id = ++serial;
  layer = [...layer, { ...item, id, x: clamp(item.x + 60, 0, SIDE), y: clamp(item.y + 60, 0, SIDE) }];
  chosen = id;
  split(id);
  pop = { id, from: performance.now() };
  paint();
  commit(before);
}

/* ---------- Ngón tay ---------- */
let stageBox = null;
const at = event => ({ x: (event.clientX - stageBox.left) * SIDE / stageBox.width, y: (event.clientY - stageBox.top) * SIDE / stageBox.height });
/** Sticker nằm trên cùng ở chỗ chạm. Cái đang chọn thì được ưu tiên, để kéo khỏi trúng cái khác. */
function hit({ x, y }) {
  const inside = item => {
    const dx = x - item.x, dy = y - item.y, c = Math.cos(item.r), s = Math.sin(item.r);
    return Math.abs(dx * c + dy * s) < Math.max(62, item.art.w * item.k / 2 + 10) && Math.abs(dy * c - dx * s) < Math.max(62, item.art.h * item.k / 2 + 10);
  };
  const stuck = layer.filter(item => item.kind === 'stick'), own = itemOf(chosen);
  return own && inside(own) ? own : stuck.reverse().find(inside);
}
/** Số ngón tay vừa đổi: tính lại từ vị trí hiện tại. */
function anchor() { hand.from = itemOf(chosen); hand.start = new Map(hand.points); }
function follow() {
  const { from } = hand, [a, b] = [...hand.points.values()], [p, q] = [...hand.start.values()], turn = Math.PI / 2;
  let { x, y, k, r } = from;
  if (!b) { x += a.x - p.x; y += a.y - p.y; } else {
    const was = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    k = clamp(from.k * Math.hypot(b.x - a.x, b.y - a.y) / was, SMALLEST / from.art.w, LARGEST / from.art.w);
    r = from.r + Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(q.y - p.y, q.x - p.x);
    if (Math.abs(r / turn - Math.round(r / turn)) < 0.04) r = Math.round(r / turn) * turn; // gần thẳng thì hít vào cho thẳng
    const g = k / from.k, c = Math.cos(r - from.r) * g, s = Math.sin(r - from.r) * g, u = from.x - (p.x + q.x) / 2, v = from.y - (p.y + q.y) / 2;
    x = (a.x + b.x) / 2 + u * c - v * s;
    y = (a.y + b.y) / 2 + u * s + v * c;
  }
  x = clamp(x, -40, SIDE + 40);
  y = clamp(y, -40, SIDE + 40);
  hand.midX = Math.abs(x - SIDE / 2) < 13;
  hand.midY = Math.abs(y - SIDE / 2) < 13;
  swap(chosen, { x: hand.midX ? SIDE / 2 : x, y: hand.midY ? SIDE / 2 : y, k, r });
  soon();
}
function startMove(points) {
  hand = { type: 'move', before: layer, points };
  split(chosen);
  anchor();
}
/** Đang bật bút: ngón tay trên ảnh là để vẽ. */
export const stickDrawing = () => env.active() && tool === 'draw';
/** Ngón tay chạm vào ảnh. Trả về true khi phần này nhận: đang vẽ, hoặc chạm trúng sticker. */
export function stickDown(event) {
  if (hand) { // thêm ngón thứ hai: xoay và phóng sticker đang chọn; đang vẽ thì bỏ qua
    if (!['move', 'idle'].includes(hand.type) || hand.points.size > 1 || !itemOf(chosen)) return true;
    const points = new Map([...hand.points, [event.pointerId, at(event)]]);
    if (hand.type === 'idle') startMove(points); else { hand.points = points; anchor(); }
    return true;
  }
  stageBox = $('stage').getBoundingClientRect();
  const p = at(event), first = new Map([[event.pointerId, p]]);
  if (stickDrawing()) { if (pen.kind === 'tay') { hand = { type: 'rub', id: event.pointerId, before: layer }; rub(p); } else startInk(event, p); return true; }
  const item = hit(p);
  if (item) {
    choose(item.id);
    if (!env.active()) env.open();
    startMove(first);
    return true;
  }
  if (!env.active()) return false;
  hand = { type: 'idle', points: first, p };
  return true;
}
export function stickMove(event) {
  if (!hand) return false;
  if (hand.type === 'ink') { if (event.pointerId === hand.id) { const all = event.getCoalescedEvents?.() || []; for (const one of all.length ? all : [event]) extend(one); soon(); } return true; }
  if (hand.type === 'rub') { if (event.pointerId === hand.id) rub(at(event)); return true; }
  if (!hand.points?.has(event.pointerId)) return hand.type !== 'idle';
  hand.points.set(event.pointerId, at(event));
  if (hand.type === 'move') follow(); else { const p = at(event); if (Math.hypot(p.x - hand.p.x, p.y - hand.p.y) > 24) hand.moved = true; }
  return true;
}
export function stickUp(event) {
  if (!hand) return false;
  if (hand.type === 'ink' || hand.type === 'rub') { if (event.pointerId === hand.id) endPen(); return true; }
  if (!hand.points?.delete(event.pointerId)) return hand.type !== 'idle';
  if (hand.points.size) { if (hand.type === 'move') anchor(); return true; }
  const { type, before, moved } = hand;
  hand = null;
  if (type === 'idle') { if (!moved) choose(0); return true; }
  if (!pop) live = 0;
  paintBox();
  commit(before);
  return true;
}
/** Nút ở góc khung: một ngón cũng xoay và đổi cỡ được. */
function turnBy(button) {
  let from = null;
  button.addEventListener('pointerdown', event => {
    event.stopPropagation();
    if (hand || !itemOf(chosen)) return;
    stageBox = $('stage').getBoundingClientRect();
    button.setPointerCapture(event.pointerId);
    const item = itemOf(chosen), p = at(event);
    from = { item, far: Math.hypot(p.x - item.x, p.y - item.y) || 1, angle: Math.atan2(p.y - item.y, p.x - item.x) };
    hand = { type: 'turn', before: layer };
    split(chosen);
  });
  button.addEventListener('pointermove', event => {
    if (!from || hand?.type !== 'turn') return;
    const { item, far, angle } = from, p = at(event), turn = Math.PI / 2;
    let r = item.r + Math.atan2(p.y - item.y, p.x - item.x) - angle;
    if (Math.abs(r / turn - Math.round(r / turn)) < 0.04) r = Math.round(r / turn) * turn;
    swap(chosen, { r, k: clamp(item.k * Math.hypot(p.x - item.x, p.y - item.y) / far, SMALLEST / item.art.w, LARGEST / item.art.w) });
    soon();
  });
  for (const name of ['pointerup', 'pointercancel']) button.addEventListener(name, () => {
    if (!from) return;
    from = null;
    const { before } = hand;
    hand = null;
    if (!pop) live = 0;
    commit(before);
  });
}

/* ---------- Vẽ tay ---------- */
function startInk(event, p) {
  wipe(base ??= canvasOf(SIDE, SIDE)).drawImage($('decorCanvas'), 0, 0);
  roofed = false;
  const stroke = { id: ++serial, kind: 'ink', pen: pen.kind, color: pen.color, size: pen.size, points: [[p.x, p.y, 1]] };
  hand = { type: 'ink', id: event.pointerId, before: layer, stroke, last: p, time: event.timeStamp, pace: 1.2 };
  live = stroke.id;
  soon();
}
function extend(event) {
  const raw = at(event), { last } = hand, x = last.x + (raw.x - last.x) * 0.72, y = last.y + (raw.y - last.y) * 0.72, far = Math.hypot(x - last.x, y - last.y); // làm mượt tay run
  if (far < 2.4) return;
  hand.pace = hand.pace * 0.72 + far / Math.max(1, event.timeStamp - hand.time) * 0.28;
  hand.stroke.points.push([x, y, clamp(1.22 - hand.pace * 0.13, 0.46, 1.2)]);
  hand.last = { x, y };
  hand.time = event.timeStamp;
}
function rub({ x, y }) {
  const reach = pen.size * 0.5 + 24, rest = layer.filter(item => item.kind !== 'ink' || !item.points.some(([a, b]) => Math.hypot(a - x, b - y) < reach + item.size * 0.5));
  if (rest.length === layer.length) return;
  layer = rest;
  live = 0;
  paint();
}
function endPen() {
  const { before, stroke } = hand;
  hand = null;
  if (stroke) { layer = [...layer, stroke]; live = 0; paint(); }
  commit(before);
}

/* ---------- Bảng bên dưới ---------- */
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)).filter(name => STAMPS.has(name)); } catch (_) { return []; } };
function remember(name) { try { localStorage.setItem(RECENT, JSON.stringify([name, ...recent().filter(other => other !== name)].slice(0, 8))); } catch (_) { /* không nhớ được thì thôi */ } }
function stampButton(name) {
  const { label, i } = STAMPS.get(name), picture = el('i');
  picture.style.backgroundPosition = `${i % ACROSS / (ACROSS - 1) * 100}% ${Math.floor(i / ACROSS) / (DOWN - 1) * 100}%`;
  const button = el('button', { type: 'button', title: label, ariaLabel: label, onclick: () => { remember(name); add(artOf(name)); } }, picture);
  button.dataset.stamp = name;
  return button;
}
/** Nhóm hợp mùa được đưa lên gần đầu: Noel và năm mới, rồi tới Tết. */
function inSeason() {
  const now = new Date(), day = (now.getMonth() + 1) * 100 + now.getDate(), first = day >= 1201 || day <= 105 ? 'noel' : day <= 228 ? 'tet' : '';
  return first ? [SETS[0], ...SETS.filter(([id]) => id === first), ...SETS.slice(1).filter(([id]) => id !== first)] : SETS;
}
let shownRecent = '';
function paintStamps() {
  sheetOf('dan0').ready.catch(() => {}); // để có hình tạm trong lúc chờ tấm lớn
  const group = (label, names) => [el('h4', { textContent: label }), el('div', { className: 'stick-grid' }, ...names.map(stampButton))];
  if (!$('stamps').children.length) $('stamps').append(...inSeason().flatMap(([, label, items]) => group(label, items.map(([name]) => name))));
  const names = recent(), key = names.join();
  if (key === shownRecent) return;
  shownRecent = key;
  $('stampsRecent').replaceChildren(...group('Vừa dùng', names));
}
function paintPens() {
  if (!$('pens').children.length) {
    $('pens').append(...Object.entries(PENS).map(([kind, { label }]) => {
      const button = el('button', { type: 'button', title: label, ariaLabel: label, onclick: () => { pen.kind = kind; paintBar(); } }, canvasOf(96, 96));
      button.dataset.pen = kind;
      return button;
    }));
    $('penColors').append(...COLORS.map(color => { const button = el('button', { type: 'button', ariaLabel: `Màu ${color}`, onclick: () => { pen.color = color; if (PENS[pen.kind].plain) pen.kind = 'muc'; paintPens(); paintBar(); } }); button.style.background = color; button.dataset.color = color; return button; }));
  }
  for (const card of $('pens').children) {
    const ctx = card.firstElementChild.getContext('2d'), { pen: kind } = card.dataset;
    ctx.clearRect(0, 0, 96, 96);
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    if (kind === 'tay') { // cục tẩy hai màu
      ctx.translate(48, 48);
      ctx.rotate(-0.6);
      ctx.scale(0.74, 0.86);
      ctx.clip(roundPath(-46, -21, 94, 42, 9));
      for (const [x, y, w, h, color] of [[-46, -21, 94, 42, '#ffffff'], [-8, -21, 56, 42, '#ff9fc0'], [-46, -15, 94, 8, '#ffffff59']]) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
    } else PENS[kind].draw(ctx, { size: 10, color: pen.color, points: Array.from({ length: 24 }, (_, i) => [15 + i * 2.87, 48 + Math.sin(i / 23 * Math.PI * 2) * 21, 0.62 + 0.5 * Math.abs(Math.cos(i / 23 * Math.PI * 2))]) });
    ctx.restore();
  }
}
/** Trạng thái các nút. */
function paintBar() {
  const picked = Boolean(itemOf(chosen)), inks = layer.some(item => item.kind === 'ink'), draw = tool === 'draw';
  for (const button of $('stickTool').children) button.setAttribute('aria-selected', String(button.dataset.tool === tool));
  $('stickFlip').hidden = $('stickTwin').hidden = draw;
  $('stickFlip').disabled = $('stickTwin').disabled = !picked;
  $('stickDelete').disabled = draw ? !inks : !picked;
  $('stickDelete').setAttribute('aria-label', draw ? 'Xóa hết nét vẽ' : 'Xóa sticker đang chọn');
  $('stickUndo').disabled = !past.length;
  $('stickPick').hidden = draw;
  $('stickDraw').hidden = !draw;
  for (const card of $('pens').children) card.setAttribute('aria-pressed', String(card.dataset.pen === pen.kind));
  $('penName').textContent = PENS[pen.kind].label;
  for (const dot of $('penColors').children) dot.setAttribute('aria-pressed', String(dot.dataset.color === pen.color && !PENS[pen.kind].plain));
}

/* ---------- Dùng từ màn chỉnh sửa ---------- */
/** Có gì trên ảnh không. */
export const stickOn = () => layer.length > 0;
/** Lớp sticker và nét vẽ cỡ 1080, hoặc null khi chưa có gì. */
export const stickLayer = () => (layer.length ? $('decorCanvas') : null);
/** Chờ hình nét của mọi sticker đang dùng, trước khi in vào bài. */
export async function stickReady() {
  await Promise.all(layer.map(item => item.art?.ready));
  if (layer.length) { live = 0; pop = null; paint(); }
}
/** Ảnh nền kèm sticker và nét vẽ. Chưa dán gì thì trả lại đúng ảnh nền. */
export function stuckOn(photo, side, sheet, canvas = null) {
  if (!sheet) return photo;
  canvas ??= canvasOf(side, side);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, side, side);
  ctx.drawImage(sheet, 0, 0, side, side);
  return canvas;
}
/** Gọi khi vào tab Sticker, và khi rời tab. */
export function showStick(on) {
  if (on) { paintStamps(); paintPens(); paintBar(); } else chosen = 0;
  paintBox();
}
/** Bắt đầu bài mới: bỏ hết những gì đã dán. */
export function resetStick() {
  layer = [];
  past = [];
  chosen = live = 0;
  hand = pop = null;
  tool = 'stick';
  cancelAnimationFrame(due);
  due = 0;
  for (const canvas of [base, roof]) if (canvas) canvas.width = canvas.height = 0; // trả bộ nhớ, Safari giới hạn tổng bộ nhớ canvas
  base = roof = null;
  arts.clear();
  wipe($('decorCanvas'));
  paintBox();
  if ($('pens').children.length) paintBar();
}
export function initStick(handlers) {
  env = handlers;
  $('stickTool').onclick = event => { const next = event.target.closest('button')?.dataset.tool; if (!next || next === tool) return; tool = next; chosen = 0; paintBar(); paintBox(); document.querySelector('.panels').scrollTop = 0; };
  $('stickFlip').onclick = () => change({ flip: !itemOf(chosen).flip });
  $('stickTwin').onclick = twin;
  $('stickDelete').onclick = $('stickDrop').onclick = drop;
  $('stickUndo').onclick = undo;
  $('stickDrop').addEventListener('pointerdown', event => event.stopPropagation());
  turnBy($('stickTurn'));
  $('penSize').oninput = () => { pen.size = Number($('penSize').value); };
  setRange($('penSize'), pen.size);
  $('stickEmoji').onclick = () => env.emoji(emoji => { const art = emojiArt(emoji); if (art) add(art); });
  $('stickOwn').onclick = () => $('stickInput').click();
  $('stickInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { add(await ownArt(file)); } catch (error) { toast(error.message || 'Chưa dùng được ảnh này.'); }
  };
  addEventListener('resize', paintBox);
}
