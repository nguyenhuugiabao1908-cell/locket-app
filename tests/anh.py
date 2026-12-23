"""Kiểm tra tab Ảnh (bộ lọc màu, chỉnh sáng, mịn da), nút lưu về máy và chọn bạn bè được xem bài. Dùng chung cho run.py và web.py."""
import base64, io, json, re, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
LOOKS=['','min','hong','trong','am','film','hoanghon','mo','matcha','bien','caphe','dentrang']
# màu trung bình của ảnh đang hiện, theo lưới 6×6 ô
MEAN='''()=>{const o=window.__luoi||=Object.assign(document.createElement('canvas'),{width:6,height:6}),x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';const t=Object.assign(document.createElement('canvas'),{width:216,height:216}),y=t.getContext('2d',{willReadFrequently:true});y.imageSmoothingQuality='high';y.drawImage(document.getElementById('stageCanvas'),0,0,216,216);const d=y.getImageData(0,0,216,216).data,out=[];
 for(let v=0;v<6;v++)for(let u=0;u<6;u++){let r=0,g=0,b=0;for(let j=0;j<36;j++)for(let i=0;i<36;i++){const n=((v*36+j)*216+u*36+i)*4;r+=d[n];g+=d[n+1];b+=d[n+2]}out.push([r/1296,g/1296,b/1296])}return out}'''
far=lambda a,b: sum(abs(x-y) for p,q in zip(a,b) for x,y in zip(p,q))/len(a)/3
def picture(data): return Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')
async def seen(page):
    """Ảnh và caption đang thấy trên màn hình, ở cỡ 1080."""
    return picture((await page.evaluate('''()=>{const c=Object.assign(document.createElement('canvas'),{width:1080,height:1080}),x=c.getContext('2d');x.drawImage(document.getElementById('stageCanvas'),0,0);x.drawImage(document.getElementById('pillCanvas'),0,0);return c.toDataURL('image/png')}''')).split(',')[1])
def gap(a,b):
    """Chênh trung bình giữa hai ảnh, thang 255."""
    return sum(ImageStat.Stat(ImageChops.difference(a.resize((270,270)),b.resize((270,270)))).mean)/3
async def slide(page,key,value): await page.evaluate('([k,v])=>{const e=document.querySelector(`#photoSliders [data-tune=${k}]`);e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}',[key,value]); await page.wait_for_timeout(420)

