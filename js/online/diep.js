// Diep.io (Local solo, Online et TV Mode) : 49 classes de l'arbre + 5 classes Sandbox,
// 10 modes (FFA, 2 Teams, 4 Teams, Domination, Tag, Maze, Survival, Sandbox, Mothership, Breakout),
// grandes arènes, formules exactes Diep.io, bots IA humains, split-screen TV 1-4 joueurs, HUD fidèle.
import { h, setText, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { secouer, motifVibration } from '../secousse.js';
import { podium } from '../podium.js';
import { cartesTitres } from './titres.js';
import { noterMort, noterPartie } from '../stats-io.js';
import { rulesInfo } from '../common.js';
import { activePids, addScore, playerOf, TV_PID, tvSay } from './kit.js';
import { modeDe, monde } from '../partie.js';
import {
  TANKS, STATS_INFO, nomsStats, MODES, MODE_IDS, modeInfo,
  XP_CHOIX, BOTS_CHOIX, BOTS_DEFAUT, BOTS_MAX, TEMPS_CHOIX, SCORE_CHOIX, EQUIPES_CHOIX,
  TEAM_COLORS, REGLAGES, XP_NIVEAU, NIV_MAX,
  creerMonde, pas, pointsLibres, monterStat, mettreEnFileStat, evoluerChar,
  basculerDominator, actionSandbox, reapparaitreMaintenant, evolutionsPour, maxStatDe, appliquerAutoStats,
  classement, classementFinal, scoreTxt, paquetMonde, paquetCarte, mondeDistant, titresFin,
} from '../diep-core.js';
import { aideDebut, surOrdinateur } from './aide.js';
import { get, set } from '../store.js';
import { creerRenduDiep, dessinerMiniCarte, dessinerApercuChar, diepSfx } from '../diep-art.js';
import { raccourcisPC } from './raccourcis.js';
import { surveillerImages } from './leger.js';
import { niveauPing, texteMs } from './ping.js';

const PAS = REGLAGES.pas;
const FLUX = { direct: 1 / 20, relais: 1 / 10 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const entiteDe = (s, pid) => (s.world ? s.world.tanks.find((e) => e.pid === pid) : null);

function joueursDe(room) {
  return activePids(room).map((pid) => {
    const p = playerOf(room, pid);
    return { pid, nom: p ? p.name : '?' };
  });
}

/** Qui est derrière un titre de fin (carte de `cartesTitres`) : pas de personnage dans Diep.io, une pastille à la couleur de l'équipe. */
function qui(v, ref, me) {
  const r = (v.results || []).find((x) => x.id === ref);
  if (!r) return null;
  return { nom: r.nom, bot: r.bot, moi: !!me && r.pid === me, fond: r.team >= 0 ? TEAM_COLORS[r.team] : '#f6b73c' };
}

function finir(room, s) {
  const w = s.world;
  const cl = classementFinal(w);
  s.results = cl.map((e, i) => ({
    id: e.id, pid: e.pid, nom: e.nom, bot: e.bot, team: e.team, tank: e.tank,
    place: i + 1, score: Math.round(e.record), niv: e.niv, kills: e.kills, morts: e.morts,
  }));
  s.titres = titresFin(w); // résumé de fin avec titres (plan jeux .io, lot 2.4)
  if (cl.length > 1) {
    cl.slice(0, 3).forEach((e, i) => {
      if (e.pid && e.record > 0) addScore(room, e.pid, 3 - i);
    });
  }
  s.phase = 'end';
}

function envoyerFlux(room, s, api) {
  if (!api || !api.flux || !s.world) return;
  const w = s.world, f = s.flux;
  const teles = api.teles ? api.teles() : [];
  const dest = (room.tvHost ? teles : teles.concat(activePids(room))).filter((pid) => !api.distant || api.distant(pid));
  if (!dest.length) return;
  let nbRelais = 0;
  for (const pid of dest) if (api.rapide && !api.rapide(pid)) nbRelais++;
  const pasRelais = nbRelais >= 2 ? 1 / 7 : FLUX.relais;
  const d = w.t - f.d >= FLUX.direct - 1e-6;
  const r = w.t - f.r >= pasRelais - 1e-6;
  if (!d && !r) return;
  if (d) f.d = w.t;
  if (r) f.r = w.t;
  let carte = null;
  for (const pid of dest) {
    if (!((api.rapide ? api.rapide(pid) : true) ? d : r)) continue;
    if (!s.carteEnvoyee[pid] && api.sendTo) {
      if (!carte) carte = paquetCarte(w);
      api.sendTo(pid, { t: 'dp-c', gid: s.gid, c: carte });
      s.carteEnvoyee[pid] = true;
    }
    const focus = entiteDe(s, pid);
    const pkt = paquetMonde(w, focus || null);
    f.q++;
    api.flux(pid, { t: 'dp-w', gid: s.gid, q: f.q, m: pkt });
  }
}

function tempsTxt(s) {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const diepOnline = {
  id: 'diep',
  name: 'Diep.io',
  short: 'Fais évoluer ton char parmi 49 classes et domine les 10 modes de Diep.io !',
  emoji: '🎯',
  minPlayers: 1,
  tele: true, neuf: true,
  defaults: { mode: 'ffa', xp: 1, bots: BOTS_DEFAUT, equipes: 'equilibre', temps: 0, scoreBut: 0 },

  settingsForm(st, set) {
    const descEl = h('div', { class: 'muted small dp-mode-desc' }, modeInfo(st.mode).desc);
    const openOpts = h('div', { class: 'col' });
    const teamOpts = h('div', { class: 'col' });
    const majVis = (mId) => {
      const mi = modeInfo(mId);
      setText(descEl, mi.desc);
      openOpts.classList.toggle('hidden', !mi.open);
      teamOpts.classList.toggle('hidden', mi.teams === 0);
    };
    openOpts.append(
      h('label', { class: 'field' }, 'Limite de temps', seg(TEMPS_CHOIX.map((n) => ({ value: n, label: n ? `${n} min` : 'Aucune' })), st.temps, (v) => set({ temps: v }))),
      h('label', { class: 'field' }, 'Score cible', seg(SCORE_CHOIX.map((n) => ({ value: n, label: n ? scoreTxt(n) : 'Aucun' })), st.scoreBut, (v) => set({ scoreBut: v }))),
    );
    teamOpts.append(
      h('label', { class: 'field' }, 'Équipes (amis)', seg([
        { value: 'equilibre', label: 'Équilibrer' },
        { value: 'ensemble', label: 'Tous ensemble' },
      ], st.equipes, (v) => set({ equipes: v }))),
    );
    majVis(st.mode);

    return h('div', { class: 'col dp-settings' },
      h('label', { class: 'field' }, 'Mode de jeu',
        seg(MODES.map((m) => ({ value: m.id, label: m.nom })), st.mode, (v) => {
          set({ mode: v, bots: v === 'sandbox' ? 0 : (st.bots === 0 && st.mode === 'sandbox' ? BOTS_DEFAUT : st.bots) });
          majVis(v);
        })),
      descEl,
      h('label', { class: 'field' }, 'Vitesse d\'XP', seg(XP_CHOIX.map((n) => ({ value: n, label: n === 1 ? '×1 (Classique)' : `×${n}` })), st.xp, (v) => set({ xp: v }))),
      h('label', { class: 'field' }, 'Bots IA', seg(BOTS_CHOIX.map((n) => ({ value: n, label: n ? String(n) : 'Aucun' })), st.bots, (v) => set({ bots: v }))),
      teamOpts,
      openOpts,
    );
  },

  init(room, st) {
    const mode = MODE_IDS.includes(st.mode) ? st.mode : 'ffa';
    const bots = st.bots == null ? (mode === 'sandbox' ? 0 : BOTS_DEFAUT) : clamp(Math.floor(Number(st.bots) || 0), 0, BOTS_MAX);
    const w = creerMonde(joueursDe(room), bots, {
      mode, xp: st.xp, equipes: st.equipes, temps: st.temps, scoreBut: st.scoreBut, bots,
    });
    return {
      gid: Math.random().toString(36).slice(2, 8),
      st: { ...st, mode },
      phase: 'jeu',
      world: w,
      carteEnvoyee: {},
      flux: { d: -1e9, r: -1e9, q: 0 },
      lastHud: 0,
      results: null,
    };
  },

  action(room, s, pid, a) {
    if (!a || typeof a !== 'object' || !s.world || s.phase === 'end') return false;
    const w = s.world;
    const e = entiteDe(s, pid);
    if (a.type === 'c' && e) {
      e.in.ix = clamp(Number(a.x) || 0, -1, 1);
      e.in.iy = clamp(Number(a.y) || 0, -1, 1);
      if (Number.isFinite(a.a)) e.in.a = Number(a.a);
      e.in.fire = !!a.f;
      e.in.repel = !!a.r;
      if (a.af != null) e.in.autoFire = !!a.af;
      if (a.as != null) e.in.autoSpin = !!a.as;
      if (Number.isFinite(a.mx) && Number.isFinite(a.my)) {
        e.in.mx = Number(a.mx); e.in.my = Number(a.my); e.in.hasM = true;
      } else {
        e.in.hasM = false;
      }
      return false;
    }
    if (a.type === 'stat' && e) return a.queue ? mettreEnFileStat(e, a.i | 0) : monterStat(w, e, a.i | 0);
    if (a.type === 'opt' && e) {   // réglages du joueur : visée assistée et répartition automatique des stats (lot 1.6)
      e.assist = !!a.assist;
      e.autoStats = !!a.auto;
      appliquerAutoStats(w, e);
      return true;
    }
    if (a.type === 'evo' && e) return evoluerChar(w, e, String(a.id || ''));
    if (a.type === 'dom' && e) return basculerDominator(w, e);
    if (a.type === 'sb' && e) return actionSandbox(w, e, String(a.cmd || ''));
    if (a.type === 'respawn' && e) return reapparaitreMaintenant(w, e);
    if (a.type === 'sync') { s.carteEnvoyee[pid] = false; return false; }
    if (a.type === 'stop' && pid === room.host && s.phase === 'jeu') { finir(room, s); return true; }
    return false;
  },

  frame(room, s, dt, api) {
    const w = s.world;
    if (!w || s.phase === 'end') return false;
    const dts = Math.min(0.05, Math.max(0, dt));
    const n = Math.max(1, Math.ceil(dts / PAS));
    const sub = dts / n;
    let done = false;
    for (let i = 0; i < n; i++) if (pas(w, sub)) done = true;
    envoyerFlux(room, s, api);
    if (done || w.phase === 'done') { finir(room, s); return true; }
    if (w.t - s.lastHud >= 0.3) { s.lastHud = w.t; return true; }
    return false;
  },

  restore(room, s) { s.carteEnvoyee = {}; },
  onJoin(room, s, pid) { s.carteEnvoyee[pid] = false; },
  onLeave(room, s, pid) {
    const e = entiteDe(s, pid);
    if (e) { e.in.ix = 0; e.in.iy = 0; e.in.fire = false; e.in.repel = false; }
    delete s.carteEnvoyee[pid];
  },

  view(room, s, pid) {
    const w = s.world;
    const top = classement(w).slice(0, 8).map((e) => ({
      id: e.id, pid: e.pid, nom: e.nom, bot: e.bot, team: e.team, tank: e.tank,
      score: Math.round(e.score), niv: e.niv, vivant: e.vivant,
    }));
    const v = {
      gid: s.gid, tele: !!room.tvHost, phase: s.phase,
      mode: w.mode, modeNom: modeInfo(w.mode).nom, nbTeams: w.nbTeams,
      t: Math.round(w.t), temps: w.temps, scoreBut: w.scoreBut,
      top, annonces: w.annonces.slice(), winText: w.winText || '',
      results: s.results || null,
      titres: s.titres || null,
      modeInfo: resumeMode(w),
    };
    if (pid === TV_PID) { v.world = w; return v; }
    const me = entiteDe(s, pid);
    if (me) {
      const def = TANKS[me.tank] || TANKS.tank;
      const xp0 = XP_NIVEAU[me.niv - 1] || 0;
      const xp1 = me.niv < NIV_MAX ? XP_NIVEAU[me.niv] : xp0 + 1;
      const domDispo = w.mode === 'domination' && (me.pilotingDom || w.tanks.some((t) => t.dominator && t.team === me.team && !t.domPilot));
      v.me = {
        id: me.id, nom: me.nom, tank: me.tank, tankNom: def.name, team: me.team,
        niv: me.niv, score: Math.round(me.score), record: Math.round(me.record),
        xpPct: me.niv >= NIV_MAX ? 1 : clamp((me.xp - xp0) / Math.max(1, xp1 - xp0), 0, 1),
        hp: Math.round(me.hp), maxHp: Math.round(me.maxHp),
        vivant: me.vivant, respawn: Math.ceil(me.respawn),
        deathInfo: me.deathInfo || null, morts: me.morts,
        stats: me.stats.slice(),
        statMax: STATS_INFO.map((_, i) => maxStatDe(def, i)),
        statNoms: nomsStats(def),   // « Vitesse drones », « Santé pièges »… selon l'arme du char
        pts: pointsLibres(me),
        evos: evolutionsPour(me.tank, me.niv),
        kills: me.kills, god: me.god,
        assist: !!me.assist, auto: !!me.autoStats,
        predZoom: !!def.predatorZoom,
        domDispo: !!domDispo, pilotingDom: !!me.pilotingDom,
      };
    }
    return v;
  },

  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Écran joueur (Local solo, Online téléphone/PC, ou Manette TV Mode) ----------
  mount(root, g) {
    const areneBox = h('div', { class: 'dp-arene' });
    const miniCv = h('canvas', { class: 'dp-mini' });
    const topOl = h('ol', { class: 'dp-top' });
    const modeTag = h('div', { class: 'dp-mode-pill' });
    const bannerBox = h('div', { class: 'dp-banners' });
    const evoBox = h('div', { class: 'dp-evos' });

    // Panneau Stats fidèle au vrai Diep.io :
    // - Quand pts > 0 : déplié automatiquement en grand, fond plus foncé, badge "xN", petits "+" colorés à droite
    // - Quand pts === 0 : replié automatiquement dans le petit bouton "STATS" en bas à gauche (cliquable pour aperçu)
    const statsBadge = h('div', { class: 'dp-stats-pts hidden' });
    const statsBox = h('div', { class: 'dp-stats' });
    const statsBtn = h('button', {
      class: 'dp-stats-collapsed',
      onclick: (ev) => {
        ev.stopPropagation();
        statsManualOpen = !statsManualOpen;
        majStatsVis();
      },
    }, 'STATS');
    const statsRowsWrap = h('div', { class: 'dp-stats-rows' });
    statsBox.append(statsBadge, statsRowsWrap);

    const statRows = STATS_INFO.map((st, idx) => {
      const nomEl = h('span', { class: 'dp-stat-n' }, st.nom);
      const segs = Array.from({ length: 10 }, () => h('i'));
      const plus = h('span', { class: 'dp-stat-plus' }, '+');
      const btn = h('button', {
        class: 'dp-stat-row',
        style: `--sc:${st.couleur}`,
        onclick: (ev) => {
          ev.stopPropagation();
          g.send({ type: 'stat', i: idx, queue: keys.has('KeyM') });
        },
      }, h('span', { class: 'dp-stat-k' }, String(idx + 1)), nomEl, h('span', { class: 'dp-stat-bars' }, ...segs), plus);
      statsRowsWrap.append(btn);
      return { btn, segs, plus, nomEl, nom: st.nom };
    });

    // Double barre bas-centre fidèle au vrai Diep.io : Score (verte) + Niveau/Classe (jaune)
    const scoreFill = h('i'), scoreSpan = h('span');
    const scoreBar = h('div', { class: 'dp-score-bar' }, scoreFill, scoreSpan);
    const xpBarFill = h('i'), xpTxt = h('span');
    const xpBar = h('div', { class: 'dp-xp' }, xpBarFill, xpTxt);
    const bottomCenter = h('div', { class: 'dp-bars-center' }, scoreBar, xpBar);

    const respOverlay = h('div', { class: 'dp-respawn hidden' });
    const sbBar = h('div', { class: 'dp-sb hidden' });
    const domBtn = h('button', { class: 'dp-btn-pill dp-dom-btn hidden', onclick: () => g.send({ type: 'dom' }) }, '🛡️ Dominator (H)');
    const menuBtn = h('button', { class: 'mt-rond', 'aria-label': 'Menu de la partie (Échap)', title: 'Menu de la partie (Échap)', onclick: () => { if (g.menu) g.menu(); } }, '⋯');
    const finBtn = h('button', { class: 'mt-rond dp-fin hidden', 'aria-label': 'Terminer la partie', title: 'Terminer la partie', onclick: () => g.send({ type: 'stop' }) }, '🏁');
    // Temps de réponse jusqu'à l'hôte (chez l'hôte : son joueur le plus lent), mis à jour toutes les 1,5 s.
    const pingChip = h('span', { class: 'ping-co dp-ping', hidden: true });
    const majPing = () => {
      const c = g.liaison ? g.liaison() : null, ms = c && c.ms ? c.ms : 0;
      pingChip.hidden = !ms;
      if (!ms) { pingChip.removeAttribute('data-niveau'); return; }
      const txt = texteMs(ms);
      if (pingChip.textContent !== txt) pingChip.textContent = txt;
      pingChip.dataset.niveau = niveauPing(ms);
      pingChip.title = c.lent ? `Joueur le plus lent : ${c.lent}` : 'Temps de réponse jusqu\'à l\'hôte';
    };
    const pingT = g.liaison ? setInterval(majPing, 1500) : 0;
    const pleinBtn = h('button', { class: 'mt-rond dp-plein', 'aria-label': 'Plein écran', onclick: () => { if (g.pleinEcran) g.pleinEcran(); } }, '⛶');

    const afBtn = h('button', { class: 'dp-act-btn', onclick: () => { ctrl.autoFire = !ctrl.autoFire; majActBtns(); envoyerCtrl(true); } }, 'Auto');
    const asBtn = h('button', { class: 'dp-act-btn', onclick: () => { ctrl.autoSpin = !ctrl.autoSpin; majActBtns(); envoyerCtrl(true); } }, 'Spin');
    const repBtn = h('button', { class: 'dp-act-btn dp-repel' }, 'Repel');

    // Réglages du joueur (lot 1.6) : gardés dans l'appareil ; sur téléphone ils sont activés au départ
    // (viser au pouce est imprécis, et le panneau de stats est petit), sur ordinateur coupés.
    const opts = Object.assign({ assist: !surOrdinateur(), auto: !surOrdinateur() }, get('diep:opts', {}) || {});
    const optSave = () => { set('diep:opts', { assist: !!opts.assist, auto: !!opts.auto }); majOptBtns(); envoyerOpts(true); };
    const assistBtn = h('button', { class: 'dp-opt-btn', 'aria-pressed': 'false', title: 'Visée assistée : ta visée est attirée vers la cible proche (V)', onclick: (ev) => { ev.stopPropagation(); opts.assist = !opts.assist; optSave(); } }, 'Visée');
    const autoStatBtn = h('button', { class: 'dp-opt-btn', 'aria-pressed': 'false', title: 'Stats automatiques : tes points sont répartis pour toi (B)', onclick: (ev) => { ev.stopPropagation(); opts.auto = !opts.auto; optSave(); } }, 'Stats auto');
    const optsRow = h('div', { class: 'dp-opts' }, assistBtn, autoStatBtn);

    const stickLBase = h('div', { class: 'dp-stick-base' }, h('i', { class: 'dp-stick-knob' }));
    const stickRBase = h('div', { class: 'dp-stick-base dp-stick-r' }, h('i', { class: 'dp-stick-knob' }));
    const zoneL = h('div', { class: 'dp-zone-l' }, stickLBase);
    const zoneR = h('div', { class: 'dp-zone-r' }, stickRBase);

    const tvInfo = h('div', { class: 'dp-tv-ctrl-info hidden' });
    const tourne = h('div', { class: 'mt-tourne' }, h('span', { class: 'mt-tourne-ic' }, '📱'), h('b', null, 'Tourne ton téléphone'), h('small', null, 'Diep.io se joue en paysage avec les deux pouces.'));

    // Barre Sandbox (sans Boss IA)
    const sbBtns = [
      ['lvl', '+Niv (K)'], ['class', 'Classe (\\)'], ['god', 'God (;)'],
      ['bot', '+Bot'], ['closer', '+Closer'], ['suicide', 'Reset (O)'],
    ];
    for (const [cmd, lbl] of sbBtns) {
      sbBar.append(h('button', { class: 'dp-sb-btn', onclick: () => g.send({ type: 'sb', cmd }) }, lbl));
    }

    const jeuWrap = h('div', { class: 'dp-wrap' },
      areneBox,
      tvInfo,
      zoneL, zoneR,
      h('div', { class: 'dp-top-left' }, menuBtn, pingChip, finBtn, pleinBtn, modeTag, domBtn, sbBar),
      evoBox,
      bannerBox,
      h('div', { class: 'dp-coin' }, miniCv, topOl),
      h('div', { class: 'dp-bottom-left' }, statsBox, statsBtn, optsRow),
      h('div', { class: 'dp-bottom-right' }, afBtn, asBtn, repBtn),
      bottomCenter,
      respOverlay,
      tourne,
    );
    const finEl = h('div', { class: 'col hidden' });
    const jn = monde('online', finEl);
    root.replaceChildren(jeuWrap, jn);
    const aide = aideDebut(jeuWrap, 'diep', {
      tactile: [['🕹️', 'Pouce gauche : te déplacer'], ['🎯', 'Pouce droit : viser et tirer'], ['📈', 'En bas à gauche : « Visée » et « Stats auto »']],
      clavier: [['💻', 'ZQSD ou flèches pour bouger, souris pour viser, clic pour tirer'], ['🔢', 'Touches 1 à 8 : améliorer tes stats'],
        ['🎮', 'E : tir automatique · V : visée assistée · B : stats auto · clic droit : Repel / Zoom'], ['⚙️', 'Échap menu · F plein écran · M son']],
    });

    const rendu = creerRenduDiep(areneBox);
    const lent = surveillerImages();   // sous 30 images/s : mode allégé tout seul (lot 3.3)
    let nImage = 0;
    let dist = null, view = null, evoCle = '', fini = false, raf = 0, lastSend = 0, titresUi = null;
    let statsManualOpen = false, currentPts = 0, vuMoi = null;

    function majStatsVis() {
      const hasPts = currentPts > 0;
      const expanded = hasPts || statsManualOpen;
      statsBox.classList.toggle('expanded', expanded);
      statsBox.classList.toggle('has-pts', hasPts);
      statsBtn.classList.toggle('hidden', hasPts);
      statsBtn.classList.toggle('open', statsManualOpen);
      setText(statsBtn, statsManualOpen ? 'STATS ▾' : 'STATS');
    }

    const keys = new Set();
    const ctrl = { ix: 0, iy: 0, a: 0, fire: false, repel: false, autoFire: false, autoSpin: false, mx: null, my: null };
    const mouse = { x: 0, y: 0, active: false, downL: false, downR: false };
    const stickL = { id: null, cx: 0, cy: 0, x: 0, y: 0 };
    const stickR = { id: null, cx: 0, cy: 0, x: 0, y: 0, active: false };

    function majOptBtns() {
      assistBtn.classList.toggle('on', !!opts.assist); assistBtn.setAttribute('aria-pressed', opts.assist ? 'true' : 'false');
      autoStatBtn.classList.toggle('on', !!opts.auto); autoStatBtn.setAttribute('aria-pressed', opts.auto ? 'true' : 'false');
    }
    let optT = 0;
    /** Dit à l'hôte nos réglages ; refait seulement si ce qu'il voit n'est pas ce qu'on veut (nouveau char, reprise…). */
    function envoyerOpts(force) {
      if (!view || !view.me) return;
      if (!force && !!view.me.assist === !!opts.assist && !!view.me.auto === !!opts.auto) return;
      const t = performance.now();
      if (!force && t - optT < 900) return;
      optT = t;
      g.send({ type: 'opt', assist: !!opts.assist, auto: !!opts.auto });
    }
    majOptBtns();

    function majActBtns() {
      afBtn.classList.toggle('on', ctrl.autoFire);
      asBtn.classList.toggle('on', ctrl.autoSpin);
      repBtn.classList.toggle('on', ctrl.repel);
    }

    function envoyerCtrl(force = false) {
      if (!view || view.phase !== 'jeu') return;
      const now = performance.now();
      if (!force && now - lastSend < 28) return;
      lastSend = now;
      const msg = {
        type: 'c',
        x: Math.round(ctrl.ix * 100) / 100,
        y: Math.round(ctrl.iy * 100) / 100,
        a: Math.round(ctrl.a * 1000) / 1000,
        f: ctrl.fire ? 1 : 0,
        r: ctrl.repel ? 1 : 0,
        af: ctrl.autoFire ? 1 : 0,
        as: ctrl.autoSpin ? 1 : 0,
      };
      if (ctrl.mx != null && ctrl.my != null) { msg.mx = Math.round(ctrl.mx); msg.my = Math.round(ctrl.my); }
      if (g.vite) g.vite(msg); else g.send(msg);
    }

    function majClavierVec() {
      let kx = 0, ky = 0;
      if (keys.has('KeyA') || keys.has('KeyQ') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('KeyZ') || keys.has('ArrowUp')) ky -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
      ctrl.ix = stickL.id != null ? stickL.x : kx;
      ctrl.iy = stickL.id != null ? stickL.y : ky;
    }

    const onKeyDown = (e) => {
      if (!view || view.phase !== 'jeu') return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
      if (code === 'Enter' && view.me && !view.me.vivant) { g.send({ type: 'respawn' }); return; }
      if (!keys.has(code)) {
        keys.add(code);
        if (code === 'KeyE') { ctrl.autoFire = !ctrl.autoFire; majActBtns(); envoyerCtrl(true); }
        else if (code === 'KeyC') { ctrl.autoSpin = !ctrl.autoSpin; majActBtns(); envoyerCtrl(true); }
        else if (code === 'KeyH') g.send({ type: 'dom' });
        else if (code === 'KeyV') { opts.assist = !opts.assist; optSave(); }
        else if (code === 'KeyB') { opts.auto = !opts.auto; optSave(); }
        else if (code === 'Space') { ctrl.fire = true; envoyerCtrl(true); }
        else if (code === 'ShiftLeft' || code === 'ShiftRight') { ctrl.repel = true; majActBtns(); envoyerCtrl(true); }
        else if (code >= 'Digit1' && code <= 'Digit8') {
          g.send({ type: 'stat', i: Number(code[5]) - 1, queue: keys.has('KeyM') });
        } else if (view.mode === 'sandbox') {
          if (code === 'KeyK') g.send({ type: 'sb', cmd: 'lvl' });
          else if (code === 'Backslash' || e.key === '\\') g.send({ type: 'sb', cmd: 'class' });
          else if (code === 'Semicolon' || e.key === ';') g.send({ type: 'sb', cmd: 'god' });
          else if (code === 'KeyO') g.send({ type: 'sb', cmd: 'suicide' });
        }
      }
      majClavierVec();
      envoyerCtrl(false);
    };
    const onKeyUp = (e) => {
      keys.delete(e.code);
      if (e.code === 'Space') ctrl.fire = mouse.downL;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { ctrl.repel = mouse.downR; majActBtns(); }
      majClavierVec();
      envoyerCtrl(true);
    };
    const onMouseMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
    };
    const onMouseDown = (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.target.closest('button')) return;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
      if (e.button === 0) { mouse.downL = true; ctrl.fire = true; }
      if (e.button === 2) { mouse.downR = true; ctrl.repel = true; majActBtns(); }
      envoyerCtrl(true);
    };
    const onMouseUp = (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) { mouse.downL = false; ctrl.fire = keys.has('Space'); }
      if (e.button === 2) { mouse.downR = false; ctrl.repel = keys.has('ShiftLeft') || keys.has('ShiftRight'); majActBtns(); }
      envoyerCtrl(true);
    };
    const onContext = (e) => { e.preventDefault(); };

    function bindStick(zone, base, st, onMove) {
      const knob = base.firstChild;
      const R = 48;
      const paint = () => { knob.style.transform = `translate3d(${st.x * R}px, ${st.y * R}px, 0)`; };
      zone.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || st.id != null) return;
        e.preventDefault();
        st.id = e.pointerId;
        try { zone.setPointerCapture(e.pointerId); } catch { /* */ }
        const r = zone.getBoundingClientRect();
        st.cx = e.clientX - r.left; st.cy = e.clientY - r.top;
        base.style.left = `${st.cx}px`; base.style.top = `${st.cy}px`;
        base.classList.add('actif');
        st.x = 0; st.y = 0; st.active = true;
        paint(); onMove(st);
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== st.id) return;
        e.preventDefault();
        const r = zone.getBoundingClientRect();
        let dx = (e.clientX - r.left) - st.cx, dy = (e.clientY - r.top) - st.cy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
        st.x = dx / R; st.y = dy / R;
        paint(); onMove(st);
      });
      const end = (e) => {
        if (e.pointerId !== st.id) return;
        st.id = null; st.x = 0; st.y = 0; st.active = false;
        base.classList.remove('actif');
        paint(); onMove(st);
      };
      zone.addEventListener('pointerup', end);
      zone.addEventListener('pointercancel', end);
    }

    bindStick(zoneL, stickLBase, stickL, () => { majClavierVec(); envoyerCtrl(false); });
    bindStick(zoneR, stickRBase, stickR, () => {
      const mag = Math.hypot(stickR.x, stickR.y);
      if (mag > 0.12) { ctrl.a = Math.atan2(stickR.y, stickR.x); ctrl.mx = null; ctrl.my = null; }
      ctrl.fire = stickR.active && mag > 0.38;
      envoyerCtrl(false);
    });

    repBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); ctrl.repel = true; majActBtns(); envoyerCtrl(true); });
    const stopRep = () => { if (ctrl.repel && !mouse.downR) { ctrl.repel = false; majActBtns(); envoyerCtrl(true); } };
    repBtn.addEventListener('pointerup', stopRep);
    repBtn.addEventListener('pointercancel', stopRep);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    // Échap (menu de la partie), F (plein écran), M (sons ; M tenue + chiffre reste « mettre en file », voir raccourcis.js).
    const raccourcis = raccourcisPC(g, { actif: () => !fini });
    jeuWrap.addEventListener('pointermove', onMouseMove);
    jeuWrap.addEventListener('pointerdown', onMouseDown);
    window.addEventListener('pointerup', onMouseUp);
    jeuWrap.addEventListener('contextmenu', onContext);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!view || view.phase !== 'jeu') return;
      const loc = g.partieLocale && g.partieLocale();
      const w = loc ? loc.world : (dist ? dist.monde : null);

      if (loc && loc.world && loc.world.sfxEv.length) {
        for (const ev of loc.world.sfxEv) diepSfx.play(ev);
        loc.world.sfxEv.length = 0;
      }

      if (!view.tele && w) {
        const meE = w.tanks.find((t) => t.pid === g.me);
        if (mouse.active && meE && !ctrl.autoSpin) {
          const wp = rendu.ecranVersMonde(mouse.x, mouse.y, w, meE);
          ctrl.mx = wp.x; ctrl.my = wp.y;
          const src = meE.pilotingDom ? (w.tanks.find((t) => t.id === meE.pilotingDom) || meE) : meE;
          ctrl.a = Math.atan2(wp.y - src.y, wp.x - src.x);
        }
        lent.image();
        rendu.peindre(w, g.me, false);
        // Mode allégé : la mini-carte (petite, qui bouge peu) n'est repeinte qu'une image sur deux.
        if (!document.documentElement.classList.contains('lite') || (++nImage & 1)) dessinerMiniCarte(miniCv, w, meE);
      }
      envoyerCtrl(false);
    };
    raf = requestAnimationFrame(loop);

    function peindreEvos(evos) {
      const cle = evos.join(',');
      if (cle === evoCle) return;
      evoCle = cle;
      evoBox.replaceChildren(...evos.map((id) => {
        const cv = h('canvas', { class: 'dp-evo-cv' });
        const card = h('button', {
          class: 'dp-evo-card',
          onclick: (e) => { e.stopPropagation(); g.send({ type: 'evo', id }); },
        }, cv, h('b', null, TANKS[id] ? TANKS[id].name : id));
        requestAnimationFrame(() => dessinerApercuChar(cv, id));
        return card;
      }));
    }

    function peindreFin(v) {
      if (fini) return;
      fini = true;
      jeuWrap.classList.add('hidden');
      finEl.classList.remove('hidden');
      const moiRes = g.me ? (v.results || []).find((r) => r.pid === g.me) : null; // statistiques de CET appareil (lot 2.6)
      if (moiRes) noterPartie('diep', { cle: v.gid, place: (v.results || []).length > 1 ? moiRes.place : 0, mesure: moiRes.niv, mode: v.mode });
      const l = (v.results || []).slice(0, 8).map((r) => ({
        name: (r.bot ? '🤖 ' : '') + r.nom,
        score: r.score,
        label: `${scoreTxt(r.score)} pts · Niv. ${r.niv}`,
        rank: r.place,
      }));
      if (titresUi) titresUi.destroy();
      titresUi = cartesTitres(v.titres, (ref) => qui(v, ref, g.me));
      finEl.replaceChildren(
        h('div', { class: 'card center' },
          h('h2', null, `🎯 Fin de ${v.modeNom}`),
          v.winText ? h('p', { class: 'muted' }, v.winText) : null,
          podium(l),
          titresUi ? titresUi.el : null),
        g.hostBar ? g.hostBar() : null,
      );
    }

    areneBox.__diep = () => ({ view, local: !!(g.partieLocale && g.partieLocale()), dist: !!dist });

    return {
      update(room, nv) {
        jn.dataset.m = modeDe(room);
        void room;
        view = nv;
        if (nv.phase === 'end') { peindreFin(nv); return; }
        fini = false;
        if (nv.phase === 'jeu' && nv.me) { if (nv.me.vivant) aide.montrer(); else aide.cacher(); }
        if (nv.phase === 'jeu' && nv.me) envoyerOpts(false);
        jeuWrap.classList.remove('hidden');
        finEl.classList.add('hidden');

        jeuWrap.classList.toggle('dp-tv-ctrl', !!nv.tele);
        tvInfo.classList.toggle('hidden', !nv.tele);
        miniCv.classList.toggle('hidden', !!nv.tele);
        topOl.classList.toggle('hidden', !!nv.tele);

        finBtn.classList.toggle('hidden', !g.isHost);
        sbBar.classList.toggle('hidden', nv.mode !== 'sandbox');
        setText(modeTag, `${nv.modeNom}${nv.modeInfo ? ' · ' + nv.modeInfo : ''}${nv.temps ? ' · ⏱️ ' + tempsTxt(Math.max(0, nv.temps - nv.t)) : ''}`);

        bannerBox.replaceChildren(...(nv.annonces || []).map((a) =>
          h('div', { class: 'dp-banner', style: `--bc:${a.color || '#333'}` }, a.text)));

        // Leaderboard barres horizontales façon vrai Diep.io
        if (!nv.tele) {
          const topList = (nv.top || []).slice(0, 6);
          const maxScore = Math.max(100, topList[0] ? topList[0].score : 100);
          topOl.replaceChildren(...topList.map((p) => {
            const pct = Math.max(6, Math.round((p.score / maxScore) * 100));
            const col = p.team >= 0 ? TEAM_COLORS[p.team] : (p.pid === g.me ? '#43d984' : '#43d984');
            return h('li', { class: p.pid === g.me ? 'moi' : '', style: `--c:${col}` },
              h('i', { class: 'dp-top-fill', style: `width:${pct}%` }),
              h('span', { class: 'dp-top-txt' }, `${(p.bot ? '🤖 ' : '') + p.nom} - ${scoreTxt(p.score)}`));
          }));
        }

        const me = nv.me;
        if (me) {
          setText(repBtn, me.predZoom ? 'Zoom' : 'Repel');
          domBtn.classList.toggle('hidden', !me.domDispo);
          setText(domBtn, me.pilotingDom ? '↩ Quitter Dominator (H)' : '🛡️ Piloter Dominator (H)');

          // Double barre Score (verte) + Niveau & Classe (jaune)
          const leaderScore = Math.max(1000, (nv.top && nv.top[0] ? nv.top[0].score : 1000));
          scoreFill.style.width = `${Math.min(100, Math.round((me.score / leaderScore) * 100))}%`;
          setText(scoreSpan, `Score : ${scoreTxt(me.score)}`);
          xpBarFill.style.width = `${Math.round(me.xpPct * 100)}%`;
          setText(xpTxt, `Niv. ${me.niv} ${me.tankNom}`);

          if (nv.tele) {
            tvInfo.replaceChildren(
              h('b', null, `${me.nom} · ${me.tankNom}`),
              h('div', { class: 'dp-tv-ctrl-hp' }, h('i', { style: `width:${Math.round((me.hp / Math.max(1, me.maxHp)) * 100)}%` })),
              h('small', null, `Niv. ${me.niv} · ${scoreTxt(me.score)} pts · ${me.kills} élim.`),
            );
          }

          // HUD Stats fidèle au vrai Diep.io : s'agrandit + fonce + "+" quand pts > 0, replié en "STATS" sinon
          // Retours physiques (lot 1.5) : tremblement quand on est éliminé ou qu'on élimine quelqu'un (lu dans la vue :
          // marche aussi sur les téléphones qui ne reçoivent pas les sons ; l'hôte vibre déjà par ses sons, `diepSfx`)
          if (vuMoi) {
            const hote = !!(g.partieLocale && g.partieLocale());
            if (vuMoi.vivant && !me.vivant) { secouer(jeuWrap, 0.9); if (!hote) buzz(motifVibration(0.9)); }
            else if (me.vivant && me.kills > vuMoi.kills) { secouer(jeuWrap, 0.5); if (!hote) buzz(motifVibration(0.5)); }
          }
          vuMoi = { vivant: !!me.vivant, kills: me.kills || 0 };
          const prevPts = currentPts;
          currentPts = me.pts || 0;
          if (prevPts > 0 && currentPts === 0) statsManualOpen = false;
          statsBadge.classList.toggle('hidden', currentPts <= 0);
          if (currentPts > 0) setText(statsBadge, `x${currentPts}`);
          majStatsVis();

          for (let i = 0; i < 8; i++) {
            const cap = me.statMax[i] || 0;
            const val = me.stats[i] || 0;
            // Le nom suit l'arme du char (balles, drones, pièges, minions) ; refait seulement s'il change.
            const nomVoulu = (me.statNoms && me.statNoms[i]) || STATS_INFO[i].nom;
            if (statRows[i].nom !== nomVoulu) { statRows[i].nom = nomVoulu; setText(statRows[i].nomEl, nomVoulu); }
            statRows[i].btn.classList.toggle('hidden', cap === 0);
            const canUp = currentPts > 0 && val < cap;
            statRows[i].btn.disabled = !canUp;
            statRows[i].btn.classList.toggle('can-up', canUp);
            statRows[i].plus.classList.toggle('hidden', !canUp);
            for (let k = 0; k < 10; k++) {
              statRows[i].segs[k].classList.toggle('hidden', k >= cap);
              statRows[i].segs[k].classList.toggle('on', k < val);
            }
          }

          peindreEvos(me.vivant ? (me.evos || []) : []);

          // Écran de mort fidèle au vrai Diep.io
          respOverlay.classList.toggle('hidden', me.vivant);
          if (!me.vivant) {
            const di = me.deathInfo;
            // Statistiques de CET appareil (lot 2.6) : la vie qui vient de finir, comptée une fois.
            if (di) noterMort('diep', { cle: nv.gid + ':' + me.morts, cause: di.cause, vie: di.tempsVie, mesure: di.niv });
            respOverlay.replaceChildren(h('div', { class: 'dp-death-card' },
              h('h3', null, di ? `Tu as été détruit par ${di.by}` : '💥 Détruit !'),
              di ? h('div', { class: 'dp-death-stats' },
                h('span', null, `Score : `, h('b', null, scoreTxt(di.score))),
                h('span', null, `Niveau : `, h('b', null, `${di.niv} (${di.tank})`)),
                h('span', null, `Temps en vie : `, h('b', null, tempsTxt(di.tempsVie)))) : null,
              nv.mode === 'survival'
                ? h('p', { class: 'muted' }, 'Regarde la fin du Battle Royale…')
                : h('button', { class: 'btn btn-primary dp-death-btn', onclick: () => g.send({ type: 'respawn' }) },
                  `Continuer (${Math.max(1, me.respawn)} s)`)));
          }
        }
      },

      onMessage(msg) {
        if (!msg || !view || msg.gid !== view.gid) return;
        if (g.partieLocale && g.partieLocale()) return;
        if (msg.t === 'dp-c' && msg.c) { dist = mondeDistant(msg.c); return; }
        if (msg.t === 'dp-w' && msg.m) {
          if (!dist) { g.send({ type: 'sync' }); return; }
          dist.recevoir(msg.m, performance.now() / 1000);
        }
      },

      destroy() {
        cancelAnimationFrame(raf);
        if (titresUi) titresUi.destroy();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        raccourcis.destroy();
        if (pingT) clearInterval(pingT);
        jeuWrap.removeEventListener('pointermove', onMouseMove);
        jeuWrap.removeEventListener('pointerdown', onMouseDown);
        window.removeEventListener('pointerup', onMouseUp);
        jeuWrap.removeEventListener('contextmenu', onContext);
        aide.destroy();
        lent.destroy();
        rendu.destroy();
      },
    };
  },

  // ---------- Image de la télé, dessinée par le téléphone de l'hôte et envoyée en vidéo (diffusion.js) ----------
  video(taille) {
    const dessin = creerRenduDiep(document.createElement('div'), { taille });
    return {
      cv: dessin.cv,
      image(room, s) {
        if (!s.world || s.phase === 'end') return false;
        dessin.peindre(s.world, null, true);
        return true;
      },
      destroy: () => dessin.destroy(),
    };
  },

  // ---------- Écran Télé (Split-screen 1-4 joueurs, vue entière 5+ joueurs) ----------
  tvMount(root) {
    const areneBox = h('div', { class: 'dp-tv-carte' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say hidden' }, big.el);
    const titre = h('div', { class: 'cq-tv-titre' });
    const liste = h('ol', { class: 'cq-tv-liste' });
    const chrono = h('div', { class: 'cq-tv-chrono' });
    const cote = h('div', { class: 'cq-tv-cote' }, h('h2', null, '🎯 Diep.io'), titre, liste, chrono);
    const jeu = h('div', { class: 'cq-tv-jeu' }, areneBox, sayBox);
    const finEl = h('div', { class: 'tv-end hidden' });
    const main = h('div', { class: 'tv-fill dp-tv-root' }, h('div', { class: 'cq-tv' }, jeu, cote), finEl);
    root.append(main);

    const rendu = creerRenduDiep(areneBox);
    let dist = null, v = null, raf = 0, fini = false, lastAnId = 0, sayT = null, titresUi = null;
    let enVideo = false; // le téléphone de l'hôte envoie l'image : la télé ne dessine plus

    const shout = (txt) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !txt);
      if (txt) { big.set(txt); sayT = setTimeout(() => sayBox.classList.add('hidden'), 3200); }
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!v || v.phase === 'end') return;
      const w = v.world || (dist ? dist.monde : null);
      if (!w) return;
      if (w.sfxEv && w.sfxEv.length) {
        for (const ev of w.sfxEv) diepSfx.play(ev);
        w.sfxEv.length = 0;
      }
      if (!enVideo) rendu.peindre(w, null, true);
    };
    raf = requestAnimationFrame(loop);

    areneBox.__diep = () => ({ tv: true, hasWorld: !!(v && (v.world || dist)) });

    return {
      video: { boite: areneBox, apres: rendu.cv, enJeu: () => !!v && v.phase !== 'end', montrer(oui) { enVideo = oui; areneBox.classList.toggle('en-video', oui); } },
      update(room, nv) {
        void room;
        v = nv;
        main.firstChild.classList.toggle('hidden', v.phase === 'end');
        finEl.classList.toggle('hidden', v.phase !== 'end');
        if (v.phase === 'end') {
          if (!fini) {
            fini = true;
            const l = (v.results || []).slice(0, 8).map((r) => ({
              name: (r.bot ? '🤖 ' : '') + r.nom,
              score: r.score,
              label: `${scoreTxt(r.score)} pts`,
              rank: r.place,
            }));
            if (titresUi) titresUi.destroy();
            titresUi = cartesTitres(v.titres, (ref) => qui(v, ref, null));
            finEl.replaceChildren(h('h1', null, `🎯 Fin de ${v.modeNom} !`), v.winText ? h('p', { class: 'tv-sub' }, v.winText) : null,
              h('div', { class: 'tv-end-corps' }, h('div', { class: 'tv-podium' }, podium(l)), titresUi ? titresUi.el : null));
          }
          return;
        }
        fini = false;
        setText(titre, `${v.modeNom}${v.modeInfo ? ' · ' + v.modeInfo : ''}`);
        const top = v.top || [];
        const maxS = Math.max(100, top[0] ? top[0].score : 100);
        liste.replaceChildren(...top.map((p) => {
          const col = p.team >= 0 ? TEAM_COLORS[p.team] : '#00b2e1';
          return h('li', { style: `--c:${col}`, class: p.vivant ? '' : 'mort' },
            h('span', { class: 'cq-tv-nom' }, `${p.bot ? '🤖 ' : ''}${p.nom}`),
            h('b', null, scoreTxt(p.score)),
            h('span', { class: 'cq-tv-barre' }, h('i', { style: `width:${Math.min(100, (p.score / maxS) * 100)}%` })));
        }));
        const cTxt = v.temps ? `⏱️ ${tempsTxt(Math.max(0, v.temps - v.t))}` : `⏱️ ${tempsTxt(v.t)}`;
        setText(chrono, cTxt);
        chrono.classList.toggle('low', !!v.temps && v.temps - v.t <= 15);
        const lastA = v.annonces && v.annonces[v.annonces.length - 1];
        if (lastA && lastA.id > lastAnId) { lastAnId = lastA.id; shout(lastA.text); sfx.ok(); }
      },
      onMessage(msg) {
        if (!msg || !v || msg.gid !== v.gid || v.world) return;
        if (msg.t === 'dp-c' && msg.c) { dist = mondeDistant(msg.c); return; }
        if (msg.t === 'dp-w' && msg.m && dist) dist.recevoir(msg.m, performance.now() / 1000);
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (titresUi) titresUi.destroy(); rendu.destroy(); },
    };
  },
};

