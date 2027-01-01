// UNO en ligne, à la télé (TV Mode) et réutilisé en Local :
// vraies cartes UNO en SVG (js/uno-art.js), règles complètes (js/uno-core.js), zéro secret à la télé.
import { h, uid, seg, setText } from '../ui.js';
import { monde, modeDe, figures, remplir, pluriel } from '../partie.js';
import { TV_PID, tvStage, tvSay, endScreen, addScore, oups, playerOf, isOn } from './kit.js';
import { secouer } from '../secousse.js';
import { sfx, buzz } from '../sfx.js';
import {
  COULEURS, NOM_COULEUR, HEX_COULEUR, creerPaquet, pointsManche, trierMain,
  nomCarte, peutJouer, piocherCartes, estChiffre, peutEnchainer, peutCrierUno,
} from '../uno-core.js';
import { svgCarteUno, svgDosUno, miniEventailDos } from '../uno-art.js';

const RECAP_MS = 7000; // pause automatique entre deux manches en mode points

function ordreConnectes(room) {
  const on = room.players.filter((p) => p.on).map((p) => p.pid);
  return on.length >= 2 ? on : room.players.map((p) => p.pid);
}

/** Prochain joueur connecté dans `order` en partant de `cur`, dans le sens `dir` (+1 ou -1), de `pas` crans. */
function avancer(room, order, cur, dir, pas = 1) {
  if (!order.length) return cur;
  let idx = order.indexOf(cur);
  if (idx < 0) idx = 0;
  const n = order.length;
  let restant = pas;
  let garde = n * 4;
  while (restant > 0 && garde-- > 0) {
    idx = (idx + dir + n) % n;
    if (isOn(room, order[idx]) || order.every((p) => !isOn(room, p))) restant--;
  }
  return order[idx];
}

function distribuerManche(room, s) {
  s.round++;
  const order = ordreConnectes(room);
  const deck = creerPaquet(order.length > 7 ? 2 : 1);
  const hands = {};
  for (const pid of order) hands[pid] = deck.splice(0, 7);

  // Première carte de la défausse : toujours une carte chiffre pour un départ clair et équitable.
  let idx = deck.findIndex((c) => c.c !== 'w' && /^\d$/.test(c.v));
  if (idx < 0) idx = 0;
  const first = deck.splice(idx, 1)[0];
  const startPid = order[(s.round - 1) % order.length];

  Object.assign(s, {
    phase: 'play',
    order,
    deck,
    discard: [first],
    hands,
    color: first.c === 'w' ? 'r' : first.c,
    dir: 1,
    cur: startPid,
    pendingDraw: 0,
    drawnId: 0,
    unoCall: {},
    unoVulnerable: null,
    roundWin: null,
    until: 0,
    seq: (s.seq || 0) + 1,
    last: {
      seq: (s.seq || 0) + 1,
      kind: 'start',
      by: startPid,
      card: first,
      color: first.c === 'w' ? 'r' : first.c,
      draw: 0,
      victim: null,
    },
  });
}

function terminerManche(room, s, winnerPid) {
  const pts = Math.max(1, pointsManche(s.hands, winnerPid));
  addScore(room, winnerPid, pts);
  const winPlayer = playerOf(room, winnerPid);
  const total = winPlayer ? winPlayer.score : pts;
  const counts = {};
  for (const pid of s.order) counts[pid] = (s.hands[pid] || []).length;
  s.roundWin = { pid: winnerPid, pts, total, counts };
  s.pendingDraw = 0;
  s.drawnId = 0;
  s.unoVulnerable = null;
  s.seq++;
  s.last = { seq: s.seq, kind: 'round', by: winnerPid, card: s.discard[s.discard.length - 1], color: s.color, draw: pts, victim: null };

  if (s.st.goal <= 1 || total >= s.st.goal) {
    s.phase = 'end';
    s.until = 0;
  } else {
    s.phase = 'round';
    s.until = Date.now() + RECAP_MS;
  }
}

/** Phrase courte décrivant la dernière action (adaptée à « Tu » ou au prénom). */
function phraseAction(v, g, tv = false) {
  const l = v.last;
  if (!l) return '';
  const moi = !tv && !g.hotseat && l.by === g.me;
  const nom = moi ? 'Tu' : g.nameOf(l.by);
  const vicMoi = !tv && !g.hotseat && l.victim === g.me;
  const vic = l.victim ? (vicMoi ? 'toi' : g.nameOf(l.victim)) : '';

  if (l.kind === 'start') {
    const curMoi = !tv && !g.hotseat && v.cur === g.me;
    return curMoi ? 'À toi de commencer !' : `À ${g.nameOf(v.cur)} de commencer !`;
  }
  if (l.kind === 'uno') return moi ? 'Tu cries UNO !' : `${nom} crie UNO !`;
  if (l.kind === 'contre') {
    if (moi) return `Tu pièges ${vic} : Contre-UNO ! (+2)`;
    if (vicMoi) return `${nom} te piège : Contre-UNO ! (+2)`;
    return `${nom} piège ${vic} : Contre-UNO ! (+2)`;
  }
  if (l.kind === 'draw') {
    return moi ? `Tu pioches ${pluriel(l.draw, 'carte')}.` : `${nom} pioche ${pluriel(l.draw, 'carte')}.`;
  }
  if (l.kind === 'pass') return moi ? 'Tu passes ton tour.' : `${nom} passe son tour.`;
  if (l.kind === 'round') {
    return moi ? `Manche gagnée ! +${pluriel(l.draw, 'point')}` : `${nom} remporte la manche ! (+${pluriel(l.draw, 'point')})`;
  }
  if (l.kind === 'play' && l.card) {
    const c = l.card;
    const lib = nomCarte(c, c.c === 'w' ? l.color : null);
    if (l.count > 1) {
      const col = NOM_COULEUR[c.c] || '';
      return moi ? `Tu enchaînes ${l.count}× ${c.v} (${col}) !` : `${nom} enchaîne ${l.count}× ${c.v} (${col}) !`;
    }
    if (c.v === 'rev') return moi ? `Tu inverses le sens (${lib}) !` : `${nom} inverse le sens !`;
    if (c.v === 'skip') return moi ? `Tu fais passer ${vic} !` : `${nom} fait passer ${vic} !`;
    if ((c.v === '+2' || c.v === '+4') && l.draw > 0 && l.victim) {
      if (vicMoi) return `${nom} joue ${lib} : tu pioches ${l.draw} !`;
      return moi ? `Tu joues ${lib} : ${vic} pioche ${l.draw} !` : `${nom} joue ${lib} : ${vic} pioche ${l.draw} !`;
    }
    if (c.v === '+2' || c.v === '+4') {
      return moi ? `Tu joues ${lib} ! (pile +${v.pendingDraw})` : `${nom} joue ${lib} ! (pile +${v.pendingDraw})`;
    }
    return moi ? `Tu joues ${lib}.` : `${nom} joue ${lib}.`;
  }
  return '';
}

