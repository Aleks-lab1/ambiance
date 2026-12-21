// La course des radeaux (2D, vue de dessus ; TV Mode et Online) : la logique, sans dessin ni réseau (testable partout).
// Chaque équipe a SA ligne de course : une copie du même parcours, où son radeau est seul (les radeaux ne se touchent
// jamais). Les obstacles bougent avec le temps du monde, le même pour toutes les lignes.
// Les règles du radeau sont celles du radeau 3D (js/radeau/, docs/fart-together/SPEC.md), sans rien inventer :
// - chaque joueur est sur le bord, tourné vers le centre ; le joystick le fait GLISSER le long du bord (gauche / droite) ;
// - il PÈTE en maintenant son bouton : poussée continue à sa place, vers le centre ; ses fesses rougissent (jauge) ;
//   entièrement rouges = bloqué jusqu'au retour de leur couleur ;
// - le poids des joueurs décale le centre de gravité : une poussée qui n'y passe pas fait tourner le radeau ;
// - l'eau freine (eau.resistance) ; sur les toboggans, le courant emporte le radeau ;
// - piques touchées (radeau ou hippo) = éclatement, puis retour au dernier point de passage (une mort).
// Chiffres : ceux du radeau 3D (js/radeau/config.js), lus ici ; ce qui est propre à la 2D est dans REGLAGES (PROVISOIRE).
// Repère : celui du chemin du radeau 3D (js/radeau/chemin.js) : x = gauche quand on regarde vers +z, cap 0 = +z,
// d = décalage (+ = à gauche). Vu de dessus, +z est en haut de l'écran et +x à GAUCHE.
import { creerChemin } from './radeau/chemin.js';
import { CONFIG as C3D } from './radeau/config.js';

export const REGLAGES = {
  pas: 1 / 60,                 // pas de la physique (s)
  radeau: {
    rayon: C3D.radeau.forme.tube.exterieur, // 1,6 m : le tube turquoise, ce qui touche les berges et les piques
    masse: C3D.radeau.masse,   // 160 kg
    rayonMasse: C3D.radeau.rayon, // 1,5 m : rayon du disque qui porte la masse (inertie)
  },
  joueurs: { ...C3D.joueurs }, // place 1,4 m, masse 60 kg, vitesseGlisse 2,5 m/s, zoneMorte 0,2, max 4
  pets: { ...C3D.pets },       // force 290 N × puissance 2,35, vidange 3 s, récupération 1,5 s
  eau: {
    trainee: C3D.eau.traineeDeplacement * C3D.eau.resistance, // freinage en glisse (par seconde)
    traineeRotation: C3D.eau.traineeRotation * C3D.eau.resistance,
    courant: C3D.eau.courant.vitesse, entrainement: C3D.eau.courant.entrainement,
  },
  hippo: { rayon: C3D.obstacles.hippo.rayon, bord: C3D.radeau.forme.tube.exterieur - C3D.personnages.piedsBord }, // 0,34 m, à 1,53 m du centre
  murs: { rebond: 0.15 },      // PROVISOIRE : part de la vitesse qui rebondit sur une berge
  choc: { vitesseMin: C3D.sons.choc.vitesseMin, pause: C3D.sons.choc.pause },
  explosion: C3D.obstacles.explosion.duree, // 1,8 s d'éclatement avant le retour au dernier point
  retombe: 0.7,                // PROVISOIRE : le radeau retombe dans l'eau au dernier point (s)
  stale: 2.6,                  // manette sans nouvelles depuis 2,6 s : tout relâché
  apres: 45,                   // PROVISOIRE : après le premier arrivé, les autres ont encore 45 s
  max: 600,                    // une course dure au plus 10 min
};
const R = REGLAGES;
const RAD = Math.PI / 180;
const TOUR = Math.PI * 2;
const ecart = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI;

// ---------------------------------------------------------------------------------------------------
// Le parcours (nouveau, court, pensé pour la course : ≈ 2 à 3 min seul). Tout PROVISOIRE.
// Les obstacles sont ceux du radeau 3D qui se lisent bien de dessus (choix de l'utilisateur) ; le pendule devient un
// rondin à piques qui va et vient d'une berge à l'autre.
const MORCEAUX = [
  { droit: 14, largeur: 9 },                     // 0 : bassin de départ
  { droit: 6, largeur: 9 },                      // 1
  { virage: 30, rayon: 16 },                     // 2 : à gauche
  { droit: 22 },                                 // 3 : slalom de 3 bouées
  { virage: -30, rayon: 16, largeur: 7.5 },      // 4 : à droite
  { droit: 14 },                                 // 5 : couloir de rouleaux à piques des deux côtés
  { droit: 8 },                                  // 6 : point 1
  { droit: 4, largeur: 9, toboggan: 0.5 },       // 7 : toboggan (le courant emporte le radeau)
  { virage: -35, rayon: 18, toboggan: 0.5 },     // 8
  { droit: 22, toboggan: 0.5 },                  // 9 : deux bouées dans le courant
  { virage: 35, rayon: 18, toboggan: 0.5 },      // 10
  { droit: 6, largeur: 12 },                     // 11 : grand bassin calme
  { droit: 18, largeur: 12 },                    // 12 : croix qui tourne
  { droit: 8, largeur: 7.5 },                    // 13 : point 2
  { droit: 6, largeur: 12 },                     // 14 : lagune
  { droit: 22, largeur: 12 },                    // 15 : îlots et plaques à clous
  { droit: 6, largeur: 10 },                     // 16
  { droit: 14, largeur: 10 },                    // 17 : rondin qui va et vient
  { virage: 30, rayon: 18, largeur: 7.5 },       // 18
  { droit: 8 },                                  // 19 : point 3
  { droit: 4, largeur: 8 },                      // 20
  { droit: 16, largeur: 8 },                     // 21 : demi-anneau qui tourne
  { droit: 6, largeur: 7 },                      // 22
  { droit: 24, largeur: 7 },                     // 23 : deux portes de barrières (on attend entre les deux)
  { virage: -30, rayon: 18, largeur: 8, toboggan: 0.5 }, // 24 : sprint final
  { droit: 18, toboggan: 0.5 },                  // 25 : deux bouées
  { droit: 16, largeur: 9 },                     // 26 : arrivée, puis eau calme
];
const S = [];
{ let s = 0; for (const m of MORCEAUX) { S.push(s); s += m.droit != null ? m.droit : Math.abs(m.virage) * RAD * m.rayon; } S.push(s); }

/** Points de passage (s, m) : départ, 3 points, arrivée. */
const DEPART = 5;
const POINTS = [S[6] + 4, S[13] + 4, S[19] + 4];
const ARRIVEE = S[26] + 5;

// Le radeau fait 1,6 m de rayon, 1,87 m avec les hippos (qui éclatent aussi sur les piques) : les passages sont réglés
// pour ça (marges notées à côté). Tout PROVISOIRE.
const OBSTACLES = [
  // Section 1 : slalom de bouées (2,3 m libres à côté de chaque bouée), couloir de rouleaux (2,6 m libres au milieu).
  { type: 'bouee', s: S[3] + 2, d: 2 },
  { type: 'bouee', s: S[3] + 11, d: -2 },
  { type: 'bouee', s: S[3] + 20, d: 2 },
  { type: 'rouleaux', s0: S[5] + 1, s1: S[5] + 13, cote: 1 },
  { type: 'rouleaux', s0: S[5] + 1, s1: S[5] + 13, cote: -1 },
  // Section 2 : deux bouées dans le courant, puis une croix décalée à droite dans le grand bassin (on passe à gauche
  // en longeant le bord, ou entre deux bras au bon moment).
  { type: 'bouee', s: S[9] + 4, d: 2.4 },
  { type: 'bouee', s: S[9] + 18, d: -2.4 },
  { type: 'croix', s: S[12] + 9, d: -2.4, vitesse: 20, sens: 1 },
  // Section 3 : lagune (îlots qui poussent, plaques à clous en face : on se faufile), puis le rondin qui va et vient.
  { type: 'ilot', s: S[15] + 3, d: -3.6, long: 4.2, large: 3.6 },
  { type: 'plaque', s: S[15] + 3, cote: 1 },
  { type: 'ilot', s: S[15] + 13, d: 3.6, long: 4.2, large: 3.6 },
  { type: 'plaque', s: S[15] + 13, cote: -1, phase: -240 },
  { type: 'ilot', s: S[15] + 20, d: -4.6, long: 3.4, large: 2.4 },
  { type: 'rondin', s: S[17] + 7, longueur: 4, periode: 9 },
  // Section 4 : demi-anneau (on attend au milieu que l'arc passe derrière), deux portes de barrières, bouées du sprint final.
  { type: 'anneau', s: S[21] + 8, d: 0, vitesse: 30, sens: 1 },
  { type: 'barriere', s: S[23] + 4 },
  { type: 'barriere', s: S[23] + 16, phase: -150 },
  { type: 'bouee', s: S[25] + 3, d: -2 },
  { type: 'bouee', s: S[25] + 13, d: 2 },
];

