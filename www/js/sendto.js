// Chọn vài người bạn được xem bài. Lựa chọn nhớ theo từng tài khoản, chỉ nằm trên máy này.
import { $, el, openSheet, closeSheets } from './ui.js';
import { face, watchPeople } from './people.js';

const SLOT = 'sendto.v1';
const read = () => { try { const all = JSON.parse(localStorage.getItem(SLOT)); return all && typeof all === 'object' ? all : {}; } catch (_) { return {}; } };

let env = null;            // { actor(), friends(), waiting(), done() }
let owner = '';            // tài khoản mà picked đang thuộc về
let picked = new Set();    // đã chốt
let marks = new Set();     // đang tích trong bảng, bấm Xong mới chốt
let order = [];            // thứ tự hiện: người đã chọn đứng trước, giữ nguyên trong lúc đang tích

const nameOf = friend => friend.name || (friend.loaded ? 'Bạn Locket' : 'Đang tải…');
/** Bỏ dấu để gõ "tham" vẫn ra "Thắm". */
export const bare = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Những người được chọn mà vẫn còn là bạn bè. */
export function chosen() {
  const actor = env.actor();
  if (owner !== actor) { owner = actor; picked = new Set(read()[actor] || []); }
  return env.friends().filter(friend => picked.has(friend.uid));
}
/** { count, names }: đủ để ghi lịch sử và hỏi lại trước khi đăng. */
export const crowdOf = list => ({ count: list.length, names: list.slice(0, 3).map(nameOf) });
/** "An, Bình và Chi", hoặc "An, Bình và 4 bạn nữa". */
export function crowdText({ count, names }) {
  if (count < 2) return names[0] || 'một người bạn';
  if (count <= 3) return `${names.slice(0, count - 1).join(', ')} và ${names[count - 1]}`;
  return `${names.slice(0, 2).join(', ')} và ${count - 2} bạn nữa`;
}

function paint() {
  const friends = env.friends(), known = new Map(friends.map(friend => [friend.uid, friend])), wanted = bare($('sendToSearch').value.trim());
  for (const uid of [...marks]) if (!env.waiting() && !known.has(uid)) marks.delete(uid);
  order = [...order.filter(uid => known.has(uid)), ...friends.map(friend => friend.uid).filter(uid => !order.includes(uid))];
  const rows = order.map(uid => known.get(uid)).filter(friend => !wanted || bare(nameOf(friend)).includes(wanted));
  $('sendToState').textContent = friends.length ? rows.length ? 'Chỉ những bạn được tích mới thấy bài.' : 'Không tìm thấy ai tên như vậy.' : env.waiting() ? 'Đang tải danh sách bạn bè…' : 'Chưa có danh sách bạn bè. Vào Menu → Bạn bè, bấm "Tải lại".';
  $('sendToList').replaceChildren(...rows.map(friend => {
    const row = el('button', { type: 'button', className: 'pick', onclick: () => { if (!marks.delete(friend.uid)) marks.add(friend.uid); row.setAttribute('aria-pressed', String(marks.has(friend.uid))); paintDone(); } }, face(friend), el('strong', { textContent: nameOf(friend) }), el('i', { className: 'chosen' }));
    row.setAttribute('aria-pressed', String(marks.has(friend.uid)));
    return row;
  }));
  paintDone();
}
function paintDone() {
  $('sendToDone').disabled = !marks.size;
  $('sendToDone').textContent = marks.size ? `Xong · ${marks.size} bạn` : 'Chọn ít nhất một bạn';
  $('sendToClear').classList.toggle('gone', !marks.size);
}

export function openSendTo() {
  marks = new Set(chosen().map(friend => friend.uid));
  order = env.friends().map(friend => friend.uid).sort((a, b) => marks.has(b) - marks.has(a));
  $('sendToSearch').value = '';
  paint();
  openSheet('sendToSheet');
  $('sendToList').scrollTop = 0;
}

export function resetSendTo() { owner = ''; picked = new Set(); marks = new Set(); $('sendToList').replaceChildren(); }

export function initSendTo(handlers) {
  env = handlers;
  $('sendToSearch').oninput = paint;
  $('sendToClear').onclick = () => { marks.clear(); paint(); };
  $('sendToDone').onclick = () => {
    if (!marks.size) return;
    picked = new Set(marks);
    try { localStorage.setItem(SLOT, JSON.stringify({ ...read(), [owner]: [...picked] })); } catch (_) { /* hết chỗ: chỉ nhớ tới khi đóng app */ }
    closeSheets();
    env.done();
  };
  watchPeople(() => { if (!$('sendToSheet').hidden) paint(); });
}
