"""Vẽ khung PhotoBooth (www/booth/*.webp) và nhãn dán khung tin nhắn (www/img/nd/*.webp).
   Cần playwright và pillow:  python3 tools/khung.py"""
import asyncio, io, math, random, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N
from nhan_dan import *

ROOT = Path(__file__).resolve().parent.parent
S = 1080
X, Y, W, H, GAP = 74, 78, 932, 896, 40
w2, h2 = (W-GAP)/2, (H-GAP)/2
WIN = {1: [(X, Y, W, H)], 2: [(X, Y, w2, H), (X+w2+GAP, Y, w2, H)],
       4: [(X, Y, w2, h2), (X+w2+GAP, Y, w2, h2), (X, Y+h2+GAP, w2, h2), (X+w2+GAP, Y+h2+GAP, w2, h2)]}
# Viền trắng kiểu nhãn dán cắt sẵn + bóng nhẹ.
CUT = lambda k, r: f'<filter id="{k}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="{r}"/><feComponentTransfer result="o"><feFuncA type="linear" slope="16" intercept="-1"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="o" operator="in" result="w"/><feDropShadow in="w" dx="0" dy="4" stdDeviation="4" flood-color="#3a1c30" flood-opacity=".32" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
SOFT = '<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#3a1c30" flood-opacity=".25"/></filter>'

def put(x, y, s, body, r=0): return f'<g filter="url(#{"cut" if s >= .7 else "cut2"})">{T(x, y, s, body, r)}</g>'
def edge(win, step):
    """Các điểm cách đều trên chu vi ô ảnh bo góc."""
    x, y, w, h = win; r = 62; pts = []
    for ax, ay, dx, dy, n, cx, cy, a in [(x+r, y, 1, 0, w-2*r, x+w-r, y+r, -90), (x+w, y+r, 0, 1, h-2*r, x+w-r, y+h-r, 0), (x+w-r, y+h, -1, 0, w-2*r, x+r, y+h-r, 90), (x, y+h-r, 0, -1, h-2*r, x+r, y+r, 180)]:
        pts += [(ax+dx*t, ay+dy*t) for t in [n*i/40 for i in range(40)]] + [(cx+r*math.cos(math.radians(a+k*4.5)), cy+r*math.sin(math.radians(a+k*4.5))) for k in range(20)]
    length = 2*(w+h-4*r)+2*math.pi*r; n = max(8, round(length/step)); out = []; pts.append(pts[0]); gone = 0; goal = 0
    for (a, b), (c, d) in zip(pts, pts[1:]):
        seg = math.hypot(c-a, d-b)
        while goal <= gone+seg+1e-6 and len(out) < n:
            t = (goal-gone)/seg if seg else 0; out.append((a+(c-a)*t, b+(d-b)*t)); goal += length/n
        gone += seg
    return out
