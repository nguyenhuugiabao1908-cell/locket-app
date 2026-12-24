// Màn Bạn bè: danh sách, lời mời kết bạn, thêm bạn bằng tên người dùng hoặc link, xóa bạn.
// Trên máy chỉ lưu mốc lời mời mới nhất đã xem và việc Locket có nhận lời mời gửi từ đây không; không lưu tên ai.
import { $, el, arrange, ask, burst, modalState, openSheet, stickerImage, toast } from './ui.js';
import { face, person, profileOf, watchPeople } from './people.js';
import { bare } from './sendto.js';
import { direct } from './bridge.js';
import { site } from './duo.js';

const SEEN = 'asks.v1', SHUT = 'asks.shut';
const FRESH = 20_000, NEWS_EVERY = 180_000;
const PAGE = 20;              // số lời mời vẽ mỗi lần: người bị gửi rác có khi tới vài trăm
const LINGER = 60_000;        // vừa xử lý xong, Locket còn trả lời mời đó về thêm một lúc: trong lúc ấy không hiện lại
const RETRY = 7 * 864e5;      // Locket không nhận lời mời gửi từ đây thì bấy lâu sau mới thử lại, trong lúc đó mở thẳng Locket
const CLEAR_FROM = 5;         // từ bấy nhiêu lời mời thì có nút xóa hết

let env = null;               // { locket, account(), join(friend), part(uid), feed(uid), chat(uid), expired() }
let run = 0;                  // đổi khi đăng xuất, để bỏ kết quả cũ
let tab = 'list';
let asks = blank();
let found = null;             // người đang tìm ở thẻ Thêm bạn: { state, name, token, who, error, busy }
let seek = 0;                 // lượt tìm, để bỏ câu trả lời của lượt cũ
let drawing = 0;              // tên và ảnh về dồn dập khi mới tải: gộp lại mỗi khung hình vẽ một lần
const busy = new Set();       // những lời mời đang gửi trả lời

function blank() { return { incoming: [], outgoing: [], at: 0, tried: 0, job: null, error: '', more: PAGE, moved: new Map(), welcome: [] }; }
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* hết chỗ: lần sau hỏi lại */ } };
const me = () => env.locket.session?.uid || '';
const visible = which => !$('friendsSheet').hidden && (!which || tab === which);
const friend = uid => env.account().friends.find(row => row.uid === uid);
const nameOf = who => who.name || (who.loaded === false ? 'Đang tải…' : 'Bạn Locket');
const tagOf = who => (who.username ? `@${who.username}` : '');
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const button = (text, onclick, more = {}) => el('button', { type: 'button', className: 'soft', textContent: text, onclick, ...more });
const tool = (name, label, onclick) => el('button', { type: 'button', className: 'tool', ariaLabel: label, innerHTML: icon(name), onclick });
/** Lời mời của người này vừa được trả lời hay thu hồi ngay tại đây. */
const settled = uid => Date.now() - asks.moved.get(uid) < LINGER;
/** Lời mời còn phải trả lời: bỏ những người đã thành bạn bè và những lời mời vừa xử lý xong (trừ khi họ vừa mời lại). */
const listed = side => asks[side].filter(({ uid, at }) => !friend(uid) && (!settled(uid) || Date.parse(at) > asks.moved.get(uid)));
/** "12 phút", "3 giờ", "2 ngày"… Gọn hơn since() vì phải nằm cùng hàng với tên. */
function ago(at) {
  const minutes = Math.floor((Date.now() - new Date(at)) / 60_000);
  if (!(minutes >= 1)) return at ? 'vừa xong' : '';
  const [size, word] = [[525_600, 'năm'], [10_080, 'tuần'], [1440, 'ngày'], [60, 'giờ'], [1, 'phút']].find(([length]) => minutes >= length);
  return `${Math.floor(minutes / size)} ${word}`;
}

/* ---------- Lời mời ---------- */
const seenAt = () => read(SEEN)?.[me()] ?? '';
/** Lời mời tới sau lần cuối mở ra xem. Lời mời rác để đó không trả lời thì cũng không báo mãi. */
const news = () => { const mark = seenAt(); return listed('incoming').filter(row => row.at > mark).length; };
function markSeen() {
  const newest = asks.incoming[0]?.at;
  if (newest && newest > seenAt()) write(SEEN, { ...read(SEEN), [me()]: newest });
}

