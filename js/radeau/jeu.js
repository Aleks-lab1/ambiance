// Jeu du radeau : la boucle de jeu. Assemble la physique (Rapier, pas de temps fixe), le niveau, le radeau, le
// dessin (Three.js, interpolé entre deux pas de physique), la caméra, l'interface et les sons.
// 1 à 4 joueurs sur le même radeau ; chacun glisse le long du bord (joystick gauche/droite), pète (bouton maintenu) et a sa
// propre jauge (ses fesses rougissent puis récupèrent). Règles : SPEC.md §15 à §17.
// Un seul moteur de l'écran titre à l'arrivée (SPEC.md §27), sans recharger la 3D : modes « titre » (fond de l'écran titre
// et des menus : les 4 hippos sur le radeau, caméra fixe), « jeu », « pause » (tout est figé, chrono compris) et « arrivee »
// (le radeau a passé la ligne : chrono arrêté, plus de commandes). Parcours PROVISOIRE (config.parcours).
import * as THREE from '../../vendor/3d/three.module.min.js';
import { CONFIG } from './config.js';
import { chargerPhysique, creerMonde, Horloge } from './physique.js';
import { creerRadeauPhysique, flottaison, creerRadeauVisuel } from './radeau.js';
import { construireNiveau } from './niveaux.js';
import { creerEcume } from './ecume.js';
import { creerJoueurs, majJoueur, pousser, peserTous, placeSurBord, placeDessin, creerPersonnage, creerNuages } from './joueurs.js';
import { creerRendu } from './rendu.js';
import { creerInterface } from './ui.js';
import { creerHud } from './hud.js';
import { creerSons } from './audio.js';

/**
 * Démarre le moteur dans `conteneur` (un élément qui a une taille). ecran = 'titre' (écran titre) ou 'jeu' (une partie tout
 * de suite, hippos = numéros des hippos des joueurs). onArrivee({ temps }) : le radeau a passé la ligne d'arrivée ;
 * onPause() : un joueur demande la pause (Échap, Start, bouton à l'écran). → API :
 *   partie(hippos)       : nouvelle partie (hippos[i] = hippo du joueur i) : le radeau est lâché au départ, chrono à zéro
 *   recommencer()        : même partie, depuis le départ
 *   titre()              : retour à l'écran titre (les 4 hippos, radeau posé sur l'eau, caméra fixe)
 *   pause(oui)           : met en pause / reprend (physique, chrono, nuages et écume figés)
 *   mode                 : 'titre', 'jeu', 'pause' ou 'arrivee'
 *   course()             : progression (0…1), points de passage passés, chrono (s), arrivée
 *   portraits()          : images des 4 hippos de face (écran de choix de l'animal)
 *   arreter()            : arrête tout et libère la mémoire (à appeler en quittant la page)
 *   lacher(inclinaison)  : relâche le radeau de sa hauteur de départ (inclinaison en degrés)
 *   etat()               : mesures (hauteur, vitesse, inclinaison, pas, images/s…)
 *   simuler(secondes)    : fait avancer la physique tout de suite, sans attendre l'écran (pour les tests)
 *   commande({ x, pete }, i) : joystick gauche/droite (-1…1) et bouton du joueur i (0 = joueur 1), comme une manette (tests)
 *   joueur(i), joueurs() : état d'un joueur / de tous (angle sur le bord, rouge des fesses, bloqué, pète, boules de nuage)
 *   jauge(k, i)          : règle la jauge du joueur i (0…1), pour regarder ses fesses (tests)
 *   placerJoueur(angle, i) : pose le joueur i à un angle du bord (tests ; ne pas y poser 4 joueurs d'un coup : ce saut de
 *                        240 kg peut retourner le radeau, en jeu ils glissent)
 *   corps()              : corps Rapier du radeau (masse, centre de gravité… pour les tests et les réglages)
 *   vue({ position, cible, seuls }) : caméra fixe dans le repère du radeau, pour regarder les personnages de près (tests ;
 *                        seuls = numéros des personnages à montrer) ; null = caméra du jeu, tout le monde visible
 *   son()                : état du son (contexte audio, muet, pets en cours, nombre de sons joués, chocs contre un mur)
 */