/** Tailles des obstacles (m), d'après le radeau 3D (config.obstacles) ; PROVISOIRE. */
const O3 = C3D.obstacles;
export const TAILLES = {
  bouee: { rayon: O3.bouee.petite, piques: 0.25 },
  rouleau: { rayon: O3.rouleau.rayon, piques: O3.rouleau.piques, long: 1.6 },
  croix: { bras: O3.croix.bras, debut: O3.croix.debut, rayon: O3.croix.rayon, piques: O3.croix.piques, moyeu: O3.croix.moyeu },
  anneau: { rayon: O3.anneau.rayon, epaisseur: O3.anneau.epaisseur, piques: O3.anneau.piques, segments: 16 },
  barriere: { recul: O3.barriere.recul, ouvert: O3.barriere.ouvert, periode: O3.barriere.periode, rayon: O3.croix.rayon, piques: O3.croix.piques },
  plaque: { longueur: O3.plaque.longueur, epaisseur: O3.plaque.epaisseur, clou: O3.plaque.clou, poteau: O3.plaque.poteau, ferme: O3.plaque.ferme, ouvert: O3.plaque.ouvert, periode: O3.plaque.periode },
  rondin: { rayon: O3.pendule.rayon, piques: O3.pendule.piques },
};

let COURSE = null;
/** Le parcours, construit une fois : { chemin, longueur, depart, points, arrivee, obstacles (avec leur place) }. */
export function course() {
  if (COURSE) return COURSE;
  const chemin = creerChemin(MORCEAUX, { largeur: 9 });
  const obstacles = OBSTACLES.map((o, i) => {
    const base = { ...o, i };
    if (o.type === 'rouleaux') {
      // Une rangée de rouleaux le long d'une berge : un rouleau tous les `long` m (sauf aux pivots des barrières).
      const T = TAILLES.rouleau, pts = [];
      for (let s = o.s0; s <= o.s1; s += T.long * 1.1) {
        if (o.pasDe && o.pasDe.some((p) => Math.abs(p - s) < 1.6)) continue;
        const p = chemin.a(s), d = p.dc + o.cote * (p.largeur / 2 - 0.05);
        pts.push({ s, x: p.x + p.nx * d, z: p.z + p.nz * d, tx: p.tx, tz: p.tz });
      }
      return { ...base, rouleaux: pts, smin: o.s0, smax: o.s1 };
    }
    const p = chemin.a(o.s);
    let d = o.d || 0;
    if (o.type === 'plaque') d = p.dc + o.cote * (p.largeur / 2 + 0.15);
    if (o.type === 'barriere') d = p.dc;
    const x = p.x + p.nx * d, z = p.z + p.nz * d;
    const portee = { bouee: 1.5, croix: 4.2, anneau: 7.5, ilot: 4, plaque: 4.5, barriere: p.largeur + 1.5, rondin: p.largeur }[o.type] || 6;
    const extra = {};
    if (o.type === 'ilot') {
      // Îlot : forme ronde un peu irrégulière (tirée de s, toujours la même), faite de cercles pour pousser le radeau.
      const ronds = [];
      const n = 5;
      for (let k = 0; k < n; k++) {
        const f = (k / (n - 1)) * 2 - 1, u = f * (o.long / 2 - o.large * 0.22), r = (o.large / 2) * Math.sqrt(Math.max(0.35, 1 - f * f * 0.55));
        ronds.push({ x: x + p.tx * u, z: z + p.tz * u, r });
      }
      extra.ronds = ronds;
      extra.forme = Array.from({ length: 14 }, (_, k) => 1 + Math.sin(o.s * 3.1 + k * 2.3) * 0.08);
    }
    if (o.type === 'rondin') extra.amplitude = Math.max(0, p.largeur / 2 - o.longueur / 2);
    // Porte de barrières : un rondin de chaque côté, qui s'ouvrent comme deux battants (vers l'aval).
    if (o.type === 'barriere') extra.longueur = p.largeur / 2 + TAILLES.barriere.recul + 0.05;
    return { ...base, ...extra, x, z, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz, largeur: p.largeur, smin: o.s - portee, smax: o.s + portee };
  });
  // Décor (dessin seulement) : arbres, rochers, plateaux, posés au hasard (toujours les mêmes) loin de l'eau.
  let graine = 7;
  const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const decor = [];
  for (let s = -10; s < chemin.longueur + 20; s += 2.2) {
    for (const cote of [1, -1]) {
      if (hasard() < 0.35) continue;
      const p = chemin.a(Math.max(0, Math.min(chemin.longueur, s))), loin = p.largeur / 2 + 1.6 + hasard() * 9;
      const d = p.dc + cote * loin, x = p.x + p.nx * d, z = p.z + p.nz * d + (s < 0 ? s : s > chemin.longueur ? s - chemin.longueur : 0);
      if (chemin.distanceEau(x, z) < 1.4) continue;
      const k = hasard();
      decor.push({ x, z, type: k < 0.45 ? 'arbre' : k < 0.7 ? 'rocher' : k < 0.85 ? 'buisson' : 'plateau', taille: 0.7 + hasard() * 0.9, a: hasard() * TOUR });
    }
  }
  COURSE = { chemin, longueur: chemin.longueur, depart: DEPART, points: POINTS, arrivee: ARRIVEE, obstacles, decor, S };
  return COURSE;
}

// ---------------------------------------------------------------------------------------------------
// Les obstacles à un instant t : formes qui tuent (piques) et formes qui poussent. Les mêmes pour la physique et le dessin.

/** Va-et-vient régulier (cosinus) entre 0 et 1 sur une période ; phase en degrés. */
const vaEtVient = (t, periode, phase = 0) => (1 - Math.cos((TOUR * t) / periode + (phase || 0) * RAD)) / 2;

/**
 * État d'un obstacle qui bouge à l'instant t → { angle (rad) } : croix et anneau (angle tourné), plaque et barrière
 * (angle d'ouverture), rondin (décalage `d` en m).
 */
export function etatObstacle(o, t) {
  switch (o.type) {
    case 'croix': return { angle: (o.phase || 0) * RAD + o.sens * o.vitesse * RAD * t };
    case 'anneau': return { angle: (o.phase || 0) * RAD + o.sens * o.vitesse * RAD * t };
    case 'plaque': { const T = TAILLES.plaque; return { angle: (T.ferme + (T.ouvert - T.ferme) * vaEtVient(t, T.periode, o.phase)) * RAD }; }
    case 'barriere': { const T = TAILLES.barriere; return { angle: T.ouvert * vaEtVient(t, T.periode, o.phase) * RAD }; }
    case 'rondin': return { d: o.amplitude * Math.sin((TOUR * t) / o.periode + (o.phase || 0) * RAD) };
    default: return {};
  }
}

