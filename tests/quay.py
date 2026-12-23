"""Kiểm tra quay video trên khung ngắm. Bắt đầu và kết thúc ở màn chính. Dùng chung cho run.py và web.py."""
async def hold(page,ms):
    b=await page.locator('#shutter').bounding_box(); x,y=b['x']+b['width']/2,b['y']+b['height']/2
    await page.mouse.move(x,y); await page.mouse.down(); await page.wait_for_timeout(ms); return x,y
async def info(page):
    return await page.evaluate('''async()=>{return {title:document.getElementById('videoTime').textContent,bar:!document.getElementById('videoBar').hidden}}''')
async def run(page,shot,check):
    await page.wait_for_selector('#home:not([hidden])'); await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); await page.wait_for_timeout(300)
    # giữ nút
    await hold(page,2600); check(await page.locator('#recordChip').is_visible() and await page.locator('#modes').is_hidden(),'giữ nút chụp thì quay'); await shot('quay-giu'); await page.mouse.up()
    await page.wait_for_selector('#editor:not([hidden])'); await page.wait_for_timeout(500); i=await info(page); check(i['bar'] and i['title'].split('/')[1] in('0:02','0:03'),f"thả tay thì mở video vừa quay ({i['title']})"); await shot('quay-sua')
    await page.click('#editorClose'); await page.wait_for_selector('#home:not([hidden])'); await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0')
    # chạm nhanh vẫn là chụp ảnh
    await page.click('#shutter'); await page.wait_for_selector('#editor:not([hidden])'); check(await page.locator('#videoBar').is_hidden(),'chạm nhanh vẫn chụp ảnh'); await page.click('#editorClose'); await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0')
    # thả quá sớm
    await hold(page,520); await page.mouse.up(); await page.wait_for_function('()=>document.getElementById("toast").textContent.includes("Ngắn quá")'); check(await page.locator('#home').is_visible() and not await page.evaluate('document.getElementById("home").classList.contains("recording")'),'thả quá sớm thì nhắc, không mở gì'); await page.wait_for_timeout(300)
    # chế độ Quay: bấm bắt đầu, đổi camera giữa chừng, bấm dừng
    await page.click('#modes [data-mode=video]'); await shot('quay-che-do'); await page.click('#shutter'); await page.wait_for_selector('#home.recording'); await page.wait_for_timeout(1500); await page.click('#flip'); await page.wait_for_timeout(1500); check(await page.evaluate('document.getElementById("home").classList.contains("recording")'),'đổi camera giữa chừng vẫn quay tiếp'); await page.click('#shutter')
    await page.wait_for_selector('#editor:not([hidden])'); await page.wait_for_timeout(400); i=await info(page); check(i['bar'] and i['title'].split('/')[1] in('0:03','0:04'),f"chế độ Quay: bấm bắt đầu, bấm dừng ({i['title']})"); check(await page.evaluate('document.querySelectorAll(".recording-canvas").length')==0,'dọn sạch sau khi quay')
    await page.click('#editorClose'); await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0')
    # không cho micro
    await page.evaluate('''()=>{const m=navigator.mediaDevices,g=m.getUserMedia.bind(m);window.__goc=g;m.getUserMedia=c=>c.audio&&!c.video?Promise.reject(new DOMException('x','NotAllowedError')):g(c)}''')
    await page.click('#shutter'); await page.wait_for_selector('#home.recording'); check('không có tiếng' in await page.text_content('#toast'),'không cho micro thì vẫn quay và nói rõ'); await page.wait_for_timeout(1000); await page.click('#shutter'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('#editorClose'); await page.evaluate('()=>{navigator.mediaDevices.getUserMedia=window.__goc}')
    # hẹn giờ
    await page.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); await page.click('#timerButton'); await page.click('#shutter'); await page.wait_for_selector('#countdown:not([hidden])'); await page.wait_for_selector('#home.recording',timeout=8000); check(True,'hẹn giờ dùng được khi quay'); await page.wait_for_timeout(900); await page.click('#shutter'); await page.wait_for_selector('#editor:not([hidden])'); await page.click('#editorClose')
    await page.click('#timerButton'); await page.click('#timerButton'); await page.click('#modes [data-mode=photo]')
