// Icônes de l'interface, à la place des emojis. Table emoji → icône dans icons-emoji.js, dessins dans icons-data.js (générés par
// scripts/gen-icons.mjs d'après la table scripts/icons-map.mjs : Phosphor Icons, MIT, et game-icons.net, CC BY 3.0).
// Les textes de l'interface gardent leurs emojis dans le code (« 🎯 Au tour de Bob ») : h(), append(),
// replaceChildren() (js/ui.js) et setText() les remplacent par l'icône correspondante au moment de l'affichage.
import { EMOJI, PREMIERES } from './icons-emoji.js';

// Les dessins de toutes les icônes (icons-data.js, ~140 Ko) ne retardent pas l'accueil : seules celles du premier
// écran (PREMIERES) sont livrées tout de suite, le reste se charge en fond dès le démarrage. Une icône demandée avant
// la fin du chargement est créée vide (même taille) et dessinée dès que les dessins arrivent.
let ICONS = PREMIERES;
let attente = []; // [élément svg, nom] des icônes créées avant le chargement
/** Promesse résolue quand tous les dessins sont chargés. */
export const iconsReady = import('./icons-data.js').then((m) => {
  ICONS = { ...PREMIERES, ...m.ICONS };
  for (const [t, name] of attente) dessiner(t, ICONS[name]);
  attente = null;
}, (e) => { console.warn('Icônes', e); attente = null; });

function dessiner(t, d) {
  t.setAttribute('viewBox', `0 0 ${d ? d[0] : 256} ${d ? d[0] : 256}`);
  if (d) t.innerHTML = d[1];
}

const SVG = 'http://www.w3.org/2000/svg';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Les emojis connus, les plus longs d'abord (« 🕵️‍♀️ » avant « 🕵 »), suivis ou non du sélecteur FE0F.
const RE = new RegExp('(?:' + Object.keys(EMOJI).sort((a, b) => b.length - a.length).map(esc).join('|') + ')️?', 'gu');
const norm = (e) => (EMOJI[e] ? e : e.replace(/️$/, ''));

/** Conteneurs dont les emojis font partie du jeu (Émojis mystères, Memory, Chifoumi…) : jamais remplacés. */
export const KEEP = '.keep-emo, .emoji-big, .mc-front, .chi-hand, .chi-btn, .chi-arena, select, option, textarea, input';
export const KEEP_CLASS = /(^|\s)(keep-emo|emoji-big|mc-front|chi-hand|chi-btn|chi-arena)(\s|$)/;

const cache = new Map();
/** Icône SVG (taille 1em, couleur du texte) : icon('trophy'), icon('circle', '#ff4d6d'), icon('heart|regular'). */
export function icon(name, color = null, cls = '') {
  const key = name + '#' + (color || '') + cls;
  let t = cache.get(key);
  if (!t) {
    const d = ICONS[name];
    t = document.createElementNS(SVG, 'svg');
    t.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    t.setAttribute('aria-hidden', 'true');
    t.setAttribute('fill', 'currentColor');
    if (color) t.style.color = color;
    dessiner(t, d);
    if (!d && attente) { attente.push([t, name]); return t; } // pas encore chargée : dessinée à l'arrivée, pas gardée en cache
    cache.set(key, t);
  }
  return t.cloneNode(true);
}

/** Le texte contient-il un emoji qui a son icône ? */
export function hasEmoji(s) { RE.lastIndex = 0; return RE.test(s); }

/** Découpe un texte en morceaux de texte et icônes (nœuds DOM). */
export function emojiNodes(s) {
  const out = [];
  let last = 0;
  RE.lastIndex = 0;
  for (let m; (m = RE.exec(s));) {
    if (m.index > last) out.push(document.createTextNode(s.slice(last, m.index)));
    const [name, color] = EMOJI[norm(m[0])].split('#');
    out.push(icon(name, color ? '#' + color : null));
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(document.createTextNode(s.slice(last)));
  return out;
}