/** Point (u le long du chenal vers l'avant, v en travers vers la gauche) autour du centre de l'obstacle → monde. */
const versMondeO = (o, u, v, out) => { out.x = o.x + o.tx * u + o.nx * v; out.z = o.z + o.tz * u + o.nz * v; return out; };
const A = { x: 0, z: 0 }, B = { x: 0, z: 0 };

/**
 * Formes de l'obstacle à l'instant t, données à `f(type, ax, az, bx, bz, r, tue)` : type 'c' (cercle en a, rayon r)
 * ou 's' (segment a-b épaissi de r) ; tue = piques (sinon il pousse seulement).
 */
export function formes(o, t, f) {
  switch (o.type) {
    case 'bouee': { const T = TAILLES.bouee; f('c', o.x, o.z, 0, 0, T.rayon + T.piques, true); break; }
    case 'rouleaux': { const T = TAILLES.rouleau; for (const p of o.rouleaux) f('s', p.x - p.tx * T.long / 2, p.z - p.tz * T.long / 2, p.x + p.tx * T.long / 2, p.z + p.tz * T.long / 2, T.rayon + T.piques * 0.7, true); break; }
    case 'croix': {
      const T = TAILLES.croix, a = etatObstacle(o, t).angle;
      f('c', o.x, o.z, 0, 0, T.moyeu, false);
      for (let k = 0; k < 4; k++) {
        const c = Math.cos(a + (k * Math.PI) / 2), s = Math.sin(a + (k * Math.PI) / 2);
        versMondeO(o, c * T.debut, s * T.debut, A); versMondeO(o, c * T.bras, s * T.bras, B);
        f('s', A.x, A.z, B.x, B.z, T.rayon + T.piques * 0.8, true);
      }
      break;
    }
    case 'anneau': {
      // Demi-anneau : l'arc va de angle - 90° à angle + 90° (angle = son milieu ; 0 = vers l'avant du chenal).
      const T = TAILLES.anneau, a = etatObstacle(o, t).angle, n = T.segments;
      for (let k = 0; k < n; k++) {
        const a0 = a - Math.PI / 2 + (k / n) * Math.PI, a1 = a - Math.PI / 2 + ((k + 1) / n) * Math.PI;
        versMondeO(o, Math.cos(a0) * T.rayon, Math.sin(a0) * T.rayon, A); versMondeO(o, Math.cos(a1) * T.rayon, Math.sin(a1) * T.rayon, B);
        f('s', A.x, A.z, B.x, B.z, T.epaisseur + T.piques * 0.8, true);
      }
      break;
    }
    case 'plaque': {
      // Planche accrochée au poteau (au bord de l'eau) : de `ferme` (le long de la berge, vers l'aval) à `ouvert` (en travers).
      const T = TAILLES.plaque, a = etatObstacle(o, t).angle, v = -o.cote; // vers le milieu du chenal
      f('c', o.x, o.z, 0, 0, T.poteau, false);
      versMondeO(o, Math.cos(a) * 0.3, v * Math.sin(a) * 0.3, A); versMondeO(o, Math.cos(a) * T.longueur, v * Math.sin(a) * T.longueur, B);
      f('s', A.x, A.z, B.x, B.z, T.epaisseur / 2 + T.clou, true);
      break;
    }
    case 'barriere': {
      // Deux rondins qui pivotent chacun à un bout (au-delà de la berge) : 0 = en travers ; ils s'ouvrent en se
      // rabattant vers l'aval.
      const T = TAILLES.barriere, a = etatObstacle(o, t).angle, b = o.largeur / 2 + T.recul;
      for (const v of [1, -1]) {
        versMondeO(o, 0, v * b, A); versMondeO(o, Math.sin(a) * o.longueur, v * (b - Math.cos(a) * o.longueur), B);
        f('s', A.x, A.z, B.x, B.z, T.rayon + T.piques * 0.8, true);
      }
      break;
    }
    case 'rondin': {
      const T = TAILLES.rondin, d = etatObstacle(o, t).d;
      versMondeO(o, 0, d - o.longueur / 2, A); versMondeO(o, 0, d + o.longueur / 2, B);
      f('s', A.x, A.z, B.x, B.z, T.rayon + T.piques * 0.8, true);
      break;
    }
    case 'ilot': for (const r of o.ronds) f('c', r.x, r.z, 0, 0, r.r, false); break;
    default: break;
  }
}

// ---------------------------------------------------------------------------------------------------
// Les équipes et les radeaux.

/** Équipes par défaut pour n joueurs : chacun sur son radeau jusqu'à 4, sinon des équipes de 2 à 4 (4 lignes au plus). */
export function equipesParDefaut(n) {
  if (n <= 4) return n;
  return Math.min(4, Math.max(Math.ceil(n / 4), Math.ceil(n / 2)));
}
/** Nombre d'équipes possible pour n joueurs (4 joueurs par radeau, 4 lignes au plus). */
export const equipesPossibles = (n) => [1, 2, 3, 4].filter((k) => k <= Math.max(1, n) && k * R.joueurs.max >= n);

/** Joueurs répartis en k équipes, dans l'ordre (la 1re reçoit le premier, la 2e le suivant…). */
export function repartir(pids, k) {
  const eq = Array.from({ length: k }, () => []);
  pids.forEach((p, i) => eq[i % k].push(p));
  return eq;
}

/** Un radeau (une ligne de course) : l'équipe `k`, ses joueurs (pids). Hippos : un de chaque sur un radeau, et le premier
 * change d'un radeau à l'autre (4 joueurs seuls = 4 hippos différents) : hippoDe(k, i). */
export const hippoDe = (k, i) => (i + k) % 4;

export function creerRadeau(k, pids) {
  const c = course(), p = c.chemin.a(c.depart);
  const n = Math.max(1, pids.length);
  return {
    k, x: p.x, z: p.z, vx: 0, vz: 0, a: p.cap, w: 0, idx: p.i, s: c.depart, cp: 0, morts: 0,
    // Répartis autour du bord : le premier à l'arrière (il pousse vers l'avant), comme dans le radeau 3D.
    joueurs: pids.map((pid, i) => ({ pid, hippo: hippoDe(k, i), angle: Math.PI + (i * TOUR) / n, rouge: 0, bloque: false, pete: false, attend: false, appuis: 0, glisse: 0 })),
    boom: null, retombe: -10, fin: null, place: 0, chocT: -10, contre: false,
  };
}

/** Le monde d'une course : une ligne par équipe. */
export function creerMonde(equipes) {
  return { t: 0, acc: 0, goAt: null, lanes: equipes.map((pids, k) => creerRadeau(k, pids)), ev: [], evn: 0 };
}

const evenement = (w, k, lane, f = 0) => { w.evn++; w.ev.push({ n: w.evn, k, lane, f, t: w.t }); if (w.ev.length > 40) w.ev.shift(); };

/** Position d'un point du radeau (repère du radeau : lx vers sa gauche, lz vers son avant) dans le monde. */
export function versMonde(l, lx, lz, out) {
  const s = Math.sin(l.a), c = Math.cos(l.a);
  out.x = l.x + lx * c + lz * s; out.z = l.z - lx * s + lz * c;
  return out;
}

// Distance d'un point à une forme ('c' ou 's').
function distForme(type, ax, az, bx, bz, px, pz) {
  if (type === 'c') return Math.hypot(px - ax, pz - az);
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
  const f = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / l2));
  return Math.hypot(px - (ax + ex * f), pz - (az + ez * f));
}

const LOC = {}, PT = { x: 0, z: 0 }, H = { x: 0, z: 0 };

/** Remet le radeau au dernier point de passage (ou au départ), immobile, tourné dans le sens du chenal. */
function replacer(w, l) {
  const c = course(), s = l.cp > 0 ? c.points[l.cp - 1] : c.depart, p = c.chemin.a(s);
  l.x = p.x; l.z = p.z; l.vx = 0; l.vz = 0; l.a = p.cap; l.w = 0; l.idx = p.i; l.s = s;
  l.boom = null; l.retombe = w.t; l.contre = false;
  evenement(w, 'plouf', l.k, 1);
}

