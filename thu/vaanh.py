# vaanh.py <upstream gốc> <ra> <thư mục ảnh>: cho Locket giả trả ảnh vẽ mẫu và tên người thay vì ô một màu, để ảnh chụp dễ nhìn
import sys
text = open(sys.argv[1], encoding='utf-8').read(); folder = sys.argv[3]
a = "if (request.method === 'GET') return send(png, 200, { 'content-type': 'image/png' });"
assert a in text
text = text.replace(a, f"if (request.method === 'GET') return send(readFileSync(path.includes('/o/me') || /profile|avatar/.test(path) ? '{folder}/mat.jpg' : `{folder}/${{[...path].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7) % 5}}.jpg`), 200, {{ 'content-type': 'image/jpeg' }});", 1)
b = "first_name: `Bạn ${uid.slice(-1)}`"
assert b in text
text = text.replace(b, "first_name: ['Minh Anh', 'Tuấn Kiệt', 'Thảo My'][uid.slice(-1)] || 'Bạn'", 1)
open(sys.argv[2], 'w', encoding='utf-8').write(text)