class Frame:
    def __init__(self, n, seed): self.n, self.win, self.rng = n, WIN[n], random.Random(seed)
    def rects(self, attrs, grow=0): return ''.join(f'<rect x="{x-grow}" y="{y-grow}" width="{w+2*grow}" height="{h+2*grow}" rx="{62+grow}" {attrs}/>' for x, y, w, h in self.win)
    def puffs(self, step, lo, hi, fill, dy=0): 
        r = random.Random(7); return ''.join(C(round(x), round(y+dy), round(r.uniform(lo, hi)), fill) for win in self.win for x, y in edge(win, step))
    def beads(self, step, make): return ''.join(T(x, y, 1, make(i)) for win in self.win for i, (x, y) in enumerate(edge(win, step)))
    def scatter(self, count, gap, make, margin=4):
        put_, out = [], ''
        for _ in range(count*80):
            if len(put_) >= count: break
            x, y = self.rng.uniform(6, S-6), self.rng.uniform(6, S-6)
            if all(not (a-margin < x < a+w+margin and b-margin < y < b+h+margin) for a, b, w, h in self.win) and all(math.hypot(x-a, y-b) > gap for a, b in put_):
                put_.append((x, y)); out += T(x, y, self.rng.uniform(.75, 1.2), make(len(put_)), self.rng.uniform(-25, 25))
        return out
    def stickers(self, big, mid, small):
        """big: 4 góc (dưới trái, dưới phải, trên trái, trên phải); mid: cạnh và khe; small: chèn thêm."""
        a = [(128, 958, 1.5, -4), (952, 958, 1.5, 4), (92, 100, 1.02, -12), (988, 100, 1.02, 12)]
        m = [(268, 1010, .92, 8), (812, 1012, .92, -8), (404, 1024, .8, -8), (678, 1024, .8, 8), (540, 1018, .95, 0), (46, 402, .74, -10), (1034, 402, .74, 10), (44, 700, .74, 8), (1036, 700, .74, -8), (246, 52, .68, 8), (834, 52, .68, -8), (540, 48, .74, 0)]
        k = [(338, 1044, .4, 0), (742, 1044, .4, 0), (472, 1052, .4, 14), (610, 1052, .4, -14), (36, 552, .44, 0), (1044, 552, .44, 0), (36, 250, .42, 10), (1044, 250, .42, -10), (394, 34, .42, 0), (686, 34, .42, 0), (40, 838, .42, 12), (1040, 838, .42, -12)]
        if self.n > 1: m.append((540, 526 if self.n == 4 else 372, .98, 0)); k += [(540, 250 if self.n == 4 else 640, .46, 8), (540, 790, .46, -8)]
        if self.n == 4: k += [(300, 526, .46, -8), (780, 526, .46, 8), (420, 526, .3, 0), (660, 526, .3, 0)]
        out = ''.join(put(x, y, s, small[i % len(small)], r) for i, (x, y, s, r) in enumerate(k))
        order = [5, 6, 7, 8, 9, 10, 11, 2, 3, 0, 1, 4, 12]
        out += ''.join(put(*m[i][:3], mid[i % len(mid)], m[i][3]) for i in order if i < len(m))
        return out + ''.join(put(x, y, s*(b[1] if isinstance(b, tuple) else 1), b[0] if isinstance(b, tuple) else b, r) for (x, y, s, r), b in zip(a[2:]+a[:2], big[2:]+big[:2]))
    def build(self, back, border, front):
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{CUT("cut", 4.2)}{CUT("cut2", 2.6)}{SOFT}{"".join(N.DEFS.values())}<mask id="m"><rect width="{S}" height="{S}" fill="#fff"/>{self.rects("fill=#000", -9).replace("fill=#000", "fill=\"#000\"")}</mask></defs><g mask="url(#m)">{back}{border}</g>{front}</svg>'
def bg(*c): return f'<rect width="{S}" height="{S}" fill="{lg(*c)}"/>'
def waves(rows): return ''.join(P(f'M0 {y}' + ''.join(f'q{30*k} {-26*k} {60*k} 0' if i % 1 == 0 else '' for i in range(int(1080/(60*k))+2)) + 'V1080H0Z', c) for y, c, k in rows)
def pattern(size, body, rot=0): 
    k = f'p{abs(hash(body)) % 10**8}'; N.DEFS[k] = f'<pattern id="{k}" width="{size}" height="{size}" patternUnits="userSpaceOnUse" patternTransform="rotate({rot})">{body}</pattern>'
    return f'<rect width="{S}" height="{S}" fill="url(#{k})"/>'

