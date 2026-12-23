// Các mẫu PhotoBooth có sẵn: [mã, tên, kiểu [số trong tên tệp, nhãn]…]. Thứ tự ở đây cũng là thứ tự trong tấm ảnh nhỏ booth/nho.webp:
// đổi danh sách hoặc vẽ lại mẫu thì chạy lại python3 tools/nho.py.
const plain = [[4, '4 ảnh'], [2, '2 ảnh dọc'], [1, '1 ảnh']];
export const THEMES = [
  ['noelmem', '🎅 Đêm Noel', [[4, '4 ảnh'], [3, '3 quả châu'], [1, 'Cửa sổ tuyết']]],
  ['nohong', '🎀 Nơ hồng', [[4, '4 ảnh'], [3, '3 ảnh'], [1, 'Trái tim']]],
  ['vuonhoa', '🌷 Vườn hoa', [[4, '4 ảnh'], [2, '2 ô vòm'], [1, 'Vòng hoa']]],
  ['gaubong', '🧸 Gấu bông', [[4, '4 ảnh'], [2, '2 ảnh ngang'], [1, 'Mặt gấu']]],
  ['bongbong', '🫧 Bong bóng', [[4, '4 bong bóng'], [3, '3 bong bóng'], [2, '2 bong bóng']]],
  ['nhatky', '📔 Nhật ký', [[4, '4 ảnh'], [3, '3 ảnh'], [6, '6 ảnh phim']]],
  ['nammoi', '🎆 Năm mới', [[4, '4 ảnh'], [3, '3 ô vòm'], [1, '1 ảnh']]],
  ['tetmem', '🌸 Tết hoa đào', [[4, '4 ảnh'], [2, '2 đèn lồng'], [1, 'Hoa mai']]],
  ['lenam', '🧶 Len ấm', [[4, '4 ảnh'], [2, '2 ảnh dọc'], [1, 'Mũ len']]],
  ['cotich', '🏰 Cổ tích', [[3, '3 ô vòm'], [2, '2 ô vòm'], [1, 'Đám mây']]],
  ['noel', '🎄 Giáng sinh', plain], ['tet', '🧧 Tết', plain], ['may', '☁️ Trên mây', plain], ['dau', '🍓 Tiệm bánh dâu', plain],
  ['cung', '🐾 Thú cưng', plain], ['bien', '🐳 Biển hè', plain], ['long', '🦖 Khủng long nhí', plain], ['trang', '🌙 Đêm trăng', plain],
];
/** Các chủ đề vừa thêm, có nhãn "Mới" trong danh sách. */
export const FRESH = ['noelmem', 'tetmem', 'nohong', 'vuonhoa', 'gaubong', 'bongbong', 'nhatky', 'nammoi', 'lenam', 'cotich'];
/** Tấm ảnh nhỏ: mỗi hàng 6 mẫu. */
export const ACROSS = 6;
