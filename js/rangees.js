// Jeux rangés par envie (écran Local et salon en ligne) : rangées qu'on fait glisser de côté, flèches sur ordinateur,
// bouton « Tout voir » (le groupe seul, en grand), et transitions « View Transitions » du navigateur
// (Safari 18+, Chrome ; sans elles, ou en animations réduites / mode allégé, l'écran change tout de suite).
import { h } from './ui.js';
import { settings } from './store.js';
import { gameById } from './games/index.js';
import { playersRange } from './finder.js';
import { sfx } from './sfx.js';

// Un jeu peut être dans plusieurs rangées (ids du catalogue `js/games/index.js`). `auto` : rangée calculée, `si` :
// seulement si…, `max` : pas au-delà de ce nombre de joueurs (écran Local).
export const RANGEES = [
  { id: 'nouveaux', titre: '🆕 Nouveaux', auto: (g) => !!g.new },
  { id: 'soiree', titre: '🚀 Pour lancer la soirée', jeux: ['bingo', 'qui', 'tupreferes', 'jamais', 'dix', 'unisson', 'cinq', 'opinions', 'quiz', 'bouteille'] },
  { id: 'rire', titre: '😂 Pour rire', jeux: ['dessin', 'mime', 'disle', 'fredonne', 'front', 'histoire', 'patate', 'nioui', 'debats', 'chapeau', 'dix', 'cinq'] },
  { id: 'bluff', titre: '🕵️ Bluff et soupçons', jeux: ['imposteur', 'loup', 'deuxverites', 'paranoia'] },
  { id: 'tete', titre: '🧠 Pour réfléchir', jeux: ['quiz', 'ordre', 'estimations', 'curseur', 'anagrammes', 'motmystere', 'bonmot', 'vraifaux', 'emojis', 'petitbac', 'calcul', 'pendu'] },
  { id: 'equipes', titre: '👥 En équipes', jeux: ['motsinterdits', 'dessin', 'chapeau', 'mime', 'curseur', 'fredonne', 'disle', 'front'] },
  { id: 'connaitre', titre: '💬 Pour mieux se connaître', jeux: ['confidences', 'etsi', 'deuxverites', 'tupreferes', 'unisson', 'opinions', 'qui', 'jamais'] },
  { id: 'deux', titre: '⚔️ À deux', jeux: ['morpion', 'duel', 'bataille', 'chifoumi', 'memory', 'yams', 'motmystere', 'sequence', 'confidences', 'etsi'], max: 2 },
  { id: 'boire', titre: '🍻 Pour boire un coup', jeux: ['roi', 'bus', 'plusmoins', 'roue', 'bouteille', 'cap', 'action', 'jamais'], si: () => settings.drink },
  { id: 'defis', titre: '🔥 Défis et gages', jeux: ['action', 'cap', 'roue', 'bouteille', 'paranoia'] },
  { id: 'vite', titre: '⚡ Vite fait (5 min)', auto: (g) => DUREE[g.id] > 0 && DUREE[g.id] <= 5 && !g.tags.includes('outils') },
  { id: 'classiques', titre: '🎲 Les classiques', jeux: ['yams', 'memory', 'bataille', 'morpion', 'pendu', 'petitbac', 'roi', 'action', 'loup', 'dessin', 'plusmoins', 'bus'] },
  { id: 'outils', titre: '🧰 Outils', jeux: ['doigt', 'outils'] },
];
// Durée d'une partie, en minutes (60 = toute la soirée, 0 = outil : pas de durée affichée).
export const DUREE = {
  dessin: 20, imposteur: 15, curseur: 20, ordre: 10, chifoumi: 3, bataille: 15, memory: 10, yams: 25, quiz: 15, emojis: 10,
  anagrammes: 10, estimations: 10, bingo: 60, vraifaux: 10, calcul: 5, unisson: 15, tupreferes: 15, jamais: 20, dix: 15,
  qui: 15, opinions: 15, etsi: 20, confidences: 20, deuxverites: 20, action: 30, cap: 20, paranoia: 20, bouteille: 15,
  debats: 15, motsinterdits: 20, mime: 15, chapeau: 30, fredonne: 15, disle: 15, front: 15, patate: 10, cinq: 10,
  petitbac: 20, bonmot: 10, pendu: 10, motmystere: 5, nioui: 10, histoire: 15, duel: 3, morpion: 5, sequence: 5,
  couleurs: 3, roi: 30, plusmoins: 5, bus: 5, loup: 40, roue: 10, doigt: 1, outils: 0,
};

