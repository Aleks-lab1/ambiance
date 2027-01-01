// La course des radeaux (TV Mode et Online) : le radeau 3D en 2D, vu de dessus, en course. Une ligne de course par
// équipe (colonnes côte à côte sur la télé, chacune suit son radeau). Chaque joueur est un hippo sur le bord de son
// radeau : il glisse autour (gauche / droite) et pète en maintenant son bouton pour pousser le radeau ; ses fesses
// rougissent (jauge). Piques touchées = le radeau éclate et revient au dernier point de passage. Le premier à franchir
// la ligne d'arrivée gagne ; les autres ont encore un moment pour finir, puis podium des équipes.
// Avant la course, le chef forme les équipes sur son téléphone (nombre d'équipes, qui va où, « Mélanger au hasard ») ;
// et choisit le parcours (js/radeaux-parcours.js, ou « Au hasard ») ; les autres voient. Équipes et parcours restent pour « Rejouer ».
// Jeu en temps réel : l'appareil hôte fait tourner la partie et appelle frame() à chaque image (physique à pas fixe,
// js/radeaux-core.js) ; les téléphones envoient leurs commandes, et reçoivent leur jauge en message privé.
// - TV Mode (room.tvHost) : la télé est l'hôte, elle dessine toutes les colonnes ; les téléphones ne sont que des
//   manettes (on regarde la télé).
// - Online (sans télé) : le téléphone du chef (l'hôte) fait tourner la course et envoie le monde aux autres téléphones
//   (flux : paquetMonde, 20 fois par seconde en direct, 10 par le relais) ; chaque téléphone dessine SON radeau en grand
//   derrière la manette (lecteurMonde : lissé entre deux paquets), puis toutes les colonnes une fois arrivé. L'hôte dessine
//   son monde directement (g.partieLocale()). Une télé branchée sur le salon reçoit aussi le flux (toutes les lignes).
// Sons : ceux du radeau 3D (js/radeau/audio.js : pets des fichiers de l'utilisateur, plouf, chocs ; musique sur la télé).
import { h, setText, shuffle, seg, modal } from '../ui.js';
import { icon } from '../icons.js';
import { sfx, buzz } from '../sfx.js';
import { podium } from '../podium.js';
import { activePids, addScore, predictionActive, TV_PID, tvSay } from './kit.js';
import { modeDe, monde as papier } from '../partie.js';
import { REGLAGES, course, creerMonde, pasRadeau, avancee, equipesPossibles, equipesParDefaut, repartir, hippoDe,
  paquetMonde, paquetLigne, brefLigne, lecteurMonde, predicteurRadeau, memeParcours } from '../radeaux-core.js';
import { PARCOURS, PARCOURS_DEFAUT, NIVEAUX, parcoursDe, parcoursConnu, choixValide, auHasard } from '../radeaux-parcours.js';
import { createPiste, EQUIPES, temps2, dessinerHippo, planParcours } from '../radeaux-art.js';
import { CONFIG as C3D } from '../radeau/config.js';
import { couleurJauge, teteHippo } from '../radeau/hippos.js';
import { manette } from './manette.js';

const READY = 3.2;   // compte à rebours (3, 2, 1, Partez !) : on peut déjà glisser, pas péter
const FIN = 2.5;     // tous arrivés : encore 2,5 s avant le podium
const MAXJ = REGLAGES.joueurs.max; // 4 hippos par radeau
const HIPPOS = C3D.personnages.hippos;
const PAS = REGLAGES.pas;
// Flux du monde (Online, télés branchées sur le salon) : un paquet toutes les 1/20 s en direct, 1/10 s par le relais
// (serveurs publics : moins de messages).
const FLUX = { direct: 1 / 20, relais: 1 / 10 };

const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const ordinal = (n) => (n === 1 ? '1re' : `${n}e`);
const isChef = (room, pid) => room.host === pid;

/** Nom d'une équipe : le prénom du joueur s'il est seul sur son radeau (et qu'il y a plusieurs radeaux), sinon sa couleur. */
const titreEquipe = (room, eq, k, n) => (eq.length === 1 && n > 1 ? nameOf(room, eq[0]) : `Équipe ${EQUIPES[k].nom}`);
const equipeDe = (s, pid) => s.equipes.findIndex((e) => e.includes(pid));

/** Sons des parcours fous : rebondisseur, tremplin, portail. */
const sonFou = (k) => { if (k === 'boing') sfx.boing(); else if (k === 'saut') sfx.swoosh(); else if (k === 'portail') sfx.pop(); };
const PAS_A_JOUR = '✨ Ton appli n\'est pas à jour : elle va se recharger. Sinon, ferme-la et rouvre-la.';
/** Pastille du compte à rebours : le parcours qui commence (« Au hasard » : on le découvre là). */
const pret = (v) => `Prépare-toi… · ${motParcours(v.parcours).nom}`;
/** Le choix du chef en mots : { nom, detail }. */
const motParcours = (id) => { if (id === 'hasard') return { nom: 'Au hasard', detail: 'Surprise au départ' }; if (!parcoursConnu(id)) return { nom: 'Nouveau parcours', detail: 'Ton appli n\'est pas à jour' }; const p = parcoursDe(id); return { nom: p.nom, detail: `${NIVEAUX[p.niveau]} · ${p.mot}` }; };
/** Le plan du parcours (ou un dé pour « Au hasard »). */
function plan(id) {
  const el = h('span', { class: 'rdx-plan' + (id === 'hasard' ? ' hasard' : ''), 'aria-hidden': 'true' });
  if (id === 'hasard' || !parcoursConnu(id)) el.append(icon('dice-five')); else el.innerHTML = planParcours(id); // dessin fait ici, à partir de nos nombres (aucun texte du réseau)
  return el;
}

/** Équipes rangées : joueurs encore là, au plus 4 par radeau, les nouveaux dans l'équipe la moins remplie. */
function ranger(room, s) {
  const on = activePids(room).slice(0, MAXJ * 4);
  const pris = new Set();
  s.equipes = s.equipes.map((e) => e.filter((p) => on.includes(p) && !pris.has(p) && pris.add(p)).slice(0, MAXJ));
  for (const p of on) {
    if (pris.has(p)) continue;
    const libre = s.equipes.filter((e) => e.length < MAXJ).sort((a, b) => a.length - b.length)[0];
    if (libre) { libre.push(p); pris.add(p); }
  }
  // Nombre d'équipes encore possible avec ce nombre de joueurs ?
  const possibles = equipesPossibles(Math.max(1, on.length));
  if (!possibles.includes(s.equipes.length)) s.equipes = repartir(s.equipes.flat(), equipesParDefaut(on.length));
}

