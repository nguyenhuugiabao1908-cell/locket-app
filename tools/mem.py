"""Bộ hình mềm (nhồi bông, lụa, kem, hoa): không viền trắng cắt dán, chỉ có bóng dịu và mặt phồng.
   Dùng cho khung caption và khung PhotoBooth mới. Mỗi hình nằm quanh gốc (0, 0), đơn vị là điểm ảnh trên khung 1080.
   Xem thử cả bộ:  python3 tools/mem.py /tmp/mem.png"""
import math, random
import nhan_dan as N
from nhan_dan import T, P, L, E, C, R, rg, lg, mirror

INK = '#5b3a42'  # nét mặt: nâu mận, dịu hơn đen

# --- chất liệu
def _filter(key, body, grow=45):
    k = f'm{abs(hash(key)) % 10**10}'
    N.DEFS[k] = f'<filter id="{k}" x="-{grow}%" y="-{grow}%" width="{100+2*grow}%" height="{100+2*grow}%" color-interpolation-filters="sRGB">{body}</filter>'
    return k
def soft(body, depth=9, dark='#8a3a5c', da=.32, la=.7, fuzz=0, grain=0, seed=3):
    """Mặt phồng: mép trên trái hắt sáng, mép dưới phải tối dần. fuzz: lông tơ ở mép. grain: sợi vải."""
    f = (f'<feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="{seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="{fuzz}" xChannelSelector="R" yChannelSelector="G" result="s"/>' if fuzz else '<feOffset in="SourceGraphic" result="s"/>')
    f += '<feColorMatrix in="s" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="a"/>'
    f += f'<feGaussianBlur in="a" stdDeviation="{depth}" result="b"/><feOffset in="b" dx="{-depth*.35:.2f}" dy="{-depth*.75:.2f}" result="b1"/><feComposite in="a" in2="b1" operator="out" result="lo"/><feFlood flood-color="{dark}" flood-opacity="{da}"/><feComposite in2="lo" operator="in" result="shade"/>'
    f += f'<feGaussianBlur in="a" stdDeviation="{depth*.55:.2f}" result="c"/><feOffset in="c" dx="{depth*.28:.2f}" dy="{depth*.55:.2f}" result="c1"/><feComposite in="a" in2="c1" operator="out" result="hi"/><feFlood flood-color="#fff" flood-opacity="{la}"/><feComposite in2="hi" operator="in" result="light"/>'
    layers = ['s', 'shade', 'light']
    if grain:
        f += f'<feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="{seed+4}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 .32 0 0 0 0 .14 0 0 0 0 .18 {grain*3:.2f} 0 0 0 {-grain*1.35:.2f}" result="g1"/><feComposite in="g1" in2="a" operator="in" result="g2"/>'
        layers.append('g2')
    f += '<feMerge>' + ''.join(f'<feMergeNode in="{n}"/>' for n in layers) + '</feMerge>'
    return f'<g filter="url(#{_filter((depth, dark, da, la, fuzz, grain, seed), f)})">{body}</g>'
def blur(body, r): return f'<g filter="url(#{_filter(("blur", r), f"<feGaussianBlur stdDeviation=\"{r}\"/>", 90)})">{body}</g>'
def shadow(body, dy=7, r=8, color='#43203a', o=.3): return f'<g filter="url(#{_filter(("drop", dy, r, color, o), f"<feDropShadow dx=\"0\" dy=\"{dy}\" stdDeviation=\"{r}\" flood-color=\"{color}\" flood-opacity=\"{o}\"/>")})">{body}</g>'
def clip(path, body):
    k = f'c{abs(hash(path)) % 10**10}'
    N.DEFS[k] = f'<clipPath id="{k}"><path d="{path}"/></clipPath>'
    return f'<g clip-path="url(#{k})">{body}</g>'
def shine(x, y, rx, ry, r=-28, o=.75, b=2.2): return blur(E(x, y, rx, ry, '#fff', o=o, r=r), b)

# --- mặt
def eyes(dx, y, r=6.5, c=INK): return mirror(lambda s: E(s*dx, y, r, r*1.12, c) + C(s*dx+r*.3, y-r*.42, r*.36, '#fff') + C(s*dx-r*.28, y+r*.42, r*.17, '#fff', o=.75))
def shut(dx, y, w=9, c=INK, sw=3.4): return mirror(lambda s: L(f'M{s*dx-w} {y}q{w} {w*.85} {2*w} 0', c, sw))
def blush(dx, y, r=12, c='#ff8fae', o=.55): return mirror(lambda s: blur(E(s*dx, y, r, r*.68, c, o=o), r*.22))
def smile(y, w=6.5, c=INK, sw=3): return L(f'M{-w*1.5} {y}q{w*.75} {w*.95} {w*1.5} 0q{w*.75} {w*.95} {w*1.5} 0', c, sw)

# --- lụa
def bow(a='#ffd3e0', b='#f38bb0', deep='#c9557f'):
    """Nơ lụa rộng 300, chưa có dải: hai dải buông do app vẽ để bay nhẹ."""
    f = lambda s: P(f'M{s*10}-8C{s*44}-64 {s*112}-92 {s*146}-70C{s*168}-54 {s*160} 26 {s*138} 50C{s*112} 72 {s*48} 40 {s*10} 14Z', lg(a, b))
    hollow = lambda s: P(f'M{s*26} 0C{s*54}-32 {s*98}-44 {s*112}-30C{s*122}-16 {s*114} 12 {s*98} 20C{s*78} 28 {s*48} 14 {s*26} 4Z', lg(deep, b, 1 if s > 0 else 0, 1), o=.62)
    folds = lambda s: blur(L(f'M{s*22}-14C{s*56}-52 {s*104}-72 {s*140}-58', '#fff', 7, .75), 2.6) + blur(L(f'M{s*30} 12C{s*62} 36 {s*104} 48 {s*132} 40', '#fff', 5, .5), 2.2) + blur(L(f'M{s*130}-46C{s*142}-18 {s*140} 16 {s*126} 38', deep, 5, .32), 3) + L(f'M{s*20} 2C{s*54} 8 {s*92} 26 {s*122} 24', deep, 2, .22)
    knot = P('M-20-24C-8-32 8-32 20-24 28-10 28 12 20 26 8 33-8 33-20 26-28 12-28-10-20-24Z', lg('#ffe3ec', b)) + blur(L('M-9-22C-13-6-13 10-9 24M8-22C12-6 12 10 8 24', deep, 3, .4), 1.2) + blur(L('M-1-24C-3-8-3 8-1 22', '#fff', 5, .8), 1.8)
    return shadow(soft(mirror(f), 9, deep, .42, .8) + mirror(hollow) + mirror(folds) + soft(knot, 6, deep, .4, .8))

