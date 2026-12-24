// Chụp chung từ xa: mỗi người chụp một ảnh ở chỗ của mình, ghép thành một tấm có tên hai người ở dưới.
// Ảnh đi qua máy chủ của bản web (web/duo.js) và chỉ nằm tạm ở đó; tấm đã ghép thì cất trong máy này.
import { $, el, show, ask, wait, calm, toast, burst, countdown, flashOver, openSheet, closeSheets, modalState } from './ui.js';
import { createCamera, zoomBar } from './camera.js';
import { canvasOf, loadImage } from './media.js';
import { geometry } from './frames.js';
import { LOOKS, develop, mixOf, plain, sampleLooks } from './looks.js';
import { LAYOUTS, PAPERS, SIZE, STYLES, doll, paperOf, plateCard, plateFont, plateOf, platesReady, styleOf } from './plates.js';
import { person, face, watchPeople } from './people.js';
import { shelf } from './store.js';
import { direct } from './bridge.js';
import { fileWord, saveFile } from './save.js';
import { bare } from './sendto.js';
import { bellOffer, bellOn, openBell } from './bell.js';

const SITE = 'https://baobao5.nguyenhuugiabao1908.workers.dev';
const LINK = /[?&]moi=([\w-]{22})(?![\w-])/;
const DAY = 864e5, BEAT = 4000, SOON = 12_000, LATER = 90_000, PAST = 12;
const DETAIL = 1.6;          // ảnh gửi đi nét hơn ô trên tấm 1080 bấy nhiêu lần
const SIDES = ['host', 'guest'];

let env = null;              // { locket, friends(), me(), waiting(), idle(), home(), use(media), stopCamera(), expired() }
let run = 0;                 // đổi khi đăng xuất, để bỏ kết quả cũ
let rooms = [];              // những lượt đang dở trên máy chủ, theo lần hỏi gần nhất
let saved = new Map();       // những tấm cất trong máy của tài khoản này: mã -> mục
let wanted = '';             // mã trong link vừa mở, chờ đăng nhập xong thì xem
let linked = '';             // lời mời đã mở bằng link: người lạ mời cũng hiện
let now = null;              // lượt đang mở trên màn
let from = 'home';           // nơi quay về khi đóng
let camera = null;
let timer = 0, asked = 0, touched = 0, talking = false, off = false;
let moves = 0;               // số lần gửi thay đổi lên máy chủ, để bỏ câu trả lời đã cũ

const store = shelf('chung');
const me = () => env.locket.session?.uid || '';
/** Địa chỉ bản web, để làm link mời. */
export const site = () => (direct() ? location.origin : SITE);
const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch (_) { /* hết chỗ: lần sau hỏi lại */ } };
const visible = () => !$('duo').hidden;
const post = { method: 'POST' };

/** Tên ngắn để in dưới ảnh: chỉ lấy tên, không lấy họ. */
const shortName = uid => { const who = uid === me() ? env.me() : person(uid); return (who.first || who.name || '').trim(); };
const nameOf = uid => shortName(uid) || (uid === me() ? 'Mình' : 'Bạn ấy');
/** Tên tải từ Locket nên có khi chưa kịp về; chờ một chút rồi mới gọi tên. */
async function named(uid) {
  for (let i = 0; i < 25 && !shortName(uid); i++) await wait(150);
  return nameOf(uid);
}

/* ---------- Máy chủ ---------- */
// App trên iPhone hỏi máy chủ này khi bạn đang dùng Chụp chung, hoặc khi thấy lời mời trong tin nhắn; còn lại thì không liên lạc gì.
const USED = 'duo.used';
const using = () => direct() || Number(read(USED) || 0) > Date.now() - 2 * DAY;
const touch = () => write(USED, Date.now());

async function server(path, { method = 'GET', body, binary = false } = {}) {
  const token = await env.locket.token(), stop = new AbortController(), limit = setTimeout(() => stop.abort(), 40_000);
  if (method === 'POST') moves++;
  try {
    const response = await fetch(`${direct() ? '' : SITE}/api/duo${path}`, { method, body, signal: stop.signal, cache: 'no-store', credentials: 'omit', headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'image/jpeg' }) } });
    if (response.ok) return binary ? await response.arrayBuffer() : await response.json();
    const { error } = await response.json().catch(() => ({}));
    if (response.status === 403) off = true;
    throw Object.assign(new Error(error || 'Máy chủ chụp chung đang bận. Thử lại sau nhé.'), { status: response.status });
  } catch (error) {
    if (error.status || error.kind) throw error;
    throw new Error('Không kết nối được máy chủ chụp chung. Kiểm tra mạng rồi thử lại.');
  } finally { clearTimeout(limit); if (method === 'POST') moves++; }
}
const GONE = 404;

/** Hỏi máy chủ xem có gì mới. Lỗi mạng thì im lặng, nhịp sau hỏi lại. */
async function refresh() {
  if (off || !env.locket.loggedIn) return;
  const mine = run, before = moves;
  asked = Date.now();
  try {
    const next = (await server('')).rooms;
    if (mine !== run) return;
    if (before !== moves) { asked = 0; return; } // trong lúc chờ đã mời, nhận lời hay hủy: danh sách này cũ rồi, nhịp sau hỏi lại
    rooms = next;
    const alive = new Map(rooms.map(room => [room.id, room]));
    for (const entry of [...saved.values()]) if (entry.state === 'wait' && !alive.has(entry.id) && now?.id !== entry.id) await forget(entry.id); // hết hạn, hoặc đã hủy ở máy khác
    for (const room of rooms) if (room.state === 'done') try { await receive(room); } catch (_) { /* tải hụt tấm này thì nhịp sau tải lại, các tấm khác vẫn chạy */ }
    if (mine !== run) return;
    follow(alive);
    paintNews();
  } catch (_) { /* chưa có mạng */ }
}

/** Đủ hai ảnh: tải về cất trong máy. Đã xem rồi mà lần trước chưa kịp báo thì báo lại, để máy chủ xóa ảnh. */
async function receive(room) {
  const mine = run, old = saved.get(room.id);
  if (old?.state === 'done') { if (!old.fresh) seen(room.id); return old; }
  const shots = await Promise.all(SIDES.map((side, i) => old?.shots[i] || server(`/${room.id}/shot/${side}`, { binary: true })));
  if (mine !== run) return null;
  const entry = { ...old, id: room.id, owner: me(), host: room.host, guest: room.guest, layout: room.layout, style: room.style, paper: room.paper, names: null, at: Date.now(), state: 'done', fresh: true, shots };
  await keep(entry);
  return entry;
}
const seen = id => server(`/${id}/seen`, post).then(() => { rooms = rooms.filter(room => room.id !== id); }, () => {});

