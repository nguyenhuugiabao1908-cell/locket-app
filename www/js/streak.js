// Chuỗi ngày nhắn tin, tổng số tin nhắn và số ngày kết bạn với từng người.
// Một ngày được tính khi cả hai đều có nhắn, theo giờ của máy này. Trên máy chỉ lưu số tin mỗi ngày, không lưu nội dung.
import { $, el, arrange, ask, burst, keeper, openSheet } from './ui.js';
import { face, person, watchPeople } from './people.js';

export const MARKS = [15, 30, 50, 100, 200, 365, 500, 1000]; // đổi thì vẽ lại www/img/lua.webp bằng tools/lua.py
const TITLES = ['Lửa thắt nơ', 'Lửa ngôi sao', 'Lửa hoa cúc', 'Lửa vương miện', 'Lửa có cánh', 'Lửa cầu vồng', 'Lửa ánh trăng', 'Lửa huyền thoại'];
const SLOT = 'lua.v1', PARTY = 'lua.moc';
const DAY = 864e5;
const RECENT = 60;               // nhớ mã của bấy nhiêu tin mới nhất, để biết tin nào mới tới, tin nào vừa bị thu hồi
const RECHECK = DAY;             // máy chủ không cho đếm nhanh thì bấy lâu mới đếm lại từ đầu một lần
const SOON = 600_000;            // hai lần đếm lại từ đầu cách nhau ít nhất bấy lâu
const RETRY = 60_000;            // đếm hỏng thì nghỉ bấy lâu rồi mới thử lại

/* ---------- Tính ---------- */
/** Số thứ tự của ngày theo giờ máy: hai ngày liền nhau hơn kém đúng 1, kể cả hôm đổi giờ mùa hè. */
export function dayNumber(time) { const date = new Date(time); return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY); }
const dateOf = number => new Date(number * DAY); // đọc bằng các hàm UTC

/**
 * Sổ đếm của một cuộc trò chuyện.
 * days: ngày -> [số tin mình gửi, số tin họ gửi]. recent: [mã tin, giờ, 1 nếu mình gửi], mới nhất ở đầu.
 * cut: mọi tin từ giờ này trở đi đều nằm trong recent. whole: đã đếm tới tin đầu tiên.
 */
export const blankBook = () => ({ days: new Map(), recent: [], cut: -Infinity, whole: false, at: 0, gap: null, mark: '' });
function count(book, at, mine, step) {
  const day = dayNumber(at), pair = book.days.get(day) || [0, 0];
  pair[mine ? 0 : 1] += step;
  if (pair[0] > 0 || pair[1] > 0) book.days.set(day, pair); else book.days.delete(day);
}
/**
 * Ghép các tin mới nhất vào sổ. rows: [{ id, at, mine }] liền mạch tính từ tin mới nhất, mới nhất ở đầu; toEnd: đã tới tin đầu tiên.
 * Tin chưa có thì cộng, tin đã ghi mà không còn trong rows là vừa bị thu hồi thì trừ. Trả về true khi có thay đổi.
 */
