# Khoảnh Khắc — app iPhone đăng khoảnh khắc lên Locket

App không chính thức. Không cần mở web: app gọi thẳng Locket từ điện thoại. Chỉ riêng **Chụp chung** mới dùng máy chủ của bản web, để hai người đưa ảnh cho nhau; và lúc tìm bạn mà điện thoại không tự đọc được trang của Locket thì nhờ máy chủ đó đọc giúp.

## 1. Build ra file IPA (làm trên GitHub, không cần máy Mac)

1. Cài **GitHub Desktop** trên Windows và đăng nhập.
2. Trong GitHub Desktop chọn **File → Add local repository**, trỏ vào `D:\Donwloads\KhoanhKhac_app`, bấm **create a repository**, rồi **Publish repository**. Nhớ **giữ dấu tích "Keep this code private"**: trong app có ảnh và mã QR của bạn.
3. Thêm file build (bản trên ổ D chưa có file này): mở repo trên web → **Add file → Create new file** → ô tên gõ đúng `.github/workflows/build-ipa.yml` → dán toàn bộ nội dung file `build-ipa.yml` Claude gửi trong chat → **Commit changes**.
4. Mở tab **Actions** → **Build IPA**. Nó tự chạy sau bước 3 (hoặc bấm **Run workflow**).
5. Chạy xong (dấu tích xanh), kéo xuống mục **Artifacts**:
   - `KhoanhKhac-unsigned`: tải về, giải nén được file `.ipa`.
   - `man-hinh-may-ao`: ảnh chụp app mở trên iPhone ảo, để xem nó có khởi động được không.
6. Nếu có dấu ✗ đỏ: mở bước bị lỗi, chụp hoặc sao chép đoạn có chữ `error:` rồi gửi lại cho Claude.

Repo riêng tư có giới hạn số phút build miễn phí mỗi tháng, máy macOS tính nhanh hết hơn. Không cần build lại nếu không đổi code.

## 2. Ký và cài lên iPhone

File IPA **chưa ký**. Ký bằng chứng chỉ của bạn qua công cụ bạn quen dùng (ESign, GBox, Feather, Sideloadly…).
Không gửi file `.p12`, mật khẩu chứng chỉ hay file cấu hình cho ai, và không đưa chúng vào repo.

Từ bản 19, trong IPA có thêm phần **tiện ích màn hình chính** (`PlugIns/TienIch.appex`). Khi ký, giữ nguyên Bundle ID và đừng bật tùy chọn xóa PlugIns hay extension nếu công cụ ký có. Nếu cài báo lỗi vì công cụ không ký được phần này, app đang có trên máy vẫn dùng bình thường.

## 3. Lần chạy đầu

1. Đăng nhập bằng email và mật khẩu Locket.
2. Cho phép camera (và micro khi quay video).
3. **Đăng thử một ảnh ở chế độ "Chỉ mình tôi"** (mặc định), rồi mở Locket xem bài có lên đúng không.
4. Thử lần lượt: video, hiệu ứng mưa/tuyết/nắng, PhotoBooth.

## Cập nhật

- **Ngay trong app:** Menu → **Kiểm tra cập nhật**. App tải những file giao diện đã đổi từ repo này, chạy thử, được thì xóa bản cũ, lỗi thì quay về bản trước.
- **Cài đè IPA:** khi phần iOS (Swift) thay đổi, app sẽ báo "Cần cài IPA mới". Cứ cài đè bằng cùng chứng chỉ và cùng mã app, **không cần xóa app**, đăng nhập và lịch sử vẫn còn.
- Ai ghi được vào repo này thì đưa được code vào app. **Bật xác thực 2 bước cho GitHub.**
- Người sửa code: sửa trong `www/`, chạy `node tools/release.mjs "ghi chú"` rồi đẩy lên.

## Khóa app từ xa

Khi không muốn cho ai dùng nữa: mở repo trên GitHub → tab **Actions** → **Khóa hoặc mở app** → **Run workflow** → chọn **Khóa app với tất cả mọi người** (ghi lời nhắn nếu muốn) → **Run workflow**. Chỉ người có quyền ghi vào repo mới bấm được.

