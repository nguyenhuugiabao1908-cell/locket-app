// Kiểm thử phần cập nhật trong app, chạy trên máy Mac:
//   swiftc ios/App/App/WebUpdate.swift ios/App/App/AppLock.swift tests/update-test.swift -o /tmp/update-test && /tmp/update-test
import CryptoKit
import Foundation

@main
struct UpdateTest {
    static func check(_ condition: Bool, _ message: String) {
        print((condition ? "PASS " : "FAIL ") + message)
        if !condition { exit(1) }
    }

    static func main() throws {
        let files = FileManager.default
        let base = files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let bundled = base.appendingPathComponent("bundled")
        let root = base.appendingPathComponent("web")
        let suite = "kk.test." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer {
            defaults.removePersistentDomain(forName: suite)
            try? files.removeItem(at: base)
        }

        func release(_ build: Int) -> [String: Data] {
            [
                "index.html": Data("<html></html>".utf8),
                "js/app.js": Data("// bản \(build)".utf8),
                "version.json": Data("{\"build\": \(build)}".utf8)
            ]
        }
        func write(_ content: [String: Data], to folder: URL) throws {
            for (path, data) in content {
                let url = folder.appendingPathComponent(path)
                try files.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
                try data.write(to: url)
            }
        }

        // Máy chủ giả.
        var server: [String: Data] = [:]
        var fetched: [String] = []
        func publish(_ build: Int, minNative: Int = 1, extra: [String: Any]? = nil) throws {
            let content = release(build)
            var list: [[String: Any]] = content.map { path, data in
                ["path": path, "size": data.count, "sha256": SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()]
            }
            if let extra = extra { list.append(extra) }
            server = ["/update.json": try JSONSerialization.data(withJSONObject: ["build": build, "minNative": minNative, "notes": "thử", "files": list])]
            for (path, data) in content { server["/www/" + path] = data }
        }

        func makeUpdater() -> WebUpdate {
            WebUpdate(bundled: bundled, root: root, source: URL(string: "https://example.invalid/")!, defaults: defaults) { url in
                fetched.append(url.path)
                guard let data = server[url.path] else { throw UpdateError("404") }
                return data
            }
        }
        func exists(_ build: Int) -> Bool { files.fileExists(atPath: root.appendingPathComponent("\(build)/index.html").path) }
        func appText(_ updater: WebUpdate) -> String {
            (try? String(contentsOf: updater.currentFolder.appendingPathComponent("js/app.js"), encoding: .utf8)) ?? ""
        }

        try write(release(1), to: bundled)
        let updater = makeUpdater()
        check(updater.startup() == nil && updater.currentBuild == 1, "lúc đầu dùng bản trong IPA")

        try publish(2)
        fetched = []
        _ = try updater.install(try updater.check())
        check(updater.isPending && updater.currentBuild == 2 && appText(updater) == "// bản 2", "tải bản 2")
        check(!fetched.contains("/www/index.html") && fetched.contains("/www/js/app.js"), "chỉ tải file đã đổi")
        updater.confirm()
        check(makeUpdater().startup()?.lastPathComponent == "2", "mở lại vẫn dùng bản 2")

        try publish(3)
        _ = try updater.install(try updater.check())
        let restarted = makeUpdater()
        check(restarted.startup()?.lastPathComponent == "2" && !exists(3), "bản 3 không khởi động được thì quay về bản 2")

        _ = try restarted.install(try restarted.check())
        check(exists(2) && exists(3), "giữ bản cũ cho tới khi bản mới chạy được")
        restarted.confirm()
        check(!exists(2) && exists(3), "chạy được thì xóa bản cũ")

        try publish(4)
        server["/www/js/app.js"] = Data("// bị sửa".utf8)
        var failed = false
        do { _ = try restarted.install(try restarted.check()) } catch { failed = true }
        check(failed && restarted.currentBuild == 3 && !restarted.isPending && !exists(4), "file sai mã băm thì không cài")
        check(!files.fileExists(atPath: root.appendingPathComponent("tmp").path), "không để lại file dở")

        try publish(4, extra: ["path": "../../x", "size": 1, "sha256": "00"])
        failed = false
        do { _ = try restarted.check() } catch { failed = true }
        check(failed, "chặn đường dẫn thoát ra ngoài")

        try publish(4, minNative: 99)
        failed = false
        do { _ = try restarted.install(try restarted.check()) } catch { failed = true }
        check(failed, "bản cần IPA mới thì không cài")

        // Khóa từ xa
        let lock = AppLock(defaults: defaults)
        check(!lock.isLocked, "bình thường không khóa")
        lock.update(with: Data(#"{"khoa": true, "loiNhan": "Hết hạn chia sẻ"}"#.utf8))
        check(lock.isLocked && lock.message == "Hết hạn chia sẻ", "chủ app bật khóa thì khóa, có lời nhắn")
        lock.update(with: nil)
        lock.update(with: Data("404: Not Found".utf8))
        check(AppLock(defaults: defaults).isLocked, "mất mạng hoặc mở lại app vẫn khóa")
        lock.update(with: Data(#"{"khoa": false, "loiNhan": ""}"#.utf8))
        lock.update(with: Data("lỗi".utf8))
        check(!lock.isLocked, "chủ app mở lại thì dùng được, GitHub lỗi không tự khóa")

        try write(release(5), to: bundled)
        check(makeUpdater().startup() == nil && !files.fileExists(atPath: root.path), "cài IPA mới hơn thì bỏ bản đã tải")
    }
}
