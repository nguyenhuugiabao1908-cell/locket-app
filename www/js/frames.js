// Khung PhotoBooth có sẵn và khung người dùng tự thêm (cất trong máy bằng IndexedDB).
import { canvasOf, loadImage } from './media.js';

export const SIZE = 1080;
export const THEMES = [
  ['noel', '🎄 Giáng sinh'], ['tet', '🧧 Tết 2027'], ['may', '☁️ Ngày thật xinh'], ['dau', '🍓 Ngọt như dâu'],
  ['long', '🦖 Khủng long nhí'], ['trang', '🌙 Dưới ánh trăng'], ['so', '📒 Hội bạn thân'], ['phim', '🎞️ Phim nhựa'],
];
export const LAYOUTS = [[4, '4 ảnh'], [2, '2 ảnh dọc'], [1, '1 ảnh']];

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
    const seen = new Uint8Array(SIZE * SIZE), queue = new Int32Array(SIZE * SIZE), found = [];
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
      if (end > SIZE * SIZE * 0.02 && end > box * 0.55) found.push({ rect: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], pixels: queue.slice(0, end) });
    }
    return found;
  };
  let windows = find(p => data[p + 3] < 128);
  if (!windows.length) {
    windows = find(p => data[p] > 236 && data[p + 1] > 236 && data[p + 2] > 236);
    for (const { pixels: list } of windows) for (const n of list) data[n * 4 + 3] = 0;
    context.putImageData(pixels, 0, 0);
  }
  if (!windows.length) throw new Error('Không thấy ô đặt ảnh. Khung cần có ô trong suốt (PNG) hoặc ô trắng.');
  if (windows.length > 9) throw new Error('Khung có quá nhiều ô (tối đa 9).');
  const rectangles = windows.map(o => o.rect);
  // Xếp theo hàng từ trên xuống, trong hàng từ trái sang.
  const rows = [];
  for (const rect of rectangles.sort((a, b) => a[1] + a[3] / 2 - b[1] - b[3] / 2)) {
    const row = rows.find(r => Math.abs(r[0][1] + r[0][3] / 2 - rect[1] - rect[3] / 2) < Math.min(r[0][3], rect[3]) / 2);
    if (row) row.push(rect); else rows.push([rect]);
  }
  return { overlay, area: [left, top, w, h], rectangles: rows.flatMap(row => row.sort((a, b) => a[0] - b[0])) };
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
    const entry = { id: `toi-${Date.now()}`, at: Date.now(), slots: frame.rectangles.length, png: bytes };
    await store('readwrite', s => s.put(entry));
    return entry;
  },
};
