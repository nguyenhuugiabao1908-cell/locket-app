"""Bộ hình mềm thứ hai, cùng chất liệu với mem.py: thú cưng, biển, khủng long, bầu trời, tiệm bánh, Giáng sinh, Tết.
   Mỗi hình nằm quanh gốc (0, 0), đơn vị là điểm ảnh trên khung 1080.  Xem thử:  python3 tools/mem2.py /tmp/mem2.png [tên…]"""
import math, random
import nhan_dan as N, mem as M
from nhan_dan import T, P, L, E, C, R, rg, lg, mirror
from mem import INK, soft, blur, shadow, clip, shine, eyes, shut, blush, smile

def poly(points): return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in points) + 'Z'

# --- thú cưng
def cat(a='#ffe3bd', b='#f3ab6a', deep='#9a5426', stripe='#e0853f'):
    """Mèo nhồi bông, chỉ có đầu, rộng 215."""
    fur = lambda body, d=11, s=3: soft(body, d, deep, .4, .6, fuzz=6, grain=.07, seed=s)
    ear = lambda s: fur(P(f'M{s*34}-58C{s*42}-104 {s*62}-128 {s*78}-122 {s*98}-112 {s*106}-62 {s*98}-18Z', lg(a, b)), 8, 6) + soft(P(f'M{s*54}-62C{s*60}-92 {s*70}-104 {s*78}-99 {s*88}-90 {s*92}-64 {s*88}-42Z', lg('#ffdcd8', '#f7aeb0')), 4, '#a65a58', .3, .5)
    head = fur(P('M0-82C70-82 112-42 109 12 105 62 58 84 0 84S-105 62-109 12C-112-42-70-82 0-82Z', rg(a, b, .42, .2, .98)))
    marks = blur(L('M0-76V-48M-25-72L-19-48M25-72L19-48', stripe, 11, .7) + mirror(lambda s: L(f'M{s*103}-4L{s*82} 1M{s*102} 20L{s*82} 19', stripe, 9, .55)), 1.8)
    return shadow(mirror(ear) + head + marks + soft(E(0, 36, 41, 27, '#fffaf2'), 6, deep, .2, .8, fuzz=3) + eyes(43, 4, 9.4) + blush(68, 33, 14) + P('M-9 22Q0 17 9 22 9 30 0 34-9 30-9 22Z', '#f28a8a') + smile(38, 6.6) + mirror(lambda s: L(f'M{s*60} 36L{s*97} 29M{s*60} 45L{s*96} 47', '#ffffff', 3, .85)))
def shiba():
    """Chó shiba nhồi bông, chỉ có đầu, rộng 215."""
    deep = '#8a4a22'; fur = lambda body, d=11, s=3: soft(body, d, deep, .4, .6, fuzz=6, grain=.07, seed=s)
    ear = lambda s: fur(P(f'M{s*32}-58C{s*42}-100 {s*62}-124 {s*78}-120 {s*98}-112 {s*106}-58 {s*96}-16Z', lg('#f9cb95', '#de9450')), 8, 6) + soft(P(f'M{s*52}-60C{s*60}-90 {s*70}-102 {s*78}-98 {s*90}-88 {s*92}-60 {s*86}-40Z', lg('#fff0dd', '#f7d3ae')), 4, deep, .28, .5)
    head = fur(P('M0-80C66-80 109-44 107 8 105 60 62 90 0 90S-105 60-107 8C-109-44-66-80 0-80Z', rg('#fbd5a4', '#de9450', .42, .2, .98)))
    mask = soft(P('M0-2C14-8 28 4 48 8 74 12 92 6 102 20 98 66 54 89 0 89S-98 66-102 20C-92 6-74 12-48 8-28 4-14-8 0-2Z', '#fffaf2'), 7, deep, .18, .8, fuzz=6)
    nose = P('M-15 22C-15 12 15 12 15 22 15 32 5 38 0 38S-15 32-15 22Z', rg('#8a5648', '#4a3038')) + shine(-4, 20, 5, 2.8, -14, .8, 1)
    return shadow(mirror(ear) + head + mask + mirror(lambda s: blur(E(s*38, -30, 11, 7.5, '#fff6e6', r=s*14), 1)) + eyes(42, 0, 9) + blush(68, 32, 14) + P('M-9 52Q0 49 9 52 11 68 0 71-11 68-9 52Z', '#ff9aa6') + nose + L('M0 37V46', INK, 3) + smile(46, 8.4))
def mitt(a='#ffe3bd', b='#f3ab6a', deep='#9a5426'):
    """Bàn chân nhỏ đặt lên mép khung (mèo, chó), rộng 62."""
    return shadow(soft(P('M-31-22C-31-44 31-44 31-22L33 6C33 26 18 32 0 32S-33 26-33 6Z', rg(a, b, .4, .15, 1)), 8, deep, .4, .6, fuzz=6, grain=.07) + ''.join(blur(L(f'M{x} 27V15', deep, 3.2, .45), .8) for x in (-11, 11)), 5, 6)