async def looks(page,m,shot,check,press,wait_title):
    """Bắt đầu ở màn chỉnh sửa với một tấm ảnh thường, caption mặc định, không hiệu ứng."""
    await page.click('[data-tab=photo]'); await page.wait_for_timeout(500); await shot('anh-loc'); base=await m(MEAN)
    ids=await m('[...document.querySelectorAll("#looks button")].map(b=>b.dataset.look)'); cols=await m('new Set([...document.querySelectorAll("#looks button")].map(b=>Math.round(b.getBoundingClientRect().left))).size')
    cards=await m('''[...document.querySelectorAll('#looks canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<d.length;i+=4)s=(s*31+d[i]+d[i+1]*3+d[i+2]*7)%1000000007;return s})''')
    check(ids==LOOKS and cols==4 and len(set(cards))==12,f'12 bộ lọc, 4 cột, thẻ nào cũng là ảnh đang chỉnh qua bộ lọc đó {cols} {len(set(cards))}')
    got={}
    for f in LOOKS[1:]: await page.click(f'#looks [data-look="{f}"]'); await page.wait_for_timeout(140); got[f]=await m(MEAN)
    near=[(a,b) for i,a in enumerate(LOOKS[1:]) for b in LOOKS[2+i:] if far(got[a],got[b])<1.2]
    check(all(far(base,v)>2 for v in got.values()) and not near,f'bộ lọc nào cũng đổi màu ảnh, không cái nào giống cái nào {near}'); await shot('anh-dentrang')
    await page.click('#looks [data-look=dentrang]'); await page.click('#photoPart [data-part=tune]'); await slide(page,'mix',100); g=await m(MEAN); check(max(max(p)-min(p) for p in g)<1.5,'kéo độ đậm tới 100 thì đen trắng hẳn'); await slide(page,'mix',0); check(far(await m(MEAN),base)<.2,'độ đậm 0 thì như ảnh gốc'); await page.click('#photoReset'); check(await page.text_content('#photoSliders label:nth-child(1) output')=='80','đặt lại thì về mức ban đầu')
    # chỉnh sáng, ấm khi chưa chọn bộ lọc
    await page.click('#photoPart [data-part=look]'); await page.click('#looks [data-look=""]'); await page.wait_for_timeout(150); check(far(await m(MEAN),base)==0,'chọn Gốc thì trả đúng ảnh ban đầu'); await page.click('#photoPart [data-part=tune]')
    check(await page.locator('#photoSliders [data-tune=mix]').is_disabled() and 'chưa có' in await page.text_content('#photoSliders label:nth-child(1) output'),'chưa chọn bộ lọc thì thanh độ đậm tắt'); light=lambda a: sum(sum(p) for p in a)/108; tone=lambda a: sum(p[0]-p[2] for p in a)/36
    await slide(page,'light',60); up=await m(MEAN); await shot('anh-chinh'); await slide(page,'light',-60); down=await m(MEAN); await slide(page,'light',3); zero=await m(MEAN); check(light(up)>light(base)+12 and light(down)<light(base)-12 and far(zero,base)==0,f'thanh Sáng: {light(down):.0f} < {light(base):.0f} < {light(up):.0f}, gần giữa thì hít về 0')
    await slide(page,'warm',80); hot=await m(MEAN); await slide(page,'warm',-80); cold=await m(MEAN); await slide(page,'warm',0); check(tone(hot)>tone(base)+6 and tone(cold)<tone(base)-6,f'thanh Lạnh – ấm: {tone(cold):.0f} < {tone(base):.0f} < {tone(hot):.0f}')
    # mịn da: hết sần mà viền vẫn nét; chỗ không phải da gần như giữ nguyên. Và thời gian lên màu một tấm 1080
    r=await m('''(async()=>{const L=await import('./js/looks.js'),make=(skin)=>{const c=Object.assign(document.createElement('canvas'),{width:1080,height:1080}),x=c.getContext('2d',{willReadFrequently:true}),i=x.createImageData(1080,1080),d=i.data;let s=11;const next=()=>(s=s*16807%2147483647)/2147483647;
        for(let y=0;y<1080;y+=3)for(let u=0;u<1080;u+=3){const n=(next()-.5)*34;for(let b=0;b<3;b++)for(let a=0;a<3;a++){const k=((y+b)*1080+u+a)*4;d[k]=skin[0]+n;d[k+1]=skin[1]+n;d[k+2]=skin[2]+n;d[k+3]=255}}x.putImageData(i,0,0);x.fillStyle='#2a1a16';x.fillRect(536,0,8,1080);return c};
      const rough=c=>{const d=c.getContext('2d').getImageData(200,200,200,200).data;let a=0,b=0,n=0;for(let i=0;i<d.length;i+=4){a+=d[i];b+=d[i]*d[i];n++}return Math.sqrt(b/n-(a/n)**2)},line=c=>{const d=c.getContext('2d').getImageData(520,500,40,1).data;return d[4*4]-d[20*4]};const out={};
      for(const [name,color] of [['da',[222,178,152]],['cỏ',[96,150,90]]]){const c=make(color),a=rough(c),e=line(c);L.develop(c,{...L.plain(),smooth:100});out[name]=[a,rough(c),e,line(c)]}
      const p=make([222,178,152]),from=performance.now();L.develop(p,{...L.plain(),id:'min'});out.ms=performance.now()-from;return out})()'''); d,c=r['da'],r['cỏ']
    check(d[1]<d[0]*.5 and d[3]>d[2]*.86 and c[1]>c[0]*.75,f'mịn da: da {d[0]:.1f}→{d[1]:.1f}, nét viền còn {d[3]/d[2]:.0%}, cỏ {c[0]:.1f}→{c[1]:.1f}'); check(r['ms']<900,f"lên màu một tấm 1080 mất {r['ms']:.0f} ms")
    # gõ caption khi đang dùng bộ lọc: không phải lên màu lại cả tấm ảnh sau mỗi chữ
    await page.click('#photoPart [data-part=look]'); await page.click('#looks [data-look=min]'); await page.wait_for_timeout(200); want=await m(MEAN); n=await m('''(async()=>{const real=CanvasRenderingContext2D.prototype.putImageData;let n=0;CanvasRenderingContext2D.prototype.putImageData=function(...a){n++;return real.apply(this,a)};const c=document.getElementById('caption'),old=c.value;for(const t of ['x','xy','xyz',old]){c.value=t;c.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,40))}CanvasRenderingContext2D.prototype.putImageData=real;return n})()'''); check(n==0 and await m(MEAN)==want,f'gõ chữ thì không lên màu lại ({n})')
    # kéo ảnh khi đang dùng bộ lọc: thả tay ra là nét, thẻ bộ lọc vẽ lại theo chỗ mới
    await page.click('#photoPart [data-part=crop]'); await page.evaluate('()=>{const z=document.getElementById("zoom");z.value=2;z.dispatchEvent(new Event("input",{bubbles:true}))}'); await page.click('#photoPart [data-part=look]'); await page.click('#looks [data-look=hong]'); await page.wait_for_timeout(150); a=await m(MEAN)
    box=await page.locator('#stage').bounding_box(); await page.mouse.move(box['x']+120,box['y']+60); await page.mouse.down(); await page.mouse.move(box['x']+230,box['y']+100,steps=5); await page.mouse.up(); await page.wait_for_timeout(500); b=await m(MEAN)
    again=await m('''[...document.querySelectorAll('#looks canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<d.length;i+=4)s=(s*31+d[i]+d[i+1]*3+d[i+2]*7)%1000000007;return s})''')
    check(far(a,b)>3 and len(set(again)&set(cards))==0,'kéo căn lại ảnh vẫn được khi có bộ lọc, thẻ bộ lọc vẽ theo'); await page.click('#photoPart [data-part=crop]'); await page.click('#cropReset'); await page.wait_for_timeout(400)
    # đăng: ảnh tải lên đúng màu đang thấy
    await page.click('#photoPart [data-part=look]'); await page.click('#looks [data-look=am]'); await page.wait_for_timeout(200); want=picture((await m('document.getElementById("stageCanvas").toDataURL("image/png")')).split(',')[1]); await page.click('#send'); await page.wait_for_timeout(500); await shot('anh-xacnhan'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
    if await m('Boolean(window.__mock)'): up=picture(await m('__mock.upload')); check(up.size==(1080,1080) and gap(up,want)<3 and gap(up,want)<gap(up,want.convert('L').convert('RGB')),f'ảnh gửi lên đúng màu đang thấy (chênh {gap(up,want):.1f})')
    await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await page.click('#looks [data-look=""]'); await page.click('[data-tab=text]')

def probe(f):
    d=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-count_frames','-of','json',f],capture_output=True,text=True).stdout); v=next(s for s in d['streams'] if s['codec_type']=='video')
    return dict(codec=v['codec_name'],w=v['width'],h=v['height'],frames=int(v['nb_read_frames']),sec=float(d['format']['duration']),size=int(d['format']['size']),audio=[s['codec_name'] for s in d['streams'] if s['codec_type']=='audio'])
async def kept(page,m):
    """Bấm Lưu về máy rồi chờ tệp ra tới bảng chia sẻ của máy."""
    n=await m('__mock.shared.length'); await page.click('#editorSave'); await page.wait_for_function('n=>__mock.shared.length>n',arg=n,timeout=90000); await page.wait_for_function('()=>document.getElementById("modal").hidden'); f=await m('__mock.file'); path='/tmp/luu-'+f['filename'].split('.')[-1]+'.'+f['filename'].split('.')[-1]; open(path,'wb').write(base64.b64decode(f['data'])); return f['filename'],path

async def save(page,m,shot,check,press,wait_title,pick):
    """Bắt đầu ở màn chỉnh sửa: ảnh thường, có caption. Lưu ảnh, bài động; hủy giữa chừng; lưu sau khi đăng."""
    posts=lambda: m('[__mock.log.filter(x=>/postMomentV2|uploadType/.test(x.url)).length,document.getElementById("historyCount").textContent]'); before=await posts()
    want=await seen(page); name,f=await kept(page,m); im=Image.open(f).convert('RGB'); check(name.startswith('khoanh-khac-') and name.endswith('.jpg') and im.size==(1080,1080) and gap(im,want)<1.5,f'lưu ảnh kèm caption, y như đang thấy (chênh {gap(im,want):.2f})')
    await page.click('[data-tab=photo]'); await page.click('#looks [data-look=mo]'); await page.click('[data-tab=frame]'); await pick(page,'meo'); await page.click('#frameMove [data-alive=""]'); await page.wait_for_timeout(250); want=await seen(page); name,f=await kept(page,m); im=Image.open(f).convert('RGB'); check(gap(im,want)<1.5,f'lưu ảnh có khung và bộ lọc (chênh {gap(im,want):.2f})')
    n=await m('__mock.shared.length'); await page.click('#frameMove [data-alive="1"]'); await page.click('#editorSave'); await page.wait_for_selector('#modalActions .cancel'); await shot('luu-dang'); steps=await page.locator('#modalSteps').is_hidden(); await page.wait_for_function('n=>__mock.shared.length>n',arg=n,timeout=90000); f=await m('__mock.file'); open('/tmp/luu-dong.mp4','wb').write(base64.b64decode(f['data'])); v=probe('/tmp/luu-dong.mp4')
    check(f['filename'].endswith('.mp4') and v['codec']=='h264' and v['w']==v['h']==1080 and v['frames']==150 and abs(v['sec']-5)<.1 and steps,f"lưu khung chuyển động thành video: {v['w']}px, {v['frames']} khung, {v['size']/1e6:.1f} MB")
    n=await m('__mock.shared.length'); await page.click('#editorSave'); await page.click('#modalActions .cancel'); await page.wait_for_function('()=>document.getElementById("modal").hidden'); await page.wait_for_timeout(300); check(await m('__mock.shared.length')==n and 'chưa lưu' in await page.text_content('#toast'),'hủy giữa chừng thì không lưu gì')
    await m('__mock.flags.shareBlocked=1'); await page.click('#editorSave'); await wait_title('Video đã sẵn sàng'); await press('Lưu về máy'); await page.wait_for_function('n=>__mock.shared.length===n+1',arg=n); check(True,'Safari đòi chạm lại thì hỏi, không phải làm video lần nữa'); await page.wait_for_function('()=>document.getElementById("modal").hidden')
    check(await posts()==before,'lưu về máy không gửi gì lên Locket, không ghi lịch sử')
    await page.click('[data-tab=frame]'); await pick(page,''); await page.click('[data-tab=photo]'); await page.click('#looks [data-look=""]'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); await page.wait_for_timeout(300); await shot('luu-saudang'); n=await m('__mock.shared.length'); await press('Lưu về máy'); await page.wait_for_function('n=>__mock.shared.length===n+1',arg=n); await wait_title('Đăng thành công rồi nè! 💖'); check(True,'đăng xong lưu được luôn bài đó'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await page.click('[data-tab=text]')

async def booth(page,m,shot,check):
    """Đang ở màn chỉnh sửa với ảnh PhotoBooth: bộ lọc chỉ đổi màu ảnh, khung mẫu giữ nguyên từng điểm."""
    dots='''()=>{const o=Object.assign(document.createElement('canvas'),{width:1080,height:1080}),x=o.getContext('2d',{willReadFrequently:true});x.drawImage(document.getElementById('stageCanvas'),0,0);const d=x.getImageData(0,0,1080,1080).data,out=[];for(let v=6;v<1080;v+=26)for(let u=6;u<1080;u+=26){const i=(v*1080+u)*4;out.push([d[i],d[i+1],d[i+2]])}return out}'''
    await page.click('[data-tab=photo]'); a=await m(dots); await page.click('#looks [data-look=dentrang]'); await page.click('#photoPart [data-part=tune]'); await slide(page,'mix',100); b=await m(dots); await shot('booth-loc'); color=lambda p: max(p)-min(p)
    photo=[(p,q) for p,q in zip(a,b) if color(p)>30 and color(q)<4]; frame=[p for p,q in zip(a,b) if p==q and color(p)>30]; other=[(p,q) for p,q in zip(a,b) if p!=q and color(q)>=12]
    check(len(photo)>len(a)*.2 and len(frame)>len(a)*.1 and len(other)<len(a)*.03,f'PhotoBooth: ảnh thành đen trắng, khung giữ nguyên màu (ảnh {len(photo)}, khung {len(frame)}, lẫn {len(other)} trên {len(a)} điểm)'); await page.click('#photoReset'); await page.click('#photoPart [data-part=look]'); check('khung PhotoBooth giữ nguyên' in await page.text_content('#photoHint'),'nói rõ khung không đổi màu'); await page.click('#looks [data-look=""]'); await page.wait_for_timeout(120); check(await m(dots)==a,'bỏ bộ lọc thì PhotoBooth như cũ')

async def video(page,m,shot,check):
    """Đang ở màn chỉnh sửa với một video 640×360 dài 3 giây, có caption: không có bộ lọc, lưu về máy thì caption in lên video."""
    await page.click('[data-tab=photo]'); await shot('anh-video'); check(await page.locator('#photoPart [data-part=look]').is_disabled() and await page.locator('#cropPart').is_visible() and 'Video giữ nguyên màu' in await page.text_content('#photoHint'),'video thì chỉ có phần Cắt')
    want=await seen(page); name,f=await kept(page,m); v=probe(f); subprocess.run(['ffmpeg','-v','error','-y','-ss','1','-i',f,'-frames:v','1','/tmp/luu-video.png'],check=True); im=Image.open('/tmp/luu-video.png').convert('RGB'); s=im.width/1080; spots=[(400,985),(540,988),(680,985)]
    near=[max(abs(p-q) for p,q in zip(im.getpixel((round(x*s),round(y*s))),want.getpixel((x,y)))) for x,y in spots]; check(name.endswith('.mp4') and v['codec']=='h264' and v['w']==v['h']==360 and abs(v['sec']-3)<.3 and v['frames']>80 and max(near)<45,f"lưu video: {v['w']}px, {v['sec']:.1f} giây, caption nằm trong video {near}"); await page.wait_for_timeout(700); check(await page.text_content('#videoPlay')=='Tạm dừng','lưu xong video vẫn chạy tiếp')

async def friends(page,m,shot,check,press,wait_title):
    """Bắt đầu ở màn chỉnh sửa. Chọn vài người bạn được xem bài."""
    sent=lambda: m('JSON.parse(__mock.log.filter(x=>/postMomentV2/.test(x.url)).at(-1).body).data'); target=lambda: m('document.querySelector("#targets [aria-selected=true]").dataset.target'); was=await target()
    await page.click('#targets [data-target=some]'); await page.wait_for_selector('#sendToSheet:not([hidden])'); await shot('ban-0'); check(await page.locator('#sendToList .pick').count()==11 and await page.locator('#sendToDone').is_disabled(),'bảng chọn có đủ 11 người bạn, chưa tích ai thì chưa bấm Xong được')
    await page.click('#backdrop',position={'x':5,'y':5}); check(await target()==was,'đóng bảng thì giữ nguyên người nhận cũ'); await page.click('#targets [data-target=some]')
    await page.fill('#sendToSearch','nguyet'); await page.wait_for_timeout(100); check(await page.locator('#sendToList .pick').count()==1 and 'Nguyệt Anh' in await page.text_content('#sendToList'),'tìm tên không cần gõ dấu'); await page.click('#sendToList .pick'); await page.fill('#sendToSearch','zzz'); check('Không tìm thấy' in await page.text_content('#sendToState'),'không có ai tên vậy thì báo'); await page.fill('#sendToSearch','')
    await page.click('#sendToList .pick:has-text("Trường")'); check(await page.text_content('#sendToDone')=='Xong · 2 bạn','đếm số bạn đã tích'); await shot('ban-2'); await page.click('#sendToDone'); check(await target()=='some' and await page.text_content('#someLabel')=='2 bạn','chọn xong thì nút ghi số bạn')
    await page.click('#send'); await page.wait_for_timeout(400); await shot('ban-xacnhan'); t=await page.text_content('#modalText'); check('2 bạn được chọn' in await page.text_content('#modalChip') and 'Trường' in t and 'Nguyệt Anh' in t and 'Những bạn khác không thấy' in t,f'hỏi lại có ghi rõ tên: {t}'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); post=await sent()
    check(post['sent_to_self_only'] is False and post['sent_to_all'] is False and sorted(post['recipients'])==['uid-2','uid-3'],f"chỉ gửi cho đúng 2 người: {post['recipients']}"); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # Locket lỡ gửi cho mọi người thì phải nói thật
    await m('__mock.flags.postEveryone=true'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Bài đang hiện với mọi người'); await shot('ban-lo'); await press('Đã hiểu'); await wait_title('Đăng thành công rồi nè! 💖'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await page.click('#targets [data-target=friends]'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); post=await sent(); check(post['sent_to_all'] is True and post['recipients']==[],'Tất cả thì vẫn gửi như cũ, không cảnh báo nhầm'); await m('__mock.flags.postEveryone=false'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # nhớ người đã chọn, bỏ chọn hết
    await page.click('#targets [data-target=some]'); check(await page.text_content('#sendToDone')=='Xong · 2 bạn' and await m('[...document.querySelectorAll("#sendToList .pick")].slice(0,2).every(b=>b.getAttribute("aria-pressed")==="true")'),'lần sau mở ra còn nhớ, người đã chọn đứng đầu'); await page.click('#sendToClear'); check(await page.locator('#sendToDone').is_disabled(),'bỏ chọn hết'); await page.click('#backdrop',position={'x':5,'y':5}); await page.click(f'#targets [data-target={was}]')
    names=await m('JSON.parse(localStorage.getItem("history.v1")).filter(r=>r.recipient==="some").map(r=>[r.crowd.count,r.crowd.names.length])'); check(names==[[2,2],[2,2]],f'lịch sử ghi nhóm bạn đã chọn {names}')

async def sample():
    """Tính màu mẫu tests/loc-mau.json bằng Chromium, từ đúng đoạn mã mà tests/webkit-anh.swift chạy trên WebKit."""
    import time
    from playwright.async_api import async_playwright
    here=Path(__file__).resolve().parent; js=re.search(r'let script = """\n(.*?)\n"""',(here/'webkit-anh.swift').read_text(encoding='utf-8'),re.S).group(1); old=here/'loc-mau.json'
    server=subprocess.Popen([sys.executable,'-m','http.server','8798','--bind','127.0.0.1','-d',str(here.parent/'www')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(); page=await b.new_page(); await page.goto('http://127.0.0.1:8798/version.json'); r=await page.evaluate('async sample=>{'+js+'}',old.read_text() if old.exists() else ''); await b.close()
    finally: server.terminate()
    print('chênh với mẫu cũ:',r['colors'] or 'chưa có','; không đổi màu:',r['flat'] or 'không có','\nmili giây:',r['cost'],'\n'+r['place'],'\n'+r['video'],r['good']); old.write_text(r['grids'])

if __name__=='__main__':
    import asyncio; asyncio.run(sample())
