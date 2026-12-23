// Quay thử bằng WebKit thật rồi đọc lại file bằng AVFoundation, như app làm khi nén video.
// Cần: python3 -m http.server 8799 -d www. Chạy: swiftc tests/webkit-quay.swift -o /tmp/quay && /tmp/quay
import AppKit
import AVFoundation
import WebKit

func note(_ text: String) { print("::notice title=Quay bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Quay bang WebKit::\(text)"); exit(1) }

let script = """
const wait = ms => new Promise(done => setTimeout(done, ms));
const { createRecorder, canRecord } = await import('/js/record.js');
const { loadVideo } = await import('/js/media.js');
if (!canRecord()) return { error: 'không có MediaRecorder hoặc captureStream' };
const source = document.createElement('canvas'); source.width = 640; source.height = 480;
const ctx = source.getContext('2d'); let n = 0;
setInterval(() => { ctx.fillStyle = `hsl(${n * 7 % 360}, 90%, 50%)`; ctx.fillRect(0, 0, 640, 480); ctx.fillStyle = '#fff'; ctx.fillRect(n * 5 % 600, 200, 40, 40); n++; }, 33);
let mic = null;
try { const audio = new AudioContext(), tone = audio.createOscillator(), out = audio.createMediaStreamDestination(); tone.connect(out); tone.start(); await Promise.race([audio.resume(), wait(1500)]); if (audio.state === 'running') mic = out.stream; } catch (_) {}
const recorder = createRecorder(source, { ready: true, facing: 'user', view: () => ({ x: 0, y: 0, width: 640, height: 480 }) });
const started = await Promise.race([recorder.start(mic).then(() => true), wait(8000)]);
if (!started) return { error: 'máy ghi không bắt đầu' };
let beats = 0, counting = true; const beat = () => { beats++; if (counting) requestAnimationFrame(beat); }; beat();
await wait(3000); counting = false;
const clip = await recorder.stop();
const media = await loadVideo(clip.blob).catch(error => ({ error: error.message }));
const bytes = new Uint8Array(await clip.blob.arrayBuffer()); let text = '';
for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
return { type: clip.blob.type, seconds: clip.seconds, size: clip.blob.size, mic: Boolean(mic), nhipManHinh: Math.round(beats / 3), width: media.width || 0, duration: media.element?.duration || 0, mo: media.error || 'ok', data: btoa(text) };
"""

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let info = value as? [String: Any] else { stop("không có kết quả") }
                if let error = info["error"] as? String { stop(error) }
                read(info)
            }
        }
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
}

func read(_ info: [String: Any]) {
    let url = URL(fileURLWithPath: "/tmp/quay.mp4")
    guard let text = info["data"] as? String, let data = Data(base64Encoded: text) else { stop("không có dữ liệu") }
    try! data.write(to: url)
    note("trong trang: \(info.filter { $0.key != "data" })")
    let asset = AVURLAsset(url: url)
    let duration = CMTimeGetSeconds(asset.duration)
    guard let track = asset.tracks(withMediaType: .video).first else { stop("AVFoundation không thấy hình, dài \(duration)") }
    let sound = asset.tracks(withMediaType: .audio).count
    var frames = 0
    do {
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
        reader.add(output)
        reader.startReading()
        while let sample = output.copyNextSampleBuffer() { frames += CMSampleBufferGetNumSamples(sample) }
        if reader.status != .completed { stop("đọc dở dang: \(String(describing: reader.error)), \(frames) khung, dài \(duration)") }
    } catch { stop("không đọc được: \(error)") }
    let good = duration > 2 && duration < 4.5 && frames > 20 && track.naturalSize.width == 1080
    note("AVFoundation: dài \(String(format: "%.2f", duration)) giây, \(frames) khung, \(track.naturalSize), nhịp \(track.nominalFrameRate), tiếng \(sound) → \(good ? "TỐT" : "CHƯA ĐẠT")")
    exit(good ? 0 : 1)
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let settings = WKWebViewConfiguration()
settings.mediaTypesRequiringUserActionForPlayback = []
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 480, height: 480), configuration: settings)
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
let page = Page()
view.navigationDelegate = page
view.load(URLRequest(url: URL(string: "http://127.0.0.1:8799/version.json")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { stop("quá 60 giây") }
app.run()
