# Slither.io : règles validées (15 décembre 2026)

Jeu d'arène façon Slither.io à la sauce Ambiance : les serpents sont les personnages saucisses personnalisés de chaque joueur (`js/perso.js`), sur une énorme nappe de pique-nique.

## Réponses de l'utilisateur
| Question | Réponse |
|---|---|
| Nom | **Slither.io** |
| Où jouer | **TV Mode, Online sans télé et Local solo** (contre des bots sur un seul téléphone) |
| Corps de la saucisse | **Vraie saucisse qui s'allonge** : tube continu souple de sa couleur au contour noir épais (qui s'épaissit légèrement en grandissant), tête perso devant, deux petits pieds qui gigotent tout au bout de la queue |
| Orientation de la tête et habits | **Tête toujours à l'endroit** (léger penchant dans les virages, yeux qui regardent où on va), accessoires de tête lisibles (cheveux, chapeau, yeux, barbe, bouche, oreilles), sans les habits sur le tube |
| Ambiance visuelle & nourriture | **Thème bouffe / pique-nique décalé** : énorme nappe de pique-nique + gouttes de sauces (ketchup, moutarde, mayo), mini-frites, tomates cerises, fromage, olives + **gourmandises dorées fuyardes** très nutritives à chasser au boost ; festins (35 s) et miettes de boost (18 s) expirent avec le temps |
| Déplacement & Boost | **Classique Slither.io** : avance en continu, direction 360° ; les grosses saucisses braquent plus large (même vitesse linéaire) et s'allongent nettement pour encercler les petites ; **anti-domination** (17 déc. 2026, réponse : « tourne plus large », sans changer la vitesse) : au-delà de 5 m, une saucisse braque encore plus large, jusqu'à 1,4 fois moins vite à 10 m et plus (`GEANT` de `slither-core.js`, chiffres PROVISOIRES) ; pas de bonus de réapparition pour les petits (refusé : on revient toujours à 30 cm) ; corps souple (`cst`) qui coupe les virages par l'intérieur ; maintenir **Boost** accélère avec une onde lumineuse (boost nettement plus fort pour les petites saucisses que pour les géantes), une dépense proportionnelle à la taille et des miettes plus grosses |
| Arène & bords | **Énorme nappe rectangulaire fixe (16:9) sans bord mortel** : on traverse d'un bord à l'autre comme dans Snake |
| Collisions | Propre corps sans danger ; tête contre le corps d'un autre = explosion en gros festin ; **tête-à-tête** : une saucisse qui booste bat celle qui ne booste pas, sinon la **grosse saucisse élimine la petite** (même taille à ~5 % près = double explosion) |
| Taille & mode par défaut | Taille affichée en **cm / m** (départ 30 cm) ; **mode sans limite par défaut partout** (Local, Online, TV Mode), avec objectif de taille (1,5 m / 3 m / 5 m / 10 m) et limite de temps (2 à 10 min) réglables ; bouton « Terminer » pour le chef / joueur solo ; record personnel gardé en Local solo |
| Élimination | **Réapparition** après 3 s (courte invincibilité clignotante de 2,5 s). **Un joueur** revient (déc. 2026) loin de tous les corps, loin de la tête des grosses saucisses, près de condiments, cap de départ qui s'éloigne de la menace ou va vers la nourriture ; **les robots** reviennent au hasard comme avant |
| Bots | **15 bots par défaut** partout (réglable : 0, 5, 10, 15, 20) avec tailles de départ variées ; IA qui chasse les gourmandises fuyardes, coupe la route des rivaux (en visant là où sera leur tête) et encercle les plus petites ; **niveau des bots** (16 déc. 2026, demande : « bots plus difficiles ») : Normal (l'IA d'avant) / **Difficile (par défaut)** / Expert, réglable dans Options et dans les réglages du salon ; ils gardent de petites imperfections pour rester battables ; **les bots peuvent gagner** (podium sans marquer de points de salon) |
| Menu (16 déc. 2026) | **Menu à nous**, comme Diep.io en a un : partie de bots en fond, titre **en ketchup qui coule**, sa saucisse sur une assiette ; **partout** (Local et salon Online / TV Mode, à la place de la fiche du jeu) |
| Commandes | **Téléphone** : paysage uniquement (`manette.js`, pouce gauche = joystick 360°, pouce droit = Boost) ; **Ordinateur** : souris (suit le curseur + clic pour booster ; sensibilité douce / normale / vive dans Réglages ou Options) ou clavier (flèches / ZQSD + Espace) ; Échap = menu, F = plein écran, M = sons |

## Architecture technique
- `js/slither-core.js` : moteur sans DOM (nappe toroïdale `240 × 135`, physique à pas fixe 60 Hz, tirage souple du corps `cst` qui coupe les virages, rayon de braquage inversement lié à la grosseur, gourmandises fuyardes `w.proies`, boost plus rapide pour les petites avec dépense/miettes proportionnelles et festins périssables, collisions avec avantage boost en tête-à-tête, IA de chasse/interception/encerclement, synchronisation par flux + delta nourriture `mondeDistant`).
- `js/slither-art.js` : rendu Canvas 2D de la nappe de pique-nique (motif en cache), des condiments, des gourmandises dorées fuyardes, des corps-saucisses souples (avec onde lumineuse de boost et gestion des traversées de bords) et des petits pieds qui gigotent, plus têtes `creerPerso` posées par-dessus sans couture.
- `js/online/slither.js` : module en ligne et TV Mode (`tele: true`, `minPlayers: 1`).
- `js/slither-menu.js` : menu d'accueil (fond vivant, titre en ketchup, assiette), partagé par Local et le salon (`room.js`).
- `js/games/slither.js` : écran Local solo (menu, Options, record personnel, jeu local via le même module).
