"""Vẽ mọi mẫu PhotoBooth có sẵn (www/booth/*.webp): viền mỏng, ảnh là chính, trang trí mềm nằm ở mép và góc.
   Mẫu nào cũng phải để thấy ít nhất 78% ảnh (Nhật ký 75%), và chừa giữa cạnh dưới cho caption; tests/mau.py kiểm tra việc này.
   Cần playwright và pillow:  python3 tools/khungmem.py [chủ đề hoặc mẫu…]      Xem thử có ảnh bên trong: thêm --xem tệp.jpg
   Vẽ xong thì chạy python3 tools/nho.py để làm lại tấm ảnh nhỏ."""
import asyncio, io, math, random, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M, mem2 as K
from nhan_dan import T, P, L, E, C, R, rg, lg, mirror
from mem import soft, blur, shadow

ROOT = Path(__file__).resolve().parent.parent
S = 1080

# --- hình học: mỗi ô ảnh là một danh sách điểm khép kín, đi theo chiều kim đồng hồ
def rrect(x, y, w, h, r):
    """r: một số, hoặc bốn bán kính (trên trái, trên phải, dưới phải, dưới trái)."""
    a, b, c, d = (r,)*4 if isinstance(r, (int, float)) else r; pts = []
    for cx, cy, q, start in ((x+w-b, y+b, b, -90), (x+w-c, y+h-c, c, 0), (x+d, y+h-d, d, 90), (x+a, y+a, a, 180)):
        pts += [(cx+q*math.cos(math.radians(start+k*3)), cy+q*math.sin(math.radians(start+k*3))) for k in range(31)]
    return pts
def spin(pts, a, about=None):
    cx, cy = about or (sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts)); c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    return [(cx+(x-cx)*c-(y-cy)*s, cy+(x-cx)*s+(y-cy)*c) for x, y in pts]
def d(pts): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'
def box(pts): xs, ys = [p[0] for p in pts], [p[1] for p in pts]; return min(xs), min(ys), max(xs)-min(xs), max(ys)-min(ys)
def smooth(pts, times):
    for _ in range(times): pts = [((pts[k-1][0]+2*q[0]+pts[(k+1) % len(pts)][0])/4, (pts[k-1][1]+2*q[1]+pts[(k+1) % len(pts)][1])/4) for k, q in enumerate(pts)]
    return pts
def along(pts, step, grow=0):
    """Các điểm cách đều trên viền: (x, y, hướng ra ngoài theo độ)."""
    ring = pts + pts[:1]; seg = [math.dist(a, b) for a, b in zip(ring, ring[1:])]; n = max(6, round(sum(seg)/step)); gap = sum(seg)/n; out, gone, goal = [], 0, 0
    for (a, b), length in zip(zip(ring, ring[1:]), seg):
        while length and goal <= gone+length+1e-6 and len(out) < n:
            t = (goal-gone)/length; nx, ny = (b[1]-a[1])/length, -(b[0]-a[0])/length; out.append((a[0]+(b[0]-a[0])*t+nx*grow, a[1]+(b[1]-a[1])*t+ny*grow, math.degrees(math.atan2(ny, nx)))); goal += gap
        gone += length
    return out
# --- chia ô: viền ngoài mỏng, khe hẹp; góc ô nằm ở góc ảnh thì bo lớn cho khớp góc bo của Locket
RIM, GAP, OUT, IN = 24, 16, 128, 30
LAY = {'1': [(0, 0, 1, 1)], '2': [(0, 0, .5, 1), (.5, 0, 1, 1)], '2n': [(0, 0, 1, .5), (0, .5, 1, 1)], '3': [(0, 0, .6, 1), (.6, 0, 1, .5), (.6, .5, 1, 1)], '3d': [(i/3, 0, (i+1)/3, 1) for i in range(3)], '4': [(x, y, x+.5, y+.5) for y in (0, .5) for x in (0, .5)]}
def cells(name, rim=RIM, gap=GAP, out=OUT, inner=IN):
    wins, side = [], S-2*rim
    for x0, y0, x1, y1 in LAY[name]:
        ax, ay, bx, by = rim+x0*side+gap/2*(x0 > 0), rim+y0*side+gap/2*(y0 > 0), rim+x1*side-gap/2*(x1 < 1), rim+y1*side-gap/2*(y1 < 1)
        wins.append(rrect(ax, ay, bx-ax, by-ay, tuple(out if corner else inner for corner in (x0 == 0 and y0 == 0, x1 == 1 and y0 == 0, x1 == 1 and y1 == 1, x0 == 0 and y1 == 1))))
    return wins

# --- đồ nghề dùng chung
def glow(x, y, r, color, o=.8): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{halo(color)}" opacity="{o}"/>'
def halo(color):
    k = f'h{color[1:]}'; N.DEFS[k] = f'<radialGradient id="{k}"><stop offset="0" stop-color="{color}"/><stop offset=".45" stop-color="{color}" stop-opacity=".5"/><stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>'
    return f'url(#{k})'
def bg(*c, x2=0, y2=1): return f'<rect width="{S}" height="{S}" fill="{lg(*c, x2, y2)}"/>'
def tile(size, body, rot=0, o=1):
    k = f'p{abs(hash(body)) % 10**9}'; N.DEFS[k] = f'<pattern id="{k}" width="{size}" height="{size}" patternUnits="userSpaceOnUse" patternTransform="rotate({rot})">{body}</pattern>'
    return f'<rect width="{S}" height="{S}" fill="url(#{k})" opacity="{o}"/>'
def spark(r=16, c='#ffffff'): return P(f'M0 {-r}Q{r*.1:.1f} {-r*.1:.1f} {r} 0Q{r*.1:.1f} {r*.1:.1f} 0 {r}Q{-r*.1:.1f} {r*.1:.1f} {-r} 0Q{-r*.1:.1f} {-r*.1:.1f} 0 {-r}Z', c)
def gilt(k, x1, y1, x2, y2):
    N.DEFS[k] = f'<linearGradient id="{k}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in ((0, '#f3c36c'), (.2, '#fff6d4'), (.42, '#e9b155'), (.6, '#fff1c2'), (.8, '#efbb60'), (1, '#fff7da'))) + '</linearGradient>'
    return f'url(#{k})'
def rim(wins, color, width, grow, o=1, dash=''): return ''.join(f'<path d="{d([(x, y) for x, y, _ in along(w, 7, grow)])}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round" opacity="{o}"' + (f' stroke-dasharray="{dash}"' if dash else '') + '/>' for w in wins)
def golden(wins, width=4, grow=5, key='v'): return ''.join(rim([w], gilt(f'{key}{i}', *(lambda b: (b[0], b[1], b[0]+b[2], b[1]+b[3]))(box(w))), width, grow) for i, w in enumerate(wins))
def frame(wins, back, front, deep='#7a3355', puff=5, drop=.34):
    """back bị khoét các ô ảnh và phồng nhẹ như viền nhồi bông; front nằm trên cả ảnh."""
    holes = ''.join(f'<path d="{d(w)}" fill="#000"/>' for w in wins); body = f'<g mask="url(#lo)">{back}</g>'
    if puff: body = soft(body, puff, deep, .3, .62)
    body = shadow(body, 3, 6, deep, drop) + front
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}"><defs>{"".join(N.DEFS.values())}<mask id="lo" maskUnits="userSpaceOnUse" x="0" y="0" width="{S}" height="{S}"><rect width="{S}" height="{S}" fill="#fff"/>{holes}</mask></defs>{body}</svg>'
def put(x, y, s, body, r=0): return T(x, y, s, body, r)
def flip(x, y, s, body, r=0): return f'<g transform="translate({x} {y}) rotate({r}) scale({-s} {s})">{body}</g>'
def twinkles(spots, c='#ffffff'):
    """Ánh lấp lánh nhỏ trên ảnh: (x, y, cỡ)."""
    return ''.join(glow(x, y, r*1.7, c, .5) + T(x, y, 1, spark(r, c)) for x, y, r in spots)
def drift(seed, count, make, wins=None, low=.7, high=1.2, keep=170, turn=180):
    """Rải vài vật nhỏ quanh mép ảnh, tránh vùng giữa nơi thường có mặt người."""
    rng, spots, out = random.Random(seed), [], ''
    for _ in range(count*200):
        if len(spots) >= count: break
        x, y = rng.uniform(30, S-30), rng.uniform(30, S-30)
        if min(x, y, S-x, S-y) < keep and all(math.dist((x, y), q) > 120 for q in spots) and not (y > 850 and 250 < x < 830): spots.append((x, y)); out += T(x, y, round(rng.uniform(low, high), 2), make(len(spots)), rng.uniform(-turn, turn))
    return out
ROSES = [('#ffe6ee', '#ffb3c9', '#ef7ba1'), ('#fff1df', '#ffd3b0', '#e8976a'), ('#f1e6ff', '#cdb4f5', '#8f6bd6'), ('#fffaf0', '#fbe3c6', '#e0b27c')]
PARTY = [('#fff6dc', '#f0c273', '#a8701c'), ('#ffffff', '#ece3f3', '#8a78a8'), ('#ffe3ec', '#f7a6c2', '#b04a78'), ('#efe4ff', '#bfa4f0', '#6a4ab0'), ('#fffaf0', '#f6dfb8', '#b08a4a')]
RED = ('#ff9aa2', '#e4485e', '#8c1530')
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
def wash(seed, tones, base=('#fffdf8', '#fff4ee'), n=11, o=.5):
    """Loang màu nước trên giấy kem."""
    rng = random.Random(seed); return bg(*base) + blur(''.join(E(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(120, 260), rng.uniform(90, 200), tones[i % len(tones)], o=o, r=rng.uniform(0, 180)) for i in range(n)), 46)
