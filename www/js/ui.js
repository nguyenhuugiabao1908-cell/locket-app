// Tiện ích giao diện dùng chung.
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Đặt giá trị thanh trượt và tô phần đã kéo. */
export function setRange(node, value) {
  if (value !== undefined) node.value = value;
  const min = Number(node.min || 0), max = Number(node.max || 100);
  node.style.setProperty('--p', `${((node.value - min) / (max - min)) * 100}%`);
}
document.addEventListener('input', event => { if (event.target.type === 'range') setRange(event.target); }, true);

export function show(screen) {
  for (const node of document.querySelectorAll('.screen')) {
    node.hidden = node.id !== screen;
    if (node.hidden) node.classList.remove('still'); // màn vừa được kéo vào thì không chạy hiệu ứng vào màn, lần sau thì có
  }
  document.body.dataset.screen = screen;
}

export function openSheet(id) {
  closeSheets();
  $('backdrop').hidden = false;
  $('backdrop').classList.toggle('clear', id === 'themeSheet' || id === 'lookSheet'); // để thấy theme đổi ngay phía sau
  $(id).hidden = false;
}

export function closeSheets() {
  $('backdrop').hidden = true;
  for (const sheet of document.querySelectorAll('.sheet')) sheet.hidden = true;
}

let toastTimer;
export function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}

export const stickerImage = name => el('img', { src: `img/nd/${name}.webp`, alt: '', draggable: false });

/** "Hôm nay", "Hôm qua" hoặc thứ và ngày. */
export function dayOf(date) {
  const today = new Date();
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 864e5);
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric', ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }) });
}
export const clock = date => date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
/** "vừa xong", "5 phút trước", "3 giờ trước", "Hôm qua 21:14" hoặc ngày kèm giờ. */
export function since(date) {
  const minutes = Math.floor((Date.now() - date) / 60000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  return dayOf(date) === 'Hôm nay' ? `${Math.floor(minutes / 60)} giờ trước` : `${dayOf(date)} ${clock(date)}`;
}
/** Hàng nào không đổi thì giữ nguyên nút cũ: vẽ lại hết thì đang bấm dở sẽ bị hụt, ảnh cũng nháy. keep(tên, [những gì đang hiện], cách dựng). */
export function keeper() {
  const kept = new Map();
  return {
    forget: () => kept.clear(),
    keep(key, sign, make) {
      const old = kept.get(key);
      if (old && old.sign.length === sign.length && old.sign.every((value, i) => value === sign[i])) return old.node;
      const node = make();
      kept.set(key, { sign, node });
      return node;
    },
  };
}
/** Xếp các nút con đúng thứ tự mà không gỡ những nút đang nằm đúng chỗ, để ảnh và video không bị nháy. */
export function arrange(parent, nodes) {
  const keep = new Set(nodes);
  for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
  nodes.forEach((node, i) => { if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] || null); });
}

/**
 * Hộp thoại chung. sticker: nhãn dán ở giữa thay cho icon; face: ảnh đại diện ở giữa; around: tối đa 6 nhãn dán quanh mép thẻ.
 * stage: 'icon' | 'photo' | 'flight'. tone: 'info' | 'working' | 'success' | 'unknown' | 'error'.
 * Cả app dùng một khung này nên mọi thông báo đều cùng kiểu.
 */
export function modalState({ stage = 'icon', tone = 'info', icon = '✨', title, text = '', chip = '', note = '', progress = null, step = null, pals = false, sticker = '', face = null, around = [], cancel = null }) {
  const modal = $('modal');
  modal.dataset.stage = stage;
  modal.dataset.tone = tone;
  modal.classList.toggle('pals', pals);
  $('modalActions').classList.remove('pair', 'grid');
  modal.hidden = false;
  if (face || sticker) $('modalIcon').replaceChildren(face || stickerImage(sticker)); else $('modalIcon').textContent = icon;
  $('modalIcon').classList.toggle('has-sticker', Boolean(face || sticker));
  // Nhãn dán quanh mép thẻ. Không dựng lại khi chỉ đổi tiến độ, để chúng không giật.
  const key = around.join();
  if ($('modalStickers').dataset.key !== key) { $('modalStickers').dataset.key = key; $('modalStickers').replaceChildren(...around.map(stickerImage)); }
  modal.classList.toggle('decorated', around.length > 0);
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modalChip').textContent = chip;
  $('modalChip').hidden = !chip;
  $('modalNote').textContent = note;
  $('modalNote').hidden = !note;
  $('modalProgress').hidden = progress === null;
  if (progress !== null) $('modalProgress').firstElementChild.style.width = `${Math.round(progress * 100)}%`;
  $('modalPercent').hidden = progress === null;
  $('modalPercent').textContent = progress === null ? '' : `${Math.round(progress * 100)}%`;
  $('modalSteps').hidden = step === null;
  [...$('modalSteps').children].forEach((node, i) => { node.className = i < step ? 'done' : i === step ? 'now' : ''; });
  // Nút hủy khi đang làm việc dài: giữ nguyên nút cũ để không mất cú chạm giữa hai lần vẽ tiến độ.
  const kept = cancel && $('modalActions').querySelector('.cancel');
  if (kept) kept.onclick = cancel;
  else $('modalActions').replaceChildren(...(cancel ? [el('button', { className: 'soft cancel', textContent: 'Hủy', onclick: cancel })] : []));
}

/** actions: [[nhãn, giá trị, 'primary' | 'soft']]. pair: nút chính nằm trên, hai nút còn lại chung một hàng; grid: mỗi hàng hai nút. Trả về giá trị nút được bấm. */
export function ask({ actions, pair = false, grid = false, ...state }) {
  return new Promise(resolve => {
    modalState(state);
    $('modalActions').classList.toggle('pair', pair);
    $('modalActions').classList.toggle('grid', grid);
    $('modalActions').replaceChildren(...actions.map(([label, value, style = 'soft']) =>
      el('button', { className: style, textContent: label, onclick: () => { $('modal').hidden = true; resolve(value); } })));
  });
}

export function burst() {
  if (calm()) return;
  const shapes = ['💖', '✦', '★', '💗', '✨'];
  const colors = ['#ff85c8', '#7ef5c4', '#c98bff', '#ffd67a'];
  for (let i = 0; i < 26; i++) {
    const piece = el('span', { className: 'burst', textContent: shapes[i % shapes.length] });
    const angle = (i / 26) * Math.PI * 2;
    piece.style.color = colors[i % colors.length];
    piece.style.setProperty('--x', `${Math.cos(angle) * (100 + (i % 4) * 34)}px`);
    piece.style.setProperty('--y', `${Math.sin(angle) * (110 + (i % 3) * 42)}px`);
    piece.style.setProperty('--r', `${(i % 2 ? 1 : -1) * 160}deg`);
    piece.style.animationDelay = `${(i % 5) * 30}ms`;
    document.body.append(piece);
    setTimeout(() => piece.remove(), 1300);
  }
}

/** Đếm ngược trên khung ngắm; dừng ngay khi alive() trả về false. */
export async function countdown(node, seconds, alive) {
  for (let left = seconds; left > 0 && alive(); left--) {
    node.hidden = false;
    node.textContent = left;
    await wait(1000);
  }
  node.hidden = true;
}

export function flashOver(node) {
  if (calm()) return;
  node.hidden = false;
  setTimeout(() => { node.hidden = true; }, 420);
}