# --- thú nhồi bông
def bunny():
    """Thỏ trắng nằm ngủ, rộng 320, cằm gác lên hai chân trước."""
    fur = lambda d, **k: soft(P(d, rg('#ffffff', '#fbeef2', .4, .2, 1)), 11, '#b07a9a', .34, .9, fuzz=5, grain=.05, **k)
    body = fur('M-40 62C-48-6 4-62 72-60 132-58 160-14 156 26 154 54 136 66 112 66H-20C-32 66-39 66-40 62Z')
    tail = soft(C(150, 24, 24, rg('#ffffff', '#fdf3f6')), 6, '#b07a9a', .3, .9, fuzz=9, seed=8)
    far = soft(P('M-20-34C2-62 62-74 84-58 96-46 76-30 44-26 18-22-8-18-20-34Z', rg('#ffffff', '#f7e6ec')), 7, '#b07a9a', .32, .9, fuzz=4) + blur(P('M2-38C22-54 58-60 70-52 72-44 52-38 32-34 14-32 4-32 2-38Z', '#ffb9cd', o=.75), 1.6)
    near = soft(P('M-108-30C-136-34-160-6-158 30-156 52-142 58-132 46-118 28-104 6-92-12Z', rg('#ffffff', '#f7e6ec')), 7, '#b07a9a', .32, .9, fuzz=4) + blur(P('M-112-18C-130-18-146 4-146 28-140 38-130 24-120 10-114 2-106-8-112-18Z', '#ffb9cd', o=.75), 1.6)
    head = fur('M-54-46C-6-46 22-20 22 16 22 50-10 66-54 66S-130 50-130 16C-130-20-102-46-54-46Z', seed=5)
    face = T(-54, 14, 1, shut(33, 2, 10) + blush(47, 18, 13) + P('M-5.5 13Q0 10 5.5 13 5 19 0 21-5 19-5.5 13Z', '#f48aa6') + smile(24, 5, sw=2.8))
    paws = ''.join(soft(E(x, 62, 25, 14, rg('#ffffff', '#fdf0f4')), 5, '#b07a9a', .3, .9, fuzz=3) for x in (-84, -28))
    return shadow(tail + body + far + near + head + face + paws)
def bear(a='#e9bd94', b='#c98f63'):
    """Đầu gấu bông, rộng 210. Hai tay vẽ riêng (paw)."""
    fur = lambda body, d=11, s=3: soft(body, d, '#7c4326', .42, .5, fuzz=7, grain=.12, seed=s)
    ear = lambda s: fur(C(s*74, -62, 36, rg(a, b)), 8, 6) + soft(C(s*73, -58, 20, rg('#ffe2cf', '#f2b9a0')), 5, '#a65a48', .35, .4, fuzz=3)
    head = fur(P('M0-84C66-84 108-44 106 10 104 62 62 86 0 86S-104 62-106 10C-108-44-66-84 0-84Z', rg('#f3cfa9', b, .4, .22, .95)))
    muzzle = soft(E(0, 34, 46, 34, rg('#fff8ee', '#fbe3c9')), 7, '#a65a48', .3, .8, fuzz=3, grain=.05)
    return shadow(mirror(ear) + head + muzzle + eyes(43, 2, 8.5) + blush(68, 32, 15) + P('M-14 18C-14 9 14 9 14 18 14 28 4 34 0 34S-14 28-14 18Z', rg('#8a5648', '#5b3a42')) + shine(-4, 17, 5, 2.6, -14, .8, 1) + L('M0 34V41', INK, 3) + smile(41, 7))
def paw(a='#efc79f', b='#c98f63'):
    """Tay gấu nhìn từ trước, đầu tay hướng xuống."""
    return shadow(soft(P('M-30-40C-30-62 30-62 30-40L34 12C34 40 18 50 0 50S-34 40-34 12Z', rg(a, b, .4, .15, 1)), 9, '#7c4326', .42, .5, fuzz=7, grain=.12) + ''.join(blur(L(f'M{x} 44V31', '#8a5232', 3.4, .5), .8) for x in (-11, 11)), 5, 6)
def arm():
    """Tay gấu giơ lên vẫy, vai ở gốc, bàn tay hướng lên."""
    return shadow(soft(P('M-26 10C-34-30-38-70-30-104-22-128 22-128 30-104 38-70 34-30 26 10 14 24-14 24-26 10Z', rg('#efc79f', '#c98f63', .4, .15, 1)), 9, '#7c4326', .42, .5, fuzz=7, grain=.12) + ''.join(blur(L(f'M{x} -120V-106', '#8a5232', 3.4, .5), .8) for x in (-10, 10)), 5, 6)
def foot():
    """Bàn chân gấu nhìn thẳng, có đệm thịt."""
    pads = soft(E(0, 9, 19, 16, rg('#ffe2cf', '#f2b0a0')) + ''.join(E(x, y, 6.6, 7.6, rg('#ffe2cf', '#f2b0a0')) for x, y in [(-19, -14), (0, -21), (19, -14)]), 3.4, '#a65a48', .35, .5)
    return shadow(soft(E(0, 0, 40, 38, rg('#efc79f', '#c98f63', .4, .18, 1)), 9, '#7c4326', .42, .5, fuzz=7, grain=.12) + pads, 5, 6)
def cloud(a='#ffffff', b='#e3dcff', deep='#7a6ac0'):
    return shadow(soft(P('M-70 34C-104 34-106-4-74-8-76-44-30-56-8-32 8-56 56-46 56-12 92-16 98 34 62 34Z', lg(a, b)), 9, deep, .3, .9), 6, 8, deep, .28)
def duck():
    """Vịt cao su nhìn nghiêng, đầu bên trái, rộng 190."""
    f = lambda d, s=10: soft(P(d, rg('#fff3b0', '#ffcf4a', .4, .2, 1)), s, '#d9812a', .5, .85)
    body = f('M-66 20C-60-6-30-14 0-10 34-6 58-10 78-34 96-30 100 6 88 34 76 62 40 72 4 72-38 72-70 56-66 20Z', 12)
    wing = f('M2 12C22 0 52 4 66 22 60 44 30 54 10 44-2 36-6 22 2 12Z', 7)
    head = f('M-46-88C-8-88 16-62 14-30 12 2-14 18-44 18S-100-4-100-36C-100-66-78-88-46-88Z', 12)
    beak = soft(P('M-92-34C-108-42-132-38-136-26-138-14-116-6-96-12-86-16-84-28-92-34Z', lg('#ffb45e', '#ff8436')), 5, '#c94f16', .4, .7) + L('M-132-24C-118-20-104-20-92-25', '#d9601f', 2.6, .7)
    tuft = f('M-50-84C-56-104-40-112-30-104-38-100-36-92-34-84Z', 4)
    return shadow(body + wing + tuft + head + beak + E(-58, -44, 7.5, 8.8, INK) + C(-55.5, -48, 2.8, '#fff') + blur(E(-40, -22, 12, 8, '#ff9d6b', o=.7), 2.6) + shine(-62, -72, 15, 7, -24, .75) + shine(22, -2, 13, 4, 6, .5))

