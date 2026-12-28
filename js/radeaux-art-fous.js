// La course des radeaux : le dessin des éléments des parcours fous (js/radeaux-fous.js) : rebondisseurs, animaux, tourniquets, tremplins,
// tourbillons, portails… vus de dessus. `DESSINS[nom](g, C)` : un dessin de rayon 1 m environ, au centre du repère, l'avant vers +y (aussi
// posé au bord de l'eau comme décor ; C = couleurs du parcours, facultatif). `dessinerFou(ctx, o, t, L)` pose un obstacle à l'instant t :
// L = null, tout en traits ; L = lutins (radeaux-cache.js), avec des images gardées. Les deux donnent la même image.
// Règle de lecture : des piques blanches = ça fait éclater. Rien de ce qui pousse n'en a.
import { etatObstacle, placeFile, TAILLES, REGLAGES } from './radeaux-core.js';
import { rond, trait, piquesRond, tinte, etoile } from './radeaux-traits.js';
import { poserLutin } from './radeaux-cache.js';

const TOUR = Math.PI * 2, ENCRE = '#2b2350', BLANC = '#ffffff';
const ovale = (g, x, y, a, b, c, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TOUR); g.fillStyle = c; g.fill(); };
const bord = (g, c, w = 0.06) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const boite = (g, x, y, w, h, r, c) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fillStyle = c; g.fill(); };
const yeux = (g, x, y, r = 0.11) => { for (const s of [-1, 1]) { rond(g, s * x, y, r, BLANC); rond(g, s * x, y + r * 0.3, r * 0.55, ENCRE); } };
const autour = (n, r, f, a0 = 0) => { for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TOUR; f(Math.cos(a) * r, Math.sin(a) * r, a, k); } };
const VIVES = ['#ff5a5f', '#ffd23f', '#3f8cff', '#38b27a', '#ff8ac4', '#ff9a3d'];

