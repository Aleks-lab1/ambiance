// Diep.io : moteur sans DOM à pas fixe 60 Hz, fidèle aux formules exactes du vrai Diep.io.
// - Formules authentiques : MaxHP = 50 + 2*(lvl-1) + 20*stat, BodyDmg = (stat+5)*4 (×1.5 vs chars, ×0.25 vs proj),
//   BulletPen = 8 + 6*stat, BulletDmg = 7 + 3*stat, ratio de dégâts partiels, cadence de contact 25 Hz (0.04 s),
//   Reload = base*0.60*0.914^stat, Hyper Regen après 30 s sans dégâts.
// - Grandes arènes (10 000–11 000 px) avec grille spatiale O(n), sans Boss IA.
// - 49 classes de l'arbre + 5 spéciales Sandbox, 10 modes, Pentagon Nest + Crashers + Polygones verts + Arena Closers.
// - Bots IA humains (détection gestes canon « non » et spin-to-team, peur, protection, traîtres, trolls, clémence).

import {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, STATS_INFO, nomsStats, familleArme,
  XP_NIVEAU, NIV_MAX, XP_MAX, pointsPourNiveau, niveauPourXp, maxStatDe, evolutionsPour, cheminVers,
} from './diep-tanks.js';
import { attribuerTitres, dureeTxt } from './titres-core.js';

export {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, STATS_INFO, nomsStats, familleArme,
  XP_NIVEAU, NIV_MAX, XP_MAX, pointsPourNiveau, niveauPourXp, maxStatDe, evolutionsPour,
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hypot2 = (dx, dy) => dx * dx + dy * dy;
const normA = (a) => {
  a = (a + Math.PI) % TAU;
  return a < 0 ? a + Math.PI : a - Math.PI;
};
const lerpA = (a, b, t) => a + normA(b - a) * t;

// ---------- Modes & réglages ----------
export const MODES = [
  { id: 'ffa', nom: 'FFA', teams: 0, open: true, xpBase: 1, color: '#00b2e1', desc: 'Chacun pour soi : grimpe au sommet du classement.' },
  { id: '2teams', nom: '2 Teams', teams: 2, open: true, xpBase: 1, color: '#f14e54', desc: 'Bleus contre Rouges, avec bases protégées.' },
  { id: '4teams', nom: '4 Teams', teams: 4, open: true, xpBase: 1, color: '#bf7ff5', desc: 'Quatre équipes aux quatre coins de l\'arène.' },
  { id: 'domination', nom: 'Domination', teams: 2, open: false, xpBase: 1, color: '#ffe869', desc: 'Capture les 4 Dominators pour gagner (H pour en piloter un).' },
  { id: 'tag', nom: 'Tag', teams: 4, open: false, xpBase: 1, color: '#ff9f1c', desc: 'Éliminé ? Tu rejoins l\'équipe de ton tueur !' },
  { id: 'maze', nom: 'Maze', teams: 0, open: true, xpBase: 1, color: '#8d99ae', desc: 'FFA dans un grand labyrinthe de murs.' },
  { id: 'survival', nom: 'Survival', teams: 0, open: false, xpBase: 1, color: '#00e16e', desc: 'Battle Royale : arène qui rétrécit, pas de réapparition.' },
  { id: 'sandbox', nom: 'Sandbox', teams: 0, open: true, xpBase: 1, color: '#4cc9f0', desc: 'Bac à sable : niveau K, toutes classes \\, God mode ;, Reset O.' },
  { id: 'mothership', nom: 'Mothership', teams: 2, open: false, xpBase: 1, color: '#f177dd', desc: 'Protège ton vaisseau-mère à 16 canons et détruis celui d\'en face.' },
  { id: 'breakout', nom: 'Breakout', teams: 4, open: false, xpBase: 1, color: '#768dfc', desc: 'Conquiers les cases de territoire en tirant dessus jusqu\'à tout dominer.' },
];
export const MODE_IDS = MODES.map((m) => m.id);
export const modeInfo = (id) => MODES.find((m) => m.id === id) || MODES[0];

export const XP_CHOIX = [1, 2, 4];
export const BOTS_CHOIX = [0, 6, 12, 18];
export const BOTS_DEFAUT = 12;
export const BOTS_MAX = 20;
export const TEMPS_CHOIX = [0, 5, 10, 15];
export const SCORE_CHOIX = [0, 50000, 100000, 250000];
export const EQUIPES_CHOIX = ['equilibre', 'ensemble'];

export const TEAM_COLORS = ['#00b2e1', '#f14e54', '#00e16e', '#bf7ff5'];
export const TEAM_NAMES = ['Bleus', 'Rouges', 'Verts', 'Violets'];

export const REGLAGES = {
  pas: 1 / 60,
  hitTick: 0.04, // 25 Hz : cadence de dégâts de contact officielle Diep.io
  baseR: 25,     // 1 case de grille (diamètre 50 = 2 cases au niv. 1)
  respawnSec: 3.0,
  spawnInvincSec: 15.0,
  closingSec: 4.5,
  hyperRegenDelay: 30.0, // Hyper Regeneration officielle après 30 s sans dégâts
  murDrone: 200, // PV perdus par seconde par un drone contre un mur du Maze (8 par tick à 25 Hz ; chiffre à nous)
};

const BOT_NOMS = [
  'Sinbadx', 'Corrupt X', 'Shyguymask', 'Baller', 'Spin2Team', 'OverlordPro', 'Pet',
  'ArenaKing', 'PentaFan', 'MG_Master', 'Sniper99', 'Rammer', 'TrapLord', 'FactoryOp',
  'NoMercy', 'Friendly?', 'ChillTank', 'Ghost', 'SpikeX', 'Glider', 'Alpha', 'Ranger',
];

// Formes géométriques (polygones) officielles Diep.io.
export const SHAPE_DEFS = {
  square: { sides: 4, r: 27.5, hp: 10, dmg: 8, xp: 10, color: '#ffe869' },
  triangle: { sides: 3, r: 27.5, hp: 30, dmg: 8, xp: 25, color: '#fc7677' },
  pentagon: { sides: 5, r: 37.5, hp: 100, dmg: 12, xp: 130, absorb: 0.5, color: '#768dfc' },
  alpha: { sides: 5, r: 100, hp: 3000, dmg: 20, xp: 3000, absorb: 0.05, color: '#768dfc' },
  crasher_s: { sides: 3, r: 17.5, hp: 10, dmg: 8, xp: 15, absorb: 2, color: '#f177dd', crasher: true, spd: 210 },
  crasher_l: { sides: 3, r: 27.5, hp: 30, dmg: 10, xp: 25, absorb: 0.1, color: '#f177dd', crasher: true, spd: 165 },
  gsquare: { sides: 4, r: 27.5, hp: 100, dmg: 8, xp: 1000, color: '#76ff7a', green: true },
  gtriangle: { sides: 3, r: 27.5, hp: 300, dmg: 8, xp: 2500, color: '#76ff7a', green: true },
  gpentagon: { sides: 5, r: 37.5, hp: 1000, dmg: 12, xp: 13000, absorb: 0.5, color: '#76ff7a', green: true },
};

const BOT_BUILDS = [
  { fin: 'overlord', stats: [5, 4, 3, 7, 6, 1, 2, 0] },
  { fin: 'penta_shot', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'spread_shot', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'triplet', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'booster', stats: [7, 2, 1, 0, 6, 3, 4, 5] },
  { fin: 'fighter', stats: [6, 5, 4, 3, 7, 1, 2, 0] },
  { fin: 'annihilator', stats: [5, 4, 3, 6, 7, 1, 2, 0] },
  { fin: 'hybrid', stats: [5, 4, 3, 6, 7, 1, 2, 0] },
  { fin: 'ranger', stats: [3, 5, 4, 6, 7, 1, 0, 2] },
  { fin: 'predator', stats: [3, 5, 4, 6, 7, 1, 0, 2] },
  { fin: 'stalker', stats: [3, 5, 4, 6, 7, 1, 0, 2] },
  { fin: 'octo_tank', stats: [6, 5, 4, 7, 3, 1, 0, 2] },
  { fin: 'auto_gunner', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'sprayer', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'necromancer', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'factory', stats: [5, 4, 3, 6, 7, 1, 0, 2] },
  { fin: 'battleship', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'auto_trapper', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'gunner_trapper', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'streamliner', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'skimmer', stats: [5, 4, 3, 6, 7, 1, 0, 2] },
  { fin: 'rocketeer', stats: [5, 4, 3, 6, 7, 1, 0, 2] },
  { fin: 'glider', stats: [5, 4, 3, 6, 7, 1, 0, 2] },
  { fin: 'spike', stats: [2, 1, 7, 0] },
  { fin: 'landmine', stats: [2, 1, 7, 0] },
  { fin: 'auto_5', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'manager', stats: [5, 4, 3, 7, 6, 1, 0, 2] },
  { fin: 'triple_twin', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
];

// ---------- Formules officielles Diep.io ----------
// Échelle : 1 unité du jeu = √2 « du » de Diep.io (rayon d'un char de niv. 1 : 25√2 du = 25 unités).
const DU = Math.SQRT1_2; // 25 unités = rayon d'un char de niv. 1 (25√2 du, diepindepth §2.2)
export function rayonChar(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return REGLAGES.baseR * Math.pow(1.01, e.niv - 1) /* diepindepth §2.2 */ * (def.radiusScale || 1);
}

export function hpMaxDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return (50 + (e.niv - 1) * 2 + e.stats[1] * 20) * (def.hpMult || 1);
}

// Body Damage officiel : (BodyStat + 5) * 4 (+8 pour Spike).
// Contre un autre char : ×1.5 ; contre un projectile : utilisé tel quel face à BulletPen = 8 + 6*stat.
export function bodyDmgDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  const bonus = def.body === 'spike' ? 2 : 0;
  const base = (e.stats[2] + 5 + bonus) * 4;
  return base * (def.body === 'spike' ? 1 : (def.bodyDmgMult || 1));
}

export function vitesseDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  if (def.immobile) return 0;
  // Officiel Motion Mechanics #1 : 637.5 du/s * 1.07^stat / 1.015^(niv-1).
  // Les chiffres de Diep.io sont en « du » : ×DU pour passer en unités du jeu (≈ 451 u/s au niv. 1).
  return 637.5 * DU * Math.pow(1.07, e.stats[7]) / Math.pow(1.015, e.niv - 1) * (def.speedMult || 1);
}

export function champVueDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  // Officiel : +0.5 % de champ de vision par niveau (+24.5 % au niv. 45)
  return (def.fov || 1) * Math.pow(1.005, e.niv - 1);
}

export function scoreTxt(n) {
  const v = Math.max(0, Math.round(n || 0));
  if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return v.toLocaleString('fr-FR');
}

// ---------- Grille spatiale (pour grandes arènes 10 000+ px à 60 FPS) ----------
// Gardée HORS du monde (WeakMap) : l'état de la partie doit rester des données pour être
// sauvegardé chez l'hôte et repris (save.js). Recréée à la demande après une reprise ;
// elle est remplie de nouveau à chaque pas.
const OUTILS = new WeakMap();
function G(w) {
  let o = OUTILS.get(w);
  if (!o) { o = { s: creerGrille(), b: creerGrille(), q: [], maze: null }; OUTILS.set(w, o); }
  return o;
}
function mazeGrid(w) {
  if (!w.murs || !w.murs.length) return null;
  const o = G(w);
  let mz = o.maze;
  if (!mz || mz.n !== w.murs.length || mz.W !== w.W || mz.H !== w.H) {
    const cols = 36, rows = 36, cw = w.W / cols, ch = w.H / rows;
    const cellRect = new Int16Array(cols * rows);
    cellRect.fill(-1);
    for (let i = 0; i < w.murs.length; i++) {
      const m = w.murs[i];
      const c0 = Math.max(0, Math.round(m.x / cw)), c1 = Math.min(cols, Math.round((m.x + m.w) / cw));
      const r0 = Math.max(0, Math.round(m.y / ch)), r1 = Math.min(rows, Math.round((m.y + m.h) / ch));
      for (let r = r0; r < r1; r++) {
        const off = r * cols;
        for (let c = c0; c < c1; c++) cellRect[off + c] = i;
      }
    }
    mz = { cols, rows, cw, ch, cellRect, n: w.murs.length, W: w.W, H: w.H };
    o.maze = mz;
  }
  return mz;
}
const CELL = 260;
function creerGrille() {
  const cells = new Map();
  return {
    clear() { cells.clear(); },
    add(obj) {
      const r = obj.r || 20;
      const x0 = Math.floor((obj.x - r) / CELL), x1 = Math.floor((obj.x + r) / CELL);
      const y0 = Math.floor((obj.y - r) / CELL), y1 = Math.floor((obj.y + r) / CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const k = (gx << 12) ^ gy;
          let arr = cells.get(k);
          if (!arr) { arr = []; cells.set(k, arr); }
          arr.push(obj);
        }
      }
    },
    query(x, y, r, out) {
      out.length = 0;
      const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
      const y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const arr = cells.get((gx << 12) ^ gy);
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) out.push(arr[k]);
        }
      }
      return out;
    },
  };
}

// ---------- Création d'entité char ----------
function creerChar(w, o) {
  const tank = o.tank || 'tank';
  const xp = o.xp || 0;
  const niv = niveauPourXp(xp);
  const e = {
    id: w.seq++,
    pid: o.pid || null,
    nom: o.nom || 'Char',
    bot: !!o.bot,
    closer: !!o.closer,
    dominator: !!o.dominator,
    mothership: !!o.mothership,
    team: o.team != null ? o.team : -1,
    tank,
    xp,
    score: o.score != null ? o.score : xp,
    record: o.record || xp,
    niv,
    stats: [0, 0, 0, 0, 0, 0, 0, 0],
    queue: [],
    assist: false,      // visée assistée (réglage du joueur, voir viseeAssistee)
    autoStats: false,   // répartition automatique des points de stats (voir statAuto)
    kills: 0,
    morts: 0,
    x: 0, y: 0, vx: 0, vy: 0, a: 0,
    hp: 50, maxHp: 50,
    vivant: true,
    respawn: 0,
    invinc: 0,
    god: false,
    alpha: 1,
    stillT: 0,
    hitFlash: 0,
    spawnT: w.t,
    lastHitT: -99,
    lastAttacker: null,
    deathInfo: null, // { by, score, niv, tank, tempsVie, cause }
    recoil: [],
    cd: [],
    del: [],
    bAct: [],
    turrets: [],
    domPilot: null,
    pilotingDom: null,
    in: { ix: 0, iy: 0, a: 0, fire: false, repel: false, autoFire: false, autoSpin: false, mx: 0, my: 0, hasM: false },
    predOff: { x: 0, y: 0 },
    gHist: [],
    geste: null,
    gesteT: 0,
    ia: null,
  };
  syncTankStruct(e, true);
  if (o.bot && !o.closer && !o.dominator) initBotIA(w, e);
  return e;
}

function syncTankStruct(e, resetHp = false) {
  const def = TANKS[e.tank] || TANKS.tank;
  e.cd = def.barrels.map(() => 0);
  e.del = def.barrels.map(() => 0);
  e.bAct = def.barrels.map(() => false);
  e.recoil = def.barrels.map(() => 0);
  e.turrets = (def.turrets || []).map((t) => ({ a: e.a + t.a, cd: 0.2, recoil: 0 }));
  const oldMax = e.maxHp || 50;
  e.maxHp = hpMaxDe(e);
  if (resetHp) e.hp = e.maxHp;
  else e.hp = clamp(e.hp * (e.maxHp / Math.max(1, oldMax)), 1, e.maxHp);
  e.r = rayonChar(e);
}

function initBotIA(w, e) {
  const r = alea(w);
  const perso = r < 0.28 ? 'amical' : r < 0.50 ? 'prudent' : r < 0.74 ? 'agressif' : r < 0.87 ? 'traitre' : 'troll';
  const baseMef = perso === 'agressif' ? 0.8 : perso === 'prudent' ? 0.68 : perso === 'traitre' ? 0.5 : perso === 'troll' ? 0.4 : 0.15;
  const ampMef = perso === 'agressif' ? 0.2 : perso === 'prudent' ? 0.3 : perso === 'amical' ? 0.45 : 0.35;
  const mefiance = baseMef + alea(w) * ampMef;
  const build = BOT_BUILDS[Math.floor(alea(w) * BOT_BUILDS.length)];
  e.ia = {
    perso,
    mefiance,
    chemin: cheminVers(build.fin),
    statsOrd: build.stats,
    allies: new Map(),
    treve: new Map(),
    social: null,
    socialCd: 0,
    proposeCd: w.t + 3.0 + alea(w) * 4.0,
    wanderA: alea(w) * TAU,
    wanderT: 1 + alea(w) * 2,
    strafe: alea(w) < 0.5 ? 1 : -1,
    strafeT: 1.5 + alea(w) * 2,
  };
}

// ---------- Grandes arènes fidèles à Diep.io ----------
function tailleArene(mode, nbTotal) {
  if (mode === 'sandbox') {
    const s = Math.round(4200 + Math.sqrt(Math.max(1, nbTotal)) * 520);
    return { W: s, H: s };
  }
  if (mode === 'survival') return { W: 8000, H: 8000 };
  if (mode === 'maze') return { W: 18000, H: 18000 };
  if (mode === 'breakout') return { W: 9600, H: 9600 };
  if (mode === 'domination') return { W: 10000, H: 10000 };
  if (mode === '2teams' || mode === 'mothership') return { W: 11000, H: 8000 };
  if (mode === '4teams') return { W: 11000, H: 11000 };
  return { W: 10000, H: 10000 }; // ffa, tag
}

function genererBases(mode, W, H) {
  if (mode === '2teams' || mode === 'mothership') {
    const bw = 950;
    return [
      { team: 0, x: 0, y: 0, w: bw, h: H },
      { team: 1, x: W - bw, y: 0, w: bw, h: H },
    ];
  }
  if (mode === '4teams') {
    const bs = 1150;
    return [
      { team: 0, x: 0, y: 0, w: bs, h: bs },
      { team: 1, x: W - bs, y: 0, w: bs, h: bs },
      { team: 2, x: 0, y: H - bs, w: bs, h: bs },
      { team: 3, x: W - bs, y: H - bs, w: bs, h: bs },
    ];
  }
  if (mode === 'domination') {
    const bs = 1050;
    return [
      { team: 0, x: 0, y: 0, w: bs, h: bs },
      { team: 1, x: W - bs, y: H - bs, w: bs, h: bs },
    ];
  }
  return [];
}