# --- hoa
def rose(a='#ffe6ee', b='#ffb3c9', c='#ef7ba1', r=46):
    """Hoa mao lương nhiều lớp cánh."""
    out = ''
    for ring, (n, far, size, turn) in enumerate([(7, .60, .52, 0), (6, .42, .46, 26), (5, .25, .38, 10), (4, .12, .28, 40)]):
        tone = (a, b) if ring % 2 == 0 else ('#fff3f7', b)
        petals = ''.join(f'<g transform="rotate({turn+i*360/n:.1f}) translate(0 {-r*far:.1f})">{P(f"M0 {r*.34:.1f}C{-r*size:.1f} {r*.2:.1f} {-r*size:.1f} {-r*size*.8:.1f} 0 {-r*size*.78:.1f}C{r*size:.1f} {-r*size*.8:.1f} {r*size:.1f} {r*.2:.1f} 0 {r*.34:.1f}Z", lg(tone[0], tone[1]))}</g>' for i in range(n))
        out += soft(petals, 3.2, c, .5, .7)
    return out + soft(C(0, 0, r*.17, rg('#ffd9e6', c)), 2, c, .4, .5) + blur(L(f'M{-r*.09:.1f} {-r*.02:.1f}q{r*.09:.1f} {-r*.12:.1f} {r*.17:.1f} 0', '#fff', 2, .7), .6)
def daisy(r=34, petal=('#ffffff', '#fdeff3'), core=('#ffe48a', '#ffb93a')):
    petals = ''.join(f'<g transform="rotate({i*30})">{E(0, -r*.62, r*.17, r*.4, lg(petal[0], petal[1]))}</g>' for i in range(12))
    return soft(petals, 2.4, '#c78aa6', .42, .6) + soft(C(0, 0, r*.27, rg(*core)), 2.6, '#c9741a', .45, .7)
def tulip(a='#ffd9e4', b='#ff9db8', deep='#d9608a'):
    side = lambda s: P(f'M0 34C{s*-4} 30 {s*-34} 26 {s*-34}-6 {s*-34}-26 {s*-28}-38 {s*-24}-44 {s*-14}-36 {s*-4}-20 0 34Z', lg(a, b))
    return soft(mirror(side), 5, deep, .45, .7) + soft(P('M0 36C-20 32-24 6-20-14-16-32-6-44 0-48 6-44 16-32 20-14 24 6 20 32 0 36Z', lg('#ffeaf0', b)), 5, deep, .42, .8)
def lavender(a='#d9c8ff', b='#a98be6'):
    bits = ''.join(E(s*(9-abs(i-4)*.6), -70+i*11, 7.5-abs(i-4)*.45, 6.2, rg(a, b), r=s*28) for i in range(9) for s in (-1, 1)) + E(0, -78, 5, 7, rg(a, b))
    return L('M0 60C2 30-2 0 0-60', '#8fbf8f', 4) + soft(bits, 3, '#6a4bb0', .4, .7)
def leaf(n=1, a='#d3ecc8', b='#8fc29a'): return soft(P('M0 0C10-30 42-46 82-40 76-6 42 16 0 0Z', lg(a, b, 1, .4)), 4, '#3f7a56', .35, .6) + L('M8-4C28-14 48-24 70-32', '#fff', 2, .55)
def sprig(count=5, a='#cfe9d2', b='#8cbf9f'):
    """Nhánh bạch đàn mềm, gốc ở (0, 0), vươn lên trên."""
    leaves = ''.join(T(2-.5*i, -18-i*24, 1, soft(P(f'M0 0C{s*8}-16 {s*30}-22 {s*38}-10 {s*34} 6 {s*14} 10 0 0Z', lg(a, b, 1, .5)), 3, '#3f7a62', .32, .6)) for i in range(count) for s in (-1, 1))
    return L(f'M0 0C4-30-2-70 0 {-24*count-8}', '#8cb795', 3.6) + leaves + T(0, -24*count-4, 1, soft(P('M0 0C-10-8-8-24 0-30 8-24 10-8 0 0Z', lg(a, b)), 3, '#3f7a62', .32, .6))
def baby(seed=1, n=13, spread=44):
    """Hoa bi li ti."""
    rng = random.Random(seed); dots = [(rng.gauss(0, spread*.5), -abs(rng.gauss(spread*.9, spread*.42))) for _ in range(n)]
    return ''.join(L(f'M0 0Q{x*.3:.0f} {y*.5:.0f} {x:.0f} {y:.0f}', '#a9cfae', 1.8, .9) for x, y in dots) + soft(''.join(C(round(x), round(y), rng.uniform(4.2, 6.6), '#fffafc') for x, y in dots), 1.6, '#c78aa6', .4, .4)
def wing(a='#d9c6ff', b='#ff9fc6'):
    """Một bên cánh bướm (bên phải), thân ở gốc. App lật để vỗ cánh."""
    return soft(P('M2 6C12-34 44-60 66-50 82-42 72-8 40 6Z', lg(a, b, 1, 1)) + P('M2 6C26 4 56 12 54 32 50 52 18 46 2 14Z', lg(b, a, 1, 1)), 4, '#8a4b9a', .34, .7) + blur(P('M18-4C28-28 46-40 56-36 60-26 46-8 30-2Z', '#fff', o=.55), 2) + ''.join(C(x, y, r, '#fff', o=.85) for x, y, r in [(64, -36, 3.4), (66, -24, 2.6), (46, 30, 3)])

