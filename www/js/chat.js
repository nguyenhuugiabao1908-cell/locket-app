// Nhắn tin với bạn bè Locket. Tin nhắn chỉ nằm trong bộ nhớ lúc mở app, không lưu xuống máy.
import { applyLook, initLook } from './chatlook.js';
import { initChatCam, openChatCam, closeChatCam } from './chatcam.js';
import { canvasOf, encodeWebp } from './media.js';
import { $, el, show, openSheet, closeSheets, toast, ask } from './ui.js';

const REACTIONS = ['💛', '💖', '🥰', '😂', '🔥', '💋', '🫶', '❤️', '😍', '💕'];
const INVISIBLE = /^[\s\u200b\u200c\u200d\ufeff]*$/;
const THREAD_EVERY = 4000, LIST_EVERY = 15000, BADGE_EVERY = 45000;

let env = null;             // { locket, friends(), expired(), home() }
let conversations = [];
let loadedList = false;
let people = new Map();     // uid -> { name, avatar }
let open = null;            // { peer, id, messages, older, pending, seenAt, loaded }
let picked = null;          // tin đang mở bảng thao tác
let run = 0;                // đổi khi đăng xuất, để bỏ kết quả cũ
let timer = 0;
let lastBadge = 0;

const visible = id => !$(id).hidden;
const clean = text => (INVISIBLE.test(text || '') ? '' : text);
const clock = date => date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dayOf = date => {
  const today = new Date();
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 864e5);
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric', ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }) });
};
const ago = time => {
  if (!time) return '';
  const date = new Date(time), minutes = Math.floor((Date.now() - date) / 60000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  return dayOf(date) === 'Hôm nay' ? clock(date) : dayOf(date);
};

/** Lấy tên và ảnh từ danh sách bạn bè; người lạ thì hỏi Locket một lần. */
function person(uid) {
  const friend = env.friends().find(f => f.uid === uid);
  if (friend?.name) return friend;
  if (!people.has(uid)) {
    const entry = { uid, name: null, avatar: null };
    people.set(uid, entry);
    const mine = run;
    env.locket.userData(uid).then(async data => {
      entry.name = [data.first_name, data.last_name].filter(Boolean).join(' ') || 'Bạn Locket';
      if (mine === run) repaint();
      entry.avatar = await env.locket.image(data.profile_picture_url);
      if (mine === run) repaint();
    }).catch(() => { entry.name = 'Bạn Locket'; if (mine === run) repaint(); });
  }
  return people.get(uid);
}
function repaint() {
  if (visible('chats')) paintList();
  if (visible('chat')) paintHead();
}
function face(who, className = 'face') {
  const node = el('span', { className });
  if (who.avatar) node.append(el('img', { src: who.avatar, alt: '' }));
  else node.textContent = (who.name || '?').slice(0, 1).toUpperCase();
  return node;
}

function handle(error, quiet) {
  if (error?.kind === 'auth') { env.expired(); return; }
  if (!quiet) toast(error?.message || 'Có lỗi, thử lại sau.');
}

/* ---------- Danh sách ---------- */
function paintBadge() {
  const unread = conversations.reduce((sum, c) => sum + (c.unread ? 1 : 0), 0);
  for (const id of ['chatBadge', 'chatMenuBadge']) {
    $(id).textContent = unread > 99 ? '99+' : unread;
    $(id).hidden = !unread;
  }
}

function paintList() {
  const row = (who, conversation) => {
    const last = conversation?.last;
    const preview = !last ? 'Bấm để bắt đầu trò chuyện'
      : `${last.sender === env.locket.session.uid ? 'Bạn: ' : ''}${clean(last.text) || '📷 Khoảnh khắc'}`;
    return el('button', { type: 'button', className: `talk${conversation?.unread ? ' unread' : ''}`, onclick: () => openChat(who.uid) },
      face(who), el('span', { className: 'talk-text' }, el('strong', { textContent: who.name || 'Đang tải…' }), el('small', { textContent: preview })),
      el('time', { textContent: ago(last?.at) }), ...(conversation?.unread ? [el('b', { className: 'dot' })] : []));
  };
  const wanted = $('chatSearch').value.trim().toLocaleLowerCase('vi');
  const match = who => !wanted || (who.name || '').toLocaleLowerCase('vi').includes(wanted);
  const talking = conversations.map(c => [person(c.peer), c]).filter(([who]) => match(who));
  const known = new Set(conversations.map(c => c.peer));
  const rest = env.friends().filter(f => f.uid && !known.has(f.uid) && match(f));
  $('chatList').replaceChildren(...talking.map(([who, c]) => row({ ...who, uid: c.peer }, c)));
  $('chatOthers').replaceChildren(...rest.map(who => row(who)));
  $('chatOthersTitle').hidden = !rest.length;
  $('chatsState').hidden = Boolean(talking.length || rest.length) && loadedList;
  $('chatsState').textContent = loadedList ? 'Không tìm thấy ai.' : 'Đang tải tin nhắn…';
}

async function refreshList(quiet = true) {
  const mine = run;
  try {
    const next = await env.locket.conversations();
    if (mine !== run) return;
    conversations = next;
    loadedList = true;
    // Đang mở cuộc trò chuyện nào thì coi như đã đọc.
    if (open && visible('chat')) for (const c of conversations) if (c.peer === open.peer) c.unread = false;
    paintBadge();
    if (visible('chats')) paintList();
    if (open && !open.id) open.id = conversations.find(c => c.peer === open.peer)?.id || null;
    const now = open && conversations.find(c => c.peer === open.peer);
    if (now && now.seenAt !== open.seenAt) { open.seenAt = now.seenAt; if (visible('chat')) paintThread(); }
  } catch (error) {
    if (mine !== run) return;
    if (visible('chats') && !loadedList) $('chatsState').textContent = 'Chưa tải được tin nhắn. Kéo mở lại sau.';
    handle(error, quiet);
  }
}

export function openChats() {
  closeSheets();
  open = null;
  show('chats');
  paintList();
  refreshList(false);
  schedule();
}

const locals = new Map();   // mã tin -> ảnh vừa chụp, hiện ngay trong lúc chờ máy chủ
/** Ảnh khoảnh khắc kèm tin nhắn; tải xong thì vẽ lại. */
const photos = new Map();
function momentPhoto(url) {
  if (!photos.has(url)) {
    if (photos.size > 60) photos.delete(photos.keys().next().value);
    photos.set(url, null);
    const thread = open;
    env.locket.image(url).then(data => {
      if (!data) return;
      photos.set(url, data);
      if (thread === open && open && visible('chat')) paintThread();
    });
  }
  return photos.get(url);
}

/* ---------- Cuộc trò chuyện ---------- */
function paintHead() {
  const who = person(open.peer);
  $('chatName').textContent = who.name || 'Đang tải…';
  $('chatFace').replaceChildren(face(who));
}

export function openChat(peer) {
  closeSheets();
  const conversation = conversations.find(c => c.peer === peer);
  open = { peer, id: conversation?.id || null, messages: [], older: null, pending: [], seenAt: conversation?.seenAt || null, loaded: false };
  show('chat');
  $('chatInput').value = '';
  growInput();
  applyLook(peer);
  paintHead();
  paintThread();
  $('chatThread').scrollTop = $('chatThread').scrollHeight;
  refreshThread(false);
  schedule();
}

/** Tin mới nhất ở cuối. Tin đang gửi được thay bằng tin thật khi máy chủ trả về cùng mã. */
function paintThread(stick) {
  const box = $('chatThread');
  const atEnd = stick ?? box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  const before = box.scrollHeight - box.scrollTop;
  const me = env.locket.session.uid;
  const rows = [...open.messages, ...open.pending];
  const nodes = [];
  let day = '', previous = null;
  const lastMine = [...open.messages].reverse().find(m => m.sender === me);
  rows.forEach((message, index) => {
    const date = new Date(message.at), mine = message.sender === me;
    if (dayOf(date) !== day) { day = dayOf(date); nodes.push(el('p', { className: 'day', textContent: day })); previous = null; }
    const next = rows[index + 1];
    const tail = !next || next.sender !== message.sender || new Date(next.at) - date > 300000;
    const bubble = el('button', { type: 'button', className: 'bubble-text', onclick: () => pick(message) });
    const text = clean(message.text);
    const photo = (message.photo && momentPhoto(message.photo)) || locals.get(message.token);
    if (photo) bubble.append(el('img', { className: 'moment-photo', src: photo, alt: 'Khoảnh khắc' }));
    else if (message.moment) bubble.append(el('span', { className: 'moment', textContent: '📷 Khoảnh khắc' }));
    if (text) bubble.append(el('span', { textContent: text }));
    if (!text && !message.moment) bubble.append(el('span', { className: 'moment', textContent: '📷 Khoảnh khắc' }));
    if (message.reactions?.length) bubble.append(el('i', { className: 'reacts', textContent: [...new Set(message.reactions.map(r => r.emoji))].join('') }));
    const only = text && !message.moment && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,12}$/u.test(text) && !/^[\d\s#*]+$/.test(text);
    const line = el('div', { className: `msg${mine ? ' mine' : ''}${tail ? ' tail' : ''}${only ? ' big' : ''}${message.state ? ` ${message.state}` : ''}${previous !== message.sender ? ' first' : ''}` }, bubble);
    if (message.state === 'failed') line.append(el('small', { textContent: 'Chưa chắc đã gửi · chạm để gửi lại' }));
    else if (message.state === 'sending') line.append(el('small', { textContent: 'Đang gửi…' }));
    else if (tail) line.append(el('small', { textContent: clock(date) + (message === lastMine && open.seenAt && new Date(open.seenAt) >= date ? ' · Đã xem' : '') }));
    nodes.push(line);
    previous = message.sender;
  });
  $('chatMore').hidden = !open.older;
  $('chatEmpty').hidden = rows.length > 0;
  $('chatEmpty').textContent = open.loaded ? 'Chưa có tin nhắn nào. Gửi lời chào nhé 👋' : 'Đang tải…';
  $('chatRows').replaceChildren(...nodes);
  box.scrollTop = atEnd ? box.scrollHeight : box.scrollHeight - before;
}

function merge(list) {
  const known = new Map(open.messages.map(m => [m.id, m]));
  for (const message of list) known.set(message.id, message);
  open.messages = [...known.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const arrived = new Set(open.messages.map(m => m.token).filter(Boolean));
  open.pending = open.pending.filter(m => !arrived.has(m.token));
}

async function refreshThread(quiet = true) {
  const mine = run, thread = open;
  try {
    if (!thread.id) {
      await refreshList();
      if (mine !== run || thread !== open) return;
    }
    if (!thread.id) { thread.loaded = true; return paintThread(); }
    const page = await env.locket.messages(thread.id);
    if (mine !== run || thread !== open) return;
    const newest = thread.messages.at(-1)?.id;
    // Tin nằm trong khoảng vừa tải mà không còn trên máy chủ là tin đã bị thu hồi.
    const from = page.items[0]?.at;
    const ids = new Set(page.items.map(m => m.id));
    thread.messages = thread.messages.filter(m => (page.next ? m.at < from : false) || ids.has(m.id));
    merge(page.items);
    if (!thread.loaded) thread.older = page.next;
    const first = !thread.loaded;
    thread.loaded = true;
    if (visible('chat')) paintThread(first || undefined);
    const last = thread.messages.at(-1);
    const conversation = conversations.find(c => c.peer === thread.peer);
    if (last && last.sender === thread.peer && (last.id !== newest && (conversation?.unread || !first))) {
      env.locket.markRead(thread.id).catch(() => {});
      if (conversation) conversation.unread = false;
      paintBadge();
    }
  } catch (error) {
    if (mine !== run || thread !== open) return;
    if (!thread.loaded) $('chatEmpty').textContent = 'Chưa tải được tin nhắn. App sẽ tự thử lại.';
    handle(error, quiet);
  }
}

async function loadOlder() {
  const thread = open;
  if (!thread?.older) return;
  $('chatMore').disabled = true;
  try {
    const page = await env.locket.messages(thread.id, thread.older);
    if (thread !== open) return;
    thread.older = page.next;
    merge(page.items);
    paintThread(false);
  } catch (error) { handle(error); }
  $('chatMore').disabled = false;
}

async function deliver(message) {
  const mine = run, thread = open;
  message.state = 'sending';
  paintThread(true);
  try {
    if (message.canvas && !message.momentId) {
      message.momentId = await env.locket.chatPhoto(await encodeWebp(message.canvas), thread.peer);
      if (mine !== run) return;
      if (!message.momentId) throw new Error('Locket chưa nhận ảnh.');
    }
    const id = await env.locket.sendMessage(thread.peer, message.text, message.token, message.momentId || null);
    if (mine !== run) return;
    message.canvas = null;
    thread.id ||= id;
    message.state = 'sent';
  } catch (error) {
    if (mine !== run) return;
    message.state = 'failed';
    if (error?.kind === 'auth') return env.expired();
    if (error?.leaked) { setTrial({ state: 'bad' }); drop(thread, message); }
    if (error?.kind === 'rejected') toast(error.message);
  }
  if (thread !== open) return;
  paintThread(true);
  await refreshThread();
  if (!message.momentId || message.state !== 'sent') return;
  // Kiểm lại với máy chủ: tin có thật sự kèm ảnh không.
  const arrived = thread.messages.find(m => m.token === message.token);
  if (arrived && !arrived.moment && !arrived.photo) {
    locals.delete(message.token);
    paintThread();
    toast('Tin đã gửi nhưng Locket không kèm ảnh.');
  }
}

function drop(thread, message) {
  thread.pending = thread.pending.filter(m => m !== message);
  locals.delete(message.token);
  if (thread === open) paintThread();
}

/* ---------- Thử gửi riêng bằng hình mẫu ----------
   Trước khi gửi ảnh thật, người dùng tự kiểm chứng một lần rằng chỉ người nhận thấy ảnh. */
const TRIAL = 'chatphoto.v2';
const trial = () => { try { return JSON.parse(localStorage.getItem(TRIAL)) || {}; } catch (_) { return {}; } };
const setTrial = value => { try { localStorage.setItem(TRIAL, JSON.stringify(value)); } catch (_) { /* hỏi lại lần sau */ } };

async function photoAllowed(peer) {
  const now = trial(), name = person(peer).name || 'bạn này';
  if (now.state === 'ok') return true;
  if (now.state === 'bad') {
    await ask({ icon: '🔒', tone: 'error', title: 'Đang tắt gửi ảnh riêng', text: 'Locket đã để người khác thấy ảnh gửi riêng, nên app tắt chức năng này để giữ riêng tư.', actions: [['Đã hiểu', false, 'primary']] });
    return false;
  }
  if (now.state === 'sent') {
    const answer = await ask({
      icon: '👀', title: 'Có ai khác thấy hình mẫu không?', text: `Hỏi ${now.name} xem hình kỳ giông có hiện trong tin nhắn không, và nhờ một người bạn khác mở Locket xem có thấy nó không.`,
      actions: [[`Chỉ ${now.name} thấy`, 'ok', 'primary'], ['Người khác cũng thấy', 'bad'], [`${now.name} không xem được`, 'broken'], ['Chưa hỏi được', '']],
    });
    if (answer === 'ok') { setTrial({ state: 'ok' }); return true; }
    if (answer === 'bad' || answer === 'broken') {
      setTrial(answer === 'bad' ? { state: 'bad' } : {});
      try { await env.locket.deleteMoment(now.moment); toast('Đã xóa hình mẫu.'); } catch (_) { toast('Chưa xóa được hình mẫu, bạn xóa trong Locket nhé.'); }
    }
    return false;
  }
  const go = await ask({
    icon: '🧪', title: 'Thử trước bằng hình mẫu', text: `App sẽ gửi cho ${name} một hình kỳ giông thay cho ảnh của bạn. Khi chắc chắn không ai khác thấy hình đó, camera mới mở.`,
    actions: [['Gửi hình mẫu', true, 'primary'], ['Để sau', false]],
  });
  if (!go) return false;
  const image = new Image();
  image.src = 'img/nd/axo.webp';
  await image.decode();
  const canvas = canvasOf(720, 720), ctx = canvas.getContext('2d');
  const back = ctx.createLinearGradient(0, 0, 720, 720);
  back.addColorStop(0, '#ffd9ea');
  back.addColorStop(1, '#b9d8ff');
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, 720, 720);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 150, 150, 420, 420);
  const message = await sendPhoto(canvas, 'Mình thử gửi ảnh riêng, bạn có thấy hình này không?');
  if (message.state === 'sent' && message.momentId) setTrial({ state: 'sent', moment: message.momentId, name });
  return false;
}

