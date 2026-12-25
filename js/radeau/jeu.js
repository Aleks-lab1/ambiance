// Jeu du radeau : la boucle de jeu. Assemble la physique (Rapier, pas de temps fixe), le niveau, le radeau, le
// dessin (Three.js, interpolé entre deux pas de physique), la caméra, l'interface et les sons.
// 1 à 4 joueurs sur le même radeau ; chacun glisse le long du bord (joystick gauche/droite), pète (bouton maintenu) et a sa
// propre jauge (ses fesses rougissent puis récupèrent). Règles : SPEC.md §15 à §17.
// Un seul moteur de l'écran titre à l'arrivée (SPEC.md §27), sans recharger la 3D : modes « titre » (fond de l'écran titre
// et des menus : les 4 hippos sur le radeau, caméra fixe), « jeu », « pause » (tout est figé, chrono compris) et « arrivee »
// (le radeau a passé la ligne : chrono arrêté, plus de commandes).
// Le parcours de la démo (PARCOURS.md) suit un chemin (js/radeau/chemin.js) : la progression, les points de passage,
// l'arrivée et la caméra se repèrent par la distance parcourue le long de ce chemin (s). Mort (chute hors du chenal ou
// « Retour au dernier point ») : le radeau revient au dernier point de passage passé, le compteur de morts augmente.
import * as THREE from '../../vendor/3d/three.module.min.js';
import { CONFIG } from './config.js';
import { chargerPhysique, creerMonde, Horloge } from './physique.js';
import { creerRadeauPhysique, flottaison, creerRadeauVisuel } from './radeau.js';
import { construireNiveau } from './niveaux.js';
import { creerEcume } from './ecume.js';
import { creerJoueurs, majJoueur, pousser, peserTous, placeSurBord, placeDessin, creerPersonnage, creerNuages } from './joueurs.js';
import { creerRendu } from './rendu.js';
import { creerInterface } from './ui.js';
import { Fenetre } from './fenetre.js';
import { creerHud } from './hud.js';
import { creerSons } from './audio.js';
import { GROUPES, groupes } from './groupes.js';

/**
 * Démarre le moteur dans `conteneur` (un élément qui a une taille). ecran = 'titre' (écran titre) ou 'jeu' (une partie tout
 * de suite, hippos = numéros des hippos des joueurs). onArrivee({ temps, morts }) : le radeau a passé la ligne d'arrivée ;
 * onPause() : un joueur demande la pause (Échap, Start, bouton à l'écran). → API :
 *   partie(hippos, opts) : nouvelle partie (hippos[i] = hippo du joueur i) : le radeau est lâché au départ, chrono à zéro ;
 *                          opts = { noms, externe(i) } (manettes-téléphones) ; lireJauge(i, o), nomsJoueurs(liste)
 *   recommencer()        : même partie, depuis le départ
 *   titre()              : retour à l'écran titre (les 4 hippos, radeau posé sur l'eau, caméra fixe)
 *   pause(oui)           : met en pause / reprend (physique, chrono, nuages et écume figés)
 *   mode                 : 'titre', 'jeu', 'pause' ou 'arrivee'
 *   course()             : progression (0…1), points de passage passés, chrono (s), arrivée, morts, s et d (place sur le chemin)
 *   retour()             : retour au dernier point de passage (comme le bouton « Retour au dernier point ») : une mort de plus
 *   placerRadeau(s, d, hauteur) : pose le radeau sur le chemin (tests) ; chemin : le chemin du parcours (a, localiser…)
 *   obstacles()          : état des obstacles qui bougent (pendule : angle, position du rondin)
 *   camera()             : distance de la caméra au radeau utilisée (m) et sa position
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
 *   vue({ position, cible, seuls, monde }) : caméra fixe dans le repère du radeau, pour regarder les personnages de près
 *                        (tests ; seuls = numéros des personnages à montrer ; monde = position et cible données dans le
 *                        monde : captures du décor) ; null = caméra du jeu, tout le monde visible
 *   son()                : état du son (contexte audio, muet, pets en cours, nombre de sons joués, chocs contre un mur)
 */
const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // angle entre -π et π
// Le radeau touche le décor (berges, sol) et les obstacles ; les hippos aussi (une capsule autour de chacun, attachée au radeau).
const FILTRE_RADEAU = groupes(GROUPES.radeau, GROUPES.decor | GROUPES.obstacle);
const FILTRE_HIPPO = groupes(GROUPES.hippo, GROUPES.decor | GROUPES.obstacle);


