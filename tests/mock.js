// Native giả + máy chủ Locket giả để chạy thử trên máy tính (không gọi ra ngoài).
(() => {
  const log = [], temps = {}, writers = {}, shared = [];
  let counter = 0;
  const flags = JSON.parse(sessionStorage.getItem('mockFlags') || '{}');
  window.__mock = { log, temps, writers, shared, flags };
  const json = (data, status = 200, headers = {}) => ({ status, headers, data: JSON.stringify(data) });
  const png = color => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 96, 96); x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 40, 18, 0, 7); x.fill(); x.fillRect(22, 66, 52, 30); return c.toDataURL('image/png').split(',')[1]; };
  const names = ['Sơn Đức', 'Bẻoooo', 'Trường', 'Nguyệt Anh', 'Thảooo', 'Vannei', 'Lâm', 'Ỏoo', 'huy le', 'lic C', 'Cu Moi'];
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
        return json({ result: { data: { canonical_uid: 'moment-1' }, status: 200 } });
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
