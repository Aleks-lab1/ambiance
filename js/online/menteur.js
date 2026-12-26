// Menteur ! : dés de bluff. Chacun voit ses dés en secret, on surenchérit sur le total de la table.
import { h, uid, shuffle, seg, toggleRow, randInt } from '../ui.js';
import { podium, dieFace } from '../common.js';
import { sfx, buzz } from '../sfx.js';
import { monde, modeDe, remplir, pluriel } from '../partie.js';
import { scene } from '../defi-vue.js';
import { tablee, ecranPlateau } from '../plateau-vue.js';
import { annonce, gobelet, choixAnnonce, tableDes, compte } from '../perudo-vue.js';
import { TV_PID } from './kit.js';

const player = (room, pid) => room.players.find((p) => p.pid === pid);
const aliveList = (s) => s.order.filter((p) => s.dice[p] > 0);
const totalDice = (s) => aliveList(s).reduce((t, p) => t + s.dice[p], 0);

function nextAlive(s, pid) {
  const n = s.order.length;
  const i = s.order.indexOf(pid);
  for (let k = 1; k <= n; k++) { const q = s.order[(i + k) % n]; if (s.dice[q] > 0) return q; }
  return pid;
}

function skipOffline(room, s) {
  for (let k = 0; k < s.order.length; k++) {
    const p = player(room, s.turn);
    if (p && p.on && s.dice[s.turn] > 0) return false;
    s.turn = nextAlive(s, s.turn);
  }
  return true;
}

function startRound(room, s, starter) {
  s.round++;
  for (const p of s.order) s.rolls[p] = Array.from({ length: s.dice[p] }, () => randInt(1, 6)).sort((a, b) => a - b);
  s.bid = null;
  s.history = [];
  s.result = null;
  s.phase = 'bid';
  s.turn = starter;
  skipOffline(room, s);
}

export function validBid(bid, q, f, total, jokers) {
  if (!Number.isInteger(q) || !Number.isInteger(f)) return false;
  if (f < (jokers ? 2 : 1) || f > 6 || q < 1 || q > total) return false;
  if (!bid) return true;
  return q > bid.q || (q === bid.q && f > bid.f);
}

function resolve(room, s, caller) {
  const { q, f, pid: bidder } = s.bid;
  let count = 0;
  for (const p of aliveList(s)) for (const d of s.rolls[p]) if (d === f || (s.st.jokers && d === 1)) count++;
  const bidOk = count >= q;
  const loser = bidOk ? caller : bidder;
  s.dice[loser]--;
  s.result = { caller, bidder, q, f, count, bidOk, loser, rolls: { ...s.rolls }, eliminated: s.dice[loser] === 0 };
  if (!s.dice[loser]) (s.sortis || (s.sortis = [])).unshift({ pid: loser, m: s.round }); // le dernier sorti en premier
  const left = aliveList(s);
  if (left.length <= 1) {
    s.phase = 'end';
    s.winner = left[0] || null;
    const w = player(room, s.winner);
    if (w) w.score += 1;
  } else {
    s.phase = 'reveal';
    s.nextStarter = s.dice[loser] > 0 ? loser : nextAlive(s, loser);
  }
}

