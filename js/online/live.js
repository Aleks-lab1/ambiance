// Jeux en ligne en temps réel : Patate chaude, Réflexes, Couleurs pièges, La Séquence.
import { h, uid, shuffle, seg, pick, rand, setText } from '../ui.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, oups, nextOn, playerOf, drawNew, TV_PID, tvStage, endScreen } from './kit.js';
import PATATE from '../data/patate.js';
import { monde, modeDe, suspects, barreTemps, rangTetes, remplir } from '../partie.js';
import { table, meche } from '../patate-vue.js';
import { arrivee, feu, encre, exemple, points } from '../vite-vue.js';
import { tablee, ecranPlateau } from '../plateau-vue.js';
import { simon, seqStep } from '../mains-vue.js';

const name = (g, pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
const roundsSeg = (st, set, vals = [3, 5, 8]) => h('label', { class: 'field' }, 'Nombre de manches', seg(vals.map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));

// =====================================================================
// PATATE CHAUDE
// =====================================================================
const FUSE = { court: [10, 25], normal: [20, 45], long: [35, 70] };
// Mêmes paquets que la version locale (patate.js) : thèmes déjà vus partagés.
function patateTheme(s, mode) {
  const m = mode === 'mix' ? pick(['categories', 'syllabes', 'lettres']) : mode;
  if (m === 'categories') return { kicker: 'Cite…', text: drawNew(s, 'patate:c', PATATE.categories) };
  if (m === 'syllabes') return { kicker: 'Un mot qui contient', text: `« ${drawNew(s, 'patate:s', PATATE.syllabes)} »` };
  return { kicker: 'Un mot qui commence par', text: drawNew(s, 'patate:l', PATATE.lettres) };
}

export const patateOnline = {
  id: 'patate', name: 'Patate chaude', short: 'La bombe passe de téléphone en téléphone', emoji: '💣', minPlayers: 2, neuf: true, sansScore: true,
  defaults: { mode: 'categories', dur: 'normal', rounds: 5 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Thèmes', seg([{ value: 'categories', label: 'Catégories' }, { value: 'syllabes', label: 'Syllabes' }, { value: 'lettres', label: 'Lettres' }, { value: 'mix', label: 'Mélange' }], st.mode, (v) => set({ mode: v }))),
      h('label', { class: 'field' }, 'Mèche', seg([{ value: 'court', label: 'Courte' }, { value: 'normal', label: 'Normale' }, { value: 'long', label: 'Longue' }], st.dur, (v) => set({ dur: v }))),
      roundsSeg(st, set));
  },
  init(room, st) {
    const s = { gid: uid(), st, order: shuffle(activePids(room)), round: 0 };
    patateRound(room, s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'pass' && s.phase === 'play' && pid === s.holder) {
      const to = a.to && a.to !== pid && activePids(room).includes(a.to) ? a.to : nextOn(room, s.order, pid);
      if (to === pid) return false;
      s.holder = to; s.passes++;
      return true;
    }
    if (a.type === 'next' && s.phase === 'boom' && pid === room.host) { patateRound(room, s); return true; }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'play' && Date.now() >= s.end) {
      s.phase = 'boom'; s.loser = s.holder; oups(room, s.loser);
      for (const p of activePids(room)) if (p !== s.loser) addScore(room, p, 1);
      return true;
    }
    return false;
  },
  onLeave(room, s, pid) { if (pid === s.holder && s.phase === 'play') s.holder = nextOn(room, s.order, pid); },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  view(room, s) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, theme: s.theme, holder: s.holder, order: s.order, start: s.start, end: s.end, loser: s.loser, passes: s.passes, next: s.phase === 'play' ? nextOn(room, s.order, s.holder) : null }; },
  // Écran télé : tout le monde autour de la table, le thème au milieu, la bombe qui saute de l'un à l'autre.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), T = table({ grand: true });
    const st = tvStage(root, h('div', { class: 'ptt-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous)), T.el));
    const D = patateDeroule(g, T);
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { D.stop(); return; }
        const N = g.nameOf(v.phase === 'play' ? v.holder : v.loser);
        setText(titre, v.phase === 'play' ? `${N} a la bombe !` : `BOUM ! ${N} prend ${sip(2)}`);
        setText(sous, v.phase === 'play' ? `Manche ${v.round} sur ${v.rounds} : réponds à voix haute et passe-la` : 'Un point pour tous les autres');
        D.maj(r, v);
      },
      destroy() { D.stop(); T.destroy(); },
    };
  },
  mount(root, g) {
    const T = table(), dock = h('div', { class: 'host-dock' });
    const E = ecranPlateau('patate', { plateau: T.el, bouton: dock }), jn = monde(modeDe(null), E.el);
    root.append(jn);
    const D = patateDeroule(g, T);
    const passer = (to) => { g.send(to ? { type: 'pass', to } : { type: 'pass' }); sfx.swoosh(); buzz(20); };
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { D.stop(); jn.replaceChildren(...endScreen(r, g, 'Fin de la partie !', h('p', { class: 'center' }, 'Un point par bombe évitée.'))); return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        const joue = v.phase === 'play', moi = joue && v.holder === g.me, N = g.nameOf(joue ? v.holder : v.loser);
        E.el.classList.toggle('brule', moi);
        if (joue) E.dire(moi ? 'Tu as la bombe !' : `${N} a la bombe !`, moi ? 'Réponds à voix haute, puis lance-la' : v.next === g.me ? 'Tu es le prochain sur la liste…' : 'Ça peut tomber sur toi !');
        else E.dire(v.loser === g.me ? `Tu prends ${sip(2)} !` : `${N} prend ${sip(2)} !`, v.loser === g.me ? 'La bombe était chez toi' : '+1 point pour tous les autres');
        D.maj(r, v, moi ? passer : null);
        remplir(dock, joue ? `${moi}:${v.next}` : `boum:${g.isHost}`, () => (moi ? h('button', { class: 'btn btn-primary btn-big', onclick: () => passer() }, `Passer à ${g.nameOf(v.next)}`)
          : joue ? h('p', { class: 'status-line' }, `Manche ${v.round} sur ${v.rounds}`)
            : g.isHost ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, v.round < v.rounds ? 'Manche suivante' : 'Classement final') : h('p', { class: 'status-line' }, 'La suite arrive…')));
      },
      destroy() { D.stop(); T.destroy(); },
    };
  },
};
/** La table, la mèche et les sons, au téléphone et à la télé. */
function patateDeroule(g, T) {
  let v = null, etape = null, chez = null;
  const M = meche(g, T.bombe, () => v.holder === g.me);
  return {
    maj(r, view, surTouche = null) {
      v = view;
      const la = v.order.map((pid) => r.players.find((p) => p.pid === pid)).filter((p) => p && (p.on || p.pid === v.loser)), i = la.findIndex((p) => p.pid === g.me);
      const boum = v.phase === 'boom', key = `${v.gid}:${v.round}:${v.phase}`;
      T.maj({ cle: `${v.gid}:${v.round}`, theme: v.theme, porteur: boum ? v.loser : v.holder, boum,
        gens: (i > 0 ? la.slice(i).concat(la.slice(0, i)) : la).map((p) => ({ p, nom: name(g, p.pid), points: p.score })) }, surTouche);
      if (key !== etape) {
        etape = key; chez = null;
        if (boum) {
          M.stop(); sfx.boom(); buzz(v.loser === g.me ? [400, 100, 400, 100, 600] : [200, 100, 200]);
          for (const p of la) { const x = T.perso(p.pid); if (x) { if (p.pid === v.loser) x.triste(); else x.sauter(); } }
        } else { sfx.go(); M.lancer(v.start, v.end); }
      }
      if (!boum && chez !== v.holder && v.holder === g.me) buzz([60, 40, 60]);
      chez = v.holder;
    },
    stop() { M.stop(); etape = null; },
  };
}
function patateRound(room, s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  const [a, b] = FUSE[s.st.dur] || FUSE.normal;
  const on = activePids(room);
  s.theme = patateTheme(s, s.st.mode);
  s.holder = pick(on);
  s.start = Date.now();
  s.end = s.start + rand(a, b) * 1000;
  s.passes = 0; s.loser = null; s.phase = 'play';
}

