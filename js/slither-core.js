// Slither.io : logique sans interface (règles validées : docs/slither/SPEC.md). Partagée par l'hôte (la télé en TV
// Mode, le téléphone du chef en Online, le téléphone en Local solo), les téléphones qui dessinent la partie et les tests.
// - Énorme nappe rectangulaire fixe (240 × 135, format 16:9) SANS bord mortel (toroïdale : on traverse d'un bord à l'autre).
// - Chaque saucisse avance en continu, tourne en douceur sur 360°, peut booster (plus vite, consomme de la longueur et laisse
//   des miettes mangeables derrière). Manger les condiments de la nappe ou les restes d'une saucisse éliminée fait grandir.
// - Collisions : propre corps sans danger ; tête contre le corps d'un autre = explosion en festin ; tête-à-tête = la petite
//   meurt (si taille presque égale à ±5 %, les deux meurent). Réapparition 3 s plus tard avec 2,5 s d'invincibilité.
// - État du monde (`w`) : données pures seulement (sauvegarde / reprise `pack`, hasard reproductible `w.seed`).
import { COULEURS_PERSO } from './perso.js';
import { attribuerTitres, dureeTxt } from './titres-core.js';

export const REGLAGES = {
  pas: 1 / 60,         // pas de temps fixe (s)
  W: 240,              // largeur de la nappe (unités du monde, 16:9)
  H: 135,              // hauteur de la nappe
  depart: 30,          // taille de départ (cm)
  boostMin: 40,        // taille minimale pour booster (cm)
  vitesse: 10.5,       // unités / s en vitesse normale
  vitesseBoost: 20.2,  // unités / s max en boost (plus fort pour les petites saucisses)
  vitesseBoostMin: 14.5, // unités / s min en boost pour les géantes (reste plus rapide que les proies)
  boostCout: 11,       // cm/s de base perdus en boost (augmente avec la taille)
  pasSeg: 0.32,        // distance entre deux points du corps (courbes fluides)
  cst: 0.43,           // tirage souple des segments vers l'avant (coupe les virages comme Slither.io)
  retour: 3,           // s avant réapparition après élimination
  invuln: 2.5,         // s d'invincibilité après réapparition
  stale: 2.6,          // manette sans nouvelles : direction gardée, boost coupé
  nourriture: 360,     // nombre de condiments ambiants sur l'énorme nappe
  nourritureMax: 900,  // plafond total (ambiants + festins + miettes)
  proies: 7,           // proies dorées mobiles qui fuient quand on s'approche
  vieFestin: 35,       // s avant disparition des restes d'une saucisse
  vieMiette: 18,       // s avant disparition d'une miette de boost
  teteEgalite: 0.05,   // écart relatif en dessous duquel un tête-à-tête élimine les deux
  journal: 2000,       // changements de nourriture gardés pour le delta réseau
  max: 60 * 60,        // garde-fou (1 h) même en mode sans limite
};

// Pièces variées pour les 15+ bots (tous les ids existent dans js/perso-choix.js).
export const BOTS_PERSO = [
  { tete: ['casquette'], yeux: ['heureux'] },
  { tete: ['cornes'], yeux: ['colere'] },
  { oreilles: ['casque'], bouche: ['sucette'] },
  { tete: ['fete'], barbe: ['moustache'] },
  { tete: ['moto'] },
  { tete: ['bonnet'], bouche: ['curedent'] },
  { tete: ['couronne'], yeux: ['clin'] },
  { tete: ['bandana'], yeux: ['mefiant'] },
  { cheveux: ['iroquois'], oreilles: ['ecouteurs'] },
  { tete: ['chapeau'], barbe: ['bouc'] },
  { tete: ['licorne'], yeux: ['ronds'] },
  { cheveux: ['afro'], bouche: ['bulle'] },
  { tete: ['heaume'] },
  { tete: ['tricorne'], yeux: ['pirate'] },
  { tete: ['aureole'], yeux: ['emu'] },
  { cheveux: ['pics'], bouche: ['sifflet'] },
  { tete: ['diademe'], yeux: ['fou'] },
  { tete: ['fourchette'], barbe: ['grande'] },
  { tete: ['belier'], yeux: ['mechant'] },
  { cheveux: ['bol'], bouche: ['paille'] },
];

/** Réglages proposés : 0 = sans limite (par défaut partout). */
export const BUTS = [0, 150, 300, 500, 1000];
export const TEMPS = [0, 2, 3, 5, 10];
export const BOTS_CHOIX = [0, 5, 10, 15, 20];
export const BOTS_DEFAUT = 15;
export const BOTS_MAX = 20;
export const MAX_SAUCISSES = 36;

/**
 * Niveau des bots (plan jeux .io, lot 2.1). « normal » = l'IA d'avant, à l'identique (parties reprises, tests) ; « difficile »
 * (par défaut) et « expert » réagissent plus vite, voient plus loin, interceptent là où sera la tête de la proie, encerclent
 * plus tôt, fuient avant la collision et boostent à bon escient. Ils gardent de petites imperfections (cap qui bave,
 * distraction) pour rester battables. Un bot lit `e.ia.niv` (sinon `w.niveau`, sinon « normal » : ancienne sauvegarde).
 */
export const NIVEAUX = ['normal', 'difficile', 'expert'];
export const NIVEAU_DEFAUT = 'difficile';
export const NIVEAUX_BOT = {
  normal: {
    revoirMin: 0.2, revoirPlage: 0.25,   // s entre deux revues de cible
    vue: 1,              // portée de détection (proies, aliments) : multiplicateur du rayon
    ratioAttaque: 1.25,  // taille relative à partir de laquelle il coupe la route d'un rival
    devance: 0,          // 0 = point fixe 4,5 unités devant la tête ; sinon part de la distance où il vise (interception)
    attaque: 0.55,       // chance d'attaquer quand une proie est à portée (à chaque revue)
    coilMin: 150, coilRatio: 0.65,       // encerclement : sa taille minimale, taille de la proie / la sienne
    fuite: 1,            // rayon de sécurité autour des corps et des grosses têtes
    fuiteDir: 0,         // 1 = il fuit aussi avant la collision (direction de la tête adverse)
    boostFuite: 0.62, boostMarge: 15,    // danger et marge de taille (au-dessus de boostMin) pour booster en fuyant
    aliments: 45,        // aliments examinés à chaque revue
    festin: 3.6,         // poids des restes d'une saucisse
    bruit: 0,            // écart de cap aléatoire (± rad)
    distrait: 0,         // chance de continuer tout droit à une revue
  },
  difficile: {
    revoirMin: 0.12, revoirPlage: 0.16, vue: 1.5, ratioAttaque: 1.18, devance: 0.7, attaque: 0.8,
    coilMin: 90, coilRatio: 0.72, fuite: 1.15, fuiteDir: 1, boostFuite: 0.6, boostMarge: 18,
    aliments: 90, festin: 5, bruit: 0.1, distrait: 0.025,
  },
  expert: {
    revoirMin: 0.07, revoirPlage: 0.1, vue: 1.7, ratioAttaque: 1.1, devance: 1.15, attaque: 1,
    coilMin: 70, coilRatio: 0.8, fuite: 1.3, fuiteDir: 1, boostFuite: 0.55, boostMarge: 25,
    aliments: 110, festin: 6, bruit: 0.04, distrait: 0.008,
  },
};
const paramsBot = (w, e) => NIVEAUX_BOT[(e.ia && e.ia.niv) || w.niveau] || NIVEAUX_BOT.normal;

/** Champ de vision sur téléphone (unités visibles sur le plus petit côté) : s'élargit en douceur quand on grandit. */
export const VUE = { min: 17, max: 32 };
export function champVue(cm) {
  const k = Math.min(1, Math.max(0, (cm - REGLAGES.depart) / 700));
  return VUE.min + (VUE.max - VUE.min) * Math.pow(k, 0.65);
}