export default {
  id: 'menteur',
  name: 'Perudo',
  short: 'Dés de bluff',
  emoji: '🎲',
  minPlayers: 2,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; chacun est montré avec ses dés
  defaults: { dice: 5, jokers: true },

  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Dés par joueur', seg([3, 4, 5].map((n) => ({ value: n, label: String(n) })), st.dice, (v) => set({ dice: v }))),
      toggleRow('🃏 Les 1 sont des jokers', 'Ils comptent comme n\'importe quelle valeur (on ne peut alors pas annoncer de 1).', st.jokers, (v) => set({ jokers: v })));
  },

  init(room, st) {
    const order = shuffle(room.players.filter((p) => p.on).map((p) => p.pid));
    const s = { gid: uid(), st, order, dice: Object.fromEntries(order.map((p) => [p, st.dice])), rolls: {}, round: 0, winner: null };
    startRound(room, s, order[0]);
    return s;
  },

  action(room, s, pid, a) {
    if (a.type === 'bid' && s.phase === 'bid' && pid === s.turn) {
      const q = Number(a.q), f = Number(a.f);
      if (!validBid(s.bid, q, f, totalDice(s), s.st.jokers)) return false;
      s.bid = { q, f, pid };
      s.history.push(s.bid);
      s.turn = nextAlive(s, pid);
      skipOffline(room, s);
      return true;
    }
    if (a.type === 'call' && s.phase === 'bid' && pid === s.turn && s.bid) { resolve(room, s, pid); return true; }
    if (a.type === 'next' && pid === room.host && s.phase === 'reveal') { startRound(room, s, s.nextStarter); return true; }
    return false;
  },

  tick(room, s) {
    if (s.phase !== 'bid') return false;
    const p = player(room, s.turn);
    if (!p || !p.on) { skipOffline(room, s); return true; }
    return false;
  },

  view(room, s, pid) {
    return {
      gid: s.gid, phase: s.phase, round: s.round,
      myDice: s.rolls[pid] || [], dice: s.dice, order: s.order, turn: s.turn,
      bid: s.bid, history: s.history.slice(-6), total: totalDice(s), jokers: s.st.jokers,
      result: s.phase !== 'bid' ? s.result : null, winner: s.winner,
      sortis: s.phase === 'end' ? s.sortis || [] : null,
    };
  },

  // Écran télé : l'annonce en grand, les dés de chacun face cachée ; à « Menteur ! » ils se retournent et on compte.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), A = annonce(), C = compte(), T = tableDes(), slot = h('div', { class: 'prd-haut' }, A.el);
    const jeu = h('div', { class: 'pt-tv', 'data-jeu': 'perudo' }, h('div', { class: 'pt-cote' }, sc.el), h('div', { class: 'prd-tapis' }, slot, T.el));
    const box = h('div', { class: 'tv-fill' }, jeu);
    root.append(box);
    const R = derouler(T, C, g, {
      dire(v, x) { const p = joueur(x.room, x.qui, g); sc.maj({ p, cle: `${v.gid}:${v.round}:${x.qui}`, titre: x.titre, sous: x.sous, etat: x.etat || '', tampon: x.etat ? '−1 dé' : '' }); },
      podium(room, v) { box.replaceChildren(h('div', { class: 'tv-end' }, h('h1', null, `🏆 ${g.nameOf(v.winner)} gagne !`), h('div', { class: 'tv-podium' }, podium(rangs(room, v, g, true))))); },
    });
    return {
      update(room, v) {
        if (v.phase !== 'end' && jeu.parentNode !== box) box.replaceChildren(jeu);
        remplir(slot, v.phase === 'bid' ? 'a' : 'c', () => (v.phase === 'bid' ? A.el : C.el));
        if (v.phase === 'bid') {
          R.arret();
          majAnnonce(A, room, v, g);
          T.maj(v.order.map((pid) => ({ p: joueur(room, pid, g), nom: g.nameOf(pid), n: v.dice[pid], actif: pid === v.turn })));
          sc.maj({ p: joueur(room, v.turn, g), cle: `${v.gid}:${v.round}:${v.turn}`, titre: `À ${g.nameOf(v.turn)} !`, sous: v.bid ? 'Surenchérir, ou crier «\u00a0Menteur\u00a0!\u00a0»' : 'Première annonce de la manche' });
        } else R.maj(room, v);
      },
      destroy() { R.destroy(); sc.destroy(); A.destroy(); T.destroy(); },
    };
  },

  mount(root, g) {
    const T = tablee(), A = annonce(), G = gobelet(), D = tableDes(), C = compte();
    const annoncer = h('button', { class: 'btn btn-primary btn-big', onclick: () => { const c = X.choix(); if (!c) return; sfx.pop(); g.send({ type: 'bid', q: c.q, f: c.f }); } });
    const menteur = h('button', { class: 'btn prd-menteur', onclick: () => { buzz([60, 40, 100]); g.send({ type: 'call' }); } }, 'Menteur !');
    const suivante = h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, 'Manche suivante');
    const dock = h('div', { class: 'host-dock' }), slot = h('div', { class: 'prd-slot' });
    let der = null;
    const X = choixAnnonce(() => bouton());
    const E = ecranPlateau('perudo', { tablee: T, plateau: slot, bouton: dock });
    const jn = monde('online', E.el);
    root.append(jn);
    const nom = (pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
    function bouton() {
      const c = X.choix(), v = der;
      annoncer.disabled = !c;
      remplir(annoncer, c ? c.q + ':' + c.f : '', () => (c ? ['Annoncer ', h('span', { class: 'prd-petit' }, `${c.q} ×`, dieFace(c.f, 'xs'))] : 'Rien au-dessus'));
      G.maj({ cle: `${v.gid}:${v.round}`, des: v.myDice, vise: v.turn === g.me && c ? c.f : 0, jokers: v.jokers });
    }
    const R = derouler(D, C, g, {
      dire(v, x) { E.dire(x.titre, x.sous); dock.hidden = !(x.etat && g.isHost && v.phase === 'reveal'); if (x.etat && v.result.loser === g.me) buzz([80, 50, 120]); },
      podium(room, v) { jn.replaceChildren(h('div', { class: 'center' }, h('h2', null, v.winner === g.me ? 'Tu as gagné !' : `${g.nameOf(v.winner)} gagne !`)), podium(rangs(room, v, g)), g.hostBar()); },
    });
    let lastKey = null;
    return {
      update(room, v) {
        jn.dataset.m = modeDe(room);
        der = v;
        if (v.phase !== 'end' && E.el.parentNode !== jn) jn.replaceChildren(E.el);
        const enchere = v.phase === 'bid', moi = enchere && v.turn === g.me;
        E.el.dataset.phase = enchere ? 'bid' : 'reveal';
        T.el.hidden = !enchere;
        remplir(slot, enchere ? 'a' : 'c', () => (enchere ? [A.el, G.el, X.el] : [C.el, D.el]));
        remplir(dock, moi ? (v.bid ? 'deux' : 'un') : 'next', () => (moi ? (v.bid ? [menteur, annoncer] : [annoncer]) : [suivante]));
        if (!enchere) { R.maj(room, v); lastKey = null; return; }
        R.arret();
        T.maj(v.order.map((pid) => ({ p: joueur(room, pid, g), nom: nom(pid), des: v.dice[pid], actif: pid === v.turn })));
        majAnnonce(A, room, v, g);
        E.dire(moi ? 'À toi !' : `À ${g.nameOf(v.turn)} !`, moi ? (v.bid ? 'Annonce plus haut, ou crie «\u00a0Menteur\u00a0!\u00a0»' : 'Combien de dés pareils en tout ?') : v.myDice.length ? `${v.total} dés sur la table` : 'Tu n\'as plus de dés : regarde la fin');
        X.maj({ cle: `${v.gid}:${v.round}:${v.bid ? v.bid.q + '-' + v.bid.f : ''}`, bid: v.bid, total: v.total, jokers: v.jokers });
        X.el.hidden = !moi || !X.choix(); dock.hidden = !moi;
        bouton();
        const key = `${v.gid}:${v.round}:${v.turn}:${v.history.length}`;
        if (key !== lastKey) { if (moi) { sfx.go(); buzz([50, 30, 50]); } else if (lastKey) sfx.pop(); }
        lastKey = key;
      },
      destroy() { R.destroy(); T.destroy(); A.destroy(); G.destroy(); D.destroy(); },
    };
  },
};