/* ---------- Cất trong máy ---------- */
async function keep(entry) {
  saved.set(entry.id, entry);
  try { await store.put(entry); } catch (_) { /* hết chỗ: chỉ giữ tới khi đóng app */ }
  const old = [...saved.values()].filter(e => e.state === 'done').sort((a, b) => b.at - a.at).slice(PAST);
  for (const { id } of old) await forget(id);
}
async function forget(id) { saved.delete(id); try { await store.remove(id); } catch (_) { /* lần sau dọn */ } }
async function load() {
  const mine = run, owner = me(), list = await store.all();
  if (mine !== run) return;
  saved = new Map(list.filter(entry => entry.owner === owner).map(entry => [entry.id, entry]));
}
const picture = bytes => loadImage(new Blob([bytes], { type: 'image/jpeg' }));

/* ---------- Vẽ tấm ghép ---------- */
const WASH = [['#ffe3ec', '#e6dcff'], ['#e2f0ff', '#e3e0ff']];
/** Ghế chưa có ảnh: nền màu nhẹ và một bạn thú bông ngồi giữ chỗ. */
function paintEmpty(ctx, [x, y, w, h], i, alone) {
  const wash = ctx.createLinearGradient(x, y, x + w, y + h);
  WASH[i].forEach((color, at) => wash.addColorStop(at, color));
  ctx.fillStyle = wash;
  ctx.fillRect(x, y, w, h);
  if (!alone) doll(ctx, i, x + w / 2, y + h / 2);
}
/** Hai ảnh đặt vào hai ô, chưa phủ khung. seats: ảnh { image, zoom, x, y }, null là ghế trống, 'wait' là ghế trống không vẽ thú bông, 'camera' là chừa chỗ cho camera ở dưới. */
function paintSeats(ctx, layout, seats) {
  ctx.imageSmoothingQuality = 'high';
  LAYOUTS[layout].windows.forEach(([x, y, w, h], i) => {
    const seat = seats[i];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 3, y - 3, w + 6, h + 6); // lấn dưới khung vài điểm để mép không hở
    ctx.clip();
    if (seat === 'camera') ctx.clearRect(0, 0, SIZE, SIZE);
    else if (!seat || seat === 'wait') paintEmpty(ctx, [x - 3, y - 3, w + 6, h + 6], i, seat);
    else ctx.drawImage(seat.image.element, ...geometry(seat, [x, y, w, h]));
    ctx.restore();
  });
}
/** Trả bộ nhớ của canvas dùng xong ngay, vì Safari giới hạn tổng bộ nhớ canvas. */
const free = canvas => { if (canvas) canvas.width = canvas.height = 0; };
let plate = { key: '', canvas: null };
/** Khung và tên của tấm đang mở, chỉ vẽ lại khi có gì đổi. */
function plateNow() {
  const look = { layout: now.layout, style: now.style, paper: now.paper, names: now.names }, key = JSON.stringify(look);
  if (plate.key !== key) {
    plate = { key, canvas: plateOf(look, plate.canvas || undefined) };
    // Hình và phông có thể chưa tải xong: xong thì vẽ lại.
    Promise.all([platesReady(), plateFont(styleOf(look.style), look.names)]).then(() => { if (plate.key === key && !plate.sure) { plate.canvas = plateOf(look, plate.canvas); plate.sure = true; if (now && visible()) paint(); } });
  }
  return plate.canvas;
}
let arrival = null;          // ảnh vừa tới đang hiện dần: { i, from }
function paint() {
  const canvas = $('duoCanvas'), ctx = canvas.getContext('2d'), seats = [...now.seats];
  if (now.step === 'camera') seats[now.mine] = 'camera';
  if (now.step === 'wait') seats[1] = 'wait';
  ctx.clearRect(0, 0, SIZE, SIZE);
  paintSeats(ctx, now.layout, seats);
  if (arrival) {
    const part = Math.min(1, (performance.now() - arrival.from) / 900), [x, y, w, h] = LAYOUTS[now.layout].windows[arrival.i];
    ctx.save();
    ctx.globalAlpha = (1 - part) ** 2;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.restore();
    if (part < 1) requestAnimationFrame(() => { if (now && visible()) paint(); }); else arrival = null;
  }
  ctx.drawImage(plateNow(), 0, 0);
}
/** Tấm hoàn chỉnh cỡ 1080. */
function whole() {
  const canvas = canvasOf(SIZE, SIZE), photos = canvasOf(SIZE, SIZE), cover = canvasOf(SIZE, SIZE), ctx = photos.getContext('2d');
  ctx.fillStyle = paperOf(styleOf(now.style), now.paper);
  ctx.fillRect(0, 0, SIZE, SIZE);
  paintSeats(ctx, now.layout, now.seats);
  cover.getContext('2d').drawImage(plateNow(), 0, 0);
  canvas.getContext('2d').drawImage(photos, 0, 0);
  canvas.getContext('2d').drawImage(cover, 0, 0);
  return { element: canvas, width: SIZE, height: SIZE, photos, cover, lift: SIZE - LAYOUTS[now.layout].strips[1][1] };
}

/* ---------- Các bước trên màn ---------- */
const TITLES = { start: 'Chụp chung', camera: 'Ảnh của bạn', adjust: 'Chỉnh ảnh của bạn', wait: 'Đang chờ', done: 'Chụp chung' };
/** Đổi sang tấm khác, trả bộ nhớ của ảnh gốc đang chỉnh dở. */
const turnTo = next => { free(now?.raw?.element); free(now?.desk); now = next; };
const begin = values => ({ id: '', step: 'start', mine: 0, layout: 'a', style: 'tim', paper: '', names: ['', ''], seats: [null, null], raw: null, look: '', ...values });

