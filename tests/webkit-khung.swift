// Vẽ 8 khung caption bằng WebKit thật (bộ máy của iPhone) thành một ảnh để xem, và đo thời gian vẽ mỗi hình.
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
for (const alive of [true, false]) for (const [id] of K.FRAME_LIST) {
  const style = { caption: texts[id], icon: '', alive, ...K.frameLook(id), frame: id };
  await M.ready(style);
  const scene = M.compose(photo, style, null);
  if (alive) { const from = performance.now(); for (let n = 0; n < 60; n++) scene.draw(n / 30); scene.canvas.getContext('2d').getImageData(0, 0, 1, 1); cost[id] = +((performance.now() - from) / 60).toFixed(2); }
  scene.draw(id === 'qua' ? 0.8 : id === 'lixi' ? 0.7 : 1.6);
  o.drawImage(scene.canvas, 0, 370, 1080, 710, i % 4 * 545, Math.floor(i / 4) * 380, 540, 355);
  const seen = scene.canvas.getContext('2d').getImageData(200, 780, 680, 200).data, plain = p.getImageData(200, 780, 680, 200).data; let changed = 0;
  for (let n = 0; n < seen.length; n += 16) changed += Math.abs(seen[n] - plain[n]) > 24;
  if (changed < seen.length / 16 * 0.15) blank.push(id + (alive ? '' : ' (đứng yên)'));
  i++;
}
return { cost: JSON.stringify(cost), blank: blank.join(', '), image: out.toDataURL('image/jpeg', 0.92).split(',')[1] };
"""

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let info = value as? [String: String], let data = Data(base64Encoded: info["image"] ?? ""), data.count > 20_000 else { stop("không có ảnh") }
                try! data.write(to: URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/khung-webkit.jpg"))
                let blank = info["blank"] ?? ""
                note("mili giây mỗi hình: \(info["cost"] ?? ""); khung không hiện: \(blank.isEmpty ? "không có" : blank)")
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
