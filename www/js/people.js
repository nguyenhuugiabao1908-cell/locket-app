// Tên và ảnh đại diện của mọi người, dùng chung cho tin nhắn và bài của bạn bè. Chỉ nằm trong bộ nhớ.
import { el } from './ui.js';

let env = null;             // { locket, friends(), me(), waiting() }
let run = 0;                // đổi khi đăng xuất, để bỏ kết quả cũ
let strangers = new Map();  // người không có trong danh sách bạn bè: uid -> { uid, name, avatar }
const watchers = new Set();

export const initPeople = handlers => { env = handlers; };
/** Gọi watcher mỗi khi có tên hoặc ảnh mới. */
export const watchPeople = watcher => watchers.add(watcher);
export const peopleChanged = () => { for (const watcher of watchers) watcher(); };
export function resetPeople() { run++; strangers = new Map(); }
/** Phần cần dùng trong hồ sơ Locket trả về. */
export const profileOf = data => ({ name: [data.first_name, data.last_name].filter(Boolean).join(' ') || null, first: data.first_name || '', username: typeof data.username === 'string' ? data.username : '', picture: data.profile_picture_url || '' });

/** Lấy tên và ảnh từ danh sách bạn bè; người lạ thì hỏi Locket một lần. */
export function person(uid) {
  if (uid === env.locket.session?.uid) return { uid, name: env.me().name || 'Bạn', first: env.me().first, avatar: env.me().avatar };
  const friend = env.friends().find(f => f.uid === uid);
  if (friend?.name || (friend && !friend.loaded)) return friend;
  if (env.waiting()) return { uid, name: null, avatar: null }; // danh sách bạn bè đang tải, khỏi hỏi riêng từng người
  if (!strangers.has(uid)) {
    const entry = { uid, name: null, avatar: null };
    strangers.set(uid, entry);
    const mine = run, changed = () => { if (mine === run) peopleChanged(); };
    env.locket.userData(uid).then(async data => {
      Object.assign(entry, profileOf(data));
      entry.name ||= 'Bạn Locket';
      changed();
      entry.avatar = await env.locket.image(data.profile_picture_url);
      changed();
    }).catch(() => { entry.name = 'Bạn Locket'; changed(); });
  }
  return strangers.get(uid);
}

export function face(who, className = 'face') {
  const node = el('span', { className });
  if (who.avatar) node.append(el('img', { src: who.avatar, alt: '' }));
  else node.textContent = (who.name || '?').slice(0, 1).toUpperCase();
  return node;
}
