# Bản web

Cùng giao diện với app, chạy trên trình duyệt và thêm được vào màn hình chính. Không cần chứng chỉ, dùng được cả Android.

## Bật lần đầu (làm được trên điện thoại)

1. Vào <https://dash.cloudflare.com>, đăng nhập hoặc tạo tài khoản miễn phí.
2. Mở **Workers & Pages** → **Create application** → **GitHub**, cho phép Cloudflare đọc repo `locket-app` rồi chọn repo đó.
3. Tên project phải đúng là `baobao5`. Các ô lệnh để nguyên mặc định. Bấm **Save and Deploy**.
4. Mở project `baobao5` → **Settings** → **Variables and Secrets** → **Add**: loại **Secret**, tên `ADMIN_PASSWORD`, giá trị là mật khẩu quản trị bạn tự đặt (ít nhất 8 ký tự) → **Deploy**.
5. Link trang có dạng `https://baobao5.<tên của bạn>.workers.dev`. Trang quản trị ở `/admin`.

Từ đó, mỗi lần code trên GitHub đổi thì trang tự cập nhật.

## Trang quản trị

- Xem ai đã đăng: tên, một phần email, thời gian, ảnh hay video, gửi cho ai, kết quả.
- Khóa hoặc mở trang. Workflow **Khóa hoặc mở app** trên GitHub cũng khóa luôn bản web.
- Chặn một tài khoản: bấm **Chặn** cạnh tên người đã đăng, hoặc gõ email Locket của họ. Họ bị đăng xuất trong vòng một phút và không đăng nhập lại được, kể cả khi đổi sang email khác sau lúc bị chặn. Bỏ chặn lúc nào cũng được. App IPA gọi thẳng Locket nên không bị ảnh hưởng.
- Xóa nhật ký (không xóa danh sách chặn).

Máy chủ **không lưu** mật khẩu, ảnh, video, caption hay tin nhắn; những thứ đó chỉ đi qua. Trang đăng nhập nói rõ điều này với người dùng. Email bạn gõ vào ô chặn được giữ tới khi bỏ chặn. Ngoại lệ duy nhất là ảnh **Chụp chung**, xem ngay dưới đây.

## Chụp chung

Cả bản web lẫn app iPhone đều dùng máy chủ này để hai người đưa ảnh cho nhau (`web/duo.js`).

- Ảnh nằm tạm trong một Durable Object riêng, xóa ngay khi cả hai đã xem tấm ghép, khi từ chối hoặc hủy, và chậm nhất là 24 giờ sau lúc mời. Trang quản trị không xem được ảnh hay biết ai mời ai.
- Trước khi đưa ảnh, máy chủ kiểm tra chữ ký của phiên đăng nhập Locket bằng khóa công khai của Google, rồi chỉ trả lời cho đúng hai tài khoản trong lời mời. Người khác nhận câu trả lời y như lời mời không tồn tại.
- Tài khoản bị chặn thì không chụp chung được, kể cả trong app. Khóa trang thì Chụp chung cũng khóa.
- Cloudflare tự giữ bản dự phòng của cơ sở dữ liệu trong 30 ngày (Point-in-Time Recovery). Ảnh đã xóa thì không ai lấy được qua trang này, nhưng chủ tài khoản Cloudflare về lý thuyết có thể viết code để khôi phục cơ sở dữ liệu trong thời gian đó. Đừng dùng Chụp chung cho ảnh quá riêng tư.

## Giới hạn

- Gói miễn phí của Cloudflare: 100.000 lượt gọi mỗi ngày cho cả trang. Xem bài của bạn bè tốn ít: 24 bài mới hết 1 lượt lấy danh sách, cộng 1 lượt báo đã xem cho mỗi bài. Thả cảm xúc, trả lời, lưu ảnh hay video về máy: mỗi lần 1 lượt. Xem ai đã ghé bài của mình: 2 lượt mỗi bài. Mở Menu: 1 lượt để lấy chuỗi ngày, tối đa 10 phút một lần. Ảnh và video của bài tải thẳng từ kho của Locket, không đi qua máy chủ.
- Chụp chung: một tấm hết khoảng 10–15 lượt. Lúc đang mở trang thì cứ 12 giây hỏi một lần xem có lời mời không, để yên quá 3 phút thì 90 giây một lần; ẩn trang thì thôi hỏi. Mười người mỗi người mở trang một tiếng hết khoảng 3.000 lượt.
- Ghép nhạc, hiệu ứng, trang trí và cắt video cần iPhone iOS 16.4 trở lên hoặc Chrome mới trên Android.
- Không dùng được trong trình duyệt của Zalo, Messenger; phải mở bằng Safari hoặc Chrome.

## Cho người sửa code

- `web/worker.js`: máy chủ. `web/duo.js`: phần Chụp chung. `web/client/`: phần chỉ có ở web. `tools/web.mjs`: ghép với `www/` thành `web/dist`.
- `www/vendor/mediabunny.js` (gọi qua `www/js/video.js`, app cũng dùng để trang trí video và lưu bài về máy): thư viện [Mediabunny](https://mediabunny.dev) 1.66.8 (giấy phép MPL-2.0, mã nguồn ở <https://github.com/Vanilagy/mediabunny>).
- Kiểm tra: xem đầu file `tests/web.py`.
