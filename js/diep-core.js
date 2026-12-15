// Diep.io : moteur sans DOM à pas fixe 60 Hz (règles validées : docs/diep/SPEC.md).
// Gère : 10 modes de jeu (FFA, 2 Teams, 4 Teams, Domination, Tag, Maze, Survival, Sandbox, Mothership, Breakout),
// 49 classes de l'arbre + 5 classes spéciales Sandbox + 5 Boss IA, Pentagon Nest + Alpha Pentagons + Crashers,
// Polygones verts, Arena Closers, bots IA au comportement humain (peur « non », spin-to-team, protection mutuelle,
// traîtres, trolls, clémence), et snapshots réseau légers (paquetMonde / mondeDistant).

import {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, BOSS_IDS, STATS_INFO,
  XP_NIVEAU, NIV_MAX, XP_MAX, pointsPourNiveau, niveauPourXp, maxStatDe, evolutionsPour, cheminVers,
} from './diep-tanks.js';

export {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, BOSS_IDS, STATS_INFO,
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
  { id: 'ffa', nom: 'FFA', teams: 0, open: true, desc: 'Chacun pour soi : grimpe au sommet du classement.' },
  { id: '2teams', nom: '2 Teams', teams: 2, open: true, desc: 'Bleus contre Rouges, avec bases protégées.' },
  { id: '4teams', nom: '4 Teams', teams: 4, open: true, desc: 'Quatre équipes aux quatre coins de l\'arène.' },
  { id: 'domination', nom: 'Domination', teams: 2, open: false, desc: 'Capture les 4 Dominators pour gagner (H pour en piloter un).' },
  { id: 'tag', nom: 'Tag', teams: 4, open: false, desc: 'Éliminé ? Tu rejoins l\'équipe de ton tueur !' },
  { id: 'maze', nom: 'Maze', teams: 0, open: true, desc: 'FFA dans un labyrinthe de murs.' },
  { id: 'survival', nom: 'Survival', teams: 0, open: false, desc: 'Battle Royale : arène qui rétrécit, pas de réapparition.' },
  { id: 'sandbox', nom: 'Sandbox', teams: 0, open: true, desc: 'Bac à sable libre : niveau K, toutes classes \\, God mode ;, Boss.' },
  { id: 'mothership', nom: 'Mothership', teams: 2, open: false, desc: 'Protège ton vaisseau-mère à 16 canons et détruis celui d\'en face.' },
  { id: 'breakout', nom: 'Breakout', teams: 4, open: false, desc: 'Conquiers les cases de territoire en tirant dessus jusqu\'à tout dominer.' },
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
  baseR: 22,
  respawnSec: 3.0,
  spawnInvincSec: 15.0,
  closingSec: 4.5,
  bossInterval: 95,
};

const BOT_NOMS = [
  'Sinbadx', 'Corrupt X', 'Shyguymask', 'Baller', 'Spin2Team', 'OverlordPro', 'Pet',
  'ArenaKing', 'PentaFan', 'MG_Master', 'Sniper99', 'Rammer', 'TrapLord', 'FactoryOp',
  'NoMercy', 'Friendly?', 'ChillTank', 'Ghost', 'SpikeX', 'Glider', 'MiniBoss', 'Alpha',
];

// Formes géométriques (polygones) de Diep.io.
export const SHAPE_DEFS = {
  square: { sides: 4, r: 17, hp: 10, dmg: 8, xp: 10, color: '#ffe869' },
  triangle: { sides: 3, r: 20, hp: 30, dmg: 8, xp: 25, color: '#fc7677' },
  pentagon: { sides: 5, r: 30, hp: 100, dmg: 12, xp: 130, color: '#768dfc' },
  alpha: { sides: 5, r: 74, hp: 3000, dmg: 20, xp: 3000, color: '#768dfc' },
  crasher_s: { sides: 3, r: 12, hp: 10, dmg: 8, xp: 15, color: '#f177dd', crasher: true, spd: 215 },
  crasher_l: { sides: 3, r: 19, hp: 30, dmg: 10, xp: 25, color: '#f177dd', crasher: true, spd: 170 },
  gsquare: { sides: 4, r: 18, hp: 100, dmg: 8, xp: 1000, color: '#76ff7a', green: true },
  gtriangle: { sides: 3, r: 21, hp: 300, dmg: 8, xp: 2500, color: '#76ff7a', green: true },
  gpentagon: { sides: 5, r: 32, hp: 1000, dmg: 12, xp: 13000, color: '#76ff7a', green: true },
};

// Profils de builds réalistes pour les bots (classe finale + ordre de stats 0..7).
const BOT_BUILDS = [
  { fin: 'overlord', stats: [5, 4, 3, 7, 6, 1, 2, 0] },
  { fin: 'penta_shot', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'spread_shot', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'triplet', stats: [6, 5, 4, 3, 7, 1, 0, 2] },
  { fin: 'booster', stats: [7, 2, 1, 0, 6, 3, 4, 5] }, // rammer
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

// ---------- Helpers stats & rayon ----------
export function rayonChar(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return REGLAGES.baseR * (1 + (e.niv - 1) * 0.01) * (def.radiusScale || 1);
}

export function hpMaxDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return (50 + (e.niv - 1) * 2 + e.stats[1] * 20) * (def.hpMult || 1);
}

export function bodyDmgDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return (20 + e.stats[2] * 4.5) * (def.bodyDmgMult || 1);
}

export function vitesseDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  if (def.immobile) return 0;
  return (245 + e.stats[7] * 24) * (1 - (e.niv - 1) * 0.0042) * (def.speedMult || 1);
}

export function champVueDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  return (def.fov || 1) * (1 + (e.niv - 1) * 0.006);
}

export function scoreTxt(n) {
  const v = Math.max(0, Math.round(n || 0));
  if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return v.toLocaleString('fr-FR');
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
    boss: !!o.boss,
    closer: !!o.closer,
    dominator: !!o.dominator,
    mothership: !!o.mothership,
    team: o.team != null ? o.team : -1, // -1 = FFA, 0..3 = équipes, -2 = neutre, -3 = boss, -4 = closer
    tank,
    xp,
    score: o.score != null ? o.score : xp,
    record: o.record || xp,
    niv,
    stats: [0, 0, 0, 0, 0, 0, 0, 0],
    queue: [],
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
    lastHitT: -99,
    lastAttacker: null,
    recoil: [],
    cd: [],
    turrets: [],
    domPilot: null, // pid ou id du joueur qui pilote ce Dominator
    pilotingDom: null, // id du Dominator que ce char pilote
    // Entrées joueur / IA
    in: { ix: 0, iy: 0, a: 0, fire: false, repel: false, autoFire: false, autoSpin: false, mx: 0, my: 0, hasM: false },
    predOff: { x: 0, y: 0 },
    // Détection des gestes du canon (pour réactions humaines des bots)
    gHist: [],
    geste: null, // null | 'non' | 'spin'
    gesteT: 0,
    spinAccum: 0,
    ia: null,
  };
  syncTankStruct(e, true);
  if (o.bot && !o.boss && !o.closer && !o.dominator) initBotIA(w, e);
  return e;
}

function syncTankStruct(e, resetHp = false) {
  const def = TANKS[e.tank] || TANKS.tank;
  e.cd = def.barrels.map((b) => (b.delay || 0) * (b.reload || 1) * 0.5);
  e.recoil = def.barrels.map(() => 0);
  e.turrets = (def.turrets || []).map((t) => ({ a: e.a + t.a, cd: 0.2, recoil: 0 }));
  // Clamp stats aux plafonds de la nouvelle classe (ex. Smasher 0..10, pas de balles).
  const oldMax = e.maxHp || 50;
  e.maxHp = hpMaxDe(e);
  if (resetHp) e.hp = e.maxHp;
  else e.hp = clamp(e.hp * (e.maxHp / Math.max(1, oldMax)), 1, e.maxHp);
  e.r = rayonChar(e);
}

function initBotIA(w, e) {
  const r = w.rng();
  const perso = r < 0.28 ? 'amical' : r < 0.50 ? 'prudent' : r < 0.74 ? 'agressif' : r < 0.87 ? 'traitre' : 'troll';
  const build = BOT_BUILDS[Math.floor(w.rng() * BOT_BUILDS.length)];
  e.ia = {
    perso,
    chemin: cheminVers(build.fin),
    statsOrd: build.stats,
    allies: new Map(), // id -> { t, hits }
    treve: new Map(),  // id -> expireT
    social: null,      // { mode, cible, fin, baseA, dir }
    socialCd: 0,
    wanderA: w.rng() * TAU,
    wanderT: 1 + w.rng() * 2,
    cibleId: null,
    strafe: w.rng() < 0.5 ? 1 : -1,
    strafeT: 1.5 + w.rng() * 2,
  };
}

// ---------- Génération d'arène selon les 10 modes ----------
function tailleArene(mode, nbTotal) {
  if (mode === 'sandbox') {
    const s = Math.round(1350 + Math.sqrt(Math.max(1, nbTotal)) * 260);
    return { W: s, H: s };
  }
  if (mode === 'survival') return { W: 3000, H: 3000 };
  if (mode === 'maze') return { W: 3400, H: 3400 };
  if (mode === 'breakout') return { W: 3360, H: 3360 };
  if (mode === 'domination') return { W: 3600, H: 3600 };
  if (mode === '2teams' || mode === 'mothership') return { W: 4000, H: 2800 };
  if (mode === '4teams') return { W: 3800, H: 3800 };
  return { W: 3600, H: 3600 }; // ffa, tag
}

function genererBases(mode, W, H, nbTeams) {
  if (mode === '2teams' || mode === 'mothership') {
    const bw = 340;
    return [
      { team: 0, x: 0, y: 0, w: bw, h: H },
      { team: 1, x: W - bw, y: 0, w: bw, h: H },
    ];
  }
  if (mode === '4teams') {
    const bs = 460;
    return [
      { team: 0, x: 0, y: 0, w: bs, h: bs },
      { team: 1, x: W - bs, y: 0, w: bs, h: bs },
      { team: 2, x: 0, y: H - bs, w: bs, h: bs },
      { team: 3, x: W - bs, y: H - bs, w: bs, h: bs },
    ];
  }
  if (mode === 'domination') {
    const bs = 420;
    return [
      { team: 0, x: 0, y: 0, w: bs, h: bs },
      { team: 1, x: W - bs, y: H - bs, w: bs, h: bs },
    ];
  }
  return [];
}

