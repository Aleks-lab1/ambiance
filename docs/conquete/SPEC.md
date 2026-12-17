# La conquête : règles validées (14 décembre 2026)

Jeu de territoire de notre sauce, dans la famille des jeux « .io » de conquête de terrain (on ferme des boucles pour
prendre du terrain, on coupe la traînée des autres). Notre nom, nos personnages, notre dessin : rien n'est repris d'un
jeu existant (ni nom, ni look).

## Réponses de l'utilisateur
| Question | Réponse |
|---|---|
| Forme des cases | **Hexagones** (proposés par Claude : les octogones laissent des trous carrés, les pentagones ne s'emboîtent pas) |
| Personnage en jeu | **Le personnage de chaque joueur** (`creerPerso`, avec ses pièces) |
| Traînée | Hors de sa zone, les hexagones où l'on marche se **colorent légèrement** |
| Autres règles | « Restent pareilles » que dans les jeux de conquête de terrain |
| Commandes | **Joystick libre** : il avance seulement quand on pousse le joystick, et peut s'arrêter |
| Élimination | **Il revient vite** : réapparaît après environ 3 s avec une petite zone neuve ; son ancien territoire disparaît. **Un joueur** revient (déc. 2026) loin des autres, avec de la place pour grandir, loin des adversaires restés dehors avec une traînée et du leader ; **les robots** gardent l'ancien choix |
| Fin de partie | **Le premier à 40 %** de la carte gagne ; le pourcentage se change dans les réglages |
| Résumé de fin (17 déc. 2026) | **Titres** posés avec le podium, robots compris, un seul par personne : « Roi de la boucle » (plus grosse prise de terrain d'un coup), « Le plus sournois » (traînées coupées), « Le casse-cou » (plus longue traînée avant de rentrer) ; seuils `TITRES` de `conquete-core.js` (PROVISOIRES) |
| Équilibrage et statistiques (17 déc. 2026) | **Statistiques locales** : parties, victoires, pertes de terrain (cause : `coupe`, `entoure`, `terrain`), vie et part de la carte (moyenne et record), gardées **dans le téléphone seulement** (`js/stats-io.js`, fenêtre « Mes statistiques » des Réglages). **Mesure sur parties de robots** : `node tests/outils/equilibrage.mjs conquete` ; résultats et cibles : `docs/equilibrage/RAPPORT.md`. Aucun réglage changé (5 robots « difficile » : 0,27 perte par robot et par minute à 3 min, personne n'atteint 40 % en 7 min, difficile et expert nettement au-dessus de normal). |
| Limite de temps | **Sans limite par défaut**, réglable (au bout du temps, le plus grand territoire gagne) |
| Où | **TV Mode et Online** (comme La course des radeaux) |
| Bots | **Seulement si on les choisit dans les réglages** (aucun par défaut) |
| Corps contre corps | **Ils se poussent**, personne ne perd |
| Leader (17 déc. 2026) | **Une lueur dorée** autour du personnage qui a le plus grand territoire (et une couronne devant son prénom, un anneau d'or sur la mini-carte), sur la télé et les téléphones : tout le monde voit qui couper. Il faut au moins 5 % de la carte et 12 % de plus que le 2e (`LUEUR` de `conquete-core.js`, PROVISOIRE). **Aucune règle ne change** : la plus grosse zone ne rétrécit pas (décision du 16 déc.) et le champ de vision garde son plafond (34) |
| Sa propre traînée | **Sans danger** : on peut repasser dessus |
| Taille de la carte | **Selon le nombre** de personnages (joueurs + bots) |
| Nom | **La conquête** |

- Champ de vision (14 décembre 2026) : « plus ta zone s'agrandit, plus ton champ de vision s'agrandit » (téléphone : de
  16 unités au départ jusqu'à 34, réglage `VUE` de `conquete-core.js`, PROVISOIRE).

## Règles du jeu
- Carte rectangulaire (format de la télé) d'hexagones « pointe en haut », rangées décalées. Chaque personnage commence
  sur une petite zone à lui (un hexagone de rayon 2 = 19 cases), loin des autres.
- Hors de sa zone, il laisse une **traînée** (cases teintées de sa couleur). Quand il revient sur une case à lui, la
  boucle se ferme : la traînée et tout ce qu'elle entoure avec son territoire deviennent à lui (même le terrain des
  autres).
- **Un autre personnage qui marche sur ta traînée te fait perdre.** Marcher sur sa propre traînée ne fait rien ; la boucle
  ne se ferme qu'en revenant dans sa zone.
- Perdre : son territoire et sa traînée disparaissent, il revient au bout de 3 s sur une petite zone neuve (place libre,
  loin des autres).
- Corps contre corps : ils se poussent.

## Choix de Claude (à confirmer en jouant)
- Une boucle qui **entoure la traînée** d'un autre lui fait perdre aussi (sa traînée est recouverte : c'est comme si on
  l'avait coupée).
- Un personnage dont **tout le territoire a été pris** perd (il ne pourrait plus fermer de boucle).
- La case d'un personnage = la case sous le milieu de ses pieds.
- Vitesse ≈ 4 cases par seconde à fond ; le joystick à moitié poussé avance moins vite.
- Points du salon : 3, 2, 1 aux joueurs classés 1er, 2e, 3e (les bots peuvent être sur le podium, mais ne marquent rien).
- Joueur qui part pendant la partie : son personnage s'arrête et reste là ; s'il perd, il ne revient pas tant que le
  joueur n'est pas revenu. Un nouveau venu entre dans la partie en cours.
- Réglages : but 25 / 30 / 40 / 50 / 60 / 75 % (40 par défaut), temps sans limite / 2 / 3 / 5 / 10 min (sans limite
  par défaut), bots 0 à 6 (0 par défaut), **niveau des bots** : Normal / **Difficile (par défaut)** / Expert (16 déc. 2026,
  demande : « bots plus difficiles » ; plus rapides, boucles plus grandes et mieux choisies, chasse aux traînées plus
  fréquente, retour à temps devant un danger ; petites imperfections pour rester battables).
- Téléphone : la manette est le joystick seul, sur tout l'écran (le joystick apparaît sous le pouce), dans les deux
  sens (debout ou couché : un seul pouce suffit).

## Réseau
- La partie tourne sur l'hôte (`frame`) : la télé en TV Mode, le téléphone du chef en Online.
- Online : chaque téléphone dessine la carte autour de son personnage. Les **positions** voyagent par le flux (canal
  rapide, 20 / s en direct, 10 / s par le relais) ; les **cases qui changent** par messages sûrs (`sendTo`, numérotés) :
  un trou dans la numérotation = le téléphone redemande toute la carte.
