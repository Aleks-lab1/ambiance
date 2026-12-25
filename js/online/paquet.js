// Jeux de cartes à jouer en ligne, chacun son tour : Le Roi, Plus ou moins, Le Bus.
// Le joueur dont c'est le tour joue sur son téléphone (l'hôte peut jouer à sa place), les autres regardent.
import { h, uid, shuffle, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, oups, nextOn, playerOf, endScreen, TV_PID, tvStage } from './kit.js';
import { rule, RANKS as ROI_RANKS, SUITS as ROI_SUITS } from '../games/roi.js';
import { newDeck, STEPS, stepOk } from '../games/paquet.js';
import { monde, modeDe } from '../partie.js';
import { scene } from '../defi-vue.js';
import { de, tableRoi, tablePM, tableBus, sceneRoi, scenePM, sceneBus, questionBus, boutonsPM, boutonsBus } from '../cartes-vue.js';

const tourSeg = (st, set, label = 'Tours par joueur') => h('label', { class: 'field' }, label, seg([1, 2, 3].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));
const drawFrom = (s) => { if (!s.deck.length) s.deck = newDeck(); return s.deck.pop(); };
const points = (n) => `${n} point${n > 1 ? 's' : ''}`;
const TIRAGE = 420; // la carte finit de se retourner : le verdict tombe seulement après

/** Ce que la scène doit savoir de celui qui joue (`pid`) et du suivant, vu par `moi` (null : la télé). */
function qui(room, v, pid, nom, moi = null) {
  const p = playerOf(room, pid), s = v.suiv && v.suiv !== pid && room.players.find((x) => x.pid === v.suiv), me = pid === moi, N = nom(pid);
  return { p: p.pid ? p : { ...p, pid }, cle: `${v.gid}:${v.turn || ''}:${pid}`, moi: me, autre: !me, nom: N, appel: me ? 'À toi !' : `Au tour ${de(N)}`, suiv: s ? { p: s, nom: s.pid === moi ? 'Toi' : nom(s.pid) } : null };
}

/**
 * Le même déroulé pour les trois jeux, au téléphone et à la télé : la table bouge tout de suite, puis (la carte retournée) la scène, les
 * phrases et les boutons. J = { table(), scene, tire(v) : une carte vient d'être tirée ?, majTable(table, room, v, sur), info(v, …),
 * boutons(v, …), son(v, me, avant), fin: titre du podium, sousFin }.
 */
function derouler(J, g, tele, poser) {
  let cle = null, attente = 0, suite = null, bruit = null; // bruit : { avant } tant que le son de l'étape n'est pas joué
  const reste = () => { clearTimeout(attente); attente = 0; const f = suite; suite = null; if (f) f(); };
  return {
    maj(r, v) {
      const k = `${v.gid}:${v.n}:${v.phase}:${v.turn || ''}`, fresh = k !== cle, tire = fresh && cle !== null && J.tire(v), avant = cle;
      cle = k;
      const me = !tele && v.who === g.me;
      if (fresh) bruit = { avant };
      suite = () => { poser(r, v, k, me); const b = bruit; bruit = null; if (b) J.son(v, me, b.avant, tele); };
      if (tire) { sfx.card(); clearTimeout(attente); attente = setTimeout(reste, TIRAGE); } else if (!attente) reste();
      return tire;
    },
    oublie() { clearTimeout(attente); attente = 0; suite = bruit = cle = null; },
  };
}

