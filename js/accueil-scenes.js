// Accueil (js/accueil.js) : icônes au trait, et petites scènes des trois feuilles, jouées par les personnages des joueurs
// (js/perso.js, dessins de l'utilisateur). Le premier est TON personnage si tu en as fait un.
import { get } from './store.js';

const NS = 'http://www.w3.org/2000/svg';
/** Icône au trait : renvoie un <svg> prêt à poser dans un bouton. */
const trait = (d) => () => {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  s.innerHTML = d;
  return s;
};
export const IC = {
  bas: trait('<path d="M5 9l7 7 7-7"/>'),
  gauche: trait('<path d="M15 5l-7 7 7 7"/>'),
  droite: trait('<path d="M9 5l7 7-7 7"/>'),
  croix: trait('<path d="M6 6l12 12M18 6L6 18"/>'),
  loupe: trait('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/>'),
  grille: trait('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  cartes: trait('<rect x="8" y="3.5" width="11.5" height="16" rx="2.5"/><path d="M4.5 7.5v10a3 3 0 0 0 3 3h7"/>'),
  de: trait('<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M8.3 8.3v0M15.7 8.3v0M12 12v0M8.3 15.7v0M15.7 15.7v0"/>'),
  etoile: trait('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>'),
  joueurs: trait('<circle cx="9" cy="8" r="3.5"/><path d="M2.8 19.5c.4-3.6 2.8-5.7 6.2-5.7s5.8 2.1 6.2 5.7M15.5 4.9a3.5 3.5 0 0 1 0 6.2M18.2 14.7c1.7.8 2.7 2.4 3 4.8"/>'),
  local: trait('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.2h2"/>'),
  online: trait('<rect x="2.5" y="7" width="7" height="13" rx="2"/><rect x="14.5" y="7" width="7" height="13" rx="2"/><path d="M7 3.6c3-1.6 7-1.6 10 0"/>'),
  tv: trait('<rect x="2.5" y="6.5" width="19" height="12.5" rx="2.5"/><path d="M8 2.5l4 4 4-4M8 22h8"/>'),
};

const telephone = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11" fill="#26114f"/><rect x="${x + 5}" y="${y + 7}" width="${w - 10}" height="${h - 14}" rx="6" fill="${c}"/>`;
/** Place d'un personnage : numéro (0 à 2), coin en haut à gauche, hauteur (chapeau compris), part du bas cachée. */
const place = (i, x, y, h, coupe = 0) => `<g class="nv-pj" data-i="${i}" data-place="${x} ${y} ${h} ${coupe}"></g>`;
const DESSINS = {
  // Un seul téléphone, qui passe de l'un à l'autre.
  local: place(0, 24, 28, 138) + place(1, 97, 34, 132) + place(2, 168, 28, 138)
    + '<g class="nv-passe"><g transform="rotate(-9)"><rect x="-15" y="-26" width="30" height="52" rx="7" fill="#26114f"/><rect x="-11" y="-21" width="22" height="40" rx="3.5" fill="#fff"/><path d="M-4.5-5a4.5 4.5 0 1 1 6.5 4q-2 1-2 4M0 9.5v.1" fill="none" stroke="#26114f" stroke-width="3.4" stroke-linecap="round"/></g></g>',
  // Chacun devant le sien.
  online: [[0, 6, '#fff1a8'], [1, 86, '#ff9d8a'], [2, 166, '#bfe3ff']].map(([p, x, c]) => telephone(x, 56, 68, 112, c) + place(p, x + 9, 24, 150, 0.1)).join(''),
  // Tous devant la télé, qui affiche le code du salon.
  tv: '<path d="M92 0l28 22 28-22" fill="none" stroke="#26114f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="34" y="20" width="172" height="106" rx="16" fill="#26114f"/><rect x="43" y="29" width="154" height="88" rx="9" fill="#fff"/>'
    + ['K', 'W', 'P', 'Z'].map((l, i) => `<text x="${67 + i * 35.3}" y="70" text-anchor="middle" font-size="32" font-weight="700" fill="${['#ff5a4d', '#12a58b', '#4d6bff', '#9d5cff'][i]}">${l}</text>`).join('')
    + place(0, 50, 72, 96) + place(1, 104, 76, 92) + place(2, 157, 72, 96),
};
const COPAINS = [{ couleur: 'ciel', tete: ['casquette'] }, { couleur: 'blanc', tete: ['fete'] }, { couleur: 'violet', tete: ['couronne'] }];

/** Dessin de la scène d'un mode, sans ses personnages (ils arrivent avec `peupler`). */
export function sceneMode(m) {
  const el = document.createElement('div');
  el.className = 'nv-scene';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="0 0 240 170">${DESSINS[m]}</svg>`;
  return { el, pjs: [...el.querySelectorAll('.nv-pj')], persos: [], passe: el.querySelector('.nv-passe') };
}

/**
 * Pose les personnages dans les scènes. Les chapeaux (js/perso-pieces.js, 860 Ko) ne retardent pas le premier affichage :
 * sans copie hors ligne de l'appli, ils arrivent après `attente` ms.
 */
export async function peupler(scenes, vivant) {
  const { creerPerso, lirePerso, chargerPieces } = await import('./perso.js');
  const qui = [get('perso', null) ? lirePerso() : COPAINS[0], COPAINS[1], COPAINS[2]];
  const enCache = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  for (const s of scenes) {
    s.persos = s.pjs.map((g) => {
      const [x, y, haut, coupe] = g.dataset.place.split(' ').map(Number);
      const p = creerPerso({ perso: enCache ? qui[g.dataset.i] : { couleur: qui[g.dataset.i].couleur }, saut: false, toucher: false, repos: true, vivant });
      const r = 218 * (1 - coupe);
      for (const [k, v] of Object.entries({ x, y, width: haut * 74 / 218, height: haut * (1 - coupe), viewBox: `-37 -216 74 ${r}`, overflow: coupe ? 'hidden' : 'visible' })) p.el.setAttribute(k, v);
      g.append(p.el);
      return p;
    });
  }
  if (enCache) return;
  setTimeout(() => {
    if (!scenes.some((s) => s.el.isConnected)) return;
    chargerPieces().then(() => { for (const s of scenes) s.persos.forEach((p, i) => p.habiller(qui[s.pjs[i].dataset.i])); }).catch(() => {});
  }, 1200);
}