// =====================================================================
// RÉFLEXES
// =====================================================================
/** Les résultats d'une manche, du plus rapide au plus lent. */
const rfxLignes = (r, g, v) => {
  const lent = Math.max(1, ...v.ranking.map((x) => x.rt || 0));
  return v.ranking.map((x, i) => ({ p: playerOf(r, x.pid) || { pid: x.pid, on: false }, nom: name(g, x.pid), moi: x.pid === g.me, etat: x.fs ? 'non' : i === 0 && x.rt != null ? 'tete' : '',
    part: x.rt == null ? 0 : 0.12 + 0.88 * (x.rt / lent), val: x.fs ? 'trop tôt' : x.rt == null ? 'pas touché' : `${x.rt} ms`, pts: x.pts > 0 ? `+${x.pts}` : x.pts < 0 ? '−1' : '0' }));
};
const rfxDit = (g, v) => { const a = v.ranking[0]; return !a || a.rt == null ? 'Personne n\'a réussi !' : a.pid === g.me ? 'Tu es le plus rapide !' : `${g.nameOf(a.pid)} dégaine en premier !`; };

export const reflexesOnline = {
  id: 'reflexes', name: 'Réflexes', short: 'Touche dès que ça passe au vert', emoji: '⚡', minPlayers: 2, neuf: true,
  defaults: { rounds: 5 },
  settingsForm: (st, set) => roundsSeg(st, set, [3, 5, 10]),
  init(room, st) { const s = { gid: uid(), st, round: 0 }; reflexRound(s); return s; },
  action(room, s, pid, a) {
    if (a.type !== 'tap' || s.phase !== 'wait' || s.taps[pid] || typeof a.at !== 'number') return false;
    const at = Math.min(a.at, Date.now() + 500);
    s.taps[pid] = at < s.goAt ? { fs: true } : { rt: Math.max(0, Math.round(at - s.goAt)) };
    if (activePids(room).every((p) => s.taps[p])) reflexResult(room, s);
    return true;
  },
  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'wait' && now > s.goAt + 3000) { reflexResult(room, s); return true; }
    if (s.phase === 'result' && now > s.until) { reflexRound(s); return true; }
    return false;
  },
  view(room, s, pid) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, goAt: pid === TV_PID ? 0 : s.goAt, mine: s.taps[pid] || null, faits: Object.keys(s.taps), ranking: s.ranking }; },
  // Écran télé : qui a touché (jamais le feu : il serait en retard sur les téléphones), puis les temps de chacun.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), gens = suspects(), A = arrivee(), corps = h('div', { class: 'vv-corps' });
    const st = tvStage(root, h('div', { class: 'ptt-tv vv-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous)), corps));
    let etape = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { etape = null; return; }
        const fini = v.phase === 'result', key = `${v.gid}:${v.round}:${v.phase}`;
        setText(titre, fini ? rfxDit(g, v) : 'Les yeux sur ton téléphone !');
        setText(sous, fini ? (v.round < v.rounds ? 'La suite arrive…' : 'C\'était la dernière manche') : `Manche ${v.round} sur ${v.rounds} : touche dès que ça passe au vert`);
        remplir(corps, fini ? 'fin' : 'attente', () => (fini ? A.el : gens.el));
        if (fini) A.maj(key, rfxLignes(r, g, v));
        else gens.maj(r.players.filter((p) => p.on).map((p) => ({ p, tampon: v.faits.includes(p.pid) ? 'Touché !' : '', bon: true })));
        if (key !== etape && fini) sfx.end();
        etape = key;
      },
      destroy() { gens.destroy(); A.destroy(); },
    };
  },
  mount(root, g) {
    const F = feu(g, (at) => g.send({ type: 'tap', at })), rangs = rangTetes(), A = arrivee(), corps = h('div', { class: 'vv-corps' });
    const E = ecranPlateau('reflexes', { plateau: corps }), jn = monde(modeDe(null), E.el);
    root.append(jn);
    let etape = null;
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { F.stop(); jn.replaceChildren(...endScreen(r, g)); etape = null; return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        const fini = v.phase === 'result', cle = `${v.gid}:${v.round}`, key = `${cle}:${v.phase}`;
        remplir(corps, fini ? 'fin' : 'feu', () => (fini ? A.el : [F.el, rangs.el]));
        if (fini) {
          F.stop();
          E.dire(rfxDit(g, v), v.round < v.rounds ? 'Manche suivante dans un instant…' : 'C\'était la dernière manche');
          A.maj(key, rfxLignes(r, g, v));
          if (key !== etape) { const moi = v.ranking.find((x) => x.pid === g.me); if (moi && moi.pts > 0) sfx.ok(); else sfx.bad(); }
        } else {
          E.dire(`Manche ${v.round} sur ${v.rounds}`, 'Touche dès que ça passe au vert');
          F.maj({ cle, moi: playerOf(r, g.me) || { pid: g.me }, goAt: v.goAt, mine: v.mine });
          rangs.set(r, v.faits);
        }
        etape = key;
      },
      destroy() { F.destroy(); rangs.destroy(); A.destroy(); },
    };
  },
};
function reflexRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.phase = 'wait'; s.taps = {}; s.ranking = null;
  s.goAt = Date.now() + 2500 + rand(1000, 4000);
}
function reflexResult(room, s) {
  const list = activePids(room).map((pid) => ({ pid, ...(s.taps[pid] || { rt: null }) }));
  list.sort((a, b) => (!!a.fs - !!b.fs) || (((a.rt != null ? a.rt : 1e9)) - ((b.rt != null ? b.rt : 1e9))));
  const pts = [3, 2, 1];
  let k = 0;
  for (const x of list) {
    x.pts = x.fs ? -1 : x.rt == null ? 0 : (pts[k++] || 0);
    if (x.pts) addScore(room, x.pid, x.pts);
    if (x.fs) oups(room, x.pid); // faux départ
  }
  s.ranking = list;
  s.phase = 'result';
  s.until = Date.now() + 4500;
}

