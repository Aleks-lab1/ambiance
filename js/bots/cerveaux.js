// Ce que fait un bot dans chaque jeu : d'après SA vue (celle qu'un joueur recevrait), il renvoie l'action à envoyer à
// l'hôte, ou null. Pour les réponses (quiz, mot à trouver…), il regarde l'état de l'hôte (`x.etat`) et « sait »
// une fois sur deux : sans ça, les parties n'avanceraient pas. Les actions refusées par le jeu sont sans effet.
import { STEPS } from '../games/paquet.js';
import { YAMS_CATS } from '../plateau-core.js';
import { loadDico } from '../bonmot-core.js';
import { choisirCoupBot } from '../uno-core.js';

let dico = null;
loadDico().then((d) => { dico = d; }).catch(() => {});

const hasard = (n) => Math.floor(Math.random() * n);
const au = (liste) => (liste && liste.length ? liste[hasard(liste.length)] : undefined);
const chance = (p) => Math.random() < p;
const melange = (n) => [...Array(n).keys()].sort(() => Math.random() - 0.5);
const PHRASES = ['un chat sur un vélo', 'la mer', 'une pizza géante', 'mon voisin', 'le lundi matin', 'un dragon timide',
  'les vacances', 'du fromage', 'une fusée', 'le karaoké', 'un pingouin', 'la sieste'];
const phrase = () => au(PHRASES);
const autres = (x, ids) => (ids || []).filter((p) => p !== x.moi);
const motQui = (lettres, pos, deja) => (dico ? au(dico.examples(lettres, pos, deja || new Set(), 6)) : null);

// x = { moi, chef, v (vue du jeu), etat (état chez l'hôte), salle, mem (mémoire du bot pour cette partie), t (ms), recu }
// Après la réponse, le chef (seulement un bot en mode télé) passe à la suite au bout d'un moment.
function suite(x, a = { type: 'next' }, apres = 7000) {
  if (!x.chef) return null;
  const cle = JSON.stringify([x.v.phase, x.v.round, x.v.i, x.v.n, x.v.turn, x.v.manche]);
  if (x.mem.suite !== cle) { x.mem.suite = cle; x.mem.suiteAt = x.t + apres; }
  return x.t >= x.mem.suiteAt ? a : null;
}

function course(x) { // les six jeux de rapidité
  const v = x.v;
  if (v.phase !== 'q') return suite(x);
  if (v.mine && (v.mine.ok !== false)) return null;
  const Q = x.etat.list && x.etat.list[x.etat.i];
  if (!Q) return null;
  if (v.q.opts) return { type: 'answer', v: chance(0.6) ? Q.ans.i : hasard(v.q.opts.length) };
  if (v.mode === 'estim') return { type: 'answer', v: Math.round((Number(Q.ans.n) || 100) * (0.5 + Math.random())) };
  if (chance(0.55)) return chance(0.5) ? null : { type: 'answer', v: phrase() };
  return { type: 'answer', v: Q.ans.text };
}

const vote = (binaire) => (x) => {
  const v = x.v;
  if (v.phase !== 'vote') return suite(x);
  if (x.mem.vote === v.round + ':' + v.gid + ':' + v.n + ':' + v.i) return null;
  x.mem.vote = v.round + ':' + v.gid + ':' + v.n + ':' + v.i;
  return { type: 'vote', v: binaire === 'dix' ? hasard(11) : binaire === 'qui' ? au(x.salle.players.map((p) => p.pid)) : hasard(2) };
};

const equipe = (x) => { // Taboo, Mime, Time's Up!
  const v = x.v;
  if (v.phase === 'ready') return v.role === 'giver' ? { type: 'start' } : null;
  if (v.phase === 'recap') return v.giver === x.moi ? { type: 'next' } : suite(x);
  if (v.phase !== 'play') return null;
  if (v.silent) {
    if (v.role === 'giver' && v.word) return { type: 'clue', t: phrase() };
    if (v.role === 'mate') return { type: 'guess', t: chance(0.25) && x.etat.word ? x.etat.word[0] : phrase() };
    return null;
  }
  return v.role === 'giver' && chance(0.6) ? { type: chance(0.75) ? 'ok' : 'pass' } : null;
};