def bunch(side):
    """Bó hoa ở góc khung: 1 là góc dưới trái (to), 2 là góc trên phải (nhỏ). Gốc nằm ngay góc khung."""
    if side == 1:
        back = ''.join(T(x, y, s, sprig(n), r) for x, y, s, n, r in [(-24, -6, .92, 4, -62), (-6, -20, .86, 4, -18), (70, 26, .8, 4, 74), (6, 34, .74, 3, 152), (-34, 22, .72, 3, -112)])
        back += T(-34, -16, .86, lavender(), -40) + T(-10, -30, .84, lavender('#e6dbff', '#b9a0ee'), -4) + T(28, -18, .9, baby(4), 22) + T(-52, 18, .8, baby(9), -78) + T(92, 26, .8, baby(6), 60)
        front = T(96, 34, .74, leaf(), 12) + T(-58, 34, .6, leaf(), 158) + T(30, 48, .62, leaf(), 60)
        return shadow(back + front + T(74, 24, .84, rose('#fff1df', '#ffd3b0', '#e8976a')) + T(-44, 22, .74, rose('#f1e6ff', '#cdb4f5', '#8f6bd6')) + T(12, -4, 1.18, rose()) + T(48, -30, .66, daisy()) + T(118, 40, .56, daisy()) + T(-14, 48, .6, daisy()), 6, 7)
    back = ''.join(T(x, y, s, sprig(n), r) for x, y, s, n, r in [(6, -10, .82, 4, 40), (-26, -6, .7, 3, -52), (22, 18, .66, 3, 112)]) + T(16, -18, .82, lavender(), 18) + T(-6, -14, .8, baby(12), -12) + T(30, 4, .72, baby(15), 76)
    tul = T(-42, -26, .8, L('M2 34C8 60 26 74 44 84', '#8fbf8f', 5) + tulip(), -28)
    return shadow(back + tul + T(36, 20, .58, leaf(), 24) + T(-34, 12, .5, leaf(), 168) + T(4, 0, .96, rose('#fff0f4', '#ffc2d2', '#f088a8')) + T(44, -2, .62, rose('#fff1df', '#ffd3b0', '#e8976a')) + T(-24, 24, .58, daisy()) + T(28, 34, .44, daisy()), 6, 7)
def stem(kind):
    """Cành hoa mọc sau khung, gốc ở (0, 0)."""
    if kind == 1: return L('M0 0C-4-40 4-80 0-108', '#9cc79c', 6) + T(2, -10, .7, leaf(), -50) + T(-2, -22, .62, leaf('#d3ecc8', '#8fc29a'), 224) + T(0, -140, .86, tulip('#ffe3d2', '#ffb08f', '#d9734f'))
    return L('M0 0C6-36-4-70 0-96', '#9cc79c', 5.5) + T(0, -8, .6, leaf(), -40) + T(0, -122, .84, tulip('#efe4ff', '#bfa2f2', '#7a55c8'))

# --- bánh kem
def berry(r=1):
    seeds = ''.join(E(x, y, 1.9, 3.1, '#fff0b0', o=.9) for x, y in [(-17, -6), (0, -9), (17, -6), (-9, 7), (9, 7), (0, 21), (-18, 9), (18, 9)])
    return T(0, 0, r, shadow(soft(P('M0 38C-26 28-40 2-31-13-22-25 22-25 31-13 40 2 26 28 0 38Z', rg('#ff9aa8', '#ea3e62', .38, .2, 1)), 7, '#8c1238', .5, .75) + seeds + soft(P('M0-18C-10-8-18-7-27-12-24-21-16-24-10-24-7-30 7-30 10-24 16-24 24-21 27-12 18-7 10-8 0-18Z', lg('#b8e59a', '#69b45a')), 2.4, '#2f7a3a', .4, .6) + L('M0-24Q2-34 7-37', '#69b45a', 4) + shine(-15, -6, 5, 8, 18, .6, 1.6), 4, 4))
def swirl(a='#ffffff', b='#ffe6ee'):
    """Một bông kem tươi, chân rộng 84."""
    tiers = ''.join(soft(P(f'M{-w} {y}C{-w-6} {y-h} {-w*.4:.0f} {y-h*1.25:.0f} 0 {y-h*1.2:.0f}S{w+6} {y-h} {w} {y}C{w*.7:.0f} {y+h*.42:.0f} {-w*.7:.0f} {y+h*.42:.0f} {-w} {y}Z', lg(a, b)), 5, '#d18aa6', .38, .8) for w, y, h in [(40, 14, 26), (29, -6, 23), (18, -24, 20)])
    return tiers + soft(P('M-10-36C-8-52 2-60 6-64 10-54 12-44 9-36 4-31-6-31-10-36Z', lg(a, b)), 3, '#d18aa6', .34, .8)
def candle(a='#bfe3ff', b='#7fb8f0'):
    """Nến xoắn cao 84, chưa có lửa."""
    path = 'M-9-42Q-9-47-4-47H4Q9-47 9-42V40H-9Z'
    return soft(P(path, lg(a, b, 1, 0)) + clip(path, ''.join(P(f'M-14 {y}L14 {y-13}V{y-4}L-14 {y+9}Z', '#fff', o=.85) for y in range(-34, 60, 21))), 3.4, '#4a5fa0', .35, .6) + L('M0-47V-56', '#7a5a5a', 2.6)

# --- len, năm mới, bồn tắm
def pompom(a='#fff7f0', b='#f3d6cf', r=36, seed=2):
    rng = random.Random(seed); hairs = ''
    for i in range(420):
        t, d = rng.uniform(0, math.tau), math.sqrt(rng.random())*r*.94; x, y = math.cos(t)*d, math.sin(t)*d; n = r*rng.uniform(.16, .34); t += rng.uniform(-.5, .5)
        light = (x+y)/(2*r)*-1+.5; hairs += f'<path d="M{x:.1f} {y:.1f}l{math.cos(t)*n:.1f} {math.sin(t)*n:.1f}" stroke="{a if rng.random() < .35+light*.5 else b}" stroke-width="{r*.075:.1f}" stroke-linecap="round" opacity=".95"/>'
    return shadow(soft(C(0, 0, r*.86, rg(a, b)) + hairs, r*.26, '#8a3a4c', .4, .7), 5, 6)
def yarn(a='#ffd9e0', b='#ef8fa6', deep='#b84a68'):
    ball = 'M0-46A46 46 0 1 1 0 46A46 46 0 1 1 0-46Z'
    strands = ''.join(L(f'M-52 {y}Q0 {y-34} 52 {y+6}', '#fff', 2.2, .5) + L(f'M-52 {y+4.5}Q0 {y-29.5} 52 {y+10.5}', deep, 2, .32) for y in range(-26, 66, 10))
    band = P('M-30-44C-52-10-44 30-22 50L6 50C-20 24-24-14-2-50Z', lg(a, b, 1, 1)) + ''.join(L(f'M{x-30}-46C{x-50}-12 {x-44} 26 {x-22} 50', '#fff', 2.2, .5) + L(f'M{x-26}-46C{x-46}-12 {x-40} 26 {x-18} 50', deep, 2, .3) for x in (2, 12, 22))
    return shadow(soft(P(ball, rg(a, b)) + clip(ball, strands + band), 9, deep, .5, .7), 6, 7)
