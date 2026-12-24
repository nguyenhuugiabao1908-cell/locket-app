"""Bộ sticker dán lên ảnh: vẽ vào hai tấm (www/img/dan1.webp, dan2.webp), một tấm hình nhỏ cho bảng chọn (dan0.webp), và ghi vị trí từng hình (www/js/stickmap.js).
   Kiểu mềm như tools/mem.py: không viền trắng, không có chữ.
   Chạy:  python3 tools/dan.py                       ghi vào www
          python3 tools/dan.py --xem tệp.png [tên…]  chỉ vẽ thử"""
import asyncio, io, math, random, re, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
sys.path.insert(0, str(Path(__file__).parent))
import nhan_dan as N, mem as M, mem2 as W, ten as TEN
from nhan_dan import T, P, L, E, C, R, lg, rg, mirror
from mem import INK, soft, shadow, blur, clip, shine, eyes, shut, blush, smile

ROOT = Path(__file__).resolve().parent.parent
def mx(d, s=1):
    """Lật ngang một đường vẽ (chỉ dùng lệnh viết hoa M L C Q S T Z), để ánh sáng hai bên vẫn cùng một phía."""
    if s > 0: return d
    out, x = [], True
    for token in re.findall(r'[A-Z]|-?(?:\d+\.?\d*|\.\d+)', d):
        if token.isalpha(): out.append(token); x = True
        else: out.append(str(-float(token)) if x else token); x = not x
    return ' '.join(out)
spin = lambda body, r, x=0, y=0: f'<g transform="rotate({r} {x} {y})">{body}</g>'
twinkle = TEN.twinkle

# ---------- Đeo lên mặt ----------
def band(a='#ffe3ea', b='#f3a0bb', deep='#b5567a', far=126, w=13):
    """Vòng cài tóc, hai đầu cong xuống hai bên."""
    d = f'M{-far} 58C{-far*.94:.0f} 6 {-far*.5:.0f}-26 0-26S{far*.94:.0f} 6 {far} 58'
    return soft(L(d, lg(a, b), w), 4, deep, .42, .85)
def taimeo():
    fur = lambda body, d=9, s=3: soft(body, d, '#8a6a86', .38, .85, fuzz=6, grain=.05, seed=s)
    ear = lambda s: T(s*82, -26, 1, fur(P(mx('M-54 34C-52-16-30-70-4-90 4-96 12-94 18-86 42-56 56-10 54 36 30 50-32 50-54 34Z', s), lg('#ffffff', '#f3e6ee'))) + soft(P(mx('M-30 28C-28-8-14-46 0-60 5-64 9-62 13-56 28-34 34-4 32 28 14 36-16 36-30 28Z', s), lg('#ffdbe3', '#ff9db4')), 5, '#b5567a', .34, .6), s*16)
    return shadow(band() + mirror(ear) + mirror(lambda s: T(s*66, 6, .3, M.bow('#ffe3ea', '#f58fb0', '#b5567a'), s*12)))
def taitho():
    fur = lambda body, d=9, s=3: soft(body, d, '#a8809a', .36, .9, fuzz=5, grain=.05, seed=s)
    pink = lambda d: blur(P(d, '#ffb4c8', o=.85), 1.8)
    up = T(-58, 0, 1, fur(P('M-34 34C-46-30-44-120-14-166-4-180 12-178 20-164 44-118 42-30 32 34 14 46-16 46-34 34Z', lg('#ffffff', '#f7e6ec')), 10) + pink('M-15 20C-22-30-20-104-4-142 2-150 8-148 12-138 26-100 24-30 15 20 6 28-6 28-15 20Z'), -12)
    low = T(58, 0, 1, fur(P('M-32 34C-42-20-40-74-20-104-6-122 26-118 34-98 44-70 40-14 32 34 14 46-14 46-32 34Z', lg('#ffffff', '#f7e6ec')), 10) + pink('M-15 20C-20-20-20-66-8-86 2-96 16-92 18-80 24-56 22-14 15 20 6 28-6 28-15 20Z')
            + fur(P('M-30-84C-24-122 16-138 50-120 88-100 110-56 104-24 100-6 80-6 68-24 52-46 24-62-4-62-20-62-32-70-30-84Z', lg('#ffffff', '#f3dfe7')), 9, 6), 12)
    return shadow(band('#ffffff', '#ecd9e2', '#a8809a') + up + low)
def taigau():
    fur = lambda body, d=9, s=3: soft(body, d, '#7c4326', .42, .5, fuzz=7, grain=.12, seed=s)
    ear = lambda s: fur(C(s*92, -30, 50, rg('#efc79f', '#c98f63'))) + soft(C(s*90, -24, 28, rg('#ffe6d6', '#f2b9a0')), 6, '#a65a48', .34, .45, fuzz=3)
    return shadow(band('#e9bd94', '#b9794c', '#7c4326') + mirror(ear))
def muimeo():
    whisk = lambda s: ''.join(L(mx(d, s), '#5b3a42', 5.4, .92) for d in ('M58-8C88-20 122-26 156-24', 'M60 12C94 10 126 12 160 20', 'M56 32C84 40 112 52 136 66'))
    return shadow(mirror(whisk), 2, 3, '#ffffff', .5) + shadow(soft(P('M-26-14C-26-28 26-28 26-14 26 4 10 18 0 20-10 18-26 4-26-14Z', rg('#ffc3cf', '#f2708f')), 5, '#a8385c', .45, .8) + shine(-8, -13, 9, 4, -12, .85, 1.4) + L('M0 20V32', INK, 5) + L('M-26 30Q-14 46 0 32 14 46 26 30', INK, 5), 3, 4)
def mahong():
    one = lambda s: blur(E(s*122, 0, 54, 36, '#ff7d9f', o=.62), 12) + blur(E(s*122, 2, 32, 20, '#ff6a92', o=.4), 7) + ''.join(L(f'M{s*122+x+7}-13L{s*122+x-7} 13', '#ff5d88', 5, .8) for x in (-21, 0, 21)) + T(s*122-30, -20, .2, M.heart('#ffffff', '#ffe3ec', '#e58aa8'), -14)
    return mirror(one)
