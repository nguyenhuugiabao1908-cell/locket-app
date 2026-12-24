// Lịch sử gửi bài và kho ảnh, lưu trên máy.
const HISTORY = 'history.v1';
const LIMIT = 2000;
export const RECIPIENTS = { self: 'Chỉ mình tôi', friends: 'Bạn bè', one: 'Gửi riêng một người', some: 'Bạn bè được chọn' };
export const OUTCOMES = {
  sending: 'Đang xử lý', confirmed: 'Đã gửi (máy chủ xác nhận)', rejected: 'Máy chủ từ chối',
  unknown: 'Chưa xác định · mở Locket kiểm tra', not_sent: 'Chưa gửi · lỗi khi tải lên',
  invalid_media: 'Chưa gửi · lỗi tệp',
};

const read = () => {
  try { const rows = JSON.parse(localStorage.getItem(HISTORY)); return Array.isArray(rows) ? rows : []; } catch (_) { return []; }
};
const write = rows => {
  try { localStorage.setItem(HISTORY, JSON.stringify(rows.slice(0, LIMIT))); } catch (_) { /* hết chỗ: bỏ qua */ }
};

export const history = {
  /** Lần mở app mới: việc còn "đang xử lý" nghĩa là app đã bị tắt giữa chừng. */
  recover() { write(read().map(r => (r.outcome === 'sending' ? { ...r, outcome: 'unknown' } : r))); },
  /** crowd: { count, names } khi gửi cho nhóm bạn tự chọn. */
  start(actor, media, recipient, crowd) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    write([{ id, actor, media, recipient, ...(crowd && { crowd }), at: new Date().toISOString(), outcome: 'sending' }, ...read()]);
    return id;
  },
  finish(id, outcome) { write(read().map(r => (r.id === id ? { ...r, outcome } : r))); },
  list(actor) { return read().filter(r => r.actor === actor); },
  remove(id) { write(read().filter(r => r.id !== id)); },
  clear(actor) { write(read().filter(r => r.actor !== actor)); },
};

/** Kho ảnh trong máy (IndexedDB), mỗi kho một tên. Mỗi mục là một đối tượng có id. */
export function shelf(name) {
  const open = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(name, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function run(mode, work) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(name, mode), request = work(transaction.objectStore(name));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } finally { db.close(); }
  }
  return { async all() { try { return await run('readonly', s => s.getAll()); } catch (_) { return []; } }, put: entry => run('readwrite', s => s.put(entry)), remove: id => run('readwrite', s => s.delete(id)) };
}
