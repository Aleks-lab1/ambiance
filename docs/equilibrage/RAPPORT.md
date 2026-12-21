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

**Diep.io après la correction de la vitesse des drones (20 décembre 2026, 12 robots, 8 graines, 420 s)**, ancien code contre
nouveau, même outil (la colonne Diep.io du tableau ci-dessus date d'avant, avec 3 graines) :
| | 1 min | 3 min | 7 min |
|---|---|---|---|
| Morts / robot / min, avant → après | 0,76 → 0,76 | 1,257 → 1,212 | 1,287 → 1,271 |
| Vie médiane, avant → après | 31 s → 31 s | 26 s → 26 s | 26 s → 28 s |
| Score médian, avant → après | 758 → 758 | 1 630 → 2 032 | 2 757 → 2 081 |
| Niveau médian, avant → après | 14 → 14 | 19 → 20,5 | 23 → 21 |
Rien de net : la mortalité baisse d'un ou deux pour cent, le score monte à 3 min et baisse à 7 min (bruit). À 1 min c'est
identique (pas encore de drones). Le « + 34 % de score » du premier essai (3 graines) n'a **pas** été confirmé.

**Diep.io après la refonte de l'IA des robots, de l'Alpha et du Maze (21 décembre 2026, 12 robots, 6 graines, 420 s)**, arène libre,
ancien code contre nouveau, même outil (décision de l'utilisateur : « trop facile, bots nuls », voir `docs/diep/SPEC.md`) :
| | 1 min | 3 min | 7 min |
|---|---|---|---|
| Morts / robot / min, avant → après | 0,78 → 0,81 | 1,26 → 1,32 | 1,29 → 1,52 |
| Vie médiane, avant → après | 30 s → 33,5 s | 26 s → 32 s | 27 s → 30 s |
| Niveau médian, avant → après | 14,5 → 12 | 20 → 14 | 21 → 14 |
| Score médian, avant → après | 818 → 498 | 1 814 → 713 | 2 081 → 691 |
| 1er > 2 × le 2e, avant → après | 0 % → 1 % | 2 % → 16 % | 1 % → 21 % |
Les robots sont **moins hauts en niveau** : ils vont farmer au nid (zone dangereuse, crashers) et se battent plus ; ils repartent à la moitié
de leur niveau à chaque mort. Le seuil du nid (`NID_BOT.nivMin`) est le réglage qui compte : dès le niveau 5, niveau médian 9 et domination 47 % à
7 min (⚠) ; dès 12 (retenu) : tout dans les cibles. Le délai de l'Alpha (20 / 45 / 90 s) ne change presque rien au niveau des robots (8-9 avec le
nid dès 5). **Maze** (12 robots, 3 graines, 240 s) : près du nid 17-21 % → 45 % du temps, dans le nid 7-11 % → 16 %, robots immobiles 20 s 10-20 % → 4-9 %.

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
  - **Diep.io : vie médiane d'un robot ≈ 30 s** à partir de 3 min (85 % tués par un char) : c'est court, mais chaque
    réapparition est rapide et le jeu ressemble à ça en arène de 12 chars. À regarder avec de vrais joueurs.
  - **Paper.io : personne n'atteint 40 % en 7 min avec 5 robots « difficile »** (meilleur : 24,8 %). Pas un problème (le but
    est réglable de 25 à 75 %, sans limite de temps), mais une partie de robots seuls ne finit pas ; les humains font ce qu'ils veulent.
  - **Slither.io : les robots ne meurent presque jamais** (0,19 mort par robot et par minute à 7 min) : les titres « Le
    survivant » sont rares à départager (égalité = personne).

## Ce qui a été changé dans ce lot
- **Appli** : statistiques locales, ligne « Mes statistiques » des Réglages (voir CLAUDE.md).
- **Diep.io, valeurs sourcées** (diepindepth) : champ de vision de 6 classes, durée de vie des projectiles de 4 classes.
  Détail et mesures avant / après : `docs/diep/SPEC.md`, « Valeurs sourcées et valeurs à nous ». Effet mesuré : aucun.
- **Diep.io, vitesse des drones (20 décembre 2026, décision de l'utilisateur : « oui »)** : `(500 + 75 × stat) × vitesse du canon × DU`
  au lieu de `(640 + 78 × stat) × vitesse du canon` (≈ 283 u/s au lieu de 512 pour un Overseer niveau 0), aussi pour les
  carrés convertis du Necromancer. Effet mesuré avec des robots : aucun effet net (voir le tableau plus haut). À juger en jouant.
- **Diep.io, robots, Alpha, Maze, noms des stats (21 décembre 2026, demande de l'utilisateur)** : l'IA voit les balles et les drones, répond de
  loin, suit le labyrinthe, va au nid dès le niveau 12 ; l'Alpha revient 90 s après sa destruction ; robots du Maze nés près du centre. Mesures :
  voir le tableau ci-dessus et `docs/diep/SPEC.md`. **À remesurer après tout réglage de `NID_BOT`, `VUE_BOT` ou `REAPPARITION`.**
- **Slither.io et La conquête : aucun réglage changé** (aucun chiffre ne sortait des cibles de façon claire).
- **Outil de mesure** : le critère « niveaux » accepte 5 % de bruit (`ordreNiveaux`) ; il faisait échouer des mesures
  où difficile et normal étaient à 1 cm l'un de l'autre.

## Ce qui reste à décider (listé, pas changé)
1. **Statistiques de drones et de balles par classe** (Necromancer, Hybrid, Battleship, Overtrapper, Twin, Destroyer, Trapper…) :
   écarts avec `tankdefs.json` listés dans `docs/diep/SPEC.md`. Chaque correction change le ressenti d'une classe : à faire
   classe par classe si tu les veux.
2. **Cibles** : toutes les fourchettes ci-dessus sont des premières valeurs, tirées des mesures déjà faites (lots 2.1 à 2.4).
   Elles se retouchent dans `CIBLES` après quelques vraies parties (statistiques de l'appli).
