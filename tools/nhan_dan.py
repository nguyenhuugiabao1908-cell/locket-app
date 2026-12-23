"""Bộ nhãn dán vẽ tay bằng SVG cho khung PhotoBooth. Mỗi hình nằm quanh gốc (0,0), rộng khoảng 120."""
import math
DEFS = {}
def reset(): DEFS.clear()
def rg(a, b, cx=.36, cy=.28, r=.85):
    k = f'g{abs(hash((a, b, cx, cy, r))) % 10**9}'
    DEFS[k] = f'<radialGradient id="{k}" cx="{cx}" cy="{cy}" r="{r}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></radialGradient>'
    return f'url(#{k})'
def lg(a, b, x2=0, y2=1):
    k = f'l{abs(hash((a, b, x2, y2))) % 10**9}'
    DEFS[k] = f'<linearGradient id="{k}" x1="0" y1="0" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
    return f'url(#{k})'
def T(x, y, s, body, r=0): return f'<g transform="translate({x:.1f} {y:.1f}) rotate({r:.1f}) scale({s})">{body}</g>'
def P(d, f, s=None, w=3, o=1): return f'<path d="{d}" fill="{f}" opacity="{o}"' + (f' stroke="{s}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"' if s else '') + '/>'
def L(d, s, w=4, o=1, dash=''): return f'<path d="{d}" fill="none" stroke="{s}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="{o}"' + (f' stroke-dasharray="{dash}"' if dash else '') + '/>'
def E(x, y, rx, ry, f, s=None, w=3, o=1, r=0): return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{f}" opacity="{o}"' + (f' stroke="{s}" stroke-width="{w}"' if s else '') + (f' transform="rotate({r} {x} {y})"' if r else '') + '/>'
def C(x, y, r, f, s=None, w=3, o=1): return E(x, y, r, r, f, s, w, o)
def R(x, y, w, h, rx, f, s=None, sw=3, o=1): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}" opacity="{o}"' + (f' stroke="{s}" stroke-width="{sw}"' if s else '') + '/>'
def mirror(f): return f(-1) + f(1)
BR = '#7c4a3c'
def eyes(dx, y, r=6, c='#4a2b2f'): return mirror(lambda s: E(s*dx, y, r, r*1.15, c) + C(s*dx+r*.32, y-r*.42, r*.4, '#fff') + C(s*dx-r*.3, y+r*.45, r*.2, '#fff', o=.8))
def closed(dx, y, w=8, c='#4a2b2f'): return mirror(lambda s: L(f'M{s*dx-w} {y}q{w} {w*.9} {2*w} 0', c, 3.6))
def blush(dx, y, c='#ff9fb0', r=9): return mirror(lambda s: E(s*dx, y, r, r*.62, c, o=.75))
def grin(y, w=6, c='#4a2b2f', o=False):
    return P(f'M{-w} {y}Q0 {y+w*2.6} {w} {y}Z', '#e0566f', c, 2.8) if o else L(f'M{-w*1.4} {y}q{w*.7} {w*.9} {w*1.4} 0q{w*.7} {w*.9} {w*1.4} 0', c, 3)
def gloss(x, y, rx, ry, r=-30, o=.55): return E(x, y, rx, ry, '#fff', o=o, r=r)

# --- chung
def heart(a='#ff9db8', b='#f4557f'): return P('M0 46C-62 6-52-42-22-42-8-42-2-32 0-24 2-32 8-42 22-42 52-42 62 6 0 46Z', rg(a, b)) + gloss(-24, -20, 11, 7)
def star(a='#ffeaa0', b='#ffbe3d', face=False):
    p = [(math.sin(i*math.pi/5)*(48 if i % 2 == 0 else 26), -math.cos(i*math.pi/5)*(48 if i % 2 == 0 else 26)) for i in range(10)]
    f = rg(a, b); s = f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in p)}" fill="{f}" stroke="{b}" stroke-width="13" stroke-linejoin="round"/><polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in p)}" fill="{f}"/>'
    return s + gloss(-16, -20, 9, 5) + (eyes(13, -2, 4.5) + blush(24, 9, r=6) + grin(6, 4) if face else '')
def spark(c='#fff', r=40): return P(f'M0 {-r}Q{r*.12} {-r*.12} {r} 0Q{r*.12} {r*.12} 0 {r}Q{-r*.12} {r*.12} {-r} 0Q{-r*.12} {-r*.12} 0 {-r}Z', c)
def flower(petal=('#fff', '#ffe3ec'), core='#ffc94d', n=5, r=48):
    return ''.join(f'<g transform="rotate({i*360/n})">{E(0, -r*.55, r*.42, r*.5, rg(*petal))}</g>' for i in range(n)) + C(0, 0, r*.27, rg('#ffe08a', core)) + ''.join(C(math.cos(i*1.26)*r*.13, math.sin(i*1.26)*r*.13, 1.8, '#c9781f', o=.7) for i in range(5))
def bow(a='#ff9db8', b='#ee5c86'):
    f = rg(a, b); return P('M-4 6L-22 50-34 40-46 46-20 2M4 6L22 50 34 40 46 46 20 2', b) + mirror(lambda s: P(f'M0 0C{s*18}-34 {s*56}-40 {s*60}-24 {s*64}-6 {s*62} 20 {s*54} 26 {s*40} 32 {s*16} 16 0 4Z', f) + L(f'M{s*14}-2Q{s*30}-10 {s*42}-10', b, 3.5)) + R(-13, -14, 26, 30, 11, rg(a, b)) + gloss(-34, -20, 9, 5)
def leaf(a='#a8dd8a', b='#5fae5c'): return P('M0 0C14-34 50-44 84-30 74 2 42 22 0 0Z', lg(a, b, 1, 0)) + L('M6-3Q40-18 70-24', '#fff', 2.5, .6)
def cloudy(a='#fff', b='#dcecff', face=True):
    return P('M-52 30C-84 30-86-6-58-10-58-40-18-50 0-28 16-46 52-34 50-8 82-10 84 30 54 30Z', rg(a, b, .4, .2, 1)) + gloss(-34, -16, 12, 7, -20, .9) + (closed(20, 2, 7, '#6a73a8') + blush(34, 12, '#ffb3cf', 8) + grin(9, 4, '#6a73a8') if face else '')

# --- Giáng sinh
def hat(): return P('M-50 6C-44-44-6-72 34-60 54-52 62-32 62-14 44-26 36-22 44 6Z', rg('#ff6b6b', '#d2283f')) + L('M10-34Q26-40 40-36', '#ab1a30', 3, .5) + R(-60, -4, 114, 24, 12, rg('#fff', '#e8eef8')) + C(62, -8, 15, rg('#fff', '#e1e9f6'))
def santa():
    beard = ''.join(C(x, y, r, '#fff') for x, y, r in [(-46, 2, 20), (-44, 26, 22), (-26, 46, 22), (0, 54, 24), (26, 46, 22), (44, 26, 22), (46, 2, 20), (0, 30, 34)])
    return beard + ''.join(L(d, '#d5e0f0', 3) for d in ['M-34 40q8 10 18 8', 'M34 40q-8 10-18 8', 'M-6 60q6 4 12 0']) + E(0, -6, 42, 32, rg('#ffe2cf', '#ffc6a8')) + eyes(17, -6, 5.5) + blush(29, 7, '#ff8f8f', 10) + mirror(lambda s: L(f'M{s*10}-20q{s*8}-6 {s*15} 0', '#fff', 6)) + P('M-2 14C-16 4-36 12-38 24-22 30-6 28 0 20 6 28 22 30 38 24 36 12 16 4 2 14Z', '#fff') + L('M-30 23Q-14 25-2 17M30 23Q14 25 2 17', '#d5e0f0', 2.5) + C(0, 6, 8.5, rg('#ffb3a0', '#f0705f')) + P('M-7 28Q0 36 7 28Z', '#d9566b') + T(0, -36, .95, hat())
