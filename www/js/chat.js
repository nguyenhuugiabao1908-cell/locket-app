// Nhắn tin với bạn bè Locket. Tin nhắn chỉ nằm trong bộ nhớ lúc mở app, không lưu xuống máy.
import { applyLook, initLook } from './chatlook.js';
import { $, el, arrange, keeper, show, openSheet, closeSheets, toast, ask, clock, dayOf } from './ui.js';
import { person, face, watchPeople } from './people.js';
import { cheer, flameChip, heard, keepUp, openPair, watchStreak, withdrawn } from './streak.js';

const REACTIONS = ['💛', '💖', '🥰', '😂', '🔥', '💋', '🫶', '❤️', '😍', '💕'];
const INVISIBLE = /^[\s\u200b\u200c\u200d\ufeff]*$/;
const THREAD_EVERY = 4000, LIST_EVERY = 15000, BADGE_EVERY = 45000;

let env = null;             // { locket, friends(), expired(), home() }
let conversations = [];
let loadedList = false;
let open = null;            // { peer, id, messages, older, pending, seenAt, loaded, back }
let picked = null;          // tin đang mở bảng thao tác
let run = 0;                // đổi khi đăng xuất, để bỏ kết quả cũ
let timer = 0;
let lastBadge = 0;

const visible = id => !$(id).hidden;
const clean = text => (INVISIBLE.test(text || '') ? '' : text);
const ago = time => {
  if (!time) return '';
  const date = new Date(time), minutes = Math.floor((Date.now() - date) / 60000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  return dayOf(date) === 'Hôm nay' ? clock(date) : dayOf(date);
};

function repaint() {
  if (visible('chats')) paintList();
  if (visible('chat')) paintHead();
}
/** Những cuộc trò chuyện đã tải. listed: danh sách đã về ít nhất một lần. */
export const talks = () => conversations;
export const listed = () => loadedList;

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

const { keep, forget } = keeper();
function paintList() {
  const row = (who, conversation) => {
    const last = conversation?.last;
    const preview = !last ? 'Bấm để bắt đầu trò chuyện'
      : `${last.sender === env.locket.session.uid ? 'Bạn: ' : ''}${env.inviteIn(last.text) ? '📸 Lời mời chụp chung' : clean(last.text) || '📷 Khoảnh khắc'}`;
    const when = ago(last?.at), chip = conversation && flameChip(who.uid);
    return keep(conversation?.id || who.uid, [who.name, who.avatar, preview, when, conversation?.unread, chip?.textContent, chip?.className], () => el('button', { type: 'button', className: `talk${conversation?.unread ? ' unread' : ''}`, onclick: () => openChat(who.uid) },
      face(who), el('span', { className: 'talk-text' }, el('span', { className: 'talk-name' }, el('strong', { textContent: who.name || 'Đang tải…' }), ...(chip ? [chip] : [])), el('small', { textContent: preview })),
      el('time', { textContent: when }), ...(conversation?.unread ? [el('b', { className: 'dot' })] : [])));
  };
  const wanted = $('chatSearch').value.trim().toLocaleLowerCase('vi');
  const match = who => !wanted || (who.name || '').toLocaleLowerCase('vi').includes(wanted);
  const talking = conversations.map(c => [person(c.peer), c]).filter(([who]) => match(who));
  const known = new Set(conversations.map(c => c.peer));
  const rest = env.friends().filter(f => f.uid && !known.has(f.uid) && match(f));
  arrange($('chatList'), talking.map(([who, c]) => row({ ...who, uid: c.peer }, c)));
  arrange($('chatOthers'), rest.map(who => row(who)));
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
    env.spotted?.(conversations);
    keepUp();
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
  $('chatWho').ariaLabel = `Chuỗi ngày và kỷ niệm với ${who.name || 'người này'}`;
  $('chatFace').replaceChildren(face(who));
  const chip = flameChip(open.peer);
  $('chatStreak').replaceChildren(...(chip ? [chip] : []));
}

/** back: nơi quay về khi bấm nút lùi; không có thì về danh sách trò chuyện. */
export function openChat(peer, back = null) {
  closeSheets();
  const conversation = conversations.find(c => c.peer === peer);
  open = { peer, id: conversation?.id || null, messages: [], older: null, pending: [], seenAt: conversation?.seenAt || null, loaded: false, back };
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
    const photo = message.photo && momentPhoto(message.photo);
    if (photo) bubble.append(el('img', { className: 'moment-photo', src: photo, alt: 'Khoảnh khắc' }));
    else if (message.moment) bubble.append(el('span', { className: 'moment', textContent: '📷 Khoảnh khắc' }));
    const invite = env.inviteIn(text);
    if (invite) bubble.append(inviteCard(invite, mine));
    else if (text) bubble.append(el('span', { textContent: text }));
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

/** Tin có link mời chụp chung thì hiện thành tấm thiệp, chạm vào nút là mở. */
function inviteCard(id, mine) {
  const open = el('b', { textContent: mine ? 'Xem lời mời' : 'Mở lời mời', onclick: event => { event.stopPropagation(); env.openInvite(id); } });
  return el('span', { className: 'invite-card' }, el('img', { src: 'img/nd/tim.webp', alt: '' }), el('strong', { textContent: mine ? 'Bạn mời chụp chung' : 'Mời bạn chụp chung' }), open);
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
    heard(thread.id, page.items, !page.next);
    if (!thread.loaded) thread.older = page.next;
    const first = !thread.loaded;
    thread.loaded = true;
    if (visible('chat')) { paintThread(first || undefined); cheer(thread.peer); }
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
    const id = await env.locket.sendMessage(thread.peer, message.text, message.token);
    if (mine !== run) return;
    thread.id ||= id;
    message.state = 'sent';
  } catch (error) {
    if (mine !== run) return;
    message.state = 'failed';
    if (error?.kind === 'auth') return env.expired();
    if (error?.kind === 'rejected') toast(error.message);
  }
  if (thread !== open) return;
  paintThread(true);
  refreshThread();
  if (thread.id && !conversations.some(c => c.id === thread.id)) refreshList(); // vừa nhắn câu đầu tiên với người này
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
  const yes = await ask({ sticker: 'tho', around: ['tim', 'may'], title: 'Thu hồi tin nhắn?', text: 'Tin sẽ biến mất ở cả hai bên và không lấy lại được.', actions: [['Thu hồi', true, 'primary'], ['Giữ lại', false]] });
  if (!yes) return;
  try {
    await env.locket.deleteMessage(thread.id, message.id);
    thread.messages = thread.messages.filter(m => m.id !== message.id);
    withdrawn(thread.id, message);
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
  photos.clear();
  open = picked = null;
  loadedList = false;
  forget();
  for (const id of ['chatList', 'chatOthers', 'chatRows']) $(id).replaceChildren();
  $('chatInput').value = $('chatSearch').value = '';
  paintBadge();
}
export function initChat(handlers) {
  env = handlers;
  watchPeople(repaint);
  watchStreak(repaint);
  initLook();
  $('chatLook').onclick = () => openSheet('lookSheet');
  $('lookDone').onclick = closeSheets;
  $('chatsClose').onclick = () => env.home();
  $('chatBack').onclick = () => { const back = open?.back; if (!back) return openChats(); open = null; back(); };
  $('chatSearch').oninput = paintList;
  $('chatMore').onclick = loadOlder;
  $('chatInput').oninput = growInput;
  $('chatInput').onblur = () => setTimeout(() => { if (open && visible('chat')) cheer(open.peer); }, 350); // gõ xong mới chúc mừng mốc
  $('chatWho').onclick = () => { if (open) openPair(open.peer); };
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
