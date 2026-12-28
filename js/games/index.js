// Catalogue des jeux. Chaque module est chargé à la demande.

export const FILTERS = [
  { id: 'all', label: '✨ Tous' },
  { id: 'fav', label: '⭐ Favoris' },
  { id: 'cartes', label: '🃏 Questions' },
  { id: 'equipes', label: '👥 Équipes' },
  { id: 'rapide', label: '⚡ Rapides' },
  { id: 'bluff', label: '🕵️ Bluff' },
  { id: 'hot', label: '🌶️ Épicé' },
  { id: 'outils', label: '🧰 Outils' },
];

export const GAMES = [
  {
    id: 'uno', name: 'UNO', emoji: '🃏', colors: ['#d72600', '#f6b818'],
    desc: 'Les vraies cartes UNO ! Débarrasse-toi de ta main avant les autres et n\'oublie pas de crier UNO !',
    tags: ['cartes', 'rapide'], players: '1-10',
    rules: [
      '<b>En ligne et TV Mode :</b> chacun reçoit 7 cartes secrètes sur son téléphone. En TV Mode, la table, les cartes posées et le nombre de cartes de chacun s\'affichent en grand sur la télé sans jamais révéler les mains !',
      '<b>En Local :</b> joue seul contre 1 à 3 robots intelligents, ou passe-toi le téléphone entre amis (un écran cache les cartes entre chaque tour).',
      '<b>Règles officielles :</b> pose une carte de la <b>même couleur</b> ou de la <b>même valeur</b> (chiffre ou symbole) que celle au sommet de la défausse, ou joue un <b>Joker</b> / <b>+4</b> pour choisir la couleur.',
      '<b>Cartes spéciales :</b> <b>Passer</b> fait sauter le tour suivant, <b>Inversion</b> change le sens de jeu (à 2 joueurs, tu rejoues tout de suite !), <b>+2</b> et <b>+4</b> font piocher. Si le <b>cumul</b> est activé, réponds par un +2/+4 pour faire grossir la pile !',
      '<b>Enchaîner même chiffre (option) :</b> si tu actives l\'option dans les réglages, sélectionne plusieurs cartes du <b>même chiffre</b> pour les poser d\'un seul coup (la dernière posée choisit la couleur).',
      '<b>UNO & Contre-UNO :</b> quand il ne te reste plus que 2 cartes (ou juste avant un enchaînement qui te laisse 1 carte), appuie sur <b>UNO !</b>. Si tu oublies, un adversaire peut crier <b>Contre-UNO !</b> pour te faire piocher 2 cartes.',
      '<b>Points :</b> en partie en 100, 200 ou 500 points, le gagnant d\'une manche marque la valeur des cartes restantes chez les autres (chiffres = valeur, spéciales = 20 pts, Joker/+4 = 50 pts).',
    ],
    load: () => import('./uno.js'),
  },
  {
    id: 'dessin', name: 'Pictionary', emoji: '🎨', colors: ['#ff6b6b', '#f7a531'],
    desc: 'Un joueur dessine, les autres devinent. En ligne ou sur un seul écran.',
    tags: ['equipes'], players: '2-16',
    rules: [
      '<b>En ligne :</b> chacun rejoint la partie sur son téléphone. À tour de rôle, un joueur choisit un mot parmi 3 et le dessine. Les autres tapent leurs propositions : plus tu trouves vite, plus tu gagnes de points. Le dessinateur gagne des points pour chaque joueur qui trouve.',
      'Des lettres se dévoilent au fil du temps pour aider. Le joueur avec le plus de points à la fin des manches gagne.',
      '<b>Sur un seul écran :</b> le dessinateur découvre le mot en secret puis dessine sur le téléphone pendant que les autres crient leurs réponses. Touche le nom de celui qui a trouvé pour lui donner un point.',
    ],
    load: () => import('./dessin.js'),
  },
  {
    id: 'imposteur', name: 'Undercover', emoji: '🕵️', colors: ['#3a3f8f', '#9b3fd6'],
    desc: 'Tout le monde a le même mot… sauf un. Démasquez-le !',
    tags: ['bluff'], players: '3-16',
    rules: [
      'Chaque joueur reçoit un mot secret. Tous ont le même… sauf l\'imposteur, qui a un mot proche (ou aucun mot en mode « Sans mot »). <b>L\'imposteur ne sait pas qu\'il est l\'imposteur !</b>',
      'Chacun à son tour dit <b>un seul mot</b> en rapport avec son mot secret, sans être trop évident pour ne pas aider l\'imposteur. On peut faire plusieurs tours.',
      'Ensuite, tout le monde vote pour éliminer celui qu\'il soupçonne. Si l\'imposteur est démasqué, les autres gagnent. Sinon, c\'est lui qui gagne !',
      '<b>🔕 Sans parler (en ligne) :</b> chacun à son tour écrit son mot, que tout le monde voit (impossible d\'écrire son mot secret). Après 1 à 3 tours, on vote.',
    ],
    load: () => import('./imposteur.js'),
  },
  {
    id: 'foule', name: 'Dans la foule', emoji: '👥', colors: ['#5b6cff', '#22c1c3'],
    desc: 'Sur la télé, une foule de bonshommes tous pareils. Pilote le tien en secret avec ton téléphone… et pousse les autres !',
    tags: ['rapide', 'bluff'], players: '2-12',
    rules: [
      '<b>Se joue en TV Mode :</b> la télé (ou un ordinateur) affiche une place pleine de bonshommes qui se promènent. Chaque téléphone devient une manette : un joystick pour marcher et un bouton « Pousser ».',
      'Chaque joueur pilote <b>un</b> des bonshommes, mais personne ne sait lequel ! Au départ, bouge un peu pour te retrouver… sans te faire repérer. Les autres sont des passants pilotés par l\'ordinateur.',
      'Ton téléphone t\'indique <b>tes 4 fontaines, dans l\'ordre</b>. Le premier qui les touche toutes gagne la manche (+3). Marche comme les passants : ils flânent, s\'arrêtent, vont eux aussi toucher les fontaines.',
      '<b>Pousse</b> un bonhomme pour le faire tomber. Si c\'est un joueur, il est éliminé de la manche (+1 pour toi) ; le dernier debout gagne la manche (+2). Mais attention : <b>les passants ne poussent jamais</b>. Pousser te démasque… et pousser un passant aussi !',
      'À la fin de chaque manche, la télé révèle qui était qui. Le bonhomme change de couleur à chaque manche (tout le monde a la même).',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    tvOnly: true, // se joue uniquement en TV Mode (la télé fait tourner la partie)
    load: () => import('./enligne.js').then((m) => m.launcher('foule', { tv: true })),
  },
  {
    id: 'radeaux', name: 'La course des radeaux', emoji: '🛶', colors: ['#2aa7e8', '#83d9cd'],
    desc: 'En équipe sur un radeau : glissez autour du bord, pétez pour avancer, évitez les piques et arrivez les premiers !',
    tags: ['equipes', 'rapide'], players: '1-16',
    rules: [
      '<b>En ligne :</b> chacun sur son téléphone, couché comme une manette : ton radeau est dessiné en grand au milieu, le joystick à gauche, « Péter » à droite. Le téléphone du chef fait tourner la course.',
      '<b>En TV Mode :</b> la télé montre la course vue de dessus, une colonne par radeau, et chaque téléphone devient une manette.',
      'Avant la course, <b>le chef forme les équipes</b> : combien de radeaux (1 à 4), qui va sur quel radeau (jusqu\'à 4 joueurs par radeau), ou « Mélanger au hasard ». Seul, on fait un radeau tout seul.',
      'Le chef choisit aussi <b>le parcours</b>, parmi 16 : de La plage (facile, 1 minute) au Grand n\'importe quoi (très difficile, le plus long), en passant par La baignoire, La ferme en folie, Le flipper géant, Le manoir hanté ou L\'espace. Ou « Au hasard ».',
      'Chaque joueur est un hippo sur le bord du radeau. Glisse à gauche ou à droite pour faire le tour du bord, et <b>maintiens « Péter »</b> : le pet pousse le radeau vers l\'autre côté. Pour avancer, mets-toi à l\'arrière !',
      'Tes fesses rougissent pendant que tu pètes : <b>toutes rouges, tu es bloqué</b> le temps qu\'elles reprennent leur couleur. À plusieurs, relayez-vous et poussez ensemble.',
      'Sur le parcours : bouées et rouleaux à piques, croix qui tourne, plaques à clous, rondin qui va et vient, demi-anneau, portes de barrières, toboggans au courant fort. <b>Une pique touchée, et le radeau éclate</b> : il revient au dernier point de passage.',
      'Sans piques, rien ne fait éclater, mais tout te bouscule : rebondisseurs, vaches et canards qui traversent, tourniquets, tourbillons, geysers, ventilateurs. Le tapis jaune accélère, le tremplin fait voler, le portail bleu fait avancer, <b>le portail orange fait reculer</b>.',
      'Le premier radeau qui passe la ligne d\'arrivée gagne. Les autres ont encore 45 secondes pour finir, puis podium des équipes (3, 2 et 1 points à chaque joueur des 3 premières).',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local » (en ligne sans télé, ou en TV Mode)
    load: () => import('./enligne.js').then((m) => m.launcher('radeaux', { tv: 'aussi' })),
  },
  {
    id: 'diep', name: 'Diep.io', emoji: '🎯', colors: ['#00b2e1', '#768dfc'],
    desc: 'Fais évoluer ton char parmi 49 classes, affronte des bots au comportement humain et domine les 10 modes de Diep.io !',
    tags: ['rapide', 'equipes'], players: '1-16',
    rules: [
      '<b>En solo (Local) :</b> affronte les bots dans les 10 modes de Diep.io et bats ton record personnel !',
      '<b>En ligne :</b> chacun sur son écran (PC : ZQSD/WASD + souris, clic gauche tir, clic droit Repel/Zoom, E Auto-Fire, C Auto-Spin, 1-8 stats ; téléphone paysage : double-stick + boutons rapides).',
      '<b>En TV Mode :</b> écran partagé jusqu\'à 4 joueurs (puis vue entière à 5+) pour garder le zoom Sniper/Predator et l\'invisibilité, avec les téléphones en manettes double-stick.',
      '<b>49 classes complètes :</b> évolue aux niveaux 15, 30 et 45 sur toutes les branches (Twin, Sniper, Machine Gun, Flank Guard, Smasher — Overlord, Penta Shot, Booster, Annihilator, Factory, Necromancer, Stalker, Predator, Glider…) + classes spéciales en Sandbox.',
      '<b>10 modes :</b> FFA, 2 Teams, 4 Teams, Domination (touche H pour piloter un Dominator allié), Tag, Maze, Survival, Sandbox (K niveau, \\ classe, ; God Mode, O reset), Mothership et Breakout.',
      '<b>Arène vivante :</b> grandes cartes (10 000 × 10 000), Pentagon Nest (Alpha Pentagons & Crashers roses), Polygones verts rares, Arena Closers de fin de partie, formules exactes Diep.io, et des bots qui réagissent au langage du canon (faire « non », tourner sur soi-même pour faire équipe… ou trahir !).',
      '<b>Sur ordinateur :</b> Échap ouvre le menu de la partie, F passe en plein écran, M coupe ou remet les sons (M tenue + un chiffre met l\'amélioration en file d\'attente, sans toucher au son).',
    ],
    load: () => import('./diep.js'),
  },
  {
    id: 'slither', name: 'Slither.io', emoji: '🍟', colors: ['#ef4647', '#ff9f1c'],
    desc: 'Avec ton personnage saucisse, mange tout sur l\'énorme nappe de pique-nique pour devenir la plus longue saucisse !',
    tags: ['rapide'], players: '1-16',
    rules: [
      '<b>En solo (Local) :</b> affronte les bots sur l\'énorme nappe de pique-nique avec ton personnage saucisse personnalisé, et bats ton record !',
      '<b>En ligne :</b> chacun sur son téléphone couché en paysage (joystick 360° à gauche, Boost à droite ; sur ordinateur : souris + clic ou flèches + Espace).',
      '<b>En TV Mode :</b> la télé affiche toute la nappe en grand, les téléphones servent de manettes.',
      'Mange les gouttes de sauces, mini-frites, tomates, fromage, olives et les <b>gourmandises dorées fuyardes</b> (à chasser en boost !). <b>Maintiens Boost</b> pour foncer : les petites saucisses boostent plus vite et braquent plus serré, alors que les grosses consomment plus et sèment de plus grosses miettes.',
      'La nappe n\'a <b>aucun bord mortel</b> : traverse un bord pour ressortir de l\'autre côté ! Passer sur ton propre corps est sans danger.',
      '<b>Sur ordinateur :</b> Échap ouvre le menu de la partie, F passe en plein écran, M coupe ou remet les sons. La sensibilité de la souris (douce, normale ou vive) se règle dans les Options ou dans les Réglages de l\'appli.',
      '<b>Fais foncer les autres dans ton corps</b> (ou encercle les plus petites !) pour les faire exploser en un festin temporaire. En tête-à-tête, celui qui <b>booste</b> l\'emporte sur une saucisse sans boost ; à boost égal, la <b>grosse saucisse élimine la petite</b>.',
      'Mode <b>sans limite</b> par défaut (15 bots de tailles variées sur la nappe ; touche le drapeau pour terminer et voir le podium). Objectif de taille, chrono et nombre de bots réglables.',
    ],
    load: () => import('./slither.js'),
  },
  {
    id: 'conquete', name: 'Paper.io', emoji: '🗺️', colors: ['#7b5cff', '#2fc4a4'],
    desc: 'Avec ton personnage, prends le plus de terrain : sors de ta zone, fais une boucle et rentre chez toi… sans te faire couper !',
    tags: ['rapide'], players: '1-16',
    rules: [
      '<b>En solo (Local) :</b> affronte des robots (de 0 à 6, trois niveaux) sur ta carte, avec ton personnage. Même joystick qu\'en ligne ; sur ordinateur, flèches ou ZQSD.',
      '<b>En ligne :</b> chacun sur son téléphone, qui montre la carte autour de son personnage. Un joystick sur tout l\'écran : pose le pouce n\'importe où et glisse-le pour avancer. Le téléphone du chef fait tourner la partie.',
      '<b>En TV Mode :</b> la télé montre toute la carte, chaque téléphone devient une manette.',
      'La carte est faite de petits hexagones. Chacun commence sur une petite zone à sa couleur. Quand tu sors de ta zone, les cases où tu marches se colorent légèrement : c\'est ta <b>traînée</b>.',
      'Reviens dans ta zone : la boucle se ferme, et <b>tout ce qu\'elle entoure devient à toi</b>, même le terrain des autres.',
      '<b>Si un autre marche sur ta traînée, tu perds</b> : ton terrain disparaît et tu repars 3 secondes plus tard d\'une petite zone neuve. Repasser sur ta propre traînée ne fait rien. Corps contre corps, on se pousse.',
      'Le premier à <b>40 % de la carte</b> gagne (réglable). Le chef peut aussi mettre une limite de temps (le plus grand terrain gagne) et ajouter des <b>bots</b>. Podium : 3, 2 et 1 points aux trois premiers.',
      '<b>Sur ordinateur :</b> flèches ou ZQSD pour avancer ; Échap ouvre le menu de la partie, F passe en plein écran, M coupe ou remet les sons.',
    ],
    load: () => import('./conquete.js'),
  },
  {
    id: 'course', name: 'La Grande Course', emoji: '🏃', colors: ['#ff7a45', '#ffb020'],
    desc: 'Sur la télé, chacun son couloir : tape le plus vite possible sur ton téléphone pour faire courir ton bonhomme !',
    tags: ['rapide'], players: '2-16',
    rules: [
      '<b>Se joue en TV Mode :</b> la télé montre une piste avec un couloir par joueur et les bonshommes mous de Dans la foule (une couleur chacun).',
      'Au « Partez ! », <b>tape le plus vite possible</b> sur le gros bouton de ton téléphone : chaque tape fait courir ton bonhomme un peu plus vite. Arrête de taper, il ralentit.',
      '<b>Faux départ :</b> taper avant « Partez ! » fait glisser ton bonhomme, qui repart en retard.',
      'Les 3 premiers de chaque manche gagnent 3, 2 et 1 points. Après le premier arrivé, les autres ont encore 10 secondes. 3 manches (réglable), puis podium.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    tvOnly: true, // se joue uniquement en TV Mode (la télé fait tourner la partie)
    load: () => import('./enligne.js').then((m) => m.launcher('course', { tv: true })),
  },
  {
    id: 'curseur', name: 'Wavelength', emoji: '🎚️', colors: ['#ff6a00', '#ee0979'],
    desc: 'Froid ↔ Chaud : un indice, et tout le monde tourne l\'aiguille au bon endroit.',
    tags: ['equipes'], players: '2-16',
    rules: [
      'Un cadran va d\'un mot à son contraire (Froid ↔ Chaud, Nul ↔ Génial…). Un joueur voit en secret où est la cible et donne un indice (« soupe », « Brad Pitt »…).',
      'Les autres tournent l\'aiguille là où ils pensent que se trouve la cible, puis le volet s\'ouvre. Plus on est proche, plus on marque (jusqu\'à 4 points). En ligne, chacun a sa propre aiguille.',
    ],
    load: () => import('./soiree.js').then((m) => m.curseur),
  },
  {
    id: 'danssatete', name: 'Dans sa tête', emoji: '🧠', colors: ['#c94b4b', '#4b134f'],
    desc: 'Les meilleures pizzas, les pires corvées… Devine le classement d\'un ami.',
    tags: [], players: '3-16',
    rules: [
      'Un thème et 5 éléments s\'affichent (« Les pires corvées »). Le joueur désigné les classe selon SES goûts, en secret.',
      'Les autres essaient de deviner son classement : +1 par élément à la bonne place. Le joueur désigné gagne 1 point par ami qui en a trouvé au moins 3.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    load: () => import('./enligne.js').then((m) => m.launcher('danssatete')),
  },
  {
    id: 'ordre', name: 'Timeline', emoji: '📅', colors: ['#2193b0', '#6dd5ed'],
    desc: 'Pyramides, iPhone, Titanic… Remets 4 événements dans l\'ordre chronologique.',
    tags: ['rapide'], players: '1-16',
    rules: [
      'Quatre événements s\'affichent (« Naufrage du Titanic », « Sortie du premier iPhone »…). Classe-les du plus ancien au plus récent.',
      'En ligne : +1 par événement bien placé, +2 si tout est juste, et +1 pour le plus rapide sans faute. Sur un seul téléphone, le groupe classe ensemble puis on vérifie les dates.',
    ],
    load: () => import('./soiree.js').then((m) => m.ordre),
  },
  {
    id: 'quisuisje', name: 'Qui suis-je ?', emoji: '🎭', colors: ['#f7971e', '#ffd200'],
    desc: 'Tout le monde voit ton personnage sur son téléphone… sauf toi !',
    tags: ['rapide'], players: '3-16',
    rules: [
      'Chaque joueur reçoit une identité secrète (célébrité, personnage, animal…) que tous les autres voient sur leur téléphone, mais pas lui !',
      'À tour de rôle, pose une question fermée à voix haute (« Suis-je une femme ? »), les autres répondent oui ou non. Quand tu crois savoir, tape ta réponse : les premiers à trouver marquent le plus.',
      '<b>🔕 Sans parler (en ligne) :</b> tu écris ta question, les autres touchent Oui, Non ou Je ne sais pas. Majorité de oui : tu continues, sinon c\'est au suivant. Tes questions passées restent affichées.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    load: () => import('./enligne.js').then((m) => m.launcher('quisuisje')),
  },
  {
    id: 'chifoumi', name: 'Chifoumi', emoji: '✂️', colors: ['#56ab2f', '#a8e063'],
    desc: 'Pierre, feuille, ciseaux… chacun contre tous, en même temps !',
    tags: ['rapide'], players: '1-16',
    rules: [
      'En ligne : à chaque manche, tout le monde choisit en secret pierre, feuille ou ciseaux. Tu marques 1 point par joueur que tu bats. Pas de choix à temps ? Le hasard choisit pour toi !',
      'Seul : affronte le téléphone, premier à 3 points.',
    ],
    load: () => import('./soiree.js').then((m) => m.chifoumi),
  },
  {
    id: 'bataille', name: 'Bataille navale', emoji: '🚢', colors: ['#0d4d8c', '#2ec5ff'],
    desc: 'Coule la flotte adverse ! En ligne, le gagnant reste et affronte le suivant.',
    tags: [], players: '1-16',
    rules: [
      'Chacun a 5 bateaux sur une grille de 8 × 8 (glisse-les pour les placer, touche-les pour les tourner, ou mélange tout). À ton tour, tire sur une case de l\'adversaire : à l\'eau, touché ou coulé ! Touché = tu rejoues.',
      'Le premier qui coule toute la flotte adverse gagne. En ligne, les autres attendent leur tour et regardent la bataille. Seul, affronte le téléphone.',
    ],
    load: () => import('./plateau.js').then((m) => m.bataille),
  },
  {
    id: 'memory', name: 'Memory', emoji: '🧩', colors: ['#fc466b', '#3f5efb'],
    desc: 'Retourne les cartes deux par deux et trouve les paires.',
    tags: [], players: '1-16',
    rules: ['Les cartes sont face cachée. À ton tour, retournes-en deux : si c\'est une paire, tu marques un point et tu rejoues. Sinon, elles se retournent et c\'est au suivant. Le plus de paires gagne !'],
    load: () => import('./plateau.js').then((m) => m.memory),
  },
  {
    id: 'yams', name: 'Yam\'s', emoji: '🎲', colors: ['#7a1f3d', '#c79a2a'],
    desc: '5 dés, 3 lancers, 13 combinaisons : brelan, full, suites, Yam\'s !',
    tags: [], players: '1-16',
    rules: [
      'À ton tour, lance les 5 dés jusqu\'à 3 fois en gardant ceux que tu veux, puis inscris ton score dans une case encore libre (même 0 si rien ne va).',
      'Haut de la feuille : total des 1, des 2… des 6 (bonus de 35 si tu atteins 63). Bas : brelan, carré, full (25), petite suite (30), grande suite (40), Yam\'s (50) et chance. Le plus gros total gagne.',
    ],
    load: () => import('./plateau.js').then((m) => m.yams),
  },
  {
    id: 'quiz', name: 'Le Quiz', emoji: '🧠', colors: ['#5f2c82', '#49a09d'],
    desc: 'Plus de 1 800 questions dans 9 thèmes : choisis ton thème ou mélange tout ! Sans répétition d\'une partie à l\'autre.',
    tags: ['rapide'], players: '2-16', rules: [
      '<b>En ligne :</b> la question s\'affiche sur tous les téléphones avec 4 réponses. Plus tu réponds vite (et juste), plus tu gagnes de points. Au lancement, le chef choisit le thème (culture G, géo, histoire, sciences, cinéma & séries, musique, sport, gastronomie, insolite : environ 200 questions chacun) ou « Tout mélanger ».',
      '<b>Sur un seul téléphone :</b> chacun son tour, le joueur désigné touche directement sa réponse. La bonne réponse s\'affiche en vert (en rouge si c\'est raté) et le point est compté automatiquement.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.quiz),
  },
  {
    id: 'royal', name: 'Quiz Royal', emoji: '👑', colors: ['#5e35d6', '#e0407f'],
    desc: 'Le quiz à élimination : une erreur et tu tombes. Le dernier debout gagne… et les fantômes misent sur lui !',
    tags: ['rapide'], players: '2-16', rules: [
      'Tout le monde répond à la même question sur son téléphone. Une mauvaise réponse, ou pas de réponse : tu <b>tombes</b> et tu deviens un fantôme. Si personne ne trouve, tout le monde est sauvé !',
      '<b>Les fantômes misent :</b> choisis un survivant. S\'il gagne la manche, tu marques de 1 à 4 points : plus tu mises tôt, plus ça rapporte. S\'il tombe, tu peux miser sur un autre.',
      '<b>Points :</b> 1 par bonne réponse, 5 pour le dernier debout (3 chacun si plusieurs joueurs résistent à 15 questions). À la manche suivante, tout le monde revient en jeu.',
      '<b>Au choix :</b> 1, 3 ou 5 manches, 1 à 3 vies, le temps par question et le thème (les mêmes que Le Quiz, ou « Tout mélanger »).',
      'La vitesse ne compte pas : une connexion lente ne fait perdre aucun point.',
      '<b>Sur une télé</b> (TV Mode) : la question en grand, et tous les joueurs, debout ou fantômes.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local » (en ligne sans télé, ou en TV Mode)
    load: () => import('./enligne.js').then((m) => m.launcher('royal', { tv: 'aussi' })),
  },
  {
    id: 'fusee', name: 'La Fusée', emoji: '🚀', colors: ['#2b5bd7', '#7b3fe4'],
    desc: 'Elle monte, les points aussi… Saute avant qu\'elle explose, mais pas trop tôt !',
    tags: ['rapide'], players: '2-16', rules: [
      'Tout le monde est à bord. À chaque étage, choisis en secret : <b>Sauter</b> pour garder les points de l\'étage, ou <b>Rester</b> pour viser plus haut.',
      'Mais la fusée peut <b>exploser</b> à chaque montée, et de plus en plus facilement. Ceux qui sont encore à bord n\'ont rien pour ce vol !',
      '<b>Points :</b> 1, 2, 3, 5, 7, 10, 14, puis 20 sur la Lune. Le dernier à bord gagne 3 points de plus s\'il s\'en sort.',
      '<b>Déjà sauté ?</b> Parie sur l\'étage où elle explosera : de 1 à 4 points, plus tu paries tôt, plus ça rapporte.',
      '<b>Au choix :</b> 3, 5 ou 8 vols, et le temps pour choisir.',
      'La vitesse ne compte pas : une connexion lente ne fait perdre aucun point. Si ta connexion coupe, tu sautes tout seul avec tes points.',
      '<b>Sur une télé</b> (TV Mode) : la fusée en grand, et qui est encore à bord.',
    ],
    onlineOnly: true, // n'existe qu'en ligne, comme Quiz Royal
    load: () => import('./enligne.js').then((m) => m.launcher('fusee', { tv: 'aussi' })),
  },
  {
    id: 'telephone', name: 'Gartic Phone', emoji: '📞', colors: ['#00b09b', '#96c93d'],
    desc: 'Écris, dessine, devine… et regarde le message se déformer.',
    tags: [], players: '3-12', rules: [
      'Chacun écrit une phrase. Elle part au hasard chez un autre joueur qui doit la <b>dessiner</b> sans savoir de qui elle vient. Un autre joueur (tiré au hasard à chaque manche) voit seulement le dessin et écrit ce qu\'il croit voir… et ainsi de suite.',
      'À la fin, on révèle chaque chaîne étape par étape avec les noms et les personnages de chacun : chaque dessin se <b>retrace trait par trait</b> sous les yeux de tous. Fous rires garantis quand « un chat qui fait du ski » devient « une banane au volant ». Tout le monde peut envoyer des réactions qui s\'envolent sur les écrans, et chaque chaîne peut être <b>enregistrée en image</b> pour la partager.',
      '<b>Outils de dessin :</b> crayon (feutre, plume, bombe, néon), gomme, pot de peinture, pipette, formes (trait droit, rectangle, ellipse, pleines ou non), miroir, zoom, annuler / refaire, toutes les couleurs, taille et opacité, et un mode plein écran.',
      '<b>Défis</b> (réglage) : certaines manches de dessin ont une contrainte : éclair (20 s), une seule couleur, d\'un seul trait, à l\'aveugle, miroir ou gros pinceau.',
      '<b>Pas d\'idée ?</b> Le bouton « Une idée » propose une phrase. Le chef choisit le thème au lancement : animaux, métiers, à table, sport, vacances, monstres et magie, contes et films, absurde… ou tout mélangé.',
      '<b>Sur une télé</b> (TV Mode) : la manche en cours, le défi, puis la révélation en grand.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    load: () => import('./enligne.js').then((m) => m.launcher('telephone')),
  },
  {
    id: 'menteur', name: 'Perudo', emoji: '🎲', colors: ['#870000', '#190a05'],
    desc: 'Dés secrets sur ton téléphone, enchères et bluff. Ose dire « Menteur ! »',
    tags: ['bluff'], players: '2-10', rules: [
      'Chacun voit ses dés en secret sur son téléphone. À tour de rôle, on annonce combien de dés d\'une valeur il y a <b>en tout sur la table</b> (ex. « cinq 4 »). Chaque annonce doit être plus haute que la précédente.',
      'Si tu penses que le joueur précédent exagère, dis « Menteur ! ». On révèle tous les dés : si l\'annonce est fausse, il perd un dé, sinon c\'est toi. Les 1 sont des jokers (désactivable). Le dernier à avoir des dés gagne.',
    ],
    onlineOnly: true, // n'existe qu'en ligne : pas dans « Local »
    load: () => import('./enligne.js').then((m) => m.launcher('menteur')),
  },
  {
    id: 'emojis', name: 'Émojis mystères', emoji: '🧩', colors: ['#f7971e', '#ffd200'],
    desc: 'Films, séries et expressions cachés derrière des émojis.',
    tags: ['rapide'], players: '2-16', rules: [
      '<b>En ligne :</b> une suite d\'émojis s\'affiche (🦁👑…). Tape ta réponse : le premier qui trouve gagne un bonus. Les fautes de frappe et les accents sont tolérés.',
      '<b>Sur un seul téléphone :</b> montre les émojis, le premier qui crie la bonne réponse gagne le point.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.emojis),
  },
  {
    id: 'anagrammes', name: 'Anagrammes', emoji: '🔀', colors: ['#1d976c', '#3fd47f'],
    desc: 'Les lettres sont mélangées : retrouve le mot le plus vite possible.',
    tags: ['rapide'], players: '2-16', rules: [
      '<b>En ligne :</b> les lettres d\'un mot sont mélangées. Tape le mot dès que tu l\'as trouvé : plus tu es rapide, plus tu marques. Un indice (la première lettre) apparaît à mi-temps.',
      '<b>Sur un seul téléphone :</b> le premier qui trouve le mot à voix haute gagne le point.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.anagrammes),
  },
  {
    id: 'estimations', name: 'À vue de nez', emoji: '📏', colors: ['#e65c00', '#f9d423'],
    desc: 'Hauteur de la tour Eiffel, os du corps… Le plus proche gagne.',
    tags: ['rapide'], players: '2-16', rules: [
      '<b>En ligne :</b> chacun propose un nombre. Le plus proche de la vraie réponse gagne 300 points (+200 s\'il tombe pile), le deuxième 150, le troisième 75.',
      '<b>Sur un seul téléphone :</b> chacun annonce son estimation à voix haute, puis on révèle. Le plus proche gagne le point.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.estimations),
  },
  {
    id: 'vraifaux', name: 'Vrai ou faux', emoji: '✅', colors: ['#11998e', '#e94057'],
    desc: 'Info ou intox ? Plus de 200 affirmations étonnantes, le plus rapide gagne.',
    tags: ['rapide'], players: '2-16',
    rules: [
      '<b>En ligne :</b> une affirmation s\'affiche (« Les pieuvres ont trois cœurs »). Vrai ou faux ? Plus tu réponds vite et juste, plus tu gagnes de points. L\'explication s\'affiche ensuite.',
      '<b>Sur un seul téléphone :</b> chacun son tour, le joueur désigné touche « Vrai » ou « Faux ». La bonne réponse s\'affiche en vert (en rouge si c\'est raté) avec son explication, et le point est compté automatiquement.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.vraifaux),
  },
  {
    id: 'calcul', name: 'Calcul express', emoji: '🧮', colors: ['#4568dc', '#00c9a7'],
    desc: 'Calcul mental chronométré : 3 niveaux, du « 7 + 5 » au « 17² ».',
    tags: ['rapide'], players: '2-16',
    rules: [
      '<b>En ligne :</b> un calcul s\'affiche sur tous les téléphones. Tape le résultat le plus vite possible : le plus rapide marque le plus de points, avec un bonus pour le premier.',
      '<b>Sur un seul téléphone :</b> le premier qui crie le bon résultat gagne le point. Trois niveaux : facile, moyen, difficile.',
      'Nombre de questions au choix, ou <b>∞ sans limite</b> : on joue jusqu\'à toucher « Terminer ». Les questions déjà posées ne reviennent pas d\'une partie à l\'autre.',
    ],
    load: () => import('./race.js').then((m) => m.calcul),
  },
  {
    id: 'unisson', name: 'Herd Mentality', emoji: '🤝', colors: ['#00b09b', '#96c93d'],
    desc: '« Un fruit jaune » : tout le monde doit répondre la même chose !',
    tags: ['cartes'], players: '3-16',
    rules: [
      'Un thème s\'affiche (« Un fruit jaune », « Un prénom de chien »…). À 3, tout le monde dit sa réponse en même temps : le but est de penser comme la majorité ! Ceux qui ont dit la même chose que la majorité marquent un point, les moutons noirs prennent une pénalité.',
      '<b>En ligne :</b> chacun écrit sa réponse en secret sur son téléphone, puis tout est révélé : tu marques un point par joueur qui a écrit la même chose que toi (pluriels et petites fautes tolérés).',
    ],
    load: () => import('./cartes.js').then((m) => m.unisson),
  },
  {
    id: 'tupreferes', name: 'Tu préfères', emoji: '🤔', colors: ['#7c5cff', '#2ec5ff'],
    desc: 'Des dilemmes impossibles, du plus sage au plus hot.',
    tags: ['cartes', 'hot'], players: '2+', badges: ['5 niveaux'],
    rules: [
      'Lis le dilemme à voix haute. Chacun choisit son camp et doit se justifier !',
      'Variante : la minorité ' + 'boit (ou prend un gage).',
      '<b>En ligne :</b> chacun vote sur son téléphone et les résultats s\'affichent avec les noms.',
    ],
    load: () => import('./cartes.js').then((m) => m.tupreferes),
  },
  {
    id: 'majorite', name: 'La majorité', emoji: '📊', colors: ['#4f3cc9', '#9b4dff'],
    desc: 'Tu préfères… avec les vrais pourcentages ! Devine la majorité ou donne ton propre avis.',
    tags: ['cartes'], players: '1+', badges: ['Vrais sondages'],
    rules: [
      'Un grand <b>« Tu préfères »</b> avec deux choix colorés et une barre à 50 / 50 dessous. Dès que tu réponds, la barre glisse vers le <b>vrai pourcentage</b> issu de sondages publiés (YouGov, Marist…).',
      '<b>Deux modes au choix au lancement :</b> <b>Deviner la majorité</b> (trouve le choix majoritaire pour marquer des points) ou <b>Ton propre avis</b> (réponds selon tes goûts et vois si tu penses comme la majorité).',
      '<b>En ligne et TV Mode :</b> tout le monde vote en secret sur son téléphone avant que la barre ne révèle le résultat et les camps de chacun.',
    ],
    load: () => import('./majorite.js'),
  },
  {
    id: 'jamais', name: "Je n'ai jamais", emoji: '🙊', colors: ['#ff4d8d', '#ff9a5a'],
    desc: 'Ceux qui l\'ont déjà fait se dénoncent. 5 niveaux, jusqu\'au Hot++.',
    tags: ['cartes', 'hot'], players: '3+', badges: ['5 niveaux'],
    rules: [
      'Une phrase « Je n\'ai jamais… » s\'affiche. Tous ceux qui l\'ont <b>déjà fait</b> boivent une gorgée (ou marquent un point en mode sans alcool).',
      'Le plus drôle : raconter l\'histoire derrière ! Personne n\'est obligé de répondre aux questions qui le mettent mal à l\'aise.',
    ],
    load: () => import('./cartes.js').then((m) => m.jamais),
  },
  {
    id: 'dix', name: "C'est un 10 mais…", emoji: '💯', colors: ['#ff3d6e', '#ffc93c'],
    desc: 'La personne parfaite… avec un énorme défaut. Tu lui mets combien ?',
    tags: ['cartes', 'hot'], players: '2+',
    rules: [
      'Imagine la personne parfaite, un 10/10. Mais elle a un défaut… Chacun annonce la nouvelle note qu\'il lui donne, et défend son choix !',
      '<b>En ligne :</b> chacun note sur son téléphone, l\'appli calcule la moyenne et montre qui est le plus indulgent.',
    ],
    load: () => import('./cartes.js').then((m) => m.dix),
  },
  {
    id: 'qui', name: 'Qui de nous…', emoji: '👉', colors: ['#00b39b', '#5a6cff'],
    desc: 'Le plus susceptible de… À 3, tout le monde pointe quelqu\'un !',
    tags: ['cartes', 'hot'], players: '3+',
    rules: [
      'Lis la question à voix haute. À « 3 », tout le monde pointe du doigt la personne qui correspond le mieux.',
      'Celui qui est le plus désigné boit (ou prend un gage) autant de fois qu\'il a été pointé.',
      '<b>En ligne :</b> le vote se fait sur les téléphones, de façon anonyme jusqu\'aux résultats.',
    ],
    load: () => import('./cartes.js').then((m) => m.qui),
  },
  {
    id: 'opinions', name: 'Opinions impopulaires', emoji: '🗣️', colors: ['#ee0979', '#ff6a00'],
    desc: 'D\'accord ou pas d\'accord ? La minorité doit se justifier.',
    tags: ['cartes', 'hot'], players: '3+', rules: [
      'Une opinion qui divise s\'affiche (« Les chaussettes dans les sandales, c\'est stylé »). À 3, chacun lève le pouce (d\'accord) ou le baisse (pas d\'accord).',
      'La minorité doit défendre son avis… puis prend une pénalité. <b>En ligne :</b> le vote se fait sur les téléphones avec les noms.',
    ],
    load: () => import('./cartes.js').then((m) => m.opinions),
  },
  {
    id: 'etsi', name: 'Et si… ?', emoji: '🌀', colors: ['#4568dc', '#b06ab3'],
    desc: 'Des situations folles : qu\'est-ce que tu ferais ?',
    tags: ['cartes', 'hot'], players: '2+', rules: ['Une situation imaginaire s\'affiche (« Et si tu te réveillais dans le corps de la personne à ta gauche ? »). Chacun raconte ce qu\'il ferait. La réponse la plus folle gagne !', '<b>En ligne :</b> la carte s\'affiche sur tous les téléphones. Le joueur désigné (ou l\'hôte) passe à la carte suivante.', '<b>🔕 Sans parler (en ligne) :</b> chacun écrit ce qu\'il ferait, puis on vote anonymement pour la réponse la plus folle (+1 par vote).'],
    load: () => import('./cartes.js').then((m) => m.etsi),
  },
  {
    id: 'deuxverites', name: 'Deux vérités, un mensonge', emoji: '🤥', colors: ['#283c86', '#45a247'],
    desc: 'Raconte trois anecdotes dont une fausse. Démasquez le mensonge !',
    tags: ['cartes', 'bluff', 'hot'], players: '3+', rules: ['Le joueur désigné raconte trois anecdotes sur le thème de la carte : deux vraies et une inventée. Les autres votent pour le mensonge. Ceux qui se trompent prennent une pénalité ; si personne ne trouve, c\'est le conteur qui gagne.'],
    load: () => import('./cartes.js').then((m) => m.deuxverites),
  },
  {
    id: 'action', name: 'Action ou vérité', emoji: '🎯', colors: ['#e94057', '#8a2387'],
    desc: 'Le classique, avec des centaines de défis et questions.',
    tags: ['cartes', 'hot'], players: '2+', badges: ['4 niveaux'],
    rules: [
      'À tour de rôle, chaque joueur choisit <b>Action</b> ou <b>Vérité</b>. Une carte est tirée : il faut réaliser le défi ou répondre honnêtement.',
      'Si tu refuses, tu prends une pénalité. L\'appli fait tourner les joueurs automatiquement.',
      '<b>En ligne :</b> le joueur désigné choisit Action ou Vérité sur son téléphone et la carte s\'affiche chez tout le monde. Défi relevé : +1 point.',
    ],
    load: () => import('./action.js'),
  },
  {
    id: 'cap', name: 'Cap ou pas cap ?', emoji: '💪', colors: ['#f12711', '#f5af19'],
    desc: 'Des défis de plus en plus fous. Pas cap ? Pénalité !',
    tags: ['cartes', 'hot'], players: '2+', badges: ['3 niveaux'],
    rules: ['Le joueur désigné lit le défi : « Cap de… ? ». S\'il le relève, bravo ! S\'il n\'est pas cap, il prend une pénalité. Trois niveaux : Tranquille, Délire (téléphone et réseaux sociaux) et Hot. Chacun peut toujours refuser un défi.', '<b>En ligne :</b> le défi s\'affiche sur tous les téléphones. Le joueur désigné touche « Cap ! » ou « Pas cap » : défi relevé = +1 point.'],
    load: () => import('./cartes.js').then((m) => m.cap),
  },
  {
    id: 'bouteille', name: 'La Bouteille', emoji: '🍾', colors: ['#1d976c', '#f7b733'],
    desc: 'Fais tourner la bouteille : elle désigne quelqu\'un… et un défi à deux.',
    tags: ['hot', 'rapide'], players: '2+', rules: [
      'Les prénoms des joueurs sont placés en cercle. Celui dont c\'est le tour fait tourner la bouteille : elle désigne un autre joueur, et un défi à faire à deux s\'affiche (« Alice fait un compliment à Bob », « …un bisou dans le cou » au niveau Hot).',
      'Refuser coûte une pénalité. C\'est ensuite la personne désignée qui fait tourner la bouteille.',
      '<b>En ligne :</b> la bouteille tourne sur tous les téléphones en même temps. C\'est le joueur dont c\'est le tour (ou l\'hôte) qui la lance.',
    ],
    load: () => import('./bouteille.js'),
  },
  {
    id: 'debats', name: 'Pour ou contre', emoji: '🎤', colors: ['#f857a6', '#ff5858'],
    desc: 'Deux joueurs, un sujet absurde, 45 secondes pour convaincre.',
    tags: ['cartes', 'rapide'], players: '3+',
    rules: [
      'Deux joueurs sont tirés au sort : l\'un défend <b>Pour</b>, l\'autre <b>Contre</b>, même s\'il n\'est pas d\'accord !',
      'Chacun a 45 secondes pour argumenter. Les autres votent ensuite pour le plus convaincant. Le perdant prend une pénalité.',
    ],
    load: () => import('./debats.js'),
  },
  {
    id: 'motsinterdits', name: 'Taboo', emoji: '🚫', colors: ['#ff512f', '#dd2476'],
    desc: 'Fais deviner un mot sans dire les mots interdits.',
    tags: ['equipes'], players: '4+',
    rules: [
      'Par équipes. Un joueur fait deviner un maximum de mots à son équipe avant la fin du temps, <b>sans prononcer</b> le mot ni les 5 mots interdits (ni des mots de la même famille).',
      '<b>Trouvé</b> : +1 point. <b>Passer</b> : 0 point. <b>Interdit !</b> (l\'équipe adverse surveille) : −1 point.',
      '<b>🔕 Sans parler (en ligne) :</b> les indices s\'écrivent (les mots interdits sont bloqués) et l\'équipe tape ses réponses, vérifiées automatiquement. 30 secondes de plus par tour.',
    ],
    load: () => import('./teamwords.js').then((m) => m.motsinterdits),
  },
  {
    id: 'mime', name: 'Mime express', emoji: '🤸', colors: ['#11998e', '#38ef7d'],
    desc: 'Mime un max de mots en 60 secondes. Interdit de parler !',
    tags: ['equipes', 'rapide'], players: '4+',
    rules: [
      'Par équipes. Le mimeur regarde le mot sur le téléphone et le fait deviner à son équipe <b>sans parler ni faire de bruit</b>.',
      'Trouvé : +1 point. Tu peux passer un mot trop dur. L\'équipe avec le plus de points à la fin gagne.',
    ],
    load: () => import('./teamwords.js').then((m) => m.mime),
  },
  {
    id: 'chapeau', name: 'Time\'s Up!', emoji: '🎩', colors: ['#614385', '#516395'],
    desc: '3 manches avec les mêmes noms : décrire, un seul mot, puis mimer.',
    tags: ['equipes'], players: '4+',
    rules: [
      'Un paquet de personnalités et personnages est tiré. Les équipes jouent chacune leur tour pendant 30 secondes.',
      '<b>Manche 1</b> : décris le personnage avec autant de mots que tu veux. <b>Manche 2</b> : un seul mot ! <b>Manche 3</b> : uniquement en mimant.',
      'Ce sont les mêmes cartes à chaque manche : retenez bien ce qui a été dit avant ! Une manche se termine quand le paquet est vide.',
      '<b>En ligne :</b> les noms s\'affichent sur le téléphone de celui qui fait deviner, et l\'équipe adverse les voit pour suivre.',
    ],
    load: () => import('./chapeau.js'),
  },
  {
    id: 'front', name: 'Heads Up!', emoji: '🤳', colors: ['#fc4a1a', '#f7b733'],
    desc: 'Téléphone sur le front, les autres te font deviner le mot.',
    tags: ['rapide', 'equipes'], players: '2+',
    rules: [
      'Choisis une catégorie et place le téléphone <b>sur ton front, écran vers les autres</b> (en mode paysage).',
      'Les autres te font deviner le mot affiché. <b>Penche le téléphone vers le bas</b> si tu as trouvé, <b>vers le haut</b> pour passer. Tu peux aussi toucher la moitié droite (trouvé) ou gauche (passer) de l\'écran.',
      '<b>En ligne :</b> le mot s\'affiche sur le téléphone de tous les autres… sauf le tien ! Ils te le font deviner et valident quand tu as trouvé : +1 point par mot.',
    ],
    load: () => import('./front.js'),
  },
  {
    id: 'patate', name: 'Patate chaude', emoji: '💣', colors: ['#ee0979', '#ff6a00'],
    desc: 'Réponds et passe le téléphone avant que ça explose !',
    tags: ['rapide'], players: '3+',
    rules: [
      'Un thème s\'affiche (ex. « Une marque de voiture » ou « un mot contenant OU »). Le joueur qui tient le téléphone donne une réponse et le passe à son voisin.',
      'Interdit de répéter une réponse déjà donnée. La bombe explose après un temps aléatoire : celui qui la tient a perdu !',
    ],
    load: () => import('./patate.js'),
  },
  {
    id: 'cinq', name: '3 en 5 secondes', emoji: '⏱️', colors: ['#00c6ff', '#0072ff'],
    desc: 'Cite 3 choses en 5 secondes. Plus dur qu\'il n\'y paraît !',
    tags: ['rapide'], players: '2+',
    rules: [
      'Une consigne apparaît, par exemple « 3 marques de céréales ». Le joueur a <b>5 secondes</b> pour citer 3 réponses.',
      'Les autres jugent : réussi ou raté ? Le joueur qui rate prend une pénalité.',
    ],
    load: () => import('./cinq.js'),
  },
  {
    id: 'petitbac', name: 'Petit bac', emoji: '🔤', colors: ['#56ab2f', '#a8e063'],
    desc: 'Une lettre, des catégories, un chrono. Papier et stylo !',
    tags: ['rapide'], players: '2+',
    rules: [
      'Une lettre et des catégories sont tirées au sort. Chacun écrit sur papier un mot par catégorie commençant par cette lettre.',
      'Le premier qui a fini crie « STOP » (ou le chrono s\'arrête). 2 points pour une réponse unique, 1 point si quelqu\'un a la même.',
    ],
    load: () => import('./petitbac.js'),
  },
  {
    id: 'bonmot', name: 'Bomb Party', emoji: '🔠', colors: ['#4776e6', '#8e54e9'],
    desc: 'Des lettres au hasard (« DE »…) : écris vite un mot avec, avant que la bombe explose. Thèmes, « finit par », mots en chaîne !',
    tags: ['rapide'], players: '1+',
    rules: [
      '<b>En ligne :</b> chacun joue sur son téléphone, à tour de rôle ; tout le monde voit le mot s\'écrire en direct, lettre par lettre. Sinon, on se passe un seul téléphone.',
      '<b>Lettres imposées :</b> l\'appli affiche des lettres en bois, par exemple « DE ». Le joueur écrit <b>le mot en entier</b> dans le champ du dessous (« dernier »). Réglage : lettres au début du mot, <b>à la fin</b> (« ER » → « boulanger »), n\'importe où, ou <b>mélangé</b> (ça change à chaque tour). Par défaut, 1 lettre, puis une de plus tous les 2 tours de table (jusqu\'à 3).',
      '<b>Thèmes :</b> « Un animal qui commence par B », « Un pays ou une ville qui finit par E »… Un thème choisi, ou un thème différent à chaque tour (11 thèmes).',
      '<b>Tirage difficile</b> (peu de mots possibles) : la bombe a 2 ou 4 secondes de plus.',
      '<b>Mots en chaîne :</b> chaque mot doit commencer par la dernière lettre du mot précédent (« dernier » → « rose » → « escargot »…). Le premier joueur choisit la lettre de départ. Variante : reprendre les 2 ou 3 dernières lettres.',
      'Les mots sont vérifiés dans un dictionnaire de plus de 500 000 mots : prénoms, argot, verlan et mots des jeunes compris (accents facultatifs, pas de mot déjà joué). Mot trouvé : +1. Chaque mauvais mot raccourcit la mèche de 3 secondes. Le temps raccourcit aussi d\'une seconde à chaque tour de table (réglable).',
      '<b>Chaque joueur a 3 vies ❤️❤️❤️.</b> Quand la bombe explose, on perd une vie ; à zéro, on est éliminé. Le dernier joueur en vie gagne la partie.',
    ],
    load: () => import('./bonmot.js'),
  },
  {
    id: 'pendu', name: 'Le Pendu', emoji: '🪢', colors: ['#614385', '#516395'],
    desc: 'Le classique : trouve le mot lettre par lettre avant d\'être pendu.',
    tags: ['equipes'], players: '1+', rules: [
      'Un mot est caché : propose des lettres. Chaque erreur ajoute un morceau au dessin ; au bout de 7 erreurs, c\'est perdu !',
      'Le mot est tiré au hasard (court, moyen ou long), ou choisi en secret par un joueur. Avec une liste de joueurs, chacun propose une lettre à son tour : celui qui se trompe passe la main.',
      '<b>En ligne :</b> chacun propose une lettre sur son téléphone, à son tour. Bonne lettre : +1 et tu rejoues. Mot trouvé : +2.',
    ],
    load: () => import('./pendu.js'),
  },
  {
    id: 'motmystere', name: 'Wordle', emoji: '🟩', colors: ['#1d976c', '#f0b429'],
    desc: 'Trouve le mot en 6 essais grâce aux lettres bien ou mal placées.',
    tags: ['rapide'], players: '1+',
    rules: [
      'Propose un mot de 5, 6 ou 7 lettres. Chaque lettre devient <b>verte</b> si elle est bien placée, <b>jaune</b> si elle est dans le mot mais ailleurs, <b>grise</b> si elle n\'y est pas. Tu as 6 essais.',
      'À plusieurs, chacun propose un mot à son tour : celui qui trouve distribue des gorgées. Si personne ne trouve, tout le monde boit !',
    ],
    load: () => import('./motmystere.js'),
  },
  {
    id: 'nioui', name: 'Ni oui ni non', emoji: '🙅', colors: ['#ff416c', '#ff4b2b'],
    desc: 'Réponds aux questions pièges sans jamais dire « oui » ni « non ».',
    tags: ['rapide'], players: '2+', rules: ['Un joueur pose les questions pièges affichées, très vite. Celui qui répond doit tenir 60 secondes sans dire « oui », « non », « ouais », « nan »… ni hocher la tête ! S\'il craque, il prend une pénalité.', '<b>En ligne :</b> les questions s\'affichent sur le téléphone de celui qui interroge, et tous les autres ont un buzzer « Oui ou non entendu ! ». Tenir jusqu\'au bout : +1 point.'],
    load: () => import('./nioui.js'),
  },
  {
    id: 'duel', name: 'Duel de réflexes', emoji: '⚡', colors: ['#f7ff00', '#db36a4'],
    desc: 'Deux joueurs face à face sur le même téléphone. Le plus rapide gagne.',
    tags: ['rapide'], players: '2', rules: ['Posez le téléphone à plat entre vous deux, chacun de son côté. <b>Réflexe :</b> touchez votre moitié dès que l\'écran devient vert (trop tôt = point perdu). <b>Mitraillette :</b> tapez le plus de fois possible en 5 secondes. Premier à 3 points !'],
    load: () => import('./duel.js'),
  },
  {
    id: 'morpion', name: 'Morpion & Puissance 4', emoji: '⭕', colors: ['#2193b0', '#6dd5ed'],
    desc: 'Les grands classiques à deux, ou contre le téléphone.',
    tags: ['rapide'], players: '1-2',
    rules: [
      '<b>Morpion :</b> aligne 3 symboles (ligne, colonne ou diagonale) avant l\'autre. <b>Puissance 4 :</b> fais tomber tes jetons dans les colonnes et aligne-en 4.',
      'À deux sur le même téléphone, ou contre le téléphone (facile ou coriace). Le perdant prend une pénalité, et on alterne qui commence.',
    ],
    load: () => import('./morpion.js'),
  },
  {
    id: 'sequence', name: 'Simon', emoji: '🔴', colors: ['#00c9ff', '#92fe9d'],
    desc: 'Retiens la suite de couleurs. Elle s\'allonge à chaque tour…',
    tags: ['rapide'], players: '1+', rules: [
      'Le téléphone joue une suite de couleurs et de sons. Le joueur doit la reproduire. Réussi : on passe le téléphone au suivant et la suite s\'allonge d\'une couleur. Celui qui se trompe prend une pénalité et la suite repart de zéro.',
      'On touche « Je suis prêt » une seule fois au début : ensuite, un compte à rebours de 3 secondes laisse le temps de passer le téléphone avant chaque nouvelle suite.',
      '<b>En ligne :</b> tout le monde voit la même suite et la reproduit sur son téléphone, en même temps. Une erreur et tu es éliminé : le dernier en lice gagne !',
    ],
    load: () => import('./sequence.js'),
  },
  {
    id: 'couleurs', name: 'Couleurs pièges', emoji: '🌈', colors: ['#ff3b4f', '#2f7bff'],
    desc: 'Le mot « ROUGE » écrit en bleu : touche le bleu ! Ton cerveau va souffrir.',
    tags: ['rapide'], players: '1+',
    rules: [
      'Un nom de couleur s\'affiche, écrit dans une autre couleur. Touche la couleur de l\'<b>encre</b>, pas celle du mot ! Bonne réponse : +1 (+2 avec une série de 5). Erreur : −1 et un petit blocage.',
      'Chaque joueur fait une manche chronométrée à son tour. Le plus petit score prend une pénalité. Mode Piège : 6 couleurs et des boutons trompeurs.',
    ],
    load: () => import('./couleurs.js'),
  },
  {
    id: 'roi', name: 'Le Roi', emoji: '👑', colors: ['#c79a2a', '#7a1f3d'],
    desc: 'Le jeu de cartes de soirée : chaque carte, une règle.',
    tags: ['cartes', 'hot'], players: '3+',
    rules: [
      'Chacun pioche une carte à tour de rôle. Chaque valeur correspond à une règle (affichée à l\'écran).',
      'Quand un Roi est tiré, le joueur verse un peu de sa boisson dans le verre du milieu. Celui qui tire le <b>4e Roi</b> le boit (ou fait un gros gage en mode sans alcool) !',
      '<b>En ligne :</b> chacun pioche la carte sur son téléphone, à son tour, et tout le monde voit la règle.',
    ],
    load: () => import('./roi.js'),
  },
  {
    id: 'plusmoins', name: 'Plus ou moins', emoji: '🃏', colors: ['#cb2d3e', '#ef473a'],
    desc: 'La prochaine carte sera-t-elle plus haute ou plus basse ?',
    tags: ['rapide'], players: '1+', rules: [
      'Une carte est retournée. Devine si la suivante sera plus haute ou plus basse (l\'As est la plus forte, une égalité compte comme perdu).',
      'Chaque bonne réponse allonge ta série. Si tu te trompes, tu prends autant de pénalités que ta série + 1 ! Après 3 bonnes réponses, tu peux passer la main au joueur suivant.',
      '<b>En ligne :</b> le joueur dont c\'est le tour choisit sur son téléphone, les autres regardent. Dès 3 bonnes réponses, encaisse ta série pour marquer autant de points !',
    ],
    load: () => import('./paquet.js').then((m) => m.plusmoins),
  },
  {
    id: 'bus', name: 'Le Bus', emoji: '🚌', colors: ['#f7971e', '#e94057'],
    desc: '4 cartes, 4 questions : rate une seule fois et tu remontes dans le bus.',
    tags: ['rapide'], players: '1+', rules: [
      'Pour descendre du bus, il faut deviner 4 cartes d\'affilée : 1. rouge ou noir ? 2. plus ou moins que la 1re ? 3. entre les deux premières ou à l\'extérieur ? 4. quelle couleur (cœur, carreau, trèfle, pique) ?',
      'Une erreur et tu prends une pénalité (une par étape atteinte), puis tu recommandes depuis le début. Celui qui descend du bus distribue des gorgées !',
      '<b>En ligne :</b> chacun monte dans le bus à son tour et répond sur son téléphone. Moins d\'essais = plus de points.',
    ],
    load: () => import('./paquet.js').then((m) => m.bus),
  },
  {
    id: 'loup', name: 'Loup-garou', emoji: '🐺', colors: ['#232526', '#7b2ff7'],
    desc: 'Distribution des rôles et assistant du meneur de jeu.',
    tags: ['bluff'], players: '6-20',
    rules: [
      'Un <b>meneur</b> ne joue pas : il distribue les rôles avec le téléphone puis guide la partie grâce au script.',
      'La nuit, les loups-garous désignent une victime. Le jour, le village débat et vote pour éliminer un suspect.',
      'Le village gagne s\'il élimine tous les loups. Les loups gagnent s\'ils sont aussi nombreux que les villageois.',
      '<b>🔕 Sans parler (en ligne) :</b> l\'appli est le meneur et l\'hôte joue aussi. La nuit, chacun agit sur son téléphone (les loups s\'écrivent en secret) ; le jour, on discute par écrit puis on vote.',
    ],
    load: () => import('./loup.js'),
  },
  {
    id: 'roue', name: 'La roue des gages', emoji: '🎡', colors: ['#f12711', '#f5af19'],
    desc: 'Fais tourner la roue et subis ton destin.',
    tags: ['rapide', 'hot'], players: '1+',
    rules: ['Fais tourner la roue : elle désigne un gage (et un joueur si la liste est remplie). Pas le droit de refuser… ou alors double peine !', '<b>En ligne :</b> chacun son tour fait tourner la roue, et elle tourne sur tous les téléphones en même temps.'],
    load: () => import('./roue.js'),
  },
  {
    id: 'doigt', name: 'Chwazi', emoji: '☝️', colors: ['#8e2de2', '#4a00e0'],
    desc: 'Chacun pose un doigt sur l\'écran, le hasard choisit.',
    tags: ['outils'], players: '2-10',
    rules: ['Tout le monde pose un doigt sur l\'écran. Après quelques secondes, un doigt est choisi au hasard. Mode équipes : les doigts sont répartis en 2 équipes.', '<b>En ligne :</b> chacun garde le doigt sur son propre téléphone. Quand tout le monde est prêt, le hasard choisit !'],
    load: () => import('./doigt.js'),
  },
  {
    id: 'outils', name: 'Boîte à outils', emoji: '🧰', colors: ['#434343', '#5f6fa8'],
    desc: 'Dés, pile ou face, équipes au hasard, chrono, compteur de points.',
    tags: ['outils'], players: '1+',
    rules: ['Tous les petits outils utiles pendant une soirée jeux.', '<b>En ligne :</b> l\'hôte choisit l\'outil et tout le monde voit le résultat : dés, pièce, équipes, chrono et compteur de points partagés.'],
    load: () => import('./outils.js'),
  },
];

export function gameById(id) { return GAMES.find((g) => g.id === id); }

/** Jeux qui se jouent sur un seul téléphone (section « Local » de l'accueil). */
export const LOCAL_GAMES = GAMES.filter((g) => !g.onlineOnly);
