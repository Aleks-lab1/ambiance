// Jeu du radeau : le parcours de la DÉMO (docs/fart-together/PARCOURS.md), construit section par section.
// Pour l'instant : SECTIONS 1 à 3 (du départ au point de passage 3), puis une ligne droite et une arrivée PROVISOIRE (le
// reste du parcours viendra section par section, après validation de l'utilisateur).
//
// TOUT ce fichier est PROVISOIRE : la vidéo ne donne ni les mètres, ni les angles exacts. Les formes (virages, largeurs en
// radeaux, place des obstacles) sont relevées sur la vidéo (PARCOURS.md, section 1) ; les longueurs sont réglées pour qu'un
// bon groupe de 4 mette à peu près le temps du record (20 s jusqu'au point 1) avec NOTRE physique (SPEC.md §29).
// Le radeau fait 3 m de large : « 2,5 radeaux » = 7,5 m.
//
// Repère du chemin (js/radeau/chemin.js) : s = distance le long du milieu du chenal (m), d = décalage sur le côté (m,
// + = à gauche quand on avance, - = à droite). Virage + = à gauche, - = à droite (degrés).
// Pentes et courant (règle de l'utilisateur, SPEC.md §32) : `descente` = de combien l'eau descend sur le morceau (m) ;
// `toboggan: true` = l'eau y coule (courant : config.eau.courant) ; sans `toboggan`, eau calme (aucun courant).
// Obstacles : soit `d` (décalage depuis le milieu), soit `cote` (+1 gauche, -1 droite) et `bord` (distance du centre de
// l'obstacle à la berge, m). Tailles, couleurs et mouvements de chaque sorte d'obstacle : config.js (bloc `obstacles`).

