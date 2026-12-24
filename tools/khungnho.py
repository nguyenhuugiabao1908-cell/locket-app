"""Vẽ khung cho ô ảnh nhỏ (www/mini/*.webp): dùng chung cho Menu, bản web và tiện ích iPhone.
   Cần playwright và pillow:  python3 tools/khungnho.py [tên khung…]
   Mỗi khung là một lớp phủ vuông 1080, để trống ô ảnh. Tiện ích hiện ở cỡ 158 điểm nên nét phải to, ít chi tiết.
   Góc của tiện ích bị iPhone cắt tròn (bán kính khoảng 17%), nên không đặt hình sát góc."""
import asyncio, hashlib, io, json, math, random, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N
from nhan_dan import *
from khung import CUT, bg, pattern

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'www/mini'
S = 1080
CORNERS = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
SHADE = '<filter id="shade" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#2a1430" flood-opacity=".28"/></filter>'
GLOW = '<filter id="glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="17"/></filter>'

def put(x, y, s, body, r=0): return f'<g filter="url(#cut)">{T(x, y, s, body, r)}</g>'
def ring(win, step, grow=0):
    """Các điểm cách đều trên viền ô ảnh (nới ra grow), kèm hướng đi tại điểm đó."""
    x, y, w, h, r = win; x, y, w, h, r = x-grow, y-grow, w+2*grow, h+2*grow, r+grow; pts = []
    for ax, ay, dx, dy, n, cx, cy, a in [(x+r, y, 1, 0, w-2*r, x+w-r, y+r, -90), (x+w, y+r, 0, 1, h-2*r, x+w-r, y+h-r, 0), (x+w-r, y+h, -1, 0, w-2*r, x+r, y+h-r, 90), (x, y+h-r, 0, -1, h-2*r, x+r, y+r, 180)]:
        pts += [(ax+dx*n*i/60, ay+dy*n*i/60, a+90) for i in range(60)] + [(cx+r*math.cos(math.radians(a+k*3)), cy+r*math.sin(math.radians(a+k*3)), a+90+k*3) for k in range(30)]
    pts.append(pts[0]); total = sum(math.dist(p[:2], q[:2]) for p, q in zip(pts, pts[1:])); n = max(8, round(total/step)); out, gone, goal = [], 0, 0
    for p, q in zip(pts, pts[1:]):
        seg = math.dist(p[:2], q[:2])
        while goal <= gone+seg+1e-6 and len(out) < n:
            t = (goal-gone)/seg if seg else 0; out.append((p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t, p[2])); goal += total/n
        gone += seg
    return out
def box(win, attrs, grow=0): x, y, w, h, r = win; return f'<rect x="{x-grow}" y="{y-grow}" width="{w+2*grow}" height="{h+2*grow}" rx="{r+grow}" {attrs}/>'
def scatter(win, seed, count, gap, make, margin=10):
    rng, spots, out = random.Random(seed), [], ''
    for _ in range(count*90):
        if len(spots) >= count: break
        x, y = rng.uniform(34, S-34), rng.uniform(34, S-34)
        if not (win[0]-margin < x < win[0]+win[2]+margin and win[1]-margin < y < win[1]+win[3]+margin) and all(math.dist((x, y), p) > gap for p in spots):
            spots.append((x, y)); out += T(x, y, rng.uniform(.8, 1.2), make(len(spots)), rng.uniform(-30, 30))
    return out
def frame(win, back, front):
    """back bị khoét ô ảnh; front nằm trên cả ảnh."""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{CUT("cut", 5.4)}{CUT("cut2", 3.4)}{SHADE}{GLOW}{"".join(N.DEFS.values())}<mask id="hole"><rect width="{S}" height="{S}" fill="#fff"/>{box(win, "fill=\"#000\"")}</mask></defs><g mask="url(#hole)">{back}</g>{front}</svg>'

