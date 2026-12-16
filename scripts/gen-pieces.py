# Personnage des joueurs : les pièces dessinées par l'utilisateur (yeux, barbes, chapeaux… faites avec ChatGPT, dans
# scripts/perso/), gardées telles quelles en images (rien n'est redessiné), et leur place sur le personnage.
#   python3 -I scripts/gen-pieces.py [id…]  (≈ 3 min ; Pillow et numpy, déjà installés ; avec des ids : essai, rien n'est écrit)
# Chaque planche va par deux : les pièces seules (fond transparent) et, au même endroit, le personnage qui les porte.
# - Place : le personnage de la planche « portée » est recalé sur le dessin entier (entier.webp) en comparant le rouge
#   du corps hors de la pièce (échelle en largeur et en hauteur, position) ; la pièce suit le même recalage.
# - Image : la pièce découpée dans sa planche, en WebP, à sa taille (au plus PX_UNITE pixels par unité du dessin).
#   Décembre 2026 : avant, chaque pièce était décalquée en courbes ; à 100-200 pixels de large, les dégradés partaient
#   en taches et le noir débordait (« on dirait que de la peinture a débordé », couronne, diadème, yeux).
# - Couleurs : les couleurs sont encore regroupées (calques(), ancien décalque) pour savoir si la pièce prend la couleur
#   du joueur : c'est le cas si le rouge du corps y domine (yeux : les cernes, d'un rouge sombre). Le téléphone refait
#   alors ses rouges à la bonne couleur, pixel par pixel (teindre() de js/perso.js).
# - Devant ou derrière les yeux : d'après le dessin porté (les yeux passent-ils devant la pièce ?).
# Écrit js/perso-pieces.js (les dessins, chargés à la demande) et js/perso-choix.js (la liste des pièces, petit).
import os, sys, io, json, math, base64, importlib.util
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

sys.dont_write_bytecode = True  # pas de scripts/__pycache__ en chargeant gen-perso.py
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
spec = importlib.util.spec_from_file_location('genperso', os.path.join(ROOT, 'scripts', 'gen-perso.py'))
G = importlib.util.module_from_spec(spec)
spec.loader.exec_module(G)

SRC = os.path.join(ROOT, 'scripts', 'perso')
OUT = os.path.join(ROOT, 'js', 'perso-pieces.js')
OUT_CHOIX = os.path.join(ROOT, 'js', 'perso-choix.js')
OX, OY, K = G.OX, G.OY, G.K  # repère du personnage (voir gen-perso.py)
R = 4  # réduction pendant la recherche des placements
ROUGE_CORPS = None  # lu dans perso-data.js

