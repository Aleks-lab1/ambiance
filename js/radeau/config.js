// Jeu du radeau (3D) : TOUS les réglages sont ici, pour pouvoir les ajuster sans toucher au reste du code.
// Unités : mètres, secondes, kilogrammes, newtons. Après une modification : node scripts/gen-sw.mjs, puis recharger
// la page du jeu (#/radeau). Le panneau de mesures de la page (en haut à droite) montre l'effet des réglages.

// ---------- TOUTES les couleurs du jeu, en un seul endroit (SPEC.md §23) ----------
// Référence officielle : les 5 captures de la galerie Steam (SPEC.md §0). La vidéo et les clips TikTok ne servent que pour ce
// que Steam ne montre pas (indiqué à chaque fois). Pour ajuster la palette, ne changer que ce bloc.
const COULEURS = {
  // Les 4 hippos (Steam les montre trop petits : couleurs relevées sur la vidéo, fesses sur la vidéo et le clip).
  hippos: {
    vert: { corps: '#86b030', fessesMilieu: '#b1f437' },                       // vidéo 38 s (fesses), 54 s (visage)
    bleu: { corps: '#2f7782', fessesMilieu: '#657782', orteils: '#cba89b' },    // vidéo 5,25 s (fesses)
    gris: { corps: '#5a5548', fessesMilieu: '#8c8375', orteils: '#956d54' },    // vidéo 5,5 s (fesses)
    orange: { corps: '#e69b6a', fessesMilieu: '#ebb46c', nez: '#e17252' },      // vidéo 25,3 s (fesses), 54 s (visage)
  },
  fessesRouges: '#c01e19', // PROVISOIRE : 100 % de la jauge, fesses du hippo gris (clip TikTok, image 1)
  traitVentre: '#7a3b2e',  // trait du ventre et nombril (écran titre)
  bouche: '#7b3a43',       // intérieur de la bouche ouverte du gris (écran titre)
  yeux: { blanc: '#ffffff', pupille: '#1c1820' },
  // Le nuage des pets : cœur des jets (Steam), bord clair de la fumée (vidéo 49 s : Steam ne le montre pas de près).
  pet: { coeur: ['#9de111', '#9cda66'], bord: '#d6f7b7' },
  // Le radeau (Steam, capture 4 ; SPEC §3).
  radeau: {
    boudin: '#fac89a',     // boudin pêche
    tube: '#83d9cd',       // tube turquoise du bas
    plancher: '#95b85a',   // plancher vert olive
    latte: '#7d9f48',      // traits entre les planches
    poignee: '#bd3a32',    // poignées rouges
    sangle: '#61433d',     // sangle sous chaque poignée (Steam, capture 4)
    pince: '#f6b348',      // pinces orange
    pinceMetal: '#a5a9a7', // pièce grise des pinces
  },
  // L'eau et l'écume (Steam, captures 1 et 4).
  eau: { eau: '#35a7e6', bord: '#32b7fc', ecume: '#ffffff', courant: '#ffffff' }, // courant : traînées blanches des toboggans (P1 39-46 s)
  // Le décor du niveau 1 : canyon rouge du début du jeu (formes : vidéo 0 à 18 s ; couleurs : Steam, captures 1 et 3).
  decor: {
    ciel: '#c6dcf7',
    sol: '#f88a3f',         // sol et murs orange du bord du chenal (vidéo : plus clair, #f7b762)
    bambou: '#97ce2d', bambouNoeud: '#7fb824',
    falaises: ['#bf5350', '#db6a61', '#e87465'], // couches des falaises, de la plus sombre à la plus claire
    falaiseDessus: '#d8886c', // dessus plat des plateaux (Steam, capture 1)
    rocher: '#686260', tronc: '#62432c', feuillage: ['#5cb052', '#6dbf5f'], herbe: '#5f9e2e',
    // Décor du ciel (section 4, vidéo P1 64-70 s ; SPEC.md §33) : brume très claire sous les chenaux (#c1def0 en haut,
    // #d7f6fa en bas), rebord turquoise bas des chenaux (comme le bord des îlots), piliers de roche rose saumon (couleurs
    // des falaises, voilées par la brume).
    brume: '#d7f6fa', rebord: '#5ce1be', rebordCote: '#4cc6b0',
  },
  lumiere: { ciel: '#ffffff', sol: '#c98a78', soleil: '#fff4e6' },
  // Portique du départ (vidéo 57,5 s, écran titre ; image voilée par la brume, couleurs relevées au plus net) ; le portique
  // d'arrivée (vidéo P2 78,5-81 s : même bambou, même panneau bleu à lettres jaunes) reprend les mêmes couleurs. Portique d'un point de passage, flèches, plantes : vidéo P1 21 s.
  parcours: {
    bambou: '#f6e26e',      // poteaux et barres en bambou jaune
    liens: '#ee9464',       // liens orange en X
    sangle: '#f6fc8e',      // sangles qui tiennent le panneau
    cadre: '#c0624f',       // planches rouge-brun autour du panneau
    fond: '#82e0f4',        // fond bleu ciel du panneau
    lettres: '#fbffaa',     // lettres jaune pâle
    contourLettres: '#c9a43c', // PROVISOIRE : contour des lettres (jaune plus foncé, pas mesuré)
    poteauPoint: '#efbf51', // poteaux jaune orangé du portique d'un point de passage (« CHECK POINT »)
    fondPoint: '#5ca9c6',   // fond bleu de son panneau
    lettresPoint: '#fdfe95', // ses grosses lettres jaunes
    plante: '#b54787',      // plantes roses au pied de ses poteaux (et du portique d'arrivée, P2 80,65 s)
    pousse: '#9cc72f',      // petites pousses de bambou vertes au pied du portique d'arrivée (P2 80,65 s)
    fleche: '#bb4c31',      // flèches orange sur l'eau
    flecheBord: '#ffffff',  // leur bord blanc
  },
  // Les obstacles de la section 1 (vidéo P1 0 à 22 s ; couleurs relevées sur les images, sauf mention).
  obstacles: {
    rouleau: '#ac448c',     // rouleaux violets couchés le long des berges
    rouleauBout: '#d1ef77', // leurs bouts vert clair
    pique: '#f6f3ee',       // toutes les piques (blanches)
    poteau: '#363b40',      // poteaux sombres à piques (P1 8 s)
    poteauChapeau: '#a47c44', // leur chapeau brun-orange
    bouee: '#a8444c',       // bouées rouges à piques
    boueeVert: '#68a675',   // leur anneau et leur petit bout verts
    borne: '#f49444',       // borne orange dans l'eau (P1 18-19 s)
    borneBague: '#fccc5c',  // sa bague jaune
    borneChapeau: '#a4a4ac', // son chapeau gris
    rondin: '#ac448c',      // rondin violet du pendule (P1 10-12 s)
    embout: '#5aa39e',      // ses embouts turquoise (et l'axe en haut)
    emboutCentre: '#fbc27b', // le centre orange des embouts
    bras: '#e3915f',        // ses deux longs bras orange
    // Section 2 (SPEC.md §31) : couleurs relevées sur la vidéo (pilon de près : P2 18 s ; portes : P1 29-30 s).
    pilonDessus: '#533326', // dessus du disque du pilon, brun foncé
    pilonBord: '#986142',   // son tour, brun plus clair
    pilonDessous: '#60e0ff', // dessous du disque, bleu clair
    piston: '#615549',      // piston gris foncé
    poutre: '#e15b26',      // poutre orange en travers du chenal
    poteauPilon: '#f09f60', // les deux poteaux inclinés qui la portent
    pilonTurquoise: '#8dc39f', // pieds des poteaux et bagues aux bouts de la poutre
    porte: '#ce52aa',       // barres roses à piques des portes en « Λ »
    moyeu: '#2f5a4f',       // moyeu vert foncé qui les tient
    // Section 3 (SPEC.md §32) : croix qui tournent et rondins posés sur l'eau, relevés de près (P2 25 s, même objet que
    // dans le bassin de la section 3, P1 47-52 s).
    croixBras: '#be4ca2',   // bras roses à piques (et rondins roses sur l'eau)
    croixMoyeu: '#72d9a5',  // moyeu turquoise au ras de l'eau
    croixDessus: '#ebb374', // son dessus orange clair
    croixTige: '#da894e',   // tiges orange entre le moyeu et les bras
    croixCorde: '#e6ac6e',  // cordes orange enroulées au bout des bras
    // Section 4 (SPEC.md §33) : couleurs relevées sur la vidéo (P1 58,75 s, de près).
    ilotSable: '#f5b159',   // dessus des îlots (sable orange)
    ilotBord: '#5ce1be',    // leur bord turquoise
    plaque: '#5f696d',      // plaques grises à clous
    plaquePoteau: '#5c5044', // leur poteau sombre
    anneau: '#8e4052',      // demi-anneaux bordeaux du chenal du ciel (mesuré sur la vidéo P1 78-81 s, SPEC.md §36)
    plaqueHaut: '#e96132',  // le dessus orange du poteau
    // Section 7 (SPEC.md §41) : grand marteau, relevé de près sur la vidéo (P2 52 et 52,4 s).
    marteauTete: '#515156', // tête gris foncé (la face avant, celle de la croix)
    marteauRouge: '#a02b28', // corps rouge de la tête, croix rouge de la face avant (#9f3428 : même rouge à l'écran)
    marteauManche: '#e17442', // manche orange
    marteauBout: '#78c7b0', // bout turquoise du manche
    // Section 8 (SPEC.md §42) : marteau sombre à piques (P2 76,3 s) et marteau gris (P2 77 s), relevés de près.
    marteauSombre: '#324047', // tête ronde gris-bleu foncé
    marteauSangle: '#f2a46f', // sangles orange en croix sur la tête (#f9b482 en pleine lumière)
    marteauCollier: '#d051ac', // collier rose où le manche entre dans la tête
    marteauGris: '#645a5a',  // tête grise à pans (posée sur la falaise)
  },
  // L'interface (SPEC.md §26, §27) : lettres blanches épaisses et arrondies avec un contour sombre, panneaux gris foncé à
  // moitié transparents coupés en biais (vidéo et captures Steam). Le reste n'existe dans aucune référence : PROVISOIRE.
  interface: {
    texte: '#ffffff',
    contour: '#1b1d24',             // contour sombre des lettres
    panneau: 'rgba(40, 42, 48, .5)', // panneaux gris foncé à moitié transparents (chrono, « ESC Quitter ») : vidéo 36 s, le panneau
                                      // « ESC » donne #91aaa7 sur un fond #dcfefc, soit un gris foncé à 45-50 %
    panneauMenu: 'rgba(30, 32, 38, .78)', // PROVISOIRE : boutons et cadres des menus, un peu plus sombres (lisibles sur la scène)
    bandeau: 'rgba(22, 30, 54, .9)',  // PROVISOIRE : bandeau du titre de chaque écran (bleu nuit, comme l'image « SALON »)
    barre: '#ffffff', barreContour: '#000000', // barre de progression : blanche, contour noir (vidéo)
    pion: '#3fbf3a',                // anneau vert du marqueur de la barre (vidéo ; centre blanc)
    carte: '#ffffff',               // PROVISOIRE : bord des cases du choix de l'animal (blanc, image « SALON »)
    choisie: '#ff4fa3',             // PROVISOIRE : bord de la case choisie (rose, image « SALON »)
    pret: '#7ad63a',                // PROVISOIRE : case d'un joueur prêt
    etiquette: '#5fb8f0',           // PROVISOIRE : étiquette « Joueur 1 » au-dessus d'une case (bleu clair, image « SALON »)
  },
  // Page manette du téléphone (SPEC.md §45, refaite au §48 : demande de l'utilisateur, « exactement le style du jeu sur
  // téléphone »). Fond : celui de l'appli (thème, violet-rose en haut, comme au-dessus du jeu sur téléphone) ; `fond`
  // ne sert que si le thème n'est pas encore posé. Joystick et bouton « Péter » : ceux du jeu sur téléphone (styles
  // .r3d-stick / .r3d-pet). Le bouton « Péter » est vert au repos et prend la couleur de la jauge (fesses du hippo
  // choisi, couleurJauge) à mesure qu'elle monte.
  manette: {
    fond: '#6a43c4',                // secours seulement (violet du thème « Ambiance »)
    texte: '#ffffff',
    ombre: 'rgba(48, 22, 96, .45)', // ombre des textes et des cadres (violet foncé, comme le relief du logo de l'accueil) PROVISOIRE
    panneau: 'rgba(255, 255, 255, .16)', // cadres et boutons secondaires (verre clair, comme les boutons de la barre du haut de l'appli)
    panneauBord: 'rgba(255, 255, 255, .32)',
    champ: '#ffffff', champTexte: '#2b2350', // champs (code, nom) : blancs, texte violet très foncé
    // Joystick du jeu sur téléphone : blanc translucide posé sur le terrain orange, ce qui donne un cercle PÊCHE (mesuré
    // sur une capture du jeu sur téléphone : #ffbb8a au bord, plus clair au milieu) ; ici, sur le fond violet, la pêche est
    // donc écrite telle quelle. Boule : celle du jeu (dégradé blanc → bleu-gris très clair).
    stick: { milieu: '#ffd2b0', bord: '#ffb985', contour: 'rgba(255, 255, 255, .85)', ombre: 'rgba(20, 40, 80, .25)' },
    boule: { clair: '#ffffff', fonce: '#dfe9f5', ombre: 'rgba(20, 40, 80, .35)' },
    // Bouton « Péter » du jeu sur téléphone (.r3d-pet) : dégradé vert, tranche vert foncé dessous, texte vert très foncé.
    pet: { clair: '#f2ffb5', milieu: '#b5e04f', fonce: '#86b82f', tranche: '#5f8a1c', texte: '#2b3a10' },
    choisie: '#ff4fa3',             // contour de l'hippo choisi (rose de la case choisie sur la télé, interface.choisie)
    erreur: '#ffe0d8',              // texte d'erreur sous le champ du code (rose très clair, lisible sur le violet) PROVISOIRE
  },
};