/**
 * Un pas de physique pour une ligne. cmd(pid) → { x: -1…1, pete, appuis } (commandes du joueur, déjà relâchées si
 * périmées). go = la course est lancée (sinon on peut glisser, pas péter).
 */
export function pasRadeau(w, l, dt, cmd, go) {
  const c = course(), P = R.pets, J = R.joueurs;
  if (l.boom) {
    for (const j of l.joueurs) { j.pete = false; j.rouge = Math.max(0, j.rouge - dt / P.dureeRecuperation); if (j.rouge <= 0) j.bloque = false; }
    if (w.t - l.boom.t >= R.explosion) replacer(w, l);
    return;
  }
  const libre = l.fin == null;
  // Joueurs : glisse le long du bord, pet, jauge (mêmes règles que majJoueur du radeau 3D).
  let M = R.radeau.masse, cx = 0, cz = 0;
  for (const j of l.joueurs) {
    const k = libre ? cmd(j.pid) : null;
    const x = k ? Math.max(-1, Math.min(1, k.x || 0)) : 0;
    // Pas de zone morte ici : la manette du téléphone a déjà la sienne (petite) et envoie une glisse progressive
    // (un petit geste = une petite glisse). Avant, la zone morte du radeau 3D (0,2) s'ajoutait à la sienne.
    j.glisse = Math.abs(x) >= 0.01 ? x : 0;
    if (j.glisse) j.angle = ecart(j.angle + ((J.vitesseGlisse * j.glisse) / J.place) * dt);
    const veut = !!(k && k.pete) && go;
    // Appui pas encore vu (appui court arrivé entre deux pas) : il pète au moins ce pas-ci.
    const pouce = !!(k && go && k.appuis > j.appuis);
    if (k) j.appuis = Math.max(j.appuis, k.appuis || 0);
    if (!veut) j.attend = false;
    j.pete = (veut || pouce) && !j.bloque && !j.attend;
    if (j.pete) {
      j.rouge = Math.min(1, j.rouge + dt / P.dureeVidange);
      if (j.rouge >= 1) { j.bloque = true; j.pete = false; }
    } else {
      j.rouge = Math.max(0, j.rouge - dt / P.dureeRecuperation);
      if (j.rouge <= 0 && j.bloque) { j.bloque = false; if (!P.repartSiMaintenu && veut) j.attend = true; }
    }
    // Poids du joueur à sa place (repère du radeau).
    M += J.masse; cx += J.masse * Math.sin(j.angle) * J.place; cz += J.masse * Math.cos(j.angle) * J.place;
  }
  cx /= M; cz /= M; // centre de gravité (repère du radeau)
  let I = 0.5 * R.radeau.masse * R.radeau.rayonMasse ** 2 + R.radeau.masse * (cx * cx + cz * cz);
  // Forces des pets (vers le centre du radeau, à la place du joueur) et couple autour du centre de gravité.
  const sa = Math.sin(l.a), ca = Math.cos(l.a);
  let fx = 0, fz = 0, tau = 0;
  const f = P.force * P.puissance;
  for (const j of l.joueurs) {
    const lx = Math.sin(j.angle) * J.place, lz = Math.cos(j.angle) * J.place;
    I += J.masse * ((lx - cx) ** 2 + (lz - cz) ** 2);
    if (!j.pete) continue;
    const dlx = -Math.sin(j.angle) * f, dlz = -Math.cos(j.angle) * f; // vers le centre
    const Fx = dlx * ca + dlz * sa, Fz = -dlx * sa + dlz * ca;
    const rlx = lx - cx, rlz = lz - cz, rx = rlx * ca + rlz * sa, rz = -rlx * sa + rlz * ca;
    fx += Fx; fz += Fz; tau += Fx * rz - Fz * rx;
  }
  // L'eau : freinage par rapport à l'eau ; sur un toboggan, le courant emporte le radeau.
  c.chemin.localiser(l.x, l.z, l.idx, 12, LOC);
  l.idx = LOC.indice;
  const ici = c.chemin.a(LOC.s, 0, PT);
  const k = ici.courant, E = R.eau;
  const wx = ici.tx * E.courant * k, wz = ici.tz * E.courant * k, fr = E.trainee + E.entrainement * k;
  // Centre de gravité dans le monde (la vitesse suivie est celle du centre du radeau, assez proche).
  l.vx += (fx / M - fr * (l.vx - wx)) * dt;
  l.vz += (fz / M - fr * (l.vz - wz)) * dt;
  l.w += (tau / I - E.traineeRotation * l.w) * dt;
  l.x += l.vx * dt; l.z += l.vz * dt; l.a += l.w * dt;

  // Berges : le tube touche le bord de l'eau ; la vitesse vers la berge s'annule (petit rebond).
  c.chemin.localiser(l.x, l.z, l.idx, 12, LOC);
  l.idx = LOC.indice; l.s = LOC.s;
  const rr = R.radeau.rayon, lim = LOC.largeur / 2 - rr, dd = LOC.d - LOC.dc;
  let touche = false;
  if (Math.abs(dd) > lim) {
    const sg = Math.sign(dd), nx = Math.cos(LOC.cap) * sg, nz = -Math.sin(LOC.cap) * sg, pen = Math.abs(dd) - lim;
    l.x -= nx * pen; l.z -= nz * pen;
    const vn = l.vx * nx + l.vz * nz;
    if (vn > 0) { l.vx -= (1 + R.murs.rebond) * vn * nx; l.vz -= (1 + R.murs.rebond) * vn * nz; if (vn > R.choc.vitesseMin && w.t - l.chocT > R.choc.pause && !l.contre) { l.chocT = w.t; evenement(w, 'choc', l.k, vn); } }
    touche = true;
  }
  // Début et fin du chenal : un mur.
  for (const [s0, sg] of [[rr, 1], [c.longueur - rr, -1]]) {
    if ((l.s - s0) * sg >= 0) continue;
    const p = c.chemin.a(s0), pen = (s0 - l.s) * sg;
    l.x += p.tx * pen * sg; l.z += p.tz * pen * sg;
    const vn = -(l.vx * p.tx + l.vz * p.tz) * sg;
    if (vn > 0) { l.vx += p.tx * vn * sg; l.vz += p.tz * vn * sg; }
    touche = true;
  }
  l.contre = touche;

  // Obstacles proches : ceux qui poussent écartent le radeau, les piques le font éclater (radeau ou hippo).
  let tue = null;
  for (const o of c.obstacles) {
    if (l.s < o.smin - 3 || l.s > o.smax + 3) continue;
    formes(o, w.t, (type, ax, az, bx, bz, r, piques) => {
      if (tue) return;
      const d = distForme(type, ax, az, bx, bz, l.x, l.z);
      if (piques) {
        if (d < r + rr) { tue = o; return; }
        for (const j of l.joueurs) {
          versMonde(l, Math.sin(j.angle) * R.hippo.bord, Math.cos(j.angle) * R.hippo.bord, H);
          if (distForme(type, ax, az, bx, bz, H.x, H.z) < r + R.hippo.rayon) { tue = o; return; }
        }
      } else if (d < r + rr) {
        // Pousse : le radeau sort de la forme, sa vitesse vers elle s'annule.
        let nx, nz;
        if (type === 'c') { nx = l.x - ax; nz = l.z - az; } else {
          const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9, q = Math.max(0, Math.min(1, ((l.x - ax) * ex + (l.z - az) * ez) / l2));
          nx = l.x - (ax + ex * q); nz = l.z - (az + ez * q);
        }
        const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m;
        const pen = r + rr - d;
        l.x += nx * pen; l.z += nz * pen;
        const vn = l.vx * nx + l.vz * nz;
        if (vn < 0) { l.vx -= (1 + R.murs.rebond) * vn * nx; l.vz -= (1 + R.murs.rebond) * vn * nz; if (-vn > R.choc.vitesseMin && w.t - l.chocT > R.choc.pause) { l.chocT = w.t; evenement(w, 'choc', l.k, -vn); } }
      }
    });
    if (tue) break;
  }
  if (tue && libre) {
    l.boom = { t: w.t, x: l.x, z: l.z, a: l.a, vx: l.vx, vz: l.vz, type: tue.type, graine: (w.evn * 7 + l.k * 13) % 97 };
    l.morts++;
    for (const j of l.joueurs) j.pete = false;
    evenement(w, 'boom', l.k, 1);
    return;
  }
  // Points de passage et arrivée.
  if (l.cp < c.points.length && l.s >= c.points[l.cp]) { l.cp++; evenement(w, 'point', l.k, l.cp); }
  if (libre && go && l.s >= c.arrivee) { l.fin = w.t - (w.goAt || 0); for (const j of l.joueurs) j.pete = false; evenement(w, 'arrivee', l.k, 1); }
}

