// Phông chữ cho caption. Phông "Mặc định" để Locket tự hiện chữ; phông khác được in thẳng lên ảnh.
// bold: tô đậm thêm cho phông nét mảnh, theo tỉ lệ cỡ chữ.
export const FONTS = [
  { id: '', label: 'Mặc định', family: '', weight: 700, scale: 1 },
  { id: 'tron', label: 'Tròn trịa', family: 'kk-tron', weight: 800, scale: 1.0 },
  { id: 'keo', label: 'Kẹo dẻo', family: 'kk-keo', weight: 400, scale: 0.93 },
  { id: 'vuinhon', label: 'Vui nhộn', family: 'kk-vuinhon', weight: 800, scale: 0.93 },
  { id: 'viettay', label: 'Viết tay', family: 'kk-viettay', weight: 400, scale: 1.12, bold: 0.035 },
  { id: 'netbut', label: 'Nét bút', family: 'kk-netbut', weight: 700, scale: 0.95 },
  { id: 'nghieng', label: 'Nghiêng', family: 'kk-nghieng', weight: 400, scale: 1.02, bold: 0.02 },
  { id: 'baybuom', label: 'Bay bướm', family: 'kk-baybuom', weight: 700, scale: 1.12, bold: 0.04 },
  { id: 'coveo', label: 'Cọ mềm', family: 'kk-coveo', weight: 400, scale: 0.98 },
  { id: 'codien', label: 'Cổ điển', family: 'kk-codien', weight: 400, scale: 1.08 },
  { id: 'thuphap', label: 'Thư pháp', family: 'kk-thuphap', weight: 400, scale: 1.25, bold: 0.045 },
  { id: 'tapchi', label: 'Tạp chí', family: 'kk-tapchi', weight: 800, scale: 1.0 },
  { id: 'dam', label: 'Siêu đậm', family: 'kk-dam', weight: 400, scale: 0.86 },
  { id: 'khoi', label: 'Khối', family: 'kk-khoi', weight: 400, scale: 0.88 },
  { id: 'truyen', label: 'Truyện tranh', family: 'kk-truyen', weight: 400, scale: 1.1 },
];
export const fontById = id => FONTS.find(font => font.id === id) || FONTS[0];
/** Giá trị cho ctx.font và document.fonts. */
export const cssFont = (font, size) => `${font.weight} ${Math.round(size * font.scale)}px ${font.family ? `"${font.family}", ` : ''}system-ui, -apple-system, "Apple Color Emoji", sans-serif`;
