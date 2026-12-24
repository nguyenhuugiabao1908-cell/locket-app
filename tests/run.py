import asyncio, base64, json, re, subprocess, sys, io, time
from playwright.async_api import async_playwright
sys.path.insert(0,str(__import__('pathlib').Path(__file__).parent)); import anh, bai, chung, khung, mau, nhac, quay, tienich, xoa
from PIL import Image, ImageDraw

ROOT=__import__('pathlib').Path(__file__).resolve().parent.parent
QUIET='Failed to load resource|willReadFrequently'  # tệp cố ý thiếu, và lời khuyên khi bài thử đọc điểm ảnh
def make_images():
    im=Image.new('RGB',(1600,1200),'#2b6f8f'); d=ImageDraw.Draw(im)
    d.ellipse((500,250,1100,850),fill='#f4c95d'); d.rectangle((0,850,1600,1200),fill='#1f4d3a'); d.rectangle((0,0,200,1200),fill='#d1495b')
    im.save('/tmp/wide.jpg',quality=92)
    im=Image.new('RGB',(900,1600)); d=ImageDraw.Draw(im)
    for y in range(1600): d.line((0,y,900,y),fill=(int(250-y*.11),int(140-y*.05),int(90+y*.06)))
    d.ellipse((500,300,760,560),fill='#ffe9b0'); d.polygon([(0,1600),(0,1100),(300,850),(560,1150),(900,900),(900,1600)],fill='#1c2a44'); im.save('/tmp/theme.jpg',quality=90)
    im=Image.new('RGBA',(800,1200),'#7b5cff'); d=ImageDraw.Draw(im)
    for k in range(3): d.rounded_rectangle((60,60+k*370,740,390+k*370),30,fill=(0,0,0,0))
    im.save('/tmp/khung-toi.png')
    im=Image.new('RGB',(1000,1000),'#ffb3c6'); d=ImageDraw.Draw(im); d.rectangle((60,60,480,900),fill='white'); d.rectangle((520,60,940,900),fill='white'); im.save('/tmp/khung-trang.png')
    for i,c in enumerate(['#d1495b','#00798c','#edae49','#66a182']):
        im=Image.new('RGB',(900,900),c); d=ImageDraw.Draw(im); d.ellipse((250,200,650,600),fill='white'); im.save(f'/tmp/p{i}.png')

