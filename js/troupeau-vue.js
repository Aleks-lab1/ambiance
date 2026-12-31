// Herd Mentality et Deux vérités, un mensonge au style de l'accueil : morceaux partagés par les téléphones et la télé
// (js/online/unisson.js, js/online/tour.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h } from './ui.js';
import { figures } from './partie.js';

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Le pré de Herd Mentality : tout le monde ensemble pendant qu'on écrit (ceux qui ont répondu lèvent la tête, cochés) ; à la
 * révélation, chacun court rejoindre ceux qui ont écrit la même chose, dans leur enclos.
 * maj(joueurs, groupes | null, { faits: [pid], nom(pid), moi }) ; groupes : [{ text, pids, note, seul, muet }], le plus gros d'abord.
 */
export function pre({ grand = false } = {}) {
  const el = h('div', { class: 'tr' });
  let figs = null, enTete = null, vus = new Map(), cle = null;
  function neufs(tete) {
    if (figs) figs.destroy();
    figs = figures({ tete }); enTete = tete; vus = new Map(); cle = null;
  }
  const case_ = (p, nom) => {
    let c = vus.get(p.pid);
    if (!c) { c = { nom: h('b') }; c.el = h('span', { class: 'tr-j', 'data-pid': p.pid }, figs.fig(p), c.nom); vus.set(p.pid, c); } else figs.fig(p);
    if (c.nom.textContent !== nom) c.nom.textContent = nom;
    return c.el;
  };
  return {
    el,
    maj(joueurs, groupes, { faits = [], nom, moi = null }) {
      const tete = joueurs.length > (grand ? 10 : 6);
      if (tete !== enTete) neufs(tete);
      el.dataset.n = tete ? 'plein' : 'peu';
      const par = new Map(joueurs.map((p) => [p.pid, p]));
      for (const p of joueurs) { const e = case_(p, nom(p.pid)); e.classList.toggle('fait', !groupes && faits.includes(p.pid)); e.classList.toggle('moi', p.pid === moi); }
      const k = JSON.stringify(groupes ? groupes.map((x) => [x.text, x.pids]) : joueurs.map((p) => p.pid));
      if (k === cle) return;
      const bouge = cle !== null && !!groupes && !calme() && el.isConnected && !!el.animate;
      cle = k;
      const avant = new Map();
      if (bouge) for (const [pid, c] of vus) avant.set(pid, c.el.getBoundingClientRect());
      const la = (pids) => pids.filter((pid) => par.has(pid)).map((pid) => vus.get(pid).el);
      el.dataset.g = groupes ? groupes.length : 0;
      el.replaceChildren(...(groupes || [{ pids: joueurs.map((p) => p.pid), tous: true }]).map((x, i) => h('div', {
        class: 'tr-enclos' + (x.tous ? ' tous' : '') + (x.seul ? ' seul' : '') + (x.muet ? ' muet' : '') + (!x.tous && !x.seul && !x.muet ? ' devant' : ''), 'data-n': x.pids.length, style: { '--k': i, '--l': x.text ? x.text.length : 0 } },
      x.tous ? null : h('span', { class: 'tr-dit' }, h('span', { class: 'tr-mot' }, x.text), x.note ? h('em', null, x.note) : null), h('span', { class: 'tr-gens' }, la(x.pids)))));
      if (!bouge) return;
      const apres = [...avant].map(([pid, r]) => [vus.get(pid), r, vus.get(pid).el.getBoundingClientRect()]);
      apres.forEach(([c, a, b], i) => { if (b.width) c.el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 750, delay: 40 * i, easing: 'cubic-bezier(.3, .9, .3, 1.08)', fill: 'backwards' }); });
    },
    saute(pids) { for (const pid of pids) { const p = figs && figs.perso(pid); if (p) p.sauter(); } },
    triste(pids) { for (const pid of pids) { const p = figs && figs.perso(pid); if (p) p.triste(); } },
    destroy() { if (figs) figs.destroy(); },
  };
}

/**
 * Les trois anecdotes : on touche celle qu'on croit fausse ; à la révélation, les têtes des joueurs tombent sur celle qu'ils ont
 * choisie, puis les tampons (`devoile`). maj({ mien, mensonge, votes: [[joueur…] × 3] | null, devoile, nom(pid) }, surTouche | null)
 * `mensonge` : son numéro (celui qui raconte le connaît avant les autres).
 */
export function anecdotes(items) {
  const figs = figures({ tete: true });
  let touche = null, places = null;
  const cases = items.map((t, i) => {
    const c = { gens: h('span', { class: 'dv-gens' }), tampon: h('em', { class: 'sus-tampon' }), marque: h('small') };
    c.el = h('button', { class: 'dv-a', 'data-i': i, style: { '--k': i, '--l': t.length }, onclick: () => touche && touche(i) }, h('b', null, String(i + 1)), h('span', { class: 'dv-t' }, h('span', null, t), c.marque), c.gens, c.tampon);
    return c;
  });
  return {
    el: h('div', { class: 'dv' }, cases.map((c) => c.el)),
    maj({ mien = null, mensonge = null, votes = null, devoile = false, nom }, surTouche = null) {
      touche = surTouche;
      cases.forEach((c, i) => {
        c.el.disabled = !touche;
        c.el.setAttribute('aria-pressed', String(mien === i));
        c.el.classList.toggle('mien', mien === i);
        c.el.dataset.v = devoile ? (mensonge === i ? 'faux' : 'vrai') : '';
        c.tampon.textContent = devoile ? (mensonge === i ? 'Mensonge !' : 'Vrai') : '';
        c.tampon.classList.toggle('bon', mensonge !== i);
        c.marque.textContent = !votes && mensonge === i ? 'Ton mensonge' : '';
        if (votes && !places) c.gens.replaceChildren(...votes[i].map((p, k) => h('span', { class: 'dv-j', style: { '--k': k }, title: nom(p.pid) }, figs.fig(p))));
      });
      if (votes) places = true;
    },
    destroy: figs.destroy,
  };
}

/** Pendant qu'il écrit : les trois papiers encore vides. */
export const vides = () => h('div', { class: 'dv vides', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('div', { class: 'dv-a' }, h('b', null, String(n)), h('span', { class: 'dv-t' }, h('i'), h('i')))));
