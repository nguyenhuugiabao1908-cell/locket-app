import AVFoundation
import Capacitor
import Security
import UIKit
import WidgetKit

/// Màn hình gốc: đăng ký plugin riêng của app.
class MainViewController: CAPBridgeViewController {
    /// Nạp bản giao diện đã tải trong app, nếu có.
    override open func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        if let folder = WebUpdate.app().startup() { descriptor.appLocation = folder }
        return descriptor
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativePlugin())
    }

    // MARK: - Khóa app từ xa

    private let lock = AppLock(defaults: .standard)
    private var lockView: UIView?
    private var lockMessage: UILabel?
    private var lockButton: UIButton?
    private var lockTimer: Timer?
    private let lockSession: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.urlCache = nil
        configuration.timeoutIntervalForRequest = 15
        return URLSession(configuration: configuration)
    }()

    override open func viewDidLoad() {
        super.viewDidLoad()
        applyLock()
        checkLock()
        NotificationCenter.default.addObserver(self, selector: #selector(checkLock),
                                               name: UIApplication.willEnterForegroundNotification, object: nil)
        lockTimer = Timer.scheduledTimer(withTimeInterval: 120, repeats: true) { [weak self] _ in self?.checkLock() }
    }

    @objc private func checkLock() {
        let address = "https://raw.githubusercontent.com/nguyenhuugiabao1908-cell/locket-app/main/khoa-app.json?v=\(Int(Date().timeIntervalSince1970))"
        guard let url = URL(string: address) else { return }
        lockButton?.isEnabled = false
        lockSession.dataTask(with: url) { [weak self] data, response, _ in
            let valid = (response as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.lock.update(with: valid ? data : nil)
                self.lockButton?.isEnabled = true
                self.applyLock()
            }
        }.resume()
    }

    /// Phủ một màn hình iOS lên trên trang web, nên phần giao diện không tự gỡ được.
    private func applyLock() {
        guard lock.isLocked else {
            guard let shown = lockView else { return }
            shown.removeFromSuperview()
            lockView = nil
            webView?.reload()
            return
        }
        lockMessage?.text = lock.message
        guard lockView == nil else { return }
        NativePlugin.forgetSessions()
        webView?.endEditing(true)
        webView?.setCameraCaptureState(.none, completionHandler: nil)
        webView?.setMicrophoneCaptureState(.none, completionHandler: nil)
        presentedViewController?.dismiss(animated: false)

        let cover = UIView()
        cover.backgroundColor = UIColor(red: 23 / 255, green: 17 / 255, blue: 31 / 255, alpha: 1)
        cover.accessibilityViewIsModal = true
        let icon = UIImageView(image: UIImage(systemName: "lock.fill"))
        icon.tintColor = UIColor(red: 1, green: 126 / 255, blue: 200 / 255, alpha: 1)
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 54, weight: .semibold)
        icon.contentMode = .scaleAspectFit
        let title = UILabel()
        title.text = "App đã bị khóa"
        title.font = .systemFont(ofSize: 26, weight: .bold)
        title.textColor = .white
        let message = UILabel()
        message.text = lock.message
        message.font = .systemFont(ofSize: 16)
        message.textColor = UIColor(white: 1, alpha: 0.75)
        for label in [title, message] {
            label.numberOfLines = 0
            label.textAlignment = .center
        }
        var style = UIButton.Configuration.filled()
        style.title = "Kiểm tra lại"
        style.cornerStyle = .capsule
        style.baseBackgroundColor = UIColor(red: 165 / 255, green: 92 / 255, blue: 248 / 255, alpha: 1)
        style.baseForegroundColor = .white
        style.contentInsets = NSDirectionalEdgeInsets(top: 13, leading: 28, bottom: 13, trailing: 28)
        let button = UIButton(configuration: style, primaryAction: UIAction { [weak self] _ in self?.checkLock() })

        let stack = UIStackView(arrangedSubviews: [icon, title, message, button])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 16
        stack.setCustomSpacing(28, after: message)
        // Trang web là view gốc của màn hình này, nên lớp phủ nằm ngay trên nó.
        for item in [cover, stack] { item.translatesAutoresizingMaskIntoConstraints = false }
        cover.addSubview(stack)
        view.addSubview(cover)
        NSLayoutConstraint.activate([
            cover.topAnchor.constraint(equalTo: view.topAnchor), cover.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            cover.leadingAnchor.constraint(equalTo: view.leadingAnchor), cover.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            stack.centerYAnchor.constraint(equalTo: cover.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: cover.leadingAnchor, constant: 32),
            stack.trailingAnchor.constraint(equalTo: cover.trailingAnchor, constant: -32)
        ])
        lockView = cover
        lockMessage = message
        lockButton = button
    }
}

