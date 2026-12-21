// Images des jeux (cases de l'accueil) : une composition dans scripts/images/scenes.mjs et une image
// img/jeux/<id>.webp pour chaque jeu du catalogue, au bon format, et toutes les silhouettes utilisées présentes.
// Sans navigateur. Un jeu ajouté sans image → node scripts/gen-images.mjs <id> (voir l'en-tête du script).
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

const ROOT = new URL('../../', import.meta.url);
const { GAMES } = await import('../../js/games/index.js');
const { SCENES } = await import('../../scripts/images/scenes.mjs');
const ids = GAMES.map((g) => g.id);

const noScene = ids.filter((id) => !SCENES[id]);
check(!noScene.length, `chaque jeu a sa composition dans scenes.mjs (${ids.length} jeux)`, noScene);
const extra = Object.keys(SCENES).filter((id) => !ids.includes(id));
check(!extra.length, 'aucune composition pour un jeu qui n\'existe plus', extra);

// Format WebP : en-tête RIFF/WEBP, puis bloc VP8X avec la taille du canevas (24 bits, moins 1).
function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP' || buf.toString('ascii', 12, 16) !== 'VP8X') return null;
  return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3), !!(buf[20] & 0x10)];
}
const bad = [];
let total = 0;
for (const id of ids) {
  const f = new URL(`img/jeux/${id}.webp`, ROOT);
  if (!existsSync(f)) { bad.push(id + ' : manquante'); continue; }
  const buf = readFileSync(f);
  total += buf.length;
  const sz = webpSize(buf);
  if (!sz || sz[0] !== 540 || sz[1] !== 360 || !sz[2]) bad.push(`${id} : ${sz ? sz.join('×') : 'pas un WebP transparent'}`);
}
check(!bad.length, 'chaque jeu a son image img/jeux/<id>.webp (WebP transparent 540 × 360)', bad);
check(total < 1.5 * 1024 * 1024, `poids total des images raisonnable (${Math.round(total / 1024)} Ko)`);
const grandes = ids.filter((id) => { try { const z = webpSize(readFileSync(new URL(`img/grand/${id}.webp`, ROOT))); return !z || z[0] !== 1620 || z[1] !== 1080; } catch { return true; } });
check(!grandes.length && readdirSync(new URL('img/grand/', ROOT)).length === ids.length, 'chaque jeu a sa grande image img/grand/<id>.webp (1620 × 1080), aucune en trop', grandes);
const orphans = readdirSync(new URL('img/jeux/', ROOT)).filter((f) => f.endsWith('.webp') && !ids.includes(f.slice(0, -5)));
check(!orphans.length, 'aucune image en trop dans img/jeux/', orphans);

// Toutes les silhouettes des compositions sont dans scripts/images/icons/ (sinon le générateur échoue), avec leurs crédits.
const have = new Set(readdirSync(new URL('scripts/images/icons/', ROOT)));
const missing = [];
for (const [id, items] of Object.entries(SCENES)) for (const it of items) if (it.k === 'i' && !have.has(it.n + '.svg')) missing.push(`${id} : ${it.n}`);
check(!missing.length, 'toutes les silhouettes des compositions sont dans scripts/images/icons/', missing);
// Chaque jeu a son propre dessin (demande de l'utilisateur : « trop de designs qui se répètent ») : une silhouette
// (i('nom')) ou un dessin de gen-images.mjs (tuile, carte, roue…) ne sert qu'à un seul jeu.
const owner = new Map(), shared = [];
for (const [id, items] of Object.entries(SCENES)) {
  for (const motif of new Set(items.map((it) => (it.k === 'i' ? it.n : it.k)))) {
    if (owner.has(motif)) shared.push(`${motif} : ${owner.get(motif)} et ${id}`); else owner.set(motif, id);
  }
}
check(!shared.length, `aucun dessin repris d'un jeu à l'autre (${owner.size} motifs pour ${ids.length} jeux)`, shared);
const used = new Set([...owner.keys()].map((m) => m + '.svg'));
const unused = [...have].filter((f) => f.endsWith('.svg') && !used.has(f));
check(!unused.length, 'aucune silhouette inutilisée dans scripts/images/icons/', unused);
check(have.has('CREDITS.md'), 'crédits des silhouettes game-icons.net (CC BY 3.0) présents');
check(existsSync(new URL('scripts/images/emoji/LICENSE', ROOT)), 'licence de l\'emoji Fluent de la main du 4 en ligne (MIT) présente');
// Icônes de l'interface : chaque emoji de la table a son dessin.
const { EMOJI, PREMIERES } = await import('../../js/icons-emoji.js');
const ICONS = { ...PREMIERES, ...(await import('../../js/icons-data.js')).ICONS };
const noIcon = Object.entries(EMOJI).filter(([, v]) => !ICONS[v.split('#')[0]]).map(([k]) => k);
check(!noIcon.length && Object.keys(EMOJI).length > 300, `icônes de l'interface : ${Object.keys(EMOJI).length} emojis remplacés, chacun a son dessin`, noIcon);
// Place du dessin dans chaque image (js/cadres.js, généré par scripts/gen-cadres.py) : l'accueil centre et agrandit le jeu avec.
const { CADRES } = await import('../../js/cadres.js');
const sansCadre = GAMES.filter((g) => { const c = CADRES[g.id]; return !c || c[0] < 0 || c[1] < 0 || c[2] < 100 || c[3] < 80 || c[0] + c[2] > 540 || c[1] + c[3] > 360; }).map((g) => g.id);
check(!sansCadre.length && Object.keys(CADRES).length === GAMES.length, 'chaque jeu a son cadre (js/cadres.js), aucun en trop', sansCadre);
// Titres de l'accueil en Fredoka : la police et sa licence.
check(['fonts/fredoka-700.woff2', 'fonts/fredoka-600.woff2', 'fonts/OFL.txt'].every((f) => existsSync(new URL(f, ROOT))), 'police Fredoka (titres des modes) et sa licence OFL présentes');
done();