def bone(a='#fffaf0', b='#f5dfc4'): return shadow(soft(P('M-34-13C-48-36-76-20-64-1-78 18-50 36-34 15H34C50 36 78 18 64-1 76-20 48-36 34-13Z', lg(a, b)), 6, '#a8693f', .36, .85) + shine(-6, -6, 26, 3.4, 0, .7, 1.6), 4, 5)
def fish(a='#cfe8ff', b='#86b8f0', deep='#3a5fa0'):
    """Cá bông nhỏ, đầu bên trái, rộng 130."""
    return shadow(soft(P('M34 0C48-26 70-34 78-26 70-10 70 10 78 26 70 34 48 26 34 0Z', lg(a, b)), 5, deep, .4, .7) + soft(P('M-58 2C-46-32 4-42 44-4 48 0 48 4 44 8 4 44-46 36-58 2Z', rg(a, b, .4, .2, 1)), 7, deep, .4, .75) + ''.join(blur(L(f'M{x} -16Q{x+11} 2 {x} 20', '#ffffff', 4, .7), .8) for x in (-8, 10)) + E(-36, -4, 5.4, 6.2, INK) + C(-34.4, -6.6, 2, '#ffffff') + blur(E(-26, 9, 7, 4.6, '#ff9fb0', o=.7), 1.4), 4, 5)

# --- biển
def whale():
    """Cá voi nhồi bông phun nước, đầu bên trái, rộng 290."""
    skin = lambda d, s=12: soft(P(d, rg('#cdeeff', '#74b8ec', .38, .16, 1)), s, '#2a5f9a', .42, .75, grain=.03)
    tail = skin('M86 18C108 2 118-24 112-50 92-54 82-72 86-88 106-90 124-80 130-64 140-80 160-88 178-82 178-64 164-50 146-48 146-12 126 28 92 48Z', 8)
    body = skin('M-122 10C-122-52-64-86 4-82 62-78 106-40 120 6 114 54 58 80-8 80-80 80-122 58-122 10Z')
    belly = 'M-120 24C-78 42-10 44 50 30 84 22 104 12 117 12 104 58 54 80-8 80-76 80-116 62-120 24Z'
    drops = ''.join(soft(P('M0-15C9-3 10 9 0 11-10 9-9-3 0-15Z', lg('#ffffff', '#a8dcff')), 2.4, '#3a7ab0', .35, .7).join((f'<g transform="translate({x} {y}) rotate({r}) scale({k})">', '</g>')) for x, y, r, k in ((-58, -150, -34, 1), (2, -152, 34, 1), (-28, -176, 0, 1.15), (-78, -122, -62, .7), (24, -124, 62, .7)))
    return shadow(tail + body + soft(P(belly, lg('#ffffff', '#e2f1fb')) + clip(belly, ''.join(L(f'M-122 {y}Q-20 {y+24} 118 {y-22}', '#9cc6e6', 3, .55) for y in (44, 58, 72))), 5, '#2a5f9a', .2, .8) + skin('M-14 26C8 18 36 32 42 60 22 78-14 70-24 48Z', 6) + L('M-86-2q9 9 18 0', INK, 3.8) + blur(E(-52, 15, 13, 8.6, '#ff9fb0', o=.75), 2.6) + L('M-108 22q10 9 22 4', INK, 3) + shine(-52, -56, 26, 9, -22, .6, 3)) + shadow(soft(L('M-28-86C-28-118-38-136-60-132M-28-86C-28-118-18-136 4-132M-28-86V-146', lg('#ffffff', '#a8dcff'), 11), 3, '#3a7ab0', .35, .8), 2, 3, '#3a7ab0', .25) + drops
def shell(a='#fff0ee', b='#ffa9b8', deep='#b84a68'):
    """Vỏ sò hình quạt, rộng 136."""
    fan = [(math.sin(math.radians(t))*(66+7*abs(math.sin(math.radians((t+84)*180/24)))), 40-math.cos(math.radians(t))*(100+8*abs(math.sin(math.radians((t+84)*180/24))))*(1-.0011*abs(t))) for t in range(-84, 85, 2)]
    d = poly([(-15, 48), (-30, 34)] + fan + [(30, 34), (15, 48)]); ribs = ''.join(L(f'M{t*.09:.1f} 42L{math.sin(math.radians(t))*70:.1f} {40-math.cos(math.radians(t))*106:.1f}', deep, 3, .3) + L(f'M{t*.09+3:.1f} 42L{math.sin(math.radians(t))*70+4:.1f} {40-math.cos(math.radians(t))*106:.1f}', '#ffffff', 2.6, .6) for t in range(-60, 61, 24))
    return shadow(soft(P(d, rg(a, b, .5, .95, 1)) + clip(d, ribs), 7, deep, .42, .8) + soft(P('M-26 34C-14 30 14 30 26 34 24 50 12 54 0 54S-24 50-26 34Z', lg(a, b)), 4, deep, .4, .8), 4, 5)
def starfish(a='#ffe2bd', b='#ffa06c', deep='#c25a2a'):
    """Sao biển mũm mĩm có mặt cười, rộng 150."""
    pts = [(math.sin(i*math.pi/5)*(60 if i % 2 == 0 else 32), -math.cos(i*math.pi/5)*(60 if i % 2 == 0 else 32)) for i in range(10)]; d = poly(pts)
    dots = ''.join(C(round(math.sin(i*math.tau/5)*k, 1), round(-math.cos(i*math.tau/5)*k, 1), r, '#fff2dd', o=.9) for i in range(5) for k, r in ((61, 3.4), (48, 4)))
    return shadow(soft(f'<path d="{d}" fill="{rg(a, b)}" stroke="{rg(a, b)}" stroke-width="30" stroke-linejoin="round"/>', 10, deep, .42, .8, grain=.05) + dots + eyes(14, -4, 5.4) + blush(25, 7, 8) + smile(6, 4.6, sw=2.6), 4, 5)
