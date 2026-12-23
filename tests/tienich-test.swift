// Kiểm phần đọc dữ liệu của tiện ích màn hình chính bằng máy chủ giả. Chạy trên máy Mac:
// swiftc -parse-as-library ios/App/Shared/*.swift tests/tienich-test.swift -o /tmp/tienich-test && /tmp/tienich-test
import Foundation

@main
struct Tests {
    static var bad = 0
    static func check(_ name: String, _ ok: Bool, _ more: Any = "") { print(ok ? "PASS \(name)" : "FAIL \(name) \(more)"); if !ok { bad += 1 } }

    static let now = ISO8601DateFormatter().date(from: "2026-12-23T13:00:00Z")!
    static func json(_ value: Any) -> Data { try! JSONSerialization.data(withJSONObject: value) }
    static func photo(_ name: String) -> String { "https://firebasestorage.googleapis.com/v0/b/locket-img/o/users%2Fx%2Fmoments%2F\(name).webp?alt=media&token=t" }

    static func package(at: Date, extra: [String: Any] = [:]) -> Data {
        json([
            "v": 1, "at": at.timeIntervalSince1970 * 1000, "uid": "toi", "refreshToken": "R/1+=", "seen": "2026-12-23T11:30:00.000Z",
            "refresh": ["url": "https://securetoken.googleapis.com/v1/token?key=K", "headers": ["Content-Type": "application/x-www-form-urlencoded"], "body": "grant_type=refresh_token&refresh_token={refresh}"],
            "latest": ["url": "https://api.locketcamera.com/getLatestMomentV2", "headers": ["Authorization": "Bearer {token}"], "body": "{\"data\":{\"fetch_streak\":true}}"],
            "frame": ["id": "meo", "name": "Tai mèo", "win": [0.1, 0.2, 0.8, 0.7, 0.1], "inset": [0.2, 0.1, 0.1, 0.1, 0.2], "hash": "abc"],
            "streak": ["count": 4, "day": "20261222"], "people": ["an": ["Nguyệt Anh", photo("mat")], "duc": ["Sơn Đức", ""]],
            "posts": [["id": "cu", "user": "duc", "at": "2026-12-23T12:00:00.000Z", "photo": photo("cu"), "caption": ["text": "Chào", "icon": "🌸", "colors": ["#FF9A9E", "#F6416C"], "color": "#FFFFFFE6"]]]
        ].merging(extra) { $1 })
    }
    static let latest: [String: Any] = ["result": ["status": 200, "streak": ["count": 5, "last_updated_yyyymmdd": 20261223], "missed_moments_count": 9, "data": [
        ["canonical_uid": "toi1", "user": "toi", "date": ["_seconds": 1798030500, "_nanoseconds": 0], "thumbnail_url": photo("toi1")],
        ["canonical_uid": "a", "user": "an", "date": ["_seconds": 1798030000, "_nanoseconds": 0], "thumbnail_url": photo("a"), "overlays": [["alt_text": "x", "data": ["type": "standard", "text": " Nữa rùi đóo ", "icon": ["type": "emoji", "data": "🚂"], "text_color": "#FFFFFFE6", "background": ["colors": []]]]]],
        ["canonical_uid": "b", "user": "projects/x/databases/(default)/documents/users/duc", "date": "2026-12-23T12:20:00Z", "thumbnail_url": photo("b"), "caption": "kiểu cũ"],
        ["canonical_uid": "c", "user": "an", "date": ["_seconds": 1798016000, "_nanoseconds": 0], "thumbnail_url": photo("c")],
        ["canonical_uid": "la", "user": "an", "date": ["_seconds": 1798035999, "_nanoseconds": 0], "thumbnail_url": "https://trang-la.example/x.webp"]
    ]]]

