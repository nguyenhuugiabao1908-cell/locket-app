"""Vẽ khung PhotoBooth kiểu mềm (www/booth/*.webp): ô ảnh đủ hình (vòm, tròn, trái tim, mặt gấu, polaroid nghiêng), viền ren, lụa, nỉ, bong bóng.
   Cần playwright và pillow:  python3 tools/khungmem.py [tên chủ đề…]      Xem thử có ảnh bên trong: thêm --xem thư_mục"""
import asyncio, io, math, random, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M
from nhan_dan import T, P, L, E, C, R, rg, lg, mirror
from mem import soft, blur, shadow

ROOT = Path(__file__).resolve().parent.parent
S = 1080

# --- hình ô ảnh: mỗi ô là một danh sách điểm khép kín, đi theo chiều kim đồng hồ
def rrect(x, y, w, h, r):
    """r: một số, hoặc bốn bán kính (trên trái, trên phải, dưới phải, dưới trái)."""
    a, b, c, d = (r,)*4 if isinstance(r, (int, float)) else r; pts = []
    for cx, cy, q, start in ((x+w-b, y+b, b, -90), (x+w-c, y+h-c, c, 0), (x+d, y+h-d, d, 90), (x+a, y+a, a, 180)):
        pts += [(cx+q*math.cos(math.radians(start+k*3)), cy+q*math.sin(math.radians(start+k*3))) for k in range(31)]
    return pts
def circle(cx, cy, rx, ry=None): ry = ry or rx; return [(cx+rx*math.sin(math.radians(a*2)), cy-ry*math.cos(math.radians(a*2))) for a in range(180)]
def arch(x, y, w, h, r=40, top=None):
    """Cửa vòm: đỉnh cong nửa elip cao top."""
    top = top or w/2; pts = [(x+w/2+w/2*math.sin(math.radians(a)), y+top-top*math.cos(math.radians(a))) for a in range(-90, 91, 2)]
    for cx, cy, start in ((x+w-r, y+h-r, 0), (x+r, y+h-r, 90)): pts += [(cx+r*math.cos(math.radians(start+k*3)), cy+r*math.sin(math.radians(start+k*3))) for k in range(31)]
    return pts
def bezier(*curves, n=60):
    """Nối các đường cong bậc ba [p0, p1, p2, p3] thành danh sách điểm."""
    return [tuple((1-t)**3*a[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t**3*e[k] for k in (0, 1)) for a, b, c, e in curves for t in (i/n for i in range(n))]
def smooth(pts, times):
    for _ in range(times): pts = [((pts[k-1][0]+2*q[0]+pts[(k+1) % len(pts)][0])/4, (pts[k-1][1]+2*q[1]+pts[(k+1) % len(pts)][1])/4) for k, q in enumerate(pts)]
    return pts
def heart(cx, cy, w, h):
    """Trái tim mũm mĩm, hai bên phồng, mũi bo tròn."""
    half = bezier(((0, -27), (4, -40), (17, -49), (33, -49)), ((33, -49), (54, -49), (67, -32), (65, -11)), ((65, -11), (62, 17), (31, 37), (9, 51)), ((9, 51), (5, 54), (2, 55), (0, 55)))
    pts = smooth(half + [(-x, y) for x, y in half[::-1][:-1]], 5); return [(cx+x/132*w, cy+(y-3)/104*h) for x, y in pts]
def blob(cx, cy, balls, ease=5):
    """Hợp của nhiều hình tròn (dx, dy, r) nhìn từ tâm: mặt gấu, đám mây."""
    def far(a):
        ux, uy = math.sin(a), -math.cos(a); best = 0
        for dx, dy, r in balls:
            along = dx*ux+dy*uy; left = r*r-(dx*dx+dy*dy)+along*along
            if left > 0: best = max(best, along+math.sqrt(left))
        return best
    n = 360; rs = [far(math.tau*i/n) for i in range(n)]
    for _ in range(ease): rs = [(rs[i-1]+2*rs[i]+rs[(i+1) % n])/4 for i in range(n)]
    return [(cx+r*math.sin(math.tau*i/n), cy-r*math.cos(math.tau*i/n)) for i, r in enumerate(rs)]
def cloudy(cx, cy, k=1.0, floor=306):
    """Ô ảnh hình đám mây: năm múi tròn, đáy phẳng bo mềm."""
    pts = blob(0, 40, [(-326, 104, 164), (326, 104, 164), (-216, -98, 190), (224, -84, 178), (6, -186, 220), (0, 60, 320), (-180, 130, 240), (180, 130, 240)], 14)
    pts = smooth([(x, min(y, floor)) for x, y in pts], 18); return [(cx+x*k, cy+y*k) for x, y in pts]
def spin(pts, a, about=None):
    cx, cy = about or (sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts)); c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    return [(cx+(x-cx)*c-(y-cy)*s, cy+(x-cx)*s+(y-cy)*c) for x, y in pts]
def d(pts): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'
def box(pts): xs, ys = [p[0] for p in pts], [p[1] for p in pts]; return min(xs), min(ys), max(xs)-min(xs), max(ys)-min(ys)
def along(pts, step, grow=0):
    """Các điểm cách đều trên viền: (x, y, hướng ra ngoài theo độ)."""
    ring = pts + pts[:1]; seg = [math.dist(a, b) for a, b in zip(ring, ring[1:])]; n = max(6, round(sum(seg)/step)); gap = sum(seg)/n; out, gone, goal = [], 0, 0
    for (a, b), length in zip(zip(ring, ring[1:]), seg):
        while length and goal <= gone+length+1e-6 and len(out) < n:
            t = (goal-gone)/length; nx, ny = (b[1]-a[1])/length, -(b[0]-a[0])/length; out.append((a[0]+(b[0]-a[0])*t+nx*grow, a[1]+(b[1]-a[1])*t+ny*grow, math.degrees(math.atan2(ny, nx)))); goal += gap
        gone += length
    return out
def line(pts, color, width, extra=''): return f'<path d="{d(pts)}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linejoin="round" {extra}/>'

# --- viền và nền dùng chung
def lace(wins, step=33, r=20, paper='#fffafc', hole='#f6c3d3', grow=20):
    """Ren trắng quanh ô ảnh, mỗi vòng cung có lỗ nhỏ."""
    out = ''
    for w in wins:
        spots = along(w, step, grow); base = line(w, paper, grow*2+14) + ''.join(C(round(x, 1), round(y, 1), r, paper) for x, y, _ in spots)
        out += shadow(base, 6, 8, '#7a3355', .3) + ''.join(C(round(x+math.cos(math.radians(a))*r*.42, 1), round(y+math.sin(math.radians(a))*r*.42, 1), r*.26, hole, o=.95) for x, y, a in spots)
        out += ''.join(C(round(x, 1), round(y, 1), r*.13, hole, o=.9) for x, y, _ in along(w, step/2, grow*.62))
    return out
def pearls(wins, step=19, r=7, grow=10, a='#ffffff', b='#f3dfe6'): return shadow(''.join(C(round(x, 1), round(y, 1), r, rg(a, b, .35, .3, .8)) for w in wins for x, y, _ in along(w, step, grow)), 2, 2.4, '#8a4a6a', .4)
def stitches(wins, color, grow, width=4, dash='13 11'): return ''.join(f'<path d="{d([(x, y) for x, y, _ in along(w, 9, grow)])}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-dasharray="{dash}"/>' for w in wins)
def inset(wins, color='#3a1430', o=.34, r=11, wide=24):
    """Bóng của khung hắt nhẹ lên ảnh, để ảnh như nằm dưới khung."""
    return ''.join(M.clip(d(w), blur(line(w, color, wide).replace('fill="none"', f'fill="none" opacity="{o}"'), r)) for w in wins)
def glow(x, y, r, color, o=.8): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{halo(color)}" opacity="{o}"/>'
def halo(color):
    k = f'h{color[1:]}'; N.DEFS[k] = f'<radialGradient id="{k}"><stop offset="0" stop-color="{color}"/><stop offset=".45" stop-color="{color}" stop-opacity=".5"/><stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>'
    return f'url(#{k})'
def bg(*c, x2=0, y2=1): return f'<rect width="{S}" height="{S}" fill="{lg(*c, x2, y2)}"/>'
def tile(size, body, rot=0, o=1):
    k = f'p{abs(hash(body)) % 10**9}'; N.DEFS[k] = f'<pattern id="{k}" width="{size}" height="{size}" patternUnits="userSpaceOnUse" patternTransform="rotate({rot})">{body}</pattern>'
    return f'<rect width="{S}" height="{S}" fill="url(#{k})" opacity="{o}"/>'
def scatter(wins, seed, count, gap, make, margin=26, low=.8, high=1.2, turn=30):
    """Rải hình nhỏ ở phần nền, tránh ô ảnh."""
    rng, spots, out = random.Random(seed), [], ''; rims = [along(w, 40, margin) for w in wins]
    def inside(x, y, pts): return sum((a[1] > y) != (b[1] > y) and x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0] for a, b in zip(pts, pts[1:]+pts[:1])) % 2 == 1
    for _ in range(count*120):
        if len(spots) >= count: break
        x, y = rng.uniform(8, S-8), rng.uniform(8, S-8)
        if all(math.dist((x, y), p) > gap for p in spots) and not any(inside(x, y, [(a, b) for a, b, _ in rim]) for rim in rims): spots.append((x, y)); out += T(x, y, round(rng.uniform(low, high), 2), make(len(spots)), rng.uniform(-turn, turn))
    return out
def spark(r=16, c='#ffffff'): return P(f'M0 {-r}Q{r*.1:.1f} {-r*.1:.1f} {r} 0Q{r*.1:.1f} {r*.1:.1f} 0 {r}Q{-r*.1:.1f} {r*.1:.1f} {-r} 0Q{-r*.1:.1f} {-r*.1:.1f} 0 {-r}Z', c)
def frame(wins, back, front):
    """back bị khoét các ô ảnh; front nằm trên cả ảnh."""
    holes = ''.join(f'<path d="{d(w)}" fill="#000"/>' for w in wins)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{"".join(N.DEFS.values())}<mask id="lo" maskUnits="userSpaceOnUse" x="0" y="0" width="{S}" height="{S}"><rect width="{S}" height="{S}" fill="#fff"/>{holes}</mask></defs><g mask="url(#lo)">{back}</g>{front}</svg>'
def put(x, y, s, body, r=0): return T(x, y, s, body, r)

