// Jeu du radeau : le parcours de la DÉMO (docs/fart-together/PARCOURS.md), construit section par section.
// Pour l'instant : SECTION 1 seulement (du départ au point de passage 1), puis une ligne droite et une arrivée
// PROVISOIRE (le reste du parcours viendra section par section, après validation de l'utilisateur).
//
// TOUT ce fichier est PROVISOIRE : la vidéo ne donne ni les mètres, ni les angles exacts. Les formes (virages, largeurs en
// radeaux, place des obstacles) sont relevées sur la vidéo (PARCOURS.md, section 1) ; les longueurs sont réglées pour qu'un
// bon groupe de 4 mette à peu près le temps du record (20 s jusqu'au point 1) avec NOTRE physique (SPEC.md §29).
// Le radeau fait 3 m de large : « 2,5 radeaux » = 7,5 m.
//
// Repère du chemin (js/radeau/chemin.js) : s = distance le long du milieu du chenal (m), d = décalage sur le côté (m,
// + = à gauche quand on avance, - = à droite). Virage + = à gauche, - = à droite (degrés).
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
    { droit: 3, largeur: 7 },        // ≈ 2 radeaux dans la vidéo ; 7 m : avec les rouleaux à piques des deux côtés, il reste 1,6 m de jeu
    { droit: 18 },
  ],
  depart: 3,             // le radeau est lâché ici (s, m), au milieu du bassin
  titre: 11,             // écran titre : le radeau est posé ici, juste après le portique « DÉPART » (qu'on voit derrière lui)
  portiqueDepart: 8,     // portique « DÉPART » (vidéo : « START », au bout du bassin, devant le radeau au départ)
  // Points de passage déjà construits (s) ; portique = la vidéo en montre un (réponse 6 de l'utilisateur).
  points: [{ s: 0, nom: 'point 1', portique: true }],  // s calculé plus bas (fin du long virage + 2 m)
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
PARCOURS.fleches = [S[2] + 0.5, PARCOURS.points[0].s + 1.5];
PARCOURS.arrivee = PARCOURS.points[0].s + 14;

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
  // Ligne droite du point 1 (vidéo P1 21-22 s) : rouleaux sur les deux berges, un peu après le portique.
  { type: 'rouleau', cote: 1, de: PARCOURS.points[0].s + 3, a: PARCOURS.arrivee + 2 },
  { type: 'rouleau', cote: -1, de: PARCOURS.points[0].s + 3, a: PARCOURS.arrivee + 2 },
];
