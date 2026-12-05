# python3 tools/draw-thumbs.py   Draws the thumbnails for the exercises added 2026-12-02 (Queue #69) and 2026-12-05 (Queue #73) in the same style
# as the first 20 (data/thumbs/*.svg): a woman in grey, the target muscle in coral, on a rounded cream tile.
# Each pose is a list of joints; limbs are tapered shapes with round ends. Writes data/thumbs/<id>.svg.
# ✍️ Claude · 2026-12-02
# edited by ✍️ Claude · 2026-12-05 — two chest thumbnails (Queue #73)
import math, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SKIN, HAIR, TILE, FLOOR = '#D8CEC9', '#52203A', '#FFF1E8', '#F6C9B0'
KIT, KIT2, MUS, MUS_LINE = '#A3949C', '#8A7B84', '#EE5A4A', '#B8382C'
f = lambda v: f'{v:.1f}'

def limb(a, b, ra, rb):
    (x1, y1), (x2, y2) = a, b
    d = math.hypot(x2 - x1, y2 - y1) or 1
    nx, ny = -(y2 - y1) / d, (x2 - x1) / d
    pts = [(x1 + nx * ra, y1 + ny * ra), (x2 + nx * rb, y2 + ny * rb), (x2 - nx * rb, y2 - ny * rb), (x1 - nx * ra, y1 - ny * ra)]
    return (f'<polygon points="{" ".join(f(x) + "," + f(y) for x, y in pts)}" fill="{SKIN}"/>'
            f'<circle cx="{f(x1)}" cy="{f(y1)}" r="{ra}" fill="{SKIN}"/><circle cx="{f(x2)}" cy="{f(y2)}" r="{rb}" fill="{SKIN}"/>')

def line(pts, color=KIT, w=6):
    return f'<polyline points="{" ".join(f(x) + "," + f(y) for x, y in pts)}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'

def muscle(a, b, half, shift=0.0):
    """A coral muscle along a→b (half = half-width), shifted sideways by `shift`, with three fibre lines."""
    (x1, y1), (x2, y2) = a, b
    d = math.hypot(x2 - x1, y2 - y1) or 1
    nx, ny = -(y2 - y1) / d, (x2 - x1) / d
    cx, cy = (x1 + x2) / 2 + nx * shift, (y1 + y2) / 2 + ny * shift
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1))
    out = f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(d / 2)}" ry="{f(half)}" transform="rotate({f(ang)} {f(cx)} {f(cy)})" fill="{MUS}" stroke="{MUS_LINE}" stroke-width=".6"/>'
    for k in (-0.45, 0, 0.45):
        ox, oy = nx * half * k, ny * half * k
        sx, sy = cx - (x2 - x1) * 0.32 + ox, cy - (y2 - y1) * 0.32 + oy
        ex, ey = cx + (x2 - x1) * 0.32 + ox, cy + (y2 - y1) * 0.32 + oy
        out += f'<polyline points="{f(sx)},{f(sy)} {f(ex)},{f(ey)}" fill="none" stroke="{MUS_LINE}" stroke-width="0.55" stroke-linecap="round" opacity="0.55"/>'
    return out

def head(face, facing=1, tilt=25):
    x, y = face
    hx, hy = x - 4.2 * facing, y - 1.65
    px, py = x - 10.35 * facing, y + 0.6
    return (f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="3" ry="5.5" transform="rotate({tilt * facing} {f(px)} {f(py)})" fill="{HAIR}"/>'
            f'<circle cx="{f(hx)}" cy="{f(hy)}" r="7.5" fill="{HAIR}"/><circle cx="{f(x)}" cy="{f(y)}" r="6.15" fill="{SKIN}"/>')

def body(p, facing=1, far=True):
    """p: joints. Far-side arm and leg first, then the torso, then the near side."""
    s = ''
    if far:
        if 'knee2' in p: s += limb(p['hip'], p['knee2'], 7.0, 4.5) + limb(p['knee2'], p['ankle2'], 4.2, 2.8) + limb(p['ankle2'], p['toe2'], 2.6, 2.1)
        if 'elbow2' in p: s += limb(p['shoulder'], p['elbow2'], 3.5, 3.0) + limb(p['elbow2'], p['hand2'], 2.8, 2.3)
    s += limb(p['shoulder'], p['hip'], 8.5, 7.5)
    s += limb(p['hip'], p['knee'], 7.5, 5.25) + limb(p['knee'], p['ankle'], 4.5, 3.0) + limb(p['ankle'], p['toe'], 2.75, 2.25)
    s += limb(p['shoulder'], p['elbow'], 3.75, 3.25) + limb(p['elbow'], p['hand'], 3.0, 2.5)
    return s