def noel(f):
    back = bg('#ff8f8f', '#cf3049') + f.scatter(46, 44, lambda i: [flake('#fff', 7).replace('stroke-width="7"', 'stroke-width="7" opacity=".9"') if False else T(0, 0, .3, flake('#fff', 9)), C(0, 0, 7, '#fff', o=.85), C(0, 0, 4, '#fff', o=.8)][i % 3])
    snow = f.puffs(30, 21, 29, '#d9e8f7', 5) + f.puffs(30, 20, 28, '#fff')
    lights = f.beads(74, lambda i: C(0, 0, 9, ['#ff6f7f', '#ffd257', '#6fd097', '#7cc5ff'][i % 4]) + C(-3, -3, 3, '#fff', o=.8))
    ground = P('M0 1000C160 940 330 1010 540 985S900 950 1080 1000V1080H0Z', '#fff') + P('M0 1050C240 1010 460 1062 700 1034S980 1030 1080 1046V1080H0Z', '#dfeaf7')
    return f.build(back+ground, f'<g filter="url(#soft)">{snow}</g>'+lights, f.stickers([santa(), deer(), bell(), T(0, 6, 1, sock())], [snowman(), tree(), gift(), ginger(), T(0, 0, 1, gift('#ffd98a', '#f2a63d', '#e8465a')), cane(), ball('#8fd6ff', '#3f8fdc'), ginger(), cane(), ball(), ball('#ffe08a', '#eda52f'), holly(), T(0, 0, 1, holly())], [star(), T(0, 0, 1.1, flake('#8cc8f5', 8)), mitten(), heart('#ff9aa5', '#e2405a'), cane(), star()]))

def tet(f):
    fan = ''.join(L(f'M{-r} 0A{r} {r} 0 0 1 {r} 0', '#ffd98a', 2.6, .5) for r in (12, 22, 32))
    back = bg('#ff7f6b', '#c81f38') + pattern(72, T(36, 36, 1, fan)+T(0, 72, 1, fan)+T(72, 72, 1, fan)+T(0, 0, 1, fan)+T(72, 0, 1, fan))
    border = f'<g filter="url(#soft)">{f.puffs(38, 24, 24, "#fff0c4")}</g>' + f.puffs(38, 17, 17, '#ffd36b') + f.rects('fill="none" stroke="#fff6dc" stroke-width="22"') + f.rects('fill="none" stroke="#e8983a" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"', 1)
    front = put(172, 96, 1.7, branch(mai(), dao()), 24) + put(908, 96, 1.7, f'<g transform="scale(-1 1)">{branch(dao(), mai())}</g>', -24)
    return f.build(back, border, front + f.stickers([lion(), goat(), T(0, 0, .01, ''), T(0, 0, .01, '')], [chung(), quat(), T(0, 0, 1, melon()), lixi(), lixi2(), pops(), pops(), lantern(), lantern(), T(0, 0, .01, ''), T(0, 0, .01, ''), T(0, 8, .9, lantern()), lixi2()], [ingot(), coins(), mai(), dao(), dao(), mai()]))

def may(f):
    back = bg('#a9d8ff', '#ffdcec') + f.scatter(12, 170, lambda i: T(0, 0, .9, cloudy(face=False)).replace('opacity="1"', 'opacity=".75"', 1), 10) + f.scatter(34, 56, lambda i: [T(0, 0, .22, star()), T(0, 0, .5, spark()), C(0, 0, 5, '#fff', o=.9)][i % 3])
    border = f'<g filter="url(#soft)">{f.puffs(34, 22, 33, "#cfe4fb", 6)}{f.puffs(34, 21, 32, "#fff")}</g>'
    return f.build(back, border, f.stickers([axo(), (cloudy(), 1.05), sun(), balloon()], [bird(), umbrella(), star(face=True), plane(), rainbow(), balloon(), T(0, 0, 1, bird()), cloudy('#fff', '#ffd9ea'), star(face=True), plane(), cloudy(), rainbow(), T(0, 0, .9, sun())], [star(), heart(), star('#d9c6ff', '#a98bf0'), cloudy(face=False), heart('#bfe0ff', '#6fb0f0'), star()]))

