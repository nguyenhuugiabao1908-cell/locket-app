"""Vẽ mọi hình của khung caption vào một tấm (www/img/kc.webp) và ghi vị trí từng hình (www/js/kcmap.js).
   Cần playwright và pillow:  python3 tools/kc.py [ảnh xem thử.png]"""
import asyncio, io, json, math, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M
from nhan_dan import *
from khung import CUT

ROOT = Path(__file__).resolve().parent.parent
# Kiểu nhãn dán: tên -> (hình, số điểm ảnh mỗi đơn vị, độ dày viền trắng, nửa cạnh ô vẽ).
STICKERS = {'thong': (pine, 1.7, 2.6, 132), 'sao': (star, 1.1, 3.2, 72), 'nguoituyet': (snowman, 1.3, 3, 98), 'qua': (gift, 1.35, 3, 80), 'nha': (cabin, 1.25, 0, 74),
            'mu': (hat, 1.9, 2.2, 94), 'nhua': (holly, 1.3, 2.8, 80), 'no': (lambda: bow('#fff0b8', '#f2a93d'), 2, 2.2, 84), 'xu': (coin, 1, 2.6, 60), 'thoi': (ingot, 1.2, 3, 74),
            'mai': (mai, 1.3, 2.8, 62), 'dao': (dao, 1.3, 2.8, 62), 'canh': (lambda: branch(mai(), dao()), 2, 2, 102), 'tua': (tassel, 1.2, 1.8, 68),
            'meo': (tabby, 1.7, 2.6, 80), 'meo2': (lambda: tabby(True), 1.7, 2.6, 80), 'chan': (pawtop, 1.6, 2.4, 46), 'len': (yarn, 1.3, 2.8, 86), 'may': (lambda: cloudy(face=False), 1.2, 0, 92), 'tim': (heart, .9, 3.4, 66)}
# Kiểu mềm (tools/mem.py): tên -> (hình, số điểm ảnh mỗi đơn vị, nửa cạnh ô vẽ).
SOFT = {'nolua': (M.bow, .95, 190), 'tho': (M.bunny, 1.05, 190), 'trang': (M.moon, .8, 130), 'treo': (M.star, .8, 62), 'dam': (M.cloud, .9, 134),
        'bo1': (lambda: M.bunch(1), 1.1, 190), 'bo2': (lambda: M.bunch(2), 1.1, 150), 'canh1': (lambda: M.stem(1), 1, 196), 'canh2': (lambda: M.stem(2), 1, 180), 'buom': (M.wing, .9, 100),
        'kem': (M.swirl, 1, 84), 'dautay': (M.berry, 1, 62), 'nen1': (M.candle, 1, 74), 'nen2': (lambda: M.candle('#ffd3e2', '#f79ab9'), 1, 74), 'nen3': (lambda: M.candle('#ffeec0', '#f5c55f'), 1, 74),
        'gau': (M.bear, 1.05, 140), 'vay': (M.arm, 1, 146), 'om': (M.paw, 1, 84), 'gan': (M.foot, 1, 62), 'vit': (M.duck, 1.05, 160), 'voi': (M.tap, 1, 150),
        'cuc1': (M.pompom, .8, 60), 'cuc2': (lambda: M.pompom('#ffd3da', '#e8839b', seed=5), .8, 60), 'cuonlen': (lambda: M.yarn('#fff4ea', '#f0cdb8', '#b8826a'), 1, 70), 'que': (M.needles, .9, 136),
        'ly': (M.glasses, 1, 140), 'phao': (M.popper, 1, 104), 'timmem': (M.heart, .8, 62), 'canhthu': (M.angel, .9, 150),
        'onggia': (M.santa, 1, 176), 'huou': (M.deer, 1, 180), 'decon': (M.goat, 1, 168), 'ruoi': (M.holly, 1, 90), 'thongmem': (M.pine, .9, 190), 'chuong': (M.bell, .9, 90),
        'daomem': (M.blossom, .9, 58), 'maimem': (lambda: M.blossom(*M.APRICOT), .9, 58), 'canhdao': (M.twig, .9, 440), 'longden': (M.lantern, .95, 170)}

async def main(preview=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': 1200, 'height': 1200}); cells = []
        for name, (make, k, edge, half) in {**STICKERS, **{n: (m, k, 0, h) for n, (m, k, h) in SOFT.items()}}.items():
            N.reset(); body = make(); px = math.ceil(2*half*k)
            await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="{-half} {-half} {px/k} {px/k}"><defs>{CUT("cut", edge) if edge else ""}{"".join(N.DEFS.values())}</defs><g{" filter=" + chr(34) + "url(#cut)" + chr(34) if edge else ""}>{body}</g></svg>')
            im = Image.open(io.BytesIO(await page.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': px, 'height': px}))).convert('RGBA')
            box = im.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox(); x0, y0 = max(0, box[0]-1), max(0, box[1]-1); im = im.crop((x0, y0, min(px, box[2]+1), min(px, box[3]+1)))
            if min(box[0], box[1], px-box[2], px-box[3]) <= 0: print('CHẠM MÉP:', name, box, px)
            cells.append((name, im, x0/k-half, y0/k-half, k))
        await b.close()
    # Xếp theo kệ: cao trước, thấp sau.
    width, gap, x, y, shelf, spots = 1800, 4, 0, 0, 0, {}
    for cell in sorted(cells, key=lambda c: -c[1].height):
        im = cell[1]
        if x+im.width > width: x, y, shelf = 0, y+shelf+gap, 0
        spots[cell[0]] = (x, y); x += im.width+gap; shelf = max(shelf, im.height)
    sheet = Image.new('RGBA', (width, y+shelf))
    for name, im, *_ in cells: sheet.paste(im, spots[name])
    sheet.save(ROOT / 'www/img/kc.webp', quality=88, method=6, alpha_quality=95)
    rows = [f"  {name}: [{', '.join(str(v) for v in (*spots[name], im.width, im.height, round(ox, 1), round(oy, 1), k))}]," for name, im, ox, oy, k in cells]
    (ROOT / 'www/js/kcmap.js').write_text('// Vị trí từng hình trong img/kc.webp, do tools/kc.py ghi: [trái, trên, rộng, cao, lệch ngang, lệch dọc so với gốc hình, điểm ảnh mỗi đơn vị].\nexport const ART = {\n' + '\n'.join(rows) + '\n};\n', encoding='utf-8')
    print(sheet.size, (ROOT / 'www/img/kc.webp').stat().st_size//1024, 'KB,', len(cells), 'hình')
    if preview: bg = Image.new('RGBA', sheet.size, '#93a0b4'); bg.alpha_composite(sheet); bg.convert('RGB').save(preview)
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:2]))
