// Jeux en ligne par équipes (Mots interdits, Mime express, Fredonne !, Dis-le comme…, Le Chapeau) et Loup-garou (rôles secrets).
import { h, uid, shuffle, seg, chip, toast, setText } from '../ui.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, isOn, timerPill, actBtn, patchChildren, textForm, usesWord, clueList, drawNew, TV_PID, tvTimer, tvSay, cote } from './kit.js';
import { celebrate } from '../podium.js';
import { matches } from '../race-core.js';
import { silentInit, silentAction, silentTick, silentLeave, silentView, silentMount, silentTv, debateSeg } from './loupmuet.js';
import { ROLES } from '../games/loup.js';
import { ROUNDS as CH_ROUNDS } from '../games/chapeau.js';
import CHAPEAU from '../data/chapeau.js';
import MI from '../data/motsinterdits.js';
import MIME from '../data/mime.js';
import CHANSONS from '../data/chansons.js';
import DISLE from '../data/disle.js';

const TEAMS = [{ name: 'Équipe rouge', emo: '🔴', c: '#ff4d6d' }, { name: 'Équipe bleue', emo: '🔵', c: '#2ec5ff' }];

const TYPES = {
  mi: { key: 'motsinterdits', name: 'Mots interdits', emoji: '🚫', short: 'Par équipes, sans les mots interdits', verb: 'fait deviner', tu: 'fais deviner', buzz: true, items: () => MI, card: (it) => ({ w: it[0], forbid: it.slice(1), hint: 'Mots interdits' }), label: (it) => it[0] },
  mime: { key: 'mime', name: 'Mime express', emoji: '🤸', short: 'Par équipes, mimer sans parler', verb: 'mime', tu: 'mimes', items: () => MIME, card: (it) => ({ w: it, top: '🤫 Mime' }), label: (it) => it },
  fredonne: { key: 'fredonne', name: 'Fredonne !', emoji: '🎵', short: 'Par équipes, fredonner sans les paroles', verb: 'fredonne', tu: 'fredonnes', items: () => CHANSONS, card: (it) => ({ w: it[0], sub: it[1], top: '🎵 Fredonne' }), label: (it) => `${it[0]} — ${it[1]}` },
  disle: { key: 'on:disle', name: 'Dis-le comme…', emoji: '🎭', short: 'Par équipes, deviner la manière', verb: 'joue la comédie', tu: 'joues la comédie', items: () => DISLE.manieres.map((m) => ({ m, p: DISLE.phrases[Math.floor(Math.random() * DISLE.phrases.length)] })), card: (it) => ({ top: 'Dis cette phrase…', w: `« ${it.p} »`, forbid: [it.m], hint: '…de cette manière (secret !)' }), label: (it) => it.m },
};

function wordCard(c) {
  return h('div', { class: 'word-card', style: { minHeight: '0' } },
    c.top ? h('div', { class: 'hint' }, c.top) : null,
    h('div', { class: 'w', style: c.w.length > 24 ? { fontSize: 'clamp(22px,6.5vw,32px)' } : null }, c.w),
    c.sub ? h('div', { class: 'hint' }, c.sub) : null,
    c.forbid ? [h('div', { class: 'hint', style: { color: '#c21d3b' } }, c.hint), h('div', { class: 'forbid' }, c.forbid.map((x) => h('span', null, x)))] : null);
}

