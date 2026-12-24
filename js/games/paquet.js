// Jeux avec un paquet de 52 cartes : Plus ou moins, Le Bus.
import { h, topbar, shuffle } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, persoLocal } from '../partie.js';
import { scene } from '../defi-vue.js';
import { tablePM, tableBus, scenePM, sceneBus, questionBus, boutonsPM, boutonsBus } from '../cartes-vue.js';

export const SUITS = [
  { s: '♥', n: 'Cœur', red: true }, { s: '♦', n: 'Carreau', red: true },
  { s: '♣', n: 'Trèfle', red: false }, { s: '♠', n: 'Pique', red: false },
];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R', 'A']; // valeur = index + 2 (As = 14)

export function newDeck() {
  const d = [];
  for (const su of SUITS) RANKS.forEach((r, i) => d.push({ r, v: i + 2, ...su }));
  return shuffle(d);
}
function makeDealer() {
  let deck = newDeck();
  return { draw() { if (!deck.length) deck = newDeck(); return deck.pop(); }, get left() { return deck.length; } };
}

/** Une carte à jouer dessinée en CSS (`m` : dessin du milieu à la place de la couleur, Le Roi). */
export function cardEl(c, cls = '') {
  if (!c) return h('div', { class: 'pc back ' + cls, 'aria-label': 'Carte retournée' });
  return h('div', { class: 'pc ' + (c.red ? 'red ' : '') + cls, 'aria-label': `${c.r} de ${c.n}` },
    h('span', { class: 'tl' }, c.r, h('br'), c.s), h('span', { class: 'mid' }, c.m || c.s), h('span', { class: 'br' }, c.r, h('br'), c.s));
}

/**
 * Carte qui se retourne en 3D (le dos d'abord, puis la face) : front et back sont deux cartes de même taille.
 * Utilisée pour chaque nouvelle carte tirée (Plus ou moins, Le Bus, Le Roi, en local et en ligne).
 */
export function flip3(front, back) {
  back.classList.add('f3-back');
  front.classList.add('f3-front');
  return h('div', { class: 'flip3' }, h('div', { class: 'flip3-in' }, back, front));
}
/** Nouvelle carte tirée : elle arrive face cachée et se retourne. */
export const revealCard = (c, cls = '') => flip3(cardEl(c, cls), cardEl(null, cls.replace(/\b(good|bad|next)\b/g, '')));

/** Celui qui joue, sur un seul téléphone (sans prénoms : une seule personne, pas de suivant). */
export function joueurLocal(players, turn, appel) {
  const n = players.length, j = (k) => ({ pid: 'j' + (k % n), name: players[k % n], perso: persoLocal(k % n) });
  return { p: n ? j(turn) : { pid: 'j0', name: '', perso: persoLocal(0) }, cle: turn, nom: n ? players[turn % n] : '', appel: n ? `À toi, ${players[turn % n]} !` : appel, suiv: n > 1 ? { p: j(turn + 1), nom: players[(turn + 1) % n] } : null };
}
/** L'écran d'une partie sur un seul téléphone : la scène, la table, une phrase, les boutons. */
export function ecranLocal(ctx, jeu, table, onBack) {
  const sc = scene(), info = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
  ctx.root.replaceChildren(topbar(ctx, { onBack }), monde('ici', h('div', { class: 'df ct-df', 'data-jeu': jeu }, h('div', { class: 'df-g' }, sc.el), h('div', { class: 'df-d' }, table.el, info, dock))));
  return { sc, info, dock, boutons(l) { dock.replaceChildren(...l); dock.classList.toggle('quatre', l.length > 2); dock.inert = false; }, destroy() { sc.destroy(); table.destroy(); } };
}

// =====================================================================
// PLUS OU MOINS
// =====================================================================
export const plusmoins = {
  start(ctx) {
    const { root, meta } = ctx;
    function setup() {
      avantPartie(ctx,
        onlineBanner(ctx, 'plusmoins', { text: 'Le joueur dont c\'est le tour choisit sur son téléphone, les autres suivent la partie sur le leur.' }),
        rulesInfo(meta, 'Ou sur un seul téléphone'),
        playersPanel(0),
        h('p', { class: 'center muted' }, `🏅 Record : ${get('pm-record', 0)} cartes d'affilée`),
        h('div', { class: 'grow' }),
        h('button', { class: 'btn btn-primary btn-big btn-block', onclick: play }, '🃏 Distribuer'));
    }
    let minuteur = 0, E = null;
    const fini = () => { clearTimeout(minuteur); if (E) { E.destroy(); E = null; } };
    function play() {
      fini();
      const dealer = makeDealer(), players = getPlayers(), table = tablePM();
      const v = { cur: dealer.draw(), last: null, streak: 0, trail: [] };
      let turn = 0;
      const e = E = ecranLocal(ctx, 'plusmoins', table, () => { fini(); setup(); });
      const dire = () => e.sc.maj(scenePM(v, { ...joueurLocal(players, turn, 'Plus ou moins ?'), plus: `🏅 Record : ${get('pm-record', 0)}` }));
      const passer = () => { v.streak = 0; v.trail = []; turn++; };
      function render() {
        table.maj(v); dire();
        e.boutons([...boutonsPM(guess), ...(players.length > 1 && v.streak >= 3 ? [h('button', { class: 'btn ct-large', onclick: () => { passer(); sfx.pop(); render(); } }, `Passer la main à ${players[(turn + 1) % players.length]}`)] : [])]);
      }
      function guess(up) {
        if (v.last) return;
        const next = dealer.draw();
        // Égalité = perdu (sinon ce serait trop facile !).
        v.last = { next, ok: up ? next.v > v.cur.v : next.v < v.cur.v };
        table.maj(v); e.dock.inert = true;
        sfx.card();
        // Le verdict tombe quand la carte a fini de se retourner.
        minuteur = setTimeout(() => {
          const ok = v.last.ok;
          if (ok) { v.streak++; if (v.streak > get('pm-record', 0)) set('pm-record', v.streak); sfx.ok(); buzz(20); } else { sfx.bad(); buzz([150, 60, 150]); }
          table.maj(v); dire();
          minuteur = setTimeout(() => {
            if (ok) v.trail.push(v.cur); else passer();
            v.cur = next; v.last = null;
            render();
          }, ok ? 780 : 1980);
        }, 420);
      }
      render();
    }
    setup();
    return fini;
  },
};

