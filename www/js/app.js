import { Locket, LocketError } from './locket.js';
import { $, el, show, openSheet, closeSheets, toast, ask, modalState, burst, calm, wait, setRange, countdown, flashOver, stickerImage, dayOf, clock } from './ui.js';
import { createCamera, zoomBar } from './camera.js';
import { createRecorder, canRecord, LONGEST } from './record.js';
import { flight } from './publish.js';
import { initTheme } from './theme.js';
import { loadImage, loadVideo, cropRect, canvasOf, encodeWebp } from './media.js';
import { LOOKS, TUNES, isOn, mixOf, photoOf, plain, sampleLooks } from './looks.js';
import * as motion from './motion.js';
import { FONTS } from './fonts.js';
import { roundPath } from './captext.js';
import { FRAME_LIST, FRAME_SIZES, FRESH_FRAMES, createFrame, frameLook } from './capframes.js';
import { createPlayer } from './player.js';
import { initStick, resetStick, showStick, stickDown, stickMove, stickUp, stickDrawing, stickLayer, stickReady, stuckOn } from './stick.js';
import { music, initMusic, paintMusic, minutes } from './music.js';
import { history, OUTCOMES, RECIPIENTS } from './store.js';
import { initBooth, openBooth, resetBooth } from './booth.js';
import { initDuo, startDuo, resetDuo, openInvite, inviteIn, spotInvite, paintDuoCard, paintBell, duoHeard, site } from './duo.js';
import { initBell, openBell, startBell, stopBell } from './bell.js';
import { initRecap, openRecap, resetRecap } from './recap.js';
import { initChat, startChat, resetChat, openChats, openChat, talks, listed } from './chat.js';
import { initStreak, startStreak, resetStreak } from './streak.js';
import { initPeople, resetPeople, peopleChanged, profileOf, watchPeople } from './people.js';
import { initFriends, resetFriends, openFriends, loadAsks } from './friends.js';
import { initFeed, startFeed, resetFeed, openFeed, feedStale, feedForget, feedGlance, erasePost } from './feed.js';
import { initWidget, startWidget, resetWidget, paintWidget, paintMenuMini, openWidget } from './widget.js';
import { initSendTo, openSendTo, resetSendTo, chosen, crowdOf, crowdText } from './sendto.js';
import { call, direct, toTempFile, base64ToBytes } from './bridge.js';
import { canDress, startWriter } from './video.js';
import { dressVideo, printed } from './dress.js';
import { saveFile } from './save.js';
import { emojiGroups, gradients, backgroundPresets, textPresets } from './presets.js';

const locket = new Locket();
const VIDEO_LIMIT = 6291455;       // trần dung lượng video của Locket
const HEX = /^#[0-9a-f]{6}$/i;

const style = { caption: 'Hôm nay thật xinh ✨', icon: '💜', colorA: '#A777F5', colorB: '#FA8BBA', textColor: '#FFFFFF', font: '', frame: '', alive: true, scale: 1, at: null, target: 'self' };
let effects = motion.defaults();
let draft = null;        // { kind: 'image' | 'video' | 'booth', blob, media, crop, look }
let busy = false;
let generation = 0;      // tăng mỗi lần đổi tài khoản, để bỏ kết quả cũ

/* ---------- Đăng nhập ---------- */
$('passwordToggle').onclick = () => {
  const reveal = $('password').type === 'password';
  $('password').type = reveal ? 'text' : 'password';
  $('passwordToggle').setAttribute('aria-label', reveal ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
};

$('loginForm').onsubmit = async event => {
  event.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email.includes('@') || !password) return showLoginError('Hãy nhập email và mật khẩu hợp lệ.');
  $('loginButton').disabled = true;
  $('loginError').hidden = true;
  $('loginButton').textContent = 'Đang kết nối…';
  try {
    await locket.login(email, password, $('remember').checked);
    $('password').value = '';
    await magicTransition();
    enterHome();
  } catch (error) {
    showLoginError(error instanceof LocketError ? error.message : 'Đăng nhập không thành công.');
  } finally {
    $('loginButton').disabled = false;
    $('loginButton').textContent = 'Kết nối tài khoản';
  }
};