function monter(J, root, g) {
  const sc = scene(), table = J.table(), info = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
  const df = h('div', { class: 'df ct-df', 'data-jeu': J.id }, h('div', { class: 'df-g' }, sc.el), h('div', { class: 'df-d' }, table.el, info, dock)), jn = monde('online', df);
  root.append(jn);
  let vuCle = null, finie = false;
  const envoyer = (a) => { g.send(a); sfx.pop(); };
  const D = derouler(J, g, false, (r, v, k, me) => {
    const can = me || g.isHost, moi = r.players.find((p) => p.pid === g.me);
    sc.maj({ ...J.scene(v, qui(r, v, J.star ? J.star(v) : v.who, g.nameOf, g.me)), plus: J.fin && moi ? `🏆 ${points(moi.score)}` : '' });
    dock.inert = !!J.bloque && v.phase === 'show'; // raté : on regarde, l'hôte repart tout seul
    const c = `${k}:${can}`;
    if (c === vuCle) return;
    vuCle = c;
    info.replaceChildren(...J.info(v, g).filter(Boolean), ...(can && !me && !(J.fini == null ? void 0 : J.fini(v)) ? [h('p', { class: 'status-line' }, 'Tu peux aussi toucher à sa place.')] : []));
    const l = (J.fini == null ? void 0 : J.fini(v)) ? [g.hostBar()] : can ? J.boutons(v, envoyer, me, g.nameOf(v.who)).filter(Boolean) : [];
    dock.replaceChildren(...l);
    dock.classList.toggle('quatre', l.length > 2);
    dock.hidden = !l.length;
  });
  return {
    update(r, v) {
      jn.dataset.m = modeDe(r);
      if (J.fin && v.phase === 'end') { finie = true; D.oublie(); jn.replaceChildren(...endScreen(r, g, J.fin, h('p', { class: 'center' }, J.sousFin))); return; }
      if (finie) { finie = false; vuCle = null; jn.replaceChildren(df); }
      const can = v.who === g.me || g.isHost;
      if (D.maj(r, v) && J.bloque) dock.inert = true;
      J.majTable(table, r, v, g, can ? envoyer : null);
    },
    destroy() { D.oublie(); sc.destroy(); table.destroy(); },
  };
}

function monterTele(J, root, g) {
  const sc = scene(), table = J.table(), info = h('div', { class: 'ct-info' });
  const st = tvStage(root, h('div', { class: 'df-tv ct-tv', 'data-jeu': J.id }, sc.el, h('div', { class: 'ct-d' }, table.el, info)));
  let vuCle = null;
  const D = derouler(J, g, true, (r, v, k) => {
    sc.maj(J.scene(v, qui(r, v, J.star ? J.star(v) : v.who, g.nameOf)));
    if (k !== vuCle) { vuCle = k; info.replaceChildren(...J.info(v, g).filter(Boolean)); }
  });
  return {
    update(r, v) {
      if (st.end(r, !!J.fin && v.phase === 'end')) { D.oublie(); vuCle = null; return; }
      D.maj(r, v);
      J.majTable(table, r, v, g, null);
    },
    destroy() { D.oublie(); sc.destroy(); table.destroy(); },
  };
}

// =====================================================================
// LE ROI
// =====================================================================
const ROI = {
  id: 'roi', table: tableRoi, scene: sceneRoi, tire: (v) => !!v.card, fini: (v) => v.phase === 'end',
  star: (v) => (v.phase === 'end' ? v.by : v.who), // à la fin : celui qui a tiré le 4e Roi
  majTable(t, r, v, g, sur) {
    const p = v.card && playerOf(r, v.by);
    t.maj({ ...v, de: v.card ? { p: p.pid ? p : { ...p, pid: v.by }, texte: v.by === g.me ? 'Ta carte' : `Carte ${de(g.nameOf(v.by))}` } : null }, sur && v.phase === 'draw' ? () => sur({ type: 'draw' }) : null);
  },
  info: () => [],
  boutons: (v, sur, me, N) => [h('button', { class: 'btn btn-primary btn-big', onclick: () => sur({ type: 'draw' }) }, me ? 'Piocher une carte' : `Piocher pour ${N}`)],
  son(v, me, avant, tele) {
    if (v.phase === 'end') { if (avant || !tele) { sfx.boom(); buzz(tele ? 0 : [200, 100, 200]); } return; }
    if (v.card && avant && v.card.r === 'R') { sfx.fanfare(); if (!tele) buzz(60); }
    if (me) buzz([30, 30, 30]);
  },
};