export function loadAsks(quiet = false) {
  if (asks.job || !env.locket.loggedIn) return asks.job;
  const mine = run;
  asks.tried = Date.now();
  asks.job = (async () => {
    try {
      // Danh sách mình đã mời chỉ để xem thêm: Locket không cho đọc thì phần người khác mời mình vẫn phải dùng được.
      const outgoing = env.locket.requests('outgoing').catch(() => null), incoming = await env.locket.requests('incoming'), sent = await outgoing;
      if (mine !== run) return;
      const before = asks;
      asks = { ...asks, incoming, outgoing: sent || asks.outgoing, at: Date.now(), error: '' };
      catchUp(before);
    } catch (error) {
      if (mine !== run) return;
      if (error.kind === 'auth' && !quiet) return env.expired();
      asks.error = error.message;
    } finally { if (mine === run) { asks.job = null; paint(); } }
  })();
  paint();
  return asks.job;
}

/** Lời mời biến mất mà không phải do bấm ở đây: họ vừa đồng ý, hoặc mình đồng ý bên app Locket. Thành bạn bè rồi thì thêm vào danh sách luôn. */
async function catchUp({ incoming, outgoing }) {
  const left = new Set([...asks.incoming, ...asks.outgoing].map(row => row.uid)), sent = new Set(outgoing.map(row => row.uid)), mine = run;
  const gone = new Set([...outgoing, ...incoming].map(row => row.uid).filter(uid => !left.has(uid) && !settled(uid) && !friend(uid)));
  if (!gone.size) return;
  try {
    for (const uid of (await env.locket.friendIds()).filter(id => gone.has(id)).slice(0, 10)) {
      const who = { uid, ...profileOf(await env.locket.userData(uid)), avatar: null };
      if (mine !== run || friend(uid)) continue;
      env.join(who);
      if (sent.has(uid)) toast(`${nameOf(who)} đã đồng ý kết bạn với bạn.`);
    }
  } catch (_) { /* lần tải danh sách sau sẽ có */ }
}

/** Việc vừa bấm bị hỏng: nói đúng lý do. Trả về true khi còn ở lại màn này. */
function sorry(error, what) {
  if (error.kind === 'auth') { env.expired(); return false; }
  toast(error.kind === 'network' ? error.message : error.kind === 'closed' ? `Locket chỉ cho ${what} trong app Locket.` : `Locket chưa chịu ${what}${error.status ? ` (${error.status})` : ''}. Thử lại sau nhé.`);
  return true;
}
async function handle(uid, what, work) {
  if (busy.has(uid)) return false;
  const mine = run;
  busy.add(uid);
  paint();
  try {
    await work();
    if (mine !== run) return false;
    asks.moved.set(uid, Date.now());
    return true;
  } catch (error) {
    if (mine === run && sorry(error, what) && error.kind === 'rejected') loadAsks(true); // có khi lời mời đó không còn nữa
    return false;
  } finally { busy.delete(uid); if (mine === run) paint(); }
}

async function accept(who) {
  if (!await handle(who.uid, 'đồng ý kết bạn', () => env.locket.acceptFriend(who.uid))) return;
  asks.welcome.unshift(who.uid);
  env.join(who);
  burst();
  toast(`Bạn và ${nameOf(who)} đã là bạn bè.`);
}
async function decline(who, sure = false) {
  sure ||= await ask({
    sticker: 'thungrac', around: ['may', 'sao', 'bong', 'tim'], title: `Xóa lời mời của ${nameOf(who)}?`, text: 'Sau này muốn kết bạn thì một trong hai bạn phải gửi lời mời lại.',
    actions: [['Xóa lời mời', true, 'primary'], ['Để đó', false]],
  });
  if (sure && await handle(who.uid, 'xóa lời mời này', () => env.locket.dropRequest(who.uid, 'incoming'))) toast('Đã xóa lời mời.');
}
/** Bấm vào một lời mời: xem ảnh to và tên đầy đủ rồi mới quyết. */
async function openAsk(who, at) {
  const mine = run, when = ago(at);
  const choice = await ask({
    face: face(who, 'face huge'), around: ['tim', 'sao', 'may', 'no'], title: nameOf(who), text: [tagOf(who), when && (/\d/.test(when) ? `mời bạn ${when} trước` : 'vừa mời bạn')].filter(Boolean).join(' · '), pair: true,
    actions: [['Đồng ý kết bạn', 'yes', 'primary'], ['Xóa lời mời', 'no', 'soft danger'], ['Để sau', '']],
  });
  if (mine !== run) return;
  if (choice === 'yes') accept(who);
  if (choice === 'no') decline(who, true);
}
async function takeBack(who) {
  if (await handle(who.uid, 'thu hồi lời mời này', () => env.locket.dropRequest(who.uid, 'outgoing'))) toast(`Đã thu hồi lời mời gửi ${nameOf(who)}.`);
}

