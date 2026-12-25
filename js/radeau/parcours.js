// Jeu du radeau : le parcours de la DÉMO (docs/fart-together/PARCOURS.md), construit section par section.
// Les 8 SECTIONS, du départ à la ligne d'arrivée (portique « ARRIVÉE », vidéo P2 80,5 s : « FINISH »).
// Ordre des obstacles : celui de la vidéo, sauf le pendule, déplacé de la section 1 à la section 4 à la demande de
// l'utilisateur (difficulté progressive, SPEC.md §33) et remplacé en section 1 par une croix dans une baie.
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

// Bassins ronds de la section 6 (vidéo P2 23-41 s, SPEC.md §40) : rayon (m ; ≈ 3,5 radeaux de large), où est la croix
// par rapport à la ligne du chemin (m, - = à droite : la ligne, que suit le chenal d'entrée et de sortie, passe à sa gauche,
// comme le radeau de la vidéo) et largeur du chenal qui y entre et en sort (≈ 1,5 radeau). PROVISOIRES.
const BASSIN = { rayon: 5.8, croix: -2, chenal: 4.5 };

// Un bassin rond posé sur une ligne droite : de petites lignes droites dont la largeur et le décalage (`decale`) suivent un
// cercle de rayon R dont le centre est à `centre` m de la ligne (+ = à gauche), sans jamais être plus étroites que le
// chenal (largeur `chenal`, centré sur la ligne) qui y entre et en sort. Longueur totale : 2 R. 2 n morceaux, plus
// serrés aux deux bouts (où le bord du cercle tourne vite).
function bassinRond(R, centre, chenal, numero, n = 7) {
  const h = chenal / 2, out = [];
  let u0 = -R;
  for (let k = 1; k <= 2 * n; k++) {
    const u = -R * Math.cos((Math.PI * k) / (2 * n)), c = Math.sqrt(Math.max(0, R * R - u * u));
    const gauche = Math.max(h, centre + c), droite = Math.min(-h, centre - c);
    out.push({ droit: u - u0, largeur: gauche - droite, decale: (gauche + droite) / 2, ciel: true });
    u0 = u;
  }
  out[0].bassin = numero; // pour retrouver le bassin (parcours.js, plus bas ; chemin.js ne lit pas ce champ)
  return out;
}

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
    // ORDRE DEMANDÉ PAR L'UTILISATEUR (SPEC.md §33, difficulté progressive) : dans la vidéo, le pendule est dans cette
    // ligne droite de 16 m ; chez nous, une seule croix qui tourne, dans une baie creusée à DROITE (la berge gauche ne
    // bouge pas : la section 2 passe à 1,7 m derrière elle) ; la croix est au milieu de l'eau de la baie (§34) : on passe
    // d'un côté ou de l'autre en évitant ses bras. Le pendule est en section 4.
    // Pour revenir à l'ordre de la vidéo : remettre { droit: 16 } à la place des morceaux 7 à 10 et le pendule à S[7] + 8.5.
    { virage: -90, rayon: 4.2 },
    { droit: 4 },                                    // 7 : ligne droite (début)
    { droit: 3, largeur: 13.7, decale: -3.1 },       // 8 : la baie s'ouvre à droite (berge gauche à 3,75 m, sans bouger)
    { droit: 7.3 },                                  // 9 : la croix tourne au milieu de la baie
    { droit: 1.7, largeur: 7.5, decale: 0 },         // 10 : fin de la baie
    { virage: -35, rayon: 5 },
    { droit: 0.5 },
    { virage: 35, rayon: 5 },
    { droit: 1 },
    { virage: 170, rayon: 5 },
    { droit: 3, largeur: 7 },        // 16 : ≈ 2 radeaux dans la vidéo ; 7 m : avec les rouleaux à piques des deux côtés, il reste 1,6 m de jeu
    // ==== SECTION 2 : du point 1 au point 2 (vidéo P1 21-37 s, jeu 20 → 36 s ; SPEC.md §31) ====
    // ---- 2a. Ligne droite du pilon (P1 21-24) : ≈ 2 radeaux, rouleaux à piques des deux côtés. Plus longue que dans la
    // vidéo (≈ 12 m) : plus courte, les virages qui suivent passeraient dans la ligne droite du pendule (section 1).
    // 7,5 m comme les couloirs de la section 1 : à 7 m, avec des rouleaux des deux côtés, un radeau à 4 (hippos sur les
    // côtés) n'aurait que ± 0,5 m de jeu sur 22 m.
    { droit: 3, largeur: 7.5 },      // 17 : le chenal s'élargit un peu après le point 1
    { droit: 19 },                   // 18 : le pilon
    // ---- 2b. Virages serrés (P1 24-28) : ≈ 1,5 à 2 radeaux, à gauche ≈ 90°, à droite ≈ 90° (80° ici, même raison),
    // courte ligne droite, puis un petit S (à droite puis à gauche) qui débouche sur la ligne droite des portes. Piques sur
    // les berges extérieures.
    { virage: 80, rayon: 4, largeur: 7 },    // 19
    { virage: -80, rayon: 4 },               // 20
    { droit: 2 },                            // 21
    { virage: -45, rayon: 4.5 },             // 22
    { virage: 45, rayon: 4.5, largeur: 7.5 }, // 23
    // ---- 2c. Ligne droite des portes (P1 28-31) : ≈ 2 radeaux, rouleaux des deux côtés, deux portes en « Λ » à piques.
    { droit: 15 },                           // 24
    // ---- 2d. Virages serrés puis petit bassin (P1 31-37) : à droite, à gauche autour d'une pointe de plateau, à droite,
    // puis un bassin plus large (≈ 3 radeaux) avec des rochers gris ; point 2 au bout.
    { virage: -60, rayon: 4, largeur: 7 },   // 25
    { virage: 110, rayon: 3.6 },             // 26
    { virage: -50, rayon: 4, largeur: 9 },   // 27
    { droit: 7 },                            // 28 : le bassin, point 2 vers la fin
    // ==== SECTION 3 : du point 2 au point 3 (vidéo P1 37-56 s, jeu 36 → 55 s ; SPEC.md §32) ====
    // ---- 3a. Virage à droite (P1 38) : un gros rocher gris à gauche, puis le haut du toboggan.
    { virage: -60, rayon: 5, largeur: 7.5 }, // 29
    { droit: 3 },                            // 30 : le haut du toboggan (encore plat, le courant commence)
    // ---- 3b. Toboggan (P1 39-46) : ≈ 2,5 radeaux (≈ 2 radeaux entre les pointes des piques, P1 42),
    // rouleaux à piques des deux côtés sauf dans le petit S du bas, courant fort (traînées blanches). Il PLONGE d'abord en tournant un peu à gauche (P1 39-41), puis longue ligne droite en pente
    // plus douce (P1 42-45), puis petit S (gauche puis droite) qui débouche sur le grand bassin (P1 46).
    { virage: 30, rayon: 15, descente: 2, toboggan: true },              // 31 : 7,9 m, pente ≈ 14°
    { droit: 20, descente: 2, toboggan: true },                          // 32 : pente ≈ 6°
    { virage: 40, rayon: 6, descente: 0.4, toboggan: true, largeur: 8 }, // 33 : petit S
    { virage: -40, rayon: 6, descente: 0.4, toboggan: true },            // 34
    // ---- 3c. Grand bassin (P1 47-55) : ≈ 4,5 radeaux, eau calme (pas de toboggan : aucun courant), croix qui tournent,
    // rondins à piques sur l'eau, bornes, rochers ; puis un peu plus étroit (≈ 3,5 radeaux) avec des bouées rouges à
    // piques, petites et grandes ; point 3 au bout.
    { droit: 5, largeur: 14 },               // 35 : le bassin s'ouvre
    { droit: 28 },                           // 36 : les croix
    { droit: 12, largeur: 11 },              // 37 : les bouées, point 3 vers la fin
    // ==== SECTION 4 : du point 3 au point 4 (vidéo P1 56 → P2 0, jeu 55 → 82 s ; SPEC.md §33) ====
    // Partie 1 (§33) : lagune aux îlots et plaques à clous, grande étendue, ligne droite du pendule (ordre demandé),
    // entonnoir où commence le décor du ciel. Partie 2 (§36) : toboggan du ciel, demi-anneaux, point 4.
    // ---- 4a. Lagune aux îlots (P1 56-60) : ≈ 4 radeaux, îlots de sable bordés de turquoise surtout à droite, rouleaux sur
    // la berge droite, bambou seul à gauche, deux plaques à clous qui pivotent sur leur poteau (P1 57-59).
    { droit: 4, largeur: 12 },               // 38 : après le point 3
    { virage: 30, rayon: 12 },               // 39 : léger virage à gauche, un îlot au milieu (on passe d'un côté ou de l'autre)
    { droit: 11 },                           // 40 : les deux plaques à clous, chacune face à un îlot (deux passages en slalom)
    { virage: -40, rayon: 10, largeur: 13 }, // 41 : virage à droite, grand îlot à droite (on passe à gauche)
    // ---- 4b. Grande étendue (P1 60-64) : ≥ 5 radeaux, calme, rouleaux sur les berges, puis elle se resserre.
    { droit: 5, largeur: 17 },               // 42
    { droit: 8 },                            // 43
    { droit: 6, largeur: 7.5 },              // 44 : elle se resserre
    // ---- Ligne droite du PENDULE (ordre demandé, SPEC.md §33 ; pas dans la vidéo ici) : la même que celle de la vidéo
    // (P1 10-13 s) : 16 m, 2,5 radeaux, rouleaux des deux côtés ; on attend devant lui (8,5 m), on passe dessous.
    { droit: 16 },                           // 45
    // ---- 4c. Passage au décor du CIEL (P1 64-66) : les berges s'arrêtent, l'eau s'élargit en entonnoir au bord du vide
    // (piliers de roche, brume en bas) et se resserre en chenal étroit (≈ 1,5 radeau). `ciel` : décor du ciel (pas de sol,
    // PAS DE MUR : un liseré turquoise mince et plat au bord de l'eau ; à côté, on tombe dans le vide = une mort).
    // SPEC.md §37 (retours de l'utilisateur sur ses captures) : le chenal du ciel est PLAT (plus de `descente`) et sans mur.
    // Le courant reste une force de l'eau : `toboggan: 0.25` = un quart du courant des toboggans (`eau.courant.vitesse`,
    // 6,6 m/s → ≈ 1,7 m/s), PROVISOIRE : dans la vidéo, le radeau attend plusieurs secondes à l'intérieur d'un demi-anneau
    // (P1 70-73 s) ; avec tout le courant, il ne pourrait pas s'y arrêter.
    { droit: 10, largeur: 12, toboggan: 0.25, ciel: true },  // 46 : l'entonnoir
    { droit: 9, largeur: 4.5, toboggan: 0.25, ciel: true },  // 47 : il se resserre
    { droit: 14, toboggan: 0.25, ciel: true },               // 48 : début du chenal du ciel, 1er demi-anneau
    // ---- 4d. Chenal du ciel (P1 66-82, SPEC.md §37) : très étroit (≈ 1,5 radeau), presque droit avec de légères courbes,
    // traînées blanches, au moins 4 demi-anneaux couchés à plat qui tournent comme un balai autour d'un axe vertical au
    // milieu du chenal (P1 66-70, 71-74, 75-77, 78-81), puis le virage à gauche du point 4 (≈ 90°, flèches orange sur
    // l'eau, pas de portique vu : P1 82-83). Longueurs PROVISOIRES : ≈ 20 m entre deux anneaux (6 m de
    // rayon, SPEC.md §38 : au moins 5 m d'eau libre entre deux).
    { virage: 25, rayon: 20, toboggan: 0.25, ciel: true },   // 49 : légère courbe à gauche
    { droit: 12, toboggan: 0.25, ciel: true },               // 50 : 2e demi-anneau
    { virage: -35, rayon: 18, toboggan: 0.25, ciel: true },  // 51 : légère courbe à droite
    { droit: 12, toboggan: 0.25, ciel: true },               // 52 : 3e demi-anneau
    { virage: 20, rayon: 20, toboggan: 0.25, ciel: true },   // 53 : légère courbe à gauche
    { droit: 14, toboggan: 0.25, ciel: true },               // 54 : 4e demi-anneau (14 m : l'anneau de 6 m de rayon
                                                             //      s'arrête avant le virage, SPEC.md §38)
    { virage: 90, rayon: 6, toboggan: 0.25, ciel: true },    // 55 : virage à gauche du point 4
    // ==== SECTION 5 : du point 4 au point 5 (vidéo P2 0-20 s, jeu 82 → 103 s ; SPEC.md §39) ====
    // Chenal du ciel, même largeur (≈ 1,5 radeau), sans mur, PLAT et SANS COURANT : la vidéo n'y montre plus de traînées
    // blanches (on en voit au P1 74 s, section 4). Longueurs PROVISOIRES (vidéo : 21 s dont ≈ 3 s d'attente).
    // ---- 5a. S (P2 1-4) avec une porte en « Λ », long virage à gauche avec des barrières (P2 4-12).
    { droit: 4, ciel: true },                                // 56 : sortie du virage du point 4
    { virage: -50, rayon: 7, ciel: true },                   // 57 : S, à droite
    { virage: 50, rayon: 7, ciel: true },                    // 58 : S, à gauche
    { droit: 9, ciel: true },                                // 59 : la porte en « Λ » (P2 3,75 s : on passe entre ses barres)
    { virage: 60, rayon: 9, ciel: true },                    // 60 : long virage à gauche (début)
    { droit: 11, ciel: true },                               // 61 : barrières 1 et 2 (PROVISOIRE : droit, pour que la
                                                             //      barrière ouverte longe le bord)
    { virage: 60, rayon: 9, ciel: true },                    // 62 : long virage à gauche (fin)
    // ---- 5b. Zigzag à angles droits (P2 13-20) : barrière 3, pilon 1 au bout d'une ligne droite, pilon 2, point 5.
    { virage: -90, rayon: 6, ciel: true },                   // 63 : à droite (P2 13 s)
    { droit: 8, ciel: true },                                // 64 : barrière 3 (P2 13,5 s)
    { virage: 90, rayon: 6, ciel: true },                    // 65 : à gauche (P2 14 s)
    { droit: 9, ciel: true },                                // 66 : pilon 1 au bout (P2 15-16 s)
    { virage: -90, rayon: 6, ciel: true },                   // 67 : à droite (P2 17 s)
    { droit: 8, ciel: true },                                // 68 : pilon 2 au bout (P2 18 s)
    { virage: 90, rayon: 6, ciel: true },                    // 69 : à gauche (P2 19 s)
    { droit: 6, ciel: true },                                // 70 : point 5 (flèches, P2 20 s), puis l'entrée du bassin 1
    // ==== SECTION 6 : du point 5 au point 6 (vidéo P2 19-46 s, jeu 103 → 128 s ; SPEC.md §40) ====
    // Chenal du ciel PLAT et SANS COURANT (aucune traînée blanche dans la vidéo : seulement les boucles du sillage), sans
    // mur. Deux bassins ronds (≈ 3,5 radeaux) avec une croix au milieu, reliés par un chenal étroit qui serpente ; à la
    // fin, un élargissement puis le passage entre deux falaises de rochers gris, où est le point 6. Longueurs et angles
    // PROVISOIRES ; le virage à droite (71) et le sens des S sont choisis pour ne pas repasser sur la section 4.
    { virage: -90, rayon: 6, ciel: true },                   // 71 : à droite, vers le bassin 1
    // ---- 6a. Bassin 1 (P2 23-31 s) : on entre par le bas, on fait le tour de la croix par la gauche, on sort en haut à
    // gauche (P2 19,5 s, vue de loin).
    ...bassinRond(BASSIN.rayon, BASSIN.croix, BASSIN.chenal, 1), // 72 à 85
    { virage: 80, rayon: 5, ciel: true },                    // 86 : sortie du bassin 1, vers la gauche (P2 31 s)
    // ---- 6b. Chenal qui serpente (P2 31-35 s), puis bassin 2 (P2 35-41 s), le même que le 1er.
    { virage: -120, rayon: 5, ciel: true },                  // 87 : S, à droite (P2 32-33 s)
    { virage: 40, rayon: 5, ciel: true },                    // 88 : S, à gauche (P2 33-34 s)
    { droit: 3, ciel: true },                                // 89 : entrée du bassin 2 (P2 35 s)
    ...bassinRond(BASSIN.rayon, BASSIN.croix, BASSIN.chenal, 2), // 90 à 103
    // ---- 6c. Sortie du bassin 2 (P2 41-43 s), élargissement et falaises grises (P2 43-46 s), point 6.
    { virage: 60, rayon: 5, ciel: true },                    // 104 : à gauche en sortant du bassin
    { virage: -70, rayon: 6, ciel: true },                   // 105 : à droite (P2 42 s)
    { droit: 5, ciel: true },                                // 106 : vers les falaises (P2 42,5-43 s)
    { droit: 2.5, largeur: 7.5, ciel: true },                // 107 : l'eau s'élargit (≈ 2,5 radeaux, P2 43,5-44 s)
    { droit: 3, ciel: true },                                // 108 : élargissement
    { droit: 1.5, largeur: 6, ciel: true },                  // 109 : se resserre entre les falaises (≈ 2 radeaux, P2 46 s)
    { droit: 4.5, ciel: true, falaises: true },              // 110 : falaises, point 6 (flèches, P2 46,5 s)
    // ==== SECTION 7 : du point 6 au point 7 (vidéo P2 46-66 s, jeu 128 → 148 s ; SPEC.md §41) ====
    // Grand toboggan du ciel (≈ 3 radeaux, sans mur, vide de chaque côté, piliers de roche avec des arbres) : traînées
    // blanches partout (courant des toboggans) et descente, trois grandes courbes (droite P2 49-51, gauche P2 51-55,
    // droite P2 56-60), puis la ligne droite de la balançoire et le resserrement entre deux rochers gris du point 7.
    // Longueurs, rayons, descentes et largeurs PROVISOIRES (vidéo : 21,5 s dont ≈ 2,5 s d'attente devant la balançoire).
    { droit: 5, largeur: 9, toboggan: true, descente: 0.5, ciel: true },  // 111 : l'eau s'élargit, le courant commence (P2 47 s)
    { droit: 12, toboggan: true, descente: 1, ciel: true },               // 112 : rondins roses au bord (P2 47,5-49,5 s)
    { virage: -60, rayon: 22, toboggan: true, descente: 2, ciel: true },  // 113 : à droite, marteau à gauche (P2 49-52 s)
    { droit: 5, toboggan: true, descente: 0.5, ciel: true },              // 114
    { virage: 75, rayon: 22, toboggan: true, descente: 2, ciel: true },   // 115 : à gauche, bouée à droite (P2 52-55 s)
    { droit: 4, toboggan: true, ciel: true },                             // 116
    { virage: -70, rayon: 22, toboggan: true, descente: 2, ciel: true },  // 117 : à droite, bouées (P2 56-60 s)
    // Ligne droite de la balançoire : encore des traînées, mais le radeau de la vidéo l'attend ≈ 2,5 s sans avancer
    // (P2 61-63,5 s : la barre de progression ne bouge pas) ; avec le courant fort des toboggans, un joueur seul qui pète
    // contre le courant avance encore à 5 m/s. Courant faible (un quart, comme le chenal du ciel de la section 4) :
    // PROVISOIRE.
    { droit: 20, toboggan: 0.25, ciel: true, balancoire: true },          // 118 : ligne droite de la balançoire (P2 60-64 s)
    { droit: 2, largeur: 6, toboggan: 0.25, ciel: true },                 // 119 : se resserre entre les rochers (≈ 2 radeaux)
    { droit: 4, toboggan: 0.25, ciel: true, rochers: true },              // 120 : rochers gris, point 7 (P2 65,5 s)
    // ==== SECTION 8 : du point 7 à l'arrivée (vidéo P2 65-81 s, jeu 148 → 163,7 s ; SPEC.md §42) ====
    // Retour au canyon (bambous verts, bande orange, plateaux roses) juste après les rochers du point 7 : chenal large
    // (≈ 4 à 5 radeaux) presque droit avec deux croix, une porte de deux rondins courbés, puis il se resserre (≈ 2 radeaux) :
    // balançoire au goulet, chute, deux marteaux fixes, deuxième balançoire, chenal de ≈ 2,5 radeaux jusqu'au portique
    // d'arrivée. Aucune traînée dans la vidéo : eau calme, sauf la chute (une pente : toboggan, règle du §32). PROVISOIRE.
    { droit: 5, largeur: 14 },                         // 121 : l'eau s'élargit en entrant dans le canyon (P2 66 s)
    { virage: -20, rayon: 30 },                        // 122 : léger virage à droite, croix à gauche (P2 66-68,5 s)
    { droit: 6 },                                      // 123
    { virage: 20, rayon: 30 },                         // 124 : léger virage à gauche, croix à droite près du bord (P2 69-71 s)
    { droit: 8, largeur: 13, porte: true },            // 125 : porte de deux rondins courbés (P2 71,5-73,5 s)
    { droit: 6, largeur: 6 },                          // 126 : le chenal se resserre (≈ 2 radeaux, P2 73,5-74 s)
    { droit: 6, goulet: true },                        // 127 : goulet, balançoire 1 (P2 74-75 s)
    { droit: 9, descente: 2.5, toboggan: true },       // 128 : la chute (P2 75-76 s : le radeau plonge, gerbe d'écume)
    { droit: 18, marteaux: true },                     // 129 : marteaux, balançoire 2 (P2 76-78 s)
    { droit: 4, largeur: 7.5 },                        // 130 : s'élargit (≈ 2,5 radeaux, P2 78,5 s)
    { virage: -15, rayon: 40 },                        // 131 : léger virage à droite (P2 79 s)
    { droit: 22, arrivee: true },                      // 132 : portique d'arrivée (P2 80,5 s), puis le chenal continue
  ],
  depart: 3,             // le radeau est lâché ici (s, m), au milieu du bassin
  titre: 11,             // écran titre : le radeau est posé ici, juste après le portique « DÉPART » (qu'on voit derrière lui)
  portiqueDepart: 8,     // portique « DÉPART » (vidéo : « START », au bout du bassin, devant le radeau au départ)
  // Points de passage déjà construits (s) ; portique = la vidéo en montre un (réponse 6 de l'utilisateur).
  // fleches = où sont les flèches orange par rapport au portique (m, - = avant) : vidéo P1 20-21 s et 36-37 s.
  points: [{ s: 0, nom: 'point 1', portique: true, fleches: -1.5 }, { s: 0, nom: 'point 2', portique: true, fleches: -0.5 },
    { s: 0, nom: 'point 3', portique: true, fleches: -1 },
    { s: 0, nom: 'point 4', portique: false, fleches: 0 }, // s calculés plus bas ; point 4 : flèches sur l'eau, pas de portique vu (P1 82-83 s)
    { s: 0, nom: 'point 5', portique: false, fleches: 0 }, // point 5 : flèches sur l'eau, pas de portique vu (P2 19-20 s)
    { s: 0, nom: 'point 6', portique: false, fleches: 0 }, // point 6 : flèches entre les falaises grises, pas de portique (P2 46,5 s)
    { s: 0, nom: 'point 7', portique: true, fleches: 1 }], // point 7 : portique (panneau vu de loin, P2 60-64 s) et flèches après les rochers (P2 65,5 s)
  fleches: [],           // flèches orange sur l'eau (s) : juste après le départ et à chaque point (calculées plus bas)
  arrivee: 0,            // ligne d'arrivée (s), sous le portique « ARRIVÉE », calculée plus bas
  obstacles: [],         // rempli plus bas (il faut connaître les s de chaque morceau)
};

