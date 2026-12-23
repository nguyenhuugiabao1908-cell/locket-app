"""Kiểm tra tab Nhạc với kho lời giả (lời tự đặt, không gọi ra ngoài). Chạy riêng: python3 tests/nhac.py"""
import asyncio, base64, json, subprocess, sys, time
from pathlib import Path
from urllib.parse import urlparse, unquote

LINES=['Sáng nay trời trong như ly nước','Mình ra phố mua một bó hoa','Chụp thêm tấm ảnh rồi cười','Gửi cho bạn ở rất xa','','Chiều nghiêng nắng đổ vàng con ngõ nhỏ có giàn hoa giấy trước hiên nhà ngoại','Con mèo nằm ngủ quên giờ','Tối về đếm sao trên mái','Đếm hoài mà vẫn chưa mơ','Ngày mai mình lại đi tiếp','Đi hết con đường ven sông','Hát câu này là câu cuối']
TIMES=[5,9.5,13,17.25,21,30,37,41.5,46,58,63,80]
LRC='[ar:Nhóm Thử Nghiệm]\n'+'\n'.join(f'[{int(t//60):02}:{t%60:05.2f}] {l}' for t,l in zip(TIMES,LINES))
ROWS=[
 {'id':1,'trackName':'Bó Hoa Buổi Sáng','artistName':'Nhóm Thử Nghiệm','duration':95,'instrumental':False,'hasPlainLyrics':True,'hasSyncedLyrics':False},
 {'id':2,'trackName':'Con Mèo Ngủ Quên','artistName':'Ca Sĩ Mẫu','duration':95,'instrumental':False,'hasPlainLyrics':True,'hasSyncedLyrics':True},
 {'id':3,'trackName':'Con Mèo Ngủ Quên','artistName':'Ca Sĩ Mẫu','duration':96,'instrumental':False,'hasPlainLyrics':True,'hasSyncedLyrics':True},
 {'id':4,'trackName':'Không Lời','artistName':'Ca Sĩ Mẫu','duration':60,'instrumental':True,'hasPlainLyrics':False,'hasSyncedLyrics':False}]

async def serve(page,seen,mode):
    async def handle(route):
        url=urlparse(route.request.url); seen.append(url.path+'?'+unquote(url.query)); head={'access-control-allow-origin':'*'}
        if mode.get('down'): return await route.fulfill(status=500,body='{}',headers=head)
        if url.path=='/api/v2/search':
            if mode.get('old'): return await route.fulfill(status=404,body='{}',headers=head)
            return await route.fulfill(json=ROWS if 'khong-co' not in url.query else [],headers=head)
        if url.path=='/api/search': return await route.fulfill(json=[{**ROWS[1],'syncedLyrics':LRC,'plainLyrics':'x'}],headers=head)
        i=int(url.path.split('/')[-1]); return await route.fulfill(json={**ROWS[i-1],'syncedLyrics':LRC if i==2 else None,'plainLyrics':'\n'.join(LINES)},headers=head)
    await page.route('https://lrclib.net/**',handle)

