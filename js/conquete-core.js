// La conquête : logique sans interface (règles validées : docs/conquete/SPEC.md). Partagée par l'hôte (la télé en TV
// Mode, le téléphone du chef en Online), les téléphones qui dessinent la carte et les tests.
// - Carte : hexagones « pointe en haut », rangées impaires décalées d'une demi-case. Repère du monde : rayon d'un hexagone
//   = 1 ; case (c, r) au milieu (√3·(c + ½·(r impaire)) + √3/2, 1,5·r + 1). Indice d'une case = r·W + c.
// - État du monde (`w`) : seulement des données (sauvegarde de la partie, `pack`) : tableaux `own` (propriétaire : 0 =
//   personne, k + 1 = personnage k) et `tr` (traînée : pareil), personnages `e`, journal des cases changées (`jr`, depuis
//   la version `jb` ; `jv` = version actuelle) : les téléphones reçoivent les cases changées par messages sûrs.
// - Personnage : avance quand on pousse le joystick ; hors de sa zone, il laisse une traînée ; revenu sur une case à lui,
//   la boucle se ferme (traînée + tout ce qui est entouré). Un autre qui marche sur sa traînée le fait perdre ; sa propre
//   traînée est sans danger. Perdu : territoire et traînée effacés, retour 3 s plus tard sur une petite zone neuve.
import { COULEURS_PERSO } from './perso.js';
import { attribuerTitres } from './titres-core.js';

export const R3 = Math.sqrt(3);
export const REGLAGES = {
  pas: 1 / 60,          // pas de temps fixe (s)
  vitesse: 7,           // unités / s à fond (≈ 4 cases par seconde : une case = √3)
  zoneMorte: 0.12,      // joystick : en dessous, il ne bouge pas
  lent: 0.4,            // joystick à peine poussé : part de la vitesse
  rayon: 0.62,          // corps (poussées entre personnages)
  depart: 2,            // zone de départ : hexagone de rayon 2 (19 cases)
  retour: 3,            // s avant de revenir après avoir perdu
  stale: 2.6,           // manette sans nouvelles : relâchée
  bot: 0.9,             // vitesse des bots (part de la vitesse des joueurs)
  journal: 6000,        // entrées gardées dans le journal des cases (au-delà : toute la carte est renvoyée)
  max: 30 * 60,         // durée maximale d'une partie (s), même « sans limite »
};
/** Réglages du jeu proposés au chef. temps : minutes (0 = sans limite). */
export const BUTS = [25, 30, 40, 50, 60, 75];
export const TEMPS = [0, 2, 3, 5, 10];
export const BOTS_MAX = 6;
export const MAX_PERSOS = 20;

/**
 * Niveau des robots (plan jeux .io, lot 2.1). « normal » = l'IA d'avant, à l'identique (parties reprises, tests) ; « difficile »
 * (par défaut) et « expert » vont plus vite, réagissent plus tôt, font de plus grandes boucles choisies pour leur gain, coupent
 * plus souvent les traînées voisines et rentrent à temps quand un adversaire approche. Ils gardent de petites imperfections
 * (trajectoire qui tremble, rare hésitation chez eux) pour rester battables. Un robot lit `e.ia.niv` (sinon `w.niveau`, sinon
 * « normal » : ancienne sauvegarde).
 */
export const NIVEAUX = ['normal', 'difficile', 'expert'];
export const NIVEAU_DEFAUT = 'difficile';
export const NIVEAUX_BOT = {
  normal: {
    vitesse: REGLAGES.bot,  // part de la vitesse des joueurs
    revoir: 0.25,           // s entre deux revues de la situation
    ampleur: 1,             // taille des boucles (×)
    traineMax: 70,          // cases de traînée au-delà desquelles il rentre
    essais: 1,              // plans de boucle comparés (le meilleur gain par distance est gardé)
    chasseProba: 0.3, chasseRayon: 4.5, chasseTraine: 4,   // couper la traînée d'un autre : chance, portée, traînée à lui au plus
    dangerMoi: 6, dangerTraine: 4.5,   // un adversaire à moins de ça de lui / de sa traînée : il rentre
    retour: 0,              // > 0 : il compare aussi avec le chemin du retour (un adversaire qui l'atteindrait avant lui)
    tremble: 0,             // écart de trajectoire aléatoire (± rad)
    hesite: 0,              // chance de rester sur place 0,4 s chez lui à une revue
  },
  difficile: {
    vitesse: 0.95, revoir: 0.15, ampleur: 1.3, traineMax: 85, essais: 3,
    chasseProba: 0.55, chasseRayon: 6.5, chasseTraine: 10, dangerMoi: 7.5, dangerTraine: 6,
    retour: 0, tremble: 0.05, hesite: 0.01,
  },
  expert: {
    vitesse: 1, revoir: 0.1, ampleur: 1.6, traineMax: 100, essais: 6,
    chasseProba: 0.8, chasseRayon: 8.5, chasseTraine: 16, dangerMoi: 9, dangerTraine: 7.5,
    retour: 0.9, tremble: 0.08, hesite: 0.02,
  },
};
const paramsBot = (w, e) => NIVEAUX_BOT[(e.ia && e.ia.niv) || w.niveau] || NIVEAUX_BOT.normal;

/** Couleurs des territoires : celles des personnages, dans l'ordre où on les prend (les plus différentes d'abord). Pas de
 * blanc, beige ni gris clair : on ne les verrait pas sur la carte claire. */
export const PALETTE = ['rouge', 'ciel', 'jaune', 'vert', 'violet', 'orange', 'rose', 'turquoise', 'bleu', 'sapin', 'fuchsia',
  'caramel', 'menthe', 'bordeaux', 'marine', 'kaki', 'lavande', 'peche', 'chocolat', 'anthracite'];