const cartes = (x) => { // Et si, Cap, Action ou vérité
  const v = x.v, moiAussi = v.who === x.moi;
  if (v.phase === 'choose') return moiAussi ? { type: 'choose', kind: au(['action', 'verite']) } : null;
  if (v.phase === 'card') {
    if (x.etat.st.silent && x.etat.ans && !x.etat.ans[x.moi]) return { type: 'write', t: phrase() };
    if (!moiAussi) return null;
    // « Et si » est une simple carte à lire ; Cap et Action ou vérité sont des défis réussis ou non.
    return x.salle.game.type === 'etsi' ? attendre(x, 4000, { type: 'next' }) : attendre(x, 3000, { type: 'done', ok: chance(0.7) });
  }
  if (v.phase === 'vote' && v.list) {
    if (x.mem.vote === v.n) return null;
    x.mem.vote = v.n;
    return { type: 'vote', i: hasard(v.list.length) };
  }
  return moiAussi ? { type: 'next' } : suite(x);
};

const equipes = { // Loup-garou
  loup: (x) => {
    const v = x.v;
    if (!v.silent) return null; // à voix haute : c'est le chef qui mène, à la main
    if (v.phase === 'end' || !v.alive[x.moi] && v.phase !== 'hunter') return null;
    const cibles = v.players.filter((p) => p !== x.moi && v.alive[p]);
    if (v.phase === 'night') {
      if (v.myRole === 'loup') return { type: 'bite', pid: au(cibles.filter((p) => !(v.wolves || []).includes(p))) };
      if (v.myRole === 'voyante' && !v.seerDone) return { type: 'see', pid: au(cibles) };
      if (v.myRole === 'docteur' && !v.save) return { type: 'save', pid: au(v.players.filter((p) => v.alive[p])) };
      return null;
    }
    if (v.phase === 'hunter') return v.hunter === x.moi ? { type: 'shoot', pid: au(cibles) } : null;
    if (v.phase === 'day' && !(v.votes || {})[x.moi]) return chance(0.2) ? { type: 'say', t: phrase() } : { type: 'vote', pid: au(cibles) };
    return null;
  },
};