def dau(f):
    back = pattern(72, '<rect width="72" height="72" fill="#fff4f7"/><rect width="36" height="72" fill="#ffb3c7" opacity=".5"/><rect width="72" height="36" fill="#ffb3c7" opacity=".5"/>')
    border = f'<g filter="url(#soft)">{f.puffs(41, 25, 25, "#fff")}</g>' + f.beads(41, lambda i: C(0, 0, 6, '#ffb3c7')) + f.rects('fill="none" stroke="#fff" stroke-width="20"') + f.rects('fill="none" stroke="#ff8fab" stroke-width="4" stroke-dasharray="12 11" stroke-linecap="round"', -1)
    return f.build(back, border, f.stickers([bear(), (bunny(), .96), T(0, 0, 1.1, bow()), T(0, 0, 1.1, bow())], [milk(), cup(), T(0, 0, 1, macaron()), macaron('#d8f0b8', '#a3d17a'), cake(), cone(), jar(), berry(True), berry(True), berry(), berry(), heart(), berry(True)], [flower(), heart(), berry(), T(0, 0, 1, flower(('#fff', '#ffd0df'))), macaron('#e3d3ff', '#b79bf0'), heart('#ffc3d4', '#ff8fae')]))

def long_(f):
    back = bg('#d9f5b8', '#8ed39a') + f.scatter(22, 92, lambda i: T(0, 0, .5, foot('#fff')).replace('opacity="1"', 'opacity=".5"')) + P('M0 1006C200 950 380 1020 560 985S900 965 1080 1004V1080H0Z', '#7cc97c') + P('M0 1050C260 1014 500 1064 760 1034S1000 1036 1080 1046V1080H0Z', '#5fb56b')
    bush = f'<g filter="url(#soft)">{f.puffs(36, 21, 31, "#5fb56b", 5)}{f.puffs(36, 20, 30, "#8fdc86")}</g>' + f.beads(58, lambda i: T(0, 0, .2, leaf('#d5f7b5', '#a8e08a'), i*47) + (T(6, 4, .17, flower()) if i % 3 == 0 else '')) + f.rects('fill="none" stroke="#f4ffe4" stroke-width="16"', -3)
    return f.build(back, bush, f.stickers([dino(), (tri(), .98), T(0, 6, 1, palm()), T(0, 6, 1, f'<g transform="scale(-1 1)">{palm()}</g>')], [egg(), volcano(), shroom(), T(0, 0, 1, egg()), longneck(), shroom('#ffd08a', '#f29b45'), egg(), longneck(), shroom(), sun(), T(0, 0, 1, dino('#ffd3e2', '#f590b4', '#8fd6e8')), dino('#c8dcff', '#7fa8f0', '#ffd36b'), T(0, 0, 1, dino('#ffd3e2', '#f590b4', '#8fd6e8'))], [foot('#f7a96b'), flower(), star(), leaf(), foot('#6fb8e8'), heart()]))

def trang(f):
    back = bg('#4a3a96', '#b27fd0') + f.scatter(64, 38, lambda i: [T(0, 0, .16, star()), T(0, 0, .44, spark('#fff6d0')), C(0, 0, 4, '#e6dbff'), C(0, 0, 3, '#fff')][i % 4]) + P('M0 1010C160 960 300 1024 520 990S900 960 1080 1006V1080H0Z', '#8f6cc4', o=.9) + P('M0 1050C260 1014 500 1064 760 1034S1000 1036 1080 1046V1080H0Z', '#7456ad')
    border = f'<g filter="url(#soft)">{f.puffs(34, 20, 30, "#a68be0", 5)}{f.puffs(34, 19, 29, "#d9caff")}</g>' + f.beads(88, lambda i: T(0, 0, .2, star()) if i % 2 == 0 else C(0, 0, 5, '#fff'))
    return f.build(back, border, f.stickers([cat(), moon(), T(0, 0, 1, cloudy('#efe6ff', '#c3aef0')), planet()], [potion(), shroom('#d3b8ff', '#9a74e0'), T(0, 0, 1, star(face=True)), rocket(), owl(), T(0, 0, 1, star(face=True)), planet(), rocket(), potion(), cloudy('#efe6ff', '#c3aef0'), star(face=True), moon(), owl()], [star(), T(0, 0, 1.1, spark('#ffe9a3')), heart('#e3c8ff', '#b088f0'), star('#ffd3e6', '#f590b8'), star(), T(0, 0, 1.1, spark('#ffe9a3'))]))