export function absorb(book, rows, toEnd = false) {
  const floor = toEnd ? -Infinity : rows.length ? rows.at(-1).at : Infinity;
  const here = new Set(rows.map(row => row.id)), known = new Set(book.recent.map(([id]) => id));
  const gone = book.recent.filter(([id, at]) => at > floor && !here.has(id));
  const fresh = [...new Map(rows.map(row => [row.id, row])).values()].filter(row => !known.has(row.id) && row.at >= book.cut);
  for (const [, at, mine] of gone) count(book, at, mine, -1);
  for (const row of fresh) count(book, row.at, row.mine, 1);
  if (!gone.length && !fresh.length) return false;
  const lost = new Set(gone.map(([id]) => id));
  const recent = [...book.recent.filter(([id]) => !lost.has(id)), ...fresh.map(row => [row.id, row.at, row.mine ? 1 : 0])].sort((a, b) => b[1] - a[1]);
  let keep = Math.min(RECENT, recent.length);
  while (keep < recent.length && recent[keep][1] === recent[keep - 1][1]) keep++; // những tin cùng một thời điểm thì giữ cả
  if (keep < recent.length) book.cut = recent[keep - 1][1];
  book.recent = recent.slice(0, keep);
  return true;
}
const both = (days, day) => { const pair = days.get(day); return Boolean(pair && pair[0] > 0 && pair[1] > 0); };
/** { count, lit, me, them, from }. lit: hôm nay cả hai đã nhắn. Hôm nay chưa đủ thì chuỗi tính tới hôm qua, sang ngày mới mà vẫn chưa đủ mới đứt. */
export function streakOf(book, today = dayNumber(Date.now())) {
  const days = book?.days || new Map(), [me, them] = days.get(today) || [0, 0], lit = both(days, today);
  let day = lit ? today : today - 1, length = 0;
  while (both(days, day)) { length++; day--; }
  return { count: length, lit, me: me > 0, them: them > 0, from: day + 1 };
}
/** Chuỗi dài nhất từ trước tới giờ: { count, from, to }. */
export function bestOf(book) {
  const best = { count: 0, from: 0, to: 0 };
  let length = 0, last = NaN;
  for (const day of [...book.days.keys()].filter(day => both(book.days, day)).sort((a, b) => a - b)) {
    length = day === last + 1 ? length + 1 : 1;
    last = day;
    if (length >= best.count) Object.assign(best, { count: length, from: day - length + 1, to: day });
  }
  return best;
}
export function totalOf(book) { let mine = 0, theirs = 0; for (const [a, b] of book.days.values()) { mine += a; theirs += b; } return { mine, theirs, all: mine + theirs }; }
/** Đã đọc đủ để biết chuỗi hiện tại chưa: tức là đã qua hẳn một ngày bị đứt. Ngày của tin cuối trong rows có thể mới đọc được một phần. */
function broken(days, oldest, today) {
  let day = both(days, today) ? today : today - 1;
  while (day > oldest) { if (!both(days, day)) return true; day--; }
  return false;
}
/** Mốc đã đạt: -1 là chưa có mốc nào. */
export const rankOf = days => MARKS.filter(mark => days >= mark).length - 1;

/* ---------- Sổ trên máy ---------- */
let env = null;                 // { locket, talks(), listed(), friend(uid), chat(peer) }
let run = 0;                    // đổi khi đăng xuất, để bỏ kết quả cũ
let books = new Map();          // mã cuộc trò chuyện -> sổ
let jobs = new Map();           // mã cuộc trò chuyện -> { full, seen, on, again, done, finish }
let failed = new Map();         // mã cuộc trò chuyện -> { at, text }
let saving = 0, midnight = 0;
let card = null;                // người đang mở thẻ kỷ niệm
const watchers = new Set();

const read = key => { try { const value = JSON.parse(localStorage.getItem(key)); return value && typeof value === 'object' ? value : {}; } catch (_) { return {}; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* hết chỗ: lần sau đếm lại */ } };
const me = () => env.locket.session?.uid || '';
const talkOf = peer => env.talks().find(talk => talk.peer === peer);
const bookOf = peer => books.get(talkOf(peer)?.id);

const pack = book => ({ d: [...book.days].map(([day, pair]) => [day, ...pair]), r: book.recent, c: Number.isFinite(book.cut) ? book.cut : null, w: book.whole, t: book.at, g: book.gap, m: book.mark });
const unpack = row => ({ ...blankBook(), days: new Map(row.d.map(([day, mine, theirs]) => [day, [mine, theirs]])), recent: row.r, cut: row.c ?? -Infinity, whole: row.w === true, at: row.t || 0, gap: row.g ?? null, mark: row.m || '' });
function load() {
  books = new Map();
  for (const [id, row] of Object.entries(read(SLOT)[me()] || {})) try { books.set(id, unpack(row)); } catch (_) { /* sổ hỏng: đếm lại */ }
}
function changed() {
  clearTimeout(saving);
  const owner = me();
  saving = setTimeout(() => { if (owner && owner === me()) write(SLOT, { ...read(SLOT), [owner]: Object.fromEntries([...books].map(([id, book]) => [id, pack(book)])) }); }, 400);
  tell();
}
function tell() { for (const watcher of watchers) watcher(); paintCard(); }

