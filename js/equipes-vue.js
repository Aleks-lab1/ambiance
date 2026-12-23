// Jeux par équipes au style de l'accueil (Taboo, Mime express, Time's Up!) : morceaux partagés par les téléphones, la télé
// (js/online/equipes.js) et la version sur un seul téléphone (js/turn.js).
import { h } from './ui.js';
import { figures } from './partie.js';

/** Couleurs claires des équipes (texte à l'encre dessus) et couleur de leur personnage sur un seul téléphone. */
export const COULEURS_EQUIPE = ['#ff9fae', '#8fd0ff', '#ffd95c', '#9be5c9'];
const PERSO_EQUIPE = ['rouge', 'ciel', 'jaune', 'vert'];
export const persoEquipe = (i) => ({ couleur: PERSO_EQUIPE[i % PERSO_EQUIPE.length] });

/** Ce qui est arrivé à une carte : icône et mot. */
export const ISSUES = { ok: ['✓', 'Trouvé'], pass: ['⏭', 'Passé'], buzz: ['🚫', 'Interdit'], time: ['⏰', 'Trop tard'] };

/** La carte à faire deviner. `mot` = { w, forbid: [mots interdits], tag: étiquette }. */
export function carteMot({ w, forbid = null, tag = '' }) {
  const long = Math.max(...w.split(/[\s-]+/).map((x) => x.length));
  return h('div', { class: 'carte-mot' + (forbid ? ' avec' : ''), style: { '--l': Math.max(7, long, Math.ceil(w.length / 2.4)) } },
    tag ? h('span', { class: 'mot-tag' }, tag) : null,
    h('b', { class: 'mot-w' }, w),
    forbid ? h('div', { class: 'mot-non' }, h('small', null, 'Interdit de dire'), h('ul', null, forbid.map((x) => h('li', null, x)))) : null);
}

/** Le chapeau, retourné : les cartes en sortent. set(nombre de cartes dedans). */
export function chapeau() {
  const n = h('b'), txt = h('small');
  const el = h('div', { class: 'chap' }, h('i', { class: 'chap-bord' }), h('div', { class: 'chap-corps' }, n, txt));
  let avant = null;
  return {
    el,
    set(k) {
      if (k === avant) return;
      n.textContent = String(k); txt.textContent = k > 1 ? 'cartes' : 'carte';
      if (avant !== null) { el.classList.remove('remue'); void el.offsetWidth; el.classList.add('remue'); }
      avant = k;
    },
  };
}

/**
 * La pioche : la carte en cours ; quand elle change, l'ancienne s'en va selon son sort (trouvée : elle s'envole ; passée : elle
 * retourne dans le tas ; interdite : tamponnée, elle tombe) et la suivante arrive. set(mot | null, clé, sort) ; `chap` : un chapeau.
 */
export function pioche({ chap = null } = {}) {
  const lieu = h('div', { class: 'pioche-lieu' });
  const el = h('div', { class: 'pioche' + (chap ? ' du-chapeau' : '') }, lieu, chap ? chap.el : null);
  let carte = null, cle = null;
  return {
    el,
    set(mot, k, sort = '') {
      if (k === cle) return;
      cle = k;
      const vieille = carte;
      for (const e of lieu.querySelectorAll('.part')) e.remove(); // on va vite : une seule carte qui s'en va à la fois
      carte = mot ? carteMot(mot) : null;
      if (vieille && carte && ISSUES[sort]) {
        vieille.classList.add('part', 'part-' + sort);
        vieille.setAttribute('aria-hidden', 'true');
        if (sort === 'buzz') vieille.append(h('em', { class: 'sus-tampon' }, 'Interdit !'));
        setTimeout(() => vieille.remove(), sort === 'buzz' ? 800 : 420);
      } else if (vieille) vieille.remove();
      if (carte) lieu.prepend(carte);
    },
  };
}

