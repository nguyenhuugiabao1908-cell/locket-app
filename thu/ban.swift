// Chụp màn Bạn bè bằng WebKit thật để nhìn bằng mắt. Chỉ dùng trên nhánh tạm.
import AppKit
import WebKit
let steps: [(String, String)] = [
 ("dang nhap", "const $=i=>document.getElementById(i),w=m=>new Promise(d=>setTimeout(d,m));document.head.append(Object.assign(document.createElement('style'),{textContent:':root{--top:59px!important;--bottom:34px!important}'}));while($('login').hidden)await w(80);await w(300);$('email').value='a@b.com';$('password').value='dung-mat-khau';$('loginButton').click();while($('home').hidden)await w(80);const ago=m=>new Date(Date.now()-m*60000).toISOString();__mock.bonds.incoming=[{uid:'uid-20',at:ago(12)},{uid:'uid-21',at:ago(190)},{uid:'uid-22',at:ago(3000)},{uid:'uid-23',at:ago(9000)}];__mock.bonds.outgoing=[{uid:'uid-30',at:ago(4400)}];await w(1500);$('friendsOpen').click();$('friendsReload').click();await w(2500);document.querySelector('[data-mates=list]').click();await w(900);return 1"),
 ("loi moi", "document.querySelector('[data-mates=asks]').click();await new Promise(d=>setTimeout(d,1500));return 1"),
 ("the", "document.querySelector('#askList .who').click();await new Promise(d=>setTimeout(d,1200));return 1"),
 ("them", "document.getElementById('modalActions').lastElementChild.click();document.querySelector('[data-mates=add]').click();const i=document.getElementById('findInput');i.value='giahan';__mock.bonds.outgoing=[];document.getElementById('findGo').click();await new Promise(d=>setTimeout(d,1800));return 1"),
]
var pictures: [NSImage] = []
func stop(_ t: String) -> Never { print("::warning title=Ban::\(t)"); exit(1) }
final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { run(view, 0) }
    func run(_ view: WKWebView, _ i: Int) {
        if i == steps.count { finish() }
        view.callAsyncJavaScript("return await (window.__viec = (async () => { \(steps[i].1) })())", arguments: [:], in: nil, in: .page) { result in
            if case .failure(let e) = result { stop("\(steps[i].0): \((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e.localizedDescription)") }
            view.takeSnapshot(with: nil) { image, error in
                guard let image = image else { stop("không chụp được \(String(describing: error))") }
                pictures.append(image); self.run(view, i + 1)
            }
        }
    }
    func finish() -> Never {
        let w = 430, h = 932, all = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: (w + 10) * pictures.count, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: all)
        for (i, p) in pictures.enumerated() { p.draw(in: NSRect(x: i * (w + 10), y: 0, width: w, height: h)) }
        NSGraphicsContext.restoreGraphicsState()
        let data = all.representation(using: .jpeg, properties: [.compressionFactor: 0.7])!
        print("ANH-BAT-DAU"); print(data.base64EncodedString(options: .lineLength76Characters)); print("ANH-KET-THUC"); fflush(stdout); exit(0)
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let settings = WKWebViewConfiguration()
guard let mock = try? String(contentsOfFile: "tests/mock.js", encoding: .utf8) else { stop("không thấy mock") }
settings.userContentController.addUserScript(WKUserScript(source: mock, injectionTime: .atDocumentStart, forMainFrameOnly: true))
let page = Page()
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 430, height: 932), configuration: settings)
view.navigationDelegate = page
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
view.load(URLRequest(url: URL(string: "http://127.0.0.1:8799/index.html")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 100) { stop("quá 100 giây") }
app.run()
