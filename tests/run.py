import asyncio, base64, json, subprocess, sys, io, time
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

ROOT=__import__('pathlib').Path(__file__).resolve().parent.parent
def make_images():
    im=Image.new('RGB',(1600,1200),'#2b6f8f'); d=ImageDraw.Draw(im)
    d.ellipse((500,250,1100,850),fill='#f4c95d'); d.rectangle((0,850,1600,1200),fill='#1f4d3a'); d.rectangle((0,0,200,1200),fill='#d1495b')
    im.save('/tmp/wide.jpg',quality=92)
    im=Image.new('RGB',(900,1600)); d=ImageDraw.Draw(im)
    for y in range(1600): d.line((0,y,900,y),fill=(int(250-y*.11),int(140-y*.05),int(90+y*.06)))
    d.ellipse((500,300,760,560),fill='#ffe9b0'); d.polygon([(0,1600),(0,1100),(300,850),(560,1150),(900,900),(900,1600)],fill='#1c2a44'); im.save('/tmp/theme.jpg',quality=90)
    for i,c in enumerate(['#d1495b','#00798c','#edae49','#66a182']):
        im=Image.new('RGB',(900,900),c); d=ImageDraw.Draw(im); d.ellipse((250,200,650,600),fill='white'); im.save(f'/tmp/p{i}.png')

