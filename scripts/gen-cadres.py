#!/usr/bin/env python3
"""Cadre utile de chaque image de jeu (img/jeux/<id>.webp) -> js/cadres.js.

Les images (540 x 360, fond transparent) sont composées pour les cases du salon : le dessin est décalé vers la droite,
le nom du jeu est en bas à gauche. Sur les cartes de l'accueil (js/accueil.js), le dessin est montré seul, centré et en
grand : il faut savoir où il se trouve dans l'image. Lancé par scripts/gen-images.mjs après chaque nouvelle image, ou à
la main : python3 -I scripts/gen-cadres.py (il faut Pillow).
"""
from pathlib import Path
from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
SEUIL = 3  # opacité (sur 255) : assez bas pour garder l'ombre douce des autocollants

lignes = []
for f in sorted((RACINE / 'img/jeux').glob('*.webp')):
    im = Image.open(f).convert('RGBA')
    x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 if a > SEUIL else 0).getbbox()
    k = 540 / im.width
    lignes.append(f"  '{f.stem}': [{round(x0 * k)}, {round(y0 * k)}, {round((x1 - x0) * k)}, {round((y1 - y0) * k)}],")
(RACINE / 'js/cadres.js').write_text(
    '// Fichier GÉNÉRÉ par scripts/gen-cadres.py : ne pas modifier à la main.\n'
    '// Place du dessin dans chaque image de jeu (img/jeux/<id>.webp, 540 x 360) : [x, y, largeur, hauteur].\n'
    'export const CADRES = {\n' + '\n'.join(lignes) + '\n};\n', encoding='utf-8')
print(f'{len(lignes)} cadres')
