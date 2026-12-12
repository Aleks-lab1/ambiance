# Personnage des joueurs : décalque les dessins de l'utilisateur (scripts/perso/, faits avec ChatGPT) en
# courbes nettes, sans rien redessiner, et écrit js/perso-data.js.
#   python3 -I scripts/gen-perso.py        (≈ 1 min ; Pillow et numpy, déjà installés)
# - morceaux.webp : planche des morceaux séparés (corps, œil ouvert, œil fermé, pied), fond transparent ;
# - entier.webp : le personnage entier, qui donne la place de chaque morceau (cherchée automatiquement :
#   échelle, angle et position qui recouvrent le mieux l'image entière).
# Décalque : contour à mi-transparence (« marching squares » avec interpolation), lissé très légèrement,
# puis courbes de Bézier ajustées à moins de 0,6 px (algorithme de Schneider).
import os, sys, json, math
import numpy as np
from PIL import Image, ImageDraw


def load(path):
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float64) / 255.0
    return a


def blur(f, r=1.0):
    k = int(math.ceil(r * 3))
    w = np.exp(-0.5 * (np.arange(-k, k + 1) / r) ** 2); w /= w.sum()
    g = np.pad(f, k, mode='edge')
    g = sum(wi * g[:, i:i + f.shape[1]] for i, wi in enumerate(w))
    g = sum(wi * g[i:i + f.shape[0], :] for i, wi in enumerate(w))
    return g


# --- Marching squares ---------------------------------------------------------------------------
TABLE = {
    1: [('l', 'b')], 2: [('b', 'r')], 3: [('l', 'r')], 4: [('t', 'r')],
    6: [('t', 'b')], 7: [('l', 't')], 8: [('l', 't')], 9: [('t', 'b')],
    11: [('t', 'r')], 12: [('l', 'r')], 13: [('b', 'r')], 14: [('l', 'b')],
}


def contours(f, iso=0.5):
    H, W = f.shape
    g = np.zeros((H + 2, W + 2))
    g[1:-1, 1:-1] = f
    b = (g > iso).astype(np.int32)
    idx = (b[:-1, :-1] << 3) | (b[:-1, 1:] << 2) | (b[1:, 1:] << 1) | b[1:, :-1]
    ii, jj = np.nonzero((idx > 0) & (idx < 15))

    def key(e, i, j):
        if e == 't': return ('h', i, j)
        if e == 'b': return ('h', i + 1, j)
        if e == 'l': return ('v', i, j)
        return ('v', i, j + 1)

    def pt(k):
        kind, i, j = k
        if kind == 'h':
            a, c = g[i, j], g[i, j + 1]
            t = (iso - a) / (c - a)
            return (j + t - 1, i - 1)
        a, c = g[i, j], g[i + 1, j]
        t = (iso - a) / (c - a)
        return (j - 1, i + t - 1)

    segs = []
    for i, j in zip(ii.tolist(), jj.tolist()):
        c = idx[i, j]
        if c == 5 or c == 10:
            centre = (g[i, j] + g[i, j + 1] + g[i + 1, j + 1] + g[i + 1, j]) / 4 > iso
            if c == 5:
                pairs = [('l', 't'), ('b', 'r')] if centre else [('t', 'r'), ('l', 'b')]
            else:
                pairs = [('t', 'r'), ('l', 'b')] if centre else [('l', 't'), ('b', 'r')]
        else:
            pairs = TABLE[c]
        for e1, e2 in pairs:
            segs.append((key(e1, i, j), key(e2, i, j)))
    adj = {}
    for n, (k1, k2) in enumerate(segs):
        adj.setdefault(k1, []).append(n)
        adj.setdefault(k2, []).append(n)
    used = [False] * len(segs)
    loops = []
    for s0 in range(len(segs)):
        if used[s0]: continue
        used[s0] = True
        start, cur = segs[s0]
        keys = [start]
        while cur != start:
            keys.append(cur)
            nxt = [n for n in adj[cur] if not used[n]]
            if not nxt: break
            n = nxt[0]
            used[n] = True
            k1, k2 = segs[n]
            cur = k2 if k1 == cur else k1
        loops.append(np.array([pt(k) for k in keys]))
    return loops


