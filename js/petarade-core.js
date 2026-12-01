// Pétarade : logique sans interface (radeau, pets, rivière), utilisée par l'hôte en ligne (la télé).
// Vue de dessus : une rivière qui coule de gauche à droite, un radeau en bois, un hippo par joueur assis dessus.
// Chaque hippo pousse le radeau en pétant : la poussée part de l'endroit où il est assis, dans la direction où
// il regarde. Un pet sur le côté du radeau le fait donc tourner ; pour aller droit, il faut s'accorder.
// Physique d'un corps rigide (vitesse, rotation, masse, inertie) sur l'eau : courant de la rivière, frottement
// de l'eau mesuré aux 4 coins (c'est lui qui fait tourner le radeau dans un tourbillon ou contre une berge),
// rebonds contre les berges, les rochers et les troncs. Les petits pets valent mieux qu'un long pet tenu.
// Tout l'état est fait de données (objets, tableaux, nombres) : la partie peut être enregistrée et reprise.
// Le temps est celui du monde (w.t, en secondes) : il n'avance que quand l'écran télé tourne.

export const VIEW_H = 760;       // hauteur du monde montrée par la télé (la largeur suit la forme de l'écran)

// ---------- Réglages (unités : px du monde, secondes ; forces données pour une masse 1) ----------
export const PUFF = 80;         // petit pet : élan donné d'un coup
export const HOLD = 150;        // pet tenu : poussée au début…
export const HOLD_TAU = 0.55;   // …qui faiblit vite (un long pet pousse moins qu'une série de petits)
export const GAS_PUFF = 0.2;    // un petit pet coûte 20 % du réservoir
export const GAS_HOLD = 0.55;   // un pet tenu vide 55 % du réservoir par seconde
export const GAS_REGEN = 0.45;  // le réservoir se remplit de 45 % par seconde…
export const REGEN_DELAY = 0.3; // …0,3 s après le dernier pet
export const GAS_MIN = 0.04;    // en dessous : « pfff », rien ne sort
export const PUFF_GAP = 0.15;   // deux petits pets d'un même hippo : 0,15 s au moins (les appuis trop rapprochés attendent)
export const TURN = 12;         // un hippo se tourne à 12 rad/s
export const AIMS = 32;         // directions de la manette (0 = vers la droite, 8 = vers le bas)
export const HOLD_STALE = 1.3;  // pet tenu sans nouvelles du téléphone depuis 1,3 s : il s'arrête
export const AIM_STALE = 2.6;   // visée sans nouvelles depuis 2,6 s : l'hippo ne bouge plus sur le radeau
const LIN = 0.7, QUAD = 0.0022; // frottement de l'eau (linéaire + au carré de la vitesse)
const ANG = 1.1;                // frottement en rotation, en plus de celui des coins
const REST = 0.35, FRIC = 0.25; // rebond et glissement contre les obstacles
const SUB = 1 / 120;            // pas de calcul (la physique avance par petits pas fixes, quelle que soit la télé)
const LOG_R = 24;               // épaisseur d'un tronc
const FINISH = 420;             // ligne d'arrivée : 420 px avant la fin de la rivière
export const STUCK = 10;        // radeau coincé 10 s sans avancer : on le décoince (un peu plus loin, au milieu)

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
export const aimAngle = (d) => (d * TAU) / AIMS;
export const aimIndex = (a) => ((Math.round(a / (TAU / AIMS)) % AIMS) + AIMS) % AIMS;