- Máy nào mở app và có mạng sẽ bị khóa sau vài phút: hiện màn hình "App đã bị khóa", đăng xuất, không gọi được Locket. Tắt mạng hay mở lại app vẫn khóa.
- Khóa **tất cả** máy, kể cả máy của bạn. Muốn dùng lại: chạy lại, chọn **Mở lại app**, rồi đăng nhập lại.
- Chỉ có tác dụng với IPA từ bản 3 trở đi. Đừng xóa, đổi tên hay chuyển repo sang riêng tư, vì app sẽ không đọc được lệnh khóa.
- Repo đang công khai, nên người biết lập trình có thể lấy code, gỡ phần khóa rồi tự build app khác.

## Chức năng và chỗ tìm

| Chức năng | Ở đâu trong app |
| --- | --- |
| Đăng nhập, hiện/ẩn mật khẩu, nhớ đăng nhập, hiệu ứng chuyển cảnh | Màn đầu |
| Chụp ảnh, đổi camera, hẹn giờ 3s/10s, zoom 0.5x (camera sau) · 1x · 2x · 3x hoặc chụm hai ngón | Màn chính, PhotoBooth |
| Chọn ảnh, chọn hoặc quay video | Nút Ảnh, Video |
| Caption 300 ký tự, emoji nhanh và bảng emoji | Tab Chữ |
| Màu nền, màu chữ, 8 kiểu phối, bảng màu tùy chỉnh | Tab Màu |
| Bộ lọc màu cho ảnh, PhotoBooth và video: sáng mịn, hồng phấn, trong trẻo, ấm áp, film, hoàng hôn, mơ màng, matcha, biển xanh, cà phê, đen trắng | Tab Ảnh (với video là tab Video) → **Bộ lọc** |
| Độ đậm của bộ lọc, sáng tối, lạnh ấm, mịn da | Tab Ảnh → **Chỉnh** |
| Kéo, chụm, phóng 1–4 lần, đặt lại | Tab Ảnh → **Cắt** |
| **Dán sticker**: 88 hình, emoji, hoặc ảnh của bạn; kéo, xoay, đổi cỡ, lật, nhân đôi, hoàn tác | Tab **Sticker** |
| **Vẽ tay** lên ảnh và video: bút lông, neon, dạ quang, phấn, cầu vồng, chuỗi tim, chuỗi sao, cục tẩy; 16 màu | Tab **Sticker** → **Vẽ tay** |
| Đổi chỗ khung caption (kéo ngay trên ảnh), đổi cỡ khung | Tab Khung, nút **−** và **+** |
| Lưu bài đã trang trí về máy, không cần đăng | Nút mũi tên xuống góc trên bên phải màn chỉnh sửa; đăng xong cũng có nút **Lưu về máy** |
| Phát, tua, bật/tắt tiếng video | Trên khung video |
| Ai được xem bài: **Chỉ tôi**, **Tất cả** hoặc **Chọn bạn** (tích từng người), xác nhận, tiến trình, thử lại | Thanh gửi |
| PhotoBooth 54 mẫu viền mỏng trong 18 chủ đề (đêm Noel, Giáng sinh, năm mới, Tết hoa đào, Tết, nơ hồng, vườn hoa, gấu bông, thú cưng, nhật ký, tiệm bánh dâu, bong bóng, trên mây, biển hè, khủng long nhí, len ấm, cổ tích, đêm trăng), từ 1 tới 6 ảnh; lưu PNG, dùng để đăng | Nút Booth |
| **Chụp chung từ xa**: mỗi người chụp ở chỗ của mình, ghép thành một tấm có tên hai người; 2 cách xếp ảnh, 12 kiểu trang trí tên, 8 màu khung | Nút Booth → thẻ **Chụp chung từ xa** trên cùng; được mời thì có hộp thoại và dòng nhắc ở màn chụp |
| **Nhìn lại**: gom những bài bạn đã đăng trong năm (hoặc trong một tháng) thành một đoạn phim dưới 1 phút, có số liệu; 8 kiểu | Menu → **Nhìn lại** |
| Báo lời mời chụp chung ra màn hình khóa (chỉ bản web đã thêm vào màn hình chính) | Menu → **Báo khi có lời mời** |
| **Bạn bè**: tìm trong danh sách, xem bài, nhắn tin, xóa bạn | Nút trên cùng, hoặc Menu |
| **Kết bạn**: xem, đồng ý, xóa, thu hồi lời mời; tìm người bằng tên hoặc link; chép, gửi link của mình | Nút trên cùng → **Lời mời**, **Thêm bạn** |
| Hồ sơ, email che bớt, đăng xuất | Menu |
| Mã QR kết bạn (đổi ảnh được) | Menu |
| Quay video tối đa 60 giây: giữ nút chụp, hoặc chọn **Quay** rồi bấm; đổi camera và zoom được khi đang quay | Màn chính |
| **Bài của bạn bè**: vuốt từng bài, xem video, lướt về bài cũ, xem dạng lưới, lọc theo từng người hoặc bài của mình | Vuốt lên ở màn chụp, thẻ dưới cùng, Menu, hoặc **Xem bài** trong Bạn bè |
| Ai đã xem và thả cảm xúc vào bài của bạn | Thanh dưới bài của chính bạn |
| Xóa bài của bạn khỏi Locket | Nút thùng rác dưới bài của chính bạn |
| Ô ảnh nhỏ: bài mới nhất, chuỗi ngày đăng, số bài chưa xem; 8 khung | Menu, bấm **Khung và tiện ích** để đổi khung |
| Tiện ích màn hình chính, cỡ nhỏ và cỡ lớn (chỉ app, cần IPA từ bản 19) | Menu → **Khung và tiện ích** → **Thêm ra màn hình chính** |
| Thả cảm xúc, trả lời, lưu ảnh và video của bài | Thanh emoji và nút **Lưu** dưới mỗi bài |
| Lịch sử đăng theo ngày, xóa từng lượt hoặc xóa tất cả | Nút Lịch sử |
| PhotoBooth: chụp từng ô (khung ngắm phủ sẵn đúng phần khung che lên ảnh), xác nhận từng ảnh, rồi căn chỉnh lại | Nút Booth → chọn khung |
| Nhắn tin: danh sách, gửi tin, thả cảm xúc, thu hồi | Nút Tin nhắn, **Nhắn tin** trong Bạn bè, hoặc bấm **Nhắn…** dưới bài của họ rồi chọn **Trò chuyện** |
| **Chuỗi ngày nhắn tin**, tổng số tin nhắn, số ngày kết bạn; 8 mốc có huy hiệu | Ngọn lửa cạnh tên trong Tin nhắn; bấm tên ở đầu cuộc trò chuyện, hoặc Bạn bè → bấm một người → **Chuỗi ngày và kỷ niệm** |
| Khung tin nhắn, màu, cỡ chữ, hình nền từng người | Tin nhắn → mở cuộc trò chuyện → nút bảng màu |
| Khung của tôi: thêm khung PNG riêng | Booth, kéo xuống cuối |
| 15 phông chữ caption | Tab Chữ, hàng dưới cùng |
| Lời nhạc chạy theo nhịp cạnh đĩa xoay: tìm bài, chọn câu đầu tới câu cuối (tối đa 60 giây), 4 kiểu chữ, 3 kiểu đĩa, tự dán lời | Tab Nhạc |
| 23 khung caption có hình (ông già Noel, tuần lộc, dê con, đèn lồng, nơ lụa, thỏ ngủ, gấu bông, vịt tắm, vườn hoa, bánh kem, thư có cánh, len ấm, trà sữa, bong bóng, pháo hoa, cây thông, dây đèn, hộp quà, cầu tuyết, lì xì, cuốn thư, mèo ló đầu, đám mây), đứng yên hoặc chuyển động, đổi được màu và phông | Tab Khung |
| 27 hiệu ứng (mưa, tuyết, nắng, bong bóng, cánh hoa, đom đóm, kim tuyến, cực quang, sao băng, pháo hoa, bướm bay, lì xì, cây thông…), trong caption hoặc cả ảnh, 5 thanh chỉnh; ảnh và PhotoBooth thì gửi dạng video 5 giây, video thì chạy suốt video | Tab Hiệu ứng |
| Cập nhật trong app | Menu |
| Theme: 6 bộ màu hoặc ảnh của bạn (màu nút tự lấy theo ảnh) | Nút Theme ở màn chụp, hoặc Menu |

