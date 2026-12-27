"""Chụp chung: máy chủ giữ ảnh tạm (server), giao diện trong app với máy chủ giả (app), hai người thật trên web (web)."""
import asyncio, base64, io, json, re, time, urllib.error, urllib.request
from urllib.parse import parse_qs, urlparse
from PIL import Image
URL='http://localhost:8787'; UP='http://127.0.0.1:9401'
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def ask(method,path,token=None,body=None,headers=None,base=URL):
    """(mã, đầu mục, thân)"""
    h={**({'Authorization':'Bearer '+token} if token else {}),**({'Content-Type':'image/jpeg'} if body is not None else {}),**(headers or {})}
    r=urllib.request.Request(base+path,data=body if body is not None else (b'' if method=='POST' else None),headers=h,method=method)
    try: a=opener.open(r); return a.status,a.headers,a.read()
    except urllib.error.HTTPError as e: return e.code,e.headers,e.read()
def token(uid,fake=''): return json.loads(ask('GET',f"/_token?uid={uid}{'&gia='+fake if fake else ''}",base=UP)[2])['token']
def photo(color=(240,120,160),size=(800,1400),quality=88,noise=False):
    im=Image.effect_noise(size,90).convert('RGB') if noise else Image.new('RGB',size,color); o=io.BytesIO(); im.save(o,'JPEG',quality=quality); return o.getvalue()