// ---------- Les niveaux ----------
// pts : points de passage de la rivière [x, y, demi-largeur, courant (px/s)] ; la rivière est lissée entre eux.
// Les obstacles sont placés le long de la rivière : s = distance depuis le départ, o = décalage sur le côté
// (-1 = berge du haut, 0 = milieu, 1 = berge du bas).
//   rocks : [s, o, rayon]   logs : [s, o, longueur, angle de départ (degrés), vitesse de rotation (tours/s, + = sens horaire)]
//   whirls : [s, o, rayon, sens (1 = horaire), force]   beans : [s, o]
//   par : [temps pour 3 étoiles, pour 2 étoiles] ; limit : temps maximum.
export const LEVELS = [
  {
    name: 'La balade', sub: 'Apprenez à pousser ensemble',
    pts: [[0, 0, 330, 45], [900, 0, 330, 45], [1800, -200, 320, 50], [2700, -350, 310, 50], [3600, -150, 310, 55], [4500, 150, 300, 55],
      [5400, 300, 310, 50], [6300, 150, 320, 45], [7200, 0, 330, 45], [7900, 0, 330, 40]],
    rocks: [[1500, 0.5, 55], [2500, -0.5, 60], [3300, 0, 44], [4200, -0.5, 60], [4750, 0.55, 46], [5500, 0.45, 56], [6100, -0.4, 46], [6800, 0.3, 44]],
    logs: [], whirls: [],
    beans: [[1100, -0.3], [2100, 0.4], [3700, -0.5], [4950, 0], [6350, 0.6]],
    par: [55, 85], limit: 180,
  },
  {
    name: 'Les rapides', sub: 'Gare aux rochers !',
    pts: [[0, 0, 300, 50], [900, 0, 300, 60], [1700, 250, 265, 130], [2450, 500, 260, 145], [3250, 450, 320, 65], [4050, 150, 310, 60],
      [4850, -200, 255, 135], [5600, -450, 255, 150], [6400, -400, 320, 70], [7250, -150, 320, 60], [8000, 0, 320, 50], [8700, 0, 310, 45]],
    rocks: [[1850, -0.55, 44], [2250, 0.55, 46], [2650, -0.5, 42], [3150, 0.6, 40], [5000, 0.55, 44], [5400, -0.55, 46],
      [5800, 0.5, 42], [6150, -0.45, 44], [7150, 0.55, 50], [7550, -0.5, 48]],
    logs: [[3700, 0, 170, 90, 0.14], [6600, 0, 170, 0, -0.16], [8050, 0, 160, 45, 0.15]],
    whirls: [],
    beans: [[1300, 0.3], [2450, 0], [3500, -0.55], [4500, 0.5], [5600, 0], [7050, -0.4], [8150, 0.5]],
    par: [75, 115], limit: 220,
  },
  {
    name: 'Les tourbillons', sub: 'Ne vous faites pas aspirer…',
    pts: [[0, 0, 320, 45], [900, -100, 320, 50], [1800, -400, 340, 40], [2700, -500, 340, 45], [3600, -300, 280, 70], [4300, 0, 235, 95],
      [5000, 250, 270, 60], [5900, 400, 340, 40], [6800, 250, 340, 45], [7700, 0, 320, 60], [8500, -100, 310, 50], [9300, -100, 320, 45]],
    rocks: [[1300, 0.5, 48], [3700, 0.5, 44], [4250, -0.55, 38], [4800, 0.5, 40], [7400, -0.5, 50], [8500, 0.55, 46]],
    logs: [[7950, 0, 170, 90, -0.15]],
    whirls: [[1950, 0.38, 210, 1, 125], [2900, -0.4, 200, -1, 130], [5950, -0.32, 220, 1, 135], [6850, 0.36, 200, -1, 130], [8750, 0.1, 170, 1, 110]],
    beans: [[1500, -0.4], [2450, 0.5], [3300, -0.5], [4500, 0.3], [5600, 0.55], [6400, -0.55], [7200, 0.4], [8450, -0.5]],
    par: [75, 115], limit: 220,
  },
];

// ---------- Géométrie d'un niveau (calculée une fois, jamais enregistrée dans l'état) ----------
const geoCache = new Map();