def fly(x, y, s, r=0, a='#d9c6ff', b='#ff9fc6'):
    return T(x, y, s, shadow(M.wing(a, b) + f'<g transform="scale(-1 1)">{M.wing(a, b)}</g>' + L('M0-12V24', '#7a5a78', 5) + L('M0-12Q-4-30-15-35M0-12Q4-30 15-35', '#7a5a78', 2.2), 5, 6), r)
def bloom(i, r=46): return M.rose(*ROSES[i % 4], r=r)
def soap(x, y, r, o=1):
    """Bong bóng trong suốt. Viền có kẽ hở mờ dưới nửa để không cắt rời ô ảnh."""
    k = 'soap'; N.DEFS[k] = '<radialGradient id="soap"><stop offset="0" stop-color="#fff" stop-opacity=".04"/><stop offset=".6" stop-color="#d6ecff" stop-opacity=".18"/><stop offset=".84" stop-color="#cdbeff" stop-opacity=".32"/><stop offset=".95" stop-color="#ffbee0" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity=".46"/></radialGradient>'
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
def doodle(kind, x, y, s, c, r=0):
    """Nét vẽ tay bằng bút màu."""
    shape = {'tim': 'M0 22C-34 0-28-24-13-24-5-24-1-17 0-11 2-18 7-25 15-24 30-22 32 2 0 22Z', 'sao': 'M0-26L8-8 27-7 12 5 18 24 0 13-17 25-12 5-27-6-8-8Z', 'xoan': 'M-40 6C-32-16-16-16-12 2-8 18 6 18 10 0 14-16 28-16 34 4', 'cong': 'M-30 0H30M0-30V30', 'hoa': 'M0-8C-10-30 14-30 6-8 28-22 34 0 9 1 30 14 14 32 3 10 2 34-20 26-7 7-30 14-32-10-9-2-26-20-10-32 0-8Z', 'ten': 'M-44 14C-24-14 8-20 40-4M40-4L22-16M40-4L24 10'}[kind]
    return T(x, y, s, L(shape, c, 5.5, .9), r)
def clipper(x, y, r, c='#f59ab4'): return T(x, y, 1, shadow(L('M-10 34V-30C-10-52 22-52 22-30V40C22 62-26 62-26 38V-22', c, 6.5) + L('M-12 32V-28', '#ffffff', 2, .7), 3, 3), r)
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
def bunting(spots, seed, low=.62, high=1.1):
    """Vòm bóng bay: bóng to nhỏ chen sát nhau dọc theo các điểm, bóng bé chèn vào kẽ ngoài mép bóng to."""
    rng = random.Random(seed); far, big, near = '', '', ''; tones = [0, 3, 1, 2, 0, 1, 3, 4]; last = len(spots)-1
    for i, (x, y) in enumerate(spots):
        (ax, ay), (bx, by) = spots[max(0, i-1)], spots[min(last, i+1)]; t = math.atan2(by-ay, bx-ax); nx, ny = -math.sin(t), math.cos(t); k = rng.uniform(low+.2, high) if i % 2 else rng.uniform(low, low+.2)
        for side in (-1, 1): far += T(x+nx*side*k*50+rng.uniform(-8, 8), y+ny*side*k*50+rng.uniform(-8, 8), 1, balloon(*PARTY[tones[(i*3+seed+side) % 8]], s=round(k*rng.uniform(.62, .78), 2), r=math.degrees(t)+90*side+90+rng.uniform(-24, 24)))
        big += T(x, y, 1, balloon(*PARTY[tones[(i*2+seed) % 8]], s=round(k, 2), r=rng.uniform(-34, 34)))
        if i < last: mx, my, side = (x+spots[i+1][0])/2, (y+spots[i+1][1])/2, 1 if i % 2 else -1; near += T(mx+nx*side*24, my+ny*side*24, round(rng.uniform(.27, .36), 2), balloon(*PARTY[tones[(i*5+seed+2) % 8]], r=rng.uniform(-50, 50)))
    return shadow(far, 5, 7, '#1a0f3a', .36) + shadow(big, 6, 8, '#1a0f3a', .4) + shadow(near, 4, 5, '#1a0f3a', .36)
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
def mitten(a='#fff1e4', b='#f3cdb2'): return shadow(soft(P('M-30 40V-6C-34-60 34-62 36-10 50-28 72-16 62 6L38 40Z', rg(a, b)), 8, '#a86a5a', .4, .7, fuzz=3) + soft(R(-42, 32, 90, 32, 15, '#ffffff'), 6, '#a86a5a', .3, .8, fuzz=5) + T(2, -4, .42, M.heart()), 5, 6)
def mug(steam=True):
    """Cốc ca cao có kẹo dẻo, bốc khói nhẹ."""
    return shadow(L('M48-6C84-14 86 44 44 36', '#ffd3de', 15) + soft(P('M-52-30H52V26C52 56 30 62 0 62S-52 56-52 26Z', lg('#ffeaf0', '#f8b7c9')), 8, '#b04a78', .42, .8) + soft(E(0, -30, 52, 16, '#fff6f8'), 3, '#b04a78', .3, .7) + E(0, -29, 44, 11.5, '#8a5232') + ''.join(soft(T(x, y, 1, R(-13, -10, 26, 20, 7, '#fffaf6'), r), 3, '#a86a5a', .3, .7) for x, y, r in ((-20, -36, -14), (8, -40, 10), (28, -32, 24))) + T(0, 18, .56, M.heart('#ffffff', '#ffe3ea', '#d9a0b4')) + ''.join(blur(L(f'M{x} -62C{x-10} -78 {x+12} -88 {x} -108', '#ffffff', 6, .7), 3) for x in (-14, 14) if steam), 5, 7)
def garland(x1, x2, y, sag, n, s=.8):
    """Dây quả bông."""
    pts = [(x1+(x2-x1)*i/(n-1), y+sag*4*(i/(n-1))*(1-i/(n-1))) for i in range(n)]; path = 'M' + 'L'.join(f'{x:.0f} {y_:.0f}' for x, y_ in pts); tones = [('#fff7f0', '#f3d6cf'), ('#ffd3da', '#e8839b'), ('#fff0c9', '#f0c67a')]
    return shadow(L(path, '#fffaf4', 5, 1, '9 9'), 2, 2) + ''.join(T(x, y_+16, s, M.pompom(*tones[i % 3], seed=i+2)) for i, (x, y_) in enumerate(pts))
def N_flake(): return ''.join(f'<g transform="rotate({k*60})">{L("M0 0V-46M0-22l-12-12M0-22l12-12M0-36l-8-8M0-36l8-8", "#ffffff", 8)}</g>' for k in range(6))
def castle(o=1):
    """Lâu đài màu kẹo, đứng ở gốc, cao 330."""
    wall = lambda x, w, h: soft(R(x-w/2, -h, w, h+20, 8, lg('#fff3fb', '#e3cdf6')), 6, '#7a5ab8', .34, .8); roof = lambda x, y, w, h, c: soft(P(f'M{x} {y-h}C{x+w*.12:.0f} {y-h*.5:.0f} {x+w*.3:.0f} {y-h*.2:.0f} {x+w/2+8} {y}Q{x} {y+14} {x-w/2-8} {y}C{x-w*.3:.0f} {y-h*.2:.0f} {x-w*.12:.0f} {y-h*.5:.0f} {x} {y-h}Z', lg(*c)), 6, '#7a3a78', .4, .7)
    pink, blue = ('#ffc4dc', '#f08db6'), ('#c9d4ff', '#93a5f0'); win = lambda x, y: P(f'M{x-8} {y+14}V{y}Q{x-8} {y-10} {x} {y-10}T{x+8} {y}V{y+14}Z', '#ffe9a8') ; flag = lambda x, y: L(f'M{x} {y}v-26', '#e8b85a', 3) + P(f'M{x} {y-26}q12-6 22 2q-10 4-22 12Z', '#ff9fc4')
    return f'<g opacity="{o}">' + shadow(wall(-120, 62, 130) + roof(-120, -130, 62, 92, blue) + wall(120, 62, 130) + roof(120, -130, 62, 92, blue) + wall(-58, 64, 176) + roof(-58, -176, 64, 104, pink) + wall(58, 64, 176) + roof(58, -176, 64, 104, pink) + wall(0, 84, 214) + roof(0, -214, 84, 124, blue) + wall(0, 190, 96) + soft(P('M-26 20V-34Q-26-60 0-60T26-34V20Z', lg('#d9b4f0', '#a884dc')), 4, '#5a3a98', .4, .6) + ''.join(win(x, y) for x, y in ((-120, -92), (120, -92), (-58, -132), (58, -132), (0, -164), (-66, -60), (66, -60))) + flag(0, -334) + flag(-58, -276) + flag(58, -276), 6, 10, '#6a4ab0', .3) + '</g>'
def lights(pts, step=52, wire='#5f9a7e'):
    """Dây đèn nhỏ chạy theo các điểm, mỗi bóng có quầng sáng."""
    tones = ['#ffd76a', '#ff8f9c', '#9fe0b8', '#9fd0ff', '#ffb56a']; path = 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts); gone, goal, bulbs = 0, step/2, []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = math.dist((ax, ay), (bx, by))
        while n and goal <= gone+n: t = (goal-gone)/n; bulbs.append((ax+(bx-ax)*t, ay+(by-ay)*t)); goal += step
        gone += n
    return shadow(L(path, wire, 4.5, 1, '9 9'), 2, 2) + ''.join(glow(round(x), round(y+13), 34, tones[i % 5], .75) + T(round(x), round(y), 1, soft(P('M-7 6C-12 20-6 30 0 32 6 30 12 20 7 6Z', rg('#ffffff', tones[i % 5], .4, .4, .9)), 3, '#8a4a3a', .3, .8) + R(-6, 0, 12, 9, 3, '#7fb594')) for i, (x, y) in enumerate(bulbs))
