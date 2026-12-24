"""Bong bóng chỉ chỗ tắt câu hỏi camera, micrô của iPhone; chỉ có ở bản web (web/client/permit.js).
Bảng hỏi thật chỉ hiện trên iPhone, nên ở đây giả phần máy: đang ở trạng thái 'prompt' và chưa ai trả lời. Số đo bảng hỏi lấy từ iPhone thật và máy ảo iOS 26.5:
rộng 320, cao 176, nằm giữa vùng an toàn; mở trong thẻ Safari thì trang nằm lệch lên so với màn hình khoảng 32px."""
URL='http://localhost:8787'
SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1'
OLD=SAFARI.replace('18_7','17_5').replace('26.5','17.5'); CHROME=SAFARI.replace('Version/26.5','CriOS/143.0.7499.108'); IPAD='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15'
ANDROID='Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
FAKE='''([alone,ipad,tall])=>{if(tall)Object.defineProperty(Screen.prototype,"height",{get:()=>tall});if(alone)Object.defineProperty(Navigator.prototype,"standalone",{get:()=>true});
 if(ipad){Object.defineProperty(Navigator.prototype,"platform",{get:()=>"MacIntel"});Object.defineProperty(Navigator.prototype,"maxTouchPoints",{get:()=>5})}
 const real=MediaDevices.prototype.getUserMedia,query=Permissions.prototype.query,saved=JSON.parse(localStorage.getItem('may')||'{}');
 window.may={camera:'prompt',microphone:'prompt',slow:0,biet:true,cu:false,...saved,cho:null,tu:null,xin:0,thay:[]};
 Permissions.prototype.query=function(d){return d.name in may?(may.biet?Promise.resolve({state:may[d.name]}):Promise.reject(new TypeError('x'))):query.call(this,d)};
 MediaDevices.prototype.getUserMedia=function(want){const name=want.video?'camera':'microphone';may.xin++;const go=()=>new Promise(r=>setTimeout(r,may.slow)).then(()=>real.call(this,want));
  return may[name]==='granted'&&!may.cu?go():new Promise((ok,no)=>{may.cho=()=>{may[name]='granted';may.cu=false;go().then(ok,no)};may.tu=()=>no(new DOMException('x','NotAllowedError'))})};
 new MutationObserver(()=>{const p=document.getElementById('permit'),now=Boolean(p&&!p.hidden&&!p.classList.contains('gone'));if(now!==(may.thay.at(-1)?.[0]??false))may.thay.push([now,Math.round(performance.now())])}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']})}'''
LOOK='''()=>{const p=document.getElementById('permit');if(!p||p.hidden)return null;const r=p.getBoundingClientRect(),t=p.querySelector('.permit-tail').getBoundingClientRect(),top=document.elementFromPoint(innerWidth/2,(r.top+r.bottom)/2);
 return {top:r.top,left:r.left,right:innerWidth-r.right,tail:t.bottom,wide:[...p.querySelectorAll('p,li')].some(n=>n.scrollWidth>n.clientWidth+1),way:[...p.querySelectorAll('.permit-way b')].map(b=>b.textContent).join(' › '),line:new Set([...p.querySelectorAll('.permit-way>b')].map(b=>Math.round(b.getBoundingClientRect().top))).size,rows:[...p.querySelectorAll('li')].map(l=>l.textContent).join(' | '),text:p.querySelector('.permit-way').textContent,through:!p.contains(top)}}'''