/** Dọn hết lời mời đang chờ. Hỏng cái nào thì dừng ở đó, phần đã xóa vẫn tính. */
async function clearAll() {
  const rows = listed('incoming'), total = rows.length, mine = run;
  const looks = { sticker: 'thungrac', around: ['may', 'sao', 'bong', 'tim'] };
  const yes = await ask({ ...looks, title: `Xóa hết ${total} lời mời?`, text: 'Những người này sẽ không thành bạn bè của bạn. Xóa rồi thì không lấy lại được, ai muốn kết bạn phải gửi lại.', actions: [[`Xóa hết ${total}`, true, 'primary'], ['Để đó', false]] });
  if (!yes || mine !== run) return;
  let done = 0, stopped = false, trouble = null;
  const draw = () => modalState({ ...looks, tone: 'working', title: 'Đang dọn lời mời…', text: `${done}/${total}`, progress: done / total, cancel: () => { stopped = true; } });
  draw();
  const work = async () => {
    while (rows.length && !stopped && !trouble && mine === run) {
      const { uid } = rows.shift();
      try { await env.locket.dropRequest(uid, 'incoming'); } catch (error) { trouble ||= error; return; }
      if (mine !== run) return;
      asks.moved.set(uid, Date.now());
      done++;
      if (!stopped && !trouble) draw();
    }
  };
  await Promise.all([work(), work()]);
  if (mine !== run) return;
  $('modal').hidden = true;
  paint();
  if (!trouble) toast(stopped ? `Đã dừng, xóa được ${done} lời mời.` : `Đã xóa ${done} lời mời.`);
  else sorry(trouble, done ? `xóa tiếp (đã xóa ${done})` : 'xóa lời mời');
}

/* ---------- Thẻ của một người bạn ---------- */
async function openCard(who) {
  const name = nameOf(who), mine = run;
  const choice = await ask({
    face: face(who, 'face huge'), around: ['tim', 'sao', 'may', 'no'], title: name, text: tagOf(who) || 'Bạn bè trên Locket', grid: true,
    actions: [['Xem bài', 'feed', 'primary'], ['Nhắn tin', 'chat', 'primary'], ['Xóa bạn', 'part', 'soft danger'], ['Đóng', '']],
  });
  if (mine !== run) return;
  if (choice === 'feed') env.feed(who.uid);
  if (choice === 'chat') env.chat(who.uid);
  if (choice === 'part') part(who);
}
async function part(who) {
  const name = nameOf(who), mine = run, looks = { sticker: 'gau', around: ['mua', 'may', 'tim', 'sao'] };
  const yes = await ask({
    ...looks, title: `Xóa ${name} khỏi bạn bè?`, text: 'Hai bạn sẽ không thấy bài mới của nhau nữa. Muốn kết bạn lại thì phải gửi lời mời từ đầu.',
    actions: [['Xóa bạn', true, 'primary'], ['Giữ lại', false]],
  });
  if (!yes || mine !== run) return;
  modalState({ ...looks, tone: 'working', title: 'Đang xóa…', text: name });
  try {
    await env.locket.removeFriend(who.uid);
    if (mine !== run) return;
    env.part(who.uid);
    asks.welcome = asks.welcome.filter(uid => uid !== who.uid);
    toast(`Đã xóa ${name} khỏi bạn bè.`);
  } catch (error) { if (mine === run) sorry(error, 'xóa bạn'); } finally { if (mine === run) { $('modal').hidden = true; paint(); } }
}