// =====================================================================
// COULEURS PIÈGES
// =====================================================================
export const couleursOnline = {
  id: 'couleurs', name: 'Couleurs pièges', short: 'Touche la couleur de l\'encre', emoji: '🌈', minPlayers: 2, neuf: true,
  defaults: { time: 30, level: 'normal', rounds: 3 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Difficulté', seg([{ value: 'normal', label: '🙂 Normal' }, { value: 'piege', label: '😈 Piège' }], st.level, (v) => set({ level: v }))),
      h('label', { class: 'field' }, 'Durée d\'une manche', seg([20, 30, 45].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
      roundsSeg(st, set, [1, 3, 5]));
  },
  init(room, st) { const s = { gid: uid(), st, round: 0 }; colorRound(s); return s; },
  action(room, s, pid, a) {
    if (a.type === 'score' && (s.phase === 'play' || s.phase === 'ready') && Number.isInteger(a.n) && a.n >= 0 && a.n < 500) { s.scores[pid] = a.n; return true; }
    if (a.type === 'next' && pid === room.host && s.phase === 'result') { colorRound(s); return true; }
    return false;
  },
  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'ready' && now >= s.startAt) { s.phase = 'play'; return true; }
    if (s.phase === 'play' && (now >= s.endAt + 2500 || (now >= s.endAt && activePids(room).every((p) => s.scores[p] != null)))) {
      for (const [p, n] of Object.entries(s.scores)) addScore(room, p, n);
      s.phase = 'result';
      return true;
    }
    return false;
  },
  view(room, s) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, startAt: s.startAt, endAt: s.endAt, time: s.st.time, level: s.st.level, faits: Object.keys(s.scores), scores: s.phase === 'result' ? s.scores : null }; },
  // Écran télé : l'exemple et le compte à rebours, le temps qui file, puis les points de la manche.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), temps = barreTemps(g), gens = suspects(), A = arrivee(), corps = h('div', { class: 'vv-corps' }), D = depart(g);
    const st = tvStage(root, h('div', { class: 'ptt-tv vv-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous), temps.el), corps));
    let etape = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { temps.set(0); D.stop(); etape = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`, fini = v.phase === 'result';
        temps.set(v.phase === 'play' ? v.endAt : 0, v.time * 1000);
        setText(titre, fini ? cpgDit(g, cpgRang(r, v)) : v.phase === 'play' ? 'L\'encre, pas le mot !' : 'Touche la couleur de l\'encre');
        setText(sous, fini ? cpgGage(g, cpgRang(r, v)) : `Manche ${v.round} sur ${v.rounds}, sur vos téléphones`);
        remplir(corps, v.phase, () => (fini ? A.el : v.phase === 'play' ? gens.el : D.el));
        if (v.phase === 'ready') D.lancer(v.startAt); else D.stop();
        if (v.phase === 'play') gens.maj(r.players.filter((p) => p.on).map((p) => ({ p, tampon: g.now() >= v.endAt && v.faits.includes(p.pid) ? 'Fini !' : '', bon: true })));
        if (fini) A.maj(key, cpgLignes(r, g, v));
        if (key !== etape) { if (fini) sfx.end(); else if (v.phase === 'play') sfx.go(); }
        etape = key;
      },
      destroy() { temps.stop(); D.stop(); gens.destroy(); A.destroy(); },
    };
  },
  mount(root, g) {
    const temps = barreTemps(g), corps = h('div', { class: 'vv-corps' }), dock = h('div', { class: 'host-dock' }), rangs = rangTetes(), A = arrivee(), D = depart(g);
    const E = ecranPlateau('couleurs', { plateau: corps, bouton: dock }), jn = monde(modeDe(null), temps.el, E.el);
    root.append(jn);
    let etape = null, M = null, iv = null, fait = null; // M : la manche en cours ; fait : ma manche est envoyée
    const clear = () => { clearInterval(iv); D.stop(); if (M) { M.fige(); M = null; } };
    function jouer(v) {
      clear(); fait = null;
      const dire = (n, serie) => E.dire(points(n), serie >= 5 ? '🔥 Points doublés !' : serie ? `${serie} de suite` : 'La couleur de l\'encre, pas le mot');
      M = encre({ piege: v.level === 'piege', surPoint: dire });
      dire(0, 0);
      corps.dataset.k = 'play'; corps.replaceChildren(M.el);
      sfx.go();
      iv = setInterval(() => {
        if (v.endAt > g.now()) return;
        const n = M.score;
        clear(); fait = n;
        sfx.end(); buzz(200);
        attendre();
        g.send({ type: 'score', n });
      }, 100);
    }
    function attendre() {
      E.dire(`${points(fait)} !`, 'On attend les autres…');
      remplir(corps, 'attente', () => [h('div', { class: 'cpg-fin' }, h('b', null, String(fait)), h('span', null, fait > 1 ? 'points' : 'point')), rangs.el]);
    }
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { clear(); temps.set(0); jn.replaceChildren(...endScreen(r, g)); etape = null; return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(temps.el, E.el);
        const key = `${v.gid}:${v.round}:${v.phase}`, neuf = key !== etape, fini = v.phase === 'result';
        etape = key;
        rangs.set(r, v.faits);
        if (!neuf) return;
        temps.set(v.phase === 'play' ? v.endAt : 0, v.time * 1000);
        if (v.phase === 'ready') {
          clear(); fait = null;
          E.dire(`Manche ${v.round} sur ${v.rounds}`, 'Touche la couleur de l\'encre, pas le mot écrit');
          remplir(corps, 'ready', () => D.el);
          D.lancer(v.startAt);
        } else if (v.phase === 'play') jouer(v);
        else {
          clear();
          const rang = cpgRang(r, v);
          E.dire(cpgDit(g, rang), cpgGage(g, rang));
          remplir(corps, 'fin', () => A.el);
          A.maj(key, cpgLignes(r, g, v));
          sfx.end();
        }
        remplir(dock, `${fini}:${g.isHost}:${v.round}`, () => (!fini ? [] : g.isHost ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, v.round < v.rounds ? 'Manche suivante' : 'Classement final') : h('p', { class: 'status-line' }, 'La suite arrive…')));
      },
      destroy() { clear(); temps.stop(); rangs.destroy(); A.destroy(); },
    };
  },
};
const cpgRang = (r, v) => r.players.filter((p) => p.on || v.scores[p.pid] != null).map((p) => ({ p, n: v.scores[p.pid] || 0 })).sort((a, b) => b.n - a.n);
const cpgDit = (g, l) => (!l.length || !l[0].n ? 'Personne n\'a marqué !' : l[1] && l[1].n === l[0].n ? 'Égalité en tête !' : l[0].p.pid === g.me ? 'Tu gagnes la manche !' : `${l[0].p.name} gagne la manche !`);
const cpgGage = (g, l) => { const d = l[l.length - 1]; return !d || l.length < 2 || !l[0].n ? '' : d.p.pid === g.me ? `Tu as le plus petit score : ${sip(1)}` : `${d.p.name} a le plus petit score : ${sip(1)}`; };
const cpgLignes = (r, g, v) => cpgRang(r, v).map((x, i, l) => ({ p: x.p, nom: name(g, x.p.pid), moi: x.p.pid === g.me, etat: i === 0 && x.n ? 'tete' : '', part: x.n / Math.max(1, l[0].n), val: `total ${x.p.score}`, pts: `+${x.n}` }));
/** L'exemple et 3, 2, 1 avant une manche. */
function depart(g) {
  const n = h('b', { class: 'cpg-trois' });
  let iv = null;
  return {
    el: h('div', { class: 'cpg-depart' }, exemple(), n),
    lancer(quand) {
      clearInterval(iv);
      const pas = () => { const k = Math.ceil((quand - g.now()) / 1000), t = k > 0 ? String(Math.min(3, k)) : ''; if (n.textContent !== t) { n.textContent = t; n.classList.remove('bat'); void n.offsetWidth; n.classList.add('bat'); if (t) sfx.beep(); } };
      n.textContent = ''; pas(); iv = setInterval(pas, 100);
    },
    stop() { clearInterval(iv); },
  };
}
function colorRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.phase = 'ready'; s.scores = {};
  s.startAt = Date.now() + 3500;
  s.endAt = s.startAt + s.st.time * 1000;
}

// =====================================================================
// LA SÉQUENCE : tout le monde retient la même suite, en même temps.
// Une erreur = éliminé. Le dernier en lice gagne.
// =====================================================================
export const sequenceOnline = {
  id: 'sequence', name: 'Simon', short: 'Retiens la suite de couleurs, le dernier en lice gagne', emoji: '🔴', minPlayers: 1,
  neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; tout le monde y est montré
  defaults: {},
  settingsForm: () => h('p', { class: 'muted small' }, 'Tout le monde voit la même suite de couleurs et la reproduit sur son téléphone. Elle s\'allonge à chaque manche : une erreur et tu es éliminé. +1 point par manche réussie, +3 pour le dernier en lice.'),
  init(room, st) {
    const s = { gid: uid(), st, seq: [], alive: activePids(room), solo: activePids(room).length < 2, round: 0 };
    seqRound(s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type !== 'answer' || s.phase === 'result' || s.phase === 'end' || !s.alive.includes(pid) || s.ans[pid] || !Array.isArray(a.seq)) return false;
    const ok = a.seq.length === s.seq.length && a.seq.every((x, i) => x === s.seq[i]);
    s.ans[pid] = { ok, n: ok ? s.seq.length : Math.max(0, a.seq.length - 1) };
    if (s.alive.filter((p) => room.players.some((x) => x.pid === p && x.on)).every((p) => s.ans[p])) seqResult(room, s);
    return true;
  },
  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'show' && now >= s.showEnd) { s.phase = 'input'; s.deadline = now + 4000 + s.seq.length * 900; return true; }
    if (s.phase === 'input' && now >= s.deadline) { seqResult(room, s); return true; }
    if (s.phase === 'result' && now >= s.until) { if (s.over) s.phase = 'end'; else seqRound(s); return true; }
    return false;
  },
  onLeave(room, s) {
    if (s.phase === 'input' && s.alive.filter((p) => room.players.some((x) => x.pid === p && x.on)).every((p) => s.ans[p])) seqResult(room, s);
  },
  view(room, s, pid) {
    return { gid: s.gid, round: s.round, phase: s.phase, seq: s.seq, startAt: s.startAt, showEnd: s.showEnd, deadline: s.deadline, temps: 4000 + s.seq.length * 900, alive: s.alive,
      answered: Object.keys(s.ans), mine: s.ans[pid] || null, res: s.phase === 'result' ? s.res : null, over: s.over, solo: s.solo };
  },
  // Écran télé : le disque en grand, la suite s'allume pour tout le monde en même temps ; à côté, tout le monde debout, puis qui a réussi.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const S = simon(), titre = h('h2'), sous = h('p'), qui = suspects(), tm = barreTemps(g);
    const st = tvStage(root, h('div', { class: 'sm-tv' }, S.el, h('div', { class: 'sm-cote' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous), tm.el), qui.el)));
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { S.arret(); tm.set(0); lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`, res = v.res;
        tm.set(v.phase === 'input' ? v.deadline : 0, v.temps);
        qui.maj(r.players.filter((p) => p.on || v.alive.includes(p.pid)).map((p) => {
          const vu = res && p.pid in res, la = v.alive.includes(p.pid);
          return { p, cls: vu ? (res[p.pid] ? 'tour' : 'autre') : !la ? 'autre' : v.phase === 'input' && v.answered.includes(p.pid) ? 'tour' : '', tampon: vu ? (res[p.pid] ? 'Réussi' : 'Raté') : '', bon: vu && res[p.pid] };
        }));
        const ok = res ? Object.values(res).filter(Boolean).length : 0, l = v.alive.length;
        setText(titre, v.phase === 'show' ? 'Regardez bien…' : v.phase === 'input' ? 'À vous de jouer !' : ok ? `${ok} ${ok > 1 ? 'suites réussies' : 'suite réussie'}` : 'Tout le monde a raté !');
        setText(sous, v.phase === 'show' ? `Suite de ${v.seq.length}, ${l} encore en jeu` : v.phase === 'input' ? 'Refaites la suite sur vos téléphones' : v.over ? 'C\'est la fin…' : ok ? 'Une couleur de plus !' : 'Personne ne sort : on recommence');
        if (key === lastKey) return;
        lastKey = key;
        S.arret();
        if (v.phase === 'show') { montrer(S, v, g); return; }
        S.dire(v.seq.length); S.etat('');
        if (v.phase === 'input') sfx.go();
        else { S.suite(v.seq, 400, Math.min(260, 1900 / v.seq.length), 180); for (const p of Object.keys(res)) { const x = qui.perso(p); if (x) { if (res[p]) x.sauter(); else x.triste(); } } }
      },
      destroy() { S.destroy(); tm.stop(); qui.destroy(); },
    };
  },
  mount(root, g) {
    const S = simon((i) => press(i)), T = tablee(), tm = barreTemps(g), E = ecranPlateau('simon', { tablee: T, plateau: [S.el, tm.el] });
    const jn = monde(modeDe(null), E.el);
    root.append(jn);
    let v = null, input = false, pos = 0, entered = [], lastKey = null;
    const amAlive = () => v && v.alive.includes(g.me);
    const couleurs = (n) => `${n} couleur${n > 1 ? 's' : ''}`;

    function press(i) {
      if (!input) return;
      S.allume(i, 220);
      buzz(10);
      entered.push(i);
      // Le texte d'abord : chez l'hôte, l'envoi met l'écran à jour tout de suite (résultat de la manche).
      if (i !== v.seq[pos]) {
        input = false; S.etat('');
        E.dire('Raté !', 'On attend les autres');
        sfx.bad(); buzz([200, 80, 200]);
        S.secoue();
        g.send({ type: 'answer', seq: entered });
        return;
      }
      pos++;
      S.dire(`${pos}/${v.seq.length}`);
      if (pos === v.seq.length) { input = false; S.etat(''); E.dire('Parfait !', 'On attend les autres'); sfx.ok(); g.send({ type: 'answer', seq: entered }); }
    }

    return {
      update(r, view) {
        v = view;
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') {
          S.arret(); tm.set(0);
          jn.replaceChildren(...endScreen(r, g, v.alive.length === 1 && !v.solo ? `${v.alive[0] === g.me ? 'Tu gagnes' : g.nameOf(v.alive[0]) + ' gagne'} !` : 'Fin de la partie !',
            h('p', { class: 'center' }, `Dernière suite : ${couleurs(v.seq.length)}`)));
          lastKey = 'end';
          return;
        }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        const key = `${v.gid}:${v.round}:${v.phase}`, neuf = key !== lastKey, res = v.res, moi = res ? res[g.me] : null;
        lastKey = key;
        tm.set(v.phase === 'input' ? v.deadline : 0, v.temps);
        T.maj(r.players.filter((p) => p.on || v.alive.includes(p.pid)).map((p) => ({ p, nom: name(g, p.pid), points: p.score, sorti: !v.alive.includes(p.pid), fait: v.phase === 'input' && v.answered.includes(p.pid),
          gain: res && res[p.pid] ? '+1' : '', bon: true })));
        if (v.phase === 'show') {
          E.dire(amAlive() ? 'Regarde bien…' : 'Tu regardes la fin', `Suite de ${couleurs(v.seq.length)}`);
          if (neuf) { S.arret(); input = false; pos = 0; entered = []; montrer(S, v, g); }
        } else if (v.phase === 'input') {
          if (neuf) {
            S.arret(); pos = 0; entered = []; input = amAlive() && !v.mine;
            S.dire(input ? `0/${v.seq.length}` : v.seq.length); S.etat(input ? 'pret' : '');
            if (input) { E.dire('À toi !', 'Refais la suite'); sfx.go(); } else if (!amAlive()) E.dire('Les autres jouent', 'Ils refont la suite de mémoire');
          }
          if (v.mine && amAlive()) E.dire(v.mine.ok ? 'Parfait !' : 'Raté !', 'On attend les autres');
        } else {
          E.dire(moi == null ? 'Fin de la manche' : moi ? 'Bien joué !' : amAlive() ? 'Tout le monde a raté' : 'C\'est fini pour toi', v.over ? 'Fin de la partie…' : moi === false && !amAlive() ? `Ta pénalité : ${sip(1)}` : moi === false ? 'On recommence' : 'Une couleur de plus !');
          if (neuf) {
            S.arret(); input = false; S.etat(''); S.dire(v.seq.length);
            // La bonne suite est remontrée à ceux qui ont raté.
            if (moi === false) S.suite(v.seq, 500, Math.min(260, 1900 / v.seq.length), 180);
            if (moi) sfx.ok(); else if (moi === false) sfx.bad();
          }
        }
      },
      destroy() { S.destroy(); tm.stop(); T.destroy(); },
    };
  },
};
/** Compte à rebours 3, 2, 1 puis la suite, calés sur l'horloge de l'hôte. */
function montrer(S, v, g) {
  const dans = v.startAt - g.now(), pas = seqStep(v.seq.length);
  S.etat('attend');
  S.compte(dans, () => S.etat(''));
  S.suite(v.seq, dans + 450, pas);
}
function seqRound(s) {
  s.round++;
  // Tout le monde a raté : nouvelle suite de la même longueur. Sinon, elle s'allonge d'une couleur.
  if (s.retry) s.seq = s.seq.map(() => Math.floor(Math.random() * 4));
  else s.seq.push(Math.floor(Math.random() * 4));
  s.ans = {};
  s.res = null;
  s.phase = 'show';
  s.startAt = Date.now() + 3200;
  s.showEnd = s.startAt + 450 + s.seq.length * seqStep(s.seq.length) + 150;
}
function seqResult(room, s) {
  s.res = {};
  for (const p of s.alive) s.res[p] = !!(s.ans[p] && s.ans[p].ok);
  for (const p of s.alive) if (!s.res[p]) oups(room, p); // suite ratée
  const still = s.alive.filter((p) => s.res[p]);
  still.forEach((p) => addScore(room, p, 1));
  // Tout le monde rate en même temps : personne n'est éliminé, sauf en solo.
  s.retry = !still.length && !s.solo;
  if (!s.retry) s.alive = still;
  if (s.solo) s.over = !still.length;
  else if (s.alive.length <= 1) { s.over = true; if (s.alive.length === 1) addScore(room, s.alive[0], 3); }
  else s.over = false;
  s.phase = 'result';
  s.until = Date.now() + 2600;
}
