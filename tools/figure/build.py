#!/usr/bin/env python3
"""Builds the loadout figure: for the male, female and neutral builds, a shaded picture of the body in a relaxed stance
(img/body-*.webp) and, in js/body.js, its outline, the outline of every zone a piece of the loadout sits on, and where a
leader line meets each zone. The zones come from the model's own skin weights and joints, so they follow each build.

    python3 tools/figure/build.py --mpfb /path/to/mpfb2

Needs numpy, opencv-python and pillow. See README.md in this folder for where the model comes from and its licence."""
import argparse, json, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import numpy as np, cv2
from PIL import Image
import mesh

ap = argparse.ArgumentParser()
ap.add_argument('--mpfb', required=True, help='a checkout of github.com/makehumancommunity/mpfb2')
ap.add_argument('--out', default=str(pathlib.Path(__file__).resolve().parent.parent.parent), help='the app folder (default: this repository)')
ap.add_argument('--px', type=float, default=2.4, help='pixels of the picture to one unit of the figure')
args = ap.parse_args()
mesh.DATA = os.path.join(args.mpfb, 'src', 'mpfb', 'data', '')
OUT = args.out
os.makedirs(os.path.join(OUT, 'img'), exist_ok=True)

TOP, SOLE = 12.0, 410.0                 # the figure's own coordinates: the top of the head and the soles. x 0 is the centre line.
PX, SS = args.px, 2                     # pixels to a unit in the saved picture, and the supersampling it is drawn at
CLOTH = np.array([0xd2, 0xce, 0xb4]) / 255      # the picture is the body in pale cloth; the page darkens what carries nothing
# A relaxed stance: the model's rest pose has the arms held out, so each arm is turned down about its shoulder.
STANCE = {'clavicle_l': [('z', -4)], 'clavicle_r': [('z', 4)], 'upperarm_l': [('z', -26)], 'upperarm_r': [('z', 26)],
          'lowerarm_l': [('z', -4)], 'lowerarm_r': [('z', 4)]}
FINGERS = [f'{f}_0{i}_{s}' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3) for s in 'lr']
# Which side of the body a leader line comes to: the page keeps these zones in its left column, the others in its right.
LEFT = ('head', 'eyes', 'back', 'torso', 'hands')

V0, F = mesh.load_obj()
# The body with the model's own "tights" helper over it: a plain body suit, so the figure is clothed. The eye helpers fill the sockets.
T = mesh.tris_of(F, {'body', 'helper-tights', 'helper-l-eye', 'helper-r-eye'})
rig, W = mesh.load_rig()
BW = {k: mesh.bone_weight(W, len(V0), v) for k, v in {
    'head': ['head'], 'neck': ['neck_01'],
    'handL': ['hand_l'] + [b for b in FINGERS if b.endswith('_l')], 'handR': ['hand_r'] + [b for b in FINGERS if b.endswith('_r')],
    'foreL': ['lowerarm_l'], 'arms': ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'],
    'torso': ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'],
    'legs': ['thigh_l', 'thigh_r', 'calf_l', 'calf_r'], 'feet': ['foot_l', 'foot_r', 'ball_l', 'ball_r']}.items()}


def path_of(mask, k, ox, oy, eps, min_area=40):
    """The outline of a mask as an SVG path in the figure's coordinates. k: pixels to a unit; ox, oy: the pixel of the origin."""
    m = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.4) > .5
    cs, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    d = ''
    for c in cs:
        if cv2.contourArea(c) < min_area: continue
        c = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(c) < 3: continue
        num = lambda v: (f'{v:.1f}'.rstrip('0').rstrip('.') or '0').replace('-0.', '-.').lstrip('0') or '0'
        d += 'M' + 'L'.join(f'{num((x - ox) / k)} {num((y - oy) / k)}' for x, y in c) + 'Z'
    return d


