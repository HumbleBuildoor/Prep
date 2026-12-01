"""Loads the MakeHuman base mesh, shapes it male, female or neutral with the project's own macro targets, poses it with the
project's own rig and skin weights, and draws it front-on. Nothing is drawn by hand: the body is the model's.
The mesh, targets, rig and weights are CC0 (MPFB2: LICENSE.ASSETS.md). They are not part of this repository: see README.md."""
import gzip, json, os
import numpy as np

DATA = ''          # set by the caller: <mpfb2 checkout>/src/mpfb/data/


def load_obj(path=None):
    """-> V (n, 3), faces: list of (group, (i, j, k[, l]))"""
    V, F, g = [], [], ''
    for line in open(path or DATA + '3dobjs/base.obj'):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            g = line.split()[1]
        elif line.startswith('f '):
            F.append((g, tuple(int(t.split('/')[0]) - 1 for t in line.split()[1:])))
    return np.array(V), F


def load_target(name):
    """A target: the vertices it moves and by how much. -> (idx, d)"""
    path = DATA + 'targets/' + name + '.target.gz'
    idx, d = [], []
    with gzip.open(path, 'rt') as f:
        for line in f:
            p = line.split()
            if len(p) == 4 and not line.startswith('#'):
                idx.append(int(p[0])); d.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, dtype=int), np.array(d).reshape(-1, 3)


def shape(V, sex):
    """The young adult of average build: the three ethnic macro targets in equal parts, as MakeHuman's own default does.
    sex: 'm', 'f', or 'n' for halfway between."""
    out = V.copy()
    parts = {'m': [('male', 1.0)], 'f': [('female', 1.0)], 'n': [('male', .5), ('female', .5)]}[sex]
    for gender, w in parts:
        for race in ('caucasian', 'asian', 'african'):
            idx, d = load_target(f'macrodetails/{race}-{gender}-young')
            out[idx] += d * (w / 3)
        if gender == 'female':
            name = 'breast/female-young-averagemuscle-averageweight-averagecup-averagefirmness'
            if os.path.exists(DATA + 'targets/' + name + '.target.gz'):
                idx, d = load_target(name)
                if len(idx): out[idx] += d * w
    return out


def tris_of(F, groups):
    T = []
    for g, f in F:
        if g in groups:
            for k in range(1, len(f) - 1): T.append((f[0], f[k], f[k + 1]))
    return np.array(T, dtype=int)


def joints(V, F):
    """The centre of every joint helper: {name: xyz}"""
    acc = {}
    for g, f in F:
        if g.startswith('joint-'): acc.setdefault(g[6:], set()).update(f)
    return {k: V[sorted(v)].mean(axis=0) for k, v in acc.items()}


def vertex_normals(V, T):
    n = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    ln = np.linalg.norm(n, axis=1); ln[ln == 0] = 1
    return n / ln[:, None]


def raster(P, T, W, H):
    """A z-buffer. P: screen x, y in pixels and depth (larger is nearer). -> tri (H, W) int, -1 where empty; b0, b1 barycentrics."""
    zbuf = np.full((H, W), -np.inf); tri = np.full((H, W), -1, dtype=np.int32)
    b0 = np.zeros((H, W), dtype=np.float32); b1 = np.zeros((H, W), dtype=np.float32)
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    mnx = np.floor(np.minimum(np.minimum(A[:, 0], B[:, 0]), C[:, 0])).astype(int).clip(0, W - 1)
    mxx = np.ceil(np.maximum(np.maximum(A[:, 0], B[:, 0]), C[:, 0])).astype(int).clip(0, W - 1)
    mny = np.floor(np.minimum(np.minimum(A[:, 1], B[:, 1]), C[:, 1])).astype(int).clip(0, H - 1)
    mxy = np.ceil(np.maximum(np.maximum(A[:, 1], B[:, 1]), C[:, 1])).astype(int).clip(0, H - 1)
    den = (B[:, 1] - C[:, 1]) * (A[:, 0] - C[:, 0]) + (C[:, 0] - B[:, 0]) * (A[:, 1] - C[:, 1])
    for t in range(len(T)):
        if abs(den[t]) < 1e-12: continue
        x0, x1, y0, y1 = mnx[t], mxx[t], mny[t], mxy[t]
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        w0 = ((B[t, 1] - C[t, 1]) * (X - C[t, 0]) + (C[t, 0] - B[t, 0]) * (Y - C[t, 1])) / den[t]
        w1 = ((C[t, 1] - A[t, 1]) * (X - C[t, 0]) + (A[t, 0] - C[t, 0]) * (Y - C[t, 1])) / den[t]
        w2 = 1 - w0 - w1
        z = w0 * A[t, 2] + w1 * B[t, 2] + w2 * C[t, 2]
        sub = zbuf[y0:y1 + 1, x0:x1 + 1]
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (z > sub)
        if m.any():
            sub[m] = z[m]; tri[y0:y1 + 1, x0:x1 + 1][m] = t
            b0[y0:y1 + 1, x0:x1 + 1][m] = w0[m]; b1[y0:y1 + 1, x0:x1 + 1][m] = w1[m]
    return tri, b0, b1


# ---------- posing, with the model's own rig and skin weights ----------

def load_rig(name='game_engine'):
    rig = json.load(open(DATA + f'rigs/standard/rig.{name}.json'))
    w = json.load(open(DATA + f'rigs/standard/weights.{name}.json'))['weights']
    W = {b: (np.array([i for i, _ in lst], dtype=int), np.array([x for _, x in lst])) for b, lst in w.items()}
    return rig, W


def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]


def pose(V, J, rig, W, turns):
    """Linear blend skinning. turns: {bone: [(axis, degrees), ...]}, each a turn about the bone's own head, in world axes.
    A bone carries everything below it in the rig. Returns the posed V."""
    order, seen = [], set()
    def visit(b):
        if b in seen: return
        p = rig[b].get('parent')
        if p: visit(p)
        seen.add(b); order.append(b)
    for b in rig: visit(b)
    M = {}
    for b in order:
        cube = rig[b]['head'].get('cube_name') or ''
        h = J.get(cube[6:], np.zeros(3))
        R = np.eye(3)
        for axis, deg in turns.get(b, []): R = rot(axis, deg) @ R
        p = rig[b].get('parent')
        Ap, tp = M[p] if p else (np.eye(3), np.zeros(3))
        M[b] = (Ap @ R, Ap @ (h - R @ h) + tp)
    out = np.zeros_like(V); tot = np.zeros(len(V))
    for b, (idx, w) in W.items():
        A, t = M[b]
        out[idx] += w[:, None] * (V[idx] @ A.T + t); tot[idx] += w
    free = tot < 1e-6
    out[~free] /= tot[~free][:, None]; out[free] = V[free]
    return out


def bone_weight(W, n, bones):
    """For every vertex, the share of it that the named bones hold."""
    out = np.zeros(n)
    for b in bones:
        if b in W: idx, w = W[b]; out[idx] += w
    return out