async def main():
    make_images()
    server=subprocess.Popen([sys.executable,'-m','http.server','8765','--bind','127.0.0.1','-d',f'{ROOT}/www'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(1)
    errors=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        ctx=await b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera'])
        await ctx.add_init_script(path=f'{ROOT}/tests/mock.js')
        page=await ctx.new_page()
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
        await page.goto('http://127.0.0.1:8765/'); await safe()
        async def inside():
            return await m('[...document.querySelectorAll(".screen:not([hidden]) .viewfinder")].every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})')
        await page.wait_for_selector('#login:not([hidden])'); await shot('login')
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
        await page.click('[data-tab=crop]')
        await page.eval_on_selector('#zoom','e=>{e.value=2;e.dispatchEvent(new Event("input"))}')
        box=await page.locator('#stage').bounding_box()
        await page.mouse.move(box['x']+100,box['y']+150); await page.mouse.down(); await page.mouse.move(box['x']+900,box['y']+150,steps=5); await page.mouse.up()
        await shot('editor-crop')
        await page.click('#zoomIn'); check(await page.text_content('#zoomValue')=='210%','nút + phóng thêm'); await page.click('#zoomOut')
        px=await m('[...document.getElementById("stageCanvas").getContext("2d").getImageData(20,300,1,1).data]')
        check(px[0]>180 and px[2]<120,f'kéo hết sang phải thấy mép trái (đỏ) {px}')
        await page.click('#send'); await wait_title('Xác nhận đăng bài 💗'); await shot('confirm'); await press('Để mình xem lại')
        check(not any('postMomentV2' in r['url'] for r in await m('__mock.log')),'hủy xác nhận thì không gửi')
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
        await m('document.body.classList.remove("typing")'); await page.click('#editorClose')
        # video
        import os
        r=subprocess.run('which ffmpeg || python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"',shell=True,capture_output=True,text=True)
        ff=r.stdout.strip().splitlines()[0] if r.stdout.strip() else None
        if ff:
            subprocess.run([ff,'-y','-loglevel','error','-f','lavfi','-i','testsrc=size=640x360:rate=30:duration=3','-c:v','libvpx','-b:v','600k','/tmp/v.webm'],check=True)
            await page.set_input_files('#videoInput','/tmp/v.webm'); await page.wait_for_selector('#editor:not([hidden])'); await page.wait_for_timeout(700); await shot('editor-video')
            await page.click('[data-tab=motion]'); check(await page.locator('#effects button:has-text("Mưa rơi")').is_disabled(),'video không dùng hiệu ứng')
            await page.click('#videoPlay'); check(await page.text_content('#videoPlay')=='Phát','tạm dừng video')
            await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
            crop=await m('__mock.crop'); check(abs(crop['x']-.5)<.01 and crop['zoom']==1,'thông số cắt video')
            log=await m('__mock.log'); post=json.loads([r for r in log if 'postMomentV2' in r['url']][-1]['body'])['data']; check('video_url' in post and post['overlays'],'video kèm caption')
            check(await m('Object.keys(__mock.temps).length')==0,'dọn tệp tạm')
            await press('Tuyệt vời')
        else: print('SKIP video (không có ffmpeg)')
        # photobooth
        await page.click('#boothOpen'); await page.wait_for_selector('#boothCatalog button'); await page.wait_for_timeout(500); await shot('booth')
        check(await page.locator('#boothCatalog button').count()==9,'9 khung')
        # chụp từng ô, có bước xác nhận
        await page.click('#boothCatalog button:has-text("Hoa nắng · 2")'); await page.wait_for_selector('#boothCam:not([hidden])'); await page.wait_for_timeout(900); await shot('cam-tall')
        r=await m('(()=>{const a=document.getElementById("camFrame").getBoundingClientRect();return a.width/a.height})()'); check(abs(r-.455/.797)<.03,f'khung ngắm đúng tỉ lệ ô dọc ({r:.2f})')
        await page.click('#camClose'); check(await page.locator('#boothLibrary').is_visible(),'chưa chụp gì thì quay lại danh sách khung')
        await page.click('#boothCatalog button:has-text("Hoa nắng · 4")'); await page.wait_for_function('()=>document.getElementById("camVideo").videoWidth>0'); await page.wait_for_timeout(300); await shot('cam-1')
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
        await page.click('#boothCatalog button:has-text("Hoa nắng · 4")')
        for i in range(4):
            await page.set_input_files('#boothInput',f'/tmp/p{i}.png'); await page.wait_for_timeout(200)
        await shot('booth-edit')
        await page.click('#boothSave'); await page.wait_for_timeout(300); check(len(await m('__mock.shared'))==1,'lưu PNG')
        await page.click('#boothDeleteAll'); await press('Hủy'); check(await page.text_content('#boothState')=='4/4 ô đã có ảnh','hủy xóa tất cả')
        await page.click('#boothUse'); await page.wait_for_selector('#editor:not([hidden])'); await shot('booth-post')
        await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); await press('Tuyệt vời')
        # lịch sử
        await page.click('#historyOpen'); await shot('history')
        txt=await page.text_content('#historyList')
        for s in ['Đã gửi','Chưa gửi · lỗi khi tải lên','Chưa xác định','Máy chủ từ chối']: check(s in txt,'lịch sử có "%s"'%s)
        await page.click('#historyClear'); await press('Xóa'); check(await page.text_content('#historyState')=='Chưa có lượt gửi nào.','xóa lịch sử')
        await page.click('#backdrop',position={'x':5,'y':5})
        # mở lại app vẫn đăng nhập
        await page.reload(); await safe(); await page.wait_for_selector('#home:not([hidden])'); check(True,'mở lại vẫn đăng nhập'); check(await m('document.getElementById("wall").classList.contains("photo")'),'mở lại vẫn giữ theme ảnh')
        await page.click('#themeOpen'); await page.click('#themeRemove'); check(not await m('document.getElementById("wall").classList.contains("photo")') and await m('localStorage.getItem("theme.photo")') is None,'bỏ ảnh theme'); await page.click('#themeDone')
        # cập nhật trong app
        async def update_menu():
            await page.click('#menuOpen'); await page.click('[data-menu=update]')
        check(await m('__mock.ready')==1 and (await page.text_content('#versionLabel'))=='Bản 1','báo khởi động xong và hiện số bản')
        await update_menu(); await wait_title('Đang là bản mới nhất'); await press('Đóng')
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
    print('JS errors:',[e for e in errors if 'Failed to load resource' not in e][:8])
asyncio.run(main())