def coral(a='#ffc9cf', b='#f58a9e', deep='#b04060'):
    """Nhánh san hô, gốc ở (0, 0), cao 150."""
    d = 'M0 0C-2-40 4-70 0-108M0-34C-26-44-42-62-46-92M-26-56C-40-58-54-66-62-78M2-52C24-60 40-78 44-108M26-74C40-76 54-84 62-98M0-86C-8-100-14-114-14-130M0-90C8-104 18-116 20-134'
    return shadow(soft(L(d, lg(a, b), 17), 5, deep, .42, .75) + ''.join(C(x, y, 2.4, '#ffffff', o=.8) for x, y in ((-46, -90), (44, -106), (0, -60), (-14, -126), (20, -130), (-61, -77), (61, -96))), 4, 5)
def buoy(a='#ffffff', b='#ff9fb2', deep='#b04a68'):
    """Phao bơi sọc hồng trắng, rộng 150."""
    ring = lambda c, w, extra='': f'<circle r="51" fill="none" stroke="{c}" stroke-width="{w}" {extra}/>'
    return shadow(soft(ring(a, 44) + ring(b, 44, f'stroke-dasharray="{math.tau*51/8:.2f}" stroke-dashoffset="20"'), 10, deep, .4, .85) + f'<circle r="51" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="52 270" stroke-dashoffset="-178" opacity=".8" transform="translate(-3 -7)"/>', 5, 6)
def frond(a='#c4ebc0', b='#63b48a', deep='#1f6a52', long=230, n=13):
    """Tàu lá dừa, cuống ở gốc, vươn sang phải và rủ xuống."""
    rib = lambda t: (long*t, 58*t*t-26*t); out = ''
    for i in range(n):
        t = .1+.86*i/(n-1); x, y = rib(t); size = 82*math.sin(math.pi*min(1, .22+t*.8))+16; slope = math.degrees(math.atan2(116*t-26, long))
        for s in (-1, 1): out += T(x, y, 1, P(f'M0 0C{size*.3:.0f} {s*7} {size*.75:.0f} {s*6} {size:.0f} 0 {size*.7:.0f} {-s*8} {size*.25:.0f} {-s*7} 0 0Z', lg(a, b, 1, .4)), slope+s*(58-30*t))
    ex, ey = rib(1); return shadow(soft(out, 3.4, deep, .42, .55) + L(f'M0 0Q{long*.5:.0f} {-13} {ex:.0f} {ey:.0f}', '#e2f4d6', 4.5), 5, 6, '#1f4a42', .28)

# --- khủng long
def dino(a='#c9f0cf', b='#7cc99a', deep='#2f7a5a'):
    """Khủng long con nhồi bông nhìn thẳng, thấy từ đầu tới bụng, rộng 220. Phần thân dưới để khuất sau mép ảnh."""
    skin = lambda body, d=11, s=3: soft(body, d, deep, .4, .65, fuzz=4, grain=.06, seed=s); spike = lambda x, y, k, r: T(x, y, k, soft(P('M-20 12C-14-10-6-28 0-32 6-28 14-10 20 12Z', lg('#ffe6ae', '#ffb56e')), 5, '#c9741a', .4, .75), r)
    body = skin(P('M0 60C52 60 82 96 84 150V230H-84V150C-82 96-52 60 0 60Z', rg(a, b, .4, .1, 1))) + soft(P('M0 86C32 86 50 116 52 156V230H-52V156C-50 116-32 86 0 86Z', lg('#fffbe9', '#f6eccb')), 6, deep, .16, .7) + ''.join(blur(L(f'M-44 {y}Q0 {y+9} 44 {y}', '#e2d2a0', 3.4, .7), .8) for y in (128, 154, 180))
    head = skin(P('M0-96C44-96 74-72 80-38 104-26 116 0 112 26 108 60 62 78 0 78S-108 60-112 26C-116 0-104-26-80-38-74-72-44-96 0-96Z', rg(a, b, .42, .16, 1)))
    arms = mirror(lambda s: skin(P(f'M{s*66} 92C{s*92} 92 {s*104} 112 {s*98} 132 {s*88} 146 {s*66} 142 {s*58} 128Z', rg(a, b)), 6, 6) + ''.join(C(s*(94-i*13), 139+(i % 2)*3, 4.4, '#fffaf0') for i in range(3)))
    return shadow(spike(-40, -86, .9, -26) + spike(40, -86, .9, 26) + spike(0, -98, 1.15, 0) + body + arms + head + soft(E(0, 40, 84, 31, lg('#e3f8df', '#bfe8c6')), 6, deep, .14, .7) + mirror(lambda s: C(s*15, 22, 4, '#3f7a5e')) + eyes(56, -20, 10) + blush(84, 12, 14) + smile(40, 8.6))
def trike(a='#ffe0c4', b='#f5a877', deep='#a8552a'):
    """Khủng long ba sừng con, chỉ có đầu, rộng 250."""
    skin = lambda body, d=11, s=3: soft(body, d, deep, .38, .65, fuzz=4, grain=.06, seed=s); horn = lambda x, y, k, r: T(x, y, k, soft(P('M-15 14C-12-16-4-46 3-58 12-44 16-14 15 14Z', lg('#fffdf4', '#f3e2bd')), 5, '#a8894a', .38, .85), r)
    rim = [(math.sin(math.radians(t))*(112+9*abs(math.sin(math.radians(t*4.5)))), -6-math.cos(math.radians(t))*(102+9*abs(math.sin(math.radians(t*4.5))))) for t in range(-112, 113, 2)]
    frill = skin(P(poly(rim), rg('#ffd3dd', '#f093ab', .5, .4, .8)), 9, 6) + ''.join(C(round(math.sin(math.radians(t))*92, 1), round(-6-math.cos(math.radians(t))*83, 1), 7.5, '#fff3f0', o=.85) for t in range(-90, 91, 30))
    head = skin(P('M0-66C52-66 88-36 86 6 84 40 58 54 42 70 30 86 14 92 0 92S-30 86-42 70C-58 54-84 40-86 6-88-36-52-66 0-66Z', rg(a, b, .42, .2, 1)))
    return shadow(frill + head + horn(-44, -56, 1, -16) + horn(44, -56, 1, 16) + soft(P('M-30 62C-20 54 20 54 30 62 26 84 12 92 0 92S-26 84-30 62Z', lg('#fff6e2', '#f5dcb2')), 5, deep, .3, .8) + horn(0, 40, .56, 0) + eyes(46, 2, 9.6) + blush(66, 28, 13) + mirror(lambda s: C(s*9, 68, 2.8, '#b98452')) + smile(76, 5.4, sw=2.8))
