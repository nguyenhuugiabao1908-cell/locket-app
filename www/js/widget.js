// Ô ảnh nhỏ trong Menu, màn chọn khung, và gói dữ liệu gửi cho tiện ích ngoài màn hình chính (chỉ IPA có tiện ích mới nhận).
import { $, el, openSheet, closeSheets, ask, since } from './ui.js';
import { call, can, direct } from './bridge.js';
import { person } from './people.js';
import { Mini, frames, frameOf, loadFrames, forgetShot } from './mini.js';

const STORE = 'mini.v1';
const STREAK_EVERY = 600_000;    // bao lâu hỏi lại chuỗi ngày một lần
const PEOPLE = 80;               // số người gửi kèm tên và ảnh đại diện cho tiện ích

let env = null;                  // { locket, friends(), me(), glance(), openFeed() }
let run = 0;                     // đổi khi đăng xuất, để bỏ kết quả cũ
let chosen = '';                 // khung đang dùng, '' là không khung
let tall = false;                // đang xem thử cỡ lớn
let streak = null, streakAt = 0; // { count, day }
let menu = null, stage = null;
const samples = new Map();       // khung -> ô mẫu trong bảng chọn
let placed = [];                 // cỡ tiện ích đang có ngoài màn hình chính

const visible = id => !$(id).hidden;
/** 'app' khi IPA có tiện ích, 'old' là IPA cũ chưa có, 'web' là bản web. */
const kind = () => (can('widgetSave') ? 'app' : direct() ? 'web' : 'old');
const dayCode = date => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

/** Chuỗi còn sống khi hôm nay hoặc hôm qua có đăng. */
function streakNow() {
  if (!streak) return null;
  const today = streak.day === dayCode(new Date()), alive = today || streak.day === dayCode(new Date(Date.now() - 864e5));
  return alive ? { count: streak.count, today } : null;
}

/* ---------- Vẽ ---------- */
function looks() {
  const { posts, count } = env.glance(), post = posts[0] || null;
  return { post, who: post && person(post.user), streak: streakNow(), count, frame: frameOf(chosen) };
}
/** Gọi khi có bài mới, đổi tên, đổi khung. Chỉ vẽ chỗ đang mở. */
export function paintWidget() {
  if (!env?.locket.loggedIn) return;
  const state = looks(), { post, who } = state;
  if (visible('menuSheet')) {
    menu.paint(state);
    $('miniNote').textContent = post ? `${who.name || 'Đang tải…'} · ${since(new Date(post.at))}` : env.glance().loaded ? 'Chưa ai đăng gì' : 'Đang tải…';
  }
  if (visible('widgetSheet')) {
    stage.paint({ ...state, tall });
    for (const [id, mini] of samples) { mini.paint({ post, frame: frameOf(id) }); mini.node.parentElement.setAttribute('aria-pressed', String(id === chosen)); }
    for (const button of $('miniSize').children) button.setAttribute('aria-pressed', String((button.dataset.size === 'l') === tall));
    paintAdd();
  }
  syncSoon();
}
function paintAdd() {
  const has = placed.length > 0;
  $('widgetAdd').lastChild.textContent = has ? 'Cách thêm hoặc đổi cỡ' : 'Thêm ra màn hình chính';
  $('widgetAdd').classList.toggle('primary', !has);
  $('widgetAdd').classList.toggle('soft', has);
  $('widgetHint').textContent = has ? 'Đang có trên màn hình chính. iPhone tự đổi ảnh khoảng 15–60 phút một lần, mở app là đổi ngay.' : 'Chạm vào ảnh ngoài đó là mở ngay bài mới nhất.';
}
async function refreshStreak() {
  if (Date.now() - streakAt < STREAK_EVERY) return;
  streakAt = Date.now();
  const me = run;
  try { const fresh = await env.locket.streak(); if (me === run) { streak = fresh; paintWidget(); } } catch (_) { if (me === run) streakAt = 0; }
}

/* ---------- Màn chọn khung ---------- */
/** Gọi ngay sau khi mở Menu. */
export function paintMenuMini() { paintWidget(); refreshStreak(); loadFrames().then(paintWidget); }