# --- 1. Nơ hồng: lụa, ren, ngọc trai
def satin(a='#ffe6ee', b='#ffc9d9', fold='#f3a3bd'):
    """Nền lụa có nếp gấp chéo mềm."""
    folds = ''.join(L(f'M{x} -60C{x-90} {260+i*30} {x+120} {560-i*20} {x-60} 1140', '#ffffff' if i % 2 else fold, 78 if i % 2 else 60, .55 if i % 2 else .42) for i, x in enumerate(range(-20, 1260, 128)))
    return bg(a, b, x2=1) + blur(folds, 24)
def strand(x1, y1, x2, y2, sag, r=8.5, n=None):
    """Chuỗi ngọc trai võng xuống."""
    n = n or round(math.hypot(x2-x1, y2-y1)*1.12/(r*2.05)); return shadow(''.join(C(round(x1+(x2-x1)*t, 1), round(y1+(y2-y1)*t+sag*4*t*(1-t), 1), r, rg('#ffffff', '#f1dbe3', .35, .3, .8)) for t in (i/(n-1) for i in range(n))), 4, 4, '#8a4a6a', .38)
def tails(s=1, a='#ffd3e0', b='#f38bb0'):
    """Hai dải lụa buông dưới nơ."""
    one = lambda k: soft(P(f'M{k*4} 0C{k*30} 40 {k*18} 92 {k*58} 132L{k*38} 142 {k*34} 164C{k*-4} 128 {k*8} 60 {k*-10} 6Z', lg(a, b)), 6, '#c9557f', .42, .7) + blur(L(f'M{k*8} 14C{k*24} 50 {k*14} 92 {k*42} 132', '#ffffff', 4, .7), 1.4)
    return T(0, 0, s, shadow(mirror(one), 5, 6, '#7a3355', .28))
