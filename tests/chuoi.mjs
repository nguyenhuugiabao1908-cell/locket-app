// Kiểm tra cách tính chuỗi ngày trong www/js/streak.js bằng cách đối chiếu với cách đếm thẳng từng tin.
// Chạy:  node tests/chuoi.mjs        (tự chạy lại với vài múi giờ, kể cả nơi có đổi giờ mùa hè)
import { execFileSync } from 'node:child_process';
if (!process.env.MUI_GIO) {
  for (const zone of ['Asia/Ho_Chi_Minh', 'America/New_York', 'Pacific/Auckland', 'America/Sao_Paulo', 'UTC']) {
    try { process.stdout.write(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, TZ: zone, MUI_GIO: zone }, stdio: ['ignore', 'pipe', 'ignore'] })); } catch (error) { process.stdout.write(error.stdout || String(error)); process.exit(1); }
  }
  process.exit(0);
}
globalThis.document = { addEventListener() {}, getElementById: () => null, createElement: () => ({}) };
const { MARKS, absorb, bestOf, blankBook, dayNumber, rankOf, streakOf, totalOf } = await import('../www/js/streak.js');
let good = 0;
const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.log('FAIL', process.env.MUI_GIO, what, JSON.stringify(a), JSON.stringify(b)); process.exit(1); } good++; };
let seed = 7;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = n => Math.floor(random() * n);

// Ngày: đi từng ngày qua hai năm, mỗi ngày hơn ngày trước đúng 1; sát hai bên nửa đêm thì khác ngày.
for (let i = 0; i < 800; i++) {
  const noon = new Date(2025, 0, 1 + i, 12), start = new Date(2025, 0, 1 + i), end = new Date(2025, 0, 2 + i) - 1;
  if (dayNumber(noon) !== dayNumber(new Date(2025, 0, i, 12)) + 1 || dayNumber(start) !== dayNumber(noon) || dayNumber(end) !== dayNumber(noon)) same(i, 'liền nhau', 'ngày');
}
good++;
/** Đếm thẳng, không nhớ gì. */
function plainly(all, today) {
  const days = new Map();
  for (const m of all) { const d = new Date(m.at), key = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); (days.get(key) || days.set(key, new Set()).get(key)).add(m.mine); }
  const full = key => days.get(key)?.size === 2;
  let count = 0, best = 0, length = 0;
  for (let key = full(today) ? today : today - 1; full(key); key--) count++;
  for (let key = today - 400; key <= today; key++) { length = full(key) ? length + 1 : 0; best = Math.max(best, length); }
  return { count, lit: full(today), best, mine: all.filter(m => m.mine).length, all: all.length };
}
const measure = (book, today) => { const s = streakOf(book, today), t = totalOf(book); return { count: s.count, lit: s.lit, best: bestOf(book).count, mine: t.mine, all: t.all }; };

for (let round = 0; round < 250; round++) {
  let all = [], id = 0, clock = new Date(2026, 1 + pick(8), 1 + pick(28), pick(24)).getTime();
  const book = blankBook(), chatty = 1 + pick(12), size = 20 + pick(60);
  const newest = () => all.toSorted((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
  const sync = () => { // đọc từng trang tới khi trùm lên mọi tin sổ còn nhớ, như scan()
    const list = newest(), last = book.recent.at(-1)?.[1] ?? -Infinity;
    let end = size;
    while (end < list.length && list[end - 1].at >= last) end += size;
    absorb(book, list.slice(0, end), end >= list.length);
  };
  for (let step = 0; step < 120; step++) {
    const what = random();
    if (what < 0.62) for (let i = pick(chatty * 3); i >= 0; i--) { clock += pick(4e6); all.push({ id: `t${id++}`, at: clock, mine: random() < 0.5 }); }
    else if (what < 0.7) for (let i = pick(6); i >= 0; i--) all.push({ id: `t${id++}`, at: clock, mine: random() < 0.5 }); // nhiều tin cùng một thời điểm
    else if (what < 0.78) clock += pick(3) * 864e5; // im lặng vài ngày
    else if (what < 0.9 && all.length) { const near = newest().slice(0, 15), gone = near[pick(near.length)].id; sync(); all = all.filter(m => m.id !== gone); } // thu hồi tin gần đây
    else if (what < 0.95 && all.length) all.push({ id: `t${id++}`, at: newest()[0].at - 1 - pick(5000), mine: random() < 0.5 }); // tới muộn, giờ sớm hơn tin cuối
    if (random() < 0.7) sync();
    if (step % 10 === 9) { sync(); sync(); const today = dayNumber(clock); same(measure(book, today), plainly(all, today), `lượt ${round} bước ${step}`); }
  }
}
// Mốc
same(MARKS.map(m => [rankOf(m - 1), rankOf(m)]), MARKS.map((_, i) => [i - 1, i]), 'mốc');
// Chuỗi qua nửa đêm
{ const at = (d, h, mine) => ({ id: `${d}-${h}-${mine}`, at: new Date(2026, 11, d, h).getTime(), mine }), book = blankBook(), rows = []; for (let d = 1; d <= 20; d++) rows.unshift(at(d, 9, true), at(d, 8, false)); absorb(book, rows, true);
  const day = d => dayNumber(new Date(2026, 11, d)), view = d => { const s = streakOf(book, day(d)); return [s.count, s.lit]; }; same([view(20), view(21), view(22), view(40)], [[20, true], [20, false], [0, false], [0, false]], 'đứt chuỗi'); same(streakOf(book, day(21)).from, day(1), 'ngày bắt đầu'); }
console.log(`PASS cách tính chuỗi, ${good} phép so, múi giờ ${process.env.MUI_GIO}`);
