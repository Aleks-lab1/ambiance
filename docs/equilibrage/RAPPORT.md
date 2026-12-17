# Équilibrage par les chiffres : rapport (17 décembre 2026, lot 2.6)

Pour Slither.io, Paper.io (La conquête dans le code) et Diep.io. Ce document garde les chiffres mesurés pour pouvoir
**les comparer après chaque réglage**. Les mesures viennent de **parties de robots seuls** : elles disent si un jeu est
« cassé » (robots qui meurent toutes les 5 s ou jamais, un géant qui écrase tout, parties qui finissent en 40 s), pas si
c'est agréable à jouer pour un humain. Pour ça, il y a les statistiques de l'appli (fenêtre « Mes statistiques »).

## Relancer les mesures
```bash
node tests/outils/equilibrage.mjs tout --duree 420 --graines 3 --niveaux   # les trois jeux, ≈ 2 min
node tests/outils/equilibrage.mjs diep --duree 180 --graines 8             # un seul jeu, plus de graines = moins de bruit
node tests/outils/equilibrage.mjs slither --json                           # même chose en JSON
```
- Un monde par graine (`GRAINES` de l'outil), jalons à 1, 3 et 7 minutes lus pendant la partie ; **aucun navigateur**.
- `--niveaux` : un tiers des robots à chaque niveau (normal / difficile / expert) dans le même monde.
- Ni l'outil ni ses cibles ne sont dans `run-all.cjs` (trop long, cibles provisoires). `unit/equilibrage.test.mjs` vérifie
  seulement que l'outil tourne et que deux lancements identiques donnent les mêmes chiffres.
- Une mesure change dès qu'on touche un chiffre du moteur, même sans rapport : le monde de robots **diverge** (les
  tirages au hasard se décalent). Un écart de quelques pour cent sur trois graines est du bruit, pas un effet.

## Cibles (table `CIBLES`, PROVISOIRES)
| Chiffre | Slither.io | Paper.io | Diep.io |
|---|---|---|---|
| Morts par robot et par minute (à 3 min) | 0,02 à 1,5 | 0,05 à 3 | 0,05 à 2 |
| Le 1er fait plus de 2 fois le 2e : part du temps | ≤ 30 % | ≤ 30 % | ≤ 40 % |
| Titres de fin à 3 min | 1 à 4 | 1 à 4 | 1 à 4 |
| Niveaux (expert > normal, difficile pas en dessous à 5 % près) | oui | oui | sans objet (pas de niveau de robots) |
| Durée avant 40 % (personne avant) | – | ≥ 90 s | – |
| Niveau médian à 3 min | – | – | 8 à 35 |

## Résultats (3 graines, 420 s, robots « difficile »)
| | Slither.io (15 robots) | Paper.io (5 robots) | Diep.io (12 robots) |
|---|---|---|---|
| Morts / robot / min à 1 · 3 · 7 min | 0,07 · 0,14 · 0,19 | 0,20 · 0,27 · 0,28 | 0,78 · 1,23 · 1,27 |
| Vie médiane à 1 · 3 · 7 min | 52 · 106 · 115 s | 31 · 44 · 53 s | 38 · 25 · 26 s |
| Taille / part / niveau médian à 3 min | 140 cm (max 355) | 8,1 % (max 23) | niv. 20 (max 45) |
| Causes de mort | corps 65 %, tête 35 % | traînée coupée 97–100 % | char 86 %, polygone 14 % |
| 1er > 2 × le 2e | 0 % du temps | 6–16 % | 1–3 % |
| Titres de fin à 1 · 3 · 7 min | 0,3 · 2,7 · 3 | 0,7 · 1,3 · 1,7 | 1,7 · 3,7 · 4 |

**Duels de niveaux** (8 graines, 180 s, un tiers de robots à chaque niveau) :
- Slither.io, taille à 3 min : normal 145 cm · difficile 144 cm · **expert 210 cm** ; morts par robot 0,57 · 0,33 · 0,25.
  Expert est nettement au-dessus ; normal et difficile sont au même niveau sur taille (le niveau difficile meurt moins).
- Paper.io, part de la carte à 3 min : normal 6,2 % · **difficile 10 %** · **expert 13,5 %** ; l'ordre est net.
- Diep.io : **pas de niveau de difficulté pour les robots** (le moteur n'en a pas) ; l'outil ne fait pas de duel pour ce jeu.
  Pour avoir une idée du bruit : en coupant les 12 robots en trois tiers identiques (mesure faite avant ce choix), le niveau
  moyen d'un tiers variait de 15 à 20 % autour de la moyenne à 1 et 3 min : un écart plus petit n'est pas un effet.

## Ce qui est dans les cibles, ce qui ne l'est pas
- **Dans les cibles** : tout ce qui est écrit au-dessus, pour les trois jeux.
- **Hors cible, à surveiller (pas changé)** :
  - **Diep.io : vie médiane d'un robot ≈ 25 s** à partir de 3 min (86 % tués par un char) : c'est court, mais chaque
    réapparition est rapide et le jeu ressemble à ça en arène de 12 chars. À regarder avec de vrais joueurs.
  - **Paper.io : personne n'atteint 40 % en 7 min avec 5 robots « difficile »** (meilleur : 24,8 %). Pas un problème (le but
    est réglable de 25 à 75 %, sans limite de temps), mais une partie de robots seuls ne finit pas ; les humains font ce qu'ils veulent.
  - **Slither.io : les robots ne meurent presque jamais** (0,19 mort par robot et par minute à 7 min) : les titres « Le
    survivant » sont rares à départager (égalité = personne).

## Ce qui a été changé dans ce lot
- **Appli** : statistiques locales, ligne « Mes statistiques » des Réglages (voir CLAUDE.md).
- **Diep.io, valeurs sourcées** (diepindepth) : champ de vision de 6 classes, durée de vie des projectiles de 4 classes.
  Détail et mesures avant / après : `docs/diep/SPEC.md`, « Valeurs sourcées et valeurs à nous ». Effet mesuré : aucun.
- **Slither.io et La conquête : aucun réglage changé** (aucun chiffre ne sortait des cibles de façon claire).
- **Outil de mesure** : le critère « niveaux » accepte 5 % de bruit (`ordreNiveaux`) ; il faisait échouer des mesures
  où difficile et normal étaient à 1 cm l'un de l'autre.

## Ce qui reste à décider (listé, pas changé)
1. **Vitesse des drones de Diep.io** : la source donne ≈ 283 u/s au niveau 0 pour un Overseer, nous 512 u/s (≈ 1,8 fois trop
   vite). Corriger = chars à drones nettement plus lents. Essai : score médian à 7 min 2 732 → 3 651 (+ 34 %), mortalité
   1,23 → 1,15 à 3 min. **Je ne l'ai pas appliqué** : à toi de dire si on garde des drones rapides (plus amusant) ou la valeur du vrai jeu.
2. **Statistiques de drones et de balles par classe** (Necromancer, Hybrid, Battleship, Overtrapper, Twin, Destroyer, Trapper…) :
   écarts avec `tankdefs.json` listés dans `docs/diep/SPEC.md`. Chaque correction change le ressenti d'une classe : à faire
   classe par classe si tu les veux.
3. **Cibles** : toutes les fourchettes ci-dessus sont des premières valeurs, tirées des mesures déjà faites (lots 2.1 à 2.4).
   Elles se retouchent dans `CIBLES` après quelques vraies parties (statistiques de l'appli).
