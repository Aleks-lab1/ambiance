// Undercover (ancien nom : L'Imposteur) en ligne : chacun voit son mot secret sur son téléphone.
import { h, shuffle, toggleRow, seg, toast } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { isOn, patchChildren, textForm, usesWord, clueList, cote } from './kit.js';
import PAIRS from '../data/imposteur.js';
import { drawNew } from './kit.js';

const player = (room, pid) => room.players.find((p) => p.pid === pid);

function newRound(room, s) {
  const pair = drawNew(s, 'imposteur', PAIRS); // même paquet que la version locale
  const flip = Math.random() < 0.5;
  const civ = flip ? pair[0] : pair[1];
  const imp = flip ? pair[1] : pair[0];
  const active = room.players.filter((p) => p.on).map((p) => p.pid);
  const nImp = Math.max(1, Math.min(s.st.impostors, Math.floor((active.length - 1) / 2)));
  const imps = new Set(shuffle(active.slice()).slice(0, nImp));
  s.roles = {};
  s.words = {};
  for (const pid of active) {
    s.roles[pid] = imps.has(pid) ? 'imp' : 'civ';
    s.words[pid] = imps.has(pid) ? (s.st.blank ? null : imp) : civ;
  }
  s.pair = { civ, imp };
  let order = shuffle(active.slice());
  // Le premier à parler a toujours un mot.
  const firstOk = order.findIndex((pid) => s.words[pid]);
  if (firstOk > 0) order = order.slice(firstOk).concat(order.slice(0, firstOk));
  s.order = order;
  s.votes = {};
  s.result = null;
  s.phase = 'words';
  s.round++;
  // Mode sans parler : chacun écrit son indice à son tour.
  s.clues = [];
  s.tour = 1;
  s.cur = s.st.silent ? (order.find((p) => isOn(room, p)) || order[0]) : null;
}

/** Mode sans parler : passe au joueur suivant qui n'a pas encore écrit ce tour-ci (puis tour suivant, puis vote). */
function nextClue(room, s) {
  const done = new Set(s.clues.filter((c) => c.tour === s.tour).map((c) => c.pid));
  const i = s.order.indexOf(s.cur);
  for (let k = 1; k <= s.order.length; k++) {
    const p = s.order[(i + k) % s.order.length];
    if (!done.has(p) && p !== s.cur && isOn(room, p)) { s.cur = p; return; }
  }
  if (s.tour >= (s.st.tours || 2)) { s.phase = 'vote'; s.cur = null; return; }
  s.tour++;
  s.cur = s.order.find((p) => isOn(room, p)) || s.order[0];
}

function resolve(room, s) {
  const counts = {};
  for (const t of Object.values(s.votes)) counts[t] = (counts[t] || 0) + 1;
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const tie = !ranked.length || (ranked[1] && ranked[1][1] === ranked[0][1]);
  const out = tie ? null : ranked[0][0];
  const caught = out ? s.roles[out] === 'imp' : false;
  for (const [pid, role] of Object.entries(s.roles)) {
    const p = player(room, pid);
    if (!p) continue;
    if (caught && role === 'civ') p.score += 1;
    if (!caught && role === 'imp') p.score += 2;
  }
  s.result = { out, caught, tie, counts };
  s.phase = 'reveal';
}