async def main():
    make_images()
    server=subprocess.Popen([sys.executable,'-m','http.server','8765','--bind','127.0.0.1','-d',f'{ROOT}/www'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(1)
    errors=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',*bai.OFFLINE])
        ctx=await b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera','microphone'])
        await ctx.add_init_script(path=f'{ROOT}/tests/mock.js')
        page=await ctx.new_page()
        global LAST; LAST=(page,errors) # để xem lại khi bài kiểm tra dừng giữa chừng
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m: m.type in('error','warning') and errors.append(m.text))
        async def safe():
            await page.add_style_tag(content=':root{--top:59px;--bottom:34px}')
        async def shot(name):
            await page.wait_for_timeout(350); await page.screenshot(path=f'/tmp/shot-{name}.png')
        async def m(expr): return await page.evaluate(expr)
        async def title(): return await page.text_content('#modalTitle')
        async def wait_title(t): await page.wait_for_function('t=>!document.getElementById("modal").hidden&&document.getElementById("modalTitle").textContent===t',arg=t,timeout=60000)
        async def press(label): await page.click(f'#modalActions button:has-text("{label}")')
        def check(c,msg):
            print(('PASS ' if c else 'FAIL ')+msg)
        modes,seen={},[]; await bai.media(page,modes,seen)
        await page.goto('http://127.0.0.1:8765/'); await safe()
        async def inside():
            return await m('[...document.querySelectorAll(".screen:not([hidden]) .viewfinder")].every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})')
        await page.wait_for_selector('#login:not([hidden])'); await shot('login')
        twice=await m('[...document.querySelectorAll("[id]")].map(n=>n.id).filter((id,i,all)=>all.indexOf(id)!==i)'); check(not twice,f'không có hai phần tử trùng mã {twice}')
        await page.fill('#email','a@b.com'); await page.fill('#password','sai'); await page.click('#loginButton')
        await page.wait_for_selector('#loginError:not([hidden])')
        check('không thành công' in await page.text_content('#loginError'),'sai mật khẩu báo lỗi')
        await page.fill('#password','dung-mat-khau'); await page.click('#loginButton')
        await page.wait_for_selector('#magic:not([hidden])'); await page.wait_for_timeout(700); await shot('magic')
        await page.wait_for_selector('#home:not([hidden])')
        await page.wait_for_function('()=>document.getElementById("friendCount").textContent==="11 người bạn"')
        await page.wait_for_timeout(800)
        check(await m('!!localStorage.getItem("kc.session") && !localStorage.getItem("kc.session").includes("dung-mat-khau")'),'phiên lưu trong keychain, không có mật khẩu')
        await shot('home'); check(await inside(),'khung camera nằm gọn trong màn hình')
        # zoom camera trước: phóng số
        check(await page.locator('#zoomBar button').count()==3-1,'camera trước có 1x và 2x'); await page.click('#zoomBar button:has-text("2")'); check('scale(2)' in await m('document.getElementById("camera").style.transform'),'zoom 2x'); await shot('home-zoom'); await page.click('#zoomBar button >> nth=0')
        # camera sau giả lập: máy có camera ghép, và máy chỉ có ống siêu rộng rời
        lens=await m('''(async()=>{const real=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),list=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);const out={};
          const fake=(ids,zooms)=>{const log=[];navigator.mediaDevices.enumerateDevices=async()=>ids.map(i=>({kind:'videoinput',deviceId:i,label:{f:'Camera mặt trước',w:'Camera sau',t:'Camera X',u:'Camera góc siêu rộng mặt sau'}[i]}));
            navigator.mediaDevices.getUserMedia=async c=>{const id=c.video.deviceId?.exact||(c.video.facingMode==='user'?'f':'w');log.push('mở '+id);const s=await real({video:true}),t=s.getVideoTracks()[0];t.getSettings=()=>({deviceId:id,facingMode:id==='f'?'user':'environment'});t.getCapabilities=()=>zooms[id]?{zoom:zooms[id]}:{};t.applyConstraints=async c=>{log.push(id+' '+c.advanced[0].zoom)};return s};return log};
          for(const [name,ids,zooms] of [['ghép',['f','w','u','t'],{t:{min:.5,max:6},w:{min:1,max:6},u:{min:1,max:6}}],['rời',['f','w','u'],{}],['đơn',['f','w'],{}]]){localStorage.removeItem('cam.back.v1');const log=fake(ids,zooms),v=document.createElement('video');v.muted=true;v.playsInline=true;
            const {createCamera}=await import('./js/camera.js?thu='+encodeURIComponent(name));const c=createCamera(v);await c.start();await c.flip();const levels=c.levels.join();await c.setZoom(.5);const low=c.zoom;await c.setZoom(2);await new Promise(r=>setTimeout(r,50));out[name]={levels,low,log,view:c.view().width/v.videoWidth,open:c.ready};c.stop()}
          navigator.mediaDevices.getUserMedia=real;navigator.mediaDevices.enumerateDevices=list;localStorage.removeItem('cam.back.v1');return out})()''')
        a,b2,c1=lens['ghép'],lens['rời'],lens['đơn']
        check(a['levels']=='0.5,1,2,3' and a['low']==.5 and 't 0.5' in a['log'] and a['log'][-1]=='t 2' and a['view']==1,f'camera ghép: zoom bằng ống kính thật {a["log"]}')
        check(b2['levels']=='0.5,1,2,3' and b2['low']==.5 and b2['log'][-2:]==['mở u','mở w'] and abs(b2['view']-.5)<.01,f'ống siêu rộng rời: đổi ống kính khi 0.5x {b2["log"]}')
        check(c1['levels']=='1,2,3' and c1['low']==1,'máy không có góc rộng thì không hiện 0.5')
        await bai.run(page,m,shot,check,wait_title,press,modes,seen)
        await tienich.run(page,m,shot,check,wait_title,press,None)
        await xoa.run(page,m,shot,check,wait_title,press)
        await chung.app(page,m,shot,check,wait_title,press)
        await quay.run(page,shot,check); await page.wait_for_timeout(3300)
        await page.click('#menuOpen'); await shot('menu')
        check(await page.text_content('#accountName')=='Bảo','tên hồ sơ'); check(await page.text_content('#accountEmail')=='ngu••••@example.com','email che bớt')
        await page.click('[data-menu=friends]'); await shot('friends')
        check(await page.locator('.friend').count()==11,'11 bạn bè')
        await page.click('#backdrop',position={'x':5,'y':5})
        await page.click('[data-menu=qr]') if False else None
        await page.click('#menuOpen'); await page.click('[data-menu=qr]'); await shot('qr'); await page.click('#backdrop',position={'x':5,'y':5})
        # theme
        accent="getComputedStyle(document.documentElement).getPropertyValue('--a').trim()"
        await page.click('#themeOpen'); before=await m(accent); await page.click('#themePresets [data-theme=bien]'); check(await m(accent)=='#4a7dff','đổi bộ màu'); await shot('theme-preset')
        await page.set_input_files('#themeInput','/tmp/theme.jpg'); await page.wait_for_selector('#wall.photo'); await page.wait_for_timeout(300)
        got=await m(accent); check(got not in(before,'#4a7dff'),f'màu nút lấy từ ảnh {got}')
        check(await m('localStorage.getItem("theme.photo").length')>5000,'ảnh theme lưu trên máy')
        await page.eval_on_selector('#themeDim','e=>{e.value=60;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change"))}'); await shot('theme-photo')
        check('"dim":60' in await m('localStorage.getItem("theme.v1")'),'lưu độ tối')
        await page.click('#themeDone'); await shot('home-theme')
        # nhắn tin
        await page.wait_for_selector('#chatBadge:not([hidden])'); check(await page.text_content('#chatBadge')=='1','báo số người có tin chưa đọc')
        await page.click('#chatsOpen'); await page.wait_for_selector('#chatList .talk'); await shot('chats')
        check(await page.locator('#chatList .talk').count()==2 and await page.locator('#chatOthers .talk').count()==9,'danh sách trò chuyện và bạn bè khác')
        await page.fill('#chatSearch','lâm'); check(await page.locator('#chats .talk').count()==1,'tìm bạn bè'); await page.fill('#chatSearch','')
        await page.click('#chatList .talk:has-text("Nguyệt Anh")'); await page.wait_for_selector('#chatRows .msg'); await shot('chat')
        check(await m('(()=>{const t=document.getElementById("chatThread");return t.scrollHeight-t.scrollTop-t.clientHeight<3})()'),'mở ra ở tin mới nhất')
        check(await page.locator('#chatRows .msg').count()==40 and await page.locator('.moment-photo').count()==1,'tải 40 tin gần nhất, có ảnh khoảnh khắc')
        check(await m('__mock.chats.c1.unread')==0 and await page.locator('#chatBadge').get_attribute('hidden') is not None,'mở ra thì đánh dấu đã đọc')
        await page.click('#chatMore'); await page.wait_for_function('()=>document.querySelectorAll("#chatRows .msg").length===50'); check(await page.locator('#chatMore').is_hidden(),'xem tin cũ hơn')
        await page.fill('#chatInput','Oke luôn, <b>cuối tuần</b> nhé'); await page.click('#chatSend'); await page.wait_for_function('()=>__mock.chats.c1.messages.length===51&&!document.querySelector(".msg.sending")')
        await page.wait_for_timeout(300); check(await page.locator('#chatRows .msg').count()==51 and '<b>' in await page.text_content('#chatRows .msg:last-child'),'gửi tin, không bị nhân đôi')
        await m('__mock.flags.chatFails=true'); await page.click('#chatQuick button:has-text("🔥")'); await page.wait_for_selector('.msg.failed'); await shot('chat-failed')
        await m('__mock.flags.chatFails=false'); await page.click('.msg.failed .bubble-text'); await page.wait_for_function('()=>__mock.chats.c1.messages.length===52&&!document.querySelector(".msg.failed,.msg.sending")'); check(True,'mất mạng thì báo, chạm để gửi lại')
        await m('__mock.chats.c1.messages.push({id:"in",sender:"uid-3",body:"Tin vừa tới",created_at:new Date().toISOString(),client_token:"z",reactions:[]})')
        await page.wait_for_function('()=>document.getElementById("chatRows").textContent.includes("Tin vừa tới")',timeout=9000); check(True,'tin mới tự hiện')
        await page.click('.msg:has-text("Tin vừa tới") .bubble-text'); await shot('chat-react'); check(await page.locator('#msgRecall').is_hidden(),'không thu hồi được tin của bạn bè')
        await page.click('#msgReacts button:has-text("🥰")'); await page.wait_for_function('()=>__mock.chats.c1.messages.at(-1).reactions.length===1'); check(await page.locator('.reacts:has-text("🥰")').count()==1,'thả cảm xúc')
        await page.click('.msg.mine:has-text("Oke luôn") .bubble-text'); check(await page.locator('#msgReacts').is_hidden(),'tin của mình thì không thả cảm xúc')
        await page.click('#msgRecall'); await press('Thu hồi'); await page.wait_for_function('()=>!document.getElementById("chatRows").textContent.includes("Oke luôn")'); check(not await m('__mock.chats.c1.messages.some(x=>x.body.startsWith("Oke"))'),'thu hồi tin nhắn')
        # tùy chỉnh khung tin nhắn
        await page.click('#chatLook'); await page.click('#lookFrames [data-frame=dau]'); await shot('look'); check(await m('document.getElementById("chat").dataset.frame')=='dau' and await page.locator('#lookColorRow').is_hidden(),'đổi khung tin nhắn')
        await page.click('#lookBacks [data-back=bien]'); await page.eval_on_selector('#lookSize','e=>{e.value=18;e.dispatchEvent(new Event("input",{bubbles:true}))}'); await page.click('#lookDone'); await shot('chat-dau')
        check(await m('getComputedStyle(document.querySelector("#chatRows .bubble-text")).fontSize')=='18px','đổi cỡ chữ')
        for k in ['tet','noel','may','trang']: await page.click('#chatLook'); await page.click(f'#lookFrames [data-frame={k}]'); await page.click('#lookDone'); await shot('chat-'+k)
        await page.click('#chatLook'); await page.set_input_files('#lookInput','/tmp/theme.jpg'); await page.wait_for_function('()=>document.getElementById("chatBack2").style.backgroundImage.includes("blob:")'); check(True,'ảnh làm nền trò chuyện')
        await page.click('#lookFrames [data-frame=tron]'); await page.click('#lookColors button[title="Nắng vàng"]'); await page.click('#lookDone'); await shot('chat-photo')
        await page.click('#chatBack'); await page.click('#chatList .talk:has-text("Sơn Đức")'); check(await m('document.getElementById("chat").dataset.frame')=='tron' and not await m('document.getElementById("chat").classList.contains("has-back")'),'mỗi cuộc trò chuyện một kiểu riêng')
        await page.click('#chatBack'); await page.click('#chatList .talk:has-text("Nguyệt Anh")'); await page.wait_for_function('()=>document.getElementById("chatBack2").style.backgroundImage.includes("blob:")'); await page.click('#chatLook'); await page.click('#lookAll'); await page.click('#lookDone')
        await page.click('#chatBack'); await page.click('#chatList .talk:has-text("Sơn Đức")'); await page.wait_for_function('()=>document.getElementById("chatBack2").style.backgroundImage.includes("blob:")'); check(True,'dùng cho mọi người')
        await page.click('#chatLook'); await page.click('#lookReset'); await page.click('#lookDone'); check(not await m('document.getElementById("chat").classList.contains("has-back")'),'về mặc định')
        await page.click('#chatBack'); await page.click('#chatList .talk:has-text("Nguyệt Anh")')
        check(await page.locator('#chat [id*=amera]').count()==0 and not any('postMomentV2' in r['url'] for r in await m('__mock.log')),'nhắn tin không đăng gì lên Locket')
        await m('(document.body.classList.add("typing"),document.documentElement.style.setProperty("--kb","336px"))'); await shot('chat-keyboard')
        check(await m('document.getElementById("chatInput").getBoundingClientRect().bottom')<852-336,'ô nhắn tin nằm trên bàn phím'); await m('document.body.classList.remove("typing")')
        await page.click('#chatBack'); await m('__mock.flags.noOrder=true'); await page.click('#chatList .talk >> nth=0'); await page.wait_for_function('()=>document.getElementById("chatRows").textContent.includes("Tin vừa tới")'); check(await m('(()=>{const t=document.getElementById("chatRows").textContent;return t.indexOf("Tin cũ số 3")<t.indexOf("Hôm nay đi đâu")&&t.indexOf("Hôm nay đi đâu")<t.indexOf("Tin vừa tới")})()'),'máy chủ không cho sắp xếp vẫn đúng thứ tự')
        await page.click('#chatBack'); await page.click('#chatOthers .talk:has-text("Trường")'); await page.wait_for_function('()=>document.getElementById("chatEmpty").textContent.includes("Gửi lời chào")')
        await page.fill('#chatInput','Chào Trường'); await page.click('#chatSend'); await page.wait_for_function('()=>__mock.chats.c3&&!document.querySelector(".msg.sending")'); check(await m('__mock.chats.c3.peer')=='uid-2','nhắn cho người chưa từng trò chuyện')
        await page.click('#chatBack'); await page.click('#chatsClose'); await page.wait_for_selector('#home:not([hidden])')
        # chụp
        await page.click('#shutter'); await page.wait_for_selector('#editor:not([hidden])'); await shot('editor-capture')
        await page.click('#editorClose'); await page.wait_for_selector('#home:not([hidden])')
        # chọn ảnh
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#polaroid.develop'); await page.wait_for_timeout(350); await page.screenshot(path='/tmp/shot-develop.png'); await page.wait_for_selector('#editor:not([hidden])'); await shot('editor-text'); check(await inside(),'khung chỉnh ảnh nằm gọn trong màn hình')
        await page.fill('#caption','Đi chơi cuối tuần'); await page.click('#emojiQuick button:has-text("🌸")')
        await page.click('#emojiOpen'); await shot('emoji'); await page.click('#emojiCategories button:has-text("Du lịch")'); await page.click('#emojiGrid button:has-text("🏖️")'); await page.click('#emojiDone')
        check(await page.text_content('#pillText')=='🏖️ Đi chơi cuối tuần','caption + emoji hiện trên ảnh')
        await page.click('[data-tab=color]'); await page.click('#gradients button[title="Xanh biển"]'); await shot('editor-color')
        await page.click('[data-color=textColor]'); await shot('colorpicker'); await page.fill('#colorHex','#ffee00'); await page.click('#colorCancel')
        check(await m('getComputedStyle(document.getElementById("pill")).color')=='rgb(255, 255, 255)','hủy màu trả lại màu cũ')
        await page.click('[data-color=textColor]'); await page.fill('#colorHex','#ffee00'); await page.click('#colorApply')
        check(await m('getComputedStyle(document.getElementById("pill")).color')=='rgb(255, 238, 0)','áp dụng mã HEX')
        await page.click('[data-tab=photo]'); await page.click('#photoPart [data-part=crop]')
        await page.eval_on_selector('#zoom','e=>{e.value=2;e.dispatchEvent(new Event("input"))}')
        box=await page.locator('#stage').bounding_box()
        await page.mouse.move(box['x']+100,box['y']+150); await page.mouse.down(); await page.mouse.move(box['x']+900,box['y']+150,steps=5); await page.mouse.up()
        await shot('editor-crop')
        await page.click('#zoomIn'); check(await page.text_content('#zoomValue')=='210%','nút + phóng thêm'); await page.click('#zoomOut')
        px=await m('[...document.getElementById("stageCanvas").getContext("2d").getImageData(20,300,1,1).data]')
        check(px[0]>180 and px[2]<120,f'kéo hết sang phải thấy mép trái (đỏ) {px}')
        await page.click('#send'); await wait_title('Xác nhận đăng bài 💗'); await shot('confirm'); await press('Để mình xem lại')
        check(sum('postMomentV2' in r['url'] for r in await m('__mock.log'))==0,'hủy xác nhận thì không gửi')
        await page.click('#send'); await press('Đăng ngay'); await page.wait_for_selector('#modal[data-stage=flight]'); await page.wait_for_timeout(1100); await page.screenshot(path='/tmp/shot-flight.png'); await wait_title('Đăng thành công rồi nè! 💖'); await page.wait_for_timeout(250); await page.screenshot(path='/tmp/shot-success0.png'); await page.wait_for_timeout(500); await shot('success')
        log=await m('__mock.log')
        post=json.loads([r for r in log if 'postMomentV2' in r['url']][-1]['body'])['data']
        check(post['sent_to_self_only'] is True and post['sent_to_all'] is False,'mặc định chỉ mình tôi')
        put=[r for r in log if r['method']=='PUT'][-1]; check(put['bodyHead'].startswith('RIFF') and 'WEBP' in put['bodyHead'],'tải lên đúng định dạng WebP')
        ov=post['overlays'][0]['data']; check(ov['text']=='Đi chơi cuối tuần' and ov['icon']['data']=='🏖️' and ov['text_color']=='#FFEE00' and ov['background']['colors']==['#4776E6','#8E54E9'],'overlay đúng chữ, emoji, màu')
        await press('Tuyệt vời'); await page.wait_for_selector('#home:not([hidden])')
        check(await page.text_content('#historyCount')=='1','đếm lịch sử')
        # hiệu ứng
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])')
        await page.click('[data-tab=motion]'); await page.click('#effects button:has-text("Tuyết rơi")'); await page.wait_for_timeout(600); await shot('editor-motion')
        await page.click('#targets button[data-target=friends]'); await page.click('#send'); await shot('confirm-motion'); await press('Đăng ngay'); await page.wait_for_timeout(1500); await page.screenshot(path='/tmp/shot-compose.png'); await wait_title('Đăng thành công rồi nè! 💖')
        w=await m('({f:__mock.lastWriter.frames,w:__mock.lastWriter.width,s:__mock.lastWriter.sample[45]})')
        check(w['f']==150 and w['w']==1080,'150 khung 1080')
        open('/tmp/motion-frame.jpg','wb').write(base64.b64decode(w['s']))
        log=await m('__mock.log'); post=json.loads([r for r in log if 'postMomentV2' in r['url']][-1]['body'])['data']
        check(post['overlays']==[] and post['sent_to_all'] is True and 'video_url' in post and 'locket-video' in post['video_url'],'hiệu ứng gửi dạng video cho bạn bè, chữ nằm trong video')
        await press('Tuyệt vời')
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])')
        check(await page.get_attribute('#effects button[data-effect=snow]','aria-pressed')=='true','giữ lựa chọn hiệu ứng cho bài sau')
        await page.click('[data-tab=motion]'); await page.click('#effects button:has-text("Tắt")')
        # phông chữ: in thẳng lên ảnh, không gửi chữ lần nữa
        await page.click('[data-tab=text]'); await page.click('#fonts [data-font=baybuom]'); await page.wait_for_timeout(400); await shot('font'); await page.click('#send'); await shot('font-confirm'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
        post=json.loads([r for r in await m('__mock.log') if 'postMomentV2' in r['url']][-1]['body'])['data']; check(post['overlays']==[] and 'video_url' not in post,'phông riêng thì chữ nằm trong ảnh, không hiện hai lần'); await press('Tuyệt vời')
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])')
        check(await page.locator('#fonts button').count()==15 and await m('Promise.all([...document.querySelectorAll("#fonts button")].filter(b=>b.dataset.font).map(async b=>(await document.fonts.load(getComputedStyle(b).font,"Đượcấẩ")).length)).then(a=>a.every(n=>n>=1))'),'đủ 15 phông, có dấu tiếng Việt')
        # hiệu ứng rơi cả ảnh, không cần caption
        await page.click('[data-tab=motion]'); await page.click('#effects [data-effect=lixi]'); await page.wait_for_timeout(500); await shot('fx-lixi'); await page.click('#effectTune'); check(await page.locator('#motionSliders').is_visible() and await page.locator('#effects').is_hidden(),'mở thanh chỉnh hiệu ứng'); await shot('fx-tune'); await page.click('#effectTune'); cols=await m('new Set([...document.querySelectorAll("#effects button")].map(b=>Math.round(b.getBoundingClientRect().left))).size'); check(cols==4,'hiệu ứng xếp 4 cột, lướt xuống'); await page.click('#effectArea [data-area=full]'); await page.wait_for_timeout(500); await shot('fx-full')
        await page.click('#effects [data-effect=thong]'); await page.wait_for_timeout(500); await shot('fx-thong'); await page.click('[data-tab=text]'); await page.fill('#caption',''); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
        w=await m('({f:__mock.lastWriter.frames,s:__mock.lastWriter.sample[45]})'); open('/tmp/fx-frame.jpg','wb').write(base64.b64decode(w['s'])); check(w['f']==150,'hiệu ứng rơi cả ảnh không cần caption'); await press('Tuyệt vời')
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])'); await page.fill('#caption','Đi chơi cuối tuần'); await page.click('#fonts [data-font=""]')
        await page.click('[data-tab=motion]'); await page.click('#effectArea [data-area=caption]'); await page.click('#effects button:has-text("Tắt")')
        await khung.effects(page,m,shot,check)
        await khung.run(page,m,shot,check,press,wait_title)
        await anh.looks(page,m,shot,check,press,wait_title)
        await anh.save(page,m,shot,check,press,wait_title,khung.pick)
        await anh.friends(page,m,shot,check,press,wait_title)
        await nhac.run(page,m,shot,check,press,wait_title)
        # lỗi
        await m('__mock.flags.uploadFails=true'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Ôi, chưa gửi được rồi!'); await shot('error'); await press('Đóng')
        await m('__mock.flags.uploadFails=false; __mock.flags.postNoId=true'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Chưa chắc đã gửi'); await press('Đã hiểu')
        await m('__mock.flags.postNoId=false; __mock.flags.postRejects=400'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Ôi, chưa gửi được rồi!'); await press('Đóng')
        await m('__mock.flags.postRejects=502'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Chưa chắc đã gửi'); check(True,'lỗi 5xx sau khi gửi thì báo chưa chắc'); await press('Đã hiểu')
        await m('__mock.flags.postRejects=false')
        await page.click('#editorClose')
        # bàn phím: khung ảnh thu lại, ô caption không bị che
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])')
        await m('(document.body.classList.add("typing"),document.documentElement.style.setProperty("--kb","336px"))'); await shot('keyboard')
        bottom=await m('document.getElementById("caption").getBoundingClientRect().bottom'); check(bottom<852-336,f'ô caption nằm trên bàn phím ({bottom:.0f})')
        await m('document.body.classList.remove("typing")'); await page.click('[data-tab=frame]'); await khung.pick(page,'meo'); await page.click('#editorClose')
        # video
        import os
        r=subprocess.run('which ffmpeg || python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"',shell=True,capture_output=True,text=True)
        ff=r.stdout.strip().splitlines()[0] if r.stdout.strip() else None
        if ff:
            subprocess.run([ff,'-y','-loglevel','error','-f','lavfi','-i','testsrc=size=640x360:rate=30:duration=3','-c:v','libvpx','-b:v','600k','/tmp/v.webm'],check=True)
            async def clip(): await page.set_input_files('#videoInput','/tmp/v.webm'); await page.wait_for_selector('#editor:not([hidden])'); await page.wait_for_timeout(700)
            await clip(); await shot('editor-video'); await anh.video(page,m,shot,check,press,wait_title,khung.pick); await anh.turned(page,check); await anh.old_video(page,m,check,clip,khung.pick)
            await page.click('#videoPlay'); check(await page.text_content('#videoPlay')=='Phát','tạm dừng video')
            await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
            crop=await m('__mock.crop'); check(abs(crop['x']-.5)<.01 and crop['zoom']==1,'thông số cắt video')
            log=await m('__mock.log'); post=json.loads([r for r in log if 'postMomentV2' in r['url']][-1]['body'])['data']; check('video_url' in post and post['overlays'],'video kèm caption')
            check(await m('Object.keys(__mock.temps).length')==0,'dọn tệp tạm')
            await press('Tuyệt vời')
        else: print('SKIP video (không có ffmpeg)')
        # photobooth
        await page.click('#boothOpen'); await page.wait_for_selector('#boothCatalog button'); await page.wait_for_timeout(500); await shot('booth')
        await mau.run(page,m,check)
        await page.set_input_files('#frameInput','/tmp/khung-toi.png'); await page.wait_for_selector('#boothMine button:has-text("3 ô ảnh")'); check(True,'thêm khung của tôi')
        await page.set_input_files('#frameInput','/tmp/wide.jpg'); await wait_title('Chưa dùng được khung này'); await press('Đóng')
        await page.set_input_files('#frameInput','/tmp/khung-trang.png'); await page.wait_for_selector('#boothMine button:has-text("2 ô ảnh")'); check(True,'khung có ô trắng cũng dùng được')
        await page.evaluate('document.getElementById("booth").scrollTop=0'); await page.click('#boothJump'); await page.wait_for_timeout(1300); check(await m('(()=>{const r=document.getElementById("boothMine").getBoundingClientRect();return r.top>60&&r.top<innerHeight-80})()'),'nút trên cùng nhảy tới Khung của tôi'); await shot('booth-mine')
        await page.click('#boothMine button:has-text("3 ô ảnh")'); await page.wait_for_selector('#boothCam:not([hidden])'); check(await page.text_content('#camTitle')=='Ảnh 1/3','chụp với khung của tôi')
        await page.set_input_files('#boothInput','/tmp/p0.png'); await page.wait_for_function('()=>document.getElementById("camTitle").textContent==="Ảnh 2/3"'); await page.click('#camClose'); await page.click('#frameDelete'); await press('Xóa'); await page.wait_for_function('()=>document.querySelectorAll("#boothMine button").length===2'); check(True,'xóa khung của tôi')
        # chụp từng ô, có bước xác nhận
        await page.click('#boothCatalog h4:has-text("Nơ hồng") + .booth-grid button >> nth=1'); await page.wait_for_selector('#boothCam:not([hidden])'); await page.wait_for_timeout(900); await shot('cam-tall')
        r=await m('(()=>{const a=document.getElementById("camFrame").getBoundingClientRect(),c=document.getElementById("camCover"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,at=(x,y)=>d[(Math.round(y*(c.height-1))*c.width+Math.round(x*(c.width-1)))*4+3];return [a.width/a.height,at(.5,.6),at(.97,.05)]})()'); check(abs(r[0]-627/1048)<.02,f'khung ngắm đúng tỉ lệ ô dọc ({r[0]:.2f})'); check(r[1]<20 and r[2]>200,f'khung ngắm phủ đúng phần nơ che lên ảnh {r}')
        await page.click('#camClose'); check(await page.locator('#boothLibrary').is_visible(),'chưa chụp gì thì quay lại danh sách khung')
        await page.click('#boothCatalog button >> nth=0'); await page.wait_for_function('()=>document.getElementById("camVideo").videoWidth>0'); await page.wait_for_timeout(300); await shot('cam-1')
        await page.click('#camShutter'); await page.wait_for_selector('#camReview:not([hidden])'); await shot('cam-review')
        check(await page.text_content('#camAsk')=='Chắc chắn dùng ảnh này chứ?','chụp xong hỏi có chắc không')
        await page.click('#camAgain'); check(await page.text_content('#camTitle')=='Ảnh 1/4','chụp lại thì vẫn ở ảnh 1')
        for i in range(3):
            await page.click('#camShutter'); await page.click('#camKeep')
        check(await page.text_content('#camTitle')=='Ảnh 4/4','dùng ảnh thì sang ô kế tiếp'); await page.wait_for_timeout(300); await shot('cam-4')
        await page.click('#camClose'); check(await page.text_content('#boothState')=='3/4 ô đã có ảnh','thoát giữa chừng vẫn giữ ảnh đã chụp')
        await page.click('#boothSlots button:nth-child(4)'); await page.click('#boothShoot'); await page.wait_for_function('()=>document.getElementById("camVideo").videoWidth>0'); await page.click('#camTimer')
        await page.click('#camShutter'); await page.wait_for_timeout(500); check(await page.text_content('#camCount')=='3','hẹn giờ đếm ngược'); await page.wait_for_selector('#camReview:not([hidden])'); await page.click('#camKeep')
        await page.wait_for_selector('#booth:not([hidden])'); check(await page.text_content('#boothState')=='4/4 ô đã có ảnh','đủ 4 ảnh thì mở căn chỉnh'); await shot('booth-shot')
        check(await m('document.getElementById("camVideo").srcObject===null'),'tắt camera khi căn chỉnh')
        await page.click('#boothSlots button:nth-child(2)'); check(await page.text_content('#boothShoot')=='Chụp lại ô này','chụp lại một ô')
        await page.click('#boothShoot'); await page.wait_for_function('()=>document.getElementById("camVideo").videoWidth>0'); await page.evaluate('()=>document.getElementById("camTimer").click()'); await page.evaluate('()=>document.getElementById("camTimer").click()'); await page.click('#camShutter'); await page.click('#camKeep')
        check(await page.locator('#booth').is_visible(),'chụp lại một ô xong về căn chỉnh')
        await page.click('#boothDeleteAll'); await press('Xóa tất cả ảnh'); await page.click('#boothBack')
        # chọn ảnh từ máy
        await page.click('#boothCatalog button >> nth=0')
        for i in range(4):
            await page.set_input_files('#boothInput',f'/tmp/p{i}.png'); await page.wait_for_timeout(200)
        await shot('booth-edit')
        n=await m('__mock.shared.length'); await page.click('#boothSave'); await page.wait_for_function('n=>__mock.shared.length===n+1',arg=n,timeout=8000); f=await m('__mock.shared.at(-1)'); check(f['filename']=='photobooth.png' and f['head'][1:4]==[80,78,71],'lưu PNG')
        await page.click('#boothDeleteAll'); await press('Hủy'); check(await page.text_content('#boothState')=='4/4 ô đã có ảnh','hủy xóa tất cả')
        await page.click('#boothUse'); await page.wait_for_selector('#editor:not([hidden])'); await shot('booth-post')
        await anh.booth(page,m,shot,check)
        await page.click('[data-tab=frame]'); await khung.pick(page,'den'); await shot('booth-khung')
        await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); check(await m('__mock.lastWriter.frames')==150,'PhotoBooth dùng được khung chuyển động'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
        await page.click('[data-tab=frame]'); await khung.pick(page,''); await page.click('[data-tab=motion]'); check(await page.locator('#effects [data-effect=timbay]').is_enabled(),'PhotoBooth chọn được hiệu ứng'); await page.click('#effects [data-effect=timbay]'); await page.click('#effectArea [data-area=full]'); await page.wait_for_timeout(600); await shot('booth-hieuung'); n=await m('__mock.lastWriter.frames=0'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); check(await m('__mock.lastWriter.frames')==150,'PhotoBooth có hiệu ứng thì gửi dạng video 5 giây'); await press('Tuyệt vời')
        # khung hình lạ: trái tim, bong bóng, ảnh nghiêng
        await page.click('#boothOpen'); await page.click('#boothBack'); pick=lambda name,k: page.click(f'#boothCatalog h4:has-text("{name}") + .booth-grid button >> nth={k}')
        await pick('Nơ hồng',2); await page.wait_for_function('()=>document.getElementById("camVideo").videoWidth>0'); await page.wait_for_timeout(500); await shot('cam-mot'); await page.set_input_files('#boothInput','/tmp/p1.png'); await page.wait_for_selector('#booth:not([hidden])'); near,rim=await m('(()=>{const c=document.createElement("canvas");c.width=c.height=1080;const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(document.getElementById("boothCanvas"),0,0);return [[300,420],[300,1072]].map(([a,b])=>[...x.getImageData(a,b,1,1).data])})()'); check(near[0]<30 and near[2]>120 and rim[0]>200 and rim[2]>150,f'ảnh phủ kín ô, mép ngoài vẫn là khung {near} {rim}'); await shot('booth-mot'); await page.click('#boothBack')
        await pick('Nhật ký',0); await page.wait_for_selector('#boothCam:not([hidden])')
        for i in range(4): await page.set_input_files('#boothInput',f'/tmp/p{i}.png'); await page.wait_for_timeout(200)
        await page.wait_for_selector('#booth:not([hidden])'); await page.click('#boothSlots button:nth-child(1)'); await page.evaluate('()=>{const z=document.getElementById("boothZoom");z.value=2;z.oninput()}'); box=await page.locator('#boothCanvas').bounding_box(); q=box['width']/1080; before=await m('document.getElementById("boothCanvas").toDataURL()'); await page.mouse.move(box['x']+280*q,box['y']+300*q); await page.mouse.down(); await page.mouse.move(box['x']+340*q,box['y']+330*q,steps=4); await page.mouse.up(); check(before!=await m('document.getElementById("boothCanvas").toDataURL()'),'kéo căn ảnh trong ô nghiêng'); await shot('booth-nhatky'); await page.click('#boothDeleteAll'); await press('Xóa tất cả ảnh'); await page.click('#boothBack'); await page.click('#boothClose')
        # lịch sử
        await page.click('#historyOpen'); await shot('history')
        txt=await page.text_content('#historyList')
        for s in ['Đã gửi','Chưa gửi · lỗi khi tải lên','Chưa xác định','Máy chủ từ chối']: check(s in txt,'lịch sử có "%s"'%s)
        n=await page.locator('.entry').count(); total=int(await page.text_content('#statAll')); await page.click('#historyList .entry-delete >> nth=0'); await wait_title('Xóa lượt này nhé?'); await shot('history-one'); await press('Giữ lại'); check(await page.locator('.entry').count()==n,'giữ lại thì không xóa')
        await page.click('#historyList .entry-delete >> nth=0'); await press('Xóa lượt này'); await page.wait_for_function('n=>document.getElementById("statAll").textContent===n',arg=str(total-1)); check(await page.text_content('#historyCount')==str(total-1),f'xóa một lượt ({total} còn {total-1})')
        if total-1>20: check(await page.locator('.entry').count()==20,'lịch sử dài thì hiện 20 lượt trước'); await page.click('#historyMore'); check(await page.locator('.entry').count()==total-1,'xem thêm thì hiện đủ')
        await page.click('#historyClear'); await wait_title('Xóa tất cả lịch sử?'); await shot('history-all'); await press('Xóa tất cả'); check(await page.text_content('#historyState')=='Chưa có lượt gửi nào.','xóa lịch sử'); await shot('history-empty')
        await page.click('#backdrop',position={'x':5,'y':5})
        # mở lại app vẫn đăng nhập
        await page.reload(); await safe(); await page.wait_for_selector('#home:not([hidden])'); check(True,'mở lại vẫn đăng nhập'); check(await m('document.getElementById("wall").classList.contains("photo")'),'mở lại vẫn giữ theme ảnh')
        await page.click('#themeOpen'); await page.click('#themeRemove'); check(not await m('document.getElementById("wall").classList.contains("photo")') and await m('localStorage.getItem("theme.photo")') is None,'bỏ ảnh theme'); await page.click('#themeDone')
        # cập nhật trong app
        async def update_menu():
            await page.click('#menuOpen'); await page.click('[data-menu=update]')
        check(await m('__mock.ready')==1 and (await page.text_content('#versionLabel'))=='Bản 1','báo khởi động xong và hiện số bản')
        await update_menu(); await wait_title('Đang là bản mới nhất'); await shot('update-ok'); await press('Đóng')
        await m('__mock.flags.latest=2; __mock.flags.needsApp=true'); await update_menu(); await wait_title('Cần cài IPA mới'); await press('Đóng')
        await m('__mock.flags.needsApp=false'); await update_menu(); await wait_title('Có bản mới (2)'); await shot('update'); await press('Để sau')
        check(not await m('!!__mock.applied'),'để sau thì không tải')
        await update_menu(); await press('Cập nhật'); await wait_title('Đang mở bản mới…'); check(await m('__mock.applied'),'bấm cập nhật thì tải bản mới')
        await m('document.getElementById("modal").hidden=true')
        await m('__mock.flags.updateOffline=true'); await update_menu(); await wait_title('Chưa cập nhật được'); await press('Đóng')
        import hashlib
        manifest=json.loads((ROOT/'update.json').read_text(encoding='utf-8'))
        real=sorted(f.relative_to(ROOT/'www').as_posix() for f in (ROOT/'www').rglob('*') if f.is_file())
        check([f['path'] for f in manifest['files']]==real and all(hashlib.sha256((ROOT/'www'/f['path']).read_bytes()).hexdigest()==f['sha256'] for f in manifest['files']),'update.json khớp với thư mục www')
        # đăng xuất
        await page.click('#menuOpen'); await page.click('[data-menu=logout]'); await press('Đăng xuất'); await page.wait_for_selector('#login:not([hidden])')
        check(await m('!localStorage.getItem("kc.session")'),'đăng xuất xóa phiên')
        # không nhớ đăng nhập
        await page.fill('#email','a@b.com'); await page.fill('#password','dung-mat-khau'); await page.uncheck('#remember'); await page.click('#loginButton'); await page.wait_for_selector('#home:not([hidden])')
        check(await m('!localStorage.getItem("kc.session")'),'không tích nhớ thì không lưu')
        # token hết hạn
        await page.click('#menuOpen'); await page.click('[data-menu=logout]'); await press('Đăng xuất')
        await m('__mock.flags.shortToken=true; __mock.flags.refreshFails=true')
        await page.fill('#email','a@b.com'); await page.fill('#password','dung-mat-khau'); await page.click('#loginButton')
        await page.wait_for_function('()=>!document.getElementById("login").hidden && /hết hạn/.test(document.getElementById("loginError").textContent)',timeout=15000)
        check(True,'phiên hết hạn đưa về đăng nhập')
        await b.close()
    server.terminate()
    print('JS errors:',[e for e in errors if not re.search(QUIET,e)][:8])
LAST=None
async def guarded():
    try: await main()
    except Exception as error:
        print('DỪNG:',str(error)[:600])
        try: await LAST[0].screenshot(path='/tmp/shot-dung.png')
        except Exception: pass
        print('JS errors:',LAST and [e for e in LAST[1] if not re.search(QUIET,e)][:8]); raise
if __name__ == '__main__': asyncio.run(guarded())
