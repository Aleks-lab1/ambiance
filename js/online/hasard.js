// Jeux de hasard en ligne : La Bouteille, La roue des gages, Qui commence ?, Boîte à outils.
// Le joueur dont c'est le tour (ou l'hôte) lance, tout le monde voit l'animation sur son téléphone.
import { h, uid, shuffle, pick, randInt, seg, setText } from '../ui.js';
import { levelPicker } from '../common.js';
import { sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, nextOn, isOn, playerOf, drawNew, TV_PID } from './kit.js';
import { DEFIS } from '../games/bouteille.js';
import { LEVELS as ROUE_LEVELS } from '../games/roue.js';
import { monde, modeDe, de, suspects, rangTetes, remplir } from '../partie.js';
import { ecranPlateau } from '../plateau-vue.js';
import { debout } from '../equipes-vue.js';
import { tirage, outils, TOOLS, CHRONO } from '../hasard-vue.js';
import { cadreTourne, rondeBouteille, carteBouteille, roueGages, resultatRoue, reagir, SEGMENTS } from '../tourne-vue.js';
import GAGES from '../data/gages.js';

const name = (g, pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
function levelsForm(levels, st, set, label = 'Niveaux') {
  const sel = new Set((st.levels || []).filter((l) => levels.some((x) => x.id === l)));
  if (!sel.size) sel.add(levels[0].id);
  set({ levels: [...sel] });
  return h('div', { class: 'col' }, h('p', { class: 'muted small' }, label), levelPicker(levels, sel, (x) => set({ levels: [...x] })));
}
const validLevels = (levels, ls) => { const v = (ls || []).filter((l) => levels.some((x) => x.id === l)); return v.length ? v : [levels[0].id]; };

// =====================================================================
// LA BOUTEILLE et LA ROUE : le même écran (js/tourne-vue.js), au téléphone et à la télé
// =====================================================================
const joueur = (r, pid) => { const p = playerOf(r, pid); return p && p.pid ? p : { pid, name: '?', on: false }; };

/** jeu : { objet, ms, qui(v), maj(objet, room, v), dit(v, nom, moi) → [titre, sous], carte(v, nom, moi), bouton, fin(objet, v), buzz(v, moi) } */
function ecrans(jeu) {
  function monter(root, g, tele) {
    let v = null, lastKey = null, envoi = null;
    const moi = tele ? null : g.me;
    const can = () => !tele && v && (jeu.qui(v) === moi || g.isHost) && v.phase !== 'spin';
    const tourner = () => { if (!can() || envoi === v.n) return; envoi = v.n; setTimeout(() => { envoi = null; }, 1500); g.send({ type: 'spin' }); sfx.pop(); };
    const o = jeu.objet(tele ? null : tourner), cadre = cadreTourne(o);
    const jn = tele ? cadre.el : monde('online', cadre.el);
    root.append(jn);
    return {
      update(r, view) {
        v = view;
        if (!tele) jn.dataset.m = modeDe(r);
        const key = `${v.gid}:${v.n}:${v.phase}`, fresh = key !== lastKey, nom = (p) => g.nameOf(p), qui = jeu.qui(v), peut = can();
        jeu.maj(o, r, v);
        const [titre, sous] = jeu.dit(v, nom, moi);
        cadre.el.classList.toggle('peut', !!peut);
        cadre.maj({ phase: v.phase, titre, sous, cle: key, carte: v.phase === 'result' && fresh ? jeu.carte(v, nom, moi) : null,
          cleB: `${key}:${qui}:${peut}`,
          boutons: () => (peut ? h('button', { class: 'btn btn-primary btn-big', onclick: tourner }, qui === moi ? jeu.bouton : `${jeu.bouton} pour ${nom(qui)}`)
            : tele || v.phase === 'spin' ? null : h('p', { class: 'status-line' }, `${nom(qui)} va lancer`)) });
        if (fresh) {
          o.arrete();
          if (v.phase === 'spin') { sfx.swoosh(); if (!tele) buzz(20); o.tourne(jeu.ms); }
          if (v.phase === 'result') { jeu.fin(o, v); if (!tele) jeu.buzz(v, moi); }
        }
        lastKey = key;
      },
      destroy: o.destroy,
    };
  }
  return {
    neuf: true, sansScore: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf) ; pas de points
    tv(room, s) { return this.view(room, s, TV_PID); },
    mount: (root, g) => monter(root, g, false),
    tvMount: (root, g) => monter(root, g, true),
  };
}

