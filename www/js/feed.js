// Bài của bạn bè: vuốt từng bài như Locket, lọc theo người, xem dạng lưới và lướt về bài cũ.
// Danh sách chỉ nằm trong bộ nhớ. Trên máy chỉ lưu mã bài đã xem và mốc bài mới nhất từng thấy, không lưu ảnh hay caption.
import { $, el, show, ask, wait, calm, openSheet, closeSheets, toast, stickerImage, arrange, dayOf, since } from './ui.js';
import { canvasOf } from './media.js';
import { person, face, watchPeople } from './people.js';
import { pullBetween } from './pull.js';
import { initRemote, loadPhoto, dropPhoto, loadClip, dropClip, drawThumb } from './remote.js';
import { initReply, startReply, resetReply, paintReply, clearRain } from './reply.js';
import { initAudience, resetAudience, paintAudience } from './audience.js';

const SIZE = 24;               // số bài mỗi lần tải
const FRESH = 30_000;          // danh sách mới hơn mức này thì mở lại không tải lại
const NEWS_EVERY = 180_000;    // ở màn chụp: bao lâu ngó bài mới một lần
const NEAR = 2, KEEP = 5;      // số bài kề bên được tải sẵn ảnh, và số bài kề bên còn giữ ảnh
const LOOK = 900;              // nhìn đủ lâu mới tính là đã xem
const LINGER = 30_000;         // xóa xong, Locket còn trả bài đó về thêm một lúc: trong lúc ấy không hiện lại
const STORE = 'feed.v1';

let env = null;                // { locket, friends(), me(), expired(), camera(on), home(), chat(uid, back), pickEmoji(pick, current), glanced(), idle(), unhold() }
let run = 0;                   // đổi khi đăng xuất, để bỏ kết quả cũ
let shelves = new Map();       // người -> { from, items, next, loaded, error, at, tried, loading, moving, stuck }
let from = '';                 // '' là tất cả, hoặc mã một người
let mode = 'pages';            // 'pages' | 'grid'
let index = 0;                 // bài đang xem
let entered = 0;               // lúc mở màn này
let sound = false;
let up = null, down = null;    // hai chiều kéo giữa màn chụp và màn này
let late = 0;                  // có thay đổi tới lúc tay đang kéo hay lướt: xong mới vẽ, để không bị khựng. Giá trị là 1 + số bài mới
let touching = false, scrolled = 0;

const visible = id => !$(id).hidden;
const pulling = () => up.busy || down.busy;
/** Tay đang chạm hoặc trang còn đang trôi. */
const gliding = () => mode === 'pages' && settled() && (touching || Date.now() - scrolled < 160);
const settled = () => document.body.dataset.screen === 'feed'; // đã vào hẳn, không phải đang kéo dở
const mine = uid => uid === env.locket.session?.uid;
const use = name => { const box = el('span', { className: 'svg' }); box.innerHTML = `<svg><use href="#i-${name}"/></svg>`; return box; };
const nameOf = uid => (mine(uid) ? 'Bạn' : person(uid).name || 'Đang tải…');
const shelfOf = uid => {
  if (!shelves.has(uid)) shelves.set(uid, { from: uid, items: [], next: null, loaded: false, error: '', at: 0, tried: 0, loading: false, moving: false, stuck: '' });
  return shelves.get(uid);
};
const shelf = () => shelfOf(from);

/* ---------- Đã xem tới đâu ---------- */
let memory = { at: '', viewed: [] };
const readAll = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (_) { return {}; } };
function remember() {
  try { localStorage.setItem(STORE, JSON.stringify({ ...readAll(), [env.locket.session.uid]: { at: memory.at, viewed: memory.viewed.slice(-400) } })); } catch (_) { /* hết chỗ: bỏ qua */ }
}
function recall() {
  const saved = readAll()[env.locket.session.uid];
  memory = { at: saved?.at || new Date(Date.now() - 864e5).toISOString(), viewed: Array.isArray(saved?.viewed) ? saved.viewed : [] };
}
const news = () => shelfOf('').items.filter(post => !mine(post.user) && post.at > memory.at).length;
/** Đã mở danh sách ra xem thì các bài đang có không còn là bài mới. */
function markSeen() {
  const newest = shelfOf('').items[0]?.at;
  if (newest && newest > memory.at) { memory.at = newest; remember(); }
  paintPeek();
}
function markViewed(post) {
  if (mine(post.user) || memory.viewed.includes(post.id)) return;
  memory.viewed.push(post.id);
  remember();
  env.locket.viewed(post.id).catch(error => { // Locket không nhận thì thôi, không vì việc này mà báo lỗi hay đăng xuất
    if (error?.kind === 'network') memory.viewed = memory.viewed.filter(id => id !== post.id); // lần sau báo lại
  });
}

