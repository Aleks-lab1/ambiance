// Quiz Royal : le quiz à élimination. Tout le monde répond à la même question ; qui se trompe (ou ne répond pas) perd
// une vie, sans vie il tombe et devient un fantôme. Un fantôme mise sur un survivant : plus il mise tôt, plus ça
// rapporte. Le dernier debout gagne la manche, puis tout le monde revient en jeu pour la suivante.
// Pensé pour les vieilles télés et les mauvaises connexions : rien en temps réel, un seul petit message par joueur et
// par question, la vitesse ne compte pas, et une réponse partie à temps mais arrivée en retard (RETARD) est acceptée.
import { h, uid, seg, setText } from '../ui.js';
import { gameColors } from '../themes.js';
import { themeGrid } from '../common.js';
import { TV_PID, tvTimer, tvStage, tvSay, tvTurn, timerPill, endScreen, cote, addScore, oups, playerOf } from './kit.js';
import { creerPerso } from '../perso.js';
import { sfx, buzz } from '../sfx.js';
import { questionSource, quizThemes, themeChoice, themesOf } from '../race-core.js';
import QUIZ from '../data/quiz.js';

const COULEURS = ['#5e35d6', '#e0407f'];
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
const style = () => { const [a, b] = gameColors('royal', COULEURS); return { '--g1': a, '--g2': b }; };
const MISE = (n) => `Mise sur un survivant : s'il gagne la manche, tu marques ${pluriel(valeurMise(n), 'point')}.`;

