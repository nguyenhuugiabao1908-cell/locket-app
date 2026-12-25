// Chỉ chèn vào khi thử trên máy ảo: tự đăng nhập tài khoản giả, tự bấm quay, và ghi lại lúc nào bong bóng hiện.
(() => {
  const from = performance.now(), run = Math.random().toString(36).slice(2, 5), $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms));
  const say = text => navigator.sendBeacon('/thu-log', `${run} ${String(Math.round(performance.now() - from)).padStart(6)} ${text}`);
  const until = async (test, limit = 40000) => { const end = performance.now() + limit; while (performance.now() < end) { try { if (test()) return true; } catch (_) { /* chưa có */ } await wait(120); } say('HẾT GIỜ ' + test); return false; };
  const shown = id => $(id) && !$(id).hidden;
  let turn = 0; try { turn = Number(localStorage.getItem('thu') || 0) + 1; localStorage.setItem('thu', turn); } catch (_) { /* không sao */ }
  say(`MỞ lần ${turn} standalone=${navigator.standalone} ${innerWidth}x${innerHeight} màn ${screen.width}x${screen.height} ${navigator.language} | ${navigator.userAgent.slice(-60)}`);
  addEventListener('error', event => say('LỖI ' + event.message)); addEventListener('unhandledrejection', event => say('LỖI hứa ' + (event.reason?.message || event.reason)));
  navigator.mediaDevices.dauThu = 1; // xem Safari có làm mất thứ gắn thêm vào đối tượng này không
  const real = MediaDevices.prototype.getUserMedia;
  const mine = MediaDevices.prototype.getUserMedia = function (want) {
    const at = performance.now(), what = want.video ? 'camera' : 'micro', took = () => Math.round(performance.now() - at), request = real.call(this, want);
    navigator.permissions.query({ name: want.video ? 'camera' : 'microphone' }).then(state => say(`xin ${what}: ${state.state} (dấu còn: ${navigator.mediaDevices.dauThu === 1}, đã vá: ${MediaDevices.prototype.getUserMedia.name === 'getUserMedia' && MediaDevices.prototype.getUserMedia !== mine})`));
    request.then(() => say(`  ${what} ĐƯỢC sau ${took()}ms`), error => say(`  ${what} KHÔNG ${error.name} sau ${took()}ms`));
    return request;
  };
  let last = 'không';
  const look = () => {
    const node = $('permit'), now = !node || node.hidden ? 'không' : node.classList.contains('gone') ? 'đang cất' : 'HIỆN';
    if (now === last) return;
    last = now;
    const say2 = () => { const box = node.getBoundingClientRect(); say(`  bong bóng: ${now}${now === 'HIỆN' ? ` ở ${Math.round(box.left)},${Math.round(box.top)} tới ${Math.round(box.bottom)}, an toàn ${getComputedStyle(document.documentElement).getPropertyValue('--top')}` : ''}`); };
    if (now === 'HIỆN') setTimeout(say2, 500); else say2();
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  const ready = () => $('camera').videoWidth > 0 && shown('home');
  const record = async name => {
    await until(ready); await wait(900);
    say(`bấm quay (${name})`); document.querySelector('#modes [data-mode=video]').click(); await wait(300); $('shutter').click();
    if (!await until(() => $('home').classList.contains('recording'))) return;
    await wait(1600); $('shutter').click();
    if (await until(() => shown('editor'))) { say(`  quay xong (${name})`); await wait(1200); $('editorClose').click(); }
  };
  addEventListener('DOMContentLoaded', async () => {
    for (const image of document.querySelectorAll('.art img')) image.src = 'img/nd/meo.webp'; // ảnh thật không cần có trong ảnh chụp thử
    if (navigator.standalone !== true) { await wait(2500); say('trong thẻ Safari, xin micro'); navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => {}); return; }
    await until(() => shown('login') || shown('home'));
    if (shown('login')) { for (const [id, value] of [['email', 'baonguyen@example.com'], ['password', 'dung-mat-khau']]) { $(id).value = value; $(id).dispatchEvent(new Event('input', { bubbles: true })); } $('loginButton').click(); say('đăng nhập'); }
    if (!await until(() => shown('home'))) return;
    say('vào màn chụp');
    if (turn === 1) return;
    await record('lần đầu'); await record('lần hai');
    say('XONG KỊCH BẢN');
  });
})();