def deer():
    a = lambda s: L(f'M{s*20}-40C{s*24}-62 {s*40}-66 {s*40}-88M{s*29}-60C{s*44}-60 {s*56}-66 {s*58}-78M{s*22}-50C{s*14}-62 {s*16}-70 {s*20}-78', '#a8714a', 8)
    f = rg('#d9a273', '#b87b4d')
    return mirror(a) + mirror(lambda s: P(f'M{s*34}-22C{s*52}-42 {s*74}-34 {s*76}-20 {s*62}-4 {s*44}-4 {s*34}-8Z', f) + P(f'M{s*42}-18C{s*52}-28 {s*62}-26 {s*66}-20 {s*56}-12 {s*48}-11 {s*42}-18Z', '#ffc3b8')) + P('M0-48C34-48 48-26 46 2 44 34 26 48 0 48S-44 34-46 2C-48-26-34-48 0-48Z', f) + E(0, 22, 28, 22, rg('#fbe6d0', '#efcda8')) + eyes(20, -8, 6.5) + blush(33, 10) + C(0, 12, 11, rg('#ff8a80', '#e2353f')) + gloss(-4, 8, 4, 2.6) + grin(28, 5) + P('M-14-46Q0-62 14-46 8-36 0-40-8-36-14-46Z', '#e9c29a') + P('M-46 44Q0 66 46 44L42 62Q0 80-42 62Z', rg('#ff6b6b', '#d2283f')) + L('M-30 58Q0 70 30 58', '#fff', 3.5, .8, '1 11')
def snowman():
    f = rg('#fff', '#d8e7f8')
    return C(0, 34, 40, f) + C(0, -22, 32, f) + L('M36 20L62-2M62-2l2-14M62-2l14 0M-36 20L-60 2M-60 2l-4-14M-60 2l-13 4', '#96664a', 5) + P('M-32-2Q0 18 32-2L34 12Q0 30-34 12Z', rg('#7fd29a', '#38a068')) + P('M16 14l18 30-16 6-10-32Z', '#38a068') + L('M20 44l3 7M27 41l4 7', '#e8fff0', 2.5) + eyes(11, -28, 4.6) + blush(20, -17, '#ffb0bd', 7) + P('M0-22L26-15 0-12Q-5-17 0-22Z', '#ff9a3d') + L('M-7-8Q0-3 7-8', '#4a2b2f', 2.8) + C(0, 34, 4, '#5b6b8c') + C(0, 50, 4, '#5b6b8c') + mirror(lambda s: C(s*33, -26, 11, rg('#ff8a8a', '#dd3b4c'))) + L('M-32-32C-26-64 26-64 32-32', '#dd3b4c', 6)
def ginger():
    f = rg('#e2a668', '#bd7a3f'); b = 'M0-56C20-56 32-42 30-26 28-16 22-12 22-8 34-8 52-14 58-2 62 12 44 18 26 18 26 30 42 44 34 56 22 66 8 48 0 36-8 48-22 66-34 56-42 44-26 30-26 18-44 18-62 12-58-2-52-14-34-8-22-8-22-12-28-16-30-26-32-42-20-56 0-56Z'
    return P(b, f) + L('M-52 4q5-6 9 0t9 0M34 4q5-6 9 0t9 0M-32 48q4-7 9-2t9-2M14 44q4 5 9 0t9 4', '#fff', 3.6) + eyes(10, -34, 4.4) + blush(19, -25, '#ff9d8a', 6) + L('M-8-24Q0-16 8-24', '#fff', 3.4) + C(0, 0, 5, '#ff6b7a') + C(0, 16, 5, '#5fbf7f') + T(0, -9, .22, bow('#ff8a8a', '#dd3b4c'))
def cane(): return L('M-6 52V-20C-6-60 46-60 46-22V-12', '#fff', 22) + L('M-6 52V-20C-6-60 46-60 46-22V-12', '#ea4256', 22, 1, '13 17').replace('stroke-linecap="round"', 'stroke-linecap="butt"') + L('M-11 48V-20C-11-44 8-56 24-52', '#fff', 4, .6) + T(-6, 12, .5, bow('#7fd29a', '#2f9a62'))
def bell():
    f = rg('#ffe9a0', '#efb034'); return C(0, 44, 11, rg('#ffd36b', '#c98a1e')) + P('M0-46C28-46 34-20 36 4 38 22 46 28 50 36 50 44 34 46 0 46S-50 44-50 36C-46 28-38 22-36 4-34-20-28-46 0-46Z', f) + L('M-40 28Q0 40 40 28', '#d99722', 3.5) + gloss(-18, -10, 7, 18, 12) + T(0, -46, .62, bow('#ff7a7a', '#d2283f'))
def holly(): return ''.join(T(0, 6, .9, P('M0 0C8-16 20-10 24-22 36-14 46-22 56-14 66-22 78-14 84-4 74 4 76 14 62 14 52 24 42 16 32 20 22 22 14 14 0 0Z', lg('#6fcf8c', '#2b9258', 1, 0)) + L('M8 0Q44-4 74-4', '#d5f5dd', 2.4, .7), r) for r in (-150, -30)) + ''.join(C(x, y, 13, rg('#ff8a80', '#d2283f')) + gloss(x-4, y-5, 4, 2.6) for x, y in [(-13, 8), (13, 8), (0, -12)])
def ball(a='#ff8a8a', b='#d2283f'): return L('M0-44V-60', '#d9a93a', 3) + R(-9, -48, 18, 13, 4, '#ffd76b') + C(0, 6, 42, rg(a, b)) + L('M-39 0Q-20 14 0 2T39 0', '#fff', 4.5, .85) + L('M-36 18Q-18 32 0 20T37 18', '#ffe08a', 4, .9) + gloss(-16, -14, 10, 6)
def sock(): return P('M-26-40H22V6C22 16 52 14 54 34 54 52 34 54 14 54-14 54-26 40-26 20Z', rg('#ff7a7a', '#d2283f')) + P('M22 6C22 16 52 14 54 34 54 44 46 52 30 54 22 40 24 22 14 12Z', '#fff', o=.35) + R(-36, -56, 68, 26, 13, rg('#fff', '#e1e9f6')) + T(-2, 0, .32, heart('#fff', '#ffe5e9')) + T(30, 40, .24, star())
def gift(a='#8fdcb0', b='#3fa877', c='#ff6f7f'): return R(-42, -22, 84, 72, 12, rg(a, b)) + R(-50, -34, 100, 24, 10, rg(a, b)) + R(-9, -34, 18, 84, 2, c) + L('M-42-8H42', '#2a7f58', 2.5, .25) + T(0, -40, .72, bow('#ff9aa5', c))
def tree():
    f = lg('#7fd69a', '#2f9a62'); return R(-9, 44, 18, 20, 5, '#a8714a') + ''.join(P(f'M0 {y-50}C{w*.3} {y-26} {w*.7} {y-10} {w} {y}Q{w*.66} {y+12} {w*.36} {y+4} 0 {y+16}{-w*.36} {y+4} {-w*.66} {y+12} {-w} {y} {-w*.7} {y-10} {-w*.3} {y-26} 0 {y-50}Z'.replace('Q', 'C', 0), f) for y, w in [(44, 52), (14, 42), (-14, 30)]) + ''.join(C(x, y, 5.5, c) for x, y, c in [(-24, 36, '#ff6f7f'), (6, 42, '#ffd95e'), (28, 34, '#8fd0ff'), (-12, 8, '#ffd95e'), (17, 12, '#ff6f7f'), (0, -22, '#8fd0ff')]) + L('M-38 28Q0 44 38 22M-28 0Q0 14 28-4', '#fff', 3, .75, '1 9') + T(0, -64, .34, star())