def egg(a='#fffaf0', b='#f6e4c8', spots=('#a9dfc0', '#ffc3a0', '#c9d4ff')):
    """Trứng khủng long lốm đốm, cao 130."""
    d = 'M0-66C34-66 52-14 50 16 48 50 26 64 0 64S-48 50-50 16C-52-14-34-66 0-66Z'
    return shadow(soft(P(d, rg(a, b, .4, .2, 1)) + clip(d, ''.join(E(x, y, r, r*.86, spots[i % 3], o=.95) for i, (x, y, r) in enumerate(((-24, -20, 13), (18, -34, 10), (30, 6, 15), (-6, 16, 11), (-36, 26, 12), (14, 46, 14), (2, -56, 8), (-22, 54, 9))))), 8, '#a8693f', .36, .85) + shine(-20, -38, 8, 14, 22, .7, 2), 5, 6)
def bigleaf(a='#cdeeca', b='#74bf95', deep='#1f6a52', long=190):
    """Lá nhiệt đới to bản, cuống ở gốc, vươn sang phải."""
    d = f'M0 0C{long*.1:.0f}-58 {long*.5:.0f}-84 {long} 0 {long*.5:.0f} 84 {long*.1:.0f} 58 0 0Z'; veins = ''.join(L(f'M{long*t:.0f} 0Q{long*(t+.1):.0f} {s*26} {long*(t+.24):.0f} {s*62}', '#ffffff', 3, .5) for t in (.1, .26, .42, .58, .72) for s in (-1, 1))
    return shadow(soft(P(d, lg(a, b, 1, .5)) + clip(d, veins), 7, deep, .4, .6) + L(f'M-14 2Q{long*.5:.0f}-8 {long*.93:.0f} 0', '#f0fae6', 4.6, .9), 5, 6, '#1f4a42', .28)
def track(c='#8fd0a8'): return P('M0 22C-16 22-20 6-12-2L-26-22C-28-30-18-32-14-26L-6-12V-34C-6-42 6-42 6-34V-12L14-26C18-32 28-30 26-22L12-2C20 6 16 22 0 22Z', c)

# --- bầu trời
def sunny(a='#fff6c8', b='#ffc84a', deep='#c9741a'):
    """Mặt trời nhồi bông có tia tròn, rộng 210."""
    rays = ''.join(f'<g transform="rotate({i*36})">{P("M-12-80C-11-94-5-103 0-103S11-94 12-80 6-76 0-76-12-76-12-80Z", lg("#ffe08a", "#ffb84a"))}</g>' for i in range(10))
    return shadow(soft(rays, 5, deep, .38, .75) + soft(C(0, 0, 66, rg(a, b, .4, .24, .9)), 11, deep, .38, .85, fuzz=3) + eyes(24, -4, 7.4) + blush(40, 14, 13) + smile(12, 7), 5, 8, '#c98a3a', .34)
def rainbow(k=1.0):
    """Cầu vồng nhồi bông có mây hai chân, rộng 330."""
    bands = ''.join(f'<path d="M{-r} 0A{r} {r} 0 0 1 {r} 0" fill="none" stroke="{c}" stroke-width="22"/>' for r, c in ((132, '#ffb0bd'), (111, '#ffd2a6'), (90, '#fff0b4'), (69, '#c2ecc8'), (48, '#bcd8ff')))
    return T(0, 0, k, shadow(soft(bands, 6, '#7a5a9a', .3, .8), 5, 7) + T(-92, 8, .74, M.cloud('#ffffff', '#e6eeff', '#6a8ac0')) + T(92, 8, .74, M.cloud('#ffffff', '#e6eeff', '#6a8ac0')))
def hotair(tones=('#ffd0da', '#fff6ea', '#ffc0a0'), deep='#b0506a'):
    """Khinh khí cầu sọc dịu, cao 250."""
    d = 'M0-128C62-128 96-86 92-40 88 2 52 36 26 62H-26C-52 36-88 2-92-40-96-86-62-128 0-128Z'
    slices = ''.join(P(f'M0-128C{x1}-118 {x1*1.02:.0f}-10 {x1*.28:.0f} 64H{x2*.28:.0f}C{x2*1.02:.0f}-10 {x2}-118 0-128Z', c) for x1, x2, c in ((-98, -58, tones[0]), (-58, -20, tones[1]), (-20, 20, tones[2]), (20, 58, tones[1]), (58, 98, tones[0])))
    return shadow(L('M-22 60L-17 94M22 60L17 94M-7 62L-6 94M7 62L6 94', '#b98a72', 2.8) + soft(P(d, tones[0]) + clip(d, slices), 13, deep, .36, .75) + soft(R(-28, 56, 56, 11, 5, '#fff3dd'), 3, deep, .3, .7) + soft(P('M-22 92H22L18 122Q17 127 12 127H-12Q-17 127-18 122Z', lg('#e9bd8c', '#c9905a')) + ''.join(L(f'M-22 {y}H22', '#a86a42', 2.4, .4) for y in (102, 112)) + R(-25, 88, 50, 9, 4.5, '#f3d2a8'), 4, '#7c4326', .4, .6) + shine(-42, -74, 11, 28, 24, .6, 4), 6, 8)