export const roiOnline = {
  id: 'roi', name: 'Le Roi', short: 'Chacun pioche : une carte, une règle', emoji: '👑', minPlayers: 2,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; pas de points
  defaults: {},
  settingsForm() {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Chacun pioche une carte sur son téléphone, à son tour. Celui qui tire le 4e Roi a perdu !'),
      h('details', null, h('summary', null, '📜 Les règles des cartes'),
        h('div', { class: 'col small' }, ROI_RANKS.map((r) => { const x = rule(r); return h('div', null, h('b', null, `${r} · ${x.emoji} ${x.t} : `), h('span', { class: 'muted' }, x.d)); }))));
  },
  init(room, st) {
    const order = shuffle(activePids(room));
    const deck = shuffle(ROI_RANKS.flatMap((r) => ROI_SUITS.map(([s, red]) => ({ r, s, red }))));
    return { gid: uid(), st, order, who: order[0], deck, kings: 0, card: null, by: null, n: 0, phase: 'draw' };
  },
  action(room, s, pid, a) {
    if (a.type !== 'draw' || s.phase !== 'draw' || (pid !== s.who && pid !== room.host)) return false;
    s.card = s.deck.pop();
    s.by = s.who;
    s.n++;
    if (s.card.r === 'R') s.kings++;
    if (s.kings >= 4 || !s.deck.length) { s.phase = 'end'; return true; }
    s.who = nextOn(room, s.order, s.who);
    return true;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) { if (pid === s.who) s.who = nextOn(room, s.order, s.who); },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, who: s.who, suiv: nextOn(room, s.order, s.who), card: s.card, by: s.by, kings: s.kings, left: s.deck.length }; },
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount: (root, g) => monterTele(ROI, root, g),
  mount: (root, g) => monter(ROI, root, g),
};

// =====================================================================
// PLUS OU MOINS
// =====================================================================
const PM = {
  id: 'plusmoins', table: tablePM, scene: scenePM, tire: (v) => !!v.last, bloque: true, fin: 'Fin de la partie !', sousFin: 'Tes points sont tes séries encaissées.',
  majTable: (t, r, v) => t.maj(v),
  info: (v, g) => [v.banked && !v.last ? h('p', { class: 'ct-banque' }, `${v.banked.who === g.me ? 'Tu as encaissé' : g.nameOf(v.banked.who) + ' a encaissé'} ${points(v.banked.pts)} !`) : null,
    h('p', { class: 'ct-tour' }, `Tour ${Math.min(v.turn, v.total)} sur ${v.total}`)],
  boutons: (v, sur) => [...boutonsPM((up) => sur({ type: 'guess', up })), v.streak >= 3 ? h('button', { class: 'btn ct-large', onclick: () => sur({ type: 'bank' }) }, `Encaisser ${v.streak} points et passer la main`) : null],
  son(v, me, avant, tele) {
    if (v.last) { if (v.last.ok) { sfx.ok(); if (!tele) buzz(20); } else { sfx.bad(); if (me) buzz([150, 60, 150]); } } else if (v.phase === 'guess' && me && !v.streak) { sfx.go(); buzz([30, 30, 30]); }
  },
};

export const plusmoinsOnline = {
  id: 'plusmoins', name: 'Plus ou moins', short: 'La carte suivante : plus haute ou plus basse ?', emoji: '🃏', minPlayers: 1, neuf: true,
  defaults: { rounds: 2 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Chaque bonne réponse allonge ta série. Dès 3, tu peux encaisser ta série en points et passer la main. Si tu rates, tu perds la série et tu prends autant de pénalités que ta série + 1.'),
      tourSeg(st, set));
  },
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, who: order[0], deck: newDeck(), streak: 0, trail: [], turn: 1, total: (st.rounds || 2) * order.length, n: 0, phase: 'guess', last: null };
    s.cur = drawFrom(s);
    return s;
  },
  action(room, s, pid, a) {
    if (pid !== s.who && pid !== room.host) return false;
    if (a.type === 'guess' && s.phase === 'guess') {
      const next = drawFrom(s);
      // Égalité = perdu (sinon ce serait trop facile !).
      const ok = a.up ? next.v > s.cur.v : next.v < s.cur.v;
      s.last = { next, ok, up: !!a.up };
      s.phase = 'show';
      s.until = Date.now() + (ok ? 900 : 2400);
      s.n++;
      if (ok) s.streak++;
      else oups(room, s.who); // raté : son personnage fait la tête
      return true;
    }
    if (a.type === 'bank' && s.phase === 'guess' && s.streak >= 3) {
      addScore(room, s.who, s.streak);
      s.banked = { who: s.who, pts: s.streak };
      pmEndTurn(room, s);
      return true;
    }
    return false;
  },
  tick(room, s) {
    if (s.phase !== 'show' || Date.now() < s.until) return false;
    const ok = s.last.ok;
    if (ok) s.trail.push(s.cur);
    s.cur = s.last.next;
    s.last = null;
    s.banked = null;
    if (ok) s.phase = 'guess'; else pmEndTurn(room, s);
    return true;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) { if (pid === s.who && s.phase === 'guess') pmEndTurn(room, s); },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, who: s.who, suiv: s.turn < s.total ? nextOn(room, s.order, s.who) : null, cur: s.cur, last: s.last, streak: s.streak, trail: s.trail, turn: s.turn, total: s.total, banked: s.banked }; },
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount: (root, g) => monterTele(PM, root, g),
  mount: (root, g) => monter(PM, root, g),
};
function pmEndTurn(room, s) {
  s.streak = 0;
  s.trail = [];
  s.turn++;
  if (s.turn > s.total) { s.phase = 'end'; return; }
  s.who = nextOn(room, s.order, s.who);
  s.phase = 'guess';
  s.n++;
}

