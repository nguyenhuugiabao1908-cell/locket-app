// Native giả + máy chủ Locket giả để chạy thử trên máy tính (không gọi ra ngoài).
(() => {
  const log = [], temps = {}, writers = {}, shared = [];
  let counter = 0;
  const flags = JSON.parse(sessionStorage.getItem('mockFlags') || '{}');
  window.__mock = { log, temps, writers, shared, flags };
  const json = (data, status = 200, headers = {}) => ({ status, headers, data: JSON.stringify(data) });
  const png = color => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 96, 96); x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 40, 18, 0, 7); x.fill(); x.fillRect(22, 66, 52, 30); return c.toDataURL('image/png').split(',')[1]; };
  const names = ['Sơn Đức', 'Bẻoooo', 'Trường', 'Nguyệt Anh', 'Thảooo', 'Vannei', 'Lâm', 'Ỏoo', 'huy le', 'lic C', 'Cu Moi'];
  /* Kết bạn: bạn bè là uid-0…uid-10; người lạ có tên riêng dưới đây, mã mời của họ là 'M' + 27 chữ số + đuôi. */
  const outsiders = { 'uid-20': ['Minh', 'Anh', 'minhanh.05'], 'uid-21': ['Tuấn Kiệt', '', 'kiet_2k'], 'uid-22': ['Thảo My', '', ''], 'uid-23': ['Một cái tên rất là dài để xem có bị tràn ra ngoài không nhỉ', '', 'ten_dai_that_la_dai_luon_do_nha'], 'uid-30': ['Gia Hân', '', 'giahan'] };
  const bonds = window.__mock.bonds = { friends: names.map((n, i) => 'uid-' + i), incoming: [], outgoing: [], calls: [] };
  const inviteFor = uid => 'M' + (uid === 'uid-me' ? '9' : uid.split('-')[1]).padStart(27, uid === 'uid-me' ? '9' : '0') + 'abcXYZ', uidOf = token => { const code = /^M(\d{27})/.exec(token)?.[1]; return !code ? '' : /^9+$/.test(code) ? 'uid-me' : 'uid-' + Number(code); };
  const uidNamed = name => (name === 'baonguyen' ? 'uid-me' : /^ban\.\d+$/.test(name) ? 'uid-' + name.slice(4) : Object.keys(outsiders).find(id => outsiders[id][2] && outsiders[id][2] === name));
  window.__mock.names = names;
  window.__mock.tokenOf = name => (uidNamed(name) ? inviteFor(uidNamed(name)) : null);
  function bondCall(what, d) {
    bonds.calls.push([what, d.user_uid ?? d.invite_token, d.direction ?? '']);
    const failure = flags.bondFails?.[what]; // số: mã lỗi; 'lo': trả lời bình thường mà không làm gì
    if (typeof failure === 'number') return json({ error: { message: 'Unauthenticated', status: 'UNAUTHENTICATED' } }, failure);
    if (what === 'fetchUserForInviteToken') { const uid = uidOf(d.invite_token); return uid && !failure ? json({ result: { data: { user: { uid } }, status: 200 } }) : json({ result: { errors: ['gone'], status: 404 } }); }
    if (failure === 'lo') return json({ result: { data: {} } });
    const cut = side => { bonds[side] = bonds[side].filter(row => row.uid !== d.user_uid); };
    if (what === 'acceptFriendRequest') { cut('incoming'); bonds.friends.push(d.user_uid); return json({ result: { data: { user_uid: d.user_uid } } }); }
    if (what === 'deleteFriendRequest') { cut(d.direction); return json({ result: {} }); }
    if (what === 'removeFriend') { bonds.friends = bonds.friends.filter(uid => uid !== d.user_uid); return json({ result: { data: null } }); }
    bonds.outgoing.unshift({ uid: d.user_uid, at: past(0) }); // sendFriendRequest
    return json({ result: { data: {}, status: 200 } });
  }
  const wrap = v => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v }
    : Array.isArray(v) ? { arrayValue: { values: v.map(wrap) } } : typeof v === 'object' ? { mapValue: { fields: fieldsOf(v) } } : /^\d{4}-\d\d-\d\dT/.test(v) ? { timestampValue: v } : { stringValue: v };
  const fieldsOf = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, wrap(v)]));
  const past = minutes => new Date(Date.now() - minutes * 60000).toISOString();
  const say = (id, sender, body, minutes, extra = {}) => ({ id, sender, body, created_at: past(minutes), client_token: 'T' + id, reactions: [], ...extra });
  const chats = window.__mock.chats = {
    c1: { peer: 'uid-3', unread: 2, seen: past(30), messages: [
      ...Array.from({ length: 45 }, (_, i) => say('old' + i, i % 3 ? 'uid-3' : 'uid-me', 'Tin cũ số ' + i, 5000 - i)),
      say('m1', 'uid-3', 'Hôm nay đi đâu chơi thế?', 42), say('m2', 'uid-me', 'Đi cà phê với nhóm nè, quán mới mở gần hồ ấy', 40, { reactions: [{ sender: 'uid-3', emoji: '😍', created_at: past(39) }] }),
      say('m3', 'uid-me', '☕🥰', 39), say('m4', 'uid-3', '\u200b', 6, { reply_moment: 'mo1', thumbnail_url: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/m1?alt=media' }), say('m5', 'uid-3', 'Ảnh xinh quá trời luôn, lần sau rủ mình với nhé!', 5)] },
    c2: { peer: 'uid-0', unread: 0, seen: past(1400), messages: [say('n1', 'uid-me', 'Mai gửi mình file nha', 1500)] },
  };
  /* Kho "history" của Locket: bài của bạn bè và của mình, mới nhất ở đầu. */
  const store = (uid, name, kind = 'img') => `https://firebasestorage.googleapis.com/v0/b/locket-${kind}/o/users%2F${uid}%2Fmoments%2F${name}?alt=media&token=t`;
  const overlay = (type, text, more = {}) => [{ overlay_type: 'caption', overlay_id: 'caption:' + type, alt_text: 'ALT ' + text, data: { type, text, text_color: '#FFFFFFE6', max_lines: 4, background: { material_blur: 'regular', colors: [] }, ...more } }];
  const colors = (...list) => ({ background: { material_blur: 'regular', colors: list } });
  const post = (id, user, minutes, more = {}) => ({ id, canonical_uid: id, user, date: past(minutes), thumbnail_url: store(user, id + '.webp'), md5: 'x', sent_to_all: true, sent_to_self_only: false, overlays: [], ...more });
  const feed = window.__mock.feed = [
    post('p0', 'uid-3', 4, { overlays: overlay('standard', 'Cà phê sáng với mấy bà bạn', { icon: { type: 'emoji', data: '🌸' }, ...colors('#FF9A9E', '#F6416C') }) }),
    post('p1', 'uid-0', 26, { video_url: store('uid-0', 'p1.mp4', 'video') }),
    post('p2', 'uid-5', 125, { overlays: overlay('music', 'Bó Hoa Buổi Sáng - Nhóm Thử Nghiệm', { icon: { type: 'image', data: 'https://is1.mzstatic.com/a.jpg' }, payload: { song_title: 'Bó Hoa Buổi Sáng', artist: 'Nhóm Thử Nghiệm' } }) }),
    post('p3', 'uid-1', 190, { overlays: overlay('time', '10:24', { icon: { type: 'sf_symbol', data: 'clock.fill' } }) }),
    post('p4', 'uid-me', 240, { sent_to_all: false, sent_to_self_only: true, overlays: overlay('standard', 'Chỉ mình mình xem', { ...colors('#4776E6', '#8E54E9') }) }),
    post('p5', 'uid-8', 300, { overlays: overlay('weather', '31°C', { icon: { type: 'sf_symbol', data: 'cloud.sun.fill' }, ...colors('#56CCF2', '#2F80ED') }) }),
    post('p6', 'uid-3', 1500, { overlays: overlay('review', '', { payload: { rating: 4, comment: 'Bún chả ngon xỉu' } }) }),
    post('p7', 'uid-2', 1560, { caption: 'Caption kiểu cũ' }),
    post('p8', 'uid-77', 1700),
    post('p9', 'uid-6', 1810, { overlays: overlay('standard', 'Cuối tuần này cả nhà mình cùng nhau đi chơi thật xa rồi chụp thật nhiều ảnh gửi cho mọi người xem nhé, nhớ mang áo ấm', { icon: { type: 'emoji', data: '🧣' }, text_color: '#3B2A12E6', ...colors('#FFE29F', '#FFA99F') }) }),
    ...Array.from({ length: 58 }, (_, i) => post('q' + i, ['uid-3', 'uid-0', 'uid-me', 'uid-5', 'uid-1', 'uid-8', 'uid-2'][i % 7], 3000 + i * 2100, i % 9 === 4 ? { video_url: store('uid-0', 'q' + i + '.mp4', 'video') } : i % 4 ? {} : { overlays: overlay('standard', 'Bài số ' + i, { icon: { type: 'emoji', data: '✨' } }) })),
  ];
  const broken = { id: 'hong', canonical_uid: 'hong', user: 'uid-3', date: past(200) }; // thiếu ảnh: phải bị bỏ qua
  window.__mock.viewed = [];
  const dayCode = date => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const docOf = ({ id, ...row }) => ({ name: 'projects/locket-4252a/databases/locket/documents/history/uid-me/entries/' + id, fields: fieldsOf(row), createTime: row.date });
  function history(url, o) {
    if (flags.feedEmpty) return json(url.pathname.endsWith(':runQuery') ? [{ readTime: past(0) }] : {});
    if (!url.pathname.startsWith('/v1/projects/locket-4252a/databases/locket/documents/history/uid-me')) return json({ error: { code: 403 } }, 403);
    const rows = [...feed.slice(0, 3), broken, ...feed.slice(3)];
    if (url.pathname.endsWith(':runQuery')) {
      if (flags.feedQuery) return json([{ error: { code: flags.feedQuery, status: 'FAILED_PRECONDITION' } }], flags.feedQuery);
      const q = JSON.parse(o.body).structuredQuery, who = q.where?.fieldFilter.value.stringValue;
      if (q.from[0].collectionId !== 'entries' || q.orderBy[0].field.fieldPath !== 'date' || q.orderBy[0].direction !== 'DESCENDING') return json([{ error: { code: 400 } }], 400);
      const list = rows.filter(r => !who || (r.user === who && !flags.feedFilterMiss)), after = q.startAt && list.findIndex(r => docOf(r).name === q.startAt.values[1].referenceValue && r.date === q.startAt.values[0].timestampValue) + 1;
      return json(list.slice(after || 0, (after || 0) + q.limit).map(r => ({ document: docOf(r), readTime: past(0) })));
    }
    if (flags.feedList) return json({ error: { code: flags.feedList } }, flags.feedList);
    const at = Number(url.searchParams.get('pageToken') || 0), size = Number(url.searchParams.get('pageSize'));
    return json({ documents: rows.slice(at, at + size).map(docOf), ...(at + size < rows.length && { nextPageToken: String(at + size) }) });
  }
  window.__testNative = {
    async request(o) {
      const url = new URL(o.url);
      log.push({ url: o.url, method: o.method, headers: o.headers, body: o.body, bodySize: o.bodyBase64 ? atob(o.bodyBase64).length : null, bodyHead: o.bodyBase64 ? atob(o.bodyBase64).slice(0, 16) : null, fileId: o.fileId });
      if (o.bodyBase64) window.__mock.upload = o.bodyBase64; // ảnh vừa tải lên, để so với thứ đang thấy
      if (flags.offline) throw new Error('offline');
      if (url.pathname.endsWith(':signInWithPassword')) {
        const b = JSON.parse(o.body);
        if (b.password !== 'dung-mat-khau') return json({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400);
        return json({ localId: 'uid-me', email: b.email, idToken: 'ID1', refreshToken: 'R1', expiresIn: flags.shortToken ? '1' : '3600' });
      }
      if (url.hostname === 'securetoken.googleapis.com') return flags.refreshFails ? json({ error: {} }, 400) : json({ id_token: 'ID2', refresh_token: 'R2', expires_in: '3600' });
      if (url.pathname.endsWith(':lookup')) return json({ users: [{ email: 'nguyen.thu@example.com', photoUrl: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/me?alt=media' }] });
      if (url.pathname.endsWith('/fetchUserV2')) {
        const uid = JSON.parse(o.body).data.user_uid;
        if (outsiders[uid]) { const [first_name, last_name, username] = outsiders[uid]; return json({ result: { data: { uid, first_name, last_name, username, profile_picture_url: uid === 'uid-21' ? null : 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/x' + uid + '?alt=media' }, status: 200 } }); }
        const i = Number(uid.split('-')[1]);
        return json({ result: { data: uid === 'uid-me' ? { uid, first_name: 'Bảo', last_name: '', username: 'baonguyen' } : { uid, first_name: names[i], ...(i % 4 !== 3 && { username: 'ban.' + i }), profile_picture_url: i % 3 ? 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/f' + i + '?alt=media' : null }, status: 200 } });
      }
      if (/^\/(acceptFriendRequest|deleteFriendRequest|removeFriend|sendFriendRequest|fetchUserForInviteToken)$/.test(url.pathname)) { await new Promise(r => setTimeout(r, flags.slowBond || 0)); return bondCall(url.pathname.slice(1), JSON.parse(o.body).data); }
      if (url.hostname === 'locket.cam') { const name = decodeURIComponent(url.pathname.slice(1)), uid = !flags.pageFails && uidNamed(name); if (flags.slowPage === name) await new Promise(r => setTimeout(r, 900)); return { status: flags.pageFails || (uid ? 200 : 404), headers: {}, data: uid ? `<a href="https://x.onelink.me/a?link=https%3A%2F%2Flocket.camera%2Finvites%2F${inviteFor(uid)}%3Ftype%3DUsernameLink">Add</a>` : 'Not found' }; }
      if (url.pathname.includes('/documents/history/')) { await new Promise(r => setTimeout(r, flags.slowFeed || 0)); return history(url, o); }
      if (url.pathname === '/getLatestMomentV2') return flags.feedLatest ? json({ error: { message: 'x' } }, flags.feedLatest) : json({ result: { status: 200, ...(JSON.parse(o.body).data.fetch_streak && { streak: { count: flags.streak ?? 12, last_updated_yyyymmdd: flags.streakDay || dayCode(new Date()) } }), missed_moments_count: 3, data: (flags.feedEmpty ? [] : feed.slice(0, 8)).map(({ date, ...r }) => ({ ...r, date: { _seconds: Math.floor(Date.parse(date) / 1000), _nanoseconds: 0 } })) } });
      if (url.pathname === '/getMomentViews') {
        if (flags.viewsFails) return json({ error: { message: 'x' } }, flags.viewsFails);
        const id = JSON.parse(o.body).data.moment_uid;
        return json({ result: { status: 200, data: { moment_views: id === 'q9' ? [] : [['uid-3', 200], ['uid-0', 90], ['uid-5', 30], ['uid-me', 1], ['uid-77', 12]].map(([user, m]) => ({ user, viewed_at: { _seconds: Math.floor(Date.now() / 1000) - m * 60, _nanoseconds: 0 } })) } } });
      }
      if (url.pathname === '/deleteMomentV2') {
        await new Promise(r => setTimeout(r, flags.slowErase || 0));
        const d = JSON.parse(o.body).data;
        if (flags.eraseFails || (flags.eraseOld && !d.canonical_uid)) return json({ error: { message: 'x' } }, flags.eraseFails || 400);
        const at = feed.findIndex(p => p.id === d.moment_uid);
        if (at >= 0 && !flags.eraseLazy) feed.splice(at, 1);
        return json({ result: { status: 200, data: [d.moment_uid] } });
      }
      if (url.pathname === '/reactToMoment') {
        await new Promise(r => setTimeout(r, flags.slowReact || 0));
        const d = JSON.parse(o.body).data;
        (window.__mock.reacts ||= []).push([d.moment_uid, d.reaction, d.intensity?.value ?? '-', d.from_memory]);
        if (flags.reactFails || (flags.reactNoPower && d.intensity)) return json({ error: { message: 'x' } }, flags.reactFails || 400);
        return json({ result: { status: 200, errors: [], data: {} } });
      }
      if (url.pathname === '/markMomentAsViewed' && flags.viewedFails) return json({ error: {} }, flags.viewedFails);
      if (url.pathname === '/markMomentAsViewed') { window.__mock.viewed.push(JSON.parse(o.body).data.moment_uid); return json({ result: { status: 200, data: {} } }); }
      if (url.hostname === 'firestore.googleapis.com') {
        const parts = url.pathname.split('/documents/')[1].split('/');
        if (parts[0] === 'moments' && parts[2] === 'reactions') return flags.marksFail ? json({ error: {} }, flags.marksFail) : json({ documents: parts[1] === 'q9' ? [] : [['uid-0', '😍', 700], ['uid-5', '🔥', 0], ['uid-9', '💛', 300]].map(([user, string, intensity], i) => ({ name: 'x/reactions/' + i, fields: fieldsOf({ user, string, intensity }), createTime: past(20 + i) })) });
        const side = /^(incoming|outgoing)_friend_requests$/.exec(parts[2])?.[1];
        if (side) {
          if (flags.asksFail || (flags.sentFails && side === 'outgoing')) return json({ error: { code: flags.asksFail || flags.sentFails } }, flags.asksFail || flags.sentFails);
          const at = Number(url.searchParams.get('pageToken') || 0), size = Number(url.searchParams.get('pageSize')), rows = bonds[side];
          return json({ ...(rows.length && { documents: rows.slice(at, at + size).map(row => ({ name: `x/users/uid-me/${parts[2]}/${row.uid}`, createTime: row.at, fields: fieldsOf({ requesting_user: side === 'incoming' ? row.uid : 'uid-me', requested_user: side === 'incoming' ? 'uid-me' : row.uid, created_at: row.at, share_history_eligible: true }) })) }), ...(at + size < rows.length && { nextPageToken: String(at + size) }) });
        }
        if (/^conversations$/.test(parts[0]) && parts[1].endsWith(':runAggregationQuery')) return flags.tallyFails ? json({ error: {} }, flags.tallyFails) : json([{ result: { aggregateFields: { n: { integerValue: String(chats[parts[1].split(':')[0]].messages.length + (flags.tallyMore || 0)) } } }, readTime: past(0) }]);
        if (parts[2] === 'conversations') return json({ documents: Object.entries(chats).filter(([, c]) => c.messages.length).map(([id, c]) => { const last = c.messages.at(-1); return { name: 'x/conversations/' + id, fields: fieldsOf({ members: ['uid-me', c.peer], unread_count: c.unread, is_read: !c.unread, other_last_read_at: c.seen, latest_message: { body: last.body, sender: last.sender, created_at: last.created_at } }) }; }) });
        if (parts[0] === 'conversations' && parts[2] === 'messages') {
          const mask = url.searchParams.getAll('mask.fieldPaths');
          if (mask.length && flags.slowWalk) await new Promise(r => setTimeout(r, flags.slowWalk));
          if (mask.length && flags.walkFails) return json({ error: {} }, flags.walkFails);
          if (flags.noOrder && url.searchParams.has('orderBy')) return json({ error: { code: 403 } }, 403);
          const all = [...chats[parts[1]].messages].reverse(), from = Number(url.searchParams.get('pageToken') || 0), size = Number(url.searchParams.get('pageSize'));
          return json({ documents: all.slice(from, from + size).map(({ id, ...m }) => ({ name: 'x/messages/' + id, fields: fieldsOf(mask.length ? Object.fromEntries(mask.map(k => [k, m[k]])) : m) })), ...(from + size < all.length && { nextPageToken: String(from + size) }) });
        }
      }
      if (url.hostname === 'api.locketcamera.com' && /ChatMessage|markAsRead/.test(url.pathname)) {
        const d = JSON.parse(o.body).data, what = url.pathname.slice(1);
        if (what === 'sendChatMessageV2') {
          if (flags.chatFails) throw new Error('offline');
          let id = Object.keys(chats).find(k => chats[k].peer === d.receiver_uid);
          if (!id) { id = 'c' + (Object.keys(chats).length + 1); chats[id] = { peer: d.receiver_uid, unread: 0, seen: null, messages: [] }; }
          if (!chats[id].messages.some(m => m.client_token === d.client_token)) chats[id].messages.push({ id: 's' + (++counter), sender: 'uid-me', body: d.msg, created_at: new Date().toISOString(), client_token: d.client_token, reactions: [], ...(d.moment_uid && { reply_moment: d.moment_uid, thumbnail_url: 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/m9?alt=media' }) });
          return json({ result: { status: 200, data: { conversation_uid: id } } });
        }
        const c = chats[d.conversation_uid || d.conversation_id];
        if (what === 'markAsRead') c.unread = 0;
        if (what === 'deleteChatMessage') c.messages = c.messages.filter(m => m.id !== d.message_uid);
        if (what === 'sendChatMessageReaction') c.messages.find(m => m.id === d.message_id).reactions = [{ sender: 'uid-me', emoji: d.emoji }];
        if (what === 'removeChatMessageReaction') c.messages.find(m => m.id === d.message_id).reactions = [];
        return json({ result: { status: 200, data: {} } });
      }
      if (url.hostname === 'firestore.googleapis.com') return json({ documents: bonds.friends.map((uid, i) => ({ name: 'x/friends/' + uid, createTime: past(bonds.since?.[uid] ?? 1440 * (40 + i * 61)) })) });
      if (url.hostname === 'firebasestorage.googleapis.com') {
        if (o.method === 'GET') await new Promise(r => setTimeout(r, flags.slowFile || 0));
        if (o.method === 'GET' && flags.fileGone) return { status: 404, headers: {}, data: '' };
        if (o.method === 'GET' && url.pathname.includes('locket-video')) return { status: 200, headers: { 'Content-Type': 'video/mp4' }, data: btoa('\0\0\0\x18ftypmp42' + 'x'.repeat(5000)) };
        if (o.method === 'GET') return { status: 200, headers: { 'Content-Type': 'image/png' }, data: png('#8b5cc4') };
        if (url.searchParams.get('uploadType') && !url.searchParams.get('upload_id')) {
          if (flags.uploadFails) return json({}, 403);
          return { status: 200, headers: { 'X-Goog-Upload-URL': url.origin + url.pathname + '?uploadType=resumable&upload_id=' + (++counter) }, data: '' };
        }
        return json({ downloadTokens: 'TOKEN' + counter, md5Hash: btoa('0123456789abcdef') });
      }
      if (url.pathname.endsWith('/postMomentV2')) {
        await new Promise(r => setTimeout(r, flags.slowPost || 0));
        if (flags.postLands) feed.unshift(post('moi' + log.length, 'uid-me', 0, { thumbnail_url: JSON.parse(o.body).data.thumbnail_url }));
        if (flags.postFailTimes) { flags.postFailTimes--; return json({ error: { message: 'x' } }, 502); }
        if (flags.postRejects) return json({ error: { message: 'x' } }, flags.postRejects);
        if (flags.postNoId) return json({ result: { data: {} } });
        return json({ result: { data: { canonical_uid: 'moment-1', ...(flags.postEveryone && { sent_to_all: true }) }, status: 200 } });
      }
      return json({}, 404);
    },
    async secureGet({ key }) { return { value: localStorage.getItem('kc.' + key) }; },
    async secureSet({ key, value }) { localStorage.setItem('kc.' + key, value); },
    async secureRemove({ key }) { localStorage.removeItem('kc.' + key); },
    async tempCreate({ ext }) { const id = 't' + (++counter) + '.' + ext; temps[id] = 0; return { id }; },
    async tempAppend({ id, data }) { temps[id] += atob(data).length; window.__mock.film = { id, parts: [...(window.__mock.film?.id === id ? window.__mock.film.parts : []), data] }; }, // giữ lại tệp vừa đưa sang, để xem video gửi đi
    async tempRemove({ id }) { delete temps[id]; delete writers[id]; },
    async cropVideo(args) {
      window.__mock.crop = args;
      const id = 'v' + (++counter), size = flags.cropOver && args.maxBytes > 6291455 ? 6.5e6 : 12345; temps[id] = size; (window.__mock.crops ||= []).push(args.maxBytes);
      return { id, size, thumbnail: (() => { const c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').fillRect(0, 0, 320, 320); return c.toDataURL('image/jpeg').split(',')[1]; })() };
    },
    async writerStart(a) { const id = 'w' + (++counter); writers[id] = { ...a, frames: 0, sample: {} }; return { id }; },
    async writerFrame({ id, data }) { const w = writers[id]; await new Promise(r => setTimeout(r, flags.slowFrame || 0)); if ([0, 45, 149].includes(w.frames) || w.frames % 60 === 30) w.sample[w.frames] = data; w.frames++; },
    async writerFinish({ id }) { window.__mock.lastWriter = writers[id]; return { id, size: flags.bigMotion ? 7e6 : 900000 }; },
    async widgetSave({ data }) { if (flags.widgetFails) throw new Error('Keychain'); (window.__mock.widget ||= []).push(JSON.parse(data)); return { shared: 'K' }; },
    async widgetInfo() { const opened = flags.opened; delete flags.opened; return { placed: flags.placed || [], opened: Boolean(opened) }; },
    async widgetClear() { window.__mock.widgetCleared = (window.__mock.widgetCleared || 0) + 1; return {}; },
    async updateReady() { window.__mock.ready = (window.__mock.ready || 0) + 1; return { build: 1 }; },
    async updateCheck() { if (flags.updateOffline) throw new Error('Máy chủ cập nhật báo lỗi'); return { current: 1, latest: flags.latest || 1, notes: 'Sửa lỗi nhỏ', size: 250000, needsApp: Boolean(flags.needsApp) }; },
    async updateApply() { window.__mock.applied = true; return { build: flags.latest }; },
    async share(a) { if (flags.shareBlocked) { flags.shareBlocked--; return { completed: false, blocked: true }; } const bytes = atob(a.data); window.__mock.file = { filename: a.filename, data: a.data }; shared.push({ filename: a.filename, size: bytes.length, head: [...bytes.slice(0, 12)].map(c => c.charCodeAt(0)) }); return { completed: !flags.shareCancelled }; },
  };
})();
