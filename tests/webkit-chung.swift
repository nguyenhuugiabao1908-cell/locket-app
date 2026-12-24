// Chụp chung trên WebKit thật, mở app bằng địa chỉ capacitor://localhost y như trong IPA, gọi máy chủ thật của bản web chạy ngay trên máy này:
// xem iPhone có cho app gọi sang máy chủ khác nguồn không (CSP, CORS, gửi ảnh, tải ảnh), rồi chạy hết luồng mời, chờ, ghép với chữ ký thật.
// Chạy cả máy chủ lẫn bài này: tests/webkit-chung.sh
import AppKit
import WebKit

let real = "https://baobao5.nguyenhuugiabao1908.workers.dev", site = "http://localhost:8787"
func note(_ text: String) { print("::notice title=Chup chung bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Chup chung bang WebKit::\(text)"); exit(1) }
func token(_ uid: String) -> String {
    guard let data = try? Data(contentsOf: URL(string: "http://127.0.0.1:9401/_token?uid=\(uid)")!), let value = try? JSONSerialization.jsonObject(with: data) as? [String: String], let text = value["token"] else { stop("Locket giả chưa chạy") }
    return text
}

let script = """
const $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms)), good = [], bad = [];
const until = async (name, test, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await test()) { good.push(name); return true; } await wait(80); } bad.push(name); return false; };
const check = (name, ok, more = '') => (ok ? good : bad).push(name + (ok ? '' : ' ' + more));
window.addEventListener('error', event => bad.push('lỗi JS: ' + event.message)); window.addEventListener('unhandledrejection', event => bad.push('lỗi JS: ' + (event.reason?.message || event.reason)));
const step = want => until('bước ' + want, () => !$('duo').hidden && $('duo').dataset.step === want), press = text => [...$('modalActions').children].find(node => node.textContent.includes(text)).click();
const title = text => until('hộp thoại ' + text, () => !$('modal').hidden && $('modalTitle').textContent.includes(text));
const draw = (color, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); return new Promise(done => c.toBlob(done, 'image/jpeg', 0.92)); };
const pixel = (x, y) => [...$('duoCanvas').getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3)], near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 26);
const pickFile = async color => { const box = new DataTransfer(); box.items.add(new File([await draw(color, 900, 1500)], 'a.jpg', { type: 'image/jpeg' })); $('duoInput').files = box.files; $('duoInput').dispatchEvent(new Event('change')); };
const other = (path, method = 'GET', body) => fetch(site + '/api/duo' + path, { method, body, headers: { Authorization: 'Bearer ' + friend, ...(body && { 'Content-Type': 'image/jpeg' }) } });
await until('mở app', () => !$('login').hidden);
const origin = location.origin, bare = await fetch(site + '/api/duo').then(r => r.status, error => 'bị chặn: ' + error.message);
check('gọi được máy chủ từ ' + origin, bare === 401, bare);
$('email').value = 'a@b.com'; $('password').value = 'dung-mat-khau'; $('loginButton').click();
await until('đăng nhập', () => !$('home').hidden && $('friendCount').textContent.startsWith('11'));
$('boothOpen').click(); await until('thẻ chụp chung', () => $('duoCard').getContext('2d').getImageData(120, 230, 1, 1).data[3] > 0); $('duoOpen').click(); await step('start');
await until('vẽ đủ thẻ kiểu', () => [...$('duoStyles').querySelectorAll('canvas')].every(c => new Set(c.getContext('2d').getImageData(0, 90, 240, 1).data).size > 12));
$('duoStyles').querySelector('[data-style=noel]').click(); $('duoMain').click(); await step('camera'); await pickFile('#d64660'); await step('adjust');
check('ảnh vào đúng ô', near(pixel(280, 460), [214, 70, 96]), pixel(280, 460));
$('duoMain').click(); await wait(300); [...$('duoFriends').children].find(node => node.textContent.includes('Nguyệt Anh')).click(); await title('Mời Nguyệt Anh'); press('Gửi lời mời'); await step('wait');
const { rooms } = await (await other('')).json(), room = rooms[0]; check('máy chủ nhận lời mời', room?.host === 'uid-me' && room.style === 'noel', JSON.stringify(rooms));
const given = await (await other('/' + room.id + '/shot/host')).blob(); check('người được mời tải được ảnh', given.type === 'image/jpeg' && given.size > 3000, given.type + ' ' + given.size);
await other('/' + room.id + '/accept', 'POST'); await until('báo bạn đã nhận lời', () => $('duoSteps').textContent.includes('đã nhận lời'));
await other('/' + room.id + '/shot', 'POST', await draw('#4678d6', 798, 1376)); await step('done'); await wait(1500);
check('ghép đúng hai ảnh', near(pixel(280, 460), [214, 70, 96]) && near(pixel(800, 460), [70, 120, 214]), JSON.stringify([pixel(280, 460), pixel(800, 460)]));
await other('/' + room.id + '/seen', 'POST'); await until('cả hai xem xong thì máy chủ xóa', async () => (await other('/' + room.id)).status === 404);
const P = await import('/js/plates.js'), times = {};
for (const layout of ['a', 'b']) { const from = performance.now(); let canvas; for (let i = 0; i < 24; i++) { canvas = P.plateOf({ layout, style: P.STYLES[i % 12].id, names: ['Quỳnh Gấm', 'Hoàng Phương Uyên'] }, canvas); canvas.getContext('2d').getImageData(0, 0, 1, 1); } times[layout] = Math.round((performance.now() - from) / 24); }
const fonts = [...document.fonts].filter(font => font.status === 'loaded').length;
return JSON.stringify({ good: good.length, bad, origin, veKhung: times, phong: fonts });
"""