export const PARCOURS = {
  nom: 'Démo : le canyon',
  largeurDepart: 12,     // bassin de départ : ≈ 4 radeaux (vidéo P1 0-2 s)
  chenal: [
    // ---- 1a. Bassin de départ (P1 0-2 s) : large, eau calme, poteaux de bambou dans l'eau, portique « DÉPART » au bout.
    { droit: 9, largeur: 12 },
    { droit: 2.5, largeur: 7.5 },    // il se resserre après le portique
    // ---- 1b. Couloir à piques (P1 3-8 s) : ≈ 2,5 radeaux, flèches, rouleaux à piques, virage à gauche puis à droite (S),
    // ligne droite, deux poteaux sombres à piques comme une porte.
    { droit: 3.5 },
    { virage: 90, rayon: 4.2 },
    { virage: -90, rayon: 4.2 },
    { droit: 4.5 },
    // ---- 1c. Canyon sinueux (P1 9-20 s) : virage à droite autour d'un rocher, ligne droite du pendule, S droite puis
    // gauche (bouées), long virage à gauche (≈ 180°), ligne droite du point 1 (≈ 2 radeaux).
    { virage: -90, rayon: 4.2 },
    { droit: 16 },                   // le pendule balance dans le sens du chenal : on attend devant lui, puis on passe dessous
    { virage: -35, rayon: 5 },
    { droit: 0.5 },
    { virage: 35, rayon: 5 },
    { droit: 1 },
    { virage: 170, rayon: 5 },
    { droit: 3, largeur: 7 },        // 13 : ≈ 2 radeaux dans la vidéo ; 7 m : avec les rouleaux à piques des deux côtés, il reste 1,6 m de jeu
    // ==== SECTION 2 : du point 1 au point 2 (vidéo P1 21-37 s, jeu 20 → 36 s ; SPEC.md §31) ====
    // ---- 2a. Ligne droite du pilon (P1 21-24) : ≈ 2 radeaux, rouleaux à piques des deux côtés. Plus longue que dans la
    // vidéo (≈ 12 m) : plus courte, les virages qui suivent passeraient dans la ligne droite du pendule (section 1).
    // 7,5 m comme les couloirs de la section 1 : à 7 m, avec des rouleaux des deux côtés, un radeau à 4 (hippos sur les
    // côtés) n'aurait que ± 0,5 m de jeu sur 22 m.
    { droit: 3, largeur: 7.5 },      // 14 : le chenal s'élargit un peu après le point 1
    { droit: 19 },                   // 15 : le pilon
    // ---- 2b. Virages serrés (P1 24-28) : ≈ 1,5 à 2 radeaux, à gauche ≈ 90°, à droite ≈ 90° (80° ici, même raison),
    // courte ligne droite, puis un petit S (à droite puis à gauche) qui débouche sur la ligne droite des portes. Piques sur
    // les berges extérieures.
    { virage: 80, rayon: 4, largeur: 7 },    // 16
    { virage: -80, rayon: 4 },               // 17
    { droit: 2 },                            // 18
    { virage: -45, rayon: 4.5 },             // 19
    { virage: 45, rayon: 4.5, largeur: 7.5 }, // 20
    // ---- 2c. Ligne droite des portes (P1 28-31) : ≈ 2 radeaux, rouleaux des deux côtés, deux portes en « Λ » à piques.
    { droit: 15 },                           // 21
    // ---- 2d. Virages serrés puis petit bassin (P1 31-37) : à droite, à gauche autour d'une pointe de plateau, à droite,
    // puis un bassin plus large (≈ 3 radeaux) avec des rochers gris ; point 2 au bout.
    { virage: -60, rayon: 4, largeur: 7 },   // 22
    { virage: 110, rayon: 3.6 },             // 23
    { virage: -50, rayon: 4, largeur: 9 },   // 24
    { droit: 7 },                            // 25 : le bassin, point 2 vers la fin
    // ==== SECTION 3 : du point 2 au point 3 (vidéo P1 37-56 s, jeu 36 → 55 s ; SPEC.md §32) ====
    // ---- 3a. Virage à droite (P1 38) : un gros rocher gris à gauche, puis le haut du toboggan.
    { virage: -60, rayon: 5, largeur: 7.5 }, // 26
    { droit: 3 },                            // 27 : le haut du toboggan (encore plat, le courant commence)
    // ---- 3b. Toboggan (P1 39-46) : ≈ 2,5 radeaux (≈ 2 radeaux entre les pointes des piques, P1 42),
    // rouleaux à piques des deux côtés sauf dans le petit S du bas, courant fort (traînées blanches). Il PLONGE d'abord en tournant un peu à gauche (P1 39-41), puis longue ligne droite en pente
    // plus douce (P1 42-45), puis petit S (gauche puis droite) qui débouche sur le grand bassin (P1 46).
    { virage: 30, rayon: 15, descente: 2, toboggan: true },              // 28 : 7,9 m, pente ≈ 14°
    { droit: 20, descente: 2, toboggan: true },                          // 29 : pente ≈ 6°
    { virage: 40, rayon: 6, descente: 0.4, toboggan: true, largeur: 8 }, // 30 : petit S
    { virage: -40, rayon: 6, descente: 0.4, toboggan: true },            // 31
    // ---- 3c. Grand bassin (P1 47-55) : ≈ 4,5 radeaux, eau calme (pas de toboggan : aucun courant), croix qui tournent,
    // rondins à piques sur l'eau, bornes, rochers ; puis un peu plus étroit (≈ 3,5 radeaux) avec des bouées rouges à
    // piques, petites et grandes ; point 3 au bout.
    { droit: 5, largeur: 14 },               // 32 : le bassin s'ouvre
    { droit: 28 },                           // 33 : les croix
    { droit: 12, largeur: 11 },              // 34 : les bouées, point 3 vers la fin
    { droit: 16, largeur: 8 },               // 35 : PROVISOIRE, jusqu'à l'arrivée provisoire (la section 4 viendra ici)
  ],
  depart: 3,             // le radeau est lâché ici (s, m), au milieu du bassin
  titre: 11,             // écran titre : le radeau est posé ici, juste après le portique « DÉPART » (qu'on voit derrière lui)
  portiqueDepart: 8,     // portique « DÉPART » (vidéo : « START », au bout du bassin, devant le radeau au départ)
  // Points de passage déjà construits (s) ; portique = la vidéo en montre un (réponse 6 de l'utilisateur).
  // fleches = où sont les flèches orange par rapport au portique (m, - = avant) : vidéo P1 20-21 s et 36-37 s.
  points: [{ s: 0, nom: 'point 1', portique: true, fleches: -1.5 }, { s: 0, nom: 'point 2', portique: true, fleches: -0.5 },
    { s: 0, nom: 'point 3', portique: true, fleches: -1 }], // s calculés plus bas
  fleches: [],           // flèches orange sur l'eau (s) : juste après le départ et à chaque point (calculées plus bas)
  arrivee: 0,            // PROVISOIRE : fin de la partie construite (s), calculée plus bas
  obstacles: [],         // rempli plus bas (il faut connaître les s de chaque morceau)
};

// Début (s) de chaque morceau, pour placer les obstacles par rapport aux virages.
const S = [];
PARCOURS.chenal.reduce((s, m, i) => { S[i] = s; return s + (m.droit ?? (Math.abs(m.virage) * Math.PI * m.rayon) / 180); }, 0);
const fin = (i) => S[i + 1];
const milieu = (i) => (S[i] + S[i + 1]) / 2;

