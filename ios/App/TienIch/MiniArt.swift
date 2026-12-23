import ImageIO
import UIKit

/// Vẽ ô ảnh nhỏ thành một tấm ảnh vừa khít tiện ích, y như www/js/mini.js trong app và cùng số đo trong www/mini/khung.json.
/// Chỉ đưa cho iOS một ảnh đúng cỡ, vì tiện ích nào có ảnh lớn hơn ô quá nhiều thì iOS để trắng.
struct MiniArt {
    let size: CGSize
    let scale: CGFloat
    let tall: Bool

    /// Bề ngang quy đổi: chữ và nút ở cỡ lớn chỉ to hơn cỡ nhỏ một chút.
    private var unit: CGFloat { size.width / (tall ? 262 : 158) }
    private static let dark = UIColor(red: 44 / 255, green: 40 / 255, blue: 50 / 255, alpha: 0.66)

    // MARK: - Ảnh

    /// Mở ảnh ở đúng cỡ cần dùng, để không vượt mức bộ nhớ ít ỏi của tiện ích.
    static func shrink(_ data: Data, to pixels: CGFloat) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true, kCGImageSourceThumbnailMaxPixelSize: Int(pixels.rounded(.up))
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary).map { UIImage(cgImage: $0) }
    }

    func picture(_ state: MiniState, photo: UIImage?, avatar: UIImage?, cover: UIImage?) -> UIImage {
        canvas { context in
            backdrop(context)
            let frame = cover == nil ? nil : state.frame // chưa có hình khung thì để ảnh tràn ô
            if let photo = photo {
                let win = frame?.win ?? [0, 0, 1, 1, 0]
                fill(photo, in: CGRect(x: size.width * win[0], y: size.height * win[1], width: size.width * win[2], height: size.height * win[3]), context)
            }
            if frame != nil { cover?.draw(in: CGRect(origin: .zero, size: size)) }
            let inset = frame?.inset ?? [0.057, 0.057, 0.057, 0.057, 0.057]
            if state.streak > 0 { streak(state.streak, lit: state.postedToday, at: CGPoint(x: size.width * inset[3], y: size.height * inset[0])) }
            if state.unseen > 0 { count(state.unseen, right: size.width * (1 - inset[1]), top: size.height * inset[0]) }
            if let post = state.post { foot(post, name: state.name, avatar: avatar, frame: frame, inset: inset, context) }
        }
    }

    /// Khi chưa có ảnh để hiện: nhãn dán và một câu nói rõ phải làm gì. code để nhìn ảnh chụp màn hình là biết hỏng ở đâu.
    func message(_ text: String, code: String, sticker: UIImage?) -> UIImage {
        canvas { context in
            backdrop(context)
            let side = min(size.width, size.height) * 0.36, words = attributed(text, 12.5 * unit, .bold, .white, .center)
            let box = words.boundingRect(with: CGSize(width: size.width * 0.84, height: size.height), options: [.usesLineFragmentOrigin], context: nil)
            let top = (size.height - side - 6 * unit - box.height) / 2 - 3 * unit
            sticker?.draw(in: CGRect(x: (size.width - side) / 2, y: top, width: side, height: side))
            words.draw(with: CGRect(x: size.width * 0.08, y: top + side + 6 * unit, width: size.width * 0.84, height: box.height + 2), options: [.usesLineFragmentOrigin], context: nil)
            let small = attributed(code, 7.5 * unit, .medium, UIColor(white: 1, alpha: 0.45), .center)
            small.draw(with: CGRect(x: 0, y: size.height - 15 * unit, width: size.width, height: 12 * unit), options: [.usesLineFragmentOrigin], context: nil)
        }
    }

    private func canvas(_ draw: (CGContext) -> Void) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        format.opaque = true
        format.preferredRange = .standard
        return UIGraphicsImageRenderer(size: size, format: format).image { draw($0.cgContext) }
    }

    private func backdrop(_ context: CGContext) {
        gradient([Self.color("#6B3FA8"), Self.color("#A44C8C")], from: .zero, to: CGPoint(x: size.width, y: size.height), context)
    }

    private func gradient(_ colors: [UIColor], from start: CGPoint, to end: CGPoint, _ context: CGContext) {
        guard let blend = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors.map(\.cgColor) as CFArray, locations: nil) else { return }
        context.drawLinearGradient(blend, start: start, end: end, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    }

    /// Phủ kín ô, cắt đều hai bên phần thừa.
    private func fill(_ image: UIImage, in rect: CGRect, _ context: CGContext) {
        guard image.size.width > 0, image.size.height > 0 else { return }
        let grow = max(rect.width / image.size.width, rect.height / image.size.height)
        let whole = CGSize(width: image.size.width * grow, height: image.size.height * grow)
        context.saveGState()
        context.clip(to: rect)
        context.interpolationQuality = .high
        image.draw(in: CGRect(x: rect.midX - whole.width / 2, y: rect.midY - whole.height / 2, width: whole.width, height: whole.height))
        context.restoreGState()
    }

    // MARK: - Nhãn chữ

    private func font(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let base = UIFont.systemFont(ofSize: size, weight: weight)
        return base.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: size) } ?? base
    }

    private func attributed(_ text: String, _ size: CGFloat, _ weight: UIFont.Weight, _ color: UIColor, _ align: NSTextAlignment = .left) -> NSAttributedString {
        let style = NSMutableParagraphStyle()
        style.alignment = align
        if align == .left { style.lineBreakMode = .byTruncatingTail }
        return NSAttributedString(string: text, attributes: [.font: font(size, weight), .foregroundColor: color, .paragraphStyle: style])
    }

    private func pill(_ rect: CGRect, _ color: UIColor) {
        color.setFill()
        UIBezierPath(roundedRect: rect, cornerRadius: rect.height / 2).fill()
    }

    private func streak(_ days: Int, lit: Bool, at point: CGPoint) {
        let text = attributed("\(days)", 12.8 * unit, .heavy, .white), wide = text.size(), icon = 12.5 * unit
        let rect = CGRect(x: point.x, y: point.y, width: 5.5 * unit + icon + 2.5 * unit + wide.width + 7.5 * unit, height: 20.5 * unit)
        pill(rect, Self.dark)
        let flame = UIBezierPath()
        flame.move(to: CGPoint(x: 12.4, y: 2.2))
        flame.addCurve(to: CGPoint(x: 18.5, y: 13.9), controlPoint1: CGPoint(x: 12.9, y: 5.7), controlPoint2: CGPoint(x: 18.5, y: 7.9))
        flame.addArc(withCenter: CGPoint(x: 12, y: 13.9), radius: 6.5, startAngle: 0, endAngle: .pi, clockwise: true)
        flame.addCurve(to: CGPoint(x: 7.8, y: 8.7), controlPoint1: CGPoint(x: 5.5, y: 11.7), controlPoint2: CGPoint(x: 6.5, y: 10))
        flame.addCurve(to: CGPoint(x: 9.6, y: 11.8), controlPoint1: CGPoint(x: 7.9, y: 10.4), controlPoint2: CGPoint(x: 8.6, y: 11.4))
        flame.addCurve(to: CGPoint(x: 12.4, y: 2.2), controlPoint1: CGPoint(x: 9.1, y: 8.2), controlPoint2: CGPoint(x: 10.1, y: 4.6))
        flame.close()
        flame.apply(CGAffineTransform(translationX: rect.minX + 5.5 * unit, y: rect.midY - icon / 2).scaledBy(x: icon / 24, y: icon / 24))
        Self.color(lit ? "#FF9F3D" : "#C9C4CF").setFill()
        flame.fill()
        text.draw(at: CGPoint(x: rect.minX + 8 * unit + icon, y: rect.midY - wide.height / 2))
    }

    private func count(_ value: Int, right: CGFloat, top: CGFloat) {
        let text = attributed(value > 99 ? "99+" : "\(value)", 12.8 * unit, .heavy, Self.color("#4A2F00")), wide = text.size(), height = 20.5 * unit
        let width = max(height, wide.width + 10 * unit), rect = CGRect(x: right - width, y: top, width: width, height: height)
        pill(rect, Self.color("#FFC445"))
        text.draw(at: CGPoint(x: rect.midX - wide.width / 2, y: rect.midY - wide.height / 2))
    }

    private func foot(_ post: MiniPost, name: String, avatar: UIImage?, frame: MiniFrame?, inset: [Double], _ context: CGContext) {
        let side = 21 * unit, tallness = 21.5 * unit, words = post.caption.map { ($0.icon.isEmpty ? "" : "\($0.icon) ") + $0.text } ?? name
        let paper = frame?.foot
        let left = size.width * (paper?[0] ?? inset[3]), right = paper.map { size.width * ($0[0] + $0[2]) } ?? size.width * (1 - (inset.count > 4 ? inset[4] : inset[1]))
        let middle = paper.map { size.height * ($0[1] + $0[3] / 2) } ?? size.height * (1 - inset[2]) - tallness / 2
        face(avatar, name, in: CGRect(x: left, y: middle - side / 2, width: side, height: side), ring: paper == nil, context)

        let start = left + side + 3.5 * unit
        let ink = paper == nil ? (post.caption?.colors.isEmpty == false ? Self.color(post.caption?.color ?? "#FFFFFF") : .white) : Self.color("#5B4650")
        let line = words.replacingOccurrences(of: "\n", with: " "), letter = (paper == nil ? 11.2 : 12.6) * unit, weight: UIFont.Weight = paper == nil ? .semibold : .bold
        let wide = { (points: CGFloat) -> CGFloat in attributed(line, points, weight, ink).size().width }
        var pad = (paper == nil ? 7.5 : 3) * unit, chosen = letter
        if wide(letter) > right - start - pad * 2 {
            // Hơi dài thì bớt lề, thu chữ lại cho vừa (đo từng nấc vì chữ nhỏ của iPhone giãn rộng hơn); dài hẳn mới cắt bớt.
            pad = (paper == nil ? 6 : 1.5) * unit
            let sizes = stride(from: CGFloat(1), through: 0.67, by: -0.03).map { $0 * letter }.filter { $0 > 8.5 * unit }
            chosen = sizes.first { wide($0) <= right - start - pad * 2 } ?? 0.92 * letter
        }
        let text = attributed(line, chosen, weight, ink), full = text.size(), room = max(0, right - start - pad * 2)
        let rect = CGRect(x: start, y: middle - tallness / 2, width: min(room, ceil(full.width)) + pad * 2, height: tallness)
        if paper == nil {
            let colors = (post.caption?.colors ?? []).map(Self.color)
            if colors.isEmpty { pill(rect, Self.dark) } else {
                context.saveGState()
                UIBezierPath(roundedRect: rect, cornerRadius: rect.height / 2).addClip()
                gradient(colors.count > 1 ? colors : colors + colors, from: CGPoint(x: 0, y: rect.minY), to: CGPoint(x: 0, y: rect.maxY), context)
                context.restoreGState()
            }
        }
        text.draw(with: CGRect(x: rect.minX + pad, y: rect.midY - full.height / 2, width: rect.width - pad * 2, height: full.height + 1), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], context: nil)
    }

    private func face(_ avatar: UIImage?, _ name: String, in rect: CGRect, ring: Bool, _ context: CGContext) {
        if ring {
            UIColor(white: 1, alpha: 0.85).setFill()
            UIBezierPath(ovalIn: rect.insetBy(dx: -1.2 * unit, dy: -1.2 * unit)).fill()
        }
        context.saveGState()
        UIBezierPath(ovalIn: rect).addClip()
        if let avatar = avatar { fill(avatar, in: rect, context) } else {
            gradient([Self.color("#A55CF8"), Self.color("#FF7EC8")], from: rect.origin, to: CGPoint(x: rect.maxX, y: rect.maxY), context)
            let letter = attributed(name.first.map { String($0).uppercased() } ?? "?", 10.5 * unit, .bold, .white), wide = letter.size()
            letter.draw(at: CGPoint(x: rect.midX - wide.width / 2, y: rect.midY - wide.height / 2))
        }
        context.restoreGState()
    }

    /// "#RRGGBB" hoặc "#RRGGBBAA".
    static func color(_ hex: String) -> UIColor {
        guard let value = UInt64(hex.dropFirst(), radix: 16) else { return .white }
        let full = hex.count == 9 ? value : value << 8 | 0xFF
        return UIColor(red: CGFloat(full >> 24 & 0xFF) / 255, green: CGFloat(full >> 16 & 0xFF) / 255, blue: CGFloat(full >> 8 & 0xFF) / 255, alpha: CGFloat(full & 0xFF) / 255)
    }
}
