// Jeu du radeau : l'affichage 3D (Three.js) : moteur de rendu, scène, lumières, caméra, qualité automatique.
// Optimisé pour les vieilles télés : matériaux simples (éclairage « Lambert », calculé par sommet), pas d'ombres
// calculées, brouillard (le lointain n'est pas détaillé), pas d'anticrénelage en mode allégé, et une résolution
// qui baisse toute seule si l'écran n'arrive pas à suivre.

/** La 3D a besoin de WebGL 2 (Three.js) et de WebAssembly (Rapier). */
export function peutAfficher3d() {
  try {
    if (typeof WebAssembly !== 'object') return false;
    const gl = document.createElement('canvas').getContext('webgl2');
    return !!gl;
  } catch { return false; }
}

/**
 * Moteur de rendu. lite = mode allégé dès le départ ; tv = profil télé (?tv=1, SPEC.md §44 : résolution interne de 540p à
 * 1080p étirée sur l'écran, pixel ratio 1, pas d'anticrénelage, régulateur en cascade) ; auto = le régulateur télé peut
 * changer les réglages (pas dans les tests automatiques) ; onLeger() = passer le jeu en mode allégé (cran 3 du régulateur).
 */
export function creerRendu(THREE, conteneur, cfg, { lite = false, tv = false, auto = true, onLeger = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'r3d-cv';
  conteneur.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite && !tv, powerPreference: 'high-performance', stencil: true });
  const scene = new THREE.Scene();
  const K = cfg.couleurs, B = cfg.rendu.brouillard;
  scene.background = new THREE.Color(K.decor.ciel);
  scene.fog = new THREE.Fog(K.decor.ciel, B[0], B[1]);
  // Lumière douce venant du ciel + soleil chaud : couleurs franches, ombrage léger (style des images de référence).
  scene.add(new THREE.HemisphereLight(K.lumiere.ciel, K.lumiere.sol, 2.2));
  const soleil = new THREE.DirectionalLight(K.lumiere.soleil, 1.6);
  soleil.position.set(-6, 14, -4);
  scene.add(soleil);
  const camera = new THREE.PerspectiveCamera(cfg.camera.champ, 1, 0.1, B[1] + 20);

  // ---------- Profil télé : état du régulateur (SPEC.md §44) ----------
  const T = cfg.tv, hauteurs = [...T.hauteurs].sort((a, b) => a - b);
  let hi = Math.max(0, hauteurs.indexOf(T.depart)), plafond = hauteurs.length - 1, di = 0, cadence = T.images, essai = 0, force = false;
  /** Hauteur de l'image calculée : le cran choisi, jamais plus que les vrais pixels de l'écran. */
  function hauteurTv(r) {
    const ecran = Math.round(r.height * (window.devicePixelRatio || 1));
    return Math.max(1, Math.min(hauteurs[hi], ecran));
  }
  const distanceTv = () => (di === 0 ? 1 : T.distances[di - 1]);
  function appliquerDistance() {
    const k = distanceTv();
    scene.fog.near = B[0] * k; scene.fog.far = B[1] * k;
    camera.far = B[1] * k + 20;
    camera.updateProjectionMatrix();
  }

  // ---------- Qualité automatique (hors télé) ----------
  let depart = Math.min(window.devicePixelRatio || 1, cfg.rendu.resolutionMax) * (lite ? 0.75 : 1);
  let ratio = tv ? 1 : depart, images = 0, temps = tv ? -T.attente : -2, fps = 0, monte = 0, remontee = false;
  let enRetard = 0, lentsDeSuite = 0, fluide = 0;
  function taille() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (tv) { // résolution interne fixe (pixel ratio 1), étirée par le navigateur sur tout l'écran
      const hh = hauteurTv(r), ww = Math.max(1, Math.round((hh * r.width) / r.height));
      renderer.setPixelRatio(1);
      renderer.setSize(ww, hh, false);
    } else {
      renderer.setPixelRatio(ratio);
      renderer.setSize(r.width, r.height, false);
    }
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  taille();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(taille) : null;
  if (ro) ro.observe(canvas);

  /**
   * À appeler à chaque image avec le temps réel écoulé : mesure les images/s et ajuste la résolution.
   * → true quand une nouvelle mesure vient d'être faite (une fois par seconde environ).
   */
  function mesure(dt) {
    if (tv) return mesureTv(dt);
    temps += dt;
    if (temps <= 0) return false; // les 2 premières secondes ne comptent pas (chargement, préparation)
    images++;
    if (temps < 1) return false;
    fps = images / temps; images = 0; temps = 0;
    if (fps < cfg.rendu.imagesMin && ratio > cfg.rendu.resolutionMin) {
      ratio = Math.max(cfg.rendu.resolutionMin, ratio * 0.8); taille(); temps = -1; monte = 0;
    } else if (fps > 57 && ratio < depart && !remontee) {
      // Une seule remontée, après 4 s très fluides (l'écran était peut-être juste occupé au démarrage).
      if (++monte >= 4) { ratio = Math.min(depart, ratio / 0.8); remontee = true; taille(); temps = -1; }
    } else monte = 0;
    return true;
  }

  // ---------- Régulateur télé ----------
  // Trop lent (sous T.tolerance des images visées, ou trop d'images en retard) T.lentes mesures de suite → un cran plus bas :
  // résolution, puis distance d'affichage, puis mode allégé, puis 30 images/s. Parfaitement fluide pendant T.remonte s →
  // résolution au-dessus (seulement tant qu'aucun autre cran n'a été pris). Une montée qui fait ramer dans les 10 s est
  // annulée et ne sera plus jamais essayée (pas de va-et-vient).
  function changer() { temps = -T.attente; images = 0; enRetard = 0; lentsDeSuite = 0; fluide = 0; }
  function descendre() {
    if (essai > 0 && hi > 0) { plafond = hi - 1; hi--; essai = 0; taille(); }
    else if (hi > 0) { hi--; taille(); }
    else if (di < T.distances.length) { di++; appliquerDistance(); }
    else if (!lite) onLeger(); // le jeu passe en mode allégé (il appelle alleger() ci-dessous)
    else if (cadence !== T.secours) cadence = T.secours;
    else return; // plus rien à baisser
    changer();
  }
  function monter() {
    if (di !== 0 || lite || cadence !== T.images || hi >= plafond) return;
    const r = canvas.getBoundingClientRect();
    if (hauteurs[hi + 1] > Math.round(r.height * (window.devicePixelRatio || 1))) return; // l'écran n'a pas plus de pixels
    hi++; essai = 1e-6; taille(); changer();
  }
  function mesureTv(dt) {
    if (!(dt > 0)) return false;
    if (essai > 0 && (essai += dt) > 10) essai = 0; // la dernière montée a tenu 10 s : gardée
    temps += dt;
    if (temps <= 0) return false;
    images++;
    if (dt > 1.5 / cadence) enRetard++;
    if (temps < T.mesure) return false;
    fps = images / temps;
    const part = enRetard / images, duree = temps;
    const lent = fps < T.tolerance * cadence || part > T.saccades, parfait = fps >= 0.97 * cadence && part <= 0.02;
    images = 0; enRetard = 0; temps = 0;
    if (!(auto || force)) { lentsDeSuite = 0; fluide = 0; return true; } // régulateur coupé (tests) : on mesure seulement
    if (lent) { fluide = 0; if (++lentsDeSuite >= T.lentes) descendre(); } else {
      lentsDeSuite = 0; fluide = parfait ? fluide + duree : 0;
      if (fluide >= T.remonte) monter();
    }
    return true;
  }

  /** Passe en mode allégé en cours de route : résolution plus basse (l'anticrénelage, choisi au départ, ne change pas). */
  function alleger() {
    if (lite) return;
    lite = true;
    if (tv) { changer(); return; } // à la télé, la résolution a son propre cran (déjà au plus bas à ce moment)
    depart *= 0.75; ratio = Math.min(ratio, depart); taille(); images = 0; temps = -1;
  }

  return {
    THREE, renderer, scene, camera, canvas, tv,
    dessiner() { renderer.render(scene, camera); },
    mesure, alleger,
    /** Temps minimal entre deux images dessinées (ms) : à la télé, au plus `cadence` images/s (30 = une sur deux à 60 Hz). */
    intervalle: () => (tv ? 1000 / cadence - 4 : 0),
    qualite: () => ({ ratio, fps, largeur: canvas.width, hauteur: canvas.height, leger: lite,
      appels: renderer.info.render.calls, triangles: renderer.info.render.triangles, // dernière image dessinée
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      tv: tv ? { hauteur: hauteurs[hi], distance: distanceTv(), cadence, plafond: hauteurs[plafond] } : null }),
    /** Tests : fait passer des temps d'image (s) dans le régulateur télé, même dans un navigateur piloté. */
    essaiTv(liste) { force = true; let n = 0; for (const dt of liste) if (mesureTv(dt)) n++; force = false; return n; },
    liberer() { if (ro) ro.disconnect(); renderer.dispose(); canvas.remove(); },
  };
}