async def web(b,opt,check,errors):
    async def phone(W=393,H=852,T=59,B=34,agent=SAFARI,alone=True,locale='vi-VN',ipad=False,tall=0):
        async def thick(route):
            r=await route.fetch(); await route.fulfill(response=r,body=(await r.text()).replace('env(safe-area-inset-top,0px)',f'{T}px').replace('env(safe-area-inset-bottom,0px)',f'{B}px'))
        c=await b.new_context(**{**opt,'viewport':{'width':W,'height':H},'user_agent':agent},locale=locale,service_workers='block',permissions=['camera','microphone']); await c.add_init_script(f'({FAKE})([{str(alone).lower()},{str(ipad).lower()},{tall}])')
        p=await c.new_page(); p.set_default_timeout(20000); p.on('pageerror',lambda e:errors.append('hỏi '+str(e))); await p.route('**/css/app.css',thick); await p.goto(URL); await p.wait_for_selector('#login:not([hidden])'); return c,p
    ask=lambda p,want='video': p.evaluate('w=>{navigator.mediaDevices.getUserMedia({[w]:true}).catch(()=>{})}',want)
    seen=lambda p: p.wait_for_selector('#permit:not([hidden]):not(.gone)',timeout=4000)
    gone=lambda p,ms=1200: p.wait_for_function('()=>{const p=document.getElementById("permit");return !p||p.hidden||p.classList.contains("gone")}',timeout=ms)
    # nằm gọn phía trên bảng hỏi, trên mọi cỡ máy và trong thẻ Safari
    for name,W,H,T,B,alone,shift in (('430x932',430,932,59,34,True,0),('402x812 (Safari báo hụt 62px)',402,812,62,34,True,31),('402x874',402,874,62,34,True,0),('375x667',375,667,20,0,True,0),('320x568 (phóng to màn hình)',320,568,20,0,True,0),('thẻ Safari 402x714',402,714,0,0,False,32)):
        c,p=await phone(W,H,T,B,alone=alone,tall=874 if 'hụt' in name else 0); await ask(p); await seen(p); await p.wait_for_timeout(600); s=await p.evaluate(LOOK); top=(T+H-B)/2+shift-88
        check(s['top']>=8 and s['left']>=8 and abs(s['left']-s['right'])<1 and 4<=top-s['tail']<=50 and not s['wide'] and s['line']==1 and s['through'],f"{name}: bong bóng từ {s['top']:.0f} tới {s['tail']:.0f}, bảng hỏi bắt đầu ở {top:.0f}"); await p.screenshot(path=f'/tmp/shot-hoi-{W}.png'); await c.close()
    # tên mục đúng như máy đang ghi
    for name,kw,way,rows in (('iOS 18 trở lên',{},'Cài đặt › Ứng dụng › Safari','CameraCho phép | MicrôCho phép'),('iOS 17',dict(agent=OLD),'Cài đặt › Safari','CameraCho phép | MicrôCho phép'),('máy tiếng Anh',dict(locale='en-US'),'Settings › Apps › Safari','CameraAllow | MicrophoneAllow'),
                             ('Chrome trên iPhone',dict(agent=CHROME,alone=False),'Safari › Cài đặt › Ứng dụng › Safari','CameraCho phép | MicrôCho phép'),('iPad',dict(W=820,H=1180,T=24,B=20,agent=IPAD,ipad=True,alone=False),'Cài đặt › Ứng dụng › Safari','CameraCho phép | MicrôCho phép')):
        c,p=await phone(**kw); await ask(p); await seen(p); s=await p.evaluate(LOOK); check(s['way']==way and s['rows']==rows and s['text'].startswith('Mở web bằng Safari, rồi vào' if 'Chrome' in name else 'Vào'),f"{name}: {s['way']} · {s['rows']}"); await c.close()
    # cả luồng: vào màn chụp thì hỏi camera, cho phép là cất ngay dù camera còn khởi động
    c,p=await phone(); await p.fill('#email','baonguyen@example.com'); await p.fill('#password','dung-mat-khau'); await p.click('#loginButton'); await p.wait_for_selector('#home:not([hidden])'); await seen(p); check('Muốn dòng này không hiện lên mỗi khi vào web?' in await p.text_content('#permit'),'iPhone đang hỏi camera thì hiện hướng dẫn')
    await p.wait_for_timeout(400); await p.screenshot(path='/tmp/shot-hoi.png'); await p.evaluate('()=>{may.slow=1500;may.cho()}'); await gone(p,800); check(not await p.evaluate('document.getElementById("camera").videoWidth>0'),'bấm Cho phép là cất ngay, không đợi camera khởi động'); await p.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); check(await p.locator('#permit').is_hidden(),'camera lên thì bong bóng đã biến mất')
    await p.evaluate('()=>{may.slow=0;may.thay=[]}'); await p.click('#flip'); await p.wait_for_timeout(1200); check(await p.evaluate('may.thay.length===0&&document.getElementById("camera").videoWidth>0'),'đổi camera thì không hỏi, không hiện')
    # quay video thì tới lượt micrô
    await p.click('#modes [data-mode=video]'); await p.click('#shutter'); await seen(p); check(True,'iPhone hỏi micrô cũng hiện hướng dẫn'); await p.evaluate('may.cho()'); await p.wait_for_selector('#home.recording'); await gone(p); check(True,'cho phép micrô thì cất và quay luôn')
    await p.wait_for_timeout(900); await p.click('#shutter'); await p.wait_for_selector('#editor:not([hidden])'); await p.click('#editorClose'); await p.wait_for_selector('#home:not([hidden])')
    # đã cho phép trong Cài đặt: mở lại không hỏi, camera có mở chậm cũng không hiện gì
    await p.evaluate('localStorage.setItem("may",JSON.stringify({camera:"granted",microphone:"granted",slow:2400}))'); await p.reload(); await p.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); r=await p.evaluate('[may.thay.length,may.xin,Boolean(document.getElementById("permit"))]'); check(r==[0,1,False],'đã cho phép trong Cài đặt thì không hiện nữa, dù camera mở chậm')
    # cũng đã cho phép trong Cài đặt, nhưng camera treo hẳn: vẫn không hiện
    await p.evaluate('()=>{may.cu=true;may.thay=[];document.getElementById("flip").click()}'); await p.wait_for_timeout(2600); check(await p.evaluate('may.thay.length===0'),'đã cho phép trong Cài đặt thì camera có đứng im cũng không hiện')
    # mới cho phép ở lượt mở này: rời trang hơn một phút là máy hỏi lại, dù vẫn báo đã cho phép
    await p.evaluate('localStorage.setItem("may","{}")'); await p.reload(); await seen(p); await p.evaluate('may.cho()'); await gone(p); await p.wait_for_function('()=>document.getElementById("camera").videoWidth>0')
    await p.evaluate('()=>{may.cu=true;may.thay=[];document.getElementById("flip").click()}'); await p.wait_for_timeout(900); r=await p.evaluate('may.thay.length'); await seen(p); await p.wait_for_timeout(700); s=await p.evaluate(LOOK); await p.evaluate('may.cho()'); await gone(p); check(r==0 and s and s['rows'].startswith('Camera'),'quay lại sau hơn một phút, máy hỏi lại thì cũng hiện')
    # vừa quay lại từ app khác, máy báo 'prompt' một nhịp rồi mở thẳng: không được nháy lên
    await p.wait_for_timeout(400); await p.evaluate('()=>{may.camera="prompt";may.thay=[];may.slow=900;setTimeout(()=>{may.camera="granted";may.cho?.()},220);document.getElementById("flip").click()}'); await p.wait_for_timeout(2300); check(await p.evaluate('may.thay.length===0&&document.getElementById("camera").videoWidth>0'),'máy báo nhầm một nhịp rồi mở thẳng thì không nháy lên')
    # bấm Hủy, rồi thử lại
    await p.evaluate('localStorage.setItem("may","{}")'); await p.reload(); await seen(p); await p.evaluate('may.tu()'); await gone(p); await p.wait_for_selector('#cameraOff:not([hidden])'); check(True,'bấm Hủy thì cất, khung ngắm nhắc như cũ'); await p.click('#cameraRetry'); await seen(p); check(True,'hỏi lại thì hiện lại')
    # máy không cho biết trạng thái: chỉ hiện khi chờ lâu
    await p.evaluate('localStorage.setItem("may",JSON.stringify({camera:"granted",biet:false,slow:500}))'); await p.reload(); await p.wait_for_function('()=>document.getElementById("camera").videoWidth>0'); r=await p.evaluate('may.thay.length'); await p.evaluate('localStorage.setItem("may",JSON.stringify({biet:false}))'); await p.reload(); await seen(p); await p.evaluate('may.cho()'); await gone(p); check(r==0,'iOS cũ không cho biết trạng thái: mở nhanh thì thôi, chờ lâu mới hiện'); await c.close()
    # máy khác không bị hỏi đi hỏi lại nên không cần
    c,p=await phone(agent=ANDROID,alone=False); await ask(p); await p.wait_for_timeout(1800); check(await p.evaluate('may.xin===1&&!document.getElementById("permit")'),'Android không hiện'); await c.close()
