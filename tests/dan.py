"""Kiểm tra tab Sticker: dán, kéo, chụm hai ngón, vẽ tay, hoàn tác, và bài gửi đi có đúng những gì đang thấy. Dùng chung cho run.py và web.py."""
import base64, io
from PIL import Image, ImageChops, ImageStat
from anh import film, gap, grab, kept, picture, probe
# ảnh, sticker và caption đang thấy, ở cỡ 1080
SEEN='''()=>{const c=Object.assign(document.createElement('canvas'),{width:1080,height:1080}),x=c.getContext('2d');for(const id of ['stageCanvas','decorCanvas','pillCanvas'])x.drawImage(document.getElementById(id),0,0,1080,1080);return c.toDataURL('image/png').split(',')[1]}'''
# chỗ có hình trên lớp sticker: [trái, trên, phải, dưới, số điểm]
INK='''()=>{const d=document.getElementById('decorCanvas').getContext('2d',{willReadFrequently:true}).getImageData(0,0,1080,1080).data;let l=1080,t=1080,r=-1,b=-1,n=0;for(let y=0,i=3;y<1080;y++)for(let x=0;x<1080;x++,i+=4)if(d[i]>30){n++;if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;b=y}return [l,t,r,b,n]}'''
BOX='''()=>{const b=document.getElementById('stickBox'),s=document.getElementById('stage').clientWidth/1080,m=/translate\\(([\\d.-]+)px, ([\\d.-]+)px\\).*rotate\\(([\\d.e-]+)rad\\)/.exec(b.style.transform);return b.hidden?null:{x:m[1]/s,y:m[2]/s,r:Number(m[3]),w:(parseFloat(b.style.width)-8)/s}}'''
class Finger:
    """Ngón tay thật (sự kiện chạm) trên ảnh, tọa độ tính theo khung 1080."""
    def __init__(self,page,cdp): self.page,self.cdp=page,cdp
    async def where(self): self.box=await self.page.evaluate('()=>{const b=document.getElementById("stage").getBoundingClientRect();return [b.left,b.top,b.width/1080]}')
    async def touch(self,kind,*points): x,y,s=self.box; await self.cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x+p[0]*s,'y':y+p[1]*s,'id':i} for i,p in enumerate(points)]})
    async def path(self,points,wait=14):
        await self.where(); await self.touch('touchStart',points[0])
        for p in points[1:]: await self.touch('touchMove',p); await self.page.wait_for_timeout(wait)
        await self.touch('touchEnd'); await self.page.wait_for_timeout(60)
    async def drag(self,a,z,steps=8): await self.path([(a[0]+(z[0]-a[0])*i/steps,a[1]+(z[1]-a[1])*i/steps) for i in range(steps+1)])
    async def pinch(self,a0,b0,a1,b1,steps=8):
        mix=lambda u,v,t:(u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t)
        await self.where(); await self.touch('touchStart',a0); await self.touch('touchStart',a0,b0)
        for i in range(1,steps+1): await self.touch('touchMove',mix(a0,a1,i/steps),mix(b0,b1,i/steps)); await self.page.wait_for_timeout(14)
        await self.touch('touchEnd'); await self.page.wait_for_timeout(60)