export async function demarrer(conteneur, { cfg = CONFIG, lite = false, debug = false, tv = false, nbJoueurs = 1, hippos = null, ecran = 'jeu', onArrivee = () => {}, onPause = () => {} } = {}) {
  const R = await chargerPhysique();
  // Profil télé (?tv=1, SPEC.md §44) : le régulateur du rendu baisse résolution, distance, puis passe en mode allégé.
  // Pas dans les tests automatiques (navigateur piloté, toujours lent) : ils passent par essaiTv().
  const rendu = creerRendu(THREE, conteneur, cfg, { lite, tv, auto: !navigator.webdriver, onLeger: () => passerEnLeger() });
  const monde = creerMonde(R, cfg);
  const niveau = construireNiveau(cfg.parcours.niveau, { THREE, R, monde, scene: rendu.scene, cfg });
  const parcours = niveau.parcours, chemin = niveau.chemin; // départ, points de passage, arrivée : s (m) le long du chemin
  /** Point du chemin à s, décalé de d sur le côté ; prolongé en ligne droite avant le début et après la fin. */
  const pointLu = {}; // objets réutilisés : aucune allocation par image (SPEC.md §44)
  const surChemin = (s, d = 0, o = {}) => {
    const p = chemin.a(s, d, pointLu), hors = s < 0 ? s : s > chemin.longueur ? s - chemin.longueur : 0;
    o.x = p.x + p.tx * hors; o.z = p.z + p.tz * hors; o.cap = p.cap; o.tx = p.tx; o.tz = p.tz;
    return o;
  };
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
    nettoyerEclatement(); // un éclatement en cours : les hippos reviennent sur le radeau avant d'être remplacés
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
  const ici = { courant: { x: 0, z: 0 }, pente: { x: 0, z: 0 }, entrainement: 0, indice: 0, s: 0, vitesse: 0, angle: 0 }; // l'eau sous le radeau (eauIci)
  const vAvant = { x: 0, z: 0 }; // vitesse du radeau juste avant le pas (choc contre un mur)
  let contre = false, dernierChoc = -Infinity, chocs = 0, tempsPas = 0;
  const avant = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, apres = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const photo = (o) => { const t = radeau.corps.translation(), r = radeau.corps.rotation(); o.p.set(t.x, t.y, t.z); o.q.set(r.x, r.y, r.z, r.w); };

  /**
   * Lâche le radeau à `place` ({ s, x, z, cap } : le départ par défaut), `hauteur` m au-dessus de l'eau, tourné dans le
   * sens du chenal (son avant vers l'avant du parcours) et incliné de `inclinaison` degrés.
   */
  function lacher(inclinaison = cfg.radeau.inclinaisonDepart, place = parcours.depart, hauteur = cfg.radeau.hauteurDepart) {
    nettoyerEclatement();
    if (radeau) monde.removeRigidBody(radeau.corps); // ses formes (et celles des hippos) partent avec lui
    const y = niveau.eau(place.x, place.z) + hauteur;
    radeau = creerRadeauPhysique(R, monde, cfg, { x: place.x, y, z: place.z }, inclinaison, place.cap, FILTRE_RADEAU);
    creerFormesHippos();
    poids.angles = null; // nouveau radeau : le poids des joueurs est à reposer
    contre = false;
    info = { immersion: 0, profondeur: 0 };
    suivi = chemin.localiser(place.x, place.z, chemin.a((place.s != null ? place.s : 0)).i, 8);
    ici.indice = suivi.indice;
    suiviVue = { ...suivi };
    photo(avant); photo(apres);
  }

  // ---------- Les hippos touchés par les obstacles (réponse 2 de l'utilisateur, PROVISOIRE) ----------
  // Une capsule autour de chaque hippo, attachée au radeau, sans poids (le poids des joueurs : peserTous). Un obstacle qui
  // la touche pousse donc le radeau, et fait glisser le hippo le long du bord (config.obstacles.pousseHippo).
  let formesHippos = [];
  const vuAngles = [];
  function creerFormesHippos() {
    const H = cfg.obstacles.hippo;
    formesHippos = joueurs.map(() => monde.createCollider(R.ColliderDesc.capsule(Math.max(0.01, H.hauteur / 2 - H.rayon), H.rayon)
      .setDensity(0).setFriction(0.3).setRestitution(0.1).setCollisionGroups(FILTRE_HIPPO), radeau.corps));
    vuAngles.length = 0;
    placerFormesHippos();
  }
  function placerFormesHippos() {
    const H = cfg.obstacles.hippo;
    for (let i = 0; i < joueurs.length; i++) {
      const j = joueurs[i];
      if (vuAngles[i] === j.angle || !formesHippos[i]) continue;
      vuAngles[i] = j.angle;
      const p = placeDessin(j.angle, cfg, placeH);
      p.y += H.hauteur / 2;
      formesHippos[i].setTranslationWrtParent(p);
    }
  }
  const qRadeau = new THREE.Quaternion(), centre = new THREE.Vector3(), tangente = new THREE.Vector3(), placeH = {};
  // Lecture des contacts sans rien créer à chaque pas (SPEC.md §44) : fonctions faites une fois, état dans ces variables.
  let pousse = 0, colH = null;
  const pointH = (man) => {
    for (let k = 0; k < man.numSolverContacts(); k++) {
      const c = man.solverContactPoint(k);
      pousse += (centre.x - c.x) * tangente.x + (centre.z - c.z) * tangente.z; // l'obstacle pousse le hippo de ce côté
    }
  };
  const paireH = (autre) => { if (estObstacle(autre)) monde.contactPair(colH, autre, pointH); };
  const estObstacle = (c) => ((c.collisionGroups() >>> 16) & GROUPES.obstacle) !== 0;
  function pousseHippos(dt) {
    if (!formesHippos.length) return;
    const r = radeau.corps.rotation(), t = radeau.corps.translation(), H = cfg.obstacles.hippo;
    qRadeau.set(r.x, r.y, r.z, r.w);
    for (let i = 0; i < joueurs.length; i++) {
      const j = joueurs[i], col = formesHippos[i];
      if (!col) continue;
      const p = placeDessin(j.angle, cfg, placeH);
      centre.set(p.x, p.y + H.hauteur / 2, p.z).applyQuaternion(qRadeau).add(t);
      tangente.set(Math.cos(j.angle), 0, -Math.sin(j.angle)).applyQuaternion(qRadeau); // sens où l'angle augmente
      pousse = 0; colH = col;
      monde.contactPairsWith(col, paireH);
      if (Math.abs(pousse) > 1e-3) j.angle = ecart(j.angle + (Math.sign(pousse) * cfg.obstacles.pousseHippo * dt) / Math.hypot(p.x, p.z));
    }
  }

  // ---------- Les piques et l'éclatement (retours de l'utilisateur après la section 1, PROVISOIRE) ----------
  // Le radeau (ou un hippo : config.obstacles.piques.hippos) touche un obstacle à piques → il éclate : il disparaît en
  // morceaux lancés en l'air, les hippos sont projetés et tombent à l'eau ; au bout de config.obstacles.explosion.duree s,
  // retour au dernier point de passage (une mort de plus, le chrono continue). Rien de cela n'est visible dans la vidéo.
  // Fonctions faites une fois (aucune allocation par pas, SPEC.md §44) ; l'état est dans ces variables.
  let pique = false, colP = null, parP = '', typeP = '';
  const contactP = (man) => {
    if (pique) return;
    for (let k = 0; k < man.numContacts(); k++) if (man.contactDist(k) <= cfg.obstacles.piques.contact) { pique = true; cause = { obstacle: typeP, par: parP }; return; }
  };
  const paireP = (autre) => {
    if (pique) return;
    const type = niveau.obstacles.tue(autre);
    if (!type) return;
    typeP = type; monde.contactPair(colP, autre, contactP);
  };
  const regarde = (col, par) => { if (pique || !col) return; colP = col; parP = par; monde.contactPairsWith(col, paireP); };
  function surLesPiques() {
    pique = false;
    for (let i = 0; i < radeau.formes.length; i++) regarde(radeau.formes[i], 'radeau');
    if (cfg.obstacles.piques.hippos) for (let i = 0; i < formesHippos.length; i++) regarde(formesHippos[i], 'hippo');
    return pique;
  }
  let eclatement = null, eclatements = 0, cause = null; // cause : le dernier obstacle à piques touché, et par qui
  const morceauxGeo = [], morceauxMat = [];
  /** Géométries et matières des morceaux du radeau (faites une seule fois) : bouts du tube, du boudin, planches. */
  function preparerMorceaux() {
    if (morceauxGeo.length) return;
    const F = cfg.radeau.forme, K = cfg.couleurs.radeau;
    const arc = (R, r, a) => new THREE.TorusGeometry(R, r, 6, 4, a).rotateZ(-a / 2).rotateX(Math.PI / 2).translate(-R, 0, 0);
    const Rt = (F.tube.interieur + F.tube.exterieur) / 2, rt = (F.tube.exterieur - F.tube.interieur) / 2;
    morceauxGeo.push(arc(Rt, rt, (Math.PI * 2) / 10 * 0.9), arc(F.boudin.axe, F.boudin.rayon, (Math.PI * 2) / 10 * 0.9), new THREE.BoxGeometry(1, 0.06, 0.34));
    morceauxMat.push(...[K.tube, K.boudin, K.plancher].map((c) => new THREE.MeshLambertMaterial({ color: c })));
  }
  const auHasard = ([a, b]) => a + Math.random() * (b - a);
  const vLocal = new THREE.Vector3(), qPiece = new THREE.Quaternion(), axeY = new THREE.Vector3(0, 1, 0);
  function eclater() {
    const E = cfg.obstacles.explosion, F = cfg.radeau.forme, vr = radeau.corps.linvel();
    preparerMorceaux();
    eclatements++;
    // Les pets s'arrêtent, plus personne ne commande.
    joueurs.forEach((j) => { j.pete = false; });
    lu.forEach((o) => { o.x = 0; o.pete = false; });
    if (!silence) { sons.joueurs(joueurs, lu); sons.eclatement(); } // son : fichier de l'utilisateur s'il y en a un (sinon rien)
    radeau.corps.setEnabled(false); // le radeau ne touche plus rien (ses formes et celles des hippos)
    // Le dessin à la place du radeau au moment du choc (entre deux images, ou dans simuler(), il peut être en retard).
    visuel.position.copy(apres.p); visuel.quaternion.copy(apres.q);
    joueurs.forEach((j, i) => { const pl = placeDessin(j.angle, cfg); persos[i].groupe.position.set(pl.x, pl.y, pl.z); persos[i].groupe.rotation.set(0, j.angle + Math.PI, 0); });
    visuel.updateMatrixWorld(true);
    const c = visuel.position, morceaux = [];
    const lance = (geo, mat, x, y, z, a) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(visuel.localToWorld(vLocal.set(x, y, z)));
      m.quaternion.copy(visuel.quaternion).multiply(qPiece.setFromAxisAngle(axeY, a));
      rendu.scene.add(m);
      const dx = m.position.x - c.x, dz = m.position.z - c.z, l = Math.hypot(dx, dz) || 1, va = auHasard(E.vitesse);
      morceaux.push({ m, v: new THREE.Vector3((dx / l) * va + vr.x * 0.4, auHasard(E.monte), (dz / l) * va + vr.z * 0.4),
        w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), vw: E.tourne * (0.5 + Math.random() / 2), dans: false });
      return m;
    };
    const Rt = (F.tube.interieur + F.tube.exterieur) / 2, yt = (F.tube.haut + F.tube.bas) / 2;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, b = a + Math.PI / 10;
      lance(morceauxGeo[0], morceauxMat[0], Rt * Math.cos(a), yt, Rt * Math.sin(a), -a);
      lance(morceauxGeo[1], morceauxMat[1], F.boudin.axe * Math.cos(b), F.boudin.hauteur, F.boudin.axe * Math.sin(b), -b);
    }
    for (let k = -2; k <= 2; k++) { // planches du plancher, chacune à sa longueur
      const z = k * 0.42, L = 2 * Math.sqrt(Math.max(0.1, F.plancher.rayon ** 2 - z * z));
      lance(morceauxGeo[2], morceauxMat[2], 0, F.plancher.haut, z, 0).scale.x = L * 0.9;
    }
    // Les hippos quittent le radeau (même place à l'écran) et sont projetés vers l'extérieur.
    const hippos = persos.map((p) => {
      rendu.scene.attach(p.groupe);
      const dx = p.groupe.position.x - c.x, dz = p.groupe.position.z - c.z, l = Math.hypot(dx, dz) || 1;
      return { p, v: new THREE.Vector3((dx / l) * E.hippoVitesse + vr.x * 0.4, E.hippoMonte, (dz / l) * E.hippoVitesse + vr.z * 0.4),
        w: new THREE.Vector3(-dz / l, 0, dx / l), vw: E.hippoTourne, dans: false, t: Math.random() * 6 };
    });
    // Chacun retombe dans l'eau du chenal, jamais sur la berge (il y serait caché sous le sol) : on vise le point d'arrivée
    // prévu, ramené à `bord` m à l'intérieur du chenal.
    const vise = (o, flotte, bord) => {
      const obj = o.m || o.p.groupe, y = obj.position.y, e = niveau.eau(obj.position.x, obj.position.z);
      const T = (o.v.y + Math.sqrt(o.v.y * o.v.y + 2 * g * Math.max(0, y - (e - flotte)))) / g;
      const lx = obj.position.x + o.v.x * T, lz = obj.position.z + o.v.z * T;
      const l = chemin.localiser(lx, lz, suivi.indice, 10), ici = chemin.a(l.s), lim = ici.largeur / 2 - bord;
      if (Math.abs(l.d - ici.dc) <= lim) return;
      const cible = chemin.a(l.s, ici.dc + Math.sign(l.d - ici.dc) * lim);
      o.v.x = (cible.x - obj.position.x) / T; o.v.z = (cible.z - obj.position.z) / T;
    };
    const g = cfg.physique.gravite;
    morceaux.forEach((o) => vise(o, 0.08, 0.3));
    hippos.forEach((o) => vise(o, E.flotte, 0.9));
    visuel.visible = false;
    eclatement = { t: 0, morceaux, hippos };
  }
  /** Un pas pendant l'éclatement : morceaux et hippos tombent puis flottent ; à la fin, retour au dernier point. */
  function pasEclatement(dt) {
    const E = cfg.obstacles.explosion, g = cfg.physique.gravite;
    const tombe = (o, flotte) => {
      const obj = o.m || o.p.groupe;
      if (!o.dans) {
        o.v.y -= g * dt;
        obj.position.addScaledVector(o.v, dt);
        obj.rotateOnWorldAxis(o.w, o.vw * dt);
        const e = niveau.eau(obj.position.x, obj.position.z);
        if (obj.position.y <= e - flotte && o.v.y < 0) {
          o.dans = true; obj.position.y = e - flotte; o.v.y = 0;
          if (o.p && eclat >= 1) { eclat = 0; anneau.position.set(obj.position.x, e + 0.02, obj.position.z); } // éclaboussure
        }
        return;
      }
      // Dans l'eau : il flotte et ralentit ; un morceau tourne encore un peu, un hippo reste sur le dos et se balance.
      const amorti = Math.exp(-1.6 * dt);
      o.v.x *= amorti; o.v.z *= amorti; o.vw *= amorti;
      obj.position.x += o.v.x * dt; obj.position.z += o.v.z * dt;
      if (o.m) obj.rotateOnWorldAxis(o.w, o.vw * dt);
      if (o.p) { o.t += dt; obj.position.y = niveau.eau(obj.position.x, obj.position.z) - flotte + Math.sin(o.t * 3) * 0.04; }
    };
    for (const o of eclatement.morceaux) tombe(o, 0.08);
    for (const o of eclatement.hippos) tombe(o, E.flotte);
    eclatement.t += dt;
    if (eclatement.t >= E.duree) { nettoyerEclatement(); mourir(); }
  }
  /** Fin de l'éclatement : morceaux retirés, hippos remis sur le radeau (à leur place), radeau de nouveau visible. */
  function nettoyerEclatement() {
    if (!eclatement) return;
    for (const o of eclatement.morceaux) rendu.scene.remove(o.m);
    for (const o of eclatement.hippos) { visuel.add(o.p.groupe); o.p.groupe.rotation.set(0, 0, 0); }
    visuel.visible = true;
    eclatement = null;
  }

  // ---------- La course (PROVISOIRE, SPEC.md §27) : chrono, points de passage, arrivée ----------
  // Le chrono démarre au premier pet d'un joueur, compte le temps du jeu (il s'arrête donc avec la pause) et s'arrête quand
  // le centre du radeau passe la ligne d'arrivée.
  let chrono = 0, chronoParti = false, passes = 0, arrivee = false, aSignaler = false, morts = 0;
  let suivi = { indice: 0, s: 0, d: 0 }, suiviVue = { indice: 0, s: 0, d: 0 }; // place sur le chemin (physique, dessin)
  // Barre de progression : 0 au départ, puis le trait n de la barre (config.parcours.barre, vidéo) au point de passage n ;
  // entre deux, au prorata du chemin ; du point 7 à la ligne d'arrivée, jusqu'à 100 % (SPEC.md §42).
  const reperes = [[parcours.depart.s, 0], ...parcours.points.map((p, i) => [p.s, cfg.parcours.barre[i]]), [parcours.arrivee, 1]];
  function progression(s) {
    let k = 0;
    while (k < reperes.length - 2 && s > reperes[k + 1][0]) k++;
    const [s0, f0] = reperes[k], [s1, f1] = reperes[k + 1];
    return Math.max(0, Math.min(1, f0 + ((s - s0) * (f1 - f0)) / (s1 - s0)));
  }
  function nouvelleCourse() {
    chrono = 0; chronoParti = false; passes = 0; arrivee = false; aSignaler = false; morts = 0;
    ploufs = 0; chocs = 0; dernierChoc = -Infinity;
    nuages.liberer(); nuages = creerNuages(THREE, cfg, rendu.scene, { lite: leger }); // plus de nuage de la partie d'avant
    ecume.vider();
  }
  function course(dt) {
    if (mode !== 'jeu') return;
    if (!chronoParti && joueurs.some((j) => j.pete)) chronoParti = true;
    if (chronoParti) chrono += dt;
    const t = radeau.corps.translation();
    suivi = chemin.localiser(t.x, t.z, suivi.indice, 6, suivi); // le même objet (suiviVue en est une copie à part)
    while (passes < parcours.points.length && suivi.s >= parcours.points[passes].s) passes++;
    if (t.y < niveau.eau(t.x, t.z) - cfg.parcours.chute) { mourir(); return; } // tombé hors du chenal
    if (suivi.s >= parcours.arrivee) { arrivee = true; mode = 'arrivee'; aSignaler = true; }
  }
  /**
   * Mort (chute, ou un joueur demande le retour) : le radeau revient au dernier point de passage passé (au départ s'il n'y en
   * a pas), lâché d'un peu haut, tourné dans le sens du chenal. Les joueurs gardent leur place et leurs fesses ; le chrono
   * continue (PROVISOIRE : la vidéo ne montre aucune mort).
   */
  /** Outil de test (?debug=1) : le radeau est posé au point de passage n (0 = départ), les points d'avant comptent comme passés. */
  function allerAuPoint(n) {
    if (mode !== 'jeu') return;
    passes = Math.max(0, Math.min(parcours.points.length, n));
    lacher(0, passes ? parcours.points[passes - 1] : parcours.depart, cfg.parcours.retour.hauteur);
    camNeuve = true;
  }
  function mourir() {
    morts++;
    lacher(0, passes ? parcours.points[passes - 1] : parcours.depart, cfg.parcours.retour.hauteur);
    camNeuve = true;
  }
  function signaler() { if (aSignaler) { aSignaler = false; onArrivee({ temps: chrono, morts }); } }

  // Éclaboussure : un anneau d'écume qui s'agrandit et s'efface quand le radeau tombe dans l'eau.
  const anneau = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: cfg.couleurs.eau.ecume, transparent: true, opacity: 0, depthWrite: false }));
  anneau.rotation.x = -Math.PI / 2;
  rendu.scene.add(anneau);
  let eclat = 1;

  // Choc léger contre un mur (son seulement) : on lit les contacts calculés par Rapier, la physique ne change pas.
  // Un choc = un nouveau contact avec un mur, en arrivant assez vite vers lui (config.sons.choc).
  // Fonctions faites une fois (aucune allocation par pas, SPEC.md §44) ; l'état est dans ces variables.
  let touche = false, approche = 0, colC = null, tC = null;
  const pointC = (man) => {
    for (let k = 0; k < man.numSolverContacts(); k++) {
      const p = man.solverContactPoint(k), dx = p.x - tC.x, dz = p.z - tC.z, d = Math.hypot(dx, dz);
      if (d < 0.5) continue; // contact par-dessous (sol) : pas un mur
      touche = true;
      approche = Math.max(approche, (vAvant.x * dx + vAvant.z * dz) / d); // vitesse vers le mur (ou l'obstacle), juste avant
    }
  };
  const paireC = (autre) => monde.contactPair(colC, autre, pointC);
  function chocMur() {
    tC = radeau.corps.translation();
    touche = false; approche = 0;
    for (let i = 0; i < radeau.formes.length; i++) { colC = radeau.formes[i]; monde.contactPairsWith(colC, paireC); } // le radeau et son tube (les hippos ne comptent pas)
    const K = cfg.sons.choc;
    if (touche && !contre && approche >= K.vitesseMin && tempsPas - dernierChoc >= K.pause) {
      chocs++; dernierChoc = tempsPas;
      if (!silence) sons.choc(Math.min(1, approche / 3));
    }
    contre = touche;
  }

  // L'eau là où est le radeau (SPEC.md §32) : sur un toboggan, elle coule dans le sens du chenal (config.eau.courant) et
  // la pente fait glisser le radeau ; ailleurs, eau calme (rien). Objets réutilisés à chaque pas.
  const lIci = {}, pIci = {};
  function eauIci() {
    const t = radeau.corps.translation(), l = chemin.localiser(t.x, t.z, ici.indice, 6, lIci), p = chemin.a(l.s, 0, pIci);
    const vc = cfg.eau.courant.vitesse * p.courant, ga = (cfg.eau.pente * cfg.physique.gravite * -p.pente) / (1 + p.pente * p.pente);
    ici.indice = l.indice; ici.s = l.s; ici.vitesse = vc; ici.entrainement = cfg.eau.courant.entrainement * p.courant; ici.angle = (Math.atan(-p.pente) * 180) / Math.PI;
    ici.courant.x = p.tx * vc; ici.courant.z = p.tz * vc; ici.pente.x = p.tx * ga; ici.pente.z = p.tz * ga;
    return ici;
  }
  /** L'eau qui porte le radeau (dans le décor du ciel : seulement dans le chenal, à côté c'est le vide). */
  const portante = (x, z) => niveau.eauPortante(x, z, ici.indice);

  /** Un pas de physique (durée fixe dt). */
  function pas(dt) {
    if (eclatement) { // le radeau a éclaté : seuls les obstacles bougent, le chrono continue
      niveau.maj(tempsPas + dt);
      monde.step();
      tempsPas += dt;
      if (mode === 'jeu' && chronoParti) chrono += dt;
      pasEclatement(dt);
      return;
    }
    photo(avant);
    const sec = info.immersion === 0;
    info = flottaison(radeau, cfg, portante, eauIci());
    // Chaque joueur glisse le long du bord (joystick gauche/droite) ; s'il pète, la poussée part de sa place.
    for (let i = 0; i < joueurs.length; i++) { const j = joueurs[i]; if (majJoueur(j, dt, cfg, lire(i), joueurs)) pousser(radeau.corps, cfg, j.angle); }
    if (!silence) sons.joueurs(joueurs, lu);
    peserTous(radeau.corps, cfg, joueurs, poids);
    placerFormesHippos();
    niveau.maj(tempsPas + dt); // obstacles qui bougent : leur place à la fin de ce pas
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
    pousseHippos(dt);
    photo(apres);
    course(dt);
    if (mode === 'jeu' && surLesPiques()) eclater();
  }

  // ---------- Caméra : derrière et au-dessus du radeau, dans le sens du chenal ; elle suit en douceur ----------
  // Elle est à `distance` m du radeau (SPEC.md §36 : un seul réglage, curseur du panneau ?debug=1), sur une pente de
  // `angle` degrés : en arrière LE LONG DU CHEMIN (dans un virage, elle reste au-dessus du chenal), décalée sur le côté
  // comme le radeau, et regarde un peu devant lui dans le sens du chenal (visee × distance). Écran étroit : elle recule
  // juste assez pour garder `garderLarge` m de chaque côté du radeau dans l'image.
  // Obstacle qui gêne (SPEC.md §37) : on lance des rayons du radeau vers la caméra (config.camera.gene) ; s'ils touchent
  // un obstacle dessiné, la caméra se rapproche en douceur sur cette ligne (`libre` = où elle serait sans obstacle).
  const cam = rendu.camera, vise = new THREE.Vector3(), voulu = new THREE.Vector3(), cible = new THREE.Vector3();
  const libre = new THREE.Vector3(), pivot = new THREE.Vector3(), versCam = new THREE.Vector3(), bout = new THREE.Vector3();
  const cote = new THREE.Vector3(), dessus = new THREE.Vector3(), pres = new THREE.Vector3(), rayons = new THREE.Raycaster(), boite = new THREE.Box3();
  // Les obstacles dessinés, avec une boule qui les contient (centre c, rayon r) pour ne tester que ceux qui sont près :
  // un obstacle qui bouge (groupe) tourne autour de sa place, la boule part de là ; un obstacle fixe garde sa boîte. Les
  // obstacles bas (rouleaux, îlots, croix, anneaux…) ne peuvent pas gêner la caméra : ils ne sont pas testés.
  const geneurs = [];
  for (const o of rendu.scene.children) {
    if (!o.userData.obstacle) continue;
    boite.setFromObject(o);
    const centre = boite.getCenter(new THREE.Vector3());
    if (boite.max.y - niveau.eau(centre.x, centre.z) < 1.5) continue;
    if (o.isGroup) {
      const c = o.position.clone(); let r = 0;
      for (const x of [boite.min.x, boite.max.x]) for (const y of [boite.min.y, boite.max.y]) for (const z of [boite.min.z, boite.max.z]) r = Math.max(r, Math.hypot(x - c.x, y - c.y, z - c.z));
      geneurs.push({ o, c, r: r + 1 });
    } else geneurs.push({ o, c: centre, r: boite.max.distanceTo(boite.min) / 2 + 1 });
  }
  let camNeuve = true, rapproche = 1;
  /** Distance libre (m) du pivot vers la caméra (versCam, sur `dist` m) : jusqu'au premier obstacle touché par les rayons. */
  const proches = [], touches = [], LIGNE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], COINS = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  /** Premier obstacle touché par le rayon (distance), sans liste neuve à chaque image. */
  const premierTouche = () => { touches.length = 0; rayons.intersectObjects(proches, true, touches); return touches.length ? touches[0].distance : -1; };
  function degage(dist) {
    const G = cfg.camera.gene;
    proches.length = 0;
    for (let i = 0; i < geneurs.length; i++) { const g = geneurs[i]; if (g.c.distanceTo(pivot) < dist + g.r) proches.push(g.o); }
    if (!proches.length) return dist;
    cote.crossVectors(versCam, cam.up).normalize(); dessus.crossVectors(cote, versCam).normalize();
    let f = 1;
    for (let n = 0; n < LIGNE.length; n++) {
      const a = LIGNE[n][0], b = LIGNE[n][1];
      bout.copy(pivot).addScaledVector(versCam, dist).addScaledVector(cote, a * G.ecart[0]).addScaledVector(dessus, b * G.ecart[1]).sub(pivot);
      const l = bout.length(); rayons.set(pivot, bout.divideScalar(l)); rayons.far = l;
      const t = premierTouche();
      if (t >= 0) f = Math.min(f, t / l);
    }
    const libreD = f < 1 ? f * dist - G.marge : dist;
    // Un obstacle tout près de la caméra, dans l'image mais pas sur la ligne : rayons de la caméra vers les 4 coins de
    // l'image et le milieu, sur `proche` m ; touché à h m → elle avance de (proche − h) m.
    const tY = Math.tan((cam.fov * Math.PI) / 360), tX = tY * cam.aspect;
    pres.copy(pivot).addScaledVector(versCam, libreD);
    let avance = 0;
    for (let n = 0; n < COINS.length; n++) {
      const a = COINS[n][0], b = COINS[n][1];
      rayons.set(pres, bout.set(a * tX, b * tY, -1).normalize().applyQuaternion(cam.quaternion)); rayons.far = G.proche;
      const t = premierTouche();
      if (t >= 0) avance = Math.max(avance, G.proche - t);
    }
    return libreD - avance;
  }
  /** Distance de la caméra au radeau (m) : le réglage, ou plus si l'image est trop étroite pour le radeau et les hippos. */
  function distanceCamera() {
    const c = cfg.camera, largeur = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect; // demi-largeur vue à 1 m
    return Math.max(c.distance, c.garderLarge / Math.max(0.05, largeur));
  }
  const camArriere = {}, camIci = {};
  function camera(dt, pos, premier = false) {
    const c = cfg.camera, D = distanceCamera(), a = (c.angle * Math.PI) / 180;
    suiviVue = chemin.localiser(pos.x, pos.z, suiviVue.indice, 6, suiviVue);
    const arriere = surChemin(suiviVue.s - D * Math.cos(a), suiviVue.d, camArriere), ici = surChemin(suiviVue.s, 0, camIci);
    voulu.set(arriere.x, Math.max(pos.y, niveau.eau(pos.x, pos.z)) + D * Math.sin(a), arriere.z);
    const k = premier ? 1 : 1 - Math.exp(-c.souplesse * dt);
    libre.lerp(voulu, k);
    // Obstacle entre le radeau et la caméra : elle se rapproche en douceur (vite pour rentrer, lentement pour ressortir).
    const G = c.gene;
    pivot.set(pos.x, pos.y + G.pivot, pos.z);
    versCam.subVectors(libre, pivot); const dist = Math.max(0.01, versCam.length()); versCam.divideScalar(dist);
    const voulue = Math.min(1, Math.max(G.min, degage(dist)) / dist);
    rapproche = premier ? voulue : rapproche + (voulue - rapproche) * (1 - Math.exp(-(voulue < rapproche ? G.rentre : G.ressort) * dt));
    cam.position.copy(pivot).addScaledVector(versCam, dist * rapproche);
    const devant = c.visee * D;
    vise.lerp(cible.set(pos.x + ici.tx * devant, pos.y + 0.5, pos.z + ici.tz * devant), k);
    cam.lookAt(vise);
  }
  /**
   * Écran titre : caméra fixe devant le radeau posé à sa place (config.interface.titre.camera, donnée dans le repère du
   * chenal : +z = vers l'avant du parcours).
   */
  function cameraTitre() {
    const T = parcours.titre, c = cfg.interface.titre.camera, e = niveau.eau(T.x, T.z), cs = Math.cos(T.cap), sn = Math.sin(T.cap);
    const tourne = (o) => ({ x: o.x * cs + o.z * sn, z: -o.x * sn + o.z * cs });
    const p = tourne(c.position), q = tourne(c.cible);
    cam.position.set(T.x + p.x, e + c.position.y, T.z + p.z);
    cam.lookAt(vise.set(T.x + q.x, e + c.cible.y, T.z + q.z));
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
      immersion: info.immersion, ploufs, pas: horloge.pasFaits, temps: horloge.tempsSimule, retard: horloge.retard, s: suivi.s, d: suivi.d,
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
  const surRetour = () => { if (mode === 'jeu' && !eclatement) mourir(); };
  function libererCommandes() { if (ui) { ui.liberer(); ui = null; } if (hud) { hud.liberer(); hud = null; } }
  /**
   * Nouvelle partie : les joueurs (hippos choisis) sur le radeau, lâché au départ ; chrono à zéro.
   * opts.noms = pseudos affichés (sinon « Joueur n ») ; opts.externe(i) = commandes du joueur i venues d'ailleurs
   * (manettes-téléphones, SPEC.md §45 : { x, pete }, ajoutées au clavier et aux manettes).
   */
  let optsPartie = {};
  function partie(liste, opts = {}) {
    optsPartie = opts;
    libererCommandes();
    mode = 'jeu';
    installer(liste);
    nouvelleCourse();
    ui = creerInterface(conteneur, { cfg, nbJoueurs: liste.length, debug, onPause: surPause, onRetour: surRetour, externe: opts.externe || null,
      points: parcours.points.map((p) => p.nom), onAllerAuPoint: allerAuPoint,
      onLacher: () => lacher(cfg.radeau.relacherInclinaison * (Math.random() * 2 - 1), { ...surChemin(suivi.s, suivi.d), s: suivi.s }) }); // relâché là où il est
    hud = creerHud(conteneur, { cfg, noms: liste.map((_, i) => (opts.noms && opts.noms[i]) || cfg.interface.pseudos[i]), points: cfg.parcours.barre, onPause: surPause, onRetour: surRetour });
    sons.pause(false);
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
    sons.pause(false);
    lacher(cfg.radeau.inclinaisonDepart, parcours.titre); // juste après le portique « DÉPART », qu'on voit derrière lui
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
      sons.pause(true); // la musique aussi
      if (hud) hud.pause(true);
    } else if (!oui && mode === 'pause') {
      mode = 'jeu';
      dernier = null; horloge.reprendre(); // pas de rattrapage du temps passé en pause
      sons.pause(false);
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
  // Temps entre deux images dessinées (ms), sur les dernières secondes (?tv=1&debug=1, SPEC.md §50).
  const tempsImages = new Fenetre(((cfg.manettes.mesures && cfg.manettes.mesures.fenetre) || 10) * 1000), resumeImages = {};
  const pos = new THREE.Vector3(), fessesMonde = new THREE.Vector3(), dehors = new THREE.Vector3(), vRadeau = new THREE.Vector3();
  const tete = new THREE.Vector3(), tetes = [], placeI = {}, infoHud = { progression: 0, chrono: 0, tetes, morts: 0 };
  function image(ts) {
    if (fini) return;
    raf = requestAnimationFrame(image);
    if (dernier != null && ts - dernier < rendu.intervalle()) return; // télé à 30 images/s stables : une image sur deux
    const dt = dernier == null ? 0 : (ts - dernier) / 1000;
    dernier = ts;
    if (dt > 0) tempsImages.ajouter(dt * 1000, ts);
    if (mode === 'pause') { niveau.voir(cam); rendu.dessiner(); return; } // tout est figé : on redessine seulement (taille de l'écran qui change)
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
    if (!eclatement) for (let i = 0; i < joueurs.length; i++) {
      const j = joueurs[i], place = placeDessin(j.angle, cfg, placeI), perso = persos[i], m = marche[i];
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
    }
    nuages.maj(dt, niveau.eau);
    ecume.maj(dt, pos, piedsMonde, niveau.eau);
    if (vueFixe && vueFixe.monde) { cam.position.copy(vueFixe.position); cam.lookAt(vise.copy(vueFixe.cible)); }
    else if (vueFixe) { cam.position.copy(visuel.localToWorld(cible.copy(vueFixe.position))); cam.lookAt(visuel.localToWorld(vise.copy(vueFixe.cible))); }
    else if (mode === 'titre') cameraTitre();
    else { camera(dt, pos, dt === 0 || camNeuve); camNeuve = false; }
    niveau.dessin(alpha); // obstacles qui bougent, entre deux pas
    if (mode !== 'titre') niveau.anime(dt); // traînées du courant (figées sur l'écran titre)
    if (eclat < 1) {
      eclat = Math.min(1, eclat + dt / 0.8);
      anneau.scale.setScalar(1.6 + eclat * 3);
      anneau.material.opacity = 0.8 * (1 - eclat);
    }
    if (hud) majHud(alpha);
    if (rendu.mesure(dt) && surveilleAuto && !tv) surveille(rendu.qualite().fps); // à la télé : le régulateur du rendu s'en charge
    niveau.voir(cam); // seuls les morceaux du décor dans le champ de la caméra (SPEC.md §49)
    rendu.dessiner();
    majPanneau(dt);
  }
  /** Barre de progression, chrono et pseudos au-dessus des têtes (projetés sur l'écran). */
  function majHud(alpha) {
    visuel.updateMatrixWorld();
    cam.updateMatrixWorld();
    const w = rendu.canvas.clientWidth, hh = rendu.canvas.clientHeight, dessus = cfg.personnages.taille + 0.3;
    for (let i = 0; i < persos.length; i++) {
      const p = persos[i];
      p.groupe.getWorldPosition(tete); tete.y += dessus; tete.project(cam);
      const o = tetes[i] || (tetes[i] = {});
      o.x = ((tete.x + 1) / 2) * w; o.y = ((1 - tete.y) / 2) * hh; o.vu = tete.z > -1 && tete.z < 1 && p.groupe.visible;
    }
    tetes.length = persos.length;
    const enCours = mode === 'jeu' && chronoParti && !arrivee ? alpha * cfg.physique.pasFixe : 0; // centièmes fluides entre deux pas
    infoHud.progression = progression(suiviVue.s); infoHud.chrono = chrono + enCours; infoHud.morts = morts;
    hud.maj(infoHud); // le même objet à chaque image
  }
  const auRetour = () => { if (!document.hidden) { dernier = null; horloge.reprendre(); } };
  document.addEventListener('visibilitychange', auRetour);

  if (ecran === 'titre') titre();
  else partie(hippos || Array.from({ length: Math.max(1, Math.min(cfg.joueurs.max, nbJoueurs)) }, (_, i) => i));
  raf = requestAnimationFrame(image);

  return {
    partie, titre, pause, portraits, lacher, etat,
    recommencer() { partie(choix, optsPartie); },
    /** Temps entre deux images dessinées (ms) sur les dernières secondes : { n, dernier, moy, max, ecart }. Même objet à chaque appel. */
    images: () => tempsImages.resume(performance.now(), resumeImages),
    /** Jauge du joueur i (manettes-téléphones : couleur du bouton) : o.k = 0…1 (fesses rouges), o.b = bloqué. Sans allocation. */
    lireJauge(i, o) { const j = joueurs[i]; o.k = (j && j.rouge) || 0; o.b = !!(j && j.bloque); return o; },
    /** Pseudos au-dessus des hippos (un téléphone qui change de nom ou une place reprise). */
    nomsJoueurs(liste) { if (hud && mode !== 'titre') hud.noms(liste.map((n, i) => n || cfg.interface.pseudos[i])); },
    get mode() { return mode; },
    /** La course : progression (0…1), points de passage passés, chrono (s), chrono parti, arrivée, positions (z). */
    course: () => ({ progression: progression(suivi.s), passes, chrono, parti: chronoParti, arrivee, morts, eclatements, eclate: !!eclatement, s: suivi.s, d: suivi.d,
      depart: parcours.depart.s, ligne: parcours.arrivee, points: parcours.points.map((p) => p.s), barre: cfg.parcours.barre.slice() }),
    retour: surRetour,
    /** Tests : l'eau sous le radeau : hauteur (m), pente (degrés, > 0 = descend), vitesse du courant (m/s, 0 = eau calme). */
    eauIci: () => { const i = eauIci(), t = radeau.corps.translation(); return { hauteur: niveau.eau(t.x, t.z), pente: i.angle, courant: i.vitesse, s: i.s }; },
    /** Tests : pose le radeau sur le chemin (s, d en m), à `hauteur` m au-dessus de l'eau, tourné dans le sens du chenal. */
    placerRadeau(s, d = 0, hauteur = 0.2) { const p = surChemin(s, d); lacher(0, { ...p, s }, hauteur); camNeuve = true; },
    chemin,
    niveau: () => ({ murs: niveau.murs, longueur: chemin.longueur, obstacles: niveau.obstacles.nombre, hippos: formesHippos.length }),
    obstacles: () => niveau.obstacles.etat(tempsPas),
    allerAuPoint,
    /** Tests : caméra (distance au radeau utilisée, m ; position). */
    camera: () => ({ distance: distanceCamera(), x: cam.position.x, y: cam.position.y, z: cam.position.z, rapproche, reelle: cam.position.distanceTo(pivot),
      vise: { x: vise.x, y: vise.y, z: vise.z } }),
    /** Tests : l'éclatement en cours (null sinon) : temps écoulé, cause ({ obstacle, par : 'radeau' | 'hippo' }), morceaux (en l'air / dans l'eau), hippos (hauteur, eau). */
    eclatement: () => eclatement && {
      t: eclatement.t, cause, radeauVisible: visuel.visible, morceaux: eclatement.morceaux.length, morceauxDansLEau: eclatement.morceaux.filter((o) => o.dans).length,
      hippos: eclatement.hippos.map((o) => { const q = o.p.groupe.position; return { x: q.x, y: q.y, z: q.z, eau: niveau.eau(q.x, q.z), dans: o.dans, surLeRadeau: o.p.groupe.parent === visuel }; }),
    },
    /** Tests : nombre de formes de collision à piques (elles font éclater le radeau). */
    piques: () => niveau.obstacles.tueurs(),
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
    /** Réglages d'affichage (images/s, résolution, mode allégé ; à la télé : cran du régulateur). */
    qualite: () => rendu.qualite(),
    /** Mesures : le décor découpé (morceaux, montrés à la dernière image, objets, sommets, triangles ; SPEC.md §49). */
    decor: () => niveau.morceaux(),
    scene: rendu.scene, // outils de mesure (tests)
    /** Tests du profil télé : passe des temps d'image (s) dans le régulateur → nombre de mesures faites. */
    essaiTv: (liste) => rendu.essaiTv(liste),
    leger: () => ({ leger, auto: legerAuto }),
    /** Tests : état du son (contexte audio, muet, pets en cours, nombre de sons joués) et chocs contre un mur. */
    son: () => ({ ...sons.etat(), chocs }),
    /** Tests : caméra fixe dans le repère du radeau ({ position, cible } en mètres), null = caméra du jeu. */
    vue(v) { vueFixe = v; if (!v) vise.copy(pos); persos.forEach((p, i) => { p.groupe.visible = !(v && v.seuls) || v.seuls.includes(i); }); },
    /** Couleurs de l'image affichée (pour les tests : l'image n'est pas vide). */
    echantillon() {
      niveau.voir(cam);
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
      nettoyerEclatement(); morceauxGeo.forEach((g) => g.dispose()); morceauxMat.forEach((m) => m.dispose());
      anneau.geometry.dispose(); anneau.material.dispose(); nuages.liberer(); ecume.liberer(); sons.liberer();
      libererCommandes(); niveau.liberer(); monde.free(); rendu.liberer();
    },
  };
}