def hang(x1, x2, y, sag, n=40): return [(x1+(x2-x1)*t, y+sag*4*t*(1-t)) for t in (i/n for i in range(n+1))]
def snowy(x1, x2, y, seed, low=20, high=44, step=.9):
    """Lớp tuyết xốp phủ trên một mép ngang."""
    rng = random.Random(seed); x, puffs = x1, ''
    while x < x2: r = rng.uniform(low, high); puffs += E(round(x), round(y+rng.uniform(-6, 6)), round(r*1.25), round(r*.72), '#ffffff'); x += r*step*1.5
    return shadow(soft(puffs + R(x1, y, x2-x1, low, low/2, '#ffffff'), 8, '#7a90b8', .32, .9), 4, 6, '#2a4a5a', .26)
# --- cụm trang trí dùng lại
def lacing(wins, r=8.6, step=16.5, paper='#fffafc', hole='#f2aac2', deep='#7a3355'):
    """Ren trắng mảnh ở mép trong, lấn lên ảnh vài điểm."""
    return shadow(''.join(C(round(x, 1), round(y, 1), r, paper) for w in wins for x, y, _ in along(w, step, 2)) + rim(wins, paper, 6, 5), 2, 3, deep, .3) + ''.join(C(round(x, 1), round(y, 1), 2.3, hole) for w in wins for x, y, _ in along(w, step, -1.4))
def ribbon(x, y, s, r=0, tail=True, tone=('#ffd3e0', '#f38bb0', '#c9557f')): return T(x, y, 1, (tails(s, tone[0], tone[1]) if tail else '') + T(0, 0, s, M.bow(*tone)), r)
def posy(x, y, s, way=1, tones=(0, 1, 2), seed=3):
    """Chùm ba bông hồng có lá, ôm góc dưới ảnh. way=-1: lật sang góc phải."""
    under = T(-40, -22, .62, M.sprig(4), -62) + T(-8, -40, .64, M.sprig(5), -14) + T(30, -34, .6, M.sprig(4), 26) + T(64, -10, .56, M.sprig(4), 70) + T(-26, -34, .74, M.baby(seed), -36) + T(46, -26, .74, M.baby(seed+5), 44)
    top = T(-46, 10, .74, bloom(tones[1])) + T(50, 12, .68, bloom(tones[2])) + T(0, -4, 1.06, bloom(tones[0])) + T(32, -38, .5, M.daisy()) + T(-34, -36, .4, M.daisy()) + T(92, 24, .42, M.daisy())
    return f'<g transform="translate({x} {y}) scale({s*way} {s})">{shadow(under, 4, 5)}{shadow(top, 5, 6)}</g>'
def nook(corner, seed, size=1.0, reach=(330, 280), leaf=None, big=None, small=None, depth=36):
    """Dải hoa lá chữ L ôm một góc ảnh: to ở góc, nhỏ dần về hai đầu. corner: tl, tr, bl, br. reach: độ dài theo cạnh ngang và cạnh dọc."""
    rng = random.Random(seed); sx, sy = (1 if 'l' in corner else -1), (1 if 't' in corner else -1); ox, oy = (0 if sx > 0 else S), (0 if sy > 0 else S); under = top = ''
    leaf = leaf or (lambda i, r: M.lavender() if i % 5 == 3 else M.baby(seed+i, 12) if i % 5 == 1 else M.sprig(4 if i % 2 else 5)); big = big or (lambda i: bloom(i+seed)); small = small or (lambda i: M.daisy() if i % 2 else bloom(i+seed+1))
    def spot(dist, off, arm): return (ox+sx*dist, oy+sy*off) if arm == 0 else (ox+sx*off, oy+sy*dist)
    def heading(arm, lean): a = (sx*math.cos(lean), sy*math.sin(lean)) if arm == 0 else (sx*math.sin(lean), sy*math.cos(lean)); return math.degrees(math.atan2(a[0], -a[1]))
    for arm, far in enumerate(reach):
        n = max(2, round(far/(44*size)))
        for i in range(n):
            t = i/(n-1); k = size*(1-.52*t); dist = 96*size+t*(far-60*size); x, y = spot(dist, depth*size*(1-.2*t)+rng.uniform(-5, 5), arm)
            for lean in (rng.uniform(-.1, .22), rng.uniform(.45, .85)): under += T(x, y, round(k*rng.uniform(.6, .76), 2), leaf(i+int(lean > .4), rng), heading(arm, lean))
            top += T(x+rng.uniform(-6, 6), y+rng.uniform(-6, 6), round(k*(rng.uniform(.8, .96) if i % 2 == 0 else rng.uniform(.52, .64)), 2), big(i) if i % 2 == 0 else small(i), rng.uniform(0, 70))
    cx, cy = ox+sx*66*size, oy+sy*66*size
    for lean in (.35, .8, 1.2): under += T(cx, cy, round(size*.8, 2), leaf(int(lean*10), rng), heading(0, lean))
    return shadow(under, 4, 5) + shadow(top, 5, 6) + shadow(T(cx, cy, round(size*1.2, 2), big(4)) + T(cx+sx*58*size, cy+sy*24*size, round(size*.54, 2), small(1), 20) + T(cx+sx*18*size, cy+sy*60*size, round(size*.6, 2), small(3), 50), 5, 6)
def cloudbank(spots, tone=('#ffffff', '#e6dcff', '#7a6ac0')): return ''.join(put(x, y, s, M.cloud(*tone)) for x, y, s in spots)
def hanging(spots, y=-10, wire='#ffe9b0', make=None):
    """Sao treo dây từ mép trên: (x, độ dài dây, cỡ)."""
    return ''.join(shadow(L(f'M{x} {y}V{n}', wire, 2.4, .95), 1, 2) + put(x, n+28*s, s, (make or (lambda: shadow(M.star(), 3, 4)))()) for x, n, s in spots)
def stars(*spots, tone=('#fff2b8', '#ffc94d')): return ''.join(put(x, y, s, shadow(M.star(*tone), 4, 5, '#43203a', .3), r) for x, y, s, r in spots)
def hearts(*spots, tone=('#ffc9d8', '#ff7fa6', '#c93a6c')): return ''.join(put(x, y, s, shadow(M.heart(*tone), 3, 4, '#43203a', .28), r) for x, y, s, r in spots)
def gingham(a, b, size=26): return bg(a, a) + tile(size, R(0, 0, size/2, size, 0, b, o=.55) + R(0, 0, size, size/2, 0, b, o=.55))
def stripes(a, b, size=30, rot=45): return bg(a, a) + tile(size, R(0, 0, size/2, size, 0, b), rot)
def dots(a, b, c, size=24): return bg(a, b) + tile(size, C(size/4, size/4, 2.8, c) + C(size*3/4, size*3/4, 2.8, c))

# --- 1. Nơ hồng: lụa, ren, ngọc trai
def nohong(k):
    wins = cells({4: '4', 3: '3', 1: '1'}[k]); back = satin('#ffdbe7', '#ffb3cb', '#ee86aa'); front = lacing(wins)
    if k == 1: front += strand(120, 58, 462, 54, 46, 7.4) + strand(960, 58, 618, 54, 46, 7.4) + ribbon(540, 62, .8) + posy(124, 968, 1.24) + posy(956, 968, 1.24, -1, (0, 2, 1), 7) + hearts((52, 806, .4, -14), (1030, 806, .4, 14), (92, 742, .26, 10), (990, 742, .26, -10)) + twinkles(((214, 150, 15), (872, 146, 15), (946, 214, 9), (150, 230, 9)))
    elif k == 3: front += strand(150, 50, 560, 52, 34, 6.4) + ribbon(645, 58, .66, 5) + ribbon(650, 540, .42, 0, False) + posy(104, 984, 1.06) + posy(988, 992, .8, -1, (2, 1, 0), 7) + hearts((1020, 84, .5, 14), (968, 48, .3, -10), (46, 838, .32, -12)) + twinkles(((110, 118, 12), (920, 620, 10)))
    else: front += strand(150, 46, 470, 48, 30, 6) + strand(930, 46, 610, 48, 30, 6) + ribbon(540, 52, .6) + ribbon(540, 540, .44, 0, False) + posy(98, 990, .92) + posy(982, 990, .92, -1, (0, 2, 1), 7) + hearts((30, 540, .34, -10), (1050, 540, .34, 10)) + twinkles(((120, 110, 11), (960, 110, 11)))
    return wins, back, front, {'deep': '#a83a68'}