def needles():
    """Hai que đan gỗ bắt chéo, giữa ở gốc."""
    one = soft(P('M-3.6-96Q0-108 3.6-96L5 84H-5Z', lg('#ffe6c8', '#dba878', 1, 0)), 2, '#8a5232', .4, .6) + soft(C(0, 92, 12, rg('#fff3f6', '#f59ab4')), 4, '#b84a68', .45, .8)
    return shadow(T(0, 0, 1, one, 208) + T(0, 0, 1, one, 152), 5, 5)
def glasses():
    """Hai ly sâm panh cụng nhau, rộng 170."""
    bowl = 'M-24-70H24C26-30 16 4 0 8-16 4-26-30-24-70Z'
    one = L('M0 8V54', '#ffffff', 5, .85) + blur(E(0, 58, 24, 6, '#fff', o=.85), .8) + P(bowl, '#ffffff', o=.3) + clip(bowl, P('M-30-44Q-10-52 0-46T30-46V12H-30Z', lg('#ffe9a8', '#ffc25a'), o=.95) + blur(E(0, -46, 26, 5, '#fffbe6', o=.95), 1.4) + ''.join(C(x, y, r, '#fff', o=.85) for x, y, r in [(-10, -28, 2.6), (4, -16, 2.2), (9, -34, 3), (-3, -4, 1.8), (-6, -38, 1.8)])) + P(bowl, 'none', '#fff', 2.6, .8) + blur(L('M-16-62C-17-36-12-14-6-4', '#fff', 5, .8), 1.4)
    return shadow(T(-42, 6, 1, one, 15) + T(42, 6, 1, one, -15) + ''.join(T(x, y, s, P('M0-20Q2-2 20 0Q2 2 0 20Q-2 2-20 0Q-2-2 0-20Z', '#fff3bd')) for x, y, s in [(0, -92, 1), (-26, -104, .55), (24, -110, .6)]), 5, 6)
def popper():
    """Ống pháo giấy chĩa lên bên phải."""
    cone = 'M-58 52C-64 44-60 40-56 34L-2-34C8-40 40-6 34 6L-34 58C-44 64-52 60-58 52Z'
    stripes = ''.join(P(f'M{-70+i*26} {40-i*26}L{-58+i*26} {28-i*26}L{4+i*26} {90-i*26}L{-8+i*26} {102-i*26}Z', '#fff', o=.7) for i in range(4))
    return shadow(soft(P(cone, lg('#ffd6e6', '#f58fb8', 1, 0)) + clip(cone, stripes), 8, '#a13a6c', .42, .7) + soft(f'<g transform="rotate(45 16 -14)">{E(16, -14, 32, 11, "#fff3f8")}{E(16, -14, 24, 6.5, "#c95a8c", o=.75)}</g>', 3, '#a13a6c', .3, .6), 5, 6)
def star(a='#fff2b8', b='#ffc94d', r=40):
    pts = []
    for i in range(10): pts.append((math.sin(i*math.pi/5)*(r if i % 2 == 0 else r*.56), -math.cos(i*math.pi/5)*(r if i % 2 == 0 else r*.56)))
    d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'
    return soft(f'<path d="{d}" fill="{lg(a, b)}" stroke="{lg(a, b)}" stroke-width="{r*.36:.1f}" stroke-linejoin="round"/>', r*.2, '#c9741a', .42, .8)
def moon(a='#fffbe0', b='#ffd98a'): return shadow(soft(P('M30-92A96 96 0 1 0 92 36C70 58 26 54 4 26-18-4-8-60 30-92Z', lg(a, b, .6, 1)), 13, '#c98a3a', .42, .85), 6, 10, '#ffd98a', .5)
def tap():
    """Vòi sen cổ ngỗng màu vàng hồng, hai núm vặn, chân ở gốc."""
    m, lt = '#f2bca4', '#f9d8c8'
    knob = lambda s: L(f'M0-16H{s*34}', m, 10) + L(f'M{s*34}-16V-30', m, 9) + ''.join(E(s*34, -36, 6, 15, lt, r=a) for a in (90, 0)) + C(s*34, -36, 6.5, '#fff4ee')
    return shadow(soft(mirror(knob), 4, '#a65a48', .5, .85) + soft(L('M0-10V-84C0-128-64-128-64-86V-78', m, 17) + R(-73, -84, 18, 15, 6, lt) + R(-14, -26, 28, 26, 8, m) + R(-24, -8, 48, 13, 6, lt), 5, '#a65a48', .5, .9), 4, 5)
def angel():
    """Cánh thiên thần bên phải, gốc cánh ở (0, 0)."""
    quill = lambda x, y, n, wide, a: T(x, y, 1, soft(P(f'M0 0C{n*.2:.0f} {-wide} {n*.8:.0f} {-wide*1.05:.0f} {n} {-wide*.1:.0f}C{n*.86:.0f} {wide*.75:.0f} {n*.3:.0f} {wide*.8:.0f} 0 0Z', lg('#ffffff', '#f4ecff', 1, .3)), 4, '#9a86c8', .34, .8), a)
    far = ''.join(quill(6+i*4, 14-i*8, n, 17, a) for i, (n, a) in enumerate([(66, 34), (92, 16), (112, -2), (124, -19), (122, -35)]))
    mid = ''.join(quill(4+i*3, 6-i*7, n, 15, a) for i, (n, a) in enumerate([(48, 22), (64, 2), (76, -18), (78, -36)]))
    near = ''.join(quill(0, -i*6, n, 13, a) for i, (n, a) in enumerate([(30, 10), (40, -14), (44, -36)]))
    return shadow(far + mid + near, 5, 7, '#6a4b90', .28)
def heart(a='#ffc9d8', b='#ff7fa6', deep='#c93a6c'): return soft(P('M0 40C-52 6-46-36-20-36-8-36-2-28 0-20 2-28 8-36 20-36 46-36 52 6 0 40Z', rg(a, b, .36, .22, 1)), 7, deep, .45, .75) + shine(-20, -18, 8, 5, -32, .7, 1.6)

# --- Noel
def pine(n=11, seed=1, a='#a9d8b6', b='#4f9a78', long=46):
    """Cành thông mềm, gốc ở (0, 0), vươn lên trên."""
    rng = random.Random(seed); out = ''
    for tone, wide, k in ((b, 7.6, 1), ('#74b894', 6, .9), (a, 4.4, .78)):
        for i in range(n):
            for s in (-1, 1): t = math.radians(52-i*1.8+rng.uniform(-7, 7)); far = (long-i*long*.05)*k; y = -6-i*12.6; dx, dy = s*math.sin(t)*far, -math.cos(t)*far; out += L(f'M0 {y:.0f}Q{dx*.55:.1f} {y+dy*.3:.1f} {dx:.1f} {y+dy:.1f}', tone, wide)
        out += L(f'M0 {-6-n*12.6:.0f}V{-20-n*12.6:.0f}', tone, wide)
    return soft(L(f'M0 6V{-n*12:.0f}', '#9a7b5e', 6) + out, 4, '#1f5a48', .42, .45)
