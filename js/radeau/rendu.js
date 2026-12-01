// Jeu du radeau : l'affichage 3D (Three.js) : moteur de rendu, scène, lumières, caméra, qualité automatique.
// Optimisé pour les vieilles télés : matériaux simples (éclairage « Lambert », calculé par sommet), pas d'ombres
// calculées, brouillard (le lointain n'est pas détaillé), pas d'anticrénelage en mode allégé, et une résolution
// qui baisse toute seule si l'écran n'arrive pas à suivre.
import { PALETTE } from './niveaux.js';

/** La 3D a besoin de WebGL 2 (Three.js) et de WebAssembly (Rapier). */
export function peutAfficher3d() {
  try {
    if (typeof WebAssembly !== 'object') return false;
    const gl = document.createElement('canvas').getContext('webgl2');
    return !!gl;
  } catch { return false; }
}

export function creerRendu(THREE, conteneur, cfg, { lite = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'r3d-cv';
  conteneur.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance', stencil: false });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.ciel);
  scene.fog = new THREE.Fog(PALETTE.ciel, cfg.rendu.brouillard[0], cfg.rendu.brouillard[1]);
  // Lumière douce venant du ciel + soleil chaud : couleurs franches, ombrage léger (style des images de référence).
  scene.add(new THREE.HemisphereLight('#ffffff', '#c98a78', 2.2));
  const soleil = new THREE.DirectionalLight('#fff4e6', 1.6);
  soleil.position.set(-6, 14, -4);
  scene.add(soleil);
  const camera = new THREE.PerspectiveCamera(cfg.camera.champ, 1, 0.1, cfg.rendu.brouillard[1] + 20);

  // ---------- Qualité automatique ----------
  const depart = Math.min(window.devicePixelRatio || 1, cfg.rendu.resolutionMax) * (lite ? 0.75 : 1);
  let ratio = depart, images = 0, temps = -2, fps = 0, monte = 0, remontee = false;
  function taille() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  taille();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(taille) : null;
  if (ro) ro.observe(canvas);

  /** À appeler à chaque image avec le temps réel écoulé : mesure les images/s et ajuste la résolution. */
  function mesure(dt) {
    temps += dt;
    if (temps <= 0) return; // les 2 premières secondes ne comptent pas (chargement, préparation)
    images++;
    if (temps < 1) return;
    fps = images / temps; images = 0; temps = 0;
    if (fps < cfg.rendu.imagesMin && ratio > cfg.rendu.resolutionMin) {
      ratio = Math.max(cfg.rendu.resolutionMin, ratio * 0.8); taille(); temps = -1; monte = 0;
    } else if (fps > 57 && ratio < depart && !remontee) {
      // Une seule remontée, après 4 s très fluides (l'écran était peut-être juste occupé au démarrage).
      if (++monte >= 4) { ratio = Math.min(depart, ratio / 0.8); remontee = true; taille(); temps = -1; }
    } else monte = 0;
  }

  return {
    THREE, renderer, scene, camera, canvas,
    dessiner() { renderer.render(scene, camera); },
    mesure,
    qualite: () => ({ ratio, fps, largeur: canvas.width, hauteur: canvas.height }),
    liberer() { if (ro) ro.disconnect(); renderer.dispose(); canvas.remove(); },
  };
}
