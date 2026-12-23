import Foundation

/// Đọc gói dữ liệu của app và tự lấy bài mới nhất từ Locket cho tiện ích.
/// Chỉ dùng Foundation để kiểm thử được trên máy Mac (tests/tienich-test.swift).
/// Các yêu cầu gửi Locket do giao diện soạn sẵn (www/js/locket.js, hàm errands), ở đây chỉ điền mã đăng nhập vào.
struct MiniCaption: Equatable {
    var text: String
    var icon = ""
    var colors: [String] = []
    var color = "#FFFFFF"
}

struct MiniPost: Equatable {
    var id: String
    var user: String
    var at: Date
    var photo: URL
    var caption: MiniCaption?
}

struct MiniFrame: Equatable {
    var id: String
    var win: [Double]    // ô ảnh: x, y, rộng, cao, bo góc
    var inset: [Double]  // lề nhãn chữ: trên, phải, dưới, trái, phải của caption
    var foot: [Double]?  // chỗ viết caption trên giấy (khung Polaroid)
    var hash: String
}

struct MiniState: Equatable {
    enum Problem: Equatable { case none, noData, locked, signedOut, offline, empty }
    var problem = Problem.none
    var post: MiniPost?
    var name = ""
    var avatar: URL?
    var streak = 0
    var postedToday = false
    var unseen = 0
    var frame: MiniFrame?
}

struct MiniFeed {
    typealias Fetch = (URLRequest) async throws -> (Data, Int)
    static let lockURL = URL(string: "https://raw.githubusercontent.com/nguyenhuugiabao1908-cell/locket-app/main/khoa-app.json")!
    private static let apiHosts: Set<String> = ["securetoken.googleapis.com", "api.locketcamera.com"]
    private static let mediaHosts: Set<String> = ["firebasestorage.googleapis.com", "cdn.locketcamera.com", "locket.cam"]
    /// Bản thử trên máy ảo lấy ảnh mẫu ở chỗ khác.
    static var extraHost: String?

    let fetch: Fetch

    // MARK: - Trạng thái để vẽ

    /// fresh: gói mới ghi trong vòng chừng này giây thì dùng luôn bài app gửi sang, khỏi hỏi lại Locket.
    func state(from package: Data?, now: Date = Date(), fresh: TimeInterval = 90) async -> MiniState {
        if await isLocked() { return MiniState(problem: .locked) }
        guard let package = package, let box = (try? JSONSerialization.jsonObject(with: package)) as? [String: Any], let uid = box["uid"] as? String else { return MiniState(problem: .noData) }
        var state = MiniState()
        state.frame = Self.frame(box["frame"] as? [String: Any])
        let seen = Self.date(box["seen"]) ?? .distantPast
        var posts = Self.saved(box["posts"])
        Self.apply(streak: box["streak"] as? [String: Any], to: &state, now: now)
        let written = (box["at"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) } ?? .distantPast
        if now.timeIntervalSince(written) > fresh {
            switch await latest(box) {
            case .success(let answer):
                posts = answer.posts
                if let streak = answer.streak { Self.apply(streak: streak, to: &state, now: now) }
            case .failure(let problem):
                state.problem = problem // vẫn hiện bài đã có, chỉ là chưa mới
            }
        }
        let others = posts.filter { $0.user != uid }.sorted { $0.at > $1.at }
        state.post = others.first
        state.unseen = others.filter { $0.at > seen }.count
        if let post = state.post {
            let person = (box["people"] as? [String: Any])?[post.user] as? [String]
            state.name = person?.first ?? "Bạn Locket"
            state.avatar = person.flatMap { $0.count > 1 ? Self.media($0[1]) : nil }
        } else if state.problem == .none { state.problem = .empty }
        return state
    }