async def run(page,m,shot,check,press,wait_title):
    """Bắt đầu và kết thúc ở màn chỉnh sửa, ảnh ngang, không có nhạc."""
    seen,mode=[],{}
    await serve(page,seen,mode)
    # đọc lời
    r=await m('''(async()=>{const {readLyrics,makeClip,farthest,clipSeconds}=await import('./js/lyrics.js');const L=t=>readLyrics(t,100);
      const a=L('[00:10.50][00:30.00]Lặp lại\\n[00:12.00]<00:12.00>Có <00:12.50>mốc từng chữ\\n[00:12.00]Dòng dịch'),b=L('[offset:500]\\n[ti:Tên]\\n[00:01.00]Một\\n[00:02:50]Hai'),c=L('Một\\n\\nHai');
      const s=L('[00:00.00]A\\n[00:20.00]B\\n[00:21.00]\\n[00:25.00]C\\n[00:26.00]D');const k=makeClip({title:'t',artist:''},s,0,3);
      const long=L(Array.from({length:40},(_,i)=>`[${String(Math.floor(i*4/60)).padStart(2,'0')}:${String(i*4%60).padStart(2,'0')}.00]c${i}`).join('\\n'));
      return {a,b,c,k,far:farthest(long,0),max:clipSeconds(long,0,39)}})()''')
    check([x['text'] for x in r['a']]==['Lặp lại','Có mốc từng chữ\nDòng dịch','Lặp lại'] and r['a'][0]['end']==12,'đọc lời: mốc lặp, mốc từng chữ, lời dịch')
    check(r['b'][0]['time']==.5 and r['b'][1]['time']==2 and len(r['b'])==2 and r['c'][0]['time'] is None and len(r['c'])==2,'đọc lời: lệch mốc, lời không có mốc')
    check([(c['start'],c['end'],c['text']) for c in r['k']['cues'] if c['text'] in('A','B')]==[(0,8,'A'),(20,21,'B')] and sum(c.get('rest',False) for c in r['k']['cues'])==2 and r['far']==14 and r['max']==60,'đoạn dạo thành nốt nhạc, dài nhất 60 giây')
    # tìm và chọn
    await page.click('[data-tab=music]'); await shot('nhac-trong'); await page.click('#musicOpen'); await page.wait_for_selector('#musicSheet:not([hidden])'); await shot('nhac-tim0')
    await page.fill('#musicQuery','con mèo'); await page.wait_for_selector('.song'); await page.evaluate('document.activeElement.blur()'); await shot('nhac-tim')
    check(await page.locator('.song').count()==2 and 'Con Mèo' in await page.locator('.song').first.text_content() and seen[-1]=='/api/v2/search?q=con mèo','tìm bài: bỏ trùng, bỏ bài không lời, bài có nhịp đứng trước')
    await page.fill('#musicQuery','khong-co'); await page.wait_for_function('()=>document.getElementById("musicState").textContent.includes("Không thấy")'); await shot('nhac-khong-thay')
    mode['down']=True; await page.fill('#musicQuery','loi mang'); await page.wait_for_function('()=>document.getElementById("musicState").textContent.includes("đang bận")'); mode['down']=False; mode['old']=True
    await page.click('#musicState button'); await page.wait_for_selector('.song'); check(await page.locator('.song').count()==1,'kho lời lỗi thì báo và thử lại được'); mode['old']=False
    await page.fill('#musicQuery','meo'); await page.wait_for_function('()=>document.querySelectorAll(".song").length===2'); await page.click('.song >> nth=0'); await page.wait_for_selector('#musicLinesStep:not([hidden])')
    check(await page.locator('.lyric').count()==11 and await page.locator('#linesUse').is_disabled(),'hiện đủ lời, chưa chọn thì chưa dùng được')
    await page.click('.lyric >> nth=0'); await page.click('.lyric >> nth=4'); await shot('nhac-chon')
    check(await page.text_content('#linesCount')=='5 câu' and await page.text_content('#linesTime')=='0:32' and await page.locator('.lyric.on').count()==5,'chọn câu đầu tới câu cuối')
    await page.click('.lyric >> nth=1'); await page.click('.lyric >> nth=10'); check(await page.text_content('#linesTime')=='0:59' or int((await page.text_content('#linesTime')).split(':')[1])<=60,'chọn quá dài thì dừng ở mức tối đa'); n=await page.locator('.lyric.on').count(); check(n<10,'câu quá 60 giây không được chọn')
    await page.click('.lyric >> nth=0'); await page.click('#linesMax'); check(await page.locator('.lyric.on').count()>=8,'nút Dài nhất')
    await page.click('.lyric >> nth=0'); await page.click('.lyric >> nth=2'); await page.click('#linesUse'); await page.wait_for_selector('#musicChosen:not([hidden])'); await page.wait_for_timeout(1200); await shot('nhac-dung')
    check(await page.text_content('#musicInfo')=='Ca Sĩ Mẫu · 3 câu · 0:12','thẻ bài đã chọn')
    # các kiểu
    for i,(t,d) in enumerate([('slide','cd'),('type','wave'),('karaoke','vinyl')]):
        await page.click(f'#musicTexts [data-value={t}]'); await page.click(f'#musicDiscs [data-value={d}]'); await page.wait_for_timeout(700); await shot(f'nhac-{t}')
    await page.click('[data-tab=text]'); await page.fill('#caption',''); await page.click('[data-tab=music]')
    # đăng: video đúng độ dài đoạn, không gửi chữ cho Locket
    await page.click('#send'); await page.wait_for_timeout(500); await shot('nhac-xacnhan'); check('0:12' in await page.text_content('#modalNote'),'xác nhận nói rõ độ dài'); await press('Đăng ngay')
    await page.wait_for_selector('#modalActions .cancel'); await page.wait_for_timeout(2500); await page.screenshot(path='/tmp/shot-nhac-ghep.png'); await wait_title('Đăng thành công rồi nè! 💖')
    w=await m('({f:__mock.lastWriter.frames,w:__mock.lastWriter.width,fps:__mock.lastWriter.fps,s:__mock.lastWriter.sample})'); check(w['f']==368 and w['fps']==30 and w['w']==1080,f"video dài bằng đoạn đã chọn ({w['f']} khung)")
    for k,v in w['s'].items(): open(f'/tmp/nhac-khung-{k}.jpg','wb').write(base64.b64decode(v))
    body=await m('JSON.parse(__mock.log.filter(x=>/postMomentV2/.test(x.url)).at(-1).body).data'); check('video_url' in body and not body.get('overlays') and 'Bó' not in json.dumps(body,ensure_ascii=False),'chỉ gửi video, không gửi tên bài hay lời dạng chữ')
    await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden')
    # hủy giữa chừng
    await m('__mock.flags.slowFrame=30'); n=await page.text_content('#historyCount'); await page.click('#send'); await press('Đăng ngay'); await page.wait_for_selector('#modalActions .cancel'); await page.wait_for_timeout(900); await page.click('#modalActions .cancel'); await page.wait_for_selector('#modal',state='hidden')
    check(await page.text_content('#historyCount')==n and await page.locator('#editor').is_visible() and await page.locator('#musicChosen').is_visible(),'hủy khi đang ghép: không ghi lịch sử, bài còn nguyên'); await m('__mock.flags.slowFrame=0')
    # đoạn dài: khung nhỏ hơn, quá 6 MB thì nén lại
    await page.click('#musicRange'); await page.wait_for_selector('#musicLinesStep:not([hidden])'); check(await page.locator('.lyric.on').count()==3,'Đổi đoạn nhớ chỗ đang chọn')
    await page.click('.lyric >> nth=0'); await page.click('#linesMax'); await page.click('#linesUse'); await m('__mock.flags.bigMotion=true;__mock.crop=null'); await page.click('[data-tab=text]'); await page.fill('#caption','Đi chơi cuối tuần'); await page.click('[data-tab=music]'); await page.wait_for_timeout(500); await shot('nhac-caption')
    t=time.time(); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖'); t=time.time()-t
    w=await m('({f:__mock.lastWriter.frames,w:__mock.lastWriter.width,fps:__mock.lastWriter.fps,c:__mock.crop,s:__mock.lastWriter.sample})'); crops=await m('__mock.crops.slice(-1)'); check(w['w']==1080 and w['fps']==20 and 1000<w['f']<=1200 and len(crops)==1 and crops[0]*7.2/(w['f']/20)>=800000,f"đoạn dài gần 60 giây: {w['f']} khung {w['fps']} fps, nén mà vẫn giữ cỡ 1080 ({t:.0f} giây trên máy thử)")
    for k in ['30','630','930']:
        if k in w['s']: open(f'/tmp/nhac-dai-{k}.jpg','wb').write(base64.b64decode(w['s'][k]))
    await press('Đăng lại kiểu khác'); await page.wait_for_selector('#modal',state='hidden'); await m('__mock.flags.cropOver=true;__mock.crops=[]'); await page.click('#send'); await press('Đăng ngay'); await wait_title('Đăng thành công rồi nè! 💖')
    crops=await m('__mock.crops'); check(len(crops)==2 and crops[1]==6291455,'nén 1080 mà vẫn quá 6 MB thì nén lại theo mức cũ')
    await m('__mock.flags.bigMotion=false;__mock.flags.cropOver=false'); await press('Đăng lại kiểu khác')
    # nhạc cùng hiệu ứng rơi và phông riêng
    await page.click('[data-tab=motion]'); await page.click('#effects [data-effect=tim]'); await page.click('#effectArea [data-area=caption]'); await page.click('[data-tab=text]'); await page.fill('#caption',''); await page.click('#fonts [data-font=baybuom]'); await page.wait_for_timeout(900); await page.click('[data-tab=music]'); await shot('nhac-hieuung')
    await page.click('[data-tab=motion]'); await page.click('#effects button:has-text("Tắt")'); await page.click('[data-tab=text]'); await page.click('#fonts [data-font=""]')
    # tự canh nhịp
    await page.click('[data-tab=music]'); await page.click('#musicChange'); await page.fill('#musicQuery',''); await page.wait_for_function('()=>document.getElementById("musicListTitle").textContent==="Dùng gần đây"'); check(await page.locator('.song').count()==1,'nhớ bài dùng gần đây')
    await page.click('#musicPaste'); await page.fill('#pasteTitle','Bài của mình'); await page.fill('#pasteText','Câu một nè\nCâu hai nè\n\nCâu ba nè'); await shot('nhac-dan'); await page.click('#pasteUse'); await page.wait_for_selector('#musicLinesStep:not([hidden])')
    await page.click('.lyric >> nth=0'); await page.click('.lyric >> nth=2'); check(await page.text_content('#linesUse')=='Canh nhịp','lời không có mốc thì canh nhịp'); await page.click('#linesUse')
    await page.wait_for_selector('#musicTapStep:not([hidden])'); await page.click('#tapGo'); await page.wait_for_timeout(1000); await page.click('#tapGo'); await shot('nhac-canh'); await page.wait_for_timeout(1200); await page.click('#tapGo'); await page.wait_for_timeout(1500); await page.click('#tapGo')
    await page.wait_for_selector('#musicSheet',state='hidden'); clip=await m('import("./js/music.js").then(x=>x.music.clip)'); c=clip['cues']; check(len(c)==3 and .9<c[1]['start']<1.6 and 4<clip['seconds']<6.5,f"canh nhịp theo cú chạm: {[round(x['start'],1) for x in c]}")
    await page.click('#musicRetime'); await page.click('#tapEven'); await page.wait_for_selector('#musicSheet',state='hidden'); check(await m('import("./js/music.js").then(x=>x.music.clip.seconds)')==9,'chia đều 3 giây một câu')
    await page.click('#musicRemove'); check(await page.locator('#musicOpen').is_visible() and await page.locator('#musicChosen').is_hidden(),'bỏ bài hát'); await page.click('[data-tab=text]'); await page.fill('#caption','Đi chơi cuối tuần')
    check(all(s.startswith(('/api/v2/search?q=','/api/search?q=','/api/get/')) for s in seen),'chỉ gửi từ khóa tìm bài ra ngoài')

