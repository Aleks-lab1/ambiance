// Jeux de cartes en ligne, un joueur désigné à la fois : Et si… ?, Cap ou pas cap ?, Action ou vérité.
// La carte s'affiche sur tous les téléphones. Le joueur désigné (ou l'hôte) agit, les autres regardent.
import { h, uid, shuffle, pick, setText } from '../ui.js';
import { levelPicker } from '../common.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { LEVELS } from '../data/levels.js';
import { LEVELS as ACTION_LEVELS } from '../games/action.js';
import { activePids, addScore, nextOn, playerOf, isOn, textForm, drawNew, TV_PID, tvWho } from './kit.js';
import { monde, modeDe, rangTetes } from '../partie.js';
import { scene, carteDefi, choixSorte, reponses } from '../defi-vue.js';
import ETSI from '../data/etsi.js';
import CAP from '../data/cap.js';
import ACTION from '../data/action.js';

const points = (n) => `${n} point${n > 1 ? 's' : ''}`;

const MODES = {
  // vote : en mode sans parler, tout le monde écrit, puis on vote (anonymement) pour la réponse la plus folle.
  etsi: { name: 'Et si… ?', emoji: '🌀', short: 'Une situation folle : qu\'est-ce que tu ferais ?', data: ETSI, levels: LEVELS.etsi, titre: 'Et si…', vote: true },
  cap: { name: 'Cap ou pas cap ?', emoji: '💪', short: 'Un défi : cap ou pas cap ?', data: CAP, levels: LEVELS.cap, titre: 'Cap ou pas cap ?', challenge: true },
  action: { name: 'Action ou vérité', emoji: '🎯', short: 'Choisis : action ou vérité ?', levels: ACTION_LEVELS, challenge: true, choose: true, defaults: ['soft', 'fun'] },
};

function levelsForm(levels, st, set) {
  const sel = new Set((st.levels || []).filter((l) => levels.some((x) => x.id === l)));
  if (!sel.size) sel.add(levels[0].id);
  set({ levels: [...sel] });
  return h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Niveaux d\'intensité'), levelPicker(levels, sel, (x) => set({ levels: [...x] })));
}

