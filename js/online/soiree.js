// Jeux d'ambiance en ligne : Wavelength, Dans sa tête, Timeline, Qui suis-je ?, Chifoumi.
import { h, uid, shuffle, seg, pick, rand, toast, setText } from '../ui.js';
import { gameColors } from '../themes.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, nextOn, card, endScreen, actBtn, patchChildren, textForm, drawNew, TV_PID, tvStage, tvWho, cote } from './kit.js';
import { sortList } from '../sortable.js';
import { monde, modeDe, remplir, pluriel, de, liste, barreTemps } from '../partie.js';
import { scene } from '../defi-vue.js';
import { tablee, ecranPlateau } from '../plateau-vue.js';
import { cadran, cursorPoints, friseTele, ORDRE_EDGES, VOLET } from '../cadran-vue.js';
import { mains, choixMains, CHI, beats } from '../mains-vue.js';
import { matches } from '../race-core.js';
import CURSEUR from '../data/curseur.js';
import CLASSEMENT from '../data/classement.js';
import ORDRE, { fmtYear } from '../data/ordre.js';
import FRONT from '../data/front.js';

const name = (g, pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
const roundsSeg = (st, set, vals, label = 'Nombre de manches') => h('label', { class: 'field' }, label, seg(vals.map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));
const top = (pills) => h('div', { class: 'row' }, ...pills.flatMap((p, i) => (i === 1 ? [h('div', { class: 'grow' }), p] : [p])));
const pill = (t) => h('span', { class: 'pill' }, t);

const rail = (room, fn) => room.players.filter((p) => p.on).map((p) => ({ p, ...fn(p) }));
const present = (room, pid, g) => room.players.find((p) => p.pid === pid) || { pid, name: g.nameOf(pid), on: false };

// =====================================================================
// WAVELENGTH
// =====================================================================
export const curseurOnline = {
  id: 'curseur', name: 'Wavelength', short: 'Un indice, tournez l\'aiguille', emoji: '🎚️', minPlayers: 2, neuf: true, sansScore: true,
  defaults: { rounds: 6 },
  settingsForm: (st, set) => roundsSeg(st, set, [4, 6, 10], 'Nombre de tours'),
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, giver: order[0], round: 0 };
    curRound(room, s, true);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'clue' && s.phase === 'clue' && pid === s.giver) { const t = String(a.v || '').trim().slice(0, 60); if (!t) return false; s.clue = t; s.phase = 'guess'; return true; }
    if (a.type === 'guess' && s.phase === 'guess' && pid !== s.giver && Number.isFinite(a.v)) {
      s.guesses[pid] = Math.max(0, Math.min(100, Math.round(a.v)));
      if (activePids(room).filter((p) => p !== s.giver).every((p) => s.guesses[p] != null)) curReveal(room, s);
      return true;
    }
    if (a.type === 'reveal' && s.phase === 'guess' && (pid === room.host || pid === s.giver)) { curReveal(room, s); return true; }
    if (a.type === 'next' && s.phase === 'reveal' && (pid === room.host || pid === s.giver)) { curRound(room, s); return true; }
    return false;
  },
  onLeave(room, s, pid) { if (pid === s.giver && s.phase !== 'reveal') curRound(room, s); },
  view(room, s, pid) {
    const giver = pid === s.giver;
    return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, giver: s.giver, pair: s.pair, clue: s.clue,
      target: giver || s.phase === 'reveal' ? s.target : null, mine: (s.guesses[pid] != null ? s.guesses[pid] : null), nG: Object.keys(s.guesses).length, poses: Object.keys(s.guesses), guesses: s.phase === 'reveal' ? s.guesses : null, pts: s.pts };
  },
  // Écran télé : l'indice et le cadran en grand ; à la fin, le volet s'ouvre et les têtes de tous tombent sur leur réponse.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), T = tablee(), C = cadran(), bulle = h('div', { class: 'wl-indice' });
    const st = tvStage(root, h('div', { class: 'pt-tv', 'data-jeu': 'wavelength' }, h('div', { class: 'wl-tapis' }, bulle, C.el), h('div', { class: 'pt-cote' }, sc.el, T.el)));
    const D = volet(C, T, g, (r, v, ouvert) => {
      const G = g.nameOf(v.giver), fini = v.phase === 'reveal', n = fini ? v.pts[v.giver] : 0;
      remplir(bulle, v.phase === 'clue' ? '' : v.clue, () => (v.phase === 'clue' ? h('p', null, 'Quel indice va tomber sur la cible ?') : h('b', { class: v.clue.length > 26 ? 'long' : '' }, `«\u00a0${v.clue}\u00a0»`)));
      sc.maj({ p: present(r, v.giver, g), cle: `${v.gid}:${v.round}`, titre: v.phase === 'clue' ? `${G} cherche un indice` : ouvert ? `${G} : +${n}` : `L'indice ${de(G)}`,
        sous: v.phase === 'clue' ? `Tour ${v.round} sur ${v.rounds}` : ouvert ? 'La moyenne des autres' : fini ? 'Le volet s\'ouvre…' : `Tournez l'aiguille sur vos téléphones : ${v.nG} sur ${Math.max(v.nG, r.players.filter((p) => p.on).length - 1)}`, etat: ouvert ? (n >= 2 ? 'ok' : n ? '' : 'non') : '' });
    });
    return { update(r, v) { if (st.end(r, v.phase === 'end')) { D.arret(); return; } D.maj(r, v, {}); }, destroy() { D.arret(); sc.destroy(); T.destroy(); C.destroy(); } };
  },
  mount(root, g) {
    const T = tablee(), C = cadran(() => bouton()), dock = h('div', { class: 'host-dock' });
    const champ = h('input', { class: 'input', maxlength: '60', placeholder: 'Un mot, un nom, un truc…', autocomplete: 'off', 'aria-label': 'Ton indice' });
    const forme = h('form', { class: 'chat-form wl-forme', onsubmit: (e) => { e.preventDefault(); const t = champ.value.trim(); if (t) { g.send({ type: 'clue', v: t }); sfx.pop(); } } }, champ, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Envoyer'));
    const pose = h('button', { class: 'btn btn-primary btn-big cur-pose', onclick: () => { g.send({ type: 'guess', v: C.valeur() }); sfx.pop(); buzz(15); } });
    const E = ecranPlateau('wavelength', { tablee: T, plateau: C.el, bouton: dock });
    const jn = monde(modeDe(null), E.el);
    root.append(jn);
    let der = null;
    function bouton() {
      if (!der || der.phase !== 'guess') return;
      const ici = der.mine === C.valeur();
      setText(pose, der.mine == null ? 'Poser mon aiguille' : ici ? 'Aiguille posée' : 'Déplacer mon aiguille');
      pose.disabled = ici;
    }
    const D = volet(C, T, g, (r, v, ouvert) => {
      const me = v.giver === g.me, G = g.nameOf(v.giver), chef = g.isHost, indice = `«\u00a0${v.clue}\u00a0»`;
      if (v.phase === 'clue') E.dire(me ? 'À toi !' : `${G} cherche un indice`, me ? 'Trouve un indice qui tombe sur la cible' : 'Ensuite, tu tourneras l\'aiguille');
      else if (v.phase === 'guess') E.dire(indice, me ? 'Pas un mot ! Les autres tournent leur aiguille' : v.mine != null ? `Tu peux encore la bouger (${v.nG} posée${v.nG > 1 ? 's' : ''})` : `L'indice ${de(G)} : tourne l'aiguille`);
      else if (!ouvert) E.dire(indice, 'Le volet s\'ouvre…');
      else {
        const n = v.pts[g.me];
        if (me) E.dire(n ? `Bon indice : +${n}` : 'Aïe, personne n\'a trouvé', 'Tu gagnes la moyenne des autres');
        else if (n == null) E.dire(indice, 'Voici la cible');
        else E.dire(['Raté !', 'Un peu loin', 'Pas mal !', 'Tout près !', 'En plein dedans !'][n], `${indice}, ${n ? '+' + n : 'pas de point'}`);
      }
      const quoi = v.phase === 'clue' ? (me ? 'clue' : '') : v.phase === 'guess' ? (me ? 'revele' : chef && v.mine != null ? 'pose-chef' : 'pose') : ouvert && (me || chef) ? 'suite' + (v.round < v.rounds) : '';
      remplir(dock, quoi, () => (quoi === 'clue' ? forme : /^pose/.test(quoi) ? [pose, quoi === 'pose-chef' ? h('button', { class: 'btn btn-ghost', onclick: () => g.send({ type: 'reveal' }) }, 'Révéler') : null]
        : quoi === 'revele' ? h('button', { class: 'btn btn-ghost', onclick: () => g.send({ type: 'reveal' }) }, 'Révéler maintenant')
          : quoi ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, v.round < v.rounds ? 'Tour suivant' : 'Classement final') : []));
      dock.hidden = !quoi;
      bouton();
    });
    let tour = null;
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { D.arret(); jn.replaceChildren(...endScreen(r, g)); tour = null; return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        der = v;
        const k = `${v.gid}:${v.round}`;
        if (k !== tour) { tour = k; champ.value = ''; if (v.giver === g.me && v.phase === 'clue') buzz([50, 30, 50]); }
        D.maj(r, v, { reglable: v.phase === 'guess' && v.giver !== g.me, aiguille: v.mine });
      },
      destroy() { D.arret(); T.destroy(); C.destroy(); },
    };
  },
};
/** Un tour de cadran, le même au téléphone et à la télé : la tablée, le volet qui s'ouvre, puis (VOLET ms après) les têtes et les points. */
function volet(C, T, g, dire) {
  let ouvert = null, cle = null, tard = 0, der = null;
  const arret = () => { clearTimeout(tard); tard = 0; ouvert = null; cle = null; };
  function peindre() {
    const [r, v, o] = der, fini = v.phase === 'reveal', la = fini && ouvert === `${v.gid}:${v.round}`;
    T.maj(rail(r, (p) => ({ nom: name(g, p.pid), actif: p.pid === v.giver, fait: v.phase === 'guess' && v.poses.includes(p.pid), points: p.score - (fini && !la ? v.pts[p.pid] || 0 : 0), gain: la && v.pts[p.pid] ? '+' + v.pts[p.pid] : '', bon: true })));
    C.maj({ cle: `${v.gid}:${v.round}`, pair: v.pair, cible: v.target, reglable: !!o.reglable, aiguille: o.aiguille,
      gens: la ? Object.keys(v.guesses).map((pid) => ({ p: present(r, pid, g), nom: name(g, pid), v: v.guesses[pid], pts: v.pts[pid], moi: pid === g.me })) : null });
    dire(r, v, la);
  }
  return {
    arret,
    maj(r, v, o) {
      der = [r, v, o];
      const k = `${v.gid}:${v.round}:${v.phase}`;
      if (k !== cle) {
        cle = k;
        clearTimeout(tard);
        if (v.phase === 'guess') sfx.go();
        if (v.phase === 'reveal') {
          sfx.swoosh();
          tard = setTimeout(() => {
            ouvert = `${v.gid}:${v.round}`; peindre();
            const n = v.pts[g.me];
            if (n === 0) sfx.bad(); else sfx.end();
            for (const [pid, x] of Object.entries(v.guesses)) if (v.pts[pid] === 4 || (x === v.target)) setTimeout(() => C.saute(pid), 500);
          }, VOLET);
        }
      }
      peindre();
    },
  };
}
function curRound(room, s, first = false) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  if (!first) s.giver = nextOn(room, s.order, s.giver);
  s.pair = drawNew(s, 'on:curseur', CURSEUR);
  s.target = Math.round(rand(6, 94));
  s.clue = ''; s.guesses = {}; s.pts = null; s.phase = 'clue';
}
function curReveal(room, s) {
  const pts = {};
  for (const [p, x] of Object.entries(s.guesses)) { pts[p] = cursorPoints(Math.abs(x - s.target)); addScore(room, p, pts[p]); }
  const vals = Object.values(pts);
  pts[s.giver] = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  addScore(room, s.giver, pts[s.giver]);
  s.pts = pts; s.phase = 'reveal';
}