/** Chuyển cảnh sau đăng nhập: vòng sáng, thanh tiến trình, logo xoay rồi hóa dấu tích. Chạm để bỏ qua. */
function magicTransition() {
  if (calm()) return Promise.resolve();
  return new Promise(resolve => {
    const overlay = $('magic');
    const started = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      overlay.classList.add('leave');
      setTimeout(() => { overlay.hidden = true; }, 260);
      resolve();
    };
    overlay.classList.remove('turn', 'done', 'leave');
    $('magicStars').replaceChildren(...Array.from({ length: 26 }, () => {
      const star = el('i', { textContent: '✦' });
      star.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;font-size:${6 + Math.random() * 11}px;animation-delay:${-Math.random() * 3}s`;
      return star;
    }));
    overlay.hidden = false;
    overlay.onclick = finish;
    $('magicStatus').textContent = 'Đang chuẩn bị không gian của bạn…';
    const step = now => {
      if (done) return;
      const value = Math.min(1, Math.max(0, (now - started) / 1550));
      $('magicFill').style.width = `${value * 100}%`;
      $('magicPercent').textContent = `${Math.floor(value * 100)}%`;
      if (value < 1) return void requestAnimationFrame(step);
      overlay.classList.add('turn');
      setTimeout(() => {
        overlay.classList.add('done');
        $('magicStatus').textContent = 'Đăng nhập thành công!';
        setTimeout(finish, 650);
      }, 520);
    };
    requestAnimationFrame(step);
    setTimeout(finish, 3600); // phòng khi máy tạm dừng hoạt ảnh
  });
}

function showLoginError(message) {
  $('loginError').textContent = message;
  $('loginError').hidden = false;
}

function toLogin(message) {
  generation++;
  stopCamera();
  closeSheets();
  discardDraft();
  resetBooth();
  resetDuo();
  resetRecap();
  resetChat();
  resetStreak();
  resetFeed();
  resetPeople();
  resetSendTo();
  resetFriends();
  if (style.target === 'some') style.target = 'self';
  resetWidget();
  $('modal').hidden = true;
  account = emptyAccount();
  paintAccount();
  show('login');
  if (message) showLoginError(message); else $('loginError').hidden = true;
}

async function sessionExpired() {
  await locket.logout();
  toLogin('Phiên đã hết hạn. Hãy đăng nhập lại.');
}

/* ---------- Tài khoản và bạn bè ---------- */
const emptyAccount = () => ({ name: null, username: '', email: null, avatar: null, count: null, friends: [], waiting: true, trouble: '' });
let account = emptyAccount();

const maskEmail = email => {
  const [name, domain] = String(email || '').split('@');
  return domain ? `${name.slice(0, 3)}••••@${domain}` : '';
};

function paintAvatar(node, src, fallback) {
  node.replaceChildren(src ? el('img', { src, alt: '' }) : fallback);
}

function paintAccount() {
  $('accountName').textContent = account.name || 'Tài khoản Locket';
  $('accountEmail').textContent = maskEmail(account.email || locket.session?.email);
  $('accountState').textContent = locket.remember ? 'Đã đăng nhập · ghi nhớ trên máy này' : 'Đã đăng nhập · quên khi đóng app';
  paintAvatar($('avatar'), account.avatar, '✦');
  paintAvatar($('menuAvatar'), account.avatar, '✦');
  $('friendCount').textContent = account.count === null ? 'Bạn bè' : `${account.count} người bạn`;
}

/** Danh sách bạn bè vừa đổi ngay trong app: khỏi tải lại từ đầu. */
const setFriends = friends => { account.friends = friends; account.count = friends.length; paintAccount(); peopleChanged(); };
/** Thêm tên, ảnh vừa tải được. Trong lúc đang tải vẫn có thể xóa hay thêm bạn, nên tìm chỗ theo mã người chứ không theo thứ tự. */
function putFriend(uid, fields) {
  const at = account.friends.findIndex(friend => friend.uid === uid);
  if (at < 0) return;
  account.friends[at] = { ...account.friends[at], ...fields };
  peopleChanged();
}

async function loadAccount() {
  const mine = ++generation;
  const current = () => mine === generation && locket.loggedIn;
  paintAccount();
  account.trouble = '';
  loadAsks(true);
  const profile = locket.profile().then(async data => {
    if (!current()) return;
    const { name, first, username } = profileOf(data);
    Object.assign(account, { name, first, username, email: data.email || null });
    paintAccount();
    const avatar = await locket.image(data.profile_picture_url);
    if (current()) { account.avatar = avatar; paintAccount(); peopleChanged(); }
  });
  const friends = (async () => {
    const rows = await locket.friendRows(), ids = rows.map(row => row.uid);
    if (!current()) return;
    account.count = ids.length;
    account.waiting = false;
    account.friends = rows.map(({ uid, since }) => ({ uid, since, name: null, avatar: null, loaded: false }));
    paintAccount();
    peopleChanged();
    const put = (uid, fields) => { if (current()) putFriend(uid, fields); };
    let next = 0;
    const worker = async () => {
      while (next < ids.length && current()) {
        const uid = ids[next++];
        try {
          const data = await locket.userData(uid);
          put(uid, { ...profileOf(data), loaded: true });
          put(uid, { avatar: await locket.image(data.profile_picture_url) });
        } catch (_) { put(uid, { loaded: true }); }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  })();
  const results = await Promise.allSettled([profile, friends]);
  if (!current()) return;
  if (results.some(r => r.status === 'rejected' && r.reason?.kind === 'auth')) return sessionExpired();
  if (results[1].status === 'rejected') { account.trouble = 'Chưa tải được danh sách bạn bè. Bấm "Tải lại".'; account.waiting = false; peopleChanged(); }
  if (results[0].status === 'rejected') $('accountName').textContent = 'Chưa tải được hồ sơ';
}

/* ---------- Camera ---------- */
let timerSeconds = 0;
let counting = false;
const camera = createCamera($('camera'), {
  onStart: () => { $('cameraOff').hidden = true; },
  onError: () => {
    $('cameraMessage').textContent = 'Chưa mở được camera. Cho phép camera trong Cài đặt, hoặc chọn ảnh có sẵn bên dưới.';
    $('cameraOff').hidden = false;
  },
  onZoom: zoom => paintZoom(zoom),
});
const paintZoom = zoomBar($('zoomBar'), $('camera').parentElement, () => camera);
const startCamera = () => camera.start();
const stopCamera = () => camera.stop();

async function capture() {
  if (counting) return;
  if (!camera.ready) return toast('Camera chưa sẵn sàng.');
  counting = true;
  const token = camera.token;
  await countdown($('countdown'), timerSeconds, () => token === camera.token);
  counting = false;
  if (token !== camera.token || !camera.ready) return;
  flashOver($('flash'));
  const media = camera.grab(true);
  if (!calm()) await wait(160); // cho thấy nháy sáng
  if (token !== camera.token) return;
  openEditor({ kind: 'image', media });
}

/* ---------- Quay video ---------- */
const recorder = createRecorder($('camera'), camera);
let mode = 'photo';      // 'photo' | 'video'
let filming = null;      // { held, ending }: lượt quay hiện tại, kể cả lúc đang chuẩn bị
let holdTimer = 0, skipClick = false;

function paintMode() {
  const recording = Boolean(filming?.on);
  $('home').classList.toggle('video-mode', mode === 'video' || Boolean(filming));
  $('home').classList.toggle('recording', recording);
  for (const button of $('modes').children) button.setAttribute('aria-selected', String(button.dataset.mode === mode));
  $('shutter').setAttribute('aria-label', recording ? 'Dừng quay' : mode === 'video' ? 'Quay' : 'Chụp, giữ để quay');
  $('recordChip').hidden = !recording;
}
$('modes').onclick = event => {
  const next = event.target.closest('[data-mode]')?.dataset.mode;
  if (!next || filming || counting) return;
  mode = next;
  paintMode();
};

async function film(held = false) {
  if (filming || counting) return;
  if (!canRecord()) return toast('Máy này chưa quay được trong app. Bấm Video để dùng video có sẵn.');
  if (!camera.ready) return toast('Camera chưa sẵn sàng.');
  const job = filming = { held, ending: false, on: false };
  const giveUp = () => { filming = null; paintMode(); };
  if (!held && timerSeconds) {
    const token = camera.token;
    counting = true;
    await countdown($('countdown'), timerSeconds, () => token === camera.token && !job.ending);
    counting = false;
    if (token !== camera.token || job.ending) return giveUp();
  }
  const asked = performance.now();
  const mic = await recorder.microphone();
  if (job.ending || !camera.ready || $('home').hidden) { // thả tay khi máy còn đang hỏi quyền micro
    mic?.getTracks().forEach(track => track.stop());
    if (performance.now() - asked > 900) toast(mic ? 'Đã bật micro. Giờ giữ nút để quay nhé.' : 'Chưa có quyền micro, video sẽ không có tiếng.');
    return giveUp();
  }
  if (!mic) toast('Chưa có quyền micro, video sẽ không có tiếng.');
  try { await recorder.start(mic); } catch (_) { toast('Chưa quay được. Thử lại nhé.'); return giveUp(); }
  job.on = true;
  paintMode();
  const tick = () => {
    if (filming !== job || !recorder.active) return;
    const seconds = recorder.seconds;
    $('recordTime').textContent = `${minutes(Math.floor(seconds))} / ${minutes(LONGEST)}`;
    $('shutter').style.setProperty('--done', Math.min(1, seconds / LONGEST));
    if (seconds >= LONGEST || job.ending) return void endFilm();
    requestAnimationFrame(tick);
  };
  tick();
}

async function endFilm() {
  const job = filming;
  if (!job) return;
  job.ending = true;
  if (!job.on || job.closing) return; // chưa kịp quay thì film() tự dọn
  job.closing = true;
  const clip = await recorder.stop();
  filming = null;
  $('shutter').style.removeProperty('--done');
  paintMode();
  if (!clip || clip.seconds < 0.7) return toast('Ngắn quá, giữ lâu hơn một chút nhé.');
  if (!clip.blob.size) return toast('Máy không ghi được hình. Đóng app mở lại rồi thử lần nữa nhé.');
  $('polaroid').className = 'polaroid blank';
  modalState({ stage: 'photo', tone: 'working', title: 'Đang mở video…', text: 'Một chút thôi nhé ✨' });
  try {
    const media = await loadVideo(clip.blob);
    $('modal').hidden = true;
    openEditor({ kind: 'video', blob: clip.blob, media });
  } catch (error) {
    await ask({ sticker: 'mua', around: ['sao', 'may'], tone: 'error', title: 'Không mở được video vừa quay', text: error.message, actions: [['Đóng', true, 'primary']] });
  }
}

$('shutter').addEventListener('pointerdown', event => {
  skipClick = false;
  if (mode !== 'photo' || filming || counting || event.button) return;
  $('shutter').setPointerCapture(event.pointerId);
  holdTimer = setTimeout(() => { skipClick = true; film(true); }, 320);
});
for (const name of ['pointerup', 'pointercancel']) $('shutter').addEventListener(name, () => { clearTimeout(holdTimer); if (filming?.held) endFilm(); });
$('shutter').addEventListener('contextmenu', event => event.preventDefault());
$('shutter').onclick = () => {
  if (skipClick) { skipClick = false; return; }
  if (filming) return void endFilm();
  if (mode === 'video') film(); else capture();
};
$('flip').onclick = () => camera.flip();
$('cameraRetry').onclick = startCamera;
$('timerButton').onclick = () => {
  timerSeconds = { 0: 3, 3: 10, 10: 0 }[timerSeconds];
  $('timerLabel').textContent = timerSeconds ? `${timerSeconds}s` : 'Tắt';
};
document.addEventListener('visibilitychange', () => {
  const home = !$('home').hidden;
  if (document.hidden) { if (filming) endFilm(); stopCamera(); draft?.media.element.pause?.(); }
  else if (home) startCamera();
  else if (draft?.kind === 'video') draft.media.element.play().catch(() => {});
});

function enterHome(reload = true) {
  closeSheets();
  discardDraft();
  show('home');
  paintHistoryCount();
  paintMode();
  startCamera();
  if (reload) { account = emptyAccount(); loadAccount(); startStreak(); startChat(); startFeed(); startWidget(); startDuo(); startBell(); }
}

/* ---------- Chọn tệp ---------- */
$('pickImage').onclick = () => $('imageInput').click();
$('pickVideo').onclick = () => $('videoInput').click();
for (const [input, kind] of [['imageInput', 'image'], ['videoInput', 'video']]) {
  $(input).onchange = async event => {
    const blob = event.target.files[0];
    event.target.value = '';
    if (!blob) return;
    $('polaroid').className = 'polaroid blank';
    modalState({ stage: 'photo', tone: 'working', title: kind === 'image' ? 'Đang rửa ảnh cho bạn…' : 'Đang mở video…', text: 'Một chút thôi nhé ✨' });
    try {
      const [media] = await Promise.all([kind === 'image' ? loadImage(blob) : loadVideo(blob), wait(calm() ? 0 : 450)]);
      if (!calm()) await develop(media);
      $('modal').hidden = true;
      openEditor({ kind, blob, media });
    } catch (error) {
      await ask({ sticker: 'mua', around: ['sao', 'may'], tone: 'error', title: 'Không dùng được tệp', text: error.message, actions: [['Đóng', true, 'primary']] });
    }
  };
}

/** Ảnh hiện dần lên trên tấm polaroid. */
async function develop(media) {
  if (media.element.readyState !== undefined && media.element.readyState < 2) return; // video chưa có khung hình
  const { sx, sy, side } = cropRect(media.width, media.height, { zoom: 1, x: 0.5, y: 0.5 });
  $('modalPreview').getContext('2d').drawImage(media.element, sx, sy, side, side, 0, 0, 540, 540);
  $('polaroid').className = 'polaroid develop';
  await wait(800);
}

/* ---------- Trình chỉnh sửa ---------- */
let frame = 0;
let parked = null;       // caption đang cất tạm trong lúc đăng tấm chụp chung hoặc phim Nhìn lại

function discardDraft() {
  cancelAnimationFrame(frame);
  resetStick();
  if (draft?.kind === 'video') {
    const video = draft.media.element;
    video.pause();
    URL.revokeObjectURL(video.src);
    video.removeAttribute('src');
    video.load();
  }
  draft = null;
}

function openEditor(next) {
  stopCamera();
  closeSheets();
  discardDraft();
  draft = { ...next, crop: { zoom: 1, x: 0.5, y: 0.5 }, look: plain() };
  cardsOf = staged = '';
  part = 'look';
  style.at = null; // khung caption về chỗ mặc định, vì mỗi ảnh một bố cục
  // Tấm chụp chung và phim Nhìn lại có chữ ở mép dưới, đúng chỗ Locket hiện caption: để trống chữ, bài sau thì trả lại caption cũ.
  if (parked !== null) { style.caption = parked; parked = null; }
  if (draft.media.lift || draft.ready) { parked = style.caption; style.caption = ''; }
  $('caption').placeholder = draft.media.lift ? 'Để trống cho rõ tên hai bạn, hoặc viết gì đó…' : draft.ready ? 'Để trống cho rõ phim, hoặc viết gì đó…' : 'Một chút dễ thương hôm nay...';
  music.reset();
  carry = null;
  touches.clear();
  show('editor');
  const video = draft.kind === 'video';
  const booth = draft.kind === 'booth';
  $('videoBar').hidden = !video;
  $('photoTab').textContent = video ? 'Video' : 'Ảnh';
  $('effectArea').lastElementChild.textContent = video ? 'Cả video' : 'Cả ảnh';
  $('cropReset').hidden = booth;
  $('zoom').disabled = $('zoomOut').disabled = $('zoomIn').disabled = booth;
  setRange($('zoom'), 1);
  $('zoomValue').textContent = '100%';
  $('cropHint').textContent = booth
    ? 'Ảnh PhotoBooth giữ nguyên bố cục, không cắt thêm.'
    : 'Kéo khung để căn vị trí, chụm hai ngón để phóng. Phần đang thấy là phần được gửi.';
  if (video) {
    draft.media.element.muted = true;
    draft.media.element.play().catch(() => {});
    paintVideoBar();
  }
  if (!dressable() && style.frame) pickFrame(''); // không in được thì đừng để màu và phông của khung còn sót lại
  paceAt = 0;
  selectTab('text');
  paintStyle();
  loop();
}

// Khung, hiệu ứng, phông và màu in lên video ngay trên máy, cần iOS 16.4. Máy cũ hơn thì video gửi nguyên như lúc quay, caption do Locket hiện.
const dressable = () => Boolean(draft && (draft.kind !== 'video' || canDress()));
const NO_DRESS = 'Máy này chưa trang trí được video. Cần iPhone iOS 16.4 trở lên, hoặc Chrome mới trên Android.';
const motionOn = () => dressable() && effects.effect !== '';
// Đoạn lời tự định độ dài của bài, nên chỉ ghép với ảnh và PhotoBooth.
const musicAllowed = () => Boolean(draft && draft.kind !== 'video');
const musicOn = () => Boolean(musicAllowed() && music.clip);

/** Ảnh nhỏ in trên đĩa nhạc: đúng như đang thấy, có cả sticker và nét vẽ. */
let discDesk = null;
const discPhoto = () => stuckOn($('stageCanvas'), 540, stickLayer(), discDesk ??= canvasOf(540, 540));

// PhotoBooth thì khung caption nằm sát mép dưới hơn, để ít che các ô ảnh. Tấm chụp chung thì nằm phía trên hai cái tên.
const drawnStyle = () => ({ ...style, edge: draft?.media.lift ? draft.media.lift + 12 : draft?.kind === 'booth' ? 16 : 40, ...(!dressable() && { font: '', frame: '' }) });
const aliveOn = () => Boolean(dressable() && style.frame && style.alive && style.caption.trim());

const desks = {};        // canvas để lên màu, dùng lại cho mọi lần vẽ
let settling = 0;
let staged = '';         // khung cắt và bộ lọc của ảnh đang nằm trên màn, để gõ caption thì khỏi lên màu lại từ đầu
let paceAt = 0;          // video: trước lúc này thì chưa vẽ hình kế tiếp
/** rough: đang kéo thì lên màu ở cỡ nhỏ cho mượt, dừng tay mới vẽ lại cho nét. Video đang chạy cũng lên màu ở cỡ nhỏ. */
function drawStage(rough = false) {
  if (!draft) return;
  const ctx = $('stageCanvas').getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  clearTimeout(settling);
  if (isOn(draft.look)) {
    const film = draft.kind === 'video' ? draft.media.element : null, quick = film ? !film.paused || rough : rough, side = quick ? 540 : 1080;
    const key = JSON.stringify([draft.crop, draft.look, side, film?.currentTime]);
    if (key === staged) return;
    staged = rough && !film ? '' : key;
    ctx.drawImage(desks[side] = photoOf(draft, side, desks[side], rough && !film), 0, 0, 1080, 1080);
    if (rough) settling = setTimeout(drawStage, 170);
  } else {
    staged = '';
    const { sx, sy, side } = cropRect(draft.media.width, draft.media.height, draft.crop);
    ctx.drawImage(draft.media.element, sx, sy, side, side, 0, 0, 1080, 1080);
  }
  photoMoved = true;
}

let pill = null;        // viên caption đã vẽ sẵn
let pillKey = '';
let frameStart = 0;      // lúc vừa chọn khung, để chuyển động chạy từ đầu
let player = null;      // đĩa xoay và lời chạy
let playerKey = '';
let playerStart = 0;     // lúc bắt đầu chạy đoạn nhạc, để xem trước từ câu đầu
let photoMoved = false;  // ảnh vừa đổi vị trí, cần vẽ lại ảnh trên đĩa
let photoAt = 0;
let tuning = false;      // đang mở các thanh chỉnh hiệu ứng
let carry = null;        // { id, x, y, from }: đang kéo khung caption

function drawPill(time = 0) {
  const ctx = $('pillCanvas').getContext('2d');
  ctx.clearRect(0, 0, 1080, 1080);
  if (player && photoMoved && time - photoAt > 0.25) { photoMoved = false; photoAt = time; player.setPhoto(discPhoto()); }
  motion.paintOverlay(ctx, pill, Math.max(0, time - (player ? playerStart : style.frame ? frameStart : 0)), motionOn() ? effects : null, player);
  if (carry) outline(ctx);
}
/** Lúc đang kéo khung: viền nét đứt quanh khung, và vạch giữa khi khung nằm đúng giữa ảnh. */
function outline(ctx) {
  ctx.save();
  ctx.lineWidth = 4;
  ctx.shadowColor = '#0006';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#ffffffe6';
  ctx.setLineDash([18, 13]);
  ctx.stroke(roundPath(pill.left - 6, pill.top - 6, pill.width + 12, pill.height + 12, 34));
  if (!style.at?.[0]) { ctx.beginPath(); ctx.moveTo(540, 0); ctx.lineTo(540, 1080); ctx.stroke(); }
  ctx.restore();
}

/** Mỗi thẻ hiệu ứng chạy thử hiệu ứng của nó; chỉ vẽ những thẻ đang thấy. */
function drawEffectCards(time) {
  const view = document.querySelector('.panels').getBoundingClientRect();
  for (const card of $('effects').children) {
    const box = card.getBoundingClientRect();
    if (box.bottom < view.top || box.top > view.bottom) continue;
    const canvas = card.firstElementChild;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, style.colorA);
    gradient.addColorStop(1, style.colorB);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    motion.drawParticles(ctx, canvas.width, canvas.height, time, { ...effects, effect: card.dataset.effect }, false, motion.isPale(style));
  }
}

/* Thẻ khung: mỗi thẻ là chính khung đó thu nhỏ, có chữ mẫu. Hình chỉ được tải khi mở tab lần đầu. */
const SAMPLES = {
  santa: 'Noel nè', tuanloc: 'An lành', decon: 'Năm mới', longden: 'Tết đến',
  nolua: 'Xinh xinh', tho: 'Ngủ ngon', gau: 'Chào bạn', vit: 'Cạp cạp', hoa: 'Dịu dàng', banh: 'Tuổi mới', thu: 'Thương gửi', len: 'Ấm áp', tra: 'Uống hông', bong: 'Bay lên', phao: 'Đón 2027',
  thong: 'Noel', den: 'Merry', qua: 'Quà nè', cau: 'Tuyết', lixi: 'Phát tài', cuon: 'Như ý', meo: 'Meo meo', may: 'Yêu đời',
};
const samples = new Map();
function loadFrameCards() {
  for (const card of $('frames').children) {
    const id = card.dataset.frame;
    if (samples.has(id)) continue;
    samples.set(id, null);
    if (!id) continue;
    const look = { caption: SAMPLES[id] || 'Xin chào', icon: '', frame: id, ...frameLook(id), get alive() { return style.alive; } };
    motion.ready(look).then(() => { samples.set(id, createFrame(look, { side: motion.SIDE, k: 0.9 })); });
  }
}
let plainCard = { key: '', pill: null };
/** Thẻ "Mặc định": viên bo tròn với màu của caption thường. */
function plainSample() {
  const look = { ...style, ...plainLook, frame: '', caption: 'Caption', icon: '' }, key = JSON.stringify(LOOK.map(name => look[name]));
  if (plainCard.key !== key) plainCard = { key, pill: motion.createPill(look) };
  return plainCard.pill;
}
function drawFrameCards(time) {
  const view = document.querySelector('.panels').getBoundingClientRect();
  for (const card of $('frames').children) {
    const box = card.getBoundingClientRect(), id = card.dataset.frame;
    if (box.bottom < view.top || box.top > view.bottom) continue;
    const canvas = card.firstElementChild, ctx = canvas.getContext('2d');
    const sample = id ? samples.get(id) : plainSample();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!sample) continue;
    const zoom = Math.min((canvas.width - 6) / sample.width, (canvas.height - 6) / sample.height, 1.05);
    ctx.setTransform(zoom, 0, 0, zoom, canvas.width / 2 - (sample.left + sample.width / 2) * zoom, canvas.height / 2 - (sample.top + sample.height / 2) * zoom);
    ctx.imageSmoothingQuality = 'high';
    sample.draw(ctx, time, null);
  }
}

let odd = false;
function loop(now = 0) {
  if (!draft || $('editor').hidden) return;
  frame = requestAnimationFrame(loop);
  if (!$('modal').hidden) return; // đang có hộp thoại che, khỏi vẽ
  odd = !odd;
  if (draft.kind === 'video' && now >= paceAt) { // khoảng 30 hình mỗi giây; máy chậm hoặc màu nặng thì tự thưa ra
    const from = performance.now();
    drawStage();
    paceAt = now + Math.max(25, (performance.now() - from) * 1.6);
  }
  if (motionOn() || player || aliveOn()) drawPill(now / 1000);
  if (odd && !tuning && !document.querySelector('[data-panel=motion]').hidden) drawEffectCards(dressable() ? now / 1000 : 0);
  if (odd && !document.querySelector('[data-panel=frame]').hidden) drawFrameCards(now / 1000);
}

function paintStyle() {
  const text = style.caption.trim() ? [style.icon.trim(), style.caption.trim()].filter(Boolean).join(' ') : '';
  $('pill').hidden = !text;
  $('pillText').textContent = text;
  const drawn = drawnStyle();
  const look = [style.colorA, style.colorB, style.textColor, drawn.font];
  const tune = musicOn() ? JSON.stringify([look, music.options, music.clip]) : '';
  if (tune !== playerKey) {
    if (tune) {
      const { clip } = music;
      const make = () => { player = createPlayer(clip, { ...music.options }, drawn, discPhoto()); };
      if (!player || player.clip !== clip) playerStart = performance.now() / 1000;
      make();
      if (drawn.font) motion.ready(drawn, null, clip).then(() => { if (playerKey === tune) make(); });
    } else player = null;
    playerKey = tune;
  }
  const key = JSON.stringify([style.caption, style.icon, look, drawn.frame, style.alive, style.scale, drawn.edge, player?.height]);
  if (key !== pillKey) {
    pillKey = key;
    const lift = player?.height;
    const renew = () => { const old = pill; pill = motion.createCaption(drawn, lift); old?.dispose?.(); };
    renew();
    // Phông hoặc hình của khung vừa chọn có thể chưa tải xong: vẽ lại khi có.
    if (drawn.font || drawn.frame) motion.ready(drawn).then(() => { if (pillKey === key) { renew(); pill?.place?.(style.at); drawPill(performance.now() / 1000); } });
  }
  pill?.place?.(style.at);
  drawPill(performance.now() / 1000);
  $('pill').style.color = style.textColor;
  $('caption').value = style.caption;
  $('captionCount').textContent = `${Array.from(style.caption).length}/300`;
  $('icon').value = style.icon;
  $('startDot').style.background = style.colorA;
  $('endDot').style.background = style.colorB;
  for (const button of document.querySelectorAll('[data-emoji]')) button.setAttribute('aria-pressed', String(button.dataset.emoji === style.icon));
  for (const button of $('backgroundColors').children) button.setAttribute('aria-pressed', String(button.dataset.color === style.colorA && style.colorA === style.colorB));
  for (const button of $('textColors').children) button.setAttribute('aria-pressed', String(button.dataset.color === style.textColor));
  for (const button of $('gradients').children) button.setAttribute('aria-pressed', String(button.dataset.a === style.colorA && button.dataset.b === style.colorB));
  for (const button of $('targets').children) button.setAttribute('aria-selected', String(button.dataset.target === style.target));
  $('someLabel').textContent = style.target === 'some' ? `${chosen().length} bạn` : 'Chọn bạn';
  for (const button of $('effects').children) {
    button.setAttribute('aria-pressed', String(button.dataset.effect === (dressable() ? effects.effect : '')));
    button.disabled = !dressable();
  }
  for (const button of $('fonts').children) {
    button.setAttribute('aria-pressed', String(button.dataset.font === drawn.font));
    button.disabled = !dressable();
  }
  for (const button of $('frames').children) {
    button.setAttribute('aria-pressed', String(button.dataset.frame === drawn.frame));
    button.disabled = !dressable();
  }
  $('frameBar').classList.toggle('off', !drawn.frame);
  for (const button of $('frameMove').children) {
    button.setAttribute('aria-selected', String(Boolean(button.dataset.alive) === style.alive));
    button.disabled = !drawn.frame;
  }
  for (const button of $('frameSize').children) button.disabled = !drawn.frame || style.scale === FRAME_SIZES.at(Number(button.dataset.step) > 0 ? -1 : 0);
  // Lời nhắc cần để ý thì đưa lên trên lưới, còn lại nằm dưới.
  const film = draft?.kind === 'video', piece = film ? 'video' : 'ảnh';
  (!dressable() || (drawn.frame && !text) ? $('frameBar') : $('frames')).after($('frameHint'));
  $('frameHint').textContent = !dressable() ? NO_DRESS
    : !drawn.frame ? 'Chọn một khung cho caption. Màu và phông vẫn đổi được ở tab Màu và Chữ.'
      : !text ? 'Nhập caption ở tab Chữ để khung hiện ra.'
        : `Kéo khung ngay trên ${piece} để đổi chỗ. ${film ? 'Khung được in thẳng lên video.' : aliveOn() ? `Bài sẽ được gửi dưới dạng video ${musicOn() ? minutes(music.clip.seconds) : '5 giây'}.` : 'Khung được in thẳng lên ảnh.'}`;
  $('fontHint').textContent = !dressable() ? NO_DRESS : draft?.media.lift && text && !drawn.frame ? 'Caption thường nằm đè lên tên hai bạn. Chọn một khung ở tab Khung thì chữ nằm gọn phía trên tên.' : drawn.font ? `Phông này được in thẳng lên ${piece}.` : '';
  for (const button of $('effectArea').children) button.setAttribute('aria-selected', String(button.dataset.area === effects.area));
  if (!motionOn()) tuning = false;
  $('effectBar').classList.toggle('off', !motionOn());
  for (const button of $('effectBar').querySelectorAll('button')) button.disabled = !motionOn();
  $('effectTune').setAttribute('aria-pressed', String(tuning));
  $('effectTuneLabel').textContent = tuning ? 'Xong' : 'Chỉnh';
  $('motionSliders').hidden = !tuning;
  $('effects').hidden = tuning;
  (dressable() ? $('effects') : $('effectBar')).after($('motionHint'));
  $('motionHint').textContent = !dressable() ? NO_DRESS
    : motionOn() ? film ? 'Hiệu ứng chạy suốt video, tiếng vẫn giữ nguyên.' : `Ảnh và hiệu ứng sẽ được gửi dưới dạng video ${musicOn() ? minutes(music.clip.seconds) : '5 giây'}.` : '';
  paintMusic(musicAllowed());
  paintPhoto();
  drawStage();
}

let tabNow = '';
function selectTab(name) {
  tabNow = name;
  for (const button of $('tabs').children) button.setAttribute('aria-selected', String(button.dataset.tab === name));
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== name;
  document.querySelector('.panels').scrollTop = $('stickPick').scrollTop = 0;
  document.querySelector('.panels').classList.toggle('split', name === 'stick'); // hàng nút đứng yên, chỉ bảng sticker cuộn
  if (name === 'frame') loadFrameCards();
  if (name === 'stick') {
    const able = dressable();
    seen('stick');
    $('stickBar').hidden = !able;
    $('stickHint').hidden = able;
    $('stickHint').textContent = NO_DRESS;
    if (!able) $('stickPick').hidden = $('stickDraw').hidden = true;
  }
  showStick(name === 'stick' && dressable());
  if (name === 'photo') { if (draft?.kind === 'video') cardsOf = ''; seen('photo'); drawLookCards(); }
}
/** Tab mới có một chấm nhỏ cho tới khi mở ra lần đầu. */
const MARKS = { photo: 'seen.looks', stick: 'seen.stick' };
function seen(name) {
  $('tabs').querySelector(`[data-tab=${name}]`).classList.remove('is-new');
  try { localStorage.setItem(MARKS[name], '1'); } catch (_) { /* lần sau hiện lại chấm */ }
}
for (const [name, key] of Object.entries(MARKS)) try { $('tabs').querySelector(`[data-tab=${name}]`).classList.toggle('is-new', !localStorage.getItem(key)); } catch (_) { /* không có chỗ nhớ thì thôi */ }
$('tabs').onclick = event => { const tab = event.target.closest('[data-tab]'); if (tab) selectTab(tab.dataset.tab); };
$('editorClose').onclick = () => { if (!busy) enterHome(false); };

$('caption').oninput = () => {
  style.caption = Array.from($('caption').value).slice(0, 300).join('');
  const caret = $('caption').selectionStart;
  paintStyle();
  $('caption').setSelectionRange(caret, caret);
};
$('icon').oninput = () => { style.icon = $('icon').value.slice(0, 16); paintStyle(); };
$('emojiClear').onclick = () => { style.icon = ''; paintStyle(); };
$('targets').onclick = event => {
  const target = event.target.closest('button')?.dataset.target;
  if (target === 'some') return openSendTo(); // bấm Xong trong bảng thì mới đổi
  if (target) { style.target = target; paintStyle(); }
};

/* Khung caption */
const LOOK = ['colorA', 'colorB', 'textColor', 'font'];
let plainLook = null;    // màu và phông của caption thường, trả lại khi bỏ khung
/** Chọn khung kèm màu và phông gốc của nó. Chọn lại đúng khung đang dùng thì về màu, cỡ và chỗ ban đầu. */
function pickFrame(id) {
  if (!id || id === style.frame) Object.assign(style, { scale: 1, at: null });
  if (id && !style.frame) plainLook = Object.fromEntries(LOOK.map(key => [key, style[key]]));
  Object.assign(style, id ? frameLook(id) : plainLook, { frame: id });
  if (!id) plainLook = null;
  frameStart = performance.now() / 1000;
}
$('frames').append(...[['', 'Mặc định'], ...FRAME_LIST].map(([id, label]) => {
  const button = el('button', { type: 'button', onclick: () => { pickFrame(id); paintStyle(); } }, canvasOf(240, 172), el('span', { textContent: label }));
  button.classList.toggle('is-new', FRESH_FRAMES.includes(id));
  button.dataset.frame = id;
  return button;
}));
$('frameMove').onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  style.alive = Boolean(button.dataset.alive);
  frameStart = performance.now() / 1000;
  paintStyle();
};
$('frameSize').onclick = event => {
  const step = Number(event.target.closest('button')?.dataset.step);
  if (!step) return;
  style.scale = FRAME_SIZES[Math.max(0, Math.min(FRAME_SIZES.length - 1, FRAME_SIZES.indexOf(style.scale) + step))];
  paintStyle();
};

/* Emoji */
let choosing = null;     // { pick(emoji), current }: bảng emoji đang chọn hộ nơi khác; null là chọn biểu tượng cho caption
const emojiButton = emoji => {
  const helper = choosing; // nút dựng lúc nào thì phục vụ đúng nơi đang mở bảng lúc đó
  const button = el('button', { type: 'button', className: 'emoji', textContent: emoji, onclick: () => { if (helper) return helper.pick(emoji); style.icon = emoji; paintStyle(); } });
  button.dataset.emoji = emoji;
  button.setAttribute('aria-pressed', String(emoji === (helper ? helper.current : style.icon)));
  return button;
};
/** Mượn bảng emoji để chọn một cái, ví dụ để thả cảm xúc. */
function pickEmoji(pick, current = '', title = 'Chọn cảm xúc') {
  choosing = { current, pick: emoji => { closeSheets(); pick(emoji); } };
  $('emojiTitle').textContent = title;
  showEmojiGroup(1);
  openSheet('emojiSheet');
}
$('emojiQuick').append(...'✨ ❤️ 🥰 💖 🌸 🌙 ⭐ ☕ 🧋 🫶 💜 🎀'.split(' ').map(emojiButton));
function showEmojiGroup(index) {
  $('emojiGrid').replaceChildren(...[...new Set(emojiGroups[index][1].split(' '))].map(emojiButton));
  [...$('emojiCategories').children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
}
$('emojiCategories').append(...emojiGroups.map(([name], index) => el('button', { type: 'button', className: 'soft', textContent: name, onclick: () => showEmojiGroup(index) })));
showEmojiGroup(0);
$('emojiOpen').onclick = () => { if (choosing) { choosing = null; showEmojiGroup(0); } $('emojiTitle').textContent = 'Chọn biểu tượng'; openSheet('emojiSheet'); };
$('emojiDone').onclick = closeSheets;

/* Màu */
function colorDot(color, label, apply) {
  const button = el('button', { type: 'button', title: label, onclick: () => { apply(); paintStyle(); } });
  button.style.background = color;
  button.setAttribute('aria-label', label);
  button.dataset.color = color;
  return button;
}
$('backgroundColors').append(...backgroundPresets.map(([c, name]) => colorDot(c, name, () => { style.colorA = style.colorB = c; })));
$('textColors').append(...textPresets.map(([c, name]) => colorDot(c, name, () => { style.textColor = c; })));
$('gradients').append(...gradients.map(([name, a, b]) => {
  const button = colorDot(`linear-gradient(120deg,${a},${b})`, name, () => { style.colorA = a; style.colorB = b; });
  button.dataset.a = a;
  button.dataset.b = b;
  return button;
}));

const hslHex = (h, s, l) => {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const channel = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
};
const hexHsl = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min, l = (max + min) / 2;
  let h = 0;
  if (delta) h = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [Math.round(h * 60) % 360, Math.round(delta ? delta / (1 - Math.abs(2 * l - 1)) * 100 : 0), Math.round(l * 100)];
};
let picking = null;
function pickColor(color, sliders = true) {
  if (!picking) return;
  style[picking.key] = color;
  if (picking.solid) style.colorB = color;
  $('colorHex').value = color;
  $('colorPreview').style.background = color;
  $('colorApply').disabled = false;
  if (sliders) hexHsl(color).forEach((value, i) => { setRange($(['hue', 'saturation', 'lightness'][i]), value); });
  for (const cell of $('colorGrid').children) cell.setAttribute('aria-pressed', String(cell.dataset.color === color));
  paintStyle();
}
const gridColors = Array.from({ length: 12 }, (_, i) => hslHex(0, 0, 100 - i * 100 / 11));
for (const light of [18, 27, 36, 45, 55, 66, 77, 86, 93])
  for (const hue of [192, 217, 258, 282, 330, 4, 24, 39, 48, 58, 73, 96]) gridColors.push(hslHex(hue, light > 77 ? 80 : 85, light));
$('colorGrid').append(...gridColors.map(color => {
  const cell = colorDot(color, `Màu ${color}`, () => {});
  cell.onclick = () => pickColor(color);
  return cell;
}));
for (const button of document.querySelectorAll('[data-color]:not(.dots button):not(.color-grid button)')) {
  button.onclick = () => {
    const key = button.dataset.color;
    picking = { key, solid: Boolean(button.dataset.solid), original: { colorA: style.colorA, colorB: style.colorB, textColor: style.textColor } };
    $('colorTitle').textContent = key === 'textColor' ? 'Chọn màu chữ' : picking.solid ? 'Chọn màu nền' : key === 'colorA' ? 'Chọn màu đầu' : 'Chọn màu cuối';
    openSheet('colorSheet');
    pickColor(style[key]);
  };
}
for (const id of ['hue', 'saturation', 'lightness'])
  $(id).oninput = () => pickColor(hslHex(+$('hue').value, +$('saturation').value, +$('lightness').value), false);
$('colorHex').oninput = () => {
  let value = $('colorHex').value.trim().toUpperCase();
  if (value && !value.startsWith('#')) value = `#${value}`;
  if (HEX.test(value)) pickColor(value); else $('colorApply').disabled = true;
};
$('colorTabs').onclick = event => {
  const tab = event.target.dataset.colorTab;
  if (!tab) return;
  for (const button of $('colorTabs').children) button.setAttribute('aria-selected', String(button.dataset.colorTab === tab));
  $('colorGrid').hidden = tab !== 'grid';
  $('colorSliders').hidden = tab !== 'sliders';
};
function closeColor(keep) {
  if (picking && !keep) Object.assign(style, picking.original);
  picking = null;
  closeSheets();
  paintStyle();
}
$('colorApply').onclick = () => closeColor(true);
$('colorCancel').onclick = () => closeColor(false);
$('backdrop').onclick = () => { if (picking) closeColor(false); else closeSheets(); };

/* Nhạc */
initMusic(() => paintStyle());

/* Hiệu ứng */
$('effects').append(...motion.EFFECTS.map(([value, label]) => {
  const button = el('button', { type: 'button', onclick: () => { effects.effect = value; paintStyle(); } }, canvasOf(200, 92), el('span', { textContent: label }));
  button.classList.toggle('is-new', motion.FRESH_EFFECTS.includes(value));
  button.dataset.effect = value;
  return button;
}));
$('effectTune').onclick = () => { tuning = !tuning; paintStyle(); document.querySelector('.panels').scrollTop = 0; };
$('effectArea').onclick = event => { const area = event.target.closest('button')?.dataset.area; if (area) { effects.area = area; paintStyle(); } };
$('fonts').append(...FONTS.map(font => {
  const button = el('button', { type: 'button', textContent: font.label, onclick: () => { style.font = font.id; paintStyle(); } });
  button.dataset.font = font.id;
  if (font.family) { button.style.fontFamily = `"${font.family}", system-ui`; button.style.fontWeight = font.weight; button.style.fontSize = `${Math.round(17 * font.scale)}px`; }
  return button;
}));
$('motionSliders').append(...motion.SLIDERS.map(([key, label, min, max, initial]) => {
  const input = el('input', { type: 'range', min, max, value: initial, oninput: () => { effects[key] = Number(input.value); } });
  setRange(input);
  return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
}));

/* Ảnh: bộ lọc màu, chỉnh sáng, mịn da */
let part = 'look';       // 'look' | 'tune' | 'crop'
let cardsOf = '';        // ảnh và khung cắt mà các thẻ bộ lọc đang hiện
/** Đổi bộ lọc. Chưa kéo độ đậm thì lấy độ đậm gốc của bộ lọc mới, đã kéo rồi thì giữ. */
function pickLook(id) {
  const { look } = draft;
  if (look.mix === mixOf(look.id)) look.mix = mixOf(id);
  look.id = id;
  paintPhoto();
  drawStage();
}
$('looks').append(...LOOKS.map(({ id, label }) => {
  const button = el('button', { type: 'button', onclick: () => pickLook(id) }, canvasOf(160, 160), el('span', { textContent: label }));
  button.dataset.look = id;
  return button;
}));
$('photoSliders').append(...TUNES.map(([key, label, min, max, start]) => {
  const input = el('input', { type: 'range', min, max, value: start, oninput: () => { draft.look[key] = Math.abs(input.value - start) < 4 && min < 0 ? start : Number(input.value); paintPhoto(false); drawStage(true); } });
  input.dataset.tune = key;
  return el('label', { className: 'slider' }, el('span', {}, label, el('output')), input);
}));
$('photoPart').onclick = event => { const next = event.target.closest('button')?.dataset.part; if (next) { part = next; paintPhoto(); drawLookCards(); document.querySelector('.panels').scrollTop = 0; } };
$('photoReset').onclick = () => { draft.look = { ...plain(), id: draft.look.id, mix: mixOf(draft.look.id) }; paintPhoto(); drawStage(); };
/** move: đặt lại cả vị trí thanh trượt; đang kéo thì không, để khỏi giật khỏi ngón tay. */
function paintPhoto(move = true) {
  if (!draft) return;
  const allowed = dressable(), shown = allowed ? part : 'crop';
  for (const button of $('photoPart').children) {
    button.setAttribute('aria-selected', String(button.dataset.part === shown));
    button.disabled = !allowed && button.dataset.part !== 'crop';
  }
  $('looks').hidden = shown !== 'look';
  $('tunePart').hidden = shown !== 'tune';
  $('cropPart').hidden = shown !== 'crop';
  for (const card of $('looks').children) card.setAttribute('aria-pressed', String(card.dataset.look === draft.look.id));
  for (const input of $('photoSliders').querySelectorAll('input')) {
    const key = input.dataset.tune, value = draft.look[key], off = key === 'mix' && !draft.look.id;
    if (move) setRange(input, value);
    input.disabled = off;
    input.parentElement.classList.toggle('off', off);
    input.parentElement.querySelector('output').textContent = off ? 'chưa có' : `${value > 0 && Number(input.min) < 0 ? '+' : ''}${value}`;
  }
  $('photoHint').textContent = !allowed ? NO_DRESS : draft.kind === 'video' && isOn(draft.look) ? 'Cả video được lên màu này khi đăng.' : shown !== 'crop' && draft.kind === 'booth' ? 'Chỉ đổi màu các tấm ảnh, khung PhotoBooth giữ nguyên.' : '';
}
/** Thẻ bộ lọc là chính tấm ảnh đang chỉnh, hoặc hình đang thấy của video; chỉ vẽ lại khi ảnh hoặc khung cắt đổi. */
function drawLookCards() {
  if (!dressable() || $('looks').hidden || document.querySelector('[data-panel=photo]').hidden) return;
  const key = JSON.stringify(draft.crop);
  if (key === cardsOf) return;
  cardsOf = key;
  sampleLooks(draft, [...$('looks').children].map(card => [card.dataset.look, card.firstElementChild]));
}

/* Cắt, phóng, kéo */
function setZoom(value) {
  if (!draft || draft.kind === 'booth' || busy) return;
  draft.crop.zoom = Math.max(1, Math.min(4, value));
  settleCrop();
}
function settleCrop() {
  const { cx, cy } = cropRect(draft.media.width, draft.media.height, draft.crop);
  draft.crop.x = cx;
  draft.crop.y = cy;
  setRange($('zoom'), draft.crop.zoom);
  $('zoomValue').textContent = `${Math.round(draft.crop.zoom * 100)}%`;
  drawStage(true);
}
$('zoom').oninput = () => setZoom(Number($('zoom').value));
$('zoomOut').onclick = () => draft && setZoom(draft.crop.zoom - 0.1);
$('zoomIn').onclick = () => draft && setZoom(draft.crop.zoom + 0.1);
$('cropReset').onclick = () => { draft.crop = { zoom: 1, x: 0.5, y: 0.5 }; settleCrop(); };

const touches = new Map();
initStick({ active: () => tabNow === 'stick' && dressable(), open: () => selectTab('stick'), emoji: pick => pickEmoji(pick, '', 'Dán emoji lên ảnh'), changed: () => { photoMoved = true; } });
/** Đang ở phần Cắt thì ngón tay là để căn ảnh, không đụng tới sticker. */
const cropping = () => tabNow === 'photo' && (part === 'crop' || !dressable());
/** Ngón tay có đang chạm vào khung caption không. Chừa thêm một chút quanh khung cho dễ trúng. */
function onFrame(event) {
  if (!pill?.place) return false;
  const box = $('stage').getBoundingClientRect(), k = 1080 / box.width, x = (event.clientX - box.left) * k, y = (event.clientY - box.top) * k, room = 26;
  return x > pill.left - room && x < pill.left + pill.width + room && y > pill.top - room && y < pill.top + pill.height + room;
}
$('stage').addEventListener('pointerdown', event => {
  if (!draft || busy || carry || event.target.closest('.video-bar')) return;
  if (!touches.size && !stickDrawing() && onFrame(event)) {
    carry = { id: event.pointerId, x: event.clientX, y: event.clientY, from: style.at || [0, 0] };
    $('stage').setPointerCapture(event.pointerId);
    return drawPill(performance.now() / 1000);
  }
  if (dressable() && !touches.size && !cropping() && stickDown(event)) return $('stage').setPointerCapture(event.pointerId);
  if (draft.kind === 'booth') return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  $('stage').setPointerCapture(event.pointerId);
});
$('stage').addEventListener('pointermove', event => {
  if (carry?.id === event.pointerId && pill?.place) {
    const k = 1080 / $('stage').clientWidth, near = value => (Math.abs(value) < 18 ? 0 : value); // tới gần giữa hoặc chỗ cũ thì hít vào
    const at = pill.place([near(carry.from[0] + (event.clientX - carry.x) * k), near(carry.from[1] + (event.clientY - carry.y) * k)]);
    style.at = at[0] || at[1] ? at : null;
    return drawPill(performance.now() / 1000);
  }
  if (stickMove(event)) return;
  const before = touches.get(event.pointerId);
  if (!before || !draft) return;
  const now = { x: event.clientX, y: event.clientY };
  if (touches.size === 2) {
    const other = [...touches].find(([id]) => id !== event.pointerId)[1];
    const was = Math.hypot(before.x - other.x, before.y - other.y);
    if (was > 0) setZoom(draft.crop.zoom * Math.hypot(now.x - other.x, now.y - other.y) / was);
  } else {
    const { width, height } = draft.media;
    const scale = $('stage').clientWidth / Math.min(width, height) * draft.crop.zoom;
    draft.crop.x -= (now.x - before.x) / (width * scale);
    draft.crop.y -= (now.y - before.y) / (height * scale);
    settleCrop();
  }
  touches.set(event.pointerId, now);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stage').addEventListener(name, event => {
  if (carry?.id === event.pointerId) { carry = null; drawPill(performance.now() / 1000); }
  if (stickUp(event)) return;
  if (touches.delete(event.pointerId)) drawLookCards();
});

/* Video */
function paintVideoBar() {
  if (draft?.kind !== 'video') return;
  const video = draft.media.element;
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  $('videoPlay').textContent = video.paused ? 'Phát' : 'Tạm dừng';
  setRange($('videoSeek'), duration ? Math.round(video.currentTime / duration * 1000) : 0);
  $('videoTime').textContent = `${clock(video.currentTime || 0)}/${clock(duration)}`;
  $('videoMute').textContent = video.muted ? 'Bật tiếng' : 'Tắt tiếng';
}
setInterval(paintVideoBar, 250);
$('videoPlay').onclick = () => { const v = draft.media.element; if (v.paused) v.play().catch(() => {}); else v.pause(); paintVideoBar(); };
$('videoMute').onclick = () => { draft.media.element.muted = !draft.media.element.muted; paintVideoBar(); };
$('videoSeek').oninput = () => { const v = draft.media.element; v.currentTime = $('videoSeek').value / 1000 * v.duration; };

/* ---------- Đăng bài ---------- */
const canvasBase64 = (canvas, quality = 0.92) => canvas.toDataURL('image/jpeg', quality).split(',')[1];

async function webpFromJpeg(blob) {
  const media = await loadImage(blob);
  const canvas = canvasOf(media.width, media.height);
  canvas.getContext('2d').drawImage(media.element, 0, 0);
  return encodeWebp(canvas);
}

/** keep: đang làm tệp để lưu về máy, nên không hiện các bước gửi đi. */
const studio = (title, text, value, keep = false) => modalState({ stage: 'photo', tone: 'working', pals: true, title, text, progress: value, step: keep ? null : 0 });
const RESEND = [2, 3, 4, 10, 15]; // giây chờ trước mỗi lần tự gửi lại khi máy chủ Locket lỗi
const FLYING = { stage: 'flight', tone: 'working', pals: true, title: 'Đang gửi khoảnh khắc của bạn tới Locket…' };

/** Tiến độ của việc dựng video: có nút Hủy và thời gian còn lại. from: lúc bắt đầu làm thật, để ước lượng cho đúng. */
function progressBar(job, title, text) {
  const bar = {
    from: performance.now(), cancelled: false,
    say(value) {
      const spent = (performance.now() - bar.from) / 1000, left = value > 0.03 ? Math.ceil(spent / value * (1 - value)) : 0;
      modalState({ stage: 'photo', tone: 'working', pals: true, title, text, progress: value, step: job.keep ? null : 0, cancel: () => { bar.cancelled = true; }, chip: left > 3 ? `Còn khoảng ${left} giây` : '' });
    },
  };
  bar.say(0);
  return bar;
}

/** Ảnh vuông của bài, đã lên màu và dán sticker, chưa có caption. */
const sheetOf = (job, edge) => (job.decor ? stuckOn(photoOf(job, edge || motion.SIDE), edge || motion.SIDE, job.decor) : photoOf(job, edge));

/** Vẽ bài sắp đăng lên tấm polaroid trong hộp thoại; có hiệu ứng thì chạy thử luôn. */
let previewFrame = 0;
function previewPost(job) {
  cancelAnimationFrame(previewFrame);
  $('polaroid').className = 'polaroid';
  const background = sheetOf(job, 720);
  const scene = motion.compose(background, job.style, job.motion, playerOf(job, background));
  const target = $('modalPreview').getContext('2d');
  target.imageSmoothingQuality = 'high';
  const paint = () => target.drawImage(scene.canvas, 0, 0, 540, 540);
  paint();
  if (!moving(job)) return;
  const from = performance.now();
  const tick = now => {
    scene.draw(Math.max(0, now - from) / 1000);
    paint();
    previewFrame = requestAnimationFrame(tick);
  };
  previewFrame = requestAnimationFrame(tick);
}

const playerOf = (job, background) => (job.music ? createPlayer(job.music.clip, job.music.options, job.style, background) : null);

/** Bài đang soạn, chụp lại đúng lúc bấm nút. */
const jobNow = () => ({
  kind: draft.kind, media: draft.media, blob: draft.blob, crop: { ...draft.crop }, look: { ...draft.look }, cover: draft.ready || '',
  style: drawnStyle(), motion: motionOn() ? { ...effects } : null,
  music: musicOn() ? { clip: music.clip, options: { ...music.options } } : null,
  alive: aliveOn(), decor: dressable() ? stickLayer() : null,
});
/** Bài có chuyển động thì gửi và lưu dưới dạng video. */
const moving = job => Boolean(job.motion || job.music || job.alive);
/** Hiệu ứng chạy trong caption mà lại chưa có caption thì không có gì để thấy. */
function hollow(job) {
  if (!job.motion || job.music || job.motion.area === 'full' || job.style.caption.trim()) return false;
  toast('Hãy nhập caption, hoặc cho hiệu ứng chạy trên cả ảnh.');
  return true;
}

/**
 * Dựng bài động từng khung hình: hiệu ứng rơi, khung caption, đĩa xoay, lời chạy.
 * open({ fps, seconds }) trả về nơi nhận: { take(canvas), add(khung đã lấy), finish(), cancel() }.
 */
async function renderFrames(job, title, open) {
  const seconds = job.music?.clip.seconds || motion.SECONDS;
  const fps = motion.rateFor(seconds);
  const total = Math.round(seconds * fps);
  const bar = progressBar(job, title, `Giữ app mở nhé, sắp có video ${minutes(seconds)} rồi 🎞️`);
  const background = sheetOf(job, motion.SIDE);
  await motion.ready(job.style, job.motion, job.music?.clip);
  const player = playerOf(job, background);
  const { canvas, draw } = motion.compose(background, job.style, job.motion, player);
  const writer = await open({ fps, seconds });
  const preview = $('modalPreview').getContext('2d');
  bar.from = performance.now();
  // Vừa vẽ hình sau vừa ghi hình trước, để tạo nhanh hơn.
  let writing = null;
  try {
    for (let i = 0; i < total; i++) {
      draw(i / fps);
      if (i % 2 === 0) preview.drawImage(canvas, 0, 0, 540, 540); // xem video đang được dựng
      const taken = writer.take(canvas);
      await writing;
      if (bar.cancelled) throw Object.assign(new Error('Đã hủy'), { kind: 'cancelled' });
      writing = writer.add(taken);
      writing.catch(() => {}); // lỗi được báo ở lần chờ kế tiếp
      if (i % 5 === 0) bar.say(i / total);
    }
    await writing;
  } catch (error) { await writer.cancel?.(); throw error; }
  studio(title, 'Đang đóng gói video 🎬', 1, job.keep);
  return { file: await writer.finish(), seconds, background, player, canvas, draw };
}

/** Bài động để đăng: phần iOS (hoặc trình duyệt) nén vừa trần dung lượng của Locket. */
async function prepareMotion(job, temps) {
  let id;
  const made = await renderFrames(job, job.music ? 'Đang ghép lời nhạc…' : job.motion ? 'Đang ghép hiệu ứng…' : 'Đang làm khung động…', async ({ fps, seconds }) => {
    ({ id } = await call('writerStart', { width: motion.SIDE, height: motion.SIDE, fps, seconds, maxBytes: VIDEO_LIMIT }));
    temps.push(id);
    return { take: canvas => (direct() ? canvas : canvasBase64(canvas)), add: data => call('writerFrame', { id, data }), finish: () => call('writerFinish', { id }) };
  });
  const { seconds, background, player, canvas, draw } = made;
  let video = made.file;
  if (video.size > VIDEO_LIMIT) {
    studio('Đang nén video cho nhẹ…', 'Giữ app mở thêm chút nhé 🎬', 1);
    // Phần iOS hạ xuống 720 khi còn dưới 0,8 Mbps, làm chữ và đĩa bị nhòe. Xin vừa đủ mức đó để giữ cỡ 1080,
    // rồi kiểm tra lại dung lượng thật; lỡ vượt trần thì mới nén theo mức cũ.
    const sharp = Math.ceil(801_000 * seconds / 8 / 0.9);
    for (const maxBytes of [Math.max(VIDEO_LIMIT, sharp), VIDEO_LIMIT]) {
      video = await call('cropVideo', { id, zoom: 1, x: 0.5, y: 0.5, maxBytes });
      temps.push(video.id);
      if (video.size <= VIDEO_LIMIT) break;
    }
  }
  // Ảnh bìa: khung ở dáng đứng yên cho đủ hình, và lúc câu hát đầu đang hiện rõ.
  const cover = job.alive ? motion.compose(background, { ...job.style, alive: false }, job.motion, player) : { canvas, draw };
  cover.draw(job.music ? job.music.clip.cues[0].end * (job.music.options.text === 'fade' || job.music.options.text === 'slide' ? 0.5 : 0.78) : 1);
  return { thumbnail: await encodeWebp(cover.canvas), video: { fileId: video.id, size: video.size }, caption: '', icon: '' };
}

/** Bản dự phòng của một video, chỉ làm khi Locket không nhận bản chính: video nhẹ cỡ 720 và ảnh bìa JPEG. */
const spare = ({ thumbnail, video }, temps) => ({
  async light() {
    const made = await call('cropVideo', { id: video.fileId, zoom: 1, x: 0.5, y: 0.5, maxBytes: Math.min(2_400_000, Math.round(video.size * 0.7)), side: 720 });
    temps.push(made.id);
    return { fileId: made.id, size: made.size };
  },
  async jpeg() {
    const { element, width, height } = await loadImage(new Blob([base64ToBytes(thumbnail.base64)], { type: 'image/webp' })), canvas = canvasOf(width, height);
    canvas.getContext('2d').drawImage(element, 0, 0);
    const base64 = canvasBase64(canvas);
    return { base64, size: base64ToBytes(base64).length };
  },
});

/** Ảnh hoàn chỉnh, caption in thẳng lên ảnh. */
async function pictureOf(job) {
  await motion.ready(job.style);
  return motion.compose(sheetOf(job, motion.SIDE), job.style, null).canvas;
}

/** Trang trí video, hiện tiến độ và hình đang được làm trong hộp thoại. */
function dress(job, title, options) {
  const bar = progressBar(job, title, 'Giữ app mở nhé, đang làm từng hình một 🎬'), preview = $('modalPreview').getContext('2d');
  return dressVideo(job, { ...options, onProgress: bar.say, stopped: () => bar.cancelled, peek: canvas => preview.drawImage(canvas, 0, 0, 540, 540) });
}

/** Video để đăng. Chỉ cắt vuông thì phần iOS làm cho nhanh; có trang trí thì làm ngay trong trang. */
async function prepareVideo(job, temps) {
  const { media, blob, crop } = job, text = { caption: job.style.caption.trim(), icon: job.style.icon.trim() }, title = 'Đang xử lý video…';
  if (printed(job) || isOn(job.look) || job.decor) {
    const release = await keepLit();
    try {
      const made = await dress(job, 'Đang trang trí video…', { print: printed(job), maxBytes: VIDEO_LIMIT }).catch(error => {
        if (error.kind || /6 MB/.test(error.message)) throw error;
        throw new Error('Máy này chưa trang trí được video này. Bỏ khung, sticker, hiệu ứng và bộ lọc rồi đăng lại nhé.');
      });
      studio('Đang trang trí video…', 'Đang đóng gói video 🎬', 1);
      const id = await toTempFile(made.blob, 'mp4');
      temps.push(id);
      return { thumbnail: await webpFromJpeg(made.thumbnail), video: { fileId: id, size: made.blob.size }, ...(printed(job) ? { caption: '', icon: '' } : text) };
    } finally { release(); }
  }
  if (job.cover && crop.zoom === 1) { // phim Nhìn lại đã vuông và đủ nhẹ: gửi nguyên, nén lại chỉ làm mờ đi
    const id = await toTempFile(blob, 'mp4', value => studio('Đang gói phim…', 'Một chút thôi nhé 🎬', value));
    temps.push(id);
    return { thumbnail: job.cover, video: { fileId: id, size: blob.size }, ...text };
  }
  studio(title, 'Cắt khung vuông và nén. Video dài sẽ lâu hơn 🎬', 0);
  const id = await toTempFile(blob, /quicktime/.test(blob.type) ? 'mov' : 'mp4', value => studio(title, 'Đang đọc video 🎬', value * 0.4));
  temps.push(id);
  studio(title, 'Đang cắt và nén, giữ app mở nhé 🎬', 0.6);
  const { cx, cy } = cropRect(media.width, media.height, crop);
  const video = await call('cropVideo', { id, zoom: crop.zoom, x: cx, y: cy, maxBytes: VIDEO_LIMIT,
    ...(direct() && { onProgress: value => studio(title, 'Đang cắt và nén, giữ app mở nhé 🎬', value) }) });
  temps.push(video.id);
  return { thumbnail: await webpFromJpeg(new Blob([base64ToBytes(video.thumbnail)], { type: 'image/jpeg' })), video: { fileId: video.id, size: video.size }, ...text };
}

/** Chuẩn bị tệp gửi đi. Trả về { thumbnail, video, caption, icon }. */
async function prepare(job, temps) {
  if (job.kind === 'video') return prepareVideo(job, temps);
  if (moving(job)) return prepareMotion(job, temps);
  const text = { caption: job.style.caption.trim(), icon: job.style.icon.trim() };
  modalState({ ...FLYING, text: 'Đang gói ảnh thật xinh 💗', step: 0 });
  flight.start();
  if ((job.style.font || job.style.frame) && text.caption) {
    // Phông riêng hoặc khung có hình: in caption thẳng lên ảnh, không gửi chữ cho Locket nữa để khỏi hiện hai lần.
    return { thumbnail: await encodeWebp(await pictureOf(job)), video: null, caption: '', icon: '' };
  }
  return { thumbnail: await encodeWebp(sheetOf(job)), video: null, ...text };
}

/* ---------- Lưu bài về máy ---------- */
const KEEP_LIMIT = 24 * 1024 * 1024, KEEP_RATE = 8_000_000; // video lưu về máy không bị trần của Locket nên để nét hơn
function fileName(ext) {
  const now = new Date(), two = value => String(value).padStart(2, '0');
  return `khoanh-khac-${two(now.getDate())}${two(now.getMonth() + 1)}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.${ext}`;
}
/**
 * Giữ màn hình sáng trong lúc tự làm video. Phần iOS chỉ giữ sáng khi đang có một việc ghép video của nó, nên mở sẵn một việc trống;
 * bản web thì video.js tự lo. Trả về hàm để thôi giữ.
 */
async function keepLit() {
  if (direct()) return () => {};
  const { id } = await call('writerStart', { width: 64, height: 64, fps: 30, seconds: 1, maxBytes: 1_000_000 }).catch(() => ({}));
  return () => id && call('tempRemove', { id }).catch(() => {});
}
/** Dựng bài y như đang thấy rồi lưu về máy, không gửi gì lên Locket. */
async function keepCopy() {
  if (busy || !draft || !$('modal').hidden) return;
  const job = { ...jobNow(), keep: true };
  if (hollow(job)) return;
  busy = true;
  await stickReady();
  draft.media.element.pause?.();
  let file = null, failure = null;
  const release = job.kind === 'video' || moving(job) ? await keepLit() : null;
  try {
    if (job.cover && job.crop.zoom === 1 && !job.style.caption.trim() && !job.motion && !job.decor && !isOn(job.look)) file = job.blob; // phim Nhìn lại chưa thêm gì: lưu nguyên tệp
    else if (job.kind === 'video') {
      previewPost(job);
      cancelAnimationFrame(previewFrame);
      file = (await dress(job, 'Đang làm video để lưu…', { print: true, maxBytes: KEEP_LIMIT, most: KEEP_RATE })).blob;
    } else if (moving(job)) {
      previewPost(job);
      cancelAnimationFrame(previewFrame);
      file = (await renderFrames(job, 'Đang làm video để lưu…', async options => {
        const writer = await startWriter({ ...options, maxBytes: KEEP_LIMIT, most: KEEP_RATE });
        return { ...writer, take: canvas => canvas };
      })).file;
    } else {
      file = await new Promise((resolve, reject) => pictureOf(job).then(canvas => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh.'))), 'image/jpeg', 0.95), reject));
    }
  } catch (error) { failure = error; }
  release?.();
  $('modal').hidden = true;
  busy = false;
  if (draft?.kind === 'video') draft.media.element.play().catch(() => {});
  if (failure?.kind === 'cancelled') return toast('Đã hủy, chưa lưu gì.');
  try {
    if (failure) throw failure;
    await saveFile(fileName(file.type === 'video/mp4' ? 'mp4' : 'jpg'), file, file.type === 'video/mp4' ? 'Video' : 'Ảnh');
  } catch (error) {
    await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: 'Chưa lưu được', text: error?.message || 'Thử lại nhé.', actions: [['Đóng', true, 'primary']] });
  }
}
$('editorSave').onclick = keepCopy;

/** Ai sẽ thấy bài: { to, chip, text, crowd }. to là thứ gửi cho Locket. */
function audienceOf(target) {
  if (target === 'self') return { to: 'self', chip: '🔒 Chế độ: Chỉ mình tôi', text: 'cho chỉ mình bạn xem' };
  if (target === 'friends') return { to: 'friends', chip: '👥 Chế độ: Tất cả bạn bè', text: 'cho tất cả bạn bè' };
  const list = chosen(), crowd = crowdOf(list);
  return { to: list.map(friend => friend.uid), chip: `💌 Chế độ: ${list.length} bạn được chọn`, text: `cho ${crowdText(crowd)}. Những bạn khác không thấy bài này`, crowd };
}

/** Locket không nhận danh sách bạn được chọn nên ai cũng thấy bài: hỏi có xóa ngay không. Trả về true khi đã xóa. */
async function takeBack(id) {
  const about = { sticker: 'mua', around: ['may', 'sao'], tone: 'unknown' };
  if (!await ask({ ...about, title: 'Bài đang hiện với mọi người', text: 'Locket không nhận danh sách bạn bè bạn chọn, nên tất cả bạn bè đều thấy bài này. Không muốn vậy thì xóa ngay nhé, ảnh của bạn vẫn còn ở đây.', actions: [['Xóa bài ngay', true, 'primary'], ['Cứ để vậy', false]] })) return false;
  modalState({ ...about, sticker: 'thungrac', tone: 'working', title: 'Đang xóa bài…', text: 'Chờ mình một chút nhé.' });
  if (await erasePost(id)) {
    await ask({ sticker: 'thungrac', around: ['tim', 'sao', 'may'], title: 'Đã xóa bài', text: 'Bài đã được gỡ khỏi Locket. Ảnh của bạn vẫn còn ở màn chỉnh sửa.', actions: [['Về chỉnh sửa', true, 'primary']] });
    return true;
  }
  $('modal').hidden = true;
  if (locket.loggedIn) await ask({ ...about, title: 'Chưa xóa được bài', text: 'Tất cả bạn bè vẫn đang thấy bài này. Mở app Locket để xóa giúp nhé.', actions: [['Đã hiểu', true, 'primary']] });
  return false;
}

async function send() {
  if (busy || !draft) return;
  const job = jobNow();
  if (hollow(job)) return;
  const audience = audienceOf(job.style.target);
  if (!audience.to.length) return openSendTo(); // danh sách bạn bè vừa đổi, không còn ai trong nhóm đã chọn
  await Promise.all([motion.ready(job.style, job.motion, job.music?.clip), stickReady()]);
  if (busy || !draft || !$('modal').hidden) return; // bấm hai lần liền nhau
  previewPost(job);
  const yes = await ask({
    stage: 'photo', pals: true, title: 'Xác nhận đăng bài 💗',
    chip: audience.chip,
    text: `Bạn sắp gửi khoảnh khắc thật lên Locket ${audience.text}. Sẵn sàng chưa?`,
    note: job.kind === 'video' ? job.cover ? '🎬 Phim không có tiếng.' : printed(job) || isOn(job.look) || job.decor ? '🎬 Trang trí được in lên từng hình, video dài thì chờ lâu hơn một chút.' : ''
      : job.music ? `🎵 Đoạn lời dài ${minutes(job.music.clip.seconds)}, gửi dạng video không có tiếng.` : job.alive || job.motion ? '🎞️ Gửi dạng video 5 giây.' : '',
    actions: [['Đăng ngay ✨', true, 'primary'], ['Để mình xem lại', false]],
  });
  cancelAnimationFrame(previewFrame);
  if (!yes || busy || !draft) return;
  busy = true;
  draft.media.element.pause?.();
  const temps = [];
  const actor = locket.session.uid;
  const entry = history.start(actor, moving(job) || job.kind === 'video' ? 'video' : 'image', job.style.target, audience.crowd);
  paintHistoryCount();
  let stage = 'prepare', size = 0, clock = 0;
  const trail = []; // từng lần gửi hỏng: cách soạn, mã lỗi, mất mấy giây
  const trace = error => trail.push(`${locket.sent?.way || ''}${error.trace || error.status || error.kind || '?'}/${Math.round((performance.now() - clock) / 1000)}s`);
  let outcome, failure, posted = null, leaked = false;
  try {
    const files = await prepare(job, temps);
    size = files.video?.size || 0;
    const { id, everyone } = await locket.post({
      ...files, ...(files.video && spare(files, temps)), colors: [job.style.colorA, job.style.colorB], textColor: job.style.textColor, to: audience.to,
    }, next => {
      if ($('modal').dataset.stage !== 'flight') { modalState({ ...FLYING, step: 1 }); flight.start(); }
      stage = next;
      clock = performance.now();
      const uploading = next === 'upload';
      modalState({ ...FLYING, text: uploading ? 'Đang tải lên, đừng đóng app nhé 💗' : 'Sắp tới nơi rồi, đang gửi đi ✨', step: uploading ? 1 : 2 });
      flight.to(uploading ? 0.6 : 0.9);
    });
    posted = id;
    outcome = id ? 'confirmed' : 'unknown';
    leaked = everyone && job.style.target === 'some';
  } catch (error) {
    failure = error;
    if (stage === 'post') trace(error);
    outcome = stage === 'prepare' ? 'invalid_media' : stage === 'upload' || error.unsent || error.kind === 'auth' ? 'not_sent'
      : error.kind === 'rejected' && !(error.status >= 500) ? 'rejected' : 'unknown';
  }
  if (failure?.kind === 'cancelled') {
    history.remove(entry);
    paintHistoryCount();
    await Promise.all(temps.map(id => call('tempRemove', { id }).catch(() => {})));
    $('modal').hidden = true;
    busy = false;
    return toast('Đã hủy, bài của bạn vẫn còn đây.');
  }
  // Không nhận được câu trả lời rõ ràng thì tự tìm bài trên Locket. Máy chủ Locket báo lỗi mà bài chưa có thì tự gửi lại, mỗi lần đều tìm trước để không đăng trùng.
  let looked = false, tries = 1, stopped = false;
  const sleep = time => new Promise(resolve => setTimeout(resolve, time));
  const faulty = () => tries > 1 || failure?.status >= 500 || /^W5/.test(failure?.trace || '');
  while (outcome === 'unknown') {
    modalState({ ...FLYING, text: 'Locket chưa trả lời rõ, để mình xem bài tới nơi chưa…', step: 2 });
    const again = faulty() && tries <= RESEND.length && !stopped;
    for (const pause of again ? [1200, 3000] : [1200, 3000, 5000]) {
      await sleep(pause);
      try {
        const found = await locket.landed();
        looked = found === null;
        if (found) { posted = found; outcome = 'confirmed'; break; }
      } catch (_) { looked = false; }
    }
    if (outcome === 'confirmed' || !looked || !again) break;
    for (let left = RESEND[tries - 1]; left > 0 && !stopped; left--) {
      modalState({ ...FLYING, title: 'Máy chủ Locket đang lỗi, mình tự gửi lại nhé', text: `Gửi lại lần ${tries}/${RESEND.length} sau ${left} giây. Đừng đóng app nha 💗`, step: 2, cancel: () => { stopped = true; } });
      for (let i = 0; i < 5 && !stopped; i++) await sleep(200);
    }
    if (stopped) break;
    modalState({ ...FLYING, text: `Đang gửi lại lần ${tries}/${RESEND.length} ✨`, step: 2 });
    tries++;
    clock = performance.now();
    try {
      const { id, everyone } = await locket.again(tries - 1);
      failure = null;
      if (id) { posted = id; outcome = 'confirmed'; leaked = everyone && job.style.target === 'some'; }
    } catch (error) {
      if (error.skipped && error.kind !== 'auth') { trail.push(`${locket.sent.way}–`); continue; }
      failure = error;
      trace(error);
      if (error.unsent || error.kind === 'auth') outcome = 'not_sent';
      else if (error.kind === 'rejected' && !(error.status >= 500) && !size) outcome = 'rejected'; // video thì còn cách soạn khác để thử
    }
  }
  history.finish(entry, outcome);
  if (outcome === 'confirmed' || outcome === 'unknown') feedStale();
  if (outcome === 'confirmed') { modalState({ ...FLYING, text: 'Tới nơi rồi!', step: 2 }); await flight.dock(); } else flight.stop();
  paintHistoryCount();
  await Promise.all(temps.map(id => call('tempRemove', { id }).catch(() => {})));
  busy = false;
  if (failure?.kind === 'auth') return sessionExpired();

  if (outcome === 'confirmed') {
    if (leaked) {
      if (await takeBack(posted)) return draft?.kind === 'video' && draft.media.element.play().catch(() => {});
    } else burst();
    for (;;) {
      const next = await ask({ stage: 'flight', tone: 'success', pals: true, title: 'Đăng thành công rồi nè! 💖', text: 'Khoảnh khắc của bạn đã tới Locket. Mở Locket để xem nhé! ✨', note: trail.length ? `Máy chủ Locket đã xác nhận. Mã: ${trail.join(' ')} → ${locket.sent.way}` : 'Máy chủ Locket đã xác nhận.', actions: [['Tuyệt vời 💗', false, 'primary'], ['Lưu về máy', 'save'], ['Đăng lại kiểu khác', true]] });
      if (!next) return enterHome(false);
      if (next === true) break;
      await keepCopy();
    }
  } else {
    const uncertain = outcome === 'unknown';
    const retry = await ask({
      icon: '🤔', sticker: uncertain ? '' : 'mua', tone: uncertain ? 'unknown' : 'error', pals: true,
      title: looked && faulty() ? 'Máy chủ Locket đang lỗi' : looked ? 'Chưa thấy bài trên Locket' : uncertain ? 'Chưa chắc đã gửi' : 'Ôi, chưa gửi được rồi!',
      text: looked && faulty() ? `${tries > 1 ? `Mình đã gửi ${tries} lần mà Locket vẫn chưa nhận.` : 'Locket chưa nhận bài này.'} Bài chưa lên, bạn đợi vài phút rồi bấm Gửi lại nhé.` : looked ? 'Lúc đăng không nhận được trả lời rõ ràng. Mình đã xem lại mấy lần mà chưa thấy bài, bạn gửi lại được nhé.' : uncertain ? 'Hãy mở Locket kiểm tra trước khi thử lại, để không đăng trùng.' : 'Bài của bạn vẫn còn đây, thử lại nhé 💫',
      note: uncertain ? `Mã: ${failure ? [trail.join(' '), failure.detail, size && `video ${(size / 1e6).toFixed(1)} MB`].filter(Boolean).join(' · ') : 'không có mã bài'}` : (failure?.message || 'Thử lại sau nhé.'),
      actions: looked ? [['Gửi lại', true, 'primary'], ['Để sau', false]] : uncertain ? [['Đã hiểu', false, 'primary'], ['Tôi đã kiểm tra, gửi lại', true]] : [['Thử lại', true, 'primary'], ['Đóng', false]],
    });
    if (retry) return send();
  }
  if (draft?.kind === 'video') draft.media.element.play().catch(() => {});
}
$('send').onclick = send;

/* ---------- PhotoBooth ---------- */
initBooth({
  use: media => { openEditor({ kind: 'booth', media }); },
  close: () => enterHome(false),
});
const toBooth = () => { closeSheets(); stopCamera(); openBooth(); paintDuoCard(); };
$('boothOpen').onclick = toBooth;

/* ---------- Tin nhắn ---------- */
const people = { locket, friends: () => account.friends, me: () => account, waiting: () => account.waiting, expired: sessionExpired };
initPeople(people);
initChat({ ...people, home: () => enterHome(false), spotted: spotInvite, inviteIn, openInvite });
initDuo({
  ...people, stopCamera, booth: toBooth, home: () => enterHome(false),
  use: media => openEditor({ kind: 'booth', media }),
  // Đang chụp, đang soạn bài hay đang nhắn tin thì không bật hộp thoại chen ngang.
  idle: () => !filming && !counting && !busy && $('modal').hidden && $('backdrop').hidden && (/^(home|feed|chats)$/.test(document.body.dataset.screen) || (document.body.dataset.screen === 'booth' && $('boothEditor').hidden)),
});
initBell({ ...people, site, changed: paintBell }, duoHeard);
initRecap({
  ...people, stopCamera, home: () => enterHome(false), keepLit, progress: (title, text) => progressBar({ keep: true }, title, text),
  use: async ({ blob, cover }) => openEditor({ kind: 'video', blob, media: await loadVideo(blob), ready: cover }),
});
initFeed({
  ...people, chat: openChat, pickEmoji, glanced: paintWidget,
  camera: on => { if (!on) stopCamera(); else if (!camera.on) startCamera(); },
  idle: () => !filming && !counting && !busy && $('modal').hidden && $('backdrop').hidden,
  unhold: () => clearTimeout(holdTimer), // vuốt lên từ nút chụp thì không tính là giữ để quay
  home() { show('home'); paintHistoryCount(); paintMode(); if (!camera.on) startCamera(); },
});
// Chạm vào tiện ích lúc đang soạn hay đang đăng bài thì không giật người dùng sang chỗ khác.
initWidget({ ...people, glance: feedGlance, openFeed: () => { if (/^(home|feed|chats?)$/.test(document.body.dataset.screen) && !filming && !counting && !busy) openFeed(); } });
watchPeople(paintWidget);
initSendTo({ actor: () => locket.session?.uid || '', friends: () => account.friends, waiting: () => account.waiting, done: () => { style.target = 'some'; paintStyle(); } });
initStreak({ locket, talks, listed, friend: uid => account.friends.find(friend => friend.uid === uid), chat: uid => { stopCamera(); openChat(uid); } });
initFriends({
  ...people, account: () => account, feed: openFeed, chat: uid => { stopCamera(); openChat(uid); },
  join({ uid, name, first, username, picture, avatar }) {
    if (!account.friends.some(friend => friend.uid === uid)) setFriends([{ uid, since: new Date().toISOString(), name, first, username, picture, avatar, loaded: true }, ...account.friends]);
    if (picture && !avatar) locket.image(picture).then(image => putFriend(uid, { avatar: image })).catch(() => {});
    feedStale();
  },
  part(uid) { setFriends(account.friends.filter(friend => friend.uid !== uid)); feedForget(uid); },
});
const toChats = () => { stopCamera(); openChats(); };
$('chatsOpen').onclick = toChats;

/* ---------- Lịch sử ---------- */
let historyShown = 20;
function paintHistoryCount() {
  $('historyCount').textContent = locket.session ? Math.min(history.list(locket.session.uid).length, 999) : 0;
}
const GOOD = ['confirmed'], BAD = ['rejected', 'not_sent', 'invalid_media'];
const icon = name => { const box = el('span', { className: 'svg' }); box.innerHTML = `<svg><use href="#i-${name}"/></svg>`; return box; };
/** Bài gửi cho ai: riêng nhóm tự chọn thì ghi tên vài người. */
const toName = row => (row.crowd ? `${row.crowd.names.slice(0, 2).join(', ')}${row.crowd.count > 2 ? ` +${row.crowd.count - 2}` : ''}` : RECIPIENTS[row.recipient] || 'Bạn bè');
const kindName = row => (row.media === 'video' ? 'Video' : 'Ảnh');

function historyCard(row) {
  const tone = GOOD.includes(row.outcome) ? 'good' : BAD.includes(row.outcome) ? 'bad' : 'unsure';
  const card = el('article', { className: `entry ${tone}` },
    el('span', { className: 'entry-icon' }, stickerImage(row.media === 'video' ? 'phim' : 'mayanh')),
    el('div', { className: 'entry-text' },
      el('strong', { textContent: kindName(row) }),
      el('span', { className: 'entry-to' }, icon({ self: 'lock', one: 'chat', some: 'pick' }[row.recipient] || 'friends'), el('b', { textContent: toName(row) })),
      el('time', { textContent: clock(new Date(row.at)) }),
      el('small', { className: 'entry-state', textContent: OUTCOMES[row.outcome] || 'Chưa xác định' })));
  if (row.outcome !== 'sending') card.append(el('button', { type: 'button', className: 'entry-delete', ariaLabel: `Xóa lượt ${kindName(row)} lúc ${clock(new Date(row.at))}`, onclick: () => removeEntry(row, card) }, icon('trash')));
  return card;
}

function paintHistory() {
  const rows = history.list(locket.session.uid);
  const nodes = [];
  let day = '';
  for (const row of rows.slice(0, historyShown)) {
    const name = dayOf(new Date(row.at));
    if (name !== day) { day = name; nodes.push(el('h4', { className: 'entry-day', textContent: name })); }
    nodes.push(historyCard(row));
  }
  $('historyList').replaceChildren(...nodes);
  const count = list => rows.filter(row => list.includes(row.outcome)).length;
  $('statAll').textContent = rows.length;
  $('statGood').textContent = count(GOOD);
  $('statBad').textContent = rows.length - count(GOOD) - count(['sending']);
  $('historyStats').hidden = !rows.length;
  $('historyEmpty').hidden = rows.length > 0;
  $('historyState').textContent = rows.length ? '' : 'Chưa có lượt gửi nào.';
  $('historyMore').hidden = rows.length <= historyShown;
  $('historyClear').hidden = !rows.length;
}

async function removeEntry(row, card) {
  const yes = await ask({
    sticker: 'thungrac', around: ['mayanh', 'may', 'sao', 'tim', 'no'], title: 'Xóa lượt này nhé?',
    chip: `${kindName(row)} · ${toName(row)} · ${clock(new Date(row.at))}, ${dayOf(new Date(row.at)).toLowerCase()}`,
    text: 'Chỉ xóa khỏi danh sách này, bài trên Locket vẫn còn. Muốn xóa hẳn thì mở bài đó rồi bấm thùng rác.',
    actions: [['Xóa lượt này', true, 'primary'], ['Giữ lại', false]],
  });
  if (!yes) return;
  history.remove(row.id);
  card.classList.add('gone');
  await wait(calm() ? 0 : 240);
  paintHistory();
  paintHistoryCount();
}

function openHistory() { historyShown = 20; paintHistory(); openSheet('historySheet'); }
$('historyOpen').onclick = openHistory;
$('historyMore').onclick = () => { historyShown += 20; paintHistory(); };
$('historyClear').onclick = async () => {
  const total = history.list(locket.session.uid).length;
  const yes = await ask({
    sticker: 'thungrac', around: ['mua', 'phim', 'mayanh', 'sao', 'may', 'gau'], title: 'Xóa tất cả lịch sử?', chip: `${total} lượt gửi`,
    text: 'Danh sách trong app sẽ trống trơn và không lấy lại được. Bài trên Locket vẫn còn.', actions: [['Xóa tất cả', true, 'primary'], ['Giữ lại', false]],
  });
  if (yes) history.clear(locket.session.uid);
  paintHistoryCount();
  paintHistory();
};

/* ---------- Menu, bạn bè, QR ---------- */
$('themeOpen').onclick = () => openSheet('themeSheet');
$('themeDone').onclick = closeSheets;
$('menuOpen').onclick = $('accountOpen').onclick = () => { openSheet('menuSheet'); paintMenuMini(); };
$('friendsOpen').onclick = openFriends;
$('friendsReload').onclick = loadAccount;
$('menuSheet').onclick = async event => {
  const action = event.target.closest('[data-menu]')?.dataset.menu;
  if (!action) return;
  closeSheets();
  if (action === 'theme') openSheet('themeSheet');
  if (action === 'booth') toBooth();
  if (action === 'recap') openRecap();
  if (action === 'chats') toChats();
  if (action === 'feed') openFeed();
  if (action === 'widget') openWidget();
  if (action === 'history') openHistory();
  if (action === 'friends') openFriends();
  if (action === 'qr') openSheet('qrSheet');
  if (action === 'reload') { loadAccount(); toast('Đang tải lại tài khoản…'); }
  if (action === 'bell') openBell();
  if (action === 'update') await checkUpdate();
  if (action === 'logout') {
    const yes = await ask({ sticker: 'tho', around: ['tim', 'may', 'sao', 'bong'], title: 'Đăng xuất?', text: 'Phiên đăng nhập trên máy này sẽ bị xóa.', actions: [['Đăng xuất', true, 'primary'], ['Ở lại', false]] });
    if (!yes) return;
    modalState({ sticker: 'tho', around: ['tim', 'may', 'sao', 'bong'], tone: 'working', title: 'Đang đăng xuất…' });
    await stopBell();
    await locket.logout();
    toLogin();
  }
};

/* ---------- Cập nhật trong app ---------- */
async function checkUpdate() {
  if (busy) return;
  const close = [['Đóng', false, 'primary']];
  modalState({ sticker: 'tenlua', around: ['sao', 'may', 'trang'], tone: 'working', title: 'Đang kiểm tra…' });
  try {
    const info = await call('updateCheck');
    if (info.latest <= info.current) return void await ask({ sticker: 'axo', around: ['may', 'dau', 'sao', 'tim', 'no', 'meo'], tone: 'success', title: 'Đang là bản mới nhất', chip: `Bản ${info.current}`, text: 'App của bạn xinh sẵn rồi, không cần làm gì thêm 💗', actions: close });
    if (info.needsApp) return void await ask({ sticker: 'qua', around: ['gau', 'sao', 'tenlua', 'may'], title: 'Cần cài IPA mới', text: `Bản ${info.latest} có thay đổi phần iOS. Tải IPA mới rồi cài đè, không cần xóa app.`, actions: close });
    const size = info.size > 1048576 ? `${(info.size / 1048576).toFixed(1)} MB` : `${Math.ceil(info.size / 1024)} KB`;
    const yes = await ask({ sticker: 'qua', around: ['meo', 'bong', 'sao', 'dau', 'tim', 'no'], title: `Có bản mới (${info.latest})`, text: info.notes, note: `Tối đa ${size}, chỉ tải phần thay đổi.`, actions: [['Cập nhật', true, 'primary'], ['Để sau', false]] });
    if (!yes) return;
    modalState({ sticker: 'tenlua', around: ['sao', 'may', 'trang', 'tim'], title: 'Đang tải bản mới…', text: 'Giữ app mở nhé.', tone: 'working' });
    await call('updateApply');
    modalState({ sticker: 'tenlua', around: ['sao', 'may', 'trang', 'tim'], tone: 'working', title: 'Đang mở bản mới…' });
  } catch (error) {
    await ask({ sticker: 'mua', around: ['may', 'sao'], tone: 'error', title: 'Chưa cập nhật được', text: error?.message || 'Thử lại sau.', actions: close });
  }
}

const savedQr = (() => { try { return localStorage.getItem('qr'); } catch (_) { return null; } })();
if (savedQr) $('qrImage').src = savedQr;
$('qrChange').onclick = () => $('qrInput').click();
$('qrInput').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const media = await loadImage(file);
    const scale = Math.min(1, 900 / Math.max(media.width, media.height));
    const canvas = canvasOf(Math.round(media.width * scale), Math.round(media.height * scale));
    canvas.getContext('2d').drawImage(media.element, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/png');
    $('qrImage').src = data;
    localStorage.setItem('qr', data);
  } catch (error) { toast(error.message || 'Chưa lưu được ảnh QR.'); }
};

/* ---------- Bàn phím iOS ---------- */
window.visualViewport?.addEventListener('resize', () => {
  const height = Math.round(innerHeight - visualViewport.height);
  const typing = height > 120;
  document.documentElement.style.setProperty('--kb', `${typing ? height : 0}px`);
  document.body.classList.toggle('typing', typing);
  if (typing) setTimeout(() => { window.scrollTo(0, 0); document.activeElement?.scrollIntoView({ block: 'nearest' }); }, 60);
});

/* ---------- Khởi động ---------- */
initTheme();
try { localStorage.removeItem('chatphoto.v2'); } catch (_) { /* dấu vết của chức năng đã gỡ */ }
(async () => {
  history.recover();
  let restored = false;
  try { restored = await locket.restore(); } catch (_) { /* coi như chưa đăng nhập */ }
  if (restored) enterHome(); else { show('login'); resetWidget(); }
  // Báo cho phần iOS biết bản này chạy được, để nó xóa bản cũ. Không báo thì nó tự quay lại.
  try { $('versionLabel').textContent = `Bản ${(await call('updateReady')).build}`; } catch (_) { /* không có phần iOS */ }
})();

