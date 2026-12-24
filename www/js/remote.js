// Hiện ảnh và video nằm trong kho của Locket. Trình duyệt tải thẳng từ kho, khỏi đi vòng;
// không được thì thử địa chỉ còn lại của kho, cuối cùng mới nhờ phần native (bản web: máy chủ trung gian) tải hộ.
const STORE = 'firebasestorage.googleapis.com', CDN = 'cdn.locketcamera.com';
const swap = (url, host) => { const next = new URL(url); next.hostname = host; return next.href; };
const other = url => swap(url, new URL(url).hostname === CDN ? STORE : CDN);

let locket = null;
const good = { photo: 0, clip: 0 };   // cách vừa tải được, lần sau thử trước
export const initRemote = value => { locket = value; };

/** Thử lần lượt các cách cho tới khi open(src) nhận được. */
async function reach(kind, ways, open) {
  const order = [good[kind], 0, 1, 2].filter((way, i, all) => all.indexOf(way) === i);
  for (const way of order) {
    const src = await ways[way]();
    if (src === null) return false;            // người dùng đã đi chỗ khác
    if (src && await open(src)) { good[kind] = way; return true; }
  }
  return false;
}

/** Gắn ảnh vào thẻ img. Trả về true khi ảnh đã hiện được. Thẻ đổi sang ảnh khác thì tự bỏ. */
export function loadPhoto(img, url) {
  const mine = img.wanted = {}, alive = () => img.wanted === mine;
  const open = src => new Promise(resolve => {
    const timer = setTimeout(() => done(false), 30_000);
    const done = ok => { clearTimeout(timer); img.onload = img.onerror = null; resolve(ok); };
    img.onload = () => done(img.naturalWidth > 0);
    img.onerror = () => done(false);
    img.src = src;
  });
  const when = make => () => (alive() ? make() : null);
  return reach('photo', [when(() => url), when(() => other(url)), when(async () => (await locket.image(swap(url, STORE))) || '')], async src => alive() && await open(src) && alive());
}
/**
 * Ảnh tải hẳn về máy rồi mới mở, để vẽ lên canvas xong vẫn ghép được thành video:
 * ảnh gắn thẳng từ kho của Locket thì trình duyệt không cho đọc lại điểm ảnh.
 */
export async function cleanPhoto(url) {
  const data = await locket.image(swap(url, STORE));
  if (!data) throw new Error('Chưa tải được ảnh này.');
  const image = new Image();
  image.src = data;
  await image.decode();
  return image;
}
/** Bỏ ảnh khỏi thẻ để trả bộ nhớ. */
export function dropPhoto(img) { img.wanted = null; img.onload = img.onerror = null; img.removeAttribute('src'); }

/** Gắn video vào thẻ video rồi chạy. Trả về 'playing', 'tap' khi máy đòi chạm mới cho chạy (chế độ tiết kiệm pin), hoặc '' khi không mở được. */
export async function loadClip(video, url) {
  const mine = video.wanted = {}, alive = () => video.wanted === mine;
  let outcome = '';
  const open = src => new Promise(resolve => {
    const timer = setTimeout(() => done(''), 30_000);
    const done = value => { clearTimeout(timer); video.onloadeddata = video.onerror = null; outcome = value; resolve(Boolean(value)); };
    video.onloadeddata = () => done('playing');
    video.onerror = () => done('');
    video.src = src;
    video.play().then(() => done('playing'), error => { if (error.name === 'NotAllowedError') done('tap'); });
  });
  const when = make => () => (alive() ? make() : null);
  const fetched = async () => {
    const blob = await locket.clip(url).catch(() => null);
    if (!blob || !alive()) return blob ? null : '';
    return video.borrowed = URL.createObjectURL(blob);
  };
  const ok = await reach('clip', [when(() => url), when(() => other(url)), when(fetched)], async src => alive() && await open(src) && alive());
  return ok ? outcome : '';
}
export function dropClip(video) {
  video.wanted = null;
  video.onloadeddata = video.onerror = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (video.borrowed) URL.revokeObjectURL(video.borrowed);
  video.borrowed = null;
}

/* ---------- Ảnh thu nhỏ ---------- */
// Ảnh gốc to hơn 1000 điểm; để nguyên vài chục tấm trong lưới thì máy hết bộ nhớ. Mỗi lần chỉ mở vài tấm, vẽ nhỏ lại rồi bỏ ảnh gốc.
const LANES = 3;
const waiting = [];
let working = 0;
function pump() {
  while (working < LANES && waiting.length) {
    const job = waiting.shift();
    if (job.cancelled) { job.resolve(false); continue; }
    working++;
    job.run().catch(() => false).then(ok => { working--; job.resolve(ok); pump(); });
  }
}
/** Vẽ ảnh thu nhỏ vào canvas. Trả về { done, cancel }: done là true khi vẽ được, cancel để bỏ khi chưa tới lượt. */
export function drawThumb(canvas, url) {
  const job = { cancelled: false };
  job.run = async () => {
    const photo = new Image();
    photo.decoding = 'async';
    if (!await loadPhoto(photo, url)) return false;
    const side = Math.min(photo.naturalWidth, photo.naturalHeight), ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    dropPhoto(photo);
    return true;
  };
  job.done = new Promise(resolve => { job.resolve = resolve; });
  waiting.push(job);
  pump();
  return { done: job.done, cancel: () => { job.cancelled = true; } };
}