## Không có trong app

- Trang quản trị và chặn từng tài khoản chỉ có ở bản web, xem `WEB.md`.
- Thông báo ra màn hình khóa: Apple không cho app cài bằng chứng chỉ riêng nhận thông báo, nên phần này chỉ có ở bản web.
- Khung caption được in thẳng lên bài. Với ảnh và PhotoBooth: đứng yên thì vẫn là ảnh, chuyển động thì bài được gửi dưới dạng video 5 giây.
- Lời nhạc chỉ ghép với ảnh và PhotoBooth, chưa ghép vào video quay.
- Nhạc: video chỉ có chữ chạy theo nhịp, **không có tiếng**. Khi tìm bài, app chỉ gửi từ khóa bạn gõ tới lrclib.net (kho lời mở); bài thiếu mốc thời gian thì bạn tự canh nhịp bằng cách chạm.

## Bộ lọc màu, trang trí video, lưu về máy, chọn bạn bè xem

- **Bộ lọc** dùng cho ảnh, PhotoBooth và video. Với PhotoBooth thì chỉ các tấm ảnh đổi màu, khung mẫu giữ nguyên. Mỗi bài mới bắt đầu lại từ **Gốc**.
- **Trang trí video**: video quay hoặc chọn từ máy dùng được khung caption, hiệu ứng, phông chữ và bộ lọc như ảnh, tiếng vẫn giữ nguyên. Cần iOS 16.4 trở lên. App phải vẽ lại từng hình nên chờ lâu hơn video thường, video càng dài và có bộ lọc thì càng lâu; giữ app mở, muốn thôi thì bấm **Hủy**. Video không trang trí gì thì gửi nhanh như trước, caption do Locket hiện.
- **Mịn da** chỉ làm mịn chỗ có màu da, giữ nét mắt, môi, tóc. Kéo quá cao thì mất tự nhiên.
- **Lưu về máy**: ảnh lưu kèm caption đúng như đang thấy. Bài có hiệu ứng, nhạc hoặc khung chuyển động thì lưu thành video 1080 nét hơn bản gửi lên Locket (không có tiếng). Video quay thì lưu bản đã cắt vuông, có tiếng và có caption. Trên iPhone, chọn **Lưu hình ảnh** hoặc **Lưu video** trong bảng hiện ra. Lưu video cần iOS 16.4 trở lên.
- **Chọn bạn**: chỉ những người được tích mới thấy bài. App nhớ nhóm bạn đã chọn cho lần sau, chỉ trên máy này. Đây là cách Locket cho chọn người nhận mà app dựng lại, nên lần đầu hãy thử với một người bạn thân và một tấm ảnh bình thường. Nếu Locket trả lời là bài đã gửi cho tất cả thì app báo ngay và có nút **Xóa bài ngay**.

