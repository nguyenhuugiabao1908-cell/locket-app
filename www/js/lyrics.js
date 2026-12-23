// Lời nhạc có mốc thời gian, lấy từ LRCLIB (kho mở, không cần tài khoản). App không chứa sẵn lời bài nào.
const HOST = 'https://lrclib.net/api';
export const LONGEST = 60;   // giây, độ dài tối đa của một đoạn
const SHORTEST = 3;
const HOLD = 12;             // câu đứng yên lâu hơn mức này thì ẩn sớm, phần còn lại là nhạc dạo

async function get(path, signal) {
  for (let attempt = 0; ; attempt++) {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 15000);
    const stop = () => timeout.abort();
    signal?.addEventListener('abort', stop);
    let response;
    try { response = await fetch(HOST + path, { signal: timeout.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error('Chưa kết nối được kho lời nhạc. Kiểm tra mạng rồi thử lại.');
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
    if (response.ok) return response.json();
    if (response.status === 404) return null;
    if ((response.status === 503 || response.status === 429) && attempt < 2) { await new Promise(done => setTimeout(done, 1200 * (attempt + 1))); continue; }
    throw new Error('Kho lời nhạc đang bận. Thử lại sau ít phút nhé.');
  }
}

const songOf = row => ({
  id: row.id, title: row.trackName || row.name || 'Không rõ tên', artist: row.artistName || '', duration: Number(row.duration) || 0,
  synced: row.hasSyncedLyrics ?? Boolean(row.syncedLyrics), plain: row.hasPlainLyrics ?? Boolean(row.plainLyrics),
});
const full = new Map(); // bài đã có đủ lời, khỏi tải lại

/** Tìm bài. Bài có mốc thời gian đứng trước, bỏ bản trùng. */
export async function searchSongs(text, signal) {
  const query = `q=${encodeURIComponent(text)}`;
  let rows = await get(`/v2/search?${query}`, signal);
  if (!Array.isArray(rows)) {
    rows = await get(`/search?${query}`, signal) || [];
    for (const row of rows) full.set(row.id, row);
  }
  const seen = new Set();
  return rows.filter(row => !row.instrumental).map(songOf).filter(song => song.synced || song.plain)
    .sort((a, b) => b.synced - a.synced)
    .filter(song => { const key = `${song.title}|${song.artist}`.toLowerCase(); return !seen.has(key) && seen.add(key); });
}

/** Tải lời của một bài: { ...song, lines: [{ time, end, text }] }; time là null khi bài chưa có mốc. */
export async function loadSong(song, signal) {
  if (song.lines) return song;
  const row = full.get(song.id) || await get(`/get/${song.id}`, signal);
  if (!row) throw new Error('Bài này không còn trong kho lời nhạc.');
  full.set(song.id, row);
  const lines = readLyrics(row.syncedLyrics || row.plainLyrics || '', Number(row.duration) || song.duration);
  if (!lines.length) throw new Error('Bài này chưa có lời.');
  return { ...song, lines, synced: lines[0].time !== null };
}

const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/** Đọc lời dạng LRC hoặc chữ thường. */
export function readLyrics(source, duration = 0) {
  const offset = Number(source.match(/\[offset:\s*([+-]?\d+)\s*\]/i)?.[1] || 0) / 1000;
  const entries = [], plain = [];
  for (const raw of source.split(/\r?\n/)) {
    const times = [...raw.matchAll(STAMP)].map(([, m, s, f = '0']) => m * 60 + +s + f / 10 ** f.length);
    const text = raw.replace(STAMP, '').replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').replace(/^\[[a-z#]+:.*\]$/i, '').replace(/\s+/g, ' ').trim();
    for (const time of times) entries.push({ time: Math.max(0, time - offset), text });
    if (!times.length && text) plain.push(text);
  }
  if (!entries.length) return plain.map(text => ({ time: null, end: null, text }));
  entries.sort((a, b) => a.time - b.time);
  // Hai câu cùng mốc (thường là lời gốc và lời dịch) được gộp làm một.
  const merged = [];
  for (const entry of entries) {
    const last = merged.at(-1);
    if (last && entry.time - last.time < 0.05) last.text = [last.text, entry.text].filter(Boolean).join('\n');
    else merged.push({ ...entry });
  }
  return merged.map((entry, i) => ({ ...entry, end: merged[i + 1]?.time ?? Math.max(entry.time + 2, Math.min(entry.time + 6, duration || Infinity)) })).filter(entry => entry.text);
}

/** Câu cuối xa nhất còn nằm trong giới hạn độ dài. */
export function farthest(lines, first) {
  let last = first;
  while (last + 1 < lines.length && lines[last + 1].end - lines[first].time <= LONGEST) last++;
  return last;
}

export const clipSeconds = (lines, first, last) => Math.min(LONGEST, Math.max(SHORTEST, lines[last].end - lines[first].time));

/** Cắt đoạn [first, last] thành các câu tính từ giây 0; quãng nghỉ dài thành nốt nhạc. */
export function makeClip(song, lines, first, last) {
  const zero = lines[first].time, seconds = clipSeconds(lines, first, last);
  const cues = [];
  const rest = (start, end) => { if (end - start >= 1.6) cues.push({ start, end, text: '♪ ♫ ♪', rest: true }); };
  for (let i = first; i <= last; i++) {
    const start = lines[i].time - zero;
    const next = i < last ? lines[i + 1].time - zero : seconds;
    const sung = Math.min(next, i < last ? lines[i].end - zero : seconds);
    const end = sung - start > HOLD ? start + 8 : sung;
    if (start < seconds) cues.push({ start, end: Math.min(end, seconds), text: lines[i].text });
    rest(end, next);
  }
  return { title: song.title, artist: song.artist, cues, seconds, count: last - first + 1 };
}