def ribbon(x, y, s, r=0, tail=True): return T(x, y, 1, (tails(s) if tail else '') + T(0, 0, s, M.bow()), r)
def nohong(kind):
    if kind == 1: wins = [heart(540, 566, 900, 806)]
    elif kind == 3: wins = [rrect(84, 116, 536, 868, 74), rrect(690, 116, 306, 404, 64), rrect(690, 580, 306, 404, 64)]
    else: wins = [rrect(84+c*470, 116+r*450, 442-30, 418-0, 66) for r in range(2) for c in range(2)]
    back = satin() + scatter(wins, 5, 22, 120, lambda i: T(0, 0, .5, M.rose()) if i % 3 == 0 else (C(0, 0, 8, rg('#ffffff', '#f3dfe6')) if i % 3 == 1 else spark(17)), 46)
    trim = lace(wins) + soft(''.join(line(w, lg('#ffc6d7', '#f59bb9'), 26) for w in wins), 5, '#c9557f', .5, .8) + pearls(wins, 21, 5.6, 6)
    if kind == 1:
        corner = lambda s: ''.join(put(540+s*x, y, k, body, s*r) for x, y, k, body, r in [(404, 926, .74, M.sprig(4), -52), (386, 966, .66, M.sprig(3), -96), (470, 884, .66, M.sprig(3), -12), (438, 968, 1.24, M.rose(), 0), (486, 900, .76, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6'), 0), (356, 1012, .74, M.rose('#fff1df', '#ffd3b0', '#e8976a'), 0), (494, 1030, .56, M.daisy(), 0)])
        front = ribbon(540, 226, 1.14) + shadow(corner(-1) + corner(1)) + put(84, 92, .86, M.heart(), -12) + put(996, 92, .86, M.heart(), 12) + put(156, 54, .42, M.heart('#ffe3ec', '#ffa9c6'), 14) + put(924, 54, .42, M.heart('#ffe3ec', '#ffa9c6'), -14)
    elif kind == 3: front = strand(96, 60, 620, 60, 44) + ribbon(352, 98, .98) + ribbon(843, 550, .7) + put(92, 990, .92, M.rose()) + put(146, 1018, .6, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + put(986, 1000, .8, M.rose()) + put(934, 1022, .52, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + put(998, 92, .74, M.heart(), 12) + put(60, 100, .5, M.heart(), -14)
    else: front = strand(88, 56, 440, 74, 40) + strand(992, 56, 640, 74, 40) + ribbon(540, 100, 1.02) + ribbon(540, 556, .62, 0, False) + put(82, 1006, .9, M.rose()) + put(136, 1030, .58, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + put(998, 1006, .9, M.rose()) + put(944, 1030, .58, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + put(540, 1026, .74, M.heart()) + put(44, 552, .56, M.heart(), -12) + put(1036, 552, .56, M.heart(), 12)
    return wins, back + trim, inset(wins) + front

# --- 2. Vườn hoa: giấy màu nước, cửa vòm, vòng hoa
def wash(seed, tones, base=('#fffdf8', '#fff4ee'), n=11, o=.5):
    """Loang màu nước trên giấy kem."""
    rng = random.Random(seed); return bg(*base) + blur(''.join(E(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(120, 260), rng.uniform(90, 200), tones[i % len(tones)], o=o, r=rng.uniform(0, 180)) for i in range(n)), 46)
ROSES = [('#ffe6ee', '#ffb3c9', '#ef7ba1'), ('#fff1df', '#ffd3b0', '#e8976a'), ('#f1e6ff', '#cdb4f5', '#8f6bd6'), ('#fffaf0', '#fbe3c6', '#e0b27c')]
def bloom(i, r=46): return M.rose(*ROSES[i % 4], r=r)
def swag(spots, seed, size=1.0):
    """Dải hoa dọc theo các điểm (x, y, hướng): lá ở dưới, hoa to nhỏ xen kẽ ở trên."""
    rng = random.Random(seed); under, top = '', ''
    for i, (x, y, a) in enumerate(spots):
        for turn in (-38, 34): under += T(x, y, round(size*rng.uniform(.5, .68), 2), M.sprig(rng.choice((3, 4))), a+90+turn+rng.uniform(-14, 14))
        if i % 3 == 1: under += T(x, y, size*.74, f'<g transform="translate(0 -34)">{M.lavender()}</g>', a+90+rng.uniform(-20, 20))
        if i % 3 == 2: under += T(x, y, size*.74, M.baby(seed+i, 12), a+90+rng.uniform(-16, 16))
        big = size*(rng.uniform(.86, 1.06) if i % 2 == 0 else rng.uniform(.5, .64)); top += T(x+rng.uniform(-5, 5), y+rng.uniform(-5, 5), round(big, 2), bloom(i//2+seed) if i % 2 == 0 else (M.daisy() if i % 4 == 1 else bloom(i+seed)), rng.uniform(0, 60))
    return shadow(under, 4, 5) + shadow(top, 5, 6)
def fly(x, y, s, r=0, a='#d9c6ff', b='#ff9fc6'):
    return T(x, y, s, shadow(M.wing(a, b) + f'<g transform="scale(-1 1)">{M.wing(a, b)}</g>' + L('M0-12V24', '#7a5a78', 5) + L('M0-12Q-4-30-15-35M0-12Q4-30 15-35', '#7a5a78', 2.2), 5, 6), r)
def vuonhoa(kind):
    if kind == 1: wins = [circle(540, 540, 392)]
    elif kind == 2: wins = [arch(96, 128, 408, 820, 34), arch(576, 128, 408, 820, 34)]
    else: big, low = 176, 40; wins = [rrect(92, 92, 430, 430, (big, low, big*.36, low)), rrect(558, 92, 430, 430, (low, big, low, big*.36)), rrect(92, 558, 430, 430, (low, big*.36, low, big)), rrect(558, 558, 430, 430, (big*.36, low, big, low))]
    back = wash(kind+3, ['#ffd9e4', '#dcefdc', '#e6dcff', '#fff0cf', '#d9ecff']) + scatter(wins, 8, 30, 86, lambda i: T(0, 0, .3, M.leaf()) if i % 3 == 0 else (T(0, 0, .3, M.daisy()) if i % 3 == 1 else P('M-10 0C-5-9 6-8 10-2 8 0 8 1 10 3 6 9-5 8-10 0Z', '#ffc2d3', o=.9)), 40, turn=180)
    gold = shadow(''.join(line(w, '#fffdf8', 46) for w in wins), 5, 8, '#8a5a6a', .26) + stitches(wins, '#e9bd92', 16, 3, '1 0') + ''.join(line(w, '#f0c9a4', 7) for w in wins)
    if kind == 1:
        ring = [(540+446*math.sin(math.radians(a)), 540-446*math.cos(math.radians(a)), a-90) for a in range(0, 360, 10)]; front = swag(ring, 2, 1.0) + fly(196, 150, .92, -24) + fly(936, 250, .64, 30, '#d3f0ff', '#9fb6ff')
    elif kind == 2:
        front = shadow(put(540, 1010, 1.1, M.bunch(1), 0) + T(540, 1010, 1.06, f'<g transform="scale(-1 1)">{M.bunch(1)}</g>'), 0, 1, o=0) if False else ''
        front += swag([(74+i*66, 1000-26*math.sin(i/14*math.pi*2+.6), -90) for i in range(15)], 5, .92) + swag([(540+x, 118+abs(x)*.42, -90) for x in (-96, -48, 0, 48, 96)], 1, .84) + fly(300, 88, .78, -16) + fly(1010, 196, .62, 24, '#d3f0ff', '#9fb6ff')
    else:
        core = [(540+58*math.cos(math.radians(a)), 540+58*math.sin(math.radians(a)), a) for a in range(20, 380, 45)]; front = swag(core, 3, .9) + put(540, 540, 1.24, bloom(0)) + swag([(60, 1010, 135), (126, 1030, 100), (52, 940, 170)], 6, .82) + swag([(1020, 70, -45), (954, 50, -80), (1030, 140, -10)], 4, .82) + fly(196, 60, .76, -20) + fly(1016, 552, .5, 26, '#d3f0ff', '#9fb6ff')
    return wins, back + gold, inset(wins) + front

# --- 3. Gấu bông: chăn chần, miếng nỉ, đường chỉ
def quilt(a='#fff1e0', b='#f7d9bd', thread='#dcae86', size=108):
    """Chăn chần quả trám, giữa mỗi ô phồng lên."""
    half = size/2; puff = f'<rect width="{size}" height="{size}" fill="{b}"/>' + ''.join(f'<rect x="{x}" y="{y}" width="{size}" height="{size}" fill="{N.rg(a, b, .5, .42, .62)}"/>' for x, y in ((0, 0),))
    seam = L(f'M0 0H{size}M0 0V{size}', thread, 3.4, .55, '9 8') + L(f'M0 3H{size}M3 0V{size}', '#ffffff', 2, .7)
    return tile(size, puff + seam, 45)
def felt(wins, a='#fffaf2', b='#ffe9d3', width=54, thread='#d99b74'): return shadow(soft(''.join(line(w, lg(a, b), width) for w in wins), 7, '#a8693f', .34, .8, fuzz=3, grain=.05), 7, 9, '#5a3322', .34) + stitches(wins, thread, width*.29, 4.6, '14 12')
def pawprint(c='#f2c7a6'): return E(0, 10, 17, 14, c) + ''.join(E(x, y, 6, 7.5, c, r=r) for x, y, r in ((-18, -8, -24), (-6, -16, -8), (6, -16, 8), (18, -8, 24)))
def honey():
    return shadow(soft(P('M-40-22H40C54-6 54 34 42 52H-42C-54 34-54-6-40-22Z', rg('#ffdf9a', '#f2a83c')), 8, '#a8581a', .45, .8) + soft(R(-44, -40, 88, 24, 12, rg('#fffaf0', '#f6dfc2')), 5, '#a8693f', .35, .8) + soft(P('M-44-22C-40-6-28-4-24-16-20 6-6 8-2-12 4 0 18 2 20-14 26-2 40-2 44-22Z', '#ffc95c'), 4, '#a8581a', .3, .8) + soft(E(0, 20, 25, 20, '#fff7e6'), 3, '#a8693f', .3, .7) + T(0, 20, .36, M.heart('#ffc78a', '#f08a3c')), 5, 6)
def gaubong(kind):
    if kind == 1: wins = [blob(540, 590, [(0, 0, 402), (-300, -322, 148), (300, -322, 148)], 24)]
    elif kind == 2: wins = [rrect(112, 98, 856, 412, 84), rrect(112, 570, 856, 412, 84)]
    else: wins = [rrect(94+c*462, 94+r*462, 430, 430, 88) for r in range(2) for c in range(2)]
    back = quilt() + scatter(wins, 4, 14, 170, lambda i: pawprint('#efc09b') if i % 2 else T(0, 0, .36, M.heart('#ffd9c0', '#f5a98a')), 52)
    if kind == 1: front = put(150, 946, .98, M.bear(), -8) + put(934, 966, .86, M.bunny()) + put(66, 1038, .7, honey(), -6) + put(540, 1012, .92, ''.join((M.bow('#ffe0c4', '#f3a977', '#b8663a'),))) + put(80, 96, .8, M.heart('#ffd9c0', '#f5a07c'), -14) + put(1000, 96, .8, M.heart('#ffd9c0', '#f5a07c'), 14) + put(540, 66, .7, M.star(), 6) + put(430, 92, .42, M.star(), -12) + put(650, 92, .42, M.star(), 12)
    elif kind == 2: front = put(886, 566, .98, M.bear(), 6) + T(806, 640, .74, M.paw(), 10) + T(962, 646, .74, M.paw(), -10) + put(244, 508, .92, M.bunny()) + put(92, 1010, .86, honey(), -8) + put(1000, 1016, .7, M.star(), 10) + put(70, 74, .74, M.heart('#ffd9c0', '#f5a07c'), -14) + put(1010, 74, .74, M.star(), 12) + put(540, 1036, .62, M.heart('#ffd9c0', '#f5a07c')) + put(180, 1040, .5, M.star(), -8)
    else: front = put(540, 566, .96, M.bear()) + T(440, 640, .72, M.paw(), 14) + T(640, 640, .72, M.paw(), -14) + put(206, 66, .7, M.bunny()) + put(936, 1004, .9, honey(), 8) + put(120, 1010, .84, M.star(), -10) + put(200, 1040, .5, M.heart('#ffd9c0', '#f5a07c')) + put(990, 70, .8, M.heart('#ffd9c0', '#f5a07c'), 12) + put(900, 46, .46, M.star(), -8) + put(540, 1030, .66, ''.join((M.bow('#ffe0c4', '#f3a977', '#b8663a'),)))
    return wins, back + felt(wins), inset(wins, '#4a2412') + front

# --- 4. Bong bóng: màng xà phòng, bọt, vịt cao su
def soap(x, y, r, o=1):
    k = 'soap'; N.DEFS[k] = '<radialGradient id="soap"><stop offset="0" stop-color="#fff" stop-opacity=".04"/><stop offset=".6" stop-color="#d6ecff" stop-opacity=".18"/><stop offset=".82" stop-color="#cdbeff" stop-opacity=".4"/><stop offset=".93" stop-color="#ffbee0" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></radialGradient>'
    arc = lambda q, a, b, c, w: f'<path d="M{q*math.cos(math.tau*a):.1f} {q*math.sin(math.tau*a):.1f}A{q} {q} 0 0 1 {q*math.cos(math.tau*b):.1f} {q*math.sin(math.tau*b):.1f}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round"/>'
    return f'<g transform="translate({x:.1f} {y:.1f}) scale({r/76:.3f})" opacity="{o}"><circle r="76" fill="url(#soap)"/>' + arc(68, .03, .2, 'rgba(150,230,255,.8)', 7) + arc(69, .24, .36, 'rgba(255,236,150,.7)', 6) + arc(68, .52, .66, 'rgba(255,170,215,.75)', 7) + arc(69, .8, .96, 'rgba(190,170,255,.75)', 6) + arc(54, .56, .68, '#fff', 9) + arc(54, .725, .73, '#fff', 8) + arc(58, .08, .17, 'rgba(255,255,255,.6)', 5) + '</g>'
def foam(x1, x2, y, seed, low=26, high=52, rows=2):
    """Bọt trắng xốp dọc mép dưới."""
    rng = random.Random(seed); balls = []
    for row in range(rows):
        x = x1
        while x < x2: r = rng.uniform(low, high); balls.append((x, y+row*34+rng.uniform(-14, 10), r)); x += r*1.02
    return shadow(''.join(C(round(x), round(y_), round(r), '#ffffff') for x, y_, r in balls), -4, 9, '#5a78b0', .24) + ''.join(C(round(x), round(y_), round(r), rg('#ffffff', '#d9eafe', .36, .3, .78)) + C(round(x-r*.36), round(y_-r*.42), round(r*.13, 1), '#ffffff') for x, y_, r in balls)
def rainbow(k, x1, y1, x2, y2):
    stops = ['#9fe8ff', '#c7b4ff', '#ffb0dc', '#ffe9a0', '#b4f5d0', '#9fe8ff', '#c7b4ff', '#ffb0dc']; N.DEFS[k] = f'<linearGradient id="{k}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">' + ''.join(f'<stop offset="{i/(len(stops)-1):.3f}" stop-color="{c}"/>' for i, c in enumerate(stops)) + '</linearGradient>'
    return f'url(#{k})'
def bongbong(kind):
    spots = {4: [(326, 326, 248), (806, 256, 182), (262, 808, 186), (752, 744, 256)], 3: [(540, 306, 258), (284, 760, 232), (796, 760, 232)], 2: [(330, 336, 284), (752, 742, 284)]}[kind]
    wins = [circle(*spot) for spot in spots]; rng = random.Random(kind)
    back = bg('#d3efff', '#f0dcff', x2=.7) + blur(E(130, 160, 260, 200, '#ffe0ef', o=.8) + E(980, 420, 240, 260, '#ffd9ec', o=.75) + E(420, 1020, 420, 160, '#c9f0ff', o=.9) + E(900, 60, 260, 150, '#d9e4ff', o=.9), 60)
    back += ''.join(blur(C(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(24, 84), '#ffffff', o=round(rng.uniform(.16, .4), 2)), 5) for _ in range(20))
    rims = ''.join(blur(line(w, '#ffffff', 58), 12) + line(w, rainbow(f'rb{i}', x-r, y-r, x+r, y+r), 34, 'opacity=".95"') + line(w, '#ffffff', 34, 'opacity=".28"') + ''.join(line([(px, py) for px, py, _ in along(w, 9, g)], '#ffffff', t, f'opacity="{o}"') for g, t, o in ((17, 5, 1), (3, 3, .8))) for i, (w, (x, y, r)) in enumerate(zip(wins, spots)))
    shade = ''.join(M.clip(d(w), blur(line(w, rainbow(f'rc{i}', x+r, y-r, x-r, y+r), 46, 'opacity=".5"'), 9)) + blur(f'<path d="M{x+(r-34)*math.cos(math.radians(200)):.1f} {y+(r-34)*math.sin(math.radians(200)):.1f}A{r-34} {r-34} 0 0 1 {x+(r-34)*math.cos(math.radians(250)):.1f} {y+(r-34)*math.sin(math.radians(250)):.1f}" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".74"/>' + C(round(x+(r-34)*math.cos(math.radians(263))), round(y+(r-34)*math.sin(math.radians(263))), 8, '#fff', o=.74) + f'<path d="M{x+(r-28)*math.cos(math.radians(25)):.1f} {y+(r-28)*math.sin(math.radians(25)):.1f}A{r-28} {r-28} 0 0 1 {x+(r-28)*math.cos(math.radians(62)):.1f} {y+(r-28)*math.sin(math.radians(62)):.1f}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".6"/>', 1.2) for i, (w, (x, y, r)) in enumerate(zip(wins, spots)))
    small = {4: [(560, 96, 44), (606, 178, 22), (560, 500, 58), (512, 430, 20), (70, 566, 46), (124, 626, 20), (1010, 500, 44), (964, 456, 18), (486, 640, 26), (44, 60, 34), (1036, 60, 26)], 3: [(166, 150, 74), (246, 236, 26), (110, 268, 30), (914, 150, 74), (836, 236, 26), (980, 262, 34), (60, 470, 40), (1022, 470, 40), (540, 610, 34), (540, 540, 15), (48, 60, 26), (1034, 56, 26)], 2: [(760, 178, 96), (880, 286, 44), (670, 96, 30), (958, 170, 34), (1000, 392, 30), (212, 774, 92), (104, 690, 44), (332, 868, 34), (96, 848, 24), (560, 540, 22), (1030, 60, 28), (44, 60, 28), (690, 420, 26), (386, 664, 26)]}[kind]
    front = ''.join(soap(*b) for b in small) + foam(-30, 1120, 1046, 7+kind) + {4: put(498, 968, .96, M.duck()) + put(990, 1004, .66, T(0, 0, 1, f'<g transform="scale(-1 1)">{M.duck()}</g>')), 3: put(540, 948, 1.04, M.duck()) + put(66, 1010, .6, M.duck()), 2: put(300, 972, 1.12, M.duck()) + put(120, 1010, .64, M.duck())}[kind] + foam(330, 760, 1070, 21, 18, 34, 1)
    return wins, back + rims, shade + front

# --- 5. Nhật ký: giấy kẻ ô, ảnh lấy liền, băng dính hoa, cuộn phim
def paper(grid='#f3cfd6', dots=False):
    body = C(18, 18, 2.6, grid) if dots else L('M0 .8H36M.8 0V36', grid, 1.6, .75)
    return bg('#fffdf6', '#fff5ea') + tile(36, body) + blur(E(80, 100, 300, 220, '#ffe3ea', o=.55) + E(1000, 980, 320, 240, '#dfeaff', o=.6) + E(1010, 120, 220, 180, '#e9f5dc', o=.6) + E(90, 960, 240, 200, '#fff0cc', o=.7), 50)
def torn(x, y, w, h, color, r, seed):
    """Mảnh giấy màu xé mép, lót dưới ảnh."""
    rng = random.Random(seed); pts = []
    for ax, ay, bx, by in ((0, 0, w, 0), (w, 0, w, h), (w, h, 0, h), (0, h, 0, 0)):
        n = max(4, round(math.hypot(bx-ax, by-ay)/16)); pts += [(ax+(bx-ax)*i/n+rng.uniform(-3.5, 3.5), ay+(by-ay)*i/n+rng.uniform(-3.5, 3.5)) for i in range(n)]
    path = smooth([(x-w/2+a, y-h/2+b) for a, b in pts], 1); return T(0, 0, 1, f'<g transform="rotate({r} {x} {y})">' + shadow(P(d(path), color) + f'<path d="{d(path)}" fill="none" stroke="#ffffff" stroke-width="5" opacity=".9"/>', 5, 7, '#6a4a5a', .22) + '</g>')
def tape(x, y, w, r, color, kind=0, h=44):
    """Băng dính trang trí, hai đầu răng cưa, hơi trong."""
    n = 5; zig = 'M' + 'L'.join(f'{-w/2+(5 if i % 2 else 0)} {-h/2+h*i/n:.1f}' for i in range(n+1)) + 'L' + 'L'.join(f'{w/2-(5 if i % 2 else 0)} {h/2-h*i/n:.1f}' for i in range(n+1)) + 'Z'
    ink = [''.join(P(f'M{i*26-w} {-h}L{i*26-w+13} {-h}L{i*26-w+13+h} {h}L{i*26-w+h} {h}Z', '#ffffff', o=.5) for i in range(int(2*w/26)+2)), ''.join(C(-w/2+14+i*22, (-9 if i % 2 else 9), 5, '#ffffff', o=.75) for i in range(int(w/22)+1)), ''.join(T(-w/2+16+i*30, 0, .2, M.heart('#ffffff', '#ffffff', '#ffffff')) for i in range(int(w/30)+1)), ''.join(R(-w/2+i*22, -h/2, 11, h, 0, '#ffffff', o=.42) for i in range(int(w/22)+1)) + ''.join(R(-w/2, -h/2+i*18, w, 9, 0, '#ffffff', o=.36) for i in range(3))][kind % 4]
    return T(x, y, 1, shadow(f'<g opacity=".88">{P(zig, color)}{M.clip(zig, ink)}</g>', 2, 3, '#6a4a5a', .26), r)
def instant(cx, cy, w, h, r, foot=74, side=22):
    """Ảnh lấy liền: trả về (ô ảnh, tờ giấy trắng)."""
    win = spin(rrect(cx-w/2, cy-h/2-(foot-side)/2, w, h, 10), r, (cx, cy)); card = spin(rrect(cx-w/2-side, cy-h/2-(foot-side)/2-side, w+2*side, h+side+foot, 14), r, (cx, cy))
    return win, shadow(soft(P(d(card), lg('#ffffff', '#fdf8f4')), 5, '#b08a90', .2, .6), 9, 12, '#4a2c3c', .32)
def doodle(kind, x, y, s, c, r=0):
    """Nét vẽ tay bằng bút màu."""
    shape = {'tim': 'M0 22C-34 0-28-24-13-24-5-24-1-17 0-11 2-18 7-25 15-24 30-22 32 2 0 22Z', 'sao': 'M0-26L8-8 27-7 12 5 18 24 0 13-17 25-12 5-27-6-8-8Z', 'xoan': 'M-40 6C-32-16-16-16-12 2-8 18 6 18 10 0 14-16 28-16 34 4', 'cong': 'M-30 0H30M0-30V30', 'hoa': 'M0-8C-10-30 14-30 6-8 28-22 34 0 9 1 30 14 14 32 3 10 2 34-20 26-7 7-30 14-32-10-9-2-26-20-10-32 0-8Z', 'ten': 'M-44 14C-24-14 8-20 40-4M40-4L22-16M40-4L24 10'}[kind]
    return T(x, y, s, L(shape, c, 5.5, .9), r)
def clipper(x, y, r, c='#f59ab4'): return T(x, y, 1, shadow(L('M-10 34V-30C-10-52 22-52 22-30V40C22 62-26 62-26 38V-22', c, 6.5) + L('M-12 32V-28', '#ffffff', 2, .7), 3, 3), r)
def filmstrip(cx, r, color, deep, w=452):
    """Cuộn phim màu dịu: ba ô ngang, hai hàng lỗ bo tròn."""
    about = (cx, 540); wins = [spin(rrect(cx-(w-116)/2, 40+i*338, w-116, 300, 22), r, about) for i in range(3)]; band = spin(rrect(cx-w/2, -60, w, 1200, 8), r, about)
    holes = ''.join(f'<path d="{d(spin(rrect(cx+s*(w/2-29)-13, -40+i*45, 26, 29, 8), r, about))}" fill="#fffaf4" opacity=".96"/>' for i in range(27) for s in (-1, 1))
    return wins, shadow(soft(P(d(band), lg(color, deep, 1, 0)), 8, '#6a4a7a', .3, .5), 8, 12, '#4a2c4c', .32) + holes + ''.join(line(win, '#ffffff', 7, 'opacity=".75"') for win in wins)
def nhatky(kind):
    if kind == 6:
        a, strip1 = filmstrip(282, -2.2, '#f9cbd9', '#eaa3bd'); b, strip2 = filmstrip(798, 2.2, '#cfd6fb', '#a9b4ee'); wins = a + b; back = paper(dots=True) + strip1 + strip2
        front = tape(540, 54, 190, -3, '#ffe08a', 2, 50) + put(540, 392, .84, M.bunch(2), -12) + put(540, 742, .8, M.bow()) + doodle('tim', 540, 560, .8, '#f285a8', -8) + doodle('sao', 536, 892, .8, '#f0b84a', 10) + put(540, 1030, .5, M.bear()) + doodle('hoa', 542, 188, .7, '#9fb0ee', 8)
        return wins, back, inset(wins) + front
    if kind == 4: spots = [(286, 286, 366, 366, -3.4), (796, 268, 366, 366, 2.8), (278, 792, 366, 366, 2.6), (800, 802, 366, 366, -3)]
    else: spots = [(352, 500, 496, 640, -2.6), (834, 288, 310, 316, 3.4), (828, 760, 318, 340, -2.8)]
    cards = [instant(*spot) for spot in spots]; wins = [win for win, _ in cards]
    under = torn(250, 560, 470, 760, '#ffd9e3', -7, 3) + torn(850, 520, 430, 860, '#dbe7ff', 6, 4) + torn(560, 1010, 620, 170, '#e6f2d5', -3, 5) if kind == 4 else torn(330, 560, 640, 860, '#dbe7ff', 4, 3) + torn(850, 540, 420, 920, '#ffd9e3', -5, 4) + torn(640, 1000, 520, 170, '#fff0c4', 3, 5)
    back = paper() + under + ''.join(card for _, card in cards)
    if kind == 4: front = tape(286, 66, 150, -8, '#ffb3c9', 0) + tape(806, 48, 150, 7, '#b9c8fb', 1) + tape(126, 632, 128, -42, '#ffe08a', 2) + tape(964, 632, 132, 40, '#b8e3c4', 3) + put(540, 548, .86, M.bunch(2), 0) + put(1004, 1002, .8, M.bunch(2), 60) + put(60, 1016, .62, M.bear(), -10) + clipper(470, 128, 16) + doodle('tim', 540, 96, .8, '#f285a8', -10) + doodle('sao', 538, 1034, .8, '#f0b84a', 12) + doodle('xoan', 540, 938, .72, '#9fb0ee', -4) + doodle('tim', 1034, 80, .56, '#f285a8', 14) + doodle('hoa', 40, 530, .6, '#f0a3c0') + doodle('cong', 1042, 540, .4, '#8fc7a4', 20)
    else: front = tape(336, 142, 176, -6, '#ffb3c9', 0, 50) + tape(846, 76, 140, 8, '#b9c8fb', 1) + tape(824, 548, 140, -7, '#ffe08a', 2) + put(98, 968, .96, M.bunch(1), -8) + put(1000, 1010, .62, M.bear(), 8) + clipper(604, 190, 14) + doodle('tim', 584, 78, .8, '#f285a8', -8) + doodle('sao', 640, 1024, .8, '#f0b84a', 10) + doodle('xoan', 470, 1040, .7, '#9fb0ee', -4) + doodle('tim', 1040, 532, .6, '#f285a8', 12) + doodle('hoa', 56, 70, .64, '#f0a3c0') + put(566, 940, .5, M.heart(), 12)
    return wins, back, inset(wins) + front

# --- 6. Năm mới: đêm tím than, vàng sâm panh, chùm bóng bay, pháo hoa
GOLD = ('#fff3c8', '#f0bd62')
def gilt(k, x1, y1, x2, y2):
    N.DEFS[k] = f'<linearGradient id="{k}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in ((0, '#f3c36c'), (.2, '#fff6d4'), (.42, '#e9b155'), (.6, '#fff1c2'), (.8, '#efbb60'), (1, '#fff7da'))) + '</linearGradient>'
    return f'url(#{k})'
def burst(x, y, r, a, b, n=30, seed=1):
    """Một bông pháo hoa mềm."""
    rng = random.Random(seed); rays = ''
    for i in range(n):
        t = math.tau*(i+rng.uniform(-.2, .2))/n; far = r*(1 if i % 2 else .66); near = far*.42; ex, ey = math.cos(t)*far, math.sin(t)*far+far*far/r*.1
        rays += L(f'M{math.cos(t)*near:.1f} {math.sin(t)*near:.1f}Q{math.cos(t)*far*.8:.1f} {math.sin(t)*far*.8:.1f} {ex:.1f} {ey:.1f}', a, 3.6, .9) + C(round(ex, 1), round(ey, 1), 4.6, b)
    return T(x, y, 1, glow(0, 0, r*1.25, a, .5) + blur(rays, 3) + rays)
def balloon(a, b, deep, s=1.0, r=0, tail=False):
    """Bóng bay bóng loáng."""
    body = 'M0-62C36-62 54-34 52-6 50 26 22 50 0 56-22 50-50 26-52-6-54-34-36-62 0-62Z'
    return T(0, 0, s, (L('M0 64C12 96-14 120 4 160', '#ffffff', 2.2, .7) if tail else '') + soft(P('M-9 66L0 52 9 66Q0 70-9 66Z', b), 2, deep, .4, .5) + soft(P(body, rg(a, b, .36, .24, .95)), 11, deep, .5, .7) + blur(E(-20, -34, 11, 17, '#ffffff', o=.85, r=24), 2.4) + blur(L('M34 14C28 34 16 44 6 48', '#ffffff', 5, .5), 2), r)
PARTY = [('#fff6dc', '#f0c273', '#a8701c'), ('#ffffff', '#ece3f3', '#8a78a8'), ('#ffe3ec', '#f7a6c2', '#b04a78'), ('#efe4ff', '#bfa4f0', '#6a4ab0'), ('#fffaf0', '#f6dfb8', '#b08a4a')]
def bunting(spots, seed, low=.62, high=1.1):
    """Vòm bóng bay: bóng to nhỏ chen sát nhau dọc theo các điểm, bóng bé chèn vào kẽ ngoài mép bóng to."""
    rng = random.Random(seed); far, big, near = '', '', ''; tones = [0, 3, 1, 2, 0, 1, 3, 4]; last = len(spots)-1
    for i, (x, y) in enumerate(spots):
        (ax, ay), (bx, by) = spots[max(0, i-1)], spots[min(last, i+1)]; t = math.atan2(by-ay, bx-ax); nx, ny = -math.sin(t), math.cos(t); k = rng.uniform(low+.2, high) if i % 2 else rng.uniform(low, low+.2)
        for side in (-1, 1): far += T(x+nx*side*k*50+rng.uniform(-8, 8), y+ny*side*k*50+rng.uniform(-8, 8), 1, balloon(*PARTY[tones[(i*3+seed+side) % 8]], s=round(k*rng.uniform(.62, .78), 2), r=math.degrees(t)+90*side+90+rng.uniform(-24, 24)))
        big += T(x, y, 1, balloon(*PARTY[tones[(i*2+seed) % 8]], s=round(k, 2), r=rng.uniform(-34, 34)))
        if i < last: mx, my, side = (x+spots[i+1][0])/2, (y+spots[i+1][1])/2, 1 if i % 2 else -1; near += T(mx+nx*side*24, my+ny*side*24, round(rng.uniform(.27, .36), 2), balloon(*PARTY[tones[(i*5+seed+2) % 8]], r=rng.uniform(-50, 50)))
    return shadow(far, 5, 7, '#1a0f3a', .36) + shadow(big, 6, 8, '#1a0f3a', .4) + shadow(near, 4, 5, '#1a0f3a', .36)
def nammoi(kind):
    if kind == 1: wins = [rrect(118, 118, 844, 844, 96)]
    elif kind == 3: wins = [arch(72+i*320, 196 if i != 1 else 132, 296, 736 if i != 1 else 800, 40) for i in range(3)]
    else: wins = [rrect(98+c*456, 98+r*456, 428, 428, 72) for r in range(2) for c in range(2)]
    rng = random.Random(kind); back = bg('#2c3278', '#7b52a8', x2=.4) + blur(E(160, 940, 420, 260, '#b86aa8', o=.55) + E(980, 160, 360, 260, '#4a63c0', o=.6) + E(900, 1000, 320, 200, '#d98ab0', o=.4), 70)
    back += ''.join(burst(x, y, r, a, b, seed=i) for i, (x, y, r, a, b) in enumerate(((66, 70, 120, '#ffcf7a', '#fff6d6'), (1016, 90, 130, '#ff9fc6', '#ffe6f0'), (40, 620, 100, '#9fd6ff', '#e6f6ff'), (1050, 610, 100, '#c4a8ff', '#f0e8ff'), (540, 30, 90, '#a8f0cf', '#eafff4'), (540, 1056, 96, '#ffcf7a', '#fff6d6'))))
    back += ''.join(blur(C(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(8, 34), '#ffe6a8', o=round(rng.uniform(.12, .34), 2)), 3) for _ in range(34)) + scatter(wins, 9+kind, 60, 38, lambda i: spark(11, '#fff3c8') if i % 4 == 0 else C(0, 0, 2.6, '#ffffff' if i % 2 else '#ffe6a8', o=.9), 42)
    trim = ''.join(blur(line(w, '#ffdf9a', 44, 'opacity=".5"'), 12) for w in wins) + shadow(''.join(line(w, gilt(f'g{i}', *(lambda b: (b[0], b[1], b[0]+b[2], b[1]+b[3]))(box(w))), 26) for i, w in enumerate(wins)), 4, 6, '#120a30', .5) + ''.join(line([(x, y) for x, y, _ in along(w, 9, 24)], '#ffe9b0', 2.6, 'opacity=".9"') for w in wins)
    star = lambda x, y, k, r=0: put(x, y, k, shadow(M.star('#fff6cf', '#f4c257'), 4, 5, '#1a0f3a', .4), r)
    if kind == 1:
        curve = [(48, 470), (52, 350), (70, 232), (132, 132), (236, 74), (356, 50), (470, 44)]; low = [(1034, 640), (1030, 760), (1004, 876), (926, 966), (812, 1022), (694, 1040)]
        front = bunting(curve, 1) + bunting(low, 3) + put(150, 940, 1.0, M.glasses(), -4) + star(960, 74, .9, 12) + star(1026, 158, .5, -10) + star(864, 50, .46, -8) + star(54, 1020, .6, 10)
    elif kind == 3: front = bunting([(30, 1010), (128, 1040), (236, 1010), (346, 1044)], 2, .56, .9) + bunting([(1050, 1010), (952, 1040), (844, 1010), (734, 1044)], 4, .56, .9) + put(540, 1000, .98, M.glasses()) + star(540, 78, .96) + star(446, 106, .5, -14) + star(634, 106, .5, 14) + put(196, 120, .92, M.popper(), -10) + put(886, 120, .92, f'<g transform="scale(-1 1)">{M.popper()}</g>', 10)
    else: front = bunting([(44, 300), (40, 190), (74, 84), (180, 44), (290, 40)], 1, .56, .92) + bunting([(1036, 780), (1040, 890), (1006, 996), (900, 1036), (790, 1040)], 3, .56, .92) + put(540, 552, .98, shadow(M.glasses(), 4, 8, '#1a0f3a', .5)) + star(1010, 66, .9, 12) + star(932, 44, .46, -10) + star(1042, 150, .44, 8) + star(70, 1014, .84, -10) + star(150, 1042, .44, 10) + put(66, 906, .7, M.popper(), 0)
    return wins, back + trim, inset(wins, '#1a0f3a') + front

# --- 7. Len ấm: áo len đan, quả bông, mũ len, cốc ca cao
def knit(a='#f9bcc8', b='#ee9db0', cream='#fff8f1', sw=30, sh=24, motif=True):
    """Nền len đan mũi chữ V, có hàng tim và bông tuyết."""
    rows = ['.X.X..', 'XXXXX.', '.XXX..', '..X...']; cols, lines = 6, 14; body = f'<rect width="{cols*sw}" height="{lines*sh}" fill="{b}"/>'
    def stitch(cx, cy, c):
        leaf_ = lambda s_: f'<g transform="translate({cx+s_*sw*.25:.1f} {cy:.1f}) rotate({s_*27})">{E(0, 0, round(sw*.255, 1), round(sh*.8, 1), lg(c, N_dark(c, .93 if c == cream else .85), 1, .3))}{L(f"M{-sw*.06:.1f} {-sh*.5:.1f}L{-sw*.04:.1f} {sh*.42:.1f}", "#ffffff", 1.8, .45)}</g>'
        return leaf_(-1) + leaf_(1)
    for r in range(-1, lines+1):
        for c in range(-1, cols+1):
            k = r % lines; mark = motif and 2 <= k < 6 and rows[k-2][c % 6] == 'X' or motif and k == 9 and c % 3 == 0; body += stitch((c+.5)*sw, r*sh+sh*.5, cream if mark else a)
    k = f'knit{abs(hash((a, b, cream))) % 10**6}'; N.DEFS[k] = f'<pattern id="{k}" width="{cols*sw}" height="{lines*sh}" patternUnits="userSpaceOnUse">{body}</pattern>'
    return f'<rect width="{S}" height="{S}" fill="url(#{k})"/>'
def N_dark(c, k=.84): return '#' + ''.join(f'{round(int(c[i:i+2], 16)*k):02x}' for i in (1, 3, 5))
def ribbed(wins, a='#fffaf4', b='#f3dccb', width=60):
    """Viền len gân nổi quanh ô ảnh."""
    ribs = ''
    for w in wins:
        for i, (x, y, t) in enumerate(along(w, 13)): dx, dy = math.cos(math.radians(t)), math.sin(math.radians(t)); ribs += f'<path d="M{x-dx*4:.1f} {y-dy*4:.1f}L{x+dx*(width/2-4):.1f} {y+dy*(width/2-4):.1f}" stroke="{a}" stroke-width="9.6" stroke-linecap="round"/>'
    return shadow(soft(''.join(line(w, b, width) for w in wins) + ribs, 5, '#a86a5a', .36, .6), 7, 9, '#5a2436', .36)
def mitten(a='#fff1e4', b='#f3cdb2'): return shadow(soft(P('M-30 40V-6C-34-60 34-62 36-10 50-28 72-16 62 6L38 40Z', rg(a, b)), 8, '#a86a5a', .4, .7, fuzz=3) + soft(R(-42, 32, 90, 32, 15, '#ffffff'), 6, '#a86a5a', .3, .8, fuzz=5) + T(2, -4, .42, M.heart()), 5, 6)
def mug(steam=True):
    """Cốc ca cao có kẹo dẻo, bốc khói nhẹ."""
    return shadow(L('M48-6C84-14 86 44 44 36', '#ffd3de', 15) + soft(P('M-52-30H52V26C52 56 30 62 0 62S-52 56-52 26Z', lg('#ffeaf0', '#f8b7c9')), 8, '#b04a78', .42, .8) + soft(E(0, -30, 52, 16, '#fff6f8'), 3, '#b04a78', .3, .7) + E(0, -29, 44, 11.5, '#8a5232') + ''.join(soft(T(x, y, 1, R(-13, -10, 26, 20, 7, '#fffaf6'), r), 3, '#a86a5a', .3, .7) for x, y, r in ((-20, -36, -14), (8, -40, 10), (28, -32, 24))) + T(0, 18, .56, M.heart('#ffffff', '#ffe3ea', '#d9a0b4')) + ''.join(blur(L(f'M{x} -62C{x-10} -78 {x+12} -88 {x} -108', '#ffffff', 6, .7), 3) for x in (-14, 14) if steam), 5, 7)
def beanie():
    """Mũ len có quả bông, rộng 460."""
    crown = 'M-196 70C-206-60-120-150 0-150S206-60 196 70Z'
    lines = ''.join(L(f'M{x} 80C{x*.98:.0f} 0 {x*.7:.0f}-90 {x*.12:.0f}-148', '#ffffff', 5, .4) + L(f'M{x+12} 80C{(x+12)*.98:.0f} 0 {(x+12)*.7:.0f}-90 {(x+12)*.12:.0f}-148', '#b04a68', 5, .22) for x in range(-190, 200, 27))
    band = ''.join(R(x, 40, 21, 76, 10, '#fffaf4') for x in range(-226, 214, 22))
    return shadow(soft(P(crown, lg('#f9b9c6', '#ea8da3')) + M.clip(crown, lines), 16, '#a03a5a', .46, .6) + soft(R(-226, 42, 446, 72, 30, '#f0d8c6') + band, 7, '#a86a5a', .4, .6) + T(0, -176, 1.9, M.pompom()), 9, 12, '#5a2436', .36)
def garland(x1, x2, y, sag, n, s=.8):
    """Dây quả bông."""
    pts = [(x1+(x2-x1)*i/(n-1), y+sag*4*(i/(n-1))*(1-i/(n-1))) for i in range(n)]; path = 'M' + 'L'.join(f'{x:.0f} {y_:.0f}' for x, y_ in pts); tones = [('#fff7f0', '#f3d6cf'), ('#ffd3da', '#e8839b'), ('#fff0c9', '#f0c67a')]
    return shadow(L(path, '#fffaf4', 5), 2, 2) + ''.join(T(x, y_+16, s, M.pompom(*tones[i % 3], seed=i+2)) for i, (x, y_) in enumerate(pts))
def lenam(kind):
    if kind == 1: wins = [blob(540, 606, [(0, 0, 398)], 1)]
    elif kind == 2: wins = [rrect(96, 118, 420, 844, 78), rrect(564, 118, 420, 844, 78)]
    else: wins = [rrect(98+c*460, 98+r*460, 424, 424, 76) for r in range(2) for c in range(2)]
    back = knit() + blur(R(-40, -40, 1160, 1160, 0, 'none', '#a03a5a', 90, .3), 40) + ribbed(wins); ball = lambda x, y, k, r=0: put(x, y, k, T(-10, -26, .74, M.needles(), 14) + M.yarn('#fff4ea', '#f0cdb8', '#b8826a'), r)
    snow = ''.join(T(x, y, k, shadow(N_flake(), 2, 2, '#8a3a5a', .35), r) for x, y, k, r in ((52, 540, .56, 10), (1030, 540, .56, -10), (540, 44, .5, 0), (1010, 60, .74, 8)))
    if kind == 1: front = put(540, 196, 1.0, beanie()) + put(132, 964, 1.16, mug()) + put(948, 962, 1.1, mitten(), 14) + put(860, 1016, .9, mitten('#ffe0e6', '#f2a0b2'), -22) + ''.join(T(x, y, k, shadow(N_flake(), 2, 2, '#8a3a5a', .35), r) for x, y, k, r in ((74, 292, .72, 8), (1004, 292, .72, -8), (168, 190, .42, -6), (912, 190, .42, 6), (52, 640, .5, 0), (1028, 640, .5, 12)))
    elif kind == 2: front = garland(20, 1060, 52, 44, 13, .74) + ball(540, 566, .98) + put(82, 1000, 1.0, mug(False)) + put(996, 996, .92, mitten(), 12) + put(930, 1030, .74, mitten('#ffe0e6', '#f2a0b2'), -20) + put(300, 1028, .5, M.star(), -8) + put(770, 1028, .5, M.star(), 10)
    else: front = garland(20, 1060, 34, 42, 13, .72) + ball(540, 566, 1.02) + put(84, 986, 1.0, mug(False)) + put(1000, 992, .92, mitten(), 12) + put(934, 1030, .74, mitten('#ffe0e6', '#f2a0b2'), -20) + ''.join(T(x, y, k, shadow(N_flake(), 2, 2, '#8a3a5a', .35), r) for x, y, k, r in ((44, 540, .56, 10), (1036, 540, .56, -10), (540, 1034, .56, 0)))
    return wins, back, inset(wins, '#4a1c30') + front
def N_flake(): return ''.join(f'<g transform="rotate({k*60})">{L("M0 0V-46M0-22l-12-12M0-22l12-12M0-36l-8-8M0-36l8-8", "#ffffff", 8)}</g>' for k in range(6))

# --- 8. Cổ tích: lâu đài trên mây, vầng trăng, thỏ ngủ
def castle(o=1):
    """Lâu đài màu kẹo, đứng ở gốc, cao 330."""
    wall = lambda x, w, h: soft(R(x-w/2, -h, w, h+20, 8, lg('#fff3fb', '#e3cdf6')), 6, '#7a5ab8', .34, .8); roof = lambda x, y, w, h, c: soft(P(f'M{x} {y-h}C{x+w*.12:.0f} {y-h*.5:.0f} {x+w*.3:.0f} {y-h*.2:.0f} {x+w/2+8} {y}Q{x} {y+14} {x-w/2-8} {y}C{x-w*.3:.0f} {y-h*.2:.0f} {x-w*.12:.0f} {y-h*.5:.0f} {x} {y-h}Z', lg(*c)), 6, '#7a3a78', .4, .7)
    pink, blue = ('#ffc4dc', '#f08db6'), ('#c9d4ff', '#93a5f0'); win = lambda x, y: P(f'M{x-8} {y+14}V{y}Q{x-8} {y-10} {x} {y-10}T{x+8} {y}V{y+14}Z', '#ffe9a8') ; flag = lambda x, y: L(f'M{x} {y}v-26', '#e8b85a', 3) + P(f'M{x} {y-26}q12-6 22 2q-10 4-22 12Z', '#ff9fc4')
    return f'<g opacity="{o}">' + shadow(wall(-120, 62, 130) + roof(-120, -130, 62, 92, blue) + wall(120, 62, 130) + roof(120, -130, 62, 92, blue) + wall(-58, 64, 176) + roof(-58, -176, 64, 104, pink) + wall(58, 64, 176) + roof(58, -176, 64, 104, pink) + wall(0, 84, 214) + roof(0, -214, 84, 124, blue) + wall(0, 190, 96) + soft(P('M-26 20V-34Q-26-60 0-60T26-34V20Z', lg('#d9b4f0', '#a884dc')), 4, '#5a3a98', .4, .6) + ''.join(win(x, y) for x, y in ((-120, -92), (120, -92), (-58, -132), (58, -132), (0, -164), (-66, -60), (66, -60))) + flag(0, -334) + flag(-58, -276) + flag(58, -276), 6, 10, '#6a4ab0', .3) + '</g>'
def cotich(kind):
    if kind == 1: wins = [cloudy(540, 566)]
    elif kind == 2: wins = [arch(86, 112, 428, 830, 60), arch(566, 112, 428, 830, 60)]
    else: wins = [arch(64+i*322, 210 if i != 1 else 122, 300, 726 if i != 1 else 814, 48) for i in range(3)]
    rng = random.Random(kind); back = bg('#8f93e8', '#ffc9dc', x2=.25) + blur(E(160, 200, 380, 260, '#b9a0f5', o=.7) + E(960, 620, 380, 300, '#ffb9d6', o=.7) + E(200, 900, 420, 260, '#ffdcc4', o=.75) + E(900, 80, 300, 200, '#7f8ae6', o=.7), 76)
    back += scatter(wins, 3+kind, 64, 36, lambda i: spark(12, '#fff7d6') if i % 4 == 0 else C(0, 0, 2.8, '#ffffff', o=.9), 50)
    if kind == 1: back += T(150, 1060, .96, castle(.96)) + T(930, 1060, .96, castle(.96))
    cloud = lambda x, y, k: put(x, y, k, M.cloud('#ffffff', '#e6dbff'))
    if kind == 1:
        trim = shadow(''.join(line(w, '#ffffff', 60) for w in wins), 8, 14, '#6a4ab0', .34) + soft(''.join(line(w, lg('#ffffff', '#e9dfff'), 52) for w in wins), 9, '#7a6ac0', .3, .9)
        arcs = ''.join(L(f'M{-r} 0A{r} {r} 0 0 1 {r} 0', c, 19).replace('stroke-linecap="round"', '') for r, c in zip((168, 150, 132, 114, 96), ('#ffb0c4', '#ffd3a8', '#fff0b8', '#c4efcb', '#bcd6ff')))
        back += T(842, 300, 1.12, shadow(arcs, 4, 8, '#6a4ab0', .25), 26); front = put(170, 170, .92, M.moon(), -10) + ''.join(L(f'M{x} {y}v{n}', '#fff6d6', 2.6) + put(x, y+n+20, k, M.star()) for x, y, n, k in ((124, 250, 34, .5), (180, 262, 62, .62), (232, 236, 30, .44))) + cloud(1000, 392, .92) + cloud(700, 1000, 1.24) + cloud(380, 1010, 1.3) + cloud(540, 1040, 1.4) + put(540, 962, .98, M.bunny()) + cloud(60, 1030, .9) + cloud(1024, 1030, .9) + put(980, 90, .7, M.star(), 10) + put(560, 60, .5, M.star(), -10)
    else:
        trim = shadow(''.join(line(w, '#fff9f2', 50) for w in wins), 6, 10, '#6a4ab0', .36) + ''.join(line(w, gilt(f'c{i}', *(lambda b: (b[0], b[1], b[0]+b[2], b[1]+b[3]))(box(w))), 12) for i, w in enumerate(wins)) + ''.join(line([(x, y) for x, y, _ in along(w, 9, 18)], '#f3cf8e', 2.6) for w in wins)
        base = ''.join(cloud(x, 1036+(i % 2)*16, 1.22+(i % 3)*.12) for i, x in enumerate(range(20, 1100, 132)))
        if kind == 3: front = put(150, 116, .84, M.moon(), -12) + ''.join(L(f'M{x} {y}v{n}', '#fff6d6', 2.6) + put(x, y+n+16, k, M.star()) for x, y, n, k in ((118, 188, 22, .4), (162, 194, 44, .5))) + base + put(540, 936, .92, castle()) .replace('scale(0.92)', 'scale(.62)') + put(232, 960, .82, M.bunny()) + put(930, 104, .8, M.star(), 12) + put(1014, 160, .46, M.star(), -8) + put(856, 72, .42, M.star(), -10) + put(872, 1000, .74, M.heart('#ffd3e6', '#f58fbd')) + put(540, 70, .74, M.heart('#ffd3e6', '#f58fbd'))
        else: front = put(540, 150, .92, M.moon(), -8) + ''.join(L(f'M{x} {y}v{n}', '#fff6d6', 2.6) + put(x, y+n+18, k, M.star()) for x, y, n, k in ((502, 226, 30, .44), (546, 236, 64, .58), (592, 214, 26, .4))) + base + put(540, 1010, .74, castle()).replace('scale(0.74)', 'scale(.74)') + put(210, 956, .9, M.bunny()) + cloud(860, 980, .96) + put(986, 80, .74, M.star(), 12) + put(94, 80, .74, M.star(), -12) + put(900, 942, .66, M.heart('#ffd3e6', '#f58fbd'), 8)
    return wins, back + trim, inset(wins, '#3a2468') + front

# --- 9. Đêm Noel: khăn kẻ, viền lông trắng, quả châu, cửa sổ tuyết
RED = ('#ff9aa2', '#e4485e', '#8c1530')
def plaid(base='#fff6ec', red='#f08f95', green='#93c7a9', size=216):
    """Khăn kẻ dạ: sọc đỏ, xanh thông và chỉ trắng."""
    bands = ((18, 62, red, .5), (36, 7, '#ffffff', .75), (55, 7, '#ffffff', .75), (126, 46, green, .5), (146, 6, '#ffffff', .75), (98, 4, red, .4), (198, 4, green, .4))
    return tile(size, R(0, 0, size, size, 0, base) + ''.join(R(p, 0, w, size, 0, c, o=o) for p, w, c, o in bands) + ''.join(R(0, p, size, w, 0, c, o=o) for p, w, c, o in bands) + ''.join(L(f'M{k} 0L{k+6} 6', '#ffffff', 1.4, .25) for k in range(0, size, 9)))
def furry(wins, width=54): return shadow(soft(''.join(line(w, '#ffffff', width) for w in wins), 9, '#8f7aa6', .34, .95, fuzz=13), 7, 9, '#5a1c30', .36)
def lights(pts, step=52, wire='#5f9a7e'):
    """Dây đèn nhỏ chạy theo các điểm, mỗi bóng có quầng sáng."""
    tones = ['#ffd76a', '#ff8f9c', '#9fe0b8', '#9fd0ff', '#ffb56a']; path = 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts); gone, goal, bulbs = 0, step/2, []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = math.dist((ax, ay), (bx, by))
        while n and goal <= gone+n: t = (goal-gone)/n; bulbs.append((ax+(bx-ax)*t, ay+(by-ay)*t)); goal += step
        gone += n
    return shadow(L(path, wire, 4.5), 2, 2) + ''.join(glow(round(x), round(y+13), 34, tones[i % 5], .75) + T(round(x), round(y), 1, soft(P('M-7 6C-12 20-6 30 0 32 6 30 12 20 7 6Z', rg('#ffffff', tones[i % 5], .4, .4, .9)), 3, '#8a4a3a', .3, .8) + R(-6, 0, 12, 9, 3, '#7fb594')) for i, (x, y) in enumerate(bulbs))
def hang(x1, x2, y, sag, n=40): return [(x1+(x2-x1)*t, y+sag*4*t*(1-t)) for t in (i/n for i in range(n+1))]
def boughs(spots, seed=1):
    """Nhiều cành thông xếp chồng: (x, y, cỡ, góc)."""
    return shadow(''.join(T(x, y, s, M.pine(seed=seed+i), r) for i, (x, y, s, r) in enumerate(spots)), 5, 6, '#173f36', .34)
def snowy(x1, x2, y, seed, low=20, high=44, step=.9):
    """Lớp tuyết xốp phủ trên một mép ngang."""
    rng = random.Random(seed); x, puffs = x1, ''
    while x < x2: r = rng.uniform(low, high); puffs += E(round(x), round(y+rng.uniform(-6, 6)), round(r*1.25), round(r*.72), '#ffffff'); x += r*step*1.5
    return shadow(soft(puffs + R(x1, y, x2-x1, low, low/2, '#ffffff'), 8, '#7a90b8', .32, .9), 4, 6, '#2a4a5a', .26)
def redbow(x, y, s, r=0, tail=True): return T(x, y, 1, (tails(s, RED[0], RED[1]) if tail else '') + T(0, 0, s, M.bow(*RED)), r)
def noelmem(kind):
    rng = random.Random(kind)
    if kind == 4:
        wins = [rrect(98+c*460, 98+r*460, 424, 424, 74) for r in range(2) for c in range(2)]; back = plaid() + furry(wins)
        front = lights(hang(-20, 545, 30, 44)) + lights(hang(535, 1100, 30, 44)) + boughs([(520, 566, .86, -64), (560, 566, .86, 64), (516, 548, .7, -112), (564, 548, .7, 112), (530, 540, .7, -28), (550, 540, .7, 28)], 3) + put(512, 616, .62, M.bell(), 16) + put(570, 618, .62, M.bell(), -14) + redbow(540, 540, .78)
        front += put(108, 966, .84, M.santa(), -6) + put(970, 976, .8, M.deer(), 6) + put(1012, 128, .74, M.ginger(), 12) + put(66, 142, .72, M.cane(), -16) + put(540, 1034, .82, M.holly()) + put(344, 1034, .5, M.bauble(), 0) + put(736, 1034, .5, M.bauble('#b9e6c9', '#4f9a78', '#1f5a48'), 0)
        return wins, back, inset(wins, '#5a1c30') + front
    if kind == 3:
        spots = [(254, 430, 206), (826, 430, 206), (540, 786, 206)]; wins = [circle(*q) for q in spots]; tones = [('#ffb3b8', '#e4566a'), ('#ffe6a0', '#f0b044'), ('#b6e6c8', '#55a684')]
        back = bg('#2f7a72', '#a9d9cf', x2=.3) + blur(E(200, 160, 360, 220, '#1f5f60', o=.6) + E(900, 700, 340, 300, '#7cc0b2', o=.6) + E(200, 900, 380, 240, '#d6f0e6', o=.7), 70)
        back += ''.join(blur(C(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(3, 11), '#ffffff', o=round(rng.uniform(.45, .95), 2)), 1.6) for _ in range(120)) + ''.join(blur(C(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(20, 46), '#fff6d8', o=.16), 4) for _ in range(16))
        rims = ''.join(L(f'M{x} -20V{y-r-60}', '#ffe9b0', 5) + shadow(soft(line(w, lg(*t, 1, 1), 40), 7, '#5a1c30', .42, .8), 7, 10, '#10403c', .4) + line([(px, py) for px, py, _ in along(w, 9, -13)], '#ffffff', 4, 'opacity=".75"') + shadow(soft(R(x-34, y-r-62, 68, 44, 12, lg('#fff3c4', '#f0b24a')), 5, '#b0681a', .45, .8) + ''.join(L(f'M{x-22+k*11} {y-r-54}v28', '#c98a3a', 2.4, .5) for k in range(5)), 3, 4, '#10403c', .3) for (x, y, r), w, t in zip(spots, wins, tones))
        shine_ = ''.join(blur(f'<path d="M{x+(r-34)*math.cos(math.radians(198)):.1f} {y+(r-34)*math.sin(math.radians(198)):.1f}A{r-34} {r-34} 0 0 1 {x+(r-34)*math.cos(math.radians(244)):.1f} {y+(r-34)*math.sin(math.radians(244)):.1f}" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity=".62"/>' + C(round(x+(r-34)*math.cos(math.radians(258))), round(y+(r-34)*math.sin(math.radians(258))), 7, '#fff', o=.62), 1.2) for x, y, r in spots)
        top = boughs([(x, -14+(k % 2)*8, .92+(k % 3)*.1, 180+a) for k, (x, a) in enumerate(((20, -34), (96, 18), (170, -16), (250, 26), (332, -22), (410, 14), (486, -12), (560, 16), (640, -20), (716, 18), (796, -24), (876, 16), (950, -16), (1024, 24), (1070, -8)))], 5) + lights([(x, 58+16*math.sin(x/92)) for x in range(-10, 1100, 12)], 66)
        front = shine_ + top + ''.join(redbow(x, y-r-24, .4, 0, False) for x, y, r in spots) + snowy(-30, 1110, 1046, 4, 26, 52) + put(126, 948, .92, M.santa(), -6) + put(954, 954, .88, M.deer(), 6) + snowy(-30, 1110, 1080, 8, 24, 44) + put(300, 1026, .46, M.bauble(), 0) + put(790, 1028, .46, M.bauble('#ffe9a8', '#f0ae3e', '#b0681a'), 0)
        return wins, back + rims, inset(wins, '#1c2f3a') + front
    wins = [arch(140, 168, 800, 770, 40, 320)]; w = wins[0]
    back = bg('#c9e4d3', '#8fc2aa', x2=.4) + scatter(wins, 6, 40, 92, lambda i: T(0, 0, .34, N_flake(), 0).replace('stroke-width="8"', 'stroke-width="9"') if i % 2 else C(0, 0, 5, '#ffffff', o=.85), 70)
    wood = shadow(soft(line(w, lg('#f2cda6', '#cf9a6c', 1, 1), 62), 9, '#7c4326', .42, .7, grain=.12), 9, 12, '#23493c', .36) + line([(x, y) for x, y, _ in along(w, 9, 15)], '#fff1de', 4, 'opacity=".7"') + line([(x, y) for x, y, _ in along(w, 9, -16)], '#a86a42', 3, 'opacity=".35"')
    crest = [(540-440*math.cos(math.radians(a)), 488-356*math.sin(math.radians(a)), a) for a in range(0, 181, 5)]
    garland_ = boughs([(x, y, .66+(k*7 % 5)*.035, a-90+(66 if k % 2 else -66)+(k*11 % 7-3)*3) for k, (x, y, a) in enumerate(crest)] + [(x, y, .6, a-90+(k*13 % 9-4)*5) for k, (x, y, a) in enumerate(crest[1::2])], 7) + lights([(540-438*math.cos(math.radians(a)), 492-352*math.sin(math.radians(a))) for a in range(0, 181, 3)], 74)
    dots = ''.join(put(x, y+4, .46, M.bauble(*t), 0) for (x, y, a), t in zip(crest[3::7], [(), ('#ffe9a8', '#f0ae3e', '#b0681a'), (), ('#ffe9a8', '#f0ae3e', '#b0681a'), ()]))
    front = garland_ + dots + put(508, 210, .6, M.bell(), 14) + put(572, 212, .6, M.bell(), -12) + redbow(540, 140, .86) + snowy(84, 996, 962, 5, 26, 46) + put(142, 918, .96, M.santa(), -6) + put(934, 928, .9, M.deer(), 6) + snowy(-30, 1110, 1066, 9, 30, 58) + put(420, 1010, .7, M.ginger(), -10) + put(650, 1010, .7, M.cane(), 16) + put(540, 1034, .7, M.holly())
    return wins, back + wood, inset(wins, '#3a2418') + front

# --- 10. Tết hoa đào: giấy hồng, đèn lồng, hoa mai, dê con
def barrel(cx, cy, w, h, neck=.58):
    """Ô hình đèn lồng: hai bên phình, trên dưới phẳng, góc bo mềm."""
    side = [(w/2*(neck+(1-neck)*math.sin(math.pi*t)**.62), -h/2+h*t) for t in (i/160 for i in range(161))]; n = w/2*neck; flat = [(n*(1-2*i/60), h/2) for i in range(1, 60)]
    ring = side + flat + [(-x, y) for x, y in side[::-1]] + [(-x, -y) for x, y in flat]; return [(cx+x, cy+y) for x, y in smooth(ring, 60)]
def scallop(cx, cy, far=222, r=230, ease=12): return blob(cx, cy, [(far*math.sin(math.radians(i*72)), -far*math.cos(math.radians(i*72)), r) for i in range(5)] + [(0, 0, 260)], ease)
def omen(x, y, s, r=0):
    """Mây lành nét vàng mảnh."""
    return T(x, y, s, L('M-70 20H64C92 20 92-16 64-16 60-44 22-46 14-22 4-38-24-34-24-12-24 2-8 6-2-4M-70 20C-92 20-92-10-68-10', '#f0bd62', 5, .5), r)
def tetmem(kind):
    if kind == 4: wins = [rrect(98+c*460, 98+r*460, 424, 424, 66) for r in range(2) for c in range(2)]
    elif kind == 2: wins = [barrel(282, 548, 436, 640), barrel(798, 548, 436, 640)]
    else: wins = [scallop(540, 568)]
    fall = lambda i: T(0, 0, .34, M.blossom()) if i % 3 == 0 else (P('M-10 0C-5-9 6-8 10-2 8 0 8 1 10 3 6 9-5 8-10 0Z', '#ffb0c6', o=.95) if i % 3 == 1 else C(0, 0, 4, '#ffd98a', o=.95))
    gold = lambda wide, grow: ''.join(line([(x, y) for x, y, _ in along(w, 7, grow)], gilt(f't{i}{grow}', *(lambda b: (b[0], b[1], b[0]+b[2], b[1]+b[3]))(box(w))), wide) for i, w in enumerate(wins))
    cluster = lambda x, y, s: T(x, y, s, shadow(''.join(T(a, b, .5, M.leaf(), r) for a, b, r in ((-60, 6, 170), (58, 4, 8), (-34, 40, 130), (36, 42, 50))) + T(-34, 6, .82, M.blossom(*M.APRICOT), 12) + T(36, 10, .8, M.blossom(*M.APRICOT), 40) + T(0, 34, .62, M.blossom(), 20) + T(0, -10, 1.12, M.blossom()), 5, 6))
    if kind == 4:
        back = wash(4, ['#ffc9d6', '#ffe0bf', '#ffd0c6', '#fff0c8', '#ffd6e4'], ('#fff8f0', '#ffeae6')) + omen(150, 40, .8) + omen(1000, 560, .7) + omen(40, 560, .6) + omen(760, 1050, .8) + scatter(wins, 7, 26, 88, fall, 40, turn=180)
        trim = shadow(soft(''.join(line(w, lg('#ffaca2', '#ec6470'), 44) for w in wins), 6, '#8c1530', .4, .7), 6, 9, '#8a2a3a', .32) + gold(6, 11) + gold(3, -14)
        front = T(-22, 118, .98, M.twig(1), -10) + T(1128, 1016, .8, f'<g transform="scale(-1 1)">{M.twig(1)}</g>', 6) + put(1002, 128, .98, M.lantern()) + put(906, 92, .7, M.lantern()) + redbow(540, 552, .66) + cluster(540, 540, .8) + put(116, 966, .86, M.goat(), -6) + put(276, 1034, .54, M.ingot(), -6) + put(560, 1036, .52, M.envelope(), -10) + put(610, 1040, .52, M.envelope(), 8)
    elif kind == 2:
        back = bg('#f0706e', '#ffd3a0', x2=.2) + blur(E(180, 180, 420, 280, '#e2525e', o=.6) + E(940, 520, 360, 340, '#ff9f8a', o=.6) + E(300, 960, 460, 260, '#ffe6b8', o=.75), 76) + ''.join(blur(C(random.Random(i).uniform(0, S), random.Random(i+50).uniform(0, S), random.Random(i+90).uniform(10, 40), '#fff0c0', o=.22), 3) for i in range(34)) + omen(540, 60, .9).replace('#f0bd62', '#ffe6a8') + omen(90, 960, .8).replace('#f0bd62', '#ffffff') + omen(1000, 940, .8).replace('#f0bd62', '#ffffff') + scatter(wins, 9, 22, 92, fall, 48, turn=180)
        gild = lg('#fff3c4', '#f0b24a'); cap = lambda x, y, up: shadow(soft(R(x-132, y-17, 264, 34, 15, gild) + R(x-92, y-(38 if up else -4), 184, 34, 14, gild), 6, '#b0681a', .45, .8), 5, 7, '#7a1c2a', .34)
        trim = ''.join(L(f'M{x} -20V200', '#ffe6a8', 7) for x in (282, 798)) + shadow(soft(''.join(line(w, lg('#ffb0a2', '#e8505a'), 52) for w in wins), 7, '#8c1530', .42, .7), 9, 12, '#7a1c2a', .4) + gold(5, 13) + gold(4, -17)
        front = ''.join(cap(x, 216, True) + cap(x, 880, False) + T(x, 912, 1.5, shadow(M.tassel(), 4, 5, '#7a1c2a', .3)) for x in (282, 798)) + T(-30, 96, .92, M.twig(1), -4) + T(1110, 92, .92, f'<g transform="scale(-1 1)">{M.twig(1)}</g>', 4) + put(540, 944, .98, M.goat()) + put(410, 1028, .62, M.ingot(), -8) + put(664, 1026, .6, M.envelope(), 12) + put(62, 1010, .74, M.blossom(*M.APRICOT), 10) + put(130, 1040, .5, M.blossom(), 30) + put(1016, 1012, .74, M.blossom(), 10) + put(950, 1042, .5, M.blossom(*M.APRICOT), 30)
    else:
        back = satin('#ffb8ae', '#f07a7c', '#d9505e') + scatter(wins, 5, 26, 96, fall, 64, turn=180)
        trim = shadow(soft(''.join(line(w, lg('#fff3bd', '#ffcf5e'), 66) for w in wins), 10, '#b0681a', .42, .85), 9, 13, '#7a1c2a', .4) + gold(5, 17) + gold(5, -19)
        front = T(-24, 150, .9, M.twig(1), -24) + put(1000, 120, 1.02, M.lantern()) + put(894, 88, .72, M.lantern()) + T(1104, 930, .8, f'<g transform="scale(-1 1)">{M.twig(2, M.APRICOT)}</g>', 26) + put(142, 936, 1.06, M.goat(), -6) + put(290, 1030, .62, M.ingot(), -6) + put(880, 1010, .7, M.envelope(), -12) + put(944, 1008, .7, M.envelope(), 8) + put(790, 1040, .56, M.ingot(), 6) + cluster(540, 1016, .84)
    return wins, back + trim, inset(wins, '#5a1420') + front

THEMES = {'nohong': (nohong, (4, 3, 1)), 'vuonhoa': (vuonhoa, (4, 2, 1)), 'gaubong': (gaubong, (4, 2, 1)), 'bongbong': (bongbong, (4, 3, 2)), 'nhatky': (nhatky, (4, 3, 6)), 'nammoi': (nammoi, (4, 3, 1)), 'lenam': (lenam, (4, 2, 1)), 'cotich': (cotich, (3, 2, 1)), 'noelmem': (noelmem, (4, 3, 1)), 'tetmem': (tetmem, (4, 2, 1))}

async def main(names, look=None):
    out = ROOT / 'www/booth'
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': S, 'height': S})
        for name, (make, kinds) in THEMES.items():
            if names and name not in names: continue
            for kind in kinds:
                N.reset(); svg = frame(*make(kind)); await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{svg}')
                im = Image.open(io.BytesIO(await page.screenshot(omit_background=True))).convert('RGBA'); path = out / f'{name}-{kind}.webp'; im.save(path, quality=84, method=6, alpha_quality=100); print(path.name, path.stat().st_size//1024, 'KB')
        await b.close()
    if look:
        photo = Image.open(ROOT / 'www/mini/mau.jpg').convert('RGB').resize((S, S)); tiles = [Image.open(out / f'{n}-{k}.webp').convert('RGBA') for n, (_, ks) in THEMES.items() if not names or n in names for k in ks]; w = 700; cols = min(3, len(tiles)); sheet = Image.new('RGB', (cols*(w+12)-12, math.ceil(len(tiles)/cols)*(w+12)-12), '#444')
        for i, im in enumerate(tiles): page_ = photo.copy(); page_.paste(im, (0, 0), im); sheet.paste(page_.resize((w, w), Image.LANCZOS), (i % cols*(w+12), i//cols*(w+12)))
        sheet.save(look, quality=90)
if __name__ == '__main__':
    args = sys.argv[1:]; look = args[args.index('--xem')+1] if '--xem' in args else None
    asyncio.run(main([a for a in args if a in THEMES], look))