export const CERVEAUX = {
  'race-quiz': course, 'race-emoji': course, 'race-anag': course, 'race-estim': course, 'race-vf': course, 'race-calc': course,
  'vote-tp': vote('bin'), majorite: vote('bin'), 'vote-dix': vote('dix'), 'vote-qui': vote('qui'), 'vote-op': vote('bin'), 'vote-jamais': vote('bin'),
  'eq-mi': equipe, 'eq-mime': equipe, chapeau: equipe,
  etsi: cartes, cap: cartes, action: cartes,
  loup: equipes.loup,

  royal(x) { // Quiz Royal : répond juste 3 fois sur 4 ; fantôme, il mise sur un survivant
    const v = x.v;
    if (v.phase === 'intro' || v.phase === 'fin') return suite(x);
    if (!v.q) return null;
    if (v.vies[x.moi] > 0) {
      if (v.phase === 'reveal') return suite(x);
      return v.mine == null ? { type: 'answer', v: chance(0.7) ? x.etat.q.ans.i : hasard(v.q.opts.length) } : null;
    }
    if (!v.paris[x.moi] && !(v.res && v.res.fini) && chance(0.5)) return { type: 'pari', sur: au(Object.keys(v.vies).filter((p) => v.vies[p] > 0)) };
    return v.phase === 'reveal' ? suite(x) : null;
  },
  fusee(x) { // La Fusée : reste souvent au début, saute de plus en plus ; au sol, il parie parfois
    const v = x.v;
    if (v.phase === 'intro' || v.phase === 'fin') return suite(x);
    if (v.phase !== 'choix') return null;
    if (v.bord.includes(x.moi)) return v.mine ? null : { type: 'choix', v: chance(0.08 + v.etage * 0.07) ? 'saute' : 'reste', e: v.etage };
    return !v.pari && chance(0.3) ? { type: 'pari', etage: v.etage + hasard(9 - v.etage) } : null;
  },
  uno(x) { // UNO : joue avec la vraie IA UNO, crie UNO et attrape les oublis
    const v = x.v;
    if (v.phase === 'round') return suite(x, { type: 'next' }, 3500);
    if (v.phase !== 'play') return null;
    if (v.unoVulnerable && v.unoVulnerable !== x.moi && chance(0.4)) return { type: 'contre' };
    if (v.unoVulnerable === x.moi) return { type: 'uno' };
    if (v.cur !== x.moi) return null;
    const idx = v.order.indexOf(x.moi);
    const nextPid = v.order[(idx + v.dir + v.order.length) % v.order.length];
    return choisirCoupBot({
      hand: v.hand || [],
      top: v.top,
      color: v.color,
      pendingDraw: v.pendingDraw,
      cumul: v.cumul,
      drawnId: v.drawnId,
      nextCount: (v.counts && v.counts[nextPid]) || 7,
      level: 'malin',
      unoCalled: !!(v.unoSafe && v.unoSafe[x.moi]),
      memeChiffre: !!v.memeChiffre,
    });
  },
  debats(x) {
    const v = x.v;
    if (v.phase === 'result') return suite(x);
    if ((v.phase === 'pour' && v.pour === x.moi) || (v.phase === 'contre' && v.contre === x.moi)) return attendre(x, 6000, { type: 'done' });
    return v.phase === 'vote' && v.mine == null ? { type: 'vote', v: hasard(2) } : null;
  },
  cinq(x) {
    const v = x.v;
    if (v.phase === 'ready') return v.player === x.moi ? { type: 'go' } : null;
    if (v.phase === 'judge') return v.player !== x.moi && v.mine == null ? { type: 'judge', ok: chance(0.6) } : null;
    return v.phase === 'result' && v.player === x.moi ? { type: 'next' } : suite(x);
  },
  deuxverites(x) {
    const v = x.v;
    if (v.phase === 'write') return v.teller === x.moi ? { type: 'submit', items: ['J\'adore ' + phrase(), 'J\'ai peur de ' + phrase(), 'Je rêve de ' + phrase()], lie: hasard(3) } : null;
    if (v.phase === 'vote') return v.teller !== x.moi && v.mine == null ? { type: 'vote', v: hasard(3) } : null;
    return v.teller === x.moi ? { type: 'next' } : suite(x);
  },
  curseur(x) {
    const v = x.v;
    if (v.phase === 'clue') return v.giver === x.moi ? { type: 'clue', v: phrase() } : null;
    if (v.phase === 'guess') {
      if (v.giver === x.moi || x.mem.guess === v.round) return null;
      x.mem.guess = v.round;
      return { type: 'guess', v: hasard(101) };
    }
    return v.giver === x.moi ? { type: 'next' } : suite(x);
  },
  danssatete(x) {
    const v = x.v;
    if (v.phase === 'rank') return v.mine ? null : { type: 'rank', o: melange(5) };
    return v.judge === x.moi ? { type: 'next' } : suite(x);
  },
  ordre(x) {
    const v = x.v;
    if (v.phase === 'q') return v.mine ? null : { type: 'order', o: chance(0.35) ? x.etat.sol.slice() : melange(4) };
    return suite(x);
  },
  quisuisje(x) {
    const v = x.v;
    if (v.phase !== 'play') return null;
    if (v.q && v.q.pid !== x.moi && !v.q.mine) return { type: 'answer', v: au(['oui', 'non', 'nsp']) };
    if (v.found[x.moi]) return null;
    if (v.silent && v.asker === x.moi && !v.q) return chance(0.6) ? { type: 'ask', v: 'Est-ce que je suis connu ?' } : { type: 'next' };
    if (chance(0.1)) return { type: 'guess', v: chance(0.5) && x.etat.who ? x.etat.who[x.moi] : phrase() };
    return !v.silent && v.asker === x.moi && chance(0.2) ? { type: 'next' } : null;
  },
  chifoumi: (x) => (x.v.phase === 'pick' && !x.v.mine ? { type: 'pick', c: au(['pierre', 'feuille', 'ciseaux']) } : null),

  bataille(x) {
    const v = x.v;
    if (v.phase === 'place') return v.me >= 0 && !v.ready[v.me] ? { type: 'ready' } : null;
    if (v.phase === 'play') return v.me === v.turn ? { type: 'fire', i: hasard(x.etat.shots[1 - v.me].length || 100) } : null;
    return v.me >= 0 ? attendre(x, 5000, { type: 'again' }) : null;
  },
  memory(x) {
    const v = x.v;
    if (v.phase !== 'play' || v.cur !== x.moi) return null;
    return { type: 'flip', i: au(v.cards.map((c, i) => (c == null ? i : -1)).filter((i) => i >= 0)) };
  },
  yams(x) {
    const v = x.v;
    if (v.phase !== 'play' || v.cur !== x.moi) return null;
    if (v.rolls === 0 || (v.rolls < 3 && chance(0.5))) return { type: 'roll' };
    return { type: 'score', c: au(YAMS_CATS.filter((c) => (v.sheets[x.moi] || {})[c.id] == null)).id };
  },
  morpion(x) {
    const v = x.v;
    if (v.phase === 'over') return v.duo.includes(x.moi) ? attendre(x, 4000, { type: 'again' }) : null;
    if (v.duo[v.turn] !== x.moi) return null;
    return { type: 'play', i: hasard(v.quatre ? 7 : 9) };
  },

  roi: (x) => (x.v.phase === 'draw' && x.v.who === x.moi ? { type: 'draw' } : null),
  plusmoins(x) {
    const v = x.v;
    if (v.phase !== 'guess' || v.who !== x.moi) return null;
    if (v.streak >= 3 && chance(0.5)) return { type: 'bank' };
    return { type: 'guess', up: v.cur.v < 8 };
  },
  bus(x) {
    const v = x.v;
    if (v.who !== x.moi) return null;
    if (v.phase === 'won') return { type: 'next' };
    return v.phase === 'play' ? { type: 'answer', choice: au(STEPS[v.step].opts).id } : null;
  },
  bouteille: (x) => (x.v.phase !== 'spin' && x.v.spinner === x.moi ? attendre(x, x.v.phase === 'result' ? 6000 : 500, { type: 'spin' }) : null),
  roue: (x) => (x.v.phase !== 'spin' && x.v.who === x.moi ? attendre(x, x.v.phase === 'result' ? 6000 : 500, { type: 'spin' }) : null),
  doigt(x) {
    const v = x.v;
    if (v.phase === 'done') return suite(x, { type: 'again' });
    return v.hold.includes(x.moi) ? null : { type: 'hold', on: true };
  },
  outils: (x) => (chance(0.05) ? { type: au(['roll', 'flip']) } : null),

  patate(x) {
    const v = x.v;
    if (v.phase === 'boom') return suite(x);
    return v.phase === 'play' && v.holder === x.moi ? attendre(x, 1200 + hasard(2000), { type: 'pass' }) : null;
  },
  reflexes(x) {
    const v = x.v;
    if (v.phase !== 'wait') return null; // après le résultat, le jeu enchaîne seul
    if (v.mine) return null;
    if (x.mem.go !== v.goAt) { x.mem.go = v.goAt; x.mem.tap = v.goAt + 220 + hasard(450); }
    return x.t >= x.mem.tap ? { type: 'tap', at: x.t } : null;
  },
  couleurs(x) {
    const v = x.v;
    if (v.phase === 'result') return suite(x);
    if (v.phase !== 'play') { x.mem.n = 0; return null; }
    x.mem.n = (x.mem.n || 0) + (chance(0.7) ? 1 : 0);
    return { type: 'score', n: x.mem.n };
  },
  sequence(x) {
    const v = x.v;
    if (!v.alive.includes(x.moi) || v.phase === 'result' || v.phase === 'end' || x.t < v.showEnd || x.mem.seq === v.round) return null;
    x.mem.seq = v.round;
    const seq = v.seq.slice();
    if (chance(0.06 * seq.length)) seq[hasard(seq.length)] = -1;
    return { type: 'answer', seq };
  },

  petitbac(x) {
    const v = x.v;
    if (v.phase !== 'write') return suite(x, { type: 'next' }, 12000);
    const l = String(v.letter).toLowerCase();
    if (x.mem.pb !== v.round) {
      x.mem.pb = v.round;
      return { type: 'save', list: v.cats.map(() => (chance(0.8) && dico ? au(dico.examples(l, 'start', new Set(), 6)) || '' : '')) };
    }
    return null;
  },
  motmystere(x) {
    const v = x.v;
    if (v.phase === 'result') return suite(x);
    if (v.phase !== 'play' || !dico || !x.etat.target || (x.etat.done || {})[x.moi]) return null;
    const n = x.etat.target.length;
    return attendre(x, 4000 + hasard(5000), { type: 'guess', w: chance(0.2) ? x.etat.target : au(dico.playable(n, n).slice(50, 1500)).n });
  },
  pendu(x) {
    const v = x.v;
    if (v.phase === 'choose') return v.chooser === x.moi ? { type: 'word', w: au(['ballon', 'fromage', 'parapluie', 'girafe', 'chaussette']) } : null;
    if (v.phase === 'over') return v.chooser === x.moi ? { type: 'next' } : suite(x);
    if (v.phase !== 'play' || x.etat.cur !== x.moi) return null;
    const libres = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((c) => !x.etat.tried.includes(c));
    const bonnes = libres.filter((c) => x.etat.target.includes(c.toLowerCase()));
    return { type: 'letter', k: chance(0.55) && bonnes.length ? au(bonnes) : au(libres) };
  },

  front(x) {
    const v = x.v;
    if (v.phase === 'ready') return v.guesser === x.moi ? { type: 'start' } : null;
    if (v.phase === 'recap') return v.guesser === x.moi ? { type: 'next' } : suite(x);
    if (v.phase !== 'play' || v.guesser === x.moi) return null;
    return chance(0.12) ? { type: chance(0.75) ? 'ok' : 'pass', k: v.wk } : null;
  },
  nioui(x) {
    const v = x.v;
    if (v.phase === 'ready') return v.victim === x.moi || v.asker === x.moi ? { type: 'start' } : null;
    if (v.phase === 'result') return v.asker === x.moi ? { type: 'next' } : suite(x);
    if (v.phase !== 'play' || v.victim === x.moi) return null;
    if (chance(0.03)) return { type: 'fail' };
    return v.asker === x.moi && chance(0.35) ? { type: 'q' } : null;
  },

  unisson(x) {
    const v = x.v;
    if (v.phase === 'write') return v.mine ? null : { type: 'answer', v: au(['chien', 'plage', 'pizza', 'soleil', 'amour']) };
    return suite(x);
  },
  imposteur(x) {
    const v = x.v;
    if (v.phase === 'reveal') return suite(x);
    if (!v.inRound) return null;
    if (v.phase === 'words') return v.silent && v.cur === x.moi ? { type: 'clue', t: au(['petit', 'rond', 'chaud', 'bruyant', 'utile']) } : suite(x, { type: 'tovote' }, 12000);
    return v.phase === 'vote' && !v.myVote ? { type: 'vote', target: au(autres(x, v.players)) } : null;
  },
  menteur(x) {
    const v = x.v;
    if (v.phase === 'reveal') return suite(x);
    if (v.phase !== 'bid' || v.turn !== x.moi) return null;
    if (v.bid && (v.bid.q >= v.total * 0.45 || chance(0.3))) return { type: 'call' };
    return { type: 'bid', q: v.bid ? v.bid.q + 1 : Math.max(1, Math.floor(v.total / 4)), f: v.bid ? v.bid.f : 2 + hasard(5) };
  },
  bonmot(x) {
    const v = x.v;
    if (v.cur !== x.moi) return null;
    if (v.phase === 'pick') return { type: 'pick', c: au([...'ABCDEFGLMPRST']) };
    if (v.phase !== 'play' || !dico) return null;
    const cle = v.n + ':' + v.letters;
    if (x.mem.mot !== cle) { x.mem.mot = cle; x.mem.w = chance(0.85) ? motQui(v.letters, v.pos, new Set(x.etat.used || [])) : null; x.mem.i = 0; }
    const w = x.mem.w;
    if (!w) return null; // il sèche : la bombe explose
    if (x.mem.i < w.length) { x.mem.i = Math.min(w.length, x.mem.i + 2); return { type: 'typing', v: w.slice(0, x.mem.i) }; }
    return { type: 'word', v: w };
  },

  dessin(x) {
    const v = x.v;
    if (v.phase === 'choose') return v.drawer === x.moi ? { type: 'choose', i: hasard(v.choices.length) } : null;
    if (v.phase !== 'draw') return null;
    if (v.drawer === x.moi) { // quelques traits au hasard
      const id = 1 + hasard(1e9), p = [200 + hasard(400), 150 + hasard(300)];
      for (let i = 0; i < 6; i++) p.push(Math.max(0, Math.min(800, p[p.length - 2] + hasard(121) - 60)), Math.max(0, Math.min(600, p[p.length - 2] + hasard(121) - 60)));
      if (x.mem.trait) { const op = { k: 'a', id: x.mem.trait, p: p.slice(2) }; x.mem.trait = 0; return { type: 'op', op }; }
      x.mem.trait = id;
      return { type: 'op', op: { k: 's', id, c: au(['#111111', '#e53935', '#1e63d6', '#43a047']), w: 9, p: p.slice(0, 2) } };
    }
    if (v.found[x.moi] != null || !chance(0.15)) return null;
    return { type: 'guess', text: chance(0.15) ? x.etat.word : au(['chat', 'maison', 'arbre', 'voiture', 'soleil']) };
  },
  telephone(x) {
    const v = x.v;
    if (v.phase === 'reveal') return suite(x, { type: 'step' }, 4000);
    const m = x.recu.tel;
    if (v.phase !== 'play' || v.myDone || !v.inGame || !m || m.gid !== v.gid || m.round !== v.round) return null;
    const trait = () => ({ k: 's', id: 1 + hasard(1e9), c: au(['#111111', '#e53935', '#1e63d6']), w: 9, p: [...Array(8)].flatMap(() => [100 + hasard(600), 80 + hasard(440)]) });
    return attendre(x, 3000 + hasard(5000), { type: 'submit', round: v.round, content: m.kind === 'draw' ? [trait(), trait(), trait()] : phrase() });
  },
};

