// Nhìn lại: gom bài mình đã đăng trong năm (hoặc trong một tháng), chọn ảnh, xem thử thành phim, rồi lưu về máy hoặc đăng.
// Danh sách bài và ảnh chỉ nằm trong bộ nhớ lúc mở màn này; máy chủ không giữ gì.
import { $, el, show, ask, wait, toast, modalState, closeSheets, setRange, stickerImage } from './ui.js';
import { canvasOf, encodeWebp, loadImage } from './media.js';
import { cleanPhoto, drawThumb } from './remote.js';
import { canDress, startWriter } from './video.js';
import { fileWord, saveFile } from './save.js';
import { stamp } from './stick.js';
import { MOST, SIDE, THEMES, createFilm, lengthOf, themeOf, themeReady } from './film.js';

const LEAST = 4;                 // ít ảnh hơn thì chưa thành phim
const AUTO = 24;                 // số ảnh tự chọn sẵn
const PAGES = 60;                // nhiều nhất bao nhiêu trang, để không lướt mãi
const DRAWN = 240;               // giữ nhiều nhất bao nhiêu ảnh nhỏ đã vẽ, vì Safari giới hạn bộ nhớ canvas
const FPS = 24, VIEW = 720;
const POST_LIMIT = 6291455, KEEP_LIMIT = 24 * 1024 * 1024, KEEP_RATE = 8_000_000;
const FRESH = 600_000;           // mở lại trong 10 phút thì khỏi tìm lại từ đầu
const DAY = 864e5, SEEN = 'seen.recap';

let env = null;                  // { locket, me(), home(), use(film), progress(title, text), keepLit(), stopCamera(), expired() }
let run = 0;                     // đổi khi rời màn hoặc đăng xuất, để bỏ kết quả cũ
let posts = [];                  // bài của mình từ đầu năm, cũ trước mới sau: { id, at, photo, caption, hush }
let own = [];                    // ảnh thêm từ máy: { id, at, image, own: true }, at là null khi không rõ ngày chụp
let gathered = 0;
let partial = false;             // mạng đứt giữa chừng hoặc Locket chỉ trả danh sách ngắn: chưa chắc đủ bài
let span = null;                 // khoảng đang xem: { id, label, from, to, month }
let picked = new Set();
let images = new Map();          // mã -> Promise<{ image, thumb }>
let step = '';
let shots = [], film = null, playing = false, clock = 0, last = 0, frame = 0, making = false, typing = 0;
const look = { theme: 'kem', facts: true, captions: true, pace: 1, name: null };

const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
/** Tháng 1 và tháng 2 thì vẫn nhìn lại năm vừa qua. */
export const recapYear = (now = new Date()) => (now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear());
const visible = () => !$('recap').hidden;

/* ---------- Gom bài ---------- */
async function gather() {
  const mine = ++run, me = env.locket.session.uid, start = new Date(recapYear(), 0, 1), found = new Map();
  let next = null, broken = null;
  go('gather');
  say(0);
  partial = false;
  try {
    for (let page = 0; page < PAGES; page++) {
      const got = await env.locket.moments({ from: me, next, size: 60 });
      if (mine !== run) return;
      for (const post of got.items) {
        if (post.user === me && post.photo && new Date(post.at) >= start) found.set(post.id, { id: post.id, at: post.at, photo: post.photo, caption: post.caption ? [post.caption.icon, post.caption.text].filter(Boolean).join(' ') : '', hush: Boolean(post.onlyMe || post.some) });
      }
      say(found.size);
      partial ||= Boolean(got.short);
      next = got.next;
      const oldest = got.items.at(-1);
      if (!next || (oldest && new Date(oldest.at) < start)) break;
    }
  } catch (error) { broken = error; }
  if (mine !== run) return;
  if (broken?.kind === 'auth') return env.expired();
  if (broken && found.size < LEAST) return trouble(broken.kind === 'network' ? 'Mạng chập chờn nên chưa tải được bài.' : broken.message || 'Chưa tải được bài.');
  posts = [...found.values()].sort((a, b) => (a.at < b.at ? -1 : 1));
  if (broken) { partial = true; toast(`Mạng bị ngắt giữa chừng, mới tìm được ${posts.length} bài.`); }
  gathered = Date.now();
  span = spans()[0];
  picked = new Set(suggest(inside()));
  paintGrid();
  go('pick');
  $('recapBody').scrollTop = 0;
}
function say(count) {
  $('recapWait').replaceChildren(stickerImage('phim'), el('strong', { textContent: 'Đang tìm lại những khoảnh khắc của bạn…' }), el('small', { textContent: count ? `Đã thấy ${count} bài` : 'Chờ mình một chút nhé' }));
}
function trouble(text) {
  $('recapWait').replaceChildren(stickerImage('mua'), el('strong', { textContent: text }), el('button', { type: 'button', className: 'soft', textContent: 'Thử lại', onclick: gather }));
}

