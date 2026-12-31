// Jeux en ligne « à voix haute », chacun son tour : Heads Up!, Ni oui ni non.
import { h, uid, shuffle, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, oups, nextOn, playerOf, endScreen, drawNew, TV_PID, tvStage } from './kit.js';
import { monde, modeDe } from '../partie.js';
import { ecranFront, ecranNioui } from '../oral-vue.js';
import FRONT from '../data/front.js';
import NIOUI from '../data/nioui.js';

const roundsSeg = (st, set, label = 'Tours par joueur', vals = [1, 2, 3]) => h('label', { class: 'field' }, label, seg(vals.map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));
const timeSeg = (st, set, vals, label) => h('label', { class: 'field' }, label, seg(vals.map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v })));
const joueur = (r, pid, nom) => playerOf(r, pid) || { pid, name: nom, on: false };
/** Le joueur d'après, s'il reste un tour. */
const apres = (room, s) => (s.turn < s.total ? nextOn(room, s.order, s.guesser || s.victim) : null);
const suivant = (r, g, v, qui) => (v.suiv && v.suiv !== qui ? { p: joueur(r, v.suiv), nom: v.suiv === g.me ? 'Toi' : g.nameOf(v.suiv) } : null);

/** Au téléphone : l'écran du jeu dans le monde de l'accueil, puis le podium. `infos(r, v)` = ce que l'écran affiche ; `sons(v, avant)`. */
function monter(root, g, ecran, infos, sons, note) {
  const jn = monde('online', ecran.el);
  root.append(jn);
  let avant = null, fini = false;
  return {
    update(r, v) {
      jn.dataset.m = modeDe(r);
      if (v.phase === 'end') { ecran.arret(); jn.replaceChildren(...endScreen(r, g, 'Fin de la partie !', h('p', { class: 'center' }, note))); fini = true; avant = v; return; }
      if (fini) { fini = false; jn.replaceChildren(ecran.el); }
      ecran.maj(infos(r, v));
      sons(v, avant && avant.gid === v.gid ? avant : null);
      avant = v;
    },
    destroy: ecran.destroy,
  };
}
/** À la télé : le même écran, sans boutons. */
function monterTele(root, g, ecran, infos, sons) {
  const st = tvStage(root, ecran.el);
  let avant = null;
  return {
    update(r, v) {
      if (st.end(r, v.phase === 'end')) { ecran.arret(); avant = null; return; }
      ecran.maj(infos(r, v));
      sons(v, avant);
      avant = v;
    },
    destroy: ecran.destroy,
  };
}

// =====================================================================
// SUR LE FRONT : tout le monde voit le mot… sauf celui qui devine.
// =====================================================================
const frontCat = (cat) => (FRONT.some((c) => c.id === cat) ? cat : 'mix');
const frontWords = (cat) => {
  const cats = FRONT.filter((c) => c.id === cat);
  return (cats.length ? cats : FRONT).flatMap((c) => c.words);
};