function genererMursMaze(W, H, rng) {
  const cols = 36, rows = 36;
  const cw = W / cols, ch = H / rows;
  const cells = new Uint8Array(cols * rows);
  const mid = (cols - 1) / 2;
  const estCentre = (c, r) => Math.abs(c - mid) <= 4.0 && Math.abs(r - mid) <= 4.0;
  const idx = (c, r) => r * cols + c;

  let filled = 0;
  const maxFilled = Math.floor(cols * rows * 0.28);
  for (let n = 0; n < 130 && filled < maxFilled; n++) {
    const horiz = rng() < 0.5;
    let c = 1 + Math.floor(rng() * (cols - 2));
    let r = 1 + Math.floor(rng() * (rows - 2));
    if (rng() < 0.72) {
      if (horiz) r = (r | 1) < rows - 1 ? (r | 1) : r;
      else c = (c | 1) < cols - 1 ? (c | 1) : c;
    }
    const len = 2 + Math.floor(rng() * 5);
    const dc = horiz ? 1 : 0, dr = horiz ? 0 : 1;
    let blocked = false;
    for (let s = 0; s < len; s++) {
      const cc = c + dc * s, rr = r + dr * s;
      if (cc <= 0 || cc >= cols - 1 || rr <= 0 || rr >= rows - 1 || estCentre(cc, rr)) { blocked = true; break; }
    }
    if (blocked) continue;
    for (let s = 0; s < len; s++) {
      const ii = idx(c + dc * s, r + dr * s);
      if (!cells[ii]) { cells[ii] = 1; filled++; }
    }
  }

  for (let n = 0; n < 24 && filled < maxFilled + 24; n++) {
    const c = 1 + Math.floor(rng() * (cols - 3));
    const r = 1 + Math.floor(rng() * (rows - 3));
    if (estCentre(c, r) || estCentre(c + 1, r + 1) || estCentre(c + 1, r) || estCentre(c, r + 1)) continue;
    for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) {
      const ii = idx(c + dc, r + dr);
      if (!cells[ii]) { cells[ii] = 1; filled++; }
    }
  }

  // Garantie de connexité 100 % depuis le centre par BFS
  const vis = new Uint8Array(cols * rows);
  const q = new Int16Array(cols * rows);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const start = idx(18, 18);
  cells[start] = 0;
  for (let guard = 0; guard < 80; guard++) {
    vis.fill(0);
    let qh = 0, qt = 0;
    vis[start] = 1;
    q[qt++] = start;
    while (qh < qt) {
      const u = q[qh++];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let d = 0; d < 4; d++) {
        const nc = uc + DIRS[d][0], nr = ur + DIRS[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const v = idx(nc, nr);
        if (!cells[v] && !vis[v]) { vis[v] = 1; q[qt++] = v; }
      }
    }

    let firstUn = -1;
    for (let i = 0; i < cols * rows; i++) {
      if (!cells[i] && !vis[i]) { firstUn = i; break; }
    }
    if (firstUn === -1) break;

    const compVis = new Uint8Array(cols * rows);
    const comp = [];
    let ch0 = 0;
    compVis[firstUn] = 1;
    comp.push(firstUn);
    while (ch0 < comp.length) {
      const u = comp[ch0++];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let d = 0; d < 4; d++) {
        const nc = uc + DIRS[d][0], nr = ur + DIRS[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const v = idx(nc, nr);
        if (!cells[v] && !compVis[v]) { compVis[v] = 1; comp.push(v); }
      }
    }
    if (comp.length <= 3) {
      for (let i = 0; i < comp.length; i++) cells[comp[i]] = 1;
      continue;
    }
    let gate = -1, bestDist = Infinity;
    for (let i = 0; i < comp.length; i++) {
      const u = comp[i], uc = u % cols, ur = (u / cols) | 0;
      for (let d = 0; d < 4; d++) {
        const wc = uc + DIRS[d][0], wr = ur + DIRS[d][1];
        if (wc < 0 || wc >= cols || wr < 0 || wr >= rows) continue;
        const wi = idx(wc, wr);
        if (!cells[wi]) continue;
        const oc = wc + DIRS[d][0], or = wr + DIRS[d][1];
        if (oc >= 0 && oc < cols && or >= 0 && or < rows && vis[idx(oc, or)]) {
          gate = wi; break;
        }
        const dd = (wc - mid) * (wc - mid) + (wr - mid) * (wr - mid);
        if (dd < bestDist) { bestDist = dd; gate = wi; }
      }
      if (gate !== -1 && bestDist === Infinity) break;
    }
    if (gate !== -1) cells[gate] = 0;
    else break;
  }

  // Fusion en rectangles maximaux (données JSON simples ; index cellRect reconstruit paresseusement dans G(w))
  const used = new Uint8Array(cols * rows);
  const murs = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ii = idx(c, r);
      if (!cells[ii] || used[ii]) continue;
      let w = 1;
      while (c + w < cols && cells[idx(c + w, r)] && !used[idx(c + w, r)]) w++;
      let h = 1;
      outer: while (r + h < rows) {
        for (let k = 0; k < w; k++) {
          const jj = idx(c + k, r + h);
          if (!cells[jj] || used[jj]) break outer;
        }
        h++;
      }
      for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) used[idx(c + dc, r + dr)] = 1;
      murs.push({
        x: Math.round(c * cw),
        y: Math.round(r * ch),
        w: Math.round(w * cw),
        h: Math.round(h * ch),
      });
    }
  }
  return murs;
}

function genererBreakout(W, H, nbTeams) {
  const n = 12;
  const tw = W / n, th = H / n;
  const tiles = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let team = -2;
      if (nbTeams === 2) {
        if (c <= 1) team = 0;
        else if (c >= n - 2) team = 1;
      } else {
        if (c <= 1 && r <= 1) team = 0;
        else if (c >= n - 2 && r <= 1) team = 1;
        else if (c <= 1 && r >= n - 2) team = 2;
        else if (c >= n - 2 && r >= n - 2) team = 3;
      }
      tiles.push({ c, r, x: c * tw, y: r * th, w: tw, h: th, team, hp: 220, maxHp: 220, attTeam: -2 });
    }
  }
  return { n, tw, th, tiles };
}

function creerRng(seed = Date.now()) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Hasard du monde : la graine est gardée dans l'état (w.graine), une partie reprise continue pareil.
function alea(w) {
  if (w.hasardFixe != null) return w.hasardFixe; // tests : hasard imposé (un nombre)
  w.graine = (w.graine * 1664525 + 1013904223) >>> 0;
  return w.graine / 4294967296;
}

// ---------- Création du monde ----------
export function creerMonde(humains, nbBots = BOTS_DEFAUT, opts = {}) {
  const mode = MODE_IDS.includes(opts.mode) ? opts.mode : 'ffa';
  const minfo = modeInfo(mode);
  const xpChoice = XP_CHOIX.includes(opts.xp) ? opts.xp : 1;
  const equipeMode = EQUIPES_CHOIX.includes(opts.equipes) ? opts.equipes : 'equilibre';
  const temps = TEMPS_CHOIX.includes(opts.temps) ? opts.temps : 0;
  const scoreBut = SCORE_CHOIX.includes(opts.scoreBut) ? opts.scoreBut : 0;
  const bots = mode === 'sandbox' ? clamp(opts.bots != null ? opts.bots : 0, 0, BOTS_MAX) : clamp(nbBots, 0, BOTS_MAX);

  let nbTeams = minfo.teams;
  const totalParticipants = humains.length + bots;
  if (mode === 'tag' && totalParticipants <= 6) nbTeams = 2;
  if (mode === 'breakout' && totalParticipants <= 5) nbTeams = 2;

  const { W, H } = tailleArene(mode, totalParticipants);
  const graine = (opts.seed || (Date.now() ^ Math.floor(Math.random() * 1e9))) >>> 0 || 1;
  const rng = creerRng(graine);

  const w = {
    seq: 1,
    mode,
    nbTeams,
    xpMult: (minfo.xpBase || 1) * xpChoice,
    equipeMode,
    temps: minfo.open ? temps * 60 : 0,
    scoreBut: minfo.open ? scoreBut : 0,
    W, H,
    t: 0,
    hitAcc: 0, // accumulateur 25 Hz pour les dégâts de contact exacts Diep.io
    phase: 'play',
    closingT: 0,
    winTeam: -1,
    winText: '',
    gagnantId: null,
    graine, // hasard du monde : un nombre (pas de fonction dans l'état, voir alea)
    safePad: 0,
    bases: genererBases(mode, W, H),
    murs: mode === 'maze' ? genererMursMaze(W, H, rng) : [],
    breakout: mode === 'breakout' ? genererBreakout(W, H, nbTeams) : null,
    nest: { x: W / 2, y: H / 2, r: mode === 'sandbox' ? 520 : mode === 'maze' ? 1550 : 1150 },
    tanks: [],
    shapes: [],
    bullets: [],
    drones: [],
    baseDrones: [],
    fx: [], // particules légères d'explosion locale
    annonces: [],
    annonceSeq: 0,
    sfxEv: [],
    // Densité de Diep.io (12,5 formes par carré de 2 500 du de côté ≈ 800 formes pour 10 000 × 10 000 unités ;
    // avant : 420, soit 2 fois trop peu de formes à l'écran pour farmer).
    shapeCap: mode === 'sandbox' ? 95 : Math.round(clamp(800 * (W * H) / 1e8, 400, 1000)),
  };

  const teamCounts = Array.from({ length: Math.max(1, nbTeams) }, () => 0);
  const pickTeam = (isHuman) => {
    if (nbTeams === 0) return -1;
    if (isHuman && equipeMode === 'ensemble') { teamCounts[0]++; return 0; }
    let best = 0;
    for (let i = 1; i < nbTeams; i++) if (teamCounts[i] < teamCounts[best]) best = i;
    teamCounts[best]++;
    return best;
  };

  humains.forEach((hInfo) => {
    const team = pickTeam(true);
    const e = creerChar(w, { pid: hInfo.pid, nom: hInfo.nom, team, bot: false });
    w.tanks.push(e);
    placerSpawn(w, e);
  });

  for (let i = 0; i < bots; i++) {
    const team = pickTeam(false);
    const nom = BOT_NOMS[(i + Math.floor(rng() * BOT_NOMS.length)) % BOT_NOMS.length];
    const e = creerChar(w, { nom, team, bot: true });
    w.tanks.push(e);
    placerSpawn(w, e);
  }

  // Dominators
  if (mode === 'domination') {
    const types = ['dom_destroyer', 'dom_gunner', 'dom_trapper'];
    const pos = [
      [W * 0.5, H * 0.16],
      [W * 0.5, H * 0.84],
      [W * 0.16, H * 0.5],
      [W * 0.84, H * 0.5],
    ];
    pos.forEach(([x, y], i) => {
      const tId = types[Math.floor(rng() * types.length)];
      const d = creerChar(w, { nom: `Dominator #${i + 1}`, tank: tId, team: -2, dominator: true, bot: true, xp: XP_MAX });
      d.x = x; d.y = y; d.invinc = 0; d.domIndex = i;
      w.tanks.push(d);
    });
  }

  // Motherships
  if (mode === 'mothership') {
    for (let tm = 0; tm < 2; tm++) {
      let cand = w.tanks.find((e) => !e.bot && e.team === tm);
      if (!cand) cand = w.tanks.find((e) => e.team === tm);
      if (cand) {
        cand.tank = 'mothership';
        cand.mothership = true;
        cand.xp = XP_MAX;
        cand.niv = NIV_MAX;
        cand.stats = [3, 7, 5, 6, 6, 6, 7, 5];
        syncTankStruct(cand, true);
        cand.x = tm === 0 ? 1350 : W - 1350;
        cand.y = H / 2;
      } else {
        const ms = creerChar(w, { nom: `Mothership ${TEAM_NAMES[tm]}`, tank: 'mothership', team: tm, bot: true, mothership: true, xp: XP_MAX });
        ms.stats = [3, 7, 5, 6, 6, 6, 7, 5];
        syncTankStruct(ms, true);
        ms.x = tm === 0 ? 1350 : W - 1350;
        ms.y = H / 2;
        w.tanks.push(ms);
      }
    }
  }

  // Base Drones protecteurs
  for (const b of w.bases) {
    for (let k = 0; k < 6; k++) {
      w.baseDrones.push({
        id: w.seq++, team: b.team, base: b,
        x: b.x + b.w / 2 + (rng() - 0.5) * 200,
        y: b.y + b.h / 2 + (rng() - 0.5) * 200,
        vx: 0, vy: 0, a: rng() * TAU, r: 14,
      });
    }
  }

  peuplerFormes(w, w.shapeCap, w.shapeCap * 2);
  return w;
}

export function ajouterAnnonce(w, text, color = '#222', dur = 4.2) {
  w.annonceSeq++;
  w.annonces.push({ id: w.annonceSeq, text, color, fin: w.t + dur });
  if (w.annonces.length > 4) w.annonces.shift();
}

function pushSfx(w, type, x, y, extra = 0) {
  if (w.sfxEv.length < 24) w.sfxEv.push({ type, x, y, extra });
}

function pushFx(w, x, y, color, r) {
  if (w.fx.length < 48) w.fx.push({ x, y, color, r, t: 0, dur: 0.28 });
}

// ---------- Spawn ----------
function pointDansMur(w, x, y, pad) {
  const mz = mazeGrid(w);
  if (mz) {
    const c0 = Math.max(0, Math.floor((x - pad) / mz.cw));
    const c1 = Math.min(mz.cols - 1, Math.floor((x + pad) / mz.cw));
    const r0 = Math.max(0, Math.floor((y - pad) / mz.ch));
    const r1 = Math.min(mz.rows - 1, Math.floor((y + pad) / mz.ch));
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * mz.cols;
      for (let c = c0; c <= c1; c++) {
        const ri = mz.cellRect[rowOff + c];
        if (ri >= 0) {
          const m = w.murs[ri];
          if (x + pad > m.x && x - pad < m.x + m.w && y + pad > m.y && y - pad < m.y + m.h) return true;
        }
      }
    }
    return false;
  }
  for (const m of w.murs) {
    if (x + pad > m.x && x - pad < m.x + m.w && y + pad > m.y && y - pad < m.y + m.h) return true;
  }
  return false;
}

function ligneLibreMurs(w, x1, y1, x2, y2) {
  if (!w.murs.length) return true;
  for (let i = 1; i <= 4; i++) {
    const t = i * 0.2;
    if (pointDansMur(w, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 8)) return false;
  }
  return true;
}

/**
 * Réapparition des JOUEURS dans l'arène ouverte (plan jeux .io, lot 2.3) : on tire plusieurs endroits, on garde le meilleur.
 * Les robots gardent l'ancien tirage (leur réglage de difficulté, lot 2.1, a été mesuré avec lui) ; les bases d'équipe et les
 * cases du Breakout ne changent pas. Chiffres à retoucher en jouant.
 */
export const PLACE = {
  essais: 45,         // endroits tirés au hasard
  dur: 900,           // unités : jamais plus près d'un char vivant (avant : 620)
  portee: 2000,       // unités : portée du risque d'un char bien plus fort
  scoreFort: 2000,    // score à partir duquel un char pèse 1 dans le risque (plafonné à 3)
  rayonFormes: 1100,  // unités : formes à manger qui comptent
  plafondXpForme: 130, // un pentagone vaut 130 : les gros polygones (Alpha, verts) ne comptent pas
  poidsRichesse: 1,   // points par tranche de 1 000 d'XP de formes à portée
  poidsRisque: 4,     // points perdus quand un char bien plus fort est tout près
};

function placerSpawnChoisi(w, e) {
  const P = PLACE, pad = Math.max(120, e.r + 40), mien = e.score || 0;
  // Les chars à éviter : tous les vivants (Closers et Dominators aussi), plus forts = plus de risque, les 3 premiers aussi.
  const vivants = w.tanks.filter((o) => o !== e && o.vivant);
  const tete = new Set(vivants.filter((o) => !o.closer && !o.dominator).sort((a, b) => b.score - a.score).slice(0, 3));
  const poids = (o) => clamp(((o.score || 0) - mien) / P.scoreFort, 0, 3) + (tete.has(o) ? 1 : 0);
  const formes = w.shapes.filter((s) => !s.dead && !s.crasher && s.kind !== 'alpha' && !s.green);
  const R2 = P.rayonFormes * P.rayonFormes;
  const nid2 = (w.nest.r + 220) ** 2;
  let bon = null, loin = null;
  for (let essai = 0; essai < P.essais; essai++) {
    const x = pad + w.safePad + alea(w) * Math.max(200, w.W - (pad + w.safePad) * 2);
    const y = pad + w.safePad + alea(w) * Math.max(200, w.H - (pad + w.safePad) * 2);
    if (pointDansMur(w, x, y, e.r + 30)) continue;
    const dansNid = hypot2(x - w.nest.x, y - w.nest.y) < nid2;
    let dmin = Infinity, risque = 0;
    for (const o of vivants) {
      const d = Math.sqrt(hypot2(x - o.x, y - o.y));
      if (d < dmin) dmin = d;
      const pw = poids(o);
      if (pw > 0 && d < P.portee) risque += pw * (1 - d / P.portee) ** 2;
    }
    if (!loin || dmin > loin.dmin) loin = { x, y, dmin };
    if (dansNid || dmin < P.dur) continue;
    let xp = 0;
    for (const s of formes) if (hypot2(x - s.x, y - s.y) < R2) xp += Math.min(s.xp, P.plafondXpForme);
    const score = P.poidsRichesse * xp / 1000 - P.poidsRisque * risque;
    if (!bon || score > bon.score) bon = { x, y, score };
  }
  const c = bon || loin;
  if (!c) return false;
  e.x = c.x; e.y = c.y; e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec; e.spawnT = w.t;
  return true;
}

function placerSpawn(w, e) {
  const pad = Math.max(120, e.r + 40);
  if (w.mode === 'breakout' && w.breakout && e.team >= 0) {
    const mesCases = w.breakout.tiles.filter((t) => t.team === e.team);
    if (mesCases.length) {
      const c = mesCases[Math.floor(alea(w) * mesCases.length)];
      e.x = c.x + c.w * (0.25 + alea(w) * 0.5);
      e.y = c.y + c.h * (0.25 + alea(w) * 0.5);
      e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec; e.spawnT = w.t;
      return;
    }
  }
  const base = e.team >= 0 ? w.bases.find((b) => b.team === e.team) : null;
  if (base) {
    e.x = base.x + 80 + alea(w) * Math.max(40, base.w - 160);
    e.y = base.y + 80 + alea(w) * Math.max(40, base.h - 160);
    e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec; e.spawnT = w.t;
    return;
  }
  if (!e.bot && !e.closer && !e.dominator && placerSpawnChoisi(w, e)) return;
  const zoneMaze = w.mode === 'maze' && e.bot && !e.closer && !e.dominator;   // robots du Maze : près du centre (voir NID_BOT.mazeRayon)
  for (let essai = 0; essai < 45; essai++) {
    let x = pad + w.safePad + alea(w) * Math.max(200, w.W - (pad + w.safePad) * 2);
    let y = pad + w.safePad + alea(w) * Math.max(200, w.H - (pad + w.safePad) * 2);
    if (zoneMaze && essai < 40) { // ramène le tirage dans le disque autour du nid (même nombre de tirages au hasard qu'avant)
      const dx = x - w.nest.x, dy = y - w.nest.y, d = Math.hypot(dx, dy), rmax = w.W * NID_BOT.mazeRayon;
      if (d > rmax) { x = w.nest.x + (dx / d) * rmax * (0.55 + 0.45 * (rmax / d)); y = w.nest.y + (dy / d) * rmax * (0.55 + 0.45 * (rmax / d)); }
    }
    if (pointDansMur(w, x, y, e.r + 30)) continue;
    if (essai < 28 && hypot2(x - w.nest.x, y - w.nest.y) < (w.nest.r + 220) ** 2) continue;
    let proche = false;
    for (const o of w.tanks) {
      if (o !== e && o.vivant && hypot2(x - o.x, y - o.y) < 620 * 620) { proche = true; break; }
    }
    if (!proche || essai > 35) {
      e.x = x; e.y = y; e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec; e.spawnT = w.t;
      return;
    }
  }
  e.x = w.W * 0.2 + alea(w) * w.W * 0.6;
  e.y = w.H * 0.2 + alea(w) * w.H * 0.6;
  e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec; e.spawnT = w.t;
}

// ---------- Formes (Polygones, Alpha Pentagons, Crashers, Polygones verts) ----------
function creerForme(w, kind, x, y) {
  const def = SHAPE_DEFS[kind];
  return {
    id: w.seq++,
    kind, x, y,
    vx: (alea(w) - 0.5) * 14,
    vy: (alea(w) - 0.5) * 14,
    a: alea(w) * TAU,
    va: (alea(w) < 0.5 ? -1 : 1) * (0.2 + alea(w) * 0.45),
    r: def.r, hp: def.hp, maxHp: def.hp, dmg: def.dmg, xp: def.xp,
    crasher: !!def.crasher, green: !!def.green, hitFlash: 0, dead: false,
  };
}