extension WebUpdate {
    static func app(fetch: @escaping (URL) throws -> Data = { _ in throw UpdateError("Không có mạng") }) -> WebUpdate {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return WebUpdate(
            bundled: Bundle.main.resourceURL!.appendingPathComponent("public", isDirectory: true),
            root: support.appendingPathComponent("web", isDirectory: true),
            source: URL(string: "https://raw.githubusercontent.com/nguyenhuugiabao1908-cell/locket-app/main/")!,
            defaults: .standard, fetch: fetch)
    }
}

private struct NativeError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

private final class FrameWriter {
    let writer: AVAssetWriter
    let input: AVAssetWriterInput
    let adaptor: AVAssetWriterInputPixelBufferAdaptor
    let fps: Int32
    var count: Int64 = 0

    init(writer: AVAssetWriter, input: AVAssetWriterInput, adaptor: AVAssetWriterInputPixelBufferAdaptor, fps: Int32) {
        self.writer = writer
        self.input = input
        self.adaptor = adaptor
        self.fps = fps
    }
}

/// Những việc trang web không tự làm được: gọi Locket (không bị CORS), Keychain, xử lý video, chia sẻ.
@objc(NativePlugin)
public class NativePlugin: CAPPlugin, CAPBridgedPlugin, URLSessionTaskDelegate {
    public let identifier = "NativePlugin"
    public let jsName = "Native"
    public let pluginMethods: [CAPPluginMethod] = [
        "request", "secureGet", "secureSet", "secureRemove", "tempCreate", "tempAppend",
        "tempRemove", "cropVideo", "writerStart", "writerFrame", "writerFinish", "share",
        "updateCheck", "updateApply", "updateReady", "widgetSave", "widgetInfo", "widgetClear"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private static let allowedHosts: Set<String> = [
        "identitytoolkit.googleapis.com", "securetoken.googleapis.com", "api.locketcamera.com",
        "firebasestorage.googleapis.com", "firestore.googleapis.com", "locket.cam"
    ]
    private static let keychainService = "com.baonguyen.khoanhkhac"
    private static let tempLimit: UInt64 = 130 * 1024 * 1024

    private let lock = AppLock(defaults: .standard)
    private var session: URLSession!
    private var writers: [String: FrameWriter] = [:]
    private let tempDirectory = FileManager.default.temporaryDirectory.appendingPathComponent("kk", isDirectory: true)

    override public func load() {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        session = URLSession(configuration: configuration, delegate: self, delegateQueue: nil)
        // Dọn tệp tạm còn sót từ lần chạy trước.
        try? FileManager.default.removeItem(at: tempDirectory)
        try? FileManager.default.createDirectory(at: tempDirectory, withIntermediateDirectories: true)
    }

    // MARK: - Mạng

    /// Không đi theo chuyển hướng, để token không bị gửi sang máy chủ khác.
    public func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                           newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    @objc func request(_ call: CAPPluginCall) {
        guard !lock.isLocked else { call.reject("App đã bị khóa"); return }
        guard let text = call.getString("url"), let url = URL(string: text),
              url.scheme == "https", let host = url.host, Self.allowedHosts.contains(host),
              url.port == nil || url.port == 443, url.user == nil, url.password == nil else {
            call.reject("Địa chỉ không được phép")
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = call.getString("method") ?? "GET"
        request.timeoutInterval = call.getDouble("timeout") ?? 45
        for (name, value) in call.getObject("headers") ?? [:] {
            if let value = value as? String { request.setValue(value, forHTTPHeaderField: name) }
        }
        let binary = call.getBool("binary") ?? false

        let completion: (Data?, URLResponse?, Error?) -> Void = { data, response, error in
            guard let http = response as? HTTPURLResponse, error == nil else {
                call.reject(error?.localizedDescription ?? "Không có phản hồi")
                return
            }
            var headers: [String: String] = [:]
            for (name, value) in http.allHeaderFields { headers["\(name)"] = "\(value)" }
            let body = data ?? Data()
            call.resolve([
                "status": http.statusCode,
                "headers": headers,
                "data": binary ? body.base64EncodedString() : String(decoding: body, as: UTF8.self)
            ])
        }

        if let fileId = call.getString("fileId") {
            guard let file = tempURL(fileId), FileManager.default.fileExists(atPath: file.path) else {
                call.reject("Không tìm thấy tệp tạm")
                return
            }
            session.uploadTask(with: request, fromFile: file, completionHandler: completion).resume()
            return
        }
        if let encoded = call.getString("bodyBase64") {
            guard let body = Data(base64Encoded: encoded) else {
                call.reject("Dữ liệu gửi không hợp lệ")
                return
            }
            request.httpBody = body
        } else if let body = call.getString("body") {
            request.httpBody = Data(body.utf8)
        }
        session.dataTask(with: request, completionHandler: completion).resume()
    }

    // MARK: - Cập nhật trong app

    private lazy var updater = WebUpdate.app { [weak self] url in
        guard let self = self else { throw UpdateError("Đã đóng") }
        return try self.download(url)
    }

    private func download(_ url: URL) throws -> Data {
        let done = DispatchSemaphore(value: 0)
        var result: Result<Data, Error> = .failure(UpdateError("Không có phản hồi"))
        var request = URLRequest(url: url)
        request.timeoutInterval = 30
        session.dataTask(with: request) { data, response, error in
            if let data = data, (response as? HTTPURLResponse)?.statusCode == 200 {
                result = .success(data)
            } else {
                result = .failure(UpdateError(error?.localizedDescription ?? "Máy chủ cập nhật báo lỗi"))
            }
            done.signal()
        }.resume()
        done.wait()
        return try result.get()
    }

    @objc func updateCheck(_ call: CAPPluginCall) {
        let updater = self.updater
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let manifest = try updater.check()
                call.resolve([
                    "current": updater.currentBuild, "latest": manifest.build, "notes": manifest.notes,
                    "size": manifest.files.reduce(0) { $0 + $1.size },
                    "needsApp": manifest.minNative > WebUpdate.nativeVersion
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func updateApply(_ call: CAPPluginCall) {
        let updater = self.updater
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let manifest = try updater.check()
                let folder = try updater.install(manifest)
                call.resolve(["build": manifest.build])
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.load(folder: folder) }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Chuyển sang bản mới. Sau 15 giây mà nó chưa báo chạy được thì quay về bản trước.
    private func load(folder: URL) {
        guard let controller = bridge?.viewController as? CAPBridgeViewController else { return }
        controller.setServerBasePath(path: folder.path)
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) {
            guard self.updater.isPending else { return }
            self.updater.rollback()
            controller.setServerBasePath(path: self.updater.currentFolder.path)
        }
    }

    @objc func updateReady(_ call: CAPPluginCall) {
        updater.confirm()
        call.resolve(["build": updater.currentBuild])
    }

    // MARK: - Keychain

    /// Đăng xuất khỏi app khi bị khóa.
    static func forgetSessions() {
        MiniStore.clear()
        WidgetCenter.shared.reloadAllTimelines()
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService] as CFDictionary)
    }

    private func keychainQuery(_ key: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.keychainService,
            kSecAttrAccount as String: key
        ]
    }

    @objc func secureGet(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("Thiếu khóa"); return }
        var query = keychainQuery(key)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecSuccess, let data = item as? Data {
            call.resolve(["value": String(decoding: data, as: UTF8.self)])
        } else {
            call.resolve(["value": NSNull()])
        }
    }

