// Jeux de vote en ligne : Tu préfères, C'est un 10 mais…, Qui de nous…
import { h, setText } from '../ui.js';
import { gameColors } from '../themes.js';
import { LEVELS } from '../data/levels.js';
import { levelPicker } from '../common.js';
import { drinks, drinkPl } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { drawNew, TV_PID, tvWho, tvBars, tvSay } from './kit.js';
import TP from '../data/tupreferes.js';
import DIX from '../data/dix.js';
import QUI from '../data/qui.js';
import OP from '../data/opinions.js';
import JAMAIS from '../data/jamais.js';

const MODES = {
  tp: { name: 'Tu préfères', emoji: '🤔', short: 'Votez pour un camp', data: TP, levels: LEVELS.tupreferes, kicker: 'Tu préfères…', min: 2, colors: ['#7c5cff', '#2ec5ff'] },
  dix: { name: "C'est un 10 mais…", emoji: '💯', short: 'Notez sur 10', data: DIX, levels: LEVELS.dix, kicker: "C'est un 10 mais…", min: 2, colors: ['#ff3d6e', '#ffc93c'] },
  op: { name: 'Opinions impopulaires', emoji: '🗣️', short: 'D\'accord ou pas ?', data: OP, levels: LEVELS.opinions, kicker: 'Opinion impopulaire…', min: 2, colors: ['#ee0979', '#ff6a00'] },
  jamais: { name: 'Je n\'ai jamais', emoji: '🙊', short: 'Qui l\'a déjà fait ?', data: JAMAIS, levels: LEVELS.jamais, kicker: 'Je n\'ai jamais…', min: 2, colors: ['#ff4d8d', '#ff9a5a'] },
  qui: { name: 'Qui de nous…', emoji: '👉', short: 'Désignez quelqu\'un', data: QUI, levels: LEVELS.qui, kicker: 'Qui de nous est le plus susceptible de…', min: 3, colors: ['#00b39b', '#5a6cff'] },
};

const LOCAL_ID = { tp: 'tupreferes', dix: 'dix', qui: 'qui', op: 'opinions', jamais: 'jamais' };