async def run(page,cdp,m,shot,check,press,wait_title):
    """Bắt đầu ở màn chỉnh sửa với một tấm ảnh thường, có caption, không khung, không hiệu ứng, không bộ lọc."""
    hand=Finger(page,cdp); near=lambda a,b,d=9: abs(a-b)<=d; seen=lambda: page.evaluate(SEEN); ink=lambda: page.evaluate(INK); box=lambda: page.evaluate(BOX)
    async def stick(name): await page.click(f'#stamps [data-stamp={name}]'); await page.wait_for_timeout(420)
    async def sent(): return picture(await m('__mock.upload'))
    await page.click('[data-tab=stick]'); await page.wait_for_timeout(700); await shot('dan-bang')
    names=await m('[...document.querySelectorAll("#stamps h4")].map(h=>h.textContent)'); count=await page.locator('#stamps [data-stamp]').count(); cols=await m('new Set([...document.querySelectorAll("#stamps [data-stamp]")].map(b=>Math.round(b.getBoundingClientRect().left))).size')
    check(count==88 and cols==4 and names[0]=='Đeo lên' and len(names)==9,f'bảng sticker có {count} hình, {len(names)} nhóm, 4 cột'); check((await ink())[4]==0 and await page.locator('#stickUndo').is_disabled() and await page.locator('#stickFlip').is_disabled(),'chưa dán gì thì ảnh giữ nguyên, các nút mờ đi')
    # dán, kéo, chụm hai ngón, một ngón ở góc khung
    await stick('taimeo'); a=await box(); i=await ink(); check(a and near(a['x'],540) and near(a['y'],470) and i[4]>9000,f'chạm là dán ngay giữa ảnh {i}')
    await hand.drag((540,470),(560,240)); b=await box(); check(near(b['x'],560,6) and near(b['y'],240,6) or near(b['x'],540,1),f"kéo một ngón đổi chỗ được: {b['x']:.0f}, {b['y']:.0f}")
    await hand.drag((b['x'],b['y']),(546,300)); c=await box(); check(c['x']==540 and near(c['y'],300,6),'gần giữa ảnh thì hít vào đúng giữa')
    await hand.pinch((470,300),(610,300),(400,290),(680,310)); d=await box(); check(d['w']>c['w']*1.7 and abs(d['r'])>.03,f"chụm hai ngón: to {d['w']/c['w']:.2f} lần, xoay {d['r']:.2f}")
    t=await m('(()=>{const b=document.getElementById("stickTurn").getBoundingClientRect(),s=document.getElementById("stage").getBoundingClientRect(),k=1080/s.width;return [(b.left+b.width/2-s.left)*k,(b.top+b.height/2-s.top)*k]})()'); await page.mouse.move(*[v*hand.box[2]+hand.box[n] for n,v in enumerate(t)]); await page.mouse.down(); await page.mouse.move((d['x']+150)*hand.box[2]+hand.box[0],(d['y']+260)*hand.box[2]+hand.box[1],steps=6); await page.mouse.up(); await page.wait_for_timeout(80); e=await box(); check(abs(e['r']-d['r'])>.2,f"kéo nút ở góc khung cũng xoay được: {d['r']:.2f} → {e['r']:.2f}"); await shot('dan-keo')
    # lật, nhân đôi, chọn cái khác, xóa, hoàn tác
    one=await ink(); await page.click('#stickTwin'); await page.wait_for_timeout(400); two=await ink(); check(two[4]>one[4]*1.15 and two[3]>one[3]+30,'nhân đôi ra thêm một cái lệch sang bên'); await page.click('#stickUndo'); await page.wait_for_timeout(80); check(await ink()==one,'hoàn tác trở lại đúng như trước')
    await stick('kinhtim'); g=await box(); left=await ink(); await page.click('#stickFlip'); await page.wait_for_timeout(80); await hand.path([(e['x'],e['y']-20)]*2)
    h=await box(); check(h and near(h['x'],e['x']) and near(h['y'],e['y']) and near(g['x'],586),'chạm trúng sticker khác thì chọn cái đó'); await page.click('#stickDelete'); await page.wait_for_timeout(60); rest=await ink(); check(rest[4]<left[4] and await box() is None,'xóa đúng cái đang chọn'); await page.click('#stickUndo'); await hand.path([(40,1040)]*2); check(await box() is None,'chạm chỗ trống thì thôi chọn')
    # vẽ tay: đủ bút, tẩy từng nét, xóa hết nét mà sticker còn nguyên
    await page.click('#stickTool [data-tool=draw]'); before=await ink(); pens=await m('[...document.querySelectorAll("#pens button")].map(b=>b.dataset.pen)'); marks=[]
    for n,pen in enumerate(pens[:-1]): await page.click(f'#pens [data-pen={pen}]'); await page.click(f'#penColors button >> nth={n*2+1}'); await page.click(f'#pens [data-pen={pen}]'); y=560+n*66; await hand.path([(120+k*60,y+(18 if k%2 else -18)) for k in range(14)],8); marks.append((await ink())[4])
    await shot('dan-ve'); check(len(pens)==8 and all(b>a+1500 for a,b in zip([before[4]]+marks,marks)),f'7 loại bút đều vẽ ra nét {marks}')
    await page.click('#pens [data-pen=tay]'); await hand.path([(480,560),(500,590)]); rubbed=(await ink())[4]; check(rubbed<marks[-1]-1500,'tẩy chạm vào đâu thì xóa nét đó'); await page.click('#stickUndo'); check(abs((await ink())[4]-marks[-1])<40,'lỡ tẩy thì hoàn tác được')
    await page.click('#stickDelete'); await page.wait_for_timeout(60); check(await ink()==before,'xóa hết nét vẽ, sticker còn nguyên'); await page.click('#stickUndo')
    # emoji, ảnh của mình
    await page.click('#stickTool [data-tool=stick]'); icon=await page.input_value('#icon'); await page.click('#stickEmoji'); await page.wait_for_selector('#emojiSheet:not([hidden])'); await page.click('#emojiGrid button >> nth=3'); await page.wait_for_timeout(420); check(await page.locator('#emojiSheet').is_hidden() and await box() and await page.input_value('#icon')==icon,'emoji thành sticker, emoji của caption không đổi'); await hand.drag((round((await box())['x']),round((await box())['y'])),(890,170))
    cut=Image.new('RGBA',(300,200)); cut.paste((20,200,90,255),(60,40,240,160)); buf=io.BytesIO(); cut.save(buf,'PNG'); await page.set_input_files('#stickInput',files=[{'name':'cat.png','mimeType':'image/png','buffer':buf.getvalue()}]); await page.wait_for_timeout(500); o=await box(); check(o and near(o['w'],420,12),f"ảnh đã tách nền từ máy: bỏ viền trống, dán vừa cỡ {o['w']:.0f}"); await hand.pinch((o['x']-80,o['y']),(o['x']+80,o['y']),(o['x']-30,o['y']),(o['x']+30,o['y'])); o=await box(); await hand.drag((o['x'],o['y']),(160,900)); o=await box(); check(near(o['x'],160) and near(o['y'],900),'sticker nhỏ vẫn đặt ngón tay vào giữa mà kéo được'); await shot('dan-day')
    # qua tab khác: sticker còn đó, kéo caption vẫn được, chạm sticker thì quay lại tab này
    await page.click('[data-tab=text]'); check((await ink())[4]>0 and await page.locator('#stickBox').is_hidden(),'qua tab khác sticker còn nguyên, ẩn khung chọn'); await page.click('[data-tab=stick]'); check(await page.locator('#stampsRecent [data-stamp]').count()==2 and await page.locator('#stampsRecent [data-stamp]').first.get_attribute('data-stamp')=='kinhtim','mở lại tab thì có hàng Vừa dùng, hình mới dán đứng đầu'); await page.click('[data-tab=text]'); want=picture(await seen())
    # đăng, lưu: đúng như đang thấy
    await page.click('#send'); await page.wait_for_timeout(500); await shot('dan-xacnhan'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
    bare=picture(await m('(()=>{const c=Object.assign(document.createElement("canvas"),{width:1080,height:1080}),x=c.getContext("2d");x.drawImage(document.getElementById("stageCanvas"),0,0);x.drawImage(document.getElementById("decorCanvas"),0,0);return c.toDataURL("image/png").split(",")[1]})()')); up=await sent(); plain=picture(await m('document.getElementById("stageCanvas").toDataURL("image/png").split(",")[1]')); check(gap(up,bare)<2.2 and gap(up,bare)*3<gap(up,plain),f'ảnh gửi lên có đủ sticker và nét vẽ (chênh {gap(up,bare):.2f}, ảnh trơn chênh {gap(up,plain):.2f})')
    await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await page.wait_for_timeout(250); want=picture(await seen()); name,f=await kept(page,m); im=Image.open(f).convert('RGB'); check(gap(im,want)<1.6,f'lưu về máy y như đang thấy (chênh {gap(im,want):.2f})')
    # bộ lọc chỉ đổi màu ảnh, không đổi màu sticker
    green=lambda im: im.crop((150,880,170,920)).resize((1,1)).getpixel((0,0)); a=green(want); await page.click('[data-tab=photo]'); await page.click('#looks [data-look=dentrang]'); await page.wait_for_timeout(300); b=green(picture(await seen())); check(max(abs(p-q) for p,q in zip(a,b))<3,f'bộ lọc đen trắng không làm phai sticker {a} {b}'); await shot('dan-dentrang'); await page.click('#looks [data-look=""]')

async def reset(page,m,check):
    """Vừa mở bài mới: không còn gì của bài cũ."""
    await page.click('[data-tab=stick]'); check((await page.evaluate(INK))[4]==0 and await page.locator('#stickUndo').is_disabled(),'mở ảnh khác thì sticker của bài cũ không theo sang')

async def booth(page,m,shot,check,press,wait_title):
    """Đang ở màn chỉnh sửa với ảnh PhotoBooth, không khung, không hiệu ứng: sticker in lên cả ảnh lẫn khung mẫu."""
    await page.click('[data-tab=stick]'); await page.click('#stamps [data-stamp=no]'); await page.wait_for_timeout(700); await shot('dan-booth'); want=picture(await m('(()=>{const c=Object.assign(document.createElement("canvas"),{width:1080,height:1080}),x=c.getContext("2d");x.drawImage(document.getElementById("stageCanvas"),0,0);x.drawImage(document.getElementById("decorCanvas"),0,0);return c.toDataURL("image/png").split(",")[1]})()')); plain=picture(await m('document.getElementById("stageCanvas").toDataURL("image/png").split(",")[1]'))
    await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); up=picture(await m('__mock.upload')); check(gap(up,want)<2.2 and gap(up,want)*2<gap(up,plain),f'PhotoBooth có sticker: ảnh gửi lên đúng như đang thấy (chênh {gap(up,want):.2f}, không sticker chênh {gap(up,plain):.2f})'); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await page.click('[data-tab=stick]'); await page.click('#stickUndo')

