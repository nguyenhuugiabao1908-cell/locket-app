// Khung PhotoBooth có sẵn và khung người dùng tự thêm (cất trong máy bằng IndexedDB).
import { canvasOf, loadImage } from './media.js';
export { THEMES, FRESH, ACROSS } from './boothlist.js';

export const SIZE = 1080;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const GROW = 9; // ảnh lấn dưới khung vài điểm: mép ô mềm và trong dần, không được hở nền ở đó

/**
 * Viền thật của ô: mỗi hàng lấy điểm trái nhất và phải nhất, nên ô tròn, trái tim hay đám mây đều đúng hình.
 * pixels: các điểm trong suốt, kể cả kẽ hở nhỏ giữa cành lá che trước ô. grow: nới đều mọi phía.
 */
function edge([x0, y0, , h], pixels, grow) {
  const low = new Int16Array(h).fill(SIZE), high = new Int16Array(h).fill(-1);
  for (const list of pixels) for (const n of list) {
    const row = clamp(((n / SIZE) | 0) - y0, 0, h - 1), x = n % SIZE;
    if (x < low[row]) low[row] = x;
    if (x > high[row]) high[row] = x;
  }
  const right = [], left = [], reach = Array.from({ length: grow * 2 + 1 }, (_, i) => Math.sqrt(grow * grow - (i - grow) ** 2));
  for (let row = 0; row <= h - 1 + grow * 2; row++) {
    let a = Infinity, b = -Infinity;
    for (let i = Math.max(0, grow * 2 - row); i <= grow * 2 && row - grow * 2 + i < h; i++) {
      const at = row - grow * 2 + i;
      a = Math.min(a, low[at] - reach[i]);
      b = Math.max(b, high[at] + 1 + reach[i]);
    }
    const y = y0 - grow + row + (row ? row < h - 1 + grow * 2 ? 0.5 : 1 : 0);
    right.push([b, y]);
    left.push([a, y]);
  }
  return [...right, ...left.reverse()];
}
/** Khe hẹp nhất giữa các ô, để phần lấn không chạm sang ô bên cạnh. */
function room(windows) {
  let least = GROW;
  windows.forEach(({ rect: [ax, ay, aw, ah] }, i) => windows.slice(i + 1).forEach(({ rect: [bx, by, bw, bh] }) => {
    const gap = Math.max(bx - ax - aw, ax - bx - bw, by - ay - ah, ay - by - bh);
    if (gap > 0) least = Math.min(least, Math.floor(gap / 2)); // hình bao chồng nhau là ô tròn hoặc ô nghiêng, thật ra vẫn cách xa
  }));
  return least;
}
/** Ảnh lấy liền nằm nghiêng: tìm góc cho hình bao khít nhất để ảnh nghiêng theo tờ giấy. Ô tròn, vòm, trái tim thì để thẳng. */
function lean(points, area) {
  const at = degrees => {
    const angle = degrees * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of points) {
      const u = x * c + y * s, v = y * c - x * s;
      if (u < u0) u0 = u; if (u > u1) u1 = u;
      if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const w = u1 - u0, h = v1 - v0, u = u0 + w / 2, v = v0 + h / 2;
    return { angle, degrees, rect: [u * c - v * s - w / 2, u * s + v * c - h / 2, w, h], size: w * h };
  };
  const straight = at(0);
  const best = (from, to, step) => { let pick = straight; for (let d = from; d <= to; d += step) { const next = at(d); if (next.size < pick.size) pick = next; } return pick; };
  const near = best(-15, 15, 1), fine = best(near.degrees - 1, near.degrees + 1, 0.1);
  return fine.size < straight.size * 0.985 && area > fine.size * 0.9 ? fine : straight;
}
/** Một ô ảnh: hình bao (đã xoay theo ô), góc nghiêng, và đường viền để cắt ảnh. */
function slotOf({ rect, pixels }, grow) {
  const { angle, rect: [x, y, w, h] } = lean(edge(rect, pixels, 0), pixels[0].length), path = new Path2D();
  edge(rect, pixels, grow).forEach((point, i) => (i ? path.lineTo(...point) : path.moveTo(...point)));
  path.closePath();
  return { rect: [x - grow, y - grow, w + grow * 2, h + grow * 2], angle, path, top: rect[1], left: rect[0], height: rect[3] };
}
/** Xoay hệ tọa độ quanh tâm ô, để vẽ ảnh vào ô nghiêng như vẽ vào ô thẳng. */
export function turn(ctx, { rect: [x, y, w, h], angle }, way = 1) {
  if (!angle) return;
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle * way);
  ctx.translate(-x - w / 2, -y - h / 2);
}