/* ---------- Khoảng thời gian ---------- */
function spans() {
  const year = recapYear(), months = new Map();
  for (const { at } of [...posts, ...own]) if (at) { const month = new Date(at).getMonth(); months.set(month, (months.get(month) || 0) + 1); }
  return [{ id: 'nam', label: `Cả năm ${year}`, from: new Date(year, 0, 1), to: new Date(year + 1, 0, 1) },
    ...[...months].filter(([, count]) => count >= LEAST).sort((a, b) => b[0] - a[0]).map(([month]) => ({ id: `t${month}`, month: true, label: `Tháng ${month + 1}`, from: new Date(year, month, 1), to: new Date(year, month + 1, 1) }))];
}
const within = at => new Date(at) >= span.from && new Date(at) < span.to;
/** Bài trong khoảng đang chọn và mọi ảnh thêm từ máy, theo thứ tự thời gian. Ảnh không rõ ngày thì nằm cuối. */
const inside = () => [...posts, ...own].filter(({ at }) => !at || within(at)).sort((a, b) => (!a.at - !b.at) || (a.at < b.at ? -1 : 1));
/** Nhóm của một ảnh: theo tháng, hoặc theo tuần khi chỉ xem một tháng. */
const groupOf = ({ at }) => (!at ? 'may' : span.month ? Math.floor((new Date(at).getDate() - 1) / 7) : new Date(at).getMonth());
const groupsOf = list => { const groups = new Map(); for (const post of list) { const key = groupOf(post); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(post); } return groups; };
const nameOfGroup = key => (key === 'may' ? '' : span.month ? `Tuần ${key + 1}` : `Tháng ${key + 1}`);
const dayText = ({ at }) => (at ? `${new Date(at).getDate()} tháng ${new Date(at).getMonth() + 1}` : '');
/** Chọn hộ: ảnh tự thêm thì có hết, rồi tháng nào cũng có mặt và rải đều trong tháng. Bài chỉ mình bạn hoặc chỉ vài người xem thì không tự chọn. */
function suggest(list) {
  const mine = list.filter(post => post.own).slice(-MOST).map(({ id }) => id), groups = groupsOf(list.filter(post => !post.own && !post.hush)), share = new Map([...groups.keys()].map(key => [key, 0]));
  let left = Math.max(0, AUTO - mine.length);
  for (let given = true; left > 0 && given;) {
    given = false;
    for (const [key, group] of groups) if (left > 0 && share.get(key) < group.length) { share.set(key, share.get(key) + 1); left--; given = true; }
  }
  return [...mine, ...[...groups].flatMap(([key, group]) => Array.from({ length: share.get(key) }, (_, i) => group[Math.floor((i + 0.5) * group.length / share.get(key))].id))];
}

