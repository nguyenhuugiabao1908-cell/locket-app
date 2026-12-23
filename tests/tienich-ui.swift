// Thêm tiện ích ra màn hình chính máy ảo như người dùng làm, chụp lại, rồi chạm vào để mở app.
import XCTest

final class ThuTienIch: XCTestCase {
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let app = XCUIApplication(bundleIdentifier: "com.baonguyen.khoanhkhac")
    private let folder = ProcessInfo.processInfo.environment["THUMUC"] ?? "/tmp/tienich"

    private func shot(_ name: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(folder)/\(name).png")) }
    private func note(_ name: String) { try? home.debugDescription.write(toFile: "\(folder)/\(name).txt", atomically: true, encoding: .utf8) }
    private func log(_ text: String) { print("THU \(text)") }
    private func button(_ part: String) -> XCUIElement { home.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", part)).firstMatch }

    @discardableResult
    private func tap(_ names: [String], _ wait: TimeInterval = 6) -> Bool {
        for name in names { let item = button(name); if item.waitForExistence(timeout: wait) { item.tap(); log("bấm \(name)"); return true } }
        log("không thấy \(names)"); return false
    }

    private func add(_ size: Int) {
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 2)
        sleep(1)
        if tap(["Edit"], 5) { sleep(1) }
        guard tap(["Add Widget"], 5) else { shot("ket-\(size)"); note("ket-\(size)"); return }
        sleep(3)
        let search = home.searchFields.firstMatch
        guard search.waitForExistence(timeout: 10) else { shot("ket-tim-\(size)"); note("ket-tim-\(size)"); return }
        search.tap()
        search.typeText("Khoảnh")
        sleep(3)
        shot("tim-\(size)")
        let row = home.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND NOT (elementType == %d)", "Khoảnh Khắc", XCUIElement.ElementType.icon.rawValue)).allElementsBoundByIndex.first { $0.isHittable && $0.frame.minY > 150 }
        guard let row = row else { note("ket-hang-\(size)"); return log("không thấy hàng Khoảnh Khắc") }
        row.tap()
        sleep(4)
        for _ in 0..<size { home.swipeLeft(); sleep(1) }
        shot("chon-\(size)")
        if size == 0 { note("chon") }
        guard tap(["Add Widget"], 6) else { note("ket-them-\(size)"); return }
        sleep(3)
        tap(["Done"], 4)
        sleep(2)
    }

    func testThemTienIch() throws {
        continueAfterFailure = true
        try? FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        app.launchArguments = ["-kk.tienich", ProcessInfo.processInfo.environment["GOI"] ?? ""]
        app.launch()
        sleep(5)
        shot("app")
        XCUIDevice.shared.press(.home)
        sleep(2)
        XCUIDevice.shared.press(.home)
        sleep(2)
        add(0)
        sleep(8)
        shot("nho")
        add(1)
        sleep(10)
        shot("lon")
        note("man-hinh")
        let widget = home.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Nguyệt Anh")).firstMatch
        log(widget.exists ? "tiện ích đọc được: \(widget.label)" : "không thấy chữ của tiện ích")
        if widget.exists { widget.tap(); sleep(5); shot("cham"); log("app mở: \(app.state == .runningForeground)") }
    }
}
