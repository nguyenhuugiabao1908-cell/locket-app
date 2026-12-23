import CryptoKit
import SwiftUI
import WidgetKit

@main
struct TienIch: WidgetBundle {
    var body: some Widget { AnhBanBe() }
}

struct AnhBanBe: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: MiniStore.kind, provider: MiniProvider()) { MiniView(entry: $0) }
            .configurationDisplayName("Ảnh bạn bè")
            .description("Khoảnh khắc mới nhất của bạn bè, nằm trong khung bạn chọn.")
            .supportedFamilies([.systemSmall, .systemLarge])
            .edgeToEdge()
    }
}

private extension WidgetConfiguration {
    /// Từ iOS 17 tiện ích có sẵn lề trống; ở đây ảnh cần tràn hết ô.
    func edgeToEdge() -> some WidgetConfiguration {
        if #available(iOS 17.0, *) { return contentMarginsDisabled() }
        return self
    }
}

struct MiniEntry: TimelineEntry {
    let date: Date
    let picture: UIImage
    let label: String
}

struct MiniView: View {
    let entry: MiniEntry

    var body: some View {
        picture
            .unredacted() // lúc chờ dữ liệu iOS che trắng mọi ảnh; ở đây đã có sẵn ảnh mẫu
            .accessibilityLabel(entry.label)
            .widgetURL(URL(string: "khoanhkhac://bai"))
            .modifier(Backdrop())
    }

    /// Màn hình chính nhuộm màu (iOS 18 trở lên) vẫn giữ nguyên màu của ảnh.
    @ViewBuilder private var picture: some View {
        if #available(iOS 18.0, *) {
            Image(uiImage: entry.picture).resizable().widgetAccentedRenderingMode(.fullColor)
        } else {
            Image(uiImage: entry.picture).resizable()
        }
    }

    private struct Backdrop: ViewModifier {
        func body(content: Content) -> some View {
            if #available(iOS 17.0, *) {
                content.containerBackground(for: .widget) { Color(red: 0.16, green: 0.12, blue: 0.22) }
            } else {
                content
            }
        }
    }
}

struct MiniProvider: TimelineProvider {
    private let feed = MiniFeed { request in
        let (data, response) = try await MiniMedia.session.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }

    init() {
        #if DEBUG
        MiniFeed.extraHost = "raw.githubusercontent.com"
        #endif
    }

    private func paper(_ context: Context) -> MiniArt {
        MiniArt(size: context.displaySize, scale: UIScreen.main.scale, tall: context.family == .systemLarge)
    }

    func placeholder(in context: Context) -> MiniEntry { sample(context) }

    func getSnapshot(in context: Context, completion: @escaping (MiniEntry) -> Void) {
        if context.isPreview { return completion(sample(context)) }
        Task { completion(await make(context).entry) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MiniEntry>) -> Void) {
        Task {
            let (entry, trouble) = await make(context), hour = Calendar.current.component(.hour, from: entry.date)
            // iPhone cho khoảng 40 tới 70 lần làm mới mỗi ngày, nên ban đêm hỏi thưa hơn.
            let minutes = trouble ? 12 : hour < 6 ? 60 : 20
            completion(Timeline(entries: [entry], policy: .after(entry.date.addingTimeInterval(Double(minutes) * 60))))
        }
    }

    private func make(_ context: Context) async -> (entry: MiniEntry, trouble: Bool) {
        let art = paper(context), pixels = max(art.size.width, art.size.height) * art.scale, package = MiniStore.load(), state = await feed.state(from: package)
        if state.problem == .locked || package == nil && MiniStore.isEmpty { MiniMedia.forget() } // bị khóa hoặc đã đăng xuất: không giữ ảnh của bạn bè
        if let post = state.post, let data = await MiniMedia.photo(post), let photo = MiniArt.shrink(data, to: pixels) {
            var avatar: UIImage?
            if let url = state.avatar, let data = await MiniMedia.avatar(url) { avatar = MiniArt.shrink(data, to: 120) }
            var cover: UIImage?
            if let frame = state.frame, let data = await MiniMedia.cover(frame) { cover = MiniArt.shrink(data, to: pixels) }
            let label = "\(state.name): \(post.caption?.text ?? "khoảnh khắc mới")"
            return (MiniEntry(date: Date(), picture: art.picture(state, photo: photo, avatar: avatar, cover: cover), label: label), state.problem != .none)
        }
        let text: String
        switch state.problem {
        case .locked: text = "App đã bị khóa"
        case .noData: text = "Mở Khoảnh Khắc một lần để bắt đầu"
        case .signedOut: text = "Mở app và đăng nhập lại nhé"
        case .empty: text = "Bạn bè chưa đăng gì"
        case .offline, .none: text = "Đang chờ mạng để tải ảnh"
        }
        return (MiniEntry(date: Date(), picture: art.message(text, code: MiniStore.report(), sticker: MiniMedia.sticker()), label: text), state.problem != .locked && state.problem != .empty)
    }

