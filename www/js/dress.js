// Trang trí video đã quay: lên màu, dán sticker, rồi in khung, caption và hiệu ứng lên từng hình. Dùng khi đăng bài và khi lưu về máy.
import { canvasOf, cropRect } from './media.js';
import { develop, isOn } from './looks.js';
import { cropBlob } from './video.js';
import * as motion from './motion.js';

/** Có thứ phải in lên hình không: khung, phông riêng, hiệu ứng. Caption thường thì để Locket hiện như mọi video khác. */
export const printed = job => Boolean(job.motion || (job.style.caption.trim() && (job.style.font || job.style.frame)));

/**
 * job: { blob, media, crop, look, style, motion, decor }. decor: lớp sticker và nét vẽ, đứng yên suốt video. print: có in caption không. peek(canvas): xem hình đang được làm.
 * Các tùy chọn còn lại chuyển cho cropBlob. Trả về { blob, thumbnail, duration }.
 */
export async function dressVideo(job, { print, peek, ...options }) {
  await motion.ready(job.style, job.motion);
  const { cx, cy } = cropRect(job.media.width, job.media.height, job.crop), lit = isOn(job.look), caption = print ? motion.createCaption(job.style) : null;
  let beat = 0, left = document.hidden, desk = null;
  const watch = () => { left ||= document.hidden; };
  const stamp = (ctx, side, time, put) => {
    if (lit) { // lên màu ở canvas nằm trong bộ nhớ thường, còn khung và hiệu ứng thì để card đồ họa vẽ
      if (desk?.width !== side) desk = canvasOf(side, side);
      const paper = desk.getContext('2d', { alpha: false, willReadFrequently: true });
      put(paper);
      ctx.drawImage(develop(desk, job.look, false, beat), 0, 0);
    } else put(ctx);
    if (job.decor) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(job.decor, 0, 0, side, side); }
    if (caption || job.motion) {
      ctx.save();
      ctx.imageSmoothingQuality = 'high';
      ctx.scale(side / motion.SIDE, side / motion.SIDE);
      motion.paintOverlay(ctx, caption, time, job.motion);
      ctx.restore();
    }
    if (beat++ % 6 === 0) peek?.(ctx.canvas);
  };
  document.addEventListener('visibilitychange', watch);
  try {
    return await cropBlob(job.blob, { zoom: job.crop.zoom, x: cx, y: cy, ...options, ...((lit || caption || job.motion || job.decor) && { stamp }), least: printed(job) || job.decor ? motion.SIDE : 0 });
  } catch (error) {
    if (left && error.kind !== 'cancelled') throw Object.assign(new Error('App bị ẩn giữa chừng nên video chưa làm xong. Giữ app mở rồi thử lại nhé.'), { kind: 'hidden' });
    throw error;
  } finally {
    caption?.dispose?.();
    document.removeEventListener('visibilitychange', watch);
  }
}
