// PhotoBooth: ghép 1, 2 hoặc 4 ảnh vào khung (chuyển từ static/photobooth.js của bản web).
import { $, el, show, ask, toast, setRange, countdown, flashOver } from './ui.js';
import { canvasOf, loadImage } from './media.js';
import { blobToBase64 } from './bridge.js';
import { saveFile } from './save.js';
import { createCamera, zoomBar } from './camera.js';

import { SIZE, THEMES, LAYOUTS, readFrame, myFrames } from './frames.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const drafts = new Map();
const canvas = () => $('boothCanvas');
let draft = null;
let catalog = null;
let onUse = () => {};
let onClose = () => {};
const pointers = new Map();

/** Khung chỉ được đọc và dò ô khi chọn tới, để mở danh sách cho nhanh. */
async function prepareFrame(id, label, source) {
  if (!drafts.has(id)) {
    const image = new Image();
    image.src = source;
    await image.decode();
    const frame = readFrame(image);
    drafts.set(id, { id, label, frame, selected: 0, slots: frame.rectangles.map(() => ({ image: null, zoom: 1, x: 0, y: 0 })) });
  }
}

const tile = (id, label, title, source) => el('button', {
  type: 'button', onclick: async event => {
    const button = event.currentTarget;
    button.classList.add('loading');
    try { await prepareFrame(id, label, source); choose(id); } catch (_) { toast('Không mở được khung này.'); }
    button.classList.remove('loading');
  },
}, el('img', { src: source, alt: '', loading: 'lazy' }), el('span', { textContent: title }));

let links = [];
async function paintMine() {
  const mine = await myFrames.list();
  links.forEach(url => URL.revokeObjectURL(url));
  links = [];
  $('boothMine').replaceChildren(
    el('button', { type: 'button', className: 'add-frame', onclick: () => $('frameInput').click() }, el('b', { textContent: '+' }), el('span', { textContent: 'Thêm khung' })),
    ...mine.map(entry => {
      const url = URL.createObjectURL(new Blob([entry.png], { type: 'image/png' }));
      links.push(url);
      return tile(entry.id, 'Khung của tôi', `${entry.slots} ô ảnh`, url);
    }));
}

function loadCatalog() {
  $('boothCatalog').replaceChildren(...THEMES.flatMap(([theme, name]) => [
    el('h4', { textContent: name }),
    el('div', { className: 'booth-grid' }, ...LAYOUTS.map(([layout, title]) => tile(`${theme}-${layout}`, `${name} · ${title}`, title, `booth/${theme}-${layout}.webp`))),
  ]));
  return paintMine();
}

function geometry(slot, [x, y, w, h]) {
  const scale = Math.max(w / slot.image.width, h / slot.image.height) * slot.zoom;
  const dw = slot.image.width * scale, dh = slot.image.height * scale;
  slot.x = clamp(slot.x, -(dw - w) / 2, (dw - w) / 2);
  slot.y = clamp(slot.y, -(dh - h) / 2, (dh - h) / 2);
  return [x + (w - dw) / 2 + slot.x, y + (h - dh) / 2 + slot.y, dw, dh];
}

function render() {
  const ctx = canvas().getContext('2d');
  $('boothShoot').textContent = draft.slots[draft.selected].image ? 'Chụp lại ô này' : 'Chụp ô này';
  ctx.fillStyle = '#fffafa';
  ctx.fillRect(0, 0, SIZE, SIZE);
  draft.frame.rectangles.forEach((rect, index) => {
    const [x, y, w, h] = rect;
    const slot = draft.slots[index];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (slot.image) ctx.drawImage(slot.image.element, ...geometry(slot, rect));
    else {
      ctx.fillStyle = index === draft.selected ? '#f3e6ff' : '#fffafa';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#725184';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '52px system-ui';
      ctx.fillText(String(index + 1), x + w / 2, y + h / 2);
    }
    ctx.restore();
  });
  ctx.drawImage(draft.frame.overlay, 0, 0);
  const filled = draft.slots.filter(s => s.image).length;
  const current = draft.slots[draft.selected];
  $('boothState').textContent = `${filled}/${draft.slots.length} ô đã có ảnh`;
  $('boothUse').disabled = $('boothSave').disabled = filled !== draft.slots.length;
  $('boothDelete').disabled = $('boothZoom').disabled = !current.image;
  $('boothDeleteAll').disabled = !filled;
  setRange($('boothZoom'), current.zoom);
  $('boothZoomValue').textContent = `${Math.round(current.zoom * 100)}%`;
  $('boothSlots').replaceChildren(...draft.slots.map((slot, i) => {
    const button = el('button', { type: 'button', textContent: `Ô ${i + 1}${slot.image ? ' ✓' : ''}`, onclick: () => { draft.selected = i; render(); } });
    button.setAttribute('aria-pressed', String(i === draft.selected));
    return button;
  }));
}

