// Jeux de vote en ligne : Tu préfères, C'est un 10 mais…, Qui de nous…, Opinions impopulaires, Je n'ai jamais.
import { h, setText } from '../ui.js';
import { LEVELS } from '../data/levels.js';
import { levelPicker } from '../common.js';
import { drinks, drinkPl, sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { drawNew, TV_PID, tvWho } from './kit.js';
import { monde, modeDe, rangTetes, suspects } from '../partie.js';
import { camps, regle, niveau, noteRonde, verdict } from '../vote-vue.js';
import TP from '../data/tupreferes.js';
import DIX from '../data/dix.js';
import QUI from '../data/qui.js';
import OP from '../data/opinions.js';
import JAMAIS from '../data/jamais.js';

const MODES = {
  tp: { name: 'Tu préfères', emoji: '🤔', short: 'Votez pour un camp', data: TP, levels: LEVELS.tupreferes, kicker: 'Tu préfères…', min: 2 },
  dix: { name: "C'est un 10 mais…", emoji: '💯', short: 'Notez sur 10', data: DIX, levels: LEVELS.dix, kicker: "C'est un 10 mais…", min: 2 },
  op: { name: 'Opinions impopulaires', emoji: '🗣️', short: 'D\'accord ou pas ?', data: OP, levels: LEVELS.opinions, kicker: 'Opinion impopulaire…', min: 2 },
  jamais: { name: 'Je n\'ai jamais', emoji: '🙊', short: 'Qui l\'a déjà fait ?', data: JAMAIS, levels: LEVELS.jamais, kicker: 'Je n\'ai jamais…', min: 2 },
  qui: { name: 'Qui de nous…', emoji: '👉', short: 'Désignez quelqu\'un', data: QUI, levels: LEVELS.qui, kicker: 'Qui de nous est le plus susceptible de…', min: 3 },
};

const LOCAL_ID = { tp: 'tupreferes', dix: 'dix', qui: 'qui', op: 'opinions', jamais: 'jamais' };

function makeVote(mode) {
  const M = MODES[mode];
  const binary = mode === 'tp' || mode === 'op' || mode === 'jamais';
  const textes = (it) => (mode === 'tp' ? it : mode === 'jamais' ? ['Je l\'ai déjà fait', 'Jamais'] : ['D\'accord', 'Pas d\'accord']);
  const niv = (v) => niveau(M.levels.find((l) => l.id === v.q.l) || M.levels[0], v.n);

  /** La question : une carte blanche (Tu préfères : la question est dans les camps). `note` : ma nouvelle note. */
  function carte(v) {
    const it = v.q.it, titre = mode === 'dix' ? [h('span', null, 'C\'est un'), noteRonde(typeof it === 'object' ? it.n : 10), h('span', null, 'mais…')] : mode === 'qui' ? 'Qui de nous…' : M.kicker;
    return h('div', { class: 'qcard anim vt-carte' + (mode === 'tp' ? ' seule' : ''), 'data-mode': mode }, h('span', { class: 'jn-theme' }, titre),
      mode === 'tp' ? null : h('div', { class: 'big' }, mode === 'qui' ? h('small', null, 'est le plus susceptible de') : null, typeof it === 'object' ? it.t : mode === 'op' ? `« ${it} »` : it),
      niv(v));
  }

  /** Le résultat, calculé une fois pour le téléphone et la télé. */
  function bilan(room, v, nom) {
    const joueur = (pid) => room.players.find((p) => p.pid === pid) || { pid, name: nom(pid), on: false };
    const votes = Object.entries(v.votes || {});
    if (binary) {
      const gens = [0, 1].map((i) => votes.filter(([, x]) => x === i).map(([pid]) => joueur(pid)));
      const [a, b] = gens.map((l) => l.map((p) => nom(p.pid)));
      if (mode === 'jamais') return { gens, gage: [true, false], dit: a.length ? (a.length > 1 ? `${a.length} coupables ${drinkPl(1)} !` : `${a[0]} ${drinks(1)} !`) : 'Personne ? Bande de saints !', sous: a.length ? 'Racontez !' : '' };
      if (!votes.length) return { gens, gage: [false, false], dit: 'Personne n\'a voté' };
      if (a.length === b.length) return { gens, gage: [true, true], dit: 'Égalité parfaite !', sous: `Tout le monde ${drinks(1)}.` };
      const k = a.length < b.length ? 0 : 1, min = [a, b][k];
      return min.length ? { gens, gage: [k === 0, k === 1], dit: `La minorité ${drinks(1)} !`, sous: 'Et elle se justifie.' } : { gens, gage: [false, false], dit: 'Unanimité !', sous: 'Pas de minorité cette fois.' };
    }
    if (mode === 'dix') {
      const liste = votes.map(([pid, x]) => ({ p: joueur(pid), x })).sort((x, y) => y.x - x.x);
      return { liste, moyenne: liste.reduce((t, x) => t + x.x, 0) / (liste.length || 1) };
    }
    const par = {};
    for (const [qui, cible] of votes) (par[cible] = par[cible] || []).push(nom(qui));
    const rang = Object.entries(par).sort((x, y) => y[1].length - x[1].length), max = rang.length ? rang[0][1].length : 0;
    const tete = rang.filter((x) => x[1].length === max).map((x) => x[0]);
    return { par, rang, max, tete, dit: !max ? 'Personne n\'a voté' : tete.length > 1 ? 'Égalité !' : `${nom(tete[0])} ${drinks(max)} !`, sous: tete.length > 1 ? tete.map(nom).join(', ') : '' };
  }
  const virgule = (x) => x.toFixed(1).replace('.', ',');
  const extremes = (l, nom) => (l.length > 1 && l[0].x !== l[l.length - 1].x ? `La plus haute : ${nom(l[0].p.pid)}. La plus basse : ${nom(l[l.length - 1].p.pid)}.` : '');
  /** La rangée de Qui de nous : on touche quelqu'un ; au résultat, les voix de chacun et le tampon du plus désigné. */
  const rangee = (room, v, b) => room.players.filter((p) => p.on || (b && b.par[p.pid])).map((p) => {
    if (!b) return { p, cls: v.mine === p.pid ? 'vise' : '' };
    const n = (b.par[p.pid] || []).length, top = n > 0 && n === b.max;
    return { p, dessous: n ? n + ' voix' : ' ', cls: top ? 'sorti' : n ? '' : 'autre', tampon: top ? sip(b.tete.length > 1 ? 1 : b.max) : '' };
  });
  const validLevels = (ls) => (Array.isArray(ls) ? ls.filter((l) => M.levels.some((x) => x.id === l)) : []);

  function next(s) {
    s.q = drawNew(s, s.key, s.all);
    s.n++;
    s.votes = {};
    s.phase = 'vote';
  }
  const activePids = (room) => room.players.filter((p) => p.on).map((p) => p.pid);
  const allVoted = (room, s) => activePids(room).every((pid) => s.votes[pid] != null);

  return {
    id: 'vote-' + mode,
    name: M.name,
    short: M.short,
    emoji: M.emoji,
    minPlayers: M.min,
    neuf: true,
    sansScore: true, // on ne compte pas de points : la télé n'affiche pas le classement
    defaults: { levels: [M.levels[0].id] },

    settingsForm(st, set) {
      const sel = new Set(validLevels(st.levels));
      if (!sel.size) sel.add(M.levels[0].id);
      set({ levels: [...sel] });
      return h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Niveaux d\'intensité'), levelPicker(M.levels, sel, (s) => set({ levels: [...s] })));
    },

    init(room, st) {
      const lv = validLevels(st.levels);
      const lvs = lv.length ? lv : [M.levels[0].id];
      const all = lvs.flatMap((l) => (M.data[l] || []).map((it) => ({ l, it })));
      // Même clé que la version locale (cartes.js) : les cartes déjà vues sont partagées.
      const s = { all, key: LOCAL_ID[mode] + ':' + lvs.slice().sort().join(','), q: null, n: 0, votes: {}, phase: 'vote' };
      next(s);
      return s;
    },

    action(room, s, pid, a) {
      if (a.type === 'vote' && s.phase === 'vote') {
        let v = a.v;
        if (binary && v !== 0 && v !== 1) return false;
        if (mode === 'dix' && !(Number.isInteger(v) && v >= 0 && v <= 10)) return false;
        if (mode === 'qui' && !room.players.some((p) => p.pid === v)) return false;
        s.votes[pid] = v;
        if (allVoted(room, s)) s.phase = 'results';
        return true;
      }
      if (a.type === 'reveal' && pid === room.host && s.phase === 'vote') { s.phase = 'results'; return true; }
      if (a.type === 'next' && pid === room.host) { next(s); return true; }
      return false;
    },

    onLeave(room, s) {
      if (s.phase === 'vote' && Object.keys(s.votes).length && allVoted(room, s)) s.phase = 'results';
    },

    view(room, s, pid) {
      return {
        phase: s.phase, q: s.q, n: s.n,
        mine: (s.votes[pid] != null ? s.votes[pid] : null),
        voted: Object.keys(s.votes),
        votes: s.phase === 'results' ? s.votes : null,
      };
    },

    // Écran télé : la question, qui a voté (sans dire quoi), puis tout le monde rejoint son camp.
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) {
      const tete = h('div'), scene = h('div', { class: 'vt-scene' }), bas = h('div', { class: 'vt-bas' });
      const who = tvWho(), status = h('p', { class: 'tv-status' });
      const ecran = h('div', { class: 'vt-tv', 'data-mode': mode }, tete, scene, bas);
      root.append(ecran);
      const cote = binary ? camps(mode, g.nameOf, { grand: true }) : null, rang = mode === 'qui' ? suspects() : null;
      let regl = null, lastN = -1, lastPhase = null;
      if (cote || rang) scene.append((cote || rang).el);
      const vide = () => { if (regl) { regl.destroy(); regl = null; } };
      return {
        update(room, v) {
          const fresh = v.n !== lastN, fini = v.phase === 'results', change = fresh || v.phase !== lastPhase;
          if (fresh) { tete.replaceChildren(carte(v)); sfx.swoosh(); }
          ecran.classList.toggle('fini', fini);
          const b = fini ? bilan(room, v, g.nameOf) : null;
          if (cote) cote.maj({ cle: v.n, textes: textes(v.q.it), fini, mien: null, gens: b ? b.gens : [[], []], gage: b ? b.gage : [], tampon: sip(1) });
          if (rang) rang.maj(rangee(room, v, b).map((x) => (b ? x : { ...x, dessous: v.voted.includes(x.p.pid) ? 'a voté ✓' : ' ' })));
          if (mode === 'dix' && change) { vide(); regl = regle(b ? b.liste : [], b ? b.moyenne : -9, g.nameOf, { grand: true }); scene.replaceChildren(regl.el); }
          if (!fini) {
            if (change) bas.replaceChildren(...(rang ? [status] : [who.el, status]));
            who.set(room, v.voted);
            const la = room.players.filter((p) => p.on);
            setText(status, `${rang ? 'Votez en secret sur vos téléphones' : mode === 'dix' ? 'Donnez votre nouvelle note sur vos téléphones' : 'Choisissez votre camp sur vos téléphones'} : ${la.filter((p) => v.voted.includes(p.pid)).length}/${la.length} ont voté`);
          } else if (change) {
            bas.replaceChildren(mode === 'dix' ? (b.liste.length ? h('div', { class: 'vt-moy' }, h('span', null, 'Note moyenne'), h('b', null, virgule(b.moyenne)), h('span', null, '/ 10'), h('small', null, extremes(b.liste, g.nameOf))) : verdict('Personne n\'a voté')) : verdict(b.dit, b.sous));
            sfx.end();
          }
          lastN = v.n; lastPhase = v.phase;
        },
        destroy() { vide(); if (cote) cote.destroy(); if (rang) rang.destroy(); },
      };
    },

    mount(root, g) {
      const cardSlot = h('div'), scene = h('div', { class: 'vt-scene' }), dit = h('div', { class: 'vt-bas' }), dock = h('div', { class: 'host-dock' });
      const rangs = rangTetes(), status = h('p', { class: 'status-line' });
      rangs.el.append(status);
      const jn = monde('online', h('div', { class: 'vt', 'data-mode': mode }, cardSlot, scene, dit, rangs.el), g.isHost ? dock : null);
      root.append(jn);
      const cote = binary ? camps(mode, g.nameOf) : null, rang = mode === 'qui' ? suspects() : null;
      if (cote || rang) scene.append((cote || rang).el);
      const par = h('div', { class: 'vt-par' });
      if (rang) scene.append(par);
      let regl = null, notes = null, lastN = -1, lastPhase = null;
      const voter = (x) => { g.send({ type: 'vote', v: x }); sfx.pop(); buzz(15); };
      const vide = () => { if (regl) { regl.destroy(); regl = null; } };
      const bouton = (texte, type, cls) => h('button', { class: 'btn ' + cls, onclick: () => g.send({ type }) }, texte);

      return {
        update(room, v) {
          jn.dataset.m = modeDe(room);
          const fresh = v.n !== lastN, fini = v.phase === 'results', change = fresh || v.phase !== lastPhase;
          if (fresh) cardSlot.replaceChildren(carte(v));
          const b = fini ? bilan(room, v, g.nameOf) : null;
          const moi = room.players.find((p) => p.pid === g.me);
          // Camps, rangée et notes sont gardés : un appui en cours n'est jamais perdu quand un autre joueur vote.
          if (cote) cote.maj({ cle: v.n, textes: textes(v.q.it), fini, mien: v.mine, gens: b ? b.gens : [0, 1].map((i) => (v.mine === i && moi ? [moi] : [])), gage: b ? b.gage : [], tampon: sip(1) }, voter);
          if (rang) rang.maj(rangee(room, v, b), fini ? null : voter);
          if (mode === 'dix') {
            if (change && !fini) {
              vide();
              notes = Array.from({ length: 11 }, (_, i) => h('button', { class: 'vt-n', style: { '--k': i }, onclick: () => voter(i) }, String(i)));
              scene.replaceChildren(h('p', { class: 'vt-invite' }, 'Ta nouvelle note'), h('div', { class: 'vt-notes' }, notes));
            } else if (change) { vide(); regl = regle(b.liste, b.liste.length ? b.moyenne : -9, g.nameOf); scene.replaceChildren(regl.el); }
            if (!fini) notes.forEach((e, i) => { e.classList.toggle('on', v.mine === i); e.setAttribute('aria-pressed', String(v.mine === i)); });
          }
          if (change) {
            dit.replaceChildren(...(!fini ? (rang ? [h('p', { class: 'vt-invite' }, 'Touche quelqu\'un, le vote est secret')] : [])
              : mode === 'dix' ? (b.liste.length ? [h('div', { class: 'vt-moy' }, h('span', null, 'Note moyenne'), h('b', null, virgule(b.moyenne)), h('span', null, '/ 10'), h('small', null, extremes(b.liste, g.nameOf))),
                h('div', { class: 'vt-liste' }, b.liste.map((x) => h('span', null, h('span', null, g.nameOf(x.p.pid)), h('b', null, String(x.x)))))] : [verdict('Personne n\'a voté')])
                : [verdict(b.dit, b.sous)]));
            if (rang) par.replaceChildren(...(b ? b.rang.map(([pid, l]) => h('p', null, h('b', null, g.nameOf(pid)), ` désigné par ${l.join(', ')}`)) : []));
            rangs.el.hidden = fini && g.isHost;
            for (const e of rangs.el.querySelectorAll('.jn-tete')) e.hidden = fini;
            if (g.isHost) dock.replaceChildren(...(fini ? [bouton('Question suivante', 'next', 'btn-primary btn-big'), bouton('Changer de jeu', 'lobby:end', 'btn-ghost btn-sm')] : [bouton('Révéler sans attendre', 'reveal', 'btn-ghost')]));
          }
          if (!fini) {
            rangs.set(room, v.voted);
            const la = room.players.filter((p) => p.on), manque = la.filter((p) => !v.voted.includes(p.pid));
            setText(status, v.mine != null && manque.length && manque.length <= 2 ? `On attend ${manque.map((p) => p.name).join(' et ')}` : `${la.length - manque.length}/${la.length} ont voté`);
          } else if (change && !g.isHost) setText(status, 'L\'hôte passe à la question suivante…');
          if (fini && lastPhase === 'vote') { sfx.end(); buzz(40); }
          lastN = v.n; lastPhase = v.phase;
        },
        destroy() { vide(); rangs.destroy(); if (cote) cote.destroy(); if (rang) rang.destroy(); },
      };
    },
  };
}

export const voteTP = makeVote('tp');
export const voteDix = makeVote('dix');
export const voteQui = makeVote('qui');
export const voteOp = makeVote('op');
export const voteJamais = makeVote('jamais');
