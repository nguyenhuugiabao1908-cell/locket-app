// Đọc chữ trên ảnh chụp máy ảo và kiểm tra có đoạn cần tìm (bỏ dấu, không phân biệt hoa thường).
import AppKit
import Vision

let path = CommandLine.arguments[1], wanted = CommandLine.arguments[2]
guard let image = NSImage(contentsOfFile: path)?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fatalError("Không mở được ảnh") }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
if (try? request.supportedRecognitionLanguages())?.contains("vi-VT") == true { request.recognitionLanguages = ["vi-VT", "en-US"] }
try VNImageRequestHandler(cgImage: image).perform([request])
let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: " | ")
let plain = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "vi")).replacingOccurrences(of: "đ", with: "d")
print("::notice title=\(path)::\(text)")
exit(plain.contains(wanted) ? 0 : 1)