/** Rivière lissée (Catmull-Rom) et obstacles en coordonnées du monde. */
export function levelGeo(li) {
  if (geoCache.has(li)) return geoCache.get(li);
  const L = LEVELS[li];
  const cp = L.pts;
  const pts = [];
  const N = 6;
  for (let k = 0; k < cp.length - 1; k++) {
    const p0 = cp[Math.max(0, k - 1)], p1 = cp[k], p2 = cp[k + 1], p3 = cp[Math.min(cp.length - 1, k + 2)];
    for (let j = 0; j < N; j++) {
      const t = j / N, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]), hw: p1[2] + (p2[2] - p1[2]) * t, flow: p1[3] + (p2[3] - p1[3]) * t });
    }
  }
  const last = cp[cp.length - 1];
  pts.push({ x: last[0], y: last[1], hw: last[2], flow: last[3] });
  let s = 0;
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)], r = i === pts.length - 1 ? pts[i - 1] : p;
    const dx = i === pts.length - 1 ? p.x - r.x : q.x - p.x, dy = i === pts.length - 1 ? p.y - r.y : q.y - p.y, len = Math.hypot(dx, dy) || 1;
    p.s = s; p.dx = dx / len; p.dy = dy / len; p.len = i === pts.length - 1 ? 0 : len;
    s += p.len;
  });
  const g = { li, name: L.name, sub: L.sub, pts, len: s, finish: s - FINISH, par: L.par, limit: L.limit };
  g.at = (sv, o = 0) => at(g, sv, o);
  g.rocks = L.rocks.map(([sv, o, r]) => { const p = g.at(sv, o); return { x: p.x, y: p.y, r }; });
  // Troncs plantés sur un pieu au milieu de l'eau : ils tournent sur eux-mêmes (il faut passer au bon moment).
  g.logs = L.logs.map(([sv, o, len, ang, spin]) => {
    const p = g.at(sv, o);
    return { x: p.x, y: p.y, len, a: Math.atan2(p.dy, p.dx) + (ang * Math.PI) / 180, spin: spin * TAU };
  });
  g.whirls = L.whirls.map(([sv, o, r, spin, str]) => { const p = g.at(sv, o); return { x: p.x, y: p.y, r, spin, str }; });
  g.beans = L.beans.map(([sv, o]) => { const p = g.at(sv, o); return { x: p.x, y: p.y }; });
  geoCache.set(li, g);
  return g;
}

/** Point de la rivière à la distance s du départ, décalé de o (en demi-largeurs) vers la berge du bas. */
function at(g, sv, o) {
  const P = g.pts;
  let i = 0;
  while (i < P.length - 2 && P[i + 1].s <= sv) i++;
  const a = P[i], b = P[i + 1];
  const t = Math.max(0, Math.min(1, (sv - a.s) / (a.len || 1)));
  const hw = a.hw + (b.hw - a.hw) * t;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  return { x: x - a.dy * o * hw, y: y + a.dx * o * hw, hw, dx: a.dx, dy: a.dy };
}

/**
 * Où est ce point dans la rivière ? On cherche le tronçon le plus proche autour de `hint`.
 * → { i, s (distance depuis le départ, peut sortir de 0…len aux deux bouts), off (décalage en px, + = vers le bas),
 *     hw (demi-largeur), flow, dx, dy (sens du courant) }
 */
export function locate(g, x, y, hint = 0) {
  const P = g.pts, n = P.length - 1;
  let best = null, bd = Infinity;
  const i0 = Math.max(0, hint - 5), i1 = Math.min(n - 1, hint + 5);
  for (let i = i0; i <= i1; i++) {
    const a = P[i], b = P[i + 1];
    const px = x - a.x, py = y - a.y;
    let t = (px * a.dx + py * a.dy) / (a.len || 1);
    const raw = t;
    t = Math.max(0, Math.min(1, t));
    const qx = a.x + (b.x - a.x) * t, qy = a.y + (b.y - a.y) * t;
    const d = (x - qx) ** 2 + (y - qy) ** 2;
    if (d < bd) {
      bd = d;
      const along = (i === 0 && raw < 0) || (i === n - 1 && raw > 1) ? raw : t;
      best = { i, s: a.s + along * a.len, off: -px * a.dy + py * a.dx, hw: a.hw + (b.hw - a.hw) * t, flow: a.flow + (b.flow - a.flow) * t, dx: a.dx, dy: a.dy };
    }
  }
  return best;
}