const HEX = Object.fromEntries(COULEURS_PERSO.map((c) => [c.id, c.c]));
export const couleurHex = (id) => HEX[id] || HEX.rouge;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Couleur libre la plus proche de la couleur `c` (id de couleur du personnage) : elle-même si elle est libre. */
function plusProcheLibre(c, prises) {
  if (PALETTE.includes(c) && !prises.has(c)) return c;
  const libres = PALETTE.filter((p) => !prises.has(p));
  if (!libres.length) return PALETTE[prises.size % PALETTE.length];
  const a = rgb(couleurHex(c));
  let best = libres[0], bd = Infinity;
  for (const p of libres) { const b = rgb(HEX[p]); const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
/**
 * Couleur de territoire de chacun (ids de PALETTE, tous différents tant qu'il y en a) : la couleur de son personnage si
 * elle est libre et dans la palette, sinon la plus proche encore libre.
 */
export function couleursTerritoires(couleurs) {
  const prises = new Set(), out = new Array(couleurs.length).fill(null);
  couleurs.forEach((c, i) => { if (PALETTE.includes(c) && !prises.has(c)) { out[i] = c; prises.add(c); } });
  couleurs.forEach((c, i) => { if (!out[i]) { out[i] = plusProcheLibre(c, prises); prises.add(out[i]); } });
  return out;
}

// ---------------- Géométrie des hexagones ----------------
/** Taille de la carte pour n personnages : environ 2 500 + 1 700 cases par personnage, au format de la télé. */
export function tailleCarte(n) {
  const cases = 2500 + 1700 * Math.max(2, n);
  const H = Math.max(40, Math.round(Math.sqrt(cases / 1.54)));
  return { W: Math.round(H * 1.54), H };
}
export const largeurMonde = (W) => R3 * (W + 0.5);
export const hauteurMonde = (H) => 1.5 * H + 0.5;
/** Zone où l'on peut marcher : un rectangle entièrement couvert de cases. Les rangées sont décalées d'une demi-case :
 *  au bord gauche et droit, les cases d'une rangée sur deux dépassent ; on s'arrête au bord droit des autres, sinon
 *  un personnage qui longe le bord se coince contre la case qui dépasse. */
export const ZONE = { gauche: (W) => R3 / 2 + 0.02, droite: (W) => R3 * W - 0.02, haut: 0.6, bas: (H) => 1.5 * H - 0.1 };
export const centreX = (c, r) => R3 * (c + 0.5 * (r & 1)) + R3 / 2;
export const centreY = (r) => 1.5 * r + 1;

/** Case (indice) sous le point (x, y), ou -1 hors de la carte. */
export function caseEn(W, H, x, y) {
  const px = x - R3 / 2, py = y - 1;
  const q = (R3 / 3) * px - py / 3, rr = (2 / 3) * py;
  // arrondi des coordonnées cubiques
  let cx = Math.round(q), cz = Math.round(rr), cy = Math.round(-q - rr);
  const dx = Math.abs(cx - q), dz = Math.abs(cz - rr), dy = Math.abs(cy + q + rr);
  if (dx > dy && dx > dz) cx = -cy - cz; else if (dz >= dy) cz = -cx - cy;
  const r = cz, c = cx + (r - (r & 1)) / 2;
  if (r < 0 || r >= H || c < 0 || c >= W) return -1;
  return r * W + c;
}

const VOIS_PAIR = [[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]];
const VOIS_IMPAIR = [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]];
/** Voisines d'une case (indices), dans `out` (tableau réutilisé) ; renvoie leur nombre. */
export function voisines(W, H, i, out) {
  const r = (i / W) | 0, c = i - r * W, d = r & 1 ? VOIS_IMPAIR : VOIS_PAIR;
  let n = 0;
  for (const [dc, dr] of d) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && cc < W && rr >= 0 && rr < H) out[n++] = rr * W + cc;
  }
  return n;
}
/** Cases à distance ≤ rayon d'une case (hexagone), dans la carte. */
export function casesAutour(W, H, i, rayon) {
  const r0 = (i / W) | 0, c0 = i - r0 * W;
  const q0 = c0 - (r0 - (r0 & 1)) / 2;
  const out = [];
  for (let dq = -rayon; dq <= rayon; dq++) {
    for (let dr = Math.max(-rayon, -dq - rayon); dr <= Math.min(rayon, -dq + rayon); dr++) {
      const r = r0 + dr, q = q0 + dq, c = q + (r - (r & 1)) / 2;
      if (r >= 0 && r < H && c >= 0 && c < W) out.push(r * W + c);
    }
  }
  return out;
}

// ---------------- Monde ----------------
const NOMS_BOTS = ['Bip', 'Zorg', 'Pixel', 'Turbo', 'Gizmo', 'Blip'];

/**
 * Nouveau monde. persos : [{ pid, nom, couleur (id de couleur du personnage) }] (joueurs), bots : nombre de bots.
 * opts : { but (%), temps (min, 0 = sans limite), niveau (des robots : « normal », « difficile », « expert »), hasard (fonction 0…1, tests) }.
 */
export function creerMonde(persos, bots = 0, opts = {}) {
  const liste = persos.slice(0, MAX_PERSOS).map((p) => ({ pid: p.pid, nom: p.nom, couleur: p.couleur, bot: false }));
  for (let b = 0; b < bots && liste.length < MAX_PERSOS; b++) liste.push({ pid: null, nom: NOMS_BOTS[b % NOMS_BOTS.length], couleur: null, bot: true });
  const terr = couleursTerritoires(liste.map((p) => p.couleur || 'rouge'));
  const { W, H } = tailleCarte(liste.length);
  const w = {
    W, H, own: new Array(W * H).fill(0), tr: new Array(W * H).fill(0),
    jv: 0, jb: 0, jr: [], t: 0, acc: 0, goAt: null, fin: null, gagnant: -1,
    but: BUTS.includes(opts.but) ? opts.but : 40, temps: TEMPS.includes(opts.temps) ? opts.temps : 0,
    niveau: NIVEAUX.includes(opts.niveau) ? opts.niveau : NIVEAU_DEFAUT,
    e: [], ev: [], evn: 0, seed: Math.floor((opts.hasard || Math.random)() * 1e9) || 1,
  };
  liste.forEach((p, k) => {
    w.e.push({ k, pid: p.pid, bot: p.bot, nom: p.nom, couleur: terr[k], x: 0, y: 0, sens: 1, mv: 0, vivant: false, mort: 0,
      cell: -1, trail: [], cnt: 0, morts: 0, prises: 0, record: 0, ia: p.bot ? { mode: 'base', pts: null, etape: 0, cible: null, revoir: 0, niv: w.niveau, err: 0, pause: 0 } : null });
  });
  for (const e of w.e) apparaitre(w, e);
  return w;
}

/** Ajoute un personnage en pleine partie (nouveau venu). */
export function ajouterPerso(w, p) {
  if (w.e.length >= MAX_PERSOS) return null;
  const k = w.e.length;
  const e = { k, pid: p.pid, bot: false, nom: p.nom, couleur: plusProcheLibre(p.couleur || 'rouge', new Set(w.e.map((o) => o.couleur))), x: 0, y: 0, sens: 1, mv: 0,
    vivant: false, mort: 0, cell: -1, trail: [], cnt: 0, morts: 0, prises: 0, record: 0, ia: null };
  w.e.push(e);
  apparaitre(w, e);
  return e;
}

// Hasard reproductible (la partie peut être reprise d'une sauvegarde : graine dans le monde).
function hasard(w) {
  let x = w.seed | 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  w.seed = x | 0 || 1;
  return ((x >>> 0) % 1e6) / 1e6;
}

function journal(w, i) {
  w.jr.push(i, w.own[i], w.tr[i]);
  w.jv++;
  if (w.jr.length > REGLAGES.journal * 3) {
    const garder = REGLAGES.journal * 3 / 2;
    const enlever = w.jr.length - garder;
    w.jr.splice(0, enlever);
    w.jb += enlever / 3;
  }
}
function setOwn(w, i, v) {
  const a = w.own[i];
  if (a === v) return;
  if (a) w.e[a - 1].cnt--;
  if (v) w.e[v - 1].cnt++;
  w.own[i] = v;
  journal(w, i);
}
function setTr(w, i, v) {
  if (w.tr[i] === v) return;
  w.tr[i] = v;
  journal(w, i);
}
function evenement(w, k, o) { w.ev.push({ n: ++w.evn, k, ...o }); if (w.ev.length > 40) w.ev.splice(0, w.ev.length - 40); }

