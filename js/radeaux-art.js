// La course des radeaux (2D) : le dessin vu de dessus, une colonne par équipe (canvas 2D, aucune image).
// Chaque colonne suit son radeau : la caméra tourne avec le chenal pour qu'il monte toujours vers le haut de l'écran.
// Télé : toutes les colonnes. Téléphone (mode Online) : son radeau seul, en grand derrière la manette (`compact` :
// pas de bandeau, la barre d'avancée en bas), ou toutes les colonnes une fois arrivé.
// Couleurs : celles du radeau 3D (js/radeau/config.js, bloc COULEURS) ; ne pas en écrire d'autres ici, sauf les couleurs
// des équipes (EQUIPES) et quelques ombres.
// Repère du monde : celui du chemin (x = gauche quand on regarde vers +z). Vu de dessus avec +z en haut, +x est à gauche :
// l'écran reçoit (−x, −z) × échelle, c'est une rotation (pas un miroir).
import { CONFIG as C3D } from './radeau/config.js';
import { couleurJauge } from './radeau/hippos.js';
import { course, formes, etatObstacle, TAILLES, REGLAGES, avancee } from './radeaux-core.js';
import { ratioDessin } from './online/tele-qualite.js';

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

/** Bords de l'eau, calculés une fois : pour chaque point du chemin, le bord gauche et le bord droit. */
let BORDS = null;
function bords() {
  if (BORDS) return BORDS;
  const c = course(), pts = c.chemin.points, n = pts.length;
  const g = new Float32Array(n * 2), d = new Float32Array(n * 2), gi = new Float32Array(n * 2), di = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = c.chemin.a(Math.min(c.longueur, i * c.chemin.pas));
    const L = p.largeur / 2;
    g[i * 2] = p.x + p.nx * (p.dc + L); g[i * 2 + 1] = p.z + p.nz * (p.dc + L);
    d[i * 2] = p.x + p.nx * (p.dc - L); d[i * 2 + 1] = p.z + p.nz * (p.dc - L);
    gi[i * 2] = p.x + p.nx * (p.dc + L - 0.8); gi[i * 2 + 1] = p.z + p.nz * (p.dc + L - 0.8);
    di[i * 2] = p.x + p.nx * (p.dc - L + 0.8); di[i * 2 + 1] = p.z + p.nz * (p.dc - L + 0.8);
  }
  BORDS = { n, g, d, gi, di, pas: c.chemin.pas };
  return BORDS;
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
  const fesses = couleurJauge(C3D, hp, rouge);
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
  const cligne = (t % 4.3) < 0.12;
  for (const s of [-1, 1]) {
    rond(ctx, s * 0.1, 0.36, 0.065, K.yeux.blanc);
    if (!cligne) rond(ctx, s * 0.1, 0.38, 0.035, K.yeux.pupille);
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
// Obstacles (vus de dessus), dessinés à l'instant t.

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
    case 'plaque': {
      const T = TAILLES.plaque;
      formes(o, t, (type, ax, az, bx, bz) => {
        if (type !== 's') return;
        piquesSegment(ctx, ax, az, bx, bz, T.epaisseur * 0.4, T.clou, 0.38);
        trait(ctx, ax, az, bx, bz, T.epaisseur + 0.16, O.plaque, 'butt');
        trait(ctx, ax, az, bx, bz, 0.06, tinte(O.plaque, 0.25), 'butt');
      });
      rond(ctx, o.x, o.z, T.poteau, O.plaquePoteau);
      rond(ctx, o.x, o.z, T.poteau * 0.6, O.plaqueHaut);
      break;
    }
    case 'barriere': {
      const T = TAILLES.barriere;
      formes(o, t, (type, ax, az, bx, bz) => {
        rondinPiques(ctx, ax, az, bx, bz, T.rayon, T.piques, O.croixBras, O.croixCorde);
        rond(ctx, ax, az, 0.32, O.moyeu);
      });
      break;
    }
    case 'rondin': {
      const T = TAILLES.rondin;
      formes(o, t, (type, ax, az, bx, bz) => rondinPiques(ctx, ax, az, bx, bz, T.rayon, T.piques, O.rondin, O.embout));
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
      ctx.fillStyle = O.ilotBord; ctx.fill();
      ctx.save(); ctx.translate(o.x, o.z); ctx.scale(0.82, 0.82); ctx.translate(-o.x, -o.z);
      ctx.fillStyle = O.ilotSable; ctx.fill();
      ctx.restore();
      break;
    }
    default: break;
  }
}