// =====================================================================
// LA BOUTEILLE
// =====================================================================
const BT_LEVELS = [
  { id: 'soft', name: 'Tranquille', emoji: '😇', desc: 'Des défis gentils à faire à deux.' },
  { id: 'fun', name: 'Délire', emoji: '🤪', desc: 'Gênant et drôle.' },
  { id: 'hot', name: 'Hot', emoji: '🔥', desc: 'Bisous et câlins, réservé aux adultes. Chacun peut refuser.', adult: true },
];
const SPIN_MS = 3700;

export const bouteilleOnline = {
  id: 'bouteille', name: 'La Bouteille', short: 'Elle désigne quelqu\'un… et un défi à deux', emoji: '🍾', minPlayers: 2,
  defaults: { levels: ['soft'] },
  settingsForm: (st, set) => levelsForm(BT_LEVELS, st, set, 'Défis'),
  init(room, st) {
    const order = activePids(room);
    return { gid: uid(), st, order, spinner: pick(order), from: null, target: null, angle: 0, phase: 'idle', n: 0 };
  },
  action(room, s, pid, a) {
    if (a.type !== 'spin' || s.phase === 'spin' || (pid !== s.spinner && pid !== room.host)) return false;
    const others = s.order.filter((p) => p !== s.spinner && isOn(room, p));
    if (!others.length) return false;
    const target = pick(others);
    const slice = 360 / s.order.length;
    const want = s.order.indexOf(target) * slice + (Math.random() - 0.5) * slice * 0.5;
    const cur = ((s.angle % 360) + 360) % 360;
    s.angle += 360 * (4 + randInt(0, 2)) + ((want - cur + 360) % 360);
    s.target = target;
    s.from = s.spinner;
    s.phase = 'spin';
    s.until = Date.now() + SPIN_MS;
    s.n++;
    return true;
  },
  tick(room, s) {
    if (s.phase !== 'spin' || Date.now() < s.until) return false;
    const lv = validLevels(BT_LEVELS, s.st.levels).slice().sort();
    const nm = (p) => (playerOf(room, p) || {}).name || '?';
    s.defi = (drawNew(s, 'on:bouteille:' + lv, () => lv.flatMap((l) => DEFIS[l] || [])) || '').replace(/\{a\}/g, nm(s.from)).replace(/\{b\}/g, nm(s.target));
    s.spinner = s.target; // c'est la personne désignée qui fait tourner ensuite
    s.phase = 'result';
    return true;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) { if (pid === s.spinner && s.phase !== 'spin') s.spinner = nextOn(room, s.order, pid); },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, order: s.order, spinner: s.spinner, from: s.from, target: s.target, angle: s.angle, defi: s.phase === 'result' ? s.defi : null }; },
  ...ecrans({
    objet: rondeBouteille, ms: 3800, qui: (v) => v.spinner,
    maj: (o, r, v) => o.maj({ gens: v.order.map((p) => joueur(r, p)), angle: v.angle, cur: v.phase === 'spin' ? v.from : v.spinner, hit: v.phase === 'result' ? v.target : null, duo: v.from }),
    dit(v, nom, moi) {
      if (v.phase === 'spin') return ['Ça tourne…', v.from === moi ? 'Sur qui va-t-elle s\'arrêter ?' : `Lancée par ${nom(v.from)}`];
      if (v.phase === 'result') return [v.target === moi ? 'C\'est toi !' : `C'est ${nom(v.target)} !`, v.target === moi ? 'Après le défi, tu fais tourner' : `Ensuite, ${nom(v.target)} fait tourner`];
      return v.spinner === moi ? ['À toi de faire tourner !', 'Touche-la ou lance-la du doigt'] : [`Au tour ${de(nom(v.spinner))}`, 'Qui la bouteille va-t-elle désigner ?'];
    },
    carte: (v, nom, moi) => (v.from === moi ? carteBouteille(nom(v.target), 'Toi', v.defi) : carteBouteille(nom(v.from), v.target === moi ? 'Toi' : nom(v.target), v.defi)),
    bouton: '🍾 Faire tourner', fin(o, v) { for (const p of [v.from, v.target]) { const x = o.perso(p); if (x) x.sauter(); } sfx.ok(); },
    buzz: (v, moi) => buzz(v.target === moi ? [60, 40, 120] : [40, 30, 80]),
  }),
};

