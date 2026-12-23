// Vẽ thử tiện ích ở đúng cỡ thật với mọi khung, ghép thành một ảnh. Chạy trong máy ảo iPhone:
// swiftc -parse-as-library -sdk $(xcrun --sdk iphonesimulator --show-sdk-path) -target arm64-apple-ios17.0-simulator ios/App/Shared/MiniFeed.swift ios/App/TienIch/MiniArt.swift tests/tienich-ve.swift -o /tmp/ve
// xcrun simctl spawn booted /tmp/ve "$PWD/www" /tmp/tienich
import UIKit

@main
struct Draw {
    static func main() {
        let root = URL(fileURLWithPath: CommandLine.arguments[1]), out = URL(fileURLWithPath: CommandLine.arguments[2])
        let rows = try! JSONSerialization.jsonObject(with: Data(contentsOf: root.appendingPathComponent("mini/khung.json"))) as! [[String: Any]]
        let photo = MiniArt.shrink(try! Data(contentsOf: root.appendingPathComponent("mini/mau.jpg")), to: 1062)!
        let sticker = MiniArt.shrink(try! Data(contentsOf: root.appendingPathComponent("img/nd/axo.webp")), to: 320)
        let long = MiniCaption(text: "Cà phê sáng với mấy bà bạn", icon: "🌸", colors: ["#FF9A9E", "#F6416C"]), short = MiniCaption(text: "Nữa rùi đóo", icon: "🚂")
        let captions = [[long, short, short, short, MiniCaption(text: "31°C", icon: "⛅", colors: ["#56CCF2", "#2F80ED"]), short, short, nil, short], [long, short, long, nil]]
        var tiles: [UIImage] = []
        for tall in [false, true] {
            let size = tall ? CGSize(width: 338, height: 354) : CGSize(width: 158, height: 158), art = MiniArt(size: size, scale: 3, tall: tall)
            for (i, row) in ([[:]] + rows).enumerated() {
                var state = MiniState()
                state.post = MiniPost(id: "a", user: "b", at: Date(), photo: URL(string: "https://locket.cam")!, caption: captions[tall ? 1 : 0][i % (tall ? 4 : 9)])
                state.name = "Nguyệt Anh"; state.streak = i * 7 + 1; state.postedToday = i % 2 > 0; state.unseen = i
                var cover: UIImage?
                if let id = row["id"] as? String {
                    state.frame = MiniFrame(id: id, win: row["win"] as! [Double], inset: row["inset"] as! [Double], foot: row["foot"] as? [Double], hash: "")
                    cover = MiniArt.shrink(try! Data(contentsOf: root.appendingPathComponent("mini/\(id).webp")), to: 1062)
                }
                let started = Date(), picture = art.picture(state, photo: photo, avatar: i % 3 == 0 ? sticker : nil, cover: cover)
                if i == 1 { print("vẽ một ô \(tall ? "lớn" : "nhỏ"): \(Int(Date().timeIntervalSince(started) * 1000)) ms, \(picture.cgImage!.width)×\(picture.cgImage!.height)") }
                tiles.append(picture)
            }
            tiles.append(art.message("Mở Khoảnh Khắc một lần để bắt đầu", code: "K0 G0", sticker: sticker))
        }
        let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
        let small = tiles.prefix(10), large = tiles.suffix(10), cell: CGFloat = 330, big: CGFloat = 470
        let sheet = UIGraphicsImageRenderer(size: CGSize(width: 5 * big, height: 2 * cell + 2 * (big * 1.05)), format: format).image { context in
            UIColor(red: 0.35, green: 0.39, blue: 0.47, alpha: 1).setFill(); context.fill(CGRect(x: 0, y: 0, width: 4000, height: 4000))
            for (list, side, top, ratio, corner) in [(Array(small), cell, 0, 1.0, 0.165), (Array(large), big, 2 * cell, 354.0 / 338, 0.082)] as [([UIImage], CGFloat, CGFloat, CGFloat, CGFloat)] {
                for (i, tile) in list.enumerated() {
                    let rect = CGRect(x: CGFloat(i % 5) * side + 8, y: top + CGFloat(i / 5) * side * ratio + 8, width: side - 16, height: (side - 16) * ratio)
                    context.cgContext.saveGState(); UIBezierPath(roundedRect: rect, cornerRadius: rect.width * corner).addClip(); tile.draw(in: rect); context.cgContext.restoreGState()
                }
            }
        }
        try! sheet.jpegData(compressionQuality: 0.9)!.write(to: out.appendingPathComponent("ve.jpg"))
        try! tiles[4].pngData()!.write(to: out.appendingPathComponent("ve-nho.png"))
    }
}