export const DESSINS = {
  // ---- Rebondisseurs ----
  champignon(g) { rond(g, 0, 0, 1, '#ef4b4b', '#b52a2a', 0.07); for (const [x, y, r] of [[0, 0.1, 0.27], [0.55, 0.3, 0.2], [-0.5, 0.45, 0.18], [-0.5, -0.3, 0.22], [0.35, -0.5, 0.2]]) rond(g, x, y, r, BLANC); },
  beignet(g) {
    rond(g, 0, 0, 1, '#d99a56', '#a86c30', 0.06); rond(g, 0, 0, 0.86, '#ff8fb8'); autour(9, 0.84, (x, y) => rond(g, x, y, 0.13, '#ff8fb8'));
    autour(12, 0.63, (x, y, a, k) => { trait(g, x - Math.cos(a * 3) * 0.07, y - Math.sin(a * 3) * 0.07, x + Math.cos(a * 3) * 0.07, y + Math.sin(a * 3) * 0.07, 0.07, k % 3 ? (k % 3 === 1 ? '#fff3a8' : '#8fe0f2') : BLANC); });
    rond(g, 0, 0, 0.33, '#a86c30'); rond(g, 0, 0, 0.27, '#7a4a20');
  },
  ballon(g) { for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1, (k / 6) * TOUR, ((k + 1) / 6) * TOUR); g.closePath(); g.fillStyle = k % 2 ? BLANC : VIVES[k / 2]; g.fill(); } rond(g, 0, 0, 1, null, 'rgba(43,35,80,.35)', 0.06); rond(g, 0, 0, 0.16, BLANC); ovale(g, 0.35, 0.45, 0.22, 0.13, 'rgba(255,255,255,.7)', 0.8); },
  planete(g) {
    rond(g, 0, 0, 0.86, '#ff9a3d', '#c96a1c', 0.06); g.save(); g.beginPath(); g.arc(0, 0, 0.84, 0, TOUR); g.clip(); for (const [y, h, c] of [[-0.55, 0.2, '#ffc27a'], [-0.05, 0.26, '#e97c25'], [0.42, 0.18, '#ffc27a']]) { g.fillStyle = c; g.fillRect(-1, y, 2, h); } g.restore();
    g.beginPath(); g.ellipse(0, 0, 1.2, 0.34, 0.5, 0, TOUR); bord(g, '#fff1c9', 0.13);
  },
  citrouille(g) {
    for (const [x, c] of [[0.52, '#f07414'], [-0.52, '#f07414'], [0.27, '#ff8a2b'], [-0.27, '#ff8a2b'], [0, '#ff9a45']]) ovale(g, x, -0.05, 0.47, 0.84, c);
    trait(g, 0, 0.7, 0.12, 1, 0.2, '#4f7a34'); g.fillStyle = '#5a2a10';
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 0.16, 0.12); g.lineTo(k * 0.58, 0.12); g.lineTo(k * 0.36, 0.46); g.closePath(); g.fill(); }
    g.beginPath(); g.moveTo(-0.62, -0.12); g.lineTo(-0.3, -0.26); g.lineTo(-0.14, -0.14); g.lineTo(0.14, -0.26); g.lineTo(0.3, -0.14); g.lineTo(0.62, -0.12); g.quadraticCurveTo(0, -0.95, -0.62, -0.12); g.closePath(); g.fill();
  },
  oeuf(g) { g.beginPath(); for (let k = 0; k <= 24; k++) { const a = (k / 24) * TOUR, r = 0.95 + Math.sin(a * 3) * 0.07 + Math.sin(a * 5 + 1) * 0.05; if (k) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r + 0.04, 0); } g.closePath(); g.fillStyle = BLANC; g.fill(); bord(g, '#e8c98a', 0.06); rond(g, 0.05, 0.05, 0.45, '#ffb81f', '#f09a00', 0.05); ovale(g, 0.18, 0.2, 0.14, 0.08, 'rgba(255,255,255,.75)', 0.8); },
  bumper(g) { rond(g, 0, 0, 1, '#ff5a5f', BLANC, 0.1); rond(g, 0, 0, 0.72, BLANC); rond(g, 0, 0, 0.6, '#ffd23f'); etoile(g, 5, 0.46, 0.2); g.fillStyle = '#ff5a5f'; g.fill(); },
  meule(g) { rond(g, 0, 0, 1, '#ecc04a', '#b98a20', 0.07); for (const r of [0.75, 0.52, 0.29]) rond(g, 0, 0, r, null, '#c99a2e', 0.06); autour(10, 0.88, (x, y, a) => trait(g, x, y, x * 1.17, y * 1.17, 0.05, '#ecc04a')); },
  bulle(g) { rond(g, 0, 0, 1, 'rgba(255,255,255,.38)', 'rgba(255,255,255,.95)', 0.08); g.beginPath(); g.arc(0, 0, 0.82, 0.4, 1.4); bord(g, 'rgba(255,143,184,.8)', 0.08); ovale(g, 0.42, 0.45, 0.2, 0.12, BLANC, 0.8); rond(g, -0.45, -0.4, 0.09, BLANC); },
  savon(g) { boite(g, -0.8, -0.58, 1.6, 1.16, 0.3, '#ff9ec4'); bord(g, '#e0719e', 0.06); boite(g, -0.55, -0.34, 1.1, 0.68, 0.2, '#ffc4db'); for (const [x, y, r] of [[0.75, 0.6, 0.24], [0.45, 0.72, 0.16], [-0.8, -0.55, 0.2]]) rond(g, x, y, r, 'rgba(255,255,255,.85)'); },
  nuage(g) { for (const [x, y, r] of [[0.05, -0.08, 0.72], [-0.6, -0.1, 0.42], [0.62, -0.12, 0.42], [-0.25, 0.4, 0.45], [0.32, 0.36, 0.42]]) rond(g, x, y - 0.06, r, '#cfe2f5'); for (const [x, y, r] of [[0.05, -0.05, 0.68], [-0.6, -0.05, 0.38], [0.62, -0.07, 0.38], [-0.25, 0.42, 0.42], [0.32, 0.38, 0.39]]) rond(g, x, y, r, BLANC); },

  // ---- Ceux qui traversent (ils regardent vers +y) ----
  canard(g) { ovale(g, 0, -0.15, 0.72, 0.85, '#ffd02e'); bord(g, '#d99f00', 0.05); g.beginPath(); g.moveTo(-0.22, -0.9); g.lineTo(0, -1.2); g.lineTo(0.22, -0.9); g.closePath(); g.fillStyle = '#ffd02e'; g.fill(); for (const s of [-1, 1]) ovale(g, s * 0.45, -0.25, 0.2, 0.5, '#f5b90a', s * 0.2); ovale(g, 0, 0.95, 0.26, 0.24, '#ff8a2b'); rond(g, 0, 0.5, 0.46, '#ffdc55', '#d99f00', 0.05); yeux(g, 0.24, 0.68, 0.1); },
  vache(g) { for (const [x, y] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.7], [0.5, -0.7]]) rond(g, x, y, 0.16, '#4a3a34'); ovale(g, 0, -0.15, 0.6, 0.95, BLANC); bord(g, '#8a7a70', 0.05); for (const [x, y, a, b] of [[-0.25, 0.2, 0.25, 0.2], [0.28, -0.35, 0.24, 0.32], [-0.2, -0.75, 0.2, 0.17]]) ovale(g, x, y, a, b, '#3a3340', 0.4); trait(g, 0, -1.05, 0.2, -1.35, 0.08, '#8a7a70'); for (const s of [-1, 1]) { trait(g, s * 0.24, 0.95, s * 0.44, 1.12, 0.1, '#e8d9b0'); ovale(g, s * 0.42, 0.85, 0.17, 0.09, BLANC, s * -0.3); } ovale(g, 0, 0.95, 0.32, 0.36, BLANC); ovale(g, 0, 1.22, 0.27, 0.18, '#ffb0c0'); yeux(g, 0.16, 1, 0.08); },
  cochon(g) { for (const [x, y] of [[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.6], [0.45, -0.6]]) rond(g, x, y, 0.14, '#e07a96'); ovale(g, 0, -0.1, 0.62, 0.82, '#ffa9bf'); bord(g, '#e07a96', 0.05); g.beginPath(); g.arc(0.08, -0.98, 0.12, 0, 5); bord(g, '#e07a96', 0.07); for (const s of [-1, 1]) ovale(g, s * 0.32, 0.72, 0.15, 0.12, '#f58aa6', s); rond(g, 0, 0.68, 0.38, '#ffb9cb'); ovale(g, 0, 0.98, 0.2, 0.14, '#f58aa6'); for (const s of [-1, 1]) rond(g, s * 0.07, 1, 0.035, '#a8405e'); yeux(g, 0.18, 0.78, 0.08); },
  mouton(g) { for (const s of [-1, 1]) for (const y of [0.4, -0.5]) rond(g, s * 0.5, y, 0.13, '#4a4452'); autour(8, 0.5, (x, y) => rond(g, x, y * 1.15 - 0.1, 0.32, BLANC, '#c9d6e6', 0.04)); rond(g, 0, -0.1, 0.62, BLANC); for (const s of [-1, 1]) ovale(g, s * 0.32, 0.72, 0.17, 0.09, '#5a5264', s * 0.3); ovale(g, 0, 0.8, 0.26, 0.32, '#5a5264'); yeux(g, 0.12, 0.9, 0.08); },
  ourson(g) { for (const [x, y] of [[-0.52, 0.2], [0.52, 0.2], [-0.4, -0.75], [0.4, -0.75]]) ovale(g, x, y, 0.24, 0.24, '#e0324b'); ovale(g, 0, -0.2, 0.56, 0.66, '#ff5166'); for (const s of [-1, 1]) rond(g, s * 0.36, 0.86, 0.18, '#ff5166', '#e0324b', 0.05); rond(g, 0, 0.55, 0.44, '#ff6a7c'); ovale(g, 0.18, -0.1, 0.12, 0.3, 'rgba(255,255,255,.4)', 0.3); yeux(g, 0.16, 0.62, 0.08); rond(g, 0, 0.8, 0.07, '#b01830'); },
  fantome(g) { g.beginPath(); g.arc(0, 0.25, 0.72, 0, Math.PI); g.lineTo(-0.78, -0.8); for (let k = 0; k < 4; k++) g.quadraticCurveTo(-0.58 + k * 0.39, k % 2 ? -0.62 : -1.12, -0.39 + k * 0.39, -0.82); g.closePath(); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill(); bord(g, '#b9a3e0', 0.06); for (const s of [-1, 1]) ovale(g, s * 0.24, 0.42, 0.11, 0.17, ENCRE); ovale(g, 0, 0.02, 0.13, 0.18, ENCRE); for (const s of [-1, 1]) ovale(g, s * 0.45, 0.15, 0.12, 0.07, 'rgba(255,143,184,.8)'); },
  croco(g) { const v = '#2f8a5c', f = '#1c5a3c'; g.beginPath(); g.moveTo(-0.3, -0.6); g.quadraticCurveTo(0.35, -1.2, 0, -1.7); g.quadraticCurveTo(0.05, -1.1, 0.35, -0.6); g.fillStyle = v; g.fill(); for (const [x, y] of [[-0.6, 0.15], [0.6, 0.15], [-0.6, -0.55], [0.6, -0.55]]) ovale(g, x, y, 0.22, 0.13, f, x * y > 0 ? 0.5 : -0.5); ovale(g, 0, -0.2, 0.5, 0.75, v); bord(g, f, 0.05); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) rond(g, s * 0.16, -0.75 + k * 0.25, 0.07, f); boite(g, -0.27, 0.4, 0.54, 0.95, 0.22, v); bord(g, f, 0.05); for (const s of [-1, 1]) { rond(g, s * 0.1, 1.24, 0.045, f); for (let k = 0; k < 3; k++) rond(g, s * 0.26, 0.75 + k * 0.2, 0.05, BLANC); } yeux(g, 0.19, 0.56, 0.12); },
  soucoupe(g) { rond(g, 0, 0, 1, '#c3cbe6', '#7f8ac0', 0.07); autour(8, 0.8, (x, y, a, k) => rond(g, x, y, 0.1, VIVES[k % 4])); rond(g, 0, 0, 0.56, '#8fe08a', '#4da35a', 0.06); ovale(g, 0, 0.05, 0.28, 0.34, '#4f9e5a'); for (const s of [-1, 1]) ovale(g, s * 0.12, 0.14, 0.08, 0.13, ENCRE, s * -0.4); ovale(g, 0.28, 0.32, 0.12, 0.07, 'rgba(255,255,255,.8)', 0.8); },
  auto(g) { boite(g, -0.78, -1, 1.56, 2, 0.5, '#3a3a4a'); boite(g, -0.64, -0.86, 1.28, 1.72, 0.4, '#3f8cff'); boite(g, -0.12, -0.86, 0.24, 1.72, 0, BLANC); boite(g, -0.42, -0.5, 0.84, 0.72, 0.2, '#2b2350'); rond(g, 0, -0.16, 0.25, '#ffd2a8', '#c98f5a', 0.04); rond(g, 0, 0.12, 0.15, null, '#c9d1d6', 0.06); for (const s of [-1, 1]) rond(g, s * 0.42, 0.68, 0.11, '#fff3a8'); },
  tomate(g) { rond(g, 0, 0, 1, '#ef4030', '#b3261a', 0.07); ovale(g, 0.42, 0.42, 0.24, 0.14, 'rgba(255,255,255,.5)', 0.8); etoile(g, 5, 0.52, 0.16); g.fillStyle = '#4b9b3c'; g.fill(); rond(g, 0, 0, 0.1, '#37762b'); },
  herisson(g) { piquesRond(g, 0, 0, 0.8, 0.5, 18); rond(g, 0, 0, 0.85, '#8a5a3c', '#5d3a24', 0.06); ovale(g, 0, 0.62, 0.42, 0.4, '#e8c39a'); rond(g, 0, 1, 0.11, ENCRE); yeux(g, 0.2, 0.7, 0.12); },

  // ---- Bords de l'eau (décor) ----
  sucette(g, C) { trait(g, 0, 0, 0.75, -1.05, 0.13, BLANC); rond(g, 0, 0, 0.72, BLANC); for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos((k / 6) * TOUR) * 0.5, Math.sin((k / 6) * TOUR) * 0.5, Math.cos((k / 6) * TOUR + 0.7) * 0.72, Math.sin((k / 6) * TOUR + 0.7) * 0.72); g.arc(0, 0, 0.72, (k / 6) * TOUR + 0.7, (k / 6) * TOUR + 1.2); g.closePath(); g.fillStyle = C.accent; g.fill(); } rond(g, 0, 0, 0.72, null, tinte(C.accent, -0.2), 0.06); },
  bonbon(g, C) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.4, 0); g.lineTo(s * 1, 0.4); g.lineTo(s * 0.86, 0); g.lineTo(s * 1, -0.4); g.closePath(); g.fillStyle = C.feuillage[1]; g.fill(); } rond(g, 0, 0, 0.52, C.feuillage[0], tinte(C.feuillage[0], -0.2), 0.05); g.beginPath(); g.arc(0, 0, 0.3, 0.3, 2.6); bord(g, BLANC, 0.1); },
  carrelage(g, C) { for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) boite(g, -0.95 + i, -0.95 + k, 0.9, 0.9, 0.08, (i + k) % 2 ? C.clair : tinte(C.bord, 0.35)); },
  ampoule(g, C) { rond(g, 0, 0, 0.62, 'rgba(255,240,150,.35)'); rond(g, 0, 0, 0.36, '#ffe45c', C.clair, 0.08); },
  grille(g, C) { boite(g, -0.95, -0.7, 1.9, 1.4, 0.12, C.berge); for (let k = 0; k < 5; k++) boite(g, -0.76 + k * 0.33, -0.52, 0.2, 1.04, 0.06, '#4a5157'); },
  tuyau(g, C) { boite(g, -1.2, -0.34, 2.4, 0.68, 0.1, C.accent); boite(g, -1.2, 0.08, 2.4, 0.14, 0.05, tinte(C.accent, 0.35)); for (const x of [-1.25, 0.95]) boite(g, x, -0.46, 0.3, 0.92, 0.08, tinte(C.accent, -0.2)); },
  assiette(g, C) { rond(g, 0, 0, 1.05, C.clair, '#c9d1d6', 0.06); rond(g, 0, 0, 0.7, '#f1f5f7', '#dde4e8', 0.05); ovale(g, -0.1, 0.05, 0.36, 0.26, C.feuillage[0], 0.4); ovale(g, 0.24, -0.16, 0.2, 0.2, C.accent); },
  carotte(g, C) { g.beginPath(); g.moveTo(-0.28, 0.5); g.quadraticCurveTo(0, 0.75, 0.28, 0.5); g.lineTo(0, -1); g.closePath(); g.fillStyle = '#ff8a2b'; g.fill(); for (const [x, y] of [[-0.1, 0.25], [0.08, -0.05], [-0.04, -0.35]]) trait(g, x - 0.08, y, x + 0.08, y, 0.05, '#d9660e'); for (const x of [-0.25, 0, 0.25]) trait(g, 0, 0.55, x, 1.05, 0.14, C.feuillage[0]); },
  montgolfiere(g, C) { for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1.15, (k / 8) * TOUR, ((k + 1) / 8) * TOUR); g.closePath(); g.fillStyle = k % 2 ? C.accent : '#ffd23f'; g.fill(); } rond(g, 0, 0, 0.24, C.clair); rond(g, 0, 0, 1.15, null, 'rgba(43,35,80,.2)', 0.05); },
  tombe(g, C) { ovale(g, 0, -0.35, 0.62, 0.85, C.bord); boite(g, -0.5, 0.2, 1, 0.55, 0.24, C.rocher); bord(g, tinte(C.rocher, -0.25), 0.05); trait(g, 0, 0.33, 0, 0.63, 0.08, C.clair); trait(g, -0.13, 0.52, 0.13, 0.52, 0.08, C.clair); },
  astre(g, C) { etoile(g, 4, 0.55, 0.14); g.fillStyle = C.clair; g.fill(); rond(g, 0.6, 0.5, 0.07, C.clair); rond(g, -0.65, -0.3, 0.05, C.clair); },
  fusee(g, C) { g.beginPath(); g.moveTo(-0.24, -1.15); g.lineTo(0, -1.75); g.lineTo(0.24, -1.15); g.fillStyle = '#ffb81f'; g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.3, -0.4); g.lineTo(s * 0.78, -1.15); g.lineTo(s * 0.25, -1.05); g.closePath(); g.fillStyle = C.accent; g.fill(); } g.beginPath(); g.moveTo(-0.38, -1.1); g.quadraticCurveTo(-0.55, 0.5, 0, 1.3); g.quadraticCurveTo(0.55, 0.5, 0.38, -1.1); g.closePath(); g.fillStyle = BLANC; g.fill(); bord(g, '#a49bdc', 0.05); rond(g, 0, 0.3, 0.2, C.eau, C.accent, 0.08); },

  // ---- Morceaux d'éléments ----
  spirale(g) { for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i <= 26; i++) { const f = i / 26, a = (k / 3) * TOUR + f * 4.4, r = 0.08 + f * 0.88; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.lineCap = 'round'; bord(g, 'rgba(255,255,255,.75)', 0.055); } },
  helice(g) { rond(g, 0, 0, 1, '#e7edf2', '#8f9aa1', 0.1); for (let k = 0; k < 4; k++) { g.save(); g.rotate((k / 4) * TOUR); ovale(g, 0.45, 0.1, 0.42, 0.2, '#3f8cff', 0.3); g.restore(); } rond(g, 0, 0, 0.18, '#ff5a5f'); },
  anneauBleu(g) { cercles(g, '#2f7bff', '#bfe0ff'); },
  anneauOrange(g) { cercles(g, '#ff7a1f', '#ffe0bd'); },
};
function cercles(g, c, clair) { rond(g, 0, 0, 1, c); rond(g, 0, 0, 0.78, clair); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, 0.55 - k * 0.12, k * 1.3, k * 1.3 + 3.6); g.lineCap = 'round'; bord(g, c, 0.09); } autour(6, 0.89, (x, y) => rond(g, x, y, 0.06, BLANC)); }

