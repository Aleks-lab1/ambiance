// Quiz Royal : le quiz à élimination. Tout le monde répond à la même question ; qui se trompe (ou ne répond pas) perd
// une vie, sans vie il tombe et devient un fantôme. Un fantôme mise sur un survivant : plus il mise tôt, plus ça
// rapporte. Le dernier debout gagne la manche, puis tout le monde revient en jeu pour la suivante.
// Pensé pour les vieilles télés et les mauvaises connexions : rien en temps réel, un seul petit message par joueur et
// par question, la vitesse ne compte pas, et une réponse partie à temps mais arrivée en retard (RETARD) est acceptée.
import { h, uid, seg, setText } from '../ui.js';
import { themeGrid } from '../common.js';
import { monde, modeDe, rangTetes, figures } from '../partie.js';
import { cardFor } from '../race-vue.js';
import { TV_PID, tvTimer, tvStage, tvSay, tvTurn, endScreen, cote, addScore, oups, playerOf } from './kit.js';
import { creerPerso } from '../perso.js';
import { sfx, buzz } from '../sfx.js';
import { questionSource, quizThemes, themeChoice, themesOf } from '../race-core.js';
import QUIZ from '../data/quiz.js';

const INTRO = 5000, REVELE = 7500, BILAN = 10000; // durée de chaque étape sans question (ms)
const RETARD = 1500; // après la fin du chrono, les réponses encore en route sont acceptées (ms)
const MAX_Q = 15; // au-delà, les survivants se partagent la manche
const PTS = { juste: 1, seul: 5, partage: 3, pari: 4 }; // bonne réponse, dernier debout, manche partagée, mise la plus forte

// Source de questions de chaque partie (gardée chez l'hôte, hors de l'état). Même mémoire que le Quiz : une question
// déjà posée dans l'un ne revient pas dans l'autre.
const SOURCES = new WeakMap();
const source = (s) => {
  if (!SOURCES.has(s)) SOURCES.set(s, questionSource('quiz', QUIZ, s.st));
  return SOURCES.get(s);
};

const vivants = (s) => Object.keys(s.vies).filter((p) => s.vies[p] > 0);
const presents = (room, s) => vivants(s).filter((p) => (playerOf(room, p) || {}).on);
/** Points d'une mise : le nombre d'adversaires qu'il reste à battre au survivant choisi (1 à 4). */
const valeurMise = (n) => Math.max(1, Math.min(PTS.pari, n - 1));
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const liste = (noms) => (noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] : noms[0] || '');
const coeurs = (n) => '❤️'.repeat(Math.max(0, n));

function debutManche(room, s) {
  s.manche++;
  const la = room.players.filter((p) => p.on);
  s.vies = {};
  for (const p of la.length > 1 ? la : room.players) s.vies[p.pid] = s.st.vies;
  Object.assign(s, { phase: 'intro', i: 0, q: null, answers: {}, paris: {}, res: null, bilan: null, deadline: 0, until: Date.now() + INTRO });
}
function question(s) {
  s.i++;
  Object.assign(s, { phase: 'q', q: source(s).next(), answers: {}, res: null, until: 0, deadline: Date.now() + s.st.time * 1000 });
}
/** Tous les survivants connectés ont répondu ? */
const toutLeMonde = (room, s) => presents(room, s).every((p) => s.answers[p] != null);