/**
 * Réapparition des formes (21 décembre 2026, retour de l'utilisateur : « quand je casse un pentagone géant il réapparaît direct,
 * je me suis déjà fait tuer car il est réapparu sur moi »). Chiffres à nous (pas dans la source), à retoucher en jouant :
 * - le pentagone Alpha (3 000 PV) met `alphaDelai` secondes à revenir après sa destruction ;
 * - aucune forme neuve ne naît à moins de `distChar` unités d'un char vivant (`distAlpha` pour l'Alpha, qui est énorme) ;
 * - si l'Alpha n'a pas trouvé de place (un char campe dans le nid), il réessaie `alphaReessai` secondes plus tard.
 */
export const REAPPARITION = { alphaDelai: 90, alphaReessai: 2, distChar: 450, distAlpha: 1500 };

function loinDesChars(w, x, y, dmin) {
  const d2 = dmin * dmin;
  for (let i = 0; i < w.tanks.length; i++) {
    const t = w.tanks[i];
    if (!t.vivant || t.closer || t.dominator) continue;
    if (hypot2(t.x - x, t.y - y) < d2) return false;
  }
  return true;
}

/** Faut-il (re)faire naître un Alpha maintenant ? (compte les Alpha, l'attente est dans `w.alphaDispo`) */
function alphaAttendu(w) {
  if (w.mode === 'breakout' || w.t < (w.alphaDispo || 0)) return false;
  let alphas = 0;
  for (let i = 0; i < w.shapes.length; i++) if (w.shapes[i].kind === 'alpha' && !w.shapes[i].dead) alphas++;
  return alphas < (w.mode === 'maze' ? 2 : 1);
}

function peuplerFormes(w, cible, maxBatch = 60) {
  let nestCount = 0;
  for (let i = 0; i < w.shapes.length; i++) {
    const k = w.shapes[i].kind;
    if (k === 'pentagon' || k === 'alpha' || w.shapes[i].crasher) nestCount++;
  }
  if (alphaAttendu(w)) {
    let place = false;
    for (let essai = 0; essai < 6 && !place; essai++) {
      const a = alea(w) * TAU, d = alea(w) * (w.nest.r * 0.72);
      const x = w.nest.x + Math.cos(a) * d, y = w.nest.y + Math.sin(a) * d;
      if (pointDansMur(w, x, y, 100) || !loinDesChars(w, x, y, REAPPARITION.distAlpha)) continue;
      w.shapes.push(creerForme(w, 'alpha', x, y));
      place = true;
    }
    if (!place) w.alphaDispo = w.t + REAPPARITION.alphaReessai;
  }
  let guard = 0;
  const maxGuard = Math.max(60, maxBatch * 3);
  while (w.shapes.length < cible && guard++ < maxGuard) {
    const inNest = w.mode !== 'breakout' && nestCount < cible * 0.08 && alea(w) < 0.25;
    let x, y, kind;
    if (inNest) {
      const a = alea(w) * TAU, d = alea(w) * w.nest.r;
      x = w.nest.x + Math.cos(a) * d;
      y = w.nest.y + Math.sin(a) * d;
      const rr = alea(w);
      kind = rr < 0.004 ? 'gpentagon' : rr < 0.66 ? 'pentagon' : rr < 0.87 ? 'crasher_s' : 'crasher_l';
      nestCount++;
    } else {
      x = 120 + w.safePad + alea(w) * Math.max(120, w.W - (120 + w.safePad) * 2);
      y = 120 + w.safePad + alea(w) * Math.max(120, w.H - (120 + w.safePad) * 2);
      if (w.bases.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) continue;
      const rr = alea(w);
      if (rr < 0.003) kind = rr < 0.0015 ? 'gsquare' : rr < 0.0025 ? 'gtriangle' : 'gpentagon';
      else kind = rr < 0.66 ? 'square' : rr < 0.92 ? 'triangle' : 'pentagon';
    }
    if (pointDansMur(w, x, y, 42)) continue;
    if (!loinDesChars(w, x, y, REAPPARITION.distChar)) continue;
    w.shapes.push(creerForme(w, kind, x, y));
  }
}

// ---------- Améliorations (Stats, Évolutions, Sandbox, Dominator) ----------
export function pointsLibres(e) {
  const spent = e.stats.reduce((a, b) => a + b, 0);
  return Math.max(0, pointsPourNiveau(e.niv) - spent);
}

export function gagnerXp(w, e, amount) {
  if (!e || e.closer || e.dominator) return;
  const gain = amount * w.xpMult;
  e.score += gain;
  if (e.score > e.record) e.record = e.score;
  const oldNiv = e.niv;
  e.xp = Math.min(XP_MAX, e.xp + gain);
  e.niv = niveauPourXp(e.xp);
  if (e.niv > oldNiv) {
    const ratio = e.hp / Math.max(1, e.maxHp);
    e.maxHp = hpMaxDe(e);
    e.hp = Math.min(e.maxHp, e.maxHp * ratio + (e.niv - oldNiv) * 2);
    e.r = rayonChar(e);
    if (!e.bot) pushSfx(w, 'lvl', e.x, e.y, e.niv);
    while (e.queue.length && pointsLibres(e) > 0) {
      const idx = e.queue.shift();
      monterStat(w, e, idx);
    }
    if (e.autoStats) appliquerAutoStats(w, e);
  }
}

export function monterStat(w, e, idx) {
  if (!e || !e.vivant || idx < 0 || idx > 7) return false;
  const def = TANKS[e.tank] || TANKS.tank;
  const cap = maxStatDe(def, idx);
  if (pointsLibres(e) <= 0 || e.stats[idx] >= cap) return false;
  e.stats[idx]++;
  if (idx === 1) {
    const oldMax = e.maxHp;
    e.maxHp = hpMaxDe(e);
    e.hp += (e.maxHp - oldMax);
  }
  if (!e.bot) pushSfx(w, 'stat', e.x, e.y, idx);
  return true;
}

// ---------- Répartition automatique des stats (plan jeux .io, lot 1.6) ----------
// Pour jouer sur téléphone sans toucher le panneau : à chaque point gagné, on monte la stat « conseillée ».
// Le build vient de BOT_BUILDS (celui de la classe qu'on joue, sinon un build de tireur) ; les points sont
// répartis en gardant les stats importantes devant (poids décroissants), jamais au-delà du maximum de la classe.
const BUILD_DEFAUT = [6, 5, 4, 3, 7, 1, 0, 2];
const POIDS_AUTO = [5, 4, 3, 3, 2, 2, 1, 1];
export function buildConseille(tankId) {
  const def = TANKS[tankId] || TANKS.tank;
  const b = BOT_BUILDS.find((x) => x.fin === tankId);
  let ordre = b ? b.stats.slice() : null;
  if (!ordre && def.body === 'spike') ordre = [2, 1, 7, 0];
  if (!ordre) ordre = BUILD_DEFAUT.slice();
  for (let i = 0; i < 8; i++) if (!ordre.includes(i)) ordre.push(i);
  return ordre;
}

/** La stat à monter maintenant (indice 0 à 7), ou -1 si tout est au maximum. */
export function statAuto(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  const ordre = buildConseille(e.tank);
  let meilleur = -1, mScore = Infinity;
  for (let r = 0; r < ordre.length; r++) {
    const i = ordre[r];
    if (e.stats[i] >= maxStatDe(def, i)) continue;
    const sc = e.stats[i] / POIDS_AUTO[r];
    if (sc < mScore - 1e-9) { mScore = sc; meilleur = i; }
  }
  return meilleur;
}

/** Dépense tous les points libres du joueur selon le build conseillé (rien si le réglage est coupé). */
export function appliquerAutoStats(w, e) {
  if (!e || !e.autoStats || !e.vivant || e.bot) return false;
  let fait = false, garde = 0;
  while (pointsLibres(e) > 0 && garde++ < 40) {
    const i = statAuto(e);
    if (i < 0 || !monterStat(w, e, i)) break;
    fait = true;
  }
  return fait;
}

// ---------- Visée assistée (plan jeux .io, lot 1.6) ----------
// Au téléphone, viser au pouce est imprécis : quand le joueur tire, sa visée est attirée vers la cible la plus
// proche de la direction où il vise (un char d'abord, puis une forme). Ce n'est pas un verrouillage : il garde la
// main (la visée n'est tirée que de `force` vers la cible, seulement dans le cône). Chiffres à nous.
export const ASSIST = { portee: 1100, cone: 0.3, force: 0.7 };
export function viseeAssistee(w, e, a) {
  const portee = ASSIST.portee * champVueDe(e);
  const R2 = portee * portee;
  let mScore = Infinity, mDiff = 0, trouve = false;
  const essai = (o, poids) => {
    const dx = o.x - e.x, dy = o.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 > R2 || d2 < 1) return;
    const d = Math.sqrt(d2);
    const diff = normA(Math.atan2(dy, dx) - a);
    const ad = Math.abs(diff);
    if (ad > ASSIST.cone + Math.atan2(o.r || 20, d)) return;
    const sc = (ad + d / 5000) * poids;
    if (sc < mScore) { mScore = sc; mDiff = diff; trouve = true; }
  };
  for (const o of w.tanks) {
    if (o === e || !o.vivant || o.closer || o.dominator || o.alpha < 0.25 || sontAllies(e, o)) continue;
    essai(o, 1);
  }
  for (let i = 0; i < w.shapes.length; i++) {
    const sh = w.shapes[i];
    if (!sh.dead) essai(sh, 1.4);
  }
  return trouve ? normA(a + mDiff * ASSIST.force) : a;
}

export function mettreEnFileStat(e, idx) {
  if (!e || idx < 0 || idx > 7) return false;
  const def = TANKS[e.tank] || TANKS.tank;
  const cap = maxStatDe(def, idx);
  const deja = e.stats[idx] + e.queue.filter((i) => i === idx).length;
  if (deja >= cap) return false;
  e.queue.push(idx);
  return true;
}

export function evoluerChar(w, e, targetId) {
  if (!e || !e.vivant || !TANKS[targetId]) return false;
  const evos = evolutionsPour(e.tank, e.niv);
  if (!evos.includes(targetId)) return false;
  e.tank = targetId;
  const def = TANKS[targetId];
  for (let i = 0; i < 8; i++) {
    const cap = maxStatDe(def, i);
    if (e.stats[i] > cap) e.stats[i] = cap;
  }
  w.drones = w.drones.filter((d) => d.ownerId !== e.id);
  syncTankStruct(e, false);
  if (!e.bot) pushSfx(w, 'evo', e.x, e.y);
  if (e.autoStats) appliquerAutoStats(w, e);
  return true;
}

export function basculerDominator(w, e) {
  if (w.mode !== 'domination' || !e || !e.vivant || e.bot) return false;
  if (e.pilotingDom) {
    const dom = w.tanks.find((t) => t.id === e.pilotingDom);
    if (dom) dom.domPilot = null;
    e.pilotingDom = null;
    return true;
  }
  let best = null, bestD = Infinity;
  for (const t of w.tanks) {
    if (t.dominator && t.team === e.team && !t.domPilot) {
      const d = hypot2(t.x - e.x, t.y - e.y);
      if (d < bestD) { bestD = d; best = t; }
    }
  }
  if (!best) return false;
  best.domPilot = e.id;
  e.pilotingDom = best.id;
  return true;
}

export function actionSandbox(w, e, cmd) {
  if (w.mode !== 'sandbox' || !e) return false;
  if (cmd === 'lvl') {
    if (!e.vivant) return false;
    if (e.niv < NIV_MAX) {
      const nextXp = XP_NIVEAU[e.niv] - e.xp + 1;
      gagnerXp(w, e, nextXp / w.xpMult);
    } else {
      gagnerXp(w, e, 5000 / w.xpMult);
    }
    return true;
  }
  if (cmd === 'class') {
    if (!e.vivant) return false;
    const i = SANDBOX_CYCLE_IDS.indexOf(e.tank);
    const next = SANDBOX_CYCLE_IDS[(i + 1) % SANDBOX_CYCLE_IDS.length];
    e.tank = next;
    w.drones = w.drones.filter((d) => d.ownerId !== e.id);
    syncTankStruct(e, true);
    ajouterAnnonce(w, `${e.nom} → ${TANKS[next].name}`, '#00b2e1', 2.2);
    return true;
  }
  if (cmd === 'god') {
    e.god = !e.god;
    ajouterAnnonce(w, `${e.nom} : God Mode ${e.god ? 'ON' : 'OFF'}`, '#ffe869', 2.2);
    return true;
  }
  if (cmd === 'suicide') {
    if (e.vivant) tuerChar(w, e, null);
    return true;
  }
  if (cmd === 'bot') {
    if (w.tanks.filter((t) => t.bot && !t.closer).length >= BOTS_MAX) return false;
    const nom = BOT_NOMS[Math.floor(alea(w) * BOT_NOMS.length)];
    const b = creerChar(w, { nom, team: -1, bot: true });
    w.tanks.push(b);
    placerSpawn(w, b);
    redimensionnerSandbox(w);
    return true;
  }
  if (cmd === 'closer') {
    spawnArenaClosers(w, 1);
    ajouterAnnonce(w, '⚠️ Un Arena Closer a été invoqué !', '#e5484d', 3);
    return true;
  }
  return false;
}

function redimensionnerSandbox(w) {
  if (w.mode !== 'sandbox') return;
  const n = w.tanks.filter((t) => !t.closer).length;
  const { W, H } = tailleArene('sandbox', n);
  w.W = W; w.H = H;
  w.nest.x = W / 2; w.nest.y = H / 2;
}

function spawnArenaClosers(w, count = 6) {
  for (let i = 0; i < count; i++) {
    const ac = creerChar(w, { nom: 'Arena Closer', tank: 'arena_closer', team: -4, bot: true, closer: true, xp: XP_MAX });
    ac.god = true;
    ac.stats = [7, 7, 7, 7, 7, 7, 7, 7];
    syncTankStruct(ac, true);
    const a = (i / Math.max(1, count)) * TAU;
    ac.x = clamp(w.W / 2 + Math.cos(a) * (w.W * 0.44), 140, w.W - 140);
    ac.y = clamp(w.H / 2 + Math.sin(a) * (w.H * 0.44), 140, w.H - 140);
    w.tanks.push(ac);
  }
}

function declencherFin(w, text, winTeam = -1, gagnantId = null) {
  if (w.phase !== 'play') return;
  w.phase = 'closing';
  w.closingT = REGLAGES.closingSec;
  w.winTeam = winTeam;
  w.winText = text;
  w.gagnantId = gagnantId;
  ajouterAnnonce(w, `${text} — Arena Closers !`, '#ffe869', REGLAGES.closingSec);
  spawnArenaClosers(w, 6);
  pushSfx(w, 'dom', w.W / 2, w.H / 2);
}

export function sontAllies(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.closer && b.closer) return true;
  if (a.team >= 0 && b.team >= 0 && a.team === b.team) return true;
  return false;
}

// ---------- Tir, projectiles, drones & auto-tourelles ----------
function compterDronesDe(w, ownerId) {
  let n = 0;
  for (let i = 0; i < w.drones.length; i++) if (w.drones[i].ownerId === ownerId) n++;
  return n;
}

function capDronesDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  if (def.necro) return 22 + e.stats[6] * 2;
  return def.droneCap || 0;
}

function tirerCanon(w, e, bi, b) {
  if (b.shape === 'visual') return;
  const ang = e.a + (b.a || 0) + (alea(w) - 0.5) * (b.spread || 0);
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const perpX = -sin, perpY = cos;
  const R = e.r;
  const sx = e.x + cos * (b.l * R) + perpX * ((b.off || 0) * R);
  const sy = e.y + sin * (b.l * R) + perpY * ((b.off || 0) * R);

  // Vitesse de balle équilibrée (1 gu = 50 du) : 2 pts Vit.Balles ≈ vitesse max Tri-Angle
  const baseSpd = 580 + e.stats[3] * 75;
  const forwardVel = Math.max(0, e.vx * cos + e.vy * sin) * 0.25;
  const bSpd = baseSpd * (b.spd || 1) + forwardVel;
  // Formules officielles Diep.io : Penetration = 8 + 6*stat (HP balle), Damage = 7 + 3*stat
  const basePen = 8 + e.stats[4] * 6;
  const baseDmg = 7 + e.stats[5] * 3;
  const bPen = basePen * (b.pen || 1);
  const bDmg = baseDmg * (b.dmg || 1);
  // Balles ordinaires (diepindepth §3.5.1) : accélération b_A = (2 + 0,3 × stat) × vitesse du canon (du/tick),
  // frottement 10 %/tick -> vitesse finale 10 × b_A ; vitesse de départ = finale + 30 du/tick.
  const accBalle = (500 + 75 * e.stats[3]) * (b.spd || 1) * DU; // vitesse finale en u/s
  const departBalle = accBalle + 750 * DU;
  const bRad = Math.max(5.5, (b.size || (b.w * 0.48)) * R);

  const isDroneType = b.type === 'drone' || b.type === 'sunchip' || b.type === 'swarm' || b.type === 'minion';
  if (isDroneType) {
    const cap = b.max ? Math.min(b.max, capDronesDe(e) || b.max) : capDronesDe(e);
    if (cap > 0 && compterDronesDe(w, e.id) >= cap) return;
    // Vitesse d'un drone (diepindepth, physics/README.txt) : il prend l'accélération des balles, donc (500 + 75 × stat) ×
    // vitesse du canon × DU u/s (Overseer niveau 0 : ≈ 283 u/s). Avant le 20 décembre 2026 : (640 + 78 × stat) sans DU (≈ 1,8 fois trop vite).
    const dSpd = (500 + e.stats[3] * 75) * (b.spd || 1) * DU;
    w.drones.push({
      id: w.seq++, ownerId: e.id, team: e.team, closer: e.closer,
      kind: b.type, auto: !!b.auto,
      x: sx, y: sy, vx: cos * bSpd * 0.45, vy: sin * bSpd * 0.45, a: ang,
      r: bRad, hp: bPen, maxHp: bPen, dmg: bDmg,
      spd: dSpd, life: b.type === 'swarm' ? (b.life || 4.2) : 999,
      fireCd: 0.35, dead: false,
    });
  } else {
    const ordinaire = !b.type || b.type === 'bullet' || b.type === 'closer';
    w.bullets.push({
      id: w.seq++, ownerId: e.id, team: e.team, closer: e.closer,
      kind: b.type || 'bullet',
      x: sx, y: sy,
      vx: cos * (ordinaire ? departBalle : bSpd), vy: sin * (ordinaire ? departBalle : bSpd), a: ang,
      acc: ordinaire ? accBalle : 0,
      r: bRad, hp: bPen, maxHp: bPen, dmg: bDmg,
      life: b.life || 3.0, maxLife: b.life || 3.0,
      subCd: 0.14, spin: 0, baseSpd, basePen, baseDmg, dead: false,
    });
  }

  // Recul officiel Motion Mechanics #2 : Basic = 20 du (0.4 gu), friction 2.634/s ; en unités du jeu : ×DU
  const recDisp = (b.recoil || 0) * 20 * DU * (TANKS[e.tank].kbResist != null ? TANKS[e.tank].kbResist : 1);
  if (!TANKS[e.tank].immobile && recDisp > 0) {
    e.vx -= cos * recDisp * 2.634;
    e.vy -= sin * recDisp * 2.634;
  }
  e.recoil[bi] = 1;
  e.stillT = 0;
  e.alpha = Math.min(1, e.alpha + 0.45);
  if (e.invinc > 0 && !e.bot) e.invinc = 0;
  if (!e.bot) pushSfx(w, b.type === 'trap' ? 'trap' : isDroneType ? 'drone' : 'shoot', e.x, e.y, bRad);
}

