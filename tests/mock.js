// Native giả + máy chủ Locket giả để chạy thử trên máy tính (không gọi ra ngoài).
(() => {
  const log = [], temps = {}, writers = {}, shared = [];
  let counter = 0;
  const flags = JSON.parse(sessionStorage.getItem('mockFlags') || '{}');
  window.__mock = { log, temps, writers, shared, flags };
  const json = (data, status = 200, headers = {}) => ({ status, headers, data: JSON.stringify(data) });
  const png = color => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 96, 96); x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 40, 18, 0, 7); x.fill(); x.fillRect(22, 66, 52, 30); return c.toDataURL('image/png').split(',')[1]; };
  const names = ['Sơn Đức', 'Bẻoooo', 'Trường', 'Nguyệt Anh', 'Thảooo', 'Vannei', 'Lâm', 'Ỏoo', 'huy le', 'lic C', 'Cu Moi'];
  const posted = window.__mock.posted = [], deleted = window.__mock.deleted = [];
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
  window.__testNative = {
    async request(o) {
      const url = new URL(o.url);
      log.push({ url: o.url, method: o.method, headers: o.headers, body: o.body, bodySize: o.bodyBase64 ? atob(o.bodyBase64).length : null, bodyHead: o.bodyBase64 ? atob(o.bodyBase64).slice(0, 16) : null, fileId: o.fileId });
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
        const i = Number(uid.split('-')[1]);
        return json({ result: { data: uid === 'uid-me' ? { uid, first_name: 'Bảo', last_name: '' } : { uid, first_name: names[i], profile_picture_url: i % 3 ? 'https://firebasestorage.googleapis.com/v0/b/locket-img/o/f' + i + '?alt=media' : null }, status: 200 } });
      }
      if (url.hostname === 'firestore.googleapis.com' && url.pathname.includes('/databases/locket/')) return json({ documents: [...posted].reverse().map(p => ({ name: 'x/entries/e' + p.id, fields: fieldsOf({ canonical_uid: p.id, sent_to_all: flags.forceAll || p.sent_to_all, sent_to_self_only: p.sent_to_self_only }) })) });
      if (url.pathname === '/deleteMomentV2') { deleted.push(JSON.parse(o.body).data.moment_uid); return json({ result: { status: 200, data: {} } }); }
      if (url.hostname === 'firestore.googleapis.com') {
        const parts = url.pathname.split('/documents/')[1].split('/');
        if (parts[2] === 'conversations') return json({ documents: Object.entries(chats).map(([id, c]) => { const last = c.messages.at(-1); return { name: 'x/conversations/' + id, fields: fieldsOf({ members: ['uid-me', c.peer], unread_count: c.unread, is_read: !c.unread, other_last_read_at: c.seen, latest_message: { body: last.body, sender: last.sender, created_at: last.created_at } }) }; }) });
        if (parts[0] === 'conversations' && parts[2] === 'messages') {
          if (flags.noOrder && url.searchParams.has('orderBy')) return json({ error: { code: 403 } }, 403);
          const all = [...chats[parts[1]].messages].reverse(), from = Number(url.searchParams.get('pageToken') || 0), size = Number(url.searchParams.get('pageSize'));
          return json({ documents: all.slice(from, from + size).map(({ id, ...m }) => ({ name: 'x/messages/' + id, fields: fieldsOf(m) })), ...(from + size < all.length && { nextPageToken: String(from + size) }) });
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
      if (url.hostname === 'firestore.googleapis.com') return json({ documents: names.map((n, i) => ({ name: 'x/friends/uid-' + i })) });
      if (url.hostname === 'firebasestorage.googleapis.com') {
        if (o.method === 'GET') return { status: 200, headers: { 'Content-Type': 'image/png' }, data: png('#8b5cc4') };
        if (url.searchParams.get('uploadType') && !url.searchParams.get('upload_id')) {
          if (flags.uploadFails) return json({}, 403);
          return { status: 200, headers: { 'X-Goog-Upload-URL': url.origin + url.pathname + '?uploadType=resumable&upload_id=' + (++counter) }, data: '' };
        }
        return json({ downloadTokens: 'TOKEN' + counter });
      }
      if (url.pathname.endsWith('/postMomentV2')) {
        await new Promise(r => setTimeout(r, flags.slowPost || 0));
        if (flags.postRejects) return json({ error: { message: 'x' } }, flags.postRejects);
        if (flags.postNoId) return json({ result: { data: {} } });
        posted.push({ ...JSON.parse(o.body).data, id: 'moment-' + (posted.length + 1) });
        return json({ result: { data: { canonical_uid: 'moment-' + posted.length }, status: 200 } });
      }
      return json({}, 404);
    },
    async secureGet({ key }) { return { value: localStorage.getItem('kc.' + key) }; },
    async secureSet({ key, value }) { localStorage.setItem('kc.' + key, value); },
    async secureRemove({ key }) { localStorage.removeItem('kc.' + key); },
    async tempCreate({ ext }) { const id = 't' + (++counter) + '.' + ext; temps[id] = 0; return { id }; },
    async tempAppend({ id, data }) { temps[id] += atob(data).length; },
    async tempRemove({ id }) { delete temps[id]; delete writers[id]; },
    async cropVideo(args) {
      window.__mock.crop = args;
      const id = 'v' + (++counter); temps[id] = 12345;
      return { id, size: 12345, thumbnail: (() => { const c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').fillRect(0, 0, 320, 320); return c.toDataURL('image/jpeg').split(',')[1]; })() };
    },
    async writerStart(a) { const id = 'w' + (++counter); writers[id] = { ...a, frames: 0, sample: {} }; return { id }; },
    async writerFrame({ id, data }) { const w = writers[id]; if ([0, 45, 149].includes(w.frames)) w.sample[w.frames] = data; w.frames++; },
    async writerFinish({ id }) { window.__mock.lastWriter = writers[id]; return { id, size: flags.bigMotion ? 7e6 : 900000 }; },
    async updateReady() { window.__mock.ready = (window.__mock.ready || 0) + 1; return { build: 1 }; },
    async updateCheck() { if (flags.updateOffline) throw new Error('Máy chủ cập nhật báo lỗi'); return { current: 1, latest: flags.latest || 1, notes: 'Sửa lỗi nhỏ', size: 250000, needsApp: Boolean(flags.needsApp) }; },
    async updateApply() { window.__mock.applied = true; return { build: flags.latest }; },
    async share(a) { shared.push({ filename: a.filename, size: atob(a.data).length }); },
  };
})();
