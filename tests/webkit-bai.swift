// Mở cả app bằng WebKit thật (bộ máy của iPhone) với Locket giả, vào màn bài của bạn bè rồi kiểm tra.
// Kho ảnh thật bị chặn hẳn, nên đường tải hộ cũng được thử luôn và không có yêu cầu nào tới máy chủ của Locket.
// Cần: python3 -m http.server 8799 -d www. Chạy từ thư mục gốc: swiftc tests/webkit-bai.swift -o /tmp/bai && /tmp/bai
import AppKit
import WebKit

func note(_ text: String) { print("::notice title=Bai cua ban be bang WebKit::\(text)") }
func stop(_ text: String) -> Never { print("::warning title=Bai cua ban be bang WebKit::\(text)"); exit(1) }

let script = """
const $ = id => document.getElementById(id), wait = ms => new Promise(done => setTimeout(done, ms)), good = [], bad = [];
const until = async (name, test, ms = 9000) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) { good.push(name); return true; } await wait(60); } bad.push(name); return false; };
const check = (name, ok, more = '') => (ok ? good : bad).push(name + (ok ? '' : ' ' + more));
window.addEventListener('error', event => bad.push('lỗi JS: ' + event.message)); window.addEventListener('unhandledrejection', event => bad.push('lỗi JS: ' + (event.reason?.message || event.reason)));
await until('mở app', () => !$('login').hidden);
$('email').value = 'a@b.com'; $('password').value = 'dung-mat-khau'; $('loginButton').click();
await until('đăng nhập', () => !$('home').hidden);
await until('thẻ bài mới nhất', () => document.querySelectorAll('#peekShots canvas.ready').length === 3 && $('peekName').textContent === 'Nguyệt Anh');
$('menuOpen').click(); await until('ô ảnh nhỏ trong Menu', () => !$('menuMini').classList.contains('loading') && $('menuMini').querySelector('.glance-words').textContent.includes('Cà phê') && $('menuMini').querySelector('.glance-streak').textContent === '12');
document.querySelector('[data-menu=widget]').click(); await until('chọn khung', () => document.querySelectorAll('.glance-pick').length === 9 && !document.querySelector('.glance-pick .loading'));
[...document.querySelectorAll('.glance-pick')].find(n => n.textContent.includes('Tai mèo')).click(); await until('khung hiện trên ảnh', () => { const cover = $('stageMini').querySelector('.glance-frame'); return cover.complete && cover.naturalWidth === 1000; });
{ const all = $('stageMini').getBoundingClientRect(), shot = $('stageMini').querySelector('canvas').getBoundingClientRect(), words = $('stageMini').querySelector('.glance-words').getBoundingClientRect(), near = (a, b) => Math.abs(a - b) < 0.012;
  check('ảnh nằm đúng ô của khung', near(all.width / all.height, 1) && near((shot.left - all.left) / all.width, 0.113) && near((shot.top - all.top) / all.height, 0.2315) && near(shot.width / all.width, 0.7741), JSON.stringify([all, shot])); check('caption nằm trong ô ảnh', words.width > 60 && words.right <= shot.right + 1 && words.bottom < shot.bottom && getComputedStyle($('miniFrames')).gridTemplateColumns.split(' ').length === 4, JSON.stringify(words)); }
$('widgetDone').click();
// Hai màn phải trượt dần: ghi lại vị trí theo từng nhịp vẽ. Máy bật "giảm chuyển động" thì app chủ ý chuyển ngay, nên giả như không bật để thử được.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, real = window.matchMedia.bind(window);
window.matchMedia = query => (query.includes('reduced-motion') ? { matches: false } : real(query));
for (const sheet of document.styleSheets) for (let i = sheet.cssRules.length - 1; i >= 0; i--) if ((sheet.cssRules[i].media?.mediaText || '').includes('reduced-motion')) sheet.deleteRule(i);
const slide = [], started = performance.now(), both = [];
$('feedOpen').click();
while (performance.now() - started < 430) { const y = new DOMMatrix(getComputedStyle($('feed')).transform).m42; if (slide.at(-1) !== y) slide.push(y); both.push(!$('home').hidden && !$('feed').hidden); await new Promise(done => { const timer = setTimeout(done, 40); requestAnimationFrame(() => { clearTimeout(timer); done(); }); }); }
const steps = slide.map(Math.round);
check('hai màn trượt vào nhau', both[0] && steps.length >= 2 && steps[0] > 300 /* máy ảo vẽ rất chậm nên chỉ cần thấy có trượt */ && steps.every((y, i) => !i || y <= steps[i - 1]), JSON.stringify(steps));
await until('vào màn bài', () => document.body.dataset.screen === 'feed' && $('home').hidden && !$('feed').style.transform);
const pages = $('feedPages'), h = pages.getBoundingClientRect().height, at = () => Math.round(pages.scrollTop / h);
await until('ảnh đầu tiên hiện', () => !pages.children[0].querySelector('.waiting') && pages.children[0].querySelector('img').naturalWidth > 0);
const box = pages.children[0].getBoundingClientRect(), photo = pages.children[0].querySelector('.post-photo').getBoundingClientRect(), who = pages.children[0].querySelector('.post-by').getBoundingClientRect(), bar = document.querySelector('.feed-bar').getBoundingClientRect();
check('mỗi bài đầy một trang', Math.abs(box.height - h) < 1 && h > 300, box.height + '/' + h);
check('ảnh vuông, nằm gọn', Math.abs(photo.width - photo.height) < 1.5 && photo.left >= 0 && photo.right <= innerWidth && photo.top >= box.top && who.bottom <= bar.top, JSON.stringify([photo, who, bar]));
check('cho vuốt dọc trên ảnh', getComputedStyle(pages.children[0].querySelector('.post-photo')).touchAction === 'pan-y' && getComputedStyle(pages).scrollSnapType.startsWith('y'), getComputedStyle(pages).scrollSnapType);
await until('báo đã xem', () => __mock.viewed.join() === 'p0');
const quick = [...$('reactQuick').children], line = $('feedReply').getBoundingClientRect();
check('thanh dưới bài nằm gọn', $('replyOpen').textContent === 'Nhắn Nguyệt Anh…' && line.top >= who.bottom && line.bottom <= bar.top + 1 && line.left >= 0 && line.right <= innerWidth && $('reactMore').getBoundingClientRect().right <= line.right && $('replyOpen').clientWidth > 120, JSON.stringify(line));
const move = node => new DOMMatrix(getComputedStyle(node).transform).m42, press = (node, type) => { const r = node.getBoundingClientRect(); node.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
quick[0].click(); await until('thả cảm xúc', () => __mock.reacts?.length === 1 && __mock.reacts[0][1] === '💛' && quick[0].getAttribute('aria-pressed') === 'true');
{ const rain = [...$('feedRain').children], from = rain.map(move); await wait(500); check('emoji bay lên', rain.length >= 10 && rain.filter((node, i) => node.isConnected && move(node) < from[i] - 20).length >= 5, rain.length); }
press(quick[2], 'pointerdown'); await wait(1300); const big = new DOMMatrix(getComputedStyle(quick[2]).transform).a; press(quick[2], 'pointerup'); check('emoji phình to khi giữ', big > 1.4, big);
await until('giữ thì thả mạnh hơn', () => __mock.reacts.length === 2 && Number(__mock.reacts[1][2]) > 250); await until('bay xong thì dọn', () => !$('feedRain').childElementCount);
$('replyOpen').click(); await wait(500); { const r = $('replySheet').getBoundingClientRect(); check('mở bảng trả lời', !$('replySheet').hidden && document.activeElement === $('replyInput') && r.top > h / 2 && r.bottom <= innerHeight + 1 && $('replyInput').getBoundingClientRect().height >= 46 && $('replyShot').getContext('2d').getImageData(60, 60, 1, 1).data[3] > 0, JSON.stringify(r)); }
$('replyInput').value = 'Xinh quá!'; $('replyInput').dispatchEvent(new Event('input')); $('replySend').click(); await until('gửi trả lời', () => $('replySheet').hidden && __mock.chats.c1.messages.at(-1).reply_moment === 'p0' && __mock.chats.c1.messages.at(-1).body === 'Xinh quá!');
$('feedSave').click(); await until('lưu ảnh dạng JPEG', () => (__mock.shared.at(-1)?.head || []).slice(0, 3).join() === '255,216,255' && __mock.shared.at(-1).filename.endsWith('.jpg'));
pages.scrollTop = h * 2; await until('lướt sang bài khác', () => at() === 2 && !pages.children[2].querySelector('.waiting'));
await until('caption ôm chữ', () => { const c = pages.children[2].querySelector('.post-caption').getBoundingClientRect(), p = pages.children[2].querySelector('.post-photo').getBoundingClientRect(); return c.width < p.width * 0.8 && c.left > p.left && Math.abs((c.left + c.right) / 2 - (p.left + p.right) / 2) < 2; });
pages.scrollTop = h * 9; await wait(500); { const c = pages.children[9].querySelector('.post-caption').getBoundingClientRect(), p = pages.children[9].querySelector('.post-photo').getBoundingClientRect(); check('caption dài nằm gọn', c.left >= p.left && c.right <= p.right && c.top > p.top && c.bottom < p.bottom && c.height < 160, JSON.stringify([c, p])); }
pages.scrollTop = h * 20; await until('tự tải bài cũ hơn', () => pages.querySelectorAll('.post:not(.tail)').length === 47); check('không nhảy bài khi tải thêm', at() === 20, at());
const keep = pages.children[at()].dataset.id; __mock.feed.unshift({ ...__mock.feed[2], id: 'moi', canonical_uid: 'moi', user: 'uid-9', date: new Date().toISOString() }); await wait(400); $('feedReload').click();
if (!await until('có bài mới vẫn đứng đúng bài', () => pages.children[at()]?.dataset.id === keep && at() === 21 && Math.abs(pages.scrollTop - 21 * h) < 2)) bad.push(JSON.stringify([keep, at(), pages.children[at()]?.dataset.id, pages.scrollTop / h, pages.children.length]));
$('feedMode').click(); await until('lưới vẽ được ảnh nhỏ', () => document.querySelectorAll('.cell:not(.waiting):not(.broken)').length >= 12);
check('lưới 4 cột', new Set([...document.querySelectorAll('.cell')].map(c => Math.round(c.getBoundingClientRect().left))).size === 4);
$('feedWho').click(); await wait(300); [...document.querySelectorAll('.mate')].find(m => m.textContent.includes('Nguyệt Anh')).click(); await until('lọc một người', () => document.querySelectorAll('#feedGrid .cell').length === 11);
$('feedClose').click(); await until('về màn chụp', () => document.body.dataset.screen === 'home' && $('feed').hidden && !$('home').style.transform);
// Màn Bạn bè: ba thẻ cùng chiều cao, danh sách cuộn bên trong, nút không bị kéo giãn, tên dài bị cắt gọn chứ không đẩy nút ra ngoài
const since = minutes => new Date(Date.now() - minutes * 60000).toISOString(), box2 = node => node.getBoundingClientRect(), tabTo = name => document.querySelector(`[data-mates=${name}]`).click(), sheet = $('friendsSheet');
__mock.bonds.incoming = [{ uid: 'uid-23', at: since(3) }, { uid: 'uid-20', at: since(200) }]; $('friendsOpen').click(); $('friendsReload').click(); await until('đếm lời mời', () => $('askTally').textContent === '2');
tabTo('list'); await until('đủ 11 bạn bè', () => document.querySelectorAll('#friendsList .friend').length === 11 && [...document.querySelectorAll('#friendsList strong')].every(n => !n.textContent.startsWith('Đang')));
await until('bảng trượt lên xong', () => Math.abs(box2(sheet).bottom - innerHeight) < 0.5);
const tall = box2(sheet), row = box2(document.querySelector('#friendsList .friend')), tools = [...document.querySelectorAll('#friendsList .friend:first-child .tool')].map(box2), rows = $('friendsList');
check('danh sách bạn bè nằm gọn', Math.abs(tall.bottom - innerHeight) < 1 && Math.abs(tall.height - innerHeight * 0.84) < 2 && row.height > 55 && row.height < 80 && tools.every(r => Math.abs(r.width - 38) < 1 && Math.abs(r.height - 38) < 1) && tools[2].right <= row.right && rows.scrollHeight > rows.clientHeight, JSON.stringify([tall, row, tools]));
rows.scrollTop = 1e5; await wait(120); { const last = box2(rows.lastElementChild), list = box2(rows); check('cuộn tới người cuối', last.bottom <= list.bottom + 1 && list.bottom <= innerHeight, JSON.stringify([last, list])); }
tabTo('asks'); await until('đọc tên người mời', () => $('askList').textContent.includes('Minh Anh') && $('askList').textContent.includes('Một cái tên'));
{ const first = document.querySelector('#askList .friend'), area = box2(first), yes = box2(first.querySelector('.yes')), close = box2(first.querySelector('.tool')), name = first.querySelector('strong');
  check('lời mời nằm gọn', Math.abs(box2(sheet).height - tall.height) < 1 && area.height < 80 && yes.width > 60 && yes.width < 100 && close.left >= yes.right && close.right <= area.right && name.scrollWidth > name.clientWidth, JSON.stringify([area, yes, close, name.clientWidth])); }
document.querySelectorAll('#askList .yes')[1].click(); await until('đồng ý kết bạn', () => $('friendTotal').textContent === '12' && document.querySelector('#askList .joined') && __mock.bonds.calls.at(-1).join() === 'acceptFriendRequest,uid-20,');
document.querySelector('#askList .friend:not(.joined) .who').click(); await until('thẻ người mời', () => !$('modal').hidden); { const [yes, no, later] = [...$('modalActions').children].map(box2); check('nút trên thẻ xếp đúng', yes.width > no.width * 1.8 && Math.abs(no.top - later.top) < 1 && Math.abs(no.width - later.width) < 1 && no.top > yes.bottom, JSON.stringify([yes, no, later])); $('modalActions').lastElementChild.click(); }
tabTo('add'); $('findInput').value = '@kiet_2k'; $('findInput').dispatchEvent(new Event('input')); $('findGo').click(); await until('tìm ra người', () => $('findResult').textContent.includes('Tuấn Kiệt') && $('findResult').querySelector('.primary'));
{ const card = box2($('findResult').firstElementChild), go = box2($('findResult').querySelector('.primary')), photo = box2($('findResult').querySelector('.huge')); check('thẻ tìm người nằm gọn', $('findInput').value === 'kiet_2k' && Math.abs(photo.width - 96) < 1 && Math.abs(photo.left + 48 - innerWidth / 2) < 1 && go.left > card.left && go.right < card.right && go.width > card.width * 0.8, JSON.stringify([card, go, photo])); }
$('findResult').querySelector('.primary').click(); await until('gửi lời mời', () => $('findResult').textContent.includes('Đã gửi lời mời') && __mock.bonds.outgoing.length === 1); $('backdrop').click();
// Chuỗi ngày nhắn tin: ngọn lửa cạnh tên, thẻ kỷ niệm nằm gọn, 8 huy hiệu xếp hai hàng
{ const texts = []; for (let d = 0; d < 16; d++) for (const sender of ['uid-1', 'uid-me']) { const at = new Date(); if (d) { at.setHours(12, sender === 'uid-me' ? 5 : 0, 0, 0); at.setDate(at.getDate() - d); } texts.unshift({ id: `w${d}${sender}`, sender, body: 'x', created_at: at.toISOString(), client_token: null, reactions: [] }); }
  __mock.chats.w1 = { peer: 'uid-1', unread: 0, seen: null, messages: texts.sort((a, b) => a.created_at < b.created_at ? -1 : 1) }; $('chatsOpen').click(); await until('ngọn lửa trong danh sách', () => [...document.querySelectorAll('#chatList .talk')].some(n => n.textContent.includes('Bẻoooo') && n.querySelector('.streak')?.textContent === '16'));
  [...document.querySelectorAll('#chatList .talk')].find(n => n.textContent.includes('Bẻoooo')).click(); await until('chúc mừng mốc 15', () => !$('modal').hidden && $('modalTitle').textContent === 'Chuỗi 16 ngày!'); const big = $('modalIcon').querySelector('.lua').offsetWidth; check('ngọn lửa to trong hộp chúc mừng', big === 104 && getComputedStyle($('modalIcon').querySelector('.lua')).backgroundImage.includes('lua.webp'), big);
  $('modalActions').firstElementChild.click(); await until('thẻ kỷ niệm', () => $('pairBody').textContent.includes('32tin nhắn')); await until('thẻ trượt lên xong', () => Math.abs(box2($('pairSheet')).bottom - innerHeight) < 0.5); const seals = [...document.querySelectorAll('.pair-grid > span')].map(box2), edge = box2($('pairSheet'));
  check('thẻ kỷ niệm nằm gọn', $('pairSheet').scrollWidth <= $('pairSheet').clientWidth && seals.length === 8 && new Set(seals.map(r => Math.round(r.top))).size === 2 && seals.every(r => r.left > edge.left && r.right < edge.right) && document.querySelectorAll('.pair-week .full').length === 7 && document.querySelectorAll('.pair-grid .got').length === 1, JSON.stringify(seals)); $('backdrop').click(); }
return JSON.stringify({ good: good.length, bad, giamChuyenDong: reduced, truot: steps });
"""

final class Page: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .failure(let error): stop("lỗi JS: \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
            case .success(let value):
                guard let text = value as? String else { stop("không có kết quả") }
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
DispatchQueue.main.asyncAfter(deadline: .now() + 120) { stop("quá 120 giây") }
app.run()
