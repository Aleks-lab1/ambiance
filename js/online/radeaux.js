// La course des radeaux (TV Mode seulement) : le radeau 3D en 2D, vu de dessus, en course. Une ligne de course par
// équipe (colonnes côte à côte sur la télé, chacune suit son radeau). Chaque joueur est un hippo sur le bord de son
// radeau : il glisse autour (gauche / droite) et pète en maintenant son bouton pour pousser le radeau ; ses fesses
// rougissent (jauge). Piques touchées = le radeau éclate et revient au dernier point de passage. Le premier à franchir
// la ligne d'arrivée gagne ; les autres ont encore un moment pour finir, puis podium des équipes.
// Avant la course, le chef forme les équipes sur son téléphone (nombre d'équipes, qui va où, « Mélanger au hasard ») ;
// les autres voient la répartition. Les équipes restent pour « Rejouer ».
// Jeu en temps réel : la télé fait tourner la partie (room.tvHost) et appelle frame() à chaque image (physique à pas
// fixe, js/radeaux-core.js) ; les téléphones n'envoient que leurs commandes, et reçoivent leur jauge en message privé.
// Sons : ceux du radeau 3D (js/radeau/audio.js : pets des fichiers de l'utilisateur, plouf, chocs, musique).
import { h, setText, shuffle, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { podium } from '../podium.js';
import { activePids, addScore, TV_PID, tvSay } from './kit.js';
import { REGLAGES, course, creerMonde, pasRadeau, avancee, equipesPossibles, equipesParDefaut, repartir, hippoDe } from '../radeaux-core.js';
import { createPiste, EQUIPES, temps2, dessinerHippo } from '../radeaux-art.js';
import { CONFIG as C3D } from '../radeau/config.js';
import { couleurJauge, teteHippo } from '../radeau/hippos.js';

const READY = 3.2;   // compte à rebours (3, 2, 1, Partez !) : on peut déjà glisser, pas péter
const FIN = 2.5;     // tous arrivés : encore 2,5 s avant le podium
const MAXJ = REGLAGES.joueurs.max; // 4 hippos par radeau
const HIPPOS = C3D.personnages.hippos;
const PAS = REGLAGES.pas;

const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const ordinal = (n) => (n === 1 ? '1re' : `${n}e`);
const isChef = (room, pid) => room.host === pid;

/** Nom d'une équipe : le prénom du joueur s'il est seul sur son radeau (et qu'il y a plusieurs radeaux), sinon sa couleur. */
const titreEquipe = (room, eq, k, n) => (eq.length === 1 && n > 1 ? nameOf(room, eq[0]) : `Équipe ${EQUIPES[k].nom}`);
const equipeDe = (s, pid) => s.equipes.findIndex((e) => e.includes(pid));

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
  if (room.game && room.game.settings) room.game.settings.equipes = garde.map((e) => e.slice());
  s.world = creerMonde(s.equipes);
  s.input = {}; s.jauge = {}; s.evLu = 0; s.places = s.equipes.map(() => 0); s.arrives = 0; s.limit = null; s.results = null;
  s.phase = 'ready'; s.until = READY;
  for (const e of s.equipes) for (const p of e) tell(s, p, '', '');
  say(s, '');
}

function finir(room, s) {
  const w = s.world;
  // Classement : les arrivés dans l'ordre, puis les autres selon leur avancée.
  const reste = w.lanes.filter((l) => l.fin == null).sort((a, b) => avancee(b) - avancee(a));
  let n = s.arrives;
  for (const l of reste) s.places[l.k] = ++n;
  s.results = w.lanes.map((l) => ({ k: l.k, place: s.places[l.k], fin: l.fin, pct: Math.round(avancee(l) * 100), cp: l.cp, morts: l.morts, pids: s.equipes[l.k] }))
    .sort((a, b) => a.place - b.place);
  // Points (pour le classement du salon) : 3, 2, 1 à chaque joueur des 3 premières équipes, s'il y a plusieurs radeaux.
  if (w.lanes.length > 1) for (const r of s.results) { const pts = [3, 2, 1][r.place - 1] || 0; if (pts && (r.fin != null || r.pct > 0)) for (const p of r.pids) addScore(room, p, pts); }
  s.phase = 'end';
}