def server(check):
    me,friend,stranger=token('uid-me'),token('uid-1'),token('uid-9'); A,B=photo(),photo((90,160,240))
    room=lambda r: json.loads(r[2])['room']; names=lambda who: [(r['id'],r['state'],r['mine']) for r in json.loads(ask('GET','/api/duo',who)[2])['rooms']]
    # mời
    r=ask('POST','/api/duo?guest=uid-1&layout=a&style=tim',me,A); a=room(r); i=a['id']
    check(r[0]==200 and a['state']=='invited' and a['mine']=='host' and a['host']=='uid-me' and a['guest']=='uid-1' and len(i)==22 and 23.9<(a['until']-a['at'])/3600e3<=24,f'chụp chung: mời được, mã {len(i)} ký tự, giữ tối đa 24 giờ')
    check(names(friend)==[(i,'invited','guest')] and names(me)==[(i,'invited','host')] and names(stranger)==[],'chụp chung: chỉ hai người trong lời mời thấy lời mời')
    # người lạ và phiên đăng nhập giả
    way=[('GET',f'/api/duo/{i}'),('GET',f'/api/duo/{i}/shot/host'),('POST',f'/api/duo/{i}/accept'),('POST',f'/api/duo/{i}/seen'),('POST',f'/api/duo/{i}/drop')]
    got=[ask(m,p,stranger)[0] for m,p in way]+[ask('POST',f'/api/duo/{i}/shot',stranger,B)[0]]; none=json.loads(ask('GET',f'/api/duo/{i}/shot/host',stranger)[2]); miss=json.loads(ask('GET','/api/duo/'+'A'*22,stranger)[2])
    check(got==[404]*6 and none==miss,f'chụp chung: người lạ có đúng mã vẫn không lấy được gì, trả lời y như không tồn tại {got}')
    fake={k:(ask('GET','/api/duo',token('uid-1',k))[0],ask('GET',f'/api/duo/{i}/shot/host',token('uid-1',k))[0]) for k in ('chuky','duan','hethan','khoala','khongky','sua')}; bare=[ask('GET',f'/api/duo/{i}/shot/host',t)[0] for t in (None,'abc','a.b.c','a.b.c.d')]
    check(set(fake.values())=={(401,401)} and bare==[401]*4,f'chụp chung: phiên giả, hết hạn, của dự án khác, sửa tên, không ký đều bị từ chối {fake}')
    # trang web khác và app iPhone
    evil=ask('GET','/api/duo',me,headers={'Origin':'https://trang-la.example','Sec-Fetch-Site':'cross-site'}); app=ask('GET','/api/duo',me,headers={'Origin':'capacitor://localhost','Sec-Fetch-Site':'cross-site'}); pre=ask('OPTIONS','/api/duo',headers={'Origin':'capacitor://localhost','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}); web=ask('GET','/api/duo',me,headers={'Origin':URL,'Sec-Fetch-Site':'same-origin'}); bad=ask('GET','/api/duo',None,headers={'Origin':'capacitor://localhost'})
    check(evil[0]==403 and evil[1].get('access-control-allow-origin') is None and app[0]==200 and app[1]['access-control-allow-origin']=='capacitor://localhost' and pre[0]==204 and 'authorization' in pre[1]['access-control-allow-headers'] and web[0]==200 and web[1].get('access-control-allow-origin') is None and bad[0]==401 and bad[1]['access-control-allow-origin']=='capacitor://localhost','chụp chung: app iPhone gọi được, trang web lạ thì không')
    st=ask('GET','/api/status',headers={'Origin':'capacitor://localhost','Sec-Fetch-Site':'cross-site'})[0]; check(st==403,'chụp chung: phần khác của máy chủ vẫn chỉ nhận từ chính trang')
    # người được mời xem ảnh, nhận lời, gửi ảnh
    r=ask('GET',f'/api/duo/{i}/shot/host',friend); check(r[0]==200 and r[2]==A and r[1]['content-type']=='image/jpeg' and 'no-store' in r[1]['cache-control'],'chụp chung: người được mời xem được ảnh của người mời, đúng từng byte')
    check(ask('POST',f'/api/duo/{i}/accept',me)[0]==404 and ask('POST',f'/api/duo/{i}/shot',me,B)[0]==404,'chụp chung: người mời không tự nhận lời thay được')
    check(ask('GET',f'/api/duo/{i}/shot/guest',me)[0]==404 and ask('POST',f'/api/duo/{i}/seen',me)[0]==404,'chụp chung: chưa đủ hai ảnh thì chưa lấy, chưa xác nhận được')
    r=ask('POST',f'/api/duo/{i}/accept',friend); check(room(r)['state']=='accepted' and names(me)[0][1]=='accepted' and room(ask('POST',f'/api/duo/{i}/accept',friend))['state']=='accepted','chụp chung: nhận lời, bấm lại lần nữa không sao')
    junk=[ask('POST',f'/api/duo/{i}/shot',friend,b)[0] for b in (b'',b'GIF89a'+bytes(100),b'\xff\xd8'+bytes(100),photo(size=(3000,900)),photo(size=(40,900)))]; big=ask('POST',f'/api/duo/{i}/shot',friend,photo(size=(2200,2200),quality=97,noise=True))
    check(junk==[400]*5 and big[0]==413,f'chụp chung: tệp lạ, ảnh khổng lồ bị từ chối {junk} {big[0]}')
    r=ask('POST',f'/api/duo/{i}/shot',friend,B); check(room(r)['state']=='done' and names(me)==[(i,'done','host')] and ask('POST',f'/api/duo/{i}/shot',friend,A)[0]==404,'chụp chung: gửi ảnh xong thì đủ đôi, không đổi ảnh được nữa')
    check(ask('GET',f'/api/duo/{i}/shot/guest',me)[2]==B and ask('GET',f'/api/duo/{i}/shot/host',friend)[2]==A and ask('GET',f'/api/duo/{i}/shot/guest',stranger)[0]==404,'chụp chung: hai người nhận được ảnh của nhau, người lạ thì không')
    # xem xong thì xóa
    r=ask('POST',f'/api/duo/{i}/seen',friend); left=[ask('GET',f'/api/duo/{i}/shot/{s}',me)[0] for s in ('host','guest')]; one=names(friend)
    r2=ask('POST',f'/api/duo/{i}/seen',me); gone=[ask('GET',f'/api/duo/{i}/shot/{s}',w)[0] for s in ('host','guest') for w in (me,friend)]+[ask('GET',f'/api/duo/{i}',w)[0] for w in (me,friend)]
    check(r[0]==r2[0]==200 and left==[200,200] and one==[] and gone==[404]*6 and names(me)==[],f'chụp chung: một người xem thì ảnh còn, cả hai xem xong thì xóa ngay {gone}')
    # từ chối, hủy
    i=room(ask('POST','/api/duo?guest=uid-1&layout=b&style=no',me,A))['id']; r=ask('POST',f'/api/duo/{i}/drop',friend); check(room(r)['state']=='declined' and ask('GET',f'/api/duo/{i}/shot/host',me)[0]==404 and names(friend)==[] and names(me)==[(i,'declined','host')] and ask('POST',f'/api/duo/{i}/accept',friend)[0]==404,'chụp chung: từ chối thì xóa ảnh ngay, người mời được báo')
    ask('POST',f'/api/duo/{i}/drop',me); check(names(me)==[],'chụp chung: xem lời từ chối xong thì dọn')
    i=room(ask('POST','/api/duo?guest=uid-1&layout=b&style=no',me,A))['id']; ask('POST',f'/api/duo/{i}/accept',friend); ask('POST',f'/api/duo/{i}/drop',me); check(ask('POST',f'/api/duo/{i}/shot',friend,B)[0]==404 and names(friend)==[],'chụp chung: người mời hủy giữa chừng thì ảnh biến mất, bên kia gửi không được nữa')
    # mời lại, giới hạn
    i=room(ask('POST','/api/duo?guest=uid-1&layout=a&style=no',me,A))['id']; j=room(ask('POST','/api/duo?guest=uid-1&layout=a&style=tim',me,B))['id']; check(names(friend)==[(j,'invited','guest')] and i!=j,'chụp chung: mời lại cùng một người thì lời mời mới thay lời mời cũ')
    many=[ask('POST',f'/api/duo?guest=uid-x{n}&layout=a&style=tim',me,A)[0] for n in range(5)]; check(many==[200]*4+[409],f'chụp chung: tối đa 5 lời mời đang chờ {many}')
    wrong=[ask('POST',f'/api/duo?{q}',me,A)[0] for q in ('guest=uid-me&layout=a&style=tim','guest=uid-1&layout=c&style=tim','guest=&layout=a&style=tim','guest=uid-1&layout=a&style=<b>','guest=a/b&layout=a&style=tim')]; check(wrong==[400]*5,f'chụp chung: lời mời sai thì từ chối {wrong}')
    for row in json.loads(ask('GET','/api/duo',me)[2])['rooms']: ask('POST',f"/api/duo/{row['id']}/drop",me)
    check(names(me)==[],'chụp chung: dọn sạch')

# ---------- app ----------
SITE='https://baobao5.nguyenhuugiabao1908.workers.dev'
class Fake:
    """Máy chủ chụp chung giả, đủ cho giao diện của app. people: mã người mời khi bên kia mời mình."""
    def __init__(self): self.rooms={}; self.shots={}; self.calls=[]; self.down=False; self.lag=None; self.n=0
    def add(self,host,guest,photo_,layout='a',style='tim',paper=''):
        self.n+=1; i=f'Phong{self.n:017d}'; self.rooms[i]=dict(id=i,host=host,guest=guest,layout=layout,style=style,paper=paper,state='invited',at=int(time.time()*1000),host_seen=False,guest_seen=False); self.shots[i,'host']=photo_; return i
    def view(self,i,me='uid-me'):
        r=self.rooms.get(i)
        if not r or me not in (r['host'],r['guest']): return None
        mine='host' if r['host']==me else 'guest'; return {**{k:r[k] for k in ('id','host','guest','layout','style','paper','state','at')},'mine':mine,'until':r['at']+86400000,'seen':r[mine+'_seen']}
    def finish(self,i,photo_): self.shots[i,'guest']=photo_; self.rooms[i]['state']='done'
    def seen(self,i,me):
        r=self.rooms[i]; r[('host' if r['host']==me else 'guest')+'_seen']=True
        if r['host_seen'] and r['guest_seen']: self.erase(i)
    def erase(self,i): self.rooms.pop(i,None); [self.shots.pop((i,s),None) for s in ('host','guest')]
    async def serve(self,page):
        async def go(route):
            q=route.request; u=urlparse(q.url); parts=[x for x in u.path[len('/api/duo'):].split('/') if x]; body=q.post_data_buffer; self.calls.append((q.method,u.path,q.headers.get('authorization'),len(body or b'')))
            ok=lambda d,code=200: route.fulfill(status=code,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(d)); gone=lambda: ok({'error':'Lời mời này không còn nữa.'},404)
            if self.down: return await route.abort()
            if not parts:
                if q.method=='GET':
                    found=[v for v in (self.view(i) for i in list(self.rooms)) if v and not v['seen'] and not (v['state']=='declined' and v['mine']=='guest')]
                    if self.lag: lag,self.lag=self.lag,None; await lag.wait()  # câu trả lời đi đường rất lâu
                    return await ok({'rooms':found})
                a={k:v[0] for k,v in parse_qs(u.query,keep_blank_values=True).items()}; return await ok({'room':self.view(self.add('uid-me',a['guest'],body,a['layout'],a['style'],a.get('paper','')))})
            i,act,side=(parts+['',''])[:3]; v=self.view(i)
            if not v: return await gone()
            if act=='shot' and q.method=='GET': d=self.shots.get((i,side)); return await (route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'image/jpeg'},body=d) if d else gone())
            if act=='accept': self.rooms[i]['state']='accepted'
            if act=='shot': self.finish(i,body)
            if act=='seen': self.seen(i,'uid-me')
            if act=='drop':
                if v['mine']=='host': self.erase(i); return await ok({'room':{**v,'state':'cancelled'}})
                self.rooms[i]['state']='declined'; [self.shots.pop((i,s),None) for s in ('host','guest')]
            await ok({'room':self.view(i) or {**v,'seen':True}})
        await page.route(SITE+'/**',go)
