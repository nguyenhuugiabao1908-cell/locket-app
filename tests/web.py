"""Kiểm tra bản web với máy chủ thật (wrangler dev) và Locket giả.
Cần chạy trước: node tests/web-upstream.mjs 9401
và: wrangler dev --port 8787 --var TEST_UPSTREAM:http://127.0.0.1:9401 --var TEST_LOCK_FILE:http://127.0.0.1:9401/_khoa --var ADMIN_PASSWORD:quan-tri-thu"""
import asyncio, glob, json, os, subprocess, sys, urllib.request
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent)); import bai, khung, nhac, quay, run
from playwright.async_api import async_playwright
URL='http://localhost:8787'; TMP='/tmp/webtest'
def up(path,body=None):
    return json.loads(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(f'http://127.0.0.1:9401/{path}',data=json.dumps(body).encode() if body is not None else None)).read())
def probe(f):
    d=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-count_frames','-of','json',f],capture_output=True,text=True).stdout)
    v=next(s for s in d['streams'] if s['codec_type']=='video'); a=[s for s in d['streams'] if s['codec_type']=='audio']
    return dict(codec=v['codec_name'],w=v['width'],h=v['height'],frames=int(v['nb_read_frames']),sec=float(d['format']['duration']),size=int(d['format']['size']),audio=a and a[0]['codec_name'],tags=d['format'].get('tags',{}))
IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
async def thick(route):
    """Giả viền an toàn của iPhone có Dynamic Island."""
    r=await route.fetch(); await route.fulfill(response=r,body=(await r.text()).replace('env(safe-area-inset-top,0px)','59px').replace('env(safe-area-inset-bottom,0px)','34px'))