/** Courant de l'eau en (x, y) : le long de la rivière (plus fort au milieu) + tourbillons. */
export function water(g, x, y, hint, t = 0) {
  const L = locate(g, x, y, hint);
  const k = Math.min(1, Math.abs(L.off) / L.hw);
  let ux = L.dx * L.flow * (1 - 0.35 * k * k), uy = L.dy * L.flow * (1 - 0.35 * k * k);
  for (const wh of g.whirls) {
    const rx = x - wh.x, ry = y - wh.y, d = Math.hypot(rx, ry);
    if (d >= wh.r || d < 1) continue;
    const f = 1 - d / wh.r, sp = wh.str * f * (0.6 + 0.4 * Math.sin(t * 1.3 + wh.x));
    // Il tourne (sens horaire à l'écran si spin = 1) et il aspire un peu vers le centre.
    ux += (-ry / d) * wh.spin * sp - (rx / d) * wh.str * 0.3 * f;
    uy += (rx / d) * wh.spin * sp - (ry / d) * wh.str * 0.3 * f;
  }
  return { ux, uy, L };
}

/** Angle d'un tronc à l'instant t. */
export const logAngle = (lg, t) => lg.a + lg.spin * t;

// ---------- Le radeau et les hippos ----------
/** Taille du radeau et places des hippos (repère du radeau : x vers l'avant, y vers la droite). */
export function raftFor(n) {
  const SEATS = {
    1: [[0, 0]],
    2: [[-45, 0], [45, 0]],
    3: [[-55, -38], [-55, 38], [55, 0]],
    4: [[-60, -42], [-60, 42], [60, -42], [60, 42]],
    5: [[-85, -48], [-85, 48], [85, -48], [85, 48], [0, 0]],
    6: [[-86, -48], [-86, 48], [0, -48], [0, 48], [86, -48], [86, 48]],
    7: [[-102, -50], [-102, 50], [-34, -50], [-34, 50], [34, -50], [34, 50], [102, 0]],
    8: [[-102, -50], [-102, 50], [-34, -50], [-34, 50], [34, -50], [34, 50], [102, -50], [102, 50]],
  };
  const k = Math.max(1, Math.min(8, n));
  const [W, H] = k <= 2 ? [180, 140] : k <= 4 ? [220, 160] : k <= 6 ? [260, 176] : [292, 184];
  return { W, H, seats: SEATS[k] };
}

/** Nouveau monde : le radeau au départ du niveau li, n hippos dessus, réservoirs pleins. */
export function makeWorld(li, n) {
  const g = levelGeo(li);
  const { W, H, seats } = raftFor(n);
  const p = g.at(260, 0);
  const M = 1 + 0.3 * seats.length; // chaque hippo alourdit le radeau : à 8, chacun pousse moins fort qu'à 2
  return {
    t: 0, li, s: 260, seg: 0, done: 0, best: 260, bestT: 0, rescue: 0,
    r: { x: p.x, y: p.y, a: Math.atan2(p.dy, p.dx), vx: 0, vy: 0, w: 0, W, H, M, I: (M * (W * W + H * H)) / 12 },
    hip: seats.map(([sx, sy]) => ({ sx, sy, la: 0, aim: -1, aimT: 0, hold: 0, ht: 0, hat: 0, press: 0, gas: 1, last: -9, lp: -9, pn: 0, pw: 0, fz: 0, push: 0 })),
    beans: g.beans.map(() => 0),
    bn: 0, bx: 0, by: 0, bk: 0, // dernier choc (pour l'écran : éclaboussure, son)
  };
}

