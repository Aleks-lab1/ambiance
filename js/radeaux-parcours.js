// La course des radeaux : LES PARCOURS (tracé, obstacles, points de passage, couleurs et décor de chacun). Des nombres et des
// couleurs seulement : la logique est dans radeaux-core.js (`course(id)`), le dessin dans radeaux-art.js.
//
// Un parcours = { id, nom, niveau, mot (phrase courte), largeur (au départ, m), morceaux (voir js/radeau/chemin.js), points(S),
//   arrivee(S), obstacles(S), couleurs, decor }. S[i] = distance (m) du début du morceau i.
// Repères pour placer un obstacle : le radeau fait 1,6 m de rayon, 1,87 m avec les hippos (ils éclatent aussi sur les piques) ;
//   d = décalage depuis le milieu du chenal (+ = à gauche). À côté d'une bouée, il faut 2,6 m entre elle et le milieu du radeau ;
//   une croix balaie 5,6 m (compté pareil) ; un demi-anneau, on l'attend au milieu. Tout est PROVISOIRE, réglé au pilote automatique :
//   `node tests/outils/parcours-radeaux.mjs` après chaque changement (temps, éclatements, chenal qui se croise).
import { CONFIG as C3D } from './radeau/config.js';
import { PARCOURS_FOUS } from './radeaux-fous.js';

const K = C3D.couleurs;

/** Le parcours d'origine, celui qu'on joue si rien n'est choisi. */
export const PARCOURS_DEFAUT = 'canyon';
export const NIVEAUX = ['Facile', 'Moyen', 'Difficile', 'Très difficile'];