# --- từng khung: trả về (ô ảnh, lề của các nhãn chữ [trên, phải, dưới, trái, phải của caption], hình)
def thong():
    win = (104, 104, 872, 872, 150); rng = random.Random(3); needles = ''
    for tone, grow, reach in (('#1f7a4c', 12, 60), ('#2f9a62', 6, 56), ('#5cc286', 4, 44)):
        for x, y, a in ring(win, 26, grow):
            for _ in range(3):
                t = math.radians(a+rng.uniform(-72, 72)+(180 if rng.random() < .3 else 0)); n = reach*rng.uniform(.72, 1.1)
                needles += f'<path d="M{x:.0f} {y:.0f}l{n*math.cos(t):.0f} {n*math.sin(t):.0f}" stroke="{tone}" stroke-width="9" stroke-linecap="round"/>'
    spots = ring(win, 168, 6); berries = ''.join(f'<g filter="url(#cut2)">' + ''.join(C(x+dx, y+dy, 17, rg('#ff8f8f', '#d2283f')) + C(x+dx-5, y+dy-6, 4.5, '#fff', o=.85) for dx, dy in ((-15, 8), (15, 9), (0, -14))) + '</g>' for i, (x, y, a) in enumerate(spots) if i % 2 == 0)
    balls = ''.join(put(x, y, .74, ball(*c)) for (x, y), c in zip(((102, 446), (978, 636), (236, 960)), (('#fff0b0', '#f0a92c'), ('#8fd6ff', '#3f8fdc'), ('#fff0b0', '#f0a92c'))))
    back = bg('#fff8ea', '#f6e2c8') + scatter(win, 5, 26, 60, lambda i: T(0, 0, .42, flake('#e8c9a0', 9)) if i % 2 else C(0, 0, 7, '#e8c9a0'))
    return win, [168, 168, 166, 132, 232], frame(win, back, f'<g filter="url(#shade)">{needles}</g>{berries}{balls}' + put(540, 104, 2.35, bow('#ff8080', '#d2283f')) + put(938, 926, 1.5, T(0, -4, 1, bell()) + T(0, -50, .62, holly())))

def den():
    win = (92, 92, 896, 896, 140); colors = [('#ffb0b8', '#ff4f68'), ('#fff0b0', '#ffc02e'), ('#b8f5cf', '#37c47c'), ('#bfe4ff', '#3d9df2'), ('#ffd0f4', '#f266d0')]
    back = bg('#262b66', '#6a4699') + scatter(win, 8, 34, 44, lambda i: [T(0, 0, .5, spark('#fff6d0')), C(0, 0, 6, '#fff'), T(0, 0, .22, star())][i % 3], 0)
    points = ring(win, 132, 4); wire = 'M' + ' '.join(f'{"Q" if i else ""}{(x+px)/2+22*math.cos(math.radians(a+90)):.0f} {(y+py)/2+22*math.sin(math.radians(a+90)):.0f} {x:.0f} {y:.0f}' if i else f'{x:.0f} {y:.0f}' for i, ((x, y, a), (px, py, _)) in enumerate(zip(points+points[:1], points[-1:]+points)))
    glow = ''.join(C(x, y, 46, colors[i % 5][1], o=.75) for i, (x, y, a) in enumerate(points))
    bulbs = ''.join(T(x, y, 1, R(-13, -34, 26, 20, 6, '#3b4a63') + P('M-22-18C-30 12-12 44 0 46 12 44 30 12 22-18Z', rg(*colors[i % 5])) + E(-8, -2, 5, 11, '#fff', o=.8, r=12), a+(14 if i % 2 else -14)) for i, (x, y, a) in enumerate(points))
    return win, [166, 166, 164, 130, 232], frame(win, back, box(win, 'fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="9"') + f'<g filter="url(#glow)">{glow}</g>' + L(wire+'Z', '#24304a', 8) + f'<g filter="url(#shade)">{bulbs}</g>' + put(540, 106, 1.62, star(face=True)) + put(938, 918, 1.6, snowman()))

