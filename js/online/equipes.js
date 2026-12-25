// Jeux en ligne par équipes (Mots interdits, Mime express, Le Chapeau) et Loup-garou (rôles secrets).
import { h, uid, shuffle, seg, chip, toast, setText } from '../ui.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, isOn, actBtn, patchChildren, textForm, usesWord, clueList, drawNew, TV_PID, tvTimer, tvSay, cote } from './kit.js';
import { celebrate } from '../podium.js';
import { matches } from '../race-core.js';
import { silentInit, silentAction, silentTick, silentLeave, silentView, silentMount, silentTv, habitant, debateSeg } from './loupmuet.js';
import { ROLES } from '../games/loup.js';
import { monde, modeDe, carteRole, village, barreTemps } from '../partie.js';
import { COULEURS_EQUIPE, equipes, pioche, chapeau, coup, debout, listeMots, manches } from '../equipes-vue.js';
import { ROUNDS as CH_ROUNDS } from '../games/chapeau.js';
import CHAPEAU from '../data/chapeau.js';
import MI from '../data/motsinterdits.js';
import MIME from '../data/mime.js';

const TEAMS = [{ name: 'Équipe rouge', la: 'L\'équipe rouge' }, { name: 'Équipe bleue', la: 'L\'équipe bleue' }];

const TYPES = {
  mi: { key: 'motsinterdits', name: 'Taboo', emoji: '🚫', short: 'Par équipes, sans les mots interdits', verb: 'fait deviner', tu: 'fais deviner', buzz: true, items: () => MI, card: (it) => ({ w: it[0], forbid: it.slice(1) }), label: (it) => it[0] },
  mime: { key: 'mime', name: 'Mime express', emoji: '🤸', short: 'Par équipes, mimer sans parler', verb: 'mime', tu: 'mimes', items: () => MIME, card: (it) => ({ w: it, tag: 'Mime' }), label: (it) => it },
};

function makeTeamGame(type) {
  const T = TYPES[type];
  // Mode sans parler (Mots interdits seulement) : indices écrits, réponses tapées et vérifiées automatiquement.
  const silentOn = (s) => !!s.st.silent && type === 'mi';
  const SILENT_EXTRA = 30; // secondes en plus par tour pour écrire
  return {
    id: 'eq-' + type, name: T.name, short: T.short, emoji: T.emoji, minPlayers: 4,
    sansScore: true, // les points sont ceux des équipes : pas de classement à la télé
    neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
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
        silent: silentOn(s), clues: silentOn(s) && s.phase === 'play' ? (s.clues || []).slice(-14) : null, lastFound: s.lastFound || null,
        sec: s.st.time + (silentOn(s) ? SILENT_EXTRA : 0), last: dernier(s) };
    },
    // Écran télé : les deux équipes et leur score en grand, qui fait deviner, le chrono ; jamais le mot.
    tv(room, s) { return this.view(room, s, TV_PID); },
    tvMount(root, g) { return teamTv(root, g, { what: T.verb }); },
    mount(root, g) { return equipesMount(root, g, T); },
  };
}
/** Dernière carte jouée du tour : son sort et son numéro (jamais le mot). */
const dernier = (s) => (s.phase === 'play' && s.results.length ? { n: s.results.length, r: s.results[s.results.length - 1].r } : null);
const joueur = (r, pid) => r.players.find((p) => p.pid === pid);
const gagnante = (v) => (v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1);
const trouves = (n) => `${n} trouvé${n > 1 ? 's' : ''}`;
const finDuTour = (v) => (v.total && !v.left ? `Le chapeau est vide ! ${v.manche < 2 ? 'Fin de la manche.' : ''}`.trim() : `Fin du tour : ${trouves(v.found)}`);