/** Coin ou point du bord du radeau (repère du radeau) → monde. */
const toWorld = (r, lx, ly) => {
  const c = Math.cos(r.a), s = Math.sin(r.a);
  return { x: r.x + lx * c - ly * s, y: r.y + lx * s + ly * c };
};

/** Applique une impulsion (jx, jy) au point (px, py) du monde. */
function impulse(r, px, py, jx, jy) {
  const rx = px - r.x, ry = py - r.y;
  r.vx += jx / r.M; r.vy += jy / r.M;
  r.w += (rx * jy - ry * jx) / r.I;
}

/** Contact : le radeau touche un obstacle au point p, n = direction qui l'en éloigne, u = vitesse de l'obstacle. */
function contact(w, px, py, nx, ny, pen, ux = 0, uy = 0) {
  const r = w.r, rx = px - r.x, ry = py - r.y;
  const vx = r.vx - r.w * ry - ux, vy = r.vy + r.w * rx - uy;
  const vn = vx * nx + vy * ny;
  r.x += nx * pen * 0.8; r.y += ny * pen * 0.8;
  if (vn >= 0) return;
  const rn = rx * ny - ry * nx;
  const j = (-(1 + REST) * vn) / (1 / r.M + (rn * rn) / r.I);
  const tx = -ny, ty = nx, vt = vx * tx + vy * ty, rt = rx * ty - ry * tx;
  const jt = Math.max(-FRIC * j, Math.min(FRIC * j, -vt / (1 / r.M + (rt * rt) / r.I)));
  impulse(r, px, py, j * nx + jt * tx, j * ny + jt * ty);
  if (vn < -45) { w.bn++; w.bx = px; w.by = py; w.bk = Math.min(1, -vn / 320); }
}

/** Cercle (obstacle) contre le radeau (rectangle tourné). */
function circleHit(w, cx, cy, cr, ux = 0, uy = 0) {
  const r = w.r, c = Math.cos(r.a), s = Math.sin(r.a);
  const dx = cx - r.x, dy = cy - r.y;
  if (dx * dx + dy * dy > (cr + r.W) ** 2) return;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  const hx = r.W / 2, hy = r.H / 2;
  const qx = Math.max(-hx, Math.min(hx, lx)), qy = Math.max(-hy, Math.min(hy, ly));
  let ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey), pen;
  let nlx, nly, plx = qx, ply = qy;
  if (d > 0.001) {
    if (d >= cr) return;
    nlx = -ex / d; nly = -ey / d; pen = cr - d;
  } else {
    // Le centre de l'obstacle est sous le radeau : on le repousse par le côté le plus proche.
    const mx = hx - Math.abs(lx), my = hy - Math.abs(ly);
    if (mx < my) { nlx = -Math.sign(lx) || -1; nly = 0; pen = mx + cr; plx = Math.sign(lx) * hx; ply = ly; }
    else { nlx = 0; nly = -Math.sign(ly) || -1; pen = my + cr; plx = lx; ply = Math.sign(ly) * hy; }
  }
  const p = toWorld(r, plx, ply);
  contact(w, p.x, p.y, nlx * c - nly * s, nlx * s + nly * c, pen, ux, uy);
}

/**
 * Fait avancer le monde de dt secondes (par petits pas fixes).
 * frozen : le radeau est attaché (compte à rebours) : les hippos peuvent péter pour s'échauffer, rien ne bouge.
 * calm : plus personne ne pousse (arrivée), le radeau dérive.
 * Les commandes des joueurs sont déjà dans w.hip[i] (aim, hold, press : écrites par le module en ligne).
 * Renvoie les événements : { k: 'bean', i } (haricot attrapé), { k: 'finish' }.
 */
export function step(w, dt, { frozen = false, calm = false } = {}) {
  const ev = [];
  const g = levelGeo(w.li);
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) {
    const h = Math.min(SUB, left);
    left -= h;
    sub(w, g, h, frozen, calm, ev);
  }
  return ev;
}

