// Chọn bài, chọn đoạn lời, canh nhịp. Kết quả là music.clip và music.options cho trình chỉnh sửa.
import { $, el, openSheet, closeSheets, toast, stickerImage, wait } from './ui.js';
import { searchSongs, loadSong, readLyrics, farthest, clipSeconds, makeClip, LONGEST } from './lyrics.js';
import { TEXTS, DISCS } from './player.js';

const RECENT = 'music.recent', OPTIONS = 'music.options';
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (_) { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* hết chỗ thì thôi */ } };

export const minutes = seconds => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
const svg = name => { const box = el('span', { className: 'svg' }); box.innerHTML = `<svg><use href="#i-${name}"/></svg>`; return box; };

const wanted = load(OPTIONS, {});
export const music = {
  clip: null,
  options: {
    text: TEXTS.some(([id]) => id === wanted.text) ? wanted.text : 'fade',
    disc: DISCS.some(([id]) => id === wanted.disc) ? wanted.disc : 'vinyl',
    title: wanted.title !== false,
  },
  reset() { music.clip = null; song = null; },
};

let song = null;            // bài đang mở, kèm lời
let first = -1, last = -1;  // đoạn đang chọn
let changed = () => {};
let request = null;         // lượt tìm hoặc tải đang chạy

/* ---------- Thẻ trong tab Nhạc ---------- */
export function paintMusic(allowed) {
  const clip = allowed ? music.clip : null;
  $('musicOpen').hidden = Boolean(clip) || !allowed;
  $('musicOff').hidden = allowed;
  $('musicChosen').hidden = !clip;
  if (!clip) return;
  $('musicTitle').textContent = clip.title || 'Lời của bạn';
  $('musicInfo').textContent = [clip.artist, `${clip.count} câu`, minutes(clip.seconds)].filter(Boolean).join(' · ');
  $('musicRetime').hidden = !song?.own;
  for (const [box, key] of [['musicTexts', 'text'], ['musicDiscs', 'disc']])
    for (const button of $(box).children) button.setAttribute('aria-pressed', String(button.dataset.value === music.options[key]));
  $('musicName').setAttribute('aria-pressed', String(music.options.title));
}

const setOption = (key, value) => { music.options[key] = value; save(OPTIONS, music.options); changed(); };
const chips = (list, key) => list.map(([value, label]) => {
  const button = el('button', { type: 'button', textContent: label, onclick: () => setOption(key, value) });
  button.dataset.value = value;
  return button;
});

/* ---------- Các bước trong bảng chọn ---------- */
const STEPS = ['musicSearchStep', 'musicLinesStep', 'musicPasteStep', 'musicTapStep'];
function step(id) {
  stopTapping();
  for (const name of STEPS) $(name).hidden = name !== id;
  $('musicSheet').scrollTop = 0;
}
const stopRequest = () => { request?.abort(); request = null; };

export function openMusic() {
  step('musicSearchStep');
  openSheet('musicSheet');
  if (!$('musicQuery').value.trim()) paintRecent();
}

const recent = () => { const rows = load(RECENT, []); return Array.isArray(rows) ? rows : []; };
function remember(entry) {
  const { id, title, artist, duration, synced, own, lines } = entry;
  save(RECENT, [{ id, title, artist, duration, synced, ...(own && { own, lines }) }, ...recent().filter(row => row.id !== id)].slice(0, 12));
}

function state(text, sticker = '', retry = null) {
  $('musicState').hidden = !text;
  $('musicState').replaceChildren(...(text ? [sticker && stickerImage(sticker), el('p', { textContent: text }), retry && el('button', { type: 'button', className: 'soft', textContent: 'Thử lại', onclick: retry })].filter(Boolean) : []));
}

function songRow(row) {
  return el('button', { type: 'button', className: 'song', onclick: event => pick(row, event.currentTarget) },
    el('span', { className: 'song-disc' }),
    el('span', { className: 'song-text' }, el('strong', { textContent: row.title }), el('small', { textContent: [row.artist, row.duration && minutes(row.duration)].filter(Boolean).join(' · ') })),
    el('span', { className: `song-tag ${row.synced ? 'good' : ''}`, textContent: row.own ? 'Của bạn' : row.synced ? 'Có nhịp' : 'Tự canh' }));
}
function paintRecent() {
  const rows = recent();
  $('musicListTitle').hidden = !rows.length;
  $('musicListTitle').textContent = 'Dùng gần đây';
  $('musicList').replaceChildren(...rows.map(songRow));
  state(rows.length ? '' : 'Gõ tên bài hát hoặc ca sĩ để tìm lời nhé 🎵', 'meo');
}