# --- 2. Vườn hoa: giấy kem, chỉ vàng, hoa ôm góc
def vuonhoa(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = wash(k+3, ['#ffd9e4', '#d3ecd6', '#e3d9ff', '#ffeecb'], ('#fffdf8', '#fff0ee'), 12, .7); front = golden(wins, 4.4, 1.5)
    petal = lambda i: P('M-12 0C-6-11 7-10 12-3 10 0 10 1 12 4 7 11-6 10-12 0Z', '#ffc2d3' if i % 2 else '#ffe0ea', o=.96)
    if k == 1: front += nook('tl', 2, 1.02, (440, 330)) + nook('br', 5, 1.02, (250, 400)) + fly(930, 118, .78, 22) + fly(110, 850, .56, -26, '#d3f0ff', '#9fb6ff') + drift(4, 7, petal, keep=120)
    elif k == 2: front += nook('bl', 3, .84, (150, 330)) + nook('br', 6, .84, (150, 330)) + T(540, 34, .8, M.bunch(2), 180) + fly(944, 96, .6, 24) + fly(132, 110, .46, -22, '#d3f0ff', '#9fb6ff')
    else: front += nook('tl', 2, .76, (250, 190)) + nook('br', 5, .76, (170, 250)) + put(540, 540, .74, M.bunch(2)) + fly(976, 92, .56, 24) + fly(92, 990, .5, -24, '#d3f0ff', '#9fb6ff')
    return wins, back, front, {'deep': '#a8705a', 'drop': .3}

# --- 3. Gấu bông: vải bông ấm, đường chỉ may
CARAMEL = ('#ffe0c4', '#f3a977', '#b8663a')
def honey():
    return shadow(soft(P('M-40-22H40C54-6 54 34 42 52H-42C-54 34-54-6-40-22Z', rg('#ffdf9a', '#f2a83c')), 8, '#a8581a', .45, .8) + soft(R(-44, -40, 88, 24, 12, rg('#fffaf0', '#f6dfc2')), 5, '#a8693f', .35, .8) + soft(P('M-44-22C-40-6-28-4-24-16-20 6-6 8-2-12 4 0 18 2 20-14 26-2 40-2 44-22Z', '#ffc95c'), 4, '#a8581a', .3, .8) + soft(E(0, 20, 25, 20, '#fff7e6'), 3, '#a8693f', .3, .7) + T(0, 20, .36, M.heart('#ffc78a', '#f08a3c')), 5, 6)
def gaubong(k):
    wins = cells({4: '4', 2: '2n', 1: '1'}[k]); back = gingham('#fff3e4', '#f0c39c', 26) + blur(E(200, 200, 400, 300, '#ffe9d3', o=.5), 60); front = rim(wins, '#c98a5e', 3, 9, .95, '9 8')
    warm = ('#ffd9c0', '#f5a07c', '#b8663a'); beary = lambda x, y, s, r=0: put(x, y, s, M.bear(), r) + ''.join(T(x+q*66*s, y+92*s, .9*s, K.mitt('#f3cfa9', '#cf976a', '#7c4326')) for q in (-1, 1))
    if k == 1: front += beary(168, 948, 1.12, -3) + put(906, 1000, .96, M.bunny()) + ribbon(958, 92, .66, 18, True, CARAMEL) + hearts((90, 96, .62, -14), (156, 60, .36, 10), (1020, 880, .4, 12), tone=warm) + stars((66, 190, .4, -12), (330, 1010, .42, 12))
    elif k == 2: front += put(872, 494, .8, M.bunny()) + beary(150, 968, .92, -3) + ribbon(966, 78, .54, 16, True, CARAMEL) + put(992, 1006, .74, honey(), 8) + hearts((82, 82, .54, -14), (140, 50, .32, 10), tone=warm) + stars((280, 1028, .38, 12), (1030, 596, .34, 10))
    else: front += beary(540, 524, .56) + put(924, 1016, .72, M.bunny()) + put(92, 1000, .78, honey(), -8) + ribbon(970, 74, .46, 16, True, CARAMEL) + hearts((78, 78, .5, -14), (132, 50, .3, 10), tone=warm) + stars((178, 1036, .4, 12), (30, 540, .32, -8))
    return wins, back, front, {'deep': '#9a5a34', 'drop': .32}

# --- 4. Bong bóng: viền cầu vồng, bong bóng trong suốt nổi trên ảnh, vịt cao su
def bongbong(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = f'<rect width="{S}" height="{S}" fill="{rainbow("nen", 0, 0, S, S)}"/>' + bg('#ffffff', '#ffffff').replace('/>', ' opacity=".3"/>'); front = rim(wins, '#ffffff', 5, 4, .95)
    float_ = lambda *b: ''.join(soap(*q) for q in b); mate = lambda x, y, s: flip(x, y, s, M.duck())
    if k == 1: front += float_((966, 116, 84), (866, 62, 32), (1016, 236, 38), (924, 224, 18), (64, 118, 46), (128, 60, 22), (1000, 806, 62), (930, 872, 26), (1036, 704, 22), (56, 780, 34)) + foam(-40, 360, 1052, 8, 22, 42, 2) + foam(790, 1130, 1056, 5, 20, 38, 2) + put(170, 960, 1.1, M.duck()) + mate(920, 990, .74) + foam(60, 300, 1072, 21, 18, 30, 1) + foam(840, 1010, 1074, 23, 16, 26, 1) + foam(330, 800, 1080, 3, 12, 20, 1) + float_((306, 902, 28), (352, 840, 14))
    elif k == 2: front += float_((980, 100, 66), (904, 50, 24), (1020, 200, 26), (60, 92, 38), (540, 330, 34), (552, 400, 16), (1018, 830, 40)) + foam(-40, 320, 1056, 8, 20, 38, 2) + foam(780, 1130, 1058, 5, 20, 36, 2) + put(150, 972, .98, M.duck()) + mate(930, 996, .7) + foam(50, 270, 1074, 21, 17, 28, 1) + foam(850, 1020, 1075, 23, 16, 26, 1) + foam(300, 790, 1082, 3, 12, 20, 1)
    else: front += float_((540, 540, 58), (610, 500, 20), (482, 590, 24), (984, 92, 58), (912, 46, 22), (1024, 184, 22), (62, 84, 36), (1026, 860, 32)) + foam(-40, 270, 1060, 8, 18, 34, 2) + foam(820, 1130, 1060, 5, 18, 34, 2) + put(132, 982, .86, M.duck()) + mate(958, 1000, .64) + foam(40, 230, 1075, 21, 16, 26, 1) + foam(880, 1030, 1076, 23, 15, 24, 1) + foam(270, 830, 1083, 3, 12, 20, 1)
    return wins, back, front, {'deep': '#7a6ac0', 'drop': .3}

# --- 5. Nhật ký: ảnh lấy liền viền mảnh, băng dính, nét vẽ tay, cuộn phim
def instant(cx, cy, w, h, r, foot=40, side=13):
    """Ảnh lấy liền: trả về (ô ảnh, tờ giấy trắng)."""
    x, y = cx-w/2, cy-h/2; win = spin(rrect(x+side, y+side, w-2*side, h-side-foot, 12), r, (cx, cy)); card = spin(rrect(x, y, w, h, 16), r, (cx, cy))
    return win, shadow(soft(P(d(card), lg('#ffffff', '#fbf5f1')), 4, '#b08a90', .22, .6), 6, 8, '#4a2c3c', .34)
def nhatky(k):
    if k == 6:
        wins, back = [], paper(dots=True); hole = ''
        for cx, a, b in ((276, '#f7c3d3', '#e79ab6'), (804, '#c9d1fa', '#a3afec')):
            back += shadow(soft(R(cx-258, -20, 516, S+40, 10, lg(a, b, 1, 0)), 5, '#6a4a7a', .3, .5), 4, 7, '#4a2c4c', .32); wins += [rrect(cx-226, 14+i*354, 452, 344, 24) for i in range(3)]
            hole += ''.join(R(cx+s*242-7.5, -6+i*36, 15, 20, 5.5, '#fffaf4', o=.96) for i in range(31) for s in (-1, 1))
        front = hole + rim(wins, '#ffffff', 4, 1, .8) + tape(540, 40, 150, -4, '#ffe08a', 2, 42) + put(540, 362, .5, M.bear()) + put(540, 716, .6, M.bow()) + doodle('tim', 98, 76, .9, '#ffffff', -10) + doodle('sao', 984, 1000, .9, '#ffffff', 10) + doodle('hoa', 990, 80, .7, '#ffffff', 8) + doodle('xoan', 110, 1012, .7, '#ffffff', -6)
        return wins, back, front, {'deep': '#8a6a8a', 'puff': 0}
    cards = [instant(*q) for q in ([(272, 270, 518, 518, -1.3), (808, 266, 518, 518, 1.1), (268, 808, 518, 518, 1.2), (812, 812, 518, 518, -1.2)] if k == 4 else [(330, 540, 632, 1046, -1), (868, 272, 398, 516, 1.4), (864, 806, 398, 520, -1.3)])]
    wins = [w for w, _ in cards]; back = paper() + torn(540, 540, 700, 900, '#ffd9e3', -8, 3) + torn(560, 540, 860, 560, '#dbe7ff', 5, 4) + ''.join(c for _, c in cards)
    ink = lambda *q: ''.join(doodle(n, x, y, s, c, r) for n, x, y, s, c, r in q)
    if k == 4: front = tape(270, 26, 130, -5, '#ffb3c9', 0, 40) + tape(812, 24, 130, 5, '#b9c8fb', 1, 40) + tape(40, 800, 110, -84, '#ffe08a', 2, 38) + tape(1044, 806, 110, 84, '#b8e3c4', 3, 38) + put(540, 540, .7, M.bunch(2)) + put(84, 1004, .56, M.bear(), -10) + put(1000, 1006, .7, M.bunch(2), 60) + clipper(486, 74, 14) + ink(('tim', 92, 92, 1.05, '#ffffff', -12), ('tim', 150, 66, .6, '#ffc3d4', 14), ('sao', 984, 92, 1.0, '#fff0a8', 12), ('xoan', 700, 970, .9, '#ffffff', -4), ('hoa', 430, 604, .8, '#ffffff', 0))
    else: front = tape(330, 24, 160, -4, '#ffb3c9', 0, 44) + tape(872, 24, 120, 6, '#b9c8fb', 1, 40) + tape(866, 548, 120, -5, '#ffe08a', 2, 38) + put(106, 962, .98, M.bunch(1), -8) + put(1000, 1010, .62, M.bear(), 8) + clipper(604, 96, 14) + ink(('tim', 104, 112, 1.15, '#ffffff', -12), ('tim', 168, 80, .64, '#ffc3d4', 14), ('sao', 992, 88, .9, '#fff0a8', 10), ('hoa', 730, 470, .8, '#ffffff', 0), ('xoan', 520, 1000, .9, '#ffffff', -4))
    return wins, back, front, {'deep': '#8a6a7a', 'puff': 0}

# --- 6. Năm mới: tím than, chỉ vàng, bóng bay ôm góc, pháo hoa trên ảnh
def nammoi(k):
    wins = cells({4: '4', 3: '3d', 1: '1'}[k]); rng = random.Random(k); back = bg('#373d8c', '#8a58b4', x2=.4) + ''.join(C(round(rng.uniform(0, S)), round(rng.uniform(0, S)), round(rng.uniform(1.4, 3.4), 1), '#ffe9b0' if i % 2 else '#ffffff', o=.85) for i in range(520)); front = golden(wins, 6, 3)
    gold = ('#fff6cf', '#f4c257'); star = lambda *q: ''.join(put(x, y, s, shadow(M.star(*gold), 4, 5, '#1a0f3a', .4), r) for x, y, s, r in q)
    if k == 1: front += burst(930, 150, 116, '#ffd98a', '#fff6d6', seed=2) + burst(818, 74, 62, '#ffb0cf', '#ffe6f0', 22, 5) + burst(1010, 300, 58, '#a8d8ff', '#e6f6ff', 22, 8) + bunting([(40, 420), (36, 326), (42, 232), (70, 140), (140, 72), (236, 42), (334, 34), (430, 30)], 1, .5, .88) + bunting([(1042, 700), (1042, 796), (1026, 892), (964, 978), (880, 1026), (790, 1044)], 3, .5, .86) + put(140, 940, 1.02, M.glasses(), -6) + star((66, 806, .5, -10), (250, 1018, .44, 12), (690, 1046, .34, 10)) + twinkles(((700, 150, 13), (960, 430, 11), (250, 180, 10)), '#fff3c8')
    elif k == 3: front += burst(886, 128, 92, '#ffd98a', '#fff6d6', 26, 2) + burst(540, 96, 60, '#ffb0cf', '#ffe6f0', 22, 5) + bunting([(38, 330), (36, 240), (58, 146), (124, 76), (214, 42), (304, 34)], 1, .46, .8) + bunting([(1044, 800), (1034, 892), (980, 974), (896, 1026), (806, 1046)], 3, .46, .8) + put(118, 966, .84, M.glasses(), -6) + star((362, 1040, .4, 10), (718, 40, .4, -10), (48, 846, .4, -10))
    else: front += burst(930, 124, 88, '#ffd98a', '#fff6d6', 26, 2) + burst(818, 60, 50, '#ffb0cf', '#ffe6f0', 20, 5) + bunting([(36, 300), (36, 214), (60, 130), (126, 68), (210, 40), (296, 34)], 1, .44, .76) + bunting([(1044, 790), (1040, 876), (1000, 958), (926, 1016), (840, 1042)], 3, .44, .76) + put(540, 552, .62, shadow(M.glasses(), 3, 6, '#1a0f3a', .5)) + star((90, 990, .74, -10), (164, 1034, .4, 12), (34, 912, .36, 8))
    return wins, back, front, {'deep': '#1a0f3a', 'drop': .45}

# --- 7. Tết hoa đào: cành đào vắt mép trên, đèn lồng, dê con
FALL = lambda i: T(0, 0, .36, M.blossom()) if i % 3 == 0 else P('M-11 0C-6-10 7-9 11-2 9 0 9 1 11 3 7 10-6 9-11 0Z', '#ffb0c6', o=.96) if i % 3 == 1 else P('M-10 0C-5-9 6-8 10-2 8 0 8 1 10 3 6 9-5 8-10 0Z', '#ffd0dd', o=.96)
def tetmem(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = bg('#ffc6cf', '#f58f9c', x2=.5) + tile(44, L('M0 44A22 22 0 0 1 44 44M10 44A12 12 0 0 1 34 44', '#fff0d8', 2, .6)); front = golden(wins, 5, 2.5)
    apricot = lambda x, y, s, r=0: put(x, y, s, shadow(M.blossom(*M.APRICOT), 4, 5), r)
    if k == 1: front += T(-26, 92, 1.12, M.twig(1), -2) + flip(1104, 60, .74, M.twig(2), 4) + put(936, 176, .98, M.lantern()) + put(1020, 128, .7, M.lantern()) + put(146, 952, 1.08, M.goat(), -5) + put(300, 1026, .6, M.ingot(), -6) + put(906, 984, .8, M.envelope(), -12) + put(980, 978, .8, M.envelope(), 10) + apricot(1030, 1034, .66, 20) + put(852, 1044, .5, shadow(M.blossom(), 4, 5), 10) + drift(6, 9, FALL, keep=150)
    elif k == 2: front += T(-26, 84, .86, M.twig(1), -2) + flip(1106, 84, .86, M.twig(1), 2) + put(540, 152, .84, M.lantern()) + put(132, 974, .94, M.goat(), -5) + put(262, 1034, .5, M.ingot(), -6) + put(930, 1002, .68, M.envelope(), -12) + put(994, 998, .68, M.envelope(), 10) + apricot(1040, 1044, .5, 20) + drift(9, 5, FALL, keep=120)
    else: front += T(-26, 78, .74, M.twig(1), -2) + put(966, 118, .78, M.lantern()) + put(1034, 90, .54, M.lantern()) + T(540, 540, 1, shadow(T(-30, 8, .7, M.blossom(*M.APRICOT), 12) + T(32, 10, .68, M.blossom(*M.APRICOT), 40) + T(0, 32, .5, M.blossom(), 20) + T(0, -8, .94, M.blossom()), 4, 5)) + put(118, 984, .84, M.goat(), -5) + put(236, 1040, .44, M.ingot(), -6) + put(958, 1012, .6, M.envelope(), -12) + put(1016, 1008, .6, M.envelope(), 10) + drift(5, 5, FALL, keep=110)
    return wins, back, front, {'deep': '#a83248', 'drop': .34}

# --- 8. Len ấm: viền len gân, dây quả bông, cốc ca cao
def rope(wins, a='#fffaf4', b='#f1cdc8', deep='#a8566e', r=9.5, grow=2):
    """Sợi len xoắn chạy quanh mép ô ảnh."""
    fill = lg(a, b); return shadow(''.join(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{r*1.12:.1f}" ry="{r*.62:.1f}" transform="rotate({t+42:.0f} {x:.1f} {y:.1f})" fill="{fill}" stroke="{deep}" stroke-opacity=".34" stroke-width="1.5"/>' for w in wins for x, y, t in along(w, r*.98, grow)), 2, 3, '#5a2436', .32)
def flakes(*spots): return ''.join(T(x, y, s, shadow(N_flake(), 2, 3, '#8a3a5a', .35), r) for x, y, s, r in spots)
def lenam(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = knit('#f7b3c1', '#ea93a8', sw=18, sh=14, motif=False); front = rope(wins); ball = lambda x, y, s, r=0: put(x, y, s, T(-10, -26, .74, M.needles(), 14) + M.yarn('#fff4ea', '#f0cdb8', '#b8826a'), r)
    if k == 1: front += garland(70, 1010, 34, 66, 15, .56) + put(142, 958, 1.2, mug()) + ball(286, 1018, .66, -8) + put(958, 960, 1.14, mitten(), 14) + put(862, 1010, .88, mitten('#ffe0e6', '#f2a0b2'), -20) + flakes((82, 190, .5, 8), (150, 262, .3, -6), (1000, 206, .5, -8), (934, 276, .28, 6), (1026, 780, .4, 12), (56, 780, .36, 0), (1012, 700, .22, 0))
    elif k == 2: front += garland(60, 1020, 32, 48, 15, .5) + ball(540, 540, .62) + put(124, 976, 1.02, mug()) + put(972, 976, .96, mitten(), 14) + put(892, 1020, .74, mitten('#ffe0e6', '#f2a0b2'), -20) + flakes((66, 176, .4, 8), (1016, 180, .4, -8), (1028, 800, .3, 12), (54, 800, .3, 0))
    else: front += garland(56, 1024, 30, 34, 16, .44) + ball(540, 540, .62) + put(112, 988, .92, mug()) + put(984, 986, .86, mitten(), 14) + put(912, 1026, .66, mitten('#ffe0e6', '#f2a0b2'), -20) + flakes((62, 150, .34, 8), (1020, 150, .34, -8), (1034, 830, .28, 12), (46, 830, .28, 0))
    return wins, back, front, {'deep': '#9a3a58', 'drop': .34}

# --- 9. Cổ tích: trăng sao treo, mây, lâu đài, thỏ ngủ
def cotich(k):
    wins = cells({3: '3d', 2: '2', 1: '1'}[k]); rng = random.Random(k); back = bg('#a9a6f2', '#ffbfd8', x2=.3) + ''.join(C(round(rng.uniform(0, S)), round(rng.uniform(0, S)), round(rng.uniform(1.6, 3.4), 1), '#ffffff', o=.9) for _ in range(420)); front = golden(wins, 5, 2.5)
    if k == 1: front += put(130, 136, 1.0, M.moon(), -34) + hanging(((70, 208, .4), (128, 262, .52), (190, 222, .38), (980, 60, .46), (1028, 150, .34), (920, 34, .3))) + cloudbank(((1010, 1040, 1.2), (850, 1056, .9))) + put(944, 1012, .74, castle()) + cloudbank(((1034, 1056, .94), (858, 1068, .8), (760, 1078, .56))) + cloudbank(((50, 1040, 1.1), (330, 1070, .74))) + put(176, 978, 1.0, M.bunny()) + cloudbank(((96, 1066, 1.0), (240, 1072, .92))) + twinkles(((300, 110, 15), (890, 180, 13), (60, 760, 12), (1026, 640, 12), (980, 560, 7)), '#fff7d6') + hearts((40, 880, .3, -12), (1040, 740, .3, 12))
    elif k == 2: front += put(540, 108, .78, M.moon(), -30) + hanging(((512, 176, .34), (548, 206, .42), (584, 170, .3), (96, 44, .4), (154, 90, .28), (984, 44, .4), (926, 90, .28))) + cloudbank(((1014, 1046, 1.06),)) + put(956, 1022, .6, castle()) + cloudbank(((1036, 1060, .84), (884, 1068, .74), (796, 1078, .5))) + cloudbank(((44, 1048, .98), (290, 1072, .64))) + put(150, 992, .84, M.bunny()) + cloudbank(((80, 1068, .86), (214, 1072, .78))) + twinkles(((60, 250, 11), (1020, 260, 11)), '#fff7d6')
    else: front += put(112, 114, .8, M.moon(), -34) + hanging(((66, 176, .32), (112, 214, .42), (160, 180, .3), (540, 36, .36), (980, 50, .4), (1024, 116, .28))) + cloudbank(((1016, 1048, 1.0),)) + put(964, 1026, .56, castle()) + cloudbank(((1036, 1062, .8), (896, 1068, .7))) + cloudbank(((40, 1050, .94),)) + put(140, 1000, .78, M.bunny()) + cloudbank(((74, 1070, .8), (204, 1074, .74))) + twinkles(((330, 90, 11), (1030, 300, 11)), '#fff7d6')
    return wins, back, front, {'deep': '#5a48b0', 'drop': .34}

# --- 10. Đêm Noel: nhung xanh, vòng thông có đèn, ông già Noel, tuần lộc
def fircorner(corner, size, reach, seed):
    """Cành thông ôm góc, có quả châu và nhựa ruồi."""
    tones = [(), ('#ffe9a8', '#f0ae3e', '#b0681a'), ('#ffffff', '#e3dcee', '#7a6a9a')]
    return nook(corner, seed, size, reach, leaf=lambda i, r: M.pine(seed=seed+i), big=lambda i: T(0, 0, .62, M.bauble(*tones[i//2 % 3])), small=lambda i: T(0, 0, .7, M.holly()), depth=30)
def noelmem(k):
    wins = cells({4: '4', 3: '3', 1: '1'}[k]); back = bg('#3f8a76', '#1f5a52', x2=.4) + tile(26, C(6, 6, 1.8, '#ffe9b0', o=.8) + C(19, 19, 1.8, '#ffffff', o=.5)); front = golden(wins, 5, 2.5)
    if k == 1: front += lights(hang(300, 1100, 26, 50), 62) + fircorner('tl', .96, (420, 300), 5) + ribbon(112, 104, .72, -34, True, RED) + put(148, 946, 1.06, M.santa(), -5) + put(930, 962, 1.0, M.deer(), 5) + snowy(-30, 400, 1072, 4, 20, 36) + snowy(720, 1110, 1072, 8, 20, 36) + snowy(380, 740, 1082, 6, 10, 18) + flakes((300, 190, .36, 0), (1000, 240, .4, 10), (900, 130, .24, 0), (56, 640, .3, 12), (1026, 720, .3, -10))
    elif k == 3: front += lights(hang(560, 1100, 26, 36), 58) + fircorner('tl', .8, (300, 230), 5) + ribbon(94, 90, .58, -34, True, RED) + put(130, 968, .92, M.santa(), -5) + put(966, 986, .8, M.deer(), 5) + snowy(-30, 330, 1074, 4, 18, 32) + snowy(780, 1110, 1074, 8, 18, 32) + put(645, 540, .66, M.holly()) + flakes((560, 170, .3, 0), (1020, 190, .3, 10), (720, 610, .24, 0))
    else: front += lights(hang(330, 1100, 24, 30), 58) + fircorner('tl', .74, (250, 190), 5) + ribbon(88, 84, .52, -34, True, RED) + ribbon(540, 540, .46, 0, False, RED) + put(540, 584, .4, M.bell()) + put(118, 984, .82, M.santa(), -5) + put(972, 994, .76, M.deer(), 5) + snowy(-30, 280, 1075, 4, 16, 30) + snowy(820, 1110, 1075, 8, 16, 30) + flakes((420, 130, .26, 0), (1020, 170, .28, 10), (1032, 640, .22, 0))
    return wins, back, front, {'deep': '#123c38', 'drop': .42}

# --- 11. Giáng sinh: viền kẹo sọc, tuyết đọng, người tuyết, hộp quà
def noel(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = stripes('#fffaf6', '#f58b98', 34); front = rim(wins, '#ffffff', 5, 2, .95)
    mint = (('#d3f2df', '#7fc79f'), ('#ffffff', '#ffffff'), '#2f7a5a', ('#ffe9a8', '#f0ae3e', '#b0681a')); caps = ''.join(snowy(x+(90 if x < 60 else 14), x+w-(90 if x+w > 1020 else 14), y+4, 5+i, 9, 17) for i, w_ in enumerate(wins) for x, y, w, _ in (box(w_),))
    if k == 1: front += caps + put(150, 908, .98, K.snowman(), -4) + put(948, 984, 1.0, K.gift(), 5) + put(828, 1012, .72, K.gift(*mint), -7) + put(1016, 872, .7, K.gift(('#fff0c4', '#f3bf62'), ('#ffffff', '#ffffff'), '#b0681a'), 10) + put(980, 128, .9, K.sock(), 8) + put(100, 92, .96, M.holly(), -24) + put(306, 1006, .74, M.ginger(), 12) + snowy(-30, 390, 1074, 4, 18, 34) + snowy(740, 1110, 1074, 8, 18, 34) + flakes((230, 170, .34, 0), (850, 120, .3, 10), (56, 560, .3, 12), (1026, 640, .3, -10), (190, 90, .2, 0))
    elif k == 2: front += caps + put(130, 940, .84, K.snowman(), -4) + put(964, 1000, .84, K.gift(), 5) + put(862, 1024, .6, K.gift(*mint), -7) + put(992, 112, .74, K.sock(), 8) + put(540, 60, .78, M.holly(), 0) + put(86, 80, .6, M.bell(), -14) + snowy(-30, 320, 1075, 4, 17, 30) + snowy(780, 1110, 1075, 8, 17, 30) + flakes((60, 300, .26, 0), (1024, 330, .26, 10))
    else: front += caps + put(116, 960, .72, K.snowman(), -4) + put(976, 1008, .76, K.gift(), 5) + put(886, 1032, .54, K.gift(*mint), -7) + put(1000, 100, .62, K.sock(), 8) + put(540, 540, .74, M.holly(), 0) + put(82, 76, .54, M.bell(), -14) + snowy(-30, 270, 1076, 4, 16, 28) + snowy(820, 1110, 1076, 8, 16, 28) + flakes((60, 260, .24, 0), (1030, 640, .24, 10))
    return wins, back, front, {'deep': '#b04458', 'drop': .34}

# --- 12. Tết: đỏ son chỉ vàng, mai vàng, đầu lân, dây pháo
def tet(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = bg('#f0605e', '#d63a4c', x2=.4) + tile(36, L('M0 36A18 18 0 0 1 36 36M9 36A9 9 0 0 1 27 36', '#ffd98a', 1.8, .55)); front = golden(wins, 6, 3); mai = lambda i: T(0, 0, .36, M.blossom(*M.APRICOT)) if i % 2 else P('M-11 0C-6-10 7-9 11-2 9 0 9 1 11 3 7 10-6 9-11 0Z', '#ffe08a', o=.96)
    if k == 1: front += T(-26, 94, 1.12, M.twig(1, M.APRICOT), -2) + put(1000, 14, .92, K.crackers(5)) + put(926, 10, .7, K.crackers(4)) + put(156, 952, 1.06, K.lion(), -5) + put(322, 1022, .62, M.ingot(), -6) + put(960, 1000, .9, K.chung(), 7) + put(846, 1000, .74, M.envelope(), -12) + put(1032, 926, .5, shadow(M.blossom(*M.APRICOT), 4, 5), 20) + drift(6, 7, mai, keep=130)
    elif k == 2: front += T(-26, 84, .84, M.twig(1, M.APRICOT), -2) + put(1008, 10, .74, K.crackers(5)) + put(948, 8, .56, K.crackers(4)) + put(540, 142, .8, M.lantern()) + put(138, 976, .9, K.lion(), -5) + put(280, 1036, .5, M.ingot(), -6) + put(976, 1010, .76, K.chung(), 7) + put(880, 1014, .6, M.envelope(), -12) + drift(8, 5, mai, keep=110)
    else: front += T(-26, 78, .74, M.twig(1, M.APRICOT), -2) + put(1014, 8, .66, K.crackers(4)) + put(540, 540, .54, M.envelope(), -14) + put(566, 542, .54, M.envelope(), 10) + put(124, 984, .8, K.lion(), -5) + put(250, 1040, .44, M.ingot(), -6) + put(986, 1016, .68, K.chung(), 7) + put(898, 1022, .52, M.envelope(), -12) + drift(5, 5, mai, keep=100)
    return wins, back, front, {'deep': '#8c1530', 'drop': .4}

# --- 13. Trên mây: trời xanh dịu, cầu vồng, khinh khí cầu, mặt trời
SKY = ('#ffffff', '#e3efff', '#6a94c8')
def may(k):
    wins = cells({4: '4', 2: '2n', 1: '1'}[k]); back = bg('#a9d6ff', '#e3ecff', x2=.3) + tile(48, T(14, 14, .16, M.cloud(*SKY)) + C(36, 36, 2.6, '#ffffff')); front = rim(wins, '#ffffff', 5, 2.5, .95)
    if k == 1: front += put(118, 118, 1.0, K.sunny(), -8) + cloudbank(((52, 218, .7), (226, 56, .8), (330, 34, .5)), SKY) + put(952, 148, .92, K.hotair(), 6) + cloudbank(((1034, 330, .6), (822, 40, .56)), SKY) + put(906, 1010, .92, K.rainbow()) + cloudbank(((44, 1030, 1.24), (196, 1050, 1.12), (326, 1068, .7), (90, 954, .74), (1050, 1050, .8)), SKY) + stars((60, 850, .5, -12), (150, 878, .32, 10), (1030, 800, .4, 12), (980, 860, .26, -8)) + twinkles(((300, 160, 12), (830, 170, 11)))
    elif k == 2: front += put(102, 100, .8, K.sunny(), -8) + cloudbank(((44, 186, .54), (192, 46, .64)), SKY) + put(982, 118, .68, K.hotair(), 6) + put(930, 1018, .78, K.rainbow()) + cloudbank(((1030, 560, .8), (936, 546, .56), (44, 1040, 1.06), (178, 1056, .94), (292, 1070, .6)), SKY) + stars((60, 900, .42, -12), (1036, 800, .34, 12), (88, 560, .36, -10))
    else: front += put(94, 92, .7, K.sunny(), -8) + cloudbank(((40, 170, .48), (178, 42, .58)), SKY) + put(990, 108, .6, K.hotair(), 6) + cloudbank(((540, 548, .84), (474, 562, .54), (604, 564, .54)), SKY) + put(950, 1024, .66, K.rainbow()) + cloudbank(((40, 1046, .96), (166, 1060, .86), (270, 1072, .52)), SKY) + stars((60, 910, .38, -12), (540, 500, .36, 6), (1036, 860, .3, 12))
    return wins, back, front, {'deep': '#4a7ab8', 'drop': .3}

# --- 14. Tiệm bánh dâu: ca rô hồng, kem chảy, dâu tây
def dripping(wins, seed=3, low=14, high=46, a='#fffdfb', b='#ffe3ec'):
    """Kem chảy từ mép trên mỗi ô ảnh, có cốm màu."""
    out = ''
    for n, (x, y, w, h) in enumerate(map(box, wins)):
        rng = random.Random(seed+n); left, right = x+(74 if x < 60 else 4), x+w-(74 if x+w > 1020 else 4); path, cx = f'M{left-26} {y-16}V{y+2}Q{left-20} {y+12} {left} {y+9}', left
        while cx < right-20:
            step = min(right-cx, rng.uniform(34, 62)); deep_ = rng.uniform(low, high)*(1 if rng.random() > .35 else .5); m = cx+step/2; path += f'C{cx+step*.2:.0f} {y+8} {m-step*.26:.0f} {y+deep_*.5:.0f} {m-step*.24:.0f} {y+deep_:.0f}C{m-step*.22:.0f} {y+deep_+15:.0f} {m+step*.22:.0f} {y+deep_+15:.0f} {m+step*.24:.0f} {y+deep_:.0f}C{m+step*.26:.0f} {y+deep_*.5:.0f} {cx+step*.8:.0f} {y+8} {cx+step:.0f} {y+9}'; cx += step
        out += P(path+f'Q{right+20} {y+12} {right+26} {y+2}V{y-16}Z', lg(a, b))
    bits = ''; rng = random.Random(seed)
    for x, y, w, h in map(box, wins):
        for i in range(int(w/44)): bits += f'<g transform="translate({rng.uniform(x+80, x+w-80):.0f} {rng.uniform(y-6, y+12):.0f}) rotate({rng.uniform(0, 180):.0f})">{R(-7, -2.4, 14, 4.8, 2.4, ["#ff9fb8", "#9fd6ff", "#ffe08a", "#b8e8c0"][i % 4])}</g>'
    return shadow(soft(out, 6, '#c9557f', .34, .9), 4, 5, '#8a3a5a', .3) + bits
def dau(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = gingham('#fff4f7', '#ff9fbb', 24); front = rim(wins, '#ffffff', 4, 2, .95) + dripping(wins, 3, 16, 56 if k == 1 else 36); fruit = lambda *q: ''.join(put(x, y, s, M.berry(), r) for x, y, s, r in q)
    if k == 1: front += put(124, 944, 1.16, K.cupcake(), -4) + fruit((262, 1010, 1.24, 14), (56, 1034, .9, -16), (330, 1044, .72, -8)) + put(936, 966, 1.12, K.shortcake(), 3) + put(800, 1016, .82, K.cherry(), -6) + fruit((1034, 1040, .9, 12)) + ribbon(964, 96, .62, 20) + fruit((96, 96, 1.1, -18), (166, 62, .7, 14)) + hearts((52, 780, .34, -12), (1034, 800, .34, 12), (1000, 740, .22, -8))
    elif k == 2: front += put(108, 968, .96, K.cupcake(), -4) + fruit((222, 1026, .98, 14), (44, 1046, .7, -16)) + put(960, 992, .88, K.shortcake(), 3) + put(852, 1026, .64, K.cherry(), -6) + ribbon(976, 84, .5, 20) + fruit((84, 88, .92, -18), (146, 58, .58, 14)) + ribbon(540, 560, .4, 0, False)
    else: front += put(98, 978, .84, K.cupcake(), -4) + fruit((198, 1032, .84, 14)) + put(970, 1002, .78, K.shortcake(), 3) + put(872, 1034, .54, K.cherry(), -6) + ribbon(982, 78, .44, 20) + fruit((78, 82, .82, -18), (134, 54, .52, 14), (540, 548, 1.2, 0))
    return wins, back, front, {'deep': '#b8486e', 'drop': .32}

# --- 15. Thú cưng: nỉ đào, mèo và shiba tựa cằm lên viền
def pawprint(c='#f2c7a6'): return E(0, 10, 17, 14, c) + ''.join(E(x, y, 6, 7.5, c, r=r) for x, y, r in ((-18, -8, -24), (-6, -16, -8), (6, -16, 8), (18, -8, 24)))
def cung(k):
    wins = cells({4: '4', 2: '2n', 1: '1'}[k]); back = bg('#ffd9bd', '#ffbda0', x2=.4) + tile(52, T(14, 14, .34, pawprint('#fff3e6'), -14) + T(40, 40, .34, pawprint('#fff3e6'), 16)); front = rim(wins, '#fffaf2', 3.4, 10, .95, '10 8')
    lean = lambda pet, x, y, s, r, tone=(): put(x, y, s, pet(), r) + ''.join(T(x+q*62*s, y+92*s, .84*s, K.mitt(*tone)) for q in (-1, 1)); dog = ('#fff3e0', '#f0c594', '#8a4a22')
    if k == 1: front += lean(K.cat, 164, 948, 1.1, -3) + lean(K.shiba, 916, 948, 1.1, 3, dog) + put(966, 116, .92, M.yarn(), 10) + L('M925 138C880 176 836 120 800 150', '#ef8fa6', 5) + put(112, 98, .9, K.fish(), -14) + put(196, 58, .5, K.fish('#ffd9c8', '#f7a07c', '#a8552a'), 10) + put(322, 1026, .62, K.bone(), -14) + hearts((52, 790, .4, -14), (100, 730, .26, 10), (1030, 790, .4, 14), (984, 730, .26, -10))
    elif k == 2: front += lean(K.cat, 146, 970, .9, -3) + lean(K.shiba, 934, 970, .9, 3, dog) + put(968, 92, .74, M.yarn(), 10) + put(100, 82, .74, K.fish(), -14) + put(540, 540, .58, K.bone(), -8) + hearts((1040, 540, .3, 12), (40, 540, .3, -12))
    else: front += lean(K.cat, 134, 980, .8, -3) + lean(K.shiba, 946, 980, .8, 3, dog) + put(976, 84, .64, M.yarn(), 10) + put(92, 76, .64, K.fish(), -14) + put(540, 540, 1.0, shadow(soft(C(0, 0, 46, rg('#fffaf2', '#ffe3cc')), 7, '#b8663a', .34, .8) + T(0, 2, 1.1, pawprint('#f5a07c')), 4, 5)) + hearts((1046, 540, .28, 12), (34, 540, .28, -12))
    return wins, back, front, {'deep': '#b05a34', 'drop': .32}

# --- 16. Biển hè: sóng xanh, bọt biển, cá voi, vỏ sò, lá dừa
def surf(wins, seed=2):
    """Bọt sóng trắng mảnh ở mép trong."""
    rng = random.Random(seed); return shadow(''.join(C(round(x, 1), round(y, 1), round(rng.uniform(4.6, 7.8), 1), '#ffffff') for w in wins for x, y, _ in along(w, 9.5, 1)), 1, 3, '#2a7a9a', .3)
def bien(k):
    wins = cells({4: '4', 2: '2n', 1: '1'}[k]); back = bg('#8fe0ee', '#5cb4e6', x2=.3) + tile(40, L('M0 12Q10 4 20 12T40 12M0 32Q10 24 20 32T40 32', '#ffffff', 2.4, .6)); front = surf(wins); peach = ('#fff3e0', '#ffc48f', '#b8703a')
    if k == 1: front += T(1092, 30, 1.1, K.frond(), 152) + T(1096, 10, 1.0, K.frond('#d6f2c4', '#7cc48e'), 178) + T(1084, 40, .96, K.frond('#b4e6c0', '#58ac84'), 118) + put(124, 120, .94, K.sunny(), -8) + put(184, 946, 1.06, K.whale(), -4) + T(1010, 1066, 1.0, K.coral(), 6) + T(1052, 1074, .74, K.coral('#ffd9b8', '#f5a070', '#a8552a'), 16) + put(912, 1010, .94, K.starfish(), -12) + put(812, 1034, .66, K.shell(), -8) + put(990, 1040, .62, K.shell(*peach), 10) + put(346, 1036, .56, K.shell('#efe4ff', '#c0a4f0', '#6a4ab0'), -10) + ''.join(C(x, y, r, rg('#ffffff', '#f1dbe3', .35, .3, .8)) for x, y, r in ((756, 1052, 9), (404, 1056, 8), (866, 1056, 7))) + ''.join(soap(*b) for b in ((60, 800, 24), (104, 744, 14), (1024, 800, 20)))
    elif k == 2: front += T(1092, 26, .88, K.frond(), 152) + T(1096, 8, .8, K.frond('#d6f2c4', '#7cc48e'), 178) + T(1084, 34, .76, K.frond('#b4e6c0', '#58ac84'), 118) + put(104, 100, .76, K.sunny(), -8) + put(154, 976, .86, K.whale(), -4) + T(1026, 1070, .8, K.coral(), 8) + put(936, 1022, .76, K.starfish(), -12) + put(848, 1040, .54, K.shell(), -8) + put(1000, 1048, .48, K.shell(*peach), 10) + put(540, 540, .56, K.buoy(), 12)
    else: front += T(1092, 24, .76, K.frond(), 152) + T(1096, 8, .7, K.frond('#d6f2c4', '#7cc48e'), 178) + T(1084, 30, .66, K.frond('#b4e6c0', '#58ac84'), 118) + put(96, 92, .66, K.sunny(), -8) + put(142, 986, .78, K.whale(), -4) + T(1032, 1072, .7, K.coral(), 8) + put(950, 1028, .66, K.starfish(), -12) + put(872, 1044, .46, K.shell(), -8) + put(540, 540, .66, K.buoy(), 12)
    return wins, back, front, {'deep': '#2a6a9a', 'drop': .32}

# --- 17. Khủng long nhí: lá xanh, khủng long con, trứng
def long_(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); back = bg('#c4ecc4', '#8fd0a8', x2=.4) + tile(56, T(14, 16, .34, K.track('#f3fbe8'), -16) + T(42, 42, .34, K.track('#f3fbe8'), 18)); front = rim(wins, '#fdfff4', 3.4, 9, .95, '10 8'); mint = ('#e3f7d6', '#9fd6a0')
    def leaves(corner, s):
        q = 1 if corner == 'l' else -1; x = 0 if q > 0 else S; lay = ((-14, -10, 1.0, 22, ()), (-10, 6, .92, 58, mint), (-6, -14, .84, -4, mint), (-16, 20, .8, 92, ()))
        return ''.join(T(x+q*a, b, round(s*z, 2), K.bigleaf(*t), r if q > 0 else 180-r) for a, b, z, r, t in lay)
    if k == 1: front += leaves('l', 1.14) + leaves('r', 1.0) + put(154, 900, 1.06, K.dino(), -4) + put(920, 958, 1.06, K.trike(), 5) + put(312, 1012, .72, K.egg(), 10) + put(780, 1030, .56, K.egg('#fff6e0', '#f3dcb4', ('#ffb8c4', '#a9dfc0', '#ffd98a')), -10) + stars((56, 700, .4, -12), (1030, 760, .4, 12), (990, 700, .26, -8)) + hearts((300, 900, .28, 12))
    elif k == 2: front += leaves('l', .9) + leaves('r', .9) + put(128, 936, .86, K.dino(), -4) + put(952, 988, .84, K.trike(), 5) + put(250, 1030, .56, K.egg(), 10) + put(540, 60, .5, K.egg('#fff6e0', '#f3dcb4', ('#ffb8c4', '#a9dfc0', '#ffd98a')), -8) + stars((52, 760, .32, -12), (1034, 820, .32, 12))
    else: front += leaves('l', .78) + leaves('r', .78) + put(116, 948, .76, K.dino(), -4) + put(964, 998, .74, K.trike(), 5) + put(540, 540, .74, K.egg(), 8) + stars((46, 790, .28, -12), (1038, 840, .28, 12))
    return wins, back, front, {'deep': '#3a8a60', 'drop': .32}

# --- 18. Đêm trăng: tím than có sao, mèo ngủ trên mây, cú con
NIGHT = ('#efe6ff', '#b9a4ee', '#3a2a78')
def trang(k):
    wins = cells({4: '4', 2: '2', 1: '1'}[k]); rng = random.Random(k+4); back = bg('#5a4aa8', '#2f2a6a', x2=.4) + ''.join(C(round(rng.uniform(0, S)), round(rng.uniform(0, S)), round(rng.uniform(1.3, 3.2), 1), '#fff3c8' if i % 3 else '#ffffff', o=.9) for i in range(520)); front = rim(wins, '#e6dcff', 4, 2, .95)
    if k == 1: front += put(950, 130, 1.0, M.moon(), -28) + hanging(((862, 36, .34), (900, 210, .4), (956, 262, .52), (1014, 214, .38))) + put(112, 110, .94, K.planet()) + cloudbank(((44, 1036, 1.2), (330, 1066, .8)), NIGHT) + put(186, 962, 1.04, K.nightcat()) + cloudbank(((96, 1062, 1.08), (252, 1068, 1.0)), NIGHT) + put(944, 960, .98, K.owl(), 4) + cloudbank(((1034, 1054, 1.0), (880, 1066, .86)), NIGHT) + stars((60, 236, .4, -12), (210, 64, .34, 12), (52, 800, .36, 10), (1034, 780, .4, -10)) + twinkles(((250, 170, 13), (800, 130, 12), (100, 730, 10), (980, 700, 11)), '#fff3c8')
    elif k == 2: front += put(970, 108, .8, M.moon(), -28) + hanging(((934, 172, .32), (978, 212, .42), (1024, 176, .3))) + put(98, 94, .74, K.planet()) + cloudbank(((36, 1046, 1.0), (276, 1070, .66)), NIGHT) + put(156, 988, .86, K.nightcat()) + cloudbank(((80, 1066, .9), (212, 1072, .84)), NIGHT) + put(966, 984, .78, K.owl(), 4) + cloudbank(((1036, 1062, .82), (906, 1070, .7)), NIGHT) + stars((540, 46, .4, 0), (52, 200, .3, -12), (1040, 830, .3, -10)) + twinkles(((540, 330, 10), (240, 120, 10)), '#fff3c8')
    else: front += put(976, 100, .72, M.moon(), -28) + hanging(((948, 154, .28), (984, 190, .36), (1024, 158, .26))) + put(90, 86, .64, K.planet()) + put(540, 540, .84, shadow(M.star(), 4, 6, '#120a30', .4)) + cloudbank(((34, 1050, .92),), NIGHT) + put(144, 1000, .78, K.nightcat()) + cloudbank(((74, 1070, .82), (196, 1074, .76)), NIGHT) + put(974, 998, .7, K.owl(), 4) + cloudbank(((1040, 1066, .74), (922, 1072, .62)), NIGHT) + stars((50, 180, .26, -12), (1042, 850, .26, -10)) + twinkles(((330, 90, 10), (470, 590, 8), (612, 494, 8)), '#fff3c8')
    return wins, back, front, {'deep': '#1a1248', 'drop': .45}

THEMES = {'nohong': (nohong, (4, 3, 1)), 'vuonhoa': (vuonhoa, (4, 2, 1)), 'gaubong': (gaubong, (4, 2, 1)), 'bongbong': (bongbong, (4, 2, 1)), 'nhatky': (nhatky, (4, 3, 6)), 'nammoi': (nammoi, (4, 3, 1)), 'tetmem': (tetmem, (4, 2, 1)), 'lenam': (lenam, (4, 2, 1)), 'cotich': (cotich, (3, 2, 1)),
          'noelmem': (noelmem, (4, 3, 1)), 'noel': (noel, (4, 2, 1)), 'tet': (tet, (4, 2, 1)), 'may': (may, (4, 2, 1)), 'dau': (dau, (4, 2, 1)), 'cung': (cung, (4, 2, 1)), 'bien': (bien, (4, 2, 1)), 'long': (long_, (4, 2, 1)), 'trang': (trang, (4, 2, 1))}

async def main(names, look=None):
    out = ROOT / 'www/booth'; drawn = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': S, 'height': S})
        for name, (make, kinds) in THEMES.items():
            for kind in kinds:
                if names and name not in names and f'{name}-{kind}' not in names: continue
                N.reset(); wins, back, front, more = make(kind); await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{frame(wins, back, front, **more)}')
                im = Image.open(io.BytesIO(await page.screenshot(omit_background=True))).convert('RGBA'); path = out / f'{name}-{kind}.webp'; im.save(path, quality=86, method=6, alpha_quality=100); drawn.append(path); seen = sum(im.getchannel('A').histogram()[:128])/S/S; print(f'{path.stem}: thấy {seen:.0%} ảnh, {path.stat().st_size//1024} KB', flush=True)
        await b.close()
    if look:
        w = 640; cols = min(3, len(drawn)); photo = Image.open(ROOT / 'www/mini/mau.jpg').convert('RGB').resize((S, S)); sheet = Image.new('RGB', (cols*(w+12)-12, math.ceil(len(drawn)/cols)*(w+12)-12), '#444')
        for i, path in enumerate(drawn): im = Image.open(path).convert('RGBA'); page_ = photo.copy(); page_.paste(im, (0, 0), im); sheet.paste(page_.resize((w, w), Image.LANCZOS), (i % cols*(w+12), i//cols*(w+12)))
        sheet.save(look, quality=90)
if __name__ == '__main__':
    args = sys.argv[1:]; look = args[args.index('--xem')+1] if '--xem' in args else None
    asyncio.run(main([a for a in args if a.split('-')[0] in THEMES], look))