/** Bras d'un tourniquet, de (0, 0) à (0, l) : dodu, sans piques. */
const BRAS_MOUS = {
  rayures(g, l, c) { const r = TAILLES.tournis.rayon; trait(g, 0, 0, 0, l, r * 2 + 0.1, 'rgba(43,35,80,.35)'); trait(g, 0, 0, 0, l, r * 2, c[1]); for (let y = 0.7; y < l; y += 0.8) trait(g, -r * 0.62, y - 0.16, r * 0.62, y + 0.16, 0.34, c[0], 'butt'); rond(g, 0, l, r, c[0]); trait(g, r * 0.4, 0.5, r * 0.4, l, 0.09, 'rgba(255,255,255,.55)'); },
  aile(g, l, c) { trait(g, 0, 0, 0, l, 0.2, c[0]); boite(g, -0.36, 0.9, 0.72, l - 0.6, 0.1, c[1]); bord(g, c[0], 0.07); for (let y = 1.4; y < l; y += 0.5) trait(g, -0.34, y, 0.34, y, 0.06, c[0]); },
  cuillere(g, l) { trait(g, 0, 0, 0, l - 0.7, 0.36, '#8f9aa1'); trait(g, 0.03, 0, 0.03, l - 0.7, 0.22, '#dfe6ea'); ovale(g, 0, l - 0.3, 0.56, 0.72, '#8f9aa1'); ovale(g, 0, l - 0.3, 0.48, 0.64, '#dfe6ea'); ovale(g, 0, l - 0.24, 0.34, 0.48, '#c3ccd2'); },
};

