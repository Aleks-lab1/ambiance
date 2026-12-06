// Jeu du radeau : l'affichage pendant la partie (SPEC.md §26 et §27), par-dessus la 3D.
// - Barre de progression tout en haut (vidéo) : blanche, contour noir, coupée par 7 traits noirs (les points de passage)
//   en 8 parties ; un seul marqueur (anneau vert, centre blanc) pour le radeau ; un petit drapeau à damier au bout.
// - Chrono en haut au centre, sous la barre : panneau gris foncé à moitié transparent coupé en biais, icône d'horloge
//   blanche, chiffres blancs gras « 01:02.37 » (minutes:secondes.centièmes).
// - Pseudos au-dessus de la tête de TOUS les hippos (sur un seul écran, tout le monde est un joueur local) : petites lettres
//   blanches grasses avec une ombre douce. Ils suivent le personnage.
// - Pause : petit bouton en haut à droite sur un écran tactile ; « ESC Quitter » en bas à gauche sur un ordinateur seulement
//   (caché sur téléphone et sur télé).
// - Compteur de morts en haut à droite, sous le bout de la barre (vidéo : panneau gris coupé en biais, icône à flèches en
//   cercle, nombre). « Retour au dernier point » (réponse 4 de l'utilisateur, nos mots) : sur un ordinateur, à côté de « ESC
//   Quitter », avec sa touche R (comme la vidéo) ; sur un écran tactile, un bouton en haut à gauche sous la barre.
import { h, setText } from '../ui.js';
import { appareil, formatChrono } from './menus.js';

// Petit drapeau à damier noir et blanc (bout de la barre, vidéo) : dessiné, pas un emoji.
const DRAPEAU = '<svg viewBox="0 0 26 30" aria-hidden="true"><rect x="1" y="1" width="2.6" height="28" rx="1.2" fill="#111"/>'
  + '<g transform="translate(3.6 2)">' + [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${c * 5}" y="${r * 4.6}" width="5" height="4.6" fill="${(r + c) % 2 ? '#fff' : '#111'}"/>`).join('')).join('')
  + '<rect x="0" y="0" width="20" height="13.8" fill="none" stroke="#111" stroke-width="1.2"/></g></svg>';

export function creerHud(conteneur, { cfg, noms, points, onPause = () => {}, onRetour = () => {} }) {
  const { tactile, ordinateur } = appareil();
  const repere = h('b', { class: 'r3d-repere' });
  const drapeau = h('span', { class: 'r3d-drapeau', html: DRAPEAU });
  const barre = h('div', { class: 'r3d-barre', role: 'progressbar', 'aria-label': 'Progression sur le parcours', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' },
    ...points.map((f) => h('i', { class: 'r3d-coche', style: { left: `${(f * 100).toFixed(2)}%` } })), repere, drapeau);
  const chiffres = h('b', null, formatChrono(0));
  const chrono = h('div', { class: 'r3d-chrono', role: 'timer', 'aria-label': 'Chrono' }, h('span', { class: 'r3d-chrono-ic' }, '⏱'), chiffres);
  const pseudos = noms.map((n) => h('div', { class: 'r3d-nom' }, n));
  const nbMorts = h('b', null, '0');
  const morts = h('div', { class: 'r3d-morts', role: 'status', 'aria-label': 'Morts' }, h('span', { class: 'r3d-morts-ic' }, '🔄'), nbMorts);
  const touche = (cfg.parcours.retour.touche || 'r').toUpperCase();
  const bas = ordinateur ? h('div', { class: 'r3d-bas', 'aria-hidden': 'true' },
    h('div', { class: 'r3d-echap' }, h('kbd', null, 'ESC'), h('span', null, 'Quitter')),
    h('div', { class: 'r3d-echap r3d-retour-pc' }, h('kbd', null, touche), h('span', null, 'Retour au dernier point'))) : null;
  const hud = h('div', { class: 'r3d-hud' }, barre, chrono, morts, h('div', { class: 'r3d-noms' }, ...pseudos), bas);
  const appui = (f) => (e) => { e.preventDefault(); f(); };
  const bouton = tactile ? h('button', { class: 'r3d-pause', 'aria-label': 'Pause', onclick: appui(onPause) }, '⏸') : null;
  // Classe à part (r3d-retour-tactile) : « r3d-retour » est le bouton « Retour » des menus, placé en bas à gauche ; les deux
  // règles ensemble étiraient ce bouton sur toute la hauteur de l'écran, par-dessus le joystick (bug de la section 1).
  const retour = tactile ? h('button', { class: 'r3d-retour-tactile', onclick: appui(onRetour) }, 'Retour au dernier point') : null;
  conteneur.classList.toggle('r3d-pc', !!ordinateur);
  conteneur.classList.toggle('r3d-tactile', !!tactile);
  conteneur.append(hud);
  if (bouton) conteneur.append(bouton);
  if (retour) conteneur.append(retour);

  let vuP = -1, vuC = '', vuM = 0;
  const vus = pseudos.map(() => ({ x: NaN, y: NaN, vu: null }));
  return {
    /**
     * À chaque image : progression (0…1), chrono (s), têtes = positions à l'écran { x, y, vu } (px, dans le conteneur),
     * morts = nombre de retours au dernier point.
     */
    maj({ progression, chrono: t, tetes, morts: m = 0 }) {
      if (m !== vuM) { vuM = m; setText(nbMorts, String(m)); }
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
    /** Change les pseudos (manettes-téléphones : un nom choisi, une place reprise) ; seulement ceux qui changent. */
    noms(liste) { pseudos.forEach((el, i) => { const n = liste[i]; if (n && n !== noms[i]) { noms[i] = n; setText(el, n); } }); },
    /** Pendant la pause, les boutons sont cachés (la fenêtre de pause est par-dessus). */
    pause(oui) { if (bouton) bouton.hidden = !!oui; if (retour) retour.hidden = !!oui; },
    liberer() { hud.remove(); if (bouton) bouton.remove(); if (retour) retour.remove(); conteneur.classList.remove('r3d-pc', 'r3d-tactile'); },
  };
}