export const frontOnline = {
  id: 'front', name: 'Heads Up!', short: 'Les autres voient ton mot, pas toi !', emoji: '🤳', minPlayers: 2, neuf: true,
  defaults: { cat: 'mix', time: 60, rounds: 1 },
  settingsForm(st, set) {
    const cats = [{ id: 'mix', name: 'Grand mélange', emoji: '🎲' }, ...FRONT];
    if (!cats.some((c) => c.id === st.cat)) set({ cat: 'mix' });
    const chips = h('div', { class: 'chips' });
    const render = () => chips.replaceChildren(...cats.map((c) => h('button', { class: 'chip' + (st.cat === c.id ? ' on' : ''), onclick: () => { set({ cat: c.id }); render(); } }, `${c.emoji} ${c.name}`)));
    render();
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Catégorie'), chips,
      timeSeg(st, set, [45, 60, 90], 'Durée d\'un tour'),
      roundsSeg(st, set));
  },
  init(room, st) {
    const order = shuffle(activePids(room));
    return { gid: uid(), st, order, guesser: order[0], phase: 'ready', turn: 1, total: (st.rounds || 1) * order.length, results: [], wk: 0 };
  },
  action(room, s, pid, a) {
    const me = pid === s.guesser;
    if (a.type === 'start' && s.phase === 'ready' && (me || pid === room.host)) {
      s.phase = 'play'; s.results = []; s.deadline = Date.now() + s.st.time * 1000; frontNext(s); return true;
    }
    if ((a.type === 'ok' || a.type === 'pass') && s.phase === 'play' && a.k === s.wk && (!me || a.type === 'pass')) {
      s.results.push({ w: s.word, r: a.type });
      if (a.type === 'ok') addScore(room, s.guesser, 1);
      frontNext(s);
      return true;
    }
    if (a.type === 'next' && s.phase === 'recap' && (me || pid === room.host)) {
      s.turn++;
      if (s.turn > s.total) { s.phase = 'end'; return true; }
      s.guesser = nextOn(room, s.order, s.guesser);
      s.phase = 'ready';
      return true;
    }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'play' && Date.now() >= s.deadline) { s.results.push({ w: s.word, r: 'time' }); s.phase = 'recap'; return true; }
    return false;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) {
    if (pid !== s.guesser) return;
    if (s.phase === 'play') s.phase = 'recap';
    else if (s.phase === 'ready') s.guesser = nextOn(room, s.order, pid);
  },
  view(room, s, pid) {
    return { gid: s.gid, phase: s.phase, guesser: s.guesser, suiv: apres(room, s), turn: s.turn, total: s.total, deadline: s.deadline, time: s.st.time, wk: s.wk,
      // La télé est vue aussi par celui qui devine : jamais le mot.
      word: s.phase === 'play' && pid !== s.guesser && pid !== TV_PID ? s.word : null, found: s.results.filter((x) => x.r === 'ok').length,
      last: s.phase === 'play' && s.results.length ? { n: s.results.length, r: s.results[s.results.length - 1].r } : null, // le sort de la dernière carte, jamais son mot
      results: s.phase === 'recap' ? s.results : null };
  },
  // Écran télé : qui devine, le chrono et les cartes qui s'envolent (le mot lui-même reste sur les téléphones).
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount: (root, g) => monterTele(root, g, ecranFront(g, { tele: true }), (r, v) => frontInfos(r, g, v), frontSons),
  mount(root, g) {
    let wk = 0;
    const agir = (type) => {
      if (type === 'ok') { sfx.ok(); buzz(20); }
      if (type === 'pass') sfx.swoosh();
      g.send(type === 'ok' || type === 'pass' ? { type, k: wk } : { type });
    };
    return monter(root, g, ecranFront(g, { agir }), (r, v) => { wk = v.wk; return frontInfos(r, g, v); }, (v, avant) => {
      if (v.guesser !== g.me && v.phase === 'play' && avant && avant.phase === 'play') return; // son déjà joué en touchant
      frontSons(v, avant);
      if (v.phase === 'play' && v.guesser === g.me && (!avant || avant.phase !== 'play')) buzz([40, 30, 80]);
      if (v.phase === 'recap' && avant && avant.phase !== 'recap') buzz(200);
    }, '1 point par mot deviné.');
  },
};
function frontInfos(r, g, v) {
  const N = g.nameOf(v.guesser);
  return { cle: `${v.gid}:${v.turn}:${v.guesser}`, p: joueur(r, v.guesser, N), N, moi: v.guesser === g.me, chef: g.isHost, phase: v.phase, found: v.found, wk: v.wk, word: v.word, last: v.last,
    results: v.results, fin: v.deadline, duree: v.time * 1000, suiv: suivant(r, g, v, v.guesser), tour: `Tour ${Math.min(v.turn, v.total)} sur ${v.total}` };
}
function frontSons(v, avant) {
  if (v.phase === 'play' && (!avant || avant.phase !== 'play')) sfx.go();
  else if (v.phase === 'play' && v.found > avant.found) sfx.ok();
  else if (v.phase === 'play' && v.wk !== avant.wk) sfx.swoosh();
  if (v.phase === 'recap' && avant && avant.phase !== 'recap') sfx.end();
}
// Même paquet que la version locale (front.js) : mots déjà vus partagés.
function frontNext(s) { s.word = drawNew(s, 'front:' + frontCat(s.st.cat), () => frontWords(s.st.cat)); s.wk++; }