/* ---------- Xóa bài của mình ---------- */
const erased = new Map();      // mã bài vừa xóa -> lúc xóa
/** Bỏ bài vừa xóa khỏi trang mới tải. Quá lâu mà Locket vẫn trả về thì tức là chưa xóa được: hiện lại và nói thật. */
function sift(items) {
  return items.filter(post => {
    if (!erased.has(post.id)) return true;
    if (Date.now() - erased.get(post.id) < LINGER) return false;
    erased.delete(post.id);
    toast('Bài bạn xóa lúc nãy vẫn còn trên Locket. Thử xóa lại, hoặc xóa trong app Locket nhé.');
    return true;
  });
}
/** Xóa một bài của mình trên Locket. Trả về true khi Locket đã nhận; không thì đã báo cho người dùng. */
export async function erasePost(id) {
  const me = run;
  try {
    await env.locket.erase(id);
  } catch (error) {
    if (me !== run) return false; // Locket từ chối, kể cả 401, cũng không phải lý do để đăng xuất
    feedStale();
    toast(error?.kind === 'network' ? 'Mạng chập chờn nên chưa chắc đã xóa. Tải lại danh sách để xem nhé.' : `Locket chưa chịu xóa bài này${error?.status ? ` (${error.status})` : ''}. Thử lại, hoặc xóa trong app Locket nhé.`);
    return false;
  }
  if (me !== run) return false;
  erased.set(id, Date.now());
  return true;
}
async function removeShown() {
  const post = shelf().items[index], me = run, button = $('feedDelete');
  if (!post || !mine(post.user) || button.classList.contains('busy')) return;
  const yes = await ask({
    sticker: 'thungrac', around: ['mayanh', 'tim', 'sao', 'may', 'no'], title: 'Xóa bài này nhé?', chip: `${post.video ? 'Video' : 'Ảnh'} · đăng ${since(new Date(post.at))}`,
    text: post.onlyMe ? 'Bài này chỉ mình bạn thấy. Xóa rồi thì không lấy lại được.' : 'Bài sẽ biến mất khỏi Locket của bạn và của những bạn đã nhận. Xóa rồi thì không lấy lại được.',
    actions: [['Xóa bài này', true, 'primary'], ['Giữ lại', false]],
  });
  if (!yes || me !== run) return;
  button.classList.add('busy');
  const done = await erasePost(post.id);
  button.classList.remove('busy');
  if (!done || me !== run) return;
  const item = cards.get(post.id), seen = shelf().items[index]?.id === post.id && visible('feed') && mode === 'pages';
  if (seen && item && !calm()) { item.node.classList.add('leaving'); await wait(250); if (me !== run) return; }
  if (playing === item) stop();
  for (const box of shelves.values()) box.items = box.items.filter(({ id }) => id !== post.id);
  if (item) { release(item); cards.delete(post.id); }
  const spot = cells.get(post.id);
  if (spot) { watcher.unobserve(spot.node); spot.job?.cancel(); cells.delete(post.id); }
  if (index >= shelf().items.length) index = Math.max(0, shelf().items.length - 1); // vừa xóa bài cuối thì lùi về bài trước
  toast('Đã xóa bài khỏi Locket');
  if (!visible('feed')) return;
  paint();
  if (mode === 'pages') goTo(index);
}

/* ---------- Tải danh sách ---------- */
/** Ghép trang đầu vừa tải vào danh sách đang có. Bài đã bị xóa trên Locket thì biến mất theo. */
function mergeTop(box, page) {
  const known = new Set(box.items.map(post => post.id)), ids = new Set(page.items.map(post => post.id));
  const oldest = page.items.at(-1)?.at || '';
  const rest = page.next ? box.items.filter(post => !ids.has(post.id) && post.at < oldest) : [];
  const joined = page.items.some(post => known.has(post.id));
  const added = box.loaded ? page.items.filter(post => !known.has(post.id)).length : 0;
  if (joined && rest.length) box.items = [...page.items, ...rest]; else { box.items = page.items; box.next = page.next; }
  return added;
}

async function load(box, quiet = true) {
  if (box.loading || !env.locket.loggedIn) return;
  const me = run;
  box.loading = true;
  box.tried = Date.now();
  if (box === shelf()) paintLoading();
  let added = 0;
  try {
    const page = await env.locket.moments({ from: box.from, size: SIZE });
    if (me !== run) return;
    page.items = sift(page.items);
    added = mergeTop(box, page);
    Object.assign(box, { loaded: true, error: '', at: Date.now() });
  } catch (error) {
    if (me !== run) return;
    if (error?.kind === 'auth') return env.expired();
    box.error = error?.message || 'Chưa tải được bài.';
    if (!quiet && box.items.length) toast(box.error);
  } finally { if (me === run) box.loading = false; }
  if (box.from === '') { paintPeek(); warm(); }
  if (box !== shelf()) return;
  if (pulling() || gliding()) late = Math.max(1, late) + added; else if (visible('feed')) paint(added);
}

