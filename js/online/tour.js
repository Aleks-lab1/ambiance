// Jeux en ligne « chacun son tour » : Pour ou contre, 3 en 5 secondes, Deux vérités un mensonge.
import { h, uid, shuffle, seg, setText } from '../ui.js';
import { gameColors } from '../themes.js';
import { levelPicker } from '../common.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, oups, nextOn, playerOf, card, endScreen, timerPill, actBtn, drawNew, TV_PID, tvTurn, tvSay, tvStage, tvTimer, tvWho, cote } from './kit.js';
import { monde, modeDe, rangTetes, remplir, liste } from '../partie.js';
import { scene } from '../defi-vue.js';
import { anecdotes, vides } from '../troupeau-vue.js';
import DEBATS from '../data/debats.js';
import CINQ from '../data/cinq.js';
import DEUX from '../data/deuxverites.js';

const DEUX_LEVELS = [
  { id: 'soft', name: 'Classique', emoji: '🙂', desc: 'Des thèmes pour tout le monde.' },
  { id: 'hot', name: 'Hot', emoji: '🔥', desc: 'Vie amoureuse et coquine, réservé aux adultes.', adult: true },
];

function levelsForm(levels, st, set) {
  const sel = new Set((st.levels || []).filter((l) => levels.some((x) => x.id === l)));
  if (!sel.size) sel.add(levels[0].id);
  set({ levels: [...sel] });
  return h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Niveaux'), levelPicker(levels, sel, (x) => set({ levels: [...x] })));
}
const lvOf = (data, levels) => (levels && levels.length ? levels : Object.keys(data)).slice().sort();
const flat = (data, levels) => lvOf(data, levels).flatMap((l) => data[l] || []);
const name = (g, pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
const roundsForm = (st, set, label = 'Nombre de tours') => h('label', { class: 'field' }, label, seg([5, 10, 15].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));

// =====================================================================
// POUR OU CONTRE
// =====================================================================
export const debatsOnline = {
  id: 'debats', name: 'Pour ou contre', short: 'Deux joueurs débattent, les autres votent', emoji: '🎤', minPlayers: 3,
  defaults: { time: 45, rounds: 5 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Temps de parole', seg([30, 45, 60].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
      roundsForm(st, set, 'Nombre de débats'));
  },
  init(room, st) {
    const s = { gid: uid(), st, order: shuffle(activePids(room)), i: -1, round: 0 };
    nextDebate(room, s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'done' && ((s.phase === 'pour' && pid === s.pour) || (s.phase === 'contre' && pid === s.contre))) { advance(room, s); return true; }
    if (a.type === 'vote' && s.phase === 'vote' && pid !== s.pour && pid !== s.contre && (a.v === 0 || a.v === 1)) {
      s.votes[pid] = a.v;
      if (judges(room, s).every((p) => s.votes[p] != null)) result(room, s);
      return true;
    }
    if (a.type === 'skip' && pid === room.host && s.phase !== 'result') { advance(room, s); return true; }
    if (a.type === 'next' && pid === room.host && s.phase === 'result') { nextDebate(room, s); return true; }
    return false;
  },
  tick(room, s) { if ((s.phase === 'pour' || s.phase === 'contre') && Date.now() >= s.deadline) { advance(room, s); return true; } return false; },
  onLeave(room, s) { if (s.phase === 'vote' && judges(room, s).every((p) => s.votes[p] != null)) result(room, s); },
  view(room, s, pid) {
    return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, topic: s.topic, pour: s.pour, contre: s.contre, deadline: s.deadline, mine: (s.votes[pid] != null ? s.votes[pid] : null), voted: Object.keys(s.votes), votes: s.phase === 'result' ? s.votes : null, winner: s.winner };
  },
  // Écran télé : le sujet en grand, le POUR et le CONTRE face à face, l'orateur qui a la parole et son chrono.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const colors = gameColors('debats', ['#f857a6', '#ff5858']);
    const bar = h('div', { class: 'tv-bar' });
    const cardSlot = h('div');
    const sides = [h('div', { class: 'tv-side tv-pour' }), h('div', { class: 'tv-side tv-contre' })];
    const say = tvSay();
    const who = tvWho();
    const res = h('div');
    const tm = tvTimer(g);
    const st = tvStage(root, bar, cardSlot, h('div', { class: 'tv-vs tv-debate' }, sides[0], h('div', { class: 'or' }, 'VS'), sides[1]), say.el, who.el, res);
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { tm.set(0); lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`;
        tm.set(v.phase === 'pour' || v.phase === 'contre' ? v.deadline : 0);
        bar.replaceChildren(h('span', { class: 'pill' }, `🎤 Débat ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), tm.el);
        if (cardSlot.dataset.k !== v.gid + ':' + v.round) {
          cardSlot.dataset.k = v.gid + ':' + v.round;
          cardSlot.replaceChildren(h('div', { class: 'tv-card', style: { '--g1': colors[0], '--g2': colors[1] } }, h('div', { class: 'kicker' }, 'Le sujet'), h('div', { class: 'q' }, v.topic)));
        }
        const n = v.votes ? [0, 1].map((i) => Object.values(v.votes).filter((x) => x === i).length) : null;
        [v.pour, v.contre].forEach((p, i) => {
          sides[i].classList.toggle('on', v.phase === (i ? 'contre' : 'pour'));
          sides[i].classList.toggle('win', v.phase === 'result' && v.winner === p);
          sides[i].classList.toggle('lose', v.phase === 'result' && v.winner != null && v.winner !== p);
          sides[i].replaceChildren(h('div', { class: 'k' }, i ? '🔴 CONTRE' : '🟢 POUR'), h('div', { class: 't' }, g.nameOf(p)),
            n ? h('div', { class: 'k' }, `${n[i]} vote${n[i] > 1 ? 's' : ''}`) : null);
        });
        if (v.phase === 'pour' || v.phase === 'contre') say.set(`🎙️ ${g.nameOf(v.phase === 'pour' ? v.pour : v.contre)} défend le ${v.phase.toUpperCase()} !`);
        else if (v.phase === 'vote') say.set('🗳️ Votez sur vos téléphones : qui a été le plus convaincant ?');
        else {
          const loser = v.winner == null ? null : (v.winner === v.pour ? v.contre : v.pour);
          say.set(v.winner == null ? '🤝 Égalité !' : `🏆 ${g.nameOf(v.winner)} remporte le débat ! ${g.nameOf(loser)} prend ${sip(1)}.`);
        }
        who.el.classList.toggle('hidden', v.phase !== 'vote');
        if (v.phase === 'vote') who.set(r, v.voted, [v.pour, v.contre]);
        if (key !== lastKey) { if (v.phase === 'result') sfx.end(); else sfx.go(); }
        lastKey = key;
      },
      destroy() { tm.stop(); },
    };
  },
  mount(root, g) {
    const colors = gameColors('debats', ['#f857a6', '#ff5858']);
    const main = h('div', { class: 'col' });
    const tp = timerPill(g);
    root.append(main);
    let lastKey = null;
    return {
      update(r, v) {
        if (v.phase === 'end') { tp.set(0); main.replaceChildren(...endScreen(r, g)); lastKey = 'end'; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`;
        tp.set(v.phase === 'pour' || v.phase === 'contre' ? v.deadline : 0);
        const speaker = v.phase === 'pour' ? v.pour : v.phase === 'contre' ? v.contre : null;
        const parts = [
          h('div', { class: 'row' }, h('span', { class: 'pill' }, `🎤 ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), tp.el),
          card(colors, 'Le sujet', v.topic,
            h('div', { class: 'debate-sides' }, h('span', { class: 'side pour' + (v.phase === 'pour' ? ' on' : '') }, `🟢 POUR : ${name(g, v.pour)}`), h('span', { class: 'side contre' + (v.phase === 'contre' ? ' on' : '') }, `🔴 CONTRE : ${name(g, v.contre)}`))),
        ];
        if (speaker) {
          parts.push(h('h2', { class: 'center' }, speaker === g.me ? `🎙️ À toi : défends le ${v.phase.toUpperCase()} !` : `🎙️ ${g.nameOf(speaker)} défend le ${v.phase.toUpperCase()}`));
          if (speaker === g.me) parts.push(actBtn(g, '✋ J\'ai fini', 'done', 'btn-primary'));
        } else if (v.phase === 'vote') {
          if (g.me === v.pour || g.me === v.contre) parts.push(h('p', { class: 'center' }, '🤞 Les autres votent pour le plus convaincant…'));
          else parts.push(h('p', { class: 'center muted' }, 'Qui a été le plus convaincant ?'), h('div', { class: 'answer-btns' },
            h('button', { class: 'btn btn-big ' + (v.mine === 0 ? 'btn-ok' : 'btn-soft'), onclick: () => { g.send({ type: 'vote', v: 0 }); sfx.pop(); } }, `🟢 ${name(g, v.pour)}`),
            h('button', { class: 'btn btn-big ' + (v.mine === 1 ? 'btn-bad' : 'btn-soft'), onclick: () => { g.send({ type: 'vote', v: 1 }); sfx.pop(); } }, `🔴 ${name(g, v.contre)}`)));
          parts.push(h('p', { class: 'status-line' }, `🗳️ ${v.voted.length} vote${v.voted.length > 1 ? 's' : ''}`));
        } else if (v.phase === 'result') {
          const n0 = Object.values(v.votes).filter((x) => x === 0).length, n1 = Object.values(v.votes).filter((x) => x === 1).length;
          const loser = v.winner == null ? null : (v.winner === v.pour ? v.contre : v.pour);
          parts.push(h('div', { class: 'panel center col' },
            h('h3', null, v.winner == null ? '🤝 Égalité !' : `🏆 ${name(g, v.winner)} remporte le débat !`),
            h('p', null, `🟢 ${n0} vote${n0 > 1 ? 's' : ''} · 🔴 ${n1} vote${n1 > 1 ? 's' : ''}`),
            loser ? h('p', { class: 'small' }, `Perdant : ${name(g, loser)} → ${sip(1)} !`) : null));
          parts.push(g.isHost ? actBtn(g, 'Débat suivant →', 'next', 'btn-primary btn-big') : null);
        }
        if (g.isHost && v.phase !== 'result') parts.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'skip' }) }, '⏭ Passer cette étape'));
        if (key !== lastKey) { if (speaker === g.me) { sfx.go(); buzz([40, 30, 80]); } else if (v.phase === 'result') sfx.end(); }
        lastKey = key;
        main.replaceChildren(...parts);
      },
      destroy() { tp.stop(); },
    };
  },
};
const judges = (room, s) => activePids(room).filter((p) => p !== s.pour && p !== s.contre);
function nextDebate(room, s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  const on = s.order.filter((p) => room.players.some((x) => x.pid === p && x.on));
  s.i++;
  s.pour = on[(2 * s.i) % on.length];
  s.contre = on[(2 * s.i + 1) % on.length];
  if (s.contre === s.pour) s.contre = on[(2 * s.i + 2) % on.length];
  s.topic = drawNew(s, 'debats', DEBATS);
  s.votes = {};
  s.winner = null;
  s.phase = 'pour';
  s.deadline = Date.now() + s.st.time * 1000;
}
function advance(room, s) {
  if (s.phase === 'pour') { s.phase = 'contre'; s.deadline = Date.now() + s.st.time * 1000; } else if (s.phase === 'contre') { s.phase = 'vote'; s.deadline = 0; } else if (s.phase === 'vote') result(room, s);
}
function result(room, s) {
  const n0 = Object.values(s.votes).filter((x) => x === 0).length, n1 = Object.values(s.votes).filter((x) => x === 1).length;
  s.winner = n0 === n1 ? null : n0 > n1 ? s.pour : s.contre;
  if (s.winner) addScore(room, s.winner, 1);
  s.phase = 'result';
}

