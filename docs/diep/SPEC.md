# Diep.io : règles validées (15 décembre 2026)

Reproduction complète de **Diep.io** intégrée dans Ambiance : les 49 classes de l'arbre complet (+ 5 classes spéciales Sandbox), les 10 modes de jeu, le Pentagon Nest, les Polygones verts, les Arena Closers et des bots IA au comportement humain.

## Réponses de l'utilisateur
| Question | Réponse |
|---|---|
| Où jouer | **Local solo** (contre des bots), **Online** (chacun sur son écran) et **TV Mode** (`tele: true`, `minPlayers: 1`) |
| Style visuel | **Fidèle à Diep.io** : grille claire gris/blanc (ou sombre selon le thème Ambiance), formes géométriques nettes aux contours foncés épais (carrés jaunes, triangles rouges, pentagones bleus, alpha pentagones, crashers roses), chars vectoriels ultra-lisibles |
| Modes de jeu (10) | **FFA**, **2 Teams**, **4 Teams**, **Domination**, **Tag**, **Maze**, **Survival**, **Sandbox**, **Mothership**, **Breakout** |
| Classes & entités | **L'intégrale absolue** : les 49 classes de l'arbre complet (niv. 1 → 15 → 30 → 45, `Glider` inclus) + classes spéciales Sandbox (`Arena Closer`, `Dominator` Destroyer/Gunner/Trapper, `Mothership`) + Pentagon Nest (Pentagones, Alpha Pentagons, Crashers roses) + **Polygones verts** rares + **Arena Closers** de fin de partie |
| TV Mode | **Écran partagé (split-screen) jusqu'à 4 joueurs** (4e case = mini-carte/classement à 3 joueurs) pour préserver le zoom Sniper/Predator et l'invisibilité, puis **vue entière** à 5+ joueurs ; téléphones = manette plein écran double-stick + panneau stats/évolutions |
| Commandes | **PC** : contrôles natifs Diep.io (`ZQSD`/`WASD`/flèches, souris, clic gauche tir, clic droit Repel/Zoom Predator, `E` Auto-Fire, `C` Auto-Spin, `1`–`8` / `M+1..8` stats, `H` prendre un Dominator, `K`/`\`/`;`/`O` Sandbox)<br>**Téléphone (paysage)** : double-stick naturel (gauche = déplacement, droite = visée + tir) + bouton Repel/Zoom + Auto-Fire / Auto-Spin + tiroir Stats/Évolutions + barre Sandbox tactile |
| Progression XP | **×1 exact Diep.io par défaut**, avec choix **×2** et **×4** dans les réglages (accélération native en Survival/Tag, montée instantanée `K` en Sandbox) |
| Bots IA | **12 bots par défaut** (réglable `0` / `6` / `12` / `18` ; `0` en Sandbox avec ajout à la demande) qui farment, montent leurs stats, évoluent vers tout l'arbre et jouent les objectifs des modes |
| Comportements humains des bots | Personnalités cachées (`amical`, `prudent`, `agressif`, `traitre`, `troll`) avec méfiance individuelle + langage du canon vif : **peur / « non » rapide** quand dominé ou bas en PV ; **spin-to-team excité** avec phase de méfiance (**attente de spin mutuel** puis distance de sécurité : recul et tir de défense si le joueur colle de trop près) ; **traîtres** qui retournent leur veste au pire moment ; **trolls** surpuissants qui tournent autour d'un joueur faible sans le tuer avant de l'achever ; **clémence** face au « non » du joueur |
| Langue | **Noms officiels Diep.io** pour les classes et les 10 modes ; interface, noms des 8 stats et règles en **français** |
| Équipes en multijoueur | Réglage rapide **Équilibrer les équipes** (défaut) ou **Tous ensemble** (coop contre les bots) |
| Fin de partie & respawn | Modes ouverts : **sans limite par défaut** (bouton « Terminer » + record solo), chrono (`5`/`10`/`15 min`) ou score cible (`50k`/`100k`/`250k`) optionnels ; modes à objectif : victoire auto → Arena Closers → Podium Ambiance. Réapparition à **la moitié du niveau atteint** (plafonné niv. 22) + invincibilité au spawn (15 s tant qu'on ne bouge/tire pas). **Lieu** (déc. 2026) : dans sa base en équipe, sur ses cases au Breakout ; sinon **un joueur** revient près de formes à manger, loin des chars bien plus forts (jamais à moins de 900 unités d'un char vivant), hors murs et hors du nid ; **les robots** gardent le tirage au hasard d'avant |
| Résumé de fin (17 déc. 2026) | **Titres** posés avec le podium, robots compris, un seul par personne : « Le sniper » (éliminations), « Le fermier » (formes détruites), « Le survivant » (plus longue vie), « Le kamikaze » (morts) ; pas de personnage dans Diep.io : une pastille à l'initiale à la couleur de l'équipe ; seuils `TITRES` de `diep-core.js` (PROVISOIRES) |
| Audio & haptique | Sons synthétiques discrets et percutants (tirs selon calibre, pop polygones, level-up, évolution, kill, alertes Dominator/Mothership) + légères vibrations téléphone, liés au réglage son d'Ambiance |

## Architecture technique
- `js/diep-tanks.js` : catalogue des 49 classes de l'arbre et des 5 classes spéciales Sandbox (géométrie des canons, multiplicateurs officiels de dégâts/pénétration/vitesse/cadence/trappes/drones/auto-tourelles, décalages `delay`, recul, FoV, invisibilité, évolutions).
- `js/diep-core.js` : moteur sans DOM à pas fixe 60 Hz (physique et frottements calibrés sur Diep.io, cadence normalisée préservant le décalage des mitrailleurs, dégâts immédiats au contact sur les formes avant rebond, 10 modes, grande carte **Maze 18000×18000** à labyrinthe connecté par BFS + collisions O(1) via `WeakMap`, grille Breakout, bases + Base Drones, Pentagon Nest, Polygones verts, Arena Closers, bots humains méfiants et vifs, snapshots réseau `mondeDistant`).
- `js/diep-art.js` : rendu Canvas 2D fidèle (caméra solo/Online, split-screen TV 1–4 joueurs + vue globale 5+, aperçus de chars pour les cartes d'évolution, mini-carte, flèche du leader, effets sonores Web Audio `diepSfx`).
- `js/online/diep.js` : module en ligne et TV Mode (`tele: true`, `minPlayers: 1`), manette plein écran double-stick, contrôles PC, HUD stats/évolutions/Sandbox.
- `js/games/diep.js` : écran Local solo (réglages, record personnel, jeu local via le même module).

## Équilibrage (16 décembre 2026)
- Retour de l'utilisateur : « les personnages vont trop vite ». Cause : les chiffres officiels de Diep.io sont en « du »,
  et ici 1 unité = 2 du (char de niv. 1 de rayon 25 au lieu de 50 du, champ de vision 1 680 au lieu de ≈ 3 400 du) ; la
  vitesse (637,5 du/s), le recul et les rebonds n'étaient pas convertis : **les chars allaient 2 fois trop vite** (écran
  traversé en 2,7 s au niv. 1 au lieu de ≈ 5,5 s). Corrigé par `DU = 0.5`.
- Grille dessinée : case de 25 unités (un char de niv. 1 = 2 cases de large).
- Formes : 800 pour une arène de 10 000 × 10 000 (12,5 par carré de 2 500 du de côté, comme Diep.io) au lieu de 420.
- Arena Closer : vitesse ×2 (≈ 520 u/s), plus rapide que tout char.

## Chiffres vérifiés sur diepindepth (16 décembre 2026, 2e passe)
Source : github.com/ABCxFF/diepindepth (`physics/README.txt`, `extras/stats.md`). La 1re passe supposait un char de
rayon 50 du : c'est **25√2 ≈ 35,4 du**. Donc 1 unité = √2 du (`DU = Math.SQRT1_2`) et :
- vitesse des chars 637,5 du/s → ≈ 451 u/s au niv. 1 (≈ 9 diamètres de char par seconde, comme le vrai jeu) ;
- taille des chars 1,01^(niv-1) (au lieu de 1,0051) ; Arena Closer 3,5 fois un char ;
- formes (rayons de collision) : carré et triangle 55√2/2 du, petit crasher 35√2/2, grand 55√2/2, pentagone 75√2/2,
  alpha 200√2/2 → 27,5 / 17,5 / 27,5 / 37,5 / 100 unités ;
- balles : accélération (2 + 0,3 × stat) × vitesse du canon du/tick, frottement 10 %/tick, départ à finale + 30 du/tick
  (une balle de base part à ≈ 884 u/s et ralentit vers ≈ 354 u/s) ;
- Hyper Regen : +10 % de la vie par seconde, en plus de la régénération normale.
Pas trouvés dans la source (restent nos réglages) : durée de vie **de base** des balles, rechargement exact, taille
d'une case de la grille, nombre de formes. (Champ de vision et vitesse des drones : trouvés au lot 2.6, voir plus bas.)

## Équilibrage, 2e passe (16 décembre 2026) : recul, XP, nid, drones, Necromancer
- Recul des formes d'après diepindepth §4 (pushFactor × absorbtionFactor) : carré/triangle 1, pentagone 0,5, alpha 0,05,
  petit crasher 2, gros crasher 0,1 ; poussée d'une balle = (7/3 + stat dégâts) × dégâts du canon. Frottement des formes 10 %/tick.
- XP : plus de multiplicateur caché selon le mode (Domination ×2, Tag/Survival/Mothership/Breakout ×3 retirés). Tuer un char
  rapporte son score, plafonné au niveau 45 (avant : 75 % + 200, au moins 120 : un char tout neuf valait le niveau 9).
- Nid : 1 pentagone alpha au plus (avant 7), environ 8 % des formes dans le nid (avant 22 %). Chiffres à nous, non sourcés.
- Drones : 200 PV/s perdus contre un mur du Maze (chiffre à nous). Necromancer : gagne aussi l'XP du carré converti.

## Valeurs sourcées et valeurs à nous (17 décembre 2026, lot 2.6)
Relecture de `extras/tankdefs.json` et de `physics/README.txt` (ABCxFF/diepindepth, lecture seule) pour remplacer ce qui
avait été inventé. Règle de l'utilisateur : **je corrige ce qui a une vraie valeur sourcée et reste petit ; tout ce qui change le
ressenti (vitesse, difficulté) est listé avec des chiffres avant / après et attend son accord.**

**Appliqué (valeur de la source)**
- **Champ de vision** = 1 / `fieldFactor` (le facteur de niveau 1,005^(niv-1) était déjà bon, 42 classes sur 50 aussi) :
  Destroyer, Hybrid, Annihilator 1,04 → **1,0** ; Assassin, Stalker 1,34 → **1,25** ; Ranger 1,53 → **1,431**.
- **Durée de vie des projectiles** = multiplicateur officiel × 3 s : Streamliner 3 → **2,4 s** (0,8) ; Tri-Trapper
  pièges 10 → **9,6 s** (3,2 × 3) ; Skimmer 5 → **3,9 s** (1,299) ; Rocketeer 4 → **3,0 s** (1). Déjà justes : pièges
  24 s (8 × 3), balles arrière des Tri-Angle / Booster / Fighter 1,5 s (0,5 × 3).
- Mesuré avant / après (12 robots, 3 graines, 7 min) : **aucun changement visible** (morts par robot et par minute
  1,241 → 1,231 à 3 min ; score médian 2 691 → 2 732 à 7 min ; à 3 min 1 612 → 1 923, mais un monde de robots diverge dès
  qu'un chiffre change : c'est du bruit d'échantillon, pas un effet de ces 10 réglages).
- **Vitesse des drones (appliqué le 20 décembre 2026, accord de l'utilisateur)** : la source dit que les drones utilisent
  l'accélération des balles, donc `(500 + 75 × stat) × vitesse du canon × DU` u/s (Overseer niveau 0 : **≈ 283 u/s**) ; nous avions
  `(640 + 78 × stat) × vitesse du canon` **sans `DU`** (512 u/s : ≈ 1,8 fois trop vite). Corrigé dans `tirerCanon` (`js/diep-core.js` :
  drones, essaim du Battleship, mini-chars de la Factory, qui sont de type `drone` dans `tankdefs.json`) **et** dans
  `convertirCarreNecro` (carrés convertis : même formule, le coefficient 0,78 reste « à nous »). `d.spd` est la vitesse limite
  du drone (accélération `spd × 4`, frottement `exp(-4 dt)`), rien d'autre ne change : vitesse de lancement, portée de détection,
  robots, réseau, sauvegardes. Mesuré (12 robots, **8 graines**, 7 min, ancien code contre nouveau, même outil) : 1 min identique
  (pas encore de drones : 0,76 mort par robot et par minute, vie médiane 31 s, score médian 758) ; **3 min** mortalité
  1,257 → 1,212, vie médiane 26 s → 26 s, score médian 1 630 → 2 032 ; **7 min** mortalité 1,287 → 1,271, vie médiane 26 s →
  28 s, score médian 2 757 → 2 081. **Aucun effet net mesurable avec des robots** : le score monte à 3 min et baisse à 7 min.
  Le « + 34 % de score » noté au premier essai (3 graines) était du bruit : ne pas s'y fier. Ce qui change au jeu est
  surtout le **ressenti** (drones ≈ 1,8 fois plus lents : plus faciles à éviter, plus longs à arriver sur une cible), à juger en
  jouant. Test : `unit/diep.test.mjs` (« Vitesse des drones »).

**Gardé tel quel et noté « à nous » (introuvable dans la source)**
- **Durée de vie de base d'une balle : 3 s** (§6.1 « Barrel Reload » et §6.2 « Bullet Life Length » de diepindepth sont des
  titres vides) ; **rechargement de base**, **taille de la case de la grille**, **nombre de formes**, nid (≈ 8 % des formes),
  dégâts de mur des drones (200 PV/s), tous les chiffres de bots (zone de détection, vitesses…).
- **Classes spéciales** (Arena Closer champ de vision 1,38, Mothership 1,62 et ses drones 0,9 / rechargement 4 / pen 1,5) :
  la source dit 1,0 et 0,48 / 6 / 2 ; gardées parce qu'elles sont à nous (modes), pas des classes de l'arbre.

**Écarts connus avec `tankdefs.json`, NON appliqués (changent le ressenti : à décider)**
- **Drones de classes** (source → nous) : Necromancer vitesse 0,719 / dégâts 0,42 / pen 2 (nous 0,8 / 0,7 / 2, et ses carrés
  convertis ont leurs propres constantes dans `convertirCarreNecro`) ; Hybrid vitesse 1,0 (nous 0,6) ; Battleship essaim 1,0
  (nous 1,2) ; Overtrapper drone pen 1,4 (nous 2).
- **Balles** : Twin pen 1 (nous 0,9) ; Destroyer / Annihilator / Hybrid vitesse 0,7 (nous 0,75) ; Tri-Angle, Booster, Fighter
  vitesse 1,2 (nous 1,0) ; Twin Flank et Triple Twin dégâts 0,5 / pen 1 (nous 0,6 / 0,9) ; Penta Shot 0,55 (nous 0,6) ; Spread
  Shot 0,6 (nous 0,55) ; Gunner pen 0,45 (nous 0,5).
- **Pièges** : famille Trapper dégâts 1 / pen 2 (nous 1,2 / 1,5 ou 1,8) ; Mega Trapper vitesse 2 / pen 3,2 / dégâts 1,6 (nous
  2,5 / 2,25 / 1,8) ; Hunter rechargement 2,5 (nous 2,53, négligeable).

## Maze trop facile, robots nuls, Alpha instantané, noms des stats (21 décembre 2026)
Demande de l'utilisateur (il joue au Maze) : « c'est trop facile, je croise rarement les bots et ils sont nuls, personne au centre là où il y a
le plus de pentagones ; le pentagone géant réapparaît tout de suite (il est réapparu sur moi) ; avec un tank à drones les stats devraient
s'appeler « Vitesse drones »… ; les bots ne voient pas mes drones, ils ne les évitent pas. » Tout vient de `js/diep-core.js`, `js/diep-tanks.js`
et `js/online/diep.js` ; chiffres **PROVISOIRES** (à nous, à régler en jouant).

**Causes trouvées (mesurées sur le moteur, sans navigateur)**
- L'IA des robots ne regardait que les **chars** à moins de ≈ 1 050 u : ni balles, ni drones, ni un char lointain qui les touche ; elle farmait
  **la forme la plus proche** (jamais le nid : 7-11 % du temps dedans en Maze) ; elle se **coinçait contre les murs** du labyrinthe (10-20 % des robots
  immobiles pendant 20 s) ; en Maze, ils naissaient partout sur 18 000 × 18 000 : on ne se croisait jamais.
- `peuplerFormes` était rappelée à **chaque pas** : l'Alpha (3 000 XP) revenait aussitôt, parfois sur le joueur (les formes neuves aussi). Une
  fontaine d'XP : c'est ce qui faisait monter le joueur si vite.

**Ce qui a changé**
- **Alpha** (`REAPPARITION`) : revient **90 s** après sa destruction (`w.alphaDispo`), jamais à moins de **1 500 u** d'un char vivant (nouvel essai
  2 s plus tard) ; les formes ordinaires ne naissent jamais à moins de **450 u** d'un char vivant. Mesuré : le délai (20, 45 ou 90 s) ne change presque
  rien au niveau des robots (niveau médian 8-9 aux trois valeurs, avec le nid dès le niveau 5) : le délai n'est pas ce qui les ralentissait.
- **Perception** (`regarderAutour`, `VUE_BOT`, relue toutes les 0,1 s, des nombres seulement dans `ia.vue`) : esquive des balles ennemies qui
  passeront près d'eux dans les 0,9 s (se poussent du côté où ils sont), **tirent sur les drones ennemis** à moins de 420 u quand le propriétaire est
  absent, à plus de 1 100 u ou derrière un mur, répondent à un char qui les touche (≤ 4 s) **même à 2 200 u**, s'éloignent d'un char **10 niveaux**
  plus fort. Visée anticipée selon la distance et l'« adresse » du robot (d'après son numéro).
- **Chemin du labyrinthe** (`pointDeRoute`) : recherche en largeur sur la grille 36 × 36 (1 296 cases), route gardée 0,35 s, point visible le plus
  loin parmi 7 cases ; utilisé pour aller vers une cible derrière un mur, vers le nid et pour se promener. Robots immobiles 20 s : 10-20 % → 4-9 %.
- **Le nid** (`NID_BOT`) : un robot de niveau ≥ **12 à 17** (selon son numéro : `niveauNid`) va farmer au nid ; l'Alpha seulement à partir du
  niveau 16. En Maze, les robots **réapparaissent à moins de 0,25 × la largeur du centre** (`mazeRayon` ; même nombre de tirages au hasard
  qu'avant : l'arène libre est inchangée). Mesuré (12 robots, Maze, 3 graines, 240 s) : près du nid (< 3 500 u) 17-21 % → **45 %** du temps,
  dedans 7-11 % → **16 %**.
- **Noms des stats** (`nomsStats`, `familleArme`) : « Vitesse / Santé / Dégâts » **drones**, **pièges** ou **minions** selon l'arme du premier
  canon tireur ; seuls les n° 4 à 6 changent ; Necromancer = drones, Hybrid et Gunner Trapper restent « balles ».

**Choix du seuil du nid (mesuré, 12 robots, 6 graines, arène libre, 3 min)** : nid dès le niveau 5 → niveau médian **9** (avant le lot : 20), le 1er
fait plus de 2 fois le 2e **32 %** du temps (cible ≤ 40 à 7 min : 47 % → ⚠) ; dès 10 → niveau 12, 20 % ; dès 14 → 13, 14 % ; dès 18 → 15, 6 %. Les
robots qui arrivent trop tôt dans une zone pleine de crashers se font tuer en boucle et repartent à la moitié de leur niveau. **Retenu : 12**.
**Final** (6 graines, 420 s) : 3 min niveau médian 14, score médian 713, 1,32 mort / robot / min, domination 16 % ; 7 min niveau 14, domination 21 %.
Avant le lot : niveau 20, score 1 814, domination 2 %. Le niveau des robots est donc **plus bas** qu'avant (ils se croisent et se battent
plus : c'est voulu) ; à juger en jouant, `NID_BOT.nivMin` le règle.

**Non vérifié** : le ressenti en vrai (je ne joue pas), les vrais joueurs au centre du Maze, les chiffres `VUE_BOT` / `NID_BOT` / `REAPPARITION`.
Tests : `unit/diep.test.mjs` (noms des stats, Alpha, balles, drones, riposte, fuite, nid FFA et Maze, présence au centre du Maze),
`unit/reapparition.test.mjs` (état figé de robots seuls remesuré), `online/diep.test.cjs` (noms des stats dans le panneau).