export const CONFIG = {
  couleurs: COULEURS,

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
    hauteurDepart: 6,     // le radeau est lâché de 6 m au-dessus de l'eau, au départ du parcours (js/radeau/parcours.js)
    inclinaisonDepart: 0, // inclinaison au départ (degrés) ; « Relâcher » l'incline au hasard jusqu'à relacherInclinaison
    relacherInclinaison: 35,
    // Forme DESSINÉE (SPEC.md §23). La physique : un cylindre de rayon × 2·rayonBoudin (il porte la masse), plus le tube
    // turquoise du bas (forme.tube, sans poids) pour que les chocs se fassent au bord dessiné.
    forme: {
      boudin: { axe: 1.3, rayon: 0.19, hauteur: 0.15 }, // boudin pêche : distance de son axe au centre, rayon du tube, hauteur de l'axe (m)
      tube: { interieur: 1.05, exterieur: 1.6, haut: 0.0, bas: -0.32, arrondi: 0.1 }, // tube turquoise : il dépasse du boudin ;
                            // la physique a aussi ce tube (anneau sans poids) : contre un mur, il touche au lieu de rentrer de 10 cm
      plancher: { rayon: 1.16, haut: 0.06 },             // plancher en planches, un peu plus bas que le haut du boudin
      poignees: 4,          // PROVISOIRE : 4 poignées à 90° (3 visibles sur la vidéo à 7 s, la 4e cachée)
      pinces: 8,            // PROVISOIRE : 8 pinces orange tous les 45°, dont une au bout de la sangle de chaque poignée
    },
  },

  // ---------- L'eau (flottaison d'Archimède + freinage) ----------
  eau: {
    niveau: 0,            // hauteur de la surface de l'eau (m)
    densite: 1000,        // masse volumique de l'eau (kg/m³) : plus = le radeau flotte plus haut
    // La poussée est mesurée en plusieurs points sous le radeau : 1 au centre + un anneau de points sous le boudin.
    pointsFlottaison: 12,
    amortissement: 0.5,   // freinage des secousses verticales et du roulis (0 = rebondit sans fin, 1 = s'arrête net)
    traineeDeplacement: 0.6, // freinage de base du radeau qui glisse sur l'eau (par seconde), multiplié par `resistance`
    traineeRotation: 1.2, // freinage de base du radeau qui tourne sur l'eau (par seconde), multiplié par `resistance`
    // RÉSISTANCE DE L'EAU (SPEC.md §35) : UN SEUL réglage pour tout le freinage du radeau par l'eau, en glisse
    // (traineeDeplacement) ET en rotation (traineeRotation). 1 = le freinage d'avant ; 0,65 = 35 % de freinage en moins :
    // après un pet, le radeau glisse plus longtemps. Ne change ni la poussée des pets, ni le courant (`courant.entrainement`
    // reste tel quel), ni le roulis (`amortissement`). À régler en direct avec le curseur « Résistance de l'eau » du
    // panneau ?debug=1.
    resistance: 0.3,      // VALIDÉE par l'utilisateur en jouant (SPEC.md §36 et §43) : 70 % de freinage en moins (0,65 au §35)
    ploufVitesse: 2,      // vitesse de chute (m/s) au-delà de laquelle l'arrivée dans l'eau fait « plouf »
    // Toboggans (règle de l'utilisateur, SPEC.md §32) : la PENTE et le COURANT font avancer le radeau tout seul ; dans les
    // parties calmes, aucun courant. Les morceaux en pente et les toboggans sont dans js/radeau/parcours.js (`descente`,
    // `toboggan`).
    // - courant : vitesse de l'eau sur les toboggans (m/s), dans le sens du chenal : le freinage de l'eau
    //   (traineeDeplacement) entraîne le radeau vers cette vitesse. PROVISOIRE, à régler ici (la vidéo ne donne aucune
    //   vitesse). `entrainement` : freinage EN PLUS vers la vitesse de l'eau sur un toboggan (par seconde, s'ajoute à
    //   traineeDeplacement) : l'eau rapide emporte le radeau dans le sens du chenal, il suit les virages au lieu de partir
    //   tout droit dans les piques ; les pets y comptent donc un peu moins. PROVISOIRE. `traineesVitesse` : vitesse des
    //   traînées blanches dessinées (m/s), visuel seulement.
    // - pente : part du poids qui fait glisser le radeau le long de la pente (1 = comme en vrai : g × sin(pente)) ;
    //   0 = seul le courant pousse. PROVISOIRE.
    // vitesse 6,6 m/s : valeur retenue par l'utilisateur avec le curseur (SPEC.md §35).
    courant: { vitesse: 6.6, entrainement: 2, traineesVitesse: 3 },
    pente: 1,
  },

  // ---------- L'écume (visuel seulement, SPEC.md §23) ----------
  ecume: {
    // Sillage : des boucles blanches à moitié transparentes laissées derrière le radeau quand il avance.
    sillage: { tous: 2.6, taille: 3.4, grossit: 1.3, duree: 6, opacite: 0.65, max: 20, maxLeger: 10, vitesseMin: 0.25 }, // PROVISOIRE
    ras: { rayon: 1.6, largeur: 0.12, opacite: 0.9 },  // PROVISOIRE : fin trait d'écume au ras de l'eau, tout autour du radeau
    pieds: { taille: 0.7, opacite: 0.75 },             // PROVISOIRE : petite éclaboussure autour des pieds de chaque hippo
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
      { nom: 'vert', libelle: 'Vert', ...COULEURS.hippos.vert,
        museau: 'carre', yeux: 'petits', sourcils: true, oreilles: 'rondes', dents: 'petites', bouche: 'fine' },
      { nom: 'bleu', libelle: 'Bleu', ...COULEURS.hippos.bleu,
        museau: 'rond', yeux: 'enormes', sourcils: false, oreilles: 'pointues', dents: 'grandes', bouche: 'fine' },
      { nom: 'gris', libelle: 'Gris foncé', ...COULEURS.hippos.gris,
        museau: 'carre', yeux: 'cote', sourcils: false, oreilles: 'petites', dents: 'grandes', bouche: 'ouverte', large: 1.08 },
      { nom: 'orange', libelle: 'Orange', ...COULEURS.hippos.orange,
        museau: 'long', yeux: 'petits', sourcils: true, oreilles: 'pointues', dents: 'petites', bouche: 'fine' },
    ],
    // Pose en jeu (SPEC.md §20, clip du vrai jeu) : sur le rebord extérieur, le corps à la place du joueur (joueurs.place),
    // les pieds un peu plus loin, dans l'eau contre le radeau, penchés vers le centre, les mains posées sur le boudin.
    // Pieds posés sur le bord extérieur du tube turquoise (SPEC.md §23) : à cette distance (m) en deçà de son bord.
    piedsBord: 0.07,
    pencheCorps: 8,       // PROVISOIRE : tout le corps penché vers le centre, depuis les pieds (degrés)
    mains: { ecart: 0.4, rayon: 1.17 }, // PROVISOIRE : mains posées sur le boudin, côté intérieur (écart de chaque côté et distance du centre, m)
    taille: 1.5,          // hauteur d'un hippo, oreilles comprises (m) : la moitié du diamètre du radeau (écran titre, vue de dessus)
    penche: 14,           // PROVISOIRE : le haut du corps se penche encore un peu plus, depuis les hanches (degrés)
    milieuFesses: 0.5,    // PROVISOIRE : moment de la jauge où les fesses ont la teinte « fessesMilieu » (0 = normales, 1 = rouges)
    // En glissant autour du radeau, il reste TOUJOURS tourné vers le centre, les mains sur le boudin, et se déplace de côté
    // (SPEC.md §22) ; ses jambes font de petits pas chassés.
    pas: { longueur: 0.3, angle: 16 }, // PROVISOIRE : longueur d'un pas chassé (m) et écart d'une jambe sur le côté (degrés)
  },

  // ---------- Commandes (SPEC.md §17) ----------
  // Une manette par joueur (Gamepad API, dans l'ordre où elles sont branchées) : le joystick gauche (gauche/droite) fait
  // glisser, un bouton fait péter. Clavier de secours : touches par joueur (le nom de la touche, en minuscules pour les
  // lettres, ou son code, ex. « Numpad4 »). Sur un écran tactile, le joystick et le bouton à l'écran pilotent le joueur 1.
  commandes: {
    manette: { axe: 0, boutonPet: 0, zoneMorte: 0.2, boutonPause: 9, croix: { gauche: 14, droite: 15 } },
                          // axe 0 = joystick gauche horizontal ; bouton 0 = A (Xbox) / croix (PlayStation) ; bouton 9 = Start / Options :
                          // pause (SPEC.md §27) ; croix directionnelle (boutons 14 et 15 : gauche, droite) : fait aussi glisser, en
                          // plus du joystick (réponse 4, SPEC.md §31)
    clavier: [
      { gauche: ['a'], droite: ['d'], pet: [' '] },                   // joueur 1 : A / D + Espace (A et non Q : SPEC.md §31)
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
    // PUISSANCE DES PETS (SPEC.md §34, étape de calibration) : UN SEUL réglage pour toute la poussée des pets. La poussée d'un
    // pet maintenu = force × puissance. 1 = la poussée d'avant la calibration (290 N) ; à régler en direct avec le curseur
    // « Puissance des pets » du panneau ?debug=1.
    puissance: 2.35,      // ×2,35 : VALIDÉE par l'utilisateur en jouant (SPEC.md §35 et §43 ; ×1,5 au départ, §34)
    force: 290,           // poussée de base d'un pet maintenu (N), multipliée par `puissance`. Avec l'eau, le radeau plafonne vers force × puissance / (masse × traineeDeplacement × eau.resistance)
    dureeVidange: 3,      // PROVISOIRE : secondes de pet pour que les fesses deviennent entièrement rouges
    dureeRecuperation: 1.5, // PROVISOIRE : secondes pour que des fesses entièrement rouges retrouvent leur couleur (plus court que la vidange)
    repartSiMaintenu: true, // PROVISOIRE : bouton resté enfoncé pendant le blocage → le pet repart tout seul (false = il faut relâcher puis réappuyer)
    rougeFesses: COULEURS.fessesRouges, // rouge des fesses « vides » (100 % de la jauge) : voir COULEURS
    // Le nuage du pet (SPEC.md §4.1 et §18) : de longs jets denses de petites boules vert fluo, qui ralentissent, se posent
    // sur l'eau, y restent longtemps et s'étalent sur les côtés.
    nuage: {
      couleurs: COULEURS.pet.coeur, // cœur des jets : voir COULEURS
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
        couleur: COULEURS.pet.bord, // teinte claire du bord : voir COULEURS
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
      // Le jet part toujours vers l'extérieur du radeau, que le hippo glisse ou non (il reste face au centre : SPEC.md §22).
    },
  },

  // ---------- Les sons (SPEC.md §24, §25) : pets = fichiers de l'utilisateur ; plouf, choc et musique créés par le jeu
  // (WebAudio). Tout est PROVISOIRE : l'utilisateur écoute et dit quoi ajuster. Durées en secondes, volumes de 0 à 1,
  // hauteurs en hertz (Hz) ou en vitesse de lecture (1 = le fichier tel quel), variation = écart au hasard (0,03 = ±3 %).
  sons: {
    volume: 0.8,          // volume général
    // Anti-saturation : un limiteur sur la sortie, et le volume des pets baisse un peu quand plusieurs pètent à la fois.
    limiteur: { seuil: -10, ratio: 20 },
    // Pets : les fichiers de l'utilisateur (dossier assets/sons/, crédits dans assets/sons/CREDITS.md), chargés dès
    // l'ouverture de la page. Au chargement, le jeu coupe le silence du début et de la fin et met chaque fichier au même
    // niveau (le passage le plus fort de chaque fichier sonne pareil) : les volumes ci-dessous se comparent donc entre eux.
    pets: {
      volume: 0.6,        // volume de tous les pets
      // Un son par hippo : vitesse de lecture (= hauteur) ; gris le plus grave, puis vert, orange, bleu (≈ 2 demi-tons ou plus d'écart).
      hippos: { vert: 1.0, bleu: 1.3, gris: 0.78, orange: 1.13 },
      // Pet court (appui bref) : un des fichiers au hasard, à chaque appui, tout de suite ; très légère variation de hauteur (±3 %).
      court: { fichiers: ['shortfart1.wav', 'shortfart2.wav', 'shortfart3.wav'], volume: 0.9, variation: 0.03 },
      // Pet maintenu : si le bouton est encore tenu après `seuil` (s), le pet long démarre (le pet court s'efface en `relais` s),
      // puis se répète sans coupure tant qu'on tient : boucle entre `boucle[0]` et `boucle[1]` (s, temps du fichier après le
      // silence du début), avec un fondu de `fondu` s entre deux répétitions ; il devient PLUS AIGU avec le temps
      // (×(1 + monte) en `duree` s, comme la version précédente), et s'arrête en fondu (`fin`, s) quand on relâche.
      maintenu: {
        fichier: 'longfart.wav', volume: 1.0, variation: 0.03,
        seuil: 0.12, attaque: 0.05, relais: 0.2,
        boucle: [0.75, 1.45], fondu: 0.15,
        monte: 0.9, duree: 3, fin: 0.15,
      },
      // Fesses entièrement rouges et bloquées : le « pfff », joué une fois.
      bloque: { fichier: 'pffffart.wav', volume: 1.0, variation: 0.03 },
    },
    // Éclatement du radeau sur des piques (SPEC.md §31, réponse 3) : un fichier audio de l'utilisateur, à mettre dans
    // assets/sons/ (avec sa source et sa licence dans assets/sons/CREDITS.md), puis à écrire ici, ex. 'eclatement.wav'.
    // Vide = AUCUN son d'éclatement (on n'en fabrique pas par code). Préparé comme les pets (silence coupé, même niveau).
    eclatement: { fichier: '', volume: 1.0 },
    plouf: { volume: 0.8, duree: 0.6, gouttes: 4, variation: 0.1 },        // le radeau tombe dans l'eau
    choc: { volume: 0.55, duree: 0.16, vitesseMin: 0.35, pause: 0.25 },    // choc léger contre un mur (PROVISOIRE)
    // Musique d'ambiance « chill » (lo-fi) : accords doux, basse, petites notes, percussions légères. Notes en MIDI (60 = do).
    musique: {
      volume: 0.2, tempo: 76, swing: 0.08,
      accords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], // fa maj7, mi m7, ré m7, do maj7
      mesuresParAccord: 2,
      nappe: 0.5, basse: 0.6, notes: 0.45, densite: 0.55, percussions: 0.25,
    },
  },

  // ---------- Le parcours de la démo (PARCOURS.md), construit section par section ----------
  // Forme du chenal, places du départ, des points de passage, des flèches et des obstacles : js/radeau/parcours.js.
  // Le décor du parcours (portiques, flèches) est dessiné seulement : il n'ajoute aucune collision.
  parcours: {
    niveau: 'demo',
    // Les 7 traits de la barre de progression de la démo (vidéo du record, PARCOURS.md partie 1) : le marqueur passe sur
    // le trait n au point de passage n. Entre deux points, il avance au prorata du chemin parcouru ; du point 7 à la
    // ligne d'arrivée, jusqu'à 100 % (SPEC.md §42).
    barre: [0.135, 0.238, 0.404, 0.503, 0.584, 0.651, 0.832],
    portique: {
      hauteur: 5.6, rayon: 0.22, panneau: [4.2, 1.25], bas: 3.4, // PROVISOIRE : portiques DÉPART / ARRIVÉE (poteaux, panneau, bas du panneau, m)
      // PROVISOIRE : portique d'un point de passage (vidéo P1 21 s) : hauteur des poteaux, rayon, distance derrière la
      // berge, panneau (largeur, hauteur) en haut (m). Assez haut pour que la caméra (5,5 m au-dessus du radeau) passe
      // dessous, comme dans la vidéo (P1 37 s) : à 8 m, elle traversait le panneau (vue cachée un instant).
      point: { hauteur: 9.5, rayon: 0.26, recul: 0.8, panneau: [8, 2.1] },
      // PROVISOIRE : flèches sur l'eau : largeur d'un chevron, profondeur de sa pointe, épaisseur, écart entre les deux (m).
      fleche: { largeur: 2.2, hauteur: 0.55, epaisseur: 0.38, ecart: 0.85 },
    },
    // Mort (réponses 2 et 3 de l'utilisateur, PROVISOIRE) : le radeau tombe hors du chenal (plus de `chute` m sous l'eau)
    // ou un joueur demande le retour : il revient au dernier point de passage passé (au départ s'il n'y en a pas),
    // lâché de `hauteur` m, tourné dans le sens du chenal ; le compteur de morts augmente ; le chrono continue.
    chute: 6,
    retour: { hauteur: 1.5, touche: 'r' }, // touche R (ordinateur) pour le retour au dernier point (comme la vidéo)
  },

  // ---------- Les obstacles (PARCOURS.md partie 3 ; places : js/radeau/parcours.js ; couleurs : COULEURS.obstacles) ----------
  // Tout est PROVISOIRE : tailles estimées sur la vidéo par rapport au radeau (3 m de large). Toucher des PIQUES fait
  // éclater le radeau (une mort, retour au dernier point : retours de l'utilisateur après la section 1) ; les obstacles
  // sans piques poussent seulement (collision). Bouées et poteaux fixes (réponses 9 et 10) ; ce qui bouge a un mouvement
  // simple et régulier (réponse 8).
  obstacles: {
    bambouEau: { rayon: 0.3, rayonFin: 0.19, hauteur: 2.3, hauteurFin: 1.7, noeuds: 0.75 }, // poteaux de bambou du départ (m)
    rouleau: { rayon: 0.3, hauteur: 0.22, piques: 0.3, piqueRayon: 0.1, ecart: 0.55, collision: 0.42 }, // axe à 0,22 m au-dessus de l'eau
    poteauPiques: { largeur: 0.6, epaisseur: 0.6, hauteur: 2.4, piques: 0.28, piqueRayon: 0.09 },
    bouee: { petite: 0.45, moyenne: 0.65, grande: 1.1, hauteur: 0.05 }, // rayons (m), hauteur de la base au-dessus de l'eau ; grande : section 3 (P1 53-55 s, presque la taille du radeau)
    borne: { rayon: 0.45, hauteur: 1.1 },
    // Pendule (vidéo P1 10-13 s) : rondin à piques couché EN TRAVERS du chenal, de `marge` m de chaque berge, au bout de deux
    // bras de `bras` m qui pendent d'un axe en hauteur, lui aussi en travers du chenal. Il balance d'AVANT en ARRIÈRE (dans
    // le sens du chenal), de ± `amplitude` degrés en `periode` s (va-et-vient régulier, réponse 8). Tout en bas, son centre
    // est à `bas` m au-dessus de l'eau : le rondin frôle le boudin (0,3 m au-dessus) et fauche les hippos (ils font 1,7 m) ;
    // aux deux bouts de sa course il monte très haut (8,3 m, plus haut que la caméra), comme à 13,3 s dans la vidéo. On
    // passe dessous entre deux passages : réglé pour qu'un joueur seul (1,5 à 1,9 m/s) ait environ 4 s de bons moments
    // pour partir, en attendant 6 à 7 m avant l'axe (mesuré au pilote automatique). La vidéo ne montre qu'un
    // demi-balancement, sans durée lisible : amplitude, rythme et hauteurs PROVISOIRES.
    // `periode` = durée d'un aller-retour complet (s), réglable en direct (curseur du panneau ?debug=1). Calibration des
    // pets (SPEC.md §34) : avec `pets.puissance` ×1,5, 9 s = un joueur seul passe ≈ 1 fois sur 3 (pilote automatique, départ
    // au hasard : 6 sur 20) ; le rythme de la vidéo (5-6 s) ne passe plus seul (0 sur 20) : il faudrait ≈ ×2,5.
    // 9 s gardé par l'utilisateur avec les curseurs (SPEC.md §35) ; à ×2,35 et résistance 0,65 : 14 sur 20 seul (5 à 8 s :
    // 11 à 13 sur 20 : le rythme de la vidéo passe maintenant). PROVISOIRE.
    // Balançoires des sections 7 et 8 (`balancoire`, SPEC.md §43) : le même objet (même période, 9 s), mais un balancement
    // plus court, ± 40° : un joueur seul passe 8 fois sur 20 en partant au hasard (16 sur 20 à ± 110° : la fin du parcours
    // était plus facile que le début ; ± 70° : 13, ± 45° : 9 ; à 6 s : 11 à 14 sur 20, le rythme compte peu). PROVISOIRE.
    pendule: { bras: 5, bas: 1.6, marge: 0.45, rayon: 0.45, piques: 0.36, piqueRayon: 0.12, amplitude: 110, periode: 9,
      balancoire: { amplitude: 40 } },
    // Les piques (retours de l'utilisateur après la section 1) : les obstacles à piques de la vidéo (rouleaux violets,
    // poteaux sombres, bouées rouges, rondin du pendule) font éclater le radeau quand le radeau (ou un hippo, si `hippos`)
    // les touche à moins de `contact` m. Les autres (bambous, rochers, borne, berges) poussent seulement. PROVISOIRE : la
    // vidéo du record ne montre aucune mort. Un hippo qui touche des piques fait éclater le radeau : gardé par
    // l'utilisateur (SPEC.md §31), PROVISOIRE.
    piques: { tuent: ['rouleau', 'poteauPiques', 'bouee', 'pendule', 'pilon', 'porte', 'croix', 'rondin', 'plaque', 'anneau', 'barriere', 'marteau'], hippos: true, contact: 0.01 },
    // Éclatement (PROVISOIRE, rien de visible dans la vidéo) : le radeau disparaît en `morceaux` (bouts du tube turquoise, du
    // boudin et du plancher) lancés vers l'extérieur (`vitesse` m/s) et vers le haut (`monte` m/s), les hippos sont projetés
    // (`hippoVitesse`, `hippoMonte`), basculent sur le dos (`hippoTourne` rad/s) et tombent à l'eau où ils flottent (pieds
    // `flotte` m sous l'eau) ; au bout de `duree` s, retour au dernier point de passage.
    explosion: { duree: 1.8, vitesse: [2, 4.5], monte: [2.5, 5], tourne: 9, hippoVitesse: 2.2, hippoMonte: 3.5, hippoTourne: 1.5, flotte: 0.25 },
    // ---- Section 2 (SPEC.md §31) : tout PROVISOIRE (tailles estimées par rapport au radeau, rythmes non visibles) ----
    // Pilon (vidéo P1 21-24 s, de près P2 15-18 s) : un gros disque brun bordé de dents blanches au bout d'un piston gris,
    // sous une poutre orange en travers du chenal, portée par deux poteaux inclinés plantés derrière les berges (pieds
    // turquoise). Il DESCEND jusqu'au ras de l'eau et REMONTE (va-et-vient régulier, réponse 8) : on passe dessous quand il
    // est en haut (vidéo P1 22-23 s : le radeau passe dans son ombre ronde). Ses dents tuent (éclatement).
    // `rayon`, `epaisseur` : le disque (m) ; `dents` : nombre de dents autour ; `haut`, `bas` : hauteur du DESSOUS du
    // disque au-dessus de l'eau, en haut et en bas de sa course (m) ; `poutre` : hauteur de la poutre (m) ; `periode` : durée
    // d'une descente + remontée (s), à régler ici. 12 s : un joueur seul passe s'il part au bon moment (mesuré, SPEC.md §31) ;
    // avec `pets.puissance` ×1,5, il passe ≈ 1 fois sur 3 en partant au hasard (6 sur 20, SPEC.md §34) : inchangé ; à ×2,35
    // et résistance 0,65 : 8 sur 20 (SPEC.md §35) : inchangé.
    // `ciel` (section 5, SPEC.md §39, PROVISOIRE) : dans le décor du ciel il n'y a pas de berge où planter les poteaux ; la
    // vidéo (P2 15-18 s) montre des poteaux orange presque droits qui finissent par un pied turquoise à faces orange JUSTE
    // au bord de l'eau, de chaque côté (dessin seulement, comme les poteaux du canyon). `bout` : bout de la poutre, en m
    // au-delà du bord de l'eau ; `pied` : centre du pied, en m au-delà du bord ; `hauteurPied` : au-dessus de l'eau ;
    // `rayonPied`, `longueurPied` : le pied (cylindre couché dans le sens du chenal).
    pilon: { rayon: 1.9, epaisseur: 0.7, dents: 16, dent: 0.32, haut: 3.6, bas: 0, poutre: 5.6, periode: 12,
      ciel: { bout: 1.1, pied: 0.65, hauteurPied: 0.35, rayonPied: 0.42, longueurPied: 0.7 } },
    // Portes en « Λ » (vidéo P1 28-31 s) : deux grosses barres roses à piques qui partent d'un moyeu vert foncé au-dessus du
    // milieu du chenal, écartées de `ouverture` degrés. Tout le « Λ » BASCULE d'un côté puis de l'autre, en travers du
    // chenal, de ± `amplitude` degrés en `periode` s (va-et-vient régulier, réponse 8 ; la vidéo montre une porte droite
    // et l'autre penchée, sans qu'on voie le mouvement entier). On passe sous le moyeu, entre les barres, quand le « Λ »
    // est droit. `hauteur` : moyeu au-dessus de l'eau (m) ; `longueur`, `rayon` : chaque barre (m). ± 30° en 12 s : un
    // joueur seul passait les deux portes s'il partait au bon moment (SPEC.md §31). Avec `pets.puissance` ×1,5, 12 s
    // devenait trop facile (10 sur 20) : 10 s = un joueur seul passe ≈ 1 fois sur 3 en partant au hasard (7 sur 20,
    // SPEC.md §34). Avec ×2,35 et la résistance de l'eau à 0,65 (SPEC.md §35), ± 30° redevenait trop facile (10 sur 20)
    // et le rythme n'y changeait rien (6 à 10 s : 10 ou 11 sur 20) : ± 35° = 6 sur 20 (± 40° : 4 sur 20). Étape finale
    // (SPEC.md §43, résistance 0,30) : ± 35° = 4 sur 20 pour les deux portes de la section 2, trop dur pour le début ;
    // ± 30° = 8 sur 20. La porte de la section 5 (seule) a sa propre amplitude, `section5` : ± 40° = 8 sur 20 (± 35° : 11,
    // ± 30° : 13 sur 20) : plus dure que celles du début, une seule porte au lieu de deux. PROVISOIRE.
    porte: { hauteur: 5.5, longueur: 5.2, rayon: 0.38, piques: 0.3, piqueRayon: 0.14, ouverture: 100, amplitude: 30, periode: 10,
      section5: { amplitude: 40 } },
    // ---- Section 3 (SPEC.md §32) : tout PROVISOIRE (tailles estimées par rapport au radeau) ----
    // Croix qui tournent (vidéo P1 47-52 s ; de près P2 25 s) : 4 bras roses à piques au ras de l'eau, tenus par des tiges
    // orange à un moyeu turquoise. `bras` : du centre au bout d'un bras (m, ≈ 1,1 radeau : la croix fait ≈ 2 radeaux de
    // large dans un bassin de ≈ 4,5 radeaux) ; `debut` : où commence le bras rose ; `rayon` : épaisseur d'un bras ;
    // `hauteur` : axe des bras au-dessus de l'eau ; `moyeu` : rayon du moyeu ; `ecart` : entre deux rangées de piques.
    // Elle tourne à plat à `vitesse` degrés/s (≈ 20°/s mesuré une seule fois, caméra qui bouge : à vérifier ; sens dans
    // parcours.js). Ses bras tuent, son moyeu pousse seulement.
    croix: { bras: 3.2, debut: 0.95, rayon: 0.3, hauteur: 0.1, moyeu: 0.62, piques: 0.28, piqueRayon: 0.1, ecart: 0.42, vitesse: 20 },
    // Falaises de rochers gris (vidéo P2 43-47 s) : de chaque côté du passage du point 6, de gros blocs gris anguleux
    // empilés (couleur : rochers du décor), collés au bord de l'eau (`recul` m). `blocs` : pour chaque bloc [le long du
    // chenal (m), vers l'extérieur (m), bas, haut (m par rapport à l'eau), longueur le long du chenal, épaisseur (m)].
    // PROVISOIRE : vidéo ≈ 1,5 radeau de long, ≈ 2 radeaux de haut au-dessus de l'eau, le pied dans le vide. Elles poussent
    // sans tuer (le radeau ne peut pas tomber de ce côté-là).
    falaise: { recul: 0.05, blocs: [[0, 1.7, -9, 4.5, 4.6, 3.4], [1.1, 2.3, 2.5, 7, 3.4, 2.8], [-1.5, 2.6, 1.5, 5.8, 2.8, 2.6]] },
    // Rondins roses à piques posés sur l'eau, fixes (vidéo P1 48-53 s, réponse 9) : longueur (m), rayon, axe au-dessus
    // de l'eau (même bras rose que les croix).
    rondin: { longueur: 3.2, rayon: 0.3, hauteur: 0.1 },
    // ---- Section 4 (SPEC.md §33) : tout PROVISOIRE (tailles estimées par rapport au radeau, rythme non mesurable) ----
    // Îlots de sable bordés de turquoise (vidéo P1 56-60 s) : dessus plat à `hauteur` m au-dessus de l'eau, bord turquoise
    // jusqu'à `dessous` m sous l'eau, forme ronde un peu irrégulière à `cotes` côtés (± `irregulier`) ; taille dans
    // parcours.js (`long` dans le sens du chenal, `large` en travers). Ils poussent seulement (pas de piques).
    ilot: { hauteur: 0.35, dessous: 1.5, cotes: 11, irregulier: 0.1 },
    // Plaques à clous (vidéo P1 57-59 s) : planche grise couverte de clous blancs sur ses deux faces, accrochée à un poteau
    // sombre au dessus orange planté au bord de l'eau. Elle pivote autour du poteau comme une porte (réponse 8 : va-et-vient
    // régulier, cosinus) : de `ferme` degrés (le long de la berge, vers l'aval) à `ouvert` degrés (en travers du chenal) et
    // retour en `periode` s. Planche : `longueur`, `hauteur`, `epaisseur`, bas à `bas` m au-dessus de l'eau ; poteau : rayon
    // `poteau`, haut à `poteauHaut` m ; clous en `rangs` rangées tous les `ecart` m. Ses clous tuent, le poteau pousse.
    // Demi-anneaux (vidéo P1 66-81 s, chenal du ciel ; SPEC.md §37, mesuré sur les 2 captures de l'utilisateur au §38) :
    // la moitié d'un grand anneau bordeaux COUCHÉ À PLAT, piques blanches sur le dessus, qui tourne comme un balai autour
    // d'un axe VERTICAL au milieu du chenal (rien à l'axe : le radeau peut attendre au milieu pendant que l'arc tourne autour).
    // `rayon` (de l'axe au milieu du tube, m) : sur la capture 2, l'anneau fait ≈ 2,7 fois la largeur du chenal (bouts à
    // la même profondeur, ≈ 3 fois bord extérieur compris) : 6 m pour notre chenal de 4,5 m (il dépasse de ≈ 4 m au-dessus
    // du vide de chaque côté). Au §37 (vidéo seulement), 3,2 m : nettement trop petit. `hauteur` du milieu du tube au-dessus
    // de l'eau (au ras du boudin, confirmé par les captures) ; `epaisseur` = rayon du tube ; piques ≈ aussi longues que le
    // tube est épais, ≈ 27 sur l'arc (`ecart` m entre deux). `vitesse` ≈ 30°/s (un quart de tour en ≈ 3 s, P1 68-71 s),
    // sens des aiguilles d'une montre vu du dessus (le seul vu ; une capture fixe ne montre pas le sens). Tout PROVISOIRE.
    // Tout l'anneau tue, radeau ou hippo (piques, config `piques.tuent`) : on passe dans la moitié ouverte, on attend au
    // milieu que l'arc soit passé derrière, puis on sort par l'avant.
    anneau: { rayon: 6, epaisseur: 0.24, hauteur: 0.45, piques: 0.45, piqueRayon: 0.12, ecart: 0.7, segments: 20, vitesse: 30 },
    plaque: { longueur: 3.3, hauteur: 1.0, epaisseur: 0.22, bas: 0.25, poteau: 0.32, poteauHaut: 1.5, clou: 0.22, clouRayon: 0.1, rangs: 3, ecart: 0.38, ferme: 10, ouvert: 75, periode: 10 },
    // ---- Section 5 (SPEC.md §39) : tout PROVISOIRE (tailles estimées par rapport au radeau, rythme non mesurable) ----
    // Barrières (vidéo P2 4-14 s, « rondins suspendus » de PARCOURS.md) : un rondin rose à piques (même dessin que les
    // bras des croix : `croix.rayon`, `croix.piques`), EN TRAVERS du chenal du ciel, à hauteur des hippos (le radeau passerait
    // dessous, pas les hippos). Il pivote à plat autour d'un bout, posé `recul` m au-delà du bord de l'eau (aucun poteau
    // visible) : fermé = en travers ; ouvert = rabattu le long de son bord, vers l'AVAL (le radeau qui attend derrière
    // n'est pas balayé, vidéo P2 9,9-11,4 s), `ouvert` degrés (> 90 : un peu au-dessus du vide, pour laisser tout le
    // chenal). Va-et-vient régulier (cosinus, réponse 8) en `periode` s. `longueur` : du pivot au bout (≈ la largeur du
    // chenal, vidéo P2 9 s) ; `hauteur` : axe du rondin au-dessus de l'eau. Ses piques tuent (radeau ou hippo).
    barriere: { longueur: 5, hauteur: 1.45, recul: 0.35, ouvert: 120, periode: 10 },
    // ---- Section 7 (SPEC.md §41) : tout PROVISOIRE (tailles estimées par rapport au radeau) ----
    // Grand marteau (vidéo P2 49-52 s) : tête cylindrique couchée dans le sens du chenal (face avant gris foncé à croix
    // rouge tournée vers l'amont, corps rouge, face arrière hérissée de piques blanches), au-dessus du vide JUSTE AU-DELÀ
    // du bord de l'eau (`ecart` m entre le bord et la tête), à hauteur des hippos ; long manche orange vers le chenal,
    // terminé par un bout turquoise au-dessus du bord. Il NE BOUGE PAS sur les 2,4 s où on le voit (P2 49,6-52 s) : posé
    // FIXE (rien n'est inventé ; s'il balaie le chenal dans le vrai jeu, ce sera à régler ici). Sa tête tue (piques), le
    // manche pousse. `tete` : [longueur, rayon] ; `hauteur` : axe de la tête au-dessus de l'eau ; `manche` : [longueur,
    // rayon] ; `bout` : rayon du bout turquoise.
    marteau: { tete: [2.2, 0.8], hauteur: 1.3, ecart: 0.25, manche: [1.3, 0.11], bout: 0.24, piques: 0.32, piqueRayon: 0.11,
      // Section 8 (P2 75,7-77,4 s, SPEC.md §42), FIXES eux aussi (aucun mouvement vu sur 1,7 s de près) ; tout PROVISOIRE.
      // Leur manche monte en biais (`penche` : degrés depuis la verticale, + = vers le milieu du chenal, − = vers
      // l'extérieur) ; son haut n'est jamais à l'image : il finit par le bout turquoise du marteau de la section 7.
      // `ecart` : du bord de l'eau à la tête (m).
      // Sombre (à gauche) : grosse tête ronde couchée dans le sens du chenal, au-dessus du bambou de la berge, à hauteur
      // des hippos, piques blanches tout autour, deux sangles orange en croix, collier rose ; la tête tue, le manche pousse.
      sombre: { tete: [1.8, 0.85], hauteur: 2.25, ecart: 0.3, manche: [5, 0.12], penche: 30, collier: [0.32, 0.42], sangle: 0.09, inclinaison: 32 },
      // Gris (à droite) : tête grise à pans, sans piques, posée sur le sol au-delà de la berge (hors d'atteinte du radeau) ;
      // elle pousse seulement. Son manche penche vers l'EXTÉRIEUR (P2 73,7-78,9 s : il monte vers la droite de l'image).
      gris: { tete: [1.6, 0.6], hauteur: 1.15, ecart: 1.6, manche: [5, 0.12], penche: -35, faces: 7 } },
    // Les hippos sont touchés eux aussi (une capsule autour de chacun, attachée au radeau) : poussés par un obstacle sans
    // piques, ils glissent le long du bord (m/s).
    hippo: { rayon: 0.34, hauteur: 1.45 },
    pousseHippo: 2.5,
  },

  // ---------- L'interface (SPEC.md §27) ----------
  interface: {
    nom: 'Pétaradeau',    // notre nom du jeu (titre de l'écran titre) : choisi par Claude, à changer ici si besoin
    pseudos: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4'], // au-dessus de tous les hippos (manettes-téléphones : le nom choisi, §45)
    record: 'radeau:record', // clé du meilleur temps gardé dans l'appareil (une par parcours)
    pretAvant: 0.45,      // PROVISOIRE : tout le monde est prêt → la partie démarre après ce délai (s)
    // Écran titre : la scène 3D du départ (figée), les 4 hippos en pose de jeu (face au centre, mains sur le boudin), sur la
    // moitié arrière du radeau pour qu'on voie leurs visages (angles en degrés, 180 = arrière). Caméra devant le radeau, un peu
    // au-dessus, le radeau à droite de l'image et le titre à gauche (vidéo 52 à 58 s). PROVISOIRE.
    titre: {
      angles: [115, 158, 202, 245],
      camera: { position: { x: -1.0, y: 2.5, z: 5.8 }, cible: { x: -3.3, y: 0.9, z: -1 } }, // par rapport au radeau (m) ; +x = droite de l'image
    },
  },

  // ---------- Caméra (derrière et au-dessus du radeau, comme dans le jeu de référence) ----------
  // DISTANCE (SPEC.md §36) : UN SEUL réglage pour le zoom, `distance` = du radeau à la caméra, en ligne droite (m). La
  // caméra reste sur la même pente (`angle`) et regarde toujours au même endroit de l'image (un peu devant le radeau,
  // `visee` × distance) : changer la distance rapproche ou éloigne la vue sans la décaler. À régler en direct avec le
  // curseur « Distance de la caméra » du panneau ?debug=1. Avant le §36 : 10,5 m (9 m derrière, 5,5 m au-dessus).
  // Écran étroit (téléphone debout) : la caméra recule d'elle-même juste assez pour garder `garderLarge` m de chaque côté
  // du centre du radeau dans l'image (hippos compris) : les joueurs ne sont jamais coupés aux bords.
  camera: {
    champ: 55,            // angle de vue (degrés, en hauteur)
    distance: 9,          // du radeau à la caméra (m), VALIDÉE par l'utilisateur en jouant (SPEC.md §37 et §43 ; 7,5 au §36)
    angle: 31,            // pente de la caméra au-dessus du radeau (degrés) : celle d'avant le §36 (9 m derrière, 5,5 m au-dessus)
    visee: 0.28,          // elle regarde devant le radeau, à visee × distance (m) : 3 m à 10,5 m, comme avant le §36
    garderLarge: 2.6,     // PROVISOIRE : demi-largeur toujours visible autour du centre du radeau (m) : radeau 1,5 m + hippos penchés
    souplesse: 3,         // vitesse à laquelle la caméra suit (plus = plus raide)
    // Obstacle entre le radeau et la caméra (SPEC.md §37, tout PROVISOIRE) : à chaque image, 5 rayons partent de `pivot` m
    // au-dessus du radeau vers la caméra (au milieu, et décalés de `ecart` m : [à droite et à gauche, en haut et en bas] :
    // un obstacle juste à côté de la caméra remplirait le bord de l'image) ; s'ils
    // touchent un obstacle dessiné, la caméra se rapproche sur cette ligne jusqu'à `marge` m avant lui (jamais à moins de
    // `min` m du radeau), en douceur : elle rentre à `rentre` par seconde et ressort, une fois libre, à `ressort` par seconde.
    // Et 5 rayons partent de la caméra vers les coins et le milieu de l'image, sur `proche` m : un obstacle si près qu'il
    // remplirait un coin de l'image la fait avancer d'autant.
    gene: { pivot: 1, ecart: [1.4, 0.8], marge: 0.6, min: 2.2, rentre: 9, ressort: 1.5, proche: 2.5 },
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
  // ---------- Décor découpé en morceaux (SPEC.md §49 ; js/radeau/morceaux.js) ----------
  // Rien de visible ne change : moins d'appels de dessin et de triangles par image. Chaque section du parcours (entre deux
  // points de passage) est coupée en morceaux d'au plus `morceau` m ; le décor fixe de chaque morceau est fusionné (un
  // objet par façon de dessiner) et un morceau n'est dessiné que s'il touche le champ de la caméra (jusqu'au bout de la
  // vue : au-delà du brouillard, tout a la couleur du ciel). Aucune valeur de jeu ici.
  decor: {
    morceau: 40,          // longueur maximale d'un morceau le long du parcours (m)
    pres: 30,             // décor à moins de 30 m du milieu du chenal : rangé dans son morceau du parcours
    case: 80,             // décor plus loin (horizon, sol lointain) : rangé par cases de terrain de 80 × 80 m
    grille: 4,            // pas de la grille qui dit à quel endroit du parcours appartient un point du décor (m)
    tolerance: 0.01,      // eau, berges, bambou : une rangée de sommets alignée à 1 cm près est retirée (m)
    portee: 64,           // au plus 64 rangées retirées d'affilée
    // Sol : tuiles de 8 × 8 cases ; une tuile plane (à 1 cm près, normales égales à 0,01 près, pente régulière comprise)
    // devient quelques grands triangles.
    sol: { tuile: 8, tolerance: 0.01, normale: 0.01 },
  },
  // ---------- Profil télé (SPEC.md §44) ----------
  // Seulement avec ?tv=1 dans l'adresse (aucune détection par le navigateur). Pixel ratio 1, pas d'anticrénelage, pas
  // d'ombres ni d'effets lourds (il n'y en a pas). L'image est calculée à une résolution interne (lignes) puis étirée
  // sur tout l'écran. Trop lent → on descend d'un cran, dans cet ordre : résolution, puis distance d'affichage, puis
  // mode allégé, puis 30 images/s stables (une image sur deux : mieux que 60 qui sautent). La physique ne change pas
  // (pas fixe, indépendante de l'affichage). Seule la résolution remonte toute seule.
  tv: {
    hauteurs: [540, 630, 720, 900, 1080], // résolutions internes possibles (lignes) : de 540p à 1080p (demande de l'utilisateur)
    depart: 720,          // PROVISOIRE : résolution au lancement (elle monte si tout est fluide, baisse sinon)
    images: 60,           // images/s visées (demande de l'utilisateur : télé 60 Hz)
    secours: 30,          // dernier cran : 30 images/s stables (demande de l'utilisateur)
    tolerance: 0.92,      // PROVISOIRE : sous 92 % des images visées sur une mesure (55 sur 60), c'est trop lent
    saccades: 0.1,        // PROVISOIRE : ou plus de 10 % d'images en retard (plus de 1,5 fois le temps prévu)
    mesure: 1,            // PROVISOIRE : durée d'une mesure (s)
    lentes: 2,            // PROVISOIRE : mesures trop lentes de suite avant de descendre d'un cran
    attente: 2,           // PROVISOIRE : après un changement (ou au lancement), les 2 s suivantes ne comptent pas
    remonte: 8,           // PROVISOIRE : s parfaitement fluides avant d'essayer la résolution au-dessus
    distances: [0.75, 0.55], // PROVISOIRE : crans de distance d'affichage (brouillard et fond de la vue × 0,75, puis × 0,55)
    // Zone de sécurité des bords (overscan des télés) : rien d'important à moins de 5 % du bord (recommandation
    // Android TV : 48 × 27 points sur 960 × 540). Le décor 3D, lui, remplit tout l'écran.
    marge: 5,             // % de la largeur et de la hauteur, de chaque côté
    texte: 2.6,           // PROVISOIRE : taille minimale des textes (% de la hauteur de l'écran ; 2,6 % ≈ 28 px sur 1080 : lisible à 3 m)
  },

  // ---------- Manettes-téléphones (TV Mode, SPEC.md §45) ----------
  // Adaptation pour jouer sur la télé : la télé fait tourner TOUT le jeu (physique, 3D, sons) ; chaque téléphone n'est qu'une
  // manette (joystick + bouton « Péter ») qui envoie ses commandes. Aucune valeur de jeu ici : le réseau et la page manette.
  manettes: {
    // Transport (js/radeau/transport.js) : 'peerjs' = WebRTC avec PeerJS (vendor/peerjs.min.js : le serveur public et
    // gratuit de PeerJS sert à se trouver, puis les messages vont directement du téléphone à la télé, ou par un relais
    // TURN public sinon : voir ice plus bas). Les tests utilisent 'canal' (même navigateur, sans réseau).
    transport: 'peerjs',
    prefixe: 'ambiance-radeau-v1-', // adresse PeerJS de la télé = préfixe + code de la salle
    lettres: 'BCDFGHJKMNPRSTVWXZ', // code de salle : sans voyelles ni lettres qu'on confond (I, L, O, Q, U)
    longueurCode: 4,      // demande de l'utilisateur : 4 lettres
    max: 4,               // joueurs au plus (demande de l'utilisateur)
    attente: 12,          // PROVISOIRE : s pour que la télé ouvre sa salle, avant de dire que la connexion a échoué
    // Téléphone : délai MAXIMUM d'une connexion (serveur, télé, chemin réseau, accueil de la télé), puis écran d'échec
    // avec la cause, un conseil et « Réessayer » (demande de l'utilisateur : 15 s, SPEC.md §46). La télé ferme une
    // tentative restée sans liaison après ce délai + 5 s.
    connexion: 15,
    // Serveurs pour traverser les box et la 4G (WebRTC, SPEC.md §46). STUN : le téléphone et la télé y découvrent leur
    // adresse vue d'internet (chemin direct). TURN : RELAIS quand aucun chemin direct ne passe (4G, Wi-Fi invité, réseau
    // d'entreprise) ; les messages y passent chiffrés (DTLS de WebRTC : le relais ne lit rien, et il n'y a que des
    // commandes). Serveurs PUBLICS et GRATUITS, sans aucune garantie (ni débit, ni disponibilité) : voir SPEC.md §46.
    //   · PeerJS (ceux qu'il donne par défaut, port 3478) ; ajout du TCP sur le même port (réseaux qui bloquent l'UDP) ;
    //   · Open Relay de Metered (ports 80 et 443, et TLS sur 443 : passe presque partout) : identifiants publics
    //     historiques, NON VÉRIFIÉS (le service demanderait maintenant un compte gratuit) ;
    //   · freestun.net (3478, et TLS sur 5350) : identifiants publics « free », NON VÉRIFIÉS.
    // Un serveur hors service ou refusé ne bloque pas les autres (WebRTC essaie tout en même temps).
    ice: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478', 'turn:eu-0.turn.peerjs.com:3478?transport=tcp'],
        username: 'peerjs', credential: 'peerjsp' },
      { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443?transport=tcp'],
        username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: ['turn:freestun.net:3478', 'turns:freestun.net:5350'], username: 'free', credential: 'free' },
    ],
    // Relais de secours par WebSocket (SPEC.md §47, accord de l'utilisateur) : le relais MQTT chiffré du mode en ligne de
    // l'appli (js/online/relay.js, serveurs publics et gratuits CONFIG.relayBrokers de js/config.js, sans compte ni clé).
    // La télé écoute aussi sur le relais ; le téléphone essaie WebRTC d'abord, puis le relais. Il passe partout où le web
    // passe (4G, réseaux différents, Wi-Fi invité), mais il est plus lent que le direct (≈ 50 à 200 ms) et SANS garantie
    // (serveurs publics : ni débit, ni disponibilité). Messages chiffrés de bout en bout (ECDH + AES-GCM, en https).
    relais: {
      actif: true,
      salle: 'radeau-v1-', // nom de la salle sur le relais = ceci + code (à part des salons des jeux en ligne, codes de 4 lettres)
      direct: 5,           // PROVISOIRE : s laissées à WebRTC (téléphone) avant d'essayer aussi le relais ; tout de suite si WebRTC échoue
      introuvable: 5,      // PROVISOIRE : s laissées à la télé pour répondre sur le relais quand le serveur PeerJS dit « aucune télé avec ce code »
      peerTele: 4,         // PROVISOIRE : s laissées au serveur PeerJS (télé) avant d'ouvrir la salle par le relais seul (PeerJS se branche ensuite)
      frappe: 1,           // PROVISOIRE : s entre deux demandes d'ouverture du téléphone sur chaque serveur du relais
      // PROVISOIRE : états envoyés par seconde pendant un geste PAR CE RELAIS (SPEC.md §50). Il est déjà fiable (un message
      // perdu est renvoyé, les suivants attendent : plus d'envois ne raccourcit pas le retard) et ses serveurs sont publics
      // (trop de messages : risque d'être coupé).
      envois: 30,
    },
    // Canal RAPIDE de l'état de la manette (SPEC.md §50, demande de l'utilisateur) : un second canal de données WebRTC, NON
    // ordonné et SANS réexpédition (reessais: 0) : un message perdu par le Wi-Fi ne bloque pas les suivants (le suivant,
    // 1/60 s plus tard, le remplace). Le canal de PeerJS reste FIABLE et ORDONNÉ pour le reste (appuis et relâchements
    // aussi, en double). Canal « négocié » : même numéro (id) des deux côtés, choisi loin de celui de PeerJS (0 ou 1).
    canal: { actif: true, nom: 'etat', id: 100, reessais: 0,
      tampon: 1024 },     // octets en attente au plus : au-delà (réseau saturé), un état est jeté plutôt que d'arriver périmé
    // Envois des téléphones (demande de l'utilisateur, SPEC.md §50) : l'état complet AU MOINS 60 fois/s pendant un geste
    // (doigt posé), et tout de suite à chaque appui et relâchement ; un signal de présence toutes les secondes.
    envois: 60,
    envoiMax: 120,        // PROVISOIRE : envois par seconde au plus quand le joystick bouge vite (sous le débit accepté par la télé)
    traine: 150,          // PROVISOIRE : ms d'envois réguliers après la fin d'un geste (le relâchement arrive même si un message se perd)
    presence: 1,          // s
    // Ce que la télé accepte (tout le reste est ignoré) :
    tailleMax: 200,       // PROVISOIRE : caractères par message
    debitMax: 160,        // PROVISOIRE : messages par seconde et par téléphone (60 à 120 états/s pendant un geste, en double aux appuis)
    nomMax: 12,           // PROVISOIRE : lettres du nom (facultatif ; lettres, chiffres, espace, ' - . seulement)
    silence: 3,           // PROVISOIRE : s sans aucune nouvelle → compté déconnecté (son hippo arrête de péter) ; pareil côté téléphone
    perimees: 0.5,        // PROVISOIRE : s sans nouvelles commandes pendant un appui → relâché (jamais de pet bloqué)
    retour: 30,           // s pour revenir à la même place après une déconnexion, avec la même identité (demande de l'utilisateur)
    ping: 0.25,           // s entre deux mesures du délai aller-retour, par le canal rapide (affiché avec ?debug=1)
    // Mesures du retard (?tv=1&debug=1, SPEC.md §50) : moyenne et pire cas sur les `fenetre` dernières secondes.
    mesures: { fenetre: 10 },
    jauge: 15,            // PROVISOIRE : envois par seconde de la jauge vers chaque téléphone (seulement quand elle change)
    jaugePas: 0.02,       // PROVISOIRE : précision de la jauge envoyée (0…1)
    // Joystick du téléphone (SPEC.md §48) : il apparaît sous le pouce (moitié gauche) et le suit ; la boule reste dans le
    // cercle. zoneMorte : part du rayon où rien n'est envoyé (évite de glisser sans le vouloir). retour : temps (ms) pour
    // que la boule revienne au milieu en douceur quand on lâche (dessin seulement : x = 0 est envoyé tout de suite).
    stick: { zoneMorte: 0.12, retour: 140 }, // PROVISOIRE
    vibration: { duree: 20, tous: 140 }, // PROVISOIRE : vibration courte (ms) pendant un pet, répétée toutes les … ms
    message: 6,           // PROVISOIRE : s d'affichage d'un message sur la télé (déconnexion, retour…)
    reessai: { tous: 2, pendant: 60 }, // PROVISOIRE : liaison perdue → le téléphone réessaie toutes les 2 s, pendant 60 s
  },
};
