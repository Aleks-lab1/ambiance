// Slither.io : menu d'accueil à nous (pendant du menu de Diep.io), partagé entre Local (#/slither) et le salon
// Online / TV Mode (fiche du jeu). Une vraie partie de bots tourne sur la nappe en fond, le titre est écrit en ketchup
// qui coule, la saucisse du joueur attend sur son assiette. Les boutons (Jouer, Lancer, Voter, Options…) viennent de
// l'écran qui l'ouvre (`centerSlot`, `subSlot`).
import { h, setText } from './ui.js';
import { sfx, buzz } from './sfx.js';
import { rulesInfo } from './common.js';
import { creerPerso, lirePerso } from './perso.js';
import { creerMonde, pas, BOTS_PERSO } from './slither-core.js';
import { creerArene } from './slither-art.js';

const SVG = 'http://www.w3.org/2000/svg';
const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const leger = () => document.documentElement.classList.contains('lite');

export const PHRASES = [
  'Attention aux mayonnaises',
  'La moutarde, c\'est pour les forts',
  'Plus tu manges, plus tu es long. Logique.',
  'Une saucisse avertie en vaut deux',
  'Encercle-les, ils ne verront rien venir',
  'Ne fonce pas dans les autres. Sérieusement.',
  'Aucune saucisse n\'a été blessée… enfin presque',
  'Ce soir, la plus longue, c\'est toi',
];

// Gouttes de ketchup : lettre sous laquelle elle pend (index dans « Slither.io »), longueur, durée, départ (s).
const GOUTTES = [
  { i: 0, d: 0.62, l: 40, t: 4.6, r: 0.2 },
  { i: 3, d: 0.5, l: 28, t: 3.8, r: 1.6 },
  { i: 4, d: 0.78, l: 52, t: 5.2, r: 0.9 },
  { i: 6, d: 0.35, l: 24, t: 4.2, r: 2.7 },
  { i: 9, d: 0.5, l: 44, t: 4.9, r: 3.4 },
];
const TITRE = 'Slither.io';
const CADRE = { debout: [0.13, 0.47], bas: [0.27, 0.1], large: [0.22, 0.28] };
let nid = 0;

function svgEl(nom, attrs = {}, ...enfants) {
  const el = document.createElementNS(SVG, nom);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of enfants) if (c) el.append(c);
  return el;
}

/** Le titre « Slither.io » en ketchup : lettres brillantes au contour bordeaux et gouttes qui coulent puis tombent. */
export function titreKetchup() {
  const n = ++nid;
  const gRouge = `slk-r${n}`, gBrille = `slk-b${n}`;
  const defs = svgEl('defs', {},
    svgEl('linearGradient', { id: gRouge, x1: 0, y1: 0, x2: 0, y2: 1 },
      svgEl('stop', { offset: 0, 'stop-color': '#ff5b3d' }),
      svgEl('stop', { offset: 0.5, 'stop-color': '#e2271b' }),
      svgEl('stop', { offset: 1, 'stop-color': '#b3130b' })),
    svgEl('linearGradient', { id: gBrille, x1: 0, y1: 0, x2: 0, y2: 1 },
      svgEl('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.75 }),
      svgEl('stop', { offset: 0.42, 'stop-color': '#fff', 'stop-opacity': 0.12 }),
      svgEl('stop', { offset: 0.5, 'stop-color': '#fff', 'stop-opacity': 0 })));
  const attrsTexte = { x: 300, y: 104, 'text-anchor': 'middle', 'font-family': 'Fredoka, system-ui, sans-serif', 'font-weight': 700, 'font-size': 112, 'letter-spacing': -2 };
  const contour = svgEl('text', { ...attrsTexte, fill: '#6b0d07', stroke: '#6b0d07', 'stroke-width': 14, 'stroke-linejoin': 'round', class: 'slk-contour' });
  const texte = svgEl('text', { ...attrsTexte, fill: `url(#${gRouge})` });
  const brille = svgEl('text', { ...attrsTexte, fill: `url(#${gBrille})`, class: 'slk-brille' });
  for (const t of [contour, texte, brille]) t.textContent = TITRE;
  const gouttes = svgEl('g', { class: 'slk-gouttes' });
  const svg = svgEl('svg', { class: 'slk-svg', viewBox: '0 0 600 140', overflow: 'visible', 'aria-hidden': 'true' }, defs, gouttes, contour, texte, brille);

  // Une goutte = une coulure (trait arrondi qui s'allonge, bulbe au bout) puis une goutte qui se détache et tombe.
  const poser = (positions) => {
    gouttes.replaceChildren(...GOUTTES.map((o, j) => {
      const p = positions[j];
      const st = `--l:${o.l}px;--t:${o.t}s;--r:${-o.r}s`;
      const largeur = 9;
      return svgEl('g', { class: 'slk-goutte', transform: `translate(${p.x} ${p.y})`, style: st },
        svgEl('rect', { class: 'slk-trait', x: -largeur / 2, y: -6, width: largeur, height: o.l + 6, rx: largeur / 2, fill: '#6b0d07', stroke: '#6b0d07', 'stroke-width': 5 }),
        svgEl('rect', { class: 'slk-trait', x: -largeur / 2, y: -6, width: largeur, height: o.l + 6, rx: largeur / 2, fill: `url(#${gRouge})` }),
        svgEl('circle', { class: 'slk-bulbe', cx: 0, cy: o.l, r: 7.5, fill: '#d91f15', stroke: '#6b0d07', 'stroke-width': 3.5 }),
        svgEl('circle', { class: 'slk-chute', cx: 0, cy: o.l, r: 6, fill: '#d91f15', stroke: '#6b0d07', 'stroke-width': 3 }));
    }));
  };
  // Places par défaut (police pas encore là), puis sous les vraies lettres une fois la police chargée.
  const parDefaut = () => GOUTTES.map((o) => ({ x: 52 + o.i * 54 + 18, y: 100 }));
  poser(parDefaut());
  const recaler = () => {
    if (!svg.isConnected) return;
    try {
      poser(GOUTTES.map((o) => {
        const b = texte.getExtentOfChar(o.i);
        return { x: b.x + b.width * o.d, y: 102 };
      }));
    } catch { /* pas encore affiché */ }
  };
  const el = h('h1', { class: 'slk', 'aria-label': TITRE }, svg);
  requestAnimationFrame(recaler);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(recaler));
  return el;
}