def flake(c='#fff', w=6): return ''.join(f'<g transform="rotate({k*60})">{L("M0 0V-46M0-22l-12-12M0-22l12-12M0-36l-8-8M0-36l8-8", c, w)}</g>' for k in range(6))
def mitten(): return P('M-24 46V2C-24-34 28-36 30 0 44-14 58-2 50 12L30 34V46Z', rg('#8fc7ff', '#4c8fe0')) + R(-32, 34, 70, 24, 12, rg('#fff', '#e1e9f6')) + T(0, 6, .5, flake('#fff', 7))

# --- Tết
GOLD = ('#ffeeb0', '#f2b33d')
def lixi():
    return R(-38, -54, 76, 108, 12, rg('#ff6a5c', '#d31f34')) + P('M-38-42Q-38-54-26-54H26Q38-54 38-42V-26Q0 6-38-26Z', rg('#ff8172', '#dd2c3e')) + L('M-38-26Q0 6 38-26', '#ffd36b', 4) + C(0, -8, 15, rg(*GOLD)) + T(0, -8, .22, flower(('#ff7a6b', '#d31f34'), '#ffd36b')) + T(0, 30, .42, flower(('#ffe9a0', '#ffc83d'), '#e2752a')) + R(-31, -47, 62, 94, 8, 'none', '#ffd36b', 2.4, .85)
def lixi2(): return T(-20, 4, .92, lixi(), -16) + T(20, 0, .92, lixi(), 13)
def chung():
    f = rg('#9ad07a', '#4d9150'); return R(-50, -46, 100, 96, 17, f) + L('M-46-20Q0-28 48-18M-48 10Q0 2 48 12M-46 34Q0 28 46 36', '#3e7d44', 3, .4) + ''.join(R(x-4.5, -46, 9, 96, 2, '#ffe3a0') for x in (-19, 19)) + ''.join(R(-50, y-4.5, 100, 9, 2, '#ffe3a0') for y in (-16, 20)) + T(0, -44, .56, bow('#ff7a6b', '#d31f34')) + eyes(10, 0, 4.2) + blush(19, 8, '#ffb09a', 5) + grin(6, 3.5)
def lion():
    fur = ''.join(C(math.cos(a*math.pi/7)*56, math.sin(a*math.pi/7)*47+4, 15, rg('#fff6da', '#ffd98a')) for a in range(-1, 9)) + ''.join(C(x, 50, 14, rg('#fff6da', '#ffd98a')) for x in (-36, -13, 13, 36))
    return fur + P('M0-56C40-56 56-28 52 6 48 38 30 46 0 46S-48 38-52 6C-56-28-40-56 0-56Z', rg('#ff7a5c', '#d8283a')) + mirror(lambda s: P(f'M{s*34}-46C{s*40}-74 {s*66}-70 {s*64}-46 {s*60}-32 {s*46}-30 {s*38}-32Z', rg('#ffd36b', '#f09a2c')) + E(s*21, -14, 18, 20, '#fff') + E(s*20, -12, 10, 12, '#3b2430') + C(s*20+4, -17, 4, '#fff') + L(f'M{s*6}-38Q{s*22}-50 {s*40}-36', '#ffd36b', 8)) + C(0, -46, 11, rg('#bff0ff', '#4fb3e0')) + E(0, 8, 13, 9, rg('#ffd36b', '#f09a2c')) + P('M-32 18Q0 30 32 18 30 40 0 40S-30 40-32 18Z', '#7d1526') + P('M-26 20Q0 29 26 20L24 27Q0 35-24 27Z', '#fff') + E(0, 37, 14, 6, '#ff8fa0') + blush(40, 12, '#ffc08a', 8) + mirror(lambda s: T(s*48, 26, .2, spark('#ffd36b')))
def lantern(): return L('M0-66V-44', '#f2b33d', 4) + L('M-9 46V68M0 46V76M9 46V68', '#ffc24d', 4.5) + E(0, 0, 47, 41, rg('#ff8a70', '#d62437')) + ''.join(E(0, 0, x, 41, 'none', '#ffcf6b', 2.6, .8) for x in (15, 32)) + R(-22, -49, 44, 13, 6, rg(*GOLD)) + R(-22, 36, 44, 13, 6, rg(*GOLD)) + gloss(-24, -14, 8, 14, 20, .45)
def mai(): return flower(('#fff2a8', '#ffc928'), '#f08a24')
def dao(): return flower(('#ffe0ea', '#ff8fb0'), '#e8557f')
def branch(a, b): return L('M-62 40C-30 34-6 14 22-14 34-26 48-34 64-38M-18 24C-20 4-14-14-4-26M12-4C30-2 44 4 56 14', '#8a5a40', 7) + ''.join(T(x, y, s, f) for x, y, s, f in [(-6, -30, .5, a), (30, -20, .56, b), (62, -40, .42, a), (56, 16, .46, a), (-24, 24, .52, b), (4, 6, .34, a)]) + ''.join(C(x, y, 5, '#ffb84d') for x, y in [(46, -14), (-44, 28), (16, -36)]) + T(-44, 34, .28, leaf(), 60)
def ingot(): return P('M-60-8C-52 10-40 34-28 38H28C40 34 52 10 60-8 44-2 32 2 20 2H-20C-32 2-44-2-60-8Z', rg('#fff0b0', '#f0a92c')) + E(0, -2, 29, 21, rg('#fff6cf', '#ffc94d')) + P('M-22 4Q0 16 22 4L20 10Q0 20-20 10Z', '#e09a22', o=.5) + gloss(-10, -10, 9, 5) + T(48, -28, .3, spark('#fff3b8'))
def coins(): return ''.join(C(x, y, 24, rg('#fff0b0', '#f0a92c')) + C(x, y, 17, 'none', '#d98f1c', 2.5, .6) + R(x-6, y-6, 12, 12, 2, '#c67d14', o=.7) for x, y in [(-22, 18), (22, 18), (0, -14)])
def pops(): return L('M0-62C4-30-4 0 0 56', '#c98a1e', 4) + ''.join(T(s*17, y, 1, R(-9, -14, 18, 30, 6, rg('#ff7d6b', '#d31f34')) + R(-9, -14, 18, 6, 3, '#ffd36b') + R(-9, 9, 18, 5, 2, '#ffd36b'), s*-24) for y in (-36, -8, 20) for s in (-1, 1)) + T(0, 52, 1, R(-9, -14, 18, 30, 6, rg('#ff7d6b', '#d31f34')) + R(-9, -14, 18, 6, 3, '#ffd36b')) + T(0, -66, .34, bow('#ffe08a', '#f2a93d'))
def quat(): return P('M-26 26H26L20 60H-20Z', rg('#ff9a7a', '#d2453a')) + R(-31, 20, 62, 13, 6, rg('#ffb394', '#dd5747')) + ''.join(C(x, y, r, rg('#8fd684', '#3f9a56')) for x, y, r in [(-26, 2, 21), (26, 2, 21), (0, 0, 24), (-18, -26, 20), (18, -26, 20), (0, -46, 18)]) + ''.join(C(x, y, 7.5, rg('#ffd27a', '#ff8f1f')) for x, y in [(-30, 6), (-8, 10), (16, 4), (34, 0), (-20, -20), (4, -16), (24, -26), (-4, -42), (8, -56)]) + T(0, 26, .3, bow('#ffe08a', '#f2a93d'))
def melon(): return P('M-56-18H56C54 30 26 50 0 50S-54 30-56-18Z', rg('#7fce7a', '#358a4a')) + P('M-48-18H48C46 22 22 40 0 40S-46 22-48-18Z', '#f2ffe0') + P('M-43-18H43C41 18 20 34 0 34S-41 18-43-18Z', rg('#ff9a94', '#ef4a5a')) + ''.join(E(x, y, 3, 5, '#5a2a30') for x, y in [(-26, -6), (-9, 4), (9, -8), (26, -2), (0, 20), (-16, 16), (16, 14)])