function tirerTourelle(w, e, ti, tDef, tState) {
  const mountA = e.a + (tDef.a || 0);
  const bx = e.x + Math.cos(mountA) * (tDef.dist * e.r);
  const by = e.y + Math.sin(mountA) * (tDef.dist * e.r);
  const ang = tState.a;
  const R = e.r;
  const sx = bx + Math.cos(ang) * (tDef.l * R * 0.72);
  const sy = by + Math.sin(ang) * (tDef.l * R * 0.72);
  const bSpd = (580 + e.stats[3] * 75) * (tDef.spd || 1);
  const bPen = (8 + e.stats[4] * 6) * (tDef.pen || 1);
  const bDmg = (7 + e.stats[5] * 3) * (tDef.dmg || 0.3);
  const bRad = Math.max(5.5, (tDef.size || 0.42) * R * 0.62);

  w.bullets.push({
    id: w.seq++, ownerId: e.id, team: e.team, closer: e.closer, kind: 'bullet',
    x: sx, y: sy, vx: Math.cos(ang) * bSpd, vy: Math.sin(ang) * bSpd, a: ang,
    r: bRad, hp: bPen, maxHp: bPen, dmg: bDmg, life: 2.6, maxLife: 2.6, dead: false,
  });
  tState.recoil = 1;
}

// ---------- Détection des gestes du canon (« non » et « spin-to-team ») ----------
function majGestes(w, e) {
  const prev = e.gHist.length ? e.gHist[e.gHist.length - 1] : null;
  const da = prev ? normA(e.a - prev.a) : 0;
  e.gHist.push({ t: w.t, a: e.a, da, fire: !!(e.in.fire || e.in.autoFire) });
  while (e.gHist.length > 2 && w.t - e.gHist[0].t > 1.6) e.gHist.shift();

  let sumDa = 0, absDa = 0, flips = 0, lastSign = 0, swing = 0, fired = 0;
  for (let i = 1; i < e.gHist.length; i++) {
    const h = e.gHist[i];
    if (h.fire) fired++;
    sumDa += h.da;
    absDa += Math.abs(h.da);
    if (Math.abs(h.da) > 0.025) {
      const sg = Math.sign(h.da);
      if (lastSign && sg !== lastSign) {
        if (swing >= 0.20 && swing <= 2.6) flips++;
        swing = Math.abs(h.da);
      } else {
        swing += Math.abs(h.da);
      }
      lastSign = sg;
    }
  }
  const fireRatio = e.gHist.length ? fired / e.gHist.length : 0;

  if (e.in.autoSpin || (Math.abs(sumDa) >= 4.4 && fireRatio < 0.45)) {
    e.geste = 'spin';
    e.gesteT = w.t + 1.2;
  } else if (flips >= 3 && Math.abs(sumDa) < 2.2 && absDa >= 1.2 && fireRatio < 0.35) {
    e.geste = 'non';
    e.gesteT = w.t + 1.4;
  } else if (w.t > e.gesteT) {
    e.geste = null;
  }
}

function botEpargne(e, o) {
  const ia = e && e.ia;
  if (!ia) return false;
  if (ia.allies.has(o.id) || ia.treve.has(o.id)) return true;
  if (ia.social && ia.social.cible === o.id) {
    const m = ia.social.mode;
    return m === 'attente_spin' || m === 'spin' || m === 'non_rassure';
  }
  return false;
}

// ---------- Ce que voient les robots : drones, balles, chemin dans le labyrinthe, nid (21 décembre 2026) ----------
// Retour de l'utilisateur sur le Maze : « je croise rarement les bots, il n'y a personne au centre », « ils sont vraiment nuls »,
// « les bots ne voient pas les drones : quand je les attaque de loin avec des drones ils ne les évitent pas, ils ne bougent pas ».
// Avant, un robot ne regardait que les AUTRES CHARS (à 1 050 unités au plus) : ni les drones, ni les balles, ni un char qui le touche
// de plus loin ; il farmait la forme la plus proche où qu'il soit (donc jamais le nid : ≈ 9 % du temps dedans dans le Maze) et se
// coinçait contre les murs. Tous les chiffres sont à nous (pas dans la source) : à retoucher en jouant.
export const VUE_BOT = {
  intervalle: 0.1,    // s entre deux coups d'œil (un réflexe humain, et ça coûte peu)
  rayon: 560,         // unités : drones et balles regardés
  horizon: 0.9,       // s : une balle qui passe près de moi dans ce délai est une menace
  marge: 34,          // unités : « près » = à moins de (mon rayon + celui de la balle + marge)
  droneProche: 420,   // unités : un drone ennemi plus près que ça est visé (les balles l'arrêtent)…
  proprio: 1100,      // …sauf si son propriétaire est à portée de tir (plus près que ça) et en vue : on vise le char
  riposte: 2200,      // unités : on répond à un char qui nous touche, même de très loin
  plusFort: 10,       // niveaux d'écart : face à un char bien plus fort, on s'éloigne au lieu de foncer
};
// Où un robot va farmer : le nid (pentagones : 130 XP chacun) quand il a du niveau, les carrés et triangles avant.
// Mesuré (12 robots, 6 graines, 3 min) : dès le niveau 5, les robots arrivent trop tôt dans une zone pleine de crashers et se font
// tuer en boucle (niveau médian 9 au lieu de 20, le 1er fait plus de 2 fois le 2e 32 % du temps) ; à 12 : niveau 12, 20 % ; à 18 : niveau 15, 6 %.
export const NID_BOT = {
  nivMin: 12, nivEtale: 6,  // niveau pour aller au nid : 12 à 17 selon le robot (d'après son numéro : pas de hasard de plus)
  alphaNiv: 16,             // niveau pour oser s'attaquer à l'Alpha (3 000 PV)
  enRoute: 150,             // unités : en route vers le nid, on tire sur ce qui est tout près (sans s'arrêter longtemps)
  mazeRayon: 0.25,           // Maze : les robots naissent à moins de cette part de la largeur du centre (arène de 18 000 : sinon on ne se croise jamais)
  ferme: 560,               // unités : portée de recherche d'une forme quand on farme
  dedans: 0.9,              // part du rayon du nid à partir de laquelle on est « arrivé »
};

const niveauNid = (e) => NID_BOT.nivMin + ((e.id * 7) % NID_BOT.nivEtale);

function tankDe(w, id) {
  for (let i = 0; i < w.tanks.length; i++) if (w.tanks[i].id === id) return w.tanks[i];
  return null;
}

/** Aucun mur sur le segment (à `pad` unités près) : un point tous les ≈ 110 unités. */
function voieLibre(w, x1, y1, x2, y2, pad) {
  if (!w.murs.length) return true;
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 110));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (pointDansMur(w, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, pad)) return false;
  }
  return true;
}

const _vueB = [];
/**
 * Un coup d'œil du robot autour de lui (toutes les 0,1 s, gardé dans `ia.vue` : des nombres seulement) :
 * - `fx, fy, n` : de combien et de quel côté s'écarter des balles qui vont passer sur lui ;
 * - `nDr, dd, dx, dy, dvx, dvy, own` : les drones ennemis à portée (le plus proche : où il est, où il va, à qui il est).
 * Les drones et les balles d'un char qui l'épargne (trêve, allié) ne comptent pas.
 */
function regarderAutour(w, e) {
  const ia = e.ia;
  if (ia.vue && w.t < ia.vue.fin) return ia.vue;
  const V = VUE_BOT;
  const o = { fin: w.t + V.intervalle, t0: w.t, fx: 0, fy: 0, n: 0, nDr: 0, dd: Infinity, dx: 0, dy: 0, dvx: 0, dvy: 0, own: -1 };
  let ownId = -1, ownEpargne = false;
  const epargne = (id) => {
    if (id !== ownId) { ownId = id; const t = tankDe(w, id); ownEpargne = !!t && botEpargne(e, t); }
    return ownEpargne;
  };

  const near = G(w).b.query(e.x, e.y, V.rayon, _vueB);
  for (let i = 0; i < near.length; i++) {
    const b = near[i];
    if (b.dead || b.ownerId === e.id) continue;
    if (b.team >= 0 && e.team >= 0 && b.team === e.team) continue;
    if (b.closer && e.closer) continue;
    const px = b.x - e.x, py = b.y - e.y, v2 = b.vx * b.vx + b.vy * b.vy;
    if (v2 < 900) { // un piège posé : un obstacle, on ne s'en approche pas
      const d = Math.sqrt(px * px + py * py) || 1, lim = e.r + b.r + 70;
      if (d < lim && !epargne(b.ownerId)) { const k = 1 - d / lim; o.fx -= (px / d) * k; o.fy -= (py / d) * k; o.n++; }
      continue;
    }
    const t = -(px * b.vx + py * b.vy) / v2;           // quand la balle sera au plus près de moi
    if (t <= 0 || t > V.horizon) continue;
    const cx = px + b.vx * t, cy = py + b.vy * t;      // où elle passera, par rapport à moi
    const lim = e.r + b.r + V.marge;
    if (cx * cx + cy * cy > lim * lim) continue;
    if (epargne(b.ownerId)) continue;
    const vn = Math.sqrt(v2), nx = -b.vy / vn, ny = b.vx / vn;
    let side = -(cx * nx + cy * ny);                   // de quel côté de sa trajectoire je suis
    if (Math.abs(side) < 4) side = (e.id & 1) ? 1 : -1;
    const sg = side > 0 ? 1 : -1, poids = 1 - t / V.horizon;
    o.fx += nx * sg * poids; o.fy += ny * sg * poids; o.n++;
  }
  const fm = Math.hypot(o.fx, o.fy);
  if (fm > 1.2) { o.fx = (o.fx / fm) * 1.2; o.fy = (o.fy / fm) * 1.2; }

  const R2 = V.rayon * V.rayon;
  let best2 = Infinity;
  for (let i = 0; i < w.drones.length; i++) {
    const d = w.drones[i];
    if (d.dead || d.ownerId === e.id) continue;
    if (d.team >= 0 && e.team >= 0 && d.team === e.team) continue;
    if (d.closer && e.closer) continue;
    const dx = d.x - e.x, dy = d.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 > R2 || epargne(d.ownerId)) continue;
    o.nDr++;
    if (d2 < best2) { best2 = d2; o.dx = d.x; o.dy = d.y; o.dvx = d.vx; o.dvy = d.vy; o.own = d.ownerId; }
  }
  if (o.nDr) o.dd = Math.sqrt(best2);
  ia.vue = o;
  return o;
}

// Chemin dans le labyrinthe : recherche en largeur sur les 36 × 36 cases (1 296 cases : quelques microsecondes), refaite au plus
// toutes les 0,35 s par robot. `pointDeRoute` rend le point où se diriger pour aller vers (tx, ty), ou null si on peut y aller tout droit.
const _bfsPar = new Int16Array(36 * 36), _bfsFile = new Int16Array(36 * 36), _bfsChemin = new Int16Array(36 * 36);
function pointDeRoute(w, e, tx, ty) {
  const mz = mazeGrid(w);
  if (!mz) return null;
  const pad = e.r + 22;
  if (voieLibre(w, e.x, e.y, tx, ty, pad)) return null;
  const ia = e.ia, cols = mz.cols, rows = mz.rows;
  const tc = clamp(Math.floor(tx / mz.cw), 0, cols - 1), tr = clamp(Math.floor(ty / mz.ch), 0, rows - 1);
  const rt = ia.route;
  if (rt && w.t < rt.fin && rt.tc === tc && rt.tr === tr) return { x: rt.x, y: rt.y };

  let c0 = clamp(Math.floor(e.x / mz.cw), 0, cols - 1), r0 = clamp(Math.floor(e.y / mz.ch), 0, rows - 1);
  if (mz.cellRect[r0 * cols + c0] >= 0) { // collé contre un mur (poussé dedans) : la case libre voisine
    let ok = false;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c0 + dc, nr = r0 + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && mz.cellRect[nr * cols + nc] < 0) { c0 = nc; r0 = nr; ok = true; break; }
    }
    if (!ok) return null;
  }
  const n = cols * rows;
  _bfsPar.fill(-2);
  const depart = r0 * cols + c0, visee = tr * cols + tc;
  _bfsPar[depart] = -1;
  let qh = 0, qt = 0, arrivee = depart, meilleur = Infinity;
  _bfsFile[qt++] = depart;
  while (qh < qt) {
    const u = _bfsFile[qh++], uc = u % cols, ur = (u / cols) | 0;
    const dd = (uc - tc) * (uc - tc) + (ur - tr) * (ur - tr);
    if (dd < meilleur) { meilleur = dd; arrivee = u; if (u === visee) break; }
    for (let k = 0; k < 4; k++) {
      const nc = uc + (k === 0 ? 1 : k === 1 ? -1 : 0), nr = ur + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const v = nr * cols + nc;
      if (_bfsPar[v] !== -2 || mz.cellRect[v] >= 0) continue;
      _bfsPar[v] = u;
      _bfsFile[qt++] = v;
    }
  }
  void n;
  // Le chemin du départ à l'arrivée (on le remonte puis on le retourne), puis le point le plus loin qu'on voit en ligne droite.
  let len = 0;
  for (let u = arrivee; u !== -1; u = _bfsPar[u]) _bfsChemin[len++] = u;
  let wp = null;
  for (let k = Math.min(len - 1, 7); k >= 1; k--) { // _bfsChemin[len - 1] = départ ; _bfsChemin[len - 1 - k] = k cases plus loin
    const u = _bfsChemin[len - 1 - k];
    const x = ((u % cols) + 0.5) * mz.cw, y = (((u / cols) | 0) + 0.5) * mz.ch;
    if (k === 1 || voieLibre(w, e.x, e.y, x, y, pad)) { wp = { x, y }; break; }
  }
  if (!wp) return null;
  ia.route = { fin: w.t + 0.35, tc, tr, x: wp.x, y: wp.y };
  return wp;
}