async def main():
    run.make_images(); errors=[]; os.makedirs(TMP,exist_ok=True); [os.remove(f) for f in glob.glob(TMP+'/gui-*')]
    subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=1280x720:r=30:d=6','-f','lavfi','-i','sine=440:d=6','-c:v','libx264','-pix_fmt','yuv420p','-b:v','12M','-c:a','aac','-metadata','location=+21.0285+105.8542/','-movflags','use_metadata_tags',TMP+'/quay.mp4'],check=True)
    check=lambda c,t:print(('PASS ' if c else 'FAIL ')+t,flush=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',*bai.OFFLINE])
        opt=dict(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,user_agent=IPHONE)
        ctx=await b.new_context(**opt,permissions=['camera','microphone']); page=await ctx.new_page(); page.set_default_timeout(20000)
        page.on('pageerror',lambda e:errors.append(str(e))); page.on('console',lambda x: x.type in('error','warning') and 'Failed to load resource' not in x.text and 'trang-la.example' not in x.text and errors.append(x.text))
        async def shot(n,pg=None): await (pg or page).wait_for_timeout(400); await (pg or page).screenshot(path=f'/tmp/shot-{n}.png')
        async def press(t): await page.click(f'#modalActions button:has-text("{t}")')
        async def title(t): await page.wait_for_function('t=>!document.getElementById("modal").hidden&&document.getElementById("modalTitle").textContent===t',arg=t,timeout=120000)
        await nhac.serve(page,[],{}); modes,seen={},[]; await bai.media(page,modes,seen)
        await page.goto(URL); await page.wait_for_selector('#login:not([hidden])'); await shot('web-login')
        await page.click('.install-card'); await page.wait_for_selector('#installSheet:not([hidden])'); await shot('web-cai'); check('Thêm vào MH chính' in await page.text_content('#installSteps'),'hướng dẫn cài cho iPhone'); await page.click('#installDone')
        await page.fill('#email','baonguyen@example.com'); await page.fill('#password','sai-roi'); await page.click('#loginButton'); await page.wait_for_selector('#loginError:not([hidden])'); check('không thành công' in await page.text_content('#loginError'),'sai mật khẩu thì báo')
        await page.fill('#password','dung-mat-khau'); await page.click('#loginButton'); await page.wait_for_selector('#home:not([hidden])'); await page.wait_for_function('()=>document.getElementById("friendCount").textContent==="3 người bạn"'); check(True,'đăng nhập qua máy chủ')
        L=up('_log'); s=next(x for x in L if x['path'].endswith(':signInWithPassword')); check(s['headers'].get('x-ios-bundle-identifier')=='com.locket.Locket' and 'com.locket.Locket/' in s['headers']['user-agent'] and not any('cookie' in x['headers'] for x in L),'gửi đúng đầu mục như app')
        raw=await page.evaluate('JSON.stringify({...localStorage})'); check('kk.session' in raw and 'uid-me' not in raw and 'dung-mat-khau' not in raw,'phiên trong máy được mã hóa')
        await page.reload(); await page.wait_for_selector('#home:not([hidden])'); check(True,'mở lại không phải đăng nhập')
        # bài của bạn bè
        cdp=await ctx.new_cdp_session(page); relayed=lambda: [x for x in up('_log') if 'moments%2F' in x['path']]
        await page.wait_for_function('()=>document.querySelectorAll("#peekShots canvas.ready").length===3'); await shot('web-home'); await bai.drag(cdp,190,560,300); await page.wait_for_timeout(1900)
        for i in range(1,5): await bai.drag(cdp,190,560,60,steps=14); await page.wait_for_timeout(1500) # đặt tay ngay trên ảnh
        s=await page.evaluate(bai.STATE); L=up('_log'); q=[x for x in L if x['path'].endswith(':runQuery')]; v=[json.loads(x['body'])['data'] for x in L if x['path']=='/markMomentAsViewed']; await shot('web-bai')
        check(s['screen']=='feed' and s['at']==4 and s['posts']==24 and len(q)==2 and q[0]['headers']['authorization'].startswith('Bearer ') and [x['moment_uid'] for x in v]==['b0','b1','b2','b3','b4'] and v[0]['notify'] is False,'vuốt xem 5 bài: mỗi lần mở trang 1 lượt lấy danh sách, 5 lượt báo đã xem')
        check(not relayed() and any('locket-video' in u for u in seen),f"ảnh và video tải thẳng, không qua máy chủ ({len(seen)} tệp)")
        await page.click('#feedMode'); await page.wait_for_timeout(500); await page.evaluate('document.getElementById("feedGrid").scrollTop=99999'); await page.wait_for_function('()=>document.querySelectorAll("#feedGrid .cell").length===40'); check(True,'lưới tự tải bài cũ hơn khi lướt tới cuối')
        await page.click('#feedWho'); await page.click('#feedPeople .mate:has-text("Bạn 1")'); await page.wait_for_function('()=>document.querySelectorAll("#feedGrid .cell").length===13'); check(json.loads([x for x in up('_log') if x['path'].endswith(':runQuery')][-1]['body'])['structuredQuery']['where']['fieldFilter']['value']['stringValue']=='uid-1','lọc một người qua máy chủ')
        modes['down']=True; r=await page.evaluate('''(async()=>{const {loadPhoto,loadClip}=await import('./js/remote.js'),i=new Image(),v=Object.assign(document.createElement('video'),{muted:true}),u=(k,n)=>`https://firebasestorage.googleapis.com/v0/b/locket-${k}/o/users%2Fx%2Fmoments%2F${n}?alt=media`;
          return [await loadPhoto(i,u('img','moi.webp')),i.src.slice(0,10),await loadPhoto(new Image(),'https://trang-la.example/a.webp').catch(()=>false)]})()'''); check(r==[True,'data:image',False] and len(relayed())==1,f'chỗ nào chặn tải thẳng thì nhờ máy chủ tải hộ, địa chỉ lạ thì không {r}'); modes['down']=False
        r=await page.evaluate('''(async()=>{const go=async(url,method)=>(await fetch('/api/relay',{method:'POST',headers:{'x-kk-order':btoa(JSON.stringify({url,method,headers:{}}))},body:method==='GET'?undefined:'{}'})).status,b='https://firestore.googleapis.com/v1/projects/locket-4252a/databases/';
          return [await go(b+'locket/documents/users/x','GET'),await go(b+'locket/documents/history/x/entries:runQuery','POST'),await go(b+'(default)/documents/users/x','POST'),await go(b+'(default)/documents/users/x:runQuery','POST'),await go(b+'locket/documents/history/uid-me/../../x','GET'),await go(b+'locket/documents/history/uid-me/entries?pageSize=1','GET')]})()'''); check(r==[403]*5+[200],f'máy chủ chỉ mở đúng đường cần dùng {r}')
        # thả cảm xúc, trả lời, lưu về máy
        await page.click('#feedMode'); await page.wait_for_timeout(500); data=lambda path: [json.loads(x['body'])['data'] for x in up('_log') if x['path']==path]
        await page.locator('#reactQuick button').nth(1).tap(); await page.wait_for_timeout(500); await shot('web-tha'); await page.click('#replyOpen'); await page.keyboard.type('Đẹp ghê'); await shot('web-traloi'); await page.click('#replySend'); await page.wait_for_function('()=>document.getElementById("replySheet").hidden')
        r,s=data('/reactToMoment'),data('/sendChatMessageV2'); check([(x['moment_uid'],x['reaction']) for x in r]==[('b1','🔥')] and s[-1]['moment_uid']=='b1' and s[-1]['receiver_uid']=='uid-1' and s[-1]['msg']=='Đẹp ghê','thả cảm xúc và trả lời qua máy chủ, mỗi việc 1 lượt')
        await page.evaluate('''Object.assign(window,{chia:[],kho:true}),Object.defineProperties(navigator,{canShare:{value:()=>true,configurable:true},share:{configurable:true,value:async({files})=>{if(kho){kho=false;throw new DOMException('x','NotAllowedError')}const b=new Uint8Array(await files[0].arrayBuffer());chia.push([files[0].name,files[0].type,b[0],b[1]])}}})'''); n=len(relayed())
        await page.click('#feedSave'); await title('Ảnh đã sẵn sàng'); await press('Lưu về máy'); await page.wait_for_function('()=>chia.length===1'); r=(await page.evaluate('chia'))[0]; check(r[0].startswith('KhoanhKhac_Ban1_') and r[0].endswith('.jpg') and r[1:]==['image/jpeg',255,216] and len(relayed())==n+1,f'iPhone: lưu qua bảng chia sẻ, chạm lại không tải lại, tốn 1 lượt {r[:2]}')
        await page.click('#feedShutter'); await page.wait_for_timeout(900)
        # chụp ảnh và đăng
        await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); await page.click('#shutter'); await page.wait_for_selector('#editor:not([hidden])'); await page.fill('#caption','Chào từ bản web'); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖')
        L=up('_log'); post=json.loads(next(x for x in reversed(L) if x['path']=='/postMomentV2')['body'])['data']; f=sorted(glob.glob(TMP+'/gui-*.webp'))[-1]; check(open(f,'rb').read(12)[8:]==b'WEBP' and post['overlays'][0]['data']['text']=='Chào từ bản web' and 'video_url' not in post,'chụp và đăng ảnh'); await press('Tuyệt vời')
        # video nhạc dài
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('[data-tab=music]'); await page.click('#musicOpen'); await page.fill('#musicQuery','meo'); await page.wait_for_selector('.song'); await page.click('.song >> nth=0'); await page.wait_for_selector('#musicLinesStep:not([hidden])')
        await page.click('.lyric >> nth=0'); await page.click('#linesMax'); await page.click('#linesUse'); await page.click('#targets [data-target=friends]'); await page.click('#send'); await press('Đăng ngay'); await page.wait_for_timeout(1500); await page.screenshot(path='/tmp/shot-web-ghep.png'); await title('Đăng thành công rồi nè! 💖')
        v=probe(sorted(glob.glob(TMP+'/gui-*.mp4'),key=os.path.getmtime)[-1]); check(v['codec']=='h264' and v['w']==v['h']==1080 and v['frames']==1160 and abs(v['sec']-58)<.2 and v['size']<=6291455,f"video nhạc 58 giây ghép trên trình duyệt: {v['w']}px, {v['frames']} khung, {v['size']/1e6:.1f} MB"); await press('Tuyệt vời')
        # khung caption chuyển động
        await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('[data-tab=music]')
        if await page.locator('#musicRemove').is_visible(): await page.click('#musicRemove')
        await page.click('[data-tab=text]'); await page.fill('#caption','Giáng sinh an lành'); await page.click('[data-tab=frame]'); await khung.pick(page,'thong'); await page.wait_for_timeout(600); await shot('web-khung'); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖')
        L=up('_log'); post=json.loads(next(x for x in reversed(L) if x['path']=='/postMomentV2')['body'])['data']; g=sorted(glob.glob(TMP+'/gui-*.mp4'),key=os.path.getmtime)[-1]; v=probe(g); subprocess.run(['ffmpeg','-v','error','-y','-ss','1.6','-i',g,'-frames:v','1',TMP+'/khung.png']); check(v['codec']=='h264' and v['w']==v['h']==1080 and v['frames']==150 and abs(v['sec']-5)<.1 and v['size']<=6291455 and post['overlays']==[],f"khung chuyển động: {v['w']}px, {v['frames']} khung, {v['size']/1e6:.1f} MB"); await press('Đăng lại kiểu khác')
        await page.click('[data-tab=frame]'); await khung.pick(page,'lixi'); await page.click('#frameMove button[data-alive=""]'); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖'); L=up('_log'); post=json.loads(next(x for x in reversed(L) if x['path']=='/postMomentV2')['body'])['data']; check(post['overlays']==[] and 'video_url' not in post,'khung đứng yên: gửi ảnh, chữ nằm trong ảnh'); await press('Đăng lại kiểu khác'); await page.click('[data-tab=frame]'); await khung.pick(page,''); await page.click('#editorClose')
        # video có tiếng, cắt vuông
        await page.set_input_files('#videoInput',TMP+'/quay.mp4'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖')
        v=probe(sorted(glob.glob(TMP+'/gui-*.mp4'),key=os.path.getmtime)[-1]); check(v['w']==v['h']==720 and v['audio']=='aac' and abs(v['sec']-6)<.2 and v['size']<=6291455 and not any('location' in k for k in v['tags']),f"cắt nén video có tiếng: {v['w']}px, {v['audio']}, {v['size']/1e6:.1f} MB, bỏ vị trí"); await press('Tuyệt vời')
        # quay ngay trên web rồi đăng
        await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); await quay.hold(page,3200); await page.mouse.up(); await page.wait_for_selector('#editor:not([hidden])'); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖')
        v=probe(sorted(glob.glob(TMP+'/gui-*.mp4'),key=os.path.getmtime)[-1]); check(v['codec']=='h264' and v['w']==v['h']==1080 and 2.3<v['sec']<3.6 and v['frames']/v['sec']>10,f"quay rồi đăng: {v['w']}px, {v['sec']:.1f} giây, {v['frames']/v['sec']:.0f} hình/giây"); await press('Tuyệt vời')
        up('_flags',{'rejects':True}); await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('#send'); await press('Đăng ngay'); await title('Ôi, chưa gửi được rồi!'); await press('Đóng'); up('_flags',{'rejects':False}); await page.click('#editorClose')
        # cập nhật
        await page.click('#menuOpen'); await page.click('[data-menu=update]'); await title('Đang là bản mới nhất'); check(True,'kiểm tra cập nhật'); await press('Đóng')
        # quản trị
        actx=await b.new_context(**opt); a=await actx.new_page(); a.on('pageerror',lambda e:errors.append('admin '+str(e))); a.on('console',lambda x: x.type=='error' and 'Failed to load' not in x.text and errors.append('admin '+x.text))
        await a.goto(URL+'/admin'); await a.wait_for_selector('#login:not([hidden])'); await a.fill('#password','sai'); await a.click('#login button'); await a.wait_for_function('()=>document.getElementById("notice").textContent.includes("không đúng")'); await shot('web-admin-login',a)
        await a.fill('#password','quan-tri-thu'); await a.click('#login button'); await a.wait_for_selector('.person'); await shot('web-admin',a)
        t=await a.text_content('.person'); check('Bảo Nguyễn' in t and 'bao•••@example.com' in t and 'baonguyen@' not in t and await a.text_content('#numAll')=='7' and await a.locator('.post').count()==7,'quản trị thấy ai đã đăng, email được che bớt')
        o=[await x.text_content() for x in await a.locator('.post').all()]; check('Locket từ chối' in o[0] and 'Video' in o[1] and 'Ảnh' in o[3] and 'tất cả bạn bè' in o[3] and 'Video' in o[4] and 'Ảnh' in o[6] and 'chỉ mình họ' in o[6],'từng lượt: loại, người nhận, kết quả')
        d=await a.evaluate('fetch("/api/admin/posts?before=0&uid=").then(r=>r.text())'); check('Chào từ' not in d and 'Con Mèo' not in d and 'locket-img' not in d,'nhật ký không có caption hay đường dẫn ảnh')
        await a.click('.person'); await a.wait_for_function('()=>document.getElementById("postsTitle").textContent==="Bài của Bảo Nguyễn"')
        # khóa
        await a.fill('#lockMessage','Mai mở lại nhé'); await a.click('#lockButton'); await a.click('#askYes'); await a.wait_for_function('()=>document.getElementById("lockTitle").textContent==="Trang đang khóa"'); await page.reload(); await page.wait_for_selector('#webLock'); check('Mai mở lại nhé' in await page.text_content('#webLock'),'khóa trang thì ai cũng bị chặn'); await shot('web-khoa')
        await a.click('#lockButton'); await a.wait_for_function('()=>document.getElementById("lockTitle").textContent==="Trang đang mở"'); await page.click('#webLock button'); await page.wait_for_selector('#webLock',state='detached'); await page.wait_for_selector('#home:not([hidden])'); check(True,'mở khóa thì dùng lại được')
        # mất mạng vẫn mở được giao diện
        await page.wait_for_function('()=>navigator.serviceWorker.controller'); await ctx.set_offline(True); await page.reload(); await page.wait_for_selector('#home:not([hidden])'); check(True,'mất mạng vẫn mở được giao diện'); await ctx.set_offline(False)
        r=await a.evaluate('(async()=>{const r=[];for(let i=0;i<8;i++)r.push((await fetch("/api/admin/login",{method:"POST",body:JSON.stringify({password:"do"+i})})).status);return r})()'); check(r[-1]==429 and 403 in r,f'dò mật khẩu quản trị bị chặn {r}')
        z=await b.new_context(**{**opt,'user_agent':IPHONE+' Zalo/24'}); zp=await z.new_page(); await zp.goto(URL); await zp.click('.install-card'); check('Mở bằng Safari' in await zp.text_content('#installSteps') and await zp.locator('#installCopy').is_visible(),'mở trong Zalo thì nhắc sang Safari')
        # iPhone báo hụt chiều cao khi mở từ màn hình chính
        for hut in (False,True):
            h=await b.new_context(**{**opt,'viewport':{'width':393,'height':798 if hut else 852}}); await h.add_init_script('Object.defineProperty(Navigator.prototype,"standalone",{get:()=>true});Object.defineProperty(Screen.prototype,"height",{get:()=>852})'); hp=await h.new_page(); hp.on('pageerror',lambda e:errors.append(str(e))); await hp.route('**/css/app.css*',thick); await hp.goto(URL); await hp.wait_for_selector('#login:not([hidden])'); await hp.click('#email'); await hp.evaluate('document.activeElement.blur()'); await hp.wait_for_timeout(700)
            r=await hp.evaluate('[document.documentElement.classList.contains("short"),getComputedStyle(document.documentElement).getPropertyValue("--bottom").trim()]'); check(r==([True,'0px'] if hut else [False,'34px']),f"{'báo hụt chiều cao: nền hòa vào dải dưới' if hut else 'chiều cao đúng thì để nguyên'} {r}")
        w=await b.new_context(viewport={'width':1280,'height':800}); wp=await w.new_page(); await bai.media(wp,{},[]); await wp.goto(URL); await wp.wait_for_selector('#login:not([hidden])'); await shot('web-may-tinh',wp)
        await wp.fill('#email','baonguyen@example.com'); await wp.fill('#password','dung-mat-khau'); await wp.click('#loginButton'); await wp.wait_for_selector('#home:not([hidden])'); await wp.wait_for_function('()=>document.querySelectorAll("#peekShots canvas.ready").length===3'); await wp.click('#feedOpen'); await wp.wait_for_timeout(1300); got=[]
        for i in (0,3):
            await wp.evaluate('i=>{const p=document.getElementById("feedPages");p.scrollTop=i*p.clientHeight}',i); await wp.wait_for_timeout(600)
            async with wp.expect_download() as d: await wp.click('#feedSave')
            f=await d.value; head=open(await f.path(),'rb').read(); got.append([f.suggested_filename.split('.')[-1],head[:2]==b'\xff\xd8',head[4:8]==b'ftyp',len(head)]); await wp.wait_for_timeout(300)
        check(got[0][:3]==['jpg',True,False] and got[1]==['mp4',False,True,3000012] and 'Đã tải về máy' in await wp.text_content('#toast'),f'máy tính, Android: tải thẳng ảnh và video xuống {got}'); await shot('web-pc-bai',wp)
        print('JS errors:',errors[:8]); await b.close()
asyncio.run(main())
