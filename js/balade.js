// La balade des personnages dans le salon en ligne (js/perso-place.js) : où se trouve chaque joueur à chaque instant.
// Tout est calculé à partir de l'heure de l'hôte (même horloge sur tous les écrans) et du pid du joueur : chaque
// téléphone et la télé voient les mêmes personnages aux mêmes endroits, sans rien envoyer sur le réseau. Seul un ordre
// du joueur (« va là », il a touché le sol) passe par l'hôte : room.balade[pid] = { x, y, fx, fy, t }.
// Repère : x de 0 (à gauche) à 1 (à droite), y de 0 (au fond, contre le mur) à 1 (devant). Temps en secondes.
// Aucun import, rien qui dépend de la page : utilisé chez l'hôte (room.js) et testé seul (unit/balade.test.mjs).

export const BALADE = {
  etape: 6.5,     // durée d'une étape de balade (s) : il marche jusqu'à un endroit, puis il attend
  vitesse: 0.11,  // vitesse de promenade (unités par seconde)
  vitesseGo: 0.26, // vitesse quand son joueur l'envoie quelque part
  reste: 14,      // il reste à l'endroit choisi par son joueur (s), puis repart se promener
  pause: 0.3,     // part des étapes où il ne bouge pas (il regarde autour de lui)
  marge: 0.06,    // il ne va pas tout contre les bords
  profondeur: 0.45, // un pas vers le fond paraît plus court qu'un pas de côté (distances)
};

/** Distance entre deux points de la place (le fond compte moins : vue en perspective). */
export function distance(a, b) {
  return Math.hypot(b.x - a.x, (b.y - a.y) * BALADE.profondeur);
}

// Nombre tiré d'un texte (FNV-1a), puis nombres « au hasard » toujours les mêmes pour une graine et des indices.
function graine(txt) {
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function hasard(g, k, j) {
  let x = (g ^ Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(j + 1, 0x85ebca77)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const borne = (v) => Math.min(1 - BALADE.marge, Math.max(BALADE.marge, v));
const lisse = (s) => s * s * (3 - 2 * s); // départ et arrivée en douceur

/** Un endroit de la place, au hasard (toujours le même pour la même graine et le même numéro). */
function endroit(g, k) {
  return { x: borne(hasard(g, k, 1)), y: borne(hasard(g, k, 2)) };
}

/**
 * Promenade seule à partir de `depart` (null = depuis toujours) : étapes de BALADE.etape secondes ; à chaque étape il
 * marche jusqu'au but de l'étape (endroit au hasard), puis il attend. Certaines étapes, il ne bouge pas (jamais deux de
 * suite : le but d'une étape se calcule sans remonter le temps).
 */
function promenade(g, t, depart) {
  const E = BALADE.etape;
  const decale = depart ? 0 : hasard(g, 0, 0) * E; // les joueurs ne repartent pas tous en même temps
  const u0 = depart ? t - depart.t : t + decale;
  const k = Math.floor(u0 / E);
  const pauseBrute = (i) => hasard(g, i, 3) < BALADE.pause;
  const but = (i) => {
    if (depart && i < 0) return depart;
    if (pauseBrute(i) && !pauseBrute(i - 1)) return depart && i - 1 < 0 ? depart : endroit(g, i - 1);
    return endroit(g, i);
  };
  const a = but(k - 1), b = but(k);
  const d = distance(a, b);
  if (d < 1e-6) return { x: b.x, y: b.y };
  const duree = d / Math.max(BALADE.vitesse, d / (E * 0.75)); // une longue marche va un peu plus vite
  const s = Math.min(1, (u0 - k * E) / duree);
  const e = lisse(s);
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
}

/** Temps de la marche d'un ordre (s). */
function dureeGo(c) {
  return Math.max(0.3, distance({ x: c.fx, y: c.fy }, c) / BALADE.vitesseGo);
}

/**
 * Où est le personnage du joueur `pid` au temps `t` (secondes, horloge de l'hôte) ? `ordre` = dernier ordre de son
 * joueur ({ x, y, fx, fy, t } : t en millisecondes, fx, fy = d'où il est parti), ou rien.
 * Renvoie { x, y }.
 */
export function positionBalade(pid, ordre, t) {
  const g = graine(String(pid));
  const c = ordreValide(ordre);
  if (!c) return promenade(g, t, null);
  const t0 = c.t / 1000, w = dureeGo(c);
  if (t < t0) return { x: c.fx, y: c.fy }; // horloge un peu en retard sur celle de l'hôte : il part de là
  if (t < t0 + w) {
    const e = lisse((t - t0) / w);
    return { x: c.fx + (c.x - c.fx) * e, y: c.fy + (c.y - c.fy) * e };
  }
  if (t < t0 + w + BALADE.reste) return { x: c.x, y: c.y };
  // Il repart se promener depuis l'endroit choisi (autre promenade à chaque ordre).
  return promenade(graine(pid + ':' + c.t), t, { x: c.x, y: c.y, t: t0 + w + BALADE.reste });
}

/** Ordre reçu (réseau, sauvegarde) : des nombres dans la place, sinon rien. */
export function ordreValide(o) {
  if (!o || typeof o !== 'object') return null;
  const n = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!n(o.x) || !n(o.y) || !n(o.fx) || !n(o.fy) || !n(o.t)) return null;
  return { x: borne(o.x), y: borne(o.y), fx: borne(o.fx), fy: borne(o.fy), t: o.t };
}

/** Chez l'hôte : nouvel ordre « va en (x, y) » du joueur pid au temps tMs (ms), à partir de là où il est. */
export function nouvelOrdre(pid, ancien, x, y, tMs) {
  const p = positionBalade(pid, ancien, tMs / 1000);
  return { x: borne(+x), y: borne(+y), fx: p.x, fy: p.y, t: tMs };
}

/** Endroit fixe d'un joueur (animations réduites : il ne se promène pas). */
export function placeFixe(pid) {
  return endroit(graine(String(pid)), 7);
}