    static func main() async {
        var asked: [URLRequest] = [], locked = false, tokenStatus = 200, latestStatus = 200, offline = false
        let feed = MiniFeed { request in
            asked.append(request)
            if offline { throw URLError(.notConnectedToInternet) }
            switch request.url!.host! {
            case "raw.githubusercontent.com": return (json(["khoa": locked, "loiNhan": ""]), 200)
            case "securetoken.googleapis.com": return (json(tokenStatus == 200 ? ["id_token": "ID", "refresh_token": "R2"] : ["error": ["message": "TOKEN_EXPIRED"]]), tokenStatus)
            default: return (json(latest), latestStatus)
            }
        }
        let fresh = await feed.state(from: package(at: now), now: now)
        check("gói vừa gửi thì dùng luôn, không hỏi Locket", asked.count == 1 && fresh.post?.id == "cu" && fresh.name == "Sơn Đức" && fresh.avatar == nil && fresh.unseen == 1 && fresh.streak == 4 && !fresh.postedToday && fresh.problem == .none, fresh)
        check("khung và caption từ app", fresh.frame?.id == "meo" && fresh.frame?.win[1] == 0.2 && fresh.post?.caption == MiniCaption(text: "Chào", icon: "🌸", colors: ["#FF9A9E", "#F6416C"], color: "#FFFFFFE6"), fresh)

        asked = []
        let own = await feed.state(from: package(at: now.addingTimeInterval(-1800)), now: now)
        check("gói cũ thì tự lấy bài mới nhất, bỏ bài của mình và ảnh lạ", own.post?.id == "a" && own.name == "Nguyệt Anh" && own.avatar != nil && own.post?.caption == MiniCaption(text: "Nữa rùi đóo", icon: "🚂", colors: [], color: "#FFFFFFE6"), own)
        check("đếm bài chưa xem và chuỗi ngày", own.unseen == 2 && own.streak == 5 && own.postedToday, own)
        check("điền đúng mã đăng nhập", asked.count == 3 && String(data: asked[1].httpBody!, encoding: .utf8) == "grant_type=refresh_token&refresh_token=R%2F1%2B%3D" && asked[2].value(forHTTPHeaderField: "Authorization") == "Bearer ID" && asked[2].httpMethod == "POST", asked)

        tokenStatus = 400
        let out = await feed.state(from: package(at: .distantPast), now: now)
        check("hết phiên: vẫn hiện bài cũ, biết là cần đăng nhập lại", out.problem == .signedOut && out.post?.id == "cu", out)
        tokenStatus = 200; latestStatus = 503
        check("Locket lỗi tạm thời", await feed.state(from: package(at: .distantPast), now: now).problem == .offline)
        latestStatus = 200; offline = true
        check("mất mạng thì giữ bài cũ", await feed.state(from: package(at: .distantPast), now: now).post?.id == "cu")
        offline = false; locked = true
        let shut = await feed.state(from: package(at: now), now: now)
        check("app bị khóa từ xa thì tiện ích cũng khóa", shut.problem == .locked && shut.post == nil, shut)
        locked = false; asked = []
        check("chưa có gói", await feed.state(from: nil, now: now).problem == .noData && asked.count == 1)
        asked = []
        let fake = await feed.state(from: package(at: .distantPast, extra: ["refresh": ["url": "https://trang-la.example/token", "body": "{refresh}"]]), now: now)
        check("không gửi phiên tới máy chủ lạ", fake.problem == .noData && !asked.contains { $0.url?.host == "trang-la.example" }, asked)
        let none = await feed.state(from: package(at: now, extra: ["posts": [], "streak": ["count": 9, "day": "20261220"], "frame": NSNull()]), now: now)
        check("chưa ai đăng; chuỗi đã đứt; không khung", none.problem == .empty && none.streak == 0 && none.frame == nil, none)
        let kinds = [["type": "time", "text": "10:24", "icon": ["type": "sf_symbol", "data": "clock.fill"]], ["type": "review", "payload": ["rating": 4]], ["type": "music", "payload": ["song_title": "Bó Hoa", "artist": "Nhóm Thử"]]] as [[String: Any]]
        let texts = kinds.map { MiniFeed.caption([["data": $0]], nil) }
        check("caption giờ, đánh giá, nhạc", texts[0]?.icon == "🕐" && texts[1]?.text == "★★★★☆" && texts[2]?.text == "Bó Hoa - Nhóm Thử" && MiniFeed.caption(nil, " cũ ")?.text == "cũ" && MiniFeed.caption([], "") == nil, texts)
        check("đọc ngày các kiểu", MiniFeed.date(1766494000) == MiniFeed.date(["_seconds": 1766494000]) && MiniFeed.date(1766494000000.0) == MiniFeed.date(1766494000) && MiniFeed.date("2026-12-23T12:20:00Z") != nil && MiniFeed.date("hôm qua") == nil)
        let plist = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><plist version=\"1.0\"><dict><key>Entitlements</key><dict><key>com.apple.security.application-groups</key><array><string>group.a</string><string>group.b</string></array></dict></dict></plist>"
        let signed = Data([0x30, 0x82, 0x00, 0xff]) + Data(plist.utf8) + Data([0xa0, 0x00, 0x3c])
        check("tên App Group trong hồ sơ ký", MiniStore.groups(in: signed) == ["group.a", "group.b"] && MiniStore.groups(in: Data("không phải hồ sơ".utf8)).isEmpty && MiniStore.groups(in: Data(plist.replacingOccurrences(of: "Entitlements", with: "Khac").utf8)).isEmpty)
        print(bad == 0 ? "TẤT CẢ ĐẠT" : "\(bad) mục hỏng")
        exit(bad == 0 ? 0 : 1)
    }
}