function edit(id) {
  draft = drafts.get(id);
  $('boothLibrary').hidden = true;
  $('boothEditor').hidden = false;
  $('boothName').textContent = draft.label;
  $('frameDelete').hidden = !draft.id.startsWith('toi-');
  $('boothStatus').textContent = '';
  show('booth');
  render();
  $('booth').scrollTop = 0;
}

/** Khung chưa có ảnh nào thì vào chụp luôn; đang làm dở thì mở lại chỗ căn chỉnh. */
function choose(id) {
  draft = drafts.get(id);
  if (draft.slots.some(s => s.image)) return edit(id);
  draft.selected = 0;
  shoot();
}

/* ---------- Chụp từng ô ---------- */
let camera = null;
let review = null;      // ảnh vừa chụp, đang chờ xác nhận
let timer = 0;
let counting = false;
let single = false;     // chỉ chụp lại một ô rồi quay về căn chỉnh
let frame = 0;

const camVisible = () => !$('boothCam').hidden;

function shoot(onlyThis = false) {
  single = onlyThis;
  show('boothCam');
  resume();
  camera.start();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}

function leaveCamera() {
  cancelAnimationFrame(frame);
  camera.stop();
  review = null;
}

/** Khung ngắm có đúng tỉ lệ của ô đang chụp, nên thấy sao là vào khung vậy. */
function fitFrame() {
  if (!draft || !camVisible()) return;
  const [, , w, h] = draft.frame.rectangles[draft.selected];
  const { clientWidth, clientHeight } = $('camArea');
  const width = Math.min(clientWidth, clientHeight * w / h);
  $('camFrame').style.width = `${Math.floor(width)}px`;
  $('camFrame').style.height = `${Math.floor(width * h / w)}px`;
}

/** Trở lại ngắm ô đang chọn. */
function resume() {
  review = null;
  const total = draft.slots.length, current = draft.selected + 1;
  $('camShot').hidden = $('camReview').hidden = true;
  $('camZoom').hidden = false;
  $('camShoot').hidden = false;
  $('camTitle').textContent = `Ảnh ${current}/${total}`;
  $('camAsk').textContent = single ? `Chụp lại ô ${current}` : `Tạo dáng cho ảnh ${current} nào!`;
  $('camHint').textContent = 'Ô đang chụp được viền sáng.';
  $('camDots').replaceChildren(...draft.slots.map((slot, i) => el('i', { className: i === draft.selected ? 'now' : slot.image ? 'done' : '' })));
  fitFrame();
}

