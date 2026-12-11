// Génère js/icons-emoji.js (table emoji → icône + icônes de l'accueil) et js/icons-data.js : le dessin des icônes de l'interface, d'après la table scripts/icons-map.mjs.
// Sources (images seulement, aucun code exécuté), à récupérer puis passer en variables d'environnement :
//   mkdir -p /tmp/ph /tmp/gi
//   curl -sL https://registry.npmjs.org/@phosphor-icons/core/-/core-2.1.1.tgz | tar xz -C /tmp/ph
//   curl -sL https://registry.npmjs.org/@iconify-json/game-icons/-/game-icons-1.2.4.tgz | tar xz -C /tmp/gi
//   PHOSPHOR_DIR=/tmp/ph/package/assets ICONS_JSON=/tmp/gi/package/icons.json node scripts/gen-icons.mjs
// Phosphor Icons : licence MIT. game-icons.net : licence CC BY 3.0 (crédits dans les réglages et le README).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP } from './icons-map.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PH = process.env.PHOSPHOR_DIR, GI = process.env.ICONS_JSON;
if (!PH || !GI) throw new Error('PHOSPHOR_DIR et ICONS_JSON sont nécessaires (voir en tête du script).');
const gi = JSON.parse(readFileSync(GI, 'utf8'));
// Icônes toujours disponibles (utilisées directement par le code : icon('nom')), en plus de celles de la table.
const EXTRA = ['star', 'star|regular', 'gear-six', 'arrow-left', 'x', 'magnifying-glass', 'user', 'users', 'shuffle', 'corners-out', 'plus', 'minus',
  'check', 'sparkle', 'seal', 'cards', 'globe', 'television-simple', 'device-mobile', 'dice-five', 'crown-simple', 'heart', 'heart|regular', 'play',
  // Planche à dessin (js/canvas.js) et réactions du Téléphone dessiné.
  'pencil-simple', 'eraser', 'paint-bucket', 'eyedropper', 'shapes', 'hand', 'arrow-u-up-left', 'arrow-u-up-right', 'pen-nib',
  'paint-brush-broad', 'spray-bottle', 'lightning', 'line-segment', 'rectangle', 'circle', 'circle-dashed', 'magnifying-glass-minus',
  'magnifying-glass-plus', 'arrows-in-simple', 'flip-horizontal', 'trash', 'corners-in', 'corners-out', 'smiley', 'fire', 'hands-clapping',
  'smiley-x-eyes', 'skull'];

const names = new Set([...Object.values(MAP).map((v) => v.split('#')[0]), ...EXTRA]);
const out = {};
for (const n of [...names].sort()) {
  if (n.startsWith('gi:')) {
    const ic = gi.icons[n.slice(3)];
    if (!ic) throw new Error('game-icons : ' + n);
    out[n] = [ic.width || gi.width || 512, ic.body.replace(/ fill="currentColor"/g, '')];
  } else {
    const [base, w = 'fill'] = n.split('|');
    const svg = readFileSync(join(PH, w, `${base}${w === 'regular' ? '' : '-' + w}.svg`), 'utf8');
    out[n] = [256, svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')).replace(/\s+fill="currentColor"/g, '')];
  }
}
// Icônes du premier écran (accueil, bandeaux de reprise et d'installation) : livrées avec la table des emojis
// (js/icons-emoji.js), pour que l'accueil s'affiche avec ses icônes sans attendre js/icons-data.js (chargé ensuite).
const PREMIERES = ['arrow-fat-up', 'chat-circle-slash', 'confetti', 'device-mobile', 'gear-six', 'repeat', 'plug', 'game-controller', 'x', 'sparkle'];
const premieres = {}, reste = {};
for (const [k, v] of Object.entries(out)) (PREMIERES.includes(k) ? premieres : reste)[k] = v;
const HEAD = `// Généré par scripts/gen-icons.mjs d'après scripts/icons-map.mjs : ne pas modifier à la main.
// Phosphor Icons (MIT) ; noms « gi:… » : game-icons.net (CC BY 3.0). Dessin = [taille du repère, contenu SVG].
`;
const emo = `${HEAD}// Emoji → icône (« nom#couleur » pour une icône colorée).
export const EMOJI = ${JSON.stringify(MAP)};
// Dessins des icônes du premier écran (les autres sont dans icons-data.js, chargé à la demande par js/icons.js).
export const PREMIERES = ${JSON.stringify(premieres)};
`;
const data = `${HEAD}// Dessins de toutes les icônes, sauf celles du premier écran (PREMIERES de icons-emoji.js).
export const ICONS = ${JSON.stringify(reste)};
`;
writeFileSync(join(root, 'js/icons-emoji.js'), emo);
writeFileSync(join(root, 'js/icons-data.js'), data);
console.log(`js/icons-emoji.js : ${Object.keys(MAP).length} emojis, ${Object.keys(premieres).length} icônes, ${Math.round(emo.length / 1024)} Ko`);
console.log(`js/icons-data.js : ${Object.keys(reste).length} icônes, ${Math.round(data.length / 1024)} Ko`);