def svg(inner):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img"><rect width="120" height="120" rx="22" fill="{TILE}"/>{inner}</svg>'

floor = f'<rect x="8" y="96" width="104" height="5" rx="2.5" fill="{FLOOR}"/>'
D = {}

# 1. Single-leg glute bridge: on her back, hips up, one leg straight up.
p = dict(shoulder=(30, 86), hip=(60, 70), knee=(80, 62), ankle=(86, 90), toe=(96, 92),
         knee2=(70, 48), ankle2=(80, 26), toe2=(86, 22), elbow=(40, 92), hand=(52, 93))
D['Single_Leg_Glute_Bridge'] = svg(floor + body(p) + muscle((52, 78), (68, 66), 6.5) + head((19, 85), facing=-1, tilt=90))

# 2. Band side walk: from the front, knees bent and pushing out against a band, hands on hips.
def front_leg(hip, knee, ankle, toe):
    return limb(hip, knee, 7.0, 5.0) + limb(knee, ankle, 4.3, 3.0) + limb(ankle, toe, 2.6, 2.2)
inner = floor
inner += front_leg((52, 64), (42, 80), (40, 95), (34, 96)) + front_leg((68, 64), (78, 80), (80, 95), (86, 96))
inner += limb((60, 36), (60, 62), 9.5, 9.0)                                    # torso, front
inner += limb((51, 38), (44, 50), 3.5, 3.0) + limb((44, 50), (51, 61), 3.0, 2.5)    # hands on hips
inner += limb((69, 38), (76, 50), 3.5, 3.0) + limb((76, 50), (69, 61), 3.0, 2.5)
inner += line([(44, 80), (76, 80)], KIT2, 2.5)                                  # the band above the knees
inner += muscle((47, 58), (52, 70), 4.5) + muscle((73, 58), (68, 70), 4.5)      # side of the hips
inner += f'<circle cx="60" cy="22" r="7.5" fill="{HAIR}"/><circle cx="60" cy="24" r="6.15" fill="{SKIN}"/>'
D['Monster_Walk'] = svg(inner)

# 3. Cable pull-through: hips pushed back, flat back, rope between the legs to a low pulley behind her.
p = dict(shoulder=(74, 50), hip=(46, 60), knee=(58, 78), ankle=(54, 95), toe=(62, 96),
         knee2=(54, 78), ankle2=(48, 95), toe2=(56, 96), elbow=(70, 64), hand=(62, 78))
kit = line([(14, 40), (14, 96)], KIT, 6) + line([(14, 90), (24, 90)], KIT, 4) + line([(24, 90), (62, 79)], KIT2, 1.5)
D['Pull_Through'] = svg(floor + kit + body(p) + muscle((38, 64), (52, 56), 6.5) + head((82, 46), tilt=60))

# 4. Step-up with knee raise: standing on a low box, the other knee up at hip height.
p = dict(shoulder=(58, 30), hip=(58, 56), knee=(60, 70), ankle=(60, 84), toe=(68, 85),
         knee2=(74, 56), ankle2=(76, 72), toe2=(84, 73), elbow=(54, 42), hand=(60, 52))
box = f'<rect x="44" y="86" width="44" height="12" rx="3" fill="{KIT}"/>'
D['Step-up_with_Knee_Raise'] = svg(floor + box + body(p) + muscle((52, 52), (54, 66), 6.0) + head((61, 18)))

# 5. Hack squat: back flat on a slanted pad, knees bent, feet on the plate.
p = dict(shoulder=(40, 46), hip=(52, 72), knee=(76, 62), ankle=(80, 88), toe=(88, 86),
         elbow=(34, 58), hand=(38, 66))