## Sticker và vẽ tay

- Vào tab **Sticker**, chạm một hình để dán. Trên ảnh: kéo để đổi chỗ, chụm hai ngón để xoay và đổi cỡ, hoặc kéo nút tròn ở góc khung. Gần giữa ảnh hay gần thẳng thì hình tự hít vào. Nút **Hoàn tác** lùi được 60 bước.
- **Ảnh từ máy**: hình đã tách nền (trên iPhone: mở ảnh trong app Ảnh, giữ tay vào người hay vật rồi chọn **Chia sẻ** → **Lưu hình ảnh**) thì giữ nguyên đường viền; ảnh thường thì thành tấm bo góc.
- Sticker và nét vẽ nằm trên ảnh, dưới caption, và được in vào bài. Bộ lọc màu chỉ đổi màu ảnh, không đổi màu sticker. Dán lên video thì hình đứng yên suốt video, và app phải làm lại từng hình nên chờ lâu hơn.
- Mở ảnh khác thì sticker của bài cũ không theo sang.

## Nhìn lại

1. Menu → **Nhìn lại**. App lướt qua các bài của bạn từ đầu năm, Locket còn cho xem lại tới đâu thì lấy được tới đó. Tháng 1 và tháng 2 thì vẫn là phim của năm vừa qua.
2. App chọn sẵn 24 ảnh rải đều các tháng; chạm để thêm hay bỏ, từ 4 tới 40 ảnh. Bài **chỉ mình tôi** hoặc chỉ vài người xem có hình ổ khóa và không bao giờ được tự chọn. Chọn riêng một tháng, hoặc **Thêm từ máy** cũng được; ảnh có ghi ngày chụp thì tự vào đúng tháng.
3. **Xem phim**, đổi kiểu, nhịp, tên, bật tắt số liệu và caption, rồi **Lưu về máy** hoặc **Đăng lên Locket**.