/** Avancée d'une ligne (0 → 1) pour la barre de progression et le classement en direct. */
export function avancee(l) {
  const c = course();
  if (l.fin != null) return 1;
  return Math.max(0, Math.min(1, (l.s - c.depart) / (c.arrivee - c.depart)));
}

// ---------------------------------------------------------------------------------------------------
// Le monde envoyé aux téléphones (mode Online, sans télé ; et télés branchées sur un salon) : l'appareil hôte fait
// tourner la course et envoie plusieurs fois par seconde un petit paquet (paquetMonde). Chaque téléphone le lit
// (lecteurMonde) et dessine le monde avec un petit retard, lissé entre deux paquets : les radeaux glissent sans
// à-coups même si les paquets arrivent irrégulièrement (réseau, relais), et les obstacles (calculés à partir du temps
// du monde) restent à leur place par rapport aux radeaux.

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** Une ligne en entier : [x, z, a, vx, vz, w, s, idx, cp, morts, fin (-1 = pas arrivé), retombe, boom (0 ou
 * [t, x, z, a, vx, vz, graine]), joueurs ([angle, rouge, pète, glisse, bloqué] chacun)]. */
export function paquetLigne(l) {
  const b = l.boom;
  return [r2(l.x), r2(l.z), r3(l.a), r2(l.vx), r2(l.vz), r3(l.w), r2(l.s), l.idx, l.cp, l.morts, l.fin == null ? -1 : r2(l.fin), r2(l.retombe),
    b ? [r3(b.t), r2(b.x), r2(b.z), r3(b.a), r2(b.vx), r2(b.vz), b.graine] : 0,
    l.joueurs.map((j) => [r3(j.angle), r2(j.rouge), j.pete ? 1 : 0, r2(j.glisse), j.bloque ? 1 : 0])];
}
/** Une ligne en bref (un radeau qu'on ne regarde pas : seulement pour la barre d'avancée) : [s, cp, fin, morts]. */
export const brefLigne = (l) => [r2(l.s), l.cp, l.fin == null ? -1 : r2(l.fin), l.morts];

/**
 * Le paquet d'un instant : t (temps du monde), go (départ, -1 = pas encore), l (une entrée par ligne : en entier pour
 * les lignes de `voir` (null = toutes), en bref pour les autres), ev (événements des 1,5 dernières secondes de ces
 * lignes : [n, sorte, ligne, f, t] ; le lecteur ne garde que les nouveaux).
 * L'appelant l'envoie dans une enveloppe (js/online/radeaux.js : { t: 'rdx-w', gid, q, m: paquet }).
 */
export function paquetMonde(w, voir = null, pleines = null, breves = null) {
  const l = w.lanes.map((x, k) => (voir == null || voir === k ? (pleines ? pleines[k] : paquetLigne(x)) : (breves ? breves[k] : brefLigne(x))));
  const ev = [];
  for (const e of w.ev) if (e.t >= w.t - 1.5 && (voir == null || voir === e.lane)) ev.push([e.n, e.k, e.lane, r2(e.f), r3(e.t)]);
  return { t: r3(w.t), go: w.goAt == null ? -1 : r3(w.goAt), l, ev };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, f) => a + (b - a) * f;
