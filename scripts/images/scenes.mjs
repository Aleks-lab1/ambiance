// Composition de l'image de chaque jeu (cases des jeux). Lu par scripts/gen-images.mjs.
//
// Style « autocollant » : chaque élément est une forme colorée (dégradé), entourée d'un épais liseré blanc et
// posée avec une ombre douce. L'image est transparente : le dégradé de la case (couleurs du jeu ou du thème),
// sa trame de points et sa lumière sont faits en CSS. Choisir des couleurs vives qui ressortent sur la case : JAMAIS de
// beige ni de gris clair (demande de l'utilisateur : « évite le beige avec du blanc, on voit à peine l'icône » : avec
// le liseré blanc, le dessin se fond dans son contour). Le blanc seulement pour un objet blanc à détails de couleur
// (carte, feuille, curseur…), jamais pour une silhouette.
// Repère : 300 × 200 (x vers la droite, y vers le bas), quelle que soit la taille de l'image produite.
// Zones à garder dégagées : nom du jeu en bas à gauche (y > 130), pastilles en haut à gauche, étoile en haut à droite.
// L'élément principal se place vers (206, 90), en grand ; un ou deux éléments plus petits autour.
//
// CHAQUE JEU A SON PROPRE DESSIN : une silhouette ou un dessin ne sert qu'à un seul jeu (demande de l'utilisateur :
// « trop de designs qui se répètent »). tests/unit/images.test.mjs le vérifie. Pour un nouveau jeu, choisir des
// silhouettes encore libres (ou un nouveau dessin dans gen-images.mjs), jamais une déjà prise par un autre jeu.
//
// Éléments (dessinés dans l'ordre, le dernier par-dessus), options { c: couleur, o: opacité, f: miroir, edge: liseré } :
//   i('dice', x, y, taille, rotation, options)      silhouette de game-icons.net (scripts/images/icons/<nom>.svg)
//   blob(x, y, taille, { pose, mood, f })          bonhomme de Dans la foule (js/foule-art.js) : pose stand / walk / push / down
//   Dessins faits dans gen-images.mjs (un jeu chacun) : tile (Anagrammes), card + arrow (Plus ou moins), ball (libre),
//   word (Couleurs pièges), wheel (Roue), gallows + blanks (Pendu), arcs (Bouteille), slider (Curseur), ranking (Dans sa
//   tête), timeline (Dans l'ordre), postit (Qui suis-je), memtiles (Memory), buzzer (Quiz), stamp (Vrai ou faux),
//   scorecard (C'est un 10), ttt + token (Morpion), sheet (Petit bac), bubble (Bon Mot), wgrid (Mot mystère),
//   burst (Duel), simon (Séquence), ripples (Qui commence), ban (Ni oui ni non), hexmap (La conquête), fusee (La Fusée).
// Après une modification : node scripts/gen-images.mjs (ou node scripts/gen-images.mjs <id> pour un seul jeu).

const i = (n, x, y, s, r = 0, o = {}) => ({ k: 'i', n, x, y, s, r, ...o });
const tile = (t, x, y, s, r = 0, o = {}) => ({ k: 'tile', t, x, y, s, r, ...o });
const card = (rank, suit, x, y, s, r = 0, o = {}) => ({ k: 'card', rank, suit, x, y, s, r, ...o });
const ball = (t, x, y, s, o = {}) => ({ k: 'ball', t, x, y, s, r: 0, ...o });
const word = (t, x, y, s, r = 0, o = {}) => ({ k: 'word', t, x, y, s, r, ...o });
const shape = (k) => (x, y, s, r = 0, o = {}) => ({ k, x, y, s, r, ...o });
const blob = (x, y, s, o = {}) => ({ k: 'blob', x, y, s, r: 0, ...o });
const [wheel, gallows, arrow, arcs, slider, ranking, timeline, postit, memtiles, buzzer, stamp, scorecard, ttt, token, sheet, bubble, blanks, wgrid, burst, simon, ripples, ban, hexmap, sausage, dieptank, fusee, pollbar, unofan] =
  ['wheel', 'gallows', 'arrow', 'arcs', 'slider', 'ranking', 'timeline', 'postit', 'memtiles', 'buzzer', 'stamp', 'scorecard', 'ttt', 'token', 'sheet', 'bubble', 'blanks', 'wgrid', 'burst', 'simon', 'ripples', 'ban', 'hexmap', 'sausage', 'dieptank', 'fusee', 'pollbar', 'unofan'].map(shape);

// Couleurs.
const Y = '#ffd23f', O = '#ff9f1c', R = '#ff4d5e', P = '#ff6fa5', V = '#8a5cf6', B = '#3a86ff', C = '#4cc9f0', G = '#2ec27e',
  W = '#ffffff', K = '#3b3358', BR = '#b07a45', RED = '#e0283f';
