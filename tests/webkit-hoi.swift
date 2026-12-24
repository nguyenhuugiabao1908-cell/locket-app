// Bong bóng chỉ chỗ tắt câu hỏi camera (web/client/permit.js), thử bằng WebKit thật: máy chưa trả lời thì phải hiện, trả lời xong thì cất.
// Cần: node tools/web.mjs && python3 -m http.server 8798 -d web/dist. Chạy: swiftc tests/webkit-hoi.swift -o /tmp/hoi && /tmp/hoi
import AppKit
import WebKit

func note(_ text: String) { print("::notice title=Hoi camera bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Hoi camera bang WebKit::\(text)"); exit(1) }

let script = """
const wait = ms => new Promise(done => setTimeout(done, ms));
const shown = () => { const node = document.getElementById('permit'); return Boolean(node && !node.hidden && !node.classList.contains('gone')); };
const state = async name => (await navigator.permissions.query({ name })).state;
const out = { dauCon: navigator.mediaDevices.dauThu === 1, dongHo: [] };
for (const [name, want] of [['camera', { video: true }], ['microphone', { audio: true }]]) {
  const before = await state(name), at = performance.now();
  let done = 0; const request = navigator.mediaDevices.getUserMedia(want).then(stream => { done = performance.now() - at; return stream; }, error => { done = -1; return error.name; });
  await wait(1100); const asking = shown(), box = document.getElementById('permit')?.getBoundingClientRect();
  const stream = await request; await wait(450); const after = shown(), now = await state(name);
  out[name] = { truoc: before, hoi: asking, traLoi: Math.round(done), xong: after, sau: now, khung: box ? `${Math.round(box.width)}x${Math.round(box.height)}` : '' };
  // xin lại ngay: máy không hỏi nữa nên không được hiện
  let flashed = false; const again = navigator.mediaDevices.getUserMedia(want); const until = performance.now() + 900; while (performance.now() < until) { flashed ||= shown(); await wait(30); }
  (await again).getTracks().forEach(track => track.stop()); stream.getTracks?.().forEach(track => track.stop()); out[name].xinLai = flashed;
}
out.chu = document.getElementById('permit')?.innerText.replace(/\\s+/g, ' ');
return out;
"""

final class Phone: NSObject, WKNavigationDelegate, WKUIDelegate {
    var asked = 0
    func webView(_ view: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        asked += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { decisionHandler(.grant) } // người dùng đọc rồi mới bấm Cho phép
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.evaluateJavaScript("navigator.mediaDevices.dauThu = 1; 0")
        // Safari dọn bộ nhớ giữa lúc mở trang và lúc xin camera là chuyện thường; ở đây ép dọn để chắc chắn gặp
        for delay in [0.6, 1.2] { DispatchQueue.main.asyncAfter(deadline: .now() + delay) { view.configuration.processPool.perform(Selector(("_garbageCollectJavaScriptObjectsForTesting"))) } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
                case .success(let value):
                    guard let info = value as? [String: Any] else { stop("không có kết quả") }
                    var bad: [String] = []
                    for name in ["camera", "microphone"] {
                        guard let part = info[name] as? [String: Any] else { stop("thiếu \(name)") }
                        note("\(name): \(part)")
                        if part["hoi"] as? Bool != true { bad.append("\(name): đang hỏi mà không hiện") }
                        if part["xong"] as? Bool != false { bad.append("\(name): trả lời rồi mà chưa cất") }
                        if part["xinLai"] as? Bool != false { bad.append("\(name): xin lại không bị hỏi mà vẫn hiện") }
                    }
                    note("dấu gắn vào mediaDevices còn: \(info["dauCon"] ?? "?"); máy hỏi \(self.asked) lần; chữ: \(info["chu"] ?? "")")
                    if bad.isEmpty { note("TỐT"); exit(0) }
                    stop("CHƯA ĐẠT: \(bad.joined(separator: "; "))")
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
settings.preferences.setValue(true, forKey: "mockCaptureDevicesEnabled")
let phone = Phone()
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 402, height: 874), configuration: settings)
view.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1"
view.navigationDelegate = phone
view.uiDelegate = phone
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
view.load(URLRequest(url: URL(string: "http://localhost:8798/index.html")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { stop("quá 60 giây") }
app.run()
