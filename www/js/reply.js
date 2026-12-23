// Dưới mỗi bài của bạn bè: thả cảm xúc, trả lời vào tin nhắn riêng, và lưu ảnh hay video về máy.
import { $, el, openSheet, closeSheets, toast, calm, since } from './ui.js';
import { base64ToBytes, blobToBase64 } from './bridge.js';
import { loadImage, canvasOf } from './media.js';
import { person } from './people.js';
import { drawThumb } from './remote.js';
import { saveFile } from './save.js';

const STORE = 'react.v1';
const QUICK = ['💛', '🔥', '😍'];
const HOLD = 220, FULL = 2200;   // giữ quá HOLD mili giây mới tính là giữ, giữ thêm FULL nữa là mức cao nhất

let env = null;                  // { locket, expired(), chat(uid), pickEmoji(pick, current), idle() }
let run = 0;                     // đổi khi đăng xuất, để bỏ kết quả cũ
let shown = null, target = null; // bài đang xem; và bài đó nếu trả lời được (không phải bài của mình)
let memory = { quick: [...QUICK], sent: {} }; // ba emoji nhanh; mã bài -> emoji mình đã thả

const nameOf = uid => person(uid).name || 'bạn ấy';

function remember() {
  try {
    const all = JSON.parse(localStorage.getItem(STORE)) || {};
    all[env.locket.session.uid] = { quick: memory.quick, sent: Object.fromEntries(Object.entries(memory.sent).slice(-300)) };
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch (_) { /* hết chỗ hoặc dữ liệu hỏng: lần sau ghi lại */ }
}
function recall() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE))?.[env.locket.session.uid]; } catch (_) { /* coi như chưa có */ }
  const quick = Array.isArray(saved?.quick) && saved.quick.length === 3 && saved.quick.every(e => typeof e === 'string' && e.length <= 16) ? saved.quick : [...QUICK];
  memory = { quick, sent: saved?.sent && typeof saved.sent === 'object' ? { ...saved.sent } : {} };
}

/* ---------- Thanh dưới bài ---------- */
/** Đổi theo bài đang xem. mine: bài của mình thì không thả cảm xúc hay trả lời được. */
export function paintReply(post, mine) {
  if (press && post?.id !== shown?.id) letGo();
  shown = post;
  target = mine ? null : post;
  $('feedReply').classList.toggle('off', !target);
  $('feedSave').disabled = !post;
  $('feedReply').inert = !target;
  if (target) $('replyOpen').textContent = `Nhắn ${nameOf(target.user)}…`;
  paintReacts();
}
function paintReacts() {
  const chosen = target && memory.sent[target.id];
  memory.quick.forEach((emoji, i) => {
    const button = $('reactQuick').children[i];
    if (button.dataset.react !== emoji) { button.dataset.react = button.textContent = emoji; button.setAttribute('aria-label', `Thả ${emoji}`); }
    button.setAttribute('aria-pressed', String(emoji === chosen));
  });
}

/* ---------- Thả cảm xúc ---------- */
const lanes = new Map();         // mã bài -> { next, done }: mỗi bài mỗi lúc chỉ gửi một lượt, bấm dồn thì gửi lần cuối

function cheer(emoji, power = 0) {
  if (!target) return;
  const post = target, before = memory.sent[post.id], lane = lanes.get(post.id);
  rain(emoji, power);
  if (before === emoji && !power) return; // đã thả rồi: chỉ cho bay thêm cho vui, không gửi lặp
  if (!Object.keys(memory.sent).length && !power) toast('Mẹo: giữ emoji lâu hơn để thả nhiều hơn nhé');
  memory.sent[post.id] = emoji;
  remember();
  paintReacts();
  if (lane) { lane.next = { emoji, power }; return; }
  lanes.set(post.id, { next: { emoji, power }, done: before });
  deliver(post);
}
async function deliver(post) {
  const me = run, lane = lanes.get(post.id);
  while (lane.next) {
    const { emoji, power } = lane.next;
    lane.next = null;
    try {
      await env.locket.cheer(post.id, emoji, power);
      lane.done = emoji;
    } catch (error) {
      if (me !== run) return;
      if (lane.next) continue; // trong lúc chờ đã chọn cái khác
      if (lane.done) memory.sent[post.id] = lane.done; else delete memory.sent[post.id];
      remember();
      paintReacts();
      toast(error?.kind === 'network' ? error.message : `Locket chưa nhận cảm xúc này${error?.status ? ` (${error.status})` : ''}.`); // không vì việc này mà đăng xuất
    }
    if (me !== run) return;
  }
  lanes.delete(post.id);
}