// Élément principal (M), petit élément à gauche en haut (L) et à droite en bas (R).
const M = (n, c, r = -6, o = {}) => i(n, 206, 90, 124, r, { c, ...o });
const L = (n, c, r = -12, o = {}) => i(n, 110, 66, 58, r, { c, ...o });
const Rt = (n, c, r = 12, o = {}) => i(n, 272, 146, 52, r, { c, ...o });

export const SCENES = {
  // Éventail des vraies cartes UNO (+2 bleu, 7 vert et dos UNO iconique devant).
  uno: [unofan(200, 96, 152, -4, { c: W, edge: 0.032 })],
  // Le char Triplet de Diep.io qui tire vers un pentagone bleu, un triangle rouge et un carré jaune.
  diep: [dieptank(198, 96, 174, 0, { c: C, edge: 0.032 })],
  // Le personnage saucisse enroulé comme un serpent avec ses grands yeux, ses petits pieds et ses condiments.
  slither: [sausage(200, 96, 170, -4, { c: R, edge: 0.032 })],
  // Le radeau poussé par son nuage vert, vers le drapeau à damier.
  radeaux: [i('dust-cloud', 112, 72, 64, -8, { c: G }), i('raft', 206, 92, 126, -8, { c: O }), i('checkered-flag', 272, 142, 52, 10, { c: K })],
  // La carte en hexagones : le territoire rose, sa traînée qui part en boucle, le jaune en face et son drapeau.
  conquete: [hexmap(204, 96, 150, -4, { c: W, edge: 0.03, rows: [' aa..bb', 'aaat.bb', 'aa..t..', ' a.tt. '] }), i('flag-objective', 250, 54, 48, 8, { c: B }), i('footprint', 122, 62, 40, -24, { c: P })],
  // Le coureur lancé, ses baskets et la ligne d'arrivée.
  course: [i('finish-line', 116, 64, 60, -6, { c: R }), i('sprint', 206, 92, 126, -4, { c: B }), i('running-shoe', 272, 144, 52, 10, { c: V })],
  // Tous pareils (c'est le jeu) : un bonhomme en pousse un autre, les autres flânent derrière.
  foule: [blob(118, 70, 58, { pose: 'walk' }), blob(158, 54, 44, { pose: 'stand', look: 0.6 }), blob(180, 108, 112, { pose: 'push' }), blob(246, 128, 84, { pose: 'down', fall: 0.42 })],
  // La palette et son pinceau.
  dessin: [i('palette', 214, 84, 118, -8, { c: BR }), i('paint-brush', 264, 122, 72, 4, { c: B })],
  // L'espion à la loupe.
  imposteur: [i('magnifying-glass', 116, 62, 62, -14, { c: C }), i('spy', 212, 92, 130, 0, { c: Y })],
  // Une capuche anonyme, ses papiers et sa plume.
  // Glissière froid → chaud.
  curseur: [i('snowflake-1', 120, 66, 46, -10, { c: C }), i('flame', 232, 60, 48, 6, { c: Y }), slider(196, 106, 176, -4, { v: 0.78, c: W, edge: 0.022 })],
  // Un classement 1-2-3 qu'on fait glisser, pensé dans une tête.
  danssatete: [i('brain', 104, 62, 54, -10, { c: P }), ranking(204, 94, 126, -5, { c: W })],
  // Dinosaure, pyramide, Titanic : rangés sur la flèche du temps.
  ordre: [i('dinosaur-rex', 124, 70, 56, 0, { c: G }), i('great-pyramid', 190, 66, 58, 0, { c: Y }), i('sinking-ship', 256, 72, 60, 0, { c: R }), timeline(190, 114, 198, 0, { c: W, edge: 0.025 })],
  // Un personnage avec un papillon « ? » collé sur le front.
  quisuisje: [i('character', 204, 102, 132, 0, { c: B }), postit(206, 58, 44, -8, { c: P, t: '?' })],
  chifoumi: [i('fist', 100, 84, 74, -16, { c: Y }), i('open-palm', 198, 78, 96, -8, { c: P }), i('scissors', 272, 138, 66, 18, { c: B })],
  bataille: [i('crosshair', 110, 66, 58, 0, { c: R }), M('battleship', O, -4), i('big-wave', 272, 146, 52, 0, { c: B })],
  // Quatre cartes : deux retournées font la paire.
  memory: [memtiles(204, 96, 106, -6, { c: Y })],
  yams: [i('perspective-dice-six-faces-five', 104, 84, 70, -18, { c: B }), M('rolling-dices', R, 6), i('dice-six-faces-three', 272, 144, 48, -14, { c: Y })],
  // Le buzzer du jeu télé.
  // Une couronne de roi au-dessus de la mêlée et un joueur éliminé, devenu fantôme.
  royal: [i('queen-crown', 214, 80, 118, 8, { c: Y }), i('ghost', 128, 92, 74, -8, { c: C })],
  // La fusée lancée, celui qui saute en parachute et la planète.
  fusee: [i('parachute', 122, 78, 72, -10, { c: Y }), fusee(212, 90, 158, 18, { c: W, edge: 0.03 }), i('ringed-planet', 274, 146, 50, -8, { c: C })],
  quiz: [i('light-bulb', 112, 60, 56, -14, { c: Y }), buzzer(212, 98, 122, 0, { c: Y })],
  // Le micro de scène et la couronne du gagnant.
  telephone: [i('rotary-phone', 196, 90, 122, -6, { c: R }), i('pencil', 258, 128, 64, 28, { c: Y })],
  // Le dictionnaire et son point d'interrogation.
  // Le menteur au long nez et son gobelet de dés.
  menteur: [i('rolling-dice-cup', 116, 70, 64, -12, { c: Y }), i('liar', 212, 90, 126, 4, { c: O })],
  emojis: [i('popcorn', 114, 70, 62, -10, { c: R }), i('clapperboard', 210, 92, 124, -8, { c: K })],
  // Lettres posées sur une flèche qui tourne (on mélange).
  anagrammes: [i('clockwise-rotation', 196, 96, 140, 0, { c: V }), tile('T', 146, 78, 46, -16, { c: O }), tile('O', 200, 54, 48, 8, { c: Y }), tile('S', 246, 98, 50, -6, { c: P }), tile('M', 192, 132, 46, 12, { c: C })],
  // Combien elle mesure ? Une tour penchée et un mètre ruban.
  estimations: [i('pisa-tower', 180, 86, 112, 0, { c: R }), i('measure-tape', 246, 108, 92, 0, { c: B })],
  // Un journal tamponné « INTOX ».
  vraifaux: [i('newspaper', 200, 90, 126, -6, { c: Y }), stamp(214, 108, 112, -16, { c: RED, edge: 0.03, t: 'INTOX' })],
  calcul: [i('power-lightning', 112, 60, 56, -12, { c: Y }), i('abacus', 208, 94, 128, -6, { c: O })],
  // « Un fruit jaune » : trois bananes, toutes pareilles.
  unisson: [i('banana', 132, 76, 70, -14, { c: Y }), i('banana', 196, 88, 70, -14, { c: Y }), i('banana', 260, 100, 70, -14, { c: Y })],
  tupreferes: [i('hamburger', 110, 66, 58, -10, { c: O }), M('direction-signs', BR, 0), i('pizza-slice', 272, 146, 52, 14, { c: Y })],
  // Deux choix et la barre de pourcentage bicolore qui bascule vers la majorité.
  majorite: [pollbar(200, 96, 178, -5, { c: W, edge: 0.03 })],
  // Une main levée et un cocktail.
  jamais: [i('martini', 116, 64, 60, -12, { c: C }), i('hand', 204, 96, 116, 8, { c: V })],
  // La pancarte du juge et un cœur brisé.
  dix: [i('broken-heart', 112, 68, 58, -12, { c: RED }), scorecard(204, 100, 120, 6, { c: Y, t: '10' })],
  // Tout le monde pointe le même pion.
  qui: [i('meeple', 204, 108, 80, 0, { c: O }), i('pointing', 140, 62, 64, 4, { c: Y }), i('pointing', 266, 80, 60, -4, { c: Y, f: true })],
  opinions: [i('thumb-down', 112, 70, 56, -10, { c: B }), i('megaphone', 206, 88, 120, -10, { c: Y }), i('thumb-up', 272, 140, 52, 10, { c: G })],
  etsi: [i('rocket', 112, 66, 58, -20, { c: R }), i('vortex', 200, 96, 116, 0, { c: Y }), i('unicorn', 272, 142, 56, 0, { c: P })],
  deuxverites: [i('check-mark', 120, 72, 66, -10, { c: G }), i('check-mark', 196, 92, 90, 4, { c: G }), i('cross-mark', 260, 116, 64, 8, { c: R })],
  // La fléchette en plein dans la cible.
  action: [i('archery-target', 188, 100, 112, 0, { c: R }), i('dart', 236, 76, 74, 0, { c: Y, f: true })],
  cap: [i('chili-pepper', 116, 66, 60, -30, { c: G }), i('biceps', 210, 92, 126, -6, { c: V })],
  // L'œil qui surveille et le pile ou face.
  bouteille: [i('lips', 116, 62, 56, -12, { c: RED }), arcs(206, 92, 128, 0, { c: C }), i('wine-bottle', 206, 92, 124, -40, { c: '#1f8a5a' })],
  // L'orateur et le marteau du juge.
  debats: [i('gavel', 116, 62, 60, -14, { c: BR }), i('public-speaker', 210, 92, 126, 0, { c: Y })],
  motsinterdits: [i('stop-sign', 206, 90, 124, 8, { c: RED }), i('zipper', 272, 142, 54, 10, { c: Y })],
  // Le mime en pleine pose, le réveil des 60 secondes.
  mime: [i('alarm-clock', 116, 62, 56, -12, { c: P }), i('body-balance', 210, 96, 124, 0, { c: Y })],
  // Les billets des noms s'envolent du chapeau.
  chapeau: [i('ticket', 124, 64, 52, -24, { c: Y }), i('ticket', 166, 40, 38, 18, { c: P }), i('magic-hat', 214, 100, 118, -6, { c: K })],
  // Les masques sur la scène.
  front: [i('thought-bubble', 112, 60, 56, -8, { c: C }), i('vibrating-smartphone', 204, 96, 118, -10, { c: K })],
  // Une patate brûlante, tenue avec un gant de cuisine.
  patate: [i('cooking-glove', 248, 122, 88, 18, { c: R }), i('potato', 196, 94, 96, 40, { c: O }), i('heat-haze', 170, 36, 40, -10, { c: Y }), i('heat-haze', 222, 40, 34, 8, { c: Y })],
  cinq: [i('lightning-trio', 114, 64, 62, -8, { c: Y }), i('stopwatch', 210, 92, 124, 8, { c: O })],
  // La feuille du Petit bac et le sablier.
  petitbac: [sheet(194, 100, 130, -6, { c: W, t: 'B' }), i('hourglass', 272, 138, 52, 12, { c: O })],
  // La bombe du Bon Mot et ses lettres « DE… ».
  bonmot: [bubble(116, 62, 80, -8, { c: W, t: 'DE…' }), i('sparky-bomb', 222, 102, 112, -6, { c: K })],
  pendu: [gallows(164, 80, 122, 0), blanks(244, 144, 100, 0, { c: Y, t: '_A_E' })],
  // La grille de couleurs, dernière ligne trouvée.
  motmystere: [wgrid(198, 98, 136, -6, { rows: ['xyxxg', 'gxyxg', 'ggggg'] })],
  // Deux panneaux d'interdiction : « OUI » et « NON ».
  nioui: [ban(150, 72, 76, -12, { c: RED, t: 'OUI' }), ban(234, 104, 96, 8, { c: RED, t: 'NON' })],
  duel: [i('revolver', 110, 92, 90, -10, { c: K }), i('revolver', 254, 112, 90, 10, { c: K, f: true }), burst(184, 60, 72, -8, { c: O, t: 'PAN !' })],
  // Grille du morpion et jetons du 4 en ligne.
  morpion: [token(116, 60, 40, 0, { c: Y }), ttt(200, 94, 116, -6, { c: K }), token(272, 140, 46, 0, { c: R })],
  sequence: [simon(194, 100, 168, 0, { c: W })],
  couleurs: [word('VERT', 116, 66, 36, -10, { c: R }), word('ROUGE', 206, 100, 48, -6, { c: G }), i('eyeball', 272, 146, 52, 10, { c: B })],
  // La couronne et la coupe du roi.
  roi: [i('jeweled-chalice', 118, 74, 66, -10, { c: C }), i('crown', 212, 88, 128, 6, { c: Y })],
  plusmoins: [card('7', '♦', 160, 92, 110, -8), arrow(242, 64, 44, 0, { c: G }), arrow(250, 136, 44, 180, { c: Y })],
  bus: [i('bus-stop', 116, 64, 58, 0, { c: B }), i('bus', 212, 94, 128, -4, { c: Y })],
  loup: [i('moon', 110, 66, 58, 0, { c: Y }), M('werewolf', O, 0), i('pine-tree', 272, 146, 52, 0, { c: G })],
  roue: [wheel(214, 90, 116, 0)],
  // Le doigt posé sur l'écran et ses ondes.
  doigt: [ripples(204, 94, 136, 0, { c: Y, edge: 0.03 }), i('finger-print', 204, 94, 86, -8, { c: C })],
  outils: [i('swiss-army-knife', 118, 62, 60, -20, { c: RED }), i('toolbox', 212, 96, 118, 0, { c: O })],
};
