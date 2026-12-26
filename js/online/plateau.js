// Jeux de plateau en ligne : Bataille navale (le gagnant reste), Memory, Yam's.
import { h, uid, seg } from '../ui.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { monde, modeDe, de, remplir } from '../partie.js';
import { scene } from '../defi-vue.js';
import { tablee, ecranPlateau, memBoard, ARRIVEE, pisteDes, feuilleYams, tableYams, inscrit, reagirYams } from '../plateau-vue.js';
import { couleurPerso } from '../perso.js';
import { duel } from '../grille-vue.js';
import { mer, resteFlotte, bruitTir, CHUTE } from '../bataille-vue.js';
import { activePids, nextOn, isOn, addScore, playerOf, endScreen, TV_PID, tvStage, cote } from './kit.js';
import { BN, randomFleet, deplacerBateau, fire, memDeck, YAMS_CATS, yamsScore, yamsTotals, rollDie } from '../plateau-core.js';

// En mode « chacun son tour » sur un seul téléphone (g.hotseat), on affiche toujours les prénoms.
const nom = (g, pid) => (pid === g.me && !g.hotseat ? 'Toi' : g.nameOf(pid));

// =====================================================================
// BATAILLE NAVALE
// =====================================================================
export const batailleOnline = {
  id: 'bataille', name: 'Bataille navale', short: 'Coule la flotte adverse, le gagnant reste', emoji: '🚢', minPlayers: 2,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; les victoires sont à côté de chaque capitaine
  defaults: {},
  settingsForm: () => h('p', { class: 'muted small' }, 'Grille 8 × 8, 5 bateaux que tu places comme tu veux. Touché = tu rejoues. Le gagnant reste et affronte le suivant.'),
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
      if (a.type === 'bouge' && !s.ready[k]) { const f = deplacerBateau(s.fleets[k], a.k, a.r, a.c, a.debout); if (f) s.fleets[k] = f; return !!f; }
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
      const q = bnSuivant(room, s);
      if (q) { const loser = s.duo[1 - s.winner]; s.duo[1 - s.winner] = q; s.queue.push(loser); s.first = 1 - s.winner; } else s.first = 1 - s.first;
      bnNew(s);
      return true;
    }
    return false;
  },
  onJoin(room, s, pid) { if (!s.duo.includes(pid) && !s.queue.includes(pid)) s.queue.push(pid); },
  onLeave(room, s, pid) { const k = s.duo.indexOf(pid); const q = k >= 0 && bnSuivant(room, s); if (q) { s.duo[k] = q; bnNew(s); } },
  view(room, s, pid) {
    const k = s.duo.indexOf(pid);
    return { gid: s.gid, n: s.n, phase: s.phase, duo: s.duo, queue: s.queue, turn: s.turn, me: k, ready: s.ready, last: s.last, winner: s.winner,
      myFleet: k >= 0 ? s.fleets[k] : null, shotsOn: s.shots, // shots[i] = tirs reçus par le joueur i
      fleets: s.phase === 'over' ? s.fleets : null };
  },
  // Écran télé : les deux mers côte à côte, chaque capitaine à côté de la sienne (les tirs seulement : les bateaux restent cachés jusqu'à la fin).
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) { return this.mount(root, { ...g, me: TV_PID, isHost: false, send() {}, hostBar: () => null }, true); },
  mount(root, g, tele = false) {
    const D = duel(), M = [mer(), mer()], F = [resteFlotte(), resteFlotte()], jn = tele ? D.el : monde(g.ici ? 'ici' : 'online', D.el);
    D.el.classList.add('bn'); F.forEach((f, k) => D.sousNom(k, f.el));
    D.plateau.append(M[0].el, M[1].el);
    root.append(jn);
    let lastKey = null, tard = 0, der = null;
    const moi = (pid) => pid === g.me;
    // Mon côté est toujours à gauche ; un spectateur voit les deux capitaines dans leur ordre.
    const ordre = (v) => (v.me === 1 ? [1, 0] : [0, 1]);
    function dit(v, k) {
      const pid = v.duo[k], l = v.last && v.last.by === k ? v.last.res : '';
      if (v.phase === 'place') return v.ready[k] ? 'Flotte prête !' : moi(pid) ? 'Place ta flotte' : 'Place sa flotte…';
      if (v.phase === 'over') return k === v.winner ? 'Gagné !' : g.ici && !moi(pid) ? 'Plus un bateau !' : `${moi(pid) ? 'Tu prends' : 'Prend'} ${sip(2)}`;
      if (k !== v.turn) return l === 'miss' ? 'À l\'eau !' : '';
      const debut = l === 'sunk' ? 'Coulé ! ' : l === 'hit' ? 'Touché ! ' : '';
      return debut + (moi(pid) ? (debut ? 'Tire encore' : 'À toi de tirer !') : debut ? 'Rejoue' : 'Vise…');
    }
    function capitaines(r, v) {
      const o = ordre(v), over = v.phase === 'over', suite = over && (g.isHost || v.me >= 0);
      o.forEach((k, cote) => {
        const pid = v.duo[k], p = playerOf(r, pid), gagne = over && k === v.winner;
        D.maj(cote, { p: p && p.pid ? p : { pid, name: g.nameOf(pid), on: false }, cle: pid, nom: nom(g, pid), points: (p && p.score) || 0, signe: '', actif: gagne || (v.phase === 'play' && k === v.turn) || (v.phase === 'place' && !v.ready[k]), etat: !over ? '' : gagne ? 'ok' : 'non', dit: dit(v, k) });
        F[cote].maj(v.shotsOn[k]);
      });
      const attente = v.queue.map((q) => playerOf(r, q)).filter(Boolean), boutons = suite || (v.phase === 'place' && v.me >= 0 && !v.ready[v.me]);
      D.file(boutons ? [] : attente, (q) => nom(g, q));
      D.bas.hidden = boutons || !attente.length; D.el.dataset.file = D.bas.hidden ? '0' : '1'; D.dock.hidden = !boutons;
      remplir(D.dock, boutons ? `${v.gid}:${v.n}:${v.phase}` : '', () => (!boutons ? null : suite
        ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'again' }) }, attente.some((p) => p.on) ? 'Au suivant !' : 'Revanche')
        : [h('button', { class: 'btn', onclick: () => { g.send({ type: 'shuffle' }); sfx.clack(); } }, '🔀 Mélanger'), h('button', { class: 'btn btn-primary btn-big', onclick: () => { sfx.pop(); g.send({ type: 'ready' }); } }, 'Prêt !')]));
    }
    function reagir(v) {
      const o = ordre(v), l = v.last, tireur = D.perso(o.indexOf(l.by)), cible = D.perso(o.indexOf(1 - l.by));
      bruitTir(l.res, v.me >= 0 && l.by !== v.me);
      if (v.phase === 'over') { v.me === v.winner ? sfx.fanfare() : sfx.end(); return; } // les personnages suivent déjà la fin
      if (l.res === 'sunk') { if (tireur) tireur.sauter(); if (cible) cible.triste(); }
      if (v.me === v.turn && l.by !== v.me) buzz(20);
    }
    return {
      update(r, v) {
        if (!tele && !g.ici) jn.dataset.m = modeDe(r);
        const o = ordre(v), ici = v.me >= 0, bataille = `${v.gid}:${v.n}`, place = v.phase === 'place';
        const key = `${bataille}:${v.phase}:${v.turn}:${JSON.stringify(v.last)}`, neuf = key !== lastKey && lastKey !== null;
        D.el.dataset.vue = ici ? 'mienne' : 'deux'; D.el.dataset.phase = v.phase;
        const couleur = (k) => couleurPerso(((playerOf(r, v.duo[k]) || {}).perso || {}).couleur);
        const monTour = v.phase === 'play' && v.me === v.turn;
        let vole = false;
        o.forEach((k, c) => {
          const mienne = ici && k === v.me, tirs = v.shotsOn[k], flotte = v.fleets ? v.fleets[k] : mienne ? v.myFleet : null;
          M[c].titre(tele ? '' : mienne ? (place && !v.ready[k] ? 'Glisse tes bateaux, touche-les pour les tourner' : 'Ta flotte') : ici ? (g.ici ? 'Tire ici' : `Chez ${g.nameOf(v.duo[k])}`) : `La mer ${de(g.nameOf(v.duo[k]))}`);
          if (place && mienne) M[c].placer({ cle: bataille, bateaux: flotte, couleur: couleur(k), surPlace: v.ready[k] ? null : (n, l, col, debout) => g.send({ type: 'bouge', k: n, r: l, c: col, debout }) });
          else vole = M[c].maj({ cle: bataille, tirs, bateaux: flotte, couleur: couleur(k), vise: v.phase === 'play' && v.turn !== k, dernier: v.last && v.last.by !== k ? v.last.i : -1, surTir: monTour && !mienne ? (i) => g.send({ type: 'fire', i }) : null }) || vole;
        });
        clearTimeout(tard); if (der) { const f = der; der = null; f(); } // deux tirs très rapprochés : le premier finit tout de suite
        const suite = () => { der = null; capitaines(r, v); if (neuf && v.last) reagir(v); };
        if (neuf && vole) { der = suite; tard = setTimeout(suite, CHUTE); } else suite();
        lastKey = key;
      },
      destroy() { clearTimeout(tard); D.destroy(); M.forEach((m) => m.destroy()); },
    };
  },
};
/** Le prochain capitaine : le premier de la file qui est là. */
function bnSuivant(room, s) {
  const i = s.queue.findIndex((p) => isOn(room, p));
  return i < 0 ? null : s.queue.splice(i, 1)[0];
}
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