function go(step) {
  now.step = step;
  $('duo').dataset.step = step;
  for (const node of $('duo').querySelectorAll('[data-duo]')) node.hidden = !node.dataset.duo.split(' ').includes(step);
  $('duoTitle').textContent = TITLES[step];
  if (step !== 'camera') $('duoOff').hidden = true;
  if (!visible()) { env.stopCamera(); closeSheets(); show('duo'); }
  if (step === 'camera') { fitLens(); camera.start(); } else camera.stop();
  $('duoBody').scrollTop = 0;
  paintBar();
  if (step === 'start') paintStart();
  if (step === 'start' || step === 'done') paintStyles();
  if (step === 'adjust') paintLooks();
  if (step === 'wait') paintWait();
  paintBell();
  if (step === 'done') { $('duoNameA').value = now.names[0]; $('duoNameB').value = now.names[1]; }
  if (step === 'camera') {
    $('duoAsk').textContent = now.mine ? `Tạo dáng cùng ${now.names[0]} nào!` : 'Tạo dáng thật xinh nào!';
    $('duoHint').textContent = now.mine ? 'Canh theo ảnh bên kia cho hợp dáng nhé.' : 'Ô còn lại để dành cho người bạn mời.';
  }
  paint();
}
/** Hai nút dưới cùng của từng bước: [phụ, chính], mỗi nút là [nhãn, việc]. */
function paintBar() {
  const peer = now.names[now.mine ? 0 : 1];
  const [second, main] = {
    start: [null, ['Chụp phần của bạn', () => go('camera')]],
    camera: [null, null],
    adjust: [['Chụp lại', () => go('camera')], now.mine ? [`Xong, gửi cho ${peer}`, finish] : ['Chọn bạn để mời', pickFriend]],
    wait: [['Hủy lời mời', cancel], ['Về màn chụp', () => env.home()]],
    done: [['Lưu về máy', save], ['Đăng lên Locket', publish]],
  }[now.step];
  $('duoBar').hidden = !main;
  for (const [node, action] of [[$('duoSecond'), second], [$('duoMain'), main]]) {
    node.hidden = !action;
    node.textContent = action?.[0] || '';
    node.onclick = action?.[1] || null;
  }
}

/* ---------- Bắt đầu: chọn bố cục và kiểu ---------- */
/** origin: 'booth' hay 'home', nơi quay về khi đóng. */
export function openDuo(origin = 'home') {
  from = origin;
  touch();
  write('seen.duo', '1');
  $('duoOpen').classList.remove('is-new');
  const { layout, style, paper } = now?.step === 'start' ? now : begin();
  turnTo(begin({ layout, style, paper, names: [nameOf(me()), 'Bạn thân'] }));
  go('start');
  refresh();
}
function paintStart() {
  for (const button of $('duoLayouts').children) button.setAttribute('aria-selected', String(button.dataset.layout === now.layout));
  $('duoRooms').replaceChildren(...news().map(item => el('button', { type: 'button', className: 'talk duo-row', onclick: item.open },
    face(person(item.uid)), el('span', { className: 'talk-text' }, el('strong', { textContent: item.title }), el('small', { textContent: item.text })), ...(item.hot ? [el('b', { className: 'dot' })] : []))));
  const past = [...saved.values()].filter(entry => entry.state === 'done').sort((a, b) => b.at - a.at);
  $('duoPast').hidden = !past.length;
  $('duoPastList').replaceChildren(...past.map(entry => {
    const image = el('img', { alt: '', src: entry.thumb || '' }), button = el('button', { type: 'button', onclick: () => openResult(entry) }, image, el('span', { textContent: `${entry.names?.[0] || nameOf(entry.host)} & ${entry.names?.[1] || nameOf(entry.guest)}` }));
    if (!entry.thumb) image.hidden = true;
    return button;
  }));
}
let cardsFor = '';
function paintStyles() {
  if (!$('duoStyles').children.length) {
    $('duoStyles').append(...STYLES.map(({ id, label }) => {
      const button = el('button', { type: 'button', onclick: () => change({ style: id }) }, canvasOf(240, 132), el('span', { textContent: label }));
      button.dataset.style = id;
      return button;
    }));
    $('duoPapers').append(...PAPERS.map(([id, color, label]) => { const button = el('button', { type: 'button', title: label, ariaLabel: `Màu khung: ${label}`, onclick: () => change({ paper: id }) }); button.dataset.paper = id; if (color) button.style.background = color; return button; }));
  }
  const name = now.names[now.mine] || 'Bảo';
  if (cardsFor !== name) {
    cardsFor = name;
    platesReady().then(() => { for (const card of $('duoStyles').children) { const { style } = card.dataset; plateFont(styleOf(style), [name]).then(() => { if (cardsFor === name) plateCard(card.firstElementChild, style, name); }); } });
  }
  for (const card of $('duoStyles').children) card.setAttribute('aria-pressed', String(card.dataset.style === now.style));
  for (const dot of $('duoPapers').children) { dot.setAttribute('aria-pressed', String(dot.dataset.paper === now.paper)); if (!dot.dataset.paper) dot.style.background = `linear-gradient(135deg,${styleOf(now.style).paper} 50%,${styleOf(now.style).ink} 50%)`; }
}
let saving = 0;
/** Đổi kiểu, màu khung hay tên. Tấm đã xong thì nhớ luôn lựa chọn mới. */
function change(values) {
  Object.assign(now, values);
  paintStyles();
  paint();
  if (now.step !== 'done') return;
  clearTimeout(saving);
  const entry = saved.get(now.id), { style, paper, names, seats } = now;
  if (entry) saving = setTimeout(() => { Object.assign(entry, { style, paper, names }); entry.thumb = thumbOf(entry, seats); keep(entry); }, 500);
}

/* ---------- Chụp ---------- */
let seconds = 0, counting = false;
/** Camera nằm đúng trong ô của mình; tấm khung ở trên che phần còn lại. */
function fitLens() {
  const [x, y, w, h] = LAYOUTS[now.layout].windows[now.mine], part = value => `${value / SIZE * 100}%`;
  Object.assign($('duoLens').style, { left: part(x), top: part(y), width: part(w), height: part(h) });
}
async function snap() {
  if (counting) return;
  if (!camera.ready) return toast('Camera chưa sẵn sàng.');
  const token = camera.token;
  counting = true;
  await countdown($('duoCount'), seconds, () => token === camera.token);
  counting = false;
  if (token !== camera.token || !camera.ready) return;
  flashOver($('duoFlash'));
  take(camera.grab(false));
}
/** Nhận ảnh vừa chụp hoặc chọn từ máy, thu về cỡ vừa phải để lên màu cho nhanh. */
function take(image) {
  const k = Math.min(1, 1920 / Math.max(image.width, image.height)), element = canvasOf(Math.round(image.width * k), Math.round(image.height * k)), ctx = element.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image.element, 0, 0, element.width, element.height);
  if (image.element.tagName === 'CANVAS') free(image.element);
  free(now.raw?.element);
  now.raw = { element, width: element.width, height: element.height };
  now.look = '';
  now.seats[now.mine] = { image: now.raw, zoom: 1, x: 0, y: 0 };
  go('adjust');
}
function paintLooks() {
  if (!$('duoLooks').children.length) $('duoLooks').append(...LOOKS.map(({ id, label }) => {
    const button = el('button', { type: 'button', onclick: () => tint(id) }, canvasOf(150, 150), el('span', { textContent: label }));
    button.dataset.look = id;
    return button;
  }));
  sampleLooks({ kind: 'image', media: now.raw, crop: { zoom: 1, x: 0.5, y: 0.5 } }, [...$('duoLooks').children].map(card => [card.dataset.look, card.firstElementChild]));
  markLook();
}
const markLook = () => { for (const card of $('duoLooks').children) card.setAttribute('aria-pressed', String(card.dataset.look === now.look)); };
/** Lên màu cả tấm ảnh một lần, để lúc kéo căn khỏi phải tính lại. */
function tint(look) {
  now.look = look;
  markLook();
  const { element, width, height } = now.raw, seat = now.seats[now.mine];
  if (look) {
    now.desk ||= canvasOf(width, height);
    Object.assign(now.desk, { width, height });
    now.desk.getContext('2d', { willReadFrequently: true }).drawImage(element, 0, 0);
    seat.image = { element: develop(now.desk, { ...plain(), id: look, mix: mixOf(look) }), width, height };
  } else seat.image = now.raw;
  paint();
}
/** Phần ảnh nằm trong ô, đúng như đang thấy, thành tệp JPEG để gửi đi. */
async function myShot() {
  const [, , w, h] = LAYOUTS[now.layout].windows[now.mine], canvas = canvasOf(Math.round(w * DETAIL), Math.round(h * DETAIL)), ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(now.seats[now.mine].image.element, ...geometry(now.seats[now.mine], [0, 0, w, h]));
  for (const quality of [0.9, 0.8, 0.6]) {
    const blob = await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Không nén được ảnh.'))), 'image/jpeg', quality));
    if (blob.size < 1_400_000 || quality < 0.7) { free(canvas); return blob.arrayBuffer(); }
  }
}