def holly():
    """Hai lá nhựa ruồi và ba quả đỏ."""
    leaf_ = lambda s: soft(P(f'M0 6C{s*8}-8 {s*16}-6 {s*22}-18 {s*30}-14 {s*38}-20 {s*42}-30 {s*52}-26 {s*62}-28 {s*72}-26 {s*64}-16 {s*62}-6 {s*62} 2 {s*50} 0 {s*42} 6 {s*36} 14 {s*26} 10 {s*14} 14 0 6Z', lg('#b4e0b8', '#5aa87c')), 4, '#1f5a48', .42, .6) + L(f'M{s*6} 2Q{s*34}-6 {s*62}-22', '#ffffff', 2, .6)
    return shadow(mirror(leaf_) + ''.join(soft(C(x, y, 11, rg('#ff9aa0', '#e2445a')), 4, '#8c1530', .5, .8) + C(x-3.4, y-4, 2.4, '#ffffff', o=.9) for x, y in ((-9, 8), (10, 8), (1, -8))), 4, 5)
def bell():
    return shadow(soft(L('M-10-60a11 11 0 1 1 20 0', '#f2b544', 6) + P('M0-56C32-56 42-26 44 4 46 22 58 28 60 38H-60C-58 28-46 22-44 4-42-26-32-56 0-56Z', lg('#fff3c4', '#f3b84e')), 8, '#b0681a', .48, .8) + soft(C(0, 46, 11, rg('#fff0b8', '#e09a34')), 4, '#b0681a', .5, .7) + soft(R(-64, 28, 128, 15, 7.5, lg('#fff3c4', '#f0b24a')), 4, '#b0681a', .4, .8) + shine(-20, -18, 7, 17, 14, .8, 2), 5, 6)
def cane():
    """Kẹo gậy sọc hồng đỏ."""
    d = 'M-22 80V-28C-22-76 42-76 42-28V-20'; line = lambda c, w, extra='': f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" {extra}/>'
    return shadow(soft(line('#fffaf8', 27, 'stroke-linecap="round"') + line('#f0647a', 27, 'stroke-dasharray="17 19" stroke-dashoffset="8"'), 7, '#a03048', .4, .8), 5, 6)
def ginger():
    """Người bánh gừng."""
    dough = '#dba477'; lines = lambda d, w: L(d, dough, w)
    body = soft(C(0, -48, 35, dough) + lines('M-46 2Q0-14 46 2', 33) + lines('M0-14V26', 47) + lines('M-9 24L-25 66M9 24L25 66', 35), 9, '#7c4326', .42, .55, grain=.07)
    ice = ''.join(L(d, '#fffaf4', 4.6) for d in ('M-54-8q4 5 0 10t0 10', 'M54-8q-4 5 0 10t0 10', 'M-36 62q5-4 9 0t9 0', 'M18 62q5-4 9 0t9 0', 'M-24-68q8-8 16-6t16-4 16 6'))
    return shadow(body + ice + eyes(13, -50, 4.6) + blush(22, -38, 8) + smile(-40, 4.4, sw=2.4) + soft(C(0, -8, 6, '#f0647a') + C(0, 12, 6, '#7fc79a'), 2.4, '#7c2a3a', .4, .7), 5, 6)
def santa():
    """Ông già Noel nhồi bông, chỉ có đầu, rộng 230."""
    wool = lambda body, d=8, s=4: soft(body, d, '#8f7aa6', .34, .95, fuzz=8, seed=s)
    face = soft(E(0, -6, 76, 62, rg('#fff0e4', '#f8c8ac')), 9, '#b5583a', .3, .7)
    beard = wool(P('M-80-24C-104 14-98 62-64 84-52 106-24 102 0 114 24 102 52 106 64 84 98 62 104 14 80-24 74 4 56 22 32 20 14 14-14 14-32 20-56 22-74 4-80-24Z', lg('#ffffff', '#f0e9f5')), 10)
    curls = ''.join(blur(L(d, '#b9a8cc', 4, .4), 1.6) for d in ('M-62 44C-54 62-40 70-28 72', 'M62 44C54 62 40 70 28 72', 'M-16 78C-8 86 8 86 16 78'))
    stache = wool(mirror(lambda s: P(f'M0 24C{s*10} 10 {s*32} 10 {s*46} 22 {s*56} 30 {s*66} 26 {s*70} 20 {s*68} 44 {s*42} 54 {s*22} 46 {s*8} 40 0 36 0 24Z', '#ffffff')), 5, 7)
    hat = soft(P('M-82-44C-84-104-30-150 28-146 86-142 124-102 126-56 124-44 106-42 100-56 96-68 90-74 78-72L84-42Z', lg('#ff9aa2', '#e4485e')), 11, '#8c1530', .5, .55, grain=.07) + blur(L('M80-72C64-88 44-98 18-98', '#a81f3a', 7, .35), 3)
    brim = wool(P('M-100-48C-102-70-82-76-68-74-30-88 30-88 68-74 82-76 102-70 100-48 102-28 82-22 68-28 30-42-30-42-68-28-82-22-102-28-100-48Z', lg('#ffffff', '#f1eaf6')), 8, 5)
    return shadow(face + eyes(30, -10, 7.4) + mirror(lambda s: wool(E(s*30, -29, 13, 5, '#ffffff', r=s*10), 2, 6)) + blush(50, 8, 15) + beard + curls + stache + soft(E(0, 15, 15, 12.5, rg('#ffd0c4', '#f2877c')), 4, '#a03a3a', .35, .8) + hat + brim + T(112, -44, .78, pompom('#ffffff', '#ece3f2', seed=9)))