// =====================================================================
// NI OUI NI NON
// =====================================================================
export const niouiOnline = {
  id: 'nioui', name: 'Ni oui ni non', short: 'Tiens sans dire oui ni non', emoji: '🙅', minPlayers: 2, neuf: true,
  defaults: { time: 60, rounds: 1 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Un joueur pose les questions pièges qui s\'affichent sur son téléphone. Celui qui répond doit tenir sans dire oui ni non. Les autres ont un buzzer.'),
      timeSeg(st, set, [30, 45, 60, 90], 'Temps à tenir'),
      roundsSeg(st, set));
  },
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, victim: order[0], phase: 'ready', turn: 1, total: (st.rounds || 1) * order.length, qn: 0 };
    s.asker = nextOn(room, order, s.victim);
    return s;
  },
  action(room, s, pid, a) {
    const host = pid === room.host;
    if (a.type === 'start' && s.phase === 'ready' && (pid === s.victim || pid === s.asker || host)) {
      s.phase = 'play'; s.deadline = Date.now() + s.st.time * 1000; s.qn = 1; s.q = drawNew(s, 'nioui', NIOUI); s.by = null; return true;
    }
    if (a.type === 'q' && s.phase === 'play' && (pid === s.asker || host)) { s.q = drawNew(s, 'nioui', NIOUI); s.qn++; return true; }
    if (a.type === 'fail' && s.phase === 'play' && pid !== s.victim) { s.phase = 'result'; s.won = false; s.by = pid; oups(room, s.victim); return true; }
    if (a.type === 'next' && s.phase === 'result' && (pid === s.victim || pid === s.asker || host)) {
      s.turn++;
      if (s.turn > s.total) { s.phase = 'end'; return true; }
      s.victim = nextOn(room, s.order, s.victim);
      s.asker = nextOn(room, s.order, s.victim);
      s.phase = 'ready';
      return true;
    }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'play' && Date.now() >= s.deadline) { s.phase = 'result'; s.won = true; addScore(room, s.victim, 1); return true; }
    return false;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) {
    if (s.phase === 'end' || s.phase === 'result') return;
    if (pid === s.victim) { s.victim = nextOn(room, s.order, pid); s.asker = nextOn(room, s.order, s.victim); s.phase = 'ready'; }
    else if (pid === s.asker) s.asker = nextOn(room, s.order, s.victim);
  },
  view(room, s) { return { gid: s.gid, phase: s.phase, victim: s.victim, asker: s.asker, suiv: apres(room, s), q: s.q, qn: s.qn, deadline: s.deadline, won: s.won, by: s.by, turn: s.turn, total: s.total, time: s.st.time }; },
  // Écran télé : celui qui doit tenir, la question piège en grand et le chrono.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount: (root, g) => monterTele(root, g, ecranNioui(g, { tele: true }), (r, v) => niouiInfos(r, g, v), niouiSons),
  mount(root, g) {
    const agir = (type) => {
      if (type === 'q') sfx.pop();
      if (type === 'fail') buzz([80, 40, 80]);
      g.send({ type });
    };
    return monter(root, g, ecranNioui(g, { agir }), (r, v) => niouiInfos(r, g, v), (v, avant) => {
      niouiSons(v, avant);
      if (v.phase === 'play' && v.victim === g.me && (!avant || avant.phase !== 'play')) buzz([40, 30, 80]);
      if (v.phase === 'result' && avant && avant.phase !== 'result') buzz(v.won ? [60, 40, 100] : [150, 80, 150]);
    }, '1 point à chaque fois qu\'on tient jusqu\'au bout.');
  },
};
function niouiInfos(r, g, v) {
  const V = g.nameOf(v.victim), A = v.asker === g.me ? 'Toi' : g.nameOf(v.asker);
  return { cle: `${v.gid}:${v.turn}:${v.victim}`, p: joueur(r, v.victim, V), V, moi: v.victim === g.me, a: joueur(r, v.asker, A), A, inter: v.asker === g.me, chef: g.isHost, phase: v.phase, q: v.q || '', qn: v.qn,
    won: v.won, par: v.by ? (v.by === g.me ? 'toi' : g.nameOf(v.by)) : '', time: v.time, fin: v.deadline, suiv: suivant(r, g, v, v.victim), tour: `Tour ${Math.min(v.turn, v.total)} sur ${v.total}` };
}
function niouiSons(v, avant) {
  if (v.phase === 'play' && (!avant || avant.phase !== 'play')) sfx.go();
  if (v.phase === 'result' && avant && avant.phase !== 'result') { if (v.won) sfx.fanfare(); else sfx.bad(); }
}