kit = line([(28, 30), (60, 94)], KIT, 7) + line([(74, 94), (100, 82)], KIT, 5) + line([(60, 94), (100, 94)], KIT2, 3)
D['Hack_Squat'] = svg(floor + kit + body(p, far=False) + muscle((56, 70), (74, 62), 5.5, shift=-1.5) + head((38, 33), tilt=40))

# 6. Swiss ball leg curl: on her back, hips up, heels pulling the ball in.
p = dict(shoulder=(28, 88), hip=(56, 74), knee=(76, 58), ankle=(86, 74), toe=(92, 70),
         elbow=(40, 94), hand=(52, 94))
ball = f'<circle cx="92" cy="84" r="12" fill="{KIT}"/>'
D['Ball_Leg_Curl'] = svg(floor + ball + body(p, far=False) + muscle((60, 72), (74, 62), 5.0, shift=-3.0) + head((17, 88), facing=-1, tilt=90))

# 7. Straight-arm pulldown: standing, leaning a little, straight arms pushing the bar down to her thighs.
p = dict(shoulder=(54, 34), hip=(48, 62), knee=(50, 80), ankle=(48, 95), toe=(56, 96),
         knee2=(46, 80), ankle2=(42, 95), toe2=(50, 96), elbow=(62, 48), hand=(64, 62))
kit = line([(104, 14), (104, 96)], KIT, 6) + line([(104, 16), (96, 16)], KIT, 4) + line([(96, 16), (66, 62)], KIT2, 1.5) + line([(60, 62), (72, 62)], KIT, 3)
D['Straight-Arm_Pulldown'] = svg(floor + kit + body(p) + muscle((47, 38), (44, 56), 5.0, shift=2.0) + head((60, 22), tilt=30))

# 8. Machine row: sitting tall, pulling the handles to her ribs, elbows back.
p = dict(shoulder=(46, 40), hip=(42, 68), knee=(64, 70), ankle=(66, 88), toe=(74, 89),
         elbow=(36, 54), hand=(56, 54))
kit = (line([(22, 74), (60, 74)], KIT, 6) + line([(34, 74), (34, 96)], KIT, 4) + line([(92, 30), (92, 96)], KIT, 6)
       + line([(92, 52), (62, 54)], KIT2, 2) + line([(80, 92), (80, 96), (100, 96)], KIT, 3))
D['Leverage_Iso_Row'] = svg(floor + kit + body(p, far=False) + muscle((38, 44), (38, 60), 5.5, shift=3.0) + head((52, 27), tilt=25))

# 9. Incline chest press machine (Queue #73): seated against a reclined pad, pushing the handles up and forward.
p = dict(shoulder=(48, 42), hip=(44, 70), knee=(66, 70), ankle=(68, 88), toe=(76, 89),
         elbow=(62, 54), hand=(78, 40))
kit = (line([(34, 76), (40, 30)], KIT, 6) + line([(30, 76), (62, 76)], KIT, 6) + line([(44, 76), (44, 96)], KIT, 4)
       + line([(100, 14), (100, 96)], KIT, 6) + line([(100, 30), (80, 40)], KIT, 4) + line([(78, 34), (78, 46)], KIT2, 3))
D['Leverage_Incline_Chest_Press'] = svg(floor + kit + body(p, far=False) + muscle((54, 42), (53, 52), 3.6, shift=-1.0) + head((51, 29), tilt=15))

# 10. Incline push-up (Queue #73): body in one straight line, hands on a bench, arms straight.
p = dict(shoulder=(80, 52), hip=(51, 72), knee=(36, 83), ankle=(22, 92), toe=(16, 96),
         elbow=(83, 62), hand=(86, 72))
bench = f'<rect x="78" y="72" width="32" height="6" rx="2" fill="{KIT}"/>' + line([(82, 78), (82, 96)], KIT, 4) + line([(106, 78), (106, 96)], KIT, 4)
D['Incline_Push-Up'] = svg(floor + bench + body(p, far=False) + muscle((76, 59), (66, 65), 4.5, shift=-3.0) + head((90, 45), tilt=60))

for k, v in D.items():
    with open(os.path.join(ROOT, 'data', 'thumbs', f'{k}.svg'), 'w') as fh:
        fh.write(v)
print('wrote', len(D))