/** Lúc rảnh ở màn chụp thì dựng sẵn các bài, để lần vuốt lên đầu tiên không bị khựng. */
let warming = 0;
function warm() {
  clearTimeout(warming);
  const queue = visible('feed') ? [] : shelfOf('').items.filter(post => !cards.has(post.id)), me = run;
  const step = () => {
    if (me !== run || pulling() || visible('feed')) return;
    for (const post of queue.splice(0, 3)) card(post);
    if (queue.length) warming = setTimeout(step, 60);
  };
  if (queue.length) warming = setTimeout(step, 500);
}

/** Lướt tới cuối thì tải bài cũ hơn. */
async function more() {
  const box = shelf(), me = run;
  if (!box.next || box.moving || box.loading) return;
  box.moving = true;
  box.stuck = '';
  paintTail();
  try {
    const count = box.items.length;
    for (let turn = 0; turn < 3 && box.next && box.items.length === count; turn++) { // trang toàn bài của người khác thì đọc tiếp
      const { next } = box, page = await env.locket.moments({ from: box.from, next, size: SIZE });
      if (me !== run) return;
      if (box.next !== next) break; // trong lúc chờ, cả danh sách đã được thay mới
      const known = new Set(box.items.map(post => post.id));
      box.items.push(...sift(page.items).filter(post => !known.has(post.id)));
      box.next = page.next;
    }
  } catch (error) {
    if (me !== run) return;
    if (error?.kind === 'auth') return env.expired();
    box.stuck = error?.message || 'Chưa tải được bài cũ hơn.';
  } finally { if (me === run) box.moving = false; }
  if (pulling()) late = Math.max(1, late); else if (box === shelf() && visible('feed')) paint(); // chỉ nối thêm ở cuối nên không làm khựng
}

/* ---------- Từng bài ---------- */
const cards = new Map();       // mã bài -> { node, frame, photo, who, post, state, token, video }
const holding = new Set();     // những bài đang giữ ảnh
let playing = null;            // bài đang chạy video
let lookTimer = 0, restTimer = 0;

function pillOf(caption) {
  const pill = el('div', { className: 'post-caption' }, ...(caption.kind === 'music' ? [el('i', { className: 'mini-disc' })] : caption.icon ? [el('i', { textContent: caption.icon })] : []), el('span', { textContent: caption.text }));
  const [first, last = first] = [caption.colors[0], caption.colors.at(-1)];
  if (first) pill.style.background = caption.colors.length > 1 ? `linear-gradient(${caption.colors.join(',')})` : last;
  pill.style.color = caption.color;
  pill.onclick = event => { event.stopPropagation(); pill.classList.toggle('open'); }; // dài quá thì chạm để xem hết
  return pill;
}
function card(post) {
  let item = cards.get(post.id);
  if (item) { item.post = post; return item; }
  const photo = el('img', { alt: '', draggable: false, decoding: 'async' });
  const frame = el('div', { className: 'viewfinder post-photo waiting' }, photo);
  if (post.caption) frame.append(pillOf(post.caption));
  if (post.onlyMe) frame.append(el('span', { className: 'chip left' }, use('lock'), 'Chỉ mình tôi'));
  else if (post.some && mine(post.user)) frame.append(el('span', { className: 'chip left' }, use('pick'), 'Bạn được chọn'));
  if (post.video) {
    frame.append(el('button', { type: 'button', className: 'chip post-sound', onclick: event => { event.stopPropagation(); setSound(!sound); } }, use(sound ? 'sound' : 'mute')), el('span', { className: 'post-play' }, use('play')));
    frame.onclick = () => toggle(item);
  }
  const who = el('div', { className: 'post-by' });
  item = { post, node: el('article', { className: 'post' }, frame, who), frame, photo, who, state: '', token: null, video: null };
  cards.set(post.id, item);
  paintWho(item);
  return item;
}
function paintWho(item) {
  const { user, at } = item.post, who = person(user), ago = since(new Date(at)), key = [nameOf(user), ago, who.avatar?.length].join('|');
  if (item.whoKey === key) return;
  item.whoKey = key;
  item.who.replaceChildren(face(who), el('strong', { textContent: nameOf(user) }), el('time', { textContent: ago, dateTime: at }));
  item.photo.alt = `${item.post.video ? 'Video' : 'Ảnh'} của ${nameOf(user)}${item.post.caption ? `: ${item.post.caption.text}` : ''}`;
}