// =====================================================================
// LA ROUE DES GAGES
// =====================================================================
const WHEEL_MS = 4300;

export const roueOnline = {
  id: 'roue', name: 'La roue des gages', short: 'Chacun son tour fait tourner la roue', emoji: '🎡', minPlayers: 1,
  defaults: { levels: ['soft', 'fun'] },
  settingsForm: (st, set) => levelsForm(ROUE_LEVELS, st, set, 'Niveaux des gages'),
  init(room, st) {
    const order = shuffle(activePids(room));
    return { gid: uid(), st, order, who: order[0], victim: null, angle: 0, idx: 0, phase: 'idle', n: 0, res: null };
  },
  action(room, s, pid, a) {
    if (a.type !== 'spin' || s.phase === 'spin' || (pid !== s.who && pid !== room.host)) return false;
    const n = SEGMENTS.length;
    s.idx = Math.floor(Math.random() * n);
    const jitter = (Math.random() - 0.5) * (360 / n) * 0.7;
    s.angle = s.angle - (s.angle % 360) + 360 * (5 + randInt(0, 2)) + (360 - s.idx * (360 / n)) + jitter;
    s.victim = s.who;
    s.phase = 'spin';
    s.until = Date.now() + WHEEL_MS;
    s.res = null;
    s.n++;
    return true;
  },
  tick(room, s) {
    if (s.phase !== 'spin' || Date.now() < s.until) return false;
    const gage = () => {
      // Même paquet que la version locale (roue.js) : gages déjà tirés partagés.
      const lv = validLevels(ROUE_LEVELS, s.st.levels).slice().sort();
      return drawNew(s, 'roue:' + lv, () => lv.flatMap((l) => GAGES[l] || [])) || '…';
    };
    const kind = SEGMENTS[s.idx].kind;
    s.res = { kind, g1: ['gage', 'double', 'tous', 'choisis'].includes(kind) ? gage() : null, g2: kind === 'double' ? gage() : null };
    s.who = nextOn(room, s.order, s.victim);
    s.phase = 'result';
    return true;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) { if (pid === s.who && s.phase !== 'spin') s.who = nextOn(room, s.order, pid); },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, who: s.who, victim: s.victim, angle: s.angle, idx: s.idx, res: s.res }; },
  ...ecrans({
    objet: roueGages, ms: 4500, qui: (v) => v.who,
    maj: (o, r, v) => o.maj({ p: joueur(r, v.phase === 'idle' ? v.who : v.victim), angle: v.angle }),
    dit(v, nom, moi) {
      if (v.phase === 'spin') return ['Ça tourne…', v.victim === moi ? 'Croise les doigts !' : `${nom(v.victim)} croise les doigts`];
      if (v.phase === 'result') return [resultatRoue(v.idx, v.res, nom(v.victim), v.victim === moi).titre, v.who === v.victim ? '' : v.who === moi ? 'Ensuite, c\'est à toi' : `Ensuite : ${nom(v.who)}`];
      return v.who === moi ? ['À toi de tourner la roue !', 'Touche-la ou lance-la du doigt'] : [`Au tour ${de(nom(v.who))}`, 'Sur quoi la roue va-t-elle s\'arrêter ?'];
    },
    carte: (v, nom, moi) => resultatRoue(v.idx, v.res, nom(v.victim), v.victim === moi).carte(),
    bouton: '🎡 Tourner la roue', fin(o, v) { reagir(o.perso(v.victim), v.res.kind); sfx.fanfare(); },
    buzz: (v, moi) => buzz(v.victim === moi ? [80, 40, 120] : [50, 30, 80]),
  }),
};

// =====================================================================
// QUI COMMENCE ?
// =====================================================================
const DOIGT_MODES = [{ value: 'one', label: '1 gagnant' }, { value: 'teams', label: '2 équipes' }, { value: 'order', label: 'Ordre de jeu' }];
const COUNT_MS = 2200;

