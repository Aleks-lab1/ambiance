// Undercover (ancien nom : L'Imposteur) en ligne : chacun voit son mot secret sur son téléphone.
import { h, shuffle, toggleRow, seg, toast, setText } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { isOn, patchChildren, textForm, usesWord, clueList, cote, TV_PID, tvSay, tvStage } from './kit.js';
import { monde, modeDe, enveloppe, suspects, figures, deuxMots } from '../partie.js';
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

/** La phrase de la révélation. */
function verdict(v, nom) {
  const r = v.reveal.result, plusieurs = Object.values(v.reveal.roles).filter((x) => x === 'imp').length > 1;
  const gagne = plusieurs ? 'Les imposteurs gagnent !' : 'L\'imposteur gagne !';
  if (r.tie) return ['Égalité, personne n\'est éliminé', gagne];
  return r.caught ? [`${nom(r.out)} était bien ${plusieurs ? 'un ' : 'l\''}imposteur !`, 'Les civils gagnent !'] : [`${nom(r.out)} était innocent…`, gagne];
}

/** La rangée de suspects à cette étape : ordre de parole, votes, ou tampons de la révélation. `moi` : pid de ce téléphone. */
function rangee(room, v, moi) {
  const ordre = (v.phase === 'words' ? v.order : v.players).map((pid) => player(room, pid)).filter(Boolean);
  const voix = {};
  if (v.reveal) for (const t of Object.values(v.reveal.votes)) voix[t] = (voix[t] || 0) + 1;
  return ordre.map((p, i) => {
    const x = { p, fixe: p.pid === moi };
    if (v.phase === 'words') { x.num = String(i + 1); x.cls = v.silent && v.cur === p.pid ? 'tour' : ''; }
    if (v.phase === 'vote') { x.dessous = v.voted.includes(p.pid) ? 'a voté' : ''; x.cls = v.myVote === p.pid ? 'vise' : ''; }
    if (v.reveal) {
      const imp = v.reveal.roles[p.pid] === 'imp', sorti = v.reveal.result.out === p.pid;
      x.dessous = voix[p.pid] ? `${voix[p.pid]} voix` : '';
      if (imp || sorti) { x.tampon = imp ? 'Imposteur' : 'Innocent'; x.bon = !imp; }
      x.cls = (sorti ? 'sorti' : '') + (imp || sorti ? '' : ' autre');
    }
    return x;
  });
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
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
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
      const voters = Object.keys(s.roles).filter((x) => ((o) => (o == null ? void 0 : o.on))(player(room, x)));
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
      const voters = Object.keys(s.roles).filter((x) => ((o) => (o == null ? void 0 : o.on))(player(room, x)));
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

  // Écran télé : la rangée de suspects en grand (ordre de parole, qui a voté, puis les tampons). Aucun secret avant la révélation.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const dit = tvSay();
    const sous = h('div', { class: 'tv-status' });
    const rang = suspects();
    const bas = h('div', { class: 'tv-us-bas' });
    const stage = tvStage(root, h('div', { class: 'tv-us-dit' }, dit.el, sous), rang.el, bas);
    let cle = null, basCle = null;
    return {
      update(room, v) {
        stage.end(room, false);
        const k = v.round + ':' + v.phase, neuf = k !== cle;
        cle = k;
        if (v.phase === 'words') {
          dit.set(v.silent ? `${g.nameOf(v.cur)} écrit son indice…` : 'Un mot chacun, dans l\'ordre');
          sous.textContent = v.silent ? `Tour ${v.tour} sur ${v.tours}` : 'Regardez votre mot secret, puis parlez sans trop en dire';
        } else if (v.phase === 'vote') {
          dit.set('Qui est l\'imposteur ?');
          sous.textContent = `${v.voted.length}/${v.players.length} ont voté`;
        } else { const [t, st] = verdict(v, g.nameOf); dit.set(t); sous.textContent = st; if (neuf) sfx.end(); }
        rang.maj(rangee(room, v, null));
        const bk = k + v.clues.length;
        if (bk !== basCle) { basCle = bk; bas.replaceChildren(...(v.reveal ? [deuxMots(v.reveal.pair.civ, v.blank ? 'aucun' : v.reveal.pair.imp)] : v.clues.length ? [clueList(v.clues, { me: null, nameOf: g.nameOf })] : [])); }
      },
      destroy() { rang.destroy(); },
    };
  },

  mount(root, g) {
    const el = monde('online');
    const box = h('div', { class: 'col' });
    el.append(box);
    root.append(el);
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
    // Gardés d'une mise à jour à l'autre : l'enveloppe du mot, la rangée de suspects, les têtes des scores.
    const env = enveloppe({ surOuverture: () => { sfx.card(); buzz(10); } });
    const rang = suspects();
    const tetes = figures({ tete: true });
    const mur = h('div', { class: 'jn-carte jn-mur' }, h('h3'), h('p', { class: 'muted' }), rang.el);
    const dire = (titre, sous) => { setText(mur.children[0], titre); setText(mur.children[1], sous || ''); mur.children[1].classList.toggle('hidden', !sous); return mur; };
    const voter = (pid) => { g.send({ type: 'vote', target: pid }); const p = rang.perso(pid); if (p) p.sauter(); sfx.pop(); buzz(15); };
    const btn = (label, a, cls) => h('button', { class: 'btn btn-block ' + cls, onclick: () => g.send({ type: a }) }, label);
    const cluesPanel = (v) => {
      const byTour = [];
      for (let t = 1; t <= v.tours; t++) {
        const list = v.clues.filter((c) => c.tour === t);
        if (list.length) byTour.push(h('p', { class: 'muted small', style: { margin: '0' } }, `Tour ${t}`), clueList(list, g));
      }
      return h('div', { class: 'jn-carte col' }, h('h3', null, 'Les indices'), byTour.length ? byTour : h('p', { class: 'muted small' }, 'Pas encore d\'indice.'));
    };

    return {
      update(room, v) {
        curV = v;
        el.dataset.m = modeDe(room);
        const key = v.round + ':' + v.phase;
        const avant = lastKey;
        if (key !== lastKey) {
          if (v.phase === 'words') { env.ferme(); tf.clear(); sfx.go(); buzz(50); }
          if (v.phase === 'reveal') sfx.end();
          lastKey = key;
        }
        const tete = h('div', { class: 'row' }, h('span', { class: 'jn-no' }, 'Manche ', h('b', null, String(v.round))), h('div', { class: 'grow' }), h('span', { class: 'pill' }, '🏆 ' + (((v) => (v != null ? v : 0))(((o) => (o == null ? void 0 : o.score))(player(room, g.me))))));
        let gauche = [], droite = [];
        rang.maj(rangee(room, v, g.me), v.phase === 'vote' && v.inRound ? voter : null);

        if (v.phase === 'reveal') {
          const [titre, sous] = verdict(v, g.nameOf);
          gauche = [dire(titre, sous), deuxMots(v.reveal.pair.civ, v.blank ? 'aucun' : v.reveal.pair.imp)];
          const votes = Object.entries(v.reveal.votes);
          droite = [
            v.silent ? cluesPanel(v) : null,
            votes.length ? h('div', { class: 'jn-carte col' }, h('h3', null, 'Les votes'), h('div', { class: 'jn-votes' }, votes.map(([voter, t]) => h('span', null, `${g.nameOf(voter)} → ${g.nameOf(t)}`)))) : null,
            h('div', { class: 'scoreboard' }, room.players.slice().sort((a, b) => b.score - a.score).map((p) => h('div', { class: 'score-row' + (p.pid === g.me ? ' me' : '') }, tetes.fig(p), h('span', { class: 'n' }, p.name), h('span', { class: 's' }, String(p.score))))),
            ...(g.isHost ? [h('div', { class: 'host-dock' }, btn('Manche suivante →', 'next', 'btn-primary btn-big'), btn('Changer de jeu', 'lobby:end', 'btn-ghost btn-sm'))] : [h('p', { class: 'status-line' }, 'L\'hôte lance la manche suivante…')])];
        } else if (!v.inRound) {
          gauche = [h('div', { class: 'jn-carte center' }, h('h3', null, 'Tu regardes cette manche'), h('p', { class: 'muted' }, 'Tu joueras à la prochaine !')), dire(v.phase === 'vote' ? 'Le vote est en cours' : 'L\'ordre de parole')];
          if (v.silent) droite = [cluesPanel(v)];
        } else if (v.phase === 'words') {
          env.set({ mot: v.word, sans: v.silent ? 'Tu es l\'imposteur. Lis les indices des autres et bluffe…' : 'Tu es l\'imposteur. Écoute les autres et bluffe…' });
          gauche = [env.el];
          if (v.silent) {
            const mine = v.cur === g.me;
            droite = [cluesPanel(v),
              h('h3', { class: 'center' }, mine ? `À toi ! Tour ${v.tour}/${v.tours}` : `${g.nameOf(v.cur)} écrit son indice… (tour ${v.tour}/${v.tours})`),
              mine ? h('p', { class: 'small center' }, v.word ? 'Écris UN mot en lien avec ton mot secret, sans être trop évident.' : 'Écris un mot qui colle aux indices des autres, sans te faire repérer.') : null,
              mine ? tf.form : null,
              g.isHost ? h('div', { class: 'host-dock' },
                v.cur && !mine ? h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'skipclue' }) }, `Passer ${g.nameOf(v.cur)}`) : null,
                h('button', { class: 'btn btn-soft btn-sm', onclick: () => g.send({ type: 'tovote' }) }, 'Voter maintenant')) : null];
            if (mine && avant === key && document.activeElement !== tf.input && window.innerWidth > 700) setTimeout(() => tf.input.focus(), 30);
          } else {
            droite = [dire('Un mot chacun, dans l\'ordre', 'En lien avec ton mot secret, sans trop en dire.'),
              g.isHost ? h('div', { class: 'host-dock' }, btn('Passer au vote', 'tovote', 'btn-primary btn-big')) : h('p', { class: 'status-line' }, 'L\'hôte lancera le vote quand vous serez prêts.')];
          }
        } else {
          gauche = [dire('Qui est l\'imposteur ?', v.myVote ? 'Tu peux encore changer d\'avis.' : 'Touche celui que tu soupçonnes.')];
          droite = [v.silent ? cluesPanel(v) : null,
            h('p', { class: 'status-line' }, `${v.voted.length}/${v.players.length} ont voté`),
            g.isHost ? btn('Révéler maintenant', 'resolve', 'btn-soft') : null];
        }
        // Grand écran couché : le mot secret (ou les suspects) à gauche, le reste à droite.
        patchChildren(box, [tete, deux.el]);
        deux.patch(gauche, droite);
      },
      destroy() { rang.destroy(); tetes.destroy(); },
    };
  },
};
