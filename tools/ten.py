"""Hình trang trí tên cho tấm Chụp chung, vẽ vào một tấm (www/img/ten.webp) và ghi vị trí từng hình (www/js/tenmap.js).
   Mỗi kiểu có ba hình: "duoi" nằm dưới tên (rộng 440, cao 88, gốc ở giữa); "trai" và "phai" nằm hai bên tên (gốc ở mép sát tên, cao 84).
   Kiểu mềm như tools/mem.py: không viền trắng, không có chữ.  Chạy:  python3 tools/ten.py [ảnh xem thử.png]"""
import asyncio, io, math, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M, mem2 as W
from nhan_dan import T, P, L, C, R, lg, rg
from mem import soft, shadow, blur

ROOT = Path(__file__).resolve().parent.parent
flip = lambda body: f'<g transform="scale(-1 1)">{body}</g>'
both = lambda f: flip(f()) + f()                                             # hai nửa đối xứng, vẽ nửa bên phải
twinkle = lambda x, y, s, c='#ffd98a': T(x, y, s, P('M0-20Q2-2 20 0Q2 2 0 20Q-2 2-20 0Q-2-2 0-20Z', c))
bead = lambda x, y, r, a='#ffffff', b='#f3d9e2', deep='#b98aa0': soft(C(x, y, r, rg(a, b)), r*.42, deep, .45, .85)
CREAM = ('#fffafb', '#ffd5e0', '#e58aa8'); ROSE = ('#ffb3c8', '#f4668f', '#b82a5c'); PINK = ('#ffd3df', '#ff8fb1', '#d0487a')

def ribbon(a, b, deep, far=200, k=1):
    """Dải lụa uốn sóng bên phải, đuôi cắt chữ V."""
    d = f'M14 -6C52-30 84 26 {far*.62:.0f} 2 {far*.76:.0f}-12 {far*.88:.0f}-12 {far} 0L{far-13} 12 {far+3} 27C{far*.9:.0f} 15 {far*.78:.0f} 14 {far*.64:.0f} 27 {far*.42:.0f} 50 50-2 14 20Z'
    folds = blur(L(f'M22 0C54-18 84 32 {far*.62:.0f} 9 {far*.78:.0f}-5 {far*.88:.0f}-5 {far-12} 4', '#ffffff', 4, .6), 1.6) + blur(L(f'M22 14C54-2 84 44 {far*.63:.0f} 21 {far*.78:.0f} 8 {far*.88:.0f} 9 {far-8} 20', deep, 4, .28), 1.8)
    return T(0, 0, k, soft(P(d, lg(a, b, 1, .4)), 5, deep, .42, .8) + folds)
def print_(c='#f3c59c'):
    """Dấu chân mèo: một đệm to, bốn ngón."""
    return soft(P('M0-4C12-4 21 8 20 18 19 27 9 27 0 24-9 27-19 27-20 18-21 8-12-4 0-4Z', c) + ''.join(N.E(x, y, 6.4, 8.4, c, r=r) for x, y, r in ((-21, -8, -24), (-8, -19, -8), (8, -19, 8), (21, -8, 24))), 3, '#b8743c', .34, .7)
def twigs(items): return ''.join(T(x, y, s, body, r) for x, y, s, r, body in items)

# --- trơn
LINE = '#d9a7b8'
def tron(): return both(lambda: P('M22 0C70-3.4 130-2.6 176 0 130 2.6 70 3.4 22 0Z', LINE)) + T(0, 0, .34, M.heart('#ffd9e2', '#f08aa8', '#c0446f'))
def tron_(): return P('M0 0C-46-3.2-96-2.4-138 0-96 2.4-46 3.2 0 0Z', LINE) + T(-152, 0, .2, M.heart('#ffd9e2', '#f08aa8', '#c0446f'))
# --- trái tim
def tim():
    string = lambda: L('M20 18Q120 34 206-16', '#f0a9bf', 3.2, .9) + T(80, 14, .56, M.heart(*CREAM), -8) + T(134, 6, .43, M.heart(*ROSE), -16) + T(179, -9, .31, M.heart(*CREAM), -24) + T(209, -23, .2, M.heart(*ROSE), -30)
    return shadow(both(string) + T(0, 8, .9, M.heart(*PINK)), 4, 5, '#8a3a5c', .26) + twinkle(52, -24, .42) + twinkle(-108, -26, .34) + twinkle(-52, -30, .22, '#ffc4d6')
