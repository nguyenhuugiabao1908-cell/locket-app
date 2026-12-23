// Camera dùng chung cho màn chụp chính và PhotoBooth, có zoom 0.5x đến 6x.
import { canvasOf } from './media.js';
import { el } from './ui.js';

const SIZE = { width: { ideal: 1440 }, height: { ideal: 1440 } };
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/*
 * iPhone có nhiều ống kính sau. "main" là camera ghép (kép, bộ ba) tự chuyển ống kính khi zoom và lùi được tới 0.5x;
 * máy không có thì dùng riêng ống góc siêu rộng ("ultra") cho mức 0.5x.
 */
const KEY = 'cam.back.v1';
const back = (() => { try { return { main: null, ultra: null, known: false, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (_) { return { main: null, ultra: null, known: false }; } })();
// Chỉ ghi nhớ khi tìm thấy ống góc rộng; không thấy thì lần mở app sau tìm lại.
const remember = values => { Object.assign(back, values); try { if (back.main || back.ultra) localStorage.setItem(KEY, JSON.stringify(back)); else localStorage.removeItem(KEY); } catch (_) { /* tìm lại lần sau */ } };

const open = (deviceId, facingMode) => navigator.mediaDevices.getUserMedia({ video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode }), ...SIZE }, audio: false });
const stopAll = stream => stream?.getTracks().forEach(track => track.stop());
/** Khoảng zoom của phần cứng, nếu trình duyệt cho chỉnh. */
function rangeOf(track) {
  try { const zoom = track.getCapabilities?.().zoom; return zoom && zoom.min <= 1 && zoom.max >= 1 ? { min: zoom.min, max: zoom.max } : null; } catch (_) { return null; }
}

/** Tìm ống kính góc rộng một lần. Trả về luồng nên dùng (có thể là luồng mới). */
async function learnBack(stream, alive) {
  const now = stream.getVideoTracks()[0];
  if (rangeOf(now)?.min < 1) { remember({ main: now.getSettings().deviceId || null, known: true }); return stream; }
  const current = now.getSettings().deviceId;
  const others = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId && d.deviceId !== current && !/front|trước|facetime/i.test(d.label));
  if (!others.length) { remember({ known: true }); return stream; }
  // Camera ghép và ống siêu rộng được thử trước.
  const rank = d => (/triple|dual wide|bộ ba|ba ống|kép rộng|kép góc rộng/i.test(d.label) ? 0 : /ultra|siêu rộng|cực rộng/i.test(d.label) ? 1 : 2);
  others.sort((a, b) => rank(a) - rank(b));
  let ultra = others.find(d => rank(d) === 1)?.deviceId || null;
  stopAll(stream);
  for (const device of others.slice(0, 5)) {
    if (!alive()) return null;
    if (device.deviceId === ultra) continue;
    try {
      const next = await open(device.deviceId);
      const track = next.getVideoTracks()[0];
      if (track.getSettings().facingMode !== 'user' && rangeOf(track)?.min < 1) { remember({ main: device.deviceId, known: true }); return next; }
      stopAll(next);
    } catch (_) { /* ống kính này không mở được, thử cái khác */ }
  }
  remember({ main: null, ultra, known: true });
  return open(current, 'environment').catch(() => open(null, 'environment'));
}