function reveler(room, s) {
  const bon = s.q.ans.i, joueurs = vivants(s);
  const justes = joueurs.filter((p) => s.answers[p] === bon);
  const sauves = !justes.length; // personne n'a trouvé : personne ne perd de vie
  const touches = [], tombes = [];
  for (const p of joueurs) {
    if (s.answers[p] === bon) { addScore(room, p, PTS.juste); continue; }
    oups(room, p);
    if (sauves) continue;
    s.vies[p]--;
    (s.vies[p] > 0 ? touches : tombes).push(p);
  }
  // Une mise sur un joueur qui vient de tomber est perdue : le fantôme peut miser sur un autre.
  const perdus = Object.keys(s.paris).filter((p) => tombes.includes(s.paris[p].sur));
  for (const p of perdus) delete s.paris[p];
  s.res = { bon, text: s.q.ans.text, votes: { ...s.answers }, justes, touches, tombes, sauves, perdus, fini: vivants(s).length <= 1 || s.i >= MAX_Q || !presents(room, s).length };
  s.phase = 'reveal'; s.deadline = 0; s.until = Date.now() + REVELE;
}
function finManche(room, s) {
  const gagnants = presents(room, s);
  const pts = gagnants.length > 1 ? PTS.partage : PTS.seul;
  for (const p of gagnants) addScore(room, p, pts);
  const paris = Object.keys(s.paris).filter((p) => gagnants.includes(s.paris[p].sur)).map((p) => ({ pid: p, ...s.paris[p] }));
  for (const p of paris) addScore(room, p.pid, p.pts);
  s.bilan = { gagnants, pts, paris };
  s.phase = 'fin'; s.until = Date.now() + BILAN;
}
function suivant(room, s) {
  if (s.phase === 'intro') question(s);
  else if (s.phase === 'reveal') { if (s.res.fini) finManche(room, s); else question(s); }
  else if (s.phase === 'fin') { if (s.manche >= s.st.rounds) s.phase = 'end'; else debutManche(room, s); }
  else return false;
  return true;
}

/** Remplit une zone seulement quand son contenu change (`cle`) : rien n'est recréé quand un autre joueur répond. */
function remplir(zone, cle, faire) {
  if (zone.dataset.k === cle) return;
  zone.dataset.k = cle;
  zone.replaceChildren(...[faire()].flat().filter(Boolean));
}
const MISE = (n) => `Mise sur un survivant : s'il gagne la manche, tu marques ${pluriel(valeurMise(n), 'point')}.`;