/** Téléphones de Taboo, Mime express et Time's Up! (v.total : cartes du chapeau). `T` : verb, tu, buzz. */
function equipesMount(root, g, T) {
  const jn = monde('online');
  const eq = equipes(TEAMS);
  const temps = barreTemps(g);
  const compte = h('span', { class: 'pill' });
  temps.el.prepend(compte);
  const deux = cote();
  const qui = debout();
  const dit = coup();
  let chap = null, pile = null;
  let etape = null, garde = {}, curV = null, lastFoundN = 0;
  // Un élément gardé tant que l'étape ne change pas.
  const une = (nom, fn) => ((garde[nom] || (garde[nom] = fn())));
  const dock = (...b) => h('div', { class: 'host-dock' }, ...b);
  const nom = (p) => (p === g.me ? 'Toi' : g.nameOf(p));
  // Mode sans parler : champs gardés d'un affichage à l'autre.
  const clueTf = textForm({
    placeholder: 'Ton indice…', max: 80, button: 'Envoyer',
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
  const fil = (v) => (v.clues && v.clues.length
    ? clueList(v.clues.map((c) => ({ pid: c.pid, t: c.k === 'guess' ? `${c.t} ?` : c.t, cls: c.k === 'guess' ? 'essai' : '' })), g)
    : h('p', { class: 'center' }, v.role === 'giver' ? 'Écris ton premier indice !' : 'Les indices vont s\'afficher ici.'));
  const passer = () => { g.send({ type: 'pass' }); sfx.swoosh(); };
  const compter = () => { g.send({ type: 'ok' }); sfx.ok(); buzz(20); };
  const interdire = () => { g.send({ type: 'buzz' }); sfx.bad(); buzz([80, 40, 80]); };
  root.append(jn);

  function consigne(v, G) {
    if (v.role === 'giver') return v.total ? 'Les noms s\'affichent sur ton téléphone. Fais-les deviner à ton équipe !' : v.silent ? 'Tu fais deviner par écrit. Le mot s\'affiche sur ton téléphone.' : `Tu ${T.tu} pour ton équipe. Le mot s'affiche sur ton téléphone.`;
    if (v.role === 'mate') return v.silent ? `${G} va écrire des indices : tape tes réponses !` : `${G} ${T.verb} : devinez à voix haute !`;
    return `L'autre équipe joue. ${T.buzz ? 'Tu verras le mot pour surveiller les mots interdits !' : v.total ? 'Tu verras les noms pour suivre.' : 'Tu verras le mot pour suivre.'}`;
  }

  return {
    update(r, v) {
      curV = v;
      const G = g.nameOf(v.giver), R = v.total ? CH_ROUNDS[v.manche] : null;
      const k = [v.gid, v.turn, v.phase, v.manche, v.giver, v.role, g.isHost].join(':');
      const neuve = k !== etape, avant = etape;
      if (neuve) { etape = k; garde = {}; }
      const joue = v.phase === 'play', fini = v.phase === 'end';
      jn.dataset.m = modeDe(r);
      eq.maj(r, { ...v, fini }, { nom, petit: joue });
      temps.set(joue ? v.deadline : 0, v.sec * 1000);
      setText(compte, `✓ ${v.found}`);
      if (v.total && !chap) chap = chapeau();
      if (chap) chap.set(joue ? v.left - 1 : v.left); // la carte en jeu est sortie du chapeau
      (pile || (pile = pioche({ chap })));
      const gauche = [eq.el], droite = [];
      const chef = v.role === 'giver' || g.isHost;
      if (fini) {
        const w = gagnante(v);
        qui.set((w < 0 ? v.teams.flat() : v.teams[w]).map((p) => joueur(r, p)), k);
        gauche.push(une('fin', () => h('div', { class: 'jn-carte eq-fin' }, qui.el, h('h2', null, w < 0 ? 'Égalité !' : `${TEAMS[w].la} gagne !`),
          w >= 0 ? h('p', null, v.myTeam === w ? 'Bravo !' : `Ton équipe perd : ${sip(1)} chacun !`) : null)), une('bar', () => g.hostBar()));
        if (neuve) { celebrate(); setTimeout(() => qui.saute(), 350); }
      } else if (v.phase === 'ready') {
        qui.set([joueur(r, v.giver)], k);
        if (R) gauche.push(une('manches', () => manches(CH_ROUNDS, v.manche)));
        gauche.push(une('pret', () => h('div', { class: 'jn-carte eq-tour', style: { '--e': COULEURS_EQUIPE[v.team] } }, qui.el,
          h('div', null, R ? null : h('p', null, `Tour ${v.turn + 1}/${v.turns}`), h('h2', null, v.role === 'giver' ? 'C\'est à toi !' : `Au tour de ${G}`), R ? h('p', null, v.role === 'giver' ? R.rule : `${G} ${R.suivre}`) : null))),
          une('regle', () => h('p', { class: 'eq-regle' }, consigne(v, G))), une('air', () => h('div', { class: 'grow' })));
        if (chef) gauche.push(une('dock', () => dock(actBtn(g, '▶ C\'est parti !', 'start', 'btn-primary'))));
      } else if (joue) {
        gauche.push(temps.el);
        if (v.word) pile.set(v.word, `${k}:${v.last ? v.last.n : 0}`, v.last ? v.last.r : '');
        if (v.role === 'mate') qui.set([joueur(r, v.giver)], k);
        dit.dit(v.last);
        if (v.silent) {
          // Un mot vient d'être trouvé : petit message pour tout le monde.
          if (v.lastFound && v.lastFound.n !== lastFoundN && avant) {
            const lf = v.lastFound;
            toast(`${lf.pid === g.me ? 'Tu as' : g.nameOf(lf.pid) + ' a'} trouvé « ${lf.w} » !`, 1600);
            if (v.role !== 'opp') { sfx.ok(); buzz(20); }
          }
          // Grand écran couché : le mot à gauche, les indices et la saisie à droite (téléphone : l'un sous l'autre).
          if (v.role === 'giver') {
            gauche.push(pile.el);
            droite.push(clueTf.form, fil(v), une('dock', () => dock(h('button', { class: 'btn', onclick: passer }, '⏭ Passer'), h('button', { class: 'btn eq-oui', onclick: compter }, '✓ Ça compte'))));
          } else if (v.role === 'mate') {
            gauche.push(une('devine', () => h('div', { class: 'jn-carte eq-tour', style: { '--e': COULEURS_EQUIPE[v.team] } }, qui.el, h('div', null, h('h2', null, 'Devinez !'), h('p', null, `${G} écrit des indices : tape tes réponses.`)))));
            droite.push(guessTf.form, fil(v));
          } else {
            gauche.push(une('surveille', () => h('p', { class: 'eq-regle' }, `${G} fait deviner. Surveillez !`)), pile.el);
            droite.push(fil(v), une('dock', () => dock(h('button', { class: 'btn eq-non', onclick: interdire }, '🚫 Mot interdit !'))));
          }
        } else if (v.role === 'giver') {
          gauche.push(pile.el, une('dock', () => dock(h('button', { class: 'btn', onclick: passer }, '⏭ Passer'), h('button', { class: 'btn eq-oui', onclick: compter }, '✓ Trouvé'))));
        } else if (v.role === 'mate') {
          const nb = une('nb', () => h('b', { class: 'eq-nb' }));
          if (nb.textContent !== String(v.found)) nb.textContent = String(v.found);
          const nbt = une('nbt', () => h('span')); nbt.textContent = v.found > 1 ? 'trouvés' : 'trouvé';
          gauche.push(une('devine', () => h('div', { class: 'jn-carte eq-devine', style: { '--e': COULEURS_EQUIPE[v.team] } },
            h('h2', null, 'Devinez !'), h('p', null, `${G} ${R ? R.suivre : T.verb + '.'}`), h('div', { class: 'eq-scene' }, qui.el, h('div', { class: 'eq-compte' }, nb, nbt), dit.el), chap ? chap.el : null)));
        } else {
          gauche.push(une('surveille', () => h('p', { class: 'eq-regle' }, `${G} ${T.verb}. ${T.buzz ? 'Surveillez !' : 'Suivez avec la carte.'}`)), pile.el);
          if (T.buzz) gauche.push(une('dock', () => dock(h('button', { class: 'btn eq-non eq-buzzer', onclick: interdire }, '🚫 Mot interdit !'))));
        }
      } else if (v.phase === 'recap') {
        gauche.push(une('bilan', () => h('h2', { class: 'center' }, finDuTour(v))), une('liste', () => listeMots(v.results)), une('air', () => h('div', { class: 'grow' })));
        if (chef) gauche.push(une('dock', () => dock(actBtn(g, !v.total || v.left ? 'Équipe suivante →' : v.manche < 2 ? `Manche ${v.manche + 2} →` : 'Voir le résultat', 'next', 'btn-primary'))));
      }
      if (neuve && avant) {
        if (joue) { sfx.go(); if (v.role !== 'opp') buzz([40, 30, 80]); }
        if (v.phase === 'recap') { sfx.end(); buzz(200); }
      }
      if (!joue) { dit.dit(null); pile.set(null, k); clueTf.clear(); guessTf.clear(); }
      if (v.lastFound) lastFoundN = v.lastFound.n;
      patchChildren(jn, [deux.el]);
      deux.seul(!droite.length);
      deux.el.classList.toggle('ecrit', !!v.silent && joue);
      deux.patch(gauche, droite);
    },
    destroy() { temps.stop(); eq.destroy(); qui.destroy(); },
  };
}

/** Écran télé des jeux par équipes : une équipe de chaque côté, au milieu celui qui fait deviner et le compte des mots trouvés. */
function teamTv(root, g, { what }) {
  const eq = equipes(TEAMS, { noms: true });
  const pill = h('span', { class: 'pill' });
  const tm = tvTimer(g);
  const say = tvSay();
  const sous = h('div', { class: 'tv-status' });
  const qui = debout(), dit = coup();
  const nb = h('b'), nbt = h('span');
  const compte = h('div', { class: 'eq-compte' }, nb, nbt);
  const scene = h('div', { class: 'eq-scene' }, qui.el, compte, dit.el);
  const list = h('div', { class: 'tv-results' });
  const etapes = h('div');
  const milieu = h('div', { class: 'eq-tv-milieu' }, h('div', { class: 'tv-bar' }, pill, h('div', { class: 'grow' }), tm.el), etapes, h('div', { class: 'tv-us-dit' }, say.el, sous), scene, list);
  root.append(h('div', { class: 'eq-tv' }, eq.cases[0], milieu, eq.cases[1]));
  let etape = null, chap = null, listeCle = null, mancheVue = null;
  return {
    update(r, v) {
      const fini = v.phase === 'end', joue = v.phase === 'play', G = g.nameOf(v.giver), T0 = TEAMS[v.team];
      const R = v.total && !fini ? CH_ROUNDS[v.manche] : null;
      const k = [v.gid, v.turn, v.phase, v.manche, v.giver].join(':'), neuve = k !== etape, avant = etape;
      etape = k;
      eq.maj(r, { ...v, fini }, { nom: g.nameOf });
      tm.set(joue ? v.deadline : 0);
      setText(pill, v.total ? `Manche ${Math.min(v.manche + 1, 3)}/3` : `Tour ${Math.min(v.turn + 1, v.turns)}/${v.turns}`);
      if (mancheVue !== v.manche + ':' + fini) { mancheVue = v.manche + ':' + fini; etapes.replaceChildren(...(R ? [manches(CH_ROUNDS, v.manche)] : [])); }
      if (v.total && !chap) { chap = chapeau(); scene.append(chap.el); }
      if (chap) { chap.set(joue ? v.left - 1 : v.left); chap.el.hidden = fini; }
      nb.textContent = String(v.found); nbt.textContent = v.found > 1 ? 'trouvés' : 'trouvé';
      compte.hidden = !joue;
      dit.dit(v.last);
      scene.hidden = v.phase === 'recap';
      if (!scene.hidden) {
        const w = gagnante(v);
        qui.set((fini ? (w < 0 ? v.teams.flat() : v.teams[w]) : [v.giver]).map((p) => joueur(r, p)), fini ? k : [v.gid, v.turn, v.giver].join(':'));
        if (fini) { say.set(w < 0 ? 'Égalité !' : `${TEAMS[w].la} gagne !`); setText(sous, ''); }
      }
      if (v.phase === 'ready') { say.set(`Au tour de ${G} !`); setText(sous, R ? `${G} ${R.suivre}` : `${G} ${what} pour ${T0.la.replace('L', 'l')}.`); }
      else if (joue) { say.set(`${T0.name}, devinez !`); setText(sous, v.silent ? `${G} écrit des indices. Répondez sur vos téléphones.` : `${G} ${R ? R.suivre : what + '.'}`); }
      else if (v.phase === 'recap') { say.set(finDuTour(v)); setText(sous, ''); }
      // Mode sans parler : les indices écrits (et les essais) s'affichent, jamais le mot.
      const lc = v.phase === 'recap' ? k + v.results.length : joue && v.silent && v.clues ? k + v.clues.map((c) => c.t).join('|') : '';
      if (lc !== listeCle) {
        listeCle = lc;
        list.replaceChildren(...(v.phase === 'recap' ? [listeMots(v.results)] : lc ? v.clues.slice(-6).map((c) => h('span', { class: 'tv-res' }, `${c.pid ? g.nameOf(c.pid) + ' : ' : ''}${c.t}${c.k === 'guess' ? ' ?' : ''}`)) : []));
      }
      if (neuve) {
        if (fini) { celebrate(); setTimeout(() => qui.saute(), 350); }
        else if (avant && joue) sfx.go();
        else if (avant && v.phase === 'recap') sfx.end();
      }
    },
    destroy() { tm.stop(); eq.destroy(); qui.destroy(); },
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
  id: 'chapeau', name: 'Time\'s Up!', short: 'Par équipes : décrire, un mot, puis mimer', emoji: '🎩', minPlayers: 4,
  sansScore: true, neuf: true, // comme les autres jeux par équipes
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
      word: s.phase === 'play' && (role === 'giver' || role === 'opp') ? (s.word ? { w: s.word, tag: CH_ROUNDS[s.manche].court } : null) : null, found: s.results.filter((x) => x.r === 'ok').length,
      results: s.phase === 'recap' ? s.results : null, turn: s.turn, sec: s.st.time, last: dernier(s) };
  },
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) { return teamTv(root, g, { what: 'fait deviner' }); },
  mount(root, g) { return equipesMount(root, g, { verb: 'fait deviner', tu: 'fais deviner' }); },
};

