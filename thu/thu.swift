// Mở trang thử từ màn hình chính máy ảo, xem iPhone hỏi camera ra sao, đổi cài đặt Safari sang "Cho phép" rồi mở lại.
import XCTest

final class ThuHoi: XCTestCase {
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private let web = XCUIApplication(bundleIdentifier: "com.apple.webapp")
    private let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
    private let folder = ProcessInfo.processInfo.environment["THUMUC"] ?? "/tmp/hoi"
    private var count = 0

    private func shot(_ name: String) { count += 1; try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "%@/%02d-%@.png", folder, count, name))) }
    private func log(_ text: String) { print("THU \(text)") }
    private func dump(_ app: XCUIApplication, _ name: String) {
        try? app.debugDescription.write(toFile: "\(folder)/\(name).txt", atomically: true, encoding: .utf8)
    }
    private func find(_ app: XCUIApplication, _ names: [String], _ wait: TimeInterval = 5, contains: Bool = false) -> XCUIElement? {
        let format = contains ? "label CONTAINS[c] %@ OR identifier CONTAINS[c] %@" : "label ==[c] %@ OR identifier ==[c] %@"
        let query = app.descendants(matching: .any).matching(NSCompoundPredicate(orPredicateWithSubpredicates: names.map { NSPredicate(format: format, $0, $0) }))
        guard query.firstMatch.waitForExistence(timeout: wait) else { return nil }
        return query.allElementsBoundByIndex.first { $0.isHittable } ?? query.firstMatch
    }
    private func box(_ e: XCUIElement) -> String { let f = e.frame; return String(format: "%.0f,%.0f %.0fx%.0f", f.minX, f.minY, f.width, f.height) }

    /** Bảng hỏi đang hiện không; ghi lại vị trí. */
    private func question(_ wait: TimeInterval, _ name: String) -> XCUIElement? {
        let until = Date().addingTimeInterval(wait)
        repeat {
            for app in [web, home, safari] where app.state != .notRunning {
                let yes = app.buttons.matching(NSPredicate(format: "label IN %@", ["Cho phép", "Allow"])).firstMatch
                if yes.exists {
                    usleep(900_000)
                    shot(name)
                    log("\(name): CÓ HỎI trong \(app == web ? "webapp" : app == home ? "springboard" : "safari"), nút \(box(yes))")
                    for alert in app.alerts.allElementsBoundByIndex { log("  alert \(box(alert)) «\(alert.label)»") }
                    for text in app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@ OR label CONTAINS[c] %@", "muốn", "would like")).allElementsBoundByIndex { log("  chữ \(box(text)) «\(text.label)»") }
                    for b in app.buttons.matching(NSPredicate(format: "label IN %@", ["Hủy", "Từ chối", "Không cho phép", "Cancel", "Don’t Allow"])).allElementsBoundByIndex { log("  nút \(box(b)) «\(b.label)»") }
                    return yes
                }
            }
            usleep(200_000)
        } while Date() < until
        shot(name)
        log("\(name): KHÔNG HỎI")
        return nil
    }

    private func open(_ title: String) -> Bool {
        XCUIDevice.shared.press(.home); sleep(1)
        XCUIDevice.shared.press(.home); sleep(1)
        let icon = home.icons[title].firstMatch
        guard icon.waitForExistence(timeout: 5) else { return false }
        for _ in 0..<4 where !icon.isHittable { home.swipeLeft(); sleep(1) }
        icon.tap()
        return true
    }

    private func addByHand() {
        safari.activate(); sleep(4)
        shot("safari")
        for b in safari.buttons.allElementsBoundByIndex { log("safari nút «\(b.label)» #\(b.identifier) \(box(b))") }
        if let more = find(safari, ["MoreMenuButton", "Thêm", "More"], 3) { more.tap(); sleep(2); shot("safari-menu") }
        if let share = find(safari, ["ShareButton", "Chia sẻ", "Share"], 4) { share.tap(); sleep(3); shot("chia-se") } else { dump(safari, "safari") }
        if find(safari, ["Thêm vào MH chính", "Add to Home Screen"], 3) == nil, let all = find(safari, ["Xem thêm", "View More"], 2) { all.tap(); sleep(2) }
        for _ in 0..<4 { if let add = find(safari, ["Thêm vào MH chính", "Add to Home Screen"], 2), add.isHittable { add.tap(); break }; safari.swipeUp(); sleep(1) }
        sleep(3); shot("them")
        if let ok = find(safari, ["Thêm", "Add"], 3) { ok.tap(); sleep(3) }
        shot("da-them")
    }

    private func allowInSettings(_ rows: [String]) {
        settings.launch(); sleep(3)
        shot("cai-dat")
        for names in [["Ứng dụng", "Apps"], ["Safari"]] {
            var row: XCUIElement?
            for _ in 0..<9 { row = find(settings, names, 1.5); if let r = row, r.isHittable { break }; settings.swipeUp(velocity: .slow); usleep(700_000) }
            guard let row = row else { log("cài đặt: không thấy \(names)"); shot("ket-cai-dat"); dump(settings, "cai-dat"); return }
            log("cài đặt: bấm «\(row.label)»"); row.tap(); sleep(3)
        }
        shot("cai-dat-safari")
        for name in rows {
            var row: XCUIElement?
            for _ in 0..<9 { row = find(settings, [name], 1.2); if let r = row, r.isHittable { break }; settings.swipeUp(velocity: .slow); usleep(700_000) }
            guard let row = row else { log("cài đặt: không thấy \(name)"); shot("ket-\(name)"); dump(settings, "safari-cai-dat"); continue }
            shot("hang-\(name)")
            row.tap(); sleep(2)
            for t in settings.staticTexts.allElementsBoundByIndex.prefix(14) { log("  trong \(name): «\(t.label)»") }
            if let yes = find(settings, ["Cho phép", "Allow"], 3) { yes.tap(); sleep(1); shot("cho-phep-\(name)"); log("cài đặt: \(name) → «\(yes.label)»") }
            settings.navigationBars.buttons.firstMatch.tap(); sleep(2)
        }
    }

    private func answer(_ round: String) {
        if let yes = question(8, "\(round)-camera") { yes.tap() }
        sleep(3)
        if let yes = question(5, "\(round)-micro") { yes.tap() }
        sleep(6)
        shot("\(round)-xong")
    }

    func testHoi() throws {
        continueAfterFailure = true
        let title = ProcessInfo.processInfo.environment["TEN"] ?? "ThuHoi"
        if !open(title) {
            log("chưa có icon \(title), thêm bằng Safari")
            addByHand()
            guard open(title) else { log("KHÔNG THÊM ĐƯỢC"); dump(home, "home"); shot("home"); return }
        }
        sleep(1)
        log("webapp state \(web.state.rawValue)")
        answer("lan1")
        web.terminate(); sleep(2)
        XCTAssertTrue(open(title)); answer("lan2")
        web.terminate(); sleep(1)
        allowInSettings(["Camera"])
        XCTAssertTrue(open(title)); answer("lan3-camera-cho-phep")
        web.terminate(); sleep(1)
        allowInSettings(["Micrô"])
        XCTAssertTrue(open(title)); answer("lan4-ca-hai")
        web.terminate(); sleep(2)
        XCTAssertTrue(open(title)); answer("lan5-mo-lai")
    }
}