# --- tiệm bánh
def cupcake(a='#fff4f7', b='#ffb7ca', cup=('#fff3e2', '#f4c79c')):
    """Bánh nướng nhỏ phủ kem, có dâu trên đỉnh, cao 200."""
    foil = 'M-56 18H56L42 84Q40 92 32 92H-32Q-40 92-42 84Z'; pleats = ''.join(L(f'M{x*1.02:.0f} 14L{x*.76:.0f} 94', '#c98a5a', 4, .34) + L(f'M{x*1.02+6:.0f} 14L{x*.76+5:.0f} 94', '#ffffff', 3.4, .6) for x in range(-50, 60, 14))
    cream = ''.join(soft(P(f'M{-w} {y}C{-w-9} {y-h*1.05:.0f} {-w*.4:.0f} {y-h*1.3:.0f} 0 {y-h*1.26:.0f}S{w+9} {y-h*1.05:.0f} {w} {y}C{w*.7:.0f} {y+h*.44:.0f} {-w*.7:.0f} {y+h*.44:.0f} {-w} {y}Z', lg(a, b)), 7, '#c9557f', .36, .85) for w, y, h in ((64, 18, 40), (50, -12, 36), (34, -40, 30)))
    bits = ''.join(f'<g transform="translate({x} {y}) rotate({r})">{R(-6, -2.2, 12, 4.4, 2.2, c)}</g>' for x, y, r, c in ((-44, 6, 20, '#9fd6ff'), (-16, 14, -30, '#fff0a0'), (24, 8, 40, '#b8e8c0'), (46, -2, -16, '#ff8fb0'), (-32, -24, -24, '#b8e8c0'), (8, -18, 14, '#9fd6ff'), (32, -30, 50, '#fff0a0'), (-12, -48, 30, '#ff8fb0')))
    return shadow(soft(P(foil, lg(*cup)) + clip(foil, pleats), 6, '#a8693f', .36, .7) + cream + bits + T(4, -86, .72, M.berry(), 8), 6, 7)
def shortcake():
    """Miếng bánh kem dâu nhìn nghiêng, rộng 190."""
    layer = lambda y, h, c1, c2: P(f'M-86 {y}L86 {y+8}V{y+8+h}L-86 {y+h}Z', lg(c1, c2)); side = 'M-86-30L86-22V56Q86 66 76 66L-76 60Q-86 60-86 50Z'
    slices = ''.join(E(x, y, 14, 12, rg('#ffd9dc', '#f4627c')) + E(x, y+1, 6, 5, '#fff0ee', o=.85) for x, y in ((-60, 14), (-26, 16), (8, 18), (42, 19), (72, 20)))
    drips = 'M-90-34C-90-62-40-78 20-76 66-74 92-52 90-22 88-8 74-8 72-20 70-4 56 0 52-16 48 6 30 6 28-14 24-2 10 0 6-18 2 4-16 2-18-18-22-6-36-6-40-20-44-4-60-4-62-22-66-10-88-12-90-34Z'
    return shadow(soft(P(side, '#ffe9bf') + clip(side, layer(-34, 34, '#ffe9bf', '#f7cf92') + layer(2, 26, '#fffaf6', '#ffe9ef') + slices + layer(30, 40, '#ffe9bf', '#f7cf92')), 7, '#a8693f', .34, .7) + soft(P(drips, lg('#ffffff', '#ffe3ec')), 7, '#d18aa6', .34, .9) + T(-34, -66, .62, M.swirl()) + T(48, -58, .56, M.swirl()) + T(6, -82, 1, M.berry(), -8), 6, 7)
def milk():
    """Chai sữa dâu có ống hút, cao 210."""
    glass = 'M-22-66H22V-46C22-32 46-24 46 2V78Q46 94 30 94H-30Q-46 94-46 78V2C-46-24-22-32-22-46Z'
    return shadow(L('M8-60L34-122L58-128', '#ff8fae', 11) + L('M8-60L34-122', '#ffffff', 11, .8, '1 19') + soft(P(glass, '#ffffff', o=.92) + clip(glass, P('M-50-18C-26-26-8-10 14-18 30-24 40-20 50-16V100H-50Z', lg('#ffd9e4', '#ff9fbb'))), 8, '#b04a78', .34, .85) + soft(R(-28, -78, 56, 18, 8, lg('#ffffff', '#ffd3df')), 4, '#b04a78', .36, .8) + soft(R(-34, 14, 68, 56, 18, '#fffaf6'), 3, '#b04a78', .2, .6) + T(0, 44, .56, M.berry()) + shine(-32, 18, 5, 30, 4, .75, 2), 6, 7)
def cherry():
    """Hai quả anh đào chung cuống, rộng 120."""
    one = lambda x, y, r: T(x, y, 1, soft(C(0, 0, r, rg('#ff9aa8', '#e0385a', .36, .28, .9)), 7, '#8c1238', .5, .7) + shine(-r*.36, -r*.4, r*.2, r*.32, 32, .85, 1.6))
    return shadow(L('M-28 14C-24-26-8-52 22-66M30 20C32-18 30-44 22-66', '#8fbf7a', 5) + T(20, -64, .62, M.leaf(), -8) + one(-30, 30, 31) + one(32, 36, 29), 5, 6)

