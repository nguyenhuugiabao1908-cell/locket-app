"""Vẽ nhãn dán nhỏ (www/img/nd/*.webp) dùng cho khung tin nhắn, hiệu ứng rơi, hộp thoại và lịch sử. Hình gốc nằm ở nhan_dan.py.
   Cần playwright và pillow:  python3 tools/nd.py [tên…]"""
import asyncio, io, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N
from nhan_dan import *

OUT = Path(__file__).resolve().parent.parent / 'www/img/nd'
# Viền trắng kiểu nhãn dán cắt sẵn + bóng nhẹ.
CUT = f'<filter id="cut" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="3.6"/><feComponentTransfer result="o"><feFuncA type="linear" slope="16" intercept="-1"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="o" operator="in" result="w"/><feDropShadow in="w" dx="0" dy="4" stdDeviation="4" flood-color="#3a1c30" flood-opacity=".32" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
# tên tệp -> hình
SMALL = {'may': cloudy, 'dau': lambda: berry(True), 'trang': moon, 'long': dino, 'noel': lambda: T(0, 5, .94, santa()), 'tet': lixi2, 'gau': bear, 'meo': orange, 'sao': lambda: star(face=True), 'no': bow, 'axo': axo, 'tim': heart,
         # hiệu ứng rơi
         'lixi': lixi, 'mai': mai, 'dao': dao, 'vang': ingot, 'chung': chung, 'thong': tree, 'tuanloc': lambda: T(0, 6, .93, deer()), 'qua': gift, 'gung': ginger, 'keo': cane, 'shiba': shiba, 'chan': paw, 'xuong': bone, 'trung': egg,
         # hộp thoại và lịch sử
         'tenlua': rocket, 'tho': lambda: T(0, 9, .9, bunny()), 'mua': rainy, 'thungrac': bin_, 'mayanh': camera, 'phim': clapper, 'bong': balloon}
async def main(only):
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': 160, 'height': 160})
        for name, make in SMALL.items():
            if only and name not in only: continue
            N.reset(); body = make()
            await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="-94 -94 188 188"><defs>{CUT}{"".join(N.DEFS.values())}</defs><g filter="url(#cut)">{body}</g></svg>')
            Image.open(io.BytesIO(await page.screenshot(omit_background=True))).save(OUT / f'{name}.webp', quality=88, method=6, alpha_quality=100)
        await b.close()
    print(f'{len(only) or len(SMALL)} nhãn dán, cả thư mục {sum(f.stat().st_size for f in OUT.iterdir())//1024} KB')
if __name__ == '__main__': asyncio.run(main(sys.argv[1:]))
