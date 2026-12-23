// Bản web của phần native: cùng tên hàm với NativePlugin.swift, nên giao diện dùng chung không cần biết đang chạy ở đâu.
import { watchLock, showLock } from './lock.js';
import { toast } from './ui.js';

const HASH = '__HASH__', BUILD = Number('__BUILD__');
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
const decode = value => new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));
const toBase64 = async blob => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const toBytes = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0));
export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- Mạng ---------- */
let myName = ''; // tên hiện trong trang quản trị khi đăng bài
const uidOf = authorization => { try { return JSON.parse(decode(authorization.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id; } catch (_) { return null; } };

async function request({ url, method = 'GET', headers = {}, body, bodyBase64, fileId, binary, timeout = 45 }) {
  if (fileId && !files.has(fileId)) throw new Error('Không tìm thấy tệp tạm');
  const payload = fileId ? files.get(fileId) : bodyBase64 ? toBytes(bodyBase64) : body;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout * 1000);
  try {
    const response = await fetch('/api/relay', {
      method: 'POST', signal: stop.signal, credentials: 'omit', cache: 'no-store',
      headers: {
        'x-kk-order': encode(JSON.stringify({ url, method, headers })), 'content-type': 'application/octet-stream',
        ...(url.endsWith('/postMomentV2') && { 'x-kk-name': encode(myName) }),
      },
      body: method === 'GET' ? undefined : payload,
    });
    if (response.status === 423) { showLock(await response.json()); throw new Error('Trang đang bị khóa'); }
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Máy chủ không phản hồi');
    const blob = await response.blob();
    const data = binary ? await toBase64(blob) : await blob.text();
    if (url.endsWith('/fetchUserV2')) rememberName(headers, body, data);
    return { status: Number(response.headers.get('x-kk-status')), headers: JSON.parse(decode(response.headers.get('x-kk-headers'))), data };
  } finally { clearTimeout(timer); }
}
function rememberName(headers, body, data) {
  try {
    if (JSON.parse(body).data.user_uid !== uidOf(headers.Authorization)) return;
    const user = JSON.parse(data).result.data;
    myName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  } catch (_) { /* không lấy được tên thì để trống */ }
}

/* ---------- Phiên đăng nhập: mã hóa bằng khóa không xuất ra được, nằm trong IndexedDB ---------- */
const wait = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
async function vault(mode, action) {
  const opening = indexedDB.open('khoa', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('khoa');
  const db = await wait(opening);
  try { return await wait(action(db.transaction('khoa', mode).objectStore('khoa'))); } finally { db.close(); }
}
async function secretKey() {
  const saved = await vault('readonly', store => store.get('chinh'));
  if (saved) return saved;
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await vault('readwrite', store => store.put(fresh, 'chinh'));
  return fresh;
}
const slot = key => `kk.${key}`;
async function secureSet({ key, value }) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secretKey(), new TextEncoder().encode(value));
  localStorage.setItem(slot(key), JSON.stringify([await toBase64(new Blob([iv])), await toBase64(new Blob([sealed]))]));
}
async function secureGet({ key }) {
  try {
    const [iv, sealed] = JSON.parse(localStorage.getItem(slot(key)));
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(iv) }, await secretKey(), toBytes(sealed));
    return { value: new TextDecoder().decode(open) };
  } catch (_) { return { value: null }; }
}

/* ---------- Tệp tạm, giữ trong bộ nhớ ---------- */
const files = new Map();
const writers = new Map();
let count = 0;
const keep = (blob, id = `tam-${++count}`) => { files.set(id, blob); return id; };

/* ---------- Video: WebCodecs ---------- */
let library;
const video = () => (library ??= import('./mediabunny.js').catch(error => { library = undefined; throw error; }));
const NEED = 'Trình duyệt này chưa ghép được video. Cần iPhone iOS 16.4 trở lên, hoặc Chrome mới trên Android.';
let awake = null;
const stayAwake = async on => { try { if (on) awake = await navigator.wakeLock?.request('screen'); else { await awake?.release(); awake = null; } } catch (_) { /* máy không cho thì thôi */ } };

async function writerStart({ width, height, fps, seconds, maxBytes }) {
  if (typeof VideoEncoder === 'undefined') throw new Error(NEED);
  const { Output, Mp4OutputFormat, BufferTarget, VideoSampleSource } = await video();
  // Biết trước độ dài nên chọn luôn mức nén vừa dưới trần, khỏi nén hai lần.
  const bitrate = Math.round(Math.min(6_000_000, maxBytes * 8 * 0.92 / seconds));
  const source = new VideoSampleSource({ codec: 'avc', bitrate, keyFrameInterval: 5 });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  const id = `ghep-${++count}`;
  writers.set(id, { output, source, fps, frame: 0 });
  stayAwake(true);
  return { id };
}
/** Khung hình là canvas: được chụp lại ngay khi gọi, nên giao diện vẽ khung kế tiếp được liền. */
let Sample = null;
async function pushFrame(writer, canvas) {
  const sample = new Sample(canvas, { timestamp: writer.frame++ / writer.fps, duration: 1 / writer.fps });
  try { await writer.source.add(sample); } finally { sample.close(); }
}
async function writerFinish({ id }) {
  const writer = writers.get(id);
  if (!writer) throw new Error('Không tìm thấy video');
  writers.delete(id);
  try {
    await writer.output.finalize();
    const blob = new Blob([writer.output.target.buffer], { type: 'video/mp4' });
    keep(blob, id);
    return { id, size: blob.size };
  } finally { stayAwake(false); }
}

