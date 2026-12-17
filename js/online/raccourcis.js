// Raccourcis clavier communs à Slither.io, La conquête et Diep.io (plan jeux .io, lot 2.8), sur ordinateur seulement :
//   Échap = menu de la partie (le même que le bouton « ⋯ » : retour au salon, quitter),
//   F     = plein écran / sortie du plein écran,
//   M     = couper / remettre les sons (réglage « Sons » de l'appli).
// Rien sur un téléphone (pas de souris fine), rien pendant la frappe dans un champ de texte, ni avec Ctrl / Alt / Méta,
// ni quand une fenêtre (`modal`) est ouverte : Échap la ferme elle-même, il ne doit pas rouvrir le menu derrière.
// M se déclenche au RELÂCHEMENT, et seulement si aucun chiffre n'a été pressé pendant qu'elle était tenue : dans Diep.io,
// M tenue + chiffre met une amélioration en file d'attente (voir `diep.js`), ce n'est pas un coup de « son ».
//   const r = raccourcisPC(g, { actif: () => partieEnCours });   // actif : facultatif, vrai par défaut
//   r.destroy();
// Le menu s'ouvre APRÈS la touche (`differer`, un tour de boucle plus tard) : une fenêtre ouverte pendant l'événement
// recevrait ce même Échap (son écouteur est posé avant que l'événement n'arrive au document) et se fermerait aussitôt.
// `env` (tests) remplace ce qui touche au navigateur : cible, ordinateur, modale, plein, son, differer.
import { toast } from '../ui.js';
import { settings, saveSettings } from '../store.js';
import { surOrdinateur } from './aide.js';

const modaleOuverte = () => typeof document !== 'undefined' && !!document.querySelector('.modal-overlay');

/** Plein écran / sortie, au clavier (la touche est un geste accepté par le navigateur ; `goFull` de room.js, lui, ne marche qu'au doigt). */
export function basculerPleinEcran() {
  if (typeof document === 'undefined') return;
  let p;
  try {
    if (document.fullscreenElement) p = document.exitFullscreen && document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch { return; }
  if (p && p.catch) p.catch(() => {});
}

/** Coupe ou remet les sons de l'appli (`settings.sound`, gardé), et le dit en une ligne. */
export function basculerSon() {
  settings.sound = !settings.sound;
  saveSettings();
  toast(settings.sound ? 'Sons remis' : 'Sons coupés', 1400);
}

const estChiffre = (code) => /^(Digit|Numpad)\d$/.test(code || '');
const dansUnChamp = (e) => !!(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || ''));

export function raccourcisPC(g, { actif = () => true, env = {} } = {}) {
  const E = {
    cible: typeof window !== 'undefined' ? window : null,
    ordinateur: surOrdinateur, modale: modaleOuverte, plein: basculerPleinEcran, son: basculerSon, differer: (f) => setTimeout(f, 0),
    ...env,
  };
  let mTenue = false, mChiffre = false, ferme = false;

  const ignorer = (e) => ferme || e.ctrlKey || e.altKey || e.metaKey || !E.ordinateur() || dansUnChamp(e) || !actif();

  function bas(e) {
    if (estChiffre(e.code)) { if (mTenue) mChiffre = true; return; }
    if (ignorer(e) || E.modale()) return;
    if (e.code === 'KeyM') { if (!e.repeat) { mTenue = true; mChiffre = false; } return; }
    if (e.repeat) return;
    if (e.code === 'Escape') { if (g && g.menu) E.differer(() => { if (!ferme && !E.modale()) g.menu(); }); return; }
    if (e.code === 'KeyF') { E.plein(); }
  }
  function haut(e) {
    if (e.code !== 'KeyM' || !mTenue) return;
    const seul = !mChiffre;
    mTenue = false; mChiffre = false;
    if (seul && !ignorer(e) && !E.modale()) E.son();
  }
  const perdu = () => { mTenue = false; mChiffre = false; };

  // Écoute en « capture » sur la fenêtre : on passe avant la fenêtre `modal` (qui se ferme sur Échap, sinon on verrait
  // la fenêtre déjà fermée et on rouvrirait le menu) et avant les autres écouteurs de touches des jeux.
  if (E.cible) {
    E.cible.addEventListener('keydown', bas, true);
    E.cible.addEventListener('keyup', haut, true);
    E.cible.addEventListener('blur', perdu);
  }
  return {
    destroy() {
      ferme = true;
      if (E.cible) {
        E.cible.removeEventListener('keydown', bas, true);
        E.cible.removeEventListener('keyup', haut, true);
        E.cible.removeEventListener('blur', perdu);
      }
    },
    // Pour les tests : on peut aussi lui donner directement des touches.
    _bas: bas, _haut: haut,
  };
}
