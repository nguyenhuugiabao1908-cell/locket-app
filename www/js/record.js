// Quay video ngay trên khung ngắm, dùng chung cho app và web.
// Hình được vẽ lại lên một canvas vuông rồi mới ghi: đúng như đang thấy (lật gương, zoom), đổi camera giữa chừng được,
// và không bị xoay ngang khi cầm máy nghiêng.
import { canvasOf } from './media.js';

export const LONGEST = 60; // giây
const SIDE = 1080;
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const typeOf = () => (typeof MediaRecorder === 'undefined' ? null : TYPES.find(type => MediaRecorder.isTypeSupported(type)));
export const canRecord = () => Boolean(typeOf() && HTMLCanvasElement.prototype.captureStream);

/** source: thẻ video của khung ngắm. camera: { ready, facing, view() } của createCamera. */
export function createRecorder(source, camera) {
  let now = null; // lượt quay hiện tại
  const release = job => {
    cancelAnimationFrame(job.frame);
    job.mic?.getTracks().forEach(track => track.stop());
    job.stream?.getTracks().forEach(track => track.stop());
    job.canvas?.remove();
  };
  return {
    get active() { return Boolean(now); },
    /** Xin micro. Trả về null khi không được phép; lúc đó vẫn quay, chỉ là không có tiếng. */
    async microphone() {
      try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (_) { return null; }
    },
    /** Bắt đầu quay. Xong khi máy thật sự đã ghi. */
    start(mic) {
      const job = now = { mic, parts: [], frame: 0, from: 0, seconds: 0 };
      const canvas = job.canvas = canvasOf(SIDE, SIDE);
      canvas.className = 'recording-canvas'; // Safari chỉ ghi đều khi canvas nằm trong trang
      document.body.append(canvas);
      const ctx = canvas.getContext('2d', { alpha: false });
      let due = 0;
      const paint = time => {
        job.frame = requestAnimationFrame(paint);
        if (time < due - 4 || !camera.ready) return; // trung bình 30 hình mỗi giây; đang đổi camera thì giữ hình cũ
        due = Math.max(due + 1000 / 30, time);
        const view = camera.view(), side = Math.min(view.width, view.height);
        ctx.setTransform(camera.facing === 'user' ? -1 : 1, 0, 0, 1, camera.facing === 'user' ? SIDE : 0, 0);
        ctx.drawImage(source, view.x + (view.width - side) / 2, view.y + (view.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
      };
      paint(performance.now());
      return new Promise((resolve, reject) => {
        try {
          job.stream = canvas.captureStream(); // ghi mỗi lần vẽ; đặt số hình cố định thì Safari canh nhịp riêng và rớt hình
          const recorder = job.recorder = new MediaRecorder(new MediaStream([...job.stream.getVideoTracks(), ...(mic?.getAudioTracks() || [])]), { mimeType: typeOf(), videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 });
          recorder.ondataavailable = event => { if (event.data.size) job.parts.push(event.data); };
          recorder.onstart = () => { job.from = performance.now(); resolve(); };
          recorder.onerror = event => { release(job); if (now === job) now = null; reject(event.error || new Error('Máy không quay được video.')); };
          recorder.start(1000);
        } catch (error) { release(job); now = null; reject(error); }
      });
    },
    get seconds() { return now?.from ? (performance.now() - now.from) / 1000 : 0; },
    /** Dừng và trả về { blob, seconds, sound }. */
    stop() {
      const job = now;
      if (!job) return Promise.resolve(null);
      now = null;
      const seconds = job.from ? (performance.now() - job.from) / 1000 : 0;
      return new Promise(resolve => {
        const done = () => { release(job); resolve({ blob: new Blob(job.parts, { type: (job.parts[0]?.type || job.recorder.mimeType).split(';')[0] }), seconds, sound: Boolean(job.mic) }); };
        if (job.recorder.state === 'inactive') return done();
        job.recorder.onstop = done;
        job.recorder.stop();
      });
    },
  };
}
