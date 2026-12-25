// Mở bản web đang làm từ màn hình chính máy ảo, xem bong bóng nằm trên bảng hỏi thật của iPhone, đổi cài đặt Safari rồi mở lại.
import XCTest

final class ThuHoi: XCTestCase {
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let web = XCUIApplication(bundleIdentifier: "com.apple.webapp")
    private let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
    private let folder = ProcessInfo.processInfo.environment["THUMUC"] ?? "/tmp/hoi"
    private var count = 0

    private func shot(_ name: String) { count += 1; try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "%@/%02d-%@.png", folder, count, name))) }
    private func log(_ text: String) { print("THU \(text)") }
    private func box(_ e: XCUIElement) -> String { let f = e.frame; return String(format: "%.0f,%.0f %.0fx%.0f", f.minX, f.minY, f.width, f.height) }

    private func question(_ wait: TimeInterval, _ name: String, _ pause: useconds_t = 1_300_000) -> XCUIElement? {
        let until = Date().addingTimeInterval(wait)
        let yes = web.alerts.firstMatch.buttons.matching(NSPredicate(format: "label IN %@", ["Cho phép", "Allow"])).firstMatch
        repeat {
            if yes.exists {
                usleep(pause); shot(name)
                log("\(name): CÓ HỎI, bảng \(box(web.alerts.firstMatch)) «\(web.alerts.firstMatch.label)»")
                return yes
            }
            usleep(200_000)
        } while Date() < until
        shot(name); log("\(name): KHÔNG HỎI")
        return nil
    }
    /** Bấm Cho phép tới khi bảng hỏi mất hẳn; máy ảo chậm nên có khi cú chạm đầu bị trượt. */
    private func agree(_ yes: XCUIElement) {
        for turn in 1...4 { if !yes.exists { return }; yes.tap(); for _ in 0..<15 where yes.exists { usleep(200_000) }; if yes.exists { log("  bấm lần \(turn) chưa ăn") } }
    }
    private func open(_ title: String) {
        web.terminate(); sleep(1)
        XCUIDevice.shared.press(.home); sleep(1)
        let icon = home.icons[title].firstMatch
        guard icon.waitForExistence(timeout: 10) else { return log("không thấy icon") }
        for _ in 0..<4 where !icon.isHittable { home.swipeLeft(); sleep(1) }
        icon.tap(); log("mở \(title)")
    }
    private func row(_ name: String) -> XCUIElement? {
        for _ in 0..<9 {
            let item = settings.staticTexts[name].firstMatch
            if item.waitForExistence(timeout: 1.2), item.isHittable, item.frame.maxY < settings.frame.maxY - 110 { return item }
            settings.swipeUp(velocity: .slow); usleep(600_000)
        }
        return nil
    }
    private func allow(_ names: [String]) {
        settings.terminate(); settings.launch(); sleep(3)
        for name in ["Ứng dụng", "Safari"] { guard let item = row(name) else { return log("không thấy \(name)") }; if name == "Ứng dụng" { shot("cai-dat") }; item.tap(); sleep(3) }
        for name in names {
            guard let item = row(name) else { log("không thấy \(name)"); continue }
            shot("hang-\(name)"); item.tap(); sleep(2)
            settings.staticTexts["Cho phép"].firstMatch.tap(); sleep(1); shot("cho-phep-\(name)"); log("cài đặt \(name) → Cho phép")
            settings.navigationBars.buttons.firstMatch.tap(); sleep(2)
        }
    }

    func testHoi() throws {
        continueAfterFailure = true
        let title = "Khoảnh Khắc"
        open(title)
        if let yes = question(150, "lan1-camera") { agree(yes) }
        sleep(5); shot("lan1-xong")
        XCUIDevice.shared.press(.home); sleep(80)
        home.icons[title].firstMatch.tap(); log("quay lại sau 80 giây")
        if let yes = question(9, "quay-lai-sau-80-giay", 3_600_000) { agree(yes) }
        sleep(4); shot("quay-lai-xong")
        XCUIDevice.shared.press(.home); sleep(1)
        allow(["Camera"])
        XCUIDevice.shared.press(.home); sleep(1)
        home.icons[title].firstMatch.tap(); log("quay lại sau khi cho phép trong Cài đặt")
        _ = question(9, "vua-cho-phep", 700_000)
        sleep(3)
        open(title); _ = question(12, "mo-lai", 700_000)
    }
}
