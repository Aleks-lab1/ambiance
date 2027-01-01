// Slither.io (TV Mode, Online et Local solo) : chacun pilote son personnage saucisse personnalisé sur une énorme nappe
// de pique-nique (règles : docs/slither/SPEC.md).
// - Nappe fixe (240 × 135) sans bord mortel (on traverse d'un bord à l'autre).
// - 15 bots par défaut, mode sans limite par défaut partout (objectif de taille et chrono réglables).
// - Boost : accélère en perdant un peu de taille et en semant des miettes mangeables.
// - Tête-à-tête : la grosse saucisse élimine la petite ; taille quasi égale = les deux explosent en festin.
// - TV Mode : la télé fait tourner la partie et affiche toute la nappe ; les téléphones servent de manettes (paysage).
// - Online : le téléphone du chef fait tourner la partie ; chaque téléphone suit sa saucisse (flux positions + deltas nourriture).
import { h, setText, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { secouer, motifVibration } from '../secousse.js';
import { aideDebut } from './aide.js';
import { ecranMort, dureeTxt } from './mort.js';
import { alerteDanger } from './alerte.js';
import { podium } from '../podium.js';
import { cartesTitres } from './titres.js';
import { noterMort, noterPartie } from '../stats-io.js';
import { annoncerEffets } from './effets-annonce.js';
import { activePids, addScore, oups, playerOf, TV_PID, tvSay } from './kit.js';
import { modeDe, monde } from '../partie.js';
import {
  REGLAGES, BUTS, TEMPS, BOTS_CHOIX, BOTS_DEFAUT, BOTS_MAX, VUE, champVue, tailleTxt, couleurHex,
  creerMonde, ajouterPerso, pas, classement, classementFinal, rejouerMaintenant, menace, diffX, diffY,
  paquetMonde, nourritureEntiere, changementsNourriture, mondeDistant, BOTS_PERSO, NIVEAUX, NIVEAU_DEFAUT, titresFin,
} from '../slither-core.js';
import { creerArene } from '../slither-art.js';
import { nettoyerPerso } from '../perso.js';
import { manette } from './manette.js';
import { reglageSouris, suivreAngle } from './souris.js';
import { surveillerImages } from './leger.js';

const READY = 3.2; // compte à rebours (3, 2, 1, Partez !)
const FIN = 2.6;   // annonce du vainqueur avant podium
const PAS = REGLAGES.pas;
const FLUX = { direct: 1 / 20, relais: 1 / 10 };


const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { if (!pid) return; s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
const entiteDe = (s, pid) => (s.world ? s.world.e.find((e) => e.pid === pid) : null);

function persosDe(room) {
  return activePids(room).map((pid) => {
    const p = playerOf(room, pid);
    return { pid, nom: p.name, couleur: nettoyerPerso(p.perso).couleur };
  });
}

function finir(room, s) {
  const w = s.world;
  const cl = classementFinal(w);
  s.results = cl.map((e, i) => ({
    k: e.k, place: i + 1,
    taille: Math.round(w.but > 0 ? (e.vivant ? e.taille : 0) : Math.max(e.vivant ? e.taille : 0, e.record)),
    record: Math.round(e.record),
    kills: e.kills, morts: e.morts,
  }));
  s.titres = titresFin(w); // résumé de fin avec titres (plan jeux .io, lot 2.4)
  // Points du salon : 3, 2, 1 aux joueurs humains classés dans le top 3 (les bots ne marquent rien).
  if (w.e.length > 1) cl.slice(0, 3).forEach((e, i) => { if (e.pid && e.record > REGLAGES.depart) addScore(room, e.pid, 3 - i); });
  s.phase = 'end';
}

function envoyer(room, s, api) {
  if (!api || !api.flux) return;
  const w = s.world, f = s.flux;
  const teles = api.teles ? api.teles() : [];
  const dest = (room.tvHost ? teles : teles.concat(activePids(room))).filter((pid) => !api.distant || api.distant(pid));
  if (!dest.length) return;
  let nbRelais = 0;
  for (const pid of dest) if (api.rapide && !api.rapide(pid)) nbRelais++;
  const pasRelais = nbRelais >= 2 ? 1 / 7 : FLUX.relais;
  const d = w.t - f.d >= FLUX.direct - 1e-6, r = w.t - f.r >= pasRelais - 1e-6;
  if (!d && !r) return;
  if (d) f.d = w.t;
  if (r) f.r = w.t;
  let pos = null, plein = null;
  for (const pid of dest) {
    const rapide = api.rapide ? api.rapide(pid) : true;
    if (!(rapide ? d : r)) continue;
    const vu = s.envoye[pid];
    let deltaRelais = null;
    if (vu !== w.fjv && api.sendTo) {
      const ch = vu == null || vu < 0 ? null : changementsNourriture(w, vu);
      if (ch == null) {
        if (!plein) plein = nourritureEntiere(w);
        api.sendTo(pid, { t: 'sl-f', gid: s.gid, W: w.W, H: w.H, b: w.fjv, full: plein });
        s.envoye[pid] = w.fjv;
      } else if (!rapide && ch.length <= 200) {
        deltaRelais = { a: vu, b: w.fjv, d: ch };
      } else {
        api.sendTo(pid, { t: 'sl-f', gid: s.gid, a: vu, b: w.fjv, d: ch });
        s.envoye[pid] = w.fjv;
      }
    }
    if (!pos) pos = paquetMonde(w);
    f.q++;
    const pkt = deltaRelais ? { t: 'sl-w', gid: s.gid, q: f.q, m: pos, f: deltaRelais } : { t: 'sl-w', gid: s.gid, q: f.q, m: pos };
    if (api.flux(pid, pkt) !== false && deltaRelais) s.envoye[pid] = w.fjv;
  }
}

const NIVEAU_LIB = { normal: 'Normal', difficile: 'Difficile', expert: 'Expert' };

export const slitherOnline = {
  id: 'slither', name: 'Slither.io', short: 'Mange tout sur la nappe pour devenir la plus longue saucisse !', emoji: '🍟',
  minPlayers: 1, tele: true, neuf: true,
  defaults: { but: 0, temps: 0, bots: BOTS_DEFAUT, niveau: NIVEAU_DEFAUT },
  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Objectif de taille', seg(BUTS.map((n) => ({ value: n, label: n ? tailleTxt(n) : 'Sans limite' })), st.but, (v) => set({ but: v }))),
    h('label', { class: 'field' }, 'Limite de temps', seg(TEMPS.map((n) => ({ value: n, label: n ? `${n} min` : 'Aucune' })), st.temps, (v) => set({ temps: v }))),
    h('label', { class: 'field' }, 'Bots sur la nappe', seg(BOTS_CHOIX.map((n) => ({ value: n, label: n ? String(n) : 'Aucun' })), st.bots, (v) => set({ bots: v }))),
    h('label', { class: 'field' }, 'Niveau des bots', seg(NIVEAUX.map((n) => ({ value: n, label: NIVEAU_LIB[n] })), NIVEAUX.includes(st.niveau) ? st.niveau : NIVEAU_DEFAUT, (v) => set({ niveau: v })))),

  init(room, st) {
    const opts = { but: BUTS.includes(st.but) ? st.but : 0, temps: TEMPS.includes(st.temps) ? st.temps : 0, niveau: NIVEAUX.includes(st.niveau) ? st.niveau : NIVEAU_DEFAUT };
    const bots = Math.max(0, Math.min(BOTS_MAX, st.bots == null ? BOTS_DEFAUT : Math.floor(Number(st.bots) || 0)));
    const w = creerMonde(persosDe(room), bots, opts);
    w.goAt = null;
    return {
      gid: Math.random().toString(36).slice(2, 8), st: { ...st }, phase: 'ready', until: READY, world: w,
      input: {}, mseq: 0, msg: {}, evLu: w.evn, evs: [], envoye: {}, flux: { d: -1e9, r: -1e9, q: 0 },
      results: null, gagnant: -1, lastHud: 0,
    };
  },

  action(room, s, pid, a) {
    if (!a || typeof a !== 'object' || !s.world) return false;
    if (a.type === 'c') {
      const e = entiteDe(s, pid);
      if (!e) return false;
      const x = Math.max(-1, Math.min(1, Number(a.x) || 0)), y = Math.max(-1, Math.min(1, Number(a.y) || 0));
      const boost = !!a.b;
      const q = Number(a.q), avant = s.input[pid];
      if (Number.isFinite(q) && avant && avant.q != null && q <= avant.q && q > avant.q - 1e7) return false;
      s.input[pid] = { x, y, boost, at: s.world.t, q: Number.isFinite(q) ? q : null };
      return false;
    }
    if (a.type === 'sync') { s.envoye[pid] = -1; return false; }
    if (a.type === 'respawn') { if (s.phase === 'jeu') rejouerMaintenant(s.world, entiteDe(s, pid)); return false; }
    if (a.type === 'stop' && pid === room.host && s.phase === 'jeu') {
      const g = classementFinal(s.world)[0];
      s.gagnant = g ? g.k : -1;
      s.phase = 'fin'; s.until = s.world.t + FIN; s.input = {};
      say(s, g ? `🏁 Partie terminée ! ${g.pid ? nameOf(room, g.pid) : g.nom} est la plus longue saucisse.` : '🏁 Partie terminée !');
      return true;
    }
    return false;
  },

  frame(room, s, dt, api) {
    const w = s.world;
    if (!w || s.phase === 'end') return false;
    let change = false;
    const go = s.phase === 'jeu';
    const vide = { x: 0, y: 0, boost: false }, c = { x: 0, y: 0, boost: false };
    const cmd = (e) => {
      const k = e.pid && s.input[e.pid];
      if (!k) return vide;
      const stale = w.t - k.at > REGLAGES.stale;
      c.x = stale ? 0 : k.x;
      c.y = stale ? 0 : k.y;
      c.boost = !stale && !!k.boost;
      return c;
    };
    // Avance exactement du dt de l'écran (60 / 120 / 144 Hz sans aucune image sautée ni doublée), découpé si dt > 1/60 s.
    const dts = Math.min(0.05, Math.max(0, dt));
    const n = Math.max(1, Math.ceil(dts / PAS));
    const sub = dts / n;
    for (let i = 0; i < n; i++) pas(w, sub, cmd, go);

    for (const ev of w.ev) {
      if (ev.n <= s.evLu) continue;
      s.evLu = ev.n;
      if (ev.k === 'mort') {
        const e = w.e[ev.e], par = ev.par >= 0 ? w.e[ev.par] : null;
        const qui = par ? (par.pid ? nameOf(room, par.pid) : par.nom) : '';
        if (e.pid) {
          const txt = ev.comment === 'boost' ? `⚡ ${qui} t'a percuté en plein boost !`
            : ev.comment === 'tete' ? `💥 ${qui} t'a avalé en tête-à-tête !`
            : ev.comment === 'choc' ? `💥 Double K.-O. face à ${qui} !`
            : `💥 Tu as foncé dans ${qui} !`;
          tell(s, e.pid, txt, 'bad');
          oups(room, e.pid);
        }
        if (par && par.pid && ev.comment !== 'choc') {
          const msg = ev.comment === 'boost' ? `⚡ Coup de boost fatal sur ${e.pid ? nameOf(room, e.pid) : e.nom} !`
            : `🎉 Tu as éliminé ${e.pid ? nameOf(room, e.pid) : e.nom} !`;
          tell(s, par.pid, msg, 'good');
        }
        s.evs.push({ n: ev.n, k: 'mort', e: ev.e, par: ev.par, x: ev.x, y: ev.y, c: ev.c });
        change = true;
      } else if (ev.k === 'festin') {
        s.evs.push({ n: ev.n, k: 'festin', e: ev.e });
        change = true;
      } else if (ev.k === 'retour' && go) {
        s.evs.push({ n: ev.n, k: 'retour', e: ev.e });
        change = true;
      }
    }
    if (s.evs.length > 16) s.evs.splice(0, s.evs.length - 16);

    // Mise à jour régulière du classement dans la vue (toutes les 0,8 s pendant le jeu).
    if (go && w.t - (s.lastHud || 0) >= 0.8) { s.lastHud = w.t; change = true; }

    envoyer(room, s, api);

    if (s.phase === 'ready' && w.t >= s.until) { s.phase = 'jeu'; w.goAt = w.t; say(s, 'Partez !'); return true; }
    if (s.phase === 'jeu') {
      const gagnant = w.but > 0 ? w.e.find((e) => e.vivant && e.taille >= w.but) : null;
      const tempsFini = (w.temps > 0 && w.t - w.goAt >= w.temps * 60) || w.t - w.goAt >= REGLAGES.max;
      if (gagnant || tempsFini) {
        const g = gagnant || classementFinal(w)[0];
        s.gagnant = g.k;
        s.phase = 'fin'; s.until = w.t + FIN; s.input = {};
        say(s, gagnant
          ? `🏆 ${g.pid ? nameOf(room, g.pid) : g.nom} atteint ${tailleTxt(w.but)} !`
          : `⏱️ Temps écoulé ! ${g.pid ? nameOf(room, g.pid) : g.nom} gagne avec ${tailleTxt(Math.max(g.vivant ? g.taille : 0, g.record))}.`);
        return true;
      }
    }
    if (s.phase === 'fin' && w.t >= s.until) { finir(room, s); return true; }
    return change;
  },

  restore(room, s) { s.input = {}; s.envoye = {}; },

  onJoin(room, s, pid) {
    if (!s.world || s.phase === 'end') return;
    const e = entiteDe(s, pid);
    if (e) { e.absent = false; return; }
    const p = playerOf(room, pid);
    if (p) ajouterPerso(s.world, { pid, nom: p.name, couleur: nettoyerPerso(p.perso).couleur });
    s.envoye[pid] = -1;
  },
  onLeave(room, s, pid) {
    const e = entiteDe(s, pid);
    if (e) { e.absent = true; e.boost = false; }
    delete s.input[pid];
    delete s.envoye[pid];
  },

  view(room, s, pid) {
    const w = s.world;
    const persos = w.e.map((e) => {
      const p = e.pid ? playerOf(room, e.pid) : null;
      return {
        k: e.k, pid: e.pid, nom: p ? p.name : e.nom, bot: e.bot, couleur: e.couleur,
        taille: Math.round(e.vivant ? e.taille : 0), record: Math.round(e.record),
        perso: e.bot ? BOTS_PERSO[e.k % BOTS_PERSO.length] : p && p.perso ? p.perso : null,
        vivant: e.vivant, kills: e.kills, morts: e.morts,
      };
    });
    const v = {
      gid: s.gid, tele: !!room.tvHost, phase: s.phase, persos, but: w.but, temps: w.temps,
      say: s.say || null, evs: s.evs.slice(),
      reste: s.phase === 'ready' || s.phase === 'fin' ? Math.max(0, s.until - w.t) : 0,
      chrono: w.goAt != null ? Math.max(0, w.t - w.goAt) : 0,
      gagnant: s.gagnant, W: w.W, H: w.H,
    };
    if (s.results) v.results = s.results;
    if (s.titres) v.titres = s.titres;
    if (pid === TV_PID) {
      if (room.tvHost) v.world = w;
      return v;
    }
    const e = entiteDe(s, pid);
    v.me = e ? e.k : -1;
    v.msg = s.msg[pid] || null;
    // Écran de mort : bilan de la vie qui vient de finir (seulement pendant les secondes avant le retour).
    v.mort = e && !e.vivant && e.bilan && s.phase === 'jeu'
      ? { id: e.morts, par: e.bilan.par, comment: e.bilan.comment, max: e.bilan.max, duree: e.bilan.duree, kills: e.bilan.kills, retour: Math.max(0, e.mort - w.t) } : null;
    return v;
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone & ordinateur ----------
  mount(root, g) {
    const tete = h('span', { class: 'sl-tete', 'aria-hidden': 'true' });
    const who = h('b');
    const status = h('small');
    const chip = h('div', { class: 'mt-chip' }, tete, h('span', { class: 'mt-chip-t' }, who, status));
    const finBtn = h('button', {
      class: 'mt-rond sl-fin hidden', 'aria-label': 'Terminer la partie', title: 'Terminer la partie',
      onclick: () => g.send({ type: 'stop' }),
    }, '🏁');

    const areneBox = h('div', { class: 'sl-vue' });
    const miniCv = h('canvas', { class: 'sl-mini', width: 160, height: 90, 'aria-hidden': 'true' });
    const top = h('ol', { class: 'sl-top' });
    const fond = h('div', { class: 'sl-fond' }, areneBox, h('div', { class: 'sl-coin' }, miniCv, top));

    const m = manette(g, {
      deuxD: true, libre: false, fond, raccourcis: true,
      bouton: { ic: '⚡', texte: 'Boost', aria: 'Boost (maintenir)' },
      aideStick: 'Joystick : glisse le pouce pour tourner la saucisse (ou souris / flèches)',
      peutJouer: () => !!view && view.me >= 0 && view.phase === 'jeu',
      onXY: (vx, vy) => {
        if (vx || vy) { modeSouris = false; lisseStop(); x = vx; y = vy; envoyer(); }
      },
      onBouton: (v) => { boostStick = v; majBoost(); },
    });
    m.el.classList.add('sl-manette');
    const aide = aideDebut(m.el, 'slither', {
      tactile: [['👆', 'Glisse le pouce gauche pour tourner ta saucisse'], ['⚡', 'Maintiens Boost à droite pour foncer (ça coûte de la longueur)'],
        ['💥', 'Ta tête contre le corps d\'un autre : tu explose. Fais-les foncer dans toi !']],
      clavier: [['💻', 'La souris guide ta saucisse, clic pour booster'], ['🎮', 'Ou flèches / ZQSD, Espace pour booster'],
        ['💥', 'Ta tête contre le corps d\'un autre : tu explose. Fais-les foncer dans toi !'], ['⚙️', 'Échap menu · F plein écran · M son']],
    });
    m.infos.append(chip, finBtn);
    const endBox = h('div', { class: 'col hidden' });
    const spect = h('p', { class: 'status-line hidden' }, '👀 La partie est pleine : tu joueras à la prochaine.');
    const jn = monde('online', spect, endBox);
    root.append(m.el, jn);

    const mort = ecranMort(m.el, { onRejouer: () => g.send({ type: 'respawn' }) });
    const alerte = alerteDanger(m.el);
    /** Ce que dit l'écran de mort : qui, comment, et les chiffres de la vie qui vient de finir. */
    function infoMort(v) {
      const d = v.mort;
      if (!d) return null;
      const t = d.par >= 0 ? v.persos[d.par] : null, qui = t ? t.nom : '';
      const phrase = !t ? 'Tu as foncé dans une autre saucisse' : d.comment === 'boost' ? `${qui} t'a percuté en plein boost`
        : d.comment === 'tete' ? `${qui} t'a avalé en tête-à-tête` : d.comment === 'choc' ? `Double K.-O. face à ${qui}` : `Tu as foncé dans ${qui}`;
      return { id: d.id, tueur: t ? { nom: t.nom, perso: t.perso, couleur: t.couleur } : null, phrase, retour: d.retour,
        stats: [[tailleTxt(d.max), 'taille max'], [dureeTxt(d.duree), 'en vie'], [d.kills, d.kills > 1 ? 'éliminations' : 'élimination']] };
    }
    let view = null, lastMsg = 0, ended = false, teteCle = '', figTete = null, lastSay = 0, evVu = 0, titresUi = null;
    let x = 0, y = 0, boostStick = false, boostSouris = false, boost = false, modeSouris = false;
    let sentAt = 0, sendT = null, lastSent = '', q = Date.now();

    const majBoost = () => {
      const b = (boostStick || boostSouris) && !!view && view.phase === 'jeu';
      if (b === boost) return;
      boost = b;
      m.bouton.classList.toggle('appui', boost);
      envoyer(true);
    };

    const envoyer = (vite = false) => {
      const cle = `${x},${y},${boost ? 1 : 0}`;
      if (cle === lastSent && !vite) return;
      const local = !!(g.partieLocale && g.partieLocale());
      if (!local) {
        const t = performance.now();
        const ecart = g.rapide && g.rapide() ? 25 : 90;
        if (!vite && t - sentAt < ecart) {
          if (!sendT) sendT = setTimeout(() => { sendT = null; envoyer(true); }, ecart - (t - sentAt));
          return;
        }
        sentAt = t;
      }
      clearTimeout(sendT); sendT = null;
      lastSent = cle;
      q = Math.max(q + 1, Date.now());
      (g.vite || g.send)({ type: 'c', x, y, b: boost ? 1 : 0, q });
    };
    const keep = setInterval(() => { if ((x || y || boost) && view && view.phase === 'jeu') envoyer(true); }, 900);

    // Sensibilité « douce » de la souris (réglage de l'appareil, js/online/souris.js) : la direction envoyée tourne au plus
    // à `vmax` rad/s derrière le curseur, image par image. « Normale » et « vive » : direction envoyée tout de suite.
    let angCible = 0, angCur = null, lisseRaf = 0, lisseTs = 0;
    const lisseStop = () => { if (lisseRaf) cancelAnimationFrame(lisseRaf); lisseRaf = 0; lisseTs = 0; angCur = null; };
    const lisse = (ts) => {
      lisseRaf = 0;
      if (detruit || angCur == null) return;
      const dt = lisseTs ? Math.min(0.1, Math.max(0, (ts - lisseTs) / 1000)) : 1 / 60;
      lisseTs = ts;
      angCur = suivreAngle(angCur, angCible, reglageSouris().vmax, dt);
      x = Math.round(Math.cos(angCur) * 1000) / 1000;
      y = Math.round(Math.sin(angCur) * 1000) / 1000;
      envoyer();
      if (angCur !== angCible) lisseRaf = requestAnimationFrame(lisse); else lisseTs = 0;
    };

    // Commande à la souris sur ordinateur (en Online / Local où on voit sa saucisse au centre).
    const surSourisMove = (e) => {
      if (e.pointerType !== 'mouse' || !view || view.tele || view.phase !== 'jeu') return;
      const r = m.el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      const sens = reglageSouris();
      if (d < sens.zone) return;
      modeSouris = true;
      if (sens.vmax === Infinity) {
        lisseStop();
        x = Math.round((dx / d) * 1000) / 1000;
        y = Math.round((dy / d) * 1000) / 1000;
        envoyer();
        return;
      }
      angCible = Math.atan2(dy, dx);
      if (angCur == null) angCur = x || y ? Math.atan2(y, x) : angCible;
      if (!lisseRaf) lisseRaf = requestAnimationFrame(lisse);
    };
    const surSourisDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !view || view.tele || view.phase !== 'jeu') return;
      if (e.target && e.target.closest && e.target.closest('.mt-haut')) return;
      e.stopPropagation();
      boostSouris = true;
      modeSouris = true;
      majBoost();
    };
    const surSourisUp = (e) => {
      if (e.pointerType !== 'mouse' || !boostSouris) return;
      boostSouris = false;
      majBoost();
    };
    const surBlur = () => { if (boostSouris) { boostSouris = false; majBoost(); } };
    m.el.addEventListener('pointermove', surSourisMove);
    m.el.addEventListener('pointerdown', surSourisDown, true);
    window.addEventListener('pointerup', surSourisUp);
    window.addEventListener('blur', surBlur);

    // ---- L'arène sur téléphone / ordinateur (Online sans télé ou Local) ----
    const arene = creerArene(areneBox);
    const distante = mondeDistant();
    let raf = 0, lastTs = 0, lastSec = null, parti = false, gidVu = null, syncAt = 0, retard = 0, miniAt = 0, alerteAt = 0, detruit = false;
    const enLigne = () => !!view && !view.tele && view.phase !== 'end';
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => arene.resize()) : null;
    if (ro) ro.observe(areneBox);
    let deadline = 0;

    function mondeIci() {
      const loc = g.partieLocale ? g.partieLocale() : null;
      if (loc && loc.gid === view.gid && loc.world) return loc.world;
      return distante.monde(performance.now() / 1000);
    }

    const info = { persos: [], suivre: -1, lite: false, vue: VUE.min };
    const lent = surveillerImages();   // sous 30 images/s : mode allégé tout seul (lot 3.3)
    let vueBut = VUE.min;
    const demanderNourriture = () => { const t = performance.now(); if (t - syncAt > 1500) { syncAt = t; g.send({ type: 'sync' }); } };

    const boucle = (ts) => {
      raf = requestAnimationFrame(boucle);
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      compteARebours();
      if (!enLigne()) return;
      const w = mondeIci();
      if (!w || !w.e) return;
      lent.image();
      info.lite = document.documentElement.classList.contains('lite');
      info.suivre = view.me;
      const moiW = view.me >= 0 ? w.e.find((e) => e.k === view.me) : null;
      if (ts - miniAt > 260) {
        miniAt = ts;
        arene.mini(miniCv, w, info);
        vueBut = moiW && moiW.vivant ? champVue(moiW.taille) : VUE.min;
      }
      info.vue += (vueBut - info.vue) * Math.min(1, dt * 1.8);
      if (areneBox.isConnected && areneBox.clientWidth) arene.draw(w, info, dt);
      if (ts - alerteAt > 220) {   // danger : tête plus grosse qui fonce sur moi, corps juste devant
        alerteAt = ts;
        const tete = moiW && moiW.vivant && moiW.pts && moiW.pts[0];
        alerte.maj(tete && view.phase === 'jeu' ? menace(w, view.me) : null,
          { de: tete ? { x: tete[0], y: tete[1] } : null, vue: info.vue, diff: (a, b, ax) => (ax === 'x' ? diffX(a, b, w.W) : diffY(a, b, w.H)) });
      }
      // Grise le bouton Boost quand la saucisse est trop courte.
      if (moiW) m.bouton.classList.toggle('bloque', moiW.vivant && moiW.taille <= REGLAGES.boostMin);
    };
    raf = requestAnimationFrame(boucle);

    areneBox.__slither = () => ({
      local: !!(g.partieLocale && g.partieLocale()),
      distante: distante.etat(),
      arene: arene.etat(),
      vue: info.vue, vueBut, modeSouris, boost,
      effets: (info.persos || []).map((p) => (p && p.perso && p.perso.effets) || null), // ce que le téléphone sait des effets de chacun (tests)
    });

    function compteARebours() {
      if (!view || view.phase !== 'ready') return;
      const s = Math.ceil(deadline - performance.now() / 1000);
      if (s >= 1 && s <= 3 && s !== lastSec) { lastSec = s; m.message(String(s), 'num'); sfx.tick(); }
    }

    function peindreTete(p) {
      const cle = JSON.stringify(p.perso || null) + p.couleur;
      if (cle === teteCle) return;
      teteCle = cle;
      import('../perso.js').then(({ creerPerso }) => {
        if (detruit || cle !== teteCle) return;
        if (figTete) figTete.destroy();
        figTete = creerPerso({ perso: { ...(p.perso || {}), couleur: p.couleur }, tete: true, saut: false, toucher: false, vivant: false });
        tete.replaceChildren(figTete.el);
      });
    }

    function peindreTop(v) {
      const tri = v.persos.slice().sort((a, b) => b.taille - a.taille || b.record - a.record);
      const lignes = tri.slice(0, 4);
      const moi = tri.findIndex((p) => p.k === v.me);
      if (moi >= 4) lignes.push(tri[moi]);
      top.replaceChildren(...lignes.map((p) => h('li', { class: p.k === v.me ? 'moi' : '', style: { '--c': couleurHex(p.couleur) } },
        h('span', { class: 'sl-rang' }, String(tri.indexOf(p) + 1)),
        h('span', { class: 'sl-n' }, p.k === v.me ? 'Toi' : p.nom),
        h('b', null, tailleTxt(p.taille)))));
    }

    function fin(v) {
      const moiRes = v.me >= 0 ? v.results.find((r) => r.k === v.me) : null;
      if (moiRes && noterPartie('slither', { cle: v.gid, place: v.results.length > 1 ? moiRes.place : 0, mesure: moiRes.taille })) annoncerEffets('slither');
      const topRes = v.results.slice(0, 8);
      if (v.me >= 0 && !topRes.some((r) => r.k === v.me)) {
        const moiR = v.results.find((r) => r.k === v.me);
        if (moiR) topRes.push(moiR);
      }
      const liste = topRes.map((r) => {
        const p = v.persos.find((x2) => x2.k === r.k) || {};
        return {
          name: (p.bot ? '🤖 ' : '') + (p.nom || '?'), score: r.taille, label: tailleTxt(r.taille),
          rank: r.place, me: r.k === v.me,
          perso: p.perso ? { ...p.perso, couleur: p.couleur } : { couleur: p.couleur },
        };
      });
      if (titresUi) titresUi.destroy();
      titresUi = cartesTitres(v.titres, (ref) => { const p = v.persos.find((x2) => x2.k === ref); return p ? { nom: p.nom, bot: p.bot, moi: p.k === v.me, perso: p.perso, couleur: p.couleur } : null; });
      return [
        h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🍟'), h('h2', null, 'Fin du festin !')),
        podium(liste),
        titresUi ? titresUi.el : null,
        h('p', { class: 'muted small center' }, v.but ? `Objectif : ${tailleTxt(v.but)}.` : 'Meilleure longueur atteinte pendant la partie.'),
        g.hostBar(),
      ];
    }

    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        void r;
        if (v.gid !== gidVu) { gidVu = v.gid; distante.vider(); lastSec = null; parti = false; evVu = 0; lastSay = 0; }
        const avant = view;
        view = v;
        info.persos = [];
        for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot, moi: p.k === v.me };
        const joue = v.me >= 0 && v.phase !== 'end';
        m.montrer(joue);
        m.el.classList.toggle('sl-en-ligne', !v.tele);
        finBtn.classList.toggle('hidden', !g.isHost || v.phase !== 'jeu');
        spect.classList.toggle('hidden', v.me >= 0 || v.phase === 'end');
        endBox.classList.toggle('hidden', v.phase !== 'end');
        m.maj();
        if (v.phase === 'end') {
          if (!ended) { ended = true; endBox.replaceChildren(...fin(v)); }
          return;
        }
        ended = false;
        if (v.phase === 'ready' && (!avant || avant.phase !== 'ready' || avant.gid !== v.gid)) deadline = performance.now() / 1000 + v.reste;
        const moi = v.persos.find((p) => p.k === v.me);
        if (moi) {
          peindreTete(moi);
          m.el.style.setProperty('--mt-eq', couleurHex(moi.couleur));
          const rang = v.persos.filter((p) => p.taille > moi.taille).length + 1;
          setText(who, `${moi.vivant ? tailleTxt(moi.taille) : 'Retour…'} · ${ordinal(rang)}`);
          const sous = v.but ? `But : ${tailleTxt(v.but)}` : `Record : ${tailleTxt(moi.record)}`;
          setText(status, sous + (v.temps ? ` · ${v.temps} min` : ''));
        }
        const dMort = v.phase === 'jeu' ? infoMort(v) : null;
        // Statistiques de CET appareil (lot 2.6) : la vie qui vient de finir, comptée une fois.
        if (dMort && v.me >= 0 && noterMort('slither', { cle: v.gid + ':' + v.mort.id, cause: v.mort.comment || 'corps', vie: v.mort.duree, mesure: v.mort.max })) annoncerEffets('slither');
        if (dMort) aide.cacher(); else if (v.me >= 0 && v.phase === 'jeu') aide.montrer();
        mort.maj(dMort);
        m.etat(v.phase === 'jeu' ? '' : 'attente');
        peindreTop(v);
        m.centre(v.phase === 'ready'
          ? (v.tele ? '🍟 Regarde la télé : mange les condiments et fais-toi couper les autres !' : '🍟 Mange tout sur la nappe ! Maintiens Boost pour couper la route aux autres.')
          : null);
        if (v.say && v.say.n !== lastSay) {
          const premier = !lastSay; lastSay = v.say.n;
          if (!premier || v.phase !== 'ready') {
            if (v.say.text === 'Partez !') { if (!parti) { parti = true; m.message('Partez !', 'good'); buzz(60); sfx.go(); } }
            else if (v.say.text) m.message(v.say.text, 'good');
          }
        }
        if (!evVu) evVu = (v.evs || []).reduce((a, e) => Math.max(a, e.n), 0) || 1;
        for (const ev of v.evs || []) {
          if (ev.n <= evVu) continue;
          evVu = ev.n;
          if (ev.k === 'mort') {
            arene.exploser(ev.x, ev.y, ev.c);
            arene.reagir(ev.par, 'joie');
            if (ev.e === v.me) { secouer(areneBox, 0.9); buzz(motifVibration(0.9)); }
            else if (ev.par === v.me) { secouer(areneBox, 0.5); buzz(motifVibration(0.5)); }
          } else if (ev.k === 'festin') {
            arene.reagir(ev.e, 'joie');
          }
        }
        if (v.msg && v.msg.n !== lastMsg) {
          const first = !lastMsg; lastMsg = v.msg.n;
          if (!first || v.phase === 'jeu') {
            if (!(dMort && v.msg.tone === 'bad')) m.message(v.msg.text, v.msg.tone);
            if (v.msg.tone === 'good') sfx.ok(); else if (v.msg.tone === 'bad') sfx.bad();
          }
        }
      },
      onMessage(msg) {
        if (!msg || !view || msg.gid !== view.gid) return;
        if (g.partieLocale && g.partieLocale()) return;
        if (msg.t === 'sl-f') { if (distante.recevoirNourriture(msg) === 'sync') demanderNourriture(); return; }
        if (msg.t === 'sl-w' && msg.m) {
          if (msg.f && distante.recevoirNourriture(msg.f) === 'sync') demanderNourriture();
          distante.recevoirFlux(msg.m, performance.now() / 1000);
          if (msg.m.fv > distante.version) {
            if (!retard) retard = performance.now();
            else if (performance.now() - retard > 1500) { retard = 0; demanderNourriture(); }
          } else retard = 0;
        }
      },
      destroy() {
        detruit = true;
        clearInterval(keep); clearTimeout(sendT); cancelAnimationFrame(raf); lisseStop();
        m.el.removeEventListener('pointermove', surSourisMove);
        m.el.removeEventListener('pointerdown', surSourisDown, true);
        window.removeEventListener('pointerup', surSourisUp);
        window.removeEventListener('blur', surBlur);
        if (ro) ro.disconnect();
        if (figTete) figTete.destroy();
        if (titresUi) titresUi.destroy();
        arene.destroy();
        lent.destroy();
        aide.destroy();
        mort.destroy();
        alerte.destroy();
        m.destroy();
        if (x || y || boost) g.send({ type: 'c', x: 0, y: 0, b: 0, q: Math.max(q + 1, Date.now()) });
      },
    };
  },

  // ---------- Image de la télé, dessinée par le téléphone de l'hôte et envoyée en vidéo (diffusion.js) ----------
  video(taille) {
    const dessin = creerArene(document.createElement('div'), { fixe: taille });
    const info = { persos: [], suivre: -1, lite: false };
    let lu = -1e9, gid = '';
    return {
      cv: dessin.cv,
      image: (room, s, dt) => {
        if (!s.world || s.phase === 'end') return false;
        const t = performance.now();
        if (t - lu > 500 || gid !== s.gid) {
          lu = t; gid = s.gid;
          const v = this.view(room, s, TV_PID);
          info.persos = [];
          for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot };
        }
        info.lite = document.documentElement.classList.contains('lite');
        dessin.draw(s.world, info, dt);
        return true;
      },
      destroy: () => dessin.destroy(),
    };
  },

  // ---------- Télé : toute l'énorme nappe à gauche, top 8 + joueurs à droite ----------
  tvMount(root) {
    const areneBox = h('div', { class: 'sl-tv-carte' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say hidden' }, big.el);
    const titre = h('div', { class: 'cq-tv-titre' });
    const liste = h('ol', { class: 'cq-tv-liste' });
    const chrono = h('div', { class: 'cq-tv-chrono' });
    const cote = h('div', { class: 'cq-tv-cote' }, h('h2', null, '🍟 Slither.io'), titre, liste, chrono);
    const jeu = h('div', { class: 'cq-tv-jeu' }, areneBox, sayBox);
    const finEl = h('div', { class: 'tv-end hidden' });
    const main = h('div', { class: 'tv-fill sl-tv-root' }, h('div', { class: 'cq-tv' }, jeu, cote), finEl);
    root.append(main);

    const arene = creerArene(areneBox);
    const distante = mondeDistant();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => arene.resize()) : null;
    if (ro) ro.observe(areneBox);
    let v = null, raf = 0, last = 0, lastSay = 0, sayT = null, fini = false, gidVu = null, evVu = 0, lastSec = null, deadline = 0, listeCle = '', chronoTxt = '', titresUi = null;
    const info = { persos: [], suivre: -1, lite: false };
    const lignes = new Map();
    let enVideo = false; // le téléphone de l'hôte envoie l'image : la télé ne dessine plus

    const shout = (text, keep = false) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !text);
      sayBox.classList.toggle('num', /^\d$/.test(text));
      if (text) big.set(text);
      if (text && !keep) sayT = setTimeout(() => sayBox.classList.add('hidden'), 2600);
    };

    function peindreListe() {
      const tri = v.persos.slice().sort((a, b) => b.taille - a.taille || b.record - a.record);
      const maxT = Math.max(v.but || 150, tri[0] ? tri[0].taille : 100);
      // Garde le top 8 + tous les humains pour ne jamais déborder de l'écran télé même avec 15+ bots.
      const vus = tri.slice(0, 8);
      for (const p of tri.slice(8)) if (!p.bot && vus.length < 11) vus.push(p);
      const cle = vus.map((p) => p.k).join(',');
      if (cle !== listeCle) {
        listeCle = cle;
        liste.replaceChildren(...vus.map((p) => {
          let l = lignes.get(p.k);
          if (!l) {
            const barre = h('i');
            const val = h('b');
            l = { el: h('li', null, h('span', { class: 'cq-tv-nom' }), val, h('span', { class: 'cq-tv-barre' }, barre)), barre, val, txt: '', nom: '' };
            lignes.set(p.k, l);
          }
          return l.el;
        }));
      }
      for (const p of vus) {
        const l = lignes.get(p.k);
        l.el.style.setProperty('--c', couleurHex(p.couleur));
        l.el.classList.toggle('mort', !p.vivant);
        const nom = (p.bot ? '🤖 ' : '') + p.nom;
        if (l.nom !== nom) { l.nom = nom; setText(l.el.firstChild, nom); }
        const t = tailleTxt(p.taille);
        if (t !== l.txt) { l.txt = t; setText(l.val, t); }
        l.barre.style.width = `${Math.min(100, (p.taille / maxT) * 100)}%`;
      }
    }

    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || v.phase === 'end') return;
      if (v.phase === 'ready') {
        const n = Math.ceil(deadline - performance.now() / 1000);
        if (n !== lastSec && n > 0 && n <= 3) { lastSec = n; shout(String(n), true); sfx.tick(); }
      }
      const w = v.world || distante.monde(performance.now() / 1000);
      if (!w || !w.e) return;
      info.lite = document.documentElement.classList.contains('lite');
      if (!enVideo && areneBox.isConnected && areneBox.clientWidth) arene.draw(w, info, dt);
      if (v.world && v.phase === 'jeu') {
        const t = Math.max(0, w.t - (w.goAt || 0));
        const txt = w.temps ? `⏱️ ${tempsTxt(Math.max(0, w.temps * 60 - t))}` : `⏱️ ${tempsTxt(t)}`;
        if (txt !== chronoTxt) { chronoTxt = txt; setText(chrono, txt); chrono.classList.toggle('low', !!w.temps && w.temps * 60 - t <= 15); }
      }
    };
    raf = requestAnimationFrame(loop);
    areneBox.__slither = () => ({ distante: distante.etat(), arene: arene.etat() });

    return {
      video: { boite: areneBox, apres: areneBox.lastElementChild, enJeu: () => !!v && v.phase !== 'end', montrer(oui) { enVideo = oui; areneBox.classList.toggle('en-video', oui); } },
      update(room, nv) {
        void room;
        if (nv.gid !== gidVu) { gidVu = nv.gid; distante.vider(); evVu = 0; lastSec = null; }
        const avant = v;
        v = nv;
        info.persos = [];
        for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot };
        main.firstChild.classList.toggle('hidden', v.phase === 'end');
        finEl.classList.toggle('hidden', v.phase !== 'end');
        if (v.phase === 'end') {
          if (!fini) {
            fini = true;
            const l = v.results.slice(0, 8).map((r) => {
              const p = v.persos.find((x) => x.k === r.k) || {};
              return {
                name: (p.bot ? '🤖 ' : '') + (p.nom || '?'), score: r.taille, label: tailleTxt(r.taille),
                rank: r.place, perso: p.perso ? { ...p.perso, couleur: p.couleur } : { couleur: p.couleur },
              };
            });
            if (titresUi) titresUi.destroy();
            titresUi = cartesTitres(v.titres, (ref) => { const p = v.persos.find((x) => x.k === ref); return p ? { nom: p.nom, bot: p.bot, perso: p.perso, couleur: p.couleur } : null; });
            finEl.replaceChildren(h('h1', null, '🍟 Fin du festin !'), h('div', { class: 'tv-end-corps' }, h('div', { class: 'tv-podium' }, podium(l)), titresUi ? titresUi.el : null));
          }
          return;
        }
        fini = false;
        if (v.phase === 'ready' && (!avant || avant.phase !== 'ready' || avant.gid !== v.gid)) deadline = performance.now() / 1000 + v.reste;
        const sous = v.but ? `Objectif : ${tailleTxt(v.but)}` : v.temps ? `Plus longue en ${v.temps} min` : 'Mode sans limite';
        setText(titre, sous + (v.but && v.temps ? ` · ${v.temps} min` : ''));
        if (!v.world) {
          const t = v.temps ? `⏱️ ${tempsTxt(Math.max(0, v.temps * 60 - v.chrono))}` : `⏱️ ${tempsTxt(v.chrono)}`;
          if (v.phase === 'jeu' && t !== chronoTxt) { chronoTxt = t; setText(chrono, t); }
        }
        peindreListe();
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.say.text) { shout(v.say.text, false); if (v.say.text === 'Partez !') sfx.go(); else if (v.phase === 'fin') sfx.ok(); }
        }
        if (!evVu) evVu = (v.evs || []).reduce((a, e) => Math.max(a, e.n), 0) || 1;
        for (const ev of v.evs || []) {
          if (ev.n <= evVu) continue;
          evVu = ev.n;
          if (ev.k === 'mort') { arene.exploser(ev.x, ev.y, ev.c); arene.reagir(ev.par, 'joie'); sfx.bad(); secouer(areneBox, 0.25); }
          else if (ev.k === 'festin') { arene.reagir(ev.e, 'joie'); sfx.pop(); }
        }
      },
      onMessage(msg) {
        if (!msg || !v || msg.gid !== v.gid || v.world) return;
        if (msg.t === 'sl-f') distante.recevoirNourriture(msg);
        else if (msg.t === 'sl-w' && msg.m) { if (msg.f) distante.recevoirNourriture(msg.f); distante.recevoirFlux(msg.m, performance.now() / 1000); }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); if (titresUi) titresUi.destroy(); arene.destroy(); },
    };
  },
};

function tempsTxt(s) { s = Math.floor(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