const nombre = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * Lecteur des paquets reçus → un monde à dessiner (même forme que celui de l'hôte : t, goAt, lanes, ev, evn).
 *   const L = lecteurMonde(); L.recevoir(paquet, performance.now() / 1000); const w = L.monde(performance.now() / 1000);
 * Le monde dessiné est un peu en retard sur le dernier paquet (`delai` : l'écart entre deux paquets + leur gigue) ;
 * entre deux paquets, positions et angles sont interpolés ; sans paquet récent, le radeau continue sur sa lancée
 * (au plus 0,25 s). Le temps affiché avance au rythme de l'horloge, accéléré ou freiné doucement pour rattraper.
 * Les objets rendus sont gardés d'une image à l'autre (rien de créé à chaque image, sauf un éclatement nouveau).
 */
export function lecteurMonde() {
  const paquets = [];   // paquets reçus, du plus ancien au plus récent (temps du monde) : { t, go, l, recu }
  const vus = [];       // [reçu, temps du monde − temps local] des 3 dernières secondes
  const evs = [];       // événements reçus { n, k, lane, f, t }, rangés par n
  let decal = null, gigue = 0.05, ecart = 0.08, dernierRecu = 0, tr = null, appel = 0, evMax = 0;
  const W = { t: 0, acc: 0, goAt: null, lanes: [], ev: [], evn: 0 };
  const PLUS = 0.025;   // marge du retard (s)

  function delai() { return clamp(ecart + gigue + PLUS, 0.05, 0.6); }

  function recevoir(p, maintenant) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.l) || typeof p.t !== 'number' || !Number.isFinite(p.t)) return false;
    if (paquets.some((x) => x.t === p.t)) return false; // déjà reçu (envoyé deux fois, ou par deux chemins)
    // Le monde a reculé de plus d'une seconde (l'hôte a rechargé sa page et repris la course enregistrée) : on oublie
    // tout et on repart de ce paquet (un paquet en retard ou dans le désordre ne recule que de quelques centièmes).
    if (paquets.length && p.t < paquets[paquets.length - 1].t - 1) { paquets.length = 0; vus.length = 0; evs.length = 0; decal = null; tr = null; evMax = 0; dernierRecu = 0; }
    const c = p.t - maintenant;
    vus.push([maintenant, c]);
    while (vus.length > 1 && maintenant - vus[0][0] > 3) vus.shift();
    let max = -Infinity, min = Infinity;
    for (const v of vus) { if (v[1] > max) max = v[1]; if (v[1] < min) min = v[1]; }
    decal = max; // le paquet arrivé le plus vite donne l'heure du monde la plus juste
    gigue = clamp(max - min, 0, 0.5);
    if (dernierRecu && maintenant > dernierRecu) ecart += (clamp(maintenant - dernierRecu, 0.01, 0.5) - ecart) * 0.15;
    dernierRecu = maintenant;
    const q = { t: p.t, go: nombre(p.go, -1), l: p.l, recu: maintenant };
    let i = paquets.length;
    while (i > 0 && paquets[i - 1].t > q.t) i--;
    paquets.splice(i, 0, q);
    while (paquets.length > 40) paquets.shift();
    if (Array.isArray(p.ev)) {
      for (const e of p.ev) {
        if (!Array.isArray(e) || typeof e[0] !== 'number' || e[0] <= evMax - 60 || evs.some((x) => x.n === e[0])) continue;
        evs.push({ n: e[0], k: String(e[1]), lane: nombre(e[2]), f: nombre(e[3]), t: nombre(e[4]) });
      }
      evs.sort((a, b) => a.n - b.n);
      while (evs.length > 40) evs.shift();
    }
    return true;
  }

  // ---- Une ligne lue dans un paquet (o = l'objet rendu, gardé) ----
  const plein = (e) => Array.isArray(e) && e.length >= 14 && Array.isArray(e[13]);
  function ligne(o, k, A, B, f) {
    o.k = k;
    if (!plein(A)) { // en bref : barre d'avancée seulement
      o.bref = true; o.s = nombre(A && A[0]); o.cp = nombre(A && A[1]); const fin = nombre(A && A[2], -1); o.fin = fin < 0 ? null : fin; o.morts = nombre(A && A[3]);
      o.boom = null; o.joueurs.length = 0;
      return;
    }
    o.bref = false;
    // Pas d'interpolation à travers un éclatement, une retombée ou un saut (retour au dernier point) : on garde A.
    const bA = A[12] ? A[12][0] : -1, bB = B && plein(B) && B[12] ? B[12][0] : -1;
    if (!B || !plein(B) || bA !== bB || A[11] !== B[11] || Math.hypot(B[0] - A[0], B[1] - A[1]) > 4 || A[13].length !== B[13].length) B = null;
    const g = B ? f : 0;
    o.x = lerp(A[0], B ? B[0] : A[0], g); o.z = lerp(A[1], B ? B[1] : A[1], g);
    o.a = A[2] + (B ? ecartA(B[2] - A[2]) * g : 0);
    o.vx = lerp(A[3], B ? B[3] : A[3], g); o.vz = lerp(A[4], B ? B[4] : A[4], g); o.w = lerp(A[5], B ? B[5] : A[5], g);
    o.s = lerp(A[6], B ? B[6] : A[6], g); o.idx = nombre(B ? B[7] : A[7]);
    o.cp = nombre(A[8]); o.morts = nombre(A[9]); o.fin = A[10] < 0 ? null : A[10]; o.retombe = nombre(A[11], -10);
    const b = A[12];
    if (!b) o.boom = null;
    else if (!o.boom || o.boom.t !== b[0]) o.boom = { t: b[0], x: b[1], z: b[2], a: b[3], vx: b[4], vz: b[5], graine: nombre(b[6]) };
    const jA = A[13], jB = B ? B[13] : null;
    o.joueurs.length = jA.length;
    for (let i = 0; i < jA.length; i++) {
      const j = o.joueurs[i] || (o.joueurs[i] = { hippo: 0, angle: 0, rouge: 0, pete: false, glisse: 0, bloque: false });
      const a = jA[i], b2 = jB ? jB[i] : null;
      j.hippo = hippoDe(k, i);
      j.angle = a[0] + (b2 ? ecartA(b2[0] - a[0]) * g : 0);
      j.rouge = lerp(a[1], b2 ? b2[1] : a[1], g);
      const d = b2 && g >= 0.5 ? b2 : a;
      j.pete = !!d[2]; j.glisse = nombre(d[3]); j.bloque = !!d[4];
    }
  }
  const ecartA = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI;

  /** Le monde à dessiner maintenant (null tant qu'aucun paquet n'est arrivé). */
  function monde(maintenant) {
    if (!paquets.length || decal == null) return null;
    const cible = maintenant + decal - delai();
    if (tr == null || Math.abs(cible - tr) > 0.6) tr = cible;
    else tr += Math.max(0, maintenant - appel) * clamp(1 + (cible - tr) * 1.5, 0.75, 1.3);
    appel = maintenant;
    // Paquets qui ne servent plus (on garde celui juste avant le temps affiché).
    while (paquets.length > 2 && paquets[1].t <= tr) paquets.shift();
    let A = null, B = null;
    for (const p of paquets) { if (p.t <= tr) A = p; else { B = p; break; } }
    let f = 0, ext = 0;
    if (!A) { A = B; B = null; } // affiché avant le plus vieux paquet : on montre celui-ci
    else if (B) f = clamp((tr - A.t) / (B.t - A.t), 0, 1);
    else ext = Math.min(0.25, Math.max(0, tr - A.t)); // plus de paquet : le radeau continue sur sa lancée
    const n = A.l.length;
    W.lanes.length = n;
    for (let k = 0; k < n; k++) {
      const o = W.lanes[k] || (W.lanes[k] = { k, joueurs: [], boom: null });
      ligne(o, k, A.l[k], B ? B.l[k] : null, f);
      if (ext && !o.bref && !o.boom && o.fin == null) { o.x += o.vx * ext; o.z += o.vz * ext; o.a += o.w * ext; }
    }
    W.t = B ? tr : A.t + ext; // sans paquet suivant, le temps s'arrête 0,25 s après le dernier (obstacles compris)
    let go = -1;
    for (const p of paquets) if (p.go >= 0) go = p.go;
    W.goAt = go >= 0 ? go : null;
    W.ev.length = 0;
    for (const e of evs) if (e.t <= W.t + 1e-6) { W.ev.push(e); if (e.n > evMax) evMax = e.n; }
    W.evn = evMax;
    return W;
  }

  return {
    recevoir,
    monde,
    /** Plus rien (nouvelle course). */
    vider() { paquets.length = 0; vus.length = 0; evs.length = 0; decal = null; tr = null; evMax = 0; W.lanes.length = 0; },
    /** Un paquet arrivé depuis moins de `s` secondes ? */
    actif: (maintenant, s = 2) => !!paquets.length && maintenant - dernierRecu < s,
    /** Pour les tests : retard choisi, écart moyen entre deux paquets, gigue, paquets gardés, temps affiché. */
    etat: () => ({ delai: delai(), ecart, gigue, paquets: paquets.length, t: tr, dernier: paquets.length ? paquets[paquets.length - 1].t : null }),
  };
}

// ---------------------------------------------------------------------------------------------------
// Prédiction du joueur (téléphone qui n'est pas l'hôte, mode Online sans télé). Même méthode que pour La conquête
// (conquete-core.js, `predicteur`) : l'hôte garde la vérité, ce téléphone fait avancer SON radeau tout de suite avec la règle de
// l'hôte (`pasRadeau`, telle quelle) et les commandes qu'il vient d'envoyer, puis se recale à chaque réponse de l'hôte.
// Les obstacles qui bougent (rondin, portes, croix…) sont dessinés au temps du monde où les commandes d'aujourd'hui agiront
// (temps de l'hôte + trajet de la commande) : ce qu'on voit est ce que l'hôte évaluera.

/**
 * Chiffres de la prédiction (PROVISOIRES, à régler en jouant) : `rejeuMax` = au-delà de ce retard (s) sur l'hôte, on lui fait
 * confiance sans rejouer ; `saut` = écart (m) au-delà duquel on recale d'un coup (retour au point, gros choc) au lieu de
 * glisser ; `lissage` = temps (s) que met un petit écart à se résorber ; `histoire` = durée (s) des commandes gardées ;
 * `silence` = sans nouvelles de l'hôte depuis ce temps (s), on dessine de nouveau ce que l'hôte envoie ; `tempsLisse` = part du
 * dernier trajet mesuré prise dans le temps affiché des obstacles (0…1).
 */
export const PREDICTION_RADEAU = { rejeuMax: 3, saut: 3, lissage: 0.1, histoire: 12, silence: 1, tempsLisse: 0.2 };

const ligneVide = () => ({ k: 0, x: 0, z: 0, a: 0, vx: 0, vz: 0, w: 0, idx: 0, s: 0, cp: 0, morts: 0, joueurs: [], boom: null, retombe: -10, fin: null, place: 0, chocT: -10, contre: false });
const joueurVide = () => ({ pid: 0, hippo: 0, angle: 0, rouge: 0, bloque: false, pete: false, attend: false, appuis: 0, glisse: 0 });