/* ---------- Đếm ---------- */
/** Đọc một cuộc trò chuyện. full: tới tận tin đầu tiên. Không thì chỉ đọc phần mới hơn sổ, hoặc vừa đủ để biết chuỗi hiện tại. */
async function scan(id, job) {
  const old = job.full ? null : books.get(id), last = old?.recent.at(-1)?.[1], trial = blankBook(), rows = [], mine = run;
  const mark = env.talks().find(talk => talk.id === id)?.last?.at || '', turn = old?.turn;
  const toEnd = await env.locket.walk(id, page => {
    if (mine !== run) return true;
    rows.push(...page);
    job.seen = rows.length;
    if (last !== undefined) return page.at(-1).at < last; // đọc trùm lên mọi tin còn nhớ, để thấy cả tin vừa bị thu hồi
    if (job.full && books.has(id)) { paintCard(); return false; }
    for (const row of page) count(trial, row.at, row.mine, 1);
    const known = broken(trial.days, dayNumber(page.at(-1).at), dayNumber(Date.now()));
    if (!job.full) return known;
    if (known) { const part = blankBook(); absorb(part, rows); books.set(id, part); tell(); } else paintCard(); // biết chuỗi rồi thì hiện trước, tổng số tin đếm tiếp
    return false;
  });
  if (mine !== run) return;
  if (job.full && !toEnd) throw new Error('Cuộc trò chuyện dài quá nên chưa đếm hết.');
  if (old && old.turn !== turn) return; // trong lúc chờ, màn trò chuyện đã ghép tin mới hơn rồi
  const again = !old || last === undefined || toEnd, book = again ? blankBook() : old;
  absorb(book, rows, toEnd);
  book.mark = mark;
  if (again) Object.assign(book, { whole: toEnd, at: Date.now() });
  books.set(id, book);
}

/** Xếp hàng đếm, mỗi lúc hai cuộc trò chuyện. Trả về lời hứa xong khi đếm xong (kể cả khi hỏng). */
function want(id, full = false) {
  const now = jobs.get(id);
  if (now) { if (full && !now.full) { if (now.on) now.again = true; else now.full = true; } return now.done; }
  const job = { full, seen: 0, on: false, again: false };
  job.done = new Promise(finish => { job.finish = finish; });
  jobs.set(id, job);
  pump();
  return job.done;
}
function pump() {
  const waiting = [...jobs].filter(([, job]) => !job.on).sort(([, a], [, b]) => b.full - a.full);
  for (let on = jobs.size - waiting.length; on < 2 && waiting.length; on++) work(...waiting.shift());
}
async function work(id, job) {
  const mine = run;
  job.on = true;
  let error = null;
  try {
    await scan(id, job);
    if (job.again && mine === run) { Object.assign(job, { full: true, seen: 0 }); await scan(id, job); }
  } catch (problem) { error = problem; }
  if (mine !== run) return job.finish();
  jobs.delete(id);
  if (error) failed.set(id, { at: Date.now(), text: error.message }); else failed.delete(id);
  job.finish();
  changed();
  pump();
}
/** Cuộc trò chuyện này có tin mới hơn sổ không. Tin cuối từ hôm kia trở về trước thì chuỗi đã đứt, khỏi đọc. */
function stale({ id, last }) {
  if (!id || !last?.at || dayNumber(last.at) < dayNumber(Date.now()) - 1) return false;
  const book = books.get(id);
  if (book && (book.mark === last.at || book.recent[0]?.[1] === Date.parse(last.at))) return false;
  if (book && env.locket.unsorted && Date.now() - book.at < SOON) return false; // mỗi lần phải tải hết nên thưa ra
  return !(Date.now() - failed.get(id)?.at < RETRY);
}
/** Gọi khi danh sách trò chuyện vừa tải lại. */
export function keepUp() {
  for (const talk of env.talks()) if (stale(talk)) want(talk.id);
  const id = card && !$('pairSheet').hidden && talkOf(card)?.id;
  if (id && !books.get(id)?.whole && !jobs.has(id) && !failed.has(id)) complete(card); else paintCard(); // mở thẻ lúc danh sách chưa về
}

