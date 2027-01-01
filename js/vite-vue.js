// Réflexes et Couleurs pièges au style de l'accueil : morceaux partagés par les téléphones, la télé (js/online/live.js) et un seul
// téléphone (js/games/couleurs.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, setText } from './ui.js';
import { figures, remplir } from './partie.js';
import { debout } from './equipes-vue.js';
import { sfx, buzz } from './sfx.js';

const relancer = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

/**
 * L'arrivée : une ligne par joueur, une barre plus ou moins longue selon ce qu'il a fait. Refaite seulement quand `cle` change.
 * maj(cle, [{ p, nom, part: 0…1, val, pts, etat: '' | 'tete' | 'non', moi }])
 */
export function arrivee() {
  const el = h('div', { class: 'arr', role: 'list' });
  let figs = null;
  return {
    el,
    maj(cle, lignes) {
      remplir(el, cle, () => {
        if (figs) figs.destroy();
        figs = figures({ tete: true });
        el.dataset.n = lignes.length > 8 ? 'plein' : lignes.length > 5 ? 'moyen' : '';
        return lignes.map((x, i) => h('div', { class: 'arr-l' + (x.moi ? ' moi' : ''), 'data-etat': x.etat || null, role: 'listitem', style: { '--k': i } },
          figs.fig(x.p), h('b', { class: 'arr-nom' }, x.nom), h('span', { class: 'arr-val' }, x.val), h('span', { class: 'arr-pts' }, x.pts),
          h('span', { class: 'arr-barre', 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${Math.max(0, Math.min(1, x.part))})` } }))));
      });
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

// =====================================================================
// RÉFLEXES : toute la zone est un feu, on la touche quand elle passe au vert
// =====================================================================
/** maj({ cle, moi: joueur, goAt, mine: null | { fs } | { rt } }) ; surTouche(instant) : au premier appui. */
export function feu(g, surTouche) {
  const mot = h('b'), dessous = h('small'), perso = debout();
  const el = h('button', { class: 'rfx-feu', 'data-e': 'attends' }, perso.el, h('span', { class: 'rfx-dit', 'aria-live': 'polite' }, mot, dessous));
  let cle = null, t = null, touche = false;
  const montrer = (e, a, b) => { if (el.dataset.e !== e || cle === null) { el.dataset.e = e; relancer(mot, 'bat'); } setText(mot, a); dessous.textContent = b; };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (touche || cle === null) return; touche = true; surTouche(g.now()); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  return {
    el,
    maj(v) {
      if (v.cle !== cle) {
        clearTimeout(t); touche = false; el.dataset.e = '';
        cle = v.cle;
        perso.set([v.moi], v.cle);
        if (!v.mine) {
          montrer('attends', 'Attends…', 'Trop tôt : 1 point de moins');
          const vert = () => { if (touche) return; montrer('vert', 'Touche !', ''); sfx.go(); buzz(30); };
          const reste = v.goAt - g.now();
          if (reste <= 0) vert(); else t = setTimeout(vert, reste);
        }
      }
      if (!v.mine) return;
      touche = true; clearTimeout(t);
      if (/tot|fait/.test(el.dataset.e)) return;
      if (v.mine.fs) montrer('tot', 'Trop tôt !', '1 point de moins'); else { montrer('fait', `${v.mine.rt} ms`, 'On attend les autres'); perso.saute(); }
    },
    stop() { clearTimeout(t); cle = null; },
    destroy() { clearTimeout(t); perso.destroy(); },
  };
}

// =====================================================================
// COULEURS PIÈGES : un mot écrit dans une autre couleur, on touche la couleur de l'encre
// =====================================================================
export const COLORS = [
  { id: 'rouge', name: 'ROUGE', c: '#ff3b4f' },
  { id: 'bleu', name: 'BLEU', c: '#2f7bff' },
  { id: 'vert', name: 'VERT', c: '#1fd17a' },
  { id: 'jaune', name: 'JAUNE', c: '#ffd21f' },
  { id: 'violet', name: 'VIOLET', c: '#a855f7' },
  { id: 'orange', name: 'ORANGE', c: '#ff8a1f' },
];
export const points = (n) => `${n} point${n > 1 ? 's' : ''}`;

/** L'exemple d'avant la manche : un mot piégé et la touche qu'il faut toucher. */
export const exemple = () => h('div', { class: 'cpg-ex' }, h('div', { class: 'cpg-carte' }, h('b', { style: { color: COLORS[1].c } }, 'ROUGE')),
  h('p', null, 'Il est écrit en bleu : touche'), h('i', { class: 'cpg-touche', style: { '--b': COLORS[1].c }, 'aria-label': 'bleu' }));

/** Une manche : { el, score, serie, fige() }. `surPoint(score, série)` à chaque réponse. Cinq bonnes de suite : points doublés. */
export function encre({ piege = false, surPoint = () => {} } = {}) {
  const pal = piege ? COLORS : COLORS.slice(0, 4), rnd = (n) => Math.floor(Math.random() * n);
  const mot = h('b', { class: 'cpg-mot' }), carte = h('div', { class: 'cpg-carte' }, mot), touches = h('div', { class: 'cpg-touches' + (piege ? ' six' : '') });
  let cible = null, fige = false, t = null;
  const E = { el: h('div', { class: 'cpg' }, carte, touches), score: 0, serie: 0, fige() { fige = true; clearTimeout(t); } };
  function suite() {
    // Le mot et l'encre sont (presque toujours) différents.
    const w = pal[rnd(pal.length)];
    let ink = pal[rnd(pal.length)];
    if (Math.random() < 0.85) while (ink.id === w.id) ink = pal[rnd(pal.length)];
    cible = ink.id;
    mot.textContent = w.name; mot.style.color = ink.c; relancer(mot, 'pop');
    touches.replaceChildren(...pal.slice().sort(() => Math.random() - 0.5).map((c) => {
      const l = piege ? pal[rnd(pal.length)] : null;
      const b = h('button', { class: 'cpg-touche', style: { '--b': c.c }, 'aria-label': c.name.toLowerCase() }, l ? h('span', { style: { color: l.c } }, l.name) : null);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); toucher(c.id, b); });
      return b;
    }));
  }
  function toucher(id, b) {
    if (fige) return;
    if (id === cible) { E.serie++; E.score += E.serie >= 5 ? 2 : 1; sfx.pop(); buzz(8); suite(); } else {
      E.serie = 0; E.score = Math.max(0, E.score - 1);
      sfx.bad(); buzz([80, 40, 80]);
      b.classList.add('rate'); relancer(carte, 'rate');
      fige = true; // petite pénalité de temps
      t = setTimeout(() => { fige = false; suite(); }, 600);
    }
    surPoint(E.score, E.serie);
  }
  suite();
  return E;
}