function makeVote(mode) {
  const M = MODES[mode];
  const binary = mode === 'tp' || mode === 'op' || mode === 'jamais';
  const optLabel = (it, i) => (mode === 'tp' ? it[i] : mode === 'jamais' ? (i === 0 ? '🙋 Je l\'ai déjà fait' : '🙅 Jamais') : (i === 0 ? '👍 D\'accord' : '👎 Pas d\'accord'));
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
        mine: s.votes[pid] ?? null,
        voted: Object.keys(s.votes),
        votes: s.phase === 'results' ? s.votes : null,
      };
    },

    // Écran télé : la question en grand, qui a voté (sans dire quoi), puis les résultats qui s'allongent.
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) {
      const [c1, c2] = gameColors('mode-' + mode, M.colors);
      const bar = h('div', { class: 'tv-bar' });
      const cardSlot = h('div');
      const resSlot = h('div', { class: 'tv-fill' });
      const who = tvWho();
      const status = h('p', { class: 'tv-status' });
      root.append(bar, cardSlot, resSlot, who.el, status);
      let sides = null, lastN = -1, lastPhase = null;
      const kicker = (v) => (mode === 'dix' && typeof v.q.it === 'object' ? `C'est un ${v.q.it.n} mais…` : M.kicker);
      function buildCard(v) {
        const lvl = M.levels.find((l) => l.id === v.q.l) || M.levels[0];
        sides = binary ? [0, 1].map((i) => h('div', { class: 'tv-side' }, h('div', { class: 't' }, optLabel(v.q.it, i)), h('div', { class: 'res' }))) : null;
        cardSlot.replaceChildren(h('div', { class: 'tv-card', style: { '--g1': c1, '--g2': c2 } },
          h('div', { class: 'kicker' }, kicker(v)),
          mode === 'tp' ? null : h('div', { class: 'q' }, typeof v.q.it === 'object' ? v.q.it.t : (mode === 'op' ? `« ${v.q.it} »` : v.q.it)),
          sides ? h('div', { class: 'tv-vs' }, sides[0], h('div', { class: 'or' }, 'OU'), sides[1]) : null,
          h('div', { class: 'foot' }, `${lvl.emoji} ${lvl.name} · Question n°${v.n}`)));
      }
      function results(v) {
        const votes = Object.entries(v.votes || {});
        const total = votes.length;
        if (binary) {
          const names = [0, 1].map((i) => votes.filter(([, x]) => x === i).map(([pid]) => g.nameOf(pid)));
          names.forEach((list, i) => {
            const fill = h('i');
            sides[i].classList.toggle('win', list.length > names[1 - i].length);
            sides[i].classList.toggle('lose', list.length < names[1 - i].length);
            sides[i].querySelector('.res').replaceChildren(h('b', null, Math.round((list.length / Math.max(1, total)) * 100) + ' %'),
              h('span', { class: 'bar' }, fill), h('span', { class: 'names' }, list.join(', ') || '—'));
            requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = (list.length / Math.max(1, total)) * 100 + '%'; }));
          });
          const [a, b] = names;
          let verdict;
          if (mode === 'jamais') verdict = a.length ? `${a.join(', ')} ${a.length > 1 ? drinkPl(1) : drinks(1)} ! 🍹 Racontez !` : 'Personne ? Bande de saints 😇';
          else if (a.length === b.length) verdict = 'Égalité parfaite ! Tout le monde trinque 🥂';
          else { const min = a.length < b.length ? a : b; verdict = min.length ? `La minorité (${min.join(', ')}) ${drinks(1)} !` : 'Unanimité ! 🤝'; }
          const say = tvSay(); say.set(verdict);
          resSlot.replaceChildren(say.el);
        } else if (mode === 'dix') {
          const list = votes.map(([pid, x]) => ({ name: g.nameOf(pid), x })).sort((x, y) => y.x - x.x);
          const avg = list.reduce((t, x) => t + x.x, 0) / (list.length || 1);
          const hi = list[0], lo = list[list.length - 1];
          resSlot.replaceChildren(h('div', { class: 'tv-avg' }, h('span', null, 'Note moyenne'), h('b', null, list.length ? avg.toFixed(1).replace('.', ',') : '—'), h('span', null, '/ 10')),
            h('div', { class: 'tv-results' }, list.map((x) => h('span', { class: 'tv-res' }, `${x.name} · ${x.x}/10`))),
            list.length > 1 && hi.x !== lo.x ? h('p', { class: 'tv-status' }, `😇 Plus indulgent : ${hi.name} · 😈 Plus sévère : ${lo.name}`) : null);
        } else {
          const counts = {};
          for (const [voter, target] of votes) (counts[target] = counts[target] || []).push(g.nameOf(voter));
          const ranked = Object.entries(counts).sort((x, y) => y[1].length - x[1].length);
          const topV = ranked[0];
          const tie = ranked[1] && ranked[1][1].length === topV[1].length;
          const say = tvSay(); say.set(!topV ? 'Personne n\'a voté' : tie ? '🤝 Égalité !' : `👉 ${g.nameOf(topV[0])} ${drinks(topV[1].length)} !`);
          resSlot.replaceChildren(say.el, tvBars(ranked.map(([pid, voters], i) => ({ label: g.nameOf(pid), n: voters.length, names: ['par ' + voters.join(', ')], win: i === 0 && !tie })), total));
        }
      }
      return {
        update(room, v) {
          const fresh = v.n !== lastN;
          if (fresh) { buildCard(v); lastN = v.n; resSlot.replaceChildren(); sfx.swoosh(); }
          const active = room.players.filter((p) => p.on);
          bar.replaceChildren(h('span', { class: 'pill' }, `${M.emoji} ${M.name}`), h('div', { class: 'grow' }), h('span', { class: 'pill' }, v.phase === 'vote' ? `🗳️ ${v.voted.length}/${active.length} votes` : '📊 Résultats'));
          if (v.phase === 'vote') {
            who.el.classList.remove('hidden');
            who.set(room, v.voted);
            setText(status, mode === 'qui' ? '📱 Votez en secret sur vos téléphones : qui de vous ?' : mode === 'dix' ? '📱 Donnez votre nouvelle note sur vos téléphones' : '📱 Votez sur vos téléphones !');
            if (!fresh && lastPhase !== 'vote') { buildCard(v); resSlot.replaceChildren(); }
          } else {
            who.el.classList.add('hidden');
            status.textContent = '';
            if (lastPhase !== 'results' || fresh) { results(v); sfx.end(); }
          }
          lastPhase = v.phase;
        },
        destroy() {},
      };
    },

    mount(root, g) {
      const cardSlot = h('div');
      const voteSlot = h('div', { class: 'col' });
      const status = h('p', { class: 'status-line' });
      const hostSlot = h('div', { class: 'col' });
      root.append(cardSlot, voteSlot, status, hostSlot);
      let lastN = -1, lastPhase = null, lastSig = null;

      function renderCard(v) {
        const lvl = M.levels.find((l) => l.id === v.q.l) || M.levels[0];
        const card = h('div', { class: 'qcard anim', style: { '--g1': gameColors('mode-' + mode, M.colors)[0], '--g2': gameColors('mode-' + mode, M.colors)[1], minHeight: '0', padding: '22px 18px' } },
          h('span', { class: 'badge lvl' }, `${lvl.emoji} ${lvl.name}`),
          h('span', { class: 'count' }, `#${v.n}`),
          h('div', { class: 'kicker', style: { marginTop: '14px' } }, mode === 'dix' && typeof v.q.it === 'object' ? `C'est un ${v.q.it.n} mais…` : M.kicker),
          mode === 'tp' ? null : h('div', { class: 'big' }, typeof v.q.it === 'object' ? v.q.it.t : (mode === 'op' ? `« ${v.q.it} »` : v.q.it)),
          binary ? h('div', { class: 'tp', 'data-slot': 'tp' }) : null);
        cardSlot.replaceChildren(card);
      }

      function voteUI(room, v) {
        const sendVote = (val) => { g.send({ type: 'vote', v: val }); sfx.pop(); buzz(15); };
        if (binary) {
          const slot = cardSlot.querySelector('[data-slot=tp]');
          const opt = (i) => h('button', {
            class: 'tp-opt' + (v.mine === i ? ' sel' : (v.mine != null ? ' dim' : '')),
            onclick: v.phase === 'vote' ? () => sendVote(i) : null,
          }, optLabel(v.q.it, i));
          if (v.phase === 'vote') slot.replaceChildren(opt(0), h('div', { class: 'tp-or' }, 'OU'), opt(1));
          else {
            const votes = Object.entries(v.votes);
            const total = votes.length || 1;
            const side = (i) => votes.filter(([, x]) => x === i).map(([pid]) => g.nameOf(pid));
            const a = side(0), b = side(1);
            const bar = (i, names) => h('div', { class: 'bar-res' },
              h('div', { class: 'lbl' }, h('span', null, optLabel(v.q.it, i)), h('span', null, Math.round(names.length / total * 100) + '%')),
              h('div', { class: 'bar' }, h('i', { style: { width: (names.length / total * 100) + '%' } })),
              h('div', { class: 'names' }, names.join(', ') || '—'));
            let verdict;
            if (mode === 'jamais') verdict = a.length ? `${a.join(', ')} ${a.length > 1 ? drinkPl(1) : drinks(1)} ! 🍹 Racontez !` : 'Personne ? Bande de saints 😇';
            else if (a.length === b.length) verdict = 'Égalité parfaite ! Tout le monde trinque 🥂';
            else { const min = a.length < b.length ? a : b; verdict = min.length ? `La minorité (${min.join(', ')}) ${drinks(1)} !` : 'Unanimité ! 🤝'; }
            slot.replaceChildren(bar(0, a), bar(1, b), h('div', { class: 'foot' }, verdict));
          }
          voteSlot.replaceChildren();
        } else if (mode === 'dix') {
          if (v.phase === 'vote') {
            voteSlot.replaceChildren(h('p', { class: 'muted small center' }, 'Ta nouvelle note :'),
              h('div', { class: 'vote-grid nums' }, Array.from({ length: 11 }, (_, i) => h('button', { class: v.mine === i ? 'on' : '', onclick: () => sendVote(i), style: { background: v.mine === i ? '#fff' : 'var(--card2)' } }, String(i)))));
          } else {
            const votes = Object.entries(v.votes).map(([pid, x]) => ({ name: g.nameOf(pid), x })).sort((a, b) => b.x - a.x);
            const avg = votes.reduce((s, x) => s + x.x, 0) / (votes.length || 1);
            const hi = votes[0], lo = votes[votes.length - 1];
            voteSlot.replaceChildren(h('div', { class: 'panel center col' },
              h('p', { class: 'muted' }, 'Note moyenne'),
              h('div', { class: 'letter-big', style: { fontSize: '72px' } }, avg.toFixed(1).replace('.', ',')),
              h('div', { class: 'scoreboard' }, votes.map((x) => h('div', { class: 'score-row' }, h('span', { class: 'n' }, x.name), h('span', { class: 's' }, x.x + '/10')))),
              votes.length > 1 && hi.x !== lo.x ? h('p', { class: 'small' }, `😇 Plus indulgent : ${hi.name} · 😈 Plus sévère : ${lo.name}`) : null));
          }
        } else if (mode === 'qui') {
          if (v.phase === 'vote') {
            voteSlot.replaceChildren(h('p', { class: 'muted small center' }, 'Désigne quelqu\'un (vote secret) :'),
              h('div', { class: 'vote-grid' }, room.players.filter((p) => p.on).map((p) => h('button', { class: v.mine === p.pid ? 'on' : '', style: { background: v.mine === p.pid ? '#fff' : 'var(--card2)' }, onclick: () => sendVote(p.pid) }, p.name + (p.pid === g.me ? ' (moi)' : '')))));
          } else {
            const counts = {};
            for (const [voter, target] of Object.entries(v.votes)) (counts[target] = counts[target] || []).push(g.nameOf(voter));
            const ranked = Object.entries(counts).sort((a, b) => b[1].length - a[1].length);
            const total = Object.keys(v.votes).length || 1;
            const top = ranked[0];
            const tie = ranked[1] && ranked[1][1].length === top[1].length;
            voteSlot.replaceChildren(h('div', { class: 'panel col' },
              top ? h('h3', { class: 'center' }, tie ? '🤝 Égalité !' : `👉 ${g.nameOf(top[0])} !`) : null,
              ranked.map(([pid, voters]) => h('div', { class: 'bar-res' },
                h('div', { class: 'lbl' }, h('span', null, g.nameOf(pid)), h('span', null, voters.length)),
                h('div', { class: 'bar' }, h('i', { style: { width: (voters.length / total * 100) + '%', background: 'linear-gradient(90deg,#00b39b,#5a6cff)' } })),
                h('div', { class: 'names muted' }, 'par ' + voters.join(', ')))),
              top && !tie ? h('p', { class: 'center small' }, `${g.nameOf(top[0])} ${drinks(top[1].length)} !`) : null));
          }
        }
      }

      return {
        update(room, v) {
          const fresh = v.n !== lastN;
          if (fresh) { renderCard(v); lastN = v.n; }
          // Boutons refaits seulement si ce qu'ils montrent change (pas à chaque vote des autres : un appui en cours
          // sur un bouton recréé était perdu).
          const sig = [v.n, v.phase, v.mine, v.phase === 'vote' ? (mode === 'qui' ? room.players.filter((p) => p.on).map((p) => p.pid + p.name) : '') : JSON.stringify(v.votes)].join('|');
          if (fresh || sig !== lastSig) voteUI(room, v);
          lastSig = sig;
          const active = room.players.filter((p) => p.on);
          if (v.phase === 'vote') {
            const missing = active.filter((p) => !v.voted.includes(p.pid)).map((p) => p.name);
            setText(status, `🗳️ ${v.voted.length}/${active.length} ont voté` + (missing.length && missing.length <= 4 ? ` · on attend ${missing.join(', ')}` : ''));
          } else status.textContent = '';
          if (v.phase === 'results' && lastPhase === 'vote') { sfx.end(); buzz(40); }
          lastPhase = v.phase;
          if (g.isHost) {
            hostSlot.replaceChildren(
              v.phase === 'vote'
                ? h('button', { class: 'btn btn-soft btn-block', onclick: () => g.send({ type: 'reveal' }) }, '👀 Révéler sans attendre')
                : h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) }, 'Question suivante →'),
              h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'lobby:end' }) }, '🎮 Changer de jeu'));
          } else {
            hostSlot.replaceChildren(v.phase === 'results' ? h('p', { class: 'status-line' }, '⏳ L\'hôte passe à la question suivante…') : null);
          }
        },
        destroy() {},
      };
    },
  };
}

export const voteTP = makeVote('tp');
export const voteDix = makeVote('dix');
export const voteQui = makeVote('qui');
export const voteOp = makeVote('op');
export const voteJamais = makeVote('jamais');