- Phim dài dưới 1 phút và không có tiếng. Bản lưu về máy nét hơn và ảnh có chuyển động nhẹ; bản đăng lên thì ảnh đứng yên, vì Locket chỉ nhận video dưới 6 MB.
- Làm phim cần iOS 16.4 trở lên và khoảng nửa phút, giữ app mở. Máy cũ hơn vẫn xem thử được trong app.
- Số liệu (tổng số bài, tháng đăng nhiều nhất, chuỗi ngày dài nhất, giờ hay đăng) tính trên những bài Locket còn trả về. Danh sách bài, ảnh và phim chỉ nằm trong máy, không gửi đi đâu.

## Báo lời mời ra màn hình khóa

- Chỉ bản web **đã thêm vào màn hình chính** mới nhận được, cần iOS 16.4 trở lên; Android thì mở bằng Chrome là được. Vào Menu → **Báo khi có lời mời** → **Bật thông báo** → **Cho phép**. Bật xong có ngay một thông báo thử.
- Máy báo khi có người mời bạn chụp chung, và khi người bạn mời đã chụp xong. Chạm vào thông báo là mở đúng lời mời đó.
- Dùng app cài bằng chứng chỉ mà vẫn muốn được báo thì cứ thêm bản web vào màn hình chính rồi bật ở đó, hai bên dùng song song được.
- Lỡ bấm "Không cho phép": Cài đặt của iPhone → Thông báo → Khoảnh Khắc → bật lại.
- Máy chủ giữ địa chỉ nhận thông báo của máy và mã tài khoản Locket cho tới khi bạn tắt, đăng xuất, hoặc 90 ngày không mở web. Thông báo gửi đi đã được khóa cho riêng máy đó mở, bên trong không có tên hay ảnh; tên bạn bè trong thông báo do máy bạn tự điền.

## Bản web hỏi camera mỗi lần mở

- Bảng hỏi đó là của iPhone, trang không tắt được. Muốn hết hỏi: **Cài đặt → Ứng dụng → Safari** (iOS 17 trở xuống: Cài đặt → Safari), kéo xuống phần **Cài đặt cho trang web**, bấm **Camera** chọn **Cho phép**, rồi làm y vậy với **Micrô**. Xong thì đóng hẳn Khoảnh Khắc và mở lại.
- Lúc iPhone đang hỏi thì trang hiện một bong bóng ngay phía trên chỉ chỗ này. Đã cho phép rồi thì bong bóng không hiện nữa.
- Cài đặt này áp dụng cho mọi trang mở bằng Safari, không riêng Khoảnh Khắc. Ngại chuyện đó thì cứ để "Hỏi".
- Chrome, Zalo… trên iPhone không theo cài đặt của Safari, nên phải mở web bằng Safari hoặc từ màn hình chính. App cài bằng chứng chỉ thì chỉ hỏi một lần.

## Chụp chung từ xa

1. Nút Booth → **Chụp chung từ xa**, chọn hai ảnh dọc hay hai ảnh ngang và kiểu trang trí tên, rồi chụp phần của bạn (hoặc chọn ảnh từ máy), căn lại, thêm bộ lọc nếu muốn.
2. Bấm **Chọn bạn để mời**, chọn một người bạn Locket. Bạn ấy thấy hộp thoại mời trên web hoặc trong app, và nhận thêm một tin nhắn Locket có link. Chưa dùng bao giờ thì mở link, đăng nhập Locket là vào thẳng lời mời.
3. Bạn ấy **Chấp nhận**, chụp phần của mình trong khi thấy sẵn ảnh của bạn, chỉnh xong thì bấm **Xong**. Cả hai cùng nhận được tấm ghép, ai cũng đăng và lưu được.