async function sendPhoto(canvas, text) {
  const message = { id: null, token: crypto.randomUUID().toUpperCase(), sender: env.locket.session.uid, text, at: new Date().toISOString(), reactions: [], canvas, moment: true };
  if (locals.size > 20) locals.delete(locals.keys().next().value);
  locals.set(message.token, canvas.toDataURL('image/jpeg', 0.8));
  open.pending.push(message);
  await deliver(message);
  return message;
}

function sendText(raw) {
  const text = raw.trim();
  if (!text || !open) return;
  const message = { id: null, token: crypto.randomUUID().toUpperCase(), sender: env.locket.session.uid, text, at: new Date().toISOString(), reactions: [] };
  open.pending.push(message);
  deliver(message);
}

/* ---------- Thả cảm xúc, thu hồi, chép ---------- */
function pick(message) {
  if (message.state === 'failed') return deliver(message);
  if (!message.id) return;
  picked = message;
  const mine = message.sender === env.locket.session.uid;
  const current = message.reactions.find(r => r.sender === env.locket.session.uid)?.emoji;
  $('msgReacts').hidden = mine; // Locket chỉ cho thả cảm xúc vào tin của bạn bè
  for (const button of $('msgReacts').children) button.setAttribute('aria-pressed', String(button.textContent === current));
  $('msgPreview').textContent = clean(message.text) || '📷 Khoảnh khắc';
  $('msgCopy').hidden = !clean(message.text);
  $('msgRecall').hidden = !mine;
  openSheet('msgSheet');
}