/** Petit tampon « Trouvé ! » / « Passé » / « Interdit ! » chez ceux qui ne voient pas la carte. dit({ n, r }) */
export function coup() {
  const el = h('div', { class: 'eq-coup', 'aria-live': 'polite' });
  let vu = 0;
  return {
    el,
    dit(last) {
      const n = last ? last.n : 0;
      if (n === vu) return;
      const nouveau = n > vu; vu = n;
      el.replaceChildren(...(nouveau && ISSUES[last.r] ? [h('em', { class: 'sus-tampon' + (last.r === 'ok' ? ' bon' : '') }, ISSUES[last.r][1] + (last.r === 'pass' ? '' : ' !'))] : []));
    },
  };
}

/** Celui qui fait deviner, debout : refait à chaque changement de tour (un personnage retiré de la page s'arrête). */
export function debout() {
  const el = h('span', { class: 'eq-debout' });
  let figs = null, cle = null, ids = [];
  return {
    el,
    set(joueurs, k) {
      if (k === cle) return;
      cle = k;
      if (figs) figs.destroy();
      figs = figures();
      const l = joueurs.filter(Boolean);
      el.replaceChildren(...l.map((p) => figs.fig(p)));
      ids = l.map((p) => p.pid);
      el.dataset.n = l.length;
    },
    saute() { for (const pid of ids) { const p = figs && figs.perso(pid); if (p) p.sauter(); } },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Résultats d'un tour. */
export const listeMots = (results) => h('div', { class: 'eq-liste' }, results.map((x) => h('div', { class: 'eq-mot', 'data-r': x.r },
  h('i', null, ISSUES[x.r][0]), h('b', null, x.label), h('small', null, ISSUES[x.r][1]))));

/**
 * Les deux équipes : couleur, points, têtes de ses joueurs. Gardées d'une mise à jour à l'autre.
 * maj(room, { teams, team, score, giver, fini }, { nom(pid), petit }) ; `noms` : une ligne par joueur (télé).
 */
export function equipes(liste, { noms = false } = {}) {
  const figs = figures({ tete: true });
  const cases = liste.map((e, i) => {
    const score = h('span', { class: 'sc' }), gens = h('div', { class: 'mem' });
    const el = h('div', { class: noms ? 'tv-eqt' : 'eq-e', style: { '--e': COULEURS_EQUIPE[i] } }, h('b', null, e.name), score, gens);
    return { el, score, gens, cle: '', pts: null };
  });
  return {
    el: h('div', { class: 'eq' }, cases.map((c) => c.el)),
    cases: cases.map((c) => c.el),
    maj(room, v, { nom, petit = false }) {
      cases.forEach((c, i) => {
        c.el.classList.toggle('cur', v.team === i && !v.fini);
        c.el.classList.toggle('gagne', !!v.fini && v.score[i] >= v.score[1 - i]);
        c.el.classList.toggle('petit', petit);
        const pts = v.score[i];
        if (pts !== c.pts) {
          c.score.textContent = String(pts);
          if (c.pts !== null) { c.score.classList.remove('monte'); void c.score.offsetWidth; c.score.classList.add('monte'); }
          c.pts = pts;
        }
        const la = v.teams[i].map((pid) => room.players.find((p) => p.pid === pid) || { pid, name: nom(pid), on: false });
        for (const p of la) figs.fig(p);
        const cle = la.map((p) => p.pid + nom(p.pid) + (p.on === false)).join() + (v.team === i && !v.fini ? v.giver : '');
        if (cle === c.cle) return;
        c.cle = cle;
        c.gens.dataset.n = la.length;
        c.gens.replaceChildren(...la.map((p) => h('span', { class: 'eq-p' + (p.pid === v.giver && v.team === i && !v.fini ? ' tour' : '') + (p.on === false ? ' parti' : ''), title: nom(p.pid) }, figs.fig(p), noms ? h('span', null, nom(p.pid)) : null)));
      });
    },
    destroy: figs.destroy,
  };
}

/** Les 3 manches de Time's Up! : où on en est. */
export const manches = (rounds, k) => h('div', { class: 'eq-manches' }, rounds.map((r, i) => h('span', { class: i === k ? 'on' : i < k ? 'fait' : '' }, h('i', null, r.emoji), h('b', null, r.court))));