function sub(w, g, dt, frozen, calm, ev) {
  w.t += dt;
  const t = w.t, r = w.r;
  const here = locate(g, r.x, r.y, w.seg);
  w.seg = here.i; w.s = here.s;
  let fx = 0, fy = 0, tq = 0;

  // 1. Les hippos : ils se tournent, pètent (petits pets = élan d'un coup, pet tenu = poussée qui faiblit).
  for (const hp of w.hip) {
    if (hp.hold && t - hp.hat > HOLD_STALE) hp.hold = 0;
    if (hp.aim >= 0 && t - hp.aimT > AIM_STALE) hp.aim = -1;
    if (calm) { hp.hold = 0; hp.press = 0; }
    if (hp.aim >= 0) {
      const d = wrap(aimAngle(hp.aim) - r.a - hp.la), m = TURN * dt;
      hp.la = wrap(hp.la + Math.max(-m, Math.min(m, d)));
    }
    const dir = r.a + hp.la, ux = Math.cos(dir), uy = Math.sin(dir);
    const seat = toWorld(r, hp.sx, hp.sy);
    if (hp.press && t - hp.lp >= PUFF_GAP) {
      hp.press = 0;
      if (hp.gas >= GAS_MIN) {
        const k = Math.min(1, hp.gas / GAS_PUFF);
        hp.gas = Math.max(0, hp.gas - GAS_PUFF);
        hp.lp = t; hp.last = t; hp.ht = 0; hp.pn++; hp.pw = Math.round(k * 100) / 100;
        if (!frozen) {
          impulse(r, seat.x, seat.y, ux * PUFF * k, uy * PUFF * k);
          hp.push += Math.max(0, (ux * here.dx + uy * here.dy) * PUFF * k);
        }
      } else hp.fz++;
    }
    if (hp.hold && hp.gas > 0) {
      hp.ht += dt;
      hp.gas = Math.max(0, hp.gas - GAS_HOLD * dt);
      hp.last = t;
      if (!frozen) {
        const f = HOLD * Math.exp(-hp.ht / HOLD_TAU);
        fx += ux * f; fy += uy * f;
        tq += (seat.x - r.x) * uy * f - (seat.y - r.y) * ux * f;
        hp.push += Math.max(0, (ux * here.dx + uy * here.dy) * f * dt);
      }
    } else if (t - hp.last > REGEN_DELAY) hp.gas = Math.min(1, hp.gas + GAS_REGEN * dt);
  }
  if (frozen) return;

  // 2. L'eau : courant et frottement, mesurés aux 4 coins (le radeau tourne dans les tourbillons).
  const c = Math.cos(r.a), s = Math.sin(r.a);
  let ax = fx / r.M, ay = fy / r.M, aw = tq / r.I - ANG * r.w;
  for (const [lx, ly] of [[r.W / 2, r.H / 2], [r.W / 2, -r.H / 2], [-r.W / 2, r.H / 2], [-r.W / 2, -r.H / 2]]) {
    const rx = lx * c - ly * s, ry = lx * s + ly * c;
    const { ux, uy } = water(g, r.x + rx, r.y + ry, w.seg, t);
    const vx = r.vx - r.w * ry - ux, vy = r.vy + r.w * rx - uy;
    const k = (LIN + QUAD * Math.hypot(vx, vy)) / 4;
    const dx = -vx * k, dy = -vy * k; // accélération due à ce coin
    ax += dx; ay += dy;
    aw += (r.M * (rx * dy - ry * dx)) / r.I;
  }
  r.vx += ax * dt; r.vy += ay * dt; r.w += aw * dt;
  r.x += r.vx * dt; r.y += r.vy * dt; r.a = wrap(r.a + r.w * dt);

  // 3. Chocs : berges (8 points du bord), début et fin de la rivière, rochers, troncs.
  const hx = r.W / 2, hy = r.H / 2;
  for (const [lx, ly] of [[hx, hy], [hx, -hy], [-hx, hy], [-hx, -hy], [hx, 0], [-hx, 0], [0, hy], [0, -hy]]) {
    const p = toWorld(r, lx, ly);
    const L = locate(g, p.x, p.y, w.seg);
    const ex = Math.abs(L.off) - L.hw;
    if (ex > 0) { const sg = Math.sign(L.off); contact(w, p.x, p.y, L.dy * sg, -L.dx * sg, ex); }
    if (L.s < 20) contact(w, p.x, p.y, g.pts[0].dx, g.pts[0].dy, 20 - L.s);
    if (L.s > g.len - 10) { const e = g.pts[g.pts.length - 2]; contact(w, p.x, p.y, -e.dx, -e.dy, L.s - g.len + 10); }
  }
  for (const rk of g.rocks) circleHit(w, rk.x, rk.y, rk.r);
  for (const lg of g.logs) {
    const la = logAngle(lg, t), lc = Math.cos(la), ls = Math.sin(la), n = Math.max(2, Math.ceil(lg.len / 40));
    for (let k = 0; k <= n; k++) {
      const d = (k / n - 0.5) * lg.len; // le bout du tronc va plus vite que le milieu
      circleHit(w, lg.x + lc * d, lg.y + ls * d, LOG_R, -ls * d * lg.spin, lc * d * lg.spin);
    }
  }

  // 4. Haricots (ils remplissent tous les réservoirs) et ligne d'arrivée.
  for (let i = 0; i < g.beans.length; i++) {
    if (w.beans[i]) continue;
    const b = g.beans[i], dx = b.x - r.x, dy = b.y - r.y;
    const lx = Math.abs(dx * c + dy * s), ly = Math.abs(-dx * s + dy * c);
    if (lx < hx + 26 && ly < hy + 26) {
      w.beans[i] = 1;
      for (const hp of w.hip) hp.gas = 1;
      ev.push({ k: 'bean', i });
    }
  }
  if (!w.done && w.s >= g.finish) { w.done = 1; ev.push({ k: 'finish' }); }

  // 5. Coincé (contre un rocher, dans un coin) depuis trop longtemps : on le pose un peu plus loin, au milieu.
  if (w.s > w.best + 60) { w.best = w.s; w.bestT = t; }
  else if (!calm && t - w.bestT > STUCK) { unstick(w, g); ev.push({ k: 'rescue' }); }
}