export const eqMI = makeTeamGame('mi');
export const eqMime = makeTeamGame('mime');

// =====================================================================
// LOUP-GAROU : l'hôte est le meneur, chacun reçoit son rôle en secret.
// =====================================================================
const NIGHT = [
  'Tout le village s\'endort, fermez les yeux.',
  'Voyante, réveille-toi et désigne un joueur : je te montre son rôle. Rendors-toi.',
  'Docteur, réveille-toi et désigne le joueur que tu protèges cette nuit. Rendors-toi.',
  'Loups-garous, réveillez-vous, mettez-vous d\'accord sur une victime. Rendormez-vous.',
  'Le village se réveille… Annonce qui est mort cette nuit (touche son nom pour l\'éliminer).',
  'Débat, puis vote : le joueur éliminé est révélé. Touche son nom.',
];

const VICTOIRE = { village: 'Le village a gagné !', loups: 'Les loups-garous ont gagné !' };
/** Qui a gagné, d'après une vue qui connaît les loups (meneur, ou fin) : 'village', 'loups' ou null. */
function gagnant(v) {
  if (!v.wolves) return null;
  const loups = v.wolves.filter((p) => v.alive[p]).length, vivants = v.players.filter((p) => v.alive[p]).length;
  return loups === 0 ? 'village' : loups >= vivants - loups ? 'loups' : null;
}

