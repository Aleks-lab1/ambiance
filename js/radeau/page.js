// Jeu du radeau : la page du site (#/radeau). Elle charge le moteur 3D seulement quand on l'ouvre
// (Three.js + Rapier ≈ 3 Mo, gardés ensuite par le service worker), et l'arrête proprement quand on la quitte.
import { h, setText, topbar } from '../ui.js';
import { peutAfficher3d } from './rendu.js';
import { debloquerSon, sonCoupe, couperSon, prechargerSons } from './audio.js';
import { CONFIG } from './config.js';

/**
 * Outils de réglage (panneau de mesures, « Relâcher le radeau ») : cachés, sauf avec ?debug=1 dans l'adresse
 * (ambiance.cheff.ch/?debug=1#/radeau ou ambiance.cheff.ch/#/radeau?debug=1).
 */
const avecDebug = (ctx) => !!(ctx.opts && ctx.opts.debug) || /[?&]debug=1\b/.test(location.search + location.hash);

export function start(ctx) {
  const zone = h('div', { class: 'r3d' });
  ctx.root.classList.add('r3d-screen');
  // Bouton muet, toujours visible dans la barre du haut (= réglage « Sons » de l'appli, SPEC.md §24).
  const son = h('button', { class: 'icon-btn r3d-son', onclick: () => { debloquerSon(); couperSon(!sonCoupe()); majSon(); } });
  function majSon() {
    const coupe = sonCoupe();
    setText(son, coupe ? '🔇' : '🔊');
    son.setAttribute('aria-label', coupe ? 'Remettre le son' : 'Couper le son');
    son.setAttribute('aria-pressed', coupe ? 'true' : 'false');
    son.classList.toggle('off', coupe);
  }
  majSon();
  ctx.root.append(topbar(ctx, { title: 'Radeau 3D (en construction)', emoji: '🚢', right: son }), zone);
  let jeu = null, fini = false;
  if (!peutAfficher3d()) {
    zone.append(h('div', { class: 'r3d-msg' }, 'Cet écran ne sait pas afficher la 3D (il faut WebGL 2 et WebAssembly). Essaie avec un navigateur plus récent.'));
    return () => {};
  }
  // Le moteur 3D et les pets (fichiers audio, SPEC.md §25) se chargent pendant qu'on choisit le nombre de joueurs.
  prechargerSons(CONFIG);
  const module = import('./jeu.js');
  import('./physique.js').then((m) => m.chargerPhysique()).catch(() => {});
  const msg = h('div', { class: 'r3d-msg' }, 'Chargement du moteur 3D…');
  function lancer(n) {
    debloquerSon(); // pendant l'appui : le son peut démarrer (règle des navigateurs mobiles)
    choix.remove(); zone.append(msg);
    module
      .then((m) => m.demarrer(zone, { lite: document.documentElement.classList.contains('lite'), debug: avecDebug(ctx), nbJoueurs: n }))
      .then((j) => {
        if (fini) { j.arreter(); return; }
        jeu = j; msg.remove();
        window.__radeau = j; // pour les tests et pour régler la physique depuis la console
      })
      .catch((e) => { console.error(e); setText(msg, 'Impossible de démarrer la 3D sur cet écran.'); });
  }
  // Au lancement : combien de joueurs sur le radeau (1 à 4) ?
  const choix = h('div', { class: 'r3d-choix' },
    h('b', null, 'Combien de joueurs ?'),
    h('div', { class: 'r3d-choix-btns' }, ...[1, 2, 3, 4].map((n) => h('button', { class: 'btn btn-primary btn-big', onclick: () => lancer(n) }, n === 1 ? '1 joueur' : `${n} joueurs`))));
  zone.append(choix);
  return () => { fini = true; if (jeu) jeu.arreter(); if (window.__radeau === jeu) delete window.__radeau; };
}
