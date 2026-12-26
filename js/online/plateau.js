// Jeux de plateau en ligne : Bataille navale (le gagnant reste), Memory, Yam's.
import { h, uid, seg, setText } from '../ui.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { monde, modeDe, de } from '../partie.js';
import { scene } from '../defi-vue.js';
import { tablee, ecranPlateau, memBoard, ARRIVEE, pisteDes, feuilleYams, tableYams, inscrit, reagirYams } from '../plateau-vue.js';
import { activePids, nextOn, addScore, playerOf, endScreen, actBtn, TV_PID, tvTurn, tvSplit, tvSay, tvStage, cote } from './kit.js';
import { BN, randomFleet, fire, memDeck, YAMS_CATS, yamsScore, yamsTotals, rollDie } from '../plateau-core.js';

// En mode « chacun son tour » sur un seul téléphone (g.hotseat), on affiche toujours les prénoms.
const nom = (g, pid) => (pid === g.me && !g.hotseat ? 'Toi' : g.nameOf(pid));

// ---------------- Rendus partagés (aussi utilisés par les versions locales) ----------------
/**
 * Grille de bataille navale. ships = cases de bateaux visibles, shots = tirs reçus.
 * fx = { i, res } : dernier tir, animé (gerbe d'eau si raté, explosion si touché / coulé).
 */
export function bnGrid(shots, { ships = null, onFire = null, small = false, fx = null } = {}) {
  const shipSet = new Set(ships ? ships.flatMap((s) => s.cells) : []);
  // Bateau qui vient de couler : les cases coulées reliées à la case touchée (les bateaux ne se touchent jamais).
  const sunk = new Set();
  if (fx && fx.res === 'sunk') {
    const todo = [fx.i];
    while (todo.length) {
      const i = todo.pop();
      if (sunk.has(i) || shots[i] !== 'sunk') continue;
      sunk.add(i);
      if (i >= BN) todo.push(i - BN);
      if (i < BN * (BN - 1)) todo.push(i + BN);
      if (i % BN) todo.push(i - 1);
      if (i % BN < BN - 1) todo.push(i + 1);
    }
  }
  return h('div', { class: 'bn-grid' + (small ? ' small' : '') + (fx && fx.res !== 'miss' ? ' fx-shake' : '') }, Array.from({ length: BN * BN }, (_, i) => {
    const st = shots[i];
    const anim = fx && fx.i === i ? ' fx-' + fx.res : sunk.has(i) ? ' fx-sunk' : '';
    return h('button', {
      class: 'bn-cell' + (shipSet.has(i) ? ' ship' : '') + (st ? ' ' + st : '') + anim,
      disabled: !onFire || !!st, onclick: onFire && !st ? () => onFire(i) : null,
      'aria-label': `Case ${String.fromCharCode(65 + Math.floor(i / BN))}${(i % BN) + 1}`,
    }, h('span', null, st === 'miss' ? '•' : st === 'hit' ? '🔥' : st === 'sunk' ? '💥' : ''));
  }));
}