STEP='document.getElementById("duo").hidden?"":document.getElementById("duo").dataset.step'
PIX='(([x,y])=>[...document.getElementById("duoCanvas").getContext("2d").getImageData(x,y,1,1).data])'
near=lambda a,b,d=26: all(abs(x-y)<=d for x,y in zip(a,b))
def tone(data,at): return Image.open(io.BytesIO(data)).convert('RGB').getpixel(at)

async def app(page,m,shot,check,wait_title,press):
    """Trong app: mời bạn, bạn mời mình, từ chối, mất mạng. Bắt đầu và kết thúc ở màn chụp."""
    kept=await m('JSON.stringify(__mock.chats)'); fake=Fake(); await fake.serve(page); RED,BLUE,GREEN=(214,70,96),(70,120,214),(70,180,110)
    for n,c in (('do',RED),('xanh',BLUE)): Image.new('RGB',(900,1500),c).save(f'/tmp/chung-{n}.jpg',quality=95)
    step=lambda want: page.wait_for_function(f'w=>({STEP})===w',arg=want,timeout=20000); toast=lambda t: page.wait_for_function('t=>!document.getElementById("toast").hidden&&document.getElementById("toast").textContent.includes(t)',arg=t,timeout=15000)
    nudge=lambda: m('document.dispatchEvent(new Event("visibilitychange")),0'); talks=lambda: m('__mock.log.filter(x=>/sendChatMessageV2/.test(x.url)).map(x=>JSON.parse(x.body).data)')
    saved=lambda: m("""new Promise(r=>{const o=indexedDB.open('chung',1);o.onupgradeneeded=()=>o.result.createObjectStore('chung',{keyPath:'id'});o.onsuccess=()=>{const q=o.result.transaction('chung').objectStore('chung').getAll();q.onsuccess=()=>{o.result.close();r(q.result.map(e=>({id:e.id,state:e.state,fresh:e.fresh,style:e.style,names:e.names,sizes:e.shots.map(s=>s&&s.byteLength),thumb:Boolean(e.thumb)})))}}})""")
    await page.wait_for_timeout(4500); check(fake.calls==[],'chụp chung: chưa dùng tới thì app không liên lạc máy chủ')
    # mời
    await page.click('#boothOpen'); await page.wait_for_selector('#duoOpen'); await page.wait_for_timeout(700); await shot('chung-the'); lag=fake.lag=asyncio.Event(); await page.click('#duoOpen'); await step('start'); await page.wait_for_timeout(900); await shot('chung-batdau')
    a=await m(PIX+'([280,150])'); check(await page.locator('#duoStyles button').count()==12 and await page.locator('#duoPapers button').count()==8 and a[0]>200,'chụp chung: 12 kiểu trang trí tên, 8 màu khung')
    await page.click('#duoLayouts [data-layout=b]'); await page.wait_for_timeout(200); await shot('chung-ngang'); await page.click('#duoLayouts [data-layout=a]'); await page.click('#duoStyles [data-style=noel]'); await page.locator('#duoPapers [data-paper=hong]').click(); await page.wait_for_timeout(300)
    check(near(await m(PIX+'([540,400])'),(255,225,234,255),6) and near(await m(PIX+'([15,1000])'),(255,225,234,255),6),'chụp chung: khung trơn một màu, đổi được màu')
    await page.click('#duoMain'); await step('camera'); await page.wait_for_function('()=>document.getElementById("duoVideo").videoWidth>0'); await page.wait_for_timeout(300); await shot('chung-camera')
    lens,seat=await m(PIX+'([280,460])'),await m(PIX+'([800,460])'); box=await m('(()=>{const a=document.getElementById("duoLens").getBoundingClientRect(),b=document.getElementById("duoStage").getBoundingClientRect();return [(a.left-b.left)/b.width*1080,(a.top-b.top)/b.height*1080,a.width/b.width*1080,a.height/b.height*1080]})()')
    check(lens[3]==0 and seat[3]==255 and near(box,(30,30,499,860),3),f'chụp chung: camera chạy đúng trong ô của mình {[round(v) for v in box]}')
    await page.click('#duoShutter'); await step('adjust'); check((await m(PIX+'([280,460])'))[3]==255,'chụp chung: bấm chụp là ảnh nằm vào ô'); await page.click('#duoSecond'); await step('camera')
    await page.set_input_files('#duoInput','/tmp/chung-do.jpg'); await step('adjust'); await page.wait_for_timeout(400); check(near(await m(PIX+'([280,460])'),(*RED,255)) and not near(await m(PIX+'([800,460])'),(*RED,255)),'chụp chung: chọn ảnh từ máy')
    await page.click('#duoLooks [data-look=dentrang]'); await page.wait_for_timeout(300); g=await m(PIX+'([280,460])'); check(max(g[:3])-min(g[:3])<8,f'chụp chung: bộ lọc lên màu ảnh của mình {g[:3]}'); await shot('chung-chinh'); await page.click('#duoLooks [data-look=""]')
    await page.click('#duoMain'); await page.wait_for_selector('#duoSheet:not([hidden])'); await page.fill('#duoSearch','thao'); check(await page.locator('#duoFriends .pick').count()==1,'chụp chung: tìm bạn không cần gõ dấu'); await page.fill('#duoSearch',''); await shot('chung-ban')
    await page.click('#duoFriends .pick:has-text("Nguyệt Anh")'); await wait_title('Mời Nguyệt Anh chụp chung?'); check('24 giờ' in await page.text_content('#modalNote') and not [c for c in fake.calls if c[0]=='POST'],'chụp chung: hỏi lại, nói rõ ảnh nằm tạm bao lâu, chưa gửi gì'); await shot('chung-hoi')
    n=len(await talks()); fake.down=True; await press('Gửi lời mời'); await wait_title('Chưa gửi được lời mời'); check(len(await talks())==n and await m(STEP)=='adjust','chụp chung: mất mạng thì báo, ảnh vẫn còn, chưa nhắn gì'); await press('Đóng'); fake.down=False
    await page.click('#duoMain'); await page.click('#duoFriends .pick:has-text("Nguyệt Anh")'); await press('Gửi lời mời'); await step('wait'); await page.wait_for_timeout(500); await shot('chung-cho')
    lag.set(); await page.wait_for_timeout(1500); check(fake.lag is None and await m(STEP)=='wait','chụp chung: câu trả lời cũ tới muộn không làm mất lời mời vừa gửi')
    i,room=next(iter(fake.rooms.items())); t=(await talks())[-1]; im=Image.open(io.BytesIO(fake.shots[i,'host'])); up=[c for c in fake.calls if c[0]=='POST'][-1]
    check(room['guest']=='uid-3' and room['layout']=='a' and room['style']=='noel' and room['paper']=='hong' and im.size==(798,1376) and near(im.getpixel((400,700)),RED) and up[2].startswith('Bearer ID') and up[3]<1.5e6 and not im.getexif(),f'chụp chung: gửi đúng phần ảnh trong ô {im.size}, {up[3]//1024} KB')
    check(t['receiver_uid']=='uid-3' and f'{SITE}/?moi={i}' in t['msg'],'chụp chung: nhắn Locket kèm link mời'); s=await saved(); check([(x['id'],x['state']) for x in s]==[(i,'wait')],'chụp chung: lời mời đang chờ được nhớ trong máy')
    # bên kia nhận lời, chụp xong
    fake.rooms[i]['state']='accepted'; await page.wait_for_function('()=>document.getElementById("duoSteps").textContent.includes("Nguyệt Anh đã nhận lời")',timeout=12000); check(await page.is_disabled('#duoTell'),'chụp chung: báo khi bạn đã nhận lời')
    fake.finish(i,photo(BLUE,(798,1376))); await step('done'); await page.wait_for_timeout(1300); await shot('chung-xong'); l,r=await m(PIX+'([280,460])'),await m(PIX+'([800,460])')
    check(near(l,(*RED,255)) and near(r,(*BLUE,255)) and await page.input_value('#duoNameB')=='Nguyệt Anh','chụp chung: ảnh hai người nằm đúng bên, đúng tên'); await page.wait_for_function('()=>true'); await page.wait_for_timeout(300); check(fake.rooms[i]['host_seen'],'chụp chung: xem xong thì báo máy chủ để xóa')
    fake.seen(i,'uid-3'); check(not fake.rooms and not fake.shots,'chụp chung: cả hai xem xong, máy chủ không còn gì')
    await page.click('#duoStyles [data-style=may]'); await page.fill('#duoNameA','Bảo iu ✨'); await page.wait_for_timeout(1000); s=(await saved())[0]; check(s['style']=='may' and s['names']==['Bảo iu ✨','Nguyệt Anh'] and not s['fresh'] and s['thumb'] and all(s['sizes']),'chụp chung: đổi kiểu, sửa tên thì nhớ luôn'); await m('document.activeElement.blur()'); await shot('chung-doi')
    k=await m('__mock.shared.length'); await page.click('#duoSecond'); await page.wait_for_function('k=>__mock.shared.length>k',arg=k); f=await m('[__mock.file.filename,__mock.file.data]'); im=Image.open(io.BytesIO(base64.b64decode(f[1]))); check(f[0]=='ChupChung_Baoiu_NguyetAnh.jpg' and im.size==(1080,1080) and near(im.getpixel((280,460)),RED) and near(im.getpixel((800,460)),BLUE),f'chụp chung: lưu về máy {f[0]} {im.size}')
    # đăng: caption để trống, bộ lọc chỉ đổi ảnh, đóng thì caption cũ trở lại
    await page.click('#duoMain'); await page.wait_for_selector('#editor:not([hidden])'); check(await page.input_value('#caption')=='' and await page.is_hidden('#pill') and 'tên hai bạn' in await page.get_attribute('#caption','placeholder'),'chụp chung: đăng thì để trống caption cho rõ tên'); await page.wait_for_timeout(400); await shot('chung-dang')
    E='(([x,y])=>[...document.getElementById("stageCanvas").getContext("2d").getImageData(x,y,1,1).data])'; before=await m(E+'([540,400])'); await page.click('[data-tab=photo]'); await page.click('#looks [data-look=dentrang]'); await page.wait_for_timeout(600); g=await m(E+'([280,460])'); check(max(g[:3])-min(g[:3])<8 and near(await m(E+'([540,400])'),before,3),'chụp chung: bộ lọc trong màn đăng chỉ đổi ảnh, khung giữ màu')
    await page.click('[data-tab=text]'); await page.fill('#caption','Xa mà gần'); check('đè lên tên' in await page.text_content('#fontHint'),'chụp chung: nhắc caption thường che tên'); await page.click('[data-tab=frame]'); await page.wait_for_timeout(300); await page.locator('#frames [data-frame=nolua]').click(); await page.wait_for_timeout(700); await shot('chung-khung')
    b=await m("""(()=>{const c=document.getElementById('pillCanvas'),d=c.getContext('2d').getImageData(0,0,1080,1080).data;let low=0;for(let y=1079;y>0&&!low;y--)for(let x=0;x<1080;x+=6)if(d[(y*1080+x)*4+3]>150){low=y;break}return low})()"""); check(780<b<893,f'chụp chung: khung caption tự nằm phía trên hai cái tên (mép dưới {b})')
    await page.click('#frames [data-frame=""]'); await page.click('#editorClose'); await page.wait_for_selector('#home:not([hidden])'); await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])'); check(await page.input_value('#caption')!='','chụp chung: bài sau có lại caption cũ'); await page.click('#editorClose'); await page.wait_for_selector('#home:not([hidden])')
    # bạn mời mình, app biết nhờ tin nhắn; người lạ mời thì không hiện
    await m('localStorage.removeItem("duo.used"),0'); la=fake.add('uid-77','uid-me',photo(GREEN,(798,1376))); i=fake.add('uid-3','uid-me',photo(BLUE,(1632,690)),'b','tet'); await page.wait_for_timeout(5000); check(await page.is_hidden('#duoNote') and await page.is_hidden('#modal'),'chụp chung: chưa có tin nhắn thì app vẫn chưa hỏi máy chủ')
    await m(f"""__mock.chats.c1.messages.push({{id:'moi1',sender:'uid-3',body:'📸 Chụp chung với mình nhé! {SITE}/?moi={i}',created_at:new Date().toISOString(),client_token:'M1',reactions:[]}}),0"""); await page.click('#chatsOpen'); await page.wait_for_function('()=>document.getElementById("chatList").textContent.includes("Lời mời chụp chung")'); await wait_title('Nguyệt Anh mời bạn chụp chung'); await page.wait_for_timeout(500); await shot('chung-duocmoi')
    check('Còn 23 giờ' in await page.text_content('#modalChip') and await page.locator('#modalActions button').count()==3,'chụp chung: thấy lời mời, có chấp nhận, từ chối, để sau'); await press('Để sau'); await page.click('.talk:has-text("Nguyệt Anh")'); await page.wait_for_selector('.invite-card'); await page.wait_for_timeout(400); await shot('chung-chat'); check(SITE not in await page.text_content('#chatRows'),'chụp chung: trong tin nhắn, link hiện thành tấm thiệp')
    await page.click('#chatBack'); await page.click('#chatsClose'); await page.wait_for_selector('#home:not([hidden])'); await page.wait_for_timeout(300); check('Nguyệt Anh mời bạn chụp chung' in await page.text_content('#duoNote') and await page.text_content('#duoBadge')=='1','chụp chung: để sau thì có dòng nhắc trên màn chụp, người lạ không được tính'); await shot('chung-nhac'); await page.wait_for_timeout(4500); check(await page.is_hidden('#modal'),'chụp chung: mỗi lời mời chỉ tự bật hộp thoại một lần')
    await page.click('#duoNote'); await wait_title('Nguyệt Anh mời bạn chụp chung'); await press('Chấp nhận'); await step('camera'); await page.wait_for_timeout(400); await shot('chung-camkhach'); check(near(await m(PIX+'([540,240])'),(*BLUE,255)) and (await m(PIX+'([540,770])'))[3]==0 and fake.rooms[i]['state']=='accepted','chụp chung: nhận lời thì thấy ảnh bạn ở trên, camera của mình ở ô dưới')
    await page.click('#duoClose'); await wait_title('Để chụp sau?'); await press('Để sau'); await page.wait_for_selector('#home:not([hidden])'); check('Chụp tiếp với Nguyệt Anh' in await page.text_content('#duoNote'),'chụp chung: bỏ dở thì được nhắc làm tiếp'); await page.click('#duoNote'); await step('camera')
    await page.set_input_files('#duoInput','/tmp/chung-do.jpg'); await step('adjust'); d=await page.evaluate('(()=>{const b=document.getElementById("duoCanvas").getBoundingClientRect();return [b.left+b.width/2,b.top+b.height*.7]})()'); await page.mouse.move(*d); await page.mouse.down(); await page.mouse.move(d[0],d[1]+60,steps=4); await page.mouse.up(); fake.down=True; await page.click('#duoMain'); await wait_title('Chưa gửi được ảnh'); await press('Đóng'); fake.down=False
    check('gửi cho Nguyệt Anh' in await page.text_content('#duoMain'),'chụp chung: mất mạng lúc gửi thì ảnh còn nguyên'); await page.click('#duoMain'); await step('done'); await page.wait_for_timeout(1300); await shot('chung-khachxong'); im=Image.open(io.BytesIO(fake.shots[i,'guest'])); check(im.size==(1632,690) and near(im.getpixel((800,300)),RED) and near(await m(PIX+'([540,240])'),(*BLUE,255)) and near(await m(PIX+'([540,770])'),(*RED,255)) and await page.input_value('#duoNameA')=='Nguyệt Anh' and fake.rooms[i]['guest_seen'],'chụp chung: gửi xong thì mình cũng có tấm ghép, tên bạn ở ảnh 1')
    await page.click('#duoClose'); await page.wait_for_selector('#home:not([hidden])'); await page.click('#boothOpen'); await page.click('#duoOpen'); await step('start'); await page.wait_for_timeout(500); check(await page.locator('#duoPastList button').count()==2,'chụp chung: hai tấm đã ghép nằm trong máy'); await m('document.getElementById("duoBody").scrollTop=9999,0'); await shot('chung-danhsach')
    await page.locator('#duoPastList button').nth(0).click(); await step('done'); await page.click('#duoTrash'); await wait_title('Xóa tấm này?'); await press('Xóa'); await step('start'); await page.wait_for_timeout(300); check(await page.locator('#duoPastList button').count()==1 and len(await saved())==1,'chụp chung: xóa tấm đã ghép khỏi máy'); await page.click('#duoClose'); await page.wait_for_selector('#booth:not([hidden])'); await page.click('#boothClose'); await page.wait_for_selector('#home:not([hidden])')
    # bạn từ chối; mình từ chối; bạn hủy giữa chừng; có ảnh lúc đang ở màn chụp
    i=fake.add('uid-me','uid-0',photo(RED)); fake.rooms[i]['state']='declined'; await nudge(); await wait_title('Sơn Đức chưa chụp chung được lần này'); await press('Đã hiểu'); await page.wait_for_timeout(300); check(i not in fake.rooms and await page.is_hidden('#duoNote'),'chụp chung: bạn từ chối thì báo một lần rồi dọn')
    i=fake.add('uid-5','uid-me',photo(BLUE)); await nudge(); await wait_title('Vannei mời bạn chụp chung'); await press('Từ chối'); await toast('Đã từ chối'); check(fake.rooms[i]['state']=='declined' and (i,'host') not in fake.shots and await page.is_hidden('#duoNote'),'chụp chung: từ chối thì ảnh bên kia bị xóa')
    i=fake.add('uid-5','uid-me',photo(BLUE)); await nudge(); await wait_title('Vannei mời bạn chụp chung'); await press('Chấp nhận'); await step('camera'); await page.set_input_files('#duoInput','/tmp/chung-do.jpg'); await step('adjust'); fake.erase(i); await page.click('#duoMain'); await wait_title('Lời mời không còn nữa'); k=await m('__mock.shared.length'); await press('Lưu ảnh của mình'); await page.wait_for_function('k=>__mock.shared.length>k',arg=k); check(True,'chụp chung: bạn hủy giữa chừng thì vẫn lưu được ảnh của mình'); await page.wait_for_selector('#home:not([hidden])')
    x=fake.add('uid-me','uid-7',photo(RED)); fake.rooms[x]['state']='done'  # tấm này tải hụt mãi
    i=fake.add('uid-me','uid-2',photo(RED,(798,1376))); fake.finish(i,photo(GREEN,(798,1376))); await nudge(); await wait_title('Trường chụp xong rồi! 💖'); await shot('chung-bao'); await press('Để sau'); check('Trường chụp xong rồi' in await page.text_content('#duoNote') and not fake.rooms[i]['host_seen'],'chụp chung: bạn chụp xong thì báo ngay ở màn chụp'); await page.click('#duoNote'); await step('done'); await page.wait_for_timeout(1200); check(fake.rooms[i]['host_seen'] and near(await m(PIX+'([800,460])'),(*GREEN,255)),'chụp chung: bấm dòng nhắc là mở tấm ghép')
    await page.click('#duoClose'); await page.wait_for_selector('#home:not([hidden])')
    # hủy lời mời
    i=fake.add('uid-me','uid-6',photo(RED,(798,1376))); await nudge(); await page.click('#boothOpen'); await page.click('#duoOpen'); await page.wait_for_selector('.duo-row:has-text("Lâm")'); await shot('chung-dangcho'); await page.click('.duo-row:has-text("Lâm")'); await step('wait'); await page.click('#duoSecond'); await wait_title('Hủy lời mời?'); await press('Hủy lời mời'); await step('start'); check(i not in fake.rooms,'chụp chung: hủy lời mời thì máy chủ xóa ảnh'); await page.click('#duoClose'); await page.click('#boothClose'); await page.wait_for_selector('#home:not([hidden])')
    fake.erase(la); fake.erase(x)
    # trả lại các cuộc trò chuyện như lúc đầu cho phần thử tin nhắn ở sau
    await page.evaluate('kept=>{const all=__mock.chats;for(const id of Object.keys(all))delete all[id];Object.assign(all,JSON.parse(kept))}',kept)
    await page.click('#chatsOpen'); await page.wait_for_selector('.talk.unread'); await page.click('#chatsClose'); await page.wait_for_selector('#home:not([hidden])'); check(await page.text_content('#chatBadge')=='1','chụp chung: xong thì các phần khác vẫn như cũ')