export const doigtOnline = {
  id: 'doigt', name: 'Chwazi', short: 'Chacun pose son doigt, le hasard choisit', emoji: '☝️', minPlayers: 2, neuf: true, sansScore: true,
  defaults: { mode: 'one' },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Chacun garde son doigt sur son téléphone. Quand tout le monde est prêt, le hasard choisit.'),
      h('label', { class: 'field' }, 'Mode', seg(DOIGT_MODES, st.mode, (v) => set({ mode: v }))));
  },
  init(room, st) { return { gid: uid(), st, phase: 'wait', hold: {}, n: 0, res: null }; },
  action(room, s, pid, a) {
    if (a.type === 'hold' && (s.phase === 'wait' || s.phase === 'count')) {
      if (a.on) s.hold[pid] = true; else delete s.hold[pid];
      doigtCheck(room, s);
      return true;
    }
    if (a.type === 'draw' && pid === room.host && s.phase !== 'done') { doigtChoose(room, s, activePids(room)); return true; }
    if (a.type === 'again' && pid === room.host && s.phase === 'done') { s.phase = 'wait'; s.hold = {}; s.res = null; s.n++; return true; }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'count' && Date.now() >= s.until) { doigtChoose(room, s, activePids(room).filter((p) => s.hold[p])); return true; }
    return false;
  },
  onLeave(room, s, pid) { delete s.hold[pid]; doigtCheck(room, s); },
  onJoin(room, s) { doigtCheck(room, s); },
  view(room, s) { return { gid: s.gid, n: s.n, phase: s.phase, mode: s.st.mode, hold: Object.keys(s.hold), until: s.until, res: s.res }; },
  // Écran télé : tout le monde debout, ceux qui ont posé leur doigt sont prêts, puis le tirage au sort.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const titre = h('h2'), sous = h('p'), gens = suspects(), T = tirage(), compte = h('b', { class: 'chz-n' }), corps = h('div', { class: 'vv-corps' });
    root.append(h('div', { class: 'tv-fill' }, h('div', { class: 'ptt-tv vv-tv' }, h('div', { class: 'fr-haut' }, h('div', null, titre, sous), compte), corps)));
    const C = compteur(g, (n) => { compte.textContent = n; compte.classList.remove('bat'); void compte.offsetWidth; compte.classList.add('bat'); });
    return {
      update(r, v) {
        const la = r.players.filter((p) => p.on), fini = v.phase === 'done';
        remplir(corps, fini ? 'fin' : 'attente', () => (fini ? T.el : gens.el));
        C.set(v.phase === 'count' ? v.until : 0);
        if (fini) doigtFin(r, g, v, T, (a, b) => { setText(titre, a); setText(sous, b); });
        else {
          T.stop();
          setText(titre, v.phase === 'count' ? 'Ne lâchez plus !' : 'Pose ton doigt sur ton téléphone');
          setText(sous, `${DOIGT_MODES.find((m) => m.value === v.mode).label} : ${v.hold.length} doigt${v.hold.length > 1 ? 's' : ''} sur ${la.length}`);
          gens.maj(la.map((p) => ({ p, cls: v.hold.includes(p.pid) ? 'sorti' : '', dessous: v.hold.includes(p.pid) ? 'Prêt' : '…' })));
        }
      },
      destroy() { C.set(0); gens.destroy(); T.destroy(); },
    };
  },
  mount(root, g) {
    const pad = h('button', { class: 'hold-pad', 'aria-label': 'Garde ton doigt ici' }), perso = debout(), mot = h('b'), T = tirage(), rangs = rangTetes(), corps = h('div', { class: 'vv-corps' }), dock = h('div', { class: 'host-dock' });
    pad.append(h('span', { class: 'chz-onde', 'aria-hidden': 'true' }), perso.el, mot);
    const E = ecranPlateau('doigt', { plateau: corps, bouton: dock }), jn = monde(modeDe(null), E.el);
    root.append(jn);
    let v = null, appuie = false;
    const C = compteur(g, (n) => { mot.textContent = n; mot.classList.remove('bat'); void mot.offsetWidth; mot.classList.add('bat'); });
    const dire = () => { if (v && v.phase !== 'count') setText(mot, appuie ? 'Ne lâche pas' : 'Pose ton doigt'); pad.classList.toggle('on', appuie); pad.classList.toggle('compte', !!v && v.phase === 'count'); };
    const poser = (oui) => {
      if (!v || v.phase === 'done' || appuie === oui) return;
      appuie = oui; dire();
      if (oui) { sfx.pop(); buzz(15); }
      g.send({ type: 'hold', on: oui });
    };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (err) { /* */ } poser(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, () => poser(false));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    return {
      update(r, view) {
        v = view;
        jn.dataset.m = modeDe(r);
        const la = r.players.filter((p) => p.on), fini = v.phase === 'done';
        if (fini) appuie = false; else T.stop();
        remplir(corps, fini ? 'fin' : 'pad' + v.n, () => { if (fini) return T.el; perso.set([playerOf(r, g.me) || { pid: g.me }], 'pad' + v.n); return [pad, rangs.el]; });
        C.set(v.phase === 'count' ? v.until : 0);
        dire();
        if (fini) doigtFin(r, g, v, T, E.dire);
        else {
          E.dire(v.phase === 'count' ? 'Ne lâchez plus !' : 'Posez tous un doigt', `${DOIGT_MODES.find((m) => m.value === v.mode).label} : ${v.hold.length} doigt${v.hold.length > 1 ? 's' : ''} sur ${la.length}`);
          rangs.set(r, v.hold);
        }
        remplir(dock, `${fini}:${g.isHost}`, () => (!g.isHost ? (fini ? h('p', { class: 'status-line' }, 'Le chef peut relancer') : []) : fini ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'again' }) }, 'Recommencer')
          : h('button', { class: 'btn btn-ghost', onclick: () => g.send({ type: 'draw' }) }, 'Tirer au sort sans attendre')));
      },
      destroy() { C.set(0); perso.destroy(); rangs.destroy(); T.destroy(); },
    };
  },
};
/** 3, 2, 1 pendant que tout le monde tient son doigt. */
function compteur(g, montrer) {
  let iv = null, fin = 0, dit = '';
  const pas = () => { const t = String(Math.max(1, Math.ceil(Math.max(0, fin - g.now()) / (COUNT_MS / 3)))); if (t !== dit) { dit = t; montrer(t); sfx.beep(); } };
  return { set(f) { if (f === fin) return; clearInterval(iv); fin = f; if (!f) { dit = ''; montrer(''); return; } pas(); iv = setInterval(pas, 80); } };
}
/** Le résultat, au téléphone et à la télé : le suspense, puis ce qui est sorti. */
function doigtFin(r, g, v, T, dire) {
  const res = v.res, pids = res.winner ? r.players.filter((p) => p.on || p.pid === res.winner).map((p) => p.pid) : res.order || [].concat(...res.teams);
  const gens = pids.map((pid) => ({ p: playerOf(r, pid) || { pid, on: false }, nom: name(g, pid), moi: pid === g.me }));
  T.maj(`${v.gid}:${v.n}`, res, gens, { surFin() {
    const k = res.order ? res.order.indexOf(g.me) : res.teams ? res.teams.findIndex((t) => t.includes(g.me)) : -1;
    if (res.winner) dire(res.winner === g.me ? 'C\'est toi qui commences !' : `${g.nameOf(res.winner)} commence !`, 'Le hasard a choisi');
    else if (res.order) dire(k >= 0 ? `Tu joues en n° ${k + 1}` : 'L\'ordre de jeu', k >= 0 ? 'L\'ordre de jeu est fait' : 'Le hasard a choisi');
    else dire(k >= 0 ? `Tu es dans l'équipe ${k + 1}` : 'Les équipes sont faites !', 'Le hasard a choisi');
    sfx.fanfare(); buzz(res.winner === g.me ? [80, 40, 120, 40, 200] : [60, 40, 60]);
  } });
  if (res.winner && !T.el.querySelector('.sorti')) dire('Qui commence ?', 'Le hasard choisit…');
}
function doigtCheck(room, s) {
  if (s.phase === 'done') return;
  const on = activePids(room);
  const all = on.length >= 2 && on.every((p) => s.hold[p]);
  if (all && s.phase === 'wait') { s.phase = 'count'; s.until = Date.now() + COUNT_MS; }
  else if (!all && s.phase === 'count') s.phase = 'wait';
}
function doigtChoose(room, s, pids) {
  if (pids.length < 1) return;
  const list = shuffle(pids.slice());
  if (s.st.mode === 'teams') s.res = { teams: [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)] };
  else if (s.st.mode === 'order') s.res = { order: list };
  else s.res = { winner: list[0] };
  s.phase = 'done';
  s.hold = {};
  s.n++;
}