# --- trời mây
def rainbow(): return ''.join(L(f'M{-r} 26A{r} {r} 0 0 1 {r} 26', c, 9.5).replace('stroke-linecap="round"', '') for r, c in zip((58, 49, 40, 31, 22), ('#ff9fb0', '#ffc78a', '#ffeb99', '#a9e5b4', '#a9cdff'))) + mirror(lambda s: T(s*42, 32, .45, cloudy(face=False)))
def balloon(): return L('M-24 22L-12 44M24 22L12 44', '#b58a6a', 3) + E(0, -14, 44, 46, rg('#ffd0dd', '#ff8fb0')) + P('M0-60C-26-50-26 20 0 32 26 20 26-50 0-60Z', '#fff', o=.75) + L('M-43-8Q0 14 43-8', '#ffd76b', 6) + R(-15, 42, 30, 23, 7, rg('#e0b083', '#b87f50')) + L('M-15 52H15', '#96664a', 2.5) + gloss(-24, -34, 7, 12, 25)
def sun(): return ''.join(f'<g transform="rotate({i*30})">{P("M-7-44Q0-66 7-44Z", "#ffc24d")}</g>' for i in range(12)) + C(0, 0, 38, rg('#fff0a0', '#ffc02e')) + eyes(13, -4, 5) + blush(23, 8, '#ff9a6b', 8) + grin(6, 5)
def plane(): return P('M-56 2L58-40 18 44-4 16Z', rg('#fff', '#d3e4fb')) + P('M58-40L-4 16-8 42 8 26Z', '#a9c6ee') + L('M-60 30q-12 8-20 2', '#fff', 4, .9, '6 9')
def bird(): return E(0, 4, 40, 34, rg('#bfe2ff', '#6fb0f0')) + E(4, 16, 24, 20, '#fff', o=.8) + P('M-10 0C-34-14-44 10-26 24-12 24-6 14-10 0Z', '#5a9be0') + P('M38-4l20 6-18 9Z', '#ffb13d') + E(20, -6, 5, 6, '#3a3550') + C(22, -9, 2, '#fff') + E(12, 6, 7, 4.5, '#ffa9c0', o=.8) + L('M0-30q2-14 12-14M4-30q8-8 14-4', '#5a9be0', 4) + P('M-36 6L-60-6-54 14Z', '#5a9be0')
def umbrella(): return L('M0-10V40C0 56-22 56-22 42', '#b87f50', 6) + P('M-58 0C-54-44-26-58 0-58S54-44 58 0Q44-12 30 0 15-12 0 0-15-12-30 0-44-12-58 0Z', rg('#ffe3a0', '#ffb347')) + P('M-30 0C-26-36-12-54 0-58 12-54 26-36 30 0 15-12 0 0-15-12-30 0Z', '#fff', o=.55) + C(0, -60, 5, '#f09a2c')

# --- dâu và bánh
def berry(face=False):
    seeds = ''.join(E(x, y, 2.6, 4.2, '#fff0b8') for x, y in ([(-26, -2), (26, -2), (-16, 24), (16, 24), (0, 36), (0, -10)] if face else [(-24, -4), (0, -8), (24, -4), (-13, 13), (13, 13), (0, 30), (-26, 14), (26, 14)]))
    return P('M0 54C-34 40-56 4-42-16-30-32 30-32 42-16 56 4 34 40 0 54Z', rg('#ff8f9d', '#ee3f5f')) + seeds + P('M0-22C-14-10-24-8-36-14-32-26-22-30-14-30-10-38 10-38 14-30 22-30 32-26 36-14 24-8 14-10 0-22Z', rg('#a8e08a', '#58a94f')) + L('M0-30Q2-44 10-48', '#58a94f', 5) + gloss(-24, 2, 6, 11, 20, .4) + (eyes(13, 6, 4.8) + blush(24, 16, '#ffb0b0', 7) + grin(14, 4) if face else '')
def milk(): return P('M-32-24L-20-48H24L34-24Z', rg('#fff', '#ffd3de')) + R(-20, -60, 44, 14, 4, '#ff9db8') + R(-32, -24, 66, 82, 9, rg('#fff', '#ffe3ea')) + P('M-32 8Q-15-2 0 8T34 8V49Q34 58 25 58H-23Q-32 58-32 49Z', rg('#ffb7c8', '#ff8aa6')) + T(1, 26, .44, berry(True)) + L('M14-60L22-78 34-80', '#ff7a96', 5)
def cake(): return P('M-52 8L36-26C52-24 56-8 56 8V42Q56 50 48 50H-44Q-52 50-52 42Z', rg('#fff3dc', '#f7d9a8')) + P('M-52 8L36-26C52-24 56-8 56 8V14Q42 24 30 14 16 26 2 14-12 26-26 14-40 24-52 14Z', rg('#fff', '#ffdbe4')) + R(-52, 28, 108, 8, 2, '#ff9db8') + T(16, -30, .54, berry()) + T(-22, -8, .24, heart())
def cup(): return P('M-34 8H34L24 54H-24Z', rg('#ffd3a8', '#e8a56b')) + ''.join(L(f'M{x} 12L{x*.72:.0f} 50', '#c9824a', 3, .6) for x in (-20, -7, 7, 20)) + C(-20, -2, 20, rg('#fff', '#ffc6d6')) + C(20, -2, 20, rg('#fff', '#ffc6d6')) + C(0, -10, 24, rg('#fff', '#ffc6d6')) + C(0, -28, 17, rg('#fff', '#ffc6d6')) + T(0, -48, .4, berry()) + ''.join(L(f'M{x} {y}l5 4', c, 4) for x, y, c in [(-20, -6, '#ff7a96'), (12, -14, '#8fd0ff'), (22, 4, '#ffd95e'), (-6, 0, '#a5dc8a')])
def cone(): return P('M-26 0H26L0 62Z', rg('#ffd69a', '#dd9a4e')) + L('M-16 6L8 44M0 4L14 30M16 6L-8 44M0 4L-14 30', '#b87434', 2.5, .5) + C(0, -20, 34, rg('#ffd9e4', '#ff93b0')) + P('M-34-14Q-34 10-22 4-14-4-6 6 2 14 10 4 18-4 26 6 34 6 34-14Z', '#ff93b0') + gloss(-14, -32, 8, 5) + ''.join(L(f'M{x} {y}l4 5', c, 4) for x, y, c in [(-6, -40, '#fff'), (10, -30, '#fff3a8'), (-18, -18, '#a5dc8a'), (16, -14, '#fff')]) + T(4, -56, .36, berry())
def macaron(a='#ffc3d4', b='#f58aa8'): return P('M-46 6C-46 44 46 44 46 6Z', rg(a, b)) + R(-48, -4, 96, 14, 7, '#fff6e8') + P('M-46-4C-46-46 46-46 46-4Z', rg(a, b)) + gloss(-18, -26, 11, 6)
def jar(): return R(-36, -26, 72, 80, 20, rg('#ff9dad', '#e2405f')) + R(-34, -46, 68, 22, 8, rg('#fff', '#ffd0dc')) + L('M-34-36H34', '#ff8aa6', 4, .8, '2 9') + E(0, 16, 25, 22, '#fff8ee') + T(0, 18, .32, berry()) + gloss(-24, -4, 4, 12, 10)