/** Emoji bay lên khắp màn hình. */
function rain(emoji, power = 0, count = 15 + Math.round(power / 1000 * 25)) {
  const sky = $('feedRain');
  if (calm() || sky.childElementCount > 130) return;
  const height = sky.clientHeight || innerHeight, random = (low, high) => low + Math.random() * (high - low);
  for (let i = 0; i < count; i++) {
    const piece = el('span', { textContent: emoji });
    piece.style.cssText = `left:${random(2, 92)}%;font-size:${Math.round(random(22, 42) + power / 1000 * 16)}px;--dx:${Math.round(random(-46, 46))}px;--up:${-Math.round(height * random(0.55, 1.05))}px;--turn:${Math.round(random(-40, 40))}deg;animation-duration:${random(1.5, 2.7).toFixed(2)}s;animation-delay:${count > 4 ? random(0, 0.45).toFixed(2) : 0}s`;
    piece.onanimationend = () => piece.remove();
    sky.append(piece);
  }
}
/** Dọn emoji còn đang bay, khi rời màn này. */
export function clearRain() { $('feedRain').replaceChildren(); }

/* Chạm là thả; giữ thì emoji phình to dần, thả tay ra mới gửi. */
let press = null;                // { button, pointer, x, y, at, timer }
function letGo() {
  if (!press) return null;
  const { button, at, timer } = press, held = performance.now() - at - HOLD;
  clearInterval(timer);
  button.classList.remove('charging');
  button.style.removeProperty('--charge');
  press = null;
  return Math.round(Math.max(0, Math.min(1, held / FULL)) * 1000);
}
function pressable(button) {
  let handled = false;
  button.addEventListener('pointerdown', event => {
    if (event.button || press || !target) return;
    handled = false;
    try { button.setPointerCapture(event.pointerId); } catch (_) { /* con trỏ đã nhấc lên */ }
    const at = performance.now();
    const timer = setInterval(() => {
      const share = Math.min(1, (performance.now() - at - HOLD) / FULL);
      if (share <= 0) return;
      button.classList.add('charging');
      button.style.setProperty('--charge', share.toFixed(2));
      rain(button.dataset.react, share * 1000, 1 + Math.round(share * 2));
    }, 120);
    press = { button, pointer: event.pointerId, x: event.clientX, y: event.clientY, at, timer };
  });
  button.addEventListener('pointerup', event => {
    if (press?.button !== button || press.pointer !== event.pointerId) return;
    handled = true;
    const far = Math.hypot(event.clientX - press.x, event.clientY - press.y) > 70, power = letGo();
    if (!far) cheer(button.dataset.react, power); // kéo ra xa rồi thả là đổi ý
  });
  button.addEventListener('pointercancel', () => { if (press?.button === button) letGo(); });
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', () => { if (!handled) cheer(button.dataset.react); handled = false; }); // bàn phím, trình đọc màn hình
}

/* ---------- Trả lời ---------- */
const drafts = new Map();        // mã bài -> { post, text, token, busy, error }: giữ lại khi lỡ đóng bảng hay chưa gửi được
let draft = null;                // bản đang mở

function openReply() {
  if (!target) return;
  if (draft && !draft.text && !draft.busy) drafts.delete(draft.post.id);
  if (!drafts.has(target.id)) drafts.set(target.id, { post: target, text: '', token: '', busy: false, error: '' });
  draft = drafts.get(target.id);
  const { post } = draft, shot = $('replyShot');
  $('replyTo').textContent = `Trả lời ${nameOf(post.user)}`;
  $('replyAbout').textContent = post.caption?.text || `${post.video ? 'Video' : 'Ảnh'} · ${since(new Date(post.at))}`;
  if (shot.dataset.id !== post.id) {
    shot.dataset.id = post.id;
    shot.getContext('2d').clearRect(0, 0, shot.width, shot.height);
    if (post.photo) drawThumb(shot, post.photo);
  }
  $('replyInput').value = draft.text;
  paintDraft();
  openSheet('replySheet');
  grow();
  $('replyInput').focus({ preventScroll: true }); // ngay trong cú chạm thì iPhone mới mở bàn phím
}
function paintDraft() {
  $('replyError').textContent = draft?.error || '';
  $('replyError').hidden = !draft?.error;
  $('replySend').disabled = !draft?.text.trim() || draft.busy;
  $('replySend').classList.toggle('sending', Boolean(draft?.busy));
  $('replyInput').readOnly = Boolean(draft?.busy);
}
function grow() {
  const input = $('replyInput');
  input.style.height = 'auto';
  input.style.height = `${Math.min(140, input.scrollHeight + 2)}px`;
}
async function sendReply() {
  const job = draft, me = run, text = job?.text.trim();
  if (!text || job.busy) return;
  job.token ||= crypto.randomUUID().toUpperCase(); // gửi lại đúng tin đó thì giữ nguyên mã, để bên kia không nhận hai lần
  Object.assign(job, { busy: true, error: '' });
  paintDraft();
  const open = () => draft === job && !$('replySheet').hidden;
  try {
    await env.locket.sendMessage(job.post.user, text, job.token, job.post.id);
    if (me !== run) return;
    if (open()) closeSheets();
    drafts.delete(job.post.id);
    if (draft === job) draft = null;
    toast(`Đã gửi cho ${nameOf(job.post.user)} 💌`);
  } catch (error) {
    if (me !== run) return;
    job.busy = false;
    if (error?.kind === 'auth') return env.expired();
    job.error = error?.kind === 'network' ? 'Mạng chập chờn nên chưa chắc đã gửi. Bấm gửi lại, bên kia không nhận hai lần đâu.' : error?.message || 'Chưa gửi được.';
    if (open()) paintDraft(); else toast('Tin trả lời chưa gửi được. Mở lại bài đó để gửi tiếp.');
  }
}

