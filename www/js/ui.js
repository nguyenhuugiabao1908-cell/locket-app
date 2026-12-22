// Tiện ích giao diện dùng chung.
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export function show(screen) {
  for (const node of document.querySelectorAll('.screen')) node.hidden = node.id !== screen;
}

export function openSheet(id) {
  closeSheets();
  $('backdrop').hidden = false;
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

/** Hộp thoại. actions: [[nhãn, giá trị, 'primary' | 'soft']]. Trả về giá trị nút được bấm. */
export function ask({ icon = '', title, text = '', actions }) {
  return new Promise(resolve => {
    modalState({ icon, title, text });
    $('modalActions').replaceChildren(...actions.map(([label, value, style = 'soft']) =>
      el('button', { className: style, textContent: label, onclick: () => { $('modal').hidden = true; resolve(value); } })));
  });
}

export function modalState({ icon = '', title, text = '', progress = null, flying = false }) {
  $('modal').hidden = false;
  $('modalIcon').textContent = icon;
  $('modalIcon').classList.toggle('flying', flying);
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modalProgress').hidden = progress === null;
  if (progress !== null) $('modalProgress').firstElementChild.style.width = `${Math.round(progress * 100)}%`;
  $('modalActions').replaceChildren();
}

export function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const shapes = ['💖', '✦', '★', '💗', '✨'];
  for (let i = 0; i < 18; i++) {
    const piece = el('span', { className: 'burst', textContent: shapes[i % shapes.length] });
    const angle = (i / 18) * Math.PI * 2;
    piece.style.setProperty('--x', `${Math.cos(angle) * (90 + (i % 4) * 30)}px`);
    piece.style.setProperty('--y', `${Math.sin(angle) * (90 + (i % 3) * 35)}px`);
    piece.style.setProperty('--r', `${(i % 2 ? 1 : -1) * 140}deg`);
    document.body.append(piece);
    setTimeout(() => piece.remove(), 1000);
  }
}
