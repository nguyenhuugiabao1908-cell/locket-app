"""Vẽ bộ khung PhotoBooth (www/booth/*.webp). Cần: playwright, pillow và thư mục phông @fontsource.
   python3 tools/khung.py /thu/muc/phong"""
import asyncio, base64, io, math, random, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
FONTS = Path(sys.argv[1])
S = 1080
WIN = {1: [(78, 78, 924, 806)],
       2: [(58, 58, 468, 836), (554, 58, 468, 836)],
       4: [(58, 58, 468, 404), (554, 58, 468, 404), (58, 490, 468, 404), (554, 490, 468, 404)]}

def fonts():
    out = ''
    for family, name, weight in [('Baloo', 'baloo-2', 800), ('Script', 'dancing-script', 700), ('Mono', 'space-mono', 700)]:
        for subset, area in [('vietnamese', 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+1EA0-1EF9'), ('latin', 'U+0000-00FF,U+2000-206F')]:
            data = base64.b64encode(next(FONTS.rglob(f'{name}-{subset}-{weight}-normal.woff2')).read_bytes()).decode()
            out += f"@font-face{{font-family:{family};font-weight:{weight};src:url(data:font/woff2;base64,{data});unicode-range:{area}}}"
    return out

def g(x, y, s, body, r=0): return f'<g transform="translate({x} {y}) rotate({r}) scale({s})">{body}</g>'
def text(x, y, size, value, font, fill, stroke=None, sw=0, r=0, extra=''):
    outline = f'stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" paint-order="stroke"' if stroke else ''
    return f'<text transform="translate({x} {y}) rotate({r})" text-anchor="middle" font-family="{font}" font-size="{size}" fill="{fill}" {outline} {extra}>{value}</text>'
def star(r, fill, k=.45, n=5):
    p = [(math.sin(i*math.pi/n)*(r if i % 2 == 0 else r*k), -math.cos(i*math.pi/n)*(r if i % 2 == 0 else r*k)) for i in range(2*n)]
    return f'<polygon points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in p)}" fill="{fill}" stroke="{fill}" stroke-width="{r*.22:.1f}" stroke-linejoin="round"/>'
def spark(r, fill): return f'<path d="M0 {-r}Q{r*.14} {-r*.14} {r} 0Q{r*.14} {r*.14} 0 {r}Q{-r*.14} {r*.14} {-r} 0Q{-r*.14} {-r*.14} 0 {-r}Z" fill="{fill}"/>'
def heart(r, fill, stroke='none', sw=0): return f'<path transform="scale({r/12})" d="M0 10C-15 0-12-11-5.500-11-2.500-11-.5-9 0-7 .5-9 2.500-11 5.500-11 12-11 15 0 0 10Z" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def flower(r, petal, center, n=5):
    return ''.join(f'<ellipse transform="rotate({i*360/n})" cx="0" cy="{-r*.56}" rx="{r*.4}" ry="{r*.5}" fill="{petal}"/>' for i in range(n)) + f'<circle r="{r*.28}" fill="{center}"/>'
def cloud_shape(fill, op=1): return f'<path d="M-60 26C-86 26-88-6-62-10-60-40-22-50-4-30 10-46 44-38 44-12 72-16 82 26 52 26Z" fill="{fill}" opacity="{op}"/>'
def leaf(l, fill): return f'<path d="M0 0C{l*.35} {-l*.35} {l*.8} {-l*.25} {l} 0 {l*.8} {l*.25} {l*.35} {l*.35} 0 0Z" fill="{fill}"/>'

INK = '#4a2b3f'
def eyes(dx, y, r=6, ink=INK): return ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{ink}"/><circle cx="{x+r*.35}" cy="{y-r*.4}" r="{r*.36}" fill="#fff"/>' for x in (-dx, dx))
def cheeks(dx, y, fill, rx=10): return ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{rx*.6}" fill="{fill}"/>' for x in (-dx, dx))
def smile(y, w=7, ink=INK, open_=False):
    if open_: return f'<path d="M{-w} {y}Q0 {y+w*2.6} {w} {y}Z" fill="#c2405f" stroke="{ink}" stroke-width="3" stroke-linejoin="round"/>'
    return f'<path d="M{-w*1.5} {y}q{w*.75} {w} {w*1.5} 0q{w*.75} {w} {w*1.5} 0" fill="none" stroke="{ink}" stroke-width="3.400" stroke-linecap="round"/>'
def paws(dx, y, fill, ink=INK): return ''.join(f'<ellipse cx="{x}" cy="{y}" rx="17" ry="12" fill="{fill}" stroke="{ink}" stroke-width="3.600"/>' for x in (-dx, dx))

# Nhân vật: gốc toạ độ ở mép dưới, đang ló đầu lên.
def axo(hat=''):
    gills = ''.join(f'<path d="M{s*52} {-52+i*17}q{s*22} {-16+i*9} {s*34} {-34+i*24}" fill="none" stroke="#f0659f" stroke-width="12" stroke-linecap="round"/>' for s in (-1, 1) for i in range(3))
    return gills + f'<path d="M0-98C42-98 64-74 64-40 64-10 44 6 0 6S-64-10-64-40C-64-74-42-98 0-98Z" fill="#ffd0e2" stroke="{INK}" stroke-width="4"/>' + cheeks(40, -30, '#ff9cc4') + eyes(28, -48, 7) + smile(-34, 8) + paws(34, 2, '#ffc0d8') + hat
def cloud():
    return ('<path d="M-6-84c0-12 2-18 2-26" stroke="#4f9d6b" stroke-width="6" fill="none"/><path d="M-4-108c-14 0-23-9-24-21 16-2 26 6 24 21z" fill="#8fe3a8" stroke="#4f9d6b" stroke-width="3.500"/><path d="M-4-108c12 2 22-4 26-16-14-4-24 4-26 16z" fill="#b9f3c6" stroke="#4f9d6b" stroke-width="3.500"/>'
        f'<path d="M-68 8C-100 8-106-34-76-38-74-72-34-94-2-78 22-98 66-82 66-44 104-46 108 8 72 8Z" fill="#fff" stroke="#6d5aa5" stroke-width="4"/>' + cheeks(40, -18, '#ffb3d3') + '<path d="M-34-34q8 8 16 0M18-34q8 8 16 0" stroke="#40306b" stroke-width="4.500" fill="none" stroke-linecap="round"/>' + smile(-22, 6, '#40306b'))
def bear():
    f, d = '#d9a67a', '#f6dcc0'
    return (''.join(f'<circle cx="{x}" cy="-88" r="23" fill="{f}" stroke="{INK}" stroke-width="4"/><circle cx="{x}" cy="-86" r="11" fill="#ffb7c5"/>' for x in (-48, 48))
        + f'<path d="M0-104C46-104 70-78 70-42 70-8 46 8 0 8S-70-8-70-42C-70-78-46-104 0-104Z" fill="{f}" stroke="{INK}" stroke-width="4"/><ellipse cx="0" cy="-26" rx="29" ry="22" fill="{d}"/>'
        + eyes(33, -48, 6.500) + cheeks(48, -28, '#ff9fae') + f'<ellipse cx="0" cy="-37" rx="9" ry="6.500" fill="{INK}"/>' + smile(-25, 6) + paws(40, 3, f) + g(2, -104, .62, berry(), -8))
def berry():
    seeds = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="2.600" ry="4" fill="#ffe9a8"/>' for x, y in [(-16, -4), (0, 4), (16, -4), (-9, 16), (9, 16), (0, 28)])
    return f'<path d="M0 44C-28 30-40 4-30-12-20-24 20-24 30-12 40 4 28 30 0 44Z" fill="#ff5470" stroke="{INK}" stroke-width="3.600"/>{seeds}<path d="M-28-14Q-16-30 0-20 16-30 28-14 14-8 0-14-14-8-28-14Z" fill="#6fc36b" stroke="{INK}" stroke-width="3.400" stroke-linejoin="round"/><path d="M0-20q2-12 9-15" stroke="{INK}" stroke-width="4" fill="none" stroke-linecap="round"/>'
def cat():
    f, k = '#3b3357', '#1d1833'
    return (f'<path d="M-62-62L-58-122-22-96M62-62L58-122 22-96" fill="{f}" stroke="{k}" stroke-width="4" stroke-linejoin="round"/><path d="M-50-84l1-22 15 11zM50-84l-1-22-15 11z" fill="#ff9fc6"/>'
        f'<path d="M0-100C44-100 68-76 68-42 68-10 46 8 0 8S-68-10-68-42C-68-76-44-100 0-100Z" fill="{f}" stroke="{k}" stroke-width="4"/>'
        + ''.join(f'<ellipse cx="{x}" cy="-46" rx="12" ry="14" fill="#ffe27a"/><ellipse cx="{x}" cy="-46" rx="5" ry="11" fill="{k}"/><circle cx="{x+3}" cy="-52" r="3" fill="#fff"/>' for x in (-29, 29))
        + '<path d="M-5-30h10l-5 6z" fill="#ff9fc6"/>' + smile(-23, 6, '#f3e9ff') + cheeks(47, -24, '#8a5f9f') + paws(38, 3, f, k) + g(0, -90, .8, star(12, '#ffe27a')))
def dino():
    f = '#8ed081'
    return (''.join(f'<path d="M{x-14} {y}L{x} {y-24}L{x+14} {y+3}Z" fill="#ffb35c" stroke="{INK}" stroke-width="3.600" stroke-linejoin="round"/>' for x, y in [(-36, -88), (-6, -101), (26, -96)])
        + f'<path d="M-4-102C44-104 72-78 72-42 72-8 46 8 0 8S-68-8-68-42C-68-76-44-101-4-102Z" fill="{f}" stroke="{INK}" stroke-width="4"/><path d="M-44-6C-36-34 40-34 48-6 34 10-30 10-44-6Z" fill="#dff5c9"/>'
        + eyes(30, -52, 7.500) + cheeks(48, -34, '#ff9f9a') + '<circle cx="-7" cy="-38" r="2.600" fill="#4a2b3f"/><circle cx="7" cy="-38" r="2.600" fill="#4a2b3f"/>' + smile(-26, 9, open_=True) + paws(40, 3, f))
def goat():
    horn = lambda s: f'<path d="M{s*22}-92C{s*26}-132 {s*66}-138 {s*70}-104 {s*58}-118 {s*42}-112 {s*44}-84Z" fill="#e5b567" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>'
    return (horn(-1) + horn(1) + ''.join(f'<path d="M{s*56}-66C{s*84}-78 {s*104}-62 {s*104}-46 {s*86}-36 {s*68}-40 {s*58}-48Z" fill="#fff4e6" stroke="{INK}" stroke-width="4"/>' for s in (-1, 1))
        + f'<path d="M0-98C40-98 62-74 62-42 62-10 42 8 0 8S-62-10-62-42C-62-74-40-98 0-98Z" fill="#fffaf0" stroke="{INK}" stroke-width="4"/>'
        + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="{INK}" stroke-width="3.400"/>' for x, y, r in [(-24, -94, 16), (24, -94, 16), (0, -101, 19)]) + '<path d="M-36-88Q0-66 36-88L30-98H-30Z" fill="#fff"/>'
        + eyes(26, -48, 6.500) + cheeks(40, -28, '#ffa9a0') + f'<path d="M-7-32h14l-7 8z" fill="#e88b93"/>' + smile(-23, 6) + paws(36, 3, '#fff4e6'))
SANTA = f'<g transform="translate(6 -92) rotate(12)"><path d="M-46 4C-40-40-8-66 34-58 52-52 58-34 60-16 40-30 34-26 44 4Z" fill="#e23b4e" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/><rect x="-54" y="-6" width="106" height="21" rx="10" fill="#fff" stroke="{INK}" stroke-width="4"/><circle cx="62" cy="-10" r="13" fill="#fff" stroke="{INK}" stroke-width="4"/></g>'

class Frame:
    def __init__(self, layout, seed): self.n, self.win, self.rng = layout, WIN[layout], random.Random(seed)
    def free(self, x, y, m): return all(not (a-m < x < a+w+m and b-m < y < b+h+m) for a, b, w, h in self.win)
    def scatter(self, count, margin, gap, make):
        """Rải hoạ tiết trong phần viền, không chồng lên ô ảnh hay lên nhau."""
        put, out = [], ''
        for _ in range(count*60):
            if len(put) >= count: break
            x, y = self.rng.uniform(8, S-8), self.rng.uniform(8, S-8)
            if self.free(x, y, margin) and all(math.hypot(x-a, y-b) > gap for a, b in put):
                put.append((x, y)); out += g(round(x), round(y), round(self.rng.uniform(.75, 1.2), 2), make(self.rng, len(put)), round(self.rng.uniform(-25, 25)))
        return out
    def rects(self, r, attrs, grow=0): return ''.join(f'<rect x="{a-grow}" y="{b-grow}" width="{w+2*grow}" height="{h+2*grow}" rx="{r+grow}" {attrs}/>' for a, b, w, h in self.win)
    def build(self, back, r, border, front, defs=''):
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{defs}<mask id="m"><rect width="{S}" height="{S}" fill="#fff"/>{self.rects(r, "fill=black")}</mask></defs><g mask="url(#m)">{back}{border}</g>{front}</svg>'.replace('fill=black', 'fill="#000"')

def grad(id_, *stops, a=(0, 0, 0, 1)): return f'<linearGradient id="{id_}" x1="{a[0]}" y1="{a[1]}" x2="{a[2]}" y2="{a[3]}">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + '</linearGradient>'
FULL = f'<rect width="{S}" height="{S}" fill="%s"/>'
SHADE = '<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#2a1430" flood-opacity=".28"/></filter>'
def lift(x): return f'<g filter="url(#s)">{x}</g>'

def may(f):
    rain = ''.join(f'<circle cx="1010" cy="1090" r="{190-i*20}" fill="none" stroke="{c}" stroke-width="21"/>' for i, c in enumerate(['#ff9aa8', '#ffc48a', '#ffe999', '#aee8b5', '#a5d4ff', '#cdb8ff']))
    back = FULL % 'url(#a)' + rain + f.scatter(9, 24, 190, lambda r, i: cloud_shape('#fff', .85)) + f.scatter(26, 26, 62, lambda r, i: [star(11, '#ffe07a'), spark(17, '#fff'), heart(10, '#ffa9cf')][i % 3])
    front = text(540, 1012, 82, 'Ngày thật xinh', 'Script', '#6b5cc9', '#fff', 16)
    front += lift(g(178, 1000 if f.n == 1 else 1000, 1.120, cloud())) + lift(g(930, 1020, 1.160, axo()))
    front += g(66, 70, 1.1, spark(34, '#fff')) + g(1016, 470, 1, star(20, '#ffe07a'), 14) + (g(540, 476, 1.1, heart(24, '#ff8dbd', '#fff', 1.6)) if f.n == 4 else '')
    return f.build(back, 44, f.rects(44, 'fill="none" stroke="#fff" stroke-width="16"', 4), front, SHADE + grad('a', (0, '#9fd3ff'), (.55, '#cfe0ff'), (1, '#ffd3ea')))

def dau(f):
    plaid = '<pattern id="p" width="72" height="72" patternUnits="userSpaceOnUse"><rect width="72" height="72" fill="#fff3f6"/><rect width="36" height="72" fill="#ff9db5" opacity=".42"/><rect width="72" height="36" fill="#ff9db5" opacity=".42"/></pattern>'
    lace = f.rects(40, 'fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round" stroke-dasharray="0 37.500"', 2) + f.rects(40, 'fill="none" stroke="#ff7f9f" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round"', 11)
    front = lift(g(540, 1000, 1, f'<path d="M-262-40Q-286 8-262 56H262Q286 8 262-40Z" fill="#fff" stroke="#ff7f9f" stroke-width="7"/>')) + text(540, 1030, 74, 'Ngọt như dâu', 'Baloo', '#f0466c')
    front += lift(g(136, 1032, 1.160, bear())) + lift(g(930, 985, 1.250, berry(), 14)) + lift(g(1010, 1010, .8, berry(), -18))
    front += g(56, 74, .86, berry(), -20) + g(1024, 82, .74, berry(), 22) + g(1036, 500, .9, flower(38, '#fff', '#ffd45e')) + g(40, 520, .8, flower(38, '#fff', '#ffd45e'))
    if f.n > 1: front += lift(g(540, 476 if f.n == 4 else 330, 1, heart(38, '#ff5c80', '#fff', 1.8)))
    return f.build(FULL % 'url(#p)', 40, lace, front, SHADE + plaid)

def trang(f):
    back = FULL % 'url(#a)' + f.scatter(60, 20, 38, lambda r, i: [star(7, '#ffe9a3'), spark(15, '#fff'), '<circle r="3.500" fill="#cdbdff"/>'][i % 3])
    back += ''.join(f'<path d="M0 {y}Q270 {y-70} 540 {y}T1080 {y}V1080H0Z" fill="{c}"/>' for y, c in [(1000, '#4b3a8c'), (1040, '#35296b')])
    moon = f'<circle r="74" fill="#ffe9a3"/><circle cx="30" cy="-16" r="62" fill="#5b479f"/>'
    front = text(540, 1012, 86, 'Dưới ánh trăng', 'Script', '#ffeeb5', '#2a1f5c', 14) + lift(g(920, 1030, 1.150, cat()))
    front += g(140, 985, 1, f'<g filter="url(#s)"><path d="M20-78A80 80 0 1 0 78 38 66 66 0 0 1 20-78Z" fill="#ffe08a"/></g>') + g(150, 985, .55, eyes(16, -6, 5, '#8a5a1f') + cheeks(30, 8, '#ffb36b'), -10).replace('scale(0.55)', 'scale(.01)')
    front += g(64, 72, 1.2, star(24, '#ffe08a'), -12) + g(1014, 470, 1, spark(30, '#fff')) + (g(540, 476, 1.2, star(22, '#ffe08a'), 8) if f.n == 4 else '')
    for x, l in [(300, 34), (760, 22)]: front += f'<path d="M{x} 0V{l}" stroke="#ffe9a3" stroke-width="3"/>' + g(x, l+12, .8, star(14, '#ffe9a3'))
    return f.build(back, 34, f.rects(34, 'fill="none" stroke="#cbb8ff" stroke-width="8"', 5) + f.rects(34, 'fill="none" stroke="#ffe9a3" stroke-width="4" stroke-dasharray="1 16" stroke-linecap="round"', 17), front, SHADE + grad('a', (0, '#241a52'), (.6, '#4a3692'), (1, '#7a4fa8')))

def phim(f):
    holes = ''.join(f'<rect x="{x}" y="{y}" width="34" height="20" rx="6" fill="#f4efe4"/>' for y in (14, 1046) for x in range(18, 1080, 58))
    n = {1: ['24'], 2: ['24', '25'], 4: ['24', '25', '26', '27']}[f.n]
    mark = ''.join(text(a+w-34, b+h-20, 30, k, 'Mono', '#ff9d3c', extra='opacity=".92"') for k, (a, b, w, h) in zip(n, f.win))
    front = holes + mark + text(540, 984, 62, 'KHOẢNH KHẮC', 'Mono', '#ffb055', extra='letter-spacing="6"') + text(540, 1026, 26, '▶ 24A   ISO 400   KK 2026   ▶ 25', 'Mono', '#e2703a', extra='letter-spacing="3" xml:space="preserve"')
    leak = '<rect width="1080" height="1080" fill="url(#l)"/><rect width="1080" height="1080" fill="url(#l2)"/>'
    return f.build(FULL % '#171311' + leak, 14, f.rects(14, 'fill="none" stroke="#3b302a" stroke-width="5"', 3), front, SHADE
        + '<radialGradient id="l" cx="1" cy=".9" r=".5"><stop offset="0" stop-color="#ff6a2b" stop-opacity=".62"/><stop offset="1" stop-color="#ff6a2b" stop-opacity="0"/></radialGradient><radialGradient id="l2" cx="0" cy=".1" r=".42"><stop offset="0" stop-color="#ffb12b" stop-opacity=".4"/><stop offset="1" stop-color="#ffb12b" stop-opacity="0"/></radialGradient>')

def so(f):
    grid = '<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#fffaf0"/><path d="M36 0V36H0" fill="none" stroke="#bcd5e8" stroke-width="2"/></pattern>'
    tape = lambda c, d: f'<g opacity=".9"><path d="M-74-19l6 6-6 7 6 6-6 7 6 6-6 6H74l-6-6 6-6-6-7 6-6-6-7 6-6z" fill="{c}"/>' + ''.join(f'<circle cx="{x}" cy="0" r="6" fill="{d}"/>' for x in range(-54, 60, 27)) + '</g>'
    cols = [('#ffc2d4', '#fff'), ('#b9e3c6', '#fff'), ('#ffe08f', '#fff'), ('#c5ccff', '#fff')]
    paper = f.rects(10, 'fill="#fff" filter="url(#s)"', 15)
    front = ''.join(lift(g(a+(70 if i % 2 == 0 else w-70), b-4, 1, tape(*cols[i]), -14 if i % 2 == 0 else 13)) for i, (a, b, w, h) in enumerate(f.win))
    front += text(540, 1014, 88, 'Hội bạn thân', 'Script', '#3d4a6b') + '<path d="M330 1040q52-14 104 0t104 0 104 0 104 0" fill="none" stroke="#ff8fab" stroke-width="7" stroke-linecap="round"/>'
    front += g(130, 990, 1.250, flower(48, '#ff9db5', '#ffe08f'), 8) + g(215, 1024, .8, flower(38, '#9fc9ff', '#fff')) + g(930, 985, 1.2, star(42, '#ffd45e'), 12) + g(1010, 1030, 1, heart(26, '#ff7f9f'), -14) + g(850, 1034, .9, spark(26, '#8f9bff'))
    front += f'<path d="M24 420q-14 10 0 22t0 22 0 22" fill="none" stroke="#8f9bff" stroke-width="6" stroke-linecap="round"/>' + g(1046, 480, .8, heart(24, '#ffb35c'), 12)
    return f.build(FULL % 'url(#p)' + paper, 8, '', front, SHADE + grid)

def noel(f):
    back = FULL % 'url(#a)' + f.scatter(42, 16, 40, lambda r, i: ['<circle r="7" fill="#fff" opacity=".9"/>', '<g stroke="#fff" stroke-width="3.400" stroke-linecap="round" opacity=".9">' + ''.join(f'<path transform="rotate({k*60})" d="M0 0V-17M0-10l-5-5M0-10l5-5"/>' for k in range(6)) + '</g>'][i % 2])
    back += '<path d="M0 1006Q180 940 380 985T760 975 1080 990V1080H0Z" fill="#fff"/><path d="M0 1044Q300 1000 560 1036T1080 1030V1080H0Z" fill="#e4eefb"/>'
    tree = ''.join(f'<path d="M0 {y-70}L{-w} {y}Q0 {y+18} {w} {y}Z" fill="{c}" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>' for y, w, c in [(0, 66, '#2f8a57'), (-42, 53, '#37a067'), (-82, 38, '#45b577')]) + g(0, -152, 1, star(17, '#ffd45e')) + ''.join(f'<circle cx="{x}" cy="{y}" r="7" fill="{c}"/>' for x, y, c in [(-28, -8, '#ff5c6c'), (12, 0, '#ffd45e'), (34, -14, '#7cc7ff'), (-14, -50, '#ffd45e'), (20, -48, '#ff5c6c'), (0, -90, '#7cc7ff')])
    gift = lambda a, b: f'<rect x="-34" y="-46" width="68" height="50" rx="7" fill="{a}" stroke="{INK}" stroke-width="4"/><path d="M0-46V4" stroke="{b}" stroke-width="12"/><path d="M0-48C-30-76-40-48 0-48 40-48 30-76 0-48Z" fill="{b}" stroke="{INK}" stroke-width="3.500"/>'
    bulbs = ''
    for i in range(16):
        x = 34+i*67.500; y = 20+13*math.sin(i*1.570+.8)
        bulbs += g(x, y, 1, f'<rect x="-6" y="-6" width="12" height="10" rx="2" fill="#2c4a3a"/><ellipse cy="15" rx="10" ry="14" fill="{["#ff5c6c", "#ffd45e", "#6fd08c", "#7cc7ff"][i%4]}"/><ellipse cx="-3" cy="10" rx="2.600" ry="4.500" fill="#fff" opacity=".75"/>', 6*math.sin(i*2))
    front = '<path d="M0 8Q135 34 270 10T540 10 810 10 1080 10" fill="none" stroke="#2c4a3a" stroke-width="5"/>' + bulbs + text(552, 1016, 72, 'Giáng sinh an lành', 'Script', '#d22c43', '#fff', 16)
    front += lift(g(112, 1040, 1, tree)) + lift(g(952, 1034, 1.060, axo(SANTA))) + lift(g(206, 1056, .66, gift('#ffd45e', '#e23b4e'), -5))
    return f.build(back, 34, f.rects(34, 'fill="none" stroke="#fff" stroke-width="18"', 5) + f.rects(34, 'fill="none" stroke="#e23b4e" stroke-width="18" stroke-dasharray="20 20"', 5), front, SHADE + grad('a', (0, '#a3192f'), (.7, '#c4283f'), (1, '#8f1730')))

def tet(f):
    pat = '<pattern id="p" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#c9202f"/><path d="M0 30A30 30 0 0 1 60 30M10 30A20 20 0 0 1 50 30M20 30A10 10 0 0 1 40 30M-30 60A30 30 0 0 1 30 60M-20 60A20 20 0 0 1 20 60M30 60A30 30 0 0 1 90 60M40 60A20 20 0 0 1 80 60" fill="none" stroke="#e6a63a" stroke-width="2.500" opacity=".5"/></pattern>'
    mai = flower(40, '#ffd23f', '#d9641e'); dao = flower(40, '#ffa6bd', '#c22f55')
    branch = lambda b, c: '<path d="M0 0C40 14 70 46 86 96M34 14C62 6 92 10 118 26M66 52C88 44 108 48 124 62" fill="none" stroke="#6b3a24" stroke-width="8" stroke-linecap="round"/>' + ''.join(g(x, y, s, v, r) for x, y, s, v, r in [(20, 6, .8, b, 0), (84, 92, .95, b, 20), (118, 26, .7, c, 10), (62, 40, .62, c, 40), (124, 64, .62, b, 5)])
    lantern = f'<path d="M0-62V-40" stroke="#e6a63a" stroke-width="4"/><ellipse rx="40" ry="34" fill="#ff4b3e" stroke="#7d1220" stroke-width="4"/><path d="M-17-31Q-28 0-17 31M17-31Q28 0 17 31M0-34V34" fill="none" stroke="#ffc65c" stroke-width="3.500"/><rect x="-19" y="-42" width="38" height="11" rx="4" fill="#ffc65c" stroke="#7d1220" stroke-width="3"/><rect x="-19" y="31" width="38" height="11" rx="4" fill="#ffc65c" stroke="#7d1220" stroke-width="3"/><path d="M-8 43V66M0 43V72M8 43V66" stroke="#ffc65c" stroke-width="4" stroke-linecap="round"/>'
    front = g(0, 0, 1.050, branch(mai, dao)) + f'<g transform="translate(1080 0) scale(-1.05 1.05)">{branch(dao, mai)}</g>'
    front += text(506, 992, 70, 'Chúc mừng năm mới', 'Script', '#ffe08a', '#7d1220', 14) + text(506, 1042, 34, 'ĐINH MÙI 2027', 'Baloo', '#fff3c9', '#7d1220', 9, extra='letter-spacing="7"')
    front += lift(g(938, 1034, 1.060, goat())) + lift(g(118, 978, 1.050, lantern)) + (lift(g(540, 476, 1, mai)) if f.n == 4 else '')
    return f.build(FULL % 'url(#p)', 26, f.rects(26, 'fill="none" stroke="#7d1220" stroke-width="20"', 5) + f.rects(26, 'fill="none" stroke="#ffd06b" stroke-width="8"', 8), front, SHADE + pat)

def long_(f):
    check = '<pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="#e4f7c8"/><rect width="40" height="40" fill="#bfe6a0"/><rect x="40" y="40" width="40" height="40" fill="#bfe6a0"/></pattern>'
    foot = '<g fill="#7fc46b" opacity=".75"><ellipse cy="8" rx="15" ry="13"/><circle cx="-14" cy="-10" r="6"/><circle cy="-15" r="6.500"/><circle cx="14" cy="-10" r="6"/></g>'
    egg = f'<path d="M0-62C28-62 44-22 44 4 44 28 24 42 0 42S-44 28-44 4C-44-22-28-62 0-62Z" fill="#fff7e2" stroke="{INK}" stroke-width="4"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>' for x, y, r, c in [(-16, -18, 9, '#ff9f9a'), (15, 0, 11, '#8ed081'), (-14, 18, 8, '#ffcf6b'), (10, -36, 6, '#9fc9ff')])
    palm = '<path d="M0 0C-6-40-2-70 8-100" stroke="#a56b3c" stroke-width="14" fill="none" stroke-linecap="round"/>' + ''.join(g(8, -100, 1, leaf(72, c), r) for r, c in [(-160, '#3f9d57'), (-120, '#55b56a'), (-60, '#55b56a'), (-15, '#3f9d57'), (35, '#55b56a'), (150, '#55b56a')])
    back = FULL % 'url(#p)' + f.scatter(12, 28, 120, lambda r, i: foot) + '<path d="M0 1010Q270 960 540 1000T1080 992V1080H0Z" fill="#7cc46a"/><path d="M0 1046Q300 1010 600 1044T1080 1036V1080H0Z" fill="#5fae55"/>'
    front = text(540, 1008, 84, 'Khủng long nhí', 'Baloo', '#fff', '#3c7a3f', 18) + lift(g(140, 1036, 1.180, dino())) + lift(g(904, 1012, .92, egg, 10)) + lift(g(1010, 1056, 1.2, palm))
    front += g(1036, 480, .9, foot, 20) + g(58, 66, 1, star(24, '#ffcf6b'), -10) + (g(540, 476, 1.1, foot) if f.n == 4 else '')
    return f.build(back, 46, f.rects(46, 'fill="none" stroke="#fff" stroke-width="18"', 5) + f.rects(46, 'fill="none" stroke="#4d9a4b" stroke-width="5" stroke-dasharray="22 14" stroke-linecap="round"', 6), front, SHADE + check)

THEMES = {'may': may, 'dau': dau, 'long': long_, 'trang': trang, 'so': so, 'phim': phim, 'noel': noel, 'tet': tet}
async def main():
    out = ROOT / 'www/booth'
    for old in list(out.glob('*.png')) + list(out.glob('*.webp')): old.unlink()
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': S, 'height': S})
        for t, (name, make) in enumerate(THEMES.items()):
            for n in (1, 2, 4):
                await page.set_content(f'<style>{fonts()}*{{margin:0}}svg{{display:block}}</style>{make(Frame(n, t*10+n))}')
                await page.evaluate('document.fonts.ready'); await page.wait_for_timeout(60)
                im = Image.open(io.BytesIO(await page.screenshot(omit_background=True)))
                im.save(out / f'{name}-{n}.webp', quality=88, method=6, alpha_quality=100)
        await b.close()
    print(sum(f.stat().st_size for f in out.iterdir())//1024, 'KB')
if __name__ == '__main__': asyncio.run(main())