def deer():
    """Tuần lộc mũi đỏ nhồi bông, rộng 210."""
    fur = lambda body, d=11, s=3: soft(body, d, '#6e3a22', .42, .5, fuzz=6, grain=.12, seed=s)
    horn = soft(mirror(lambda s: L(f'M{s*32}-70C{s*36}-100 {s*54}-116 {s*58}-150M{s*42}-106C{s*58}-110 {s*76}-116 {s*88}-134M{s*52}-124C{s*42}-134 {s*36}-146 {s*37}-158', '#d8b189', 13)), 5, '#7c4a2a', .45, .7)
    ear = lambda s: fur(P(f'M{s*62}-44C{s*84}-76 {s*122}-82 {s*134}-66 {s*132}-40 {s*98}-22 {s*70}-22Z', lg('#e2b48c', '#bd8558')), 6, 6) + blur(P(f'M{s*78}-44C{s*92}-62 {s*114}-68 {s*122}-60 {s*118}-46 {s*98}-34 {s*82}-34Z', '#ffc7b8', o=.85), 1.6)
    head = fur(P('M0-84C58-84 90-50 86-6 84 34 62 88 0 88S-84 34-86-6C-90-50-58-84 0-84Z', rg('#ecc39b', '#bd8558', .4, .22, .95)))
    muzzle = soft(P('M0 8C34 8 54 26 52 48 50 74 26 84 0 84S-50 74-52 48C-54 26-34 8 0 8Z', rg('#fff6ea', '#f7dcc0')), 7, '#a65a48', .3, .8, fuzz=3)
    return shadow(horn + mirror(ear) + head + muzzle + eyes(38, -10, 8.6) + blush(62, 18, 14) + soft(E(0, 28, 19, 15, rg('#ff9f9a', '#e2445a')), 5, '#8c1530', .5, .8) + shine(-6, 22, 5, 3, -14, .9, 1) + L('M0 43V52', INK, 2.8) + smile(52, 7))
def bauble(a='#ffc3cb', b='#e8566e', deep='#8c1530', r=52):
    """Quả châu có nắp vàng, dây ở trên."""
    return shadow(soft(R(-11, -r-13, 22, 17, 5, lg('#fff3c4', '#f0b24a')) + L(f'M-7 {-r-14}a7 8 0 1 1 14 0', '#f0b24a', 4), 3, '#b0681a', .4, .8) + soft(C(0, 0, r, rg(a, b, .36, .28, .95)), r*.2, deep, .45, .6) + blur(E(-r*.34, -r*.4, r*.16, r*.26, '#ffffff', r=32, o=.85), 2.4) + blur(L(f'M{r*.62:.0f} {r*.28:.0f}Q{r*.44:.0f} {r*.6:.0f} {r*.1:.0f} {r*.7:.0f}', '#ffffff', 5, .5), 2.2), 5, 7)

# --- Tết
PEACH = ('#fff0f4', '#ffb0c6', '#f0668e'); APRICOT = ('#fff8d2', '#ffd75e', '#f0a52e')
def blossom(a=PEACH[0], b=PEACH[1], core=PEACH[2], r=40):
    """Hoa năm cánh (đào, mai) có nhụy."""
    k = r/40; petal = 'M0 6C-24 0-34-24-20-40-12-48-4-46 0-40 4-46 12-48 20-40 34-24 24 0 0 6Z'
    petals = ''.join(f'<g transform="rotate({i*72}) translate(0 -3)">{P(petal, lg(a, b, 0, 1))}</g>' for i in range(5)); veins = ''.join(f'<g transform="rotate({i*72})">{blur(L("M0-8V-26M-3-8L-9-22M3-8L9-22", core, 2, .4), .9)}</g>' for i in range(5))
    stamens = ''.join(L(f'M0 0L{math.sin(i*.785)*15:.1f} {-math.cos(i*.785)*15:.1f}', core, 1.6, .85) + C(round(math.sin(i*.785)*16.5, 1), round(-math.cos(i*.785)*16.5, 1), 2.5, '#fff1a8') for i in range(8))
    return T(0, 0, round(k, 3), soft(petals, 3.6, core, .42, .8) + veins + stamens + soft(C(0, 0, 5.4, rg('#fff3b0', core)), 2, core, .4, .6))
def bud(tone=PEACH): return soft(P('M0 12C-14 6-14-12 0-22 14-12 14 6 0 12Z', lg(tone[0], tone[1], 0, 1)), 3, tone[2], .45, .7) + soft(P('M-8 6C-6 16 6 16 8 6 4 12-4 12-8 6Z', '#8fc29a'), 1.6, '#3f7a56', .4, .5)
def twig(kind=1, tone=PEACH):
    """Cành đào (mai) đang nở, gốc ở (0, 0), ngả sang phải. 1: dài khoảng 400, 2: ngắn khoảng 240."""
    bark, dark = '#b98a72', '#8a5a48'
    if kind == 1: wood = 'M-20 14C70-6 150 6 230-30 280-52 326-60 392-52', ('M96-2C120-48 150-70 176-108', 'M212-24C250 6 290 18 330 16', 'M288-52C304-84 330-100 346-126'); full = [(70, -6, 1, 10), (150, -22, .8, 40), (172, -102, .92, 0), (128, -52, .62, 50), (226, -30, 1.06, 20), (322, 14, .84, 10), (274, 4, .6, 60), (300, -66, .86, 30), (388, -50, .74, 0), (344, -122, .7, 20)]; buds = [(196, -128, .8, 30), (112, -76, .7, -30), (356, 24, .8, 100), (362, -142, .7, 40), (414, -56, .8, 80), (254, -58, .7, -10)]
    else: wood = 'M-16 12C40-8 90-4 140-34 170-52 200-56 236-48', ('M66-6C84-40 100-56 120-84', 'M134-32C156-6 180 4 206 2'); full = [(46, -4, .84, 0), (122, -84, .74, 20), (96, -30, .5, 40), (150, -38, .84, 10), (208, 4, .66, 30), (238, -50, .6, 0)]; buds = [(136, -102, .75, 30), (228, 10, .75, 100), (258, -52, .75, 80), (64, -36, .65, -30)]
    main, sides = wood; sticks = L(main, bark, 11) + ''.join(L(d, bark, 6.5) for d in sides)
    return shadow(soft(sticks, 3, dark, .5, .5) + ''.join(T(x, y, s, bud(tone), r) for x, y, s, r in buds) + ''.join(T(x+18, y+14, .34, leaf(), r+20) for x, y, s, r in full[::3]) + ''.join(T(x, y, s, blossom(*tone), r) for x, y, s, r in full), 5, 6)
def envelope():
    """Phong lì xì có hoa vàng."""
    return shadow(soft(R(-43, -62, 86, 124, 13, lg('#ff9b92', '#e24a55')), 7, '#8c1530', .45, .6) + soft(P('M-43-50Q-43-62-31-62H31Q43-62 43-50C36-22 14-10 0-10S-36-22-43-50Z', lg('#ffaca2', '#ea5a62')), 4, '#8c1530', .4, .7) + ''.join(blur(L(d, '#ffd98a', 2.6, .95), .3) for d in ('M-31 52H31', 'M-31 44H31')) + T(0, -9, .52, blossom(*APRICOT)), 5, 6)