export const royalOnline = {
  id: 'royal', name: 'Quiz Royal', short: 'Une erreur et tu tombes : le dernier debout gagne', emoji: '👑', minPlayers: 2,
  tele: true, neuf: true, // style de l'accueil dans la partie (js/partie.js), aussi à la télé (.tv.neuf)
  defaults: { rounds: 3, vies: 1, time: 15, themes: [] },

  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Manches', seg([1, 3, 5].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v }))),
    h('label', { class: 'field' }, 'Vies par manche', seg([1, 2, 3].map((n) => ({ value: n, label: String(n) })), st.vies, (v) => set({ vies: v }))),
    h('label', { class: 'field' }, 'Temps par question', seg([10, 15, 20, 30].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
    h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Thème'),
      themeGrid(quizThemes(QUIZ), themeChoice(st.themes), (v) => set({ themes: themesOf(v) })))),

  init(room, st) {
    const s = { gid: uid(), st, manche: 0 };
    debutManche(room, s);
    return s;
  },
  restore(room, s) { source(s); },

  action(room, s, pid, a) {
    if (a.type === 'stop') { if (pid !== room.host || s.phase === 'end') return false; s.phase = 'end'; return true; }
    // Pas de « révéler maintenant » pendant une question : le chef ferait tomber ceux qui n'ont pas encore répondu.
    if (a.type === 'next') return pid === room.host && suivant(room, s);
    if (a.type === 'answer') {
      if (s.phase !== 'q' || !(s.vies[pid] > 0) || s.answers[pid] != null) return false;
      if (!Number.isInteger(a.v) || a.v < 0 || a.v >= s.q.pub.opts.length) return false;
      s.answers[pid] = a.v;
      if (toutLeMonde(room, s)) reveler(room, s);
      return true;
    }
    if (a.type === 'pari') {
      const ouvert = s.phase === 'q' || (s.phase === 'reveal' && !s.res.fini);
      if (!ouvert || !playerOf(room, pid) || s.vies[pid] > 0 || s.paris[pid] || typeof a.sur !== 'string' || !vivants(s).includes(a.sur)) return false;
      s.paris[pid] = { sur: a.sur, pts: valeurMise(vivants(s).length) };
      return true;
    }
    return false;
  },

  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'q') { if (now < s.deadline + RETARD) return false; reveler(room, s); return true; }
    return s.phase !== 'end' && now >= s.until ? suivant(room, s) : false;
  },

  // Arrivé pendant l'annonce de la manche : il joue. Plus tard : fantôme jusqu'à la manche suivante (il peut miser).
  onJoin(room, s, pid) { if (s.phase === 'intro' && s.vies[pid] == null) s.vies[pid] = s.st.vies; },
  onLeave(room, s) { if (s.phase === 'q' && presents(room, s).length && toutLeMonde(room, s)) reveler(room, s); },

  view(room, s, pid) {
    return {
      gid: s.gid, phase: s.phase, manche: s.manche, manches: s.st.rounds, i: s.i, viesMax: s.st.vies, time: s.st.time, deadline: s.deadline, until: s.until,
      vies: s.vies, paris: s.paris, q: s.phase === 'q' || s.phase === 'reveal' ? s.q.pub : null,
      repondu: s.phase === 'q' ? Object.keys(s.answers) : [],
      mine: s.answers[pid] != null ? s.answers[pid] : null,
      res: s.phase === 'reveal' ? s.res : null, bilan: s.phase === 'fin' ? s.bilan : null,
    };
  },

  // ---------- Téléphone (même papier que le Quiz) ----------
  mount(root, g) {
    const manche = h('span', { class: 'jn-no' }), vies = h('span', { class: 'qr-vies' }), score = h('span', { class: 'pill' });
    const head = h('div', { class: 'row jn-tete-partie' }, manche, vies, h('div', { class: 'grow' }), score);
    const jauge = h('i'), secondes = h('span', { class: 'timer-num' }); // une barre qui se vide, les secondes en gros
    const temps = h('div', { class: 'jn-temps' }, h('span', { class: 'jn-jauge' }, jauge), secondes);
    const carte = h('div'), reponses = h('div', { class: 'col' });
    const etat = h('div', { class: 'slot' }), mise = h('div', { class: 'slot' }), chef = h('div', { class: 'col host-dock' });
    const rang = rangTetes(), figs = figures({ tete: true }), status = h('p', { class: 'status-line' }); // têtes de ceux qui sont debout
    rang.el.append(status);
    const deux = cote([carte, reponses], [etat, mise, rang.el, chef]);
    const el = monde('online', head, temps, deux.el);
    root.append(el);
    let v = null, avant = null, tic = null;

    const iv = setInterval(compte, 200);
    function compte() {
      if (!v || v.phase !== 'q') return;
      const left = Math.max(0, v.deadline - g.now()), sec = Math.ceil(left / 1000), low = sec <= 5;
      jauge.style.transform = `scaleX(${Math.min(1, left / (v.time * 1000))})`;
      secondes.textContent = String(sec);
      temps.classList.toggle('low', low);
      if (low && sec > 0 && sec !== tic) { tic = sec; if (v.vies[g.me] > 0 && v.mine == null) sfx.tick(); }
    }
    const bandeau = (titre, texte, ok) => h('div', { class: 'answer-reveal' + (ok ? ' ok' : '') }, h('strong', null, titre), texte ? h('span', null, texte) : null);
    function monEtat() { // ce qui vient de m'arriver, à la révélation
      const r = v.res, moi = g.me;
      const debout = `Encore ${Object.values(v.vies).filter((n) => n > 0).length} debout.`;
      const chute = r.tombes.length ? `${liste(r.tombes.map(g.nameOf))} ${r.tombes.length > 1 ? 'tombent' : 'tombe'}. ` : '';
      if (r.sauves) return bandeau('Personne n\'a trouvé', 'Tout le monde est sauvé !', true);
      if (r.justes.includes(moi)) return bandeau('Tu restes debout !', chute + debout, true);
      if (r.touches.includes(moi)) return bandeau('💔 Raté…', `Il te reste ${pluriel(v.vies[moi], 'vie')}. ${debout}`);
      if (r.tombes.includes(moi)) return bandeau('👻 Tu tombes !', r.fini ? null : 'Te voilà fantôme : tu peux encore marquer des points.');
      return bandeau(debout, chute || 'Personne ne tombe.');
    }
    function choixMise(room) {
      const debout = room.players.filter((p) => v.vies[p.pid] > 0);
      return h('div', { class: 'jn-carte qr-mise' }, h('h3', null, '👻 Qui sera le dernier debout ?'), h('p', null, MISE(debout.length)),
        h('div', { class: 'qr-choix' }, debout.map((p) => h('button', { class: 'btn', onclick: () => { g.send({ type: 'pari', sur: p.pid }); sfx.pop(); buzz(15); } }, figs.fig(p), h('span', null, p.name)))));
    }

    return {
      update(room, vue) {
        v = vue;
        el.dataset.m = modeDe(room);
        const moi = playerOf(room, g.me), etape = [v.gid, v.manche, v.i, v.phase].join(':');
        const neuf = etape !== avant; avant = etape;
        const fini = v.phase === 'end';
        head.classList.toggle('hidden', fini); deux.seul(fini);
        temps.classList.toggle('hidden', v.phase !== 'q'); rang.el.classList.toggle('hidden', v.phase !== 'q');
        if (fini) {
          for (const z of [carte, etat, mise, chef]) remplir(z, etape, () => []);
          remplir(reponses, etape, () => endScreen(room, g));
          return;
        }
        const enVie = v.vies[g.me] > 0, debout = room.players.filter((p) => v.vies[p.pid] > 0), pari = v.paris[g.me];
        remplir(manche, v.manche + '/' + v.manches, () => ['Manche ', h('b', null, String(v.manche)), '/' + v.manches]);
        setText(vies, enVie && v.viesMax > 1 ? coeurs(v.vies[g.me]) : '');
        setText(score, '🏆 ' + (moi ? moi.score : 0));
        compte();

        remplir(carte, [v.gid, v.manche, v.i, v.phase === 'intro' || v.phase === 'fin' ? v.phase + enVie : 'q'].join(':'), () => {
          const annonce = (titre, texte) => h('div', { class: 'qcard anim qr-carte' }, h('div', { class: 'hero-emo' }, '👑'), h('div', { class: 'big' }, titre), texte ? h('p', null, texte) : null);
          if (v.phase === 'intro') {
            return annonce(`Manche ${v.manche}`, enVie ? `${pluriel(debout.length, 'joueur')} debout. ${v.viesMax > 1 ? `Tu as ${v.viesMax} vies` : 'Une erreur et tu tombes'} : reste le dernier !` : 'La manche commence sans toi : tu pourras miser sur un survivant.');
          }
          if (v.phase === 'fin') {
            const b = v.bilan, gagne = b.gagnants.includes(g.me), monPari = b.paris.find((p) => p.pid === g.me);
            return annonce(!b.gagnants.length ? 'Plus personne debout' : gagne ? (b.gagnants.length > 1 ? 'Vous restez debout !' : 'Tu es le dernier debout !') : `${liste(b.gagnants.map(g.nameOf))} ${b.gagnants.length > 1 ? 'restent' : 'reste'} debout`,
              gagne ? `+${pluriel(b.pts, 'point')}` : monPari ? `Bien misé : +${pluriel(monPari.pts, 'point')}` : null);
          }
          return cardFor('quiz', v.q);
        });

        // Réponses : refaites seulement si ma réponse, ma mise ou l'étape change.
        remplir(reponses, [etape, v.mine, enVie, v.phase === 'q' && !enVie ? !!pari + ':' + debout.length : ''].join('|'), () => {
          if (!v.q) return [];
          if (v.phase === 'q' && !enVie && !pari) return choixMise(room);
          const r = v.res;
          return h('div', { class: 'quiz-opts' + (r ? ' fini' : '') }, v.q.opts.map((o, i) => h('button', {
            class: 'quiz-opt' + (v.mine === i ? ' on' : '') + (r ? (i === r.bon ? ' good' : v.mine === i ? ' bad' : ' dim') : v.mine != null && v.mine !== i ? ' dim' : ''),
            disabled: !!r || !enVie || v.mine != null, 'data-k': i,
            onclick: () => { g.send({ type: 'answer', v: i }); sfx.pop(); buzz(15); },
          }, h('b', null, 'ABCD'[i]), o)));
        });
        remplir(etat, etape, () => (v.res ? monEtat() : []));
        remplir(mise, [v.phase, v.manche, enVie, pari ? pari.sur : '', v.phase === 'reveal' && !v.res.fini ? debout.length : ''].join('|'), () => {
          if (enVie || !v.q) return [];
          if (pari) return bandeau(`👻 Tu mises sur ${g.nameOf(pari.sur)}`, `+${pluriel(pari.pts, 'point')} si c'est le dernier debout.`);
          return v.phase === 'reveal' && !v.res.fini ? choixMise(room) : [];
        });
        if (v.phase === 'q') {
          rang.set({ players: debout }, v.repondu);
          const fantomes = room.players.length - debout.length;
          setText(status, `${v.repondu.length}/${debout.filter((p) => p.on).length} ont répondu` + (fantomes ? ` · 👻 ${fantomes}` : ''));
        }
        remplir(chef, etape + g.isHost, () => (g.isHost ? [
          v.phase === 'q' ? null : h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) },
            v.phase === 'intro' ? 'Première question →' : v.phase === 'fin' ? (v.manche >= v.manches ? '🏆 Voir le classement' : 'Manche suivante →') : v.res.fini ? 'Voir qui gagne →' : 'Question suivante →'),
          h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Terminer la partie', onclick: () => g.send({ type: 'stop' }) }, 'Terminer'),
        ] : []));

        if (neuf) {
          tic = null;
          if (v.phase === 'q') sfx.go();
          else if (v.phase === 'reveal') {
            if (v.res.justes.includes(g.me)) { sfx.ok(); buzz(40); } else if (v.res.tombes.includes(g.me)) { sfx.boom(); buzz([60, 40, 120]); } else if (v.res.touches.includes(g.me)) { sfx.bad(); buzz(80); }
          } else if (v.phase === 'fin' && v.bilan.gagnants.includes(g.me)) { sfx.fanfare(); buzz([40, 30, 80]); }
        }
      },
      destroy() { clearInterval(iv); rang.destroy(); figs.destroy(); },
    };
  },

  // ---------- Télé : la question, l'arène (qui est debout, qui est fantôme), la fin de manche ----------
  // Personnages immobiles et rien de redessiné en continu : une image ne change que quand il se passe quelque chose.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const infos = h('span', { class: 'pill' }), reste = h('span', { class: 'pill' }), tm = tvTimer(g);
    const bar = h('div', { class: 'tv-bar' }, infos, reste, h('div', { class: 'grow' }), tm.el);
    const carte = h('div'), choix = h('div'), dit = tvSay(), arene = h('div', { class: 'qr-arene' });
    const stage = tvStage(root, bar, carte, choix, dit.el, arene);
    stage.main.classList.add('qr-tv');
    const jetons = new Map(); // pid → jeton, gardé d'une mise à jour à l'autre
    let avant = null;

    function jeton(p) {
      let j = jetons.get(p.pid);
      if (!j) {
        const perso = creerPerso({ perso: p.perso, tete: true, saut: false, toucher: false, vivant: false, repos: true });
        const vies = h('span', { class: 'qr-vies' }), mises = h('span', { class: 'qr-mises' }), prenom = h('b', null, p.name);
        j = { perso, vies, mises, prenom, el: h('div', { class: 'qr-j', 'data-pid': p.pid }, h('span', { class: 'qr-tete' }, perso.el, h('span', { class: 'qr-fantome' }, '👻')), prenom, vies, mises) };
        jetons.set(p.pid, j);
        arene.append(j.el);
      }
      return j;
    }
    function peindre(room, v) {
      const la = new Set(room.players.map((p) => p.pid));
      for (const [pid, j] of jetons) if (!la.has(pid)) { j.perso.destroy(); j.el.remove(); jetons.delete(pid); }
      arene.dataset.n = room.players.length > 8 ? 'plein' : '';
      for (const p of room.players) {
        const j = jeton(p), n = v.vies[p.pid] > 0 ? v.vies[p.pid] : 0;
        const mises = Object.values(v.paris).filter((x) => x.sur === p.pid).length;
        if (j.prenom.textContent !== p.name) j.prenom.textContent = p.name;
        j.el.classList.toggle('mort', !n);
        j.el.classList.toggle('fait', v.repondu.includes(p.pid));
        j.el.classList.toggle('touche', !!v.res && v.res.touches.includes(p.pid));
        j.el.classList.toggle('parti', !p.on);
        const tv = n && v.viesMax > 1 ? coeurs(n) : '', tm2 = n && mises ? `👻 ${mises}` : '';
        if (j.tv !== tv) { j.tv = tv; setText(j.vies, tv); }
        if (j.tm !== tm2) { j.tm = tm2; setText(j.mises, tm2); }
      }
    }
    function phrase(v) {
      const r = v.res;
      if (v.phase !== 'reveal') return '';
      if (r.sauves) return '🍀 Personne n\'a trouvé : tout le monde est sauvé !';
      if (r.tombes.length > 4) return `👻 ${r.tombes.length} joueurs tombent d'un coup !`;
      if (r.tombes.length) return `👻 ${liste(r.tombes.map(g.nameOf))} ${r.tombes.length > 1 ? 'tombent' : 'tombe'} !`;
      return r.touches.length ? `💔 ${r.touches.length > 1 ? r.touches.length + ' joueurs perdent' : g.nameOf(r.touches[0]) + ' perd'} une vie` : 'Personne ne tombe !';
    }

    return {
      update(room, v) {
        if (stage.end(room, v.phase === 'end')) { tm.set(0); avant = null; return; }
        const etape = [v.gid, v.manche, v.i, v.phase].join(':'), neuf = etape !== avant; avant = etape;
        const debout = Object.values(v.vies).filter((n) => n > 0).length;
        setText(infos, `👑 Manche ${v.manche}/${v.manches}` + (v.q ? ` · Question ${v.i}` : ''));
        setText(reste, `👥 ${debout} debout`);
        tm.set(v.phase === 'q' ? v.deadline : 0);
        peindre(room, v);
        remplir(carte, [v.gid, v.manche, v.i, v.q ? 'q' : v.phase].join(':'), () => {
          if (v.phase === 'intro') {
            return h('div', { class: 'tv-card' }, h('div', { class: 'kicker' }, `${pluriel(debout, 'joueur')} debout`), h('div', { class: 'q' }, `👑 Manche ${v.manche}`),
              h('div', { class: 'qr-regle' }, v.viesMax > 1 ? `${v.viesMax} vies chacun : le dernier debout gagne !` : 'Une erreur et tu tombes : le dernier debout gagne !'));
          }
          if (v.phase === 'fin') {
            const b = v.bilan;
            const paris = b.paris.length ? h('div', { class: 'tv-results' }, b.paris.map((p) => h('span', { class: 'tv-res ok' }, `👻 ${g.nameOf(p.pid)} a bien misé +${p.pts}`))) : null;
            if (b.gagnants.length === 1) return [h('div', { class: 'qr-gagnant' }, tvTurn('👑', g.nameOf(b.gagnants[0]), `remporte la manche ${v.manche} : +${pluriel(b.pts, 'point')}`, playerOf(room, b.gagnants[0]))), paris];
            return [h('h1', { class: 'center' }, b.gagnants.length ? `👑 ${liste(b.gagnants.map(g.nameOf))} se partagent la manche !` : 'Plus personne debout'), paris];
          }
          return h('div', { class: 'tv-card' }, h('div', { class: 'kicker' }, v.q.theme), h('div', { class: 'q' }, v.q.q));
        });
        remplir(choix, v.q ? [v.gid, v.manche, v.i].join(':') : '', () => (v.q ? h('div', { class: 'tv-opts' }, v.q.opts.map((o, i) => h('div', { class: 'tv-opt c' + i, 'data-k': i }, h('b', null, 'ABCD'[i]), h('span', { class: 't' }, o), h('span', { class: 'who' })))) : []));
        choix.querySelectorAll('.tv-opt').forEach((el, i) => {
          const r = v.res;
          el.classList.toggle('good', !!r && i === r.bon);
          el.classList.toggle('dim', !!r && i !== r.bon);
          const n = r ? Object.values(r.votes).filter((x) => x === i).length : 0; // qui a eu faux se voit dans l'arène
          setText(el.querySelector('.who'), n ? `👥 ${n}` : '');
        });
        dit.set(phrase(v));
        if (neuf) { if (v.phase === 'q') sfx.go(); else if (v.phase === 'reveal') { if (v.res.tombes.length) sfx.boom(); else sfx.ok(); } else if (v.phase === 'fin' && v.bilan.gagnants.length) sfx.fanfare(); }
      },
      destroy() { tm.stop(); for (const j of jetons.values()) j.perso.destroy(); },
    };
  },
};