// =====================================================================
// 3 EN 5 SECONDES
// =====================================================================
export const cinqOnline = {
  id: 'cinq', name: '3 en 5 secondes', short: 'Cite 3 choses en 5 secondes', emoji: '⏱️', minPlayers: 2,
  defaults: { rounds: 10 },
  settingsForm: (st, set) => roundsForm(st, set),
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, player: order[0], round: 0 };
    nextCinq(room, s, true);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'go' && s.phase === 'ready' && pid === s.player) { s.phase = 'run'; s.until = Date.now() + 5300; return true; }
    if (a.type === 'judge' && s.phase === 'judge' && pid !== s.player && typeof a.ok === 'boolean') {
      s.votes[pid] = a.ok;
      if (activePids(room).filter((p) => p !== s.player).every((p) => s.votes[p] != null)) judgeEnd(room, s);
      return true;
    }
    if (a.type === 'next' && s.phase === 'result' && (pid === room.host || pid === s.player)) { nextCinq(room, s); return true; }
    return false;
  },
  tick(room, s) { if (s.phase === 'run' && Date.now() >= s.until) { s.phase = 'judge'; return true; } return false; },
  onLeave(room, s, pid) { if (pid === s.player && s.phase !== 'result') nextCinq(room, s); },
  view(room, s, pid) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, player: s.player, prompt: s.prompt, until: s.until, mine: (s.votes[pid] != null ? s.votes[pid] : null), nv: Object.keys(s.votes).length, ok: s.ok }; },
  // Écran télé : le thème en grand et un compte à rebours géant de 5 secondes.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const colors = gameColors('cinq', ['#00c6ff', '#0072ff']);
    const bar = h('div', { class: 'tv-bar' });
    const turn = h('div');
    const cardSlot = h('div');
    const big = h('div', { class: 'tv-count' });
    const say = tvSay();
    const st = tvStage(root, bar, turn, cardSlot, big, say.el);
    let lastKey = null, iv = null;
    return {
      update(r, v) {
        clearInterval(iv);
        if (st.end(r, v.phase === 'end')) { lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`;
        const N = g.nameOf(v.player);
        bar.replaceChildren(h('span', { class: 'pill' }, `⏱️ Tour ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), v.phase === 'judge' ? h('span', { class: 'pill' }, `🗳️ ${v.nv} avis`) : null);
        if (key !== lastKey) {
          turn.replaceChildren(tvTurn('🎯', N, 'doit citer 3…', playerOf(r, v.player)));
          cardSlot.replaceChildren(h('div', { class: 'tv-card tv-bigcard', style: { '--g1': colors[0], '--g2': colors[1] } }, h('div', { class: 'kicker' }, 'Cite 3…'), h('div', { class: 'q' }, v.prompt)));
          if (v.phase === 'run') sfx.go(); if (v.phase === 'judge') sfx.end(); if (v.phase === 'result') v.ok ? sfx.ok() : sfx.bad();
        }
        big.textContent = '';
        if (v.phase === 'run') {
          const upd = () => { const n = Math.ceil(Math.max(0, v.until - 300 - g.now()) / 1000); if (big.textContent !== String(n)) { big.textContent = String(n); big.classList.remove('pop-in'); void big.offsetWidth; big.classList.add('pop-in'); if (n > 0) sfx.tick(); } };
          upd(); iv = setInterval(upd, 100);
          say.set('');
        } else if (v.phase === 'ready') say.set(`📱 ${N} lance le chrono sur son téléphone…`);
        else if (v.phase === 'judge') say.set('Alors, réussi ? Jugez sur vos téléphones !');
        else say.set(v.ok ? `✅ Réussi ! ${N} +1` : `❌ Raté ! ${N} prend ${sip(1)}.`);
        lastKey = key;
      },
      destroy() { clearInterval(iv); },
    };
  },
  mount(root, g) {
    const colors = gameColors('cinq', ['#00c6ff', '#0072ff']);
    const main = h('div', { class: 'col' });
    root.append(main);
    let lastKey = null, iv = null;
    return {
      update(r, v) {
        clearInterval(iv);
        if (v.phase === 'end') { main.replaceChildren(...endScreen(r, g)); lastKey = 'end'; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`;
        const me = v.player === g.me;
        const parts = [h('div', { class: 'row' }, h('span', { class: 'pill' }, `⏱️ ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), h('span', { class: 'pill' }, `🎯 ${name(g, v.player)}`)),
          card(colors, `${me ? 'Cite' : g.nameOf(v.player) + ' doit citer'} 3…`, v.prompt)];
        if (v.phase === 'ready') parts.push(me ? actBtn(g, '▶ Go ! (5 secondes)', 'go', 'btn-primary btn-big') : h('p', { class: 'center muted' }, `${g.nameOf(v.player)} va lancer le chrono…`));
        if (v.phase === 'run') {
          const num = h('div', { class: 'countdown-num' });
          parts.push(num);
          const upd = () => { const n = Math.ceil(Math.max(0, v.until - 300 - g.now()) / 1000); if (num.textContent !== String(n)) { num.textContent = String(n); if (n > 0) sfx.tick(); } };
          upd(); iv = setInterval(upd, 100);
        }
        if (v.phase === 'judge') {
          if (me) parts.push(h('p', { class: 'center' }, '🤞 Les autres jugent…'));
          else parts.push(h('p', { class: 'center muted' }, 'Alors, réussi ?'), h('div', { class: 'answer-btns' },
            h('button', { class: 'btn btn-big ' + (v.mine === false ? 'btn-bad' : 'btn-soft'), onclick: () => g.send({ type: 'judge', ok: false }) }, '❌ Raté'),
            h('button', { class: 'btn btn-big ' + (v.mine === true ? 'btn-ok' : 'btn-soft'), onclick: () => g.send({ type: 'judge', ok: true }) }, '✅ Réussi')));
        }
        if (v.phase === 'result') {
          parts.push(h('div', { class: 'panel center' }, h('h3', null, v.ok ? `✅ Réussi ! ${name(g, v.player)} +1` : `❌ Raté ! ${name(g, v.player)} ${v.player === g.me ? 'prends' : 'prend'} ${sip(1)}.`)));
          if (me || g.isHost) parts.push(actBtn(g, 'Joueur suivant →', 'next', 'btn-primary btn-big'));
        }
        if (key !== lastKey) { if (v.phase === 'run') sfx.go(); if (v.phase === 'judge') sfx.end(); if (v.phase === 'result') v.ok ? sfx.ok() : sfx.bad(); }
        lastKey = key;
        main.replaceChildren(...parts);
      },
      destroy() { clearInterval(iv); },
    };
  },
};
function nextCinq(room, s, first = false) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  if (!first) s.player = nextOn(room, s.order, s.player);
  s.prompt = drawNew(s, 'cinq', CINQ);
  s.votes = {}; s.ok = null; s.phase = 'ready';
}
function judgeEnd(room, s) {
  const vals = Object.values(s.votes);
  s.ok = vals.filter(Boolean).length >= vals.length / 2;
  if (s.ok) addScore(room, s.player, 1);
  else oups(room, s.player); // les autres ont dit « raté »
  s.phase = 'result';
}