let typing;
async function search(text) {
  stopRequest();
  const mine = request = new AbortController();
  $('musicListTitle').hidden = true;
  $('musicList').replaceChildren();
  state('Đang tìm…', 'tenlua');
  try {
    const rows = await searchSongs(text, mine.signal);
    if (mine !== request) return;
    state(rows.length ? '' : 'Không thấy bài này. Thử gõ ngắn hơn, hoặc dán lời của bạn ở nút phía trên.', 'mua');
    $('musicListTitle').hidden = !rows.length;
    $('musicListTitle').textContent = `${rows.length} bài`;
    $('musicList').replaceChildren(...rows.map(songRow));
  } catch (error) {
    if (mine === request) state(error.message, 'mua', () => search(text));
  }
}

async function pick(row, button) {
  stopRequest();
  const mine = request = new AbortController();
  button.classList.add('loading');
  try {
    const found = await loadSong(row, mine.signal);
    if (mine !== request) return;
    song = found;
    openLines(true);
  } catch (error) {
    if (mine === request) toast(error.message);
  } finally { button.classList.remove('loading'); }
}

/* ---------- Chọn câu đầu, câu cuối ---------- */
const timed = () => song.lines[0].time !== null;

function openLines(fresh) {
  if (fresh) first = last = -1;
  $('linesTitle').textContent = song.title || 'Lời của bạn';
  $('linesArtist').textContent = song.artist;
  $('lineList').replaceChildren(...song.lines.map((line, i) => el('button', { type: 'button', className: 'lyric', onclick: () => tapLine(i) },
    el('time', { textContent: timed() ? minutes(line.time) : i + 1 }), el('span', { textContent: line.text }), el('em'))));
  paintLines();
  step('musicLinesStep');
  if (first >= 0) $('lineList').children[first].scrollIntoView({ block: 'center' });
}

function tapLine(i) {
  if (first < 0 || last > first || i < first) first = last = i;     // bắt đầu chọn lại
  else if (i === first) first = last = -1;
  else {
    last = i;
    if (timed() && farthest(song.lines, first) < i) { last = farthest(song.lines, first); toast(`Tối đa ${LONGEST} giây, mình dừng ở câu xa nhất được.`); }
  }
  paintLines();
}

function paintLines() {
  const limit = first >= 0 && timed() ? farthest(song.lines, first) : Infinity;
  [...$('lineList').children].forEach((row, i) => {
    row.classList.toggle('on', i >= first && i <= last && first >= 0);
    row.classList.toggle('far', first >= 0 && i > limit);
    row.lastElementChild.textContent = first < 0 ? '' : i === first && i === last ? 'Chọn' : i === first ? 'Đầu' : i === last ? 'Cuối' : '';
  });
  const chosen = first >= 0;
  $('linesHint').textContent = !chosen ? 'Chạm vào câu đầu của đoạn bạn thích.' : first === last ? 'Giờ chạm vào câu cuối.' : 'Chạm câu khác nếu muốn chọn lại.';
  $('linesCount').textContent = chosen ? `${last - first + 1} câu` : 'Chưa chọn';
  $('linesTime').textContent = chosen ? (timed() ? minutes(clipSeconds(song.lines, first, last)) : 'Chưa có nhịp') : `Tối đa ${LONGEST} giây`;
  $('linesMax').disabled = !chosen;
  $('linesUse').disabled = !chosen;
  $('linesUse').textContent = !song || timed() ? 'Dùng đoạn này' : 'Canh nhịp';
}

function use(lines, from, to) {
  music.clip = makeClip(song, lines, from, to);
  remember(song);
  closeSheets();
  changed();
}

/* ---------- Tự canh nhịp: chạm khi mỗi câu bắt đầu ---------- */
let tap = null;
function stopTapping() { cancelAnimationFrame(tap?.frame); tap = null; }