/** Renvoie `a` seulement `ms` après la première fois qu'on le propose dans cette étape. */
function attendre(x, ms, a) {
  const cle = a.type + JSON.stringify([x.v.phase, x.v.round, x.v.n, x.v.turn, x.v.rows && x.v.rows.length]);
  if (x.mem.att !== cle) { x.mem.att = cle; x.mem.attAt = x.t + ms; }
  if (x.t < x.mem.attAt) return null;
  x.mem.att = null;
  return a;
}

// ---------- Jeux en temps réel : des commandes au hasard, envoyées en continu ----------
const cap = (x, ms) => { // direction tenue un moment
  if (!x.mem.cap || x.t >= x.mem.capAt) { x.mem.cap = Math.random() * Math.PI * 2; x.mem.capAt = x.t + ms + hasard(ms); }
  return { x: Math.round(Math.cos(x.mem.cap) * 100) / 100, y: Math.round(Math.sin(x.mem.cap) * 100) / 100 };
};
/** Toutes les 100 ms : liste d'actions. */
export const COMMANDES = {
  slither: (x) => [{ type: 'c', ...cap(x, 900), b: chance(0.05) ? 1 : 0, q: x.t }, chance(0.02) ? { type: 'respawn' } : null],
  conquete: (x) => [{ type: 'c', ...cap(x, 700), q: x.t }],
  diep(x) {
    const d = cap(x, 1200);
    return [{ type: 'c', x: d.x, y: d.y, a: x.mem.cap + Math.sin(x.t / 700), f: 1, r: 0, af: 0, as: 0 },
      x.mem.opt !== x.v.gid ? ((x.mem.opt = x.v.gid), { type: 'opt', assist: true, auto: true }) : null,
      chance(0.03) ? { type: 'respawn' } : null];
  },
  radeaux(x) {
    if (x.v.phase === 'equipes') return [x.chef ? attendre(x, 4000, { type: 'go' }) : null];
    if (x.t >= (x.mem.petAt || 0)) { x.mem.pet = !x.mem.pet; x.mem.petAt = x.t + 400 + hasard(1400); if (x.mem.pet) x.mem.nb = (x.mem.nb || 0) + 1; }
    const d = cap(x, 900);
    return [{ type: 'c', x: d.x, p: x.mem.pet ? 1 : 0, n: x.mem.nb || 0, q: x.t }];
  },
  foule(x) {
    if (x.mem.d == null || x.t >= x.mem.dAt) { x.mem.d = chance(0.25) ? -1 : hasard(16); x.mem.dAt = x.t + 500 + hasard(1500); }
    return [{ type: 'mv', d: x.mem.d }, chance(0.01) ? { type: 'push' } : null];
  },
  course(x) {
    if (x.v.round !== x.mem.round) { x.mem.round = x.v.round; x.mem.n = 0; x.mem.force = 0.4 + Math.random() * 0.5; }
    if (x.v.phase !== 'go') return [];
    if (chance(x.mem.force)) x.mem.n++;
    return [{ type: 'tap', r: x.v.round, n: x.mem.n }];
  },
};