- Trang trí chỉ nằm ở dải tên bên dưới, khung thì trơn. Ghép xong vẫn đổi được kiểu, màu khung và tên; đổi ở máy nào thì chỉ máy đó thay đổi.
- Lúc đăng, ô caption để trống vì Locket hiện caption đúng chỗ hai cái tên. Muốn có chữ thì chọn một khung ở tab **Khung**, khung tự nằm phía trên tên.
- Ảnh của hai người nằm tạm trên máy chủ để chuyển cho nhau: xóa ngay khi cả hai đã xem tấm ghép, khi từ chối hoặc hủy, và chậm nhất là 24 giờ sau lúc mời. Chỉ hai tài khoản trong lời mời lấy được ảnh; người khác có link cũng không xem được.
- Tấm đã ghép cất trong máy (12 tấm gần nhất), xem lại ở màn Chụp chung. Xóa app hoặc xóa dữ liệu web thì mất, nên thích tấm nào thì lưu về máy.
- App trên iPhone chỉ hỏi máy chủ này khi bạn đang dùng Chụp chung (tới 2 ngày sau lần dùng cuối), hoặc khi thấy bạn bè gửi link mời trong tin nhắn. Lúc hỏi, app gửi kèm phiên đăng nhập Locket để máy chủ biết đúng là bạn; máy chủ kiểm tra xong là bỏ, không lưu.
- Mỗi người có tối đa 5 lời mời đang chờ. Báo lỗi có mã như `T5` nghĩa là máy chủ không nhận ra phiên đăng nhập: đăng xuất rồi vào lại, chưa được thì chụp màn hình cho người sửa code.

## Kết bạn

- Có người mời thì nút **Bạn bè** ở màn chụp và trong Menu hiện số. App xem lời mời lúc mở, lúc vào màn Bạn bè, và khi bạn quay lại app sau vài phút; phần này không báo ra màn hình khóa.
- **Lời mời**: bấm **Đồng ý** là thành bạn bè ngay. Bấm vào tên để xem ảnh to rồi mới quyết. Nút ✕ xóa lời mời, từ 5 lời mời trở lên có thêm nút **Xóa hết**. Phần **Bạn đã gửi** để thu hồi lời mời của mình.
- **Thêm bạn**: gõ đúng tên người dùng Locket, hoặc dán link kết bạn như `locket.cam/ten`. App hiện đúng tên và ảnh người đó rồi thử gửi lời mời. Locket có thể chỉ nhận lời mời gửi từ app của họ: lúc đó app này đưa nút **Mở Locket để kết bạn**, bấm là tới thẳng trang của người đó, thêm bạn xong quay lại thì app này tự cập nhật. App nhớ việc này 7 ngày rồi mới thử gửi lại.
- **Xóa bạn**: bấm vào tên trong danh sách → **Xóa bạn**. Muốn kết bạn lại thì phải gửi lời mời từ đầu.
- Báo "Locket chỉ cho … trong app Locket" nghĩa là Locket không nhận việc đó từ app ngoài; bạn không bị đăng xuất.
- Tìm không ra mà có mã: `(403)` là điện thoại không đọc được trang của Locket, `L403` là máy chủ của bản web cũng không đọc được. Chụp lại để người sửa code xem.
- Trên máy chỉ ghi mốc lời mời mới nhất đã xem, không lưu tên hay ảnh của ai.

## Chuỗi ngày nhắn tin

- Ngày nào **cả hai** đều nhắn ít nhất một tin (kể cả trả lời bài hay thả một emoji vào khung chat) thì chuỗi thêm một ngày. Ngày tính từ 0 giờ đến 24 giờ theo giờ của điện thoại.
- Hôm nay chưa đủ hai bên thì ngọn lửa mờ đi, chuỗi vẫn giữ con số tới hôm qua. Qua 0 giờ mà vẫn chưa đủ thì đứt.
- Các mốc: 15, 30, 50, 100, 200, 365, 500 và 1.000 ngày. Tới mốc thì ngọn lửa đổi kiểu và app chúc mừng một lần. Huy hiệu đã đạt vẫn sáng dù sau đó chuỗi bị đứt.
- Chuỗi tính từ tin nhắn đang có trên Locket, nên những ngày nhắn trước khi có chức năng này cũng được tính. Tin đã thu hồi thì không tính.
- **Tổng số tin nhắn**: lần đầu mở thẻ của một người, app đọc hết cuộc trò chuyện để đếm (chỉ hỏi ai gửi và lúc nào, không tải nội dung), sau đó chỉ đếm tin mới. Nếu Locket không trả hết tin cũ thì con số sẽ thấp hơn thực tế.
- **Số ngày kết bạn** lấy từ ngày Locket ghi hai người là bạn bè. Xóa rồi kết bạn lại thì tính từ lần sau.
- Đây là chuỗi riêng của app này; app Locket thật không hiện. Trên máy chỉ lưu số tin mỗi ngày, không lưu nội dung hay tên ai.