/* ---------- Bảng chọn ảnh ---------- */
let watcher = null;
const cells = new Map();         // mã -> { post, node, canvas, drawn, near, job }
const use = name => { const box = el('span', { className: 'svg' }); box.innerHTML = `<svg><use href="#i-${name}"/></svg>`; return box; };
function cellOf(post) {
  const canvas = canvasOf(150, 150), node = el('button', { type: 'button', className: 'cell waiting', ariaLabel: `Ảnh ${dayText(post) || 'từ máy'}`, onclick: () => toggle(post.id) }, canvas, el('i', { className: 'mark' }));
  node.dataset.id = post.id;
  if (post.hush) node.append(use('lock'));
  cells.set(post.id, { post, node, canvas, drawn: false, near: false, job: null });
  watcher.observe(node);
  return node;
}
function paintGrid() {
  watcher ??= new IntersectionObserver(watchCells, { root: $('recapBody'), rootMargin: '300px 0px' });
  watcher.disconnect();
  for (const { job } of cells.values()) job?.cancel();
  cells.clear();
  const list = inside(), groups = groupsOf(list);
  $('recapSpan').replaceChildren(...spans().map(({ id, label }) => el('option', { value: id, textContent: label, selected: id === span.id })));
  $('recapGrid').replaceChildren(...[...groups].map(([key, group]) => el('section', {}, el('h4', { className: 'entry-day', textContent: key === 'may' ? 'Ảnh từ máy' : `${nameOfGroup(key)} · ${group.length} ảnh` }), el('div', { className: 'feed-cells' }, ...group.map(cellOf)))));
  $('recapEmpty').hidden = list.length > 0;
  $('recapHush').hidden = !list.some(post => post.hush);
  paintPicked();
}
function watchCells(entries) {
  for (const { target, isIntersecting } of entries) {
    const item = cells.get(target.dataset.id);
    if (!item) continue;
    item.near = isIntersecting;
    if (!isIntersecting) { item.job?.cancel(); item.job = null; } else if (!item.drawn && !item.job) fill(item);
  }
  const drawn = [...cells.values()].filter(item => item.drawn);
  for (const item of drawn.filter(item => !item.near).slice(0, Math.max(0, drawn.length - DRAWN))) { item.canvas.width = item.canvas.height = 0; item.drawn = false; item.node.classList.add('waiting'); }
}
/** Rời màn này thì trả bộ nhớ của các ảnh nhỏ; quay lại thì tự vẽ lại những ô đang thấy. */
function rest() {
  for (const item of cells.values()) {
    item.job?.cancel();
    if (item.drawn) { item.canvas.width = item.canvas.height = 0; item.node.classList.add('waiting'); }
    Object.assign(item, { job: null, drawn: false, near: false });
  }
}
function fill(item) {
  const { post, canvas, node } = item;
  if (!canvas.width) canvas.width = canvas.height = 150;
  const done = ok => { item.job = null; item.drawn = ok; node.classList.remove('waiting'); node.classList.toggle('broken', !ok); };
  if (post.own) { square(canvas, post.image); return done(true); }
  const job = item.job = drawThumb(canvas, post.photo);
  job.done.then(ok => { if (item.job === job) done(ok); });
}
/** Vẽ phần vuông ở giữa ảnh vào canvas. */
function square(canvas, image) {
  const ctx = canvas.getContext('2d'), side = Math.min(image.naturalWidth, image.naturalHeight);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas;
}
function toggle(id) {
  if (picked.has(id)) picked.delete(id); else if (picked.size >= MOST) return toast(`Một phim nhiều nhất ${MOST} ảnh. Bỏ bớt tấm khác trước nhé.`); else picked.add(id);
  paintPicked();
}
const chosen = () => inside().filter(({ id }) => picked.has(id));
function paintPicked() {
  for (const [id, { node }] of cells) node.setAttribute('aria-pressed', String(picked.has(id)));
  const list = chosen(), count = list.length;
  $('recapCount').textContent = count < LEAST ? `Đã chọn ${count} ảnh, cần ít nhất ${LEAST}` : `Đã chọn ${count}/${MOST} ảnh · phim ${Math.round(lengthOf(list.map(post => ({ group: groupOf(post) })), look.facts && counted(), look.pace))} giây`;
  $('recapNone').disabled = !count;
  $('recapMain').disabled = count < LEAST;
}

