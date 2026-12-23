const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const OUTCOMES = { confirmed: ['Đã đăng', 'good'], rejected: ['Locket từ chối', 'bad'], unknown: ['Chưa chắc', 'unsure'] };
const when = at => new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const ago = at => { const m = Math.floor((Date.now() - at) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
let filter = '', oldest = 0, lock = { locked: false, message: '' };

async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api/admin/${path}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch (_) { throw new Error('Mất kết nối. Kiểm tra mạng rồi thử lại.'); }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) { show(false); throw new Error(''); }
  if (!response.ok) throw new Error(data.error || 'Máy chủ gặp lỗi.');
  return data;
}
const say = text => { $('notice').textContent = text; };
const run = action => async event => { event?.preventDefault?.(); say(''); try { await action(event); } catch (error) { say(error.message); } };
function show(inside) { $('login').hidden = inside; $('board').hidden = $('logout').hidden = !inside; if (!inside) $('password').focus(); }

function ask(title, text, yes, picture = 'thungrac') {
  return new Promise(resolve => {
    $('askPicture').src = `../img/nd/${picture}.webp`;
    $('askTitle').textContent = title; $('askText').textContent = text; $('askYes').textContent = yes;
    const done = value => () => { $('ask').close(); resolve(value); };
    $('askYes').onclick = done(true); $('askNo').onclick = done(false); $('ask').oncancel = () => resolve(false);
    $('ask').showModal();
  });
}

const nameOf = row => row.name || row.email || 'Không rõ tên';
function paintLock() {
  $('lockCard').classList.toggle('on', lock.locked);
  $('lockTitle').textContent = lock.locked ? 'Trang đang khóa' : 'Trang đang mở';
  $('lockText').textContent = lock.locked ? 'Không ai đăng nhập hay đăng bài được.' : 'Ai có link đều dùng được.';
  $('lockMessage').hidden = lock.locked;
  $('lockButton').textContent = lock.locked ? 'Mở lại' : 'Khóa trang';
}

async function block(person) {
  const name = person.uid ? nameOf(person) : person.email;
  if (!await ask(`Chặn ${name}?`, 'Họ sẽ bị đăng xuất khỏi web và không đăng nhập lại được. Bạn bỏ chặn lúc nào cũng được.', 'Chặn', 'mua')) return false;
  paint(await api('block', person.uid ? { uid: person.uid } : { email: person.email }));
  return true;
}
function paintBlocked(list) {
  $('blocked').replaceChildren(...list.map(row => el('div', { className: 'person' }, el('span', { className: 'face shut', textContent: Array.from(row.name || row.label || '?')[0].toUpperCase() }),
    el('span', { className: 'grow' }, el('strong', { textContent: row.name || row.label || 'Không rõ tên' }), el('small', { textContent: [row.name && row.label, `chặn ${ago(row.at)}`].filter(Boolean).join(' · ') })),
    el('button', { type: 'button', className: 'quiet', textContent: 'Bỏ chặn', onclick: run(async () => { paint(await api('unblock', { id: row.id })); }) }))));
}

async function overview() { paint(await api('overview')); }
function paint(data) {
  show(true);
  lock = data.lock;
  paintLock();
  $('numPeople').textContent = data.people.length; $('numToday').textContent = data.today; $('numAll').textContent = data.total;
  paintBlocked(data.blocked);
  $('people').replaceChildren(...(data.people.length ? data.people.map(person => el('div', { className: 'person' }, el('button', { type: 'button', className: 'open', onclick: run(() => posts(person)) },
    el('span', { className: `face${person.blocked ? ' shut' : ''}`, textContent: Array.from(nameOf(person))[0].toUpperCase() }),
    el('span', { className: 'grow' }, el('strong', { textContent: nameOf(person) }), el('small', { textContent: [person.name && person.email, `lần cuối ${ago(person.last)}`].filter(Boolean).join(' · ') })),
    el('b', { textContent: person.posts })), person.blocked ? el('em', { className: 'bad', textContent: 'Đã chặn' }) : el('button', { type: 'button', className: 'quiet', textContent: 'Chặn', onclick: run(() => block(person)) })))
    : [el('p', { className: 'hint', textContent: 'Chưa ai đăng qua trang này.' })]));
}

async function posts(person = null, more = false) {
  if (!more) { filter = person?.uid || ''; oldest = 0; $('posts').replaceChildren(); $('postsTitle').textContent = person ? `Bài của ${nameOf(person)}` : 'Lượt đăng gần đây'; $('postsAll').hidden = !person; if (person) $('postsTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  const data = await api(`posts?before=${oldest}&uid=${encodeURIComponent(filter)}`);
  for (const row of data.rows) {
    const [label, tone] = OUTCOMES[row.outcome] || OUTCOMES.unknown;
    $('posts').append(el('div', { className: 'post' }, el('img', { src: `../img/nd/${row.media === 'video' ? 'phim' : 'mayanh'}.webp`, alt: row.media === 'video' ? 'Video' : 'Ảnh' }),
      el('span', { className: 'grow' }, el('strong', { textContent: nameOf(row) }), el('small', { textContent: `${row.media === 'video' ? 'Video' : 'Ảnh'} · ${{ self: 'chỉ mình họ', some: 'vài bạn được chọn' }[row.target] || 'tất cả bạn bè'}` })),
      el('span', { className: 'side' }, el('small', { textContent: when(row.at) }), el('em', { className: tone, textContent: label }))));
    oldest = row.id;
  }
  if (!$('posts').childElementCount) $('posts').append(el('p', { className: 'hint', textContent: 'Chưa có lượt nào.' }));
  $('more').hidden = !data.more;
}
const reload = async () => { await overview(); await posts(); };

$('login').onsubmit = run(async () => { await api('login', { password: $('password').value }); $('password').value = ''; await reload(); });
$('logout').onclick = run(async () => { await api('logout', {}); show(false); });
$('postsAll').onclick = run(() => posts());
$('more').onclick = run(() => posts(null, true));
$('lockButton').onclick = run(async () => {
  if (!lock.locked && !await ask('Khóa trang?', 'Mọi người đang mở trang sẽ bị chặn trong vòng 2 phút. Bạn mở lại lúc nào cũng được.', 'Khóa trang')) return;
  lock = await api('lock', { locked: !lock.locked, message: $('lockMessage').value.trim() });
  paintLock();
});
$('blockForm').onsubmit = run(async () => { if (await block({ email: $('blockEmail').value.trim() })) $('blockEmail').value = ''; });
$('clear').onclick = run(async () => { if (await ask('Xóa toàn bộ nhật ký?', 'Danh sách người đăng và các lượt đăng sẽ mất hẳn. Bài trên Locket không bị ảnh hưởng.', 'Xóa hết')) { await api('clear', {}); await reload(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('board').hidden) run(overview)(); });
run(reload)();