/** Palette de couleurs bien visibles sur la nappe crème (reprise de perso.js). */
export const PALETTE = ['rouge', 'ciel', 'jaune', 'vert', 'violet', 'orange', 'rose', 'turquoise', 'bleu', 'sapin', 'fuchsia',
  'caramel', 'menthe', 'bordeaux', 'marine', 'kaki', 'lavande', 'peche', 'chocolat', 'anthracite'];
const HEX = Object.fromEntries(COULEURS_PERSO.map((c) => [c.id, c.c]));
export const couleurHex = (id) => HEX[id] || HEX.rouge;

/** Taille affichée en cm (< 1 m) ou en m (>= 1 m). */
export function tailleTxt(cm) {
  const n = Math.max(0, Math.round(cm || 0));
  if (n < 100) return `${n} cm`;
  const m = (n / 100).toFixed(n >= 1000 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',');
  return `${m} m`;
}

/** Rayon du tube-saucisse (unités du monde) selon sa taille en cm. */
export function rayonDe(cm) {
  return 0.62 + Math.min(0.98, Math.sqrt(Math.max(0, cm - REGLAGES.depart)) * 0.042);
}

/**
 * Anti-domination (plan jeux .io, lot 2.2) : une saucisse énorme braque de plus en plus large. Le rayon du tube (donc le
 * braquage de base) plafonne vers 574 cm : au-delà, rien n'empirait. De `debut` à `plein` cm, la vitesse de rotation est
 * divisée jusqu'à (1 + `largeur`) ; la vitesse en avant ne change pas (règle validée : même vitesse linéaire). Chiffres
 * PROVISOIRES, à retoucher en jouant. Sous `debut`, le facteur vaut exactement 1 : rien ne change.
 */
export const GEANT = { debut: 500, plein: 1000, largeur: 0.4 };
export function braquageGeant(cm) {
  if (!(cm > GEANT.debut)) return 1;
  const k = Math.min(1, (cm - GEANT.debut) / (GEANT.plein - GEANT.debut));
  return 1 / (1 + GEANT.largeur * k);
}

/** Longueur physique du corps sur la nappe (unités du monde) : assez longue pour encercler les rivaux. */
export function longueurDe(cm) {
  return 2.6 + Math.pow(Math.max(0, cm - REGLAGES.depart), 0.87) * 0.28;
}

/** Vitesse en boost (unités / s) : les petites saucisses boostent nettement plus fort que les géantes. */
export function vitesseBoostDe(cm) {
  const k = Math.min(1, Math.max(0, (cm - REGLAGES.boostMin) / 960));
  return REGLAGES.vitesseBoost - (REGLAGES.vitesseBoost - REGLAGES.vitesseBoostMin) * Math.pow(k, 0.58);
}