/** Ce qu'il y a sous un tremplin : couleur de fond, couleur des taches, et qui y vit (dessins, rayon). */
const DESSOUS = {
  mousse: ['#bfeaf5', '#ffffff', 'canard', 0.8], chocolat: ['#7a4526', '#99613a', 'ourson', 0.7], cochons: ['#8f6440', '#a87a52', 'cochon', 0.95], ballons: ['#ff8ac4', null, 'ballon', 0.8],
  ressorts: ['#5b46c9', '#7b66e6', 'bumper', 0.8], crocos: ['#3f7a3a', '#56944e', 'croco', 1], frites: ['#ffcf4d', '#ffe08a', 'tomate', 0.7], ciel: ['#cfeaff', '#ffffff', 'nuage', 1.1], chauves: ['#4a3a6b', '#63518a', 'fantome', 0.85], comete: ['#2f2a72', '#ffffff', 'planete', 0.8],
};
const TEINTE_COLLE = { caramel: ['#e0953f', '#f2b566'], boue: ['#9a6b45', '#b5845c'], vase: ['#6d7a3a', '#8b9a4e'], fromage: ['#ffd04a', '#ffe48a'] };
/** Hasard toujours pareil : 0…1 d'après deux nombres. */
const alea = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

function fondSaut(g, o) {
  const [fond, tache] = DESSOUS[o.dessous] || DESSOUS.ciel, l = o.largeur / 2, a = o.long / 2;
  g.fillStyle = fond; g.fillRect(-l, -a, l * 2, a * 2);
  g.save(); g.beginPath(); g.rect(-l, -a, l * 2, a * 2); g.clip();
  for (let k = 0; k < o.long * 2.6; k++) {
    const x = (alea(k, o.long) - 0.5) * l * 2, y = (alea(k, 7) - 0.5) * a * 2, r = alea(k, 3);
    if (o.dessous === 'frites') { g.save(); g.translate(x, y); g.rotate(r * 6); boite(g, -0.75, -0.13, 1.5, 0.26, 0.06, r > 0.5 ? tache : '#f0b32e'); g.restore(); }
    else if (o.dessous === 'ballons') rond(g, x, y, 0.42, VIVES[k % 6], 'rgba(43,35,80,.18)', 0.04);
    else if (o.dessous === 'comete') rond(g, x, y, 0.04 + r * 0.07, tache);
    else ovale(g, x, y, 0.4 + r * 0.7, 0.22 + r * 0.35, tache, r * 3);
  }
  g.restore();
  // Bord d'où l'on saute (ombre) et planche du tremplin avec ses flèches.
  g.fillStyle = 'rgba(43,35,80,.28)'; g.fillRect(-l, -a, l * 2, 0.5);
  boite(g, -l + 0.15, -a - 2, l * 2 - 0.3, 2.1, 0.15, '#c98f5a'); bord(g, '#8a5a32', 0.08);
  for (let y = -a - 1.5; y < -a; y += 0.5) trait(g, -l + 0.2, y, l - 0.2, y, 0.05, '#8a5a32', 'butt');
  for (const x of [-l * 0.5, 0, l * 0.5]) { g.beginPath(); g.moveTo(x - 0.5, -a - 1.4); g.lineTo(x, -a - 0.7); g.lineTo(x + 0.5, -a - 1.4); g.lineCap = g.lineJoin = 'round'; bord(g, BLANC, 0.26); }
}
function fondColle(g, o) {
  const [c, clair] = TEINTE_COLLE[o.quoi] || TEINTE_COLLE.caramel, l = o.largeur / 2, a = o.long / 2;
  g.save(); g.beginPath(); g.rect(-l + 0.05, -a - 1, l * 2 - 0.1, a * 2 + 2); g.clip();
  g.fillStyle = c; g.fillRect(-l, -a, l * 2, a * 2);
  for (let x = -l; x <= l; x += 1) { rond(g, x, -a, 0.55 + alea(x, 1) * 0.3, c); rond(g, x + 0.4, a, 0.55 + alea(x, 2) * 0.3, c); }
  for (let k = 0; k < o.long * 1.6; k++) { const r = alea(k, 5); ovale(g, (alea(k, 1) - 0.5) * l * 1.8, (alea(k, 2) - 0.5) * a * 1.8, 0.2 + r * 0.6, 0.12 + r * 0.25, clair, r); }
  g.restore();
}