// Labyrinthe Maze avec couloirs larges et zone centrale dégagée (Pentagon Nest).
function genererMursMaze(W, H, rng) {
  const cols = 17, rows = 17;
  const cw = W / cols, ch = H / rows;
  const murs = [];
  const occ = new Set();
  const key = (c, r) => `${c},${r}`;
  // Réserver le Pentagon Nest au centre (3×3) et des bordures ouvertes
  const estCentre = (c, r) => Math.abs(c - 8) <= 2 && Math.abs(r - 8) <= 2;
  const nbBlocs = 34;
  for (let n = 0; n < nbBlocs; n++) {
    const c = 1 + Math.floor(rng() * (cols - 2));
    const r = 1 + Math.floor(rng() * (rows - 2));
    if (estCentre(c, r) || occ.has(key(c, r))) continue;
    // Éviter de bloquer en diagonale serrée : ne pas toucher plus d'un voisin
    let vois = 0;
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      if ((dc || dr) && occ.has(key(c + dc, r + dr))) vois++;
    }
    if (vois > 1) continue;
    const horiz = rng() < 0.5;
    const len = rng() < 0.45 ? 2 : 1;
    const c2 = horiz ? Math.min(cols - 2, c + len - 1) : c;
    const r2 = horiz ? r : Math.min(rows - 2, r + len - 1);
    if (estCentre(c2, r2) || occ.has(key(c2, r2))) continue;
    occ.add(key(c, r));
    occ.add(key(c2, r2));
    murs.push({
      x: Math.round(c * cw),
      y: Math.round(r * ch),
      w: Math.round((c2 - c + 1) * cw),
      h: Math.round((r2 - r + 1) * ch),
    });
  }
  return murs;
}

// Grille de cases Breakout (12×12).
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
      tiles.push({ c, r, x: c * tw, y: r * th, w: tw, h: th, team, hp: 180, maxHp: 180, attTeam: -2 });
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

// ---------- Création du monde ----------
export function creerMonde(humains, nbBots = BOTS_DEFAUT, opts = {}) {
  const mode = MODE_IDS.includes(opts.mode) ? opts.mode : 'ffa';
  const minfo = modeInfo(mode);
  const xpMult = XP_CHOIX.includes(opts.xp) ? opts.xp : 1;
  const equipeMode = EQUIPES_CHOIX.includes(opts.equipes) ? opts.equipes : 'equilibre';
  const temps = TEMPS_CHOIX.includes(opts.temps) ? opts.temps : 0;
  const scoreBut = SCORE_CHOIX.includes(opts.scoreBut) ? opts.scoreBut : 0;
  const bots = mode === 'sandbox' ? clamp(opts.bots != null ? opts.bots : 0, 0, BOTS_MAX) : clamp(nbBots, 0, BOTS_MAX);

  let nbTeams = minfo.teams;
  const totalParticipants = humains.length + bots;
  if (mode === 'tag' && totalParticipants <= 6) nbTeams = 2;
  if (mode === 'breakout' && totalParticipants <= 5) nbTeams = 2;

  const { W, H } = tailleArene(mode, totalParticipants);
  const rng = creerRng(opts.seed || (Date.now() ^ Math.floor(Math.random() * 1e9)));

  const w = {
    seq: 1,
    mode,
    nbTeams,
    xpMult: mode === 'survival' ? Math.max(4, xpMult * 2) : mode === 'tag' ? Math.max(2.2, xpMult * 1.5) : xpMult,
    equipeMode,
    temps: minfo.open ? temps * 60 : 0,
    scoreBut: minfo.open ? scoreBut : 0,
    W, H,
    t: 0,
    phase: 'play', // 'play' | 'closing' | 'done'
    closingT: 0,
    winTeam: -1,
    winText: '',
    gagnantId: null,
    rng,
    // Zone safe Survival (0 = bords de la carte, rétrécit vers le centre)
    safePad: 0,
    // Structures de carte
    bases: genererBases(mode, W, H, nbTeams),
    murs: mode === 'maze' ? genererMursMaze(W, H, rng) : [],
    breakout: mode === 'breakout' ? genererBreakout(W, H, nbTeams) : null,
    nest: { x: W / 2, y: H / 2, r: mode === 'sandbox' ? 280 : 480 },
    // Entités
    tanks: [],
    shapes: [],
    bullets: [],
    drones: [],
    baseDrones: [],
    // Événements / annonces / audio
    annonces: [], // [{ id, text, color, fin }]
    annonceSeq: 0,
    sfxEv: [],    // événements audio ponctuels pour le client hôte
    bossTimer: mode === 'sandbox' || mode === 'survival' ? 99999 : REGLAGES.bossInterval * (0.7 + rng() * 0.5),
    shapeCap: mode === 'sandbox' ? 42 : mode === 'maze' ? 115 : 145,
    // Suivi fin de partie
    events: [],
  };

  // Attribution des équipes aux humains et bots.
  const teamCounts = Array.from({ length: Math.max(1, nbTeams) }, () => 0);
  const pickTeam = (isHuman, idx) => {
    if (nbTeams === 0) return -1;
    if (isHuman && equipeMode === 'ensemble') {
      teamCounts[0]++;
      return 0;
    }
    let best = 0;
    for (let i = 1; i < nbTeams; i++) if (teamCounts[i] < teamCounts[best]) best = i;
    teamCounts[best]++;
    return best;
  };

  humains.forEach((hInfo, idx) => {
    const team = pickTeam(true, idx);
    const e = creerChar(w, { pid: hInfo.pid, nom: hInfo.nom, team, bot: false });
    w.tanks.push(e);
    placerSpawn(w, e);
  });

  for (let i = 0; i < bots; i++) {
    const team = pickTeam(false, i);
    const nom = BOT_NOMS[(i + Math.floor(rng() * BOT_NOMS.length)) % BOT_NOMS.length];
    const e = creerChar(w, { nom, team, bot: true });
    w.tanks.push(e);
    placerSpawn(w, e);
  }

  // Entités spéciales de mode : Dominators, Motherships, Base Drones
  if (mode === 'domination') {
    const types = ['dom_destroyer', 'dom_gunner', 'dom_trapper'];
    const pos = [
      [W * 0.5, H * 0.18],
      [W * 0.5, H * 0.82],
      [W * 0.18, H * 0.5],
      [W * 0.82, H * 0.5],
    ];
    pos.forEach(([x, y], i) => {
      const tId = types[Math.floor(rng() * types.length)];
      const d = creerChar(w, { nom: `Dominator #${i + 1}`, tank: tId, team: -2, dominator: true, bot: true, xp: XP_MAX });
      d.x = x; d.y = y; d.invinc = 0; d.domIndex = i;
      w.tanks.push(d);
    });
  }

  if (mode === 'mothership') {
    for (let tm = 0; tm < 2; tm++) {
      // Chercher un humain de cette équipe pour piloter le Mothership, sinon un bot.
      let cand = w.tanks.find((e) => !e.bot && e.team === tm);
      if (!cand) cand = w.tanks.find((e) => e.team === tm);
      if (cand) {
        cand.tank = 'mothership';
        cand.mothership = true;
        cand.xp = XP_MAX;
        cand.niv = NIV_MAX;
        cand.stats = [3, 7, 5, 6, 6, 6, 7, 5];
        syncTankStruct(cand, true);
        cand.x = tm === 0 ? 520 : W - 520;
        cand.y = H / 2;
      } else {
        const ms = creerChar(w, { nom: `Mothership ${TEAM_NAMES[tm]}`, tank: 'mothership', team: tm, bot: true, mothership: true, xp: XP_MAX });
        ms.stats = [3, 7, 5, 6, 6, 6, 7, 5];
        syncTankStruct(ms, true);
        ms.x = tm === 0 ? 520 : W - 520;
        ms.y = H / 2;
        w.tanks.push(ms);
      }
    }
  }

  // Base Drones protecteurs dans les bases d'équipe
  for (const b of w.bases) {
    for (let k = 0; k < 5; k++) {
      w.baseDrones.push({
        id: w.seq++,
        team: b.team,
        base: b,
        x: b.x + b.w / 2 + (rng() - 0.5) * 80,
        y: b.y + b.h / 2 + (rng() - 0.5) * 80,
        vx: 0, vy: 0, a: rng() * TAU, r: 13,
      });
    }
  }

  // Peupler l'arène en polygones initiaux
  peuplerFormes(w, w.shapeCap);
  return w;
}

export function ajouterAnnonce(w, text, color = '#222', dur = 4.5) {
  w.annonceSeq++;
  w.annonces.push({ id: w.annonceSeq, text, color, fin: w.t + dur });
  if (w.annonces.length > 4) w.annonces.shift();
}

function pushSfx(w, type, x, y, extra = 0) {
  if (w.sfxEv.length < 24) w.sfxEv.push({ type, x, y, extra });
}

// ---------- Placement de spawn ----------
function pointDansMur(w, x, y, pad) {
  for (const m of w.murs) {
    if (x + pad > m.x && x - pad < m.x + m.w && y + pad > m.y && y - pad < m.y + m.h) return true;
  }
  return false;
}

function placerSpawn(w, e) {
  const pad = Math.max(80, e.r + 30);
  if (w.mode === 'breakout' && w.breakout && e.team >= 0) {
    const mesCases = w.breakout.tiles.filter((t) => t.team === e.team);
    if (mesCases.length) {
      const c = mesCases[Math.floor(w.rng() * mesCases.length)];
      e.x = c.x + c.w * (0.25 + w.rng() * 0.5);
      e.y = c.y + c.h * (0.25 + w.rng() * 0.5);
      e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec;
      return;
    }
  }
  const base = e.team >= 0 ? w.bases.find((b) => b.team === e.team) : null;
  if (base) {
    e.x = base.x + 50 + w.rng() * Math.max(20, base.w - 100);
    e.y = base.y + 50 + w.rng() * Math.max(20, base.h - 100);
    e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec;
    return;
  }
  for (let essai = 0; essai < 40; essai++) {
    const x = pad + w.safePad + w.rng() * Math.max(100, w.W - (pad + w.safePad) * 2);
    const y = pad + w.safePad + w.rng() * Math.max(100, w.H - (pad + w.safePad) * 2);
    if (pointDansMur(w, x, y, e.r + 24)) continue;
    // Éviter le Pentagon Nest au spawn si possible
    if (essai < 25 && hypot2(x - w.nest.x, y - w.nest.y) < (w.nest.r + 120) ** 2) continue;
    // Éviter de spawn sur un ennemi
    let proche = false;
    for (const o of w.tanks) {
      if (o !== e && o.vivant && hypot2(x - o.x, y - o.y) < 340 * 340) { proche = true; break; }
    }
    if (!proche || essai > 30) {
      e.x = x; e.y = y; e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec;
      return;
    }
  }
  e.x = w.W * 0.25 + w.rng() * w.W * 0.5;
  e.y = w.H * 0.25 + w.rng() * w.H * 0.5;
  e.vx = 0; e.vy = 0; e.invinc = REGLAGES.spawnInvincSec;
}

// ---------- Formes (Polygones, Alpha Pentagons, Crashers, Polygones verts) ----------
function creerForme(w, kind, x, y) {
  const def = SHAPE_DEFS[kind];
  return {
    id: w.seq++,
    kind,
    x, y,
    vx: (w.rng() - 0.5) * 18,
    vy: (w.rng() - 0.5) * 18,
    a: w.rng() * TAU,
    va: (w.rng() < 0.5 ? -1 : 1) * (0.25 + w.rng() * 0.55),
    r: def.r,
    hp: def.hp,
    maxHp: def.hp,
    dmg: def.dmg,
    xp: def.xp,
    crasher: !!def.crasher,
    green: !!def.green,
  };
}