// =====================================================================
// DEUX VÉRITÉS, UN MENSONGE
// =====================================================================
export const deuxOnline = {
  id: 'deuxverites', name: 'Deux vérités, un mensonge', short: 'Démasque le mensonge', emoji: '🤥', minPlayers: 3, neuf: true,
  defaults: { levels: ['soft'] },
  settingsForm: (st, set) => levelsForm(DEUX_LEVELS, st, set),
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, teller: order[0], n: 0 };
    startDeux(s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'submit' && s.phase === 'write' && pid === s.teller && Array.isArray(a.items) && a.items.length === 3 && [0, 1, 2].includes(a.lie)) {
      const items = a.items.map((t) => String(t || '').trim().slice(0, 140));
      if (items.some((t) => !t)) return false;
      const order = shuffle([0, 1, 2]);
      s.items = order.map((i) => items[i]);
      s.lie = order.indexOf(a.lie);
      s.phase = 'vote';
      return true;
    }
    if (a.type === 'vote' && s.phase === 'vote' && pid !== s.teller && [0, 1, 2].includes(a.v)) {
      s.votes[pid] = a.v;
      if (activePids(room).filter((p) => p !== s.teller).every((p) => s.votes[p] != null)) deuxResult(room, s);
      return true;
    }
    if (a.type === 'reveal' && s.phase === 'vote' && (pid === room.host || pid === s.teller)) { deuxResult(room, s); return true; }
    if (a.type === 'next' && s.phase === 'result' && (pid === room.host || pid === s.teller)) { s.teller = nextOn(room, s.order, s.teller); startDeux(s); return true; }
    return false;
  },
  onLeave(room, s, pid) { if (pid === s.teller && s.phase !== 'result') { s.teller = nextOn(room, s.order, s.teller); startDeux(s); } },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  view(room, s, pid) {
    return { gid: s.gid, n: s.n, phase: s.phase, teller: s.teller, suiv: nextOn(room, s.order, s.teller), theme: s.theme, items: s.items, pres: Object.keys(s.votes), mine: (s.votes[pid] != null ? s.votes[pid] : null), nv: Object.keys(s.votes).length,
      lie: s.phase === 'result' || pid === s.teller ? s.lie : null, votes: s.phase === 'result' ? s.votes : null };
  },
  // Écran télé : celui qui raconte sur la scène, ses trois anecdotes en grand, puis les têtes de ceux qui ont voté et les tampons.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), theme = h('div', { class: 'dv-haut' }), slot = h('div'), rangs = rangTetes();
    root.append(h('div', { class: 'df-tv dv-tv' }, sc.el, h('div', { class: 'df-slot' }, theme, slot, rangs.el)));
    const D = devoiler(g, sc, slot);
    return {
      update(r, v) {
        remplir(theme, `${v.gid}:${v.n}`, () => themeDeux(v));
        rangs.el.hidden = v.phase !== 'vote';
        rangs.set({ players: r.players.filter((p) => p.pid !== v.teller) }, v.pres);
        D.maj(r, v);
      },
      destroy() { sc.destroy(); rangs.destroy(); D.destroy(); },
    };
  },
  mount(root, g) {
    const sc = scene(), theme = h('div', { class: 'dv-haut' }), slot = h('div'), suite = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
    const df = h('div', { class: 'df', 'data-mode': 'deux' }, h('div', { class: 'df-g' }, sc.el), h('div', { class: 'df-d' }, theme, slot, suite, dock));
    const jn = monde('online', df), rangs = rangTetes(), status = h('p', { class: 'status-line' });
    rangs.el.append(status);
    root.append(jn);
    const D = devoiler(g, sc, slot, (i) => { g.send({ type: 'vote', v: i }); sfx.pop(); buzz(15); });
    // Ce qu'on écrit est gardé quand les autres bougent ; toucher « Vrai » à côté d'une anecdote en fait le mensonge.
    let lie = 2;
    const envoyer = h('button', { class: 'btn btn-primary btn-big', onclick: () => { const items = champs.map((x) => x.value.trim()); if (items.every(Boolean)) { g.send({ type: 'submit', items, lie }); sfx.pop(); } } });
    const pret = () => { const n = champs.filter((x) => !x.value.trim()).length; envoyer.disabled = !!n; envoyer.textContent = n ? `Encore ${n} anecdote${n > 1 ? 's' : ''}` : 'Envoyer'; };
    const champs = [0, 1, 2].map((i) => h('textarea', { class: 'input', rows: 2, maxlength: '140', placeholder: `Anecdote n° ${i + 1}`, oninput: pret }));
    const vf = [0, 1, 2].map((i) => h('button', { class: 'dv-vf', type: 'button', onclick: () => { lie = i; marquer(); sfx.pop(); } }));
    const marquer = () => vf.forEach((b, i) => { b.textContent = i === lie ? 'Inventée' : 'Vraie'; b.setAttribute('aria-pressed', String(i === lie)); b.setAttribute('aria-label', `Anecdote ${i + 1} : ${i === lie ? 'inventée' : 'vraie, toucher si c\'est celle que tu inventes'}`); });
    const form = h('div', { class: 'dv-ecrire' }, h('p', { class: 'df-invite' }, 'Touche l\'étiquette de celle que tu inventes.'), ...champs.map((c, i) => h('div', { class: 'dv-ligne' }, c, vf[i])));
    let tour = null;
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        const me = v.teller === g.me, can = me || g.isHost, ecrit = v.phase === 'write' && me;
        df.dataset.phase = v.phase; df.classList.toggle('dv-moi', ecrit);
        remplir(theme, `${v.gid}:${v.n}`, () => themeDeux(v));
        if (tour !== `${v.gid}:${v.n}`) { tour = `${v.gid}:${v.n}`; lie = 2; champs.forEach((c) => { c.value = ''; }); marquer(); pret(); }
        D.maj(r, v);
        remplir(suite, ecrit ? 'form' : v.phase === 'vote' ? 'vote' : '', () => (ecrit ? [form] : v.phase === 'vote' ? [rangs.el] : []));
        rangs.set({ players: r.players.filter((p) => p.pid !== v.teller) }, v.pres);
        setText(status, me ? `${v.nv} vote${v.nv > 1 ? 's' : ''}` : v.mine != null ? 'Tu peux encore changer' : 'À toi de voter');
        remplir(dock, `${v.phase}:${me}:${can}`, () => (ecrit ? [envoyer]
          : !can || v.phase === 'write' ? [] : [h('button', { class: 'btn ' + (v.phase === 'vote' ? '' : 'btn-primary btn-big'), onclick: () => g.send({ type: v.phase === 'vote' ? 'reveal' : 'next' }) }, v.phase === 'vote' ? 'Révéler maintenant' : 'Joueur suivant')]));
        dock.hidden = !dock.childElementCount;
      },
      destroy() { sc.destroy(); rangs.destroy(); D.destroy(); },
    };
  },
};
const themeDeux = (v) => h('p', { class: 'dv-theme' }, 'Trois anecdotes ', h('b', null, v.theme));