# --- khủng long
def dino(a='#b9e6a0', b='#6fbe6b', spike='#ffb562'):
    return ''.join(P(f'M{x-15} {y+6}Q{x-3} {y-26} {x+6} {y-18} {x+14} {y-8} {x+15} {y+8}Z', spike) for x, y in [(-30, -36), (-2, -46), (28, -38)]) + P('M0-50C38-50 56-28 54 4 52 36 32 50 0 50S-52 36-54 4C-56-28-38-50 0-50Z', rg(a, b)) + P('M-36 24C-28 2 28 2 36 24 26 44-26 44-36 24Z', '#f1fbdc') + eyes(23, -8, 7) + blush(37, 9, '#ff9d8f', 9) + C(-5, 9, 2.3, '#4a5a3a') + C(5, 9, 2.3, '#4a5a3a') + grin(19, 7, o=True) + C(-34, -22, 5, '#fff', o=.3) + C(38, -18, 4, '#fff', o=.3)
def longneck():
    f = rg('#b5dcff', '#6fa9ea'); return P('M-58 46C-66 6-30-6-4 0 6-6 8-20 8-34 6-64 52-66 54-38 54-24 40-22 34-20 34 4 44 26 38 46 38 54 24 54 24 46V38H-20V46C-20 54-34 54-34 46L-38 34Q-52 40-58 46Z', f) + E(33, -40, 4.5, 5.5, '#3a3550') + C(35, -43, 1.8, '#fff') + E(42, -30, 6, 4, '#ffa9b8', o=.8) + L('M44-24q4 3 8-1', '#3a3550', 2.6) + ''.join(E(x, y, r, r*.8, '#fff', o=.4) for x, y, r in [(-30, 10, 8), (-10, 8, 6), (-22, 24, 5), (16, -14, 5)])
def tri():
    f = rg('#ffd0a8', '#f5955c'); return ''.join(C(math.cos(math.pi+i*math.pi/6)*54, math.sin(math.pi+i*math.pi/6)*48-2, 13, '#ffe2b8') for i in range(7)) + P('M-56 0C-56-60 56-60 56 0 40 20-40 20-56 0Z', rg('#ffb98a', '#e8794a')) + E(0, 14, 42, 36, f) + mirror(lambda s: P(f'M{s*16}-14Q{s*22}-44 {s*34}-46 {s*38}-26 {s*30}-8Z', '#fff6e0')) + P('M-7 12Q0-10 7 12Z', '#fff6e0') + eyes(20, 8, 6) + blush(31, 22, '#ff8f7a', 8) + grin(26, 5)
def egg(): return P('M0-54C30-54 44-14 44 8 44 36 24 52 0 52S-44 36-44 8C-44-14-30-54 0-54Z', rg('#fffaf0', '#ffe3b8')) + ''.join(E(x, y, r, r*.85, c, o=.85) for x, y, r, c in [(-16, -18, 9, '#ff9d8f'), (16, -4, 11, '#8fd08a'), (-18, 18, 10, '#8fc7ff'), (12, 30, 8, '#ffcf6b'), (8, -36, 5, '#c9a8ff')]) + gloss(-20, -30, 5, 10, 25)
def palm(): return P('M-8 58C-10 20-4-10 8-32L18-28C10-6 8 24 12 58Z', lg('#d9a273', '#a8714a')) + L('M-7 36H10M-5 16H8M0-4H11', '#8a5a40', 3, .4) + ''.join(T(12, -32, s, leaf('#9fe08c', '#4aa85a'), r) for r, s in [(-150, .8), (-105, .72), (-50, .74), (-5, .8), (45, .66), (165, .66)]) + C(4, -24, 8, '#b87f50') + C(18, -22, 8, '#a8714a')
def volcano(): return P('M-60 50Q-34 20-20-24H20Q34 20 60 50Q0 62-60 50Z', rg('#d9a98f', '#9c6656')) + P('M-22-24H22Q26-8 18-8 14 10 6-4-2 20-8-2-16 6-18-8-26-8-22-24Z', rg('#ffd36b', '#ff6b4a')) + ''.join(C(x, y, r, '#fff', o=.92) for x, y, r in [(-10, -42, 12), (10, -46, 14), (0, -58, 11)]) + E(0, -24, 22, 6, '#ff8a4a')
def shroom(a='#ff9a94', b='#e85a62'): return P('M-16 4H16L20 44Q0 54-20 44Z', rg('#fffaf0', '#f2dcc0')) + P('M-52 8C-52-52 52-52 52 8 30 18-30 18-52 8Z', rg(a, b)) + ''.join(E(x, y, r, r*.8, '#fff', o=.9) for x, y, r in [(-26, -10, 9), (2, -24, 11), (28, -6, 8)]) + eyes(8, 22, 3.6) + blush(14, 30, r=4.5)
def foot(c='#8ccf7a'): return E(0, 14, 26, 22, c) + ''.join(E(x, y, 9, 12, c, r=r) for x, y, r in [(-26, -14, -24), (0, -24, 0), (26, -14, 24)])

# --- đêm trăng
def moon(): return P('M22-56A56 56 0 1 0 54 28 46 46 0 0 1 22-56Z', rg('#fff3b8', '#ffcf5c')) + closed(0, 6, 7, '#9a6a2a').replace('M-7 ', 'M-30 ').replace('M7 ', 'M-8 ') + E(-34, 18, 7, 4.5, '#ffa07a', o=.7) + T(-6, -48, .5, P('M-46 12C-40-40 20-62 66-14 40-20 34 0 40 12Z', rg('#b3a0ff', '#7a62e0')) + R(-52, 6, 100, 18, 9, '#fff') + C(66, -10, 13, '#fff'), -30)
def cat():
    f = rg('#6f629c', '#453a6e'); return mirror(lambda s: P(f'M{s*46}-18L{s*48}-66Q{s*46}-72 {s*38}-68L{s*10}-44Z', f) + P(f'M{s*39}-28L{s*41}-54 {s*21}-40Z', '#ffa9c8')) + P('M0-48C40-48 58-24 56 6 54 36 34 50 0 50S-54 36-56 6C-58-24-40-48 0-48Z', f) + mirror(lambda s: E(s*24, -2, 12, 14, '#ffe27a') + E(s*24, -1, 6, 11, '#2a2145') + C(s*24+3, -7, 3.4, '#fff')) + P('M-5 12H5L0 18Z', '#ffa9c8') + grin(19, 5, '#f0e6ff') + blush(41, 16, '#b878b0', 9) + L('M-46 14h-20M-46 22l-18 5M46 14h20M46 22l18 5', '#d8ccf5', 2.5, .8) + T(34, -44, .34, bow('#c9b3ff', '#8f74e8'), 14)