function lancer(room, s) {
  s.equipes = s.equipes.filter((e) => e.length);
  // Gardées pour « Rejouer » : dans les réglages de la partie (room.game.settings, repris par lobby:restart).
  const garde = s.equipes.map((e) => e.slice());
  s.st.equipes = garde;
  // « Au hasard » : tiré maintenant, jamais le parcours de la course d'avant.
  const parcours = s.choix === 'hasard' ? auHasard(s.st.avant) : s.choix;
  s.st.parcours = s.choix; s.st.avant = parcours;
  if (room.game && room.game.settings) Object.assign(room.game.settings, { equipes: garde.map((e) => e.slice()), parcours: s.choix, avant: parcours });
  s.world = creerMonde(s.equipes, parcours);
  s.input = {}; s.jauge = {}; s.evLu = 0; s.places = s.equipes.map(() => 0); s.arrives = 0; s.limit = null; s.results = null;
  s.flux = { d: -1e9, r: -1e9, q: s.flux ? s.flux.q : 0 };
  s.phase = 'ready'; s.until = READY;
  for (const e of s.equipes) for (const p of e) tell(s, p, '', '');
  say(s, '');
}

function finir(room, s) {
  const w = s.world;
  // Classement : les arrivés dans l'ordre, puis les autres selon leur avancée.
  const c = course(w.parcours), reste = w.lanes.filter((l) => l.fin == null).sort((a, b) => avancee(b, c) - avancee(a, c));
  let n = s.arrives;
  for (const l of reste) s.places[l.k] = ++n;
  s.results = w.lanes.map((l) => ({ k: l.k, place: s.places[l.k], fin: l.fin, pct: Math.round(avancee(l, c) * 100), cp: l.cp, morts: l.morts, pids: s.equipes[l.k] }))
    .sort((a, b) => a.place - b.place);
  // Points (pour le classement du salon) : 3, 2, 1 à chaque joueur des 3 premières équipes, s'il y a plusieurs radeaux.
  if (w.lanes.length > 1) for (const r of s.results) { const pts = [3, 2, 1][r.place - 1] || 0; if (pts && (r.fin != null || r.pct > 0)) for (const p of r.pids) addScore(room, p, pts); }
  s.phase = 'end';
}

/**
 * Flux du monde vers les autres appareils (Online : chaque téléphone dessine sa course ; et télés branchées sur le
 * salon). En TV Mode, les téléphones regardent la télé : rien ne leur est envoyé. Chaque joueur reçoit SA ligne en
 * entier et les autres en bref (barre d'avancée) ; toutes en entier s'il n'est dans aucune équipe ou une fois arrivé.
 * Les appareils en direct reçoivent un paquet toutes les FLUX.direct s, ceux qui passent par le relais moins souvent.
 */
function envoyerFlux(room, s, api) {
  if (!api || !api.flux) return;
  const w = s.world, f = s.flux || (s.flux = { d: -1e9, r: -1e9, q: 0 });
  const teles = api.teles ? api.teles() : [];
  const joueurs = (room.tvHost ? [] : activePids(room)).filter((pid) => !api.distant || api.distant(pid));
  if (!teles.length && !joueurs.length) return;
  let nbRelais = 0;
  for (const pid of teles) if (api.rapide && !api.rapide(pid)) nbRelais++;
  for (const pid of joueurs) if (api.rapide && !api.rapide(pid)) nbRelais++;
  const pasRelais = nbRelais >= 2 ? 1 / 7 : FLUX.relais;
  const d = w.t - f.d >= FLUX.direct - 1e-6, r = w.t - f.r >= pasRelais - 1e-6;
  if (!d && !r) return;
  if (d) f.d = w.t;
  if (r) f.r = w.t;
  let pleines = null, breves = null;
  const envoi = (pid, voir) => {
    if (!((api.rapide ? api.rapide(pid) : true) ? d : r)) return;
    if (!pleines) { pleines = w.lanes.map(paquetLigne); breves = w.lanes.map(brefLigne); }
    f.q++;
    const msg = { t: 'rdx-w', gid: s.gid, q: f.q, m: paquetMonde(w, voir, pleines, breves) };
    // Accusé de réception de la dernière commande reçue de ce joueur et depuis combien de temps du monde : son téléphone s'en sert
    // pour prédire son radeau (rien pour une télé). Un téléphone d'une ancienne version l'ignore.
    const inp = s.input[pid];
    if (inp && inp.q != null) msg.a = { q: inp.q, d: Math.round(Math.max(0, w.t - inp.at) * 1000) / 1000 };
    api.flux(pid, msg);
  };
  for (const pid of teles) envoi(pid, null);
  for (const pid of joueurs) {
    const k = equipeDe(s, pid), l = k >= 0 ? w.lanes[k] : null;
    envoi(pid, l && l.fin == null ? k : null);
  }
}

