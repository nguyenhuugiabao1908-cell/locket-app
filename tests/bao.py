"""Báo chụp chung ra màn hình khóa: máy chủ gửi đúng người, đúng cách khóa (server), giao diện và service worker trên web (web), lời giải thích trong app (app)."""
import base64, json, time, urllib.parse
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from bai import OFFLINE
from chung import UP, URL, ask, photo, token
b64=lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode(); un=lambda t: base64.urlsafe_b64decode(t+'='*(-len(t)%4)); APPLE='https://web.push.apple.com'
raw=lambda key: key.public_key().public_bytes(serialization.Encoding.X962,serialization.PublicFormat.UncompressedPoint)
class Phone:
    """Một chiếc máy đã bật thông báo: có cặp khóa riêng, mở được tin gửi cho nó."""
    def __init__(self,name,host=APPLE): self.path=f'/{name}-{time.time_ns()}'; self.endpoint=host+self.path; self.key=ec.generate_private_key(ec.SECP256R1()); self.auth=bytes(range(16))
    def card(self,**more): return {'endpoint':self.endpoint,'p256dh':b64(raw(self.key)),'auth':b64(self.auth),**more}
    def open(self,body):
        salt,rs,n=body[:16],int.from_bytes(body[16:20],'big'),body[20]; theirs=body[21:21+n]; box=body[21+n:]; make=lambda salt,ikm,info,size: HKDF(hashes.SHA256(),size,salt,info).derive(ikm)
        root=make(self.auth,self.key.exchange(ec.ECDH(),ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),theirs)),b'WebPush: info\0'+raw(self.key)+theirs,32)
        text=AESGCM(make(salt,root,b'Content-Encoding: aes128gcm\0',16)).decrypt(make(salt,root,b'Content-Encoding: nonce\0',12),box,None); assert rs==4096 and text[-1]==2; return json.loads(text[:-1])
    def got(self): return [x for x in json.loads(ask('GET','/_log',base=UP)[2]) if x['path']==self.path]
def flags(**data): ask('POST','/_flags',body=json.dumps(data).encode(),base=UP)
def bell(act,who,data=None,**headers): r=ask('POST','/api/push/'+act,who,json.dumps(data or {}).encode(),{'Content-Type':'application/json',**headers}); return r[0],json.loads(r[2] or b'{}')
def settle(phone,n,limit=5):
    """Chờ máy chủ gửi xong phía sau, trả về các tin máy này nhận được."""
    end=time.time()+limit
    while len(phone.got())<n and time.time()<end: time.sleep(.1)
    time.sleep(.25); return phone.got()
invite=lambda who,guest: json.loads(ask('POST',f'/api/duo?guest={guest}&layout=a&style=tim',who,photo())[2])['room']['id']

