// Jeux de cartes en ligne, un joueur désigné à la fois : Et si… ?, Confidences, Cap ou pas cap ?, Action ou vérité.
// La carte s'affiche sur tous les téléphones. Le joueur désigné (ou l'hôte) agit, les autres regardent.
import { h, uid, shuffle, pick } from '../ui.js';
import { gameColors } from '../themes.js';
import { levelPicker } from '../common.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { LEVELS } from '../data/levels.js';
import { LEVELS as ACTION_LEVELS } from '../games/action.js';
import { activePids, addScore, nextOn, playerOf, actBtn, isOn, patchChildren, textForm, drawNew, TV_PID, tvTurn, tvSay, cote } from './kit.js';
import ETSI from '../data/etsi.js';
import CONF from '../data/confidences.js';
import CAP from '../data/cap.js';
import ACTION from '../data/action.js';

const HOTPP = ['#b0123f', '#1c0614'];
const KIND = {
  action: { label: '🎯 Action', colors: ['#ff512f', '#dd2476'] },
  verite: { label: '💬 Vérité', colors: ['#2ec5ff', '#7c5cff'] },
};

const MODES = {
  etsi: {
    name: 'Et si… ?', emoji: '🌀', short: 'Une situation folle : qu\'est-ce que tu ferais ?', data: ETSI, levels: LEVELS.etsi, colors: ['#4568dc', '#b06ab3'], kicker: 'Et si…',
    foot: (me, n) => (me ? 'À toi de répondre en premier ! Puis chacun donne sa réponse : la plus folle gagne.' : `${n} répond en premier, puis chacun son tour. La réponse la plus folle gagne !`),
    // Mode sans parler : tout le monde écrit, puis on vote (anonymement) pour la réponse la plus folle.
    silentFoot: () => 'Chacun écrit ce qu\'il ferait. Ensuite, votez pour la réponse la plus folle !', vote: true,
  },
  confidences: {
    name: 'Confidences', emoji: '💬', short: 'Des questions pour vraiment se connaître', data: CONF, levels: LEVELS.confidences, colors: ['#c94b4b', '#4b134f'], kicker: '💬 Confidence',
    foot: (me, n) => (me ? 'Réponds honnêtement… puis les autres peuvent répondre à leur tour.' : `${n} répond honnêtement… puis les autres peuvent répondre à leur tour.`),
    silentFoot: (me, n) => (me ? 'Écris ta réponse, honnêtement. Les autres peuvent aussi répondre.' : `${n} répond par écrit… et toi aussi, si tu veux !`),
  },
  cap: {
    name: 'Cap ou pas cap ?', emoji: '💪', short: 'Un défi : cap ou pas cap ?', data: CAP, levels: LEVELS.cap, colors: ['#f12711', '#f5af19'], kicker: '🎯 Cap ou pas cap ?', challenge: true,
  },
  action: {
    name: 'Action ou vérité', emoji: '🎯', short: 'Choisis : action ou vérité ?', levels: ACTION_LEVELS, colors: ['#e94057', '#8a2387'], challenge: true, choose: true, defaults: ['soft', 'fun'],
  },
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

  // ---- Mode sans parler (Et si, Confidences) : réponses écrites ----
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

  return {
    id, name: M.name, short: M.short, emoji: M.emoji, minPlayers: 2,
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
      const v = { gid: s.gid, n: s.n, phase: s.phase, who: s.who, card: s.card, kind: s.kind, done: s.done };
      if (!silentOn(s)) return v;
      const anon = M.vote && s.phase === 'vote';
      return { ...v, silent: true, vote: !!M.vote, answered: Object.keys(s.ans), myAns: s.ans[pid] || null, nOn: activePids(room).length,
        list: s.list ? s.list.map((p, i) => ({ t: s.ans[p], pid: anon ? (p === pid ? pid : null) : p, votes: s.tally ? s.tally[i] : null })) : null,
        myVote: s.votes[pid] ?? null, nVotes: Object.keys(s.votes).length, nVoters: s.phase === 'vote' ? voters(room, s).length : 0 };
    },
    // Écran télé : à qui le tour, la carte en grand (tout le monde la lit), puis « fait » ou « refusé ».
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) {
      const colors = gameColors(id, M.colors);
      const bar = h('div', { class: 'tv-bar' });
      const turn = h('div');
      const cardSlot = h('div', { class: 'tv-fill' });
      const say = tvSay();
      const answers = h('div', { class: 'tv-answers' }); // mode sans parler : les réponses écrites, une fois dévoilées
      root.append(bar, turn, cardSlot, answers, say.el);
      let cardKey = null, turnKey = null, lastPhase = null, ansKey = null;
      return {
        update(r, v) {
          const N = g.nameOf(v.who);
          bar.replaceChildren(h('span', { class: 'pill' }, `${M.emoji} ${M.name}`), h('div', { class: 'grow' }), h('span', { class: 'pill' }, `🃏 Carte n°${v.n}`));
          const tk = v.gid + ':' + v.who + ':' + v.phase;
          if (tk !== turnKey) {
            turnKey = tk;
            turn.replaceChildren(tvTurn('🎯', `Au tour de ${N}`, v.phase === 'choose' ? 'Action ou vérité ? Choix sur son téléphone…'
              : M.challenge ? (v.phase === 'result' ? '' : M.choose ? `Refus = ${sip(2)}` : `Cap ou pas cap ? Refus = ${sip(2)}`) : (v.silent && M.silentFoot ? M.silentFoot(false, N) : M.foot ? M.foot(false, N) : ''), playerOf(r, v.who)));
          }
          const ck = `${v.gid}:${v.n}:${v.phase === 'choose' ? 'c' : v.card ? v.card.t : ''}`;
          if (ck !== cardKey) {
            cardKey = ck;
            if (v.phase === 'choose') {
              cardSlot.replaceChildren(h('div', { class: 'tv-vs tv-aov' },
                h('div', { class: 'tv-side', style: { '--g1': KIND.action.colors[0], '--g2': KIND.action.colors[1] } }, h('div', { class: 't' }, KIND.action.label)),
                h('div', { class: 'or' }, 'OU'),
                h('div', { class: 'tv-side', style: { '--g1': KIND.verite.colors[0], '--g2': KIND.verite.colors[1] } }, h('div', { class: 't' }, KIND.verite.label))));
              sfx.go();
            } else if (v.card) {
              const lvl = M.levels.find((l) => l.id === v.card.l) || {};
              const c = lvl.extreme ? HOTPP : v.kind ? KIND[v.kind].colors : colors;
              cardSlot.replaceChildren(h('div', { class: 'tv-card tv-bigcard', style: { '--g1': c[0], '--g2': c[1] } },
                lvl.name ? h('div', { class: 'lvl-b' }, `${lvl.emoji} ${lvl.name}`) : null,
                h('div', { class: 'kicker' }, v.kind ? KIND[v.kind].label : M.kicker),
                h('div', { class: 'q' }, v.card.t)));
              sfx.swoosh();
            }
          }
          if (v.silent) {
            // Sans parler : compteur des réponses, puis les réponses (anonymes pendant le vote d'Et si…).
            const ak = `${v.gid}:${v.n}:${v.phase}:${v.list ? v.list.map((x) => x.votes).join(',') : ''}`;
            if (ak !== ansKey) {
              ansKey = ak;
              cardSlot.classList.toggle('small', !!v.list);
              answers.replaceChildren(...(v.list || []).map((x) => h('div', { class: 'tv-ans' + (x.votes && x.votes === Math.max(...v.list.map((y) => y.votes || 0)) ? ' win' : '') },
                x.pid ? h('b', null, g.nameOf(x.pid) + (x.votes != null ? ` · ${x.votes} vote${x.votes > 1 ? 's' : ''}` : '')) : null, x.t)));
            }
            say.set(v.phase === 'card' ? `✍️ ${v.answered.length}/${v.nOn} réponse${v.answered.length > 1 ? 's' : ''} écrite${v.answered.length > 1 ? 's' : ''}…`
              : v.phase === 'vote' ? `🗳️ Votez pour la réponse la plus folle ! ${v.nVotes}/${v.nVoters}` : '');
            lastPhase = v.phase;
            return;
          }
          if (v.phase === 'result') say.set(v.done ? `💪 ${N} l'a fait : +1 point !` : `🙅 ${N} refuse et prend ${sip(2)} !`);
          else say.set(v.phase === 'card' && M.challenge ? `👀 ${N} ${M.choose ? 'relève le défi' : 'est cap'} ?` : '');
          if (v.phase === 'result' && lastPhase !== 'result') (v.done ? sfx.ok() : sfx.bad());
          lastPhase = v.phase;
        },
        destroy() {},
      };
    },
    mount(root, g) {
      const colors = gameColors(id, M.colors);
      const main = h('div', { class: 'col' });
      root.append(main);
      let lastKey = null;
      // Mode sans parler : champ de réponse gardé d'un affichage à l'autre.
      const tf = textForm({ placeholder: 'Ta réponse…', max: 200, area: true, button: 'Envoyer', onSubmit: (t) => { g.send({ type: 'write', t }); sfx.pop(); buzz(15); } });
      const who = (pid) => (pid === g.me && !g.hotseat ? 'Toi' : g.nameOf(pid));
      const deux = cote();

      function silentParts(v, me, N, can, fresh) {
        const out = [];
        if (v.phase === 'card') {
          out.push(cardEl(v, me, N, fresh));
          if (v.myAns) out.push(h('p', { class: 'small center' }, '✅ Ta réponse : ', h('b', null, `« ${v.myAns} »`)));
          tf.setPlaceholder(v.myAns ? 'Modifier ma réponse…' : (M.vote ? 'Qu\'est-ce que tu ferais ?' : 'Ta réponse…'));
          tf.setButton(v.myAns ? 'Modifier' : 'Envoyer');
          out.push(tf.form,
            h('p', { class: 'status-line' }, `✍️ ${v.answered.length}/${v.nOn} réponse${v.answered.length > 1 ? 's' : ''}` + (v.answered.length ? ' · ' + v.answered.map(who).join(', ') : '')));
          if (can && v.answered.length) out.push(h('button', { class: 'btn btn-soft btn-block', onclick: () => g.send({ type: 'reveal' }) }, '👀 Voir les réponses maintenant'));
          if (can) out.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { g.send({ type: 'other' }); sfx.swoosh(); } }, '🔄 Autre carte'));
        } else if (v.phase === 'vote') {
          out.push(cardEl(v, me, N, false),
            h('h3', { class: 'center' }, '🗳️ Vote pour la réponse la plus folle'),
            h('div', { class: 'answers-list' }, v.list.map((x, i) => (x.pid === g.me
              ? h('div', { class: 'ans', style: { opacity: '.6' } }, h('span', { class: 'who' }, 'Ta réponse'), x.t)
              : h('button', { class: 'ans' + (v.myVote === i ? ' on' : ''), onclick: () => { g.send({ type: 'vote', i }); sfx.pop(); buzz(15); } }, x.t)))),
            h('p', { class: 'status-line' }, `${v.nVotes}/${v.nVoters} votes`),
            can ? h('button', { class: 'btn btn-soft btn-block', onclick: () => g.send({ type: 'results' }) }, '🏁 Voir les résultats') : null);
        } else if (v.phase === 'answers') {
          const best = v.vote && v.list.some((x) => x.votes) ? Math.max(...v.list.map((x) => x.votes || 0)) : -1;
          out.push(cardEl(v, me, N, false),
            h('h3', { class: 'center' }, v.vote ? (best > 0 ? '🏆 Les résultats' : '📜 Les réponses') : '💬 Les réponses'),
            h('div', { class: 'answers-list' }, v.list.map((x) => h('div', { class: 'ans' + (x.votes && x.votes === best ? ' win' : '') },
              h('span', { class: 'who' }, who(x.pid) + (v.vote && x.votes != null ? ` · ${x.votes} vote${x.votes > 1 ? 's' : ''}${x.votes && x.votes === best ? ' 🏆' : ''}` : '')), x.t))),
            can ? actBtn(g, 'Joueur suivant →', 'next', 'btn-primary btn-big') : h('p', { class: 'status-line' }, `⏳ ${N} passe au joueur suivant…`));
        }
        return out;
      }

      function cardEl(v, me, N, fresh) {
        const lvl = M.levels.find((l) => l.id === v.card.l) || {};
        const c = lvl.extreme ? HOTPP : v.kind ? KIND[v.kind].colors : colors;
        return h('div', { class: 'qcard' + (fresh ? ' anim' : ''), style: { '--g1': c[0], '--g2': c[1], minHeight: '0', padding: '22px 18px' } },
          lvl.name ? h('span', { class: 'badge lvl' }, `${lvl.emoji} ${lvl.name}`) : null,
          h('div', { class: 'who', style: { marginTop: lvl.name ? '22px' : '0' } }, me ? '🎯 À toi !' : `🎯 ${N}`),
          h('div', { class: 'kicker' }, v.kind ? KIND[v.kind].label : M.kicker),
          h('div', { class: 'big' }, v.card.t),
          v.silent && M.silentFoot ? h('div', { class: 'foot' }, M.silentFoot(me, N)) : M.foot ? h('div', { class: 'foot' }, M.foot(me, N)) : M.challenge && v.phase === 'card' ? h('div', { class: 'foot' }, `Refus ? ${sip(2)} !`) : null);
      }

      return {
        update(r, v) {
          const key = `${v.gid}:${v.n}:${v.phase}`;
          const fresh = key !== lastKey;
          const me = v.who === g.me;
          const N = g.nameOf(v.who);
          const can = me || g.isHost;
          const mine = r.players.find((p) => p.pid === g.me);
          const parts = [h('div', { class: 'row' },
            h('span', { class: 'pill' }, `${M.emoji} ${me ? 'À toi' : N}`), h('div', { class: 'grow' }),
            M.challenge || (v.silent && v.vote) ? h('span', { class: 'pill' }, `🏆 ${mine ? mine.score : 0}`) : null)];

          if (v.silent) {
            if (fresh && v.phase === 'card') tf.clear();
            parts.push(...silentParts(v, me, N, can, fresh));
          } else if (v.phase === 'choose') {
            parts.push(h('div', { class: 'big-center', style: { padding: '8px 0' } },
              h('div', { class: 'hero-emo' }, '🤔'),
              h('h2', null, me ? 'À toi de jouer !' : `Au tour de ${N}`),
              h('p', { class: 'muted' }, me ? 'Action ou vérité ?' : can ? `${N} choisit sur son téléphone (tu peux aussi choisir pour lui ou elle).` : `${N} choisit : action ou vérité ?`)));
            if (can) {
              parts.push(h('div', { class: 'col' },
                h('button', { class: 'btn btn-primary btn-big', style: { '--g1': KIND.action.colors[0], '--g2': KIND.action.colors[1] }, onclick: () => { g.send({ type: 'choose', kind: 'action' }); sfx.pop(); } }, '🎯 Action'),
                h('button', { class: 'btn btn-primary btn-big', style: { '--g1': KIND.verite.colors[0], '--g2': KIND.verite.colors[1] }, onclick: () => { g.send({ type: 'choose', kind: 'verite' }); sfx.pop(); } }, '💬 Vérité'),
                h('button', { class: 'btn btn-soft', onclick: () => { g.send({ type: 'choose', kind: 'hasard' }); sfx.pop(); } }, '🎲 Laisser le hasard choisir')));
            }
          } else if (v.phase === 'card') {
            parts.push(cardEl(v, me, N, fresh));
            if (M.challenge) {
              if (can) {
                parts.push(h('div', { class: 'answer-btns' },
                  h('button', { class: 'btn btn-bad btn-big', onclick: () => g.send({ type: 'done', ok: false }) }, M.choose ? (me ? '🙅 Je refuse' : '🙅 Refusé') : '🙅 Pas cap'),
                  h('button', { class: 'btn btn-ok btn-big', onclick: () => g.send({ type: 'done', ok: true }) }, M.choose ? (v.kind === 'verite' ? '✅ Répondu' : '✅ Fait !') : '💪 Cap !')),
                h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { g.send({ type: 'other' }); sfx.swoosh(); } }, '🔄 Autre carte'));
              } else parts.push(h('p', { class: 'status-line' }, M.choose ? `👀 ${N} relève le défi ?` : `👀 ${N} est cap ou pas cap ?`));
            } else if (can) {
              parts.push(actBtn(g, 'Joueur suivant →', 'next', 'btn-primary btn-big'),
                h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { g.send({ type: 'other' }); sfx.swoosh(); } }, '🔄 Autre carte'));
            } else parts.push(h('p', { class: 'status-line' }, `Quand tout le monde a répondu, ${N} passe à la suite.`));
          } else if (v.phase === 'result') {
            parts.push(cardEl(v, me, N, false),
              h('div', { class: 'panel center' }, h('h3', null, v.done
                ? (me ? '💪 Bien joué, +1 point !' : `💪 ${N} l'a fait : +1 point !`)
                : (me ? `🙅 Tu refuses : tu prends ${sip(2)} !` : `🙅 ${N} refuse et prend ${sip(2)} !`))));
            if (can) parts.push(actBtn(g, 'Joueur suivant →', 'next', 'btn-primary btn-big'));
            else parts.push(h('p', { class: 'status-line' }, `⏳ ${N} passe au joueur suivant…`));
          }

          if (fresh) {
            if (v.phase === 'card') { sfx.swoosh(); if (me) buzz([40, 30, 60]); }
            if (v.phase === 'choose' && me) { sfx.go(); buzz([40, 30, 60]); }
            if (v.phase === 'result') (v.done ? sfx.ok() : sfx.bad());
          }
          if (fresh && v.silent && v.phase === 'vote') sfx.go();
          if (fresh && v.silent && v.phase === 'answers') sfx.end();
          lastKey = key;
          // Grand écran couché : la carte à gauche, les réponses et les boutons à droite (téléphone : l'un sous l'autre).
          const aCarte = parts[1] && parts[1].classList && parts[1].classList.contains('qcard');
          patchChildren(main, [deux.el]);
          deux.seul(!aCarte || parts.length < 3);
          deux.patch(aCarte ? parts.slice(0, 2) : parts, aCarte ? parts.slice(2) : []);
        },
        destroy() {},
      };
    },
  };
}

export const etsiOnline = makeCardGame('etsi');
export const confidencesOnline = makeCardGame('confidences');
export const capOnline = makeCardGame('cap');
export const actionOnline = makeCardGame('action');