export const radeauxOnline = {
  id: 'radeaux', name: 'La course des radeaux', short: 'En équipe sur un radeau : pétez pour avancer, évitez les piques, arrivez les premiers !', emoji: '🛶',
  // tele : pensé pour la télé (groupe « Spécial télé » dans le salon du TV Mode), mais jouable aussi en ligne sans télé.
  minPlayers: 1, tele: true, neuf: true,
  defaults: {},

  init(room, st) {
    const s = { gid: Math.random().toString(36).slice(2, 8), st: { ...st }, phase: 'equipes', choix: choixValide(st.parcours) ? st.parcours : PARCOURS_DEFAUT, equipes: [], world: null, input: {}, mseq: 0, msg: {}, jauge: {} };
    const on = activePids(room);
    // « Rejouer » : on reprend les équipes de la course d'avant (sans les absents, avec les nouveaux).
    if (Array.isArray(st.equipes) && st.equipes.length) s.equipes = st.equipes.map((e) => (Array.isArray(e) ? e.filter((p) => typeof p === 'string') : []));
    else s.equipes = repartir(on, equipesParDefaut(on.length));
    ranger(room, s);
    return s;
  },

  action(room, s, pid, a) {
    if (!a || typeof a !== 'object') return false;
    if (a.type === 'c') {
      // Commandes d'un joueur : x (glisse, −1…1), p (bouton « Péter » tenu), n (nombre d'appuis : un appui court entre deux
      // pas de physique compte quand même).
      if (!s.world || equipeDe(s, pid) < 0) return false;
      const x = Math.max(-1, Math.min(1, Number(a.x) || 0)), n = Math.max(0, Math.min(1e6, Math.floor(Number(a.n) || 0)));
      // q : numéro d'envoi. Par le canal rapide, les messages peuvent arriver dans le désordre : un plus ancien
      // que le dernier reçu est ignoré (sinon un « Péter » déjà relâché reviendrait).
      const q = Number(a.q), avant = s.input[pid];
      if (Number.isFinite(q) && avant && avant.q != null && q <= avant.q && q > avant.q - 1e7) return false;
      s.input[pid] = { x, p: !!a.p, n: Math.max(n, avant && avant.n || 0), at: s.world.t, q: Number.isFinite(q) ? q : null };
      return false;
    }
    if (s.phase !== 'equipes' || !isChef(room, pid)) return false;
    const on = activePids(room);
    if (a.type === 'nb') {
      const k = Math.floor(Number(a.n));
      if (!equipesPossibles(on.length).includes(k)) return false;
      s.equipes = repartir(s.equipes.flat().concat(on.filter((p) => !s.equipes.flat().includes(p))), k);
      ranger(room, s);
      return true;
    }
    if (a.type === 'move') {
      const from = equipeDe(s, a.pid);
      if (from < 0 || s.equipes.length < 2) return false;
      // Il passe dans l'équipe suivante qui a de la place.
      for (let d = 1; d < s.equipes.length; d++) {
        const to = (from + d) % s.equipes.length;
        if (s.equipes[to].length >= MAXJ) continue;
        s.equipes[from] = s.equipes[from].filter((p) => p !== a.pid);
        s.equipes[to].push(a.pid);
        return true;
      }
      return false;
    }
    if (a.type === 'parcours') {
      if (!choixValide(a.id) || a.id === s.choix) return false;
      s.choix = a.id;
      return true;
    }
    if (a.type === 'mix') {
      s.equipes = repartir(shuffle(s.equipes.flat()), s.equipes.length);
      return true;
    }
    if (a.type === 'go') {
      ranger(room, s);
      if (s.equipes.some((e) => !e.length) || !s.equipes.length) return false;
      lancer(room, s);
      return true;
    }
    return false;
  },

  frame(room, s, dt, api) {
    const w = s.world;
    if (!w || s.phase === 'end' || s.phase === 'equipes') return false;
    let change = false;
    const go = s.phase === 'course';
    const vide = { x: 0, pete: false, appuis: 0 }, cmdObj = { x: 0, pete: false, appuis: 0 };
    const cmd = (pid) => {
      const k = s.input[pid];
      if (!k) return vide;
      const frais = w.t - k.at < REGLAGES.stale;
      cmdObj.x = frais ? k.x : 0; cmdObj.pete = frais && k.p; cmdObj.appuis = k.n;
      return cmdObj;
    };
    w.acc += dt;
    let n = 0;
    while (w.acc >= PAS && n < 5) {
      w.acc -= PAS; n++;
      for (const l of w.lanes) pasRadeau(w, l, PAS, cmd, go);
      w.t += PAS;
    }
    if (n >= 5) w.acc = 0;
    envoyerFlux(room, s, api);
    // Événements de la course (éclatements, points, arrivées) : messages aux téléphones de l'équipe.
    for (const e of w.ev) {
      if (e.n <= s.evLu) continue;
      s.evLu = e.n;
      const l = w.lanes[e.lane], eq = s.equipes[e.lane] || [];
      if (e.k === 'boom') { for (const p of eq) tell(s, p, l.cp ? `💥 Éclaté ! Retour au point ${l.cp}.` : '💥 Éclaté ! Retour au départ.', 'bad'); change = true; }
      else if (e.k === 'point') { for (const p of eq) tell(s, p, `✅ Point de passage ${e.f} / ${course(w.parcours).points.length} !`, 'good'); change = true; }
      else if (e.k === 'arrivee') {
        s.places[e.lane] = ++s.arrives;
        for (const p of eq) tell(s, p, `🏁 Arrivés ${ordinal(s.places[e.lane])} en ${temps2(l.fin)} !`, 'good');
        if (s.arrives === 1) {
          say(s, `🏁 ${titreEquipe(room, eq, e.lane, w.lanes.length)} arrive en premier !`);
          s.limit = w.t + (w.lanes.length > 1 ? course(w.parcours).apres : FIN);
        }
        if (s.arrives === w.lanes.length) s.limit = Math.min(s.limit, w.t + FIN);
        change = true;
      }
    }
    // Jauges : envoyées en TV Mode (les téléphones n'y reçoivent pas rdx-w) ; en Online, la jauge est déjà dans rdx-w
    // (et lue directement chez l'hôte), on n'envoie rdx séparément que lors d'un passage à « bloqué ».
    if (api && api.sendTo) {
      for (const l of w.lanes) for (const j of l.joueurs) {
        const q = Math.round(j.rouge * 12) + (j.bloque ? 100 : 0);
        const prev = s.jauge[j.pid];
        if (prev !== q) {
          s.jauge[j.pid] = q;
          const bloqueChange = (prev >= 100) !== j.bloque;
          if (room.tvHost || bloqueChange) api.sendTo(j.pid, { t: 'rdx', gid: s.gid, j: Math.round(j.rouge * 12) / 12, b: j.bloque ? 1 : 0 });
        }
      }
    }
    if (s.phase === 'ready' && w.t >= s.until) {
      s.phase = 'course'; w.goAt = w.t;
      say(s, 'Partez !');
      return true;
    }
    if (s.phase === 'course' && ((s.limit != null && w.t >= s.limit) || w.t - w.goAt >= REGLAGES.max)) { finir(room, s); return true; }
    return change;
  },

  onJoin(room, s, pid) {
    if (s.phase === 'equipes') ranger(room, s);
  },
  onLeave(room, s, pid) {
    if (s.phase === 'equipes') {
      // Un radeau laissé vide par celui qui part disparaît (sinon « C'est parti ! » resterait grisé).
      s.equipes = s.equipes.map((e) => e.filter((p) => p !== pid));
      if (s.equipes.some((e) => e.length)) s.equipes = s.equipes.filter((e) => e.length);
      ranger(room, s);
      return;
    }
    // En course : son hippo reste sur le radeau et ne bouge plus.
    delete s.input[pid];
  },

  view(room, s, pid) {
    const n = s.equipes.length;
    const equipes = s.equipes.map((e, k) => ({ k, titre: titreEquipe(room, e, k, n), couleur: k, joueurs: e.map((p, i) => ({ pid: p, nom: nameOf(room, p), hippo: hippoDe(k, i) })) }));
    // tele : on joue avec une télé (TV Mode) ; sinon chaque téléphone dessine la course (temps until et limit : ceux du monde).
    const v = { gid: s.gid, tele: !!room.tvHost, phase: s.phase, equipes, nb: equipesPossibles(Math.max(1, activePids(room).length)), say: s.say || null,
      choix: s.choix || PARCOURS_DEFAUT, parcours: s.world ? parcoursDe(s.world.parcours).id : null, sig: s.world || s.choix !== 'hasard' ? course(s.world ? s.world.parcours : s.choix).sig : null,
      until: s.until != null ? s.until : null, limit: s.limit != null ? s.limit : null, places: s.places || [] };
    if (s.results) v.results = s.results.map((r) => ({ k: r.k, place: r.place, fin: r.fin, pct: r.pct, cp: r.cp, morts: r.morts }));
    if (pid === TV_PID) {
      // La télé du TV Mode lit le monde directement (sans copie, il change à chaque image) : rien de secret dans ce jeu.
      // Une télé branchée sur un salon Online le reçoit ici à chaque vue, puis par le flux (onMessage de tvMount).
      return { ...v, world: s.world };
    }
    const k = equipeDe(s, pid);
    v.me = k < 0 ? null : { k, hippo: hippoDe(k, s.equipes[k].indexOf(pid)) };
    v.msg = s.msg[pid] || null;
    if (s.world && k >= 0) { const l = s.world.lanes[k]; if (l) v.lane = { cp: l.cp, fin: l.fin, place: s.places[k], morts: l.morts }; }
    return v;
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone : équipes, puis la manette ----------
  // Pendant la course, la manette couvre tout l'écran du téléphone couché (js/online/manette.js, façon jeu mobile) :
  // moitié gauche = joystick qui apparaît sous le pouce (glisser autour du radeau), moitié droite = « Péter » maintenu
  // (le bouton prend la couleur des fesses, l'anneau autour se remplit avec la jauge). En haut : l'équipe et la course.
  // En ligne (sans télé), la course est dessinée derrière les commandes : son radeau en grand, compte à rebours, chrono,
  // barre d'avancée en bas, sons de son radeau ; une fois arrivé, toutes les colonnes. Spectateur : toutes les colonnes.
  mount(root, g) {
    // Équipes
    const teamsBox = h('div', { class: 'rdx-teams' });
    const teamsHead = h('div', { class: 'rdx-thead' });
    const teamsTools = h('div', { class: 'rdx-ttools' });
    const teamsGo = h('div', { class: 'rdx-go' }); // « C'est parti ! », toujours en vue en bas
    const parcoursBox = h('div', { class: 'rdx-parcours' });
    const teamsView = h('div', { class: 'rdx-equipes' }, parcoursBox, teamsHead, teamsBox, teamsTools, teamsGo);
    // Manette (avec la course dessinée derrière, en ligne)
    const vue = h('canvas', { class: 'rdx-vue', 'aria-hidden': 'true' });
    const face = h('canvas', { class: 'mt-face', width: 96, height: 96, 'aria-hidden': 'true' });
    const who = h('b');
    const status = h('small');
    const chip = h('div', { class: 'mt-chip' }, face, h('span', { class: 'mt-chip-t' }, who, status));
    const m = manette(g, {
      bouton: { ic: '💨', texte: 'Péter', aria: 'Péter (maintenir)' },
      aideStick: 'Glisser autour du radeau : pouce à gauche ou à droite (ou flèches du clavier)',
      peutJouer: () => playing(),
      onX: (v) => { if (v !== x) { x = v; envoyer(); } },
      onBouton: (b) => { if (b) { p = true; n++; buzz(15); } else p = false; envoyer(true); },
      fond: vue,
    });
    m.el.classList.add('rdx-manette');
    m.infos.append(chip);
    const spectTxt = h('p', { class: 'status-line' });
    const spectCv = h('canvas', { class: 'rdx-cv', 'aria-label': 'La course, une colonne par équipe' });
    const spectVue = h('div', { class: 'rdx-spect hidden' }, spectCv);
    const spect = h('div', { class: 'col hidden' }, spectTxt, spectVue);
    const endBox = h('div', { class: 'col hidden' });
    const jn = papier('online', teamsView, spect, endBox);
    root.append(m.el, jn);

    let view = null, lastMsg = 0, ended = '', hippo = -1, jauge = 0, bloque = false, faceK = -1, phaseVue = '';
    let x = 0, p = false, n = 0, sentAt = 0, sendT = null, lastSent = '';
    let q = Date.now(); // numéro d'envoi qui ne fait que monter (même après un rechargement de la page)
    const playing = () => view && view.me && (view.phase === 'ready' || view.phase === 'course') && !(view.lane && view.lane.fin != null);
    const envoyer = (vite = false) => {
      const cle = `${x},${p ? 1 : 0},${n}`;
      if (cle === lastSent && !vite) return;
      const t = performance.now();
      // Glisse : au plus ~40 envois par seconde en direct (canal rapide), ~11 par le relais (serveurs publics) ;
      // un appui ou un relâcher part toujours tout de suite.
      const ecart = g.rapide && g.rapide() ? 25 : 90;
      if (!vite && t - sentAt < ecart) { if (!sendT) sendT = setTimeout(() => { sendT = null; envoyer(true); }, ecart - (t - sentAt)); return; }
      clearTimeout(sendT); sendT = null;
      sentAt = t; lastSent = cle;
      q = Math.max(q + 1, Date.now());
      predire.commande(x, p, n, q, performance.now() / 1000);
      (g.vite || g.send)({ type: 'c', x, p: p ? 1 : 0, n, q });
    };
    // Tant qu'on tient une commande, on la redit chaque seconde (la télé relâche une manette sans nouvelles).
    const keep = setInterval(() => { if (x || p) envoyer(true); }, 1000);

    function peindreJauge() {
      const hp = HIPPOS[Math.max(0, hippo) % 4];
      m.bouton.style.setProperty('--mt-c', couleurJauge(C3D, hp, jauge));
      m.bouton.style.setProperty('--mt-k', String(jauge));
      m.bouton.classList.toggle('bloque', bloque);
      m.texteBouton(bloque ? 'Bloqué !' : 'Péter');
      if (faceK !== Math.round(jauge * 12)) { faceK = Math.round(jauge * 12); dessinerHippo(face, Math.max(0, hippo), jauge); }
    }

    function showMsg(msg) {
      if (!msg.text) return;
      m.message(msg.text, msg.tone);
      if (msg.tone === 'good') { sfx.ok(); buzz([30, 40, 30]); } else if (msg.tone === 'bad') { sfx.bad(); buzz(220); }
    }

    // ---- La course sur le téléphone (en ligne, sans télé) ----
    const piste = createPiste(vue, { haut: 58 });
    let pisteS = null; // spectateur : créée à la demande
    const lecteur = lecteurMonde();
    // Prédiction du joueur (téléphone qui n'est pas l'hôte) : mon radeau répond tout de suite, l'hôte garde la vérité (voir radeaux-core.js).
    const predire = predicteurRadeau();
    const monde = { t: 0, acc: 0, goAt: null, lanes: [], ev: [], evn: 0 }; // le monde dessiné quand mon radeau est prédit (réutilisé)
    let fluxGid = null, raf = 0, lastTs = 0, lastSec = null, parti = false, statutTxt = '', centreTxt = null, detruit = false;
    const vu = { t: null, s: null, images: 0 }; // dernière image dessinée (tests)
    const VOIR = [0];
    // Son radeau en grand : environ 17 m de chenal en hauteur, le radeau un peu sous le milieu (on voit venir les obstacles).
    const info = { equipes: [], places: [], lite: false, voir: null, compact: false, vue: 17, cy: 0.6 };
    let autre = false; // l'hôte court sur un parcours que ce téléphone n'a pas (appli pas à jour) : ni dessin, ni prédiction, mise à jour
    const enLigne = () => !!view && !view.tele && !autre && (view.phase === 'ready' || view.phase === 'course');
    /** Le monde à dessiner : celui de la partie si ce téléphone la fait tourner (l'hôte), sinon celui du flux. */
    function mondeIci() {
      const loc = g.partieLocale ? g.partieLocale() : null;
      if (loc && loc.gid === view.gid && loc.world) return loc.world;
      const maintenant = performance.now() / 1000, w0 = lecteur.monde(maintenant);
      if (!w0 || !view.me || !predictionActive()) return w0;
      // Mon radeau prédit (et le temps du monde où mes commandes agiront, pour les obstacles) ; les autres lignes viennent du lecteur.
      predire.avancer(maintenant);
      const mien = predire.ligne(maintenant);
      if (!mien) return w0;
      const n = w0.lanes.length;
      monde.lanes.length = n;
      for (let i = 0; i < n; i++) monde.lanes[i] = i === view.me.k ? mien : w0.lanes[i];
      monde.parcours = w0.parcours; monde.t = predire.temps(); monde.goAt = predire.goAt(); monde.ev = w0.ev; monde.evn = w0.evn;
      return monde;
    }
    /** Mon rang dans mon radeau (le prédicteur doit savoir lequel des hippos est le mien). */
    const rangMoi = () => { const e = view && view.me ? view.equipes[view.me.k] : null; return e ? e.joueurs.findIndex((j) => j.pid === g.me) : -1; };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { piste.resize(); if (pisteS) pisteS.resize(); }) : null;
    /** Pour les tests (aussi sur le dessin : document.querySelector('.rdx-vue').__course()) : ce que dessine le téléphone. */
    const courseEtat = () => ({ local: !!(g.partieLocale && g.partieLocale()), lecteur: lecteur.etat(), prediction: predire.etat(), piste: piste.etat(),
      spect: pisteS ? pisteS.etat() : null, sons: sons ? sons.etat() : null, vu: { ...vu } });
    vue.__course = courseEtat;
    if (ro) ro.observe(vue);

    // Sons de son radeau (ceux du radeau 3D, sans la musique), chargés à la demande ; débloqués au premier toucher.
    let audio = null, sons = null, sonsGid = null, evVu = 0;
    function sonsCourse(w, k) {
      if (sonsGid !== view.gid) {
        sonsGid = view.gid; arreterSons(); evVu = w.evn || 0;
        if (!audio) audio = import('../radeau/audio.js').catch(() => null);
        const gid = view.gid, hippos = (view.equipes[k] || { joueurs: [] }).joueurs.map((j) => j.hippo);
        audio.then((A) => {
          if (!A || detruit || sons || sonsGid !== gid || !enLigne()) return;
          sons = A.creerSons(C3D, { lite: document.documentElement.classList.contains('lite'), musique: false });
          sons.remettre(hippos);
        });
      }
      if (!sons) return;
      if ((w.evn || 0) < evVu) evVu = w.evn || 0; // course reprise d'une sauvegarde chez l'hôte : les numéros repartent plus bas
      const l = w.lanes[k];
      if (l && !l.bref) sons.joueurs(l.joueurs, l.joueurs);
      for (const e of w.ev) {
        if (e.n <= evVu) continue;
        evVu = e.n;
        if (e.lane !== k) continue;
        if (e.k === 'plouf') sons.plouf(0.8);
        else if (e.k === 'choc') sons.choc(Math.min(1, e.f / 3));
        else if (e.k === 'boom') { sons.eclatement(); sons.plouf(1); }
        else sonFou(e.k);
      }
    }
    function arreterSons() { if (sons) { sons.liberer(); sons = null; } }

    /** Compte à rebours, « Partez ! », chrono et fin dans … s : d'après le temps du monde affiché. */
    function hudCourse(w, l) {
      if (w.goAt == null || w.t < w.goAt) {
        const s = Math.ceil((view.until || 0) - w.t);
        if (s >= 1 && s <= 3 && s !== lastSec) { lastSec = s; m.message(String(s), 'num'); sfx.tick(); }
      } else if (!parti) {
        parti = true;
        if (view.me) { m.message('Partez !', 'good'); buzz(60); }
        sfx.go();
      }
      const fini = !!(l && l.fin != null);
      // Chrono qui défile à la seconde (0:42) ; temps exact une fois arrivé.
      const ec = w.goAt != null && w.t >= w.goAt ? Math.max(0, w.t - w.goAt) : -1;
      const chrono = ec < 0 ? '' : fini ? temps2(l.fin) : `${Math.floor(ec / 60)}:${String(Math.floor(ec % 60)).padStart(2, '0')}`;
      const reste = view.limit != null && w.lanes.length > 1 ? Math.max(0, Math.ceil(view.limit - w.t)) : null;
      // Arrivé : toutes les colonnes s'affichent (avec leur bandeau en haut, et « 1er ! » dans la sienne) ; la pastille dit
      // la place et le temps qui reste aux autres, rien au milieu.
      let st = '';
      if (!view.me) st = '';
      else if (!chrono) st = pret(view);
      else if (fini) st = `🏁 ${ordinal(view.places[view.me.k] || 1)} place · ${chrono}` + (reste != null && reste > 0 ? ` · fin dans ${reste} s` : '');
      else if (l) st = `⏱️ ${chrono} · Point ${l.cp} / ${course(w.parcours).points.length}` + (l.morts ? ` · ${l.morts} 💥` : '');
      if (st !== statutTxt) { statutTxt = st; setText(status, st); }
      let c = null;
      if (!view.me || fini) c = null;
      else if (w.goAt == null || w.t < w.goAt) c = '🛶 Glisse à l\'arrière pour pousser le radeau';
      else if (reste != null) c = `🏁 Fin dans ${reste} s`;
      if (c !== centreTxt) { centreTxt = c; m.centre(c); }
    }

    const boucle = (ts) => {
      raf = requestAnimationFrame(boucle);
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      if (!enLigne()) return;
      const w = mondeIci();
      if (!w || !w.lanes || !w.lanes.length) return;
      const k = view.me ? view.me.k : -1;
      const l = k >= 0 ? w.lanes[k] : null;
      info.lite = document.documentElement.classList.contains('lite');
      info.equipes = view.equipes; info.places = view.places || [];
      // Son radeau seul, en grand, tant qu'il n'est pas arrivé ; ensuite (et pour un spectateur) toutes les colonnes.
      // Au départ, le radeau un peu plus bas : le compte à rebours s'affiche au-dessus.
      if (l && !l.bref && l.fin == null) { VOIR[0] = k; info.voir = VOIR; info.compact = true; info.vue = 17; info.cy = w.goAt == null || w.t < w.goAt ? 0.72 : 0.6; }
      else { info.voir = null; info.compact = false; info.vue = 22; info.cy = 0.64; }
      if (view.me) { if (vue.isConnected) piste.draw(w, info, dt); }
      else {
        if (!pisteS) pisteS = createPiste(spectCv);
        if (spectCv.isConnected) pisteS.draw(w, info, dt);
      }
      hudCourse(w, l);
      if (view.me) {
        sonsCourse(w, k);
        if (l && !l.bref && l.joueurs) {
          const jh = l.joueurs.find((x2) => x2.hippo === view.me.hippo);
          if (jh) {
            const nj = Math.round(jh.rouge * 12) / 12, nb = !!jh.bloque;
            if (nj !== jauge || nb !== bloque) {
              if (nb && !bloque) buzz([60, 40, 60]);
              jauge = nj; bloque = nb; peindreJauge();
            }
          }
        }
      }
      vu.t = w.t; vu.s = l ? l.s : null; vu.images++;
    };
    raf = requestAnimationFrame(boucle);

    // Le parcours : la carte de celui qui est choisi ; le chef la touche pour voir tous les autres (fenêtre, du plus facile au plus dur).
    let choixVu = '', fermerListe = null;
    const mots = (id) => { const m2 = motParcours(id); return h('span', { class: 'rdx-carte-t' }, h('b', null, m2.nom), h('small', null, m2.detail)); };
    function peindreParcours(v) {
      const cle = `${g.isHost}|${v.choix}`;
      if (cle === choixVu) return;
      choixVu = cle;
      if (!g.isHost) { parcoursBox.replaceChildren(h('div', { class: 'rdx-carte seule' }, plan(v.choix), mots(v.choix))); return; }
      parcoursBox.replaceChildren(h('div', { class: 'rdx-thead' }, 'Quel parcours ?'),
        h('button', { class: 'rdx-carte seule on', 'data-id': v.choix, onclick: () => choisirParcours(v.choix) }, plan(v.choix), mots(v.choix), h('span', { class: 'rdx-changer' }, 'Changer')));
    }
    function choisirParcours(choix) {
      const carte = (id, petit) => h('button', { class: 'rdx-carte' + (id === choix ? ' on' : ''), role: 'radio', 'aria-checked': String(id === choix), 'data-id': id, onclick: () => { if (fermerListe) fermerListe(null); g.send({ type: 'parcours', id }); } },
        plan(id), h('span', { class: 'rdx-carte-t' }, h('b', null, motParcours(id).nom), h('small', null, petit)));
      const rangee = (titre, cartes) => [h('h3', { class: 'rdx-niveau' }, titre), h('div', { class: 'rdx-cartes' }, cartes)];
      modal({
        title: 'Quel parcours ?', actions: [{ label: 'Fermer', value: null }], onOpen: (f) => { fermerListe = f; },
        content: h('div', { class: 'rdx-liste', role: 'radiogroup', 'aria-label': 'Quel parcours ?' },
          h('div', { class: 'rdx-cartes' }, carte('hasard', 'Jamais deux fois le même de suite')),
          NIVEAUX.map((n, k) => rangee(n, PARCOURS.filter((p) => p.niveau === k).map((p) => carte(p.id, p.mot))))),
      }).then(() => { fermerListe = null; });
    }

    function peindreEquipes(v) {
      const chef = g.isHost;
      peindreParcours(v);
      const mine = v.me ? v.me.k : -1;
      setText(teamsHead, chef ? 'Touche un joueur pour le déplacer' : (mine >= 0 ? `Tu es dans l'équipe ${EQUIPES[mine].nom}` : 'Les équipes'));
      const cartes = v.equipes.map((e) => h('div', { class: 'rdx-team' + (e.k === mine ? ' mine' : ''), style: { '--eq': EQUIPES[e.k].fond, '--eq-d': EQUIPES[e.k].fonce } },
        h('div', { class: 'rdx-team-h' }, EQUIPES[e.k].nom[0].toUpperCase() + EQUIPES[e.k].nom.slice(1), h('small', null, `${e.joueurs.length}/${MAXJ}`)),
        h('div', { class: 'rdx-team-p' }, e.joueurs.length ? e.joueurs.map((j) => {
          const tete = h('span', { class: 'rdx-tete', 'aria-hidden': 'true' });
          tete.innerHTML = teteHippo(HIPPOS[j.hippo], 'eq' + e.k + j.hippo); // dessin fait ici, à partir de config.js (aucun texte du réseau)
          const nom = j.pid === g.me ? `${j.nom} (toi)` : j.nom;
          return chef && v.equipes.length > 1
            ? h('button', { class: 'rdx-chip', onclick: () => g.send({ type: 'move', pid: j.pid }), 'aria-label': `Changer ${j.nom} d'équipe` }, tete, h('span', null, nom), v.equipes.length > 2 ? null : h('span', { class: 'rdx-move' }, '⇄'))
            : h('span', { class: 'rdx-chip' + (j.pid === g.me ? ' me' : '') }, tete, h('span', null, nom));
        }) : h('span', { class: 'muted small' }, 'Personne pour l\'instant'))));
      teamsBox.replaceChildren(...cartes);
      const vide = v.equipes.some((e) => !e.joueurs.length);
      if (chef) {
        teamsTools.replaceChildren(
          h('label', { class: 'field' }, 'Combien de radeaux ?', seg(v.nb.map((k) => ({ value: k, label: String(k) })), v.equipes.length, (k) => g.send({ type: 'nb', n: k }))),
          v.equipes.length > 1 ? h('button', { class: 'btn btn-block', onclick: () => g.send({ type: 'mix' }) }, '🔀 Mélanger') : null,
          vide ? h('p', { class: 'muted small center' }, 'Chaque radeau doit avoir au moins un joueur.') : null);
        teamsGo.replaceChildren(h('button', { class: 'btn btn-primary btn-block', disabled: vide, onclick: () => g.send({ type: 'go' }) }, '▶ C\'est parti !'));
      } else {
        teamsGo.replaceChildren();
        teamsTools.replaceChildren(h('p', { class: 'muted small center' }, '⏳ La course commence quand le chef a fini les équipes.'));
      }
    }

    function finCourse(v) {
      const nb = v.equipes.length;
      const liste = v.results.map((r) => {
        const e = v.equipes[r.k] || { titre: '?', joueurs: [] };
        return { name: e.titre, score: nb - r.place + 1, rank: r.place, label: r.fin != null ? temps2(r.fin) : `${r.pct} %`, me: !!v.me && v.me.k === r.k };
      });
      return [
        h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🏁'), h('h2', null, 'Fin de la course !')),
        podium(liste),
        h('p', { class: 'muted small center' }, 'Temps des radeaux arrivés ; sinon, la part du parcours faite.'),
        g.hostBar(),
      ];
    }

    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        // Nouvelle partie (« Rejouer ») : le flux de la précédente est oublié.
        if (v.gid !== fluxGid) { fluxGid = v.gid; lecteur.vider(); predire.vider(); lastSec = null; parti = false; }
        view = v;
        const phase = v.phase, me = v.me;
        const course2 = (phase === 'ready' || phase === 'course') && !!me;
        const ligne = !v.tele && (phase === 'ready' || phase === 'course');
        // Course affichée ici : le même parcours que chez l'hôte, sinon mise à jour de l'appli (jamais un autre parcours à la place).
        const ici = v.parcours != null ? v.parcours : v.choix === 'hasard' ? null : v.choix;
        const pasPareil = !v.tele && phase !== 'end' && ici != null && !memeParcours(ici, v.sig);
        if (pasPareil !== autre) { autre = pasPareil; centreTxt = null; m.centre(autre ? PAS_A_JOUR : null); if (autre) lecteur.vider(); if (autre && g.majAppli) g.majAppli(); }
        if (autre && !me) setText(spectTxt, PAS_A_JOUR);
        predire.actif(ligne && !autre && !!me && !(v.lane && v.lane.fin != null) && predictionActive(), performance.now() / 1000);
        teamsView.classList.toggle('hidden', phase !== 'equipes');
        spect.classList.toggle('hidden', phase === 'equipes' || phase === 'end' || !!me);
        spectVue.classList.toggle('hidden', !ligne || !!me);
        setText(spectTxt, v.tele ? '👀 Tu joueras à la prochaine course. Regarde la télé !' : '👀 Tu joueras à la prochaine course.');
        endBox.classList.toggle('hidden', phase !== 'end');
        m.el.classList.toggle('rdx-en-ligne', ligne);
        m.montrer(course2);
        m.maj();
        if (!ligne) arreterSons();
        if (phase === 'end') {
          if (ended !== 'end') { ended = 'end'; endBox.replaceChildren(...finCourse(v)); }
          phaseVue = phase;
          return;
        }
        ended = '';
        if (phase === 'equipes') { phaseVue = phase; peindreEquipes(v); return; }
        if (me && me.hippo !== hippo) { hippo = me.hippo; faceK = -1; peindreJauge(); }
        const l = v.lane;
        if (me) {
          m.el.style.setProperty('--mt-eq', EQUIPES[me.k].fond);
          setText(who, `Équipe ${EQUIPES[me.k].nom}`);
        }
        const fini = !!(l && l.fin != null);
        m.etat(phase === 'ready' ? 'attente' : fini ? 'fini' : '');
        // En ligne, la pastille suit la course dessinée (hudCourse) ; avant le premier paquet : « Prépare-toi… ».
        if (!v.tele && me && phase === 'ready' && !statutTxt) { statutTxt = pret(v); setText(status, statutTxt); }
        if (v.tele) {
          // TV Mode : on regarde la télé ; la pastille et le milieu disent où en est l'équipe.
          let st = '';
          if (phase === 'ready') st = pret(v);
          else if (fini) st = `🏁 ${ordinal(l.place)} place`;
          else if (l) st = `Point ${l.cp} / ${course(v.parcours).points.length}` + (l.morts ? ` · ${l.morts} ${l.morts > 1 ? 'éclatés' : 'éclaté'}` : '');
          setText(status, st);
          m.centre(phase === 'ready' ? '🛶 Glisse à l\'arrière du radeau pour le pousser vers l\'avant'
            : fini ? `🏁 Arrivés ${ordinal(l.place)} en ${temps2(l.fin)} ! Regarde la télé.` : null);
          if (phase === 'course' && phaseVue === 'ready') { m.message('Partez !', 'good'); buzz(60); }
        }
        phaseVue = phase;
        if (v.msg && v.msg.n !== lastMsg) { const first = !lastMsg; lastMsg = v.msg.n; if (!first || phase === 'course') showMsg(v.msg); }
      },
      onMessage(msg) {
        if (!msg) return;
        if (msg.t === 'rdx-w') {
          // Le monde envoyé par l'hôte (en ligne) : seulement celui de la partie affichée.
          if (view && msg.gid === view.gid && !autre) {
            const now = performance.now() / 1000;
            lecteur.recevoir(msg.m, now);
            if (view.me && !view.tele) predire.recevoir({ m: msg.m, k: view.me.k, i: rangMoi(), a: msg.a, until: view.until }, now);
          }
          return;
        }
        if (msg.t !== 'rdx') return;
        if (predire.suit()) return; // ma jauge vient de mon radeau prédit (réponse immédiate) : le message de l'hôte arriverait en retard
        jauge = Math.max(0, Math.min(1, Number(msg.j) || 0));
        const b = !!msg.b;
        if (b && !bloque) buzz([60, 40, 60]);
        bloque = b;
        peindreJauge();
      },
      course: courseEtat,
      destroy() {
        detruit = true;
        if (fermerListe) fermerListe(null);
        clearInterval(keep); clearTimeout(sendT); cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        arreterSons();
        m.destroy();
        if (x || p) g.send({ type: 'c', x: 0, p: 0, n, q: Math.max(q + 1, Date.now()) });
      },
    };
  },

  // ---------- Image de la télé, dessinée par le téléphone de l'hôte et envoyée en vidéo (diffusion.js) ----------
  video(taille) {
    const cv = document.createElement('canvas'), piste = createPiste(cv, { opaque: true, taille });
    const info = { equipes: [], places: [], lite: false };
    let lu = -1e9, gid = '';
    return {
      cv,
      image: (room, s, dt) => {
        if (!s.world || (s.phase !== 'ready' && s.phase !== 'course')) return false;
        const t = performance.now();
        if (t - lu > 500 || gid !== s.gid) { lu = t; gid = s.gid; info.equipes = this.view(room, s, TV_PID).equipes; }
        info.places = s.places || [];
        info.lite = document.documentElement.classList.contains('lite');
        piste.draw(s.world, info, dt);
        return true;
      },
    };
  },

  // ---------- Télé : les lignes de course côte à côte ----------
  // TV Mode : la télé fait tourner la partie et dessine son monde (v.world, sans copie). Télé branchée sur un salon
  // Online : elle reçoit le flux de l'hôte (onMessage → lecteurMonde) et le dessine lissé.
  tvMount(root) {
    const cv = h('canvas', { class: 'rdx-cv', 'aria-label': 'Les radeaux, une colonne par équipe' });
    const timeEl = h('span', { class: 'fh-pill hidden' });
    const limitEl = h('span', { class: 'fh-pill fh-time hidden' });
    const nomEl = h('span', { class: 'fh-pill rdx-tv-nom hidden' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say hidden' }, big.el);
    const course2 = h('div', { class: 'rdx-tv' }, cv, h('div', { class: 'foule-hud' }, nomEl, timeEl, limitEl), sayBox);
    const equipesEl = h('div', { class: 'rdx-tv-eq' });
    const finEl = h('div', { class: 'tv-end hidden' });
    const main = h('div', { class: 'tv-fill rdx-tv-root' }, equipesEl, course2, finEl);
    root.append(main);
    const piste = createPiste(cv, { opaque: true });
    cv.__piste = piste; // tests
    let calibre = false;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => piste.resize()) : null;
    if (ro) ro.observe(cv);
    let v = null, last = 0, raf = 0, lastSec = null, lastSay = 0, sayT = null, sons = null, evVu = 0, fini = false, monde = null, tLeft = '', lLeft = '', nLeft = '';
    const lecteur = lecteurMonde();
    let eqCle = '';
    const info = { equipes: [], places: [], lite: false };
    let autre = false; // parcours que cette télé n'a pas (appli pas à jour)
    let enVideo = false; // le téléphone de l'hôte envoie l'image : la télé ne dessine plus (textes et sons : toujours ici)

    const shout = (text, keep = false) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !text);
      sayBox.classList.toggle('num', /^\d$/.test(text));
      if (text) big.set(text);
      if (text && !keep) sayT = setTimeout(() => sayBox.classList.add('hidden'), 2400);
    };

    // Sons du radeau 3D (chargés à la demande : la page du radeau 3D n'est pas ouverte en TV Mode).
    let audio = null;
    const chargerSons = () => {
      if (audio) return audio;
      audio = import('../radeau/audio.js').then((A) => { A.debloquerSon(); return A; }).catch(() => null);
      return audio;
    };
    function demarrerSons(gid) {
      chargerSons().then((A) => {
        if (!A || sons || fini || !v || v.gid !== gid) return;
        sons = A.creerSons(C3D, { lite: document.documentElement.classList.contains('lite') });
        sons.remettre(v.equipes.flatMap((e) => e.joueurs.map((j) => j.hippo)));
      });
    }
    function arreterSons() { if (sons) { sons.liberer(); sons = null; } }
    const LISTE = [];
    function sonsImage(w) {
      if (!sons) return;
      LISTE.length = 0;
      for (const l of w.lanes) for (const j of l.joueurs) LISTE.push(j);
      sons.joueurs(LISTE, LISTE);
      for (const e of w.ev) {
        if (e.n <= evVu) continue;
        evVu = e.n;
        if (e.k === 'plouf') sons.plouf(0.8);
        else if (e.k === 'choc') sons.choc(Math.min(1, e.f / 3));
        else if (e.k === 'boom') { sons.eclatement(); sons.plouf(1); }
        else if (e.k === 'point') sfx.ok();
        else sonFou(e.k);
      }
    }

    function hud(w) {
      if (v.phase === 'ready') {
        const n = Math.ceil(v.until - w.t);
        if (n !== lastSec && n > 0) { lastSec = n; shout(String(n), true); sfx.tick(); }
      }
      const t = v.phase === 'course' && w.goAt != null ? temps2(Math.max(0, w.t - w.goAt)) : '';
      const tt = t ? '⏱️ ' + (w.t - w.goAt < 60 ? `0:${String(Math.floor(w.t - w.goAt)).padStart(2, '0')}` : t) : '';
      if (tt !== tLeft) { tLeft = tt; timeEl.classList.toggle('hidden', !tt); if (tt) setText(timeEl, tt); }
      // Pendant le 3, 2, 1 : le nom du parcours.
      const nomP = v.phase === 'ready' ? parcoursDe(w.parcours).nom : '';
      if (nomP !== nLeft) { nLeft = nomP; nomEl.classList.toggle('hidden', !nomP); if (nomP) setText(nomEl, nomP); }
      const left = v.limit != null && v.phase === 'course' && w.lanes.length > 1 ? Math.max(0, Math.ceil(v.limit - w.t)) : null;
      const ll = left != null ? `🏁 Fin dans ${left} s` : '';
      if (ll !== lLeft) { lLeft = ll; limitEl.classList.toggle('hidden', !ll); if (ll) { setText(limitEl, ll); limitEl.classList.toggle('low', left <= 10); } }
    }

    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || !cv.isConnected || v.phase === 'equipes' || v.phase === 'end') return;
      const now = performance.now() / 1000;
      if (autre) return;
      const w = lecteur.actif(now) ? lecteur.monde(now) : v.world;
      if (!w) return;
      info.lite = document.documentElement.classList.contains('lite');
      if (!enVideo && !calibre) { calibre = true; piste.calibrer(w, info); } // pendant le 3, 2, 1 : la façon de dessiner la plus rapide sur cette télé
      if (!enVideo) piste.draw(w, info, dt);
      hud(w);
      sonsImage(w);
    };
    raf = requestAnimationFrame(loop);

    function peindreEquipes() {
      const cle = v.choix + JSON.stringify(v.equipes.map((e) => e.joueurs.map((j) => j.pid + j.nom)));
      if (cle === eqCle) return;
      eqCle = cle;
      const mp = motParcours(v.choix);
      equipesEl.replaceChildren(
        h('div', { class: 'rdx-tv-parcours' }, plan(v.choix), h('span', null, h('b', null, mp.nom), h('small', null, mp.detail))),
        h('p', { class: 'rdx-tv-sub' }, '📱 Le chef forme les équipes et choisit le parcours sur son téléphone…'),
        h('div', { class: 'rdx-tv-cols' }, v.equipes.map((e) => h('div', { class: 'rdx-tv-team', style: { '--eq': EQUIPES[e.k].fond, '--eq-d': EQUIPES[e.k].fonce } },
          h('div', { class: 'rdx-tv-team-h' }, `Équipe ${EQUIPES[e.k].nom}`),
          h('div', { class: 'rdx-tv-team-p' }, e.joueurs.length ? e.joueurs.map((j) => {
            const tete = h('span', { class: 'rdx-tete', 'aria-hidden': 'true' });
            tete.innerHTML = teteHippo(HIPPOS[j.hippo], 'tv' + e.k + j.hippo);
            return h('div', { class: 'rdx-tv-p' }, tete, h('span', null, j.nom));
          }) : h('span', { class: 'rdx-tv-vide' }, 'Vide'))))),
        h('p', { class: 'rdx-tv-tip' }, 'Sur le téléphone : glisse à gauche ou à droite autour du radeau, et maintiens « Péter » pour le pousser. Gare aux piques !'));
    }

    return {
      video: { boite: course2, apres: cv, basculer: () => piste.basculer(), enJeu: () => !!v && (v.phase === 'ready' || v.phase === 'course'), montrer(oui) { enVideo = oui; cv.style.visibility = oui ? 'hidden' : ''; } },
      update(room, nv) {
        v = nv;
        const phase = v.phase;
        equipesEl.classList.toggle('hidden', phase !== 'equipes');
        course2.classList.toggle('hidden', phase === 'equipes' || phase === 'end');
        finEl.classList.toggle('hidden', phase !== 'end');
        info.equipes = v.equipes; info.places = v.places || [];
        if (phase === 'equipes') { fini = false; monde = null; arreterSons(); peindreEquipes(); return; }
        eqCle = '';
        if (phase === 'end') {
          if (!fini) {
            fini = true; arreterSons();
            const n = v.equipes.length;
            const liste = v.results.map((r) => ({ name: (v.equipes[r.k] || {}).titre || '?', score: n - r.place + 1, rank: r.place, label: r.fin != null ? temps2(r.fin) : `${r.pct} %` }));
            finEl.replaceChildren(h('h1', null, '🏁 Fin de la course !'), h('div', { class: 'tv-podium' }, podium(liste)));
          }
          return;
        }
        fini = false;
        const pasPareil = v.parcours != null && !memeParcours(v.parcours, v.sig);
        if (pasPareil !== autre) { autre = pasPareil; shout(autre ? 'Recharge cette page : elle n\'est pas à jour' : '', true); }
        // Nouvelle course : sons repris de zéro (et flux de la course d'avant oublié).
        if (v.gid !== monde) { monde = v.gid; lecteur.vider(); evVu = v.world ? v.world.evn : 0; lastSec = null; arreterSons(); demarrerSons(monde); }
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.say.text) { shout(v.say.text, false); if (v.say.text === 'Partez !') sfx.go(); }
          else { lastSec = null; shout(''); }
        }
      },
      onMessage(msg) {
        if (msg && msg.t === 'rdx-w' && v && msg.gid === v.gid) lecteur.recevoir(msg.m, performance.now() / 1000);
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); arreterSons(); },
    };
  },
};
