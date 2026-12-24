// Mở cả app bằng WebKit thật (bộ máy của iPhone) với Locket giả: dán sticker, vẽ tay, rồi làm phim Nhìn lại và đọc lại video vừa ghép.
// Cần: python3 -m http.server 8799 -d www. Chạy từ thư mục gốc: swiftc tests/webkit-studio.swift -o /tmp/studio && /tmp/studio studio-webkit.jpg
import AppKit
import AVFoundation
import WebKit

func note(_ text: String) { print("::notice title=Sticker va phim bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Sticker va phim bang WebKit::\(text)"); exit(1) }

let script = """
const $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms)), good = [], bad = [], info = {};
const until = async (name, test, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) { good.push(name); return true; } await wait(60); } bad.push(name); return false; };
const check = (name, ok, more = '') => (ok ? good : bad).push(name + (ok ? '' : ' ' + more));
window.addEventListener('error', event => bad.push('lỗi JS: ' + event.message)); window.addEventListener('unhandledrejection', event => bad.push('lỗi JS: ' + (event.reason?.message || event.reason)));
const board = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** Ảnh có vân như ảnh chụp thật, mỗi số một màu. */
const photo = n => { const c = board(1080), x = c.getContext('2d'), sky = x.createLinearGradient(0, 0, 400, 1080); sky.addColorStop(0, `hsl(${n * 47 % 360} 55% 68%)`); sky.addColorStop(1, `hsl(${(n * 47 + 60) % 360} 45% 38%)`); x.fillStyle = sky; x.fillRect(0, 0, 1080, 1080); let s = n * 7919 + 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { x.fillStyle = `hsl(${(n * 47 + r() * 80) % 360} ${30 + r() * 40}% ${25 + r() * 55}% / .5)`; x.beginPath(); x.ellipse(r() * 1080, r() * 1080, 4 + r() * 36, 3 + r() * 18, r() * 3, 0, 7); x.fill(); } return c; };
const jpeg = c => new Promise(done => c.toBlob(done, 'image/jpeg', 0.9)), text = blob => new Promise(done => { const reader = new FileReader(); reader.onload = () => done(reader.result.split(',')[1]); reader.readAsDataURL(blob); });
const give = (id, ...files) => { const box = new DataTransfer(); for (const file of files) box.items.add(file); $(id).files = box.files; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
const ink = () => { const d = $('decorCanvas').getContext('2d').getImageData(0, 0, 1080, 1080).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 30) n++; return n; };
const modal = title => () => !$('modal').hidden && $('modalTitle').textContent.includes(title);

/* ---------- Sticker và vẽ tay ---------- */
await until('mở app', () => !$('login').hidden);
$('email').value = 'a@b.com'; $('password').value = 'dung-mat-khau'; $('loginButton').click(); await until('đăng nhập', () => !$('home').hidden);
give('imageInput', new File([await jpeg(photo(3))], 'a.jpg', { type: 'image/jpeg' })); await until('mở ảnh', () => !$('editor').hidden);
$('caption').value = 'Dán thử nè'; $('caption').dispatchEvent(new Event('input')); document.querySelector('[data-tab=stick]').click(); await until('bảng sticker', () => document.querySelectorAll('#stamps [data-stamp]').length === 88);
const stage = $('stage'), at = (x, y) => { const b = stage.getBoundingClientRect(); return { clientX: b.left + x * b.width / 1080, clientY: b.top + y * b.width / 1080 }; };
const touch = (type, id, x, y) => stage.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true, cancelable: true, isPrimary: id === 11, buttons: type === 'pointerup' ? 0 : 1, ...at(x, y) }));
stage.setPointerCapture = () => {}; // sự kiện tự tạo thì không có ngón tay thật để giữ
const drag = async points => { touch('pointerdown', 11, ...points[0]); for (const p of points.slice(1)) { touch('pointermove', 11, ...p); await wait(12); } touch('pointerup', 11, ...points.at(-1)); await wait(60); };
let before = 0; const stamp = async (name, to) => { document.querySelector(`#stamps [data-stamp=${name}]`).click(); await wait(500); const b = $('stickBox'), m = new DOMMatrix(getComputedStyle(b).transform), k = 1080 / stage.clientWidth; await drag([[m.e * k + b.offsetWidth * k / 2, m.f * k + b.offsetHeight * k / 2], [(to[0] + 540) / 2, (to[1] + 470) / 2], to]); const now = ink(); check('dán ' + name, now > before + 3000, now + '/' + before); before = now; };
await stamp('taimeo', [540, 210]); await stamp('gau', [230, 820]); await stamp('lixi', [860, 830]);
touch('pointerdown', 11, 800, 830); touch('pointerdown', 12, 920, 830); for (let i = 1; i <= 8; i++) { touch('pointermove', 11, 800 - i * 6, 830 + i * 4); touch('pointermove', 12, 920 + i * 6, 830 - i * 4); await wait(12); } touch('pointerup', 12, 968, 798); touch('pointerup', 11, 752, 862); await wait(80);
{ const now = ink(); check('chụm hai ngón thì to ra', now > before + 4000, now + '/' + before); before = now; }
document.querySelector('[data-tool=draw]').click(); const pens = [...document.querySelectorAll('#pens button')].map(b => b.dataset.pen);
for (const [n, pen] of pens.slice(0, -1).entries()) { document.querySelectorAll('#penColors button')[n * 2 + 1].click(); document.querySelector(`#pens [data-pen=${pen}]`).click(); await drag(Array.from({ length: 16 }, (_, i) => [330 + i * 30, 400 + n * 52 + (i % 2 ? 12 : -12)])); const now = ink(); check('bút ' + pen, now > before + 900, now + '/' + before); before = now; }
document.querySelector('[data-tool=stick]').click();
{ const cut = board(300, 200), x = cut.getContext('2d'); x.fillStyle = '#14c85a'; x.beginPath(); x.arc(150, 100, 80, 0, 7); x.fill(); give('stickInput', new File([await new Promise(done => cut.toBlob(done, 'image/png'))], 'cat.png', { type: 'image/png' })); await until('ảnh tách nền từ máy', () => ink() > before + 5000); await wait(450); }
$('stickUndo').click(); await wait(80); check('hoàn tác', Math.abs(ink() - before) < 60, ink() + '/' + before);
const shown = board(1080), sx = shown.getContext('2d'); for (const id of ['stageCanvas', 'decorCanvas', 'pillCanvas']) sx.drawImage($(id), 0, 0, 1080, 1080);
$('editorSave').click(); await until('lưu ảnh', () => __mock.file?.filename.endsWith('.jpg')); const saved = new Image(); saved.src = 'data:image/jpeg;base64,' + __mock.file.data; await saved.decode();
const small = (source, side = 90) => { const c = board(side), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, side, side); return x.getImageData(0, 0, side, side).data; }, gap = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return sum / (a.length * 0.75); };
{ const flat = board(1080); flat.getContext('2d').drawImage(saved, 0, 0, 1080, 1080); const far = gap(small(shown), small(flat)); check('ảnh lưu ra đúng như đang thấy', far < 2.5, far.toFixed(1)); } // vẽ ra cùng cỡ trước, vì WebKit thu nhỏ ảnh JPEG và canvas theo hai cách khác nhau
$('editorClose').click(); await until('về màn chụp', () => !$('home').hidden);

/* ---------- Nhìn lại ---------- */
const now = Date.now(), year = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear(), first = +new Date(year, 0, 1), last = Math.min(now, +new Date(year + 1, 0, 1)), pics = await Promise.all(Array.from({ length: 12 }, async (_, n) => text(await jpeg(photo(n)))));
__mock.feed.length = 0; for (let i = 0; i < 40; i++) __mock.feed.push({ id: 'n' + i, canonical_uid: 'n' + i, user: 'uid-me', date: new Date(last - (i + 0.5) * (last - first) / 40).toISOString(), thumbnail_url: `https://firebasestorage.googleapis.com/v0/b/locket-img/o/users%2Fuid-me%2Fmoments%2Fn${i}.webp?alt=media`, sent_to_all: true, sent_to_self_only: false, overlays: [] });
{ const real = __testNative.request; __testNative.request = async order => { const hit = order.binary && /moments%2Fn(\\d+)/.exec(order.url); return hit ? { status: 200, headers: { 'Content-Type': 'image/jpeg' }, data: pics[hit[1] % 12] } : real.call(__testNative, order); }; }
$('menuOpen').click(); $('recapOpen').click(); await until('gom bài', () => $('recap').dataset.step === 'pick' && document.querySelectorAll('#recapGrid .cell').length === 40); await until('ảnh nhỏ', () => document.querySelectorAll('#recapGrid .cell:not(.waiting):not(.broken)').length >= 12);
check('lưới 4 cột', new Set([...document.querySelectorAll('#recapGrid .cell')].map(c => Math.round(c.getBoundingClientRect().left))).size === 4); info.chon = $('recapCount').textContent;
$('recapMain').click(); await until('mở phim', () => $('recap').dataset.step === 'film' && $('modal').hidden, 40000); await wait(900); const view = () => small($('recapCanvas')), one = view(); await wait(900); check('phim chạy', gap(one, view()) > 0.3, gap(one, view()).toFixed(2)); $('recapStage').click(); await wait(100); { const a = view(); await wait(400); check('chạm thì dừng', gap(a, view()) === 0); }
const styles = [...document.querySelectorAll('#recapThemes button')]; $('recapSeek').value = 57; $('recapSeek').dispatchEvent(new Event('input', { bubbles: true })); const looks = [];
for (const button of styles) { button.click(); await wait(700); const c = board(360); c.getContext('2d').drawImage($('recapCanvas'), 0, 0, 360, 360); looks.push(c); } check('tám kiểu khác nhau', looks.every((a, i) => looks.slice(i + 1).every(b => gap(small(a), small(b)) > 3))); styles[0].click(); await wait(600);
const length = () => { const [m, s] = $('recapTime').textContent.split(' / ')[1].split(':'); return m * 60 + Number(s); }, films = [];
const film = async (name, button, ready) => { const from = performance.now(); $(button).click(); await until(name, ready, 200000); return (performance.now() - from) / 1000; };
const read = async (name, base64, most) => { const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0)), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, src: URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })) }); await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = () => fail(new Error(name + ' không mở được')); }); check(name + ': đúng cỡ, đúng độ dài, đủ nhẹ', video.videoWidth === 1080 && Math.abs(video.duration - length()) < 1.1 && bytes.length <= most, `${video.videoWidth} ${video.duration} ${bytes.length}`); films.push(base64); return `${(bytes.length / 1e6).toFixed(1)} MB, ${video.duration.toFixed(1)} giây`; };
__mock.file = null; const t1 = await film('làm phim để lưu', 'recapSecond', () => __mock.file && $('modal').hidden); info.luu = `${await read('phim để lưu', __mock.file.data, 24 * 1048576)}, làm mất ${t1.toFixed(0)} giây`;
__mock.film = null; const t2 = await film('làm phim để đăng', 'recapMain', () => !$('editor').hidden); $('send').click(); await until('hỏi trước khi đăng', modal('Xác nhận')); $('modalActions').firstElementChild.click(); await until('đăng phim', modal('thành công'), 60000);
{ const bytes = __mock.film.parts.map(part => atob(part)).join(''); info.dang = `${await read('phim để đăng', btoa(bytes), 6291455)}, làm mất ${t2.toFixed(0)} giây`; }
/* Ảnh để xem lại: bài đã dán sticker như đang thấy, tám kiểu phim, và ảnh lưu ra. */
const sheet = board(1780, 880), o = sheet.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, 1780, 880); o.drawImage(shown, 0, 0, 870, 870); [...looks, saved].forEach((c, i) => o.drawImage(c, 880 + i % 3 * 300, Math.floor(i / 3) * 290, 285, 285)); // ô cuối là ảnh vừa lưu ra
return { text: JSON.stringify({ good: good.length, bad, ...info }), image: sheet.toDataURL('image/jpeg', 0.88).split(',')[1], luu: films[0] || '', dang: films[1] || '' };
"""

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let info = value as? [String: String], let text = info["text"] else { stop("không có kết quả") }
                let place = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/studio-webkit.jpg", stem = String(place.dropLast(4))
                for (key, file) in [("image", place), ("luu", stem + "-luu.mp4"), ("dang", stem + "-dang.mp4")] { if let data = Data(base64Encoded: info[key] ?? ""), !data.isEmpty { try? data.write(to: URL(fileURLWithPath: file)) } }
                note(text)
                exit(text.contains("\"bad\":[]") ? 0 : 1)
            }
        }
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let settings = WKWebViewConfiguration()
settings.mediaTypesRequiringUserActionForPlayback = []
guard let mock = try? String(contentsOfFile: "tests/mock.js", encoding: .utf8) else { stop("không thấy tests/mock.js") }
settings.userContentController.addUserScript(WKUserScript(source: mock, injectionTime: .atDocumentStart, forMainFrameOnly: true))
let page = Page()
var window: NSWindow?
let rules = "[{\"trigger\":{\"url-filter\":\"^https://\"},\"action\":{\"type\":\"block\"}}]"
WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "chan", encodedContentRuleList: rules) { list, error in
    guard let list = list else { stop("không chặn được mạng: \(String(describing: error))") }
    settings.userContentController.add(list)
    let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 393, height: 800), configuration: settings)
    view.navigationDelegate = page
    window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
    window?.contentView = view
    window?.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
    view.load(URLRequest(url: URL(string: "http://127.0.0.1:8799/index.html")!))
}
DispatchQueue.main.asyncAfter(deadline: .now() + 420) { stop("quá 420 giây") }
app.run()