def area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def smooth_loop(p, sigma=1.2):
    n = len(p)
    r = int(math.ceil(sigma * 3))
    w = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    w /= w.sum()
    out = np.zeros_like(p)
    for k, wk in zip(range(-r, r + 1), w):
        out += wk * np.roll(p, -k, axis=0)
    return out


# --- Schneider ----------------------------------------------------------------------------------
def bez(c, t):
    t = np.asarray(t)[:, None]
    mt = 1 - t
    return mt ** 3 * c[0] + 3 * mt ** 2 * t * c[1] + 3 * mt * t ** 2 * c[2] + t ** 3 * c[3]


def bez_d(c, t):
    t = np.asarray(t)[:, None]
    mt = 1 - t
    return 3 * mt ** 2 * (c[1] - c[0]) + 6 * mt * t * (c[2] - c[1]) + 3 * t ** 2 * (c[3] - c[2])


def bez_dd(c, t):
    t = np.asarray(t)[:, None]
    return 6 * (1 - t) * (c[2] - 2 * c[1] + c[0]) + 6 * t * (c[3] - 2 * c[2] + c[1])


def chord(p):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return d / d[-1]


def gen(p, u, t1, t2):
    a1 = t1[None, :] * (3 * (1 - u) ** 2 * u)[:, None]
    a2 = t2[None, :] * (3 * (1 - u) * u ** 2)[:, None]
    C = np.zeros((2, 2)); X = np.zeros(2)
    C[0, 0] = np.sum(a1 * a1); C[0, 1] = np.sum(a1 * a2); C[1, 0] = C[0, 1]; C[1, 1] = np.sum(a2 * a2)
    first, last = p[0], p[-1]
    tmp = p - bez(np.array([first, first, last, last]), u)
    X[0] = np.sum(a1 * tmp); X[1] = np.sum(a2 * tmp)
    det = C[0, 0] * C[1, 1] - C[1, 0] * C[0, 1]
    seg = np.linalg.norm(last - first)
    if abs(det) > 1e-12:
        al = (X[0] * C[1, 1] - X[1] * C[0, 1]) / det
        ar = (C[0, 0] * X[1] - C[1, 0] * X[0]) / det
    else:
        al = ar = seg / 3
    eps = 1e-6 * seg
    if al < eps or ar < eps:
        al = ar = seg / 3
    return np.array([first, first + t1 * al, last + t2 * ar, last])


def reparam(c, p, u):
    d = bez(c, u) - p
    d1 = bez_d(c, u); d2 = bez_dd(c, u)
    num = np.sum(d * d1, axis=1)
    den = np.sum(d1 * d1, axis=1) + np.sum(d * d2, axis=1)
    with np.errstate(divide='ignore', invalid='ignore'):
        nu = np.where(np.abs(den) > 1e-12, u - num / den, u)
    return np.clip(nu, 0, 1)


def maxerr(c, p, u):
    d = np.linalg.norm(bez(c, u) - p, axis=1)
    k = int(np.argmax(d[1:-1])) + 1 if len(p) > 2 else len(p) // 2
    return d[k], k


def norm(v):
    return v / (np.linalg.norm(v) + 1e-12)


def fit(p, t1, t2, err):
    if len(p) == 2:
        dist = np.linalg.norm(p[1] - p[0]) / 3
        return [np.array([p[0], p[0] + t1 * dist, p[1] + t2 * dist, p[1]])]
    u = chord(p)
    c = gen(p, u, t1, t2)
    e, k = maxerr(c, p, u)
    if e < err: return [c]
    if e < err * 4:
        for _ in range(20):
            u = reparam(c, p, u)
            c = gen(p, u, t1, t2)
            e, k = maxerr(c, p, u)
            if e < err: return [c]
    k = max(1, min(len(p) - 2, k))
    tc = norm(p[k - 1] - p[k + 1])
    return fit(p[:k + 1], t1, tc, err) + fit(p[k:], -tc, t2, err)


def fit_closed(p, err, step=3):
    # rééchantillonnage régulier (un point tous les `step` px), départ au point le plus haut
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1))]
    L = d[-1]
    n = max(12, int(L / step))
    s = np.linspace(0, L, n, endpoint=False)
    q = np.vstack([p, p[:1]])
    x = np.interp(s, d, q[:, 0]); y = np.interp(s, d, q[:, 1])
    p = np.c_[x, y]
    k0 = int(np.argmin(p[:, 1]))
    p = np.roll(p, -k0, axis=0)
    p = np.vstack([p, p[:1]])
    t = norm(p[1] - p[-2])
    return fit(p, t, -t, err)