/** Ngày chụp ghi trong tệp JPEG (EXIF). Không có thì trả về null. */
async function takenAt(blob) {
  try {
    const view = new DataView(await blob.slice(0, 262144).arrayBuffer());
    if (view.getUint16(0) !== 0xffd8) return null;
    for (let at = 2; at + 10 < view.byteLength; at += 2 + view.getUint16(at + 2)) {
      if (view.getUint8(at) !== 0xff) return null;
      if (view.getUint16(at) !== 0xffe1 || view.getUint32(at + 4) !== 0x45786966) continue; // đoạn "Exif"
      const base = at + 10, little = view.getUint16(base) === 0x4949;
      const short = p => view.getUint16(base + p, little), long = p => view.getUint32(base + p, little);
      const find = (folder, tag) => { for (let i = 0; i < short(folder); i++) if (short(folder + 2 + i * 12) === tag) return long(folder + 10 + i * 12); return 0; };
      const more = find(long(4), 0x8769), text = more && find(more, 0x9003);
      if (!text) return null;
      const [, y, m, d, h, min, s] = Array.from({ length: 19 }, (_, i) => String.fromCharCode(view.getUint8(base + text + i))).join('').match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/) || [];
      return y ? new Date(y, m - 1, d, h, min, s) : null;
    }
  } catch (_) { /* tệp lạ thì coi như không có ngày */ }
  return null;
}
async function addOwn(files) {
  const added = [], start = new Date(recapYear(), 0, 1), end = new Date(recapYear() + 1, 0, 1);
  for (const file of files.slice(0, MOST)) {
    try {
      const { element, width, height } = await loadImage(file), k = Math.min(1, 1200 / Math.min(width, height)), canvas = canvasOf(Math.round(width * k), Math.round(height * k)), ctx = canvas.getContext('2d'), image = new Image(), at = await takenAt(file);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(element, 0, 0, canvas.width, canvas.height);
      image.src = canvas.toDataURL('image/jpeg', 0.92); // giữ dạng nén cho nhẹ bộ nhớ
      await image.decode();
      canvas.width = canvas.height = 0;
      URL.revokeObjectURL(element.src);
      added.push({ id: `may-${file.name}-${file.size}-${file.lastModified}`, at: at >= start && at < end ? at.toISOString() : null, image, caption: '', own: true });
    } catch (error) { toast(error.message); }
  }
  if (!added.length) return;
  own = [...own.filter(old => !added.some(({ id }) => id === old.id)), ...added];
  if (added.some(({ at }) => at && !within(at))) span = spans()[0]; // ảnh chụp ở tháng khác: về lại cả năm cho thấy đủ
  const room = MOST - picked.size;
  for (const { id } of added.slice(0, room)) picked.add(id);
  paintGrid();
  toast(added.length > room ? `Đã thêm ${added.length} ảnh. Phim đủ ${MOST} ảnh rồi nên bạn tự đổi giúp mình nhé.` : `Đã thêm ${added.length} ảnh.`);
}

/* ---------- Số liệu ---------- */
/** Đủ bài để có số liệu chưa. */
const counted = () => inside().filter(post => !post.own).length >= LEAST;
/** Đếm một loạt thời điểm đăng: theo tháng, hoặc theo từng ngày của một tháng (month là số ngày của tháng đó). */
export function tally(times, month = 0) {
  const bars = Array(month || 12).fill(0), hours = Array(24).fill(0), days = new Set();
  for (const time of times) {
    const at = new Date(time);
    bars[month ? at.getDate() - 1 : at.getMonth()]++;
    hours[at.getHours()]++;
    days.add(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / DAY);
  }
  let streak = 0, chain = 0, before = null;
  for (const day of [...days].sort((a, b) => a - b)) { chain = day - before === 1 ? chain + 1 : 1; streak = Math.max(streak, chain); before = day; }
  return { total: times.length, bars, best: bars.indexOf(Math.max(...bars)), hour: hours.indexOf(Math.max(...hours)), days: days.size, streak };
}
/** Tính trên mọi bài tìm được trong khoảng, không chỉ những tấm đã chọn. */
function factsOf() {
  if (!counted()) return null;
  const { total, bars, best, hour, days, streak } = tally(inside().filter(post => !post.own).map(({ at }) => at), span.month ? new Date(span.to - 1).getDate() : 0);
  return {
    total, unit: span.month ? 'khoảnh khắc trong tháng' : 'khoảnh khắc trong năm', bars, best,
    marks: bars.map((_, i) => (!span.month || i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '')),
    lines: [`${span.month ? 'Ngày' : 'Tháng'} ${best + 1} đăng nhiều nhất: ${bars[best]} bài`, streak > 1 ? `Chuỗi dài nhất: ${streak} ngày liền` : `Có mặt trong ${days} ngày`, `Hay đăng nhất lúc ${hour} giờ`],
  };
}