def tet():
    win = (100, 100, 880, 880, 130); fan = ''.join(L(f'M{-r} 0A{r} {r} 0 0 1 {r} 0', '#ffd98a', 4, .5) for r in (16, 32, 48))
    back = bg('#ff8a70', '#c81f38') + pattern(108, ''.join(T(x, y, 1, fan) for x, y in ((54, 54), (0, 108), (108, 108), (0, 0), (108, 0))))
    beads = ''.join(C(x, y, 15, rg('#fff3bd', '#eda52a')) + C(x-4, y-5, 4, '#fff', o=.8) for x, y, a in ring(win, 41, 18))
    bloom = lambda x, y, s, r=0: put(x, y, s, mai(), r)
    twig = lambda s: L('M-150 96C-96 40-30 14 26 2 76-10 116-30 150-70M-58 30C-50-8-30-34-4-52M54-6C84 14 108 24 140 28', '#8a5a40', 15) + ''.join(T(x, y, k, leaf('#c6ec9a', '#6fbe5c'), r) for x, y, r, k in ((-104, 56, 150, .5), (92, 14, 60, .5), (-14, 6, 200, .45)))
    front = box(win, 'fill="none" stroke="#fff4d6" stroke-width="12"') + f'<g filter="url(#shade)">{beads}</g>' + f'<g filter="url(#cut2)">{T(866, 142, 1, twig(1), 8)}</g>'
    front += bloom(742, 150, .98, 10) + bloom(1000, 92, .86, -8) + bloom(866, 82, 1.22) + bloom(984, 214, .92, 24) + bloom(86, 420, .8, 12) + bloom(110, 986, 1.0, -10) + bloom(300, 1000, .62, 20) + bloom(1000, 560, .66, -12)
    return win, [224, 158, 168, 132, 244], frame(win, back, front + put(926, 926, 1.62, lixi2()))

def meo():
    win = (122, 250, 836, 718, 150); dark = '#dd7a2f'
    N.DEFS['fur'] = '<linearGradient id="fur" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="1080"><stop offset="0" stop-color="#ffd9a3"/><stop offset=".35" stop-color="#ffcb8a"/><stop offset="1" stop-color="#f7a64e"/></linearGradient>'; fur = 'url(#fur)' # chung một dải màu cho tai và đầu để không lộ mối nối
    ear = lambda s: P(f'M{540+s*462} 420C{540+s*486} 250 {540+s*470} 110 {540+s*418} 50 {540+s*400} 32 {540+s*378} 34 {540+s*356} 48 {540+s*290} 92 {540+s*214} 160 {540+s*170} 214Z', fur) + P(f'M{540+s*412} 300C{540+s*424} 220 {540+s*414} 150 {540+s*392} 112 {540+s*336} 146 {540+s*290} 190 {540+s*262} 226Z', rg('#ffc9cf', '#ff9fb0'))
    head = f'<g filter="url(#cut)">{mirror(ear)}{R(40, 164, 1000, 1000, 270, fur)}</g>' + mirror(lambda s: E(540+s*446, 868, 50, 30, '#ff8fa0', o=.55))
    marks = L('M540 176V232M476 184V222M604 184V222', dark, 20) + mirror(lambda s: L(f'M{540+s*492} 640L{540+s*436} 654M{540+s*494} 716L{540+s*436} 716M{540+s*486} 792L{540+s*434} 776', '#8a4a2a', 10, .85))
    back = bg('#ffe3ec', '#ffbfd2') + scatter((0, 190, S, S, 0), 4, 9, 120, lambda i: T(0, 0, .62, paw('#fff', '#fff')).replace('opacity="1"', 'opacity=".75"')) + head + marks
    paws = ''.join(put(x, 968, 3.5, T(0, -4, 1, pawtop())) for x in (318, 762))
    return win, [286, 156, 196, 144, 146], frame(win, back, box(win, 'fill="none" stroke="#fff7ea" stroke-width="13"') + paws)