// =====================================================================
// BATAILLE NAVALE
// =====================================================================
export const batailleOnline = {
  id: 'bataille', name: 'Bataille navale', short: 'Coule la flotte adverse, le gagnant reste', emoji: '🚢', minPlayers: 2,
  defaults: {},
  settingsForm: () => h('p', { class: 'muted small' }, 'Grille 8 × 8, 5 bateaux placés au hasard (tu peux les remélanger). Touché = tu rejoues. Le gagnant reste et affronte le suivant.'),
  init(room) {
    const order = activePids(room);
    const s = { gid: uid(), duo: [order[0], order[1]], queue: order.slice(2), first: 0, n: 0 };
    bnNew(s);
    return s;
  },
  action(room, s, pid, a) {
    const k = s.duo.indexOf(pid);
    if (s.phase === 'place' && k >= 0) {
      if (a.type === 'shuffle' && !s.ready[k]) { s.fleets[k] = randomFleet(); return true; }
      if (a.type === 'ready') { s.ready[k] = true; if (s.ready[0] && s.ready[1]) s.phase = 'play'; return true; }
    }
    if (a.type === 'fire' && s.phase === 'play' && k === s.turn && Number.isInteger(a.i) && a.i >= 0 && a.i < BN * BN) {
      const shots = s.shots[1 - k];
      if (shots[a.i]) return false;
      const r = fire(s.fleets[1 - k], shots, a.i);
      s.last = { by: k, i: a.i, res: r.res, len: r.sunk };
      if (r.all) { s.phase = 'over'; s.winner = k; addScore(room, pid, 1); } else if (r.res === 'miss') s.turn = 1 - s.turn;
      return true;
    }
    if (a.type === 'again' && s.phase === 'over' && (pid === room.host || k >= 0)) {
      if (s.queue.length) { const loser = s.duo[1 - s.winner]; s.duo[1 - s.winner] = s.queue.shift(); s.queue.push(loser); s.first = 1 - s.winner; } else s.first = 1 - s.first;
      bnNew(s);
      return true;
    }
    return false;
  },
  onJoin(room, s, pid) { if (!s.duo.includes(pid) && !s.queue.includes(pid)) s.queue.push(pid); },
  onLeave(room, s, pid) { const k = s.duo.indexOf(pid); if (k >= 0 && s.queue.length) { s.duo[k] = s.queue.shift(); bnNew(s); } },
  view(room, s, pid) {
    const k = s.duo.indexOf(pid);
    return { gid: s.gid, n: s.n, phase: s.phase, duo: s.duo, queue: s.queue, turn: s.turn, me: k, ready: s.ready, last: s.last, winner: s.winner,
      myFleet: k >= 0 ? s.fleets[k] : null, shotsOn: s.shots, // shots[i] = tirs reçus par le joueur i
      fleets: s.phase === 'over' ? s.fleets : null };
  },
  // Écran télé : les deux mers côte à côte (seulement les tirs : les bateaux restent cachés jusqu'à la fin).
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const say = tvSay();
    const sub = h('p', { class: 'tv-status' });
    const seas = h('div', { class: 'tv-seas' });
    const queue = h('p', { class: 'tv-status' });
    root.append(h('div', { class: 'tv-fill' }, say.el, sub, seas, queue));
    let lastKey = null;
    return {
      update(r, v) {
        const key = `${v.gid}:${v.n}:${v.phase}:${v.turn}:${JSON.stringify(v.last)}:${v.ready.join()}`;
        if (key === lastKey) return;
        const N = (k) => g.nameOf(v.duo[k]);
        const sc = (k) => (playerOf(r, v.duo[k]) || {}).score || 0;
        const fresh = v.last && lastKey ? { i: v.last.i, res: v.last.res } : null;
        const hitOn = v.last ? 1 - v.last.by : -1;
        if (v.phase === 'place') {
          say.set(`🚢 ${N(0)} contre ${N(1)}`);
          setText(sub, `Les capitaines placent leur flotte… ${v.ready.map((x, k) => (x ? '✅ ' : '⏳ ') + N(k)).join(' · ')}`);
          seas.replaceChildren();
        } else {
          if (v.phase === 'over') say.set(`🏆 ${N(v.winner)} a coulé toute la flotte !`);
          else say.set(`🎯 ${N(v.turn)} tire…`);
          setText(sub, v.phase === 'over' ? `${N(1 - v.winner)} prend ${sip(2)} !`
            : v.last ? `${N(v.last.by)} : ${v.last.res === 'miss' ? 'à l\'eau 🌊' : v.last.res === 'hit' ? 'touché 🔥 (rejoue)' : `coulé 💥 (bateau de ${v.last.len})`}` : 'Touché = on rejoue');
          // Mer de chaque capitaine : les tirs qu'il a reçus.
          seas.replaceChildren(...[0, 1].map((k) => h('div', { class: 'tv-sea' + (v.phase === 'play' && v.turn === 1 - k ? ' aimed' : '') },
            h('b', null, `🚢 ${N(k)} · ${sc(k)} 🏆`),
            bnGrid(v.shotsOn[k], { ships: v.fleets ? v.fleets[k] : null, fx: hitOn === k ? fresh : null }))));
        }
        setText(queue, v.queue.length ? `⏳ Prochains capitaines : ${v.queue.map((p) => g.nameOf(p)).join(', ')}` : '');
        if (fresh) { v.last.res === 'miss' ? sfx.splash() : sfx.boom(); }
        if (v.phase === 'over' && !/:over:/.test(lastKey || '')) sfx.fanfare();
        lastKey = key;
      },
      destroy() {},
    };
  },
  mount(root, g) {
    const main = h('div', { class: 'col' });
    root.append(main);
    let lastKey = null;
    return {
      update(r, v) {
        const k = v.me;
        const key = `${v.gid}:${v.n}:${v.phase}:${v.turn}:${JSON.stringify(v.last)}`;
        const parts = [h('p', { class: 'center' }, h('b', null, `🚢 ${nom(g, v.duo[0])} (${(playerOf(r, v.duo[0]) || {}).score || 0})`), '  contre  ', h('b', null, `${nom(g, v.duo[1])} (${(playerOf(r, v.duo[1]) || {}).score || 0})`))];
        if (v.phase === 'place') {
          if (k >= 0) {
            parts.push(h('h2', { class: 'center' }, v.ready[k] ? '✅ Prêt ! On attend l\'autre…' : 'Ta flotte'), bnGrid({}, { ships: v.myFleet }),
              !v.ready[k] ? h('div', { class: 'row' }, h('button', { class: 'btn btn-soft grow', onclick: () => g.send({ type: 'shuffle' }) }, '🔀 Remélanger'), h('button', { class: 'btn btn-primary grow', onclick: () => { g.send({ type: 'ready' }); sfx.pop(); } }, '✅ Prêt')) : null);
          } else parts.push(h('p', { class: 'center muted' }, 'Les deux capitaines placent leur flotte…'));
        } else {
          const opp = k >= 0 ? 1 - k : 1;
          const myTurn = v.phase === 'play' && k === v.turn;
          let status;
          if (v.phase === 'over') status = v.duo[v.winner] === g.me && !g.hotseat ? '🏆 Tu as coulé toute la flotte !' : `🏆 ${g.nameOf(v.duo[v.winner])} a coulé toute la flotte !`;
          else status = myTurn ? '🎯 À toi de tirer !' : `⏳ ${nom(g, v.duo[v.turn])} tire…`;
          const lastTxt = v.last ? `${nom(g, v.duo[v.last.by])} : ${v.last.res === 'miss' ? 'à l\'eau 🌊' : v.last.res === 'hit' ? 'touché 🔥 (rejoue)' : `coulé 💥 (bateau de ${v.last.len})`}` : '';
          // Le dernier tir est animé une seule fois (gerbe d'eau ou explosion) sur la grille qui l'a reçu.
          const fresh = key !== lastKey && v.last && lastKey ? { i: v.last.i, res: v.last.res } : null;
          const hitOn = v.last ? 1 - v.last.by : -1, mine = k >= 0 ? k : 0;
          parts.push(h('h2', { class: 'center' }, status), h('p', { class: 'center muted small' }, lastTxt),
            h('p', { class: 'center small' }, k >= 0 ? 'Chez l\'adversaire' : `🚢 ${g.nameOf(v.duo[1])}`),
            bnGrid(v.shotsOn[opp], { ships: v.fleets ? v.fleets[opp] : null, onFire: myTurn ? (i) => { g.send({ type: 'fire', i }); } : null, fx: hitOn === opp ? fresh : null }));
          // Écran large : la grille où l'on tire à gauche, sa flotte (et la suite) à droite.
          const cotes = [h('p', { class: 'center small' }, k >= 0 ? 'Ta flotte' : `🚢 ${g.nameOf(v.duo[0])}`),
            bnGrid(v.shotsOn[mine], { ships: k >= 0 ? v.myFleet : (v.fleets ? v.fleets[0] : null), small: true, fx: hitOn === mine ? fresh : null })];
          if (v.phase === 'over') {
            cotes.push(h('p', { class: 'center' }, v.duo[1 - v.winner] === g.me ? `Tu prends ${sip(2)} !` : `${g.nameOf(v.duo[1 - v.winner])} prend ${sip(2)} !`),
              (g.isHost || k >= 0) ? actBtn(g, v.queue.length ? '🔁 Au suivant !' : '🔁 Revanche', 'again', 'btn-primary btn-big') : null);
          }
          if (v.queue.length) cotes.push(h('p', { class: 'center muted small' }, `⏳ Prochains capitaines : ${v.queue.map((p) => nom(g, p)).join(', ')}`));
          parts.splice(0, parts.length, cote(parts.slice(), cotes.filter(Boolean), { centre: true }).el);
        }
        if (v.queue.length && v.phase === 'place') parts.push(h('p', { class: 'center muted small' }, `⏳ Prochains capitaines : ${v.queue.map((p) => nom(g, p)).join(', ')}`));
        if (key !== lastKey && v.last && lastKey) { v.last.res === 'miss' ? sfx.splash() : v.last.res === 'hit' ? (sfx.boom(), buzz(60)) : (sfx.boom(), buzz([100, 50, 200])); }
        if (key !== lastKey && v.phase === 'over') { v.duo[v.winner] === g.me ? sfx.fanfare() : sfx.end(); }
        lastKey = key;
        main.replaceChildren(...parts);
      },
      destroy() {},
    };
  },
};
function bnNew(s) { s.n++; s.fleets = [randomFleet(), randomFleet()]; s.shots = [{}, {}]; s.ready = [false, false]; s.turn = s.first; s.phase = 'place'; s.last = null; s.winner = null; }