# Planches : (pièces seules, personnage qui les porte, colonnes, rangées, pièces dans l'ordre de lecture).
# Pièce : (catégorie, id, nom) ; None = case vide.
OEIL = 'yeux'
CH, CHV, CO = 'cheveux', {'teinte': 'cheveux'}, {'teinte': 'coiffure'}
PLANCHES = [
    ('yeux.webp', 'yeux-portes.webp', [0, 500, 1000, 1500], [0, 336, 670, 1003, 1336, 1670, 2000], [
        (OEIL, 'fatigue', 'Fatigué'), (OEIL, 'blase', 'Blasé'), (OEIL, 'sceptique', 'Sceptique'),
        (OEIL, 'coin', 'En coin'), (OEIL, 'colere', 'En colère'), (OEIL, 'triste', 'Triste'),
        (OEIL, 'inquiet', 'Inquiet'), (OEIL, 'injecte', 'Injecté'), (OEIL, 'ronds', 'Tout ronds'),
        (OEIL, 'emu', 'Ému'), (OEIL, 'clin', 'Clin d\'œil'), (OEIL, 'peur', 'Effrayé'),
        (OEIL, 'ennui', 'Ennuyé'), (OEIL, 'ko', 'K.-O.'), (OEIL, 'fou', 'Loufoque'),
        (OEIL, 'mefiant', 'Méfiant'), (OEIL, 'mechant', 'Méchant'), (OEIL, 'heureux', 'Heureux'),
    ]),
    ('barbes.webp', 'barbes-portees.webp', [0, 750, 1500], [0, 672, 1340, 2000], [
        ('barbe', 'moustache', 'Moustache'), ('barbe', 'bouc', 'Bouc'),
        ('barbe', 'troisjours', 'Barbe de 3 jours'), ('barbe', 'taillee', 'Barbe taillée'),
        ('barbe', 'grande', 'Grande barbe'), ('barbe', 'duvet', 'Duvet'),
    ]),
    ('tetes.webp', 'tetes-portees.webp', [0, 400, 750, 1130, 1500], [0, 520, 1003, 1510], [
        ('tete', 'chapeau', 'Chapeau'), ('tete', 'casquette', 'Casquette'), ('tete', 'bonnet', 'Bonnet'), ('tete', 'bandana', 'Bandana'),
        ('tete', 'bandeau', 'Bandeau'), ('tete', 'moto', 'Casque de moto'), ('oreilles', 'casque', 'Casque audio'), ('oreilles', 'ecouteurs', 'Écouteurs'),
        ('oreilles', 'boucles', 'Boucles d\'oreilles'), ('tete', 'heaume', 'Heaume'), ('tete', 'tricorne', 'Tricorne'), ('tete', 'aureole', 'Auréole'),
    ]),
    ('tetes.webp', 'tetes-portees.webp', [0, 1500], [1510, 2000], [('tete', 'cornes', 'Cornes')]),
    ('barbe-rouge.webp', 'barbe-rouge-portee.webp', [0, 1500], [0, 2000], [('barbe', 'touffue', 'Barbe touffue')]),
    ('chapeau-fete.webp', 'chapeau-fete-porte.webp', [0, 1500], [0, 2000], [('tete', 'fete', 'Chapeau de fête')]),
    # Accessoires : le cache-œil se pose PAR-DESSUS les yeux du dessin (« pardessus » : ils restent, clignent et bougent
    # dessous), colliers et habits suivent le corps (voir CORPS de js/perso.js). « bas » : placé d'après le bas du corps,
    # puis descendu de ce nombre d'unités (le caleçon : l'utilisateur le voulait plus bas, « vers les jambes »).
    ('accessoires.webp', 'accessoires-portes.webp', [0, 500, 1000, 1500], [0, 495, 995, 1495, 2000], [
        (OEIL, 'pirate', 'Cache-œil', {'pardessus': True}), ('cou', 'chaine', 'Chaîne en or'), ('cou', 'pendentif', 'Pendentif'),
        ('cou', 'clous', 'Collier à piques'), ('tete', 'fourchette', 'Fourchette'), ('habits', 'debardeur', 'Débardeur', {'couche': 1}),
        ('habits', 'gilet', 'Gilet', {'couche': 3}), ('habits', 'calecon', 'Caleçon à pois', {'bas': 13, 'couche': 0}), ('tete', 'couronne', 'Couronne'),
        ('tete', 'diademe', 'Diadème'), ('tete', 'licorne', 'Corne de licorne'), ('tete', 'belier', 'Cornes de bélier'),
    ]),
    # Habits (décembre 2026) : 20 habits et la cigarette. « couche » : ordre des habits portés ensemble (0 = dessous :
    # le caleçon ; 1 = hauts ; 2 = chemises et pulls ; 3 = vestes ; 4 = le poncho, par-dessus tout). « teinte » : sa
    # couleur se choisit ; « corps » = elle suit celle du corps tant qu'on n'en a pas choisi (presque le rouge du corps
    # sur le dessin) ; « rouge » ou « dominante » = elle garde la sienne (son rouge, ou sa couleur principale : le bleu du
    # jean) tant qu'on n'en a pas choisi.
    ('habits.webp', 'habits-portes.webp', [0, 375, 750, 1125, 1500], [0, 335, 668, 1002, 1335, 1668], [
        ('habits', 'tshirt', 'T-shirt', {'couche': 1}), ('habits', 'raye', 'T-shirt rayé', {'couche': 1, 'teinte': 'corps'}),
        ('habits', 'capuche', 'Sweat à capuche', {'couche': 2}), ('habits', 'pull', 'Sweat', {'couche': 2}),
        ('habits', 'carreaux', 'Chemise à carreaux', {'couche': 2, 'teinte': 'rouge'}), ('habits', 'hawai', 'Chemise hawaïenne', {'couche': 2, 'teinte': 'corps'}),
        ('habits', 'cravate', 'Chemise et cravate', {'couche': 2, 'teinte': 'rouge'}), ('habits', 'polo', 'Polo', {'couche': 1}),
        ('habits', 'top', 'Top côtelé', {'couche': 1, 'teinte': 'rouge'}), ('habits', 'jean', 'Veste en jean', {'couche': 3, 'teinte': 'dominante'}),
        ('habits', 'cuir', 'Blouson en cuir', {'couche': 3}), ('habits', 'survet', 'Veste de survêt', {'couche': 3, 'teinte': 'corps'}),
        ('habits', 'teddy', 'Blouson teddy', {'couche': 3}), ('habits', 'colroule', 'Pull col roulé', {'couche': 2, 'teinte': 'rouge'}),
        ('habits', 'nordique', 'Pull nordique', {'couche': 2, 'teinte': 'rouge'}), ('habits', 'cardigan', 'Cardigan', {'couche': 3, 'teinte': 'rouge'}),
        ('habits', 'doudoune', 'Doudoune', {'couche': 3, 'teinte': 'corps'}), ('habits', 'basket', 'Maillot de basket', {'couche': 1}),
        ('habits', 'poncho', 'Poncho', {'couche': 4, 'teinte': 'rouge'}), ('habits', 'trench', 'Trench', {'couche': 3, 'teinte': 'dominante'}),
    ]),
    ('habits.webp', 'habits-portes.webp', [0, 1500], [1668, 2000], [('bouche', 'cigarette', 'Cigarette')]),
    # Cheveux (13 décembre 2026, 22 coiffures dessinées par l'utilisateur avec Gemini, fond gris détouré) : chaque
    # coiffure garde sa couleur dessinée (« D'origine ») tant qu'on n'en choisit pas une autre ; le chauve n'a pas de
    # couleur (reflet du crâne). Une seule coiffure à la fois (js/perso.js).
    ('cheveux.webp', 'cheveux-portes.webp', [0, 375, 750, 1125, 1500], [0, 345, 675, 1002, 1340, 1670, 2000], [
        (CH, 'court', 'Court', CHV), (CH, 'rase', 'Rasé', CHV), (CH, 'bol', 'Coupe au bol', CHV), (CH, 'raie', 'Raie au milieu', CHV),
        (CH, 'carre', 'Carré', CHV), (CH, 'ebouriffe', 'Ébouriffés', CHV), (CH, 'long', 'Longs', CHV), (CH, 'frises', 'Bouclés', CHV),
        (CH, 'queue', 'Queue de cheval', CHV), (CH, 'cote', 'Queue sur le côté', CHV), (CH, 'chignon', 'Chignon', CHV), (CH, 'tresses', 'Tresses', CHV),
        (CH, 'pics', 'En pics', CHV), (CH, 'herisse', 'Hérissés', CHV), (CH, 'meche', 'Mèche sur l\'œil', CHV), (CH, 'epi', 'Épi', CHV),
        (CH, 'iroquois', 'Iroquois', CHV), (CH, 'chauve', 'Chauve'), (CH, 'bataille', 'En bataille', CHV), (CH, 'gomines', 'Gominés', CHV),
        None, (CH, 'afro', 'Afro', CHV), (CH, 'vent', 'Coup de vent', CHV), None,
    ]),
    # Coiffures afro (14 décembre 2026, 16 coiffures de l'utilisateur) : « coiffure » = leur couleur se choisit (brun très
    # sombre d'origine) et la peau des côtés rasés (dégradés rougeâtres du dessin) prend la couleur du corps (mode
    # « coiffure » de recolorer, js/perso.js).
    ('cheveux2.webp', 'cheveux2-portes.webp', [0, 380, 750, 1150, 1500], [0, 500, 1000, 1510, 2000], [
        ('cheveux', 'locks', 'Dreadlocks', CO), ('cheveux', 'plaquees', 'Tresses plaquées', CO),
        ('cheveux', 'vanilles', 'Vanilles', CO), ('cheveux', 'waves', 'Waves', CO),
        ('cheveux', 'grandafro', 'Grand afro', CO), ('cheveux', 'braids', 'Box braids', CO),
        ('cheveux', 'bantu', 'Bantu knots', CO), ('cheveux', 'flattop', 'Flat-top', CO),
        ('cheveux', 'perles', 'Tresses à perles', CO), ('cheveux', 'puffs', 'Afro puffs', CO),
        ('cheveux', 'antennes', 'Antennes', CO), ('cheveux', 'afrocote', 'Afro de côté', CO),
        ('cheveux', 'minidreads', 'Mini dreads', CO), ('cheveux', 'zigzag', 'Tresses zigzag', CO),
        ('cheveux', 'bouclettes', 'Bouclettes', CO), ('cheveux', 'wavesraie', 'Waves et raie', CO),
    ]),
    # Bouche (décembre 2026) : 16 objets tenus dans la bouche (avec leurs traits de bouche). Sucette, bulle, rose et sucre
    # d'orge : leur couleur se choisit (leur rouge, ou leur rose, tant qu'on n'en choisit pas une autre).
    ('bouches.webp', 'bouches-portees.webp', [0, 420, 770, 1130, 1500], [0, 510, 1010, 1510, 2000], [
        ('bouche', 'cigare', 'Cigare'), ('bouche', 'joint', 'Joint'), ('bouche', 'sucette', 'Sucette', {'teinte': 'rouge'}),
        ('bouche', 'curedent', 'Cure-dent'), ('bouche', 'brin', 'Brin d\'herbe'), ('bouche', 'pipe', 'Pipe'),
        ('bouche', 'bulle', 'Bulle de chewing-gum', {'teinte': 'dominante'}), ('bouche', 'sifflet', 'Sifflet'),
        ('bouche', 'rose', 'Rose', {'teinte': 'rouge'}), ('bouche', 'tetine', 'Tétine'), ('bouche', 'thermometre', 'Thermomètre'),
        ('bouche', 'crayon', 'Crayon'), ('bouche', 'langue', 'Langue de belle-mère'), ('bouche', 'paille', 'Paille'),
        ('bouche', 'sucredorge', 'Sucre d\'orge', {'teinte': 'rouge'}), ('bouche', 'cle', 'Clé'),
    ]),
]
CATEGORIES = [('cheveux', 'Cheveux'), ('yeux', 'Yeux'), ('tete', 'Tête'), ('barbe', 'Barbe'), ('bouche', 'Bouche'), ('oreilles', 'Oreilles'), ('cou', 'Cou'), ('habits', 'Habits')]


