// Génère les images des cases des jeux : img/jeux/<id>.webp (une par jeu, fond transparent).
// La composition de chaque image est dans scripts/images/scenes.mjs.
//   node scripts/gen-images.mjs              → toutes les images
//   node scripts/gen-images.mjs quiz roi     → seulement ces jeux
// Chaque jeu est dessiné deux fois : img/jeux (540 × 360, cases et cartes, dans le cache de l'appli) et img/grand
// (1620 × 1080, la carte du milieu et la fiche qui prend tout l'écran : chargée seulement quand on la regarde).
// Style « autocollant » : des dessins colorés (dégradé), entourés d'un épais liseré blanc, avec une ombre douce,
// posés sur le dégradé de la case (le dégradé, la trame de points et la lumière sont faits en CSS : .tile dans css/style.css).
// Les silhouettes viennent de game-icons.net (licence CC BY 3.0, voir scripts/images/icons/CREDITS.md),
// copiées dans scripts/images/icons/<nom>.svg. Pour en ajouter une : récupérer le paquet (images seulement,
// aucun code exécuté) puis relancer avec ICONS_JSON : le dessin manquant est copié dans scripts/images/icons/.
//   mkdir -p /tmp/gi && curl -sL https://registry.npmjs.org/@iconify-json/game-icons/-/game-icons-1.2.4.tgz | tar xz -C /tmp/gi
//   ICONS_JSON=/tmp/gi/package/icons.json node scripts/gen-images.mjs <id>
// Le dessin se fait dans Chromium (Playwright, déjà installé dans l'environnement de test), la compression
// WebP avec Pillow (Python).
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES } from './images/scenes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'scripts/images/icons');
const EXTRA = process.env.ICONS_JSON; // paquet complet, pour ajouter des silhouettes
const OUT = process.env.OUT_DIR || join(root, 'img/jeux');
const GRAND = process.env.OUT_DIR ? join(process.env.OUT_DIR, 'grand') : join(root, 'img/grand');
const W = 540, H = 360, FOIS = 3; // 3:2, assez net pour une case de ~180 px de large sur un écran « Retina » x3
// Compression WebP par Pillow (Python) : la transparence est compressée elle aussi.
const PY = `
import sys, os
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
for i in sys.argv[3:]:
    Image.open(os.path.join(src, i + '.png')).save(os.path.join(out, i + '.webp'), 'WEBP', quality=82, alpha_quality=80, method=6)
`;