// =====================================================================
// LE BUS
// =====================================================================
const BUS = {
  id: 'bus', table: tableBus, scene: sceneBus, tire: (v) => !!v.last, bloque: true, fin: 'Tout le monde est descendu !', sousFin: '4 points pour une descente du premier coup, puis 3, 2, 1.',
  majTable(t, r, v) { const p = playerOf(r, v.who); t.maj({ ...v, p: p.pid ? p : { ...p, pid: v.who } }); },
  info: (v) => [h('h3', { class: 'ct-q' }, questionBus(v)), h('p', { class: 'ct-tour' }, `Passage ${Math.min(v.turn, v.total)} sur ${v.total}`)],
  boutons: (v, sur) => (v.phase === 'won' ? [h('button', { class: 'btn btn-primary btn-big', onclick: () => sur({ type: 'next' }) }, 'Joueur suivant →')] : boutonsBus(v.phase === 'show' ? v.last.step : v.step, (choice) => sur({ type: 'answer', choice }))),
  son(v, me, avant, tele) {
    if (!v.last || !avant) return;
    if (v.phase === 'won') { sfx.fanfare(); if (!tele) buzz([40, 30, 40, 30, 120]); } else if (v.phase === 'show') { sfx.bad(); if (me) buzz([150, 60, 150]); } else { sfx.ok(); if (!tele) buzz(20); }
  },
};

export const busOnline = {
  id: 'bus', name: 'Le Bus', short: '4 cartes à deviner pour descendre du bus', emoji: '🚌', minPlayers: 1, neuf: true,
  defaults: { rounds: 1 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Devine 4 cartes d\'affilée pour descendre du bus. Une erreur = pénalité et retour au début. Moins tu fais d\'essais, plus tu marques (4 points du premier coup).'),
      tourSeg(st, set, 'Passages par joueur'));
  },
  init(room, st) {
    const order = shuffle(activePids(room));
    return { gid: uid(), st, order, who: order[0], deck: newDeck(), step: 0, cards: [], tries: 1, turn: 1, total: (st.rounds || 1) * order.length, n: 0, phase: 'play', last: null };
  },
  action(room, s, pid, a) {
    if (pid !== s.who && pid !== room.host) return false;
    if (a.type === 'answer' && s.phase === 'play' && STEPS[s.step].opts.some((o) => o.id === a.choice)) {
      const c = drawFrom(s);
      s.cards[s.step] = c;
      const ok = stepOk(s.step, s.cards, c)(a.choice);
      s.last = { ok, step: s.step };
      s.n++;
      if (ok && s.step === 3) {
        s.pts = Math.max(1, 5 - s.tries);
        addScore(room, s.who, s.pts);
        s.phase = 'won';
      } else if (ok) s.step++;
      else { s.phase = 'show'; s.until = Date.now() + 2400; oups(room, s.who); }
      return true;
    }
    if (a.type === 'next' && s.phase === 'won') {
      s.turn++;
      if (s.turn > s.total) { s.phase = 'end'; return true; }
      s.who = nextOn(room, s.order, s.who);
      busReset(s);
      s.tries = 1;
      return true;
    }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'show' && Date.now() >= s.until) { busReset(s); s.tries++; return true; }
    return false;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) {
    if (pid !== s.who || s.phase === 'end') return;
    s.who = nextOn(room, s.order, s.who);
    busReset(s);
    s.tries = 1;
  },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, who: s.who, suiv: s.turn < s.total ? nextOn(room, s.order, s.who) : null, step: s.step, cards: s.cards, tries: s.tries, last: s.last, pts: s.pts, turn: s.turn, total: s.total }; },
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount: (root, g) => monterTele(BUS, root, g),
  mount: (root, g) => monter(BUS, root, g),
};
function busReset(s) { s.step = 0; s.cards = []; s.last = null; s.phase = 'play'; s.n++; }
