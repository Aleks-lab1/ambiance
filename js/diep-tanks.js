// Diep.io : catalogue complet des 49 classes de l'arbre officiel (niv. 1 -> 15 -> 30 -> 45, Glider inclus)
// et des 5 classes spéciales Sandbox / modes (Arena Closer, Dominators ×3, Mothership).
// Aucune dépendance DOM : partagé entre js/diep-core.js (physique) et js/diep-art.js (rendu Canvas 2D).
// Valeurs relues sur ABCxFF/diepindepth (extras/tankdefs.json, décembre 2026, lot 2.6) : champ de vision = 1 / fieldFactor,
// durée de vie des projectiles = multiplicateur officiel × 3 s (la durée de base, 3 s, n'est pas dans la source : « à nous »).
// Écarts connus qui restent : docs/diep/SPEC.md, « Valeurs sourcées et valeurs à nous ».

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Helpers de construction de canons (dimensions en multiples du rayon du char R = 1).
const B = (o = {}) => ({
  a: 0, l: 1.85, w: 0.84, off: 0, delay: 0,
  reload: 1, dmg: 1, pen: 1, spd: 1, size: 0, recoil: 1, spread: 0.04, life: 3.0,
  type: 'bullet', shape: 'rect', auto: false, max: 0, back: false,
  ...o,
});
const TR = (o = {}) => B({
  l: 1.55, w: 0.92, reload: 1.53, dmg: 1.2, pen: 1.5, spd: 2.0, size: 0.54,
  recoil: 1.0, spread: 0.08, life: 24, type: 'trap', shape: 'trap', ...o,
});
const DR = (o = {}) => B({
  l: 1.48, w: 1.02, reload: 6.0, dmg: 0.7, pen: 2.0, spd: 0.8, size: 0.44,
  recoil: 1.0, spread: 0.12, life: 999, type: 'drone', shape: 'drone', max: 8, ...o,
});
const TURRET = (o = {}) => ({
  dist: 0, a: 0, w: 0.56, l: 1.35, size: 0.42, reload: 1.0, dmg: 0.3, pen: 1.0, spd: 1.2,
  range: 640, controlled: false, ...o,
});

// Noms français des 8 statistiques (ordre officiel touches 1 à 8).
export const STATS_INFO = [
  { id: 'regen', nom: 'Régén. vie', court: 'Régén.', couleur: '#e8a87c' },
  { id: 'hp', nom: 'Vie max', court: 'Vie max', couleur: '#ec6cf0' },
  { id: 'body', nom: 'Dégâts corps', court: 'Corps', couleur: '#9a6cf0' },
  { id: 'bspd', nom: 'Vitesse balles', court: 'Vit. balles', couleur: '#6cbcf0' },
  { id: 'bpen', nom: 'Pénétration', court: 'Pénétr.', couleur: '#f0df6c' },
  { id: 'bdmg', nom: 'Dégâts balles', court: 'Dég. balles', couleur: '#f06c6c' },
  { id: 'reload', nom: 'Cadence', court: 'Cadence', couleur: '#85f06c' },
  { id: 'spd', nom: 'Vitesse', court: 'Vitesse', couleur: '#6cf0e8' },
];

// Les 3 stats « de projectile » (touches 4, 5, 6) changent de nom selon l'arme du char (demande de l'utilisateur, 21 décembre
// 2026 : « à la place de Vitesse balles tu mets Vitesse drones »). Ce sont les mêmes stats : seul le mot change. Comme dans le vrai
// Diep.io, la pénétration d'un drone ou d'un piège est sa santé.
const NOMS_ARME = {
  balles: ['Vitesse balles', 'Pénétration', 'Dégâts balles'],
  drones: ['Vitesse drones', 'Santé drones', 'Dégâts drones'],
  pieges: ['Vitesse pièges', 'Santé pièges', 'Dégâts pièges'],
  minions: ['Vitesse minions', 'Santé minions', 'Dégâts minions'],
};

/** L'arme principale d'un char : celle de son premier canon qui tire (les canons « visual » ne comptent pas). */
export function familleArme(tankDef) {
  const def = tankDef || {};
  const b = (def.barrels || []).find((x) => x.shape !== 'visual');
  if (!b) return def.necro ? 'drones' : 'balles';   // le Necromancer n'a que des canons décoratifs : ses drones viennent des carrés
  if (b.type === 'minion') return 'minions';
  if (b.type === 'drone' || b.type === 'sunchip' || b.type === 'swarm') return 'drones';
  if (b.type === 'trap') return 'pieges';
  return 'balles';
}

/** Les noms (en français) des 8 statistiques pour cette classe, dans l'ordre des touches 1 à 8. */
export function nomsStats(tankDef) {
  const [vit, pen, deg] = NOMS_ARME[familleArme(tankDef)];
  return STATS_INFO.map((st, i) => (i === 3 ? vit : i === 4 ? pen : i === 5 ? deg : st.nom));
}