// =====================================================================
// DANS SA TÊTE
// =====================================================================
export const danssateteOnline = {
  id: 'danssatete', name: 'Dans sa tête', short: 'Devine le classement d\'un joueur', emoji: '🧠', minPlayers: 3,
  defaults: { rounds: 6 },
  settingsForm: (st, set) => roundsSeg(st, set, [4, 6, 10], 'Nombre de tours'),
  init(room, st) {
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, order, judge: order[0], round: 0 };
    dstRound(room, s, true);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'rank' && s.phase === 'rank' && Array.isArray(a.o) && a.o.length === 5 && new Set(a.o).size === 5 && a.o.every((x) => Number.isInteger(x) && x >= 0 && x < 5)) {
      s.ranks[pid] = a.o;
      if (s.ranks[s.judge] && activePids(room).every((p) => s.ranks[p])) dstReveal(room, s);
      return true;
    }
    if (a.type === 'reveal' && s.phase === 'rank' && pid === room.host && s.ranks[s.judge]) { dstReveal(room, s); return true; }
    if (a.type === 'next' && s.phase === 'reveal' && (pid === room.host || pid === s.judge)) { dstRound(room, s); return true; }
    return false;
  },
  onLeave(room, s, pid) { if (pid === s.judge && s.phase === 'rank') dstRound(room, s); },
  view(room, s, pid) {
    return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, judge: s.judge, theme: s.theme, items: s.items, mine: s.ranks[pid] || null,
      done: Object.keys(s.ranks), judgeRank: s.phase === 'reveal' ? s.ranks[s.judge] : null, ranks: s.phase === 'reveal' ? s.ranks : null, pts: s.pts };
  },
  // Écran télé : le thème et les 5 cartes, qui a déjà classé, puis le classement du joueur et qui l'a deviné.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const colors = gameColors('danssatete', ['#c94b4b', '#4b134f']);
    const bar = h('div', { class: 'tv-bar' });
    const cardSlot = h('div');
    const slot = h('div', { class: 'tv-sort' });
    const who = tvWho();
    const res = h('div', { class: 'tv-results' });
    const st = tvStage(root, bar, cardSlot, slot, who.el, res);
    let lastKey = null, list = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`;
        const J = g.nameOf(v.judge);
        bar.replaceChildren(h('span', { class: 'pill' }, `🧠 Tour ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), h('span', { class: 'pill' }, v.phase === 'rank' ? `✅ ${v.done.length}/${r.players.filter((p) => p.on).length} ont classé` : '📊 Révélation'));
        who.el.classList.toggle('hidden', v.phase !== 'rank');
        if (v.phase === 'rank') who.set(r, v.done);
        if (key === lastKey) return;
        cardSlot.replaceChildren(h('div', { class: 'tv-card', style: { '--g1': colors[0], '--g2': colors[1] } }, h('div', { class: 'kicker' }, `Comment ${J} a-t-il classé…`), h('div', { class: 'q' }, v.theme)));
        if (list) list.destroy();
        if (v.phase === 'rank') {
          list = null;
          slot.replaceChildren(h('div', { class: 'tv-items' }, v.items.map((t) => h('span', null, t))));
          res.replaceChildren(h('p', { class: 'tv-status' }, `📱 ${J} classe selon ses goûts, les autres devinent son classement`));
          sfx.go();
        } else {
          const ref = v.judgeRank;
          const finders = v.items.map((_, i) => Object.entries(v.ranks).filter(([p, o]) => p !== v.judge && o[ref.indexOf(i)] === i).map(([p]) => '✅ ' + g.nameOf(p)).join(', '));
          list = sortList(v.items, { order: ref, locked: true, labels: finders, top: '⬆️ N°1', bottom: '⬇️ N°5' });
          slot.replaceChildren(list.el);
          res.replaceChildren(...Object.entries(v.pts).sort((a, b) => b[1] - a[1]).map(([p, n]) => h('span', { class: 'tv-res' + (n >= 3 ? ' ok' : '') }, `${g.nameOf(p)}${p === v.judge ? ' 🎯' : ''} +${n}`)));
          sfx.end();
        }
        lastKey = key;
      },
      destroy() { if (list) list.destroy(); },
    };
  },
  mount(root, g) {
    const colors = gameColors('danssatete', ['#c94b4b', '#4b134f']);
    // La liste reste la même d'une mise à jour à l'autre (sinon un glissement en cours serait interrompu
    // dès qu'un autre joueur valide) : on ne remplace que l'en-tête et le bas de l'écran.
    const head = h('div', { class: 'col' }), slot = h('div', { class: 'col' }), foot = h('div', { class: 'col' });
    const deux = cote([head, slot], [foot]); // écran large : la liste à gauche, résultats et boutons à droite
    const main = h('div', { class: 'col' }, deux.el);
    root.append(main);
    let lastKey = null, list = null, listKey = null, shownKey = null;
    return {
      update(r, v) {
        if (v.phase === 'end') { main.replaceChildren(...endScreen(r, g)); lastKey = 'end'; list = null; listKey = null; return; }
        if (deux.el.parentNode !== main) main.replaceChildren(deux.el);
        const key = `${v.gid}:${v.round}:${v.phase}`, qk = `${v.gid}:${v.round}`;
        if (key !== lastKey) { if (v.phase === 'reveal') sfx.end(); else sfx.go(); }
        lastKey = key;
        const me = v.judge === g.me;
        head.replaceChildren(top([pill(`🧠 ${v.round}/${v.rounds}`), pill(`🎯 ${name(g, v.judge)}`)]),
          card(colors, me ? 'Classe selon TES goûts' : `Comment ${g.nameOf(v.judge)} a-t-il classé…`, v.theme));
        if (v.phase === 'rank') {
          if (listKey !== qk) {
            list = sortList(v.items, { top: '⬆️ N°1', bottom: '⬇️ N°5', order: v.mine || null });
            listKey = qk;
            slot.replaceChildren(list.el);
          }
          if (v.mine) list.lock();
          foot.replaceChildren(
            v.mine ? h('p', { class: 'status-line' }, `✅ Envoyé · ${v.done.length}/${r.players.filter((p) => p.on).length} ont classé`)
              : h('p', { class: 'muted small center' }, 'Fais glisser les cartes pour les classer, du n°1 (en haut) au n°5.'),
            v.mine ? null : h('button', { class: 'btn btn-primary btn-big btn-block', onclick: (e) => { e.currentTarget.disabled = true; list.lock(); g.send({ type: 'rank', o: list.order() }); sfx.pop(); } }, 'Valider mon classement'),
            g.isHost && v.done.includes(v.judge) ? actBtn(g, '👀 Révéler sans attendre', 'reveal') : null);
          return;
        }
        // Révélation : chaque carte glisse à la place choisie par le joueur désigné.
        const ref = v.judgeRank;
        const finders = v.items.map((_, i) => Object.entries(v.ranks).filter(([p, o]) => p !== v.judge && o[ref.indexOf(i)] === i).map(([p]) => name(g, p)).join(', '));
        if (shownKey !== qk) {
          shownKey = qk;
          if (list && listKey === qk && v.mine && !me) {
            list.check(ref);
            const l = list;
            setTimeout(() => { if (l === list) { l.settle(ref, finders); sfx.swoosh(); } }, 750);
          } else {
            list = sortList(v.items, { order: ref, locked: true, labels: finders });
            listKey = qk;
            slot.replaceChildren(list.el);
          }
        }
        foot.replaceChildren(h('p', { class: 'center' }, h('b', null, me ? 'Ton classement est révélé !' : `Le classement de ${g.nameOf(v.judge)} :`)),
          h('div', { class: 'scoreboard' }, Object.entries(v.pts).sort((a, b) => b[1] - a[1]).map(([p, n]) => h('div', { class: 'score-row' }, h('span', { class: 'n' }, name(g, p)), h('span', { class: 's' }, `+${n}`)))),
          me || g.isHost ? actBtn(g, 'Tour suivant →', 'next', 'btn-primary btn-big') : null);
      },
      destroy() { if (list) list.destroy(); },
    };
  },
};
function dstRound(room, s, first = false) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  if (!first) s.judge = nextOn(room, s.order, s.judge);
  const [theme, items] = drawNew(s, 'on:classement', CLASSEMENT);
  s.theme = theme; s.items = shuffle(items.slice());
  s.ranks = {}; s.pts = null; s.phase = 'rank';
}
function dstReveal(room, s) {
  const ref = s.ranks[s.judge];
  const pts = {};
  let good = 0;
  for (const [p, o] of Object.entries(s.ranks)) {
    if (p === s.judge) continue;
    pts[p] = o.filter((x, k) => ref[k] === x).length;
    if (pts[p] >= 3) good++;
    addScore(room, p, pts[p]);
  }
  pts[s.judge] = good;
  addScore(room, s.judge, good);
  s.pts = pts; s.phase = 'reveal';
}

