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
  for (const node of document.querySelectorAll('.screen')) node.hidden = node.id !== screen;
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

/**
 * Hộp thoại chung. stage: 'icon' | 'photo' | 'flight'. tone: 'info' | 'working' | 'success' | 'unknown' | 'error'.
 * Cả app dùng một khung này nên mọi thông báo đều cùng kiểu.
 */
export function modalState({ stage = 'icon', tone = 'info', icon = '✨', title, text = '', chip = '', note = '', progress = null, step = null, pals = false }) {
  const modal = $('modal');
  modal.dataset.stage = stage;
  modal.dataset.tone = tone;
  modal.classList.toggle('pals', pals);
  modal.hidden = false;
  $('modalIcon').textContent = icon;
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
  $('modalActions').replaceChildren();
}

/** actions: [[nhãn, giá trị, 'primary' | 'soft']]. Trả về giá trị nút được bấm. */
export function ask({ actions, ...state }) {
  return new Promise(resolve => {
    modalState(state);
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