function makeCardGame(id) {
  const M = MODES[id];
  const validLevels = (ls) => {
    const v = (Array.isArray(ls) ? ls : []).filter((l) => M.levels.some((x) => x.id === l));
    return v.length ? v : [M.levels[0].id];
  };
  const pool = (s, kind) => validLevels(s.st.levels).flatMap((l) => ((kind ? ACTION[kind] : M.data)[l] || []).map((t) => ({ l, t })));

  function draw(room, s) {
    // Action ou vérité : mêmes clés que la version locale (action.js), mémoire partagée.
    const lv = validLevels(s.st.levels).slice().sort();
    const key = id === 'action' ? `action:${s.kind === 'action' ? 'a' : 'v'}:${lv}` : `on:${id}:${lv.join(',')}`;
    const c = drawNew(s, key, () => pool(s, s.kind)) || { l: M.levels[0].id, t: '…' };
    // Action ou vérité : {joueur} = un autre joueur au hasard.
    const others = activePids(room).filter((p) => p !== s.who);
    s.card = { l: c.l, t: c.t.replace(/\{joueur\}/g, () => (others.length ? playerOf(room, pick(others)).name : 'quelqu\'un')) };
  }

  // ---- Mode sans parler (Et si) : réponses écrites ----
  const silentOn = (s) => !!s.st.silent && !M.challenge;
  function silentReset(s) { s.ans = {}; s.list = null; s.votes = {}; s.tally = null; }
  function silentReveal(room, s) {
    const pids = Object.keys(s.ans);
    // Et si : ordre mélangé (vote anonyme) ; Confidences : le joueur désigné d'abord.
    s.list = M.vote ? shuffle(pids) : [...pids.filter((p) => p === s.who), ...pids.filter((p) => p !== s.who)];
    s.votes = {};
    s.phase = M.vote && pids.length >= 2 ? 'vote' : 'answers';
  }
  const voters = (room, s) => activePids(room).filter((p) => s.list && s.list.some((x) => x !== p));
  function silentResult(room, s) {
    const tally = s.list.map(() => 0);
    Object.values(s.votes).forEach((i) => { tally[i]++; });
    s.list.forEach((p, i) => addScore(room, p, tally[i]));
    s.tally = tally;
    s.phase = 'answers';
  }
  function silentCheck(room, s) {
    if (!silentOn(s)) return;
    if (s.phase === 'card' && Object.keys(s.ans).length && activePids(room).every((p) => s.ans[p])) silentReveal(room, s);
    else if (s.phase === 'vote' && voters(room, s).every((p) => s.votes[p] != null)) silentResult(room, s);
  }

  function turn(room, s, first = false) {
    if (!first) s.who = nextOn(room, s.order, s.who);
    s.n++;
    s.done = null;
    s.kind = null;
    s.card = null;
    silentReset(s);
    if (M.choose) { s.phase = 'choose'; return; }
    draw(room, s);
    s.phase = 'card';
  }

  const carte = (v) => carteDefi({ texte: v.card.t, titre: M.titre, sorte: v.kind, lvl: M.levels.find((l) => l.id === v.card.l) || M.levels[0], n: v.n });
  const ecrites = (v) => `${v.answered.length}/${v.nOn} réponse${v.answered.length > 1 ? 's' : ''}`;

  /** Ce que montre la scène : celui dont c'est le tour, ce qu'on attend de lui ou ce qu'il a fait, et le suivant. */
  function surScene(room, v, me, nom, moi = null) {
    const N = nom(v.who), p = playerOf(room, v.who), sp = v.suiv !== v.who && room.players.find((x) => x.pid === v.suiv);
    const mien = M.challenge && room.players.find((x) => x.pid === moi);
    const base = { p: p.pid ? p : { ...p, pid: v.who }, cle: `${v.gid}:${v.who}`, plus: mien ? `🏆 ${points(mien.score)}` : '', suiv: sp ? { p: sp, nom: sp.pid === moi ? 'Toi' : nom(sp.pid) } : null };
    if (v.phase === 'result') {
      const quoi = !M.choose ? 'l\'a fait' : v.kind === 'verite' ? 'a répondu' : 'l\'a fait';
      return v.done ? { ...base, etat: 'ok', tampon: M.choose ? 'Bravo !' : 'Cap !', titre: me ? 'Bien joué !' : `${N} ${quoi} !`, sous: '+1 point' }
        : { ...base, etat: 'non', tampon: M.choose ? 'Refusé' : 'Pas cap', titre: me ? 'Tant pis !' : M.choose ? `${N} refuse` : `${N} n'est pas cap`, sous: `${me ? 'Tu prends' : 'Gage :'} ${sip(2)}` };
    }
    const sous = v.phase === 'choose' ? 'Action ou vérité ?'
      : M.challenge ? `${M.choose ? 'Refuser' : 'Pas cap'} = ${sip(2)}` : me ? 'Réponds en premier, puis chacun son tour. La plus folle gagne !' : 'Sa réponse d\'abord, puis chacun son tour. La plus folle gagne !';
    return { ...base, titre: me ? 'À toi !' : `Au tour ${/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(N) ? 'd\'' : 'de '}${N}`, sous };
  }

  /** Les réponses écrites : sans les noms pendant le vote, puis de la plus votée à la moins votée. */
  function liste(room, v, nom, moi = null) {
    const best = Math.max(...v.list.map((x) => x.votes || 0));
    const l = v.list.map((x, i) => ({ t: x.t, i, mien: x.pid === moi && moi != null, votes: x.votes, gagne: !!x.votes && x.votes === best,
      p: v.phase === 'answers' ? room.players.find((q) => q.pid === x.pid) || { pid: x.pid, on: false } : null, nom: v.phase === 'answers' ? nom(x.pid) : '' }));
    return v.phase === 'answers' ? l.sort((a, b) => (b.votes || 0) - (a.votes || 0)) : l;
  }

  return {
    id, name: M.name, short: M.short, emoji: M.emoji, minPlayers: 2, neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
    defaults: { levels: M.defaults || [M.levels[0].id] },
    settingsForm: (st, set) => levelsForm(M.levels, st, set),
    init(room, st) {
      const order = shuffle(activePids(room));
      const s = { gid: uid(), st, order, who: order[0], n: 0 };
      turn(room, s, true);
      return s;
    },
    action(room, s, pid, a) {
      const can = pid === s.who || pid === room.host;
      if (silentOn(s)) {
        if (a.type === 'write' && s.phase === 'card' && typeof a.t === 'string' && isOn(room, pid)) {
          const t = a.t.trim().replace(/\s+/g, ' ').slice(0, 200);
          if (!t) return false;
          s.ans[pid] = t;
          silentCheck(room, s);
          return true;
        }
        if (a.type === 'reveal' && can && s.phase === 'card' && Object.keys(s.ans).length) { silentReveal(room, s); return true; }
        if (a.type === 'vote' && s.phase === 'vote' && Number.isInteger(a.i) && s.list[a.i] && s.list[a.i] !== pid) {
          s.votes[pid] = a.i;
          silentCheck(room, s);
          return true;
        }
        if (a.type === 'results' && can && s.phase === 'vote') { silentResult(room, s); return true; }
        if (a.type === 'next' && can && s.phase === 'answers') { turn(room, s); return true; }
      }
      if (!can) return false;
      if (a.type === 'choose' && s.phase === 'choose' && ['action', 'verite', 'hasard'].includes(a.kind)) {
        s.kind = a.kind === 'hasard' ? (Math.random() < 0.5 ? 'action' : 'verite') : a.kind;
        draw(room, s);
        s.phase = 'card';
        return true;
      }
      if (a.type === 'other' && s.phase === 'card') { draw(room, s); s.n++; silentReset(s); return true; }
      if (a.type === 'done' && s.phase === 'card' && M.challenge && typeof a.ok === 'boolean') {
        s.done = a.ok;
        if (a.ok) addScore(room, s.who, 1);
        s.phase = 'result';
        return true;
      }
      if (a.type === 'next' && (s.phase === 'result' || (s.phase === 'card' && !M.challenge))) { turn(room, s); return true; }
      return false;
    },
    onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
    onLeave(room, s, pid) {
      if (silentOn(s)) {
        // Sans parler : on garde la carte (les autres ont peut-être déjà écrit), on vérifie juste si on peut avancer.
        if (pid === s.who && s.phase === 'card' && !Object.keys(s.ans).length) turn(room, s);
        else silentCheck(room, s);
        return;
      }
      if (pid === s.who && s.phase !== 'result') turn(room, s);
    },
    view(room, s, pid) {
      const v = { gid: s.gid, n: s.n, phase: s.phase, who: s.who, suiv: nextOn(room, s.order, s.who), card: s.card, kind: s.kind, done: s.done };
      if (!silentOn(s)) return v;
      const anon = M.vote && s.phase === 'vote';
      return { ...v, silent: true, vote: !!M.vote, answered: Object.keys(s.ans), myAns: s.ans[pid] || null, nOn: activePids(room).length,
        list: s.list ? s.list.map((p, i) => ({ t: s.ans[p], pid: anon ? (p === pid ? pid : null) : p, votes: s.tally ? s.tally[i] : null })) : null,
        myVote: (s.votes[pid] != null ? s.votes[pid] : null), nVotes: Object.keys(s.votes).length, nVoters: s.phase === 'vote' ? voters(room, s).length : 0 };
    },
    // Écran télé : celui dont c'est le tour sur la scène, la carte en grand à côté (tout le monde la lit), puis « fait » ou
    // « refusé ». Sans parler : la carte, qui a écrit, puis les réponses (sans les noms pendant le vote).
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) {
      const sc = scene(), slot = h('div', { class: 'df-slot' }), bas = h('div', { class: 'df-bas' }), dessus = h('div', { class: 'df-tv' }, sc.el, slot, bas);
      const who = tvWho(), status = h('p', { class: 'tv-status' });
      root.append(dessus);
      let carteCle = null, lastKey = null, reps = null;
      const oublie = () => { if (reps) { reps.destroy(); reps = null; } };
      return {
        update(r, v) {
          const tele = root.closest('.tv');
          if (tele && id === 'etsi') tele.classList.toggle('sans-score', !v.silent); // Et si à voix haute : pas de points
          dessus.classList.toggle('ecrit', !!v.silent);
          const key = `${v.gid}:${v.n}:${v.phase}`, fresh = key !== lastKey;
          const ck = `${v.gid}:${v.n}:${v.card ? v.card.t : 'choix'}`;
          if (ck !== carteCle) {
            carteCle = ck;
            slot.replaceChildren(v.card ? carte(v) : choixSorte());
            if (v.card) sfx.swoosh(); else sfx.go();
          }
          if (v.silent) {
            sc.el.hidden = true;
            if (fresh) {
              oublie();
              if (v.list) reps = reponses(liste(r, v, g.nameOf));
              dessus.dataset.phase = v.phase;
              bas.replaceChildren(...(v.phase === 'card' ? [who.el, status] : [reps.el, status]));
              if (v.phase !== 'card') sfx.end();
            }
            if (v.phase === 'card') who.set(r, v.answered);
            setText(status, v.phase === 'card' ? `${ecrites(v)} écrite${v.answered.length > 1 ? 's' : ''}` : v.phase === 'vote' ? `Votez pour la réponse la plus folle : ${v.nVotes}/${v.nVoters}` : '');
            status.hidden = v.phase === 'answers';
          } else {
            sc.maj(surScene(r, v, false, g.nameOf));
            if (v.phase === 'result' && fresh) (v.done ? sfx.ok() : sfx.bad());
          }
          lastKey = key;
        },
        destroy() { sc.destroy(); oublie(); },
      };
    },
    mount(root, g) {
      const sc = scene(), slot = h('div', { class: 'df-slot' }), suite = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
      const df = h('div', { class: 'df', 'data-mode': id }, h('div', { class: 'df-g' }), h('div', { class: 'df-d' }));
      const jn = monde('online', df);
      root.append(jn);
      // Mode sans parler : champ de réponse gardé d'un affichage à l'autre.
      const tf = textForm({ placeholder: 'Ta réponse…', max: 200, area: true, button: 'Envoyer', onSubmit: (t) => { g.send({ type: 'write', t }); sfx.pop(); buzz(15); } });
      const rangs = rangTetes(), status = h('p', { class: 'status-line' }), mienne = h('p', { class: 'df-mienne' });
      rangs.el.append(status);
      let lastKey = null, carteCle = null, suiteCle = null, dockCle = null, ecrit = null, reps = null;
      const oublie = () => { if (reps) { reps.destroy(); reps = null; } };
      const bouton = (texte, a, cls) => h('button', { class: 'btn ' + cls, onclick: () => { g.send(a); if (a.type === 'other') sfx.swoosh(); if (a.type === 'choose') sfx.pop(); } }, texte);
      const autre = () => bouton('🔄 Autre carte', { type: 'other' }, 'btn-ghost');
      const suivant = () => bouton('Joueur suivant →', { type: 'next' }, 'btn-primary btn-big');

      /** Les boutons de celui qui agit (le joueur désigné, ou le chef à sa place), collés en bas. */
      function boutons(v, me, can) {
        if (!can || v.phase === 'choose') return [];
        if (v.silent) {
          return v.phase === 'card' ? [v.answered.length ? bouton('👀 Voir les réponses', { type: 'reveal' }, '') : null, autre()]
            : v.phase === 'vote' ? [bouton('Voir les résultats', { type: 'results' }, '')] : [suivant()];
        }
        if (v.phase === 'result' || !M.challenge) return [suivant(), v.phase === 'result' ? null : autre()];
        return [bouton(M.choose ? (me ? 'Je refuse' : 'Refusé') : 'Pas cap', { type: 'done', ok: false }, 'btn-bad btn-big'),
          bouton(M.choose ? (v.kind === 'verite' ? 'Répondu' : 'Fait !') : 'Cap !', { type: 'done', ok: true }, 'btn-ok btn-big')];
      }

      /** Sous la carte, à voix haute. */
      function dessous(v, me, N, can) {
        if (v.phase === 'choose') return can ? [h('button', { class: 'btn btn-ghost', onclick: () => { g.send({ type: 'choose', kind: 'hasard' }); sfx.pop(); } }, '🎲 Laisser le hasard choisir'), me ? null : h('p', { class: 'status-line' }, `${N} choisit. Tu peux aussi toucher à sa place.`)] : [];
        if (v.phase === 'card') return can ? [M.challenge ? autre() : null, me ? null : h('p', { class: 'status-line' }, 'Tu peux aussi toucher à sa place.')] : [];
        return can ? [] : [h('p', { class: 'status-line' }, `${N} passe au joueur suivant…`)];
      }

      return {
        update(r, v) {
          jn.dataset.m = modeDe(r);
          df.dataset.phase = v.phase;
          const key = `${v.gid}:${v.n}:${v.phase}`, fresh = key !== lastKey;
          const me = v.who === g.me, N = g.nameOf(v.who), can = me || g.isHost;
          const nom = (pid) => (pid === g.me && !g.hotseat ? 'Toi' : g.nameOf(pid));
          if (ecrit !== !!v.silent) { // sans parler : la carte à gauche, le reste à droite ; sinon la scène à gauche
            ecrit = !!v.silent;
            df.classList.toggle('ecrit', ecrit);
            df.firstChild.replaceChildren(ecrit ? slot : sc.el);
            df.lastChild.replaceChildren(...(ecrit ? [suite, dock] : [slot, suite, dock]));
          }
          const ck = `${v.gid}:${v.n}:${v.card ? v.card.t : 'choix' + can}`;
          if (ck !== carteCle) {
            carteCle = ck;
            slot.replaceChildren(v.card ? carte(v) : choixSorte(can ? (kind) => { g.send({ type: 'choose', kind }); sfx.pop(); buzz(15); } : null));
          }
          if (v.silent) {
            if (fresh) {
              oublie();
              if (v.phase === 'card') { tf.clear(); suite.replaceChildren(h('p', { class: 'df-invite' }, 'La réponse la plus folle gagne'), mienne, tf.form, rangs.el); }
              else {
                reps = reponses(liste(r, v, nom, g.me), v.phase === 'vote' ? (i) => { g.send({ type: 'vote', i }); sfx.pop(); buzz(15); } : null);
                suite.replaceChildren(h('p', { class: 'df-invite' }, v.phase === 'vote' ? 'Touche la réponse la plus folle' : 'Les réponses'), reps.el, status);
              }
            }
            if (v.phase === 'card') {
              if (status.parentNode !== rangs.el) rangs.el.append(status);
              rangs.set(r, v.answered);
              setText(status, `${ecrites(v)}`);
              setText(mienne, v.myAns ? `« ${v.myAns} »` : '');
              tf.setPlaceholder(v.myAns ? 'Modifier ma réponse…' : 'Qu\'est-ce que tu ferais ?');
              tf.setButton(v.myAns ? 'Modifier' : 'Envoyer');
            } else {
              if (v.phase === 'vote') reps.choisi(v.myVote);
              const moi = r.players.find((p) => p.pid === g.me);
              setText(status, v.phase === 'vote' ? `${v.nVotes}/${v.nVoters} ont voté` : `${moi ? `Tu as ${points(moi.score)}. ` : ''}${can ? '' : `${N} passe à la suite…`}`);
            }
          } else {
            sc.maj(surScene(r, v, me, g.nameOf, g.me));
            const sk = key + can;
            if (sk !== suiteCle) { suiteCle = sk; suite.replaceChildren(...dessous(v, me, N, can).filter(Boolean)); }
          }
          const dk = `${key}:${me}:${can}:${v.silent && v.answered.length > 0}`;
          if (dk !== dockCle) {
            dockCle = dk;
            const l = boutons(v, me, can).filter(Boolean);
            dock.replaceChildren(...l);
            dock.hidden = !l.length;
          }
          if (fresh) {
            if (v.phase === 'card') { sfx.swoosh(); if (me) buzz([40, 30, 60]); }
            if (v.phase === 'choose' && me) { sfx.go(); buzz([40, 30, 60]); }
            if (v.phase === 'result') (v.done ? sfx.ok() : sfx.bad());
            if (v.phase === 'vote') sfx.go();
            if (v.phase === 'answers') sfx.end();
          }
          lastKey = key;
        },
        destroy() { sc.destroy(); rangs.destroy(); oublie(); },
      };
    },
  };
}

export const etsiOnline = makeCardGame('etsi');
export const capOnline = makeCardGame('cap');
export const actionOnline = makeCardGame('action');