HEART = 'M0 46C-60 8-54-42-24-42-9-42-3-32 0-24 3-32 9-42 24-42 54-42 60 8 0 46Z'
def specs(lens, k, dx, tint, rim, deep, bar, gleam=.55):
    """Kính: hai tròng cách nhau dx, viền rim, cầu kính, hai càng ngắn."""
    glass = lambda s: T(s*dx, 0, k, P(mx(lens, s), lg(*tint), o=.62 if gleam > .4 else .94) + clip(mx(lens, s), ''.join(P(f'M{x}-60L{x+w}-60L{x+w-52} 60L{x-52} 60Z', '#ffffff', o=o) for x, w, o in ((-2, 13, gleam), (20, 6, gleam*.8)))))
    edge = lambda s: T(s*dx, 0, k, f'<path d="{mx(lens, s)}" fill="none" stroke="{lg(*rim)}" stroke-width="{12/k:.1f}" stroke-linejoin="round"/>')
    return shadow(mirror(glass) + soft(bar + mirror(edge), 4, deep, .45, .85), 5, 6)
def kinhtim():
    bar = L('M-30-20Q0-40 30-20', '#ff7ea8', 12) + mirror(lambda s: L(f'M{s*160}-34L{s*190}-46', '#ff7ea8', 13))
    return specs(HEART, 1.5, 88, ('#ffb6d0', '#ff5c93'), ('#ffb9d0', '#f5588c'), '#a82a5e', bar)
def kinhram():
    lens = 'M-66-34C-40-46 32-48 60-40 74-35 76-14 70 8 60 38 38 52 4 52-36 52-56 34-66 4-70-12-74-28-66-34Z'
    bar = L('M-24-22Q0-36 24-22', '#4a3a50', 14) + mirror(lambda s: L(f'M{s*156}-34L{s*186}-40', '#4a3a50', 14))
    return specs(lens, 1.04, 88, ('#6d5a78', '#2b2033'), ('#6a5570', '#382a40'), '#120a18', bar, .3)
GOLD = ('#fff4c2', '#f3b84c'); AMBER = '#a8641a'
def vuongmien():
    gem = lambda x, y, r, a, b, d: T(x, y, 1, soft(C(0, 0, r, rg(a, b)), r*.36, d, .45, .8) + C(-r*.3, -r*.36, r*.24, '#ffffff', o=.95))
    body = soft(P('M-122 44C-124 4-132-38-140-62-116-48-92-30-70-22-64-56-34-92 0-112 34-92 64-56 70-22 92-30 116-48 140-62 132-38 124 4 122 44 70 62-70 62-122 44Z', lg('#fff6cf', '#f0b044')), 9, AMBER, .46, .8)
    rim = soft(P('M-126 34C-72 54 72 54 126 34 130 46 130 58 126 68 72 88-72 88-126 68-130 58-130 46-126 34Z', lg('#fff3c4', '#eda83c')), 5, AMBER, .44, .85)
    pearls = ''.join(T(x, y, 1, TEN.bead(0, 0, r, '#ffffff', '#ffe3ec')) for x, y, r in ((-142, -72, 13), (0, -124, 16), (142, -72, 13)))
    return shadow(body + rim + pearls + T(0, -22, .72, M.heart('#ffb9cc', '#f04f82', '#a01e52')) + gem(-66, 10, 9, '#d9f0ff', '#7fbdf0', '#2a5f9a') + gem(66, 10, 9, '#d9f0ff', '#7fbdf0', '#2a5f9a') + gem(0, 63, 11, '#ffd7e4', '#f27aa4', '#a01e52') + ''.join(gem(x, y, 7, '#ffffff', '#ffe1c4', AMBER) for x, y in ((-42, 60), (42, 60), (-82, 53), (82, 53))) + twinkle(92, -78, .5, '#fff3bd') + twinkle(-84, -88, .36, '#fff3bd'))
