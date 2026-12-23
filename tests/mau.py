"""Kiểm tra các mẫu PhotoBooth có sẵn: đủ tệp, dò đúng ô, cắt ảnh theo đúng hình ô, ảnh nhỏ trong danh sách khớp với mẫu."""
import json, subprocess
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
ROOT=Path(__file__).resolve().parent.parent
def catalog():
    """[(mã-kiểu, số ô, nhãn)…] và số mẫu mỗi hàng, đọc từ chính danh sách của app."""
    code="import { THEMES, ACROSS } from './www/js/boothlist.js'; console.log(JSON.stringify([THEMES.flatMap(([t, , k]) => k.map(([n, l]) => [`${t}-${n}`, n, l])), ACROSS]))"
    return json.loads(subprocess.run(['node','--input-type=module','-e',code],cwd=ROOT,capture_output=True,text=True,check=True).stdout)
async def run(page,m,check):
    names,across=catalog(); files=sorted(f.stem for f in (ROOT/'www/booth').glob('*.webp') if f.stem!='nho'); check(len(names)==54 and sorted(n for n,_,_ in names)==files,f'{len(names)} mẫu trong danh sách khớp với tệp')
    check(await page.locator('#boothCatalog button').count()==54 and await page.locator('#boothCatalog h4').count()==18,'54 mẫu, 18 chủ đề')
    r=await m('''(async()=>{const f=await import('./js/frames.js'),out={wrong:[],leak:[],lean:{},hole:[],clash:[]},probe=document.createElement('canvas').getContext('2d');
      for(const [t,,kinds] of f.THEMES)for(const [n] of kinds){const id=`${t}-${n}`,i=new Image();i.src=`booth/${id}.webp`;await i.decode();const {overlay,windows}=f.readFrame(i),d=overlay.getContext('2d').getImageData(0,0,1080,1080).data;
        if(windows.length!==n||windows.some(({rect:[x,y,w,h]})=>w<310||h<310||x<4||y<4||x+w>1076||y+h>1076))out.wrong.push(id);
        let two=0,none=0,cut=0,low=0,all=0;for(let y=4;y<1080;y+=12)for(let x=4;x<1080;x+=12){const open=d[(y*1080+x)*4+3]<128,hits=windows.filter(w=>probe.isPointInPath(w.path,x+.5,y+.5)).length;two+=hits>1;none+=open&&!hits;cut+=open;if(x>290&&x<790&&y>850&&y<1030){all++;low+=open}}
        if(two||none)out.leak.push([id,two,none]);if(cut/8100<(t==='nhatky'?.75:.78))out.hole.push([id,cut/8100]);out.least=Math.min(out.least??1,cut/8100);if(low/all<(t==='nhatky'?.8:.88))out.clash.push([id,low/all]);const angles=windows.map(w=>+(w.angle*180/Math.PI).toFixed(1));if(angles.some(Boolean))out.lean[id]=angles}
      return out})()''')
    check(not r['wrong'],f"dò đúng số ô và cỡ ô trong cả 54 mẫu {r['wrong']}"); check(not r['leak'],f"ảnh mỗi ô nằm trọn trong ô đó, không lem sang ô khác {r['leak'][:3]}"); check(not r['hole'],f"viền mỏng: mẫu nào cũng để thấy hơn ba phần tư ảnh, ít nhất {r['least']:.0%} {r['hole']}"); check(not r['clash'],f"giữa cạnh dưới để trống cho caption {r['clash']}")
    want={'nhatky-4':[-1.3,1.1,1.2,-1.2],'nhatky-3':[-1,1.4,-1.3]}; check(set(r['lean'])==set(want) and all(abs(a-b)<.35 for k,v in want.items() for a,b in zip(r['lean'][k],v)),f"ảnh nghiêng theo tờ giấy ở mẫu Nhật ký, các mẫu khác để thẳng {r['lean']}")
    # so ở cỡ rất nhỏ, chỉ phần kín của mẫu: ảnh nhỏ phải giống đúng mẫu của nó hơn mọi mẫu khác
    sheet=Image.open(ROOT/'www/booth/nho.webp').convert('RGB'); q,k=sheet.width//across,60; big=[Image.open(ROOT/f'www/booth/{n}.webp').convert('RGBA').resize((k,k),Image.BOX) for n,_,_ in names]; big=[(f.convert('RGB'),f.getchannel('A').point(lambda v:255 if v>252 else 0)) for f in big]; off=[]
    for i,(name,_,_) in enumerate(names):
        cell=sheet.crop((i%across*q,i//across*q,i%across*q+q,i//across*q+q)).resize((k,k),Image.BOX); far=[ImageStat.Stat(ImageChops.difference(cell,full).convert('L'),solid).mean[0] for full,solid in big]
        if far[i]>min(far) or far[i]>3.6: off.append((name,round(far[i],1),names[far.index(min(far))][0]))
    check(sheet.height==-(-len(names)//across)*q and not off,f'ảnh nhỏ trong danh sách đúng với từng mẫu (sai thì chạy lại tools/nho.py) {off[:4]}')