/** Ces éléments sur le petit plan d'un parcours (couleur, taille du point). */
const C_PLAN = { champi: '#ff5a5f', file: '#ffd02e', tournis: '#ff8ac4', tourbillon: '#ffffff', saut: '#c98f5a', geyser: '#e6fbff', portail: '#2f7bff' };
export const FOUS = {
  champi: { plan: () => C_PLAN.champi, gros: 1.4 }, file: { plan: (o) => (o.tue ? '#8a5a3c' : C_PLAN.file), gros: 1.7 }, tournis: { plan: () => C_PLAN.tournis, gros: 1.9 },
  tourbillon: { plan: (o) => (o.coeur ? '#2b2350' : C_PLAN.tourbillon), gros: 2.2 }, saut: { plan: () => C_PLAN.saut, gros: 2.4 }, portail: { plan: (o) => (o.vers > o.s ? C_PLAN.portail : '#ff7a1f'), gros: 1.7 },
  geyser: { plan: () => C_PLAN.geyser, gros: 1.1 }, turbo: {}, colle: {}, vent: {}, sortie: {},
};

/** Un dessin de rayon r posé en (x, y) du repère courant, tourné de a, agrandi de e. */
function piece(ctx, L, nom, r, x, y, a = 0, e = 1) {
  if (e <= 0.01) return;
  ctx.save(); ctx.translate(x, y); if (a) ctx.rotate(a); if (e !== 1) ctx.scale(e, e);
  const M = r * 1.8;
  if (L) poserLutin(ctx, L.lutin(nom + r, -M, -M, M, M, (g) => { g.scale(r, r); DESSINS[nom](g, null); }));
  else { ctx.scale(r, r); DESSINS[nom](ctx, null); }
  ctx.restore();
}
function plat(ctx, L, cle, l, y0, y1, peindre) { if (L) poserLutin(ctx, L.lutin(cle, -l, y0, l, y1, peindre)); else peindre(ctx); }