def server(check):
    me,friend,other=token('uid-me'),token('uid-1'),token('uid-2'); A,B=Phone('a'),Phone('b','https://fcm.googleapis.com')
    # chỉ nhận từ chính trang, đúng phiên, đúng nơi phát thông báo
    key=bell('key',me); check(key[0]==200 and len(un(key[1]['key']))==65 and bell('key',friend)[1]==key[1],'báo tin: khóa công khai của trang cố định, ai hỏi cũng như nhau')
    door=[bell('key',None)[0],bell('on',token('uid-me','chuky'),A.card())[0],bell('key',me,Origin='https://trang-la.example',**{'Sec-Fetch-Site':'cross-site'})[0],bell('key',me,Origin='capacitor://localhost',**{'Sec-Fetch-Site':'cross-site'})[0],ask('GET','/api/push/key',me)[0]]; check(door==[401,401,403,403,404],f'báo tin: phiên giả, trang lạ đều bị từ chối {door}')
    bad=[{},A.card(endpoint='http://web.push.apple.com/x'),A.card(endpoint='https://web.push.apple.com.xau.example/x'),A.card(endpoint='https://web.push.apple.com:8443/x'),A.card(endpoint='https://a@web.push.apple.com/x'),A.card(endpoint='https://169.254.169.254/x'),A.card(endpoint=APPLE+'/'+'x'*1000),A.card(p256dh='abc'),A.card(p256dh=b64(b'\x02'+bytes(64))),A.card(auth='abc')]; got=[bell('on',me,x)[0] for x in bad]; check(got==[400]*len(bad),f'báo tin: địa chỉ lạ hay khóa hỏng thì không nhận {got}')
    # được mời thì mọi máy đã bật đều có tin; tin chỉ máy đó mở được, bên trong không có tên hay ảnh
    check(bell('on',me,A.card())[0]==bell('on',me,B.card())[0]==200,'báo tin: bật được trên hai máy'); room=invite(friend,'uid-me'); a,b=settle(A,1),settle(B,1); check(len(a)==len(b)==1,'báo tin: có người mời thì cả hai máy nhận được'); h=a[0]['headers']; body=base64.b64decode(a[0]['raw']); news=A.open(body)
    check(news=={'kind':'moi','id':room,'uid':'uid-1'} and B.open(base64.b64decode(b[0]['raw']))==news and room.encode() not in body,f'báo tin: nội dung được khóa, máy nhận mở ra đúng {news}'); check(h['content-encoding']=='aes128gcm' and h['ttl']=='86400' and h['urgency']=='high' and h['topic']==room and len(room)<=32,'báo tin: đủ các đầu mục Apple và Google đòi')
    t,k=[x.split('=',1)[1] for x in h['authorization'].removeprefix('vapid ').split(', ')]; head,claims,mark=t.split('.'); s=un(mark); c=json.loads(un(claims)); ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),un(k)).verify(utils.encode_dss_signature(int.from_bytes(s[:32],'big'),int.from_bytes(s[32:],'big')),f'{head}.{claims}'.encode(),ec.ECDSA(hashes.SHA256()))
    check(k==key[1]['key'] and c['aud']==APPLE and c['sub'].startswith('http') and 0<c['exp']-time.time()<=86400 and json.loads(un(head))['alg']=='ES256','báo tin: chữ ký của trang hợp lệ, đúng nơi nhận, hạn dưới 24 giờ')
    try: B.open(body); leak=True
    except Exception: leak=False
    check(not leak,'báo tin: máy khác cầm gói tin cũng không mở được')
    # chụp xong thì người mời có tin; từ chối, nhận lời thì không làm phiền
    F=Phone('f'); bell('on',friend,F.card()); ask('POST',f'/api/duo/{room}/accept',me); check(len(settle(F,1,1))==0,'báo tin: mới nhận lời thì chưa báo'); ask('POST',f'/api/duo/{room}/shot',me,photo((90,160,240))); f=settle(F,1); check(len(f)==1 and F.open(base64.b64decode(f[0]['raw']))=={'kind':'xong','id':room,'uid':'uid-me'} and len(A.got())==1,'báo tin: chụp xong thì người mời nhận được, mình không tự nhận tin của mình')
    for who in (me,friend): ask('POST',f'/api/duo/{room}/seen',who)
    # gửi thử, tắt, máy đã gỡ trang
    check(bell('try',me,A.card())[0]==200 and A.open(base64.b64decode(settle(A,2)[1]['raw']))=={'kind':'thu'} and len(B.got())==1,'báo tin: gửi thử chỉ tới đúng máy đang bấm'); r=bell('try',other,A.card()); check(r[0]==502 and len(settle(A,3,.6))==2,'báo tin: người khác không gửi thử vào máy mình được')
    bell('off',friend,{'endpoint':A.endpoint}); room=invite(friend,'uid-me'); check(len(settle(A,3))==3,'báo tin: người khác không tắt hộ được'); ask('POST',f'/api/duo/{room}/drop',friend); bell('off',me,{'endpoint':A.endpoint}); room=invite(friend,'uid-me'); check(len(settle(B,3))==3 and len(settle(A,4,.6))==3,'báo tin: tắt máy nào thì chỉ máy đó thôi nhận'); ask('POST',f'/api/duo/{room}/drop',friend)
    flags(push={B.path:410}); room=invite(friend,'uid-me'); settle(B,4); ask('POST',f'/api/duo/{room}/drop',friend); flags(push={}); room=invite(friend,'uid-me'); check(len(settle(B,5,1))==4,'báo tin: máy đã gỡ trang thì bỏ khỏi danh sách'); ask('POST',f'/api/duo/{room}/drop',friend)
    # một máy đổi chủ; mỗi tài khoản tối đa 5 máy
    bell('on',me,A.card()); bell('on',other,A.card()); room=invite(friend,'uid-me'); check(len(settle(A,4,.8))==3,'báo tin: máy đã đăng nhập tài khoản khác thì không nhận tin của tài khoản cũ'); ask('POST',f'/api/duo/{room}/drop',friend); bell('off',other,{'endpoint':A.endpoint})
    P=[Phone(f'p{i}') for i in range(6)]
    for p in P: bell('on',me,p.card()); time.sleep(.01)
    room=invite(friend,'uid-me'); settle(P[5],1); n=[len(p.got()) for p in P]; check(n==[0,1,1,1,1,1],f'báo tin: tối đa 5 máy, máy cũ nhất nhường chỗ {n}')
    # nơi phát thông báo chậm hay hỏng thì lời mời vẫn đi ngay
    flags(slowPush=3000,push={P[1].path:500}); ask('POST',f'/api/duo/{room}/drop',friend); t=time.time(); room=invite(friend,'uid-me'); check(time.time()-t<1.5,f'báo tin: nơi phát thông báo chậm thì lời mời vẫn đi ngay ({time.time()-t:.1f} giây)'); time.sleep(3.2); flags(slowPush=0,push={}); ask('POST',f'/api/duo/{room}/drop',friend)
    # tài khoản bị chặn
    r=ask('POST','/api/admin/login',body=json.dumps({'password':'quan-tri-thu'}).encode(),headers={'Content-Type':'application/json'}); jar={'Cookie':r[1]['set-cookie'].split(';')[0],'Content-Type':'application/json'}; admin=lambda act,data: json.loads(ask('POST','/api/admin/'+act,body=json.dumps(data).encode(),headers=jar)[2])
    was=len(P[5].got()); view=admin('block',{'uid':'uid-me'}); room=json.loads(ask('POST','/api/duo?guest=uid-me&layout=a&style=tim',friend,photo())[2])['room']['id']; check(len(settle(P[5],was+1,.8))==was and bell('key',me)[0]==403,'báo tin: tài khoản bị chặn thì không nhận tin nữa'); admin('unblock',{'id':view['blocked'][0]['id']}); ask('POST',f'/api/duo/{room}/drop',friend); check('phones' not in json.dumps(view) and 'web.push' not in json.dumps(view),'báo tin: trang quản trị không thấy địa chỉ máy của ai')
    for p in P: bell('off',me,{'endpoint':p.endpoint})
    bell('off',friend,{'endpoint':F.endpoint})