/* ---------- Người mời ---------- */
function paintFriends() {
  const friends = env.friends(), wanted = bare($('duoSearch').value.trim()), label = friend => friend.name || (friend.loaded ? 'Bạn Locket' : 'Đang tải…');
  // Ai vừa chụp chung thì đứng đầu.
  const lately = new Map([...saved.values()].sort((a, b) => a.at - b.at).map((entry, i) => [entry.host === me() ? entry.guest : entry.host, i + 1]));
  const rows = friends.filter(friend => !wanted || bare(label(friend)).includes(wanted)).sort((a, b) => (lately.get(b.uid) || 0) - (lately.get(a.uid) || 0));
  $('duoFriendState').textContent = friends.length ? rows.length ? 'Bạn ấy sẽ thấy lời mời trên web hoặc app này, kèm một tin nhắn Locket có link.' : 'Không tìm thấy ai tên như vậy.' : env.waiting() ? 'Đang tải danh sách bạn bè…' : 'Chưa có danh sách bạn bè. Vào Menu → Bạn bè, bấm "Tải lại".';
  $('duoFriends').replaceChildren(...rows.map(friend => el('button', { type: 'button', className: 'pick', onclick: () => invite(friend.uid, label(friend)) }, face(friend), el('strong', { textContent: label(friend) }))));
}
function pickFriend() { $('duoSearch').value = ''; paintFriends(); openSheet('duoSheet'); $('duoFriends').scrollTop = 0; }

const letter = id => `📸 Chụp chung với mình nhé! Mở link, chụp phần của bạn là có ngay tấm ảnh hai đứa: ${site()}/?moi=${id}`;
const tell = (friend, id) => env.locket.sendMessage(friend, letter(id), crypto.randomUUID().toUpperCase()).then(() => true, error => { if (error?.kind === 'auth') env.expired(); return false; });

async function invite(uid, name) {
  closeSheets();
  const yes = await ask({ sticker: 'tim', around: ['sao', 'no', 'may', 'gau'], title: `Mời ${name} chụp chung?`, text: 'Ảnh của bạn được gửi tới riêng bạn ấy, kèm một tin nhắn Locket có link mời.', note: 'Ảnh nằm tạm trên máy chủ, xóa ngay khi cả hai đã xem hoặc sau 24 giờ.', actions: [['Gửi lời mời', true, 'primary'], ['Để mình xem lại', false]] });
  if (!yes || !now) return;
  const mine = run, job = now;
  modalState({ sticker: 'tenlua', around: ['sao', 'may', 'tim'], tone: 'working', title: 'Đang gửi lời mời…', text: 'Một chút thôi nhé ✨' });
  try {
    const bytes = await myShot();
    const { room } = await server(`?guest=${encodeURIComponent(uid)}&layout=${job.layout}&style=${job.style}&paper=${job.paper}`, { ...post, body: bytes });
    if (mine !== run) return;
    touch();
    rooms = [room, ...rooms.filter(r => !(r.guest === uid && r.host === me() && r.state === 'invited'))];
    const entry = { id: room.id, owner: me(), at: room.at, state: 'wait', shots: [bytes, null] };
    await keep(entry);
    const told = await tell(uid, room.id);
    if (mine !== run) return;
    $('modal').hidden = true;
    await openWait(room);
    toast(told ? `Đã gửi lời mời cho ${name} 💌` : 'Đã mời, nhưng tin nhắn Locket chưa đi. Bấm "Chép link mời" rồi gửi giúp mình nhé.');
  } catch (error) {
    if (mine !== run) return;
    if (error.kind === 'auth') return env.expired();
    await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: 'Chưa gửi được lời mời', text: error.message, note: 'Ảnh của bạn vẫn còn đây, thử lại nhé.', actions: [['Đóng', true, 'primary']] });
  }
}

