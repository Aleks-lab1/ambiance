// La course des radeaux (2D) : le dessin vu de dessus, une colonne par équipe (canvas 2D, aucune image).
// Chaque colonne suit son radeau : la caméra tourne avec le chenal pour qu'il monte toujours vers le haut de l'écran.
// Télé : toutes les colonnes. Téléphone (mode Online) : son radeau seul, en grand derrière la manette (`compact` :
// pas de bandeau, la barre d'avancée en bas), ou toutes les colonnes une fois arrivé.
// Couleurs : celles du radeau 3D (js/radeau/config.js, bloc COULEURS) et celles de chaque parcours (radeaux-parcours.js : eau, berges,
// décor) ; ne pas en écrire d'autres ici, sauf les couleurs
// des équipes (EQUIPES) et quelques ombres.
// Repère du monde : celui du chemin (x = gauche quand on regarde vers +z). Vu de dessus avec +z en haut, +x est à gauche :
// l'écran reçoit (−x, −z) × échelle, c'est une rotation (pas un miroir).
import { CONFIG as C3D } from './radeau/config.js';
import { couleurJauge } from './radeau/hippos.js';
import { course, formes, etatObstacle, TAILLES, REGLAGES, avancee } from './radeaux-core.js';
import { ratioDessin } from './online/tele-qualite.js';
import { creerTuiles, creerLutins, poserLutin } from './radeaux-cache.js';

const K = C3D.couleurs;
const HIPPOS = C3D.personnages.hippos;
const TOUR = Math.PI * 2;

/** Couleurs des équipes (une ligne de course chacune). */
export const EQUIPES = [
  { nom: 'rouge', fond: '#ef4b4b', fonce: '#b52a2a' },
  { nom: 'violette', fond: '#8f63f2', fonce: '#5d37b8' },
  { nom: 'jaune', fond: '#f5b51b', fonce: '#b07d05' },
  { nom: 'rose', fond: '#f45fa8', fonce: '#b5317a' },
];

const ecart = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI;

/** Bords de l'eau d'un parcours, calculés une fois : pour chaque point du chemin, le bord gauche et le bord droit. */
const BORDS = new Map();
function bords(c) {
  if (BORDS.has(c.id)) return BORDS.get(c.id);
  const pts = c.chemin.points, n = pts.length;
  const g = new Float32Array(n * 2), d = new Float32Array(n * 2), gi = new Float32Array(n * 2), di = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = c.chemin.a(Math.min(c.longueur, i * c.chemin.pas));
    const L = p.largeur / 2;
    g[i * 2] = p.x + p.nx * (p.dc + L); g[i * 2 + 1] = p.z + p.nz * (p.dc + L);
    d[i * 2] = p.x + p.nx * (p.dc - L); d[i * 2 + 1] = p.z + p.nz * (p.dc - L);
    gi[i * 2] = p.x + p.nx * (p.dc + L - 0.8); gi[i * 2 + 1] = p.z + p.nz * (p.dc + L - 0.8);
    di[i * 2] = p.x + p.nx * (p.dc - L + 0.8); di[i * 2 + 1] = p.z + p.nz * (p.dc - L + 0.8);
  }
  const B = { n, g, d, gi, di, pas: c.chemin.pas };
  BORDS.set(c.id, B);
  return B;
}

// ---------------------------------------------------------------------------------------------------
// Petits dessins (coordonnées en mètres dans le repère courant).

function rond(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TOUR);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function trait(ctx, ax, ay, bx, by, w, color, cap = 'round') {
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineCap = cap; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
}
/** Piques blanches le long d'un segment (a → b), de part et d'autre (rayon r du rondin, longueur p des piques). */
function piquesSegment(ctx, ax, ay, bx, by, r, p, pas = 0.32) {
  const L = Math.hypot(bx - ax, by - ay) || 1e-6, ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
  ctx.fillStyle = K.obstacles.pique;
  ctx.beginPath();
  for (let s = pas / 2; s < L; s += pas) {
    for (const sg of [1, -1]) {
      const cx = ax + ux * s + nx * r * sg, cy = ay + uy * s + ny * r * sg;
      ctx.moveTo(cx - ux * 0.07, cy - uy * 0.07);
      ctx.lineTo(cx + nx * p * sg, cy + ny * p * sg);
      ctx.lineTo(cx + ux * 0.07, cy + uy * 0.07);
    }
  }
  ctx.fill();
}
function piquesRond(ctx, x, y, r, p, n = 12) {
  ctx.fillStyle = K.obstacles.pique;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TOUR, c = Math.cos(a), s = Math.sin(a), e = 0.09;
    ctx.moveTo(x + c * r - s * e, y + s * r + c * e);
    ctx.lineTo(x + c * (r + p), y + s * (r + p));
    ctx.lineTo(x + c * r + s * e, y + s * r - c * e);
  }
  ctx.fill();
}
/** Rondin à piques (capsule) de a à b. */
function rondinPiques(ctx, ax, ay, bx, by, r, p, couleur, bout) {
  piquesSegment(ctx, ax, ay, bx, by, r * 0.85, p);
  trait(ctx, ax, ay, bx, by, r * 2 + 0.08, 'rgba(0,0,0,.25)');
  trait(ctx, ax, ay, bx, by, r * 2, couleur);
  trait(ctx, ax, ay, bx, by, r * 0.7, 'rgba(255,255,255,.22)');
  if (bout) { rond(ctx, ax, ay, r * 0.9, bout); rond(ctx, bx, by, r * 0.9, bout); }
}

/** Hippo vu de dessus, dans son repère : +y = vers le centre du radeau (tête), en mètres. rouge = jauge 0…1. */
function hippoDessus(ctx, hp, rouge, pas, t) {
  hippoDessous(ctx, hp, rouge, pas);
  hippoCorps(ctx, hp, cligne(t));
}
const cligne = (t) => (t % 4.3) < 0.12;
const CACHE_JAUGE = new Map();
/** Couleur des fesses, gardée par 1/64 de jauge (la calculer à chaque image coûte cher). */
function couleurFesses(hp, rouge) {
  const q = Math.round(rouge * 64), cle = hp.corps + q;
  let c = CACHE_JAUGE.get(cle);
  if (!c) CACHE_JAUGE.set(cle, c = couleurJauge(C3D, hp, q / 64));
  return c;
}
/** Ce qui change tout le temps : ombre, pieds qui glissent, fesses qui rougissent. */
function hippoDessous(ctx, hp, rouge, pas) {
  const fesses = couleurFesses(hp, rouge);
  const corps = hp.corps;
  const bal = Math.sin(pas * TOUR) * 0.05;
  // Ombre
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(0.05, -0.05, 0.46, 0.56, 0, 0, TOUR); ctx.fill();
  // Pieds (petits pas chassés en glissant)
  rond(ctx, -0.26 + bal, -0.42, 0.11, hp.orteils || corps);
  rond(ctx, 0.26 - bal, -0.42, 0.11, hp.orteils || corps);
  // Fesses (dehors) : la jauge, comme les fesses qui rougissent du radeau 3D.
  ctx.beginPath(); ctx.ellipse(-0.17, -0.32, 0.22, 0.2, 0, 0, TOUR); ctx.ellipse(0.17, -0.32, 0.22, 0.2, 0, 0, TOUR);
  ctx.fillStyle = fesses; ctx.fill();
}
/** Ce qui ne change pas : corps, bras, tête (yeux ouverts ou fermés). */
function hippoCorps(ctx, hp, ferme) {
  const corps = hp.corps;
  // Corps (dos), en poire
  ctx.beginPath(); ctx.ellipse(0, -0.04, 0.38, 0.4, 0, 0, TOUR); ctx.fillStyle = corps; ctx.fill();
  ctx.strokeStyle = tinte(corps, -0.3); ctx.lineWidth = 0.035; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-0.08, 0.04, 0.18, 0.2, 0, 0, TOUR); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
  // Bras jusqu'au boudin
  trait(ctx, -0.27, 0.12, -0.3, 0.46, 0.13, corps);
  trait(ctx, 0.27, 0.12, 0.3, 0.46, 0.13, corps);
  // Tête et museau
  ctx.beginPath(); ctx.ellipse(0, 0.32, 0.27, 0.23, 0, 0, TOUR); ctx.fillStyle = corps; ctx.fill();
  ctx.strokeStyle = tinte(corps, -0.3); ctx.lineWidth = 0.03; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0.48, 0.22, 0.14, 0, 0, TOUR); ctx.fillStyle = tinte(corps, 0.12); ctx.fill();
  rond(ctx, -0.07, 0.55, 0.035, tinte(corps, -0.45));
  rond(ctx, 0.07, 0.55, 0.035, tinte(corps, -0.45));
  // Oreilles et yeux
  rond(ctx, -0.2, 0.2, 0.07, tinte(corps, -0.15));
  rond(ctx, 0.2, 0.2, 0.07, tinte(corps, -0.15));
  for (const s of [-1, 1]) {
    rond(ctx, s * 0.1, 0.36, 0.065, K.yeux.blanc);
    if (!ferme) rond(ctx, s * 0.1, 0.38, 0.035, K.yeux.pupille);
  }
}