/* ---------- Phim ---------- */
const imageOf = post => {
  if (!images.has(post.id)) images.set(post.id, (post.own ? Promise.resolve(post.image) : cleanPhoto(post.photo)).then(image => ({ image, thumb: square(canvasOf(170, 170), image) }), error => { images.delete(post.id); throw error; }));
  return images.get(post.id);
};
/** Tải đủ ảnh đã chọn, mỗi lần vài tấm. Tấm nào hỏng thì bỏ qua. */
async function fetchShots(list, tell) {
  const ready = new Map();
  let at = 0, done = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (at < list.length) {
      const post = list[at++];
      try { ready.set(post.id, await imageOf(post)); } catch (_) { /* tấm này không tải được */ }
      tell(++done);
    }
  }));
  return list.filter(({ id }) => ready.has(id)).map(post => ({ post, ...ready.get(post.id) }));
}
async function toFilm() {
  const mine = run, list = chosen(), tell = done => { if (mine === run) modalState({ sticker: 'phim', around: ['sao', 'tim', 'may'], tone: 'working', title: 'Đang xếp ảnh vào phim…', text: `${done}/${list.length} ảnh`, progress: done / list.length, cancel: () => { run++; $('modal').hidden = true; } }); };
  if (list.length < LEAST || !$('modal').hidden) return;
  tell(0);
  const found = await fetchShots(list, tell);
  if (mine !== run) return;
  if (found.length < LEAST) return void await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: 'Chưa tải được ảnh', text: 'Locket chưa trả lại ảnh gốc của những bài này. Thử lại sau, hoặc thêm ảnh từ máy nhé.', actions: [['Đã hiểu', true, 'primary']] });
  if (found.length < list.length) toast(`${list.length - found.length} ảnh chưa tải được nên tạm bỏ qua.`);
  shots = found;
  clock = 0;
  await build();
  if (mine !== run) return;
  $('modal').hidden = true;
  go('film');
  play(true);
}
const nameNow = () => (look.name ?? (env.me().first || env.me().name || '')).trim();
/** Mọi thứ của phim theo lựa chọn hiện tại. */
function recipe() {
  const theme = themeOf(look.theme), name = nameNow(), facts = look.facts ? factsOf() : null, next = new Date(span.to);
  const early = span.to - Date.now() > (span.month ? 10 : 62) * DAY; // còn lâu mới hết khoảng này thì chưa chào tạm biệt vội
  return {
    shots: shots.map(({ post, image, thumb }) => ({ image, thumb, caption: post.caption, day: dayText(post), month: nameOfGroup(groupOf(post)), group: groupOf(post) })),
    theme, title: ['Nhìn lại', span.month ? span.label : String(span.from.getFullYear())], name: name && `của ${name}`, facts,
    goodbye: early ? 'Còn tiếp nhé' : span.month ? `Chào tháng ${next.getMonth() + 1}` : `Hẹn gặp ${next.getFullYear()}`,
    captions: look.captions, pace: look.pace,
  };
}
const wordsOf = ({ title, name, goodbye, facts }) => `${title.join(' ')} ${name} ${goodbye} 0123456789 tháng Tháng Tuần ${facts ? `${facts.unit} ${facts.lines.join(' ')}` : ''}`;
/** Dựng lại phim, giữ nguyên chỗ đang xem. */
let built = 0;
async function build() {
  const mine = run, turn = ++built, plan = recipe();
  await themeReady(plan.theme, wordsOf(plan));
  if (mine !== run || turn !== built) return;
  const old = film, part = old ? clock / old.seconds : 0;
  film = createFilm(plan);
  old?.dispose();
  clock = Math.min(part * film.seconds, film.seconds);
  if (step === 'film') paintFilm();
}
const minutes = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
function paintFilm() {
  if (!film) return;
  const ctx = $('recapCanvas').getContext('2d');
  ctx.setTransform(VIEW / SIDE, 0, 0, VIEW / SIDE, 0, 0);
  film.draw(ctx, clock);
  setRange($('recapSeek'), clock / film.seconds * 1000);
  $('recapTime').textContent = `${minutes(clock)} / ${minutes(Math.round(film.seconds))}`;
}
function play(on) {
  playing = on;
  last = 0;
  $('recapStage').classList.toggle('paused', !on);
  cancelAnimationFrame(frame);
  if (on) frame = requestAnimationFrame(tick);
}
function tick(now) {
  if (!playing || !film || !visible() || step !== 'film') return;
  frame = requestAnimationFrame(tick);
  if (last && now - last < 30) return; // khoảng 30 hình mỗi giây là đủ mượt để xem thử
  if (last) clock += Math.min(0.1, (now - last) / 1000);
  last = now;
  if (clock >= film.seconds) clock = 0;
  if ($('modal').hidden) paintFilm();
}