def tassel(a='#ff9b92', b='#e24a55'): return soft(C(0, 6, 8, '#f0bd62') + P('M-9 14H9L13 66H-13Z', lg(a, b)), 3, '#8c1530', .4, .6) + ''.join(L(f'M{x} 20L{x*1.3:.0f} 64', '#ffd0c4', 1.8, .7) for x in (-5, 0, 5))
def lantern(a='#ffb0a2', b='#e8505a'):
    """Đèn lồng nhỏ có tua, treo từ (0, -80)."""
    body = 'M-34-42C-64-30-64 30-34 42H34C64 30 64-30 34-42Z'; gold = lg('#fff0b8', '#f0b24a')
    return shadow(L('M0-86V-50', '#f0bd62', 3) + T(0, 44, 1, tassel(a, b)) + soft(P(body, rg(a, b, .5, .4, .8)) + clip(body, ''.join(L(f'M{x} -46C{x*1.9:.0f}-20 {x*1.9:.0f} 20 {x} 46', '#ffd9b8', 3, .6) for x in (-26, -12, 0, 12, 26))), 7, '#8c1530', .42, .6) + soft(R(-29, -51, 58, 12, 6, gold) + R(-29, 39, 58, 12, 6, gold), 3, '#b0681a', .4, .8) + blur(E(-22, -10, 7, 15, '#ffffff', r=14, o=.6), 2.4), 5, 7)
def ingot():
    return shadow(soft(P('M-68-18C-58 26-36 38 0 38S58 26 68-18C52-4 34 0 24-4-8 8-8 8-24-4-34 0-52-4-68-18Z', lg('#fff0b0', '#f0ae3e')), 7, '#b0681a', .5, .8) + soft(E(0, -12, 27, 21, rg('#fff8d2', '#f6c25a')), 6, '#b0681a', .4, .85) + shine(-9, -20, 7, 4, -20, .9, 1.4), 5, 6)
def goat():
    """Dê con nhồi bông (năm Đinh Mùi), cài hoa đào, rộng 230."""
    wool = lambda body, d=10, s=3: soft(body, d, '#a9848c', .34, .9, fuzz=7, grain=.05, seed=s)
    horn = soft(mirror(lambda s: P(f'M{s*20}-66C{s*22}-98 {s*36}-122 {s*62}-128 {s*68}-120 {s*62}-114 {s*56}-108 {s*46}-96 {s*48}-82 {s*50}-62Z', lg('#ffe9c4', '#e6b57e'))), 5, '#8a5a34', .45, .7) + mirror(lambda s: ''.join(blur(L(f'M{s*(25+i*5)} {-82-i*13}Q{s*(36+i*5)} {-88-i*12} {s*(44+i*4)} {-80-i*13}', '#b98452', 2.6, .5), .6) for i in range(3)))
    ear = lambda s: wool(P(f'M{s*60}-34C{s*88}-48 {s*126}-34 {s*134}-8 {s*128} 8 {s*96} 8 {s*66}-4Z', lg('#ffffff', '#f6e4e0')), 6, 6) + blur(P(f'M{s*76}-26C{s*94}-32 {s*116}-22 {s*122}-8 {s*112}-2 {s*92}-4 {s*78}-12Z', '#ffbccb', o=.8), 1.6)
    beard = wool(P('M-20 72C-18 96-8 112 0 118 8 112 18 96 20 72Z', '#ffffff'), 5, 8)
    head = wool(P('M0-78C52-78 82-48 78-8 76 26 58 44 48 62 38 82 20 88 0 88S-38 82-48 62C-58 44-76 26-78-8-82-48-52-78 0-78Z', rg('#ffffff', '#fbeae2', .4, .22, 1)))
    tuft = wool(P('M-36-66C-34-92-14-88-10-80-4-98 14-94 14-82 26-92 40-82 36-64 20-50-20-50-36-66Z', '#ffffff'), 5, 5)
    return shadow(horn + mirror(ear) + beard + head + tuft + shut(33, 0, 10) + blush(48, 20, 14) + P('M-10 38Q0 32 10 38 9 48 0 52-9 48-10 38Z', '#f28f9f') + smile(56, 6.5, sw=2.8) + T(60, -56, .8, blossom(), 14) + T(36, -76, .5, blossom(*APRICOT), 40))

ALL = {'bow': bow, 'bunny': bunny, 'bear': bear, 'paw': paw, 'duck': duck, 'arm': arm, 'foot': foot, 'cloud': cloud, 'bunch1': lambda: bunch(1), 'bunch2': lambda: bunch(2), 'stem1': lambda: stem(1), 'stem2': lambda: stem(2), 'needles': needles, 'rose': rose, 'daisy': daisy, 'tulip': tulip, 'lavender': lavender, 'leaf': leaf, 'sprig': sprig, 'baby': baby, 'wing': wing,
       'berry': berry, 'swirl': swirl, 'candle': candle, 'pompom': pompom, 'yarn': yarn, 'glasses': glasses, 'popper': popper, 'star': star, 'moon': moon, 'tap': tap, 'heart': heart, 'angel': angel,
       'pine': pine, 'holly': holly, 'bell': bell, 'cane': cane, 'ginger': ginger, 'santa': santa, 'deer': deer, 'bauble': bauble, 'blossom': blossom, 'mai': lambda: blossom(*APRICOT), 'twig': twig, 'twig2': lambda: twig(2, APRICOT), 'envelope': envelope, 'lantern': lantern, 'ingot': ingot, 'goat': goat}

async def preview(path, names=None, cell=360, scale=1):
    from playwright.async_api import async_playwright
    names = names or list(ALL); cols = min(6, len(names)); rows = math.ceil(len(names)/cols)
    N.reset(); body = ''.join(T((i % cols+.5)*cell, (i//cols+.5)*cell, scale, ALL[n]()) for i, n in enumerate(names))
    w, h = cols*cell, rows*cell
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><defs>{"".join(N.DEFS.values())}<linearGradient id="nen" x1="0" x2="1"><stop offset="0" stop-color="#8fa3b8"/><stop offset="1" stop-color="#c9b2a6"/></linearGradient></defs><rect width="{w}" height="{h}" fill="url(#nen)"/>{body}</svg>'
    async with async_playwright() as p:
        b = await p.chromium.launch(); page = await b.new_page(viewport={'width': w, 'height': h}); await page.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{svg}'); await page.screenshot(path=path); await b.close()
if __name__ == '__main__':
    import asyncio, sys
    asyncio.run(preview(sys.argv[1], sys.argv[2:] or None))