/** Copie d'une ligne dans une autre (sans rien créer, sauf des joueurs la première fois). */
function copierLigne(src, dst) {
  dst.k = src.k; dst.x = src.x; dst.z = src.z; dst.a = src.a; dst.vx = src.vx; dst.vz = src.vz; dst.w = src.w;
  dst.idx = src.idx; dst.s = src.s; dst.cp = src.cp; dst.morts = src.morts; dst.boom = src.boom; dst.retombe = src.retombe;
  dst.fin = src.fin; dst.place = src.place; dst.chocT = src.chocT; dst.contre = src.contre;
  const n = src.joueurs.length;
  dst.joueurs.length = n;
  for (let i = 0; i < n; i++) {
    const a = src.joueurs[i], b = dst.joueurs[i] || (dst.joueurs[i] = joueurVide());
    b.pid = a.pid; b.hippo = a.hippo; b.angle = a.angle; b.rouge = a.rouge; b.bloque = a.bloque; b.pete = a.pete; b.attend = a.attend; b.appuis = a.appuis; b.glisse = a.glisse;
  }
}

/** Une ligne reçue (`paquetLigne`) lue dans `dst`. Les joueurs y sont numérotés (pid = leur rang). */
function lireLigne(e, k, dst) {
  dst.k = k; dst.x = nombre(e[0]); dst.z = nombre(e[1]); dst.a = nombre(e[2]); dst.vx = nombre(e[3]); dst.vz = nombre(e[4]); dst.w = nombre(e[5]);
  dst.s = nombre(e[6]); dst.idx = nombre(e[7]); dst.cp = nombre(e[8]); dst.morts = nombre(e[9]);
  const fin = nombre(e[10], -1); dst.fin = fin < 0 ? null : fin;
  dst.retombe = nombre(e[11], -10);
  const b = e[12];
  dst.boom = Array.isArray(b) ? { t: nombre(b[0]), x: nombre(b[1]), z: nombre(b[2]), a: nombre(b[3]), vx: nombre(b[4]), vz: nombre(b[5]), graine: nombre(b[6]) } : null;
  dst.place = 0; dst.chocT = -10; dst.contre = false;
  const J = e[13];
  dst.joueurs.length = J.length;
  for (let i = 0; i < J.length; i++) {
    const a = Array.isArray(J[i]) ? J[i] : [], j = dst.joueurs[i] || (dst.joueurs[i] = joueurVide());
    j.pid = i; j.hippo = hippoDe(k, i); j.angle = nombre(a[0]); j.rouge = clamp(nombre(a[1]), 0, 1); j.pete = !!a[2]; j.glisse = nombre(a[3]); j.bloque = !!a[4];
    j.attend = false; j.appuis = 0;
  }
}

/**
 * Le prédicteur d'un téléphone. Il ne change rien à la partie : seulement ce que CE téléphone dessine de SON radeau.
 *   const pr = predicteurRadeau();
 *   pr.commande(x, pete, appuis, q, t);                       // à chaque commande envoyée (q = son numéro d'envoi, t = horloge en s)
 *   pr.recevoir({ m: paquet monde, k: mon radeau, i: mon rang, a: { q, d } | null, until }, maintenant);
 *   pr.actif(true, maintenant);                               // la course tourne, je suis dans une équipe et pas arrivé
 *   pr.avancer(maintenant); const ligne = pr.ligne(maintenant), t = pr.temps(), goAt = pr.goAt();   // à chaque image
 * `ligne()` rend la ligne à dessiner à la place de celle du lecteur (objet réutilisé), ou null (on dessine le lecteur) ; `temps()`
 * rend alors le temps du monde à utiliser pour tout le reste (obstacles, compte à rebours).
 * Recalage (à chaque réponse de l'hôte) : l'hôte donne sa ligne (état à son temps `m.t`), la dernière commande reçue de moi (`a.q`)
 * et depuis combien de temps (`a.d`). On sait quand le téléphone l'a envoyée : l'hôte en est là pour l'instant `envoi + d`. On part
 * de sa ligne et on rejoue les commandes envoyées depuis (coéquipiers figés tels que l'hôte les dit) jusqu'à maintenant.
 * L'écart avec ce qui est dessiné se résorbe en douceur (`lissage`), ou d'un coup s'il est grand.
 * Jamais prédit : un éclatement, une arrivée (le radeau s'arrête juste avant et attend l'hôte), et tant que l'hôte n'a rien
 * accusé (ancienne version, rien envoyé encore) : le téléphone dessine le lecteur, comme avant.
 */