function peuplerFormes(w, cible) {
  const nestCount = w.shapes.filter((s) => s.kind === 'pentagon' || s.kind === 'alpha' || s.crasher).length;
  const alphas = w.shapes.filter((s) => s.kind === 'alpha').length;
  const maxAlphas = w.mode === 'sandbox' ? 1 : 4;
  if (alphas < maxAlphas && w.mode !== 'breakout') {
    const a = w.rng() * TAU, d = w.rng() * (w.nest.r * 0.65);
    const x = w.nest.x + Math.cos(a) * d, y = w.nest.y + Math.sin(a) * d;
    if (!pointDansMur(w, x, y, 86)) w.shapes.push(creerForme(w, 'alpha', x, y));
  }
  let guard = 0;
  while (w.shapes.length < cible && guard++ < 40) {
    const inNest = w.mode !== 'breakout' && nestCount < cible * 0.24 && w.rng() < 0.28;
    let x, y, kind;
    if (inNest) {
      const a = w.rng() * TAU, d = w.rng() * w.nest.r;
      x = w.nest.x + Math.cos(a) * d;
      y = w.nest.y + Math.sin(a) * d;
      const rr = w.rng();
      kind = rr < 0.005 ? 'gpentagon' : rr < 0.68 ? 'pentagon' : rr < 0.88 ? 'crasher_s' : 'crasher_l';
    } else {
      x = 80 + w.safePad + w.rng() * Math.max(80, w.W - (80 + w.safePad) * 2);
      y = 80 + w.safePad + w.rng() * Math.max(80, w.H - (80 + w.safePad) * 2);
      // Ne pas spawn dans une base d'équipe
      if (w.bases.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) continue;
      const rr = w.rng();
      if (rr < 0.004) kind = rr < 0.002 ? 'gsquare' : rr < 0.0033 ? 'gtriangle' : 'gpentagon';
      else kind = rr < 0.66 ? 'square' : rr < 0.92 ? 'triangle' : 'pentagon';
    }
    if (pointDansMur(w, x, y, 36)) continue;
    w.shapes.push(creerForme(w, kind, x, y));
  }
}

// ---------- Améliorations (Stats, Évolutions, Sandbox, Dominator) ----------
export function pointsLibres(e) {
  const spent = e.stats.reduce((a, b) => a + b, 0);
  return Math.max(0, pointsPourNiveau(e.niv) - spent);
}