# --- Giáng sinh
def snowman(scarf=('#ff9aa2', '#e4485e')):
    """Người tuyết nhồi bông quàng khăn, đội mũ len, cao 290."""
    wool = lambda body, d=12, s=3: soft(body, d, '#7a90b8', .34, .95, fuzz=5, seed=s)
    hat = soft(P('M-54-86C-56-140-26-164 0-164S56-140 54-86Z', lg('#a9dcc0', '#55a884')) + ''.join(L(f'M{x} -84C{x} -124 {x*.6:.0f}-150 {x*.2:.0f}-162', '#ffffff', 4, .4) for x in range(-44, 50, 15)), 9, '#1f5a48', .4, .6) + soft(R(-62, -98, 124, 28, 13, '#fffaf4') + ''.join(L(f'M{x} -96V-72', '#e0d2c8', 3, .7) for x in range(-50, 56, 12)), 5, '#a86a5a', .3, .7) + T(0, -170, .78, M.pompom('#ffffff', '#ece3f2', seed=6))
    knot = soft(P('M-60-2C-30 14 30 14 60-2 66 8 66 20 60 28 28 44-28 44-60 28-66 20-66 8-60-2Z', lg(*scarf)) + ''.join(L(f'M{x} {4+abs(x)*-.05:.0f}V34', '#ffffff', 4, .4) for x in range(-48, 54, 16)), 6, '#8c1530', .42, .6) + soft(P('M26 24C36 44 38 66 34 88L62 84C66 60 60 38 48 20Z', lg(*scarf)) + L('M36 84V94M46 83V93M56 82V92', scarf[1], 5), 5, '#8c1530', .42, .6)
    return shadow(mirror(lambda s: L(f'M{s*74} 62C{s*98} 52 {s*110} 40 {s*122} 26M{s*108} 42L{s*126} 48', '#a87a5a', 7)) + wool(C(0, 78, 84, rg('#ffffff', '#e3ecf8', .4, .2, .9))) + wool(C(0, -40, 64, rg('#ffffff', '#e8effa', .4, .2, .9)), 11, 5) + hat + knot + eyes(24, -46, 7) + blush(40, -26, 12) + soft(P('M-6-36C4-40 26-34 40-24 24-20 2-20-6-26-10-30-10-34-6-36Z', lg('#ffc07a', '#ff8f4a')), 3, '#c25a1a', .4, .7) + smile(-16, 6) + ''.join(soft(C(0, y, 7, '#7a6a8a'), 2.4, INK, .4, .6) for y in (70, 98, 126)))
def gift(a=('#ffd9e2', '#f59ab4'), b=('#fffaf4', '#ffe6d2'), deep='#a84a68', tie=('#ff9aa2', '#e4485e', '#8c1530')):
    """Hộp quà thắt nơ, rộng 150."""
    return shadow(soft(R(-64, -22, 128, 96, 14, lg(*a)), 8, deep, .36, .75) + soft(R(-72, -44, 144, 36, 13, lg(a[0], a[1])), 5, deep, .34, .85) + soft(R(-13, -44, 26, 118, 3, lg(tie[0], tie[1])), 3, tie[2], .34, .7) + ''.join(C(x, y, 5, '#ffffff', o=.75) for x, y in ((-44, 4), (-30, 36), (-48, 56), (42, 10), (32, 44), (50, 60))) + T(0, -52, .46, M.bow(*tie)), 6, 7)
def firtree():
    """Cây thông nhồi bông phủ tuyết, cao 270."""
    tier = lambda y, w, h: soft(P(f'M0 {y-h}C{w*.24:.0f} {y-h*.6:.0f} {w*.7:.0f} {y-h*.22:.0f} {w} {y-6}Q{w+4} {y+10} {w*.8:.0f} {y+8}Q{w*.62:.0f} {y+20} {w*.4:.0f} {y+8}Q{w*.2:.0f} {y+22} 0 {y+9}Q{-w*.2:.0f} {y+22} {-w*.4:.0f} {y+8}Q{-w*.62:.0f} {y+20} {-w*.8:.0f} {y+8}Q{-w-4} {y+10} {-w} {y-6}C{-w*.7:.0f} {y-h*.22:.0f} {-w*.24:.0f} {y-h*.6:.0f} 0 {y-h}Z', lg('#b4e2c0', '#5aa884')), 9, '#1f5a48', .42, .6, grain=.05) + blur(P(f'M0 {y-h+2}C{w*.2:.0f} {y-h*.66:.0f} {w*.36:.0f} {y-h*.5:.0f} {w*.4:.0f} {y-h*.44:.0f} {w*.2:.0f} {y-h*.3:.0f} {w*.1:.0f} {y-h*.46:.0f} 0 {y-h*.36:.0f} {-w*.1:.0f} {y-h*.46:.0f} {-w*.2:.0f} {y-h*.3:.0f} {-w*.4:.0f} {y-h*.44:.0f} {-w*.36:.0f} {y-h*.5:.0f} {-w*.2:.0f} {y-h*.66:.0f} 0 {y-h+2}Z', '#ffffff', o=.95), .7)
    balls = ''.join(soft(C(x, y, 9.5, rg(*c)), 3, '#7a2a3a', .4, .75) + C(x-3, y-3.4, 2.6, '#ffffff', o=.9) for x, y, c in ((-56, 90, ('#ffc3cb', '#e8566e')), (-8, 98, ('#fff0b8', '#f0b24a')), (46, 90, ('#c9dcff', '#86a8ee')), (-34, 36, ('#fff0b8', '#f0b24a')), (24, 38, ('#ffc3cb', '#e8566e')), (0, -14, ('#c9dcff', '#86a8ee'))))
    return shadow(soft(R(-15, 92, 30, 40, 8, lg('#d9a77c', '#b07a50')), 5, '#7c4326', .4, .5) + tier(98, 92, 96) + tier(46, 72, 84) + tier(-4, 50, 78) + balls + T(0, -92, .78, M.star()), 6, 8)
