// Giao diện riêng cho từng cuộc trò chuyện: khung tin nhắn, màu, cỡ chữ, hình nền. Chỉ lưu và hiện trên máy này.
import { $, el, toast, setRange } from './ui.js';
import { canvasOf, loadImage } from './media.js';
import { onColor } from './theme.js';
import { gradients } from './presets.js';

const FRAMES = [['tron', 'Trơn'], ['may', 'Mây'], ['dau', 'Dâu'], ['gau', 'Gấu'], ['meo', 'Mèo'], ['long', 'Khủng long'], ['trang', 'Trăng'], ['noel', 'Noel'], ['tet', 'Tết']];
const BACKS = [
  ['none', 'Theo theme', ''], ['hong', 'Hồng phấn', 'linear-gradient(170deg,#ff9fbf,#b56ad0 60%,#6a4bb0)'], ['bien', 'Biển', 'linear-gradient(170deg,#6fc8f0,#3f7fd0 60%,#2b3f8f)'],
  ['hoang', 'Hoàng hôn', 'linear-gradient(170deg,#ffb46b,#e8607a 55%,#6b3f94)'], ['la', 'Lá', 'linear-gradient(170deg,#9fdc8f,#2f9a7a 60%,#1d5560)'], ['dem', 'Đêm', 'linear-gradient(170deg,#3a3170,#1b1740 60%,#0c0a1f)'],
];
const DEFAULT = { frame: 'tron', color: null, back: 'none', size: 15 };
const KEY = 'chatlook.v1';
let saved = (() => { try { return { all: {}, by: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { return { all: {}, by: {} }; } })();
let peer = null, link = null, turn = 0;

/* Ảnh nền cất trong IndexedDB vì lớn. */
async function store(mode, work) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('chatlook', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photo');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('photo', mode);
      const request = work(transaction.objectStore('photo'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

const look = () => ({ ...DEFAULT, ...saved.all, ...(saved.by[peer] || {}) });
/** Ảnh riêng của cuộc trò chuyện này, hoặc ảnh dùng chung. */
const photoKey = () => (saved.by[peer]?.back === 'photo' ? peer : 'all');
function change(values) {
  saved.by[peer] = { ...look(), ...values };
  save();
  paint();
  $('chatThread').scrollTop = $('chatThread').scrollHeight; // cỡ khung đổi thì vẫn thấy tin mới nhất
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (_) { toast('Máy hết chỗ nên chưa lưu được.'); } }

async function paint() {
  const now = look(), screen = $('chat'), mine = ++turn;
  screen.dataset.frame = now.frame;
  screen.style.setProperty('--chat-size', `${now.size}px`);
  const set = (name, value) => (value ? screen.style.setProperty(name, value) : screen.style.removeProperty(name));
  set('--mine', now.color && `linear-gradient(115deg,${now.color[0]},${now.color[1]})`);
  set('--on-mine', now.color && onColor(...now.color));
  screen.classList.toggle('has-back', now.back !== 'none');
  for (const [list, key, value] of [['lookFrames', 'frame', now.frame], ['lookBacks', 'back', now.back]])
    for (const button of $(list).children) button.setAttribute('aria-pressed', String(button.dataset[key] === value));
  for (const button of $('lookColors').children) button.setAttribute('aria-pressed', String(button.dataset.color === (now.color || []).join()));
  $('lookColorRow').hidden = now.frame !== 'tron'; // các khung khác có màu riêng
  setRange($('lookSize'), now.size);
  let image = BACKS.find(b => b[0] === now.back)?.[2] || 'none';
  let next = null;
  if (now.back === 'photo') {
    try {
      const bytes = await store('readonly', s => s.get(photoKey()));
      if (bytes) { next = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); image = `linear-gradient(rgb(10 6 18/.34),rgb(10 6 18/.34)),url("${next}")`; }
    } catch (_) { /* thiếu ảnh thì dùng nền theme */ }
    if (mine !== turn) { if (next) URL.revokeObjectURL(next); return; }
  }
  $('chatBack2').style.backgroundImage = image;
  if (link) URL.revokeObjectURL(link);
  link = next;
}

export function applyLook(uid) { peer = uid; paint(); }

export function initLook() {
  $('lookFrames').append(...FRAMES.map(([frame, name]) => {
    const sample = el('span', { className: 'msg first tail mine' }, el('span', { className: 'bubble-text', textContent: 'Hi' }));
    const button = el('button', { type: 'button', onclick: () => change({ frame }) }, el('span', { className: 'look-sample' }, sample), el('small', { textContent: name }));
    button.dataset.frame = frame;
    return button;
  }));
  const color = (pair, label, paintWith) => {
    const button = el('button', { type: 'button', title: label, onclick: () => change({ color: pair }) });
    button.style.background = paintWith;
    button.setAttribute('aria-label', label);
    button.dataset.color = (pair || []).join();
    return button;
  };
  $('lookColors').append(color(null, 'Theo theme', 'linear-gradient(115deg,var(--a),var(--b))'), ...gradients.map(([name, a, b]) => color([a, b], name, `linear-gradient(115deg,${a},${b})`)));
  $('lookBacks').append(...BACKS.map(([back, name, value]) => {
    const swatch = el('i');
    swatch.style.background = value || 'linear-gradient(160deg,var(--a),var(--bg))';
    const button = el('button', { type: 'button', onclick: () => change({ back }) }, swatch, el('small', { textContent: name }));
    button.dataset.back = back;
    return button;
  }));
  const own = el('button', { type: 'button', onclick: () => $('lookInput').click() }, el('i', { className: 'pick', textContent: '+' }), el('small', { textContent: 'Ảnh của bạn' }));
  own.dataset.back = 'photo';
  $('lookBacks').append(own);
  $('lookInput').onchange = async event => {
    const file = event.target.files[0], target = peer;
    event.target.value = '';
    if (!file) return;
    try {
      const media = await loadImage(file);
      const scale = Math.min(1, 1400 / Math.max(media.width, media.height));
      const canvas = canvasOf(Math.round(media.width * scale), Math.round(media.height * scale));
      canvas.getContext('2d').drawImage(media.element, 0, 0, canvas.width, canvas.height);
      const bytes = await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b.arrayBuffer()) : reject(new Error('Chưa lưu được ảnh.'))), 'image/jpeg', 0.82));
      await store('readwrite', s => s.put(bytes, target));
      if (peer === target) change({ back: 'photo' });
    } catch (error) { toast(error?.message || 'Chưa dùng được ảnh này.'); }
  };
  $('lookSize').oninput = () => change({ size: Number($('lookSize').value) });
  $('lookAll').onclick = async () => {
    const now = look();
    try {
      if (now.back === 'photo') { const bytes = await store('readonly', s => s.get(photoKey())); await store('readwrite', s => { s.clear(); return s.put(bytes, 'all'); }); }
      saved = { all: now, by: {} };
      save();
      paint();
      toast('Đã dùng cho mọi cuộc trò chuyện.');
    } catch (_) { toast('Chưa áp dụng được.'); }
  };
  $('lookReset').onclick = () => { saved.by[peer] = { ...DEFAULT }; save(); paint(); store('readwrite', s => s.delete(peer)).catch(() => {}); };
}