/** Bản thu nhỏ của khung, ô đang chụp chạy hình trực tiếp từ camera. */
function drawMini() {
  const mini = $('camMini');
  const ctx = mini.getContext('2d');
  const video = $('camVideo');
  ctx.save();
  ctx.scale(mini.width / SIZE, mini.height / SIZE);
  ctx.fillStyle = '#fffafa';
  ctx.fillRect(0, 0, SIZE, SIZE);
  draft.frame.rectangles.forEach((rect, index) => {
    const [x, y, w, h] = rect;
    const slot = draft.slots[index];
    const now = index === draft.selected;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (now && review) ctx.drawImage(review.element, ...geometry({ image: review, zoom: 1, x: 0, y: 0 }, rect));
    else if (now && camera.ready) {
      const view = camera.view();
      const live = { image: view, zoom: 1, x: 0, y: 0 };
      const [dx, dy, dw, dh] = geometry(live, rect);
      if (camera.facing === 'user') { ctx.translate(2 * x + w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, view.x, view.y, view.width, view.height, dx, dy, dw, dh);
    } else if (slot.image) ctx.drawImage(slot.image.element, ...geometry(slot, rect));
    else { ctx.fillStyle = '#f0e6f7'; ctx.fillRect(x, y, w, h); }
    ctx.restore();
  });
  ctx.drawImage(draft.frame.overlay, 0, 0);
  const [x, y, w, h] = draft.frame.rectangles[draft.selected];
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--b');
  ctx.lineWidth = 26;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

let beat = 0;
function tick() {
  if (!camVisible() || !draft) return;
  frame = requestAnimationFrame(tick);
  if (beat++ % 3 === 0) drawMini();
}

async function snap() {
  if (counting || review) return;
  if (!camera.ready) return toast('Camera chưa sẵn sàng.');
  const token = camera.token;
  counting = true;
  await countdown($('camCount'), timer, () => token === camera.token);
  counting = false;
  if (token !== camera.token || !camera.ready) return;
  flashOver($('camFlash'));
  confirmShot(camera.grab(false));
}

function confirmShot(image) {
  review = image;
  const shot = $('camShot');
  shot.width = image.width;
  shot.height = image.height;
  shot.getContext('2d').drawImage(image.element, 0, 0);
  shot.hidden = false;
  $('camShoot').hidden = $('camZoom').hidden = true;
  $('camReview').hidden = false;
  $('camAsk').textContent = 'Chắc chắn dùng ảnh này chứ?';
  $('camHint').textContent = 'Lát nữa vẫn căn chỉnh lại được.';
}

/** Nhận ảnh cho ô đang chọn rồi sang ô trống kế tiếp; đủ ảnh thì mở phần căn chỉnh. */
function keep(image) {
  Object.assign(draft.slots[draft.selected], { image, zoom: 1, x: 0, y: 0 });
  const next = draft.slots.findIndex(s => !s.image);
  if (single || next < 0) {
    const done = next < 0;
    leaveCamera();
    if (!single) draft.selected = 0;
    edit(draft.id);
    if (done) $('boothStatus').textContent = 'Chạm vào từng ô để kéo căn lại, chụm hai ngón để phóng.';
    return;
  }
  draft.selected = next;
  resume();
}

function library() {
  draft = null;
  pointers.clear();
  $('boothEditor').hidden = true;
  $('boothLibrary').hidden = false;
}

const pngBlob = () => new Promise((resolve, reject) =>
  canvas().toBlob(blob => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'));

export function initBooth(handlers) {
  onUse = handlers.use;
  onClose = handlers.close;
  $('boothClose').onclick = () => onClose();
  $('boothBack').onclick = library;
  $('boothPick').onclick = $('camPick').onclick = () => $('boothInput').click();
  $('boothShoot').onclick = () => shoot(Boolean(draft.slots[draft.selected].image));
  $('frameInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { await myFrames.add(file); await paintMine(); toast('Đã thêm khung của bạn.'); } catch (error) {
      await ask({ sticker: 'mua', tone: 'error', title: 'Chưa dùng được khung này', text: error.message || 'Hãy chọn ảnh khác.', actions: [['Đóng', true, 'primary']] });
    }
  };
  $('frameDelete').onclick = async () => {
    const yes = await ask({ sticker: 'thungrac', around: ['sao', 'no', 'may'], title: 'Xóa khung này?', text: 'Khung sẽ bị xóa khỏi app trên máy này.', actions: [['Xóa', true, 'primary'], ['Hủy', false]] });
    if (!yes || !draft) return;
    const { id } = draft;
    try { await myFrames.remove(id); } catch (_) { return toast('Chưa xóa được khung.'); }
    library();
    drafts.delete(id);
    paintMine();
  };
  camera = createCamera($('camVideo'), {
    onStart: () => { $('camOff').hidden = true; },
    onError: () => { $('camOff').hidden = false; },
    onZoom: zoom => paintZoom(zoom),
  });
  const paintZoom = zoomBar($('camZoom'), $('camFrame'), () => camera);
  $('camRetry').onclick = () => camera.start();
  $('camFlip').onclick = () => camera.flip();
  $('camShutter').onclick = snap;
  $('camAgain').onclick = resume;
  $('camKeep').onclick = () => review && keep(review);
  $('camClose').onclick = () => {
    leaveCamera();
    // Đã có ảnh thì về chỗ căn chỉnh để không mất công chụp.
    if (draft.slots.some(s => s.image)) edit(draft.id); else { library(); show('booth'); }
  };
  $('camTimer').onclick = () => {
    timer = { 0: 3, 3: 10, 10: 0 }[timer];
    $('camTimerLabel').textContent = timer ? `${timer}s` : 'Tắt';
  };
  window.addEventListener('resize', fitFrame);
  document.addEventListener('visibilitychange', () => {
    if (!camVisible()) return;
    if (document.hidden) camera.stop(); else camera.start();
  });
  $('boothInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !draft) return;
    const target = draft, index = draft.selected;
    try {
      const image = await loadImage(file);
      if (camVisible() && draft === target) return keep(image);
      Object.assign(target.slots[index], { image, zoom: 1, x: 0, y: 0 });
      // Tự nhảy sang ô trống tiếp theo để chọn ảnh nhanh hơn.
      const next = target.slots.findIndex(s => !s.image);
      if (next >= 0) target.selected = next;
      $('boothStatus').textContent = '';
    } catch (error) {
      if (camVisible()) toast(error.message); else $('boothStatus').textContent = error.message;
    }
    if (draft === target) render();
  };
  $('boothZoom').oninput = () => { draft.slots[draft.selected].zoom = Number($('boothZoom').value); render(); };
  $('boothDelete').onclick = () => { Object.assign(draft.slots[draft.selected], { image: null, zoom: 1, x: 0, y: 0 }); render(); };
  $('boothDeleteAll').onclick = async () => {
    const yes = await ask({ sticker: 'thungrac', around: ['mayanh', 'sao', 'no'], title: 'Xóa tất cả ảnh?', text: 'Các ảnh trong mẫu đang chọn sẽ được dọn sạch.', actions: [['Xóa tất cả ảnh', true, 'primary'], ['Hủy', false]] });
    if (!yes || !draft) return;
    draft.slots.forEach(s => Object.assign(s, { image: null, zoom: 1, x: 0, y: 0 }));
    draft.selected = 0;
    render();
  };
  $('boothSave').onclick = async () => {
    try {
      await saveFile('photobooth.png', await blobToBase64(await pngBlob()));
    } catch (_) { toast('Chưa lưu được ảnh.'); }
  };
  $('boothUse').onclick = () => {
    if (!draft || draft.slots.some(s => !s.image)) return;
    const copy = canvasOf(SIZE, SIZE);
    copy.getContext('2d').drawImage(canvas(), 0, 0);
    onUse({ element: copy, width: SIZE, height: SIZE });
  };

  const point = event => {
    const rect = canvas().getBoundingClientRect();
    return { x: (event.clientX - rect.left) * SIZE / rect.width, y: (event.clientY - rect.top) * SIZE / rect.height };
  };
  canvas().onpointerdown = event => {
    if (!draft) return;
    const p = point(event);
    if (!pointers.size) {
      const index = draft.frame.rectangles.findIndex(([x, y, w, h]) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h);
      if (index < 0) return;
      draft.selected = index;
      render();
      if (!draft.slots[index].image) return shoot();
    }
    pointers.set(event.pointerId, p);
    canvas().setPointerCapture(event.pointerId);
  };
  canvas().onpointermove = event => {
    const before = pointers.get(event.pointerId);
    if (!before || !draft) return;
    const slot = draft.slots[draft.selected];
    const p = point(event);
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
      const was = Math.hypot(before.x - other.x, before.y - other.y);
      const now = Math.hypot(p.x - other.x, p.y - other.y);
      if (was > 0) slot.zoom = clamp(slot.zoom * now / was, 1, 4);
    } else {
      slot.x += p.x - before.x;
      slot.y += p.y - before.y;
    }
    pointers.set(event.pointerId, p);
    render();
  };
  canvas().onpointerup = canvas().onpointercancel = event => pointers.delete(event.pointerId);
}

export function openBooth() {
  show('booth');
  pointers.clear();
  catalog ||= loadCatalog();
  if (draft) render();
}

export function resetBooth() {
  if (camera) leaveCamera();
  for (const entry of drafts.values()) entry.slots.forEach(s => Object.assign(s, { image: null, zoom: 1, x: 0, y: 0 }));
  if (drafts.size) library();
}
