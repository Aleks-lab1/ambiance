# Pages de test (hors appli)

Pages pour essayer un jeu **avant de le publier**, sans réseau, avec de faux joueurs. Elles ne sont pas dans
l'appli ni dans le service worker (`tests/` est exclu par `scripts/gen-sw.mjs`).

| Fichier | Rôle |
|---|---|
| `bonmot.html` + `bonmot-demo.js` | Le Bon Mot en ligne : ce téléphone est le chef (il fait tourner la logique de l'hôte de `js/online/bonmot.js`) et joue contre 0 à 4 faux joueurs (débutants, moyens, forts) qui écrivent **lettre par lettre**, font de fausses pistes, proposent parfois un mot qui n'existe pas, choisissent la lettre de départ des chaînes. Si la page est dans un cadre, la vue télé (`G.tv`) est envoyée au cadre parent par `postMessage`. |
| `tele.html` | L'écran télé de l'appli (`createTvUi` de `js/online/tv.js`) qui affiche la vue télé reçue du cadre parent. Seul le Bon Mot y est branché (`cat.onlineGame` de `js/online/catalogue.js`), pas tout le catalogue. |
| `local.html` | Le Bon Mot sur un seul téléphone (`start` de `js/games/bonmot.js`), lancé comme le fait `openScreen` d'`app.js`, sans le reste de l'appli. « Créer une partie » demande au cadre parent l'onglet en ligne. |
| `perso.html` | Personnage des joueurs (`js/perso.js`) : il saute quand on le touche, suit le doigt des yeux, choix de la couleur, et comparaison avec l'image d'origine (`scripts/perso/entier.webp`). |
| `pieces.html` | Toutes les pièces du personnage (`js/perso-pieces.js`) portées par un personnage, en entier et en petite tête ; boutons de couleur ; `?vivant=1` = animés, `#ciel` = couleur au départ. |
| `lanceur.html` | Page d'accueil du **lien de test privé** (artifact claude.ai) : onglets « En ligne + télé » (téléphone + télé côte à côte, il relaie la vue télé du téléphone vers `tele.html`) et « Sur un seul téléphone » (`local.html`). |

La police Fredoka vient de Google Fonts dans ces pages (le dossier `fonts/` n'est pas publié dans le lien).

## Ouvrir en local

Servir le dépôt (par exemple `python3 -m http.server` à la racine) puis ouvrir `http://localhost:8000/tests/demo/bonmot.html`
(ou `local.html`, ou `lanceur.html` copié à la racine sous un autre nom).

## Construire le lien de test (artifact)

Seuls les fichiers dont le Bon Mot a besoin (chemins relatifs identiques à ceux du dépôt), pour pouvoir tous les relire
avant de publier :
- `index.html` = `tests/demo/lanceur.html` ;
- `tests/demo/bonmot.html`, `bonmot-demo.js`, `tele.html`, `local.html` ;
- `css/style.css` ;
- les modules importés par ces pages (fermeture des `import` statiques) + `js/data/mots.js` et `js/data/bonmot-themes.js`
  (chargés à la demande) : `ui.js`, `icons.js`, `icons-data.js`, `store.js`, `themes.js`, `games/index.js`, `sfx.js`,
  `common.js`, `podium.js`, `players.js`, `bonmot-core.js`, `games/bonmot.js`, `online/bonmot.js`, `online/kit.js`,
  `online/tv.js`, `online/catalogue.js` (24 fichiers, 2,4 Mo).

Dans un artifact, le service worker et WebRTC sont bloqués : le jeu en ligne avec de vrais téléphones n'y marche pas
(d'où les faux joueurs), mais `localStorage` et les modules ES marchent.
