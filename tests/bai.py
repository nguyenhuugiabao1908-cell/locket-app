"""Kiểm tra màn bài của bạn bè. Dùng chung cho run.py và web.py."""
import math, random, re, subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
OUT=Path('/tmp/bai')
OFFLINE=['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] # trình duyệt thử không bao giờ gọi ra ngoài
def scenes():
    """Tám tấm ảnh phong cảnh vẽ bằng hình khối, để nhìn giao diện cho giống ảnh thật, và một đoạn video ngắn."""
    OUT.mkdir(exist_ok=True)
    if (OUT/'v.webm').exists() and (OUT/'7.jpg').exists(): return
    S=1080
    def sky(top,bottom):
        im=Image.new('RGB',(S,S)); d=ImageDraw.Draw(im); a,b=[tuple(int(c[i:i+2],16) for i in (1,3,5)) for c in (top,bottom)]
        for y in range(S): t=y/S; d.line((0,y,S,y),fill=tuple(int(a[k]*(1-t)+b[k]*t) for k in range(3)))
        return im,ImageDraw.Draw(im)
    def ridge(d,base,amp,color,seed):
        r=random.Random(seed); p=[r.random()*6 for _ in range(4)]
        d.polygon([(0,S)]+[(x,base-amp*(math.sin(x/170+p[0])+.5*math.sin(x/67+p[1]))) for x in range(0,S+10,10)]+[(S,S)],fill=color)
    looks=[('#ff9a76','#6a3b7d','#ffe3a8'),('#8fd3f4','#e8f7ff','#ffffff'),('#1b2447','#4d3b7a','#f6eec1'),('#f6c5a0','#e58f7b','#fff2cf'),('#bfe3c0','#5c9c7a','#fdf6c9'),('#f7b7d0','#b98ae0','#ffffff'),('#304d6d','#8fb3c9','#ffffff'),('#ffd38a','#d9744f','#fff6d8')]
    for i,(a,b,sun) in enumerate(looks):
        im,d=sky(a,b); r=random.Random(i); cx,cy,rad=r.randint(250,820),r.randint(210,430),r.randint(80,150)
        glow=Image.new('RGB',(S,S)); ImageDraw.Draw(glow).ellipse((cx-rad*2,cy-rad*2,cx+rad*2,cy+rad*2),fill=tuple(int(int(sun[k:k+2],16)*.35) for k in (1,3,5))); glow=glow.filter(ImageFilter.GaussianBlur(70))
        from PIL import ImageChops
        im=ImageChops.add(im,glow); d=ImageDraw.Draw(im); d.ellipse((cx-rad,cy-rad,cx+rad,cy+rad),fill=sun)
        shade=lambda c,k: '#%02x%02x%02x'%tuple(int(int(c[j:j+2],16)*k) for j in (1,3,5))
        for k,(base,amp) in enumerate(((690,60),(800,50),(920,36))): ridge(d,base,amp,shade(b,.78-.2*k),i*7+k)
        for _ in range(26): x,y,s=r.randint(0,S),r.randint(880,1070),r.randint(5,15); d.ellipse((x,y,x+s,y+s),fill=shade(sun,.92))
        im.save(OUT/f'{i}.jpg',quality=90)
    subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-i',str(OUT/'2.jpg'),'-f','lavfi','-i','sine=330:d=3','-t','3','-vf',"scale=640:640,crop=600:600:'20+20*sin(t*3)':20",'-r','24','-c:v','libvpx','-b:v','900k','-c:a','libvorbis',str(OUT/'v.webm')],check=True)
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(OUT/'v.webm'),'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',str(OUT/'v.mp4')],check=True)

async def media(page,mode,seen):
    """Kho ảnh, video giả của Locket mà trình duyệt gọi thẳng. mode: { down: không cho tải thẳng, gone: mã bài đã mất ảnh }."""
    scenes()
    async def handle(route):
        url=route.request.url; seen.append(url); name=url.split('moments%2F')[-1].split('?')[0]
        if mode.get('down') or name.split('.')[0]==mode.get('gone'): return await route.fulfill(status=403,body='')
        if 'locket-video' in url: return await route.fulfill(status=200,body=(OUT/'v.webm').read_bytes(),headers={'content-type':'video/webm','accept-ranges':'bytes'})
        n=sum(ord(c) for c in name)%8; await route.fulfill(status=200,body=(OUT/f'{n}.jpg').read_bytes(),headers={'content-type':'image/jpeg'})
    for host in ('firebasestorage.googleapis.com','cdn.locketcamera.com'): await page.route(f'https://{host}/**',handle)