export const PARCOURS = [
  {
    id: 'plage', nom: 'La plage', niveau: 0, mot: 'Court et large, parfait pour apprendre',
    largeur: 10,
    morceaux: [
      { droit: 14 },                                 // 0 : bassin de départ
      { droit: 10 },                                 // 1
      { virage: 45, rayon: 20, largeur: 12 },        // 2
      { droit: 26, largeur: 12 },                    // 3 : bancs de sable, une bouée
      { virage: -60, rayon: 18, largeur: 9 },        // 4
      { droit: 8 },                                  // 5 : point 1
      { droit: 20, toboggan: 0.4 },                  // 6 : petit courant, deux bouées
      { virage: -45, rayon: 18, toboggan: 0.4 },     // 7
      { droit: 6, largeur: 14 },                     // 8
      { droit: 20, largeur: 14 },                    // 9 : croix, large passage à gauche
      { droit: 8, largeur: 10 },                     // 10 : point 2
      { virage: 60, rayon: 16 },                     // 11
      { droit: 28, largeur: 12 },                    // 12 : petit rondin qui va et vient, deux bouées
      { droit: 16, largeur: 9 },                     // 13 : arrivée
    ],
    points: (S) => [S[5] + 4, S[10] + 4],
    arrivee: (S) => S[13] + 5,
    obstacles: (S) => [
      { type: 'ilot', s: S[3] + 5, d: 0, long: 4.4, large: 2.6 },
      { type: 'bouee', s: S[3] + 14, d: 3.2 },
      { type: 'ilot', s: S[3] + 22, d: -4, long: 4.4, large: 3 },
      { type: 'bouee', s: S[6] + 5, d: -2.4 },
      { type: 'bouee', s: S[6] + 16, d: 2.4 },
      { type: 'croix', s: S[9] + 9, d: -2.4, vitesse: 16, sens: 1 },
      { type: 'rondin', s: S[12] + 9, longueur: 2.2, periode: 12 },
      { type: 'bouee', s: S[12] + 19, d: -2.6 },
      { type: 'bouee', s: S[12] + 27, d: 2.6 },
    ],
    couleurs: {
      sol: '#ffd98c', bord: '#e9b765', eau: '#25b9e0', eauBord: '#5fdcee', berge: '#fff3d0', bergeNoeud: '#ff7f6b',
      ilotBord: '#fff1c4', ilotSable: '#f7c873', rocher: '#b79a7c', feuillage: ['#2f9e5b', '#57c46e'], tronc: '#a8713f', accent: '#ff6b6b', clair: '#fffaf0', herbe: '#6fbf5a',
    },
    decor: [['palmier', 0.36], ['parasol', 0.2], ['serviette', 0.16], ['rocher', 0.12], ['etoile', 0.16]],
  },
  {
    id: 'canyon', nom: 'Le canyon', niveau: 1, mot: 'Un peu de tout : slalom, toboggans, portes',
    largeur: 9,
    // Le premier parcours (décembre 2026) : ses chiffres ont servi à régler tout le jeu, ne pas y toucher sans raison.
    // Les obstacles sont ceux du radeau 3D qui se lisent bien de dessus (choix de l'utilisateur) ; le pendule devient un
    // rondin à piques qui va et vient d'une berge à l'autre.
    morceaux: [
      { droit: 14, largeur: 9 },                     // 0 : bassin de départ
      { droit: 6, largeur: 9 },                      // 1
      { virage: 30, rayon: 16 },                     // 2 : à gauche
      { droit: 22 },                                 // 3 : slalom de 3 bouées
      { virage: -30, rayon: 16, largeur: 7.5 },      // 4 : à droite
      { droit: 14 },                                 // 5 : couloir de rouleaux à piques des deux côtés
      { droit: 8 },                                  // 6 : point 1
      { droit: 4, largeur: 9, toboggan: 0.5 },       // 7 : toboggan (le courant emporte le radeau)
      { virage: -35, rayon: 18, toboggan: 0.5 },     // 8
      { droit: 22, toboggan: 0.5 },                  // 9 : deux bouées dans le courant
      { virage: 35, rayon: 18, toboggan: 0.5 },      // 10
      { droit: 6, largeur: 12 },                     // 11 : grand bassin calme
      { droit: 18, largeur: 12 },                    // 12 : croix qui tourne
      { droit: 8, largeur: 7.5 },                    // 13 : point 2
      { droit: 6, largeur: 12 },                     // 14 : lagune
      { droit: 22, largeur: 12 },                    // 15 : îlots et plaques à clous
      { droit: 6, largeur: 10 },                     // 16
      { droit: 14, largeur: 10 },                    // 17 : rondin qui va et vient
      { virage: 30, rayon: 18, largeur: 7.5 },       // 18
      { droit: 8 },                                  // 19 : point 3
      { droit: 4, largeur: 8 },                      // 20
      { droit: 16, largeur: 8 },                     // 21 : demi-anneau qui tourne
      { droit: 6, largeur: 7 },                      // 22
      { droit: 24, largeur: 7 },                     // 23 : deux portes de barrières (on attend entre les deux)
      { virage: -30, rayon: 18, largeur: 8, toboggan: 0.5 }, // 24 : sprint final
      { droit: 18, toboggan: 0.5 },                  // 25 : deux bouées
      { droit: 16, largeur: 9 },                     // 26 : arrivée, puis eau calme
    ],
    points: (S) => [S[6] + 4, S[13] + 4, S[19] + 4],
    arrivee: (S) => S[26] + 5,
    obstacles: (S) => [
      // Section 1 : slalom de bouées (2,3 m libres à côté de chaque bouée), couloir de rouleaux (2,6 m libres au milieu).
      { type: 'bouee', s: S[3] + 2, d: 2 },
      { type: 'bouee', s: S[3] + 11, d: -2 },
      { type: 'bouee', s: S[3] + 20, d: 2 },
      { type: 'rouleaux', s0: S[5] + 1, s1: S[5] + 13, cote: 1 },
      { type: 'rouleaux', s0: S[5] + 1, s1: S[5] + 13, cote: -1 },
      // Section 2 : deux bouées dans le courant, puis une croix décalée à droite dans le grand bassin (on passe à gauche
      // en longeant le bord, ou entre deux bras au bon moment).
      { type: 'bouee', s: S[9] + 4, d: 2.4 },
      { type: 'bouee', s: S[9] + 18, d: -2.4 },
      { type: 'croix', s: S[12] + 9, d: -2.4, vitesse: 20, sens: 1 },
      // Section 3 : lagune (îlots qui poussent, plaques à clous en face : on se faufile), puis le rondin qui va et vient.
      { type: 'ilot', s: S[15] + 3, d: -3.6, long: 4.2, large: 3.6 },
      { type: 'plaque', s: S[15] + 3, cote: 1 },
      { type: 'ilot', s: S[15] + 13, d: 3.6, long: 4.2, large: 3.6 },
      { type: 'plaque', s: S[15] + 13, cote: -1, phase: -240 },
      { type: 'ilot', s: S[15] + 20, d: -4.6, long: 3.4, large: 2.4 },
      { type: 'rondin', s: S[17] + 7, longueur: 4, periode: 9 },
      // Section 4 : demi-anneau (on attend au milieu que l'arc passe derrière), deux portes de barrières, bouées du sprint final.
      { type: 'anneau', s: S[21] + 8, d: 0, vitesse: 30, sens: 1 },
      { type: 'barriere', s: S[23] + 4 },
      { type: 'barriere', s: S[23] + 16, phase: -150 },
      { type: 'bouee', s: S[25] + 3, d: -2 },
      { type: 'bouee', s: S[25] + 13, d: 2 },
    ],
    couleurs: {
      sol: K.decor.sol, bord: null, eau: K.eau.eau, eauBord: K.eau.bord, berge: K.decor.bambou, bergeNoeud: K.decor.bambouNoeud,
      ilotBord: K.obstacles.ilotBord, ilotSable: K.obstacles.ilotSable, rocher: K.decor.rocher, feuillage: K.decor.feuillage, tronc: K.decor.tronc,
      accent: K.decor.falaiseDessus, clair: K.decor.falaises[2], herbe: K.decor.herbe,
    },
    decor: [['arbre', 0.45], ['rocher', 0.25], ['buisson', 0.15], ['plateau', 0.15]],
  },
  {
    id: 'jungle', nom: 'La jungle', niveau: 1, mot: 'Du courant partout et de grands virages',
    largeur: 9,
    morceaux: [
      { droit: 14 },                                 // 0 : bassin de départ
      { droit: 4, toboggan: 0.4 },                   // 1 : la rivière emporte le radeau
      { virage: 60, rayon: 15, toboggan: 0.5 },      // 2
      { droit: 20, toboggan: 0.5 },                  // 3 : deux bouées
      { virage: -110, rayon: 14, toboggan: 0.5 },    // 4 : grand virage à droite
      { droit: 18, toboggan: 0.5 },                  // 5 : rouleaux à gauche, puis à droite
      { virage: 80, rayon: 14, toboggan: 0.5 },      // 6
      { droit: 10 },                                 // 7 : point 1 (eau calme)
      { droit: 14, largeur: 10 },                    // 8 : tronc qui va et vient
      { droit: 4, largeur: 9, toboggan: 0.6 },       // 9
      { virage: 60, rayon: 15, toboggan: 0.6 },      // 10
      { droit: 30, toboggan: 0.6 },                  // 11 : slalom de 3 bouées dans le courant
      { virage: -120, rayon: 14, toboggan: 0.6 },    // 12
      { droit: 12 },                                 // 13 : point 2 (eau calme)
      { droit: 6, largeur: 12 },                     // 14
      { droit: 20, largeur: 12 },                    // 15 : îlots de mousse et plaques à clous
      { virage: 70, rayon: 15, largeur: 9, toboggan: 0.5 }, // 16
      { droit: 18, toboggan: 0.5 },                  // 17 : couloir de rouleaux
      { droit: 10 },                                 // 18 : point 3 (eau calme)
      { virage: -50, rayon: 18, toboggan: 0.7 },     // 19 : la grande descente
      { droit: 34, toboggan: 0.7 },                  // 20 : trois bouées
      { droit: 16 },                                 // 21 : arrivée
    ],
    points: (S) => [S[7] + 5, S[13] + 6, S[18] + 5],
    arrivee: (S) => S[21] + 5,
    obstacles: (S) => [
      { type: 'bouee', s: S[3] + 5, d: 2.3 },
      { type: 'bouee', s: S[3] + 17, d: -2.3 },
      { type: 'rouleaux', s0: S[5] + 1, s1: S[5] + 7, cote: 1 },
      { type: 'rouleaux', s0: S[5] + 11, s1: S[5] + 17, cote: -1 },
      { type: 'rondin', s: S[8] + 8, longueur: 3, periode: 10 },
      { type: 'bouee', s: S[11] + 4, d: -2.3 },
      { type: 'bouee', s: S[11] + 15, d: 2.3 },
      { type: 'bouee', s: S[11] + 26, d: -2.3 },
      { type: 'ilot', s: S[15] + 3, d: 3.6, long: 4.4, large: 3.4 },
      { type: 'plaque', s: S[15] + 3, cote: -1 },
      { type: 'ilot', s: S[15] + 13, d: -3.6, long: 4.4, large: 3.4 },
      { type: 'plaque', s: S[15] + 13, cote: 1, phase: -240 },
      { type: 'rouleaux', s0: S[17] + 3, s1: S[17] + 15, cote: 1 },
      { type: 'rouleaux', s0: S[17] + 3, s1: S[17] + 15, cote: -1 },
      { type: 'bouee', s: S[20] + 5, d: 2.4 },
      { type: 'bouee', s: S[20] + 17, d: -2.4 },
      { type: 'bouee', s: S[20] + 29, d: 2.4 },
    ],
    couleurs: {
      sol: '#8ccb5e', bord: '#5f9b3f', eau: '#2ba7b8', eauBord: '#57cbd0', berge: '#a9744a', bergeNoeud: '#7a4f30',
      ilotBord: '#4f8f45', ilotSable: '#7cbf57', rocher: '#7f8a7a', feuillage: ['#2f8f4a', '#4fb35d'], tronc: '#7a4f30', accent: '#ff5fa2', clair: '#ffd84d', herbe: '#3f9d4b',
    },
    decor: [['arbre', 0.36], ['palmier', 0.2], ['fougere', 0.22], ['fleur', 0.14], ['rocher', 0.08]],
  },
  {
    id: 'banquise', nom: 'La banquise', niveau: 2, mot: 'Glaçons à contourner, anneau à attendre',
    largeur: 10,
    morceaux: [
      { droit: 14 },                                 // 0 : bassin de départ
      { droit: 6, largeur: 12 },                     // 1
      { droit: 28, largeur: 12 },                    // 2 : champ de glaçons
      { virage: -40, rayon: 18, largeur: 10 },       // 3
      { droit: 16 },                                 // 4 : rondin qui va et vient
      { droit: 8, largeur: 8 },                      // 5 : point 1
      { droit: 18 },                                 // 6 : demi-anneau
      { virage: 60, rayon: 16 },                     // 7
      { droit: 20, largeur: 11 },                    // 8 : passage entre les glaçons, une plaque à clous
      { droit: 8, largeur: 9 },                      // 9 : point 2
      { droit: 4, largeur: 9, toboggan: 0.5 },       // 10 : toboggan de glace
      { virage: 40, rayon: 20, toboggan: 0.5 },      // 11
      { droit: 22, toboggan: 0.5 },                  // 12 : deux bouées
      { virage: -60, rayon: 18, toboggan: 0.5 },     // 13
      { droit: 6, largeur: 13 },                     // 14
      { droit: 32, largeur: 13 },                    // 15 : deux croix, une de chaque côté
      { droit: 8, largeur: 9 },                      // 16 : point 3
      { virage: -45, rayon: 16, largeur: 10 },       // 17
      { droit: 32, largeur: 11 },                    // 18 : deux rondins, l'un puis l'autre
      { droit: 16, largeur: 9 },                     // 19 : arrivée
    ],
    points: (S) => [S[5] + 4, S[9] + 4, S[16] + 4],
    arrivee: (S) => S[19] + 5,
    obstacles: (S) => [
      { type: 'ilot', s: S[2] + 3, d: 3.4, long: 4, large: 3.8 },
      { type: 'ilot', s: S[2] + 11, d: -2.6, long: 4.4, large: 3.6 },
      { type: 'bouee', s: S[2] + 17, d: 4 },
      { type: 'ilot', s: S[2] + 23, d: 2.4, long: 4.4, large: 3.6 },
      { type: 'rondin', s: S[4] + 8, longueur: 3, periode: 10 },
      { type: 'anneau', s: S[6] + 10, d: 0, vitesse: 30, sens: 1 },
      { type: 'ilot', s: S[8] + 6, d: 3, long: 4.2, large: 3.4 },
      { type: 'plaque', s: S[8] + 6, cote: -1 },
      { type: 'ilot', s: S[8] + 16, d: -3, long: 4.2, large: 3.4 },
      { type: 'bouee', s: S[12] + 5, d: -2.4 },
      { type: 'bouee', s: S[12] + 18, d: 2.4 },
      { type: 'croix', s: S[15] + 8, d: -2.6, vitesse: 20, sens: 1 },
      { type: 'croix', s: S[15] + 24, d: 2.6, vitesse: 20, sens: -1, phase: 45 },
      { type: 'rondin', s: S[18] + 8, longueur: 3.6, periode: 10 },
      { type: 'rondin', s: S[18] + 22, longueur: 3.6, periode: 9, phase: 120 },
    ],
    couleurs: {
      sol: '#e6f3fb', bord: '#b9d9ec', eau: '#2f8fd6', eauBord: '#66b9ee', berge: '#ffffff', bergeNoeud: '#a6d3ec',
      ilotBord: '#bfe4f7', ilotSable: '#f6fcff', rocher: '#8fa6b8', feuillage: ['#2f7f78', '#4ba598'], tronc: '#7b6a5c', accent: '#8fd0f0', clair: '#ffffff', herbe: '#9ccbe0',
    },
    decor: [['sapin', 0.4], ['glace', 0.24], ['congere', 0.2], ['igloo', 0.06], ['rocher', 0.1]],
  },
  {
    id: 'volcan', nom: 'Le volcan', niveau: 3, mot: 'Des piques et de la lave, pour les experts',
    largeur: 9,
    morceaux: [
      { droit: 14 },                                 // 0 : bassin de départ
      { droit: 4, largeur: 9 },                      // 1
      { droit: 16 },                                 // 2 : porte de barrières (lente)
      { virage: 45, rayon: 15 },                     // 3
      { droit: 6, largeur: 14.5 },                   // 4
      { droit: 18 },                                 // 5 : grande croix à droite, large passage libre à gauche (28 décembre 2026 : au milieu d'un chenal de 11,5 m, elle n'en laissait aucun)
      { virage: -90, rayon: 14, largeur: 8 },        // 6
      { droit: 8 },                                  // 7 : point 1
      { droit: 4, largeur: 8.6, toboggan: 0.5 },     // 8
      { droit: 30, toboggan: 0.6 },                  // 9 : slalom serré dans le courant
      { virage: 60, rayon: 16, toboggan: 0.5 },      // 10
      { droit: 6, largeur: 12 },                     // 11
      { droit: 24, largeur: 12 },                    // 12 : rochers et plaques à clous
      { droit: 8, largeur: 8 },                      // 13 : point 2
      { virage: 45, rayon: 15 },                     // 14
      { droit: 18, largeur: 9 },                     // 15 : quart d'anneau, lent (28 décembre 2026 : un demi-anneau rapide auparavant)
      { droit: 6, largeur: 9 },                      // 16
      { droit: 24 },                                 // 17 : deux portes de barrières
      { droit: 8 },                                  // 18 : point 3
      { virage: -90, rayon: 15, largeur: 12 },       // 19
      { droit: 34, largeur: 14.5 },                  // 20 : rondin, puis croix à gauche (large passage à droite)
      { droit: 8, largeur: 8.6 },                    // 21 : point 4
      { droit: 4, toboggan: 0.6 },                   // 22
      { virage: 30, rayon: 18, toboggan: 0.7 },      // 23 : la coulée finale
      { droit: 32, toboggan: 0.7 },                  // 24 : trois bouées
      { droit: 16, largeur: 9 },                     // 25 : arrivée
    ],
    points: (S) => [S[7] + 4, S[13] + 4, S[18] + 4, S[21] + 4],
    arrivee: (S) => S[25] + 5,
    obstacles: (S) => [
      { type: 'barriere', s: S[2] + 8, periode: 13 },
      { type: 'croix', s: S[5] + 9, d: -3.4, vitesse: 16, sens: 1 },
      { type: 'bouee', s: S[9] + 5, d: 2.1 },
      { type: 'bouee', s: S[9] + 15, d: -2.1 },
      { type: 'bouee', s: S[9] + 25, d: 2.1 },
      { type: 'ilot', s: S[12] + 4, d: -3.6, long: 4.2, large: 3.6 },
      { type: 'plaque', s: S[12] + 4, cote: 1 },
      { type: 'bouee', s: S[12] + 10, d: 0 },
      { type: 'ilot', s: S[12] + 17, d: 3.6, long: 4.2, large: 3.6 },
      { type: 'plaque', s: S[12] + 17, cote: -1, phase: -200 },
      { type: 'anneau', s: S[15] + 9, d: 0, vitesse: 20, sens: -1, arc: 90 },
      { type: 'barriere', s: S[17] + 4, periode: 12 },
      { type: 'barriere', s: S[17] + 17, phase: -150, periode: 12 },
      { type: 'rondin', s: S[20] + 7, longueur: 3.6, periode: 10 },
      { type: 'croix', s: S[20] + 24, d: 3, vitesse: 16, sens: -1 },
      { type: 'bouee', s: S[24] + 4, d: -2.2 },
      { type: 'bouee', s: S[24] + 16, d: 2.2 },
      { type: 'bouee', s: S[24] + 28, d: -2.2 },
    ],
    couleurs: {
      sol: '#c98a7a', bord: '#8f5148', eau: '#2f9fd0', eauBord: '#5cc4e6', berge: '#5d4650', bergeNoeud: '#ff9a3d',
      ilotBord: '#4b3a44', ilotSable: '#75606a', rocher: '#5d4650', feuillage: ['#7a5148', '#9a6a5a'], tronc: '#4b3a34', accent: '#ff7a2e', clair: '#ffd24a', herbe: '#8a5c50',
    },
    decor: [['rocher', 0.42], ['lave', 0.24], ['souche', 0.18], ['cratere', 0.16]],
  },
  ...PARCOURS_FOUS,
].sort((a, b) => a.niveau - b.niveau); // du plus facile au plus dur (l'ordre des cartes)

const PAR_ID = new Map(PARCOURS.map((p) => [p.id, p]));
/** Ce téléphone connaît-il ce parcours ? (Non : son appli est plus ancienne que celle de l'hôte.) */
export const parcoursConnu = (id) => PAR_ID.has(id);
/** Le parcours `id`, ou celui d'origine si l'id est inconnu (ancienne sauvegarde). */
export const parcoursDe = (id) => PAR_ID.get(id) || PAR_ID.get(PARCOURS_DEFAUT);
/** Choix du chef : un parcours, ou « hasard ». */
export const choixValide = (id) => id === 'hasard' || PAR_ID.has(id);
/** Un parcours au hasard, jamais celui de la course d'avant. */
export function auHasard(avant) {
  const l = PARCOURS.filter((p) => p.id !== avant);
  return l[Math.floor(Math.random() * l.length)].id;
}