async function fetchPhoto(item) {
  if (item.state === 'ready' || item.state === 'loading') return;
  const token = item.token = {};
  item.state = 'loading';
  holding.add(item);
  item.frame.classList.add('waiting');
  item.frame.querySelector('.post-retry')?.remove();
  const ok = item.post.photo ? await loadPhoto(item.photo, item.post.photo) : true;
  if (item.token !== token) return; // đã lướt đi xa và bỏ ảnh này
  item.state = ok ? 'ready' : 'broken';
  item.frame.classList.remove('waiting');
  if (!ok) item.frame.append(el('button', { type: 'button', className: 'post-retry', onclick: event => { event.stopPropagation(); fetchPhoto(item); } }, stickerImage('mua'), el('span', { textContent: 'Chưa tải được ảnh. Chạm để thử lại' })));
}
function release(item) {
  item.token = null;
  item.state = '';
  holding.delete(item);
  dropPhoto(item.photo);
}
/** Caption nhiều dòng thì thu khung cho ôm sát chữ, không để trống hai bên. */
function hug(item) {
  const text = item.frame.querySelector('.post-caption span');
  if (item.hugged || !text?.offsetWidth) return;
  item.hugged = true;
  const range = document.createRange();
  range.selectNodeContents(text);
  text.style.width = `${Math.ceil(range.getBoundingClientRect().width) + 1}px`;
}
/** Tải sẵn ảnh quanh bài đang xem, bỏ ảnh của những bài đã lướt xa. */
function tend() {
  const { items } = shelf(), keep = new Set();
  if (mode === 'pages') {
    for (let i = index - KEEP; i <= index + KEEP; i++) if (items[i]) keep.add(card(items[i]));
    for (const i of Array.from({ length: NEAR * 2 + 1 }, (_, n) => index + (n % 2 ? 1 : -1) * Math.ceil(n / 2))) if (items[i]) { const item = card(items[i]); fetchPhoto(item); paintWho(item); hug(item); }
  }
  for (const item of [...holding]) if (!keep.has(item)) release(item);
}