export const radeauxOnline = {
  id: 'radeaux', name: 'La course des radeaux', short: 'En équipe sur un radeau : pétez pour avancer, évitez les piques, arrivez les premiers !', emoji: '🛶',
  minPlayers: 1, tvOnly: true,
  defaults: {},

  init(room, st) {
    const s = { gid: Math.random().toString(36).slice(2, 8), st: { ...st }, phase: 'equipes', equipes: [], world: null, input: {}, mseq: 0, msg: {}, jauge: {} };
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
      s.input[pid] = { x, p: !!a.p, n, at: s.world.t };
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
    // Événements de la course (éclatements, points, arrivées) : messages aux téléphones de l'équipe.
    for (const e of w.ev) {
      if (e.n <= s.evLu) continue;
      s.evLu = e.n;
      const l = w.lanes[e.lane], eq = s.equipes[e.lane] || [];
      if (e.k === 'boom') { for (const p of eq) tell(s, p, l.cp ? `💥 Éclaté ! Retour au point ${l.cp}.` : '💥 Éclaté ! Retour au départ.', 'bad'); change = true; }
      else if (e.k === 'point') { for (const p of eq) tell(s, p, `✅ Point de passage ${e.f} / ${course().points.length} !`, 'good'); change = true; }
      else if (e.k === 'arrivee') {
        s.places[e.lane] = ++s.arrives;
        for (const p of eq) tell(s, p, `🏁 Arrivés ${ordinal(s.places[e.lane])} en ${temps2(l.fin)} !`, 'good');
        if (s.arrives === 1) {
          say(s, `🏁 ${titreEquipe(room, eq, e.lane, w.lanes.length)} arrive en premier !`);
          s.limit = w.t + (w.lanes.length > 1 ? REGLAGES.apres : FIN);
        }
        if (s.arrives === w.lanes.length) s.limit = Math.min(s.limit, w.t + FIN);
        change = true;
      }
    }
    // Jauges : envoyées au téléphone de chaque joueur quand elles changent (par douzièmes, et « bloqué »).
    if (api && api.sendTo) {
      for (const l of w.lanes) for (const j of l.joueurs) {
        const q = Math.round(j.rouge * 12) + (j.bloque ? 100 : 0);
        if (s.jauge[j.pid] !== q) { s.jauge[j.pid] = q; api.sendTo(j.pid, { t: 'rdx', gid: s.gid, j: Math.round(j.rouge * 12) / 12, b: j.bloque ? 1 : 0 }); }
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
    const v = { phase: s.phase, equipes, nb: equipesPossibles(Math.max(1, activePids(room).length)), say: s.say || null };
    if (s.results) v.results = s.results.map((r) => ({ k: r.k, place: r.place, fin: r.fin, pct: r.pct, cp: r.cp, morts: r.morts }));
    if (pid === TV_PID) {
      // La télé lit le monde directement (sans copie, il change à chaque image) : rien de secret dans ce jeu.
      return { ...v, world: s.world, until: s.until, limit: s.limit, places: s.places || [] };
    }
    const k = equipeDe(s, pid);
    v.me = k < 0 ? null : { k, hippo: hippoDe(k, s.equipes[k].indexOf(pid)) };
    v.msg = s.msg[pid] || null;
    if (s.world && k >= 0) { const l = s.world.lanes[k]; if (l) v.lane = { cp: l.cp, fin: l.fin, place: s.places[k], morts: l.morts }; }
    return v;
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone : équipes, puis la manette ----------
  mount(root, g) {
    // Équipes
    const teamsBox = h('div', { class: 'rdx-teams' });
    const teamsHead = h('div', { class: 'rdx-thead' });
    const teamsTools = h('div', { class: 'rdx-ttools' });
    const teamsView = h('div', { class: 'rdx-equipes' }, teamsHead, teamsBox, teamsTools);
    // Manette
    const face = h('canvas', { class: 'rdx-face', width: 120, height: 120, 'aria-hidden': 'true' });
    const who = h('div', { class: 'rdx-who' });
    const status = h('p', { class: 'rdx-status' });
    const msg = h('div', { class: 'fp-msg hidden', role: 'status' });
    const knob = h('div', { class: 'rdx-knob' });
    const base = h('div', { class: 'rdx-base' }, knob);
    const stick = h('div', { class: 'rdx-stick', role: 'application', 'aria-label': 'Glisser autour du radeau : doigt à gauche ou à droite (ou flèches du clavier)' },
      base, h('span', { class: 'rdx-hint' }, '← Glisse →'));
    const petLabel = h('span', { class: 'rdx-pet-l' }, 'Péter');
    const pet = h('button', { class: 'rdx-pet', 'aria-label': 'Péter (maintenir)' }, h('span', { class: 'rdx-pet-in' }, '💨', petLabel));
    const ctrl = h('div', { class: 'rdx-ctrl' }, stick, pet);
    const pad = h('div', { class: 'rdx-pad' }, h('div', { class: 'rdx-top' }, face, h('div', { class: 'col', style: { gap: '4px', minWidth: 0 } }, who, status)), msg, ctrl);
    const endBox = h('div', { class: 'col hidden' });
    root.append(teamsView, pad, endBox);

    let view = null, lastMsg = 0, msgT = null, ended = '', hippo = -1, jauge = 0, bloque = false, faceK = -1;
    let x = 0, p = false, n = 0, sentAt = 0, sendT = null, lastSent = '', active = null, cx = 0, keys = new Set(), keyX = 0;
    const playing = () => view && view.me && (view.phase === 'ready' || view.phase === 'course') && !(view.lane && view.lane.fin != null);
    const envoyer = (vite = false) => {
      const cle = `${x},${p ? 1 : 0},${n}`;
      if (cle === lastSent && !vite) return;
      const t = performance.now();
      // Au plus ~14 envois par seconde pour la glisse ; un appui ou un relâcher part tout de suite.
      if (!vite && t - sentAt < 70) { if (!sendT) sendT = setTimeout(() => { sendT = null; envoyer(true); }, 70 - (t - sentAt)); return; }
      clearTimeout(sendT); sendT = null;
      sentAt = t; lastSent = cle;
      g.send({ type: 'c', x, p: p ? 1 : 0, n });
    };
    // Tant qu'on tient une commande, on la redit chaque seconde (la télé relâche une manette sans nouvelles).
    const keep = setInterval(() => { if (x || p) envoyer(true); }, 1000);
    const setX = (v) => { const q = Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10; if (q !== x) { x = q; envoyer(); } };

    // Glisse : le joystick apparaît sous le doigt ; seule la part horizontale compte.
    // Course de la boule (R) d'après la largeur du rail, qui rétrécit sur un écran étroit.
    let R = 56;
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (active != null || !playing()) return;
      active = e.pointerId;
      try { stick.setPointerCapture(e.pointerId); } catch { /* */ }
      const r = stick.getBoundingClientRect(), bw = base.offsetWidth || 150, bh = base.offsetHeight || 70;
      R = Math.max(24, Math.min(56, (bw - 64) / 2));
      const mx = Math.min(r.width / 2, bw / 2 + 4), my = Math.min(r.height / 2, bh / 2 + 4);
      const bx = Math.max(mx, Math.min(r.width - mx, e.clientX - r.left)), by = Math.max(my, Math.min(r.height - my, e.clientY - r.top));
      base.style.left = bx + 'px'; base.style.top = by + 'px';
      cx = r.left + bx;
      stick.classList.add('on');
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== active) return;
      const dx = Math.max(-R, Math.min(R, e.clientX - cx));
      knob.style.transform = `translateX(${dx}px)`;
      setX(dx / R);
    });
    const lacher = () => { active = null; knob.style.transform = ''; stick.classList.remove('on'); setX(keyX); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, (e) => { if (e.pointerId === active) lacher(); });

    // Péter : maintenir le bouton.
    const appui = () => { if (!playing() || p) return; p = true; n++; pet.classList.add('on'); buzz(15); envoyer(true); };
    const relache = () => { if (!p) return; p = false; pet.classList.remove('on'); envoyer(true); };
    pet.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pet.setPointerCapture(e.pointerId); } catch { /* */ } appui(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pet.addEventListener(ev, relache);
    pet.addEventListener('contextmenu', (e) => e.preventDefault());

    // Clavier (ordinateur) : flèches ou A/D (Q sur un AZERTY) pour glisser, Espace pour péter.
    const KX = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyQ: -1, KeyD: 1 };
    const onKey = (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); if (e.type === 'keydown') { if (!e.repeat) appui(); } else relache(); return; }
      if (KX[e.code] == null) return;
      e.preventDefault();
      if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code);
      keyX = 0; for (const k of keys) keyX += KX[k];
      keyX = Math.max(-1, Math.min(1, keyX));
      if (active == null) setX(playing() ? keyX : 0);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKey);
    const blur = () => { keys.clear(); keyX = 0; relache(); if (active == null) setX(0); };
    window.addEventListener('blur', blur);

    function peindreJauge() {
      const hp = HIPPOS[Math.max(0, hippo) % 4];
      const c = couleurJauge(C3D, hp, jauge);
      pet.style.setProperty('--rdx-j', c);
      pet.style.setProperty('--rdx-k', String(jauge));
      pet.classList.toggle('bloque', bloque);
      setText(petLabel, bloque ? 'Bloqué !' : 'Péter');
      if (faceK !== Math.round(jauge * 12)) { faceK = Math.round(jauge * 12); dessinerHippo(face, Math.max(0, hippo), jauge); }
    }

    function showMsg(m) {
      if (!m.text) return;
      setText(msg, m.text);
      msg.className = 'fp-msg pop-in ' + (m.tone || '');
      clearTimeout(msgT);
      msgT = setTimeout(() => msg.classList.add('hidden'), 3800);
      if (m.tone === 'good') { sfx.ok(); buzz([30, 40, 30]); } else if (m.tone === 'bad') { sfx.bad(); buzz(220); }
    }

    function peindreEquipes(v) {
      const chef = g.isHost;
      const mine = v.me ? v.me.k : -1;
      setText(teamsHead, chef ? '👥 Forme les équipes : touche un joueur pour le changer d\'équipe.' : (mine >= 0 ? `🛶 Tu es dans l'équipe ${EQUIPES[mine].nom}. Le chef forme les équipes…` : '🛶 Le chef forme les équipes…'));
      const cartes = v.equipes.map((e) => h('div', { class: 'rdx-team' + (e.k === mine ? ' mine' : ''), style: { '--eq': EQUIPES[e.k].fond, '--eq-d': EQUIPES[e.k].fonce } },
        h('div', { class: 'rdx-team-h' }, `Équipe ${EQUIPES[e.k].nom}`, h('small', null, `${e.joueurs.length} / ${MAXJ}`)),
        h('div', { class: 'rdx-team-p' }, e.joueurs.length ? e.joueurs.map((j) => {
          const tete = h('span', { class: 'rdx-tete', 'aria-hidden': 'true' });
          tete.innerHTML = teteHippo(HIPPOS[j.hippo], 'eq' + e.k + j.hippo); // dessin fait ici, à partir de config.js (aucun texte du réseau)
          const nom = j.pid === g.me ? `${j.nom} (toi)` : j.nom;
          return chef && v.equipes.length > 1
            ? h('button', { class: 'rdx-chip', onclick: () => g.send({ type: 'move', pid: j.pid }), 'aria-label': `Changer ${j.nom} d'équipe` }, tete, h('span', null, nom), h('span', { class: 'rdx-move' }, '⇄'))
            : h('span', { class: 'rdx-chip' + (j.pid === g.me ? ' me' : '') }, tete, h('span', null, nom));
        }) : h('span', { class: 'muted small' }, 'Personne pour l\'instant'))));
      teamsBox.replaceChildren(...cartes);
      const vide = v.equipes.some((e) => !e.joueurs.length);
      if (chef) {
        teamsTools.replaceChildren(
          h('label', { class: 'field' }, 'Combien de radeaux ?', seg(v.nb.map((k) => ({ value: k, label: String(k) })), v.equipes.length, (k) => g.send({ type: 'nb', n: k }))),
          v.equipes.length > 1 ? h('button', { class: 'btn btn-soft btn-block', onclick: () => g.send({ type: 'mix' }) }, '🔀 Mélanger au hasard') : null,
          vide ? h('p', { class: 'muted small center' }, 'Chaque radeau doit avoir au moins un joueur.') : null,
          h('button', { class: 'btn btn-primary btn-block', disabled: vide, onclick: () => g.send({ type: 'go' }) }, '▶ C\'est parti !'));
      } else teamsTools.replaceChildren(h('p', { class: 'muted small center' }, '⏳ La course commence quand le chef a fini les équipes.'));
    }

    function finCourse(v) {
      const n = v.equipes.length;
      const liste = v.results.map((r) => {
        const e = v.equipes[r.k] || { titre: '?', joueurs: [] };
        return { name: e.titre, score: n - r.place + 1, rank: r.place, label: r.fin != null ? temps2(r.fin) : `${r.pct} %`, me: !!v.me && v.me.k === r.k };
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
        view = v; void r;
        const phase = v.phase;
        teamsView.classList.toggle('hidden', phase !== 'equipes');
        pad.classList.toggle('hidden', phase === 'equipes' || phase === 'end');
        endBox.classList.toggle('hidden', phase !== 'end');
        if (phase === 'end') {
          if (ended !== 'end') { ended = 'end'; blur(); endBox.replaceChildren(...finCourse(v)); }
          return;
        }
        ended = '';
        if (phase === 'equipes') { blur(); peindreEquipes(v); return; }
        const me = v.me;
        if (me && me.hippo !== hippo) { hippo = me.hippo; faceK = -1; peindreJauge(); }
        if (me) {
          const e = v.equipes[me.k];
          const autres = e.joueurs.filter((j) => j.pid !== g.me).map((j) => j.nom);
          setText(who, `Équipe ${EQUIPES[me.k].nom} · hippo ${HIPPOS[me.hippo].libelle.toLowerCase()}` + (autres.length ? ` · avec ${autres.join(', ')}` : ''));
          pad.style.setProperty('--eq', EQUIPES[me.k].fond);
        } else setText(who, '👀 Tu joueras à la prochaine course. Regarde la télé !');
        const l = v.lane;
        let st = '';
        if (!me) st = '';
        else if (phase === 'ready') st = '🛶 Prépare-toi : glisse à l\'arrière du radeau pour pousser vers l\'avant !';
        else if (l && l.fin != null) st = `🏁 Arrivés ${ordinal(l.place)} en ${temps2(l.fin)} ! Regarde les autres sur la télé.`;
        else st = l ? `Point ${l.cp} / ${course().points.length}` + (l.morts ? ` · ${l.morts} ${l.morts > 1 ? 'éclatés' : 'éclaté'}` : '') : '';
        setText(status, st);
        ctrl.classList.toggle('hidden', !me);
        ctrl.classList.toggle('wait', phase === 'ready');
        ctrl.classList.toggle('done', !!(l && l.fin != null));
        if (!playing()) { relache(); if (active != null) lacher(); }
        if (v.msg && v.msg.n !== lastMsg) { const first = !lastMsg; lastMsg = v.msg.n; if (!first || phase === 'course') showMsg(v.msg); }
      },
      onMessage(m) {
        if (!m || m.t !== 'rdx') return;
        jauge = Math.max(0, Math.min(1, Number(m.j) || 0));
        const b = !!m.b;
        if (b && !bloque) buzz([60, 40, 60]);
        bloque = b;
        peindreJauge();
      },
      destroy() {
        clearInterval(keep); clearTimeout(msgT); clearTimeout(sendT);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('keyup', onKey);
        window.removeEventListener('blur', blur);
        if (x || p) g.send({ type: 'c', x: 0, p: 0, n });
      },
    };
  },

  // ---------- Télé : les lignes de course côte à côte ----------
  tvMount(root) {
    const cv = h('canvas', { class: 'rdx-cv', 'aria-label': 'Les radeaux, une colonne par équipe' });
    const timeEl = h('span', { class: 'fh-pill hidden' });
    const limitEl = h('span', { class: 'fh-pill fh-time hidden' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say hidden' }, big.el);
    const course2 = h('div', { class: 'rdx-tv' }, cv, h('div', { class: 'foule-hud' }, timeEl, limitEl), sayBox);
    const equipesEl = h('div', { class: 'rdx-tv-eq' });
    const finEl = h('div', { class: 'tv-end hidden' });
    const main = h('div', { class: 'tv-fill rdx-tv-root' }, equipesEl, course2, finEl);
    root.append(main);
    const piste = createPiste(cv);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => piste.resize()) : null;
    if (ro) ro.observe(cv);
    let v = null, last = 0, raf = 0, lastSec = null, lastSay = 0, sayT = null, sons = null, evVu = 0, fini = false, monde = null, tLeft = '', lLeft = '';
    let eqCle = '';
    const info = { equipes: [], places: [], lite: false };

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
    function demarrerSons(w) {
      chargerSons().then((A) => {
        if (!A || sons || fini || !v || v.world !== w) return;
        sons = A.creerSons(C3D, { lite: document.documentElement.classList.contains('lite') });
        sons.remettre(w.lanes.flatMap((l) => l.joueurs.map((j) => j.hippo)));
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
      const left = v.limit != null && v.phase === 'course' && w.lanes.length > 1 ? Math.max(0, Math.ceil(v.limit - w.t)) : null;
      const ll = left != null ? `🏁 Fin dans ${left} s` : '';
      if (ll !== lLeft) { lLeft = ll; limitEl.classList.toggle('hidden', !ll); if (ll) { setText(limitEl, ll); limitEl.classList.toggle('low', left <= 10); } }
    }

    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || !v.world || !cv.isConnected || v.phase === 'equipes' || v.phase === 'end') return;
      info.lite = document.documentElement.classList.contains('lite');
      piste.draw(v.world, info, dt);
      hud(v.world);
      sonsImage(v.world);
    };
    raf = requestAnimationFrame(loop);

    function peindreEquipes() {
      const cle = JSON.stringify(v.equipes.map((e) => e.joueurs.map((j) => j.pid + j.nom)));
      if (cle === eqCle) return;
      eqCle = cle;
      equipesEl.replaceChildren(
        h('h1', null, '🛶 La course des radeaux'),
        h('p', { class: 'rdx-tv-sub' }, '📱 Le chef forme les équipes sur son téléphone…'),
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
        if (v.world !== monde) { monde = v.world; evVu = v.world ? v.world.evn : 0; lastSec = null; arreterSons(); if (monde) demarrerSons(monde); }
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.say.text) { shout(v.say.text, false); if (v.say.text === 'Partez !') sfx.go(); }
          else { lastSec = null; shout(''); }
        }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); arreterSons(); },
    };
  },
};
