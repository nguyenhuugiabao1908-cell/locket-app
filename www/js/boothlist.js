// Các mẫu PhotoBooth có sẵn: [mã, tên, kiểu [số trong tên tệp, nhãn]…]. Thứ tự ở đây cũng là thứ tự trong tấm ảnh nhỏ booth/nho.webp:
// đổi danh sách hoặc vẽ lại mẫu thì chạy lại python3 tools/nho.py.
const upright = [[4, '4 ảnh'], [2, '2 ảnh dọc'], [1, '1 ảnh']];
const level = [[4, '4 ảnh'], [2, '2 ảnh ngang'], [1, '1 ảnh']];
const mixed = [[4, '4 ảnh'], [3, '3 ảnh'], [1, '1 ảnh']];
export const THEMES = [
  ['noelmem', '🎅 Đêm Noel', mixed],
  ['noel', '🎄 Giáng sinh', upright],
  ['nammoi', '🎆 Năm mới', [[4, '4 ảnh'], [3, '3 ảnh dọc'], [1, '1 ảnh']]],
  ['tetmem', '🌸 Tết hoa đào', upright],
  ['tet', '🧧 Tết', upright],
  ['nohong', '🎀 Nơ hồng', mixed],
  ['vuonhoa', '🌷 Vườn hoa', upright],
  ['gaubong', '🧸 Gấu bông', level],
  ['cung', '🐾 Thú cưng', level],
  ['nhatky', '📔 Nhật ký', [[4, '4 ảnh'], [3, '3 ảnh'], [6, '6 ảnh phim']]],
  ['dau', '🍓 Tiệm bánh dâu', upright],
  ['bongbong', '🫧 Bong bóng', upright],
  ['may', '☁️ Trên mây', level],
  ['bien', '🐳 Biển hè', level],
  ['long', '🦖 Khủng long nhí', upright],
  ['lenam', '🧶 Len ấm', upright],
  ['cotich', '🏰 Cổ tích', [[3, '3 ảnh dọc'], [2, '2 ảnh dọc'], [1, '1 ảnh']]],
  ['trang', '🌙 Đêm trăng', upright],
];
/** Tấm ảnh nhỏ: mỗi hàng 6 mẫu. */
export const ACROSS = 6;