STATE='''()=>{const p=document.getElementById('feedPages'),h=p.clientHeight||1,v=document.querySelector('.post-photo video');return {screen:document.body.dataset.screen,at:Math.round(p.scrollTop/h),snapped:Math.abs(p.scrollTop/h-Math.round(p.scrollTop/h))<.02,posts:p.querySelectorAll('.post:not(.tail)').length,photos:[...p.querySelectorAll('.post-photo img')].filter(i=>i.getAttribute('src')).length,
 name:p.children[Math.round(p.scrollTop/h)]?.querySelector('strong')?.textContent||'',who:document.getElementById('feedWhoName').textContent,video:v?{muted:v.muted,paused:v.paused,time:v.currentTime}:null,camera:Boolean(document.getElementById('camera').srcObject),badge:document.getElementById('feedBadge').hidden?0:Number(document.getElementById('feedBadge').textContent)}}'''
async def drag(cdp,x,y0,y1,steps=10,ms=12,lift=True,x1=None):
    """Kéo bằng một ngón tay thật (sự kiện chạm), không phải cuộn bằng mã."""
    import asyncio
    x1=x if x1 is None else x1; point=lambda k: [{'x':x+(x1-x)*k,'y':y0+(y1-y0)*k}]
    await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':point(0)})
    for i in range(1,steps+1): await asyncio.sleep(ms/1000); await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':point(i/steps)})
    if lift: await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})