def planet(): return C(0, 0, 34, rg('#ffd0e4', '#d97fc0')) + L('M-28-12Q0 2 30-10M-32 8Q0 22 32 8', '#fff', 5, .4) + L('M-33 8C-70 26-62 36-20 26 26 14 74-14 60-26 54-30 42-26 32-20', '#ffe08a', 8) + gloss(-13, -15, 7, 5)
def rocket(): return P('M-12 36Q0 74 12 36Z', '#ffb13d') + P('M-6 36Q0 58 6 36Z', '#fff0a0') + mirror(lambda s: P(f'M{s*18} 8C{s*44} 18 {s*42} 38 {s*36} 46L{s*16} 32Z', rg('#ff9db8', '#e8557f'))) + P('M0-62C30-36 30 12 18 38H-18C-30 12-30-36 0-62Z', rg('#fff', '#d9d6f5')) + P('M0-62C13-51 20-39 23-26H-23C-20-39-13-51 0-62Z', '#ff8fae') + C(0, -4, 13, rg('#bfe8ff', '#5aa8e8'), '#8f86d8', 4) + gloss(-4, -8, 4, 3)
def potion(): return R(-11, -52, 22, 26, 5, rg('#f0eaff', '#c9bdf0')) + R(-15, -60, 30, 12, 5, '#c9905a') + P('M-11-28C-60 0-46 54 0 54S60 0 11-28Z', rg('#efe8ff', '#c3b2f5')) + P('M-39 10Q-18 0 0 10T39 10C42 40 22 50 0 50S-42 40-39 10Z', rg('#ff9fe0', '#9a5fe0')) + C(-14, 26, 5, '#fff', o=.7) + C(10, 34, 3.5, '#fff', o=.7) + C(16, 20, 4, '#fff', o=.6) + gloss(-28, -4, 4, 9, 30)
def owl(): return P('M0-50C36-54 48-30 46 6 44 40 24 52 0 52S-44 40-46 6C-48-30-36-54 0-50Z', rg('#d0b8f5', '#8f74cf')) + mirror(lambda s: P(f'M{s*18}-46L{s*44}-62 {s*42}-32Z', '#8f74cf') + C(s*18, -14, 18, '#fff') + C(s*17, -12, 9.5, '#3a2d5c') + C(s*17+3, -16, 3.4, '#fff') + P(f'M{s*46} 0C{s*62} 14 {s*54} 36 {s*38} 38Z', '#7a60ba')) + P('M-7-4H7L0 9Z', '#ffb84d') + E(0, 26, 22, 18, '#f0e6ff') + L('M-10 20q5 5 10 0t10 0M-5 31q5 5 10 0', '#b79fe6', 3)

# --- thú cưng
def ears(d, f, inner=None): return mirror(lambda s: d(s, f, inner))
def shiba(): 
    f = rg('#ffc98a', '#ee9a4a'); return mirror(lambda s: P(f'M{s*46}-16L{s*50}-58Q{s*46}-66 {s*38}-62L{s*12}-42Z', f) + P(f'M{s*39}-28L{s*42}-52 {s*24}-40Z', '#ffe3d0')) + P('M0-46C40-46 58-22 56 8 54 38 32 50 0 50S-54 38-56 8C-58-22-40-46 0-46Z', f) + P('M0 0C14-8 40-6 50 16 48 40 28 48 0 48S-48 40-50 16C-40-6-14-8 0 0Z', '#fff8ee') + mirror(lambda s: E(s*20, -22, 6, 4, '#fff8ee')) + eyes(22, -4, 6) + blush(37, 14, '#ff9d8f', 9) + E(0, 10, 8, 6, '#4a2b2f') + grin(17, 6) + P('M-5 24Q0 38 5 24Z', '#ff8fa0')
def orange():
    f = rg('#ffdca8', '#f7a955'); return mirror(lambda s: P(f'M{s*46}-18L{s*48}-62Q{s*46}-68 {s*38}-64L{s*10}-44Z', f) + P(f'M{s*39}-28L{s*41}-52 {s*21}-40Z', '#ffb7bf')) + P('M0-48C40-48 58-24 56 6 54 36 34 50 0 50S-54 36-56 6C-58-24-40-48 0-48Z', f) + L('M0-44V-26M-13-42V-30M13-42V-30M-54 2h13M-52 14h11M54 2h-13M52 14h-11', '#e2823a', 5) + E(0, 20, 26, 19, '#fff8ee') + closed(23, 0, 8) + P('M-5 10H5L0 16Z', '#ff8f9f') + grin(17, 5) + blush(37, 14, '#ff9d8f', 9)
def bunny():
    f = rg('#fff', '#f3dfe8'); return mirror(lambda s: E(s*20, -58, 14, 36, f, r=s*10) + E(s*20, -56, 7, 25, '#ffb7cb', r=s*10)) + P('M0-36C36-36 52-16 50 10 48 38 30 50 0 50S-48 38-50 10C-52-16-36-36 0-36Z', f) + eyes(20, 4, 6) + blush(34, 18, '#ff9fb8', 9) + P('M-5 14H5L0 19Z', '#ff8fae') + grin(20, 5) + T(30, -32, .36, bow())
def hamster(): 
    f = rg('#ffe3c0', '#e8b47a'); return mirror(lambda s: C(s*38, -38, 15, f) + C(s*38, -37, 8, '#ffb7bf')) + P('M0-46C38-46 56-22 58 10 58 40 34 50 0 50S-58 40-58 10C-56-22-38-46 0-46Z', f) + mirror(lambda s: E(s*30, 18, 24, 21, '#fff8ee')) + E(0, 26, 22, 20, '#fff8ee') + eyes(20, -8, 6) + blush(42, 12, '#ff9d8f', 9) + E(0, 4, 5, 4, '#e8798a') + grin(9, 4) + P('M-10 34Q0 10 10 34 6 46 0 46S-10 46-10 34Z', '#7a5a48') + L('M-3 40V28M3 40V28', '#fff', 2.5, .7)
def paw(a='#ffc3ad', b='#f08f7a'): f = rg(a, b); return P('M0 0C22 0 36 20 32 34 26 48 12 42 0 42S-26 48-32 34C-36 20-22 0 0 0Z', f) + ''.join(E(x, y, 11, 14, f, r=r) for x, y, r in [(-38, -4, -28), (-15, -24, -8), (15, -24, 8), (38, -4, 28)])
def bone(): return P('M-34-10C-40-34-66-24-56-4-70 14-44 32-34 12H34C44 32 70 14 56-4 66-24 40-34 34-10Z', rg('#fff', '#f0dcc3')) + gloss(-10, -3, 16, 3, 0, .9)
def yarn(): return L('M36 26C58 44 40 60 62 58', '#ff8fae', 5) + C(0, 0, 40, rg('#ffc3d4', '#f0708f')) + L('M-34-16Q0-34 34-14M-39 2Q0-16 39 4M-36 18Q0 2 34 22M-22-32Q-34 0-14 36M0-39Q-14 0 8 38M22-33Q8 0 28 28', '#fff', 3, .55)
def fish(a='#a9dcff', b='#5aa3e8'): return P('M30 0L62-26Q56 0 62 26Z', b) + E(0, 0, 44, 29, rg(a, b)) + L('M-8-16q9 16 0 32M8-20q10 20 0 40', '#fff', 3, .5) + E(-24, -5, 5, 6, '#2f3a5a') + C(-22, -8, 2, '#fff') + E(-19, 8, 6, 4, '#ffa9b8', o=.8)