/** Màn chờ của người mời: ảnh của mình đã ngồi sẵn, ghế bên kia chờ bạn. */
async function openWait(room) {
  const entry = saved.get(room.id), mine = run;
  let bytes = entry?.shots[0];
  try { bytes ||= await server(`/${room.id}/shot/host`, { binary: true }); } catch (error) { return toast(error.message); }
  const image = await picture(bytes), name = await named(room.guest);
  if (mine !== run) return;
  turnTo(begin({ id: room.id, room, layout: room.layout, style: room.style, paper: room.paper, names: [nameOf(me()), name], seats: [{ image, zoom: 1, x: 0, y: 0 }, null], back: listed() }));
  go('wait');
}
const hours = room => { const left = room.until - Date.now(); return left > 36e5 ? `${Math.floor(left / 36e5)} giờ` : `${Math.max(1, Math.floor(left / 6e4))} phút`; };
function paintWait() {
  const { room, names: [, name] } = now, [x, y, w, h] = LAYOUTS[now.layout].windows[1], part = value => `${value / SIZE * 100}%`, taken = room.state === 'accepted';
  Object.assign($('duoSeat').style, { left: part(x), top: part(y), width: part(w), height: part(h) });
  $('duoSeat').replaceChildren(el('span', { className: 'duo-pulse' }, face(person(room.guest))), el('b', { textContent: taken ? 'đang chụp…' : 'đang chờ…' }));
  $('duoSteps').replaceChildren(...[['Đã gửi lời mời', true], [taken ? `${name} đã nhận lời` : `Chờ ${name} nhận lời`, taken], [`${name} chụp xong là ghép ngay`, false]].map(([text, done], i, all) => el('li', { className: done ? 'done' : all[i - 1]?.[1] !== false ? 'now' : '', textContent: text })));
  $('duoLeft').textContent = `${bellOffer() ? '' : `Cứ dùng app như bình thường, có ảnh là mình báo${bellOn() ? ' ra màn hình khóa' : ''}. `}Lời mời còn ${hours(room)}.`;
  $('duoTell').disabled = taken;
}
/** Lời nhắc bật thông báo, chỉ hiện khi máy này bật được mà chưa bật. */
export function paintBell() {
  const waiting = now?.step === 'wait', offer = bellOffer() && (waiting || now?.step === 'start');
  $('duoBell').hidden = !offer;
  $('duo').classList.toggle('ringing', offer && waiting); // thu tấm ghép lại một chút cho lời nhắc có chỗ
  if (!visible() || !(waiting || now?.step === 'start')) return;
  (waiting ? $('duoSteps') : $('duoPast')).after($('duoBell'));
  $('duoBellTitle').textContent = waiting ? `Báo khi ${now.names[1]} chụp xong` : 'Báo khi có người mời bạn';
  if (waiting) paintWait();
}
/** Máy chủ vừa trả lời: cập nhật màn chờ đang mở. */
function follow(alive) {
  if (now?.step !== 'wait' || !visible() || talking) return;
  const room = alive.get(now.id), entry = saved.get(now.id);
  if (entry?.state === 'done') return void openResult(entry, true);
  if (room?.state === 'declined') return void declined(room);
  if (room?.state === 'done') return; // ảnh đang trên đường về, nhịp sau tải lại
  if (room) { if (room.state !== now.room.state) toast(`${now.names[1]} đã nhận lời, đang chụp 📸`); now.room = room; return paintWait(); }
  forget(now.id);
  toast('Lời mời này đã hết hạn hoặc đã được xem ở máy khác.');
  openDuo(from);
}
async function cancel() {
  const { id, names: [, name] } = now;
  talking = true;
  const yes = await ask({ sticker: 'tho', around: ['tim', 'may'], title: 'Hủy lời mời?', text: `${name} sẽ không thấy lời mời nữa và ảnh của bạn được xóa khỏi máy chủ ngay.`, actions: [['Hủy lời mời', true, 'primary'], ['Chờ tiếp', false]] });
  talking = false;
  const landed = saved.get(id);
  if (landed?.state === 'done') { toast(`${name} vừa chụp xong rồi nè!`); return openResult(landed, true); } // xong đúng lúc đang hỏi
  if (!yes) return;
  try { await server(`/${id}/drop`, post); } catch (error) { if (error.status !== GONE) return toast(error.message); }
  rooms = rooms.filter(room => room.id !== id);
  await forget(id);
  toast('Đã hủy lời mời.');
  openDuo(from);
}

/* ---------- Người được mời ---------- */
/** Hiện lời mời kèm ảnh của người mời. */
async function offer(room) {
  if (talking) return;
  talking = true;
  const mine = run;
  try {
    const [bytes, name] = await Promise.all([server(`/${room.id}/shot/host`, { binary: true }), named(room.host)]), image = await picture(bytes), names = [name, nameOf(me())];
    await Promise.all([platesReady(), plateFont(styleOf(room.style), names)]);
    if (mine !== run) return;
    const seats = [{ image, zoom: 1, x: 0, y: 0 }, null], ctx = $('modalPreview').getContext('2d');
    ctx.save();
    ctx.scale(0.5, 0.5);
    paintSeats(ctx, room.layout, seats);
    const cover = plateOf({ ...room, names });
    ctx.drawImage(cover, 0, 0);
    ctx.restore();
    free(cover);
    $('polaroid').className = 'polaroid';
    const choice = await ask({ stage: 'photo', around: ['tim', 'no', 'sao', 'may'], title: `${name} mời bạn chụp chung`, text: `${name} chụp xong phần của mình rồi, chỉ còn thiếu bạn thôi!`, chip: `Còn ${hours(room)}`, pair: true, actions: [['Chấp nhận', 'yes', 'primary'], ['Từ chối', 'no'], ['Để sau', '']] });
    if (mine !== run) return;
    if (choice === 'yes') {
      const { room: next } = await server(`/${room.id}/accept`, post);
      touch();
      rooms = rooms.map(r => (r.id === next.id ? next : r));
      sit(next, bytes, image, names);
    }
    if (choice === 'no') {
      await server(`/${room.id}/drop`, post);
      rooms = rooms.filter(r => r.id !== room.id);
      toast(`Đã từ chối. Ảnh của ${name} đã được xóa khỏi máy chủ.`);
    }
  } catch (error) {
    if (mine !== run) return;
    rooms = error.status === GONE ? rooms.filter(r => r.id !== room.id) : rooms;
    toast(error.status === GONE ? 'Lời mời này không còn nữa.' : error.message);
  } finally { talking = false; paintNews(); }
}
function sit(room, given, image, names) {
  from = 'home';
  turnTo(begin({ id: room.id, room, given, mine: 1, layout: room.layout, style: room.style, paper: room.paper, names, seats: [{ image, zoom: 1, x: 0, y: 0 }, null] }));
  go('camera');
}
/** Đã nhận lời nhưng chưa chụp xong: mở lại đúng chỗ. */
async function resume(room) {
  if (now?.id === room.id && now.mine) return go(now.raw ? 'adjust' : 'camera');
  try { const [bytes, name] = await Promise.all([server(`/${room.id}/shot/host`, { binary: true }), named(room.host)]); sit(room, bytes, await picture(bytes), [name, nameOf(me())]); } catch (error) { toast(error.message); refresh(); }
}
async function finish() {
  const mine = run, job = now, name = job.names[0];
  modalState({ sticker: 'tenlua', around: ['sao', 'may', 'tim'], tone: 'working', title: 'Đang ghép hai bạn…', text: 'Một chút thôi nhé ✨' });
  try {
    const bytes = await myShot();
    await server(`/${job.id}/shot`, { ...post, body: bytes });
    if (mine !== run) return;
    const { host, guest, layout, style, paper } = job.room, entry = { id: job.id, owner: me(), host, guest, layout, style, paper, names: null, at: Date.now(), state: 'done', fresh: true, shots: [job.given, bytes] };
    await keep(entry);
    $('modal').hidden = true;
    await openResult(entry, true);
    toast(`${name} cũng nhận được tấm này rồi 💞`);
  } catch (error) {
    if (mine !== run) return;
    if (error.kind === 'auth') return env.expired();
    const gone = error.status === GONE;
    // Mạng đứt ngay sau khi ảnh đã tới nơi: máy chủ có đủ đôi rồi thì coi như xong.
    const landed = gone && await server(`/${job.id}`).then(({ room }) => (room.state === 'done' ? receive(room) : null), () => null);
    if (mine !== run) return;
    if (landed) { $('modal').hidden = true; return openResult(landed, true); }
    if (gone) rooms = rooms.filter(room => room.id !== job.id);
    const mineOnly = await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: gone ? 'Lời mời không còn nữa' : 'Chưa gửi được ảnh', text: gone ? `${name} đã hủy, hoặc lời mời đã quá 24 giờ. Ảnh của bạn vẫn còn đây.` : error.message, actions: gone ? [['Lưu ảnh của mình', true, 'primary'], ['Đóng', false]] : [['Đóng', false, 'primary']] });
    if (mineOnly) saveFile('AnhCuaMinh.jpg', new Blob([await myShot()], { type: 'image/jpeg' })).catch(() => toast('Chưa lưu được ảnh.'));
    if (gone) env.home();
  }
}

