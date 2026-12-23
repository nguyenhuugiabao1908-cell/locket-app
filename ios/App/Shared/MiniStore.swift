import Foundation
import Security

/// Gói dữ liệu app để lại cho tiện ích ngoài màn hình chính: phiên đăng nhập, khung đang chọn, tên bạn bè, mấy bài mới nhất.
/// App và tiện ích là hai chương trình tách biệt. App tự ký thường không có App Group, nên gói được để ở cả hai chỗ:
/// App Group nếu chữ ký có quyền đó, và Keychain dùng chung của những app cùng chứng chỉ.
enum MiniStore {
    static let kind = "AnhBanBe"
    private static let service = "com.baonguyen.khoanhkhac.tienich"
    private static let account = "goi"

    /// Tệp gói trong những App Group mà chữ ký cho dùng. Chứng chỉ mua ngoài thường được cấp nhóm tên khác, tên đó ghi trong hồ sơ đi cùng app.
    private static let files: [URL] = {
        let here = Bundle.main.bundleURL // tiện ích nằm ở App.app/PlugIns/TienIch.appex, có công cụ ký chỉ để hồ sơ ở app
        let profiles = [here, here.deletingLastPathComponent().deletingLastPathComponent()].compactMap { try? Data(contentsOf: $0.appendingPathComponent("embedded.mobileprovision")) }
        var names = ["group.com.baonguyen.khoanhkhac"]
        for name in profiles.flatMap({ groups(in: $0) }) where !names.contains(name) { names.append(name) }
        return names.compactMap { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0)?.appendingPathComponent("\(service).json") }
    }()

    /// Tên các App Group ghi trong hồ sơ ký, là một tệp plist nằm giữa chữ ký số.
    static func groups(in profile: Data) -> [String] {
        guard let start = profile.range(of: Data("<?xml".utf8)), let end = profile.range(of: Data("</plist>".utf8), in: start.lowerBound..<profile.endIndex),
              let box = (try? PropertyListSerialization.propertyList(from: profile.subdata(in: start.lowerBound..<end.upperBound), format: nil)) as? [String: Any] else { return [] }
        return (box["Entitlements"] as? [String: Any])?["com.apple.security.application-groups"] as? [String] ?? []
    }

    private static func query(_ access: String? = nil) -> [String: Any] {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        if let access = access { query[kSecAttrAccessGroup as String] = access }
        return query
    }

    /// Tên các nhóm Keychain đang giữ gói, và lúc gói được ghi.
    private static func copies() -> (status: OSStatus, list: [(group: String, date: Date)]) {
        var search = query()
        search[kSecReturnAttributes as String] = true
        search[kSecMatchLimit as String] = kSecMatchLimitAll
        var found: CFTypeRef?
        let status = SecItemCopyMatching(search as CFDictionary, &found)
        let rows = found as? [[String: Any]] ?? []
        return (status, rows.compactMap { row in
            guard let name = row[kSecAttrAccessGroup as String] as? String else { return nil }
            return (name, row[kSecAttrModificationDate as String] as? Date ?? .distantPast)
        })
    }

    /// Ghi vào mọi chỗ ghi được. Trả về "K" khi có Keychain, "G" khi có App Group.
    @discardableResult
    static func save(_ data: Data) -> String {
        SecItemDelete(query() as CFDictionary)
        var places = ""
        func add(_ access: String?) -> OSStatus {
            var item = query(access)
            item[kSecValueData as String] = data
            // Tiện ích tự làm mới cả khi máy đang khóa, nên chỉ cần máy đã mở khóa một lần từ lúc bật.
            item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            return SecItemAdd(item as CFDictionary, nil)
        }
        if add(nil) == errSecSuccess {
            places += "K"
            // Mỗi công cụ ký đặt tên nhóm một kiểu, nên để thêm bản sao ở những nhóm mà tiện ích có thể được cấp.
            if let mine = copies().list.first?.group, let team = mine.split(separator: ".").first {
                for name in ["\(team).*", "\(team).com.baonguyen.khoanhkhac"] where name != mine { _ = add(name) }
            }
        }
        if files.filter({ (try? data.write(to: $0, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil }).count > 0 { places += "G" }
        return places
    }

    /// Bản mới nhất trong những chỗ đọc được.
    static func load() -> Data? {
        var best: (date: Date, data: Data)?
        for copy in copies().list {
            var search = query(copy.group)
            search[kSecReturnData as String] = true
            search[kSecMatchLimit as String] = kSecMatchLimitOne
            var item: CFTypeRef?
            guard SecItemCopyMatching(search as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { continue }
            if best == nil || copy.date > best!.date { best = (copy.date, data) }
        }
        for file in files {
            guard let data = try? Data(contentsOf: file) else { continue }
            let date = (try? FileManager.default.attributesOfItem(atPath: file.path)[.modificationDate] as? Date) ?? .distantPast
            if best == nil || date > best!.date { best = (date, data) }
        }
        return best?.data
    }

    static func clear() {
        SecItemDelete(query() as CFDictionary)
        for file in files { try? FileManager.default.removeItem(at: file) }
    }

    /// Chắc chắn không có gói nào, khác với lúc máy chưa mở khóa lần đầu nên chưa đọc được.
    static var isEmpty: Bool {
        let (status, list) = copies()
        return list.isEmpty && (status == errSecSuccess || status == errSecItemNotFound) && !files.contains { FileManager.default.fileExists(atPath: $0.path) }
    }

    /// Mã ngắn để nhìn ảnh chụp màn hình là biết tiện ích đọc được chỗ nào: K là số bản trong Keychain (hoặc mã lỗi), G là số App Group.
    static func report() -> String {
        let (status, list) = copies()
        return "K\(status == errSecSuccess || status == errSecItemNotFound ? "\(list.count)" : "\(status)") G\(files.count)"
    }
}
