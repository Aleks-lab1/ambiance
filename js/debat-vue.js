// Pour ou contre au style de l'accueil : les deux orateurs face à face, partagés par les téléphones, la télé (js/online/tour.js) et
// un seul téléphone (js/games/debats.js).
import { h } from './ui.js';
import { figures, remplir } from './partie.js';

export const CAMPS = ['Pour', 'Contre'];
/**
 * maj({ cle, sujet, gens: [{ p, nom }, { p, nom }], parle: 0 | 1 | -1, mien, votes: [[joueurs], [joueurs]] | null, gagne: 0 | 1 | -1 | null }, surTouche | null) ;
 * `cle` : un nouveau débat (les personnages arrivent). `gagne` : -1 = égalité, null = pas encore voté.
 */
export function debat() {
  const carte = h('div', { class: 'dbt-sujet' }), el = h('div', { class: 'dbt' }, carte);
  let figs = null, tetes = null, cle = null, cases = [], touche = null, dit = null;
  function neuf(v) {
    if (figs) figs.destroy();
    figs = figures(); dit = null;
    cases = v.gens.map((x, i) => {
      const c = { nom: h('b', { class: 'dbt-nom' }), voix: h('span', { class: 'dbt-voix' }), tampon: h('em', { class: 'sus-tampon' }) };
      c.el = h('button', { class: 'dbt-c', 'data-c': i, onclick: () => touche && touche(i) }, h('span', { class: 'dbt-camp' }, CAMPS[i]),
        h('span', { class: 'dbt-place' }, h('span', { class: 'dbt-bulle', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), figs.fig(x.p)), c.nom, c.voix, c.tampon);
      return c;
    });
    carte.replaceChildren(h('div', { class: 'qcard anim' }, h('span', { class: 'jn-theme' }, 'Le sujet'), h('div', { class: 'big', style: { '--l': v.sujet.length } }, v.sujet.replace(/ ([?!:»])/g, '\u00a0$1'))));
    el.replaceChildren(carte, h('div', { class: 'dbt-face' }, cases[0].el, cases[1].el));
  }
  return {
    el,
    maj(v, surTouche = null) {
      if (v.cle !== cle) { cle = v.cle; neuf(v); }
      touche = surTouche;
      el.dataset.etat = v.gagne != null ? 'fini' : v.parle >= 0 ? 'parle' : 'vote';
      cases.forEach((c, i) => {
        figs.fig(v.gens[i].p);
        if (c.nom.textContent !== v.gens[i].nom) c.nom.textContent = v.gens[i].nom;
        c.el.disabled = !touche;
        c.el.setAttribute('aria-pressed', String(v.mien === i));
        c.el.className = 'dbt-c' + (v.parle === i ? ' parle' : v.parle >= 0 ? ' ecoute' : '') + (v.mien === i ? ' mien' : v.mien != null ? ' autre' : '') + (v.gagne === i ? ' gagne' : v.gagne === 1 - i ? ' perd' : '');
        c.tampon.textContent = v.gagne === i ? 'Gagné !' : ''; c.tampon.classList.add('bon');
      });
      if (v.votes && !tetes) tetes = figures({ tete: true });
      cases.forEach((c, i) => remplir(c.voix, v.votes ? v.votes[i].map((p) => p.pid).join() + '!' : '', () => (!v.votes ? [] : [h('b', null, `${v.votes[i].length} vote${v.votes[i].length > 1 ? 's' : ''}`), h('span', { class: 'dbt-gens', 'data-n': v.votes[i].length > 6 ? 'plein' : '' }, v.votes[i].map((p, k) => h('span', { class: 'dv-j', style: { '--k': k }, title: p.name }, tetes.fig(p))))])));
      if (!v.votes && tetes) { tetes.destroy(); tetes = null; }
      const fin = v.gagne == null ? null : String(v.gagne);
      if (fin !== dit) {
        dit = fin;
        if (v.gagne >= 0 && v.gagne != null) { const a = figs.perso(v.gens[v.gagne].p.pid), b = figs.perso(v.gens[1 - v.gagne].p.pid); if (a) a.sauter(); if (b) b.triste(); }
      }
    },
    destroy() { if (figs) figs.destroy(); if (tetes) tetes.destroy(); },
  };
}
