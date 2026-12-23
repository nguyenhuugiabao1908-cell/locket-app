// Lưu một tệp về máy. Trên iPhone là bảng chia sẻ (có mục "Lưu hình ảnh", "Lưu video"); web trên máy khác thì tải xuống.
import { call } from './bridge.js';
import { $, ask, toast } from './ui.js';

/** data: base64. what: "Ảnh" hoặc "Video", để gọi tên trong hộp thoại. */
export async function saveFile(filename, data, what = 'Ảnh') {
  let result = await call('share', { filename, data });
  if (result?.blocked) { // Safari chỉ cho mở bảng chia sẻ ngay sau một cú chạm, mà tải tệp thì lâu hơn thế
    $('toast').hidden = true;
    const yes = await ask({ sticker: 'mayanh', around: ['sao', 'tim', 'may', 'no'], title: `${what} đã sẵn sàng`, text: 'Chạm thêm một lần để lưu về máy hoặc chia sẻ nhé.', actions: [['Lưu về máy', true, 'primary'], ['Để sau', false]] });
    if (!yes) return;
    result = await call('share', { filename, data });
  }
  if (result?.completed) toast(result.downloaded ? 'Đã tải về máy 💗' : 'Xong rồi nè 💗');
}