function openTapping() {
  step('musicTapStep');
  tap = { lines: song.lines.slice(first, last + 1), times: [], from: 0, frame: 0 };
  $('tapClock').textContent = '0:00';
  paintTap();
}
function paintTap() {
  const at = tap.times.length;                       // số câu đã bắt đầu
  $('tapNow').textContent = at ? tap.lines[at - 1].text : 'Mở bài hát lên, tới câu đầu tiên thì chạm nút bên dưới.';
  $('tapNow').classList.toggle('ready', !at);
  $('tapNext').textContent = at < tap.lines.length ? `${at ? 'Tiếp theo' : 'Câu đầu'}: ${tap.lines[at].text}` : 'Đây là câu cuối. Chạm khi hát xong.';
  $('tapGo').textContent = !at ? 'Bắt đầu' : at < tap.lines.length ? 'Câu tiếp theo' : 'Hát xong';
  $('tapDots').textContent = `${at}/${tap.lines.length} câu`;
  $('tapEven').hidden = at > 0;
}
function finishTapping(end) {
  const { times } = tap;
  const lines = song.lines.map(line => ({ ...line, time: null, end: null }));
  times.forEach((time, i) => { lines[first + i] = { ...lines[first + i], time, end: times[i + 1] ?? end }; });
  const until = first + times.length - 1;
  stopTapping();
  use(lines, first, until);
}
function tapNow() {
  const now = performance.now() / 1000;
  if (!tap.times.length) {
    tap.from = now;
    const tick = () => {
      if (!tap) return;
      const passed = performance.now() / 1000 - tap.from;
      $('tapClock').textContent = minutes(Math.floor(passed));
      if (passed >= LONGEST) { toast(`Đủ ${LONGEST} giây rồi, mình dừng ở đây.`); return finishTapping(LONGEST); }
      tap.frame = requestAnimationFrame(tick);
    };
    tap.frame = requestAnimationFrame(tick);
  } else if (tap.times.length === tap.lines.length) return finishTapping(Math.max(now - tap.from, tap.times.at(-1) + 0.4));
  tap.times.push(now - tap.from);
  navigator.vibrate?.(8);
  paintTap();
}

/* ---------- Khởi tạo ---------- */
export function initMusic(onChange) {
  changed = onChange;
  $('musicTexts').append(...chips(TEXTS, 'text'));
  $('musicDiscs').append(...chips(DISCS, 'disc'));
  $('musicName').onclick = () => setOption('title', !music.options.title);
  $('musicOpen').onclick = $('musicChange').onclick = openMusic;
  $('musicRange').onclick = () => { openSheet('musicSheet'); openLines(false); };
  $('musicRetime').onclick = () => { openSheet('musicSheet'); openTapping(); };
  $('musicRemove').onclick = () => { music.reset(); changed(); };

  $('musicQuery').oninput = () => {
    clearTimeout(typing);
    const text = $('musicQuery').value.trim();
    if (text.length < 2) { stopRequest(); return paintRecent(); }
    typing = setTimeout(() => search(text), 500);
  };
  $('musicForm').onsubmit = event => {
    event.preventDefault();
    clearTimeout(typing);
    $('musicQuery').blur();
    const text = $('musicQuery').value.trim();
    if (text) search(text);
  };
  $('musicPaste').onclick = () => { stopRequest(); step('musicPasteStep'); };
  for (const id of ['linesBack', 'pasteBack']) $(id).onclick = openMusic;
  $('tapBack').onclick = () => openLines(false);

  $('linesMax').onclick = () => {
    last = timed() ? farthest(song.lines, first) : song.lines.length - 1;
    paintLines();
  };
  $('linesUse').onclick = () => (timed() ? use(song.lines, first, last) : openTapping());

  $('pasteUse').onclick = async () => {
    const lines = readLyrics($('pasteText').value).slice(0, 300);
    if (!lines.length) return toast('Hãy dán lời vào ô bên trên trước nhé.');
    $('pasteText').blur();
    song = { id: `own-${Date.now()}`, title: $('pasteTitle').value.trim(), artist: $('pasteArtist').value.trim(), duration: 0, synced: lines[0].time !== null, own: lines[0].time === null, lines };
    await wait(60);
    openLines(true);
  };

  $('tapGo').onclick = tapNow;
  $('tapAgain').onclick = openTapping;
  $('tapEven').onclick = () => {
    const count = Math.min(tap.lines.length, Math.floor(LONGEST / 3));
    if (count < tap.lines.length) toast(`Tối đa ${LONGEST} giây, mình lấy ${count} câu đầu.`);
    tap.times = Array.from({ length: count }, (_, i) => i * 3);
    finishTapping(count * 3);
  };
}