// ---------------- Géométrie toroïdale (sans bord mortel) ----------------
export const wrapX = (x, W = REGLAGES.W) => ((x % W) + W) % W;
export const wrapY = (y, H = REGLAGES.H) => ((y % H) + H) % H;
export function diffX(a, b, W = REGLAGES.W) {
  let d = b - a;
  if (d > W * 0.5) d -= W;
  else if (d < -W * 0.5) d += W;
  return d;
}
export function diffY(a, b, H = REGLAGES.H) {
  let d = b - a;
  if (d > H * 0.5) d -= H;
  else if (d < -H * 0.5) d += H;
  return d;
}
export function dist2(ax, ay, bx, by, W = REGLAGES.W, H = REGLAGES.H) {
  const dx = diffX(ax, bx, W), dy = diffY(ay, by, H);
  return dx * dx + dy * dy;
}
function diffAngle(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Hasard reproductible (graine stockée dans w.seed pour la reprise).
function hasard(w) {
  let x = w.seed | 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  w.seed = x | 0 || 1;
  return ((x >>> 0) % 1e6) / 1e6;
}

const NOMS_BOTS = [
  'Chipolata', 'Merguez', 'Knacki', 'Toulouse', 'Francfort', 'Morteau', 'Diot', 'Chorizo',
  'Boudin', 'Cervelas', 'Ketchup', 'Moutarde', 'Cornichon', 'Frite', 'Bretzel', 'Piment',
  'Barbec', 'Baguette', 'Pickles', 'Gaufre',
];

// Types de nourriture : 0..6 = condiments pique-nique, 7 = festin d'une saucisse éliminée, 8 = miette de boost.
const CONDIMENTS = [
  { k: 0, v: 2.2, r: 0.44 }, // ketchup
  { k: 1, v: 2.2, r: 0.44 }, // moutarde
  { k: 2, v: 2.0, r: 0.42 }, // mayo
  { k: 3, v: 3.2, r: 0.54 }, // mini-frite
  { k: 4, v: 2.8, r: 0.48 }, // tomate cerise
  { k: 5, v: 3.6, r: 0.52 }, // fromage
  { k: 6, v: 2.5, r: 0.44 }, // olive
];

function evenement(w, k, o) {
  w.ev.push({ n: ++w.evn, k, ...o });
  if (w.ev.length > 50) w.ev.splice(0, w.ev.length - 50);
}

function journalNourriture(w, op) {
  w.fjr.push(op);
  w.fjv++;
  if (w.fjr.length > REGLAGES.journal) {
    const garder = Math.floor(REGLAGES.journal / 2);
    const enlever = w.fjr.length - garder;
    w.fjr.splice(0, enlever);
    w.fjb += enlever;
  }
}

function ajouterNourriture(w, x, y, k, v, r, c = null, exp = 0) {
  if (w.f.length >= REGLAGES.nourritureMax) {
    // Remplace la plus vieille miette/festin si plein, ou ignore si ambiante.
    const idx = w.f.findIndex((o) => o.k >= 7);
    if (idx < 0) return null;
    const old = w.f[idx];
    w.f.splice(idx, 1);
    journalNourriture(w, [0, old.id]);
  }
  const item = { id: ++w.fid, x: wrapX(x, w.W), y: wrapY(y, w.H), k, v, r };
  if (c) item.c = c;
  if (exp > 0) item.exp = exp;
  w.f.push(item);
  journalNourriture(w, [1, item.id, Math.round(item.x * 10), Math.round(item.y * 10), item.k, Math.round(item.r * 100), item.c || '']);
  return item;
}

function retirerNourriture(w, idx) {
  const item = w.f[idx];
  const last = w.f.length - 1;
  if (idx !== last) w.f[idx] = w.f[last];
  w.f.pop();
  journalNourriture(w, [0, item.id]);
  return item;
}

function remplirCondiments(w) {
  let amb = 0;
  for (let i = 0; i < w.f.length; i++) if (w.f[i].k < 7) amb++;
  while (amb < REGLAGES.nourriture) {
    const spec = CONDIMENTS[Math.floor(hasard(w) * CONDIMENTS.length)];
    ajouterNourriture(w, hasard(w) * w.W, hasard(w) * w.H, spec.k, spec.v, spec.r);
    amb++;
  }
}

function remplirProies(w) {
  while (w.proies.length < REGLAGES.proies) {
    w.proies.push({
      id: ++w.fid,
      x: hasard(w) * w.W,
      y: hasard(w) * w.H,
      ang: hasard(w) * Math.PI * 2,
      v: 14,
      r: 0.66,
      fuit: false,
    });
  }
}

function couleurLibre(c, prises) {
  if (c && PALETTE.includes(c) && !prises.has(c)) return c;
  const libres = PALETTE.filter((p) => !prises.has(p));
  if (libres.length) return libres[0];
  return PALETTE[prises.size % PALETTE.length];
}

function creerCorps(w, x, y, ang, cm) {
  const len = longueurDe(cm);
  const n = Math.max(4, Math.round(len / REGLAGES.pasSeg) + 1);
  const pts = [];
  const dx = -Math.cos(ang) * REGLAGES.pasSeg, dy = -Math.sin(ang) * REGLAGES.pasSeg;
  for (let i = 0; i < n; i++) pts.push([wrapX(x + dx * i, w.W), wrapY(y + dy * i, w.H)]);
  return pts;
}

/**
 * Réapparition des JOUEURS (plan jeux .io, lot 2.3) : on tire plusieurs endroits, on garde le meilleur. Les robots gardent
 * `placeAleatoire` (leur réglage de difficulté, lot 2.1, a été mesuré avec ce placement). Chiffres à retoucher en jouant.
 */
export const PLACE = {
  essais: 36,          // endroits tirés au hasard sur la nappe
  marge: 8,            // unités minimales entre l'endroit choisi et le bord du corps d'une autre saucisse
  rayonNourriture: 12, // la nourriture ambiante à portée qui compte (unités)
  poidsRichesse: 1,    // points par tranche de 10 de valeur de nourriture à portée
  poidsRisque: 6,      // points perdus quand une grosse tête est tout près
  porteeTete: 22,      // portée du risque d'une petite tête (unités) ; une saucisse géante porte jusqu'à `porteeTeteMax`
  porteeTeteMax: 46,
  menaceCap: 0.15,     // risque (d'une seule saucisse) à partir duquel le cap de départ s'éloigne d'elle
};

/** Ancien placement, tel quel : le premier endroit au hasard assez loin des corps (robots). Renvoie { x, y, ang }. */
function placeAleatoire(w, e) {
  let bx = hasard(w) * w.W, by = hasard(w) * w.H, best = -1;
  for (let t = 0; t < 40; t++) {
    const x = hasard(w) * w.W, y = hasard(w) * w.H;
    let dmin = 999999;
    for (const o of w.e) {
      if (o === e || !o.vivant) continue;
      // Vérifie la tête et quelques points du corps pour éviter de réapparaître sur quelqu'un.
      const pas = Math.max(1, Math.floor(o.pts.length / 8));
      for (let i = 0; i < o.pts.length; i += pas) {
        const d = dist2(x, y, o.pts[i][0], o.pts[i][1], w.W, w.H);
        if (d < dmin) dmin = d;
      }
    }
    if (dmin > best) { best = dmin; bx = x; by = y; }
    if (dmin > 400) break;
  }
  return { x: bx, y: by, ang: hasard(w) * Math.PI * 2 };
}

/**
 * Placement d'un joueur : loin de TOUS les points des corps (jamais dessus), loin de la tête des grosses saucisses (la plus
 * grosse et celles qui boostent comptent plus), près de condiments ; cap de départ à l'opposé de la tête la plus
 * menaçante, sinon vers la nourriture. Renvoie { x, y, ang }.
 */
function placeChoisie(w, e) {
  const P = PLACE;
  let maxT = 0;
  for (const o of w.e) if (o !== e && o.vivant && o.pts.length && o.taille > maxT) maxT = o.taille;
  const autres = [];
  for (const o of w.e) {
    if (o === e || !o.vivant || !o.pts.length) continue;
    const gros = Math.min(1, Math.max(0, (o.taille - REGLAGES.depart) / 400));
    autres.push({
      o, r: rayonDe(o.taille),
      poids: Math.min(4, o.taille / 60) + (o.taille >= maxT ? 1.5 : 0) + (o.boost ? 0.8 : 0),
      port: P.porteeTete + (P.porteeTeteMax - P.porteeTete) * gros,
    });
  }
  const R2 = P.rayonNourriture * P.rayonNourriture;
  let bon = null, loin = null;
  for (let t = 0; t < P.essais; t++) {
    const x = hasard(w) * w.W, y = hasard(w) * w.H;
    // Jamais sur un corps : écart au bord du corps le plus proche (tous les points, pas seulement quelques-uns).
    let ecart = Infinity;
    for (const a of autres) {
      for (let i = 0; i < a.o.pts.length; i++) {
        const d = Math.sqrt(dist2(x, y, a.o.pts[i][0], a.o.pts[i][1], w.W, w.H)) - a.r;
        if (d < ecart) ecart = d;
      }
    }
    if (!loin || ecart > loin.ecart) loin = { x, y, ecart, menace: null, nx: 0, ny: 0, nv: 0 };
    if (ecart < P.marge) continue;
    // Risque : têtes proches, pesées par la taille ; richesse : condiments ambiants à portée.
    let risque = 0, pire = 0, menace = null;
    for (const a of autres) {
      const d = Math.sqrt(dist2(x, y, a.o.pts[0][0], a.o.pts[0][1], w.W, w.H));
      if (d >= a.port) continue;
      const c = a.poids * (1 - d / a.port) ** 2;
      risque += c;
      if (c > pire) { pire = c; menace = a.o; }
    }
    let nv = 0, nx = 0, ny = 0;
    for (let i = 0; i < w.f.length; i++) {
      const f = w.f[i];
      if (f.k >= 7) continue;
      const dx = diffX(x, f.x, w.W), dy = diffY(y, f.y, w.H);
      if (dx * dx + dy * dy > R2) continue;
      nv += f.v; nx += dx * f.v; ny += dy * f.v;
    }
    const score = P.poidsRichesse * nv / 10 - P.poidsRisque * risque;
    if (!bon || score > bon.score) bon = { x, y, ecart, score, menace: pire >= P.menaceCap ? menace : null, nx, ny, nv };
  }
  const c = bon || loin;
  let ang;
  if (c.menace) ang = Math.atan2(diffY(c.menace.pts[0][1], c.y, w.H), diffX(c.menace.pts[0][0], c.x, w.W)); // à l'opposé de sa tête
  else if (c.nv > 0 && Math.hypot(c.nx, c.ny) > 0.01) ang = Math.atan2(c.ny, c.nx);                         // vers la nourriture
  else ang = hasard(w) * Math.PI * 2;
  return { x: c.x, y: c.y, ang };
}

function apparaitre(w, e, depart = false, tailleInit = REGLAGES.depart) {
  const { x: bx, y: by, ang } = e.bot ? placeAleatoire(w, e) : placeChoisie(w, e);
  e.taille = tailleInit;
  if (tailleInit > e.record) e.record = tailleInit;
  e.ang = ang;
  e.cibleAng = ang;
  e.boost = false;
  e.mietteAcc = 0;
  e.vivant = true;
  e.mort = 0;
  e.bilan = null;
  e.vieT0 = w.t; e.vieMax = tailleInit; e.vieK0 = e.kills || 0; // chiffres de cette vie (écran de mort)
  e.inv = depart ? 1.5 : REGLAGES.invuln;
  e.pts = creerCorps(w, bx, by, ang, e.taille);
  if (e.ia) { e.ia.revoir = 0; e.ia.errAng = ang; e.ia.boost = false; }
  if (!depart) evenement(w, 'retour', { e: e.k });
}

/**
 * Nouveau monde Slither.io.
 * persos : [{ pid, nom, couleur }] ; bots : nombre de bots (15 par défaut).
 * opts : { but (cm, 0 = sans limite), temps (min, 0 = aucune), niveau (des bots : « normal », « difficile », « expert »), hasard (tests) }.
 */
export function creerMonde(persos, bots = BOTS_DEFAUT, opts = {}) {
  const nBots = Math.max(0, Math.min(BOTS_MAX, Math.floor(Number(bots) || 0)));
  const liste = persos.slice(0, MAX_SAUCISSES).map((p) => ({ pid: p.pid, nom: p.nom, couleur: p.couleur || 'rouge', bot: false }));
  const prises = new Set(liste.map((p) => p.couleur));
  for (let b = 0; b < nBots && liste.length < MAX_SAUCISSES; b++) {
    const c = couleurLibre(null, prises);
    prises.add(c);
    liste.push({ pid: null, nom: NOMS_BOTS[b % NOMS_BOTS.length], couleur: c, bot: true });
  }
  const w = {
    W: REGLAGES.W, H: REGLAGES.H,
    t: 0, acc: 0, goAt: null,
    but: BUTS.includes(opts.but) ? opts.but : 0,
    temps: TEMPS.includes(opts.temps) ? opts.temps : 0,
    niveau: NIVEAUX.includes(opts.niveau) ? opts.niveau : NIVEAU_DEFAUT,
    e: [], f: [], proies: [], fid: 0, fjv: 0, fjb: 0, fjr: [],
    ev: [], evn: 0,
    seed: Math.floor((opts.hasard || Math.random)() * 1e9) || 1,
  };
  liste.forEach((p, k) => {
    w.e.push({
      k, pid: p.pid, bot: p.bot, nom: p.nom, couleur: p.couleur,
      taille: REGLAGES.depart, record: REGLAGES.depart, kills: 0, morts: 0,
      ang: 0, cibleAng: 0, boost: false, mietteAcc: 0,
      vivant: false, mort: 0, inv: 0, absent: false,
      pts: [],
      ia: p.bot ? { revoir: 0, errAng: 0, boost: false, niv: w.niveau } : null,
    });
  });
  // Tailles variées pour les bots au départ (toujours bien sous l'objectif si un objectif est fixé).
  const maxBot = w.but > 0 ? Math.max(REGLAGES.depart, Math.min(200, Math.floor(w.but * 0.55))) : 210;
  let botIdx = 0;
  for (const e of w.e) {
    let tInit = REGLAGES.depart;
    if (e.bot) {
      const r = hasard(w);
      if (botIdx % 4 === 3 && maxBot > 90) tInit = Math.round(90 + r * (maxBot - 90));
      else if (botIdx % 2 === 1 && maxBot > 50) tInit = Math.round(45 + r * Math.min(65, maxBot - 45));
      botIdx++;
    }
    apparaitre(w, e, true, tInit);
  }
  remplirCondiments(w);
  remplirProies(w);
  return w;
}

/** Ajoute un joueur en pleine partie (nouveau venu). */
export function ajouterPerso(w, p) {
  if (w.e.length >= MAX_SAUCISSES) return null;
  const k = w.e.length;
  const e = {
    k, pid: p.pid, bot: false, nom: p.nom, couleur: p.couleur || 'rouge',
    taille: REGLAGES.depart, record: REGLAGES.depart, kills: 0, morts: 0,
    ang: 0, cibleAng: 0, boost: false, mietteAcc: 0,
    vivant: false, mort: 0, inv: 0, absent: false,
    pts: [], ia: null,
  };
  w.e.push(e);
  apparaitre(w, e, false);
  return e;
}

/** Une saucisse est éliminée : elle explose en gros festin mangeable le long de son corps. */
function eliminer(w, e, par, comment) {
  if (!e.vivant) return;
  e.vivant = false;
  e.boost = false;
  e.mort = w.t + REGLAGES.retour;
  e.morts++;
  // Bilan de la vie qui s'arrête, pour l'écran de mort (données seulement : sauvegardable).
  e.bilan = { par: par >= 0 && w.e[par] && par !== e.k ? par : -1, comment: comment || '', max: Math.round(Math.max(e.vieMax || 0, e.taille)),
    duree: Math.round((w.t - (e.vieT0 || 0)) * 10) / 10, kills: e.kills - (e.vieK0 || 0) };
  e.vieLongue = Math.max(e.vieLongue || 0, w.t - (e.vieT0 || 0)); // plus longue vie (titres de fin)
  if (par >= 0 && w.e[par] && par !== e.k) w.e[par].kills++;
  // Explosion en bouchées colorées le long du corps (avec durée de vie, plafonné pour la fluidité).
  const totalValeur = Math.max(18, e.taille * 0.72);
  const nb = Math.min(55, Math.max(8, Math.round(e.pts.length * 0.65)));
  const valPar = totalValeur / nb;
  const rayon = Math.min(0.95, 0.56 + Math.sqrt(valPar) * 0.1);
  const exp = w.t + REGLAGES.vieFestin;
  for (let i = 0; i < nb; i++) {
    const idx = Math.min(e.pts.length - 1, Math.floor((i / nb) * e.pts.length));
    const pt = e.pts[idx];
    const jx = (hasard(w) - 0.5) * 1.4, jy = (hasard(w) - 0.5) * 1.4;
    ajouterNourriture(w, pt[0] + jx, pt[1] + jy, 7, valPar, rayon, e.couleur, exp);
  }
  const hx = e.pts[0][0], hy = e.pts[0][1];
  e.pts = [];
  evenement(w, 'mort', { e: e.k, par, comment, x: Math.round(hx * 10) / 10, y: Math.round(hy * 10) / 10, c: e.couleur });
}

// ---------------- IA des bots (15+ bots : évitement, coupure de route, encerclement, proies) ----------------
function piloteBot(w, e, dt) {
  const ia = e.ia, P = paramsBot(w, e);
  const hx = e.pts[0][0], hy = e.pts[0][1];
  const r = rayonDe(e.taille);
  const vue2 = P.vue * P.vue;
  ia.revoir -= dt;

  // 1. Évitement prioritaire des autres corps + détection d'opportunités (couper la route / encercler).
  let dangerX = 0, dangerY = 0, dangerMax = 0;
  let proieX = 0, proieY = 0, proieD = Infinity, proieBoost = false;
  const seuil = (9.5 + r * 3.2) * P.fuite;
  const seuil2 = seuil * seuil;
  for (const o of w.e) {
    if (o === e || !o.vivant || !o.pts.length) continue;
    const hdx = diffX(hx, o.pts[0][0], w.W), hdy = diffY(hy, o.pts[0][1], w.H);
    const hd2 = hdx * hdx + hdy * hdy;

    // Opportunité offensive si rival non invulnérable proche :
    if (o.inv <= 0 && hd2 < 260 * vue2) {
      if (e.taille > o.taille * P.ratioAttaque && !o.boost && hd2 < proieD) {
        // Charge frontale ou interception devant son nez pour le couper (niveaux élevés : là où sera sa tête à notre arrivée).
        proieD = hd2;
        const avance = P.devance > 0 ? Math.max(3, Math.min(12, Math.sqrt(hd2) * P.devance)) : 4.5;
        proieX = hdx + Math.cos(o.ang) * avance;
        proieY = hdy + Math.sin(o.ang) * avance;
        proieBoost = hd2 < 140;
      } else if (e.taille >= P.coilMin && o.taille < e.taille * P.coilRatio && hd2 > 20 && hd2 < proieD) {
        // Encerclement (coiling) autour d'une petite saucisse : tangente autour d'elle.
        const ang = Math.atan2(hdy, hdx) + 0.65;
        proieD = hd2;
        proieX = Math.cos(ang) * 8;
        proieY = Math.sin(ang) * 8;
        proieBoost = false;
      }
    }
    if (hd2 < seuil2 && (o.taille >= e.taille * 0.92 || o.boost)) {
      const d = Math.sqrt(hd2) || 0.1;
      const p = (seuil - d) / seuil;
      dangerX -= (hdx / d) * p * 1.6;
      dangerY -= (hdy / d) * p * 1.6;
      if (p > dangerMax) dangerMax = p;
    }
    // Niveaux élevés : une grosse tête qui fonce droit sur nous est fuie avant d'être dans le rayon de sécurité.
    if (P.fuiteDir && hd2 < seuil2 * 2.2 && hd2 >= seuil2 && o.inv <= 0 && (o.taille >= e.taille * 0.92 || o.boost)) {
      const d = Math.sqrt(hd2);
      const vers = -(Math.cos(o.ang) * hdx + Math.sin(o.ang) * hdy) / d;   // 1 = elle va droit sur nous
      if (vers > 0.6) {
        const p = ((seuil * 1.48 - d) / (seuil * 1.48)) * vers * 0.9;
        if (p > 0) {
          dangerX -= (hdx / d) * p * 1.6;
          dangerY -= (hdy / d) * p * 1.6;
          if (p > dangerMax) dangerMax = p;
        }
      }
    }
    // Corps adverse (échantillonné pour rester rapide avec 15-20 bots).
    const pas = o.pts.length > 24 ? 3 : 2;
    for (let i = 1; i < o.pts.length; i += pas) {
      const dx = diffX(hx, o.pts[i][0], w.W), dy = diffY(hy, o.pts[i][1], w.H);
      const d2 = dx * dx + dy * dy;
      if (d2 < seuil2) {
        const d = Math.sqrt(d2) || 0.1;
        const devant = (dx * Math.cos(e.ang) + dy * Math.sin(e.ang)) / d;
        const p = ((seuil - d) / seuil) * (devant > -0.2 ? 1.55 : 0.45);
        dangerX -= (dx / d) * p;
        dangerY -= (dy / d) * p;
        if (p > dangerMax) dangerMax = p;
      }
    }
  }

  if (dangerMax > 0.28) {
    ia.errAng = Math.atan2(dangerY, dangerX);
    ia.boost = dangerMax > P.boostFuite && e.taille > REGLAGES.boostMin + P.boostMarge;
    return { ang: ia.errAng, boost: ia.boost };
  }

  // 2. Recherche de festin, proies fuyantes, condiments ou manœuvre offensive.
  if (ia.revoir <= 0) {
    ia.revoir = P.revoirMin + hasard(w) * P.revoirPlage;
    // Petite distraction (niveaux élevés) : il file tout droit jusqu'à la prochaine revue.
    if (P.distrait > 0 && hasard(w) < P.distrait) {
      ia.errAng = e.ang;
      ia.boost = false;
      return { ang: ia.errAng, boost: false };
    }
    let bestScore = -1, bx = 0, by = 0, veutBoost = false;

    // Proies mobiles (très appétissantes si proches).
    for (const pr of w.proies) {
      const dx = diffX(hx, pr.x, w.W), dy = diffY(hy, pr.y, w.H);
      const d2 = dx * dx + dy * dy;
      if (d2 > 600 * vue2) continue;
      const sc = (pr.v * 3.0) / (Math.sqrt(d2) + 2);
      if (sc > bestScore) { bestScore = sc; bx = dx; by = dy; veutBoost = d2 < 220 && e.taille > REGLAGES.boostMin + 25; }
    }

    // Échantillonne des aliments (condiments, festins, miettes).
    const len = w.f.length;
    const step = len > P.aliments ? Math.floor(len / P.aliments) : 1;
    const start = Math.floor(hasard(w) * step);
    for (let i = start; i < len; i += step) {
      const f = w.f[i];
      const dx = diffX(hx, f.x, w.W), dy = diffY(hy, f.y, w.H);
      const d2 = dx * dx + dy * dy;
      if (d2 > 1400 * vue2) continue;
      const sc = (f.k === 7 ? f.v * P.festin : f.v) / (Math.sqrt(d2) + 2.5);
      if (sc > bestScore) {
        bestScore = sc; bx = dx; by = dy;
        veutBoost = f.k === 7 && e.taille > REGLAGES.boostMin + 20 && sc > 0.45;
      }
    }

    if (proieD < 200 * vue2 && hasard(w) < P.attaque) {
      ia.errAng = Math.atan2(proieY, proieX);
      ia.boost = proieBoost && e.taille > REGLAGES.boostMin + 25;
    } else if (bestScore > 0) {
      ia.errAng = Math.atan2(by, bx);
      ia.boost = veutBoost;
    } else {
      ia.errAng = e.ang + (hasard(w) - 0.5) * 1.4;
      ia.boost = false;
    }
    // Imprécision voulue (niveaux élevés) : le cap n'est jamais parfait.
    if (P.bruit > 0) ia.errAng += (hasard(w) - 0.5) * 2 * P.bruit;
  }
  return { ang: ia.errAng, boost: ia.boost };
}

// ---------------- Un pas de simulation ----------------
/**
 * Avance le monde d'un pas fixe `dt`.
 * cmd(e) → { x, y, boost } (direction joystick/souris -1..1 et booléen boost) ; go = partie en cours.
 */
export function pas(w, dt, cmd, go = true) {
  w.t += dt;
  if (!go) return;

  // 1. Réapparitions & déplacements des saucisses.
  for (const e of w.e) {
    if (!e.vivant) {
      if (!e.absent && w.t >= e.mort) apparaitre(w, e, false);
      continue;
    }
    if (e.inv > 0) e.inv = Math.max(0, e.inv - dt);
    if (e.taille > e.vieMax) e.vieMax = e.taille;

    // Commande (joueur ou bot).
    let cible = e.ang, veutBoost = false;
    if (e.bot) {
      const b = piloteBot(w, e, dt);
      cible = b.ang;
      veutBoost = b.boost;
    } else if (!e.absent) {
      const c = cmd(e);
      if (c) {
        if (Math.hypot(c.x, c.y) > 0.12) cible = Math.atan2(c.y, c.x);
        veutBoost = !!c.boost;
      }
    }
    e.cibleAng = cible;

    // Rayon de braquage des grosses saucisses nettement plus large (vitesse linéaire identique, rotation réduite avec le rayon ;
    // booster ne fait pas tourner plus vite -> rayon de virage encore plus large en boost ; au-delà de GEANT.debut cm, encore plus large).
    const r = rayonDe(e.taille);
    const rotMax = (5.4 / (1 + (r - 0.62) * 1.45)) * braquageGeant(e.taille) * dt;
    const da = diffAngle(e.ang, cible);
    e.ang += Math.max(-rotMax, Math.min(rotMax, da));

    // Boost : accélère mais brûle de la taille proportionnellement à la longueur et sème des miettes de cette taille.
    e.boost = veutBoost && e.taille > REGLAGES.boostMin;
    if (e.boost) e.tBoost = (e.tBoost || 0) + dt; // temps passé à booster (titres de fin)
    let vit = REGLAGES.vitesse;
    if (e.boost) {
      vit = vitesseBoostDe(e.taille);
      const cout = REGLAGES.boostCout * (1 + Math.max(0, e.taille - REGLAGES.depart) / 220);
      const perdu = Math.min(e.taille - REGLAGES.depart, cout * dt);
      e.taille -= perdu;
      e.mietteAcc = (e.mietteAcc || 0) + perdu;
      const seuilMiette = Math.min(9.5, 2.4 + Math.max(0, e.taille - REGLAGES.depart) * 0.012);
      if (e.mietteAcc >= seuilMiette && e.pts.length) {
        e.mietteAcc -= seuilMiette;
        const tail = e.pts[e.pts.length - 1];
        const mVal = seuilMiette * 0.78;
        const mRad = Math.min(0.66, 0.35 + Math.sqrt(mVal) * 0.07);
        ajouterNourriture(w, tail[0], tail[1], 8, mVal, mRad, e.couleur, w.t + REGLAGES.vieMiette);
      }
    } else {
      e.mietteAcc = 0;
    }

    // Avance la tête sur la nappe toroïdale.
    const avance = vit * dt;
    const head = e.pts[0];
    const nx = wrapX(head[0] + Math.cos(e.ang) * avance, w.W);
    const ny = wrapY(head[1] + Math.sin(e.ang) * avance, w.H);
    head[0] = nx;
    head[1] = ny;

    // Ajoute un point quand la tête s'est éloignée d'au moins pasIns du point 1 (après tirage cst, le corps se stabilise autour de ~0,25 u).
    const pasIns = REGLAGES.pasSeg / (1 - REGLAGES.cst * 0.62);
    while (e.pts.length >= 2) {
      const dx = diffX(e.pts[1][0], nx, w.W), dy = diffY(e.pts[1][1], ny, w.H);
      const d2 = dx * dx + dy * dy;
      if (d2 < pasIns * pasIns) break;
      const frac = pasIns / Math.sqrt(d2);
      const px = wrapX(e.pts[1][0] + dx * frac, w.W);
      const py = wrapY(e.pts[1][1] + dy * frac, w.H);
      e.pts.splice(1, 0, [px, py]);
    }

    // Tirage souple du corps (cst, comme Slither.io) : chaque point se rapproche de celui devant lui,
    // si bien que le corps coupe les virages par l'intérieur et que la tête parcourt plus de distance que la queue.
    const nPts = e.pts.length;
    if (REGLAGES.cst > 0 && nPts > 4 && avance > 0) {
      const base = 1 - Math.pow(1 - REGLAGES.cst, avance / pasIns);
      const W = w.W, H = w.H, hW = W * 0.5, hH = H * 0.5;
      let prev = e.pts[2];
      const last = nPts - 1;
      for (let m = 3, n = 1; m < nPts; m++, n++) {
        const mv = n <= 4 ? (base * n) / 4 : base;
        const p = e.pts[m];
        let dx = prev[0] - p[0]; if (dx > hW) dx -= W; else if (dx < -hW) dx += W;
        let dy = prev[1] - p[1]; if (dy > hH) dy -= H; else if (dy < -hH) dy += H;
        let nx2 = p[0] + dx * mv; if (nx2 >= W) nx2 -= W; else if (nx2 < 0) nx2 += W;
        let ny2 = p[1] + dy * mv; if (ny2 >= H) ny2 -= H; else if (ny2 < 0) ny2 += H;
        if (m < last) {
          p[0] = nx2; p[1] = ny2;
          prev = p;
        } else {
          // Ne modifie pas la référence du dernier point sur place (des tests/vues peuvent la lire entre deux pas).
          prev = e.pts[m] = [nx2, ny2];
        }
      }
    }

    // Coupe la queue à la longueur exacte (interpolation continue sur le dernier segment : la queue glisse sans jamais saccader).
    const cibleLen = longueurDe(e.taille);
    let accLen = 0, coupe = false;
    const W2 = w.W, H2 = w.H, hW2 = W2 * 0.5, hH2 = H2 * 0.5;
    for (let i = 0; i < e.pts.length - 1; i++) {
      const a = e.pts[i], b = e.pts[i + 1];
      let dx = b[0] - a[0]; if (dx > hW2) dx -= W2; else if (dx < -hW2) dx += W2;
      let dy = b[1] - a[1]; if (dy > hH2) dy -= H2; else if (dy < -hH2) dy += H2;
      const seg = Math.sqrt(dx * dx + dy * dy);
      if (accLen + seg >= cibleLen) {
        const t = seg > 1e-6 ? (cibleLen - accLen) / seg : 0;
        e.pts[i + 1] = [wrapX(a[0] + dx * t, W2), wrapY(a[1] + dy * t, H2)];
        e.pts.length = i + 2;
        coupe = true;
        break;
      }
      accLen += seg;
    }
    if (!coupe && e.pts.length >= 2) {
      const fin = e.pts[e.pts.length - 1], av = e.pts[e.pts.length - 2];
      const dx = diffX(av[0], fin[0], w.W), dy = diffY(av[1], fin[1], w.H);
      const d = Math.hypot(dx, dy) || 1;
      const manque = cibleLen - accLen;
      if (manque > 1e-4) e.pts.push([wrapX(fin[0] + (dx / d) * manque, w.W), wrapY(fin[1] + (dy / d) * manque, w.H)]);
    }
  }

  // Pré-calcul des rayons et têtes des saucisses vivantes (évite de recalculer rayonDe des milliers de fois).
  const viv = [];
  for (let i = 0; i < w.e.length; i++) {
    const e = w.e[i];
    if (e.vivant && e.pts.length) viv.push({ e, r: rayonDe(e.taille), hx: e.pts[0][0], hy: e.pts[0][1] });
  }

  // 2. Proies dorées mobiles qui fuient les saucisses + capture.
  for (let pi = w.proies.length - 1; pi >= 0; pi--) {
    const pr = w.proies[pi];
    let fx = 0, fy = 0, fuit = false, mangePar = null;
    for (let vi = 0; vi < viv.length; vi++) {
      const { e, r, hx, hy } = viv[vi];
      const dx = diffX(hx, pr.x, w.W), dy = diffY(hy, pr.y, w.H);
      const d2 = dx * dx + dy * dy;
      const eatR = r + pr.r + 0.35;
      if (d2 <= eatR * eatR) { mangePar = e; break; }
      if (d2 < 180) { // fuite dans un rayon de ~13,4 u
        const d = Math.sqrt(d2) || 0.1;
        const p = (13.4 - d) / 13.4;
        fx += (dx / d) * p;
        fy += (dy / d) * p;
        fuit = true;
      }
    }
    if (mangePar) {
      const avant = mangePar.taille;
      mangePar.taille += pr.v;
      mangePar.mange = (mangePar.mange || 0) + pr.v; // total mangé (titres de fin)
      if (mangePar.taille > mangePar.record) mangePar.record = mangePar.taille;
      if (Math.floor(mangePar.taille / 30) > Math.floor(avant / 30)) evenement(w, 'festin', { e: mangePar.k, taille: Math.round(mangePar.taille) });
      w.proies.splice(pi, 1);
      continue;
    }
    pr.fuit = fuit;
    if (fuit) {
      const cibleA = Math.atan2(fy, fx);
      const da = diffAngle(pr.ang, cibleA);
      pr.ang += Math.max(-7 * dt, Math.min(7 * dt, da));
    } else {
      pr.ang += (hasard(w) - 0.5) * 2.4 * dt;
    }
    const vitP = fuit ? 13.8 : 5.8;
    pr.x = wrapX(pr.x + Math.cos(pr.ang) * vitP * dt, w.W);
    pr.y = wrapY(pr.y + Math.sin(pr.ang) * vitP * dt, w.H);
  }
  remplirProies(w);

  // 3. Manger la nourriture fixe + expiration des restes et miettes.
  const W3 = w.W, H3 = w.H, hW3 = W3 * 0.5, hH3 = H3 * 0.5;
  for (let fi = w.f.length - 1; fi >= 0; fi--) {
    const f = w.f[fi];
    if (f.exp && w.t >= f.exp) {
      retirerNourriture(w, fi);
      continue;
    }
    let mangePar = null;
    const fx0 = f.x, fy0 = f.y, fr = f.r;
    for (let vi = 0; vi < viv.length; vi++) {
      const { e, r, hx, hy } = viv[vi];
      const eatR = r + fr + 0.35;
      const pullR = r * 2.5 + fr;
      let dx = hx - fx0; if (dx > hW3) dx -= W3; else if (dx < -hW3) dx += W3;
      let dy = hy - fy0; if (dy > hH3) dy -= H3; else if (dy < -hH3) dy += H3;
      const d2 = dx * dx + dy * dy;
      if (d2 <= eatR * eatR) { mangePar = e; break; }
      if (d2 <= pullR * pullR) {
        const d = Math.sqrt(d2) || 0.1;
        const pull = Math.min(d, 14 * dt);
        f.x = wrapX(fx0 + (dx / d) * pull, W3);
        f.y = wrapY(fy0 + (dy / d) * pull, H3);
      }
    }
    if (mangePar) {
      const it = retirerNourriture(w, fi);
      const avant = mangePar.taille;
      mangePar.taille += it.v;
      mangePar.mange = (mangePar.mange || 0) + it.v; // total mangé (titres de fin)
      if (mangePar.taille > mangePar.record) mangePar.record = mangePar.taille;
      if (it.k === 7 && Math.floor(mangePar.taille / 40) > Math.floor(avant / 40)) {
        evenement(w, 'festin', { e: mangePar.k, taille: Math.round(mangePar.taille) });
      }
    }
  }
  remplirCondiments(w);

  // 4. Collisions entre saucisses (calculées simultanément avant d'appliquer les morts).
  const morts = []; // { e, par, comment }
  const dejaMort = new Set();
  const battusPar = new Set(); // "gagnant:perdant" en tête-à-tête (évite de mourir sur le cou du perdant)
  for (let i = 0; i < w.e.length; i++) {
    const a = w.e[i];
    if (!a.vivant || a.inv > 0 || !a.pts.length) continue;
    const ahx = a.pts[0][0], ahy = a.pts[0][1], ra = rayonDe(a.taille);

    // a) Tête-à-tête : celui qui booste face à celui qui ne booste pas gagne (même s'il est plus petit !) ;
    // sinon la grosse saucisse élimine la petite (taille quasi égale = les deux meurent).
    for (let j = i + 1; j < w.e.length; j++) {
      const b = w.e[j];
      if (!b.vivant || b.inv > 0 || !b.pts.length) continue;
      const rb = rayonDe(b.taille);
      const lim = (ra + rb) * 0.84;
      if (dist2(ahx, ahy, b.pts[0][0], b.pts[0][1], w.W, w.H) <= lim * lim) {
        if (a.boost && !b.boost) {
          battusPar.add(`${a.k}:${b.k}`);
          if (!dejaMort.has(b.k)) { dejaMort.add(b.k); morts.push({ e: b, par: a.k, comment: 'boost' }); }
        } else if (b.boost && !a.boost) {
          battusPar.add(`${b.k}:${a.k}`);
          if (!dejaMort.has(a.k)) { dejaMort.add(a.k); morts.push({ e: a, par: b.k, comment: 'boost' }); }
        } else if (a.taille > b.taille * (1 + REGLAGES.teteEgalite)) {
          battusPar.add(`${a.k}:${b.k}`);
          if (!dejaMort.has(b.k)) { dejaMort.add(b.k); morts.push({ e: b, par: a.k, comment: 'tete' }); }
        } else if (b.taille > a.taille * (1 + REGLAGES.teteEgalite)) {
          battusPar.add(`${b.k}:${a.k}`);
          if (!dejaMort.has(a.k)) { dejaMort.add(a.k); morts.push({ e: a, par: b.k, comment: 'tete' }); }
        } else {
          if (!dejaMort.has(a.k)) { dejaMort.add(a.k); morts.push({ e: a, par: b.k, comment: 'choc' }); }
          if (!dejaMort.has(b.k)) { dejaMort.add(b.k); morts.push({ e: b, par: a.k, comment: 'choc' }); }
        }
      }
    }
  }
  for (let i = 0; i < w.e.length; i++) {
    const a = w.e[i];
    if (!a.vivant || a.inv > 0 || !a.pts.length || dejaMort.has(a.k)) continue;
    const ahx = a.pts[0][0], ahy = a.pts[0][1], ra = rayonDe(a.taille);

    // b) Tête de `a` contre le corps de n'importe quel autre `b`.
    for (let j = 0; j < w.e.length; j++) {
      if (i === j || battusPar.has(`${a.k}:${w.e[j].k}`)) continue;
      const b = w.e[j];
      if (!b.vivant || b.inv > 0 || b.pts.length < 2) continue;
      const rb = rayonDe(b.taille);
      const lim = ra * 0.72 + rb * 0.84;
      const lim2 = lim * lim;
      for (let p = 1; p < b.pts.length; p++) {
        if (dist2(ahx, ahy, b.pts[p][0], b.pts[p][1], w.W, w.H) <= lim2) {
          dejaMort.add(a.k);
          morts.push({ e: a, par: b.k, comment: 'corps' });
          break;
        }
      }
      if (dejaMort.has(a.k)) break;
    }
  }
  for (const m of morts) eliminer(w, m.e, m.par, m.comment);
}

/** Distances d'alerte (unités du monde ; vitesse normale 10,5 unités par seconde, en boost 18,8). */
export const DANGER = { portee: 18, proche: 9 };

/**
 * Menace pour la saucisse k (aussi sur la copie d'un téléphone) :
 * - « tete » : la tête d'une saucisse plus grosse (ou qui booste alors que k ne booste pas : elle gagnerait le
 *   tête-à-tête) qui fonce vers elle ;
 * - « corps » : le corps d'une autre saucisse juste devant sa tête (on va s'y écraser).
 * Une saucisse invincible (qui vient d'apparaître) n'est pas une menace. Renvoie { type, k, x, y, d, niveau }
 * (niveau 2 = très proche) pour la menace la plus proche, ou null.
 */
export function menace(w, k, portee = DANGER.portee) {
  const moi = w.e.find((e) => e.k === k);
  if (!moi || !moi.vivant || !moi.pts || !moi.pts.length) return null;
  const hx = moi.pts[0][0], hy = moi.pts[0][1];
  const cx = Math.cos(moi.ang), cy = Math.sin(moi.ang);
  let best = null;
  const proposer = (type, o, x, y, d, niveau = d <= DANGER.proche ? 2 : 1) => {
    if (!best || d < best.d) best = { type, k: o.k, x, y, d, niveau };
  };
  for (const o of w.e) {
    if (o.k === k || !o.vivant || !o.pts || !o.pts.length) continue;
    // Tête qui fonce vers moi.
    const ox = o.pts[0][0], oy = o.pts[0][1];
    const dx = diffX(hx, ox, w.W), dy = diffY(hy, oy, w.H);     // de moi vers elle
    const d = Math.hypot(dx, dy);
    if (!(o.inv > 0) && d <= portee) {
      const grosse = o.taille > moi.taille * (1 + REGLAGES.teteEgalite), boostFatal = o.boost && !moi.boost && o.taille >= moi.taille * (1 - REGLAGES.teteEgalite);
      const vers = d > 0.01 ? -(Math.cos(o.ang) * dx + Math.sin(o.ang) * dy) / d : 1; // 1 = elle va droit sur moi
      if ((grosse || boostFatal) && (vers > 0.35 || d <= DANGER.proche * 0.6)) proposer('tete', o, ox, oy, d);
    }
    // Corps devant moi : un point du corps dans le cône de ma direction.
    if (moi.inv > 0) continue;
    const pas = Math.max(1, Math.floor(o.pts.length / 48));
    for (let i = 1; i < o.pts.length; i += pas) {
      const bx = diffX(hx, o.pts[i][0], w.W), by = diffY(hy, o.pts[i][1], w.H);
      const db = Math.hypot(bx, by);
      if (db > DANGER.proche * 0.7 || db < 0.01) continue;          // ≈ 0,6 s devant soi : l'écrasement est imminent
      if ((bx * cx + by * cy) / db > 0.55) proposer('corps', o, o.pts[i][0], o.pts[i][1], db, 2);
    }
  }
  return best;
}

/**
 * « Rejouer tout de suite » : le joueur éliminé revient sans attendre la fin des `retour` secondes. Refusé pendant les
 * premières `delaiMin` secondes (un pouce qui tient encore le joystick ne doit pas le déclencher). Renvoie vrai si accepté.
 */
export function rejouerMaintenant(w, e, delaiMin = 0.7) {
  if (!e || e.vivant || e.absent) return false;
  if (w.t - (e.mort - REGLAGES.retour) < delaiMin) return false;
  e.mort = w.t;
  return true;
}

/** Classement actuel : taille actuelle décroissante, puis record, puis kills. */
export function classement(w) {
  return w.e.slice().sort((a, b) => (b.vivant ? b.taille : 0) - (a.vivant ? a.taille : 0) || b.record - a.record || b.kills - a.kills || a.k - b.k);
}

/** Classement final pour le podium : meilleur entre taille actuelle et taille record (en mode sans limite ou chrono). */
export function classementFinal(w) {
  return w.e.slice().sort((a, b) => {
    const sa = w.but > 0 ? (a.vivant ? a.taille : 0) : Math.max(a.vivant ? a.taille : 0, a.record);
    const sb = w.but > 0 ? (b.vivant ? b.taille : 0) : Math.max(b.vivant ? b.taille : 0, b.record);
    return sb - sa || b.record - a.record || b.kills - a.kills || a.k - b.k;
  });
}

/**
 * Résumé de fin avec titres (plan jeux .io, lot 2.4). Seuils PROVISOIRES : un titre n'apparaît que si le chiffre est assez
 * grand pour être parlant (retouchables en jouant). Compteurs de l'entité (nombres, 0 s'ils manquent : ancienne sauvegarde) :
 * `mange` (cm mangés), `kills`, `tBoost` (s à booster), `vieLongue` (s, la vie en cours compte pour qui est vivant).
 */
export const TITRES = { mange: 500, kills: 2, boost: 20, vie: 60 };
export function titresFin(w) {
  const vie = (e) => Math.max(e.vieLongue || 0, e.vivant ? w.t - (e.vieT0 || 0) : 0);
  const defs = [
    { id: 'chasseur', titre: 'Le chasseur', mini: TITRES.kills, val: (c) => c.e.kills || 0, depart: (c) => c.e.record || 0,
      texte: (v) => `${Math.round(v)} éliminations` },
    { id: 'gourmand', titre: 'Le plus gourmand', mini: TITRES.mange, val: (c) => c.e.mange || 0,
      texte: (v) => `${tailleTxt(v)} de nourriture avalée` },
    { id: 'fonceur', titre: 'Le fonceur', mini: TITRES.boost, val: (c) => c.e.tBoost || 0,
      texte: (v) => `${dureeTxt(v)} à booster` },
    { id: 'survivant', titre: 'Le survivant', mini: TITRES.vie, val: (c) => vie(c.e),
      texte: (v) => `${dureeTxt(v)} sans se faire manger` },
  ];
  return attribuerTitres(defs, w.e.map((e) => ({ ref: e.k, e })));
}

// ---------------- Réseau (flux des saucisses + proies mobiles + deltas de nourriture) ----------------
/** Échantillonne le corps d'une saucisse en coordonnées entières × 50 (précision 0,02 u, sans saccade). */
function compresserCorps(pts) {
  if (!pts.length) return [];
  const maxPts = 72;
  const out = [];
  if (pts.length <= maxPts) {
    for (let i = 0; i < pts.length; i++) out.push(Math.round(pts[i][0] * 50), Math.round(pts[i][1] * 50));
    return out;
  }
  const step = (pts.length - 1) / (maxPts - 1);
  for (let i = 0; i < maxPts; i++) {
    const p = pts[Math.min(pts.length - 1, Math.round(i * step))];
    out.push(Math.round(p[0] * 50), Math.round(p[1] * 50));
  }
  return out;
}

/** Paquet de flux (envoyé par canal rapide aux autres téléphones et télés distantes). */
export function paquetMonde(w) {
  return {
    t: Math.round(w.t * 1000) / 1000,
    fv: w.fjv,
    e: w.e.map((e) => [
      e.k,
      e.vivant ? 1 : 0,
      Math.round(e.taille * 10),
      Math.round(e.ang * 100),
      e.boost ? 1 : 0,
      Math.round(e.inv * 10),
      compresserCorps(e.pts),
    ]),
    p: (w.proies || []).map((pr) => [
      pr.id,
      Math.round(pr.x * 50),
      Math.round(pr.y * 50),
      Math.round(pr.ang * 100),
      pr.fuit ? 1 : 0,
    ]),
  };
}

/** Toute la nourriture (envoyée au démarrage ou après un trou réseau). */
export function nourritureEntiere(w) {
  return w.f.map((f) => [f.id, Math.round(f.x * 10), Math.round(f.y * 10), f.k, Math.round(f.r * 100), f.c || '']);
}

/** Changements de nourriture depuis la version `depuis`, ou null si trop vieux (renvoyer tout). */
export function changementsNourriture(w, depuis) {
  if (depuis < w.fjb || depuis > w.fjv) return null;
  return w.fjr.slice(depuis - w.fjb);
}

/**
 * Copie lissée du monde chez un joueur distant (Online sans télé, ou télé branchée sur un salon Online).
 * Reconstruit la nourriture depuis les deltas sûrs et interpole tout le corps (tête + queue) entre deux paquets de flux.
 */
export function mondeDistant() {
  const fMap = new Map();
  let W = REGLAGES.W, H = REGLAGES.H, fv = -1, plein = 0, snaps = 0;
  let dernier = null, preced = null, recuA = 0, recuB = 0;
  const w = { W, H, t: 0, e: [], f: [], proies: [] };

  function syncF() { w.f = [...fMap.values()]; }

  function recevoirNourriture(msg) {
    if (msg.full) {
      W = msg.W || REGLAGES.W; H = msg.H || REGLAGES.H;
      w.W = W; w.H = H;
      fMap.clear();
      for (const [id, x10, y10, k, r100, c] of msg.full) {
        const it = { id, x: x10 / 10, y: y10 / 10, k, r: r100 / 100 };
        if (c) it.c = c;
        fMap.set(id, it);
      }
      fv = msg.b;
      plein++;
      syncF();
      return 'ok';
    }
    if (msg.a !== fv) return 'sync';
    for (const op of msg.d || []) {
      if (op[0] === 0) fMap.delete(op[1]);
      else {
        const it = { id: op[1], x: op[2] / 10, y: op[3] / 10, k: op[4], r: op[5] / 100 };
        if (op[6]) it.c = op[6];
        fMap.set(it.id, it);
      }
    }
    fv = msg.b;
    syncF();
    return 'ok';
  }

  function recevoirFlux(m, now) {
    if (dernier && m.t < dernier.t - 1) { preced = null; dernier = null; } // partie reprise
    if (dernier && m.t <= dernier.t) return;
    preced = dernier; recuA = recuB;
    dernier = m; recuB = now;
    snaps++;
  }

  function decode(arr) {
    const pts = [];
    for (let i = 0; i + 1 < arr.length; i += 2) pts.push([arr[i] / 50, arr[i + 1] / 50]);
    return pts;
  }

  /** Échantillonne un point à la fraction u (0..1) le long d'un tableau de points décodés. */
  function pointAt(pts, u) {
    const n = pts.length;
    if (n === 1) return pts[0];
    const f = u * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const r = f - i;
    const a = pts[i], b = pts[i + 1];
    return [wrapX(a[0] + diffX(a[0], b[0], W) * r, W), wrapY(a[1] + diffY(a[1], b[1], H) * r, H)];
  }

  function monde(now) {
    if (!dernier) return null;
    const dt = Math.max(0.025, Math.min(0.2, recuB - recuA || 0.05));
    const tLerp = preced ? Math.max(0, Math.min(1, (now - recuB) / dt)) : 1;
    const pMap = preced ? new Map(preced.e.map((x) => [x[0], x])) : null;
    w.t = preced ? preced.t + (dernier.t - preced.t) * tLerp : dernier.t;
    w.e = dernier.e.map((d) => {
      const [k, viv, t10, a100, boost, inv10, raw] = d;
      const ptsB = decode(raw);
      const prev = pMap && pMap.get(k);
      let ang = a100 / 100;
      let taille = t10 / 10;
      let pts = ptsB;
      if (viv && prev && prev[1] && ptsB.length >= 2 && prev[6].length >= 4) {
        const ptsA = decode(prev[6]);
        // Évite d'interpoler à travers une réapparition soudaine.
        if (dist2(ptsA[0][0], ptsA[0][1], ptsB[0][0], ptsB[0][1], W, H) < 64) {
          pts = new Array(ptsB.length);
          const denom = Math.max(1, ptsB.length - 1);
          for (let i = 0; i < ptsB.length; i++) {
            const pA = pointAt(ptsA, i / denom);
            const pB = ptsB[i];
            pts[i] = [wrapX(pA[0] + diffX(pA[0], pB[0], W) * tLerp, W), wrapY(pA[1] + diffY(pA[1], pB[1], H) * tLerp, H)];
          }
          ang = prev[3] / 100 + diffAngle(prev[3] / 100, ang) * tLerp;
          taille = prev[2] / 10 + (taille - prev[2] / 10) * tLerp;
        }
      }
      return { k, vivant: !!viv, taille, ang, boost: !!boost, inv: inv10 / 10, pts };
    });
    const pProies = preced && preced.p ? new Map(preced.p.map((x) => [x[0], x])) : null;
    w.proies = (dernier.p || []).map((pr) => {
      const [id, x50, y50, a100, fuit] = pr;
      let x = x50 / 50, y = y50 / 50, ang = a100 / 100;
      const prev = pProies && pProies.get(id);
      if (prev && dist2(prev[1] / 50, prev[2] / 50, x, y, W, H) < 25) {
        const ax = prev[1] / 50, ay = prev[2] / 50;
        x = wrapX(ax + diffX(ax, x, W) * tLerp, W);
        y = wrapY(ay + diffY(ay, y, H) * tLerp, H);
        ang = prev[3] / 100 + diffAngle(prev[3] / 100, ang) * tLerp;
      }
      return { id, x, y, ang, fuit: !!fuit, r: 0.66, v: 14 };
    });
    return w;
  }

  return {
    get pret() { return !!dernier && fv >= 0; },
    get version() { return fv; },
    recevoirNourriture,
    recevoirFlux,
    monde,
    vider() { fMap.clear(); w.f = []; w.e = []; w.proies = []; fv = -1; dernier = null; preced = null; },
    etat() { return { plein, snaps, fv, nbF: fMap.size }; },
  };
}