/* ---------- Tìm và mời ---------- */
/** "ten", "@ten", "locket.cam/ten" thành { name }; "locket.camera/invites/ma" thành { token }. Không hiểu thì null. */
export function readInvite(text) {
  const value = text.trim(), token = /locket\.cam(?:era)?\/invites\/([\w-]{20,90})/i.exec(value)?.[1];
  if (token) return { token };
  const name = /locket\.cam\/@?([\w.-]*\w)/i.exec(value)?.[1] || value.replace(/^@+/, '');
  return /^[\w.-]{2,40}$/.test(name) ? { name } : null;
}
const addressOf = ({ name, token, who }) => (who?.username || name ? `https://locket.cam/${encodeURIComponent(who?.username || name)}` : `https://locket.camera/invites/${token}`);

/** Tên người dùng thành mã mời, hoặc null khi không có ai. App trên iPhone tự đọc trang của Locket; bản web không đọc được nên nhờ máy chủ. */
async function tokenOf(name) {
  let trouble = null, response = null, answer = {};
  if (!direct()) try { return await env.locket.inviteOf(name); } catch (error) { trouble = error; } // không được thì còn đường qua máy chủ
  const session = await env.locket.token();
  try {
    response = await fetch(`${site()}/api/find`, { method: 'POST', body: JSON.stringify({ name }), cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout?.(20_000), headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' } });
    answer = await response.json();
  } catch (_) { /* không tới được máy chủ */ }
  if (response?.ok && 'token' in answer) return answer.token;
  throw new Error([trouble?.message, answer.error].filter(Boolean).join(' ') || 'Không kết nối được. Kiểm tra mạng rồi thử lại.');
}

async function look() {
  const wanted = readInvite($('findInput').value), turn = ++seek, mine = run;
  $('findInput').blur();
  if (!wanted) { found = { state: 'odd' }; return paintFound(); }
  const now = found = { state: 'looking', ...wanted };
  paintFound();
  const current = () => mine === run && turn === seek;
  try {
    now.token ||= await tokenOf(now.name);
    const data = now.token && current() ? await env.locket.invited(now.token) : null;
    if (!current()) return;
    if (!data) { now.state = 'none'; return; }
    now.who = { uid: data.uid, ...profileOf(data), avatar: null };
    now.state = 'found';
    env.locket.image(now.who.picture).then(avatar => { now.who.avatar = avatar; if (current()) paintFound(); }).catch(() => {});
    if (Date.now() - asks.at > FRESH) loadAsks(true);
  } catch (error) {
    if (!current()) return;
    if (error.kind === 'auth') return env.expired();
    now.state = 'lost';
    now.error = error.message;
  } finally { if (current()) paintFound(); }
}

/** Người vừa tìm đang là gì của mình: 'me' | 'friend' | 'asked' (họ mời mình) | 'sent' (mình đã mời) | ''. */
function standing(uid) {
  if (uid === me()) return 'me';
  if (friend(uid)) return 'friend';
  return listed('incoming').some(row => row.uid === uid) ? 'asked' : listed('outgoing').some(row => row.uid === uid) ? 'sent' : '';
}
const shut = () => Date.now() - Number(read(SHUT) || 0) < RETRY;
async function invite() {
  const now = found, { who } = now, mine = run;
  if (now.busy) return;
  Object.assign(now, { busy: true, error: '' });
  paintFound();
  try {
    const state = await env.locket.addFriend(who.uid);
    if (mine !== run) return;
    if (state === 'friends') env.join(who); else { asks.moved.delete(who.uid); asks.outgoing = [{ uid: who.uid, at: new Date().toISOString() }, ...asks.outgoing]; }
    burst();
    toast(state === 'friends' ? `Bạn và ${nameOf(who)} đã là bạn bè.` : `Đã gửi lời mời tới ${nameOf(who)}.`);
  } catch (error) {
    if (mine !== run) return;
    if (error.kind === 'auth') return env.expired();
    if (error.kind === 'closed') write(SHUT, Date.now());
    else now.error = error.kind === 'network' ? error.message : `Locket chưa nhận lời mời${error.status ? ` (${error.status})` : ''}. Có thể một trong hai bạn đã đủ số bạn bè.`;
  } finally { now.busy = false; if (mine === run) paint(); }
}

/* ---------- Vẽ ---------- */
const kept = new Map();
/** Hàng nào không đổi thì giữ nguyên nút cũ: tên và ảnh về dồn dập mà vẽ lại hết thì đang bấm dở sẽ bị hụt, ảnh cũng nháy. */
function keep(key, sign, make) {
  const old = kept.get(key);
  if (old && old.sign.length === sign.length && old.sign.every((value, i) => value === sign[i])) return old.node;
  const node = make();
  kept.set(key, { sign, node });
  return node;
}
const looksOf = who => [who.name, who.username, who.avatar, who.loaded];
const empty = (sticker, title, text, ...more) => el('div', { className: 'empty' }, stickerImage(sticker), el('strong', { textContent: title }), el('p', { textContent: text }), ...more);
/** Ảnh, tên, thời gian (nếu có) nằm cạnh tên, và một dòng nhỏ bên dưới. */
const about = (who, name, note, when) => [face(who), el('span', {}, el('span', { className: 'line' }, el('strong', { textContent: name }), ...(when ? [el('time', { textContent: when })] : [])), ...(note ? [el('small', { textContent: note })] : []))];

function friendRow(row) {
  return keep(`ban ${row.uid}`, looksOf(row), () => {
    const name = row.name || (row.loaded ? 'Không đọc được tên' : 'Đang tải…');
    return el('div', { className: 'friend' },
      el('button', { type: 'button', className: 'who', onclick: () => openCard(row) }, ...about(row, name, tagOf(row))),
      tool('image', `Xem bài của ${name}`, () => env.feed(row.uid)), tool('chat', `Nhắn tin cho ${name}`, () => env.chat(row.uid)), tool('more', `Thêm về ${name}`, () => openCard(row)));
  });
}
function paintList() {
  const { friends, count, waiting, trouble } = env.account(), wanted = bare($('friendSearch').value.trim());
  const rows = friends.filter(row => !wanted || bare(`${nameOf(row)} ${row.username || ''}`).includes(wanted));
  $('friendSearch').hidden = friends.length < 6;
  $('friendsState').textContent = trouble || (waiting ? 'Đang tải danh sách bạn bè…' : wanted ? rows.length ? `${rows.length} người` : 'Không có ai tên như vậy.' : '');
  $('friendsState').hidden = !$('friendsState').textContent;
  arrange($('friendsList'), count === 0 && !trouble
    ? [keep('chua co ban', [], () => empty('meo', 'Chưa có bạn bè', 'Tìm bằng tên người dùng, hoặc gửi link kết bạn của bạn cho bạn bè.', button('Thêm bạn', () => choose('add'))))]
    : rows.map(friendRow));
}

/** Một lời mời. side như ở locket.requests(). */
function askRow(side, { uid, at }) {
  const who = person(uid), waiting = busy.has(uid), when = ago(at);
  return keep(`${side} ${uid}`, [...looksOf(who), waiting, when], () => {
    const text = about(who, who.name || 'Đang tải…', tagOf(who), when);
    return el('div', { className: `friend${waiting ? ' waiting' : ''}` }, ...(side === 'incoming' ? [
      el('button', { type: 'button', className: 'who', disabled: waiting, onclick: () => openAsk({ ...who }, at) }, ...text),
      el('button', { type: 'button', className: 'primary yes', textContent: 'Đồng ý', ariaLabel: `Đồng ý kết bạn với ${nameOf(who)}`, disabled: waiting, onclick: () => accept({ ...who }) }),
      Object.assign(tool('close', `Xóa lời mời của ${nameOf(who)}`, () => decline(who)), { disabled: waiting }),
    ] : [el('span', { className: 'who' }, ...text), button('Thu hồi', () => takeBack(who), { ariaLabel: `Thu hồi lời mời gửi ${nameOf(who)}`, disabled: waiting })]));
  });
}
function paintAsks() {
  const incoming = listed('incoming'), outgoing = listed('outgoing'), rest = Math.min(PAGE, incoming.length - asks.more);
  const title = (text, ...more) => keep(text, [], () => el('div', { className: 'ask-title' }, el('strong', { textContent: text }), ...more));
  const joined = asks.welcome.map(friend).filter(Boolean).map(who => keep(`moi ${who.uid}`, looksOf(who), () => el('div', { className: 'friend joined' }, el('span', { className: 'who' }, ...about(who, nameOf(who), 'Hai bạn đã là bạn bè')), button('Nhắn tin', () => env.chat(who.uid)))));
  const parts = [];
  if (asks.error && !asks.job) parts.push(keep('loi', [asks.error], () => el('div', { className: 'ask-error' }, el('p', { textContent: asks.error }), button('Thử lại', () => loadAsks()))));
  parts.push(...joined);
  if (incoming.length) parts.push(title(`Muốn kết bạn với bạn · ${incoming.length}`, ...(incoming.length >= CLEAR_FROM ? [button('Xóa hết', clearAll, { className: 'soft danger' })] : [])));
  parts.push(...incoming.slice(0, asks.more).map(row => askRow('incoming', row)));
  if (rest > 0) parts.push(keep('them', [rest], () => button(`Xem thêm ${rest} lời mời`, () => { asks.more += PAGE; paint(); }, { className: 'soft wide' })));
  if (outgoing.length) parts.push(title(`Bạn đã gửi · ${outgoing.length}`), ...outgoing.slice(0, 60).map(row => askRow('outgoing', row)));
  if (!parts.length) parts.push(asks.at ? keep('khong co', [], () => empty('tho', 'Chưa có lời mời nào', 'Có ai muốn kết bạn với bạn thì sẽ hiện ở đây.', button('Thêm bạn', () => choose('add')))) : keep('dang xem', [], () => el('p', { className: 'hint', textContent: 'Đang xem có lời mời nào không…' })));
  arrange($('askList'), parts);
}

function paintFound() {
  if (!visible('add')) return;
  const now = found, who = now?.who, state = who ? standing(who.uid) : '';
  $('findGo').disabled = now?.state === 'looking';
  arrange($('findResult'), [keep('tim', [now, now?.state, now?.busy, now?.error, state, shut(), who && busy.has(who.uid), ...(who ? looksOf(who) : [])], () => foundView(now, who, state))]);
}
function foundView(now, who, state) {
  const where = name => el('a', { className: 'soft', href: addressOf(now), target: '_blank', rel: 'noopener', textContent: name });
  const at = now?.name ? `@${now.name}` : 'link này', said = text => el('p', { textContent: text });
  if (!now) return empty('meo', 'Tìm bạn trên Locket', 'Gõ đúng tên người dùng của bạn ấy, hoặc dán link kết bạn mà bạn ấy gửi.');
  if (now.state === 'odd') return empty('tim', 'Tên này chưa đúng kiểu', 'Tên người dùng Locket viết liền, không dấu, ví dụ: minhanh.05. Dán cả link cũng được.');
  if (now.state === 'none') return empty('mua', `Không thấy ai với ${at}`, 'Tên phải đúng từng chữ. Bạn hỏi lại bạn ấy, hoặc xin link kết bạn cho chắc.', where('Xem thử trong Locket'));
  if (now.state === 'lost') return empty('mua', 'Chưa tìm được lúc này', now.error, where('Xem thử trong Locket'));
  if (now.state === 'looking') return el('div', { className: 'mate-card looking' }, el('span', { className: 'face huge' }), el('strong', { textContent: `Đang tìm ${at}…` }));
  const waiting = busy.has(who.uid), wide = (text, onclick) => el('button', { type: 'button', className: 'primary', textContent: text, disabled: Boolean(now.busy) || waiting, onclick });
  const next = {
    me: () => [said('Đây là bạn mà. Gửi link bên dưới cho bạn bè để họ thêm bạn nhé.')],
    friend: () => [el('span', { className: 'chip-line', textContent: 'Hai bạn đã là bạn bè' }), el('div', { className: 'mate-row' }, button('Xem bài', () => env.feed(who.uid)), button('Nhắn tin', () => env.chat(who.uid)))],
    asked: () => [said('Bạn ấy đã mời bạn và đang chờ.'), wide(waiting ? 'Đang đồng ý…' : 'Đồng ý kết bạn', () => accept({ ...who }))],
    sent: () => [el('span', { className: 'chip-line', textContent: 'Đã gửi lời mời' }), said('Bạn ấy đồng ý là thành bạn bè.'), button('Thu hồi lời mời', () => takeBack(who), { disabled: waiting })],
    '': () => (shut()
      ? [said('Locket chỉ nhận lời mời gửi từ app Locket. Bấm nút dưới là tới trang của bạn ấy, rồi bấm thêm bạn ở đó.'), Object.assign(where('Mở Locket để kết bạn'), { className: 'primary' })]
      : [wide(now.busy ? 'Đang gửi…' : 'Gửi lời mời kết bạn', invite), ...(now.error ? [el('p', { className: 'error', textContent: now.error }), where('Thử trong Locket')] : [])]),
  }[state];
  const tag = who.username || now.name;
  return el('div', { className: 'mate-card' }, ...['tim', 'sao', 'may'].map(stickerImage), face(who, 'face huge'), el('strong', { textContent: nameOf(who) }), ...(tag ? [el('small', { textContent: `@${tag}` })] : []), ...next());
}

/** Số trên nút Bạn bè ở màn chụp, trong Menu, và trên các thẻ. */
function paintTally() {
  const fresh = news(), all = listed('incoming').length;
  for (const id of ['friendsBadge', 'friendsMenuBadge']) { $(id).textContent = fresh > 99 ? '99+' : fresh; $(id).hidden = !fresh; }
  $('askTally').textContent = all > 99 ? '99+' : all;
  $('askTally').hidden = !all;
}
function paint() {
  if (visible('asks')) markSeen();
  paintTally();
  if (!visible()) return;
  $('friendTotal').textContent = env.account().count || '';
  if (tab === 'list') paintList();
  if (tab === 'asks') paintAsks();
  if (tab === 'add') { paintOwn(); paintFound(); }
}
function paintOwn() {
  const { username } = env.account();
  $('ownLink').hidden = !username;
  $('ownAddress').textContent = `locket.cam/${username}`;
  $('ownShare').hidden = typeof navigator.share !== 'function';
}

function choose(next) {
  tab = next;
  for (const node of $('friendTabs').children) node.setAttribute('aria-selected', String(node.dataset.mates === next));
  for (const node of document.querySelectorAll('[data-mates-panel]')) { node.hidden = node.dataset.matesPanel !== next; node.scrollTop = 0; }
  if (next !== 'list' && !asks.job && Date.now() - asks.at > FRESH) loadAsks();
  paint();
}
/** Mở màn Bạn bè. Có lời mời chưa xem thì mở thẳng thẻ Lời mời. */
export function openFriends() {
  Object.assign(asks, { welcome: [], more: PAGE });
  kept.clear();
  $('friendSearch').value = '';
  openSheet('friendsSheet');
  choose(news() ? 'asks' : 'list');
  if (!asks.job && Date.now() - asks.at > FRESH) loadAsks(true);
}
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetFriends() {
  run++;
  seek++;
  asks = blank();
  found = null;
  busy.clear();
  kept.clear();
  $('findInput').value = $('friendSearch').value = '';
  for (const id of ['friendsList', 'askList', 'findResult']) $(id).replaceChildren();
  paintTally();
}

export function initFriends(handlers) {
  env = handlers;
  watchPeople(() => { drawing ||= requestAnimationFrame(() => { drawing = 0; paint(); }); });
  $('friendTabs').onclick = event => { const next = event.target.closest('[data-mates]')?.dataset.mates; if (next) choose(next); };
  $('friendSearch').oninput = paintList;
  $('findForm').onsubmit = event => { event.preventDefault(); look(); };
  $('findInput').oninput = () => { // dấu @ có sẵn ở đầu ô rồi, và dán link thì không cần
    const { value } = $('findInput');
    if (/^\s*@/.test(value)) $('findInput').value = value.replace(/^[\s@]+/, '');
    $('findForm').classList.toggle('link', /[/:]/.test(value));
  };
  const mine = () => `https://locket.cam/${env.account().username}`;
  $('ownCopy').onclick = async () => { try { await navigator.clipboard.writeText(mine()); toast('Đã chép link kết bạn.'); } catch (_) { toast(mine()); } };
  $('ownShare').onclick = () => navigator.share({ url: mine() }).catch(error => { if (error.name !== 'AbortError') $('ownCopy').click(); }); // AbortError: người dùng tự đóng bảng chia sẻ
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !env.locket.loggedIn) return;
    if (visible('add') && found?.state === 'found') asks.at = 0; // vừa sang Locket bấm thêm bạn rồi quay lại
    if (Date.now() - asks.tried > (asks.at ? NEWS_EVERY : 1500)) loadAsks(true);
  });
}
