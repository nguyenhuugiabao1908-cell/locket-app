// Đọc ảnh/video, cắt vuông theo vị trí + mức phóng, mã hóa WebP.
import factory from '../vendor/webp_enc.js';
import { bytesToBase64 } from './bridge.js';

export const MAX_IMAGE = 20 * 1024 * 1024;
export const MAX_VIDEO = 120 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;

// Cùng tham số với Pillow: WEBP quality=85.
const WEBP = {
  quality: 85, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60,
  filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0,
  preprocessing: 0, autofilter: 0, partition_limit: 0, alpha_compression: 1, alpha_filtering: 1,
  alpha_quality: 100, lossless: 0, exact: 0, image_hint: 0, emulate_jpeg_size: 0, thread_level: 0,
  low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0,
};
let encoder;

export async function encodeWebp(canvas) {
  encoder ||= factory({ noInitialRun: true });
  const module = await encoder;
  const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const bytes = module.encode(data, width, height, WEBP);
  if (!bytes) throw new Error('Không nén được ảnh.');
  return { base64: bytesToBase64(new Uint8Array(bytes)), size: bytes.length };
}

export function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Trả về nguồn vẽ được lên canvas, đã xoay đúng theo EXIF. GIF dùng khung hình đầu. */
export async function loadImage(blob) {
  if (blob.size > MAX_IMAGE) throw new Error('Ảnh vượt giới hạn 20 MB.');
  if (!blob.size) throw new Error('Tệp đã chọn trống.');
  let source;
  try {
    if (blob.type === 'image/gif') {
      source = await createImageBitmap(blob);
    } else {
      source = new Image();
      source.src = URL.createObjectURL(blob);
      await source.decode();
    }
  } catch (_) {
    throw new Error('Không đọc được ảnh. Hãy chọn ảnh khác.');
  }
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) throw new Error('Không đọc được ảnh. Hãy chọn ảnh khác.');
  if (width * height > MAX_PIXELS) throw new Error('Ảnh quá lớn (tối đa 40 triệu điểm ảnh).');
  return { element: source, width, height };
}

export function loadVideo(blob) {
  if (blob.size > MAX_VIDEO) return Promise.reject(new Error('Video vượt giới hạn 120 MB.'));
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    const timer = setTimeout(() => fail(), 15000);
    const fail = () => {
      clearTimeout(timer);
      reject(new Error('Không đọc được video. Hãy chọn video MP4 hoặc MOV khác.'));
    };
    video.onloadedmetadata = () => {
      if (!video.videoWidth || !(video.duration > 0)) return fail();
      const done = () => {
        clearTimeout(timer);
        video.ondurationchange = null;
        resolve({ element: video, width: video.videoWidth, height: video.videoHeight });
      };
      if (Number.isFinite(video.duration)) return done();
      // Video vừa quay trên Chrome chưa ghi độ dài: tua thật xa để trình duyệt tự tính.
      video.ondurationchange = () => { if (Number.isFinite(video.duration)) { video.currentTime = 0; done(); } };
      setTimeout(() => { if (video.ondurationchange) { video.currentTime = 0; done(); } }, 3000);
      video.currentTime = 1e7;
    };
    video.onerror = fail;
    video.src = URL.createObjectURL(blob);
    video.load();
  });
}

/** Ô vuông nguồn ứng với mức phóng và tâm (0..1), giống crop_upload của bản web. */
export function cropRect(width, height, { zoom, x, y }) {
  const side = Math.min(width, height) / zoom;
  const cx = Math.min(Math.max(x * width, side / 2), width - side / 2);
  const cy = Math.min(Math.max(y * height, side / 2), height - side / 2);
  return { sx: cx - side / 2, sy: cy - side / 2, side, cx: cx / width, cy: cy / height };
}

/** canvas: vẽ lên canvas có sẵn. reads: còn đọc lại từng điểm ảnh, nên để canvas nằm trong bộ nhớ thường. */
export function cropToCanvas(media, crop, edge, canvas = null, reads = false) {
  const { sx, sy, side } = cropRect(media.width, media.height, crop);
  const size = edge || Math.max(1, Math.min(1080, Math.round(side)));
  canvas ??= canvasOf(size, size);
  const context = canvas.getContext('2d', { willReadFrequently: reads });
  context.imageSmoothingQuality = media.element.tagName === 'VIDEO' ? 'low' : 'high'; // video vẽ lại liên tục, thu nhỏ kiểu nhanh là đủ
  context.drawImage(media.element, sx, sy, side, side, 0, 0, size, size);
  return canvas;
}
