// iPhone hỏi lại camera, micrô mỗi lần mở web. Trang không tắt được câu hỏi đó, chỉ người dùng tắt được trong Cài đặt của Safari.
// Lúc bảng hỏi đang hiện thì có một bong bóng ngay phía trên chỉ chỗ tắt; đã cho phép sẵn thì máy mở thẳng và không có gì hiện ra.
import { apple } from './native.js';
import { el, stickerImage, wait } from './ui.js';

const agent = navigator.userAgent;
const pending = new Set(); // những câu hỏi đang chờ trả lời
let bubble = null;

/** 'granted': máy mở thẳng, không hỏi;  'prompt': sắp hỏi;  '': iOS cũ không cho biết. */
const stateOf = async name => { try { return (await navigator.permissions.query({ name })).state; } catch (_) { return ''; } };

/** Tên các mục phải đúng như máy đang ghi: theo ngôn ngữ của máy, và từ iOS 18 Safari mới nằm trong mục Ứng dụng. */
function draw() {
  const [path, rows, yes] = /^vi/i.test(navigator.language) ? [['Cài đặt', 'Ứng dụng', 'Safari'], ['Camera', 'Micrô'], 'Cho phép'] : [['Settings', 'Apps', 'Safari'], ['Camera', 'Microphone'], 'Allow'];
  if (Number(/ OS (\d+)_/.exec(agent)?.[1] || /Version\/(\d+)/.exec(agent)?.[1]) < 18) path.splice(1, 1);
  // Chỉ Safari và web mở từ màn hình chính mới theo cài đặt này; Chrome, Zalo… thì không.
  const safari = navigator.standalone === true || /Version\/[\d.]+( Mobile\/\w+)? Safari\/[\d.]+$/.test(agent);
  const node = el('div', { id: 'permit', role: 'status', hidden: true },
    el('p', { className: 'permit-top' }, stickerImage('mayanh'), 'Muốn dòng này không hiện lên mỗi khi vào web?'),
    el('p', { className: 'permit-way' }, ...(safari ? ['Vào'] : [el('span', {}, 'Mở web bằng ', el('b', { textContent: 'Safari' }), ', rồi vào')]), ...path.map(textContent => el('b', { textContent }))),
    el('ul', {}, ...rows.map(row => el('li', {}, row, el('b', { innerHTML: '<svg><use href="#i-check"/></svg>' }, yes)))));
  node.insertAdjacentHTML('beforeend', '<svg class="permit-tail" viewBox="0 0 46 20" aria-hidden="true"><path d="M0 0h46v2C35 2 30 8 26 16.5c-1.5 3-4.5 3-6 0C16 8 11 2 0 2z"/></svg>');
  document.body.append(node);
  return node;
}

function show(turn) {
  bubble ||= draw();
  pending.add(turn);
  bubble.classList.remove('gone');
  bubble.hidden = false;
}
async function hide(turn) {
  if (!pending.delete(turn) || pending.size) return;
  bubble.classList.add('gone');
  await wait(180);
  if (!pending.size) bubble.hidden = true;
}

async function watch(name, request) {
  const turn = {};
  let asking = true;
  const answered = () => { asking = false; hide(turn); };
  request.then(answered, answered);
  let state = await stateOf(name);
  if (state && state !== 'prompt') return;
  await wait(state ? 350 : 1400); // chờ bảng hỏi hiện xong; máy không cho biết thì camera mở lâu vậy mới coi là đang hỏi
  if (asking) show(turn);
  // Bấm Cho phép xong, camera còn khởi động một lúc nữa mới trả lời trang; hỏi lại trạng thái để cất bong bóng cùng lúc với bảng hỏi.
  while (asking && state === 'prompt') { await wait(200); state = await stateOf(name); }
  if (state === 'granted') hide(turn);
}

// Gắn vào khuôn chung chứ không gắn vào navigator.mediaDevices: Safari dọn bộ nhớ là tạo lại đối tượng đó và mất hết những gì đã gắn thêm.
const shape = navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices);
if (apple && shape?.getUserMedia) {
  const ask = shape.getUserMedia;
  shape.getUserMedia = function getUserMedia(want) {
    const request = ask.call(this, want);
    watch(want.video ? 'camera' : 'microphone', request);
    return request;
  };
}