/** Couleur éclaircie (k > 0) ou assombrie (k < 0). */
const CACHE_TINTE = new Map();
function tinte(hex, k) {
  const cle = hex + k;
  let r = CACHE_TINTE.get(cle);
  if (r) return r;
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  r = '#' + c.map((x) => Math.round(k > 0 ? x + (255 - x) * k : x * (1 + k)).toString(16).padStart(2, '0')).join('');
  CACHE_TINTE.set(cle, r);
  return r;
}

/** Le radeau vu de dessus, dans son repère (lx à gauche, lz vers l'avant ; en mètres). */
function radeauDessus(ctx, couleurEquipe) {
  const R = K.radeau;
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  ctx.beginPath(); ctx.arc(0.12, -0.12, 1.66, 0, TOUR); ctx.fill();
  rond(ctx, 0, 0, 1.6, R.tube, tinte(R.tube, -0.25), 0.05);
  rond(ctx, 0, 0, 1.42, R.boudin, tinte(R.boudin, -0.2), 0.04);
  rond(ctx, 0, 0, 1.18, R.plancher);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 1.18, 0, TOUR); ctx.clip();
  ctx.strokeStyle = R.latte; ctx.lineWidth = 0.04;
  for (let y = -1.1; y < 1.2; y += 0.34) { ctx.beginPath(); ctx.moveTo(-1.2, y); ctx.lineTo(1.2, y); ctx.stroke(); }
  ctx.restore();
  // Poignées rouges sur le boudin et pinces orange sur le tube.
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    rond(ctx, Math.sin(a) * 1.42, Math.cos(a) * 1.42, 0.1, R.poignee);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    rond(ctx, Math.sin(a) * 1.58, Math.cos(a) * 1.58, 0.07, R.pince);
  }
  // Petit fanion de l'équipe au milieu (pour reconnaître son radeau).
  if (couleurEquipe) {
    rond(ctx, 0, 0, 0.3, couleurEquipe.fond, '#ffffff', 0.08);
    rond(ctx, 0, 0, 0.09, '#ffffff');
  }
}

// ---------------------------------------------------------------------------------------------------
// Obstacles (vus de dessus), dessinés à l'instant t (barrière, rondin et plaque : BRAS).

/** Morceaux droits, dessinés de (0, 0) à (L, 0). */
const BRAS = {
  barriere(g, L) { const T = TAILLES.barriere, O = K.obstacles; rondinPiques(g, 0, 0, L, 0, T.rayon, T.piques, O.croixBras, O.croixCorde); rond(g, 0, 0, 0.32, O.moyeu); },
  rondin(g, L) { const T = TAILLES.rondin, O = K.obstacles; rondinPiques(g, 0, 0, L, 0, T.rayon, T.piques, O.rondin, O.embout); },
  plaque(g, L) {
    const T = TAILLES.plaque, O = K.obstacles;
    piquesSegment(g, 0, 0, L, 0, T.epaisseur * 0.4, T.clou, 0.38);
    trait(g, 0, 0, L, 0, T.epaisseur + 0.16, O.plaque, 'butt');
    trait(g, 0, 0, L, 0, 0.06, tinte(O.plaque, 0.25), 'butt');
  },
};
/** Pose un morceau droit de a à b : `dessiner(longueur)` le dessine de (0, 0) à (longueur, 0). */
function bras(ctx, o, t, dessiner) {
  formes(o, t, (type, ax, az, bx, bz) => {
    if (type !== 's') return;
    ctx.save();
    ctx.translate(ax, az); ctx.rotate(Math.atan2(bz - az, bx - ax));
    dessiner(Math.hypot(bx - ax, bz - az));
    ctx.restore();
  });
  if (o.type === 'plaque') { const T = TAILLES.plaque; rond(ctx, o.x, o.z, T.poteau, K.obstacles.plaquePoteau); rond(ctx, o.x, o.z, T.poteau * 0.6, K.obstacles.plaqueHaut); }
}

function dessinerObstacle(ctx, o, t) {
  const O = K.obstacles;
  switch (o.type) {
    case 'bouee': {
      const T = TAILLES.bouee;
      piquesRond(ctx, o.x, o.z, T.rayon * 0.9, T.piques, 12);
      rond(ctx, o.x, o.z, T.rayon, O.bouee, tinte(O.bouee, -0.35), 0.05);
      rond(ctx, o.x, o.z, T.rayon * 0.55, O.boueeVert);
      rond(ctx, o.x - 0.1, o.z + 0.1, T.rayon * 0.22, 'rgba(255,255,255,.35)');
      break;
    }
    case 'rouleaux': {
      const T = TAILLES.rouleau;
      for (const p of o.rouleaux) {
        const ax = p.x - (p.tx * T.long) / 2, az = p.z - (p.tz * T.long) / 2, bx = p.x + (p.tx * T.long) / 2, bz = p.z + (p.tz * T.long) / 2;
        rondinPiques(ctx, ax, az, bx, bz, T.rayon, T.piques, O.rouleau, O.rouleauBout);
      }
      break;
    }
    case 'croix': {
      const T = TAILLES.croix;
      formes(o, t, (type, ax, az, bx, bz) => { if (type === 's') rondinPiques(ctx, ax, az, bx, bz, T.rayon, T.piques, O.croixBras, O.croixCorde); });
      rond(ctx, o.x, o.z, T.moyeu, O.croixMoyeu, tinte(O.croixMoyeu, -0.3), 0.05);
      rond(ctx, o.x, o.z, T.moyeu * 0.62, O.croixDessus);
      break;
    }
    case 'anneau': {
      const T = TAILLES.anneau;
      formes(o, t, (type, ax, az, bx, bz) => { piquesSegment(ctx, ax, az, bx, bz, T.epaisseur * 0.8, T.piques * 0.9, 0.34); });
      ctx.beginPath();
      let premier = true;
      formes(o, t, (type, ax, az, bx, bz) => { if (premier) { ctx.moveTo(ax, az); premier = false; } ctx.lineTo(bx, bz); });
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = T.epaisseur * 2 + 0.08; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
      ctx.lineWidth = T.epaisseur * 2; ctx.strokeStyle = O.anneau; ctx.stroke();
      ctx.lineWidth = T.epaisseur * 0.6; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke();
      rond(ctx, o.x, o.z, 0.25, O.anneau); // l'axe, au milieu (rien ne touche là)
      break;
    }
    case 'ilot': {
      ctx.beginPath();
      const n = o.forme.length;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * TOUR, f = o.forme[k % n];
        const u = (Math.cos(a) * o.long) / 2 * f, v = (Math.sin(a) * o.large) / 2 * f;
        const x = o.x + o.tx * u + o.nx * v, z = o.z + o.tz * u + o.nz * v;
        if (k) ctx.lineTo(x, z); else ctx.moveTo(x, z);
      }
      ctx.closePath();
      ctx.fillStyle = o.couleurs.ilotBord; ctx.fill();
      ctx.save(); ctx.translate(o.x, o.z); ctx.scale(0.82, 0.82); ctx.translate(-o.x, -o.z);
      ctx.fillStyle = o.couleurs.ilotSable; ctx.fill();
      ctx.restore();
      break;
    }
    default: if (BRAS[o.type]) bras(ctx, o, t, (lg) => BRAS[o.type](ctx, lg));
  }
}