## Bài của bạn bè

- Chỉ thấy những bài Locket cho tài khoản của bạn xem. Bài đăng "chỉ mình tôi" của người khác, bài gửi riêng cho người khác và bài đã xóa thì không có.
- Dừng ở một bài khoảng 1 giây thì app báo cho người đăng là bạn **đã xem**, giống Locket. Xem dạng lưới thì không tính.
- **Thả cảm xúc**: chạm một emoji dưới bài, giữ lâu hơn thì thả nhiều hơn, kéo tay ra ngoài rồi thả là thôi. Nút mặt cười mở cả bảng emoji. App chỉ nhớ những cảm xúc bạn thả từ app này, không biết những cái bạn thả trong app Locket, và chưa gỡ lại được.
- **Trả lời**: tin đi vào cuộc trò chuyện riêng với người đăng, kèm ảnh của bài. Lỡ đóng bảng thì chữ đang gõ vẫn còn tới khi tắt app.
- **Xóa bài của mình**: mở bài đó, bấm nút thùng rác. Bài mất ở Locket của bạn và của những người đã nhận, không lấy lại được. Lịch sử đăng trong app vẫn còn dòng của bài đó. Đây là cách xóa của app Locket mà app này dựng lại; nếu Locket không nhận thì app báo để bạn xóa trong Locket.
- **Lưu**: ảnh lưu dạng JPEG, video giữ nguyên tệp gốc. Locket để caption riêng, không in vào ảnh, nên ảnh lưu về không có dòng caption. Trên iPhone, chọn **Lưu hình ảnh** hoặc **Lưu video** trong bảng hiện ra.
- Ảnh và video hiện thẳng từ kho của Locket. App chỉ ghi trên máy mã những bài đã xem và emoji bạn đã thả, không lưu ảnh, caption hay câu trả lời; trình duyệt có thể giữ tạm ảnh trong bộ nhớ đệm của nó.
- Caption kiểu riêng của Locket (nhạc, thời tiết, giờ…) hiện gần giống, không giống hệt. Dài quá thì chạm vào để xem hết.
- Nếu không tải được, thông báo có mã như `Q403 L403 W500`: đó là ba đường lấy bài và mã lỗi của từng đường. Chụp lại màn hình để người sửa code biết hỏng ở đâu.

## Tiện ích màn hình chính

1. Cài IPA từ bản 19, mở app và đăng nhập một lần (bật **Nhớ đăng nhập**).
2. Ra màn hình chính, giữ tay vào chỗ trống → **Sửa** → **Thêm tiện ích** → tìm **Khoảnh Khắc** → chọn cỡ → **Thêm tiện ích**.

- Mới cài xong mà chưa thấy **Khoảnh Khắc** trong danh sách tiện ích: mở app một lần, chưa được thì khởi động lại iPhone.
- Đổi khung trong app thì tiện ích đổi theo. Khung nằm gọn trong ô và đứng yên, không có hiệu ứng.
- iPhone chỉ cho mỗi tiện ích khoảng 40–70 lần làm mới một ngày, nên ảnh mới hiện sau chừng 15–60 phút. Mở app thì đổi ngay. Tiện ích của Locket thật nhanh hơn vì họ gửi được thông báo tới máy.
- Số bài chưa xem tính theo app này, có thể lệch với Locket thật.
- Khóa app từ xa thì tiện ích cũng khóa. Đăng xuất thì tiện ích hết ảnh.
- Tiện ích không hiện ảnh mà có dòng nhỏ như `K0 G0`: đó là mã cho biết nó đọc được dữ liệu của app không (K: số bản trong Keychain, G: số App Group). Chụp lại để người sửa code xem. `K0 G0` nghĩa là chữ ký chưa cho app và tiện ích dùng chung dữ liệu.
- Ô trắng hoặc không tìm thấy trong danh sách: công cụ ký đã bỏ phần tiện ích.

## Cần biết

