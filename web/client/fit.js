// Mở web từ màn hình chính, iPhone đôi khi báo chiều cao hụt đúng bằng thanh trạng thái (lỗi của Safari, hay gặp sau khi bàn phím đóng),
// để lộ một dải tối dưới đáy. Ở đây buộc Safari đo lại; nếu vẫn hụt thì cho nền tan vào dải đó và bỏ khoảng đệm thừa.
const root = document.documentElement;
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--top);visibility:hidden;pointer-events:none';
let useless = 0; // số lần đo lại liền nhau mà không khá hơn

/** Phần bị hụt ở đáy, 0 khi bình thường. Trang phải nằm dưới thanh trạng thái (--top khác 0) mới có lỗi này. */
function missing() {
  const gap = screen.height - innerHeight;
  return innerWidth < innerHeight && gap > 18 && gap < 90 && probe.offsetHeight > 15 ? gap : 0;
}

/** Tắt rồi bật cả trang trong cùng một nhịp: mắt không thấy gì, còn Safari phải tính lại chiều cao. */
function remeasure() {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; // đang gõ
  if (missing() && useless < 2) {
    const scrolled = [...document.querySelectorAll('body *')].filter(node => node.scrollTop).map(node => [node, node.scrollTop]);
    const playing = [...document.querySelectorAll('video')].filter(video => !video.paused);
    for (const node of document.querySelectorAll('.screen, .sheet, .modal, .modal-card')) node.style.animation = 'none'; // khỏi chạy lại hiệu ứng vào màn
    document.body.style.display = 'none';
    void document.body.offsetHeight;
    document.body.style.display = '';
    for (const [node, top] of scrolled) node.scrollTop = top;
    setTimeout(() => {
      for (const video of playing) if (video.paused) video.play().catch(() => {});
      for (const node of document.querySelectorAll('.screen, .sheet, .modal, .modal-card')) if (!node.offsetParent && getComputedStyle(node).display === 'none') node.style.animation = '';
    }, 300);
    useless = missing() ? useless + 1 : 0;
  }
  root.classList.toggle('short', missing() > 0);
}

if (navigator.standalone === true) { // chỉ iPhone, iPad mở từ màn hình chính mới có
  document.body.append(probe);
  let timer;
  const later = delay => { clearTimeout(timer); timer = setTimeout(remeasure, delay); };
  addEventListener('focusout', () => later(180));
  addEventListener('resize', () => later(180));
  visualViewport?.addEventListener('resize', () => later(180));
  addEventListener('pageshow', () => later(60));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(120); });
  later(60);
}