// =====================================================================
// MEMORY
// =====================================================================
export const memoryOnline = {
  id: 'memory', name: 'Memory', short: 'Trouve les paires, chacun son tour', emoji: '🧩', minPlayers: 2,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; les paires gagnées remplacent le classement
  defaults: { pairs: 10 },
  settingsForm: (st, set) => h('label', { class: 'field' }, 'Nombre de paires', seg([8, 10, 12, 15].map((n) => ({ value: n, label: String(n) })), st.pairs, (v) => set({ pairs: v }))),
  init(room, st) {
    const order = activePids(room);
    return { gid: uid(), st, order, cur: order[0], deck: memDeck(st.pairs), owner: {}, flipped: [], phase: 'play', until: 0 };
  },
  action(room, s, pid, a) {
    if (a.type !== 'flip' || s.phase !== 'play' || pid !== s.cur || !Number.isInteger(a.i) || s.owner[a.i] || s.flipped.includes(a.i) || a.i < 0 || a.i >= s.deck.length || s.flipped.length >= 2) return false;
    s.flipped.push(a.i);
    if (s.flipped.length === 2) {
      const [x, y] = s.flipped;
      if (s.deck[x] === s.deck[y]) {
        s.owner[x] = s.owner[y] = pid; s.flipped = []; addScore(room, pid, 1); s.lastPair = pid; s.dernier = s.deck[x];
        if (Object.keys(s.owner).length === s.deck.length) s.phase = 'end';
      } else { s.phase = 'show'; s.until = Date.now() + 1300; }
    }
    return true;
  },
  tick(room, s) {
    if (s.phase === 'show' && Date.now() >= s.until) {
      s.flipped = []; s.phase = 'play'; s.lastPair = null;
      s.cur = nextOn(room, s.order, s.cur) || s.cur;
      return true;
    }
    return false;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  // Celui qui devait jouer est parti : sa carte se recache, au suivant.
  onLeave(room, s, pid) { if (pid === s.cur && s.phase === 'play') { s.flipped = []; s.lastPair = null; s.cur = nextOn(room, s.order.filter((q) => q !== pid || q === s.cur), pid) || s.cur; } },
  view(room, s) {
    return { gid: s.gid, phase: s.phase, cur: s.cur, order: s.order, cards: s.deck.map((e, i) => (s.owner[i] || s.flipped.includes(i) ? e : null)), owners: s.owner, dernier: s.dernier || null, flipped: s.flipped.length, lastPair: s.lastPair, total: s.deck.length / 2 };
  },
  // Écran télé : le tapis en grand, celui qui joue debout à côté, les piles de paires de chacun.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), T = tablee(), slot = h('div', { class: 'tv-mem' });
    const st = tvStage(root, h('div', { class: 'pt-tv', 'data-jeu': 'memory' }, slot, h('div', { class: 'pt-cote' }, sc.el, T.el)));
    const M = memoire(slot, T, g, () => {}, (r, v) => {
      const N = g.nameOf(v.cur), p = playerOf(r, v.cur);
      sc.maj({ p: p.pid ? p : { ...p, pid: v.cur }, cle: v.gid + v.cur, titre: v.phase === 'show' ? 'Raté !' : v.lastPair ? 'Paire trouvée !' : `À ${N} !`, sous: ditMemory(v, N), etat: v.phase === 'show' ? 'non' : '', joie: Object.keys(v.owners).length });
    });
    return {
      update(r, v) {
        if (v.phase === 'end') { M.fin(r, v, () => st.end(r, true)); return; }
        st.end(r, false);
        M.maj(r, v, false);
      },
      destroy() { M.destroy(); sc.destroy(); T.destroy(); },
    };
  },
  mount(root, g) {
    const T = tablee(), slot = h('div', { class: 'jeu-mem' }), E = ecranPlateau('memory', { tablee: T, plateau: slot });
    const jn = monde(g.ici ? 'ici' : 'online', E.el);
    root.append(jn);
    const M = memoire(slot, T, g, (i) => { buzz(8); g.send({ type: 'flip', i }); }, (r, v, neuf) => {
      const moi = v.cur === g.me, N = g.nameOf(v.cur), dit = moi && !g.hotseat;
      E.dire(v.phase === 'show' ? 'Raté !' : v.lastPair ? 'Paire trouvée !' : dit ? 'À toi !' : `À ${N} !`, ditMemory(v, dit ? null : N));
      if (neuf && moi && v.phase === 'play' && !v.flipped) buzz(20);
    });
    return {
      update(r, v) {
        if (!g.ici) jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { M.fin(r, v, () => jn.replaceChildren(...endScreen(r, g, 'Toutes les paires sont trouvées !'))); return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        M.maj(r, v, v.cur === g.me && v.phase === 'play');
      },
      destroy() { M.destroy(); T.destroy(); },
    };
  },
};
const ditMemory = (v, N) => (v.phase === 'show' ? 'Pas une paire : au suivant' : v.lastPair && !v.flipped ? (N ? `${N} rejoue` : 'Tu rejoues') : v.flipped ? 'Encore une carte…' : N ? 'Deux cartes à retourner' : 'Retourne deux cartes');
/** Le déroulé de Memory, le même au téléphone et à la télé : le tapis, les piles, les sons, la fin (une fois la dernière paire rangée). */
function memoire(slot, T, g, onFlip, textes) {
  let board = null, gid = null, lastKey = null, endT = null, finie = false;
  const tapis = (v) => { if (board && gid === v.gid) return; if (board) board.destroy(); board = memBoard(v.cards.length, onFlip, T.pile); gid = v.gid; lastKey = null; slot.replaceChildren(board.el); };
  function piles(r, v) {
    const n = {}, haut = {};
    for (const i of Object.keys(v.owners)) { const q = v.owners[i]; n[q] = (n[q] || 0) + 0.5; haut[q] = v.cards[i]; }
    if (v.lastPair && v.dernier) haut[v.lastPair] = v.dernier;
    const la = v.order.map((q) => r.players.find((p) => p.pid === q)).filter(Boolean);
    T.maj(la.map((p) => ({ p, nom: nom(g, p.pid), points: n[p.pid] || 0, pile: haut[p.pid] || '', actif: p.pid === v.cur && v.phase !== 'end' })));
  }
  let pilesT = 0;
  function maj(r, v, monTour) {
    clearTimeout(endT); finie = false;
    tapis(v);
    board.update(v, monTour);
    const key = `${v.gid}:${v.cur}:${v.phase}:${Object.keys(v.owners).length}:${v.flipped}`, neuf = key !== lastKey;
    textes(r, v, neuf);
    // Une paire est encore en route vers sa pile et le même joueur continue : rien à refaire.
    const enRoute = pilesT && !(neuf && v.lastPair && !v.flipped) && v.lastPair === v.cur && v.flipped;
    if (!enRoute && (neuf || !pilesT)) {
      clearTimeout(pilesT); pilesT = 0;
      // La pile grandit quand la paire y arrive ; le tour, lui, change tout de suite.
      if (neuf && lastKey && v.lastPair && !v.flipped) { const x = v.lastPair; pilesT = setTimeout(() => { pilesT = 0; piles(r, v); const p = T.perso(x); if (p) p.sauter(); }, ARRIVEE); setTimeout(() => sfx.ok(), 250); } else piles(r, v);
      if (neuf && v.phase === 'show') setTimeout(() => { sfx.bad(); const p = T.perso(v.cur); if (p) p.triste(); }, 300);
    }
    lastKey = key;
  }
  return {
    maj,
    fin(r, v, montrer) {
      if (finie) return;
      const avait = board && gid === v.gid && lastKey;
      if (avait) maj(r, v, false);
      finie = true;
      endT = setTimeout(montrer, avait ? ARRIVEE + 700 : 0);
    },
    destroy() { clearTimeout(endT); clearTimeout(pilesT); if (board) board.destroy(); },
  };
}

// =====================================================================
// YAM'S
// =====================================================================
export const yamsOnline = {
  id: 'yams', name: 'Yam\'s', short: '5 dés, 3 lancers, 13 combinaisons', emoji: '🎲', minPlayers: 2,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; les totaux sont sur la feuille
  defaults: {},
  settingsForm: () => h('p', { class: 'muted small' }, 'Chacun son tour : jusqu\'à 3 lancers, tu gardes les dés que tu veux, puis tu inscris ton score dans une case. Le plus gros total gagne.'),
  init(room) {
    const order = activePids(room);
    const s = { gid: uid(), order, cur: order[0], sheets: Object.fromEntries(order.map((p) => [p, {}])), phase: 'play' };
    ysTurn(s);
    return s;
  },
  action(room, s, pid, a) {
    if (s.phase !== 'play' || pid !== s.cur) return false;
    if (a.type === 'roll' && s.rolls < 3) { s.dice = s.dice.map((v, i) => (s.held[i] && s.rolls > 0 ? v : rollDie())); s.rolls++; s.anim++; return true; }
    if (a.type === 'hold' && s.rolls > 0 && s.rolls < 3 && Number.isInteger(a.i) && a.i >= 0 && a.i < 5) { s.held[a.i] = !s.held[a.i]; return true; }
    if (a.type === 'score' && s.rolls > 0 && YAMS_CATS.some((c) => c.id === a.c) && s.sheets[pid][a.c] == null) {
      s.sheets[pid][a.c] = yamsScore(a.c, s.dice);
      const p = playerOf(room, pid); if (p) p.score = yamsTotals(s.sheets[pid]).total;
      s.last = { pid, c: a.c, v: s.sheets[pid][a.c] };
      const done = (q) => Object.keys(s.sheets[q]).length >= YAMS_CATS.length;
      const on = s.order.filter((q) => room.players.some((x) => x.pid === q && x.on));
      if (on.every(done)) {
        for (const q of s.order) { const pp = playerOf(room, q); if (pp) pp.score = yamsTotals(s.sheets[q]).total; }
        s.phase = 'end'; return true;
      }
      const i = s.order.indexOf(s.cur);
      for (let k = 1; k <= s.order.length; k++) { const q = s.order[(i + k) % s.order.length]; if (on.includes(q) && !done(q)) { s.cur = q; break; } }
      ysTurn(s);
      return true;
    }
    return false;
  },
  onLeave(room, s, pid) { if (pid === s.cur) { const on = s.order.filter((q) => q !== pid && room.players.some((x) => x.pid === q && x.on)); if (on.length) { s.cur = on[0]; ysTurn(s); } } },
  view(room, s) { return { gid: s.gid, phase: s.phase, cur: s.cur, dice: s.dice, held: s.held, rolls: s.rolls, sheets: s.sheets, anim: s.anim, last: s.last, order: s.order }; },
  // Écran télé : celui qui joue debout au-dessus de la piste, et les feuilles de tout le monde.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), P = pisteDes(), T = tableYams();
    const st = tvStage(root, h('div', { class: 'pt-tv', 'data-jeu': 'yams' }, h('div', { class: 'pt-cote' }, sc.el, P.el), T.el));
    let vu = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { vu = null; return; }
        const p = playerOf(r, v.cur);
        sc.maj({ p: p.pid ? p : { ...p, pid: v.cur }, cle: `${v.gid}:${v.cur}`, titre: `À ${g.nameOf(v.cur)} !`, sous: v.rolls ? `Lancer ${v.rolls}/3` : v.last ? inscrit(v.last, g.nameOf(v.last.pid)) : 'Jusqu\'à 3 lancers' });
        P.maj(v);
        T.maj(joueursYams(r, v, g), v.sheets, { cur: v.cur, last: v.last });
        vu = suivreYams(v, vu, (pid) => T.perso(pid));
      },
      destroy() { sc.destroy(); P.destroy(); T.destroy(); },
    };
  },
  mount(root, g) {
    const T = tablee(), P = pisteDes(), F = feuilleYams(), dock = h('div', { class: 'host-dock' });
    const lancer = () => g.send({ type: 'roll' });
    const bouton = h('button', { class: 'btn btn-primary btn-big', onclick: lancer });
    dock.append(bouton);
    const E = ecranPlateau('yams', { tablee: T, plateau: [P.el, F.el], bouton: dock });
    const jn = monde(g.ici ? 'ici' : 'online', E.el);
    root.append(jn);
    let vu = null, tour = null, regarde = null, der = null, fin = null;
    const gestes = { lancer, garder: (i) => { g.send({ type: 'hold', i }); sfx.tick(); } };
    const inscrire = (c) => { sfx.pop(); g.send({ type: 'score', c }); };
    function peindre() {
      const [r, v] = der, moi = v.cur === g.me, dit = moi && !g.hotseat, N = g.nameOf(v.cur);
      const k = `${v.gid}:${v.cur}`;
      if (k !== tour) { if (tour !== null || moi) { if (moi) { sfx.go(); buzz(30); } } tour = k; regarde = null; } // nouveau tour : la feuille de celui qui joue
      const qui = regarde && v.sheets[regarde] ? regarde : v.cur, js = joueursYams(r, v, g);
      T.maj(js.map((x) => ({ ...x, points: yamsTotals(v.sheets[x.p.pid] || {}).total, actif: x.p.pid === v.cur, vu: x.p.pid === qui })), js.length > 1 ? (pid) => { regarde = pid; peindre(); } : null);
      E.dire(dit ? 'À toi !' : `À ${N} !`, !v.rolls ? (v.last ? inscrit(v.last, nom(g, v.last.pid)) : moi ? 'Lance les dés' : 'Les dés vont rouler…') : !moi ? `Lancer ${v.rolls} sur 3` : v.rolls < 3 ? 'Touche les dés à garder, ou une case' : 'Choisis une case');
      if (P.maj(v, moi ? gestes : null) && vu !== null) buzz(20);
      F.maj({ cle: v.gid + qui, titre: qui === g.me && !g.hotseat ? 'Ta feuille' : `Feuille ${de(g.nameOf(qui))}`, feuille: v.sheets[qui] || {}, des: v.dice }, moi && v.rolls && qui === v.cur ? inscrire : null);
      dock.hidden = !moi;
      bouton.disabled = v.rolls >= 3;
      const t = !v.rolls ? 'Lancer les dés' : v.rolls < 3 ? `Relancer (encore ${3 - v.rolls})` : 'Plus de lancer';
      if (bouton.textContent !== t) bouton.textContent = t;
      vu = suivreYams(v, vu, (pid) => T.perso(pid));
    }
    return {
      update(r, v) {
        if (!g.ici) jn.dataset.m = modeDe(r);
        if (v.phase === 'end') {
          if (fin) fin.destroy();
          fin = tableYams(); fin.maj(joueursYams(r, v, g), v.sheets);
          jn.replaceChildren(cote(endScreen(r, g, 'Fin de la partie de Yam\'s !'), [fin.el]).el);
          tour = 'fin'; vu = null; return;
        }
        if (E.el.parentNode !== jn) { jn.replaceChildren(E.el); if (fin) { fin.destroy(); fin = null; } }
        der = [r, v];
        peindre();
      },
      destroy() { T.destroy(); P.destroy(); if (fin) fin.destroy(); },
    };
  },
};
const joueursYams = (r, v, g) => v.order.map((q) => ({ p: r.players.find((p) => p.pid === q) || { pid: q, name: g.nameOf(q), on: false }, nom: nom(g, q) }));
/** Une case vient d'être remplie : le joueur réagit. Renvoie ce qui est maintenant vu. */
function suivreYams(v, vu, perso) {
  const k = `${v.gid}:` + (v.last ? `${v.last.pid}:${v.last.c}` : '');
  if (vu !== null && vu !== k) reagirYams(v.last && perso(v.last.pid), v.last);
  return k;
}
function ysTurn(s) { s.dice = [1, 1, 1, 1, 1]; s.held = [false, false, false, false, false]; s.rolls = 0; s.anim = (s.anim || 0) + 1; }