export const royalOnline = {
  id: 'royal', name: 'Quiz Royal', short: 'Une erreur et tu tombes : le dernier debout gagne', emoji: '👑', minPlayers: 2,
  tele: true,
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
      gid: s.gid, phase: s.phase, manche: s.manche, manches: s.st.rounds, i: s.i, viesMax: s.st.vies, deadline: s.deadline, until: s.until,
      vies: s.vies, paris: s.paris, q: s.phase === 'q' || s.phase === 'reveal' ? s.q.pub : null,
      repondu: s.phase === 'q' ? Object.keys(s.answers) : [],
      mine: s.answers[pid] != null ? s.answers[pid] : null,
      res: s.phase === 'reveal' ? s.res : null, bilan: s.phase === 'fin' ? s.bilan : null,
    };
  },

  // ---------- Téléphone ----------
  mount(root, g) {
    const infos = h('span', { class: 'pill' }), score = h('span', { class: 'pill' }), timer = timerPill(g);
    const head = h('div', { class: 'row qr-head' }, infos, h('div', { class: 'grow' }), score, timer.el);
    const carte = h('div'), reponses = h('div', { class: 'col' });
    const etat = h('div', { class: 'slot' }), mise = h('div', { class: 'slot' }), places = h('div', { class: 'qr-puces' }), chef = h('div', { class: 'col host-dock' });
    const deux = cote([carte, reponses], [etat, mise, places, chef]);
    root.append(head, deux.el);
    let avant = null;

    const bandeau = (ton, titre, texte) => h('div', { class: 'qr-etat ' + ton }, h('b', null, titre), texte ? h('span', null, texte) : null);
    function monEtat(v) { // ce qui vient de m'arriver, à la révélation
      const r = v.res, moi = g.me;
      const reste = Object.values(v.vies).filter((n) => n > 0).length;
      const suite = r.tombes.length ? `${liste(r.tombes.map(g.nameOf))} ${r.tombes.length > 1 ? 'tombent' : 'tombe'}. ` : '';
      const debout = `Encore ${reste} debout.`;
      if (r.sauves) return bandeau('sauf', '🍀 Personne n\'a trouvé', 'Tout le monde est sauvé !');
      if (r.justes.includes(moi)) return bandeau('ok', '✅ Tu restes debout !', suite + debout);
      if (r.touches.includes(moi)) return bandeau('ko', '💔 Raté !', `Il te reste ${pluriel(v.vies[moi], 'vie')}. ${debout}`);
      if (r.tombes.includes(moi)) return bandeau('ko', '👻 Tu tombes !', r.fini ? null : 'Te voilà fantôme : tu peux encore marquer des points.');
      return bandeau('', `👻 ${debout}`, r.tombes.length ? suite : 'Personne ne tombe.');
    }
    function choixMise(v) {
      const debout = Object.keys(v.vies).filter((p) => v.vies[p] > 0);
      return h('div', { class: 'panel qr-mise' }, h('h3', null, '👻 Qui sera le dernier debout ?'), h('p', { class: 'muted small' }, MISE(debout.length)),
        h('div', { class: 'qr-choix' }, debout.map((p) => h('button', { class: 'btn btn-soft', onclick: () => { g.send({ type: 'pari', sur: p }); sfx.pop(); buzz(15); } }, g.nameOf(p)))));
    }

    return {
      update(room, v) {
        const moi = playerOf(room, g.me), etape = [v.gid, v.manche, v.i, v.phase].join(':');
        const neuf = etape !== avant; avant = etape;
        if (v.phase === 'end') {
          timer.set(0); head.classList.add('hidden'); deux.seul(true);
          remplir(carte, etape, () => []); remplir(etat, etape, () => []); remplir(mise, etape, () => []); remplir(places, etape, () => []); remplir(chef, etape, () => []);
          remplir(reponses, etape, () => endScreen(room, g));
          return;
        }
        head.classList.remove('hidden'); deux.seul(false);
        const enVie = v.vies[g.me] > 0, debout = Object.keys(v.vies).filter((p) => v.vies[p] > 0), pari = v.paris[g.me];
        setText(infos, `👑 Manche ${v.manche}/${v.manches}` + (enVie && v.viesMax > 1 ? ' · ' + coeurs(v.vies[g.me]) : ''));
        setText(score, '🏆 ' + (moi ? moi.score : 0));
        timer.set(v.phase === 'q' ? v.deadline : 0);

        remplir(carte, [v.gid, v.manche, v.i, v.phase === 'intro' || v.phase === 'fin' ? v.phase : 'q'].join(':'), () => {
          if (v.phase === 'intro') {
            return h('div', { class: 'qcard anim qr-carte', style: style() }, h('div', { class: 'hero-emo' }, '👑'), h('div', { class: 'big' }, `Manche ${v.manche}`),
              h('p', null, enVie ? `${pluriel(debout.length, 'joueur')} debout. ${v.viesMax > 1 ? `Tu as ${v.viesMax} vies` : 'Une erreur et tu tombes'} : reste le dernier !` : 'La manche commence sans toi : tu pourras miser sur un survivant.'));
          }
          if (v.phase === 'fin') {
            const b = v.bilan, gagne = b.gagnants.includes(g.me), monPari = b.paris.find((p) => p.pid === g.me);
            const titre = !b.gagnants.length ? 'Plus personne debout' : gagne ? (b.gagnants.length > 1 ? 'Vous restez debout !' : 'Tu es le dernier debout !') : `${liste(b.gagnants.map(g.nameOf))} ${b.gagnants.length > 1 ? 'restent' : 'reste'} debout`;
            return h('div', { class: 'qcard anim qr-carte', style: style() }, h('div', { class: 'hero-emo' }, '👑'), h('div', { class: 'big' }, titre),
              gagne ? h('p', null, `+${pluriel(b.pts, 'point')}`) : monPari ? h('p', null, `👻 Bien misé : +${pluriel(monPari.pts, 'point')}`) : null);
          }
          return h('div', { class: 'qcard anim qr-carte', style: style() }, h('span', { class: 'badge lvl' }, v.q.theme), h('div', { class: 'big qr-q' }, v.q.q));
        });

        // Réponses : refaites seulement si ma réponse, ma mise ou l'étape change.
        remplir(reponses, [etape, v.mine, enVie, v.phase === 'q' && !enVie ? !!pari + ':' + debout.length : ''].join('|'), () => {
          if (!v.q) return [];
          if (v.phase === 'q' && !enVie && !pari) return choixMise(v);
          const r = v.res;
          return [
            h('div', { class: 'quiz-opts' + (r ? ' fini' : '') }, v.q.opts.map((o, i) => h('button', {
              class: 'quiz-opt' + (v.mine === i ? ' on' : '') + (r ? (i === r.bon ? ' good' : v.mine === i ? ' bad' : ' dim') : v.mine != null && v.mine !== i ? ' dim' : ''),
              disabled: !!r || !enVie || v.mine != null,
              onclick: () => { g.send({ type: 'answer', v: i }); sfx.pop(); buzz(15); },
            }, h('b', null, 'ABCD'[i]), o))),
            !r && v.mine != null ? h('p', { class: 'muted small center' }, 'Réponse enregistrée 🔒') : null,
          ];
        });
        remplir(etat, etape, () => (v.res ? monEtat(v) : []));
        remplir(mise, [v.phase, v.manche, enVie, pari ? pari.sur : '', v.phase === 'reveal' && !v.res.fini ? debout.length : ''].join('|'), () => {
          if (enVie || !v.q) return [];
          if (pari) return h('div', { class: 'qr-etat' }, h('b', null, `👻 Tu mises sur ${g.nameOf(pari.sur)}`), h('span', null, `+${pluriel(pari.pts, 'point')} si c'est le dernier debout.`));
          return v.phase === 'reveal' && !v.res.fini ? choixMise(v) : [];
        });
        // Qui est encore debout (et a répondu) : visible aussi sans télé.
        remplir(places, JSON.stringify([v.phase, v.vies, v.repondu, room.players.map((p) => [p.name, p.on])]), () => (v.q ? room.players.map((p) => {
          const n = v.vies[p.pid] > 0 ? v.vies[p.pid] : 0;
          return h('span', { class: 'qr-puce' + (n ? '' : ' mort') + (v.repondu.includes(p.pid) ? ' fait' : ''), style: p.on ? null : { opacity: '.5' } },
            (n ? '' : '👻 ') + p.name + (n && v.viesMax > 1 ? ' ' + n : ''), n && v.viesMax > 1 ? '❤️' : null);
        }) : []));
        remplir(chef, etape + g.isHost, () => (g.isHost ? [
          v.phase === 'q' ? null : h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) },
            v.phase === 'intro' ? 'Première question →' : v.phase === 'fin' ? (v.manche >= v.manches ? '🏆 Voir le classement' : 'Manche suivante →') : v.res.fini ? 'Voir qui gagne →' : 'Question suivante →'),
          h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'stop' }) }, '🏁 Terminer la partie'),
        ] : []));

        if (neuf) {
          if (v.phase === 'q') sfx.go();
          else if (v.phase === 'reveal') {
            if (v.res.justes.includes(g.me)) { sfx.ok(); buzz(40); } else if (v.res.tombes.includes(g.me)) { sfx.boom(); buzz([60, 40, 120]); } else if (v.res.touches.includes(g.me)) { sfx.bad(); buzz(80); }
          } else if (v.phase === 'fin' && v.bilan.gagnants.includes(g.me)) { sfx.fanfare(); buzz([40, 30, 80]); }
        }
      },
      destroy() { timer.stop(); },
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
            return h('div', { class: 'tv-card', style: style() }, h('div', { class: 'kicker' }, `${pluriel(debout, 'joueur')} debout`), h('div', { class: 'q' }, `👑 Manche ${v.manche}`),
              h('div', { class: 'qr-regle' }, v.viesMax > 1 ? `${v.viesMax} vies chacun : le dernier debout gagne !` : 'Une erreur et tu tombes : le dernier debout gagne !'));
          }
          if (v.phase === 'fin') {
            const b = v.bilan;
            const paris = b.paris.length ? h('div', { class: 'tv-results' }, b.paris.map((p) => h('span', { class: 'tv-res ok' }, `👻 ${g.nameOf(p.pid)} a bien misé +${p.pts}`))) : null;
            if (b.gagnants.length === 1) return [h('div', { class: 'qr-gagnant' }, tvTurn('👑', g.nameOf(b.gagnants[0]), `remporte la manche ${v.manche} : +${pluriel(b.pts, 'point')}`, playerOf(room, b.gagnants[0]))), paris];
            return [h('h1', { class: 'center' }, b.gagnants.length ? `👑 ${liste(b.gagnants.map(g.nameOf))} se partagent la manche !` : 'Plus personne debout'), paris];
          }
          return h('div', { class: 'tv-card', style: style() }, h('div', { class: 'kicker' }, v.q.theme), h('div', { class: 'q' }, v.q.q));
        });
        remplir(choix, v.q ? [v.gid, v.manche, v.i].join(':') : '', () => (v.q ? h('div', { class: 'tv-opts' }, v.q.opts.map((o, i) => h('div', { class: 'tv-opt c' + i }, h('b', null, 'ABCD'[i]), h('span', { class: 't' }, o), h('span', { class: 'who' })))) : []));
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