def cung(f):
    back = bg('#ffe9cf', '#ffc9b5') + f.scatter(26, 84, lambda i: T(0, 0, .46, paw('#fff', '#fff')).replace('opacity="1"', 'opacity=".6"'))
    border = f'<g filter="url(#soft)">{f.puffs(46, 27, 27, "#e8a873")}</g>' + f.puffs(46, 22, 22, '#ffd9a8') + f.beads(46, lambda i: C(0, 0, 4.5, '#e8a873', o=.8)) + f.rects('fill="none" stroke="#fffaf2" stroke-width="20"', -2)
    return f.build(back, border, f.stickers([shiba(), orange(), T(0, 12, .9, bunny()), hamster()], [bone(), fish(), yarn(), paw(), T(0, 6, .9, hamster()), paw(), yarn(), fish('#ffd0a8', '#f58f5a'), bone(), T(0, 0, 1, yarn()), fish(), bow('#a9dcff', '#5aa3e8'), T(0, 0, 1, paw())], [heart(), paw(), star(), flower(), bone(), heart('#ffd0a8', '#f58f5a')]))

def bien(f):
    back = bg('#b5ecff', '#5cbcec') + f.scatter(30, 60, lambda i: C(0, 0, 9, 'none', '#fff', 3, .7) + C(-3, -3, 2.5, '#fff', o=.9)) + waves([(930, '#8adcf2', 2), (962, '#5fc4ea', 1.6)]) + P('M0 1024C200 984 420 1042 640 1008S960 996 1080 1022V1080H0Z', '#ffe8b8') + ''.join(C(random.Random(i).uniform(0, 1080), random.Random(i+99).uniform(1040, 1076), 3, '#e8c48a') for i in range(40))
    border = f'<g filter="url(#soft)">{f.puffs(30, 20, 20, "#fff")}</g>' + f.puffs(30, 14, 14, '#d5f3ff') + f.rects('fill="none" stroke="#fff" stroke-width="18"', -2) + f.rects('fill="none" stroke="#f2b77a" stroke-width="7" stroke-dasharray="15 9" stroke-linecap="round"', -2)
    return f.build(back, border, f.stickers([whale(), crab(), sun(), T(0, 6, 1, palm())], [coco(), turtle(), starfish(), shell(), ring(), fish(), shell('#e3d3ff', '#a98bf0'), T(0, 0, 1, fish('#ffd98a', '#ff9f4a')), starfish(), shades(), umbrella(), T(0, 0, 1, bird()), ring()], [shell('#fff', '#ffd3b8'), T(0, 0, 1, fish('#ffc3d4', '#f5708f')), star(), shell(), heart(), T(0, 0, 1, fish('#c8f0b0', '#6fc08a'))]))

THEMES = {'noel': noel, 'tet': tet, 'may': may, 'dau': dau, 'long': long_, 'trang': trang, 'cung': cung, 'bien': bien}
# Nhãn dán cho khung tin nhắn và nút: tên -> hình.
SMALL = {'may': cloudy, 'dau': lambda: berry(True), 'trang': moon, 'long': dino, 'noel': santa, 'tet': lixi2, 'gau': bear, 'meo': orange, 'sao': lambda: star(face=True), 'no': bow, 'axo': axo, 'tim': heart,
         # hiệu ứng rơi
         'lixi': lixi, 'mai': mai, 'dao': dao, 'vang': ingot, 'chung': chung, 'thong': tree, 'tuanloc': deer, 'qua': gift, 'gung': ginger, 'keo': cane, 'shiba': shiba, 'chan': paw, 'xuong': bone, 'trung': egg,
         # hộp thoại và lịch sử
         'tenlua': rocket, 'tho': bunny, 'mua': rainy, 'thungrac': bin_, 'mayanh': camera, 'phim': clapper, 'bong': balloon}