def vonghoa():
    y = lambda x: (x/150)**2*62-24
    back = ''.join(T(x, y(x), s, body, r) for x, s, body, r in ((-150, .62, M.sprig(4), -128), (150, .62, M.sprig(4), 128), (-104, .62, M.sprig(4), -62), (104, .62, M.sprig(4), 62), (-52, .54, M.sprig(4), -30), (52, .54, M.sprig(4), 30), (-24, .6, M.lavender(), -14), (30, .6, M.lavender(), 18), (-128, .62, M.baby(4), -60), (126, .62, M.baby(9), 62), (0, .62, M.baby(6), 0)))
    front = T(-118, y(118)+4, .62, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + T(118, y(118)+4, .62, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + T(-62, y(62), .78, M.rose('#fff1df', '#ffd3b0', '#e8976a')) + T(62, y(62), .78, M.rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + T(0, y(0)-2, 1.02, M.rose())
    dots = ''.join(T(x, y(x)+dy, s, M.daisy()) for x, dy, s in ((-34, 22, .5), (36, 22, .52), (-92, 16, .5), (92, 16, .46), (-152, 6, .46), (152, 6, .46), (-28, -30, .42), (34, -30, .4)))
    return shadow(back + front + dots, 5, 6, '#4a4a5a', .26)
def haoquang():
    ring = lambda w, c, o=1: f'<ellipse rx="112" ry="30" fill="none" stroke="{c}" stroke-width="{w}" opacity="{o}"/>'
    return blur(ring(30, '#ffe08a', .55), 9) + soft(ring(16, lg('#fffbe0', '#ffc94f')), 5, AMBER, .4, .9) + blur(ring(4, '#ffffff', .8), 1.6) + twinkle(-128, -26, .62, '#fff3bd') + twinkle(126, -30, .5, '#fff3bd') + twinkle(8, -52, .42, '#fff3bd')
def canhtt(): return T(34, 14, 1.3, M.angel()) + f'<g transform="scale(-1 1)">{T(34, 14, 1.3, M.angel())}</g>'
def nonla():
    cone = 'M-160 56C-116 22-34-66-8-94-3-100 3-100 8-94 34-66 116 22 160 56 96 84-96 84-160 56Z'
    rings = ''.join(L(f'M{-160*t-6:.0f} {-96+152*t:.0f}Q0 {-96+152*t+44*t:.0f} {160*t+6:.0f} {-96+152*t:.0f}', '#b98548', 2.4, .42) for t in (.16, .28, .4, .52, .64, .76, .88)); ribs = ''.join(L(f'M0-98L{x} {72-abs(x)*.11:.0f}', '#c99a5c', 2, .34) for x in range(-150, 160, 25))
    return shadow(soft(P(cone, lg('#fff6dc', '#e8c283')) + clip(cone, rings + ribs) + clip(cone, blur(P('M60-60L170 60 60 100Z', '#a8733a', o=.28), 12)), 8, '#8a5a24', .42, .75) + soft(L('M-160 56C-96 84 96 84 160 56', '#f3d9a2', 7), 2.4, '#8a5a24', .4, .8) + shine(-46, -10, 9, 46, 40, .5, 7), 6, 7)
def munoel():
    wool = lambda body, d=8, s=4: soft(body, d, '#8f7aa6', .34, .95, fuzz=8, seed=s)
    hat = soft(P('M-86 42C-90-26-34-78 28-76 90-74 130-28 134 24 132 38 112 40 106 24 101 8 94 0 80 2L88 42Z', lg('#ff9aa2', '#e4485e')), 11, '#8c1530', .5, .55, grain=.07) + blur(L('M84 2C66-16 44-26 16-26', '#a81f3a', 8, .35), 3.4)
    brim = wool(P('M-104 40C-106 14-84 6-68 8-30-4 30-4 68 8 84 6 106 14 104 40 106 62 84 70 68 64 30 52-30 52-68 64-84 70-106 62-104 40Z', lg('#ffffff', '#f1eaf6')), 9, 5)
    return shadow(hat + brim + T(120, 40, .92, M.pompom('#ffffff', '#ece3f2', seed=9)))
def sung():
    horn = soft(mirror(lambda s: L(mx('M52 8C58-30 80-52 86-96M66-36C88-42 112-50 128-74M78-62C64-76 56-92 57-110', s), '#d8b189', 17)), 6, '#7c4a2a', .45, .7)
    ear = lambda s: soft(P(mx('M94 22C118-6 156-12 170 4 168 28 134 46 104 44Z', s), lg('#e2b48c', '#bd8558')), 6, '#6e3a22', .42, .5, fuzz=6, grain=.12, seed=6) + blur(P(mx('M112 22C126 6 148 2 156 10 152 24 132 34 116 34Z', s), '#ffc7b8', o=.85), 1.8)
    return shadow(band('#e2b48c', '#a96d40', '#6e3a22') + mirror(ear) + horn + T(0, -18, .74, M.holly()))
def rau():
    wool = lambda body, d=8, s=4: soft(body, d, '#8f7aa6', .34, .95, fuzz=8, seed=s)
    beard = wool(P('M-84-70C-110-30-104 20-68 44-55 68-26 62 0 76 26 62 55 68 68 44 104 20 110-30 84-70 78-40 59-22 34-24 15-30-15-30-34-24-59-22-78-40-84-70Z', lg('#ffffff', '#f0e9f5')), 11)
    curls = ''.join(blur(L(d, '#b9a8cc', 4.4, .42), 1.8) for d in ('M-66 0C-57 18-43 28-30 30', 'M66 0C57 18 43 28 30 30', 'M-18 36C-9 46 9 46 18 36'))
    stache = wool(mirror(lambda s: P(mx('M0-20C10-36 36-36 52-22 63-13 76-18 82-26 80 4 48 16 24 6 8 0 0-6 0-20Z', s), '#ffffff')), 6, 7)
    return shadow(beard + curls + stache)
def musn():
    cone = 'M-70 80L-9-86C-5-97 5-97 9-86L70 80C34 98-34 98-70 80Z'
    dots = ''.join(C(x, y, r, c, o=.95) for x, y, r, c in ((-4, -48, 9, '#fff3bd'), (-24, 0, 12, '#ffffff'), (18, -14, 9, '#d5ecff'), (4, 34, 13, '#fff3bd'), (-44, 46, 10, '#d5ecff'), (42, 40, 11, '#ffffff'), (-14, 74, 10, '#ffffff'), (32, 78, 9, '#d5ecff')))
    frill = ''.join(T(x, 84-abs(x)*.1, .42, M.pompom('#ffffff', '#ffdbe6', seed=i+3)) for i, x in enumerate((-66, -40, -13, 13, 40, 66)))
    return shadow(soft(P(cone, lg('#ffc3d6', '#f577a3')) + clip(cone, dots), 9, '#a82a5e', .42, .7) + frill + T(0, -98, .86, M.pompom('#fff6d8', '#ffd36a', seed=4)))

# ---------- Thú bông ----------
def dinohead(a='#c9f0cf', b='#7cc99a', deep='#2f7a5a'):
    skin = lambda body, d=11, s=3: soft(body, d, deep, .4, .65, fuzz=4, grain=.06, seed=s); spike = lambda x, y, k, r: T(x, y, k, soft(P('M-20 12C-14-10-6-28 0-32 6-28 14-10 20 12Z', lg('#ffe6ae', '#ffb56e')), 5, '#c9741a', .4, .75), r)
    head = skin(P('M0-96C44-96 74-72 80-38 104-26 116 0 112 26 108 60 62 78 0 78S-108 60-112 26C-116 0-104-26-80-38-74-72-44-96 0-96Z', rg(a, b, .42, .16, 1)))
    return shadow(spike(-40, -86, .9, -26) + spike(40, -86, .9, 26) + spike(0, -98, 1.15, 0) + head + soft(E(0, 40, 84, 31, lg('#e3f8df', '#bfe8c6')), 6, deep, .14, .7) + mirror(lambda s: C(s*15, 22, 4, '#3f7a5e')) + eyes(56, -20, 10) + blush(84, 12, 14) + smile(40, 8.6))
def ech(a='#d6f3c0', b='#8fd07c', deep='#3f7a3a'):
    skin = lambda body, d=11, s=3: soft(body, d, deep, .4, .65, fuzz=4, grain=.06, seed=s)
    eye = lambda s: skin(C(s*56, -62, 36, rg(a, b)), 8, 6) + soft(C(s*56, -62, 23, '#fffdf4'), 4, deep, .2, .7) + E(s*55, -60, 12, 14, INK) + C(s*55+4.6, -66, 4.6, '#ffffff') + C(s*55-4, -53, 2.2, '#ffffff', o=.8)
    head = skin(P('M0-58C70-58 116-28 114 16 110 62 60 82 0 82S-110 62-114 16C-116-28-70-58 0-58Z', rg(a, b, .42, .16, 1)))
    return shadow(mirror(lambda s: skin(C(s*56, -62, 36, rg(a, b)), 8, 6)) + head + mirror(eye) + mirror(lambda s: C(s*12, 4, 3.4, deep, o=.7)) + blush(76, 22, 17) + L('M-34 26Q-17 44 0 32 17 44 34 26', INK, 5))

# ---------- Tim và nơ ----------
RED = ('#ffb0b0', '#e2485c', '#8c1530'); PINK = ('#ffd3df', '#ff8fb1', '#d0487a'); CREAM = ('#fffafb', '#ffd5e0', '#e58aa8')
def tim(): return shadow(T(0, 0, 2.2, M.heart(*PINK)), 7, 8)
def timdo(): return shadow(T(0, 0, 2.2, M.heart(*RED)), 7, 8)
def chumtim(): return shadow(T(-46, 26, 1.5, M.heart(*PINK), -16) + T(52, 10, 1.16, M.heart(*RED), 16) + T(4, -58, .82, M.heart(*CREAM), -4) + T(86, -56, .46, M.heart(*PINK), 22) + T(-88, -50, .5, M.heart(*RED), -26), 5, 6)
def bongtim():
    string = L('M0 62C10 86-12 104 2 132 12 154-4 166 0 184', '#e58aa8', 4, .9)
    return shadow(string + soft(P('M-9 66L0 52 9 66Z', '#f0668e'), 2, '#a01e52', .4, .6) + soft(P('M0 60C-84 6-76-66-36-70-16-72-5-60 0-46 5-60 16-72 36-70 76-66 84 6 0 60Z', rg('#ffb9cc', '#f0557f', .34, .22, 1)), 11, '#a01e52', .42, .75) + shine(-38, -38, 13, 20, 24, .85, 3) + blur(L('M56-14C48 6 32 22 18 32', '#ffffff', 6, .4), 3), 6, 8)
def moi():
    lip = '#ee4470'; rng = random.Random(11)
    top = 'M-92 0C-70-26-46-48-26-46-14-45-6-36 0-32 6-36 14-45 26-46 46-48 70-26 92 0 60-8 30-10 0-6-30-10-60-8-92 0Z'; low = 'M-88 6C-56 2-28 6 0 8 28 6 56 2 88 6 66 44 34 60 0 60S-66 44-88 6Z'
    def lines(path, ys, ye):
        out = ''
        for x in range(-84, 88, 7):
            u, v = x+rng.uniform(-2, 2), rng.uniform(0, .45); out += L(f'M{u:.0f} {ys+(ye-ys)*v:.0f}Q{u*1.12+rng.uniform(-3, 3):.0f} {(ys+ye)/2:.0f} {u*1.2:.0f} {ys+(ye-ys)*rng.uniform(.6, 1):.0f}', '#ffffff', round(rng.uniform(1.4, 2.8), 1), round(rng.uniform(.28, .62), 2))
        return clip(path, blur(out, .5))
    return shadow(blur(P(top, lip, o=.95) + P(low, lip, o=.95), .9) + lines(top, -48, 0) + lines(low, 2, 60) + blur(E(-26, 24, 24, 6, '#ffffff', r=8, o=.42), 3), 3, 5, '#a01e52', .28)
def no2(): return TEN.no()
def sao(): return shadow(T(0, 0, 2, M.star()), 6, 8, '#8a5a2a', .3)
def laplanh(): return ''.join(blur(T(x, y, s*1.25, P('M0-20Q2-2 20 0Q2 2 0 20Q-2 2-20 0Q-2-2 0-20Z', '#ffe08a', o=.75)), 5*s/2.4) + twinkle(x, y, s, c) for x, y, s, c in ((-22, 10, 4, '#fffdf0'), (62, -52, 2.2, '#fff6d2'), (58, 62, 1.7, '#fffdf0'), (-82, -62, 1.4, '#fff6d2'), (-76, 74, 1.1, '#fffdf0')))

# ---------- Hoa lá ----------
def huongduong():
    ring = lambda n, r, w, h, t, a, b: ''.join(spin(P(f'M0 {-r+h*.5:.0f}C{-w} {-r+4} {-w*.7:.0f} {-r-h*.6:.0f} 0 {-r-h}C{w*.7:.0f} {-r-h*.6:.0f} {w} {-r+4} 0 {-r+h*.5:.0f}Z', lg(a, b)), t+i*360/n) for i in range(n))
    seeds = ''.join(C(round(math.cos(i*2.39996)*math.sqrt(i)*3.5, 1), round(math.sin(i*2.39996)*math.sqrt(i)*3.5, 1), 2.1, '#5b3a2a', o=.75) for i in range(96))
    leaves = T(-22, 40, 1.16, M.leaf(), 152) + T(28, 44, 1.1, M.leaf(), 34)
    return shadow(leaves + soft(ring(16, 44, 17, 46, 11, '#ffd95e', '#f5a52e'), 5, '#b5641a', .4, .7) + soft(ring(16, 40, 16, 38, 0, '#fff0a0', '#ffc540'), 5, '#b5641a', .4, .75) + soft(C(0, 0, 38, rg('#b98352', '#7a4a2c')), 7, '#3f2418', .5, .5) + seeds, 6, 8)
def coboncanh():
    petal = lambda r: spin(soft(P('M0 2C-14-20-54-30-52-60-50-88-14-90 0-68 14-90 50-88 52-60 54-30 14-20 0 2Z', lg('#dcf5c8', '#79c28a', 0, 1)), 7, '#2f7a4a', .42, .75) + blur(L('M0-16V-50M0-26L-20-44M0-26L20-44', '#ffffff', 3.4, .55), 1.1), r)
    return shadow(soft(L('M2 6C16 46 8 80 36 106', '#7cc48a', 10), 3, '#2f7a4a', .4, .6) + C(0, 0, 15, '#6fb884') + ''.join(petal(r) for r in (0, 90, 180, 270)) + blur(C(0, 0, 7, '#4f9f68', o=.7), 3), 6, 7, '#2a5a3a', .3)
def buom():
    side = T(6, 0, 1.5, M.wing()); body = soft(P('M0-44C8-44 9-20 8 6 7 34 4 52 0 56-4 52-7 34-8 6-9-20-8-44 0-44Z', lg('#8a6ab0', '#5a3f86')), 3, '#2a1a4a', .4, .7) + L('M-3-42C-10-62-20-70-32-72M3-42C10-62 20-70 32-72', '#6a4a96', 4) + C(-33, -73, 5, '#ff9fc6') + C(33, -73, 5, '#ff9fc6')
    return shadow(spin(side + f'<g transform="scale(-1 1)">{side}</g>' + body, 10), 6, 7)

# ---------- Ăn uống ----------
def trasua():
    cup = 'M-62-66H62L48 92C47 104 38 110 28 110H-28C-38 110-47 104-48 92Z'; rng = random.Random(7); spots = [(-30, 88), (-12, 92), (8, 90), (27, 87), (-38, 70), (-20, 72), (0, 74), (19, 71), (37, 68), (-28, 53), (10, 55), (30, 50)]
    tea = soft(P(cup, lg('#ffe9d2', '#e8b48a')) + clip(cup, blur(P('M-70-70H70V-30C30-10-30-50-70-20Z', '#fffaf2', o=.95), 6) + blur(L('M-46-10C-30 20-52 40-36 70M40-20C24 10 50 30 34 58', '#fff3e2', 13, .55), 6) + ''.join(soft(C(x, y, 10.5, rg('#7a4a3a', '#3f2220')), 3, '#1a0a08', .5, .5) + C(x-3.4, y-3.6, 2.4, '#ffffff', o=.7) for x, y in spots)), 9, '#8a4a2a', .36, .7)
    lid = soft(P('M-74-66C-76-76-70-82-60-82H60C70-82 76-76 74-66 72-58 66-56 60-56H-60C-66-56-72-58-74-66Z', lg('#ffffff', '#f3dfe6')), 4, '#a8809a', .34, .85) + soft(P('M-54-82C-50-112 50-112 54-82Z', lg('#ffffff', '#f7e9ee'), o=.9), 5, '#a8809a', .28, .85)
    straw = soft(L('M12-90L34-168', lg('#ffb6cd', '#f0668e'), 16), 4, '#a01e52', .42, .8)
    return shadow(straw + tea + lid + T(0, 14, .9, P('M0 40C-52 6-46-36-20-36-8-36-2-28 0-20 2-28 8-36 20-36 46-36 52 6 0 40Z', '#ffffff', o=.86)) + shine(-46, 10, 5, 44, 5, .7, 2), 6, 8)
def kem():
    cone = 'M-50 6H50L7 128C4 136-4 136-7 128Z'; grid = ''.join(L(f'M{x}-6L{x-70} 140M{-x}-6L{-x+70} 140', '#b9763a', 3, .5) for x in range(-60, 140, 22))
    def scoop(x, y, r, a, b, d):
        at = lambda u, v: f'{x+u*r:.1f} {y+v*r:.1f}'
        path = f'M{at(-1, .34)}C{at(-1.22, -.62)} {at(-.72, -1)} {at(0, -1)}S{at(1.22, -.62)} {at(1, .34)}C{at(1.16, .5)} {at(1.04, .84)} {at(.8, .8)}C{at(.7, 1.04)} {at(.42, 1.04)} {at(.32, .82)}C{at(.2, 1.1)} {at(-.16, 1.1)} {at(-.26, .82)}C{at(-.4, 1.04)} {at(-.68, 1.02)} {at(-.76, .78)}C{at(-1.04, .84)} {at(-1.16, .5)} {at(-1, .34)}Z'
        return soft(P(path, rg(a, b, .36, .22, .95)), 9, d, .38, .85, grain=.05) + blur(L(f'M{at(-.86, .5)}Q{at(0, .74)} {at(.86, .5)}', d, 3, .22), 2.4) + shine(x-r*.36, y-r*.52, r*.24, r*.13, -30, .6, 2)
    bits = ''.join(f'<g transform="translate({x} {y}) rotate({r})">{R(-6, -2.2, 12, 4.4, 2.2, c)}</g>' for x, y, r, c in ((-20, -98, 20, '#9fd6ff'), (22, -90, -30, '#fff0a0'), (0, -74, 50, '#ffffff'), (-30, -78, -20, '#fff0a0'), (32, -70, 24, '#9fd6ff')))
    return shadow(soft(P(cone, lg('#ffe2ae', '#dba05e')) + clip(cone, grid), 6, '#8a4a1a', .42, .65) + scoop(-27, -30, 41, '#fffaf0', '#ffdcb4', '#c98a4a') + scoop(29, -32, 41, '#ecfbe8', '#a0d9b0', '#3f8a5e') + scoop(1, -84, 45, '#fff0f5', '#ff9fbf', '#c0487a') + T(20, -138, .6, W.cherry(), 4) + bits, 6, 8)
def donut():
    ring = lambda r, h, f: f'<path fill-rule="evenodd" d="M{-r} 0A{r} {r*.94:.0f} 0 1 1 {r} 0A{r} {r*.94:.0f} 0 1 1 {-r} 0ZM{-h} 0A{h} {h*.92:.0f} 0 1 0 {h} 0A{h} {h*.92:.0f} 0 1 0 {-h} 0Z" fill="{f}"/>'
    ice = 'M-84 2C-88-52-46-80 0-80S88-52 84 2C80 18 70 14 64 26 56 42 44 34 34 48 22 62 10 50 0 56-14 64-24 50-36 48-50 48-52 34-64 28-76 24-82 16-84 2ZM-27-4C-28 14-14 22 0 22S28 14 27-4C26-20 14-28 0-28S-26-20-27-4Z'
    bits = ''.join(f'<g transform="translate({x} {y}) rotate({r})">{R(-8, -3, 16, 6, 3, c)}</g>' for x, y, r, c in ((-56, -26, 30, '#9fd6ff'), (-34, -54, -20, '#fff0a0'), (-4, -58, 40, '#ffffff'), (30, -54, 10, '#b8e8c0'), (56, -28, -40, '#fff0a0'), (62, 0, 20, '#9fd6ff'), (40, 26, -16, '#ffffff'), (8, 36, 30, '#fff0a0'), (-26, 32, -30, '#b8e8c0'), (-58, 8, 60, '#ffffff'), (46, -46, 70, '#ffffff'), (-50, -2, 0, '#b8e8c0')))
    return shadow(soft(ring(92, 26, rg('#ffe0ae', '#dc9a56')), 11, '#8a4a1a', .44, .6, grain=.05) + soft(f'<path fill-rule="evenodd" d="{ice}" fill="{lg("#ffc9da", "#ff8fb4")}"/>', 7, '#c0487a', .36, .9) + bits + shine(-46, -48, 20, 6, -36, .6, 3), 6, 8)

# ---------- Trời và biển ----------
def may():
    return T(0, 0, 1.5, M.cloud('#ffffff', '#dfe8ff', '#6a8ac0') + shut(20, 2, 8) + blush(36, 14, 9) + smile(12, 4.4, sw=2.6))
def ngoisaobien(): return T(0, 0, 1.3, W.starfish())
# ---------- Noel và năm mới ----------
def phao():
    rng = random.Random(8); bits = ''; tones = ('#ffc857', '#ff9fbf', '#9bc8f5', '#a6dcae', '#c4a8f2')
    for i in range(26):
        a, d = math.radians(-45+rng.uniform(-50, 50)), rng.uniform(46, 176); x, y, c = 26+math.cos(a)*d, -24+math.sin(a)*d, tones[i % 5]
        bits += C(round(x), round(y), 7, c) if i % 3 == 0 else f'<g transform="translate({x:.0f} {y:.0f}) rotate({rng.randrange(180)})">{R(-11, -4.4, 22, 8.8, 3.4, c)}</g>' if i % 3 == 1 else T(x, y, .3, M.heart('#ffd3df', '#ff8fb1', '#d0487a'), rng.uniform(-30, 30))
    wave = lambda n, amp, step: 'M0 0' + ''.join(f'Q{step*(i+.5):.0f} {amp*(1 if i % 2 else -1)} {step*(i+1):.0f} 0' for i in range(n))
    curls = ''.join(T(30, -26, 1, soft(L(wave(5, 24, 32), c, 8), 2.4, d, .34, .7), r) for r, c, d in ((-76, '#ff9fbf', '#b5305e'), (-46, '#ffd36a', '#a8641a'), (-14, '#9bc8f5', '#2a5f9a')))
    return shadow(curls + bits, 3, 4) + T(-24, 26, 1.3, M.popper())
def so2027(a='#fff4c8', b='#f0b24a', deep=AMBER):
    digit = {'2': 'M-24-34C-20-58 26-58 26-28 26-4-10 14-26 42H28', '0': 'M0-52C36-52 36 44 0 44S-36-52 0-52Z', '7': 'M-26-50H28C14-20 0 8-6 44'}
    one = lambda x, d, r, tone: T(x, 0, 1, soft(f'<path d="{digit[d]}" fill="none" stroke="{lg(*tone)}" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/>', 8, deep, .44, .85) + blur(f'<path d="{digit[d]}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".5" transform="translate(-4 -5)"/>', 2), r)
    return shadow(one(-126, '2', -6, (a, b)) + one(-42, '0', 4, ('#ffd9e4', '#f58fb0')) + one(42, '2', -3, (a, b)) + one(124, '7', 6, ('#ffd9e4', '#f58fb0')) + twinkle(-84, -72, .6, '#fff3bd') + twinkle(86, -78, .5, '#fff3bd') + twinkle(166, 40, .4, '#fff3bd'), 6, 8)

# ---------- Để viết lên ----------
def loinoi():
    return shadow(soft(P('M-128-64C-128-92-104-104-70-104H76C110-104 130-92 130-62V14C130 44 110 56 76 56H-28C-44 84-68 98-92 100-78 88-74 72-76 56-106 56-128 44-128 14Z', lg('#ffffff', '#fff1f5')), 8, '#c78aa6', .26, .9), 6, 9, '#43203a', .3)
def nghi():
    return shadow(soft(P('M-76 40C-116 44-134 8-112-16-128-48-94-74-68-62-56-96-10-102 8-78 34-104 82-92 84-58 118-60 138-24 114 0 128 32 96 58 68 42 50 66 10 66-4 48-28 66-62 62-76 40Z', lg('#ffffff', '#eef1ff')), 8, '#8a8ac0', .26, .9) + soft(C(-84, 74, 17, lg('#ffffff', '#eef1ff')), 4, '#8a8ac0', .3, .9) + soft(C(-112, 100, 10, lg('#ffffff', '#eef1ff')), 3, '#8a8ac0', .3, .9), 6, 9, '#2a2a4a', .28)
def note():
    paper = 'M-100-96H100V72L66 104H-100Z'
    return shadow(spin(soft(P(paper, lg('#fff8d2', '#ffe79a')), 5, '#c9941a', .22, .7) + clip(paper, ''.join(L(f'M-78 {y}H78', '#e8c65a', 2.6, .5) for y in (-42, -10, 22, 54))) + soft(P('M66 104C70 90 72 82 70 70 82 74 90 74 100 72Z', lg('#fffdf0', '#ffdf80')), 3, '#c9941a', .34, .7), -3) + T(0, -98, 1, spin(soft(P('M-44-14L42-18 46 12-40 17Z', '#ffb9cc', o=.86), 3, '#c0487a', .2, .6), -4)), 6, 9, '#5a4a20', .3)
def washi(a='#ffc3d6', b='#ffffff'):
    d = 'M-150-26L-142-18-150-10-142-2-150 6-142 14-150 26H150L142 18 150 10 142 2 150-6 142-14 150-26Z'
    hearts = ''.join(T(x, y, .26, P('M0 40C-52 6-46-36-20-36-8-36-2-28 0-20 2-28 8-36 20-36 46-36 52 6 0 40Z', b)) for i, x in enumerate(range(-130, 140, 26)) for y in ((-10,) if i % 2 else (11,)))
    return shadow(spin(P(d, a, o=.9) + clip(d, hearts) + P(d, lg('#ffffff', '#ff8fb1'), o=.16), -5), 3, 5, '#43203a', .24)
def ruybang(a='#ffd9e4', b='#f58fb0', deep='#b5567a'):
    tail = lambda s: soft(P(mx('M104 2L168 6 150 34 170 62 88 56Z', s), lg('#f7a6c0', '#e06a94')), 5, deep, .4, .6) + P(mx('M88 56L120 44V30L88 34Z', s), deep, o=.75)
    return shadow(mirror(tail) + soft(P('M-122-34C-60-50 60-50 122-34L120 44C60 28-60 28-120 44Z', lg(a, b)), 7, deep, .36, .85), 6, 8)
def muiten(c='#ff7ea8', deep='#b5305e'):
    return shadow(soft(L('M-98 44C-70-34 6-62 64-22', c, 17) + L('M26-54L72-18 24 14', c, 17), 5, deep, .4, .85), 4, 5)
def khoanh(c='#ff7ea8', deep='#b5305e'):
    return shadow(soft(L('M58-66C-6-96-128-70-132-6-136 58-30 84 46 74 112 64 142 22 128-20 114-62 40-86-26-72', c, 13), 4, deep, .4, .85), 4, 5)
def gachsong(c='#ff7ea8', deep='#b5305e'):
    return shadow(soft(L('M-136 0C-118-30-100-30-82 0S-46 30-28 0 8-30 26 0 62 30 80 0 116-30 136 0', c, 15), 4.4, deep, .4, .85), 4, 5)

GREY = ('#ffffff', '#cfd5e6', '#5a6488', '#aab3cc')
# nhóm: (mã, tên, [(mã hình, tên gọi, hình, bề rộng lúc vừa dán tính theo cạnh ảnh 1080)])
SETS = [
    ('deo', 'Đeo lên', [('taimeo', 'Tai mèo', taimeo, 460), ('taitho', 'Tai thỏ', taitho, 420), ('taigau', 'Tai gấu', taigau, 460), ('muimeo', 'Mũi mèo', muimeo, 420),
        ('mahong', 'Má hồng', mahong, 460), ('kinhtim', 'Kính tim', kinhtim, 470), ('kinhram', 'Kính râm', kinhram, 470), ('vuongmien', 'Vương miện', vuongmien, 380),
        ('vonghoa', 'Vòng hoa', vonghoa, 520), ('haoquang', 'Hào quang', haoquang, 400), ('canhtt', 'Cánh thiên thần', canhtt, 640), ('nonla', 'Nón lá', nonla, 560),
        ('munoel', 'Mũ Noel', munoel, 470), ('sung', 'Sừng tuần lộc', sung, 520), ('rau', 'Râu ông già Noel', rau, 400), ('musn', 'Mũ sinh nhật', musn, 260)]),
    ('tim', 'Tim và nơ', [('tim', 'Tim hồng', tim, 240), ('timdo', 'Tim đỏ', timdo, 240), ('chumtim', 'Chùm tim', chumtim, 320), ('bongtim', 'Bóng trái tim', bongtim, 230),
        ('no', 'Nơ hồng', M.bow, 360), ('no2', 'Nơ lụa', no2, 480), ('moi', 'Dấu môi', moi, 280), ('laplanh', 'Lấp lánh', laplanh, 320)]),
    ('thu', 'Thú bông', [('gau', 'Gấu bông', M.bear, 320), ('tho', 'Thỏ ngủ', M.bunny, 420), ('meo', 'Mèo vàng', W.cat, 320), ('meoxam', 'Mèo xám', lambda: W.cat(*GREY), 320),
        ('shiba', 'Cún shiba', W.shiba, 320), ('vit', 'Vịt vàng', M.duck, 320), ('ech', 'Ếch xanh', ech, 320), ('cu', 'Cú con', W.owl, 280),
        ('meodem', 'Mèo đêm', W.nightcat, 400), ('long', 'Khủng long', dinohead, 330), ('basung', 'Ba sừng', W.trike, 340), ('cavoi', 'Cá voi', W.whale, 400)]),
    ('hoa', 'Hoa lá', [('bohoa', 'Bó hoa', lambda: M.bunch(1), 400), ('hong', 'Hoa hồng', lambda: shadow(T(0, 0, 1.6, M.rose()), 6, 7), 240), ('cuc', 'Hoa cúc', lambda: shadow(T(0, 0, 2, M.daisy()), 6, 7), 230), ('huongduong', 'Hướng dương', huongduong, 290),
        ('tulip', 'Tulip cam', lambda: shadow(M.stem(1), 5, 6), 170), ('tulip2', 'Tulip tím', lambda: shadow(M.stem(2), 5, 6), 130), ('coboncanh', 'Cỏ bốn lá', coboncanh, 260), ('buom', 'Bướm', buom, 300)]),
    ('an', 'Ăn uống', [('dau', 'Dâu tây', lambda: T(0, 0, 1.8, M.berry()), 220), ('cherry', 'Anh đào', W.cherry, 240), ('banhkem', 'Bánh kem dâu', W.shortcake, 320), ('cupcake', 'Cupcake', W.cupcake, 240),
        ('trasua', 'Trà sữa', trasua, 220), ('suadau', 'Sữa dâu', W.milk, 200), ('kem', 'Kem ốc quế', kem, 220), ('donut', 'Donut', donut, 290)]),
    ('troi', 'Trời và biển', [('nang', 'Mặt trời', W.sunny, 320), ('trang', 'Trăng', M.moon, 260), ('may', 'Mây', may, 330), ('cauvong', 'Cầu vồng', W.rainbow, 440),
        ('khinhkhicau', 'Khinh khí cầu', W.hotair, 260), ('hanhtinh', 'Hành tinh', W.planet, 320), ('vo', 'Vỏ sò', W.shell, 250), ('saobien', 'Sao biển', ngoisaobien, 270)]),
    ('noel', 'Noel và năm mới', [('noel', 'Ông già Noel', M.santa, 340), ('tuanloc', 'Tuần lộc', M.deer, 340), ('nguoituyet', 'Người tuyết', W.snowman, 300), ('thong', 'Cây thông', W.firtree, 280),
        ('qua', 'Hộp quà', W.gift, 270), ('tat', 'Tất Noel', W.sock, 220), ('keo', 'Kẹo gậy', M.cane, 150), ('gung', 'Bánh gừng', M.ginger, 230),
        ('chuong', 'Chuông', M.bell, 240), ('ly', 'Cụng ly', M.glasses, 290), ('phao', 'Pháo giấy', phao, 330), ('so2027', 'Số 2027', so2027, 520)]),
    ('tet', 'Tết', [('lan', 'Đầu lân', W.lion, 360), ('de', 'Dê con', M.goat, 340), ('lixi', 'Lì xì', lambda: T(0, 0, 1.3, M.envelope()), 170), ('longden', 'Đèn lồng', M.lantern, 180),
        ('chung', 'Bánh chưng', W.chung, 260), ('dayphao', 'Dây pháo', W.crackers, 130), ('dao', 'Cành đào', lambda: M.twig(1), 560), ('mai', 'Cành mai', lambda: M.twig(2, M.APRICOT), 420)]),
    ('viet', 'Để viết lên', [('loinoi', 'Bong bóng lời', loinoi, 420), ('nghi', 'Bong bóng nghĩ', nghi, 420), ('note', 'Giấy nhớ', note, 380), ('ruybang', 'Ruy băng', ruybang, 520),
        ('washi', 'Băng dính', washi, 440), ('muiten', 'Mũi tên', muiten, 300), ('khoanh', 'Khoanh tròn', khoanh, 420), ('gachsong', 'Gạch chân', gachsong, 420)]),
]
SHEETS = {'dan1': ('deo', 'tim', 'thu', 'hoa'), 'dan2': ('an', 'troi', 'noel', 'tet', 'viet')}
SPARE = 1.0  # điểm ảnh của hình so với cỡ lúc vừa dán
CELL, ACROSS = 150, 11  # ô hình nhỏ trong bảng chọn, xếp theo đúng thứ tự trong SETS

async def render(page, make, wide):
    """Vẽ một hình, cắt sát, trả về ảnh rộng cỡ wide điểm ảnh (cao hơn rộng thì tính theo diện tích cho cân)."""
    async def shot(k, box):
        x, y, w, h = box; N.reset(); body = make(); px, py = math.ceil(w*k), math.ceil(h*k)
        await page.set_viewport_size({'width': max(px, 50), 'height': max(py, 50)})
        await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{py}" viewBox="{x} {y} {px/k} {py/k}"><defs>{"".join(N.DEFS.values())}</defs>{body}</svg>')
        return Image.open(io.BytesIO(await page.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': px, 'height': py}))).convert('RGBA')
    rough = await shot(.5, (-520, -520, 1040, 1040)); box = rough.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
    x, y, w, h = box[0]*2-520-3, box[1]*2-520-3, (box[2]-box[0])*2+6, (box[3]-box[1])*2+6
    return await shot(wide*SPARE/w, (x, y, w, h))

async def main(preview=None, only=()):
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(); made = {}
        for _, _, items in SETS:
            for name, label, make, wide in items:
                if only and name not in only: continue
                made[name] = (await render(page, make, wide), wide)
        await b.close()
    if preview:
        cols = min(8, len(made)); cell = 300; rows = math.ceil(len(made)/cols); sheet = Image.new('RGB', (cols*cell, rows*cell), '#9aa7b8')
        for i, (im, _) in enumerate(made.values()):
            im = im.copy(); im.thumbnail((cell-24, cell-24), Image.LANCZOS); sheet.paste(im, ((i % cols)*cell+(cell-im.width)//2, (i//cols)*cell+(cell-im.height)//2), im)
        return sheet.save(preview)
    spots, total = {}, 0
    for sheet_name, groups in SHEETS.items():
        width, gap, x, y, shelf = 2048, 4, 0, 0, 0; cells = [(n, made[n][0]) for g, _, items in SETS if g in groups for n, *_ in items]
        for name, im in sorted(cells, key=lambda c: -c[1].height):
            if x+im.width > width: x, y, shelf = 0, y+shelf+gap, 0
            spots[name] = (list(SHEETS).index(sheet_name), x, y, im.width, im.height); x += im.width+gap; shelf = max(shelf, im.height)
        sheet = Image.new('RGBA', (width, y+shelf))
        for name, im in cells: sheet.paste(im, spots[name][1:3])
        path = ROOT / f'www/img/{sheet_name}.webp'; sheet.save(path, quality=84, method=6, alpha_quality=92); total += path.stat().st_size; print(sheet_name, sheet.size, path.stat().st_size//1024, 'KB')
    order = [n for _, _, items in SETS for n, *_ in items]; small = Image.new('RGBA', (ACROSS*CELL, math.ceil(len(order)/ACROSS)*CELL))
    for i, name in enumerate(order):
        im = made[name][0].copy(); k = min((CELL-14)/im.width, (CELL-14)/im.height); im = im.resize((round(im.width*k), round(im.height*k)), Image.LANCZOS)
        small.paste(im, ((i % ACROSS)*CELL+(CELL-im.width)//2, (i//ACROSS)*CELL+(CELL-im.height)//2))
    path = ROOT / 'www/img/dan0.webp'; small.save(path, quality=74, method=6, alpha_quality=84); total += path.stat().st_size; print('dan0', small.size, path.stat().st_size//1024, 'KB')
    rows = [f"  ['{g}', '{label}', [" + ', '.join(f"['{n}', '{text}', {', '.join(map(str, spots[n]))}]" for n, text, *_ in items) + ']],' for g, label, items in SETS]
    (ROOT / 'www/js/stickmap.js').write_text('// Vị trí từng sticker trong img/dan1.webp và dan2.webp, do tools/dan.py ghi: [mã, tên, tấm thứ mấy, trái, trên, rộng, cao]. Rộng cũng là cỡ lúc vừa dán lên ảnh 1080.\n// ACROSS, DOWN: bảng hình nhỏ img/dan0.webp có mấy cột, mấy hàng; hình xếp theo đúng thứ tự bên dưới.\nexport const ACROSS = ' + str(ACROSS) + ', DOWN = ' + str(math.ceil(len(order)/ACROSS)) + ';\nexport const SHEETS = [' + ', '.join(f"'{n}'" for n in SHEETS) + '];\nexport const SETS = [\n' + '\n'.join(rows) + '\n];\n', encoding='utf-8')
    print(len(made), 'sticker,', total//1024, 'KB')
if __name__ == '__main__':
    args = sys.argv[1:]
    asyncio.run(main(args[1], args[2:]) if args[:1] == ['--xem'] else main())
