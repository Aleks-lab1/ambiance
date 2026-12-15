# Slither.io : règles validées (15 décembre 2026)

Jeu d'arène façon Slither.io à la sauce Ambiance : les serpents sont les personnages saucisses personnalisés de chaque joueur (`js/perso.js`), sur une énorme nappe de pique-nique.

## Réponses de l'utilisateur
| Question | Réponse |
|---|---|
| Nom | **Slither.io** |
| Où jouer | **TV Mode, Online sans télé et Local solo** (contre des bots sur un seul téléphone) |
| Corps de la saucisse | **Vraie saucisse qui s'allonge** : tube continu souple de sa couleur au contour noir épais (qui s'épaissit légèrement en grandissant), tête perso devant, deux petits pieds qui gigotent tout au bout de la queue |
| Orientation de la tête et habits | **Tête toujours à l'endroit** (léger penchant dans les virages, yeux qui regardent où on va), accessoires de tête lisibles (cheveux, chapeau, yeux, barbe, bouche, oreilles), sans les habits sur le tube |
| Ambiance visuelle & nourriture | **Thème bouffe / pique-nique décalé** : énorme nappe de pique-nique + gouttes de sauces (ketchup, moutarde, mayo), mini-frites, tomates cerises, fromage, olives |
| Déplacement & Boost | **Classique Slither.io** : avance en continu, direction 360°, maintenir **Boost** accélère en perdant un peu de longueur et en laissant des miettes mangeables derrière |
| Arène & bords | **Énorme nappe rectangulaire fixe (16:9) sans bord mortel** : on traverse d'un bord à l'autre comme dans Snake |
| Collisions | Propre corps sans danger ; tête contre le corps d'un autre = explosion en gros festin ; **tête-à-tête entre une grosse et une petite saucisse = la petite meurt** (même taille à ~5 % près = les deux meurent) |
| Taille & mode par défaut | Taille affichée en **cm / m** (départ 30 cm) ; **mode sans limite par défaut partout** (Local, Online, TV Mode), avec objectif de taille (1,5 m / 3 m / 5 m / 10 m) et limite de temps (2 à 10 min) réglables ; bouton « Terminer » pour le chef / joueur solo ; record personnel gardé en Local solo |
| Élimination | **Réapparition** après 3 s (courte invincibilité clignotante de 2,5 s) |
| Bots | **15 bots par défaut** partout (réglable : 0, 5, 10, 15, 20) ; **les bots peuvent gagner** (podium sans marquer de points de salon) |
| Commandes | **Téléphone** : paysage uniquement (`manette.js`, pouce gauche = joystick 360°, pouce droit = Boost) ; **Ordinateur** : souris (suit le curseur + clic pour booster) ou clavier (flèches / ZQSD + Espace) |

## Architecture technique
- `js/slither-core.js` : moteur sans DOM (nappe toroïdale `240 × 135`, physique à pas fixe 60 Hz, croissance, boost, nourriture, collisions, IA de 15+ bots, synchronisation par flux + delta nourriture `mondeDistant`).
- `js/slither-art.js` : rendu Canvas 2D de la nappe de pique-nique, des condiments, des corps-saucisses souples (avec gestion des traversées de bords) et des petits pieds qui gigotent, plus têtes `creerPerso` posées par-dessus sans couture.
- `js/online/slither.js` : module en ligne et TV Mode (`tele: true`, `minPlayers: 1`).
- `js/games/slither.js` : écran Local solo (réglages, record personnel, jeu local via le même module).
