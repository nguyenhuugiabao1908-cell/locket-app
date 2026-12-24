// Lưu một tệp về máy. Trên iPhone là bảng chia sẻ (có mục "Lưu hình ảnh", "Lưu video"); web trên máy khác thì tải xuống.
import { blobToBase64, call, direct } from './bridge.js';
import { $, ask, toast } from './ui.js';

/** Chữ không dấu, không cách, để đặt tên tệp mà máy nào cũng mở được. */
export const fileWord = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '') || 'Ban';

/** file: base64 hoặc Blob. what: "Ảnh" hoặc "Video", để gọi tên trong hộp thoại. */
export async function saveFile(filename, file, what = 'Ảnh') {
  const load = file instanceof Blob ? direct() ? { blob: file } : { data: await blobToBase64(file) } : { data: file };
  let result = await call('share', { filename, ...load });
  if (result?.blocked) { // Safari chỉ cho mở bảng chia sẻ ngay sau một cú chạm, mà tải tệp thì lâu hơn thế
    $('toast').hidden = true;
    const yes = await ask({ sticker: 'mayanh', around: ['sao', 'tim', 'may', 'no'], title: `${what} đã sẵn sàng`, text: 'Chạm thêm một lần để lưu về máy hoặc chia sẻ nhé.', actions: [['Lưu về máy', true, 'primary'], ['Để sau', false]] });
    if (!yes) return;
    result = await call('share', { filename, ...load });
  }
  if (result?.completed) toast(result.downloaded ? 'Đã tải về máy 💗' : 'Xong rồi nè 💗');
}