# --- biển
def whale(): return P('M34 8C60 4 58-22 72-30 60-40 50-30 47-24 42-34 28-36 22-24 34-20 32-6 26 2Z', '#6fb0f0') + P('M-58 10C-58-30-20-40 6-28 32-16 40 6 40 18 30 46-10 48-30 44-50 40-58 28-58 10Z', rg('#b8dcff', '#5a9fe8')) + P('M-54 22C-30 34 8 34 34 24 24 44-8 46-28 43-44 39-52 32-54 22Z', '#f4faff') + E(-32, 6, 5, 6, '#2f3a5a') + C(-30, 3, 2, '#fff') + E(-22, 17, 8, 5, '#ffa9b8', o=.8) + L('M-46 18q6 5 11 0', '#2f3a5a', 3) + L('M-18-40V-52C-18-64-34-64-36-54M-18-52C-18-64-2-64 0-54', '#8fd0ff', 5)
def crab(): return mirror(lambda s: L(f'M{s*38} 22L{s*58} 34M{s*34} 32L{s*48} 48', '#e85f4e', 7) + L(f'M{s*36} 0Q{s*56}-6 {s*54}-24', '#e85f4e', 8) + P(f'M{s*54}-24C{s*34}-40 {s*42}-62 {s*56}-60L{s*54}-44 {s*66}-54C{s*80}-40 {s*68}-22 {s*54}-24Z', rg('#ff9d85', '#ea5b4a')) + L(f'M{s*13}-14V-32', '#e85f4e', 5) + C(s*13, -36, 9, '#fff') + C(s*13, -35, 5, '#3a2b35')) + E(0, 14, 44, 32, rg('#ff9d85', '#ea5b4a')) + blush(25, 14, '#ffc0a8', 9) + grin(12, 7, o=True) + gloss(-20, -2, 9, 5)
def shell(a='#ffd9e4', b='#ff9fbd'): return P('M0 44C-10 44-14 38-16 32-44 26-58-4-48-22-42-40-24-38-20-42-10-56 10-56 20-42 24-38 42-40 48-22 58-4 44 26 16 32 14 38 10 44 0 44Z', rg(a, b)) + L('M0 34V-46M-9 32L-32-34M9 32L32-34M-14 28L-48-14M14 28L48-14', '#fff', 3.5, .65)
def starfish(): return star('#ffd9a0', '#ff9a5c', True) + ''.join(C(x, y, 2.6, '#fff', o=.7) for x, y in [(0, -34), (-32, -10), (32, -10), (-20, 32), (20, 32)])
def coco(): return C(-4, 10, 42, rg('#c99a6e', '#8a5a3c')) + E(-4, -14, 34, 15, '#fffaf0') + E(-4, -13, 26, 10, '#e8f7ff') + L('M6-14L24-58 36-62', '#ff7a96', 6) + T(-28, -26, .5, flower(('#fff', '#ffd0e0'), '#ffc94d')) + eyes(12, 14, 4.5) + blush(24, 23, '#ff9d8f', 6) + grin(20, 4)
def ring(): return f'<g>{C(0, 0, 36, "none", "#fff", 26)}' + ''.join(f'<path d="M0-36A36 36 0 0 1 25.5-25.5" fill="none" stroke="#ff7f8f" stroke-width="26" transform="rotate({r})"/>' for r in (-22, 68, 158, 248)) + L('M-28-26Q-14-42 6-42', '#fff', 4, .7) + '</g>'
def shades(): return L('M-8-6Q0-14 8-6', '#ff6f91', 7) + mirror(lambda s: P(f'M{s*7}-16H{s*56}C{s*60} 22 {s*44} 26 {s*32} 26 {s*16} 26 {s*6} 12 {s*7}-16Z', rg('#ffb0c8', '#ff6f91')) + P(f'M{s*14}-9H{s*49}C{s*50} 14 {s*40} 19 {s*32} 19 {s*20} 19 {s*14} 8 {s*14}-9Z', lg('#5a4f8f', '#ff9fb0'))) + L('M-42-3l10 14M20-3l10 14', '#fff', 4, .6)
def turtle(): return ''.join(E(x, y, 14, 10, '#9fdc9a', r=r) for x, y, r in [(-34, 34, 30), (30, 36, -20)]) + P('M30 12C44-14 74-6 70 14 66 28 46 28 34 24Z', rg('#c8f0b0', '#8fd08a')) + P('M-50 28C-54-34 40-38 42 28Z', rg('#8fd8c0', '#3f9f8f')) + L('M-26 28L-16-4 8-4 18 28M-16-4L-24-16M8-4L16-18', '#e0fff4', 4, .6) + R(-54, 22, 100, 13, 6, '#f2e3b8') + E(56, 4, 4, 5, '#2f4a3a') + C(57.5, 1.5, 1.6, '#fff') + E(60, 14, 5, 3.5, '#ffa9a0') + L('M62 9q4 2 6-1', '#2f4a3a', 2.4)
def bear():
    f = rg('#ecc49a', '#cf9562'); return mirror(lambda s: C(s*36, -40, 18, f) + C(s*36, -39, 9, '#ffc0b8')) + P('M0-48C38-48 56-24 54 6 52 38 32 50 0 50S-52 38-54 6C-56-24-38-48 0-48Z', f) + E(0, 20, 25, 19, '#fff3e0') + eyes(23, -5, 6) + blush(38, 13, '#ff9d8f', 9) + E(0, 11, 8, 6, '#5a3830') + grin(19, 5) + T(0, -46, .44, berry(), -8)
def axo():
    return mirror(lambda s: ''.join(L(f'M{s*42} {-16+i*17}q{s*18} {-14+i*9} {s*28} {-28+i*22}', '#ff7fae', 11) for i in range(3))) + P('M0-46C36-46 54-26 54 4 54 34 34 48 0 48S-54 34-54 4C-54-26-36-46 0-46Z', rg('#ffe6f0', '#ffb8d2')) + eyes(24, -2, 6.5) + blush(37, 14, '#ff8fb8', 9) + grin(13, 6) + gloss(-22, -28, 13, 6)
def goat():
    return mirror(lambda s: P(f'M{s*16}-40C{s*20}-76 {s*56}-80 {s*58}-50 {s*48}-62 {s*36}-56 {s*36}-34Z', rg('#ffe0a0', '#dba04c')) + P(f'M{s*44}-14C{s*66}-26 {s*82}-12 {s*82} 2 {s*68} 10 {s*52} 6 {s*46} 0Z', rg('#fff', '#ffe3d3'))) + P('M0-44C36-44 52-22 50 8 48 38 30 50 0 50S-48 38-50 8C-52-22-36-44 0-44Z', rg('#fff', '#fbe8d8')) + ''.join(C(x, y, r, rg('#fff', '#f7e3d0')) for x, y, r in [(-24, -36, 15), (24, -36, 15), (0, -44, 18), (-10, -28, 12), (12, -28, 12)]) + eyes(21, 0, 6) + blush(34, 15, '#ff9f9a', 9) + P('M-6 12H6L0 18Z', '#f28f98') + grin(20, 5)

# --- giao diện app
def camera():
    return R(-24, -46, 34, 18, 8, rg('#d9c6ff', '#a98bf0')) + C(36, -36, 7, rg('#ff9db8', '#f4557f')) + R(-56, -34, 112, 82, 24, rg('#ffd3e6', '#f58fbd')) + R(-56, 6, 112, 14, 0, '#fff', o=.35) + C(0, 6, 31, '#fff') + C(0, 6, 24, rg('#8fb8ff', '#4a55b8')) + C(0, 6, 13, rg('#5f6fd0', '#2c2f73')) + C(-8, -3, 6, '#fff', o=.9) + C(9, 14, 3, '#fff', o=.7) + eyes(43, 2, 3.8) + mirror(lambda s: E(s*43, 14, 6, 4, '#ff7fa8', o=.8)) + C(40, -20, 5, '#fff7c9') + gloss(-40, -22, 9, 5)
def clapper():
    def bar(y): return f'<g><rect x="-52" y="{y}" width="104" height="22" rx="7" fill="#4b4470"/>' + ''.join(P(f'M{x} {y}h14l-10 22h-14Z', '#fff') for x in (-36, -8, 20)) + '</g>'
    return f'<g transform="rotate(-12 -46 -22)">{bar(-48)}</g>' + bar(-24) + R(-52, -4, 104, 56, 14, rg('#c5b5ff', '#8a73e0')) + eyes(17, 18, 5.5) + blush(32, 29, '#ff9fd0', 8) + grin(27, 6) + T(40, 40, .2, star())