/** Une vraie partie de bots en fond (la caméra suit le plus gros, qui glisse vers sa nouvelle place s'il est mangé). */
function fondVivant(boite) {
  const arene = creerArene(boite);
  const w = creerMonde([], leger() ? 9 : 14, {});
  // Quelques grosses saucisses, pour qu'on voie tout de suite à quoi ressemble une partie.
  const tailles = [520, 340, 260, 180];
  w.e.forEach((e, i) => { if (i < tailles.length) e.taille = e.record = tailles[i]; });
  for (let i = 0; i < 150; i++) pas(w, 1 / 30, () => null);
  const info = {
    persos: w.e.map((e) => ({ k: e.k, nom: e.nom, bot: true, couleur: e.couleur, perso: BOTS_PERSO[e.k % BOTS_PERSO.length] })),
    suivre: 0, lite: false, vue: 30, cadre: [0.22, 0.28],
  };
  let raf = 0, lastTs = 0, acc = 0, fini = false, saute = false;
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => arene.resize()) : null;
  if (ro) ro.observe(boite);
  const boucle = (ts) => {
    raf = requestAnimationFrame(boucle);
    if (!boite.isConnected || document.visibilityState === 'hidden') { lastTs = 0; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
    lastTs = ts;
    info.lite = leger();
    // Mode allégé : une image sur deux (le monde avance quand même du temps écoulé).
    acc += dt;
    saute = !saute;
    if (info.lite && saute) return;
    // Le fond n'a pas besoin de la précision du jeu : un ou deux pas par image.
    const pasT = Math.min(0.05, acc);
    acc = 0;
    if (pasT > 0.025) { pas(w, pasT / 2, () => null); pas(w, pasT / 2, () => null); } else pas(w, pasT, () => null);
    const L = boite.clientWidth, H = boite.clientHeight;
    if (!L) return;
    // La tête suivie là où l'écran est libre : à gauche à mi-hauteur (debout), en haut à gauche (couché bas), sinon en haut à gauche.
    info.cadre = H > L ? CADRE.debout : H < 560 ? CADRE.bas : CADRE.large;
    arene.draw(w, info, pasT);
  };
  raf = requestAnimationFrame(boucle);
  return {
    monde: w,
    destroy() {
      if (fini) return;
      fini = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      arene.destroy();
    },
  };
}

/**
 * Menu Slither.io. `meta` : fiche du jeu (règles repliées « Info ») ; `onBack` : ← ; `centerSlot` : boutons principaux ;
 * `subSlot` : pastilles en dessous. Renvoie `{ el, destroy, monde() }`.
 */
export function creerMenuSlither({ meta = null, onBack, centerSlot = null, subSlot = null, perso = null } = {}) {
  const bg = h('div', { class: 'sl-menu-bg', 'aria-hidden': 'true' });
  const fond = fondVivant(bg);

  // La saucisse du joueur sur son assiette (elle saute quand on la touche).
  const fig = creerPerso({ perso: perso || lirePerso(), saut: true, toucher: true, vivant: !leger(), ombre: true });
  fig.el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; sfx.unlock(); sfx.boing(); buzz(10); });
  const heros = h('div', { class: 'sl-menu-heros' }, h('div', { class: 'sl-menu-assiette', 'aria-hidden': 'true' }), fig.el);

  const phrase = h('p', { class: 'sl-menu-phrase' });
  setText(phrase, PHRASES[Math.floor(Math.random() * PHRASES.length)]);

  const back = h('button', { class: 'sl-menu-back', 'aria-label': 'Retour', onclick: () => { if (onBack) onBack(); } }, '←');
  const el = h('div', { class: 'sl-menu' + (calme() ? ' calme' : '') },
    bg,
    h('div', { class: 'sl-menu-voile', 'aria-hidden': 'true' }),
    h('div', { class: 'sl-menu-top' }, back, h('div', { class: 'grow' }), meta ? rulesInfo(meta, '') : null),
    h('div', { class: 'sl-menu-centre' },
      h('div', { class: 'sl-menu-titre' }, titreKetchup(), phrase),
      heros,
      h('div', { class: 'sl-menu-jeu' }, centerSlot, subSlot)));

  let detruit = false;
  return {
    el,
    monde: () => fond.monde,
    destroy() {
      if (detruit) return;
      detruit = true;
      fond.destroy();
      fig.destroy();
    },
  };
}