export const loupOnline = {
  id: 'loup', name: 'Loup-garou', short: 'Rôles secrets : démasquez les loups', emoji: '🐺', minPlayers: 5,
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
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
    const qui = h('div', { class: 'pill tv-meneur' });
    const vil = village();
    root.append(h('div', { class: 'tv-loup' }, qui, vil.el));
    let lastStep = null, txt = null;
    const els = { vil, key: null, meneur(t) { if (t !== txt) { txt = t; setText(qui, t); } } };
    return {
      update(r, v) {
        if (v.silent) { silentTv(els, r, v, g); return; } // mode sans parler (loupmuet.js)
        const day = v.step >= 4;
        els.meneur(`Meneur : ${g.nameOf(r.host)} · ${day ? 'Jour' : 'Nuit'} ${v.day}`);
        const stepKey = v.gid + ':' + v.day + ':' + v.step + ':' + v.over;
        if (stepKey !== lastStep) { if (lastStep) (day ? sfx.go : sfx.swoosh)(); lastStep = stepKey; }
        const win = v.over ? gagnant(v) : null;
        vil.maj({ nuit: v.over ? win === 'loups' : !day, titre: v.over ? VICTOIRE[win] || 'La partie est finie !' : NIGHT[v.step], sous: v.over ? 'Voici tous les rôles.' : '',
          gens: v.players.map((p) => ({ ...habitant(r, v, p, v.over), dort: !day && !v.over })) });
      },
      destroy() { vil.destroy(); },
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
    const main = h('div', { class: 'col grow' });
    root.append(main);
    let lastGid = null, mute = null, bar = null, cle = null;
    // Meneur : le script et le village (rôles visibles, on touche pour éliminer). Joueur : sa carte de rôle et le village.
    const role = carteRole({ surOuverture: () => sfx.card() });
    const vil = village();
    const no = h('b'), quand = h('span'), qui = h('span', { class: 'pill' });
    const dit = h('div', { class: 'jn-carte jn-script' });
    const note = h('p', { class: 'jn-note' }), dock = h('div', { class: 'host-dock' }), corps = h('div', { class: 'col grow' });
    const el = monde('online', h('div', { class: 'row jn-no' }, h('span', null, quand, ' ', no), h('div', { class: 'grow' }), qui), corps);
    return {
      update(r, v) {
        // Mode sans parler : affichage à part (l'appli est le meneur).
        if (v.silent) { ((mute || (mute = silentMount(main, g)))).update(r, v); return; }
        el.dataset.m = modeDe(r);
        if (!el.isConnected) main.replaceChildren(el);
        if (v.gid !== lastGid) { lastGid = v.gid; role.ferme(); bar = null; sfx.go(); }
        const jour = v.step >= 4, win = gagnant(v);
        quand.textContent = v.over ? 'Fin, jour' : jour ? 'Jour' : 'Nuit';
        no.textContent = v.day;
        const m = v.host ? 'Tu es le meneur' : `Meneur : ${g.nameOf(r.host)}`;
        if (qui.textContent !== m) qui.textContent = m;
        const R = v.myRole ? ROLES[v.myRole] : null;
        if (R) role.set({ role: R, plus: v.myRole === 'loup' && v.wolves.length > 1 ? `Tes complices : ${v.wolves.filter((p) => p !== g.me).map((p) => g.nameOf(p)).join(', ')}` : '' });
        const gens = v.players.map((p) => {
          const x = habitant(r, v, p, v.over);
          x.dort = !jour && !v.over;
          if (v.host) { x.fixe = false; x.dessous = v.over ? '' : ROLES[v.roles[p]].name; if (!v.over && v.roles[p] === 'loup') x.cls = 'loup'; }
          return x;
        });
        vil.maj({
          nuit: v.over ? win === 'loups' : !jour,
          titre: v.over ? VICTOIRE[win] || 'Partie terminée' : v.host ? 'Le village' : jour ? 'Le village est réveillé' : 'Le village dort…',
          sous: v.over ? 'Voici tous les rôles.' : v.host ? 'Touche quelqu\'un pour l\'éliminer, une tombe pour le ramener.' : jour ? 'Qui sont les loups-garous ?' : 'Ferme les yeux et écoute le meneur.', gens,
        }, v.host && !v.over ? (p) => { g.send({ type: 'kill', pid: p }); sfx.pop(); } : null);
        const mort = v.alive[g.me] === false;
        setText(note, v.host ? (win === 'village' ? 'Plus aucun loup : le village a gagné !' : 'Les loups sont aussi nombreux que les villageois : ils ont gagné !')
          : mort ? 'Tu es mort… Ne dis plus rien, mais tu peux suivre la partie !' : 'Tu observes la partie.');
        const k = `${v.step}:${v.over}:${v.host}`;
        if (k !== cle) {
          cle = k;
          dit.replaceChildren(h('small', null, 'À lire à voix haute'), h('b', null, NIGHT[v.step]));
          dock.replaceChildren(h('button', { class: 'btn btn-primary', onclick: () => g.send({ type: 'step' }) }, 'Étape suivante →'),
            h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Fin de partie : révéler tous les rôles', onclick: () => g.send({ type: 'reveal' }) }, 'Terminer'));
        }
        if (v.over) (bar || (bar = g.hostBar())); else bar = null;
        patchChildren(corps, v.host
          ? [v.over ? null : dit, win && !v.over ? note : null, vil.el, v.over ? bar : dock]
          : [R && !v.over ? role.el : null, !v.over && (mort || !R) ? note : null, vil.el, v.over ? bar : null]);
      },
      destroy() { if (mute) mute.destroy(); vil.destroy(); },
    };
  },
};