// =====================================================================
// LE BUS
// =====================================================================
export const STEPS = [
  { q: 'Rouge ou noir ?', opts: [{ id: 'rouge', label: '🟥 Rouge' }, { id: 'noir', label: '⬛ Noir' }] },
  { q: 'Plus ou moins que la 1re carte ?', opts: [{ id: 'plus', label: '⬆️ Plus' }, { id: 'moins', label: '⬇️ Moins' }] },
  { q: 'Entre les deux ou à l\'extérieur ?', opts: [{ id: 'entre', label: '↔️ Entre' }, { id: 'dehors', label: '⬅️➡️ Dehors' }] },
  { q: 'Quelle couleur ?', opts: SUITS.map((su) => ({ id: su.s, label: `${su.s} ${su.n}` })) },
];

export function stepOk(step, cards, c) {
  if (step === 0) return the(c.red ? 'rouge' : 'noir');
  if (step === 1) return (choice) => (choice === 'plus' ? c.v > cards[0].v : c.v < cards[0].v);
  if (step === 2) {
    const lo = Math.min(cards[0].v, cards[1].v), hi = Math.max(cards[0].v, cards[1].v);
    return (choice) => (choice === 'entre' ? c.v > lo && c.v < hi : c.v < lo || c.v > hi);
  }
  return the(c.s);
}
function the(v) { return (choice) => choice === v; }

export const bus = {
  start(ctx) {
    const { root, meta } = ctx;
    function setup() {
      avantPartie(ctx,
        onlineBanner(ctx, 'bus', { text: 'Chacun monte dans le bus à son tour et répond sur son téléphone, les autres regardent.' }),
        rulesInfo(meta, 'Ou sur un seul téléphone'),
        playersPanel(0),
        h('div', { class: 'grow' }),
        h('button', { class: 'btn btn-primary btn-big btn-block', onclick: play }, '🚌 Monter dans le bus'));
    }
    let minuteur = 0, E = null;
    const fini = () => { clearTimeout(minuteur); if (E) { E.destroy(); E = null; } };
    function play() {
      fini();
      const dealer = makeDealer(), players = getPlayers(), table = tableBus();
      const v = { cards: [], step: 0, tries: 1, phase: 'play', last: null };
      let turn = 0;
      const e = E = ecranLocal(ctx, 'bus', table, () => { fini(); setup(); });
      const q = () => joueurLocal(players, turn, 'Dans le bus');
      const montrer = () => table.maj({ ...v, p: q().p });
      function render() {
        montrer();
        e.sc.maj(sceneBus(v, q()));
        e.info.replaceChildren(h('h3', { class: 'ct-q' }, questionBus(v)));
        e.boutons(v.phase === 'won' ? [h('button', { class: 'btn btn-primary btn-big', onclick: () => { turn++; Object.assign(v, { cards: [], step: 0, tries: 1, phase: 'play', last: null }); render(); } }, players.length > 1 ? `Au tour de ${players[(turn + 1) % players.length]} →` : 'Remonter dans le bus')]
          : boutonsBus(v.phase === 'show' ? v.last.step : v.step, answer));
      }
      function answer(choice) {
        const c = dealer.draw(), step = v.step;
        v.cards[step] = c;
        const ok = stepOk(step, v.cards, c)(choice);
        v.last = { ok, step };
        if (!ok) v.phase = 'show'; else if (step === 3) v.phase = 'won'; else v.step++;
        montrer(); e.dock.inert = true;
        sfx.card();
        minuteur = setTimeout(() => {
          render();
          if (v.phase === 'won') { sfx.fanfare(); buzz([40, 30, 40, 30, 120]); } else if (ok) { sfx.ok(); buzz(20); } else {
            sfx.bad(); buzz([150, 60, 150]); e.dock.inert = true;
            minuteur = setTimeout(() => { Object.assign(v, { cards: [], step: 0, phase: 'play', last: null }); v.tries++; render(); }, 2180);
          }
        }, 420);
      }
      render();
    }
    setup();
    return fini;
  },
};