function makeTeamGame(type) {
  const T = TYPES[type];
  // Mode sans parler (Mots interdits seulement) : indices écrits, réponses tapées et vérifiées automatiquement.
  const silentOn = (s) => !!s.st.silent && type === 'mi';
  const SILENT_EXTRA = 30; // secondes en plus par tour pour écrire
  return {
    id: 'eq-' + type, name: T.name, short: T.short, emoji: T.emoji, minPlayers: 4,
    defaults: { time: 60, turns: 2 },
    settingsForm(st, set) {
      return h('div', { class: 'col' },
        h('p', { class: 'muted small' }, 'Les joueurs sont répartis au hasard en 2 équipes.'),
        h('label', { class: 'field' }, 'Durée d\'un tour', seg([45, 60, 90].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
        h('label', { class: 'field' }, 'Tours par équipe', seg([1, 2, 3, 4].map((n) => ({ value: n, label: String(n) })), st.turns, (v) => set({ turns: v }))),
        st.silent && type === 'mi' ? h('p', { class: 'muted small' }, `🔕 Sans parler : les indices s'écrivent (les mots interdits sont bloqués) et l'équipe tape ses réponses. +${SILENT_EXTRA} s par tour.`) : null);
    },
    init(room, st) {
      const pids = shuffle(activePids(room));
      const teams = [[], []];
      pids.forEach((p, i) => teams[i % 2].push(p));
      return { gid: uid(), st, teams, team: 0, giverIdx: [0, 0], score: [0, 0], turn: 0, phase: 'ready', results: [] };
    },
    action(room, s, pid, a) {
      const giver = giverOf(room, s);
      if (a.type === 'start' && s.phase === 'ready' && (pid === giver || pid === room.host)) {
        s.phase = 'play'; s.deadline = Date.now() + (s.st.time + (silentOn(s) ? SILENT_EXTRA : 0)) * 1000; s.results = []; drawWord(s, T); return true;
      }
      if (silentOn(s) && s.phase === 'play' && typeof a.t === 'string') {
        const t = a.t.trim().replace(/\s+/g, ' ').slice(0, 80);
        if (!t) return false;
        if (a.type === 'clue' && pid === giver) {
          if (usesWord(t, [s.word[0], ...s.word.slice(1)])) return false;
          s.clues.push({ pid, t, k: 'clue' });
          return true;
        }
        if (a.type === 'guess' && s.teams[s.team].includes(pid) && pid !== giver) {
          if (matches(t, [s.word[0]])) {
            s.results.push({ label: T.label(s.word), r: 'ok', by: pid });
            s.score[s.team]++;
            s.lastFound = { pid, w: s.word[0], n: (s.lastFound ? s.lastFound.n : 0) + 1 };
            drawWord(s, T);
          } else s.clues.push({ pid, t, k: 'guess' });
          return true;
        }
        return false;
      }
      if (s.phase === 'play' && pid === giver && (a.type === 'ok' || a.type === 'pass')) {
        s.results.push({ label: T.label(s.word), r: a.type });
        if (a.type === 'ok') s.score[s.team]++;
        drawWord(s, T); return true;
      }
      if (s.phase === 'play' && a.type === 'buzz' && T.buzz && s.teams[1 - s.team].includes(pid)) {
        s.results.push({ label: T.label(s.word), r: 'buzz', by: pid });
        s.score[s.team]--;
        drawWord(s, T); return true;
      }
      if (a.type === 'next' && s.phase === 'recap' && (pid === giver || pid === room.host)) {
        s.turn++;
        if (s.turn >= s.st.turns * 2) { s.phase = 'end'; return true; }
        s.giverIdx[s.team]++;
        s.team = 1 - s.team;
        s.phase = 'ready';
        return true;
      }
      return false;
    },
    tick(room, s) {
      if (s.phase === 'play' && Date.now() >= s.deadline) { s.results.push({ label: T.label(s.word), r: 'time' }); s.phase = 'recap'; return true; }
      return false;
    },
    onJoin(room, s, pid) { if (!s.teams.flat().includes(pid)) s.teams[s.teams[0].length <= s.teams[1].length ? 0 : 1].push(pid); },
    onLeave(room, s, pid) { if (s.phase === 'play' && pid === giverOf(room, s)) s.phase = 'recap'; },
    view(room, s, pid) {
      const giver = giverOf(room, s);
      // La télé (TV_PID) est vue par les deux équipes : elle n'affiche jamais le mot.
      const role = pid === giver ? 'giver' : s.teams[s.team].includes(pid) ? 'mate' : pid === TV_PID ? 'tv' : 'opp';
      const showWord = s.phase === 'play' && (role === 'giver' || role === 'opp');
      return { gid: s.gid, phase: s.phase, teams: s.teams, team: s.team, score: s.score, giver, role, myTeam: s.teams[0].includes(pid) ? 0 : 1,
        deadline: s.deadline, word: showWord ? T.card(s.word) : null, found: s.results.filter((x) => x.r === 'ok').length,
        results: s.phase === 'recap' ? s.results : null, turn: s.turn, turns: s.st.turns * 2,
        silent: silentOn(s), clues: silentOn(s) && s.phase === 'play' ? (s.clues || []).slice(-14) : null, lastFound: s.lastFound || null };
    },
    // Écran télé : les deux équipes et leur score en grand, qui fait deviner, le chrono ; jamais le mot.
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) { return teamTv(root, g, { what: T.verb }); },
    mount(root, g) {
      const main = h('div', { class: 'col' });
      const tp = timerPill(g);
      root.append(main);
      let lastKey = null, curV = null, lastFoundN = 0;
      // Mode sans parler : champs gardés d'un affichage à l'autre.
      const clueTf = textForm({
        placeholder: 'Ton indice (sans les mots interdits)…', max: 80, button: 'Envoyer',
        onSubmit: (t) => {
          const bad = curV && curV.word && usesWord(t, [curV.word.w, ...(curV.word.forbid || [])]);
          if (bad) { toast(`🚫 « ${bad} » est interdit (ou un mot de sa famille) !`); sfx.bad(); return false; }
          g.send({ type: 'clue', t }); sfx.pop();
          return true;
        },
      });
      clueTf.form.classList.add('mi-clue');
      const guessTf = textForm({ placeholder: 'Ta réponse…', max: 60, button: 'Deviner', onSubmit: (t) => { g.send({ type: 'guess', t }); } });
      guessTf.form.classList.add('mi-guess');
      const deux = cote();
      const feed = (v) => (v.clues && v.clues.length
        ? clueList(v.clues.map((c) => ({ pid: c.pid, t: c.k === 'guess' ? `${c.t} ?` : `💡 ${c.t}`, cls: c.k === 'guess' ? 'cur' : '' })), g)
        : h('p', { class: 'muted small center' }, v.role === 'giver' ? 'Écris ton premier indice !' : 'Les indices vont s\'afficher ici…'));
      return {
        update(r, v) {
          curV = v;
          const key = `${v.gid}:${v.turn}:${v.phase}:${v.found}:${v.results ? v.results.length : 0}`;
          const parts = [teamsBar(g, v)], droite = [];
          tp.set(v.phase === 'play' ? v.deadline : 0);
          const T0 = TEAMS[v.team];
          if (v.phase === 'end') {
            const w = v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1;
            parts.push(h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🏆'), h('h2', null, w < 0 ? 'Égalité !' : `${TEAMS[w].emo} ${TEAMS[w].name} gagne !`)),
              w >= 0 ? h('p', { class: 'center' }, `${v.myTeam === w ? 'Bravo ! 🎉' : `Ton équipe perd : ${sip(1)} chacun !`}`) : null, g.hostBar());
            if (lastKey !== 'end') celebrate();
            lastKey = 'end';
            main.replaceChildren(...parts);
            return;
          }
          parts.push(h('div', { class: 'row' }, h('span', { class: 'pill' }, `Tour ${v.turn + 1}/${v.turns}`), h('div', { class: 'grow' }), v.phase === 'play' ? h('span', { class: 'pill' }, `✅ ${v.found}`) : null, tp.el));
          if (v.phase === 'ready') {
            parts.push(h('div', { class: 'big-center', style: { padding: '8px 0' } },
              h('h2', null, `${T0.emo} ${v.role === 'giver' ? 'C\'est à toi !' : `Au tour de ${g.nameOf(v.giver)}`}`),
              h('p', { class: 'muted' }, v.role === 'giver' ? (v.silent ? 'Tu fais deviner par écrit. Le mot s\'affichera sur TON téléphone.' : `Tu ${T.tu} pour ton équipe. Le mot s'affichera sur TON téléphone.`) : v.role === 'mate' ? (v.silent ? `${g.nameOf(v.giver)} va écrire des indices : tape tes réponses !` : `${g.nameOf(v.giver)} ${T.verb} : devinez à voix haute !`) : `L'autre équipe joue. ${T.buzz ? 'Tu verras le mot pour surveiller les mots interdits !' : 'Tu verras le mot pour suivre.'}`)));
            if (v.role === 'giver' || g.isHost) parts.push(actBtn(g, '▶ C\'est parti !', 'start', 'btn-primary btn-big'));
          } else if (v.phase === 'play' && v.silent) {
            // Un mot vient d'être trouvé : petit message pour tout le monde.
            if (v.lastFound && v.lastFound.n !== lastFoundN && lastKey) {
              const lf = v.lastFound;
              toast(`✅ ${lf.pid === g.me ? 'Tu as' : g.nameOf(lf.pid) + ' a'} trouvé « ${lf.w} » !`, 1600);
              if (v.role !== 'opp') { sfx.ok(); buzz(20); }
            }
            // Grand écran couché : le mot à gauche, les indices et la saisie à droite (téléphone : l'un sous l'autre).
            if (v.role === 'giver') {
              parts.push(wordCard(v.word));
              droite.push(feed(v), clueTf.form, h('div', { class: 'answer-btns' },
                h('button', { class: 'btn btn-soft', onclick: () => { g.send({ type: 'pass' }); sfx.swoosh(); } }, '⏭ Passer'),
                h('button', { class: 'btn btn-ok', onclick: () => { g.send({ type: 'ok' }); sfx.ok(); buzz(20); } }, '✅ Ça compte')));
            } else if (v.role === 'mate') {
              parts.push(h('p', { class: 'center muted' }, `✍️ ${g.nameOf(v.giver)} écrit des indices : tape tes réponses !`));
              droite.push(feed(v), guessTf.form);
            } else {
              parts.push(h('p', { class: 'center muted' }, `${T0.emo} ${g.nameOf(v.giver)} fait deviner… Surveillez !`), wordCard(v.word));
              droite.push(feed(v),
                h('button', { class: 'btn btn-bad btn-block', onclick: () => { g.send({ type: 'buzz' }); sfx.bad(); buzz([80, 40, 80]); } }, '🚫 Mot interdit !'));
            }
          } else if (v.phase === 'play') {
            if (v.role === 'giver') {
              parts.push(wordCard(v.word), h('div', { class: 'answer-btns' },
                h('button', { class: 'btn btn-soft btn-big', onclick: () => { g.send({ type: 'pass' }); sfx.swoosh(); } }, '⏭ Passer'),
                h('button', { class: 'btn btn-ok btn-big', onclick: () => { g.send({ type: 'ok' }); sfx.ok(); buzz(20); } }, '✅ Trouvé')));
            } else if (v.role === 'mate') {
              parts.push(h('div', { class: 'big-center' }, h('div', { class: 'hero-emo' }, '🗣️'), h('h2', null, 'Devinez !'), h('p', { class: 'muted' }, `${g.nameOf(v.giver)} ${T.verb}…`), h('div', { class: 'countdown-num', style: { fontSize: '72px' } }, String(v.found))));
            } else {
              parts.push(h('p', { class: 'center muted' }, `${T0.emo} ${g.nameOf(v.giver)} ${T.verb}… Surveillez !`), wordCard(v.word),
                T.buzz ? h('button', { class: 'btn btn-bad btn-big btn-block', onclick: () => { g.send({ type: 'buzz' }); sfx.bad(); buzz([80, 40, 80]); } }, '🚫 Mot interdit !') : null);
            }
          } else if (v.phase === 'recap') {
            parts.push(h('h2', { class: 'center' }, `⏰ Fin du tour : ${v.found} trouvé${v.found > 1 ? 's' : ''}`),
              h('div', { class: 'result-list' }, v.results.map((x) => h('div', { class: 'result-item' + (x.r === 'ok' ? '' : ' pass') }, h('span', { class: 't' }, x.label), h('span', { class: 'r' }, x.r === 'ok' ? '✅' : x.r === 'buzz' ? '🚫' : x.r === 'time' ? '⏰' : '⏭')))));
            if (v.role === 'giver' || g.isHost) parts.push(actBtn(g, 'Équipe suivante →', 'next', 'btn-primary btn-big'));
          }
          if (key !== lastKey) {
            if (v.phase === 'play' && lastKey && !lastKey.includes(':play:')) { sfx.go(); if (v.role !== 'opp') buzz([40, 30, 80]); }
            if (v.phase === 'recap') { sfx.end(); buzz(200); }
          }
          if (v.lastFound) lastFoundN = v.lastFound.n;
          if (v.phase !== 'play') { clueTf.clear(); guessTf.clear(); }
          lastKey = key;
          patchChildren(main, [deux.el]);
          deux.seul(!droite.length);
          deux.patch(parts, droite);
        },
        destroy() { tp.stop(); },
      };
    },
  };
}
function teamsBar(g, v) {
  return h('div', { class: 'eq-teams' }, v.teams.map((t, i) => h('div', { class: 'eq-team' + (v.team === i && v.phase !== 'end' ? ' cur' : ''), style: { '--c': TEAMS[i].c } },
    h('div', { class: 'eq-head' }, h('b', null, `${TEAMS[i].emo} ${TEAMS[i].name}`), h('span', { class: 'eq-score' }, String(v.score[i]))),
    h('div', { class: 'eq-mem' }, t.map((p) => (p === g.me ? 'Toi' : g.nameOf(p))).join(', ')))));
}
/** Écran télé des jeux par équipes : scores en grand, l'équipe qui joue, le chrono et le compte des mots trouvés. */
function teamTv(root, g, { what, manche = null }) {
  const head = h('div', { class: 'tv-eq' });
  const bar = h('div', { class: 'tv-bar' });
  const say = tvSay();
  const big = h('div', { class: 'tv-count' });
  const list = h('div', { class: 'tv-results' });
  const tm = tvTimer(g);
  root.append(head, bar, h('div', { class: 'tv-fill' }, say.el, big, list));
  let lastKey = null;
  return {
    update(r, v) {
      const ended = v.phase === 'end';
      head.replaceChildren(...v.teams.map((t, i) => h('div', { class: 'tv-eqt' + (v.team === i && !ended ? ' cur' : ''), style: { '--c': TEAMS[i].c } },
        h('b', null, `${TEAMS[i].emo} ${TEAMS[i].name}`), h('span', { class: 'sc' }, String(v.score[i])), h('span', { class: 'mem' }, t.map((p) => g.nameOf(p)).join(', ')))));
      tm.set(v.phase === 'play' ? v.deadline : 0);
      bar.replaceChildren(h('span', { class: 'pill' }, manche ? manche(v) : `Tour ${Math.min(v.turn + 1, v.turns)}/${v.turns}`), h('div', { class: 'grow' }), tm.el);
      const key = `${v.gid}:${v.turn}:${v.phase}:${v.found}:${v.results ? v.results.length : 0}:${v.manche}:${v.clues ? v.clues.map((c) => c.t).join('|') : ''}`;
      if (key === lastKey) return;
      const T0 = TEAMS[v.team], G = g.nameOf(v.giver);
      big.textContent = '';
      list.replaceChildren();
      if (ended) {
        const w = v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1;
        say.set(w < 0 ? '🤝 Égalité !' : `🏆 ${TEAMS[w].emo} ${TEAMS[w].name} gagne !`);
        setText(big, '🏆');
        if (lastKey !== 'end') celebrate();
        lastKey = 'end';
        return;
      }
      if (v.phase === 'ready') say.set(`${T0.emo} Au tour de ${G} ! ${G} ${what} pour l'${T0.name.toLowerCase()}`);
      else if (v.phase === 'play') {
        say.set(v.silent ? `✍️ ${T0.name}, devinez sur vos téléphones ! ${G} écrit des indices…` : `🗣️ ${T0.name}, devinez ! ${G} ${what}…`);
        big.textContent = String(v.found);
        // Mode sans parler : les indices écrits (et les essais) s'affichent, jamais le mot.
        if (v.silent && v.clues) list.replaceChildren(...v.clues.slice(-8).map((c) => h('span', { class: 'tv-res' }, `${c.pid ? g.nameOf(c.pid) + ' : ' : ''}${c.t}`)));
        if (lastKey && !lastKey.includes(':play:')) sfx.go();
      } else {
        say.set(`⏰ Fin du tour : ${v.found} trouvé${v.found > 1 ? 's' : ''}`);
        list.replaceChildren(...v.results.map((x) => h('span', { class: 'tv-res' + (x.r === 'ok' ? ' ok' : '') }, `${x.r === 'ok' ? '✅' : x.r === 'buzz' ? '🚫' : x.r === 'time' ? '⏰' : '⏭'} ${x.label}`)));
        sfx.end();
      }
      lastKey = key;
    },
    destroy() { tm.stop(); },
  };
}
function giverOf(room, s) {
  const t = s.teams[s.team].filter((p) => isOn(room, p));
  const list = t.length ? t : s.teams[s.team];
  return list[s.giverIdx[s.team] % list.length];
}
function drawWord(s, T) {
  s.word = drawNew(s, T.key, T.items);
  s.clues = [];
}

// =====================================================================
// LE CHAPEAU : 3 manches avec les mêmes cartes (décrire, un seul mot, mimer).
// =====================================================================
export const chapeauOnline = {
  id: 'chapeau', name: 'Le Chapeau', short: 'Par équipes : décrire, un mot, puis mimer', emoji: '🎩', minPlayers: 4,
  defaults: { time: 30, cards: 30 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Les joueurs sont répartis au hasard en 2 équipes. Les mêmes cartes reviennent aux 3 manches : retenez bien !'),
      h('label', { class: 'field' }, 'Durée d\'un tour', seg([30, 45, 60].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
      h('label', { class: 'field' }, 'Nombre de cartes', seg([20, 30, 40].map((n) => ({ value: n, label: String(n) })), st.cards, (v) => set({ cards: v }))));
  },
  init(room, st) {
    const pids = shuffle(activePids(room));
    const teams = [[], []];
    pids.forEach((p, i) => teams[i % 2].push(p));
    const s = { gid: uid(), st, teams, team: 0, giverIdx: [0, 0], score: [0, 0], turn: 0, manche: 0, phase: 'ready', results: [], word: null };
    // Les noms sont tirés sans répétition d'une partie à l'autre (et jamais deux fois le même dans une partie).
    const cards = new Set();
    for (let k = 0; cards.size < Math.min(st.cards || 30, CHAPEAU.length) && k < 500; k++) cards.add(drawNew(s, 'on:chapeau', CHAPEAU));
    s.cards = [...cards];
    s.left = shuffle(s.cards.slice());
    return s;
  },
  action(room, s, pid, a) {
    const giver = giverOf(room, s);
    if (a.type === 'start' && s.phase === 'ready' && (pid === giver || pid === room.host)) {
      s.phase = 'play'; s.deadline = Date.now() + s.st.time * 1000; s.results = []; s.word = s.left.pop(); return true;
    }
    if (s.phase === 'play' && pid === giver && (a.type === 'ok' || a.type === 'pass')) {
      s.results.push({ label: s.word, r: a.type });
      if (a.type === 'ok') s.score[s.team]++;
      else s.left.unshift(s.word); // la carte passée retourne au fond du chapeau
      s.word = s.left.pop() || null;
      if (!s.word) s.phase = 'recap';
      return true;
    }
    if (a.type === 'next' && s.phase === 'recap' && (pid === giver || pid === room.host)) {
      if (!s.left.length) {
        s.manche++;
        if (s.manche >= 3) { s.phase = 'end'; return true; }
        s.left = shuffle(s.cards.slice());
      }
      s.turn++;
      s.giverIdx[s.team]++;
      s.team = 1 - s.team;
      s.phase = 'ready';
      return true;
    }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'play' && Date.now() >= s.deadline) {
      if (s.word) { s.results.push({ label: s.word, r: 'time' }); s.left.push(s.word); s.word = null; }
      s.phase = 'recap';
      return true;
    }
    return false;
  },
  onJoin(room, s, pid) { if (!s.teams.flat().includes(pid)) s.teams[s.teams[0].length <= s.teams[1].length ? 0 : 1].push(pid); },
  onLeave(room, s, pid) {
    if (s.phase === 'play' && pid === giverOf(room, s)) { if (s.word) { s.left.push(s.word); s.word = null; } s.phase = 'recap'; }
  },
  view(room, s, pid) {
    const giver = giverOf(room, s);
    const role = pid === giver ? 'giver' : s.teams[s.team].includes(pid) ? 'mate' : pid === TV_PID ? 'tv' : 'opp';
    return { gid: s.gid, phase: s.phase, teams: s.teams, team: s.team, score: s.score, giver, role, myTeam: s.teams[0].includes(pid) ? 0 : 1,
      deadline: s.deadline, manche: s.manche, left: s.left.length + (s.word ? 1 : 0), total: s.cards.length,
      word: s.phase === 'play' && (role === 'giver' || role === 'opp') ? s.word : null, found: s.results.filter((x) => x.r === 'ok').length,
      results: s.phase === 'recap' ? s.results : null, turn: s.turn };
  },
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    return teamTv(root, g, { what: 'fait deviner', manche: (v) => { const R = CH_ROUNDS[v.manche]; return R ? `${R.emoji} Manche ${v.manche + 1}/3 · ${R.name.split(': ')[1] || R.name} · 🎩 ${v.left} carte${v.left > 1 ? 's' : ''}` : ''; } });
  },
  mount(root, g) {
    const main = h('div', { class: 'col' });
    const tp = timerPill(g);
    root.append(main);
    let lastKey = null;
    return {
      update(r, v) {
        const key = `${v.gid}:${v.turn}:${v.phase}:${v.found}:${v.results ? v.results.length : 0}:${v.manche}`;
        const parts = [teamsBar(g, v)];
        tp.set(v.phase === 'play' ? v.deadline : 0);
        if (v.phase === 'end') {
          const w = v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1;
          parts.push(h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🏆'), h('h2', null, w < 0 ? 'Égalité !' : `${TEAMS[w].emo} ${TEAMS[w].name} gagne !`)),
            w >= 0 ? h('p', { class: 'center' }, v.myTeam === w ? 'Bravo ! 🎉' : `Ton équipe perd : ${sip(1)} chacun !`) : null, g.hostBar());
          if (lastKey !== 'end') celebrate();
          lastKey = 'end';
          main.replaceChildren(...parts);
          return;
        }
        const R = CH_ROUNDS[v.manche];
        const T0 = TEAMS[v.team];
        parts.push(h('div', { class: 'row' }, h('span', { class: 'pill' }, `${R.emoji} Manche ${v.manche + 1}/3`), h('span', { class: 'pill' }, `🎩 ${v.left}`), h('div', { class: 'grow' }),
          v.phase === 'play' ? h('span', { class: 'pill' }, `✅ ${v.found}`) : null, tp.el));
        if (v.phase === 'ready') {
          parts.push(h('div', { class: 'big-center', style: { padding: '8px 0' } },
            h('h2', null, `${T0.emo} ${v.role === 'giver' ? 'C\'est à toi !' : `Au tour de ${g.nameOf(v.giver)}`}`),
            h('p', null, h('b', null, R.name), ' — ', R.rule),
            h('p', { class: 'muted' }, v.role === 'giver' ? 'Les noms s\'afficheront sur TON téléphone. Fais-les deviner à ton équipe !' : v.role === 'mate' ? `${g.nameOf(v.giver)} fait deviner : devinez à voix haute !` : 'L\'autre équipe joue. Tu verras les noms pour suivre.')));
          if (v.role === 'giver' || g.isHost) parts.push(actBtn(g, '▶ C\'est parti !', 'start', 'btn-primary btn-big'));
        } else if (v.phase === 'play') {
          if (v.role === 'giver') {
            parts.push(wordCard({ top: `${R.emoji} ${R.name.split(': ')[1]}`, w: v.word, sub: `${v.left} dans le chapeau` }), h('div', { class: 'answer-btns' },
              h('button', { class: 'btn btn-soft btn-big', onclick: () => { g.send({ type: 'pass' }); sfx.swoosh(); } }, '⏭ Passer'),
              h('button', { class: 'btn btn-ok btn-big', onclick: () => { g.send({ type: 'ok' }); sfx.ok(); buzz(20); } }, '✅ Trouvé')));
          } else if (v.role === 'mate') {
            parts.push(h('div', { class: 'big-center' }, h('div', { class: 'hero-emo' }, R.emoji), h('h2', null, 'Devinez !'), h('p', { class: 'muted' }, `${g.nameOf(v.giver)} fait deviner… ${R.rule}`), h('div', { class: 'countdown-num', style: { fontSize: '72px' } }, String(v.found))));
          } else {
            parts.push(h('p', { class: 'center muted' }, `${T0.emo} ${g.nameOf(v.giver)} fait deviner… Surveillez !`), wordCard({ top: `${R.emoji} ${R.name.split(': ')[1]}`, w: v.word }));
          }
        } else if (v.phase === 'recap') {
          parts.push(h('h2', { class: 'center' }, v.left ? `⏰ Fin du tour : ${v.found} trouvé${v.found > 1 ? 's' : ''}` : `🎩 Le chapeau est vide ! ${v.manche < 2 ? 'Fin de la manche.' : 'Fin de la partie.'}`),
            h('div', { class: 'result-list' }, v.results.map((x) => h('div', { class: 'result-item' + (x.r === 'ok' ? '' : ' pass') }, h('span', { class: 't' }, x.label), h('span', { class: 'r' }, x.r === 'ok' ? '✅' : x.r === 'time' ? '⏰' : '⏭')))));
          if (v.role === 'giver' || g.isHost) parts.push(actBtn(g, v.left ? 'Équipe suivante →' : v.manche < 2 ? `Manche ${v.manche + 2} →` : '🏆 Résultats', 'next', 'btn-primary btn-big'));
        }
        if (key !== lastKey) {
          if (v.phase === 'play' && lastKey && !lastKey.includes(':play:')) { sfx.go(); if (v.role !== 'opp') buzz([40, 30, 80]); }
          if (v.phase === 'recap') { sfx.end(); buzz(200); }
        }
        lastKey = key;
        main.replaceChildren(...parts);
      },
      destroy() { tp.stop(); },
    };
  },
};