/* ---------- Làm video ---------- */
/** Ghép từng hình thành video. maxBytes: trần dung lượng;  most: mức nén cao nhất. */
async function shoot(reel, title, { maxBytes, most }) {
  const bar = env.progress(title, `Phim dài ${Math.round(reel.seconds)} giây. Giữ app mở nhé 🎬`), total = Math.floor(reel.seconds * FPS), canvas = canvasOf(SIDE, SIDE), ctx = canvas.getContext('2d', { alpha: false }), preview = $('modalPreview').getContext('2d');
  $('polaroid').className = 'polaroid';
  const writer = await startWriter({ fps: FPS, seconds: reel.seconds, maxBytes, most }), rests = new Set(reel.rests.map(time => Math.ceil(time * FPS)));
  let writing = null, left = document.hidden;
  const watch = () => { left ||= document.hidden; };
  document.addEventListener('visibilitychange', watch);
  bar.from = performance.now();
  try {
    for (let i = 0; i < total; i++) {
      reel.draw(ctx, i / FPS);
      if (i % 3 === 0) preview.drawImage(canvas, 0, 0, 540, 540); // xem phim đang được dựng
      await writing;
      if (bar.cancelled) throw Object.assign(new Error('Đã hủy'), { kind: 'cancelled' });
      writing = writer.add(canvas, !i || rests.has(i));
      writing.catch(() => {}); // lỗi được báo ở lần chờ kế tiếp
      if (i % 6 === 0) { bar.say(i / total); await wait(0); }
    }
    await writing;
    return await writer.finish();
  } catch (error) {
    await writer.cancel();
    if (left && error.kind !== 'cancelled') throw new Error('App bị ẩn giữa chừng nên phim chưa làm xong. Giữ app mở rồi thử lại nhé.');
    throw error;
  } finally { document.removeEventListener('visibilitychange', watch); canvas.width = canvas.height = 0; }
}
async function make(keep) {
  if (making || !film || !$('modal').hidden) return;
  if (!canDress()) return void await ask({ sticker: 'mua', around: ['may', 'sao'], title: 'Máy này chưa ghép được video', text: 'Cần iPhone iOS 16.4 trở lên, hoặc Chrome mới trên Android. Bạn vẫn xem phim ở đây được.', actions: [['Đã hiểu', true, 'primary']] });
  const mine = run, title = keep ? 'Đang làm phim để lưu…' : 'Đang làm phim để đăng…';
  making = true;
  play(false);
  clearTimeout(typing); // đang ghép thì phim không được dựng lại giữa chừng
  await build(); // chữ vừa gõ có thể chưa kịp vào phim
  const release = await env.keepLit();
  // Locket chỉ nhận video dưới 6 MB: bản để đăng cho ảnh đứng yên, nên từng tấm nét hơn hẳn ở cùng dung lượng.
  const reel = keep ? film : createFilm({ ...recipe(), lively: false });
  let blob = null, cover = null, failure = null;
  try {
    if (keep) blob = await shoot(reel, title, { maxBytes: KEEP_LIMIT, most: KEEP_RATE });
    else {
      // Máy nén video chỉ giữ mức xin một cách tương đối: của Apple thường ra nhẹ hơn, của Chrome hay lố. Lỡ vượt trần thì làm lại, lần sau xin ít đi đúng bằng phần đã vượt.
      for (let turn = 0, share = /Apple/.test(navigator.vendor) ? 1.05 : 0.92; turn < 3 && !(blob?.size <= POST_LIMIT); turn++, share *= 0.93 * Math.min(1, POST_LIMIT / blob.size)) blob = await shoot(reel, title, { maxBytes: POST_LIMIT * share, most: 6_000_000 });
      if (blob.size > POST_LIMIT) throw new Error('Phim này nặng quá, Locket không nhận. Bớt vài ảnh rồi thử lại nhé.');
      const still = canvasOf(SIDE, SIDE);
      reel.draw(still.getContext('2d', { alpha: false }), reel.poster);
      cover = await encodeWebp(still);
    }
  } catch (error) { failure = error; }
  if (reel !== film) reel.dispose();
  release();
  making = false;
  if (mine !== run) return;
  $('modal').hidden = true;
  if (failure?.kind === 'cancelled') toast('Đã hủy.');
  else if (failure) await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: 'Chưa làm được phim', text: failure.message || 'Thử lại nhé.', actions: [['Đóng', true, 'primary']] });
  else {
    try {
      if (!keep) { await env.use({ blob, cover }); return rest(); }
      await saveFile(`${span.month ? `NhinLaiThang${span.from.getMonth() + 1}` : `NhinLai${span.from.getFullYear()}`}${nameNow() ? `_${fileWord(nameNow())}` : ''}.mp4`, blob, 'Video');
    } catch (error) { toast(error.message || 'Chưa mở được video vừa làm.'); }
  }
  if (visible() && step === 'film') play(true);
}