# Chrome chạy thử không có đường tới nơi phát thông báo thật, nên thay phần đăng ký bằng địa chỉ giả có khóa thật; phần nhận tin và hiện thông báo vẫn là service worker thật.
FAKE='''(()=>{ if(!('PushManager' in window))return; const KEY='thu.push',b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),un=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)).buffer;
 const wrap=d=>({endpoint:d.endpoint,options:{applicationServerKey:un(d.server)},getKey:n=>un(d[n]),unsubscribe:async()=>{localStorage.removeItem(KEY);return true}});
 PushManager.prototype.getSubscription=async()=>{const d=JSON.parse(localStorage.getItem(KEY)||'null');return d&&wrap(d)};
 PushManager.prototype.subscribe=async function(o){const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const d={endpoint:'https://web.push.apple.com/trinh-duyet-'+Date.now(),p256dh:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),auth:b64(new Uint8Array(16)),server:b64(o.applicationServerKey),shown:o.userVisibleOnly};localStorage.setItem(KEY,JSON.stringify(d));return wrap(d)}})()'''
async def web(b,opt,check,errors):
    """Trên web: bật từ Menu, tin tới thì hiện thông báo có tên bạn, chạm vào là mở đúng lời mời; tắt, đăng xuất, iPhone chưa thêm vào màn hình chính."""
    server(check); log=lambda: json.loads(ask('GET','/_log',base=UP)[2]); friend=token('uid-1')
    b=await b.browser_type.launch(channel='chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',*OFFLINE]) # bản Chrome rút gọn không có thông báo, nên mở bản đầy đủ (vẫn chạy ngầm)
    async def device(script=FAKE,allow=True,size=(393,852)):
        c=await b.new_context(**{**opt,'viewport':{'width':size[0],'height':size[1]}},permissions=['camera','microphone',*(['notifications'] if allow else [])]); await c.add_init_script(script); p=await c.new_page(); p.set_default_timeout(20000); p.on('pageerror',lambda e:errors.append('báo tin '+str(e))); p.on('console',lambda x: x.type in('error','warning') and 'Failed to load resource' not in x.text and 'willReadFrequently' not in x.text and errors.append('báo tin '+x.text))
        await p.goto(URL); await p.wait_for_selector('#login:not([hidden])'); await p.fill('#email','baonguyen@example.com'); await p.fill('#password','dung-mat-khau'); await p.click('#loginButton'); await p.wait_for_selector('#home:not([hidden])'); return c,p
    title=lambda p,t: p.wait_for_function('t=>!document.getElementById("modal").hidden&&document.getElementById("modalTitle").textContent.includes(t)',arg=t,timeout=40000); press=lambda p,t: p.click(f'#modalActions button:has-text("{t}")'); label=lambda p: p.text_content('#bellLabel')
    async def shot(p,n): await p.wait_for_timeout(450); await p.screenshot(path=f'/tmp/shot-{n}.png')
    async def menu(p): await p.click('#menuOpen'); await p.wait_for_function('()=>document.getElementById("bellLabel").textContent'); await p.evaluate('document.getElementById("bellRow").scrollIntoView({block:"center"})')
    c,p=await device(); await menu(p); check(await label(p)=='Đang tắt','báo tin: Menu có dòng bật, mặc định tắt'); await shot(p,'bao-menu'); await p.click('#bellRow'); await title(p,'Báo chụp chung ra màn hình khóa?'); await shot(p,'bao-hoi'); check('Máy chủ giữ địa chỉ' in await p.text_content('#modalNote') and not [x for x in log() if 'trinh-duyet' in x['path']],'báo tin: nói rõ máy chủ giữ gì trước khi bật')
    await press(p,'Bật thông báo'); await p.wait_for_function('()=>document.getElementById("toast").textContent.includes("Đã bật")&&document.getElementById("modal").hidden'); await p.wait_for_timeout(400); sent=[x for x in log() if 'trinh-duyet' in x['path']]; d=json.loads(await p.evaluate('localStorage.getItem("thu.push")')); check(len(sent)==1 and sent[0]['path']==urllib.parse.urlparse(d['endpoint']).path and d['shown'] is True and await label(p)=='Đang bật','báo tin: bật xong có ngay một tin thử')
    await p.wait_for_timeout(1800); names=await p.evaluate('''new Promise(r=>{const o=indexedDB.open('bao',1);o.onsuccess=()=>{const g=o.result.transaction('bao').objectStore('bao').get('ten');g.onsuccess=()=>{o.result.close();r(g.result?.list)}}})'''); check(names=={'uid-0':'Bạn 0','uid-1':'Bạn 1','uid-2':'Bạn 2'},f'báo tin: tên bạn bè cất trên máy để gọi trong thông báo {names}')
    # tin tới: thông báo có tên bạn, trang đang mở cập nhật ngay
    cdp=await c.new_cdp_session(p); found={}; cdp.on('ServiceWorker.workerRegistrationUpdated',lambda e:[found.update(id=r['registrationId']) for r in e['registrations'] if not r['isDeleted']]); await cdp.send('ServiceWorker.enable'); await p.wait_for_timeout(300)
    async def deliver(news): await cdp.send('ServiceWorker.deliverPushMessage',{'origin':URL,'registrationId':found['id'],'data':news if isinstance(news,str) else json.dumps(news)}); await p.wait_for_timeout(500)
    notes=lambda: p.evaluate('navigator.serviceWorker.getRegistration().then(async r=>(await r.getNotifications()).map(n=>[n.title,n.body,n.tag,n.icon]))')
    await deliver({'kind':'thu'}); check((await notes())[-1][0]=='Đã bật báo chụp chung 💌','báo tin: tin thử hiện thành thông báo'); room=invite(friend,'uid-me'); t=time.time(); await deliver({'kind':'moi','id':room,'uid':'uid-1'}); n=[x for x in await notes() if x[2]==room]; check(n and n[0][0]=='Bạn 1 mời bạn chụp chung 📸' and 'icons/192' in n[0][3],f'báo tin: thông báo gọi đúng tên người mời {n}'); await title(p,'Bạn 1 mời bạn chụp chung'); check(time.time()-t<6,f'báo tin: trang đang mở thì hiện lời mời sau {time.time()-t:.1f} giây, khỏi chờ lượt hỏi kế tiếp'); await press(p,'Để sau'); await p.wait_for_timeout(5200); check(await p.locator('#modal').is_hidden(),'báo tin: đã xem rồi thì không tự bật lên lần nữa')
    # chạm vào thông báo
    worker=c.service_workers[0]; tap=lambda tag: worker.evaluate('async tag=>{const [n]=(await registration.getNotifications()).filter(n=>n.tag===tag);self.dispatchEvent(new NotificationEvent("notificationclick",{notification:n}))}',tag)
    await tap(room); await title(p,'Bạn 1 mời bạn chụp chung'); check(not [x for x in await notes() if x[2]==room],'báo tin: chạm vào thông báo là mở đúng lời mời, thông báo tự biến mất'); await press(p,'Để sau')
    await p.set_input_files('#imageInput','/tmp/wide.jpg'); await p.wait_for_selector('#editor:not([hidden])'); await deliver({'kind':'moi','id':room,'uid':'uid-1'}); await tap(room); await p.wait_for_timeout(700); check(await p.locator('#editor').is_visible() and await p.locator('#modal').is_hidden() and 'Xong việc này' in await p.text_content('#toast'),'báo tin: đang soạn bài thì chỉ nhắc, không giật sang chỗ khác'); await p.click('#editorClose')
    await deliver({'kind':'xong','id':'x'*22,'uid':'uid-la'}); await deliver('không phải JSON'); x=[n[0] for n in await notes()]; check('Bạn ấy chụp xong rồi! 💖' in x and 'Khoảnh Khắc' in x,f'báo tin: người lạ hay tin hỏng vẫn hiện thông báo tử tế {x}')
    # màn chờ không còn nhắc bật; tắt rồi thì nhắc
    ask('POST',f'/api/duo/{room}/drop',friend); await p.reload(); await p.wait_for_selector('#home:not([hidden])'); await p.wait_for_function('()=>document.getElementById("bellLabel").textContent==="Đang bật"'); check(await notes()==[],'báo tin: mở app ra thì thông báo cũ được dọn, bật rồi thì lần sau vẫn bật'); await p.click('#boothOpen'); await p.click('#duoOpen'); await p.wait_for_function('()=>document.getElementById("duo").dataset.step==="start"'); check(await p.locator('#duoBell').is_hidden(),'báo tin: đang bật thì màn Chụp chung không nhắc nữa'); await p.click('#duoClose'); await p.click('#boothClose')
    await menu(p); await p.click('#bellRow'); await title(p,'Đang báo ra màn hình khóa'); await shot(p,'bao-dangbat'); await press(p,'Tắt'); await p.wait_for_function('()=>document.getElementById("bellLabel").textContent==="Đang tắt"'); n=len([x for x in log() if 'trinh-duyet' in x['path']]); room=invite(friend,'uid-me'); time.sleep(.6); check(len([x for x in log() if 'trinh-duyet' in x['path']])==n and await p.evaluate('localStorage.getItem("thu.push")') is None,'báo tin: tắt thì máy chủ quên địa chỉ, không gửi nữa'); ask('POST',f'/api/duo/{room}/drop',friend)
    await p.click('#boothOpen'); await p.click('#duoOpen'); await p.wait_for_selector('#duoBell:not([hidden])'); await p.evaluate('document.getElementById("duoBell").scrollIntoView({block:"center"})'); await shot(p,'bao-chungbatdau'); await p.click('#duoBell'); await title(p,'Báo chụp chung ra màn hình khóa?'); await press(p,'Bật thông báo'); await p.wait_for_function('()=>document.getElementById("bellLabel").textContent==="Đang bật"&&document.getElementById("modal").hidden'); await p.click('#duoClose'); await p.click('#boothClose')
    # đăng xuất
    d=json.loads(await p.evaluate('localStorage.getItem("thu.push")')); await p.click('#menuOpen'); await p.click('[data-menu=logout]'); await press(p,'Đăng xuất'); await p.wait_for_selector('#login:not([hidden])'); room=invite(friend,'uid-me'); time.sleep(.6); hit=[x for x in log() if x['path']==urllib.parse.urlparse(d['endpoint']).path]; check(len(hit)==1 and await p.evaluate('localStorage.getItem("thu.push")') is None,'báo tin: đăng xuất thì máy này thôi nhận tin'); ask('POST',f'/api/duo/{room}/drop',friend); await c.close()
    # iPhone chưa thêm vào màn hình chính; đã thêm mà iOS cũ; máy đang chặn
    none='delete window.PushManager;delete window.Notification;'; c,p=await device(none); await menu(p); check(await label(p)=='Chưa bật','báo tin: Safari thường thì nói chưa bật'); await p.click('#bellRow'); await title(p,'Thêm vào màn hình chính trước nhé'); await shot(p,'bao-themtruoc'); await press(p,'Xem cách thêm'); await p.wait_for_selector('#installSheet:not([hidden])'); check('Thêm vào MH chính' in await p.text_content('#installSteps'),'báo tin: chỉ luôn cách thêm vào màn hình chính'); await c.close()
    c,p=await device(none+'Object.defineProperty(Navigator.prototype,"standalone",{get:()=>true});'); await menu(p); await p.click('#bellRow'); await title(p,'Cần iOS 16.4 trở lên'); check(True,'báo tin: iOS cũ thì nói rõ cần bản nào'); await c.close()
    c,p=await device(FAKE+';Object.defineProperty(Notification,"permission",{get:()=>"denied"});'); await menu(p); check(await label(p)=='Đang bị chặn','báo tin: máy đang chặn thì ghi rõ'); await p.click('#bellRow'); await title(p,'Máy đang chặn thông báo'); check('Cài đặt của iPhone' in await p.text_content('#modalText'),'báo tin: chỉ chỗ mở lại quyền thông báo'); await shot(p,'bao-chan'); await b.close()

async def app(page,m,shot,check,wait_title,press):
    """App cài bằng chứng chỉ riêng không nhận được thông báo: chỉ sang bản web."""
    await page.click('#menuOpen'); await page.evaluate('document.getElementById("bellRow").scrollIntoView({block:"center"})'); check(await page.text_content('#bellLabel')=='Bản web','app: dòng báo chụp chung ghi rõ là của bản web'); await shot('bao-app'); await page.click('#bellRow'); await wait_title('Chỉ có trên bản web'); await shot('bao-app-hoi'); check('không nhận được thông báo của Apple' in await page.text_content('#modalText') and 'baobao5' in await page.text_content('#modalNote'),'app: nói rõ vì sao và đưa link bản web'); await press('Đóng')

if __name__=='__main__': server(lambda c,t:print(('PASS ' if c else 'FAIL ')+t,flush=True))
