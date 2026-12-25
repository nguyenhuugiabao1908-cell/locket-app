"""Ngọn lửa của chuỗi ngày nhắn tin: một ngọn cho lúc mới bắt đầu và một ngọn cho mỗi mốc, xếp 3×3 vào www/img/lua.webp.
   Thứ tự phải khớp với MARKS trong www/js/streak.js. Kiểu mềm như tools/mem.py: không viền trắng, không có chữ.
   Chạy:  python3 tools/lua.py                ghi vào www
          python3 tools/lua.py --xem tệp.png  chỉ vẽ thử, kèm cỡ nhỏ như trong danh sách tin nhắn"""
import asyncio, io, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M, ten as TEN
from nhan_dan import T, P, L, E, C, mirror
from mem import INK, soft, shadow, blur, clip, shine, eyes, shut, blush, smile
from dan import vuongmien

ROOT, CELL = Path(__file__).resolve().parent.parent, 256
BODY = 'M8-108C12-76 56-58 74-14 92 36 64 92 0 94-66 92-94 40-76-8-70-26-58-36-56-56-40-48-31-34-30-18-14-40-16-80 8-108Z'
CORE = 'M4-30C10-8 40 2 44 36 47 66 26 84 0 84-28 84-48 64-42 38-38 20-27 14-23 0-13 4-8 12-7 20 1 4-3-14 4-30Z'
def dye(stops, y1=-108, y2=94):
    """Màu chuyển từ ngọn xuống gốc, nhiều chặng."""
    k = f'lua{len(N.DEFS)}'
    N.DEFS[k] = f'<linearGradient id="{k}" gradientUnits="userSpaceOnUse" x1="0" y1="{y1}" x2="0" y2="{y2}">' + ''.join(f'<stop offset="{i/(len(stops)-1):.3f}" stop-color="{c}"/>' for i, c in enumerate(stops)) + '</linearGradient>'
    return f'url(#{k})'
def flame(outer, core, deep, glow, face, cheek='#ff7f9c'):
    halo = blur(P(BODY, glow, o=.55), 13)
    body = soft(P(BODY, dye(outer)), 12, deep, .36, .8)
    heart = blur(P(CORE, dye(core, -30, 84), o=.95), 3.2)
    return halo + shadow(body + heart + shine(-52, 22, 7, 17, 12, .6, 2.6) + shine(26, -46, 4.5, 14, -32, .55, 2), 5, 6, deep, .32) + T(0, 42, 1, face + blush(35, 11, 10, cheek, .6))
awake = lambda: eyes(19, 0, 7.2) + smile(9, 6.4)
happy = lambda: shut(20, 0, 8.5) + smile(9, 6.4)
twinkle = TEN.twinkle

def moi(): return flame(('#ff8a6b', '#ff9d5c', '#ffb84f'), ('#ffe9a0', '#fff4c9'), '#c2452a', '#ffb067', awake())
def m15(): return flame(('#ff7fa6', '#ff8fa0', '#ffb090'), ('#ffe0d0', '#fff1e4'), '#b8325c', '#ff9db8', happy()) + T(46, -42, .4, M.bow(), 20)
def m30(): return flame(('#a97bf0', '#c08bf5', '#e3a5f3'), ('#f4dcff', '#fdf1ff'), '#5f35a8', '#c79bff', awake(), '#f77fb8') + T(46, -48, .74, M.star(), 16) + twinkle(-84, -56, .5, '#f0dcff') + twinkle(92, 14, .38, '#f0dcff')
def m50(): return flame(('#3fc6b0', '#63d6b0', '#a6ebb4'), ('#e2fbd8', '#f7ffea'), '#17756a', '#7fe3c4', happy()) + T(30, -72, .54, M.leaf(), -62) + T(36, -66, .5, M.leaf(), 8) + T(38, -58, .62, M.daisy())
def m100(): return flame(('#ff9f2e', '#ffbb3d', '#ffdc6b'), ('#fff3b8', '#fffbe2'), '#b05a10', '#ffd05c', awake(), '#ff8a6b') + T(24, -64, .4, vuongmien(), 14) + twinkle(-88, -40, .46, '#fff0b0') + twinkle(90, -34, .54, '#fff0b0')
def wings(k=.58, y=30): return T(44, y, k, M.angel()) + f'<g transform="scale(-1 1)">{T(44, y, k, M.angel())}</g>'
def m200(): return wings() + T(0, 8, .9, flame(('#4f9bf5', '#6db7fb', '#a5ddff'), ('#dff4ff', '#f5fcff'), '#1f4fa0', '#86c4ff', happy())) + twinkle(-70, -72, .46, '#e2f3ff') + twinkle(74, -76, .54, '#e2f3ff')
def m365():
    ring = blur(E(0, -92, 46, 13, 'none', '#ffe08a', 12, .7), 5) + soft(E(0, -92, 46, 13, 'none', '#ffd86b', 8), 3, '#a8641a', .4, .9)
    return T(0, 8, .92, flame(('#ff7fae', '#ffa27a', '#ffd76e', '#9fe39a', '#7fcbff', '#b79bff'), ('#fff6dd', '#ffffff'), '#7a3f8f', '#ffb7d9', awake())) + T(4, -14, 1, ring, 5) + T(-86, 36, .5, M.heart(), -18) + T(88, 26, .42, M.heart(), 16) + twinkle(-80, -40, .5, '#fff3bd') + twinkle(80, -48, .56, '#ffe3f2')
