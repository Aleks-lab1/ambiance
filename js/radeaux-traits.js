// La course des radeaux : les petits outils de dessin (ronds, traits, piques, étoile, teintes), partagés par radeaux-art.js et
// radeaux-art-fous.js. Coordonnées en mètres dans le repère courant.
import { CONFIG as C3D } from './radeau/config.js';

const K = C3D.couleurs, TOUR = Math.PI * 2;

export function rond(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TOUR);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
export function trait(ctx, ax, ay, bx, by, w, color, cap = 'round') {
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineCap = cap; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
}
/** Piques blanches le long d'un segment (a → b), de part et d'autre (rayon r du rondin, longueur p des piques). */
export function piquesSegment(ctx, ax, ay, bx, by, r, p, pas = 0.32) {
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
export function piquesRond(ctx, x, y, r, p, n = 12) {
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
/** Couleur éclaircie (k > 0) ou assombrie (k < 0). */
const CACHE_TINTE = new Map();
export function tinte(hex, k) {
  const cle = hex + k;
  let r = CACHE_TINTE.get(cle);
  if (r) return r;
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  r = '#' + c.map((x) => Math.round(k > 0 ? x + (255 - x) * k : x * (1 + k)).toString(16).padStart(2, '0')).join('');
  CACHE_TINTE.set(cle, r);
  return r;
}

/** Étoile à n branches (rayons r1 et r2). */
export function etoile(g, n, r1, r2) {
  g.beginPath();
  for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI, r = k % 2 ? r2 : r1; if (k) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0); }
  g.closePath();
}