// Obstacles posés à partir d'images gardées (creerLutins). Ceux qui ne bougent pas : une image chacun, telle quelle dans le monde.
// Ceux qui bougent : l'image d'un morceau (croix, demi-anneau, rondin, planche), tournée et déplacée à l'instant t.
const FIXES = { bouee: 1, rouleaux: 1, ilot: 1 };
const REPERE = { x: 0, z: 0, tx: 0, tz: 1, nx: 1, nz: 0, phase: 0, sens: 1, vitesse: 0 };
function cadreFixe(o) {
  const c = [1e9, 1e9, -1e9, -1e9], m = o.type === 'ilot' ? 0.4 : 0.6;
  const voir = (x, z, r) => { c[0] = Math.min(c[0], x - r); c[1] = Math.min(c[1], z - r); c[2] = Math.max(c[2], x + r); c[3] = Math.max(c[3], z + r); };
  if (o.type === 'ilot') voir(o.x, o.z, Math.max(o.long, o.large) / 2 * 1.08);
  else formes(o, 0, (type, ax, az, bx, bz, r) => { voir(ax, az, r + m); if (type === 's') voir(bx, bz, r + m); });
  return c;
}
function poserObstacle(ctx, L, o, t) {
  if (FIXES[o.type]) {
    if (!o.cadre) o.cadre = cadreFixe(o);
    poserLutin(ctx, L.lutin('o' + o.i, o.cadre[0], o.cadre[1], o.cadre[2], o.cadre[3], (g) => dessinerObstacle(g, o, 0)));
  } else if (o.type === 'croix' || o.type === 'anneau') {
    const T = TAILLES[o.type], r = (T.bras || T.rayon) + T.piques + 0.8;
    ctx.save();
    ctx.transform(o.nx, o.nz, o.tx, o.tz, o.x, o.z);
    ctx.rotate(-etatObstacle(o, t).angle);
    poserLutin(ctx, L.lutin(o.type, -r, -r, r, r, (g) => dessinerObstacle(g, { ...REPERE, type: o.type }, 0)));
    ctx.restore();
  } else if (BRAS[o.type]) {
    const r = 1.1;
    bras(ctx, o, t, (lg) => poserLutin(ctx, L.lutin(o.type + lg.toFixed(2), -r, -r, lg + r, r, (g) => BRAS[o.type](g, lg))));
  }
}

// ---------------------------------------------------------------------------------------------------
// Décor au bord de l'eau, vu de dessus (dessin seulement) : (g, d = { x, z, a, taille }, t = taille, C = couleurs du parcours).
// Tout tient dans un rond de 1,5 × taille (GRANDS : les autres).
const GRANDS = { plateau: 2.6, cratere: 2, palmier: 1.7 };
const dansRepere = (g, d, f) => { g.save(); g.translate(d.x, d.z); g.rotate(d.a); f(); g.restore(); };
/** Étoile à n branches (rayons r1 et r2). */
function etoile(g, n, r1, r2) {
  g.beginPath();
  for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI, r = k % 2 ? r2 : r1; if (k) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0); }
  g.closePath();
}
const DECOR = {
  arbre(g, d, t, C) {
    rond(g, d.x + 0.25 * t, d.z - 0.25 * t, 1.1 * t, 'rgba(0,0,0,.14)');
    rond(g, d.x, d.z, 1.05 * t, C.feuillage[0]);
    rond(g, d.x - 0.25 * t, d.z + 0.25 * t, 0.62 * t, C.feuillage[1]);
  },
  rocher(g, d, t, C) {
    rond(g, d.x + 0.15, d.z - 0.15, 0.7 * t, 'rgba(0,0,0,.15)');
    rond(g, d.x, d.z, 0.65 * t, C.rocher);
    rond(g, d.x - 0.15 * t, d.z + 0.15 * t, 0.3 * t, tinte(C.rocher, 0.25));
  },
  buisson(g, d, t, C) { for (let k = 0; k < 3; k++) rond(g, d.x + Math.cos(d.a + k * 2.1) * 0.35 * t, d.z + Math.sin(d.a + k * 2.1) * 0.35 * t, 0.42 * t, C.herbe); },
  plateau(g, d, t) {
    // Plateau rouge saumon en couches (vu de dessus : marches de plus en plus petites).
    const f = K.decor.falaises;
    for (let k = 0; k < 3; k++) dansRepere(g, d, () => {
      g.fillStyle = k === 2 ? K.decor.falaiseDessus : f[k];
      const s = (1.9 - k * 0.45) * t;
      g.beginPath(); g.roundRect ? g.roundRect(-s, -s * 0.8, s * 2, s * 1.6, 0.3 * t) : g.rect(-s, -s * 0.8, s * 2, s * 1.6); g.fill();
    });
  },
  // La plage et la jungle.
  palmier(g, d, t, C) {
    for (const o of [0.22, 0]) dansRepere(g, { x: d.x + o * t, z: d.z - o * t, a: d.a }, () => {
      for (let k = 0; k < 7; k++) {
        g.save(); g.rotate((k / 7) * TOUR);
        g.beginPath(); g.moveTo(0.08 * t, 0); g.quadraticCurveTo(0.7 * t, 0.5 * t, 1.35 * t, 0.12 * t); g.quadraticCurveTo(0.7 * t, -0.12 * t, 0.08 * t, 0); g.closePath();
        g.fillStyle = o ? 'rgba(0,0,0,.13)' : C.feuillage[k % 2]; g.fill();
        g.restore();
      }
    });
    for (let k = 0; k < 3; k++) rond(g, d.x + Math.cos(d.a + k * 2.1) * 0.14 * t, d.z + Math.sin(d.a + k * 2.1) * 0.14 * t, 0.13 * t, C.tronc);
  },
  parasol(g, d, t, C) {
    rond(g, d.x + 0.3 * t, d.z - 0.3 * t, 1.05 * t, 'rgba(0,0,0,.14)');
    dansRepere(g, d, () => {
      for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1.05 * t, (k / 8) * TOUR, ((k + 1) / 8) * TOUR); g.closePath(); g.fillStyle = k % 2 ? C.clair : C.accent; g.fill(); }
    });
    rond(g, d.x, d.z, 0.12 * t, C.clair, tinte(C.accent, -0.2), 0.05);
  },
  serviette(g, d, t, C) {
    dansRepere(g, d, () => {
      g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(-0.44 * t, -0.86 * t, 1.04 * t, 1.8 * t);
      g.fillStyle = C.eauBord; g.fillRect(-0.5 * t, -0.8 * t, t, 1.6 * t);
      g.fillStyle = C.clair; for (const v of [-0.55, -0.05, 0.45]) g.fillRect(-0.5 * t, v * t, t, 0.2 * t);
    });
  },
  etoile(g, d, t, C) { dansRepere(g, d, () => { etoile(g, 5, 0.42 * t, 0.17 * t); g.lineJoin = 'round'; g.lineWidth = 0.12 * t; g.strokeStyle = C.accent; g.stroke(); g.fillStyle = C.accent; g.fill(); }); },
  fougere(g, d, t, C) {
    dansRepere(g, d, () => {
      for (let k = 0; k < 6; k++) { g.save(); g.rotate((k / 6) * TOUR); g.beginPath(); g.ellipse(0.42 * t, 0, 0.42 * t, 0.14 * t, 0, 0, TOUR); g.fillStyle = k % 2 ? C.feuillage[1] : C.herbe; g.fill(); g.restore(); }
    });
  },
  fleur(g, d, t, C) {
    for (let k = 0; k < 5; k++) rond(g, d.x + Math.cos(d.a + (k / 5) * TOUR) * 0.26 * t, d.z + Math.sin(d.a + (k / 5) * TOUR) * 0.26 * t, 0.2 * t, C.accent);
    rond(g, d.x, d.z, 0.16 * t, C.clair);
  },
  // La banquise.
  sapin(g, d, t, C) {
    rond(g, d.x + 0.25 * t, d.z - 0.25 * t, 0.95 * t, 'rgba(40,80,120,.16)');
    dansRepere(g, d, () => {
      const r = [1.05, 0.75, 0.45];
      for (let k = 0; k < 3; k++) { etoile(g, 9, r[k] * t, r[k] * 0.78 * t); g.fillStyle = C.feuillage[k % 2]; g.fill(); }
    });
    rond(g, d.x, d.z, 0.2 * t, C.clair);
    for (let k = 0; k < 4; k++) rond(g, d.x + Math.cos(d.a + k * 1.7) * 0.6 * t, d.z + Math.sin(d.a + k * 1.7) * 0.6 * t, 0.13 * t, C.clair);
  },
  glace(g, d, t, C) {
    dansRepere(g, d, () => {
      const forme = (e) => { g.beginPath(); g.moveTo(-0.9 * e, -0.35 * e); g.lineTo(-0.2 * e, -0.85 * e); g.lineTo(0.8 * e, -0.5 * e); g.lineTo(0.95 * e, 0.4 * e); g.lineTo(0.1 * e, 0.85 * e); g.lineTo(-0.75 * e, 0.5 * e); g.closePath(); };
      forme(t); g.fillStyle = C.accent; g.fill();
      forme(0.66 * t); g.fillStyle = tinte(C.accent, 0.55); g.fill();
    });
  },
  congere(g, d, t, C) {
    for (const [k, r] of [[0, 0.75], [1, 0.55], [2, 0.5]]) rond(g, d.x + Math.cos(d.a + k * 2.4) * 0.45 * t + 0.1, d.z + Math.sin(d.a + k * 2.4) * 0.45 * t - 0.1, r * t, C.bord);
    for (const [k, r] of [[0, 0.75], [1, 0.55], [2, 0.5]]) rond(g, d.x + Math.cos(d.a + k * 2.4) * 0.45 * t, d.z + Math.sin(d.a + k * 2.4) * 0.45 * t, r * t, C.clair);
  },
  igloo(g, d, t, C) {
    rond(g, d.x + 0.2 * t, d.z - 0.2 * t, 1.1 * t, 'rgba(40,80,120,.18)');
    dansRepere(g, d, () => {
      g.fillStyle = C.clair; g.strokeStyle = C.bord; g.lineWidth = 0.06;
      g.beginPath(); g.rect(0.7 * t, -0.35 * t, 0.7 * t, 0.7 * t); g.fill(); g.stroke();
      for (const r of [1.05, 0.72, 0.38]) { g.beginPath(); g.arc(0, 0, r * t, 0, TOUR); g.fill(); g.stroke(); }
      g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * TOUR; g.moveTo(Math.cos(a) * 0.38 * t, Math.sin(a) * 0.38 * t); g.lineTo(Math.cos(a) * 1.05 * t, Math.sin(a) * 1.05 * t); } g.stroke();
    });
  },
  // Le volcan.
  lave(g, d, t, C) {
    const flaque = (e, c) => { g.fillStyle = c; for (const [k, r] of [[0, 0.62], [1, 0.45], [2, 0.38]]) { g.beginPath(); g.arc(d.x + Math.cos(d.a + k * 2.1) * 0.5 * t, d.z + Math.sin(d.a + k * 2.1) * 0.5 * t, Math.max(0.02, r * t - e), 0, TOUR); g.fill(); } };
    flaque(-0.12, C.rocher); flaque(0, C.accent); flaque(0.2 * t, C.clair);
  },
  cratere(g, d, t, C) {
    const f = [C.bord, tinte(C.sol, -0.12), C.rocher, C.accent, C.clair];
    [1.9, 1.5, 1.05, 0.75, 0.4].forEach((r, k) => rond(g, d.x, d.z, r * t, f[k]));
  },
  souche(g, d, t, C) {
    dansRepere(g, d, () => {
      for (const [a, l] of [[0, 1.1], [1.3, 0.8], [2.6, 1], [3.9, 0.75], [5.1, 0.95]]) {
        const x = Math.cos(a) * l * t, y = Math.sin(a) * l * t;
        trait(g, 0, 0, x, y, 0.16 * t, C.tronc);
        trait(g, x * 0.55, y * 0.55, x * 0.55 + Math.cos(a + 0.8) * 0.35 * t, y * 0.55 + Math.sin(a + 0.8) * 0.35 * t, 0.09 * t, C.tronc);
      }
    });
    rond(g, d.x, d.z, 0.24 * t, tinte(C.tronc, 0.2));
  },
};