def m500():
    dust = ''.join(C(x, y, r, '#ffffff', o=o) for x, y, r, o in ((-46, 6, 2.4, .8), (40, -18, 2, .8), (56, 24, 2.6, .7), (8, -66, 2.2, .85), (-58, 40, 2, .6), (22, -40, 1.7, .7)))
    return T(-4, 4, .95, flame(('#3f3a92', '#6253c0', '#a27be6'), ('#e6d8ff', '#f8f1ff'), '#1d1852', '#8d7bf0', happy(), '#f083c0') + dust) + T(58, -62, .5, M.moon(), 8) + twinkle(-84, -52, .62, '#fff3bd') + twinkle(-94, 12, .36, '#e6dcff') + twinkle(98, 24, .44, '#fff3bd')
def m1000(): return wings(.58, 34) + T(0, 12, .88, flame(('#ff6fa8', '#d77bf0', '#7f8dff', '#6fd8f5'), ('#ffe9f6', '#ffffff'), '#4a2a92', '#e0a6ff', awake())) + T(20, -52, .42, vuongmien(), 12) + twinkle(-92, -66, .66, '#fff3bd') + twinkle(94, -62, .6, '#ffe3f7') + twinkle(-100, 82, .36, '#e2f3ff') + twinkle(100, 84, .42, '#fff3bd')
ALL = (moi, m15, m30, m50, m100, m200, m365, m500, m1000)

async def main(preview=None):
    sheet = Image.new('RGBA', (CELL*3, CELL*3))
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': CELL, 'height': CELL})
        for i, make in enumerate(ALL):
            N.reset(); body = make()
            await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{CELL}" height="{CELL}" viewBox="-128 -132 256 256"><defs>{"".join(N.DEFS.values())}</defs>{body}</svg>')
            im = Image.open(io.BytesIO(await page.screenshot(omit_background=True))).convert('RGBA'); sheet.paste(im, (i % 3*CELL, i//3*CELL))
            box = im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
            if min(box[0], box[1], CELL-box[2], CELL-box[3]) < 1: print('chạm mép', make.__name__, box)
        await b.close()
    if preview:
        view = Image.new('RGB', (CELL*9, CELL+110), '#2a1836')
        for i in range(9):
            im = sheet.crop((i % 3*CELL, i//3*CELL, (i % 3+1)*CELL, (i//3+1)*CELL)); view.paste(im, (i*CELL, 0), im); k = im.resize((66, 66), Image.LANCZOS); view.paste(k, (i*CELL+95, CELL+20), k)
        return view.save(preview)
    path = ROOT/'www/img/lua.webp'; sheet.save(path, quality=86, method=6, alpha_quality=94); print(sheet.size, path.stat().st_size//1024, 'KB')
if __name__ == '__main__': asyncio.run(main(sys.argv[2] if sys.argv[1:2] == ['--xem'] else None))