/* ---------- Màn hình ---------- */
function go(next) {
  step = next;
  $('recap').dataset.step = next;
  for (const node of $('recap').querySelectorAll('[data-recap]')) node.hidden = !node.dataset.recap.split(' ').includes(next);
  $('recapTitle').textContent = next === 'pick' ? 'Chọn ảnh' : next === 'film' && span.month ? `Nhìn lại ${span.label.toLowerCase()}` : `Nhìn lại ${recapYear()}`;
  $('recapSecond').textContent = next === 'film' ? 'Lưu về máy' : 'Thêm từ máy';
  $('recapMain').textContent = next === 'film' ? 'Đăng lên Locket' : 'Xem phim';
  if (next === 'pick') { play(false); paintPicked(); }
  if (next !== 'film') return;
  $('recapMain').disabled = false;
  $('recapName').value = nameNow();
  $('recapBody').scrollTop = 0;
  paintLook();
  paintFilm();
}
function paintLook() {
  if (!$('recapThemes').children.length) $('recapThemes').append(...THEMES.map(theme => {
    const canvas = canvasOf(220, 144), button = el('button', { type: 'button', onclick: () => change({ theme: theme.id }) }, canvas, el('span', { textContent: theme.label }));
    button.dataset.theme = theme.id;
    paintTheme(canvas, theme);
    return button;
  }));
  for (const button of $('recapThemes').children) button.setAttribute('aria-pressed', String(button.dataset.theme === look.theme));
  for (const button of $('recapPace').children) button.setAttribute('aria-selected', String(Number(button.dataset.pace) === look.pace));
  const some = shots.some(({ post }) => post.caption);
  $('recapFacts').hidden = !counted();
  $('recapCaptions').hidden = !some;
  $('recapFacts').setAttribute('aria-pressed', String(look.facts));
  $('recapCaptions').setAttribute('aria-pressed', String(look.captions));
  $('recapNote').textContent = partial ? 'Locket chưa trả đủ bài cũ nên các con số có thể thiếu. Phim không có tiếng.' : 'Các con số tính trên những bài Locket còn giữ. Phim không có tiếng.';
}
function change(values) {
  Object.assign(look, values);
  paintLook();
  build();
}
/** Thẻ chọn kiểu: nền của kiểu đó và hai hình trang trí. */
async function paintTheme(canvas, { paper, stamps }) {
  const ctx = canvas.getContext('2d'), tone = ctx.createLinearGradient(0, 0, 90, 144), arts = stamps.slice(0, 2).map(stamp);
  tone.addColorStop(0, paper[0]);
  tone.addColorStop(1, paper[1]);
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, 220, 144);
  await Promise.all(arts.map(({ ready }) => ready));
  ctx.imageSmoothingQuality = 'high';
  [[70, 72, 92, -0.12], [150, 74, 88, 0.12]].forEach(([x, y, wide, tilt], i) => {
    const { image, w, h } = arts[i], s = wide / Math.max(w, h);
    if (!image) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.drawImage(image, -w * s / 2, -h * s / 2, w * s, h * s);
    ctx.restore();
  });
}

