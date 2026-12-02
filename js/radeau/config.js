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

  // ---------- Les joueurs (règles : SPEC.md §15, §16 et §17) ----------
  // 1 à 4 joueurs sur le même radeau, répartis autour du bord au départ. Chacun est tourné vers le centre et GLISSE le
  // long du bord avec le joystick : gauche / droite = vers SA gauche / SA droite. Il peut s'arrêter à n'importe quel angle.
  joueurs: {
    max: 4,               // 1 à 4 joueurs sur le radeau (nombre choisi au lancement)
    vitesseGlisse: 2.5,   // PROVISOIRE : vitesse de glisse le long du bord, joystick à fond (m/s)
    zoneMorte: 0.2,       // PROVISOIRE : sous 20 % de course du joystick (gauche/droite), le joueur ne bouge pas
    masse: 60,            // PROVISOIRE : poids d'un joueur (kg), ajouté à la masse du radeau à sa place (0 = il ne pèse rien)
    seTraversent: true,   // PROVISOIRE : les joueurs se traversent en glissant (false = ils se bloquent l'un l'autre)
    largeur: 0.8,         // PROVISOIRE : place prise par un joueur sur le bord (m) — sert seulement si seTraversent = false
    // Une couleur par joueur (couleurs mesurées sur les 4 personnages des références, SPEC.md §2) ; formes simples.
    couleurs: ['#86b030', '#256370', '#d07e4c', '#484236'],
  },

  // ---------- Commandes (SPEC.md §17) ----------
  // Une manette par joueur (Gamepad API, dans l'ordre où elles sont branchées) : le joystick gauche (gauche/droite) fait
  // glisser, un bouton fait péter. Clavier de secours : touches par joueur (le nom de la touche, en minuscules pour les
  // lettres, ou son code, ex. « Numpad4 »). Sur un écran tactile, le joystick et le bouton à l'écran pilotent le joueur 1.
  commandes: {
    manette: { axe: 0, boutonPet: 0, zoneMorte: 0.2 }, // axe 0 = joystick gauche horizontal ; bouton 0 = A (Xbox) / croix (PlayStation)
    clavier: [
      { gauche: ['q'], droite: ['d'], pet: [' '] },                   // joueur 1 : Q / D + Espace
      { gauche: ['ArrowLeft'], droite: ['ArrowRight'], pet: ['Enter'] }, // joueur 2 : flèches gauche / droite + Entrée
      { gauche: ['f'], droite: ['h'], pet: ['g'] },                   // joueur 3 : F / H + G
      { gauche: ['j'], droite: ['l'], pet: ['k'] },                   // joueur 4 : J / L + K
    ],
  },

  // ---------- Les pets (règles : SPEC.md §15) ----------
  // Tant que le bouton est maintenu, le pet pousse le radeau en continu, depuis la place du joueur, dans la direction où
  // il regarde : vers le centre, car le radeau est rond (SPEC.md §3). Un appui court fait à peine avancer le radeau.
  // Ses fesses rougissent pendant qu'il pète ; entièrement rouges = il ne peut plus péter jusqu'à ce qu'elles
  // aient retrouvé leur couleur normale. La récupération est plus rapide que la vidange.
  pets: {
    force: 290,           // PROVISOIRE : poussée d'un pet maintenu (N). Avec l'eau, le radeau plafonne vers force / (masse × traineeDeplacement)
    dureeVidange: 3,      // PROVISOIRE : secondes de pet pour que les fesses deviennent entièrement rouges
    dureeRecuperation: 1.5, // PROVISOIRE : secondes pour que des fesses entièrement rouges retrouvent leur couleur (plus court que la vidange)
    repartSiMaintenu: true, // PROVISOIRE : bouton resté enfoncé pendant le blocage → le pet repart tout seul (false = il faut relâcher puis réappuyer)
    rougeFesses: '#e3262f', // PROVISOIRE : rouge des fesses quand elles sont « vides »
    // Le nuage du pet (SPEC.md §4.1 : boules vert fluo qui s'étalent et restent un moment sur l'eau).
    nuage: {
      couleurs: ['#9de111', '#9cda66'], // mesurées sur les images de référence
      parSeconde: 28,     // PROVISOIRE : boules de nuage lâchées par seconde
      vitesse: 3.2,       // PROVISOIRE : vitesse de départ d'une boule (m/s), vers l'arrière du joueur
      duree: 1.6,         // PROVISOIRE : durée de vie d'une boule (s)
      max: 140,           // au plus 140 boules à l'écran (vieilles télés)
    },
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