// ---------------------------------------------------------------------------------------------------
// La scène : une colonne par ligne de course.

/**
 * createPiste(canvas, { haut }) → { resize(), draw(monde, info, dt), etat() }.
 * haut : place laissée en haut de l'écran (px, boutons de la manette du téléphone) au-dessus des bandeaux.
 * info = { equipes: [{ titre, couleur (index d'EQUIPES), joueurs: [{ nom, hippo }] }], places: [rang par ligne],
 *          lite: mode allégé (moins de particules), voir: [lignes à montrer] (toutes sinon), compact: une seule
 *          colonne sans bandeau (barre d'avancée en bas), vue: mètres de chenal visibles en hauteur (22),
 *          cy: hauteur du radeau à l'écran (0 = en haut, 1 = en bas ; 0,64) }.
 * Une ligne reçue « en bref » (l.bref : un radeau qu'on ne regarde pas) n'est pas dessinée, seulement sur la barre.
 */
export function createPiste(cv, { haut = 0 } = {}) {
  const ctx = cv.getContext('2d');
  const c = course();
  bords();
  let W = 0, H = 0, dpr = 1, temps = 0;
  const lanes = []; // effets par ligne : caméra, nuages, sillage, morceaux
  const P = {};

  function resize() {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = ratioDessin(document.documentElement.classList.contains('lite'));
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

  function eau(cam, s0, s1, w) {
    const B = BORDS, i0 = Math.max(0, Math.floor(s0 / B.pas)), i1 = Math.min(B.n - 1, Math.ceil(s1 / B.pas));
    const poly = (G, D, fill) => {
      ctx.beginPath();
      ctx.moveTo(G[i0 * 2], G[i0 * 2 + 1]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(G[i * 2], G[i * 2 + 1]);
      for (let i = i1; i >= i0; i--) ctx.lineTo(D[i * 2], D[i * 2 + 1]);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    // Bord du chenal : bande orange basse, puis l'eau (plus claire près des bords).
    ctx.lineJoin = 'round';
    for (const [G, col, lw] of [[B.g, tinte(K.decor.sol, -0.18), 1.1], [B.d, tinte(K.decor.sol, -0.18), 1.1]]) {
      ctx.beginPath(); ctx.moveTo(G[i0 * 2], G[i0 * 2 + 1]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(G[i * 2], G[i * 2 + 1]);
      ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
    }
    poly(B.g, B.d, K.eau.bord);
    poly(B.gi, B.di, K.eau.eau);
    // Bambou le long des berges (trait vert avec des nœuds).
    for (const G of [B.g, B.d]) {
      ctx.beginPath(); ctx.moveTo(G[i0 * 2], G[i0 * 2 + 1]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(G[i * 2], G[i * 2 + 1]);
      ctx.lineWidth = 0.22; ctx.strokeStyle = K.decor.bambou; ctx.stroke();
      ctx.fillStyle = K.decor.bambouNoeud;
      for (let i = i0 - (i0 % 3); i <= i1; i += 3) { if (i < i0) continue; ctx.beginPath(); ctx.arc(G[i * 2], G[i * 2 + 1], 0.15, 0, TOUR); ctx.fill(); }
    }
    // Courant des toboggans : traînées blanches qui défilent.
    ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 0.12; ctx.lineCap = 'round';
    ctx.beginPath();
    const pasT = 2.6;
    for (let s = Math.floor(s0 / pasT) * pasT; s < s1; s += pasT) {
      const p = c.chemin.a(Math.max(0, Math.min(c.longueur, s)), 0, P);
      if (p.courant <= 0.01) continue;
      const decal = (temps * REGLAGES.eau.courant * p.courant) % pasT;
      for (let k = -1; k <= 1; k++) {
        const jit = Math.sin(s * 12.9 + k * 4.1) * 0.6;
        const ss = s + decal + jit, q = c.chemin.a(Math.max(0, Math.min(c.longueur, ss)), p.dc + k * p.largeur * 0.27, P);
        ctx.moveTo(q.x - q.tx * 0.55, q.z - q.tz * 0.55); ctx.lineTo(q.x + q.tx * 0.55, q.z + q.tz * 0.55);
      }
    }
    ctx.stroke();
  }

  /** Ligne en travers du chenal en s (départ, points, arrivée). */
  function ligneTravers(s, sorte, passe) {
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

  function decor(cam, rayon) {
    for (const d of c.decor) {
      if (Math.abs(d.x - cam.x) > rayon || Math.abs(d.z - cam.z) > rayon) continue;
      const t = d.taille;
      if (d.type === 'arbre') {
        rond(ctx, d.x + 0.25 * t, d.z - 0.25 * t, 1.1 * t, 'rgba(0,0,0,.14)');
        rond(ctx, d.x, d.z, 1.05 * t, K.decor.feuillage[0]);
        rond(ctx, d.x - 0.25 * t, d.z + 0.25 * t, 0.62 * t, K.decor.feuillage[1]);
      } else if (d.type === 'rocher') {
        rond(ctx, d.x + 0.15, d.z - 0.15, 0.7 * t, 'rgba(0,0,0,.15)');
        rond(ctx, d.x, d.z, 0.65 * t, K.decor.rocher);
        rond(ctx, d.x - 0.15 * t, d.z + 0.15 * t, 0.3 * t, tinte(K.decor.rocher, 0.25));
      } else if (d.type === 'buisson') {
        for (let k = 0; k < 3; k++) rond(ctx, d.x + Math.cos(d.a + k * 2.1) * 0.35 * t, d.z + Math.sin(d.a + k * 2.1) * 0.35 * t, 0.42 * t, K.decor.herbe);
      } else {
        // Plateau rouge saumon en couches (vu de dessus : marches de plus en plus petites).
        const f = K.decor.falaises;
        for (let k = 0; k < 3; k++) {
          ctx.save(); ctx.translate(d.x, d.z); ctx.rotate(d.a);
          ctx.fillStyle = k === 2 ? K.decor.falaiseDessus : f[k];
          const s = (1.9 - k * 0.45) * t;
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-s, -s * 0.8, s * 2, s * 1.6, 0.3 * t) : ctx.rect(-s, -s * 0.8, s * 2, s * 1.6); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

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

  function dessinerRadeau(e, l, w, eq) {
    const t = w.t;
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
    radeauDessus(ctx, EQUIPES[eq.couleur]);
    l.joueurs.forEach((j, i) => {
      const hp = HIPPOS[j.hippo % HIPPOS.length];
      const r = REGLAGES.hippo.bord;
      ctx.save();
      ctx.translate(Math.sin(j.angle) * r, Math.cos(j.angle) * r);
      ctx.rotate(Math.PI - j.angle);
      // Pas chassés : une phase qui avance quand il glisse.
      e.pas[i] = (e.pas[i] || 0) + (j.glisse ? Math.abs(j.glisse) * 0.05 : 0);
      hippoDessus(ctx, hp, j.rouge, e.pas[i], t + i * 1.3);
      ctx.restore();
    });
    ctx.restore();
  }

  function dessinerEclatement(e, l, w, eq) {
    const b = l.boom, f = w.t - b.t;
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
      hippoDessus(ctx, HIPPOS[j.hippo % HIPPOS.length], j.rouge, 0, w.t);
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
      ctx.beginPath(); ctx.arc(bx0 + (bx1 - bx0) * avancee(o), by, 4, 0, TOUR); ctx.fill();
    });
    ctx.fillStyle = EQUIPES[(info.equipes[i] || { couleur: i }).couleur].fond; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx0 + (bx1 - bx0) * avancee(l), by, 7, 0, TOUR); ctx.fill(); ctx.stroke();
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
    const coul = EQUIPES[eq.couleur], pad = Math.max(6, colW * 0.03), hh = Math.max(42, Math.min(H * 0.13, 92));
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Bandeau de l'équipe en haut de la colonne.
    const x = x0 + pad, y = pad + haut, ww = colW - pad * 2;
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, ww, hh, 12) : ctx.rect(x, y, ww, hh); ctx.fill();
    ctx.fillStyle = coul.fond;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, ww, hh * 0.5, [12, 12, 0, 0]) : ctx.rect(x, y, ww, hh * 0.5); ctx.fill();
    const fs = Math.max(12, Math.min(hh * 0.3, colW * 0.075));
    ctx.font = `700 ${fs}px Fredoka, system-ui, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    const droite = l.fin != null ? `${place}${place === 1 ? 'er' : 'e'}` : `Point ${l.cp}/${c.points.length}`;
    const dw = ctx.measureText(droite).width;
    ctx.fillText(raccourcir(eq.titre, ww - dw - pad * 3), x + pad, y + hh * 0.26);
    ctx.textAlign = 'right'; ctx.fillText(droite, x + ww - pad, y + hh * 0.26);
    // Joueurs (pastille de la couleur de leur hippo) et morts.
    const fs2 = Math.max(10, fs * 0.72);
    ctx.font = `600 ${fs2}px Fredoka, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    let cx = x + pad;
    const morts = l.morts ? `${l.morts} ${l.morts > 1 ? 'éclatés' : 'éclaté'}` : '';
    const place2 = morts ? ctx.measureText(morts).width + pad : 0;
    for (const jj of eq.joueurs) {
      const hp = HIPPOS[jj.hippo % HIPPOS.length];
      const r = fs2 * 0.38;
      if (cx + r * 2 > x + ww - place2 - pad) break;
      ctx.fillStyle = hp.corps; ctx.beginPath(); ctx.arc(cx + r, y + hh * 0.75, r, 0, TOUR); ctx.fill();
      cx += r * 2 + 3;
      ctx.fillStyle = '#2a2433';
      const nm = raccourcir(jj.nom, Math.max(24, (ww - place2) / eq.joueurs.length - r * 2 - 10));
      ctx.fillText(nm, cx, y + hh * 0.75);
      cx += ctx.measureText(nm).width + 8;
    }
    if (morts) { ctx.textAlign = 'right'; ctx.fillStyle = '#9a3b3b'; ctx.fillText(morts, x + ww - pad, y + hh * 0.75); }
    // Barre d'avancée en bas de la colonne : toutes les équipes, la sienne en gros.
    barre(i, l, w, info, x + pad, x + ww - pad, H - pad - 10);
    // Grand message au milieu de la colonne : éclaté, arrivé.
    let gros = '', petit = '';
    if (l.boom) { gros = 'Éclaté !'; petit = l.cp ? `Retour au point ${l.cp}` : 'Retour au départ'; }
    else if (l.fin != null) { gros = place === 1 ? '1er !' : `${place}e`; petit = temps2(l.fin); }
    if (gros) {
      const gs = Math.max(20, Math.min(colW * 0.16, H * 0.09));
      ctx.font = `700 ${gs}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = gs * 0.16; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(30,20,40,.85)';
      ctx.strokeText(gros, x0 + colW / 2, H * 0.36); ctx.fillStyle = l.boom ? '#ffd2c8' : '#ffffff'; ctx.fillText(gros, x0 + colW / 2, H * 0.36);
      ctx.font = `600 ${gs * 0.45}px Fredoka, system-ui, sans-serif`;
      ctx.lineWidth = gs * 0.09; ctx.strokeText(petit, x0 + colW / 2, H * 0.36 + gs * 0.7); ctx.fillStyle = '#fff'; ctx.fillText(petit, x0 + colW / 2, H * 0.36 + gs * 0.7);
    }
    ctx.restore();
  }
  function raccourcir(t, max) {
    if (ctx.measureText(t).width <= max) return t;
    let s = t;
    while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }

  const COLS = [];
  function draw(w, info, dt) {
    if (!W || ratioDessin(info.lite) !== dpr) resize();
    if (!W || !w || !w.lanes) return;
    temps = w.t;
    // Les lignes montrées (celles reçues en bref ne le sont pas), une colonne chacune.
    COLS.length = 0;
    if (info.voir) { for (const k of info.voir) if (w.lanes[k] && !w.lanes[k].bref) COLS.push(k); }
    else for (let k = 0; k < w.lanes.length; k++) if (!w.lanes[k].bref) COLS.push(k);
    const n = Math.max(1, COLS.length), colW = W / n;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = K.decor.sol; ctx.fillRect(0, 0, W, H);
    const lite = !!info.lite;
    COLS.forEach((i, col) => {
      const l = w.lanes[i];
      const e = effets(i), eq = info.equipes[i] || { titre: '', couleur: i, joueurs: [] };
      const x0 = col * colW;
      const cam = suivre(e, l, w, dt, x0, colW, info);
      majEffets(e, l, w, dt, lite);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, 0, colW, H); ctx.clip();
      ctx.translate(cam.cx, cam.cy); ctx.rotate(cam.a); ctx.scale(-cam.k, -cam.k); ctx.translate(-cam.x, -cam.z);
      const vue = Math.hypot(colW, H) / cam.k;
      const sCam = c.chemin.localiser(cam.x, cam.z, l.idx, 30, ECR).s;
      const s0 = sCam - vue * 0.75, s1 = sCam + vue * 0.75;
      decor(cam, vue * 0.7);
      eau(cam, Math.max(0, s0), Math.min(c.longueur, s1), w);
      ligneTravers(c.depart - 2.6, 'depart');
      c.points.forEach((s, k) => { if (s > s0 - 5 && s < s1 + 5) ligneTravers(s, 'point', l.cp > k); });
      if (c.arrivee > s0 - 5) ligneTravers(c.arrivee, 'arrivee');
      for (const s of e.sillage) {
        const f = s.age / 1.2;
        ctx.globalAlpha = (1 - f) * 0.3;
        rond(ctx, s.x, s.z, 1.65 + f * 0.9, null, K.eau.ecume, 0.1);
      }
      ctx.globalAlpha = 1;
      for (const o of c.obstacles) if (o.smax > s0 && o.smin < s1) dessinerObstacle(ctx, o, w.t);
      dessinerNuages(e);
      if (l.boom) dessinerEclatement(e, l, w, eq); else dessinerRadeau(e, l, w, eq);
      dessinerGouttes(e);
      ctx.restore();
      entete(i, l, w, eq, x0, colW, info.places ? info.places[i] : 0, info);
    });
    // Séparations entre les colonnes.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(40,24,30,.55)';
    for (let i = 1; i < n; i++) ctx.fillRect(Math.round(i * colW) - 2, 0, 4, H);
  }

  return { resize, draw, etat: () => ({ W, H, cols: COLS.slice(), lanes: lanes.map((e) => ({ nuages: e.nuages.length, cam: e.cam && { x: e.cam.x, z: e.cam.z, a: e.cam.a, k: e.cam.k } })) }), choc: (i, x, z) => eclabousser(effets(i), x, z, 6, 0.6) };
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