export async function openRecap() {
  closeSheets();
  env.stopCamera();
  try { localStorage.setItem(SEEN, '1'); } catch (_) { /* lần sau hiện lại chấm */ }
  markRecap();
  show('recap');
  if (!gathered || Date.now() - gathered > FRESH || !(posts.length || own.length)) return gather();
  go(step === 'film' && film ? 'film' : 'pick');
  if (step === 'film') play(true);
}
function close() {
  if (making) return;
  if (step === 'film') return go('pick');
  run++;
  env.home();
  rest();
}
/** Chấm nhỏ báo có mục mới trong Menu, cho tới khi mở ra lần đầu. */
export function markRecap() {
  const fresh = !read(SEEN);
  $('recapOpen').classList.toggle('is-new', fresh);
  $('menuOpen').classList.toggle('is-new', fresh);
  $('recapOpen').querySelector('strong').textContent = `Nhìn lại ${recapYear()}`;
}
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetRecap() {
  run++;
  play(false);
  film?.dispose();
  film = null;
  posts = own = shots = [];
  picked = new Set();
  images = new Map();
  gathered = 0;
  look.name = null;
  step = '';
  watcher?.disconnect();
  for (const { job } of cells.values()) job?.cancel();
  cells.clear();
  $('recapGrid').replaceChildren();
}
export function initRecap(handlers) {
  env = handlers;
  $('recapClose').onclick = close;
  $('recapSpan').onchange = () => { span = spans().find(({ id }) => id === $('recapSpan').value) || spans()[0]; picked = new Set(suggest(inside())); paintGrid(); $('recapBody').scrollTop = 0; };
  $('recapAuto').onclick = () => { picked = new Set(suggest(inside())); paintPicked(); };
  $('recapNone').onclick = () => { picked = new Set(); paintPicked(); };
  $('recapMain').onclick = () => (step === 'pick' ? toFilm() : make(false));
  $('recapSecond').onclick = () => { if (step === 'pick') $('recapInput').click(); else make(true); };
  $('recapInput').onchange = async event => { const files = [...event.target.files]; event.target.value = ''; if (files.length) await addOwn(files); };
  $('recapStage').onclick = () => play(!playing);
  $('recapSeek').oninput = () => { if (!film) return; play(false); clock = Math.min(film.seconds - 0.02, $('recapSeek').value / 1000 * film.seconds); paintFilm(); };
  $('recapPace').onclick = event => { const pace = Number(event.target.closest('button')?.dataset.pace); if (pace) change({ pace }); };
  $('recapFacts').onclick = () => change({ facts: !look.facts });
  $('recapCaptions').onclick = () => change({ captions: !look.captions });
  $('recapName').oninput = () => { look.name = $('recapName').value; clearTimeout(typing); typing = setTimeout(build, 350); };
  document.addEventListener('visibilitychange', () => { if (visible() && step === 'film' && playing) play(true); });
  markRecap();
}