/** Rangée valable maintenant (ex. « Pour boire un coup » seulement en mode soirée) ? */
export const rangeeActive = (r) => !r.si || r.si();
/** Jeux (du catalogue) d'une rangée, pris dans `liste` quand la rangée est calculée. */
export const jeuxRangee = (r, liste) => (r.jeux ? r.jeux.map(gameById).filter(Boolean) : liste.filter(r.auto));
/** Rangées où se trouve un jeu. */
export const rangeesDe = (id) => RANGEES.filter((r) => rangeeActive(r) && (r.jeux ? r.jeux.includes(id) : r.auto(gameById(id))));

export function dureeText(id) {
  const d = DUREE[id];
  if (!d) return null;
  return d >= 60 ? 'Toute la soirée' : `≈ ${d} min`;
}
export function joueursText(g) {
  const [a, b] = playersRange(g.players);
  if (a === b) return `${a} joueurs`;
  if (b === Infinity) return a === 1 ? 'Seul ou à plusieurs' : `${a} joueurs et plus`;
  if (a === 1 && b === 2) return 'Seul ou à deux';
  return `${a} à ${b} joueurs`;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite');

/** Change l'écran avec une transition « View Transition » du navigateur (sinon tout de suite). */
let busy = false;
export const occupe = () => busy;
export function vt(update) {
  if (!document.startViewTransition || calm()) { update(); return Promise.resolve(); }
  busy = true;
  const t = document.startViewTransition(update);
  return t.finished.catch(() => {}).then(() => { busy = false; });
}

/** Élément visible à l'écran (pas caché, pas dans un conteneur replié) ? */
export const visible = (el) => !!(el && el.isConnected && el.offsetParent && el.getClientRects().length);

// ---- Rangée qui défile de côté, avec des flèches sur ordinateur (cachées au doigt, voir le CSS) ----
export const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
export function majFleches(wrap) {
  const row = wrap.firstChild;
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  wrap.classList.toggle('can-prev', row.scrollLeft > 4);
  wrap.classList.toggle('can-next', row.scrollLeft < max - 4);
}
/** Rangée de cases à faire glisser ; renvoie l'enveloppe (rangée + 2 flèches). */
export function ligne(tiles) {
  const row = h('div', { class: 'scroll-x rg-row' }, tiles);
  const fleche = (sens, label) => h('button', {
    class: 'rg-arrow ' + (sens > 0 ? 'next' : 'prev'), 'aria-label': label, tabindex: '-1',
    onclick: () => { row.scrollBy({ left: sens * Math.max(160, row.clientWidth * 0.8), behavior: calm() ? 'auto' : 'smooth' }); sfx.swoosh(); },
  }, h('span', { class: 'rg-arrow-in', html: CHEVRON }));
  const wrap = h('div', { class: 'rg-row-wrap' }, row, fleche(-1, 'Jeux précédents'), fleche(1, 'Jeux suivants'));
  let attente = 0;
  row.addEventListener('scroll', () => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; majFleches(wrap); }); }, { passive: true });
  requestAnimationFrame(() => majFleches(wrap));
  return wrap;
}
addEventListener('resize', () => document.querySelectorAll('.rg-row-wrap').forEach(majFleches));

