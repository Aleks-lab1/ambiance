# Pétaradeau : analyse du parcours (étape niveaux, partie 1)

Analyse de la vidéo du parcours complet envoyée par l'utilisateur, **sans code**. Rien n'est inventé : ce qui n'est pas
sûr est marqué **[?]**, ce qu'on ne peut pas savoir est dans la partie 4, les questions dans la partie 5.

## 0. La source et comment je l'ai lue

- **Deux fichiers** (la vidéo coupée en deux par l'utilisateur) : partie 1 = 83,4 s, partie 2 = 83,3 s. 1280 × 720,
  15 images/s, sans son. **Non copiés dans le projet**, non publiés.
- C'est l'enregistrement d'une vidéo YouTube « 2:43 Any% WORLD RECORD #1 with 4 Players » : **le record du parcours
  de la DÉMO du jeu, à 4 joueurs**. Écran de fin : « YOU COMPLETED THE DEMO! », « Deaths: 0 · Time: 00:02:43.71 ».
  - Conséquences : les joueurs vont aussi vite que possible (pet presque continu) et ont pu **couper des virages** ;
    **aucune mort** pendant la course, donc **on ne voit jamais ce qui arrive quand on touche un obstacle**.
  - Les **6 premières secondes** de la partie 1 sont couvertes par les commandes du lecteur YouTube (le haut de l'écran
    du jeu, barre et chrono, n'est lisible qu'à partir de P1 8 s).
- Images extraites avec ffmpeg dans un dossier temporaire hors du projet : **une image par seconde** (166 images), plus des
  **extraits à 4 et 15 images/s** sur les obstacles qui bougent.
- **Notation des temps** : « jeu 20 s » = chrono du jeu lu à l'écran ; « P1 21 » = partie 1, 21e seconde de la vidéo.
  Correspondance mesurée sur le chrono : **jeu ≈ P1 − 0,7 s** et **jeu ≈ P2 + 83 s**.
- **Unité de largeur** : le **radeau** (son diamètre). « 2 radeaux » = le chenal est deux fois plus large que le radeau.
  Chez nous, le radeau fait 3 m (`radeau.rayon` = 1,5 m) : 2 radeaux = 6 m.
- **Gauche / droite** : vu par la caméra, qui est derrière le radeau (donc à gauche / à droite du sens de la course).

## 1. Vue d'ensemble

- **Durée** : 2 min 43,71 s du départ à l'arrivée (record mondial, 4 joueurs). Un groupe normal mettra plus.
- **Trois paysages qui se suivent** :
  1. **Canyon** (jeu 0 à 63 s) : chenal bordé de gros bambous verts sur une bande orange, sol orange, plateaux de roche
     rouge saumon en couches (c'est le décor déjà fait, SPEC.md §23).
  2. **Dans le ciel** (jeu 64 à 147 s) : chenaux surélevés bordés d'un **rebord turquoise bas** (plus de bambou), entre
     de hauts **piliers de roche** rouge saumon, avec le vide et la brume autour.
  3. **Retour au canyon** (jeu 149 s à l'arrivée) : chenal large, bambous verts, comme au début.
- **Barre de progression** (mesurée sur les images) : **7 traits** à **13,5 / 23,8 / 40,4 / 50,3 / 58,4 / 65,1 /
  83,2 %** de sa longueur, drapeau à damier au bout. Ce ne sont **pas** les valeurs de SPEC.md §26 (12,6 / 23,1 / 36,2 /
  48,8 / 60,6 / 71,3 / 83,0 %), relevées sur une autre vidéo où le chrono dépasse 24 min : celle-là montrait sans doute
  **le jeu complet**, celle-ci **la démo** (voir question 1).
- **Les 7 points de passage** : le marqueur vert passe sur chaque trait à ces moments-là.

| Point | Trait | Passage (jeu) | Vidéo | Ce qu'on voit au passage |
|---|---|---|---|---|
| 1 | 13,5 % | ≈ 20 s | P1 21 | portique « CHECK POINT » + flèches orange sur l'eau |
| 2 | 23,8 % | ≈ 36 s | P1 37 | portique « CHECK POINT » (fleurs roses au pied des poteaux) + flèches |
| 3 | 40,4 % | ≈ 55 s | P1 55-56 | portique « CHECK POINT » + flèches |
| 4 | 50,3 % | ≈ 82 s | P1 82 / P2 0 | **pas de portique visible** ; flèches au virage. Un portique « CHECK POINT » est vu **de loin, en hauteur**, à P1 61-64 [?] |
| 5 | 58,4 % | ≈ 103 s | P2 20 | **pas de portique visible** ; flèches |
| 6 | 65,1 % | ≈ 128 s | P2 45 | **pas de portique visible** ; flèches entre deux falaises de rochers gris |
| 7 | 83,2 % | ≈ 148 s | P2 65 | portique « CHECK POINT » (lettres vues à P2 60-61) + flèches entre deux rochers |
| Arrivée | 100 % | 163,7 s | P2 80 | portique « FINISH » |

- **Flèches orange sur l'eau** (deux chevrons orange bordés de blanc, posés à plat, pointe vers l'avant) : il y en a
  **à chaque point de passage** et une juste après le départ (P1 3). Elles montrent la direction. On ne sait pas si
  elles font autre chose (question 7).
- **Vitesse d'avancée sur la barre** (part de la barre par seconde) : 0,7 %/s (sections 1-2), 0,9 %/s (toboggan, section
  3), **0,3 à 0,4 %/s** (sections 4 à 6 : lagune, toboggan du ciel, glissières, bassins), 0,9 à 1,1 %/s (sections 7-8).
  Si la barre suit le chemin, les sections 4 à 6 sont lentes ; si elle mesure autre chose (distance en ligne droite
  jusqu'à l'arrivée), c'est qu'elles serpentent sur le côté. On ne peut pas trancher (partie 4).

## 2. Les sections, dans l'ordre

Pour chaque section : minutage, longueur (part de la barre et durée du record), largeur, virages, pentes et courant,
obstacles, décor et points de passage.

### Section 1 : du départ au point 1 (jeu 0 → 20 s, P1 0 → 21 ; barre 0 → 13,5 %, 20 s)

**1a. Bassin de départ** (P1 0-2, jeu −1 → 1)
- Large : **≈ 4 radeaux**. Eau calme, pas de courant visible.
- Le radeau part **à l'arrêt, avant le portique START** (panneau « START », poteaux de bambou, vu au bout du bassin).
- **Poteaux de bambou verts plantés dans l'eau** (3 à droite, 2 ou 3 à gauche) : décor ou obstacles fixes [?].
- Le chrono démarre au premier pet (déjà fait chez nous).

**1b. Couloir à piques** (P1 3-8, jeu 2 → 7)
- **≈ 2,5 à 3 radeaux**. Pas de pente ni de courant visibles.
- Flèches orange juste après le départ (P1 3).
- **Rouleaux violets à piques blanches** le long des deux berges (par endroits d'un seul côté).
- Virages : **à gauche ≈ 90°** (P1 5), puis **à droite** (P1 6) : un S. Puis ligne droite (P1 7-8).
- Au bout de la ligne droite : **deux poteaux sombres hérissés de piques**, un de chaque côté, comme une porte (P1 8).

**1c. Canyon sinueux** (P1 9-20, jeu 8 → 19)
- **≈ 2,5 à 3 radeaux**. Pas de courant visible.
- Virages : **à droite ≈ 90°** autour d'un rocher gris posé dans l'angle (P1 9-10) ; ligne droite (P1 11-12) ; **à droite
  puis à gauche** (S, P1 13-16) ; **long virage à gauche ≈ 180°** (P1 17-20), piques sur la berge extérieure ; il
  débouche sur la ligne droite du point 1.
- Obstacles :
  - **Rondin violet à piques au bout d'un long bras orange** qui descend du ciel (P1 10-12) : le rondin est au ras de l'eau
    et **balance à travers le chenal** (pendule) ; on le voit passer d'un bord au milieu en moins d'une seconde.
  - **Bouées rouges à piques** (P1 12-16) : dômes rouges hérissés de piques blanches, anneau vert à la base, posés sur
    l'eau, petits et moyens, au milieu ou près des bords. Immobiles sur les images [?].
  - **Borne orange** (cylindre orange, chapeau gris) dans l'eau, près d'une berge (P1 18-19).
  - **Rochers gris** dans les angles et dans l'eau.
- **Point 1** (P1 21, jeu 20) : portique « CHECK POINT » (deux poteaux jaune-orange, panneau bleu à lettres jaunes),
  flèches orange, chenal **≈ 2 radeaux**, rouleaux à piques sur les deux berges.

### Section 2 : du point 1 au point 2 (jeu 20 → 36 s, P1 21 → 37 ; barre 13,5 → 23,8 %, 16 s)

**2a. Pilon** (P1 22-24, jeu 21 → 23)
- Ligne droite, **≈ 2 radeaux**, rouleaux à piques sur les deux berges.
- **Pilon à piques** : un gros disque sombre bordé de dents blanches, au bout d'un piston, sous une poutre orange portée
  par deux poteaux inclinés (socles turquoise) plantés sur les berges. **Il descend et remonte** (vu de près plus loin,
  P2 15-18). Quand il est en haut, on voit **son ombre ronde** sur l'eau (le radeau passe dedans à P1 23).

**2b. S serrés** (P1 25-28, jeu 24 → 27)
- **≈ 1,5 à 2 radeaux**. Virages serrés gauche-droite-gauche (≈ 60 à 90° chacun), piques sur les berges extérieures.

**2c. Barres croisées** (P1 29-31, jeu 28 → 30)
- **Deux barres roses à piques qui se croisent en X au-dessus du chenal**, à l'entrée d'une ligne droite (≈ 2 radeaux).
  Elles bougent (l'angle entre elles change d'une image à l'autre), mais je ne vois pas comment : ciseaux, barrières
  qui montent et descendent, ou croix qui tourne [?].
  **Vu de près ensuite (SPEC.md §31)** : ce sont deux portes en « Λ » (deux barres partant d'un moyeu vert foncé), l'une
  derrière l'autre ; de loin elles forment un X. Construites comme des portes qui basculent de côté (PROVISOIRE).

**2d. S et petit bassin** (P1 32-37, jeu 31 → 36)
- S serrés (≈ 1,5 à 2 radeaux), puis un **petit bassin plus large (≈ 3 radeaux)** avec rochers gris.
- **Point 2** (P1 37) : portique « CHECK POINT », fleurs roses au pied des poteaux, flèches orange.

### Section 3 : du point 2 au point 3 (jeu 36 → 55 s, P1 37 → 56 ; barre 23,8 → 40,4 %, 19 s)

**3a. Entrée du toboggan** (P1 38-39, jeu 37 → 38)
- **Virage à droite** avec un rocher gris, puis le chenal **plonge** : vu d'en haut, on voit la descente devant.

**3b. Toboggan droit** (P1 39-46, jeu 38 → 45)
- **Longue ligne droite en descente**, **≈ 2,5 radeaux**, **rouleaux à piques sur les deux bords sur toute la longueur**.
- **Courant fort** : longues traînées blanches sur l'eau. C'est la partie où le record avance le plus vite (0,9 %/s).
- Fin : petit S (gauche-droite) qui débouche sur un grand bassin (P1 45-46).

**3c. Grand bassin** (P1 47-55, jeu 46 → 54)
- **Large, ≈ 4 à 5 radeaux**, presque droit. Traînées blanches au début (courant qui sort du toboggan).
- Obstacles :
  - **Croix flottantes** (P1 47-51) : **4 bras roses à piques** autour d'un moyeu turquoise et orange, **à plat au ras de
    l'eau, qui tournent**. Au moins 3 ou 4, réparties dans le bassin.
  - **Rondins roses à piques** isolés sur l'eau, près des bords [?] (fixes ou qui dérivent).
  - **Bornes orange** (cylindre, chapeau gris) près des berges, **rochers gris** sur les bords et dans l'eau.
  - **Bouées rouges à piques** (P1 52-55), **petites et grandes** (les grandes font presque la taille du radeau), éparpillées
    sur toute la largeur.
- **Point 3** (P1 55-56) : portique « CHECK POINT » au bout du bassin, flèches orange.
- **Vu de plus près ensuite (SPEC.md §32)** : le toboggan fait ≈ 1,8 diamètre de radeau entre les pointes des piques
  (P1 42), les joueurs s'y rangent devant / derrière ; le petit S du bas n'a **pas** de rouleaux (P1 46-47). Construite
  avec la règle de l'utilisateur : courant et pente seulement sur le toboggan, bassin calme (PROVISOIRE).

### Section 4 : du point 3 au point 4 (jeu 55 → 82 s, P1 56 → P2 0 ; barre 40,4 → 50,3 %, 27 s)

**4a. Lagune aux îlots** (P1 56-60, jeu 55 → 59)
- Eau large parsemée d'**îlots de sable orange bordés de turquoise** ; passages de **≈ 1,5 à 3 radeaux** entre eux. Rouleaux
  à piques sur les berges.
- **Plaques grises à clous blancs** (P1 56-59) : grands panneaux sombres couverts de gros clous blancs, montés sur un
  poteau près de l'eau. Ils changent d'orientation d'une image à l'autre : **ils tournent comme des portes** ou
  glissent [?].

**4b. Grande étendue d'eau** (P1 60-64, jeu 59 → 63)
- **Très large (≥ 5 radeaux)**, calme, qui se resserre vers le toboggan du ciel.
- Au loin, **en hauteur** : un portique « CHECK POINT », un **moulin à 4 bras roses à piques** (debout, sur une
  plateforme) et le début des chenaux turquoise du ciel.

**4c. Toboggan du ciel** (P1 65-82, jeu 64 → 81)
- **Très étroit : ≈ 1,5 radeau**. Rebord turquoise bas, pas de bambou, **vide et piliers de roche autour** (on peut
  sûrement tomber : question 3).
- Presque droit, légères courbes. **Courant** : traînées blanches tout du long.
- **Demi-anneaux à piques** : de grands arcs bordeaux hérissés de piques blanches, **autour du chenal** ; d'une image à
  l'autre ils passent d'un côté à l'autre et au-dessus : **ils tournent autour du chenal** comme une roue [?]. Au moins
  **4** sur ce toboggan (P1 66-70, 71-74, 75-77, 78-81).
- Sur la barre, le record n'avance que de 46 à 50 % en 18 s ici (partie 1, « vitesse d'avancée »).
- **Point 4** (≈ P1 82 / P2 0, jeu 82) : **virage à gauche ≈ 90°** avec flèches orange ; pas de portique au passage [?].

### Section 5 : du point 4 au point 5 (jeu 82 → 103 s, P2 0 → 20 ; barre 50,3 → 58,4 %, 21 s)

**5a. Glissières en hauteur** (P2 0-12, jeu 83 → 95)
- **≈ 1,5 radeau**, rebord turquoise, en hauteur au-dessus du vide, **en descente** (on voit les virages en contrebas).
- Virages : **à gauche ≈ 90°** (P2 0), S (P2 1-4), **long virage à gauche** (P2 7-10), puis **à droite** (P2 11-12).
- **Rondins roses à piques suspendus** au-dessus du chenal, **à hauteur des hippos** (P2 1-12), en travers ; ils bougent
  un peu (balancent) [?]. À P2 2-3, un rondin rose à piques **presque vertical** près du bord (pendule vu de côté ?) [?].

**5b. Zigzag, pilon et maillets** (P2 13-19, jeu 96 → 102)
- **≈ 1,5 radeau**. **Virages à angle droit** en zigzag (droite, gauche).
- **Pilon à piques** (P2 15 et P2 18) dans un angle : disque brun foncé à dents blanches, piston sombre, poutre orange
  sur deux poteaux à socles turquoise. On le voit **descendre jusqu'au ras de l'eau** puis remonter.
- **Maillets** (P2 16-18) : long manche orange, tête en cylindre turquoise à face orange, accrochés en haut ; **ils
  balancent à travers le chenal** (pendules).
  **Corrigé au SPEC.md §39** : à 4 images/s, ce sont les **poteaux des pilons** (pied turquoise à faces orange au bord
  de l'eau, un de chaque côté, immobiles) ; rien ne balance à travers le chenal. À vérifier par l'utilisateur.
- **Point 5** (P2 19-20, jeu 102-103) : flèches orange, pas de portique visible.

### Section 6 : du point 5 au point 6 (jeu 103 → 128 s, P2 20 → 45 ; barre 58,4 → 65,1 %, 25 s)

- **Bassins ronds** (≈ 3 à 3,5 radeaux de diamètre) reliés par des **chenaux étroits (≈ 1,5 radeau) qui serpentent**
  (S à P2 30-34), en hauteur, rebord turquoise.
- **Croix tournante au centre de chaque bassin** : 4 bras roses à piques (piques des deux côtés, bout orange), moyeu
  turquoise à dessus orange, **au ras de l'eau**. Mesurée à 15 images/s (P2 25) : elle tourne **lentement, ≈ 20°/s,
  soit un tour en ≈ 15 à 20 s** [?] (la caméra bouge aussi). Le radeau la contourne par un côté.
- Au moins **2 bassins** (P2 21-29 et P2 34-41) [?] (un 3e possible à P2 39-41).
- **Poteau rose à piques** dressé dans un chenal (P2 31) [?]. **Correction (SPEC.md §40)** : c'est un bras de la croix
  du bassin 1 vu de près ; **2 bassins** seulement ; les croix tournent dans le sens des aiguilles d'une montre vu du
  dessus et le radeau fait le tour par la gauche, dans le creux entre deux bras.
- Sortie : passage entre **deux falaises de rochers gris** (≈ 2 radeaux, P2 44-45), flèches orange = **point 6**
  (pas de portique visible).

### Section 7 : du point 6 au point 7 (jeu 128 → 148 s, P2 45 → 65 ; barre 65,1 → 83,2 %, 20 s)

- **Grand toboggan rapide** : **≈ 4 radeaux**, en descente, **courant très fort** (longues traînées blanches partout).
  Grandes courbes : **à droite** (P2 47-50), **à gauche** (P2 51-55), **à droite** (P2 56-60). Rebord turquoise, plateaux
  de roche avec arbres et rochers sur les côtés.
- Obstacles :
  - **Rondins roses à piques** près des bords (P2 47-49).
  - **Grand marteau** (P2 49-51) : grosse tête noire avec une **croix rouge** sur la face, long manche terminé par un bout
    turquoise ; il **balaie le chenal depuis la gauche**.
  - **Grosses bouées rouges à piques** le long du toboggan (P2 52-60).
  - **Barre à piques en balançoire** (P2 60-63) : barre rose à piques en travers du chenal, tenue à chaque bout par un
    **long bras orange** accroché en haut des berges ; elle **descend vers l'eau et remonte** devant le radeau.
- **Point 7** (P2 64-65) : resserrement entre **deux rochers gris** (≈ 2 radeaux), flèches orange, portique « CHECK POINT »
  (lettres vues derrière la balançoire à P2 60-61).
- **Relevé de près (SPEC.md §41)** : le marteau **ne bouge pas** pendant les 2,4 s où on le voit (P2 49,6-52,4 : tête
  juste au-delà du bord gauche, face à croix vers l'amont, face arrière à piques), « balaie le chenal » ci-dessus n'est
  donc pas vu [?] ; rondins et 3 bouées (droite, gauche, droite) fixes ; la balançoire est le même objet que le pendule
  (P1 10-13) ; le radeau l'attend ≈ 2,5 s (P2 61-63,5 : barre arrêtée à 81,0 %) ; point 7 atteint à P2 65,5 (83,2 %).

### Section 8 : du point 7 à l'arrivée (jeu 148 → 163,7 s, P2 65 → 80 ; barre 83,2 → 100 %, 16 s)

**8a. Canyon large à bambous** (P2 66-72, jeu 149 → 155)
- **≈ 4 radeaux**, retour des **bambous verts**, presque droit. Flèches orange (P2 66).
- **Croix flottantes** à 4 bras (au moins 3), qui tournent au ras de l'eau.
- **Balayeurs** (P2 70-72) : rondins roses à piques sur un pivot au bord du chenal, **qui tournent à plat** [?] (peut-être
  la même croix, vue en partie). **Relevé au SPEC.md §42** : c'est la 2e croix, vue de près ; il y a **2 croix** (pas 3),
  qui tournent dans le sens des aiguilles d'une montre vu du dessus.
- **Rondins roses à piques** sur l'eau, près des bords (P2 71-73). **Relevé au SPEC.md §42** : deux rondins **courbés**
  posés de part et d'autre du milieu, en « ( ) » : une **porte** d'≈ 1,5 radeau ; fixes.

**8b. Resserrement et chute** (P2 73-76, jeu 156 → 159)
- Le chenal se resserre (**≈ 2 radeaux**) et **plonge** : à P2 75-76, l'ombre du radeau est séparée du radeau, **il vole**
  un instant (chute ou saut).

**8c. Derniers obstacles** (P2 76-78, jeu 159 → 161)
- **Marteau à piques sombre** à gauche (disque noir à piques blanches, collier magenta, bras orange) et **marteau gris** à
  droite, qui balancent [?]. **Relevé au SPEC.md §42** : aucun mouvement sûr vu de près (P2 75,7-77,4) : construits
  **fixes**, au-delà de la berge (le manche du gris penche vers l'extérieur) ; à vérifier (de loin, P2 73,7-74,7, le sombre
  semblait plus au milieu).
- **Barre à piques en balançoire** en travers du chenal (comme en section 7), très près du radeau à P2 78.

**8d. Arrivée** (P2 79-80, jeu 162 → 163,7)
- Chenal **≈ 2,5 radeaux**. Juste avant, le radeau **cogne la berge et penche fort** (P2 79).
- **Portique « FINISH »** : poteaux de bambou avec cordes, panneau bleu à grosses lettres jaunes, plantes au pied.
- Écran de fin de la démo (P2 81-82) : logo, « YOU COMPLETED THE DEMO! », boutons « MAIN MENU » / « EXIT GAME » /
  « WISHLIST ON STEAM », « Deaths: 0 · Time: 00:02:43.71 ». (Chez nous : notre écran d'arrivée, déjà fait ; il montre
  aussi le nombre de morts depuis le SPEC.md §42. Portique « ARRIVÉE », notre texte, à la place de « FINISH ».)

## 3. Les types d'obstacles

| # | Obstacle | Où | Ce qu'il fait (vu) |
|---|---|---|---|
| 1 | **Rouleaux violets à piques** le long des berges | partout dans le canyon et le toboggan droit | fixes sur les images (tournent-ils sur eux-mêmes ? [?]) |
| 2 | **Poteaux sombres à piques**, par deux | P1 8 | fixes |
| 3 | **Rondin violet à piques au bout d'un long bras** | P1 10-12 | pendule qui balaie le chenal au ras de l'eau |
| 4 | **Bouées rouges à piques** (petites, moyennes, grandes) | P1 12-16, P1 52-55, P2 52-60 | posées sur l'eau, immobiles sur les images [?] |
| 5 | **Bornes orange** à chapeau gris | P1 18-19, P1 47-51 | fixes |
| 6 | **Rochers gris** (seuls ou en falaises qui resserrent le chenal) | partout | fixes |
| 7 | **Pilon à piques** (disque à dents sur un piston, sous une poutre) | P1 22-24, P2 15-18 | descend jusqu'à l'eau et remonte ; ombre ronde sur l'eau |
| 8 | **Barres croisées roses à piques** au-dessus du chenal | P1 29-31 | bougent, mouvement pas compris [?] |
| 9 | **Croix à 4 bras roses à piques** au ras de l'eau | P1 47-51, P2 21-41 (bassins), P2 66-71 | tournent lentement à plat (≈ 20°/s mesuré une fois [?]) |
| 10 | **Balayeur** (rondin à piques sur un pivot au bord) | P2 70-72 | tourne à plat [?] (peut-être le n° 9 vu en partie) |
| 11 | **Rondins roses à piques sur l'eau** | P1 48-49, P2 47-49, P2 71-73 | fixes ou qui dérivent [?] |
| 12 | **Rondins roses à piques suspendus** à hauteur des hippos | P2 1-12 | balancent un peu [?] |
| 13 | **Plaques grises à clous blancs** sur un poteau | P1 56-59 | tournent comme des portes ou glissent [?] |
| 14 | **Demi-anneaux bordeaux à piques** autour du chenal | P1 66-81 | tournent autour du chenal [?] |
| 15 | **Maillets** (manche orange, tête turquoise et orange) | P2 16-18 | pendules qui balaient le chenal |
| 16 | **Grand marteau à croix rouge** | P2 49-51 | balaie le chenal depuis le bord |
| 17 | **Barre à piques en balançoire** (deux longs bras orange) | P2 60-63, P2 77-78 | descend vers l'eau et remonte, en travers du chenal |
| 18 | **Marteaux à piques sombres / gris** sur bras orange | P2 76-77 | balancent [?] |
| 19 | **Vide** au bord des chenaux du ciel | P1 65 à P2 45 | (chute possible ? [?]) |

Éléments **qui ne sont pas des obstacles** : flèches orange sur l'eau (points de passage), portiques START / CHECK POINT /
FINISH, poteaux de bambou dans l'eau du départ [?].

Différence avec SPEC.md §23 : les obstacles notés là-bas au début du jeu (« mur à piques, pont-marteau, caisse marquée d'un
X, arcs de boules à piques ») **n'apparaissent pas dans cette vidéo** : ils viennent de l'autre vidéo (jeu complet ?).

Affichage vu pendant la course (pour mémoire, rien à ajouter sans ton accord) : en bas à gauche **« LEAVE »** et
**« SUICIDE »** (avec une touche devant, probablement R) ; en haut à droite le compteur à flèche en cercle (**« 0 »**,
sans doute le nombre de morts : l'écran de fin dit « Deaths: 0 ») ; en haut à gauche la tête + barre grise (déjà ignorés,
SPEC.md §26).

## 4. Ce que la vidéo ne permet pas de savoir

- **Les dimensions réelles** : largeur du chenal, taille des obstacles, longueur du parcours en mètres. Je n'ai que des
  rapports à la taille du radeau, estimés à l'œil (± 0,5 radeau) et la part de la barre de chaque section.
- **Ce que mesure la barre** : le chemin parcouru, ou la distance en ligne droite jusqu'à l'arrivée ? (Les sections 4 à 6
  avancent 2 à 3 fois moins vite que les autres.)
- **La vitesse du courant** et celle du radeau (aucune échelle ; les joueurs pètent presque sans arrêt).
- **Les pentes** : angle des toboggans, hauteur de la chute de P2 75-76. Je vois qu'ils descendent, pas de combien.
- **La vitesse et le rythme exacts des obstacles qui bougent** : la caméra bouge en même temps, 15 images/s seulement,
  et une croix à 4 bras identiques peut sembler immobile si elle tourne d'un quart de tour entre deux images.
- **Le mouvement** des barres croisées (n° 8), des plaques à clous (n° 13), des demi-anneaux (n° 14), des rondins
  suspendus (n° 12), des marteaux de la fin (n° 18).
- **Ce qui arrive quand on touche un obstacle ou des piques** (aucune mort dans ce record) : le radeau rebondit ? crève ?
  un hippo tombe ? on meurt ? On ne voit pas non plus **où on revient** après une mort.
- **Si on peut tomber** des chenaux du ciel, et ce qui se passe alors.
- **Si les obstacles sont réglés ensemble** (rythme commun) ou chacun le sien, et où ils en sont au départ.
- Ce qui est **hors de la caméra** (côtés, arrière, raccourcis éventuels : record « Any% »).
- **Le début** (P1 0-7) : le haut de l'écran est caché par le lecteur YouTube.
- **Le parcours du jeu complet** : cette vidéo est la démo ; le jeu complet est peut-être plus long et différent.

## 5. Questions pour l'utilisateur

1. **Quel parcours ?** On construit **ce parcours de la démo** (7 points de passage, 2 min 43 en record) en entier, avec
   **ses** traits sur la barre (13,5 / 23,8 / 40,4 / 50,3 / 58,4 / 65,1 / 83,2 %) à la place de ceux de SPEC.md §26 ?
2. **Toucher un obstacle ou des piques** : que se passe-t-il ? (rebond, radeau qui crève, hippo éjecté, mort et retour
   au dernier point de passage…)
3. **Tomber** d'un chenal du ciel (ou sortir du chenal) : mort et retour au dernier point de passage ?
4. **« SUICIDE », « LEAVE » et le compteur de morts** : on les ajoute ? (Tu m'avais dit d'ignorer le compteur à flèche en
   cercle quand on parlait de l'interface.)
5. **Le courant** : dans les toboggans, le radeau avance-t-il tout seul ? Et dans les parties calmes (bassins, canyon),
   y a-t-il un courant faible ou rien ?
6. **Points 4, 5 et 6** : aucun portique « CHECK POINT » n'est visible quand le radeau passe (seulement les flèches). On
   met un portique à chaque point, ou seulement les flèches là où la vidéo n'en montre pas ?
7. **Les flèches orange** sur l'eau : simple décor, ou elles poussent le radeau ?
8. **Les mouvements que je n'ai pas compris** (partie 3) : barres croisées (P1 29-31), plaques à clous (P1 56-59),
   demi-anneaux (P1 66-81), rondins suspendus (P2 1-12), marteaux de la fin (P2 76-77). Tu sais comment ils bougent ?
9. **Bouées rouges, rondins sur l'eau, croix flottantes** : fixés sur place, ou ils dérivent avec l'eau ?
10. **Poteaux de bambou dans l'eau au départ** : obstacles ou décor ?
11. **Longueur** : on ne peut pas mesurer le parcours en mètres. Je propose de choisir la longueur de chaque section pour
    qu'un groupe qui pète bien mette à peu près le temps du record (section 1 ≈ 20 s, etc.), avec les largeurs en
    radeaux relevées ici. D'accord, ou tu préfères un autre repère (durée totale visée) ?

## 6. Ordre de construction proposé (section par section, depuis le début)

Chaque étape : construire, tester dans le navigateur (passage des points, collisions, image/s sur vieille télé),
comparer des captures avec la vidéo, publier. Tous les chiffres non donnés = **PROVISOIRE** dans `config.js`.

1. **Le chenal et les règles de base** (après tes réponses 1, 2, 3, 5, 11) : forme du chenal décrite par une ligne et des
   largeurs (pour enchaîner des virages, des pentes, des bassins), berges de collision qui remplacent le bassin d'essai,
   départ arrêté avant le portique START, flèches orange, points de passage placés sur le chemin, barre de progression
   avec les vrais traits, retour au dernier point si la réponse 2/3 le demande. **Section 1a-1b** : bassin de départ et
   couloir à piques (rouleaux violets fixes, poteaux sombres à piques).
2. **Section 1c** : virages du canyon, rochers, bornes, bouées rouges, rondin au bout d'un bras (premier obstacle qui
   bouge : le pendule) → point 1.
3. **Section 2** : pilon (deuxième mouvement : monte et descend), S serrés, barres croisées → point 2.
4. **Section 3** : toboggan en descente avec courant, grand bassin avec croix flottantes (troisième mouvement : tourne),
   bouées → point 3.
5. **Section 4** : lagune aux îlots et plaques à clous, grande étendue, **passage au décor du ciel** (piliers, vide,
   rebords turquoise), toboggan étroit et demi-anneaux → point 4.
6. **Section 5** : glissières en hauteur, rondins suspendus, zigzag à angles droits, pilon, maillets → point 5.
7. **Section 6** : bassins ronds et croix tournantes, chenaux qui serpentent, falaises de rochers → point 6.
8. **Section 7** : grand toboggan rapide, grand marteau, grosses bouées, balançoire → point 7.
9. **Section 8** : retour au canyon à bambous, croix et balayeurs, chute, marteaux et balançoire, portique FINISH, arrivée.

Les obstacles qui bougent se réduisent à **quelques mouvements** (pendule, monte-et-descend, rotation à plat, rotation
autour du chenal) : chacun sera fait une fois, à sa première apparition, puis réutilisé dans les sections suivantes.
