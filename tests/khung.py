"""Kiểm tra tab Khung (khung có hình cho caption, đứng yên và chuyển động) và các hiệu ứng mềm. Dùng chung cho run.py và web.py."""
import base64, io, json, re, sys
from pathlib import Path
from PIL import Image, ImageChops
FRAMES=['santa','tuanloc','nolua','tho','gau','vit','hoa','banh','thu','len','tra','bong','phao','decon','longden','thong','den','qua','cau','lixi','cuon','meo','may']
INK='''()=>{const o=window.__muc||=Object.assign(document.createElement('canvas'),{width:1080,height:1080}),x2=o.getContext('2d',{willReadFrequently:true});x2.clearRect(0,0,1080,1080);x2.drawImage(document.getElementById('pillCanvas'),0,0);const d=x2.getImageData(0,0,1080,1080).data;let l=1080,t=1080,r=-1,b=-1,sum=0;
 for(let y=0;y<1080;y+=2)for(let x=0;x<1080;x+=2){const i=(y*1080+x)*4;if(d[i+3]>24){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;sum=(sum*31+d[i]+d[i+1]*3+d[i+2]*7)%1000000007}}return {l,t,r,b,sum}}'''
async def pick(page,name):
    await page.click(f'#frames [data-frame="{name}"]'); await page.wait_for_timeout(450)