/**
 * Réapparition des JOUEURS (plan jeux .io, lot 2.3) : même idée que les 80 essais d'avant, mais on note aussi la place pour
 * grandir (cases libres autour), les adversaires hors de leur zone (ils peuvent fermer une boucle autour de la petite zone
 * neuve : on perd tout de suite), les traînées des autres et la proximité du leader. Les robots gardent `choisirAleatoire`
 * (leur réglage de difficulté, lot 2.1, a été mesuré avec ce placement). Chiffres à retoucher en jouant.
 */
export const PLACE = {
  essais: 80,       // centres tirés au hasard
  zone: 3,          // points par case libre de la zone de départ (sur 19 : on évite de prendre les cases d'un autre)
  distance: 1,      // points par unité de distance au personnage le plus proche (au plus `distanceMax`) : comme avant
  distanceMax: 80,
  aire: 30,         // points pour une aire de 5 cases entièrement libre (place pour grandir)
  rayonAire: 5,     // rayon (cases) de l'aire mesurée
  risque: 40,       // points perdus quand un adversaire dangereux est tout près
  portee: 24,       // portée (unités) du risque d'un adversaire resté dans sa zone ; ×1,6 s'il est dehors avec une traînée
  porteeDehors: 1.6,
  porteeTrainee: 13, // unités : traînées d'autres dans ce rayon = boucle en cours
  poidsTrainee: 0.12, // risque par case de traînée d'un autre à portée (au plus 1)
  grosPart: 0.7,    // un « gros » a au moins cette part du territoire du leader
  grosMin: 40,      // cases : en dessous, personne n'est gros
};