async def video(page,cdp,m,shot,check,press,wait_title):
    """Đang ở màn chỉnh sửa với một video ngắn, không khung, không hiệu ứng: sticker in lên mọi hình của video."""
    hand=Finger(page,cdp); await page.click('[data-tab=stick]'); await page.click('#stamps [data-stamp=vuongmien]'); await page.wait_for_timeout(500); await hand.drag((540,470),(540,300)); await shot('dan-video')
    at=await page.evaluate(INK); mid=((at[0]+at[2])//2,(at[1]+at[3])//2); r=12; spot=lambda im: im.resize((1080,1080)).crop((mid[0]-r,mid[1]+30-r,mid[0]+r,mid[1]+30+r)).resize((1,1)).getpixel((0,0)); want=picture(await m('document.getElementById("decorCanvas").toDataURL("image/png").split(",")[1]')) ; w=spot(want)
    name,f=await kept(page,m); v=probe(f); got=[spot(grab(f,t,'/tmp/dan-video.png')) for t in (.3,v['sec']/2,v['sec']-.3)]; check(v['w']==1080 and all(max(abs(p-q) for p,q in zip(g,w))<30 for g in got),f'lưu video: sticker nằm trên mọi hình {got} so với {w}')
    await page.click('#send'); await page.wait_for_timeout(300); note=await page.text_content('#modalNote'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); f=await film(m); v=probe(f); g=spot(grab(f,1,'/tmp/dan-video.png')); post=await m('JSON.parse(__mock.log.filter(x=>/postMomentV2/.test(x.url)).at(-1).body).data')
    check(v['w']==1080 and v['size']<=6291456 and max(abs(p-q) for p,q in zip(g,w))<34 and 'in lên từng hình' in note and (not await page.input_value('#caption') or post['overlays'][0]['data']['text']==await page.input_value('#caption')),f"đăng video: sticker in lên hình, caption vẫn để Locket hiện ({v['size']/1e6:.1f} MB)"); await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    await page.click('[data-tab=stick]'); await page.click('#stickUndo'); await page.click('#stickUndo'); check((await page.evaluate(INK))[4]==0,'hoàn tác tới hết thì video lại như lúc quay')
