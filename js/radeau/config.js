// Jeu du radeau (3D) : TOUS les réglages sont ici, pour pouvoir les ajuster sans toucher au reste du code.
// Unités : mètres, secondes, kilogrammes, newtons. Après une modification : node scripts/gen-sw.mjs, puis recharger
// la page du jeu (#/radeau). Le panneau de mesures de la page (en haut à droite) montre l'effet des réglages.

export const CONFIG = {
  // ---------- Physique générale (moteur Rapier) ----------
  physique: {
    pasFixe: 1 / 60,      // pas de temps FIXE de la physique : 60 calculs par seconde, quelle que soit la vitesse de l'écran
    sousPasMax: 5,        // au plus 5 calculs par image : si l'écran rame, le jeu ralentit au lieu de « sauter »
    rattrapageMax: 0.25,  // après une longue pause (onglet caché), on ne rattrape pas plus de 0,25 s
    gravite: 9.81,        // gravité (m/s², vers le bas)
    iterations: 4,        // précision des contacts (plus = plus précis, mais plus lent)
  },

  // ---------- Le radeau (boudin gonflable rond + plancher) ----------
  radeau: {
    rayon: 1.5,           // rayon extérieur, boudin compris (m)
    rayonBoudin: 0.32,    // épaisseur du boudin (rayon du « tube », m) : le radeau fait 2 × 0,32 = 0,64 m de haut
    masse: 120,           // masse du radeau seul (kg) ; chaque joueur ajoutera joueurs.masse
    frottement: 0.4,      // frottement contre les murs et le sol (0 = savon, 1 = caoutchouc)
    rebond: 0.15,         // rebond contre les murs et le sol (0 = mou, 1 = super-balle)
    amortissementAir: 0.02,     // freinage dans l'air (déplacement)
    amortissementAirRotation: 0.1, // freinage dans l'air (rotation)
    depart: { x: 0, y: 6, z: -14 }, // le radeau est lâché d'ici (m) : 6 m au-dessus de l'eau
    inclinaisonDepart: 0, // inclinaison au départ (degrés) ; « Relâcher » l'incline au hasard jusqu'à relacherInclinaison
    relacherInclinaison: 35,
  },

  // ---------- L'eau (flottaison d'Archimède + freinage) ----------
  eau: {
    niveau: 0,            // hauteur de la surface de l'eau (m)
    densite: 1000,        // masse volumique de l'eau (kg/m³) : plus = le radeau flotte plus haut
    // La poussée est mesurée en plusieurs points sous le radeau : 1 au centre + un anneau de points sous le boudin.
    pointsFlottaison: 12,
    amortissement: 0.5,   // freinage des secousses verticales et du roulis (0 = rebondit sans fin, 1 = s'arrête net)
    traineeDeplacement: 0.6, // freinage du radeau qui glisse sur l'eau (par seconde) : plus = il s'arrête plus vite
    traineeRotation: 1.2, // freinage du radeau qui tourne sur l'eau (par seconde)
    ploufVitesse: 2,      // vitesse de chute (m/s) au-delà de laquelle l'arrivée dans l'eau fait « plouf »
    courant: { x: 0, z: 0 }, // courant de l'eau (m/s) — pas encore utilisé (niveaux à venir)
  },

  // ---------- Les joueurs (pas encore de gameplay : valeurs prévues, à régler) ----------
  joueurs: {
    max: 4,               // 1 à 4 joueurs sur le radeau
    masse: 60,            // masse d'un personnage (kg), ajoutée au radeau — pas encore utilisé
    glisse: 0,            // vitesse à laquelle un personnage glisse autour du bord — pas encore utilisé
  },

  // ---------- Les pets (pas encore de gameplay) ----------
  pets: {
    force: 0,             // poussée d'un pet (N) — pas encore utilisé, à régler quand le bouton sera branché
  },

  // ---------- Caméra (derrière et au-dessus du radeau, comme dans le jeu de référence) ----------
  camera: {
    champ: 55,            // angle de vue (degrés)
    distance: 9,          // distance derrière le radeau (m)
    hauteur: 5.5,         // hauteur au-dessus du radeau (m)
    viseeDevant: 3,       // la caméra regarde un peu devant le radeau (m)
    souplesse: 3,         // vitesse à laquelle la caméra suit (plus = plus raide)
  },

  // ---------- Affichage (pensé pour les vieilles télés) ----------
  rendu: {
    resolutionMax: 1.5,   // densité de pixels maximale (1 = pixels de l'écran, 2 = écran « Retina »)
    resolutionMin: 0.5,   // jamais en dessous (l'image devient floue)
    imagesMin: 40,        // sous 40 images/s pendant 1 s, la résolution baisse d'un cran
    brouillard: [45, 140], // le décor s'efface entre 45 et 140 m (moins de choses à dessiner, profondeur)
  },
};