/// Phát www/ dưới địa chỉ capacitor://localhost, chỉ đổi tên máy chủ sang máy chủ đang chạy trên máy này.
final class Files: NSObject, WKURLSchemeHandler {
    let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json", "webp": "image/webp", "woff2": "font/woff2", "wasm": "application/wasm", "svg": "image/svg+xml", "jpg": "image/jpeg", "png": "image/png"]
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!, file = URL(fileURLWithPath: "www" + url.path)
        guard var data = try? Data(contentsOf: file) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        if ["index.html", "duo.js"].contains(file.lastPathComponent) { data = Data(String(decoding: data, as: UTF8.self).replacingOccurrences(of: real, with: site).utf8) }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": types[file.pathExtension] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-cache"])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {}
}

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript(script, arguments: ["site": site, "friend": token("uid-3")], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let text = value as? String else { stop("không có kết quả") }
                note(text)
                view.takeSnapshot(with: nil) { image, _ in
                    if CommandLine.arguments.count > 1, let tiff = image?.tiffRepresentation, let jpeg = NSBitmapImageRep(data: tiff)?.representation(using: .jpeg, properties: [.compressionFactor: 0.8]) { try? jpeg.write(to: URL(fileURLWithPath: CommandLine.arguments[1])) }
                    exit(text.contains("\"bad\":[]") ? 0 : 1)
                }
            }
        }
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let settings = WKWebViewConfiguration()
settings.setURLSchemeHandler(Files(), forURLScheme: "capacitor")
settings.websiteDataStore = .nonPersistent() // lần nào cũng như app vừa cài
guard let mock = try? String(contentsOfFile: "tests/mock.js", encoding: .utf8) else { stop("không thấy tests/mock.js") }
let mine = token("uid-me") // phiên đăng nhập ký thật, để máy chủ kiểm tra được chữ ký
settings.userContentController.addUserScript(WKUserScript(source: mock.replacingOccurrences(of: "'ID1'", with: "'\(mine)'").replacingOccurrences(of: "'ID2'", with: "'\(mine)'"), injectionTime: .atDocumentStart, forMainFrameOnly: true))
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 393, height: 800), configuration: settings)
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
let page = Page()
view.navigationDelegate = page
view.load(URLRequest(url: URL(string: "capacitor://localhost/index.html")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 150) { stop("quá 150 giây") }
app.run()