def may():
    win = (92, 92, 896, 872, 150); rng = random.Random(6)
    puff = lambda grow, lo, hi, c, dy=0: ''.join(C(round(x), round(y+dy), round(rng.uniform(lo, hi)), c) for x, y, a in ring(win, 62, grow))
    bank = lambda dy, c: ''.join(C(x, y+dy, r, c) for x, y, r in ((40, 1010, 110), (170, 1000, 92), (300, 1026, 96), (430, 1010, 80), (560, 1030, 96), (690, 1010, 84), (820, 1010, 104), (960, 1000, 116), (1060, 1000, 100))) + R(0, 1040+dy, S, 60, 0, c)
    back = bg('#8fc9ff', '#ffdcec') + scatter(win, 9, 16, 80, lambda i: T(0, 0, .34, star()) if i % 2 else C(0, 0, 9, '#fff'), 40)
    front = f'<g filter="url(#shade)">{puff(8, 34, 52, "#cfe4fb", 10)}</g>' + puff(8, 32, 50, '#fff') + f'<g filter="url(#shade)">{bank(-16, "#d3e6fb")}</g>' + bank(6, '#fff')
    return win, [160, 160, 232, 134, 150], frame(win, back, front + put(836, 922, 2.0, cloudy()) + put(540, 88, 1.5, star(face=True)) + put(226, 1002, .72, heart()))

def dau():
    win = (112, 112, 856, 856, 130)
    back = pattern(120, '<rect width="120" height="120" fill="#fff4f7"/><rect width="60" height="120" fill="#ff9fb9" opacity=".5"/><rect width="120" height="60" fill="#ff9fb9" opacity=".5"/>')
    lace = ''.join(C(x, y, 40, '#fff') for x, y, a in ring(win, 66, 4)); dots = ''.join(C(x, y, 9, '#ffb3c7') for x, y, a in ring(win, 66, 14))
    front = f'<g filter="url(#shade)">{lace}{box(win, "fill=\"none\" stroke=\"#fff\" stroke-width=\"44\"", 4)}</g>{dots}' + box(win, 'fill="none" stroke="#ff8fab" stroke-width="7" stroke-dasharray="22 20" stroke-linecap="round"', -2)
    bloom = lambda x, y, s, r=0: put(x, y, s, flower(), r)
    leafy = f'<g filter="url(#cut2)">{T(846, 1006, 1, leaf(), 172)}{T(1006, 838, 1, leaf(), -96)}</g>'
    return win, [184, 184, 184, 140, 236], frame(win, back, front + leafy + put(932, 926, 1.75, berry(True)) + put(540, 108, 1.5, T(0, 0, 1, bow())) + put(118, 118, .92, berry(), -18) + put(966, 118, .92, berry(), 18) + bloom(112, 560, .82, 12) + bloom(150, 962, 1.02) + bloom(300, 988, .66, 16) + bloom(972, 470, .7, -14))

def no():
    win = (100, 112, 880, 866, 140)
    back = bg('#fffaf4', '#ffe9ee') + pattern(96, '<rect width="48" height="96" fill="#ffd9e4" opacity=".55"/><rect x="14" width="6" height="96" fill="#fff" opacity=".7"/>', 32)
    pearls = ''.join(C(x, y, 21, rg('#ffffff', '#efcfdc', .34, .3, .9)) + C(x-6, y-7, 5.5, '#fff') for x, y, a in ring(win, 46, 12))
    satin = lambda s: P(f'M{s*20} 24C{s*70} 90 {s*150} 120 {s*176} 210L{s*128} 196 {s*108} 236C{s*92} 150 {s*40} 100 {s*2} 40Z', lg('#ffa3c0', '#ef6b95'))
    loop = lambda s: P(f'M0 6C{s*46}-86 {s*170}-124 {s*206}-74 {s*226}-34 {s*222} 44 {s*196} 78 {s*150} 116 {s*50} 60 0 16Z', rg('#ffc3d6', '#f4749d')) + P(f'M{s*34}-6C{s*84}-52 {s*148}-66 {s*170}-42 {s*150}-14 {s*92} 0 {s*34} 6Z', '#d94f7c', o=.32) + L(f'M{s*48} 26Q{s*110} 58 {s*168} 56', '#fff', 8, .5)
    big = mirror(satin) + mirror(loop) + R(-42, -36, 84, 84, 36, rg('#ffd0df', '#f4749d')) + L('M-16-14V26M14-14V26', '#d94f7c', 6, .35) + gloss(-14, -16, 12, 7)
    return win, [178, 160, 168, 128, 184], frame(win, back, box(win, 'fill="none" stroke="#e9a7bc" stroke-width="7"') + f'<g filter="url(#shade)">{pearls}</g>' + put(540, 104, .86, big) + put(944, 938, 1.4, heart()) + put(826, 994, .6, heart('#ffd3e0', '#ff9dbb')) + put(150, 968, .6, heart('#ffd3e0', '#ff9dbb'), -14))