export async function openWidget() {
  openSheet('widgetSheet');
  $('miniFrames').scrollTop = 0;
  paintWidget();
  refreshStreak();
  await loadFrames();
  if (!samples.size && frames.length) {
    $('miniFrames').replaceChildren(...[{ id: '', name: 'Không khung' }, ...frames].map(({ id, name }) => {
      const mini = new Mini(el('span'), { size: 240, plain: true });
      samples.set(id, mini);
      return el('button', { type: 'button', className: 'glance-pick', onclick: () => choose(id) }, mini.node, el('small', { textContent: name }));
    }));
  }
  paintWidget();
  readPlaced();
}
function choose(id) {
  chosen = id;
  try { localStorage.setItem(STORE, JSON.stringify({ frame: id })); } catch (_) { /* hết chỗ: chỉ giữ trong lần mở này */ }
  paintWidget();
}
async function readPlaced() {
  if (kind() !== 'app') return;
  const me = run, info = await call('widgetInfo').catch(() => null);
  if (me !== run || !info) return;
  placed = info.placed || [];
  if (visible('widgetSheet')) paintAdd();
}
async function showHow() {
  const close = [['Đã hiểu', true, 'primary']];
  if (kind() === 'web') return void await ask({ sticker: 'tenlua', around: ['sao', 'may', 'tim', 'no'], title: 'Chỉ có trên app iPhone', text: 'Tiện ích ngoài màn hình chính chỉ có trên app. Trên web bạn vẫn đổi khung và xem ảnh mới ở đây nhé.', actions: close });
  if (kind() === 'old') return void await ask({ sticker: 'qua', around: ['gau', 'sao', 'tenlua', 'may'], title: 'Cần cài IPA mới', text: 'IPA bạn đang dùng chưa có phần tiện ích. Cài đè IPA mới bằng cùng chứng chỉ, không cần xóa app.', actions: close });
  if (!env.locket.remember) return void await ask({ sticker: 'gau', around: ['tim', 'sao', 'may', 'no'], title: 'Cần nhớ đăng nhập', text: 'Tiện ích tự lấy ảnh lúc app đang tắt nên cần phiên đăng nhập nằm trên máy. Đăng xuất rồi đăng nhập lại, nhớ bật ô "Nhớ đăng nhập trên máy này" nhé.', actions: close });
  await sync(true);
  closeSheets();
  openSheet('widgetHelp');
}

/* ---------- Gửi cho tiện ích ---------- */
let syncTimer = 0, sent = '';
function syncSoon() {
  if (kind() !== 'app') return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => sync(), 1200);
}
/** Tiện ích chạy riêng, không đọc được dữ liệu của app, nên app gửi sang mỗi khi có gì đổi. */
async function sync(force = false) {
  if (kind() !== 'app' || !env.locket.loggedIn || !env.locket.remember) return; // chọn "không nhớ đăng nhập" thì không để phiên lại trên máy
  await loadFrames();
  const { posts, seen, loaded } = env.glance(), latest = new Map(posts.map((post, i) => [post.user, i]));
  if (!loaded && !force) return;
  const known = [...env.friends()].sort((a, b) => (latest.get(a.uid) ?? 99) - (latest.get(b.uid) ?? 99)).slice(0, PEOPLE).filter(friend => friend.name);
  const goods = {
    ...env.locket.errands(), seen, streak, frame: frameOf(chosen), posts,
    people: Object.fromEntries(known.map(friend => [friend.uid, [friend.name, friend.picture || '']])),
  };
  const key = JSON.stringify(goods);
  if (key === sent && !force) return;
  try { await call('widgetSave', { data: JSON.stringify({ v: 1, at: Date.now(), ...goods }) }); sent = key; } catch (_) { /* tiện ích giữ dữ liệu cũ, lần sau gửi lại */ }
}

/** Gọi sau khi đăng nhập xong. */
export function startWidget() {
  if (kind() !== 'app') return;
  loadFrames();
  call('widgetInfo').then(info => { placed = info.placed || []; if (info.opened) env.openFeed(); }).catch(() => {}); // app được mở bằng cách chạm vào tiện ích
}
/** Gọi khi đăng xuất hoặc đổi tài khoản. */
export function resetWidget() {
  run++;
  clearTimeout(syncTimer);
  streak = null;
  streakAt = 0;
  sent = '';
  forgetShot();
  if (kind() === 'app') call('widgetClear').catch(() => {});
}

export function initWidget(handlers) {
  env = handlers;
  try { chosen = String(JSON.parse(localStorage.getItem(STORE))?.frame || ''); } catch (_) { /* coi như chưa chọn */ }
  menu = new Mini($('menuMini'), { size: 420 });
  stage = new Mini($('stageMini'), { size: 720 });
  $('miniSize').onclick = event => { const size = event.target.closest('[data-size]')?.dataset.size; if (size) { tall = size === 'l'; paintWidget(); } };
  $('widgetAdd').onclick = showHow;
  $('widgetDone').onclick = $('widgetHelpDone').onclick = closeSheets;
  window.addEventListener('kk:widget', () => { if (env.locket.loggedIn) env.openFeed(); }); // chạm vào tiện ích lúc app đang mở sẵn
}