/** Pastille couleur active (Rouge / Jaune / Vert / Bleu) avec contraste accessible. */
function pastilleCouleur(col) {
  const nom = NOM_COULEUR[col] || 'Rouge';
  return h('span', { class: `uno-col-pill c-${col}` }, h('i', { class: 'uno-dot', 'aria-hidden': 'true' }), nom);
}

/** Badge de direction (horaire / antihoraire). */
function badgeSens(dir) {
  return h('span', { class: 'uno-sens' + (dir < 0 ? ' inv' : ''), 'aria-label': dir > 0 ? 'Sens horaire' : 'Sens antihoraire' },
    dir > 0 ? '↻ Horaire' : '↺ Antihoraire');
}

export const unoOnline = {
  id: 'uno',
  name: 'UNO',
  short: 'Les vraies cartes UNO : défausse ta main et n\'oublie pas de crier UNO !',
  emoji: '🃏',
  minPlayers: 2,
  tele: true,
  neuf: true,
  defaults: { goal: 1, cumul: true, pioche: 'une', memeChiffre: false },

  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Objectif de la partie', seg([
      { value: 1, label: '1 manche' },
      { value: 100, label: '100 pts' },
      { value: 200, label: '200 pts' },
      { value: 500, label: '500 pts' },
    ], st.goal, (v) => set({ goal: v }))),
    h('label', { class: 'field' }, 'Cumul des +2 / +4', seg([
      { value: true, label: 'Oui' },
      { value: false, label: 'Non' },
    ], st.cumul, (v) => set({ cumul: v }))),
    h('label', { class: 'field' }, 'Enchaîner même chiffre', seg([
      { value: false, label: 'Non' },
      { value: true, label: 'Oui' },
    ], !!st.memeChiffre, (v) => set({ memeChiffre: v }))),
    h('label', { class: 'field' }, 'Quand on pioche', seg([
      { value: 'une', label: '1 carte' },
      { value: 'tout', label: 'Jusqu\'à jouer' },
    ], st.pioche, (v) => set({ pioche: v })))),

  init(room, st) {
    const s = {
      gid: uid(),
      st: Object.assign({ goal: 1, cumul: true, pioche: 'une', memeChiffre: false }, st),
      round: 0,
      seq: 0,
    };
    distribuerManche(room, s);
    return s;
  },

  action(room, s, pid, a) {
    if (!a || !a.type) return false;
    if (a.type === 'stop') {
      if (pid !== room.host || s.phase === 'end') return false;
      s.phase = 'end';
      s.until = 0;
      return true;
    }
    if (a.type === 'next') {
      if (pid !== room.host || s.phase !== 'round') return false;
      distribuerManche(room, s);
      return true;
    }
    if (s.phase !== 'play') return false;

    // Crier UNO ! (2 cartes restantes, 1 carte vulnérable, ou enchaînement laissant 1 carte)
    if (a.type === 'uno') {
      const hand = s.hands[pid];
      if (!hand) return false;
      if (hand.length !== 1 && !(pid === s.cur && peutCrierUno(hand, !!s.st.memeChiffre))) return false;
      if (s.unoCall[pid]) return false;
      s.unoCall[pid] = true;
      if (s.unoVulnerable === pid) s.unoVulnerable = null;
      s.seq++;
      s.last = { seq: s.seq, kind: 'uno', by: pid, card: null, color: s.color, draw: 0, victim: null };
      return true;
    }

    // Contre-UNO ! (attraper un joueur qui a 1 carte et a oublié de crier UNO)
    if (a.type === 'contre') {
      const victim = s.unoVulnerable;
      if (!victim || victim === pid || !s.hands[victim] || s.hands[victim].length !== 1) return false;
      const prises = piocherCartes(s.deck, s.discard, 2);
      s.hands[victim].push(...prises);
      s.unoVulnerable = null;
      s.unoCall[victim] = false;
      oups(room, victim);
      s.seq++;
      s.last = { seq: s.seq, kind: 'contre', by: pid, card: null, color: s.color, draw: prises.length, victim };
      return true;
    }

    // Actions réservées au joueur dont c'est le tour
    if (pid !== s.cur) return false;
    const hand = s.hands[pid];
    if (!hand) return false;
    const top = s.discard[s.discard.length - 1];
    const actifs = s.order.filter((p) => isOn(room, p));
    const nbActifs = Math.max(1, actifs.length);

    // Passer son tour après avoir pioché 1 carte jouable
    if (a.type === 'pass') {
      if (!s.drawnId) return false;
      s.drawnId = 0;
      if (s.unoVulnerable && s.unoVulnerable !== pid) s.unoVulnerable = null;
      s.cur = avancer(room, s.order, pid, s.dir, 1);
      s.seq++;
      s.last = { seq: s.seq, kind: 'pass', by: pid, card: null, color: s.color, draw: 0, victim: null };
      return true;
    }

    // Piocher (soit encaisser la pile +2/+4, soit piocher normalement)
    if (a.type === 'draw') {
      if (s.drawnId) return false; // déjà pioché une carte jouable : il faut la jouer ou passer
      if (s.unoVulnerable && s.unoVulnerable !== pid) s.unoVulnerable = null;

      if (s.pendingDraw > 0) {
        const n = s.pendingDraw;
        const prises = piocherCartes(s.deck, s.discard, n);
        hand.push(...prises);
        s.pendingDraw = 0;
        s.unoCall[pid] = false;
        oups(room, pid);
        s.cur = avancer(room, s.order, pid, s.dir, 1);
        s.seq++;
        s.last = { seq: s.seq, kind: 'draw', by: pid, card: null, color: s.color, draw: prises.length, victim: null };
        return true;
      }

      if (s.st.pioche === 'tout') {
        // Variante « piocher jusqu'à pouvoir jouer » (plafonné à 12 cartes si paquet épuisé)
        let nb = 0, jouable = null;
        while (nb < 12) {
          const prises = piocherCartes(s.deck, s.discard, 1);
          if (!prises.length) break;
          const c = prises[0];
          hand.push(c);
          nb++;
          if (peutJouer(c, top, s.color, 0, s.st.cumul, 0)) { jouable = c; break; }
        }
        s.unoCall[pid] = false;
        s.seq++;
        s.last = { seq: s.seq, kind: 'draw', by: pid, card: null, color: s.color, draw: nb, victim: null };
        if (jouable) {
          s.drawnId = jouable.id;
        } else {
          s.cur = avancer(room, s.order, pid, s.dir, 1);
        }
        return true;
      }

      // Règle officielle : piocher 1 carte ; si jouable, on peut la jouer tout de suite ou passer.
      const prises = piocherCartes(s.deck, s.discard, 1);
      if (prises.length) {
        const c = prises[0];
        hand.push(c);
        s.unoCall[pid] = false;
        s.seq++;
        s.last = { seq: s.seq, kind: 'draw', by: pid, card: null, color: s.color, draw: 1, victim: null };
        if (peutJouer(c, top, s.color, 0, s.st.cumul, 0)) {
          s.drawnId = c.id;
        } else {
          s.cur = avancer(room, s.order, pid, s.dir, 1);
        }
        return true;
      }
      // Plus aucune carte disponible nulle part : on passe au suivant
      s.cur = avancer(room, s.order, pid, s.dir, 1);
      s.seq++;
      s.last = { seq: s.seq, kind: 'pass', by: pid, card: null, color: s.color, draw: 0, victim: null };
      return true;
    }

    // Poser une carte (ou plusieurs cartes du même chiffre si `memeChiffre` est activé)
    if (a.type === 'play') {
      const ids = Array.isArray(a.ids) ? a.ids : (a.id != null ? [a.id] : []);
      if (!ids.length || new Set(ids).size !== ids.length) return false;
      const cards = ids.map((id) => hand.find((c) => c.id === id));
      if (cards.some((c) => !c)) return false;

      if (cards.length >= 2) {
        if (!s.st.memeChiffre || s.drawnId || s.pendingDraw > 0) return false;
        const val = cards[0].v;
        if (!cards.every((c) => estChiffre(c) && c.v === val)) return false;
        if (!peutJouer(cards[0], top, s.color, s.pendingDraw, s.st.cumul, s.drawnId)) return false;
      } else if (!peutJouer(cards[0], top, s.color, s.pendingDraw, s.st.cumul, s.drawnId)) {
        return false;
      }

      const card = cards[cards.length - 1];
      let nextColor = card.c;
      if (card.c === 'w') {
        if (!COULEURS.includes(a.color)) return false;
        nextColor = a.color;
      }

      // Fenêtre de Contre-UNO précédente fermée dès que quelqu'un d'autre joue
      if (s.unoVulnerable && s.unoVulnerable !== pid) s.unoVulnerable = null;

      const playedSet = new Set(ids);
      s.hands[pid] = hand.filter((c) => !playedSet.has(c.id));
      const newHand = s.hands[pid];
      s.discard.push(...cards);
      s.color = nextColor;
      s.drawnId = 0;

      // Vérifier victoire de manche
      if (newHand.length === 0) {
        terminerManche(room, s, pid);
        return true;
      }

      // Vérifier statut UNO (1 carte restante)
      if (newHand.length === 1) {
        if (!s.unoCall[pid]) s.unoVulnerable = pid;
      } else {
        s.unoCall[pid] = false;
        if (s.unoVulnerable === pid) s.unoVulnerable = null;
      }

      // Appliquer l'effet de la carte
      let victim = null;
      let drawEffect = 0;
      let pas = 1;

      if (card.v === 'rev') {
        if (nbActifs === 2) {
          pas = 2; // Règle officielle à 2 joueurs : Inversion = Passer (on rejoue)
          victim = avancer(room, s.order, pid, s.dir, 1);
        } else {
          s.dir = -s.dir;
        }
      } else if (card.v === 'skip') {
        victim = avancer(room, s.order, pid, s.dir, 1);
        pas = 2;
      } else if (card.v === '+2' || card.v === '+4') {
        const val = card.v === '+4' ? 4 : 2;
        if (s.st.cumul) {
          s.pendingDraw += val;
          pas = 1;
        } else {
          victim = avancer(room, s.order, pid, s.dir, 1);
          const prises = piocherCartes(s.deck, s.discard, val);
          if (s.hands[victim]) {
            s.hands[victim].push(...prises);
            s.unoCall[victim] = false;
            if (s.unoVulnerable === victim) s.unoVulnerable = null;
          }
          oups(room, victim);
          drawEffect = prises.length;
          pas = 2;
        }
      }

      s.cur = avancer(room, s.order, pid, s.dir, pas);
      s.seq++;
      s.last = { seq: s.seq, kind: 'play', by: pid, card, color: s.color, draw: drawEffect, victim, count: cards.length };
      return true;
    }

    return false;
  },

  tick(room, s) {
    if (s.phase === 'round' && s.until && Date.now() >= s.until) {
      distribuerManche(room, s);
      return true;
    }
    return false;
  },

  onJoin(room, s, pid) {
    if (s.phase !== 'play' || s.order.includes(pid)) return;
    s.order.push(pid);
    s.hands[pid] = piocherCartes(s.deck, s.discard, 7);
  },

  onLeave(room, s, pid) {
    if (s.phase !== 'play') return;
    if (s.cur === pid) {
      s.drawnId = 0;
      const next = avancer(room, s.order, pid, s.dir, 1);
      if (next !== pid) s.cur = next;
    }
  },

  // Aucune main d'un autre joueur n'est envoyée ; la télé (TV_PID) reçoit hand: [].
  view(room, s, pid) {
    const counts = {};
    const unoSafe = {};
    for (const p of s.order) {
      counts[p] = (s.hands[p] || []).length;
      unoSafe[p] = counts[p] === 1 && !!s.unoCall[p];
    }
    const mine = pid && pid !== TV_PID && s.hands[pid] ? trierMain(s.hands[pid]) : [];
    const top = s.discard[s.discard.length - 1] || null;
    return {
      gid: s.gid,
      phase: s.phase,
      round: s.round,
      goal: s.st.goal,
      cumul: s.st.cumul,
      memeChiffre: !!s.st.memeChiffre,
      pioche: s.st.pioche,
      order: s.order,
      cur: s.cur,
      dir: s.dir,
      color: s.color,
      top,
      recent: s.discard.slice(-3),
      deckCount: s.deck.length,
      pendingDraw: s.pendingDraw,
      drawnId: pid === s.cur ? s.drawnId : 0,
      counts,
      unoSafe,
      unoVulnerable: s.unoVulnerable,
      hand: mine,
      last: s.last,
      roundWin: s.phase === 'round' ? s.roundWin : null,
      until: s.until,
    };
  },

  // ---------- Écran joueur (téléphone, PC, Local) ----------
  mount(root, g) {
    const manchePill = h('span', { class: 'jn-no' });
    const sensEl = h('span', { class: 'slot-inline' });
    const scorePill = h('span', { class: 'pill' });
    const head = h('div', { class: 'row jn-tete-partie' }, manchePill, sensEl, h('div', { class: 'grow' }), scorePill);

    const figs = figures({ tete: true });
    const advs = h('div', { class: 'uno-advs' });
    const tableWrap = h('div', { class: 'uno-table' });
    const piocheSlot = h('div', { class: 'uno-pile-wrap' });
    const defausseSlot = h('div', { class: 'uno-pile-wrap' });
    const centreInfo = h('div', { class: 'uno-centre-info' });
    const anneau = h('div', { class: 'uno-anneau', 'aria-hidden': 'true' },
      h('span', { class: 'uno-fleche f1' }, '↻'),
      h('span', { class: 'uno-fleche f2' }, '↻'));
    tableWrap.append(anneau, h('div', { class: 'uno-piles' }, piocheSlot, defausseSlot), centreInfo);

    const banniere = h('div', { class: 'uno-msg' });
    const barreActions = h('div', { class: 'uno-actions' });
    const mainZone = h('div', { class: 'uno-main-wrap' });
    const choixCouleur = h('div', { class: 'uno-couleurs hidden', role: 'dialog', 'aria-label': 'Choisir une couleur' });
    const rideau = h('div', { class: 'uno-rideau hidden' });
    const recapZone = h('div', { class: 'col' });
    const chef = h('div', { class: 'col uno-pied' });
    const finalZone = h('div', { class: 'col' });

    const el = monde(g.local ? 'ici' : 'online', head, advs, tableWrap, banniere, barreActions, mainZone, choixCouleur, rideau, recapZone, chef, finalZone);
    el.classList.add('uno-jeu');
    root.append(el);

    let lastV = null;
    let lastRoom = null;
    let lastSeq = -1;
    let pendingWildId = null; // id de la carte Joker / +4 en attente de couleur
    let hotseatReadyFor = null; // pid dont la main est découverte en mode téléphone partagé
    let selectedIds = []; // ids des cartes du même chiffre sélectionnées dans l'ordre de pose
    let lastTurnKey = '';
    const advMap = new Map();

    function nettoyerSelection(v, monTour) {
      const turnKey = `${v.gid}:${v.round}:${v.cur}`;
      const hand = v.hand || [];
      if (turnKey !== lastTurnKey) {
        lastTurnKey = turnKey;
        selectedIds = [];
        return;
      }
      if (!monTour || !v.memeChiffre || v.drawnId || v.pendingDraw > 0) {
        selectedIds = [];
        return;
      }
      if (!selectedIds.length) return;
      const inHand = new Set(hand.map((c) => c.id));
      selectedIds = selectedIds.filter((id) => inHand.has(id));
      if (!selectedIds.length) return;
      const first = hand.find((c) => c.id === selectedIds[0]);
      if (!first || !estChiffre(first) || !peutJouer(first, v.top, v.color, v.pendingDraw, v.cumul, v.drawnId)) {
        selectedIds = [];
      }
    }

    function ouvrirChoixCouleur(cardId) {
      selectedIds = [];
      pendingWildId = cardId;
      choixCouleur.classList.remove('hidden');
      choixCouleur.replaceChildren(
        h('div', { class: 'uno-couleurs-carte' },
          h('h3', null, 'Choisis la couleur'),
          h('div', { class: 'uno-couleurs-grille' },
            ...COULEURS.map((c) => h('button', {
              class: `uno-col-btn c-${c}`,
              'aria-label': NOM_COULEUR[c],
              onclick: () => {
                const id = pendingWildId;
                fermerChoixCouleur();
                sfx.pop(); buzz(20);
                g.send({ type: 'play', id, color: c });
              },
            }, NOM_COULEUR[c]))),
          h('button', { class: 'btn btn-ghost btn-sm', onclick: fermerChoixCouleur }, 'Annuler')));
    }

    function fermerChoixCouleur() {
      pendingWildId = null;
      choixCouleur.classList.add('hidden');
      choixCouleur.replaceChildren();
    }

    function rafraichirSelection() {
      if (!lastV) return;
      const monTour = lastV.phase === 'play' && lastV.cur === g.me;
      peindreMain(lastV, monTour);
      peindreActions(lastV, monTour);
    }

    function peindreAdversaires(room, v) {
      const moi = g.me;
      const ordre = v.order.filter((p) => p !== moi);
      const ids = new Set(ordre);
      for (const [pid, item] of advMap) {
        if (!ids.has(pid)) { item.el.remove(); advMap.delete(pid); }
      }
      let avant = null;
      for (const pid of ordre) {
        const p = playerOf(room, pid);
        if (!p) continue;
        let item = advMap.get(pid);
        if (!item) {
          const nom = h('b', { class: 'uno-adv-nom' });
          const nb = h('span', { class: 'uno-adv-nb' });
          const badge = h('span', { class: 'uno-adv-badge' });
          const tete = h('span', { class: 'uno-adv-tete' }, figs.fig(p));
          item = {
            nom, nb, badge,
            el: h('div', { class: 'uno-adv', 'data-pid': pid }, tete, h('div', { class: 'uno-adv-txt' }, nom, nb), badge),
          };
          advMap.set(pid, item);
        } else {
          figs.fig(p);
        }
        if (item.nom.textContent !== p.name) item.nom.textContent = p.name;
        const c = (v.counts[pid] != null ? v.counts[pid] : 0);
        const nbTxt = pluriel(c, 'carte');
        if (item.nb.textContent !== nbTxt) item.nb.textContent = nbTxt;
        const isUno = c === 1;
        const vuln = v.unoVulnerable === pid;
        item.el.classList.toggle('cur', v.cur === pid);
        item.el.classList.toggle('uno', isUno);
        item.el.classList.toggle('vuln', vuln);
        item.el.classList.toggle('parti', !p.on);
        const bTxt = vuln ? 'OUPS !' : isUno ? 'UNO !' : '';
        if (item.badge.textContent !== bTxt) item.badge.textContent = bTxt;
        const ici = avant ? avant.nextSibling : advs.firstChild;
        if (ici !== item.el) advs.insertBefore(item.el, ici);
        avant = item.el;
      }
    }

    function peindreMain(v, monTour) {
      const moi = g.me;
      const hand = v.hand || [];
      const anyPlayable = monTour && hand.some((c) => peutJouer(c, v.top, v.color, v.pendingDraw, v.cumul, v.drawnId));
      const canChainNow = monTour && v.memeChiffre && !v.drawnId && v.pendingDraw === 0;
      const hasChainablePlay = canChainNow && hand.some((c) => peutJouer(c, v.top, v.color, v.pendingDraw, v.cumul, v.drawnId) && peutEnchainer(hand, c, true));
      const selFirst = selectedIds.length ? hand.find((c) => c.id === selectedIds[0]) : null;
      const selDigit = selFirst ? selFirst.v : null;

      const hintTxt = !monTour
        ? `Au tour de ${g.nameOf(v.cur)}…`
        : selDigit != null
          ? `Enchaînement de ${selDigit} : ajoute d'autres ${selDigit} ou valide`
          : v.pendingDraw > 0
            ? (anyPlayable ? `Cumule un +2/+4 ou pioche ${v.pendingDraw} cartes` : `Pioche ${v.pendingDraw} cartes`)
            : v.drawnId
              ? 'Tu peux jouer la carte piochée ou passer'
              : hasChainablePlay
                ? 'Touche un chiffre en double pour enchaîner'
                : anyPlayable
                  ? 'Touche une carte pour la jouer'
                  : 'Aucune carte jouable : touche la pioche';

      const cards = hand.map((card, i) => {
        const ok = monTour && peutJouer(card, v.top, v.color, v.pendingDraw, v.cumul, v.drawnId);
        const selIdx = selectedIds.indexOf(card.id);
        const isSel = selIdx >= 0;
        const isSameDigit = canChainNow && selDigit != null && estChiffre(card) && card.v === selDigit;
        const clickable = ok || isSameDigit;
        const isDrawn = v.drawnId === card.id;

        const cls = 'uno-carte'
          + (isSel ? ' sel' : isSameDigit ? ' similaire' : ok ? ' jouable' : ' fixe')
          + (isDrawn ? ' fraiche' : '');

        return h('button', {
          class: cls,
          'data-id': String(card.id),
          'aria-label': nomCarte(card) + (isSel ? ` (sélectionnée ${selIdx + 1})` : ''),
          'aria-pressed': selDigit != null ? String(isSel) : undefined,
          disabled: !clickable,
          style: { '--i': i },
          onclick: () => {
            if (!clickable) return;

            // Enchaînement déjà commencé : clic sur une carte sélectionnée -> retirer ;
            // clic sur une autre carte du même chiffre -> ajouter à la suite.
            if (selDigit != null) {
              if (isSel) {
                selectedIds.splice(selIdx, 1);
                sfx.pop(); buzz(10);
                rafraichirSelection();
                return;
              }
              if (isSameDigit) {
                selectedIds.push(card.id);
                sfx.pop(); buzz(12);
                rafraichirSelection();
                return;
              }
            }

            // Première sélection d'un chiffre présent plusieurs fois dans la main (option `memeChiffre`).
            if (ok && canChainNow && peutEnchainer(hand, card, true)) {
              selectedIds = [card.id];
              sfx.pop(); buzz(12);
              rafraichirSelection();
              return;
            }

            // Sinon, jeu immédiat en un seul geste.
            selectedIds = [];
            if (card.c === 'w') {
              ouvrirChoixCouleur(card.id);
              sfx.pop();
            } else {
              fermerChoixCouleur();
              sfx.card(); buzz(15);
              g.send({ type: 'play', id: card.id });
            }
          },
        },
        h('span', { class: 'uno-carte-svg', html: svgCarteUno(card) }),
        isSel ? h('span', { class: 'uno-sel-badge', 'aria-hidden': 'true' }, String(selIdx + 1)) : null);
      });

      // Téléphone : plus il y a de cartes, plus il y en a par rangée (toute la main reste en vue sans défiler).
      const col = hand.length <= 4 ? 4 : hand.length <= 6 ? 5 : hand.length <= 12 ? 6 : hand.length <= 21 ? 7 : 9;
      const rail = h('div', { class: 'uno-main', style: { '--col': col } }, ...cards);
      mainZone.replaceChildren(
        h('div', { class: 'uno-main-tete' },
          h('span', { class: 'uno-main-qui' }, g.hotseat ? `Main de ${g.nameOf(moi)} (${hand.length})` : `Tes cartes (${hand.length})`),
          h('span', { class: 'uno-main-aide' }, hintTxt)),
        rail);
    }

    function peindreTable(v, monTour) {
      tableWrap.dataset.c = v.color || 'r';
      tableWrap.classList.toggle('inv', v.dir < 0);
      tableWrap.classList.toggle('mon-tour', monTour);

      const canDraw = monTour && !v.drawnId;
      const drawLabel = v.pendingDraw > 0 ? `Piocher +${v.pendingDraw}` : 'Piocher';
      const pileBtn = h('button', {
        class: 'uno-pioche' + (canDraw ? ' pret' : '') + (v.pendingDraw > 0 ? ' danger' : ''),
        disabled: !canDraw,
        'aria-label': v.pendingDraw > 0 ? `Piocher ${v.pendingDraw} cartes` : 'Piocher une carte',
        onclick: () => {
          if (!canDraw) return;
          selectedIds = [];
          fermerChoixCouleur();
          sfx.card(); buzz(20);
          g.send({ type: 'draw' });
        },
      },
      h('span', { class: 'uno-pile-epaisseur', 'aria-hidden': 'true' }),
      h('span', { class: 'uno-carte-visuel', html: svgDosUno() }),
      v.pendingDraw > 0 ? h('span', { class: 'uno-malus' }, `+${v.pendingDraw}`) : null,
      h('span', { class: 'uno-pile-etiquette' }, `${drawLabel} (${v.deckCount})`));
      piocheSlot.replaceChildren(pileBtn);

      const recent = (v.recent && v.recent.length ? v.recent : (v.top ? [v.top] : []));
      const angles = [-7, 5, 0];
      const stack = recent.map((c, idx) => {
        const isTop = idx === recent.length - 1;
        const rot = isTop ? 0 : angles[idx % 2];
        return h('span', {
          class: 'uno-def-carte' + (isTop ? ' dessus' : ''),
          'data-cid': String(c.id),
          style: { '--rot': rot + 'deg' },
          html: svgCarteUno(c, isTop ? v.color : null),
        });
      });
      defausseSlot.replaceChildren(
        h('div', { class: 'uno-defausse', 'aria-label': v.top ? `Défausse : ${nomCarte(v.top, v.color)}` : 'Défausse' }, ...stack));

      centreInfo.replaceChildren(pastilleCouleur(v.color));
    }

    function peindreActions(v, monTour) {
      const moi = g.me;
      const hand = v.hand || [];
      const btns = [];

      // Barre de validation de l'enchaînement même chiffre
      if (monTour && selectedIds.length > 0) {
        const selCards = selectedIds.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
        if (selCards.length) {
          const digit = selCards[0].v;
          const lastCard = selCards[selCards.length - 1];
          const toutesMeme = hand.filter((c) => estChiffre(c) && c.v === digit);
          const colNom = NOM_COULEUR[lastCard.c] || '';
          const libPoser = selCards.length > 1
            ? `Poser ${selCards.length}× ${digit} (${colNom})`
            : `Poser ${digit} ${colNom}`;
          btns.push(h('button', {
            class: 'uno-btn-poser',
            onclick: () => {
              const ids = selCards.map((c) => c.id);
              selectedIds = [];
              fermerChoixCouleur();
              sfx.card(); buzz(ids.length > 1 ? [20, 25, 20] : 15);
              g.send(ids.length > 1 ? { type: 'play', ids } : { type: 'play', id: ids[0] });
            },
          }, libPoser));
          if (toutesMeme.length > selCards.length) {
            btns.push(h('button', {
              class: 'btn btn-soft uno-btn-tout',
              onclick: () => {
                const deja = new Set(selectedIds);
                for (const c of toutesMeme) if (!deja.has(c.id)) selectedIds.push(c.id);
                sfx.pop(); buzz(12);
                rafraichirSelection();
              },
            }, `Tout (${toutesMeme.length})`));
          }
          btns.push(h('button', {
            class: 'btn btn-ghost btn-sm',
            onclick: () => { selectedIds = []; rafraichirSelection(); },
          }, 'Annuler'));
        }
      }

      // Bouton UNO ! (2 cartes à son tour, 1 carte encore vulnérable, ou enchaînement laissant 1 carte)
      const peutUno = (hand.length === 1 && v.unoVulnerable === moi)
        || (monTour && !v.unoSafe[moi] && (
          peutCrierUno(hand, !!v.memeChiffre)
          || (selectedIds.length > 0 && hand.length - selectedIds.length === 1)
        ));
      if (peutUno) {
        btns.push(h('button', {
          class: 'uno-btn-uno',
          'aria-label': 'Crier UNO',
          onclick: () => { sfx.ok(); buzz([30, 30, 60]); g.send({ type: 'uno' }); },
        }, 'UNO !'));
      }

      // Bouton Contre-UNO ! (si un adversaire a 1 carte sans avoir crié UNO)
      if (v.unoVulnerable && v.unoVulnerable !== moi) {
        btns.push(h('button', {
          class: 'uno-btn-contre',
          onclick: () => { sfx.boing(); buzz([40, 20, 40]); g.send({ type: 'contre' }); },
        }, `Contre-UNO sur ${g.nameOf(v.unoVulnerable)} ! (+2)`));
      }

      // Bouton Passer (seulement après avoir pioché 1 carte jouable)
      if (monTour && v.drawnId) {
        btns.push(h('button', {
          class: 'btn btn-soft',
          onclick: () => { fermerChoixCouleur(); sfx.pop(); g.send({ type: 'pass' }); },
        }, 'Passer le tour'));
      }

      barreActions.replaceChildren(...btns);
      barreActions.classList.toggle('hidden', !btns.length);
    }

    function peindreRideau(v) {
      const cacher = !!(g.hotseat && v.phase === 'play' && hotseatReadyFor !== v.cur);
      rideau.classList.toggle('hidden', !cacher);
      mainZone.classList.toggle('hidden', cacher || v.phase !== 'play');
      barreActions.classList.toggle('hidden', cacher || v.phase !== 'play' || !barreActions.childNodes.length);
      if (cacher) {
        rideau.replaceChildren(
          h('div', { class: 'uno-rideau-carte' },
            h('span', { class: 'uno-rideau-dos', html: svgDosUno() }),
            h('h3', null, `Passe le téléphone à ${g.nameOf(v.cur)}`),
            h('p', { class: 'muted small' }, 'Ne regarde pas les cartes avant de lui tendre le téléphone !'),
            h('button', {
              class: 'btn btn-primary btn-big btn-block',
              onclick: () => { hotseatReadyFor = v.cur; sfx.card(); if (lastV && lastRoom) maj(lastRoom, lastV); },
            }, `C'est moi (${g.nameOf(v.cur)}) — Voir mes cartes`)));
      }
    }

    function maj(room, v) {
      lastRoom = room;
      lastV = v;
      el.dataset.m = g.local ? 'ici' : modeDe(room);
      const moi = playerOf(room, g.me);
      const fini = v.phase === 'end';
      const recap = v.phase === 'round';
      const jeu = v.phase === 'play';
      const monTour = jeu && v.cur === g.me;
      nettoyerSelection(v, monTour);

      if (pendingWildId && (!jeu || v.cur !== g.me || !(v.hand || []).some((c) => c.id === pendingWildId))) {
        fermerChoixCouleur();
      }

      for (const z of [head, advs, tableWrap, banniere]) z.classList.toggle('hidden', fini);
      recapZone.classList.toggle('hidden', !recap);
      if (!jeu) {
        mainZone.classList.add('hidden');
        barreActions.classList.add('hidden');
        rideau.classList.add('hidden');
      }

      remplir(finalZone, fini ? v.gid + ':end' : '', () => (fini ? endScreen(room, g, v.roundWin ? `${g.nameOf(v.roundWin.pid)} remporte la partie !` : 'Fin de la partie !') : []));
      if (fini) {
        remplir(chef, v.gid + ':end', () => []);
        return;
      }

      const mancheTxt = v.goal > 1 ? `Manche ${v.round} · ${v.goal} pts` : `Manche ${v.round}`;
      remplir(manchePill, mancheTxt, () => [mancheTxt]);
      remplir(sensEl, String(v.dir), () => [badgeSens(v.dir)]);
      setText(scorePill, '🏆 ' + (moi ? moi.score : 0));

      peindreAdversaires(room, v);
      peindreTable(v, monTour);

      const txt = phraseAction(v, g, false);
      banniere.textContent = txt;
      banniere.classList.toggle('alerte', v.pendingDraw > 0 || (v.last && (v.last.kind === 'uno' || v.last.kind === 'contre')));

      if (jeu) {
        peindreMain(v, monTour);
        peindreActions(v, monTour);
        peindreRideau(v);
      }

      if (recap && v.roundWin) {
        remplir(recapZone, `${v.gid}:r:${v.round}`, () => [
          h('div', { class: 'jn-carte uno-recap' },
            h('h3', null, `${g.nameOf(v.roundWin.pid)} gagne la manche ${v.round} !`),
            h('p', null, `+${pluriel(v.roundWin.pts, 'point')} (total : ${v.roundWin.total}/${v.goal} pts)`),
            g.isHost
              ? h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) }, 'Manche suivante →')
              : h('p', { class: 'muted small' }, 'Manche suivante dans quelques secondes…')),
        ]);
      }

      remplir(chef, `${v.gid}:${v.phase}:${g.isHost}:${!!g.local}`, () => (g.isHost && !g.local ? [
        h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Terminer la partie', onclick: () => g.send({ type: 'stop' }) }, 'Terminer'),
      ] : []));

      // Sons & animations sur nouvel événement
      if (v.last && v.last.seq !== lastSeq) {
        const neuf = lastSeq !== -1;
        lastSeq = v.last.seq;
        if (neuf) {
          const k = v.last.kind, c = v.last.card;
          if (k === 'uno') { sfx.ok(); buzz([30, 30, 50]); }
          else if (k === 'contre') { sfx.boom(); secouer(tableWrap, 0.7); buzz([60, 40, 60]); }
          else if (k === 'round') { sfx.fanfare(); buzz([40, 30, 80]); }
          else if (k === 'play' && c) {
            if (v.last.count > 1) { sfx.ok(); sfx.card(); buzz([20, 25, 20]); }
            else if (c.v === '+4') { sfx.boom(); secouer(tableWrap, 0.8); buzz([70, 30, 70]); }
            else if (c.v === '+2') { sfx.bad(); secouer(tableWrap, 0.45); buzz(40); }
            else if (c.v === 'rev') { sfx.swoosh(); }
            else if (c.v === 'skip') { sfx.boing(); }
            else if (v.last.by !== g.me) { sfx.card(); }
          } else if (k === 'draw' && v.last.by !== g.me) {
            sfx.card();
          }
        }
      }
    }

    return {
      update: maj,
      destroy() { figs.destroy(); },
    };
  },

  // ---------- Écran télé (1280 × 720, zéro secret) ----------
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const manchePill = h('span', { class: 'pill' });
    const sensEl = h('span', { class: 'slot-inline' });
    const colEl = h('span', { class: 'slot-inline' });
    const figs = figures({ tete: true });
    const joueurs = h('div', { class: 'uno-tv-joueurs' });
    const pioche = h('div', { class: 'uno-tv-pioche' });
    const defausse = h('div', { class: 'uno-tv-defausse' });
    const splash = h('div', { class: 'uno-tv-splash' });
    const table = h('div', { class: 'uno-tv-table' },
      h('div', { class: 'uno-anneau', 'aria-hidden': 'true' },
        h('span', { class: 'uno-fleche f1' }, '↻'),
        h('span', { class: 'uno-fleche f2' }, '↻')),
      h('div', { class: 'uno-tv-piles' }, pioche, defausse),
      splash);
    const dit = tvSay();

    const stage = tvStage(root,
      h('div', { class: 'tv-bar' }, manchePill, sensEl, h('div', { class: 'grow' }), colEl),
      table,
      dit.el,
      joueurs);
    stage.main.classList.add('uno-tv');

    const jMap = new Map();
    let lastSeq = -1;

    function peindreJoueurs(room, v) {
      const ids = new Set(v.order);
      for (const [pid, item] of jMap) {
        if (!ids.has(pid)) { item.el.remove(); jMap.delete(pid); }
      }
      joueurs.dataset.n = v.order.length > 6 ? 'plein' : '';
      let avant = null;
      for (const pid of v.order) {
        const p = playerOf(room, pid);
        if (!p) continue;
        let item = jMap.get(pid);
        if (!item) {
          const nom = h('b', { class: 'uno-tv-nom' });
          const main = h('div', { class: 'uno-tv-dos' });
          const nb = h('span', { class: 'uno-tv-nb' });
          const unoTag = h('span', { class: 'uno-tv-tag' });
          const tete = h('span', { class: 'qr-tete' }, figs.fig(p));
          item = {
            nom, main, nb, unoTag, n: -1,
            el: h('div', { class: 'uno-tv-j', 'data-pid': pid }, tete, nom, main, nb, unoTag),
          };
          jMap.set(pid, item);
        } else {
          figs.fig(p);
        }
        if (item.nom.textContent !== p.name) item.nom.textContent = p.name;
        const c = (v.counts[pid] != null ? v.counts[pid] : 0);
        if (item.n !== c) {
          item.n = c;
          item.main.innerHTML = miniEventailDos(c);
          item.nb.textContent = String(c);
        }
        const isUno = c === 1;
        const vuln = v.unoVulnerable === pid;
        item.el.classList.toggle('cur', v.cur === pid);
        item.el.classList.toggle('uno', isUno);
        item.el.classList.toggle('vuln', vuln);
        item.el.classList.toggle('parti', !p.on);
        const tag = vuln ? 'CONTRE-UNO ?' : isUno ? 'UNO !' : '';
        if (item.unoTag.textContent !== tag) item.unoTag.textContent = tag;
        const ici = avant ? avant.nextSibling : joueurs.firstChild;
        if (ici !== item.el) joueurs.insertBefore(item.el, ici);
        avant = item.el;
      }
    }

    return {
      update(room, v) {
        if (stage.end(room, v.phase === 'end')) { lastSeq = -1; return; }
        setText(manchePill, v.goal > 1 ? `🃏 Manche ${v.round} · ${v.goal} pts` : `🃏 Manche ${v.round}`);
        remplir(sensEl, String(v.dir), () => [badgeSens(v.dir)]);
        remplir(colEl, v.color, () => [pastilleCouleur(v.color)]);

        table.dataset.c = v.color || 'r';
        table.classList.toggle('inv', v.dir < 0);

        pioche.replaceChildren(
          h('span', { class: 'uno-pile-epaisseur', 'aria-hidden': 'true' }),
          h('span', { class: 'uno-carte-visuel', html: svgDosUno() }),
          v.pendingDraw > 0 ? h('span', { class: 'uno-malus' }, `+${v.pendingDraw}`) : null,
          h('span', { class: 'uno-tv-deck-n' }, `${v.deckCount}`));

        const recent = v.recent && v.recent.length ? v.recent : (v.top ? [v.top] : []);
        const angles = [-8, 6, 0];
        defausse.replaceChildren(...recent.map((c, idx) => {
          const isTop = idx === recent.length - 1;
          return h('span', {
            class: 'uno-def-carte' + (isTop ? ' dessus' : ''),
            style: { '--rot': (isTop ? 0 : angles[idx % 2]) + 'deg' },
            html: svgCarteUno(c, isTop ? v.color : null),
          });
        }));

        // Effet visuel de gros coup (UNO !, +4, +2, Inversion, Passer)
        const l = v.last;
        let spTxt = '';
        if (l) {
          if (l.kind === 'uno') spTxt = 'UNO !';
          else if (l.kind === 'contre') spTxt = 'CONTRE-UNO ! +2';
          else if (l.kind === 'play' && l.card) {
            if (l.count > 1) spTxt = `${l.count}× ${l.card.v} !`;
            else if (l.card.v === '+4') spTxt = v.pendingDraw > 0 ? `+${v.pendingDraw} !` : '+4 !';
            else if (l.card.v === '+2') spTxt = v.pendingDraw > 0 ? `+${v.pendingDraw} !` : '+2 !';
            else if (l.card.v === 'rev') spTxt = 'INVERSION !';
            else if (l.card.v === 'skip') spTxt = 'PASSÉ !';
          }
        }
        if (splash.textContent !== spTxt) {
          splash.textContent = spTxt;
          splash.classList.toggle('on', !!spTxt);
        }

        const tourMsg = v.phase === 'play' ? ` · Au tour de ${g.nameOf(v.cur)}` : '';
        dit.set((phraseAction(v, g, true) || `Au tour de ${g.nameOf(v.cur)}`) + (l && l.kind === 'start' ? '' : tourMsg));

        peindreJoueurs(room, v);

        if (l && l.seq !== lastSeq) {
          const neuf = lastSeq !== -1;
          lastSeq = l.seq;
          if (neuf) {
            if (l.kind === 'uno') sfx.ok();
            else if (l.kind === 'contre') { sfx.boom(); secouer(table, 0.7); }
            else if (l.kind === 'round') sfx.fanfare();
            else if (l.kind === 'play' && l.card) {
              if (l.count > 1) { sfx.ok(); sfx.card(); secouer(table, 0.35); }
              else if (l.card.v === '+4') { sfx.boom(); secouer(table, 0.8); }
              else if (l.card.v === '+2') { sfx.bad(); secouer(table, 0.45); }
              else if (l.card.v === 'rev') sfx.swoosh();
              else if (l.card.v === 'skip') sfx.boing();
              else sfx.card();
            } else if (l.kind === 'draw') sfx.card();
          }
        }
      },
      destroy() { figs.destroy(); },
    };
  },
};