// Début (s) de chaque morceau, pour placer les obstacles par rapport aux virages.
const S = [];
PARCOURS.chenal.reduce((s, m, i) => { S[i] = s; return s + ((m.droit != null ? m.droit : (Math.abs(m.virage) * Math.PI * m.rayon) / 180)); }, 0);
const fin = (i) => S[i + 1];
const milieu = (i) => (S[i] + S[i + 1]) / 2;

PARCOURS.points[0].s = fin(15) + 2;               // juste après le long virage, dans la ligne droite du point 1
PARCOURS.points[1].s = S[28] + 5;                 // vers le bout du petit bassin (vidéo P1 37 s)
PARCOURS.points[2].s = S[37] + 12;                  // au bout du grand bassin, après les bouées (vidéo P1 55-56 s)
PARCOURS.points[3].s = S[55] + 2;                   // à l'entrée du virage à gauche (vidéo P1 82-83 s)
PARCOURS.points[4].s = S[70] + 3;                   // après le dernier virage à gauche du zigzag (vidéo P2 19-20 s)
const B1 = PARCOURS.chenal.findIndex((m) => m.bassin === 1), B2 = PARCOURS.chenal.findIndex((m) => m.bassin === 2);
const FAL = PARCOURS.chenal.findIndex((m) => m.falaises);
PARCOURS.points[5].s = S[FAL] + 1.5;                // entre les deux falaises grises (vidéo P2 46,5 s)
const BAL = PARCOURS.chenal.findIndex((m) => m.balancoire), ROC = PARCOURS.chenal.findIndex((m) => m.rochers);
PARCOURS.points[6].s = S[ROC] + 1.5;                // entre les deux rochers gris (vidéo P2 65,5 s)
PARCOURS.fleches = [S[2] + 0.5, ...PARCOURS.points.map((p) => p.s + p.fleches)];
const ARR = PARCOURS.chenal.findIndex((m) => m.arrivee);
PARCOURS.arrivee = S[ARR] + 12;                     // PROVISOIRE : portique d'arrivée, puis 10 m de chenal (P2 81 s : il continue)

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
  // Ligne droite du pendule de la vidéo (P1 10-13 s) : chez nous, une croix qui tourne dans la baie (ordre demandé,
  // SPEC.md §33). Retour de l'utilisateur (§34) : « beaucoup trop de côté, aucun challenge » → moyeu AU MILIEU de l'eau
  // de la baie (le décalage du milieu de l'eau, -3,1 m) : on passe d'un côté ou de l'autre en évitant ses bras. À gauche,
  // entre ses bras et les rouleaux, il faut passer entre deux bras : un joueur seul qui part au hasard réussit ≈ 1 fois
  // sur 2 (pilote automatique : 11 sur 20). À droite, bien plus dur : la baie se referme juste après la croix, il faut
  // tourner court derrière ses bras (pilote automatique : 0 sur 20). Vitesse et sens inchangés (20°/s, sens -1).
  { type: 'croix', s: S[9] + 3.6, d: -3.1, sens: -1 },
  { type: 'rouleau', cote: 1, de: S[7], a: fin(10) },
  { type: 'rouleau', cote: -1, de: S[7] + 1, a: fin(7) - 0.3 },
  // S droite puis gauche avec des bouées rouges à piques (vidéo P1 12-16 s), rouleaux à droite, un rocher dans l'angle
  // gauche. Placés en slalom : les piques font éclater le radeau, il reste donc toujours au moins 1 m de jeu pour le centre
  // du radeau, hippos compris (3,9 m de large quand deux hippos sont sur les côtés).
  { type: 'bouee', s: fin(10) + 0.5, cote: 1, bord: 1.2, taille: 'petite' },
  { type: 'bouee', s: milieu(11), d: 1.9, taille: 'moyenne' },           // on passe à droite
  { type: 'rocher', s: S[13] + 0.3, cote: 1, bord: 0.1, taille: 0.9 },
  { type: 'bouee', s: fin(14) - 0.3, d: -1.8, taille: 'moyenne' },      // puis à gauche
  { type: 'rouleau', cote: -1, de: S[12], a: fin(13) - 0.8 },
  { type: 'bouee', s: S[15] + 3.5, cote: 1, bord: 1.0, taille: 'petite' },
  // Long virage à gauche (vidéo P1 17-20 s) : piques sur la berge extérieure, un rocher à l'intérieur, une borne orange.
  { type: 'rouleau', cote: -1, de: S[15] + 1, a: fin(15) - 1 },
  { type: 'rocher', s: S[15] + 6, cote: 1, bord: 0.4, taille: 1.2 },
  { type: 'borne', s: fin(15) - 4, cote: -1, bord: 1.6 },
  // Ligne droite du point 1 et du pilon (vidéo P1 21-24 s) : rouleaux sur les deux berges, un peu après le portique.
  { type: 'rouleau', cote: 1, de: PARCOURS.points[0].s + 3, a: fin(18) },
  { type: 'rouleau', cote: -1, de: PARCOURS.points[0].s + 3, a: fin(18) },
  // ==== SECTION 2 ====
  // 2a. Pilon (vidéo P1 22-24 s) : il descend jusqu'à l'eau et remonte ; on passe dessous quand il est en haut.
  { type: 'pilon', s: PARCOURS.points[0].s + 9 },
  // 2b. Virages serrés : rouleaux sur les berges extérieures.
  { type: 'rouleau', cote: -1, de: S[19] + 0.5, a: fin(19) - 0.3 },   // extérieur du virage à gauche
  { type: 'rouleau', cote: 1, de: S[20] + 0.3, a: fin(22) - 0.5 },    // extérieur des virages à droite
  { type: 'rouleau', cote: -1, de: S[23] + 0.5, a: fin(23) },         // extérieur du virage à gauche
  // 2c. Ligne droite des portes (vidéo P1 28-31 s) : deux portes en « Λ » qui basculent, rouleaux des deux côtés.
  { type: 'rouleau', cote: 1, de: S[24], a: fin(24) },
  { type: 'rouleau', cote: -1, de: S[24], a: fin(24) },
  { type: 'porte', s: S[24] + 4 },
  { type: 'porte', s: S[24] + 11, phase: 90 },  // droite un quart de période après la première
  // 2d. Virages serrés (rouleaux à l'extérieur), petit bassin avec des rochers gris à gauche (vidéo P1 34-37 s).
  { type: 'rouleau', cote: 1, de: S[25] + 0.5, a: fin(25) },
  { type: 'rouleau', cote: -1, de: S[26] + 0.5, a: fin(26) - 0.5 },
  { type: 'rouleau', cote: 1, de: S[27] + 0.5, a: fin(27) - 1 },
  { type: 'rocher', s: PARCOURS.points[1].s - 2.5, cote: 1, bord: 0.6, taille: 1.3 },
  { type: 'rocher', s: PARCOURS.points[1].s + 2.5, cote: 1, bord: 0.3, taille: 1.6 },
  // ==== SECTION 3 ====
  // 3a. Virage à droite : gros rocher gris à gauche (extérieur), vidéo P1 38 s.
  { type: 'rocher', s: milieu(29) + 0.5, cote: 1, bord: 0.4, taille: 1.6 },
  // 3b. Toboggan : rouleaux à piques des deux côtés, du haut de la pente jusqu'au bout de la ligne droite (vidéo P1
  // 39-46 s) ; le petit S du bas n'en a pas (berges de bambou seulement, vidéo P1 46-47 s).
  { type: 'rouleau', cote: 1, de: S[31], a: fin(32) },
  { type: 'rouleau', cote: -1, de: S[31], a: fin(32) },
  // 3c. Grand bassin (vidéo P1 47-52 s) : trois croix qui tournent, en quinconce (gauche, droite, gauche : vidéo P1 48,
  // 50 et 52 s), chacune laissant un passage d'au moins 6 m de l'autre côté, espacées de 10 m pour avoir le temps de
  // changer de côté ; rochers gris au bord, bornes près des berges, rondins à piques posés en biais près des berges,
  // rouleaux sur une partie des berges.
  { type: 'rocher', s: S[35] + 2.5, cote: 1, bord: 0.9, taille: 1.4 },
  { type: 'borne', s: S[36] + 1, cote: -1, bord: 1.2 },
  { type: 'croix', s: S[36] + 5, d: 3, sens: 1 },                      // on passe à droite
  { type: 'rouleau', cote: 1, de: S[36] + 6, a: S[36] + 10 },
  { type: 'rocher', s: S[36] + 9.5, cote: -1, bord: 0.4, taille: 1.3 },
  { type: 'croix', s: S[36] + 15, d: -3, sens: -1, phase: 45 },        // on passe à gauche
  { type: 'rondin', s: S[36] + 19.5, cote: -1, bord: 1.5, angle: 25 },
  { type: 'borne', s: S[36] + 20, cote: 1, bord: 1.2 },
  { type: 'croix', s: S[36] + 25, d: 3.2, sens: 1, phase: 20 },        // on passe à droite
  // Bouées rouges à piques, petites et grandes (vidéo P1 52-55 s), en slalom : on passe entre elles.
  { type: 'bouee', s: S[37] + 2.5, d: 3.3, taille: 'grande' },          // on passe à droite
  { type: 'rondin', s: S[37] + 1.5, cote: -1, bord: 0.7, angle: 15, longueur: 2.6 },
  { type: 'bouee', s: S[37] + 6.5, d: -3, taille: 'grande' },          // à gauche
  { type: 'bouee', s: S[37] + 10, d: 4.2, taille: 'petite' },          // entre les deux petites
  { type: 'bouee', s: S[37] + 10, d: -2.6, taille: 'petite' },
  // ==== SECTION 4, partie 1 ====
  // 4a. Lagune (vidéo P1 56-60 s) : îlots de sable bordés de turquoise, surtout à droite ; rouleaux sur la berge droite,
  // bambou seul à gauche. long = dans le sens du chenal, large = en travers (m).
  { type: 'ilot', s: S[38] + 3, d: -3.4, long: 3.6, large: 2.6 },                 // petit îlot à droite (P1 57 s)
  { type: 'ilot', s: S[39] + 3.5, d: -2, long: 4.6, large: 2.6, angle: 10 },      // au milieu à droite : on passe à gauche
  // Deux plaques à clous (P1 57-59 s), chacune au bord d'un passage resserré par un îlot : plaque ouverte = passage fermé.
  // La première (à gauche) laisse passer à gauche de l'îlot A ; la seconde (à droite), 8 m plus loin, à droite de l'îlot B.
  { type: 'ilot', s: S[40] + 1.5, d: -2.9, long: 4, large: 4.6 },                 // îlot A (à droite)
  { type: 'plaque', s: S[40] + 1.5, cote: 1, bord: 0.5 },
  { type: 'ilot', s: S[40] + 9.5, d: 2.9, long: 4, large: 4.6 },                  // îlot B (à gauche)
  { type: 'plaque', s: S[40] + 9.5, cote: -1, bord: 0.5, phase: -240 }, // en retard de 6,7 s sur la 1re : un joueur seul enchaîne, à 4 on attend entre les deux
  { type: 'rouleau', cote: -1, de: S[38] + 0.5, a: S[40] - 1 },
  { type: 'rouleau', cote: -1, de: S[40] + 11.5, a: fin(43) },
  { type: 'ilot', s: S[42] + 0.5, d: -4.3, long: 5, large: 3.4, angle: -15 },     // grand îlot à droite (P1 59-60 s) : on passe à gauche
  // 4b. Grande étendue (P1 60-64 s) : calme, rouleaux sur les deux berges.
  { type: 'rouleau', cote: 1, de: S[41] + 1, a: fin(44) },
  { type: 'rouleau', cote: -1, de: S[44], a: fin(44) },
  // Ligne droite du pendule (ordre demandé, SPEC.md §33) : comme dans la vidéo P1 10-13 s, rouleaux des deux côtés.
  { type: 'pendule', s: S[45] + 8.5 },   // 8,5 m de ligne droite avant (on y attend le bon moment), 7,5 m après
  { type: 'rouleau', cote: 1, de: S[45], a: fin(45) },
  { type: 'rouleau', cote: -1, de: S[45], a: fin(45) },
  // 4d. Chenal du ciel (vidéo P1 66-81 s, SPEC.md §37) : 4 demi-anneaux couchés à plat, axe au milieu du chenal, qui
  // tournent dans le sens des aiguilles d'une montre vu du dessus (le seul vu dans la vidéo), décalés d'un quart de tour.
  { type: 'anneau', s: S[48] + 8 },
  { type: 'anneau', s: S[50] + 6, phase: 90 },
  { type: 'anneau', s: S[52] + 6, phase: 180 },
  { type: 'anneau', s: S[54] + 6, phase: 270 },
  // ==== SECTION 5 (vidéo P2 0-20 s, SPEC.md §39) ====
  // 5a. Porte en « Λ » dans le S (P2 1-4 s) : la même que celles de la section 2, une seule ici.
  // Amplitude propre (`porte.section5` de config.js, SPEC.md §43) : plus dure que celles du début.
  { type: 'porte', s: S[59] + 4.5, modele: 'section5' },
  // Barrières (P2 4-14 s) : rondins roses à piques suspendus en travers, à hauteur des hippos, qui pivotent autour d'un bout
  // au bord de l'eau. Les deux premières ont leur pivot de part et d'autre (1re à gauche, 2e à droite) et s'ouvrent en même
  // temps (P2 10,4-12,4 s) ; la 3e (P2 13,5 s) s'ouvre ≈ 6 s plus tard (temps PROVISOIRE pour aller de l'une à l'autre).
  { type: 'barriere', s: S[61] + 3, cote: 1 },
  { type: 'barriere', s: S[61] + 7, cote: -1 },
  { type: 'barriere', s: S[64] + 4, cote: 1, phase: -216 },
  // 5b. Pilons au bout des lignes droites du zigzag, juste avant le virage (P2 15-16 et 18 s) : les mêmes qu'en section 2
  // (poteaux du ciel : pieds turquoise au bord de l'eau) ; le 2e en haut ≈ 4 s après le 1er (PROVISOIRE).
  { type: 'pilon', s: fin(66) - 1 },
  { type: 'pilon', s: fin(68) - 1, phase: -120 },
  // ==== SECTION 6 (vidéo P2 19-46 s, SPEC.md §40) ====
  // Une croix au milieu de chaque bassin (la même qu'en section 3). Elle tourne dans le sens des aiguilles d'une montre vu
  // du dessus (vidéo P2 22,5-24,8 et 39,5-41,5 s : sens = -1 ici) : à gauche de la croix, ses bras avancent avec le
  // radeau, qui fait le tour entre deux bras (P2 23-31 s). Le 2e bassin : décalée d'un huitième de tour (PROVISOIRE).
  { type: 'croix', s: S[B1] + BASSIN.rayon, d: BASSIN.croix, sens: -1 },
  { type: 'croix', s: S[B2] + BASSIN.rayon, d: BASSIN.croix, sens: -1, phase: 45 },
  // Falaises de rochers gris de part et d'autre du passage du point 6 (P2 43-47 s) : elles poussent sans tuer.
  { type: 'falaise', s: S[FAL] + 1, cote: 1 },
  { type: 'falaise', s: S[FAL] + 1, cote: -1 },
  // ==== SECTION 7 (vidéo P2 46-66 s, SPEC.md §41) ====
  // 7a. Deux rondins roses à piques couchés en biais au bord (P2 47,5-49,5 s), à moitié au-dessus du vide, leur bout dans
  // l'eau vers l'aval (ils resserrent le chenal), le gauche un peu avant le droit ; fixes (aucun mouvement vu).
  { type: 'rondin', s: S[112] + 5, cote: 1, bord: 0.5, angle: -30, longueur: 4 },
  { type: 'rondin', s: S[112] + 8, cote: -1, bord: 0.5, angle: 30, longueur: 4 },
  // 7b. Grand marteau à gauche, à l'extérieur du virage à droite (P2 49,6-52 s) : fixe (voir config.obstacles.marteau).
  { type: 'marteau', s: S[113] + 14, cote: 1 },
  // 7c. Grosses bouées rouges à piques (P2 52-60 s) : à droite (extérieur du virage à gauche), à gauche (extérieur du
  // virage à droite), puis à droite au bout du toboggan ; fixes (aucun mouvement vu).
  { type: 'bouee', s: S[115] + 18, cote: -1, bord: 2, taille: 'grande' },
  { type: 'bouee', s: S[117] + 10, cote: 1, bord: 2, taille: 'grande' },
  { type: 'bouee', s: S[117] + 24, cote: -1, bord: 2.2, taille: 'grande' },
  // 7d. Barre à piques en balançoire (P2 60-64 s) : la même que le pendule (barre en travers, deux longs bras orange, elle
  // descend vers l'eau et remonte d'avant en arrière). Dans la vidéo, le radeau l'attend ≈ 2,5 s, puis passe dessous.
  { type: 'pendule', s: S[BAL] + 13, modele: 'balancoire' },  // 13 m de ligne droite avant : on freine en sortant du toboggan, puis on attend
  // 7e. Rochers gris de part et d'autre du passage du point 7 (P2 64-66 s) : les mêmes falaises qu'au point 6.
  { type: 'falaise', s: S[ROC] + 1, cote: 1 },
  { type: 'falaise', s: S[ROC] + 1, cote: -1 },
  // ==== SECTION 8 (vidéo P2 65-81 s, SPEC.md §42) ====
  // 8a. Deux croix qui tournent au ras de l'eau (P2 66-71 s), sens des aiguilles d'une montre vu du dessus (P2 66,4-70,2 s) :
  // la première à gauche (on passe à sa droite), la deuxième à droite, ses bras frôlent la berge (les « balayeurs » de
  // PARCOURS.md : P2 70-72 s, la même croix vue de près). Bras de 4,15 m : à 2,4 m du milieu, ≈ 5,2 m libres de l'autre côté.
  { type: 'croix', s: S[122] + 5, d: 2.4, sens: -1 },
  { type: 'croix', s: S[124] + 5, d: -2.4, sens: -1, phase: 45 },
  // 8b. Porte de deux rondins roses à piques courbés, posés sur l'eau de part et d'autre du milieu (P2 71,5-73,5 s) : leurs
  // bouts sont plus près du milieu que leur milieu (« ( ) »), ≈ 1,5 radeau entre les deux (P2 73,5 s : ≈ 60 cm de chaque
  // côté du radeau) ; fixes (aucun mouvement vu). Axes à ± 2,75 m : on passe à ± 0,6 m du milieu (à ± 2,45 m : ± 0,25 m).
  { type: 'rondin', s: S[125] + 4, d: 2.75, courbe: 0.4, longueur: 4.5 },
  { type: 'rondin', s: S[125] + 4, d: -2.75, courbe: -0.4, longueur: 4.5 },
  // 8c. Balançoire 1 au goulet, juste avant la chute (P2 74-75 s : barre rose à piques en travers, bras orange) : le
  // même objet que le pendule. Le radeau de la vidéo passe dessous.
  { type: 'pendule', s: S[127] + 3, modele: 'balancoire' },
  // 8d. Deux marteaux, FIXES (aucun mouvement vu, P2 75,7-77,4 s) : sombre à piques à gauche (au-delà du bord, à hauteur
  // des hippos, manche qui monte vers le chenal), gris à droite (posé sur la falaise, au-delà de la berge, manche penché
  // vers l'extérieur). Tous deux hors d'atteinte du radeau (la berge l'arrête avant) : décor tant qu'on ne sait pas s'ils bougent.
  { type: 'marteau', s: S[129] + 4, cote: 1, modele: 'sombre' },
  { type: 'marteau', s: S[129] + 7, cote: -1, modele: 'gris' },
  // 8e. Balançoire 2 (P2 77,4-78,1 s), la même ; puis le portique d'arrivée (niveaux.js).
  { type: 'pendule', s: S[129] + 15, modele: 'balancoire' },
];