export default {
  id: 'imposteur',
  name: 'Undercover',
  short: 'Démasquez l\'intrus',
  emoji: '🕵️',
  minPlayers: 3,
  defaults: { impostors: 1, blank: false, tours: 2 },

  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Nombre d\'imposteurs', seg([1, 2, 3].map((n) => ({ value: n, label: String(n) })), st.impostors, (v) => set({ impostors: v }))),
      toggleRow('🤐 Mode « Sans mot »', 'L\'imposteur ne reçoit aucun mot : il doit bluffer.', st.blank, (v) => set({ blank: v })),
      st.silent ? h('label', { class: 'field' }, '🤫 Tours d\'indices écrits', seg([1, 2, 3].map((n) => ({ value: n, label: String(n) })), st.tours || 2, (v) => set({ tours: v }))) : null,
      h('p', { class: 'muted tiny' }, 'Le nombre d\'imposteurs est limité automatiquement s\'il y a peu de joueurs.'));
  },

  init(room, st) {
    const s = { st, round: 0 };
    newRound(room, s);
    return s;
  },

  action(room, s, pid, a) {
    const host = pid === room.host;
    if (a.type === 'tovote' && host && s.phase === 'words') { s.phase = 'vote'; s.cur = null; return true; }
    if (a.type === 'clue' && s.st.silent && s.phase === 'words' && pid === s.cur && typeof a.t === 'string') {
      const t = a.t.trim().replace(/\s+/g, ' ').slice(0, 30);
      if (!t || (s.words[pid] && usesWord(t, [s.words[pid]]))) return false;
      s.clues.push({ pid, t, tour: s.tour });
      nextClue(room, s);
      return true;
    }
    if (a.type === 'skipclue' && host && s.st.silent && s.phase === 'words' && s.cur) { nextClue(room, s); return true; }
    if (a.type === 'vote' && s.phase === 'vote' && s.roles[pid] && s.roles[a.target] && a.target !== pid) {
      s.votes[pid] = a.target;
      const voters = Object.keys(s.roles).filter((x) => player(room, x)?.on);
      if (voters.every((x) => s.votes[x])) resolve(room, s);
      return true;
    }
    if (a.type === 'resolve' && host && s.phase === 'vote') { resolve(room, s); return true; }
    if (a.type === 'next' && host) { newRound(room, s); return true; }
    return false;
  },

  onLeave(room, s, pid) {
    if (s.st.silent && s.phase === 'words' && pid === s.cur) nextClue(room, s);
    if (s.phase === 'vote') {
      const voters = Object.keys(s.roles).filter((x) => player(room, x)?.on);
      if (voters.length && voters.every((x) => s.votes[x])) resolve(room, s);
    }
  },

  view(room, s, pid) {
    const inRound = !!s.roles[pid];
    return {
      phase: s.phase,
      round: s.round,
      inRound,
      word: inRound ? s.words[pid] : undefined,
      blank: s.st.blank,
      order: s.order,
      voted: Object.keys(s.votes),
      myVote: s.votes[pid] || null,
      players: Object.keys(s.roles),
      silent: !!s.st.silent, clues: s.clues || [], cur: s.cur, tour: s.tour, tours: s.st.tours || 2,
      reveal: s.phase === 'reveal' ? { roles: s.roles, pair: s.pair, votes: s.votes, result: s.result } : null,
    };
  },

  mount(root, g) {
    const box = h('div', { class: 'col' });
    root.append(box);
    let shown = false, turned = false; // turned : on vient de toucher la carte (elle se retourne)
    let lastKey = null;
    let curV = null;
    // Mode sans parler : champ de saisie gardé d'un affichage à l'autre.
    const tf = textForm({
      placeholder: 'Ton indice (un mot)…', max: 30, button: 'Envoyer',
      onSubmit: (t) => {
        if (t.split(' ').length > 3) { toast('Un seul mot (ou une toute petite expression) !'); return false; }
        if (curV && curV.word && usesWord(t, [curV.word])) { toast('Interdit d\'écrire ton mot secret (ou un mot de sa famille) !'); return false; }
        g.send({ type: 'clue', t }); sfx.pop(); buzz(15);
        return true;
      },
    });
    const deux = cote();
    const cluesPanel = (v) => {
      const byTour = [];
      for (let t = 1; t <= v.tours; t++) {
        const list = v.clues.filter((c) => c.tour === t);
        if (list.length) byTour.push(h('p', { class: 'muted tiny', style: { margin: '4px 0 0' } }, `Tour ${t}`), clueList(list, g));
      }
      return h('div', { class: 'panel col' }, h('h3', null, '✍️ Les indices'), byTour.length ? byTour : h('p', { class: 'muted small' }, 'Pas encore d\'indice.'));
    };

    return {
      update(room, v) {
        curV = v;
        const key = v.round + ':' + v.phase;
        if (key !== lastKey) {
          if (v.phase === 'words') { shown = false; tf.clear(); sfx.go(); buzz(50); }
          if (v.phase === 'reveal') sfx.end();
          lastKey = key;
        }
        const names = (list) => list.map((pid) => g.nameOf(pid));
        const parts = [h('div', { class: 'spread' }, h('span', { class: 'pill' }, `Manche ${v.round}`), h('span', { class: 'pill' }, '🏆 ' + (room.players.find((p) => p.pid === g.me)?.score ?? 0) + ' pts'))];

        if (!v.inRound) {
          parts.push(h('div', { class: 'panel center col' }, h('div', { class: 'hero-emo' }, '👀'), h('h3', null, 'Tu es spectateur pour cette manche'), h('p', { class: 'muted' }, 'Tu joueras à la prochaine !')));
        } else if (v.phase === 'words') {
          const secret = h('button', {
            class: 'secret-btn' + (turned ? ' reveal-in' : ''),
            onclick: () => { shown = !shown; turned = true; sfx.card(); this.update(room, v); },
          }, shown
            ? (v.word
              ? [h('span', { class: 'muted small' }, 'Ton mot secret'), h('div', { class: 'reveal-word' }, v.word), h('span', { class: 'muted small' }, 'Touche pour cacher')]
              : [h('div', { class: 'emo' }, '🤐'), h('b', null, 'Tu n\'as pas de mot !'), h('span', { class: 'muted small' }, v.silent ? 'Tu es l\'imposteur. Lis les indices des autres et bluffe…' : 'Tu es l\'imposteur. Écoute les autres et bluffe…')])
            : [h('div', { class: 'emo' }, '🔒'), 'Touche pour voir ton mot', h('span', { class: 'muted small' }, 'Cache ton écran !')]);
          turned = false;
          if (v.silent) {
            const mine = v.cur === g.me;
            parts.push(secret, cluesPanel(v),
              h('h3', { class: 'center' }, mine ? `✍️ À toi ! Tour ${v.tour}/${v.tours}` : `✍️ ${g.nameOf(v.cur)} écrit son indice… (tour ${v.tour}/${v.tours})`),
              mine ? h('p', { class: 'muted small center' }, v.word ? 'Écris UN mot en lien avec ton mot secret, sans être trop évident.' : 'Écris un mot qui colle aux indices des autres, sans te faire repérer.') : null,
              mine ? tf.form : null,
              g.isHost ? h('div', { class: 'row' },
                v.cur && !mine ? h('button', { class: 'btn btn-ghost btn-sm grow', onclick: () => g.send({ type: 'skipclue' }) }, `⏭ Passer ${g.nameOf(v.cur)}`) : null,
                h('button', { class: 'btn btn-soft btn-sm grow', onclick: () => g.send({ type: 'tovote' }) }, '🗳️ Voter maintenant')) : null);
            if (mine && lastKey && key === lastKey && document.activeElement !== tf.input && window.innerWidth > 700) setTimeout(() => tf.input.focus(), 30);
          } else parts.push(secret,
            h('div', { class: 'panel col' },
              h('h3', null, '🗣️ Ordre de parole'),
              h('p', { class: 'muted small' }, 'Chacun dit UN mot en lien avec son mot secret. Faites 1 ou 2 tours, puis votez.'),
              h('ol', { style: { margin: '0', paddingLeft: '22px', fontWeight: '700' } }, names(v.order).map((n) => h('li', null, n)))),
            g.isHost ? h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'tovote' }) }, '🗳️ Passer au vote') : h('p', { class: 'status-line' }, 'L\'hôte lancera le vote quand vous serez prêts.'));
        } else if (v.phase === 'vote') {
          if (v.silent) parts.push(cluesPanel(v));
          parts.push(h('div', { class: 'panel col' },
            h('h3', null, '🗳️ Qui est l\'imposteur ?'),
            h('div', { class: 'plist-sel' }, v.players.filter((pid) => pid !== g.me).map((pid) => h('button', {
              class: v.myVote === pid ? 'on' : '',
              onclick: () => { g.send({ type: 'vote', target: pid }); sfx.pop(); buzz(15); },
            }, '🕵️ ' + g.nameOf(pid), v.voted.includes(pid) ? h('span', { class: 'rl' }, 'a voté') : null)))),
          h('p', { class: 'status-line' }, `${v.voted.length}/${v.players.length} votes`),
          g.isHost ? h('button', { class: 'btn btn-soft btn-block', onclick: () => g.send({ type: 'resolve' }) }, '👀 Révéler maintenant') : null);
        } else if (v.phase === 'reveal') {
          const r = v.reveal.result;
          const imps = Object.entries(v.reveal.roles).filter(([, role]) => role === 'imp').map(([pid]) => g.nameOf(pid));
          let title;
          if (r.tie) title = '🤝 Égalité… personne n\'est éliminé. Les imposteurs gagnent !';
          else if (r.caught) title = `🎉 ${g.nameOf(r.out)} était bien un imposteur !`;
          else title = `😱 ${g.nameOf(r.out)} était innocent… Les imposteurs gagnent !`;
          parts.push(
            h('div', { class: 'role-card', style: { '--g1': r.caught ? '#11998e' : '#e94057', '--g2': r.caught ? '#38ef7d' : '#8a2387' } },
              h('div', { class: 'emo' }, r.caught ? '🎉' : '🕵️'),
              h('h3', null, title),
              h('p', null, `Imposteur${imps.length > 1 ? 's' : ''} : `, h('b', null, imps.join(', ')))),
            h('div', { class: 'panel col' },
              h('div', { class: 'spread' }, h('span', null, '👥 Mot des civils'), h('b', null, v.reveal.pair.civ)),
              h('div', { class: 'spread' }, h('span', null, '🕵️ Mot de l\'imposteur'), h('b', null, v.blank ? '(aucun)' : v.reveal.pair.imp))),
            v.silent ? cluesPanel(v) : null,
            h('div', { class: 'panel col' }, h('h3', null, 'Votes'),
              Object.entries(v.reveal.votes).map(([voter, t]) => h('div', { class: 'small' }, `${g.nameOf(voter)} → ${g.nameOf(t)}`))),
            h('div', { class: 'scoreboard' }, room.players.slice().sort((a, b) => b.score - a.score).map((p) => h('div', { class: 'score-row' }, h('span', { class: 'n' }, p.name), h('span', { class: 's' }, String(p.score))))),
            g.isHost
              ? h('div', { class: 'col' },
                h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) }, 'Manche suivante →'),
                h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'lobby:end' }) }, '🎮 Changer de jeu'))
              : h('p', { class: 'status-line' }, '⏳ L\'hôte lance la manche suivante…'));
        }
        // Grand écran couché : le mot secret (ou les indices, le résultat) à gauche, le reste à droite.
        const cut = !v.inRound ? 0 : v.phase === 'words' ? 2 : v.phase === 'vote' ? (v.silent ? 2 : 0) : v.phase === 'reveal' ? (v.silent ? 4 : 3) : 0;
        patchChildren(box, [deux.el]);
        deux.seul(!cut);
        deux.patch(cut ? parts.slice(0, cut) : parts, cut ? parts.slice(cut) : []);
      },
      destroy() {},
    };
  },
};