def load(path):
    return np.asarray(Image.open(os.path.join(SRC, path)).convert('RGBA')).astype(np.float64) / 255.0


def rouge(X):
    return ((X[..., 0] > 0.7) & (X[..., 1] < 0.5) & (X[..., 2] < 0.5) & (X[..., 3] > 0.5)) * 1.0


def shift(m, dy, dx):
    out = np.zeros_like(m)
    H, W = m.shape
    out[max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)] = m[max(0, -dy):H + min(0, -dy), max(0, -dx):W + min(0, -dx)]
    return out


def dilate(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r: out = np.maximum(out, shift(m, dy, dx))
    return out


def erode(m, r):
    return 1 - dilate(1 - m, r)


def reduit(m, shape, x0, y0):
    """Masque d'une case (x0, y0 = son coin sur la planche) posé sur le haut du dessin entier (shape, déjà réduit R
    fois), selon T = (sx, sy, tx, ty) : planche -> entier."""
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    def f(T):
        sx, sy, tx, ty = T
        coef = (R / sx, 0, -tx / sx - x0, 0, R / sy, -ty / sy - y0)
        return np.asarray(im.transform((shape[1], shape[0]), Image.AFFINE, coef, resample=Image.BILINEAR)) / 255.0
    return f


def case(C, box, marge=24):
    """La case réduite au dessin qu'elle contient (plus une marge)."""
    x0, y0, x1, y1 = box
    ys, xs = np.nonzero(C[y0:y1, x0:x1, 3] > 0.05)
    return (max(x0, x0 + xs.min() - marge), max(y0, y0 + ys.min() - marge), min(x1, x0 + xs.max() + marge), min(y1, y0 + ys.max() + marge))


_CACHE_F = os.environ.get('PIECES_CACHE')  # fichier où garder les recalages (essais plus rapides), facultatif
_CACHE = json.load(open(_CACHE_F)) if _CACHE_F and os.path.exists(_CACHE_F) else {}


def recaler(C, P, box, Fr, roiF, echelle=None):
    cle = '%s|%s|%s|%s' % (id(C) and C.shape, box, echelle, float(C[box[1]:box[3], box[0]:box[2], 0].sum()))
    if _CACHE_F and cle in _CACHE: return _CACHE[cle]
    r = _recaler(C, P, box, Fr, roiF, echelle)
    if _CACHE_F:
        _CACHE[cle] = [list(map(float, r[0])), float(r[1])]
        json.dump(_CACHE, open(_CACHE_F, 'w'))
    return r


def _recaler(C, P, box, Fr, roiF, echelle=None):
    """Recalage (sx, sy, tx, ty) du personnage de la case box (planche portée) sur le dessin entier : planche -> entier.
    echelle = (sx, sy) donnée : seule la position est cherchée."""
    x0, y0, x1, y1 = box
    Pc, Cc = P[y0:y1, x0:x1], C[y0:y1, x0:x1]
    piece = dilate((Pc[..., 3] > 0.3) * 1.0, 6)
    corps = rouge(Cc) * (1 - piece)
    petit = lambda m: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((Fr.shape[1] // R, Fr.shape[0] // R), Image.BILINEAR)) / 255.0
    haut = int(np.nonzero(roiF.any(axis=1))[0].max()) // R + 1  # seulement la tête et le haut du corps
    Fs, roi = petit(Fr)[:haut], petit(roiF)[:haut]
    wc, wp = reduit(corps, Fs.shape, x0, y0), reduit(piece, Fs.shape, x0, y0)
    # départ : bas du rouge et largeur du rouge dans le bas du corps (jamais caché par une pièce)
    def bas_larg(m, dx=0, dy=0):
        ys, xs = np.nonzero(m > 0.5)
        yb = ys.max()
        sel = (ys > yb - (yb - ys.min()) * 0.35) & (ys < yb - (yb - ys.min()) * 0.1)
        return yb + dy, xs[sel].min() + dx, xs[sel].max() + dx
    ybF, xaF, xbF = bas_larg(Fr)
    try:
        ybC, xaC, xbC = bas_larg(corps, x0, y0)
        s0 = (xbF - xaF) / max(1, xbC - xaC)
    except ValueError:
        # Le bas du corps est caché (habits) : départ d'après la hauteur du rouge (de la tête au bas du corps) et le
        # milieu de la tête.
        def haut_milieu(m, dx=0, dy=0):
            ys, xs = np.nonzero(m > 0.5)
            yt, yb = ys.min(), ys.max()
            sel = ys < yt + (yb - yt) * 0.15
            return yt + dy, yb + dy, (xs[sel].min() + xs[sel].max()) / 2 + dx
        ytF, ybF2, xmF = haut_milieu(Fr)
        ytC, ybC, xmC = haut_milieu(corps, x0, y0)
        s0 = (ybF2 - ytF) / max(1, ybC - ytC)
        xaC = xbC = xmC + ((xaF + xbF) / 2 - xmF) / s0  # milieu de la tête aligné
    T0 = [s0, s0, (xaF + xbF) / 2 - s0 * (xaC + xbC) / 2, ybF - s0 * ybC]

    def cout(T):
        if T[0] <= 0 or T[1] <= 0: return 1
        v = (1 - wp(T)) * roi  # comparé partout dans la tête et le haut du corps, sauf sous la pièce
        a, b = wc(T) * v, Fs * v
        return -np.minimum(a, b).sum() / (np.maximum(a, b).sum() + 1e-9)
    if echelle:
        sx, sy = echelle
        T0 = [(xaF + xbF) / 2 - sx * (xaC + xbC) / 2, ybF - sy * ybC]
        f = lambda q: cout([sx, sy, *q])
        q, v = G.nelder(f, T0, [20, 20], 120)
        q, v = G.nelder(f, q, [4, 4], 120)
        return [sx, sy, *q.tolist()], v
    q, v = G.nelder(cout, T0, [s0 * 0.04, s0 * 0.04, 20, 20], 150)
    q, v = G.nelder(cout, q, [s0 * 0.01, s0 * 0.01, 5, 5], 150)
    return q.tolist(), v


def kmeans(X, k, it=25, seed=7):
    rng = np.random.default_rng(seed)
    c = [X[rng.integers(len(X))]]
    for _ in range(1, k):
        d = np.min(((X[:, None, :] - np.array(c)[None]) ** 2).sum(-1), axis=1)
        c.append(X[rng.choice(len(X), p=d / d.sum())] if d.sum() > 0 else X[rng.integers(len(X))])
    c = np.array(c)
    for _ in range(it):
        lab = np.argmin(((X[:, None, :] - c[None]) ** 2).sum(-1), axis=1)
        for j in range(k):
            if (lab == j).any(): c[j] = X[lab == j].mean(axis=0)
    return c, lab


def regrouper(X, k=8, seuil=0.17):
    """Couleurs d'une pièce : k-moyennes, puis couleurs proches réunies. Renvoie (centres, étiquettes)."""
    n = len(X)
    sub = X[np.random.default_rng(3).choice(n, min(n, 20000), replace=False)]
    c, _ = kmeans(sub, min(k, len(sub)))
    while True:
        d = np.sqrt(((c[:, None] - c[None]) ** 2).sum(-1)) + np.eye(len(c)) * 9
        i, j = np.unravel_index(np.argmin(d), d.shape)
        if d[i, j] > seuil: break
        c = np.delete(c, j, axis=0); c[i] = c[i]  # le centre i reste, recalculé plus bas
        lab = np.argmin(((sub[:, None, :] - c[None]) ** 2).sum(-1), axis=1)
        c = np.array([sub[lab == q].mean(axis=0) if (lab == q).any() else c[q] for q in range(len(c))])
    lab = np.argmin(((X[:, None, :] - c[None]) ** 2).sum(-1), axis=1)
    return c, lab


def hexa(c):
    return '#%02x%02x%02x' % tuple(int(round(min(1, max(0, v)) * 255)) for v in c[:3])


def hsl(c):
    r, g, b = c[:3]; mx, mn = max(r, g, b), min(r, g, b); l = (mx + mn) / 2
    if mx == mn: return 0, 0, l
    d = mx - mn; s = d / (2 - mx - mn) if l > 0.5 else d / (mx + mn)
    h = ((g - b) / d + (6 if g < b else 0)) if mx == r else ((b - r) / d + 2) if mx == g else ((r - g) / d + 4)
    return h * 60, s, l


def boucles(f, aire_min):
    """Contours d'un masque (lissé) : toutes les boucles assez grandes (trous compris)."""
    return [p for p in G.contours(G.blur(f, 0.7)) if abs(G.area(p)) >= aire_min]


def sage(c):
    """Une courbe dont un point de contrôle part très loin (ajustement raté sur une toute petite boucle : il traçait
    un long trait en travers du caleçon) devient une ligne droite."""
    p0, c1, c2, p3 = c
    L = np.linalg.norm(p3 - p0)
    if max(np.linalg.norm(c1 - p0), np.linalg.norm(c2 - p3)) <= 2 * L + 3: return c
    return np.array([p0, p0 + (p3 - p0) / 3, p0 + (p3 - p0) * 2 / 3, p3])


def decalquer(loops, T, pas, err, sigma, x0=0, y0=0):
    sx, sy, tx, ty = T
    vers = lambda p: ((sx * (p[0] + x0) + tx - OX) / K, (sy * (p[1] + y0) + ty - OY) / K)
    out = ''
    for lp in loops:
        sm = G.smooth_loop(lp, sigma) if len(lp) > 8 else lp
        curves = [sage(c) for c in G.fit_closed(sm, err, pas)]
        out += G.chemin(curves, vers)
    return out


def calques(P, box, T, fine):
    """Les calques d'une pièce : [{ d, c, o? }] du dessous au dessus."""
    x0, y0, x1, y1 = box
    Pc = P[y0:y1, x0:x1]
    a = Pc[..., 3].copy()
    rgb = np.asarray(Image.fromarray((Pc[..., :3] * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))) / 255.0
    dec = lambda f: decalquer(boucles(f, amin), T, pas, err, sigma, x0, y0)
    pas, err, sigma = (1.5, 0.45, 0.8) if fine else (3, 0.6, 1.2)
    amin = 4 if fine else 40
    # parties à moitié transparentes (assez épaisses : pas le bord adouci des traits)
    demi = ((a > 0.12) & (a < 0.78)) * 1.0
    r = 2 if fine else 4
    demi = dilate(erode(demi, r), r) * (a > 0.12)
    out = []
    if demi.sum() > (30 if fine else 400):
        sel = demi > 0.5
        c = np.median(rgb[sel], axis=0); o = float(np.median(a[sel]))
        d = dec(demi)
        if d: out.append({'d': d, 'c': hexa(c), 'o': round(o, 2)})
    # contour : la silhouette opaque de la pièce, en noir
    plein = a * (1 - dilate(demi, 1))
    d = dec(plein)
    if d: out.append({'d': d, 'c': '#000'})
    # couleurs, par-dessus
    opaque = (a > 0.78) & (demi < 0.5)
    X = rgb[opaque]
    if len(X) == 0: return out
    cent, lab = regrouper(X)
    noir = int(np.argmin(cent.max(axis=1)))
    if cent[noir].max() > 0.22: noir = -1  # pas de noir dans la pièce (rare)
    labels = np.full(a.shape, -1); labels[opaque] = lab
    ordre = sorted([j for j in range(len(cent)) if j != noir], key=lambda j: -(labels == j).sum())
    total = opaque.sum()
    for j in ordre:
        m = (labels == j) * 1.0
        if m.sum() < max(amin * 2, total * 0.004): continue
        # bande fine et sombre = le bord adouci d'un trait noir, pas une couleur
        if hsl(cent[j])[2] < 0.42 and erode(m, 1).sum() < 0.35 * m.sum(): continue
        d = dec(m)
        if d: out.append({'d': d, 'c': hexa(cent[j]), 'n': int(m.sum())})
    return out


def couleur_joueur(cs, cat):
    """Les couleurs égales au rouge du corps prennent la couleur du joueur, et les autres rouges de la pièce une nuance.
    Yeux : les cernes (rouge sombre, la peau autour) prennent une nuance sombre de la couleur du joueur ; le rose et le
    rouge clair des yeux injectés restent."""
    rc = np.array([int(ROUGE_CORPS[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    hc, sc, lc = hsl(rc)
    if cat == 'yeux':
        for x in cs:
            if x['c'] == '#000' or 'o' in x: continue
            h, s, l = hsl([int(x['c'][i:i + 2], 16) / 255 for i in (1, 3, 5)])
            if s >= 0.15 and l < 0.56 and min(abs(h - hc), 360 - abs(h - hc)) < 20: x['c'] = 'j%.2f' % (l / lc)
        return cs
    proche = lambda c: np.sqrt(((np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) - rc) ** 2).sum()) < 0.1
    fonds = [x for x in cs if 'o' not in x and x['c'] != '#000']
    if not fonds or not proche(max(fonds, key=lambda x: x.get('n', 0))['c']): return cs  # le rouge du corps doit dominer
    for x in cs:
        if x['c'] == '#000' or 'o' in x: continue
        c = np.array([int(x['c'][i:i + 2], 16) / 255 for i in (1, 3, 5)])
        h, s, l = hsl(c)
        if proche(x['c']): x['c'] = 'j'
        elif s > 0.35 and (min(abs(h - hc), 360 - abs(h - hc)) < 14): x['c'] = 'j%.2f' % (l / lc)
    return cs


PX_UNITE = 4  # au plus 4 pixels d'image par unité du dessin (les grandes images, au cadrage d'entier.webp, sont réduites)


def image(P, box, T):
    """La pièce telle que l'utilisateur l'a dessinée (pas de décalque : à cette taille, 100 à 200 pixels, le décalque
    abîmait les dégradés et les petits détails) : image WebP (data: URL) et sa place [x, y, largeur, hauteur] dans le
    repère du personnage."""
    x0, y0, x1, y1 = box
    ys, xs = np.nonzero(P[y0:y1, x0:x1, 3] > 0.02)
    a, b = max(x0, x0 + xs.min() - 1), max(y0, y0 + ys.min() - 1)
    c, d = min(x1, x0 + xs.max() + 2), min(y1, y0 + ys.max() + 2)
    im = Image.fromarray((P[b:d, a:c] * 255 + 0.5).astype(np.uint8), 'RGBA')
    f = min(1, PX_UNITE * T[0] / K)
    if f < 1: im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=90, method=6)
    sx, sy, tx, ty = T
    place = [(sx * (a - 0.5) + tx - OX) / K, (sy * (b - 0.5) + ty - OY) / K, sx * (c - a) / K, sy * (d - b) / K]
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), [round(v, 2) for v in place], buf.tell()


def base_de(P, box, quoi):
    """Couleur de référence d'une pièce dont la couleur se choisit mais qui garde la sienne par défaut : son rouge (quoi =
    'rouge' : le motif rouge du pull nordique, le rose de la chemise) ou sa couleur principale ('dominante' : le bleu du
    jean, le beige du trench). Le téléphone fait passer cette couleur à la couleur choisie (recolorer de js/perso.js)."""
    x0, y0, x1, y1 = box
    Q = P[y0:y1, x0:x1]
    X = Q[Q[..., 3] > 0.9][:, :3]
    hs = np.array([hsl(c) for c in X[:: max(1, len(X) // 30000)]])
    X = X[:: max(1, len(X) // 30000)]
    h, sa, l = hs[:, 0], hs[:, 1], hs[:, 2]
    sel = (sa > 0.12) & (l > 0.15) & (l < 0.93)
    # coiffure (afro) : un brun très sombre (sans le contour noir, ni les perles et les coquillages)
    if quoi == 'coiffure': sel = (sa > 0.1) & (l > 0.07) & (l < 0.4) & (h > 8) & (h < 50)
    # Cheveux : la couleur la plus présente, même noire ou grise (peu saturée), hors contour noir, élastiques rouges et
    # reflets blancs.
    if quoi == 'cheveux': sel = (l > 0.09) & (l < 0.85) & ~((sa > 0.45) & (np.minimum(np.abs(h), 360 - np.abs(h)) < 15) & (l > 0.3))
    if quoi == 'rouge': sel &= (np.minimum(np.abs(h), 360 - np.abs(h)) < 16) & (sa > 0.25)
    if sel.sum() < 50: raise ValueError('pas de couleur de référence (%s)' % quoi)
    # la nuance la plus fréquente (et non la moyenne des ombres et des reflets)
    c, lab = regrouper(X[sel], k=5, seuil=0.08)
    return hexa(c[np.bincount(lab).argmax()])


def aligner_bas(C, box, T, Fr):
    """Place en hauteur d'après le bas du corps (le rouge le plus bas : les pieds sont noirs) au lieu de la tête."""
    x0, y0, x1, y1 = box
    ys, _ = np.nonzero(rouge(C[y0:y1, x0:x1]) > 0.5)
    ybF = np.nonzero(Fr.any(axis=1))[0].max()
    return [T[0], T[1], T[2], ybF - T[1] * (y0 + ys.max())]


def devant(C, P, box):
    """La pièce passe-t-elle devant les yeux ? Non si, sur le dessin porté, du blanc ou du noir la recouvre."""
    x0, y0, x1, y1 = box
    P, C = P[y0:y1, x0:x1], C[y0:y1, x0:x1]
    p = erode((P[..., 3] > 0.9) * 1.0, 2) > 0.5
    diff = np.abs(C[..., :3] - P[..., :3]).max(axis=2) > 0.3
    oeil = (C[..., :3].min(axis=2) > 0.85) | (C[..., :3].max(axis=2) < 0.2)
    k = (p & diff & oeil).sum() / max(1, p.sum())
    return k < 0.02, round(float(k), 3)


def nettoyer_cheveux(P):
    """Supprime le halo gris semi-transparent laissé par le détourage autour du contour noir."""
    P = P.copy()
    a = P[..., 3]
    rgb = P[..., :3]
    mx = rgb.max(axis=2)
    chroma = mx - rgb.min(axis=2)
    halo = (a < 0.82) & (mx > 0.16) & (chroma < 0.14)
    P[halo | (a < 0.08), 3] = 0.0
    noir_aa = (P[..., 3] > 0) & (P[..., 3] < 0.85) & (mx < 0.22)
    P[noir_aa, :3] = 0.0
    # Bord adouci gardé (pas d'escalier) : les pixels à demi transparents au bord sont du contour noir, sans la couleur
    # des cheveux (sinon elle dépasserait du contour une fois recolorée).
    a = P[..., 3]
    bord = (a > 0) & (a < 0.98) & (dilate((a == 0) * 1.0, 1) > 0.5)
    P[bord, :3] = 0.0
    return P


def remplir(m):
    """Le masque m avec ses trous bouchés (les pupilles dans le blanc des yeux)."""
    im = Image.fromarray(np.pad(~m, 1, constant_values=True).astype(np.uint8) * 255).copy()
    ImageDraw.floodfill(im, (0, 0), 128)
    return np.asarray(im)[1:-1, 1:-1] != 128


def grossir(m, r):
    """Le masque m agrandi de r pixels (octogone : en croix, puis en carré, l'un après l'autre)."""
    a = m.copy()
    for i in range(r):
        b = a.copy(); b[1:] |= a[:-1]; b[:-1] |= a[1:]; b[:, 1:] |= a[:, :-1]; b[:, :-1] |= a[:, 1:]
        if i % 2: b[1:, 1:] |= a[:-1, :-1]; b[:-1, :-1] |= a[1:, 1:]; b[1:, :-1] |= a[:-1, 1:]; b[:-1, 1:] |= a[1:, :-1]
        a = b
    return a


ANNEAU = 52  # épaisseur du contour des yeux dans entier.webp (pixels), un peu plus


def yeux_entier(F):
    """Les yeux du personnage (entier.webp) : blanc, pupilles et contour ; et la hauteur de leur milieu (la coupe)."""
    w = (F[..., :3].min(axis=2) > 0.8) & (F[..., 3] > 0.5)
    w[800:] = False
    e = remplir(w)
    ys, _ = np.nonzero(e)
    # seulement le blanc, les pupilles et le contour noir : pas le rouge de la tête autour, ni le vide
    zone = grossir(e, ANNEAU) & (F[..., 3] > 0.3) & ~(rouge(F) > 0.5)
    # bords de notre tête sous les yeux (côté intérieur du contour), repris entre la rangée au-dessus et celle en dessous
    rg, lignes = rouge(F) > 0.5, np.nonzero(zone.any(axis=1))[0]
    def bords(y, pas):
        while True:
            xs = np.nonzero(rg[y] & ~zone[y])[0]
            if len(xs) > 3: return y, xs.min(), xs.max()
            y += pas
    h, b = bords(lignes.min() - 1, -1), bords(lignes.max() + 1, 1)
    sous = {}
    for y in range(lignes.min(), lignes.max() + 1):
        k = (y - h[0]) / (b[0] - h[0])
        sous[y] = (h[1] + k * (b[1] - h[1]), h[2] + k * (b[2] - h[2]))
    return zone, (ys.min() + ys.max()) / 2.0, sous


def tete_coiffee(P, C, box, T, zoneF, coupeF, sousF):
    """Coiffure reprise telle quelle du dessin porté (la planche des pièces et celle des personnages sont alignées au
    pixel près) : renvoie (tête, devant), deux images de la taille de la planche.
    - tête : le haut de la tête dessinée sous la coiffure (rouge et contour), au-dessus de la coupe (milieu des yeux),
      sans les yeux ; posée sous les cheveux et sous nos yeux, qui cachent la coupe. Sa forme est celle du dessin : la
      coiffure tombe dessus comme sur l'image.
    - devant : les mèches qui, sur le dessin, passent devant les yeux (mèche sur l'œil, vanilles…) ; le reste de la
      coiffure est sous les yeux, comme sur le dessin."""
    x0, y0, x1, y1 = box
    Pc, Cc = P[y0:y1, x0:x1], C[y0:y1, x0:x1]
    yy, xx = np.mgrid[y0:y1, x0:x1]
    fy, fx = T[1] * yy + T[3], T[0] * xx + T[2]
    ey = np.clip(np.round(fy).astype(int), 0, zoneF.shape[0] - 1)
    ex = np.clip(np.round(fx).astype(int), 0, zoneF.shape[1] - 1)
    cheveux = Pc[..., 3] > 0.05
    # les yeux : ceux de notre personnage (ramenés sur la planche) et ceux du dessin
    blanc = (Cc[..., :3].min(axis=2) > 0.8) & (Cc[..., 3] > 0.5) & ~cheveux
    blanc[int(Cc.shape[0] * 0.6):] = False
    yeuxC = grossir(remplir(blanc), int(math.ceil(ANNEAU / T[0])) + 1) & (Cc[..., 3] > 0.3) & ~(rouge(Cc) > 0.5)
    yeux = zoneF[ey, ex] | yeuxC
    # tête : le dessin porté, sans les cheveux (rouge dessous s'il y a du rouge tout près), sans les yeux, au-dessus de la coupe
    rc = np.array([int(ROUGE_CORPS[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    S = Cc.copy()
    sous = cheveux & grossir(rouge(Cc) > 0.5, 3)
    S[cheveux, 3] = 0.0
    S[sous, :3] = rc
    S[sous, 3] = 1.0
    # Sous les yeux (quand ils se ferment, on voit dessous) : la tête dessinée continue. Ses bords sont repris entre la
    # rangée juste au-dessus des yeux et celle juste en dessous (le rouge du dessin, de part et d'autre).
    # Les yeux retirés (un peu plus large : pas de liseré du contour du dessin autour)
    trou = grossir(yeux, 2)
    S[trou, 3] = 0.0
    lignes = np.nonzero(trou.any(axis=1))[0]
    if len(lignes):
        rg = (rouge(Cc) > 0.5) & ~cheveux
        def bords(y, pas):
            while 0 <= y < rg.shape[0]:
                xs = np.nonzero(rg[y] & ~trou[y])[0]
                if len(xs) > 3: return y, xs.min(), xs.max()
                y += pas
            return None
        h_, b_ = bords(lignes.min() - 1, -1), bords(lignes.max() + 1, 1)
        if h_ and b_:
            ep = max(2, int(round(ANNEAU * 0.55 / T[0])))  # épaisseur du contour du corps sur la planche
            xs = np.arange(S.shape[1])
            for y in range(lignes.min(), lignes.max() + 1):
                k = (y - h_[0]) / max(1, b_[0] - h_[0])
                g, d = h_[1] + k * (b_[1] - h_[1]), h_[2] + k * (b_[2] - h_[2])
                # la plus large des deux têtes (le dessin, la nôtre) : notre contour est toujours recouvert, jamais doublé
                f = sousF.get(int(round(T[1] * (y + y0) + T[3])))
                if f: g, d = min(g, (f[0] - T[2]) / T[0] - x0), max(d, (f[1] - T[2]) / T[0] - x0)
                dans = trou[y] & (xs >= g) & (xs <= d)
                bord = trou[y] & (((xs >= g - ep) & (xs < g)) | ((xs > d) & (xs <= d + ep)))
                S[y, dans, :3] = rc; S[y, dans, 3] = 1.0
                S[y, bord, :3] = 0.0; S[y, bord, 3] = 1.0
    S[(fy >= coupeF) | (S[..., :3].min(axis=2) > 0.8), 3] = 0.0
    S[S[..., 3] < 0.06, 3] = 0.0
    # devant : les cheveux là où, sur le dessin, ils recouvrent les yeux
    pareil = (np.abs(Cc[..., :3] - Pc[..., :3]).max(axis=2) < 0.15) & (Cc[..., 3] > 0.5)
    av = yeux & cheveux & pareil
    av = grossir(av, 1) & yeux & cheveux
    A = Pc.copy()
    A[~av, 3] = 0.0
    tete, devant = np.zeros_like(P), np.zeros_like(P)
    tete[y0:y1, x0:x1], devant[y0:y1, x0:x1] = S, A
    return tete, devant


def recaler_tete(C, box, F, Fr):
    """Aligne une coiffure de cheveux2 sur la tête d'entier.webp (yeux, sommet du crâne et largeur de tête)."""
    x0, y0, x1, y1 = box
    Cc = C[y0:y1, x0:x1]
    wF = (F[..., 0] > 0.9) & (F[..., 1] > 0.9) & (F[..., 2] > 0.9) & (F[..., 3] > 0.5)
    wyF, wxF = np.nonzero(wF[:700, :])
    eye_cy_F, eye_cx_F = (wyF.min() + wyF.max()) / 2.0, (wxF.min() + wxF.max()) / 2.0
    red_top_F = float(np.nonzero(Fr)[0].min())
    xsF_below = np.nonzero(Fr[640:700, :].any(axis=0))[0]
    w_F = float(xsF_below.max() - xsF_below.min())

    wC = (Cc[..., 0] > 0.9) & (Cc[..., 1] > 0.9) & (Cc[..., 2] > 0.9) & (Cc[..., 3] > 0.5)
    wy, wx = np.nonzero(wC[:250, :])
    eye_cy_C, eye_cx_C = (wy.min() + wy.max()) / 2.0 + y0, (wx.min() + wx.max()) / 2.0 + x0
    yb = int(round(wy.max() + 10))
    xs_below = np.nonzero(rouge(Cc[yb:yb + 15, :]) > 0.5)[1]
    w_C = float(xs_below.max() - xs_below.min())
    if w_C < 106: w_C = 108.0

    s = (w_F / w_C) * 0.92
    tx = (eye_cx_F + 12.0) - s * eye_cx_C
    # Aligner le haut du crâne (~88 px au-dessus de eye_cy dans cheveux2-portes) sur entier.webp (y=146)
    ty = (red_top_F + 4.0) - s * (eye_cy_C - 88.0)
    return [s, s, tx, ty]


def main():
    global ROUGE_CORPS
    data = open(os.path.join(ROOT, 'js', 'perso-data.js')).read()
    ROUGE_CORPS = data.split('rouge: "')[1][:7]
    F = load('entier.webp')
    Fr = rouge(F)
    roiF = np.zeros(F.shape[:2]); roiF[:1250, :] = 1  # la tête et le haut du corps
    zoneF, coupeF, sousF = yeux_entier(F)
    pieces = {c: {} for c, _ in CATEGORIES}
    ordre = {c: [] for c, _ in CATEGORIES}
    rapport = []
    only = sys.argv[1:]  # ids donnés = essai sur ces pièces seulement, rien n'est écrit
    for fp, fc, cols, rows, noms in PLANCHES:
        P, C = load(fp), load(fc)
        if fp in ('cheveux.webp', 'cheveux2.webp'): P = nettoyer_cheveux(P)
        cases = [(cols[i], rows[j], cols[i + 1], rows[j + 1]) for j in range(len(rows) - 1) for i in range(len(cols) - 1)]
        cases = [(case(C, b), n) for b, n in zip(cases, noms) if n]
        for b, (cat, pid, libelle, *_) in cases: ordre[cat].append((pid, libelle))
        # Tous les personnages d'une planche ont la même taille : échelle commune (médiane des cases bien reconnues),
        # puis seulement la position de chacun.
        echelle = None
        if len(cases) > 2:
            essais = [recaler(C, P, b, Fr, roiF) for b, _ in cases]
            bons = [T for T, v in essais if v > 0.95] or [T for T, v in essais]
            echelle = (float(np.median([T[0] for T in bons])), float(np.median([T[1] for T in bons])))
            print('%s : échelle commune %.3f × %.3f (%d cases sur %d)' % (fc, echelle[0], echelle[1], len(bons), len(cases)), flush=True)
        for box, (cat, pid, libelle, *opts) in cases:
            if only and pid not in only: continue
            T, v = recaler(C, P, box, Fr, roiF, echelle)
            opts = dict(opts[0]) if opts else {}
            bas = opts.pop('bas', None)
            teinte = opts.pop('teinte', None)
            if bas is not None:
                T = aligner_bas(C, box, T, Fr)
                T[3] += bas * K
            fine = T[0] > 2
            # Les calques (décalque) ne servent plus qu'à reconnaître les couleurs : à la couleur du joueur ? yeux ouverts ?
            cs = couleur_joueur(calques(P, box, T, fine), cat)
            dv, k = devant(C, P, box)
            x0, y0, x1, y1 = box
            ys, xs = np.nonzero(P[y0:y1, x0:x1, 3] > 0.3)
            bx = [(T[0] * (xs.min() + x0) + T[2] - OX) / K, (T[1] * (ys.min() + y0) + T[3] - OY) / K,
                  (T[0] * (xs.max() + x0) + T[2] - OX) / K, (T[1] * (ys.max() + y0) + T[3] - OY) / K]
            img, place, poids = image(P, box, T)
            piece = {'boite': [round(b, 1) for b in bx], 'place': place}
            # À la couleur du joueur : « peau » (yeux : les cernes, toujours la couleur du corps) ou « piece » (sa couleur se
            # choisit, la couleur du corps sinon). La teinte est refaite dans le téléphone, pixel par pixel (js/perso.js).
            if any(c['c'][0] == 'j' for c in cs): piece['joueur'] = 'peau' if cat == 'yeux' else 'piece'
            # Choisi dans PLANCHES : « corps » = suit la couleur du corps (presque son rouge) ; « rouge » / « dominante » =
            # garde sa couleur (base) tant qu'on n'en choisit pas une autre (« libre »).
            if teinte == 'corps': piece['joueur'] = 'piece'
            elif teinte == 'coiffure': piece['joueur'], piece['base'] = 'coiffure', base_de(P, box, teinte)
            elif teinte: piece['joueur'], piece['base'] = 'libre', base_de(P, box, teinte)
            if teinte == 'cheveux': piece['cheveux'] = True  # recoloré à part (js/perso.js : recolorer, mode « cheveux »)
            if not dv: piece['derriere'] = True
            piece.update(opts)
            if cat == 'yeux' and not piece.get('pardessus'):
                clair = lambda x: len(x) == 7 and x[0] == '#' and hsl([int(x[i:i + 2], 16) / 255 for i in (1, 3, 5)])[2] > 0.75
                blanc = sum(c.get('n', 0) for c in cs if 'o' not in c and clair(c['c']))
                piece['cligne'] = blanc > 0.18 * sum(c.get('n', 0) for c in cs)
            piece['img'] = img
            if cat == 'cheveux':
                # la coiffure telle que sur le dessin : la tête dessinée dessous, les mèches de devant par-dessus les yeux
                piece.pop('derriere', None)
                tete, avant = tete_coiffee(P, C, box, T, zoneF, coupeF, sousF)
                ti, tp, tn = image(tete, box, T)
                piece['sous'] = {'place': tp, 'img': ti, 'joueur': 'corps'}
                poids += tn
                if (avant[..., 3] > 0.3).sum() > 30:
                    ai, ap, an = image(avant, box, T)
                    piece['avant'] = {k: piece[k] for k in ('joueur', 'base', 'cheveux') if k in piece}
                    piece['avant'].update({'place': ap, 'img': ai})
                    poids += an
            pieces[cat][pid] = piece
            taille = poids
            rapport.append('%-9s %-11s ressemblance %.1f %%  échelle %.3f × %.3f  %s  %d couleurs  %5d octets%s' % (
                cat, pid, 100 * v, T[0], T[1], 'devant' if dv else 'derrière (%.3f)' % k, len(cs), taille,
                '  ' + ' '.join(c['c'] for c in cs)))
            print(rapport[-1], flush=True)
    if only: return
    lignes = ['// Généré par scripts/gen-pieces.py à partir des dessins de l\'utilisateur (scripts/perso/) : ne pas modifier à la main.',
              '// Pièces du personnage (repère de js/perso-data.js) : img = le dessin (WebP), place = [x, y, largeur, hauteur] de',
              '// l\'image ; boite = [x0, y0, x1, y1] (la pièce, sans la marge transparente) ; joueur = ses rouges prennent une autre',
              '// couleur (« peau » : celle du corps ; « piece » : celle choisie pour la pièce, celle du corps sinon ; « libre » : celle',
              '// choisie, sa couleur base sinon ; « coiffure » : pareil, et la peau des côtés rasés prend la couleur du corps) ;',
              '// couche = ordre des habits portés ensemble ; derriere = les',
              '// yeux passent devant ; cligne = yeux ouverts (ils clignent) ; pardessus = pièce des yeux posée par-dessus les yeux',
              '// du dessin (cache-œil).',
              'export const PIECES = {']
    for cat, _ in CATEGORIES:
        lignes.append('  %s: {' % cat)
        for pid, _ in ordre[cat]:
            lignes.append('    %s: %s,' % (pid, json.dumps(pieces[cat][pid], ensure_ascii=False, separators=(',', ':'))))
        lignes.append('  },')
    lignes.append('};\n')
    open(OUT, 'w').write('\n'.join(lignes))
    choix = ['// Généré par scripts/gen-pieces.py : la liste des pièces du personnage (les dessins sont dans js/perso-pieces.js) ;',
             '// [id, nom, options?] ; options : teinte = sa couleur se choisit (« corps » : celle du corps tant qu\'on n\'en a pas',
             '// choisi ; « libre » : la sienne, base, tant qu\'on n\'en a pas choisi) ; pardessus = cache-œil (avec d\'autres yeux).',
             'export const CHOIX = [']
    def options(q):
        o = {}
        if q.get('joueur') == 'piece': o['teinte'] = 'corps'
        if q.get('joueur') in ('libre', 'coiffure'): o['teinte'], o['base'] = 'libre', q['base']
        if q.get('pardessus'): o['pardessus'] = 1
        return ', ' + json.dumps(o, ensure_ascii=False, separators=(', ', ': ')).replace('"teinte"', 'teinte').replace('"base"', 'base').replace('"pardessus"', 'pardessus') if o else ''
    for cat, nom in CATEGORIES:
        choix.append('  { id: %s, nom: %s, pieces: [%s] },' % (json.dumps(cat), json.dumps(nom, ensure_ascii=False), ', '.join(
            '[%s, %s%s]' % (json.dumps(p), json.dumps(l, ensure_ascii=False), options(pieces[cat][p]))
            for p, l in ordre[cat])))
    choix.append('];\n')
    open(OUT_CHOIX, 'w').write('\n'.join(choix))
    print('écrit :', os.path.relpath(OUT, ROOT), os.path.getsize(OUT), 'octets ;', os.path.relpath(OUT_CHOIX, ROOT))


if __name__ == '__main__':
    main()