/* ---------- Tấm đã ghép ---------- */
let opening = '';
/** arrived: ảnh bên kia vừa tới, cho hiện dần lên. */
async function openResult(entry, arrived = false) {
  if (opening === entry.id) return;
  opening = entry.id;
  try { await reveal(entry, arrived); } finally { opening = ''; }
}
async function reveal(entry, arrived) {
  const mine = run, side = entry.host === me() ? 0 : 1, back = listed();
  const [images, names] = await Promise.all([Promise.all(entry.shots.map(picture)), entry.names || Promise.all([named(entry.host), named(entry.guest)])]);
  if (mine !== run) return;
  if (!visible()) from = 'home';
  turnTo(begin({ id: entry.id, mine: side, layout: entry.layout, style: entry.style, paper: entry.paper, names: [...names], seats: images.map(image => ({ image, zoom: 1, x: 0, y: 0 })), back }));
  arrival = arrived && !calm() ? { i: 1 - side, from: performance.now() } : null;
  go('done');
  if (arrived) burst();
  const first = entry.fresh, { seats } = now;
  Object.assign(entry, { fresh: false, names: [...names] });
  await Promise.all([platesReady(), plateFont(styleOf(entry.style), names)]);
  if (mine !== run) return;
  entry.thumb = thumbOf(entry, seats);
  await keep(entry);
  if (first) seen(entry.id);
  paintNews();
}
/** Ảnh nhỏ cho danh sách. */
function thumbOf(look, seats) {
  const small = canvasOf(240, 240), ctx = small.getContext('2d');
  ctx.scale(240 / SIZE, 240 / SIZE);
  paintSeats(ctx, look.layout, seats);
  const cover = plateOf(look);
  ctx.drawImage(cover, 0, 0);
  free(cover);
  return small.toDataURL('image/jpeg', 0.86);
}
/** Mở từ danh sách trong màn Chụp chung thì đóng lại là về danh sách. */
const listed = () => visible() && now?.step === 'start';

async function save() {
  try {
    const { element, photos, cover } = whole(), blob = await new Promise((resolve, reject) => element.toBlob(b => (b ? resolve(b) : reject(new Error('jpeg'))), 'image/jpeg', 0.95));
    for (const canvas of [element, photos, cover]) free(canvas);
    await saveFile(`ChupChung_${fileWord(now.names[0])}_${fileWord(now.names[1])}.jpg`, blob);
  } catch (_) { toast('Chưa lưu được ảnh.'); }
}
function publish() { camera.stop(); env.use(whole()); }
async function trash() {
  const { id } = now, yes = await ask({ sticker: 'thungrac', around: ['tim', 'sao', 'no'], title: 'Xóa tấm này?', text: 'Chỉ xóa khỏi máy của bạn. Người kia vẫn giữ tấm của họ.', actions: [['Xóa', true, 'primary'], ['Giữ lại', false]] });
  if (!yes) return;
  clearTimeout(saving);
  await forget(id);
  openDuo(from);
}