/* Video chỉ chạy ở bài đang xem. */
async function play(item) {
  if (playing === item) return;
  stop();
  playing = item;
  const video = item.video = el('video', { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto', disableRemotePlayback: true });
  video.setAttribute('playsinline', '');
  item.photo.after(video);
  item.frame.classList.add('opening');
  const outcome = await loadClip(video, item.post.video);
  if (item.video !== video) return;
  item.frame.classList.remove('opening');
  item.frame.classList.toggle('live', outcome === 'playing');
  item.frame.classList.toggle('paused', outcome === 'tap');
  if (!outcome) return toast('Chưa mở được video này.');
  if (outcome === 'playing') unmute(video);
}
function stop() {
  if (!playing) return;
  const { frame, video } = playing;
  frame.classList.remove('live', 'paused', 'opening');
  dropClip(video);
  video.remove();
  playing.video = null;
  playing = null;
}
/** Bật tiếng nếu người dùng đã chọn nghe. Trình duyệt không cho thì chạy tiếp không tiếng. */
async function unmute(video) {
  video.muted = !sound;
  if (!sound) return;
  try { await video.play(); } catch (error) { if (error.name === 'NotAllowedError') { video.muted = true; video.play().catch(() => {}); setSound(false); } }
}
function setSound(on) {
  sound = on;
  for (const { frame } of cards.values()) frame.querySelector('.post-sound')?.replaceChildren(use(on ? 'sound' : 'mute'));
  for (const button of document.querySelectorAll('.post-sound')) button.setAttribute('aria-label', on ? 'Tắt tiếng' : 'Bật tiếng');
  if (playing?.video) unmute(playing.video);
}
function toggle(item) {
  const { video, frame } = item;
  if (playing !== item || !video) return;
  if (video.paused) { video.play().then(() => { frame.classList.remove('paused'); frame.classList.add('live'); }, () => {}); } else { video.pause(); frame.classList.add('paused'); }
}

/* ---------- Trang và vị trí ---------- */
const tail = el('article', { className: 'post tail' });
const pageHeight = () => $('feedPages').getBoundingClientRect().height || 1; // có phần lẻ; làm tròn thì lướt càng xa càng lệch
function goTo(target, smooth = false) {
  const top = target * pageHeight();
  if (smooth) $('feedPages').scrollTo({ top, behavior: 'smooth' }); else $('feedPages').scrollTop = top;
}

/** Vừa lướt sang bài khác: đổi thanh dưới, tải ảnh quanh đó. */
function reach(next) {
  index = next;
  tend();
  paintBar();
  if (index >= shelf().items.length - 6 && !shelf().stuck) more(); // đã lỗi thì chờ người dùng bấm Thử lại
}
/** Đã dừng ở một bài: chạy video, tính là đã xem. */
function rest() {
  clearTimeout(lookTimer);
  if (!settled() || mode !== 'pages' || document.hidden) return stop();
  if (touching) { restTimer = setTimeout(rest, 140); return; }
  if (late) return catchUp(); // vẽ xong sẽ quay lại đây
  const post = shelf().items[index], item = post && card(post);
  if (index === 0) $('feedNew').hidden = true;
  if (playing && playing !== item) stop();
  if (!item) return;
  paintWho(item);
  if (post.video) play(item);
  lookTimer = setTimeout(() => { if (settled() && !document.hidden) markViewed(post); }, LOOK);
}
function onScroll() {
  scrolled = Date.now();
  const next = Math.max(0, Math.min(shelf().items.length, Math.round($('feedPages').scrollTop / pageHeight())));
  if (next !== index) { stop(); reach(next); }
  clearTimeout(restTimer);
  restTimer = setTimeout(rest, 140);
}

function paintTail() {
  const box = shelf(), again = (label, onclick) => el('button', { type: 'button', className: 'soft', textContent: label, onclick });
  const end = !box.next && !box.moving;
  const parts = box.stuck ? [stickerImage('mua'), el('p', { textContent: box.stuck }), again('Thử lại', more)]
    : end ? [stickerImage('gau'), el('p', { textContent: box.from && !mine(box.from) ? 'Hết rồi, đây là những bài bạn xem được.' : 'Hết rồi, bạn đã xem tới bài cũ nhất.' }), again('Lên bài mới nhất', () => (mode === 'pages' ? goTo(0) : $('feedGrid').scrollTo({ top: 0, behavior: 'smooth' })))]
      : [el('i', { className: 'spinner' }), el('p', { textContent: 'Đang tải bài cũ hơn…' })];
  const key = JSON.stringify([box.from, box.stuck, end, mode]);
  if (tail.dataset.key === key) return;
  tail.dataset.key = key;
  tail.replaceChildren(el('div', { className: 'empty' }, ...parts));
}

/* ---------- Lưới ---------- */
const cells = new Map();       // mã bài -> { node, canvas, drawn, job }
let watcher = null;
function monthOf(at) {
  const date = new Date(at), day = dayOf(date);
  if (day === 'Hôm nay' || day === 'Hôm qua') return day;
  return `Tháng ${date.getMonth() + 1}${date.getFullYear() === new Date().getFullYear() ? '' : `, ${date.getFullYear()}`}`;
}
function cell(post) {
  let item = cells.get(post.id);
  if (!item) {
    const canvas = canvasOf(180, 180);
    const node = el('button', { type: 'button', className: 'cell waiting', onclick: () => openAt(post.id) }, canvas, ...(post.video ? [use('video')] : []), ...(post.onlyMe ? [use('lock')] : []));
    node.dataset.id = post.id;
    item = { post, node, canvas, drawn: false, job: null };
    cells.set(post.id, item);
    watcher.observe(node);
  }
  item.node.setAttribute('aria-label', `${post.video ? 'Video' : 'Ảnh'} của ${nameOf(post.user)}, ${since(new Date(post.at))}`);
  item.node.setAttribute('aria-current', String(shelf().items[index]?.id === post.id));
  return item.node;
}
function watchCells(entries) {
  for (const { target, isIntersecting } of entries) {
    if (target === tail) { if (isIntersecting && mode === 'grid' && !shelf().stuck) more(); continue; }
    const item = cells.get(target.dataset.id);
    if (!item || item.drawn) continue;
    if (!isIntersecting) { item.job?.cancel(); item.job = null; continue; }
    if (item.job) continue;
    const job = item.job = drawThumb(item.canvas, item.post.photo || '');
    job.done.then(ok => {
      if (item.job !== job) return;
      item.job = null;
      item.drawn = ok;
      item.node.classList.toggle('waiting', false);
      item.node.classList.toggle('broken', !ok);
    });
  }
}
const sections = new Map();
function paintGrid() {
  const groups = new Map();
  for (const post of shelf().items) {
    const title = monthOf(post.at);
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(cell(post));
  }
  const nodes = [...groups].map(([title, list]) => {
    if (!sections.has(title)) sections.set(title, el('section', {}, el('h4', { className: 'entry-day', textContent: title }), el('div', { className: 'feed-cells' })));
    arrange(sections.get(title).lastElementChild, list);
    return sections.get(title);
  });
  arrange($('feedGrid'), [...nodes, tail]);
  watcher.unobserve(tail); // báo lại lần nữa nếu cuối lưới vẫn đang thấy
  watcher.observe(tail);
}

/* ---------- Vẽ cả màn ---------- */
function paintLoading() {
  $('feedReload').classList.toggle('turning', shelf().loading);
}
function paintHead() {
  $('feedWhoName').textContent = !from ? 'Tất cả bạn bè' : mine(from) ? 'Bài của tôi' : nameOf(from);
}
function paintBar() {
  const post = shelf().items[index], grid = mode === 'grid';
  $('feedMode').querySelector('small').textContent = grid ? 'Từng bài' : 'Lưới';
  $('feedMode').querySelector('use').setAttribute('href', grid ? '#i-image' : '#i-grid');
  $('feedMode').disabled = !shelf().items.length;
  $('feedUnder').hidden = grid;
  const own = Boolean(post && mine(post.user));
  paintReply(grid ? null : post || null, own);
  paintAudience(!grid && own ? post : null);
}
/** added: số bài mới vừa được chèn lên đầu. */
function paint(added = 0) {
  const box = shelf(), pages = $('feedPages'), has = box.items.length > 0, opening = pages.hidden;
  paintHead();
  paintLoading();
  paintTail();
  const shown = has ? '' : box.loading || !(box.loaded || box.error) ? 'loading' : box.error ? 'error' : 'empty';
  $('feedState').hidden = shown === '';
  if (has) $('feedState').replaceChildren();
  pages.hidden = !has || mode !== 'pages';
  $('feedGrid').hidden = !has || mode !== 'grid';
  if (!has) {
    index = 0;
    stop();
    arrange(pages, []);
    paintState(shown);
  } else if (mode === 'grid') paintGrid();
  else {
    // Giữ nguyên bài đang xem khi có bài chèn lên trên; vừa mở màn này thì đứng ở bài mới nhất.
    const still = pages.scrollTop < 2, fresh = Date.now() - entered < 4000 && index === 0 && still;
    const current = pages.children[index]?.dataset?.id, lean = pages.scrollTop - index * pageHeight(); // lean: đang lướt lệch bao nhiêu
    const list = settled() ? box.items : box.items.slice(0, NEAR + 1); // đang kéo vào thì chỉ dựng vài bài đầu cho nhẹ, vào hẳn rồi mới dựng hết
    arrange(pages, [...list.map(post => { const { node } = card(post); node.dataset.id = post.id; return node; }), tail]);
    const before = index, at = fresh ? 0 : box.items.findIndex(post => post.id === current);
    index = at >= 0 ? at : Math.min(index, box.items.length);
    if (opening) goTo(index); else if (index !== before) pages.scrollTop = index * pageHeight() + lean; // đặt vị trí tuyệt đối: có trình duyệt đã tự dời theo
    if (added && !fresh && index > 0) { $('feedNew').textContent = `${added} bài mới ↑`; $('feedNew').hidden = false; }
    reach(index);
    clearTimeout(restTimer);
    restTimer = setTimeout(rest, 60);
  }
  paintBar();
  if (from === '' && settled() && has) markSeen();
}
function paintState(kind) {
  const box = shelf(), node = $('feedState');
  node.classList.toggle('center', kind !== 'loading');
  if (kind === 'loading') {
    return void node.replaceChildren(mode === 'grid' ? el('div', { className: 'feed-cells' }, ...Array.from({ length: 16 }, () => el('span', { className: 'cell waiting' })))
      : el('article', { className: 'post' }, el('div', { className: 'viewfinder post-photo waiting' }), el('div', { className: 'post-by ghost' }, el('span', { className: 'face' }), el('strong'), el('time'))));
  }
  const [sticker, text] = kind === 'error' ? ['mua', box.error] : !from ? ['axo', 'Bạn bè chưa đăng gì. Có bài mới là hiện ở đây 💗'] : mine(from) ? ['mayanh', 'Bạn chưa đăng bài nào.'] : ['axo', `${nameOf(from)} chưa có bài nào bạn xem được.`];
  node.replaceChildren(el('div', { className: 'empty' }, stickerImage(sticker), el('p', { textContent: text }), el('button', { type: 'button', className: 'soft', textContent: kind === 'error' ? 'Thử lại' : 'Tải lại', onclick: () => load(shelf(), false) })));
}

/* ---------- Thẻ ở màn chụp ---------- */
let peekKey = null;
function paintPeek() {
  if (pulling()) { late = Math.max(1, late); return; }
  const box = shelfOf(''), others = box.items.filter(post => !mine(post.user)), latest = others[0], count = news();
  $('feedBadge').textContent = count >= SIZE ? `${SIZE}+` : count;
  $('feedBadge').hidden = !count;
  $('feedOpen').classList.toggle('waiting', !latest && !box.loaded && !box.error);
  $('peekName').textContent = latest && person(latest.user).name || 'Bài của bạn bè';
  $('peekNote').textContent = latest ? `đăng ${latest.video ? 'video ' : ''}${since(new Date(latest.at))}` : box.loaded ? 'Chưa ai đăng gì' : box.error ? 'Chạm để thử lại' : 'Đang tải…';
  env.glanced();
  const shots = others.filter(post => post.photo).slice(0, 3), key = shots.map(post => post.id).join();
  if (key === peekKey) return;
  peekKey = key;
  if (!shots.length) return void $('peekShots').replaceChildren(use('image'));
  const views = shots.map(post => { const canvas = canvasOf(132, 132); drawThumb(canvas, post.photo).done.then(ok => canvas.classList.toggle('ready', ok)); return canvas; });
  $('peekShots').replaceChildren(...views);
}

/* ---------- Chọn người ---------- */
function paintPeople() {
  const latest = new Map();
  for (const post of shelfOf('').items) if (!latest.has(post.user)) latest.set(post.user, post.at);
  const mate = (uid, label, picture) => {
    const button = el('button', { type: 'button', className: 'mate', onclick: () => choose(uid) }, picture, el('small', { textContent: label }));
    button.setAttribute('aria-pressed', String(uid === from));
    return button;
  };
  const me = env.locket.session.uid;
  const friends = [...env.friends()].sort((a, b) => (latest.get(b.uid) || '').localeCompare(latest.get(a.uid) || '') || (a.name || '~').localeCompare(b.name || '~', 'vi'));
  $('feedPeople').replaceChildren(mate('', 'Tất cả', el('span', { className: 'face all' }, use('friends'))), mate(me, 'Của tôi', face(person(me))),
    ...friends.map(friend => mate(friend.uid, friend.name || (friend.loaded ? 'Không rõ tên' : 'Đang tải…'), face(friend))));
}
function choose(uid) {
  closeSheets();
  if (uid !== from) {
    stop();
    from = uid;
    index = 0;
    entered = Date.now();
    $('feedPages').scrollTop = $('feedGrid').scrollTop = 0;
    $('feedNew').hidden = true;
  }
  paint();
  if (mode === 'pages') goTo(index);
  if (Date.now() - shelf().at > FRESH) load(shelf());
}
/** Bấm một ô trong lưới: mở đúng bài đó. */
function openAt(id) {
  mode = 'pages';
  index = Math.max(0, shelf().items.findIndex(post => post.id === id));
  entered = 0;
  $('feedPages').hidden = false;
  arrange($('feedPages'), []); // dựng lại từ đầu, để vị trí tính theo bài vừa chọn
  paint();
  goTo(index);
}
function switchMode() {
  if (mode === 'grid') return openAt(shelf().items[Math.min(index, shelf().items.length - 1)]?.id);
  mode = 'grid';
  $('feedNew').hidden = true;
  stop();
  tend();
  paint();
  const spot = cells.get(shelf().items[Math.min(index, shelf().items.length - 1)]?.id)?.node, grid = $('feedGrid');
  if (spot) grid.scrollTop += spot.getBoundingClientRect().top - grid.getBoundingClientRect().top - grid.clientHeight * 0.35;
}

/* ---------- Vào và ra ---------- */
function prepare(uid) {
  from = uid;
  mode = 'pages';
  index = 0;
  entered = Date.now();
  $('feedNew').hidden = true;
  $('feed').hidden = false;
  $('feedPages').scrollTop = 0;
  paint();
  goTo(0);
}
function arrive() {
  show('feed');
  entered = Date.now();
  late = 0;
  if (Date.now() - shelf().at > FRESH) load(shelf());
  paint();
  paintPeek();
}
/** Vẽ những gì tới trong lúc đang kéo. */
function catchUp() {
  if (!late) return;
  const added = late - 1;
  late = 0;
  paintPeek();
  if (settled()) paint(added);
}
/** Rời màn này nhưng giữ nguyên chỗ đang xem. */
function pause() { clearTimeout(lookTimer); clearTimeout(restTimer); touching = false; stop(); clearRain(); }
function comeBack() {
  show('feed');
  entered = 0;
  if (mode === 'pages') goTo(index);
  paint();
}

/** Mở thẳng bài của một người, hoặc của tất cả. */
export function openFeed(uid = '') {
  closeSheets();
  env.camera(false);
  prepare(uid);
  arrive();
}
/** Mấy bài mới nhất của bạn bè, số bài chưa xem và mốc đã xem, cho ô ảnh nhỏ. */
export function feedGlance() {
  const box = shelfOf('');
  return { posts: box.items.filter(post => !mine(post.user) && post.photo).slice(0, 3), count: news(), seen: memory.at, loaded: box.loaded };
}
/** Vừa đăng bài mới: lần mở sau tải lại ngay. */
export function feedStale() { for (const box of shelves.values()) box.at = box.tried = 0; }
/** Không còn là bạn bè: bài của người đó rời khỏi danh sách ngay, khỏi chờ tải lại. */
export function feedForget(uid) {
  shelves.delete(uid);
  for (const box of shelves.values()) box.items = box.items.filter(post => post.user !== uid);
  if (from === uid) from = '';
  feedStale();
  paintPeek();
}

/** Gọi sau khi đăng nhập xong. */
export function startFeed() {
  resetFeed();
  recall();
  startReply();
  paintPeek();
  load(shelfOf(''));
}
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetFeed() {
  run++;
  pause();
  resetReply();
  resetAudience();
  for (const item of [...holding]) release(item);
  for (const { node, job } of cells.values()) { watcher.unobserve(node); job?.cancel(); }
  shelves = new Map();
  cards.clear();
  cells.clear();
  sections.clear();
  erased.clear();
  from = '';
  mode = 'pages';
  index = late = 0;
  peekKey = null;
  memory = { at: '', viewed: [] };
  for (const id of ['feedPages', 'feedGrid', 'feedState', 'feedPeople', 'peekShots']) $(id).replaceChildren();
}

export function initFeed(handlers) {
  env = handlers;
  initRemote(env.locket);
  const talk = { ...env, chat: uid => { pause(); env.chat(uid, comeBack); } };
  initReply(talk);
  initAudience(talk);
  watcher = new IntersectionObserver(watchCells, { root: $('feedGrid'), rootMargin: '300px 0px' });
  watchPeople(() => {
    if (!env.locket.loggedIn) return;
    paintPeek();
    if (visible('feedSheet')) paintPeople();
    if (!visible('feed')) return;
    paintHead();
    paintBar();
    for (const item of holding) paintWho(item);
  });

  up = pullBetween($('home'), $('feed'), 1, {
    allow: event => env.idle() && !event.target.closest('.zoom-bar, input'),
    prepare: () => { env.unhold(); prepare(''); },
    done: () => { env.camera(false); arrive(); },
    cancel: () => { pause(); $('feed').hidden = true; catchUp(); },
  });
  down = pullBetween($('feed'), $('home'), -1, {
    allow: event => !up.busy && !event.target.closest('.feed-under') && ['feedGrid', 'feedPages'].every(id => !visible(id) || $(id).scrollTop <= 0),
    prepare: () => { if (playing) playing.video.pause(); $('home').hidden = false; env.camera(true); },
    done: () => { pause(); env.home(); catchUp(); },
    cancel: () => { $('home').hidden = true; env.camera(false); catchUp(); if (playing && !playing.frame.classList.contains('paused')) playing.video.play().catch(() => {}); },
  });
  $('feedOpen').onclick = () => { if (env.idle()) up.run(); };
  $('feedClose').onclick = $('feedShutter').onclick = () => down.run();
  $('feedWho').onclick = () => { paintPeople(); openSheet('feedSheet'); };
  $('feedReload').onclick = () => load(shelf(), false);
  $('feedMode').onclick = switchMode;
  $('feedDelete').onclick = removeShown;
  $('feedNew').onclick = () => { $('feedNew').hidden = true; goTo(0, true); };
  $('feedPages').addEventListener('scroll', onScroll, { passive: true });
  $('feedPages').addEventListener('touchstart', event => {
    touching = true;
    // Nghe ngay trên chỗ được chạm: chỗ đó có bị thay mới giữa chừng thì vẫn biết lúc nhấc tay.
    const lift = ended => {
      touching = ended.touches.length > 0;
      if (touching) return;
      for (const name of ['touchend', 'touchcancel']) event.target.removeEventListener(name, lift);
      if (late) { clearTimeout(restTimer); restTimer = setTimeout(rest, 140); }
    };
    for (const name of ['touchend', 'touchcancel']) event.target.addEventListener(name, lift);
  }, { passive: true });
  new ResizeObserver(() => { if (visible('feed') && mode === 'pages') goTo(index); }).observe($('feedPages'));

  const stale = limit => { const box = visible('feed') ? shelf() : shelfOf(''); return Date.now() - Math.max(box.at, box.tried) > limit && box; };
  const check = limit => {
    if (document.hidden || !env.locket.loggedIn || pulling() || !(visible('home') || visible('feed'))) return;
    const box = stale(limit);
    if (box) load(box); else paintPeek(); // giờ đăng vẫn cần chạy tiếp
  };
  setInterval(() => check(NEWS_EVERY), 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (playing) playing.video.pause(); clearTimeout(lookTimer); return; }
    if (visible('feed') && mode === 'pages') { if (playing && !playing.frame.classList.contains('paused')) playing.video.play().catch(() => {}); rest(); }
    check(FRESH);
  });
  addEventListener('online', () => {
    if (!env.locket.loggedIn) return;
    for (const item of holding) if (item.state === 'broken') fetchPhoto(item);
    if (visible('feed') && shelf().error) load(shelf()); else if (visible('feed') && shelf().stuck) more();
  });
}