async def run(page,m,shot,check,press,wait_title):
    """Bắt đầu và kết thúc ở màn chỉnh sửa: ảnh ngang, có caption, caption kiểu mặc định, không hiệu ứng, không nhạc."""
    sent=lambda: m('JSON.parse(__mock.log.filter(x=>/postMomentV2/.test(x.url)).at(-1).body).data')
    colors=lambda: m('[getComputedStyle(document.getElementById("startDot")).backgroundColor,getComputedStyle(document.getElementById("endDot")).backgroundColor,getComputedStyle(document.getElementById("pill")).color]')
    look=await colors(); plain=await m(INK); await page.click('[data-tab=frame]'); await page.wait_for_timeout(900); await shot('khung-0')
    cols=await m('new Set([...document.querySelectorAll("#frames button")].map(b=>Math.round(b.getBoundingClientRect().left))).size'); wide=await m('(()=>{const p=document.querySelector(".panels");return p.scrollWidth<=p.clientWidth+1&&p.scrollHeight>p.clientHeight})()')
    order=await m('[...document.querySelectorAll("#frames button")].map(b=>b.dataset.frame)'); check(order==['',*FRAMES] and cols==4 and wide,'23 khung và mặc định, 4 cột, lướt xuống'); check(await page.locator('#frames .is-new').count()==15,'15 khung mới có chấm đánh dấu'); even=await m('[...document.querySelectorAll("#frames button")].map(b=>Math.round(b.getBoundingClientRect().height))'); check(len(set(even))==1,f'tên khung nằm gọn một dòng, thẻ cao bằng nhau {set(even)}'); check(await page.locator('#frameMove button').first.is_disabled() and await page.get_attribute('#frames [data-frame=""]','aria-pressed')=='true','chưa chọn khung thì chưa bật Chuyển động')
    drawn=await m('''(async()=>{const p=document.querySelector('.panels'),out=[];for(const c of document.querySelectorAll('#frames canvas')){c.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,140));const o=Object.assign(document.createElement('canvas'),{width:c.width,height:c.height}),x=o.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>200;out.push(n/(c.width*c.height))}p.scrollTop=0;return out})()'''); check(len(drawn)==24 and min(drawn)>.08,'thẻ khung nào cũng có hình xem trước khi lướt tới')
    # từng khung: có hình, nằm gọn trong ảnh, chuyển động thật; đứng yên thì không nhúc nhích
    seen=set(); bad=[]; large=[]
    for f in FRAMES:
        await pick(page,f); a=await m(INK); await page.wait_for_timeout(260); b=await m(INK)
        await page.click('#frameMove button[data-alive=""]'); await page.wait_for_timeout(120); c=await m(INK); await page.wait_for_timeout(260); d=await m(INK); await page.click('#frameMove button[data-alive="1"]')
        seen.add(c['sum']); inside=all(k['l']>2 and k['t']>2 and k['r']<1076 and k['b']<1076 for k in (a,b,c))
        if not(a['sum']!=b['sum'] and c==d and inside): bad.append((f,a,b,c,d))
        w,h=c['r']-c['l'],c['b']-c['t']; large+=[(f,w,h)]*(w>640 or h>290 or w*h>1080*1080*.15)
    check(not bad and len(seen)==23,f'23 khung khác nhau, chuyển động thật, đứng yên thì đứng yên {bad[:1] or ""}'); check(not large,f'khung ôm sát chữ, caption một dòng chỉ chiếm chưa tới 15% ảnh {large}')
    await moving(page,m,shot,check)
    # caption dài vẫn gọn trong ảnh
    await page.click('[data-tab=text]'); await page.fill('#caption','Cuối tuần này cả nhà mình cùng nhau đi chơi thật xa rồi chụp thật nhiều ảnh gửi cho mọi người xem nhé '*3); await page.click('[data-tab=frame]'); bad=[]
    for f in FRAMES:
        await pick(page,f); a=await m(INK)
        if not(a['l']>2 and a['t']>2 and a['r']<1076 and a['b']<1076): bad.append((f,a))
    check(not bad,f'caption dài 300 chữ vẫn nằm gọn trong ảnh {bad}'); await page.click('[data-tab=text]'); await page.fill('#caption','Đi chơi cuối tuần'); await page.click('[data-tab=frame]')
    # màu: khung mang màu riêng, đổi được, chọn lại thì về màu gốc, bỏ khung thì trả màu cũ
    await pick(page,'lixi'); own=await colors(); await page.click('[data-tab=color]'); await page.click('#gradients button[title="Xanh biển"]'); await page.wait_for_timeout(200); blue=await colors(); await shot('khung-mau'); await page.click('[data-tab=frame]'); await pick(page,'lixi'); back=await colors()
    check(own!=look and blue[0]!=own[0] and back==own,'khung có màu riêng, đổi được, chọn lại thì về màu gốc')
    # đứng yên: vẫn là ảnh, không gửi chữ lần nữa
    await page.click('#frameMove button[data-alive=""]'); check('in thẳng lên ảnh' in await page.text_content('#frameHint'),'đứng yên thì vẫn là ảnh'); await shot('khung-lixi')
    await page.click('#send'); await page.wait_for_timeout(500); check(await page.locator('#modalNote').is_hidden() or 'video' not in await page.text_content('#modalNote'),'xác nhận không nhắc video'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); post=await sent()
    check(post['overlays']==[] and 'video_url' not in post,'khung đứng yên: gửi ảnh, chữ nằm trong ảnh'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # chuyển động: video 5 giây
    await pick(page,'thong'); await page.click('#frameMove button[data-alive="1"]'); await page.wait_for_timeout(900); await shot('khung-thong'); check('video 5 giây' in await page.text_content('#frameHint'),'chuyển động thì nói rõ gửi dạng video')
    await page.click('#send'); await page.wait_for_timeout(700); check('video 5 giây' in await page.text_content('#modalNote'),'xác nhận nói rõ gửi dạng video'); await shot('khung-xacnhan'); await press('Đăng ngay'); await page.wait_for_selector('#modalActions .cancel'); await page.wait_for_timeout(900); await page.screenshot(path='/tmp/shot-khung-ghep.png'); await wait_title('Đăng thành công rồi nè! 💖')
    w=await m('({f:__mock.lastWriter.frames,w:__mock.lastWriter.width,s:__mock.lastWriter.sample})'); post=await sent(); ims=[Image.open(io.BytesIO(base64.b64decode(v))).convert('RGB') for v in w['s'].values()]
    open('/tmp/khung-hinh.jpg','wb').write(base64.b64decode(list(w['s'].values())[0])); moved=len(ims)<2 or max(ImageChops.difference(ims[0],ims[1]).convert('L').getextrema())>60
    check(w['f']==150 and w['w']==1080 and moved and post['overlays']==[] and 'video_url' in post,f"khung chuyển động: video {w['f']} khung {w['w']}px, chữ nằm trong video"); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # chưa có caption thì khung không hiện, bài vẫn là ảnh thường
    await page.click('[data-tab=text]'); await page.fill('#caption',''); await page.click('[data-tab=frame]'); await page.wait_for_timeout(200); check('Nhập caption' in await page.text_content('#frameHint') and (await m(INK))['r']==-1,'chưa nhập caption thì nhắc'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); post=await sent(); check('video_url' not in post and post['overlays']==[],'không có caption thì gửi ảnh thường'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # về mặc định: trả lại màu cũ, caption lại do Locket hiện
    await page.click('[data-tab=text]'); await page.fill('#caption','Đi chơi cuối tuần'); await page.click('[data-tab=frame]'); await pick(page,''); await page.wait_for_timeout(200); check(await colors()==look and await page.get_attribute('#fonts [data-font=""]','aria-pressed')=='true','bỏ khung thì trả lại màu và phông cũ')
    await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); post=await sent(); check(post['overlays'] and post['overlays'][0]['data']['text']=='Đi chơi cuối tuần' and 'video_url' not in post,'caption mặc định vẫn gửi như cũ'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')

async def moving(page,m,shot,check):
    """Đổi cỡ và kéo khung đi chỗ khác ngay trên ảnh."""
    size=lambda k: (k['r']-k['l'],k['b']-k['t']); step=lambda n: page.click(f'#frameSize [data-step="{n}"]')
    await pick(page,'tho'); await page.click('#frameMove button[data-alive=""]'); await page.wait_for_timeout(120); a=await m(INK); await step(1); await step(1); await page.wait_for_timeout(120); b=await m(INK); await shot('khung-to')
    for _ in range(6):
        if await page.locator('#frameSize [data-step="-1"]').is_enabled(): await step(-1)
    await page.wait_for_timeout(120); c=await m(INK); check(size(b)[0]>size(a)[0]*1.2 and size(c)[0]<size(a)[0]*.8 and await page.locator('#frameSize [data-step="-1"]').is_disabled(),f'nút − và + đổi cỡ khung {size(c)} {size(a)} {size(b)}'); await pick(page,'tho'); await page.wait_for_timeout(120); check(await m(INK)==a,'chọn lại khung thì về cỡ ban đầu')
    box=await page.locator('#stage').bounding_box(); k=box['width']/1080; photo=await m('document.getElementById("stageCanvas").toDataURL()'); mid=lambda q: ((q['l']+q['r'])/2,(q['t']+q['b'])/2)
    async def drag(x1,y1,x2,y2,hold=None):
        await page.mouse.move(box['x']+x1*k,box['y']+y1*k); await page.mouse.down(); await page.mouse.move(box['x']+x2*k,box['y']+y2*k,steps=6)
        if hold: await page.wait_for_timeout(120); await page.screenshot(path=f'/tmp/shot-{hold}.png')
        await page.mouse.up(); await page.wait_for_timeout(150)
    x,y=mid(a); await drag(x,y+30,x-160,y-470,'khung-keo'); b=await m(INK); u,v=mid(b); check(abs(u-(x-160))<6 and abs(v-(y-500))<6 and abs(size(b)[0]-size(a)[0])<5 and abs(size(b)[1]-size(a)[1])<5 and await m('document.getElementById("stageCanvas").toDataURL()')==photo,f'kéo khung thì khung đi theo tay, ảnh đứng yên ({u-x:.0f}, {v-y:.0f}) {size(a)} {size(b)}')
    await drag(u,v+20,-400,-400); b=await m(INK); check(b['l']<60 and b['t']<60 and abs(size(b)[0]-size(a)[0])<14 and abs(size(b)[1]-size(a)[1])<14,f"kéo quá mép thì dừng lại trong ảnh ({b['l']}, {b['t']})"); u,v=mid(b); await drag(u,v+20,x+9,y+20-8); b=await m(INK); check(b==a,'kéo về gần chỗ cũ thì hít đúng vào chỗ đó')
    await drag(x,y+30,x+140,y-300); await page.click('#frameMove button[data-alive="1"]'); await page.wait_for_timeout(200); b=await m(INK); await page.click('[data-tab=text]'); await page.fill('#caption','Đi chơi cuối tuần nha'); await page.wait_for_timeout(150); c=await m(INK); await page.fill('#caption','Đi chơi cuối tuần'); await page.click('[data-tab=frame]'); check(abs(mid(c)[1]-mid(b)[1])<40 and mid(c)[0]>x+60,'gõ thêm chữ thì khung vẫn ở chỗ đã kéo'); await pick(page,'tho'); await page.click('#frameMove button[data-alive=""]'); await page.wait_for_timeout(120); check(await m(INK)==a,'chọn lại khung thì về chỗ ban đầu'); await page.click('#frameMove button[data-alive="1"]')
    # chạm ngoài khung thì vẫn là kéo ảnh
    await drag(300,300,420,300); check(await m('document.getElementById("stageCanvas").toDataURL()')!=photo and await m('document.getElementById("frameHint").textContent.includes("Kéo khung")'),'kéo chỗ khác thì vẫn là căn ảnh')

async def effects(page,m,shot,check):
    """Đang ở màn chỉnh sửa, có caption mặc định. Hiệu ứng mới: có hình, chuyển động, chạy lặp khít 5 giây ở mọi mức tốc độ, thấy được cả trên nền nhạt."""
    await page.click('[data-tab=motion]'); await page.wait_for_timeout(500); await shot('fx-0'); n=await page.locator('#effects button').count(); fresh=await page.locator('#effects .is-new').count(); high=await m('[...new Set([...document.querySelectorAll("#effects button")].map(b=>Math.round(b.getBoundingClientRect().height)))]')
    check(n==28 and fresh==13 and len(high)==1,f'27 hiệu ứng và Tắt, 13 cái mới có chấm đánh dấu, thẻ cao bằng nhau {n} {fresh} {high}')
    r=await m('''(async()=>{const M=await import('./js/motion.js'),bad=[],c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});
      const snap=(id,w,h,t,cfg,full,pale)=>{if(c.width!==w||c.height!==h){c.width=w;c.height=h}x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.fillStyle=pale?'#fff4f6':'#8a6fd0';x.fillRect(0,0,w,h);M.drawParticles(x,w,h,t,{...M.defaults(),effect:id,...cfg},full,pale);return x.getImageData(0,0,w,h).data};
      const far=(a,b,over=6)=>{let n=0;for(let i=0;i<a.length;i+=16)n+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>over;return n/(a.length/16)};
      for(const id of M.FRESH_EFFECTS){
        for(const [w,h,full,pale] of [[620,112,false,false],[620,112,false,true],[1080,1080,true,false],[200,92,false,false]]){const none=snap('',w,h,0,{},full,pale),a=snap(id,w,h,0.4,{},full,pale),b=snap(id,w,h,5.4,{},full,pale),d=snap(id,w,h,1.9,{},full,pale);
          if(far(a,b)>.002)bad.push([id,w,'không khít vòng',far(a,b)]);if(far(a,d,12)<.002)bad.push([id,w,'đứng im',far(a,d,12)]);if(Math.max(far(none,a,pale?24:12),far(none,d,pale?24:12))<.004)bad.push([id,w,pale?'mờ trên nền nhạt':'không thấy',far(none,a,12),far(none,d,12)])}
        for(const cfg of [{speed:50},{speed:200},{density:8},{density:56},{size:50},{size:200},{opacity:10},{light:30},{speed:135,density:41,size:160}]){const a=snap(id,620,112,0,cfg,false,false),b=snap(id,620,112,5,cfg,false,false);if(far(a,b)>.004)bad.push([id,JSON.stringify(cfg),far(a,b)])}
      }
      return bad})()'''); check(not r,f'13 hiệu ứng mới: có hình, chuyển động, lặp khít 5 giây {r[:4]}')
    seen=set(); still=[]
    for f in ['bongbong','canhhoa','domdom','kimtuyen','cucquang','saobang','phaohoa','phaogiay','buom','longvu','timbay','notnhac','maytroi']:
        await page.click(f'#effects [data-effect={f}]'); await page.wait_for_timeout(160); a=await m(INK); await page.wait_for_timeout(330); b=await m(INK); seen.add(a['sum']); still+=[f]*(a['sum']==b['sum'])
    check(len(seen)==13 and not still,f'chọn hiệu ứng nào thì caption chạy hiệu ứng đó {still}'); await shot('fx-moi'); await page.click('#effectArea [data-area=full]'); await page.click('#effects [data-effect=canhhoa]'); await page.wait_for_timeout(500); await shot('fx-canhhoa'); a=await m(INK); check(a['t']<200 and a['l']<120 and a['r']>960,'chọn Cả ảnh thì hiệu ứng phủ cả tấm'); await page.click('#effectArea [data-area=caption]'); await page.click('#effects [data-effect=""]')

async def sample():
    """Vẽ bản mẫu tests/khung-mau.jpg bằng Chromium, từ đúng đoạn mã mà tests/webkit-khung.swift chạy trên WebKit."""
    import subprocess, time
    from playwright.async_api import async_playwright
    here=Path(__file__).resolve().parent; js=re.search(r'let script = """\n(.*?)\n"""',(here/'webkit-khung.swift').read_text(encoding='utf-8'),re.S).group(1)
    server=subprocess.Popen([sys.executable,'-m','http.server','8798','--bind','127.0.0.1','-d',str(here.parent/'www')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(); page=await b.new_page(); await page.goto('http://127.0.0.1:8798/version.json')
            old=here/'khung-mau.jpg'; r=await page.evaluate('async sample=>{'+js+'}',base64.b64encode(old.read_bytes()).decode() if old.exists() else ''); await b.close()
    finally: server.terminate()
    print(r['booth']); print(r['count'],'ô; mili giây mỗi hình:',r['cost'],'\nkhông hiện:',r['blank'] or 'không có','\nchênh với bản mẫu cũ:',r['far'] or 'chưa có')
    Image.open(io.BytesIO(base64.b64decode(r['image']))).save(old,quality=80)

if __name__=='__main__':
    import asyncio; asyncio.run(sample())