/* ---------- Báo tin ---------- */
const friendly = uid => env.friends().some(friend => friend.uid === uid);
/** Những việc của mình, việc cần làm ngay đứng trước. hot: nên báo ra màn chụp. */
function news() {
  const list = [];
  for (const entry of saved.values()) if (entry.state === 'done' && entry.fresh) { const uid = entry.host === me() ? entry.guest : entry.host; list.push({ id: entry.id, kind: 'done', hot: true, uid, title: `${nameOf(uid)} chụp xong rồi`, text: 'Bấm để xem tấm ảnh chung của hai bạn', open: () => openResult(entry, true) }); }
  for (const room of rooms) {
    if (saved.get(room.id)?.state === 'done') continue;
    const uid = room.mine === 'host' ? room.guest : room.host, name = nameOf(uid);
    if (room.mine === 'guest' && !friendly(uid) && room.id !== linked) continue; // người lạ thì phải tự mở link mới thấy
    if (room.mine === 'guest' && room.state === 'invited') list.push({ id: room.id, kind: 'invite', hot: true, uid, title: `${name} mời bạn chụp chung`, text: `Còn ${hours(room)}`, open: () => offer(room) });
    if (room.mine === 'guest' && room.state === 'accepted') list.push({ id: room.id, kind: 'resume', hot: true, uid, title: `Chụp tiếp với ${name}`, text: `${name} đang chờ phần của bạn`, open: () => resume(room) });
    if (room.mine === 'host' && room.state === 'declined') list.push({ id: room.id, kind: 'declined', hot: true, uid, title: `${name} chưa chụp chung được`, text: 'Ảnh bạn gửi đã được xóa', open: () => declined(room) });
    if (room.mine === 'host' && ['invited', 'accepted'].includes(room.state)) list.push({ id: room.id, kind: 'wait', hot: false, uid, title: name, text: room.state === 'accepted' ? 'Đã nhận lời, đang chụp…' : `Chưa trả lời · còn ${hours(room)}`, open: () => openWait(room) });
  }
  const order = ['done', 'invite', 'resume', 'declined', 'wait'];
  return list.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
let shown = '';
function paintNews() {
  const hot = news().filter(item => item.hot), [first] = hot;
  for (const id of ['duoBadge', 'duoCardBadge']) { $(id).textContent = hot.length; $(id).hidden = !hot.length; }
  $('duoNote').hidden = !first;
  $('home').classList.toggle('noted', Boolean(first)); // nhường chỗ cho dòng nhắc
  const key = JSON.stringify(news().map(({ id, title, text, uid }) => [id, title, text, Boolean(person(uid).avatar)]));
  if (shown === key) return;
  shown = key;
  if (first) {
    $('duoNote').replaceChildren(face(person(first.uid)), el('span', {}, el('strong', { textContent: first.title }), el('small', { textContent: first.text })), el('i', { textContent: first.kind === 'done' ? 'Xem' : 'Mở' }));
    $('duoNote').onclick = async () => { $('duoNote').classList.add('loading'); try { await first.open(); } finally { $('duoNote').classList.remove('loading'); } };
  }
  if (visible() && now?.step === 'start') paintStart();
}
async function declined(room) {
  if (talking) return;
  talking = true;
  const name = await named(room.guest);
  rooms = rooms.filter(r => r.id !== room.id);
  server(`/${room.id}/drop`, post).catch(() => {});
  await forget(room.id);
  await ask({ sticker: 'mua', around: ['may', 'tim'], title: `${name} chưa chụp chung được lần này`, text: 'Ảnh bạn gửi đã được xóa khỏi máy chủ. Rủ lại lúc khác nhé.', actions: [['Đã hiểu', true, 'primary']] });
  talking = false;
  if (visible() && now?.id === room.id) openDuo(from); else paintNews();
}
/** Hộp thoại chỉ tự bật lên một lần cho mỗi tin, và chỉ khi không làm phiền; sau đó còn dòng nhắc trên màn chụp. */
const TOLD = 'duo.told';
const told = () => { try { return JSON.parse(read(TOLD)) || []; } catch (_) { return []; } };
const hear = key => write(TOLD, JSON.stringify([key, ...told().filter(old => old !== key)].slice(0, 60)));
async function announce() {
  if (talking || !env.idle() || env.waiting()) return;
  const heard = told(), next = news().find(item => ['done', 'invite', 'declined'].includes(item.kind) && !heard.includes(`${item.kind} ${item.id}`));
  if (!next) return;
  hear(`${next.kind} ${next.id}`);
  if (next.kind !== 'done') return next.open();
  talking = true;
  const name = await named(next.uid), yes = await ask({ sticker: 'tim', around: ['sao', 'no', 'gau', 'tho'], tone: 'success', title: `${name} chụp xong rồi! 💖`, text: 'Tấm ảnh chung của hai bạn đã ghép xong.', actions: [['Xem ngay', true, 'primary'], ['Để sau', false]] });
  talking = false;
  if (yes) next.open();
}
function beat() {
  clearTimeout(timer);
  if (!env?.locket.loggedIn) return;
  timer = setTimeout(async () => {
    if (!document.hidden && using()) {
      const live = visible() && now?.step === 'wait', calmDown = Date.now() - touched > 180_000; // máy để không thì hỏi thưa ra
      if (live || (!$('home').hidden || !$('booth').hidden || !$('feed').hidden || !$('chats').hidden || (visible() && now?.step === 'start')) && Date.now() - asked >= (calmDown ? LATER : SOON)) await refresh();
      await announce();
    }
    beat();
  }, BEAT);
}

/* ---------- Link mời ---------- */
export const inviteIn = text => LINK.exec(text || '')?.[1] || '';
/** Mở lời mời từ link hoặc từ tin nhắn. */
export async function openInvite(id) {
  const mine = run, entry = saved.get(id);
  touch();
  if (entry?.state === 'done') { wanted = ''; return openResult(entry, entry.fresh); }
  toast('Đang mở lời mời…');
  try {
    const { room } = await server(`/${id}`);
    if (mine !== run) return;
    linked = id;
    wanted = '';
    rooms = [room, ...rooms.filter(r => r.id !== id)];
    hear(`${room.state === 'done' ? 'done' : room.state === 'declined' ? 'declined' : 'invite'} ${id}`); // đang mở ngay đây rồi, khỏi tự bật lên lần nữa
    if (room.state === 'done') { const got = await receive(room); return got && openResult(got, true); }
    if (room.mine === 'host') return room.state === 'declined' ? declined(room) : openWait(room);
    if (room.state === 'accepted') return resume(room);
    return offer(room);
  } catch (error) {
    if (mine !== run) return;
    if (error.kind === 'auth') return env.expired();
    if (error.status === GONE) wanted = '';
    if (error.status === GONE) await ask({ sticker: 'may', around: ['sao', 'trang'], title: 'Lời mời không còn nữa', text: 'Có thể đã chụp xong, đã hủy, đã quá 24 giờ, hoặc lời mời này gửi cho một tài khoản Locket khác.', actions: [['Đã hiểu', true, 'primary']] });
    else toast(error.message);
  }
}
/** Danh sách trò chuyện vừa tải: thấy bạn bè gửi link mời thì hỏi máy chủ. */
export function spotInvite(conversations) {
  if (!conversations.some(({ peer, last }) => last && last.sender === peer && Date.now() - new Date(last.at) < DAY && inviteIn(last.text) && !rooms.some(room => room.id === inviteIn(last.text)) && !told().includes(`invite ${inviteIn(last.text)}`))) return;
  touch();
  if (Date.now() - asked > SOON) refresh().then(announce);
}

/** Thông báo vừa tới máy này (fresh), hoặc người dùng vừa chạm vào nó (open là mã lời mời). */
export function duoHeard({ open = '' }) {
  if (!env.locket.loggedIn) { if (open) wanted = open; return; }
  touch();
  if (open && !talking && (env.idle() || (visible() && ['start', 'wait', 'done'].includes(now?.step)))) return void openInvite(open);
  if (open) toast('Xong việc này rồi mở Booth để xem nhé.'); // đang chụp, đang soạn bài: không giật sang chỗ khác
  refresh().then(announce);
}

/* ---------- Nối dây ---------- */
export function initDuo(handlers) {
  env = handlers;
  wanted = inviteIn(location.search);
  if (wanted) { window.history.replaceState(null, '', location.pathname); $('duoHello').hidden = false; }
  camera = createCamera($('duoVideo'), { onStart: () => { $('duoOff').hidden = true; }, onError: () => { $('duoOff').hidden = now?.step !== 'camera'; }, onZoom: zoom => paintZoom(zoom) });
  const paintZoom = zoomBar($('duoZoom'), $('duoStage'), () => camera);
  $('duoOpen').onclick = () => openDuo('booth');
  $('duoBell').onclick = openBell;
  $('duoClose').onclick = close;
  $('duoTrash').onclick = trash;
  $('duoRetry').onclick = () => camera.start();
  $('duoFlip').onclick = () => camera.flip();
  $('duoShutter').onclick = snap;
  $('duoTimer').onclick = () => { seconds = { 0: 3, 3: 10, 10: 0 }[seconds]; $('duoTimerLabel').textContent = seconds ? `${seconds}s` : 'Tắt'; };
  $('duoPick').onclick = () => $('duoInput').click();
  $('duoInput').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !now) return;
    try { const image = await loadImage(file); if (now?.step === 'camera') take(image); } catch (error) { toast(error.message); }
  };
  $('duoLayouts').onclick = event => { const { layout } = event.target.closest('[data-layout]')?.dataset || {}; if (layout) { now.layout = layout; paintStart(); paint(); } };
  $('duoNameA').oninput = $('duoNameB').oninput = () => change({ names: [$('duoNameA').value, $('duoNameB').value] });
  $('duoSearch').oninput = paintFriends;
  $('duoCopy').onclick = async () => { const link = `${site()}/?moi=${now.id}`; try { await navigator.clipboard.writeText(link); toast('Đã chép link mời.'); } catch (_) { toast(link); } };
  $('duoTell').onclick = async () => { $('duoTell').disabled = true; const { room, names } = now, ok = await tell(room.guest, room.id); toast(ok ? `Đã nhắn lại cho ${names[1]} 💌` : 'Tin nhắn chưa đi. Thử lại sau nhé.'); setTimeout(() => { if (now?.step === 'wait') paintWait(); }, 8000); };
  watchPeople(() => {
    if (!$('duoSheet').hidden) paintFriends();
    if (!$('home').hidden || visible()) paintNews();
    if (visible() && now?.step === 'start' && now.names[0] !== nameOf(me())) { now.names = [nameOf(me()), now.names[1]]; paintStyles(); paint(); } // hồ sơ vừa tải xong
  });
  document.addEventListener('pointerdown', () => { touched = Date.now(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (visible() && now?.step === 'camera') { if (document.hidden) camera.stop(); else camera.start(); }
    if (!document.hidden) { touched = Date.now(); asked = Math.min(asked, Date.now() - SOON); }
  });
  $('duoOpen').classList.toggle('is-new', !read('seen.duo'));
  dragging();
}
/** Kéo và chụm trên tấm ghép để căn ảnh của mình. */
function dragging() {
  const canvas = $('duoCanvas'), pointers = new Map(), at = event => { const box = canvas.getBoundingClientRect(); return { x: (event.clientX - box.left) * SIZE / box.width, y: (event.clientY - box.top) * SIZE / box.height }; };
  canvas.onpointerdown = event => { if (now?.step !== 'adjust') return; pointers.set(event.pointerId, at(event)); canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => {
    const before = pointers.get(event.pointerId);
    if (!before || now?.step !== 'adjust') return;
    const p = at(event), seat = now.seats[now.mine];
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1], was = Math.hypot(before.x - other.x, before.y - other.y);
      if (was > 0) seat.zoom = Math.max(1, Math.min(4, seat.zoom * Math.hypot(p.x - other.x, p.y - other.y) / was));
    } else { seat.x += p.x - before.x; seat.y += p.y - before.y; }
    pointers.set(event.pointerId, p);
    paint();
  };
  canvas.onpointerup = canvas.onpointercancel = event => pointers.delete(event.pointerId);
}
let carded = false;
/** Hình minh họa trên thẻ Chụp chung, vẽ khi mở màn PhotoBooth lần đầu. */
export async function paintDuoCard() {
  if (carded) return;
  carded = true;
  const names = ['Gấu', 'Mèo'];
  await Promise.all([platesReady(), plateFont(styleOf('tim'), names)]);
  const ctx = $('duoCard').getContext('2d');
  ctx.scale(240 / SIZE, 240 / SIZE);
  paintSeats(ctx, 'a', [null, null]);
  ctx.drawImage(plateOf({ layout: 'a', style: 'tim', names }), 0, 0);
}
async function close() {
  const { id, step, mine, names } = now;
  if (mine && (step === 'camera' || step === 'adjust')) {
    camera.stop();
    const choice = await ask({ sticker: 'tho', around: ['tim', 'sao', 'may'], title: 'Để chụp sau?', text: `${names[0]} vẫn đang chờ phần của bạn. Lát nữa bấm dòng nhắc ở màn chụp để làm tiếp.`, pair: true, actions: [['Chụp tiếp', 'stay', 'primary'], ['Từ chối', 'no'], ['Để sau', 'later']] });
    if (choice === 'stay') return go(step);
    if (choice === 'no') { try { await server(`/${id}/drop`, post); } catch (_) { /* hết hạn thì cũng vậy */ } rooms = rooms.filter(room => room.id !== id); turnTo(null); toast(`Đã từ chối. Ảnh của ${names[0]} đã được xóa khỏi máy chủ.`); }
    env.home();
    return paintNews();
  }
  if (step === 'camera') return go(now.raw ? 'adjust' : 'start');
  if (step === 'adjust') {
    const yes = await ask({ sticker: 'mayanh', around: ['sao', 'may'], title: 'Bỏ ảnh này?', text: 'Ảnh vừa chụp chưa gửi cho ai.', actions: [['Bỏ ảnh', true, 'primary'], ['Giữ lại', false]] });
    if (yes) { Object.assign(now, { raw: null, seats: [null, null] }); go('start'); }
    return;
  }
  camera.stop();
  if (now.back) return openDuo(from);
  if (step === 'start' && from === 'booth') return env.booth();
  env.home();
}

/** Gọi sau khi đăng nhập xong. */
export async function startDuo() {
  run++;
  off = false;
  asked = 0;
  touched = Date.now();
  $('duoHello').hidden = true;
  await load();
  if (wanted) await openInvite(wanted); else if (using()) await refresh();
  beat();
}
/** Gọi khi đăng xuất hoặc đổi tài khoản. Tấm đã cất vẫn nằm trong máy, chỉ tài khoản đó mở lại được. */
export function resetDuo() {
  run++;
  clearTimeout(timer);
  camera?.stop();
  rooms = [];
  saved = new Map();
  turnTo(null);
  linked = '';
  arrival = null;
  talking = false;
  cardsFor = shown = '';
  $('duoNote').hidden = $('duoBadge').hidden = $('duoCardBadge').hidden = true;
  $('home').classList.remove('noted');
  $('duoRooms').replaceChildren();
  $('duoPastList').replaceChildren();
  $('duoFriends').replaceChildren();
}
