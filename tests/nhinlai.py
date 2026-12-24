"""Kiểm tra màn Nhìn lại: gom bài cả năm, chọn ảnh, xem thử, lưu và đăng phim. Dùng chung cho run.py và web.py."""
import base64, datetime, io, json, random
from pathlib import Path
from PIL import Image, ImageStat
from anh import film, gap, grab, probe
YEAR=(lambda now: now.year-1 if now.month<3 else now.year)(datetime.datetime.now())
def year():
    """Một năm bài đăng mẫu, mới nhất ở đầu: (mã, người đăng, thời điểm, chỉ mình tôi, caption). Có bài của bạn bè và bài của năm trước lẫn vào."""
    r=random.Random(7); now=datetime.datetime.now()-datetime.timedelta(minutes=5); caps=['Hôm nay thật xinh ✨','','','Đà Lạt lạnh quá trời','','Cuối tuần của tụi mình','','','Trà sữa với nhỏ bạn thân 🧋','','','']; times=[]
    for month,n in enumerate([12,9,14,18,11,22,31,26,17,19,15,20],1):
        for _ in range(n): times.append(datetime.datetime(YEAR,month,r.randint(1,28),r.choice([8,12,18,20,21,21,21,22]),r.randint(0,59),r.randint(0,59)))
    times=sorted((t for t in times if t<now),reverse=True); rows=[(f'n{i}','uid-3' if i%9==8 else 'uid-me',t,i%11==5,caps[i%12]) for i,t in enumerate(times)]
    return rows+[(f'cu{i}','uid-me',datetime.datetime(YEAR-1,12,28-i%25,12,0),False,'') for i in range(90)]
def truth(rows):
    """Các con số đúng, tính riêng bằng Python để đối chiếu."""
    t=[x[2] for x in rows if x[1]=='uid-me' and x[2].year==YEAR]; bars=[sum(x.month==k for x in t) for k in range(1,13)]; hours=[sum(x.hour==h for x in t) for h in range(24)]; days=sorted({x.date() for x in t}); best=run=1
    for a,b in zip(days,days[1:]): run=run+1 if (b-a).days==1 else 1; best=max(best,run)
    return dict(total=len(t),bars=bars,best=bars.index(max(bars)),hour=hours.index(max(hours)),days=len(days),streak=best)
def photo(color,taken=None,size=(900,1200)):
    """Một tấm ảnh như chụp từ máy, có thể ghi kèm ngày chụp."""
    im=Image.new('RGB',size,color); buf=io.BytesIO(); exif=Image.Exif()
    if taken: exif.get_ifd(0x8769)[0x9003]=taken
    im.save(buf,'JPEG',exif=exif) if taken else im.save(buf,'PNG'); return buf.getvalue()
FILL='''rows=>{const f=__mock.feed;__mock.oldFeed||=[...f];f.length=0;for(const [id,user,date,self,text] of rows)f.push({id,canonical_uid:id,user,date,thumbnail_url:`https://firebasestorage.googleapis.com/v0/b/locket-img/o/users%2F${user}%2Fmoments%2F${id}.webp?alt=media&token=t`,md5:'x',sent_to_all:!self,sent_to_self_only:self,overlays:text?[{overlay_type:'caption',alt_text:text,data:{type:'standard',text,text_color:'#FFFFFFE6',background:{colors:[]}}}]:[]})}'''
STATE='''()=>({step:document.getElementById('recap').dataset.step,count:document.getElementById('recapCount').textContent,cells:document.querySelectorAll('#recapGrid .cell').length,on:document.querySelectorAll('#recapGrid .cell[aria-pressed=true]').length,main:document.getElementById('recapMain').disabled,time:document.getElementById('recapTime').textContent})'''
SHOT='''()=>document.getElementById('recapCanvas').toDataURL('image/png').split(',')[1]'''
async def film_ready(page): await page.wait_for_function('()=>document.getElementById("recap").dataset.step==="film"&&document.getElementById("modal").hidden',timeout=90000)
async def frame(page,seek=None):
    if seek is not None: await page.evaluate('v=>{const s=document.getElementById("recapSeek");s.value=v;s.dispatchEvent(new Event("input",{bubbles:true}))}',seek); await page.wait_for_timeout(60)
    return Image.open(io.BytesIO(base64.b64decode(await page.evaluate(SHOT)))).convert('RGB')