export function dessinerFou(ctx, o, t, L) {
  ctx.save();
  ctx.transform(o.nx, o.nz, o.tx, o.tz, o.x, o.z); // +y = vers l'arrivée, +x = à gauche
  const l = o.largeur / 2;
  switch (o.type) {
    case 'champi': {
      // Il respire comme de la gélatine.
      const e = 1 + Math.sin(t * 5 + o.s) * 0.035;
      rond(ctx, -0.12, -0.14, o.r * 1.04, 'rgba(43,35,80,.16)');
      piece(ctx, L, DESSINS[o.skin] ? o.skin : 'champignon', o.r, 0, 0, 0, e);
      break;
    }
    case 'file': {
      const nom = DESSINS[o.skin] ? o.skin : 'canard';
      for (let k = 0; k < o.n; k++) {
        const v = placeFile(o, t, k), e = Math.max(0, Math.min(1, (o.bord - Math.abs(v)) / 1.1)); // il sort de la berge, il y rentre
        if (!e) continue;
        const x = o.d0 - (o.d || 0) + v;
        rond(ctx, x - 0.1, -0.12, o.r * 0.92 * e, 'rgba(43,35,80,.13)');
        piece(ctx, L, nom, o.r, x, 0, -Math.PI / 2 * o.sens + Math.sin(t * 7 + k * 2) * 0.12, e);
      }
      break;
    }
    case 'tournis': {
      const a = etatObstacle(o, t).angle, n = o.bras || 2, S = BRAS_MOUS[o.skin] ? o.skin : 'rayures', c = o.cols || ['#ff5a5f', '#ffffff'], T = TAILLES.tournis;
      for (let k = 0; k < n; k++) {
        ctx.save(); ctx.rotate(-(a + (k * TOUR) / n));
        plat(ctx, L, S + o.long + c.join(''), 0.8, -0.6, o.long + 0.7, (g) => BRAS_MOUS[S](g, o.long, c));
        ctx.restore();
      }
      rond(ctx, 0, 0, T.moyeu, S === 'cuillere' ? '#8f9aa1' : c[0], 'rgba(43,35,80,.35)', 0.06); rond(ctx, 0, 0, T.moyeu * 0.55, BLANC);
      break;
    }
    case 'tourbillon': {
      if (o.coeur) { rond(ctx, 0, 0, o.r * 0.95, 'rgba(47,42,114,.3)'); rond(ctx, 0, 0, o.r * 0.6, 'rgba(47,42,114,.4)'); } else { rond(ctx, 0, 0, o.r, 'rgba(43,35,80,.09)'); rond(ctx, 0, 0, o.r * 0.55, 'rgba(43,35,80,.1)'); }
      ctx.save(); if (o.sens < 0) ctx.scale(-1, 1);
      piece(ctx, L, 'spirale', o.r, 0, 0, -t * 1.9);
      ctx.restore();
      if (o.coeur) { rond(ctx, 0, 0, 1.15, '#ffb84d'); rond(ctx, 0, 0, 0.92, '#1c1846'); piquesRond(ctx, 0, 0, 1.1, 0.3, 14); } else rond(ctx, 0, 0, 0.42, '#2b2350');
      break;
    }
    case 'turbo': {
      const a = o.long / 2, w = o.large / 2;
      boite(ctx, -w, -a, w * 2, a * 2, 0.35, 'rgba(255,210,63,.85)'); bord(ctx, BLANC, 0.12);
      ctx.save(); ctx.beginPath(); ctx.rect(-w, -a, w * 2, a * 2); ctx.clip(); ctx.beginPath();
      for (let y = -a - 1.6 + ((t * 5) % 1.6); y < a + 1; y += 1.6) { ctx.moveTo(-w * 0.6, y - 0.6); ctx.lineTo(0, y); ctx.lineTo(w * 0.6, y - 0.6); }
      ctx.lineCap = ctx.lineJoin = 'round'; bord(ctx, '#ff5a5f', 0.42); ctx.restore();
      break;
    }
    case 'colle': plat(ctx, L, 'colle' + o.i, l + 0.1, -o.long / 2 - 1, o.long / 2 + 1, (g) => fondColle(g, o)); break;
    case 'saut': {
      const a = o.long / 2, D = DESSOUS[o.dessous] || DESSOUS.ciel;
      plat(ctx, L, 'saut' + o.i, l + 0.1, -a - 2.2, a, (g) => fondSaut(g, o));
      // Ceux qui regardent passer le radeau.
      for (let k = 0; k < 3; k++) {
        const sg = k % 2 ? -1 : 1, x = Math.sin(t * 0.7 + k * 2.2) * (l - 1.6), v = Math.cos(t * 0.7 + k * 2.2) > 0 ? 1 : -1;
        piece(ctx, L, D[2], D[3], x, -a + ((k + 0.6) / 3) * o.long, (-Math.PI / 2) * v + Math.sin(t * 4 + k) * 0.15 * sg);
      }
      break;
    }
    case 'vent': {
      const f = etatObstacle(o, t).force, a = o.long / 2, x0 = o.cote * (l + 1.1);
      for (const y of o.long > 9 ? [-a * 0.55, a * 0.55] : [0]) piece(ctx, L, 'helice', 1.05, x0, y, o.periode ? -Math.cos((TOUR * t) / o.periode) * 9 : t * 11);
      if (f > 0.03) {
        ctx.globalAlpha = 0.75 * f; ctx.beginPath();
        for (let k = 0; k < Math.round(o.long * 1.1); k++) {
          const q = (t * 0.75 + alea(k, 4)) % 1, y = -a + ((k + 0.5) / Math.round(o.long * 1.1)) * o.long, x = o.cote * (l - q * (l * 2 - 1.6));
          ctx.moveTo(x, y); ctx.quadraticCurveTo(x - o.cote * 0.7, y + 0.22, x - o.cote * 1.4, y);
        }
        ctx.lineCap = 'round'; bord(ctx, BLANC, 0.11); ctx.globalAlpha = 1;
      }
      break;
    }
    case 'geyser': {
      const e = etatObstacle(o, t), R = REGLAGES.fous.geyser.rayon;
      rond(ctx, 0, 0, 0.75, 'rgba(43,35,80,.2)'); rond(ctx, 0, 0, 0.5, 'rgba(43,35,80,.3)');
      if (e.avant) { rond(ctx, 0, 0, R * 0.9, null, `rgba(255,255,255,${(0.7 * e.avant).toFixed(2)})`, 0.12); autour(7, 0.5 + e.avant * 0.5, (x, y, a, k) => rond(ctx, x, y, 0.1 + e.avant * 0.16 * (1 + Math.sin(t * 20 + k * 2)), BLANC), t * 3); }
      if (e.jet) {
        const h = Math.min(1, (1 - e.jet) * 8) * Math.min(1, e.jet * 3);
        rond(ctx, 0, 0, R * 0.95 * h, 'rgba(255,255,255,.35)'); rond(ctx, 0, 0, R * 0.6 * h, 'rgba(255,255,255,.7)'); rond(ctx, 0, 0, R * 0.32 * h, BLANC);
        autour(10, R * h * (0.7 + 0.12 * Math.sin(t * 18)), (x, y, a, k) => rond(ctx, x, y, 0.2 + (k % 3) * 0.07, BLANC), t * 0.8);
      }
      break;
    }
    case 'portail': case 'sortie': {
      const avant = o.type === 'portail' ? o.vers > o.s : !o.arriere, r = o.type === 'portail' ? o.r : 1.1;
      if (o.type === 'sortie') ctx.globalAlpha = 0.55;
      rond(ctx, 0, 0, r * (1.16 + Math.sin(t * 4) * 0.05), avant ? 'rgba(47,123,255,.25)' : 'rgba(255,122,31,.25)');
      piece(ctx, L, avant ? 'anneauBleu' : 'anneauOrange', r, 0, 0, t * (o.type === 'portail' ? 2.4 : -2.4));
      ctx.globalAlpha = 1;
      break;
    }
    default: break;
  }
  ctx.restore();
}
