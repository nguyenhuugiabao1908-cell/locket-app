// Bộ lọc màu và lưu bài về máy trên WebKit thật, bộ máy của iPhone, mở bằng địa chỉ capacitor://localhost y như trong app:
// so màu từng bộ lọc với Chromium (tests/loc-mau.json), đo thời gian, rồi dựng video, mở lại video, cắt và in chữ lên video,
// và trang trí video y như khi đăng: khung, hiệu ứng, bộ lọc.
// Bản mẫu do Chromium tính từ đúng đoạn mã dưới đây, làm lại bằng: python3 tests/anh.py
// Chạy ở thư mục gốc của dự án: swiftc tests/webkit-anh.swift -o /tmp/anh && /tmp/anh
import AppKit
import WebKit

func note(_ text: String) { print("::notice title=Bo loc va luu bai bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Bo loc va luu bai bang WebKit::\(text)"); exit(1) }

let script = """
const L = await import('/js/looks.js'), M = await import('/js/motion.js'), K = await import('/js/capframes.js'), V = await import('/js/video.js'), { loadVideo } = await import('/js/media.js');
const sheet = document.createElement('link'); sheet.rel = 'stylesheet'; sheet.href = '/css/fonts.css';
await new Promise((done, fail) => { sheet.onload = done; sheet.onerror = fail; document.head.append(sheet); });
// Ảnh mẫu tự sinh nên máy nào cũng giống nhau: trời, cỏ, một mảng màu da và chút hạt nhiễu.
const W = 1440, H = 1080, board = document.createElement('canvas'); board.width = W; board.height = H;
const x = board.getContext('2d', { willReadFrequently: true }), image = x.createImageData(W, H), px = image.data; let seed = 5;
const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (let v = 0, i = 0; v < H; v++) for (let u = 0; u < W; u++, i += 4) {
  const far = Math.hypot(u - 720, v - 560), grain = (next() - 0.5) * 16, sky = v / H;
  const [r, g, b] = far < 300 ? [226 - far * 0.16, 180 - far * 0.17, 152 - far * 0.18] : v > 760 ? [92 + u * 0.03, 146 - sky * 30, 84] : [120 + sky * 110, 160 + sky * 60, 226 - sky * 30];
  px[i] = r + grain; px[i + 1] = g + grain; px[i + 2] = b + grain; px[i + 3] = 255;
}
x.putImageData(image, 0, 0);
const media = { element: board, width: W, height: H }, crop = { zoom: 1, x: 0.5, y: 0.5 }, grids = {}, cost = {};
/** Màu trung bình của lưới 6×6 ô. */
const grid = canvas => {
  const d = canvas.getContext('2d').getImageData(0, 0, 1080, 1080).data, out = [];
  for (let v = 0; v < 6; v++) for (let u = 0; u < 6; u++) { let r = 0, g = 0, b = 0, n = 0; for (let j = v * 180; j < v * 180 + 180; j += 4) for (let i = u * 180; i < u * 180 + 180; i += 4) { const k = (j * 1080 + i) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } out.push(Math.round(r / n), Math.round(g / n), Math.round(b / n)); }
  return out;
};
for (const { id } of [...L.LOOKS, { id: 'mịn 100' }]) {
  const look = id === 'mịn 100' ? { ...L.plain(), smooth: 100 } : { ...L.plain(), id, mix: 100 }; let canvas = null, from = 0;
  for (let n = 0; n < 4; n++) { if (n === 1) from = performance.now(); canvas = L.photoOf({ kind: 'image', media, crop, look }, 1080, canvas); canvas.getContext('2d').getImageData(0, 0, 1, 1); }
  cost[id || 'gốc'] = Math.round((performance.now() - from) / 3); grids[id || 'gốc'] = grid(canvas);
}
const told = typeof sample === 'string' && sample ? JSON.parse(sample) : {}, off = [];
for (const [id, list] of Object.entries(grids)) { const want = told[id]; if (want) off.push([Math.max(...list.map((value, i) => Math.abs(value - want[i]))), id]); }
off.sort((a, b) => b[0] - a[0]);
const flat = Object.entries(grids).filter(([id, list]) => id !== 'gốc' && list.every((value, i) => Math.abs(value - grids['gốc'][i]) < 2)).map(row => row[0]).filter(id => id !== 'mịn 100');
const answer = { colors: off.slice(0, 5).map(row => `${row[1]} ${row[0]}`).join(', '), worst: String(off[0]?.[0] ?? 0), flat: flat.join(', '), cost: Object.entries(cost).map(row => row.join(' ')).join(', '), grids: JSON.stringify(grids), place: `${location.origin}, an toàn: ${isSecureContext}, VideoEncoder: ${typeof VideoEncoder}, VideoDecoder: ${typeof VideoDecoder}` };
// Lưu bài: dựng video 5 giây có khung và tuyết, mở lại, rồi cắt và in một dải đỏ lên từng khung hình.
try {
  const style = { caption: 'Lưu về máy nè', icon: '', alive: true, ...K.frameLook('gau'), frame: 'gau' }, effect = { ...M.defaults(), effect: 'snow', area: 'full' };
  await M.ready(style, effect);
  const scene = M.compose(L.photoOf({ kind: 'image', media, crop, look: { ...L.plain(), id: 'hong' } }, 1080), style, effect), big = 24 * 1024 * 1024;
  let from = performance.now();
  const writer = await V.startWriter({ fps: 30, seconds: 5, maxBytes: big, most: 8_000_000 });
  for (let i = 0; i < 150; i++) { scene.draw(i / 30); await writer.add(scene.canvas); }
  const blob = await writer.finish(), made = Math.round(performance.now() - from);
  const look = async (source, spots) => {
    const clip = await loadVideo(source), video = clip.element;
    if (video.readyState < 2) await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = () => fail(new Error('không mở được video vừa dựng')); setTimeout(() => fail(new Error('video mở quá lâu')), 15000); });
    await new Promise(done => { video.onseeked = done; setTimeout(done, 4000); video.currentTime = Math.min(1, video.duration / 2); });
    await new Promise(done => setTimeout(done, 120));
    const c = document.createElement('canvas'); c.width = c.height = 200; const y = c.getContext('2d'); y.drawImage(video, 0, 0, 200, 200);
    return [clip.width, clip.height, +video.duration.toFixed(2), ...spots.map(([u, v]) => [...y.getImageData(u * 200, v * 200, 1, 1).data.slice(0, 3)])];
  };
  const [w, h, seconds, first] = await look(blob, [[0.5, 0.3]]);
  from = performance.now();
  const cut = await V.cropBlob(blob, { zoom: 1.5, x: 0.5, y: 0.5, maxBytes: big, stamp: (ctx, side, time, put) => { put(ctx); ctx.fillStyle = '#ff0000'; ctx.fillRect(side * 0.3, side * 0.75, side * 0.4, side * 0.15); } });
  const [w2, , seconds2, red, other] = await look(cut.blob, [[0.5, 0.82], [0.5, 0.3]]);
  answer.video = `dựng ${w}×${h}, ${seconds} giây, ${(blob.size / 1e6).toFixed(1)} MB, hết ${made} ms; cắt còn ${w2}, ${seconds2} giây, hết ${Math.round(performance.now() - from)} ms; dải in thêm ${red}, chỗ khác ${other}`;
  const D = await import('/js/dress.js'), source = await loadVideo(blob), times = [], live = []; let fine = true;
  for (const [name, id] of [['khung và hiệu ứng', ''], ['thêm Film', 'film'], ['thêm Sáng mịn', 'min']]) {
    const job = { blob, media: source, crop, look: { ...L.plain(), id, mix: 100 }, style: { caption: 'Đi chơi nè', icon: '', alive: true, scale: 1, edge: 40, ...K.frameLook('santa'), frame: 'santa' }, motion: { ...M.defaults(), effect: 'kimtuyen', area: 'full' } };
    from = performance.now();
    const made = await D.dressVideo(job, { print: true, maxBytes: 6_000_000 }), spent = performance.now() - from;
    const [side, , long, coat] = await look(made.blob, [[0.4, 0.93]]);
    times.push(`${name} ${Math.round(spent / 150)}`);
    if (side !== 1080 || Math.abs(long - 5) > 0.2 || made.blob.size > 6_000_000 || coat[0] < coat[1] + 30) { fine = false; times.push(`(sai: ${side}px, ${long} giây, ${made.blob.size}, ${coat})`); }
  }
  Object.assign(source.element, { muted: true, loop: true });
  await source.element.play();
  for (const id of ['film', 'min']) {
    let canvas = null, total = 0;
    for (let n = 0; n < 40; n++) { await new Promise(requestAnimationFrame); const at = performance.now(); canvas = L.photoOf({ kind: 'video', media: source, crop, look: { ...L.plain(), id, mix: 100 } }, 540, canvas); total += performance.now() - at; }
    live.push(`${id} ${(total / 40).toFixed(1)}`);
  }
  answer.dress = `mili giây mỗi hình khi trang trí video 1080: ${times.join(', ')}; xem trước ở cỡ 540: ${live.join(', ')}`;
  answer.good = String(fine && w === 1080 && Math.abs(seconds - 5) < 0.2 && w2 === 720 && Math.abs(seconds2 - 5) < 0.2 && red[0] > 180 && red[1] < 80 && first.some(value => value > 40) && !(other[0] > 180 && other[1] < 80));
} catch (error) { answer.video = `lỗi: ${error?.message || error}`; answer.good = 'false'; }
return answer;
"""