/** Place libre un peu plus loin dans la rivière (loin des rochers et des troncs), radeau dans l'axe, arrêté. */
function unstick(w, g) {
  const r = w.r, R = Math.hypot(r.W, r.H) / 2;
  let spot = null;
  for (let ds = 160; ds <= 900 && !spot; ds += 80) {
    for (const o of [0, -0.3, 0.3, -0.55, 0.55]) {
      const p = g.at(Math.min(g.finish - 50, w.s + ds), o);
      if (Math.abs(o) * p.hw + R > p.hw - 10) continue;
      const free = g.rocks.every((k) => Math.hypot(k.x - p.x, k.y - p.y) > k.r + R + 20)
        && g.logs.every((k) => Math.hypot(k.x - p.x, k.y - p.y) > k.len / 2 + LOG_R + R + 20);
      if (free) { spot = p; break; }
    }
  }
  if (!spot) spot = g.at(Math.min(g.finish - 50, w.s + 300), 0);
  Object.assign(r, { x: spot.x, y: spot.y, a: Math.atan2(spot.dy, spot.dx), vx: 0, vy: 0, w: 0 });
  w.seg = locate(g, spot.x, spot.y, w.seg + 6).i;
  w.rescue++; w.bestT = w.t;
}

/** Étoiles gagnées pour un temps (en secondes) sur le niveau li : 3, 2, 1, ou 0 si pas arrivé. */
export function starsFor(li, time, finished = true) {
  if (!finished) return 0;
  const [a, b] = LEVELS[li].par;
  return time <= a ? 3 : time <= b ? 2 : 1;
}