export function gagnerXp(w, e, amount) {
  if (!e || e.boss || e.closer || e.dominator) return;
  const gain = amount * w.xpMult;
  e.score += gain;
  if (e.score > e.record) e.record = e.score;
  const oldNiv = e.niv;
  e.xp = Math.min(XP_MAX, e.xp + gain);
  e.niv = niveauPourXp(e.xp);
  if (e.niv > oldNiv) {
    const ratio = e.hp / Math.max(1, e.maxHp);
    e.maxHp = hpMaxDe(e);
    e.hp = Math.min(e.maxHp, e.maxHp * ratio + (e.niv - oldNiv) * 3);
    e.r = rayonChar(e);
    if (!e.bot) pushSfx(w, 'lvl', e.x, e.y, e.niv);
    // Appliquer la file d'attente de stats (M + 1..8)
    while (e.queue.length && pointsLibres(e) > 0) {
      const idx = e.queue[0];
      if (monterStat(w, e, idx)) e.queue.shift();
      else e.queue.shift();
    }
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
  // Si on passe Smasher, récupérer les points placés dans 3..6 si plafonnés à 0
  const def = TANKS[targetId];
  for (let i = 0; i < 8; i++) {
    const cap = maxStatDe(def, i);
    if (e.stats[i] > cap) e.stats[i] = cap;
  }
  // Supprimer anciens drones incompatibles
  w.drones = w.drones.filter((d) => d.ownerId !== e.id);
  syncTankStruct(e, false);
  if (!e.bot) pushSfx(w, 'evo', e.x, e.y);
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
  // Trouver un Dominator allié libre (le plus proche)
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
    ajouterAnnonce(w, `${e.nom} : God Mode ${e.god ? 'ON' : 'OFF'}`, '#ffd23f', 2.2);
    return true;
  }
  if (cmd === 'suicide') {
    if (e.vivant) tuerChar(w, e, null);
    return true;
  }
  if (cmd === 'bot') {
    if (w.tanks.filter((t) => t.bot && !t.boss && !t.closer).length >= BOTS_MAX) return false;
    const nom = BOT_NOMS[Math.floor(w.rng() * BOT_NOMS.length)];
    const b = creerChar(w, { nom, team: -1, bot: true });
    w.tanks.push(b);
    placerSpawn(w, b);
    redimensionnerSandbox(w);
    return true;
  }
  if (cmd === 'boss') {
    spawnBoss(w);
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
  const n = w.tanks.filter((t) => !t.boss && !t.closer).length;
  const { W, H } = tailleArene('sandbox', n);
  w.W = W; w.H = H;
  w.nest.x = W / 2; w.nest.y = H / 2;
}

// ---------- Boss IA & Arena Closers ----------
export function spawnBoss(w, forcedId = null) {
  if (w.tanks.filter((t) => t.boss && t.vivant).length >= 2) return null;
  const id = forcedId && TANKS[forcedId] ? forcedId : BOSS_IDS[Math.floor(w.rng() * BOSS_IDS.length)];
  const def = TANKS[id];
  const b = creerChar(w, { nom: def.name, tank: id, team: -3, bot: true, boss: true, xp: XP_MAX });
  b.stats = [3, 6, 5, 5, 6, 6, 5, 4];
  syncTankStruct(b, true);
  // Spawn sur un bord libre
  const bord = Math.floor(w.rng() * 4);
  b.x = bord === 0 ? 160 : bord === 1 ? w.W - 160 : 200 + w.rng() * (w.W - 400);
  b.y = bord === 2 ? 160 : bord === 3 ? w.H - 160 : 200 + w.rng() * (w.H - 400);
  b.invinc = 0;
  w.tanks.push(b);
  ajouterAnnonce(w, `⚠️ ${def.name} est apparu dans l'arène !`, def.color || '#f14e54', 5.5);
  pushSfx(w, 'boss', b.x, b.y);
  return b;
}

function spawnArenaClosers(w, count = 6) {
  for (let i = 0; i < count; i++) {
    const ac = creerChar(w, { nom: 'Arena Closer', tank: 'arena_closer', team: -4, bot: true, closer: true, xp: XP_MAX });
    ac.god = true;
    ac.stats = [7, 7, 7, 7, 7, 7, 7, 7];
    syncTankStruct(ac, true);
    const a = (i / Math.max(1, count)) * TAU;
    ac.x = clamp(w.W / 2 + Math.cos(a) * (w.W * 0.46), 80, w.W - 80);
    ac.y = clamp(w.H / 2 + Math.sin(a) * (w.H * 0.46), 80, w.H - 80);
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
  pushSfx(w, 'boss', w.W / 2, w.H / 2);
}

// ---------- Relations ami/ennemi ----------
export function sontAllies(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.closer && b.closer) return true;
  if (a.boss && b.boss) return true;
  if (a.team >= 0 && b.team >= 0 && a.team === b.team) return true;
  return false;
}

// ---------- Tir, projectiles, drones & auto-tourelles ----------
function compterDronesDe(w, ownerId) {
  let n = 0;
  for (const d of w.drones) if (d.ownerId === ownerId) n++;
  return n;
}

function capDronesDe(e) {
  const def = TANKS[e.tank] || TANKS.tank;
  if (def.necro) return 20 + e.stats[6] * 2;
  return def.droneCap || 0;
}

function tirerCanon(w, e, bi, b) {
  if (b.shape === 'visual') return;
  const ang = e.a + (b.a || 0) + (w.rng() - 0.5) * (b.spread || 0);
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const perpX = -sin, perpY = cos;
  const R = e.r;
  const sx = e.x + cos * (b.l * R) + perpX * ((b.off || 0) * R);
  const sy = e.y + sin * (b.l * R) + perpY * ((b.off || 0) * R);
  const bSpd = (360 + e.stats[3] * 48) * (b.spd || 1);
  const bPen = (10 + e.stats[4] * 11) * (b.pen || 1);
  const bDmg = (7 + e.stats[5] * 4.5) * (b.dmg || 1);
  const bRad = Math.max(5, (b.size || (b.w * 0.48)) * R);

  const isDroneType = b.type === 'drone' || b.type === 'sunchip' || b.type === 'swarm' || b.type === 'minion';
  if (isDroneType) {
    const cap = b.max ? Math.min(b.max, capDronesDe(e) || b.max) : capDronesDe(e);
    if (cap > 0 && compterDronesDe(w, e.id) >= cap) return;
    w.drones.push({
      id: w.seq++,
      ownerId: e.id,
      team: e.team,
      boss: e.boss,
      closer: e.closer,
      kind: b.type,
      auto: !!b.auto,
      x: sx, y: sy,
      vx: cos * bSpd * 0.65,
      vy: sin * bSpd * 0.65,
      a: ang,
      r: bRad,
      hp: bPen * 1.45,
      maxHp: bPen * 1.45,
      dmg: bDmg * 0.9,
      spd: bSpd * 0.72,
      life: b.type === 'swarm' ? (b.life || 4.0) : 999,
      fireCd: 0.35,
    });
  } else {
    w.bullets.push({
      id: w.seq++,
      ownerId: e.id,
      team: e.team,
      boss: e.boss,
      closer: e.closer,
      kind: b.type || 'bullet',
      x: sx, y: sy,
      vx: cos * bSpd,
      vy: sin * bSpd,
      a: ang,
      r: bRad,
      hp: bPen,
      maxHp: bPen,
      dmg: bDmg,
      life: b.life || 2.8,
      maxLife: b.life || 2.8,
      subCd: 0.14,
      spin: 0,
      ownerSpd: bSpd,
      ownerPen: bPen,
      ownerDmg: bDmg,
    });
  }

  // Recul physique sur le char + animation canon
  const rec = (b.recoil || 0) * 62 * (TANKS[e.tank].kbResist != null ? TANKS[e.tank].kbResist : 1);
  if (!TANKS[e.tank].immobile && rec > 0) {
    e.vx -= cos * rec;
    e.vy -= sin * rec;
  }
  e.recoil[bi] = 1;
  e.stillT = 0;
  e.alpha = Math.min(1, e.alpha + 0.45);
  if (e.invinc > 0 && !e.bot) e.invinc = 0; // tirer retire l'invincibilité de spawn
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
  const bSpd = (360 + e.stats[3] * 45) * (tDef.spd || 1);
  const bPen = (10 + e.stats[4] * 10) * (tDef.pen || 0.7);
  const bDmg = (7 + e.stats[5] * 4) * (tDef.dmg || 0.65);
  const bRad = Math.max(5, (tDef.size || 0.42) * R * 0.65);

  w.bullets.push({
    id: w.seq++,
    ownerId: e.id,
    team: e.team,
    boss: e.boss,
    closer: e.closer,
    kind: 'bullet',
    x: sx, y: sy,
    vx: Math.cos(ang) * bSpd,
    vy: Math.sin(ang) * bSpd,
    a: ang,
    r: bRad,
    hp: bPen,
    maxHp: bPen,
    dmg: bDmg,
    life: 2.2,
    maxLife: 2.2,
  });
  tState.recoil = 1;
}

// ---------- Détection des gestes du canon (« non » et « spin-to-team ») ----------
function majGestes(w, e, dt) {
  const prev = e.gHist.length ? e.gHist[e.gHist.length - 1] : null;
  const da = prev ? normA(e.a - prev.a) : 0;
  e.gHist.push({ t: w.t, a: e.a, da, fire: !!(e.in.fire || e.in.autoFire) });
  // Garder 1.6 s d'historique
  while (e.gHist.length > 2 && w.t - e.gHist[0].t > 1.6) e.gHist.shift();

  // Calcul sur la fenêtre : rotation cumulée (spin) vs inversions rapides (non)
  let sumDa = 0, absDa = 0, flips = 0, lastSign = 0, swing = 0, fired = 0;
  for (let i = 1; i < e.gHist.length; i++) {
    const h = e.gHist[i];
    if (h.fire) fired++;
    sumDa += h.da;
    absDa += Math.abs(h.da);
    if (Math.abs(h.da) > 0.025) {
      const sg = Math.sign(h.da);
      if (lastSign && sg !== lastSign) {
        if (swing >= 0.22 && swing <= 1.75) flips++;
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

// ---------- IA humaine des bots (farm, builds, objectifs + comportements sociaux !) ----------
function majBotSocialEtDecision(w, e, dt) {
  const ia = e.ia;
  if (!ia) return;

  // 1. Dépenser les points de stat & évoluer selon son build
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
    evoluerChar(w, e, pref || evos[Math.floor(w.rng() * evos.length)]);
  }

  // Nettoyer les trêves expirées & alliés morts
  for (const [id, exp] of ia.treve) if (w.t > exp) ia.treve.delete(id);
  for (const [id] of ia.allies) {
    const t = w.tanks.find((x) => x.id === id);
    if (!t || !t.vivant || sontAllies(e, t)) ia.allies.delete(id);
  }

  const modeSolo = w.nbTeams === 0; // FFA, Maze, Survival, Sandbox

  // 2. Observer les chars proches pour détecter gestes humains & opportunités sociales
  let plusProcheEnnemi = null, distEnnemi = Infinity;
  let dangerFort = null, distDanger = Infinity;
  let allieEnDanger = null;
  let agresseurAllie = null;

  for (const o of w.tanks) {
    if (o === e || !o.vivant || o.closer || o.dominator) continue;
    if (sontAllies(e, o)) continue;
    if (o.alpha < 0.25) continue; // invisible !
    const d2 = hypot2(o.x - e.x, o.y - e.y);
    if (d2 > 760 * 760) continue;
    const d = Math.sqrt(d2);

    // Est-ce un allié informel (spin-to-team) ?
    const lien = ia.allies.get(o.id);
    if (lien) {
      // Trahison : si ce bot est secrètement traître et le moment est idéal !
      if (ia.perso === 'traitre' && w.t - lien.t > 8.5 && d < 360) {
        const cibleFaible = o.hp < o.maxHp * 0.48;
        const tourneLeDos = Math.abs(normA(o.a - Math.atan2(e.y - o.y, e.x - o.x))) > 1.75;
        if (cibleFaible || (tourneLeDos && w.rng() < dt * 0.45)) {
          ia.allies.delete(o.id);
          ia.social = { mode: 'trahi', cible: o.id, fin: w.t + 6.0 };
          plusProcheEnnemi = o; distEnnemi = d;
          break;
        }
      }
      // Protéger son allié si quelqu'un l'attaque !
      if (o.lastAttacker && o.lastAttacker !== e.id && w.t - o.lastHitT < 2.2) {
        const agr = w.tanks.find((x) => x.id === o.lastAttacker && x.vivant);
        if (agr && !sontAllies(e, agr)) {
          allieEnDanger = o;
          agresseurAllie = agr;
        }
      }
      continue;
    }

    // Trêve active (suite à un « non » accepté) ?
    if (ia.treve.has(o.id)) continue;

    // Réagir aux gestes du joueur/char proche (uniquement si pas déjà dans une animation sociale)
    if (modeSolo && w.t > ia.socialCd && !ia.social && !o.boss && d < 520) {
      // A) L'autre tourne sur lui-même (Spin-to-Team !)
      if (o.geste === 'spin') {
        const baseP = ia.perso === 'amical' ? 0.62 : ia.perso === 'traitre' ? 0.58 : ia.perso === 'prudent' ? 0.36 : ia.perso === 'troll' ? 0.16 : 0.05;
        const proxNiv = 1 + Math.max(0, 1 - Math.abs(e.niv - o.niv) / 18) * 0.72;
        const proba = Math.min(0.92, baseP * proxNiv);
        ia.socialCd = w.t + 3.2;
        if (w.rng() < proba) {
          ia.allies.set(o.id, { t: w.t, hits: 0 });
          ia.social = { mode: 'spin', cible: o.id, fin: w.t + 1.55, baseA: e.a, dir: w.rng() < 0.5 ? 1 : -1 };
          break;
        }
      }
      // B) L'autre fait « non » du canon alors qu'on l'attaque ou qu'on est proche !
      if (o.geste === 'non' && d < 460) {
        const mercyP = ia.perso === 'amical' ? 0.75 : ia.perso === 'prudent' ? 0.55 : ia.perso === 'traitre' ? 0.16 : ia.perso === 'troll' ? 0.10 : 0.07;
        ia.socialCd = w.t + 3.8;
        if (w.rng() < mercyP) {
          if (ia.perso === 'amical' && Math.abs(e.niv - o.niv) <= 10 && w.rng() < 0.45) {
            // Amical : propose de faire équipe en tournant sur soi-même !
            ia.allies.set(o.id, { t: w.t, hits: 0 });
            ia.social = { mode: 'spin', cible: o.id, fin: w.t + 1.5, baseA: e.a, dir: 1 };
          } else {
            // Rassure en faisant « non » du canon à son tour puis laisse tranquille
            ia.treve.set(o.id, w.t + 15);
            ia.social = { mode: 'non_rassure', cible: o.id, fin: w.t + 1.45, baseA: Math.atan2(o.y - e.y, o.x - e.x) };
          }
          break;
        }
      }
      // C) Bot trop puissant avec personnalité « troll » qui tombe sur un petit joueur !
      if (ia.perso === 'troll' && e.niv >= 24 && e.niv - o.niv >= 12 && d < 420 && w.rng() < 0.68) {
        ia.socialCd = w.t + 9.0;
        ia.social = { mode: 'troll', cible: o.id, fin: w.t + 3.6 + w.rng() * 2.6, dir: w.rng() < 0.5 ? 1 : -1 };
        break;
      }
    }

    // Repérer un adversaire bien plus fort qui fait peur
    if (o.niv - e.niv >= 10 && d < distDanger) {
      distDanger = d;
      dangerFort = o;
    }

    if (d < distEnnemi) {
      distEnnemi = d;
      plusProcheEnnemi = o;
    }
  }

  // D) Déclencher la PEUR (« non » du canon du bot) si bas en PV sous tir ou acculé par un géant
  if (w.t > ia.socialCd && !ia.social && !e.mothership) {
    const menace = (e.hp < e.maxHp * 0.36 && w.t - e.lastHitT < 1.8 && plusProcheEnnemi) || (dangerFort && distDanger < 340);
    if (menace) {
      const peurP = ia.perso === 'prudent' ? 0.62 : ia.perso === 'amical' ? 0.52 : ia.perso === 'traitre' ? 0.34 : ia.perso === 'troll' ? 0.22 : 0.14;
      ia.socialCd = w.t + 5.5;
      if (w.rng() < peurP) {
        const src = dangerFort || plusProcheEnnemi;
        ia.social = { mode: 'peur', cible: src.id, fin: w.t + 2.3 + w.rng() * 1.1, baseA: Math.atan2(src.y - e.y, src.x - e.x) };
      }
    }
  }

  // 3. Exécuter un état social actif s'il y en a un
  if (ia.social) {
    if (w.t >= ia.social.fin) {
      const prevMode = ia.social.mode;
      const prevCible = ia.social.cible;
      ia.social = null;
      // Après un troll, le bot attaque soudainement sa victime !
      if (prevMode === 'troll') {
        const vic = w.tanks.find((x) => x.id === prevCible && x.vivant);
        if (vic) { plusProcheEnnemi = vic; distEnnemi = Math.hypot(vic.x - e.x, vic.y - e.y); }
      }
    } else {
      const cible = w.tanks.find((x) => x.id === ia.social.cible && x.vivant);
      if (ia.social.mode === 'peur') {
        // S'arrête de tirer, recule doucement et secoue le canon gauche/droite (« non ! »)
        const angVers = cible ? Math.atan2(cible.y - e.y, cible.x - e.x) : ia.social.baseA;
        e.in.ix = -Math.cos(angVers) * 0.72;
        e.in.iy = -Math.sin(angVers) * 0.72;
        e.in.a = angVers + Math.sin(w.t * 15) * 0.62;
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'non_rassure') {
        // Fait « non » du canon face au joueur pour le rassurer, sans tirer, en s'écartant
        const angVers = cible ? Math.atan2(cible.y - e.y, cible.x - e.x) : ia.social.baseA;
        e.in.ix = -Math.cos(angVers) * 0.35;
        e.in.iy = -Math.sin(angVers) * 0.35;
        e.in.a = angVers + Math.sin(w.t * 13) * 0.55;
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'spin') {
        // Tourne joyeusement sur soi-même sans tirer !
        e.in.ix *= 0.6; e.in.iy *= 0.6;
        e.in.a = normA(e.a + ia.social.dir * dt * 7.5);
        e.in.fire = false; e.in.repel = false; e.in.autoSpin = false;
        return;
      }
      if (ia.social.mode === 'troll' && cible) {
        // Tourne tout près de la victime sans la tuer, avec tirs d'intimidation volontairement à côté !
        const dx = cible.x - e.x, dy = cible.y - e.y, d = Math.hypot(dx, dy) || 1;
        const ang = Math.atan2(dy, dx);
        const tangent = ang + ia.social.dir * (Math.PI / 2);
        const pull = d > 210 ? 0.85 : d < 145 ? -0.6 : 0.1;
        e.in.ix = Math.cos(ang) * pull + Math.cos(tangent) * 0.75;
        e.in.iy = Math.sin(ang) * pull + Math.sin(tangent) * 0.75;
        if (Math.sin(w.t * 2.4) > 0.35) {
          // Spin moqueur
          e.in.a = normA(e.a + dt * 7.0);
          e.in.fire = false;
        } else {
          // Vise volontairement à côté (tir de sommation)
          e.in.a = ang + ia.social.dir * 0.62;
          e.in.fire = Math.sin(w.t * 5) > 0.55;
        }
        e.in.repel = false;
        return;
      }
      if (ia.social.mode === 'trahi' && cible) {
        plusProcheEnnemi = cible;
        distEnnemi = Math.hypot(cible.x - e.x, cible.y - e.y);
      }
    }
  }

  // 4. Priorité : protéger son allié informel attaqué !
  if (agresseurAllie) {
    plusProcheEnnemi = agresseurAllie;
    distEnnemi = Math.hypot(agresseurAllie.x - e.x, agresseurAllie.y - e.y);
  }

  // 5. Éviter la zone rouge en Survival ou les bases ennemies
  const margin = w.safePad + 140;
  let steerX = 0, steerY = 0;
  if (e.x < margin) steerX += 1.5;
  if (e.x > w.W - margin) steerX -= 1.5;
  if (e.y < margin) steerY += 1.5;
  if (e.y > w.H - margin) steerY -= 1.5;
  for (const b of w.bases) {
    if (b.team !== e.team) {
      const cx = clamp(e.x, b.x, b.x + b.w), cy = clamp(e.y, b.y, b.y + b.h);
      const d = Math.hypot(e.x - cx, e.y - cy);
      if (d < 260) {
        steerX += ((e.x - cx) / (d || 1)) * 2.2;
        steerY += ((e.y - cy) / (d || 1)) * 2.2;
      }
    }
  }

  // 6. Combat ou Objectif de mode ou Farm de polygones
  const def = TANKS[e.tank] || TANKS.tank;
  const isRam = def.body === 'smasher' || def.body === 'spike' || def.body === 'landmine' || e.stats[2] >= 6;
  const isDrone = def.droneCap > 0 && def.barrels.some((b) => b.type === 'drone' || b.type === 'sunchip' || b.type === 'minion');

  // Cible prioritaire : ennemi proche -> objectif de mode -> forme rentable
  let targetX = null, targetY = null, wantFire = false, isEnemy = false;

  if (plusProcheEnnemi && distEnnemi < (isRam ? 520 : 620)) {
    targetX = plusProcheEnnemi.x + plusProcheEnnemi.vx * 0.25;
    targetY = plusProcheEnnemi.y + plusProcheEnnemi.vy * 0.25;
    wantFire = true;
    isEnemy = true;
  } else if (w.mode === 'domination') {
    const dom = w.tanks.find((t) => t.dominator && t.team !== e.team);
    if (dom) { targetX = dom.x; targetY = dom.y; wantFire = hypot2(dom.x - e.x, dom.y - e.y) < 520 * 520; }
  } else if (w.mode === 'mothership') {
    const ms = w.tanks.find((t) => t.mothership && t.vivant && t.team !== e.team);
    if (ms && e.niv >= 18) { targetX = ms.x; targetY = ms.y; wantFire = hypot2(ms.x - e.x, ms.y - e.y) < 580 * 580; }
  } else if (w.mode === 'breakout' && w.breakout) {
    let bestTile = null, bd = Infinity;
    for (const tl of w.breakout.tiles) {
      if (tl.team === e.team) continue;
      const d = hypot2(tl.x + tl.w / 2 - e.x, tl.y + tl.h / 2 - e.y);
      if (d < bd) { bd = d; bestTile = tl; }
    }
    if (bestTile) {
      targetX = bestTile.x + bestTile.w / 2;
      targetY = bestTile.y + bestTile.h / 2;
      wantFire = bd < 420 * 420;
    }
  }

  if (targetX == null) {
    // Chercher le meilleur polygone proche
    let bestS = null, bestScore = -1;
    for (const s of w.shapes) {
      const d2 = hypot2(s.x - e.x, s.y - e.y);
      if (d2 > 540 * 540) continue;
      const val = (s.xp + (s.crasher ? 80 : 0)) / (Math.sqrt(d2) + 80);
      if (val > bestScore) { bestScore = val; bestS = s; }
    }
    if (bestS) {
      targetX = bestS.x; targetY = bestS.y; wantFire = true;
    }
  }

  // Rester près d'un allié informel s'il n'y a pas d'ennemi
  if (!isEnemy && ia.allies.size > 0 && !allieEnDanger) {
    const firstId = ia.allies.keys().next().value;
    const al = w.tanks.find((x) => x.id === firstId && x.vivant);
    if (al) {
      const dAl = Math.hypot(al.x - e.x, al.y - e.y);
      if (dAl > 320) {
        steerX += ((al.x - e.x) / dAl) * 0.9;
        steerY += ((al.y - e.y) / dAl) * 0.9;
      }
    }
  }

  ia.strafeT -= dt;
  if (ia.strafeT <= 0) { ia.strafe = -ia.strafe; ia.strafeT = 1.4 + w.rng() * 2.2; }

  if (targetX != null) {
    const dx = targetX - e.x, dy = targetY - e.y, d = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    e.in.a = lerpA(e.a, ang, Math.min(1, dt * 11));
    e.in.mx = targetX; e.in.my = targetY; e.in.hasM = true;
    e.in.fire = wantFire && !isRam;
    e.in.repel = false;
    // Booster / Tri-Angle tire pour se propulser en mode ram !
    if (isRam && (e.tank === 'booster' || e.tank === 'tri_angle')) {
      e.in.a = ang + Math.PI;
      e.in.fire = true;
    }
    const desired = isRam ? 0 : isEnemy ? (e.hp < e.maxHp * 0.35 ? 460 : 280) : 180;
    const radial = d > desired + 40 ? 1 : d < desired - 40 ? -0.9 : 0;
    const tang = isEnemy && !isRam ? ia.strafe * 0.65 : 0;
    steerX += Math.cos(ang) * radial - Math.sin(ang) * tang;
    steerY += Math.sin(ang) * radial + Math.cos(ang) * tang;
    if (isDrone) { e.in.fire = true; }
  } else {
    ia.wanderT -= dt;
    if (ia.wanderT <= 0) {
      ia.wanderA = Math.atan2(w.nest.y - e.y, w.nest.x - e.x) + (w.rng() - 0.5) * 1.8;
      ia.wanderT = 1.5 + w.rng() * 2.5;
    }
    steerX += Math.cos(ia.wanderA) * 0.85;
    steerY += Math.sin(ia.wanderA) * 0.85;
    e.in.a = lerpA(e.a, ia.wanderA, Math.min(1, dt * 6));
    e.in.fire = false; e.in.repel = false;
  }

  const m = Math.hypot(steerX, steerY);
  if (m > 1) { steerX /= m; steerY /= m; }
  e.in.ix = steerX; e.in.iy = steerY;
}

// IA des Boss, Dominators & Arena Closers
function majSpecialIA(w, e, dt) {
  let cible = null, bestD = Infinity;
  for (const o of w.tanks) {
    if (o === e || !o.vivant) continue;
    if (e.dominator && sontAllies(e, o)) continue;
    if (e.boss && (o.boss || o.closer || o.dominator)) continue;
    if (e.closer && (o.closer || o.dominator)) continue;
    if (o.alpha < 0.2) continue;
    const d = hypot2(o.x - e.x, o.y - e.y);
    if (d < bestD) { bestD = d; cible = o; }
  }

  if (e.dominator) {
    if (cible && bestD < 740 * 740) {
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
    const ang = Math.atan2(dy, dx);
    e.in.a = lerpA(e.a, ang, Math.min(1, dt * 8));
    e.in.mx = cible.x; e.in.my = cible.y; e.in.hasM = true;
    const distStop = e.closer ? 160 : e.tank === 'boss_fallen_booster' ? 20 : 260;
    const p = d > distStop ? 1 : 0.1;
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
  if (!vic.vivant || vic.god || vic.invinc > 0) return;
  vic.hp -= dmg;
  vic.lastHitT = w.t;
  vic.alpha = Math.min(1, vic.alpha + 0.5);
  vic.stillT = 0;
  if (attackerId != null) {
    vic.lastAttacker = attackerId;
    // Si un allié informel d'un bot le blesse plusieurs fois, l'alliance casse !
    if (vic.ia && vic.ia.allies.has(attackerId)) {
      const l = vic.ia.allies.get(attackerId);
      l.hits++;
      if (l.hits >= 3 || dmg > vic.maxHp * 0.18) vic.ia.allies.delete(attackerId);
    }
    // Si la victime était en trêve avec l'attaquant, trêve annulée !
    if (vic.ia && vic.ia.treve.has(attackerId)) vic.ia.treve.delete(attackerId);
  }
  if (vic.hp <= 0) {
    const tueur = attackerId != null ? w.tanks.find((t) => t.id === attackerId) : null;
    tuerChar(w, vic, tueur);
  }
}

function tuerChar(w, vic, tueur) {
  // Cas spécial : Dominator capturé / neutralisé !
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
  if (vic.pilotingDom) {
    const dom = w.tanks.find((t) => t.id === vic.pilotingDom);
    if (dom) dom.domPilot = null;
    vic.pilotingDom = null;
  }
  w.drones = w.drones.filter((d) => d.ownerId !== vic.id);

  // Récompense XP pour le tueur
  if (tueur && tueur !== vic && tueur.vivant) {
    tueur.kills++;
    const xpGain = vic.boss ? 30000 : Math.max(150, Math.min(23536, vic.xp * 0.75 + 250));
    gagnerXp(w, tueur, xpGain / w.xpMult);
    if (!tueur.bot) pushSfx(w, 'kill', vic.x, vic.y);
  }
  if (!vic.bot) pushSfx(w, 'death', vic.x, vic.y);

  // Boss vaincu
  if (vic.boss) {
    ajouterAnnonce(w, `🏆 ${vic.nom} a été vaincu${tueur ? ` par ${tueur.nom}` : ''} !`, '#2ec27e', 5);
    return;
  }

  // Mothership détruit -> victoire !
  if (vic.mothership && w.mode === 'mothership') {
    const winTm = vic.team === 0 ? 1 : 0;
    declencherFin(w, `🏆 Les ${TEAM_NAMES[winTm]} détruisent le Mothership !`, winTm);
    return;
  }

  // Mode Tag : la victime rejoint l'équipe de son tueur !
  if (w.mode === 'tag' && tueur && tueur.team >= 0 && tueur.team !== vic.team) {
    vic.team = tueur.team;
  }

  // Mode Survival : pas de réapparition !
  if (w.mode === 'survival') {
    vic.respawn = 99999;
    verifierVictoireMode(w);
    return;
  }

  // Réapparition Diep.io : moitié du niveau atteint (plafonné au niveau 22)
  const respawnNiv = Math.min(22, Math.max(1, Math.floor(vic.niv / 2)));
  vic.respawnXp = XP_NIVEAU[respawnNiv - 1];
  vic.respawn = REGLAGES.respawnSec;

  verifierVictoireMode(w);
}

function reapparaitre(w, e) {
  e.vivant = true;
  e.respawn = 0;
  e.tank = 'tank';
  e.xp = e.respawnXp || 0;
  e.score = e.xp;
  e.niv = niveauPourXp(e.xp);
  e.stats = [0, 0, 0, 0, 0, 0, 0, 0];
  e.queue = [];
  e.alpha = 1;
  e.stillT = 0;
  e.lastAttacker = null;
  syncTankStruct(e, true);
  if (e.bot && !e.boss && !e.closer && !e.dominator) initBotIA(w, e);
  placerSpawn(w, e);
}

// ---------- Vérification conditions de victoire ----------
function verifierVictoireMode(w) {
  if (w.phase !== 'play') return;
  if (w.mode === 'domination') {
    const doms = w.tanks.filter((t) => t.dominator);
    if (doms.length >= 4 && doms[0].team >= 0 && doms.every((d) => d.team === doms[0].team)) {
      const tm = doms[0].team;
      declencherFin(w, `🏆 Les ${TEAM_NAMES[tm]} contrôlent les 4 Dominators !`, tm);
    }
  } else if (w.mode === 'tag') {
    const actifs = w.tanks.filter((t) => !t.boss && !t.closer && t.team >= 0);
    if (actifs.length > 1 && actifs.every((t) => t.team === actifs[0].team)) {
      const tm = actifs[0].team;
      declencherFin(w, `🏆 Les ${TEAM_NAMES[tm]} ont rallié toute l'arène !`, tm);
    }
  } else if (w.mode === 'survival') {
    const vivants = w.tanks.filter((t) => !t.boss && !t.closer && t.vivant);
    if (vivants.length <= 1 && w.tanks.filter((t) => !t.boss && !t.closer).length > 1) {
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

// ---------- Collisions cercle vs murs (Maze) ----------
function resoudreMurCercle(w, obj, rebond = 0) {
  let hit = false;
  for (const m of w.murs) {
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
  }
  return hit;
}

// ---------- Pas de simulation 60 Hz ----------
export function pas(w, dt = REGLAGES.pas) {
  w.t += dt;
  w.sfxEv.length = 0;
  w.annonces = w.annonces.filter((a) => a.fin > w.t);

  // Fin de partie : phase Arena Closers -> done
  if (w.phase === 'closing') {
    w.closingT -= dt;
    if (w.closingT <= 0) {
      w.phase = 'done';
      return true;
    }
  }
  if (w.phase === 'done') return false;

  // Conditions de temps / score cible (modes ouverts)
  if (w.phase === 'play') {
    if (w.temps > 0 && w.t >= w.temps) {
      const top = classement(w)[0];
      declencherFin(w, top ? `⏱️ Temps écoulé ! ${top.nom} est en tête !` : '⏱️ Temps écoulé !', top ? top.team : -1, top ? top.id : null);
    } else if (w.scoreBut > 0) {
      const g = w.tanks.find((t) => !t.boss && !t.closer && !t.dominator && t.score >= w.scoreBut);
      if (g) declencherFin(w, `🏆 ${g.nom} atteint ${scoreTxt(w.scoreBut)} pts !`, g.team, g.id);
    }
  }

  // Survival : rétrécissement progressif de l'arène
  if (w.mode === 'survival' && w.phase === 'play') {
    w.safePad = Math.min(w.W * 0.42, w.t * 9.5);
  }

  // Boss IA périodique
  if (w.phase === 'play' && w.mode !== 'sandbox' && w.mode !== 'survival') {
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) {
      spawnBoss(w);
      w.bossTimer = REGLAGES.bossInterval * (0.85 + w.rng() * 0.45);
    }
  }

  // 1. Mise à jour des chars
  for (const e of w.tanks) {
    if (!e.vivant) {
      if (!e.boss && !e.closer && !e.dominator && w.phase === 'play') {
        e.respawn -= dt;
        if (e.respawn <= 0) reapparaitre(w, e);
      }
      continue;
    }

    // IA ou pilote Dominator
    if (e.dominator && e.domPilot) {
      const p = w.tanks.find((t) => t.id === e.domPilot && t.vivant);
      if (p) {
        e.in.a = p.in.a;
        e.in.fire = p.in.fire || p.in.autoFire;
      } else {
        e.domPilot = null;
        majSpecialIA(w, e, dt);
      }
    } else if (e.boss || e.closer || e.dominator) {
      majSpecialIA(w, e, dt);
    } else if (e.bot) {
      majBotSocialEtDecision(w, e, dt);
    }

    const def = TANKS[e.tank] || TANKS.tank;

    // Auto-Spin
    if (e.in.autoSpin && !e.bot) {
      e.in.a = normA(e.a + dt * 2.8);
    }
    e.a = e.in.a;

    // Détection gestes du canon (humains et bots)
    if (!e.boss && !e.closer && !e.dominator) majGestes(w, e, dt);

    // Déplacement (si pas en train de piloter un Dominator)
    const spd = e.pilotingDom ? 0 : vitesseDe(e);
    const ix = e.pilotingDom ? 0 : clamp(e.in.ix || 0, -1, 1);
    const iy = e.pilotingDom ? 0 : clamp(e.in.iy || 0, -1, 1);
    const m = Math.hypot(ix, iy);
    const ax = m > 1 ? ix / m : ix;
    const ay = m > 1 ? iy / m : iy;
    e.vx += ax * spd * 6.5 * dt;
    e.vy += ay * spd * 6.5 * dt;
    const drag = Math.exp(-6.5 * dt);
    e.vx *= drag;
    e.vy *= drag;
    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // Invincibilité au spawn : s'annule si on bouge significativement après 1s ou expiration
    if (e.invinc > 0) {
      e.invinc -= dt;
      if (m > 0.25 && e.invinc < REGLAGES.spawnInvincSec - 1.2) e.invinc = 0;
    }

    // Bords de la carte & murs Maze
    e.x = clamp(e.x, e.r, w.W - e.r);
    e.y = clamp(e.y, e.r, w.H - e.r);
    if (w.murs.length) resoudreMurCercle(w, e, 0.05);

    // Zone hors safePad en Survival : dégâts rapides !
    if (w.mode === 'survival' && w.safePad > 0) {
      if (e.x < w.safePad || e.x > w.W - w.safePad || e.y < w.safePad || e.y > w.H - w.safePad) {
        infligerDegatsChar(w, e, 24 * dt, null);
      }
    }

    // Régénération de vie (passive + boost Diep.io après 16s sans dégâts)
    if (e.hp < e.maxHp && !e.dominator) {
      const outOfCombat = (w.t - e.lastHitT) > Math.max(6, 18 - e.stats[0] * 1.4);
      const regenRate = (0.004 + e.stats[0] * 0.006) * e.maxHp * (outOfCombat ? 4.2 : 1);
      e.hp = Math.min(e.maxHp, e.hp + regenRate * dt);
    }

    // Invisibilité (Stalker, Manager, Landmine)
    if (def.invis) {
      const bouge = Math.hypot(e.vx, e.vy) > 22 || (e.in.fire || e.in.autoFire);
      if (bouge) {
        e.stillT = 0;
        e.alpha = Math.min(1, e.alpha + dt * 2.5);
      } else {
        e.stillT += dt;
        e.alpha = Math.max(0.02, 1 - e.stillT / def.invis.fade);
      }
    } else {
      e.alpha = 1;
    }

    // Zoom Predator (clic droit / Repel décale la caméra vers la visée)
    if (def.predatorZoom) {
      const tx = e.in.repel ? Math.cos(e.a) * 420 : 0;
      const ty = e.in.repel ? Math.sin(e.a) * 420 : 0;
      e.predOff.x += (tx - e.predOff.x) * Math.min(1, dt * 6);
      e.predOff.y += (ty - e.predOff.y) * Math.min(1, dt * 6);
    } else {
      e.predOff.x = 0; e.predOff.y = 0;
    }

    // Canons (tir + animation recul)
    const reloadFactor = 0.56 * Math.pow(0.915, e.stats[6]);
    const wantShoot = !e.pilotingDom && (e.in.fire || e.in.autoFire);
    for (let bi = 0; bi < def.barrels.length; bi++) {
      const b = def.barrels[bi];
      if (e.recoil[bi] > 0) e.recoil[bi] = Math.max(0, e.recoil[bi] - dt * 6.5);
      if (b.shape === 'visual') continue;
      e.cd[bi] -= dt;
      const isAuto = b.auto || b.type === 'drone' || b.type === 'minion';
      if ((wantShoot || isAuto) && e.cd[bi] <= 0) {
        tirerCanon(w, e, bi, b);
        e.cd[bi] = Math.max(0.06, reloadFactor * (b.reload || 1));
      }
    }

    // Auto-tourelles (Auto 3, Auto 5, Auto Gunner, Auto Trapper, Auto Smasher, Defender)
    if (def.turrets && def.turrets.length) {
      for (let ti = 0; ti < def.turrets.length; ti++) {
        const td = def.turrets[ti], ts = e.turrets[ti];
        if (ts.recoil > 0) ts.recoil = Math.max(0, ts.recoil - dt * 7);
        ts.cd -= dt;
        const mountA = e.a + (td.a || 0);
        const bx = e.x + Math.cos(mountA) * (td.dist * e.r);
        const by = e.y + Math.sin(mountA) * (td.dist * e.r);
        let aimA = null, fireT = false;
        // Contrôle manuel sur Auto 3 / Auto 5 quand on tire
        if (td.controlled && wantShoot && e.in.hasM) {
          aimA = Math.atan2(e.in.my - by, e.in.mx - bx);
          fireT = true;
        } else {
          // Cible automatique la plus proche (char ennemi > polygone)
          let best = null, bd = td.range * td.range;
          for (const o of w.tanks) {
            if (o === e || !o.vivant || sontAllies(e, o) || o.alpha < 0.25) continue;
            if (e.ia && (e.ia.allies.has(o.id) || e.ia.treve.has(o.id))) continue;
            const d2 = hypot2(o.x - bx, o.y - by);
            if (d2 < bd) { bd = d2; best = o; }
          }
          if (!best) {
            for (const s of w.shapes) {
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

  // 2. Mise à jour des projectiles (balles, trappes, Skimmer, Rocketeer, Glider)
  for (let i = w.bullets.length - 1; i >= 0; i--) {
    const b = w.bullets[i];
    b.life -= dt;
    if (b.life <= 0 || b.hp <= 0) { w.bullets.splice(i, 1); continue; }

    if (b.kind === 'trap') {
      const f = Math.exp(-3.4 * dt);
      b.vx *= f; b.vy *= f;
    } else if (b.kind === 'skimmer') {
      b.spin += dt * 7.5;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.14;
        for (const sgn of [-1, 1]) {
          const sa = b.spin + (sgn < 0 ? 0 : Math.PI);
          w.bullets.push({
            id: w.seq++, ownerId: b.ownerId, team: b.team, boss: b.boss, closer: b.closer, kind: 'bullet',
            x: b.x + Math.cos(sa) * b.r, y: b.y + Math.sin(sa) * b.r,
            vx: Math.cos(sa) * (b.ownerSpd * 0.9), vy: Math.sin(sa) * (b.ownerSpd * 0.9),
            a: sa, r: Math.max(5, b.r * 0.42), hp: b.ownerPen * 0.25, maxHp: b.ownerPen * 0.25, dmg: b.ownerDmg * 0.24, life: 0.75, maxLife: 0.75,
          });
        }
      }
    } else if (b.kind === 'rocketeer') {
      b.vx += Math.cos(b.a) * 420 * dt;
      b.vy += Math.sin(b.a) * 420 * dt;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.08;
        const ba = b.a + Math.PI + (w.rng() - 0.5) * 0.28;
        w.bullets.push({
          id: w.seq++, ownerId: b.ownerId, team: b.team, boss: b.boss, closer: b.closer, kind: 'bullet',
          x: b.x + Math.cos(ba) * b.r, y: b.y + Math.sin(ba) * b.r,
          vx: Math.cos(ba) * (b.ownerSpd * 0.95), vy: Math.sin(ba) * (b.ownerSpd * 0.95),
          a: ba, r: Math.max(5, b.r * 0.38), hp: b.ownerPen * 0.2, maxHp: b.ownerPen * 0.2, dmg: b.ownerDmg * 0.2, life: 0.65, maxLife: 0.65,
        });
      }
    } else if (b.kind === 'glider') {
      b.vx += Math.cos(b.a) * 350 * dt;
      b.vy += Math.sin(b.a) * 350 * dt;
      b.subCd -= dt;
      if (b.subCd <= 0) {
        b.subCd = 0.12;
        for (const off of [2.45, -2.45]) {
          const ba = b.a + off;
          w.bullets.push({
            id: w.seq++, ownerId: b.ownerId, team: b.team, boss: b.boss, closer: b.closer, kind: 'bullet',
            x: b.x + Math.cos(ba) * b.r, y: b.y + Math.sin(ba) * b.r,
            vx: Math.cos(ba) * (b.ownerSpd * 0.85), vy: Math.sin(ba) * (b.ownerSpd * 0.85),
            a: ba, r: Math.max(5, b.r * 0.36), hp: b.ownerPen * 0.22, maxHp: b.ownerPen * 0.22, dmg: b.ownerDmg * 0.22, life: 0.72, maxLife: 0.72,
          });
        }
      }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < 0 || b.x > w.W || b.y < 0 || b.y > w.H) {
      w.bullets.splice(i, 1);
      continue;
    }
    if (w.murs.length && resoudreMurCercle(w, b, b.kind === 'trap' ? 0.45 : 0)) {
      if (b.kind !== 'trap') { w.bullets.splice(i, 1); continue; }
    }

    // Breakout : tirer sur une case ennemie ou neutre la capture !
    if (w.mode === 'breakout' && w.breakout && b.team >= 0) {
      const c = Math.floor(b.x / w.breakout.tw), r = Math.floor(b.y / w.breakout.th);
      if (c >= 0 && c < w.breakout.n && r >= 0 && r < w.breakout.n) {
        const tl = w.breakout.tiles[r * w.breakout.n + c];
        if (tl.team !== b.team) {
          tl.hp -= b.dmg;
          tl.attTeam = b.team;
          b.hp -= 12;
          if (tl.hp <= 0) {
            tl.team = b.team;
            tl.hp = tl.maxHp;
            const own = w.tanks.find((t) => t.id === b.ownerId);
            if (own) gagnerXp(w, own, 120 / w.xpMult);
            verifierVictoireMode(w);
          }
          if (b.hp <= 0) { w.bullets.splice(i, 1); continue; }
        }
      }
    }
  }

  // 3. Mise à jour des drones (Overseer/Overlord/Manager/Necromancer/Battleship/Factory/Hybrid/Boss)
  for (let i = w.drones.length - 1; i >= 0; i--) {
    const d = w.drones[i];
    d.life -= dt;
    if (d.life <= 0 || d.hp <= 0) { w.drones.splice(i, 1); continue; }
    const own = w.tanks.find((t) => t.id === d.ownerId && t.vivant);
    if (!own) { w.drones.splice(i, 1); continue; }

    let gx = own.x, gy = own.y;
    const controlled = !d.auto && (own.in.fire || own.in.repel || own.in.autoFire);
    if (controlled) {
      const tx = own.in.hasM ? own.in.mx : own.x + Math.cos(own.a) * 320;
      const ty = own.in.hasM ? own.in.my : own.y + Math.sin(own.a) * 320;
      if (own.in.repel) {
        // Repel : éloigner les drones du curseur !
        const dx = d.x - tx, dy = d.y - ty, dist = Math.hypot(dx, dy) || 1;
        gx = d.x + (dx / dist) * 260;
        gy = d.y + (dy / dist) * 260;
      } else {
        gx = tx; gy = ty;
      }
    } else {
      // Auto-ciblage (Hybrid, Overtrapper, Battleship auto, Boss, ou orbite au repos)
      let cible = null, bd = 480 * 480;
      for (const o of w.tanks) {
        if (o === own || !o.vivant || sontAllies(own, o) || o.alpha < 0.25) continue;
        if (own.ia && (own.ia.allies.has(o.id) || own.ia.treve.has(o.id))) continue;
        const dd = hypot2(o.x - d.x, o.y - d.y);
        if (dd < bd) { bd = dd; cible = o; }
      }
      if (!cible && (d.auto || d.kind === 'swarm')) {
        for (const s of w.shapes) {
          const dd = hypot2(s.x - d.x, s.y - d.y);
          if (dd < bd) { bd = dd; cible = s; }
        }
      }
      if (cible) { gx = cible.x; gy = cible.y; }
      else {
        const orbA = w.t * 1.4 + d.id * 0.9;
        gx = own.x + Math.cos(orbA) * (own.r + 68);
        gy = own.y + Math.sin(orbA) * (own.r + 68);
      }
    }

    const dx = gx - d.x, dy = gy - d.y, dist = Math.hypot(dx, dy) || 1;
    // Factory minions gardent une petite distance et tirent des mini-balles !
    if (d.kind === 'minion') {
      d.a = Math.atan2(dy, dx);
      const pull = dist > 110 ? 1 : dist < 70 ? -0.4 : 0.2;
      d.vx += (dx / dist) * d.spd * 4.5 * pull * dt;
      d.vy += (dy / dist) * d.spd * 4.5 * pull * dt;
      d.fireCd -= dt;
      if (d.fireCd <= 0 && (controlled || dist < 420)) {
        d.fireCd = Math.max(0.24, 0.55 * Math.pow(0.92, own.stats[6]));
        w.bullets.push({
          id: w.seq++, ownerId: own.id, team: own.team, boss: own.boss, closer: own.closer, kind: 'bullet',
          x: d.x + Math.cos(d.a) * (d.r * 1.4), y: d.y + Math.sin(d.a) * (d.r * 1.4),
          vx: Math.cos(d.a) * (360 + own.stats[3] * 40), vy: Math.sin(d.a) * (360 + own.stats[3] * 40),
          a: d.a, r: 7, hp: 10 + own.stats[4] * 8, maxHp: 10 + own.stats[4] * 8, dmg: 6 + own.stats[5] * 3.5, life: 1.4, maxLife: 1.4,
        });
      }
    } else {
      d.vx += (dx / dist) * d.spd * 5.2 * dt;
      d.vy += (dy / dist) * d.spd * 5.2 * dt;
      d.a = Math.atan2(d.vy, d.vx);
    }

    const fd = Math.exp(-4.0 * dt);
    d.vx *= fd; d.vy *= fd;
    d.x = clamp(d.x + d.vx * dt, d.r, w.W - d.r);
    d.y = clamp(d.y + d.vy * dt, d.r, w.H - d.r);
    if (w.murs.length) resoudreMurCercle(w, d, 0.2);
  }

  // Répulsion légère entre drones du même joueur (évite qu'ils s'empilent)
  for (let i = 0; i < w.drones.length; i++) {
    const a = w.drones[i];
    for (let j = i + 1; j < w.drones.length; j++) {
      const b = w.drones[j];
      if (a.ownerId !== b.ownerId) continue;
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

  // 4. Base Drones (protègent les bases en 2 Teams, 4 Teams, Domination, Mothership)
  for (const bd of w.baseDrones) {
    let cible = null, bestD = 540 * 540;
    for (const o of w.tanks) {
      if (!o.vivant || o.team === bd.team || o.closer) continue;
      const cx = clamp(o.x, bd.base.x, bd.base.x + bd.base.w);
      const cy = clamp(o.y, bd.base.y, bd.base.y + bd.base.h);
      const d2 = hypot2(o.x - cx, o.y - cy);
      if (d2 < 360 * 360 && d2 < bestD) { bestD = d2; cible = o; }
    }
    const gx = cible ? cible.x : bd.base.x + bd.base.w / 2 + Math.cos(w.t * 1.6 + bd.id) * 65;
    const gy = cible ? cible.y : bd.base.y + bd.base.h / 2 + Math.sin(w.t * 1.6 + bd.id) * 65;
    const dx = gx - bd.x, dy = gy - bd.y, dist = Math.hypot(dx, dy) || 1;
    bd.vx += (dx / dist) * 1650 * dt;
    bd.vy += (dy / dist) * 1650 * dt;
    const fd = Math.exp(-3.5 * dt);
    bd.vx *= fd; bd.vy *= fd;
    bd.x += bd.vx * dt; bd.y += bd.vy * dt;
    bd.a = Math.atan2(bd.vy, bd.vx);
    if (cible && hypot2(cible.x - bd.x, cible.y - bd.y) < (cible.r + bd.r) ** 2) {
      infligerDegatsChar(w, cible, 180 * dt, null);
    }
  }

  // 5. Formes (Polygones + Crashers roses du Pentagon Nest)
  for (let i = w.shapes.length - 1; i >= 0; i--) {
    const s = w.shapes[i];
    if (s.hp <= 0) { w.shapes.splice(i, 1); continue; }
    if (s.crasher) {
      let cible = null, bd = 460 * 460;
      for (const o of w.tanks) {
        if (!o.vivant || o.boss || o.closer || o.alpha < 0.25) continue;
        const d2 = hypot2(o.x - s.x, o.y - s.y);
        if (d2 < bd) { bd = d2; cible = o; }
      }
      const defS = SHAPE_DEFS[s.kind];
      if (cible) {
        const dx = cible.x - s.x, dy = cible.y - s.y, d = Math.hypot(dx, dy) || 1;
        s.vx += (dx / d) * defS.spd * 4 * dt;
        s.vy += (dy / d) * defS.spd * 4 * dt;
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
      const fd = Math.exp(-1.2 * dt);
      s.vx *= fd; s.vy *= fd;
    }
    s.x = clamp(s.x + s.vx * dt, s.r, w.W - s.r);
    s.y = clamp(s.y + s.vy * dt, s.r, w.H - s.r);
    if (w.murs.length) resoudreMurCercle(w, s, 0.4);
  }

  // 6. Collisions !
  // 6a. Balles vs Formes
  for (let i = w.bullets.length - 1; i >= 0; i--) {
    const b = w.bullets[i];
    for (let j = w.shapes.length - 1; j >= 0; j--) {
      const s = w.shapes[j];
      const rr = b.r + s.r;
      if (hypot2(b.x - s.x, b.y - s.y) < rr * rr) {
        const take = Math.min(s.hp, b.dmg);
        s.hp -= b.dmg;
        b.hp -= s.dmg;
        s.vx += b.vx * 0.08; s.vy += b.vy * 0.08;
        if (s.hp <= 0) {
          const own = w.tanks.find((t) => t.id === b.ownerId);
          if (own) {
            gagnerXp(w, own, s.xp);
            if (!own.bot) pushSfx(w, s.green ? 'lvl' : 'pop', s.x, s.y, s.r);
          }
          w.shapes.splice(j, 1);
        }
        if (b.hp <= 0) { w.bullets.splice(i, 1); break; }
      }
    }
  }

  // 6b. Balles vs Chars
  for (let i = w.bullets.length - 1; i >= 0; i--) {
    const b = w.bullets[i];
    for (const e of w.tanks) {
      if (!e.vivant || e.id === b.ownerId) continue;
      if (b.closer && e.closer) continue;
      if (b.boss && e.boss) continue;
      if (b.team >= 0 && e.team >= 0 && b.team === e.team) continue;
      const rr = b.r + e.r;
      if (hypot2(b.x - e.x, b.y - e.y) < rr * rr) {
        const dmg = b.dmg;
        b.hp -= bodyDmgDe(e) * 0.45;
        if (!TANKS[e.tank].immobile) {
          const kb = (TANKS[e.tank].kbResist != null ? TANKS[e.tank].kbResist : 1) * 0.16;
          e.vx += b.vx * kb; e.vy += b.vy * kb;
        }
        infligerDegatsChar(w, e, dmg, b.ownerId);
        if (b.hp <= 0) { w.bullets.splice(i, 1); break; }
      }
    }
  }

  // 6c. Balles vs Balles ennemies (clash authentique Diep.io !)
  for (let i = w.bullets.length - 1; i >= 0; i--) {
    const a = w.bullets[i];
    if (!a || a.hp <= 0) continue;
    for (let j = i - 1; j >= 0; j--) {
      const b = w.bullets[j];
      if (!b || b.hp <= 0 || a.ownerId === b.ownerId) continue;
      if (a.team >= 0 && b.team >= 0 && a.team === b.team) continue;
      const rr = a.r + b.r;
      if (hypot2(a.x - b.x, a.y - b.y) < rr * rr) {
        const da = a.dmg, db = b.dmg;
        a.hp -= db; b.hp -= da;
        if (b.hp <= 0) w.bullets.splice(j, 1);
        if (a.hp <= 0) { w.bullets.splice(i, 1); break; }
      }
    }
  }

  // 6d. Drones vs Formes, Chars et Balles
  for (let i = w.drones.length - 1; i >= 0; i--) {
    const d = w.drones[i];
    if (!d || d.hp <= 0) continue;
    const own = w.tanks.find((t) => t.id === d.ownerId);
    // Drones vs Formes
    for (let j = w.shapes.length - 1; j >= 0; j--) {
      const s = w.shapes[j];
      const rr = d.r + s.r;
      if (hypot2(d.x - s.x, d.y - s.y) < rr * rr) {
        // Necromancer : un sunchip qui détruit un carré jaune le convertit !
        s.hp -= d.dmg;
        d.hp -= s.dmg * 0.65;
        if (s.hp <= 0) {
          if (own) {
            if (TANKS[own.tank].necro && s.kind === 'square' && compterDronesDe(w, own.id) < capDronesDe(own)) {
              convertirCarreNecro(w, own, s);
            } else {
              gagnerXp(w, own, s.xp);
            }
          }
          w.shapes.splice(j, 1);
        }
        if (d.hp <= 0) { w.drones.splice(i, 1); break; }
      }
    }
    if (!w.drones[i] || d.hp <= 0) continue;
    // Drones vs Chars ennemis
    for (const e of w.tanks) {
      if (!e.vivant || e.id === d.ownerId) continue;
      if (d.team >= 0 && e.team >= 0 && d.team === e.team) continue;
      if (d.boss && e.boss) continue;
      const rr = d.r + e.r;
      if (hypot2(d.x - e.x, d.y - e.y) < rr * rr) {
        infligerDegatsChar(w, e, d.dmg, d.ownerId);
        d.hp -= bodyDmgDe(e) * 0.5;
        if (d.hp <= 0) { w.drones.splice(i, 1); break; }
      }
    }
    if (!w.drones[i] || d.hp <= 0) continue;
    // Drones vs Balles ennemies
    for (let j = w.bullets.length - 1; j >= 0; j--) {
      const b = w.bullets[j];
      if (b.ownerId === d.ownerId || (b.team >= 0 && d.team >= 0 && b.team === d.team)) continue;
      const rr = d.r + b.r;
      if (hypot2(d.x - b.x, d.y - b.y) < rr * rr) {
        d.hp -= b.dmg; b.hp -= d.dmg;
        if (b.hp <= 0) w.bullets.splice(j, 1);
        if (d.hp <= 0) { w.drones.splice(i, 1); break; }
      }
    }
  }

  // 6e. Chars vs Formes (corps à corps + conversion Necromancer !)
  for (const e of w.tanks) {
    if (!e.vivant) continue;
    const isNecro = !!TANKS[e.tank].necro;
    for (let j = w.shapes.length - 1; j >= 0; j--) {
      const s = w.shapes[j];
      const rr = e.r + s.r;
      const dx = e.x - s.x, dy = e.y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr) {
        if (isNecro && s.kind === 'square' && compterDronesDe(w, e.id) < capDronesDe(e)) {
          convertirCarreNecro(w, e, s);
          w.shapes.splice(j, 1);
          continue;
        }
        const d = Math.sqrt(d2) || 1;
        const nx = dx / d, ny = dy / d;
        const sep = (rr - d) * 0.5;
        if (!TANKS[e.tank].immobile) { e.x += nx * sep; e.y += ny * sep; }
        s.x -= nx * sep; s.y -= ny * sep;
        s.vx -= nx * 160; s.vy -= ny * 160;
        s.hp -= bodyDmgDe(e);
        infligerDegatsChar(w, e, s.dmg, null);
        if (s.hp <= 0) {
          gagnerXp(w, e, s.xp);
          if (!e.bot) pushSfx(w, 'pop', s.x, s.y, s.r);
          w.shapes.splice(j, 1);
        }
      }
    }
  }

  // 6f. Chars vs Chars (corps-à-corps, Spike/Smasher/Landmine/Booster ramming, Mothership clash !)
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
        const sep = (rr - d) * 0.52;
        if (!TANKS[a.tank].immobile) { a.x -= nx * sep; a.y -= ny * sep; }
        if (!TANKS[b.tank].immobile) { b.x += nx * sep; b.y += ny * sep; }
        if (!sontAllies(a, b)) {
          const kbA = (TANKS[a.tank].kbResist != null ? TANKS[a.tank].kbResist : 1) * 180;
          const kbB = (TANKS[b.tank].kbResist != null ? TANKS[b.tank].kbResist : 1) * 180;
          if (!TANKS[a.tank].immobile) { a.vx -= nx * kbA; a.vy -= ny * kbA; }
          if (!TANKS[b.tank].immobile) { b.vx += nx * kbB; b.vy += ny * kbB; }
          const mult = (a.mothership && b.mothership) ? 5.5 : 1;
          const dmgA = bodyDmgDe(a) * mult, dmgB = bodyDmgDe(b) * mult;
          infligerDegatsChar(w, b, dmgA, a.id);
          infligerDegatsChar(w, a, dmgB, b.id);
        }
      }
    }
  }

  // 7. Maintenir la densité des polygones
  if (w.shapes.length < w.shapeCap) peuplerFormes(w, w.shapeCap);
  return false;
}

function convertirCarreNecro(w, own, s) {
  const bSpd = (330 + own.stats[3] * 42) * 0.72;
  const bPen = (12 + own.stats[4] * 11) * 1.45;
  const bDmg = (7 + own.stats[5] * 4.5) * 0.88;
  w.drones.push({
    id: w.seq++,
    ownerId: own.id,
    team: own.team,
    boss: false,
    closer: false,
    kind: 'sunchip',
    auto: false,
    x: s.x, y: s.y, vx: 0, vy: 0, a: s.a,
    r: 14, hp: bPen, maxHp: bPen, dmg: bDmg, spd: bSpd, life: 999,
  });
}

// ---------- Classements ----------
export function classement(w) {
  return w.tanks
    .filter((t) => !t.boss && !t.closer && !t.dominator)
    .slice()
    .sort((a, b) => (b.score - a.score) || (b.kills - a.kills) || (a.id - b.id));
}

export function classementFinal(w) {
  return w.tanks
    .filter((t) => !t.boss && !t.closer && !t.dominator)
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

// ---------- Sérialisation légère pour le réseau (Online sans télé) ----------
export function paquetMonde(w) {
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
      e.invinc > 0 ? 1 : 0, e.boss ? 1 : e.closer ? 2 : e.dominator ? 3 : e.mothership ? 4 : 0,
      Math.round(e.predOff.x), Math.round(e.predOff.y),
      e.turrets.length ? e.turrets.map((t) => Math.round(t.a * 100) / 100) : 0,
    ]),
    sh: w.shapes.map((s) => [s.id, s.kind, Math.round(s.x), Math.round(s.y), Math.round(s.a * 10) / 10, Math.round(s.hp), s.maxHp]),
    bu: w.bullets.map((b) => [b.id, b.ownerId, b.team, b.kind, Math.round(b.x), Math.round(b.y), Math.round(b.a * 10) / 10, Math.round(b.r), b.boss ? 1 : b.closer ? 2 : 0]),
    dr: w.drones.map((d) => [d.id, d.ownerId, d.team, d.kind, Math.round(d.x), Math.round(d.y), Math.round(d.a * 10) / 10, Math.round(d.r), d.boss ? 1 : 0]),
    bd: w.baseDrones.map((d) => [d.team, Math.round(d.x), Math.round(d.y), Math.round(d.a * 10) / 10]),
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

// Reconstitution & interpolation côté téléphone distant (Online sans télé)
export function mondeDistant(carte) {
  const m = {
    mode: carte.mode,
    nbTeams: carte.nbTeams,
    W: carte.W, H: carte.H,
    bases: carte.bases || [],
    murs: carte.murs || [],
    nest: carte.nest || { x: carte.W / 2, y: carte.H / 2, r: 420 },
    breakout: carte.breakoutN ? genererBreakout(carte.W, carte.H, carte.nbTeams) : null,
    t: 0, safePad: 0, phase: 'play', annonces: [],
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
          boss: t[15] === 1, closer: t[15] === 2, dominator: t[15] === 3, mothership: t[15] === 4,
          predOff: { x: t[16] || 0, y: t[17] || 0 },
          turrets: Array.isArray(t[18]) ? t[18].map((a) => ({ a, recoil: 0 })) : [],
          recoil: [], vivant: true,
        };
        nextMap.set(id, { x: obj.x, y: obj.y, a: obj.a });
        return obj;
      });
      prevMap = nextMap;
      m._recvT = nowSec;
      m._recvDt = dtRecv;
      m.shapes = (p.sh || []).map((s) => {
        const def = SHAPE_DEFS[s[1]] || SHAPE_DEFS.square;
        return { id: s[0], kind: s[1], x: s[2], y: s[3], a: s[4], hp: s[5], maxHp: s[6], r: def.r, green: !!def.green, crasher: !!def.crasher };
      });
      m.bullets = (p.bu || []).map((b) => ({
        id: b[0], ownerId: b[1], team: b[2], kind: b[3], x: b[4], y: b[5], a: b[6], r: b[7],
        boss: b[8] === 1, closer: b[8] === 2, spin: p.t * 7.5,
      }));
      m.drones = (p.dr || []).map((d) => ({
        id: d[0], ownerId: d[1], team: d[2], kind: d[3], x: d[4], y: d[5], a: d[6], r: d[7], boss: d[8] === 1,
      }));
      m.baseDrones = (p.bd || []).map((d) => ({ team: d[0], x: d[1], y: d[2], a: d[3], r: 13 }));
      if (p.bk && m.breakout) {
        for (let i = 0; i < m.breakout.tiles.length && i < p.bk.length; i++) m.breakout.tiles[i].team = p.bk[i];
      }
    },
  };
}