async function react(emoji) {
  const thread = open, message = picked, me = env.locket.session.uid;
  closeSheets();
  const before = message.reactions;
  const remove = before.some(r => r.sender === me && r.emoji === emoji);
  message.reactions = [...before.filter(r => r.sender !== me), ...(remove ? [] : [{ sender: me, emoji }])];
  paintThread();
  try {
    await env.locket.react(thread.id, message.id, remove ? null : emoji);
  } catch (error) {
    message.reactions = before;
    if (thread === open) paintThread();
    handle(error);
  }
}

async function recall() {
  const thread = open, message = picked;
  closeSheets();
  const yes = await ask({ icon: '↩️', title: 'Thu hồi tin nhắn?', text: 'Tin sẽ biến mất ở cả hai bên và không lấy lại được.', actions: [['Thu hồi', true, 'primary'], ['Giữ lại', false]] });
  if (!yes) return;
  try {
    await env.locket.deleteMessage(thread.id, message.id);
    thread.messages = thread.messages.filter(m => m.id !== message.id);
    if (thread === open) paintThread();
  } catch (error) { handle(error); }
}

/* ---------- Tự cập nhật ---------- */
function schedule() {
  clearTimeout(timer);
  if (!env?.locket.loggedIn) return;
  timer = setTimeout(async () => {
    if (!document.hidden) {
      if (visible('chat')) { await refreshThread(); if (Date.now() - lastBadge > LIST_EVERY) { lastBadge = Date.now(); await refreshList(); } }
      else if (visible('chats') || (visible('home') && Date.now() - lastBadge > BADGE_EVERY)) { lastBadge = Date.now(); await refreshList(); }
    }
    schedule();
  }, visible('chats') ? LIST_EVERY : THREAD_EVERY);
}