/** Titre sans son emoji du début (pour les textes lus à voix haute). */
const sansEmoji = (t) => t.replace(/^\S+\s+/, '');
/** En-tête d'une rangée : titre et petit bouton « Tout voir » (le groupe en grand). */
export function teteRangee(titre, n, onVoir) {
  return h('div', { class: 'rg-head' }, h('span', { class: 'section-title' }, titre),
    onVoir ? h('button', { class: 'rg-voir', 'aria-label': `Voir en grand les ${n} jeux : ${sansEmoji(titre)}`, onclick: onVoir },
      h('span', { class: 'rg-voir-n' }, String(n)), h('span', { class: 'rg-voir-txt' }, 'Tout voir'), h('span', { class: 'rg-voir-ch', html: CHEVRON })) : null);
}
/** En-tête d'un groupe affiché en grand. */
export function teteGroupe(titre, texte, onRetour, retour) {
  return h('div', { class: 'rg-groupe-head' },
    h('button', { class: 'btn btn-ghost btn-sm rg-groupe-retour', onclick: onRetour }, '← ' + retour),
    h('h2', { class: 'rg-groupe-titre' }, titre),
    texte ? h('span', { class: 'muted small' }, texte) : null);
}

/** Donne un nom de transition aux cases de jeux visibles d'une zone (elles glisseront à leur nouvelle place). */
function nommerCases(zone, ids) {
  const noms = new Map();
  for (const t of zone.querySelectorAll('.rg-t[data-id]')) {
    const id = t.dataset.id;
    if (noms.has(id) || (ids && !ids.includes(id))) continue;
    const r = t.getBoundingClientRect();
    if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue;
    // Case coupée par le bord de sa rangée : on ne la fait pas voler.
    const row = t.closest('.rg-row');
    if (row) { const b = row.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) continue; }
    noms.set(id, t);
  }
  return noms;
}
function poserNoms(map, oui) {
  for (const [id, t] of map) { t.style.viewTransitionName = oui ? 'rg-c-' + id : ''; t.style.viewTransitionClass = oui ? 'rg-case' : ''; }
}
function nettoyerNoms(zone) {
  for (const el of zone.querySelectorAll('.section-title, .rg-groupe-titre, .rg-t')) { el.style.viewTransitionName = ''; el.style.viewTransitionClass = ''; }
}
/** Passe d'une rangée à son groupe en grand : les cases visibles glissent dans la grille, le titre monte. */
export function versGroupe(zone, id, appliquer) {
  const section = zone.querySelector(`[data-groupe="${id}"]`);
  const titre = section && section.querySelector('.section-title');
  const cases = section ? nommerCases(section) : new Map();
  if (titre) titre.style.viewTransitionName = 'rg-gtitre';
  poserNoms(cases, true);
  return vt(() => {
    if (titre) titre.style.viewTransitionName = '';
    poserNoms(cases, false);
    appliquer();
    const nouveau = zone.querySelector('.rg-groupe-titre');
    if (nouveau) nouveau.style.viewTransitionName = 'rg-gtitre';
    poserNoms(nommerCases(zone, [...cases.keys()]), true);
  }).then(() => nettoyerNoms(zone));
}
/** Retour du groupe en grand à toutes les rangées (même mouvement, à l'envers). */
export function depuisGroupe(zone, id, appliquer) {
  const titre = zone.querySelector('.rg-groupe-titre');
  const cases = nommerCases(zone);
  if (titre) titre.style.viewTransitionName = 'rg-gtitre';
  poserNoms(cases, true);
  return vt(() => {
    if (titre) titre.style.viewTransitionName = '';
    poserNoms(cases, false);
    appliquer();
    const section = zone.querySelector(`[data-groupe="${id}"]`);
    if (section) {
      const r = section.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight) section.scrollIntoView({ block: 'center' });
      const t = section.querySelector('.section-title');
      if (t) t.style.viewTransitionName = 'rg-gtitre';
      poserNoms(nommerCases(section, [...cases.keys()]), true);
    }
  }).then(() => nettoyerNoms(zone));
}
