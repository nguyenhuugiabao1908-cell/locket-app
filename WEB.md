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

Máy chủ **không lưu** mật khẩu, ảnh, video, caption hay tin nhắn; những thứ đó chỉ đi qua. Trang đăng nhập nói rõ điều này với người dùng. Email bạn gõ vào ô chặn được giữ tới khi bỏ chặn. Có hai ngoại lệ, đều nói rõ ngay dưới đây: ảnh **Chụp chung** nằm tạm tối đa 24 giờ, và địa chỉ nhận thông báo của máy nào tự bật **báo ra màn hình khóa**.

## Chụp chung

Cả bản web lẫn app iPhone đều dùng máy chủ này để hai người đưa ảnh cho nhau (`web/duo.js`).

- Ảnh nằm tạm trong một Durable Object riêng, xóa ngay khi cả hai đã xem tấm ghép, khi từ chối hoặc hủy, và chậm nhất là 24 giờ sau lúc mời. Trang quản trị không xem được ảnh hay biết ai mời ai.
- Trước khi đưa ảnh, máy chủ kiểm tra chữ ký của phiên đăng nhập Locket bằng khóa công khai của Google, rồi chỉ trả lời cho đúng hai tài khoản trong lời mời. Người khác nhận câu trả lời y như lời mời không tồn tại.
- Tài khoản bị chặn thì không chụp chung được, kể cả trong app. Khóa trang thì Chụp chung cũng khóa.
- Cloudflare tự giữ bản dự phòng của cơ sở dữ liệu trong 30 ngày (Point-in-Time Recovery). Ảnh đã xóa thì không ai lấy được qua trang này, nhưng chủ tài khoản Cloudflare về lý thuyết có thể viết code để khôi phục cơ sở dữ liệu trong thời gian đó. Đừng dùng Chụp chung cho ảnh quá riêng tư.

## Báo ra màn hình khóa

Ai bật ở Menu thì được báo khi có lời mời chụp chung, và khi người mình mời đã chụp xong (`web/push.js`).

- Máy chủ giữ ba thứ cho mỗi máy đã bật: địa chỉ nhận thông báo do Apple hoặc Google cấp, hai khóa công khai của máy đó, và mã tài khoản Locket. Tối đa 5 máy mỗi tài khoản. Tắt, đăng xuất, gỡ trang, hoặc 90 ngày không mở thì bị xóa. Trang quản trị không xem được.
- Thông báo được khóa theo chuẩn Web Push (RFC 8291) nên Apple, Google cũng không đọc được nội dung. Bên trong chỉ có mã lời mời và mã người gửi; tên bạn bè do máy nhận tự điền.
- Máy chủ chỉ gửi tới nơi phát thông báo của Apple, Google, Mozilla, Microsoft. Khóa ký của trang được tạo tự động ở lần đầu và nằm trong Durable Object, không cần bạn cài đặt gì.
- iPhone: cần iOS 16.4 trở lên và trang phải nằm ngoài màn hình chính. App IPA không nhận được.

## Kết bạn

Mỗi người dùng Locket có một trang công khai `locket.cam/<tên>`. Trình duyệt không được đọc trang của tên miền khác, nên máy chủ đọc giúp rồi chỉ trả về mã mời của người đó (`web/find.js`). App iPhone tự đọc, khi nào không đọc được mới nhờ tới đây.

- Phải đăng nhập Locket mới dùng được, mỗi tài khoản 40 lượt trong 10 phút. Máy chủ không ghi lại ai tìm ai.
- Xem, đồng ý, xóa lời mời và xóa bạn chỉ đi qua máy chủ như mọi việc khác, không lưu lại, không hiện trong trang quản trị.

## Giới hạn

- Gói miễn phí của Cloudflare: 100.000 lượt gọi mỗi ngày cho cả trang. Xem bài của bạn bè tốn ít: 24 bài mới hết 1 lượt lấy danh sách, cộng 1 lượt báo đã xem cho mỗi bài. Thả cảm xúc, trả lời, lưu ảnh hay video về máy: mỗi lần 1 lượt. Xem ai đã ghé bài của mình: 2 lượt mỗi bài. Mở Menu: 1 lượt để lấy chuỗi ngày, tối đa 10 phút một lần. Ảnh và video của bài tải thẳng từ kho của Locket, không đi qua máy chủ.
- Chụp chung: một tấm hết khoảng 10–15 lượt. Lúc đang mở trang thì cứ 12 giây hỏi một lần xem có lời mời không, để yên quá 3 phút thì 90 giây một lần; ẩn trang thì thôi hỏi. Mười người mỗi người mở trang một tiếng hết khoảng 3.000 lượt.
- Lời mời kết bạn: 2 lượt mỗi lần mở trang, và khi quay lại trang sau vài phút. Đồng ý, xóa, thu hồi: mỗi lần 1 lượt; tìm một người: khoảng 4 lượt.
- Chuỗi ngày nhắn tin: cứ 200 tin hết 1 lượt, và chỉ đọc phần chưa đếm. Lần đầu mở thẻ của một người thì đọc hết cuộc trò chuyện đó (5.000 tin là 25 lượt), sau này mỗi lần mở thẻ thêm 1 lượt để đối chiếu.
- Nhìn lại: cứ 60 bài hết 1 lượt để lấy danh sách, thêm 1 lượt cho mỗi ảnh được chọn vào phim (tối đa 40). Báo ra màn hình khóa: mỗi máy 2 lượt mỗi ngày.
- Ghép nhạc, hiệu ứng, trang trí, làm phim và cắt video cần iPhone iOS 16.4 trở lên hoặc Chrome mới trên Android.
- Không dùng được trong trình duyệt của Zalo, Messenger; phải mở bằng Safari hoặc Chrome.
- iPhone hỏi quyền camera mỗi lần mở web. Tắt được trong Cài đặt → Ứng dụng → Safari → Camera, Micrô → Cho phép; lúc bị hỏi trang có bong bóng chỉ chỗ này.

## Cho người sửa code

- `web/worker.js`: máy chủ. `web/duo.js`: phần Chụp chung. `web/find.js`: tìm người theo tên. `web/push.js`: báo ra màn hình khóa. `web/owner.js`: kiểm tra phiên đăng nhập. `web/client/`: phần chỉ có ở web. `tools/web.mjs`: ghép với `www/` thành `web/dist`.
- `www/vendor/mediabunny.js` (gọi qua `www/js/video.js`, app cũng dùng để trang trí video và lưu bài về máy): thư viện [Mediabunny](https://mediabunny.dev) 1.66.8 (giấy phép MPL-2.0, mã nguồn ở <https://github.com/Vanilagy/mediabunny>).
- Kiểm tra: xem đầu file `tests/web.py`.
