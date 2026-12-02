// Jeu du radeau : la page du site (#/radeau). Elle charge le moteur 3D seulement quand on l'ouvre
// (Three.js + Rapier ≈ 3 Mo, gardés ensuite par le service worker), et l'arrête proprement quand on la quitte.
import { h, setText, topbar } from '../ui.js';
import { peutAfficher3d } from './rendu.js';

/**
 * Outils de réglage (panneau de mesures, « Relâcher le radeau ») : cachés, sauf avec ?debug=1 dans l'adresse
 * (ambiance.cheff.ch/?debug=1#/radeau ou ambiance.cheff.ch/#/radeau?debug=1).
 */
const avecDebug = (ctx) => !!(ctx.opts && ctx.opts.debug) || /[?&]debug=1\b/.test(location.search + location.hash);

export function start(ctx) {
  const zone = h('div', { class: 'r3d' });
  const msg = h('div', { class: 'r3d-msg' }, 'Chargement du moteur 3D…');
  zone.append(msg);
  ctx.root.classList.add('r3d-screen');
  ctx.root.append(topbar(ctx, { title: 'Radeau 3D (en construction)', emoji: '🚢' }), zone);
  let jeu = null, fini = false;
  if (!peutAfficher3d()) {
    setText(msg, 'Cet écran ne sait pas afficher la 3D (il faut WebGL 2 et WebAssembly). Essaie avec un navigateur plus récent.');
    return () => {};
  }
  import('./jeu.js')
    .then((m) => m.demarrer(zone, { lite: document.documentElement.classList.contains('lite'), debug: avecDebug(ctx) }))
    .then((j) => {
      if (fini) { j.arreter(); return; }
      jeu = j; msg.remove();
      window.__radeau = j; // pour les tests et pour régler la physique depuis la console
    })
    .catch((e) => { console.error(e); setText(msg, 'Impossible de démarrer la 3D sur cet écran.'); });
  return () => { fini = true; if (jeu) jeu.arreter(); if (window.__radeau === jeu) delete window.__radeau; };
}