PARCOURS.points[0].s = fin(12) + 2;               // juste après le long virage, dans la ligne droite du point 1
PARCOURS.points[1].s = S[25] + 5;                 // vers le bout du petit bassin (vidéo P1 37 s)
PARCOURS.points[2].s = S[34] + 12;                  // au bout du grand bassin, après les bouées (vidéo P1 55-56 s)
PARCOURS.fleches = [S[2] + 0.5, ...PARCOURS.points.map((p) => p.s + p.fleches)];
PARCOURS.arrivee = PARCOURS.points[2].s + 14;

PARCOURS.obstacles = [
  // 1a. Poteaux de bambou plantés dans l'eau du bassin (vidéo P1 0-2 s) : 3 gros à droite, 3 plus fins à gauche.
  { type: 'bambouEau', s: 4.6, cote: -1, bord: 0.9 }, { type: 'bambouEau', s: 5.6, cote: -1, bord: 1.4 }, { type: 'bambouEau', s: 6.6, cote: -1, bord: 0.8 },
  { type: 'bambouEau', s: 6.2, cote: 1, bord: 0.7, fin: true }, { type: 'bambouEau', s: 6.9, cote: 1, bord: 1.1, fin: true }, { type: 'bambouEau', s: 7.5, cote: 1, bord: 0.6, fin: true },
  // 1b. Rouleaux à piques le long des berges : des deux côtés dans les lignes droites, sur la berge extérieure des virages.
  { type: 'rouleau', cote: 1, de: S[2] + 0.5, a: fin(2) },
  { type: 'rouleau', cote: -1, de: S[2] + 0.5, a: fin(3) - 1 },     // ligne droite puis extérieur du virage à gauche
  { type: 'rouleau', cote: 1, de: S[4] + 1, a: fin(4) },            // extérieur du virage à droite
  { type: 'rouleau', cote: 1, de: S[5], a: fin(5) - 1.6 },
  { type: 'rouleau', cote: -1, de: S[5], a: fin(5) - 1.6 },
  // Fin de la ligne droite : deux poteaux sombres à piques, un de chaque côté (vidéo P1 8 s).
  { type: 'poteauPiques', s: fin(5) - 0.6, cote: 1, bord: 0.55 },
  { type: 'poteauPiques', s: fin(5) - 0.6, cote: -1, bord: 0.55 },
  // 1c. Virage à droite autour d'un rocher gris posé dans l'angle (vidéo P1 9-10 s), rouleaux sur la berge extérieure.
  { type: 'rocher', s: milieu(6), cote: -1, bord: 0.5, taille: 1.4 },
  { type: 'rouleau', cote: 1, de: S[6] + 0.5, a: fin(6) },
  // Ligne droite du pendule (vidéo P1 10-13 s) : rondin à piques en travers du chenal, au bout de deux longs bras, qui
  // balance d'avant en arrière ; on passe dessous quand il est haut.
  { type: 'pendule', s: S[7] + 8.5 },   // 8,5 m de ligne droite avant (on y attend le bon moment), 7,5 m après
  { type: 'rouleau', cote: 1, de: S[7], a: fin(7) },
  { type: 'rouleau', cote: -1, de: S[7] + 2.5, a: fin(7) },
  // S droite puis gauche avec des bouées rouges à piques (vidéo P1 12-16 s), rouleaux à droite, un rocher dans l'angle
  // gauche. Placés en slalom : les piques font éclater le radeau, il reste donc toujours au moins 1 m de jeu pour le centre
  // du radeau, hippos compris (3,9 m de large quand deux hippos sont sur les côtés).
  { type: 'bouee', s: fin(7) + 0.5, cote: 1, bord: 1.2, taille: 'petite' },
  { type: 'bouee', s: milieu(8), d: 1.9, taille: 'moyenne' },           // on passe à droite
  { type: 'rocher', s: S[10] + 0.3, cote: 1, bord: 0.1, taille: 0.9 },
  { type: 'bouee', s: fin(11) - 0.3, d: -1.8, taille: 'moyenne' },      // puis à gauche
  { type: 'rouleau', cote: -1, de: S[9], a: fin(10) - 0.8 },
  { type: 'bouee', s: S[12] + 3.5, cote: 1, bord: 1.0, taille: 'petite' },
  // Long virage à gauche (vidéo P1 17-20 s) : piques sur la berge extérieure, un rocher à l'intérieur, une borne orange.
  { type: 'rouleau', cote: -1, de: S[12] + 1, a: fin(12) - 1 },
  { type: 'rocher', s: S[12] + 6, cote: 1, bord: 0.4, taille: 1.2 },
  { type: 'borne', s: fin(12) - 4, cote: -1, bord: 1.6 },
  // Ligne droite du point 1 et du pilon (vidéo P1 21-24 s) : rouleaux sur les deux berges, un peu après le portique.
  { type: 'rouleau', cote: 1, de: PARCOURS.points[0].s + 3, a: fin(15) },
  { type: 'rouleau', cote: -1, de: PARCOURS.points[0].s + 3, a: fin(15) },
  // ==== SECTION 2 ====
  // 2a. Pilon (vidéo P1 22-24 s) : il descend jusqu'à l'eau et remonte ; on passe dessous quand il est en haut.
  { type: 'pilon', s: PARCOURS.points[0].s + 9 },
  // 2b. Virages serrés : rouleaux sur les berges extérieures.
  { type: 'rouleau', cote: -1, de: S[16] + 0.5, a: fin(16) - 0.3 },   // extérieur du virage à gauche
  { type: 'rouleau', cote: 1, de: S[17] + 0.3, a: fin(19) - 0.5 },    // extérieur des virages à droite
  { type: 'rouleau', cote: -1, de: S[20] + 0.5, a: fin(20) },         // extérieur du virage à gauche
  // 2c. Ligne droite des portes (vidéo P1 28-31 s) : deux portes en « Λ » qui basculent, rouleaux des deux côtés.
  { type: 'rouleau', cote: 1, de: S[21], a: fin(21) },
  { type: 'rouleau', cote: -1, de: S[21], a: fin(21) },
  { type: 'porte', s: S[21] + 4 },
  { type: 'porte', s: S[21] + 11, phase: 90 },  // droite un quart de période après la première
  // 2d. Virages serrés (rouleaux à l'extérieur), petit bassin avec des rochers gris à gauche (vidéo P1 34-37 s).
  { type: 'rouleau', cote: 1, de: S[22] + 0.5, a: fin(22) },
  { type: 'rouleau', cote: -1, de: S[23] + 0.5, a: fin(23) - 0.5 },
  { type: 'rouleau', cote: 1, de: S[24] + 0.5, a: fin(24) - 1 },
  { type: 'rocher', s: PARCOURS.points[1].s - 2.5, cote: 1, bord: 0.6, taille: 1.3 },
  { type: 'rocher', s: PARCOURS.points[1].s + 2.5, cote: 1, bord: 0.3, taille: 1.6 },
  // ==== SECTION 3 ====
  // 3a. Virage à droite : gros rocher gris à gauche (extérieur), vidéo P1 38 s.
  { type: 'rocher', s: milieu(26) + 0.5, cote: 1, bord: 0.4, taille: 1.6 },
  // 3b. Toboggan : rouleaux à piques des deux côtés, du haut de la pente jusqu'au bout de la ligne droite (vidéo P1
  // 39-46 s) ; le petit S du bas n'en a pas (berges de bambou seulement, vidéo P1 46-47 s).
  { type: 'rouleau', cote: 1, de: S[28], a: fin(29) },
  { type: 'rouleau', cote: -1, de: S[28], a: fin(29) },
  // 3c. Grand bassin (vidéo P1 47-52 s) : trois croix qui tournent, en quinconce (gauche, droite, gauche : vidéo P1 48,
  // 50 et 52 s), chacune laissant un passage d'au moins 6 m de l'autre côté, espacées de 10 m pour avoir le temps de
  // changer de côté ; rochers gris au bord, bornes près des berges, rondins à piques posés en biais près des berges,
  // rouleaux sur une partie des berges.
  { type: 'rocher', s: S[32] + 2.5, cote: 1, bord: 0.9, taille: 1.4 },
  { type: 'borne', s: S[33] + 1, cote: -1, bord: 1.2 },
  { type: 'croix', s: S[33] + 5, d: 3, sens: 1 },                      // on passe à droite
  { type: 'rouleau', cote: 1, de: S[33] + 6, a: S[33] + 10 },
  { type: 'rocher', s: S[33] + 9.5, cote: -1, bord: 0.4, taille: 1.3 },
  { type: 'croix', s: S[33] + 15, d: -3, sens: -1, phase: 45 },        // on passe à gauche
  { type: 'rondin', s: S[33] + 19.5, cote: -1, bord: 1.5, angle: 25 },
  { type: 'borne', s: S[33] + 20, cote: 1, bord: 1.2 },
  { type: 'croix', s: S[33] + 25, d: 3.2, sens: 1, phase: 20 },        // on passe à droite
  // Bouées rouges à piques, petites et grandes (vidéo P1 52-55 s), en slalom : on passe entre elles.
  { type: 'bouee', s: S[34] + 2.5, d: 3.3, taille: 'grande' },          // on passe à droite
  { type: 'rondin', s: S[34] + 1.5, cote: -1, bord: 0.7, angle: 15, longueur: 2.6 },
  { type: 'bouee', s: S[34] + 6.5, d: -3, taille: 'grande' },          // à gauche
  { type: 'bouee', s: S[34] + 10, d: 4.2, taille: 'petite' },          // entre les deux petites
  { type: 'bouee', s: S[34] + 10, d: -2.6, taille: 'petite' },
];