def sock():
    """Tất Noel treo, cao 190."""
    return shadow(soft(P('M-34-60H32V14C34 34 62 34 72 50 82 72 66 90 42 90H8C-22 90-36 66-36 40Z', lg('#ff9aa2', '#e4485e')), 9, '#8c1530', .44, .6, grain=.07) + soft(P('M52 38C70 40 80 58 72 74 66 86 54 90 42 90 36 74 38 50 52 38Z', lg('#fffaf4', '#f3dccb')), 4, '#a86a5a', .28, .7) + soft(R(-46, -92, 90, 40, 19, '#ffffff'), 7, '#8f7aa6', .32, .95, fuzz=8) + T(0, 0, .5, M.heart('#ffffff', '#ffe3ea', '#d9a0b4')) + L('M34-92C44-108 56-100 48-88', '#fffaf4', 6), 6, 7)

# --- Tết
def lion():
    """Đầu lân nhồi bông, rộng 260."""
    wool = lambda body, d=7, s=4: soft(body, d, '#b0685a', .3, .9, fuzz=8, seed=s); red = lambda d, k=9: soft(P(d, rg('#ff9f92', '#e04454', .42, .2, .98)), k, '#8c1530', .44, .6, grain=.05)
    mane = wool(''.join(C(round(math.sin(math.radians(t))*106), round(-math.cos(math.radians(t))*92+4), 26, lg('#fffaf0', '#ffe6bd')) for t in range(-150, 151, 25)), 8)
    ears = mirror(lambda s: red(f'M{s*66}-70C{s*74}-112 {s*104}-124 {s*116}-104 {s*122}-78 {s*106}-52 {s*86}-44Z', 6) + blur(P(f'M{s*80}-74C{s*86}-96 {s*102}-102 {s*106}-90 {s*108}-76 {s*98}-62 {s*88}-58Z', '#ffd98a', o=.95), 1))
    head = red('M0-90C60-90 98-52 96 0 94 34 78 50 60 56H-60C-78 50-94 34-96 0-98-52-60-90 0-90Z', 11)
    brow = mirror(lambda s: wool(P(f'M{s*12}-44C{s*26}-70 {s*62}-72 {s*80}-48 {s*66}-44 {s*34}-40 {s*12}-44Z', '#fffaf0'), 4, 6))
    eye = mirror(lambda s: soft(E(s*42, -18, 25, 27, '#ffffff'), 4, '#8c1530', .24, .6) + E(s*40, -15, 14, 16, INK) + C(s*40+5, -22, 5.4, '#ffffff') + C(s*40-5, -8, 2.6, '#ffffff', o=.8))
    jaw = red('M-70 48C-40 60 40 60 70 48 74 82 44 104 0 104S-74 82-70 48Z', 8) + P('M-54 58C-30 66 30 66 54 58 50 82 28 90 0 90S-50 82-54 58Z', '#a8283e') + soft(P('M-50 58C-30 66 30 66 50 58L46 70C30 77-30 77-46 70Z', '#ffffff'), 2, '#8c1530', .2, .6) + soft(E(0, 84, 25, 11, '#ff9fae'), 3, '#8c1530', .3, .6) + wool(P('M-66 88C-40 108 40 108 66 88 62 116 34 128 0 128S-62 116-66 88Z', '#fffaf0'), 6, 9)
    gem = soft(C(0, -70, 16, rg('#fff3c4', '#f0b24a')), 4, '#b0681a', .4, .8) + soft(C(0, -70, 8.5, rg('#c9f0ff', '#6fb8e8')), 2.6, '#2a5f9a', .4, .8)
    puffs = mirror(lambda s: T(s*108, 40, .72, M.pompom('#ffe6a0', '#f0b04a', seed=5))) + T(0, -116, .92, M.pompom('#ffc3bb', '#e8505a', seed=7))
    return shadow(mane + ears + puffs + head + jaw + brow + eye + soft(P('M-26 24C-26 8 26 8 26 24 26 40 12 44 0 44S-26 40-26 24Z', rg('#fff0b8', '#f3b64e')), 5, '#b0681a', .42, .8) + blush(68, 18, 14, '#ffd98a', .6) + gem + mirror(lambda s: L(f'M{s*62} 30C{s*74} 28 {s*84} 20 {s*86} 8', '#ffd98a', 5, .9)))
def chung():
    """Bánh chưng buộc lạt, thắt nơ đỏ, rộng 140."""
    d = 'M-58-44Q-58-58-44-58H44Q58-58 58-44V44Q58 58 44 58H-44Q-58 58-58 44Z'
    return shadow(soft(P(d, lg('#b9dfa2', '#6fae78', 1, 1)) + clip(d, ''.join(L(f'M-60 {y}Q0 {y-8} 60 {y+4}', '#3f7a4e', 2.6, .3) for y in range(-48, 60, 14)) + ''.join(R(x, -60, 10, 120, 0, '#fbe3ac') for x in (-28, 18)) + ''.join(R(-60, y, 120, 10, 0, '#fbe3ac') for y in (-28, 18))), 8, '#2f5a38', .4, .65) + T(0, -40, .34, M.bow('#ffb0a2', '#e4485e', '#8c1530')), 5, 6)
