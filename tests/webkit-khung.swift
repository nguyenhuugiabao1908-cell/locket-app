// Vẽ 8 khung caption (động rồi tĩnh) bằng WebKit thật, bộ máy của iPhone: đo thời gian mỗi hình và so với bản mẫu tests/khung-mau.jpg.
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
const texts = { thong: 'Giáng sinh an lành', den: 'Merry Christmas', qua: 'Quà nè, mở đi!', cau: 'Đêm nay có tuyết', lixi: 'Năm mới phát tài', cuon: 'Vạn sự như ý', meo: 'Hôm nay lười quá đi', may: 'Trời đẹp ghê' };
const photo = document.createElement('canvas'); photo.width = photo.height = 1080;
const p = photo.getContext('2d'), sky = p.createLinearGradient(0, 0, 500, 1080); sky.addColorStop(0, '#3b4a6b'); sky.addColorStop(1, '#c9a58c');
p.fillStyle = sky; p.fillRect(0, 0, 1080, 1080);
const out = document.createElement('canvas'); out.width = 2180; out.height = 4 * 380; const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, 2180, 1520);
const cost = {}, blank = []; let i = 0;
const time = (draw, count = 60) => { const from = performance.now(); for (let n = 0; n < count; n++) draw(n / 30); return from; };
{ // hình đầu tiên phải nạp ảnh và khởi động bộ vẽ, không tính vào thời gian đo
  const style = { caption: 'Khởi động', icon: '', alive: true, ...K.frameLook('thong'), frame: 'thong' }; await M.ready(style);
  const scene = M.compose(photo, style, null); time(scene.draw, 30); scene.canvas.getContext('2d').getImageData(0, 0, 1, 1);
}
for (const alive of [true, false]) for (const [id] of K.FRAME_LIST) {
  const style = { caption: texts[id], icon: '', alive, ...K.frameLook(id), frame: id };
  await M.ready(style);
  const scene = M.compose(photo, style, null);
  if (alive) { const from = time(scene.draw); scene.canvas.getContext('2d').getImageData(0, 0, 1, 1); cost[id] = +((performance.now() - from) / 60).toFixed(2); }
  scene.draw(id === 'qua' ? 0.8 : id === 'lixi' ? 0.7 : 1.6);
  o.drawImage(scene.canvas, 0, 370, 1080, 710, i % 4 * 545, Math.floor(i / 4) * 380, 540, 355);
  const seen = scene.canvas.getContext('2d').getImageData(200, 780, 680, 200).data, plain = p.getImageData(200, 780, 680, 200).data; let changed = 0;
  for (let n = 0; n < seen.length; n += 16) changed += Math.abs(seen[n] - plain[n]) > 24;
  if (changed < seen.length / 16 * 0.15) blank.push(id + (alive ? '' : ' (đứng yên)'));
  i++;
}
// So với bản mẫu ở cỡ nhỏ: chênh trung bình và ô 8 điểm chênh nhất của từng khung (thang 255).
let far = '';
if (typeof sample === 'string' && sample) {
  const image = new Image(); image.src = 'data:image/jpeg;base64,' + sample; await image.decode();
  const small = source => { const c = document.createElement('canvas'); c.width = 540; c.height = 380; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const half = document.createElement('canvas'); half.width = 1090; half.height = 760; const h = half.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(source, 0, 0, 1090, 760); x.drawImage(half, 0, 0, 540, 380); return x.getImageData(0, 0, 540, 380).data; };
  const a = small(out), b = small(image), rows = [];
  for (let cell = 0; cell < 16; cell++) {
    let total = 0, worst = 0; const left = cell % 4 * 135, top = Math.floor(cell / 4) * 95;
    for (let by = 0; by < 88; by += 8) for (let bx = 0; bx < 128; bx += 8) {
      let sum = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const at = ((top + by + y) * 540 + left + bx + x) * 4; for (let c = 0; c < 3; c++) sum += Math.abs(a[at + c] - b[at + c]); }
      total += sum; worst = Math.max(worst, sum / 192);
    }
    rows.push(K.FRAME_LIST[cell % 8][0] + (cell < 8 ? '' : '*') + ' ' + (total / (88 * 128 * 3)).toFixed(1) + '/' + worst.toFixed(0));
  }
  far = rows.join(', ');
}
return { cost: JSON.stringify(cost), far, blank: blank.join(', '), image: out.toDataURL('image/jpeg', 0.92).split(',')[1] };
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
                note("mili giây mỗi hình: \(info["cost"] ?? ""); khung không hiện: \(blank.isEmpty ? "không có" : blank)")
                note("chênh với bản mẫu (trung bình/ô chênh nhất, * là bản đứng yên): \(info["far"] ?? "")")
                exit(blank.isEmpty ? 0 : 1)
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
DispatchQueue.main.asyncAfter(deadline: .now() + 90) { stop("quá 90 giây") }
app.run()