async def pick(page,ids):
    await page.click('#recapNone')
    for i in ids: await page.evaluate('id=>document.querySelector(`#recapGrid .cell[data-id="${id}"]`).click()',i)
async def show(page,ids):
    """Chọn đúng những ảnh này rồi mở phim."""
    await pick(page,ids); await page.click('#recapMain'); await film_ready(page)

async def run(page,m,shot,check,press,wait_title):
    """Bắt đầu ở màn chụp của app giả lập."""
    rows=year(); real=truth(rows); mine=[x for x in rows if x[1]=='uid-me' and x[2].year==YEAR]; state=lambda: page.evaluate(STATE); back=lambda: page.click('#recapClose')
    await page.evaluate(FILL,[[i,u,t.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'),s,c] for i,u,t,s,c in rows])
    # tệp ảnh giả đi qua phần native: mỗi bài một màu, để nhận ra từng tấm trong phim
    await m('''(()=>{const old=__mock.oldRequest||=__testNative.request;__testNative.request=async o=>{const hit=o.binary&&!__mock.flags.fileGone&&/moments%2F(n|cu)(\\d+)/.exec(o.url);if(!hit)return old.call(__testNative,o);await new Promise(r=>setTimeout(r,__mock.flags.slowFile||0));const c=Object.assign(document.createElement('canvas'),{width:300,height:300}),x=c.getContext('2d');x.fillStyle=`hsl(${hit[2]*47%360} 75% 55%)`;x.fillRect(0,0,300,300);return {status:200,headers:{'Content-Type':'image/jpeg'},data:c.toDataURL('image/jpeg').split(',')[1]}}})()''')
    check(await m('document.getElementById("menuOpen").classList.contains("is-new")'),'nút Menu có chấm báo mục mới'); await page.click('#menuOpen'); await shot('nl-menu'); check(await page.text_content('#recapOpen strong')==f'Nhìn lại {YEAR}','Menu có mục Nhìn lại đúng năm')
    # mạng lỗi lúc gom bài: báo rõ, bấm thử lại là chạy tiếp
    await m('(__mock.flags.offline=true,0)'); await page.click('#recapOpen'); await page.wait_for_selector('#recapWait .soft'); check('Mạng' in await page.text_content('#recapWait'),'mất mạng thì báo và cho thử lại'); await m('(__mock.flags.offline=false,__mock.log.length=0)'); await page.click('#recapWait .soft'); await page.wait_for_function('()=>document.getElementById("recap").dataset.step==="pick"'); await page.wait_for_timeout(500)
    s=await state(); calls=await m('__mock.log.filter(x=>x.url.endsWith(":runQuery")).length'); await shot('nl-chon'); check(s['cells']==len(mine)==real['total'] and s['on']==24,f"gom đủ {s['cells']} bài của mình trong năm, bỏ bài bạn bè và năm trước, tự chọn {s['on']} ảnh"); check(calls==-(-(real['total']+1)//60),f'lướt vừa đủ {calls} trang rồi dừng, không lục hết năm trước')
    on=await m('[...document.querySelectorAll("#recapGrid .cell[aria-pressed=true]")].map(c=>c.dataset.id)'); by={i:(t,h) for i,u,t,h,c in rows}; check(len({by[i][0].month for i in on})==12 and not any(by[i][1] for i in on),'tự chọn: tháng nào cũng có mặt, không lấy bài chỉ mình tôi'); check(not await m('document.getElementById("menuOpen").classList.contains("is-new")'),'mở một lần rồi thì hết chấm')
    got=await page.evaluate('async t=>(await import("./js/recap.js")).tally(t)',[x[2].isoformat() for x in mine]); check(got==real,f"số liệu khớp với cách tính riêng: {real['total']} bài, tháng {real['best']+1}, chuỗi {real['streak']} ngày, {real['hour']} giờ")
    # chọn bớt, chọn thêm, trần và sàn
    ids=[x[0] for x in reversed(mine)]; await pick(page,ids[:3]); s=await state(); check(s['main'] and 'ít nhất 4' in s['count'],'dưới 4 ảnh thì chưa làm phim được'); await pick(page,ids[:41]); s=await state(); check(s['on']==40 and 'nhiều nhất 40' in await page.text_content('#toast'),'trần 40 ảnh, quá thì nhắc'); await page.click('#recapAuto'); check((await state())['on']==24,'Chọn giúp mình trả lại 24 ảnh')
    await page.select_option('#recapSpan','t6'); await page.wait_for_timeout(200); s=await state(); july=[x for x in mine if x[2].month==7]; check(s['cells']==len(july) and 'Tuần' in await page.text_content('#recapGrid h4'),f"xem riêng tháng 7: {s['cells']} bài, chia theo tuần"); await page.click('#recapMain'); await film_ready(page); check('tháng 7' in await page.text_content('#recapTitle'),'phim của riêng một tháng'); await page.click('#recapStage'); await frame(page,60); await shot('nl-thang'); await back(); await page.select_option('#recapSpan','nam')
    # ảnh từ máy: có ngày chụp thì về đúng tháng, không có thì để riêng
    await page.click('#recapNone'); await page.set_input_files('#recapInput',files=[{'name':'a.jpg','mimeType':'image/jpeg','buffer':photo((10,200,60),f'{YEAR}:03:08 10:20:30')},{'name':'b.png','mimeType':'image/png','buffer':photo((230,30,200))},{'name':'c.jpg','mimeType':'image/jpeg','buffer':photo((20,60,230),f'{YEAR-3}:05:01 08:00:00')}]); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("Đã thêm 3 ảnh")')
    heads=await m('[...document.querySelectorAll("#recapGrid section")].map(s=>[s.querySelector("h4").textContent,[...s.querySelectorAll(".cell")].filter(c=>c.dataset.id.startsWith("may-")).map(c=>c.dataset.id.slice(4,9))])'); check([h[1] for h in heads if h[1]]==[['a.jpg'],['b.png','c.jpg']] and heads[2][0].startswith('Tháng 3') and heads[-1][0]=='Ảnh từ máy' and (await state())['on']==3,f"ảnh từ máy: có ngày chụp thì vào đúng tháng, không rõ thì để riêng {[h for h in heads if h[1]]}")
    # phim: chạy, dừng, tua, đổi kiểu, đổi nhịp, bớt số liệu
    few=[ids[0],ids[40],ids[90]]; own=await m('[...document.querySelectorAll("#recapGrid .cell")].map(c=>c.dataset.id).filter(i=>i.startsWith("may-a"))'); await show(page,few+own); await page.wait_for_timeout(1200); a=await frame(page); await page.wait_for_timeout(700); b=await frame(page); check(gap(a,b)>.4,'phim chạy ngay khi mở'); await page.click('#recapStage'); a=await frame(page); await page.wait_for_timeout(500); check(gap(a,await frame(page))==0 and await m('document.getElementById("recapStage").classList.contains("paused")'),'chạm vào phim thì dừng')
    length=lambda s: (lambda t: int(t[0])*60+int(t[1]))(s['time'].split(' / ')[1].split(':')); full=length(await state()); im=await frame(page,1000*(3.1+1)/full); c=im.getpixel((360,250)); check(max(c)-min(c)>60,f'cảnh đầu là tấm ảnh thứ nhất {c}'); await shot('nl-phim')
    k=await frame(page,1000*2.6/full); await page.click('#recapThemes [data-theme=dem]'); await page.wait_for_timeout(500); n=await frame(page); check(ImageStat.Stat(n).mean[0]<ImageStat.Stat(k).mean[0]-60,'đổi kiểu Đêm sao thì nền tối hẳn, giữ nguyên chỗ đang xem'); await shot('nl-dem')
    await page.click('#recapPace [data-pace="1.3"]'); await page.wait_for_timeout(300); slow=length(await state()); await page.click('#recapPace [data-pace="0.72"]'); await page.wait_for_timeout(300); fast=length(await state()); await page.click('#recapFacts'); await page.wait_for_timeout(300); less=length(await state()); check(slow>full>fast>less and fast-less in (4,5),f'nhịp chậm {slow} giây, vừa {full}, nhanh {fast}; bỏ số liệu còn {less}')
    await page.fill('#recapName','Bé Na'); await page.wait_for_timeout(700); x=await frame(page,1000*2.6/less); await page.fill('#recapName',''); await page.wait_for_timeout(700); y=await frame(page); check(gap(x.crop((220,610,500,710)),y.crop((220,610,500,710)))>4,'đổi tên thì chữ trên phim đổi theo, xóa thì không còn nhãn tên'); await page.fill('#recapName','Bảo'); await page.wait_for_timeout(500)
    # hủy giữa chừng, rồi lưu về máy
    await m('(__mock.file=null,0)'); await page.click('#recapSecond'); await page.wait_for_selector('#modalActions .cancel'); await page.wait_for_timeout(500); await shot('nl-lam'); await page.click('#modalActions .cancel'); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("Đã hủy")&&document.getElementById("modal").hidden'); check(await m('!__mock.file') and not await m('document.getElementById("recapStage").classList.contains("paused")'),'hủy thì không lưu gì, phim chạy tiếp')
    await page.click('#recapSecond'); await page.wait_for_function('()=>__mock.file',timeout=200000); f=await m('__mock.file'); Path('/tmp/nhinlai-luu.mp4').write_bytes(base64.b64decode(f['data'])); v=probe('/tmp/nhinlai-luu.mp4'); check(f['filename']==f'NhinLai{YEAR}_Bao.mp4' and v['w']==v['h']==1080 and abs(v['sec']-less)<1.1 and v['sec']<60 and not v['audio'] and v['codec']=='h264',f"lưu phim: {f['filename']}, {v['w']}px, {v['sec']:.1f} giây, {v['size']/1e6:.1f} MB")
    x=grab('/tmp/nhinlai-luu.mp4',2.6,'/tmp/nhinlai.png').resize((720,720)); await page.wait_for_function('()=>document.getElementById("modal").hidden'); await page.wait_for_timeout(200); await page.evaluate('()=>document.getElementById("recapStage").classList.contains("paused")||document.getElementById("recapStage").click()'); y=await frame(page,1000*2.6/v['sec']); check(gap(x,y)<4,f'video làm ra giống hệt lúc xem thử (chênh {gap(x,y):.1f})')
    # đăng: caption để trống, gửi nguyên tệp vừa làm, không nén lại lần nữa
    await m('(__mock.film=null,__mock.crops=[],0)'); await page.click('#recapMain'); await page.wait_for_selector('#editor:not([hidden])',timeout=200000); await page.wait_for_timeout(600); await shot('nl-dang'); check(await page.input_value('#caption')=='' and 'phim' in await page.get_attribute('#caption','placeholder'),'mở để đăng thì để trống caption cho rõ phim')
    await page.click('#send'); await page.wait_for_timeout(300); check('không có tiếng' in await page.text_content('#modalNote'),'nhắc phim không có tiếng'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); f=await film(m); v=probe(f); post=await m('JSON.parse(__mock.log.filter(x=>/postMomentV2/.test(x.url)).at(-1).body).data'); check(v['w']==1080 and v['size']<=6291455 and await m('__mock.crops.length')==0 and post['overlays']==[] and 'video_url' in post,f"đăng phim: {v['sec']:.1f} giây, {v['size']/1e6:.1f} MB, gửi nguyên tệp"); await press('Tuyệt vời'); await page.wait_for_selector('#home:not([hidden])')
    # mở lại thì về đúng phim đang làm; bài khác thì caption cũ trở lại
    await page.click('#menuOpen'); await page.click('#recapOpen'); check((await state())['step']=='film','mở lại trong lúc chưa thoát app thì về đúng phim đang làm'); await back(); await back(); await page.wait_for_selector('#home:not([hidden])')
    # ảnh gốc không tải được; Locket chỉ trả danh sách ngắn
    await m('__mock.flags.fileGone=true'); await page.click('#menuOpen'); await page.click('#recapOpen'); await page.wait_for_function('()=>document.getElementById("recap").dataset.step==="pick"'); await pick(page,ids[100:105]); await page.click('#recapMain'); await wait_title('Chưa tải được ảnh'); check(True,'ảnh gốc không tải được thì nói rõ, không mở phim trống'); await press('Đã hiểu'); await m('(delete __mock.flags.fileGone,0)'); await back()

async def after(page,m,check):
    """Sau khi đăng xuất: không còn gì của tài khoản cũ."""
    check(await m('document.querySelectorAll("#recapGrid .cell").length')==0,'đăng xuất thì bảng ảnh Nhìn lại trống')
async def restore(m): await m('(()=>{const f=__mock.feed;f.length=0;f.push(...__mock.oldFeed);__testNative.request=__mock.oldRequest})()')

async def web(page,up,shot,check,press,title,probe,newest):
    """Bản web, bắt đầu ở màn chụp: gom bài và lấy ảnh qua máy chủ trung gian, làm phim ngay trên trình duyệt, lưu bằng bảng chia sẻ rồi đăng."""
    await page.reload(); await page.wait_for_selector('#home:not([hidden])'); await page.wait_for_function('()=>document.getElementById("accountName").textContent==="Bảo Nguyễn"') # phần trước vừa thử lúc mất mạng nên hồ sơ chưa tải lại
    await page.evaluate('''Object.assign(window,{chia:[],kho:true}),Object.defineProperties(navigator,{canShare:{value:()=>true,configurable:true},share:{configurable:true,value:async({files})=>{if(kho){kho=false;throw new DOMException('x','NotAllowedError')}chia.push([files[0].name,files[0].type,files[0].size])}}})''')
    up('_flags',{'nam':True}); n=len(up('_log')); log=lambda: up('_log')[n:]; await page.click('#menuOpen'); await page.click('#recapOpen'); await page.wait_for_function('()=>document.getElementById("recap").dataset.step==="pick"'); await page.wait_for_timeout(600); await shot('web-nhinlai'); s=await page.evaluate(STATE); L=log(); check(s['cells']==36 and s['on']==24 and sum(x['path'].endswith(':runQuery') for x in L)==1 and not [x for x in L if 'moments%2F' in x['path']],f"Nhìn lại trên web: {s['cells']} bài, tốn 1 lượt, ảnh nhỏ tải thẳng")
    await pick(page,[f'n{i}' for i in (34,26,17,8,1)]); await page.click('#recapMain'); await film_ready(page); check(sum('moments%2F' in x['path'] for x in log())==5,'Nhìn lại trên web: chỉ nhờ máy chủ tải hộ đúng 5 ảnh đã chọn'); await page.click('#recapPace [data-pace="0.72"]'); await page.click('#recapFacts'); await page.wait_for_timeout(700); await shot('web-phim')
    await page.click('#recapSecond'); await title('Video đã sẵn sàng'); await press('Lưu về máy'); await page.wait_for_function('()=>chia.length===1'); r=(await page.evaluate('chia'))[0]; check(r[0]==f'NhinLai{YEAR}_Bao.mp4' and r[1]=='video/mp4',f'Nhìn lại trên web: lưu phim qua bảng chia sẻ của iPhone {r[:2]}')
    await page.click('#recapMain'); await page.wait_for_selector('#editor:not([hidden])',timeout=200000); await page.click('#send'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖'); v=probe(newest()); post=json.loads(next(x for x in reversed(up('_log')) if x['path']=='/postMomentV2')['body'])['data']; check(v['codec']=='h264' and v['w']==1080 and v['size']<=6291455 and not v['audio'] and 8<v['sec']<14 and post['overlays']==[] and 'video_url' in post,f"Nhìn lại trên web: đăng phim {v['sec']:.1f} giây, {v['size']/1e6:.1f} MB"); await press('Tuyệt vời'); await page.wait_for_selector('#home:not([hidden])'); up('_flags',{'nam':False})
