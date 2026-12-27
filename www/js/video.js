// Dựng, cắt và trang trí video ngay trong trình duyệt bằng WebCodecs. Bản web dùng để đăng bài; cả app lẫn web dùng để trang trí video và lưu bài về máy.
import { toast } from './ui.js';

let library;
const kit = () => (library ??= import('../vendor/mediabunny.js').catch(error => { library = undefined; throw error; }));
const NEED = 'Máy này chưa ghép được video. Cần iPhone iOS 16.4 trở lên, hoặc Chrome mới trên Android.';
/** Máy này có in được khung, hiệu ứng và màu lên video không. */
export const canDress = () => typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
let awake = null, holds = 0;
/** Giữ màn hình sáng trong lúc dựng; nhiều việc chồng nhau thì việc cuối xong mới thả. */
async function hold(on) {
  holds = Math.max(0, holds + (on ? 1 : -1));
  try { if (on) awake ??= await navigator.wakeLock?.request('screen'); else if (!holds) { await awake?.release(); awake = null; } } catch (_) { /* máy không cho thì thôi */ }
}
const need = () => { if (typeof VideoEncoder === 'undefined') throw new Error(NEED); };

/** Ghép từng canvas thành video. Biết trước độ dài nên chọn luôn mức nén vừa dưới trần, khỏi nén hai lần. */
export async function startWriter({ fps, seconds, maxBytes, most = 6_000_000 }) {
  need();
  const { Output, Mp4OutputFormat, BufferTarget, VideoSampleSource, VideoSample } = await kit();
  const bitrate = Math.round(Math.min(most, maxBytes * 8 * 0.92 / seconds));
  const source = new VideoSampleSource({ codec: 'avc', bitrate, keyFrameInterval: 5 });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  hold(true);
  let frame = 0;
  return {
    /** Khung hình được chụp lại ngay khi gọi, nên giao diện vẽ khung kế tiếp được liền. key: true thì ghi trọn hình này cho nét, false thì chỉ ghi phần khác hình trước; không nói gì thì cứ 5 giây ghi trọn một hình. */
    async add(canvas, key) {
      const sample = new VideoSample(canvas, { timestamp: frame++ / fps, duration: 1 / fps });
      try { await source.add(sample, key === undefined ? undefined : { keyFrame: key }); } finally { sample.close(); }
    },
    async finish() {
      try { await output.finalize(); return new Blob([output.target.buffer], { type: 'video/mp4' }); } finally { hold(false); }
    },
    async cancel() { hold(false); await output.cancel().catch(() => {}); },
  };
}

/**
 * Cắt vuông và nén một video. Trả về { blob, thumbnail, duration }.
 * stamp(ctx, cạnh, giây, put): tự vẽ từng khung hình; put(ctx) đặt hình gốc đã cắt vuông lên canvas nào cũng được.
 * least: cạnh nhỏ nhất của video làm ra, để hình và chữ in lên một video cỡ nhỏ vẫn nét. stopped(): trả về true thì dừng ngay.
 */
export async function cropBlob(blob, { zoom = 1, x = 0.5, y = 0.5, maxBytes, most = 6_000_000, least = 0, side: cap = 1080, onProgress, stamp, stopped }) {
  need();
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, CanvasSink, MP4, QTFF, WEBM, canEncodeAudio } = await kit();
  const open = source => new Input({ source: new BlobSource(source), formats: [MP4, QTFF, WEBM] });
  hold(true);
  const input = open(blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('Tệp không có hình');
    const sound = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    const width = await track.getDisplayWidth(), height = await track.getDisplayHeight();
    const side = Math.min(width, height) / Math.max(1, Math.min(4, zoom));
    const left = Math.max(0, Math.min(width - side, x * width - side / 2)), top = Math.max(0, Math.min(height - side, y * height - side / 2));
    const upright = await track.getRotation() === 0 && !await track.getFlip(); // video không phải xoay thì tự cắt lúc vẽ, bớt một lần chép hình
    const aac = Boolean(sound && await sound.getCodec() === 'aac');
    const silent = Boolean(sound && !aac && !await canEncodeAudio('aac').catch(() => false));
    if (silent) toast('Máy này không giữ được tiếng, video sẽ không có tiếng.');
    const voice = silent ? 0 : sound ? (aac ? (await sound.computePacketStats(200)).averageBitrate : 96_000) : 0;
    let bitrate = Math.min(most, maxBytes * 8 * 0.92 / duration - voice);
    if (bitrate < 120_000) throw new Error('Video quá dài để nén dưới 6 MB. Hãy cắt ngắn trước.');

    for (let attempt = 0; attempt < 3; attempt++, bitrate *= 0.7) {
      const largest = Math.min(cap, bitrate < 350_000 ? 480 : bitrate < 700_000 ? 720 : 1080);
      const target = Math.floor(Math.min(largest, Math.max(side, least)) / 2) * 2;
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const rate = (await track.computePacketStats(100)).averagePacketRate;
      const board = stamp && Object.assign(document.createElement('canvas'), { width: target, height: target }), ctx = board?.getContext('2d', { alpha: false });
      const job = await Conversion.init({
        input, output, tracks: 'primary', showWarnings: false, tags: {}, // không giữ vị trí hay tên máy có trong tệp gốc
        video: {
          ...(stamp && upright ? { processedWidth: target, processedHeight: target } : { crop: { left: Math.round(left), top: Math.round(top), width: Math.floor(side), height: Math.floor(side) }, width: target, height: target, fit: 'fill' }), codec: 'avc', bitrate: Math.round(bitrate), keyFrameInterval: 3, forceTranscode: true, ...(rate > 31 && { frameRate: 30 }),
          ...(stamp && { process: sample => {
            if (stopped?.()) throw Object.assign(new Error('Đã hủy'), { kind: 'cancelled' });
            const k = sample.displayWidth / width, from = upright ? [left * k, top * k, side * k, side * k] : [];
            stamp(ctx, target, Math.max(0, sample.timestamp), canvas => sample.draw(canvas, ...from, 0, 0, target, target));
            return board;
          } }),
        },
        audio: aac ? {} : { codec: 'aac', bitrate: 96_000, discard: silent },
      });
      if (!job.isValid) throw new Error('Máy này không đọc được video. Thử quay lại bằng định dạng khác.');
      if (onProgress) job.onProgress = value => onProgress(value);
      await job.execute();
      const made = new Blob([output.target.buffer], { type: 'video/mp4' });
      if (made.size > maxBytes) continue;
      const still = open(made);
      try {
        const sink = new CanvasSink(await still.getPrimaryVideoTrack());
        const { canvas } = await sink.getCanvas(Math.min(1, duration / 2));
        const thumbnail = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 }) : await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
        return { blob: made, thumbnail, duration };
      } finally { still.dispose(); }
    }
    throw new Error('Không nén được video xuống dưới 6 MB');
  } finally { input.dispose(); hold(false); }
}