/// Phát tệp trong www/ dưới địa chỉ capacitor://localhost, giống phần iOS của Capacitor.
final class Files: NSObject, WKURLSchemeHandler {
    let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json", "webp": "image/webp", "woff2": "font/woff2", "wasm": "application/wasm", "svg": "image/svg+xml", "jpg": "image/jpeg", "png": "image/png"]
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!, file = URL(fileURLWithPath: "www" + url.path)
        guard let data = try? Data(contentsOf: file) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let headers = ["Content-Type": types[file.pathExtension] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {}
}

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        let sample = (try? String(contentsOfFile: "tests/loc-mau.json", encoding: .utf8)) ?? ""
        view.callAsyncJavaScript(script, arguments: ["sample": sample], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let info = value as? [String: String] else { stop("không có kết quả") }
                let flat = info["flat"] ?? "", worst = Int(info["worst"] ?? "") ?? 999
                note("chênh màu nhiều nhất so với Chromium (thang 255): \(info["colors"] ?? ""); không đổi màu: \(flat.isEmpty ? "không có" : flat)")
                note("mili giây lên màu một tấm 1080: \(info["cost"] ?? "")")
                note("\(info["place"] ?? ""); \(info["video"] ?? "")")
                note(info["dress"] ?? "chưa trang trí được video")
                exit(flat.isEmpty && worst <= 8 && info["good"] == "true" ? 0 : 1)
            }
        }
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stop(error.localizedDescription) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let setup = WKWebViewConfiguration()
setup.setURLSchemeHandler(Files(), forURLScheme: "capacitor")
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 480, height: 480), configuration: setup)
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view
window.makeKeyAndOrderFront(nil)
let page = Page()
view.navigationDelegate = page
view.load(URLRequest(url: URL(string: "capacitor://localhost/version.json")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 180) { stop("quá 180 giây") }
app.run()
