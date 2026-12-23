"""Gom ảnh nhỏ của mọi mẫu PhotoBooth vào một tệp www/booth/nho.webp, theo đúng thứ tự trong www/js/boothlist.js.
   Ô ảnh được đặt sẵn cảnh màu nhạt để nhìn ra mẫu khi có ảnh.  Cần playwright, opencv, pillow và node:  python3 tools/nho.py [--xem tệp.jpg]"""
import asyncio, io, json, subprocess, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
S, CELL = 1080, 240

def catalog():
    """Đọc danh sách mẫu từ chính tệp của app: ([mã-kiểu…], số mẫu mỗi hàng)."""
    code = "import { THEMES, ACROSS } from './www/js/boothlist.js'; console.log(JSON.stringify([THEMES.flatMap(([t, , k]) => k.map(([n]) => `${t}-${n}`)), ACROSS]))"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', code], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

HILL = lambda y, a, b, c, color, o=1: f'<path d="M0 {y}C{a} {y-c} {b} {y+c*.8} 600 {y-c*.35}V600H0Z" fill="{color}" opacity="{o}"/>'
def scene(sky, sun, hills, extra=''):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="{sky[0]}"/><stop offset="1" stop-color="{sky[1]}"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="600" height="600" fill="url(#s)"/><circle cx="{sun[0]}" cy="{sun[1]}" r="{sun[2]*2.4}" fill="url(#g)"/><circle cx="{sun[0]}" cy="{sun[1]}" r="{sun[2]}" fill="{sun[3]}"/>{extra}{hills}</svg>'''
puff = lambda x, y, k: f'<g transform="translate({x} {y}) scale({k})" fill="#fff" opacity=".85"><circle cx="-46" r="28"/><circle cy="-18" r="40"/><circle cx="46" cy="-4" r="32"/><rect x="-74" y="0" width="152" height="30" rx="15"/></g>'
SCENES = [
    scene(('#ffd3e2', '#fff0e2'), (400, 210, 58, '#fffaf0'), HILL(430, 170, 380, 90, '#f7b4c8') + HILL(500, 240, 420, -70, '#ee97b4'), puff(170, 170, .9)),
    scene(('#c9e6ff', '#f1faff'), (190, 190, 52, '#fffdf2'), HILL(420, 200, 400, 30, '#a3d3f6') + HILL(490, 180, 420, -36, '#7fbfee'), puff(420, 200, 1)),
    scene(('#c3b7f8', '#f4e3ff'), (420, 180, 46, '#fff8df'), HILL(440, 150, 400, 80, '#b19fee') + HILL(510, 260, 430, -60, '#957fe0'), ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff"/>' for x, y, r in ((110, 120, 5), (230, 70, 4), (300, 190, 4), (520, 80, 4), (150, 250, 4)))),
    scene(('#d3f1e4', '#fdfbe6'), (180, 210, 54, '#fffdf0'), HILL(430, 220, 400, -80, '#a5dcc0') + HILL(500, 170, 420, 60, '#83c8a6'), puff(420, 150, .9)),
    scene(('#ffdcc2', '#fff6e4'), (410, 230, 62, '#fffdf2'), HILL(440, 190, 390, 80, '#fbbd96') + HILL(510, 230, 430, -60, '#f3a47b'), puff(170, 150, .8)),
    scene(('#ffc9dc', '#e9dcff'), (300, 210, 60, '#fffaf2'), HILL(440, 160, 420, -70, '#d6b6f2') + HILL(510, 240, 400, 60, '#b993e6'), puff(130, 140, .7) + puff(480, 170, .8)),
]
async def scenes():
    async with async_playwright() as p:
        browser = await p.chromium.launch(); page = await browser.new_page(viewport={'width': 600, 'height': 600}); out = []
        for svg in SCENES:
            await page.set_content(f'<body style="margin:0">{svg}'); out.append(np.array(Image.open(io.BytesIO(await page.screenshot())).convert('RGB')))
        await browser.close()
    return out

def fill(frame, views, shift):
    """Đặt cảnh vào từng ô trong suốt rồi phủ khung lên."""
    paint, alpha = frame[..., :3].astype(np.float32), frame[..., 3]; n, label, stats, _ = cv2.connectedComponentsWithStats((alpha < 128).astype(np.uint8), connectivity=4)
    back = np.full((S, S, 3), 255, np.uint8); rooms = sorted((i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > S*S*.02), key=lambda i: (stats[i, 1]//300, stats[i, 0]))
    for k, i in enumerate(rooms):
        x, y, w, h = stats[i, :4]; side = max(w, h); view = cv2.resize(views[(k+shift) % len(views)], (side, side), interpolation=cv2.INTER_AREA if side < 600 else cv2.INTER_CUBIC)[(side-h)//2:(side-h)//2+h, (side-w)//2:(side-w)//2+w]
        room = cv2.dilate((label[y:y+h, x:x+w] == i).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0; back[y:y+h, x:x+w][room] = view[room]
    o = alpha[..., None].astype(np.float32)/255; return np.clip(paint*o + back*(1-o), 0, 255).astype(np.uint8)

def main():
    names, across = catalog(); views = asyncio.run(scenes()); down = -(-len(names)//across); sheet = np.full((down*CELL, across*CELL, 3), 255, np.uint8); big = []
    for i, name in enumerate(names):
        full = fill(np.array(Image.open(ROOT / f'www/booth/{name}.webp').convert('RGBA')), views, i+i//across); big.append(full)
        r, c = divmod(i, across); sheet[r*CELL:(r+1)*CELL, c*CELL:(c+1)*CELL] = cv2.resize(full, (CELL, CELL), interpolation=cv2.INTER_AREA)
    out = ROOT / 'www/booth/nho.webp'; Image.fromarray(sheet).save(out, quality=82, method=6); print(f'{len(names)} mẫu, {sheet.shape[1]}×{sheet.shape[0]}, {out.stat().st_size//1024} KB')
    if '--xem' in sys.argv:
        q = 480; look = np.full((down*(q+10)-10, across*(q+10)-10, 3), 255, np.uint8)
        for i, full in enumerate(big): r, c = divmod(i, across); look[r*(q+10):r*(q+10)+q, c*(q+10):c*(q+10)+q] = cv2.resize(full, (q, q), interpolation=cv2.INTER_AREA)
        Image.fromarray(look).save(sys.argv[sys.argv.index('--xem')+1], quality=88)
if __name__ == '__main__': main()