// Courbe d'XP exacte de Diep.io (niveau 1 = 0 -> niveau 45 = 23 536 XP).
export const XP_NIVEAU = [
  0, 4, 13, 28, 50, 78, 113, 157, 211, 275,
  350, 437, 538, 651, 783, 934, 1105, 1297, 1512, 1753,
  2021, 2318, 2645, 3005, 3398, 3826, 4291, 4795, 5340, 5928,
  6561, 7241, 7970, 8750, 9585, 10477, 11429, 12444, 13525, 14675,
  15897, 17194, 18569, 20025, 23536,
];
export const NIV_MAX = 45;
export const XP_MAX = XP_NIVEAU[NIV_MAX - 1];

// Niveaux qui octroient un point de statistique (33 points au total au niv. 45).
export function pointsPourNiveau(niv) {
  const n = Math.max(1, Math.min(NIV_MAX, niv | 0));
  if (n <= 28) return n - 1;
  return 27 + Math.floor((n - 27) / 3);
}

export function niveauPourXp(xp) {
  let lo = 1, hi = NIV_MAX;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (xp >= XP_NIVEAU[mid - 1]) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// Plafond par statistique selon la classe.
export function maxStatDe(tankDef, idx) {
  if (tankDef.statMax) return tankDef.statMax[idx];
  return 7;
}

// ---------- Définition des 54 classes officielles (49 arbre + 5 spéciales) ----------
const RAW_TANKS = {
  // ===== TIER 0 (Niv. 1) =====
  tank: {
    name: 'Tank', tier: 0, fov: 1.0,
    upgrades: [
      { id: 'twin', lvl: 15 },
      { id: 'sniper', lvl: 15 },
      { id: 'machine_gun', lvl: 15 },
      { id: 'flank_guard', lvl: 15 },
      { id: 'smasher', lvl: 30 },
    ],
    barrels: [B()],
  },

  // ===== TIER 1 (Niv. 15) =====
  twin: {
    name: 'Twin', tier: 1, fov: 1.0,
    upgrades: [
      { id: 'triple_shot', lvl: 30 },
      { id: 'quad_tank', lvl: 30 },
      { id: 'twin_flank', lvl: 30 },
    ],
    barrels: [
      B({ l: 1.85, w: 0.78, off: -0.44, delay: 0, dmg: 0.65, pen: 1.0, recoil: 0.75 }),
      B({ l: 1.85, w: 0.78, off: 0.44, delay: 0.5, dmg: 0.65, pen: 1.0, recoil: 0.75 }),
    ],
  },
  sniper: {
    name: 'Sniper', tier: 1, fov: 1.111,
    upgrades: [
      { id: 'assassin', lvl: 30 },
      { id: 'overseer', lvl: 30 },
      { id: 'hunter', lvl: 30 },
      { id: 'trapper', lvl: 30 },
    ],
    barrels: [B({ l: 2.32, w: 0.84, reload: 1.5, dmg: 1.0, pen: 1.0, spd: 1.5, spread: 0.012, recoil: 3.0 })],
  },
  machine_gun: {
    name: 'Machine Gun', tier: 1, fov: 1.0,
    upgrades: [
      { id: 'destroyer', lvl: 30 },
      { id: 'gunner', lvl: 30 },
      { id: 'sprayer', lvl: 45 },
    ],
    barrels: [B({ l: 1.85, w: 1.06, reload: 0.5, dmg: 0.7, pen: 1.0, spd: 1.0, spread: 0.28, recoil: 1.0, shape: 'mg' })],
  },
  flank_guard: {
    name: 'Flank Guard', tier: 1, fov: 1.0,
    upgrades: [
      { id: 'tri_angle', lvl: 30 },
      { id: 'quad_tank', lvl: 30 },
      { id: 'twin_flank', lvl: 30 },
      { id: 'auto_3', lvl: 30 },
    ],
    barrels: [
      B({ a: 0, l: 1.85, w: 0.84, delay: 0, dmg: 1.0, pen: 1.0, recoil: 1.0 }),
      B({ a: Math.PI, l: 1.55, w: 0.84, delay: 0, dmg: 1.0, pen: 1.0, recoil: 1.0 }),
    ],
  },

  // ===== TIER 2 (Niv. 30) =====
  smasher: {
    name: 'Smasher', tier: 2, fov: 1.111, body: 'smasher',
    hpMult: 1.0, bodyDmgMult: 1.0, speedMult: 1.0, kbResist: 0.85,
    statMax: [10, 10, 10, 0, 0, 0, 0, 10],
    upgrades: [
      { id: 'landmine', lvl: 45 },
      { id: 'auto_smasher', lvl: 45 },
      { id: 'spike', lvl: 45 },
    ],
    barrels: [],
  },
  triple_shot: {
    name: 'Triple Shot', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'triplet', lvl: 45 },
      { id: 'penta_shot', lvl: 45 },
      { id: 'spread_shot', lvl: 45 },
    ],
    barrels: [
      B({ a: -45 * DEG, l: 1.82, w: 0.78, dmg: 0.7, pen: 1.0, recoil: 1.0 }),
      B({ a: 0, l: 1.88, w: 0.78, dmg: 0.7, pen: 1.0, recoil: 1.0 }),
      B({ a: 45 * DEG, l: 1.82, w: 0.78, dmg: 0.7, pen: 1.0, recoil: 1.0 }),
    ],
  },
  quad_tank: {
    name: 'Quad Tank', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'octo_tank', lvl: 45 },
      { id: 'auto_5', lvl: 45 },
    ],
    barrels: [0, 1, 2, 3].map((k) => B({ a: k * Math.PI / 2, l: 1.78, w: 0.8, dmg: 0.75, pen: 1.0, recoil: 1.0 })),
  },
  twin_flank: {
    name: 'Twin Flank', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'triple_twin', lvl: 45 },
      { id: 'battleship', lvl: 45 },
    ],
    barrels: [
      B({ a: 0, l: 1.82, w: 0.76, off: -0.42, delay: 0, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
      B({ a: 0, l: 1.82, w: 0.76, off: 0.42, delay: 0.5, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
      B({ a: Math.PI, l: 1.82, w: 0.76, off: -0.42, delay: 0, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
      B({ a: Math.PI, l: 1.82, w: 0.76, off: 0.42, delay: 0.5, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
    ],
  },
  assassin: {
    name: 'Assassin', tier: 2, fov: 1.25,
    upgrades: [
      { id: 'ranger', lvl: 45 },
      { id: 'stalker', lvl: 45 },
    ],
    barrels: [B({ l: 2.6, w: 0.84, reload: 2.0, dmg: 1.0, pen: 1.0, spd: 1.5, spread: 0.008, recoil: 3.0, life: 3.0 })],
  },
  overseer: {
    name: 'Overseer', tier: 2, fov: 1.111, droneCap: 8, droneType: 'drone',
    upgrades: [
      { id: 'overlord', lvl: 45 },
      { id: 'necromancer', lvl: 45 },
      { id: 'manager', lvl: 45 },
      { id: 'overtrapper', lvl: 45 },
      { id: 'battleship', lvl: 45 },
      { id: 'factory', lvl: 45 },
    ],
    barrels: [
      DR({ a: Math.PI / 2, delay: 0 }),
      DR({ a: -Math.PI / 2, delay: 0.5 }),
    ],
  },
  hunter: {
    name: 'Hunter', tier: 2, fov: 1.176,
    upgrades: [
      { id: 'predator', lvl: 45 },
      { id: 'streamliner', lvl: 45 },
    ],
    barrels: [
      B({ l: 2.38, w: 0.74, delay: 0, reload: 2.53, dmg: 0.75, pen: 1.0, spd: 1.4, size: 0.36, spread: 0.015, recoil: 0.3 }),
      B({ l: 2.02, w: 0.96, delay: 0.08, reload: 2.53, dmg: 0.75, pen: 1.0, spd: 1.4, size: 0.48, spread: 0.012, recoil: 0.3 }),
    ],
  },
  trapper: {
    name: 'Trapper', tier: 2, fov: 1.111,
    upgrades: [
      { id: 'tri_trapper', lvl: 45 },
      { id: 'gunner_trapper', lvl: 45 },
      { id: 'overtrapper', lvl: 45 },
      { id: 'mega_trapper', lvl: 45 },
      { id: 'auto_trapper', lvl: 45 },
    ],
    barrels: [TR()],
  },
  destroyer: {
    name: 'Destroyer', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'hybrid', lvl: 45 },
      { id: 'annihilator', lvl: 45 },
      { id: 'skimmer', lvl: 45 },
      { id: 'rocketeer', lvl: 45 },
      { id: 'glider', lvl: 45 },
    ],
    barrels: [B({ l: 1.9, w: 1.42, reload: 4.0, dmg: 3.0, pen: 2.0, spd: 0.75, size: 0.84, spread: 0.018, recoil: 15.0, life: 3.0 })],
  },
  gunner: {
    name: 'Gunner', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'auto_gunner', lvl: 45 },
      { id: 'gunner_trapper', lvl: 45 },
      { id: 'streamliner', lvl: 45 },
    ],
    barrels: [
      B({ l: 1.56, w: 0.42, off: -0.62, delay: 0.0, reload: 1.0, dmg: 0.5, pen: 0.5, spd: 1.1, size: 0.24, spread: 0.05, recoil: 0.2 }),
      B({ l: 1.56, w: 0.42, off: 0.62, delay: 0.5, reload: 1.0, dmg: 0.5, pen: 0.5, spd: 1.1, size: 0.24, spread: 0.05, recoil: 0.2 }),
      B({ l: 1.88, w: 0.42, off: -0.28, delay: 0.25, reload: 1.0, dmg: 0.5, pen: 0.5, spd: 1.1, size: 0.24, spread: 0.05, recoil: 0.2 }),
      B({ l: 1.88, w: 0.42, off: 0.28, delay: 0.75, reload: 1.0, dmg: 0.5, pen: 0.5, spd: 1.1, size: 0.24, spread: 0.05, recoil: 0.2 }),
    ],
  },
  tri_angle: {
    name: 'Tri-Angle', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'booster', lvl: 45 },
      { id: 'fighter', lvl: 45 },
    ],
    barrels: [
      B({ a: 0, l: 1.88, w: 0.84, delay: 0, dmg: 1.0, pen: 1.0, recoil: 0.2 }),
      B({ a: 150 * DEG, l: 1.58, w: 0.78, delay: 0.5, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
      B({ a: -150 * DEG, l: 1.58, w: 0.78, delay: 0.5, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
    ],
  },
  auto_3: {
    name: 'Auto 3', tier: 2, fov: 1.0,
    upgrades: [
      { id: 'auto_5', lvl: 45 },
      { id: 'auto_gunner', lvl: 45 },
    ],
    barrels: [],
    turrets: [0, 1, 2].map((k) => TURRET({ dist: 0.76, a: k * TAU / 3, reload: 1.0, dmg: 0.5, pen: 1.0, spd: 1.2, controlled: true })),
  },

  // ===== TIER 3 (Niv. 45 — toutes les 32 classes finales !) =====
  triplet: {
    name: 'Triplet', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ l: 1.72, w: 0.74, off: -0.46, delay: 0.5, dmg: 0.6, pen: 0.7, recoil: 0.5, back: true }),
      B({ l: 1.72, w: 0.74, off: 0.46, delay: 0.5, dmg: 0.6, pen: 0.7, recoil: 0.5, back: true }),
      B({ l: 1.98, w: 0.78, off: 0, delay: 0, dmg: 0.6, pen: 0.7, recoil: 0.5 }),
    ],
  },
  penta_shot: {
    name: 'Penta Shot', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ a: -45 * DEG, l: 1.54, w: 0.74, delay: 0.4, dmg: 0.6, pen: 1.0, recoil: 0.7, back: true }),
      B({ a: 45 * DEG, l: 1.54, w: 0.74, delay: 0.4, dmg: 0.6, pen: 1.0, recoil: 0.7, back: true }),
      B({ a: -22.5 * DEG, l: 1.78, w: 0.76, delay: 0.2, dmg: 0.6, pen: 1.0, recoil: 0.7, back: true }),
      B({ a: 22.5 * DEG, l: 1.78, w: 0.76, delay: 0.2, dmg: 0.6, pen: 1.0, recoil: 0.7, back: true }),
      B({ a: 0, l: 2.02, w: 0.8, delay: 0, dmg: 0.6, pen: 1.0, recoil: 0.7 }),
    ],
  },
  spread_shot: {
    name: 'Spread Shot', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      ...[-75, 75, -60, 60, -45, 45, -30, 30, -15, 15].map((deg, idx) => {
        const tierIdx = Math.floor(idx / 2); // 0 (ext) -> 4 (proche)
        return B({
          a: deg * DEG, l: 1.24 + tierIdx * 0.14, w: 0.5,
          delay: (5 - tierIdx) * 0.06, reload: 2.0,
          dmg: 0.55, pen: 1.0, spd: 1.0, size: 0.34, recoil: 0.1, back: true,
        });
      }),
      B({ a: 0, l: 1.98, w: 0.82, delay: 0, reload: 2.0, dmg: 1.0, pen: 1.0, spd: 1.0, recoil: 0.1 }),
    ],
  },
  octo_tank: {
    name: 'Octo Tank', tier: 3, fov: 1.0, upgrades: [],
    barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => B({
      a: k * Math.PI / 4, l: 1.78, w: 0.78, delay: (k % 2) * 0.5,
      dmg: 0.65, pen: 1.0, recoil: 1.0,
    })),
  },
  auto_5: {
    name: 'Auto 5', tier: 3, fov: 1.0, upgrades: [],
    barrels: [],
    turrets: [0, 1, 2, 3, 4].map((k) => TURRET({ dist: 0.78, a: k * TAU / 5, reload: 1.0, dmg: 0.4, pen: 1.0, spd: 1.2, controlled: true })),
  },
  triple_twin: {
    name: 'Triple Twin', tier: 3, fov: 1.0, upgrades: [],
    barrels: [0, 1, 2].flatMap((k) => [
      B({ a: k * TAU / 3, l: 1.82, w: 0.74, off: -0.42, delay: 0, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
      B({ a: k * TAU / 3, l: 1.82, w: 0.74, off: 0.42, delay: 0.5, dmg: 0.6, pen: 0.9, recoil: 0.75 }),
    ]),
  },
  battleship: {
    name: 'Battleship', tier: 3, fov: 1.111, droneCap: 36, droneType: 'swarm', upgrades: [],
    barrels: [
      B({ a: Math.PI / 2, l: 1.48, w: 0.68, off: -0.4, delay: 0, reload: 1.0, dmg: 0.15, pen: 1.0, spd: 1.2, size: 0.24, recoil: 0, life: 4.2, type: 'swarm', shape: 'drone', auto: false }),
      B({ a: Math.PI / 2, l: 1.48, w: 0.68, off: 0.4, delay: 0.5, reload: 1.0, dmg: 0.15, pen: 1.0, spd: 1.2, size: 0.24, recoil: 0, life: 4.2, type: 'swarm', shape: 'drone', auto: true }),
      B({ a: -Math.PI / 2, l: 1.48, w: 0.68, off: -0.4, delay: 0.25, reload: 1.0, dmg: 0.15, pen: 1.0, spd: 1.2, size: 0.24, recoil: 0, life: 4.2, type: 'swarm', shape: 'drone', auto: false }),
      B({ a: -Math.PI / 2, l: 1.48, w: 0.68, off: 0.4, delay: 0.75, reload: 1.0, dmg: 0.15, pen: 1.0, spd: 1.2, size: 0.24, recoil: 0, life: 4.2, type: 'swarm', shape: 'drone', auto: true }),
    ],
  },
  ranger: {
    name: 'Ranger', tier: 3, fov: 1.431, upgrades: [],
    barrels: [
      B({ l: 2.75, w: 0.84, reload: 2.0, dmg: 1.0, pen: 1.0, spd: 1.5, spread: 0.005, recoil: 3.0, life: 3.0 }),
      B({ l: 1.15, w: 1.24, shape: 'visual' }),
    ],
  },
  stalker: {
    name: 'Stalker', tier: 3, fov: 1.25, invis: { fade: 2.0 }, upgrades: [],
    barrels: [
      B({ l: 2.62, w: 0.84, reload: 2.0, dmg: 1.0, pen: 1.0, spd: 1.5, spread: 0.005, recoil: 3.0, life: 3.0, shape: 'mg' }),
    ],
  },
  overlord: {
    name: 'Overlord', tier: 3, fov: 1.111, droneCap: 8, droneType: 'drone', upgrades: [],
    barrels: [0, 1, 2, 3].map((k) => DR({ a: k * Math.PI / 2, delay: (k % 2) * 0.5, reload: 6.0 })),
  },
  necromancer: {
    name: 'Necromancer', tier: 3, fov: 1.111, body: 'square', droneCap: 22, droneType: 'sunchip', necro: true, upgrades: [],
    barrels: [
      DR({ a: Math.PI / 2, shape: 'visual' }),
      DR({ a: -Math.PI / 2, shape: 'visual' }),
    ],
  },
  manager: {
    name: 'Manager', tier: 3, fov: 1.111, droneCap: 8, droneType: 'drone', invis: { fade: 1.6 }, upgrades: [],
    barrels: [DR({ a: 0, reload: 3.0 })],
  },
  overtrapper: {
    name: 'Overtrapper', tier: 3, fov: 1.111, droneCap: 4, droneType: 'drone', upgrades: [],
    barrels: [
      TR({ a: 0 }),
      DR({ a: 120 * DEG, reload: 6.0, spd: 1.0, auto: true, max: 4 }),
      DR({ a: -120 * DEG, reload: 6.0, spd: 1.0, auto: false, max: 4 }),
    ],
  },
  factory: {
    name: 'Factory', tier: 3, fov: 1.111, body: 'square', droneCap: 6, droneType: 'minion', upgrades: [],
    barrels: [DR({ a: 0, w: 1.18, l: 1.55, reload: 3.0, dmg: 0.7, pen: 4.0, spd: 0.56, size: 0.64, recoil: 0.3, type: 'minion', max: 6 })],
  },
  predator: {
    name: 'Predator', tier: 3, fov: 1.176, predatorZoom: true, upgrades: [],
    barrels: [
      B({ l: 2.42, w: 0.64, delay: 0.0, reload: 3.0, dmg: 0.75, pen: 1.0, spd: 1.4, size: 0.34, spread: 0.012, recoil: 0.3 }),
      B({ l: 2.12, w: 0.86, delay: 0.07, reload: 3.0, dmg: 0.75, pen: 1.0, spd: 1.4, size: 0.45, spread: 0.012, recoil: 0.3 }),
      B({ l: 1.82, w: 1.08, delay: 0.14, reload: 3.0, dmg: 0.75, pen: 1.0, spd: 1.4, size: 0.56, spread: 0.012, recoil: 0.3 }),
    ],
  },
  streamliner: {
    name: 'Streamliner', tier: 3, fov: 1.176, upgrades: [],
    barrels: [0, 1, 2, 3, 4].map((k) => B({
      l: 2.42 - k * 0.22, w: 0.68, delay: k * 0.2, reload: 1.0,
      dmg: 0.2, pen: 1.0, spd: 1.25, size: 0.32, spread: 0.022, recoil: 0.2, life: 2.4,
    })),
  },
  tri_trapper: {
    name: 'Tri-Trapper', tier: 3, fov: 1.111, upgrades: [],
    barrels: [0, 1, 2].map((k) => TR({ a: k * TAU / 3, reload: 1.53, dmg: 0.96, life: 9.6 })),
  },
  gunner_trapper: {
    name: 'Gunner Trapper', tier: 3, fov: 1.111, upgrades: [],
    barrels: [
      B({ a: 0, l: 1.92, w: 0.46, off: -0.34, delay: 0, reload: 1.0, dmg: 0.5, pen: 1.0, spd: 1.0, size: 0.24, recoil: 0.5 }),
      B({ a: 0, l: 1.92, w: 0.46, off: 0.34, delay: 0.5, reload: 1.0, dmg: 0.5, pen: 1.0, spd: 1.0, size: 0.24, recoil: 0.5 }),
      TR({ a: Math.PI, l: 1.65, w: 1.08, reload: 3.0, dmg: 1.2, pen: 1.8, recoil: 1.2 }),
    ],
  },
  mega_trapper: {
    name: 'Mega Trapper', tier: 3, fov: 1.111, upgrades: [],
    barrels: [TR({ l: 1.7, w: 1.42, reload: 3.33, dmg: 1.8, pen: 2.25, spd: 2.5, size: 0.85, recoil: 2.0, life: 24 })],
  },
  auto_trapper: {
    name: 'Auto Trapper', tier: 3, fov: 1.111, upgrades: [],
    barrels: [TR()],
    turrets: [TURRET({ dist: 0, reload: 1.0, dmg: 0.3, pen: 1.0, spd: 1.2 })],
  },
  hybrid: {
    name: 'Hybrid', tier: 3, fov: 1.0, droneCap: 2, droneType: 'drone', upgrades: [],
    barrels: [
      B({ a: 0, l: 1.92, w: 1.44, reload: 4.0, dmg: 3.0, pen: 2.0, spd: 0.75, size: 0.84, spread: 0.018, recoil: 15.0, life: 3.0 }),
      DR({ a: Math.PI, reload: 6.0, spd: 0.6, dmg: 0.7, pen: 1.4, auto: true, max: 2 }),
    ],
  },
  annihilator: {
    name: 'Annihilator', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ a: 0, l: 1.95, w: 1.72, reload: 4.0, dmg: 3.0, pen: 2.0, spd: 0.75, size: 1.1, spread: 0.015, recoil: 17.0, life: 3.0 }),
    ],
  },
  skimmer: {
    name: 'Skimmer', tier: 3, fov: 1.111, upgrades: [],
    barrels: [
      B({ l: 1.95, w: 1.38, reload: 4.0, dmg: 1.0, pen: 4.0, spd: 0.55, size: 0.74, recoil: 3.0, life: 3.9, type: 'skimmer' }),
      B({ l: 1.35, w: 1.56, shape: 'visual' }),
    ],
  },
  rocketeer: {
    name: 'Rocketeer', tier: 3, fov: 1.111, upgrades: [],
    barrels: [
      B({ l: 1.95, w: 1.24, reload: 4.0, dmg: 1.0, pen: 5.0, spd: 0.3, size: 0.66, recoil: 3.0, life: 3.0, type: 'rocketeer', shape: 'skimmer' }),
      B({ l: 1.48, w: 1.48, shape: 'visual' }),
    ],
  },
  glider: {
    name: 'Glider', tier: 3, fov: 1.111, upgrades: [],
    barrels: [
      B({ l: 1.95, w: 1.34, reload: 4.0, dmg: 1.0, pen: 3.0, spd: 0.3, size: 0.68, recoil: 3.0, life: 5.0, type: 'glider', shape: 'drone' }),
      B({ l: 1.32, w: 1.52, shape: 'visual' }),
    ],
  },
  auto_gunner: {
    name: 'Auto Gunner', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ l: 1.56, w: 0.42, off: -0.62, delay: 0.0, reload: 1.0, dmg: 0.5, pen: 0.45, spd: 1.1, size: 0.24, spread: 0.04, recoil: 0.2 }),
      B({ l: 1.56, w: 0.42, off: 0.62, delay: 0.5, reload: 1.0, dmg: 0.5, pen: 0.45, spd: 1.1, size: 0.24, spread: 0.04, recoil: 0.2 }),
      B({ l: 1.88, w: 0.42, off: -0.28, delay: 0.25, reload: 1.0, dmg: 0.5, pen: 0.45, spd: 1.1, size: 0.24, spread: 0.04, recoil: 0.2 }),
      B({ l: 1.88, w: 0.42, off: 0.28, delay: 0.75, reload: 1.0, dmg: 0.5, pen: 0.45, spd: 1.1, size: 0.24, spread: 0.04, recoil: 0.2 }),
    ],
    turrets: [TURRET({ dist: 0, reload: 1.0, dmg: 0.3, pen: 1.0, spd: 1.2 })],
  },
  sprayer: {
    name: 'Sprayer', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ l: 2.15, w: 0.62, delay: 0.25, reload: 1.0, dmg: 0.1, pen: 1.0, spd: 1.0, size: 0.32, spread: 0.05, recoil: 0.05 }),
      B({ l: 1.85, w: 1.1, delay: 0, reload: 0.5, dmg: 0.7, pen: 1.0, spd: 1.0, spread: 0.28, recoil: 1.0, shape: 'mg' }),
    ],
  },
  booster: {
    name: 'Booster', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ a: 0, l: 1.88, w: 0.84, delay: 0, dmg: 1.0, pen: 1.0, recoil: 0.2 }),
      B({ a: 135 * DEG, l: 1.48, w: 0.72, delay: 0.25, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 0.2, life: 1.5, back: true }),
      B({ a: -135 * DEG, l: 1.48, w: 0.72, delay: 0.25, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 0.2, life: 1.5, back: true }),
      B({ a: 150 * DEG, l: 1.66, w: 0.78, delay: 0.7, dmg: 0.3, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
      B({ a: -150 * DEG, l: 1.66, w: 0.78, delay: 0.7, dmg: 0.3, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
    ],
  },
  fighter: {
    name: 'Fighter', tier: 3, fov: 1.0, upgrades: [],
    barrels: [
      B({ a: 0, l: 1.88, w: 0.84, delay: 0, dmg: 1.0, pen: 1.0, recoil: 0.2 }),
      B({ a: Math.PI / 2, l: 1.65, w: 0.78, delay: 0, dmg: 0.6, pen: 1.0, recoil: 0.2 }),
      B({ a: -Math.PI / 2, l: 1.65, w: 0.78, delay: 0, dmg: 0.6, pen: 1.0, recoil: 0.2 }),
      B({ a: 150 * DEG, l: 1.58, w: 0.78, delay: 0.5, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
      B({ a: -150 * DEG, l: 1.58, w: 0.78, delay: 0.5, dmg: 0.2, pen: 1.0, spd: 1.2, recoil: 2.5, life: 1.5 }),
    ],
  },
  landmine: {
    name: 'Landmine', tier: 3, fov: 1.111, body: 'landmine',
    hpMult: 1.0, bodyDmgMult: 1.0, speedMult: 1.0, kbResist: 0.85,
    invis: { fade: 8.0 },
    statMax: [10, 10, 10, 0, 0, 0, 0, 10],
    upgrades: [],
    barrels: [],
  },
  auto_smasher: {
    name: 'Auto Smasher', tier: 3, fov: 1.111, body: 'smasher',
    hpMult: 1.0, bodyDmgMult: 1.0, speedMult: 1.0, kbResist: 0.85,
    statMax: [10, 10, 10, 10, 10, 10, 10, 10],
    upgrades: [],
    barrels: [],
    turrets: [TURRET({ dist: 0, reload: 1.0, dmg: 0.45, pen: 1.0, spd: 1.2, controlled: true })],
  },
  spike: {
    name: 'Spike', tier: 3, fov: 1.111, body: 'spike',
    hpMult: 1.0, bodyDmgMult: 1.0, speedMult: 1.0, kbResist: 0.85,
    statMax: [10, 10, 10, 0, 0, 0, 0, 10],
    upgrades: [],
    barrels: [],
  },

  // ===== CLASSES SPÉCIALES SANDBOX / MODES (5) =====
  arena_closer: {
    name: 'Arena Closer', tier: 9, special: true, fov: 1.38, radiusScale: 3.5, /* diepindepth §2.2 : 3,5 fois un char de son niveau */
    hpMult: 12, bodyDmgMult: 5, speedMult: 2.0, invincible: false, // ≈ 520 u/s : plus rapide que tout char (max ≈ 320), comme dans Diep.io
    upgrades: [],
    barrels: [B({ l: 1.75, w: 0.96, reload: 0.52, dmg: 6.5, pen: 9, spd: 2.0, size: 0.58, recoil: 0, life: 3.5, type: 'closer' })],
  },
  dom_destroyer: {
    name: 'Dominator (Destroyer)', tier: 9, special: true, fov: 1.5, radiusScale: 2.4,
    hpMult: 25, bodyDmgMult: 3, speedMult: 0, immobile: true,
    upgrades: [],
    barrels: [
      B({ l: 1.75, w: 0.92, reload: 2.6, dmg: 5.0, pen: 12, spd: 0.95, size: 0.5, recoil: 0, life: 3.4 }),
      B({ l: 1.22, w: 1.24, shape: 'visual' }),
    ],
  },
  dom_gunner: {
    name: 'Dominator (Gunner)', tier: 9, special: true, fov: 1.5, radiusScale: 2.4,
    hpMult: 25, bodyDmgMult: 3, speedMult: 0, immobile: true,
    upgrades: [],
    barrels: [
      B({ l: 1.72, w: 0.38, off: -0.38, delay: 0.33, reload: 0.45, dmg: 0.85, pen: 1.2, spd: 1.2, size: 0.22, recoil: 0, life: 2.8 }),
      B({ l: 1.72, w: 0.38, off: 0.38, delay: 0.66, reload: 0.45, dmg: 0.85, pen: 1.2, spd: 1.2, size: 0.22, recoil: 0, life: 2.8 }),
      B({ l: 1.88, w: 0.38, off: 0, delay: 0, reload: 0.45, dmg: 0.85, pen: 1.2, spd: 1.2, size: 0.22, recoil: 0, life: 2.8 }),
      B({ l: 1.22, w: 1.24, shape: 'visual' }),
    ],
  },
  dom_trapper: {
    name: 'Dominator (Trapper)', tier: 9, special: true, fov: 1.45, radiusScale: 2.4,
    hpMult: 25, bodyDmgMult: 3, speedMult: 0, immobile: true,
    upgrades: [],
    barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => TR({
      a: k * Math.PI / 4, l: 1.45, w: 0.64, delay: (k % 2) * 0.5, reload: 1.6,
      dmg: 1.5, pen: 2.5, spd: 2.2, size: 0.36, recoil: 0, life: 14,
    })),
  },
  mothership: {
    name: 'Mothership', tier: 9, special: true, fov: 1.62, body: 'mothership', radiusScale: 2.75,
    hpMult: 28, bodyDmgMult: 4.5, speedMult: 0.42, droneCap: 32, droneType: 'drone',
    upgrades: [],
    barrels: Array.from({ length: 16 }, (_, k) => DR({
      a: k * TAU / 16, l: 1.3, w: 0.34, delay: (k % 4) * 0.25, reload: 4.0,
      dmg: 0.72, pen: 1.5, spd: 0.9, size: 0.24, recoil: 0, auto: k % 2 === 1, max: 32,
    })),
  },
};

// Export enrichi avec id sur chaque définition.
export const TANKS = {};
for (const [id, def] of Object.entries(RAW_TANKS)) {
  TANKS[id] = {
    id,
    body: 'circle',
    fov: 1.0,
    radiusScale: 1.0,
    hpMult: 1.0,
    bodyDmgMult: 1.0,
    speedMult: 1.0,
    kbResist: 1.0,
    droneCap: 0,
    droneType: 'drone',
    turrets: [],
    barrels: [],
    upgrades: [],
    ...def,
  };
}

// Listes utiles : arbre jouable (49 classes), cycle Sandbox (54 classes).
export const TREE_TANK_IDS = Object.keys(TANKS).filter((id) => TANKS[id].tier <= 3);
export const SANDBOX_CYCLE_IDS = Object.keys(TANKS).filter((id) => TANKS[id].tier <= 9);

// Évolutions disponibles pour un char à un niveau donné.
export function evolutionsPour(tankId, niv) {
  const def = TANKS[tankId];
  if (!def || !def.upgrades.length) return [];
  return def.upgrades.filter((u) => niv >= u.lvl).map((u) => u.id);
}

// Vérifie que toutes les branches sont atteignables depuis 'tank'.
export function cheminVers(tankId) {
  const vu = new Set(['tank']);
  const file = [['tank']];
  while (file.length) {
    const ch = file.shift();
    const cur = ch[ch.length - 1];
    if (cur === tankId) return ch;
    for (const u of TANKS[cur].upgrades) {
      if (!vu.has(u.id)) { vu.add(u.id); file.push([...ch, u.id]); }
    }
  }
  return ['tank'];
}