/** Đọc PNG/WebP, tìm các ô trong suốt đủ lớn làm chỗ đặt ảnh. Không có thì tìm ô trắng. */
export function readFrame(image) {
  const overlay = canvasOf(SIZE, SIZE);
  const context = overlay.getContext('2d', { willReadFrequently: true });
  const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  const scale = Math.min(SIZE / iw, SIZE / ih);
  const w = Math.round(iw * scale), h = Math.round(ih * scale);
  const left = Math.floor((SIZE - w) / 2), top = Math.floor((SIZE - h) / 2);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, left, top, w, h);
  const pixels = context.getImageData(0, 0, SIZE, SIZE);
  const { data } = pixels;
  const find = hole => {
    const seen = new Uint8Array(SIZE * SIZE), queue = new Int32Array(SIZE * SIZE), found = [], crumbs = [];
    for (let start = 0; start < seen.length; start++) {
      const sx = start % SIZE, sy = (start / SIZE) | 0;
      if (seen[start] || sx < left || sy < top || sx >= left + w || sy >= top + h || !hole(start * 4)) continue;
      let read = 0, end = 0, x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
      queue[end++] = start;
      seen[start] = 1;
      while (read < end) {
        const n = queue[read++], px = n % SIZE, py = (n / SIZE) | 0;
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < y0) y0 = py; if (py > y1) y1 = py;
        if (px > left && !seen[n - 1] && hole((n - 1) * 4)) { seen[n - 1] = 1; queue[end++] = n - 1; }
        if (px < left + w - 1 && !seen[n + 1] && hole((n + 1) * 4)) { seen[n + 1] = 1; queue[end++] = n + 1; }
        if (py > top && !seen[n - SIZE] && hole((n - SIZE) * 4)) { seen[n - SIZE] = 1; queue[end++] = n - SIZE; }
        if (py < top + h - 1 && !seen[n + SIZE] && hole((n + SIZE) * 4)) { seen[n + SIZE] = 1; queue[end++] = n + SIZE; }
      }
      const box = (x1 - x0 + 1) * (y1 - y0 + 1);
      // Ô ảnh phải đủ lớn và gần kín hình bao, để không nhầm với nền trống quanh khung.
      if (end > SIZE * SIZE * 0.02 && end > box * 0.55) found.push({ rect: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], pixels: [queue.slice(0, end)] });
      else if (end < SIZE * SIZE * 0.01) crumbs.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, pixels: queue.slice(0, end) });
    }
    // Kẽ hở nhỏ bị cành lá, nhãn dán tách khỏi ô vẫn phải thấy ảnh: gộp vào ô gần tâm nhất trong các ô bao quanh nó.
    for (const { x, y, pixels } of crumbs) {
      const near = found.filter(({ rect: [left, top, w, h] }) => x >= left && x <= left + w && y >= top && y <= top + h)
        .sort((a, b) => Math.hypot(a.rect[0] + a.rect[2] / 2 - x, a.rect[1] + a.rect[3] / 2 - y) - Math.hypot(b.rect[0] + b.rect[2] / 2 - x, b.rect[1] + b.rect[3] / 2 - y))[0];
      near?.pixels.push(pixels);
    }
    return found;
  };
  let windows = find(p => data[p + 3] < 128);
  if (!windows.length) {
    windows = find(p => data[p] > 236 && data[p + 1] > 236 && data[p + 2] > 236);
    for (const { pixels: [list] } of windows) for (const n of list) data[n * 4 + 3] = 0;
    context.putImageData(pixels, 0, 0);
  }
  if (!windows.length) throw new Error('Không thấy ô đặt ảnh. Khung cần có ô trong suốt (PNG) hoặc ô trắng.');
  if (windows.length > 9) throw new Error('Khung có quá nhiều ô (tối đa 9).');
  // Xếp theo hàng từ trên xuống, trong hàng từ trái sang. Mép trên gần bằng nhau thì cùng hàng.
  const rows = [], grow = room(windows);
  for (const slot of windows.map(found => slotOf(found, grow)).sort((a, b) => a.top - b.top)) {
    const row = rows.find(r => Math.abs(r[0].top - slot.top) < Math.min(r[0].height, slot.height) / 2);
    if (row) row.push(slot); else rows.push([slot]);
  }
  return { overlay, area: [left, top, w, h], windows: rows.flatMap(row => row.sort((a, b) => a.left - b.left)) };
}

/* ---------- Khung của tôi ---------- */
const database = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('khung', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('khung', { keyPath: 'id' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function store(mode, work) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('khung', mode);
      const request = work(transaction.objectStore('khung'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}
export const myFrames = {
  async list() { try { return (await store('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); } catch (_) { return []; } },
  remove: id => store('readwrite', s => s.delete(id)),
  /** Kiểm tra dùng được rồi mới lưu, thu về 1080px. */
  async add(file) {
    const { element } = await loadImage(file);
    const frame = readFrame(element);
    // Khung không vuông có dải trống hai bên: chỉ lưu phần khung, để lần sau không nhầm dải đó là ô ảnh.
    const [x, y, w, h] = frame.area;
    const cut = canvasOf(w, h);
    cut.getContext('2d').drawImage(frame.overlay, -x, -y);
    const bytes = await new Promise((resolve, reject) => cut.toBlob(b => (b ? resolve(b.arrayBuffer()) : reject(new Error('Không lưu được khung.'))), 'image/png'));
    const entry = { id: `toi-${Date.now()}`, at: Date.now(), slots: frame.windows.length, png: bytes };
    await store('readwrite', s => s.put(entry));
    return entry;
  },
};
