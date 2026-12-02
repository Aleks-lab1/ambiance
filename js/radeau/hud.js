// Jeu du radeau : l'affichage pendant la partie (SPEC.md §26 et §27), par-dessus la 3D.
// - Barre de progression tout en haut (vidéo) : blanche, contour noir, coupée par 7 traits noirs (les points de passage)
//   en 8 parties ; un seul marqueur (anneau vert, centre blanc) pour le radeau ; un petit drapeau à damier au bout.
// - Chrono en haut au centre, sous la barre : panneau gris foncé à moitié transparent coupé en biais, icône d'horloge
//   blanche, chiffres blancs gras « 01:02.37 » (minutes:secondes.centièmes).
// - Pseudos au-dessus de la tête de TOUS les hippos (sur un seul écran, tout le monde est un joueur local) : petites lettres
//   blanches grasses avec une ombre douce. Ils suivent le personnage.
// - Pause : petit bouton en haut à droite sur un écran tactile ; « ESC Quitter » en bas à gauche sur un ordinateur seulement
//   (caché sur téléphone et sur télé).
import { h, setText } from '../ui.js';
import { appareil, formatChrono } from './menus.js';

// Petit drapeau à damier noir et blanc (bout de la barre, vidéo) : dessiné, pas un emoji.
const DRAPEAU = '<svg viewBox="0 0 26 30" aria-hidden="true"><rect x="1" y="1" width="2.6" height="28" rx="1.2" fill="#111"/>'
  + '<g transform="translate(3.6 2)">' + [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${c * 5}" y="${r * 4.6}" width="5" height="4.6" fill="${(r + c) % 2 ? '#fff' : '#111'}"/>`).join('')).join('')
  + '<rect x="0" y="0" width="20" height="13.8" fill="none" stroke="#111" stroke-width="1.2"/></g></svg>';

export function creerHud(conteneur, { cfg, noms, points, onPause = () => {} }) {
  const { tactile, ordinateur } = appareil();
  const repere = h('b', { class: 'r3d-repere' });
  const drapeau = h('span', { class: 'r3d-drapeau', html: DRAPEAU });
  const barre = h('div', { class: 'r3d-barre', role: 'progressbar', 'aria-label': 'Progression sur le parcours', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' },
    ...points.map((f) => h('i', { class: 'r3d-coche', style: { left: `${(f * 100).toFixed(2)}%` } })), repere, drapeau);
  const chiffres = h('b', null, formatChrono(0));
  const chrono = h('div', { class: 'r3d-chrono', role: 'timer', 'aria-label': 'Chrono' }, h('span', { class: 'r3d-chrono-ic' }, '⏱'), chiffres);
  const pseudos = noms.map((n) => h('div', { class: 'r3d-nom' }, n));
  const echap = ordinateur ? h('div', { class: 'r3d-echap', 'aria-hidden': 'true' }, h('kbd', null, 'ESC'), h('span', null, 'Quitter')) : null;
  const hud = h('div', { class: 'r3d-hud' }, barre, chrono, h('div', { class: 'r3d-noms' }, ...pseudos), echap);
  const bouton = tactile ? h('button', { class: 'r3d-pause', 'aria-label': 'Pause', onclick: (e) => { e.preventDefault(); onPause(); } }, '⏸') : null;
  conteneur.classList.toggle('r3d-pc', !!ordinateur);
  conteneur.append(hud);
  if (bouton) conteneur.append(bouton);

  let vuP = -1, vuC = '';
  const vus = pseudos.map(() => ({ x: NaN, y: NaN, vu: null }));
  return {
    /** À chaque image : progression (0…1), chrono (s), têtes = positions à l'écran { x, y, vu } (px, dans le conteneur). */
    maj({ progression, chrono: t, tetes }) {
      const p = Math.round(progression * 1000) / 10;
      if (p !== vuP) { vuP = p; repere.style.left = `${p}%`; barre.setAttribute('aria-valuenow', String(Math.round(p))); }
      const c = formatChrono(t);
      if (c !== vuC) { vuC = c; setText(chiffres, c); }
      pseudos.forEach((el, i) => {
        const o = tetes[i], v = vus[i];
        if (!o) return;
        if (o.vu !== v.vu) { v.vu = o.vu; el.style.visibility = o.vu ? '' : 'hidden'; }
        const x = Math.round(o.x), y = Math.round(o.y);
        if (x !== v.x || y !== v.y) { v.x = x; v.y = y; el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
      });
    },
    /** Pendant la pause, le bouton de pause est caché (la fenêtre de pause est par-dessus). */
    pause(oui) { if (bouton) bouton.hidden = !!oui; },
    liberer() { hud.remove(); if (bouton) bouton.remove(); conteneur.classList.remove('r3d-pc'); },
  };
}