/* ---------- Lưu về máy ---------- */
let saving = false;
/** Tệp tải xong mà người dùng đang gõ trả lời, đang chụp hay đang đăng bài thì đợi, không chen ngang. */
async function untilFree(me) {
  for (let turn = 0; turn < 400 && me === run; turn++) {
    if (document.body.dataset.screen === 'feed' && env.idle()) return true;
    await new Promise(done => setTimeout(done, 300));
  }
  return false;
}
/** Tên tệp chỉ dùng chữ không dấu, để máy nào cũng mở được. */
function fileName(post) {
  const who = nameOf(post.user).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '') || 'Ban';
  const date = new Date(post.at), two = value => String(value).padStart(2, '0');
  return `KhoanhKhac_${who}_${two(date.getDate())}-${two(date.getMonth() + 1)}-${date.getFullYear()}`;
}
/** Locket cất ảnh dạng WebP; đổi sang JPEG để thư viện ảnh và app nào cũng nhận. */
async function toJpeg(base64, type) {
  const { element, width, height } = await loadImage(new Blob([base64ToBytes(base64)], { type: type || 'image/webp' }));
  const canvas = canvasOf(width, height), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(element, 0, 0);
  if (element.src) URL.revokeObjectURL(element.src);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!blob) throw new Error('Không đổi được ảnh sang JPEG.');
  return blobToBase64(blob);
}
async function save() {
  const post = shown, me = run;
  if (!post || saving) return;
  saving = true;
  $('feedSave').classList.add('busy');
  if (post.video) toast('Đang tải video…');
  try {
    const { base64, type } = await env.locket.download(post.video || post.photo);
    if (me !== run) return;
    const [name, data] = post.video ? [`${fileName(post)}.${/quicktime/.test(type) ? 'mov' : 'mp4'}`, base64] : [`${fileName(post)}.jpg`, await toJpeg(base64, type)];
    if (await untilFree(me)) await saveFile(name, data, post.video ? 'Video' : 'Ảnh');
  } catch (error) {
    if (me === run) toast(error?.message || 'Chưa lưu được.');
  } finally {
    saving = false;
    $('feedSave').classList.remove('busy');
  }
}

/** Gọi sau khi đăng nhập xong. */
export function startReply() { recall(); paintReacts(); }
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetReply() {
  run++;
  letGo();
  clearRain();
  lanes.clear();
  drafts.clear();
  shown = target = draft = null;
  memory = { quick: [...QUICK], sent: {} };
  $('replyInput').value = '';
}

export function initReply(handlers) {
  env = handlers;
  $('reactQuick').append(...QUICK.map(() => el('button', { type: 'button' })));
  for (const button of $('reactQuick').children) pressable(button);
  $('reactMore').onclick = () => {
    if (!target) return;
    env.pickEmoji(emoji => {
      if (!memory.quick.includes(emoji)) memory.quick[2] = emoji; // emoji vừa chọn vào ô thứ ba, lần sau có ngay
      cheer(emoji);
      remember();
      paintReacts();
    }, memory.sent[target.id]);
  };
  $('replyOpen').onclick = openReply;
  $('replyChat').onclick = () => { const uid = draft?.post.user; closeSheets(); if (uid) env.chat(uid); };
  $('replyInput').oninput = () => {
    if (!draft) return;
    if (draft.text !== $('replyInput').value) draft.token = ''; // sửa lại thì là tin khác
    Object.assign(draft, { text: $('replyInput').value, error: '' });
    grow();
    paintDraft();
  };
  // Giữ bàn phím mở khi bấm nút gửi.
  $('replySend').onpointerdown = event => event.preventDefault();
  $('replySend').onclick = sendReply;
  $('feedSave').onclick = save;
}
