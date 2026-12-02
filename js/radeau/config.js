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
    masse: 160,           // PROVISOIRE : masse du radeau seul (kg) ; chaque joueur ajoute joueurs.masse. 160 et non 120 depuis que les
                          // joueurs sont à 1,4 m (SPEC.md §20) : avec 120 kg, 4 joueurs serrés du même côté retournaient le radeau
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
    place: 1.4,           // distance du centre du radeau où se tient un joueur (m), environ, donnée par l'utilisateur (SPEC.md §20) :
                          // son poids et sa poussée s'appliquent là, et son hippo y est dessiné (sur le rebord extérieur)
    masse: 60,            // PROVISOIRE : poids d'un joueur (kg), ajouté à la masse du radeau à sa place (0 = il ne pèse rien)
    seTraversent: true,   // PROVISOIRE : les joueurs se traversent en glissant (false = ils se bloquent l'un l'autre)
    largeur: 0.8,         // PROVISOIRE : place prise par un joueur sur le bord (m) — sert seulement si seTraversent = false
  },

  // ---------- Les personnages : 4 hippos (SPEC.md §18) ----------
  // Un hippo fixe par joueur, ordre PROVISOIRE (dans le vrai jeu, chacun choisit son animal : écran de sélection à l'étape de
  // l'interface) : J1 vert, J2 bleu, J3 gris foncé, J4 orange. Formes simples, proportions et couleurs relevées sur la vidéo.
  // Couleurs : `corps` = couleur relevée sur les images de partie ; `fessesMilieu` = teinte des fesses à mi-chemin vers le
  // rouge, relevée sur les images de partie pendant un pet (plus claire ; jaunâtre pour le vert et l'orange).
  personnages: {
    hippos: [
      { nom: 'vert', corps: '#86b030', fessesMilieu: '#b1f437', // vidéo 38 s (fesses), 54 s (visage)
        museau: 'carre', yeux: 'petits', sourcils: true, oreilles: 'rondes', dents: 'petites', bouche: 'fine' },
      { nom: 'bleu', corps: '#2f7782', fessesMilieu: '#657782', // vidéo 5,25 s (fesses : bleu → gris clair → mauve → rose)
        museau: 'rond', yeux: 'enormes', sourcils: false, oreilles: 'pointues', dents: 'grandes', bouche: 'fine', orteils: '#cba89b' },
      { nom: 'gris', corps: '#5a5548', fessesMilieu: '#8c8375', // vidéo 5,5 s (fesses)
        museau: 'carre', yeux: 'cote', sourcils: false, oreilles: 'petites', dents: 'grandes', bouche: 'ouverte', orteils: '#956d54', large: 1.08 },
      { nom: 'orange', corps: '#e69b6a', fessesMilieu: '#ebb46c', nez: '#e17252', // vidéo 25,3 s (fesses), 54 s (visage)
        museau: 'long', yeux: 'petits', sourcils: true, oreilles: 'pointues', dents: 'petites', bouche: 'fine' },
    ],
    traitVentre: '#7a3b2e', // trait courbe rouge foncé sur le ventre (et nombril), comme sur l'écran titre
    // Pose en jeu (SPEC.md §20, clip du vrai jeu) : sur le rebord extérieur, le corps à la place du joueur (joueurs.place),
    // les pieds un peu plus loin, dans l'eau contre le radeau, penchés vers le centre, les mains posées sur le boudin.
    piedsDehors: 0.2,     // PROVISOIRE : les pieds sont à cette distance (m) au-delà de joueurs.place (1,4 + 0,2 = 1,6 m : juste hors du radeau)
    pencheCorps: 8,       // PROVISOIRE : tout le corps penché vers le centre, depuis les pieds (degrés)
    mains: { ecart: 0.4, rayon: 1.17 }, // PROVISOIRE : mains posées sur le boudin, côté intérieur (écart de chaque côté et distance du centre, m)
    taille: 1.5,          // hauteur d'un hippo, oreilles comprises (m) : la moitié du diamètre du radeau (écran titre, vue de dessus)
    penche: 14,           // PROVISOIRE : le haut du corps se penche encore un peu plus, depuis les hanches (degrés)
    milieuFesses: 0.5,    // PROVISOIRE : moment de la jauge où les fesses ont la teinte « fessesMilieu » (0 = normales, 1 = rouges)
    tourneEnGlissant: 90, // PROVISOIRE : en glissant autour du radeau, le corps se tourne de côté (degrés), puis revient face au centre
    vitesseTourne: 8,     // PROVISOIRE : vitesse à laquelle il se tourne (plus = plus vif)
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
    rougeFesses: '#c01e19', // PROVISOIRE : rouge des fesses « vides » (100 % de la jauge), mesuré sur les fesses du hippo gris (clip, image 1)
    // Le nuage du pet (SPEC.md §4.1 et §18) : de longs jets denses de petites boules vert fluo, qui ralentissent, se posent
    // sur l'eau, y restent longtemps et s'étalent sur les côtés.
    nuage: {
      couleurs: ['#a6f507', '#b4ff0c'], // cœur des jets, mesuré sur la vidéo (49 s ; #9de111 sur les captures, plus petites)
      parSeconde: 90,     // PROVISOIRE : boules lâchées par seconde et par joueur qui pète (plus = jet plus dense)
      taille: [0.17, 0.27], // PROVISOIRE : rayon d'une boule à sa naissance (m) : dès les fesses, le jet est large comme les hanches
      grossit: 1.55,      // PROVISOIRE : une boule finit ce nombre de fois plus grosse qu'à sa naissance
      vitesse: 4.5,       // PROVISOIRE : vitesse de départ d'une boule (m/s), vers l'arrière du joueur
      freinJet: 1.3,      // PROVISOIRE : freinage le long du jet (par seconde) : le jet s'allonge puis s'arrête sur l'eau
      etalement: 0.3,     // PROVISOIRE : vitesse sur les côtés (m/s, au hasard à gauche ou à droite du jet) : le jet s'élargit en vieillissant
      freinCotes: 0.12,   // PROVISOIRE : freinage sur les côtés, faible : le nuage continue de s'étaler tant qu'il reste sur l'eau
      duree: 4.5,         // PROVISOIRE : durée de vie d'une boule (s) : elle reste longtemps sur l'eau
      max: 1700,          // au plus 1 700 boules à l'écran (4 joueurs × 90/s × 4,5 s)
      maxLeger: 600,      // en mode allégé (vieilles télés) : au plus 600 boules (les plus vieilles disparaissent d'abord)
      // Bords des jets comme de la fumée (SPEC.md §19) : plus clairs et un peu transparents (on voit l'eau à travers).
      bord: {
        couleur: '#d6f7b7', // teinte claire relevée sur les jets de la vidéo (49 s)
        clair: 0.3,       // PROVISOIRE : part de cette teinte tout au bord d'une boule (0 = pas plus clair, 1 = entièrement)
        transparence: 0.75, // PROVISOIRE : transparence tout au bord d'une boule (0 = opaque, 1 = invisible) ; le cœur reste opaque
        finesse: 2.6,     // PROVISOIRE : plus = seul l'extrême bord change, moins = l'effet gagne vers le centre
        enLeger: false,   // en mode allégé (vieilles télés) : pas de transparence (plus rapide), seulement le bord plus clair
      },
      // Rubans continus (SPEC.md §20) : les boules se fondent les unes dans les autres au lieu de se voir une à une.
      plat: 0.7,          // PROVISOIRE : ombrage très doux (0 = boules bien ombrées, 1 = couleur unie) : le nuage forme une seule masse
      coeur: 0.86,        // PROVISOIRE : opacité d'une boule en son milieu (1 = opaque) : là où le jet est mince, on voit l'écume au travers
      ondule: 0.55,       // PROVISOIRE : le jet ondule de côté (m/s) : rubans irréguliers
      ondulePeriode: 1.3, // PROVISOIRE : durée d'une ondulation (s)
      // PROVISOIRE (SPEC.md §19) : en glissant (corps tourné de côté) et en pétant à la fois, le jet part quand même vers
      // l'extérieur du radeau. false = le jet suit les fesses (sort sur le côté quand le corps est tourné).
      jetVersExterieur: true,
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
    // Mode allégé automatique (SPEC.md §21) : sous 30 images/s, le jeu passe tout seul en mode allégé pour le reste de la
    // visite (résolution plus basse, nuage plus léger : moins de boules, sans transparence), comme le reste du site.
    legerSous: 30,        // seuil donné par l'utilisateur (images/s)
    legerApres: 2,        // PROVISOIRE : nombre de mesures de suite (une par seconde) sous le seuil avant de passer en mode allégé
    brouillard: [45, 140], // le décor s'efface entre 45 et 140 m (moins de choses à dessiner, profondeur)
  },
};
