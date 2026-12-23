// Ghép bản web:  node tools/web.mjs   →  web/dist (Cloudflare tự chạy lệnh này mỗi lần phát hành)
// Lấy nguyên giao diện trong www/, thêm phần chỉ web mới cần trong web/client/.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'web/dist'), client = join(root, 'web/client');
const text = path => readFileSync(join(dist, path), 'utf8');
const write = (path, data) => writeFileSync(join(dist, path), data);
const list = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => relative(folder, join(e.parentPath, e.name)).split(sep).join('/')).sort();

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'www'), dist, { recursive: true });
mkdirSync(join(dist, 'admin'), { recursive: true });
for (const [from, to] of [['native.js', 'js/native.js'], ['lock.js', 'js/lock.js'], ['install.js', 'js/install.js'], ['fit.js', 'js/fit.js'], ['web.css', 'css/web.css'], ['sw.js', 'sw.js'], ['manifest.webmanifest', 'manifest.webmanifest'],
  ['icons', 'icons'], ['admin/index.html', 'admin/index.html'], ['admin/admin.js', 'admin/admin.js'], ['admin/admin.css', 'admin/admin.css']]) cpSync(join(client, from), join(dist, to), { recursive: true });
cpSync(join(root, 'web/vendor/mediabunny.js'), join(dist, 'js/mediabunny.js'));
cpSync(join(root, 'web/vendor/mediabunny.LICENSE.txt'), join(dist, 'js/mediabunny.LICENSE.txt'));

/* ---------- Trang chính ---------- */
let html = text('index.html');
const put = (find, value) => {
  const at = html.indexOf(find);
  if (at < 0) throw new Error(`Không thấy đoạn cần thay trong index.html: ${find.slice(0, 80)}`);
  html = html.slice(0, at) + value + html.slice(at + find.length);
};
put(/<meta http-equiv="Content-Security-Policy"[^>]*>/.exec(html)[0], `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://firebasestorage.googleapis.com https://cdn.locketcamera.com; media-src 'self' blob: mediastream: https://firebasestorage.googleapis.com https://cdn.locketcamera.com; connect-src 'self' https://lrclib.net; object-src 'none'; base-uri 'none'; form-action 'self'">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Khoảnh Khắc">
<meta name="theme-color" content="#17111f">
<meta name="robots" content="noindex">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/180.png">
<link rel="icon" href="icons/192.png">`);
put('</head>', '<link rel="stylesheet" href="css/web.css">\n</head>');
put('<script type="module" src="js/app.js"></script>', '<script type="module" src="js/native.js"></script>\n<script type="module" src="js/app.js"></script>\n<script type="module" src="js/install.js"></script>\n<script type="module" src="js/fit.js"></script>');
put('<span class="badge">Riêng tư trên máy của bạn</span>', '<span class="badge">Bản web</span>');
put('  <form id="loginForm" class="card">', `  <button type="button" class="install-card" data-install><img src="img/nd/tenlua.webp" alt=""><span><strong>Thêm vào màn hình chính</strong><small>Mở như một app, không cần chứng chỉ</small></span></button>
  <form id="loginForm" class="card">`);
put('Mật khẩu chỉ gửi tới dịch vụ đăng nhập của Locket và không được lưu. Phiên đăng nhập được cất trong Keychain.', 'Mật khẩu đi qua máy chủ của trang này tới dịch vụ đăng nhập của Locket, không được lưu lại. Người chia sẻ trang xem được tên, một phần email và thời gian bạn đăng bài, không xem được ảnh hay tin nhắn.');
put('Người chia sẻ app có thể khóa app từ xa.', 'Người chia sẻ có thể khóa trang này hoặc chặn một tài khoản.');
put('<aside class="sheet" id="themeSheet" hidden>', `<aside class="sheet" id="installSheet" hidden>
  <i class="grabber"></i>
  <header><h2 class="with-sticker"><img src="img/nd/tenlua.webp" alt="">Thêm vào màn hình chính</h2></header>
  <ol class="install-steps" id="installSteps"></ol>
  <button type="button" class="soft wide" id="installCopy" hidden>Sao chép link</button><button type="button" class="primary" id="installDone">Đã hiểu</button>
</aside>
<aside class="sheet" id="themeSheet" hidden>`);
write('index.html', html);

/* ---------- Số bản ---------- */
const { build } = JSON.parse(text('version.json'));
const { notes } = JSON.parse(readFileSync(join(root, 'update.json'), 'utf8'));
const files = list(dist);
const digest = createHash('sha256');
for (const path of files) digest.update(path).update(readFileSync(join(dist, path)));
const hash = digest.digest('hex').slice(0, 12);
write('js/native.js', text('js/native.js').replace('__HASH__', hash).replace('__BUILD__', build));
const later = /^(booth|admin|icons)\/|^mini\/[a-z]+\.webp$|mediabunny|^(sw\.js|version\.json|web\.json)$|^img\/(login|kc\.)|OFL|LICENSE/; // tải khi cần, khỏi tốn mạng lúc mở lần đầu
const core = ['/', ...files.filter(path => path !== 'index.html' && !later.test(path)).map(path => `/${path}`)];
write('sw.js', text('sw.js').replace('__HASH__', hash).replace('__CORE__', JSON.stringify(core)));
const size = core.slice(1).reduce((sum, path) => sum + statSync(join(dist, path)).size, 0);
write('web.json', JSON.stringify({ build, hash, notes, size }));
write('_headers', `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=(), usb=()
  Cache-Control: no-cache
/admin/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
  Cache-Control: no-store
  X-Robots-Tag: noindex
`);
console.log(`Bản web ${build} (${hash}): ${files.length} file, lưu sẵn ${(size / 1048576).toFixed(1)} MB.`);