// ---------- IA humaine des bots ----------
function majBotSocialEtDecision(w, e, dt) {
  const ia = e.ia;
  if (!ia) return;

  while (pointsLibres(e) > 0) {
    let ok = false;
    for (const stIdx of ia.statsOrd) {
      if (monterStat(w, e, stIdx)) { ok = true; break; }
    }
    if (!ok) {
      for (let i = 0; i < 8; i++) if (monterStat(w, e, i)) { ok = true; break; }
    }
    if (!ok) break;
  }
  const evos = evolutionsPour(e.tank, e.niv);
  if (evos.length) {
    const pref = ia.chemin.find((id) => evos.includes(id));
    evoluerChar(w, e, pref || evos[Math.floor(alea(w) * evos.length)]);
  }

  for (const [id, exp] of ia.treve) if (w.t > exp) ia.treve.delete(id);
  for (const [id] of ia.allies) {
    const t = w.tanks.find((x) => x.id === id);
    if (!t || !t.vivant || sontAllies(e, t)) ia.allies.delete(id);
  }

  const modeSolo = w.nbTeams === 0;
  const mef = ia.mefiance != null ? ia.mefiance : 0.45;
  let plusProcheEnnemi = null, distEnnemi = Infinity;
  let dangerFort = null, distDanger = Infinity;
  let allieEnDanger = null, agresseurAllie = null;
  let waryTarget = null, waryDist = Infinity, waryShoot = false;

  for (const o of w.tanks) {
    if (o === e || !o.vivant || o.closer || o.dominator) continue;
    if (sontAllies(e, o) || o.alpha < 0.25) continue;
    const d2 = hypot2(o.x - e.x, o.y - e.y);
    if (d2 > 1050 * 1050) continue;
    const d = Math.sqrt(d2);

    const lien = ia.allies.get(o.id);
    const inTreve = ia.treve.has(o.id);
    if (lien || inTreve) {
      if (lien && ia.perso === 'traitre' && w.t - lien.t > 8.5 && d < 400) {
        const cibleFaible = o.hp < o.maxHp * 0.48;
        const tourneLeDos = Math.abs(normA(o.a - Math.atan2(e.y - o.y, e.x - o.x))) > 1.75;
        if (cibleFaible || (tourneLeDos && alea(w) < dt * 0.45)) {
          ia.allies.delete(o.id);
          ia.social = { mode: 'trahi', cible: o.id, fin: w.t + 6.0 };
          plusProcheEnnemi = o; distEnnemi = d;
          break;
        }
      }
      if (lien && o.lastAttacker && o.lastAttacker !== e.id && w.t - o.lastHitT < 2.2) {
        const agr = w.tanks.find((x) => x.id === o.lastAttacker && x.vivant);
        if (agr && !sontAllies(e, agr)) { allieEnDanger = o; agresseurAllie = agr; }
      }

      const oDef = TANKS[o.tank] || TANKS.tank;
      const isRammerO = oDef.body === 'smasher' || oDef.body === 'spike' || oDef.body === 'landmine' || o.stats[2] >= 5;
      const vigile = inTreve || mef >= 0.42 || (lien && w.t - lien.t < 6.0 && mef >= 0.25) || isRammerO;
      let broken = false;
      if (vigile) {
        const distRecul = 250 + mef * 165 + (isRammerO ? 75 : 0);
        const distTropPres = 140 + mef * 65 + (isRammerO ? 55 : 0);
        if (d < distTropPres) {
          const ct = lien ? (lien.closeT = (lien.closeT || 0) + dt) : 0.4;
          if (d < distTropPres * 0.76 || ct >= 0.35) {
            waryTarget = o; waryDist = d; waryShoot = true;
          }
          if (d < distTropPres * 0.68 || ct >= 0.95 || mef >= 0.72 || inTreve) {
            ia.allies.delete(o.id);
            ia.treve.delete(o.id);
            ia.socialCd = w.t + 6.0;
            plusProcheEnnemi = o; distEnnemi = d;
            broken = true;
          }
        } else {
          if (lien && lien.closeT > 0) lien.closeT = Math.max(0, lien.closeT - dt * 1.5);
          if (d < distRecul && d < waryDist) {
            waryTarget = o; waryDist = d;
          }
        }
      }
      if (!broken) continue;
    }

    if (modeSolo && w.t > ia.socialCd && !ia.social && d < 560) {
      if (o.geste === 'spin') {
        const baseP = ia.perso === 'amical' ? 0.62 : ia.perso === 'traitre' ? 0.58 : ia.perso === 'prudent' ? 0.36 : ia.perso === 'troll' ? 0.16 : 0.05;
        const proxNiv = 1 + Math.max(0, 1 - Math.abs(e.niv - o.niv) / 18) * 0.72;
        const proba = Math.min(0.92, baseP * proxNiv);
        ia.socialCd = w.t + 3.2;
        if (alea(w) < proba) {
          if (mef >= 0.55) {
            ia.social = {
              mode: 'attente_spin', cible: o.id,
              spinFin: w.t + 0.9, confirmAt: w.t + 0.45, fin: w.t + 3.2,
              dir: alea(w) < 0.5 ? 1 : -1, spinSpd: 18 + alea(w) * 5,
            };
          } else {
            ia.allies.set(o.id, { t: w.t, hits: 0, closeT: 0 });
            ia.social = {
              mode: 'spin', cible: o.id, fin: w.t + 1.15 + alea(w) * 0.25,
              baseA: e.a, dir: alea(w) < 0.5 ? 1 : -1, spinSpd: 18 + alea(w) * 5,
            };
          }
          break;
        }
      }
      if (o.geste === 'non' && d < 480) {
        const mercyP = ia.perso === 'amical' ? 0.75 : ia.perso === 'prudent' ? 0.55 : ia.perso === 'traitre' ? 0.16 : ia.perso === 'troll' ? 0.10 : 0.07;
        ia.socialCd = w.t + 3.8;
        if (alea(w) < mercyP) {
          if (ia.perso === 'amical' && Math.abs(e.niv - o.niv) <= 10 && alea(w) < 0.45) {
            ia.treve.set(o.id, w.t + 6.5);
            ia.social = {
              mode: 'attente_spin', cible: o.id,
              spinFin: w.t + 1.15, confirmAt: w.t + 0.35, fin: w.t + 4.8,
              dir: alea(w) < 0.5 ? 1 : -1, spinSpd: 19 + alea(w) * 4,
            };
          } else {
            ia.treve.set(o.id, w.t + 15);
            ia.social = {
              mode: 'non_rassure', cible: o.id, fin: w.t + 1.45,
              baseA: Math.atan2(o.y - e.y, o.x - e.x), freq: 26 + alea(w) * 6,
            };
          }
          break;
        }
      }
      if (ia.perso === 'troll' && e.niv >= 24 && e.niv - o.niv >= 12 && d < 450 && alea(w) < 0.68) {
        ia.socialCd = w.t + 9.0;
        ia.social = { mode: 'troll', cible: o.id, fin: w.t + 3.6 + alea(w) * 2.6, dir: alea(w) < 0.5 ? 1 : -1 };
        break;
      }
      if (w.t > ia.proposeCd && !o.geste && d > 190 && (ia.perso === 'amical' || ia.perso === 'prudent' || ia.perso === 'traitre') && Math.abs(e.niv - o.niv) <= 12) {
        const oViseMoi = (o.in.fire || o.in.autoFire) && Math.abs(normA(o.a - Math.atan2(e.y - o.y, e.x - o.x))) < 0.5;
        if (!oViseMoi) {
          ia.proposeCd = w.t + 4.5 + alea(w) * 3.5;
          const propP = ia.perso === 'amical' ? 0.38 : ia.perso === 'traitre' ? 0.26 : 0.18;
          if (alea(w) < propP) {
            ia.socialCd = w.t + 4.2;
            ia.social = {
              mode: 'attente_spin', cible: o.id,
              spinFin: w.t + 1.15 + alea(w) * 0.35, confirmAt: w.t + 0.35, fin: w.t + 4.8 + alea(w) * 1.2,
              dir: alea(w) < 0.5 ? 1 : -1, spinSpd: 18 + alea(w) * 5,
            };
            break;
          }
        }
      }
    }

    if (o.niv - e.niv >= 10 && d < distDanger) { distDanger = d; dangerFort = o; }
    if (d < distEnnemi) { distEnnemi = d; plusProcheEnnemi = o; }
  }

  if (w.t > ia.socialCd && !ia.social && !e.mothership) {
    const menace = (e.hp < e.maxHp * 0.36 && w.t - e.lastHitT < 1.8 && plusProcheEnnemi) || (dangerFort && distDanger < 360);
    if (menace) {
      const peurP = ia.perso === 'prudent' ? 0.62 : ia.perso === 'amical' ? 0.52 : ia.perso === 'traitre' ? 0.34 : ia.perso === 'troll' ? 0.22 : 0.14;
      ia.socialCd = w.t + 5.5;
      if (alea(w) < peurP) {
        const src = dangerFort || plusProcheEnnemi;
        ia.social = {
          mode: 'peur', cible: src.id, fin: w.t + 2.3 + alea(w) * 1.1,
          baseA: Math.atan2(src.y - e.y, src.x - e.x), freq: 34 + alea(w) * 8,
        };
      }
    }
  }

  if (ia.social) {
    if (w.t >= ia.social.fin) {
      const prevMode = ia.social.mode, prevCible = ia.social.cible;
      ia.social = null;
      if (prevMode === 'troll') {
        const vic = w.tanks.find((x) => x.id === prevCible && x.vivant);
        if (vic) { plusProcheEnnemi = vic; distEnnemi = Math.hypot(vic.x - e.x, vic.y - e.y); }
      }
    } else {
      const cible = w.tanks.find((x) => x.id === ia.social.cible && x.vivant);
      if (ia.social.mode === 'peur') {
        const angVers = cible ? Math.atan2(cible.y - e.y, cible.x - e.x) : ia.social.baseA;
        const freq = ia.social.freq || 36;
        const perp = angVers + Math.PI / 2;
        const zig = Math.sin(w.t * 9) * 0.25;
        e.in.ix = clamp(-Math.cos(angVers) * 0.92 + Math.cos(perp) * zig, -1, 1);
        e.in.iy = clamp(-Math.sin(angVers) * 0.92 + Math.sin(perp) * zig, -1, 1);
        e.in.a = angVers + Math.tanh(Math.sin(w.t * freq) * 1.5) * 0.85;
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'non_rassure') {
        const angVers = cible ? Math.atan2(cible.y - e.y, cible.x - e.x) : ia.social.baseA;
        const freq = ia.social.freq || 28;
        e.in.ix = -Math.cos(angVers) * 0.42; e.in.iy = -Math.sin(angVers) * 0.42;
        e.in.a = angVers + Math.tanh(Math.sin(w.t * freq) * 1.4) * 0.72;
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'spin') {
        const spinSpd = ia.social.spinSpd || 20;
        const dC = cible ? Math.hypot(cible.x - e.x, cible.y - e.y) : Infinity;
        if (cible && dC < 260 + mef * 120) {
          const angVers = Math.atan2(cible.y - e.y, cible.x - e.x);
          e.in.ix = -Math.cos(angVers) * 0.8; e.in.iy = -Math.sin(angVers) * 0.8;
        } else {
          e.in.ix = Math.cos(w.t * 11) * 0.22; e.in.iy = Math.sin(w.t * 11) * 0.22;
        }
        e.in.a = normA(e.a + ia.social.dir * dt * spinSpd);
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'attente_spin') {
        if (!cible) {
          ia.social = null;
        } else {
          const dx = cible.x - e.x, dy = cible.y - e.y, dC = Math.hypot(dx, dy) || 1;
          const angVers = Math.atan2(dy, dx);
          const cibleViseMoi = (cible.in.fire || cible.in.autoFire) && Math.abs(normA(cible.a - (angVers + Math.PI))) < 0.48 && dC < 640;
          if (cible.geste === 'spin' && w.t >= (ia.social.confirmAt || 0) && !cibleViseMoi) {
            ia.treve.delete(cible.id);
            ia.allies.set(cible.id, { t: w.t, hits: 0, closeT: 0 });
            ia.social = { mode: 'spin', cible: cible.id, fin: w.t + 0.75, dir: ia.social.dir, spinSpd: 20 + alea(w) * 3 };
            e.in.a = normA(e.a + ia.social.dir * dt * ia.social.spinSpd);
            e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
            return;
          }
          if (cible.geste === 'non') {
            ia.treve.set(cible.id, w.t + 12);
            ia.social = { mode: 'non_rassure', cible: cible.id, fin: w.t + 1.35, baseA: angVers, freq: 26 + alea(w) * 6 };
            e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
            return;
          }
          if (cibleViseMoi || dC < 165 + mef * 55) {
            ia.social = null;
            ia.treve.delete(cible.id);
            ia.socialCd = w.t + 6.0;
            plusProcheEnnemi = cible; distEnnemi = dC;
          } else {
            const safeD = 320 + mef * 130;
            if (dC < safeD) {
              e.in.ix = -Math.cos(angVers) * 0.85; e.in.iy = -Math.sin(angVers) * 0.85;
            } else {
              e.in.ix = Math.cos(w.t * 10) * 0.16; e.in.iy = Math.sin(w.t * 10) * 0.16;
            }
            if (w.t < ia.social.spinFin) {
              e.in.a = normA(e.a + ia.social.dir * dt * (ia.social.spinSpd || 20));
            } else {
              e.in.a = angVers + Math.sin(w.t * 7) * 0.08;
            }
            e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
            return;
          }
        }
      }
      if (ia.social && ia.social.mode === 'troll' && cible) {
        const dx = cible.x - e.x, dy = cible.y - e.y, d = Math.hypot(dx, dy) || 1;
        const ang = Math.atan2(dy, dx), tangent = ang + ia.social.dir * (Math.PI / 2);
        const pull = d > 220 ? 0.85 : d < 150 ? -0.6 : 0.1;
        e.in.ix = Math.cos(ang) * pull + Math.cos(tangent) * 0.75;
        e.in.iy = Math.sin(ang) * pull + Math.sin(tangent) * 0.75;
        if (Math.sin(w.t * 2.4) > 0.35) { e.in.a = normA(e.a + dt * 19.5); e.in.fire = false; }
        else { e.in.a = ang + ia.social.dir * 0.62; e.in.fire = Math.sin(w.t * 5) > 0.55; }
        e.in.repel = false;
        return;
      }
      if (ia.social && ia.social.mode === 'trahi' && cible) {
        plusProcheEnnemi = cible; distEnnemi = Math.hypot(cible.x - e.x, cible.y - e.y);
      }
    }
  }

  if (agresseurAllie) {
    plusProcheEnnemi = agresseurAllie;
    distEnnemi = Math.hypot(agresseurAllie.x - e.x, agresseurAllie.y - e.y);
  }

  // Ce que le robot voit autour de lui (balles et drones ennemis) et qui l'attaque, même de très loin (drones d'un char hors de vue,
  // sniper) : avant, il ne regardait que les chars à moins de 1 050 unités et ne réagissait à rien d'autre.
  const vue = regarderAutour(w, e);
  const adresse = 0.55 + ((e.id * 37) % 40) / 100;   // 0,55 à 0,94 : certains robots esquivent mieux que d'autres (sans hasard)
  let riposte = false, fuiteAgresseur = null;
  if (!ia.social && !agresseurAllie) {
    let agr = null;
    const valide = (a) => a && a.vivant && !a.closer && !a.dominator && !sontAllies(e, a) && !botEpargne(e, a);
    if (e.lastAttacker != null && w.t - e.lastHitT < 4) { const a = tankDe(w, e.lastAttacker); if (valide(a)) agr = a; }
    if (!agr && vue.nDr > 0 && vue.own >= 0) { const a = tankDe(w, vue.own); if (valide(a)) agr = a; }
    if (agr) {
      const da = Math.hypot(agr.x - e.x, agr.y - e.y);
      if (da < VUE_BOT.riposte) {
        if (agr.niv - e.niv >= VUE_BOT.plusFort && da > 380) fuiteAgresseur = agr;   // bien plus fort : on s'éloigne, on ne fonce pas
        else if (plusProcheEnnemi !== agr && (!plusProcheEnnemi || da < distEnnemi || distEnnemi > 920)) { plusProcheEnnemi = agr; distEnnemi = da; riposte = true; }
      }
    }
  }

  const margin = w.safePad + 220;
  let steerX = 0, steerY = 0;
  if (e.x < margin) steerX += 1.5;
  if (e.x > w.W - margin) steerX -= 1.5;
  if (e.y < margin) steerY += 1.5;
  if (e.y > w.H - margin) steerY -= 1.5;
  for (const b of w.bases) {
    if (b.team !== e.team) {
      const cx = clamp(e.x, b.x, b.x + b.w), cy = clamp(e.y, b.y, b.y + b.h);
      const d = Math.hypot(e.x - cx, e.y - cy);
      if (d < 340) {
        steerX += ((e.x - cx) / (d || 1)) * 2.2;
        steerY += ((e.y - cy) / (d || 1)) * 2.2;
      }
    }
  }

  const def = TANKS[e.tank] || TANKS.tank;
  const isRam = def.body === 'smasher' || def.body === 'spike' || def.body === 'landmine' || e.stats[2] >= 6;
  const isDrone = def.droneCap > 0 && def.barrels.some((b) => b.type === 'drone' || b.type === 'sunchip' || b.type === 'minion');

  let targetX = null, targetY = null, wantFire = false, isEnemy = false;
  if (plusProcheEnnemi && (distEnnemi < (isRam ? 780 : 920) || (riposte && !isRam))) {
    // Visée : la balle met ≈ d / 560 s à arriver (elle part vite puis ralentit) ; on vise là où sera le char (avant : toujours 0,25 s,
    // donc loin derrière un char qui bouge). Un robot moins adroit anticipe moins bien.
    const lead = clamp(distEnnemi / 560, 0.1, 0.7) * (0.55 + 0.45 * adresse);
    targetX = plusProcheEnnemi.x + plusProcheEnnemi.vx * lead;
    targetY = plusProcheEnnemi.y + plusProcheEnnemi.vy * lead;
    wantFire = true; isEnemy = true;
  } else if (w.mode === 'domination') {
    const dom = w.tanks.find((t) => t.dominator && t.team !== e.team);
    if (dom) { targetX = dom.x; targetY = dom.y; wantFire = hypot2(dom.x - e.x, dom.y - e.y) < 820 * 820; }
  } else if (w.mode === 'mothership') {
    const ms = w.tanks.find((t) => t.mothership && t.vivant && t.team !== e.team);
    if (ms && e.niv >= 18) { targetX = ms.x; targetY = ms.y; wantFire = hypot2(ms.x - e.x, ms.y - e.y) < 620 * 620; }
  } else if (w.mode === 'breakout' && w.breakout) {
    let bestTile = null, bd = Infinity;
    for (const tl of w.breakout.tiles) {
      if (tl.team === e.team) continue;
      const d = hypot2(tl.x + tl.w / 2 - e.x, tl.y + tl.h / 2 - e.y);
      if (d < bd) { bd = d; bestTile = tl; }
    }
    if (bestTile) { targetX = bestTile.x + bestTile.w / 2; targetY = bestTile.y + bestTile.h / 2; wantFire = bd < 460 * 460; }
  }

  // Des drones ennemis tout près : on les vise (une balle les arrête) quand leur propriétaire est trop loin ou hors de vue.
  // Un propriétaire à portée passe avant : s'il tombe, ses drones disparaissent avec lui.
  if (vue.nDr > 0 && vue.dd < VUE_BOT.droneProche && !isRam
      && (!isEnemy || distEnnemi > VUE_BOT.proprio || (w.murs.length && !ligneLibreMurs(w, e.x, e.y, targetX, targetY)))) {
    const lead = (w.t - vue.t0) + 0.15;
    targetX = vue.dx + vue.dvx * lead; targetY = vue.dy + vue.dvy * lead;
    wantFire = true; isEnemy = true;
  }

  // Farmer : les carrés et triangles les plus proches tant qu'on est petit ; dès qu'on a un peu de niveau, le nid (pentagones),
  // où se retrouvent les autres. Avant, un robot farmait la forme la plus proche où qu'il soit : jamais le centre.
  let versNid = false;
  if (targetX == null && w.mode !== 'breakout' && !e.mothership && w.nest && e.niv >= niveauNid(e)
      && hypot2(e.x - w.nest.x, e.y - w.nest.y) > (w.nest.r * NID_BOT.dedans) ** 2) versNid = true;
  if (targetX == null) {
    const rayonS = versNid ? NID_BOT.enRoute : NID_BOT.ferme;
    const near = G(w).s.query(e.x, e.y, rayonS, G(w).q);
    let bestS = null, bestScore = -1;
    for (let i = 0; i < near.length; i++) {
      const s = near[i];
      if (s.dead) continue;
      if (s.kind === 'alpha' && e.niv < NID_BOT.alphaNiv) continue;   // 3 000 PV : trop gros pour un petit char
      const d2 = hypot2(s.x - e.x, s.y - e.y);
      if (d2 > rayonS * rayonS) continue;
      if (w.murs.length && !ligneLibreMurs(w, e.x, e.y, s.x, s.y)) continue;
      const val = (s.xp + (s.crasher ? 80 : 0)) / (Math.sqrt(d2) + 80);
      if (val > bestScore) { bestScore = val; bestS = s; }
    }
    if (bestS) { targetX = bestS.x; targetY = bestS.y; wantFire = true; }
  }

  if (targetX != null && wantFire && w.murs.length && !ligneLibreMurs(w, e.x, e.y, targetX, targetY)) {
    wantFire = false;
  }

  if (!isEnemy && ia.allies.size > 0 && !allieEnDanger && !waryTarget) {
    const firstId = ia.allies.keys().next().value;
    const al = w.tanks.find((x) => x.id === firstId && x.vivant);
    if (al) {
      const dAl = Math.hypot(al.x - e.x, al.y - e.y);
      if (dAl > 380 + mef * 160) { steerX += ((al.x - e.x) / dAl) * 0.9; steerY += ((al.y - e.y) / dAl) * 0.9; }
    }
  }

  ia.strafeT -= dt;
  if (ia.strafeT <= 0) { ia.strafe = -ia.strafe; ia.strafeT = 1.4 + alea(w) * 2.2; }

  if (waryTarget && !isEnemy) {
    const wx = waryTarget.x - e.x, wy = waryTarget.y - e.y, wd = Math.hypot(wx, wy) || 1;
    const wAng = Math.atan2(wy, wx);
    steerX -= (wx / wd) * 1.25;
    steerY -= (wy / wd) * 1.25;
    e.in.a = lerpA(e.a, wAng, Math.min(1, dt * 14));
    e.in.mx = waryTarget.x; e.in.my = waryTarget.y; e.in.hasM = true;
    e.in.fire = !!waryShoot;
    e.in.repel = false;
  } else if (targetX != null) {
    const dx = targetX - e.x, dy = targetY - e.y, d = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    e.in.a = lerpA(e.a, ang, Math.min(1, dt * 11));
    e.in.mx = targetX; e.in.my = targetY; e.in.hasM = true;
    e.in.fire = wantFire && !isRam;
    e.in.repel = false;
    if (isRam && (e.tank === 'booster' || e.tank === 'tri_angle')) { e.in.a = ang + Math.PI; e.in.fire = true; }
    const desired = isRam ? 0 : isEnemy ? (e.hp < e.maxHp * 0.35 ? 480 : 300) : 200;
    const radial = d > desired + 45 ? 1 : d < desired - 45 ? -0.9 : 0;
    const tang = isEnemy && !isRam ? ia.strafe * 0.65 : 0;
    // Un mur entre nous : on marche par le chemin du labyrinthe (avant : tout droit, contre le mur), on garde la visée sur la cible.
    let wa = ang;
    if (radial > 0 && w.murs.length && d > 200) {
      const wp = pointDeRoute(w, e, targetX, targetY);
      if (wp) wa = Math.atan2(wp.y - e.y, wp.x - e.x);
    }
    steerX += Math.cos(wa) * radial - Math.sin(wa) * tang;
    steerY += Math.sin(wa) * radial + Math.cos(wa) * tang;
    if (isDrone) e.in.fire = true;
  } else if (versNid) {
    const wp = pointDeRoute(w, e, w.nest.x, w.nest.y);
    const ang = Math.atan2((wp ? wp.y : w.nest.y) - e.y, (wp ? wp.x : w.nest.x) - e.x);
    steerX += Math.cos(ang);
    steerY += Math.sin(ang);
    e.in.a = lerpA(e.a, ang, Math.min(1, dt * 6));
    e.in.fire = false; e.in.repel = false;
  } else {
    ia.wanderT -= dt;
    if (ia.wanderT <= 0) {
      let base = Math.atan2(w.nest.y - e.y, w.nest.x - e.x);
      const wp = w.murs.length ? pointDeRoute(w, e, w.nest.x, w.nest.y) : null;
      if (wp) base = Math.atan2(wp.y - e.y, wp.x - e.x);
      ia.wanderA = base + (alea(w) - 0.5) * 2.2;
      ia.wanderT = 2.0 + alea(w) * 3.0;
    }
    steerX += Math.cos(ia.wanderA) * 0.85;
    steerY += Math.sin(ia.wanderA) * 0.85;
    e.in.a = lerpA(e.a, ia.wanderA, Math.min(1, dt * 6));
    e.in.fire = false; e.in.repel = false;
  }

  // Esquive : se pousser de côté des balles qui vont passer sur nous (moins fort pour un char qui fonce, moins bien pour un robot maladroit).
  if (vue.n > 0 && !e.pilotingDom) {
    const k = (isRam ? 0.5 : 1) * adresse * 1.5;
    steerX += vue.fx * k; steerY += vue.fy * k;
  }
  // Un char bien plus fort nous attaque de loin : on s'éloigne (on tire quand même sur ses drones s'il y en a).
  if (fuiteAgresseur) {
    const fa = Math.atan2(fuiteAgresseur.y - e.y, fuiteAgresseur.x - e.x);
    steerX -= Math.cos(fa) * 1.1; steerY -= Math.sin(fa) * 1.1;
  }

  let m = Math.hypot(steerX, steerY);
  if (w.murs.length && m > 0.1) {
    const look = e.r + 65;
    const baseA = Math.atan2(steerY, steerX);
    if (pointDansMur(w, e.x + Math.cos(baseA) * look, e.y + Math.sin(baseA) * look, e.r * 0.85)) {
      const s = ia.strafe || 1;
      const offs = [s * 1.05, -s * 1.05, s * 2.1, -s * 2.1];
      for (let k = 0; k < offs.length; k++) {
        const na = baseA + offs[k];
        if (!pointDansMur(w, e.x + Math.cos(na) * look, e.y + Math.sin(na) * look, e.r * 0.85)) {
          steerX = Math.cos(na) * Math.min(1, m);
          steerY = Math.sin(na) * Math.min(1, m);
          if (targetX == null && !waryTarget) ia.wanderA = na;
          break;
        }
      }
      m = Math.hypot(steerX, steerY);
    }
  }
  if (m > 1) { steerX /= m; steerY /= m; }
  e.in.ix = steerX; e.in.iy = steerY;
}

