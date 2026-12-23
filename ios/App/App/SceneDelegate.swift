import UIKit
import Capacitor
import WidgetKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    /// Vừa mở bằng cách chạm vào tiện ích; giao diện hỏi một lần rồi mở thẳng bài mới nhất.
    static var openedByWidget = false

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        Self.openedByWidget = connectionOptions.urlContexts.contains { $0.url.scheme == "khoanhkhac" }
        #if DEBUG
        // Thử trên máy ảo: gói dữ liệu mẫu cho tiện ích, khỏi phải đăng nhập.
        if let text = UserDefaults.standard.string(forKey: "kk.tienich"), let data = Data(base64Encoded: text) { MiniStore.save(data); WidgetCenter.shared.reloadAllTimelines() }
        #endif

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        if URLContexts.contains(where: { $0.url.scheme == "khoanhkhac" }) {
            (window?.rootViewController as? CAPBridgeViewController)?.bridge?.triggerWindowJSEvent(eventName: "kk:widget")
            return
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
