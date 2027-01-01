# Tests d'Ambiance

Outils pour vérifier l'appli avant de la publier. Ils ne font pas partie de l'appli : `scripts/gen-sw.mjs`
ignore le dossier `tests/` (il n'est jamais mis en cache par le service worker).

## Installation

- **Node.js 18 ou plus.**
- **Playwright + Chromium.** Dans l'environnement cloud de Claude Code, ils sont déjà installés
  (`require('playwright')` marche partout) : ne pas réinstaller Playwright. Ailleurs :
  `npm install -g playwright && npx playwright install chromium`.
- **mqtt-packet** (pour le faux serveur relais) :

```bash
cd tests && npm install
```

Pas de serveur web à lancer : les tests interceptent les requêtes vers `http://app.test/` et servent
directement les fichiers du dépôt.

## Lancer les tests

```bash
cd tests && node run-all.cjs
```

```bash
cd tests && node run-all.cjs online
```

Un seul fichier : `node online/soiree.test.cjs`. Avec `SHOTS=1`, certains tests enregistrent des
captures d'écran dans `tests/out/` (ignoré par git). Chaque fichier affiche ✓ / ✗ par vérification
et sort avec le code 1 en cas d'échec.

## Contenu

| Fichier | Ce qu'il vérifie |
|---|---|
| `unit/dico.test.mjs` | Dictionnaire du Bon Mot (sans navigateur) : mots courants, accents, prénoms, argot/verlan, tirage de lettres, enchaînement. |
| `unit/plateau-core.test.mjs` | Bataille navale (flottes, tirs, IA), Memory, scores du Yam's. |
| `unit/contenu.test.mjs` | Contenu de tous les autres jeux (cartes, mots, défis… plus de 7 700 éléments) : format, rien de vide, pas de doublon. |
| `unit/race-core.test.mjs` | Jeux de rapidité : contenu (600+ questions de Quiz, 200+ estimations, Vrai ou faux, Émojis, Anagrammes : formats, pas de doublon), pas de question répétée d'une partie à l'autre, mode sans limite. |
| `online/soiree.test.cjs` | Qui a écrit ça ?, Le Curseur, Dans sa tête, Dans l'ordre !, Qui suis-je ?, Chifoumi, à 3 joueurs simulés. Classements faits par de **vrais glisser-déposer**, envoi automatique à la fin du temps, cartes qui glissent à leur place à la correction. |
| `online/plateau.test.cjs` | Bataille navale (le gagnant reste), Memory (cartes 3D : la paire reste retournée, les cartes ratées se recachent), Yam's en ligne. |
| `online/tour.test.cjs` | Paranoïa, Pour ou contre, Deux vérités un mensonge. |
| `online/mots.test.cjs` | Petit bac, Mot mystère, Morpion (traits au feutre, ligne gagnante), 4 en ligne (main, jeton tombé en bas de la colonne chez les autres, jetons qui tombent du plateau à la manche suivante). |
| `online/bonmot.test.cjs` | Le Bon Mot à 3 joueurs simulés : saisie dans le grand cadre vue en direct, au début / à la fin / n'importe où / mélangé, mot refusé (−3 s), tampon, BOUM et cœur brisé, temps qui raccourcit, thèmes, chaîne, seul, podium. |
| `online/telephone.test.cjs` | Téléphone dessiné à 3 : phrases, dessin à la souris avec les outils (annuler / refaire, Ctrl+Z, plume, bombe, néon, formes pleines, remplir, pipette, plein écran, zoom), attente (pastilles, « Plus que… », « Part chez… »), dessin retracé chez celui qui devine, révélation (étapes gardées), réactions chez tous sans renvoyer l'écran, image PNG de la chaîne, envois refusés, les 6 défis, envoi qui glisse jusqu'à la pastille du joueur suivant, idées par thèmes (« Une idée » sans répétition, phrases manquantes du thème, réglages, fenêtre « Quel thème ? »). |
| `online/memoire.test.cjs` | En ligne : 30 parties de suite sans retrouver la même première carte (Je n'ai jamais, Tu préfères, Et si, 3 en 5 s, Débats, Paranoïa, Unisson, Punchlines, Curseur), Chapeau et Qui suis-je sans doublon, mémoire partagée avec la version locale. |
| `online/royal.test.cjs` | Quiz Royal : règles (vies, sauvés, mises des fantômes, points, retard, départs, reprise), téléphones, 320 px, petit PC, télé jusqu'à 16 joueurs. |
| `online/fusee.test.cjs` | La Fusée : règles (sauter, rester, explosion, Lune, dernier à bord, paris, retard, coupure, reprise, secret), téléphones, 320 px, petit PC, télé jusqu'à 16 joueurs en 960 × 540. |
| `online/race.test.cjs` | Quiz en mode ∞ (13 questions sans répétition, « Terminer » réservé à l'hôte), À vue de nez en 5 questions. |
| `online/cartes.test.cjs` | Et si, Cap ou pas cap, Action ou vérité, Le Roi, Plus ou moins, Le Bus. |
| `online/bouteille-roue.test.cjs` | La Bouteille et La roue des gages : règles d'affichage, 320 px, télé, un seul téléphone. |
| `online/wordle-morpion.test.cjs` | Wordle et Morpion & Puissance 4 : la course, la grille, le duel, 320 px, télé, un seul téléphone. |
| `online/quatre.test.cjs` | Wavelength (cadran, aiguille au doigt, volet), Timeline (frise, points gardés jusqu'à la révélation), Chifoumi (choix cachés, mains) et Simon (disque) : à 320 × 568, télé, un seul téléphone |
| `online/bataille-perudo.test.cjs` | Bataille navale et Perudo : bateaux placés au doigt, tirs, épaves, annonces, gobelet, dés comptés, télé, contre le téléphone |
| `online/paroles.test.cjs` | Heads Up!, Ni oui ni non, Herd Mentality et Deux vérités : secrets, éléments gardés, 320 × 568, télé, un seul téléphone |
| `online/tete-bombe.test.cjs` | Patate chaude, 3 en 5 secondes, Dans sa tête et Qui suis-je (aussi sans parler) : secrets, éléments gardés, 320 × 568, télé, un seul téléphone |
| `online/derniers.test.cjs` | Réflexes, Couleurs pièges, Pour ou contre, Chwazi et Boîte à outils : secrets, éléments gardés, 320 × 568, télé, un seul téléphone |
| `online/yams-memory.test.cjs` | Yam's et Memory : tablée, paires qui s'envolent, dés, feuille, télé, un seul téléphone |
| `online/hasard.test.cjs` | La Bouteille, La roue des gages, Qui commence ?, Boîte à outils. |
| `online/oral.test.cjs` | Sur le front, Ni oui ni non, Histoire folle, Le Pendu, La Séquence, Le Chapeau (4 joueurs). |
| `local/jeux-locaux.test.cjs` | Jeux sur un seul téléphone (iPhone simulé) : Quiz (réponse en touchant, mode ∞), Dans l'ordre (glisser), 4 en ligne contre le téléphone, Morpion, Chifoumi (« Chi… Fou… Mi ! »), dés qui roulent, carte qui se retourne, bandeau « en ligne » et bouton « Info » (règles repliées) sur **les 62 jeux**, plus de badge ni de filtre « En ligne », filtre « Nouveaux », Local (50 jeux avec leur image et sa place, prénoms → nombre de joueurs, favoris, récents). |
| `local/local.test.cjs` | Accueil et choix des jeux : feuilles tirées ou touchées, cartes, envies, dé, recherche, nombre de joueurs, favoris, fiche, « Jouer » puis Retour, barre des modes, clavier, petits écrans, animations réduites. |
| `online/silent.test.cjs` | Mode « Sans parler » : les 6 jeux en version écrite (Undercover, Qui suis-je, Et si, Mots interdits, Histoire folle, Loup-garou sans meneur), champ gardé pendant les mises à jour, mot interdit refusé (`usesWord`). |
| `online/silent-tele.test.cjs` | Mode « Sans parler » sur la télé simulée : réponses écrites, indices, phrase de l'histoire, Loup-garou mené par l'appli ; tout tient dans l'écran, aucun secret (mot, réponses pas encore dévoilées, rôles des vivants). |
| `local/silent.test.cjs` | Mode « Sans parler » : bouton rond à côté de ⚙️ (un appui active, un autre coupe), réglage, bandeau de l'accueil, Local (50 → 38 jeux, recherche, puce « Sans parler »). |
| `local/sequence.test.cjs` | La Séquence : un seul « Je suis prêt », puis compte à rebours. |
| `local/sw.test.cjs` | Service worker (feuilles et personnages de l'accueil, police Fredoka et images des jeux hors ligne), avec un **vrai petit serveur web sur localhost** (le service worker exige https ou localhost) : tout est en cache à l'installation, les images des jeux dans un cache à part **non retéléchargé** lors d'une mise à jour, accueil complet **hors ligne**. |
| `unit/images.test.mjs` | Images des jeux : une composition (`scripts/images/scenes.mjs`) et une image `img/jeux/<id>.webp` (WebP transparent 540 × 360) par jeu, silhouettes sources (game-icons.net) et leurs crédits présents, chaque emoji de la table des icônes de l'interface a son dessin, poids total raisonnable ; police Fredoka (titres des 3 cases de l'accueil) et sa licence. |
| `relay/lobby-relay.test.cjs` | 3 téléphones, PeerJS bloqué, **faux relais MQTT** : vrai salon (Créer / Rejoindre le salon, vote d'un joueur vu par l'hôte), lancement de 2 jeux (le 2e par double appui sur le jeu). `DOWN=shiftr` simule la panne du 1er serveur. |
| `relay/reprise.test.cjs` | 3 téléphones par le faux relais en **https** : messages chiffrés (aucun prénom lisible sur le relais), l'hôte sort de l'appli (« On attend Alice… »), puis la ferme en plein Quiz : les joueurs attendent, il rouvre l'appli → « Reprendre » : même code, mêmes scores, même question, minuteur en pause, joueurs revenus seuls. Chloé revient par le bandeau, Bob par un autre navigateur avec le même prénom : pas de doublon. |
| `relay/video-tele.test.cjs` | Télé branchée sur le salon d'un téléphone : le téléphone de l'hôte dessine La course des radeaux, Diep.io, Slither.io et Paper.io et envoie l'image en vidéo (vraie liaison WebRTC entre onglets) ; vidéo coupée = la télé redessine puis la redemande. |
| `relay/images-tele.test.cjs` | Télé qui refuse la vidéo WebRTC : elle passe aux images JPEG une par une dans la liaison du salon, s'en souvient après un rechargement ; télé qui ne sait recevoir ni l'une ni l'autre et qui rame : essais automatiques, raisons dans le diagnostic. |
| `relay/tele.test.cjs` | Écran télé de bout en bout (3 téléphones + télé 1280 × 720, relais en https) : la télé n'est pas un joueur, Quiz (même question, qui a répondu, bonne réponse), Punchlines (rien de lisible pendant l'écriture, réponses au vote, auteurs à la fin), Je dessine (dessin reçu, mot caché), L'Imposteur (écran commun, aucun mot secret). |
| `relay/salon.test.cjs` | Le salon en ligne = une pièce où se promènent les personnages (4 téléphones, dont un en animations réduites, + une télé, faux relais) : décor et horloge à la vraie heure, mêmes endroits partout au même moment, promenade, toucher le sol (le personnage y va chez tous et y reste), toucher un personnage (un seul saut partout), animations réduites, retirer un joueur par le menu ⋯ du chef. |
| `relay/tvmode.test.cjs` | TV Mode (télé 1280 × 720 + 3 téléphones, relais en https) : la télé crée le salon depuis l'accueil, les téléphones rejoignent par le lien du QR code, le premier est le chef 👑, les autres votent (badges chez le chef, barres à la télé, vote retiré), le chef lance par double appui, seul le chef a les boutons de l'hôte, la télé est rechargée en plein Quiz et reprend, le chef part et le suivant prend la relève, la télé ferme le salon. |
| `online/tele-jeux.test.cjs` | Les écrans télé ajoutés depuis novembre 2026 (votes, cartes, bouteille, roue, plateaux, Pendu, Petit bac, équipes, Téléphone dessiné…), sur une **télé simulée 1280 × 720** (`lib/tv-sim.cjs`) : quelques coups par jeu, ce qu'affiche la télé, rien ne dépasse de l'écran, le mot reste caché (Mots interdits, Sur le front), aucune erreur. `SHOTS=1` : captures dans `tests/out/tv-*.png`. |
| `online/reactions.test.cjs` | Personnages pendant les parties, sur la **télé simulée** : « à qui le tour » avec le personnage du joueur (le même tant que c'est son tour, puis celui du suivant), têtes du classement qui sautent de joie (points), font la tête (erreur, `oups` de `kit.js`), dorment (déconnecté) et restent immobiles au repos ; Quiz : rien ne se voit avant la révélation ; Bon Mot : BOUM. |
| `online/tele-secrets.test.cjs` | Pour les 61 jeux (et plusieurs étapes des 55 écrans spéciaux) : la télé ne reçoit aucun texte visible seulement par certains joueurs ; les jeux sans écran spécial n'envoient que « partie finie ou non ». |
| `online/reprise-jeux.test.cjs` | Chacun des 61 jeux en ligne est enregistré puis rechargé comme chez l'hôte : chaque joueur voit la même chose ; le Quiz repris enchaîne les questions. |
| `unit/sauvegarde.test.mjs` | `js/online/save.js` : Set/Map conservés, fonctions refusées, minuteurs décalés, texte du bandeau « Reprendre ». |
| `unit/balade.test.mjs` | Balade du salon (`js/balade.js`, sans navigateur) : toujours dans la pièce, même endroit pour le même joueur au même moment, promenade sans saut avec des arrêts, « va là » (départ là où il est, arrivée, reste 14 s, repart), ordres abîmés. |
| `unit/perso.test.mjs` | Personnage des joueurs (sans navigateur) : réglages nettoyés (couleur parmi 25, pièces en listes : plusieurs par catégorie, au plus 8, une seule paire d'yeux ; ancien format en texte ; couleurs des pièces par pièce), `clePerso`, liste des pièces (`js/perso-choix.js`, ids uniques) et images des 72 pièces (`js/perso-pieces.js` : WebP, boîte et place, pièces à la couleur du joueur ou à couleur libre, couches des habits, caleçon assez bas ; cache-œil posé par-dessus les yeux), `recolorer` (rouge → bleu, jean → brun, noir, blanc et or gardés). |
| `local/perso.test.cjs` | Écran « Ton personnage » (iPhone simulé) : bouton de l'accueil, saut, regard, prénom, 25 couleurs, 8 onglets, plusieurs pièces à la fois (bulle du nombre, deux chapeaux, deux colliers, t-shirt + veste + caleçon dans le bon ordre, une seule paire d'yeux + cache-œil), « Couleur » des pièces (pastille de chaque pièce, « D'origine »), vignettes cadrées, cigarette, « Au hasard », valeurs abîmées, 320 px, animations réduites. |
| `unit/accueil.test.mjs` | `js/finder.js` : nombre de joueurs de chaque jeu, filtre « On est combien ? », recherche (accents, « dés »), tirage au hasard. |
| `unit/stats-io.test.mjs` | Statistiques locales (`js/stats-io.js`, sans navigateur, faux `localStorage`) : une mort comptée une fois (même clé = rien de plus), totaux, causes inconnues = `autre`, valeurs abîmées = zéro, valeurs bornées, effacer un jeu / tout, rien de personnel dans ce qui est écrit. |
| `local/stats.test.cjs` | Fenêtre « Mes statistiques » (iPhone simulé) : ligne dans les Réglages, un bloc par jeu, « Pas encore de partie », chiffres et barres des causes, « Garder » / « Effacer » (confirmé), 320 px sans défilement de côté, aucune erreur JavaScript. `SHOTS=1` : captures dans `tests/out/`. |
| `unit/equilibrage.test.mjs` | Outil de mesure `tests/outils/equilibrage.mjs` (sans navigateur, ≈ 7 s) : rapport complet pour les trois jeux, même graine = mêmes chiffres, duel de niveaux, tolérance de `ordreNiveaux`, cibles lisibles. |
| `relay/absence.test.cjs` | L'hôte quitte l'appli 25 s en plein Quiz (page qui dort + connexions au relais coupées, `broker.kill`) : « On attend Alice… », puis retour sans aucun « s'est déconnecté », 3 joueurs toujours là, même question, minuteur en pause ; les joueurs perdent leur serveur relais et reviennent seuls ; page de l'hôte rechargée → la partie reprend sans « Reprendre ». |
| `relay/pause-retirer.test.cjs` | Changer de page ou fermer l'appli n'affiche rien chez les autres ; le chef retire un joueur en pleine partie, il ne revient pas tout seul |
| `relay/endurance.test.cjs` | 4 téléphones, 100 s de pannes au hasard (`SEED=n`) : un seul hôte, tout le monde dans la partie, aucun message de départ |
| `online/retirer.test.cjs` | Retirer un joueur en pleine partie dans chaque jeu (page `#/bots`), téléphone et télé |
| `relay/releve-quitter.test.cjs` | Relève de l'hôte : autre onglet pendant Paper.io (il passe la main), bouton « Quitter ». |
| `relay/releve.test.cjs` | Relève de l'hôte : appli quittée, fermée, réseau perdu ; un autre joueur fait tourner la même partie, l'ancien hôte revient comme joueur, jamais deux hôtes ; un joueur sans réseau ne prend pas la place. |
| `relay/coupures.test.cjs` | Coupures réparées sans rien afficher : page d'un joueur qui dort 20 s (garde sa connexion), serveur relais coupé (le vote touché pendant la coupure arrive), liaison muette par le relais puis en direct (liaison de secours), vraie panne (`broker.panne`) : bandeau, puis retour. |
| `relay/relay-real.manual.cjs` | **Manuel**, avec Internet : les vrais serveurs relais publics. Pas lancé par `run-all`. |
| `local/radeau3d`, `local/radeau-tv`, `local/radeau-manettes`, `relay/manettes-relais` | Radeau 3D (en construction) : **pas lancés par `run-all`** (`HORS_SUITE`), à lancer seuls si on travaille dessus. |

## Relire tous les jeux à l'œil (`outils/relire.cjs`, pas lancé par `run-all`)
`node tests/outils/relire.cjs joueur|tele uno,pendu [bots]` : joue chaque jeu avec des bots et garde une capture par étape dans `tests/out/relire/` (≈ 40 s par jeu).

## Outil de mesure de l'équilibre (`outils/`, pas lancé par `run-all`)
`node tests/outils/equilibrage.mjs [slither|conquete|diep|tout] [--duree 420] [--graines 3] [--bots N] [--niveaux] [--mode ffa] [--json]` :
fait jouer le moteur de **robots seuls**, sans navigateur, et écrit un rapport (morts par robot et par minute, vie médiane,
taille / part / niveau, causes de mort, domination du 1er, titres de fin, duel de niveaux) avec ✓ / ⚠ d'après `CIBLES`
(provisoires). Résultats et décisions : `docs/equilibrage/RAPPORT.md`. À relancer après tout réglage des jeux .io.

## Outils réutilisables (`lib/`)

- `pw-helper.cjs` : `open(hash)` ouvre l'appli dans un iPhone simulé → `{ browser, page, errors }` ;
  `serveRepo(context)`, `collectErrors(page)`, `shot(page, nom)`.
- `mp.cjs` : **simulateur multijoueur**. `mp('/js/online/soiree.js', 'curseurOnline', réglages, n)` affiche
  n joueurs (A = hôte, B, C…) côte à côte, branchés directement sur `init / action / tick / view / mount`
  du module, sans réseau. `t.at('B')` = zone du joueur B, `t.txt('A')` = son texte,
  `t.get(() => window.__h.s)` = état de l'hôte, `t.state().log` = erreurs levées par le module.
  Vrai `api` (`window.__h.api`) : `sendTo(pid, msg)` → `onMessage` de ce joueur, `relay(op, sauf)` → `onDraw` des autres.
- `tv-sim.cjs` : **écran télé simulé** (1280 × 720) branché sur la logique de l'hôte, sans réseau :
  `const t = await tvSim(); await t.load('/js/online/vote.js', 'voteTP', réglages, n)`, puis `t.act('B', action)`,
  `t.txt()` (texte de la télé), `t.fits()` (rien ne dépasse), `t.shot(nom)` (capture si `SHOTS=1`) ;
  `relay` arrive à la télé si le module a `tvRelay` (réactions du Téléphone dessiné).
- `mock-relay.cjs` : faux serveur MQTT 3.1.1 (via `routeWebSocket`) qui intercepte toutes les adresses de
  `CONFIG.relayBrokers` + blocage de PeerJS. `relayWorld()` → `{ browser, phone(), broker, errors }` ;
  `broker.kill(/\/h$/)` coupe les connexions abonnées à un sujet (ici celles de l'hôte).
- `check.cjs` : `check(condition, message, détail)`, `wait(ms)`, `run(async () => …)`.
- `sort.cjs` : listes à classer en glissant (`js/sortable.js`) : `sortByDrag(page, zone, ordreVoulu)`, `dragTo(page, zone, de, vers)`,
  `shownOrder(zone)`, avec de vrais glisser-déposer à la souris.

Pour tester un nouveau jeu en ligne, copier un bloc de `online/soiree.test.cjs` et l'adapter.