def bin_():
    f = rg('#c9ecff', '#77b8ec')
    return T(20, -40, .5, P('M-20-18L14-24 24 12-12 20Z', '#fff') + L('M-10-8l20-4M-7 3l18-4', '#b9c7dd', 4), 12) + P('M-38-20H38L30 46Q29 54 20 54H-20Q-29 54-30 46Z', f) + L('M-24-8l5 52M24-8l-5 52', '#fff', 4, .6) + f'<g transform="rotate(-9 0 -28)">{R(-46, -34, 92, 16, 8, rg("#e2f5ff", "#8cc6f2"))}{R(-13, -45, 26, 13, 6, rg("#e2f5ff", "#8cc6f2"))}</g>' + eyes(13, 8, 5.5) + blush(24, 20, '#ff9fb8', 7) + grin(18, 5)
def rainy():
    return ''.join(P(f'M{x} {y}C{x+7} {y+11} {x+5} {y+18} {x} {y+18}S{x-7} {y+11} {x} {y}Z', rg('#bfe4ff', '#5aa8f0')) for x, y in [(-34, 34), (-10, 42), (16, 36), (40, 40)]) + T(0, -8, 1, P('M-52 30C-84 30-86-6-58-10-58-40-18-50 0-28 16-46 52-34 50-8 82-10 84 30 54 30Z', rg('#eef2fb', '#b3c0dc')) + gloss(-34, -16, 12, 7, -20, .9) + eyes(18, 0, 5, '#4a5478') + blush(33, 12, '#ffb3cf', 7) + L('M-7 18q7-8 14 0', '#4a5478', 3.2))

# --- khung caption (img/kc)
def pine():
    """Cây thông phủ tuyết, cao 220, chưa có đèn và ngôi sao: hai thứ đó do app vẽ để nhấp nháy."""
    body, snow = '', ''
    for y, w in [(84, 78), (44, 66), (6, 53), (-30, 40), (-62, 27)]:
        d = f'M0 {y-58}C{w*.26:.1f} {y-34} {w*.6:.1f} {y-14} {w} {y}C{w*.94:.1f} {y+11} {w*.74:.1f} {y+12} {w*.62:.1f} {y+5}C{w*.52:.1f} {y+17} {w*.3:.1f} {y+17} {w*.2:.1f} {y+9}C{w*.1:.1f} {y+18} {-w*.1:.1f} {y+18} {-w*.2:.1f} {y+9}C{-w*.3:.1f} {y+17} {-w*.52:.1f} {y+17} {-w*.62:.1f} {y+5}C{-w*.74:.1f} {y+12} {-w*.94:.1f} {y+11} {-w} {y}C{-w*.6:.1f} {y-14} {-w*.26:.1f} {y-34} 0 {y-58}Z'
        body += (f'<g transform="translate(0 {y*.12+5:.1f}) scale(.88)">{P(d, "#0f4f38", o=.38)}</g>' if y < 84 else '') + P(d, lg('#5fcb8c', '#1d7f57')) + P(f'M0 {y-58}C{-w*.26:.1f} {y-34} {-w*.6:.1f} {y-14} {-w} {y}C{-w*.7:.1f} {y-4} {-w*.36:.1f} {y-14} 0 {y-58}Z', '#a9f0c0', o=.38)
        body += ''.join(P(f'M{s*w} {y}C{s*w*.86:.1f} {y-6} {s*w*.66:.1f} {y-13} {s*w*.5:.1f} {y-21}C{s*w*.46:.1f} {y-12} {s*w*.56:.1f} {y-5} {s*w*.66:.1f} {y-3}C{s*w*.76:.1f} {y+4} {s*w*.9:.1f} {y+6} {s*w} {y}Z', '#fff') for s in (-1, 1))
        snow += L(f'M{-w*.5:.1f} {y-9}Q0 {y+6} {w*.5:.1f} {y-9}', '#ffe08a', 3.2, .95, '1 9')
    return R(-11, 88, 22, 26, 5, lg('#a8714a', '#7c4e30')) + body + snow + P('M0-122C7-112 12-104 17-98 10-92-10-92-17-98-12-104-7-112 0-122Z', '#fff')
def cabin():
    wall = lg('#c98a5a', '#96603a'); snow = rg('#fff', '#dbe8f8')
    return R(24, -58, 17, 34, 3, '#a65d4a') + R(20, -64, 25, 12, 6, snow) + P('M-44-6L0-46 44-6V44H-44Z', wall) + ''.join(L(f'M-44 {y}H44', '#7c4c2c', 2.2, .35) for y in (6, 18, 30)) + P('M-60-2L0-58 60-2C62 8 52 12 46 6L0-34-46 6C-52 12-62 8-60-2Z', snow) + R(-31, 2, 24, 22, 4, '#fff0b8', '#6f4327', 4) + L('M-19 3V23M-30 13H-8', '#6f4327', 3) + P('M9 44V14Q9 4 20 4T31 14V44Z', '#7a3f2a') + C(25, 28, 2.4, '#ffd76b') + C(0, -16, 6, '#fff0b8', '#6f4327', 3) + E(0, 46, 62, 9, snow)
def coin(): return C(0, 0, 40, rg('#fff3bd', '#eda52a')) + C(0, 0, 31, 'none', '#cf8a1c', 3, .65) + R(-10, -10, 20, 20, 3, '#c67d14', '#ffe59a', 3) + gloss(-16, -20, 10, 5, -35, .8)
def tabby(shut=False):
    """Mèo cam ló đầu, nhìn thẳng. shut: nhắm mắt."""
    f = rg('#ffdca8', '#f59f4a')
    face = closed(22, 1, 9) if shut else mirror(lambda s: E(s*22, -1, 9, 11, '#4a2b2f') + C(s*22+3, -5.5, 3.8, '#fff') + C(s*22-3, 4, 1.9, '#fff', o=.85))
    return mirror(lambda s: P(f'M{s*47}-16L{s*51}-62Q{s*49}-70 {s*41}-66L{s*9}-44Z', f) + P(f'M{s*41}-28L{s*44}-54 {s*22}-41Z', '#ffb7bf')) + P('M0-48C41-48 59-24 57 6 55 36 34 50 0 50S-55 36-57 6C-59-24-41-48 0-48Z', f) + L('M0-45V-25M-14-43V-29M14-43V-29M-55 4h13M-53 16h11M55 4h-13M53 16h-11', '#dd7a2f', 5) + E(0, 21, 27, 19, '#fff8ee') + face + P('M-5.500 10H5.500L0 16.500Z'.replace('.500', '.5'), '#ff8f9f') + grin(17.5, 5) + blush(38, 16, '#ff9d8f', 9)
def pawtop(): return P('M-20 16C-26 2-20-17 0-17S26 2 20 16C14 24-14 24-20 16Z', rg('#ffe3b8', '#f7ac5c')) + L('M-7 20V9M7 20V9', '#dd7a2f', 3.4)
def tassel(): return L('M0-60V-34', '#f2b33d', 5) + R(-11, -38, 22, 15, 6, rg('#ffeeb0', '#f2b33d')) + P('M-10-24H10L15 40Q0 48-15 40Z', lg('#ff6a5c', '#c81f38')) + L('M-5-22L-7 42M0-22V44M5-22L7 42', '#ffb0a0', 2, .6) + R(-11, -12, 22, 7, 3, '#ffd76b')