function majSpecialIA(w, e, dt) {
  let cible = null, bestD = Infinity;
  for (const o of w.tanks) {
    if (o === e || !o.vivant) continue;
    if (e.dominator && sontAllies(e, o)) continue;
    if (e.closer && (o.closer || o.dominator)) continue;
    if (o.alpha < 0.2 && !e.closer) continue;
    const d = hypot2(o.x - e.x, o.y - e.y);
    if (d < bestD) { bestD = d; cible = o; }
  }
  if (e.dominator) {
    if (cible && bestD < 800 * 800) {
      e.in.a = lerpA(e.a, Math.atan2(cible.y - e.y, cible.x - e.x), Math.min(1, dt * 7));
      e.in.fire = true;
    } else {
      e.in.a = normA(e.a + dt * 0.45);
      e.in.fire = false;
    }
    e.in.ix = 0; e.in.iy = 0;
    return;
  }
  if (cible) {
    const dx = cible.x - e.x, dy = cible.y - e.y, d = Math.hypot(dx, dy) || 1;
    e.in.a = lerpA(e.a, Math.atan2(dy, dx), Math.min(1, dt * 8));
    e.in.mx = cible.x; e.in.my = cible.y; e.in.hasM = true;
    const p = d > 180 ? 1 : 0.1;
    e.in.ix = (dx / d) * p; e.in.iy = (dy / d) * p;
    e.in.fire = true;
  } else {
    e.in.a = normA(e.a + dt * 0.8);
    e.in.ix = Math.cos(w.t * 0.5 + e.id) * 0.5;
    e.in.iy = Math.sin(w.t * 0.5 + e.id) * 0.5;
    e.in.fire = false;
  }
}

// ---------- Dégâts & élimination ----------
function infligerDegatsChar(w, vic, dmg, attackerId) {
  if (!vic.vivant || vic.god || vic.invinc > 0 || dmg <= 0) return;
  vic.hp -= dmg;
  vic.hitFlash = 1;
  vic.lastHitT = w.t;
  vic.alpha = Math.min(1, vic.alpha + 0.5);
  vic.stillT = 0;
  if (attackerId != null) {
    vic.lastAttacker = attackerId;
    if (vic.ia && vic.ia.social && vic.ia.social.cible === attackerId) {
      const m = vic.ia.social.mode;
      if (m === 'attente_spin' || m === 'spin' || m === 'non_rassure') {
        vic.ia.social = null;
        vic.ia.socialCd = w.t + 6.0;
      }
    }
    if (vic.ia && vic.ia.allies.has(attackerId)) {
      const l = vic.ia.allies.get(attackerId);
      l.hits++;
      const mef = vic.ia.mefiance != null ? vic.ia.mefiance : 0.45;
      const maxHits = mef >= 0.6 ? 1 : mef >= 0.35 ? 2 : 3;
      if (l.hits >= maxHits || dmg > vic.maxHp * 0.15) vic.ia.allies.delete(attackerId);
    }
    if (vic.ia && vic.ia.treve.has(attackerId)) vic.ia.treve.delete(attackerId);
  }
  if (vic.hp <= 0) {
    const tueur = attackerId != null ? w.tanks.find((t) => t.id === attackerId) : null;
    tuerChar(w, vic, tueur);
  }
}

function tuerChar(w, vic, tueur) {
  if (vic.dominator) {
    if (vic.domPilot) {
      const p = w.tanks.find((t) => t.id === vic.domPilot);
      if (p) p.pilotingDom = null;
      vic.domPilot = null;
    }
    const newTeam = tueur && tueur.team >= 0 ? tueur.team : -2;
    if (vic.team === -2 && newTeam >= 0) {
      vic.team = newTeam;
      ajouterAnnonce(w, `Les ${TEAM_NAMES[newTeam]} capturent ${vic.nom} !`, TEAM_COLORS[newTeam], 4);
    } else {
      vic.team = -2;
      ajouterAnnonce(w, `${vic.nom} est contesté (neutre) !`, '#ffe869', 3.5);
    }
    vic.hp = vic.maxHp;
    pushSfx(w, 'dom', vic.x, vic.y);
    verifierVictoireMode(w);
    return;
  }

  vic.vivant = false;
  vic.hp = 0;
  vic.morts++;
  vic.vieLongue = Math.max(vic.vieLongue || 0, w.t - vic.spawnT); // plus longue vie (titres de fin)
  vic.deathInfo = {
    by: tueur ? tueur.nom : (w.mode === 'survival' ? 'la zone' : 'un polygone'),
    score: Math.round(vic.score),
    niv: vic.niv,
    tank: (TANKS[vic.tank] || TANKS.tank).name,
    tempsVie: Math.max(1, Math.round(w.t - vic.spawnT)),
    cause: tueur ? 'char' : (w.mode === 'survival' ? 'zone' : 'polygone'), // statistiques locales (lot 2.6)
  };
  pushFx(w, vic.x, vic.y, vic.team >= 0 ? TEAM_COLORS[vic.team] : '#f14e54', vic.r * 1.4);

  if (vic.pilotingDom) {
    const dom = w.tanks.find((t) => t.id === vic.pilotingDom);
    if (dom) dom.domPilot = null;
    vic.pilotingDom = null;
  }
  w.drones = w.drones.filter((d) => d.ownerId !== vic.id);

  if (tueur && tueur !== vic && tueur.vivant) {
    tueur.kills++;
    const xpGain = Math.min(XP_MAX, vic.xp); // le score du vaincu (plafonné au niv. 45)
    gagnerXp(w, tueur, xpGain / w.xpMult);
    if (!tueur.bot) {
      pushSfx(w, 'kill', vic.x, vic.y);
      // Notification de kill authentique Diep.io (masquée si ≥ 20 niveaux d'écart en FFA/Maze)
      const hideNotif = (w.mode === 'ffa' || w.mode === 'maze') && (tueur.niv - vic.niv >= 20);
      if (!hideNotif) ajouterAnnonce(w, `Tu as éliminé ${vic.nom} !`, '#00e16e', 2.6);
    }
  }
  if (!vic.bot) pushSfx(w, 'death', vic.x, vic.y);

  if (vic.mothership && w.mode === 'mothership') {
    const winTm = vic.team === 0 ? 1 : 0;
    declencherFin(w, `🏆 Les ${TEAM_NAMES[winTm]} détruisent le Mothership !`, winTm);
    return;
  }
  if (w.mode === 'tag' && tueur && tueur.team >= 0 && tueur.team !== vic.team) {
    vic.team = tueur.team;
  }
  if (w.mode === 'survival') {
    vic.respawn = 99999;
    verifierVictoireMode(w);
    return;
  }

  const respawnNiv = Math.min(22, Math.max(1, Math.floor(vic.niv / 2)));
  vic.respawnXp = XP_NIVEAU[respawnNiv - 1];
  vic.respawn = REGLAGES.respawnSec;
  verifierVictoireMode(w);
}

export function reapparaitreMaintenant(w, e) {
  if (!e || e.vivant || w.mode === 'survival' || w.phase !== 'play') return false;
  if (e.respawn > REGLAGES.respawnSec - 0.8) return false;
  reapparaitre(w, e);
  return true;
}

function reapparaitre(w, e) {
  e.vivant = true;
  e.respawn = 0;
  e.deathInfo = null;
  e.tank = 'tank';
  e.xp = e.respawnXp || 0;
  e.score = e.xp;
  e.niv = niveauPourXp(e.xp);
  e.stats = [0, 0, 0, 0, 0, 0, 0, 0];
  e.queue = [];
  e.alpha = 1;
  e.stillT = 0;
  e.hitFlash = 0;
  e.lastAttacker = null;
  syncTankStruct(e, true);
  if (e.bot && !e.closer && !e.dominator) initBotIA(w, e);
  placerSpawn(w, e);
}

function verifierVictoireMode(w) {
  if (w.phase !== 'play') return;
  if (w.mode === 'domination') {
    const doms = w.tanks.filter((t) => t.dominator);
    if (doms.length >= 4 && doms[0].team >= 0 && doms.every((d) => d.team === doms[0].team)) {
      const tm = doms[0].team;
      declencherFin(w, `🏆 Les ${TEAM_NAMES[tm]} contrôlent les 4 Dominators !`, tm);
    }
  } else if (w.mode === 'tag') {
    const actifs = w.tanks.filter((t) => !t.closer && t.team >= 0);
    if (actifs.length > 1 && actifs.every((t) => t.team === actifs[0].team)) {
      const tm = actifs[0].team;
      declencherFin(w, `🏆 Les ${TEAM_NAMES[tm]} ont rallié toute l'arène !`, tm);
    }
  } else if (w.mode === 'survival') {
    const vivants = w.tanks.filter((t) => !t.closer && t.vivant);
    if (vivants.length <= 1 && w.tanks.filter((t) => !t.closer).length > 1) {
      const g = vivants[0];
      declencherFin(w, g ? `🏆 ${g.nom} est le dernier survivant !` : '🏆 Fin de Survival !', -1, g ? g.id : null);
    }
  } else if (w.mode === 'breakout' && w.breakout) {
    const owners = new Set(w.breakout.tiles.map((t) => t.team).filter((tm) => tm >= 0));
    if (owners.size === 1) {
      const tm = [...owners][0];
      declencherFin(w, `🏆 Les ${TEAM_NAMES[tm]} ont conquis tout le territoire !`, tm);
    }
  }
}

function resoudreMurCercle(w, obj, rebond = 0) {
  let hit = false;
  const resolveOne = (m) => {
    const cx = clamp(obj.x, m.x, m.x + m.w);
    const cy = clamp(obj.y, m.y, m.y + m.h);
    const dx = obj.x - cx, dy = obj.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < obj.r * obj.r) {
      hit = true;
      const d = Math.sqrt(d2);
      if (d > 0.001) {
        const nx = dx / d, ny = dy / d;
        obj.x = cx + nx * obj.r;
        obj.y = cy + ny * obj.r;
        const vn = obj.vx * nx + obj.vy * ny;
        if (vn < 0) {
          obj.vx -= (1 + rebond) * vn * nx;
          obj.vy -= (1 + rebond) * vn * ny;
        }
      } else {
        obj.y = m.y - obj.r;
      }
    }
  };
  const mz = mazeGrid(w);
  if (mz) {
    const c0 = Math.max(0, Math.floor((obj.x - obj.r) / mz.cw));
    const c1 = Math.min(mz.cols - 1, Math.floor((obj.x + obj.r) / mz.cw));
    const r0 = Math.max(0, Math.floor((obj.y - obj.r) / mz.ch));
    const r1 = Math.min(mz.rows - 1, Math.floor((obj.y + obj.r) / mz.ch));
    let u0 = -1, u1 = -1, u2 = -1, u3 = -1;
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * mz.cols;
      for (let c = c0; c <= c1; c++) {
        const ri = mz.cellRect[rowOff + c];
        if (ri < 0 || ri === u0 || ri === u1 || ri === u2 || ri === u3) continue;
        if (u0 < 0) u0 = ri;
        else if (u1 < 0) u1 = ri;
        else if (u2 < 0) u2 = ri;
        else if (u3 < 0) u3 = ri;
        resolveOne(w.murs[ri]);
      }
    }
    return hit;
  }
  for (let i = 0; i < w.murs.length; i++) resolveOne(w.murs[i]);
  return hit;
}

// Formule officielle de dégâts partiels Diep.io :
// si la santé de l'attaquant (attHp) est inférieure aux dégâts subis (defDmg),
// ses dégâts infligés sont multipliés par (attHp / defDmg).
function degatsPartiels(attDmg, attHp, defDmg) {
  if (defDmg <= 0 || attHp >= defDmg) return attDmg;
  return attDmg * Math.max(0, attHp / defDmg);
}

