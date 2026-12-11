// Génère l'image d'aperçu des liens partagés (WhatsApp, Messenger, Discord, X…) : partage/apercu.jpg, 1200 × 630.
// Dessinée dans Chromium (Playwright) avec la police Fredoka, les couleurs de l'accueil et 6 images de jeux.
// À relancer si le logo, les couleurs ou le nombre de jeux changent :
//   node scripts/gen-partage.mjs
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../js/games/index.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b64 = (p) => readFileSync(join(root, p)).toString('base64');

// Jeux montrés en éventail (de gauche à droite), avec leur inclinaison et leur position.
const CHOIX = [
  { id: 'dessin', x: 668, y: 96, r: -9 },
  { id: 'quiz', x: 924, y: 60, r: 6 },
  { id: 'tupreferes', x: 648, y: 262, r: 4 },
  { id: 'loup', x: 912, y: 238, r: -5 },
  { id: 'bonmot', x: 672, y: 426, r: -3 },
  { id: 'punchlines', x: 930, y: 404, r: 8 },
];

// Dans l'ordre inverse : les cases du haut passent devant, leur nom n'est pas caché par la case du dessous.
const tuiles = [...CHOIX].reverse().map(({ id, x, y, r }) => {
  const g = GAMES.find((j) => j.id === id);
  const [c1, c2] = g.colors;
  return `<div class="t" style="left:${x}px;top:${y}px;transform:rotate(${r}deg);background:linear-gradient(150deg,${c1},${c2})">
    <img src="data:image/webp;base64,${b64(`img/jeux/${id}.webp`)}"><span>${g.name}</span></div>`;
}).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Fredoka; font-weight: 700; src: url(data:font/woff2;base64,${b64('fonts/fredoka-700.woff2')}) format('woff2'); }
@font-face { font-family: Fredoka; font-weight: 600; src: url(data:font/woff2;base64,${b64('fonts/fredoka-600.woff2')}) format('woff2'); }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; font-family: Fredoka, sans-serif; color: #fff;
  background:
    radial-gradient(900px 600px at 0% 0%, rgba(124, 92, 255, .9), transparent 60%),
    radial-gradient(800px 600px at 100% 10%, rgba(255, 77, 141, .75), transparent 55%),
    radial-gradient(900px 700px at 50% 115%, rgba(46, 197, 255, .55), transparent 60%),
    linear-gradient(160deg, #5a3cc0, #8a3aae 55%, #3d50c4); }
.icone { position: absolute; left: 72px; top: 70px; width: 104px; height: 104px; filter: drop-shadow(0 6px 10px rgba(28, 8, 64, .3)); }
h1 { position: absolute; left: 66px; top: 178px; margin: 0; font-size: 112px; line-height: 1; letter-spacing: -.01em;
  background: linear-gradient(90deg, #ffd166, #ff4d8d 45%, #c9b6ff); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 4px 0 rgba(28, 8, 64, .5)) drop-shadow(0 3px 0 rgba(28, 8, 64, .4)); }
.sous { position: absolute; left: 74px; top: 322px; width: 500px; font-weight: 600; font-size: 40px; line-height: 1.15; }
.pied { position: absolute; left: 74px; top: 448px; width: 480px; font-weight: 600; font-size: 25px; line-height: 1.35; color: #ece6ff; }
.adr { position: absolute; left: 74px; bottom: 46px; font-weight: 600; font-size: 24px; color: #fff; opacity: .85; }
.t { position: absolute; width: 246px; height: 164px; border-radius: 22px; overflow: hidden;
  box-shadow: 0 0 0 4px rgba(255, 255, 255, .85), 0 14px 26px rgba(28, 8, 64, .35); }
.t img { position: absolute; inset: 0; width: 100%; height: 100%; }
.t::after { content: ''; position: absolute; inset: 0; background: linear-gradient(transparent 55%, rgba(20, 6, 50, .45)); }
.t span { position: absolute; left: 14px; bottom: 10px; right: 14px; z-index: 1; font-weight: 700; font-size: 22px; line-height: 1.05;
  text-shadow: 0 2px 4px rgba(20, 6, 50, .5); }
</style></head><body>
<img class="icone" src="data:image/svg+xml;base64,${b64('icons/icon.svg')}">
<h1>Ambiance</h1>
<div class="sous">${GAMES.length} jeux de soirée sur ton téléphone</div>
<div class="pied">Tous jouables en ligne, chacun sur son téléphone, ou sur la télé.</div>
<div class="adr">ambiance.cheff.ch</div>
${tuiles}
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
mkdirSync(join(root, 'partage'), { recursive: true });
const out = join(root, 'partage/apercu.jpg');
await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
await browser.close();
console.log('Écrit :', out);