function growInput() {
  const input = $('chatInput');
  input.style.height = 'auto';
  input.style.height = `${Math.min(120, input.scrollHeight + 2)}px`;
  $('chatSend').disabled = !input.value.trim();
}

/** Gọi sau khi đăng nhập xong. */
export function startChat() { run++; lastBadge = Date.now(); refreshList(); schedule(); }
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetChat() {
  run++;
  clearTimeout(timer);
  conversations = [];
  people = new Map();
  photos.clear();
  locals.clear();
  closeChatCam();
  open = picked = null;
  loadedList = false;
  for (const id of ['chatList', 'chatOthers', 'chatRows']) $(id).replaceChildren();
  $('chatInput').value = $('chatSearch').value = '';
  paintBadge();
}
export const friendsChanged = () => env && repaint();

export function initChat(handlers) {
  env = handlers;
  initLook();
  initChatCam();
  $('chatLook').onclick = () => openSheet('lookSheet');
  $('lookDone').onclick = closeSheets;
  $('chatCamera').onclick = async () => {
    const { peer } = open;
    if (!(await photoAllowed(peer))) return;
    openChatCam(person(peer).name || 'bạn này', (canvas, text) => { openChat(peer); sendPhoto(canvas, text); }, () => openChat(peer));
  };
  $('chatsClose').onclick = () => env.home();
  $('chatBack').onclick = openChats;
  $('chatSearch').oninput = paintList;
  $('chatMore').onclick = loadOlder;
  $('chatInput').oninput = growInput;
  // Giữ bàn phím mở khi bấm nút gửi.
  $('chatSend').onpointerdown = event => event.preventDefault();
  $('chatSend').onclick = () => { sendText($('chatInput').value); $('chatInput').value = ''; growInput(); };
  $('chatQuick').append(...['💛', '🔥', '😍', '💕', '😂', '🫶'].map(emoji => el('button', { type: 'button', textContent: emoji, onclick: () => sendText(emoji) })));
  $('msgReacts').append(...REACTIONS.map(emoji => el('button', { type: 'button', className: 'emoji', textContent: emoji, onclick: () => react(emoji) })));
  $('msgRecall').onclick = recall;
  $('msgCopy').onclick = async () => {
    closeSheets();
    try { await navigator.clipboard.writeText(picked.text); toast('Đã chép.'); } catch (_) { toast('Chưa chép được.'); }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !env.locket.loggedIn) return;
    if (visible('chat')) refreshThread();
    else if (visible('chats') || visible('home')) refreshList();
  });
}