export function predicteurRadeau() {
  const P = PREDICTION_RADEAU;
  const ZERO = { q: null, t: -Infinity, x: 0, p: false, n: 0 };
  const cmds = [];
  const cmdA = (t) => { for (let i = cmds.length - 1; i >= 0; i--) if (cmds[i].t <= t) return cmds[i]; return ZERO; };
  const L = ligneVide(), A = ligneVide(), SV = ligneVide();
  const D = { k: 0, bref: false, x: 0, z: 0, a: 0, vx: 0, vz: 0, w: 0, idx: 0, s: 0, cp: 0, morts: 0, joueurs: [], boom: null, retombe: -10, fin: null };
  const wp = { t: 0, acc: 0, goAt: null, lanes: [], ev: [], evn: 0 };
  const off = { x: 0, z: 0, a: 0, j: [0, 0, 0, 0] };
  const CMD = { x: 0, pete: false, appuis: 0 }, REPOS = { x: 0, pete: false, appuis: 0 }, gel = [];
  const memoB = { orig: null, obj: null }, memoR = { orig: null, val: -10 };
  const st = { recus: 0, recalages: 0, sauts: 0, ignores: 0, sansAccuse: 0, ecart: 0, gels: 0 };
  let marche = false, pret = false, utile = false, hote = false, ackVu = false, gele = false;
  let dernier = -Infinity, recuT = -Infinity, tPrec = null, tAff = null, tOff = null, moi = 0, tCmd = 0, k = 0, retombePrec = null;
  const cmdFn = (i) => {
    if (i === moi) { const c = cmdA(tCmd); CMD.x = c.x; CMD.pete = c.p; CMD.appuis = c.n; return CMD; }
    return gel[i] || REPOS;
  };

  /** Un pas de physique de ma ligne de travail (jamais jusqu'à un éclatement ni une arrivée : on s'arrête juste avant). */
  function pas1(dt) {
    if (!gele) {
      copierLigne(L, SV);
      const go = wp.goAt != null && wp.t >= wp.goAt - 1e-9;
      pasRadeau(wp, L, dt, cmdFn, go);
      wp.ev.length = 0;
      if (L.boom || L.fin != null) { copierLigne(SV, L); gele = true; st.gels++; }
    }
    wp.t += dt;
  }

  function avancer(maintenant) {
    if (tPrec == null) { tPrec = maintenant; return; }
    const dt = maintenant - tPrec;
    tPrec = maintenant;
    if (!(dt > 0) || !marche || !pret || maintenant - recuT > P.silence) return;
    let reste = Math.min(dt, 0.1), t = maintenant - reste;   // page cachée ou image très longue : pas plus de 0,1 s à rattraper
    const fait = reste;
    while (reste > 1e-9) { const d = Math.min(REGLAGES.pas, reste); tCmd = t; pas1(d); t += d; reste -= d; }
    // Temps affiché des obstacles : il suit le temps prédit en douceur (il ne saute pas à chaque réponse de l'hôte).
    if (tAff == null || Math.abs(wp.t - tAff) > 0.6) tAff = wp.t;
    else tAff += fait * clamp(1 + (wp.t - tAff) * 1.5, 0.75, 1.3);
    const f = Math.exp(-dt / P.lissage);
    off.x *= f; off.z *= f; off.a *= f;
    for (let i = 0; i < off.j.length; i++) off.j[i] *= f;
  }

  return {
    /** Une commande vient d'être envoyée à l'hôte (q = son numéro d'envoi, t = horloge du téléphone en secondes). */
    commande(x, pete, appuis, q, t) {
      avancer(t);
      cmds.push({ q, t, x: clamp(nombre(x), -1, 1), p: !!pete, n: Math.max(0, Math.floor(nombre(appuis))) });
      while (cmds.length > 2 && cmds[1].t < t - P.histoire) cmds.shift();
    },
    /** La course tourne et mon radeau est en jeu ? (sinon on dessine simplement ce que dit l'hôte) */
    actif(oui, maintenant) { oui = !!oui; if (oui && !marche && maintenant != null) tPrec = maintenant; marche = oui; },
    /** Un paquet du monde de l'hôte. Renvoie vrai s'il a servi. */
    recevoir(r, maintenant) {
      const m = r && r.m, e = m && Array.isArray(m.l) && Number.isInteger(r.k) ? m.l[r.k] : null;
      if (!e || !Number.isFinite(m.t) || e.length < 14 || !Array.isArray(e[13]) || !Number.isInteger(r.i) || r.i < 0 || r.i >= e[13].length) { st.ignores++; return false; }
      if (m.t < dernier - 1) { dernier = -Infinity; pret = utile = hote = false; tOff = tAff = null; retombePrec = null; }   // monde reparti en arrière (partie reprise)
      if (m.t <= dernier) { st.ignores++; return false; }             // ancien, ou en double (deux chemins)
      dernier = m.t; recuT = maintenant; st.recus++;
      avancer(maintenant);
      const avant = pret && utile && !hote;
      let ox = 0, oz = 0, oa = 0; const oj = [];
      if (avant) { ox = L.x + off.x; oz = L.z + off.z; oa = L.a + off.a; for (let i = 0; i < L.joueurs.length; i++) oj[i] = L.joueurs[i].angle + (off.j[i] || 0); }
      lireLigne(e, r.k, A);
      k = r.k; moi = r.i;
      const a = r.a && Number.isFinite(r.a.q) ? r.a : null;
      if (a) ackVu = true;
      // Quand l'hôte a-t-il été dans cet état, dans le temps de ce téléphone ?
      const c = a ? cmds.find((x) => x.q === a.q) : null;
      let tau;
      if (c) {
        tau = Math.min(maintenant, c.t + Math.max(0, nombre(a.d)));
        const mes = m.t - tau;   // temps du monde où une commande envoyée à cet instant agira, moins l'horloge du téléphone
        tOff = tOff == null || Math.abs(mes - tOff) > 0.6 ? mes : tOff + (mes - tOff) * P.tempsLisse;
      } else if (tOff != null) tau = Math.min(maintenant, m.t - tOff);   // accusé inconnu (trop ancien) : le trajet mesuré avant fait foi
      else { st.sansAccuse++; tau = maintenant; }
      const goAt = nombre(m.go, -1) >= 0 ? m.go : (Number.isFinite(r.until) ? r.until : null);
      const suivre = (pourEclat) => {   // rien à prédire : le téléphone dessine ce que dit l'hôte (ou son éclatement)
        copierLigne(A, L); off.x = off.z = off.a = 0; off.j.fill(0);
        wp.t = m.t + Math.max(0, maintenant - tau); wp.goAt = goAt; gele = true; pret = true; utile = false; hote = !!pourEclat;
        if (hote && tAff == null) tAff = wp.t;
        return true;
      };
      // Événements du dessin (éclatement, retombée) : repris au moment où le téléphone les voit pour la première fois, pour
      // qu'ils commencent comme chez l'hôte (le temps affiché est en avance sur le monde reçu).
      const decalage = Math.max(0, (maintenant - tau));
      if (A.boom) {
        if (memoB.orig !== A.boom.t) { memoB.orig = A.boom.t; memoB.obj = { ...A.boom, t: A.boom.t + decalage }; }
      }
      if (A.retombe !== memoR.orig) { memoR.orig = A.retombe; memoR.val = A.retombe < 0 ? A.retombe : A.retombe + decalage; }
      if (!marche || A.fin != null || !ackVu) return suivre(false);
      if (A.boom) return suivre(tOff != null);
      if (!c && tOff == null) return suivre(false);   // ni accusé connu ni trajet mesuré : rien à prédire encore
      if (maintenant - tau > P.rejeuMax) { st.sansAccuse++; return suivre(false); }
      // Rejeu : l'état de l'hôte, puis les commandes envoyées depuis.
      copierLigne(A, L);
      const mienne = L.joueurs[moi];
      mienne.appuis = c ? c.n : cmdA(tau).n;
      gel.length = L.joueurs.length;
      for (let i = 0; i < L.joueurs.length; i++) {
        const j = L.joueurs[i];
        if (i === moi) continue;
        const g = gel[i] || (gel[i] = { x: 0, pete: false, appuis: 0 });
        g.x = j.glisse; g.pete = j.pete; g.appuis = 0; j.appuis = 0;
      }
      wp.t = m.t; wp.goAt = goAt; gele = false;
      for (let t = tau; t < maintenant - 1e-9;) { const d = Math.min(REGLAGES.pas, maintenant - t); tCmd = t; pas1(d); t += d; }
      const teleporte = retombePrec != null && A.retombe !== retombePrec;
      retombePrec = A.retombe;
      st.recalages++;
      if (avant && !teleporte) {
        const ex = ox - L.x, ez = oz - L.z;
        st.ecart = Math.hypot(ex, ez);
        if (st.ecart > P.saut) { off.x = off.z = off.a = 0; off.j.fill(0); st.sauts++; }
        else { off.x = ex; off.z = ez; off.a = ecart(oa - L.a); for (let i = 0; i < L.joueurs.length && i < off.j.length; i++) off.j[i] = ecart(oj[i] - L.joueurs[i].angle); }
      } else { off.x = off.z = off.a = 0; off.j.fill(0); if (avant) st.sauts++; }
      if (tAff == null) tAff = wp.t;
      pret = true; utile = true; hote = false;
      return true;
    },
    avancer,
    /** La ligne de mon radeau à dessiner (objet réutilisé), ou null : on dessine alors le lecteur. */
    ligne(maintenant) {
      if (!marche || !pret || (!utile && !hote) || tPrec == null || tPrec - recuT > P.silence) return null;
      void maintenant;
      D.k = k; D.bref = false;
      D.x = L.x + off.x; D.z = L.z + off.z; D.a = L.a + off.a; D.vx = L.vx; D.vz = L.vz; D.w = L.w; D.idx = L.idx; D.s = L.s; D.cp = L.cp; D.morts = L.morts;
      D.fin = L.fin; D.boom = hote ? memoB.obj : null; D.retombe = memoR.val;
      const n = L.joueurs.length;
      D.joueurs.length = n;
      for (let i = 0; i < n; i++) {
        const s = L.joueurs[i], d = D.joueurs[i] || (D.joueurs[i] = { hippo: 0, angle: 0, rouge: 0, pete: false, glisse: 0, bloque: false });
        d.hippo = s.hippo; d.angle = s.angle + (off.j[i] || 0); d.rouge = s.rouge; d.pete = s.pete; d.glisse = s.glisse; d.bloque = s.bloque;
      }
      return D;
    },
    /** Temps du monde à dessiner pour tout le reste quand `ligne()` rend quelque chose. */
    temps: () => (tAff != null ? tAff : wp.t),
    goAt: () => wp.goAt,
    /** Le prédicteur sert-il (course en cours, accusé de l'hôte reçu) ? */
    suit: () => marche && pret && (utile || hote),
    vider() { cmds.length = 0; off.x = off.z = off.a = 0; off.j.fill(0); pret = utile = hote = ackVu = gele = false; dernier = -Infinity; recuT = -Infinity; tPrec = null; tAff = tOff = null; retombePrec = null; memoB.orig = null; memoR.orig = null; },
    etat: () => ({ actif: marche, pret, utile, hote, gele, ...st, off: Math.hypot(off.x, off.z), commandes: cmds.length, t: tAff, trajet: tOff, ackVu }),
  };
}