/** Màn trò chuyện vừa tải trang tin mới nhất: ghép luôn, khỏi hỏi lại Locket. items: cũ ở đầu. */
export function heard(id, items, toEnd) {
  if (!id || env.locket.unsorted) return;
  const mine = me(), rows = items.map(item => ({ id: item.id, at: Date.parse(item.at), mine: item.sender === mine })).filter(row => row.at > 0).reverse();
  const old = books.get(id);
  if (toEnd) {
    const book = blankBook();
    absorb(book, rows, true);
    if (old?.whole && old.recent.join() === book.recent.join() && old.days.size === book.days.size) return;
    books.set(id, Object.assign(book, { whole: true, at: Date.now(), mark: old?.mark || '', turn: (old?.turn || 0) + 1 }));
    return changed();
  }
  if (!old || !(rows.at(-1)?.at <= old.recent[0]?.[1])) { // chưa có sổ, hoặc giữa sổ và trang này còn thiếu một đoạn
    if (rows.length && dayNumber(rows[0].at) >= dayNumber(Date.now()) - 1 && !(Date.now() - failed.get(id)?.at < RETRY)) want(id);
    return;
  }
  if (absorb(old, rows)) { old.turn = (old.turn || 0) + 1; changed(); }
}
/** Mình vừa thu hồi một tin. */
export function withdrawn(id, item) {
  const book = books.get(id), at = Date.parse(item.at);
  if (!book || !(at > 0)) return;
  if (book.recent.some(([known]) => known === item.id)) book.recent = book.recent.filter(([known]) => known !== item.id);
  else if (at >= book.cut) return; // tin chưa kịp vào sổ
  if (book.days.has(dayNumber(at))) count(book, at, item.sender === me(), -1);
  if (book.gap !== null) book.gap = null;
  book.turn = (book.turn || 0) + 1;
  changed();
}

/** Mở thẻ kỷ niệm thì cần tổng số tin: đếm hết nếu chưa, còn đã đếm rồi thì đối chiếu với con số của Locket. */
async function complete(peer) {
  const id = talkOf(peer)?.id, mine = run;
  if (!id) return;
  if (!books.get(id)?.whole) await want(id, true);
  else if (stale(talkOf(peer))) await want(id);
  /** Locket đếm hơn sổ bao nhiêu tin. null: không biết, hoặc sổ vừa đổi trong lúc hỏi. */
  const ahead = async () => {
    const book = books.get(id), all = book?.whole && totalOf(book).all, real = all === false || !book ? null : await env.locket.tally(id).catch(() => null);
    return mine !== run || real === null || books.get(id) !== book || totalOf(book).all !== all ? null : real - all;
  };
  if (mine !== run || !books.get(id)?.whole || failed.has(id)) return;
  let more = await ahead();
  if (more !== null && more !== (books.get(id).gap ?? 0)) { await want(id); more = await ahead(); } // có thể chỉ là tin vừa tới mà sổ chưa kịp ghi
  const book = books.get(id);
  if (mine !== run || !book?.whole) return;
  if (more === null) { if (Date.now() - book.at > RECHECK) want(id, true); return; }
  if (book.gap === null) book.gap = more; // vài tin không ghi giờ thì Firestore vẫn đếm: chênh bao nhiêu thì nhớ bấy nhiêu
  else if (more !== book.gap && Date.now() - book.at > SOON) want(id, true); // có tin cũ bị thu hồi
}

/* ---------- Ngọn lửa ---------- */
const flame = (rank, className) => { const node = el('i', { className: `lua ${className}`, ariaHidden: 'true' }); node.style.setProperty('--x', (rank + 1) % 3); node.style.setProperty('--y', Math.floor((rank + 1) / 3)); return node; };
/** Ngọn lửa nhỏ kèm số ngày để đặt cạnh tên, hoặc null khi chưa có chuỗi. */
export function flameChip(peer) {
  const book = bookOf(peer), { count: days, lit } = streakOf(book);
  if (!days) return null;
  return el('span', { className: `streak${lit ? '' : ' waiting'}`, ariaLabel: `Chuỗi ${days} ngày` }, flame(rankOf(days), 'small'), el('b', { textContent: days }));
}
export const watchStreak = watcher => watchers.add(watcher);

const dayText = number => { const date = dateOf(number); return `${date.getUTCDate()}/${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`; };
/** Đã là bạn bè bao nhiêu ngày; null khi không rõ. Kết bạn hôm nay là 0. */
export function friendDays(uid) {
  const since = env.friend(uid)?.since;
  return since ? Math.max(0, dayNumber(Date.now()) - dayNumber(since)) : null;
}