// ---------------------------------------------------------------------------------------------------
// La scène : une colonne par ligne de course.

const METHODE = { choix: '', ms: null }; // façon de dessiner trouvée par `calibrer`, gardée pour la visite

// La police arrive parfois après le premier dessin : les textes gardés en image sont alors refaits.
const POLICE = { n: 0 };
if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { POLICE.n++; });

/**
 * createPiste(canvas, { haut, opaque }) → { resize(), draw(monde, info, dt), etat(), calibrer(monde, info), methode(m) }.
 * Le paysage et tout ce qui ne change pas de forme sont des images gardées (radeaux-cache.js) : à chaque image, on les pose.
 * opaque : la toile n'a pas de transparence (télé : le navigateur n'a rien à mélanger dessous).
 * taille : { w, h, dpr } au lieu de la taille à l'écran (toile cachée filmée pour la télé : js/online/diffusion.js).
 * haut : place laissée en haut de l'écran (px, boutons de la manette du téléphone) au-dessus des bandeaux.
 * info = { equipes: [{ titre, couleur (index d'EQUIPES), joueurs: [{ nom, hippo }] }], places: [rang par ligne],
 *          lite: mode allégé (moins de particules), voir: [lignes à montrer] (toutes sinon), compact: une seule
 *          colonne sans bandeau (barre d'avancée en bas), vue: mètres de chenal visibles en hauteur (22),
 *          cy: hauteur du radeau à l'écran (0 = en haut, 1 = en bas ; 0,64) }.
 * Une ligne reçue « en bref » (l.bref : un radeau qu'on ne regarde pas) n'est pas dessinée, seulement sur la barre.
 */