async def under(page,cdp,m,shot,check,wait_title,press,to,ready):
    """Thanh dưới bài: thả cảm xúc, trả lời, lưu về máy."""
    quick=lambda i: page.locator('#reactQuick button').nth(i); sent=lambda: m('(__mock.reacts||[]).map(r=>r.slice(0,3).join(" "))'); lit=lambda: m('[...document.querySelectorAll("#reactQuick button")].map(b=>b.getAttribute("aria-pressed")==="true"?b.textContent:"").join("")')
    flying=lambda: m('document.getElementById("feedRain").childElementCount'); toast=lambda: page.text_content('#toast'); clear=lambda: m('(__mock.reacts=[],document.getElementById("toast").hidden=true,0)')
    async def hold(i,ms,dx=0,name=None):
        b=await quick(i).bounding_box(); x,y=b['x']+b['width']/2,b['y']+b['height']/2; await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); await page.wait_for_timeout(ms)
        if name: await page.screenshot(path=f'/tmp/shot-{name}.png')
        if dx: await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx,'y':y-dx}]})
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await page.wait_for_timeout(120)
    # thả cảm xúc
    await to(0); await ready(); await clear(); check(await page.text_content('#replyOpen')=='Nhắn Nguyệt Anh…' and await lit()=='','thanh dưới bài gọi đúng tên người đăng'); await shot('duoi-1')
    await quick(0).tap(); await page.wait_for_timeout(350); n=await flying(); await shot('duoi-tha'); check(await sent()==['p0 💛 0'] and await lit()=='💛' and n>=15,f'chạm là thả cảm xúc, {n} emoji bay lên')
    await quick(0).tap(); await page.wait_for_timeout(200); check(await sent()==['p0 💛 0'] and await flying()>n,'chạm lại emoji đã thả: chỉ bay thêm, không gửi lặp'); await page.wait_for_function('()=>!document.getElementById("feedRain").childElementCount'); check(True,'bay xong thì tự dọn')
    await m('__mock.flags.slowReact=500'); [await quick(i).tap() for i in (1,2,0,1)]; await page.wait_for_timeout(1500); check(await sent()==['p0 💛 0','p0 🔥 0','p0 🔥 0'] or await sent()==['p0 💛 0','p0 🔥 0'],f'bấm dồn thì không gửi dồn {await sent()}'); check(await lit()=='🔥','giữ đúng cái chọn sau cùng'); await m('__mock.flags.slowReact=0')
    await clear(); await hold(2,1500,name='duoi-giu'); r=await sent(); p=int(r[0].split()[-1]); check(len(r)==1 and r[0].startswith('p0 😍') and 350<p<900 and await m('!document.querySelector(".charging")'),f'giữ 1,5 giây thì thả mạnh hơn ({p}/1000)')
    await clear(); await hold(0,700,dx=90); check(await sent()==[] and await lit()=='😍' and await m('!document.querySelector(".charging")'),'kéo tay ra ngoài rồi thả thì thôi, không gửi')
    await m('__mock.flags.reactNoPower=true'); await hold(0,900); await page.wait_for_timeout(200); r=await sent(); check(len(r)==2 and r[1]=='p0 💛 -' and await lit()=='💛','Locket không nhận mức giữ lâu thì thả bình thường'); await m('delete __mock.flags.reactNoPower')
    await clear(); await m('__mock.flags.reactFails=400'); await quick(1).tap(); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("chưa nhận cảm xúc này (400)")'); check(await lit()=='💛','Locket từ chối thì báo, trả lại cảm xúc cũ')
    await m('__mock.flags.reactFails=401'); await quick(2).tap(); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("(401)")'); check(await m('document.body.dataset.screen')=='feed' and await lit()=='💛','không vì cảm xúc mà bị đăng xuất'); await m('delete __mock.flags.reactFails')
    await clear(); await page.click('#reactMore'); await page.wait_for_selector('#emojiSheet:not([hidden])'); await shot('duoi-bang'); await page.click('#emojiGrid button:has-text("🥹")'); await page.wait_for_timeout(400); await shot('duoi-chon'); check(await sent()==['p0 🥹 0'] and await lit()=='🥹' and await quick(2).text_content()=='🥹' and await page.locator('#emojiSheet').is_hidden(),'chọn trong bảng emoji: thả luôn, lần sau có sẵn ở ô thứ ba')
    await to(1); check(await lit()=='' and await page.text_content('#replyOpen')=='Nhắn Sơn Đức…','sang bài khác thì là cảm xúc của bài khác'); await to(0); check(await lit()=='🥹','quay lại vẫn nhớ mình đã thả gì'); await page.wait_for_timeout(400)
    # trả lời
    talk='(()=>{const c=Object.values(__mock.chats).find(c=>c.peer===__mock.feed.find(p=>p.id==="p5").user);return c?c.messages.filter(x=>x.reply_moment).map(x=>[x.body,x.reply_moment,x.client_token]):[]})()'
    await to(5); await ready(); await page.click('#replyOpen'); await page.wait_for_selector('#replySheet:not([hidden])'); focus=await m('document.activeElement.id'); check(focus=='replyInput' and await page.text_content('#replyTo')=='Trả lời huy le' and await page.text_content('#replyAbout')=='31°C' and await page.locator('#replySend').is_disabled(),'mở bảng trả lời: đúng người, đúng bài, sẵn bàn phím')
    await page.keyboard.type('Quán này ở đâu mà xinh thế?'); await shot('duoi-traloi'); await page.evaluate('document.getElementById("backdrop").click()'); await page.wait_for_timeout(300); await to(1); await page.click('#replyOpen'); check(await page.input_value('#replyInput')=='' and (await page.text_content('#replyAbout')).startswith('Video · '),'bài khác thì ô trả lời trống'); await page.evaluate('document.getElementById("backdrop").click()'); await page.wait_for_timeout(300); await to(5); await page.click('#replyOpen'); check(await page.input_value('#replyInput')=='Quán này ở đâu mà xinh thế?','lỡ đóng thì vẫn còn chữ đang gõ')
    await m('__mock.flags.chatFails=true'); await page.click('#replySend'); await page.wait_for_selector('#replyError:not([hidden])'); await shot('duoi-loi'); check('không nhận hai lần' in await page.text_content('#replyError') and await page.input_value('#replyInput')!='' and await page.locator('#replySend').is_enabled(),'mất mạng thì giữ nguyên chữ, cho gửi lại')
    await m('__mock.flags.chatFails=false'); await page.click('#replySend'); await page.wait_for_function('()=>document.getElementById("replySheet").hidden'); r=await m(talk); t=await m('[...new Set(__mock.log.filter(x=>x.url.includes("sendChatMessageV2")&&x.body.includes("Quán này")).map(x=>JSON.parse(x.body).data.client_token))]'); check(r[-1][:2]==['Quán này ở đâu mà xinh thế?','p5'] and t==[r[-1][2]] and 'Đã gửi cho huy le' in await toast(),'gửi lại vẫn cùng một mã nên không bị trùng; tin gắn đúng bài đang xem')
    await page.click('#replyOpen'); check(await page.input_value('#replyInput')=='','gửi rồi thì ô trả lời trống lại'); await page.click('#replyChat'); await page.wait_for_selector('#chat:not([hidden])'); await page.wait_for_function('()=>[...document.querySelectorAll("#chat .msg")].at(-1)?.textContent.includes("Quán này ở đâu")'); await page.wait_for_timeout(300); check(await m('Boolean([...document.querySelectorAll("#chat .msg")].at(-1).querySelector(".moment-photo"))'),'trong trò chuyện, câu trả lời kèm ảnh của bài'); await shot('duoi-chat'); await page.click('#chatBack'); await page.wait_for_timeout(300); await m('(()=>{for(const k in __mock.chats)if(__mock.chats[k].messages.some(x=>x.reply_moment==="p5"))delete __mock.chats[k]})()')
    # lưu về máy
    last='__mock.shared.at(-1)'; count=await m('__mock.shared.length'); await to(0)
    await page.click('#feedSave'); await page.wait_for_function('n=>__mock.shared.length===n',arg=count+1); f=await m(last); check(bool(re.fullmatch(r'KhoanhKhac_NguyetAnh_\d\d-\d\d-20\d\d\.jpg',f['filename'])) and f['head'][:3]==[255,216,255],f"lưu ảnh dạng JPEG: {f['filename']}"); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("Xong rồi nè")')
    await to(1); await page.click('#feedSave'); await page.wait_for_function('n=>__mock.shared.length===n',arg=count+2); f=await m(last); check(f['filename'].startswith('KhoanhKhac_SonDuc_') and f['filename'].endswith('.mp4') and bytes(f['head'][4:8])==b'ftyp' and f['size']>5000,f"lưu nguyên tệp video: {f['filename']}")
    await m('__mock.flags.shareBlocked=1'); await page.wait_for_timeout(300); await page.click('#feedSave'); await wait_title('Video đã sẵn sàng'); await shot('duoi-luu'); await press('Lưu về máy'); await page.wait_for_function('n=>__mock.shared.length===n',arg=count+3); check(True,'trình duyệt đòi chạm thêm thì hỏi một lần rồi lưu')
    await m('__mock.flags.slowFile=500'); await page.wait_for_timeout(300); await page.click('#feedSave'); await page.wait_for_timeout(150); await page.click('#replyOpen'); await page.wait_for_timeout(1300); n=await m('__mock.shared.length'); await page.evaluate('document.getElementById("backdrop").click()'); await page.wait_for_function('n=>__mock.shared.length===n',arg=count+4); check(n==count+3,'đang gõ trả lời thì đợi xong mới mở bảng lưu'); await m('__mock.flags.slowFile=0'); count+=1
    await m('__mock.flags.fileGone=true'); await page.wait_for_timeout(300); await page.click('#feedSave'); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("không còn trên Locket")'); check(await m('!document.querySelector("#feedSave.busy")') and await m('__mock.shared.length')==count+3,'bài đã bị xóa thì nói rõ'); await m('delete __mock.flags.fileGone')
    await to(4); await page.click('#feedSave'); await page.wait_for_function('n=>__mock.shared.length===n',arg=count+4); name=(await m(last))['filename']; check(bool(re.fullmatch(r'KhoanhKhac_[A-Za-z0-9]+_\d\d-\d\d-20\d\d\.jpg',name)),f'lưu được cả bài của mình: {name}')
    await page.click('#feedMode'); await page.wait_for_timeout(300); check(await page.locator('#feedReply').is_hidden() and await page.locator('#feedSave').is_disabled(),'ở dạng lưới thì cất thanh trả lời'); await page.click('#feedMode'); await page.wait_for_timeout(300)
    raw=await m('localStorage.getItem("react.v1")'); check('"p0":"🥹"' in raw and 'Quán' not in raw and 'http' not in raw,'trên máy chỉ nhớ mã bài và emoji, không lưu câu trả lời'); await to(5)

