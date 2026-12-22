import CryptoKit
import Foundation

struct UpdateError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

/// Cập nhật phần giao diện (thư mục www) mà không cần cài lại IPA.
/// Chỉ dùng Foundation và CryptoKit để kiểm thử được trên máy Mac (tests/update-test.swift).
final class WebUpdate {
    /// Tăng số này khi phần Swift đổi theo cách mà giao diện mới cần đến.
    static let nativeVersion = 2

    struct File: Codable { let path: String; let sha256: String; let size: Int }
    struct Manifest: Codable { let build: Int; let minNative: Int; let notes: String; let files: [File] }
    private struct Version: Codable { let build: Int }

    private static let buildKey = "kk.web.build"
    private static let previousKey = "kk.web.previous"
    private static let pendingKey = "kk.web.pending"

    private let bundled: URL
    private let root: URL
    private let source: URL
    private let defaults: UserDefaults
    private let fetch: (URL) throws -> Data
    private let files = FileManager.default

    init(bundled: URL, root: URL, source: URL, defaults: UserDefaults, fetch: @escaping (URL) throws -> Data) {
        self.bundled = bundled
        self.root = root
        self.source = source
        self.defaults = defaults
        self.fetch = fetch
    }

    private func build(in folder: URL) -> Int {
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("version.json")),
              let version = try? JSONDecoder().decode(Version.self, from: data) else { return 0 }
        return version.build
    }

    private func folder(_ build: Int) -> URL { root.appendingPathComponent(String(build), isDirectory: true) }

    /// Bản đóng sẵn trong IPA.
    var bundledBuild: Int { build(in: bundled) }

    /// Bản mới đã chuyển sang nhưng chưa báo khởi động thành công.
    var isPending: Bool { defaults.bool(forKey: Self.pendingKey) }

    /// Bản đang dùng. Bản đã tải chỉ được dùng khi mới hơn bản trong IPA.
    var currentBuild: Int {
        let saved = defaults.integer(forKey: Self.buildKey)
        let index = folder(saved).appendingPathComponent("index.html").path
        return saved > bundledBuild && files.fileExists(atPath: index) ? saved : bundledBuild
    }

    var currentFolder: URL { currentBuild > bundledBuild ? folder(currentBuild) : bundled }

    /// Gọi khi mở app. Trả về thư mục cần nạp, hoặc nil để dùng bản trong IPA.
    func startup() -> URL? {
        rollback() // Lần trước bản mới không khởi động được thì bỏ nó.
        if currentBuild == bundledBuild {
            reset()
            return nil
        }
        return folder(currentBuild)
    }

    private func reset() {
        for key in [Self.buildKey, Self.previousKey, Self.pendingKey] { defaults.removeObject(forKey: key) }
        try? files.removeItem(at: root)
    }

    func rollback() {
        guard isPending else { return }
        try? files.removeItem(at: folder(defaults.integer(forKey: Self.buildKey)))
        defaults.set(defaults.integer(forKey: Self.previousKey), forKey: Self.buildKey)
        defaults.set(false, forKey: Self.pendingKey)
    }

    /// Bản đang chạy đã khởi động xong: xóa mọi bản cũ.
    func confirm() {
        defaults.set(false, forKey: Self.pendingKey)
        defaults.removeObject(forKey: Self.previousKey)
        let keep = String(currentBuild)
        for name in (try? files.contentsOfDirectory(atPath: root.path)) ?? [] where name != keep {
            try? files.removeItem(at: root.appendingPathComponent(name))
        }
    }

    private func url(_ path: String, version: Int) throws -> URL {
        var parts = URLComponents(url: source.appendingPathComponent(path), resolvingAgainstBaseURL: false)
        parts?.queryItems = [URLQueryItem(name: "v", value: String(version))]
        guard let url = parts?.url else { throw UpdateError("Địa chỉ cập nhật không hợp lệ") }
        return url
    }

    /// Không cho đường dẫn thoát ra ngoài thư mục cập nhật.
    private static func isSafe(_ path: String) -> Bool {
        path.split(separator: "/", omittingEmptySubsequences: false).allSatisfy {
            $0.range(of: "^[A-Za-z0-9_-][A-Za-z0-9_.-]*$", options: .regularExpression) != nil
        }
    }

    func check() throws -> Manifest {
        let data = try fetch(url("update.json", version: Int(Date().timeIntervalSince1970)))
        let manifest = try JSONDecoder().decode(Manifest.self, from: data)
        let names = Set(manifest.files.map { $0.path })
        guard manifest.files.count <= 200,
              names.contains("index.html"), names.contains("version.json"),
              manifest.files.allSatisfy({ Self.isSafe($0.path) && $0.size >= 0 && $0.size <= 10_000_000 }),
              manifest.files.reduce(0, { $0 + $1.size }) <= 30_000_000 else {
            throw UpdateError("Danh sách cập nhật không hợp lệ")
        }
        return manifest
    }

    private static func hash(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    /// Tải bản mới vào thư mục riêng. File không đổi thì chép từ bản đang dùng.
    func install(_ manifest: Manifest) throws -> URL {
        let previous = currentBuild
        guard manifest.build > previous else { throw UpdateError("Bạn đang dùng bản mới nhất") }
        guard manifest.minNative <= Self.nativeVersion else { throw UpdateError("Bản này cần cài IPA mới") }

        let staging = root.appendingPathComponent("tmp", isDirectory: true)
        try? files.removeItem(at: staging)
        try files.createDirectory(at: staging, withIntermediateDirectories: true)
        defer { try? files.removeItem(at: staging) }

        for file in manifest.files {
            var data = try? Data(contentsOf: currentFolder.appendingPathComponent(file.path))
            if data.map(Self.hash) != file.sha256 {
                data = try fetch(url("www/" + file.path, version: manifest.build))
            }
            guard let content = data, content.count == file.size, Self.hash(content) == file.sha256 else {
                throw UpdateError("Tải chưa đúng file \(file.path). Thử lại sau vài phút.")
            }
            let destination = staging.appendingPathComponent(file.path)
            try files.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
            try content.write(to: destination)
        }
        guard build(in: staging) == manifest.build else { throw UpdateError("Số phiên bản không khớp") }

        let target = folder(manifest.build)
        try? files.removeItem(at: target)
        try files.moveItem(at: staging, to: target)
        defaults.set(previous, forKey: Self.previousKey)
        defaults.set(manifest.build, forKey: Self.buildKey)
        defaults.set(true, forKey: Self.pendingKey)
        return target
    }
}