// =====================================================================
// DANS L'ORDRE !
// =====================================================================
export function ordreQuestion() {
  for (let k = 0; k < 50; k++) {
    const pickd = shuffle(ORDRE.slice()).slice(0, 4);
    const ys = pickd.map((e) => e[1]).sort((a, b) => a - b);
    if (ys.every((y, i) => i === 0 || y - ys[i - 1] >= 2)) return pickd;
  }
  return shuffle(ORDRE.slice()).slice(0, 4);
}
export const ordreOnline = {
  id: 'ordre', name: 'Timeline', short: 'Remets les événements dans l\'ordre', emoji: '📅', minPlayers: 2, neuf: true, sansScore: true,
  defaults: { rounds: 8, time: 30 },
  settingsForm(st, set) {
    return h('div', { class: 'col' }, roundsSeg(st, set, [5, 8, 12], 'Nombre de questions'),
      h('label', { class: 'field' }, 'Temps', seg([20, 30, 45].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))));
  },
  init(room, st) { const s = { gid: uid(), st, round: 0 }; ordRound(s); return s; },
  action(room, s, pid, a) {
    if (a.type === 'order' && s.phase === 'q' && !s.answers[pid] && Array.isArray(a.o) && a.o.length === 4 && new Set(a.o).size === 4) {
      const ok = a.o.filter((x, k) => s.sol[k] === x).length;
      const perfect = ok === 4;
      const first = perfect && !Object.values(s.answers).some((x) => x.ok === 4);
      s.answers[pid] = { o: a.o, ok, pts: ok + (perfect ? 2 : 0) + (first ? 1 : 0), first };
      if (activePids(room).every((p) => s.answers[p])) ordReveal(room, s);
      return true;
    }
    if (a.type === 'next' && pid === room.host) { if (s.phase === 'q') ordReveal(room, s); else ordRound(s); return true; }
    return false;
  },
  tick(room, s) { if (s.phase === 'q' && Date.now() >= s.deadline) { ordReveal(room, s); return true; } return false; },
  view(room, s, pid) {
    return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, items: s.items.map((e) => e[0]), deadline: s.deadline, time: s.st.time, mine: s.answers[pid] || null, faits: Object.keys(s.answers),
      sol: s.phase === 'reveal' ? s.sol : null, years: s.phase === 'reveal' ? s.items.map((e) => fmtYear(e[1])) : null, answers: s.phase === 'reveal' ? s.answers : null };
  },
  // Écran télé : les 4 événements suspendus à la frise ; ils glissent à leur place, les dates tombent.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), F = friseTele(), T = tablee(), tm = barreTemps(g);
    const st = tvStage(root, h('div', { class: 'fr-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous), tm.el), F.el, T.el));
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { tm.set(0); lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`, q = v.phase === 'q';
        tm.set(q ? v.deadline : 0, v.time * 1000);
        setText(titre, q ? 'Du plus ancien au plus récent !' : 'La bonne réponse');
        setText(sous, q ? `Question ${v.round} sur ${v.rounds} : classez-les sur vos téléphones` : sansFaute(v, g));
        F.maj({ cle: `${v.gid}:${v.round}`, items: v.items, ordre: q ? v.items.map((_, i) => i) : v.sol, dates: v.years });
        T.maj(rail(r, (p) => ordRang(v, p, g)));
        if (key !== lastKey) { if (q) sfx.go(); else { sfx.swoosh(); sfx.end(); } }
        lastKey = key;
      },
      destroy() { tm.stop(); T.destroy(); },
    };
  },
  mount(root, g) {
    const tm = barreTemps(g), T = tablee(), slot = h('div', { class: 'fr' });
    const valider = h('button', { class: 'btn btn-primary btn-big', onclick: () => send() }, 'Valider');
    const suite = h('button', { class: 'btn', onclick: () => g.send({ type: 'next' }) });
    const dock = h('div', { class: 'host-dock' }, valider, suite);
    const E = ecranPlateau('timeline', { tablee: T, plateau: [tm.el, slot], bouton: dock });
    const jn = monde(modeDe(null), E.el);
    root.append(jn);
    // La liste n'est jamais recréée pendant une question (le doigt « tenu » serait perdu).
    let lastKey = null, list = null, listKey = null, shownKey = null, auto = null, range = 0, sent = null;
    const send = () => { if (!list || sent === listKey) return; sent = listKey; valider.disabled = true; list.lock(); g.send({ type: 'order', o: list.order() }); sfx.pop(); };
    const neuve = (l, k) => { if (list) list.destroy(); list = l; listKey = k; slot.replaceChildren(l.el); };
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        clearTimeout(auto);
        if (v.phase === 'end') { tm.set(0); jn.replaceChildren(...endScreen(r, g)); lastKey = 'end'; listKey = null; return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        const key = `${v.gid}:${v.round}:${v.phase}`, qk = `${v.gid}:${v.round}`, q = v.phase === 'q', ok = v.mine ? v.mine.ok : 0;
        if (key !== lastKey) { if (q) sfx.go(); else if (ok === 4) sfx.ok(); else sfx.end(); }
        lastKey = key;
        tm.set(q ? v.deadline : 0, v.time * 1000);
        T.maj(rail(r, (p) => ordRang(v, p, g)));
        valider.hidden = !q || !!v.mine;
        suite.hidden = !g.isHost || (q && !v.mine);
        suite.className = q ? 'btn btn-ghost' : 'btn btn-primary btn-big';
        setText(suite, q ? 'Révéler maintenant' : v.round < v.rounds ? 'Question suivante' : 'Classement final');
        dock.hidden = valider.hidden && suite.hidden;
        if (q) {
          E.dire(v.mine ? 'C\'est envoyé !' : 'Remets-les dans l\'ordre', v.mine ? 'On attend les autres' : `Question ${v.round} sur ${v.rounds} : glisse les cartes`);
          if (listKey !== qk) { neuve(sortList(v.items, { ...ORDRE_EDGES, order: v.mine ? v.mine.o : null }), qk); valider.disabled = false; }
          if (v.mine) list.lock();
          // Temps presque écoulé : on envoie l'ordre actuel plutôt que de tout perdre.
          else auto = setTimeout(send, Math.max(0, v.deadline - g.now() - 700));
          return;
        }
        E.dire(!v.mine ? 'Voici la réponse' : ok === 4 ? 'Sans faute !' : ok ? `${ok} sur 4 à leur place` : 'Tout est mélangé !', sansFaute(v, g));
        if (shownKey === qk) return;
        shownKey = qk;
        if (list && listKey === qk && v.mine) {
          list.check(v.sol);
          const l = list;
          range = setTimeout(() => { if (l === list) { l.settle(v.sol, v.years); if (ok < 4) sfx.swoosh(); } }, ok === 4 ? 250 : 750);
        } else neuve(sortList(v.items, { ...ORDRE_EDGES, order: v.sol, locked: true, labels: v.years }), qk);
      },
      destroy() { tm.stop(); clearTimeout(auto); clearTimeout(range); T.destroy(); if (list) list.destroy(); },
    };
  },
};
/** Les points ne montent qu'à la révélation : avant, ils diraient déjà qui a tout juste. */
function ordReveal(room, s) { s.phase = 'reveal'; for (const p of Object.keys(s.answers)) addScore(room, p, s.answers[p].pts); }
const ordRang = (v, p, g) => { const a = v.answers && v.answers[p.pid]; return { nom: name(g, p.pid), points: p.score, fait: v.phase === 'q' && v.faits.includes(p.pid), gain: a && a.pts ? '+' + a.pts : '', bon: !!a && a.ok === 4 }; };
/** Qui a tout trouvé, et le plus rapide d'entre eux. */
function sansFaute(v, g) {
  const bons = Object.keys(v.answers).filter((p) => v.answers[p].ok === 4), vite = bons.find((p) => v.answers[p].first);
  if (!bons.length) return 'Personne n\'a fait un sans-faute';
  if (bons.length === 1) return bons[0] === g.me ? 'Un seul sans-faute : le tien' : `Un seul sans-faute : ${g.nameOf(bons[0])}`;
  return `${bons.length} sans-faute, le plus rapide : ${vite === g.me ? 'toi' : g.nameOf(vite || bons[0])}`;
}
function ordRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.items = ordreQuestion();
  s.sol = s.items.map((e, i) => [e[1], i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  s.answers = {}; s.phase = 'q'; s.deadline = Date.now() + s.st.time * 1000;
}

// =====================================================================
// QUI SUIS-JE ?
// =====================================================================
const QSJ_CATS = ['celebrites', 'personnages', 'animaux', 'metiers', 'objets', 'films'];
export const quisuisjeOnline = {
  id: 'quisuisje', name: 'Qui suis-je ?', short: 'Tout le monde voit ton identité… sauf toi', emoji: '🎭', minPlayers: 3,
  defaults: { cat: 'celebrites' },
  settingsForm(st, set) {
    return h('label', { class: 'field' }, 'Thème', seg(FRONT.filter((c) => QSJ_CATS.includes(c.id)).map((c) => ({ value: c.id, label: c.emoji })), st.cat, (v) => set({ cat: v })));
  },
  init(room, st) {
    const cat = FRONT.find((c) => c.id === st.cat) || FRONT.find((c) => c.id === 'celebrites');
    const order = shuffle(activePids(room));
    const s = { gid: uid(), st, cat: cat.name, order, asker: order[0], found: {}, rank: 0, wrong: {}, phase: 'play',
      // Mode sans parler : q = question en cours (tapée par celui qui interroge), hist = ses questions passées.
      q: null, qn: 0, hist: {} };
    // Identités tirées sans répétition d'une partie à l'autre, et toutes différentes dans la partie.
    const words = new Set();
    for (let k = 0; words.size < order.length && k < 200; k++) words.add(drawNew(s, 'on:quisuisje:' + cat.id, cat.words));
    const list = [...words];
    s.who = Object.fromEntries(order.map((p, i) => [p, list[i % list.length]]));
    return s;
  },
  action(room, s, pid, a) {
    if (s.phase !== 'play' || !s.who[pid]) return false;
    if (s.st.silent && a.type === 'ask' && pid === s.asker && !s.q && !s.found[pid]) {
      const t = String(a.v || '').trim().replace(/\s+/g, ' ').slice(0, 100);
      if (!t) return false;
      s.qn++;
      s.q = { n: s.qn, pid, t, ans: {} };
      return true;
    }
    if (s.st.silent && a.type === 'answer' && s.q && pid !== s.q.pid && ['oui', 'non', 'nsp'].includes(a.v)) {
      s.q.ans[pid] = a.v;
      qsjCloseQ(room, s);
      return true;
    }
    if (s.st.silent && a.type === 'closeq' && s.q && (pid === room.host || pid === s.q.pid)) { qsjCloseQ(room, s, true); return true; }
    if (a.type === 'guess' && !s.found[pid]) {
      const t = String(a.v || '').trim().slice(0, 60);
      if (!t) return false;
      if (matches(t, [s.who[pid]])) {
        s.rank++;
        s.found[pid] = { rank: s.rank };
        addScore(room, pid, Math.max(1, 4 - s.rank));
        if (s.q && s.q.pid === pid) s.q = null;
        if (s.asker === pid) s.asker = nextAsker(room, s);
      } else s.wrong[pid] = t;
      qsjEnd(room, s);
      return true;
    }
    if (a.type === 'giveup' && !s.found[pid]) { s.found[pid] = { gaveUp: true }; if (s.q && s.q.pid === pid) s.q = null; if (s.asker === pid) s.asker = nextAsker(room, s); qsjEnd(room, s); return true; }
    if (a.type === 'next' && (pid === s.asker || pid === room.host)) { s.q = null; s.asker = nextAsker(room, s); return true; }
    return false;
  },
  onLeave(room, s, pid) {
    if (s.q && s.q.pid === pid) s.q = null;
    if (pid === s.asker) s.asker = nextAsker(room, s);
    if (s.q) qsjCloseQ(room, s);
  },
  view(room, s, pid) {
    const mineKnown = s.found[pid] || s.phase === 'end';
    return { gid: s.gid, phase: s.phase, cat: s.cat, asker: s.asker, found: s.found, wrong: s.wrong[pid] || null,
      ids: Object.fromEntries(s.order.map((p) => [p, p === pid && !mineKnown ? null : s.who[p]])),
      silent: !!s.st.silent, q: s.q ? { n: s.q.n, pid: s.q.pid, t: s.q.t, mine: s.q.ans[pid] || null, nAns: Object.keys(s.q.ans).length, nNeed: qsjVoters(room, s).length, ans: s.q.ans } : null,
      hist: (s.hist[pid] || []).slice(-8), last: s.last || null };
  },
  mount(root, g) {
    const main = h('div', { class: 'col' });
    root.append(main);
    let lastKey = null, lastQ = null; // lastQ : dernière question close déjà vue
    // Champs gardés d'un affichage à l'autre (le texte tapé et le clavier restent).
    const guessTf = textForm({ placeholder: 'Je pense être…', max: 60, button: 'Deviner', onSubmit: (t) => { g.send({ type: 'guess', v: t }); } });
    guessTf.form.classList.add('qsj-guess');
    const askTf = textForm({ placeholder: 'Ta question (oui ou non) : « Suis-je une femme ? »', max: 100, button: 'Poser', onSubmit: (t) => { g.send({ type: 'ask', v: t }); sfx.pop(); } });
    askTf.form.classList.add('qsj-ask');
    const deux = cote();
    return {
      update(r, v) {
        const me = v.asker === g.me;
        const myFound = v.found[g.me];
        const base = `${v.gid}:${v.phase}:${Object.keys(v.found).length}:${v.asker}`;
        const parts = [];
        if (v.phase === 'end') parts.push(...endScreen(r, g, 'Tout le monde s\'est trouvé !'));
        else if (v.silent) {
          parts.push(top([pill(`🎭 ${v.cat}`), pill(me ? '✍️ À toi de poser une question !' : `✍️ ${g.nameOf(v.asker)} pose une question`)]));
          // Ma question vient d'être close : on dit si je continue.
          if (v.last && lastQ !== null && v.last.n !== lastQ && v.last.pid === g.me) toast(v.last.verdict === 'oui' ? '✅ Plutôt oui : tu continues !' : v.last.verdict === 'non' ? '❌ Plutôt non : au suivant !' : '🤷 Personne ne sait : au suivant !');
          lastQ = v.last ? v.last.n : 0;
          if (v.q) {
            const mineQ = v.q.pid === g.me;
            const c = { oui: 0, non: 0, nsp: 0 };
            Object.values(v.q.ans).forEach((x) => { c[x]++; });
            parts.push(h('div', { class: 'panel col center' },
              h('p', { class: 'muted small' }, mineQ ? 'Ta question' : `${g.nameOf(v.q.pid)} demande :`),
              h('h3', null, `« ${v.q.t} »`),
              mineQ
                ? h('p', { class: 'small' }, `✅ ${c.oui} oui · ❌ ${c.non} non · 🤷 ${c.nsp} · ${v.q.nAns}/${v.q.nNeed} réponses`)
                : h('div', { class: 'answer-btns qsj-yn', style: { width: '100%' } },
                  [['oui', '✅ Oui', 'btn-ok'], ['non', '❌ Non', 'btn-bad'], ['nsp', '🤷 Je ne sais pas', 'btn-soft']].map(([val, label, cls]) => h('button', {
                    class: 'btn ' + (v.q.mine === val ? cls : 'btn-soft'), onclick: () => { g.send({ type: 'answer', v: val }); sfx.pop(); buzz(15); },
                  }, label))),
              !mineQ ? h('p', { class: 'muted tiny' }, `${v.q.nAns}/${v.q.nNeed} réponses`) : null,
              (mineQ || g.isHost) && v.q.nAns ? h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'closeq' }) }, 'Clore la question') : null));
          } else if (me && !myFound) {
            parts.push(h('p', { class: 'muted small center' }, 'Tant qu\'on te répond surtout « oui », tu continues. Sinon, c\'est au suivant.'), askTf.form);
          }
        } else {
          parts.push(top([pill(`🎭 ${v.cat}`), pill(me ? '🗣️ À toi de poser une question !' : `🗣️ ${g.nameOf(v.asker)} pose une question`)]),
            h('p', { class: 'muted small center' }, 'Pose des questions fermées à voix haute (« Suis-je une femme ? »), les autres répondent oui ou non. Puis passe au suivant.'));
        }
        const cut = parts.length; // grand écran couché : la question à gauche, les cartes des joueurs et la saisie à droite
        parts.push(h('div', { class: 'qsj-grid' }, Object.entries(v.ids).map(([p, w]) => h('div', { class: 'qsj-card' + (p === g.me ? ' me' : '') + (v.found[p] ? ' found' : '') },
          h('div', { class: 'nm' }, (p === g.me ? 'Toi' : g.nameOf(p)) + (v.found[p] ? (v.found[p].gaveUp ? ' 🏳️' : ` ✅ ${v.found[p].rank === 1 ? '1er' : v.found[p].rank + 'e'}`) : '')),
          h('div', { class: 'w' }, w || '❓❓❓')))));
        if (v.phase === 'play') {
          if (v.silent && v.hist.length) {
            parts.push(h('div', { class: 'panel col' }, h('h3', null, '📝 Ce que tu sais'),
              h('div', { class: 'col', style: { gap: '4px' } }, v.hist.map((x) => h('div', { class: 'small' }, `${x.verdict === 'oui' ? '✅' : x.verdict === 'non' ? '❌' : '🤷'} ${x.t} `, h('span', { class: 'muted tiny' }, `(${x.oui} oui, ${x.non} non)`))))));
          }
          if (!myFound) {
            parts.push(guessTf.form,
              v.wrong ? h('p', { class: 'small center', style: { color: 'var(--warn)' } }, `❌ « ${v.wrong} » : non !`) : null);
          }
          parts.push(h('div', { class: 'row' },
            me || g.isHost ? h('button', { class: 'btn btn-soft grow', onclick: () => g.send({ type: 'next' }) }, 'Au suivant →') : null,
            !myFound ? h('button', { class: 'btn btn-ghost grow', onclick: () => g.send({ type: 'giveup' }) }, '🏳️ J\'abandonne') : null));
        }
        const key = base;
        if (key !== lastKey) { if (myFound && !(lastKey || '').includes(`found-${g.me}`)) { if (!myFound.gaveUp) { sfx.fanfare(); buzz([40, 30, 120]); } } else if (me) { sfx.go(); buzz(30); } }
        lastKey = key + (myFound ? `found-${g.me}` : '');
        patchChildren(main, [deux.el]);
        deux.patch(parts.slice(0, cut), parts.slice(cut));
      },
      destroy() {},
    };
  },
};
/** Mode sans parler : ceux qui doivent répondre à la question en cours (tous les autres joueurs connectés). */
function qsjVoters(room, s) { return s.q ? s.order.filter((p) => p !== s.q.pid && room.players.some((x) => x.pid === p && x.on)) : []; }
/** Toutes les réponses sont là (ou on force) : la question est rangée dans l'historique ; « non » majoritaire = au suivant. */
function qsjCloseQ(room, s, force = false) {
  const q = s.q;
  if (!q) return;
  if (!force && !qsjVoters(room, s).every((p) => q.ans[p])) return;
  const c = { oui: 0, non: 0, nsp: 0 };
  Object.values(q.ans).forEach((x) => { c[x]++; });
  const verdict = c.oui > c.non ? 'oui' : c.non > c.oui ? 'non' : 'nsp';
  ((s.hist[q.pid] || (s.hist[q.pid] = []))).push({ n: q.n, t: q.t, oui: c.oui, non: c.non, verdict });
  s.last = { n: q.n, pid: q.pid, verdict };
  s.q = null;
  if (verdict !== 'oui' && s.asker === q.pid) s.asker = nextAsker(room, s);
}
function nextAsker(room, s) {
  const cand = s.order.filter((p) => !s.found[p] && room.players.some((x) => x.pid === p && x.on));
  if (!cand.length) return s.asker;
  const i = s.order.indexOf(s.asker);
  for (let k = 1; k <= s.order.length; k++) { const p = s.order[(i + k) % s.order.length]; if (cand.includes(p)) return p; }
  return cand[0];
}
function qsjEnd(room, s) { if (s.order.filter((p) => room.players.some((x) => x.pid === p && x.on)).every((p) => s.found[p])) s.phase = 'end'; }

// =====================================================================
// CHIFOUMI (pierre, feuille, ciseaux) : chacun contre tous
// =====================================================================
export const chifoumiOnline = {
  id: 'chifoumi', name: 'Chifoumi', short: 'Pierre, feuille, ciseaux : chacun contre tous', emoji: '✂️', minPlayers: 2, neuf: true, sansScore: true,
  defaults: { rounds: 7 },
  settingsForm: (st, set) => roundsSeg(st, set, [5, 7, 10]),
  init(room, st) { const s = { gid: uid(), st, round: 0 }; chiRound(s); return s; },
  action(room, s, pid, a) {
    if (a.type === 'pick' && s.phase === 'pick' && CHI.some((c) => c.id === a.c)) {
      s.picks[pid] = a.c;
      if (activePids(room).every((p) => s.picks[p])) chiReveal(room, s);
      return true;
    }
    return false;
  },
  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'pick' && now >= s.deadline) { chiReveal(room, s); return true; }
    if (s.phase === 'reveal' && now >= s.until) { chiRound(s); return true; }
    return false;
  },
  view(room, s, pid) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, deadline: s.deadline, mine: s.picks[pid] || null, prets: Object.keys(s.picks), picks: s.phase === 'reveal' ? s.picks : null, gains: s.gains }; },
  // Écran télé : tous les poings battent ensemble « Chi… Fou… Mi ! », puis chacun montre sa main et ses points.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), M = mains(), tm = barreTemps(g);
    const st = tvStage(root, h('div', { class: 'ch-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous), tm.el), M.el));
    const D = manche(M, g, (r, v, fini, mot) => {
      if (mot) { setText(titre, mot); setText(sous, ''); return; }
      const best = fini ? Math.max(0, ...Object.values(v.gains)) : 0, qui = fini && best ? r.players.filter((p) => v.gains[p.pid] === best).map((p) => p.name) : [];
      setText(titre, !fini ? 'Pierre, feuille ou ciseaux ?' : !best ? 'Égalité partout !' : qui.length > 4 ? `+${best} pour ${qui.length} joueurs` : `+${best} pour ${liste(qui)}`);
      setText(sous, fini ? 'Un point par joueur battu' : `Manche ${v.round} sur ${v.rounds} : choisissez en secret sur vos téléphones`);
    });
    return { update(r, v) { if (st.end(r, v.phase === 'end')) { tm.set(0); D.arret(); return; } tm.set(v.phase === 'pick' ? v.deadline : 0, CHI_MS); D.maj(r, v); }, destroy() { D.arret(); tm.stop(); M.destroy(); } };
  },
  mount(root, g) {
    const M = mains(), tm = barreTemps(g), slot = h('div', { class: 'ch-bas' });
    let choix = null;
    const E = ecranPlateau('chifoumi', { tablee: { el: tm.el }, plateau: [M.el, slot] }), jn = monde(modeDe(null), E.el);
    root.append(jn);
    const D = manche(M, g, (r, v, fini, mot) => {
      if (mot) { E.dire(mot, ''); return; }
      if (!fini) { E.dire(v.mine ? 'C\'est choisi !' : 'Choisis en secret', v.mine ? 'Tu peux encore changer' : `Manche ${v.round} sur ${v.rounds} : 1 point par joueur battu`); return; }
      const moi = v.picks[g.me], autres = r.players.filter((p) => p.pid !== g.me && v.picks[p.pid]);
      const bat = autres.filter((p) => beats(moi, v.picks[p.pid])).map((p) => p.name), mal = autres.filter((p) => beats(v.picks[p.pid], moi)).map((p) => p.name);
      const noms = (l) => (l.length > 3 ? `${l.length} joueurs` : liste(l));
      E.dire(bat.length ? `Tu bats ${noms(bat)} !` : mal.length ? 'Perdu !' : 'Égalité !', !moi ? 'Tu joues à la prochaine manche' : bat.length ? `+${pluriel(bat.length, 'point')}` + (mal.length ? `, mais ${noms(mal)} te ${mal.length > 1 ? 'battent' : 'bat'}` : '') : mal.length ? `${noms(mal)} te ${mal.length > 1 ? 'battent' : 'bat'}` : 'Personne ne marque contre toi');
    });
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { tm.set(0); D.arret(); jn.replaceChildren(...endScreen(r, g)); return; }
        if (E.el.parentNode !== jn) jn.replaceChildren(E.el);
        E.el.dataset.phase = v.phase;
        tm.set(v.phase === 'pick' ? v.deadline : 0, CHI_MS);
        if (!choix) { choix = choixMains(present(r, g.me, g).perso, (c) => { g.send({ type: 'pick', c }); sfx.pop(); buzz(15); }); slot.append(choix.el); }
        choix.choisi(v.mine); slot.hidden = v.phase !== 'pick';
        D.maj(r, v);
      },
      destroy() { D.arret(); tm.stop(); M.destroy(); },
    };
  },
};
const CHI_MS = 12000; // le temps de choisir
/** Une manche, la même au téléphone et à la télé : les poings, « Chi… Fou… Mi ! », puis les mains et les points. */
function manche(M, g, dire) {
  let cle = null, vue = null, der = null, mot = '';
  function peindre() {
    const [r, v] = der, fini = vue === `${v.gid}:${v.round}`, moi = v.picks && v.picks[g.me];
    const l = r.players.filter((p) => (v.phase === 'reveal' ? v.picks[p.pid] : p.on)).sort((a, b) => (b.pid === g.me) - (a.pid === g.me));
    const best = fini ? Math.max(0, ...Object.values(v.gains)) : 0;
    M.maj(l.map((p) => {
      const c = fini ? v.picks[p.pid] : null, n = v.gains[p.pid] || 0, lui = p.pid === g.me;
      const etat = !fini ? '' : lui || !moi ? (n && (lui || n === best) ? 'gagne' : '') : beats(moi, c) ? 'gagne' : beats(c, moi) ? 'perd' : 'nul';
      return { p, nom: name(g, p.pid), moi: lui, pret: v.phase === 'reveal' || v.prets.includes(p.pid), c, etat, points: p.score - (v.phase === 'reveal' && !fini ? n : 0),
        dit: !fini ? '' : lui || !moi ? `+${n}` : etat === 'gagne' ? 'tu gagnes' : etat === 'perd' ? 'tu perds' : 'égalité' };
    }));
    dire(r, v, fini, mot);
  }
  return {
    arret() { M.arret(); cle = null; vue = null; mot = ''; },
    maj(r, v) {
      der = [r, v];
      const k = `${v.gid}:${v.round}:${v.phase}`;
      if (k !== cle) {
        cle = k; M.arret(); mot = '';
        if (v.phase === 'pick') sfx.go();
        else {
          M.compter((m) => { mot = m; peindre(); }).then(() => {
            if (cle !== k) return;
            mot = ''; vue = `${v.gid}:${v.round}`; peindre();
            const n = v.gains[g.me];
            if (n === 0) { sfx.bad(); M.triste(g.me); } else sfx.ok();
            for (const pid of Object.keys(v.gains)) if (v.gains[pid] && (n === undefined || pid === g.me)) M.saute(pid);
          });
        }
      }
      peindre();
    },
  };
}
function chiRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.picks = {}; s.gains = {}; s.phase = 'pick'; s.deadline = Date.now() + CHI_MS;
}
function chiReveal(room, s) {
  for (const p of activePids(room)) if (!s.picks[p]) s.picks[p] = pick(CHI).id; // pas de choix : au hasard
  const ps = Object.keys(s.picks);
  for (const p of ps) {
    s.gains[p] = ps.filter((q) => q !== p && beats(s.picks[p], s.picks[q])).length;
    addScore(room, p, s.gains[p]);
  }
  s.phase = 'reveal'; s.until = Date.now() + 5500; // dont ~1 s de « Chi… Fou… Mi ! »
}