// ---------- Pas de simulation 60 Hz ----------
export function pas(w, dt = REGLAGES.pas) {
  w.t += dt;
  w.sfxEv.length = 0;
  w.annonces = w.annonces.filter((a) => a.fin > w.t);
  for (let i = w.fx.length - 1; i >= 0; i--) {
    w.fx[i].t += dt;
    if (w.fx[i].t >= w.fx[i].dur) w.fx.splice(i, 1);
  }

  if (w.phase === 'closing') {
    w.closingT -= dt;
    if (w.closingT <= 0) { w.phase = 'done'; return true; }
  }
  if (w.phase === 'done') return false;

  if (w.phase === 'play') {
    if (w.temps > 0 && w.t >= w.temps) {
      const top = classement(w)[0];
      declencherFin(w, top ? `⏱️ Temps écoulé ! ${top.nom} est en tête !` : '⏱️ Temps écoulé !', top ? top.team : -1, top ? top.id : null);
    } else if (w.scoreBut > 0) {
      const g = w.tanks.find((t) => !t.closer && !t.dominator && t.score >= w.scoreBut);
      if (g) declencherFin(w, `🏆 ${g.nom} atteint ${scoreTxt(w.scoreBut)} pts !`, g.team, g.id);
    }
  }

  if (w.mode === 'survival' && w.phase === 'play') {
    w.safePad = Math.min(w.W * 0.43, w.t * 18);
  }

  // Reconstruire la grille spatiale des formes pour l'IA et les collisions
  G(w).s.clear();
  for (let i = 0; i < w.shapes.length; i++) G(w).s.add(w.shapes[i]);

  // 1. Mise à jour des chars
  for (const e of w.tanks) {
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 8);
    if (!e.vivant) {
      if (!e.closer && !e.dominator && w.phase === 'play') {
        e.respawn -= dt;
        if (e.respawn <= 0) reapparaitre(w, e);
      }
      continue;
    }

    if (e.dominator && e.domPilot) {
      const p = w.tanks.find((t) => t.id === e.domPilot && t.vivant);
      if (p) { e.in.a = p.in.a; e.in.fire = p.in.fire || p.in.autoFire; }
      else { e.domPilot = null; majSpecialIA(w, e, dt); }
    } else if (e.closer || e.dominator) {
      majSpecialIA(w, e, dt);
    } else if (e.bot) {
      majBotSocialEtDecision(w, e, dt);
    }

    const def = TANKS[e.tank] || TANKS.tank;
    if (e.in.autoSpin && !e.bot) e.in.a = normA(e.a + dt * 2.8);
    e.a = (e.assist && !e.bot && !e.in.autoSpin && (e.in.fire || e.in.autoFire)) ? viseeAssistee(w, e, e.in.a) : e.in.a;

    if (!e.closer && !e.dominator) majGestes(w, e);

    const spd = e.pilotingDom ? 0 : vitesseDe(e);
    const ix = e.pilotingDom ? 0 : clamp(e.in.ix || 0, -1, 1);
    const iy = e.pilotingDom ? 0 : clamp(e.in.iy || 0, -1, 1);
    const m = Math.hypot(ix, iy);
    const ax = m > 1 ? ix / m : ix, ay = m > 1 ? iy / m : iy;
    e.vx += ax * spd * 2.634 * dt;
    e.vy += ay * spd * 2.634 * dt;
    const drag = Math.exp(-2.634 * dt);
    e.vx *= drag; e.vy *= drag;
    e.x += e.vx * dt; e.y += e.vy * dt;

    if (e.invinc > 0) {
      e.invinc -= dt;
      if (m > 0.25 && e.invinc < REGLAGES.spawnInvincSec - 1.2) e.invinc = 0;
    }

    e.x = clamp(e.x, e.r, w.W - e.r);
    e.y = clamp(e.y, e.r, w.H - e.r);
    if (w.murs.length) resoudreMurCercle(w, e, 0.05);

    if (w.mode === 'survival' && w.safePad > 0) {
      if (e.x < w.safePad || e.x > w.W - w.safePad || e.y < w.safePad || e.y > w.H - w.safePad) {
        infligerDegatsChar(w, e, 16 * dt, null);
      }
    }

    // Régénération officielle Diep.io :
    // - Avant 30 s sans dégâts : (maxHp / 30) * (0.03 + 0.12 * regenStat) par seconde
    // - Après 30 s (Hyper Regen) : +10 % de maxHp par seconde, en plus
    if (e.hp < e.maxHp && !e.dominator) {
      const hyper = (w.t - e.lastHitT) >= REGLAGES.hyperRegenDelay;
      const baseRate = (e.maxHp / 30) * (0.03 + 0.12 * e.stats[0]);
      const rate = hyper ? baseRate + e.maxHp * 0.10 : baseRate; // Hyper : +10 %/s, cumulée (diepindepth)
      e.hp = Math.min(e.maxHp, e.hp + rate * dt);
    }

    if (def.invis) {
      const bouge = Math.hypot(e.vx, e.vy) > 22 || (e.in.fire || e.in.autoFire);
      if (bouge) { e.stillT = 0; e.alpha = Math.min(1, e.alpha + dt * 2.5); }
      else { e.stillT += dt; e.alpha = Math.max(0.02, 1 - e.stillT / def.invis.fade); }
    } else {
      e.alpha = 1;
    }

    if (def.predatorZoom) {
      const tx = e.in.repel ? Math.cos(e.a) * 620 : 0;
      const ty = e.in.repel ? Math.sin(e.a) * 620 : 0;
      e.predOff.x += (tx - e.predOff.x) * Math.min(1, dt * 6);
      e.predOff.y += (ty - e.predOff.y) * Math.min(1, dt * 6);
    } else {
      e.predOff.x = 0; e.predOff.y = 0;
    }

    // Reload officiel Diep.io : 0.60 * 0.914^stat * barrel.reload
    // Machine à cycle normalisé [0, 1] : préserve toujours le décalage (delay) même après une pause ou un up de Cadence.
    const reloadFactor = 0.60 * Math.pow(0.914, e.stats[6]);
    const wantShoot = !e.pilotingDom && (e.in.fire || e.in.autoFire);
    if (!e.del || e.del.length !== def.barrels.length) {
      e.del = def.barrels.map(() => 0);
      e.bAct = def.barrels.map(() => false);
    }
    for (let bi = 0; bi < def.barrels.length; bi++) {
      const b = def.barrels[bi];
      if (e.recoil[bi] > 0) e.recoil[bi] = Math.max(0, e.recoil[bi] - dt * 6.5);
      if (b.shape === 'visual') continue;
      const period = Math.max(0.04, reloadFactor * (b.reload || 1));
      const step = dt / period;
      const isAuto = b.auto || b.type === 'drone' || b.type === 'minion';
      const shooting = wantShoot || isAuto;
      const delay = b.delay || 0;

      if (e.cd[bi] > 0) {
        e.cd[bi] -= step;
        if (e.cd[bi] <= 0) {
          const over = Math.min(0.95, -e.cd[bi]);
          e.cd[bi] = 0;
          if (shooting) {
            if (e.bAct[bi] || delay <= 0) {
              tirerCanon(w, e, bi, b);
              e.cd[bi] = Math.max(0.05, 1 - over);
              e.bAct[bi] = true;
              e.del[bi] = 0;
            } else {
              e.del[bi] += over;
              if (e.del[bi] >= delay) {
                const overD = Math.min(0.95, e.del[bi] - delay);
                tirerCanon(w, e, bi, b);
                e.cd[bi] = Math.max(0.05, 1 - overD);
                e.bAct[bi] = true;
                e.del[bi] = 0;
              }
            }
          } else {
            e.bAct[bi] = false;
            e.del[bi] = 0;
          }
        }
      } else if (shooting) {
        if (delay <= 0 || e.bAct[bi]) {
          tirerCanon(w, e, bi, b);
          e.cd[bi] = 1;
          e.bAct[bi] = true;
          e.del[bi] = 0;
        } else {
          e.del[bi] += step;
          if (e.del[bi] >= delay) {
            const overD = Math.min(0.95, e.del[bi] - delay);
            tirerCanon(w, e, bi, b);
            e.cd[bi] = Math.max(0.05, 1 - overD);
            e.bAct[bi] = true;
            e.del[bi] = 0;
          }
        }
      } else {
        e.bAct[bi] = false;
        e.del[bi] = 0;
      }
    }

    if (def.turrets && def.turrets.length) {
      for (let ti = 0; ti < def.turrets.length; ti++) {
        const td = def.turrets[ti], ts = e.turrets[ti];
        if (ts.recoil > 0) ts.recoil = Math.max(0, ts.recoil - dt * 7);
        ts.cd -= dt;
        const mountA = e.a + (td.a || 0);
        const bx = e.x + Math.cos(mountA) * (td.dist * e.r);
        const by = e.y + Math.sin(mountA) * (td.dist * e.r);
        let aimA = null, fireT = false;
        if (td.controlled && wantShoot && e.in.hasM) {
          aimA = Math.atan2(e.in.my - by, e.in.mx - bx);
          fireT = true;
        } else {
          let best = null, bd = td.range * td.range;
          for (const o of w.tanks) {
            if (o === e || !o.vivant || sontAllies(e, o) || o.alpha < 0.25) continue;
            if (botEpargne(e, o)) continue;
            const d2 = hypot2(o.x - bx, o.y - by);
            if (d2 < bd) { bd = d2; best = o; }
          }
          if (!best) {
            const near = G(w).s.query(bx, by, td.range, G(w).q);
            for (let k = 0; k < near.length; k++) {
              const s = near[k];
              if (s.dead) continue;
              const d2 = hypot2(s.x - bx, s.y - by);
              if (d2 < bd) { bd = d2; best = s; }
            }
          }
          if (best) { aimA = Math.atan2(best.y - by, best.x - bx); fireT = true; }
        }
        if (aimA != null) ts.a = lerpA(ts.a, aimA, Math.min(1, dt * 12));
        else ts.a = normA(ts.a + dt * 1.1);
        if (fireT && ts.cd <= 0) {
          tirerTourelle(w, e, ti, td, ts);
          ts.cd = Math.max(0.09, reloadFactor * (td.reload || 0.9));
        }
      }
    }
  }

  // 2. Déplacement des projectiles (jamais de splice pendant la boucle -> marquage dead)
  const newBullets = [];
  for (let i = 0; i < w.bullets.length; i++) {
    const b = w.bullets[i];
    if (b.dead) continue;
    b.life -= dt;
    if (b.life <= 0 || b.hp <= 0) { b.dead = true; continue; }

    if (b.kind === 'trap') {
      const f = Math.exp(-6.2 * dt);
      b.vx *= f; b.vy *= f;
    } else if (b.kind === 'skimmer') {
      b.spin += dt * 7.5;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.14;
        const sSpd = (b.baseSpd || 580) * 0.9;
        const sPen = (b.basePen || 8) * 0.4;
        const sDmg = (b.baseDmg || 7) * 0.6;
        for (const sgn of [-1, 1]) {
          const sa = b.spin + (sgn < 0 ? 0 : Math.PI);
          newBullets.push({
            id: w.seq++, ownerId: b.ownerId, team: b.team, closer: b.closer, kind: 'bullet',
            x: b.x + Math.cos(sa) * b.r, y: b.y + Math.sin(sa) * b.r,
            vx: Math.cos(sa) * sSpd, vy: Math.sin(sa) * sSpd,
            a: sa, r: Math.max(5, b.r * 0.42), hp: sPen, maxHp: sPen, dmg: sDmg, life: 0.75, maxLife: 0.75, dead: false,
          });
        }
      }
    } else if (b.kind === 'rocketeer') {
      const fr = Math.exp(-1.8 * dt);
      b.vx = b.vx * fr + Math.cos(b.a) * 1150 * dt;
      b.vy = b.vy * fr + Math.sin(b.a) * 1150 * dt;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.08;
        const rSpd = (b.baseSpd || 580) * 1.5;
        const rPen = (b.basePen || 8) * 0.3;
        const rDmg = (b.baseDmg || 7) * 0.6;
        const ba = b.a + Math.PI + (alea(w) - 0.5) * 0.28;
        newBullets.push({
          id: w.seq++, ownerId: b.ownerId, team: b.team, closer: b.closer, kind: 'bullet',
          x: b.x + Math.cos(ba) * b.r, y: b.y + Math.sin(ba) * b.r,
          vx: Math.cos(ba) * rSpd, vy: Math.sin(ba) * rSpd,
          a: ba, r: Math.max(5, b.r * 0.38), hp: rPen, maxHp: rPen, dmg: rDmg, life: 0.65, maxLife: 0.65, dead: false,
        });
      }
    } else if (b.kind === 'glider') {
      const fg = Math.exp(-1.5 * dt);
      b.vx = b.vx * fg + Math.cos(b.a) * 850 * dt;
      b.vy = b.vy * fg + Math.sin(b.a) * 850 * dt;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.12;
        const gSpd = (b.baseSpd || 580) * 0.5;
        const gPen = (b.basePen || 8) * 0.6;
        const gDmg = (b.baseDmg || 7) * 0.6;
        for (const off of [2.45, -2.45]) {
          const ba = b.a + off;
          newBullets.push({
            id: w.seq++, ownerId: b.ownerId, team: b.team, closer: b.closer, kind: 'bullet',
            x: b.x + Math.cos(ba) * b.r, y: b.y + Math.sin(ba) * b.r,
            vx: Math.cos(ba) * gSpd, vy: Math.sin(ba) * gSpd,
            a: ba, r: Math.max(5, b.r * 0.36), hp: gPen, maxHp: gPen, dmg: gDmg, life: 0.72, maxLife: 0.72, dead: false,
          });
        }
      }
    }

    if (b.acc) { // balle ordinaire : frottement 10 %/tick et accélération vers sa vitesse finale
      const f = Math.exp(-2.634 * dt), cA = Math.cos(b.a), sA = Math.sin(b.a);
      b.vx = b.vx * f + cA * b.acc * (1 - f);
      b.vy = b.vy * f + sA * b.acc * (1 - f);
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < 0 || b.x > w.W || b.y < 0 || b.y > w.H) { b.dead = true; continue; }
    if (w.murs.length && resoudreMurCercle(w, b, b.kind === 'trap' ? 0.45 : 0)) {
      if (b.kind !== 'trap') { b.dead = true; continue; }
    }

    if (w.mode === 'breakout' && w.breakout && b.team >= 0) {
      const c = Math.floor(b.x / w.breakout.tw), r = Math.floor(b.y / w.breakout.th);
      if (c >= 0 && c < w.breakout.n && r >= 0 && r < w.breakout.n) {
        const tl = w.breakout.tiles[r * w.breakout.n + c];
        if (tl.team !== b.team) {
          tl.hp -= b.dmg * 0.6;
          tl.attTeam = b.team;
          b.hp -= 12;
          if (tl.hp <= 0) {
            tl.team = b.team; tl.hp = tl.maxHp;
            const own = w.tanks.find((t) => t.id === b.ownerId);
            if (own) gagnerXp(w, own, 120 / w.xpMult);
            verifierVictoireMode(w);
          }
          if (b.hp <= 0) b.dead = true;
        }
      }
    }
  }
  for (let i = 0; i < newBullets.length; i++) w.bullets.push(newBullets[i]);

  // 3. Drones
  for (let i = 0; i < w.drones.length; i++) {
    const d = w.drones[i];
    if (d.dead) continue;
    d.life -= dt;
    if (d.life <= 0 || d.hp <= 0) { d.dead = true; continue; }
    const own = w.tanks.find((t) => t.id === d.ownerId && t.vivant);
    if (!own) { d.dead = true; continue; }

    let gx = own.x, gy = own.y;
    const controlled = !d.auto && (own.in.fire || own.in.repel || own.in.autoFire);
    if (controlled) {
      const tx = own.in.hasM ? own.in.mx : own.x + Math.cos(own.a) * 340;
      const ty = own.in.hasM ? own.in.my : own.y + Math.sin(own.a) * 340;
      if (own.in.repel) {
        const dx = d.x - tx, dy = d.y - ty, dist = Math.hypot(dx, dy) || 1;
        gx = d.x + (dx / dist) * 260; gy = d.y + (dy / dist) * 260;
      } else { gx = tx; gy = ty; }
    } else {
      let cible = null, bd = 520 * 520;
      for (const o of w.tanks) {
        if (o === own || !o.vivant || sontAllies(own, o) || o.alpha < 0.25) continue;
        if (botEpargne(own, o)) continue;
        const dd = hypot2(o.x - d.x, o.y - d.y);
        if (dd < bd) { bd = dd; cible = o; }
      }
      if (!cible) {
        const range = (d.auto || d.kind === 'swarm') ? 480 : 340;
        const near = G(w).s.query(d.x, d.y, range, G(w).q);
        for (let k = 0; k < near.length; k++) {
          const s = near[k];
          if (s.dead) continue;
          const dd = hypot2(s.x - d.x, s.y - d.y);
          if (dd < bd) { bd = dd; cible = s; }
        }
      }
      if (cible) { gx = cible.x; gy = cible.y; }
      else {
        const orbA = w.t * 1.4 + d.id * 0.9;
        gx = own.x + Math.cos(orbA) * (own.r + 72);
        gy = own.y + Math.sin(orbA) * (own.r + 72);
      }
    }

    const dx = gx - d.x, dy = gy - d.y, dist = Math.hypot(dx, dy) || 1;
    if (d.kind === 'minion') {
      d.a = Math.atan2(dy, dx);
      const pull = dist > 110 ? 1 : dist < 70 ? -0.4 : 0.2;
      d.vx += (dx / dist) * d.spd * 4.0 * pull * dt;
      d.vy += (dy / dist) * d.spd * 4.0 * pull * dt;
      d.fireCd -= dt;
      if (d.fireCd <= 0 && (controlled || dist < 440)) {
        d.fireCd = Math.max(0.18, 0.60 * Math.pow(0.914, own.stats[6]));
        const mSpd = (580 + own.stats[3] * 75) * 0.8;
        const mPen = (8 + own.stats[4] * 6) * 0.4;
        const mDmg = (7 + own.stats[5] * 3) * 0.4;
        w.bullets.push({
          id: w.seq++, ownerId: own.id, team: own.team, closer: own.closer, kind: 'bullet',
          x: d.x + Math.cos(d.a) * (d.r * 1.4), y: d.y + Math.sin(d.a) * (d.r * 1.4),
          vx: Math.cos(d.a) * mSpd, vy: Math.sin(d.a) * mSpd,
          a: d.a, r: 7, hp: mPen, maxHp: mPen, dmg: mDmg, life: 1.5, maxLife: 1.5, dead: false,
        });
      }
    } else {
      d.vx += (dx / dist) * d.spd * 4.0 * dt;
      d.vy += (dy / dist) * d.spd * 4.0 * dt;
      d.a = Math.atan2(d.vy, d.vx);
    }

    const fd = Math.exp(-4.0 * dt);
    d.vx *= fd; d.vy *= fd;
    d.x = clamp(d.x + d.vx * dt, d.r, w.W - d.r);
    d.y = clamp(d.y + d.vy * dt, d.r, w.H - d.r);
    if (w.murs.length && resoudreMurCercle(w, d, 0.2)) d.hp -= REGLAGES.murDrone * dt; // les drones s'abîment contre les murs
  }

  // Répulsion douce entre drones d'un même char
  for (let i = 0; i < w.drones.length; i++) {
    const a = w.drones[i];
    if (a.dead) continue;
    for (let j = i + 1; j < w.drones.length; j++) {
      const b = w.drones[j];
      if (b.dead || a.ownerId !== b.ownerId) continue;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < rr * rr) {
        const d = Math.sqrt(d2), push = (rr - d) * 14 * dt;
        const nx = dx / d, ny = dy / d;
        a.vx -= nx * push * 20; a.vy -= ny * push * 20;
        b.vx += nx * push * 20; b.vy += ny * push * 20;
      }
    }
  }

  // 4. Base Drones
  for (const bd of w.baseDrones) {
    let cible = null, bestD = 640 * 640;
    for (const o of w.tanks) {
      if (!o.vivant || o.team === bd.team || o.closer) continue;
      const cx = clamp(o.x, bd.base.x, bd.base.x + bd.base.w);
      const cy = clamp(o.y, bd.base.y, bd.base.y + bd.base.h);
      const d2 = hypot2(o.x - cx, o.y - cy);
      if (d2 < 420 * 420 && d2 < bestD) { bestD = d2; cible = o; }
    }
    const gx = cible ? cible.x : bd.base.x + bd.base.w / 2 + Math.cos(w.t * 1.6 + bd.id) * 120;
    const gy = cible ? cible.y : bd.base.y + bd.base.h / 2 + Math.sin(w.t * 1.6 + bd.id) * 120;
    const dx = gx - bd.x, dy = gy - bd.y, dist = Math.hypot(dx, dy) || 1;
    bd.vx += (dx / dist) * 1800 * dt; bd.vy += (dy / dist) * 1800 * dt;
    const fd = Math.exp(-3.5 * dt);
    bd.vx *= fd; bd.vy *= fd;
    bd.x += bd.vx * dt; bd.y += bd.vy * dt;
    bd.a = Math.atan2(bd.vy, bd.vx);
    if (cible && hypot2(cible.x - bd.x, cible.y - bd.y) < (cible.r + bd.r) ** 2) {
      infligerDegatsChar(w, cible, 180 * dt, null);
    }
  }

  // 5. Formes
  for (let i = 0; i < w.shapes.length; i++) {
    const s = w.shapes[i];
    if (s.dead) continue;
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 8);
    if (s.crasher) {
      let cible = null, bd = 520 * 520;
      for (const o of w.tanks) {
        if (!o.vivant || o.closer || o.alpha < 0.25) continue;
        const d2 = hypot2(o.x - s.x, o.y - s.y);
        if (d2 < bd) { bd = d2; cible = o; }
      }
      const defS = SHAPE_DEFS[s.kind];
      if (cible) {
        const dx = cible.x - s.x, dy = cible.y - s.y, d = Math.hypot(dx, dy) || 1;
        s.vx += (dx / d) * defS.spd * 4 * dt; s.vy += (dy / d) * defS.spd * 4 * dt;
        s.a = Math.atan2(dy, dx);
      } else {
        const dx = w.nest.x - s.x, dy = w.nest.y - s.y, d = Math.hypot(dx, dy) || 1;
        if (d > w.nest.r) { s.vx += (dx / d) * 120 * dt; s.vy += (dy / d) * 120 * dt; }
        s.a += s.va * dt;
      }
      const fd = Math.exp(-3.5 * dt);
      s.vx *= fd; s.vy *= fd;
    } else {
      s.a += s.va * dt;
      const fd = Math.exp(-2.634 * dt); // frottement de 10 %/tick, comme tout dans Diep.io
      s.vx *= fd; s.vy *= fd;
    }
    s.x = clamp(s.x + s.vx * dt, s.r, w.W - s.r);
    s.y = clamp(s.y + s.vy * dt, s.r, w.H - s.r);
    if (w.murs.length) resoudreMurCercle(w, s, 0.4);
  }

  // 6. Collisions physiques & dégâts à cadence officielle Diep.io (25 Hz = 0.04 s par tick de contact !)
  w.hitAcc += dt;
  const doDamageTick = w.hitAcc >= REGLAGES.hitTick;
  if (doDamageTick) w.hitAcc -= REGLAGES.hitTick;

  // Grilles spatiales à jour pour les collisions rapides
  G(w).s.clear();
  for (let i = 0; i < w.shapes.length; i++) if (!w.shapes[i].dead) G(w).s.add(w.shapes[i]);
  G(w).b.clear();
  for (let i = 0; i < w.bullets.length; i++) if (!w.bullets[i].dead) G(w).b.add(w.bullets[i]);

  // 6a. Balles vs Formes
  if (doDamageTick) {
    for (let i = 0; i < w.bullets.length; i++) {
      const b = w.bullets[i];
      if (b.dead) continue;
      const near = G(w).s.query(b.x, b.y, b.r + 92, G(w).q);
      for (let j = 0; j < near.length; j++) {
        const s = near[j];
        if (s.dead) continue;
        const rr = b.r + s.r;
        if (hypot2(b.x - s.x, b.y - s.y) < rr * rr) {
          const dToS = degatsPartiels(b.dmg, b.hp, s.dmg);
          const dToB = degatsPartiels(s.dmg, s.hp, b.dmg);
          s.hp -= dToS; s.hitFlash = 1;
          b.hp -= dToB;
          { // recul diepindepth §4 : absorbtion(forme) × push(balle) = (7/3 + stat) × dégâts du canon = b.dmg / 3, en du/tick
            const dn = Math.hypot(s.x - b.x, s.y - b.y) || 1;
            const kb = ((SHAPE_DEFS[s.kind].absorb != null ? SHAPE_DEFS[s.kind].absorb : 1)) * (b.dmg / 3) * 25 * DU;
            s.vx += ((s.x - b.x) / dn) * kb; s.vy += ((s.y - b.y) / dn) * kb;
          }
          if (s.hp <= 0) {
            s.dead = true;
            pushFx(w, s.x, s.y, SHAPE_DEFS[s.kind].color, s.r);
            const own = w.tanks.find((t) => t.id === b.ownerId);
            if (own) {
              gagnerXp(w, own, s.xp);
              own.formes = (own.formes || 0) + 1; // formes détruites (titres de fin)
              if (!own.bot) pushSfx(w, s.green ? 'lvl' : 'pop', s.x, s.y, s.r);
            }
          }
          if (b.hp <= 0) { b.dead = true; break; }
        }
      }
    }

    // 6b. Balles vs Chars (formule exacte Diep.io : dégâts partiels selon b.hp vs bodyDmg !)
    for (let i = 0; i < w.bullets.length; i++) {
      const b = w.bullets[i];
      if (b.dead) continue;
      for (let j = 0; j < w.tanks.length; j++) {
        const e = w.tanks[j];
        if (!e.vivant || e.id === b.ownerId) continue;
        if (b.closer && e.closer) continue;
        if (b.team >= 0 && e.team >= 0 && b.team === e.team) continue;
        const rr = b.r + e.r;
        if (hypot2(b.x - e.x, b.y - e.y) < rr * rr) {
          const eBody = bodyDmgDe(e);
          const dToTank = degatsPartiels(b.dmg, b.hp, eBody);
          const dToBullet = degatsPartiels(eBody, e.hp, b.dmg);
          b.hp -= dToBullet;
          if (!TANKS[e.tank].immobile) {
            const kb = (TANKS[e.tank].kbResist != null ? TANKS[e.tank].kbResist : 1) * 0.14;
            e.vx += b.vx * kb; e.vy += b.vy * kb;
          }
          infligerDegatsChar(w, e, dToTank, b.ownerId);
          if (b.hp <= 0) { b.dead = true; break; }
        }
      }
    }

    // 6c. Balles vs Balles ennemies (SANS bug d'index splice ! Grille spatiale + flag dead + 0.25x dmg officiel)
    for (let i = 0; i < w.bullets.length; i++) {
      const a = w.bullets[i];
      if (a.dead) continue;
      const near = G(w).b.query(a.x, a.y, a.r + 36, G(w).q);
      for (let k = 0; k < near.length; k++) {
        const b = near[k];
        if (b.dead || b.id <= a.id || a.ownerId === b.ownerId) continue;
        if (a.team >= 0 && b.team >= 0 && a.team === b.team) continue;
        const rr = a.r + b.r;
        if (hypot2(a.x - b.x, a.y - b.y) < rr * rr) {
          const da = a.dmg * 0.25, db = b.dmg * 0.25;
          const hitA = degatsPartiels(db, b.hp, da);
          const hitB = degatsPartiels(da, a.hp, db);
          a.hp -= hitA; b.hp -= hitB;
          if (b.hp <= 0) b.dead = true;
          if (a.hp <= 0) { a.dead = true; break; }
        }
      }
    }

    // 6d. Drones vs Formes, Chars et Balles
    for (let i = 0; i < w.drones.length; i++) {
      const d = w.drones[i];
      if (d.dead) continue;
      const own = w.tanks.find((t) => t.id === d.ownerId);
      const nearS = G(w).s.query(d.x, d.y, d.r + 92, G(w).q);
      for (let j = 0; j < nearS.length; j++) {
        const s = nearS[j];
        if (s.dead) continue;
        const rr = d.r + s.r;
        if (hypot2(d.x - s.x, d.y - s.y) < rr * rr) {
          s.hp -= degatsPartiels(d.dmg, d.hp, s.dmg); s.hitFlash = 1;
          d.hp -= degatsPartiels(s.dmg, s.hp, d.dmg);
          if (s.hp <= 0) {
            s.dead = true;
            if (own) {
              if (TANKS[own.tank].necro && s.kind === 'square' && compterDronesDe(w, own.id) < capDronesDe(own)) {
                convertirCarreNecro(w, own, s);
              }
              gagnerXp(w, own, s.xp);
              own.formes = (own.formes || 0) + 1; // formes détruites (titres de fin)
            }
          }
          if (d.hp <= 0) { d.dead = true; break; }
        }
      }
      if (d.dead) continue;
      for (let j = 0; j < w.tanks.length; j++) {
        const e = w.tanks[j];
        if (!e.vivant || e.id === d.ownerId) continue;
        if (d.team >= 0 && e.team >= 0 && d.team === e.team) continue;
        const rr = d.r + e.r;
        if (hypot2(d.x - e.x, d.y - e.y) < rr * rr) {
          const eBody = bodyDmgDe(e);
          const dToTank = degatsPartiels(d.dmg, d.hp, eBody);
          const dToDrone = degatsPartiels(eBody, e.hp, d.dmg);
          d.hp -= dToDrone;
          infligerDegatsChar(w, e, dToTank, d.ownerId);
          if (d.hp <= 0) { d.dead = true; break; }
        }
      }
      if (d.dead) continue;
      const nearB = G(w).b.query(d.x, d.y, d.r + 36, G(w).q);
      for (let j = 0; j < nearB.length; j++) {
        const b = nearB[j];
        if (b.dead || b.ownerId === d.ownerId || (b.team >= 0 && d.team >= 0 && b.team === d.team)) continue;
        const rr = d.r + b.r;
        if (hypot2(d.x - b.x, d.y - b.y) < rr * rr) {
          const dToB = d.kind === 'sunchip' ? d.dmg * 0.25 : d.dmg;
          d.hp -= degatsPartiels(b.dmg, b.hp, dToB);
          b.hp -= degatsPartiels(dToB, d.hp, b.dmg);
          if (b.hp <= 0) b.dead = true;
          if (d.hp <= 0) { d.dead = true; break; }
        }
      }
    }
  }

  // 6e. Chars vs Formes (dégâts immédiats au contact / hitTick avant rebond + séparation douce)
  for (let i = 0; i < w.tanks.length; i++) {
    const e = w.tanks[i];
    if (!e.vivant) continue;
    const isNecro = !!TANKS[e.tank].necro;
    const near = G(w).s.query(e.x, e.y, e.r + 96, G(w).q);
    for (let j = 0; j < near.length; j++) {
      const s = near[j];
      if (s.dead) continue;
      const rr = e.r + s.r;
      const dx = e.x - s.x, dy = e.y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr) {
        if (isNecro && s.kind === 'square' && compterDronesDe(w, e.id) < capDronesDe(e)) {
          convertirCarreNecro(w, e, s);
          s.dead = true;
          gagnerXp(w, e, s.xp);
          e.formes = (e.formes || 0) + 1; // formes détruites (titres de fin)
          continue;
        }
        const d = Math.sqrt(d2) || 1;
        const nx = dx / d, ny = dy / d;
        const canHit = (w.t - ((s._hitT != null ? s._hitT : -1))) >= (REGLAGES.hitTick - 1e-4);
        if (canHit) {
          s._hitT = w.t;
          const eBody = bodyDmgDe(e);
          const dToS = degatsPartiels(eBody, e.hp, s.dmg);
          const dToE = degatsPartiels(s.dmg, s.hp, eBody);
          s.hp -= dToS; s.hitFlash = 1;
          infligerDegatsChar(w, e, dToE, null);
          if (s.hp <= 0) {
            s.dead = true;
            pushFx(w, s.x, s.y, SHAPE_DEFS[s.kind].color, s.r);
            gagnerXp(w, e, s.xp);
            e.formes = (e.formes || 0) + 1; // formes détruites (titres de fin)
            if (!e.bot) pushSfx(w, 'pop', s.x, s.y, s.r);
            continue;
          }
          // Rebonds à l'échelle des vitesses (×DU, comme le déplacement des chars)
          const ab = (SHAPE_DEFS[s.kind].absorb != null ? SHAPE_DEFS[s.kind].absorb : 1);
          s.vx -= nx * 110 * DU * ab; s.vy -= ny * 110 * DU * ab;
          if (!TANKS[e.tank].immobile) { e.vx += nx * 50 * DU; e.vy += ny * 50 * DU; }
        }
        const sep = (rr - d) * 0.12;
        if (!TANKS[e.tank].immobile) { e.x += nx * sep; e.y += ny * sep; }
        s.x -= nx * sep; s.y -= ny * sep;
      }
    }
  }

  // 6f. Chars vs Chars (séparation douce + dégâts 25 Hz avec ×1.5 officiel puis rebond)
  for (let i = 0; i < w.tanks.length; i++) {
    const a = w.tanks[i];
    if (!a.vivant) continue;
    for (let j = i + 1; j < w.tanks.length; j++) {
      const b = w.tanks[j];
      if (!b.vivant) continue;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2) || 1;
        const nx = dx / d, ny = dy / d;
        if (!sontAllies(a, b) && doDamageTick) {
          const mult = (a.mothership && b.mothership) ? 5.5 : 1.5;
          const dmgA = bodyDmgDe(a) * mult, dmgB = bodyDmgDe(b) * mult;
          const hitB = degatsPartiels(dmgA, a.hp, dmgB);
          const hitA = degatsPartiels(dmgB, b.hp, dmgA);
          infligerDegatsChar(w, b, hitB, a.id);
          infligerDegatsChar(w, a, hitA, b.id);
          const kbA = (TANKS[a.tank].kbResist != null ? TANKS[a.tank].kbResist : 1) * 180 * DU;
          const kbB = (TANKS[b.tank].kbResist != null ? TANKS[b.tank].kbResist : 1) * 180 * DU;
          if (!TANKS[a.tank].immobile) { a.vx -= nx * kbA; a.vy -= ny * kbA; }
          if (!TANKS[b.tank].immobile) { b.vx += nx * kbB; b.vy += ny * kbB; }
          const sepHit = (rr - d) * 0.45;
          if (!TANKS[a.tank].immobile) { a.x -= nx * sepHit; a.y -= ny * sepHit; }
          if (!TANKS[b.tank].immobile) { b.x += nx * sepHit; b.y += ny * sepHit; }
        } else {
          const sep = (rr - d) * 0.18;
          if (!TANKS[a.tank].immobile) { a.x -= nx * sep; a.y -= ny * sep; }
          if (!TANKS[b.tank].immobile) { b.x += nx * sep; b.y += ny * sep; }
        }
      }
    }
  }

  // Un Alpha détruit ne revient pas tout de suite (voir REAPPARITION) : on note la date avant que son corps soit retiré.
  for (let i = 0; i < w.shapes.length; i++) {
    if (w.shapes[i].dead && w.shapes[i].kind === 'alpha') w.alphaDispo = w.t + REAPPARITION.alphaDelai;
  }

  // Compactage propre des tableaux (zéro bug d'index !)
  compacter(w.bullets);
  compacter(w.drones);
  compacter(w.shapes);

  if (w.shapes.length < w.shapeCap || alphaAttendu(w)) peuplerFormes(w, w.shapeCap);
  return false;
}