export const eqMI = makeTeamGame('mi');
export const eqMime = makeTeamGame('mime');
export const eqFredonne = makeTeamGame('fredonne');
export const eqDisle = makeTeamGame('disle');

// =====================================================================
// LOUP-GAROU : l'hôte est le meneur, chacun reçoit son rôle en secret.
// =====================================================================
const NIGHT = [
  '🌙 Tout le village s\'endort, fermez les yeux.',
  '🔮 Voyante, réveille-toi et désigne un joueur : je te montre son rôle. Rendors-toi.',
  '🩺 Docteur, réveille-toi et désigne le joueur que tu protèges cette nuit. Rendors-toi.',
  '🐺 Loups-garous, réveillez-vous, mettez-vous d\'accord sur une victime. Rendormez-vous.',
  '☀️ Le village se réveille… Annonce qui est mort cette nuit (touche son nom pour l\'éliminer).',
  '🗳️ Débat, puis vote : le joueur éliminé est révélé. Touche son nom.',
];

export const loupOnline = {
  id: 'loup', name: 'Loup-garou', short: 'Rôles secrets : démasquez les loups', emoji: '🐺', minPlayers: 5,
  defaults: { wolves: 'auto', voyante: true, docteur: true, chasseur: true },
  settingsForm(st, set) {
    const chips = h('div', { class: 'chips' });
    const render = () => chips.replaceChildren(...['voyante', 'docteur', 'chasseur'].map((k) => chip(`${ROLES[k].emoji} ${ROLES[k].name}`, st[k] !== false, () => { set({ [k]: st[k] === false }); render(); })));
    render();
    return h('div', { class: 'col' },
      st.silent
        ? h('p', { class: 'muted small' }, '🔕 Sans parler : l\'appli est le meneur et l\'hôte joue aussi. La nuit, chacun agit sur son téléphone ; le jour, on discute par écrit et on vote.')
        : h('p', { class: 'muted small' }, 'L\'hôte est le meneur : il ne joue pas, il voit tous les rôles et lit le script.'),
      st.silent ? debateSeg(st, set) : null,
      h('label', { class: 'field' }, 'Loups-garous', seg([{ value: 'auto', label: 'Auto' }, { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }], st.wolves, (v) => set({ wolves: v }))),
      h('p', { class: 'muted small' }, 'Rôles spéciaux'), chips);
  },
  init(room, st) {
    if (st.silent) return silentInit(room, st);
    const players = shuffle(activePids(room).filter((p) => p !== room.host));
    const n = players.length;
    const wolves = st.wolves === 'auto' ? Math.max(1, Math.round(n / 4.5)) : Math.min(Math.max(1, st.wolves), n - 1);
    const roles = Array(wolves).fill('loup');
    for (const k of ['voyante', 'docteur', 'chasseur']) if (st[k] !== false && roles.length < n - 1) roles.push(k);
    while (roles.length < n) roles.push('villageois');
    const deal = shuffle(roles);
    const role = Object.fromEntries(players.map((p, i) => [p, deal[i]]));
    return { gid: uid(), st, players, role, alive: Object.fromEntries(players.map((p) => [p, true])), over: false, step: 0, day: 1 };
  },
  action(room, s, pid, a) {
    if (s.silent) return silentAction(room, s, pid, a);
    if (pid !== room.host) return false;
    if (a.type === 'kill' && s.role[a.pid]) { s.alive[a.pid] = !s.alive[a.pid]; return true; }
    if (a.type === 'step') { s.step = (s.step + 1) % NIGHT.length; if (s.step === 0) s.day++; return true; }
    if (a.type === 'reveal') { s.over = true; return true; }
    return false;
  },
  tick(room, s) { return s.silent ? silentTick(room, s) : false; },
  onLeave(room, s) { if (s.silent) silentLeave(room, s); },
  // Écran télé : le script du meneur en grand (nuit sombre, jour lumineux) et le village (rôles des morts révélés).
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const wrap = h('div', { class: 'tv-loup' });
    const dayN = h('div', { class: 'day-n' });
    const script = h('div', { class: 'script' });
    const banner = h('div', { class: 'tv-win hidden' });
    const village = h('div', { class: 'tv-village' });
    wrap.append(dayN, script, banner, village);
    root.append(wrap);
    let lastStep = null;
    const els = { wrap, dayN, script, banner, village, key: null }; // mode sans parler (silentTv de loupmuet.js)
    return {
      update(r, v) {
        if (v.silent) { silentTv(els, v, g); return; }
        const day = v.step >= 4;
        wrap.classList.toggle('day', day);
        setText(dayN, `🎙️ Meneur : ${g.nameOf(r.host)} · ${day ? 'Jour' : 'Nuit'} ${v.day}`);
        const stepKey = v.gid + ':' + v.day + ':' + v.step + ':' + v.over;
        if (stepKey !== lastStep) {
          setText(script, v.over ? '🏁 La partie est finie\u00a0: voici tous les rôles\u00a0!' : NIGHT[v.step]);
          script.style.animation = 'none'; void script.offsetWidth; script.style.animation = '';
          if (lastStep) (day ? sfx.go : sfx.swoosh)();
          lastStep = stepKey;
        }
        let win = null;
        if (v.over && v.wolves) {
          const aliveW = v.wolves.filter((p) => v.alive[p]).length;
          const aliveAll = v.players.filter((p) => v.alive[p]).length;
          win = aliveW === 0 ? '🎉 Le village a gagné !' : aliveW >= aliveAll - aliveW ? '🐺 Les loups-garous ont gagné !' : null;
        }
        banner.classList.toggle('hidden', !win);
        setText(banner, win || '');
        village.replaceChildren(...v.players.map((p) => {
          const R = v.roles[p] ? ROLES[v.roles[p]] : null;
          return h('div', { class: 'tv-villager' + (v.alive[p] ? '' : ' dead') },
            h('span', { class: 'e' }, R ? R.emoji : (v.alive[p] ? '🙂' : '💀')), h('span', null, g.nameOf(p) + (v.alive[p] ? '' : ' ✝')), R ? h('span', { class: 'r' }, R.name) : null);
        }));
      },
      destroy() {},
    };
  },

  view(room, s, pid) {
    if (s.silent) return silentView(room, s, pid);
    const host = pid === room.host;
    const myRole = s.role[pid] || null;
    const wolves = s.players.filter((p) => s.role[p] === 'loup');
    return {
      gid: s.gid, host, over: s.over, step: s.step, day: s.day, players: s.players, alive: s.alive,
      myRole, wolves: myRole === 'loup' || host || s.over ? wolves : null,
      roles: host || s.over ? s.role : Object.fromEntries(s.players.filter((p) => !s.alive[p]).map((p) => [p, s.role[p]])),
    };
  },
  mount(root, g) {
    const main = h('div', { class: 'col' });
    root.append(main);
    let shown = false, lastGid = null, mute = null, turned = false; // turned : la carte de rôle vient d'être touchée (elle se retourne)
    return {
      update(r, v) {
        // Mode sans parler : affichage à part (l'appli est le meneur).
        if (v.silent) { (mute ||= silentMount(main, g)).update(r, v); return; }
        if (v.gid !== lastGid) { shown = false; lastGid = v.gid; sfx.go(); }
        const aliveW = v.wolves ? v.wolves.filter((p) => v.alive[p]).length : null;
        const aliveAll = v.players.filter((p) => v.alive[p]).length;
        const winner = aliveW == null ? null : aliveW === 0 ? 'village' : aliveW >= aliveAll - aliveW ? 'loups' : null;
        const list = h('div', { class: 'scoreboard' }, v.players.map((p) => {
          const rr = v.roles[p] ? ROLES[v.roles[p]] : null;
          return h('div', { class: 'score-row', style: { opacity: v.alive[p] ? 1 : 0.5 } },
            h('span', null, rr ? rr.emoji : '❔'), h('span', { class: 'n' }, (p === g.me ? 'Toi' : g.nameOf(p)) + (v.alive[p] ? '' : ' ✝')),
            h('span', { class: 'muted small' }, rr ? rr.name : ''),
            v.host && !v.over ? h('button', { class: 'btn btn-sm ' + (v.alive[p] ? 'btn-bad' : 'btn-soft'), onclick: () => g.send({ type: 'kill', pid: p }) }, v.alive[p] ? '✝ Éliminer' : '↩️') : null);
        }));
        if (v.host) {
          main.replaceChildren(
            h('div', { class: 'panel col' }, h('h3', null, `🎙️ Tu es le meneur · Jour ${v.day}`), h('p', null, h('b', null, NIGHT[v.step])),
              !v.over ? actBtn(g, 'Étape suivante du script →', 'step', 'btn-primary') : null),
            winner ? h('div', { class: 'conn-banner' }, winner === 'village' ? '🎉 Plus aucun loup : le village a gagné !' : '🐺 Les loups sont aussi nombreux que les villageois : les loups ont gagné !') : null,
            list,
            !v.over ? actBtn(g, '🏁 Fin de partie : révéler tous les rôles', 'reveal') : g.hostBar());
          return;
        }
        const R = v.myRole ? ROLES[v.myRole] : null;
        const roleCard = R ? h('button', {
          class: 'role-card loup-secret' + (shown ? '' : ' hidden-role') + (turned ? ' reveal-in' : ''), style: shown ? { '--g1': R.colors[0], '--g2': R.colors[1], width: '100%' } : { width: '100%' }, // caché : couleur neutre (sinon elle trahit le rôle)
          onclick: () => { shown = !shown; turned = true; sfx.card(); this.update(r, v); },
        }, shown ? [h('div', { class: 'emo' }, R.emoji), h('h2', null, R.name), h('p', null, R.desc),
          v.myRole === 'loup' && v.wolves.length > 1 ? h('p', null, h('b', null, `Tes complices : ${v.wolves.filter((p) => p !== g.me).map((p) => g.nameOf(p)).join(', ')}`)) : null,
          h('p', { class: 'small' }, 'Touche pour cacher')] : [h('div', { class: 'emo' }, '🂠'), h('h2', null, 'Ton rôle secret'), h('p', null, 'Touche pour le voir… sans que les autres regardent !')]) : h('p', { class: 'center muted' }, 'Tu observes la partie.');
        turned = false;
        main.replaceChildren(
          h('p', { class: 'center muted' }, `🎙️ Meneur : ${g.nameOf(r.host)} · Jour ${v.day}`),
          v.alive[g.me] === false ? h('div', { class: 'conn-banner' }, '✝ Tu es mort… Ne dis plus rien, mais tu peux suivre la partie !') : null,
          roleCard,
          v.over ? h('div', { class: 'conn-banner' }, '🏁 Partie terminée : tous les rôles sont révélés !') : null,
          list,
          v.over ? g.hostBar() : null);
      },
      destroy() { if (mute) mute.destroy(); },
    };
  },
};