async def run(page,m,shot,check,wait_title,press,modes,seen):
    """Bắt đầu và kết thúc ở màn chụp, đã đăng nhập, danh sách bạn bè đã tải."""
    cdp=await page.context.new_cdp_session(page); st=lambda: page.evaluate(STATE); calls=lambda text: m(f'__mock.log.filter(x=>x.url.includes("{text}")).length')
    async def to(i,ms=420): await page.evaluate('i=>{const p=document.getElementById("feedPages");p.scrollTop=i*p.clientHeight}',i); await page.wait_for_timeout(ms)
    async def ready(): await page.wait_for_function('()=>{const p=document.getElementById("feedPages"),i=Math.round(p.scrollTop/p.clientHeight),n=p.children[i]?.querySelector(".post-photo");return n&&!n.classList.contains("waiting")}')
    # thẻ ở màn chụp
    await page.wait_for_function('()=>document.querySelectorAll("#peekShots canvas.ready").length===3'); s=await st()
    check(await page.text_content('#peekName')=='Nguyệt Anh' and await page.text_content('#peekNote')=='đăng 4 phút trước' and s['badge']==5,f"màn chụp: người đăng mới nhất, 3 ảnh nhỏ, {s['badge']} bài mới"); await shot('bai-home')
    # kéo bằng ngón tay
    await drag(cdp,190,560,420,lift=False); half=await m('[document.getElementById("home").hidden,document.getElementById("feed").hidden,document.getElementById("home").style.transform]'); await shot('bai-keo'); await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':190,'y':552}]}); await page.wait_for_timeout(200); await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await page.wait_for_timeout(600); s=await st()
    check(half[:2]==[False,False] and '-140px' in half[2] and s['screen']=='home' and s['camera'] and s['badge']==5 and await page.locator('#feed').is_hidden(),'kéo dở rồi thả: hai màn đi theo ngón tay, trả về màn chụp')
    await drag(cdp,100,300,306,x1=330); await drag(cdp,190,300,600); await page.wait_for_timeout(500); check((await st())['screen']=='home','vuốt ngang hay vuốt xuống thì không mở nhầm')
    await drag(cdp,190,600,430,steps=6,ms=8); await page.wait_for_timeout(700); await ready(); s=await st()
    check(s['screen']=='feed' and s['at']==0 and s['name']=='Nguyệt Anh' and not s['camera'] and s['badge']==0,'vuốt lên: mở bài mới nhất, tắt camera, hết báo bài mới'); await page.wait_for_timeout(1100); await shot('bai-1')
    check(await m('__mock.viewed.join()')=='p0','xem đủ lâu thì báo đã xem một lần')
    # lướt từng bài, video chỉ chạy ở bài đang xem
    await drag(cdp,190,600,260); await page.wait_for_timeout(1500); s=await st(); a=s['video']; await page.wait_for_timeout(400); b=(await st())['video']
    check(s['at']==1 and s['snapped'] and s['name']=='Sơn Đức' and a and a['muted'] and b['time']!=a['time'],'vuốt sang bài sau, video tự chạy không tiếng'); await shot('bai-video')
    await page.click('.post-sound >> visible=true'); await page.wait_for_timeout(300); check(not (await st())['video']['muted'],'bật tiếng'); await page.click('.post-sound >> nth=0'); await page.locator('.post').nth(1).locator('.post-photo').click(position={'x':150,'y':150}); await page.wait_for_timeout(300); check((await st())['video']['paused'],'chạm để dừng video'); await shot('bai-dung')
    await to(2); await ready(); await shot('bai-nhac'); s=await st(); check(s['video'] is None and s['photos']<=6,f"sang bài khác thì tắt video, chỉ giữ {s['photos']} ảnh")
    caps=await m('''[...document.querySelectorAll('.post')].slice(0,10).map(n=>[n.querySelector('.post-caption')?.textContent||'',Boolean(n.querySelector('.mini-disc')),n.querySelector('.post-caption')?.style.background||''])''')
    check(caps[0][0]=='🌸Cà phê sáng với mấy bà bạn' and 'linear-gradient' in caps[0][2] and caps[1][0]=='' and caps[2][1] and caps[3][0]=='🕐10:24' and caps[5][0]=='⛅31°C' and caps[6][0]=='★★★★☆ “Bún chả ngon xỉu”' and caps[7][0]=='Caption kiểu cũ','caption các loại của Locket: thường, nhạc, giờ, thời tiết, đánh giá, kiểu cũ')
    await to(4); await ready(); await shot('bai-rieng'); check((await st())['name']=='Bạn' and 'Chỉ mình tôi' in await page.locator('.post').nth(4).text_content() and await m('document.getElementById("feedReply").classList.contains("off")') and await page.locator('#feedSave').is_enabled(),'bài của mình: ghi rõ chỉ mình tôi, không có thanh trả lời, vẫn lưu được')
    await to(9); await ready(); await shot('bai-dai'); wide=await m('''(()=>{const c=document.querySelectorAll('.post')[9],p=c.querySelector('.post-caption').getBoundingClientRect(),f=c.querySelector('.post-photo').getBoundingClientRect();return p.left>=f.left&&p.right<=f.right&&p.top>f.top&&p.bottom<f.bottom})()'''); check(wide,'caption dài nằm gọn trong ảnh')
    await to(8); await page.wait_for_function('()=>document.querySelectorAll(".post strong")[8].textContent==="Bạn Locket"'); check(True,'người không còn trong danh sách bạn bè vẫn có tên')
    # nhắn tin rồi quay lại đúng chỗ
    await to(5); await page.click('#replyOpen'); await page.click('#replyChat'); await page.wait_for_selector('#chat:not([hidden])'); check(await page.text_content('#chatName')=='huy le','mở trò chuyện với người đăng'); await page.click('#chatBack'); await page.wait_for_timeout(300); s=await st(); check(s['screen']=='feed' and s['at']==5,'lùi lại thì về đúng bài đang xem')
    await under(page,cdp,m,shot,check,wait_title,press,to,ready)
    # bài cũ hơn
    n=s['posts']; await to(n-2,700); s=await st(); check(n==23 and s['posts']>n and s['at']==n-2,f"gần cuối thì tự tải thêm ({n} → {s['posts']})")
    for _ in range(4): await to(400,450)
    await page.wait_for_timeout(400); s=await st(); check(s['posts']==68 and 'cũ nhất' in await page.text_content('.tail'),f"lướt được tới bài cũ nhất ({s['posts']} bài)"); await shot('bai-het'); ids=await m('(()=>{const l=[...document.querySelectorAll(".post:not(.tail)")].map(n=>n.dataset.id);return [new Set(l).size,l.includes("hong")]})()'); check(ids==[68,False],'không trùng bài, bài thiếu ảnh thì bỏ qua')
    # lưới
    await to(20); await page.click('#feedMode'); await page.wait_for_timeout(900); g=await m('''(()=>{const g=document.getElementById('feedGrid'),r=g.getBoundingClientRect(),c=[...g.querySelectorAll('.cell')],now=g.querySelector('[aria-current=true]').getBoundingClientRect();return {cols:new Set(c.map(n=>Math.round(n.getBoundingClientRect().left))).size,wide:g.scrollWidth<=g.clientWidth,n:c.length,near:now.top>r.top&&now.bottom<r.bottom,titles:[...g.querySelectorAll('h4')].map(n=>n.textContent)}})()'''); await shot('bai-luoi')
    check(g['cols']==4 and g['wide'] and g['n']==68 and g['near'] and g['titles'][0]=='Hôm nay' and any(t.startswith('Tháng') for t in g['titles']),f"lưới 4 cột lướt dọc, chia theo ngày tháng {g['titles'][:4]}"); check(await page.locator('.cell:not(.waiting)').count()<60,'chỉ vẽ ô gần chỗ đang xem')
    await page.evaluate('document.getElementById("feedGrid").scrollTop=0'); await page.wait_for_timeout(500); await page.locator('.cell').nth(5).click(); await page.wait_for_timeout(500); check((await st())['at']==5 and await page.locator('#feedGrid').is_hidden(),'chạm một ô thì mở đúng bài')
    # lọc theo người
    await page.click('#feedWho'); await page.wait_for_selector('#feedSheet:not([hidden])'); await shot('bai-chon'); who=await m('[[...document.querySelectorAll("#feedPeople .mate small")].map(n=>n.textContent),new Set([...document.querySelectorAll("#feedPeople .mate")].map(n=>Math.round(n.getBoundingClientRect().left))).size]'); check(who[0][:4]==['Tất cả','Của tôi','Nguyệt Anh','Sơn Đức'] and len(who[0])==13 and who[1]==4,'chọn người: 4 cột, ai mới đăng đứng trước')
    await page.click('#feedPeople .mate:has-text("Nguyệt Anh")'); await page.wait_for_function('()=>document.querySelectorAll(".post:not(.tail)").length===11'); await ready(); s=await st(); names=await m('[...new Set([...document.querySelectorAll(".post:not(.tail) strong")].map(n=>n.textContent))]'); check(s['who']=='Nguyệt Anh' and s['at']==0 and names==['Nguyệt Anh'],'lọc một người: chỉ có bài của người đó')
    await page.click('#feedWho'); await page.click('#feedPeople .mate >> nth=1'); await page.wait_for_function('()=>document.getElementById("feedWhoName").textContent==="Bài của tôi"&&document.querySelectorAll(".post:not(.tail)").length===9'); check(True,'xem bài của mình'); await page.click('#feedWho'); await page.click('#feedPeople .mate >> nth=0'); await page.wait_for_timeout(300)
    # có bài mới khi đang xem
    await to(5); await m('(__mock.feed.splice(0,0,{...__mock.feed[1],id:"moi1",canonical_uid:"moi1",date:new Date().toISOString(),user:"uid-9"}),__mock.feed.splice(3,1))'); keep=(await st())['name']; await page.click('#feedReload'); await page.wait_for_selector('#feedNew:not([hidden])'); s=await st(); check(s['at']==5 and s['name']==keep and '1 bài mới' in await page.text_content('#feedNew'),'có bài mới: giữ nguyên bài đang xem, hiện nút lên đầu'); await shot('bai-moi')
    check(await m('![...document.querySelectorAll(".post")].some(n=>n.dataset.id==="p2")'),'bài bạn bè đã xóa thì biến mất'); await page.click('#feedNew'); await page.wait_for_timeout(900); check((await st())['name']=='lic C','bấm thì lên bài mới nhất')
    # danh sách tới đúng lúc ngón tay đang giữ giữa chừng: không được giật
    await to(6); keep=(await st())['name']; await m('(__mock.feed.unshift({...__mock.feed[2],id:"moi2",canonical_uid:"moi2",date:new Date().toISOString(),user:"uid-9"}),__mock.flags.slowFeed=350)'); await page.click('#feedReload'); await drag(cdp,190,560,430,lift=False); await page.wait_for_timeout(120); top='document.getElementById("feedPages").scrollTop'; a=await m(top); await page.wait_for_timeout(700); b=await m(top); n=(await st())['posts']
    await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':190,'y':556}]}); await page.wait_for_timeout(250); await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await page.wait_for_timeout(1100); s=await st(); await m('__mock.flags.slowFeed=0')
    check(abs(a-b)<2 and s['posts']==n+1 and s['at']==7 and s['snapped'] and s['name']==keep,'bài mới tới lúc đang giữ tay: không giật, thả tay mới chèn, vẫn đúng bài đang xem')
    # vuốt nhanh nhiều bài liền
    await to(0,700); await page.evaluate('document.getElementById("feedNew").hidden=true')
    where='(()=>{const p=document.getElementById("feedPages");return [+(p.scrollTop/p.clientHeight).toFixed(2),p.querySelectorAll(".post:not(.tail)").length]})()'; path=[await m(where)]
    for _ in range(4): await drag(cdp,190,600,260,steps=8,ms=10); await page.wait_for_timeout(520); path.append(await m(where)) # một cú vuốt ngón cái: khoảng 340px
    await page.wait_for_timeout(700); s=await st(); check(s['at']==4 and s['snapped'],f"vuốt nhanh liên tiếp: mỗi lần đúng một bài ({s['at']}) {path}")
    # ảnh: tải thẳng bị chặn thì nhờ phần native tải hộ
    before=await calls('locket-img'); modes['down']=True; r=await m('''(async()=>{const {loadPhoto}=await import('./js/remote.js'),i=new Image();return [await loadPhoto(i,'https://firebasestorage.googleapis.com/v0/b/locket-img/o/users%2Fx%2Fmoments%2Fmoi-tinh.webp?alt=media'),i.src.slice(0,10)]})()'''); check(r==[True,'data:image'] and await calls('locket-img')==before+1 and any('cdn.locketcamera.com' in u for u in seen),'không tải thẳng được ảnh thì thử kho dự phòng rồi nhờ tải hộ'); modes['down']=False
    await m('__mock.flags.offline=true'); modes['down']=True; await page.click('#feedWho'); await page.click('#feedPeople .mate:has-text("Trường")'); await page.wait_for_selector('#feedState .empty'); await shot('bai-loi'); check('Không kết nối được' in await page.text_content('#feedState'),'mất mạng thì báo và cho thử lại')
    await m('__mock.flags.offline=false'); modes['down']=False; await page.click('#feedState button'); await page.wait_for_function('()=>document.querySelectorAll(".post:not(.tail)").length>5'); check(True,'thử lại thì tải được')
    # về màn chụp
    await page.click('#feedShutter'); await page.wait_for_timeout(900); s=await st(); check(s['screen']=='home' and s['camera'] and await page.locator('#feed').is_hidden(),'nút chụp đưa về camera')
    # từ danh sách bạn bè
    await page.click('#friendsOpen'); await shot('bai-ban-be'); await page.click('.friend:has-text("huy le") button:has-text("Xem bài")'); await page.wait_for_function('()=>document.getElementById("feedWhoName").textContent==="huy le"&&document.querySelectorAll(".post:not(.tail)").length>5'); await ready(); await drag(cdp,190,250,640); await page.wait_for_timeout(800); check((await st())['screen']=='home','xem bài từ danh sách bạn bè, vuốt xuống thì về màn chụp')
    await page.click('#menuOpen'); await page.wait_for_timeout(300); await shot('bai-menu'); await page.click('[data-menu=feed]'); await page.wait_for_timeout(500); check((await st())['who']=='Tất cả bạn bè','mở từ menu'); await page.click('#feedClose'); await page.wait_for_timeout(800)
    # các đường lấy bài
    ways=await m('''(async()=>{const {Locket}=await import('./js/locket.js'),f=__mock.flags,out={};const l=new Locket();await l.login('a@b.com','dung-mat-khau',true);
      const go=async(name,set,args={})=>{for(const k of ['feedQuery','feedList','feedLatest','feedFilterMiss','feedEmpty'])delete f[k];Object.assign(f,set);l.feedWay={};try{const a=await l.moments(args);const b=a.next?await l.moments({...args,next:a.next}):null;out[name]=[a.items.length,a.next?.way||'',b?b.items.length:0,new Set([...a.items,...(b?.items||[])].map(p=>p.id)).size,l.feedWay.all||l.feedWay.one]}catch(e){out[name]=e.message}};
      const loi=[];l.feedWay={all:'query'};f.feedQuery=503;try{await l.moments();loi.push('?')}catch(e){loi.push(e.message,l.feedWay.all)}delete f.feedQuery;loi.push((await l.moments()).items.length);out.tam=loi;f.feedQuery=401;l.feedWay={all:'query'};out.b401=[(await l.moments()).items.length,l.feedWay.all];
      await go('query',{});await go('list',{feedQuery:400});await go('latest',{feedQuery:403,feedList:403});await go('none',{feedQuery:403,feedList:403,feedLatest:500});await go('one',{},{from:'uid-3',size:5});await go('oneScan',{feedQuery:400},{from:'uid-3'});await go('oneMiss',{feedFilterMiss:true},{from:'uid-3'});await go('empty',{feedEmpty:true});
      for(const k of ['feedQuery','feedList','feedLatest','feedFilterMiss','feedEmpty'])delete f[k];return out})()''')
    check(ways['query'][:4]==[23,'query',24,47] and ways['list'][:4]==[23,'list',24,47] and ways['latest'][:2]==[8,''] and ways['none']=='Chưa tải được bài (Q403 L403 W500). Thử lại sau nhé.',f'ba đường lấy bài, đường này hỏng thì sang đường kia {ways}')
    check(ways['one'][:4]==[4,'query',5,9] and ways['oneScan'][0]==11 and ways['oneScan'][4]=='list' and ways['oneMiss'][4]=='list' and ways['oneMiss'][0]==11 and ways['empty'][0]==0,'lọc một người: có lọc sẵn, hoặc tự lọc khi máy chủ không cho')
    check(ways['tam']==['Chưa tải được bài (Q503). Thử lại sau nhé.','query',23] and ways['b401']==[23,'list'],f"lỗi nhất thời thì chờ thử lại, không rút ngắn danh sách; bị từ chối thì đổi đường {ways['tam']}")
    # cuối danh sách mà mất mạng: báo một lần, không thử lại dồn dập; Locket từ chối "đã xem" thì không bị đăng xuất
    await page.click('#feedOpen'); await page.wait_for_timeout(700); await page.click('#feedReload'); await page.wait_for_timeout(500); await m('(__mock.flags.offline=true,__mock.log.length=0,0)'); n=(await st())['posts']; await page.click('#feedWho'); await page.click('#feedPeople .mate:has-text("Vannei")'); await page.wait_for_timeout(500); await m('__mock.flags.offline=false'); await page.click('#feedState button'); await page.wait_for_function('()=>document.querySelectorAll(".post:not(.tail)").length>5')
    await m('(async()=>{const {Locket}=await import("./js/locket.js");Locket.prototype.__goc=Locket.prototype.moments;Locket.prototype.moments=function(a={}){if(a.next){window.__lan=(window.__lan||0)+1;return Promise.reject(Object.assign(new Error("Không kết nối được."),{kind:"network"}))}return this.__goc(a).then(p=>({...p,next:{way:"query",date:"x",name:"y"}}))}})()'); await page.click('#feedReload'); await page.wait_for_timeout(400); await to(400,900)
    one=await m('window.__lan'); check(one==1 and 'Không kết nối được' in await page.text_content('.tail'),f'hết mạng ở cuối danh sách: báo một lần, không thử dồn dập ({one} lần)'); await shot('bai-ket'); await page.click('#feedMode'); await page.wait_for_timeout(700); check(await m('window.__lan')==1,'lưới cũng không thử dồn dập'); await m('(async()=>{const {Locket}=await import("./js/locket.js");Locket.prototype.moments=Locket.prototype.__goc})()'); await page.click('#feedReload'); await page.wait_for_timeout(400)
    await page.click('#feedWho'); await page.click('#feedPeople .mate >> nth=0'); await m('(__mock.flags.viewedFails=401,__mock.viewed.length=0,0)'); await page.click('#feedMode'); await to(12,1600); check((await st())['screen']=='feed','Locket từ chối báo đã xem thì vẫn xem tiếp, không bị đăng xuất'); await m('delete __mock.flags.viewedFails'); await page.click('#feedClose'); await page.wait_for_timeout(800)
    # trống
    await m('__mock.flags.feedEmpty=true'); await page.click('#feedOpen'); await page.wait_for_timeout(700); await page.click('#feedReload'); await page.wait_for_function('()=>document.getElementById("feedState").textContent.includes("chưa đăng gì")'); await shot('bai-trong'); check(True,'chưa có bài nào thì nói rõ'); await m('__mock.flags.feedEmpty=false'); await page.click('#feedState button'); await page.wait_for_function('()=>document.querySelectorAll(".post:not(.tail)").length>5'); await page.click('#feedClose'); await page.wait_for_timeout(800)
    raw=await m('localStorage.getItem("feed.v1")'); check('p0' in raw and 'http' not in raw and 'Cà phê' not in raw,'trên máy chỉ lưu mã bài đã xem, không lưu ảnh hay caption')