function compacter(arr) {
  let k = 0;
  for (let i = 0; i < arr.length; i++) {
    if (!arr[i].dead) arr[k++] = arr[i];
  }
  arr.length = k;
}

function convertirCarreNecro(w, own, s) {
  const bSpd = (500 + own.stats[3] * 75) * 0.78 * DU; // même formule que les autres drones (tirerCanon) ; 0,78 = à nous (source : 0,719)
  const bPen = (8 + own.stats[4] * 6) * 2.0;
  const bDmg = (7 + own.stats[5] * 3) * 1.68;
  w.drones.push({
    id: w.seq++, ownerId: own.id, team: own.team, closer: false,
    kind: 'sunchip', auto: false,
    x: s.x, y: s.y, vx: 0, vy: 0, a: s.a,
    r: 15, hp: bPen, maxHp: bPen, dmg: bDmg, spd: bSpd, life: 999, dead: false,
  });
}

// ---------- Classements ----------
export function classement(w) {
  return w.tanks
    .filter((t) => !t.closer && !t.dominator)
    .slice()
    .sort((a, b) => (b.score - a.score) || (b.kills - a.kills) || (a.id - b.id));
}

/**
 * Premier du classement (même ordre que `classement(w)[0]`, mêmes égalités) en UN passage : sans copie ni tri. Le dessin le demande
 * à chaque image (flèche du leader, mini-carte) : avant, `classement` filtrait, copiait et triait tous les chars, plusieurs fois.
 */
export function premierDuClassement(w) {
  let meilleur;
  for (const t of w.tanks) {
    if (t.closer || t.dominator) continue;
    if (!meilleur || ((meilleur.score - t.score) || (meilleur.kills - t.kills) || (t.id - meilleur.id)) < 0) meilleur = t;
  }
  return meilleur;
}

export function classementFinal(w) {
  return w.tanks
    .filter((t) => !t.closer && !t.dominator)
    .slice()
    .sort((a, b) => {
      if (w.winTeam >= 0) {
        const aw = a.team === w.winTeam ? 1 : 0;
        const bw = b.team === w.winTeam ? 1 : 0;
        if (aw !== bw) return bw - aw;
      }
      if (w.gagnantId != null) {
        if (a.id === w.gagnantId) return -1;
        if (b.id === w.gagnantId) return 1;
      }
      return (b.record - a.record) || (b.kills - a.kills) || (a.id - b.id);
    });
}

/**
 * Résumé de fin avec titres (plan jeux .io, lot 2.4). Seuils PROVISOIRES (retouchables en jouant). Compteurs du char :
 * `kills`, `formes` (formes détruites), `vieLongue` (s ; la vie en cours compte pour qui est vivant), `morts`, 0 s'ils manquent.
 * Les Closers et les Dominators ne comptent pas. `ref` = identifiant du char.
 */
export const TITRES = { kills: 3, formes: 60, vie: 90, morts: 4 };
export function titresFin(w) {
  const vie = (t) => Math.max(t.vieLongue || 0, t.vivant ? w.t - t.spawnT : 0);
  const defs = [
    { id: 'sniper', titre: 'Le sniper', mini: TITRES.kills, val: (c) => c.t.kills || 0, depart: (c) => c.t.record || 0,
      texte: (v) => `${Math.round(v)} éliminations` },
    { id: 'fermier', titre: 'Le fermier', mini: TITRES.formes, val: (c) => c.t.formes || 0,
      texte: (v) => `${Math.round(v)} formes détruites` },
    { id: 'survivant', titre: 'Le survivant', mini: TITRES.vie, val: (c) => vie(c.t),
      texte: (v) => `${dureeTxt(v)} sans mourir` },
    { id: 'kamikaze', titre: 'Le kamikaze', mini: TITRES.morts, val: (c) => c.t.morts || 0,
      texte: (v) => `${Math.round(v)} fois éliminé` },
  ];
  return attribuerTitres(defs, w.tanks.filter((t) => !t.closer && !t.dominator).map((t) => ({ ref: t.id, t })));
}

// ---------- Sérialisation légère pour le réseau (filtrée autour du joueur si grande map) ----------
export function paquetMonde(w, focusTank = null) {
  const fx = focusTank ? focusTank.x : null;
  const fy = focusTank ? focusTank.y : null;
  const maxD2 = focusTank ? 2800 * 2800 : Infinity;
  const keep = (x, y) => fx == null || hypot2(x - fx, y - fy) <= maxD2;

  return {
    t: Math.round(w.t * 100) / 100,
    W: w.W, H: w.H,
    sp: Math.round(w.safePad),
    ph: w.phase,
    an: w.annonces.map((a) => [a.id, a.text, a.color]),
    tk: w.tanks.filter((e) => e.vivant).map((e) => [
      e.id, e.pid || '', e.nom, e.tank, e.team,
      Math.round(e.x), Math.round(e.y), Math.round(e.a * 100) / 100,
      Math.round(e.r), Math.round(e.hp), Math.round(e.maxHp),
      Math.round(e.alpha * 100) / 100, e.niv, Math.round(e.score),
      e.invinc > 0 ? 1 : 0, e.closer ? 2 : e.dominator ? 3 : e.mothership ? 4 : 0,
      Math.round(e.predOff.x), Math.round(e.predOff.y),
      e.turrets.length ? e.turrets.map((t) => Math.round(t.a * 100) / 100) : 0,
    ]),
    sh: w.shapes.filter((s) => keep(s.x, s.y)).map((s) => [s.id, s.kind, Math.round(s.x), Math.round(s.y), Math.round(s.a * 10) / 10, Math.round(s.hp), s.maxHp]),
    bu: w.bullets.filter((b) => keep(b.x, b.y)).map((b) => [b.id, b.ownerId, b.team, b.kind, Math.round(b.x), Math.round(b.y), Math.round(b.a * 10) / 10, Math.round(b.r), b.closer ? 2 : 0]),
    dr: w.drones.filter((d) => keep(d.x, d.y)).map((d) => [d.id, d.ownerId, d.team, d.kind, Math.round(d.x), Math.round(d.y), Math.round(d.a * 10) / 10, Math.round(d.r)]),
    bd: w.baseDrones.filter((d) => keep(d.x, d.y)).map((d) => [d.team, Math.round(d.x), Math.round(d.y), Math.round(d.a * 10) / 10]),
    bk: w.breakout ? w.breakout.tiles.map((tl) => tl.team) : 0,
  };
}

export function paquetCarte(w) {
  return {
    mode: w.mode, nbTeams: w.nbTeams, W: w.W, H: w.H,
    bases: w.bases, murs: w.murs, nest: w.nest,
    breakoutN: w.breakout ? w.breakout.n : 0,
  };
}

export function mondeDistant(carte) {
  const m = {
    mode: carte.mode, nbTeams: carte.nbTeams, W: carte.W, H: carte.H,
    bases: carte.bases || [], murs: carte.murs || [],
    nest: carte.nest || { x: carte.W / 2, y: carte.H / 2, r: 900 },
    breakout: carte.breakoutN ? genererBreakout(carte.W, carte.H, carte.nbTeams) : null,
    t: 0, safePad: 0, phase: 'play', annonces: [], fx: [],
    tanks: [], shapes: [], bullets: [], drones: [], baseDrones: [],
  };
  let prevMap = new Map();
  let lastRecv = 0;

  return {
    monde: m,
    recevoir(p, nowSec) {
      m.t = p.t; m.W = p.W; m.H = p.H; m.safePad = p.sp || 0; m.phase = p.ph || 'play';
      m.annonces = (p.an || []).map(([id, text, color]) => ({ id, text, color }));
      const dtRecv = lastRecv ? Math.max(0.03, Math.min(0.2, nowSec - lastRecv)) : 0.06;
      lastRecv = nowSec;
      const nextMap = new Map();
      m.tanks = (p.tk || []).map((t) => {
        const id = t[0], prev = prevMap.get(id);
        const obj = {
          id, pid: t[1] || null, nom: t[2], tank: t[3], team: t[4],
          x: t[5], y: t[6], a: t[7],
          px: prev ? prev.x : t[5], py: prev ? prev.y : t[6], pa: prev ? prev.a : t[7],
          r: t[8], hp: t[9], maxHp: t[10], alpha: t[11], niv: t[12], score: t[13],
          invinc: t[14] ? 1 : 0,
          closer: t[15] === 2, dominator: t[15] === 3, mothership: t[15] === 4,
          predOff: { x: t[16] || 0, y: t[17] || 0 },
          turrets: Array.isArray(t[18]) ? t[18].map((a) => ({ a, recoil: 0 })) : [],
          recoil: [], hitFlash: 0, vivant: true,
        };
        nextMap.set(id, { x: obj.x, y: obj.y, a: obj.a });
        return obj;
      });
      prevMap = nextMap;
      m._recvT = nowSec; m._recvDt = dtRecv;
      m.shapes = (p.sh || []).map((s) => {
        const def = SHAPE_DEFS[s[1]] || SHAPE_DEFS.square;
        return { id: s[0], kind: s[1], x: s[2], y: s[3], a: s[4], hp: s[5], maxHp: s[6], r: def.r, green: !!def.green, crasher: !!def.crasher, hitFlash: 0 };
      });
      m.bullets = (p.bu || []).map((b) => ({
        id: b[0], ownerId: b[1], team: b[2], kind: b[3], x: b[4], y: b[5], a: b[6], r: b[7],
        closer: b[8] === 2, spin: p.t * 7.5,
      }));
      m.drones = (p.dr || []).map((d) => ({
        id: d[0], ownerId: d[1], team: d[2], kind: d[3], x: d[4], y: d[5], a: d[6], r: d[7],
      }));
      m.baseDrones = (p.bd || []).map((d) => ({ team: d[0], x: d[1], y: d[2], a: d[3], r: 14 }));
      if (p.bk && m.breakout) {
        for (let i = 0; i < m.breakout.tiles.length && i < p.bk.length; i++) m.breakout.tiles[i].team = p.bk[i];
      }
    },
  };
}