export function createPiste(cv, { haut = 0, opaque = false, taille = null } = {}) {
  const finesse = (lite) => (taille ? taille.dpr : ratioDessin(lite));
  const options = opaque ? { alpha: false } : undefined;
  let ctx = cv.getContext('2d', options);
  let c = course(), B = bords(c), C = c.couleurs; // le parcours dessiné (celui du monde : `suivreParcours`)
  let W = 0, H = 0, dpr = 1, temps = 0;
  let lanes = []; // effets par ligne : caméra, nuages, sillage, morceaux
  const P = {};

  function resize() {
    const r = taille ? { width: taille.w, height: taille.h } : cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = finesse(document.documentElement.classList.contains('lite'));
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }

  function effets(i) {
    if (!lanes[i]) lanes[i] = { cam: null, nuages: [], sillage: [], gouttes: [], dist: 0, px: 0, pz: 0, boomVu: null, retombeVu: -10, pas: [], acc: [], plouf: new Set() };
    return lanes[i];
  }

  /** Repère de la caméra : centre (cx, cy) à l'écran, point suivi (x, z), angle a, échelle k. */
  const versEcran = (cam, x, z, o) => {
    const dx = -(x - cam.x) * cam.k, dy = -(z - cam.z) * cam.k, ca = Math.cos(cam.a), sa = Math.sin(cam.a);
    o.x = cam.cx + dx * ca - dy * sa; o.y = cam.cy + dx * sa + dy * ca;
    return o;
  };

  function suivre(e, l, w, dt, x0, colW, info) {
    const vue = info.vue || 22, k = Math.min(colW / (vue * 0.705), H / vue);
    const cible = l.boom ? { x: l.boom.x, z: l.boom.z } : { x: l.x, z: l.z };
    const p = c.chemin.a(Math.max(0, Math.min(c.longueur, l.s)), 0, P);
    if (!e.cam) e.cam = { x: cible.x, z: cible.z, a: p.cap, k, cx: 0, cy: 0 };
    const cam = e.cam;
    // Rapide quand le radeau réapparaît loin (retour au dernier point), doux sinon.
    const loin = Math.hypot(cible.x - cam.x, cible.z - cam.z) > 12;
    const f = 1 - Math.exp(-dt * (loin ? 3.5 : 7));
    cam.x += (cible.x - cam.x) * f; cam.z += (cible.z - cam.z) * f;
    cam.a += ecart(p.cap - cam.a) * (1 - Math.exp(-dt * 2.2));
    // Hauteur du radeau à l'écran : elle glisse en douceur quand on la change (départ → course sur le téléphone).
    const cy = H * (info.cy || 0.64);
    cam.k = k; cam.cx = x0 + colW / 2; cam.cy = cam.cy ? cam.cy + (cy - cam.cy) * (1 - Math.exp(-dt * 3)) : cy;
    return cam;
  }

  /** Le chenal entre les points i0 et i1 du chemin, étape par étape (0 : bord orange, 1 : eau, 2 : bambou). */
  function chenal(g, i0, i1, etape) {
    const ligne = (G) => { g.beginPath(); g.moveTo(G[i0 * 2], G[i0 * 2 + 1]); for (let i = i0 + 1; i <= i1; i++) g.lineTo(G[i * 2], G[i * 2 + 1]); };
    const poly = (G, D, fill) => {
      ligne(G);
      for (let i = i1; i >= i0; i--) g.lineTo(D[i * 2], D[i * 2 + 1]);
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    if (etape === 0) for (const G of [B.g, B.d]) { ligne(G); g.lineWidth = 1.1; g.strokeStyle = C.bord || tinte(C.sol, -0.18); g.stroke(); }
    else if (etape === 1) { poly(B.g, B.d, C.eauBord); poly(B.gi, B.di, C.eau); } // plus claire près des bords
    else for (const G of [B.g, B.d]) {
      ligne(G); g.lineWidth = 0.22; g.strokeStyle = C.berge; g.stroke();
      g.fillStyle = C.bergeNoeud;
      for (let i = Math.ceil(i0 / 3) * 3; i <= i1; i += 3) { g.beginPath(); g.arc(G[i * 2], G[i * 2 + 1], 0.15, 0, TOUR); g.fill(); }
    }
  }
  /**
   * Tout ce qui ne bouge jamais dans un rectangle du monde : sol, décor, chenal, lignes de départ et d'arrivée. Rectangle : centre
   * (cx, cz), axes (ax, az) et (−az, ax), demi-tailles hx et hz : un carreau, ou directement ce que voit une colonne.
   */
  function peindreSol(g, cx, cz, ax, az, hx, hz) {
    const dans = (x, z, m) => { const dx = x - cx, dz = z - cz; return Math.abs(dx * ax + dz * az) < hx + m && Math.abs(dz * ax - dx * az) < hz + m; };
    const rx = Math.abs(ax) * hx + Math.abs(az) * hz, rz = Math.abs(az) * hx + Math.abs(ax) * hz;
    g.fillStyle = C.sol; g.fillRect(cx - rx, cz - rz, rx * 2, rz * 2);
    for (const d of c.decor) if (dans(d.x, d.z, (GRANDS[d.type] || 1.5) * d.taille)) decor(g, d);
    // Morceaux du chemin qui passent par là (le chenal serpente : il peut y en avoir plusieurs).
    const suites = [];
    const touche = (i) => {
      const gx = B.g[i * 2], gz = B.g[i * 2 + 1], dx = B.d[i * 2], dz = B.d[i * 2 + 1];
      return dans((gx + dx) / 2, (gz + dz) / 2, Math.hypot(gx - dx, gz - dz) / 2 + 1);
    };
    for (let i = 0; i < B.n; i++) {
      if (!touche(i)) continue;
      let k = i; while (k + 1 < B.n && touche(k + 1)) k++;
      suites.push([Math.max(0, i - 2), Math.min(B.n - 1, k + 2)]); i = k;
    }
    g.lineJoin = 'round'; g.lineCap = 'butt';
    for (let e = 0; e < 3; e++) for (const [a, b] of suites) chenal(g, a, b, e);
    for (const [s, sorte] of [[c.depart - 2.6, 'depart'], [c.arrivee, 'arrivee']]) { const p = c.chemin.a(s, 0, P); if (dans(p.x, p.z, p.largeur / 2 + 2)) ligneTravers(g, s, sorte); }
  }
  const tuiles = creerTuiles((g, x0, z0, x1, z1) => peindreSol(g, (x0 + x1) / 2, (z0 + z1) / 2, 1, 0, (x1 - x0) / 2, (z1 - z0) / 2)), images = creerLutins();

  /** Le monde a changé de parcours : ses bords, ses couleurs, et plus aucune image gardée de l'ancien. */
  function suivreParcours(id) {
    const n = course(id);
    if (n === c) return;
    c = n; B = bords(c); C = c.couleurs;
    tuiles.refaire(); images.vider(); lanes = [];
  }

  /** Courant des toboggans : traînées blanches qui défilent. */
  function courant(cam, s0, s1) {
    const enTraits = methode !== 'images';
    if (enTraits) { ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 0.12; ctx.lineCap = 'round'; ctx.beginPath(); }
    const tr = enTraits ? null : images.lutin('trainee', -0.06, -0.61, 0.06, 0.61, (g) => trait(g, 0, -0.55, 0, 0.55, 0.12, 'rgba(255,255,255,.42)'));
    const u = cam.k * dpr, ca = Math.cos(cam.a) * u, sa = Math.sin(cam.a) * u, pasT = 2.6;
    for (let s = Math.floor(s0 / pasT) * pasT; s < s1; s += pasT) {
      const p = c.chemin.a(Math.max(0, Math.min(c.longueur, s)), 0, P);
      if (p.courant <= 0.01) continue;
      const decal = (temps * REGLAGES.eau.courant * p.courant) % pasT, dc = p.dc, lg = p.largeur;
      for (let k = -1; k <= 1; k++) {
        const jit = Math.sin(s * 12.9 + k * 4.1) * 0.6;
        const q = c.chemin.a(Math.max(0, Math.min(c.longueur, s + decal + jit)), dc + k * lg * 0.27, P);
        if (enTraits) { ctx.moveTo(q.x - q.tx * 0.55, q.z - q.tz * 0.55); ctx.lineTo(q.x + q.tx * 0.55, q.z + q.tz * 0.55); continue; }
        // Repère de la traînée (son axe = le sens du chenal) dans celui de l'écran : même calcul que versEcran.
        const X = -(q.x - cam.x), Z = -(q.z - cam.z), nx = -q.tz, nz = q.tx;
        ctx.setTransform(nx * ca - nz * sa, nx * sa + nz * ca, q.tx * ca - q.tz * sa, q.tx * sa + q.tz * ca, cam.cx * dpr + X * ca - Z * sa, cam.cy * dpr + X * sa + Z * ca);
        poserLutin(ctx, tr);
      }
    }
    if (enTraits) ctx.stroke(); else repere(cam);
  }
  // La course se dessine de deux façons, à l'œil pareilles : 'traits' (tout redessiner) ou 'images' (poser des dessins gardés).
  // Laquelle est la plus rapide dépend de l'appareil : les images gagnent quand c'est la puce graphique qui dessine, les traits
  // quand c'est le processeur. La télé essaie les deux avant la course (calibrer) ; ailleurs, les traits.
  let methode = METHODE.choix || 'traits';
  function sol(cam, colW) {
    // Le rectangle du monde vu par la colonne : son centre n'est pas le radeau (dessiné sous le milieu), et il tourne avec elle.
    const ca = Math.cos(cam.a), sa = Math.sin(cam.a), dy = (cam.cy - H / 2) / cam.k, hx = colW / 2 / cam.k, hz = H / 2 / cam.k;
    const cx = cam.x + dy * sa, cz = cam.z + dy * ca;
    if (methode === 'images') tuiles.poser(ctx, cx, cz, ca, -sa, hx, hz, 3); else peindreSol(ctx, cx, cz, ca, -sa, hx, hz);
  }
  /** Essaie les deux façons sur une toile cachée de la même taille, radeaux répartis sur le parcours, et garde la plus rapide (une fois par visite). */
  function calibrer(w, info) {
    if (METHODE.choix) { methode = METHODE.choix; return; }
    if (!W || finesse(info.lite) !== dpr || (taille && (taille.w !== W || taille.h !== H))) resize();
    if (!W) return;
    suivreParcours(w.parcours);
    const n = w.lanes.length, ms = {}, vrai = ctx, effetsVrais = lanes;
    const faux = { t: 1, acc: 0, goAt: 0, parcours: w.parcours, ev: [], evn: 0, lanes: w.lanes.map((l, i) => {
      const s = c.depart + 25 + ((c.arrivee - c.depart - 40) * i) / Math.max(1, n), p = c.chemin.a(s);
      return { ...l, x: p.x, z: p.z, a: p.cap, s, idx: p.i, vx: 0, vz: 0, boom: null, retombe: -10, fin: null };
    }) };
    for (const quoi of ['traits', 'images']) {
      const t = document.createElement('canvas');
      t.width = cv.width; t.height = cv.height;
      ctx = t.getContext('2d', options); lanes = []; methode = quoi;
      const attendre = () => ctx.getImageData(0, 0, 1, 1); // oblige à finir le dessin : la vraie durée, puce graphique comprise
      try {
        draw(faux, info, 0.016); attendre();
        const t0 = performance.now();
        for (let k = 0; k < 3; k++) draw(faux, info, 0.016);
        attendre();
        ms[quoi] = Math.round((performance.now() - t0) / 0.3) / 10;
      } finally { ctx = vrai; lanes = effetsVrais; t.width = 1; t.height = 1; }
    }
    METHODE.ms = ms;
    methode = METHODE.choix = ms.images < ms.traits ? 'images' : 'traits';
    if (methode === 'traits') tuiles.vider();
  }
  /** Repère du monde (mètres), vu par la caméra. */
  function repere(cam) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(cam.cx, cam.cy); ctx.rotate(cam.a); ctx.scale(-cam.k, -cam.k); ctx.translate(-cam.x, -cam.z);
  }

  /** Ligne en travers du chenal en s (départ, points, arrivée). */
  function ligneTravers(ctx, s, sorte, passe) {
    const p = c.chemin.a(s, 0, P), L = p.largeur / 2, dc = p.dc;
    const ax = p.x + p.nx * (dc + L), az = p.z + p.nz * (dc + L), bx = p.x + p.nx * (dc - L), bz = p.z + p.nz * (dc - L);
    if (sorte === 'arrivee') {
      // Damier noir et blanc, deux rangées.
      const n = Math.max(6, Math.round(p.largeur / 0.6)), cote = p.largeur / n;
      for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) {
        const u0 = dc + L - k * cote, v0 = r * cote;
        ctx.beginPath();
        const pt = (u, v) => [p.x + p.nx * u + p.tx * v, p.z + p.nz * u + p.tz * v];
        const q = [pt(u0, v0), pt(u0 - cote, v0), pt(u0 - cote, v0 + cote), pt(u0, v0 + cote)];
        ctx.moveTo(q[0][0], q[0][1]); for (let j = 1; j < 4; j++) ctx.lineTo(q[j][0], q[j][1]); ctx.closePath();
        ctx.fillStyle = (k + r) % 2 ? '#20232a' : '#ffffff'; ctx.fill();
      }
    } else if (sorte === 'point') {
      // Flèches orange sur l'eau (bord blanc) et pointillés blancs.
      ctx.setLineDash([0.5, 0.4]);
      trait(ctx, ax, az, bx, bz, 0.14, passe ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.85)', 'butt');
      ctx.setLineDash([]);
      const col = passe ? 'rgba(187,76,49,.35)' : K.parcours.fleche;
      for (const k of [-1, 0, 1]) {
        const u = dc + k * L * 0.5;
        for (const v of [-2.2, -1.2]) {
          const x = p.x + p.nx * u + p.tx * v, z = p.z + p.nz * u + p.tz * v;
          ctx.beginPath();
          ctx.moveTo(x + p.nx * 0.55 - p.tx * 0.35, z + p.nz * 0.55 - p.tz * 0.35);
          ctx.lineTo(x + p.tx * 0.35, z + p.tz * 0.35);
          ctx.lineTo(x - p.nx * 0.55 - p.tx * 0.35, z - p.nz * 0.55 - p.tz * 0.35);
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          ctx.lineWidth = 0.34; ctx.strokeStyle = passe ? 'rgba(255,255,255,.4)' : K.parcours.flecheBord; ctx.stroke();
          ctx.lineWidth = 0.2; ctx.strokeStyle = col; ctx.stroke();
        }
      }
    }
    // Portique vu de dessus : poteaux de bambou jaune sur les deux berges et la barre en travers.
    const ex = p.nx * 0.7, ez = p.nz * 0.7;
    trait(ctx, ax + ex, az + ez, bx - ex, bz - ez, 0.26, sorte === 'point' ? K.parcours.poteauPoint : K.parcours.bambou);
    rond(ctx, ax + ex, az + ez, 0.36, sorte === 'point' ? K.parcours.poteauPoint : K.parcours.bambou, K.parcours.cadre, 0.08);
    rond(ctx, bx - ex, bz - ez, 0.36, sorte === 'point' ? K.parcours.poteauPoint : K.parcours.bambou, K.parcours.cadre, 0.08);
  }

  const decor = (g, d) => DECOR[d.type](g, d, d.taille, C);

  function majEffets(e, l, w, dt, lite) {
    // Sillage : une boucle d'écume tous les 0,9 m parcourus.
    if (!l.boom) {
      e.dist += Math.hypot(l.x - e.px, l.z - e.pz);
      if (e.dist > 1.4 && Math.hypot(l.vx, l.vz) > 0.6) { e.dist = 0; e.sillage.push({ x: l.x, z: l.z, age: 0 }); if (e.sillage.length > 18) e.sillage.shift(); }
    }
    e.px = l.x; e.pz = l.z;
    for (const s of e.sillage) s.age += dt;
    while (e.sillage.length && e.sillage[0].age > 1.2) e.sillage.shift();
    // Nuages des pets : des petites boules vertes qui sortent derrière les fesses et s'étalent.
    const max = lite ? 70 : 120, debit = lite ? 8 : 16;
    if (!l.boom) {
      l.joueurs.forEach((j, i) => {
        if (!j.pete) return;
        e.acc[i] = (e.acc[i] || 0) + dt * debit;
        while (e.acc[i] >= 1 && e.nuages.length < max) {
          e.acc[i] -= 1;
          const ang = j.angle + (Math.random() - 0.5) * 0.7;
          const lx = Math.sin(ang), lz = Math.cos(ang); // vers l'extérieur
          const sa = Math.sin(l.a), ca = Math.cos(l.a);
          const wx = lx * ca + lz * sa, wz = -lx * sa + lz * ca;
          const sp = 1.6 + Math.random() * 1.4;
          e.nuages.push({ x: l.x + wx * 1.95, z: l.z + wz * 1.95, vx: wx * sp + l.vx * 0.3, vz: wz * sp + l.vz * 0.3, age: 0, vie: 1.4 + Math.random() * 1.1, r: 0.16 + Math.random() * 0.1, g: 0.45 + Math.random() * 0.4, c: Math.random() < 0.5 ? 0 : 1 });
        }
      });
    }
    for (let k = e.nuages.length - 1; k >= 0; k--) {
      const n = e.nuages[k];
      n.age += dt;
      if (n.age > n.vie) { e.nuages.splice(k, 1); continue; }
      const fr = Math.exp(-dt * 1.8);
      n.vx *= fr; n.vz *= fr; n.x += n.vx * dt; n.z += n.vz * dt;
    }
    // Gouttes (éclatement, retombée, chocs).
    for (let k = e.gouttes.length - 1; k >= 0; k--) {
      const g = e.gouttes[k];
      g.age += dt;
      if (g.age > g.vie) { e.gouttes.splice(k, 1); continue; }
      g.x += g.vx * dt; g.z += g.vz * dt; g.vx *= Math.exp(-dt * 2); g.vz *= Math.exp(-dt * 2);
    }
  }

  const eclabousser = (e, x, z, n, force = 1) => {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TOUR, v = (1 + Math.random() * 3) * force;
      e.gouttes.push({ x, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, age: 0, vie: 0.5 + Math.random() * 0.5, r: 0.08 + Math.random() * 0.1 });
    }
  };

  function dessinerNuages(e) {
    // Bord clair d'abord (plus grand, transparent), puis le cœur vert.
    for (const passe of [0, 1]) {
      for (const n of e.nuages) {
        const f = n.age / n.vie, r = n.r + n.g * Math.sqrt(f);
        ctx.globalAlpha = (1 - f) * (passe ? 0.7 : 0.4);
        ctx.fillStyle = passe ? K.pet.coeur[n.c] : K.pet.bord;
        ctx.beginPath(); ctx.arc(n.x, n.z, passe ? r * 0.72 : r, 0, TOUR); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function poserHippo(hp, rouge, pas, t) {
    const f = cligne(t);
    hippoDessous(ctx, hp, rouge, pas);
    if (methode !== 'images') hippoCorps(ctx, hp, f);
    else poserLutin(ctx, images.lutin(hp.corps + (f ? '-' : 'o'), -0.5, -0.5, 0.5, 0.7, (g) => hippoCorps(g, hp, f)));
  }

  function dessinerRadeau(e, l, eq) {
    const t = temps;
    // Retombée au dernier point : le radeau descend du ciel (plus grand, puis à sa taille) et éclabousse.
    const depuis = t - l.retombe;
    if (l.retombe !== e.retombeVu) { e.retombeVu = l.retombe; e.attendPlouf = true; }
    let echelle = 1;
    if (depuis >= 0 && depuis < REGLAGES.retombe) {
      const f = depuis / REGLAGES.retombe;
      echelle = 1 + 0.9 * (1 - f) * (1 - f);
    } else if (e.attendPlouf && depuis >= REGLAGES.retombe) { e.attendPlouf = false; eclabousser(e, l.x, l.z, 18, 1.3); }
    ctx.save();
    ctx.translate(l.x, l.z);
    ctx.rotate(-l.a);
    ctx.scale(echelle, echelle);
    if (methode !== 'images') radeauDessus(ctx, EQUIPES[eq.couleur]);
    else poserLutin(ctx, images.lutin('radeau' + eq.couleur, -1.8, -1.8, 1.8, 1.8, (g) => radeauDessus(g, EQUIPES[eq.couleur])));
    l.joueurs.forEach((j, i) => {
      const hp = HIPPOS[j.hippo % HIPPOS.length];
      const r = REGLAGES.hippo.bord;
      ctx.save();
      ctx.translate(Math.sin(j.angle) * r, Math.cos(j.angle) * r);
      ctx.rotate(Math.PI - j.angle);
      // Pas chassés : une phase qui avance quand il glisse.
      e.pas[i] = (e.pas[i] || 0) + (j.glisse ? Math.abs(j.glisse) * 0.05 : 0);
      poserHippo(hp, j.rouge, e.pas[i], t + i * 1.3);
      ctx.restore();
    });
    ctx.restore();
  }

  function dessinerEclatement(e, l, eq) {
    const b = l.boom, f = temps - b.t;
    if (e.boomVu !== b.t) { e.boomVu = b.t; e.plouf.clear(); eclabousser(e, b.x, b.z, 26, 1.6); }
    // Morceaux du tube, du boudin et du plancher qui partent dans tous les sens, freinés par l'eau.
    const n = 16, fr = (1 - Math.exp(-f * 2.4)) / 2.4;
    const fade = Math.max(0, 1 - Math.max(0, f - 1.1) / 0.6);
    ctx.globalAlpha = fade;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TOUR + ((b.graine * 7 + k * 13) % 10) * 0.05;
      const v = 3 + ((b.graine + k * 31) % 7) * 0.5;
      const x = b.x + Math.sin(a) * (0.8 + v * fr) + b.vx * fr, z = b.z + Math.cos(a) * (0.8 + v * fr) + b.vz * fr;
      ctx.save(); ctx.translate(x, z); ctx.rotate(a + f * (k % 2 ? 4 : -4));
      const col = k % 3 === 0 ? K.radeau.boudin : k % 3 === 1 ? K.radeau.tube : K.radeau.plancher;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(0, 0, 0.42, 0.16, 0, 0, TOUR); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Les hippos sont projetés en l'air (plus grands), puis retombent dans l'eau et flottent.
    l.joueurs.forEach((j, i) => {
      const a = j.angle + l.a + Math.PI; // direction dans le monde (cap)
      const dist = 1.5 + 2.6 * Math.min(1, f / 1.1);
      const x = b.x + Math.sin(a) * dist, z = b.z + Math.cos(a) * dist;
      const haut = Math.max(0, Math.sin(Math.min(1, f / 1.1) * Math.PI));
      if (f > 1.1 && !e.plouf.has(i + ':' + b.t)) { e.plouf.add(i + ':' + b.t); eclabousser(e, x, z, 8, 0.8); }
      ctx.save(); ctx.translate(x, z); ctx.rotate(-(a + f * 5 * (1 - Math.min(1, f / 1.1))));
      const s = 1 + haut * 0.7;
      ctx.scale(s, s);
      poserHippo(HIPPOS[j.hippo % HIPPOS.length], j.rouge, 0, temps);
      ctx.restore();
    });
  }

  function dessinerGouttes(e) {
    ctx.fillStyle = '#ffffff';
    for (const g of e.gouttes) {
      ctx.globalAlpha = 1 - g.age / g.vie;
      ctx.beginPath(); ctx.arc(g.x, g.z, g.r, 0, TOUR); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const ECR = {};
  /** Barre d'avancée de toutes les lignes (la ligne i en gros) de bx0 à bx1, à la hauteur by. */
  function barre(i, l, w, info, bx0, bx1, by) {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx0, by - 3, bx1 - bx0, 6, 3) : ctx.rect(bx0, by - 3, bx1 - bx0, 6); ctx.fill();
    for (const pct of c.points.map((s) => (s - c.depart) / (c.arrivee - c.depart))) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(bx0 + (bx1 - bx0) * pct - 1, by - 5, 2, 10); }
    w.lanes.forEach((o, k) => {
      if (k === i) return;
      ctx.fillStyle = EQUIPES[(info.equipes[k] || { couleur: k }).couleur].fond;
      ctx.beginPath(); ctx.arc(bx0 + (bx1 - bx0) * avancee(o, c), by, 4, 0, TOUR); ctx.fill();
    });
    ctx.fillStyle = EQUIPES[(info.equipes[i] || { couleur: i }).couleur].fond; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx0 + (bx1 - bx0) * avancee(l, c), by, 7, 0, TOUR); ctx.fill(); ctx.stroke();
  }
  function entete(i, l, w, eq, x0, colW, place, info) {
    if (info.compact) {
      // Téléphone : l'équipe est dans la pastille de la manette, les messages au milieu ; ici, la barre d'avancée, en
      // bas entre le joystick et le bouton.
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bw = Math.min(colW * 0.3, 260), cx = x0 + colW / 2, by = H - 20;
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - bw / 2 - 12, by - 11, bw + 24, 22, 11) : ctx.rect(cx - bw / 2 - 12, by - 11, bw + 24, 22); ctx.fill();
      barre(i, l, w, info, cx - bw / 2, cx + bw / 2, by);
      ctx.restore();
      return;
    }
    const pad = Math.max(6, colW * 0.03), hh = Math.max(42, Math.min(H * 0.13, 92)), ww = colW - pad * 2;
    const e = lanes[i];
    // Bandeau et grand message : des images refaites seulement quand leur texte (ou la police, la taille) change.
    const place2 = l.fin != null ? place : 0;
    const cle = `${W}|${H}|${dpr}|${POLICE.n}|${colW}|${eq.titre}|${eq.couleur}|${l.cp}|${l.fin}|${place2}|${l.morts}|${nomsDe(eq)}`;
    if (e.bandeauCle !== cle) { e.bandeauCle = cle; e.bandeau = toile(e.bandeau, ww, hh, (g) => bandeau(g, l, eq, place, colW, pad, ww, hh)); }
    let gros = '', petit = '';
    if (l.boom) { gros = 'Éclaté !'; petit = l.cp ? `Retour au point ${l.cp}` : 'Retour au départ'; }
    else if (l.fin != null) { gros = place === 1 ? '1er !' : `${place}e`; petit = temps2(l.fin); }
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(e.bandeau, net(x0 + pad), net(pad + haut), e.bandeau.width / dpr, e.bandeau.height / dpr);
    // Barre d'avancée en bas de la colonne : toutes les équipes, la sienne en gros.
    barre(i, l, w, info, x0 + pad * 2, x0 + pad + ww - pad, H - pad - 10);
    // Grand message au milieu de la colonne : éclaté, arrivé.
    if (gros) {
      const gs = Math.max(20, Math.min(colW * 0.16, H * 0.09)), mh = gs * 2.2, cleG = gros + petit + '|' + cle;
      if (e.grosCle !== cleG) { e.grosCle = cleG; e.gros = toile(e.gros, colW, mh, (g) => grandMessage(g, gros, petit, colW / 2, gs, l.boom ? '#ffd2c8' : '#ffffff')); }
      ctx.drawImage(e.gros, net(x0), net(H * 0.36 - gs * 0.75), e.gros.width / dpr, e.gros.height / dpr);
    }
    ctx.restore();
  }
  const net = (v) => Math.round(v * dpr) / dpr; // pile sur un pixel : texte net
  const nomsDe = (eq) => { let t = ''; for (const j of eq.joueurs) t += j.nom + j.hippo + ','; return t; };
  /** Petite image (tailles en px CSS) peinte à la finesse de l'écran ; la même toile resert. */
  function toile(cv, w, h, peindre) {
    const t = cv || document.createElement('canvas');
    t.width = Math.ceil(w * dpr); t.height = Math.ceil(h * dpr);
    const g = t.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    peindre(g);
    return t;
  }
  function grandMessage(g, gros, petit, cx, gs, couleur) {
    const y = gs * 0.75;
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(30,20,40,.85)';
    g.font = `700 ${gs}px Fredoka, system-ui, sans-serif`; g.lineWidth = gs * 0.16;
    g.strokeText(gros, cx, y); g.fillStyle = couleur; g.fillText(gros, cx, y);
    g.font = `600 ${gs * 0.45}px Fredoka, system-ui, sans-serif`; g.lineWidth = gs * 0.09;
    g.strokeText(petit, cx, y + gs * 0.7); g.fillStyle = '#fff'; g.fillText(petit, cx, y + gs * 0.7);
  }
  /** Bandeau de l'équipe : nom, point de passage (ou place), joueurs, éclatés. */
  function bandeau(g, l, eq, place, colW, pad, ww, hh) {
    const coul = EQUIPES[eq.couleur];
    g.fillStyle = 'rgba(255,255,255,.92)';
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, ww, hh, 12) : g.rect(0, 0, ww, hh); g.fill();
    g.fillStyle = coul.fond;
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, ww, hh * 0.5, [12, 12, 0, 0]) : g.rect(0, 0, ww, hh * 0.5); g.fill();
    const fs = Math.max(12, Math.min(hh * 0.3, colW * 0.075));
    g.font = `700 ${fs}px Fredoka, system-ui, sans-serif`;
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#fff';
    const droite = l.fin != null ? `${place}${place === 1 ? 'er' : 'e'}` : `Point ${l.cp}/${c.points.length}`;
    const dw = g.measureText(droite).width;
    g.fillText(raccourcir(g, eq.titre, ww - dw - pad * 3), pad, hh * 0.26);
    g.textAlign = 'right'; g.fillText(droite, ww - pad, hh * 0.26);
    // Joueurs (pastille de la couleur de leur hippo) et morts.
    const fs2 = Math.max(10, fs * 0.72);
    g.font = `600 ${fs2}px Fredoka, system-ui, sans-serif`;
    g.textAlign = 'left';
    let cx = pad;
    const morts = l.morts ? `${l.morts} ${l.morts > 1 ? 'éclatés' : 'éclaté'}` : '';
    const reste = morts ? g.measureText(morts).width + pad : 0;
    for (const jj of eq.joueurs) {
      const hp = HIPPOS[jj.hippo % HIPPOS.length];
      const r = fs2 * 0.38;
      if (cx + r * 2 > ww - reste - pad) break;
      g.fillStyle = hp.corps; g.beginPath(); g.arc(cx + r, hh * 0.75, r, 0, TOUR); g.fill();
      cx += r * 2 + 3;
      g.fillStyle = '#2a2433';
      const nm = raccourcir(g, jj.nom, Math.max(24, (ww - reste) / eq.joueurs.length - r * 2 - 10));
      g.fillText(nm, cx, hh * 0.75);
      cx += g.measureText(nm).width + 8;
    }
    if (morts) { g.textAlign = 'right'; g.fillStyle = '#9a3b3b'; g.fillText(morts, ww - pad, hh * 0.75); }
  }
  function raccourcir(g, t, max) {
    if (g.measureText(t).width <= max) return t;
    let s = t;
    while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }

  const COLS = [], PAS = 1 / 60;
  /** La ligne telle qu'elle sera `avance` secondes après le dernier pas (copie réutilisée, la partie n'est pas touchée). */
  function avancer(e, l, avance) {
    if (!avance || l.boom) return l;
    const v = Object.assign(e.ligne || (e.ligne = {}), l);
    v.x += l.vx * avance; v.z += l.vz * avance; v.a += l.w * avance;
    return v;
  }
  function draw(w, info, dt) {
    if (!W || finesse(info.lite) !== dpr || (taille && (taille.w !== W || taille.h !== H))) resize();
    if (!W || !w || !w.lanes) return;
    suivreParcours(w.parcours);
    // La course avance par pas de 1/60 s, l'écran rarement au même rythme (50 images/s, télé qui peine…) : on dessine à l'instant
    // exact, un peu après le dernier pas. Sans ça, une image avance d'un pas et la suivante de deux : ça saccade.
    const avance = Math.min(PAS, w.acc || 0);
    temps = w.t + avance;
    // Les lignes montrées (celles reçues en bref ne le sont pas), une colonne chacune.
    COLS.length = 0;
    if (info.voir) { for (const k of info.voir) if (w.lanes[k] && !w.lanes[k].bref) COLS.push(k); }
    else for (let k = 0; k < w.lanes.length; k++) if (!w.lanes[k].bref) COLS.push(k);
    const n = Math.max(1, COLS.length), colW = W / n;
    const lite = !!info.lite;
    if (!COLS.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = C.sol; ctx.fillRect(0, 0, cv.width, cv.height); }
    for (let col = 0; col < COLS.length; col++) {
      const i = COLS[col];
      const e = effets(i), l = avancer(e, w.lanes[i], avance), eq = info.equipes[i] || (e.vide = e.vide || { titre: '', couleur: i, joueurs: [] });
      const x0 = col * colW;
      e.vu = l;
      const cam = suivre(e, l, w, dt, x0, colW, info);
      if (col === 0) { tuiles.echelle(cam.k * dpr); images.echelle(cam.k * dpr); }
      majEffets(e, l, w, dt, lite);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath(); ctx.rect(x0, 0, colW, H); ctx.clip();
      repere(cam);
      sol(cam, colW);
      const vue = Math.hypot(colW, H) / cam.k;
      const sCam = c.chemin.localiser(cam.x, cam.z, l.idx, 30, ECR).s;
      const s0 = sCam - vue * 0.75, s1 = sCam + vue * 0.75;
      courant(cam, Math.max(0, s0), Math.min(c.longueur, s1));
      for (let k = 0; k < c.points.length; k++) {
        const s = c.points[k], passe = l.cp > k;
        if (s < s0 - 5 || s > s1 + 5) continue;
        const p = c.chemin.a(s, 0, P), r = p.largeur / 2 + 1.6;
        if (methode !== 'images') ligneTravers(ctx, s, 'point', passe);
        else poserLutin(ctx, images.lutin('point' + k + passe, p.x - r, p.z - r, p.x + r, p.z + r, (g) => ligneTravers(g, s, 'point', passe)));
      }
      for (const s of e.sillage) {
        const f = s.age / 1.2;
        ctx.globalAlpha = (1 - f) * 0.3;
        rond(ctx, s.x, s.z, 1.65 + f * 0.9, null, K.eau.ecume, 0.1);
      }
      ctx.globalAlpha = 1;
      for (const o of c.obstacles) if (o.smax > s0 && o.smin < s1) { if (methode === 'images') poserObstacle(ctx, images, o, temps); else dessinerObstacle(ctx, o, temps); }
      dessinerNuages(e);
      if (l.boom) dessinerEclatement(e, l, eq); else dessinerRadeau(e, l, eq);
      dessinerGouttes(e);
      ctx.restore();
      entete(i, l, w, eq, x0, colW, info.places ? info.places[i] : 0, info);
    }
    tuiles.fin();
    // Séparations entre les colonnes.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(40,24,30,.55)';
    for (let i = 1; i < n; i++) ctx.fillRect(Math.round(i * colW) - 2, 0, 4, H);
  }

  return { resize, draw, calibrer, methode: (m) => { methode = m; }, etat: () => ({ parcours: c.id, W, H, temps, cols: COLS.slice(), methode, essai: METHODE.ms, cache: { ...tuiles.etat(), images: images.nombre() }, lanes: lanes.map((e) => ({ vu: e.vu && { x: e.vu.x, z: e.vu.z, a: e.vu.a }, nuages: e.nuages.length, cam: e.cam && { x: e.cam.x, z: e.cam.z, a: e.cam.a, k: e.cam.k } })) }), choc: (i, x, z) => eclabousser(effets(i), x, z, 6, 0.6) };
}

