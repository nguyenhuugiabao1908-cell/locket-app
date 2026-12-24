// Ô ảnh nhỏ: bài mới nhất của bạn bè nằm trong một khung, như tiện ích của Locket. Dùng trong Menu và màn "Khung và tiện ích".
// Ngoài màn hình chính thì ios/App/TienIch/MiniArt.swift vẽ y như vậy, theo cùng số đo trong mini/khung.json.
import { el } from './ui.js';
import { canvasOf } from './media.js';
import { face } from './people.js';
import { drawThumb } from './remote.js';

const FLAME = '<svg viewBox="0 0 24 24"><path d="M12.4 2.2c.5 3.5 6.1 5.7 6.1 11.7a6.5 6.5 0 0 1-13 0c0-2.2 1-3.9 2.3-5.2.1 1.7.8 2.7 1.8 3.1-.5-3.6.5-7.2 2.8-9.6z"/></svg>';
const percent = value => `${(value * 100).toFixed(2)}%`;

/** [{ id, name, win: [x, y, rộng, cao, bo góc], inset: [trên, phải, dưới, trái, phải của caption], foot, hash }], tính theo cạnh ô. */
export let frames = [];
let loading = null;
export const loadFrames = () => (loading ??= fetch('mini/khung.json').then(r => r.json()).then(list => { frames = list; }).catch(() => { loading = null; }));
export const frameOf = id => frames.find(frame => frame.id === id) || null;
let small = null;
/** Hình nhỏ của mọi khung nằm chung một tấm mini/nho.webp, bốn khung một hàng, theo thứ tự trong khung.json. */
const smallFrames = () => (small ??= new Promise((resolve, reject) => { const image = new Image(); image.src = 'mini/nho.webp'; image.decode().then(() => resolve(image), error => { small = null; reject(error); }); }));

/* Mọi ô cùng hiện một tấm ảnh, nên chỉ tải và thu nhỏ một lần. */
const shot = { id: null, canvas: canvasOf(640, 640), ready: false, job: null };
const waiting = new Set();
function wantShot(post, draw) {
  if (shot.id !== post.id) {
    shot.job?.cancel();
    Object.assign(shot, { id: post.id, ready: false });
    waiting.clear();
    const job = shot.job = drawThumb(shot.canvas, post.photo || '');
    job.done.then(ok => {
      if (shot.job !== job) return;
      shot.ready = ok;
      if (ok) for (const paint of waiting) paint(); else shot.id = null; // lần sau thử lại
      waiting.clear();
    });
  }
  if (shot.ready) draw(); else waiting.add(draw);
}
/** Gọi khi đăng xuất: bỏ ảnh đang giữ. */
export function forgetShot() {
  shot.job?.cancel();
  Object.assign(shot, { id: null, ready: false, job: null });
  waiting.clear();
  shot.canvas.getContext('2d').clearRect(0, 0, 640, 640);
}

export class Mini {
  /** size: cạnh ảnh theo điểm ảnh thật. plain: chỉ ảnh và khung, dùng làm mẫu nhỏ trong bảng chọn. */
  constructor(node, { size = 420, plain = false } = {}) {
    this.node = node;
    this.plain = plain;
    this.shown = null;
    this.photo = canvasOf(size, size);
    this.cover = Object.assign(plain ? canvasOf(300, 300) : el('img', { alt: '', draggable: false }), { className: 'glance-frame', hidden: true });
    this.streak = el('span', { className: 'glance-streak', hidden: true });
    this.count = el('b', { className: 'glance-count', hidden: true });
    this.foot = el('span', { className: 'glance-foot', hidden: true });
    node.classList.add('glance');
    node.append(this.photo, this.cover, ...(plain ? [] : [this.streak, this.count, this.foot]));
  }

  /** post: null khi chưa có bài. streak: { count, today }. frame: một khung trong frames, hoặc null là để trống viền. */
  paint({ post = null, who = null, streak = null, count = 0, frame = null, tall = false }) {
    const { node } = this, [x, y, w, h] = frame?.win || [0, 0, 1, 1], [top, right, bottom, left, stop] = frame?.inset || [0.057, 0.057, 0.057, 0.057, 0.057];
    node.classList.toggle('tall', tall);
    node.classList.toggle('empty', !post);
    Object.assign(this.photo.style, { left: percent(x), top: percent(y), width: percent(w), height: percent(h) });
    const cover = frame ? `mini/${frame.id}.webp` : '';
    if (this.cover.dataset.cover !== cover) {
      this.cover.dataset.cover = cover;
      this.cover.hidden = !cover;
      if (cover && !this.plain) this.cover.src = cover;
      if (cover && this.plain) {
        const at = frames.indexOf(frame), ink = this.cover.getContext('2d');
        smallFrames().then(image => { if (this.cover.dataset.cover === cover) { ink.clearRect(0, 0, 300, 300); ink.drawImage(image, at % 4 * 300, Math.floor(at / 4) * 300, 300, 300, 0, 0, 300, 300); } }, () => { this.cover.dataset.cover = ''; });
      }
    }
    if (this.shown !== (post?.id || '')) {
      this.shown = post?.id || '';
      node.classList.add('loading');
      const paper = this.photo.getContext('2d');
      paper.clearRect(0, 0, this.photo.width, this.photo.height);
      if (post) wantShot(post, () => { if (this.shown === post.id) { paper.imageSmoothingQuality = 'high'; paper.drawImage(shot.canvas, 0, 0, this.photo.width, this.photo.height); node.classList.remove('loading'); } });
    }
    if (this.plain) return;
    this.streak.hidden = !(streak?.count > 0);
    if (streak?.count > 0) { this.streak.innerHTML = FLAME; this.streak.append(String(streak.count)); this.streak.classList.toggle('lit', streak.today); }
    this.count.hidden = !count;
    this.count.textContent = count > 99 ? '99+' : count;
    for (const node of [this.streak, this.count]) node.style.top = percent(top);
    this.streak.style.left = percent(left);
    this.count.style.right = percent(right);
    this.foot.hidden = !post;
    if (!post) return;
    const { caption } = post, words = caption?.text || who?.name || 'Bạn Locket', text = el('span', { className: 'glance-words', textContent: `${caption?.icon ? `${caption.icon} ` : ''}${words}` });
    const paper = frame?.foot, colors = caption?.colors || [];
    if (paper) Object.assign(this.foot.style, { left: percent(paper[0]), right: percent(1 - paper[0] - paper[2]), top: percent(paper[1]), bottom: percent(1 - paper[1] - paper[3]) });
    else Object.assign(this.foot.style, { left: percent(left), right: percent(stop ?? right), top: '', bottom: percent(bottom) });
    this.foot.classList.toggle('paper', Boolean(paper));
    if (colors.length && !paper) { text.style.background = colors.length > 1 ? `linear-gradient(${colors.join(',')})` : colors[0]; text.style.color = caption.color; }
    this.foot.replaceChildren(face(who || { name: '?' }), text);
    if (text.scrollWidth > text.clientWidth) { // hơi dài thì bớt lề, thu chữ lại cho vừa; dài hẳn mới cắt bớt
      text.classList.add('tight');
      const pad = 2 * parseFloat(getComputedStyle(text).paddingLeft), fit = Math.min(1, (text.clientWidth - pad) / (text.scrollWidth - pad) * .985);
      text.style.setProperty('--fit', fit * (paper ? 12.6 : 11.2) > 8.3 ? fit.toFixed(3) : .92);
    }
  }
}