const joueur = (room, pid, g) => player(room, pid) || { pid, name: g.nameOf(pid), on: false };
function majAnnonce(A, room, v, g) {
  const b = v.bid, nom = (pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
  A.maj({ cle: `${v.gid}:${v.round}`, bid: b, nom: b ? nom(b.pid) : '', p: b ? joueur(room, b.pid, g) : null, avant: v.history.slice(-3, -1).map((x) => ({ nom: nom(x.pid), q: x.q, f: x.f })),
    info: `Manche ${v.round} : ${v.total} dés sur la table${v.jokers ? ', les 1 sont des jokers' : ''}` });
}
/** Le podium : le gagnant, puis du dernier sorti au premier. */
function rangs(room, v, g, tele = false) {
  const sortis = new Map((v.sortis || []).map((x) => [x.pid, x.m]));
  const ordre = [v.winner, ...sortis.keys()].filter((p, i, t) => p && t.indexOf(p) === i);
  return ordre.map((pid, i) => ({ name: g.nameOf(pid), score: 0, rank: i + 1, me: !tele && pid === g.me, perso: joueur(room, pid, g).perso, label: i ? `Manche ${sortis.get(pid)}` : pluriel(v.dice[pid], 'dé') }));
}
/** « Menteur ! » : on retourne tous les dés, on compte, le verdict tombe ; après le dernier, le podium. Le même au téléphone et à la télé. */
function derouler(T, C, g, vers) {
  let cle = null, fini = false, tard = 0, der = null;
  const toi = (pid) => pid === g.me;
  function ligne(v, fin) {
    const r = v.result, L = g.nameOf(r.loser), B = g.nameOf(r.bidder), A = g.nameOf(r.caller);
    if (!fin) return { room: der[0], qui: r.caller, titre: '«\u00a0Menteur\u00a0!\u00a0»', sous: toi(r.caller) ? `Tu ne crois pas ${B}` : toi(r.bidder) ? `${A} ne te croit pas` : `${A} ne croit pas ${B}` };
    return { room: der[0], qui: r.loser, etat: 'non', titre: r.bidOk ? 'C\'était vrai !' : 'C\'était du bluff !', sous: (toi(r.loser) ? 'Tu perds un dé' : `${L} perd un dé`) + (r.eliminated ? (toi(r.loser) ? ' : c\'est fini pour toi' : ' : plus aucun dé') : '') };
  }
  const arret = () => { clearTimeout(tard); tard = 0; cle = null; fini = false; };
  return {
    arret,
    maj(room, v) {
      der = [room, v];
      const r = v.result;
      if (!r) { if (v.phase === 'end') vers.podium(room, v); return; }
      const k = `${v.gid}:${v.round}`;
      if (k === cle) { if (fini === 'podium') vers.podium(room, v); else vers.dire(v, ligne(v, fini)); return; }
      cle = k; fini = false;
      C.ouvrir(k, r, toi(r.bidder) ? 'Toi' : g.nameOf(r.bidder));
      vers.dire(v, ligne(v, false));
      sfx.bad();
      T.maj(v.order.filter((pid) => (r.rolls[pid] || []).length).map((pid) => ({ p: joueur(room, pid, g), nom: toi(pid) ? 'Toi' : g.nameOf(pid), n: r.rolls[pid].length, des: r.rolls[pid], actif: pid === r.bidder, perd: pid === r.loser })), k, { f: r.f, jokers: v.jokers },
        (n) => C.monte(n), () => {
          fini = true; C.fin(r); r.bidOk ? sfx.ok() : sfx.end();
          vers.dire(der[1], ligne(der[1], true));
          const p = T.perso(r.loser); if (p) p.triste();
          const q = T.perso(r.bidOk ? r.bidder : r.caller); if (q) q.sauter();
          if (der[1].phase === 'end') tard = setTimeout(() => { fini = 'podium'; vers.podium(der[0], der[1]); }, 2600);
        });
    },
    destroy: arret,
  };
}