def polaroid():
    win = (124, 116, 832, 736, 26)
    back = bg('#bfeadb', '#b9dcff') + pattern(90, C(22, 22, 9, '#fff', o=.85) + C(67, 67, 9, '#fff', o=.85)) + f'<g filter="url(#shade)">{R(70, 64, 940, 958, 40, "#fffdf9")}</g>'
    tape = lambda a, b: f'<g opacity=".93">{R(-118, -34, 236, 68, 5, a)}' + ''.join(R(x, -34, 20, 68, 0, b, o=.75) for x in range(-100, 100, 40)) + P('M-118-34l10 11-10 12 10 11-10 11 10 12-10 11Z', '#fffdf9', o=.9) + P('M118-34l-10 11 10 12-10 11 10 11-10 12 10 11Z', '#fffdf9', o=.9) + '</g>'
    front = box(win, 'fill="none" stroke="#e9e2da" stroke-width="4"') + f'<g filter="url(#shade)">{T(150, 112, 1, tape("#ffb3c9", "#fff"), -36)}{T(930, 112, 1, tape("#ffe08a", "#fff"), 36)}</g>'
    return win, [206, 168, 80, 134, 134], frame(win, back, front + put(926, 938, 1.02, heart(), 10) + put(824, 956, .5, star()))

FRAMES = [('thong', 'Lá thông', thong), ('den', 'Dây đèn', den), ('tet', 'Mai và lì xì', tet), ('meo', 'Tai mèo', meo), ('may', 'Mây bông', may), ('dau', 'Dâu tây', dau), ('no', 'Nơ hồng', no), ('polaroid', 'Polaroid', polaroid)]

async def main():
    only = sys.argv[1:]; OUT.mkdir(parents=True, exist_ok=True); rows = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': S, 'height': S})
        for name, label, make in FRAMES:
            N.reset(); win, inset, svg = make()
            if not only or name in only:
                await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{svg}')
                im = Image.open(io.BytesIO(await page.screenshot(omit_background=True)))
                im.resize((1000, 1000), Image.LANCZOS).save(OUT / f'{name}.webp', quality=84, method=6, alpha_quality=96)
            row = {'id': name, 'name': label, 'win': [round(v/S, 4) for v in win], 'inset': [round(v/S, 4) for v in inset], 'hash': hashlib.sha256((OUT / f'{name}.webp').read_bytes()).hexdigest()[:12]}
            if name == 'polaroid': row['foot'] = [round(v/S, 4) for v in (136, 868, 640, 128)]
            rows.append(row)
        await b.close()
    small = Image.new('RGBA', (4*300, math.ceil(len(rows)/4)*300)) # hình nhỏ cho bảng chọn, xếp theo thứ tự trong khung.json
    for i, row in enumerate(rows): small.paste(Image.open(OUT / f"{row['id']}.webp").convert('RGBA').resize((300, 300), Image.LANCZOS), ((i % 4)*300, (i//4)*300))
    small.save(OUT / 'nho.webp', quality=82, method=6, alpha_quality=94)
    (OUT / 'khung.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print({f.name: f.stat().st_size//1024 for f in sorted(OUT.iterdir())})
if __name__ == '__main__': asyncio.run(main())
