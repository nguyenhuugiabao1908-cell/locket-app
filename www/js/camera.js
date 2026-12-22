// Camera dùng chung cho màn chụp chính và PhotoBooth.
import { canvasOf } from './media.js';

export function createCamera(video, { onStart = () => {}, onError = () => {} } = {}) {
  let stream = null;
  let request = 0;
  const release = () => { stream?.getTracks().forEach(track => track.stop()); stream = null; };
  return {
    facing: 'user',
    get ready() { return Boolean(stream && video.videoWidth); },
    /** Đổi mỗi lần bật, tắt hoặc đổi camera; dùng để bỏ việc đang dở. */
    get token() { return request; },
    async start() {
      const mine = ++request;
      release();
      onStart();
      try {
        const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 1440 }, height: { ideal: 1440 } }, audio: false });
        if (mine !== request) return next.getTracks().forEach(track => track.stop());
        stream = next;
        video.srcObject = next;
        video.classList.toggle('mirror', this.facing === 'user');
        await video.play().catch(() => {});
      } catch (_) {
        if (mine === request) onError();
      }
    },
    stop() {
      request++;
      release();
      video.srcObject = null;
    },
    flip() {
      this.facing = this.facing === 'user' ? 'environment' : 'user';
      return this.start();
    },
    /** Chụp khung hình hiện tại, lật gương như đang thấy. square: cắt vuông ở giữa. */
    grab(square) {
      const { videoWidth, videoHeight } = video;
      const side = Math.min(videoWidth, videoHeight);
      const [w, h] = square ? [side, side] : [videoWidth, videoHeight];
      const scale = Math.min(1, 1440 / Math.min(w, h));
      const shot = canvasOf(Math.round(w * scale), Math.round(h * scale));
      const ctx = shot.getContext('2d');
      if (this.facing === 'user') { ctx.translate(shot.width, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, (videoWidth - w) / 2, (videoHeight - h) / 2, w, h, 0, 0, shot.width, shot.height);
      return { element: shot, width: shot.width, height: shot.height };
    },
  };
}