async def alone():
    from playwright.async_api import async_playwright
    sys.path.insert(0,str(Path(__file__).parent)); import run as main
    main.make_images(); root=Path(__file__).resolve().parent.parent
    server=subprocess.Popen([sys.executable,'-m','http.server','8766','--bind','127.0.0.1','-d',f'{root}/www'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1); errors=[]
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
            ctx=await b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera']); await ctx.add_init_script(path=f'{root}/tests/mock.js')
            page=await ctx.new_page(); page.set_default_timeout(90000 if len(sys.argv)>1 else 20000); page.on('pageerror',lambda e:errors.append(str(e))); page.on('console',lambda x: x.type in('error','warning') and errors.append(x.text))
            m=page.evaluate
            async def shot(n): await page.wait_for_timeout(350); await page.screenshot(path=f'/tmp/shot-{n}.png')
            async def press(t): await page.click(f'#modalActions button:has-text("{t}")')
            async def wait_title(t): await page.wait_for_function('t=>!document.getElementById("modal").hidden&&document.getElementById("modalTitle").textContent===t',arg=t,timeout=180000)
            await page.goto('http://127.0.0.1:8766/'); await page.add_style_tag(content=':root{--top:59px;--bottom:34px}')
            await page.fill('#email','a@b.com'); await page.fill('#password','dung-mat-khau'); await page.click('#loginButton'); await page.wait_for_selector('#home:not([hidden])')
            await page.set_input_files('#imageInput','/tmp/wide.jpg'); await page.wait_for_selector('#editor:not([hidden])')
            try: await run(page,m,shot,lambda c,t:print(('PASS ' if c else 'FAIL ')+t,flush=True),press,wait_title)
            except Exception: await page.screenshot(path='/tmp/shot-nhac-loi.png'); raise
            finally: print('JS errors:',errors); await b.close()
    finally: server.terminate()
if __name__=='__main__': asyncio.run(alone())