export function createCamera(video, { onStart = () => {}, onError = () => {}, onZoom = () => {} } = {}) {
  let stream = null, request = 0, on = false;
  let zoom = 1, range = null, base = 1, digital = 1;   // zoom = base × phần cứng × digital
  let wanted = null, applying = false;
  const release = () => { stopAll(stream); stream = null; };
  const api = {
    facing: 'user',
    get ready() { return Boolean(stream && video.videoWidth); },
    /** Đang bật hoặc đang mở dở. */
    get on() { return on; },
    /** Đổi mỗi lần bật, tắt hoặc đổi camera; dùng để bỏ việc đang dở. */
    get token() { return request; },
    get zoom() { return zoom; },
    get min() { return api.facing === 'user' ? 1 : range?.min < 1 ? range.min : back.ultra ? 0.5 : 1; },
    get max() { return api.facing === 'user' ? 3 : 6; },
    get levels() { return [...(api.min < 1 ? [api.min] : []), 1, 2, ...(api.facing === 'user' ? [] : [3])]; },
    async start(keep = 1) {
      const mine = ++request, alive = () => mine === request;
      on = true;
      release();
      applying = false;
      wanted = null;
      onStart();
      const rear = api.facing === 'environment';
      const ultra = rear && keep < 1 && !back.main && back.ultra;
      try {
        let next;
        try { next = await open(rear ? ultra || back.main : null, api.facing); } catch (error) {
          if (!rear || !(ultra || back.main)) throw error;
          remember({ main: null, ultra: null, known: false }); // mã ống kính cũ không còn đúng
          next = await open(null, api.facing);
        }
        if (alive() && rear && !back.known) next = await learnBack(next, alive);
        if (!alive() || !next) return stopAll(next);
        stream = next;
        range = rangeOf(next.getVideoTracks()[0]);
        base = ultra ? 0.5 : 1;
        digital = 1;
        zoom = keep;
        video.srcObject = next;
        video.classList.toggle('mirror', !rear);
        paint();
        await video.play().catch(() => {});
        if (alive()) await api.setZoom(keep);
      } catch (_) {
        if (alive()) onError();
      }
    },
    stop() {
      request++;
      on = false;
      release();
      video.srcObject = null;
    },
    flip() {
      api.facing = api.facing === 'user' ? 'environment' : 'user';
      return api.start();
    },
    async setZoom(value) {
      if (!stream) return;
      zoom = clamp(value, api.min, api.max);
      onZoom(zoom);
      // Máy không có camera ghép: đổi hẳn sang ống siêu rộng khi xuống dưới 1x.
      if (api.facing === 'environment' && !(range?.min < 1) && back.ultra && (zoom < 1) !== (base < 1)) return api.start(zoom);
      wanted = zoom;
      if (applying) return;
      applying = true;
      const mine = request;
      while (wanted !== null && mine === request) {
        const goal = wanted / base;
        wanted = null;
        let lens = range ? clamp(goal, range.min, range.max) : 1;
        if (range) {
          try { await stream.getVideoTracks()[0].applyConstraints({ ...SIZE, advanced: [{ zoom: lens }] }); } catch (_) { range = range.min < 1 ? range : null; lens = 1; }
        }
        if (mine !== request) return;
        digital = Math.max(1, goal / lens);
        paint();
      }
      if (mine === request) applying = false;
    },
    /** Phần khung hình đang thấy: zoom số thì chỉ lấy phần giữa. */
    view() {
      const w = video.videoWidth / digital, h = video.videoHeight / digital;
      return { x: (video.videoWidth - w) / 2, y: (video.videoHeight - h) / 2, width: w, height: h };
    },
    /** Chụp khung hình hiện tại, lật gương như đang thấy. square: cắt vuông ở giữa. */
    grab(square) {
      const view = api.view();
      const side = Math.min(view.width, view.height);
      const [w, h] = square ? [side, side] : [view.width, view.height];
      const scale = Math.max(Math.min(1, 1440 / Math.min(w, h)), Math.min(1080 / Math.min(w, h), 2)); // zoom số thì phóng lên cho đủ cỡ
      const shot = canvasOf(Math.round(w * scale), Math.round(h * scale));
      const ctx = shot.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (api.facing === 'user') { ctx.translate(shot.width, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, view.x + (view.width - w) / 2, view.y + (view.height - h) / 2, w, h, 0, 0, shot.width, shot.height);
      return { element: shot, width: shot.width, height: shot.height };
    },
  };
  function paint() {
    video.style.transform = `${api.facing === 'user' ? 'scaleX(-1) ' : ''}scale(${digital})`;
    onZoom(zoom);
  }
  return api;
}

const label = value => `${Number(value.toFixed(1))}`;

/** Hàng nút 0.5 · 1× · 2 · 3 và chụm hai ngón trên khung ngắm. Trả về hàm vẽ lại, đưa vào onZoom. */
export function zoomBar(bar, frame, getCamera) {
  const touches = new Map();
  frame.addEventListener('pointerdown', event => { if (!event.target.closest('button')) touches.set(event.pointerId, [event.clientX, event.clientY]); });
  frame.addEventListener('pointermove', event => {
    const before = touches.get(event.pointerId);
    if (!before) return;
    const now = [event.clientX, event.clientY];
    if (touches.size === 2) {
      const other = [...touches].find(([id]) => id !== event.pointerId)[1];
      const was = Math.hypot(before[0] - other[0], before[1] - other[1]);
      if (was > 0) getCamera().setZoom(getCamera().zoom * Math.hypot(now[0] - other[0], now[1] - other[1]) / was);
    }
    touches.set(event.pointerId, now);
  });
  for (const name of ['pointerup', 'pointercancel', 'pointerleave']) frame.addEventListener(name, event => touches.delete(event.pointerId));
  return zoom => {
    const { levels } = getCamera();
    if (bar.children.length !== levels.length) {
      bar.replaceChildren(...levels.map(level => el('button', { type: 'button', ariaLabel: `Zoom ${label(level)}x`, onclick: () => getCamera().setZoom(level) })));
    }
    const active = levels.reduce((best, level, i) => (zoom >= level - 0.04 ? i : best), 0);
    levels.forEach((level, i) => {
      bar.children[i].textContent = i === active ? `${label(zoom)}×` : label(level);
      bar.children[i].setAttribute('aria-pressed', String(i === active));
    });
  };
}