def build(sex):
    V = mesh.shape(V0, sex); J = mesh.joints(V, F)
    V = mesh.pose(V, J, rig, W, STANCE); J = mesh.joints(V, F)
    used = np.unique(T); top, bot = V[used, 1].max(), V[used, 1].min(); half = np.abs(V[used, 0]).max()
    unit = (SOLE - TOP) / (top - bot)                      # units to a decimetre
    k = PX * SS; pad = 4                                   # pad in units
    Wd = int(np.ceil((2 * half * unit + 2 * pad) * k / SS)) * SS; Hd = int(np.ceil((SOLE + pad) * k / SS)) * SS
    ox, oy = Wd / 2, 0.0                                   # the pixel of the figure's (0, 0)
    P = np.stack([ox + V[:, 0] * unit * k, oy + (TOP + (top - V[:, 1]) * unit) * k, V[:, 2]], axis=1)
    tri, b0, b1 = mesh.raster(P, T, Wd, Hd)
    m = tri >= 0; t = tri[m]; w0, w1 = b0[m].astype(np.float64), b1[m].astype(np.float64); w2 = 1 - w0 - w1
    ia, ib, ic = T[t, 0], T[t, 1], T[t, 2]
    lerp = lambda a: w0 * a[ia] + w1 * a[ib] + w2 * a[ic] if a.ndim == 1 else w0[:, None] * a[ia] + w1[:, None] * a[ib] + w2[:, None] * a[ic]
    N = mesh.vertex_normals(V, T); n = lerp(N); n /= np.linalg.norm(n, axis=1)[:, None]
    p = lerp(V)                                            # where on the body each pixel is
    bw = {kk: lerp(v) for kk, v in BW.items()}

    # ---- the picture: lit from the upper left, a weaker light from the right, and a little brightness where the surface turns away
    nz = np.clip(n[:, 2], 0, 1); fres = (1 - nz) ** 2.0
    L1 = np.array([-.45, .5, .74]); L1 /= np.linalg.norm(L1); L2 = np.array([.6, .1, .55]); L2 /= np.linalg.norm(L2)
    lit = np.clip(.2 + .8 * (np.clip(n @ L1, 0, 1) * .85 + np.clip(n @ L2, 0, 1) * .22) + .25 * fres, 0, 1)
    g = np.zeros((Hd, Wd)); g[m] = lit
    la = cv2.resize(np.stack([g, m.astype(np.float64)], axis=-1), (Wd // SS, Hd // SS), interpolation=cv2.INTER_AREA)
    g2 = np.where(la[..., 1] > 1e-3, la[..., 0] / np.maximum(la[..., 1], 1e-3), 0)           # undo the darkening at the edge
    rgba = np.concatenate([np.clip(g2[..., None] * CLOTH, 0, 1), la[..., 1:2]], axis=-1)
    name = f'img/body-{sex}.webp'
    Image.fromarray((rgba * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name), 'WEBP', quality=82, method=6)

    # ---- the zones: which piece of the loadout each pixel of the body belongs to
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    eye = (J['l-eye'] + J['r-eye']) / 2; h2 = top - eye[1]
    head = bw['head'] > .5
    hands = (bw['handL'] + bw['handR']) > .5
    ankle = (J['l-ankle'][1] + J['r-ankle'][1]) / 2
    feet = ((bw['feet'] + bw['legs']) > .5) & (y < ankle + .85)                              # a shoe, to just above the ankle
    hat = head & (y > eye[1] + .34 * h2)                                                     # from above the brow
    eyes = head & (z > eye[2] - .62) & (np.abs(y - eye[1]) < .19 * h2)                       # a band across the front of the face
    face = head & (z > eye[2] - .5 - .35 * np.clip((eye[1] - y) / h2, 0, 1)) & (y < eye[1] - .24 * h2)   # a cup over nose, mouth and chin
    neck = (bw['neck'] > .5) | (head & ~(z > eye[2] - .95) & (y < eye[1] - .78 * h2))
    Hn, El = J['l-hand'], J['l-elbow']; u = (El - Hn) / np.linalg.norm(El - Hn); s = (p - Hn) @ u
    wrist = (bw['foreL'] + bw['handL'] > .5) & (x > 0) & (s > .1) & (s < .62)                # a band on the left forearm
    sh = J['l-shoulder']; hip = (J['l-upper-leg'][1] + J['r-upper-leg'][1]) / 2
    body = (bw['torso'] + bw['arms'] + bw['legs']) > .5
    y1, y0 = sh[1] + 1.3, sh[1] - 2.6                      # a pack's straps: from over the shoulder out to the side of the ribs
    f = np.clip((y1 - y) / (y1 - y0), 0, 1); xs = (.50 + .16 * f + .30 * f ** 3) * sh[0]
    strap = body & (bw['arms'] < .45) & (y < y1) & (y > y0) & (np.abs(np.abs(x) - xs) < .25)
    back = strap | (body & (np.abs(y - (sh[1] - .62)) < .075) & (np.abs(x) < xs))            # and the strap across the chest
    outfit = ~head & ~(bw['neck'] > .5) & ~hands & ((bw['arms'] > .5) | (body & (y > hip - .3)))   # torso and arms, to a hem at the hips
    order = [('hands', hands), ('wrist', wrist), ('feet', feet), ('head', hat), ('eyes', eyes), ('face', face), ('neck', neck), ('back', back), ('torso', outfit)]
    # A zone takes what no zone before it took. The torso is the one that runs on under others: a strap and a watch lie over the
    # cloth, so the garment is whole whether or not they are there.
    taken = np.zeros(len(x), bool); under = np.zeros(len(x), bool); zones, at = {}, {}
    yy, xx = np.nonzero(m)
    for zname, zm in order:
        zm = zm & ~(under if zname == 'torso' else taken); taken |= zm
        if zname not in ('back', 'wrist'): under |= zm
        mk = np.zeros((Hd, Wd), bool); mk[yy[zm], xx[zm]] = True
        mk = cv2.morphologyEx(mk.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)).astype(bool) & m
        zones[zname] = path_of(mk, k, ox, oy, 1.1)
        side = -1 if zname in LEFT else 1
        sel = zm & (x * side > (.05 if zname in ('face', 'neck') else 0))
        if zname == 'torso': sel = sel & (bw['arms'] < .3) & (y > sh[1] - 2.6) & (y < sh[1] - .9) & (np.abs(x) > .45 * sh[0])
        if zname == 'back': sel = sel & strap & (y > sh[1] - 1.0)
        at[zname] = [round(float(np.median(xx[sel]) - ox) / k, 1), round(float(np.median(yy[sel]) - oy) / k, 1)]
    sil = path_of(m, k, ox, oy, 1.0)
    size = os.path.getsize(os.path.join(OUT, name))
    print(f'{sex}: {name} {Wd // SS}x{Hd // SS} {size} bytes; outline {len(sil)}; zones {sum(len(v) for v in zones.values())}')
    return {'src': name, 'img': [round(-ox / k, 2), 0, round(Wd / k, 2), round(Hd / k, 2)], 'half': round(float(half * unit), 1),
            'sil': sil, 'zones': {zn: zones[zn] for zn in sorted(zones)}, 'at': {zn: at[zn] for zn in sorted(at)}}


out = {sex: build(sex) for sex in 'mfn'}
head = ('// The body of the loadout figure, for the male (m), female (f) and neutral (n) builds: the picture, its outline, the outline of\n'
        '// every zone a piece sits on, and where a leader line meets each zone. Coordinates: x 0 is the centre line, y 12 the top of the\n'
        '// head, y 410 the soles. img is [x, y, width, height] of the picture in the same coordinates.\n'
        '// Generated by tools/figure/build.py from the MakeHuman base mesh (CC0). Do not edit by hand.\n')
open(os.path.join(OUT, 'js', 'body.js'), 'w', encoding='utf-8').write(head + 'export const BODY = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print('js/body.js', os.path.getsize(os.path.join(OUT, 'js', 'body.js')), 'bytes')