    /// Cùng lệnh khóa từ xa với app.
    private func isLocked() async -> Bool {
        var request = URLRequest(url: Self.lockURL)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 8
        guard let (data, status) = try? await fetch(request), status == 200, let box = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return false }
        return box["khoa"] as? Bool == true
    }

    // MARK: - Hỏi Locket

    private struct Answer { var posts: [MiniPost]; var streak: [String: Any]? }
    private enum Outcome { case success(Answer), failure(MiniState.Problem) }

    private func latest(_ box: [String: Any]) async -> Outcome {
        guard let refresh = box["refreshToken"] as? String, !refresh.isEmpty else { return .failure(.signedOut) }
        let safe = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        guard let first = Self.request(box["refresh"], filling: ["{refresh}": refresh.addingPercentEncoding(withAllowedCharacters: safe) ?? ""]) else { return .failure(.noData) }
        do {
            let (data, status) = try await fetch(first)
            guard status == 200, let answer = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let token = answer["id_token"] as? String else { return .failure(status == 400 || status == 401 || status == 403 ? .signedOut : .offline) }
            guard let second = Self.request(box["latest"], filling: ["{token}": token]) else { return .failure(.noData) }
            let (body, code) = try await fetch(second)
            guard code == 200, let reply = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] else { return .failure(code == 401 ? .signedOut : .offline) }
            let result = reply["result"] as? [String: Any] ?? reply
            guard let rows = result["data"] as? [[String: Any]] else { return .failure(.offline) }
            return .success(Answer(posts: rows.compactMap(Self.post), streak: result["streak"] as? [String: Any]))
        } catch { return .failure(.offline) }
    }

    /// Chỉ gửi tới máy chủ của Locket, kể cả khi gói dữ liệu ghi khác.
    private static func request(_ value: Any?, filling words: [String: String]) -> URLRequest? {
        guard let box = value as? [String: Any], let text = box["url"] as? String, let url = URL(string: text), url.scheme == "https", let host = url.host, apiHosts.contains(host) else { return nil }
        let fill = { (text: String) in words.reduce(text) { $0.replacingOccurrences(of: $1.key, with: $1.value) } }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 15
        for (name, value) in box["headers"] as? [String: String] ?? [:] { request.setValue(fill(value), forHTTPHeaderField: name) }
        request.httpBody = Data(fill(box["body"] as? String ?? "").utf8)
        return request
    }

    // MARK: - Đọc dữ liệu

    static func media(_ value: Any?) -> URL? {
        guard let text = value as? String, let url = URL(string: text), url.scheme == "https", let host = url.host, mediaHosts.contains(host) || host == extraHost else { return nil }
        return url
    }

    /// Ngày của bài: chuỗi ISO, số giây, số mili giây, hoặc { _seconds }.
    static func date(_ value: Any?) -> Date? {
        if let box = value as? [String: Any] { return date(box["_seconds"] ?? box["seconds"]) }
        if let number = value as? NSNumber { let raw = number.doubleValue; return raw > 0 ? Date(timeIntervalSince1970: raw > 1e11 ? raw / 1000 : raw) : nil }
        guard let text = value as? String else { return nil }
        let reader = ISO8601DateFormatter()
        for options: ISO8601DateFormatter.Options in [[.withInternetDateTime, .withFractionalSeconds], [.withInternetDateTime]] {
            reader.formatOptions = options
            if let date = reader.date(from: text) { return date }
        }
        return nil
    }

    private static func owner(_ value: Any?) -> String? {
        let text = ((value as? [String: Any])?["uid"] ?? value) as? String ?? ""
        let id = text.contains("/") ? text.components(separatedBy: "/users/").last ?? "" : text
        return id.isEmpty || id.contains("/") || id.count > 128 ? nil : id
    }

    /// Một bài do Locket trả về.
    static func post(_ row: [String: Any]) -> MiniPost? {
        guard let user = owner(row["user"]) ?? owner(row["user_uid"]), let at = date(row["date"]), let photo = media(row["thumbnail_url"]) ?? media(row["image_url"]) else { return nil }
        let id = [row["canonical_uid"], row["moment_uid"], row["id"]].compactMap { $0 as? String }.first ?? photo.lastPathComponent
        return MiniPost(id: id, user: user, at: at, photo: photo, caption: caption(row["overlays"], row["caption"]))
    }

    /// Bài app gửi sang, đã được giao diện đọc sẵn.
    private static func saved(_ value: Any?) -> [MiniPost] {
        (value as? [[String: Any]] ?? []).compactMap { row in
            guard let id = row["id"] as? String, let user = row["user"] as? String, let at = date(row["at"]), let photo = media(row["photo"]) else { return nil }
            var caption: MiniCaption?
            if let box = row["caption"] as? [String: Any], let text = box["text"] as? String, !text.isEmpty {
                caption = MiniCaption(text: text, icon: box["icon"] as? String ?? "", colors: box["colors"] as? [String] ?? [], color: box["color"] as? String ?? "#FFFFFF")
            }
            return MiniPost(id: id, user: user, at: at, photo: photo, caption: caption)
        }
    }

    private static let icons = ["music": "🎵", "time": "🕐", "location": "📍", "weather": "🌤️", "streak": "🔥", "battery": "🔋", "heart": "💛"]

    static func caption(_ overlays: Any?, _ plain: Any?) -> MiniCaption? {
        let overlay = (overlays as? [[String: Any]] ?? []).first { $0["data"] is [String: Any] || $0["alt_text"] is String }
        let data = overlay?["data"] as? [String: Any] ?? [:], kind = (data["type"] as? String ?? "").lowercased(), payload = data["payload"] as? [String: Any] ?? [:]
        var text = (data["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines), icon = ""
        if kind == "review", let rating = (payload["rating"] as? NSNumber)?.doubleValue, rating > 0 {
            let stars = min(5, max(1, Int(rating.rounded())))
            text = String(repeating: "★", count: stars) + String(repeating: "☆", count: 5 - stars)
        } else if kind == "music", text.isEmpty {
            text = [payload["song_title"], payload["artist"]].compactMap { $0 as? String }.joined(separator: " - ")
        }
        if text.isEmpty {
            text = (overlay?["alt_text"] as? String ?? plain as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        } else if kind != "review" {
            let mark = data["icon"] as? [String: Any], sign = mark?["data"] as? String ?? data["icon"] as? String ?? ""
            let emoji = (mark?["type"] as? String ?? "emoji") == "emoji" && !sign.isEmpty && sign.count <= 4 && !sign.unicodeScalars.allSatisfy { $0.isASCII }
            icon = emoji ? sign : icons[kind] ?? ""
        }
        guard !text.isEmpty else { return nil }
        let colors = ((data["background"] as? [String: Any])?["colors"] as? [String] ?? []).filter { $0.hasPrefix("#") && ($0.count == 7 || $0.count == 9) }
        return MiniCaption(text: String(text.prefix(200)), icon: icon, colors: Array(colors.prefix(4)), color: data["text_color"] as? String ?? "#FFFFFF")
    }

    private static func frame(_ box: [String: Any]?) -> MiniFrame? {
        guard let box = box, let id = box["id"] as? String, !id.isEmpty, id.unicodeScalars.allSatisfy({ CharacterSet.lowercaseLetters.contains($0) && $0.isASCII }),
              let win = box["win"] as? [Double], win.count == 5, let inset = box["inset"] as? [Double], inset.count >= 4 else { return nil }
        return MiniFrame(id: id, win: win, inset: inset, foot: (box["foot"] as? [Double]).flatMap { $0.count == 4 ? $0 : nil }, hash: box["hash"] as? String ?? "")
    }

    /// Chuỗi còn sống khi hôm nay hoặc hôm qua có đăng.
    private static func apply(streak: [String: Any]?, to state: inout MiniState, now: Date) {
        guard let streak = streak, let count = (streak["count"] as? NSNumber)?.intValue, count > 0 else { return }
        let day = (streak["day"] ?? streak["last_updated_yyyymmdd"]).map { "\($0)" } ?? ""
        let writer = DateFormatter()
        writer.locale = Locale(identifier: "en_US_POSIX")
        writer.calendar = Calendar(identifier: .gregorian)
        writer.dateFormat = "yyyyMMdd"
        let today = writer.string(from: now), yesterday = writer.string(from: now.addingTimeInterval(-86400))
        state.postedToday = day == today
        state.streak = day == today || day == yesterday ? count : 0
    }
}