function resumeMode(w) {
  if (w.mode === 'domination') {
    const doms = w.tanks.filter((t) => t.dominator);
    const b = doms.filter((d) => d.team === 0).length;
    const r = doms.filter((d) => d.team === 1).length;
    return `🔵 ${b}/4 · 🔴 ${r}/4`;
  }
  if (w.mode === 'mothership') {
    const ms0 = w.tanks.find((t) => t.mothership && t.team === 0);
    const ms1 = w.tanks.find((t) => t.mothership && t.team === 1);
    const p0 = ms0 && ms0.vivant ? Math.round((ms0.hp / ms0.maxHp) * 100) : 0;
    const p1 = ms1 && ms1.vivant ? Math.round((ms1.hp / ms1.maxHp) * 100) : 0;
    return `🔵 ${p0}% · 🔴 ${p1}%`;
  }
  if (w.mode === 'survival') {
    const n = w.tanks.filter((t) => !t.closer && t.vivant).length;
    return `${n} survivant${n > 1 ? 's' : ''}`;
  }
  if (w.mode === 'breakout' && w.breakout) {
    const tot = w.breakout.tiles.length;
    const b = w.breakout.tiles.filter((t) => t.team === 0).length;
    const r = w.breakout.tiles.filter((t) => t.team === 1).length;
    return `🔵 ${Math.round(b / tot * 100)}% · 🔴 ${Math.round(r / tot * 100)}%`;
  }
  if (w.mode === 'tag') {
    const counts = Array.from({ length: w.nbTeams }, (_, tm) => w.tanks.filter((t) => !t.closer && t.team === tm).length);
    return counts.map((c, i) => `${['🔵', '🔴', '🟢', '🟣'][i]}${c}`).join(' ');
  }
  return '';
}