/** Dessin d'une silhouette : scripts/images/icons/<nom>.svg (copié depuis ICONS_JSON s'il manque). */
let extra = null;
function iconSvg(name) {
  const f = join(SRC, name + '.svg');
  if (!existsSync(f)) {
    if (!EXTRA) throw new Error(`Silhouette introuvable : ${name}. Voir en tête de scripts/gen-images.mjs (ICONS_JSON).`);
    extra ||= JSON.parse(readFileSync(EXTRA, 'utf8'));
    const ic = extra.icons[name];
    if (!ic) throw new Error(`Silhouette inconnue dans ${EXTRA} : ${name}`);
    const w = ic.width || extra.width || 512, h = ic.height || extra.height || 512;
    mkdirSync(SRC, { recursive: true });
    writeFileSync(f, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${ic.body}</svg>\n`);
    console.log('silhouette ajoutée :', name);
  }
  return readFileSync(f, 'utf8').replace(/currentColor/g, '#fff');
}

const ids = process.argv.slice(2);
const todo = ids.length ? ids : Object.keys(SCENES);
for (const id of todo) if (!SCENES[id]) throw new Error('Jeu inconnu dans scenes.mjs : ' + id);

// Silhouettes utilisées (en data: URL pour les passer au navigateur) et police des mots (Fredoka, celle de l'appli).
const icons = {};
for (const id of todo) for (const it of SCENES[id]) if (it.k === 'i' && !icons[it.n]) icons[it.n] = 'data:image/svg+xml;base64,' + Buffer.from(iconSvg(it.n)).toString('base64');
const font = 'data:font/woff2;base64,' + readFileSync(join(root, 'fonts/fredoka-700.woff2')).toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<!doctype html><html><body></body></html>');
await page.evaluate(async ({ srcs, font }) => {
  window.IMGS = {};
  await Promise.all(Object.entries(srcs).map(([k, v]) => new Promise((ok, ko) => {
    const im = new Image(512, 512);
    im.onload = () => { window.IMGS[k] = im; ok(); };
    im.onerror = () => ko(new Error('silhouette ' + k));
    im.src = v;
  })));
  const f = new FontFace('Fredoka', `url(${font})`, { weight: '700' });
  document.fonts.add(await f.load());
}, { srcs: icons, font });
// Bonshommes de Dans la foule (élément blob) : on charge leur dessin (js/foule-core.js + js/foule-art.js, code de
// l'appli) dans la page, sans les import/export, pour avoir window.FOULE.drawGuy et palette.
const fouleSrc = ['js/foule-core.js', 'js/foule-art.js'].map((f) => readFileSync(join(root, f), 'utf8')).join('\n')
  .replace(/^import .*$/gm, '').replace(/^export (const|function)/gm, '$1');
await page.addScriptTag({ content: fouleSrc + '\nwindow.FOULE = { drawGuy, palette };' });

const tmp = mkdtempSync(join(tmpdir(), 'ambiance-img-'));
for (const id of todo) {
  for (const [dossier, k] of [['petit', 1], ['grand', FOIS]]) {
    const url = await page.evaluate(draw, { items: SCENES[id], W: W * k, H: H * k });
    mkdirSync(join(tmp, dossier), { recursive: true });
    writeFileSync(join(tmp, dossier, id + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
}
for (const [dossier, out] of [['petit', OUT], ['grand', GRAND]]) {
  mkdirSync(out, { recursive: true });
  const py = spawnSync('python3', ['-I', '-c', PY, join(tmp, dossier), out, ...todo], { encoding: 'utf8' });
  if (py.status !== 0) throw new Error('Compression WebP impossible (pip install pillow) :\n' + (py.stderr || py.error || ''));
}
// Place du dessin dans chaque image (cartes de l'accueil) : js/cadres.js.
const cadres = spawnSync('python3', ['-I', join(root, 'scripts/gen-cadres.py')], { encoding: 'utf8' });
if (cadres.status !== 0) throw new Error('Cadres des images impossibles :\n' + (cadres.stderr || cadres.error || ''));
await browser.close();
rmSync(tmp, { recursive: true, force: true });
const total = todo.reduce((n, id) => n + statSync(join(OUT, id + '.webp')).size, 0);
console.log(`${todo.length} image(s) (${Math.round(total / 1024)} Ko au total).`);

// ---------------------------------------------------------------------------------------------------
// Dessin d'une image (exécuté dans le navigateur), style « autocollant » : chaque élément est une forme
// colorée (dégradé clair → couleur), entourée d'un épais liseré blanc, avec ses détails par-dessus
// (lettre d'une tuile, valeur d'une carte…) et une ombre douce.
function draw({ items, W, H }) {
  const U = W / 300; // une unité du repère 300 × 200
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  const canvas = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const shade = (hex, k) => { // éclaircit (k > 0) ou assombrit (k < 0) une couleur #rrggbb
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k));
    return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
  };
  const text = (x, t, size, dy = 0, font = 'Fredoka') => { x.font = `700 ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, dy); };
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const INK = '#2b1f45';
  const star = (x, cx, cy, r1, r2, n) => { // étoile pleine à n branches
    x.beginPath();
    for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + (k * Math.PI) / n, r = k % 2 ? r2 : r1; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    x.closePath(); x.fill();
  };
  const RANK = [[0, -0.29], [0.07, 0], [0, 0.29]]; // cartes du classement (décalage, hauteur), en fractions de S
  const MEM = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
  const SIMON = [[-0.36, 0.14, 0.11], [-0.12, -0.12, 0.11], [0.13, 0.08, 0.11], [0.37, -0.16, 0.11]]; // x, y, rayon
  const tttLines = (x, S) => {
    x.lineWidth = S * 0.06; x.beginPath();
    for (const p of [-1 / 6, 1 / 6]) { x.moveTo(p * S, -S * 0.48); x.lineTo(p * S, S * 0.48); x.moveTo(-S * 0.48, p * S); x.lineTo(S * 0.48, p * S); }
    x.stroke();
  };
  const tttMarks = (x, S, which) => { // X en diagonale (gagnant), O à côté
    x.lineWidth = S * 0.065;
    const c = S / 3, m = c * 0.28;
    if (which !== 'o') for (const [a, b] of [[-1, -1], [0, 0], [1, 1]]) {
      x.beginPath(); x.moveTo(a * c - m, b * c - m); x.lineTo(a * c + m, b * c + m); x.moveTo(a * c + m, b * c - m); x.lineTo(a * c - m, b * c + m); x.stroke();
    }
    if (which !== 'x') for (const [a, b] of [[1, -1], [-1, 1], [0, 1]]) { x.beginPath(); x.arc(a * c, b * c, m * 1.05, 0, Math.PI * 2); x.stroke(); }
  };
  const hexcells = (it, S, f) => { // cases de la carte de La conquête (it.rows : lettre = couleur, espace = pas de case)
    const rows = it.rows, nc = Math.max(...rows.map((r) => r.length)), h = S / (Math.sqrt(3) * (nc + 0.5)), w = Math.sqrt(3) * h;
    const y0 = -(1.5 * h * (rows.length - 1)) / 2, x0 = -(w * (nc - 0.5)) / 2;
    rows.forEach((row, r) => [...row].forEach((k, q) => { if (k !== ' ') f(x0 + w * (q + (r & 1) / 2), y0 + 1.5 * h * r, h, k); }));
  };
  const hexa = (x, cx, cy, h) => {
    x.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; x.lineTo(cx + Math.cos(a) * h, cy + Math.sin(a) * h); }
    x.closePath(); x.fill();
  };
  const wcells = (it, S, f) => { // cases de la grille du Mot mystère (it.rows : g vert, y jaune, x gris, . vide)
    const rows = it.rows, nc = rows[0].length, c = S / (nc + (nc - 1) * 0.14), step = c * 1.14;
    rows.forEach((row, r) => [...row].forEach((k, q) => f((q - (nc - 1) / 2) * step, (r - (rows.length - 1) / 2) * step, c, k)));
  };

  // shape : la silhouette (dessinée d'une seule couleur) ; detail : ce qui se dessine par-dessus la couleur.
  const KINDS = {
    i: { shape: (x, S, it) => x.drawImage(window.IMGS[it.n], -S / 2, -S / 2, S, S) },
    tile: {
      shape: (x, S) => { rr(x, -S / 2, -S / 2, S, S, S * 0.2); x.fill(); },
      detail: (x, S, it) => { x.fillStyle = it.ink || INK; text(x, it.t, S * 0.66, S * 0.04); },
    },
    card: {
      shape: (x, S) => { rr(x, -S * 0.36, -S / 2, S * 0.72, S, S * 0.09); x.fill(); },
      detail: (x, S, it) => {
        x.fillStyle = it.suit === '♥' || it.suit === '♦' ? '#e0283f' : INK;
        x.font = `700 ${S * 0.17}px Fredoka`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(it.rank, -S * 0.24, -S * 0.37); x.fillText(it.suit, -S * 0.24, -S * 0.22);
        x.font = `700 ${S * 0.48}px Fredoka`; x.fillText(it.suit, 0, S * 0.07);
      },
    },
    ball: {
      shape: (x, S) => { x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill(); },
      detail: (x, S, it) => {
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, S * 0.29, 0, Math.PI * 2); x.fill();
        x.fillStyle = INK; text(x, String(it.t), S * 0.3, S * 0.02);
        const g = x.createRadialGradient(-S * 0.18, -S * 0.2, 0, -S * 0.18, -S * 0.2, S * 0.3);
        g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill();
      },
    },
    word: { shape: (x, S, it) => text(x, it.t, S) },
    wheel: {
      // Roue des gages : 8 parts de couleur et l'aiguille en haut.
      shape: (x, S) => {
        x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(-S * 0.1, -S * 0.6); x.lineTo(S * 0.1, -S * 0.6); x.lineTo(0, -S * 0.36); x.closePath(); x.fill();
      },
      detail: (x, S) => {
        x.fillStyle = '#e0283f'; x.beginPath(); x.moveTo(-S * 0.075, -S * 0.585); x.lineTo(S * 0.075, -S * 0.585); x.lineTo(0, -S * 0.39); x.closePath(); x.fill();
        const cols = ['#ff4d6d', '#ffd23f', '#3a86ff', '#2ec27e', '#ff9f1c', '#9b5de5', '#4cc9f0', '#ff5d8f'];
        for (let k = 0; k < 8; k++) {
          x.fillStyle = cols[k]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, S * 0.44, (k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2); x.closePath(); x.fill();
        }
        x.strokeStyle = '#fff'; x.lineWidth = S * 0.02;
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * S * 0.44, Math.sin(a) * S * 0.44); x.stroke(); }
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, S * 0.1, 0, Math.PI * 2); x.fill();
        x.fillStyle = INK; x.beginPath(); x.arc(0, 0, S * 0.05, 0, Math.PI * 2); x.fill();
      },
    },
    gallows: {
      shape: (x, S) => {
        x.lineWidth = S * 0.085; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(-S * 0.42, S * 0.45); x.lineTo(S * 0.05, S * 0.45);
        x.moveTo(-S * 0.25, S * 0.45); x.lineTo(-S * 0.25, -S * 0.45); x.lineTo(S * 0.22, -S * 0.45); x.lineTo(S * 0.22, -S * 0.3);
        x.moveTo(-S * 0.25, -S * 0.22); x.lineTo(-S * 0.05, -S * 0.45); x.stroke();
      },
      detail: (x, S) => {
        x.strokeStyle = INK; x.lineWidth = S * 0.05; x.lineCap = 'round';
        x.beginPath(); x.arc(S * 0.22, -S * 0.17, S * 0.11, 0, Math.PI * 2); x.stroke();
        x.beginPath(); x.moveTo(S * 0.22, -S * 0.06); x.lineTo(S * 0.22, S * 0.17); x.moveTo(S * 0.22, S * 0.02); x.lineTo(S * 0.1, S * 0.1); x.moveTo(S * 0.22, S * 0.02); x.lineTo(S * 0.34, S * 0.1);
        x.moveTo(S * 0.22, S * 0.17); x.lineTo(S * 0.12, S * 0.3); x.moveTo(S * 0.22, S * 0.17); x.lineTo(S * 0.32, S * 0.3); x.stroke();
      },
    },
    // ---- Dessins propres à un seul jeu (chaque motif ne sert qu'à un jeu : voir tests/unit/images.test.mjs) ----
    slider: { // Le Curseur : glissière froid → chaud (S = largeur), it.v = place du curseur (0…1)
      shape: (x, S, it) => {
        rr(x, -S / 2, -S * 0.07, S, S * 0.14, S * 0.07); x.fill();
        x.beginPath(); x.arc(((it.v ?? 0.7) - 0.5) * S * 0.86, 0, S * 0.12, 0, Math.PI * 2); x.fill();
      },
      detail: (x, S, it) => {
        const g = x.createLinearGradient(-S / 2, 0, S / 2, 0);
        g.addColorStop(0, '#3a86ff'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#ff4d5e');
        x.fillStyle = g; rr(x, -S * 0.485, -S * 0.055, S * 0.97, S * 0.11, S * 0.055); x.fill();
        x.fillStyle = 'rgba(255,255,255,.75)';
        for (let k = 1; k < 10; k++) x.fillRect(-S / 2 + (k * S) / 10 - S * 0.004, -S * 0.025, S * 0.008, S * 0.05);
        const kx = ((it.v ?? 0.7) - 0.5) * S * 0.86;
        x.fillStyle = '#fff'; x.beginPath(); x.arc(kx, 0, S * 0.1, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#ff9f1c'; x.beginPath(); x.arc(kx, 0, S * 0.06, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(kx - S * 0.02, -S * 0.02, S * 0.022, 0, Math.PI * 2); x.fill();
      },
    },
    ranking: { // Dans sa tête : classement 1-2-3 (la 2e carte est en train de glisser)
      shape: (x, S) => { for (const [dx, dy] of RANK) { rr(x, -S * 0.45 + dx * S, dy * S - S * 0.12, S * 0.9, S * 0.24, S * 0.07); x.fill(); } },
      detail: (x, S) => {
        RANK.forEach(([dx, dy], k) => {
          const cx = -S * 0.32 + dx * S, cy = dy * S;
          x.fillStyle = ['#ffc93c', '#b9c4d6', '#e39a5b'][k]; x.beginPath(); x.arc(cx, cy, S * 0.085, 0, Math.PI * 2); x.fill();
          x.fillStyle = INK; x.save(); x.translate(cx, cy); text(x, String(k + 1), S * 0.12, S * 0.008); x.restore();
          x.fillStyle = 'rgba(59,51,88,.28)'; rr(x, cx + S * 0.14, cy - S * 0.045, S * [0.4, 0.3, 0.36][k], S * 0.035, S * 0.02); x.fill();
          rr(x, cx + S * 0.14, cy + S * 0.015, S * [0.24, 0.32, 0.2][k], S * 0.03, S * 0.015); x.fill();
          x.fillStyle = 'rgba(59,51,88,.35)';
          for (let l = -1; l <= 1; l++) { rr(x, cx + S * 0.66, cy + l * S * 0.045 - S * 0.01, S * 0.07, S * 0.02, S * 0.01); x.fill(); }
        });
      },
    },
    timeline: { // Dans l'ordre ! : flèche du temps (S = longueur) et 3 repères
      shape: (x, S) => {
        x.lineWidth = S * 0.045; x.lineCap = 'round'; x.beginPath(); x.moveTo(-S / 2, 0); x.lineTo(S * 0.42, 0); x.stroke();
        x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S * 0.4, -S * 0.065); x.lineTo(S * 0.4, S * 0.065); x.closePath(); x.fill();
        for (const p of [-0.33, 0, 0.33]) { x.beginPath(); x.arc(p * S, 0, S * 0.05, 0, Math.PI * 2); x.fill(); }
      },
      detail: (x, S) => {
        ['#2ec27e', '#ffd23f', '#4cc9f0'].forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.arc((k - 1) * 0.33 * S, 0, S * 0.03, 0, Math.PI * 2); x.fill(); });
      },
    },
    postit: { // Qui suis-je ? : papillon collé sur le front, coin replié
      shape: (x, S) => { x.beginPath(); x.moveTo(-S / 2, -S / 2); x.lineTo(S / 2, -S / 2); x.lineTo(S / 2, S * 0.24); x.lineTo(S * 0.24, S / 2); x.lineTo(-S / 2, S / 2); x.closePath(); x.fill(); },
      detail: (x, S, it) => {
        x.fillStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(S / 2, S * 0.24); x.lineTo(S * 0.24, S / 2); x.lineTo(S * 0.27, S * 0.27); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(-S * 0.2, -S * 0.58, S * 0.4, S * 0.18);
        x.fillStyle = INK; text(x, it.t || '?', S * 0.78, S * 0.02);
      },
    },
    memtiles: { // Memory : 4 cartes, deux retournées qui font la paire
      shape: (x, S) => { for (const [a, b] of MEM) { rr(x, a * S * 0.52 - S * 0.24, b * S * 0.52 - S * 0.24, S * 0.48, S * 0.48, S * 0.09); x.fill(); } },
      detail: (x, S) => {
        MEM.forEach(([a, b], k) => {
          const cx = a * S * 0.52, cy = b * S * 0.52;
          if (k === 0 || k === 3) {
            x.fillStyle = '#fff'; rr(x, cx - S * 0.21, cy - S * 0.21, S * 0.42, S * 0.42, S * 0.07); x.fill();
            x.fillStyle = '#ff4d6d'; star(x, cx, cy + S * 0.01, S * 0.15, S * 0.065, 5);
          } else {
            x.save(); rr(x, cx - S * 0.21, cy - S * 0.21, S * 0.42, S * 0.42, S * 0.07); x.clip();
            x.strokeStyle = 'rgba(255,255,255,.32)'; x.lineWidth = S * 0.035;
            for (let l = -4; l <= 4; l++) { x.beginPath(); x.moveTo(cx + l * S * 0.09 - S * 0.3, cy - S * 0.3); x.lineTo(cx + l * S * 0.09 + S * 0.3, cy + S * 0.3); x.stroke(); }
            x.restore();
            x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, S * 0.09, 0, Math.PI * 2); x.fill();
            x.fillStyle = INK; x.save(); x.translate(cx, cy); text(x, '?', S * 0.13, S * 0.01); x.restore();
          }
        });
      },
    },
    buzzer: { // Le Quiz : gros buzzer rouge, traits de son autour
      shape: (x, S) => {
        rr(x, -S * 0.42, S * 0.06, S * 0.84, S * 0.3, S * 0.08); x.fill();
        x.beginPath(); x.ellipse(0, S * 0.06, S * 0.3, S * 0.32, 0, Math.PI, 0); x.fill();
        rr(x, -S * 0.36, S * 0.0, S * 0.72, S * 0.1, S * 0.04); x.fill();
        x.lineWidth = S * 0.05; x.lineCap = 'round';
        for (const sg of [-1, 1]) for (const [a, r1, r2] of [[-0.35, 0.4, 0.5], [-0.75, 0.4, 0.5], [-1.15, 0.38, 0.47]]) {
          x.beginPath(); x.moveTo(sg * Math.cos(a) * S * r1, Math.sin(a) * S * r1); x.lineTo(sg * Math.cos(a) * S * r2, Math.sin(a) * S * r2); x.stroke();
        }
      },
      detail: (x, S) => {
        const b = x.createLinearGradient(0, S * 0.06, 0, S * 0.36); b.addColorStop(0, '#5a4f86'); b.addColorStop(1, '#2b2346');
        x.fillStyle = b; rr(x, -S * 0.42, S * 0.06, S * 0.84, S * 0.3, S * 0.08); x.fill();
        const d = x.createRadialGradient(-S * 0.1, -S * 0.12, S * 0.02, 0, 0, S * 0.34); d.addColorStop(0, '#ff8a95'); d.addColorStop(1, '#d4142f');
        x.fillStyle = d; x.beginPath(); x.ellipse(0, S * 0.06, S * 0.3, S * 0.32, 0, Math.PI, 0); x.fill();
        x.fillStyle = '#e9e6f5'; rr(x, -S * 0.36, S * 0.0, S * 0.72, S * 0.1, S * 0.04); x.fill();
        x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(-S * 0.12, -S * 0.12, S * 0.07, S * 0.04, -0.6, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(255,255,255,.18)'; rr(x, -S * 0.3, S * 0.2, S * 0.6, S * 0.05, S * 0.025); x.fill();
      },
    },
    stamp: { // Vrai ou faux : coup de tampon (texte dans un cadre)
      shape: (x, S, it) => { x.lineWidth = S * 0.06; rr(x, -S / 2, -S * 0.19, S, S * 0.38, S * 0.06); x.stroke(); text(x, it.t, S * 0.26, S * 0.02); },
    },
    scorecard: { // C'est un 10 mais… : pancarte de juge
      shape: (x, S) => { rr(x, -S * 0.06, 0, S * 0.12, S * 0.5, S * 0.04); x.fill(); rr(x, -S * 0.38, -S * 0.5, S * 0.76, S * 0.6, S * 0.12); x.fill(); },
      detail: (x, S, it) => {
        const h = x.createLinearGradient(-S * 0.06, 0, S * 0.06, 0); h.addColorStop(0, '#d39a62'); h.addColorStop(1, '#9a6535');
        x.fillStyle = h; rr(x, -S * 0.06, S * 0.1, S * 0.12, S * 0.4, S * 0.04); x.fill();
        x.fillStyle = '#fff'; rr(x, -S * 0.31, -S * 0.43, S * 0.62, S * 0.46, S * 0.08); x.fill();
        x.fillStyle = '#e0283f'; x.save(); x.translate(0, -S * 0.2); text(x, it.t, S * 0.38, S * 0.02); x.restore();
      },
    },
    ttt: { // Morpion : grille au feutre, X gagnant en diagonale
      shape: (x, S) => { x.lineCap = 'round'; tttLines(x, S); tttMarks(x, S, 'all'); },
      detail: (x, S) => {
        x.lineCap = 'round';
        x.strokeStyle = '#ff4d5e'; tttMarks(x, S, 'x'); x.strokeStyle = '#3a86ff'; tttMarks(x, S, 'o');
        x.strokeStyle = 'rgba(255,210,63,.95)'; x.lineWidth = S * 0.05; x.beginPath(); x.moveTo(-S * 0.42, -S * 0.42); x.lineTo(S * 0.42, S * 0.42); x.stroke();
      },
    },
    token: { // 4 en ligne : jeton
      shape: (x, S) => { x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill(); },
      detail: (x, S, it) => {
        x.strokeStyle = shade(it.c || '#ff4d5e', -0.22); x.lineWidth = S * 0.07; x.beginPath(); x.arc(0, 0, S * 0.32, 0, Math.PI * 2); x.stroke();
        x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(-S * 0.18, -S * 0.2, S * 0.1, S * 0.06, -0.7, 0, Math.PI * 2); x.fill();
      },
    },
    sheet: { // Petit bac : feuille à carreaux, lettre entourée, colonnes remplies
      shape: (x, S) => { rr(x, -S * 0.4, -S / 2, S * 0.8, S, S * 0.04); x.fill(); },
      detail: (x, S, it) => {
        x.strokeStyle = 'rgba(58,134,255,.35)'; x.lineWidth = S * 0.008;
        for (let y = -S * 0.3; y < S * 0.48; y += S * 0.115) { x.beginPath(); x.moveTo(-S * 0.38, y); x.lineTo(S * 0.38, y); x.stroke(); }
        x.strokeStyle = 'rgba(224,40,63,.55)'; x.lineWidth = S * 0.012; x.beginPath(); x.moveTo(-S * 0.24, -S * 0.48); x.lineTo(-S * 0.24, S * 0.48); x.stroke();
        x.strokeStyle = 'rgba(59,51,88,.45)'; x.lineWidth = S * 0.012;
        for (const cx of [0.02, 0.2]) { x.beginPath(); x.moveTo(cx * S, -S * 0.3); x.lineTo(cx * S, S * 0.46); x.stroke(); }
        x.strokeStyle = '#e0283f'; x.lineWidth = S * 0.025; x.beginPath(); x.arc(-S * 0.31, -S * 0.4, S * 0.075, 0, Math.PI * 2); x.stroke();
        x.fillStyle = INK; x.save(); x.translate(-S * 0.31, -S * 0.4); text(x, it.t, S * 0.1, S * 0.005); x.restore();
        x.fillStyle = 'rgba(59,51,88,.55)'; x.save(); x.translate(-S * 0.05, -S * 0.4); text(x, 'PAYS', S * 0.055); x.restore();
        x.save(); x.translate(S * 0.11, -S * 0.4); text(x, 'FRUIT', S * 0.045); x.restore();
        x.save(); x.translate(S * 0.29, -S * 0.4); text(x, 'MÉTIER', S * 0.04); x.restore();
        x.strokeStyle = '#3a4f9a'; x.lineWidth = S * 0.014; x.lineJoin = 'round';
        for (let r = 0; r < 5; r++) for (const [a, w] of [[-0.2, 0.19], [0.04, 0.13], [0.22, 0.13]]) {
          if ((r + a * 10) % 3 > 1.8) continue;
          const y = -S * 0.24 + r * S * 0.115, x0 = a * S;
          x.beginPath(); x.moveTo(x0, y);
          for (let t = 1; t <= 6; t++) x.lineTo(x0 + (t / 6) * w * S, y - (t % 2 ? S * 0.03 : -S * 0.005));
          x.stroke();
        }
      },
    },
    bubble: { // Le Bon Mot : bulle avec les lettres imposées
      shape: (x, S) => {
        x.beginPath(); x.ellipse(0, 0, S / 2, S * 0.34, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(S * 0.08, S * 0.22); x.lineTo(S * 0.34, S * 0.5); x.lineTo(S * 0.3, S * 0.18); x.closePath(); x.fill();
      },
      detail: (x, S, it) => { x.fillStyle = INK; text(x, it.t, S * 0.34, S * 0.02); },
    },
    blanks: { // Le Pendu : mot à trous écrit à la craie
      shape: (x, S, it) => {
        const t = [...it.t], w = S / t.length;
        t.forEach((ch, k) => {
          const cx = -S / 2 + w * (k + 0.5);
          rr(x, cx - w * 0.36, S * 0.1, w * 0.72, S * 0.06, S * 0.03); x.fill();
          if (ch !== '_') { x.save(); x.translate(cx, -S * 0.07); text(x, ch, w * 0.92); x.restore(); }
        });
      },
    },
    wgrid: { // Le Mot mystère : grille de cases vertes, jaunes et grises (sans lettres)
      shape: (x, S, it) => { wcells(it, S, (cx, cy, c) => { rr(x, cx - c / 2, cy - c / 2, c, c, c * 0.16); x.fill(); }); },
      detail: (x, S, it) => {
        const col = { g: '#2ec27e', y: '#ffc93c', x: '#8d93a8', '.': '#ffffff' };
        wcells(it, S, (cx, cy, c, k) => {
          const g = x.createLinearGradient(cx, cy - c / 2, cx, cy + c / 2); g.addColorStop(0, shade(col[k], 0.25)); g.addColorStop(1, col[k]);
          x.fillStyle = g; rr(x, cx - c / 2, cy - c / 2, c, c, c * 0.16); x.fill();
          if (k === '.') { x.strokeStyle = '#c9cede'; x.lineWidth = c * 0.08; rr(x, cx - c * 0.42, cy - c * 0.42, c * 0.84, c * 0.84, c * 0.13); x.stroke(); }
        });
      },
    },
    hexmap: { // La conquête : carte en hexagones, deux territoires et une traînée qui sort du rose
      shape: (x, S, it) => { hexcells(it, S, (cx, cy, h) => hexa(x, cx, cy, h * 1.03)); },
      detail: (x, S, it) => {
        const col = { a: '#ff4d8d', t: '#ff9ec2', b: '#ffc21f', '.': '#eef1fa' };
        hexcells(it, S, (cx, cy, h, k) => {
          const g = x.createLinearGradient(cx, cy - h, cx, cy + h); g.addColorStop(0, shade(col[k], 0.3)); g.addColorStop(1, col[k]);
          x.fillStyle = g; hexa(x, cx, cy, h * 0.84);
        });
      },
    },
    fusee: { // La Fusée : la même fusée que dans la partie (js/online/fusee.js), dessinée dans un cadre 100 × 150
      parts: [['#ff9f1c', 'M35 110C31 130 42 134 50 149 58 134 69 130 65 110Z'], ['#ffe066', 'M42 110C40 123 46 126 50 135 54 126 60 123 58 110Z'], ['#ff4d5e', 'M29 74 10 101 12 119 34 106ZM71 74 90 101 88 119 66 106Z'],
        ['#ffffff', 'M50 4C73 25 78 62 68 112H32C22 62 27 25 50 4Z'], ['#ff4d5e', 'M50 4C60 13 66 24 69.5 37H30.5C34 24 40 13 50 4Z'], ['#3a86ff', 'M37 60a13 13 0 1 0 26 0a13 13 0 1 0-26 0Z']],
      shape(x, S) { x.save(); x.scale(S / 150, S / 150); x.translate(-50, -75); for (const [, d] of this.parts.slice(0, 4)) x.fill(new Path2D(d)); x.restore(); },
      detail(x, S) {
        x.save(); x.scale(S / 150, S / 150); x.translate(-50, -75); x.lineJoin = 'round'; x.lineWidth = 3.5; x.strokeStyle = '#3b3358';
        this.parts.forEach(([c, d], i) => { const p = new Path2D(d); x.fillStyle = c; x.fill(p); if (i !== 1) x.stroke(p); });
        x.stroke(new Path2D('M32 95H68')); x.restore();
      },
    },
    sausage: { // Slither.io : le personnage saucisse enroulé en S fluide avec ses grands yeux, ses petits pieds et des condiments
      shape: (x, S) => {
        const curve = () => {
          x.beginPath();
          x.moveTo(-0.34 * S, 0.27 * S);
          x.bezierCurveTo(0.05 * S, 0.42 * S, 0.4 * S, 0.24 * S, 0.22 * S, 0.02 * S);
          x.bezierCurveTo(0.05 * S, -0.18 * S, -0.34 * S, -0.02 * S, -0.2 * S, -0.26 * S);
          x.bezierCurveTo(-0.1 * S, -0.4 * S, 0.1 * S, -0.34 * S, 0.24 * S, -0.3 * S);
        };
        x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = S * 0.22; curve(); x.stroke();
        // Petits pieds noirs au bout de la queue + condiments autour.
        x.beginPath(); x.ellipse(-0.44 * S, 0.2 * S, S * 0.055, S * 0.035, -0.35, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(-0.42 * S, 0.31 * S, S * 0.055, S * 0.035, 0.35, 0, Math.PI * 2); x.fill();
        for (const [bx, by, br] of [[0.43, -0.22, 0.058], [0.43, 0.24, 0.052], [-0.36, 0.02, 0.05]]) {
          x.beginPath(); x.arc(bx * S, by * S, br * S, 0, Math.PI * 2); x.fill();
        }
      },
      detail: (x, S) => {
        const curve = () => {
          x.beginPath();
          x.moveTo(-0.34 * S, 0.27 * S);
          x.bezierCurveTo(0.05 * S, 0.42 * S, 0.4 * S, 0.24 * S, 0.22 * S, 0.02 * S);
          x.bezierCurveTo(0.05 * S, -0.18 * S, -0.34 * S, -0.02 * S, -0.2 * S, -0.26 * S);
          x.bezierCurveTo(-0.1 * S, -0.4 * S, 0.1 * S, -0.34 * S, 0.24 * S, -0.3 * S);
        };
        // Petits pieds noirs au bout de la queue.
        x.fillStyle = '#111';
        x.beginPath(); x.ellipse(-0.44 * S, 0.2 * S, S * 0.055, S * 0.035, -0.35, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(-0.42 * S, 0.31 * S, S * 0.055, S * 0.035, 0.35, 0, Math.PI * 2); x.fill();
        // Contour noir épais + corps rouge saucisse + reflet brillant.
        x.lineCap = 'round'; x.lineJoin = 'round';
        x.strokeStyle = '#111'; x.lineWidth = S * 0.22; curve(); x.stroke();
        x.strokeStyle = '#ef4647'; x.lineWidth = S * 0.165; curve(); x.stroke();
        x.save(); x.translate(-S * 0.012, -S * 0.022);
        x.strokeStyle = 'rgba(255,255,255,.26)'; x.lineWidth = S * 0.044; curve(); x.stroke();
        x.restore();
        // Grands yeux cartoon devant (style entier.webp) qui lorgnent les condiments !
        for (const [ex, ey] of [[0.19, -0.32], [0.29, -0.3]]) {
          x.fillStyle = '#111'; x.beginPath(); x.arc(ex * S, ey * S, S * 0.064, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#fff'; x.beginPath(); x.arc(ex * S, ey * S, S * 0.048, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#111'; x.beginPath(); x.arc((ex + 0.02) * S, (ey + 0.008) * S, S * 0.018, 0, Math.PI * 2); x.fill();
        }
        // Condiments colorés (moutarde, olive, cheddar) à manger autour.
        for (const [bx, by, br, c] of [[0.43, -0.22, 0.052, '#ffd23f'], [0.43, 0.24, 0.048, '#6db33f'], [-0.36, 0.02, 0.046, '#ff9f1c']]) {
          x.fillStyle = c; x.strokeStyle = '#111'; x.lineWidth = S * 0.018;
          x.beginPath(); x.arc(bx * S, by * S, br * S, 0, Math.PI * 2); x.fill(); x.stroke();
        }
      },
    },
    dieptank: { // Diep.io : char cyan Triplet qui tire vers un pentagone bleu, un triangle rouge et un carré jaune
      shape: (x, S) => {
        const poly = (cx, cy, r, n, rot) => {
          x.beginPath();
          for (let k = 0; k < n; k++) {
            const a = rot + (k * Math.PI * 2) / n;
            const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
            if (k) x.lineTo(px, py); else x.moveTo(px, py);
          }
          x.closePath(); x.fill();
        };
        // Canons Triplet + corps du char
        x.save(); x.translate(-0.14 * S, 0.06 * S); x.rotate(-0.34);
        x.fillRect(0, -0.145 * S, 0.28 * S, 0.11 * S);
        x.fillRect(0, 0.035 * S, 0.28 * S, 0.11 * S);
        x.fillRect(0, -0.065 * S, 0.34 * S, 0.13 * S);
        x.beginPath(); x.arc(0, 0, 0.195 * S, 0, Math.PI * 2); x.fill();
        x.restore();
        // Balles & polygones autour
        x.beginPath(); x.arc(0.24 * S, -0.07 * S, 0.068 * S, 0, Math.PI * 2); x.fill();
        poly(0.39 * S, -0.22 * S, 0.13 * S, 5, -0.2);
        poly(0.36 * S, 0.2 * S, 0.11 * S, 3, 0.4);
        poly(-0.37 * S, -0.24 * S, 0.1 * S, 4, 0.35);
      },
      detail: (x, S) => {
        const poly = (cx, cy, r, n, rot, fill) => {
          x.beginPath();
          for (let k = 0; k < n; k++) {
            const a = rot + (k * Math.PI * 2) / n;
            const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
            if (k) x.lineTo(px, py); else x.moveTo(px, py);
          }
          x.closePath(); x.fillStyle = fill; x.fill(); x.stroke();
        };
        x.lineJoin = 'round'; x.lineCap = 'round';
        x.strokeStyle = '#3c404a'; x.lineWidth = S * 0.028;
        // Polygones Diep.io : Pentagone bleu, Triangle rouge, Carré jaune
        poly(0.39 * S, -0.22 * S, 0.125 * S, 5, -0.2, '#768dfc');
        poly(0.36 * S, 0.2 * S, 0.105 * S, 3, 0.4, '#fc7677');
        poly(-0.37 * S, -0.24 * S, 0.095 * S, 4, 0.35, '#ffe869');
        // Balle cyan en plein vol
        x.fillStyle = '#00b2e1';
        x.beginPath(); x.arc(0.24 * S, -0.07 * S, 0.062 * S, 0, Math.PI * 2); x.fill(); x.stroke();
        // Char Triplet : 3 canons gris métallique + corps rond cyan
        x.save(); x.translate(-0.14 * S, 0.06 * S); x.rotate(-0.34);
        x.fillStyle = '#999999';
        x.fillRect(0, -0.145 * S, 0.28 * S, 0.11 * S); x.strokeRect(0, -0.145 * S, 0.28 * S, 0.11 * S);
        x.fillRect(0, 0.035 * S, 0.28 * S, 0.11 * S); x.strokeRect(0, 0.035 * S, 0.28 * S, 0.11 * S);
        x.fillRect(0, -0.065 * S, 0.34 * S, 0.13 * S); x.strokeRect(0, -0.065 * S, 0.34 * S, 0.13 * S);
        x.fillStyle = '#00b2e1';
        x.beginPath(); x.arc(0, 0, 0.195 * S, 0, Math.PI * 2); x.fill(); x.stroke();
        x.restore();
      },
    },
    burst: { // Duel de réflexes : explosion de bande dessinée
      shape: (x, S) => star(x, 0, 0, S / 2, S * 0.34, 11),
      detail: (x, S, it) => {
        x.fillStyle = '#ffd23f'; star(x, 0, 0, S * 0.38, S * 0.26, 11);
        x.fillStyle = '#e0283f'; text(x, it.t, S * 0.24, S * 0.02);
      },
    },
    simon: { // La Séquence : 4 boutons allumés l'un après l'autre, le prochain est un mystère
      shape: (x, S) => {
        x.lineWidth = S * 0.05; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); SIMON.forEach(([a, b], k) => (k ? x.lineTo(a * S, b * S) : x.moveTo(a * S, b * S))); x.stroke();
        for (const [a, b, r] of SIMON) { x.beginPath(); x.arc(a * S, b * S, r * S, 0, Math.PI * 2); x.fill(); }
      },
      detail: (x, S) => {
        x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = S * 0.018; x.setLineDash([S * 0.02, S * 0.03]); x.lineCap = 'round';
        x.beginPath(); SIMON.forEach(([a, b], k) => (k ? x.lineTo(a * S, b * S) : x.moveTo(a * S, b * S))); x.stroke(); x.setLineDash([]);
        SIMON.forEach(([a, b, r], k) => {
          const c = ['#ff4d6d', '#2ec27e', '#3a86ff', '#ffffff'][k];
          const g = x.createRadialGradient(a * S - r * S * 0.35, b * S - r * S * 0.35, 0, a * S, b * S, r * S);
          g.addColorStop(0, shade(c, 0.45)); g.addColorStop(1, c);
          x.fillStyle = g; x.beginPath(); x.arc(a * S, b * S, r * S * 0.9, 0, Math.PI * 2); x.fill();
          if (k === 3) { x.fillStyle = INK; x.save(); x.translate(a * S, b * S); text(x, '?', r * S * 1.2, r * S * 0.06); x.restore(); }
        });
      },
    },
    ripples: { // Qui commence ? : ondes autour du doigt posé
      shape: (x, S) => { x.lineWidth = S * 0.05; for (const r of [0.3, 0.44]) { x.beginPath(); x.arc(0, 0, r * S, 0, Math.PI * 2); x.stroke(); } },
    },
    ban: { // Ni oui ni non : panneau d'interdiction avec un mot barré
      shape: (x, S) => { x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill(); },
      detail: (x, S, it) => {
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, S * 0.37, 0, Math.PI * 2); x.fill();
        x.fillStyle = INK; text(x, it.t, S * 0.26, S * 0.02);
        x.save(); x.beginPath(); x.arc(0, 0, S * 0.37, 0, Math.PI * 2); x.clip();
        x.strokeStyle = shade(it.c || '#e0283f', 0.05); x.lineWidth = S * 0.1;
        x.beginPath(); x.moveTo(-S * 0.3, -S * 0.3); x.lineTo(S * 0.3, S * 0.3); x.stroke(); x.restore();
      },
    },
    arrow: { shape: (x, S) => { x.lineJoin = 'round'; x.lineWidth = S * 0.16; x.beginPath(); x.moveTo(0, -S * 0.38); x.lineTo(S * 0.4, S * 0.3); x.lineTo(-S * 0.4, S * 0.3); x.closePath(); x.fill(); x.stroke(); } },
    arcs: {
      shape: (x, S) => {
        x.lineWidth = S * 0.05; x.lineCap = 'round';
        for (const [a0, a1, r] of [[-2.6, -1.7, 0.46], [0.5, 1.4, 0.46], [-2.4, -1.95, 0.56], [0.7, 1.15, 0.56]]) { x.beginPath(); x.arc(0, 0, S * r, a0, a1); x.stroke(); }
      },
    },
    pollbar: { // La majorité : deux cartes de choix au-dessus d'une barre bicolore qui bascule vers la majorité
      shape: (x, S) => {
        // Deux petites cartes en haut + grande barre bicolore en bas
        x.save(); x.translate(-S * 0.24, -S * 0.16); x.rotate(-0.08);
        rr(x, -S * 0.21, -S * 0.15, S * 0.42, S * 0.3, S * 0.08); x.fill(); x.restore();
        x.save(); x.translate(S * 0.24, -S * 0.15); x.rotate(0.08);
        rr(x, -S * 0.21, -S * 0.15, S * 0.42, S * 0.3, S * 0.08); x.fill(); x.restore();
        rr(x, -S * 0.48, S * 0.08, S * 0.96, S * 0.26, S * 0.13); x.fill();
        x.beginPath(); x.arc(S * 0.125, S * 0.21, S * 0.115, 0, Math.PI * 2); x.fill();
      },
      detail: (x, S) => {
        const pink = '#ff4d79', blue = '#2ec5ff', gold = '#ffd23f';
        // Carte gauche (rose, majoritaire)
        x.save(); x.translate(-S * 0.24, -S * 0.16); x.rotate(-0.08);
        const gA = x.createLinearGradient(0, -S * 0.15, 0, S * 0.15);
        gA.addColorStop(0, shade(pink, 0.28)); gA.addColorStop(1, pink);
        x.fillStyle = gA; rr(x, -S * 0.2, -S * 0.14, S * 0.4, S * 0.28, S * 0.07); x.fill();
        x.fillStyle = '#fff'; text(x, 'A', S * 0.17, S * 0.01);
        x.fillStyle = gold; star(x, S * 0.13, -S * 0.08, S * 0.055, S * 0.025, 5);
        x.restore();
        // Carte droite (cyan, minoritaire)
        x.save(); x.translate(S * 0.24, -S * 0.15); x.rotate(0.08);
        const gB = x.createLinearGradient(0, -S * 0.15, 0, S * 0.15);
        gB.addColorStop(0, shade(blue, 0.28)); gB.addColorStop(1, blue);
        x.fillStyle = gB; rr(x, -S * 0.2, -S * 0.14, S * 0.4, S * 0.28, S * 0.07); x.fill();
        x.fillStyle = '#fff'; text(x, 'B', S * 0.17, S * 0.01);
        x.restore();
        // Grande barre bicolore 64 % / 36 %
        x.save();
        rr(x, -S * 0.46, S * 0.1, S * 0.92, S * 0.22, S * 0.11); x.clip();
        const split = -S * 0.46 + S * 0.92 * 0.635;
        const g1 = x.createLinearGradient(0, S * 0.1, 0, S * 0.32);
        g1.addColorStop(0, shade(pink, 0.25)); g1.addColorStop(1, pink);
        x.fillStyle = g1; x.fillRect(-S * 0.46, S * 0.1, split + S * 0.46, S * 0.22);
        const g2 = x.createLinearGradient(0, S * 0.1, 0, S * 0.32);
        g2.addColorStop(0, shade(blue, 0.25)); g2.addColorStop(1, blue);
        x.fillStyle = g2; x.fillRect(split, S * 0.1, S * 0.46 - split, S * 0.22);
        x.restore();
        // Pourcentages lisibles dans la barre, bien dégagés du curseur
        x.fillStyle = '#fff';
        x.save(); x.translate(-S * 0.19, S * 0.214); text(x, '64%', S * 0.12, 0); x.restore();
        x.save(); x.translate(S * 0.325, S * 0.214); text(x, '36%', S * 0.1, 0); x.restore();
        // Curseur blanc avec contour au point de bascule
        x.fillStyle = '#fff'; x.strokeStyle = INK; x.lineWidth = S * 0.022;
        x.beginPath(); x.arc(S * 0.125, S * 0.21, S * 0.092, 0, Math.PI * 2); x.fill(); x.stroke();
        x.fillStyle = gold; star(x, S * 0.125, S * 0.21, S * 0.058, S * 0.027, 5);
    unofan: { // UNO : éventail de 3 vraies cartes UNO (Bleu +2, Vert 7, et dos noir/ovale rouge UNO devant)
      shape: (x, S) => {
        const w = S * 0.48, h = S * 0.72, r = S * 0.06;
        for (const [dx, dy, ang] of [[-0.26, 0.04, -0.34], [0.26, 0.04, 0.34], [0, -0.04, 0]]) {
          x.save(); x.translate(dx * S, dy * S); x.rotate(ang);
          rr(x, -w / 2, -h / 2, w, h, r); x.fill();
          x.restore();
        }
      },
      detail: (x, S) => {
        const w = S * 0.48, h = S * 0.72, r = S * 0.06, pad = S * 0.032;
        const carte = (dx, dy, ang, bg, drawInside) => {
          x.save();
          x.translate(dx * S, dy * S);
          x.rotate(ang);
          x.shadowColor = 'rgba(20, 8, 45, .32)'; x.shadowBlur = S * 0.04; x.shadowOffsetY = S * 0.02;
          rr(x, -w / 2, -h / 2, w, h, r); x.fillStyle = '#ffffff'; x.fill();
          x.shadowColor = 'transparent';
          x.strokeStyle = '#18181d'; x.lineWidth = S * 0.014; x.stroke();
          rr(x, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2, r * 0.65);
          x.fillStyle = bg; x.fill();
          drawInside();
          x.restore();
        };
        const ovale = (col) => {
          x.save(); x.rotate(Math.PI / 6);
          x.beginPath(); x.ellipse(0, 0, w * 0.35, h * 0.37, 0, 0, Math.PI * 2);
          x.fillStyle = col; x.fill(); x.restore();
        };
        // Carte gauche : +2 Bleu
        carte(-0.26, 0.04, -0.34, '#0956BF', () => {
          ovale('#ffffff');
          for (const [mx, my] of [[-0.08, 0.04], [0.02, -0.05]]) {
            x.save(); x.translate(mx * S, my * S); x.transform(1, 0, -0.2, 1, 0, 0);
            rr(x, -S * 0.05, -S * 0.08, S * 0.13, S * 0.19, S * 0.02);
            x.fillStyle = '#ffffff'; x.fill(); x.strokeStyle = '#18181d'; x.lineWidth = S * 0.012; x.stroke();
            rr(x, -S * 0.034, -S * 0.062, S * 0.098, S * 0.154, S * 0.012);
            x.fillStyle = '#0956BF'; x.fill();
            x.restore();
          }
          x.fillStyle = '#ffffff'; x.strokeStyle = '#18181d'; x.lineWidth = S * 0.016;
          x.font = `700 ${S * 0.1}px Fredoka`; x.textAlign = 'left'; x.textBaseline = 'top';
          x.strokeText('+2', -w / 2 + pad * 1.4, -h / 2 + pad * 1.3);
          x.fillText('+2', -w / 2 + pad * 1.4, -h / 2 + pad * 1.3);
        });
        // Carte droite : 7 Vert
        carte(0.26, 0.04, 0.34, '#379711', () => {
          ovale('#ffffff');
          x.save(); x.transform(1, 0, -0.16, 1, 0, 0);
          x.font = `700 ${S * 0.34}px Fredoka`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillStyle = '#18181d'; x.fillText('7', S * 0.02, S * 0.028);
          x.strokeStyle = '#18181d'; x.lineWidth = S * 0.026; x.strokeText('7', 0, S * 0.01);
          x.fillStyle = '#379711'; x.fillText('7', 0, S * 0.01);
          x.restore();
          x.fillStyle = '#ffffff'; x.strokeStyle = '#18181d'; x.lineWidth = S * 0.016;
          x.font = `700 ${S * 0.11}px Fredoka`; x.textAlign = 'left'; x.textBaseline = 'top';
          x.strokeText('7', -w / 2 + pad * 1.5, -h / 2 + pad * 1.2);
          x.fillText('7', -w / 2 + pad * 1.5, -h / 2 + pad * 1.2);
        });
        // Carte centrale devant : dos UNO iconique (noir, ovale rouge, logo UNO doré 3D)
        carte(0, -0.04, 0, '#18181D', () => {
          ovale('#D72600');
          x.save(); x.rotate(-0.36); x.transform(1, 0, -0.15, 1, 0, 0);
          x.font = `700 ${S * 0.165}px Fredoka`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillStyle = '#18181d'; x.strokeStyle = '#18181d'; x.lineWidth = S * 0.04; x.lineJoin = 'round';
          x.strokeText('UNO', S * 0.016, S * 0.022);
          x.strokeStyle = '#18181d'; x.lineWidth = S * 0.022; x.strokeText('UNO', 0, 0);
          x.fillStyle = '#F8D616'; x.fillText('UNO', 0, 0);
          x.restore();
        });
      },
    },
  };
  // Bonhomme de Dans la foule : pose (stand, walk, push, down), humeur des yeux, côté (f), couleur (pal).
  const guyPose = (it) => {
    const f = it.f ? -1 : 1, mood = it.mood || 'open';
    if (it.pose === 'push') return { push: 1, f, mood: 'angry', lookX: f * 0.8, lookY: 0.3, lean: 0.05 * f };
    if (it.pose === 'down') return { fall: it.fall ?? 0.55, fallDir: f, flail: 0.8, t: 0.3, mood: 'ko', lookY: 0.4 };
    if (it.pose === 'walk') return { sp: 1, ph: 1.1, dirX: f, lookX: f * 0.8, lookY: 0.2, lean: 0.08 * f, mood };
    return { mood, lookX: it.look || 0, lookY: 0.4 };
  };
  const guy = (x, S, it, pal) => {
    x.save(); x.scale(S / 100, S / 100); x.translate(0, 48);
    if (it.f) x.scale(-1, 1); // le miroir est fait ici (la pose garde son côté)
    window.FOULE.drawGuy(x, pal, { ...guyPose(it), f: 1, fallDir: 1 });
    x.restore();
  };
  KINDS.blob = {
    shape: (x, S, it) => { const k = '#000'; guy(x, S, it, { head: k, body: k, arm: k, armR: k, leg: k, legR: k, line: k }); },
    detail: (x, S, it) => guy(x, S, it, window.FOULE.palette(x, it.pal || 0)),
  };
  const DEF = { tile: '#ffd23f', card: '#ffffff', wheel: '#ffffff', gallows: '#b07a45', arcs: '#4cc9f0' };

  for (const it of items) {
    const K = KINDS[it.k];
    const S = it.s * U;
    const n = Math.ceil(S * (it.k === 'word' ? Math.max(2.2, String(it.t).length * 0.8 + 0.8) : 2.2));
    const half = (c) => { const x = c.getContext('2d'); x.translate(n / 2, n / 2); return x; };
    // 1. Silhouette (masque).
    const mask = canvas(n); const mx = half(mask); mx.fillStyle = mx.strokeStyle = '#000'; K.shape(mx, S, it);
    // 2. Liseré blanc : la silhouette élargie dans toutes les directions.
    const out = canvas(n); const ox = out.getContext('2d');
    const r = it.edge === 0 ? 0 : Math.max(2, S * (it.edge || 0.045));
    const tours = W > 540 ? 180 : 28; // en grand, 28 copies laissaient un bord en dents de scie
    for (let k = 0; k < tours && r; k++) { const a = (k / tours) * Math.PI * 2; ox.drawImage(mask, Math.cos(a) * r, Math.sin(a) * r); }
    ox.globalCompositeOperation = 'source-in'; ox.fillStyle = '#fff'; ox.fillRect(0, 0, n, n);
    // 3. Couleur : dégradé de la couleur éclaircie (en haut à gauche) à la couleur, un peu assombrie en bas.
    const col = it.c || DEF[it.k] || '#ffffff';
    const fill = canvas(n); const fx = fill.getContext('2d');
    fx.drawImage(mask, 0, 0); fx.globalCompositeOperation = 'source-in';
    const gr = fx.createLinearGradient(n / 2 - S / 2, n / 2 - S / 2, n / 2 + S / 2, n / 2 + S / 2);
    gr.addColorStop(0, shade(col, 0.38)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.14));
    fx.fillStyle = gr; fx.fillRect(0, 0, n, n);
    // 4. Assemblage + détails.
    const L = canvas(n); const lx = L.getContext('2d');
    lx.drawImage(out, 0, 0); lx.drawImage(fill, 0, 0);
    if (K.detail) { const dx = half(L); K.detail(dx, S, it); }
    // 5. Pose sur l'image, avec rotation et ombre douce.
    ctx.save();
    ctx.translate(it.x * U, it.y * U);
    ctx.rotate((it.r * Math.PI) / 180);
    if (it.f) ctx.scale(-1, 1);
    ctx.globalAlpha = it.o ?? 1;
    ctx.shadowColor = 'rgba(30, 8, 70, .32)';
    ctx.shadowBlur = S * 0.09;
    ctx.shadowOffsetY = S * 0.045;
    ctx.drawImage(L, -n / 2, -n / 2);
    ctx.restore();
  }
  return cv.toDataURL('image/png');
}
