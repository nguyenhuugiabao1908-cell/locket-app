// Vẽ mọi khung caption (động rồi tĩnh) và mọi hiệu ứng (trong caption rồi cả ảnh) bằng WebKit thật, bộ máy của iPhone:
// đo thời gian mỗi hình và so với bản mẫu tests/khung-mau.jpg.
// Bản mẫu do Chromium vẽ từ đúng đoạn mã dưới đây, làm lại bằng: python3 tests/khung.py
// Cần: python3 -m http.server 8799 -d www. Chạy: swiftc tests/webkit-khung.swift -o /tmp/khung && /tmp/khung khung-webkit.jpg
import AppKit
import WebKit

func note(_ text: String) { print("::notice title=Khung caption bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Khung caption bang WebKit::\(text)"); exit(1) }

let script = """
const M = await import('/js/motion.js'), K = await import('/js/capframes.js');
const sheet = document.createElement('link'); sheet.rel = 'stylesheet'; sheet.href = '/css/fonts.css';
await new Promise((done, fail) => { sheet.onload = done; sheet.onerror = fail; document.head.append(sheet); });
const texts = { santa: 'Ông già Noel tới', tuanloc: 'Noel an lành nhé', decon: 'Năm mới bình an', longden: 'Tết đến rồi nè', nolua: 'Hôm nay xinh quá', tho: 'Chúc bạn ngủ ngon', gau: 'Chào cả nhà nha', vit: 'Tắm xong thơm ghê', hoa: 'Một ngày dịu dàng', banh: 'Chúc mừng sinh nhật', thu: 'Gửi bạn thương mến', len: 'Ở nhà cho ấm', tra: 'Uống trà sữa hông', bong: 'Nhẹ như bong bóng', phao: 'Chúc mừng năm mới',
  thong: 'Giáng sinh an lành', den: 'Merry Christmas', qua: 'Quà nè, mở đi!', cau: 'Đêm nay có tuyết', lixi: 'Năm mới phát tài', cuon: 'Vạn sự như ý', meo: 'Hôm nay lười quá đi', may: 'Trời đẹp ghê' };
const photo = document.createElement('canvas'); photo.width = photo.height = 1080;
const p = photo.getContext('2d'), sky = p.createLinearGradient(0, 0, 500, 1080); sky.addColorStop(0, '#3b4a6b'); sky.addColorStop(1, '#c9a58c');
p.fillStyle = sky; p.fillRect(0, 0, 1080, 1080);
// Ba nhóm ô: khung chuyển động, khung đứng yên (*), hiệu ứng trong viên caption (nền đậm xen nền nhạt) rồi trên cả ảnh (+).
const plain = [{ colorA: '#A777F5', colorB: '#FA8BBA', textColor: '#FFFFFF' }, { colorA: '#FFFFFF', colorB: '#FFE3EC', textColor: '#7A3A5A' }], cells = [];
for (const alive of [true, false]) for (const [id] of K.FRAME_LIST) cells.push({ name: id + (alive ? '' : '*'), time: alive, style: { caption: texts[id], icon: '', alive, ...K.frameLook(id), frame: id }, at: id === 'qua' ? 0.8 : id === 'lixi' ? 0.7 : 1.6 });
for (const area of ['caption', 'full']) M.EFFECTS.slice(1).forEach(([id], i) => cells.push({ name: id + (area === 'full' ? '+' : ''), time: true, effect: { ...M.defaults(), effect: id, area }, style: { caption: 'Hôm nay vui quá', icon: '', font: 'tron', frame: '', ...plain[i % 2] }, at: 1.6 }));
const ACROSS = 8, W = 272, H = 180, down = Math.ceil(cells.length / ACROSS), out = document.createElement('canvas'); out.width = ACROSS * W; out.height = down * H;
const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height); o.imageSmoothingQuality = 'high';
const cost = {}, blank = [];
{ // hình đầu tiên phải nạp ảnh và khởi động bộ vẽ, không tính vào thời gian đo
  const style = { caption: 'Khởi động', icon: '', alive: true, ...K.frameLook('thong'), frame: 'thong' }; await M.ready(style);
  const scene = M.compose(photo, style, null); for (let n = 0; n < 30; n++) scene.draw(n / 30); scene.canvas.getContext('2d').getImageData(0, 0, 1, 1);
}
for (const [i, { name, time, style, effect, at }] of cells.entries()) {
  await M.ready(style, effect);
  const scene = M.compose(photo, style, effect || null), whole = effect?.area === 'full', view = scene.canvas.getContext('2d');
  if (time) { const from = performance.now(); for (let n = 0; n < 40; n++) scene.draw(n / 30); view.getImageData(0, 0, 1, 1); cost[name] = +((performance.now() - from) / 40).toFixed(1); }
  scene.draw(at);
  o.drawImage(scene.canvas, whole ? 0 : 220, whole ? 0 : 660, whole ? 1080 : 640, whole ? 1080 : 420, i % ACROSS * W + (whole ? 48 : 0), Math.floor(i / ACROSS) * H, whole ? 176 : 266, whole ? 176 : 174);
  // Có hiện không: khung so với ảnh trơn, hiệu ứng so với đúng caption đó khi chưa có hiệu ứng.
  const room = whole ? [0, 0, 1080, 1080] : [260, 800, 560, 230], seen = view.getImageData(...room).data; let changed = 0;
  const before = (effect ? M.compose(photo, style, null).canvas.getContext('2d') : p).getImageData(...room).data;
  for (let n = 0; n < seen.length; n += 16) changed += Math.abs(seen[n] - before[n]) + Math.abs(seen[n + 1] - before[n + 1]) + Math.abs(seen[n + 2] - before[n + 2]) > (effect ? 18 : 48);
  if (changed < seen.length / 16 * (effect ? 0.002 : 0.15)) blank.push(name);
}
// So với bản mẫu ở cỡ nhỏ: chênh trung bình và ô 8 điểm chênh nhất của từng ô (thang 255).
let far = '';
if (typeof sample === 'string' && sample) {
  const image = new Image(); image.src = 'data:image/jpeg;base64,' + sample; await image.decode();
  const w = W / 2, h = H / 2, small = source => { const c = document.createElement('canvas'); c.width = out.width / 2; c.height = out.height / 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height).data; };
  const a = small(out), b = small(image), rows = [];
  cells.forEach(({ name }, i) => {
    let total = 0, worst = 0; const left = i % ACROSS * w, top = Math.floor(i / ACROSS) * h;
    for (let by = 0; by < h - 8; by += 8) for (let bx = 0; bx < w - 8; bx += 8) {
      let sum = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const n = ((top + by + y) * out.width / 2 + left + bx + x) * 4; for (let c = 0; c < 3; c++) sum += Math.abs(a[n + c] - b[n + c]); }
      total += sum; worst = Math.max(worst, sum / 192);
    }
    rows.push([worst, name + ' ' + (total / (w * h * 3)).toFixed(1) + '/' + worst.toFixed(0)]);
  });
  far = rows.sort((a, b) => b[0] - a[0]).slice(0, 14).map(row => row[1]).join(', ') + '; giữa bảng ' + rows[rows.length >> 1][1];
}
// Mẫu PhotoBooth: dò ô, cắt ảnh theo hình ô rồi kiểm tra ảnh nằm trong ô.
const F = await import('/js/frames.js'), wrong = []; let all = 0, longest = 0;
for (const [theme, , kinds] of F.THEMES) for (const [kind] of kinds) {
  const image = new Image(); image.src = `/booth/${theme}-${kind}.webp`; await image.decode();
  const from = performance.now(), { overlay, windows } = F.readFrame(image); longest = Math.max(longest, performance.now() - from); all++;
  const board = document.createElement('canvas'); board.width = board.height = 1080; const x = board.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1080, 1080);
  windows.forEach((slot, i) => { x.save(); x.clip(slot.path); F.turn(x, slot); x.fillStyle = `rgb(0,${i + 1},0)`; x.fillRect(...slot.rect); x.restore(); }); // mỗi ô một màu riêng
  const good = windows.length === kind && windows.every((slot, i) => { const [a, b, w, h] = slot.rect, d = x.getImageData(Math.round(a + w / 2), Math.round(b + h * 0.6), 1, 1).data; return d[0] === 0 && d[1] === i + 1 && x.isPointInPath(slot.path, a + w / 2, b + h * 0.6); });
  x.drawImage(overlay, 0, 0);
  if (!good || x.getImageData(4, 4, 1, 1).data[1] < 20) wrong.push(`${theme}-${kind}`);
}
const slow = Object.entries(cost).sort((a, b) => b[1] - a[1]);
return { cost: slow.slice(0, 14).map(row => row.join(' ')).join(', ') + '; giữa bảng ' + slow[slow.length >> 1].join(' '), count: String(cells.length), booth: `${all} mẫu PhotoBooth, dò lâu nhất ${Math.round(longest)} ms, sai: ${wrong.join(', ') || 'không'}`, wrong: String(wrong.length), far, blank: blank.join(', '), image: out.toDataURL('image/jpeg', 0.92).split(',')[1] };
"""

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        let sample = (try? Data(contentsOf: URL(fileURLWithPath: "tests/khung-mau.jpg")))?.base64EncodedString() ?? ""
        view.callAsyncJavaScript(script, arguments: ["sample": sample], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let info = value as? [String: String], let data = Data(base64Encoded: info["image"] ?? ""), data.count > 20_000 else { stop("không có ảnh") }
                try! data.write(to: URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/khung-webkit.jpg"))
                let blank = info["blank"] ?? ""
                note("\(info["count"] ?? "") ô; chậm nhất, mili giây mỗi hình: \(info["cost"] ?? ""); không hiện: \(blank.isEmpty ? "không có" : blank)")
                note("chênh nhất so với bản mẫu (trung bình/ô chênh nhất, * đứng yên, + cả ảnh): \(info["far"] ?? "")")
                note(info["booth"] ?? "")
                exit(blank.isEmpty && info["wrong"] == "0" ? 0 : 1)
            }
        }
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 480, height: 480))
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
let page = Page()
view.navigationDelegate = page
view.load(URLRequest(url: URL(string: "http://127.0.0.1:8799/version.json")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 240) { stop("quá 240 giây") }
app.run()