/** Menu authentique Diep.io partagé entre Local (#/diep) et le salon Online / TV Mode. */
export function creerMenuDiep({ mode = 'ffa', meta = null, onBack, onMode, centerSlot = null, subSlot = null } = {}) {
  const bgBox = h('div', { class: 'dp-menu-bg' });
  const bgRendu = creerRenduDiep(bgBox);
  const lentBg = surveillerImages();
  const bgMonde = creerMonde([], 8, { mode: mode === 'maze' ? 'maze' : 'ffa', bots: 8 });
  for (let i = 0; i < bgMonde.tanks.length; i++) {
    const t = bgMonde.tanks[i];
    const a = (i / Math.max(1, bgMonde.tanks.length)) * Math.PI * 2;
    t.x = bgMonde.nest.x + Math.cos(a) * 420;
    t.y = bgMonde.nest.y + Math.sin(a) * 420;
  }

  const modeDesc = h('div', { class: 'dp-menu-desc' }, modeInfo(mode).desc);
  const modeBtns = new Map();
  const setMode = (id) => {
    const mi = modeInfo(id);
    for (const [k, el] of modeBtns) el.classList.toggle('active', k === mi.id);
    setText(modeDesc, mi.desc);
  };
  const modesBar = h('div', { class: 'dp-menu-modes' }, ...MODES.map((m) => {
    const b = h('button', {
      class: 'dp-mode-btn' + (m.id === mode ? ' active' : ''),
      style: `--mc:${m.color}`,
      onclick: () => {
        setMode(m.id);
        if (onMode) onMode(m);
      },
    }, m.nom);
    modeBtns.set(m.id, b);
    return b;
  }));

  const backBtn = h('button', { class: 'dp-menu-back', 'aria-label': 'Retour', onclick: () => { if (onBack) onBack(); } }, '←');
  const infoRow = meta ? rulesInfo(meta, '') : null;

  const el = h('div', { class: 'dp-menu' },
    bgBox,
    h('div', { class: 'dp-menu-top' }, backBtn, modesBar, infoRow),
    h('div', { class: 'dp-menu-center' },
      h('h1', { class: 'dp-menu-logo' }, 'diep.io'),
      modeDesc,
      centerSlot,
      subSlot,
    ),
  );

  let raf = 0, lastTs = 0;
  const tickBg = (ts) => {
    raf = requestAnimationFrame(tickBg);
    if (!el.isConnected) { destroy(); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
    lastTs = ts;
    if (document.visibilityState === 'hidden') return;
    lentBg.image();
    pas(bgMonde, dt);
    const cx = bgMonde.nest.x + Math.cos(bgMonde.t * 0.14) * 320;
    const cy = bgMonde.nest.y + Math.sin(bgMonde.t * 0.11) * 260;
    bgRendu.peindreCamera(bgMonde, cx, cy);
  };
  raf = requestAnimationFrame(tickBg);

  let destroyed = false;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    lentBg.destroy();
    bgRendu.destroy();
  }

  return { el, destroy, setMode };
}