// =====================================================================
// BOÎTE À OUTILS
// =====================================================================
export const outilsOnline = {
  id: 'outils', name: 'Boîte à outils', short: 'Dés, pièce, équipes, chrono, points partagés', emoji: '🧰', minPlayers: 1, neuf: true, sansScore: true,
  defaults: {},
  settingsForm: () => h('p', { class: 'muted small' }, 'Le chef choisit l\'outil, tout le monde voit le résultat. Chacun peut lancer les dés et la pièce.'),
  init(room, st) {
    return {
      gid: uid(), st, tab: 'des', n: 0,
      dice: { n: 2, vals: [1, 1], by: null, k: 0 }, coin: { res: null, by: null, k: 0, until: 0 },
      teams: { n: 2, list: null, k: 0 }, chrono: { secs: 60, end: 0, left: 60000, run: false, k: 0 },
    };
  },
  action(room, s, pid, a) {
    const host = pid === room.host;
    switch (a.type) {
      case 'tab': if (!host || !TOOLS.some((t) => t.value === a.tab)) return false; s.tab = a.tab; return true;
      case 'roll': s.dice.vals = Array.from({ length: s.dice.n }, () => randInt(1, 6)); s.dice.by = pid; s.dice.k++; return true;
      case 'diceN': if (!host) return false; s.dice.n = Math.max(1, Math.min(6, a.n | 0)); s.dice.vals = Array.from({ length: s.dice.n }, () => randInt(1, 6)); s.dice.by = pid; s.dice.k++; return true;
      case 'flip': if (Date.now() < s.coin.until) return false; s.coin = { res: Math.random() < 0.5 ? 'PILE' : 'FACE', by: pid, k: s.coin.k + 1, until: Date.now() + 1000 }; return true;
      case 'teamsN': if (!host) return false; s.teams.n = Math.max(2, Math.min(6, a.n | 0)); return true;
      case 'teams': {
        if (!host) return false;
        const sh = shuffle(activePids(room));
        const n = Math.min(s.teams.n, sh.length);
        s.teams.list = Array.from({ length: n }, (_, i) => sh.filter((_, k) => k % n === i));
        s.teams.k++;
        return true;
      }
      case 'chrono': {
        if (!host) return false;
        const c = s.chrono;
        if (a.op === 'set' && CHRONO.includes(a.secs)) { c.secs = a.secs; c.run = false; c.end = 0; c.left = a.secs * 1000; }
        else if (a.op === 'start' && !c.run) { if (c.left <= 0) c.left = c.secs * 1000; c.end = Date.now() + c.left; c.run = true; }
        else if (a.op === 'pause' && c.run) { c.left = Math.max(0, c.end - Date.now()); c.run = false; }
        else if (a.op === 'reset') { c.run = false; c.end = 0; c.left = c.secs * 1000; }
        else return false;
        return true;
      }
      case 'score': if (!host || !room.players.some((p) => p.pid === a.pid) || ![-1, 1].includes(a.d)) return false; addScore(room, a.pid, a.d); return true;
      case 'zero': if (!host) return false; room.players.forEach((p) => { p.score = 0; }); return true;
      default: return false;
    }
  },
  tick(room, s) {
    const c = s.chrono;
    if (c.run && Date.now() >= c.end) { c.run = false; c.left = 0; c.k++; return true; }
    return false;
  },
  view(room, s) { return { gid: s.gid, tab: s.tab, dice: s.dice, coin: s.coin, teams: s.teams, chrono: s.chrono }; },
  // Écran télé : l'outil choisi par le chef en très grand.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const O = outils(g, { tele: true });
    root.append(h('div', { class: 'tv-fill' }, O.el));
    return { update(r, v) { O.maj(v, outilsGens(r, g)); }, destroy: O.destroy };
  },
  mount(root, g) {
    const O = outils(g, { agir: (a) => g.send(a) }), jn = monde(modeDe(null), O.el);
    root.append(jn);
    return { update(r, v) { jn.dataset.m = modeDe(r); O.maj(v, outilsGens(r, g)); }, destroy: O.destroy };
  },
};
const outilsGens = (r, g) => ({ chef: !!g.isHost, nom: g.nameOf, gens: r.players.filter((p) => p.on || p.score).map((p) => ({ p, nom: name(g, p.pid), moi: p.pid === g.me })) });
