// Dưới bài của mình: ai đã xem và thả cảm xúc gì. Chỉ hỏi Locket khi đang dừng ở bài đó, không lưu xuống máy.
import { $, el, openSheet, closeSheets, toast, since } from './ui.js';
import { person, face, watchPeople } from './people.js';

const PAUSE = 350, FRESH = 60_000; // dừng lại một chút mới hỏi; hỏi rồi thì một phút sau mới hỏi lại

let env = null;                    // { locket, chat(uid) }
let run = 0;                       // đổi khi đăng xuất, để bỏ kết quả cũ
let shown = null;                  // bài của mình đang xem
let timer = 0;
const known = new Map();           // mã bài -> { list, at, loading, error }

const nameOf = uid => person(uid).name || 'Đang tải…';
const stateOf = id => { if (!known.has(id)) known.set(id, { list: null, at: 0, loading: false, error: '' }); return known.get(id); };
/** Giữ càng lâu thì bên kia thấy càng nhiều, nên hiện một tới ba cái. */
const burst = ({ emoji, power }) => emoji.repeat(power > 600 ? 3 : power > 200 ? 2 : 1);

/** post: bài của mình đang xem, null khi đang ở bài của người khác. */
export function paintAudience(post) {
  const moved = shown?.id !== post?.id;
  shown = post;
  $('feedAudience').classList.toggle('off', !post);
  $('feedAudience').inert = !post;
  if (!post) return clearTimeout(timer);
  paintBar();
  if (moved && !post.onlyMe) { clearTimeout(timer); timer = setTimeout(() => ask(post), PAUSE); }
}
function paintBar() {
  const { list, error } = stateOf(shown.id), box = $('feedAudience');
  const text = shown.onlyMe ? '🔒 Chỉ mình bạn thấy bài này' : list ? list.length ? `${list.length} người đã xem` : 'Chưa ai xem bài này' : error ? 'Chưa biết ai đã xem · chạm để thử lại' : 'Đang xem ai đã ghé…';
  const marks = [...new Set((list || []).map(row => row.emoji).filter(Boolean))].slice(0, 5);
  box.classList.toggle('plain', shown.onlyMe || Boolean(list && !list.length));
  box.replaceChildren(...(list?.length ? [el('span', { className: 'faces' }, ...list.slice(0, 3).map(row => face(person(row.user))))] : []), el('span', { className: 'audience-text', textContent: text }), ...(marks.length ? [el('span', { className: 'marks', textContent: marks.join('') })] : []));
}
async function ask(post) {
  const state = stateOf(post.id), me = run;
  if (state.loading || Date.now() - state.at < FRESH) return;
  Object.assign(state, { loading: true, error: '' });
  try {
    state.list = await env.locket.audience(post.id);
    state.at = Date.now();
  } catch (error) { // không vì việc này mà đăng xuất
    state.error = error?.kind === 'network' ? error.message : `Locket chưa cho xem danh sách này${error?.status ? ` (${error.status})` : ''}.`;
  }
  state.loading = false;
  if (me !== run) return;
  if (shown?.id === post.id) paintBar();
  if (!$('audienceSheet').hidden && shown?.id === post.id) paintSheet();
}
function paintSheet() {
  const list = stateOf(shown.id).list || [], marked = list.filter(row => row.emoji).length;
  $('audienceTitle').textContent = `${list.length} người đã xem`;
  $('audienceNote').textContent = marked ? `${marked} người thả cảm xúc` : 'Chưa ai thả cảm xúc';
  $('audienceList').replaceChildren(...list.map(row => el('button', { type: 'button', className: 'seen', onclick: () => { closeSheets(); env.chat(row.user); } }, face(person(row.user)),
    el('span', {}, el('strong', { textContent: nameOf(row.user) }), el('small', { textContent: row.at ? `${row.emoji ? 'thả cảm xúc' : 'đã xem'} ${since(new Date(row.at))}` : row.emoji ? 'thả cảm xúc' : 'đã xem' })), el('b', { textContent: row.emoji ? burst(row) : '' }))));
}
function open() {
  if (!shown || shown.onlyMe) return;
  const state = stateOf(shown.id);
  if (state.error && !state.loading) { toast(state.error); state.at = 0; ask(shown); paintBar(); return; }
  if (!state.list?.length) return;
  paintSheet();
  openSheet('audienceSheet');
}

/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetAudience() { run++; clearTimeout(timer); shown = null; known.clear(); $('audienceList').replaceChildren(); }
export function initAudience(handlers) {
  env = handlers;
  $('feedAudience').onclick = open;
  watchPeople(() => { if (!shown || !stateOf(shown.id).list?.length) return; paintBar(); if (!$('audienceSheet').hidden) paintSheet(); });
}