- Locket có thể thay đổi máy chủ bất cứ lúc nào làm app ngừng gửi được. Dùng app ngoài cũng có thể bị Locket hạn chế tài khoản.
- Giữ app mở khi đang tạo hiệu ứng hoặc nén video.
- Đăng xuất hoặc "không nhớ đăng nhập" sẽ không giữ phiên. Phiên được cất trong Keychain của iPhone, mật khẩu không được lưu. App khác trên máy mà ký bằng cùng chứng chỉ thì về lý thuyết đọc được Keychain chung này, nên đừng ký app lạ bằng chứng chỉ đó.

## Cho người sửa code

- Giao diện: `www/`. Phần iOS: `ios/App/App/NativePlugin.swift`. Tiện ích: `ios/App/TienIch/` và `ios/App/Shared/`.
- Mẫu PhotoBooth: `python3 tools/khungmem.py [chủ đề]` vẽ ra `www/booth/` (hình trang trí ở `tools/mem.py` và `tools/mem2.py`); danh sách nằm ở `www/js/boothlist.js`. Đổi mẫu nào thì chạy lại `python3 tools/nho.py` để làm lại tấm ảnh nhỏ `nho.webp`. Nhãn dán nhỏ trong hộp thoại và hiệu ứng rơi: `python3 tools/nd.py`.
- Bộ lọc màu: `www/js/looks.js` (bảng màu của từng bộ lọc ở đầu tệp). Dựng, cắt video: `www/js/video.js`; trang trí từng hình của video: `www/js/dress.js`, dùng chung với bản web. Đổi bộ lọc thì chạy `python3 tests/anh.py` để tính lại màu mẫu cho bài kiểm tra trên WebKit.
- Khung caption: hình nằm chung trong `www/img/kc.webp`, vẽ bằng `python3 tools/kc.py` (hình mềm ở `tools/mem.py`); cách vẽ và chuyển động ở `www/js/capframes.js`, `www/js/capsoft.js`, `www/js/caple.js`. Hiệu ứng ở `www/js/motion.js`, `www/js/softfx.js`. Đổi hình hoặc chuyển động thì chạy `python3 tests/khung.py` để làm lại bản mẫu cho bài kiểm tra WebKit.
- Chụp chung: giao diện `www/js/duo.js`, vẽ tấm ghép và tên `www/js/plates.js`, hình trang trí tên `python3 tools/ten.py` (ra `www/img/ten.webp`), máy chủ `web/duo.js`. Địa chỉ máy chủ ghi ở đầu `duo.js` và trong dòng `Content-Security-Policy` của `www/index.html`; đổi tên trang web thì sửa cả hai chỗ.
- Kết bạn: giao diện `www/js/friends.js`, lời gọi tới Locket ở mục Kết bạn của `www/js/locket.js`, máy chủ `web/find.js` (đổi tên người dùng thành mã mời). Kiểm tra: `tests/ban.py`.
- Chuỗi ngày: `www/js/streak.js` (cách tính, sổ đếm, thẻ kỷ niệm), đọc tin ở `walk()` và `tally()` trong `www/js/locket.js`. Ngọn lửa và huy hiệu: `python3 tools/lua.py`; đổi mốc thì sửa `MARKS` và vẽ lại cho khớp thứ tự. Kiểm tra: `node tests/chuoi.mjs` (cách tính) và `tests/chuoi.py`.
- Sticker: `python3 tools/dan.py` vẽ ra `www/img/dan*.webp` và danh sách `www/js/stickmap.js`; cách dán, xoay và các loại bút ở `www/js/stick.js`. Nhìn lại: gom bài và giao diện ở `www/js/recap.js`, vẽ từng cảnh ở `www/js/film.js` (xem thử và video dùng chung một hàm vẽ).
- Báo ra màn hình khóa: giao diện `www/js/bell.js`, phần trình duyệt `web/client/push.js` và `web/client/sw.js`, máy chủ `web/push.js`.
- Bong bóng chỉ chỗ tắt câu hỏi camera: `web/client/permit.js`, chỉ có ở bản web. Kiểm tra: `tests/hoi.py` (chạy cùng `tests/web.py`) và `tests/webkit-hoi.swift` (WebKit thật).
- Khung ô ảnh nhỏ: `python3 tools/khungnho.py` vẽ ra `www/mini/`. Thêm khung mới chỉ cần phát hành giao diện, tiện ích tự tải về.
- Chạy thử trên máy tính với máy chủ giả: `python tests/run.py` (cần Playwright và Pillow).
