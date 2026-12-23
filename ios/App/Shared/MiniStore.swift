import Foundation
import Security

/// Gói dữ liệu app để lại cho tiện ích ngoài màn hình chính: phiên đăng nhập, khung đang chọn, tên bạn bè, mấy bài mới nhất.
/// App và tiện ích là hai chương trình tách biệt. App tự ký thường không có App Group, nên gói được để ở cả hai chỗ:
/// App Group nếu chữ ký có quyền đó, và Keychain dùng chung của những app cùng chứng chỉ.
enum MiniStore {
    static let kind = "AnhBanBe"
    private static let service = "com.baonguyen.khoanhkhac.tienich"
    private static let account = "goi"
    private static let group = "group.com.baonguyen.khoanhkhac"
    private static let file = "tienich.json"

    private static var folder: URL? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
        return root.appendingPathComponent(file)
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
        clear()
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
        if let folder = folder, (try? data.write(to: folder, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil { places += "G" }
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
        if let folder = folder, let data = try? Data(contentsOf: folder) {
            let date = (try? FileManager.default.attributesOfItem(atPath: folder.path)[.modificationDate] as? Date) ?? .distantPast
            if best == nil || date > best!.date { best = (date, data) }
        }
        return best?.data
    }

    static func clear() {
        SecItemDelete(query() as CFDictionary)
        if let folder = folder { try? FileManager.default.removeItem(at: folder) }
    }

    /// Mã ngắn để nhìn ảnh chụp màn hình là biết tiện ích đọc được chỗ nào: K là số bản trong Keychain (hoặc mã lỗi), G là App Group.
    static func report() -> String {
        let (status, list) = copies()
        return "K\(status == errSecSuccess || status == errSecItemNotFound ? "\(list.count)" : "\(status)") G\(folder == nil ? 0 : 1)"
    }
}