# --- Placement des morceaux sur l'image entière -------------------------------------------------------
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'scripts', 'perso')
OUT = os.path.join(ROOT, 'js', 'perso-data.js')
# Morceaux de la planche morceaux.webp (x0, y0, x1, y1, en pixels).
ZONES = {'corps': (0, 0, 1050, 1500), 'oeil': (1150, 150, 1700, 600), 'ferme': (1150, 650, 1700, 1000), 'pied': (1150, 1050, 1700, 1450)}
# Image entière entier.webp : œil gauche avant x = 712, œil droit après x = 718, corps visible sous y = 720, pieds sous y = 1650.
# Repère du personnage : 1 unité = 10 px de l'image entière, (0, 0) = au sol, au milieu ; y vers le bas.
OX, OY, K = 707.5, 1932.0, 10.0
D = 2  # sous-échantillonnage pendant la recherche des placements
ERR = 0.6  # écart maximal du décalque, en pixels de la planche


def zone(shape, box):
    z = np.zeros(shape[:2]); x0, y0, x1, y1 = box; z[y0:y1, x0:x1] = 1; return z


def loops(f):
    return sorted(contours(blur(f, 0.8)), key=lambda p: -abs(area(p)))


def poly_mask(shape, loop):
    im = Image.new('L', (shape[1], shape[0]), 0)
    ImageDraw.Draw(im).polygon([tuple(v) for v in loop], fill=255)
    return np.asarray(im) / 255.0


