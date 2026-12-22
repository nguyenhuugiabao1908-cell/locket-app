import Foundation

/// Khóa app từ xa. Chủ repo đổi file `khoa-app.json` (bằng nút "Khóa hoặc mở app" trong tab Actions),
/// app đọc file đó khi mở và trong lúc dùng. Khóa có thể mở lại, không xóa gì ngoài phiên đăng nhập trong app.
/// Chỉ dùng Foundation để kiểm thử được trên máy Mac (tests/update-test.swift).
final class AppLock {
    struct Status: Codable { let khoa: Bool; let loiNhan: String? }

    private static let lockedKey = "kk.locked"
    private static let messageKey = "kk.locked.message"
    private let defaults: UserDefaults

    init(defaults: UserDefaults) { self.defaults = defaults }

    /// Được nhớ trên máy, nên tắt mạng hay mở lại app vẫn còn khóa.
    var isLocked: Bool { defaults.bool(forKey: Self.lockedKey) }

    var message: String {
        let text = defaults.string(forKey: Self.messageKey) ?? ""
        return text.isEmpty ? "Chủ ứng dụng đã ngừng chia sẻ app này." : text
    }

    /// Chỉ đổi trạng thái khi đọc được câu trả lời hợp lệ. Mất mạng hay GitHub lỗi thì giữ nguyên.
    @discardableResult
    func update(with data: Data?) -> Bool {
        guard let data = data, let status = try? JSONDecoder().decode(Status.self, from: data) else { return false }
        defaults.set(status.khoa, forKey: Self.lockedKey)
        defaults.set(status.khoa ? String((status.loiNhan ?? "").prefix(300)) : "", forKey: Self.messageKey)
        return true
    }
}
