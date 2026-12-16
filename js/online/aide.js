// Aide du premier lancement (plan jeux .io, lot 1.2) : un petit encadré « Comment jouer » posé sur l'écran de jeu, une
// seule fois par jeu et par appareil (clé `aide:<jeu>` dans le téléphone). Il s'efface tout seul au premier geste du
// joueur (toucher, mouvement du doigt ou de la souris, touche du clavier, après 2,5 s de lecture) ou au bout de quelques secondes. Aucun toucher n'est intercepté (`pointer-events: none`).
//   const aide = aideDebut(m.el, 'slither', { tactile: [['👆', 'Glisse le pouce…']], clavier: [['🖱️', 'La souris…']] });
//   aide.montrer();   // quand la partie démarre (sans effet si l'aide a déjà été vue)
//   aide.destroy();
import { h } from '../ui.js';
import { get, set } from '../store.js';

const DELAI = 2500;   // ms de lecture avant que le premier geste ne ferme l'aide
const DUREE = 9000;   // ms : l'aide s'efface seule

/** Vrai sur un ordinateur (souris fine) : on montre alors les touches au lieu des gestes du doigt. */
export const surOrdinateur = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

export function aideDebut(parent, jeu, { tactile = [], clavier = [], titre = 'Comment jouer' } = {}) {
  const cle = 'aide:' + jeu;
  let el = null, timer = null, delai = null, ecoute = false;

  const ferme = () => {
    clearTimeout(timer); clearTimeout(delai);
    if (ecoute) { window.removeEventListener('pointerdown', ferme, true); window.removeEventListener('pointermove', ferme, true); window.removeEventListener('keydown', ferme, true); ecoute = false; }
    if (!el) return;
    set(cle, true);
    const e = el; el = null;
    e.classList.add('part');
    setTimeout(() => e.remove(), 400);
  };

  return {
    /** Montre l'aide si elle n'a jamais été vue. Renvoie vrai si elle est affichée. */
    montrer() {
      if (el || get(cle, false)) return !!el;
      const lignes = surOrdinateur() ? clavier : tactile;
      if (!lignes.length) return false;
      el = h('div', { class: 'aide-debut', role: 'note' },
        h('b', { class: 'aide-titre' }, titre),
        ...lignes.map(([ic, texte]) => h('div', { class: 'aide-ligne' }, h('span', { class: 'aide-ic' }, ic), h('span', null, texte))));
      parent.append(el);
      timer = setTimeout(ferme, DUREE);
      delai = setTimeout(() => {
        ecoute = true;
        window.addEventListener('pointerdown', ferme, true);
        window.addEventListener('pointermove', ferme, true);
        window.addEventListener('keydown', ferme, true);
      }, DELAI);
      return true;
    },
    cacher: ferme,
    destroy() {
      clearTimeout(timer); clearTimeout(delai);
      if (ecoute) { window.removeEventListener('pointerdown', ferme, true); window.removeEventListener('pointermove', ferme, true); window.removeEventListener('keydown', ferme, true); ecoute = false; }
      if (el) { el.remove(); el = null; }
    },
  };
}