/** Ancien placement, tel quel : zone libre et loin des autres personnages (robots). Renvoie l'indice de la case centrale. */
function choisirAleatoire(w, e) {
  const { W, H } = w, R = REGLAGES.depart;
  let best = -1, bs = -Infinity;
  for (let n = 0; n < 80; n++) {
    const r = R + Math.floor(hasard(w) * (H - 2 * R)), c = R + 1 + Math.floor(hasard(w) * (W - 2 * R - 2));
    const i = r * W + c;
    const zone = casesAutour(W, H, i, R);
    let libres = 0;
    for (const j of zone) if (!w.own[j] && !w.tr[j]) libres++;
    const x = centreX(c, r), y = centreY(r);
    let dmin = 80;
    for (const o of w.e) {
      if (o === e) continue;
      if (o.vivant || o.cnt) dmin = Math.min(dmin, Math.hypot(o.x - x, o.y - y));
    }
    const s = libres * 3 + dmin;
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

/** Placement d'un joueur (voir `PLACE`). Renvoie l'indice de la case centrale de la zone neuve. */
function choisirZone(w, e) {
  const { W, H } = w, R = REGLAGES.depart, P = PLACE, k1 = e.k + 1;
  // Les adversaires : position, dehors ou non, poids (leader et « gros » comptent plus).
  let lead = 0;
  for (const o of w.e) if (o !== e && o.cnt > lead) lead = o.cnt;
  const autres = [];
  for (const o of w.e) {
    if (o === e || !o.vivant) continue;
    const gros = lead >= P.grosMin && o.cnt >= lead * P.grosPart;
    autres.push({ o, port: P.portee * (o.trail.length ? P.porteeDehors : 1), poids: 1 + (gros ? 1 : 0) + (o.cnt >= lead && lead > 0 ? 0.5 : 0) });
  }
  // Traînées des autres (positions), une seule fois.
  const tx = [], ty = [];
  for (let i = 0; i < w.tr.length; i++) {
    if (!w.tr[i] || w.tr[i] === k1) continue;
    const r = (i / W) | 0, c = i - r * W;
    tx.push(centreX(c, r)); ty.push(centreY(r));
  }
  let best = -1, bs = -Infinity;
  for (let n = 0; n < P.essais; n++) {
    const r = R + Math.floor(hasard(w) * (H - 2 * R)), c = R + 1 + Math.floor(hasard(w) * (W - 2 * R - 2));
    const i = r * W + c;
    let libres = 0;
    for (const j of casesAutour(W, H, i, R)) if (!w.own[j] && !w.tr[j]) libres++;
    const aire = casesAutour(W, H, i, P.rayonAire);
    let libresAire = 0;
    for (const j of aire) if (!w.own[j] && !w.tr[j]) libresAire++;
    const x = centreX(c, r), y = centreY(r);
    let risque = 0, dmin = P.distanceMax;
    for (const a of autres) {
      const d = Math.hypot(a.o.x - x, a.o.y - y);
      if (d < dmin) dmin = d;
      if (d < a.port) risque += a.poids * (1 - d / a.port) ** 2;
    }
    let near = 0;
    for (let t = 0; t < tx.length; t++) if (Math.hypot(tx[t] - x, ty[t] - y) < P.porteeTrainee) near++;
    risque += Math.min(1, near * P.poidsTrainee);
    const s = libres * P.zone + dmin * P.distance + (libresAire / aire.length) * P.aire - risque * P.risque;
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

/** Place un personnage sur une petite zone neuve, loin des autres (au départ et après avoir perdu). */
function apparaitre(w, e) {
  const { W, H } = w, R = REGLAGES.depart;
  const best = e.bot ? choisirAleatoire(w, e) : choisirZone(w, e);
  const r = (best / W) | 0, c = best - r * W;
  for (const j of casesAutour(W, H, best, R)) {
    if (w.tr[j]) continue;
    const a = w.own[j];
    if (a && a - 1 !== e.k && w.e[a - 1].cnt <= 3) continue; // ne pas lui prendre ses dernières cases
    setOwn(w, j, e.k + 1);
  }
  e.x = centreX(c, r); e.y = centreY(r); e.cell = best; e.vivant = true; e.mv = 0; e.trail.length = 0;
  e.bilan = null; e.vieT0 = w.t; e.vieMax = e.cnt; e.vieP0 = e.prises; // chiffres de cette vie (écran de mort)
  if (e.ia) { e.ia.mode = 'base'; e.ia.pts = null; e.ia.cible = null; }
  evenement(w, 'retour', { e: e.k });
}

/** Le personnage k perd (par : personnage qui l'a fait perdre, -1 = personne). */
function perdre(w, e, par, comment) {
  if (!e.vivant) return;
  // Titres de fin : celui qui coupe ou entoure une traînée compte une victime (nombre, 0 s'il manque : ancienne sauvegarde).
  if (par >= 0 && w.e[par] && par !== e.k && (comment === 'coupe' || comment === 'entoure')) w.e[par].coupes = (w.e[par].coupes || 0) + 1;
  // Bilan de la vie qui s'arrête, pour l'écran de mort (données seulement : sauvegardable).
  e.bilan = { par: par >= 0 && w.e[par] && par !== e.k ? par : -1, comment: comment || '', maxCases: Math.max(e.vieMax || 0, e.cnt), cases: e.cnt,
    duree: Math.round((w.t - (e.vieT0 || 0)) * 10) / 10, prises: e.prises - (e.vieP0 || 0) };
  e.vivant = false; e.mort = w.t + REGLAGES.retour; e.morts++; e.mv = 0;
  for (const i of e.trail) if (w.tr[i] === e.k + 1) setTr(w, i, 0);
  e.trail.length = 0;
  if (e.cnt) for (let i = 0; i < w.own.length; i++) if (w.own[i] === e.k + 1) setOwn(w, i, 0);
  evenement(w, 'perdu', { e: e.k, par, comment });
}

// Tableaux de travail (jamais dans l'état : rien à sauvegarder).
let marque = new Uint8Array(0), file = new Int32Array(0);
const VOIS = new Int32Array(6);

/** Ferme la boucle du personnage : traînée + tout ce qu'elle entoure avec son territoire. */
function fermer(w, e) {
  const { W, H } = w, N = W * H, k1 = e.k + 1;
  if (marque.length < N) { marque = new Uint8Array(N); file = new Int32Array(N); }
  marque.fill(0, 0, N);
  // 1 = à lui (territoire ou traînée), 2 = dehors (joint depuis le bord de la carte sans passer par ses cases)
  for (let i = 0; i < N; i++) if (w.own[i] === k1 || w.tr[i] === k1) marque[i] = 1;
  let a = 0, b = 0;
  for (let i = 0; i < N; i++) {
    const r = (i / W) | 0, c = i - r * W;
    if ((r === 0 || r === H - 1 || c === 0 || c === W - 1) && !marque[i]) { marque[i] = 2; file[b++] = i; }
  }
  while (a < b) {
    const i = file[a++];
    const n = voisines(W, H, i, VOIS);
    for (let j = 0; j < n; j++) { const v = VOIS[j]; if (!marque[v]) { marque[v] = 2; file[b++] = v; } }
  }
  const avant = e.cnt;
  const victimes = new Set();
  for (let i = 0; i < N; i++) {
    if (marque[i] === 2 || w.own[i] === k1 && w.tr[i] !== k1) continue;
    // case entourée (ou de sa traînée) : à lui ; la traînée d'un autre recouverte = il perd
    const t = w.tr[i];
    if (t && t !== k1) victimes.add(t - 1);
    if (t === k1) setTr(w, i, 0);
    setOwn(w, i, k1);
  }
  e.trail.length = 0;
  e.prises++;
  const gain = e.cnt - avant;
  if (gain > (e.gainMax || 0)) e.gainMax = gain; // plus grosse prise d'un coup (titres de fin)
  evenement(w, 'prise', { e: e.k, gain });
  for (const v of victimes) perdre(w, w.e[v], e.k, 'entoure');
  // Ceux dont tout le territoire vient d'être pris perdent aussi.
  for (const o of w.e) if (o !== e && o.vivant && o.cnt <= 0) perdre(w, o, e.k, 'terrain');
  if (e.cnt > e.record) e.record = e.cnt;
  if (e.cnt > (e.vieMax || 0)) e.vieMax = e.cnt;
}

/** Le personnage arrive sur une nouvelle case. */
function entrer(w, e, i) {
  e.cell = i;
  const k1 = e.k + 1, t = w.tr[i];
  if (t && t !== k1) perdre(w, w.e[t - 1], e.k, 'coupe'); // il marche sur la traînée d'un autre
  if (w.own[i] === k1) { if (e.trail.length) fermer(w, e); return; }
  if (w.tr[i] !== k1) { setTr(w, i, k1); e.trail.push(i); if (e.trail.length > (e.trailMax || 0)) e.trailMax = e.trail.length; } // plus longue traînée (titres de fin)
}

/** Part de la carte (0…1) du personnage. */
export const part = (w, e) => e.cnt / (w.W * w.H);

/**
 * Résumé de fin avec titres (plan jeux .io, lot 2.4). Seuils PROVISOIRES (retouchables en jouant) : `boucle` = part de la
 * carte prise en une seule boucle, `coupes` = traînées coupées ou entourées, `trainee` = longueur de la plus longue traînée
 * en largeurs de carte. Compteurs de l'entité : `gainMax` (cases), `coupes`, `trailMax` (cases), 0 s'ils manquent.
 */
export const TITRES = { boucle: 0.035, coupes: 2, trainee: 0.62 };
export function titresFin(w) {
  const defs = [
    { id: 'boucle', titre: 'Roi de la boucle', mini: TITRES.boucle, val: (c) => (c.e.gainMax || 0) / (w.W * w.H),
      texte: (v) => `${Math.max(1, Math.round(v * 100))} % de la carte d'un coup` },
    { id: 'sournois', titre: 'Le plus sournois', mini: TITRES.coupes, val: (c) => c.e.coupes || 0, depart: (c) => c.e.cnt || 0,
      texte: (v) => `${Math.round(v)} traînées coupées` },
    { id: 'cassecou', titre: 'Le casse-cou', mini: TITRES.trainee, val: (c) => (c.e.trailMax || 0) / w.W,
      texte: (v, c) => `Une traînée de ${c.e.trailMax} cases` },
  ];
  return attribuerTitres(defs, w.e.map((e) => ({ ref: e.k, e })));
}

/** Champ de vision du téléphone (unités dans le plus petit côté de l'écran) selon le nombre de cases de sa zone :
 *  16 au départ (19 cases), puis il s'élargit avec la taille de la zone (racine : comme son « rayon »), jusqu'à 34. */
export const VUE = { min: 16, max: 34, pente: 1.15 };
export function champVue(cases) {
  const r = Math.sqrt(Math.max(0, cases | 0)) - Math.sqrt(19);
  return Math.max(VUE.min, Math.min(VUE.max, VUE.min + VUE.pente * r));
}
/** Nombre de cases à soi (k = numéro du personnage). */
export function casesDe(w, k) {
  let n = 0;
  const k1 = k + 1, own = w.own;
  for (let i = 0; i < own.length; i++) if (own[i] === k1) n++;
  return n;
}

/**
 * Le déplacement d'un personnage pendant `dt` secondes, joystick (x, y) : zone morte, vitesse progressive, glisse le long
 * du bord de la carte. `p` = { x, y } (et `sens`, mis à jour si on va nettement de côté) ; `mult` = part de la vitesse (les
 * robots). Renvoie la part de vitesse utilisée (0 = il ne bouge pas). C'est le code de l'hôte (`pas`) ET celui de la
 * prédiction du téléphone (`predicteur`) : une seule règle, jamais deux copies qui s'écartent.
 */
export function deplacer(W, H, p, x, y, dt, mult = 1) {
  let m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; m = 1; }
  if (m <= REGLAGES.zoneMorte) return 0;
  const f = (REGLAGES.lent + (1 - REGLAGES.lent) * Math.min(1, (m - REGLAGES.zoneMorte) / 0.5)) * mult;
  const v = REGLAGES.vitesse * f * dt / m;
  if (Math.abs(x) > 0.15) p.sens = x < 0 ? -1 : 1;
  // Déplacement ; au bord de la carte, il glisse le long du bord.
  const nx = Math.max(ZONE.gauche(W), Math.min(ZONE.droite(W), p.x + x * v)), ny = Math.max(ZONE.haut, Math.min(ZONE.bas(H), p.y + y * v));
  if (caseEn(W, H, nx, ny) >= 0) { p.x = nx; p.y = ny; }
  else if (caseEn(W, H, nx, p.y) >= 0) p.x = nx;
  else if (caseEn(W, H, p.x, ny) >= 0) p.y = ny;
  return f;
}

/**
 * Un pas de temps fixe. cmd(e) → { x, y } (joystick, -1…1 ; les bots ont le leur). go : la partie a commencé (avant, on
 * ne bouge pas).
 */
export function pas(w, dt, cmd, go = true) {
  const xMin = ZONE.gauche(w.W), xMax = ZONE.droite(w.W), yMax = ZONE.bas(w.H);
  for (const e of w.e) {
    if (!e.vivant) continue;
    const c = go ? (e.bot ? piloteBot(w, e, dt) : cmd(e)) : null;
    e.mv = deplacer(w.W, w.H, e, c ? c.x || 0 : 0, c ? c.y || 0 : 0, dt, e.bot ? paramsBot(w, e).vitesse : 1);
  }
  // Corps contre corps : ils se poussent (chacun de la moitié).
  const R2 = REGLAGES.rayon * 2;
  for (let a = 0; a < w.e.length; a++) {
    const A = w.e[a];
    if (!A.vivant) continue;
    for (let b = a + 1; b < w.e.length; b++) {
      const B = w.e[b];
      if (!B.vivant) continue;
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
      if (d >= R2) continue;
      const ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0, p = (R2 - d) / 2;
      for (const [P, s] of [[A, -1], [B, 1]]) {
        // Poussé contre le bord : il reste dans la zone (l'autre est poussé seul).
        const nx = Math.max(xMin, Math.min(xMax, P.x + ux * p * s)), ny = Math.max(ZONE.haut, Math.min(yMax, P.y + uy * p * s));
        if (caseEn(w.W, w.H, nx, ny) >= 0) { P.x = nx; P.y = ny; }
      }
    }
  }
  // Cases : chacun sur la case sous ses pieds.
  for (const e of w.e) {
    if (!e.vivant) continue;
    const i = caseEn(w.W, w.H, e.x, e.y);
    if (i >= 0 && i !== e.cell) entrer(w, e, i);
  }
  // Retours après avoir perdu (un joueur parti ne revient pas tant qu'il n'est pas là : `absent`).
  for (const e of w.e) if (!e.vivant && !e.absent && w.t >= e.mort) apparaitre(w, e);
  w.t += dt;
}

/**
 * « Rejouer tout de suite » : le personnage éliminé revient sans attendre. Refusé pendant les premières `delaiMin`
 * secondes (un pouce qui tient encore le joystick ne doit pas le déclencher). Renvoie vrai si accepté.
 */
export function rejouerMaintenant(w, e, delaiMin = 0.7) {
  if (!e || e.vivant || e.absent) return false;
  if (w.t - (e.mort - REGLAGES.retour) < delaiMin) return false;
  e.mort = w.t;
  return true;
}

/** Distances d'alerte (unités du monde ; un personnage à fond fait 7 unités par seconde). */
export const DANGER = { portee: 9, proche: 4.5 };

/**
 * Menace pour le personnage k : un autre personnage vivant près de SA traînée (c'est elle qu'on lui coupe : sa
 * boucle n'est pas fermée). Sans traînée dehors, rien ne peut le faire perdre : null. Marche sur le monde de l'hôte
 * comme sur la copie d'un téléphone (cases `tr`, positions `e`). Renvoie { k, x, y, d, niveau } (niveau 1 = à
 * ≈ 1,3 s de la traînée, 2 = à ≈ 0,6 s) pour l'adversaire le plus proche de la traînée, ou null.
 */
export function menace(w, k, portee = DANGER.portee) {
  const moi = w.e.find((e) => e.k === k);
  if (!moi || !moi.vivant || !w.tr) return null;
  const W = w.W;
  const cases = [];
  for (let i = 0; i < w.tr.length; i++) if (w.tr[i] === k + 1) { const r = (i / W) | 0; cases.push(centreX(i - r * W, r), centreY(r)); }
  if (!cases.length) return null;
  let best = null;
  for (const o of w.e) {
    if (o.k === k || !o.vivant) continue;
    let d2 = Infinity;
    for (let n = 0; n < cases.length; n += 2) { const dx = o.x - cases[n], dy = o.y - cases[n + 1]; const q = dx * dx + dy * dy; if (q < d2) d2 = q; }
    const d = Math.sqrt(d2);
    if (d <= portee && (!best || d < best.d)) best = { k: o.k, x: o.x, y: o.y, d, niveau: d <= DANGER.proche ? 2 : 1 };
  }
  return best;
}

/** Classement : du plus grand territoire au plus petit (à égalité : le plus grand record). */
export function classement(w) {
  return w.e.slice().sort((a, b) => b.cnt - a.cnt || b.record - a.record || a.k - b.k);
}

/**
 * Anti-domination (plan jeux .io, lot 2.2) : le leader reçoit une lueur, pour que tout le monde voie qui couper. Aucune règle
 * ne change (la plus grosse zone ne rétrécit pas, le champ de vision non plus). Chiffres PROVISOIRES, à retoucher en jouant :
 * il faut au moins `min` de la carte, et `ecart` de plus que le 2e (course serrée = pas de lueur qui saute de l'un à l'autre).
 */
export const LUEUR = { min: 0.05, ecart: 0.12 };
/** Numéro du leader d'après la part de la carte de chacun (tableau 0…1, l'index = numéro du personnage), ou -1 s'il n'y en a pas. */
export function chef(parts) {
  let k = -1, premier = 0, second = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = +parts[i] || 0;
    if (p > premier) { second = premier; premier = p; k = i; } else if (p > second) second = p;
  }
  return k >= 0 && premier >= LUEUR.min && premier >= second * (1 + LUEUR.ecart) ? k : -1;
}

// ---------------- Bots ----------------
// Un bot part du bord de son territoire, dessine une boucle vers l'extérieur (aller, de côté) et rentre ; il rentre
// plus tôt si quelqu'un approche de lui ou de sa traînée, et va couper la traînée d'un autre qui passe près de lui.
// Modes : 'base' (chez lui, sans plan), 'aller' (suit son plan), 'rentrer', 'chasse'.
const PT = { x: 0, y: 0 };
function versCase(w, i, o = PT) { const r = (i / w.W) | 0; o.x = centreX(i - r * w.W, r); o.y = centreY(r); return o; }
function plusProcheAMoi(w, e) {
  let best = -1, bd = Infinity;
  const k1 = e.k + 1;
  for (let i = 0; i < w.own.length; i++) {
    if (w.own[i] !== k1) continue;
    const r = (i / w.W) | 0, dx = centreX(i - r * w.W, r) - e.x, dy = centreY(r) - e.y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
/** Gain estimé d'une boucle p0 → p1 → p2 (et retour) : cases du triangle qui ne sont pas encore à lui (celles d'un autre comptent plus). */
function gainBoucle(w, e, a, b, c) {
  const k1 = e.k + 1;
  const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
  let g = 0;
  for (let y = y0; y <= y1; y += 1.5) {
    for (let x = x0; x <= x1; x += R3) {
      const d1 = (x - b.x) * (a.y - b.y) - (a.x - b.x) * (y - b.y);
      const d2 = (x - c.x) * (b.y - c.y) - (b.x - c.x) * (y - c.y);
      const d3 = (x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y);
      if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue;   // hors du triangle
      const i = caseEn(w.W, w.H, x, y);
      if (i < 0) continue;
      const o = w.own[i];
      if (o !== k1) g += o ? 1.5 : 1;
    }
  }
  return g;
}
/** Plan d'une boucle : une case juste hors de son territoire (parmi les plus proches), puis vers l'extérieur. Aux niveaux
 *  élevés, plusieurs plans sont tirés et on garde celui qui rapporte le plus par case parcourue. */
function planBoucle(w, e, P) {
  const k1 = e.k + 1, { W, H } = w;
  let sx = 0, sy = 0, n = 0;
  const bords = [];
  for (let i = 0; i < w.own.length; i++) {
    if (w.own[i] === k1) { versCase(w, i); sx += PT.x; sy += PT.y; n++; continue; }
    const m = voisines(W, H, i, VOIS);
    for (let j = 0; j < m; j++) if (w.own[VOIS[j]] === k1) { versCase(w, i); bords.push([i, Math.hypot(PT.x - e.x, PT.y - e.y)]); break; }
  }
  if (!n || !bords.length) return null;
  bords.sort((a, b) => a[1] - b[1]);
  const p0 = { ...versCase(w, bords[Math.floor(hasard(w) * Math.min(10, bords.length))][0]) };
  const cx = sx / n, cy = sy / n;
  const Wm = largeurMonde(W), Hm = hauteurMonde(H);
  const dans = (p) => p.x > 1.5 && p.x < Wm - 1.5 && p.y > 1.5 && p.y < Hm - 1.5;
  let meilleur = null, meilleurGain = -1, valides = 0;
  const essaisMax = P.essais > 1 ? 6 + P.essais * 3 : 6;
  for (let essai = 0; essai < essaisMax && valides < P.essais; essai++) {
    const a = Math.atan2(p0.y - cy, p0.x - cx) + (hasard(w) - 0.5) * (1.2 + Math.min(essai, 5) * 0.6);
    const d = (4 + hasard(w) * 9) * R3 * P.ampleur, l = (6 + hasard(w) * 10) * R3 * P.ampleur, s = hasard(w) < 0.5 ? -1 : 1;
    const p1 = { x: p0.x + Math.cos(a) * d, y: p0.y + Math.sin(a) * d };
    const p2 = { x: p1.x + Math.cos(a + s * Math.PI / 2) * l, y: p1.y + Math.sin(a + s * Math.PI / 2) * l };
    if (!dans(p1) || !dans(p2)) continue;
    const plan = [p0, p1, p2];
    if (P.essais <= 1) return plan;
    valides++;
    const gain = gainBoucle(w, e, p0, p1, p2) / (d + l + Math.hypot(p2.x - p0.x, p2.y - p0.y));
    if (gain > meilleurGain) { meilleurGain = gain; meilleur = plan; }
  }
  return meilleur;
}
const CMD = { x: 0, y: 0 };
function piloteBot(w, e, dt) {
  const ia = e.ia, P = paramsBot(w, e);
  ia.revoir -= dt;
  if (ia.pause > 0) { ia.pause -= dt; CMD.x = 0; CMD.y = 0; return CMD; }
  const dehors = e.trail.length > 0;
  if (ia.revoir <= 0) {
    ia.revoir = P.revoir;
    // Petite hésitation chez lui (niveaux élevés) : il reste un instant sur place.
    if (!dehors && P.hesite > 0 && hasard(w) < P.hesite) { ia.pause = 0.4; CMD.x = 0; CMD.y = 0; return CMD; }
    let danger = false, proie = -1, dp = P.chasseRayon, pres = false;
    // Expert : la distance du chemin du retour au territoire ; un adversaire plus près de sa traînée que ça est un danger.
    let rayonTraine = P.dangerTraine;
    if (P.retour > 0 && dehors) {
      const ic = plusProcheAMoi(w, e);
      if (ic >= 0) { versCase(w, ic); rayonTraine = Math.min(12, Math.max(rayonTraine, Math.hypot(PT.x - e.x, PT.y - e.y) * P.retour)); }
    }
    for (const o of w.e) {
      if (o === e || !o.vivant) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) < 4) pres = true;
      // Danger : un autre près de moi ou de ma traînée.
      if (dehors) {
        if (Math.hypot(o.x - e.x, o.y - e.y) < P.dangerMoi) danger = true;
        for (let n = 0; n < e.trail.length && !danger; n += 2) { versCase(w, e.trail[n]); if (Math.hypot(o.x - PT.x, o.y - PT.y) < rayonTraine) danger = true; }
      }
      // Une traînée à couper tout près (seulement si la mienne est courte).
      if (e.trail.length < P.chasseTraine) for (let n = 0; n < o.trail.length; n += 2) { versCase(w, o.trail[n]); const d = Math.hypot(PT.x - e.x, PT.y - e.y); if (d < dp) { dp = d; proie = o.trail[n]; } }
    }
    // Il ne chasse pas à chaque fois (sinon les robots passent leur temps à couper les traînées des joueurs).
    if (proie >= 0 && (ia.mode === 'chasse' || hasard(w) < P.chasseProba)) { ia.mode = 'chasse'; versCase(w, proie); ia.cible = { x: PT.x, y: PT.y }; }
    else if (ia.mode === 'chasse') ia.mode = dehors ? 'rentrer' : 'base';
    if (ia.mode !== 'chasse' && dehors && (danger || e.trail.length > P.traineMax)) ia.mode = 'rentrer';
    if (ia.mode === 'rentrer') {
      if (!dehors && w.own[e.cell] === e.k + 1) ia.mode = 'base';
      else { const i = plusProcheAMoi(w, e); if (i >= 0) { versCase(w, i); ia.cible = { x: PT.x, y: PT.y }; } }
    }
    // Chez lui, il attend qu'il n'y ait personne tout près pour sortir.
    ia.attente = pres && ia.mode === 'base' ? (ia.attente || 0) + 0.25 : 0;
    if ((!ia.mode || ia.mode === 'base') && (!pres || ia.attente > 2)) {
      const p = planBoucle(w, e, P);
      if (p) { ia.mode = 'aller'; ia.pts = p; ia.etape = 0; }
    }
    // Imprécision voulue (niveaux élevés) : la trajectoire n'est jamais parfaite.
    ia.err = P.tremble > 0 ? (hasard(w) - 0.5) * 2 * P.tremble : 0;
  }
  let cible = null;
  if (ia.mode === 'aller') {
    const p = ia.pts[ia.etape];
    if (p && Math.hypot(p.x - e.x, p.y - e.y) < 0.8) ia.etape++;
    cible = ia.pts[ia.etape] || null;
    if (!cible) { ia.mode = 'rentrer'; ia.revoir = 0; }
  } else if (ia.mode === 'rentrer' || ia.mode === 'chasse') cible = ia.cible;
  if (!cible) { CMD.x = 0; CMD.y = 0; return CMD; }
  const dx = cible.x - e.x, dy = cible.y - e.y, d = Math.hypot(dx, dy) || 1;
  CMD.x = dx / d; CMD.y = dy / d;
  if (ia.err) { const c = Math.cos(ia.err), sn = Math.sin(ia.err), x = CMD.x * c - CMD.y * sn; CMD.y = CMD.x * sn + CMD.y * c; CMD.x = x; }
  return CMD;
}

// ---------------- Réseau : cases changées, positions ----------------
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
/** Cases changées depuis la version `depuis` (texte : 3 caractères pour la case, 1 pour le propriétaire, 1 pour la
 * traînée), ou null si le journal ne remonte plus aussi loin. */
export function changements(w, depuis) {
  if (depuis < w.jb) return null;
  let s = '';
  for (let n = (depuis - w.jb) * 3; n < w.jr.length; n += 3) {
    const i = w.jr[n];
    s += B36[(i / 1296) | 0] + B36[((i / 36) | 0) % 36] + B36[i % 36] + B36[w.jr[n + 1]] + B36[w.jr[n + 2]];
  }
  return s;
}
/** Toute la carte (texte : propriétaires puis traînées, un caractère par case). */
export function carteEntiere(w) {
  let s = '';
  for (let i = 0; i < w.own.length; i++) s += B36[w.own[i]];
  for (let i = 0; i < w.tr.length; i++) s += B36[w.tr[i]];
  return s;
}
/** Positions : [k, x·100, y·100, état] par personnage (état : 1 vivant, 2 il marche, 4 tourné à gauche). */
export function positions(w) {
  const out = [];
  for (const e of w.e) out.push(e.k, Math.round(e.x * 100), Math.round(e.y * 100), (e.vivant ? 1 : 0) | (e.mv > 0 ? 2 : 0) | (e.sens < 0 ? 4 : 0));
  return out;
}

/**
 * Carte vue par un téléphone (ou une télé branchée sur un salon Online) : même forme que le monde de l'hôte pour le
 * dessin (W, H, own, tr, jv, jb, jr, e), remplie par les messages de l'hôte.
 *   const c = carteDistante(); c.recevoir(msg) → 'ok' | 'sync' (il manque des changements : redemander la carte) ;
 *   c.positions(paquet, maintenant) ; c.monde(maintenant) → monde à dessiner (positions lissées).
 */
export function carteDistante() {
  let w = null;
  const snaps = []; // [{ t (monde), loc (reçu), p: positions }]
  let decal = null, ecart = 0.08;
  function recevoir(m) {
    if (!m) return 'ok';
    if (m.full != null) {
      const W = m.W | 0, H = m.H | 0, N = W * H;
      if (!N || m.full.length !== 2 * N) return 'sync';
      const own = new Array(N), tr = new Array(N);
      for (let i = 0; i < N; i++) { own[i] = B36.indexOf(m.full[i]); tr[i] = B36.indexOf(m.full[N + i]); }
      w = { W, H, own, tr, jv: m.b, jb: m.b, jr: [], e: w ? w.e : [], t: w ? w.t : 0, plein: (w ? w.plein || 0 : 0) + 1 };
      return 'ok';
    }
    if (!w || m.a !== w.jv) return 'sync';
    const d = String(m.d || '');
    for (let n = 0; n + 5 <= d.length; n += 5) {
      const i = B36.indexOf(d[n]) * 1296 + B36.indexOf(d[n + 1]) * 36 + B36.indexOf(d[n + 2]);
      if (i < 0 || i >= w.own.length) return 'sync';
      w.own[i] = B36.indexOf(d[n + 3]); w.tr[i] = B36.indexOf(d[n + 4]);
      w.jr.push(i, w.own[i], w.tr[i]);
    }
    w.jv = m.b;
    w.jb = w.jv - w.jr.length / 3;
    if (w.jr.length > 30000) { w.jr.splice(0, w.jr.length - 15000); w.jb = w.jv - w.jr.length / 3; }
    return 'ok';
  }
  function positionsRecues(p, maintenant) {
    if (!p || !Array.isArray(p.e) || !Number.isFinite(p.t)) return;
    if (snaps.length && p.t < snaps[snaps.length - 1].t - 1) snaps.length = 0; // monde reparti en arrière (reprise)
    if (snaps.length && p.t <= snaps[snaps.length - 1].t) return; // ancien ou en double
    if (snaps.length) ecart = ecart * 0.8 + Math.min(0.5, p.t - snaps[snaps.length - 1].t) * 0.2;
    const d = maintenant - p.t;
    decal = decal == null || d < decal ? d : decal + (d - decal) * 0.02; // le plus petit retard vu, qui remonte doucement
    snaps.push({ t: p.t, p: p.e });
    if (snaps.length > 12) snaps.shift();
  }
  const ENTS = [];
  function monde(maintenant) {
    if (!w || !snaps.length) return w;
    const t = maintenant - decal - ecart * 1.6;
    let a = snaps[0], b = snaps[0];
    for (let n = 0; n < snaps.length; n++) { if (snaps[n].t <= t) a = snaps[n]; if (snaps[n].t >= t) { b = snaps[n]; break; } b = snaps[n]; }
    const f = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1;
    const pa = a.p, pb = b.p;
    ENTS.length = 0;
    for (let n = 0; n + 3 < pb.length; n += 4) {
      const k = pb[n];
      let x = pb[n + 1] / 100, y = pb[n + 2] / 100;
      const fl = pb[n + 3];
      const ia = findK(pa, k);
      if (ia >= 0 && (pa[ia + 3] & 1) && (fl & 1)) {
        const xa = pa[ia + 1] / 100, ya = pa[ia + 2] / 100;
        if (Math.hypot(x - xa, y - ya) < 4) { x = xa + (x - xa) * f; y = ya + (y - ya) * f; }
      }
      ENTS.push({ k, x, y, vivant: !!(fl & 1), mv: fl & 2 ? 1 : 0, sens: fl & 4 ? -1 : 1 });
    }
    w.e = ENTS; w.t = t;
    return w;
  }
  return {
    recevoir, positions: positionsRecues, monde,
    get version() { return w ? w.jv : -1; },
    get pret() { return !!w; },
    vider() { w = null; snaps.length = 0; decal = null; },
    etat: () => ({ version: w ? w.jv : -1, plein: w ? w.plein : 0, snaps: snaps.length, ecart, decal }),
  };
}
function findK(p, k) { for (let n = 0; n + 3 < p.length; n += 4) if (p[n] === k) return n; return -1; }

// ---------------- Prédiction du joueur (téléphone qui n'est pas l'hôte) ----------------
/**
 * Chiffres de la prédiction (PROVISOIRES, à régler en jouant) : `rejeuMax` = au-delà de ce retard (s) sur l'hôte, on lui fait
 * confiance sans rejouer ; `saut` = écart (unités) au-delà duquel on recale d'un coup (mort, retour, grosse poussée) au lieu
 * de glisser ; `lissage` = temps (s) que met un petit écart à se résorber ; `histoire` = durée (s) des commandes gardées ;
 * `silence` = sans nouvelles de l'hôte depuis ce temps (s), le personnage affiché s'arrête.
 */
export const PREDICTION = { rejeuMax: 3, saut: 4, lissage: 0.12, histoire: 12, silence: 1 };

/**
 * Le téléphone ne regarde plus son personnage avec le retard du réseau : il le fait avancer lui-même, tout de suite, avec la
 * règle de l'hôte (`deplacer`) et les commandes qu'il vient d'envoyer, puis se recale quand l'hôte répond. L'hôte garde la
 * vérité : rien ici ne change la partie, seulement ce que CE téléphone dessine de son propre personnage.
 *
 * Recalage (à chaque réponse de l'hôte) : la réponse donne où était le personnage chez l'hôte (`m`), la dernière commande
 * reçue (`a.q`) et depuis combien de temps (`a.d`). On sait quand le téléphone l'a envoyée : l'hôte en est donc là pour
 * l'instant `envoi + d`. On part de sa position et on rejoue les commandes envoyées depuis (sans les poussées des autres :
 * inconnues) jusqu'à maintenant. L'écart avec ce qui est affiché se résorbe en douceur (`lissage`), ou d'un coup s'il est grand.
 *
 *   const pr = predicteur();
 *   pr.commande(x, y, q, maintenant);                  // à chaque commande envoyée
 *   pr.recevoir({ m: paquet de positions, k: mon numéro, a: { q, d } | null, W, H }, maintenant);
 *   pr.actif(true);                                    // la partie tourne et je suis en jeu
 *   pr.avancer(maintenant); pr.position() → { x, y, mv, sens } | null   // à chaque image
 */
export function predicteur() {
  const ZERO = { q: null, t: -Infinity, x: 0, y: 0 };
  const cmds = [];
  const P = { x: 0, y: 0, sens: 1 }, off = { x: 0, y: 0 }, sortie = { x: 0, y: 0, mv: 0, sens: 1 };
  let marche = false, pret = false, utile = false, dernier = -Infinity, recuT = -Infinity, tPrec = null, mv = 0, W = 0, H = 0;
  const st = { recus: 0, recalages: 0, sauts: 0, ignores: 0, sansAccuse: 0, ecart: 0 };
  const cmdA = (t) => { for (let i = cmds.length - 1; i >= 0; i--) if (cmds[i].t <= t) return cmds[i]; return ZERO; };

  function avancer(maintenant) {
    if (tPrec == null) { tPrec = maintenant; return; }
    const dt = maintenant - tPrec;
    tPrec = maintenant;
    if (!marche || !pret || !(dt > 0) || maintenant - recuT > PREDICTION.silence) return;
    let reste = Math.min(dt, 0.1), t = maintenant - reste;   // page cachée ou image très longue : on ne rattrape pas plus de 0,1 s
    while (reste > 1e-9) {
      const d = Math.min(REGLAGES.pas, reste), c = cmdA(t);
      mv = deplacer(W, H, P, c.x, c.y, d);
      t += d; reste -= d;
    }
    const k = Math.exp(-dt / PREDICTION.lissage);
    off.x *= k; off.y *= k;
  }

  return {
    /** Une commande vient d'être envoyée à l'hôte (q = son numéro d'envoi, t = horloge du téléphone en secondes). */
    commande(x, y, q, t) {
      avancer(t);
      cmds.push({ q, t, x: Number(x) || 0, y: Number(y) || 0 });
      while (cmds.length > 2 && cmds[1].t < t - PREDICTION.histoire) cmds.shift();
    },
    /** La partie tourne et mon personnage est en jeu ? (sinon on suit simplement l'hôte) */
    actif(oui, maintenant) { oui = !!oui; if (oui && !marche && maintenant != null) tPrec = maintenant; marche = oui; },
    /** Un paquet de positions de l'hôte. Renvoie vrai s'il a servi. */
    recevoir(r, maintenant) {
      const m = r && r.m;
      if (!m || !Array.isArray(m.e) || !Number.isFinite(m.t) || !Number.isInteger(r.k) || r.k < 0 || !(r.W > 0) || !(r.H > 0)) { st.ignores++; return false; }
      if (m.t < dernier - 1) { dernier = -Infinity; pret = false; }   // monde reparti en arrière (partie reprise) : on repart de zéro
      if (m.t <= dernier) { st.ignores++; return false; }             // ancien, ou en double (deux chemins)
      let n = -1;
      for (let i = 0; i + 3 < m.e.length; i += 4) if (m.e[i] === r.k) { n = i; break; }
      if (n < 0) { st.ignores++; return false; }
      W = r.W | 0; H = r.H | 0;
      dernier = m.t; recuT = maintenant;
      st.recus++;
      avancer(maintenant);
      const A = { x: Number(m.e[n + 1]) / 100, y: Number(m.e[n + 2]) / 100, sens: P.sens };
      if (!Number.isFinite(A.x) || !Number.isFinite(A.y)) { st.ignores++; return false; }
      const vivant = (m.e[n + 3] & 1) !== 0;
      const suivre = () => { P.x = A.x; P.y = A.y; off.x = off.y = 0; pret = true; utile = false; mv = 0; };   // rien à prédire : le téléphone dessine ce que dit l'hôte
      if (!marche || !vivant || !r.a) { if (marche && vivant) st.sansAccuse++; suivre(); return true; }   // pas d'accusé de l'hôte (ancienne version) : pas de prédiction
      // Quand l'hôte a-t-il été à cette position, dans le temps de ce téléphone ?
      const c = Number.isFinite(r.a.q) ? cmds.find((x) => x.q === r.a.q) : null;
      let tau = null;
      if (c) tau = c.t + Math.max(0, Number(r.a.d) || 0);
      else if (!cmds.length || Math.hypot(cmdA(maintenant).x, cmdA(maintenant).y) <= REGLAGES.zoneMorte) tau = maintenant;   // pouce levé : l'hôte est là où il est
      if (tau == null) { st.sansAccuse++; if (!pret) suivre(); return true; }      // commande inconnue (trop ancienne) : on garde ce qu'on a
      if (maintenant - tau > PREDICTION.rejeuMax) { st.sansAccuse++; suivre(); return true; }   // trop en retard : on fait confiance à l'hôte
      for (let t = tau; t < maintenant;) { const d = Math.min(REGLAGES.pas, maintenant - t), k = cmdA(t); deplacer(W, H, A, k.x, k.y, d); t += d; }
      const ex = pret && utile ? P.x + off.x - A.x : 0, ey = pret && utile ? P.y + off.y - A.y : 0;
      P.x = A.x; P.y = A.y; P.sens = A.sens;
      st.recalages++;
      st.ecart = Math.hypot(ex, ey);
      if (st.ecart > PREDICTION.saut) { off.x = off.y = 0; st.sauts++; } else { off.x = ex; off.y = ey; }
      pret = true; utile = true;
      return true;
    },
    avancer,
    /** Où dessiner mon personnage (objet réutilisé), ou null si on ne prédit pas. */
    position() {
      if (!marche || !pret || !utile || tPrec == null || tPrec - recuT > PREDICTION.silence) return null;
      sortie.x = P.x + off.x; sortie.y = P.y + off.y; sortie.mv = mv; sortie.sens = P.sens;
      return sortie;
    },
    vider() { cmds.length = 0; off.x = off.y = 0; pret = false; utile = false; dernier = -Infinity; recuT = -Infinity; tPrec = null; mv = 0; },
    etat: () => ({ actif: marche, pret, utile, ...st, off: Math.hypot(off.x, off.y), commandes: cmds.length }),
  };
}
