// Jeux de vote au style de l'accueil (Tu préfères, Je n'ai jamais, C'est un 10 mais…, Qui de nous…, Opinions impopulaires) :
// morceaux partagés par les téléphones et la télé (js/online/vote.js) et par les cartes sur un seul téléphone (js/games/cartes.js).
import { h, setText } from './ui.js';
import { figures } from './partie.js';

/** Le niveau et le numéro de la carte, en petit. */
export const niveau = (lvl, n) => h('div', { class: 'vt-niv' }, h('span', null, `${lvl.emoji} ${lvl.name}`), h('span', null, `n° ${n}`));

/** « C'est un 10 mais… » : la note dans un rond, comme un jeton. */
export const noteRonde = (n, cls = '') => h('span', { class: 'vt-note ' + cls }, String(n));

/** Un prénom sous son personnage. */
const debout = (figs, p, nom) => h('span', { class: 'camp-j', 'data-pid': p.pid }, figs.fig(p), h('b', null, nom));

/**
 * Les deux camps : on touche le sien, son personnage y va ; à la fin du vote, tout le monde tombe dans son camp.
 * maj({ cle, textes: [a, b], fini, mien, gens: [[joueur…], [joueur…]], gage: [camp qui boit ?, …], tampon }, surTouche | null)
 * Les camps et les personnages sont gardés d'une mise à jour à l'autre, refaits à chaque question (`cle`).
 */
export function camps(mode, nom, { grand = false } = {}) {
  const el = h('div', { class: 'camps' + (grand ? ' grand' : ''), 'data-mode': mode });
  let figs = null, cle = null, cases = [], place = '', touche = null;
  function neufs(textes) {
    if (figs) figs.destroy();
    figs = figures(); place = '';
    cases = textes.map((t, i) => {
      const c = { gens: h('span', { class: 'camp-gens' }), pc: h('span', { class: 'camp-pc' }), tampon: h('em', { class: 'sus-tampon' }) }; // le tampon à côté du pourcentage
      c.el = h('button', { class: 'camp', 'data-c': i, onclick: () => touche && touche(i) }, h('span', { class: 'camp-t', style: { '--l': t.length } }, h('span', null, t), h('span', { class: 'camp-res' }, c.pc, c.tampon)), c.gens);
      return c;
    });
    el.replaceChildren(cases[0].el, h('i', { class: 'camps-ou' }, 'ou'), cases[1].el);
  }
  return {
    el,
    maj(v, surTouche = null) {
      if (v.cle !== cle) { cle = v.cle; neufs(v.textes); }
      touche = v.fini ? null : surTouche;
      el.classList.toggle('fini', !!v.fini);
      const total = v.gens[0].length + v.gens[1].length;
      const ici = v.gens.map((l) => l.map((p) => p.pid + nom(p.pid)).join()).join('|') + v.fini;
      cases.forEach((c, i) => {
        const l = v.gens[i];
        c.el.disabled = !touche;
        c.el.setAttribute('aria-pressed', String(v.mien === i));
        c.el.classList.toggle('mien', v.mien === i);
        c.el.classList.toggle('autre', !v.fini && v.mien != null && v.mien !== i);
        c.el.classList.toggle('devant', !!v.fini && l.length > v.gens[1 - i].length);
        c.pc.textContent = v.fini ? Math.round((l.length / Math.max(1, total)) * 100) + ' %' : '';
        c.tampon.textContent = v.fini && v.gage[i] && l.length ? v.tampon : '';
        if (ici === place) { for (const p of l) figs.fig(p); return; }
        c.gens.dataset.n = l.length;
        const avant = new Map([...c.gens.children].map((e) => [e.dataset.pid, e]));
        c.gens.replaceChildren(...l.map((p, k) => { const e = avant.get(p.pid) || debout(figs, p, nom(p.pid)); e.style.setProperty('--k', k); return e; }));
      });
      place = ici;
    },
    saute(i) { for (const e of cases[i].gens.children) { const p = figs.perso(e.dataset.pid); if (p) p.sauter(); } },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** La règle de 0 à 10 : chacun debout sur sa note, la moyenne marquée d'une flèche. */
export function regle(liste, moyenne, nom, { grand = false } = {}) {
  const figs = figures({ tete: true });
  const pile = Array.from({ length: 11 }, () => []);
  for (const x of liste) pile[x.x].push(x.p);
  const haut = Math.max(1, ...pile.map((l) => l.length));
  const foule = haut > 4; // beaucoup de monde sur la même note : plus serrés, sans les prénoms
  const el = h('div', { class: 'regle' + (foule ? ' foule' : haut > 2 ? ' haute' : ''), style: { '--haut': foule ? Math.ceil(haut / 3) : haut } },
    h('div', { class: 'regle-gens' }, pile.map((l) => h('span', null, l.map((p, k) => h('span', { class: 'regle-j', style: { '--k': k }, title: nom(p.pid) }, figs.fig(p), grand && !foule ? h('b', null, nom(p.pid)) : null))))),
    h('div', { class: 'regle-nums' }, pile.map((l, i) => h('b', { class: l.length ? 'pris' : '' }, String(i)))),
    moyenne < 0 ? null : h('div', { class: 'regle-moy' }, h('i', { style: { left: `${((moyenne + 0.5) / 11) * 100}%` } })));
  return { el, destroy: figs.destroy };
}

/** La grande phrase du résultat. */
export const verdict = (texte, sous = '') => { const el = h('div', { class: 'vt-dit', 'aria-live': 'polite' }, h('b'), sous ? h('span', null, sous) : null); setText(el.firstChild, texte); return el; };