/** La scène et les anecdotes, au téléphone et à la télé : à la révélation, d'abord les têtes de ceux qui ont voté, puis la vérité. */
function devoiler(g, sc, slot, surVote = null) {
  let A = null, cle = null, etape = null, devoile = false, minuteur = 0, derniere = null;
  function peindre(r, v) {
    const me = v.teller === g.me, T = g.nameOf(v.teller), p = playerOf(r, v.teller) || { pid: v.teller, name: T, on: false };
    const res = v.phase === 'result', pieges = res ? Object.keys(v.votes).filter((x) => v.votes[x] !== v.lie) : [], nom = (pid) => name(g, pid);
    const sp = v.suiv !== v.teller && playerOf(r, v.suiv);
    sc.maj({ p, cle: `${v.gid}:${v.n}`, suiv: v.phase !== 'vote' && sp ? { p: sp, nom: nom(v.suiv) } : null,
      titre: res ? (devoile ? `C\'était la\u00a0n°\u00a0${v.lie + 1}\u00a0!` : 'Et le mensonge était…') : v.phase === 'vote' ? (me ? 'Défends-toi !' : `${T} ment !`) : me ? 'À toi !' : `${T} écrit…`,
      sous: res ? (!devoile ? '' : pieges.length ? `${pieges.includes(g.me) && pieges.length === 1 ? 'Tu t\'es fait avoir' : `Dans le panneau : ${liste(pieges.map(nom))}`} (${sip(1).replace(' ', '\u00a0')})` : 'Personne n\'est tombé dans le panneau.')
        : v.phase === 'vote' ? (me ? 'Raconte tes histoires, sans te trahir.' : 'Pose tes questions, trouve l\'histoire inventée.') : me ? '' : 'Deux vérités et un mensonge. Prépare tes questions !',
      etat: !devoile ? '' : pieges.length ? 'ok' : 'non', tampon: !devoile ? '' : pieges.length ? `+${pieges.length}` : 'Démasqué !' });
    if (!v.items) return;
    A.maj({ mien: v.mine, mensonge: v.lie, devoile, nom, votes: res ? [0, 1, 2].map((i) => Object.keys(v.votes).filter((x) => v.votes[x] === i).map((x) => playerOf(r, x)).filter(Boolean)) : null }, v.phase === 'vote' && !me ? surVote : null);
  }
  return {
    maj(r, v) {
      const k = v.items ? `${v.gid}:${v.n}` : v.teller === g.me ? 'moi' : 'vide', e = `${v.gid}:${v.n}:${v.phase}`;
      if (k !== cle) { cle = k; if (A) A.destroy(); A = v.items ? anecdotes(v.items) : null; slot.replaceChildren(...(A ? [A.el] : k === 'vide' ? [vides()] : [])); }
      if (e !== etape) {
        const direct = etape === null; // écran ouvert en plein résultat : tout de suite
        etape = e; clearTimeout(minuteur); devoile = v.phase === 'result' && direct;
        if (v.phase === 'result' && !direct) { sfx.pop(); minuteur = setTimeout(() => { devoile = true; peindre(...derniere); sfx.end(); }, 1500); }
        if (v.phase === 'vote') sfx.go();
      }
      derniere = [r, v];
      peindre(r, v);
    },
    destroy() { clearTimeout(minuteur); if (A) A.destroy(); },
  };
}
function startDeux(s) { s.n++; s.phase = 'write'; s.items = null; s.lie = null; s.votes = {}; s.theme = drawNew(s, 'on:deuxverites:' + lvOf(DEUX, s.st.levels), () => flat(DEUX, s.st.levels)); }
function deuxResult(room, s) {
  for (const [p, x] of Object.entries(s.votes)) { if (x === s.lie) addScore(room, p, 1); else { addScore(room, s.teller, 1); oups(room, p); } }
  s.phase = 'result';
}