const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // angle entre -π et π


export async function demarrer(conteneur, { cfg = CONFIG, lite = false, debug = false, nbJoueurs = 1, hippos = null, ecran = 'jeu', onArrivee = () => {}, onPause = () => {} } = {}) {
  const R = await chargerPhysique();
  const rendu = creerRendu(THREE, conteneur, cfg, { lite });
  const monde = creerMonde(R, cfg);
  const niveau = construireNiveau('essai', { THREE, R, monde, scene: rendu.scene, cfg });
  const parcours = niveau.parcours; // PROVISOIRE : départ, 7 points de passage, arrivée (z le long du chenal)
  const visuel = creerRadeauVisuel(THREE, cfg);
  rendu.scene.add(visuel);
  const horloge = new Horloge(cfg.physique);
  // 1 à 4 joueurs répartis autour du bord, un hippo chacun (choisi sur l'écran de choix de l'animal ; par défaut J1 vert,
  // J2 bleu, J3 gris, J4 orange : SPEC.md §18) ; un seul nuage pour tous les pets.
  const vide = () => ({ x: 0, pete: false });
  let joueurs = [], persos = [], marche = [], piedsMonde = [], tests = [], lu = [], choix = [];
  let nuages = creerNuages(THREE, cfg, rendu.scene, { lite });
  const ecume = creerEcume(THREE, cfg, rendu.scene, { lite }); // sillage en boucles, trait au ras de l'eau, éclaboussures des pieds
  const poids = {}; // masses des joueurs déjà posées sur le radeau (voir peserTous)
  // Les sons (SPEC.md §24) : pets de chaque joueur, plouf, choc contre un mur, musique. Ils ne démarrent qu'après un appui.
  const sons = creerSons(cfg, { lite });
  // Commandes : l'interface (manettes, clavier, écran tactile, créée pour chaque partie) et, pour les tests, commande(c, i).
  // Tout est additionné. Hors du mode « jeu » (titre, pause, arrivée), personne ne commande rien.
  let ui = null, hud = null, mode = 'titre', silence = false;
  const lire = (i) => {
    const o = lu[i];
    if (mode !== 'jeu') { o.x = 0; o.pete = false; return o; }
    const a = ui ? ui.lire(i) : vide(), b = tests[i];
    o.x = Math.max(-1, Math.min(1, a.x + b.x)); o.pete = a.pete || b.pete; return o;
  };

  /** Met les joueurs sur le radeau : liste = numéros de leurs hippos ; angles (radians) = leurs places (sinon répartis). */
  function installer(liste, angles = null) {
    persos.forEach((p) => { visuel.remove(p.groupe); p.liberer(); });
    choix = liste.slice();
    joueurs = creerJoueurs(liste.length, cfg);
    if (angles) joueurs.forEach((j, i) => { j.angle = angles[i]; });
    const H = cfg.personnages.hippos;
    persos = joueurs.map((j, i) => { const p = creerPersonnage(THREE, cfg, H[liste[i] % H.length]); visuel.add(p.groupe); return p; });
    marche = joueurs.map((j) => ({ angle: j.angle, phase: 0, amp: 0, sens: 1 })); // pas chassés en glissant (dessin seulement)
    piedsMonde = joueurs.map(() => ({ x: 0, y: 0, z: 0, bouge: 0 }));
    tests = joueurs.map(vide); lu = joueurs.map(vide);
    poids.angles = null; // le poids des joueurs est à reposer
    sons.remettre(liste); // la hauteur des pets suit le hippo de chaque joueur
  }

  let radeau = null, info = { immersion: 0, profondeur: 0 }, ploufs = 0;
  const vAvant = { x: 0, z: 0 }; // vitesse du radeau juste avant le pas (choc contre un mur)
  let contre = false, dernierChoc = -Infinity, chocs = 0, tempsPas = 0;
  const avant = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, apres = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const photo = (o) => { const t = radeau.corps.translation(), r = radeau.corps.rotation(); o.p.set(t.x, t.y, t.z); o.q.set(r.x, r.y, r.z, r.w); };

  function lacher(inclinaison = cfg.radeau.inclinaisonDepart) {
    if (radeau) monde.removeRigidBody(radeau.corps);
    radeau = creerRadeauPhysique(R, monde, cfg, cfg.radeau.depart, inclinaison);
    poids.angles = null; // nouveau radeau : le poids des joueurs est à reposer
    contre = false;
    info = { immersion: 0, profondeur: 0 };
    photo(avant); photo(apres);
  }

  // ---------- La course (PROVISOIRE, SPEC.md §27) : chrono, points de passage, arrivée ----------
  // Le chrono démarre au premier pet d'un joueur, compte le temps du jeu (il s'arrête donc avec la pause) et s'arrête quand
  // le centre du radeau passe la ligne d'arrivée.
  let chrono = 0, chronoParti = false, passes = 0, arrivee = false, aSignaler = false;
  const progression = (z) => Math.max(0, Math.min(1, (z - parcours.depart) / (parcours.arrivee - parcours.depart)));
  function nouvelleCourse() {
    chrono = 0; chronoParti = false; passes = 0; arrivee = false; aSignaler = false;
    ploufs = 0; chocs = 0; dernierChoc = -Infinity;
    nuages.liberer(); nuages = creerNuages(THREE, cfg, rendu.scene, { lite: leger }); // plus de nuage de la partie d'avant
    ecume.vider();
  }
  function course(dt) {
    if (mode !== 'jeu') return;
    if (!chronoParti && joueurs.some((j) => j.pete)) chronoParti = true;
    if (chronoParti) chrono += dt;
    const z = radeau.corps.translation().z;
    while (passes < parcours.points.length && z >= parcours.points[passes]) passes++;
    if (z >= parcours.arrivee) { arrivee = true; mode = 'arrivee'; aSignaler = true; }
  }
  function signaler() { if (aSignaler) { aSignaler = false; onArrivee({ temps: chrono }); } }

  // Éclaboussure : un anneau d'écume qui s'agrandit et s'efface quand le radeau tombe dans l'eau.
  const anneau = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: cfg.couleurs.eau.ecume, transparent: true, opacity: 0, depthWrite: false }));
  anneau.rotation.x = -Math.PI / 2;
  rendu.scene.add(anneau);
  let eclat = 1;

  // Choc léger contre un mur (son seulement) : on lit les contacts calculés par Rapier, la physique ne change pas.
  // Un choc = un nouveau contact avec un mur, en arrivant assez vite vers lui (config.sons.choc).
  function chocMur() {
    const col = radeau.corps.collider(0), t = radeau.corps.translation();
    let touche = false, approche = 0;
    monde.contactPairsWith(col, (autre) => {
      monde.contactPair(col, autre, (man) => {
        for (let k = 0; k < man.numSolverContacts(); k++) {
          const p = man.solverContactPoint(k), dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
          if (d < 0.5) continue; // contact par-dessous (sol) : pas un mur
          touche = true;
          approche = Math.max(approche, (vAvant.x * dx + vAvant.z * dz) / d); // vitesse vers le mur, juste avant
        }
      });
    });
    const K = cfg.sons.choc;
    if (touche && !contre && approche >= K.vitesseMin && tempsPas - dernierChoc >= K.pause) {
      chocs++; dernierChoc = tempsPas;
      if (!silence) sons.choc(Math.min(1, approche / 3));
    }
    contre = touche;
  }

  /** Un pas de physique (durée fixe dt). */
  function pas(dt) {
    photo(avant);
    const sec = info.immersion === 0;
    info = flottaison(radeau, cfg, niveau.eau);
    // Chaque joueur glisse le long du bord (joystick gauche/droite) ; s'il pète, la poussée part de sa place.
    joueurs.forEach((j, i) => { if (majJoueur(j, dt, cfg, lire(i), joueurs)) pousser(radeau.corps, cfg, j.angle); });
    if (!silence) sons.joueurs(joueurs, lu);
    peserTous(radeau.corps, cfg, joueurs, poids);
    const vy = radeau.corps.linvel().y;
    if (sec && info.immersion > 0 && vy < -cfg.eau.ploufVitesse) {
      ploufs++;
      const force = Math.min(1, -vy / 12), t = radeau.corps.translation();
      eclat = 0; anneau.position.set(t.x, niveau.eau(t.x, t.z) + 0.02, t.z);
      if (!silence) sons.plouf(force);
    }
    const v0 = radeau.corps.linvel(); vAvant.x = v0.x; vAvant.z = v0.z;
    monde.step();
    tempsPas += dt;
    chocMur();
    photo(apres);
    course(dt);
  }

  // ---------- Caméra : derrière et au-dessus du radeau, elle suit en douceur ----------
  const cam = rendu.camera, vise = new THREE.Vector3(), voulu = new THREE.Vector3(), cible = new THREE.Vector3();
  let camNeuve = true;
  function camera(dt, pos, premier = false) {
    const c = cfg.camera;
    voulu.set(pos.x, Math.max(pos.y, niveau.eau(pos.x, pos.z)) + c.hauteur, pos.z - c.distance);
    const k = premier ? 1 : 1 - Math.exp(-c.souplesse * dt);
    cam.position.lerp(voulu, k);
    vise.lerp(cible.set(pos.x, pos.y + 0.5, pos.z + c.viseeDevant), k);
    cam.lookAt(vise);
  }
  /** Écran titre : caméra fixe devant le radeau posé au départ (config.interface.titre.camera). */
  function cameraTitre() {
    const D = cfg.radeau.depart, c = cfg.interface.titre.camera, e = niveau.eau(D.x, D.z);
    cam.position.set(D.x + c.position.x, e + c.position.y, D.z + c.position.z);
    cam.lookAt(vise.set(D.x + c.cible.x, e + c.cible.y, D.z + c.cible.z));
  }

  // ---------- Mesures (panneau) ----------
  const haut = new THREE.Vector3();
  function etat() {
    const t = radeau.corps.translation(), v = radeau.corps.linvel(), r = radeau.corps.rotation();
    haut.set(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    const fond = t.y - cfg.radeau.rayonBoudin;
    return {
      x: t.x, y: t.y, z: t.z, fond, eau: niveau.eau(t.x, t.z), vx: v.x, vy: v.y, vz: v.z, vitesse: Math.hypot(v.x, v.y, v.z),
      vh: Math.hypot(v.x, v.z), wy: radeau.corps.angvel().y,
      inclinaison: (Math.acos(Math.max(-1, Math.min(1, haut.y))) * 180) / Math.PI,
      immersion: info.immersion, ploufs, pas: horloge.pasFaits, temps: horloge.tempsSimule, retard: horloge.retard,
      ...rendu.qualite(),
    };
  }
  let pasSec = 0, pasCompte = 0, panneauT = 0;
  function majPanneau(dt) {
    panneauT += dt;
    if (panneauT < 0.25 || !ui) return;
    const e = etat();
    pasSec = Math.round((horloge.pasFaits - pasCompte) / panneauT); pasCompte = horloge.pasFaits; panneauT = 0;
    const calme = Math.abs(e.vy) < 0.05 && e.immersion > 0;
    ui.montre('etat', e.immersion === 0 ? 'en l\'air' : calme ? 'flotte' : 'dans l\'eau');
    ui.montre('hauteur', `${(e.fond - e.eau).toFixed(2)} m`);
    ui.montre('vitesse', `${e.vy.toFixed(2)} m/s`);
    ui.montre('glisse', `${e.vh.toFixed(2)} m/s`);
    ui.montre('tourne', `${e.wy.toFixed(2)} rad/s`);
    ui.montre('penche', `${e.inclinaison.toFixed(1)}°`);
    ui.compteur(e.fps ? String(Math.round(e.fps)) : '…', leger ? (legerAuto ? 'mode allégé (auto)' : 'mode allégé') : 'mode normal');
    ui.montre('pas', String(pasSec));
    ui.montre('resolution', `${e.largeur} × ${e.hauteur}`);
  }

  // ---------- Mode allégé automatique (SPEC.md §21) ----------
  // Sous config.rendu.legerSous images/s, plusieurs mesures de suite : on passe en mode allégé pour le reste de la visite
  // (résolution plus basse, nuage plus léger), et tout le site aussi (classe « lite », comme l'accueil le fait).
  // Pas dans les tests automatiques (navigateur piloté, sans carte graphique : toujours lent) : ils passent par mesureImages().
  let leger = lite, legerAuto = false, lents = 0;
  const surveilleAuto = !navigator.webdriver;
  function passerEnLeger() {
    if (leger) return;
    leger = true; legerAuto = true;
    document.documentElement.classList.add('lite');
    rendu.alleger();
    nuages.liberer();
    nuages = creerNuages(THREE, cfg, rendu.scene, { lite: true });
  }
  function surveille(fps) {
    if (leger) return;
    if (fps < cfg.rendu.legerSous) { if (++lents >= cfg.rendu.legerApres) passerEnLeger(); } else lents = 0;
  }

  // ---------- Écrans : titre, partie, pause ----------
  const surPause = () => { if (mode === 'jeu') onPause(); };
  function libererCommandes() { if (ui) { ui.liberer(); ui = null; } if (hud) { hud.liberer(); hud = null; } }
  /** Nouvelle partie : les joueurs (hippos choisis) sur le radeau, lâché au départ ; chrono à zéro. */
  function partie(liste) {
    libererCommandes();
    mode = 'jeu';
    installer(liste);
    nouvelleCourse();
    ui = creerInterface(conteneur, { cfg, nbJoueurs: liste.length, debug, onPause: surPause, onLacher: () => lacher(cfg.radeau.relacherInclinaison * (Math.random() * 2 - 1)) });
    hud = creerHud(conteneur, { cfg, noms: liste.map((_, i) => cfg.interface.pseudos[i]), points: cfg.parcours.points, onPause: surPause });
    lacher();
    camNeuve = true; dernier = null; horloge.reprendre();
  }
  /**
   * Écran titre : le radeau posé sur l'eau au départ (il tombe et se pose sans bruit, les 4 hippos répartis tout autour),
   * puis la scène est figée (plus de physique) et les hippos sont dessinés sur la moitié arrière, visages vers la caméra.
   * Figée, car 240 kg d'un seul côté pencheraient (ou retourneraient) le radeau : c'est un décor, pas une partie.
   */
  function titre() {
    libererCommandes();
    mode = 'titre';
    installer(cfg.personnages.hippos.map((_, i) => i));
    nouvelleCourse();
    lacher();
    silence = true;
    for (let k = 0, n = Math.round(6 / cfg.physique.pasFixe); k < n; k++) pas(cfg.physique.pasFixe); // il tombe et se pose
    silence = false;
    ploufs = 0; chocs = 0;
    photo(avant); photo(apres);
    cfg.interface.titre.angles.forEach((a, i) => { if (joueurs[i]) joueurs[i].angle = marche[i].angle = (a * Math.PI) / 180; });
    eclat = 1; anneau.material.opacity = 0;
    ecume.vider();
    dernier = null; horloge.reprendre();
  }
  function pause(oui) {
    if (oui && mode === 'jeu') {
      mode = 'pause';
      // Les pets en cours s'arrêtent ; s'il tient encore son bouton à la reprise, le joueur repart.
      joueurs.forEach((j) => { j.pete = false; });
      lu.forEach((o) => { o.x = 0; o.pete = false; });
      sons.joueurs(joueurs, lu);
      if (hud) hud.pause(true);
    } else if (!oui && mode === 'pause') {
      mode = 'jeu';
      dernier = null; horloge.reprendre(); // pas de rattrapage du temps passé en pause
      if (hud) hud.pause(false);
    }
  }

  // ---------- Portraits des 4 hippos (écran de choix de l'animal) ----------
  // Dessinés une fois avec le même moteur de rendu (un coin de l'écran, lu aussitôt) : pas de second contexte WebGL.
  let portraitsFaits = null;
  function portraits() {
    if (portraitsFaits) return portraitsFaits;
    const r = rendu.renderer, gl = r.getContext(), K = cfg.couleurs, taille = new THREE.Vector2();
    r.getSize(taille);
    const css = Math.max(48, Math.floor(Math.min(200, taille.x, taille.y))), S = Math.round(css * r.getPixelRatio());
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(K.decor.ciel);
    sc.add(new THREE.HemisphereLight(K.lumiere.ciel, K.lumiere.sol, 2.2));
    const so = new THREE.DirectionalLight(K.lumiere.soleil, 1.6);
    so.position.set(-3, 6, 8); sc.add(so);
    const vue = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
    const px = new Uint8Array(S * S * 4), cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c2 = cv.getContext('2d'), img = c2.createImageData(S, S);
    r.setScissorTest(true); r.setViewport(0, 0, css, css); r.setScissor(0, 0, css, css);
    portraitsFaits = cfg.personnages.hippos.map((hp) => {
      const p = creerPersonnage(THREE, cfg, hp);
      sc.add(p.groupe);
      vue.position.set(0, 1.32, 3.4); vue.lookAt(0, 1.08, 0.15); // tête et haut du corps, de face
      r.render(sc, vue);
      gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); // lignes à l'endroit
      c2.putImageData(img, 0, 0);
      sc.remove(p.groupe); p.liberer();
      return cv.toDataURL('image/png');
    });
    r.setScissorTest(false); r.setViewport(0, 0, taille.x, taille.y);
    return portraitsFaits;
  }

  // ---------- La boucle ----------
  let raf = 0, dernier = null, fini = false, vueFixe = null;
  const pos = new THREE.Vector3(), fessesMonde = new THREE.Vector3(), dehors = new THREE.Vector3(), vRadeau = new THREE.Vector3();
  const tete = new THREE.Vector3(), tetes = [];
  function image(ts) {
    if (fini) return;
    raf = requestAnimationFrame(image);
    const dt = dernier == null ? 0 : (ts - dernier) / 1000;
    dernier = ts;
    if (mode === 'pause') { rendu.dessiner(); return; } // tout est figé : on redessine seulement (taille de l'écran qui change)
    if (ui) ui.lireManettes(); // manettes (Gamepad API) : lues une fois par image, avant les pas de physique
    const alpha = mode === 'titre' ? 1 : horloge.avancer(dt, pas); // écran titre : décor figé
    signaler();
    // Dessin entre l'état d'avant et l'état d'après le dernier pas : mouvement fluide à toute fréquence d'écran.
    visuel.position.lerpVectors(avant.p, apres.p, alpha);
    visuel.quaternion.slerpQuaternions(avant.q, apres.q, alpha);
    pos.copy(visuel.position);
    // Chaque hippo sur le rebord, TOUJOURS tourné vers le centre (SPEC.md §22) : en glissant, il se déplace de côté à petits
    // pas chassés, les mains sur le boudin. Ses fesses rougissent avec le gaz utilisé.
    let maj = false;
    const P = cfg.personnages, kPas = 1 - Math.exp(-10 * dt);
    joueurs.forEach((j, i) => {
      const place = placeDessin(j.angle, cfg), perso = persos[i], m = marche[i];
      const glisse = ecart(j.angle - m.angle); m.angle = j.angle;
      const bouge = Math.abs(glisse) > 1e-5;
      if (bouge) {
        m.sens = glisse > 0 ? -1 : 1; // l'angle monte quand il va vers sa droite, c'est-à-dire vers -x dans son repère
        m.phase += ((Math.abs(glisse) * Math.hypot(place.x, place.z)) / P.pas.longueur) * Math.PI;
      }
      m.amp += ((bouge ? 1 : 0) - m.amp) * kPas;
      perso.jambes(m.phase, m.amp * (P.pas.angle * Math.PI) / 180, m.sens);
      perso.groupe.position.set(place.x, place.y, place.z);
      perso.groupe.rotation.y = j.angle + Math.PI;
      perso.rougir(j.rouge);
      // Éclaboussure autour de ses pieds : dans l'eau, juste au bord du tube turquoise.
      const f = piedsMonde[i], rf = cfg.radeau.forme.tube.exterieur + 0.05;
      fessesMonde.set(place.dx * rf, 0, place.dz * rf).applyQuaternion(visuel.quaternion).add(visuel.position);
      f.x = fessesMonde.x; f.z = fessesMonde.z; f.bouge = m.amp;
      if (j.pete && dt > 0) {
        if (!maj) { visuel.updateMatrixWorld(); maj = true; }
        // Le jet part juste sous ses fesses, toujours vers l'extérieur du radeau (à l'opposé de la poussée).
        const sx = place.dx, sz = place.dz;
        perso.groupe.updateMatrixWorld();
        const point = perso.groupe.localToWorld(fessesMonde.copy(perso.fesses));
        dehors.set(sx, 0, sz).applyQuaternion(visuel.quaternion).setY(0).normalize();
        const v = radeau.corps.linvel();
        nuages.lacher(point, dehors, vRadeau.set(v.x, 0, v.z), dt, i);
      }
    });
    nuages.maj(dt, niveau.eau);
    ecume.maj(dt, pos, piedsMonde, niveau.eau);
    if (vueFixe) { cam.position.copy(visuel.localToWorld(cible.copy(vueFixe.position))); cam.lookAt(visuel.localToWorld(vise.copy(vueFixe.cible))); }
    else if (mode === 'titre') cameraTitre();
    else { camera(dt, pos, dt === 0 || camNeuve); camNeuve = false; }
    niveau.maj(dt);
    if (eclat < 1) {
      eclat = Math.min(1, eclat + dt / 0.8);
      anneau.scale.setScalar(1.6 + eclat * 3);
      anneau.material.opacity = 0.8 * (1 - eclat);
    }
    if (hud) majHud(alpha);
    if (rendu.mesure(dt) && surveilleAuto) surveille(rendu.qualite().fps);
    rendu.dessiner();
    majPanneau(dt);
  }
  /** Barre de progression, chrono et pseudos au-dessus des têtes (projetés sur l'écran). */
  function majHud(alpha) {
    visuel.updateMatrixWorld();
    cam.updateMatrixWorld();
    const w = rendu.canvas.clientWidth, hh = rendu.canvas.clientHeight, dessus = cfg.personnages.taille + 0.3;
    persos.forEach((p, i) => {
      p.groupe.getWorldPosition(tete); tete.y += dessus; tete.project(cam);
      const o = tetes[i] || (tetes[i] = {});
      o.x = ((tete.x + 1) / 2) * w; o.y = ((1 - tete.y) / 2) * hh; o.vu = tete.z > -1 && tete.z < 1 && p.groupe.visible;
    });
    tetes.length = persos.length;
    const enCours = mode === 'jeu' && chronoParti && !arrivee ? alpha * cfg.physique.pasFixe : 0; // centièmes fluides entre deux pas
    hud.maj({ progression: progression(pos.z), chrono: chrono + enCours, tetes });
  }
  const auRetour = () => { if (!document.hidden) { dernier = null; horloge.reprendre(); } };
  document.addEventListener('visibilitychange', auRetour);

  if (ecran === 'titre') titre();
  else partie(hippos || Array.from({ length: Math.max(1, Math.min(cfg.joueurs.max, nbJoueurs)) }, (_, i) => i));
  raf = requestAnimationFrame(image);

  return {
    partie, titre, pause, portraits, lacher, etat,
    recommencer() { partie(choix); },
    get mode() { return mode; },
    /** La course : progression (0…1), points de passage passés, chrono (s), chrono parti, arrivée, positions (z). */
    course: () => ({ progression: progression(radeau.corps.translation().z), passes, chrono, parti: chronoParti, arrivee,
      depart: parcours.depart, ligne: parcours.arrivee, points: parcours.points.slice() }),
    simuler(secondes) {
      const n = Math.round(secondes / cfg.physique.pasFixe);
      for (let i = 0; i < n && mode !== 'pause'; i++) pas(cfg.physique.pasFixe);
      signaler();
      return etat();
    },
    commande(c, i = 0) { Object.assign(tests[i], c); },
    placerJoueur(angle, i = 0) { joueurs[i].angle = angle; },
    /** Tests : règle la jauge du joueur i (0 = fesses normales, 1 = rouges), sans péter. */
    jauge(k, i = 0) { joueurs[i].rouge = k; joueurs[i].bloque = false; },
    joueur(i = 0) {
      const j = joueurs[i], p = persos[i];
      p.rougir(j.rouge); // couleur des fesses à jour, même entre deux images
      return { angle: j.angle, rouge: j.rouge, bloque: j.bloque, pete: j.pete, nuages: nuages.actives(), hippo: choix[i],
        orientation: ecart(p.groupe.rotation.y - j.angle - Math.PI), jambes: marche[i].amp, jambesAngles: p.jambesAngles(),
        fesses: '#' + p.couleurFesses().getHexString(), place: placeSurBord(j.angle, cfg), dessin: placeDessin(j.angle, cfg) };
    },
    joueurs() { return joueurs.map((_, i) => this.joueur(i)); },
    /** Tests : nombre de boucles d'écume du sillage à l'écran. */
    ecume: () => ({ boucles: ecume.boucles() }),
    /** Tests : pièces du radeau dessiné (poignées, pinces). */
    piecesRadeau: () => ({ ...visuel.userData }),
    get nbJoueurs() { return joueurs.length; },
    /** Corps Rapier du radeau (tests et réglages depuis la console : masse(), localCom()…). */
    corps: () => radeau.corps,
    /** Tests : une mesure d'images/s, comme celles faites chaque seconde (mode allégé automatique). */
    mesureImages(fps) { surveille(fps); },
    leger: () => ({ leger, auto: legerAuto }),
    /** Tests : état du son (contexte audio, muet, pets en cours, nombre de sons joués) et chocs contre un mur. */
    son: () => ({ ...sons.etat(), chocs }),
    /** Tests : caméra fixe dans le repère du radeau ({ position, cible } en mètres), null = caméra du jeu. */
    vue(v) { vueFixe = v; if (!v) vise.copy(pos); persos.forEach((p, i) => { p.groupe.visible = !(v && v.seuls) || v.seuls.includes(i); }); },
    /** Couleurs de l'image affichée (pour les tests : l'image n'est pas vide). */
    echantillon() {
      rendu.dessiner();
      const gl = rendu.renderer.getContext(), w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight;
      const px = new Uint8Array(w * hh * 4);
      gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let eau = 0, ciel = 0, radeauPx = 0, total = 0;
      for (let i = 0; i < px.length; i += 4 * 7) {
        const r = px[i], g = px[i + 1], b = px[i + 2]; total++;
        if (b > 150 && r < 120 && g > 120) eau++;
        else if (r > 180 && g > 200 && b > 225) ciel++;
        else if (r > 200 && g > 150 && g < 215 && b > 120 && b < 180) radeauPx++;
      }
      return { eau: eau / total, ciel: ciel / total, radeau: radeauPx / total };
    },
    arreter() {
      fini = true; cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', auRetour);
      visuel.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      anneau.geometry.dispose(); anneau.material.dispose(); nuages.liberer(); ecume.liberer(); sons.liberer();
      libererCommandes(); niveau.liberer(); monde.free(); rendu.liberer();
    },
  };
}