def tim_(): return shadow(L('M0 10Q-70 26-166-12', '#f0a9bf', 3.2, .9) + T(-34, 6, .68, M.heart(*PINK), 8) + T(-90, 9, .5, M.heart(*CREAM), 14) + T(-133, -1, .36, M.heart(*ROSE), 20) + T(-166, -15, .22, M.heart(*CREAM), 28), 4, 5, '#8a3a5c', .26) + twinkle(-64, -26, .32)
# --- nơ lụa
SILK = ('#ffe3ea', '#f3a0bb', '#c05a80')
def no(): return shadow(both(lambda: T(26, -4, 1, ribbon(*SILK, far=178))), 4, 5, '#8a3a5c', .24) + T(0, 0, .52, M.bow(*SILK))
def no_(): return shadow(T(-62, 0, 1, flip(ribbon(*SILK, far=122, k=.86))), 4, 5, '#8a3a5c', .24) + T(-54, 0, .36, M.bow(*SILK), -5)
# --- hoa nhỏ
def hoa():
    half = lambda: twigs([(66, 14, .92, 86, M.sprig(5)), (58, 6, .66, 62, M.sprig(4)), (70, 18, .56, 104, M.sprig(3)), (92, -4, .56, 74, M.lavender()), (60, -8, .6, 40, M.baby(4)), (128, 8, .5, 80, M.baby(9))])
    mid = T(-74, 4, .62, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + T(74, 4, .62, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + T(-34, 24, .5, M.leaf(), 176) + T(34, 24, .5, M.leaf(), 4) + T(0, 0, .84, M.rose()) + T(-40, -20, .5, M.daisy()) + T(42, -18, .56, M.daisy()) + T(-112, 12, .46, M.daisy()) + T(112, 14, .42, M.daisy())
    return shadow(both(half) + mid, 4, 5, '#4a5a4a', .24)
def hoa_(): return shadow(twigs([(-66, 6, .78, -86, M.sprig(5)), (-60, 12, .5, -106, M.sprig(3)), (-70, 0, .5, -66, M.lavender()), (-60, -4, .46, -50, M.baby(4))]) + T(-36, 2, .64, M.rose()) + T(-76, 8, .48, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + T(-58, -20, .46, M.daisy()) + T(-12, 22, .4, M.daisy()), 4, 5, '#4a5a4a', .24)
# --- gấu thỏ
def gau():
    dots = T(-140, 14, .3, M.heart(*PINK), 10) + T(-174, 4, .22, M.heart(*CREAM), 18) + T(-200, -8, .15, M.heart(*PINK), 24) + T(178, 14, .24, M.heart(*PINK), -12) + T(204, 0, .16, M.heart(*CREAM), -22)
    return dots + T(-70, 2, .46, M.bear()) + T(72, 6, .54, M.bunny()) + T(-8, -24, .3, M.heart(*ROSE), -6)
def gau_(): return T(-48, 2, .44, M.bear()) + T(-112, 14, .27, M.heart(*PINK), 10) + T(-140, 4, .18, M.heart(*CREAM), 18)
def gau2(): return T(74, 6, .5, M.bunny()) + T(170, 12, .24, M.heart(*PINK), -14)
# --- mèo
GREY = ('#ffffff', '#cfd5e6', '#5a6488', '#aab3cc')
def meo():
    prints = lambda: ''.join(T(x, y, .42, print_(), r) for x, y, r in ((156, 14, 60), (182, -4, 74), (208, 10, 66)))
    return both(prints) + T(-50, 5, .38, W.cat(), -4) + T(50, 5, .38, W.cat(*GREY), 4) + T(0, 24, .34, M.heart(*PINK)) + T(-114, 14, .4, W.fish(), -14) + T(112, 14, .42, M.yarn())
def meo_(): return T(-46, 4, .36, W.cat(), -4) + T(-112, 14, .38, W.fish(), -12)
def meo2(): return T(46, 4, .36, W.cat(*GREY), 4) + T(106, 14, .4, M.yarn())
# --- mây sao
NIGHT = ('#ffffff', '#dcd7ff', '#7a6ac0')
def may():
    side = lambda: L('M150-30V-6', '#c9c0ee', 2, .9) + T(150, 6, .36, M.star()) + L('M190-34V-18', '#c9c0ee', 2, .9) + T(190, -9, .24, M.star()) + twinkle(214, 14, .3) + twinkle(126, -26, .26, '#cfc6ff')
    return both(side) + T(-8, -4, .4, M.moon()) + T(-70, 14, .66, M.cloud(*NIGHT)) + T(70, 14, .66, M.cloud(*NIGHT)) + T(4, 24, .44, M.cloud('#ffffff', '#ece8ff', '#7a6ac0')) + twinkle(38, -26, .36)
def may_(): return T(-54, 10, .58, M.cloud(*NIGHT)) + T(-62, -20, .34, M.star(), -10) + T(-124, -2, .24, M.star(), 12) + twinkle(-148, 20, .3) + twinkle(-14, -26, .28)
# --- dâu kem
def dau():
    side = lambda: T(66, 26, .7, M.swirl()) + T(120, 8, .5, M.berry(), 12) + T(160, 24, .42, M.swirl('#ffffff', '#ffd9e4')) + T(192, 6, .26, M.heart(*PINK), -14) + T(212, -8, .16, M.heart(*CREAM), -20)
    return both(side) + T(-30, 22, .42, M.leaf(), 170) + T(30, 22, .42, M.leaf(), 10) + T(0, 4, .98, M.berry())
def dau_(): return T(-40, 2, .82, M.berry(), -6) + T(-94, 24, .56, M.swirl()) + T(-138, 8, .38, M.berry(), -14)
# --- biển
def bien():
    pearls = lambda: L('M58 14Q130 34 212-10', '#cfe0ea', 2, .9) + ''.join(bead(x, y, r) for x, y, r in ((122, 18, 9), (143, 16, 7.4), (162, 12, 8.6), (181, 6, 6.6), (198, -1, 7.4), (212, -9, 5.4)))
    return T(-84, 34, .44, W.coral(), -14) + T(86, 34, .44, W.coral('#ffe0c9', '#f9b28a', '#c26a3a'), 14) + shadow(both(pearls), 3, 4, '#4a7088', .24) + T(-68, 10, .42, W.starfish(), -12) + T(70, 12, .4, W.shell('#fffaf0', '#ffd9b0', '#c98a4a'), 10) + T(0, 2, .62, W.shell())
def bien_(): return shadow(L('M-60 14Q-110 24-164-4', '#cfe0ea', 2, .9) + ''.join(bead(x, y, r) for x, y, r in ((-122, 15, 7.6), (-140, 10, 6.2), (-156, 3, 7.2))), 3, 4, '#4a7088', .24) + T(-42, 2, .54, W.shell(), -6) + T(-92, 12, .38, W.starfish(), 12)
# --- Noel
RED = ('#ffb0b0', '#e2485c', '#8c1530')
def noel():
    side = lambda: twigs([(40, 6, .82, 85, M.pine(12, 1)), (56, 12, .54, 100, M.pine(9, 2)), (60, 0, .52, 68, M.pine(9, 3))]) + T(140, 6, .36, M.holly(), 10)
    return shadow(both(side), 4, 5, '#1f3a30', .26) + T(-98, 14, .4, M.bauble()) + T(98, 14, .4, M.bauble('#fff3c8', '#f2b84e', '#a8641a')) + T(-56, 20, .3, M.bauble('#fff3c8', '#f2b84e', '#a8641a')) + T(56, 20, .3, M.bauble()) + T(0, 14, .46, M.bell()) + T(0, -14, .4, M.bow(*RED))
def noel_(): return shadow(twigs([(-46, 4, .72, -85, M.pine(11, 1)), (-56, 9, .46, -101, M.pine(8, 2)), (-58, -2, .44, -68, M.pine(8, 3))]), 4, 5, '#1f3a30', .26) + T(-44, 2, .62, M.holly(), -8) + T(-92, 14, .36, M.bauble())
def noel2(): return shadow(twigs([(46, 4, .72, 85, M.pine(11, 1)), (56, 9, .46, 101, M.pine(8, 2)), (58, -2, .44, 68, M.pine(8, 3))]), 4, 5, '#1f3a30', .26) + T(42, 6, .42, M.bell(), 8) + T(92, 14, .36, M.bauble('#fff3c8', '#f2b84e', '#a8641a'))
# --- Tết
def tet():
    return T(-26, 24, .58, flip(M.twig(2)), -4) + T(26, 24, .58, M.twig(2, M.APRICOT), 4) + T(-22, 2, .56, M.envelope(), -12) + T(22, 2, .56, M.envelope(), 10) + T(0, 28, .42, M.ingot())
def tet_(): return T(-14, 20, .5, flip(M.twig(2)), -3) + T(-26, 1, .5, M.envelope(), -10)
def tet2(): return T(14, 18, .5, M.twig(2, M.APRICOT), 3) + T(28, -4, .42, M.lantern(), 4)
# --- sinh nhật
def flags(tones, far): return L(f'M44-30Q{far*.6:.0f} 14 {far}-32', '#e9b8c8', 2.6, .95) + ''.join(T(x, y, 1, soft(P('M-11-3H11L0 22Z', lg(*c)), 2.6, '#a04a78', .36, .7), r) for x, y, r, c in tones)
def sinhnhat():
    side = lambda: flags([(70, -17, 20, ('#ffd6e2', '#ff9fbf')), (98, -9, 10, ('#fff2c4', '#ffd36a')), (127, -7, -2, ('#d5ecff', '#9bc8f5')), (156, -11, -14, ('#e3f7dc', '#a6dcae')), (183, -20, -24, ('#ecdfff', '#c4a8f2'))], 206)
    return both(side) + T(-72, 14, .46, W.gift(), -6) + T(72, 14, .46, W.gift(('#dff0ff', '#a5cdf7'), ('#ffffff', '#e8f3ff'), '#3a5fa0', ('#ffe9a6', '#f5bd4e', '#a8641a')), 6) + T(0, 4, .42, W.cupcake()) + ''.join(C(x, y, 3.4, c, o=.95) for x, y, c in ((-116, 26, '#ffc857'), (118, 30, '#ff9fbf'), (-146, 34, '#9bc8f5'), (150, 24, '#a6dcae'), (-34, -30, '#c4a8f2'), (36, -32, '#ffc857')))
def sinhnhat_(): return T(-40, 6, .4, W.cupcake(), -4) + T(-96, 14, .38, W.gift(), -6) + ''.join(C(x, y, 3.4, c, o=.95) for x, y, c in ((-74, -24, '#ffc857'), (-134, 2, '#9bc8f5'), (-10, -22, '#ff9fbf'), (-120, -20, '#c4a8f2')))
def sinhnhat2(): return T(38, 8, .43, W.gift(('#dff0ff', '#a5cdf7'), ('#ffffff', '#e8f3ff'), '#3a5fa0', ('#ffe9a6', '#f5bd4e', '#a8641a')), 5) + T(94, 12, .44, M.popper(), 0) + ''.join(C(x, y, 3.4, c, o=.95) for x, y, c in ((72, -26, '#a6dcae'), (126, -20, '#ffc857'), (136, 6, '#ff9fbf'), (104, -31, '#9bc8f5')))

# --- hai bạn ngồi giữ chỗ khi ghế chưa có ảnh
def ghe1(): return T(0, 6, 1.18, M.bear())
def ghe2(): return T(0, 10, 1.14, W.cat(*GREY))

# mã kiểu -> (dưới, trái, phải); không ghi phải thì lật từ trái sang.
ART = {'tron': (tron, tron_), 'tim': (tim, tim_), 'no': (no, no_), 'hoa': (hoa, hoa_), 'gau': (gau, gau_, gau2), 'meo': (meo, meo_, meo2), 'may': (may, may_),
       'ghe1': (ghe1,), 'ghe2': (ghe2,), 'dau': (dau, dau_), 'bien': (bien, bien_), 'noel': (noel, noel_, noel2), 'tet': (tet, tet_, tet2), 'sinhnhat': (sinhnhat, sinhnhat_, sinhnhat2)}
K = 1.15

async def main(preview=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': 900, 'height': 460}); cells = []
        for name, parts in ART.items():
            for part, make in zip(('duoi', 'trai', 'phai'), parts):
                N.reset(); body = make(); w, h = 620, 300
                await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{w*K:.0f}" height="{h*K:.0f}" viewBox="{-w/2} {-h/2} {w} {h}"><defs>{"".join(N.DEFS.values())}</defs>{body}</svg>')
                im = Image.open(io.BytesIO(await page.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': round(w*K), 'height': round(h*K)}))).convert('RGBA')
                box = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox(); im = im.crop(box); at = [box[0]/K-w/2, box[1]/K-h/2]
                print(f'{name:9} {part}: x {at[0]:6.0f}..{at[0]+im.width/K:4.0f}  y {at[1]:4.0f}..{at[1]+im.height/K:3.0f}'); cells.append((f'{name}-{part}', im, *at))
        await b.close()
    width, gap, x, y, shelf, spots = 1024, 4, 0, 0, 0, {}
    for cell in sorted(cells, key=lambda c: -c[1].height):
        im = cell[1]
        if x+im.width > width: x, y, shelf = 0, y+shelf+gap, 0
        spots[cell[0]] = (x, y); x += im.width+gap; shelf = max(shelf, im.height)
    sheet = Image.new('RGBA', (width, y+shelf))
    for name, im, *_ in cells: sheet.paste(im, spots[name])
    sheet.save(ROOT / 'www/img/ten.webp', quality=88, method=6, alpha_quality=95)
    rows = []
    for name, parts in ART.items():
        mine = [(part, *next((im, ox, oy) for n, im, ox, oy in cells if n == f'{name}-{part}')) for part in ('duoi', 'trai', 'phai')[:len(parts)]]
        rows.append(f"  {name}: {{ " + ', '.join(f"{part}: [{', '.join(str(v) for v in (*spots[f'{name}-{part}'], im.width, im.height, round(ox, 1), round(oy, 1)))}]" for part, im, ox, oy in mine) + ' },')
    (ROOT / 'www/js/tenmap.js').write_text(f'// Vị trí từng hình trang trí tên trong img/ten.webp, do tools/ten.py ghi: [trái, trên, rộng, cao, lệch ngang, lệch dọc so với gốc hình].\nexport const DENSE = {K}; // điểm ảnh mỗi đơn vị\nexport const PLATES = {{\n' + '\n'.join(rows) + '\n};\n')
    print(sheet.size, (ROOT / 'www/img/ten.webp').stat().st_size//1024, 'KB,', len(cells), 'hình')
    if preview: bg = Image.new('RGBA', sheet.size, '#fffaf6'); bg.alpha_composite(sheet); bg.convert('RGB').save(preview)
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:2]))
