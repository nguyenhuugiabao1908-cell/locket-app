"""Đăng bài mà không nhận được câu trả lời rõ ràng: app tự tìm bài trên Locket rồi mới kết luận. Cả hai hàm chạy khi đang ở màn chỉnh sửa và trả lại đúng màn đó."""
import base64, json
async def run(page,m,check,press,wait_title):
    async def send(): await page.click('#send'); await press('Đăng ngay')
    posts=lambda: m('__mock.log.filter(x=>x.url.endsWith("/postMomentV2")).length'); note=lambda: page.text_content('#modalNote')
    await m('__mock.flags.postNoId=true'); await send(); await wait_title('Chưa thấy bài trên Locket'); check('không có mã bài' in await note(),'Locket không trả mã bài, tìm không thấy: nói rõ, kèm mã'); await press('Để sau')
    await m('__mock.flags.postNoId=false;__mock.flags.postRejects=502;__mock.flags.postLands=true'); n=await posts(); await send(); await wait_title('Đăng thành công rồi nè! 💖'); check(await posts()==n+1,'lỗi 502 nhưng bài đã tới: tự tìm thấy, báo thành công, không đăng trùng'); await press('Đăng lại kiểu khác')
    await m('__mock.flags.postLands=false'); n=await posts(); await send(); await page.click('#modalActions .cancel',timeout=30000); await wait_title('Máy chủ Locket đang lỗi'); check('Mã: 502 · x' in await note() and await posts()==n+1,'bài vừa tìm thấy lúc nãy không bị nhận nhầm; bấm Hủy thì thôi gửi lại'); await press('Để sau')
    await m('__mock.flags.postRejects=0;__mock.flags.postFailTimes=2'); n=await posts(); await send(); await wait_title('Đăng thành công rồi nè! 💖'); L=await m('__mock.log.filter(x=>x.url.endsWith("/postMomentV2")).slice(-3).map(x=>JSON.parse(x.body).data)'); check(await posts()==n+3 and all(x['md5']==L[0]['md5'] and x['thumbnail_url']==L[0]['thumbnail_url'] for x in L),'Locket lỗi 502 hai lần: tự gửi lại đúng bài đó và đăng được'); await press('Đăng lại kiểu khác')
    await m('__mock.flags.postRejects=502'); n=await posts(); await send(); await page.wait_for_function('()=>document.getElementById("modalTitle").textContent==="Máy chủ Locket đang lỗi"',timeout=150000); check(await posts()==n+6 and 'gửi 6 lần' in await page.text_content('#modalText'),'lỗi mãi thì dừng sau 5 lần gửi lại, nói rõ bài chưa lên'); await page.wait_for_timeout(400); await page.screenshot(path='/tmp/shot-lac2.png'); await press('Để sau')
    await m('__mock.flags.feedQuery=500;__mock.flags.feedList=500;__mock.flags.feedLatest=500'); await send(); await wait_title('Chưa chắc đã gửi'); check('Mã: 502' in await note(),'không xem lại được thì vẫn báo chưa chắc'); await press('Đã hiểu')
    await m('__mock.flags.postRejects=400;__mock.flags.feedQuery=__mock.flags.feedList=__mock.flags.feedLatest=0'); await send(); await wait_title('Ôi, chưa gửi được rồi!'); await press('Đóng'); await m('__mock.flags.postRejects=false;for(let i;(i=__mock.feed.findIndex(p=>p.id.startsWith("moi")))>=0;)__mock.feed.splice(i,1)')

async def web(page,up,check,press,title):
    async def send(): await page.click('#send'); await press('Đăng ngay')
    mode={'how':''}; count=lambda: sum(x['path']=='/postMomentV2' for x in up('_log')); note=lambda: page.text_content('#modalNote')
    async def cut(route):
        order=json.loads(base64.b64decode(route.request.headers.get('x-kk-order','e30=')))
        if not order.get('url','').endswith('/postMomentV2') or not mode['how']: return await route.fallback()
        if mode['how']=='dut': await route.fetch(); return await route.abort() # Locket đã nhận, câu trả lời rơi mất trên đường về
        if mode['how']=='mat': return await route.abort()
        await route.fulfill(status=429,content_type='application/json',body=json.dumps({'error':'Quá nhiều yêu cầu, chờ một phút nhé.'}))
    await page.route('**/api/relay',cut); up('_flags',{'luu':True}); n=count()
    mode['how']='dut'; await send(); await title('Đăng thành công rồi nè! 💖'); check(count()==n+1,'web: đứt mạng đúng lúc đăng mà bài đã tới thì tự tìm thấy, báo thành công'); await press('Đăng lại kiểu khác')
    mode['how']='mat'; await send(); await title('Chưa thấy bài trên Locket'); check('Mã: M' in await note(),'web: mất mạng trước khi tới nơi thì nói chưa thấy bài, kèm mã'); await page.wait_for_timeout(300); await page.screenshot(path='/tmp/shot-lac.png')
    mode['how']=''; await press('Gửi lại'); await press('Đăng ngay'); await title('Đăng thành công rồi nè! 💖'); check(count()==n+2,'web: bấm Gửi lại là đăng đúng một bài'); await press('Đăng lại kiểu khác')
    up('_flags',{'hong':2}); await send(); await page.wait_for_function('()=>document.getElementById("modalTitle").textContent.includes("tự gửi lại")',timeout=30000); await page.screenshot(path='/tmp/shot-lac3.png'); await title('Đăng thành công rồi nè! 💖'); check(count()==n+5,'web: Locket lỗi 502 hai lần thì tự gửi lại tới khi được'); await press('Đăng lại kiểu khác')
    mode['how']='day'; await send(); await title('Ôi, chưa gửi được rồi!'); check('chờ một phút' in await note() and count()==n+5,'web: máy chủ từ chối ngay thì biết chắc là chưa gửi'); await press('Đóng')
    up('_flags',{'luu':False}); await page.unroute('**/api/relay',cut)