    /// Ảnh mẫu trong bảng chọn tiện ích.
    private func sample(_ context: Context) -> MiniEntry {
        let art = paper(context), pixels = max(art.size.width, art.size.height) * art.scale
        var state = MiniState()
        state.post = MiniPost(id: "mau", user: "", at: Date(), photo: URL(string: "https://locket.cam")!, caption: MiniCaption(text: "Chiều nay đẹp quá", icon: "🌇"))
        state.name = "Khoảnh Khắc"
        state.streak = 7
        state.postedToday = true
        state.unseen = 2
        state.frame = MiniMedia.bundled(art.tall ? "may" : "meo")
        let photo = MiniMedia.file("mau", "jpg").flatMap { MiniArt.shrink($0, to: pixels) }, cover = state.frame.flatMap { MiniMedia.file($0.id, "webp") }.flatMap { MiniArt.shrink($0, to: pixels) }
        return MiniEntry(date: Date(), picture: art.picture(state, photo: photo, avatar: nil, cover: cover), label: "Ảnh mới nhất của bạn bè")
    }
}

/// Ảnh, khung và những gì đã tải. Mỗi loại chỉ giữ bản đang dùng, để tiện ích không phình ra trên máy.
enum MiniMedia {
    static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        configuration.timeoutIntervalForRequest = 20
        return URLSession(configuration: configuration)
    }()
    private static let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("tienich", isDirectory: true)

    private static func digest(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }

    /// Lấy bản đã giữ, không có thì tải. Tải được bản mới thì bỏ các bản cũ cùng loại.
    private static func keep(_ kind: String, _ key: String, _ url: URL, check: (Data) -> Bool = { _ in true }) async -> Data? {
        let name = "\(kind)-\(digest(Data(key.utf8)).prefix(24))", file = folder.appendingPathComponent(name)
        if let saved = try? Data(contentsOf: file), check(saved) { return saved }
        guard let (data, response) = try? await session.data(from: url), (response as? HTTPURLResponse)?.statusCode == 200, data.count > 100, data.count < 12_000_000, check(data) else { return nil }
        let files = FileManager.default
        try? files.createDirectory(at: folder, withIntermediateDirectories: true)
        for old in (try? files.contentsOfDirectory(atPath: folder.path)) ?? [] where old.hasPrefix("\(kind)-") && old != name { try? files.removeItem(at: folder.appendingPathComponent(old)) }
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return data
    }

    static func forget() { try? FileManager.default.removeItem(at: folder) }
    static func photo(_ post: MiniPost) async -> Data? { await keep("anh", post.id, post.photo) }
    static func avatar(_ url: URL) async -> Data? { await keep("mat", url.absoluteString, url) }

    /// Khung đóng sẵn trong IPA. Khung mới hoặc vừa vẽ lại thì tải từ chỗ phát hành, nên thêm khung không phải cài lại app.
    static func cover(_ frame: MiniFrame) async -> Data? {
        let own = file(frame.id, "webp"), same = { (data: Data) in frame.hash.isEmpty || digest(data).hasPrefix(frame.hash) }
        if let own = own, same(own) { return own }
        guard let url = URL(string: "https://raw.githubusercontent.com/nguyenhuugiabao1908-cell/locket-app/main/www/mini/\(frame.id).webp") else { return own }
        return await keep("khung", "\(frame.id)-\(frame.hash)", url, check: same) ?? own
    }

    static func file(_ name: String, _ type: String) -> Data? {
        Bundle.main.url(forResource: name, withExtension: type, subdirectory: "mini").flatMap { try? Data(contentsOf: $0) }
    }

    static func sticker() -> UIImage? {
        Bundle.main.url(forResource: "axo", withExtension: "webp").flatMap { try? Data(contentsOf: $0) }.flatMap { MiniArt.shrink($0, to: 320) }
    }

    static func bundled(_ id: String) -> MiniFrame? {
        guard let data = file("khung", "json"), let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]], let row = rows.first(where: { $0["id"] as? String == id }),
              let win = row["win"] as? [Double], let inset = row["inset"] as? [Double] else { return nil }
        return MiniFrame(id: id, win: win, inset: inset, foot: row["foot"] as? [Double], hash: "")
    }
}