# Chi tiết của khung caption: tên -> (hình, số điểm ảnh mỗi đơn vị, độ dày viền trắng, nửa cạnh ô vẽ). Nửa cạnh phải khớp HALF trong www/js/capframes.js.
CAPTION = {'thong': (pine, 1.7, 2.6, 132), 'sao': (star, 1.1, 3.2, 72), 'nguoituyet': (snowman, 1.3, 3, 86), 'qua': (gift, 1.35, 3, 80), 'nha': (cabin, 1.25, 0, 74),
           'mu': (hat, 1.9, 2.2, 84), 'nhua': (holly, 1.3, 2.8, 80), 'no': (lambda: bow('#fff0b8', '#f2a93d'), 2, 2.2, 72), 'xu': (coin, 1, 2.6, 50), 'thoi': (ingot, 1.2, 3, 74),
           'mai': (mai, 1.3, 2.8, 62), 'dao': (dao, 1.3, 2.8, 62), 'canh': (lambda: branch(mai(), dao()), 2, 2, 88), 'tua': (tassel, 1.2, 1.8, 68),
           'meo': (tabby, 1.7, 2.6, 80), 'meo2': (lambda: tabby(True), 1.7, 2.6, 80), 'chan': (pawtop, 1.6, 2.4, 34), 'len': (yarn, 1.3, 2.8, 74), 'may': (lambda: cloudy(face=False), 1.2, 0, 92), 'tim': (heart, .9, 3.4, 66)}
async def main():
    only = sys.argv[1:]
    out = ROOT / 'www/booth'; small = ROOT / 'www/img/nd'; small.mkdir(parents=True, exist_ok=True)
    if not only: [p.unlink() for p in list(out.iterdir()) + list(small.iterdir())]
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': S, 'height': S})
        async def draw(svg, path, box, quality):
            await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{svg}')
            im = Image.open(io.BytesIO(await page.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': box, 'height': box})))
            im.save(path, quality=quality, method=6, alpha_quality=100)
        for t, (name, make) in enumerate(THEMES.items()):
            if only and name not in only: continue
            for n in (1, 2, 4): N.reset(); await draw(make(Frame(n, t*10+n)), out / f'{name}-{n}.webp', S, 86)
        for name, make in SMALL.items():
            if only and 'nd' not in only: break  # "nd": chỉ vẽ lại nhãn dán nhỏ
            N.reset(); body = make()
            await draw(f'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="-94 -94 188 188"><defs>{CUT("cut", 3.6)}{"".join(N.DEFS.values())}</defs><g filter="url(#cut)">{body}</g></svg>', small / f'{name}.webp', 160, 88)
        caption = ROOT / 'www/img/kc'; caption.mkdir(parents=True, exist_ok=True)
        for name, (make, scale, edge_, half) in CAPTION.items():
            if only and 'kc' not in only: break  # "kc": chỉ vẽ lại chi tiết của khung caption
            N.reset(); body = make(); px = round(2*half*scale)
            await draw(f'<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="{-half} {-half} {2*half} {2*half}"><defs>{CUT("cut", edge_) if edge_ else ""}{"".join(N.DEFS.values())}</defs><g{" filter=" + chr(34) + "url(#cut)" + chr(34) if edge_ else ""}>{body}</g></svg>', caption / f'{name}.webp', px, 90)
        await b.close()
    print(sum(f.stat().st_size for f in out.iterdir())//1024, 'KB khung,', sum(f.stat().st_size for f in small.iterdir())//1024, 'KB nhãn dán,', sum(f.stat().st_size for f in (ROOT / 'www/img/kc').iterdir())//1024, 'KB khung caption')
if __name__ == '__main__': asyncio.run(main())