# ---------- web ----------
async def web(b,opt,check,errors):
    """Hai người, hai máy, máy chủ thật: mời, nhận lời, chụp, cả hai cùng có tấm ghép; rồi mở bằng link khi chưa đăng nhập."""
    server(check); log=lambda: json.loads(ask('GET','/_log',base=UP)[2]); first=len(log())
    async def device(size=(393,852)):
        c=await b.new_context(**{**opt,'viewport':{'width':size[0],'height':size[1]}},permissions=['camera','microphone']); p=await c.new_page(); p.set_default_timeout(20000); p.on('pageerror',lambda e:errors.append('chung '+str(e))); p.on('console',lambda x: x.type in('error','warning') and 'Failed to load resource' not in x.text and 'willReadFrequently' not in x.text and errors.append('chung '+x.text)); await p.route('**/*firebasestorage*/**',lambda r:r.abort()); return c,p
    async def login(p,mail,url=URL): await p.goto(url); await p.wait_for_selector('#login:not([hidden])'); hello=await p.is_visible('#duoHello'); await p.fill('#email',mail); await p.fill('#password','dung-mat-khau'); await p.click('#loginButton'); await p.wait_for_selector('#home:not([hidden])'); return hello
    title=lambda p,t: p.wait_for_function('t=>!document.getElementById("modal").hidden&&document.getElementById("modalTitle").textContent.includes(t)',arg=t,timeout=40000); press=lambda p,t: p.click(f'#modalActions button:has-text("{t}")'); step=lambda p,w: p.wait_for_function(f'w=>({STEP})===w',arg=w,timeout=30000)
    async def shot(p,n): await p.wait_for_timeout(500); await p.screenshot(path=f'/tmp/shot-{n}.png')
    async def send(p,name,layout='a',style='hoa'):
        await p.click('#boothOpen'); await p.click('#duoOpen'); await step(p,'start'); await p.click(f'#duoLayouts [data-layout={layout}]'); await p.click(f'#duoStyles [data-style={style}]'); await p.click('#duoMain'); await step(p,'camera'); await p.wait_for_function('()=>document.getElementById("duoVideo").videoWidth>0'); await p.click('#duoShutter'); await step(p,'adjust'); await p.click('#duoMain'); await p.click(f'#duoFriends .pick:has-text("{name}")'); await title(p,'chụp chung?'); await press(p,'Gửi lời mời'); await step(p,'wait')
    me,friend=token('uid-me'),token('uid-1'); mine=lambda who: json.loads(ask('GET','/api/duo',who)[2])['rooms']
    ca,a=await device(); cb,f=await device((375,667)); await login(a,'baonguyen@example.com'); check(not await login(f,'ban1@example.com'),'chụp chung web: không có link thì trang đăng nhập như cũ')
    await send(a,'Bạn 1'); t=time.time(); await title(f,'Bảo mời bạn chụp chung'); check(time.time()-t<26,f'chụp chung web: bên kia thấy lời mời sau {time.time()-t:.0f} giây'); await shot(f,'chungweb-moi'); room=mine(me)[0]; msg=json.loads([x for x in log() if x['path']=='/sendChatMessageV2'][-1]['body'])['data']; check(msg['receiver_uid']=='uid-1' and f"{URL}/?moi={room['id']}" in msg['msg'] and room['style']=='hoa','chụp chung web: tin nhắn Locket có link của trang')
    await press(f,'Chấp nhận'); await step(f,'camera'); await f.wait_for_function('()=>document.getElementById("duoVideo").videoWidth>0'); await a.wait_for_function('()=>document.getElementById("duoSteps").textContent.includes("Bạn 1 đã nhận lời")',timeout=15000); await f.click('#duoShutter'); await step(f,'adjust'); await f.click('#duoLooks [data-look=dentrang]'); await f.click('#duoMain'); await step(f,'done'); await step(a,'done'); await f.wait_for_timeout(1300)
    get=lambda p,x,y: p.evaluate(PIX+f'([{x},{y}])'); same=[(await get(a,x,y),await get(f,x,y)) for x,y in ((280,460),(800,460),(540,400),(800,1010))]; grey=same[1][0]; check(all(near(p,q,8) for p,q in same) and max(grey[:3])-min(grey[:3])<10 and same[0][0][1]>90,f'chụp chung web: hai máy ra cùng một tấm, ảnh 2 đen trắng như người kia đã chỉnh {grey[:3]}'); await shot(a,'chungweb-a'); await shot(f,'chungweb-f')
    check(mine(me)==mine(friend)==[] and ask('GET',f"/api/duo/{room['id']}/shot/host",me)[0]==404,'chụp chung web: cả hai xem xong, máy chủ đã xóa ảnh')
    data=json.dumps(log()); check('chung.kho' not in data and all('image/jpeg' not in json.dumps(x['headers']) for x in log()[first:]),'chụp chung web: ảnh chụp chung không đi qua Locket')
    # mở bằng link lúc chưa đăng nhập; tài khoản khác mở cùng link đó thì không thấy gì
    await cb.close(); await a.click('#duoClose'); await a.wait_for_selector('#home:not([hidden])'); await send(a,'Bạn 1','b','tet'); room=mine(me)[0]; link=f"{URL}/?moi={room['id']}"
    cc,g=await device(); check(await login(g,'ban2@example.com',link),'chụp chung web: mở link khi chưa đăng nhập thì được nhắc đăng nhập'); await title(g,'Lời mời không còn nữa'); check('tài khoản Locket khác' in await g.text_content('#modalText'),'chụp chung web: tài khoản khác mở link thì không thấy ảnh'); await cc.close()
    cd,g=await device(); await g.goto(link); await g.wait_for_selector('#login:not([hidden])'); await shot(g,'chungweb-link'); check('moi=' not in g.url,'chụp chung web: mã mời không nằm lại trên thanh địa chỉ'); await g.fill('#email','ban1@example.com'); await g.fill('#password','dung-mat-khau'); await g.click('#loginButton'); await title(g,'Bảo mời bạn chụp chung'); await press(g,'Chấp nhận'); await step(g,'camera'); await g.wait_for_function('()=>document.getElementById("duoVideo").videoWidth>0'); await shot(g,'chungweb-khach'); await g.click('#duoShutter'); await step(g,'adjust'); await g.click('#duoMain'); await step(g,'done'); await step(a,'done'); check(True,'chụp chung web: đăng nhập xong là vào thẳng lời mời, chụp được luôn')
    await g.reload(); await g.wait_for_selector('#home:not([hidden])'); await g.click('#boothOpen'); await g.click('#duoOpen'); await g.wait_for_selector('#duoPastList img'); check(await g.locator('#duoPastList button').count()==1,'chụp chung web: mở lại trang vẫn còn tấm đã ghép')
    await a.click('#duoMain'); await a.wait_for_selector('#editor:not([hidden])'); await a.click('#send'); await press(a,'Đăng ngay'); await title(a,'Đăng thành công'); post=json.loads(next(x for x in reversed(log()) if x['path']=='/postMomentV2')['body'])['data']; check(post['overlays']==[] and 'video_url' not in post,'chụp chung web: đăng tấm ghép lên Locket, không kèm caption'); await ca.close(); await cd.close()

if __name__=='__main__': server(lambda c,t:print(('PASS ' if c else 'FAIL ')+t,flush=True))