/** Temps lisible : 1:42 (ou 42,3 s sous une minute). */
export function temps2(s) {
  if (s == null) return '';
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} s`;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** Tête de hippo vue de dessus pour les téléphones et les écrans d'équipes (canvas 2D carré). */
export function dessinerHippo(cv, hippo, rouge = 0) {
  const g = cv.getContext('2d'), s = cv.width;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, s, s);
  g.translate(s / 2, s / 2); g.scale(s / 1.5, -s / 1.5);
  hippoDessus(g, HIPPOS[hippo % HIPPOS.length], rouge, 0, 1);
}

/**
 * Petit plan d'un parcours (SVG en texte, fait seulement de nombres et de nos couleurs) : le chenal du départ (à gauche) à
 * l'arrivée, ses obstacles et ses points de passage. Pour la carte du choix (téléphone) et l'écran des équipes (télé).
 */
const PLANS = new Map();
export function planParcours(id) {
  if (PLANS.has(id)) return PLANS.get(id);
  const c = course(id), C = c.couleurs, r1 = (v) => Math.round(v * 10) / 10;
  const ici = (s, d = 0) => { const p = c.chemin.a(s, d); return [r1(p.z), r1(-p.x)]; };
  const pts = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let s = 0; s <= c.longueur; s += 3) { const q = ici(s); pts.push(q); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  // Toujours le même cadre large, le dessin au milieu.
  const L = Math.max(x1 - x0 + 34, (y1 - y0 + 34) * 2.2), l = L / 2.2, vx = (x0 + x1 - L) / 2, vy = (y0 + y1 - l) / 2, e = L / 100;
  const ligne = 'M' + pts.map((q) => q.join(' ')).join('L');
  const trace = (coul, w) => `<path d="${ligne}" fill="none" stroke="${coul}" stroke-width="${r1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const point = ([x, y], r, coul) => `<circle cx="${x}" cy="${y}" r="${r1(r)}" fill="${coul}"/>`;
  let o = '';
  for (const b of c.obstacles) {
    if (b.type === 'ilot') o += point(ici(b.s, b.d), 1.5 * e, C.ilotSable);
    else if (b.type === 'rouleaux') o += point(ici((b.s0 + b.s1) / 2, b.cote * 2), 1.3 * e, K.obstacles.rouleau);
    else o += point(ici(b.s, b.d || 0), (b.type === 'bouee' ? 1.1 : 1.9) * e, b.type === 'bouee' ? K.obstacles.bouee : K.obstacles.croixBras);
  }
  const fin = ici(c.arrivee);
  const svg = `<svg viewBox="${r1(vx)} ${r1(vy)} ${r1(L)} ${r1(l)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="${r1(vx - L)}" y="${r1(vy - l)}" width="${r1(L * 3)}" height="${r1(l * 3)}" fill="${C.sol}"/>`
    + trace(C.berge, 9.6 * e) + trace(C.eau, 7.4 * e) + o
    + point(ici(c.depart), 3 * e, '#ffffff') + point(ici(c.depart), 1.8 * e, K.radeau.tube)
    + point(fin, 3 * e, '#ffffff') + point(fin, 1.8 * e, '#20232a') + '</svg>';
  PLANS.set(id, svg);
  return svg;
}