def small(m):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((m.shape[1] // D, m.shape[0] // D), Image.BILINEAR)) / 255.0


def centroid(m):
    ys, xs = np.nonzero(m > 0.5); return float(xs.mean()), float(ys.mean())


def warp(src, prm, c, shape, flip=False, d=D):
    """Morceau posé sur l'image entière : p -> t + s * R(angle) * (miroir) * (p - c). Image réduite d fois."""
    s, th, tx, ty = prm
    co, si = math.cos(th), math.sin(th)
    fx = -1 if flip else 1
    a, b, dd, e = fx * co / s, fx * si / s, -si / s, co / s
    coef = (a * d, b * d, c[0] - (a * tx + b * ty), dd * d, e * d, c[1] - (dd * tx + e * ty))
    im = Image.fromarray((src * 255).astype(np.uint8))
    return np.asarray(im.transform((shape[1] // d, shape[0] // d), Image.AFFINE, coef, resample=Image.BILINEAR)) / 255.0


def iou(a, b):
    return np.minimum(a, b).sum() / (np.maximum(a, b).sum() + 1e-9)


def nelder(fun, x0, steps, it):
    n = len(x0)
    pts = [np.array(x0, float)] + [np.array(x0, float) + np.eye(n)[i] * steps[i] for i in range(n)]
    vals = [fun(p) for p in pts]
    for _ in range(it):
        o = np.argsort(vals); pts = [pts[i] for i in o]; vals = [vals[i] for i in o]
        cen = sum(pts[:-1]) / n
        xr = cen + (cen - pts[-1]); fr = fun(xr)
        if fr < vals[0]:
            xe = cen + 2 * (cen - pts[-1]); fe = fun(xe)
            pts[-1], vals[-1] = (xe, fe) if fe < fr else (xr, fr)
        elif fr < vals[-2]:
            pts[-1], vals[-1] = xr, fr
        else:
            xc = cen + 0.5 * (pts[-1] - cen); fc = fun(xc)
            if fc < vals[-1]:
                pts[-1], vals[-1] = xc, fc
            else:
                pts = [pts[0]] + [pts[0] + 0.5 * (p - pts[0]) for p in pts[1:]]
                vals = [vals[0]] + [fun(p) for p in pts[1:]]
    k = int(np.argmin(vals)); return pts[k], -vals[k]


def placer(src, target, roi, x0, flip=False, echelle=None):
    """Meilleur placement (échelle, angle, x, y) du morceau sur la cible, dans la zone roi. échelle donnée = fixe."""
    c = centroid(src); T = small(target * roi); R = small(roi)
    if echelle:
        fun = lambda q: -iou(warp(src, (echelle, *q), c, target.shape, flip) * R, T)
        q, v = nelder(fun, x0[1:], [0.02, 4, 4], 100)
        q, v = nelder(fun, q, [0.005, 1, 1], 100)
        return [echelle, *q.tolist()], v, c
    fun = lambda q: -iou(warp(src, q, c, target.shape, flip) * R, T)
    q, v = nelder(fun, x0, [0.03, 0.03, 8, 8], 160)
    q, v = nelder(fun, q, [0.01, 0.01, 2, 2], 160)
    return q.tolist(), v, c


def num(v):
    s = '%.1f' % v
    s = s.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def chemin(curves, T):
    pt = lambda p: '%s %s' % tuple(num(v) for v in T(p))
    s = 'M' + pt(curves[0][0])
    for c in curves:
        s += 'C' + pt(c[1]) + ' ' + pt(c[2]) + ' ' + pt(c[3])
    return s + 'Z'


def main():
    P = load(os.path.join(SRC, 'morceaux.webp')); F = load(os.path.join(SRC, 'entier.webp'))
    pa, fa = P[..., 3], F[..., 3]
    Pblanc = P[..., :3].min(axis=2) * pa
    Fblanc = F[..., :3].min(axis=2) * fa
    rouge = lambda X: ((X[..., 0] > 0.7) & (X[..., 1] < 0.5) & (X[..., 3] > 0.5)) * 1.0
    Pcorps = pa * zone(P.shape, ZONES['corps'])
    Prouge = rouge(P) * zone(P.shape, ZONES['corps'])
    Poeil = poly_mask(pa.shape, loops(Pblanc * zone(P.shape, ZONES['oeil']))[0])
    Ppied = pa * zone(P.shape, ZONES['pied'])
    Frouge = rouge(F)
    FoeilG = poly_mask(fa.shape, loops(Fblanc * zone(F.shape, (0, 0, 712, 900)))[0])
    FoeilD = poly_mask(fa.shape, loops(Fblanc * zone(F.shape, (718, 0, F.shape[1], 900)))[0])
    Fnoir = ((fa > 0.5) & (F[..., :3].max(axis=2) < 0.35)) * 1.0
    res = {}
    # corps : sur la partie visible sous les yeux (échelle libre : elle sert ensuite à tous les morceaux)
    roi = zone(F.shape, (0, 720, F.shape[1], F.shape[0]))
    cf = centroid(Frouge * roi)
    res['corps'] = placer(Prouge, Frouge, roi, [F.shape[0] / P.shape[1] * 0.97, 0, cf[0], centroid(Frouge)[1] + 60])
    S = res['corps'][0][0]
    # yeux (l'œil droit passe devant le gauche : le gauche n'est comparé qu'avant x = 700)
    for nom, cible, box in (('oeilG', FoeilG, (0, 0, 700, 900)), ('oeilD', FoeilD, (0, 0, F.shape[1], F.shape[0]))):
        c = centroid(cible)
        res[nom] = placer(Poeil, cible, zone(F.shape, box), [S, 0, c[0], c[1]], echelle=S)
    # pieds (le gauche est le pied droit retourné), comparés hors du corps
    corps = warp(Pcorps, res['corps'][0], centroid(Prouge), fa.shape, d=1)
    for nom, box, flip in (('piedG', (0, 1650, 720, F.shape[0]), True), ('piedD', (740, 1650, F.shape[1], F.shape[0]), False)):
        roi = zone(F.shape, box) * (corps < 0.5)
        c = centroid(Fnoir * roi)
        res[nom] = placer(Ppied, Fnoir, roi, [S, 0, c[0], c[1]], flip, echelle=S)
    for k, (q, v, c) in res.items():
        print('%-6s échelle %.4f  angle %+.2f°  ressemblance %.1f %%' % (k, q[0], math.degrees(q[1]), 100 * v))

    def versPerso(q, c, flip=False):
        s, th, tx, ty = q; co, si = math.cos(th), math.sin(th); fx = -1 if flip else 1
        def T(p):
            dx, dy = (p[0] - c[0]) * fx, p[1] - c[1]
            return ((tx + s * (co * dx - si * dy) - OX) / K, (ty + s * (si * dx + co * dy) - OY) / K)
        return T
    local = lambda c: (lambda p: ((p[0] - c[0]) * S / K, (p[1] - c[1]) * S / K))
    trace = lambda loop, T: chemin(fit_closed(smooth_loop(loop), ERR), T)
    pos = lambda q: [round((q[2] - OX) / K, 2), round((q[3] - OY) / K, 2), round(math.degrees(q[1]), 2)]
    out = {}
    qc, _, cc = res['corps']; Tc = versPerso(qc, cc)
    bord = loops(Pcorps)[0]
    out['corpsContour'] = trace(bord, Tc)
    out['corpsCouleur'] = trace(loops(P[..., 0] * pa * zone(P.shape, ZONES['corps']))[0], Tc)
    # œil : repère centré sur le centre de masse du blanc (pupille comprise), pupille à part
    zo = zone(P.shape, ZONES['oeil'])
    blanc, pup = loops(Pblanc * zo)[:2]
    co = res['oeilD'][2]
    out['oeilContour'] = trace(loops(pa * zo)[0], local(co))
    out['oeilBlanc'] = trace(blanc, local(co))
    pc = pup.mean(axis=0)
    out['pupille'] = trace(pup, local(pc))
    # œil fermé : centré comme l'œil ouvert (milieu du blanc), le milieu de l'arc à la hauteur du centre de l'œil
    ferme = loops(pa * zone(P.shape, ZONES['ferme']))[0]
    mx = (blanc[:, 0].min() + blanc[:, 0].max()) / 2 - co[0]
    cf = ((ferme[:, 0].min() + ferme[:, 0].max()) / 2 - mx, (ferme[:, 1].min() + ferme[:, 1].max()) / 2)
    out['oeilFerme'] = trace(ferme, local(cf))
    out['pied'] = trace(loops(Ppied)[0], local(res['piedD'][2]))
    out['yeux'] = [pos(res['oeilG'][0]), pos(res['oeilD'][0])]
    out['pieds'] = [pos(res['piedG'][0]), pos(res['piedD'][0])]
    # pupilles de l'image entière, dans le repère de chaque œil
    out['pupilles'] = []
    for nom, box in (('oeilG', (0, 0, 712, 900)), ('oeilD', (718, 0, F.shape[1], 900))):
        trou = max(loops(Fblanc * zone(F.shape, box))[1:], key=lambda p: abs(area(p)))
        q = res[nom][0]; c, s = math.cos(-q[1]), math.sin(-q[1])
        dx, dy = trou[:, 0].mean() - q[2], trou[:, 1].mean() - q[3]
        out['pupilles'].append([round((c * dx - s * dy) / K, 2), round((s * dx + c * dy) / K, 2)])
    bas = np.array([Tc(p) for p in bord])
    out['basCorps'] = round(float(bas[:, 1].max()), 2)
    out['milieuCorps'] = round(float((bas[:, 0].min() + bas[:, 0].max()) / 2), 2)
    out['rayonOeil'] = round(float(np.sqrt(abs(area(blanc)) / math.pi) * S / K), 2)
    out['rayonPupille'] = round(float(np.sqrt(abs(area(pup)) / math.pi) * S / K), 2)
    pix = P[..., :3][(rouge(P) * zone(P.shape, ZONES['corps']) > 0) & (pa > 0.99)]
    out['rouge'] = '#%02x%02x%02x' % tuple(int(round(v)) for v in np.median(pix * 255, axis=0))
    lignes = ['// Généré par scripts/gen-perso.py à partir des dessins de l\'utilisateur (scripts/perso/) : ne pas modifier à la main.',
              '// Repère : 1 unité = 10 px de l\'image entière, (0, 0) = au sol, au milieu du personnage ; y vers le bas.',
              '// yeux / pieds : [x, y, angle en degrés] ; pied gauche = pied retourné ; pupilles : place dans le repère de chaque œil.',
              'export const PERSO = {']
    for k, v in out.items():
        lignes.append('  %s: %s,' % (k, json.dumps(v, ensure_ascii=False)))
    lignes.append('};\n')
    open(OUT, 'w').write('\n'.join(lignes))
    print('écrit :', os.path.relpath(OUT, ROOT), sum(len(v) for v in out.values() if isinstance(v, str)), 'caractères de dessin')


if __name__ == '__main__':
    main()