/** Vừa tới một mốc thì chúc mừng một lần. Đang gõ, hay đang có hộp thoại khác, thì để lát nữa. */
export async function cheer(peer) {
  const id = talkOf(peer)?.id, { count: days, from } = streakOf(books.get(id)), rank = rankOf(days);
  if (rank < 0 || jobs.has(id) || !$('modal').hidden || !$('backdrop').hidden || document.activeElement === $('chatInput')) return;
  const owner = me(), all = read(PARTY), mark = MARKS[rank], [seenFrom, seenMark] = all[owner]?.[peer] || [];
  if (seenFrom === from && seenMark >= mark) return;
  write(PARTY, { ...all, [owner]: { ...all[owner], [peer]: [from, mark] } });
  const mine = run;
  burst();
  const see = await ask({
    face: flame(rank, 'grand'), around: ['tim', 'sao', 'may', 'no'], title: `Chuỗi ${days} ngày!`,
    text: `Bạn và ${person(peer).name || 'người bạn này'} đã nhắn tin ${days} ngày liền. Hai bạn có ${TITLES[rank]} rồi nhé.`,
    actions: [['Xem kỷ niệm', true, 'primary'], ['Đóng', false]],
  });
  if (see && mine === run) openPair(peer);
}

/* ---------- Thẻ kỷ niệm ---------- */
const { keep, forget } = keeper();
const number = value => value.toLocaleString('vi-VN');
export function openPair(peer) {
  document.activeElement?.blur?.();
  card = peer;
  forget();
  openSheet('pairSheet');
  $('pairSheet').scrollTop = 0;
  paintCard();
  complete(peer);
}
function statusOf({ count: days, lit, me: mine, them }, name) {
  if (lit) return days > 1 ? 'Hôm nay cả hai đã nhắn, chuỗi được giữ rồi.' : 'Chuỗi vừa bắt đầu. Mai cả hai nhắn tiếp nhé.';
  if (!days) return mine ? `Chờ ${name} nhắn lại hôm nay là có chuỗi.` : them ? `${name} đã nhắn, bạn trả lời là có chuỗi.` : 'Ngày nào cả hai cùng nhắn thì chuỗi thêm một ngày.';
  const now = new Date(), hours = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 36e5);
  return `${mine ? `Chờ ${name} nhắn lại` : them ? `${name} đã nhắn, bạn trả lời` : 'Cả hai nhắn hôm nay'} là giữ được chuỗi. Còn khoảng ${hours} giờ.`;
}
function paintCard() {
  if (!card || $('pairSheet').hidden) return;
  const who = person(card), talk = talkOf(card), book = books.get(talk?.id) || blankBook(), job = jobs.get(talk?.id), bad = failed.get(talk?.id), self = person(me());
  const name = who.first || who.name || 'bạn ấy', now = dayNumber(Date.now()), streak = streakOf(book, now), rank = rankOf(streak.count), best = bestOf(book), total = totalOf(book);
  const most = Math.max(best.count, streak.count), next = MARKS.find(mark => mark > streak.count), days = friendDays(card), since = env.friend(card)?.since;
  const ready = book.whole || (!talk && env.listed()), blind = !ready && !books.has(talk?.id); // blind: chưa đọc được tin nào nên chưa biết chuỗi
  const status = blind ? bad && !job ? 'Chưa đọc được tin nhắn. Bấm Đếm lại ở bên dưới.' : 'Đang xem hai bạn nhắn đều tới đâu…' : statusOf(streak, name), week = Array.from({ length: 7 }, (_, i) => { const day = now - 6 + i, pair = book.days.get(day) || [0, 0]; return [day, pair[0] > 0, pair[1] > 0]; });

  const top = keep('dau', [self.avatar, self.name, who.avatar, who.name], () => el('div', { className: 'pair-top' }, el('span', { className: 'pair-faces' }, face(self, 'face large'), face(who, 'face large')), el('strong', { textContent: `Bạn và ${who.name || '…'}` })));
  const fire = keep('lua', [streak.count, streak.lit, rank, status, blind], () => el('div', { className: `pair-fire${streak.lit ? '' : ' waiting'}` }, flame(rank, 'grand'), el('div', {}, el('b', { textContent: blind ? '…' : number(streak.count) }), el('span', { textContent: 'ngày liên tiếp' })), el('p', { textContent: status })));
  const names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const seven = keep('tuan', [week.join()], () => el('div', { className: 'pair-week' }, ...week.map(([day, mine, them]) => el('span', { className: mine && them ? 'full' : mine || them ? 'half' : '', role: 'img', ariaLabel: `${dayText(day)}: ${mine && them ? 'cả hai đã nhắn' : mine ? 'chỉ bạn nhắn' : them ? `chỉ ${name} nhắn` : 'không ai nhắn'}` }, mine && them ? flame(-1, 'lit') : el('i', { className: 'spot' }), el('small', { textContent: day === now ? 'Nay' : names[dateOf(day).getUTCDay()] })))));
  const before = [...MARKS].reverse().find(mark => mark <= streak.count) || 0;
  const goal = keep('moc', [streak.count, most, ready], () => {
    const bar = el('i');
    bar.style.width = next ? `${Math.max(4, (streak.count - before) / (next - before) * 100)}%` : '100%';
    return el('div', { className: 'pair-marks' }, el('p', { textContent: next ? `Còn ${next - streak.count} ngày nữa tới mốc ${next}: ${TITLES[MARKS.indexOf(next)]}` : 'Hai bạn đã đi hết các mốc!' }), el('div', { className: 'pair-bar' }, bar),
      el('div', { className: 'pair-grid' }, ...MARKS.map((mark, i) => el('span', { className: most >= mark ? 'got' : '', role: 'img', ariaLabel: `${TITLES[i]}: ${mark} ngày${most >= mark ? ', đã đạt' : ''}` }, flame(i, 'seal'), el('b', { textContent: number(mark) })))));
  });
  const tile = (value, label, note) => el('div', { className: 'pair-tile' }, el('b', { textContent: value }), el('span', { textContent: label }), el('small', { textContent: note }));
  const facts = keep('so', [days, since, best.count, best.from, ready], () => el('div', { className: 'pair-tiles' },
    !env.friend(card) ? tile('0', 'ngày kết bạn', 'Hai bạn không còn là bạn bè') : days === null ? tile('?', 'ngày kết bạn', 'Locket chưa cho biết') : days ? tile(number(days), 'ngày kết bạn', `từ ${dayText(dayNumber(since))}`) : tile('Nay', 'ngày kết bạn', 'vừa kết bạn hôm nay'),
    ready ? tile(number(best.count), 'chuỗi dài nhất', best.count > 1 ? `${dayText(best.from).replace(/\/\d+$/, '')} đến ${best.to === now ? 'nay' : dayText(best.to)}` : 'ngày liên tiếp') : tile(most ? `${number(most)}+` : '…', 'chuỗi dài nhất', bad ? 'chưa đếm hết' : 'đang đếm')));
  const counting = !ready || job?.full;
  const words = keep('tin', [total.mine, total.theirs, ready, counting && job?.seen, bad?.text, name, streak.count > 0], () => {
    if (!ready) return el('div', { className: 'pair-tile wide' }, el('b', { textContent: bad && !job ? 'Chưa đếm được' : `${number(job?.seen || 0)}…` }), el('span', { textContent: bad && !job ? bad.text : 'đang đếm tin nhắn' }), ...(bad && !job ? [el('button', { type: 'button', className: 'soft', textContent: 'Đếm lại', onclick: () => { failed.delete(talk.id); complete(card); paintCard(); } })] : [el('small', { textContent: 'Lần đầu đọc hết nên hơi lâu, lần sau có ngay' })]));
    const part = el('i');
    part.style.width = total.all ? `${total.mine / total.all * 100}%` : '50%';
    return el('div', { className: 'pair-tile wide' }, el('b', { textContent: number(total.all) }), el('span', { textContent: 'tin nhắn đã gửi cho nhau' }), ...(total.all ? [el('div', { className: 'pair-bar share' }, part), el('small', { className: 'ends' }, el('span', { textContent: `Bạn ${number(total.mine)}` }), el('span', { textContent: `${name} ${number(total.theirs)}` }))] : []));
  });
  const go = keep('nhan', [document.body.dataset.screen === 'chat'], () => (document.body.dataset.screen === 'chat' ? el('span') : el('button', { type: 'button', className: 'primary', textContent: 'Nhắn tin', onclick: () => env.chat(card) })));
  arrange($('pairBody'), [top, fire, seven, goal, facts, words, go]);
}

/* ---------- Bắt đầu, kết thúc ---------- */
function nextDay() {
  clearTimeout(midnight);
  const now = new Date();
  midnight = setTimeout(() => { tell(); nextDay(); }, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1) - now);
}
/** Gọi sau khi đăng nhập xong. */
export function startStreak() { resetStreak(); load(); nextDay(); }
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetStreak() {
  run++;
  clearTimeout(saving);
  clearTimeout(midnight);
  books = new Map();
  jobs = new Map();
  failed = new Map();
  card = null;
  forget();
  $('pairBody').replaceChildren();
}
export function initStreak(handlers) {
  env = handlers;
  watchPeople(paintCard);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && env.locket.loggedIn) { nextDay(); tell(); } });
}