def crackers(n=5):
    """Dây pháo treo từ (0, 0) xuống, dài khoảng 60 mỗi nấc."""
    one = lambda s, i: T(s*17, 34+i*46, 1, soft(R(-13, -23, 26, 50, 8, lg('#ffa197', '#e24a55')) + R(-13, -23, 26, 9, 4, '#ffe0a0') + R(-13, 17, 26, 9, 4, '#ffe0a0'), 5, '#8c1530', .44, .65) + T(0, 2, .2, M.blossom(*M.APRICOT)), -s*20)
    return shadow(L(f'M0 0V{n*46+10}', '#f0bd62', 4) + ''.join(one(s, i) for i in range(n) for s in (-1, 1)) + soft(C(0, 6, 9, rg('#fff3c4', '#f0b24a')), 3, '#b0681a', .4, .8) + T(0, n*46+8, 1.1, M.tassel()), 5, 6)

# --- đêm trăng
def nightcat(a='#8f7fc4', b='#4d3f86', deep='#1d1446'):
    """Mèo đen tím cuộn tròn ngủ, đầu bên trái, rộng 290."""
    fur = lambda body, d=12, s=3: soft(body, d, deep, .5, .42, fuzz=6, grain=.05, seed=s)
    body = fur(P('M-60 66C-92 40-70-34 0-54 72-72 142-36 142 18 142 52 116 68 84 68Z', rg(a, b, .5, .1, 1))); tail = fur(L('M124 34C132 66 88 74 44 70 16 68-6 62-22 64', rg(a, b), 30), 9, 5)
    ear = lambda x, r: T(x, -34, 1, fur(P('M-26 12C-24-20-8-42 4-42 20-34 28-10 26 14Z', lg(a, b)), 6, 6) + P('M-14 6C-12-14-2-28 4-27 13-20 17-6 16 8Z', '#e8a0c4', o=.85), r)
    head = fur(P('M-72-40C-24-40 2-12 0 20 0 52-32 68-72 68S-144 52-144 20C-146-12-120-40-72-40Z', rg(a, b, .42, .14, 1)), 11, 5)
    return shadow(body + tail + ear(-112, -16) + ear(-34, 16) + head + T(-72, 12, 1, shut(33, 2, 11, '#f3e8ff', 3.8) + blush(50, 16, 13, '#ff9fd0', .6) + P('M-6 13Q0 10 6 13 5 20 0 22-5 20-6 13Z', '#ffb0cc') + smile(25, 5, '#f3e8ff', 2.8)) + soft(E(-98, 64, 22, 12, lg(a, b)) + E(-48, 64, 22, 12, lg(a, b)), 5, deep, .45, .5), 6, 9, '#120a30', .42)
def owl(a='#e6dcff', b='#a992e6', deep='#4a3a8a'):
    """Cú con nhồi bông, rộng 170."""
    fur = lambda body, d=10, s=3: soft(body, d, deep, .38, .7, fuzz=5, grain=.05, seed=s)
    body = fur(P('M0-80C22-80 34-74 48-84 66-94 78-86 76-66 84-34 86 20 74 52 60 84 32 94 0 94S-60 84-74 52C-86 20-84-34-76-66-78-86-66-94-48-84-34-74-22-80 0-80Z', rg(a, b, .42, .18, 1)))
    wing = mirror(lambda s: fur(P(f'M{s*70}-10C{s*92} 8 {s*92} 48 {s*70} 66 {s*56} 50 {s*54} 10 {s*70}-10Z', lg(b, '#8a72d0')), 6, 6)); belly = soft(P('M0 4C32 4 48 30 46 56 40 82 20 90 0 90S-40 82-46 56C-48 30-32 4 0 4Z', '#fffaf4'), 5, deep, .16, .8) + ''.join(L(f'M{x-8} {y}q8 9 16 0', '#c9b8f0', 3.4) for x, y in ((-16, 34), (16, 34), (0, 52), (-24, 58), (24, 58), (0, 74)))
    eye = mirror(lambda s: soft(C(s*31, -30, 31, '#fffaf4'), 5, deep, .22, .8) + C(s*29, -28, 15, INK) + C(s*29+5, -34, 5.4, '#ffffff') + C(s*29-5, -21, 2.6, '#ffffff', o=.8))
    return shadow(body + belly + wing + eye + soft(P('M-9-16Q0-24 9-16 7 0 0 5-7 0-9-16Z', lg('#ffe08a', '#ffab4a')), 3, '#c9741a', .4, .8) + blush(54, 0, 10))
def planet(a='#ffe0ea', b='#e88fc0', ring=('#fff3c8', '#f3b96a'), deep='#7a2a78'):
    """Hành tinh có vành đai, rộng 190."""
    band = lambda half: f'<path d="M-88 0A88 25 0 0 {half} 88 0" fill="none" stroke="{lg(*ring)}" stroke-width="13" stroke-linecap="round"/>'; ball = 'M-52 0A52 52 0 1 1 52 0A52 52 0 1 1-52 0Z'
    return T(0, 0, 1, shadow(soft(band(1), 3, '#b0681a', .36, .8) + soft(P(ball, rg(a, b, .36, .24, .95)) + clip(ball, ''.join(blur(E(x, y, w, h, '#ffffff', o=.32), 2) for x, y, w, h in ((-8, -26, 40, 7), (12, 4, 44, 6), (-14, 28, 34, 7)))), 11, deep, .42, .7) + soft(band(0), 3, '#b0681a', .36, .85), 5, 7, '#1a0f3a', .36), -16)

ALL = {n: globals()[n] for n in 'cat shiba mitt bone fish whale shell starfish coral buoy frond dino trike egg bigleaf track sunny rainbow hotair cupcake shortcake milk cherry snowman gift firtree sock lion chung crackers nightcat owl planet'.split()}

if __name__ == '__main__':
    import asyncio, sys
    M.ALL.update(ALL); asyncio.run(M.preview(sys.argv[1], sys.argv[2:] or list(ALL)))