    @objc func secureSet(_ call: CAPPluginCall) {
        guard !lock.isLocked else { call.reject("App đã bị khóa"); return }
        guard let key = call.getString("key"), let value = call.getString("value") else { call.reject("Thiếu dữ liệu"); return }
        SecItemDelete(keychainQuery(key) as CFDictionary)
        var item = keychainQuery(key)
        item[kSecValueData as String] = Data(value.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecSuccess { call.resolve() } else { call.reject("Keychain lỗi \(status)") }
    }

    @objc func secureRemove(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("Thiếu khóa"); return }
        SecItemDelete(keychainQuery(key) as CFDictionary)
        call.resolve()
    }

    // MARK: - Tiện ích ngoài màn hình chính

    /// Giao diện gửi sang mỗi khi có bài mới, đổi khung hay đổi phiên. App đang mở nên lần làm mới này không bị iOS tính vào hạn mức.
    @objc func widgetSave(_ call: CAPPluginCall) {
        guard !lock.isLocked else { call.reject("App đã bị khóa"); return }
        guard let text = call.getString("data") else { call.reject("Thiếu dữ liệu"); return }
        let places = MiniStore.save(Data(text.utf8))
        guard !places.isEmpty else { call.reject("Không ghi được Keychain"); return }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["shared": places])
    }

    @objc func widgetClear(_ call: CAPPluginCall) {
        #if DEBUG
        if UserDefaults.standard.string(forKey: "kk.tienich") != nil { call.resolve(); return } // đang thử tiện ích bằng gói mẫu
        #endif
        MiniStore.clear()
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// Các cỡ đang có ngoài màn hình chính, và app có vừa được mở bằng cách chạm vào tiện ích không.
    @objc func widgetInfo(_ call: CAPPluginCall) {
        WidgetCenter.shared.getCurrentConfigurations { result in
            let placed = ((try? result.get()) ?? []).map { $0.family == .systemLarge ? "large" : "small" }
            DispatchQueue.main.async {
                let opened = SceneDelegate.openedByWidget
                SceneDelegate.openedByWidget = false
                call.resolve(["placed": placed, "opened": opened])
            }
        }
    }

    // MARK: - Tệp tạm

    /// Mã tệp chỉ gồm chữ, số, gạch ngang và một đuôi ngắn, nên không thoát khỏi thư mục tạm được.
    private func tempURL(_ id: String) -> URL? {
        guard id.range(of: "^[A-Za-z0-9-]+\\.[a-z0-9]{2,4}$", options: .regularExpression) != nil else { return nil }
        return tempDirectory.appendingPathComponent(id)
    }

    private func fileSize(_ url: URL) -> Int {
        let attributes = try? FileManager.default.attributesOfItem(atPath: url.path)
        return (attributes?[.size] as? NSNumber)?.intValue ?? 0
    }

    @objc func tempCreate(_ call: CAPPluginCall) {
        let ext = call.getString("ext") ?? "mp4"
        guard ["mp4", "mov", "m4v"].contains(ext) else { call.reject("Định dạng không hỗ trợ"); return }
        let id = "\(UUID().uuidString).\(ext)"
        guard let url = tempURL(id), FileManager.default.createFile(atPath: url.path, contents: nil) else {
            call.reject("Không tạo được tệp tạm")
            return
        }
        call.resolve(["id": id])
    }

    @objc func tempAppend(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let url = tempURL(id),
              let encoded = call.getString("data"), let data = Data(base64Encoded: encoded) else {
            call.reject("Dữ liệu không hợp lệ")
            return
        }
        do {
            let handle = try FileHandle(forWritingTo: url)
            defer { try? handle.close() }
            let end = try handle.seekToEnd()
            guard end + UInt64(data.count) <= Self.tempLimit else { call.reject("Video quá lớn"); return }
            try handle.write(contentsOf: data)
            call.resolve()
        } catch {
            call.reject("Không ghi được tệp tạm")
        }
    }

    @objc func tempRemove(_ call: CAPPluginCall) {
        if let id = call.getString("id"), let url = tempURL(id) {
            if let frames = writers.removeValue(forKey: id), frames.writer.status == .writing {
                frames.writer.cancelWriting()
                keepAwake(false)
            }
            try? FileManager.default.removeItem(at: url)
        }
        call.resolve()
    }

    private func keepAwake(_ value: Bool) {
        DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = value }
    }

    // MARK: - Cắt vuông và nén video

    @objc func cropVideo(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let source = tempURL(id) else { call.reject("Không tìm thấy video"); return }
        let zoom = max(1, min(4, call.getDouble("zoom") ?? 1))
        let x = call.getDouble("x") ?? 0.5
        let y = call.getDouble("y") ?? 0.5
        let maxBytes = call.getInt("maxBytes") ?? 6_291_455
        keepAwake(true)
        DispatchQueue.global(qos: .userInitiated).async {
            defer { self.keepAwake(false) }
            do {
                let asset = AVURLAsset(url: source)
                let duration = CMTimeGetSeconds(asset.duration)
                guard duration.isFinite, duration > 0 else { throw NativeError("Không đọc được video") }

                // Trừ hao 10% cho phần vỏ MP4; chia phần còn lại theo độ dài video.
                let hasAudio = !asset.tracks(withMediaType: .audio).isEmpty
                var bitrate = min(6_000_000, Double(maxBytes) * 8 * 0.9 / duration - (hasAudio ? 96_000 : 0))
                guard bitrate >= 120_000 else { throw NativeError("Video quá dài để nén dưới 6 MB. Hãy cắt ngắn trước.") }

                let id = "\(UUID().uuidString).mp4"
                guard let output = self.tempURL(id) else { throw NativeError("Không tạo được tệp") }
                var fits = false
                for _ in 0..<3 where !fits {
                    try? FileManager.default.removeItem(at: output)
                    try self.transcode(asset: asset, to: output, zoom: zoom, x: x, y: y, bitrate: bitrate)
                    fits = self.fileSize(output) <= maxBytes
                    bitrate *= 0.7
                }
                guard fits else {
                    try? FileManager.default.removeItem(at: output)
                    throw NativeError("Không nén được video xuống dưới 6 MB")
                }

                let generator = AVAssetImageGenerator(asset: AVURLAsset(url: output))
                generator.appliesPreferredTrackTransform = true
                let time = CMTime(seconds: min(1, duration / 2), preferredTimescale: 600)
                let image = try generator.copyCGImage(at: time, actualTime: nil)
                guard let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: 0.92) else {
                    throw NativeError("Không tạo được ảnh đại diện")
                }
                call.resolve([
                    "id": id, "size": self.fileSize(output),
                    "thumbnail": jpeg.base64EncodedString(), "duration": duration
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    private func transcode(asset: AVAsset, to output: URL, zoom: Double, x: Double, y: Double, bitrate: Double) throws {
        guard let track = asset.tracks(withMediaType: .video).first else { throw NativeError("Tệp không có hình") }

        // Kích thước sau khi xoay đúng chiều.
        let oriented = CGRect(origin: .zero, size: track.naturalSize).applying(track.preferredTransform)
        let width = abs(oriented.width)
        let height = abs(oriented.height)
        let side = min(width, height) / CGFloat(zoom)
        guard side >= 2 else { throw NativeError("Video quá nhỏ") }
        let centerX = max(side / 2, min(width - side / 2, CGFloat(x) * width))
        let centerY = max(side / 2, min(height - side / 2, CGFloat(y) * height))

        let largest: CGFloat = bitrate < 350_000 ? 480 : bitrate < 800_000 ? 720 : 1080
        let target = max(2, (min(largest, side) / 2).rounded(.down) * 2)

        let transform = track.preferredTransform
            .concatenating(CGAffineTransform(translationX: -oriented.minX, y: -oriented.minY))
            .concatenating(CGAffineTransform(translationX: -(centerX - side / 2), y: -(centerY - side / 2)))
            .concatenating(CGAffineTransform(scaleX: target / side, y: target / side))

        let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
        layer.setTransform(transform, at: .zero)
        let instruction = AVMutableVideoCompositionInstruction()
        instruction.timeRange = CMTimeRange(start: .zero, duration: asset.duration)
        instruction.layerInstructions = [layer]

        let frameRate = track.nominalFrameRate > 0 ? min(30, max(1, track.nominalFrameRate.rounded())) : 30
        let composition = AVMutableVideoComposition()
        composition.renderSize = CGSize(width: target, height: target)
        composition.frameDuration = CMTime(value: 1, timescale: CMTimeScale(frameRate))
        composition.instructions = [instruction]
        // Đưa video HDR của iPhone về màu thường.
        composition.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        composition.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        composition.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2

        let reader = try AVAssetReader(asset: asset)
        let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true

        let videoOutput = AVAssetReaderVideoCompositionOutput(videoTracks: [track], videoSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        ])
        videoOutput.videoComposition = composition
        let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings(side: Int(target), bitrate: Int(bitrate)))
        videoInput.expectsMediaDataInRealTime = false
        guard reader.canAdd(videoOutput), writer.canAdd(videoInput) else { throw NativeError("Máy không xử lý được video này") }
        reader.add(videoOutput)
        writer.add(videoInput)

        var audioPair: (AVAssetReaderOutput, AVAssetWriterInput)?
        if let audio = asset.tracks(withMediaType: .audio).first {
            let audioOutput = AVAssetReaderAudioMixOutput(audioTracks: [audio], audioSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 2
            ])
            let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 96_000
            ])
            audioInput.expectsMediaDataInRealTime = false
            if reader.canAdd(audioOutput), writer.canAdd(audioInput) {
                reader.add(audioOutput)
                writer.add(audioInput)
                audioPair = (audioOutput, audioInput)
            }
        }

        guard reader.startReading() else { throw reader.error ?? NativeError("Không đọc được video") }
        guard writer.startWriting() else { throw writer.error ?? NativeError("Không ghi được video") }
        writer.startSession(atSourceTime: .zero)

        let group = DispatchGroup()
        pump(videoOutput, into: videoInput, group: group, label: "kk.video")
        if let pair = audioPair {
            pump(pair.0, into: pair.1, group: group, label: "kk.audio")
        }
        group.wait()

        if reader.status == .failed {
            writer.cancelWriting()
            throw reader.error ?? NativeError("Đọc video bị lỗi")
        }
        try finish(writer)
    }

    private func pump(_ output: AVAssetReaderOutput, into input: AVAssetWriterInput, group: DispatchGroup, label: String) {
        group.enter()
        var done = false
        input.requestMediaDataWhenReady(on: DispatchQueue(label: label)) {
            while !done && input.isReadyForMoreMediaData {
                if let sample = output.copyNextSampleBuffer(), input.append(sample) { continue }
                done = true
                input.markAsFinished()
                group.leave()
            }
        }
    }

    private func videoSettings(side: Int, bitrate: Int) -> [String: Any] {
        [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: side,
            AVVideoHeightKey: side,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: bitrate,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ]
        ]
    }

    private func finish(_ writer: AVAssetWriter) throws {
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        done.wait()
        guard writer.status == .completed else { throw writer.error ?? NativeError("Không ghi được video") }
    }

    // MARK: - Ghép khung hình (hiệu ứng mưa, tuyết, nắng)

    @objc func writerStart(_ call: CAPPluginCall) {
        let width = call.getInt("width") ?? 1080
        let height = call.getInt("height") ?? 1080
        let fps = Int32(call.getInt("fps") ?? 30)
        guard width == height, width >= 64, width <= 1080, fps >= 1, fps <= 60 else { call.reject("Thông số video không hợp lệ"); return }
        do {
            let id = "\(UUID().uuidString).mp4"
            guard let url = tempURL(id) else { throw NativeError("Không tạo được tệp") }
            let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
            writer.shouldOptimizeForNetworkUse = true
            let input = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings(side: width, bitrate: 5_000_000))
            input.expectsMediaDataInRealTime = false
            let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: width,
                kCVPixelBufferHeightKey as String: height
            ])
            guard writer.canAdd(input) else { throw NativeError("Máy không tạo được video") }
            writer.add(input)
            guard writer.startWriting() else { throw writer.error ?? NativeError("Không tạo được video") }
            writer.startSession(atSourceTime: .zero)
            writers[id] = FrameWriter(writer: writer, input: input, adaptor: adaptor, fps: fps)
            keepAwake(true)
            call.resolve(["id": id])
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    @objc func writerFrame(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let frames = writers[id],
              let encoded = call.getString("data"), let data = Data(base64Encoded: encoded) else {
            call.reject("Khung hình không hợp lệ")
            return
        }
        autoreleasepool {
            guard let image = UIImage(data: data)?.cgImage, let pool = frames.adaptor.pixelBufferPool else {
                call.reject("Không đọc được khung hình")
                return
            }
            var created: CVPixelBuffer?
            CVPixelBufferPoolCreatePixelBuffer(nil, pool, &created)
            guard let buffer = created else { call.reject("Hết bộ nhớ khi tạo video"); return }

            CVPixelBufferLockBaseAddress(buffer, [])
            let width = CVPixelBufferGetWidth(buffer)
            let height = CVPixelBufferGetHeight(buffer)
            let context = CGContext(
                data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8,
                bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
            context?.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
            CVPixelBufferUnlockBaseAddress(buffer, [])
            guard context != nil else { call.reject("Không vẽ được khung hình"); return }

            var waited = 0
            while !frames.input.isReadyForMoreMediaData && frames.writer.status == .writing && waited < 1000 {
                Thread.sleep(forTimeInterval: 0.005)
                waited += 1
            }
            let time = CMTime(value: frames.count, timescale: frames.fps)
            guard frames.input.isReadyForMoreMediaData, frames.adaptor.append(buffer, withPresentationTime: time) else {
                call.reject("Không ghi được video. Hãy giữ app mở khi đang tạo hiệu ứng.")
                return
            }
            frames.count += 1
            call.resolve()
        }
    }

    @objc func writerFinish(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let frames = writers.removeValue(forKey: id), let url = tempURL(id) else {
            call.reject("Không tìm thấy video")
            return
        }
        defer { keepAwake(false) }
        do {
            guard frames.writer.status == .writing else { throw frames.writer.error ?? NativeError("Video bị gián đoạn") }
            frames.input.markAsFinished()
            frames.writer.endSession(atSourceTime: CMTime(value: frames.count, timescale: frames.fps))
            try finish(frames.writer)
            call.resolve(["id": id, "size": fileSize(url)])
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    // MARK: - Chia sẻ / lưu ảnh

    @objc func share(_ call: CAPPluginCall) {
        guard let encoded = call.getString("data"), let data = Data(base64Encoded: encoded) else {
            call.reject("Không có dữ liệu")
            return
        }
        let wanted = call.getString("filename") ?? "anh.png"
        let name = wanted.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "-", options: .regularExpression)
        let url = tempDirectory.appendingPathComponent(name.hasPrefix(".") ? "anh.png" : name)
        do {
            try data.write(to: url, options: .atomic)
        } catch {
            call.reject("Không lưu được tệp")
            return
        }
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController else { call.reject("Không mở được bảng chia sẻ"); return }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = controller.view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.maxY - 40, width: 1, height: 1)
            sheet.completionWithItemsHandler = { _, completed, _, _ in
                try? FileManager.default.removeItem(at: url)
                call.resolve(["completed": completed])
            }
            controller.present(sheet, animated: true)
        }
    }
}
