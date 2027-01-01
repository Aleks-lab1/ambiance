# Ambiance : mémo pour Claude

## Le projet
**Ambiance** est une appli web installable (PWA) de jeux de soirée en français : 62 jeux, **tous jouables en
ligne** (chacun sur son téléphone) et aussi sur un seul téléphone. Elle est écrite en JavaScript simple (modules ES), **sans compilation ni dépendance
npm**. Il suffit d'ouvrir `index.html`. Elle est publiée sur **GitHub Pages depuis la branche `gh-pages`**, à l'adresse **https://ambiance.cheff.ch** (fichier `CNAME` à la racine,
DNS chez Infomaniak : enregistrement CNAME `ambiance` → `aleks-lab1.github.io`). Ne pas supprimer `CNAME`.
Le nom reste « Ambiance » : ne pas renommer l'appli.

## Vieux navigateurs (télés)
- L'utilisateur a **deux télés** : une **TCL 55T69C** (Google TV, navigateur récent mais lente à dessiner) et une **LG OLED55BX6LB (2020, webOS 5 = Chrome 68)**, celle dont parle cette section. Jusqu'au 25 décembre 2026 l'appli n'y démarrait pas
  (écran violet « Ambiance ») : `?.`, `??` et `||=` sont des erreurs de syntaxe pour elle.
- **Dans `js/`, ne jamais écrire `?.`, `??`, `||=`, `&&=`, `??=` ni champ de classe** (`unit/vieux-navigateur.test.mjs` le vérifie). Une
  bibliothèque ajoutée dans `vendor/` doit être convertie pour Chrome 68 (`peerjs.min.js` : `esbuild --target=chrome68 --minify`).
- **`js/vieux.js`** (script classique dans `index.html`, inactif sur un navigateur récent) : ajoute les fonctions manquantes
  (`replaceChildren`, `flat`, `fromEntries`, `{ signal }`, `finished`, `roundRect`…) et **réécrit les feuilles de style sur l'appareil**
  (`:is()`, `:has()` simple, `min()` / `max()` / `clamp()`, `aspect-ratio`, `translate`, espacement des boîtes flex). Le CSS s'écrit donc
  normalement, sauf **pas de `inset:`** (écrire `top` / `right` / `bottom` / `left`, aussi en JavaScript) et pas de `cq…`, `:has()`
  compliqué ni `color-mix` pour quelque chose d'indispensable à la télé.
- Vérifié seulement sur une imitation (Chrome récent privé de ces fonctions), jamais sur un vrai Chrome 68 ni sur la télé.
- **L'appli démarre sur la LG depuis le 26 décembre 2026** (confirmé par l'utilisateur, après l'ouverture de `/tele`). Si un écran d'attente reste affiché : le petit
  script en tête d'`index.html` retélécharge une fois les fichiers, puis écrit en grand le navigateur, la date de la page et l'erreur (demander une
  photo). Il est écrit en vieux JavaScript (`var`, pas de `=>`) : le garder ainsi.
- **`tele.html`** (`ambiance.cheff.ch/tele`, hors appli et hors service worker) : page de test des télés, fond vert. Elle compare chaque fichier reçu à son
  empreinte de `sw.js` (copies périmées), les retélécharge, démarre l'appli dans un cadre et écrit les erreurs ; compteur arrêté = page figée. La télé
  gardait une ancienne copie (fond uni au lieu du dégradé sur la photo).
- **Lenteur** (« tout lag énormément », 26 décembre 2026) : `vieux.js` relisait toute la page à chaque changement. Règles : ne regarder que ce qui a changé
  (`porteeClasses` : une classe ne compte que si une règle de mise en page en parle), ne pas entrer dans les SVG, **tout lire puis tout écrire**. Dans l'appli :
  pas de variable CSS changée à chaque image sur un grand élément (elle fait recalculer tout ce qu'il contient ; d'où `.nv-lu`), pas de lecture de taille dans
  une boucle d'images, `will-change` seulement sur ce qui se voit. En `html.lite` : salon à 30 images/s, pas de grande image sur les cartes, service worker après
  25 s ; il télécharge 4 fichiers à la fois (`parPeu`). Mesuré sur l'imitation, processeur ralenti 10 fois : pas sur la télé.

## Même version sur tous les téléphones (`js/maj.js`, `js/version.js`, 1er janvier 2027)
- L'utilisateur : « pour l'hôte ça marche bien mais les autres ont une autre map, ou carrément ils crashent, écran bloqué ». Cause (reproduite avec la vraie ancienne
  version) : un téléphone arrivé par le QR code démarrait avec **l'ancienne appli gardée par son service worker** et y restait toute la soirée ; un parcours
  inconnu devenait « Le canyon » et la prédiction plantait à chaque image. Les téléphones à jour n'avaient rien.
- **Au démarrage** (`index.html`, vieux JavaScript) : la page vient du réseau et porte sa version (`<meta name="ambiance-version">`) ; si la copie gardée est d'une autre
  version, elle est mise à jour AVANT de lancer `js/app.js` (≈ 1,5 s ici ; 20 s au plus, puis on démarre quand même ; un seul rechargement par version).
- **Dans un salon** : version dans `hello` et `welcome` (`v`). Différente = l'invité cherche la mise à jour et se recharge tout seul (au salon ; pendant une partie, au retour au
  salon, sauf `g.majAppli()`), et revient à sa place ; l'hôte, lui, reçoit seulement le bouton « Recharger » (`proposerMaj`).
- **Un jeu ne remplace jamais en silence ce qu'il ne connaît pas** : La course des radeaux compare l'empreinte du parcours (`sig`, `memeParcours`) ; différente = ni dessin ni
  prédiction, message et `g.majAppli()`. Faire pareil pour tout contenu que l'hôte désigne par un nom et que l'invité dessine lui-même.
- `gen-sw.mjs` écrit aussi la version dans `index.html` et `js/version.js` : **les enregistrer avec `sw.js`** (en cas de conflit de fusion : relancer le script).
- Test : `local/version.test.cjs` (`AVANT=<dossier d'une ancienne version>`). Pas vérifié sur de vrais téléphones.

## Le téléphone dessine le jeu, la télé montre la vidéo (`js/online/diffusion.js`, 26 décembre 2026)
- Demande de l'utilisateur : salon créé sur son téléphone, télé branchée avec le code, « 12 images par seconde » sur la LG à La course des radeaux alors
  que son téléphone ne saccade pas : « que ce soit l'hôte qui fasse tout tourner à la place de la télé ». Avant, la télé recevait les positions et dessinait
  elle-même. Maintenant le téléphone de l'hôte dessine **aussi** l'écran de la télé sur une toile cachée (`.toile-video`, mise en page de la télé, au plus
  1280 × 720, 30 images/s) et l'envoie en vidéo (WebRTC, VP8 d'abord) ; la télé pose la vidéo (`.tv-video`) sous ses textes et **ne dessine plus**.
- Pour La course des radeaux, Slither.io, Paper.io et Diep.io. **Seulement une télé branchée sur le salon d'un téléphone** : quand la télé crée le salon
  (TV Mode → « Lancer la télé »), c'est toujours elle qui fait tout. Télé reconnue (`TELE`) : demandée tout de suite ; autre écran : seulement sous
  40 images/s pendant 4 s (un ordinateur dessine plus net lui-même). Une seule télé à la fois.
- **Rien à perdre** : la télé dessine elle-même tant que la vidéo n'est pas là, et recommence si elle s'arrête (`creerRecepteur` : 3 essais, 15 s entre deux) ; vidéo lue
  trop lentement = 960 × 540, puis abandon ; téléphone sous 26 images/s = pareil (`creerEmetteur`). Chiffres `VIDEO` PROVISOIRES.
- Messages `{ t: 'ecran', k, id … }` par la connexion du salon (relais compris) ; la vidéo a sa propre liaison, **sans TURN** (trop de données) : même Wi-Fi en général.
  `nettoyerSdp` : Chrome 68 refuse toute la description à cause de `a=extmap-allow-mixed`.
- **Un jeu en temps réel l'a en donnant** `video(taille)` → `{ cv, image(room, s, dt), destroy? }` (dessine l'état de l'hôte) et, dans `tvMount`,
  `video: { boite, apres, enJeu(), montrer(oui) }`. `taille` = `{ w, h, dpr }`, peut changer. Une vidéo ne contient que la toile : personnages et prénoms posés en SVG par-dessus
  sont redessinés dedans par `js/aplat.js` (option `fixe` de `creerArene` et `creerCarte`).
- Diagnostic 📊 : « Le téléphone dessine le jeu et l'envoie en vidéo », ou pourquoi pas (`RAISONS`), et la liaison de la télé.
- **Vérifié entre deux onglets de Chrome récent, jamais sur la LG** : on ne sait pas si son navigateur accepte la vidéo WebRTC. Tests : `relay/video-tele`, `unit/diffusion`.
- **Photo du 1er janvier 2027** (11 images/s, « Vidéo du téléphone : demandée… », liaison directe) : la vidéo n'arrive pas sur sa télé, cause pas encore prouvée. Cette photo
  disait aussi « verrou actif » (Chrome 84 au moins) et 960 × 540 (×2) : **c'était sa TCL 55T69C** (Google TV), il l'a confirmé. Ne pas
  raisonner « Chrome 68 » pour elle ; il joue sur les deux télés : lui demander laquelle, ou lire la ligne « Télé : … » du diagnostic. Ce qui a été fait :
  - **2e façon d'envoyer : `images`** (JPEG un par un, `encodeur.js` = Worker du téléphone, `couper` / `recoller`) sur un canal **ajouté à la liaison PeerJS du salon**
    (`createDataChannel` négocié, non ordonné) : rien de nouveau à ouvrir. Vidéo d'abord, images dès qu'elle échoue, la télé retient ce qui a marché 7 jours
    (`ambiance:image-tele`). 540 lignes, 720 si tout va bien, 432 si elle peine ; images sautées si la télé ne suit pas (`pret`). Refusé par le relais et par TURN (payant).
  - **Une seule vidéo à la fois** sur les télés LG (leur documentation) : l'anti-veille cède le lecteur pendant la vidéo WebRTC (`cederLecteur`). Vidéo en attente : 2 px, pas cachée.
  - Les réponses du téléphone partent sur la liaison **du moment** de la télé (elles se perdaient si elle passait du relais au direct entre-temps).
  - **Essais** (`essaisTele`, une fois par visite, si rien n'arrive et que ça rame) : sans le dessin, sans l'anti-veille, avec l'autre dessin ; ce qui aide est gardé. Le diagnostic
    écrit les résultats, pourquoi chaque façon a échoué, le navigateur et le chemin : **demander une photo**. Tests : `relay/images-tele`, `relay/video-tele`, `unit/diffusion`.
- **Salon plus vite en place sur une télé** (« le salon lag pour se mettre en place ») : elle montre le salon sans attendre les jeux (`jeuLeger` de `catalogue.js` : nom et
  image d'après `GAMES`) et les charge 7 s plus tard, ou quand une partie commence (messages gardés, `attente` dans `tv.js`). 64 fichiers au lieu de 175. Dans `tv.js`, un
  jeu du salon se demande à `jeuLeger`, jamais à `onlineGame`. La vidéo anti-veille est passée de 25 à 5 images/s : chaque image faisait recomposer tout l'écran.

## La télé reste allumée (`js/veille.js`, 26 décembre 2026)
- Demande de l'utilisateur : « la télé s'éteint en quelques minutes car elle ne capte aucune activité ». Avant, seulement `navigator.wakeLock` (Chrome 84+ :
  rien sur la LG). Maintenant aussi une **vidéo muette grande comme l'écran, sous la page** (`.veille`, `z-index: -3`, 640 × 360, 5 images/s, 2 min en boucle,
  `assets/veille/veille.mp4` + `.webm`, faites avec ffmpeg) : sur tout écran télé (`ecranTele`, `createTvUi`) et dans tout jeu ouvert sur une télé
  reconnue (`TELE`). LG : « pas de veille pendant une vidéo en plein écran ». **Ne pas la réduire, la rendre transparente ni la mettre au-dessus**
  (une télé montre la vidéo sur un plan à part ; Chrome ignore une petite vidéo).
- `keepAwake` (réexporté par `ui.js`) : verrou rendu tout de suite (il se perdait d'un écran à l'autre). Ronde de 15 s : verrou perdu ou vidéo arrêtée = relancés.
- Le service worker laisse passer `assets/veille/` (réponses 206, refusées par le cache). Diagnostic 📊 : ligne « Anti-veille ».
- **Pas vérifié sur une vraie télé.** Un arrêt automatique réglé dans la télé (minuterie, économie d'énergie) peut passer outre. Test : `online/veille.test.cjs`.

## Organisation
| Dossier | Rôle |
|---|---|
| `index.html`, `manifest.webmanifest`, `sw.js` | Page unique, manifeste PWA, service worker (**généré**, ne pas modifier à la main) |
| `js/` | Cœur : `app.js` (routes `#/…`, historique, réglages, monte l'accueil), **`accueil.js`** (accueil et choix des jeux : 3 feuilles Local / Online / TV Mode, cartes en éventail, fiche, barre des modes : voir « Accueil et choix des jeux »), `accueil-scenes.js` (icônes au trait et petites scènes de personnages des 3 feuilles), `cadres.js` (**généré** par `scripts/gen-cadres.py` : place du dessin dans chaque image de jeu), `carte-jeu.js` (image d'un jeu sur une carte : accueil et salon), `rangees.js` (envies, rangée qui défile avec flèches, fiche du jeu `ficheVue` / `montrerFiche` / `cacherFiche` : salon en ligne ; l'accueil n'y prend que les envies `RANGEES` et les durées `DUREE`), `finder.js` (nombre de joueurs, recherche, joués récemment), `ui.js` (helper DOM `h()`, `topbar`, `shuffle`…), `common.js` (`onlineBanner`, dés…), `themes.js`, `config.js` (PeerJS, relais), `store.js`, `players.js`, `sfx.js`, `silent.js` (mode « Sans parler ») |
| `js/*-core.js` | Logique sans interface, partagée entre jeu local et en ligne : `bonmot-core.js`, `plateau-core.js`, `race-core.js`, `foule-core.js` (Dans la foule : place, passants, poussées, fontaines), `radeaux-core.js` (La course des radeaux : parcours, obstacles, physique du radeau 2D, monde envoyé aux téléphones `paquetMonde` / `lecteurMonde`, **prédiction du joueur `predicteurRadeau`**), `conquete-core.js` (La conquête : carte en hexagones, traînées, boucles, robots, copie de la carte chez les téléphones `carteDistante`, règle de déplacement `deplacer`, **prédiction du joueur `predicteur`**) |
| `js/foule-art.js` | Dans la foule : dessin animé des bonshommes (formes `SHAPE_D` / `EYE_D`), de la place et des fontaines (`createScene`, `drawGuy`, `drawAvatar`) ; aussi utilisé par La Grande Course (`tint`, `palette` d'une couleur) |
| `js/conquete-art.js` | La conquête : dessin de la carte en hexagones sur un canvas et des personnages par-dessus (`creerCarte` : toute la carte à la télé, la carte autour de son personnage sur le téléphone, mini-carte) |
| `js/radeaux-parcours.js` | La course des radeaux : **les 16 parcours** (tracé, obstacles, points de passage, couleurs, décor), triés du plus facile au plus dur : voir « La course des radeaux », bullets « Parcours » |
| `js/radeaux-fous.js`, `js/radeaux-art-fous.js`, `js/radeaux-traits.js` | Les 11 **parcours fous** (suites de « bouts »), le dessin de leurs éléments (canards, vaches, tremplins, portails…), les petits outils de dessin partagés avec `radeaux-art.js` |
| `js/radeaux-art.js`, `js/radeaux-cache.js` | La course des radeaux : dessin vu de dessus sur un canvas (`createPiste` : toutes les colonnes à la télé, son radeau seul en grand sur le téléphone ; couleurs des équipes `EQUIPES`, `dessinerHippo`, `temps2`) ; `radeaux-cache.js` : images gardées (carreaux du paysage, petits dessins) |
| `js/icons.js`, `js/icons-emoji.js`, `js/icons-data.js` | **Icônes de l'interface à la place des emojis** (voir « Icônes, pas d'emojis ») ; `icons-emoji.js` et `icons-data.js` sont **générés** par `scripts/gen-icons.mjs` |
| `js/partie.js`, `js/race-vue.js` | **Intérieur des parties au style de l'accueil** : voir « Dans la partie » |
| `js/vote-vue.js` | Jeux de vote : camps, règle de 0 à 10, note ronde : voir « Dans la partie » |
| `js/defi-vue.js` | Et si, Cap, Action ou vérité : la scène, la carte, les deux cartes à choisir, les réponses écrites : voir « Dans la partie » |
| `js/cartes-vue.js` | Le Roi, Plus ou moins, Le Bus : les tables de jeu, les phrases, les boutons : voir « Dans la partie » |
| `js/tourne-vue.js` | La Bouteille et La roue des gages : tapis, bouteille, roue, carte du résultat : voir « Dans la partie » |
| `js/grille-vue.js` | Wordle et Morpion & Puissance 4 : grille, touches, course des autres, duel : voir « Dans la partie » |
| `js/plateau-vue.js` | Yam's et Memory : la tablée, le tapis de cartes, la piste de dés, la feuille : voir « Dans la partie » |
| `js/bataille-vue.js`, `js/perudo-vue.js` | Bataille navale (mer, bateaux dessinés, tirs, épaves) et Perudo (annonce, gobelet, choix, dés comptés) : voir « Dans la partie » |
| `js/cadran-vue.js`, `js/mains-vue.js` | Wavelength (cadran) et Timeline (frise de la télé) ; Chifoumi (mains) et Simon (disque) : voir « Dans la partie » |
| `js/oral-vue.js`, `js/troupeau-vue.js` | Heads Up! et Ni oui ni non (pile de cartes, bulle, buzzer) ; Herd Mentality (le pré) et Deux vérités (les trois papiers) : voir « Dans la partie » |
| `js/patate-vue.js`, `js/bombe.js`, `js/tete-vue.js` | Patate chaude (la table, la bombe partagée avec Le Bon Mot) ; Dans sa tête (bulle de pensée) et Qui suis-je (papiers sur le front) : voir « Dans la partie » |
| `js/vite-vue.js`, `js/debat-vue.js`, `js/hasard-vue.js` | Réflexes et Couleurs pièges ; Pour ou contre ; Chwazi et la Boîte à outils : voir « Dans la partie » |
| `js/lettres-vue.js` | Le Pendu et Petit bac : la feuille de cahier, les touches, la feuille à remplir, la correction : voir « Dans la partie » |
| `js/equipes-vue.js`, `js/turn.js` | Jeux par équipes (Taboo, Mime express, Time's Up!) : morceaux partagés, et tours sur un seul téléphone : voir « Dans la partie » |
| `js/podium.js` | **Podium de fin de partie** (spectacle, confettis, sons de fête) : voir « Podium et fête de fin de partie » |
| `js/titres-core.js`, `js/online/titres.js` | **Résumé de fin avec titres** de Slither.io, La conquête et Diep.io : `attribuerTitres` (logique pure) et `cartesTitres` (cartes posées avec le podium) : voir « Résumé de fin avec titres » |
| `js/online/leger.js` | **Mode allégé automatique** des jeux .io (lot 3.3) : `surveillerImages()` passe le site en `html.lite` quand une partie tombe sous 30 images/s ; `creerMesure` (logique pure) : voir « Mode allégé des jeux .io » |
| `js/online/tele-qualite.js` | **Netteté et fluidité de l'écran télé** des jeux en temps réel : réglage automatique, `ratioDessin(lite)` (résolution de tous leurs dessins), `rattraper` (vitesse du jeu), diagnostic : voir « Netteté et fluidité de la télé » |
| `js/effets.js`, `js/effets-apercu.js`, `js/online/effets-annonce.js` | **Effets cosmétiques** de Slither.io et La conquête (lot 3.5) : `effets.js` (liste, seuils de déblocage, nettoyage, sans DOM), `effets-apercu.js` (petits dessins de l'onglet « Effets » de « Ton personnage »), `effets-annonce.js` (toast « Nouvel effet débloqué ») : voir « Effets cosmétiques » |
| `js/online/diffusion.js`, `js/online/encodeur.js`, `js/aplat.js` | **Image du jeu dessinée par le téléphone et envoyée à la télé (vidéo, ou images une par une)** : voir « Le téléphone dessine le jeu » |
| `js/nappe.js` | **Nappe de nuit / de Noël / d'Halloween** de Slither.io et La conquête (lot 3.6) : `VARIANTES`, `choisirVariante`, `lireVariante` : voir « Nappe de saison et de nuit » |
| `js/online/ping.js` | **Ping discret** (lot 3.6) : `creerMesurePing`, `niveauPing`, `texteMs`, `pingPlusLent` (logique pure) : voir « Ping discret » |
| `js/stats-io.js`, `js/stats-ecran.js` | **Statistiques locales des jeux .io** (lot 2.6) : `stats-io.js` (totaux gardés dans le téléphone, sans DOM) et `stats-ecran.js` (fenêtre « Mes statistiques » des Réglages, chargée à la demande) : voir « Équilibrage par les chiffres » |
| `js/perso.js`, `js/perso-data.js`, `js/perso-pieces.js`, `js/perso-choix.js`, `js/perso-ecran.js`, `js/perso-place.js`, `js/balade.js` | **Personnage des joueurs** (en construction) : dessin animé, réglages gardés, pièces (cheveux, yeux, tête, barbe, bouche, oreilles, cou, habits), écran « Ton personnage » (`#/perso`), **le salon = une pièce où se promènent les personnages** (`creerPlace` ; où est chacun : `js/balade.js`, sans DOM), réactions pendant les parties : voir « Personnage des joueurs » ; `perso-data.js` est **généré** par `scripts/gen-perso.py`, `perso-pieces.js` (images des pièces, chargé à la demande) et `perso-choix.js` (liste des pièces) par `scripts/gen-pieces.py` |
| `js/bots/` | **Page cachée `#/bots`** (ambiance.cheff.ch/#/bots) : un vrai salon rempli de bots pour essayer les jeux seul, chargée à la demande : voir « Essayer avec des bots » |
| `js/sortable.js`, `js/morpion-vue.js` | Composants animés partagés local + en ligne : liste à classer en glissant (`sortList`), plateaux du Morpion et du 4 en ligne (`tttView`, `c4View`) |
| `js/games/` | Jeux sur un seul téléphone + **catalogue `js/games/index.js`** (les 61 jeux) |
| `js/online/` | Jeu en ligne : `room.js` (salon, hôte, connexions), `catalogue.js` (catalogue des jeux chargé en fond), `save.js` (partie enregistrée chez l'hôte, place du joueur), `tv.js` (écran télé), `relay.js` (relais MQTT chiffré), `frag.js` (**gros messages coupés en morceaux sur la liaison directe** : voir « Gros messages en direct »), `turn.js` (**identifiants TURN demandés en fond** à un Worker Cloudflare, branché le 21 décembre 2026 : voir « Serveur TURN »), `games.js` (**catalogue en ligne**), `kit.js` (outils communs), un fichier par famille de jeux (`soiree.js`, `plateau.js`, `tour.js`, `mots.js`, `live.js`, `equipes.js`, `vote.js`, `cartes.js` (Et si, Cap, Action ou vérité), `paquet.js` (Roi, Plus ou moins, Bus), `hasard.js` (Bouteille, Roue, Qui commence, Outils), `oral.js` (Sur le front, Ni oui ni non), `foule.js` (Dans la foule, TV Mode seulement), `radeaux.js` (La course des radeaux, TV Mode et Online), `conquete.js` (La conquête, TV Mode et Online), `manette.js` (**manette plein écran façon jeu mobile** de La course des radeaux et de La conquête, voir « Manette plein écran »), `profil.js` (écran « Ton personnage » ouvert par-dessus le salon : voir « Personnage des joueurs »), `course.js` (La Grande Course, TV Mode seulement), `loupmuet.js` (Loup-garou sans parler), `royal.js` (Quiz Royal : voir « Quiz Royal »), `fusee.js` (La Fusée : voir « La Fusée »)…) |
| `js/data/` | Contenu des jeux (questions, mots, défis…) : `ordre.js`, `curseur.js`, `quiz.js`… et le dictionnaire généré `mots.js` |
| `img/jeux/` | Image de chaque jeu pour l'accueil (`<id>.webp`), **générée** par `scripts/gen-images.mjs` : ne pas modifier à la main |
| `img/grand/` | Les mêmes images en 1620 × 1080 pour la carte du milieu et la fiche, **générées** aussi par `scripts/gen-images.mjs`, chargées à la demande |
| `img/ui/` | Images de l'interface : `main.webp` (main du 4 en ligne, emoji Fluent 3D 🫳 `1faf3`, recadré, compressé par Pillow) |
| `js/radeau/` | **Jeu du radeau en 3D** (en construction, page `#/radeau`) : voir « Jeu du radeau en 3D » |
| `vendor/3d/` | Moteur 3D : Three.js 0.183.2 (`three.module.min.js` + `three.core.min.js`, MIT) et Rapier 3D 0.19.3 (`rapier.mjs`, WebAssembly inclus, Apache 2.0), licences à côté. Chargés seulement par la page du radeau |
| `assets/sons/` | Sons des pets du radeau : **fichiers audio de l'utilisateur** (`shortfart1-3.wav`, `longfart.wav`, `pffffart.wav`, copiés sans modification), crédits dans `assets/sons/CREDITS.md` (source et licence « à compléter »). Chargés seulement par la page du radeau |
| `assets/veille/` | Vidéo muette qui garde la télé allumée : voir « La télé reste allumée » |
| `partage/`, `404.html`, `robots.txt`, `sitemap.xml` | Hors appli (exclus du service worker, `SKIP` de `gen-sw.mjs`) : `partage/apercu.jpg` = **image d'aperçu des liens partagés** (1200 × 630, **générée** par `scripts/gen-partage.mjs`, citée par les balises Open Graph / Twitter d'`index.html`) ; `404.html` = page « introuvable » de GitHub Pages (une adresse sans `#` comme `/join/ABCD` est renvoyée vers `/#/join/ABCD`) ; `robots.txt` et `sitemap.xml` (une seule adresse : les écrans sont après le `#`) |
| `docs/` | Documents de travail (pas dans l'appli, ni dans le service worker) : `docs/conquete/SPEC.md` (règles de La conquête : réponses de l'utilisateur et choix à confirmer en jouant), `docs/fart-together/SPEC.md` (spec validée du jeu du radeau), `docs/fart-together/PARCOURS.md` (analyse du parcours de la démo, section par section, questions), `docs/equilibrage/RAPPORT.md` (mesures d'équilibre des jeux .io, cibles, ce qui reste à décider), `docs/turn/` (**Worker Cloudflare des identifiants TURN** `worker.js` + mode d'emploi `LISEZMOI.md` pour l'utilisateur : voir « Serveur TURN »), `docs/prediction/ETUDE.md` (**étude de la prédiction du joueur** : mesures, ce qui est fait pour La conquête et pour La course des radeaux) |
| `fonts/` | Police **Fredoka** (600, 700, licence OFL dans `OFL.txt`) pour les titres des cases de l'accueil |
| `scripts/` | `gen-sw.mjs` (service worker), `gen-mots.mjs` (dictionnaire), `argot.txt` (argot/verlan ajoutés à la main), `gen-images.mjs` (images des jeux, compositions dans `images/scenes.mjs`, silhouettes game-icons.net dans `images/icons/` + `CREDITS.md`), `gen-icons.mjs` + `icons-map.mjs` (icônes de l'interface : table emoji → icône), `gen-perso.py` + `gen-pieces.py` + `perso/` (personnage des joueurs et ses pièces : dessins de l'utilisateur) |
| `css/` | Feuilles de style, **découpées par écran** (voir « Chargement rapide ») : `style.css` (thèmes, boutons, accueil, fenêtres : seule chargée par `index.html`), `jeux.css` (Local, salon, jeux, podium), `tele.css` (écran télé), `radeau.css` (radeau 3D, manette), chargées par `js/css.js` |
| `tests/` | Outils de test, hors appli (voir plus bas et `tests/README.md`) ; `tests/demo/` : pages de test avec faux joueurs (lien de test privé) |

## Règles obligatoires après chaque modification
1. **`node scripts/gen-sw.mjs`** : régénère `sw.js` (liste des fichiers + version). Sans ça, les téléphones gardent l'ancienne version.
2. Si un jeu est ajouté ou retiré, **mettre à jour le nombre de jeux** dans `README.md`, `index.html` (meta description) et
   `manifest.webmanifest` (description), ainsi que dans les balises `og:title` / `twitter:title` d'`index.html` ; puis
   `node scripts/gen-partage.mjs` (le nombre est écrit dans l'image d'aperçu). `js/app.js` utilise `GAMES.length`. Vérifier avec `grep -n "61"` (ancien nombre).
   Un jeu ajouté a besoin de **son image** (voir « Accueil : images des jeux »).
3. **Tester** (`cd tests && node run-all.cjs`), puis **publier sur les trois branches** : `main`, `gh-pages` et la branche de travail
   de la session (`claude/…`). Les trois pointent sur le même commit, par exemple : `git push origin HEAD:main HEAD:gh-pages HEAD:<branche-de-travail>`.

## Tous les jeux se jouent en ligne
- **Jeux retirés** (14 décembre 2026, demande de l'utilisateur) : Fredonne !, Dis-le comme…, Confidences, Bingo de soirée
  (code, contenu, images, silhouettes et tests supprimés). Ne pas les remettre sans qu'il le demande.
- **Jeux retirés** (17 décembre 2026, commit 8dbca28) : Punchlines, Balderdash (`dico`), Qui a écrit ça ?, Histoire folle,
  Paranoïa, **et la catégorie « Nouveau »** (plus de badge `new`, de rangée « Nouveaux » ni de filtre `new` ; `local/jeux-locaux` le
  vérifie). Ne pas les remettre sans qu'il le demande. Leurs compositions d'images et silhouettes ont été retirées de `scripts/images/`
  (`unit/images.test.mjs` refuse une composition ou une silhouette de jeu disparu). **Piège** : en supprimant un jeu, ne pas retirer d'un
  `import` un nom encore utilisé par les jeux restants (`tvStage` d'`oral.js` avait été retiré : l'écran télé de Heads Up! et de Ni oui
  ni non plantait) ; `online/tele-jeux.test.cjs` joue chaque écran télé et le voit.
- **Noms affichés des jeux** (commit 1ad7e20, « vrais noms », décision de l'utilisateur : **garder**, comme pour Gartic Phone) : les `id`
  ne changent pas, mais le nom à l'écran oui (Pictionary = `dessin`, Paper.io = `conquete`, Wavelength = `curseur`, Timeline = `ordre`,
  Perudo = `menteur`, Herd Mentality = `unisson`, Taboo = `motsinterdits`, Time's Up! = `chapeau`, Heads Up! = `front`, Bomb Party = `bonmot`,
  Wordle = `motmystere`, Morpion & Puissance 4, Simon = `sequence`, Chwazi = `doigt`). Ce mémo garde souvent les anciens noms (« Sur le front »,
  « Le Curseur »…) : un test qui cherche un jeu par son nom (`salon.lancer(page, 'Wordle')`) doit utiliser le nom actuel, et un test
  « tel jeu est caché » qui cherche l'ancien nom passe **à vide**.
- **Chaque jeu doit exister aussi en ligne** : plus de badge « En ligne », plus de tag `'online'` ni de filtre « En ligne » (tous les jeux le sont).
  Le test `local/jeux-locaux.test.cjs` vérifie qu'il y a autant de jeux en ligne que de jeux et que chaque écran propose « Créer une partie ».
- **Exception : les jeux réservés au TV Mode** (`tvOnly`, voir plus bas), comme Dans la foule : ils sont en ligne, mais seulement
  dans un salon créé par la télé. Ils comptent quand même parmi les jeux en ligne (`ONLINE_GAMES`).
- Quand tous les joueurs ne peuvent pas participer (Et si…, La Bouteille, Le Roi…), **le joueur dont c'est le tour (ou l'hôte) agit et les autres
  regardent** en direct sur leur téléphone. Ne jamais afficher les boutons d'action aux spectateurs.
- Jeux à choix (Quiz, Vrai ou faux…) : **on touche directement la réponse**, pas de bouton « Révéler la réponse ». La bonne réponse s'affiche
  en vert (en rouge si raté) et le point est compté au joueur dont c'est le tour.

## Jeux de rapidité (Quiz, À vue de nez, Vrai ou faux, Émojis, Anagrammes, Calcul)
- `js/race-core.js` : `questionSource(mode, données, réglages)` → `next()` tire les questions **sans répétition d'une partie à l'autre**
  (déjà vues mémorisées dans le téléphone, clé `seen:race:<mode>` via `makeDeck` de `store.js`, effacées par « Revoir toutes les cartes »).
  Quand tout a été vu, on recommence un tour complet. En ligne, c'est le téléphone de l'hôte qui mémorise.
- Réglage `count` : 0 = **∞ sans limite** (questions tirées au fur et à mesure, bouton « 🏁 Terminer la partie »).
- **Quiz : choix du thème avant de lancer** : une seule case parmi « 🔀 Tout mélanger » et les 9 thèmes, avec leur nombre de questions
  (`themeGrid` de `js/common.js` ; `quizThemes`, `themeChoice`, `themesOf` de `race-core.js` ; réglage `themes` : `[]` = tout, `[id]` = un thème).
  Sur un téléphone : en haut de l'écran du Quiz. En ligne : `choose(st, set)` du module (fenêtre « Quel thème ? » chez le chef quand il
  lance, toucher un thème = lancer) ; `launch()` de `room.js` l'appelle pour tout jeu qui a `choose` (pas depuis la fenêtre ⚙️ des réglages).
- Contenu dans `js/data/quiz.js`, `estimations.js`, `vraifaux.js`, `emojis.js`, `anagrammes.js` (« Lot 2 » = ajouts de novembre 2026).
  Quiz : environ 200 questions par thème (« Lot 3 », fin novembre 2026, 1 835 au total). En ajouter : vérifier qu'une question proche
  n'existe pas déjà dans un autre thème (même bonne réponse, mêmes mots), réponses courtes (≤ 48 caractères), faits stables (pas de
  record ou de champion du moment).
  Après un ajout, `unit/race-core.test.mjs` vérifie le format et l'absence de doublons. Anagrammes : éviter les mots qui forment un autre
  mot courant (« voilier/olivier », « serpent/présent ») : le script de vérification compare avec `COMMUNS` de `js/data/mots.js`.

## Quiz Royal (`js/online/royal.js`, 23 décembre 2026)
- Demande de l'utilisateur : un jeu pour **grand groupe**, en ligne et à la télé, « qui ne lag pas même sur de vieilles télés ou de mauvaises
  connexions » ; il a choisi cette idée, son nom, et le **thème en option** (dans ⚙️, donc pas de `choose` au lancement comme le Quiz).
- **Seulement en ligne** (`onlineOnly`, `tele: true`, `launcher('royal', { tv: 'aussi' })`), questions et mémoire « déjà vues » du Quiz
  (`questionSource('quiz', …)`). Réglages `rounds` 1/3/5 (3), `vies` 1/2/3 (1), `time` 10/15/20/30 (15), `themes`.
- Étapes : `intro` → `q` → `reveal` → … → `fin` (bilan de la manche) → manche suivante ou `end` ; tout avance seul. Mauvaise réponse ou pas de
  réponse = une vie ; **personne n'a trouvé = tout le monde est sauvé** ; 15 questions au plus par manche (`MAX_Q`), puis partage. Fantôme =
  `vies` à 0 ou absent (arrivé en cours de manche) : une mise à la fois sur un survivant (`paris`), qui vaut le nombre d'adversaires à battre (1 à 4) ;
  perdue si le favori tombe, il peut alors miser à nouveau. Points : bonne réponse 1, dernier debout 5 (3 si partagé). Chiffres PROVISOIRES.
- **Contre le lag** : pas de `frame`, un message par joueur et par question, la vitesse ne rapporte rien, `RETARD` (1,5 s après le chrono, une
  réponse encore en route compte), télé en personnages immobiles, seulement `transform`. **Le chef ne peut pas couper une question** (il ferait
  tomber ceux qui n'ont pas répondu) : ne pas ajouter « Révéler maintenant ».
- Télé : `.qr-tv` a sa taille de texte liée à la hauteur (`min(1em, 2.1vh)`) : question longue + 16 joueurs tiennent en 960 × 540. Plus de 8
  joueurs : jetons sur 2 rangées de 8 (`data-n="plein"`). Test : `online/royal.test.cjs` (règles, téléphones, 320 px, petit PC, télé à 16).

## La Fusée (`js/online/fusee.js`, 23 décembre 2026)
- Demande de l'utilisateur (« Construis La Fusée », idée proposée pour grand groupe, en ligne et à la télé, sans lag). **Seulement en ligne** (`onlineOnly`,
  `tele: true`, `neuf: true`). Réglages `rounds` 3/5/8 (5) et `time` 6/10/15 (10).
- Étapes : `intro` → `choix` → `saut` (suspense de 3,2 s) → `choix`… → `fin` (bilan du vol) → vol suivant ou `end`. À chaque étage, chacun dit en secret **Sauter**
  (`POINTS` de l'étage : 1 à 20) ou **Rester** ; sans choix = on reste, on peut changer d'avis tant que tout le monde n'a pas choisi, déconnecté = il saute avec ses
  points. Dernier à bord : +3 (`SEUL`). Ceux qui ont sauté parient sur l'étage de l'explosion (4 à 1 points). Sauter aux étages 5 à 8 rapporte à peu près
  autant en moyenne (`DANGER`, testé) : en changeant un chiffre, regarder le test « même gain moyen ». Chiffres PROVISOIRES.
- **Secret** : `s.rupture` (étage qu'elle ne quittera pas, tiré au décollage) ne part que dans le `bilan` ; `prets` dit qui a choisi, jamais quoi.
- **Contre le lag** : comme Quiz Royal (pas de `frame`, un message par joueur et par étage, `RETARD` 1,5 s, `e` = étage du choix : un choix arrivé trop tard est ignoré).
  Le chef ne peut ni couper un choix ni raccourcir le suspense.
- `ciel()` : le même dessin au téléphone et à la télé ; la fusée reste au milieu, le décor (`.fu-decor`) descend de `--pas` par étage (`--e`), seulement `transform`
  et `opacity`. **Piège** : une marge en % se calcule sur la largeur, placer les éléments du décor par `bottom` / `top`.
- `remplir`, `pluriel`, `liste` sont maintenant dans `js/partie.js` (partagés avec Quiz Royal). Image : `fusee` de `gen-images.mjs`. Test : `online/fusee.test.cjs`.

## UNO (`js/uno-core.js`, `js/uno-art.js`, `js/online/uno.js`, `js/games/uno.js`, 24 décembre 2026)
- Demande de l'utilisateur : ajouter le jeu UNO « avec les vrais designs », en **Local, Online et TV Mode**.
- **Vraies cartes UNO en SVG** (`js/uno-art.js`) : chiffres 0-9 (avec soulignement sur 6 et 9, ombre portée noire 3D et ovale blanc incliné), Passer (`⊘`), Inversion (flèches opposées), `+2` (2 mini-cartes), Joker (ovale 4 quadrants), Super Joker `+4` (4 mini-cartes en éventail), et dos officiel noir / ovale rouge / logo `UNO` doré.
- **Logique pure** (`js/uno-core.js`, sans DOM) : paquet officiel de 108 cartes (216 au-delà de 7 joueurs), cumul `+2`/`+4` optionnel, **enchaîner même chiffre** optionnel (`memeChiffre: false` par défaut ; `estChiffre`, `peutEnchainer`, `peutCrierUno`, la dernière carte posée fixe la couleur), pioche 1 carte ou jusqu'à jouer, règle 2 joueurs (Inversion = Passer), boutons **UNO !** et **Contre-UNO !** (+2 de pénalité en cas d'oubli), points officiels UNO (1 manche ou 100 / 200 / 500 pts), IA `choisirCoupBot` (Cool / Malin).
- **Online & TV Mode** (`js/online/uno.js`, `tele: true`, `neuf: true`) : mains triées et secrètes sur chaque téléphone, sélecteur des 4 couleurs sur Joker/+4, zéro secret à la télé (`tv()` = `view(room, s, TV_PID)` avec `hand: []`, table géante avec éventails de dos pour chaque joueur).
- **Local** (`js/games/uno.js`) : contre 1 à 3 robots (Cool / Malin) ou en se passant le téléphone (rideau de confidentialité qui retire les cartes du DOM entre deux tours).
- **Image** : `unofan` de `gen-images.mjs`. **Bot** : `uno` dans `js/bots/cerveaux.js`. **Tests** : `unit/uno-core.test.mjs`, `online/uno.test.cjs`, `online/tele-secrets.test.cjs`, `online/tele-jeux.test.cjs`.

## Contenu des jeux (`js/data/`)
- Les ajouts de novembre 2026 sont marqués `// Lot 2` dans chaque fichier. `unit/contenu.test.mjs` vérifie le format de tout le contenu et
  l'absence de doublons dans chaque paquet (comparaison sans accents, « œ » = « oe ») : le lancer après chaque ajout.
- Mots interdits : 1 mot + 5 interdits. Imposteur : paires de mots **proches** (pas de doublon dans un sens ou dans l'autre).
  Dans l'ordre : `[événement, année]`, année négative = av. J.-C.
- Hot / Hot++ : réservé aux adultes (confirmation 18+), toujours consentant ; garder « chacun peut refuser ».

## Accueil et choix des jeux (`js/accueil.js`, 21 décembre 2026)
- Demande de l'utilisateur : navigation « bien plus satisfaisante et fluide », « impressionnante en restant proche de la simplicité »,
  « instinctive ». Un prototype jouable lui a été montré, il a répondu « Construire dans l'appli ». Remplace les 3 cases à pions
  (`modes-art.js`) et l'ancien écran Local en rangées (`local.js`), tous deux supprimés. **Pas de choix Mobile / PC** : l'appareil est
  reconnu tout seul (grand écran couché = TV Mode en premier, feuilles côte à côte, flèches, clavier).
- **Une seule scène** (`.nv`) pour l'accueil, `#/local`, `#/online` et `#/tv` : trois grandes **feuilles** de couleur
  (`.nv-feuille[data-m]` : Local corail, Online menthe, TV Mode jaune) empilées. Chaque feuille a une valeur `s` : 0 à l'accueil,
  1 ouverte, -1 sortie par le bas ; un ressort ou le doigt la pousse, tout le reste en découle. On **touche** une feuille ou on la
  **tire** vers le haut ; on tire la barre du haut vers le bas pour refermer. Tout est interruptible.
- **`creerAccueil({ logo, boutons, bandeau, mode, etat, entree, surMode, surEtat, ouvrir })`** → `{ el, demarrer, aller, retour, etat, mode,
  majBande, remettre, detruire }`. Les scènes : 3 personnages des joueurs (`creerPerso`, le premier = celui du téléphone).
- **Dans une feuille** : barre (flèche, titre, **nombre de joueurs** en Local, **dé**, **loupe**), puces d'**envie** (`.nv-envies` : Tous,
  Favoris, Récents, puis `RANGEES`), **cartes en éventail** (`.nv-rail`, défilement natif calé au milieu ; la carte du milieu est
  droite et plus grande), **barre des modes** en bas (`.nv-dock`). Changer de mode garde le même jeu au milieu **si la personne a bougé
  les cartes** (`f.choisi`), sinon Online s'ouvre sur sa première carte « Créer le salon ». Molette = les puces défilent.
  - **Dé** : jamais un outil ni un des 3 derniers jeux joués. **Loupe** : tous les jeux d'un coup (`.nv-mosaique`) + recherche ; taper
    une lettre au clavier l'ouvre. Recherche : début d'un mot du nom, de la description ou des envies ; accents ignorés sauf s'il
    y en a un dans ce qu'on tape (« dés »). Jeu pas jouable à ce nombre → dit pourquoi, « Voir sans le nombre de joueurs ».
  - **Nombre de joueurs** : choix fait dans les 6 dernières heures (`countChoice` de `finder.js` : 0 = « Peu importe »), sinon la
    liste des prénoms (`autoCount`) ; seuls les jeux jouables à ce nombre sont montrés.
- **Fiche** (`.nv-fiche`) : la carte elle-même grandit. « Jouer », les deux autres façons de jouer (« Chacun son téléphone », « Sur la
  télé »), étoile, règles repliées ; elle se tire vers le bas. « Jouer » = la couleur du jeu inonde l'écran (`.nv-flot`) pendant que
  le jeu se charge. **Le salon garde sa propre fiche** (`ficheVue` de `rangees.js`, `.loc-fiche`).
- **Diep.io et Slither.io en Local** (demandes de l'utilisateur, « remets le magnifique menu », puis « fais pareil pour le menu de
  slither.io ») : les toucher ouvre **directement leur menu plein écran**
  (`toucher`, `menuDirect`), sans fiche. En Online / TV : fiche, puis leur menu dans le salon.
- **Images nettes** : `img/jeux` (540 × 360) est trop petite pour la fiche ; `img/grand/<id>.webp` (**1620 × 1080**, générée en même temps)
  se pose sur la petite dès qu'elle est prête (`affiner`, `.nv-fine`) : carte du milieu et fiche seulement, rendue quand la carte s'éloigne.
  Jamais préchargée par le service worker (~4 Mo) : son cache à elle, `GRAND_CACHE`, à mesure qu'on regarde ; hors ligne, la petite reste.
- **Online** : la 1re carte crée le salon (prénom dessus) ; en haut « On t'a donné un code ? » : **on entre tout seul à la 4e lettre**
  (`relayPrepare` déjà parti), le prénom est demandé dans une fenêtre s'il manque. **TV Mode** : grand écran = « Lancer la télé » ou
  « Code du salon à afficher » ; téléphone = « Code affiché sur la télé ». **Plus de page d'entrée dans `room.js`** (ancienne page violette
  « Créer / Rejoindre le salon », retirée le 22 décembre 2026 à la demande de l'utilisateur ; ne pas la remettre) : sans prénom (lien `#/join/CODE`,
  QR code, « Créer une partie » d'un jeu), `entrerAvecPrenom` d'`app.js` pose la fenêtre « Comment tu t'appelles ? » (`demanderPrenom`) par-dessus
  la page, en frappant déjà à la porte du salon ; salon introuvable = fenêtre avec la raison, « Réessayer » / « Changer de code » (`echec`) ;
  salon fini = `ctx.versAccueil('online' | 'tv')` : retour à la page d'où l'on venait (`avant` de l'historique), sinon la feuille Online ou TV Mode.
- **Historique** (tenu par `app.js`) : **une seule entrée pour les 3 feuilles** (changer de mode = `replaceState`) : un Retour ramène à
  l'accueil. L'état garde le mode, l'envie, la carte, la vue et la fiche (`surEtat`) : Retour depuis un jeu retrouve la fiche. Retour
  ferme dans l'ordre fiche → tous les jeux → feuille. Un **lien ouvert** (`popstate` sans état) change de page, il ne ferme pas la fiche.
- **Bandeau de l'accueil** (`bandeau()` d'`app.js`) : une seule chose à la fois : partie à reprendre (`.resume-card`), mode sans parler
  (`.silent-bar`), installer l'appli (`.install-card`).
- LOCAL_GAMES = `GAMES` sans les 9 jeux `onlineOnly: true` (Quiz Royal, La Fusée, Dans sa tête, Qui suis-je, Téléphone dessiné, Menteur, La course des
  radeaux, et les 2 jeux `tvOnly` : Dans la foule, La Grande Course) : 52 jeux dans Local (La conquête / Paper.io y est depuis le
  21 décembre 2026 : voir « La conquête », « En Local, seul contre des robots »).
- Animations réduites : tout est à sa place tout de suite. `html.lite` : personnages immobiles.
- **Joués récemment** (`recent`, 8 max, enregistré par `openScreen`). Le champ `players` de chaque jeu doit rester lisible (`2-16`, `3+`,
  `2`) : `unit/accueil.test.mjs` le vérifie. Un jeu ajouté doit être dans une envie de `RANGEES`, avoir sa `DUREE` (minutes, 60 = toute
  la soirée, 0 = outil) et son cadre (`gen-images.mjs` refait `cadres.js`).
- Tests : `document.querySelector('.nv').__nav()` → `{ mode, s, carte, n, vue, fiche, f, bouge }`.
- **Pièges** : ne pas placer les cartes avant qu'elles soient mesurées (`f.pas <= 1`) ; `.nv svg { display: block }` exclut les icônes
  `.ic` (elles sont dans le texte) ; vérifier à 320 × 568 et téléphone couché 750 × 342.

## Avant la partie et fenêtres : la feuille blanche (23 décembre 2026)
- Demande de l'utilisateur (« go pour la 1 ») : l'écran avant la partie et les fenêtres dans le style de l'accueil. La suite : « Dans la partie ».
- **`avantPartie(ctx, ...enfants)`** (`js/common.js`) : **tout écran de réglages d'un jeu passe par lui** (jamais `root.replaceChildren(topbar(ctx), …)`
  avec les réglages). `.ap` > `.ap-tete` (image du jeu sur ses couleurs, retour, étoile) + `.ap-feuille` (nom, description, « Info » à côté
  du nom, réglages) ; le `.btn-primary.btn-big` des enfants va dans `.ap-pied`, **toujours en vue en bas**. Rappelé (réglage changé), il garde
  la même feuille. Écran couché : image à gauche, réglages à droite. Titre de `rulesInfo` : affiché (`.ap-suite`) seulement s'il commence par « Ou ».
  Diep.io et Slither.io gardent leur menu.
- **Couleurs = les trois feuilles** : corail = jouer ici, menthe = en ligne (`.online-banner`, `.btn-ligne`), jaune = TV Mode (`.online-banner.tele`),
  encre = le choix pris. Couleurs fixes, sans thème (seule l'image suit `gameColors`).
- **« Feuille blanche » de `style.css`** (`:is(.modal, .ap-feuille)`) : boutons, champs, `seg`, `chip`, `toggleRow`, listes, panneaux, et les variables
  `--text`, `--muted`, `--card`… Un réglage de jeu ou une fenêtre **ne doit pas écrire de blanc transparent** (invisible) : prendre ces variables.
- **Fenêtres** (`modal`) : boutons toujours en vue (`.modal-actions` collé en bas) ; plus de 2 boutons = l'un sous l'autre (`.pile`) ; une question
  sans titre est écrite en grand. Messages (`toast`) : pastille encre.
- Test : `local/avant-partie.test.cjs` (les 56 écrans et les réglages en ligne de tous les jeux à 320 × 568 : contraste ≥ 4,5, rien ne dépasse,
  bouton en vue ; ordinateur).

## Dans la partie : les jeux refaits au style de l'accueil (23 décembre 2026)
- Étape 2, **jeu par jeu** (l'utilisateur choisit lesquels). Faits : **Quiz et Undercover**, puis **Loup-garou et Bon Mot**, puis **Pictionary et Téléphone dessiné**, puis **Time's Up! et Taboo** (ses réponses ; Mime express a suivi, même code), puis **les 5 jeux de vote** (Tu préfères, Je n'ai jamais, C'est un 10 mais…, Qui de nous…, Opinions impopulaires), puis **Et si, Cap ou pas cap et Action ou vérité**, puis **Le Roi, Le Bus et Plus ou moins**, puis **Petit bac et Le Pendu**, puis **La Bouteille et La roue des gages**, puis **Wordle et Morpion & Puissance 4**, puis **Yam's et Memory**, puis **Bataille navale et Perudo**, puis **Timeline, Wavelength, Chifoumi et Simon**, puis **Herd Mentality, Deux vérités, Heads Up! et Ni oui ni non**, puis Patate chaude, 3 en 5 secondes, Dans sa tête et Qui suis-je, puis **Réflexes, Couleurs pièges, Pour ou contre, Chwazi et la Boîte à outils** ; les 5 autres jeux de
  rapidité ont suivi le Quiz (même code), et **Quiz Royal**. **Tous les jeux de soirée sont faits** ; restent à part les jeux d'action, qui ont leur propre décor.
- **`js/partie.js`** : `monde(mode, ...enfants)` = `.jn[data-m]` (corail `ici`, menthe `online`, jaune `tv` ; `modeDe(room)`, à remettre dans `update`),
  `figures({ tete })` (un personnage gardé par joueur), `rangTetes()` (qui a répondu), `enveloppe()` (mot secret : **le mot n'est dans la page que pendant
  qu'elle est ouverte**), `suspects()` (rangée de personnages contre le mur : ordre de parole, vote, tampons), `deuxMots`.
- **Refaire un jeu** : tout mettre dans `monde(…)` (téléphone et Local, `topbar` dehors), `neuf: true` dans le module (télé : `.tv.neuf`, sans `:has()` ni `cq…`), le
  bouton du chef dans un `.host-dock` (collé en bas, sur une ligne), le reste vient de « Feuille blanche » (`style.css`) et « Dans la partie » (`jeux.css`).
  Pas de couleur transparente derrière un texte pâli : pâlir le fond, pas le texte. L'ajouter à `online/partie.test.cjs`.
- **Quiz** (`js/race-vue.js` : carte de question commune) : barre de temps (`.jn-jauge`), réponses en papier blanc, lettre sur sa couleur **la même au
  téléphone et à la télé** (`data-k`), bonne réponse verte, la mienne rouge si ratée, mon résultat en grand. Vue : `time` ajouté.
- **Undercover** : enveloppe, puis rangée de suspects (4 par rangée au plus sur téléphone). **Il a maintenant un écran télé** (la rangée ; `TV_PID`, aucun secret
  avant la révélation, on voit qui a voté mais pas pour qui).
- **Loup-garou** (`js/online/equipes.js` avec meneur, `loupmuet.js` sans parler, `js/games/loup.js` sur un téléphone) : `carteRole()` (le rôle n'est dans la
  page que retournée ; elle se recache à chaque étape sans parler) et `village()` : la rangée de suspects la nuit (lune, tout le monde dort) ou le jour, morts =
  tombes, rôles tamponnés à la fin. **On agit en touchant quelqu'un** : morsure, vision, protection, vote, tir ; le meneur touche pour éliminer, une tombe pour
  ramener. `habitant()` = ce que tout le monde voit de quelqu'un. Télé : tout l'écran est le village. Local : couleurs `persoLocal(i)`.
  **Piège** : un personnage retiré de la page s'arrête (restait endormi le jour) : `loup.js` garde le village en place (`ecran`, `patchChildren`).
- **Bon Mot** : `rangBombe()` : les joueurs en rang, la **bombe au-dessus de celui qui joue, elle saute chez le suivant** (`.bm-vol`) ; le rang défile s'il y a trop
  de monde. Télé : personnages debout, tailles des lettres selon la hauteur (`grand`). `g.ici` = sur un seul téléphone (corail).
- **Pictionary** (`js/online/dessin.js`, `js/games/dessin.js`) : mot en cases (`cases`), la réponse **juste sous la feuille** (clavier ouvert : les deux restent
  en vue), joueurs en petites têtes (`rangJoueurs` : crayon, vert = trouvé, gain à la fin du tour ; l'ordre ne change qu'entre deux tours), propositions en
  bulles gardées (`bulles`). Fin du tour : le mot est collé sur la feuille, **le dessin reste visible** (plus de voile sombre). Un personnage retiré de la page
  s'arrête : `vedette()` en refait un à chaque tour.
- **Téléphone dessiné** : l'envoi glisse dans une **enveloppe** (`.tel-env`, `.got` = refermée), la chaîne se lit **comme une conversation** (`.tel-step.droite` une
  fois sur deux). Télé : tout le monde debout, tampon « Fini ! » (`suspects`) ; **`sansScore: true`** (module sans points) = pas de classement à la télé
  (`.tv.sans-score`).
- **Taboo, Mime express, Time's Up!** (`js/equipes-vue.js` : morceaux partagés ; `equipesMount` et `teamTv` de `js/online/equipes.js` ; `js/turn.js` = un seul
  téléphone) : `equipes()` (les deux équipes, couleurs `COULEURS_EQUIPE`, têtes, points), `pioche()` (la carte trouvée s'envole, passée elle retourne dans le tas,
  interdite elle est tamponnée ; `set(mot, clé, sort)`), `chapeau()` (Time's Up : les cartes sortent du **chapeau**, qui porte le nombre de cartes qui restent
  dedans), `coup()` (tampon « Trouvé ! » chez ceux qui ne voient pas la carte), `debout()` (personnages refaits à chaque étape), `manches()`. Vue : `sec`, `last`
  (`{ n, r }` : sort de la dernière carte, **jamais le mot**). L'adversaire de Taboo a un gros bouton rouge. Télé : une équipe de chaque côté, `sansScore`.
  Règle dite à celui qui fait deviner = `rule`, aux autres = `suivre` (`ROUNDS` de `js/games/chapeau.js`).
- **Jeux de vote** (`js/vote-vue.js` : morceaux partagés ; `js/online/vote.js` ; cartes sur un seul téléphone `js/games/cartes.js`) : `camps()` (deux camps de couleur :
  on touche le sien, son personnage y va ; au résultat tout le monde tombe dans son camp, tampon « 1 gorgée » sur celui qui boit), `regle()` (C'est un 10 mais : les
  têtes posées sur leur note de 0 à 10, flèche = moyenne), `suspects()` (Qui de nous), `bilan` (résultat calculé une fois pour le téléphone et la télé). Télé : jamais qui
  vote quoi avant le résultat ; `sansScore`. Les camps sont refaits à chaque question (`cle`), jamais entre deux. **`cardGame` sert aussi à Et si, Cap, Unisson et
  Deux vérités sur un seul téléphone**. Phrases sans accord au masculin / féminin sur un prénom.
- **Relecture de tous les jeux** (1er janvier 2027, « Relis les ») à 6 sur un téléphone de 360 × 640 et à 7 à la télé, avec `tests/outils/relire.cjs joueur|tele ids` (captures à regarder) : c'est
  le nombre de joueurs qui casse les écrans, **vérifier à 6-7 joueurs, pas à 3**. Règles : `tablee()` à 5 joueurs ou plus = tête et points, prénom dessous, sans défiler ; sous 480 px la barre ne montre que le
  code ; les jeux d'action ont aussi `neuf: true` et mettent équipes, spectateur et fin dans `monde(…)` à côté de la manette (`room.local` = corail) ; `.tv-rapide` centre la question des jeux de rapidité à la télé ;
  `.cq-persos` / `.sl-tetes` ont `z-index: 0` (sinon les prénoms passent par-dessus l'aide). `local/jeux-locaux` vérifie que tous les jeux sont `neuf`.
- `barreTemps(g)` : la barre du temps, `set(fin, durée)`.
- **Piège** : avant de créer une classe CSS au nom courant (`.pile`, `.mot`…), vérifier qu'elle n'existe pas déjà ailleurs (`git grep`) : elles servaient aux fenêtres et à l'enveloppe.
- **Et si, Cap, Action ou vérité** (`js/defi-vue.js` : morceaux partagés ; `js/online/cartes.js` ; Action ou vérité sur un seul téléphone `js/games/action.js`) :
  `scene()` = celui dont c'est le tour debout dans la lumière, et la tête du suivant (« Ensuite », vue : `suiv`) ; au résultat, tampon, il saute ou fait la tête.
  `choixSorte()` = les deux cartes Action / Vérité à toucher (les spectateurs les voient sans pouvoir toucher), `carteDefi()` = la carte, qui se retourne. `.df` : téléphone
  debout l'un sous l'autre, écran couché = scène à gauche. Et si « sans parler » (`.df.ecrit`) : pas de scène, `reponses()` (sans les noms pendant le vote, puis la plus
  votée en premier ; `--f` rétrécit le texte à la télé). Télé : Et si à voix haute n'a pas de points, le classement y est caché (`sans-score` posé par `tvMount`).
  `carteDefi` met des espaces insécables devant « ? » et « ! » : un test qui compare le texte de la carte doit les remplacer. Test : `online/defis.test.cjs`.
- **Le Roi, Plus ou moins, Le Bus** (`js/cartes-vue.js` ; `js/online/paquet.js` : `monter` et `monterTele`, le même déroulé pour les trois, réglé par `ROI`, `PM`, `BUS` ;
  un seul téléphone `js/games/paquet.js` (`ecranLocal`, `joueurLocal`) et `js/games/roi.js`) : la `scene()` de `defi-vue.js`, puis une table gardée : `tableRoi` (paquet à toucher,
  carte, **verre du milieu** qui se remplit d'une couche par Roi ; sans alcool : les 4 couronnes seules), `tablePM` (file des cartes gagnées), `tableBus` (une carte par
  fenêtre, la tête avance dans l'allée). **La carte se retourne d'abord, le verdict tombe `TIRAGE` = 420 ms après** (`derouler` ; boutons `inert` pendant ce temps). Les cartes (`.pc`) sont tout en `em`,
  leur taille vient de `--h` (hauteur). Test : `online/paquet.test.cjs`.
- **Le Pendu, Petit bac** (`js/lettres-vue.js` : morceaux partagés ; `js/online/mots.js` ; un seul téléphone `js/games/pendu.js`, `js/games/petitbac.js`) :
  - **Pendu** : `scene()` (option `joie` : un nombre qui monte = le personnage saute) ; `feuillePendu()` = feuille de cahier, potence à l'encre (le dernier trait en rouge), lettres
    ratées barrées, le mot : une lettre posée n'est jamais refaite ; `clavier()` = touches de papier. Celui qui a choisi le mot le voit en pâle (`.cache`). `choixMot()` garde la saisie si le mot est refusé.
    Télé : la feuille en grand, sans clavier. L'écran couché = scène et feuille à gauche, clavier à droite.
  - **Petit bac** : `feuilleBac()` = une ligne par catégorie, cochée si ça commence par la bonne lettre ; STOP seulement quand tout est rempli (« Encore 3 cases »). Vue : `plein` (combien de
    cases chez chacun : têtes levées, « 2 sur 8 » à la télé ; **jamais les mots** avant la correction), `mes` (ses propres réponses, après un rechargement). Pendant l'écriture, `update` ne touche que les têtes.
    `correctionBac()` : vert 2 points, jaune 1, rouge refusée ; seul le chef touche. **Piège** : `letter-big` et `.kb` servent encore ailleurs (Boîte à outils, Wordle).
  - Test : `online/petitbac-pendu.test.cjs`.
- **La Bouteille, La roue des gages** (`js/tourne-vue.js` : morceaux partagés ; `js/online/hasard.js` : `ecrans(jeu)`, le même écran pour les deux jeux, au téléphone et à la télé ;
  un seul téléphone `js/games/bouteille.js`, `js/games/roue.js`) : `rondeBouteille()` = les têtes assises autour du tapis (gardées, un nouveau venu se glisse dans le cercle),
  `roueGages()` = roue de fête foraine en SVG (icônes, pas d'emojis), la tête de celui dont c'est le tour au milieu (en Local, elles défilent) ; on touche l'objet ou on le lance du doigt (`geste`).
  `resultatRoue` = phrases et carte. Tout l'objet est en `em` (20em de large), sa taille `--d` : au téléphone debout, la place que laisse la carte. Test : `online/bouteille-roue.test.cjs`.
- **Wordle, Morpion & Puissance 4** (`js/grille-vue.js` : morceaux partagés ; `js/online/mots.js` ; un seul téléphone `js/games/motmystere.js`, `js/games/morpion.js`) :
  - **Wordle** : `courseMots()` = la tête de chaque adversaire et sa petite grille en couleurs (jamais de lettres ; à la télé, personnages debout jusqu'à 4 joueurs, 2 rangées au-delà), `grilleMots(n)`
    (cases en papier qui se retournent), `clavierMots()` (touches du Pendu, qui prennent les couleurs ; `stop()` pour le clavier de l'ordinateur), `finMots()` (qui a trouvé, le mot sur ses cases). Une
    seule ligne de texte (`.mm-info`) : l'essai en cours, ou la raison d'un refus. Taille des cases `--t`, place prise par le reste `--r`. Vue : `time` ajouté.
  - **Morpion & Puissance 4** : `duel()` = les deux joueurs face à face (personnage, signe, points, ce qui se passe), le plateau de `js/morpion-vue.js` entre eux, ceux qui attendent (`file`) ; écran
    couché et télé : un joueur de chaque côté. La télé monte le même écran (`mount(root, g, true)`). Le fond des trous du Puissance 4 est clair (un jeton jaune se perdait sur le jaune de la télé).
  - Test : `online/wordle-morpion.test.cjs`. **Piège** : dans `mp.cjs`, le clavier de l'ordinateur tape chez tous les joueurs à la fois : toucher les touches de l'écran.
- **Yam's, Memory** (`js/plateau-vue.js` : morceaux partagés ; `js/online/plateau.js` ; un seul téléphone : `hotseat` de `js/games/plateau.js`, le même module, `g.ici` = corail) : `tablee()` =
  têtes, noms, points, celui qui joue mis en avant ; `ecranPlateau()` ; `sansScore` (la tablée ou la feuille remplacent le classement de la télé).
  - **Memory** : `memBoard` ; une paire trouvée reste visible puis **s'envole vers la pile de celui qui l'a gagnée** (`.mc-vol`, `ARRIVEE`), sa place reste vide (`.parti`) ; les points montent à l'arrivée ; podium après la
    dernière paire. Le joueur qui part pendant son tour : `onLeave` passe au suivant (avant, la partie restait bloquée). Vue : `order`, `dernier`.
  - **Yam's** : `pisteDes()` (dés gardés, un dé gardé descend ; posés avant le 1er lancer : les toucher lance ; belle combinaison tamponnée), `feuilleYams()` = **une seule feuille à la fois**, celle de celui qui joue, ou celle
    qu'on choisit en touchant une tête (jusqu'au tour suivant) ; chaque case libre montre ce qu'elle rapporte. `tableYams()` = toutes les feuilles (télé, fin).
  - Test : `online/yams-memory.test.cjs`. `online/plateau.test.cjs` a ses 3 écrans côte à côte dans une page large : y toucher par `dispatchEvent('click')`.
- **Bataille navale** (`js/bataille-vue.js` ; `batailleOnline` de `js/online/plateau.js`, le même écran au téléphone, à la télé (`mount(root, g, true)`) et contre le téléphone : `js/games/plateau.js` fait tourner le module avec le téléphone
  comme 2e capitaine) : le `duel()` de Morpion autour de deux `mer()` gardées. Bateaux en SVG, coque à la couleur du capitaine (`--coque`). Avant la bataille on **glisse ses bateaux, on les touche pour les tourner** (action `bouge`, vérifiée par
  `deplacerBateau`). Un tir tombe (`CHUTE`), **puis** le texte, le son et les personnages suivent. Coulé = l'épave apparaît chez tous (`bateauxCoules` : d'après les tirs seulement, aucun secret) et le bateau est barré (`resteFlotte`). Taille d'une mer : `--s`.
- **Perudo** (`js/perudo-vue.js` ; `js/online/menteur.js`) : `annonce()`, `gobelet()` (secoue, se lève, on le touche pour cacher ses dés), `choixAnnonce()` (jamais d'annonce trop basse : le nombre monte tout seul). « Menteur ! » : `derouler` (téléphone et télé)
  retourne tous les dés (`tableDes`), les compte un par un (`compte`), puis le verdict ; à la dernière manche, le podium après. **Il a maintenant un écran télé** (dés face cachée ; `rolls` ne part qu'à la révélation). État : `sortis` (ordre des éliminés).
  - Test des deux : `online/bataille-perudo.test.cjs`.
- **Wavelength, Timeline** (`js/cadran-vue.js` ; `js/online/soiree.js` ; un seul téléphone `js/games/soiree.js`) : `cadran()` = aiguille tournée au doigt (un `input range` invisible, `.wl-range`, garde le clavier et les tests),
  volet qui s'ouvre (`VOLET`), **puis** têtes et points ; la cible ne part qu'à celui qui donne l'indice, et à tous à la révélation. Timeline : `sortList` dans `.fr`, frise de la télé `friseTele()`. **Les points ne sont ajoutés qu'à la
  révélation** (`ordReveal`) : avant, le score disait déjà qui avait tout juste.
- **Chifoumi, Simon** (`js/mains-vue.js` ; Simon : `js/online/live.js`, `js/games/sequence.js`) : `mains()` = la main de chacun à la couleur de son personnage, poings qui battent (`compter`) puis s'ouvrent ; avant, on voit qui a choisi (`prets`), jamais quoi.
  `simon()` = le disque, gardé toute la partie. Test des quatre : `online/quatre.test.cjs`.
- **Heads Up!, Ni oui ni non** (`js/oral-vue.js` : `ecranFront`, `ecranNioui`, le même écran au téléphone, à la télé (`tele: true`) et, pour Ni oui ni non, sur un seul téléphone ; `js/online/oral.js` : `monter` / `monterTele`) :
  la `scene()` de `defi-vue.js`. Heads Up! : la carte « ? » est posée sur le front du personnage (`.or-front`) ; `pioche` d'`equipes-vue.js` : ceux qui font deviner lisent le mot, celui qui devine et la télé voient
  passer les mêmes cartes face cachée (vue : `last` = sort de la dernière carte, jamais son mot). Ni oui ni non : question dans la bulle de celui qui interroge (il la touche = la suivante), gros buzzer rouge.
- **Herd Mentality** (`pre()` de `js/troupeau-vue.js`) : tout le monde dans le pré, coché quand il a répondu (jamais quoi) ; à la révélation **chacun court rejoindre ceux qui ont écrit pareil** (mêmes éléments déplacés, Web
  Animations), moutons noirs à part. Plus de 6 joueurs (10 à la télé) = têtes seulement.
- **Deux vérités** (`anecdotes()`, `vides()`, `devoiler` de `js/online/tour.js`) : celui qui raconte écrit sur trois papiers et touche l'étiquette « Vraie » de celle qu'il invente ; à la révélation, d'abord les têtes de ceux qui
  ont voté, puis (1,5 s) les tampons. Vue : `pres` (qui a voté). Test des quatre : `online/paroles.test.cjs`.
- **Patate chaude** (`table()`, `meche()`, `grosseBombe()` de `js/patate-vue.js`) : les joueurs derrière et devant la carte du thème (moi devant), la bombe (`js/bombe.js`) saute de l'un à l'autre ; quand je l'ai, **je touche quelqu'un
  pour la lui lancer** (ou le gros bouton = le suivant). Le temps qui reste n'est jamais montré : elle rougit et le tic-tac accélère. Plus de 8 joueurs = têtes plus petites (`data-n`).
- **3 en 5 secondes** (`ecranCinq` de `js/oral-vue.js`, aussi sur un seul téléphone : `ici`) : on touche le gros chrono rond pour partir ; puis les autres jugent (vue : `faits` = qui a jugé ; `votes` seulement au résultat).
- **Dans sa tête** (`pensee()`, `trouveurs()` de `js/tete-vue.js`) : la liste est dans la bulle de pensée du joueur désigné ; à la révélation les cartes glissent et les têtes de ceux qui avaient juste s'y posent (`sortList` accepte un
  élément comme étiquette).
- **Qui suis-je** (`papiers()` de `js/tete-vue.js`) : un papier sur le front de chacun, le mien dit « ? ». **Il a maintenant un écran télé** : `view(…, TV_PID)` ne donne que les identités de ceux qui ont fini. Un nouveau venu reçoit une identité
  (`qsjEntre`). Sans parler : tant qu'on n'a pas répondu, seule la question est montrée. Test des quatre : `online/tete-bombe.test.cjs`.
- **Réflexes, Couleurs pièges** (`js/vite-vue.js` ; `js/online/live.js` ; un seul téléphone : `js/games/duel.js` (Réflexes à deux, face à face), `js/games/couleurs.js` (chacun son tour)) : `feu()` = le grand
  bouton (`data-e` : attends, vert, tot, fait), `encre()` = le mot sur une carte **encre foncée** (les couleurs s'y lisent toutes) et les touches, `exemple()` pendant le 3-2-1, `arrivee()` = les lignes de résultat (barres). **Les deux ont
  maintenant un écran télé** ; Réflexes y donne `goAt: 0` (la télé ne sait pas quand le vert arrive). Vue : `faits` (qui a fini).
- **Pour ou contre** (`debat()` de `js/debat-vue.js`) : les deux orateurs face à face, celui qui parle a la bulle ; **on vote en touchant son camp** ; avant le résultat, on voit qui a voté (têtes), jamais pour qui. Vue : `time`.
- **Chwazi** (`tirage()` de `js/hasard-vue.js`) : on garde le doigt sur le rond ; une lumière court d'un personnage à l'autre puis s'arrête sur celui que **l'hôte** a tiré (le nom n'est écrit qu'à l'arrêt, ≈ 4 s) ; ordre = numéros,
  équipes = `groupes()`. Un seul téléphone (`js/games/doigt.js`) : un personnage par doigt.
- **Boîte à outils** (`outils()`, même fichier) : cinq onglets que le chef choisit pour tous ; sur un seul téléphone, `js/games/outils.js` fait tourner le module en ligne dans la feuille blanche (points gardés). Le texte de la pièce est dans `.otl-dit`
  (les deux faces sont toujours dans la page). Test des cinq : `online/derniers.test.cjs`.
- Tests : `online/partie.test.cjs` ; `tests/lib/lisible.cjs` (`defauts` : contraste et débordement, partagé avec `avant-partie`).

## La majorité (`js/online/majorite.js`, `js/majorite-vue.js`, `js/games/majorite.js`, `js/data/majorite.js`)
- Vrais sondages, 2 modes (`deviner` = points, `avis` = sans points : pas de classement à la télé).
- **Télé** (26 décembre 2026, « l'affichage du mode télé est dégueulasse » : cartes écrasées, textes l'un sur l'autre) : la taille du texte suit aussi
  la hauteur (`min(1em, 1.9vh)`), les cartes ne rétrécissent jamais sous leur texte, le pourcentage n'est écrit **que dans la barre**, « Majorité »
  est posé sur le bord de la carte, plus de 6 joueurs = têtes sans prénoms. Espacer par `gap`, pas par des marges (vieux.js les confond). Test : `online/tele-jeux`.

## Salon en ligne : le chef lance, les autres votent
- **Refait le 22 décembre 2026** (demande de l'utilisateur : « adapter au nouveau design », « mettre l'accent sur le salon avec les
  personnages ») : même monde que l'accueil (feuille menthe, ou **jaune** quand la télé a créé le salon : `.sal[data-m]` ; cartes blanches,
  Fredoka, couleurs fixes). **La pièce des personnages prend toute la place libre** et **rien ne défile** (`.screen:has(.sal)` =
  hauteur de l'écran). `renderLobby` de `room.js` : `.sal` > `.sal-piece` (pièce, enseigne, aide, boutons) + `.sal-table` (puces, loupe,
  cartes, barre du bas). Styles « Salon en ligne » de `css/jeux.css`. Ordinateur : barre du bas à droite des puces ; téléphone couché :
  pièce à gauche, jeux à droite ; pièce très basse (`@container (max-height: 250px)`) : boutons sans texte, enseigne sans QR code.
- **Dans la pièce** : le **code suspendu au plafond** (`.sal-enseigne` > `.room-code`, QR code dessus sur grand écran ; chez tous les joueurs,
  mais pas avec une télé, qui l'affiche déjà) ; le toucher ouvre « Inviter » (`inviter()` : QR code et code en grand, partage du lien,
  ligne télé `.tv-hint`). **Bulle au-dessus de chaque tête = le jeu demandé** (`bulle` de `creerPlace` ; chez le chef : le jeu
  choisi) ; la toucher ouvre sa fiche. En bas : « Mon personnage » (`.pl-moi`) et « Sans parler » (`.sal-muet`, bouton chez le chef,
  simple mention chez les autres) ; `reserve()` de `creerPlace` garde cette bande libre. L'aide (`.pl-aide`) s'efface au premier toucher ou après 9 s.
- **Les jeux** : une rangée de cartes `.sal-carte[data-id]` (`.sal-jeux`, tenues en main : `eventail()`), triées par **puces** (`.sal-envies [data-e]` :
  Tous, « Demandés n » s'il y a des votes, Spécial télé, Seulement en ligne, puis `ENVIES` / `NOMS_ENVIES` de `rangees.js`, partagées avec
  l'accueil ; `groupesSalon`, `pickList`). **Loupe** = tous les jeux d'un coup avec la recherche (`voirTout`, `.sal.tout` : la pièce laisse sa place).
  Images des cartes : `js/carte-jeu.js` (`vitre`, `couleursCarte`, `affiner`, partagé avec l'accueil). Jeu qui demande plus de joueurs que de
  connectés : pastille « n+ » (`.sal-manque`), la carte n'est plus pâlie (seul dans le salon, tout était délavé).
- **Une carte touchée s'ouvre d'abord en fiche** (aussi en TV Mode ; `ficheVue`, `montrerFiche`, `cacherFiche` de `js/rangees.js`, `.loc-fiche` :
  feuille blanche plein écran au téléphone, grande carte devant le salon en paysage) : votes, nombre de joueurs **en ligne**
  (`joueursEnLigne`), règles repliées, « Dans le même esprit ». `ficheSalon`, `paintFiche` (boutons refaits seulement si leur contenu change,
  `cle`), `fermerFiche(vite)`. Diep.io et Slither.io gardent leur menu plein écran. Retour ou Échap : fiche, puis « tous les jeux ».
- **Le chef** (`room.host`) : le jeu dont il ouvre la fiche devient le jeu choisi (`lobby:pick`) ; il le lance par la fiche ou la **barre du
  bas** (`.lobby-bar` : image, nom, ⚙️, « Lancer » ; seul ou s'il manque du monde : « Inviter »). **Les autres votent** dans la fiche
  (`lobby:vote`) : `room.votes` { pid: jeu }, pastilles avec l'initiale sur les cartes (`.sal-votes` > `.sal-av`, `pastille`), votes effacés au
  lancement ; leur barre dit leur vote et le choix du chef (`.pick-info`). **Retirer un joueur** : voir « Partir, s'absenter, être retiré ».
- **Règle d'or** : cartes, puces, barre et bulles sont gardées d'un `update` à l'autre ; `updatePicker` ne refait que ce qui a changé
  (`enviesCle`, `barCle`, `paintTile`, `paintVotes`).
- **Sur la télé** (`renderLobby` de `tv.js`, même jour, demande de l'utilisateur) : même monde (`.tv.salon`, jaune, ou menthe pour un salon créé par
  un téléphone : `data-m`). La pièce prend tout l'écran, **sans classement à droite** (caché : tout le monde est dans la pièce) ; enseigne
  suspendue avec le QR code et le code (`.tv-enseigne`, `.tv-bigcode`, `.tv-bigqr` ; plus petite dès qu'un joueur est là, `.peuple`), bulles des
  jeux demandés, en bas le prochain jeu (`.tv-next`) et les 4 jeux les plus votés en cartes avec leur nombre (`.tv-vote`), « n joueurs » et
  « Sans parler » en haut. Rien n'y dépend de `:has()` ni des unités `cq…` (vieilles télés ; `@supports` de repli pour `.nv-vit img`).
- `g.isHost` (dans `mount` des jeux) = **est le chef** (`room.host === me.pid`), pas « cet appareil fait tourner la partie ».

## Accueil : images des jeux (style « autocollant »)
- L'utilisateur **n'aime pas les emojis** (« ça fait trop IA ») : plus d'emojis 3D sur les cases, ni dans l'interface. Il veut
  des dessins **colorés et stylés** (les silhouettes toutes blanches étaient trop fades, certaines « ridicules » : éviter les
  visages et les dessins qu'on ne reconnaît pas en petit).
- Chaque carte de l'accueil (`.nv-carte`, dessin centré et agrandi grâce à `js/cadres.js`) et du salon (`.sal-carte`) : l'image `img/jeux/<id>.webp` (fond transparent, 540 × 360) = des
  **autocollants** : chaque dessin est coloré (dégradé clair → couleur), entouré d'un **épais liseré blanc** et posé avec une ombre
  douce, sur le dégradé du jeu (`gameColors`, donc le thème). En CSS : lumière douce en haut à droite, **trame de points** qui
  s'efface vers la gauche et liseré clair (`::before`), voile sombre en bas, **nom incrusté en bas à gauche**. **Pas de description.**
  Case 3:2, pastilles en haut à gauche (l'étoile favori est dans la fiche).
- Composition de chaque image dans `scripts/images/scenes.mjs` (repère 300 × 200, élément principal vers (206, 90) en grand,
  éléments plus petits autour ; garder dégagés le bas à gauche (nom, parfois sur 2 lignes), les pastilles en haut à gauche
  (jusqu'à x ≈ 160 avec « 4 niveaux ») et le coin en haut à droite (x > 262, y < 36 : badge des votes dans le salon)) :
  silhouettes de **game-icons.net** (CC BY 3.0, copiées dans `scripts/images/icons/<nom>.svg`, crédits dans `CREDITS.md`,
  dans les réglages et le README) et dessins faits dans `gen-images.mjs` (liste ci-dessous).
  **Couleurs** (constantes en tête de `scenes.mjs`) : choisir une couleur **vive** qui ressort sur la case, **jamais de beige ni
  de gris clair** (l'utilisateur, décembre 2026 : « évite le beige avec du blanc, on voit à peine l'icône » : le dessin se fond
  dans son liseré blanc), et **jamais blanc pour une silhouette** ni pour un dessin qui a des détails (dés, livre…) : ses trous
  sont remplis de blanc par le liseré, les détails disparaîtraient. Le blanc seulement pour un objet blanc dessiné avec ses
  détails en couleur (carte, feuille du Petit bac, curseur, classement, bulle). Puis
  `node scripts/gen-images.mjs <id>` : dessin dans Chromium (Playwright), compression WebP par Pillow (~20 Ko par image).
- **Chaque jeu a ses propres dessins** (demande de l'utilisateur, décembre 2026 : « trop de designs qui se répètent », tuiles
  de lettres sur 5 jeux, cartes sur 3, flamme, bulle, pouces, coches, couronne, cerveau, chrono sur plusieurs) : une
  silhouette ou un dessin de `gen-images.mjs` ne sert qu'à **un seul jeu**, et les compositions varient (pas toujours
  petit / grand / petit). Dessins faits pour un jeu : `slider` (Curseur), `ranking` (Dans sa tête), `timeline` (Dans
  l'ordre), `postit` (Qui suis-je), `memtiles` (Memory), `buzzer` (Quiz), `stamp` (Vrai ou faux), `scorecard` (C'est un
  10), `ttt` + `token` (Morpion), `sheet` (Petit bac), `bubble` (Bon Mot), `gallows` + `blanks` (Pendu), `wgrid` (Mot
  mystère, cases sans lettres), `burst` (Duel), `simon` (Séquence), `ripples` (Qui commence), `ban` (Ni oui ni non), `hexmap` (La conquête : carte d'hexagones),
  `tile` (Anagrammes seulement), `card` + `arrow` (Plus ou moins seulement), `word` (Couleurs pièges seulement).
  `unit/images.test.mjs` refuse un motif partagé et une silhouette inutilisée dans `scripts/images/icons/`. Nouveau
  jeu : prendre une silhouette encore libre ou ajouter un dessin. Pas de blanc sur un dessin fait de traits fins
  (lettres, tirets) : le liseré blanc les empâte (lettres du Pendu en jaune).
- Élément `blob(x, y, taille, { pose, mood, f })` : un bonhomme de Dans la foule (dessin de `js/foule-art.js`, chargé dans la page par
  `gen-images.mjs`), poses `stand`, `walk`, `push`, `down`.
- Silhouette pas encore copiée : récupérer le paquet `@iconify-json/game-icons` (commande en tête de `gen-images.mjs`) et relancer
  avec `ICONS_JSON=…` : le dessin manquant est copié dans `scripts/images/icons/`.
- **Regarder le résultat** (capture d'écran des cartes de Local) avant de publier. `unit/images.test.mjs` vérifie une image par jeu.
- **Mise à jour légère** : `gen-sw.mjs` met dans `ASSETS` de `sw.js` l'**empreinte de chaque fichier** (`{ url: SHA-256 sur 16
  caractères }`). À l'installation d'une nouvelle version (`installApp`), un fichier dont l'empreinte n'a pas changé est
  **recopié de l'ancien cache** ; seuls les fichiers modifiés sont retéléchargés (avant : les ~5,7 Mo à chaque mise à jour).
  Les empreintes réellement en cache sont notées dans le cache lui-même (`./__empreintes__.json`) ; un fichier reçu qui ne
  correspond pas à son empreinte (site en cours de publication) est gardé mais noté `null`, donc retéléchargé la fois suivante.
  Testé par `local/sw.test.cjs`.
- Service worker : `img/` a son propre cache (`IMG_CACHE`, versionné sur les images seulement ; `vendor/3d/` et `assets/sons/` aussi, `LIB_CACHE`), les images ne sont donc pas
  retéléchargées à chaque mise à jour de l'appli. Testé par `local/sw.test.cjs`.

## Mode « Sans parler » (`js/silent.js`)
- Pour jouer à distance ou en silence. Réglage `settings.silent` (`isSilent`, `setSilent`), activable dans les Réglages et dans le
  salon (le chef : `lobby:silent` → `room.silent`, diffusé à tous et à la télé ; refusé pendant une partie ; votes et choix d'un jeu
  caché retirés). **Petit bouton rond** `silentBtn` (accueil à côté de ⚙️ ; dans une feuille : puce « Sans parler ✕ » parmi les envies ; rose quand le mode est
  activé, `aria-pressed`) : l'utilisateur ne trouvait pas le mode quand il n'était que dans les Réglages. Bandeau `.silent-bar` sur
  l'accueil (« Désactiver »). Icône du mode = **🔕 → bulle barrée** (`chat-circle-slash`) dans tous les textes du
  mode ; 🤫 reste l'icône des secrets des jeux (Pendu…).
- **12 jeux cachés** (`SILENT_HIDDEN` / `SILENT_HIDDEN_ONLINE`) dans Local (`localGames()`, favoris, joués récemment, au hasard), dans
  le bandeau de l'accueil, et dans le salon (cases cachées par `updatePicker`, votes ignorés, `startGame` refuse) :
  Sur le front, Ni oui ni non, Mime, Chapeau, Patate chaude, 3 en 5 s, Pour ou contre, Roi, Bouteille, Roue,
  Cap, Action ou vérité. Il reste 49 jeux sur 61 (40 dans Local).
- **5 jeux adaptés** (`SILENT_ADAPTED`) : `startGame` (`room.js`) ajoute `silent` aux réglages, le jeu lit `st.silent` et le renvoie
  dans `view` (`v.silent`). Undercover, ex-L'Imposteur (indices écrits à tour de rôle), Qui suis-je (question écrite + boutons Oui/Non),
  Mots interdits (`eq-mi` : indices filtrés par `usesWord`, réponses vérifiées par `matches`), Et si (`cartes.js` : réponses
  écrites, vote anonyme), Loup-garou (`loupmuet.js` : l'appli est le meneur,
  le chef joue aussi, nuit/jour/chasseur automatiques, messages écrits). Écrans télé : Mots interdits (indices écrits), Et si
  (réponses une fois dévoilées, `reponses()` de `js/defi-vue.js`), Loup-garou (`silentTv`).
- Sans `silent`, ces jeux restent **exactement** comme avant. Un jeu ajouté qui oblige à parler : l'ajouter à `SILENT_HIDDEN(_ONLINE)`
  ou lui faire une version écrite (et l'ajouter à `SILENT_ADAPTED`), sans oublier les nombres dans `README.md` et les tests.
- Outils (`kit.js`) : `textForm` (champ + bouton à créer **une fois** par écran), `patchChildren(parent, parts)` (remplace
  `replaceChildren` sans déplacer le champ : le texte tapé et le clavier restent ouverts quand l'écran se met à jour), `usesWord`
  (mot ou mot de la même famille présent ? un mot de 2 lettres, comme « Or » : seulement le mot exact), `clueList` (bulles « Prénom : texte »).

## Essayer avec des bots (`js/bots/`, page `#/bots`)
- Demande de l'utilisateur (22 décembre 2026) : tester chaque jeu avec des bots, et choisir leur réseau (Wi-Fi ou 4G). Aucun lien dans les menus.
- `page.js` : réglages (je joue / cet écran est la télé, nombre, réseau), puis un salon normal ; `brancherSalon(fn)` de `room.js` donne l'hôte.
  Bouton 🤖 pendant le salon : réseau de chaque bot, ajouter / retirer, lancer n'importe quel jeu (coché une fois essayé). Ce salon n'est pas
  enregistré (`hote.sansSauvegarde`) : un rechargement le ferme.
- `bot.js` : un bot = un joueur sans écran (`hello`, `ping`, `act`) branché sur `Host.attach` ; `reseau.js` : **réseau simulé** (`RESEAUX` :
  Wi-Fi 8-30 ms, 4G 45-100 ms, 4G faible 150-260 ms traitée comme le relais, avec accrocs ; chiffres à nous, pas des mesures) ; il ne
  ralentit pas l'écran de la personne.
- `cerveaux.js` : ce que fait un bot dans chaque jeu, d'après sa vue (`CERVEAUX`, `COMMANDES` pour les jeux en temps réel) ; pour les réponses
  il regarde l'état de l'hôte et « sait » une partie du temps. **Un nouveau jeu en ligne : lui ajouter son cerveau** (sinon les bots ne font rien).
- Tests : `unit/bots-reseau.test.mjs`, `online/bots.test.cjs` (≈ 6 min : tous les jeux, puis tous à la télé avec seulement des bots).

## Icônes, pas d'emojis (`js/icons.js`)
- Le code garde ses emojis dans les textes (« 🎯 Au tour de Bob », `emoji: '🎲'` des jeux, niveaux, thèmes…), mais **à l'affichage
  ils deviennent des icônes SVG** (Phosphor Icons « fill », MIT ; quelques silhouettes game-icons.net, noms `gi:…`) de la taille et
  de la couleur du texte (`.ic`, 1.15em). C'est fait automatiquement par `h()`, `append()`, `replaceChildren()`, `prepend()`
  (`js/ui.js`), le HTML des règles (`html:` → `iconify`) et **`setText(el, texte)`** : **ne jamais écrire `el.textContent = '…🎯…'`**
  (l'emoji resterait), utiliser `setText`. Comparer un texte déjà affiché avec `textContent` ne marche plus s'il a des emojis :
  garder la dernière valeur dans une variable (exemple : `tvSay`).
- Table emoji → icône : `scripts/icons-map.mjs` (« nom#couleur » pour une icône colorée : équipes 🔴🔵, médailles). Un emoji absent de
  la table reste un emoji : l'y ajouter, puis `node scripts/gen-icons.mjs` (paquets à récupérer : commande en tête du script) →
  `js/icons-emoji.js` (table + dessins des icônes de l'accueil, `PREMIERES` du script) et `js/icons-data.js` (tous les autres dessins,
  chargé en fond par `icons.js` : une icône demandée avant est créée vide puis dessinée à l'arrivée, `iconsReady`). Une icône
  ajoutée à l'accueil : l'ajouter à `PREMIERES`. `icon('nom')` crée une icône directement.
- **Emojis qui font partie du jeu = gardés** : conteneurs `KEEP` de `js/icons.js` (`.keep-emo`, `.emoji-big` des Émojis mystères,
  `.mc-front` du Memory, mains du Chifoumi…). Pour du contenu fait d'emojis, mettre la classe `keep-emo`.
- Tests : le texte d'un bouton n'a plus d'emoji (`getByRole('button', { name: 'Lancer la télé' })`, pas `'▶ Lancer la télé'`), ni
  `innerText` (« 3 » et non « 👤 3 »).

## Ajouter un jeu en ligne
Créer un objet dans un fichier de `js/online/`, puis l'ajouter à `ONLINE_GAMES` dans `js/online/games.js`.
```js
export const monJeuOnline = {
  id: 'monjeu', name: 'Mon jeu', short: 'Phrase courte pour le salon', emoji: '🎯', minPlayers: 2,
  defaults: { rounds: 5 },
  settingsForm: (st, set) => /* éléments h() ; set({ rounds: 7 }) */,
  init(room, st, api) { return { gid: uid(), st, phase: 'play', round: 1 }; },  // état de l'hôte
  action(room, s, pid, a, api) { /* a = ce qu'un joueur a envoyé ; true = renvoyer la vue à tous */ },
  tick(room, s, api) { /* toutes les 250 ms chez l'hôte (minuteurs) ; true = renvoyer */ },
  // Facultatif, jeux en temps réel : frame(room, s, dt, api) à chaque image chez l'hôte (true = renvoyer, sur un événement
  // seulement) ; tvOnly: true = jeu réservé au TV Mode (voir « Jeux réservés au TV Mode ») ; tele: true = pensé pour la
  // télé (groupe « Spécial télé » du salon du TV Mode) mais jouable aussi en ligne sans télé.
  onJoin(room, s, pid, api) {}, onLeave(room, s, pid, api) {},   // facultatifs
  view(room, s, pid) { /* ce que voit CE joueur : ne jamais y mettre les secrets des autres */ },
  mount(root, g) { return { update(room, view) {}, destroy() {} }; },
  // Facultatif : écran télé spécial (voir « Mode télé »). Sinon la télé montre l'écran commun.
  tv(room, s) { return this.view(room, s, TV_PID); },   // vue d'un spectateur (TV_PID de kit.js) : aucun secret
  tvMount(root, g) { return { update(room, tvView) {}, destroy() {} }; },
};
```
- **L'hôte fait autorité** : `init`, `action`, `tick` ne tournent que chez l'hôte. Les autres reçoivent `view(...)` et l'affichent dans `update`.
- `api` = `{ now, relay, sendTo, toastAll, flux, rapide, teles }`. Les scores sont dans `room.players[].score` (`addScore`).
  Jeux en temps réel : `flux(pid, msg)` = l'état du monde vers un autre appareil (joueur ou télé ; rien vers l'appareil hôte),
  par le canal rapide s'il est ouvert, sinon par la connexion normale ; `rapide(pid)` = en direct (sinon par le relais : en
  envoyer moins) ; `teles()` = pid des télés branchées sur le salon.
- Objet `g` passé à `mount` : `me` (pid du joueur), `isHost`, `send(action)`, `now()`, `nameOf(pid)`, `hostBar()` (boutons de l'hôte en fin de partie), `menu()` (menu de la partie : retour au salon, quitter), `pleinEcran()` (plein écran au toucher, promesse : accordé ? ; aussi en Online sans télé : `goFull(true)`),
  `partieLocale()` (jeux en temps réel : l'état de la partie si CET appareil la fait tourner, lu directement à chaque image ; `null` ailleurs),
  `hotseat` (vrai quand on se passe un seul téléphone : afficher le prénom au lieu de « Toi »).
- `js/online/kit.js` : `activePids`, `playerOf`, `addScore`, `oups` (le joueur s'est trompé : son personnage fait la tête), `isOn`, `nextOn` (joueur suivant connecté), `card`, `endScreen` (podium final, avec ses sons),
  **`cote(gauche, droite, { centre })`** (deux colonnes sur grand écran couché, voir « Écrans de jeu : petit PC, grand écran, téléphone »),
  `ranking(room, g)` (scores pour `podium`),
  `timerPill` (minuteur), `actBtn`, `waitHost`, **`drawNew(s, clé, éléments)`** : pioche une carte sans répétition d'une partie à l'autre
  (mémoire dans le téléphone de l'hôte). Toujours l'utiliser pour tirer du contenu en ligne, avec la même clé et la même forme d'éléments
  que la version locale (`makeDeck`) quand c'est possible : la mémoire est alors partagée (ex. `'jamais:soft'`, `'front:animaux'`, `'cinq'`).
- Fin de partie : `phase: 'end'` + `endScreen(room, g)` (le podium joue sa fête : pas de `sfx.fanfare()` en plus). Ajouter le jeu dans `tests/online/` (simulateur `mp.cjs`).

## Ajouter un jeu sur un seul téléphone
- Ajouter une entrée dans `GAMES` de `js/games/index.js` : `id`, `name`, `emoji`, `colors`, `desc`, `tags` (`'cartes'`, `'equipes'`, `'rapide'`…),
  `players`, `badges`, `rules`, `load: () => import('./fichier.js').then((m) => m.monjeu)`. Le module exporte `{ start(ctx) }`
  (`ctx.root`, `ctx.meta`, `ctx.open(...)`).
- **Plus de badge « Nouveau »** : la catégorie a été supprimée le 17 décembre 2026 (voir « Jeux retirés ») ; ne pas en remettre un sur un nouveau jeu.
- **Règles repliées, sur tous les jeux** : `rulesInfo(meta, titre, ...enPlus)` (`js/common.js`) = petit bouton « ℹ️ Info »
  qui affiche les règles seulement si on le touche (demande de l'utilisateur). Ne plus mettre de panneau `.panel.rules`
  ouvert sur l'écran de réglages d'un jeu (les panneaux pendant la partie, Petit bac ou Imposteur, restent).
  `local/jeux-locaux.test.cjs` vérifie que chacun des 60 écrans a un seul bouton « Info » et aucune règle affichée d'office.
- Écran de réglages : `avantPartie(ctx, onlineBanner(…), rulesInfo(…), réglages…, bouton)`. Mettre `onlineBanner(ctx, 'idEnLigne')` (`js/common.js`) sur l'écran de réglages (bandeau « 🌐 En ligne (recommandé) »). Jeux de cartes
  (`cardGame` dans `js/games/cartes.js`) : `online: 'idEnLigne'` (+ `onlineLabel` pour le texte du bouton). Ajouter une règle « <b>En ligne :</b> … ».
  S'il n'existe **qu'en ligne** : `load: () => import('./enligne.js').then((m) => m.launcher('idEnLigne'))`.
- **Image de la case** : composition dans `scripts/images/scenes.mjs`, puis `node scripts/gen-images.mjs <id>`.
- Mode « on se passe le téléphone » : `hotseat(ctx, moduleEnLigne, réglages, onExit)` dans `js/games/plateau.js` fait tourner un module en ligne
  localement, `g.me` = joueur dont c'est le tour, `g.hotseat = true` (exemples : Memory, Yam's).

## Jeux du TV Mode (`tvOnly`, `tele`) et jeux en temps réel (`frame`)
- Un jeu **`tvOnly: true`** (module en ligne et entrée du catalogue, avec `onlineOnly: true`) ne se joue que dans un salon créé par la
  télé (`room.tvHost`) : la télé fait tourner la partie et l'affiche, les téléphones servent de **manettes**. Salon : la case n'apparaît
  que dans le salon du TV Mode, en premier, avec le badge « 📺 Spécial télé » ; `startGame` refuse de le lancer ailleurs (message au chef).
  Sa fiche (`launcher(id, { tv: true })` de `js/games/enligne.js`) dit « Se joue en TV Mode » : « ▶ Lancer la télé » / « Je suis un joueur ».
  Pas de version sur un seul téléphone (exception à « chaque jeu existe aussi en local »).
- Un jeu **`tele: true`** (La course des radeaux, La conquête) est pensé pour la télé mais se joue **aussi en ligne sans télé** : dans le
  salon du TV Mode, il est dans « 📺 Spécial télé » (`specialTele` de `room.js`) ; dans un salon Online, dans « 🌐 Seulement en
  ligne ». Sa fiche (`launcher(id, { tv: 'aussi' })`) : « Se joue en ligne » puis « Ou en TV Mode ». (La conquête n'a plus cette fiche : elle a son écran Local, voir « La conquête », « En Local, seul contre des robots ».)
- **Temps réel** : un module avec **`frame(room, s, dt, api)`** est appelé à chaque image chez l'hôte (`Host.startFrames`, boucle
  `requestAnimationFrame`, démarrée par `tick` ; en pause quand la page est cachée). `frame` renvoie `true` **seulement sur un événement**
  (phase, poussée, fontaine…), jamais à chaque image : la vue n'est pas renvoyée en continu. Les entrées de manette (`{ type: 'mv', d }`)
  renvoient `false`. Le temps du jeu est celui du monde (`s.world.t`, secondes, avance avec `dt`) : pas de date, la reprise marche sans
  `shiftTimes`. La télé (même page que l'hôte en TV Mode) reçoit la vue **sans copie** : `tv()` donne `s.world` lui-même, que l'écran
  redessine à chaque image (`createScene` de `js/foule-art.js`) sans attendre de nouvelle vue.
- **Dans la foule** (`js/online/foule.js`, `js/foule-core.js`, `js/foule-art.js`) : une place (repère 1600 × 900) avec 4 fontaines et
  une foule de bonshommes tous pareils (`crowdSize(n)`, 20 à 36) ; chaque joueur en pilote un en secret (`s.who` : pid → numéro, jamais
  dans les bonshommes eux-mêmes). Les passants marchent à la **même vitesse** (`SPEED`), vont toucher les fontaines, ont les mêmes
  expressions… et **ne poussent jamais** (pousser démasque). But : toucher ses 4 fontaines dans l'ordre du téléphone (+3), faire tomber un
  joueur (+1, éliminé de la manche), dernier debout (+2), temps écoulé (+1 au plus avancé s'il est seul). Révélation des noms à chaque fin
  de manche, une couleur par manche. Manette : joystick qui se place sous le doigt (16 directions, redite chaque seconde ; sans nouvelles
  depuis 2,6 s le bonhomme s'arrête), bouton « Pousser » qui se recharge, clavier (flèches/ZQSD, Espace).
  Poussée : portée `REACH_X` × `REACH_Y` de `foule-core.js` (le plus proche, de préférence devant). Recharge (`s.cd`, en temps du
  monde) : 2,5 s, 4,5 s si on a fait tomber un passant, 1,2 s dans le vide (le téléphone dit « Dans le vide ! »). Une poussée
  encore en recharge renvoie au téléphone le temps qui reste (la télé peut avancer moins vite que l'horloge du téléphone).
- Les bonshommes viennent des dessins fournis par l'utilisateur (faits avec Gemini) : tête, corps, bras, jambe, yeux (ouverts, contents,
  en colère, sonnés) dans `SHAPE_D` / `EYE_D`. Ne pas les redessiner : animer les morceaux (ressorts = effet gélatine). Style voulu :
  bonshommes mous et dodus « genre Gang Beasts », **sans copier** les personnages de ce jeu.
- **La course des radeaux** (`js/online/radeaux.js`, `js/radeaux-core.js`, `js/radeaux-art.js`, décembre 2026) : le radeau 3D
  (« Jeu du radeau en 3D » plus bas) en **2D vu de dessus et en course**. **TV Mode ET Online** (13 décembre 2026, demande de
  l'utilisateur : « la rendre également jouable en mode online et non uniquement en TV Mode ») : voir « En ligne, sans télé ». Demande de l'utilisateur : une ligne de course par
  équipe, **colonnes côte à côte qui montent** sur la télé, chacune suit son radeau (le classement de côté de la télé est caché :
  `.tv-main:has(.rdx-tv-root)`) ; parcours court (1 à 3 min) le même pour tous, choisi par le chef ; obstacles lisibles de dessus ;
  **mêmes commandes que le 3D** (glisser à gauche / droite autour du bord, maintenir « Péter », fesses qui rougissent = jauge,
  bloqué toutes rouges) ; piques = le radeau éclate et revient au **dernier point de passage** ; après le 1er arrivé, les autres
  ont encore 45 s (`REGLAGES.apres`), puis podium des équipes (temps, ou % du parcours fait : option `label` du podium) et 3-2-1
  points à chaque joueur des 3 premiers radeaux (s'il y en a plusieurs, et pas à un radeau resté au départ).
  - **Équipes** (phase `equipes`) : le chef choisit le nombre de radeaux (`nb` : 1 à 4, 4 joueurs par radeau au plus,
    `equipesPossibles`), touche un joueur pour le passer à l'équipe suivante (`move`), « Mélanger au hasard » (`mix`), « C'est
    parti ! » (`go`, refusé si un radeau est vide). Par défaut chacun seul jusqu'à 4 joueurs (`equipesParDefaut`). Équipes
    gardées pour « Rejouer » dans `room.game.settings.equipes`. Nom d'une équipe : le prénom si le joueur est seul, sinon
    « Équipe rouge / violette / jaune / rose » (`EQUIPES`). Un joueur qui part pendant le choix des équipes : son radeau vide
    disparaît (`onLeave`) ; un nouveau venu va sur le radeau le moins rempli (`ranger`). Hippos : un de chaque sur un radeau, le premier change d'un radeau à
    l'autre (`hippoDe(k, i)`).
  - **Physique** (`pasRadeau`, pas fixe 1/60 s, au plus 5 pas par image) : mêmes chiffres que le radeau 3D, lus dans
    `js/radeau/config.js` (`REGLAGES` : pets, poids des joueurs, glisse, masse, résistance de l'eau 0,30, courant des toboggans,
    durée de l'éclatement) ; rotation par le poids décalé des joueurs, comme en 3D. Chiffres propres à la 2D : rebond des berges,
    `stale` (manette sans nouvelles 2,6 s = relâchée), `apres`, `max` (10 min). Événements de la course dans `w.ev` (`boom`,
    `plouf`, `point`, `arrivee`, `choc`), lus par le module (`s.evLu`, messages aux téléphones) et par la télé (sons).
  - **Parcours fous** (28 décembre 2026, demande de l'utilisateur : « bien plus de parcours, plus longs, plus drôles, plus fous ») : 11 de plus (La baignoire, Le pays des
    bonbons, La ferme en folie, La fête foraine, Le flipper géant, Les égouts, La cuisine en folie, Dans les nuages, Le manoir hanté, L'espace, Le grand n'importe quoi ; 420 à 1 100 m).
    `js/radeaux-fous.js` : un parcours = `suite(largeur, [bouts])` (`slalom`, `flipper`, `animaux`, `saut`, `tourbillon`, `portails`, `croix`…) : **en ajouter un = une nouvelle liste**.
    Nouveaux éléments (`REGLAGES.fous`, `pasRadeau`, `pousserChamps`, PROVISOIRES) : `champi` (rebondisseur), `tournis` (tourniquet mou), `file` (animaux qui traversent ; `tue` = hérissons),
    `turbo`, `saut` (le radeau vole, personne ne le dirige), `tourbillon` (`coeur` = trou noir), `vent`, `geyser`, `colle`, `portail` (bleu avance, orange recule). **Rien d'eux dans l'état** : tout
    vient de l'heure du monde et de la place du radeau (prédiction, flux et reprise marchent sans rien ajouter) : garder cette règle. **Piques blanches = ça éclate, rien d'autre.** Dessin :
    `DESSINS` (aussi utilisables comme décor) et `dessinerFou` (traits ET images). Choix du chef : une carte « Changer » ouvre une fenêtre, par niveau. Course au plus 15 min (`max`),
    `course(id).apres` = 45 à 90 s après le premier. Pilotes, seul : habile 1 min 50 à 5 min 40 ; maladroit 0 à 8 éclatements. **Pas essayés par de vrais joueurs.**
  - **Le volcan** : l'utilisateur, le 28 décembre 2026 : « la partie avec l'obstacle qui tourne est impossible » (grande croix au milieu d'un chenal de 11,5 m : aucun passage à côté, alors que le
    pilote passait). **Un pilote qui passe ne prouve pas qu'un humain passe** : une croix laisse toujours un passage libre (testé). Aussi : quart d'anneau lent (`arc`), barrières plus lentes (`periode`).
  - **Parcours au choix** (25 décembre 2026, demande de l'utilisateur : « ajouter différents parcours ») : `PARCOURS` de `js/radeaux-parcours.js` : La plage
    (facile, ≈ 1 min), Le canyon (moyen, celui d'origine, **chiffres inchangés**, par défaut), La jungle (moyen, courant partout), La banquise (difficile),
    Le volcan (très difficile), et « Au hasard » (tiré au départ, `auHasard` : jamais celui de la course d'avant). Écran des équipes : le chef touche une carte
    (`{ type: 'parcours', id }`, `s.choix`), les autres et la télé voient son plan (`planParcours(id)`, SVG). Gardé pour « Rejouer »
    (`room.game.settings.parcours`, `avant`). **Le parcours voyage avec le monde** : `w.parcours`, et `p` dans chaque `paquetMonde` (absent = canyon) ;
    `course(id)` le construit une fois, `avancee(l, course)` le demande : **ne jamais appeler `course()` sans id** dans le jeu. Dessin : `createPiste` suit
    `w.parcours` (`suivreParcours` : couleurs `c.couleurs`, décor `DECOR` de `radeaux-art.js`, images gardées oubliées) ; les obstacles qui tuent gardent
    leurs couleurs partout. **En ajouter ou en régler un** : le fichier des parcours, puis `node tests/outils/parcours-radeaux.mjs [id] --ou` (pilotes « habile »
    et « maladroit » avec le vrai moteur : temps, éclatements, où) ; `unit/radeaux-parcours.test.mjs` et `unit/radeaux-pilote.test.mjs` refusent un chenal qui se touche, un obstacle sur un point
    de passage ou un parcours infaisable. Mesuré, seul (5 courses au plus) : habile ≈ 56 / 161 / 95 / 125 / 139 s ; éclatements du maladroit ≈ 1 / 9 / 1,5 / 16 / 8
    (plage, canyon, jungle, banquise, volcan). Niveaux affichés et chiffres PROVISOIRES : **pas essayés par de vrais joueurs**, ni à plusieurs sur un radeau.
  - **Le canyon** (chemin de `js/radeau/chemin.js`) : slalom de bouées, couloir de
    rouleaux, toboggan au courant (point 1), bassin à la croix, lagune aux îlots et plaques à clous, rondin qui va et vient (le
    pendule du 3D vu de dessus), demi-anneau qui tourne, 2 portes de barrières (une de chaque berge), toboggan final, arrivée.
    Tout est PROVISOIRE : réglé au pilote automatique (≈ 1 min 40 à 2 min 40 seul, selon les morts) ; le rondin est le plus dur.
  - **Téléphone** : choix des équipes, puis la **manette plein écran** (`manette()` de `js/online/manette.js`, voir
    « Manette plein écran ») : joystick à gauche (glisser), « Péter » maintenu à droite (couleur du bouton = `couleurJauge`
    des fesses, anneau de jauge `--mt-k`, « Bloqué ! » qui tremble) ; pastille de l'équipe en haut (hippo `dessinerHippo`,
    point de passage, éclatés) ; « Prépare-toi » au départ, « Partez ! », messages de la course au milieu ; commandes pâlies
    une fois arrivés. Spectateur (pas dans une équipe) : pas de manette, une phrase. Envoi `{ type: 'c', x, p, n, q }` (n = nombre d'appuis : coup de pouce ;
    q = numéro d'envoi, ordre) par `g.vite` (canal rapide), au plus ~40/s en direct et ~11/s par le relais (`ecart` 25 ms en direct, 90 ms par le relais), redit
    chaque seconde. **Joystick progressif** (demande de l'utilisateur : « même quand je le bouge un peu, l'animal
    glisse un petit peu ») : zone morte 0,06, puis 0,08 → 1 sur une courbe douce (`MINI`, `GAMMA` de `manette.js`,
    pas de 0,02) ; plus de 2e zone morte dans `pasRadeau` (celle du radeau 3D, 0,2, s'y ajoutait). La jauge arrive en message privé (`api.sendTo` → `{ t: 'rdx', j, b }`, par douzièmes).
  - **Télé** : canvas (`createPiste`) redessiné à chaque image depuis `s.world` ; bandeau par colonne (équipe, point de passage,
    joueurs, éclatés, barre de progression avec tous les radeaux), chrono, « Fin dans … s », « Éclaté ! ». **Sons du radeau 3D**
    (`js/radeau/audio.js`, chargé à la demande : pets des fichiers de l'utilisateur, plouf, chocs, musique), éclatement silencieux
    tant que l'utilisateur n'a pas fourni de fichier. Télé branchée sur un salon Online : elle dessine le flux de l'hôte
    (`onMessage` de `tvMount` → `lecteurMonde`, `onMessage` de `createTvUi`) ; sons repris à chaque nouvelle partie (`v.gid`).
  - **En ligne, sans télé** (`v.tele` faux : pas de `room.tvHost`) : le **téléphone de l'hôte** fait tourner la course (`frame`,
    comme la télé) et envoie le monde aux autres (`envoyerFlux` : `api.flux(pid, { t: 'rdx-w', gid, q, m: paquetMonde(…) })`,
    toutes les `FLUX.direct` = 1/20 s en direct, `FLUX.relais` = 1/10 s par le relais (1/7 s quand au moins 2 appareils passent par le relais : contre-pression de l'hôte) ; SA ligne en entier, les autres en bref
    pour la barre d'avancée ; toutes en entier pour un spectateur ou une fois arrivé ; rien aux téléphones en TV Mode). Les
    télés branchées sur un salon Online (`api.teles()`) reçoivent aussi le flux (toutes les lignes). Chaque téléphone dessine
    la course **derrière la manette** (`fond` de `manette()`, canvas `.rdx-vue`) : l'hôte lit son monde (`g.partieLocale()`),
    les autres le flux lissé (`lecteurMonde` de `radeaux-core.js` : petit retard = écart entre paquets + gigue, interpolation,
    pas à travers un éclatement ou un retour, au plus 0,25 s sur sa lancée, tout oublié si le temps du monde recule : hôte
    repris d'une sauvegarde ; testé par `unit/radeaux-flux.test.mjs`). Son
    radeau seul en grand (`createPiste(cv, { haut })` avec `info.compact`, `voir: [k]`, `vue: 17` m, `cy` 0,6 ; 0,72 au départ
    pour que le compte à rebours passe au-dessus), barre d'avancée en bas ; arrivé : toutes les colonnes. Compte à rebours
    3-2-1 (`.mt-msg.num`), « Partez ! », chrono et point dans la pastille, « Fin dans … s » au milieu (une fois arrivé :
    place, temps et « fin dans … s » dans la pastille, rien au milieu), d'après le temps du monde affiché (`hudCourse`). Sons de son radeau (`creerSons(…, { musique: false })` : la musique sur 4 téléphones à la
    fois serait une cacophonie). Commandes un peu plus petites (`.mt.rdx-en-ligne`). Spectateur : toutes les colonnes dans la
    page (`.rdx-spect`). Le paquet a SON temps `t` (monde) : il voyage dans `m`, jamais étalé dans l'enveloppe (`t` = type du
    message). Tests : `vue.__course()` sur le canvas `.rdx-vue` (lecteur, colonnes, dernière image, sons).
  - **Prédiction du joueur** (21 décembre 2026, demande de l'utilisateur « Radeaux maintenant » après La conquête ; **seulement les téléphones qui ne
    sont pas l'hôte**, en ligne sans télé ; `predicteurRadeau()` de `radeaux-core.js`, `PREDICTION_RADEAU` : `rejeuMax` 3 s, `saut` 3 m, `lissage` 0,1 s,
    `silence` 1 s, `tempsLisse` 0,2 ; chiffres PROVISOIRES) : avant, le radeau d'un joueur était dessiné avec le retard du lecteur (0,1 à 0,5 s) + le
    trajet de ses commandes ; maintenant son téléphone **fait avancer SON radeau tout de suite** avec `pasRadeau` (tel quel, **une seule copie de la
    physique**) et les commandes qu'il vient d'envoyer, et se recale à chaque paquet. **L'hôte garde la vérité** (rien ne change dans la partie).
    **Accusé** : l'hôte ajoute à chaque `rdx-w` d'un joueur `a: { q, d }` (dernière commande reçue de lui, depuis combien de temps du monde ; rien pour
    une télé, rien s'il n'a rien envoyé) ; le téléphone note ses commandes (`predire.commande(x, pete, appuis, q, t)` dans `envoyer`), et à chaque paquet
    **repart de SA ligne** (`paquetLigne` donne tout) à l'instant `envoi de q + d` puis rejoue `pasRadeau` jusqu'à maintenant (**coéquipiers figés**
    tels que l'hôte les dit : `glisse`, `pete`). L'écart avec ce qui est dessiné se résorbe en 0,1 s ou d'un coup au-delà de 3 m (retour au point).
    **Les obstacles qui bougent sont dessinés au temps du monde où les commandes agiront** (temps de l'hôte + trajet aller, mesuré par l'accusé,
    `tOff` lissé) et non plus au temps retardé du lecteur (−0,1 à −0,5 s par rapport à l'hôte, +0,05 à +0,2 s maintenant) : ce qu'on voit est ce que
    l'hôte évaluera ; le compte à rebours et « Partez ! » suivent ce temps (avant le départ de l'hôte, `until` de la vue donne le départ prévu).
    **Jamais prédit** : un éclatement et une arrivée (le rejeu s'arrête **juste avant** la pique ou la ligne, `gele`, et attend l'hôte : on ne fait jamais
    éclater ni arriver son radeau à sa place) ; quand l'hôte dit « éclaté », on dessine **son** éclatement (`hote`, `boom` et `retombe` repris au moment où
    le téléphone les voit pour la première fois, pour qu'ils commencent comme chez l'hôte) ; arrivé : on dessine le lecteur (toutes les colonnes).
    **Pas de prédiction** (on dessine le lecteur, comme avant) : tant que l'hôte n'a rien accusé (ancienne version, rien envoyé encore), sans nouvelles de
    l'hôte depuis 1 s, trop en retard (> `rejeuMax`), monde reparti en arrière (partie reprise : on repart de zéro). Dans `mount` de `radeaux.js` :
    `mondeIci()` construit un monde dessiné (`monde`, réutilisé : les lignes du lecteur, la mienne remplacée par `predire.ligne()`, `t` = `predire.temps()`) ;
    le message privé `rdx` (jauge) est ignoré tant que `predire.suit()` (la jauge vient du radeau prédit : réponse immédiate du bouton) ; `predictionActive()`
    de `kit.js` (interrupteur partagé avec La conquête : `window.__prediction = false` ou la clé `ambiance:prediction` = `0`). **Mesuré**
    (`node tests/outils/prediction-radeaux.mjs`, vrai moteur + faux réseau ; **pas** un vrai réseau) : écart à ce que le joueur a demandé (médiane, radeau
    seul) direct très bon 0,39 → 0,00 m, direct mobile 0,79 → 0,13 m, relais 2,10 → 0,36 m, relais chargé 1,64 → 0,40 m ; **à deux, moins** (0,33 → 0,10,
    0,64 → 0,29, 1,45 → 0,60, 1,53 → 0,69 m : ce que fait le coéquipier pendant le trajet est inconnu de ce téléphone) ; **prévision** (le radeau dessiné
    comparé à l'état que l'hôte aura au temps annoncé) : écart moyen 4 à 9 cm, p95 11 à 30 cm ; recalage en cours p95 ≤ 0,16 m ; aucun saut brusque.
    **Piège de mesure** : comparer à un monde « oracle » (commandes sans délai) mélange la prédiction avec la divergence chaotique hôte / oracle après un
    rebond (queue p95 de 2 à 5 m sans rapport avec la prédiction) : regarder la médiane et la prévision. **Pas vérifié en vrai** : réseau, téléphones, vrais
    pouces, seuils `PREDICTION_RADEAU`. **Piège** : ce qui est dessiné n'est plus ce que l'hôte a (le radeau est jusqu'à ≈ RTT devant) ; un test qui lit
    la position dessinée passe par `.rdx-vue.__course().vu` (`vu.s`, `vu.t`) et `.prediction` (`etat()` du prédicteur : `actif, pret, utile, hote, gele,
    recus, recalages, sauts, ignores, sansAccuse, ackVu, trajet`), ou coupe la prédiction (`window.__prediction = false`). Tests : `unit/prediction-radeaux.test.mjs`,
    `online/radeaux.test.cjs` (Bob prédit, accusé dans son flux et pas dans celui de Chloé, l'hôte ne prédit rien, obstacles en avance sur le lecteur,
    interrupteur, éclatement vu par Bob puis retour au départ), `relay/direct.test.cjs` (accusé par le vrai PeerJS pour Bob, par le relais chiffré pour Chloé).
  - **Fluidité sur une vieille télé** (22 décembre 2026, « la course des radeaux saccade pas mal en TV mode sur une vieille télé ») : deux causes
    lues dans le code. (1) **Rythme** : la physique avance par pas de 1/60 s et on dessinait l'état du dernier pas : à 50 images/s (ou dès que la
    télé peine), une image sur cinq avançait du double. `draw` dessine maintenant à l'instant exact (`w.acc`, `avancer` : position + vitesse ×
    le reste, sur une copie ; `temps` aussi pour les obstacles) ; vaut aussi pour le téléphone hôte. (2) **Dessin** : tout le paysage était refait trait
    par trait à chaque image et pour chaque colonne. **Deux façons de dessiner, même image à l'œil** : `traits` (vectoriel, limité à ce qui se voit) et
    `images` (`js/radeaux-cache.js` : `creerTuiles` = sol, décor et chenal en carreaux de 512 px partagés par les colonnes, 40 au plus, un seul préparé
    d'avance par image ; `creerLutins` = radeau, hippos, obstacles). **Aucune n'est meilleure partout** : ici (dessin par le processeur) les images tournées
    sont ≈ 3 fois plus LENTES que les traits ; elles sont faites pour une puce graphique (**pas mesurable dans le bac à sable**). La télé tranche donc
    elle-même : `piste.calibrer(w, info)` au début du 3-2-1 (toile cachée, `getImageData` pour attendre la vraie fin du dessin), une fois par visite
    (`METHODE`, lisible par `.rdx-cv.__piste.etat()` : `methode`, `essai` en ms). Téléphones : `traits`. Dans les deux cas, bandeaux et grand message
    sont des images refaites seulement quand leur texte change. `html.lite` : plus de coins ronds autour de la course.
    Mesuré ici en `traits`, 4 colonnes, 1080 lignes : ≈ 12,8 → 9,9 ms par image. **Pas vérifié sur une vraie télé.** Un nouveau dessin
    qui ne bouge pas va dans `peindreSol` ; un nouvel obstacle doit marcher dans `dessinerObstacle` ET `poserObstacle`. Test : `online/radeaux-tele.test.cjs`.
  - `js/radeau/hippos.js` : `couleurJauge` et `teteHippo` (déplacés de `manettes.js` / `manette.js`, partagés avec la course).
- **La conquête** (`js/online/conquete.js`, `js/conquete-core.js`, `js/conquete-art.js`, 14 décembre 2026 ; règles et choix :
  `docs/conquete/SPEC.md`) : notre jeu de territoire (même principe qu'un jeu connu, **ni son nom ni son look** : refusé de
  le recopier, l'utilisateur a voulu « à notre sauce »). **TV Mode et Online** (`tele: true`). Chacun joue avec **son
  personnage** (`creerPerso`, la couleur de son territoire = celle de son personnage, ou la plus proche encore libre :
  `couleursTerritoires`, `PALETTE` sans blanc ni beige) sur une carte de **petits hexagones** (« pointe en haut », taille
  selon le nombre : `tailleCarte` ; on marche dans un rectangle entièrement couvert de cases, `ZONE` : les rangées
  décalées faisaient des « dents » au bord gauche et droit qui bloquaient le personnage qui longe le mur). Hors de sa zone, **sa traînée colore légèrement les cases** où il marche ; revenu chez
  lui, la boucle se ferme et tout ce qu'elle entoure est à lui (`fermer` : remplissage depuis le bord de la carte). Marcher
  sur la traînée d'un autre le fait perdre (territoire et traînée effacés), **sa propre traînée est sans danger**, il
  **revient 3 s plus tard** sur une petite zone neuve (19 cases) ; les personnages **se poussent**. Gagne le premier à
  **40 %** (réglage `but` : 25 à 75), **sans limite de temps** par défaut (`temps` : 2 à 10 min), **robots** seulement si
  on en met (`bots` : 0 à 6, IA `piloteBot`, ils ne marquent pas de points). **Niveau des robots** (16 décembre 2026, plan jeux
  .io lot 2.1, « bots plus difficiles ») : `normal` / `difficile` (**par défaut**) / `expert`, réglage `niveau` du chef
  (`NIVEAUX`, `NIVEAU_DEFAUT`, table `NIVEAUX_BOT` de `conquete-core.js` : vitesse 0,90 / 0,95 / 1, revue toutes les 0,25 / 0,15 /
  0,10 s, boucles ×1 / 1,3 / 1,6 avec 1 / 3 / 6 plans comparés (`gainBoucle` : cases pas encore à lui par case parcourue),
  chasse aux traînées 30 / 55 / 80 %, retour plus tôt devant un danger, en expert comparé au chemin du retour, petit tremblement
  et rare hésitation). `w.niveau` + `ia.niv` de chaque robot (un test peut mélanger des niveaux) ; un monde sans `niveau`
  (ancienne sauvegarde) = `normal`, **à l'identique d'avant** (mêmes tirages au hasard dans le même ordre : ne pas ajouter
  d'appel à `hasard(w)` dans la branche « normal »). Points du salon : 3-2-1 aux 3 premiers.
  Joystick **libre** sur tout l'écran du téléphone (`manette({ deuxD, bouton: null, libre })`), debout ou couché.
  - **Réseau** (Online : le téléphone de l'hôte fait tourner la partie ; TV Mode : la télé, qui lit `s.world` sans copie) :
    positions par le **flux** (`{ t: 'cq-w', gid, q, m: { t, v, e } }`, 20/s en direct, 10/s par le relais, 1/7 s à partir de 2 appareils sur le relais) ; **cases
    changées par messages sûrs** (`api.sendTo` → `{ t: 'cq-g', gid, a, b, d }` : 5 caractères en base 36 par case, depuis
    la version `a` jusqu'à `b`, d'après le journal `jr` du monde ; ou toute la carte `full`). Le téléphone recopie la carte
    (`carteDistante`) ; un trou dans les versions = il envoie `{ type: 'sync' }` et reçoit toute la carte. État du monde =
    données seulement (hasard dans `w.seed` : une partie reprise continue pareil ; `restore` oublie les commandes).
    **Taille de la carte entière** : plus de 16 300 octets dès 4 personnages (voir « Gros messages en direct » : coupée en morceaux par la
    connexion, rien à faire dans le jeu).
  - **Prédiction du joueur** (21 décembre 2026, demande de l'utilisateur après l'étude `docs/prediction/ETUDE.md` ; **seulement les téléphones qui
    ne sont pas l'hôte**, en ligne sans télé) : avant, un joueur voyait son personnage avec le retard du réseau + celui du lissage du flux
    (≈ 140 ms en direct très bon, 195 ms en direct mobile, 510 ms par le relais, mesuré en simulation avec le vrai moteur) ; maintenant son
    téléphone **le fait avancer lui-même tout de suite** avec la règle de l'hôte et les commandes qu'il vient d'envoyer, puis se recale quand l'hôte
    répond. **L'hôte garde la vérité** : rien ne change dans la partie, seulement ce que CE téléphone dessine de MON personnage (les autres restent
    lissés et en retard ; la traînée colorée et le territoire pris viennent toujours de l'hôte, donc le personnage court un peu devant sa
    traînée : ≈ 1 case en direct, 2 au relais). Fichiers : `deplacer(W, H, p, x, y, dt, mult)` (**la règle de déplacement de `pas`, sortie
    en fonction : l'hôte et le téléphone n'ont qu'une copie** ; les robots restent identiques, vérifié par `unit/reapparition`) et
    `predicteur()` de `conquete-core.js`, branchés dans `js/online/conquete.js` (`predire`, `mondeIci()`). **Accusé de réception** : l'hôte
    ajoute à chaque paquet `cq-w` d'un joueur `a: { q, d }` (dernière commande reçue de lui et depuis combien de temps du monde ; rien pour une
    télé, rien s'il n'a rien envoyé). Le téléphone note ses commandes envoyées (`commande(x, y, q, t)`, numéro `q` et horloge du téléphone) ; à
    chaque paquet de positions, `recevoir({ m, k, a, W, H }, maintenant)` situe l'hôte dans son temps (`envoi de q + d`), repart de la position
    de l'hôte et **rejoue les commandes envoyées depuis** jusqu'à maintenant (sans les poussées des autres, inconnues) ; l'écart avec ce qui est
    dessiné se résorbe en douceur (`PREDICTION.lissage` 0,12 s) ou d'un coup au-delà de `PREDICTION.saut` (4 unités : mort, retour,
    grosse poussée). **On prédit sur les commandes ENVOYÉES** (pas le joystick brut) : sinon le personnage dessiné devancerait celui de l'hôte
    de la durée du freinage des envois (30 ms en direct, 90 ms par le relais). Pas de prédiction : pas en phase `jeu`, éliminé, **pas
    d'accusé** (ancien hôte : le téléphone dessine le flux comme avant), sans nouvelles de l'hôte depuis 1 s (`PREDICTION.silence`, le
    personnage s'arrête), commande trop ancienne. `position()` = null → le téléphone dessine le flux lissé. Interrupteurs de secours :
    `window.__prediction = false` (tests) ou la clé `ambiance:prediction` = `0` du téléphone. Hôte : jamais (il lit sa partie). TV Mode :
    jamais (les téléphones ne dessinent pas la carte). **Mesuré** (`tests/outils/prediction.mjs`, vrai moteur + faux réseau, joueur
    qui tourne le pouce en continu, écart à ce que le joueur a demandé) : direct très bon 0,98 → 0,06 u, direct mobile 1,36 → 0,15 u, relais 3,58 → 0,67 u,
    relais chargé 3,92 → 0,82 u (1 case = 1,73 u) ; recalage en cours au plus 0,37 u (95 %), **aucun saut brusque**. **Pas vérifié en vrai** :
    réseau, téléphone, vrais pouces ; seuils `PREDICTION` à régler en jouant. **Piège** : ce qui est dessiné n'est plus ce que l'hôte a
    (le personnage affiché est jusqu'à ≈ RTT devant) : un test qui lit la position du personnage chez un téléphone doit passer par
    `__conquete().moi` (position dessinée et position du flux lissé `ref`) ou couper la prédiction (`window.__prediction = false`).
    **La course des radeaux** : faite aussi, voir « La course des radeaux », bullet « Prédiction du joueur ».
  - **Écrans** : téléphone = sa carte autour de son personnage derrière la manette (`creerCarte`, `info.suivre`) ;
    **plus sa zone est grande, plus il voit loin** (demande de l'utilisateur : `champVue(casesDe(w, k))` de
    `conquete-core.js`, 16 unités au départ, jusqu'à 34, suivi en douceur, il rétrécit après avoir perdu), mini-carte
    et 3 premiers en haut à droite, pastille (sa tête, sa part, son rang, le but) ; télé = toute la carte (cache redessiné
    seulement sur les cases changées) + classement à droite avec barres vers le but et chrono. Cases prises qui flashent,
    petits hexagones qui éclatent quand quelqu'un perd, le personnage saute de joie quand il prend ou coupe.
  - **Netteté sur grand écran** (23 décembre 2026, « la qualité baisse beaucoup trop quand on est plusieurs », capture d'un PC) : la carte autour
    du personnage était une image de TOUTE la carte, au plus 3 072 px et 22 px par unité, agrandie à l'écran (≈ 60 px par unité sur un PC) : floue,
    et de plus en plus quand la carte grandit avec les joueurs. Maintenant des **carreaux** (`creerTuiles` de `js/radeaux-cache.js`, `retoucher` = repeindre
    une case changée sur les carreaux faits) à la finesse exacte de l'écran, seulement là où on regarde ; pendant que le champ de vision change, au plus 6 %
    d'écart, exact dès qu'il est stable (`etat().finesse`). Aussi ≈ 3 fois plus rapide (mesuré ici, sans puce graphique). **Ne jamais remettre un plafond de
    taille à un cache qu'on agrandit ensuite.** La télé (toute la carte) garde son cache, déjà à la bonne taille. Test : `online/conquete-nettete.test.cjs`.
  - **En Local, seul contre des robots** (21 décembre 2026, demande de l'utilisateur « Dans Local, ajoute-le aussi » : avant, `onlineOnly: true`,
    donc absent de l'écran Local ; il était seulement dans les salons Online et TV Mode, sous « Arcade & .io ») : `js/games/conquete.js`
    (`start(ctx)`, même schéma que `js/games/slither.js`) fait tourner **le module en ligne** `conqueteOnline` tel quel avec une fausse salle
    (un seul joueur `p0`, son personnage, `lirePerso()`) et un faux `g` (`partieLocale: () => s` : la carte lit sa partie directement, **pas
    de prédiction ni de réseau** ; `api = {}` : `envoyer()` ne fait rien) ; une boucle `requestAnimationFrame` appelle `mod.frame(…)` et
    `view.update(…)` sur un événement. Écran de réglages : prénom (`getName` / `setName`), « Mon personnage », `mod.settingsForm` (but, temps,
    bots, niveau, gardés dans la clé `conquete` du téléphone), bandeau « Créer une partie » (`onlineBanner`) et « Jouer ». **4 robots « difficile »
    par défaut en Local** (`BOTS_LOCAL`, la salle en ligne garde `bots: 0` : en ligne les autres sont des joueurs) ; « Aucun » = seul sur la
    carte. Menu ⋯ ou ← = « Quitter la partie en cours ? » (`ctx.setGuard`), fin = podium, titres, statistiques (`noterPartie`, comptées par le
    module) puis « Réglages » / « Rejouer ». **Pas de points de salon** (`addScore` sur `room.players[0]`, jamais lus). Catalogue : plus de
    `onlineOnly`, `load: () => import('./conquete.js')` ; la fiche de la feuille Local (`js/accueil.js`) propose « Jouer » (l'écran du jeu) et, dessous, « Chacun son téléphone » / « Sur la télé »
    (même `ONLINE_GAMES` que le salon). Dans les salons rien ne change (`tele: true` de l'objet en ligne : `specialTele` ; « Arcade & .io » ; il n'est simplement plus
    compté parmi les jeux `onlineOnly`). La course des radeaux reste `onlineOnly`. Test : `local/conquete-local.test.cjs` (tuile de la feuille Local, fiche, réglages, partie sans réseau, flèches, robots, menu, fin, Rejouer,
    sans robot) ; compteur mis à jour : `local/jeux-locaux.test.cjs` (8 jeux seulement en ligne avec Quiz Royal).
  - Tests : `unit/conquete.test.mjs` (logique, copie de la carte, reprise), `online/conquete.test.cjs` (télé, téléphones), `local/conquete-local.test.cjs` (Local).
- **La Grande Course** (`js/online/course.js`, décembre 2026) : un couloir par joueur (16 couleurs `COULEURS_COURSE`), avec les
  bonshommes de Dans la foule ; chacun **tape** le plus vite possible sur son téléphone (`{ type: 'tap', r, n }` : nombre de tapes
  de la manche, au plus 20 tapes/s comptées) ; taper avant « Partez ! » = faux départ (il repart 1,4 s en retard). Piste de 50 m,
  après le 1er arrivé les autres ont encore 10 s ; points 3-2-1 (rien pour qui n'a pas couru) ; 3 manches (réglable 1/3/5), podium.
- **Diep.io** (`js/games/diep.js`, `js/online/diep.js`, `js/diep-core.js`, `js/diep-tanks.js`, `js/diep-art.js`, `js/diep-audio.js`,
  décembre 2026 ; `docs/diep/SPEC.md`) : reproduction fidèle **solo** (`#/diep`) et **en ligne** (`tele: true`, Salon/TV Mode)
  sans Boss IA. 49 classes de l'arbre + 5 spéciales Sandbox, 10 modes, bots IA sociaux, physique et champ de vision calibrés sur
  le vrai jeu (frottement `0,9`/tick, dégâts au contact immédiat avant rebond), HUD authentique. **Échelle** : 1 unité du
  jeu = √2 « du » de Diep.io (`DU = Math.SQRT1_2` de `diep-core.js` ; char de niv. 1 de rayon 25 = 25√2 du) ; chiffres
  et formules tirés de **diepindepth** (github.com/ABCxFF/diepindepth, `physics/README.txt`, `extras/stats.md`) :
  vitesse 637,5 du/s, taille 1,01^(niv-1), rayons des formes, balles qui partent à finale + 30 du/tick puis ralentissent
  (`acc`), Hyper Regen +10 %/s, Arena Closer ×3,5. Recul des formes = absorbtion (`absorb` de `SHAPE_DEFS` : pentagone 0,5, alpha 0,05, petit crasher 2, gros 0,1) × poussée de la balle (`b.dmg / 3`), frottement 10 %/tick pour les formes aussi ; XP d'un char tué = son score (plafonné au niv. 45), pas de multiplicateur d'XP selon le mode, 1 alpha au plus, nid ≈ 8 % des formes ; drones abîmés par les murs du Maze (`REGLAGES.murDrone`, chiffre à nous) ; Necromancer : carré touché ou tué par ses drones = un drone + son XP. Tout chiffre en du passe par `DU`. Formes : 800 pour 10 000 × 10 000 (densité de Diep.io, `shapeCap`). **État
  sauvegardable** : hasard = `w.graine` (`alea(w)` ; `w.hasardFixe` pour les tests), grilles de collision hors de l'état
  (`G(w)`, WeakMap). Tests : `unit/diep.test.mjs`.
  **Maze trop facile, robots nuls, Alpha instantané, noms des stats** (21 décembre 2026, demande de l'utilisateur : « je croise rarement les
  bots, ils sont nuls, personne au centre ; le pentagone géant réapparaît tout de suite, parfois sur moi ; les stats d'un tank à drones doivent
  s'appeler « Vitesse drones » ; les bots ne voient pas mes drones ») ; détail, causes et chiffres : `docs/diep/SPEC.md`, `docs/equilibrage/RAPPORT.md`.
  Chiffres **PROVISOIRES** (à nous), dans trois tables exportées de `diep-core.js` :
  - **Noms des stats selon l'arme** (`familleArme(def)`, `nomsStats(def)` de `diep-tanks.js`) : famille du **premier canon tireur** (`balles`,
    `drones` : drones, essaim, Necromancer, `pieges`, `minions` : Factory) ; seuls les n° 4 à 6 changent (« Vitesse drones / Santé drones /
    Dégâts drones », « … pièges », « … minions »). `view().me.statNoms` → le panneau de `online/diep.js` ne refait le texte d'une ligne que s'il change.
    Hybrid et Gunner Trapper restent « balles ». Un nouveau type de projectile : l'ajouter à `familleArme`.
  - **Pentagone Alpha** (`REAPPARITION` : `alphaDelai` 90 s, `alphaReessai` 2 s, `distAlpha` 1 500, `distChar` 450) : un Alpha détruit ne revient
    qu'après 90 s (`w.alphaDispo`, noté juste avant que son corps soit retiré), jamais à moins de 1 500 u d'un char vivant (nouvel essai 2 s plus
    tard) ; une forme neuve ne naît jamais à moins de 450 u d'un char vivant (`loinDesChars`). Avant, `peuplerFormes` tournait à chaque pas :
    l'Alpha (3 000 XP) revenait aussitôt, parfois sur le joueur. **Piège** : un Alpha qui naît consomme des tirages `alea` : un test qui vide
    les formes pour isoler un scénario doit poser `w.alphaDispo = 1e9`, sinon le monde diverge sans rapport avec ce qu'on teste.
  - **Perception et chemin des robots** (`VUE_BOT`, `regarderAutour(w, e)` → `ia.vue`, des nombres seulement, relue toutes les 0,1 s ;
    `pointDeRoute`) : esquive des balles ennemies qui passeront près d'eux (horizon 0,9 s), tir sur les **drones ennemis** à moins de 420 u quand
    le propriétaire est absent, à plus de 1 100 u ou derrière un mur, **riposte** contre un char qui les a touchés (`lastAttacker`, ≤ 4 s) même à
    2 200 u, fuite devant un char 10 niveaux plus fort. Dans le Maze, un robot suit le **chemin du labyrinthe** (recherche en largeur sur la grille
    36 × 36, route gardée 0,35 s) au lieu de se coincer contre un mur (robots immobiles 20 s : 10-20 % → 4-9 %). Les robots épargnés (`botEpargne`,
    trêve) restent ignorés. **Pas de nouvel appel `alea` dans `initBotIA` ni le placement initial** (positions de départ figées par `reapparition.test.mjs`).
  - **Le nid** (`NID_BOT`, `niveauNid(e)` = `nivMin` + (numéro × 7) mod `nivEtale`) : un robot de niveau ≥ **12 à 17** va farmer au nid, l'Alpha
    seulement à partir du niveau 16 ; en Maze (`mazeRayon` 0,25), les robots **réapparaissent à moins de 0,25 × la largeur du nid** (même nombre
    de tirages qu'avant : l'arène libre est inchangée). **Mesuré** (12 robots, 6 graines, 3 min) : nid dès le niveau 5 → niveau médian 9 et le 1er
    écrase les autres 47 % du temps à 7 min (⚠) ; dès 12 (**retenu**) → niveau 14, domination 16-21 %, tout dans les cibles ; Maze : près du
    nid 17-21 % → 45 % du temps. Les robots sont **moins hauts en niveau** qu'avant (niveau 20 → 14 à 3 min : ils se battent plus au centre).
    **Non vérifié** : le ressenti en vrai, de vrais joueurs au centre du Maze.
- **Slither.io** (`js/games/slither.js`, `js/online/slither.js`, `js/slither-core.js`, `js/slither-art.js`,
  `js/slither-menu.js`, décembre 2026 ; règles validées : `docs/slither/SPEC.md`) : saucisses = personnages des joueurs
  sur une nappe de pique-nique sans bord mortel, Local solo et en ligne (`tele: true`). **Menu à nous** (pendant du menu
  de Diep.io, 16 décembre 2026) : `creerMenuSlither({ meta, onBack, centerSlot, subSlot })` = vraie partie de bots en
  fond (caméra sur un gros bot, `info.cadre` de `creerArene` : tête suivie placée hors du centre), titre **en ketchup
  qui coule** (`titreKetchup`, SVG : gouttes sous les lettres, `getExtentOfChar`), phrase au hasard, saucisse du joueur
  sur une assiette. **Niveau des bots** (16 décembre 2026, plan jeux .io lot 2.1) : `normal` / `difficile` (**par défaut**) /
  `expert`, réglage `niveau` (« Niveau des bots » dans Options et les réglages du salon ; `NIVEAUX`, `NIVEAU_DEFAUT`, table
  `NIVEAUX_BOT` de `slither-core.js`, lue par `piloteBot` : revue plus fréquente, portée de détection, **interception là où
  sera la tête de la proie**, attaque et encerclement plus tôt, fuite des gros avant la collision (`fuiteDir`), boost dosé,
  plus d'aliments examinés, cap qui bave et distraction pour rester battables). `w.niveau` + `ia.niv` de chaque bot ; un
  monde sans `niveau` (ancienne sauvegarde) = `normal`, **à l'identique d'avant** (même suite de tirages au hasard : pas
  d'appel de plus dans la branche « normal »). Mesuré par des duels (`unit/slither.test.mjs`) : à nappe égale, expert ≈ 24 %
  plus gros et deux fois moins souvent mangé que normal ; difficile ≈ 11 % plus gros et un tiers de morts en moins.
  Local : prénom (`getName` / `setName`) + « Jouer », « Jouer en ligne », « Options » (fenêtre ; avec la ligne « Sensibilité de la souris »,
  voir « Commandes PC »),
  « Mon perso », record ; fin de partie → « Menu ». Salon : **ouvert à la place de la fiche** par `ouvrirFiche` de
  `room.js` (chargé à la demande, `ficheJeton` : refermé ou Retour pendant le chargement = rien ne s'ouvre), boutons
  du chef / vote comme pour Diep.io (`fiche.cls` : `CLS_DIEP`, `CLS_SLITHER`). Styles « Slither.io : menu » de
  `css/jeux.css` (`.sl-menu-…`, `.slk-…`). Tests : `online/slither.test.cjs`, `relay/slither-menu.test.cjs`.

## Jeu du radeau en 3D (`js/radeau/`, page `#/radeau`) : en construction
- But : recréer le jeu « Fart Together » (Steam) **sans rien inventer** : tout vient de `docs/fart-together/SPEC.md` (captures et
  vidéo décrites, mesures de couleurs, questions et **réponses validées de l'utilisateur** en fin de fichier). Une info manque ou
  est floue → poser la question, ne pas deviner. Notre propre nom et nos propres personnages « dans le même style » (pas de copie).
  Prévu en **TV Mode et en Online** ; un seul gros bouton (péter) ; les personnages **glissent autour du bord** du radeau.
- Étape en cours : **les niveaux**, construits **section par section** (attendre la validation de l'utilisateur entre deux).
  Faits : **analyse du parcours** (`docs/fart-together/PARCOURS.md`, vidéo de l'utilisateur = record de la démo, jamais
  copiée dans le projet) et **section 1** (départ → point 1, SPEC.md §29 : chenal, règles de base, obstacles, pendule ;
  puis §30, retours après y avoir joué : piques = éclatement, bug de glisse à gauche, pendule dans le sens du chenal ;
  voir « Parcours de la démo » plus bas), puis §31 : touche **A** (et non Q) pour glisser à gauche, croix de la manette,
  place du son d'éclatement, et **section 2** (point 1 → point 2 : pilon, virages serrés, portes en « Λ », bassin, point 2),
  puis §32 : **pente et courant** (règle de l'utilisateur : sur les toboggans, la pente et le courant font avancer le radeau
  tout seul ; dans les parties calmes, aucun courant) et **section 3** (point 2 → point 3 : toboggan, grand bassin calme,
  croix qui tournent, rondins, bouées, point 3), puis §33 : **échange du pendule** (ordre demandé par l'utilisateur,
  difficulté progressive : en section 1, une croix dans une baie à droite à la place du pendule ; le pendule va en
  section 4 ; ordre d'origine de la vidéo et retour en arrière notés dans SPEC.md §33) et **section 4, partie 1**
  (lagune aux îlots et plaques à clous, grande étendue, ligne droite du pendule, entrée dans le décor du ciel ; arrivée
  PROVISOIRE au début du chenal du ciel), puis §34 : **calibration des pets** (un seul multiplicateur `pets.puissance`,
  ×1,5 ; curseurs de réglage en direct dans le panneau `?debug=1` ; croix de la section 1 au milieu de la baie ; rythmes
  rééquilibrés au pilote automatique : pendule 9 s, portes 10 s), puis §35 : **valeurs retenues aux curseurs**
  (puissance ×2,35, courant 6,6 m/s, pendule 9 s) et **résistance de l'eau** (`eau.resistance`, un seul réglage :
  0,65 = 35 % de freinage en moins, en glisse ET en rotation ; 4e curseur ; freinage de la rotation corrigé à 4 joueurs),
  puis §36 : **résistance retenue 0,30**, **caméra** plus proche (un seul réglage `camera.distance`, 7,5 m, 5e curseur ;
  elle recule seule sur un écran étroit pour ne pas couper les hippos) et **section 4, partie 2** (toboggan du ciel aux
  4 **demi-anneaux**, virage du **point 4**, transition canyon → ciel adoucie : entonnoir plus long), puis §37 :
  **corrections d'après les captures de l'utilisateur** (les hypothèses du §36 sur les anneaux, la pente et le rebord
  étaient fausses) : demi-anneaux **couchés à plat** qui tournent comme un balai, chenal du ciel **plat et sans mur**
  (liseré plat, on tombe des deux côtés), caméra à **9 m** qui **se rapproche quand un obstacle la gêne**, puis §38 :
  **demi-anneaux comparés aux 2 captures du vrai jeu** (axe, à plat, hauteur, sens confirmés ; **rayon 6 m** et non
  3,2 m : ≈ 2,7 fois le chenal), puis §39 (étape 6) : **section 5** (point 4 → point 5 : S avec une porte en « Λ »,
  **barrières** qui pivotent, zigzag à angles droits avec 2 pilons, point 5 ; voir « Section 5 » plus bas) et **flèches
  orange enfin dessinées** (créées sans matière depuis le §29), puis §40 (étape 7) : **section 6** (point 5 → point 6 :
  2 bassins ronds avec une croix qu'on contourne dans le creux entre deux bras, S, falaises grises, point 6 ; voir
  « Section 6 » plus bas), puis §41 (étape 8) : **section 7** (point 6 → point 7 : toboggan du ciel en descente au
  courant fort, rondins et grand marteau fixes au bord, grosses bouées en slalom, balançoire = le pendule au courant
  faible, point 7 entre deux rochers avec portique ; voir « Section 7 » plus bas), puis §42 (étape 9) : **section 8 et
  vraie arrivée** (point 7 → ligne d'arrivée : 2 croix, porte de rondins courbés, 2 balançoires, chute, marteaux fixes,
  portique « ARRIVÉE », écran de victoire avec le nombre de morts ; voir « Section 8 » plus bas) : **le parcours est
  construit en entier**, puis §43 (**étape finale**) : test complet relancé et corrigé (essais réglés pour 0,65),
  **équilibrage** (portes ± 30°, porte de la section 5 ± 40°, balançoires ± 40° ; ≈ 8-9 sur 20 seul pour chaque
  obstacle à attendre), temps estimé ≈ 6 min seul et ≈ 6 min 30 à 4 sans mort, **résistance 0,30, pets ×2,35 et
  caméra 9 m validés** (plus PROVISOIRE), liste des autres valeurs PROVISOIRES dans SPEC.md §43, nettoyage, mode
  allégé vérifié, puis §44 (**étape TV 1**) : **profil télé `?tv=1`** pour la TCL 55T69C de l'utilisateur (voir « Profil
  télé du radeau » plus bas), puis §45 (**étape TV 2**) : **manettes-téléphones** (voir « Manettes-téléphones du
  radeau » plus bas), puis §46 (**correctif TV 2**) : « Liaison perdue » affiché au premier scan (cause : aucun chemin
  WebRTC + mauvais message), diagnostic visible, serveurs TURN, délai 15 s, puis §47 : **relais WebSocket de secours
  des manettes** (accord de l'utilisateur : le relais MQTT chiffré des jeux en ligne, sans compte ni clé ; voir
  « Connexion (§46) » plus bas), puis §48 : **page manette refaite** au style du jeu sur téléphone (voir « Page manette
  (§48) » plus bas), puis §49 : **décor découpé en morceaux** (voir « Décor découpé (§49) » plus bas), puis §50 :
  **retard des manettes mesuré et corrigé** (voir « Commandes des téléphones (§50) » plus bas). Prochaine : ce
  que choisira l'utilisateur.
  Étape faite avant :
  **l'interface** (SPEC.md §26 et §27, voir « Interface du radeau » plus bas), après **les sons** (SPEC.md §24, pets
  remplacés par les fichiers de l'utilisateur §25, voir « Sons du radeau » plus bas), le **design 2/2, radeau, eau, écume,
  décor du niveau 1** (§23 : visuel seulement, collisions inchangées ; défauts notés pour l'étape des niveaux et des
  collisions : mur invisible, tube qui rentre de 10 cm, plateaux aux bords droits, boucles d'écume identiques),
  le design des personnages et du nuage (§18 à §22) et **1 à 4 joueurs sur le même radeau** (§15 à §17),
  nombre choisi sur l'écran « Combien de joueurs ? », répartis autour du bord au départ.
  **4 hippos** (`config.personnages.hippos` : vert, bleu, gris, orange ; chaque joueur choisit le sien, deux joueurs ne
  peuvent pas prendre le même : `partie(hippos)`, `hippos[i]` = numéro du hippo du joueur i), en formes simples (`creerPersonnage` : corps en poire `LatheGeometry`,
  tête, museau, narines, dents, yeux, oreilles, trait du ventre en `TubeGeometry`, bras et jambes en capsules), proportions,
  couleurs et détails relevés sur la vidéo et le clip (§20 ; visages : écran titre ; **poses : images de partie seulement**).
  **Un seul réglage de place, `joueurs.place` (1,4 m)** pour la physique (`placeSurBord` : poids et poussée) et le dessin
  (`placeDessin` : pieds posés sur le bord extérieur du tube turquoise, `piedsBord`) : hippos sur le rebord extérieur, penchés vers
  le centre (`pencheCorps` + `penche`), mains posées sur le boudin (`mains`, bras construits de l'épaule à la main), museaux
  carrés (`geoCarree`, superellipsoïde) ; en glissant, ils restent **toujours tournés vers le centre**, mains sur le boudin, et
  avancent de côté à petits pas chassés (`personnages.pas`, `perso.jambes(phase, écart, sens)`, §22). Radeau 160 kg (PROVISOIRE) :
  à 1,4 m, 4 joueurs serrés retournaient le radeau de 120 kg.
  Chacun **glisse le long du bord** avec le joystick (**gauche / droite seulement** : vers sa gauche / sa droite, il regarde le
  centre ; n'importe quel angle ; les joueurs **se traversent**, `joueurs.seTraversent` PROVISOIRE), **pète en maintenant** le
  bouton (poussée continue `pets.force` × **`pets.puissance`** appliquée **à sa place**, dans la direction où il regarde = vers le centre car le radeau
  est rond ; un appui court fait à peine bouger le radeau), et a **sa propre jauge** : ses **fesses rougissent** (pas de jauge à
  l'écran) ; entièrement rouges = bloqué jusqu'au retour de leur couleur (`dureeVidange`, `dureeRecuperation` plus courte).
  Poids `joueurs.masse` = 60 kg PROVISOIRE, ajouté comme **masse** à sa place, jamais comme force (le radeau chavirait en
  tombant). **Rapier ne garde qu'une masse ajoutée par corps** (`setAdditionalMassProperties`) : `peserTous` calcule celle de
  tous les joueurs ensemble (centre de gravité commun, inertie, axes principaux), recalculée quand un joueur bouge ou que la
  masse change. **Rotation** : aucune cause ajoutée ; le radeau tourne seulement quand une poussée ne passe pas par le centre
  de gravité décalé par le poids des joueurs (ex. un seul pète, l'autre est sur le côté). Les joueurs sont à `joueurs.place`
  (1,4 m) ; plus loin, ou avec un radeau plus léger, 4 joueurs serrés font chavirer le radeau (le test le vérifie).
  `pets.repartSiMaintenu` PROVISOIRE. Chiffres non donnés par l'utilisateur = **« PROVISOIRE » dans `config.js`** ; **ne jamais
  ajouter d'élément d'interface ni de mécanique non décrits**. **Fesses = jauge** : couleur du corps → `fessesMilieu` (teinte
  intermédiaire relevée sur la vidéo, à `milieuFesses`) → `pets.rougeFesses` (#c01e19, fesses du gris dans le clip), par
  mélange direct, **par sommet** (couleurs de sommets des 2 lobes : la jauge au milieu, fondue dans le corps sur les bords). **Nuage**
  (`creerNuages`, un `InstancedMesh` pour tous) : longs jets denses de petites boules qui restent longtemps sur l'eau et
  s'étalent sur les côtés (`pets.nuage`), bords plus clairs et transparents comme de la fumée (`pets.nuage.bord` : petit
  ajout au shader Lambert par `onBeforeCompile`, matière transparente sans écriture de profondeur ; pas de transparence en
  mode allégé), ombrage très doux (`plat`) et milieu un peu transparent (`coeur`) pour former des rubans continus, jet qui
  ondule (`ondule`), départ sous les fesses (`perso.fesses`) ; jet toujours vers l'extérieur du radeau (§22) ; rouge final des fesses non vu sur
  les premières images (les pièces rouges du boudin ne sont pas des fesses ; mesuré ensuite sur le clip, §20) ; **seules les boules vivantes sont dessinées** (`inst.count`, rangées au début à
  chaque image : dessiner les 1 700 places à chaque image faisait tomber l'image de 20 à 9 images/s) ; mode allégé : 600 boules
  à 20 faces.
  Commandes (`config.commandes`) : **une manette par joueur** (Gamepad API, ordre de branchement, axe 0 + bouton 0, et la
  **croix directionnelle** `manette.croix` = boutons 14/15, qui s'ajoute au joystick), clavier de
  secours J1 **A/D** + Espace (A et non Q : réponse de l'utilisateur, §31), J2 flèches + Entrée, J3 F/H + G, J4 J/L + K ; joystick (bas gauche, ne bouge qu'à l'horizontale) et
  bouton « Péter » (bas droite) à l'écran = joueur 1. **Outils de réglage cachés** (panneau, « Relâcher
  le radeau », curseurs de calibration, liste « Commencer au point » = `allerAuPoint(n)` du moteur, sans mort) sauf avec `?debug=1` (`/?debug=1#/radeau` ou `#/radeau?debug=1` : `parseHash` ignore la partie `?…` du hash et
  `urlFor` la garde). Le radeau tombe dans l'eau et flotte. Page ouverte par Réglages →
  « 🚢 Radeau 3D (en construction) » (ou `#/radeau`), écran `RADEAU_META` de `app.js` (comme `local`/`online` : pas un jeu du catalogue).
- Fichiers : `config.js` (**tous les réglages** : physique, radeau, eau, joueurs, pets, caméra, rendu, commentés en français),
  `physique.js` (chargement de Rapier, monde, `Horloge` à **pas de temps fixe** 1/60 s, au plus 5 pas par image, rattrapage limité
  à 0,25 s), `radeau.js` (corps Rapier = cylindre + tube turquoise sans poids, flottaison d'Archimède en 13 points, dessin), `niveaux.js` (niveau `demo` :
  berges et sol pour la physique + eau, sol percé, falaises, portiques, flèches), `chemin.js` (le chemin du chenal : morceaux
  droits et virages, hauteur d'eau `y`, `pente` et `courant` (0…1) de chaque point, `a(s, d)`, `localiser`, `distanceEau`,
  `berge`, `grilleEau()` (hauteur de l'eau en x, z : grille de 1 m, lecture bilinéaire, assez rapide pour le nuage),
  `grilleCiel()` (décor du ciel autour de x, z), morceaux `decale` (milieu de l'eau décalé de la ligne du chemin : baie
  d'un seul côté, `dc` des points) et `ciel` ; nombres seulement), `parcours.js` (le parcours de la démo :
  morceaux, départ, points de passage, obstacles), `obstacles.js` (obstacles : physique + dessin, pendule, pilon, portes en « Λ », croix qui tournent, rondins à piques, îlots de sable, plaques à clous, demi-anneaux, barrières, falaises grises, grand marteau, rondins courbés, marteaux de la section 8), `morceaux.js` (décor découpé en morceaux, fusionné et simplifié, §49), `groupes.js`
  (groupes de collision : décor, obstacle, radeau, hippo), `joueurs.js` (glisse `majJoueur`, poussée `pousser` à appeler après
  la flottaison qui remet les forces à zéro, fesses `rougir` en 3 étapes (normale → teinte intermédiaire relevée → rouge) ; poids
  `peserTous` ; `placeDessin` (où se dessine un hippo) ; hippo `creerPersonnage` ; nuage `creerNuages`), `ecume.js` (sillage
  en boucles, trait au ras de l'eau, éclaboussures des pieds), `rendu.js`
  (Three.js, lumières, qualité automatique), `ui.js` (commandes de chaque joueur : manettes, clavier, joystick et bouton « Péter »
  à l'écran pour le joueur 1 ; panneau de mesures et « Relâcher le
  radeau » = outils de réglage), `audio.js` (tous les sons : voir « Sons du radeau »), `jeu.js` (boucle : physique à pas fixe, dessin **interpolé** entre deux pas, caméra derrière le radeau),
  `menus.js` (écrans par-dessus la 3D : titre, nombre de joueurs, choix de l'animal, pause, victoire ; `profilTv`,
  `touchesJoueurs`, `cle` ; salle d'attente des téléphones `salle()`), `diagnostic.js` (diagnostic télé `?tv=1&debug=1`,
  et panneau des mesures des manettes `.r3d-mesures`), `fenetre.js` (`Fenetre` : mesures sur une fenêtre glissante de
  deux moitiés, sans rien créer : dernier, moyenne, pire, écart type),
  `transport.js` (TOUT le réseau des manettes-téléphones : PeerJS + relais WebSocket de secours, ou `canal` / `panne` pour les tests), `manettes.js`
  (protocole, salle côté télé `creerSalleTele`, `couleurJauge` (de `hippos.js`), `nettoyerNom`), `manette.js` (page `#/manette` du
  téléphone), `hud.js`
  (affichage pendant la partie), `page.js` (écran du site, enchaînement des écrans, charge `jeu.js` à la demande dès
  l'écran titre : `window.__radeauMoteur` dès le titre, `window.__radeau` pendant une partie, pour les tests et pour
  régler depuis la console).
- **Interface du radeau** (SPEC.md §27, un seul écran, pas d'Online pour l'instant ; profil télé `?tv=1` : §44 ; manettes-téléphones : §45) : **un seul moteur 3D du
  titre à la fin** (la scène sert de fond à tous les écrans), modes `titre` (décor figé, pas de physique : les 4 hippos
  posés après 6 s de chute silencieuse, `config.interface.titre`), `jeu`, `pause` (tout figé, on redessine seulement),
  `arrivee` (commandes coupées). Écran titre « Pétaradeau » (`config.interface.nom`, notre nom : ne pas reprendre le logo
  ni le nom du vrai jeu) + un seul bouton « Jouer » (débloque le son) → « Combien de joueurs ? » → choix de l'animal
  (chaque joueur rejoint et valide avec SON bouton « péter » clavier ou A de sa manette, change avec SES touches
  gauche / droite ; souris / doigt = joueur 1 ; portraits rendus par le moteur, `portraits()`) → partie. Affichage :
  barre de progression (7 points de passage), chrono (temps du jeu, démarre au premier pet de n'importe quel joueur),
  pseudos « Joueur n » au-dessus de tous les hippos, « ESC Quitter » et « R Retour au dernier point » sur ordinateur
  seulement (`.r3d-bas`), bouton pause rond et bouton « Retour au dernier point » sur écran tactile, **compteur de morts**
  (icône 🔄, `.r3d-morts`) en haut à droite. Pause : Échap, Start (`commandes.manette.boutonPause`), bouton ; Reprendre / Recommencer / Quitter
  (retour au titre ; la musique s'arrête aussi, `sons.pause(oui)`). Arrivée : temps, nombre de morts (§42), meilleur temps (`store.js`, clé
  `radeau:record:<niveau>` = `radeau:record:demo`, le parcours complet depuis le §43 ; `demo-1` = ancienne clé des
  arrivées provisoires, pas reprise), `celebrate()` du podium, Rejouer / Quitter. Couleurs :
  `COULEURS.interface` (passées au CSS en `--r3d-…`), `COULEURS.parcours`, `COULEURS.obstacles`. Styles « Radeau 3D :
  écrans et affichage de la partie » de `css/radeau.css` (tailles en `cqh`/`cqw` de `.r3d`, mise en colonne en portrait).
- **Parcours de la démo** (SPEC.md §29 et §30, tout PROVISOIRE) : `config.parcours.niveau` = `demo`. Repère du chemin : s = distance
  le long du milieu du chenal, d = décalage (+ = gauche), cap 0 = +z. Bassin de départ 12 m (portique « DÉPART », poteaux
  de bambou), couloirs de 7,5 m, ligne droite du pendule de 16 m (axe à 8,5 m de son début : on attend avant), ligne
  droite du point 1 de 7 m ; virages de rayon 4,2 à 5 m ; point 1 (portique « POINT DE
  PASSAGE » + flèches orange sur l'eau, décor) ; la vraie arrivée est au bout de la section 8 (§42).
  Berges physiques **au bord visible** (boîtes + capsule du bambou) ; sol percé par un pochoir là où il y a de l'eau
  (`stencil: true` du rendu). Le **tube turquoise** est une forme de collision sans poids du radeau. **Hippos** : une
  capsule sans poids chacun (`obstacles.hippo`), déplacée avec le joueur ; poussé par un obstacle, il glisse le long du
  bord (`pousseHippo`). Groupes (`groupes.js`) : les obstacles et le décor touchent le radeau et les hippos.
  **Piques = éclatement** (§30) : les formes de collision des obstacles de `config.obstacles.piques.tuent` (rouleaux,
  poteaux sombres, bouées, rondin du pendule) sont notées (`obstacles.tue(collider)`) ; à la fin de chaque pas, si le
  radeau (ou un hippo, `piques.hippos`) en touche une (`contactPair`, distance ≤ `piques.contact`), `eclater()` : corps
  Rapier désactivé, radeau caché, 25 morceaux (bouts de tore du tube et du boudin, planches) et hippos lancés en l'air,
  qui retombent DANS le chenal (`vise`) et flottent ; au bout de `explosion.duree` s, `mourir()` (retour au dernier point,
  une mort). Pendant l'éclatement : obstacles et chrono continuent, « Retour au dernier point » ignoré. Les autres
  obstacles (bambous, rochers, borne, berges) poussent seulement.
  Règles : barre = 0 au départ, trait n de la vidéo (`config.parcours.barre`) au point n ; **retour au dernier point**
  (touche R, bouton tactile, `retour()` du moteur) et **chute** (plus de `parcours.chute` m sous l'eau) = une mort
  (`morts`), radeau relâché de 1,5 m au dernier point passé (au départ sinon), chrono qui continue. Courant : aucun
  (pas de toboggan dans la section 1). Obstacles fixes : poteaux de bambou, rouleaux à piques, poteaux sombres, rochers,
  bouées, borne. **Pendule** (§30) : rondin à piques EN TRAVERS du chenal qui balance d'AVANT en ARRIÈRE (± 110°, 12 s,
  bras 5 m), corps **cinématique** (`kinematicPositionBased`, il suit exactement son arc) ; tout en bas il passe au-dessus
  du radeau (0,3 m) et fauche les hippos ; période 9 s, **choisie par l'utilisateur au curseur** (§35 : à ×2,35 et
  résistance 0,65, un joueur seul passe 14 départs au hasard sur 20 ; encore 11 sur 20 à 5-6 s comme dans la vidéo) :
  ne pas la changer sans lui demander. Sa période peut changer en pleine partie (curseur) : l'angle avance par petits pas (`phase`), sans sauter. Longueurs calculées avec nos vitesses
  (≈ 4,5 m/s en ligne droite à 4, ≈ 3,3 m/s en virage) pour ≈ 20 s jusqu'au point 1 (sans l'attente au pendule).
  Commandes, protections (§30) : touches relâchées quand la fenêtre perd le focus ou que la page est cachée ; joystick
  d'une manette compté seulement après l'avoir vu une fois au milieu (axe bloqué d'un côté = ignoré). Bouton tactile
  « Retour au dernier point » : classe **`r3d-retour-tactile`** (voir le piège des classes CSS).
  **Section 2** (§31, tout PROVISOIRE) : ligne droite du pilon 23 m (≈ 12 m dans la vidéo : plus courte, les virages
  suivants passeraient sur la section 1 ; 1,5 m de terre entre les deux), virages serrés (rayon 3,6 à 4,5 m), ligne
  droite des portes 15 m, bassin de 9 m, **point 2** (barre 23,8 %). Largeurs 7,5 m en
  ligne droite, 7 m en virage (à 7 m avec des rouleaux des deux côtés, un hippo sur le côté n'a que ± 0,5 m de jeu).
  **Pilon** (`obstacles.pilon`, `pilon(o)` de `obstacles.js`) : disque à dents au bout d'un piston, sous une poutre en
  « A » ; le dessous va de 0 à 3,6 m et revient en 12 s (cosinus), corps cinématique. **Portes en « Λ »**
  (`obstacles.porte`, `porte(o)`) : deux barres à piques sous un moyeu à 5,5 m, le « Λ » bascule de ± 30° (§43 : à ± 35°,
  4 sur 20 seul à la résistance 0,30) en travers du chenal en 10 s (12 s avant la calibration du §34) ; la 2e porte
  (`phase: 90`) est droite un quart de période (2,5 s) après la 1re. Mesures au pilote automatique (§43, ×2,35,
  résistance 0,30) : un joueur seul passe au bon moment pilon 9 départs sur 20, les 2 portes 8 sur 20. Le rythme des
  portes ne change presque rien, l'amplitude si : ne pas la changer sans refaire la mesure. Une porte peut avoir sa
  propre amplitude (`modele` : `porte.section5`, ± 40°, pour celle de la section 5). `obstacles.tue(c)` rend le **type** d'obstacle ; l'éclatement garde sa
  cause (`eclatement().cause` = `{ obstacle, par: 'radeau' | 'hippo' }`).
  **Pente et courant** (§32, PROVISOIRE) : un morceau du chenal peut descendre (`descente`, m) et être un toboggan
  (`toboggan: true`) ; hauteur et courant adoucis sur ± 2 m (`lissage`). **Tout ce qui est sur l'eau suit sa hauteur**
  (`niveau.eau(x, z)` = la grille de `chemin.grilleEau()`) : flottaison, obstacles (posés à `p.y`), berges de collision
  inclinées dans les pentes (boîtes tournées par un quaternion, groupées par direction ET pente), sol (grille à pas
  variable, `eau + hB`), bande, bambou, plateaux, écume, nuage, éclatement, retour au dernier point, chute (mesurée sous
  l'eau de l'endroit). Sur un toboggan, l'eau coule à `eau.courant.vitesse` (3,5 m/s) dans le sens du chenal :
  `flottaison(radeau, cfg, eau, ici)` freine le radeau **par rapport à l'eau** (`traineeDeplacement` + `courant.entrainement`
  sur les toboggans, sinon un radeau laissé seul partait dans les piques au premier virage) et ajoute la pente (poids ×
  sinus, `eau.pente`) ; `ici` vient de `eauIci()` de `jeu.js` à chaque pas. Traînées blanches qui défilent (ruban additif,
  texture de zigzags, `niveau.anime(dt)`). **Section 3** : virage à droite, toboggan (virage 30° rayon 15 m qui descend de
  2 m, ligne droite de 20 m qui descend de 2 m, petit S **sans rouleaux** comme dans la vidéo), grand bassin plat 14 puis
  11 m de large, 3 **croix** (`obstacles.croix` : 4 bras à piques qui tuent, moyeu qui pousse seulement, corps cinématique
  qui tourne à 20°/s), 2 **rondins** fixes (`obstacles.rondin`), bouées grandes (`bouee.grande`) et petites, point 3
  (barre 40,4 %). Pilote automatique : 4 joueurs 38 s, 1 joueur 56 s (vidéo 19 s, voir §32). Portique d'un point de
  passage à 9,5 m : à 8 m, la caméra traversait son panneau.
  **Ordre demandé** (§33, difficulté progressive) : la ligne droite de 16 m de la section 1 = morceaux 7 à 10 (4 m, baie
  qui s'ouvre à droite, `largeur: 13.7, decale: -3.1`, 7,3 m, 1,7 m : même longueur, **points de passage inchangés**),
  une **croix** au **milieu de l'eau de la baie** (§34, `d: -3.1` = `decale` de la baie ; on passe à gauche entre ses bras
  et les rouleaux au bon moment : 9 départs au hasard sur 20 seul en arrivant à 3 m/s, §35 ; à fond, à ×2,35, on glisse
  dans les piques ; à droite, la baie se referme trop vite : bien plus dur ; vitesse propre possible par croix,
  `o.vitesse`) ; le
  **pendule** est en section 4 (`S[45] + 8.5`). Revenir à l'ordre de la vidéo : voir §33.
  **Section 4, partie 1** (§33, PROVISOIRE) : lagune 12 m (5 **îlots** `obstacles.ilot` : sable orange bordé de
  turquoise, forme fixe tirée de `o.s`, `convexHull`, ils poussent sans tuer), 2 **plaques à clous** (`obstacles.plaque`,
  `plaque(o)` : planche sur un poteau au bord, pivote de `ferme` 10° (le long de la berge) à `ouvert` 75° (en travers) en
  10 s ; corps cinématique, les clous tuent, le poteau pousse ; chacune face à un îlot, la 2e en retard de 6,7 s :
  `phase: -240`), grande étendue 17 m, ligne droite du pendule, puis décor du **ciel** (morceaux `ciel: true` :
  entonnoir 12 m → chenal de 4,5 m, toboggan). Mesures (une plaque seule, départ arrêté) : 6/20 seul, 7-8/20 à 4 ; avec
  7 s et 90° c'était 2/20 seul. **Décor du ciel** (`niveaux.js`, réglages `NIVEAUX.demo.ciel`) : pas de sol (vide de
  60 m, brume en bas), **aucun mur** (§37 : liseré turquoise plat, dessin seulement ; le fond sous l'eau ne dépasse
  pas du chenal, sinon on atterrirait dessus), piliers de roche
  (prismes à 7 faces, arbres) ; **l'eau ne porte que dans le chenal** (`niveau.eauPortante(x, z, indice)`, utilisée par
  la flottaison : à côté du chenal, rien ne flotte et on tombe = une mort ; `niveau.eau` reste la hauteur partout pour le
  dessin, la chute, l'écume).
  **Section 4, partie 2** (§36, corrigée aux §37 et §38, PROVISOIRE) : entonnoir allongé (10 m puis resserrement sur 9 m),
  chenal du ciel de 4,5 m **PLAT** (plus de `descente`), légères courbes, **courant faible** (`toboggan: 0.25` = un
  quart du courant des toboggans, ≈ 1,65 m/s : `toboggan` peut être un nombre de 0 à 1 dans `chemin.js`), **sans mur**,
  4 **demi-anneaux** (`obstacles.anneau`, `anneau(o)` : moitié d'un anneau bordeaux **couchée à plat** à 0,45 m
  au-dessus de l'eau, piques sur le dessus, **rayon 6 m** (≈ 2,7 fois le chenal, mesuré sur la capture 2 de l'utilisateur, §38 ; il dépasse de ≈ 4 m
  au-dessus du vide de chaque côté), qui tourne autour d'un **axe vertical
  au milieu du chenal** comme un balai, 30°/s, sens des aiguilles d'une montre vu du dessus (`sens: 1`), décalés d'un
  quart de tour ; corps cinématique, 20 capsules ; tout l'anneau tue ; rien à l'axe : le radeau attend au milieu (à
  moins de ≈ 3,9 m de l'axe) que l'arc passe derrière ; `etat().angle` = milieu de l'arc, 0 = devant, 90 = à droite),
  puis virage à gauche de 90° du **point 4** (`portique: false` : flèches orange seulement ; barre 50,3 % ; sans mur,
  il faut s'y diriger). Ce qui est relevé sur la vidéo et ce qui est supposé : SPEC.md §37 ; ce que
  les captures confirment : §38. Ligne droite 54 de 14 m (4e anneau à `S[54] + 6`, 1,7 m avant le virage), point 4
  à 412 m.
  **Section 5** (§39, PROVISOIRE) : morceaux 56 à 70, tous `ciel: true`, **plats et sans courant** (plus de traînées
  dans la vidéo), sans mur : S (rayon 7 m), **porte en « Λ »** (la même qu'en section 2, une seule), long virage à
  gauche coupé par une ligne droite (barrières 1 et 2), zigzag à angles droits (rayon 6 m, comme le point 4) avec
  **barrière 3**, **pilon 1** et **pilon 2** au bout des lignes droites, **point 5** à 540,2 m (`portique: false`,
  barre 58,4 %). **Barrière** (`obstacles.barriere`, `barriere(o)`, tue) : rondin rose
  à piques tout autour (`brasRose(..., autour)`), axe à 1,45 m (hauteur des hippos), 5 m, pivot à un bout 0,35 m
  au-delà du bord (`cote`), 0° en travers → `ouvert` 120° rabattu vers l'aval en 10 s (à 100°, le passage n'était
  libre que 2,3 s sur 10) ; `etat().angle` (0 = en travers). Pilons au ciel : `pilon.ciel` (poteaux jusqu'à un pied
  turquoise à faces orange au bord de l'eau, dessin seulement). Les « maillets » de PARCOURS.md sont ces poteaux :
  aucun maillet construit. Mesures (un joueur seul, 20 départs, §43) : porte 8 (± 40°, `modele: 'section5'` ;
  11 à ± 35°), barrières 1-2 : 9, barrière 3 : 10, pilons 9 et 8 ; dans le zigzag sans mur, il faut ralentir (≤ 4-5 m/s).
  **Section 6** (§40, PROVISOIRE) : morceau 70 raccourci à 6 m (point 5 inchangé), puis morceaux 71 à 110, tous
  `ciel: true`, **plats et sans courant**, sans mur : virage à droite (pour ne pas repasser sur la section 4), **bassin 1**,
  S, **bassin 2**, deux virages, élargissement à 7,5 m, passage de 6 m entre deux **falaises** grises, **point 6** à
  625,8 m (`portique: false`, barre 65,1 %). **Bassins ronds** : `bassinRond(R, centre,
  chenal, numero)` de `parcours.js` (réglages `BASSIN` : rayon 5,8 m, centre 2 m à droite de la ligne) = 14 petites
  lignes droites dont `largeur` et `decale` suivent le cercle ; le 1er morceau porte `bassin: n` et le dernier morceau
  du passage `falaises: true` (indices retrouvés par `findIndex`, chemin.js ignore ces champs). Une **croix** au centre
  de chaque bassin (`sens: -1` = aiguilles d'une montre vu du dessus, vidéo) : on la contourne par la gauche **dans le
  creux entre deux bras** (à ≈ 4 m du moyeu, ≈ 1,4 m/s, en partant quand un bras vient de passer) ; foncer tout droit =
  éclaté (0 sur 10), attendre puis tourner avec elle = passé (12 sur 12). **Falaise** (`obstacles.falaise`, type
  `falaise` d'`obstacles.js`) : 3 blocs gris (`decor.rocher`) collés au bord de l'eau (`recul`), enveloppe convexe,
  pousse sans tuer.
  **Section 7** (§41, PROVISOIRE) : morceau 110 raccourci à 4,5 m (point 6 inchangé), puis morceaux 111 à 120, tous
  `ciel: true`, sans mur : élargissement à **9 m**, **toboggan** (111 à 117, `toboggan: true`, l'eau descend de 8 m)
  avec 3 grandes courbes (droite, gauche, droite, rayon 22 m), puis ligne droite de la **balançoire** (`balancoire: true`)
  et passage de 6 m entre deux rochers (`rochers: true`) au **courant faible** (`toboggan: 0.25` : dans la vidéo, le
  radeau attend la balançoire ≈ 2,5 s ; au courant fort, un joueur seul ne pouvait pas l'attendre), **point 7** à
  757,0 m (`portique: true`, flèches 1 m après, barre 83,2 % ; SPEC.md §41 disait 751,0 m par erreur). Obstacles : 2 **rondins**
  en biais au bord (± 30°, 4 m, à moitié au-dessus du vide), **marteau** (`obstacles.marteau`, type `marteau`
  d'`obstacles.js`, couleurs `marteau…`) **FIXE** (aucun mouvement vu en 2,4 s) à gauche, juste au-delà du bord, à
  hauteur des hippos : sa tête tue, son manche pousse ; 3 **bouées** `grande` (droite, gauche, droite : au milieu du
  chenal on éclate sur la 1re, il faut slalomer) ; **balançoire** = `type: 'pendule'` avec `modele: 'balancoire'` (mêmes réglages, 9 s, mais
  ± 40° au lieu de ± 110° : `pendule.balancoire`, §43 ; 15-16 sur 20 seul à ± 110°, 8 à ± 40°), 13 m après
  le début de la ligne droite (on freine en sortant du toboggan : arrêté ≈ 8,6 m avant) ; rochers = 2 `falaise`.
  Mesures (joueur seul) : slalom à 6 m/s → devant la balançoire en 18,9 s ; balançoire départ arrêté 8 sur 10.
  **Section 8 et arrivée** (§42, PROVISOIRE) : morceau 120 raccourci à 4 m (point 7 inchangé), puis morceaux 121 à 132,
  **décor du canyon** (bambous, murs), eau calme sauf la **chute** (128 : 9 m, l'eau descend de 2,5 m, `toboggan: true`) :
  élargissement à 14 m, 2 légers virages avec une **croix** chacun (à ± 2,4 m du milieu, `sens: -1` ; on passe de
  l'autre côté, tout droit au milieu = éclaté), **porte** de deux **rondins courbés** (`courbe` du type `rondin`,
  `rondinCourbe` d'`obstacles.js`, en « ( ) », axes à ± 2,75 m : on passe à ± 0,6 m du milieu ; à ± 2,45 m c'était
  ± 0,25 m, trop dur), resserrement à 6 m, **balançoire 1** au goulet, chute, **marteaux FIXES** (type `marteau` avec
  `modele: 'sombre' | 'gris'`, `marteau8`, réglages `obstacles.marteau.sombre` / `.gris`, `penche` + = vers le chenal,
  − = vers l'extérieur) au-delà de la berge, hors d'atteinte (décor tant qu'on ne sait pas s'ils balancent), **balançoire
  2**, élargissement à 7,5 m, **ligne d'arrivée** à 865,0 m (`PARCOURS.arrivee` = 12 m dans le dernier morceau, sous le
  portique « ARRIVÉE » = celui du départ + pousses et feuilles roses au pied, `piedPlante` de `niveaux.js`), puis 10 m de
  chenal. Barre : la ligne est le dernier repère (100 %) de `reperes` (`jeu.js`). Écran de victoire : temps, **morts**
  (`onArrivee({ temps, morts })`), meilleur temps. Mesures (joueur seul) : slalom autour des croix à 3 m/s → devant la
  balançoire 1 en 17,5-18,8 s ; balançoires 8 sur 10 (à ± 110°, §42 ; ± 40° depuis le §43 : 8 sur 20 au hasard) ; sortie de chute à 6 m/s, freinage : arrêté 9,5 m avant la 2e.
  **Caméra** (§37) : `camera.distance` 9 m (validé en jouant, §43) ; `camera.gene` : rayons (Three `Raycaster`) du radeau vers la caméra, et de
  la caméra vers les coins de l'image, contre les **obstacles dessinés** assez hauts (groupes `userData.obstacle`,
  boule englobante pour ne tester que les proches) : touché → elle se rapproche sur la ligne, en douceur (rentre vite,
  ressort lentement), jamais à moins de 2,2 m. `.camera()` du moteur rend aussi `rapproche` (0…1) et `reelle` (m).
- Flottaison : en chaque point sous l'eau, poussée = densité × g × surface × profondeur + amortissement de la vitesse du point ;
  freinage horizontal et en rotation proportionnels à la part immergée, multipliés tous les deux par **`eau.resistance`**
  (§35 ; 0,30 depuis le §36, choisi par l'utilisateur et **validé en jouant** au §43 ; pas l'entraînement par le courant des toboggans) ; la rotation est freinée dans les **axes principaux** du
  radeau chargé (voir le piège Rapier). **Toujours des forces** (`addForceAtPoint`, remises à zéro
  à chaque pas), jamais des impulsions : Rapier découpe chaque pas en sous-pas (`iterations`) et y répartit les forces avec la
  gravité ; une impulsion donnée d'un coup laissait une fausse vitesse de −3/8 × g × pas (−0,061 m/s) sur un radeau immobile.
- **Profil télé du radeau** (§44, réglages `config.tv`) : **seulement avec `?tv=1`** dans l'adresse (`profilTv()` de
  `menus.js`, `/?tv=1#/radeau` ou `#/radeau?tv=1` ; `urlFor` garde `tv=1` et `debug=1`), jamais d'après le navigateur.
  Plein écran (barre de l'appli cachée, classe `r3d-tv`), pixel ratio 1, pas d'anticrénelage, **résolution interne de
  540p à 1080p** (`tv.hauteurs`, départ 720p) étirée sur l'écran. **Régulateur** (`creerRendu(…, { tv })` de `rendu.js`) :
  une mesure par seconde ; 2 mesures trop lentes (sous 92 % de 60 images/s, ou plus de 10 % d'images en retard) →
  **un cran** : résolution, puis distance d'affichage (brouillard et fond × 0,75 puis × 0,55), puis mode allégé
  (`passerEnLeger`), puis **30 images/s** (`rendu.intervalle()` : une image sur deux, la physique reste à 60 pas/s) ;
  remontée : la résolution seulement, après 8 s fluides, annulée si ça rame dans les 10 s (devient le plafond). Sur la
  télé, l'ancien régulateur (`surveille`) ne tourne pas. **Télécommande** : flèches + **OK** (Entrée ou code 23) dans
  tous les menus, focus très visible ; **Retour** (`GoBack`, `BrowserBack`, `Backspace`, codes 4 / 461 / 10009, ou
  retour de l'historique via `ctx.setBack(fn)` d'`app.js` : une seule action par appui, 400 ms) : nombre → titre,
  choix → nombre, partie → pause, pause → reprendre, victoire → quitter, titre → quitte la page. À 1 joueur : flèches
  = glisser, OK = péter (`touchesJoueurs` met les touches du J2 devant celles du J1). **Zone de sécurité** de 5 % des
  bords (`tv.marge`) pour la barre, le chrono, les morts, les boutons ; textes ≥ 2,6 % de la hauteur (`tv.texte`).
  Joystick et « Péter » à l'écran cachés. **Diagnostic** `?tv=1&debug=1` (`creerDiagnostic` de `diagnostic.js`) : en
  gros en bas à gauche, images/s, résolution de rendu, mode, crans du régulateur, appels de dessin et triangles,
  navigateur et version, WebGL 2 (+ carte graphique), WebAssembly, écran, mémoire. Moteur : `.qualite()` (ratio, fps,
  largeur, hauteur, leger, appels, triangles, geometries, textures, tv { hauteur, distance, cadence, plafond }),
  `.essaiTv(liste)` (fait passer de fausses durées d'image au régulateur, tests), `.scene` (mesures). La limite notée
  au §44 (décor en grands blocs, ≈ 280 appels et ≈ 350 k triangles par image) est réglée au §49 (décor découpé).
- **Manettes-téléphones du radeau** (§45, réglages `config.manettes`, couleurs `config.couleurs.manette`) : TV Mode à
  nous, **sans aucune mécanique ajoutée** (seules les commandes changent). Seulement avec `?tv=1` : l'écran titre a
  « Jouer avec des téléphones » → **salle d'attente** (`menus.salle`, `page.js`) : code de 4 lettres de
  `manettes.lettres` (pas de voyelle ni I L O Q U), QR code de `vendor/qrcode.js` (local) vers
  `…/#/manette?salle=CODE`, 4 places (portrait, nom, état, aller-retour avec `?debug=1`), « Lancer la partie »
  (`aria-disabled` sans joueur : il garde le focus), Retour = salle fermée (`adieu`). La télé fait autorité
  (`creerSalleTele` de `manettes.js`, `window.__radeauSalle` pour les tests) : places, animaux uniques, noms nettoyés,
  messages ≤ 200 caractères, débit ≤ 80/s, valeurs bornées, commandes périmées relâchées (0,5 s), silence de 3 s =
  déconnecté (hippo qui reste et arrête de péter), retour avec la même identité dans les 30 s (`retour`), puis place
  libérée (pendant la partie : hippo sans pilote, repris par le téléphone suivant). Partie : `jeu.partie(hippos,
  { noms, externe: (i) => salle.commandes(i) })` : `externe(i)` de `creerInterface` (`ui.js`) s'**ajoute** au
  clavier et aux manettes (même objet à chaque appel, rien n'est créé) ; `jeu.lireJauge(i, o)` → jauge envoyée au
  téléphone (`j`, 15/s au plus, si elle change) ; `jeu.nomsJoueurs(liste)` → `hud.noms`. Quitter la partie ramène à la
  salle (`finPartie`). Messages de la salle : `.r3d-annonces` en haut au centre. Transport (`transport.js`) :
  `creerSalle` / `rejoindre`, mode = `window.__radeauTransport` sinon `config.manettes.transport` (`peerjs` : adresse
  `ambiance-radeau-v1-<CODE>` sur le serveur public, données en direct ou par le relais de PeerJS). Page manette
  (`manette.js`, route `#/manette` de `app.js`, `MANETTE_META`, `?salle=` lu dans le hash ou avant) : code, choix de
  l'animal (les pris grisés) et nom facultatif (gardé dans `radeau:nom`), puis joystick flottant (moitié gauche,
  seule la part horizontale compte) et gros bouton « Péter » (moitié droite, vert puis couleur `couleurJauge` = calcul
  exact de `rougir`, §48),
  vibration via `buzz` (réglage de l'appli), Wake Lock, plein écran + paysage au premier appui, ni zoom ni défilement,
  aucun son ; identité dans `sessionStorage` (garde la place après un rechargement) ; reconnexion toute seule toutes les
  2 s pendant 60 s ; `la` chaque seconde.
  **Commandes des téléphones (§50, protocole version 2, `VERSION` de `manettes.js`)** : cause du retard irrégulier
  vu en vrai = canal PeerJS **fiable et ordonné** (un paquet perdu bloquait les suivants jusqu'à 449 ms) + appui court
  perdu entre deux pas. Maintenant : 2e canal WebRTC **négocié d'avance** sur la même connexion (`canalRapide` de
  `transport.js`, `config.manettes.canal` : `etat`, id 100, non ordonné, sans réexpédition ; état sauté si plus de
  `tampon` octets attendent) ; les liens ont `envoyerVite` (canal rapide, sinon le fiable) et la salle `info(lien)`
  (chemin, ICE, canal). État = texte `c<n>,<x>,<p>,<appuis>,<temps>,<geste>` (`texteEtat` / `lireEtat`, lu sans JSON
  ni objet créé) : la télé ignore un numéro ≤ au dernier (`stats().anciens`), les numéros repartent à chaque liaison.
  Téléphone : un envoi tout de suite à chaque appui / relâchement / début ou fin de glisse (par le rapide ET le
  fiable), puis `manettes.envois` (60/s) pendant un geste même immobile, jusqu'à `envoiMax` (120/s) si le joystick
  bouge vite, encore `traine` ms après ; relais WebSocket : `relais.envois` (30/s). Télé : `commandes(i)` lu au début
  de chaque pas de physique ; un appui pas encore vu (`appuis` > `appuisLus`) fait péter ce pas (« coup de pouce »).
  Pings par le canal rapide. Mesures (`mesures()` de la salle, `lignesMesures`, `jeu.images()`), panneau en haut à
  gauche en `?tv=1&debug=1` (2 colonnes au-delà de 2 téléphones) : image de la télé, chemin + ICE + canal, aller-retour
  (variation, pings perdus), âge au pas de physique (sans horloge commune : retard sur l'état le plus rapide des 10 s +
  moitié du plus court aller-retour), plus grand écart entre messages pendant un geste, messages perdus.
  **Connexion (§46)** : première connexion = « Connexion à la télé… » pendant `manettes.connexion` (15 s) AU PLUS, tout
  compris (serveur, télé, chemin, « bienvenue »), puis écran d'échec (`data-ecran="echec"`, `data-cause`) avec la
  cause (`introuvable`, `injoignable`, `reseau`, `serveur` : types d'erreur de `rejoindre`), un conseil, « Réessayer »,
  « Nouvelle connexion » (efface `radeau:manette:id` de `sessionStorage`), « Changer de code ». **« Liaison perdue »
  seulement après une vraie liaison** (`etabli` : « bienvenue » reçu) : ne jamais appeler `perdu()` pour une première
  connexion. **Diagnostic toujours visible** (petit, sans `?debug=1`) : `cb.surDiag(d)` du transport (serveur, salle,
  essais, ice, chemin, candidats, erreur, force), mis en mots par `lignesDiag` de `manettes.js` : `.mnt-diag` en bas du
  téléphone, `.r3d-salle-diag` en bas à droite de la salle d'attente (`creerSalleTele(…, { surDiag })`, `ecranSalle.diag`).
  Serveurs WebRTC : `manettes.ice` (STUN Google, TURN de PeerJS en UDP + TCP, Open Relay et freestun.net NON VÉRIFIÉS) ;
  relais imposé : `?relais=1` dans l'adresse ou `window.__radeauIce = 'relais'`. La télé ferme une tentative sans
  liaison après 15 + 5 s et le dit. Un TURN public n'est pas fiable en 4G (§46).
  **Page manette (§48)** : style du jeu sur téléphone (pas de capture fournie : modèle = `.r3d-stick` / `.r3d-pet`),
  fond de l'appli (`--page-bg`), couleurs `COULEURS.manette` (`stick` pêche, `boule`, `pet` = verts du bouton du jeu,
  `panneau`, `champ`, `choisie`…). **Joystick flottant** (moitié gauche) : il apparaît sous le pouce, le cercle suit le
  pouce, la boule reste dans le cercle, seule la part horizontale est envoyée, zone morte `manettes.stick.zoneMorte`,
  retour en douceur `manettes.stick.retour` (dessin seulement ; `x = 0` part tout de suite) ; dessin par
  `requestAnimationFrame` en `translate3d`, zone mesurée seulement à l'appui (aucune remise en page en glissant).
  **Toute la moitié droite = « Péter »** (`.mnt-cote-pet`, le rond `.mnt-pet` n'a pas d'événements) : vert au repos,
  mélangé à la couleur de la jauge à mesure qu'elle monte (`--mnt-p1…p4`, `--mnt-pt` ; `--mnt-jauge` = couleur exacte
  des fesses). Têtes d'hippos en SVG (`teteHippo` de `hippos.js`, d'après les traits de `personnages.hippos`).
  « Tourne le téléphone » (`.mnt-tourne`) à la verticale pendant la partie (tout relâché) ; un changement de taille en
  paysage (plein écran) ne relâche rien. Viewport `user-scalable=no` tant que la page est ouverte.
  **Relais WebSocket (§47, `manettes.relais`)** : la télé écoute AUSSI sur le relais MQTT chiffré des jeux en ligne
  (`RelayHub` de `js/online/relay.js`, salle `radeau-v1-<CODE>`, à part des salons) ; serveur PeerJS injoignable ou
  lent (> `peerTele` s) → salle par le relais seul, PeerJS branché ensuite s'il répond. Téléphone (`relaisTelephone`
  de `transport.js`, même protocole que `relayConnect` mais **tous les serveurs en même temps**, un identifiant par
  serveur, les perdants retirés par « x ») : WebRTC d'abord, relais après `direct` s ou tout de suite si WebRTC échoue
  (ou si la dernière liaison à cette salle était par le relais, `relaisRetenu`) ; la première liaison ouverte gagne.
  La télé ne compte un téléphone du relais qu'à son premier message. « Code introuvable » = peer-unavailable ET pas de
  réponse sur le relais en `introuvable` s. Diagnostic : `relais`, `relaisServeurs`, `relaisTotal`, `seul`, chemin
  `websocket`. Relais seul imposé (essai) : `?relais=ws` ou `window.__radeauRelais = 'seul'`. `relay.js` exporte
  `relayServers` et `relayBase` pour ça. Mesuré du bac à sable (seul shiftr.io joignable, proxy) : aller-retour
  380-530 ms ; chez l'utilisateur : inconnu (lire avec `?debug=1`).
- **Décor découpé (§49, `morceaux.js`, réglages `config.decor`)** : à la fin de `construireNiveau`, `decouperDecor`
  reprend tout ce que le niveau a ajouté à la scène (`scene.children.slice(debutScene)`). Chaque section (entre deux
  points de passage, `bornes`) est coupée en morceaux d'au plus `decor.morceau` m (40) ; un bout de décor va dans le
  morceau de l'endroit du parcours le plus proche (`chemin.grilleS`) s'il est à moins de `decor.pres` m (30) du milieu
  du chenal, sinon dans une case de terrain de `decor.case` m (80) ; un objet de plus de 10 m de rayon est coupé
  triangle par triangle. Dans chaque lieu, **tout ce qui se dessine pareil devient un seul objet** : une matière
  Lambert simple (sans texture, opaque, sans pochoir) est convertie (couleur et `emissive` dans les sommets, attributs
  `color` et `lueur`, une matière par face et décalage de profondeur ; facettes = normales de face ; `DoubleSide` =
  deux faces dos à dos) ; les autres (sol au pochoir : par **section entière** ; panneaux à texture) gardent leur
  matière. À chaque image, `niveau.voir(camera)` (appelé par `jeu.js` avant `rendu.dessiner()`, aussi en pause et dans
  `echantillon`) montre les morceaux et les objets dont la boule touche le champ de la caméra **jusqu'au bout du
  brouillard** (au-delà, tout a déjà la couleur du ciel). Règles : `userData.garder = true` = pas touché (traînées
  additives, brume, `trou` du pochoir : ordre des transparents et un seul appel) ; un obstacle avec un nœud
  `userData.bouge = true` (croix, anneaux, plaques, barrières, pilon, portes, pendules) n'est fusionné que **dans son
  propre repère** (pièces qui bougent ensemble) ; les obstacles fixes fusionnés restent dans la scène, **cachés** : la
  caméra (`camera.gene`) lance ses rayons sur eux (`Raycaster` et `Box3.expandByObject` ignorent `visible`). Les objets
  fusionnés ont `raycast` vide. Simplifications sans perte visible : `simplifierRangees` (rangées alignées à 1 cm :
  eau, berges, bambou, rebord, auge, rouleaux), `simplifierColonnes` (milieu uni de l'eau), `simplifierSol` (carrés
  plans du sol, pente comprise, en éventails ; bord avec tous les sommets utilisés par les voisins : pas de fente),
  cônes d'herbe et troncs sans fond. **Ne pas simplifier les traînées** (rangées retirées → pixels différents sur
  les traits). Mesures : `.decor()` du moteur (morceaux, visibles, longueurs, sections, cases, objets, sommets,
  triangles, mobiles, sol { plans, cases, triangles, avant }), `.vue({ position, cible, monde: true })` (caméra fixe
  dans le repère du monde, captures avant/après). Profil télé, 1 joueur : au plus ≈ 131 appels et ≈ 122 k triangles
  (dont radeau + hippo + écume ≈ 41 appels et 17 k triangles, hors décor), contre 380 et 372 k avant.
- **Aucune allocation par image** dans la boucle du radeau (§44) : fonctions qui remplissent un objet donné
  (`chemin.a(s, d, o)`, `chemin.localiser(x, z, indice, fenetre, o)`, `placeSurBord(angle, cfg, o)`, `placeDessin(…, o)`,
  `qMul(a, b, o)`, `versMonde(p, q, t, o)`), objets de travail en tête de module (`PT`, `FORCE`, `COUPLE`… de
  `radeau.js`), rappels de contacts Rapier sortis des boucles, `for` au lieu de `forEach`/`map`/`every`. Garder ce
  style dans tout ce qui tourne à chaque pas ou à chaque image (voir le piège « Rapier : chaque appel crée un objet »).
- Vieilles télés : matériaux Lambert, pas d'ombres calculées, brouillard, pas d'anticrénelage en `html.lite`, résolution qui baisse
  sous 40 images/s, et **mode allégé automatique sous 30 images/s** (2 mesures de suite, `rendu.legerSous` / `legerApres`, §21) :
  `passerEnLeger` de `jeu.js` (classe `lite` sur tout le site, `rendu.alleger()`, nuage refait en léger) ; pas sous
  `navigator.webdriver` (tests : `mesureImages(fps)`). Compteur d'images/s en grand en haut du panneau `?debug=1` (`ui.compteur`).
  **Toutes les couleurs** sont dans le bloc `COULEURS` en tête de `config.js` (`config.couleurs`, §23) : référence = captures
  Steam (eau #35a7e6, plancher #95b85a), TikTok seulement pour les formes. Ne pas écrire de couleur ailleurs.
  **Radeau dessiné** (`creerRadeauVisuel`, réglages `radeau.forme`, visuel seulement : la physique reste un cylindre) : tube
  turquoise (`LatheGeometry` d'un rectangle arrondi) qui dépasse du boudin, boudin, plancher en planches, 4 poignées (disques
  + sangles) et 8 pinces (X + pièce grise) en `InstancedMesh`, PROVISOIRE. **Écume** (`ecume.js`, réglages `config.ecume`) :
  boucles de sillage (une texture d'anneau au pinceau, une boucle tous les `tous` m parcourus, qui prend la couleur de
  l'eau en vieillissant), trait au ras de l'eau, éclaboussures des pieds. **Eau** unie, plus claire près des bords
  (couleurs par sommet). **Décor du niveau 1** (`niveaux.js`, vidéo 0 à 18 s) : bande orange basse + bambou, sol orange,
  plateaux rouge saumon en couches (blocs regroupés en `InstancedMesh` par forme et couleur), herbe, arbres, rochers gris ;
  murs et sol de la physique inchangés. Obstacles, largeur du chenal (2 à 3 radeaux au début du jeu, 4 chez nous) et
  éléments de la fin du jeu : étapes suivantes (§23). Il faut **WebGL 2 et WebAssembly** (sinon la page le dit). Three.js : la 0.183.2 est la dernière livrée en
  version compacte (la 0.187 ferait 2,1 Mo) ; Rapier : la 0.19.3 (2,2 Mo) et non la 0.21 (4,3 Mo, corps mous inutiles).
- **Sons du radeau** (`audio.js`, réglages : bloc **`sons`** de `config.js`, tous PROVISOIRES, l'utilisateur les règle à
  l'oreille). **Pets = fichiers de l'utilisateur** (`assets/sons/`, SPEC.md §25 : les pets fabriqués « sonnaient comme un
  moteur ») ; **plouf, choc et musique fabriqués avec WebAudio** (§24). Un seul contexte audio, créé **seulement pendant un
  appui** (`debloquerSon()` : bouton « Jouer » de l'écran titre, bouton muet, `pointerdown`/`keydown`) ; page cachée = pause.
  **Fichiers chargés à l'ouverture de la page** (`prechargerSons(CONFIG)` dans `page.js`, décodés dans un
  `OfflineAudioContext` : pas besoin d'appui) : une voie, **silence du début et de la fin coupé** (le pet long a 0,49 s de
  silence au début), **même niveau** (passage le plus fort sur 50 ms = `NIVEAU`) ; pas encore chargés → rien ne sonne
  (jamais en retard). Pet long : `preparerBoucle` égalise le volume dans la boucle (`maintenu.boucle`) et fond sa fin dans
  ce qui précède son début (fondu à puissance constante) : lecture en boucle native (`loop`, `loopStart`, `loopEnd`).
  `creerMoteur(contexte, cfg)` : sortie général → limiteur → écrêtage doux (≤ 0,98) ; bus pets (volume en 1/√n quand
  plusieurs pètent), effets, musique. `debutPet(i)` : un pet court au hasard tout de suite, et le pet long programmé à
  `maintenu.seuil` (annulé si on lâche avant) qui prend le relais, vitesse de lecture qui monte ; vitesse = hauteur du
  hippo (`pets.hippos`) × petite variation. `finPet(i)` : fondu (`maintenu.fin`) ; montée arrêtée par `cancelAndHoldAtTime`
  **puis `setValueAtTime`** (voir piège WebAudio). `pfff(i)` : une fois par blocage. **Éclatement** : `sons.eclatement.fichier`
  (vide = aucun son, et **rien de fabriqué** : l'utilisateur fournira le fichier, à mettre dans `assets/sons/` avec sa
  ligne dans `CREDITS.md`), chargé comme les pets, `eclatement()` du moteur. `plouf`, `choc` (le jeu lit les
  contacts Rapier du radeau : nouveau contact avec un mur à plus de `choc.vitesseMin` m/s, sans toucher à la physique),
  musique « chill » programmée par petits morceaux (`musique.planifier`). `creerSons(cfg, { lite, musique })` (`musique: false` : sans musique, téléphones de La course des radeaux) suit l'état des joueurs à chaque
  pas de physique (`sons.joueurs(joueurs, commandes)`). **Bouton muet** = icône 🔊/🔇 dans la barre du haut (`page.js`),
  c'est le réglage « Sons » de l'appli (`couperSon`). `ecouterHorsLigne(cfg, scenario)` : même moteur dans un
  `OfflineAudioContext` (les tests mesurent pic, durées, période de la boucle).
- Service worker : `vendor/3d/` et `assets/sons/` ne sont **pas pré-chargés** (3,5 Mo pour tous les visiteurs) ; ils vont
  dans leur propre cache (`LIB_CACHE`, `ambiance-3d-<version>`) la première fois qu'on ouvre la page, et y restent d'une
  version à l'autre.
- Ne pas exécuter Three.js/Rapier ailleurs que dans le navigateur de test (`local/radeau3d.test.cjs`) : voir le piège « code
  téléchargé ». Leur interface se lit dans les fichiers `.d.ts` du paquet (grep), sans l'exécuter.

## Animations « comme en vrai » (fluidité)
L'utilisateur tient à ce que les jeux soient **fluides et satisfaisants** : on manipule directement (glisser plutôt que taper des numéros),
et ce qui bouge en vrai bouge à l'écran (jeton qui tombe, carte qui se retourne, dé qui roule). Outils existants, à réutiliser :
- **Classer en glissant** : `sortList(textes, { order, top, bottom, labels, locked, onChange })` (`js/sortable.js`) → `{ el, order(), lock(),
  check(solution) (vert/rouge), settle(solution, étiquettes) (les cartes glissent à leur vraie place), destroy() }`. Doigt, souris et flèches
  du clavier. Dans l'ordre !, Dans sa tête. Tests : `tests/lib/sort.cjs` (`sortByDrag`, `dragTo` : vrais glisser-déposer à la souris).
- **4 en ligne** (nom générique : ne pas reprendre le nom commercial d'un jeu existant) : `c4View({ onPick })` → `setTurn(joueur, peutJouer)`,
  `drop(case, joueur)` (promesse : la main se place, enfonce le jeton, il tombe derrière la façade et rebondit), `win`, `clear` (les jetons
  tombent par le bas), `nope`. **Morpion** : `tttView` (grille et symboles tracés au feutre, ligne gagnante barrée).
- **Planche à dessin** (`js/canvas.js`, Je dessine et Téléphone dessiné) : `createBoard({ editable, onOp })` (journal d'éléments
  rejouable : traits `s` avec pinceau `b` (feutre, plume `cal`, bombe `spray` à points tirés d'après l'id du trait, néon), opacité
  `a`, miroir `m` ; remplissage `f` ; formes `h` (trait droit, rectangle, ellipse, pleines `fl`) ; repère `c` « tout effacé »
  qu'on peut annuler ; ops `a` (points ajoutés), `u` (annuler), `full`), annuler / refaire, zoom (molette, deux doigts,
  outil « Zoom »), `restrict({ palette, minW, mirror, maxActions, blind })` (défis), `exportLog()` (journal simplifié) ;
  `createTools(board, { full })` : barre d'outils complète (crayon, gomme, remplir, pipette, formes, zoom, annuler / refaire,
  pinceaux, miroir, tout effacer, plein écran `draw-full` avec la planche à côté des outils en paysage, 24 couleurs + toutes
  les couleurs, taille, opacité, raccourcis clavier) ; sur un écran étroit, les puces non choisies passent en icônes
  (requêtes `@container` sur `.tools`). `validLog` / `cleanLog` (journal reçu d'un joueur : vérifié, champs inconnus retirés),
  `replayInto(planche, journal)` (le dessin se retrace trait par trait, `{ done, finish, stop }`), `logToCanvas(journal)`.
- **Cartes** : `flip3(face, dos)` / `revealCard(carte, classes)` (`js/games/paquet.js`) : la carte tirée arrive face cachée et se retourne en 3D.
  Memory : `memBoard` (`js/plateau-vue.js`), cartes 3D gardées d'une mise à jour à l'autre.
- **Dés** : `tumble(dé)` (`js/common.js`, dé créé par `dieFace`) : il tourne, ses faces défilent, il retombe sur sa valeur.
- **Roue, bouteille** : `spinTicks(élément, nbCases, { pointer, ms, onTick })` : un tic à chaque case qui passe vraiment (angle lu à chaque image).
- **Bataille navale** : `mer()` (`js/bataille-vue.js`) : le tir tombe du ciel, gerbe d'eau, explosion, épave.
- Divers : `.reveal-in` (carte secrète qu'on retourne : rôle, mot), `drawing(n, true)` du Pendu (trait qui se trace),
  sons `sfx.clack`, `card`, `rattle`, `splash`, `scribble`.
- **Podium de fin** : `podium` / `celebrate` (`js/podium.js`, voir plus bas).
- **Secousse d'écran et vibration graduée** (`js/secousse.js`, décembre 2026, plan d'amélioration des jeux .io, lot 1.5) : `secouer(élément, force 0…1)` (Web Animations, rien en animations réduites ni en `html.lite`, un tremblement faible ne remplace pas un fort) et `motifVibration(force)` pour `buzz`. Branchés sur Slither.io et La conquête (mort = 0,9, kill = 0,5, télé = 0,25) et sur Diep.io (lu dans la vue du joueur : `me.vivant` qui passe à faux, `me.kills` qui monte ; les téléphones qui ne sont pas l'hôte vibrent aussi, l'hôte vibre déjà par `diepSfx`). Limite connue : les téléphones qui ne sont pas l'hôte n'entendent aucun son de Diep.io (`sfxEv` n'est pas dans le paquet du monde). Test : `unit/secousse.test.mjs`.
- **Aide du premier lancement** (`js/online/aide.js`, lot 1.2) : `aideDebut(parent, jeu, { tactile, clavier })` → `{ montrer, cacher, destroy }` : encadré « Comment jouer » en bas de l'écran, **une seule fois par jeu** (clé `aide:<jeu>`), montré au « Partez ! » (pas pendant le compte à rebours : il cachait le texte), fermé après 2,5 s de lecture au premier toucher, mouvement ou touche, ou après 9 s ; textes tactiles ou clavier selon `surOrdinateur()`. Branché sur Slither.io, La conquête (`m.el`) et Diep.io (`jeuWrap`). Emojis seulement ceux de la table d'icônes (🖱️ et ⌨️ n'y sont pas : 💻 et 🎮).
- **Écran de mort commun** (`js/online/mort.js`, lot 1.1, Slither.io et La conquête) : `ecranMort(parent, { onRejouer })` → `{ maj(info | null), visible, destroy }` : pendant les 3 s avant le retour, carte en bas de l'écran (la caméra est centrée sur la saucisse : ne rien poser au milieu) avec le tueur (tête de son personnage), la phrase, 3 chiffres (`dureeTxt`) et « Rejouer tout de suite » (touche Entrée), grisé 0,7 s. Le moteur garde le **bilan de la vie** dans l'entité (`e.bilan` : `par`, `comment`, taille max / cases max, durée, kills / boucles ; `vieT0`, `vieMax`, `vieK0` / `vieP0` remis à chaque réapparition) et `rejouerMaintenant(w, e)` (refusé 0,7 s après la mort, action `{ type: 'respawn' }`). La vue d'un joueur a `v.mort` (seulement mort pendant la partie). La bulle « bad » du même événement est retirée quand la carte est là. Diep.io a déjà sa carte (`.dp-death-card`).
- **Mode allégé des jeux .io** (21 décembre 2026, plan jeux .io lot 3.3 « vieux téléphones et télés lentes » ; décisions de l'utilisateur : **automatique
  en cours de partie** « Oui, tout seul », Diep.io allégé = **netteté + petits effets**, **la vue d'ensemble de la télé n'est pas touchée**, le champ de
  vision des joueurs ne change **jamais** ; le **mode Entraînement de Diep.io (lot 2.5) est refusé** et **le lot 2.7 « accessibilité » (mode daltonien, taille et sensibilité du joystick, mode une main) aussi** (« oublie le lot 2.7 », 21 décembre 2026) : ne pas les proposer). Les règles, l'état du monde et le
  réseau ne changent pas (mondes de robots seuls identiques à avant). **Automatique** : `surveillerImages()` de `js/online/leger.js` → `{ image(), destroy() }`,
  appelé à chaque image par les boucles de Slither.io, La conquête et Diep.io (téléphone, télé, et menu de Diep.io) ; `creerMesure(opts)` (logique pure,
  `unit/leger.test.mjs`) : **3 fenêtres de 1 s de suite sous 30 images/s** (`SEUIL_IMAGES`), après **2 s de mise en route** (chargement, premières
  compilations), un trou de plus de 2,5 s entre deux images ou une page cachée **recommencent** la mesure (images arrêtées ≠ appareil lent) → `passerEnLeger()` :
  classe `lite` sur `<html>` + `applyTheme()` (comme `app.js` sur l'accueil et `radeau/jeu.js`), **pour la visite seulement** (rien gardé). **Rien sous
  `navigator.webdriver`**, sauf si la page pose `window.__legerEssai = { fps, fenetres, fenetreMs, chauffe }` (porte d'essai des tests). **Ce que fait `lite` dans les
  dessins** : Slither.io et La conquête : **résolution 1×** au lieu de 2× (`dpr = lite ? 1 : min(2, devicePixelRatio)` dans `taille()`, relue quand `info.lite`
  change : `liteTaille`, canvas et cache de la carte refaits), en plus de ce qu'ils coupaient déjà (pulsations, halo de boost, ombre, éclats, personnages
  animés) ; **Diep.io** (qui n'avait aucun mode allégé) : `creerRenduDiep` lit `html.lite` à chaque image (`opts.lite` pour surcharger) : **1×**, plus de cercles
  d'explosion (`w.fx`), halo vert des formes sans pulsation, halo d'invincibilité fixe (l'info reste), mini-carte à 1× et repeinte une image sur deux,
  `css/jeux.css` : plus de transition de largeur sur les barres (`.dp-score-bar`, `.dp-xp`, `.dp-stats`, `.dp-tv-ctrl-hp`). **Coûts par image supprimés dans
  tous les modes** (aucun changement visible) : `getBoundingClientRect` à chaque image (`ResizeObserver` à la place, relu aussi quand la résolution change ou
  tant que la boîte est cachée), `getComputedStyle` de `estSombre()` (cache d'une seconde), `classement(w)` (filtre + copie + tri, ×2 par image) remplacé par
  **`premierDuClassement(w)`** de `diep-core.js` (un seul passage, mêmes égalités : testé contre `classement(w)[0]`), taille CSS de la mini-carte relue 2 fois
  par seconde. **Mesuré** (Chromium du bac à sable : dessin logiciel, chiffres de processeur, **pas** ceux d'un vrai téléphone ; `peindre` + lecture forcée des
  pixels, 200 images) : téléphone 390 × 700 dpr 2 : 3,2 → 2,9 ms (normal, bruit), **1,9 ms allégé** ; Maze 18 000² : 3,6 → 2,8 ms, **1,4 ms allégé** ;
  télé 1280 × 720 : 5,5 → 6,4 ms (bruit), **2,5 ms allégé**. La simulation (`pas(w, dt)`, hôte) coûte ≈ 0,5-0,6 ms par pas (≈ 30-36 ms par seconde simulée,
  800 à 1 000 formes, 10 robots) : **le dessin domine**, pas la simulation. **Non fait, volontairement** : moins de formes ou champ de vision réduit pour un
  hôte lent (changerait le jeu). **À confirmer sur un vrai vieux téléphone** (je ne peux pas le mesurer). Tests : `unit/leger.test.mjs` (mesure, faux DOM,
  `premierDuClassement`), `online/leger.test.cjs` (les 3 jeux à dpr 2 : 2× → 1× → 2× en pleine partie sans canvas vide ni erreur, porte d'essai dans le menu de
  Diep.io, jamais tout seul sans la porte).
- **Netteté et fluidité de la télé** (22 décembre 2026, demande de l'utilisateur : « garantir aucun lag sur le mode tv et que l'image soit au moins
  nette » ; zéro lag n'est **pas** garantissable : puissance de la télé, Wi-Fi, traitement d'image) : `js/online/tele-qualite.js`. Causes lues dans le
  code : toute télé reconnue est en `html.lite`, donc dessinée à 1× (540 lignes si elle annonce 960 × 540 à 2×) ; et la télé fait tourner la partie,
  avec un pas plafonné à 0,05 s : sous 20 images/s, **le jeu lui-même ralentissait**. **Réglage** (`reglerTele`, démarré par `createTvUi` juste avant
  `tvMount` pour tout jeu qui a `frame`, arrêté par `setMode` ; rien à faire dans un nouveau jeu) : crans `CRANS` = tout → sans effets (`html.lite` posé
  puis retiré) → 1080 → 900 → 720 lignes, jamais moins, jamais plus fin que `devicePixelRatio` ; télé reconnue = part de 1080 sans effets et n'y monte
  pas plus haut. `creerRegulateur` (logique pure) : 2 s sous 42 images/s = un cran de moins, 8 s à 48 ou plus = un cran de mieux ; remontée ratée =
  ce cran n'est plus essayé ; si descendre n'apporte pas 15 % d'images, retour à l'image nette et on n'y touche plus (`fige` : télé bloquée à 30 images/s).
  Cran gardé d'une partie à l'autre (la visite). Seuils `SEUILS` **PROVISOIRES**. **Un dessin de jeu prend sa résolution par `ratioDessin(lite)`** et la compare
  à chaque image (`!== dpr` → `resize`) ; hors télé, elle rend la règle d'avant. Les écrans télé n'appellent plus `surveillerImages` (téléphones : inchangé).
  **Vitesse** : `rattraper(ecoule, avancer)` dans `Host.startFrames` (tous les hôtes, téléphones aussi) : le jeu avance du vrai temps, par tranches de
  0,05 s, 0,25 s au plus par image, arrêt après 40 ms de calcul ; un trou de plus d'1 s = pause. **Diagnostic** : bouton 📊 de la barre de la télé ou
  touche **D**, pendant ces jeux seulement (`.tv-diag` : verdict, images/s, résolution, écran annoncé, liaison et ping de chaque téléphone par
  `liaisons()` de `room.js`). Rien ne se règle sous `navigator.webdriver`, sauf `window.__teleEssai`. **Non vérifié sur une vraie télé.** Une télé qui annonce
  960 × 540 à **1×** reste floue : le navigateur ne donne pas plus de pixels (le diagnostic le montre). Tests : `unit/tele-qualite.test.mjs`,
  `online/tele-qualite.test.cjs` (`tvSim({ dpr })`).
- **Ping discret** (21 décembre 2026, plan jeux .io lot 3.6 ; décision de l'utilisateur : **petit texte toujours visible**, « 45 ms » vert / orange / rouge,
  l'hôte voit aussi son joueur le plus lent) : **aucun message de plus** sur le réseau. `Client` (`room.js`) envoie déjà un `ping` toutes les 4 s (et
  dans `check()`) : il devient `{ t: 'ping', i: n, r: dernierMs }` ; l'hôte répond `{ t: 'pong', i }` et range le `r` (nombre borné) du joueur
  (`Host.noterPing`, `Host.pings()` : seulement les joueurs connectés et les mesures de moins de 15 s) ; le joueur calcule l'aller-retour à l'arrivée du
  `pong` (`mesurerPong`, un premier ping tout de suite après `welcome`, mesures remises à zéro par `adopt()` quand la liaison change). Une ancienne
  version sans `i` ne mesure rien et rien ne casse. `js/online/ping.js` (pur, `unit/ping.test.mjs`) : médiane des 5 dernières mesures
  (`creerMesurePing`, ignore ≤ 0 et > 10 s), `niveauPing(ms)` (`bon` < 90, `moyen` < 200, `lent`, '' si inconnu : seuils **à nous**, à retoucher en
  jouant), `texteMs`, `pingPlusLent`. `modesCo()` donne `ms` (joueur : le sien ; hôte : le plus lent des autres) et `lent` (son prénom) ;
  `gctx.liaison()` = `{ mode, n, ms, lent }`. **Affichage** : barre du salon `.ping-co` (`pingPill` / `majPing`, relue avec `majConnexion()` toutes
  les 1,5 s ; **sous 600 px, petite étiquette posée sur le bas du bouton ⋯** : en ligne avec le titre, elle le coupait à 390 px), manette plein
  écran `.mt-ping` à côté du ⋯ (`majLiaison` de `manette.js` : Slither.io, La conquête, La course des radeaux), Diep.io `.dp-ping` dans
  `.dp-top-left` (minuteur 1,5 s nettoyé dans `destroy`), menu ⋯ (« Bob : direct · 45 ms »). **Limites** : mesuré sur la connexion normale (le canal
  rapide peut être un peu plus vif) ; **l'hôte n'a pas de ping à lui** (il voit son joueur le plus lent) ; rien dans les jeux hors temps réel (la
  barre du salon l'affiche partout). Test : `relay/direct.test.cjs` (couleur et texte chez Bob, Chloé et l'hôte, menu, manette, 320 / 390 px).
- **Nappe de saison et de nuit** (21 décembre 2026, plan jeux .io lot 3.6 ; décision de l'utilisateur : **nuit + Noël + Halloween**, automatique) :
  `js/nappe.js` (pur) : `VARIANTES` `classique` (les couleurs d'avant, **à l'identique**), `nuit`, `noel`, `halloween`, chacune avec `nappe` (Slither.io :
  `fond` / `bande` / `croix` du vichy, couture `fil`, `contour` de la saucisse) et `carte` (La conquête : `dehors`, `joint`, `vide`, `vide2`, `miniJoint`).
  `choisirVariante(date, sombre)` : **la fête passe avant la nuit** — Noël du 1er décembre au 6 janvier, Halloween du 20 octobre au 1er novembre — puis
  `nuit` si le thème de l'appli est sombre, sinon `classique`. `themeEstSombre()` de `js/themes.js` (luminance du `base` du thème < 55 :
  nuit, cerise, néon, synthwave, terminal, arcade, luxe, minimal, galaxie, halloween, aurore ; le thème par défaut « Ambiance » n'est PAS sombre ;
  la règle `estSombre()` de Diep.io, plus large, n'a pas bougé). `lireVariante()` (cache d'une seconde) est relue à chaque image par
  `creerArene` (`slither-art.js` : le motif `pat` est refait quand la variante change, le fond de la boîte aussi) et `creerCarte` (`conquete-art.js` :
  `cacheSc = 0` refait le cache de la carte). **Le contour de la saucisse suit la variante** (clair sur nuit et Halloween, sinon il disparaîtrait).
  **Tests** : sous `navigator.webdriver`, `lireVariante()` rend **toujours la classique** (aucun test ne dépend de la date) sauf si la page pose
  `window.__nappeEssai` (`'nuit' | 'noel' | 'halloween' | 'classique'`) ou `window.__nappeDate` ; `etat()` de Slither.io rend `nappe` (contour), celui
  de La conquête `carte` (couleur des cases vides). **Lisibilité** (`unit/nappe.test.mjs`) : contour ≥ 3:1 sur fond / bande / croix, et les 25 couleurs de
  personnage ≥ min(1,4, contraste de la classique − 0,05) sur les cases vides. **Faiblesse d'avant, gardée** : le territoire BLANC est presque invisible
  (≈ 1,05:1) sur les cases vides claires (classique et Noël). Réglé à l'œil sur des captures des 4 variantes ; **pas de réglage « choisir sa nappe »**
  (non demandé : la variante est automatique).
- **Effets cosmétiques** (21 décembre 2026, plan jeux .io lot 3.5 ; décisions de l'utilisateur : **vus par tout le monde** (téléphones et télé), choisis
  dans l'onglet **« Effets » de « Ton personnage »** (accueil et salon), débloqués par les **records gardés dans le téléphone** (lot 2.6), **aucun effet sur
  l'équilibre** ni sur l'état du monde et le réseau de jeu) : le personnage a un champ **`effets`** = `{ slither?: id, conquete?: id }` (`nettoyerPerso`,
  `clePerso` : un effet de plus change la clé, donc le salon renvoie le personnage ; `habiller()` l'ignore) qui voyage avec tout le reste (`hello`,
  `room.players[].perso`, `lobby:profil`, vues `persos[].perso`) : **aucun message de plus**. `js/effets.js` (sans DOM, `unit/effets.test.mjs`) : `EFFETS`
  (3 par jeu, seuils **PROVISOIRES** à retoucher en jouant) — Slither.io : « Contour doré » (taille record ≥ 300 cm), « Traînée d'étoiles » (vie la plus
  longue ≥ 60 s), « Onde arc-en-ciel » (≥ 600 cm) ; La conquête (affichée « Paper.io ») : « Territoire à pois » (record ≥ 10 %), « Territoire étoilé »
  (≥ 25 %), « Aura brillante » (1 victoire) ; `nettoyerEffets` (ids connus, jamais d'objet partagé), `effetPorte(perso, jeu)`, `majDeblocages(jeu?)` (clé
  `effets:debloques` ; **un effet gagné le reste même si on efface les statistiques** : la fenêtre « Effacer » le dit), `texteProgres` (« 180 / 300 cm »).
  **Onglet « Effets »** (`vueEffets` de `perso-ecran.js`, vue paresseuse, 10e onglet, la bulle `.pe-nb` compte les jeux qui ont un effet) : deux blocs
  (`.pe-effets-jeu`), une carte `.pe-effet[data-jeu][data-effet][data-etat="libre"|"verrou"]` par effet avec « Aucun » en premier (aperçu SVG de
  `effets-apercu.js` à la couleur du personnage, refait quand elle change) ; verrouillé = aperçu pâli + cadenas + condition + barre et chiffre d'avancée,
  `aria-disabled` (**Playwright le croit inactif : `click({ force: true })`**) ; le toucher le fait trembler et un toast rappelle la condition ; un effet
  gagné depuis la dernière visite porte « Nouveau » ; toucher l'effet choisi le retire ; « Au hasard » n'y touche pas. **Toast** « Nouvel effet débloqué :
  … (Ton personnage → Effets) » : `annoncerEffets(jeu)` de `js/online/effets-annonce.js`, appelé par `slither.js` et `conquete.js` quand `noterMort` /
  `noterPartie` renvoie vrai. **Dessin** : Slither.io (`dessinerSaucisse(…, effet)`) — *or* = liseré doré sous le contour noir, *arc* = 3 passes de traits
  pointillés de teintes qui tournent, *étoiles* = étoiles à 4 branches sur les 60 % de la queue ; les deux animés sont **coupés en `html.lite`**, fixes en
  animations réduites ; `etat().effets` = `[{ k, effet, anime }]` des saucisses dessinées (seules celles en vue) et `__slither().effets` (téléphone) = ce
  que le téléphone sait de chacun. La conquête — *pois* / *étoilé* peints dans le cache de la carte sur les cases du joueur quand les cases font au moins
  4 px (clé du cache = couleurs ET effets), *aura* = `.cq-p[data-effet="aura"] .cq-corps::after` (halo qui pulse, fixe en `lite` et animations réduites,
  `--cq-aura` = sa couleur) ; `etat().effets` / `auras`. **Jamais pour un robot** (`!p.bot`). **Limites** : déblocage vérifié **dans le téléphone** seulement
  (un téléphone modifié pourrait montrer un effet non gagné : purement visuel) ; sur une petite carte à la télé, les cases sont trop petites pour les motifs
  (l'aura se voit toujours) ; à ne pas confondre avec les pièces du personnage (pas de `PIECES`). Tests : `unit/effets.test.mjs`, `unit/perso.test.mjs`,
  `local/perso.test.cjs` (onglet : cadenas, conditions, déblocage avec des statistiques posées, choix gardé, « Au hasard », effacement des stats, valeurs
  abîmées, 320 px), `relay/profil.test.cjs` (choisi au salon → chez le chef), `online/slither.test.cjs` et `online/conquete.test.cjs` (télé et téléphones,
  mode allégé, nappe par la porte d'essai).
- **Diep.io sur téléphone et PC : visée assistée et stats auto** (`js/diep-core.js`, `js/online/diep.js`, lot 1.6) : deux petits boutons en bas à gauche (`.dp-opts` : « Visée » et « Stats auto », touches **V** et **B**), réglage gardé dans l'appareil (`diep:opts`) ; **activés au départ sur téléphone** (souris absente), coupés sur ordinateur. Le client dit son choix à l'hôte (`{ type: 'opt', assist, auto }`, renvoyé tant que `v.me.assist` / `v.me.auto` ne suivent pas : nouveau char, reprise) ; l'entité garde `assist` et `autoStats`. **Stats auto** : `buildConseille(classe)` (le build de `BOT_BUILDS` de la classe jouée, sinon tireur ; spike 2-1-7), `statAuto(e)` (le plus en retard sur des poids 5-4-3-3-2-2-1-1, jamais au-delà du maximum de la classe), `appliquerAutoStats(w, e)` appelé à chaque niveau gagné (`gagnerXp`), après une évolution et quand on active le réglage ; jamais pour un bot. **Visée assistée** : `viseeAssistee(w, e, a)` (`ASSIST` : portée 1 100 × champ de vision, cône 0,3 rad + taille de la cible, force 0,7 : la visée est tirée vers la cible, pas verrouillée) ; seulement quand le joueur tire (`fire` ou `autoFire`), pas en Spin ; un char ennemi passe avant une forme ; ignore alliés, chars invisibles ou morts, Closers et Dominators. Chiffres à nous, à régler en jouant. Tests : `unit/diep.test.mjs`, `online/diep.test.cjs`.
- **Alerte de danger** (`js/online/alerte.js`, lot 1.3, Slither.io et La conquête) : `alerteDanger(parent)` → `{ maj(menace, { de, vue, diff }), niveau(), destroy() }` : bord de l'écran qui rougit (`.al-bord`, niveau 1 = danger proche, niveau 2 = très proche + `buzz` au plus toutes les 1,5 s) et flèche (`.al-fleche`) sur le bord vers la menace si elle est hors de la moitié de la vue ; reste 450 ms après la dernière menace. Le moteur la calcule (`menace(w, k, portée)` de `slither-core.js` : tête plus grosse ou qui booste et fonce vers moi, ou corps ennemi juste devant ; de `conquete-core.js` : adversaire vivant le plus proche de MA traînée, rien sans traînée ; `DANGER = { portee, proche }`) ; le module la lit toutes les 220 ms seulement si le joueur est vivant et en phase `jeu`.
- **Résumé de fin avec titres** (17 décembre 2026, plan jeux .io lot 2.4 ; décisions de l'utilisateur : cartes **en même temps que le podium**
  (le spectacle du podium ne change pas), **tout le monde, robots compris** (icône 🤖), **une seule carte par personne**) :
  `attribuerTitres(defs, candidats, { min: 2 })` de `js/titres-core.js` (logique pure, sans DOM, testée seule : `unit/titres.test.mjs`) :
  `defs` dans l'ordre de priorité `{ id, titre, mini, val(c), depart?(c), texte(v, c) }`, `candidats` `{ ref, … }` → `[{ id, titre, ref, val, texte }]`.
  Chaque titre va au meilleur candidat **qui n'a pas encore de titre**, seulement si sa valeur est > 0 et ≥ `mini` ; **égalité parfaite en tête
  entre candidats sans titre = personne** (`depart(c)` départage d'abord : ex. le record pour les éliminations) ; **moins de 2 participants =
  aucun titre** (partie solo sans robot). `dureeTxt(s)` (« 48 s », « 1 min 12 s ») y a déménagé (`mort.js` la réexporte).
  Chaque cœur exporte `TITRES` (seuils, **PROVISOIRES**, à retoucher en jouant) et `titresFin(w)` :
  **Slither.io** « Le chasseur » (éliminations ≥ 2), « Le plus gourmand » (`e.mange` ≥ 500 cm), « Le fonceur » (`e.tBoost` ≥ 20 s), « Le survivant »
  (`e.vieLongue` ≥ 60 s, la vie en cours compte) ; **La conquête** « Roi de la boucle » (`e.gainMax` ≥ 3,5 % de la carte d'un coup), « Le plus sournois »
  (`e.coupes` ≥ 2 : traînées coupées, 'coupe' et 'entoure', pas 'terrain'), « Le casse-cou » (`e.trailMax` ≥ 0,62 × la largeur de la carte) ;
  **Diep.io** « Le sniper » (éliminations ≥ 3), « Le fermier » (`t.formes` ≥ 60), « Le survivant » (≥ 90 s), « Le kamikaze » (`t.morts` ≥ 4 ; ni Closers ni Dominators).
  **Compteurs de l'entité** (nombres ajoutés, lus « 0 » s'ils manquent : une ancienne sauvegarde ne plante pas ; aucun tirage au hasard, les
  mondes de robots seuls restent **identiques à avant** : vérifié octet pour octet sur les trois jeux) : `mange`, `tBoost`, `vieLongue` (Slither.io) ;
  `coupes`, `gainMax`, `trailMax` (La conquête) ; `formes` (aux 4 endroits où une forme donne de l'XP), `vieLongue` (Diep.io). Calculés **une seule fois**
  dans `finir(room, s)` (`s.titres`) et envoyés dans la vue (`v.titres`, **seulement à la fin** ; absent = rien, ancienne sauvegarde).
  **Cartes** (`cartesTitres(titres, qui)` de `js/online/titres.js` → `{ el, destroy }` ou `null`) : `.titres[role=list][data-n]` de `.titre-carte[data-titre]`
  (`.moi` = ma carte, fond doré) avec petite tête du personnage (`creerPerso({ tete, repos })`, importé à la demande, il saute à l'arrivée sauf en animations
  réduites / `html.lite`) ou, dans Diep.io (pas de personnage), une pastille à l'initiale à la couleur de l'équipe, le titre, le prénom (« Toi » pour moi,
  🤖 devant un robot) et le chiffre. **Construites une seule fois** par écran de fin (`ended` / `fini`), jamais refaites par un `update`. Téléphone : sous le
  podium. Télé : `.tv-end-corps` = podium à gauche, cartes à droite (en colonne sous 820 px ou en portrait, tout compact) ; **piège** : `fits()` du simulateur
  ne voit pas un contenu rogné par `overflow`, et le podium monte pendant son spectacle : les tests mesurent le cadre `.tv-end-corps` et chaque carte.
  **Mesuré** (parties de robots, 8 / 5 / 8 robots, 1, 3 et 7 min, 3 graines) : Slither.io 0 / 2 / 2-3 titres, La conquête 0 / 1-2 / 1-2, Diep.io 1 / 3-4 / 4 ;
  les robots de Slither.io ne meurent presque jamais (tous survivants 7 min : la règle d'égalité l'évite). **Non vérifié ici** : si les titres font
  sourire avec des parties humaines ; seuils à régler après quelques vraies parties. Tests : `unit/titres.test.mjs`, ajouts à `unit/slither.test.mjs`,
  `unit/conquete.test.mjs`, `unit/diep.test.mjs` (compteurs et attribution), `online/slither.test.cjs`, `online/conquete.test.cjs`, `online/diep.test.cjs`
  (télé : cartes, robot, cadre dans l'écran, pas refaites ; téléphones : « Toi », `.moi`, pas refaites).
- **Équilibrage par les chiffres** (17 décembre 2026, plan jeux .io lot 2.6 ; décisions de l'utilisateur : statistiques **dans le téléphone +
  fenêtre « Mes statistiques »**, Diep.io « chercher et corriger » dans diepindepth, et **« je corrige l'évident, je te liste le reste »** :
  seul ce qui a une vraie valeur sourcée ou sort clairement des cibles change ; tout ce qui change le ressenti (vitesse, difficulté) est listé
  avec des chiffres avant / après et attend son accord). Trois morceaux :
  - **Statistiques locales anonymes** (`js/stats-io.js`, sans DOM, importe seulement `store.js`) : `noterMort(jeu, { cle, cause, vie, mesure })`,
    `noterPartie(jeu, { cle, place, mesure, mode })`, `lireStats`, `resumeStats`, `effacerStats(jeu?)`, `JEUX_STATS` (jeux `slither`,
    `conquete`, `diep` ; mesure = taille en cm / part de la carte en % / niveau ; causes `corps` `tete` `boost` `choc` / `coupe` `entoure`
    `terrain` / `char` `polygone` `zone`, toute autre = `autre`). **Seulement des totaux** (`parties`, `victoires`, `morts`, `vieTotale`,
    `vieMax`, `mesureTotale`, `mesureMax`, `causes`, `modes`) dans `store.js` (clé `stats:<jeu>`, `CLE_STATS`) : jamais de prénom, de code de salon, ni de
    journal ; valeur abîmée ou inconnue = tout à zéro (`nettoyerStats`), valeurs bornées. **Branchement** dans `update` / `fin` des trois modules
    en ligne, à partir de la vue **du joueur lui-même** (`v.mort` de Slither.io et La conquête, `me.deathInfo` de Diep.io avec `cause` et
    `me.morts`, `v.results` à la fin) : une mort est comptée **une fois** (clé `gid:id` ou `gid:morts`, mémorisée dans le module jusqu'à
    `effacerStats`), jamais pour la télé ni un spectateur, jamais les robots ; **rien dans l'état du monde, les sauvegardes ni le réseau** (les
    mondes de robots seuls restent identiques à avant). **Fenêtre** « Mes statistiques » (`js/stats-ecran.js`, ligne dans les Réglages au-dessus
    de « Radeau 3D » : `app.js` ferme les Réglages, ouvre la fenêtre, les rouvre ensuite) : un bloc par jeu (`.stats-jeu[data-jeu]`), « Pas encore
    de partie » (`.stats-vide`), parties / victoires / vie moyenne et record / mesure moyenne et record, causes de mort en barres
    (`.stats-cause[data-cause]`), « Effacer » confirmé (`confirmBox`), phrase « gardées dans ce téléphone seulement ». Styles « Mes statistiques »
    de `css/style.css` (les Réglages sont sur l'accueil). Tests : `unit/stats-io.test.mjs`, `local/stats.test.cjs`, ajouts à `online/slither`,
    `online/conquete`, `online/diep` (une mort forcée chez Alice est comptée chez Alice, une fois ; fin de partie comptée) et à `unit/diep`
    (`deathInfo.cause`).
  - **Outil de mesure** (`tests/outils/equilibrage.mjs`, hors appli et hors `run-all`) : fait jouer le moteur de **robots seuls**, sans navigateur
    (`mesurer(jeu, { graines, jalons: [60, 180, 420], bots, niveau, mode, niveaux })`, `jouer`, `evaluer`, `rapport`, `CIBLES`, `ordreNiveaux`) ;
    ligne de commande `node tests/outils/equilibrage.mjs [slither|conquete|diep|tout] [--duree 420] [--graines 3] [--niveaux] [--json]`. Il
    donne, à 1 / 3 / 7 min : morts par robot et par minute, vie médiane, taille / part / niveau, causes, domination du 1er, titres de fin, durée
    avant 40 % (Paper.io), duel de niveaux (un tiers de robots à chaque niveau ; pas pour Diep.io, qui n'a pas de niveau de robots), avec ✓ / ⚠
    d'après `CIBLES` (**provisoires**, à retoucher après de vraies parties). Le monde de robots **diverge dès qu'un chiffre change** : trois graines
    donnent le bruit d'une mesure, pas un effet de 10 %. Test : `unit/equilibrage.test.mjs`. Résultats et ce qui reste à décider :
    `docs/equilibrage/RAPPORT.md` (**à mettre à jour après tout réglage des jeux .io**).
  - **Valeurs de Diep.io relues sur diepindepth** (`js/diep-tanks.js`, détail : `docs/diep/SPEC.md`, « Valeurs sourcées et valeurs à nous ») :
    appliqué = champ de vision de Destroyer / Hybrid / Annihilator (1,0), Assassin / Stalker (1,25), Ranger (1,431), durée de vie du
    Streamliner (2,4 s), des pièges du Tri-Trapper (9,6 s), du Skimmer (3,9 s) et du Rocketeer (3,0 s) (multiplicateur officiel × 3 s ; **la
    durée de base de 3 s n'est pas dans la source : « à nous »). **Vitesse des drones appliquée le 20 décembre 2026** (accord de l'utilisateur) :
    `(500 + 75 × stat) × vitesse du canon × DU` (`tirerCanon` : drones, essaim du Battleship, mini-chars de la Factory ; `convertirCarreNecro` :
    carrés convertis, coefficient 0,78 « à nous »), avant `(640 + 78 × stat)` sans `DU` (≈ 1,8 fois trop vite : 512 u/s au lieu de 283 pour un
    Overseer niveau 0) ; mesuré avec 8 graines, **aucun effet net avec des robots** (score médian 1 630 → 2 032 à 3 min mais 2 757 → 2 081 à 7 min :
    le « + 34 % » d'un premier essai à 3 graines était du bruit), le ressenti est à juger en jouant. **Non appliqué, à décider** :
    statistiques de drones et de balles par classe (liste dans `docs/diep/SPEC.md`). Mesures avant / après des 10 valeurs de la source :
    aucun changement visible. Tests : `unit/diep.test.mjs` (« Valeurs relues sur diepindepth », « Vitesse des drones »).
  - **Aucun réglage de Slither.io ni de La conquête changé** : rien ne sortait clairement des cibles. À noter (rapport) : Diep.io, vie médiane
    d'un robot ≈ 25 s ; Paper.io, personne n'atteint 40 % en 7 min avec 5 robots ; Slither.io, les robots meurent rarement.
- **Commandes PC : raccourcis communs et sensibilité de la souris** (`js/online/raccourcis.js`, `js/online/souris.js`, 17 décembre
  2026, plan jeux .io lot 2.8 ; l'utilisateur a choisi ces deux seulement : **pas** de souris dans La conquête, **pas** de panneau
  « Touches » permanent). **Raccourcis** : `raccourcisPC(g, { actif })` → `{ destroy() }`, sur ordinateur seulement
  (`surOrdinateur()`, évalué à chaque touche) : **Échap** = menu de la partie (`g.menu()`, comme le bouton « ⋯ » dont le
  `title` / `aria-label` dit « (Échap) »), **F** = plein écran / sortie (`basculerPleinEcran` : `goFull` de `room.js` ne marche qu'au
  doigt), **M** = sons coupés / remis (`settings.sound` + `saveSettings()` + toast « Sons coupés » / « Sons remis »). M se
  déclenche **au relâchement** et **seulement si aucun chiffre n'a été pressé pendant qu'elle était tenue** : dans Diep.io,
  M tenue + chiffre = mettre l'amélioration en file (`keys.has('KeyM')`), le son ne bouge pas. Ignorés : champ de texte,
  Ctrl / Alt / Méta, touche qui se répète, **fenêtre `modal` ouverte** (Échap la ferme elle-même), jeu pas actif. Branchement :
  option `raccourcis: true` de `manette()` (Slither.io et La conquête, **pas** La course des radeaux : actif seulement quand la manette
  est à l'écran) et `raccourcisPC(g, { actif: () => !fini })` dans `mount` de `diep.js`. Écoute en **capture sur `window`**. **Piège (trouvé
  par `online/raccourcis.test.cjs`, Local sur ordinateur)** : le menu s'ouvre **un tour de boucle après la touche** (`differer`,
  `setTimeout 0`), jamais pendant l'événement : `modal()` pose son écouteur Échap sur `document` pendant qu'on traite la touche, et
  l'événement n'est pas encore arrivé au document, donc la fenêtre du menu recevait le même Échap et se fermait aussitôt ;
  une microtâche ne suffit pas (elle passe avant le document). En plein écran, le **premier Échap est pris par le navigateur**
  (il sort du plein écran) : le menu s'ouvre au suivant. Découvrabilité sans panneau : `title` du « ⋯ », ligne « Échap menu · F plein
  écran · M son » dans l'aide du premier lancement des trois jeux, ligne « Sur ordinateur » dans leurs règles (`js/games/index.js`).
  **Sensibilité de la souris** (Slither.io seulement : Diep.io vise exactement le curseur) : réglage **de l'appareil** `settings.souris`
  = `'douce' | 'normale' | 'vive'` (défaut `'normale'` = comportement d'avant, zone morte 10 px, direction envoyée tout de suite ;
  valeur inconnue = normale), table `SOURIS` de `souris.js` : douce `{ zone: 36 px, vmax: 4 rad/s }`, normale `{ 10, ∞ }`, vive
  `{ 4, ∞ }` (chiffres à retoucher en jouant) ; en « douce », `surSourisMove` (`slither.js`) fixe un angle cible et une boucle
  `requestAnimationFrame` fait tourner la direction envoyée (`suivreAngle`, plus court chemin, plafonné par `vmax`) jusqu'à la cible ;
  joystick ou flèches reprennent la main (`lisseStop`). Ligne `rangeeSouris()` dans **Réglages de l'appli** (sous « Sons ») et dans
  les **Options de Slither.io en Local** (pas dans `settingsForm` du salon : réglage personnel). Tests : `unit/raccourcis.test.mjs`
  (logique sans navigateur), `online/raccourcis.test.cjs` (les 3 jeux avec `mp.cjs`, le simulateur donne maintenant `g.menu` compté
  dans `H.menus`, Local sur ordinateur avec la vraie fenêtre de confirmation, téléphone sans raccourci, ligne de réglage).
- **Réapparition mieux placée** (décembre 2026, plan jeux .io lot 2.3 ; demande d'origine : « près d'une zone riche, loin du
  leader et des gros ») : **seulement pour les JOUEURS** (`!e.bot`) ; les **robots gardent EXACTEMENT leur ancien placement**
  (`placeAleatoire` de `slither-core.js`, `choisirAleatoire` de `conquete-core.js`, tirage d'avant de `placerSpawn` de `diep-core.js` :
  mêmes tirages au hasard dans le même ordre), parce que le réglage de difficulté du lot 2.1 a été mesuré avec lui et qu'un robot mieux
  placé serait plus fort. Chaque jeu tire plusieurs endroits, les note et garde le meilleur ; chiffres dans une table **`PLACE`**
  exportée en tête de chaque cœur (à retoucher en jouant ; hasard reproductible `hasard(w)` / `alea(w)` : une partie reprise continue
  pareil, rien de nouveau dans l'état ni dans le réseau). **Slither.io** (`placeChoisie`, 36 essais) : règle dure = à plus de `marge`
  (8) du bord du corps le plus proche de **tous** les points de toutes les saucisses (avant : 8 points par saucisse, 20 unités) ;
  risque = têtes proches pesées par la taille (+ la plus grosse, + celles qui boostent, portée 22 → 46 selon la taille) ; richesse =
  valeur des condiments ambiants (`k < 7`, **pas** les festins ni les miettes : c'est là que les chasseurs se rassemblent) à 12
  unités ; **cap de départ** à l'opposé de la tête menaçante, sinon vers la nourriture (au téléphone, tant qu'on ne touche pas au
  joystick, la saucisse file tout droit dans ce cap) ; si aucun endroit ne passe la règle dure : le plus éloigné des corps.
  **La conquête** (`choisirZone`, 80 essais) : garde le score d'avant (`3 × cases libres de la zone + distance au personnage le plus
  proche, plafonnée à 80`) et ajoute la place pour grandir (cases libres dans un rayon de 5), un risque pour les adversaires **hors de
  leur zone** (portée × 1,6 : ils peuvent fermer une boucle autour de la petite zone neuve et le faire perdre aussitôt), les traînées
  des autres à 13 unités et le leader / les « gros » (≥ 70 % du leader). **Piège (mesuré)** : une 1re version qui n'avait plus le critère
  « loin de tout le monde » faisait 14,6 % d'éliminations dans les 25 s au lieu de 3,8 % : ne pas affaiblir `distance`. **Diep.io**
  (`placerSpawnChoisi`, 45 essais) : bases d'équipe et cases du Breakout **inchangées** ; arène ouverte : hors murs, hors du nid
  (toujours, avant : 28 premiers essais), à plus de 900 unités (avant 620) de tout char vivant, risque doux jusqu'à 2 000 unités pour
  les chars bien plus forts que le joueur (`score`, plafonné à 3) et les 3 premiers, richesse = XP des formes à manger (carrés,
  triangles, pentagones ; ni crashers, ni Alpha, ni verts) à 1 100 unités. **Mesuré** (script jetable, ancien code lu avec `git show`,
  ~240 réapparitions par jeu clonées depuis les mêmes mondes de robots « difficile », le joueur piloté par l'IA des robots juste après) :
  Diep.io **23,8 % → 16,7 %** d'éliminations en 20 s, formes à portée ×2,3, score à 20 s +12 % ; Slither.io éliminations en 20 s
  3,8 % → 3,1 % (non significatif : l'ancien placement était déjà sûr), nourriture à portée ×2,2, taille à 20 s +3 % ; La conquête
  **neutre** (3,8 % → 4,2 % puis 5,4 % → 5,0 %) : l'ancien critère de distance suffisait dans les parties de 5 robots, les règles
  ajoutées protègent surtout les cas construits (traînée voisine, leader, carte pleine). Tests : `unit/reapparition.test.mjs`
  (propriétés dans des mondes à graine fixe + positions et état des robots seuls figés avec les valeurs d'avant le lot).
  `unit/diep.test.mjs` (visée assistée) : `w.shapeCap = 0` ajouté, `pas` recrée des formes au hasard et, selon le tirage du monde, une
  forme dans le cône passait avant le char visé (le test dépendait de la chance).
- **Anti-domination** (17 décembre 2026, plan jeux .io lot 2.2 ; décisions de l'utilisateur : **pas de rétrécissement de la plus grosse
  zone**, le plafond du champ de vision de La conquête reste 34, pas de bonus de réapparition pour les petits de Slither.io, et les
  géants « tournent plus large » **sans changer leur vitesse** : on garde la règle validée « même vitesse linéaire »). **Slither.io** :
  `GEANT = { debut: 500, plein: 1000, largeur: 0.4 }` et `braquageGeant(cm)` de `slither-core.js` (PROVISOIRE, à retoucher en jouant) :
  facteur **exactement 1** jusqu'à 5 m, puis la vitesse de rotation est divisée jusqu'à 1,4 à 10 m et plus (le rayon du tube, donc le
  braquage de base, plafonne vers 574 cm : au-delà rien n'empirait) ; `rotMax = (…) × braquageGeant(e.taille) × dt` dans `pas`. S'applique
  aux **robots comme aux joueurs** (règle du jeu, pas un placement) ; mondes de robots seuls **identiques à avant** tant que personne ne
  dépasse 5 m (vérifié : `GEANT.largeur = 0` rend les mondes figés de Slither.io, La conquête et Diep.io octet pour octet identiques à avant
  le lot ; un test le refait sur 90 s). **La conquête** : `LUEUR = { min: 0.05, ecart: 0.12 }` et `chef(parts)` de `conquete-core.js` (fonction
  pure : numéro du leader, ou -1 s'il a moins de 5 % de la carte ou moins de 12 % de plus que le 2e : au départ et dans une course serrée,
  personne n'a la lueur) ; le module en ligne (`leaderDe(v)`, d'après les `pct` de la vue : mêmes parts que la pastille et le classement,
  rafraîchies à chaque événement de prise de terrain) met `info.persos[k].chef` ; `conquete-art.js` : classe `chef` sur `.cq-p`, « 👑 » devant
  le prénom, **anneau d'or sur la mini-carte** ; `css/jeux.css` : halo doré derrière le personnage (`.cq-corps::before`, contour sombre fin,
  lisible sur un territoire jaune), prénom bordé d'or, petit battement lent (immobile en animations réduites et en `html.lite`). Rien dans
  l'état du monde ni dans le réseau. **Mesuré** (script jetable, 16 mondes de 15 robots « difficile » × 7 min, avant / après) : entre robots,
  **aucun changement** (1er > 1,5 × le 2e : 10 % → 8 % du temps ; rapport 1er / 2e 1,22 → 1,22 ; plus gros 627 → 626 cm ; plus de 5 m 6 % du temps
  dans les deux cas) : les robots dépassent rarement 5 m, et un géant piloté par l'IA ne s'installe de toute façon pas. Un géant forcé à 7 m
  puis 10 m (10 mondes chacun, 180 s) meurt plus souvent : **6 → 9 sur 10** à 7 m, **5 → 7 sur 10** à 10 m (petits échantillons : tendance, pas preuve).
  **Limite** : la domination d'un humain qui joue très bien ne se mesure pas avec des robots ; le lot est préventif, les chiffres sont à
  retoucher après quelques parties. Tests : `unit/slither.test.mjs` (`braquageGeant`, rotation et vitesse mesurées dans le moteur, mondes
  identiques sous le seuil), `unit/conquete.test.mjs` (`chef`), `online/conquete.test.cjs` (lueur à la télé et sur les téléphones, mini-carte
  dorée, animations réduites ; la vue n'est renvoyée qu'à un événement : le test pousse un faux événement « prise » après avoir donné du terrain).
- **Règle d'or en ligne** : `update` est appelé à chaque changement (un autre joueur qui valide…). Un élément animé ou qu'on manipule
  (liste, plateau, cartes) doit **rester le même** d'un `update` à l'autre : ne remplacer que les textes autour, et n'animer que ce qui est
  nouveau (comparer avec l'état affiché, ex. `shown` du 4 en ligne, `lastKey`). Sinon l'animation repart ou le glissement en cours est coupé.
  Exemples faits (décembre 2026, « soucis de fluidité ») : Mot mystère en ligne (grille gardée, essai qui se retourne lettre par lettre,
  compteur `n` d'essais reçus par l'hôte : mot effacé quand il a répondu, double Entrée = un seul essai), jeux de rapidité (champ de
  réponse refait seulement quand la question ou « trouvé » change : le clavier du téléphone ne se ferme plus quand un autre répond),
  Curseur (curseur pas recréé quand un autre pose le sien), votes (boutons refaits seulement si leur contenu change, barres des résultats
  qui s'allongent : `bargrow`), Menteur (dés qui roulent à chaque
  manche), Petit bac (Entrée = case suivante).
- **Protections générales** (pour tous les jeux en ligne) :
  - `copyView` (`js/ui.js`) : l'écran de l'hôte reçoit **une copie** de sa vue (JSON, comme par le réseau), aussi en « on se passe le
    téléphone » (`hotseat`, Bon Mot local) et dans `tests/lib/mp.cjs`. Sauf la télé d'un jeu en temps réel (`frame` : elle lit le monde).
  - **Doigt posé** (`show` de `room.js`) : une vue qui arrive pendant un appui attend qu'il se lève (au plus `HOLD` = 600 ms), sinon le
    bouton touché était recréé entre l'appui et le relâcher et l'appui perdu. Pas à la télé ni pour les jeux en temps réel.
  - `card()` de `kit.js` : la carte ne rejoue son entrée (`.anim`) que si elle est nouvelle (même contenu encore affiché = pas de rebond).

## Personnage des joueurs (`js/perso.js`) : en construction
- Demande de l'utilisateur (décembre 2026) : un petit personnage que chaque joueur personnalise, ajouté par étapes : **un
  seul personnage** (une saucisse aux gros yeux, deux pieds, 25 couleurs depuis le 14 décembre 2026), **l'écran pour le créer**, **le salon en
  ligne** (téléphones et télé), **le podium de fin de partie**, **les réactions pendant les parties** et **les pièces**
  (yeux, cheveux, chapeaux, barbes, objets dans la bouche, oreilles, colliers, habits : voir « Pièces » plus bas ; **plusieurs pièces à la fois**). Pages de test `tests/demo/perso.html` et
  `tests/demo/pieces.html` (toutes les pièces portées, en entier et en tête ; `?vivant=1` animé, `#ciel` = couleur).
- **Le dessin est celui de l'utilisateur**, fait avec ChatGPT (il craignait un dessin « horrible » de Claude) :
  `scripts/perso/entier.webp` (le personnage entier) et `scripts/perso/morceaux.webp` (corps, œil ouvert, œil fermé, un
  pied, fond transparent). **Ne pas le redessiner** : `python3 -I scripts/gen-perso.py` (≈ 1 min) le décalque en courbes
  (contour à mi-transparence, courbes de Bézier à moins de 0,6 px), cherche la place de chaque morceau sur l'image entière
  (même échelle pour tous ; ressemblance 99,8 % pour le corps) et écrit `js/perso-data.js` (≈ 2,4 Ko de dessin). Seule
  retouche : l'œil fermé est réduit à 72 % et descendu de 1,5 (`FERME` de `perso.js` : à sa taille, il dépassait du corps).
- `creerPerso({ perso, couleur, saut, toucher, vivant, ombre, tete, repos, images })` → `{ el, couleur(c), habiller(perso), sauter(), triste(), dormir(oui), regarder(dx, dy), marcher(cadence, sens), destroy() }` : SVG
  animé morceau par morceau (corps qui respire et s'écrase, yeux qui suivent avec retard, clignements avec l'œil fermé,
  regard qui se balade ou suit le doigt, saut quand on le touche avec les yeux fermés contents). Seule la couleur du corps
  change (`COULEURS_PERSO` : 25 couleurs, dont noir (#3a3a44, pas tout à fait noir : le contour reste visible), brun, chocolat, beige, blanc, gris…) ; contour toujours noir comme le dessin. Rien en animations réduites.
  `perso` : réglages du joueur (couleur et pièces) ; `couleur` (#rrggbb) remplace sa couleur (silhouette du podium).
  `habiller(perso)` : nouveaux réglages sur le même dessin (pièces reposées seulement si elles changent ; `clePerso(p)` =
  réglages nettoyés en texte, pour savoir s'il faut rhabiller).
  `ombre` : ombre au sol qui rapetisse pendant le saut ; `tete` : cadré sur la tête (cadre `TETE`, pour un petit bouton
  rond ; ou `[x, y, largeur, hauteur]` : autre cadre ; il grandit vers le haut et les côtés pour un chapeau, `cadrer`) ;
  `dormir(true)` : yeux fermés, respiration lente (joueur déconnecté). `triste()` : **il fait la tête** (son joueur s'est
  trompé) **sans nouveau dessin** : il se tasse d'un coup, regarde par terre de côté, soupire, se redresse (`TRISTE` =
  1,9 s). Cadré sur la tête : petit saut (`SAUT_TETE`, ressort moins fort) et tassement moitié moins fort (la tête ne
  sort pas du cadre). `images` (60 par défaut) : au plus ce nombre d'images par seconde pour le dessin du personnage (La conquête : 30, les personnages de la carte sont nombreux et le SVG est refait à chaque image ; leur place, elle, suit à chaque image) ; `repos` : immobile (ni respiration, ni clignement, ni regard qui se balade), l'animation ne tourne
  que pendant une réaction et s'arrête dès que tout est revenu en place (`auCalme`, `reveiller`) : petites têtes des
  classements. Réactions comptées sur le dessin pour les tests : `data-joie`, `data-triste`, `data-dort`. La boucle
  d'animation s'arrête toute seule quand le dessin est retiré de la page (après y avoir été) : ne pas retirer puis
  remettre un personnage vivant.
- **Le personnage d'un joueur = quelques réglages**, gardés dans le téléphone (`lirePerso()` / `ecrirePerso(p)`, clé
  `perso` = `{ couleur: 'ciel' }` : le **numéro** de la couleur, jamais le code couleur ; `couleurPerso(id)` → #rrggbb).
  Une valeur inconnue ou abîmée donne le personnage par défaut (jamais de plantage) : `nettoyerPerso(p)`. Pièces :
  `{ couleur, yeux, tete, barbe, bouche, oreilles, cou, habits, teintes }` : **chaque catégorie est une liste d'ids**
  (demande de l'utilisateur, 14 décembre 2026 : « pouvoir sélectionner plusieurs pièces en même temps et pas
  uniquement 1 par catégorie »), dans l'ordre où on les a choisies, au plus `MAX_PIECES` = 8 par catégorie ; `piecesDe(p,
  cat)` la lit. Ancien réglage en texte (`tete: 'bonnet'`) = liste d'une pièce. Une pièce inconnue est retirée, les
  autres restent. **Yeux** : une seule paire d'yeux dessinés (la dernière choisie), plus le cache-œil (`pardessus`) si
  on veut. **Les ids des pièces sont uniques toutes catégories confondues.** `teintes` = `{ idPièce: couleur }` : la
  couleur choisie pour CETTE pièce (gardée même quand la pièce n'est plus portée ; seulement pour une pièce à couleur et
  une couleur connue de `COULEURS_PIECES` = `COULEURS_PERSO`, les mêmes 25). Ancien `teintes` par catégorie (`{ tete:
  'bleu' }`) = donné aux pièces à couleur portées de cette catégorie. Un réglage ajouté plus tard suit la même règle.
- **Écran « Ton personnage »** (`js/perso-ecran.js`, route `#/perso`, `PERSO_META` d'`app.js` : écran « menu » comme
  Local ; refait le 13 décembre 2026 : « les choix sont très mal présentés, images de mauvaise qualité, je préfère
  défiler vers le bas ») : téléphone = l'écran tient dans la hauteur (`100dvh`), le grand personnage reste en vue et
  **seule la grille des choix défile vers le bas** (`.pe-contenu`) ; grand écran (≥ 860 px de large et > 520 px de haut)
  = personnage à gauche avec « C'est moi ! » dessous, choix à droite, **« Sa couleur » à droite de la grille** (panneau
  collé en haut, 5 pastilles par ligne : en dessous, sur un PC bas, on ne voyait plus qu'une rangée de pièces), halo du
  personnage jamais coupé par le bord ; écran bas (≤ 520 px de haut) = la page défile. Le grand personnage (il saute quand on le touche,
  `sfx.boing` ; ses yeux suivent le doigt ; il regarde son étiquette pendant qu'on écrit) sur une petite estrade, **le
  prénom s'écrit directement sur son étiquette** (`.pe-nom` > `input.pe-champ`, placeholder « Ton prénom », crayon ;
  **le même prénom que le jeu en ligne** : `getName` / `setName`, nettoyé comme `cleanName` de `room.js`, 16
  caractères). Feuille blanche (`.pe-feuille`) : **onglets** Couleur / Cheveux / Yeux / Tête / Barbe / Bouche /
  Oreilles / Cou / Habits / **Effets** (lot 3.5 : voir « Effets cosmétiques » ; `.pe-onglet[data-onglet]`, pastille qui glisse `.pe-curseur`, nombre de pièces portées dans
  une bulle `.pe-nb` ; au téléphone la barre défile de côté, sur grand écran les 10 tiennent sur une ligne, ou deux si la place manque (la bulle `.pe-nb` d'un onglet change sa largeur : `peindreOnglets` replace la pastille et fait défiler la barre pour garder l'onglet choisi visible) :
  la pastille suit avec `--x` / `--y` ; vue créée à la première ouverture),
  puis une **grille de vignettes** avec leur nom (`.pe-piece[data-piece]` > `.pe-vignette`, « Rien » / « Normaux » en
  premier ; vignettes de la bouche cadrées avec les yeux, sinon un objet seul ne se reconnaît pas ; 25 pastilles `.pe-coul` pour la couleur, nom jamais coupé au milieu). **Toucher une vignette met ou enlève
  la pièce** (`basculer` : plusieurs à la fois ; yeux : une paire remplace l'autre, le cache-œil s'ajoute) ; « Rien »
  enlève tout l'onglet. **Chaque vignette ne montre que sa pièce** (et la couleur du joueur), **cadrée
  dessus** : `cadreVignette(cat, id)` = zone de la tête de la catégorie (`ZONE`) + boîte de la pièce (`boite` de
  `perso-pieces.js`, importé directement) + marge, en carré ; les pièces sont des images (voir « Pièces »). **« Sa couleur »** (`.pe-teintes`, demande de
  l'utilisateur : « pour tous les habits qui prennent la couleur du personnage on devrait pouvoir choisir leur
  couleur ») : sous la grille (collé en bas au téléphone, `position: sticky`), « Couleur » puis une pastille par pièce
  à couleur portée dans l'onglet (`.pe-pour`, on touche celle dont on change la couleur) et les 25 pastilles
  (`.pe-teinte[data-couleur]` ; une rangée qui défile au téléphone, 13 par ligne sur grand écran), plus **« D'origine »**
  (`.pe-teinte.origine`, étoile) pour une pièce `libre` (sa couleur dessinée, cochée par défaut ; pour les autres, la
  couleur du corps est cochée). N'apparaît que si une pièce portée de l'onglet a sa couleur à choisir
  (`pieceColorable(cat, id)`) ; change la couleur de la pièce sur le grand personnage et sur sa vignette
  (`choix.teintes[id]`). Retours : coche qui
  saute, rebond de la vignette (`.pe-hop`), étoiles qui jaillissent de la pièce posée sur le grand personnage
  (`eclats`, Web Animations, rien en animations réduites ni en `html.lite`), vignettes qui arrivent l'une après
  l'autre à l'ouverture d'un onglet (`.pe-contenu.entre`). Bouton **« Au hasard »** (dé, dans la barre du haut ; rond
  sans texte sous 460 px) : couleur et pièces tirées au sort (`CHANCE`, parfois une veste par-dessus un haut, deux
  colliers), et une fois sur deux une autre couleur pour une pièce à couleur. Tout est gardé à chaque changement.
  « C'est moi ! » toujours visible. Styles « Ton personnage » de `css/jeux.css` (`.pe-…`).
- **Accueil** : bouton rond avec la tête du personnage (`persoBtn` d'`app.js`, `.perso-btn` de `style.css`), à gauche
  du bouton « Sans parler » ; `perso.js` est chargé à la demande, la tête cligne des yeux (immobile en mode allégé).
- **Salon en ligne** (`room.js`) : le téléphone envoie son personnage dans `hello` (`perso: lirePerso()`, lu dans `me` au
  début de `start`, pas pour la télé) ; l'hôte le garde **nettoyé** (`p.perso = nettoyerPerso(m.perso)` : seulement des
  valeurs connues, rien d'autre ne passe) dans `room.players[]` (donc dans la sauvegarde) et l'envoie dans les vues
  (`viewFor`, `viewForTv` : `players[].perso`). Un joueur sans personnage (ancienne version, tests) = personnage par défaut.
- **Modifier son prénom et son personnage depuis le salon** (17 décembre 2026, demande de l'utilisateur : « pouvoir les modifier
  après dans les différents salons ») : bouton « Mon personnage et mon prénom » (`.pl-moi`)
  en bas de la pièce, sur les téléphones d'un salon Online **et** du TV Mode (pas à la télé). Il ouvre **le même écran que `#/perso`**
  (`start(ctx)` de `perso-ecran.js`, inchangé) dans une couche plein écran **par-dessus le salon** : `ouvrirProfil({ onFerme })` de
  `js/online/profil.js` → `{ fermer(), ouvert() }` (faux `ctx` : `root`, `meta`, `exit` = fermer ; styles `.pe-voile` et `html.pe-lock`
  de `css/jeux.css`). **Ne pas y aller par l'adresse `#/perso`** : `openScreen` quitterait le salon (et fermerait la partie de l'hôte).
  L'écran garde déjà tout dans le téléphone à chaque changement ; **à la fermeture** (« C'est moi ! », ←, Échap, touche Retour : le
  `ctx.setBack` de `room.js` le ferme en premier) `envoyerProfil()` compare avec ce que le salon connaît de moi et envoie
  `{ type: 'lobby:profil', perso?, name? }`, et met `me.perso` à jour (renvoyé par `hello` si la connexion est refaite).
  **L'hôte** (`handle`, cas `lobby:profil`, 400 ms entre deux) : le **personnage** est nettoyé (`nettoyerPerso`) et appliqué **à
  tout moment** (c'est seulement du dessin) ; le **prénom** seulement **hors partie** (`!room.game` : un jeu peut le copier dans son
  état), nettoyé (`cleanName`), jamais le même qu'un autre joueur (« Robert 2 », casse ignorée), avec un toast « Bob s'appelle
  maintenant Robert » aux autres. `render` recopie dans `me.name` le prénom que le salon me donne (« Bob 2 » compris). Prénom
  effacé dans l'écran : le salon garde l'ancien et `setName` le remet. L'écran se ferme tout seul quand la partie commence
  (`fermerProfil()` dans `render`, avec envoi : le personnage suit), quand on quitte le salon (`fermerProfil(false)`, sans envoi),
  dans `sortir` et `busy`. La télé n'a pas de bouton : elle reçoit les nouveaux `players[]` (`viewForTv`) et `creerPlace` renomme et
  rhabille. Rien en Local (pas de personnages). Test : `relay/profil.test.cjs`.
- **Le salon = une petite pièce où les personnages se promènent** (demande de l'utilisateur, décembre 2026 : « un petit
  espace sympa où on peut voir les personnages des joueurs se balader ») : `creerPlace({ classe, classeCase, now,
  interactif, onGo, onHop })` de `js/perso-place.js` → `{ el, maj({ joueurs, balade, sauts }), destroy() }`, sur le
  téléphone (`renderLobby` de `room.js`, section « Le salon », classes `.lobby-players` / `.lp` gardées) et à la télé
  (`renderLobby` de `tv.js`, `.tv-bubbles` / `.tv-bubble`, tailles en `em`, invitation plus petite pour lui laisser la
  place). Styles « Le salon : la pièce » de `css/jeux.css` (+ `css/tele.css`).
  - **Décor** (dessins simples, aplats et trait d'encre `#26114f` de l'accueil, rien d'animé sauf l'horloge) : mur
    menthe à pois et plinthe (`.pl-mur`), fenêtre à rideaux, **portrait** = la tête du personnage de base (dessin de
    l'utilisateur, `creerPerso` immobile), **horloge à la vraie heure** (aiguilles réglées chaque minute), plante,
    **pile de jeux de société** aux couleurs des 3 modes avec un dé, parquet en perspective (`preserveAspectRatio="none"`,
    traits `non-scaling-stroke`), tapis rond. Tout est placé en % (même disposition sur téléphone et télé). Pas de lampe
    sur pied : le mur est trop bas, elle sortait de la pièce.
  - **Où est chacun** (`js/balade.js`, aucun import, testé seul) : `positionBalade(pid, ordre, t)` calcule la position
    à partir du pid et de **l'heure de l'hôte** (`g.now()` / `gctx.now` : `Date.now() + offset`) : tous les téléphones et
    la télé voient les mêmes personnages aux mêmes endroits **sans rien envoyer**. Promenade par étapes de 6,5 s (`BALADE`)
    : il marche jusqu'à un endroit tiré au hasard (toujours le même pour ce pid et cette étape), puis attend ; certaines
    étapes il ne bouge pas (jamais deux de suite : tout se calcule sans remonter le temps). Repère : x 0 → 1 (gauche →
    droite), y 0 → 1 (fond → devant), distances avec le fond compté × 0,45 (`distance`). Animations réduites : une
    place fixe (`placeFixe`) ou celle choisie par le joueur.
  - **Toucher le sol** (téléphone d'un joueur, `.pl-touche`, événement `click` : pas après un défilement) = mon
    personnage y va : `lobby:go { x, y }` → l'hôte (`tropVite` : au plus toutes les 250 ms) range `room.balade[pid] =
    nouvelOrdre(…)` = `{ x, y, fx, fy, t }` (départ = là où il est, calculé par l'hôte) et le renvoie à tous (`viewFor`,
    `viewForTv` : `balade`, vide pendant une partie) ; il marche plus vite (`vitesseGo`), reste 14 s, puis repart se
    promener. Chez moi, il part tout de suite (`monOrdre`, oublié quand l'hôte l'a renvoyé ou après 3 s) ; petit rond
    blanc là où le doigt a touché (`.pl-rond`). **Toucher un personnage** (le sien ou un autre) = il saute chez tout le
    monde : `lobby:hop { pid }` → `room.sauts[pid]` +1 (300 ms entre deux) ; chez celui qui a touché, le saut part
    tout de suite et le retour de l'hôte n'est pas rejoué (`attendus`). Aide `.pl-aide`, bulles `.pl-bulle` : voir « Salon en ligne ».
  - **À l'écran** : une boucle `requestAnimationFrame` (en pause quand la pièce n'est pas à l'écran,
    `IntersectionObserver`) place chaque `.pl-j` (largeur et hauteur 0 : pour Playwright, attendre `state: 'attached'`)
    en `translate3d` + `scale` (plus petit au fond), ordre d'affichage selon la profondeur. L'écran **rattrape** la
    balade sans téléporter (au plus `RATTRAPE` unités/s : arrivée, réveil, ordre arrivé en retard). Personnage en marche :
    `perso.marcher(cadence, sens)` (pieds levés l'un après l'autre, corps qui rebondit), penché du côté où il va
    (`.pl-corps`), il regarde là où il va ; arrêté près d'un autre, ils se regardent ; un nouveau venu tombe du ciel
    (`.pl-chute`) et saute, les autres le regardent ; déconnecté : il dort là où il est (« z » qui s'envolent, `.pl-z`).
    Mode allégé : personnages non animés, mais ils se promènent quand même (petit rebond du corps entier à la place
    des pas). Étiquette sous les pieds (`.pl-nom` : pastille, « 👑 » pour le chef, prénom ; la mienne en couleur,
    « toi » lu seulement par les lecteurs d'écran) ; plus petits à partir de 7 et de 11 joueurs (`data-n`).
  - Règle d'or : chaque personnage est gardé d'une mise à jour à l'autre (seuls prénom, habit et état changent ;
    `libelle()` refait seulement quand `cle` change). Tests : `el.__place.positions()` (`{ t, pos: { pid: { x, y,
    marche, dort } } }`).
  - Classement de droite de la télé : petite tête immobile (`.tv-tete`, refaite seulement si la couleur change).
- **Podium** (`js/podium.js`) : voir « Podium et fête de fin de partie » (`perso` des joueurs : `ranking` de `kit.js`,
  liste du Bon Mot).
- **Réactions pendant les parties** (décembre 2026) : le personnage **saute de joie** quand son joueur marque des points
  (score qui monte, rien à faire dans les jeux), **fait la tête** quand il se trompe et **dort** quand il est déconnecté.
  - Erreur = `oups(room, pid)` de `kit.js` chez l'hôte (compteur `players[].oups`, envoyé dans `viewFor` / `viewForTv` ;
    les écrans comparent avec la dernière valeur vue, jamais au premier affichage). **Seulement quand l'erreur est
    publique** : jeux de rapidité à la révélation (`reveal` de `race.js` : mauvaise réponse en QCM, réponse écrite
    essayée sans trouver ; rien pour À vue de nez), jamais au moment où le joueur répond. Branché dans 16 jeux : les 6
    de rapidité sauf À vue de nez (5), Bon Mot (BOUM), Pendu (lettre ratée), Plus ou moins, Le Bus, Ni oui ni non
    (pris), Patate chaude (la bombe), Réflexes (faux départ), La Séquence (suite
    ratée), 3 en 5 s (jugé raté), Deux vérités (trompé). Un jeu ajouté avec une erreur claire : appeler `oups`.
  - **Télé** : têtes du classement (`tete` de `tv.js`, mode `repos`, réactions après `board.replaceChildren`, têtes des
    joueurs partis oubliées) ; **« à qui le tour » avec le personnage** : `tvTurn(emoji, texte, sous-titre, joueur)`
    (`joueur` = `playerOf(room, pid)`, les 14 appels des jeux) : le joueur debout, vivant, l'emoji du jeu en pastille
    blanche à ses pieds (`.tv-turn-perso`) ; **le même personnage** tant que c'est le tour du même joueur (beaucoup
    d'écrans refont `tvTurn` à chaque mise à jour), un nouveau arrive en sautant ; il réagit avec sa tête
    (`reactionTour` de `kit.js`, appelé par `tv.js`).
  - **Téléphone** : pendant une partie, **ma tête** dans la barre du salon, à la place de l'icône 🌐 (`.moi-tete`,
    `maTete` de `room.js`, 36 px : le code du salon tient encore sur 390 px) ; saute au toucher.
- **Pièces** (décembre 2026) : **dessins de l'utilisateur** (ChatGPT), jamais redessinés. Pour chaque planche, deux
  images de 1500 × 2000 alignées : les pièces seules et les personnages qui les portent (`scripts/perso/yeux.webp` +
  `yeux-portes.webp` : 18 yeux ; `barbes.webp` + `barbes-portees.webp` : 6 barbes ; `tetes.webp` + `tetes-portees.webp` :
  13 pièces, chapeaux, casques, auréole, cornes, écouteurs, boucles d'oreilles ; `accessoires.webp` +
  `accessoires-portes.webp` : 12 pièces, cache-œil, 3 colliers, fourchette, débardeur, gilet, caleçon à pois, couronne,
  diadème, corne de licorne, cornes de bélier ; `habits.webp` + `habits-portes.webp` : 20 habits et la cigarette,
  14 décembre 2026 ; `cheveux.webp` + `cheveux-portes.webp` : 22 coiffures (voir « Cheveux » plus bas) ; `cheveux2.webp`
  + `cheveux2-portes.webp` : 16 coiffures afro (locks, tresses, vanilles, waves, bantu knots…) ; `bouches.webp` + `bouches-portees.webp` :
  16 objets tenus dans la bouche, cigare, joint, sucette, pipe, bulle de chewing-gum, rose, tétine, sucre d'orge, clé…) ; et pièces en grand, au cadrage
  d'`entier.webp` (`barbe-rouge.webp` + `-portee`, `chapeau-fete.webp` + `-porte`). `python3 -I scripts/gen-pieces.py`
  (≈ 12 min ; avec des ids = essai, rien n'est écrit) : cases de chaque planche (`PLANCHES`, ids et noms) ; place de
  chaque case retrouvée en recalant le corps rouge du personnage qui porte la pièce sur `entier.webp` (échelle commune à
  la planche, pièce exclue) ; **la pièce est l'image même de l'utilisateur** (découpée, WebP en `data:` dans le
  fichier, à sa taille d'origine, au plus `PX_UNITE` = 4 pixels par unité du dessin ; `place` = où la poser). Avant le
  13 décembre 2026, elle était décalquée en courbes : « on dirait que de la peinture a débordé » (couronnes, diadème,
  yeux) ; **ne pas revenir au décalque**. Le décalque en calques sert encore, seulement pour repérer la couleur du
  joueur et `cligne`. Habits qui cachent le bas du corps : recalage d'après la hauteur du rouge et le milieu de la tête.
  **Couleur du joueur** (`joueur`) : si la couleur principale est le rouge du corps (#ef4647), la
  pièce prend une autre couleur dans le navigateur (`recolorer(pixels, couleur, mode, base)` de `perso.js` : teinte décalée,
  saturation et clarté mises à l'échelle, pixel par pixel, seulement sur les pixels rouges : le noir, le blanc, l'or et
  les reflets restent ; image refaite une fois par pièce et par couleur, `imageTeinte`) : `joueur: 'piece'` =
  casquette, bonnet, bandana, bandeau, casque de moto, barbe touffue, gilet, t-shirts, sweats, polo, basket, survêt,
  doudoune… (couleur du corps, ou celle choisie dans `teintes` ; option `teinte: 'corps'` de `PLANCHES` pour forcer) ;
  `joueur: 'libre'` + `base` (option `teinte: 'rouge'` ou `'dominante'`) = pièce d'une autre couleur (chemise à
  carreaux, jean, trench, cravate…) qui **garde sa couleur** tant qu'on n'en choisit pas une : `recolorer` part de sa
  couleur `base`, poids de chaque pixel selon sa saturation et sa teinte proches de la base, reflets limités (×1,5) ;
  `joueur: 'peau'` = poches sous les yeux (Fatigué, Blasé : toujours la couleur du corps, rose des yeux
  gardé). `joueur: 'coiffure'` + `base` (option `teinte: 'coiffure'`, les 16 coiffures de `cheveux2.webp` ; dans `CHOIX` :
  `teinte: 'libre'`, « D'origine » = le brun du dessin) : `recolorer` en mode « coiffure » (`recolorerCoiffure`, couleur passée
  en `« cheveux|corps »` par `couleurDe`) fait passer le brun très sombre à la couleur choisie (contour noir, perles
  et coquillages gardés) ET la **peau des côtés rasés** (dégradé rougeâtre du dessin, Waves, Flat-top…) à la couleur
  du corps. Option `bas` de `PLANCHES` : pièce posée d'après le bas du corps rouge, puis descendue d'autant d'unités
  (caleçon : `bas: 13`, l'utilisateur l'a demandé deux fois : « il faut le baisser vers les jambes », puis « encore
  plus bas »). Option `couche` (habits) : ordre des habits portés ensemble, 0 caleçon, 1 hauts (débardeur, t-shirts,
  polo, top, basket), 2 chemises et pulls, 3 vestes (gilet, jean, cuir, survêt, teddy, cardigan, doudoune, trench), 4
  poncho ; à couche égale, l'ordre du choix.
  `derriere` (les yeux passent devant : visière, heaume),
  `cligne` (yeux dessinés avec du blanc), `pardessus` (pièce des yeux posée PAR-DESSUS les yeux du dessin, qui restent,
  clignent et bougent dessous : le cache-œil, dans l'onglet Yeux ; option donnée dans `PLANCHES`). Écrit
  `js/perso-pieces.js` (≈ 900 Ko, 126 pièces, `PIECES[catégorie][id] = { boite, place, img, joueur?, base?, couche?,
  derriere?, cligne?, pardessus? }`) et `js/perso-choix.js` (`CHOIX` = `PIECES_PERSO` : catégories, ids, noms ;
  `[id, nom, { teinte, base, pardessus }]` : `teinte: 'corps' | 'libre'` = sa couleur se choisit (sucette, bulle,
  rose et sucre d'orge : `libre`) ; lu par
  `optionsPiece(cat, id)`).
  Ajouter une pièce : une case de plus dans `PLANCHES` (ou une image en grand au cadrage d'`entier.webp`), relancer.
  - **Cheveux** (38 coiffures : 22 de la 1re planche + 16 de `cheveux2.webp`, voir `joueur: 'coiffure'` plus haut ;
    1re planche : dessins de l'utilisateur faits avec **Gemini**) : planches **redonnées par l'utilisateur le 16
    décembre 2026, fond transparent**, cheveux seuls alignés au pixel sur les saucisses coiffées. Leurs saucisses sont
    des **modèles réduits de la nôtre** (vérifié en superposant le contour d'`entier.webp` : 1re planche 6,35 × 6,74,
    un peu tassée ; 2e 4,30 × 4,41). **Les cheveux sont l'image de l'utilisateur, posée telle quelle** : aucune
    retouche (le 15-16 décembre, des « corrections » — bords forcés en noir, rouge ajouté sous la coiffure, tête
    redessinée dessous — ont été jugées « dégueulasses » : **ne pas recommencer**). Recalage `recaler_silhouette` de
    `gen-pieces.py` : silhouette de la saucisse (contour, yeux, pieds) hors cheveux, haut du corps × 3, échelle commune
    à la planche. Comme sur le dessin : la coiffure est **sous les yeux** (`derriere`), sauf les mèches qui passent
    par-dessus les yeux sur le dessin porté (`avant` : image à part, dans `gDevant`, `meches_devant`). Si de nouvelles
    coiffures arrivent : les demander dessinées sur `entier.webp` (ou un modèle réduit exact), fond transparent, avec la
    version portée ; vérifier la forme de la saucisse avant de les poser. **Une seule coiffure à la fois**
    (`nettoyerPerso`, `basculer`). Option `teinte: 'cheveux'` de `PLANCHES` : `joueur: 'libre'` + `base` (couleur la
    plus présente, même noire ou grise) + `cheveux: true` : la coiffure garde sa couleur dessinée (« D'origine ») tant
    qu'on n'en choisit pas une parmi les 25 (« Sa couleur », comme les habits) ; `recolorer(…, 'cheveux', base)`
    recolore toute la coiffure, même noire (le contour reste noir par la clarté), sauf les couleurs vives d'une autre
    teinte (élastiques rouges). Option `peau` (`CHP` : Court, Rasé, Épi) : la peau dessinée (crâne rasé, tempe, rouge du
    corps dans l'ombre, `poidsPeau`) prend la couleur du corps ; couleur passée en « cheveux|corps » comme « coiffure ».
    Le chauve n'a que son étoile de reflet. Cheveux sous la barbe et les chapeaux (`ORDRE`).
  - Dans `creerPerso` : `chargerPieces()` charge `perso-pieces.js` à la demande (le salon et la télé le préchargent) ;
    un personnage qui porte des pièces les pose à l'arrivée du fichier. Chaque pièce = un `<image>` SVG (dans
    `<g data-piece>`), caché le temps que son image recolorée soit prête. Pièces = groupes rigides qui suivent la tête
    (tassement du corps + retard des yeux), ordre `ORDRE` (habits par `couche`, cou, cheveux, barbe, bouche, tête, oreilles : un
    chapeau par-dessus les cheveux ; le cache-œil avant : sous un chapeau), devant ou derrière les yeux. **Cou et habits** (`CORPS`) : collés au corps (même transformation
    que lui : ils se tassent et s'étirent avec lui, sans le retard des yeux), toujours sous les yeux, et le cadre de la
    tête ne grandit pas pour eux (ni pour le cache-œil). **Yeux
    dessinés** : remplacent ceux du dessin, bougent un peu en entier vers le regard (`REGARD_PIECE`), clignent en
    s'écrasant (si `cligne`) ; joie, saut et dodo = les yeux fermés du dessin ; **il fait la tête avec les yeux
    « Triste »** de la planche (`gTriste`). Groupes `[data-piece="tete:casquette"]`, yeux du dessin `.perso-oeil`.
  - Partout : pièce du salon (`clePerso` : rhabillé si couleur ou pièces changent), « à qui le tour », têtes du
    classement de la télé, ma tête dans la barre, tête de l'accueil, podium : **la silhouette grise du gagnant n'a pas
    ses pièces** (elles le trahiraient) ; au dévoilement, `habiller(perso)`. `teintes` passe partout avec le reste
    (`nettoyerPerso`, `clePerso`) ; `habiller` ne fait que recolorer si seules les teintes changent.
- Tests : `local/perso.test.cjs` (bouton de l'accueil, écran, saut, regard, prénom et couleur gardés, onglets et pièces
  portées et gardées, vignettes cadrées sur leur seule pièce, grille qui défile vers le bas, étoiles, « Au hasard »,
  « Sa couleur » (casquette bleue sur un corps bleu ciel, vignettes, bonnet brun, veste en jean « D'origine » puis
  noire, rien pour la couronne), plusieurs pièces à la fois (casquette et couronne, deux colliers, t-shirt + veste +
  caleçon dans le bon ordre, une seule paire d'yeux + cache-œil), cigarette et 17 objets de la bouche, cheveux
  (38 coiffures, une à la fois, afro orange ; grand afro brun puis blond, bonnet par-dessus),
  cache-œil par-dessus les yeux, habits sous les yeux qui suivent le corps pendant le saut, tête de l'accueil habillée,
  Retour, valeurs et pièces abîmées, 320 px, animations réduites) ;
  `unit/perso.test.mjs` (nettoyage des réglages en listes, ancien format, au plus 8, yeux, `teintes` par pièce et
  ancien format, `clePerso`, 25 couleurs, liste des 126 pièces, 38 coiffures (une à la fois), ids uniques, chacune une
  image WebP, pièces à couleur `piece` / `libre` / `coiffure`, couches, caleçon assez bas, `recolorer` : rouge → bleu,
  jean → brun, noir, blanc et or gardés, cheveux noirs → orange (élastique gardé), « coiffure » : bruns → blonds
  (contour et perles gardés), peau des côtés rasés → couleur du corps,
  cache-œil `pardessus`) ;
  `local/podium.test.cjs` (personnages sur les marches, pièces cachées sur la silhouette puis portées) ; `relay/tele.test.cjs` (couleur de chacun au salon chez tous et à la télé, casquette de Bob partout et pièces inventées retirées,
  réglage abîmé = rouge, « toi », têtes du classement, personnages gardés quand le salon se met à jour ; ma tête dans
  la barre du téléphone pendant le Quiz, joie ou tête à la révélation) ; `online/reactions.test.cjs` (télé : personnage
  de « à qui le tour » gardé puis remplacé et habillé, joie, erreur, dodo, têtes immobiles au repos, rien avant la
  révélation du Quiz, BOUM du Bon Mot) ; `relay/salon.test.cjs` (la pièce du salon : décor, horloge, mêmes endroits
  sur les téléphones et à la télé, promenade, toucher le sol, toucher un personnage, animations réduites, retirer un
  joueur par le menu) ; `unit/balade.test.mjs` (positions : dans la pièce, les mêmes partout, sans saut, « va là »).

## Podium et fête de fin de partie (`js/podium.js`)
- `podium(liste, { live })` (réexporté par `js/common.js`) : liste `[{ name, score, me, rank?, label?, perso? }]` (`rank` donné à tous = classement imposé, ex. Bon Mot : dernier en vie ; sinon par score ; `label` = texte affiché à la place du score qui défile, ex. un temps « 1:42 » ou « 51 % » de La course des radeaux). C'est un **spectacle** : la marche du 3e
  sort du sol (clochette + petite gerbe de confettis bronze), puis le 2e, puis **roulement de tambour** pendant que la marche du
  gagnant monte (avatar « ? » qui tremble, score « ? »), puis le gagnant est dévoilé : cymbale, couronne, rayons qui tournent,
  flash, ruban « Bravo Alice ! » (« Bravo, tu as gagné ! », « Égalité : Léa et toi ! »), canons à confettis (canvas `.confetti`
  par-dessus tout l'écran), fanfare, clameur, applaudissements et sifflets. Les scores défilent de 0 à leur valeur, le reste du
  classement arrive ligne par ligne. Égalités : même rang (`1 + nombre de scores plus grands`), tous les premiers dévoilés ensemble.
- **Le podium joue lui-même les sons** : ne plus appeler `sfx.fanfare()` à côté d'un `endScreen`, `tvEnd` ou `podium`.
  Fin sans podium mais avec un gagnant (jeux par équipes) : `celebrate()` (confettis + fanfare + applaudissements).
- `me` : `ranking(room, g)` de `kit.js` (jamais en mode « on se passe le téléphone ») → « (toi) », avatar entouré.
- **Personnages** (`perso` : réglages du personnage d'un joueur en ligne, `ranking` le donne) : si la liste en a, chacun
  est **debout sur sa marche** (`.pod-perso`) à la place de la pastille ; le gagnant est une **silhouette grise « ? »**
  (`SILHOUETTE`, sans ses pièces) qui tremble jusqu'au dévoilement, puis prend sa couleur et ses pièces et **saute de joie** (`SAUTS` sauts, un toutes les
  `SAUT` ms, sous la couronne) ; les 2e et 3e sautent en arrivant sur leur marche et regardent le gagnant au dévoilement ;
  petite tête immobile dans le reste du classement (`.pod-tete`). Sauts tenus par le spectacle (`apply`, compteur
  `data-saut` sur la marche : un podium refait continue les sauts). `perso.js` est chargé à la demande (`avecPerso` :
  `podium.js` est sur l'accueil, `perso.js` non). Jeux sur un seul téléphone (pas de `perso`) : pastilles comme avant.
- `{ live: true }` : tableau des scores qui change pendant la partie (plus utilisé par aucun jeu) : pas de spectacle.
- **Règle d'or** : beaucoup d'écrans de fin refont le podium à chaque `update`. Le spectacle est tenu par le module (`show`) : un
  podium identique (mêmes 3 premiers, mêmes scores) créé pendant que l'ancien est affiché **reprend où en est le spectacle**
  (ce qui est passé arrive sans animation, classes `still`), sans rejouer sons ni confettis. Quand plus aucun podium n'est
  affiché (on quitte l'écran), le son est coupé en fondu et les confettis retirés.
- Animations réduites (`prefers-reduced-motion`) : tout de suite à sa place, pas de confettis, la fanfare quand même.
- Sons (`js/sfx.js`, tout est synthétisé, aucun fichier) : `sfx.party(plan)` → fonction pour couper ; `partySounds(c, sortie, t0, plan)`
  programme tout dans n'importe quel contexte audio (aussi un `OfflineAudioContext` : on peut enregistrer la fête pour l'écouter
  ou mesurer qu'elle ne sature pas) ; `partyBus(c)` = compresseur commun. Tests : `local/podium.test.cjs`.

## Mode télé (`js/online/tv.js`)
- Un ordinateur ou une télé affiche la partie en grand, les téléphones servent de manettes. Deux façons :
  - **TV Mode** (`#/tv` → « ▶ Lancer la télé ») : **la télé fait tourner la partie** (`new Host(…, { tvHost: true })`, `this.self = null` :
    elle n'est pas un joueur, `room.players` est vide au départ, `room.tvHost`). Les téléphones scannent le QR code (`#/join/CODE`).
    **Le premier arrivé est le chef** (`room.host`, `ensureLeader`) ; s'il se déconnecte, ou n'est plus connecté depuis 20 s
    (`leaderGone`, par ex. après le rechargement de la télé), le suivant prend la relève (« 👑 Chloé est le chef »). La télé affiche
    `viewForTv()` en local (`deliver`), les traits de dessin seulement si `tvRelay`. Reprise : la sauvegarde garde `tvHost`.
  - **Afficher un salon déjà créé** (TV Mode → code, ou `#/tv/CODE`) : un téléphone a créé le salon (Online), la télé s'y branche.
- **Téléphones en plein écran, sans la barre du navigateur** (`room.js`, demande de l'utilisateur) : le QR code d'une télé
  mène à `#/join/CODE/tv` (`tvJoinUrl` ; option `viaTv` de `parseHash` / `urlFor`, aussi donnée par « Je suis un joueur »
  du TV Mode). Toucher « Rejoindre » (ou Entrée) passe le téléphone en plein écran (`goFull` : `requestFullscreen({
  navigationUI: 'hide' })`). Dans un salon du TV Mode (`room.tvHost`) pas encore en plein écran (prénom connu = rejoint
  sans toucher, code tapé, sorti par le geste Retour), au premier `click` suivant (`onTapFull`, après le clic pour ne pas
  déplacer le bouton touché ; pas sur un champ de texte, ← ni une fenêtre). Seulement au doigt (`pointer: coarse`) ; rien
  sur iPhone (Safari n'a pas de plein écran pour une page : seule l'appli ajoutée à l'écran d'accueil est sans barre) ;
  rien en Online sans télé. Quitter l'écran en sort. Testé par `relay/tvmode.test.cjs` et `relay/lobby-relay.test.cjs`.
- **Manette plein écran** (`js/online/manette.js`, décembre 2026, La course des radeaux et La conquête) : demande de
  l'utilisateur (« le design de la manette est horrible, on doit se concentrer dessus », barre du navigateur qui revient en
  faisant défiler, bandes blanches sur les côtés, « seulement à l'horizontale », « comme Brawl Stars ») : on joue en
  regardant la télé, sans regarder le téléphone. `manette(g, { bouton: { ic, texte, aria }, onX, onBouton, peutJouer, fond })` →
  `{ el, infos, bouton, montrer(oui), etat('' | 'attente' | 'fini'), centre(texte), message(texte, ton), texteBouton(t),
  maj(), relacher(), destroy() }`. `.mt` en `position: fixed` couvre tout l'écran (barre du salon comprise, z-index 40 :
  sous les fenêtres et les toasts), `html.manette-on` = la page ne défile plus (ni « tirer pour rafraîchir »). **Moitié
  gauche** = joystick qui apparaît sous le pouce, n'importe où ; la boule ne va qu'à gauche ou à droite (`COURSE` 0,36 du
  diamètre, zone morte 0,06, glisse progressive) ; il suit le pouce de haut en bas, et de côté quand il va trop loin ; au lâcher il revient en
  bas à gauche ; petit tic de vibration quand la glisse commence ou change de côté. **Moitié droite** = toute la moitié
  appuie sur le gros bouton rond (en bas à droite). En haut : ⋯ (`g.menu()`), ce que le jeu met dans `infos` (`.mt-chip`),
  ⛶ (seulement si le plein écran est possible et pas encore là). Messages et texte du milieu dans la colonne entre les deux
  (`.mt-milieu`). **Paysage seulement** : à la verticale (`(orientation: portrait)` de la fenêtre), « Tourne ton téléphone »
  couvre tout et relâche les commandes. **Plein écran** demandé au lâcher d'un doigt sur la manette (`g.pleinEcran()` =
  `goFull` de `room.js`, au plus une fois toutes les 1,5 s), puis **paysage verrouillé** (`screen.orientation.lock`,
  Android, seulement en plein écran ; tout de suite si le téléphone y est déjà : il se couche tout seul) ; déverrouillé
  quand la manette disparaît. Bords : `env(safe-area-inset-*)` (caméra du téléphone couché). Clavier : flèches / A / D / Q,
  Espace (la boule du joystick suit les flèches) ; **sur ordinateur** (souris : `(hover: hover) and (pointer: fine)`), les
  touches sont écrites au-dessus du joystick (« ← → ») et du bouton (« Espace ») : `.mt-touches`, cachées au doigt.
  Sur ordinateur, pas de plein écran forcé ni de « Tourne ton téléphone » (fenêtre en paysage). Style (`css/tele.css`, « Manette plein écran ») : eau claire à trame de points, traits encre `--mt-ink`, Fredoka
  cerclé ; tailles en `cqh` / `cqw` de `.mt`. Dans `mp.cjs`, les colonnes des joueurs ont besoin de `contain: layout` et
  de toute la hauteur pour garder chacune sa manette (fait dans `online/radeaux.test.cjs`). Dans la foule et La Grande
  Course ont encore leur ancienne manette (dans la page du salon). `fond` : élément posé derrière les commandes (`.mt-fond`,
  aucun toucher) : la course de La course des radeaux en ligne. `message(t, 'num')` : gros chiffre (compte à rebours).
  **Joystick en 2D sans bouton** (La conquête) : `deuxD: true` + `onXY(x, y)` (la boule va dans toutes les directions,
  flèches haut / bas et W / S du clavier en plus, touches écrites en croix à droite du joystick), `bouton: null` (pas de
  moitié droite : le joystick a tout l'écran ; au repos en bas à gauche couché, en bas au milieu debout), `libre: true`
  (debout ou couché : ni verrou en paysage, ni « Tourne ton téléphone »). **`raccourcis: true`** : Échap / F / M sur ordinateur
  (voir « Commandes PC »).
- Dans `Host`, ne pas confondre `this.self` (joueur de l'appareil, `null` pour la télé) et `room.host` (le chef).
- La télé se connecte comme un joueur (`Client`, `hello` avec `tv: true`) mais l'hôte la range à part (`Host.tvs`) : **elle n'est
  pas un joueur** (ni dans `room.players`, ni dans les scores), ses actions sont ignorées. Elle reçoit `viewForTv()` :
  - jeu avec écran télé : `mod.tv(room, s)` = **`view(room, s, TV_PID)`** (un spectateur qui ne connaît aucun secret) ;
  - autres jeux : seulement `{ ended }` → écran commun (« 📱 À vous de jouer sur vos téléphones ! », podium à la fin).
  **Ne jamais envoyer à la télé la vue d'un vrai joueur**, ni `settings`. `online/tele-secrets.test.cjs` vérifie, pour les 61 jeux,
  que la télé ne reçoit aucun texte visible seulement par certains joueurs.
- Traits de dessin (`api.relay`) et `onSync` : envoyés à la télé **seulement si le module a `tvRelay: true`** (Je dessine,
  Téléphone dessiné). Le Téléphone dessiné ne relaie **que les réactions** de la révélation (`{ k: 'tel-r' }`) : ses phrases
  et dessins passent en messages privés (`api.sendTo`), jamais par `relay`.
- **Écrans spéciaux : les 62 jeux**, pensés pour un écran paysage (tout tient dans l'écran, rien ne défile) : jeux de rapidité
  (`makeRace`), Je dessine, Loup-garou, les 5 votes (question, puis barres qui
  s'allongent), Et si / Cap / Action ou vérité (à qui le tour, la carte en grand), Bouteille et Roue (elles
  tournent en grand, `spinTicks`), Qui commence ?, Boîte à outils, Le Roi / Plus ou moins / Le Bus (cartes qui se retournent),
  Memory, Yam's, Perudo (dés face cachée), Bataille navale (les tirs seulement, bateaux cachés), Morpion & 4 en ligne, Pendu, Mot mystère (couleurs
  seulement, aucune lettre), Petit bac, Pour ou contre, 3 en 5 s, Deux vérités, Curseur, Dans sa tête, Dans l'ordre,
  Chifoumi, les 3 jeux par équipes (scores des équipes, jamais le mot), Unisson, Bon Mot (la saisie en direct),
  Sur le front, Ni oui ni non, Patate chaude, La Séquence, Dans la foule (la place en temps réel, TV Mode seulement), La course des radeaux et La conquête (TV Mode, ou télé branchée sur un salon Online : flux de l'hôte), La Grande Course (TV Mode seulement), Téléphone dessiné (manche et défi,
  puis la révélation en grand). Aussi Réflexes et Couleurs pièges : qui a fini, puis les résultats (le jeu
  se passe sur les téléphones).
- Outils dans `kit.js` : `tvTimer(g)` (compte à rebours), `tvEnd(room)` (podium), `tvWho()` (pastilles « ✓ a répondu », gardées
  d'une mise à jour à l'autre), `tvTurn(emoji, prénom, phrase, joueur)` (« à qui le tour », avec le personnage du joueur : voir
  « Personnage des joueurs »), `tvSplit(gauche, droite)` (deux colonnes :
  le jeu à gauche, les textes à droite), `tvBars(lignes, total)` (barres de résultats animées), `tvSay()` (grande phrase d'état
  qui saute quand elle change), **`tvStage(root, ...éléments)`** (pour un jeu qui a une fin : `end(room, fini)` affiche le podium
  et remet les éléments si la partie recommence avec le même jeu : ne jamais faire `root.replaceChildren` dans `tvMount`).
  Styles « Écrans télé des jeux » de `css/tele.css` (classes `.tv-…`, tailles en `em`).
- Morpion & 4 en ligne : la télé monte **l'écran du téléphone en spectateur** (`this.mount(…, { ...g, me: TV_PID, isHost: false }, true)`)
  avec les styles `.tv .mo` : même animation des coups, sans la recopier.
- La télé est vue **par tout le monde** : dans `view(room, s, pid)`, `TV_PID` n'est ni dans une équipe ni « celui qui devine »
  (jeux par équipes : rôle `'tv'`, Sur le front : pas de mot). Une vue qui montre quelque chose « à tous sauf X » doit exclure `TV_PID`.
- Même règle d'or qu'au téléphone : ne pas recréer ce qui est animé à chaque `update` (comparer une clé d'étape).
- Mise en page : `body.tv-mode`, tailles en `em` sur `.tv` (`font-size` en `vw`) ; en dessous de 820 px ou en portrait, tout passe en
  colonne. Classement à droite (points gagnés animés), code + QR en haut à droite, bouton ⛶ plein écran, messages en bas.

## Partie coupée, partie reprise (`js/online/save.js`)
- L'hôte enregistre la partie dans son téléphone (`host-save` : salle, joueurs, scores, état du jeu) à chaque envoi (au plus 1 fois/s),
  toutes les 4 s pendant un jeu, et tout de suite quand l'appli passe en arrière-plan (`visibilitychange`, `pagehide`).
  Quitter volontairement (← confirmé) efface la sauvegarde (`destroy()`) ; une fermeture involontaire la garde 3 h.
- Reprise (bandeau de l'accueil ou écran « Jouer en ligne ») : même code (adresse PeerJS réessayée en fond, relais tout de suite),
  `pack`/`unpack` (Set et Map compris), **`shiftTimes`** décale toutes les dates de la durée de la coupure (minuteurs en pause).
  Les joueurs ont `CONFIG.rejoinGrace` (45 s) pour revenir avant d'être comptés comme partis.
- **L'état d'un jeu doit rester des données** (objets, tableaux, Set, Map, nombres, textes) : pas de fonction, de `Date` ni d'objet
  de classe (sinon la partie reprend au salon). Ce qui vit hors de l'état (dictionnaire, pioche `questionSource` dans une WeakMap)
  se recrée dans un crochet **`restore(room, s, api)`** du module (exemples : `race.js`, `bonmot.js`, Mot mystère, Pendu).
  Le dictionnaire peut être encore en chargement juste après la reprise : protéger chaque `dico.…` (`if (!dico)`).
  `online/reprise-jeux.test.cjs` recharge chacun des 61 jeux et compare la vue de chaque joueur.
- Côté joueur : attente de l'hôte jusqu'à `CONFIG.hostWait` (15 min) ; après 2 échecs en direct, il passe au relais (un hôte
  qui reprend n'a parfois que le relais). L'hôte prévient en partant (`{ t: 'away', gone }` → « On attend Alice… » ou « Petite pause… », après 5 s seulement).
- Place du joueur (`seat` : code + pid) : il revient avec le même identifiant (bandeau « Revenir dans la partie »). L'hôte rend
  aussi sa place à un nouveau venu qui porte **le même prénom qu'un joueur déconnecté** (autre navigateur) : `welcome` contient
  alors l'ancien pid et le joueur l'adopte.

## Jeu en ligne : connexions
- `js/online/room.js` : l'hôte crée une partie avec un code. Les joueurs rejoignent via `#/join/CODE`.
- **Relais et direct EN MÊME TEMPS** (décembre 2026 : « ça prend trop de temps à se connecter, sauf avec le relais ») :
  le joueur (`Client`) ouvre tout de suite le **relais MQTT** (`js/online/relay.js` : petit client MQTT 3.1.1 sur WebSocket,
  `RelayHub` / `relayConnect` imitent une connexion PeerJS ; `relayConnect` essaie **tous les serveurs à la fois**, un
  identifiant par serveur, le premier qui répond gagne) ; `joinRoom` n'attend plus le serveur PeerJS (`setPeer` quand il
  répond). **PeerJS (WebRTC direct)** est essayé en même temps (`tryDirect`, `CONFIG.directTimeout` 15 s) : la
  première connexion accueillie par l'hôte (`welcome`) sert (`adopt`), et si la directe arrive après, le téléphone
  **passe dessus** sans coupure. L'hôte garde la connexion du `hello` le plus récent (`n`, une date) : un `hello` plus
  ancien qui arrive après (relais plus lent) est refusé. Avant : 4 s d'attente du serveur PeerJS + 8 s d'essai direct,
  puis seulement le relais. `tries` = essais en cours ; `settle` = plus rien → reconnexion ou échec.
- **Rejoindre en ~0,4 s : tout est prêt avant « Rejoindre »** (15 décembre 2026 : « rejoindre avec le code est très
  lent ») : mesuré avec le vrai relais, ~2 s après le toucher (ouvrir la connexion au serveur 0,7 s, attente fixe de
  0,25 s avant de frapper, 2 allers-retours), maintenant ~0,45 s si le code a été tapé une seconde avant, ~0,9 s sinon.
  `relay.js` : **réserve** de connexions aux serveurs relais ouverte dès l'écran d'entrée Online / TV Mode
  (`relayWarm`, appelé par `js/accueil.js` et `entrerAvecPrenom` ; `prendre` / `rendre`, connexion reprise seulement si le serveur a répondu
  depuis moins de 25 s et depuis le dernier retour dans l'appli : `utilisable`, `reveiller` ; `RelayHub` de l'hôte y
  puise aussi) ; **code complet tapé (4 lettres, collé ou venu du lien) = on frappe déjà à la porte**
  (`relayPrepare(code)` depuis `codeBox` : échange des clés `open`/`ok`, sans `hello` : l'hôte ne voit personne) ;
  `relayConnect(code)` reprend cette demande (`conn.prepare`, déjà ouverte : `on('open')` est rappelé), « Rejoindre »
  n'envoie plus que le `hello`. Code changé = `relayForget` (`x` à l'hôte). Salon rejoint ou créé, écran quitté =
  `relayCool()` (fermé 3 s plus tard : « Je suis un joueur » du TV Mode rouvre l'écran et reprend la demande). Plus
  d'attente de 250 ms avant de frapper, clés calculées pendant l'ouverture, l'hôte garde une clé prête (`this.cle`).
  Protections : connexion de la réserve sans réponse en 1,5 s → même serveur essayé avec une neuve (`secours`) ;
  `Client` : pas de `welcome` 12 s après le `hello` (6 s pour une demande préparée) = essai abandonné ; demande
  préparée que l'hôte ne connaît plus (page rechargée : `x`) = nouvelle demande aussitôt (`giveUp`).
- **Canal rapide** (`openFast`, une fois en direct) : 2e connexion PeerJS `reliable: false` (non ordonnée : un paquet
  perdu ne bloque pas les suivants), `metadata: { fast: pid }`, rangée à part par l'hôte (`attachFast` : seulement les
  `act`, du même appareil que la connexion principale, ne compte pas pour la présence). Jeux : `g.vite(action)` (canal
  rapide, sinon `send`) et `g.rapide()`. Les messages peuvent arriver dans le désordre : numéro d'envoi `q` (La course
  des radeaux : un `q` plus ancien que le dernier est ignoré). Dans l'autre sens, l'hôte y envoie le **flux** des jeux en
  temps réel (`api.flux` → `fluxVers`, `Host.fasts` : `{ t: 'vite', m }`, livré par le joueur comme un message normal).
- Serveurs dans `CONFIG.relayBrokers` (`js/config.js`) : shiftr.io (port 443) d'abord, puis emqx, hivemq, mosquitto.
- **Relais chiffré** : le joueur envoie `open` avec sa clé publique ECDH (`k`), l'hôte répond `ok` avec la sienne, puis tout passe en
  `{ t: 'e', i, d }` (AES-GCM, clé dérivée par HKDF, sel = code + identifiant de connexion). Chiffrer/déchiffrer est asynchrone :
  `cipher()` garde l'ordre des messages, et la fermeture passe après les messages en attente (`later`). Sans `crypto.subtle`
  (page en http) ou face à une ancienne version : en clair, comme avant. Le joueur répète `open` toutes les 2 s tant qu'il n'a pas
  de réponse ; même demande (même `c`, même `k`) = même connexion et même réponse, éventuellement sur un autre serveur.
- **PeerJS ne fait jamais attendre** : `quickPeer` (4 s au plus) ; serveur lent → le salon s'ouvre par le relais et le pair arrivé
  en retard se branche ensuite (`lateAttach`), injoignable → `retryPeer` réessaie en fond toute la soirée. Liaison au serveur
  PeerJS perdue → `recheck()` (heartbeat, retour de veille, événement `online`).
- **Relais solide** : `RelayHub` ne renonce jamais à un serveur (essais espacés jusqu'à 20 s, tout de suite au retour du réseau :
  `wake()`). Quand un serveur revient, **les connexions qui passaient par lui reprennent telles quelles** (`c.server`, `c.mq`
  remis), et l'hôte leur renvoie l'écran (`onBack` → `Host.resend`). Message d'une connexion inconnue (hôte rechargé) → réponse
  `{ t: 'x' }` : le joueur se reconnecte aussitôt. `Mqtt` : plus rien reçu depuis 25 s, ou pas de réponse à `probe()` en 6 s
  après une veille → connexion fermée (`drop`) et rouverte.

## Lag des jeux en temps réel (La conquête, La course des radeaux), mesuré le 17 décembre 2026
- Demande de l'utilisateur : « à 3 sur Paper.io et La course des radeaux en ligne, ça laggait énormément ». **Deux causes trouvées**,
  mesures avec le simulateur de réseau (`tests/lib/mock-relay.cjs` avec un délai) et Chromium (le bac à sable n'a pas de GPU : les chiffres
  de dessin sont ceux d'un processeur, pas d'un vrai téléphone) :
  1. **Aller-retour réseau** : le jeu tourne chez l'hôte seulement, un joueur qui n'est pas l'hôte voit son personnage bouger **après**
     l'aller-retour (pas de prédiction chez lui). Délai entre le doigt et le mouvement affiché, La conquête : hôte 45 ms ; joueur en direct
     (WebRTC) ≈ 110-130 ms ; joueur par le relais 190 ms + 2 × le délai du serveur (≈ 410 ms à 120 ms par sens). Vrai relais shiftr.io
     mesuré depuis le bac à sable : ≈ 180 ms par sens en médiane, 380 ms au 95e centile. **`CONFIG.iceServers` n'avait que des serveurs STUN** (le TURN vient de `CONFIG.turnUrl`, depuis le 21 décembre) :
     sur 4G / 5G (NAT strict) le direct échoue souvent et on retombe sur le relais. **Depuis le 20 décembre 2026, l'écran le dit** :
     petite mention « direct » / « relais » (voir « Liaison directe ou relais » plus bas) : elle dira si un TURN vaut la peine.
     **Serveur TURN : branché le 21 décembre 2026** (demande « Prépare le TURN », puis le Worker a été mis en
     place dans le compte Cloudflare de l'utilisateur) : voir « Serveur TURN » plus bas. **Prédiction du joueur** (afficher tout de suite son propre personnage,
     corriger ensuite) : **faite pour La conquête et pour La course des radeaux le 21 décembre 2026** (voir « La conquête » et « La course des radeaux »,
     bullets « Prédiction du joueur » ; étude : `docs/prediction/ETUDE.md`). Pas faite pour les autres jeux en temps réel (Dans la foule, La Grande
     Course, Slither.io, Diep.io : à ne faire que sur demande de l'utilisateur).
  2. **Dessin** : le canvas de la carte est repeint à chaque image (≈ 300 cases à vue 16, plusieurs fois plus à vue 34) et les personnages
     SVG sont refaits à chaque image. **Fait** : personnages de la carte à 30 images/s (`images: 30`, option de `creerPerso`), plus
     aucune lecture de taille (`clientWidth`, `getBoundingClientRect`) à chaque image (taille lue au premier dessin et quand `resize()`
     la signale ; `visible` de `creerCarte` : rien n'est dessiné tant que la zone a une taille nulle), canvas de la mini-carte pas
     réalloué à chaque dessin, `cv.width` / `cv.height` réaffectés seulement s'ils changent (les réaffecter efface le canvas).
- **Débits** (un autre travail du même jour, `a2c4287`, les a choisis ; **gardés tels quels**) : `FLUX` = 1/20 s en direct, 1/10 s par le
  relais, **1/7 s dès que 2 appareils au moins passent par le relais** (contre-pression : l'hôte publie moins quand il y a plus de
  clients sur le relais), `api.flux` renvoie faux quand ça s'engorge, cases changées de La conquête regroupées dans le flux du relais
  (`g`), cache du canvas de la carte aussi sur téléphone. **Piège** : une 1re version de ce chantier avait **accéléré** les débits
  (1/30 s et 1/15 s, commandes toutes les 45 ms par le relais : gain mesuré 15-35 ms) ; elle allait à l'inverse de la contre-pression
  (≈ 42 messages/s publiés sur le relais à 3 joueurs) et a été **abandonnée au profit de celle-ci**. Aucun des deux jeux de débits n'a
  été essayé sur un vrai réseau : seulement dans le bac à sable.
- **À ne pas refaire** : regrouper les cases par couleur (un seul `fill` pour toutes les cases de même couleur) a été essayé et **annulé** :
  plus lent que le dessin case par case (3,5 → 7,5 ms par image à vue 34, canvas logiciel) et pixels légèrement différents.
- Ce qui n'était **pas** en cause (mesuré) : sauvegarde de l'hôte (0,5 ms, une fois par seconde), volume des messages (≈ 10 Ko/s),
  gigue du réseau (aucun arrêt de plus de 120 ms avec 100 ms de délai + 0-300 ms de gigue).
- **Liaison directe ou relais** (20 décembre 2026, `js/online/room.js`) : `Host.modes()` → `{ pid: 'direct' | 'relais' }` d'après les
  connexions de l'hôte (`c.relay`), `Client.mode` (`'direct'`, `'relais'`, `''` sans connexion). Dans la barre du salon, `.mode-co`
  (`modePill`, recalculée toutes les 1,5 s par `majConnexion`, cachée tant qu'il n'y a personne) : « direct » (point vert) ou
  « relais » (point orange) chez un joueur ; chez l'hôte « relais » ou « relais ×n » dès qu'au moins un joueur passe par le relais,
  « direct » si tous le sont. **Sur téléphone (< 600 px) : seulement un point de couleur sur le coin du bouton ⋯** (le mot prenait la
  place du titre « Salon XXXX » : à 390 px il le coupait en deux ; sur grand écran, pastille avec le mot). **Pas la classe `.pill`** :
  le test de la télé cherche `.topbar .pill` (compteur de joueurs). Détail par joueur dans le menu ⋯ (`texteConnexion`,
  `.co-detail` : « Connexions : Bob : direct · Chloé : relais » chez l'hôte, « Ta connexion : directe… / par le relais… » chez un
  joueur). Aucun message réseau de plus. Test : `relay/direct.test.cjs` (Bob direct, Chloé sans PeerJS = relais, l'hôte voit
  « relais », menus, titre pas rogné à 390 px, barre qui ne déborde pas à 320 px).
  **Pendant une partie en manette plein écran, la barre du salon est cachée** : le même point (`.mt-co`, vert / orange, `data-mode`,
  `aria-hidden`) est posé sur le coin du bouton ⋯ de la manette (`manette()` de `manette.js` ; `g.liaison()` de `room.js` =
  `{ mode, n }` d'après `modesCo()`, relu toutes les 1,5 s, minuteur arrêté par `destroy()`) ; le menu ⋯ donne le détail.
  **Ping** (lot 3.6) : le temps d'aller-retour s'affiche à côté du point direct / relais : voir « Ping discret » (« Animations comme en vrai »).
- **Gros messages en direct** (21 décembre 2026, `js/online/frag.js`) : **PeerJS en JSON jette tout message de 16 300 octets ou plus**
  (`chunkedMTU` : « Message too big for JSON channel », événement d'erreur, **rien n'est lancé**, `safeSend` ne voit rien) ; le relais
  MQTT n'a pas cette limite. Trouvé en simulant 5 téléphones dans La conquête : la carte entière (`cq-g` `full`, 2 caractères par
  case : 11,8 Ko à 1-2 joueurs, **15,2 Ko à 3 (juste sous la limite), 18,8 Ko à 4, 22,3 Ko à 5, 32 Ko à 8**) n'arrivait **jamais** aux
  téléphones en direct (écran bleu vide, carte absente), seulement à ceux du relais ; une demande `sync` renvoyait le même message,
  jeté aussi ; un gros paquet de cases changées (grande boucle) et un dessin du Téléphone dessiné (jusqu'à 40 000 nombres) étaient
  jetés de la même façon. Correctif **général, au niveau de la connexion** (pas dans un jeu) : `envoyerDirect(conn, msg)` (utilisé par
  `Host.safeSend` et par les `act` du `Client`) envoie tel quel un message de moins de `SEUIL` (15 000 octets UTF-8) et, sinon, le
  coupe en morceaux `{ t: 'frag', id, i, n, d }` de `PART` (5 000) caractères sur la même connexion fiable et ordonnée ; `assembleur()`
  (par connexion : `conn._asm`, dans `Host.attach` et dans le `data` du `Client`) remet le message entier au dernier morceau (pas plus de
  4 messages en attente, oubliés après 30 s, bornes de `i` / `n`, JSON invalide = rien). Le relais n'est **jamais** coupé
  (`conn.relay`). **Pas** pour le canal rapide (non ordonné : `f.send({ t: 'vite' | 'act' })`, petits messages seulement : si un jeu y
  mettait un gros paquet, il serait encore jeté). Un nouveau jeu qui envoie un message de plus de ≈ 12 Ko peut le faire sans y penser,
  **sauf par `api.flux`** quand le canal rapide est ouvert. Tests : `unit/frag.test.mjs` (coupe / remise, UTF-8, désordre, doublon,
  morceaux abîmés, oubli, cartes de 1 à 8 personnages, gros paquet de cases), `relay/direct.test.cjs` (La conquête à 5 téléphones dont 4 en
  direct : tous ont la carte entière, aucune erreur « too big »).

## Serveur TURN (21 décembre 2026, `js/online/turn.js`, `docs/turn/`) : branché, pas encore éprouvé en vrai
- But : un téléphone sur un réseau mobile strict (4G / 5G) n'ouvre pas la liaison directe et retombe sur le relais MQTT (point orange,
  plus de retard). Avec un serveur TURN, la liaison reste une vraie liaison PeerJS / WebRTC (`conn.relay` faux : canal rapide, flux
  à 20/s, comptée « direct »), seulement acheminée par un serveur. **Aucune garantie de gain** : ne change rien aux téléphones déjà
  en direct ; retard attendu = direct + quelques dizaines de ms (estimation, jamais mesurée : le bac à sable n'a ni UDP ni TURN).
- **Branché le 21 décembre 2026** : `CONFIG.turnUrl` (`js/config.js`) = l'adresse publique du Worker `ambiance-turn` du compte Cloudflare
  de l'utilisateur (`*.workers.dev`). **Vide = désactivé** : aucune requête, la liste STUN d'avant telle quelle (testé). **Mise en place
  faite par la session** (l'utilisateur a préféré ça à la voie manuelle de `docs/turn/LISEZMOI.md`) avec un **jeton d'API Cloudflare créé
  par lui** (droits : Workers Scripts : Edit + Calls : Edit, expire le 28 décembre 2026) et enregistré sur la **carte sécurisée**
  (`request_credential`, hôte `api.cloudflare.com` : la session ne voit jamais sa valeur, le proxy l'ajoute aux requêtes) : clé TURN
  « ambiance » créée par l'API (`POST /accounts/<compte>/calls/turn_keys` renvoie `uid` = `TURN_KEY_ID` et `secret` =
  `TURN_KEY_API_TOKEN`), Worker déployé par `PUT /accounts/<compte>/workers/scripts/ambiance-turn` (formulaire `metadata` + `worker.js`,
  secrets en `secret_text` dans `bindings`), adresse `workers.dev` activée par `POST …/scripts/ambiance-turn/subdomain`
  (`{"enabled": true}`). **Pour le redéployer** : même `PUT` avec `"keep_bindings": ["secret_text"]` dans `metadata` (les secrets
  restent) ; ils ne sont **ni dans le dépôt ni dans une trace** (la valeur de la clé est passée par la session, jamais affichée, fichiers
  temporaires effacés). **Ne pas écrire dans le dépôt** l'identifiant du compte ni celui de la clé. Ce compte a **un autre Worker, d'un
  autre projet : ne jamais y toucher**. L'environnement cloud « ambiance » a gardé l'identifiant `api.cloudflare.com` et l'hôte du Worker
  dans ses hôtes autorisés ; l'utilisateur doit **supprimer le jeton** chez Cloudflare (Mon profil → Jetons d'API) quand c'est fini.
  **Vérifié en vrai, depuis le bac à sable** : la route `generate-ice-servers` répond (STUN + TURN `turn.cloudflare.com` en 3478 / 5349 /
  443 / 80 avec identifiants, `ttl` 86400) ; le Worker refuse sans `Origin` (403), avec une autre origine (403), en POST (405), répond
  au préalable CORS (204) et renvoie `access-control-allow-origin: https://ambiance.cheff.ch`. Fournisseur : Cloudflare Realtime TURN
  (0,05 $/Go sortant ; quota gratuit de 1 000 Go/mois annoncé par les pages de tarifs mais **non confirmé pour TURN seul**, carte
  bancaire **non vérifiée**).
- **Interrupteur des tests** : `window.__turnUrl` (une **chaîne**, même vide = TURN coupé) l'emporte sur `CONFIG.turnUrl` ; absent ou `null` = l'adresse
  de `CONFIG`. `pw-helper.cjs`, `mock-relay.cjs`, `local/local.test.cjs` et `local/sw.test.cjs` posent `''` par défaut (sinon chaque page
  appellerait le vrai Worker) ; un test qui veut TURN pose son adresse (`relay/turn.test.cjs`), ou `null` pour lire `CONFIG`.
- **Worker** (`docs/turn/worker.js`, hors appli et hors service worker, **un seul export `default`** : c'est ce que Cloudflare attend ;
  les tests le pilotent par `ctx.essai` = `{ fetchFn, maintenant, oublier }`, absent chez Cloudflare) : GET depuis `https://ambiance.cheff.ch`
  seulement (`Origin` vérifié, réglable par la variable `ORIGINES`, **pas un vrai verrou** : un programme peut mentir sur l'`Origin`),
  demande à `rtc.live.cloudflare.com/v1/turn/keys/<id>/credentials/generate-ice-servers` (puis l'ancienne route `generate` : les
  pages de doc ne s'accordent pas ; **la nouvelle route `generate-ice-servers` marche en vrai**, l'ancienne n'a pas été essayée), `ttl` 86400 s, mêmes identifiants gardés 30 min en mémoire, ceux
  qu'il garde resservis si Cloudflare tombe (tant qu'il reste plus de 2 h), port 53 retiré, réponse `{ iceServers: [...], ttl }`
  (toujours une liste), CORS limité à l'origine, ni la clé ni le jeton dans les réponses ni les erreurs.
- **Client** (`turn.js`) : `serveursIce()` = STUN de `CONFIG.iceServers` + TURN reçus ; `peerOptions()` de `room.js` donne
  `config: { get iceServers() { return serveursIce(); } }` : **un getter**, parce que PeerJS fait `new RTCPeerConnection(options.config)`
  à chaque nouvelle connexion (vérifié dans `vendor/peerjs.min.js`) : une liste de TURN arrivée après la création du pair sert aux
  connexions suivantes. `turnWarm()` (dans `prechauffer()` et `getPeer()`) lance la demande en fond ; **jamais d'attente** (règle « PeerJS ne
  fait jamais attendre ») : 2,5 s au plus (`AbortController`), échec = STUN seuls et **pause d'une minute** avant de redemander,
  réponse nettoyée (`nettoyerIce` : seulement `turn:` / `turns:` / `stun:`, pas de port 53 que les navigateurs refusent, TURN sans
  identifiants retiré, au plus 6 entrées de 6 adresses), **cache dans `localStorage`** (`ambiance:turn`, moitié du `ttl` annoncé, 6 h au
  plus, lié à l'adresse du Worker, relu et nettoyé, jamais cru s'il est abîmé), renouvellement en fond quand il reste moins de 10 min.
  `window.__turnUrl` remplace `CONFIG.turnUrl` (tests seulement ; pas de paramètre d'adresse : un lien piégé ne doit pas changer le
  serveur TURN d'un joueur). `creerTurn({ url, base, fetchFn, maintenant, stockage })` = la logique, testable sans réseau.
- **Chemin réel de la liaison** : `cheminReel(conn)` / `cheminDeStats(stats)` lisent la paire de candidats retenue (`transport` →
  `selectedCandidatePairId`, sinon paire nominée) ; un candidat « relay » = TURN. `sonderChemin(conn)` de `room.js` le lit 3 s et 15 s après
  l'ouverture (hôte : `attach`, joueur : `adopt`), `conn._chemin`, `Host.chemins()` / `Client.chemin`. **Seulement pour le détail du menu ⋯**
  (« Bob : direct (via TURN) », « Ta connexion : directe, acheminée par un serveur TURN ») : le point reste vert / « direct », aucun message
  réseau. C'est ce qui dira, en vrai, si TURN sert.
- **Piège** : PeerJS crée une première `RTCPeerConnection` « pour voir » (détection des fonctions) avec **sa propre configuration par défaut**
  (STUN Google + TURN `*.turn.peerjs.com`, `peerjs` / `peerjsp`) : un test qui cherche « un TURN dans les configs » doit viser les serveurs du
  Worker, pas n'importe quel `turn:`. Nos connexions réelles, elles, utilisent bien `CONFIG.iceServers` (+ TURN) : PeerJS ne retombe sur ses
  serveurs par défaut que si on ne lui donne pas de `config`. Dans les tests, ne jamais mettre un vrai nom de serveur TURN (Chromium tente de
  le joindre ; noms en `.test`).
- Tests : `unit/turn.test.mjs` (nettoyage, cache, pause, délai, renouvellement, `cheminDeStats`), `unit/turn-worker.test.mjs` (le Worker avec un
  faux Cloudflare), `relay/turn.test.cjs` (vrai PeerJS / WebRTC entre onglets : identifiants dans la configuration WebRTC de l'hôte et du
  joueur, une demande par page, sans cookie, cache, vraies statistiques « direct », menu « via TURN » avec des statistiques **simulées**, Worker
  lent / 500 / injoignable / absent sans rien retarder, adresse de `CONFIG.turnUrl` réellement appelée). **Non testé** : une vraie liaison par
  un vrai serveur TURN (pas d'UDP dans le bac à sable ; en vrai : le menu ⋯ dit « direct (via TURN) » ou « relais », voir ci-dessus), le quota
  gratuit, le gain de retard.

## L'hôte quitte l'appli un moment (`js/online/room.js`)
- Sur téléphone, une page en arrière-plan **dort** (plus aucun minuteur) et ses connexions meurent souvent. Avant, à son retour,
  le heartbeat voyait tout le monde muet depuis plus de 16 s et **déconnectait tous les joueurs**. Maintenant :
  - `napCheck()` (appelé par `tick`, `heartbeat` et les départs différés) repère un trou de plus de 3 s → **`wake(gap)`** :
    chacun a un nouveau délai (`_seen`, 45 s de grâce), **les minuteurs du jeu sont décalés de la durée de l'absence**
    (`shiftTimes`, comme une pause), les liaisons sont vérifiées (`recheck`) et l'écran renvoyé à tous.
  - **Départ différé** : une connexion qui tombe ne compte le joueur comme parti (`onLeave`, sans message) qu'au
    bout de 20 s (`PATIENCE.retour` ; 45 s s'il est seulement sorti de l'appli, `PATIENCE.ailleurs`, ou après un réveil) sans retour : `laterGone` / `markGone`. Un joueur qui quitte exprès envoie `{ t: 'leave' }`
    (compté parti tout de suite). Même prénom qu'un joueur sans connexion = c'est lui (pas de « Bob 2 »).
  - Côté joueur : pendant que l'hôte a prévenu de son absence (`hostAway`), on **garde la connexion** (75 s de silence au plus)
    au lieu d'en rouvrir ; au retour dans l'appli ou du réseau, `check()` envoie un ping (et `probe()` du relais) : voir « Coupures réparées sans rien afficher ».
  - Page de l'hôte rechargée dans le même onglet (Safari le fait au retour) : **reprise automatique** sans « Reprendre »
    (`sessionStorage` `ambiance:hosting` = code, sauvegarde de moins de 30 min).
- Test : `relay/absence.test.cjs` (page de l'hôte bloquée 25 s + connexions au relais coupées par `broker.kill`).

## Coupures réparées sans rien afficher (23 décembre 2026, `js/online/room.js`)
- Demande de l'utilisateur : « on peut perdre la connexion à l'hôte trop facilement ». Délais dans la table **`PATIENCE`** (PROVISOIRES).
  Causes trouvées et corrigées côté joueur (`Client`) :
  - **Fausse coupure à chaque déverrouillage** : après 15 s de veille du téléphone du joueur, son minuteur voyait « 15 s de silence » et jetait une
    connexion qui marchait. Maintenant un minuteur en retard de plus de 9 s = **cette page dormait** → `reveil()` : on vérifie (`check`), on ne coupe pas.
  - **Liaison muette** (Wi-Fi → 4G : rien ne se ferme) : rien n'était tenté avant 15 s. Maintenant, sans réponse depuis 7 s (2 s dans `check`),
    `secourir()` ouvre une **liaison de secours par le relais À CÔTÉ** ; la première qui répond sert ; perdue pour de bon à 20 s.
    Une connexion sait quand elle a parlé (`conn._in`, `saine()`) ; `adopt` compare les numéros de `hello` (`_hn`), comme l'hôte.
  - Nouvel essai **tout de suite** (avant : 1 s) ; `lost()` garde une liaison de secours déjà en route ; bandeau « Connexion perdue » seulement si
    la coupure dure **3 s** ; ce qui est touché pendant ce temps est gardé (`file`, 6 s au plus) et part au retour (avant : perdu).
  - Changement de réseau (`navigator.connection`, `surChangementReseau`) = vérification immédiate, hôte et joueur (pas sur iPhone).
- Côté hôte : joueur muet fermé après 25 s (avant 16), puis 20 s pour revenir (avant 12) avant d'être compté parti. Page fermée par le joueur
  (`pagehide`) : la connexion est fermée tout de suite.
- L'hôte quitte l'appli : voir « Relève de l'hôte ». Pas essayé sur de vrais téléphones.
- Test : `relay/coupures.test.cjs` (veille, serveur coupé, liaison muette par le relais et en direct, vraie panne : `broker.panne(nom, oui)`).

## Partir, s'absenter, être retiré (24 décembre 2026, `room.js`)
- Demande de l'utilisateur : « je ne veux pas de message comme quoi quelqu'un a quitté le jeu alors qu'il a juste changé de page ». **Un départ ne s'affiche que
  si la personne a touché « Quitter »** (« 👋 Bob a quitté la partie » : `markGone(pid, true)`). Appli fermée, page changée, réseau perdu : aucun message,
  ni au départ ni au retour, le personnage dort. Ne pas remettre « s'est déconnecté » / « est de retour », ni « est parti » dans un jeu (« n'est pas là »).
- Hôte sorti un instant : rien avant 5 s (`PATIENCE.pause`), puis « Petite pause… » (relève en route) ou « On attend Alice… » (télé, personne pour la relève).
- **Retirer un joueur** (« quand il le veut ») : bouton « Retirer » à côté de chaque nom dans le menu ⋯ du chef, salon ou partie (`roomMenu`, action `kick`). Le jeu
  reçoit `onLeave` pendant que le joueur est encore dans la liste (`on: false`), puis il en sort. `room.exclus` : son téléphone, même endormi à ce moment-là, est
  refusé quand il revient tout seul ; ensuite il peut rentrer avec le code.
- Tests : `relay/pause-retirer.test.cjs`, `online/retirer.test.cjs` (chaque jeu, page `#/bots`), `relay/endurance.test.cjs` (pannes au hasard, `SEED=n`).

## Relève de l'hôte (23 décembre 2026, `room.js`, `relay.js`)
- Demande de l'utilisateur : le jeu continue si l'hôte sort de l'appli, et un autre joueur au hasard prend sa place s'il la ferme. Un téléphone endort
  une page en arrière-plan : dans les deux cas c'est donc **un autre téléphone qui fait tourner la partie** (délais : table `RELEVE`, PROVISOIRES).
  **Pas dans un salon créé par la télé** (elle est l'hôte).
- **Quitter par le menu** (« oui, que Quitter passe aussi la main à un autre ») : `Host.transmettre` envoie une copie fraîche puis `prends` (`quitte: true`) :
  relève immédiate, l'ancien hôte compté parti tout de suite. Personne d'autre dans le salon : il est fermé (« L'hôte a fermé la partie »), comme la télé.
- **Copie** : à chaque `saveNow`, `Host.copier` envoie salle + état (`pack`) à **2 joueurs tirés au hasard** parmi ceux qui ont l'appli à l'écran (`c: 1` dans leur `ping` sinon ; `remplacants` ; message `copie`, coupé par
  `frag.js` aussi sur le relais ; direct d'abord pour un jeu en temps réel, copie lourde par le relais seulement quand l'hôte sort). La copie contient les
  secrets de la partie : jamais affichée, mais un joueur bricoleur pourrait la lire. Un état de jeu doit donc rester des données + `restore` (règle de la reprise).
- **Décision** (`Client.veiller`, chez le remplaçant, page visible) : plus de nouvelles depuis 8 s (hôte sorti), 6 s (page fermée) ou 25 s (sans prévenir),
  puis `sonderHote` demande sur les relais si un hôte répond encore. Aucun relais joignable = c'est peut-être nous : rien. 2e remplaçant : 8 s de plus.
- **Mandat** (`room.mandat`, +1 à chaque relève, `room.cle` = secret de signature) : annoncé sur le sujet MQTT `…/CODE/m` ; un hôte qui entend un mandat plus
  grand se retire (`onDepose` → `destroy(false, true)` puis `joinRoom`) et revient **comme joueur** ; un joueur refuse un `welcome` de mandat plus petit.
- Jeu en temps réel et hôte sur un autre onglet (page éveillée, jeu figé) : l'hôte passe la main lui-même (`prends`).
- `prendreLaReleve` : le `Client` devient `Host` (`{ releve: true }`), le nouvel hôte est aussi le chef ; l'ancien a 20 s avant d'être compté parti.
- Tests : `relay/releve.test.cjs`, `relay/releve-quitter.test.cjs` ; `window.__sansReleve = true` coupe la relève (`absence`, `reprise` : attente du retour de l'hôte).

## Compteur de visiteurs (tableau de bord cheff.ch)
- Petit script à la fin d'`index.html` : un numéro tiré au hasard par appareil et par jour (`localStorage` `cheff:visiteur`),
  « je suis là » toutes les 30 s tant que la page est à l'écran, « je pars » quand elle est cachée ou quittée. Envoyé à
  `track_visit` (Supabase du tableau de bord de cheff.ch, clé publique). **Seulement sur `ambiance.cheff.ch`** : rien en test ni
  en local. Ne touche pas aux parties. Le même script est sur cheff.ch, Mes Frais et Mes Factures (seul `APP` change) ; le
  serveur et le tableau de bord sont dans le dépôt cheff.ch (`supabase/`, `dashboard/`).

## Écrans de jeu : petit PC, grand écran, téléphone (décembre 2026)
- Demande de l'utilisateur : « sur un PC à petit écran, il faut faire défiler en plein jeu, c'est horrible » et « en
  grand écran, on dirait que des bords sont coupés ». Règle : **pendant une partie, rien à faire défiler sur un écran de
  1280 × 600** (navigateur d'un petit PC) ; sur un téléphone, la mise en page reste celle d'avant.
- **`cote(gauche, droite, { centre })`** de `kit.js` → `{ el, main, side, seul(oui), patch(gauche, droite) }` :
  `.jeu-cote` > `.jeu-main` + `.jeu-side`. Sur un **écran large couché** (`(min-width: 900px) and (orientation:
  landscape)`) : deux colonnes (le jeu à gauche, résultats / saisie / scores / boutons du chef à droite, collée en haut),
  écran de jeu élargi à 1 180 px. Ailleurs (téléphone debout) : `display: contents`, **les éléments restent rangés
  exactement comme avant**, l'un sous l'autre : mettre à gauche ce qui venait avant, à droite ce qui venait après.
  `seul(true)` = une colonne (fin de partie, étape sans « à côté »). `patch` = `patchChildren` des deux colonnes : un
  champ de saisie doit **rester dans la même colonne** d'un `update` à l'autre (sinon il est déplacé : focus perdu).
  Fait : jeux de rapidité (`race.js` : question à gauche, révélation à droite, `revealSlot`), Bouteille, Roue,
  Je dessine, Dans sa tête, Dans l'ordre, Loup-garou écrit (`loupmuet.js` : vote, visions,
  joueurs à droite), Mots
  interdits écrit (le mot à gauche, indices et saisie à droite), Undercover (`imposteur.js`, `cut` selon l'étape), Deux
  vérités, Qui suis-je, Le Roi. Téléphone dessiné : `.tel-draw` en grille (planche à gauche). Petit bac : `.pb-cats` /
  `.pb-form` en grille de catégories côte à côte. Memory : `--mc`/`--mr` (téléphone) et `--mcl`/`--mrl` (couché :
  8 colonnes pour 8 paires).
- **Plateaux limités en hauteur** : `--vh` (`style.css` : `100vh`, `100dvh` si possible) dans la largeur des plateaux
  (`.wheel-wrap`, `.bt-ring`, `.ttt`, `.c4`, `.playing-card`, `.mm-row`, `.mem-grid`,
  `.seq-wrap`, planche de dessin) : `min(largeur d'avant, max(minimum, calc(var(--vh) - place des textes)))`. Écran bas
  (`max-height: 760px`) : écarts, cartes et podium plus serrés. Scores en grille (`.scoreboard` :
  plusieurs par ligne). Téléphone (hors deux colonnes) : après la réponse, seules la bonne réponse et la sienne restent
  (`.quiz-opts.fini`).
- **Réglages d'un jeu** : voir « Avant la partie et fenêtres ».
- Vérifier un nouvel écran : `tests/local/ecrans.test.cjs` (fonction `seul` : une seule vue du simulateur, à la taille
  de l'écran, rangée comme dans le salon) ; pour mesurer tous les jeux, même idée sur les tests en ligne (vues empilées à
  1280 × 600, hauteur de chaque étape ; limite ≈ 536 px pour le jeu sous la barre du salon).

## Chargement rapide (télé, vieux téléphones)
- **CSS découpé par écran** (`js/css.js`, `loadCss('jeux' | 'tele' | 'radeau')`) : `index.html` ne charge que `css/style.css`
  (thèmes, boutons, champs, panneaux, accueil, barre du haut, fenêtres, toasts, réglages, animations communes `@keyframes`,
  mode allégé, mode « Sans parler »). `jeux.css` est chargée juste après le premier affichage de l'accueil (`app.js`) et
  attendue par `openScreen` avec le code de l'écran ; `tele.css` pour Online / TV Mode (et `createTvUi`), `radeau.css`
  pour `#/radeau` et `#/manette`. Les `<link>` sont toujours rangés style → jeux → tele → radeau (même cascade qu'avant).
  **Où mettre un style** : un écran de jeu, Local ou le salon → `jeux.css` ; une classe `.tv-…` de l'écran télé →
  `tele.css` ; `.r3d-…` / `.mnt-…` → `radeau.css` ; seulement ce qui sert à l'accueil ou aux réglages → `style.css`.
  Un test qui monte un écran directement sur la page d'accueil (`mp.cjs`, `tv-sim.cjs`…) a besoin de `jeux.css` : elle est
  chargée tout de suite après l'accueil, `createTvUi` charge `tele.css` lui-même.
- **Icônes chargées en fond** : voir « Icônes, pas d'emojis » (`icons-data.js` n'est plus dans les imports de l'accueil).
- **Catalogue des jeux en ligne chargé en fond** (`js/online/catalogue.js` : `loadGames()`, `cat`, `onlineGame`, `localIdOf`) :
  `room.js` et `tv.js` n'importent plus `games.js` (60 jeux + contenu ≈ 1,6 Mo). L'écran Online / TV Mode s'affiche tout de
  suite ; `createRoom`, `joinRoom` et `resumeRoom` attendent `loadGames()`. **Ne pas réimporter `./games.js` directement** dans
  `room.js` ou `tv.js`.
- Service worker enregistré **6 s après le chargement, au calme** (`whenCalm` de `app.js`), tout de suite s'il contrôle déjà la
  page. Page (`navigate`) : réseau d'abord, mais la copie en cache s'ouvre si le réseau ne répond pas en 3 s.
  Le reste (JS, CSS) vient du cache : un téléphone qui revient affiche d'abord l'ancienne version, puis le nouveau service
  worker s'installe et **l'accueil se recharge tout seul** (quelques secondes ; en pleine partie : toast « Recharger »).
  **Réglages, tout en bas** : « Version xxxxxx » (= `VERSION` de `sw.js`, 6 premiers caractères) et « Chercher une mise à
  jour » (`versionRow`) : pour vérifier quelle version a un téléphone quand l'utilisateur ne voit pas une mise à jour.
- **Mode allégé** `html.lite` : posé par `index.html` (télé reconnue au navigateur, ≤ 2 cœurs, `localStorage` `ambiance:lite`
  = `1`/`0` pour forcer) ou par `app.js` (moins de 30 images/s sur l'accueil, pour la visite). Coupe les particules du thème,
  le fond animé, les animations des cases de l'accueil et les flous (`backdrop-filter`). **Les dessins des jeux .io le lisent aussi** (résolution 1×, moins d'effets,
  et il se pose tout seul pendant une partie sous 30 images/s) : voir « Mode allégé des jeux .io ». Les autres jeux ne changent pas.

## Dictionnaire du Bon Mot
- `js/data/mots.js` est **généré** par `node scripts/gen-mots.mjs …` (mode d'emploi en tête du script). Ne pas le modifier à la main.
- Sources : an-array-of-french-words (MIT), FrequencyWords fr_50k + fr_full ≥ 3 occurrences (CC BY-SA 4.0), prénoms data.gouv.fr
  (Licence Ouverte, via @socialgouv/match-entities, Apache-2.0), `scripts/argot.txt`.
- **Un mot manque (argot, verlan, mot récent) → l'ajouter dans `scripts/argot.txt`** puis régénérer.
- `js/bonmot-core.js` : `makeDico()` → `{ size, has, playable, withPrefix, candidates, draw, countFor, examples, chainLetters, randomStart }`, `loadDico()`.
  Les mots sont comparés sans accents ni majuscules (`normWord`). Lettres « au début » (`start`), « à la fin » (`end` : pas de
  fins trop faciles, `END_SKIP` : s, x, z, nt, ai, ée… ; exemples sans formes conjuguées, `INFLECTED`), « n'importe où » (`in`).
  `LEVELS` + `levelOf(nombre, thème)` (difficulté du tirage,
  d'après le nombre de mots possibles : **rien d'affiché**, l'utilisateur ne voulait pas d'étiquette ; les tirages durs
  donnent seulement +2 s ou +4 s), `minLength`.
- **Thèmes** (`js/data/bonmot-themes.js`, 11 thèmes : `{ id, name, emoji, un, words, fem? }`) : `makeThemes(liste)` →
  `{ get, has, candidates, draw, countFor, examples }`. Pluriels (s, x, -aux → -al / -ail) et, pour les métiers (`fem: true`),
  féminins (`FEM` : -trice, -euse, -ère…) acceptés. Un thème = 1 ou 2 lettres. Ajouter des mots : `unit/contenu.test.mjs`
  (pas de doublon) et `unit/dico.test.mjs` (chaque thème a assez de débuts, de fins et de « contient »).

## Le Bon Mot (`js/online/bonmot.js` : un seul module pour l'en ligne, la télé et le téléphone partagé)
- **Le jeu sur un seul téléphone** (`js/games/bonmot.js`) fait tourner ce module en local (joueur dont c'est le tour = `g.me`,
  `g.hotseat`), comme `hotseat` de `plateau.js` ; seul = contre la bombe (fin à la dernière vie, record de chaîne gardé).
- **Deux zones dans le grand cadre** (22 décembre 2026, demande de l'utilisateur : « que ce qu'on écrit soit dans une autre
  zone que là où les lettres sont présentées ») : en haut les lettres imposées en **tuiles en bois** (`promptLine`,
  `.bm-letters`, personne n'y écrit), en dessous un **champ blanc** (`wordLine`, `.bm-word`) où le joueur tape **le mot en
  entier** (plus de « suite du mot » : l'hôte prend le texte tel quel). Les lettres imposées s'allument dans le mot quand elles
  sont à la bonne place (`.bm-c.hit`). Ne pas remettre les tuiles dans la ligne tapée. Un vrai `<input>` invisible couvre le
  cadre (`.bm-input`, 16 px : pas de zoom sur iPhone). Chaque lettre part à l'hôte (`typing`) et les autres la voient arriver
  (seules les nouvelles lettres s'animent). Entrée = valider ; mot refusé = −3 s (`reject`), le chef peut l'accepter.
- **Bombe** à la place du chrono, au-dessus du joueur dont c'est le tour (`bombView` : mèche qui raccourcit, étincelle, tic-tac qui accélère, cadre qui tremble
  sous 3 s), **BOUM** au temps écoulé, **cœur qui se brise** sous le joueur (`rangBombe`, gardés),
  **tampon** « Validé ! » (« 9 lettres ! » à partir de 8). Temps qui raccourcit (réglage `shrink`) : −1 s par tour de table,
  jamais sous la moitié, + bonus de difficulté. Écart entre deux joueurs : 1,6 s (1,2 s seul, 2,6 s en se passant le téléphone).
- Fin : podium où **le dernier en vie gagne** (`rank` explicite, voir Podium), score = mots trouvés.
- **Réglages par défaut** (choix de l'utilisateur, 14 décembre 2026) : lettres imposées, « Mélangé », « De + en + »,
  sans thème, 15 s, le temps raccourcit, 3 vies (`defaults` de `js/online/bonmot.js`).
- **Place des lettres** (réglage `pos`) : `start`, `end`, `in` ou **`mix` = « Mélangé »** : la place change à chaque tour
  (`nextPos` : les 3 places dans un ordre tiré au hasard, `s.posBag`, jamais deux fois la même de suite), `s.pos` = place
  du tour ; pendant le compte à rebours, « 🔀 Prochain mot : les lettres à la fin » (`.bm-nextpos`, les lettres restent
  cachées). « N'importe où » a toujours une lettre de plus en « De + en + » (`lenAt(s, k, pos)`).
- **Page de test avec faux joueurs** : `tests/demo/` (voir son README) ; c'est elle qui sert au lien de test privé.

## Téléphone dessiné (`js/online/telephone.js`, en ligne seulement)
- Écrire → dessiner → deviner… sur `min(joueurs, 8)` manches, puis révélation chaîne par chaîne (le chef avance). Ce que reçoit
  chacun pour sa manche part en **message privé** (`api.sendTo` → `onMessage` : `{ t: 'tel', gid, round, kind, defi, input }`),
  jamais dans la vue. Les dessins sont des **journaux de traits** (`canvas.js`, vérifiés par `validLog`, au plus 40 000 nombres),
  plus des images : chez celui qui devine, à la révélation et à la télé, ils **se retracent** (`replayInto`).
- Attente : têtes des joueurs (vertes quand ils ont fini), « Plus que Bob… », son dessin rappelé, **jamais chez qui il part**.
  À l'envoi, la phrase ou le dessin **glisse en arc dans une enveloppe** (`glide`, copie posée dans
  `document.body`, classe `.tel-ghost`, Web Animations ; l'enveloppe se referme à l'arrivée, `.got`) ; rien en animations
  réduites. Pas d'écran d'attente (dernier à envoyer chez l'hôte) = pas de glissade.
- **Idées par thèmes** (`js/data/telephone.js` : `THEMES` = 8 thèmes d'environ 40 phrases, `ideasOf(thème)`, export par
  défaut = toutes) : réglage `theme` (`'all'` = tout mélanger), choisi par le chef au lancement (`choose` : fenêtre
  « Quel thème ? », comme le Quiz) ou dans ⚙️ (`themeGrid(…, 'idées')` de `common.js`). Le bouton « 🎲 Une idée » pioche
  dans le thème sans répétition (`makeDeck('telephone:<thème>')`), comme l'hôte pour les phrases manquantes
  (`drawNew`, même clé). Phrases courtes à dessiner, aucun personnage de film ou de marque (contes et fables : oui).
- Révélation : les étapes déjà vues restent (gardées dans le téléphone), **seule la nouvelle s'anime** (texte qui s'écrit,
  dessin qui se retrace) ; « 💾 Enregistrer la chaîne » à la fin de chaque chaîne et à la fin de la partie (`chainImage` :
  image PNG de 900 px, partage du téléphone ou téléchargement). **Pas de vote ni de podium** (choix de l'utilisateur).
- **Réactions** (rire, feu, bravo, choc, cœur, mort) pendant la révélation : action `react` → `api.relay({ k: 'tel-r', r, by })`
  (freinées à une toutes les 150 ms par joueur), elles s'envolent chez tous et à la télé, **sans renvoyer la vue** (les
  dessins y sont).
- **Réglages par défaut** (choix de l'utilisateur, 14 décembre 2026) : thème « Tout mélanger », 80 s pour dessiner, 40 s
  pour écrire, défis « Aucun ».
- **Défis** (réglage `defis` : `non`, `parfois` = 40 % des manches de dessin et au moins un par partie, `toujours`) : éclair
  (20 s), une seule couleur, d'un seul trait, à l'aveugle (le dessin est découvert après l'envoi), miroir, gros pinceau
  (`DEFIS`, jamais deux fois le même de suite) ; restrictions de la planche par `applyDefi`.
- Nom : Claude a refusé de le renommer « Gartic Phone » (puis « Gartik », « Patrik Phone ») : c'est le nom d'un jeu
  existant (même règle que le 4 en ligne). L'utilisateur l'a ensuite renommé **lui-même** sur GitHub (`name` dans
  `js/games/index.js` et `js/online/telephone.js`, 8 décembre 2026) : garder son changement tel quel, ne pas le défaire.
  Test : `online/telephone.test.cjs`.

## Thèmes
- `js/themes.js` : `THEMES`, `applyTheme`, `setTheme`, `themeSwatch` (réglages), `gameColors(id, couleursOrigine)`, à utiliser pour toute
  case ou écran de jeu (le thème « Ambiance » garde les couleurs d'origine).
- Variables CSS : `--page-bg` (fond), `--g1` / `--g2` (dégradé principal), `--ob1..3` (case « Jouer en ligne »).
- Animations : `#theme-fx` (particules), classes `fx-…`, `html[data-anim]`. Les particules doivent couvrir tout l'écran, pas seulement le haut.

## Pièges déjà rencontrés
- **Vieux navigateurs** : voir la section « Vieux navigateurs (télés) ».
- **Rapier : forces, pas impulsions**, pour tout ce qui agit en continu (flottaison, frottement de l'eau) : voir « Jeu du radeau en 3D ».
- **Rapier : chaque appel JavaScript crée un objet** (`translation()`, `linvel()`, `velocityAtPoint`, `addForceAtPoint`… :
  enveloppe vers le WebAssembly). Dans une boucle par point (flottaison), lire une fois position, rotation, vitesses et
  centre de masse, puis calculer à la main : vitesse en p = v + ω × (p − centre), force en p = force + couple
  (p − centre) × f (`flottaison` de `radeau.js`). `setRotation` / `setNextKinematicRotation` copient leurs valeurs : un
  objet réutilisé peut leur être passé.
- **Rapier : `principalInertia()` est donnée dans les axes de `principalInertiaLocalFrame()`**, pas dans ceux du corps : avec
  des masses ajoutées (4 joueurs répartis), Rapier range ses axes autrement (l'axe vertical devient son « z »). Un couple
  calculé avec `I.x, I.y, I.z` sur les axes du monde freinait la rotation du radeau à 4 deux fois trop peu (§35) :
  passer dans ces axes (`qMul(rotation, frame)` de `radeau.js`), calculer, revenir.
- **WebAudio : `cancelScheduledValues(t)` efface toute une rampe encore en cours** (elle est rangée à sa date de fin) : pour
  arrêter un son qui monte là où il en est, `cancelAndHoldAtTime(t)` (avec repli calculé pour Firefox), **suivi de
  `setValueAtTime(valeur, t)`** : sans rampe en cours après `t`, `cancelAndHoldAtTime` n'ajoute aucun point, et la rampe
  suivante partait du dernier point passé (fondu de 4 s au lieu de 0,15 s). Créer un
  `AudioContext` seulement pendant un appui de l'utilisateur.
- **`el.textContent = '🎯 …'` affiche l'emoji** (l'utilisateur n'en veut pas) : utiliser `setText(el, …)` de `js/ui.js`.
- **Une parenthèse manquante dans une feuille de `css/`** (ex. `var(--font, …` non fermé) casse **toute** la feuille de style. Relire chaque `var(…)`.
- **`makeDico()` doit toujours renvoyer `has`** (sinon Mot mystère et le Bon Mot plantent). Le test `unit/dico.test.mjs` le vérifie.
- **Grammaire avec « Toi »** : ne jamais écrire `${nom} a…` quand le nom peut être « Toi » (« Toi a désigné », « Toi prend »). Écrire « Tu as… » ou adapter la phrase.
  Même chose pour « 1 passes » (pluriel), « Flotte de Alice » (→ « d'Alice »), « Le classement de Toi » (→ « Ton classement »).
- En mode téléphone partagé, afficher le prénom et non « Toi » (`g.hotseat`).
- `#theme-fx span { top: 0 }` écrasait les animations (particules bloquées en haut) : attention à la spécificité CSS.
- Filtres sur des mots normalisés (sans accents) : écrire les regex sans accents (`ee`, pas `ée`).
- Ne pas supprimer des clés d'un objet pendant qu'on le parcourt (bug du Petit bac).
- Jeu en temps réel : renvoyer la vue à chaque image saturerait le réseau (et le relais). `frame` ne renvoie `true` que sur un événement ;
  ce qui bouge en continu (positions) n'est lu que par la télé, dans `s.world`, sans passer par le réseau.
- Bouton qui se recharge (classe `cool`, ex. « Pousser » de Dans la foule) : **retirer la classe à la fin de la recharge**
  (minuteur), sinon le bouton ne marche qu'une fois par partie. Le test `online/foule.test.cjs` pousse deux fois.
- Dans la foule : rien ne doit trahir un joueur (vitesse, expressions, sons de la télé quand il touche une fontaine). Tout ce que font les
  joueurs, les passants le font aussi, sauf pousser.
- Chez l'hôte, `g.send()` met l'écran à jour **tout de suite** (sans réseau) : modifier le texte affiché **avant** `g.send()`, sinon il écrase
  l'écran suivant (bug de La Séquence).
- Animations partagées (bouteille, roue) : garder les mêmes éléments d'un `update` à l'autre, sinon la rotation CSS repart de zéro.
- Chez l'hôte, la vue (`view(...)`) **partageait les tableaux de l'état** (ex. `board`) : on animait un coup avec le plateau du coup
  suivant, et le Mot mystère ne voyait pas qu'un essai avait été ajouté (`prev.rows === v.rows` : le mot tapé ne s'effaçait pas chez
  l'hôte). Depuis décembre 2026, `broadcast` livre une copie (`copyView`) : ne pas revenir en arrière. Un simulateur ou un outil qui
  appelle `view()` directement doit copier aussi (`mp.cjs` le fait).
- Liste à glisser en ligne : ne jamais la recréer pendant une question (le doigt « tenu » serait perdu). Elle est dans son propre conteneur.
- Trait qui se trace en CSS : `pathLength="1"` sur des `<path>` uniquement (cercle → path en deux arcs) et l'animation `draw` (pointillés
  seulement pendant l'animation, `backwards` s'il y a un délai) : à la fin le trait redevient plein, même si `pathLength` n'est pas géré.
- Carte 3D (`flip3`) : ses deux faces sont dans la même case de grille, centrées (`justify-self: center`), sinon la rotation décale la carte.
- Oublier `gen-sw.mjs` = les utilisateurs ne voient pas la mise à jour.
- **Publié mais pas en ligne** : GitHub Pages construit le site par une action « pages build and deployment ». Après un
  `git push`, vérifier qu'elle a tourné : `gh api "repos/Aleks-lab1/ambiance/actions/runs?per_page=3"` (`status`,
  `conclusion`). Le 7 décembre 2026, elle est restée « queued » sans démarrer pendant plus d'une heure, sans moyen de
  l'annuler par l'API (409) : le site montrait encore l'ancienne version. Pousser un nouveau commit relance une construction.
- **Silence ≠ départ** : une page de téléphone en arrière-plan dort ; à son réveil, tous les minuteurs en retard tombent d'un
  coup. Tout ce qui compte un délai chez l'hôte doit passer par `napCheck()` avant de mettre quelqu'un dehors (bug : « tout le
  monde est déconnecté dès que l'hôte change d'appli »).
- Environnement cloud : ne pas réinstaller Playwright (Chromium est préinstallé). Ne pas exécuter de code téléchargé : extraire avec grep/sed.
- Playwright : `page.waitForFunction(async () => …)` n'attend pas la promesse (toujours « vraie ») : boucler sur `page.evaluate`.
- Le service worker ne s'installe pas sur `http://app.test/` (il faut https ou localhost) : `local/sw.test.cjs` lance un vrai serveur.
- `crypto.subtle` n'existe pas en http : le relais y reste en clair. Tester le chiffrement sur `https://app.test/`.
- Relais simulé : le faux serveur partage les abonnements entre toutes les adresses de `relayBrokers`, donc l'hôte reçoit chaque
  message 4 fois (une par serveur). Le code doit le supporter (même demande = même connexion).
- Après une reprise, un module qui garde quelque chose hors de l'état (WeakMap, variable du module) plante au premier coup s'il
  n'a pas de `restore`.
- **La grille d'eau (`grilleEau`, `grilleCiel`) part du coin du terrain** : allonger le parcours la décale, l'eau des
  pentes est relevée à des endroits très légèrement différents et un pilote automatique qui passait de justesse peut
  changer de résultat (slalom de la section 7 au §42). Ne pas régler un test sur un seul essai limite.
- **Décor du radeau fusionné (§49)** : un nouvel objet de décor ajouté dans `construireNiveau` est fusionné et découpé
  automatiquement ; s'il bouge (obstacle animé), marquer son nœud mobile `userData.bouge = true` (sinon il serait figé
  dans un morceau) ; s'il est transparent, additif ou change pendant la partie (texture qui défile, couleur), lui mettre
  `userData.garder = true`. Un objet fusionné n'existe plus comme tel dans la scène (chercher par `scene.children` ne le
  trouve plus) : passer par les objets cachés des obstacles, ou par `.decor()`.
- **Deux éléments avec la même classe CSS** : le bouton tactile « Retour au dernier point » avait la classe `r3d-retour`
  du « Retour » des menus (placé en bas à gauche) : sur téléphone, il s'étirait par-dessus la moitié gauche du joystick
  et on ne pouvait plus glisser à gauche. Donner une classe propre à chaque élément ; le test touche le joystick au doigt
  (`Input.dispatchTouchEvent` de CDP) et vérifie `elementFromPoint` sur toute sa largeur.
- Unités `cqh` : un `<button>` n'est pas un repère de taille valable (tout vaut 0), et le fond d'un repère lui-même ne peut pas
  utiliser ses propres `cqh` (il prend celui du parent) : positions des dégradés en `%`. Un repère `container-type: size`
  qui prend sa hauteur par `flex: 1` (base 0 %) a une hauteur « inconnue » : tous ses `cqh` valent 0. Écrire `flex: 1 1 0px`
  (bug de l'écran du radeau `.r3d`).
- **Radeau éclaté = commandes ignorées** : un essai de pet au départ (×2,35) peut envoyer le radeau dans les piques du
  couloir, et le pet suivant ne compte plus. Faire ces essais en eau libre (`placerRadeau(282, 0, 0.05)`).
- **Délai aller-retour des téléphones** : il compte le temps d'une image de la télé (messages lus entre deux images) ;
  dans le bac à sable (3D dessinée par le processeur, 10-16 images/s), 60 à 100 ms même sans réseau.
- **Manettes : canal fiable = retard** (§50) : ne jamais faire passer l'état continu par le canal fiable et ordonné
  de PeerJS (un paquet perdu bloque tout ce qui suit). Un test ou un outil qui joue une manette doit envoyer
  `texteEtat(...)` (l'ancien `{ t: 'c', x, p }` en JSON est ignoré) et saluer avec `VERSION`. Lire `commandes(i)` de
  la salle « consomme » un appui court pas encore vu : un test qui le lit à côté de la physique peut lui voler un pas.
- Écran télé : `tv()` est appelé comme méthode (`this.mod.tv(...)`), `this.view` y désigne bien le module. Le mot masqué de
  Je dessine (« _ _ _ ») est public (tous les devineurs le voient) : le test des secrets l'ignore.
- Un champ de saisie reconstruit à chaque `update` perd le texte et ferme le clavier : garder le même élément et utiliser `patchChildren`.
- Un `style` en ligne (`--g1`, `--g2`) passe avant une classe CSS : la carte « rôle secret » du Loup-garou trahissait le rôle par sa couleur.
  Ne mettre les couleurs du rôle que quand la carte est retournée.
- Tests : `open()` (pw-helper) remet les réglages à chaque chargement de page ; pour garder un réglage, naviguer sans recharger (`goBack`, `#/…`).
- **PeerJS jette en silence un message de 16 300 octets ou plus** (liaison directe, JSON) : aucune exception, seulement un événement
  d'erreur ; un test qui n'a que le relais (`mp.cjs`, `tv-sim.cjs`) ne le voit jamais. Passer par `envoyerDirect` (`frag.js`) pour tout envoi
  sur une connexion PeerJS ; pour vérifier un gros message en vrai, `relay/direct.test.cjs` (vrai PeerJS entre onglets) et le journal
  de la page (« Message too big for JSON channel »).
- **Sauvegarde de l'hôte espacée pour les jeux en temps réel** (commit a2c4287, lag en ligne) : pour un module avec `frame`, `Host`
  n'enregistre la partie (`ambiance:host-save`) que 15 s après un événement et au plus toutes les 30 s (`scheduleSave`, `tick`) ;
  `visibilitychange` / `pagehide` enregistrent toujours tout de suite. Un test qui lit `host-save` pour savoir où en est La course
  des radeaux ou Dans la foule (`relay/direct`, `relay/tvmode` : `SAUVE` = 45 s) doit attendre **45 s**, pas 15 ; ne pas dispatcher
  `pagehide` pour forcer une sauvegarde (les joueurs recevraient « l'hôte quitte la page » et se reconnecteraient).
- **`vt()` de `rangees.js` (View Transitions)** : attrape aussi `ready` et `updateCallbackDone` ; une transition sautée (une autre
  démarre) rejetait `ready` et la console affichait « Transition was skipped » comme une erreur de la page (vue par les tests).
- **La conquête : cache de la carte aussi sur téléphone** (a2c4287) : `creerCarte` garde un cache hors écran sur la télé ET sur
  le téléphone (`etat().cache` vrai partout ; en carreaux sur le téléphone et le PC, voir « Netteté sur grand écran ») ; seules les cases changées sont repeintes dans le cache.

## Tests (`tests/`, détails dans `tests/README.md`)
- Installation : `cd tests && npm install` (mqtt-packet). Playwright/Chromium sont déjà là dans l'environnement cloud.
- Tout lancer : `cd tests && node run-all.cjs` (ou `node run-all.cjs online|local|unit|relay`).
- **Radeau 3D hors de la suite** (décision de l'utilisateur, 13 déc. 2026 : « oublie le radeau 3d ») : `run-all.cjs` ne lance
  plus `local/radeau3d`, `local/radeau-tv`, `local/radeau-manettes` ni `relay/manettes-relais` (`HORS_SUITE`). Ne pas les lancer
  ni en parler dans les rapports, sauf si on travaille sur le radeau 3D lui-même (alors les lancer seuls). La course des
  radeaux en 2D (`online/radeaux.test.cjs`) reste dans la suite.
- `tests/lib/pw-helper.cjs` : ouvre l'appli dans un iPhone simulé, en servant le dépôt sur `http://app.test/` (pas de serveur web).
- `tests/lib/mp.cjs` : simulateur multijoueur, n joueurs côte à côte branchés sur la logique de l'hôte. C'est l'outil pour tester un jeu en ligne.
  Jeux en temps réel : `api.flux` (compté dans `H.flux`, dernier paquet dans `H.fluxDernier` ; rien pour A, l'hôte, qui a
  `g.partieLocale()`), `api.rapide` (toujours vrai), `api.teles` (aucune) ; pas de `room.tvHost` (= Online sans télé).
  `mp.cjs` et `tv-sim.cjs` appellent aussi `frame()` à chaque image (jeux en temps réel). Les joueurs de `mp.cjs` ont
  chacun un personnage (`perso` : Alice vert, Bob ciel en casquette, Chloé jaune avec des yeux heureux et une moustache,
  David rose en gilet avec une chaîne et un cache-œil, Emma violet ; `PIECES_SIM`, pareil dans `tv-sim.cjs`). `mp.cjs` donne un vrai `api` :
  `sendTo` → `onMessage` du joueur, `relay` → `onDraw` des autres (`window.__h.api`) ; `tv-sim.cjs` : `relay` → télé si `tvRelay`.
- `online/mots.test.cjs` vérifie aussi le Mot mystère (essai sur sa ligne, ligne suivante vide, double OK
  = un seul essai, mot refusé gardé) ; `relay/lobby-relay.test.cjs` le refait dans un vrai salon, chez l'hôte et chez un joueur.
- `tests/online/telephone.test.cjs` : Téléphone dessiné (partie complète à 3, dessin à la souris avec les outils, plein écran,
  zoom, attente, dessin retracé, révélation gardée, réactions, image PNG de la chaîne, envois refusés, les 6 défis).
- `tests/local/local.test.cjs` : accueil et choix des jeux (feuilles tirées ou touchées, cartes, envies, dé, recherche, nombre de
  joueurs, favoris, fiche, « Jouer » puis Retour, barre des modes, un seul Retour vers l'accueil, changements très rapides ; ordinateur au
  clavier ; 320 × 568 et 750 × 342 : rien ne dépasse ; animations réduites).
- `tests/local/ecrans.test.cjs` : mise en page selon l'écran (petit PC 1280 × 600 : Quiz révélé, 4 en ligne, Et si
  sans parler (texte tapé gardé), Memory, « Ton personnage » ; téléphone : pas de colonnes ; grand écran 1920 × 1000 :
  rangées de Local d'un bord à l'autre ; Online : cartes côte à côte). Une vue du simulateur `mp.cjs` seule, à la taille
  de l'écran (`seul`), et ce qu'il faudrait faire défiler (`deborde`).
- `tests/local/perso.test.cjs` : personnage des joueurs (bouton de l'accueil, écran « Ton personnage », prénom, couleur et
  pièces gardés, valeurs abîmées, 320 px, animations réduites) ; `tests/unit/perso.test.mjs` : réglages et pièces.
- `tests/relay/profil.test.cjs` : modifier son prénom et son personnage depuis le salon (écran par-dessus le salon sans le quitter,
  prénom / couleur / casquette chez le chef, le joueur et la télé, prénom déjà pris, prénom effacé, Échap / ← / touche Retour, partie
  qui commence pendant que l'écran est ouvert : prénom inchangé, personnage qui suit).
- `tests/relay/salon.test.cjs` : la pièce du salon en ligne (4 téléphones dont un en animations réduites + une télé) ;
  `tests/unit/balade.test.mjs` : positions de la balade (`js/balade.js`).
- `tests/local/podium.test.cjs` : podium de fin (déroulé du spectacle, podium refait par une mise à jour, sortie de l'écran,
  égalités, « toi », tableau en direct, animations réduites).
- `tests/local/radeau-tv.test.cjs` : profil télé du radeau (`?tv=1`, écran 1280 × 720 sans tactile) : décor découpé
  (§49 : morceaux de 40 m, seuls ceux du champ dessinés, sol simplifié, ≤ ≈ 125 appels et 135 k triangles au départ et
  à l'arrivée), plein écran,
  720 lignes internes, pas d'anticrénelage, diagnostic, menus à la télécommande (flèches, OK, focus visible), Retour par
  touche et par l'historique, zone de sécurité, tailles des textes, OK = pet et flèches = glisse, temps réel à 20
  images/s, pause et quitter, régulateur (descente cran par cran avec `.essaiTv`, remontée annulée), rien sans `tv=1`.
- `tests/relay/manettes-peerjs.manual.cjs` (manuel, Internet) : manettes avec le **vrai PeerJS** et les **vrais
  serveurs du relais**, deux Chromium séparés (lien du QR, `?salle=` avant le `#`, code inconnu, relais TURN imposé →
  relais WebSocket, relais WebSocket imposé : délai aller-retour mesuré 20 s et pet en partie ; journal ICE).
  Le bac à sable n'a ni UDP ni accès direct aux serveurs TURN : aucun relais TURN n'y marche ; des serveurs du relais,
  seul shiftr.io (port 443) y passe.
- `tests/relay/manettes-relais.test.cjs` : manettes par le **faux relais** (`relayWorld`, serveur PeerJS bloqué des deux
  côtés, https) : salle par le relais seul, téléphone accueilli, rien de lisible sur le relais, pet en partie, coupure
  (`broker.kill(/\/c\//)` = connexions du téléphone) puis retour à la même place, code inconnu, tout injoignable.
- `tests/local/radeau-manettes.test.cjs` : manettes-téléphones (§45, §46 : diagnostic, écrans d'échec avec de fausses
  télés BroadcastChannel, « Liaison perdue » seulement après une vraie liaison, « Nouvelle connexion » ; §48 : joystick
  flottant au doigt, zone morte, moitié droite = « Péter », « Tourne le téléphone »), **sans réseau** (`window.__radeauTransport =
  'canal'` : BroadcastChannel entre les onglets d'un MÊME contexte Playwright) : une télé, un vrai téléphone (`#/manette`
  en paysage, souris puis deux doigts par `Input.dispatchTouchEvent`), 3 manettes virtuelles (protocole joué à la main
  dans un onglet `http://app.test/vide`, `import('/js/radeau/transport.js')` ; états envoyés par `m.etat(x, p, seq)` =
  `texteEtat`, salut avec `X.VERSION`), puis les cas limites (5e, version, messages mal formés, débit, message plus
  ancien ignoré, coup de pouce = au moins un pas de pet (`commandes` enveloppée), ≈ 60 états/s pendant un geste,
  panneau de mesures, déconnexion, silence, place libérée après `CONFIG.manettes.retour` réduit depuis la
  page, panne). `SHOTS=1` : capture de la télé avec le panneau de mesures dans `tests/out/radeau-mesures.png`. Essais de pets en eau libre (`placerRadeau(282, 0, 0.05)`) : un radeau éclaté ignore les commandes.
- `tests/local/radeau3d.test.cjs` : jeu du radeau en 3D (chargement de Three.js + Rapier, chute libre, « plouf », flottaison
  d'Archimède, radeau penché qui se redresse, 60 pas de physique/s, image dessinée ; joueur : appui court ≈ immobile, pet maintenu =
  accélération progressive à l'opposé du joueur, fesses qui rougissent / blocage / récupération, glisse au joystick, commandes à
  l'écran et au clavier ; pets depuis la droite / le haut / un coin, pas de rotation ; réglages PROVISOIRES ; outils cachés sans
  `?debug=1` ; sortie propre, lien des réglages ; **parcours** (chenal, point 1, barre, touche R et bouton tactile « Retour au
  dernier point », compteur de morts, chute = mort, tube contre la berge visible, musique arrêtée en pause) ; **retours
  §30 et §31** : glisse à gauche ET à droite au clavier (A, D, A d'un AZERTY = code `KeyQ`, Q ne fait rien, touche
  restée enfoncée), au joystick à l'écran (souris, doigt sur téléphone debout et couché), à la manette (joystick et
  croix ; manette au joystick bloqué ignorée) ; pendule
  (en travers, dans le sens du chenal, ± 110°, hauteurs, un joueur seul passe au bon moment et éclate au mauvais) ;
  piques (éclatement contre un rouleau, morceaux et hippo dans l'eau, retour + mort) et bambou qui pousse sans tuer ;
  son d'éclatement (aucun sans fichier ; avec un fichier d'essai servi par `page.route`, chargé et joué une fois) ;
  **section 2** (pilon : place, course, hauteurs ; portes : bascule des deux côtés, moyeu fixe ; un joueur seul passe
  le pilon et les deux portes au bon moment et éclate au mauvais, cause vérifiée ; point 2 : barre, retour) ; **section 3**
  (l'eau ne descend que sur le toboggan ; sans pet, le radeau y avance tout seul, puis s'arrête dans le bassin calme ;
  3 croix qui tournent dans les deux sens ; croix et rondin font éclater ; point 3 : barre, retour sur l'eau plus basse) ; **ordre demandé et section 4** (§33 : une croix avant le point 1 et le pendule après le point 3 ; §34 : la croix au milieu de la baie, un joueur seul passe à gauche au bon moment et éclate au mauvais ; plaques : place, 10° → 75°, un joueur seul passe la 1re au bon moment et éclate au mauvais ; un îlot pousse sans tuer ; chenal du ciel (§37) : à plat, poussé sur le côté il tombe = une mort, retour au point 3, posé à côté pareil ; le test du pendule mesure ses hauteurs au-dessus de l'eau de l'endroit, et `recommencer()` remet la course au départ après lui) ; **1 à 4 joueurs** : choix au lancement, positions et couleurs, jauges séparées,
  clavier J1-J4, fausses manettes (`navigator.getGamepads` remplacé, `window.__pads`), joueurs qui se traversent, 4 serrés sans
  chavirer, cas a-d face à face / même côté / côtés voisins / 4 répartis, rotation quand un seul pète) ; **interface**
  (§27 : titre, nombre, choix de l'animal au clavier / souris / doigt / manettes, hippos uniques, barre, chrono, pseudos,
  « ESC Quitter » ou bouton pause, pause Échap / Start, Recommencer, Quitter, arrivée, meilleur temps, Rejouer, hauteur des
  pets = hippo choisi). Pour lancer une partie : `choisir(page, n)` du test (« Jouer », « n joueurs », puis chaque joueur
  appuie deux fois sur sa touche « péter » : Espace, Entrée, G, K) ou `choisirManettes` (bouton A des fausses manettes),
  puis attendre `window.__radeau`. **`piloter(page, cas, phi)`** : pilote automatique d'un joueur seul sur un obstacle qui
  bouge (`'croix1'`, `'pilon'`, `'portes'`, `'plaqueA'`, `'pendule'`, `'balancoire'` = le pendule de la section 7, `'balancoire8a'` / `'balancoire8b'` = les 2 de la section 8), départ arrêté à la fraction `phi` de sa période
  (même méthode que les mesures de réussite du §34 : radeau posé 1,5 s avant le départ ; croix1 : il arrive à 3 m/s, §35)
  → `{ res: 'passé' | 'éclaté' | …, cause, t }`. Tests du §34 : puissance (×1 → ×1,5 = 1,5 fois plus vite, réglage ×2,35)
  et curseurs du panneau `?debug=1` (valeurs affichées, réglage en direct, pendule qui ne saute pas) ; du §35 et §36 :
  5 curseurs (« Résistance de l'eau » réglée puis remise ; « Distance de la caméra »), freinage ×0,30 (radeau lancé à
  3 m/s dans la grande étendue : freine 0,30 fois moins vite, glisse plus loin, arrêté en moins de 20 s ; lancé en
  toupie : ne tourne plus en moins de 12 s) et toupie à 4 joueurs répartis aussi courte que seul ; du §37 : demi-anneaux
  (4, couchés à plat, +30°/s, ≥ 2,4 fois le chenal, distances des essais tirées du rayon ; sans pet, 12 départs : il éclate ou passe selon le moment ;
  pilote automatique d'un joueur seul à l'avant qui attend au milieu : il passe ; point 4 après le dernier anneau) ; du §39 :
  section 5 (porte, 3 barrières, 2 pilons ; barrière 0° → 120°, éclatement par un hippo ; point 5 ; chute à côté du zigzag) ;
  du §40 : section 6 (2 croix −20°/s, bassin de 11,6 m ; joueur qui attend puis tourne avec la croix : passe, qui fonce :
  éclate ; point 6 ; falaise qui arrête sans tuer ; chute à côté du bassin) ; du §41 : section 7 (seul obstacle qui
  bouge = la balançoire, descente, courant fort puis faible ; slalom qui arrive, tout droit qui éclate sur une bouée ;
  marteau et rondins qui font éclater au bord, pas au milieu ; freinage avant la balançoire ; balançoire au bon et au
  mauvais moment ; point 7 ; chute à côté du toboggan ; le slalom du pilote passe de justesse : le test essaie 4
  réglages et garde le premier qui arrive) ; du §42 : section 8 (2 croix et 2 balançoires, 7 points de passage, chute au
  courant fort et eau calme ailleurs, slalom autour des croix qui arrive et tout droit qui éclate, porte au milieu / à
  0,8 m, marteaux hors d'atteinte, sortie de chute et freinage, balançoires au bon et au mauvais moment) et l'écran
  d'arrivée (morts, barre pleine) ; les comptes de points de passage disent 7 (l'ordre de la section 4 ne regarde que
  le pendule d'avant le point 6).
  Test complet relancé au §43 (essais réglés pour la résistance 0,65 corrigés ; les essais des sections 2 et 3 ne
  prennent que les obstacles d'entre leurs points de passage). **Pets longs des tests** (directions, cas a-d, écume, « pfff ») : en
  eau libre, dans la grande étendue de la section 4 (`placerRadeau(280…286, 0, 0.05)`, déplacement lu dans le repère du
  radeau) : à ×2,35, le bassin de départ est trop petit (mur, bambous, rouleaux du couloir). API : `.placerRadeau(s, d, hauteur)` (pose le radeau sur le chemin ; jamais avant `course().depart` : plus près du début, il est dans le mur du bassin de départ et part en l'air), `.retour()`,
  `.chemin` (`a(s, d)` → x, z, y, pente, courant, tx, tz, nx, nz…), `.eauIci()` (hauteur, pente en degrés, vitesse du
  courant, s sous le radeau), `.course()` (s, d, passes, points, barre, morts, eclatements, eclate,
  progression, ligne), `.eclatement()` (null, ou t, cause, radeauVisible, morceaux, morceauxDansLEau, hippos), `.piques()`
  (nombre de formes à piques), `.niveau()`, `.obstacles()` (pendule : s, angle (> 0 = vers l'avant), x, y, z, avance,
  longueur, rayon, periode ; pilon : s, dessous (m au-dessus de l'eau), haut, bas, rayon, periode ; porte : s, angle
  (> 0 = le bas part à gauche), amplitude, ouverture, longueur, rayon, periode ; croix : s, x, y, z, angle (0-360),
  vitesse (°/s, signe = sens), bras, rayon ; anneau : s, x, y, z, angle (0-360 : milieu de l'arc, 0 = devant, 90 = à
  droite, 180 = derrière, 270 = à gauche), vitesse (°/s, + = sens des aiguilles d'une montre vu du dessus), rayon,
  interieur, hauteur), `.camera()` (distance réglée, position, `rapproche`, `reelle`), `.commande({ x, pete }, i)`, `.placerJoueur(angle, i)`, `.joueur(i)`,
  `.joueurs()`, `.nbJoueurs`, `.corps()` (corps Rapier), `.simuler(s)`, `.mesureImages(fps)` et `.leger()` (mode allégé
  automatique), `.jauge(k, i)` (règle les fesses sans péter : elles
  récupèrent ensuite toutes seules, lire la couleur tout de suite), `.vue({ position, cible, seuls })` (caméra fixe dans le
  repère du radeau pour les gros plans, `null` = caméra du jeu) ; `joueur(i).orientation` (0 = face au centre),
  `.jambes` (pas chassés en cours, 0…1) et `.jambesAngles` ; `.ecume()` (boucles de sillage) et `.piecesRadeau()`
  (poignées, pinces, rayons du tube et du boudin). Les nuages ne
  vivent que dans la boucle d'images (pas dans `simuler`) : les compter en temps réel. Ne pas téléporter 4 joueurs d'un coup au même endroit
  (`placerJoueur`) : ce saut de 240 kg retourne le radeau ; les faire glisser comme en jeu. Hippos : un par joueur dans l'ordre,
  teintes des fesses (normale → intermédiaire relevée → rouge) pour les 4, nuage (densité, durée), face au centre et pas
  chassés en glissant. **Sons** (`.son()` : contexte, muet, voix, compteurs `pouf`/`maintenu`/`pfff`/`plouf`/`choc`/`notes`,
  `chocs`) : les tests ont le son coupé (`SETTINGS` de `pw-helper.cjs`) ; la partie « sons » le remet (script ajouté puis
  `reload`) et remplace `AudioContext` pour vérifier qu'il est créé pendant un appui ; `sonsCharges()` (import de
  `audio.js`) dit si les fichiers sont prêts avant l'appui. `simuler` n'avance pas l'horloge audio (le pet « maintenu » se
  teste en temps réel : `.son().vitesses` = vitesse de lecture du pet long). Hauteur des pets mesurée hors ligne par la
  **durée** (pets courts : lus plus vite = plus courts) et par la **période de la boucle** du pet long (autocorrélation de
  l'enveloppe) : sur des enregistrements, l'autocorrélation du son ou le nombre de passages par zéro ne donnent pas la
  hauteur. `debutPet(i, t, f)` : f = numéro du pet court (sinon au hasard).
- `tests/online/foule.test.cjs` : Dans la foule (logique de la place, partie complète sur la télé simulée, manette des téléphones :
  joystick à la souris, clavier, bouton « Pousser »). `relay/tvmode.test.cjs` lance aussi Dans la foule par le réseau (joystick → télé) et La course des radeaux (équipes, course,
  jauge revenue de la télé en message privé).
- `tests/online/radeaux.test.cjs` : La course des radeaux (logique : pet, jauge, glisse, piques, retour au point, berges, coup de
  pouce, équipes ; course sur la télé simulée : équipes formées par le chef, éclatement, arrivée, 45 s, podium, points ; téléphones :
  équipes, manette plein écran : elle couvre la colonne, menu, joystick sous le pouce (droite, toujours à droite en
  descendant le pouce, gauche, revenu en bas), « Péter » n'importe où à droite et sa jauge, « Bloqué ! », à la verticale
  « Tourne ton téléphone » et commandes relâchées, clavier, fin (la manette disparaît), équipes gardées pour « Rejouer » ;
  en ligne (le simulateur n'a pas de télé) : l'hôte A dessine son monde, les autres le flux (leur ligne en entier, les autres
  en bref, 20/s, rien à A), retard lissé, compte à rebours 3-2-1 et « Partez ! », chrono, sons sans musique, toutes les
  colonnes une fois arrivé, spectateur ; en TV Mode (`room.tvHost`) : aucun flux, rien de dessiné sur les téléphones).
  `relay/tvmode.test.cjs` : téléphone debout → « Tourne ton téléphone », couché → la manette, pet par le réseau.
  `unit/radeaux-flux.test.mjs` : `paquetMonde` / `lecteurMonde` (course simulée, paquets en retard, perdus, en double ou
  abîmés : radeau affiché à moins de quelques cm du vrai, sans saut ni retour en arrière, éclatement vu une fois).
- `tests/online/conquete.test.cjs` : La conquête (télé : compte à rebours, toute la carte, classement avec les robots, joystick,
  message plus ancien ignoré, victoire à 40 %, podium, points ; téléphones en ligne : manette sans bouton sur tout l'écran,
  carte derrière (l'hôte la lit, les autres la reçoivent), copie exacte, carte redemandée après un trou, traînée coupée,
  retour, debout, clavier, lueur du leader, fin). `unit/conquete.test.mjs` : la logique (traînée, boucle, coupe, retour, robots, reprise, niveaux des robots :
  duels normal / difficile / expert dans la même carte, `chef`).
- `tests/unit/radeaux-parcours.test.mjs` (à sa place, piloté n'importe comment, éléments fous un par un), `tests/unit/radeaux-pilote.test.mjs` (≈ 1 min 30) + `tests/outils/parcours-radeaux.mjs` (l'outil, hors `run-all`, ≈ 3 min pour tout avec `--graines 4`) : les parcours de La course des
  radeaux ; le choix du chef, le plan à la télé et « Au hasard » sont dans `online/radeaux.test.cjs`, le dessin de chaque parcours dans `online/radeaux-tele.test.cjs`.
- `tests/online/course.test.cjs` : La Grande Course (télé : faux départ, rythmes de tapes → classement, points, manche suivante,
  podium ; téléphones : bouton, faux départ, compteur, arrivée).
- `tests/unit/prediction.test.mjs` + `tests/outils/prediction.mjs` (l'outil, hors `run-all` : `node tests/outils/prediction.mjs` donne le tableau) : prédiction
  du joueur de La conquête (une seule règle de déplacement `pas` / `deplacer` à 1e-9 près, exactitude sans irrégularité du réseau, gain net et recalages
  petits sur 4 réseaux simulés, paquets abîmés, ancien hôte sans accusé, mort et retour, silence, partie reprise) ; `online/conquete.test.cjs` vérifie
  aussi le téléphone de Bob (personnage dessiné plus près de la vraie place que le flux lissé, accusé de l'hôte, hôte qui ne prédit pas, interrupteur).
- `tests/unit/prediction-radeaux.test.mjs` + `tests/outils/prediction-radeaux.mjs` (hors `run-all` : `node tests/outils/prediction-radeaux.mjs` donne le tableau) :
  prédiction du joueur de La course des radeaux (prévision juste sans irrégularité, gain net seul et à 2 sur 4 réseaux simulés, recalages petits, temps des
  obstacles en avance et jamais à reculons, éclatement et retour au point, appui de 50 ms et de 5 ms, paquets abîmés, ancien hôte sans accusé, silence,
  partie reprise, arrivée, départ prévu par `until`, interrupteur).
- `tests/unit/diep.test.mjs` : Diep.io (49 classes de l'arbre + 5 Sandbox, courbe XP, dégâts/vitesse/cadence authentiques,
  collision au contact sur les formes, évolutions Smasher/Spike/Predator, 10 modes, bots sociaux, snapshot réseau ; 21 décembre 2026 :
  noms des stats par arme, Alpha (90 s, jamais sur un char), formes neuves à 450 u d'un char, esquive des balles, tir sur les drones,
  riposte et fuite, arrivée au nid en arène libre et dans le Maze, présence au centre du Maze ≥ 35 %).
  `tests/online/diep.test.cjs` (Playwright : solo, TV Mode, Online ; noms des stats dans le panneau : Twin → balles, Overseer → drones,
  Trapper → pièges, retour à Twin).
- `tests/unit/reapparition.test.mjs` : réapparition des joueurs de Slither.io, La conquête et Diep.io (jamais sur un corps ni dans un mur, loin
  des grosses têtes et du leader, près de nourriture / de formes, cap qui s'éloigne de la menace, même graine = même endroit, 10 modes de
  Diep.io, bases et Breakout inchangés) ; robots seuls identiques à avant le lot.
  **Piège** : l'état figé « robots seuls, 1 minute » de Diep.io (4 morts, score 11 481) dépend de l'IA des robots : il a été remesuré le 21 décembre
  2026 (l'IA a changé) ; les positions de départ, elles, restent celles d'avant le lot. Tout réglage de `NID_BOT` / `VUE_BOT` le fait bouger :
  le remesurer exprès, jamais « pour que ça passe » sans savoir pourquoi.
- `tests/online/raccourcis.test.cjs` + `tests/unit/raccourcis.test.mjs` : commandes PC (Échap, F, M dans Slither.io, La conquête et
  Diep.io ; M tenue + chiffre de Diep.io ; fenêtre ouverte ; Local sur ordinateur avec la vraie fenêtre « Quitter la partie en cours ? » ;
  téléphone sans raccourci ; sensibilité de la souris douce / normale / vive ; ligne de réglage dans Réglages et Options). Le plein
  écran est un faux (compteur) : `requestFullscreen` réel refusé hors geste.
- `tests/unit/stats-io.test.mjs` + `tests/local/stats.test.cjs` : statistiques locales (une mort comptée une fois, totaux, causes, stockage abîmé,
  effacer, rien de personnel ; fenêtre « Mes statistiques » depuis les Réglages, barres, « Garder » / « Effacer », 320 px) ;
  `tests/unit/equilibrage.test.mjs` : l'outil de mesure `tests/outils/equilibrage.mjs` (rapport complet, même graine = mêmes chiffres, tolérance
  de l'ordre des niveaux). L'outil lui-même (plusieurs minutes) n'est **pas** dans `run-all.cjs`.
- `tests/unit/leger.test.mjs` + `tests/online/leger.test.cjs` : mode allégé automatique et dessins allégés des jeux .io (lot 3.3, voir « Mode allégé des jeux .io »).
- `tests/unit/ping.test.mjs`, `tests/unit/nappe.test.mjs`, `tests/unit/effets.test.mjs` : ping (médiane, bornes, niveaux), nappe (dates limites, fête avant nuit, thèmes sombres, contrastes des 25 couleurs sur les 4 variantes), effets cosmétiques et leurs aperçus (lot 3.5 / 3.6, voir « Ping discret », « Nappe de saison et de nuit », « Effets cosmétiques »).
- `tests/unit/titres.test.mjs` : `attribuerTitres` (un titre par personne, seuil, égalités, moins de 2 participants, robots admis, `dureeTxt`) ; les compteurs et `titresFin` sont testés dans `unit/slither`, `unit/conquete` et `unit/diep`, l'affichage des cartes dans `online/slither`, `online/conquete` et `online/diep` (lot 2.4).
- `tests/online/bonmot.test.cjs` : Le Bon Mot en ligne (saisie dans le champ vue en direct, au début / à la fin / n'importe où /
  mélangé, mot refusé −3 s, tampon, BOUM, cœur brisé, temps qui raccourcit, thèmes, chaîne, seul, podium).
- `tests/demo/` : pages de test avec faux joueurs (hors tests automatiques, voir `tests/demo/README.md`).
- `tests/lib/tv-sim.cjs` : **écran télé simulé** (1280 × 720, joueurs avec un personnage comme `mp.cjs`, Farid orange) branché sur la logique de l'hôte (`load(module, export, réglages, n)`,
  `act(joueur, action)`, `txt()`, `fits()` = rien ne dépasse de l'écran). `online/tele-jeux.test.cjs` joue chaque écran télé
  (sauf les 11 premiers) et vérifie l'affichage ; `SHOTS=1` enregistre une capture par étape dans `tests/out/`. Pour un nouvel
  écran télé : l'ajouter à ce test, et ajouter une étape dans `online/tele-secrets.test.cjs` s'il y a un secret (les secrets en
  nombres, comme la cible du Curseur, ne sont pas vus par la comparaison de textes : les vérifier à la main).
- `tests/lib/mock-relay.cjs` : faux serveur relais MQTT + PeerJS bloqué (`broker.stats.payloads` = ce qu'un curieux verrait).
  `relay/lobby-relay.test.cjs` fait une vraie partie par le salon ; `relay/reprise.test.cjs` coupe l'hôte en plein Quiz et reprend
  (en **https://app.test/**, nécessaire pour `crypto.subtle` : `serveRepo` sert les deux). `phone(options)` crée aussi un écran
  télé (`{ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false }`) : `relay/tele.test.cjs` (personnages du salon, télé branchée sur
  un salon Online) et `relay/tvmode.test.cjs` (la télé crée le salon, QR code en `/tv` et plein écran des téléphones, chef, votes, rechargement de la télé, relève du chef).
- `tests/relay/invitation.test.cjs` : entrer par un lien sans prénom (fenêtre du prénom, annuler), salon fini → accueil ou jeu d'où l'on venait.
- `tests/relay/rejoindre-vite.test.cjs` : rejoindre vite (connexions ouvertes dès l'écran Online, demande partie à
  la 4e lettre, « Rejoindre » sans nouvelle connexion ni demande, code corrigé, hôte rechargé entre le code et
  « Rejoindre », connexions de réserve muettes → connexions neuves, écran quitté = tout refermé, TV Mode → « Je suis un
  joueur »). `phone({ nom })` + `broker.muet(nom)` de `mock-relay.cjs` : connexions d'un téléphone qui restent
  ouvertes mais où plus rien ne passe (réseau changé). Le faux relais comprend `unsubscribe`.
  **Test instable (21 décembre 2026)** : il échoue **de temps en temps sans qu'un code ait changé** (une ou deux vérifications sur 21 :
  « David entre après le rechargement de l'hôte », « Emma entre malgré des connexions de réserve muettes », « … l'hôte est prévenu que la
  demande est abandonnée » ; mesuré : 1 échec sur 4 sur un commit sans rapport, 3 sur 4 dans `run-all.cjs relay` sur un autre, seul il passe
  presque toujours). Cause non trouvée (attentes fixes et délais du faux relais, machine chargée). Un échec isolé de ce fichier se relance seul
  (`node relay/rejoindre-vite.test.cjs`) avant de chercher un défaut dans ce qu'on vient de modifier.
- `tests/relay/direct.test.cjs` : **connexion directe réelle** entre les onglets (faux serveur PeerJS
  `makePeerServer` de `mock-relay.cjs`, option `relayWorld({ peer: true, peerDelay })`) : entrée rapide, passage en
  direct, canal rapide, commandes de La course des radeaux hors du relais, joystick progressif, serveur PeerJS lent
  (entrée par le relais puis passage en direct sans coupure) ; La course des radeaux **en ligne sans télé** (salon créé depuis
  la fiche du jeu, Alice hôte, Bob en direct, Chloé sans PeerJS : `phone({ sansPeer: true })`) : course dessinée sur les 3,
  flux ≈ 20/s en direct et ≈ 10/s par le relais (chiffré), liaison « direct » / « relais » vue chez chacun (pastille, menu ⋯), radeau de Bob qui avance quand il pète ; **La conquête à 5 téléphones** (Emma sans PeerJS : 3 joueurs en direct + 1 par le relais) : tous ont la carte entière (> 16 300 octets), aucune erreur « message trop gros », point direct / relais sur le ⋯ de la manette de chacun.
  `unit/frag.test.mjs` : coupe et remise des gros messages (voir « Gros messages en direct »).
- `tests/unit/turn.test.mjs`, `tests/unit/turn-worker.test.mjs`, `tests/relay/turn.test.cjs` : serveur TURN (voir « Serveur TURN »).
- `tests/relay/absence.test.cjs` : l'hôte s'absente 25 s en plein Quiz (page bloquée, connexions au relais coupées par
  `broker.kill(/\/h$/)` du faux relais) : personne déconnecté, minuteur en pause ; joueurs qui perdent leur serveur relais ;
  page de l'hôte rechargée → reprise automatique.
- `tests/relay/relay-real.manual.cjs` : manuel, avec les vrais serveurs relais (Internet, utilise `HTTPS_PROXY` si présent).
- `tests/local/sw.test.cjs` : service worker et mode hors ligne, avec un vrai serveur web sur localhost.
- `tests/unit/images.test.mjs` : une image (et une composition) par jeu.
- `tests/lib/sort.cjs` : glisser-déposer à la souris dans une liste `sortList` (`sortByDrag(page, zone, ordreVoulu)`).
- `tests/lib/salon.cjs` : salon en ligne (un jeu touché s'ouvre en fiche) : `ouvrirFiche(page, nom)`, `fermerFiche(page)`,
  `lancer(page, nom)` (le chef : case → fiche → « Lancer »), `voter(page, nom)` (vote ou retire son vote, puis referme).
- `tests/online/silent.test.cjs` : les 6 jeux en version écrite ; `tests/online/silent-tele.test.cjs` : leurs écrans télé
  (Et si, Mots interdits, Loup-garou : affichage, tout tient dans l'écran, aucun secret) ;
  `tests/local/silent.test.cjs` : bouton rond, réglage, bandeau, jeux cachés de Local, puce « Sans parler » ; `relay/lobby-relay.test.cjs` vérifie aussi le mode
  sans parler dans un vrai salon (le chef l'active, les cases des jeux cachés disparaissent, Undercover passe à l'écrit).
- `tests/` est exclu du service worker (`SKIP` dans `scripts/gen-sw.mjs`).

## Préférences de l'utilisateur
- Répondre **en français**, simplement, sans jargon.
- Appli **claire et lumineuse** : l'utilisateur trouvait l'appli trop sombre. Ombres légères (`--shadow`, cases), voile du bas des cases discret,
  pas de fonds plus foncés.
- Jeux de mots : **tous les mots français acceptés** (prénoms, argot, verlan, mots récents des jeunes, anglicismes courants).
- **Tester avant de publier**, et dire honnêtement ce qui a été testé ou non.
- Ne jamais mettre d'informations personnelles dans le dépôt.

## Mise à jour de ce fichier
Quand tu changes l'architecture, ajoutes un dossier, une règle de publication, un outil de test ou un piège important,
**mets à jour ce CLAUDE.md dans le même commit**.