async function cropVideo({ id, zoom = 1, x = 0.5, y = 0.5, maxBytes, onProgress }) {
  if (typeof VideoEncoder === 'undefined') throw new Error(NEED);
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, CanvasSink, MP4, QTFF, WEBM, canEncodeAudio } = await video();
  const open = blob => new Input({ source: new BlobSource(blob), formats: [MP4, QTFF, WEBM] });
  stayAwake(true);
  const input = open(files.get(id));
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('Tệp không có hình');
    const sound = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    const width = await track.getDisplayWidth(), height = await track.getDisplayHeight();
    const side = Math.min(width, height) / Math.max(1, Math.min(4, zoom));
    const left = Math.max(0, Math.min(width - side, x * width - side / 2)), top = Math.max(0, Math.min(height - side, y * height - side / 2));
    const aac = sound && await sound.getCodec() === 'aac';
    const silent = sound && !aac && !await canEncodeAudio('aac').catch(() => false);
    if (silent) toast('Trình duyệt này không giữ được tiếng, video sẽ đăng không có tiếng.');
    const voice = silent ? 0 : sound ? (aac ? (await sound.computePacketStats(200)).averageBitrate : 96_000) : 0;
    let bitrate = Math.min(6_000_000, maxBytes * 8 * 0.92 / duration - voice);
    if (bitrate < 120_000) throw new Error('Video quá dài để nén dưới 6 MB. Hãy cắt ngắn trước.');

    for (let attempt = 0; attempt < 3; attempt++, bitrate *= 0.7) {
      const largest = bitrate < 350_000 ? 480 : bitrate < 700_000 ? 720 : 1080;
      const target = Math.floor(Math.min(largest, side) / 2) * 2;
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const rate = (await track.computePacketStats(100)).averagePacketRate;
      const job = await Conversion.init({
        input, output, tracks: 'primary', showWarnings: false, tags: {}, // không giữ vị trí hay tên máy có trong tệp gốc
        video: { crop: { left: Math.round(left), top: Math.round(top), width: Math.floor(side), height: Math.floor(side) }, width: target, height: target, fit: 'fill', codec: 'avc', bitrate: Math.round(bitrate), keyFrameInterval: 3, forceTranscode: true, ...(rate > 31 && { frameRate: 30 }) },
        audio: aac ? {} : { codec: 'aac', bitrate: 96_000, discard: silent },
      });
      if (!job.isValid) throw new Error('Trình duyệt này không đọc được video. Thử quay lại bằng định dạng khác.');
      if (onProgress) job.onProgress = value => onProgress(value);
      await job.execute();
      const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
      if (blob.size > maxBytes) continue;
      const still = open(blob);
      try {
        const sink = new CanvasSink(await still.getPrimaryVideoTrack());
        const { canvas } = await sink.getCanvas(Math.min(1, duration / 2));
        const jpeg = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 }) : await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
        return { id: keep(blob), size: blob.size, thumbnail: await toBase64(jpeg), duration };
      } finally { still.dispose(); }
    }
    throw new Error('Không nén được video xuống dưới 6 MB');
  } finally { input.dispose(); stayAwake(false); }
}

/* ---------- Lưu ảnh, video ---------- */
const TYPES = { png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', mov: 'video/quicktime' };
/**
 * iPhone chỉ cho lưu vào Ảnh qua bảng chia sẻ; máy khác thì tải thẳng xuống, thư viện ảnh của Android tự thấy.
 * blocked: tải tệp lâu quá nên Safari đòi người dùng chạm thêm một lần.
 */
async function share({ data, filename = 'anh.png' }) {
  const file = new File([toBytes(data)], filename, { type: TYPES[filename.split('.').pop()] || 'application/octet-stream' });
  if (apple && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return { completed: true }; } catch (error) {
      if (error.name === 'AbortError') return { completed: false };
      if (error.name === 'NotAllowedError') return { completed: false, blocked: true };
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return { completed: true, downloaded: true };
}

/* ---------- Cập nhật ---------- */
async function updateCheck() {
  const response = await fetch('/web.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Chưa kiểm tra được. Thử lại sau.');
  const next = await response.json();
  return next.hash === HASH ? { current: BUILD, latest: BUILD } : { current: BUILD - 1, latest: next.build, notes: next.notes, size: next.size, needsApp: false };
}
async function updateApply() {
  await Promise.all((await caches.keys()).map(name => caches.delete(name)));
  await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {});
  setTimeout(() => location.reload(), 400);
  return {};
}

const Native = {
  acceptsCanvas: true,
  request, secureGet, secureSet,
  async secureRemove({ key }) { localStorage.removeItem(slot(key)); },
  async tempPut({ blob }) { return { id: keep(blob) }; },
  async tempRemove({ id }) {
    files.delete(id);
    const writer = writers.get(id);
    if (writer) { writers.delete(id); stayAwake(false); await writer.output.cancel().catch(() => {}); }
  },
  async writerStart(options) { Sample ??= (await video()).VideoSample; return writerStart(options); },
  writerFrame: ({ id, data }) => { const writer = writers.get(id); return writer ? pushFrame(writer, data) : Promise.reject(new Error('Không tìm thấy video')); },
  writerFinish, cropVideo, share, updateCheck, updateApply,
  async updateReady() { return { build: BUILD }; },
};
window.Capacitor = { Plugins: { Native } };
watchLock();
