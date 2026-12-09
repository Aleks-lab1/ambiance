// Essais (page #/essais, Réglages → « Essais ») : maquettes pour tester une nouvelle présentation des jeux,
// avant de décider quoi garder. Rien d'autre dans l'appli n'en dépend.
//  - Nouvel écran Local : jeux rangés par envie (rangées qu'on fait glisser), une seule barre en haut,
//    « Choisis pour nous », et la case touchée qui s'ouvre en fiche du jeu (même fiche pour tous les jeux).
//  - Salon en ligne simulé : QR code qui se replie, votes avec l'initiale de chaque joueur, « Demandés » en haut.
// Les transitions utilisent les « View Transitions » du navigateur (Safari 18+, Chrome) ; sans elles, rien ne bouge.
import { h, setText, toast, shuffle } from './ui.js';
import { settings, getPlayers } from './store.js';
import { LOCAL_GAMES, GAMES, gameById } from './games/index.js';
import { gameColors } from './themes.js';
import { getFavs, isFav, toggleFav } from './favorites.js';
import { COUNTS, countLabel, fitsCount, matchSearch, getCount, setCount, getRecent, playersRange } from './finder.js';
import { isSilent, hiddenWhenSilent } from './silent.js';
import { editPlayers } from './players.js';
import { sfx, buzz } from './sfx.js';
import { loadGames, cat } from './online/catalogue.js';

// ---------- Rangement des jeux (PROPOSITION à valider) ----------
// Un jeu peut être dans plusieurs rangées. Durées : estimations d'une partie (minutes ; 60 = toute la soirée).
export const RANGEES = [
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
export const DUREE = {
  dessin: 20, imposteur: 15, curseur: 20, ordre: 10, chifoumi: 3, bataille: 15, memory: 10, yams: 25, quiz: 15, emojis: 10,
  anagrammes: 10, estimations: 10, bingo: 60, vraifaux: 10, calcul: 5, unisson: 15, tupreferes: 15, jamais: 20, dix: 15,
  qui: 15, opinions: 15, etsi: 20, confidences: 20, deuxverites: 20, action: 30, cap: 20, paranoia: 20, bouteille: 15,
  debats: 15, motsinterdits: 20, mime: 15, chapeau: 30, fredonne: 15, disle: 15, front: 15, patate: 10, cinq: 10,
  petitbac: 20, bonmot: 10, pendu: 10, motmystere: 5, nioui: 10, histoire: 15, duel: 3, morpion: 5, sequence: 5,
  couleurs: 3, roi: 30, plusmoins: 5, bus: 5, loup: 40, roue: 10, doigt: 1, outils: 0,
};
// « Choisis pour nous » : ambiances proposées → rangées où chercher.
const ENVIES = [
  { id: 'rire', label: '😂 Rigoler', rangees: ['rire', 'soiree'] },
  { id: 'tete', label: '🧠 Réfléchir', rangees: ['tete'] },
  { id: 'bluff', label: '🕵️ Bluffer', rangees: ['bluff'] },
  { id: 'connaitre', label: '💬 Se découvrir', rangees: ['connaitre'] },
  { id: 'equipes', label: '👥 En équipes', rangees: ['equipes'] },
  { id: 'vite', label: '⚡ Vite fait', duree: 10 },
  { id: 'boire', label: '🍻 Boire un coup', rangees: ['boire'], si: () => settings.drink },
  { id: 'defis', label: '🔥 Des défis', rangees: ['defis'], si: () => !settings.drink },
];

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite');
const shownGame = (g) => g && !g.onlineOnly && (!isSilent() || !hiddenWhenSilent(g.id));
const localList = () => LOCAL_GAMES.filter(shownGame);

/** Change l'écran avec une transition « View Transition » du navigateur (sinon tout de suite). */
let busy = false;
function vt(update) {
  if (!document.startViewTransition || calm()) { update(); return Promise.resolve(); }
  busy = true;
  const t = document.startViewTransition(update);
  return t.finished.catch(() => {}).then(() => { busy = false; });
}

function dureeText(id) {
  const d = DUREE[id];
  if (!d) return null;
  return d >= 60 ? 'Toute la soirée' : `≈ ${d} min`;
}
function joueursText(g) {
  const [a, b] = playersRange(g.players);
  if (a === b) return `${a} joueurs`;
  if (b === Infinity) return a === 1 ? 'Seul ou à plusieurs' : `${a} joueurs et plus`;
  if (a === 1 && b === 2) return 'Seul ou à deux';
  return `${a} à ${b} joueurs`;
}
const rangeesDe = (id) => RANGEES.filter((r) => (r.jeux ? r.jeux.includes(id) : r.auto && r.auto(gameById(id))) && (!r.si || r.si()));

function art(g, eager) {
  const img = h('img', { class: 'tile-art', src: `img/jeux/${g.id}.webp`, alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'tile-emo', 'aria-hidden': 'true' }, g.emoji)), { once: true });
  return img;
}
function caseJeu(g, onclick, cls = '') {
  const [c1, c2] = gameColors(g.id, g.colors);
  const t = h('button', { class: 'tile ess-t ' + cls, 'data-id': g.id, style: { '--g1': c1, '--g2': c2 }, onclick: () => onclick(g, t) },
    art(g), h('div', { class: 'badges' }, h('span', { class: 'badge' }, '👤 ' + g.players)), h('div', { class: 'name' }, g.name));
  return t;
}
function etoile(g) {
  const btn = h('button', { class: 'icon-btn ess-star' + (isFav(g.id) ? ' on' : ''), 'aria-label': 'Favori' }, isFav(g.id) ? '★' : '☆');
  btn.addEventListener('click', () => {
    const on = toggleFav(g.id);
    setText(btn, on ? '★' : '☆'); btn.classList.toggle('on', on);
    btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
    sfx.pop(); buzz(15);
  });
  return btn;
}
/** Bouton visible à l'écran (pas caché, pas dans un conteneur replié) ? */
const visible = (el) => !!(el && el.isConnected && el.offsetParent && el.getClientRects().length);

// ---- Rangée qui défile de côté, avec des flèches sur ordinateur (cachées au doigt, voir le CSS) ----
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
function majFleches(wrap) {
  const row = wrap.firstChild;
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  wrap.classList.toggle('can-prev', row.scrollLeft > 4);
  wrap.classList.toggle('can-next', row.scrollLeft < max - 4);
}
function ligne(tiles) {
  const row = h('div', { class: 'scroll-x ess-row' }, tiles);
  const fleche = (sens, label) => h('button', {
    class: 'ess-arrow ' + (sens > 0 ? 'next' : 'prev'), 'aria-label': label, tabindex: '-1',
    onclick: () => { row.scrollBy({ left: sens * Math.max(160, row.clientWidth * 0.8), behavior: calm() ? 'auto' : 'smooth' }); sfx.swoosh(); },
  }, h('span', { class: 'ess-arrow-in', html: CHEVRON }));
  const wrap = h('div', { class: 'ess-row-wrap' }, row, fleche(-1, 'Jeux précédents'), fleche(1, 'Jeux suivants'));
  let attente = 0;
  row.addEventListener('scroll', () => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; majFleches(wrap); }); }, { passive: true });
  requestAnimationFrame(() => majFleches(wrap));
  return wrap;
}
addEventListener('resize', () => document.querySelectorAll('.ess-row-wrap').forEach(majFleches));
/** Titre sans son emoji du début (pour les textes lus à voix haute). */
const sansEmoji = (t) => t.replace(/^\S+\s+/, '');
/** Donne un nom de transition aux cases de jeux visibles d'une zone (elles glisseront à leur nouvelle place). */
function nommerCases(zone, ids) {
  const noms = new Map();
  for (const t of zone.querySelectorAll('.ess-t[data-id]')) {
    const id = t.dataset.id;
    if (noms.has(id) || (ids && !ids.includes(id))) continue;
    const r = t.getBoundingClientRect();
    if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue;
    // Case coupée par le bord de sa rangée : on ne la fait pas voler.
    const row = t.closest('.ess-row');
    if (row) { const b = row.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) continue; }
    noms.set(id, t);
  }
  return noms;
}
/** En-tête d'une rangée : titre et petit bouton « Tout voir » (le groupe en grand). */
function teteRangee(titre, n, onVoir) {
  return h('div', { class: 'ess-rangee-head' }, h('span', { class: 'section-title' }, titre),
    onVoir ? h('button', { class: 'ess-voir', 'aria-label': `Voir en grand les ${n} jeux : ${sansEmoji(titre)}`, onclick: onVoir },
      h('span', { class: 'ess-voir-n' }, String(n)), h('span', { class: 'ess-voir-txt' }, 'Tout voir'), h('span', { class: 'ess-voir-ch', html: CHEVRON })) : null);
}
/** En-tête d'un groupe affiché en grand. */
function teteGroupe(titre, texte, onRetour, retour) {
  return h('div', { class: 'ess-groupe-head' },
    h('button', { class: 'btn btn-ghost btn-sm ess-groupe-retour', onclick: onRetour }, '← ' + retour),
    h('h2', { class: 'ess-groupe-titre' }, titre),
    texte ? h('span', { class: 'muted small' }, texte) : null);
}
/** Passe d'une rangée à son groupe en grand : les cases visibles glissent dans la grille, le titre monte. */
function versGroupe(zone, id, appliquer) {
  const section = zone.querySelector(`[data-groupe="${id}"]`);
  const titre = section && section.querySelector('.section-title');
  const cases = section ? nommerCases(section) : new Map();
  if (titre) titre.style.viewTransitionName = 'ess-gtitre';
  poserNoms(cases, true);
  vt(() => {
    if (titre) titre.style.viewTransitionName = '';
    poserNoms(cases, false);
    appliquer();
    const nouveau = zone.querySelector('.ess-groupe-titre');
    if (nouveau) nouveau.style.viewTransitionName = 'ess-gtitre';
    poserNoms(nommerCases(zone, [...cases.keys()]), true);
  }).then(() => nettoyerNoms(zone));
}
/** Retour du groupe en grand à toutes les rangées (même mouvement, à l'envers). */
function depuisGroupe(zone, id, appliquer) {
  const titre = zone.querySelector('.ess-groupe-titre');
  const cases = nommerCases(zone);
  if (titre) titre.style.viewTransitionName = 'ess-gtitre';
  poserNoms(cases, true);
  vt(() => {
    if (titre) titre.style.viewTransitionName = '';
    poserNoms(cases, false);
    appliquer();
    const section = zone.querySelector(`[data-groupe="${id}"]`);
    if (section) {
      const r = section.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight) section.scrollIntoView({ block: 'center' });
      const t = section.querySelector('.section-title');
      if (t) t.style.viewTransitionName = 'ess-gtitre';
      poserNoms(nommerCases(section, [...cases.keys()]), true);
    }
  }).then(() => nettoyerNoms(zone));
}
function nettoyerNoms(zone) {
  for (const el of zone.querySelectorAll('.section-title, .ess-groupe-titre, .ess-t')) { el.style.viewTransitionName = ''; el.style.viewTransitionClass = ''; }
}
function poserNoms(map, oui) {
  for (const [id, t] of map) { t.style.viewTransitionName = oui ? 'ess-c-' + id : ''; t.style.viewTransitionClass = oui ? 'ess-case' : ''; }
}

// ====================================================================================================
export function start(ctx) {
  const root = ctx.root;
  root.classList.add('ess-screen');
  let stop = null;
  let back = null; // retour propre à la vue affichée
  const save = (opts) => { try { history.replaceState({ screen: 'essais', opts }, '', location.href); } catch { /* */ } };
  function show(vue, o = {}) {
    if (stop) stop();
    stop = null; back = null;
    window.scrollTo(0, 0);
    save({ vue, ...o });
    if (vue === 'local') ({ stop, back } = vueLocal(ctx, root, o, () => show('menu')));
    else if (vue === 'salon') ({ stop, back } = vueSalon(ctx, root, () => show('menu')));
    else menu();
  }
  function menu() {
    const choix = (titre, texte, ids, fn) => h('button', { class: 'ess-choice', onclick: fn },
      h('div', { class: 'ess-choice-art' }, ids.map((id) => { const g = gameById(id); const [c1, c2] = gameColors(id, g.colors); return h('span', { class: 'tile', style: { '--g1': c1, '--g2': c2 } }, art(g, true)); })),
      h('b', null, titre), h('span', { class: 'muted small' }, texte));
    root.replaceChildren(
      h('div', { class: 'topbar' },
        h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => ctx.exit() }, '←'),
        h('span', { class: 'emo' }, '🧪'), h('h1', null, 'Essais')),
      h('p', { class: 'muted' }, 'Des maquettes pour essayer de nouvelles idées sur ton téléphone. Le reste de l\'appli ne change pas.'),
      choix('📱 Nouvel écran Local', 'Jeux rangés par envie, la case touchée s\'ouvre en fiche du jeu, et « Choisis pour nous ».', ['quiz', 'dessin', 'imposteur'], () => show('local')),
      choix('🌐 Salon en ligne', 'Le QR code se replie quand les joueurs sont là, les votes montrent qui veut quoi. Simulation avec de faux joueurs.', ['bingo', 'yams', 'mime'], () => show('salon')),
      h('button', { class: 'btn btn-ghost', onclick: () => ctx.open('local') }, 'Comparer avec l\'écran Local actuel'));
  }
  ctx.setBack(() => {
    if (busy) return true;
    if (back) { back(); return true; }
    return false;
  });
  const o = ctx.opts || {};
  show(o.vue === 'local' || o.vue === 'salon' ? o.vue : 'menu', o.vue === 'local' ? { fiche: o.fiche, groupe: o.groupe } : {});
  return () => { if (stop) stop(); document.documentElement.classList.remove('ess-lock'); };
}

// ====================================================================================================
// Nouvel écran Local
function vueLocal(ctx, root, o, quitter) {
  let count = getCount() || autoCount();
  let query = '';
  let fiche = null; // { g, el, origine }
  let toutVoir = false;
  let groupe = o.groupe || null; // rangée affichée en grand (« Tout voir »)
  let hautAvant = 0; // hauteur de défilement de la liste avant d'ouvrir un groupe

  // ---- Barre du haut (reste en place en faisant défiler) ----
  const searchIn = h('input', {
    class: 'input', type: 'search', placeholder: 'Chercher un jeu…', 'aria-label': 'Chercher un jeu', enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    oninput: () => { query = searchIn.value; box.classList.toggle('has-text', !!query.trim()); rendre(); },
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
  });
  const box = h('div', { class: 'search-box grow' }, h('span', { class: 'search-ico', 'aria-hidden': 'true' }, '🔎'), searchIn,
    h('button', { class: 'search-clear', 'aria-label': 'Effacer la recherche', onclick: () => { searchIn.value = ''; query = ''; box.classList.remove('has-text'); rendre(); searchIn.focus(); } }, '×'));
  const countBtn = h('button', { class: 'ess-count', onclick: () => choisirNombre() });
  const bar = h('div', { class: 'ess-bar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => fermerOuQuitter() }, '←'), box, countBtn);

  const hasard = h('button', { class: 'ess-dice', onclick: () => choisirPourNous() },
    h('span', { class: 'ess-dice-ico', 'aria-hidden': 'true' }, '🎲'),
    h('span', { class: 'grow' }, h('b', null, 'Choisis pour nous'), h('span', { class: 'muted small' }, 'Deux questions, trois idées de jeux')),
    h('span', { 'aria-hidden': 'true' }, '›'));
  const rows = h('div', { class: 'ess-rows' });
  const results = h('div', { class: 'col hidden' });
  const all = h('div', { class: 'col' });
  const note = h('p', { class: 'muted tiny center' }, '🧪 Essai : le rangement par envie et les durées sont une proposition à valider.');
  root.replaceChildren(bar, hasard, rows, results, all, note);

  function autoCount() { const n = getPlayers().length; return n >= 2 ? Math.min(n, 10) : 0; }
  function majCount() {
    const noms = getPlayers();
    countBtn.replaceChildren(h('span', { 'aria-hidden': 'true' }, '👥'), h('b', null, count ? countLabel(count) : '?'));
    countBtn.setAttribute('aria-label', count ? `${count} joueurs` : 'Combien de joueurs ?');
    countBtn.classList.toggle('on', !!count);
    countBtn.title = noms.length ? noms.join(', ') : '';
  }
  const jeuxDe = (r) => {
    if (r.si && !r.si()) return [];
    if (r.max && count > r.max) return [];
    const base = r.jeux ? r.jeux.map(gameById) : localList().filter(r.auto);
    return base.filter((g) => shownGame(g) && fitsCount(g, count));
  };
  const favsList = () => getFavs().map(gameById).filter((g) => g && shownGame(g) && fitsCount(g, count));
  const recentsList = () => getRecent().map(gameById).filter((g) => g && shownGame(g) && fitsCount(g, count) && !getFavs().includes(g.id)).slice(0, 8);
  function groupeDe(id) {
    if (id === 'favs') return { titre: '⭐ Mes favoris', list: favsList() };
    if (id === 'recents') return { titre: '🕘 Joués récemment', list: recentsList() };
    const r = RANGEES.find((x) => x.id === id);
    return r ? { titre: r.titre, list: jeuxDe(r) } : null;
  }
  const rangee = (id, titre, list, cls = '') => h('section', { class: 'ess-rangee ' + cls, 'data-groupe': id },
    teteRangee(titre, list.length, () => voirGroupe(id)),
    ligne(list.map((g) => caseJeu(g, ouvrir))));

  function rendre() {
    majCount();
    const q = query.trim();
    rows.classList.toggle('hidden', !!q); hasard.classList.toggle('hidden', !!q); all.classList.toggle('hidden', !!q);
    results.classList.toggle('hidden', !q);
    if (q) {
      const tags = (g) => rangeesDe(g.id).map((r) => r.titre).join(' ');
      const list = localList().filter((g) => fitsCount(g, count) && matchSearch(g, q, tags(g)));
      results.replaceChildren(h('span', { class: 'section-title' }, `${list.length} jeu${list.length > 1 ? 'x' : ''}`),
        list.length ? h('div', { class: 'grid' }, list.map((g) => caseJeu(g, ouvrir))) : h('p', { class: 'muted center' }, `Aucun jeu pour « ${q} »${count ? ` à ${countLabel(count)}` : ''}.`));
      return;
    }
    hasard.classList.toggle('hidden', !!groupe); all.classList.toggle('hidden', !!groupe);
    rows.classList.toggle('ess-en-grand', !!groupe);
    if (groupe) {
      // Un seul groupe, en grand : toutes ses cases dans la grille.
      const gr = groupeDe(groupe) || { titre: '', list: [] };
      rows.replaceChildren(
        teteGroupe(gr.titre, gr.list.length ? `${gr.list.length} jeu${gr.list.length > 1 ? 'x' : ''}${count ? ` à ${countLabel(count)}` : ''}` : '', quitterGroupe, 'Toutes les envies'),
        gr.list.length ? h('div', { class: 'grid ess-grille' }, gr.list.map((g) => caseJeu(g, ouvrir)))
          : h('p', { class: 'muted center' }, `Aucun jeu de ce groupe${count ? ` à ${countLabel(count)}` : ''}.`));
      return;
    }
    const favs = favsList();
    const recents = recentsList();
    const parts = [];
    if (favs.length) parts.push(rangee('favs', '⭐ Mes favoris', favs, 'small'));
    if (recents.length) parts.push(rangee('recents', '🕘 Joués récemment', recents, 'small'));
    for (const r of RANGEES) { const l = jeuxDe(r); if (l.length) parts.push(rangee(r.id, r.titre, l)); }
    rows.replaceChildren(...parts);
    const tous = localList().filter((g) => fitsCount(g, count)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    all.replaceChildren(
      h('button', { class: 'btn btn-soft btn-block', onclick: () => { toutVoir = !toutVoir; rendre(); } }, toutVoir ? 'Cacher la liste' : `Voir les ${tous.length} jeux de A à Z`),
      toutVoir ? h('div', { class: 'grid' }, tous.map((g) => caseJeu(g, ouvrir))) : null);
  }

  // ---- « Tout voir » : un groupe en grand ----
  function voirGroupe(id) {
    if (busy || fiche) return;
    sfx.unlock(); sfx.pop();
    hautAvant = window.scrollY;
    versGroupe(rows, id, () => { groupe = id; rendre(); sauverEtat(); window.scrollTo(0, 0); });
  }
  function quitterGroupe() {
    if (busy || !groupe) return;
    sfx.pop();
    const id = groupe;
    depuisGroupe(rows, id, () => { groupe = null; rendre(); sauverEtat(); window.scrollTo(0, hautAvant); });
  }
  const sauverEtat = (id) => { try { history.replaceState({ screen: 'essais', opts: { vue: 'local', fiche: id || undefined, groupe: groupe || undefined } }, '', location.href); } catch { /* */ } };

  // ---- On est combien ? ----
  function choisirNombre() {
    const noms = getPlayers();
    const s = feuille('👥 On est combien ?');
    const chips = h('div', { class: 'chips ess-n' }, [0, ...COUNTS].map((n) => h('button', {
      class: 'chip chip-n' + (count === n ? ' on' : ''),
      onclick: () => { count = n; setCount(n); sfx.pop(); s.fermer(); rendre(); },
    }, n ? countLabel(n) : 'Peu importe')));
    s.contenu(chips,
      h('p', { class: 'muted small' }, noms.length ? `Joueurs : ${noms.join(', ')}` : 'Avec les prénoms, le nombre se règle tout seul.'),
      h('button', { class: 'btn btn-soft btn-block', onclick: async () => { s.fermer(); await editPlayers(); const n = autoCount(); if (n) { count = n; setCount(n); } rendre(); } },
        noms.length ? '✏️ Modifier les prénoms' : '✏️ Entrer les prénoms'));
  }

  // ---- Choisis pour nous ----
  function choisirPourNous() {
    const s = feuille('🎲 Choisis pour nous');
    let n = count, envie = null, pioche = [], pos = 0;
    const etape1 = () => s.contenu(
      h('p', { class: 'ess-q' }, 'On est combien ?'),
      h('div', { class: 'chips ess-n' }, COUNTS.map((k) => h('button', { class: 'chip chip-n' + (n === k ? ' on' : ''), onclick: () => { n = k; sfx.pop(); etape2(); } }, countLabel(k)))),
      n ? h('button', { class: 'btn btn-primary btn-block', onclick: etape2 }, `Oui, on est ${countLabel(n)} →`) : null);
    const etape2 = () => s.contenu(
      h('p', { class: 'ess-q' }, 'Envie de quoi ?'),
      h('div', { class: 'ess-envies' }, ENVIES.filter((e) => !e.si || e.si()).map((e) => h('button', { class: 'ess-envie', onclick: () => { envie = e; sfx.pop(); tirer(); } }, e.label))),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: etape1 }, `← ${n ? countLabel(n) + ' joueurs' : 'Nombre de joueurs'}`));
    const tirer = () => {
      const recents = getRecent().slice(0, 3);
      const ok = (g) => shownGame(g) && !g.tags.includes('outils') && fitsCount(g, n) && (envie.duree ? DUREE[g.id] > 0 && DUREE[g.id] <= envie.duree : envie.rangees.some((r) => rangeesDe(g.id).some((x) => x.id === r)));
      const list = shuffle(localList().filter(ok));
      pioche = [...list.filter((g) => !recents.includes(g.id)), ...list.filter((g) => recents.includes(g.id))];
      pos = 0; etape3();
    };
    const etape3 = () => {
      const trois = pioche.slice(pos, pos + 3);
      if (!trois.length) { s.contenu(h('p', { class: 'muted center' }, 'Aucun jeu ne correspond. Essaie une autre envie.'), h('button', { class: 'btn btn-soft btn-block', onclick: etape2 }, '← Autre envie')); return; }
      s.contenu(
        h('p', { class: 'ess-q' }, `${envie.label} à ${countLabel(n)}`),
        h('div', { class: 'ess-props' }, trois.map((g, i) => h('div', { class: 'ess-prop', style: { animationDelay: i * 90 + 'ms' } },
          caseJeu(g, (jeu, el) => ouvrir(jeu, el, () => s.fermer(true))),
          h('div', { class: 'col ess-prop-txt' }, h('b', null, g.name), h('span', { class: 'muted small' }, g.desc), h('span', { class: 'muted tiny' }, [dureeText(g.id), joueursText(g)].filter(Boolean).join(' · ')))))),
        h('div', { class: 'row' },
          h('button', { class: 'btn btn-ghost grow', onclick: etape2 }, '← Autre envie'),
          pioche.length > 3 ? h('button', { class: 'btn btn-soft grow', onclick: () => { pos = pos + 3 >= pioche.length ? 0 : pos + 3; sfx.pop(); etape3(); } }, '🔄 D\'autres idées') : null));
    };
    if (n) etape2(); else etape1();
    return s;
  }

  // ---- La case qui s'ouvre en fiche ----
  function ouvrir(g, el, avant) {
    if (busy) return;
    sfx.unlock(); sfx.pop();
    const precedente = fiche;
    const origine = precedente ? precedente.origine : el;
    const vue = ficheJeu(g);
    if (el) el.style.viewTransitionName = 'ess-hero';
    if (precedente) precedente.hero.style.viewTransitionName = '';
    vt(() => {
      if (avant) avant();
      if (el) el.style.viewTransitionName = '';
      if (precedente) precedente.el.remove();
      vue.hero.style.viewTransitionName = 'ess-hero';
      document.body.append(vue.el);
      document.documentElement.classList.add('ess-lock');
      vue.el.scrollTop = 0;
    }).then(() => { vue.hero.style.viewTransitionName = ''; });
    fiche = { g, el: vue.el, hero: vue.hero, origine: precedente ? origine : el };
  }
  function fermer() {
    if (!fiche || busy) return;
    const { g, el, hero, origine } = fiche;
    fiche = null;
    // Retour vers la case d'où on vient, sinon la première case visible de ce jeu.
    let cible = origine && visible(origine) && origine.dataset.id === g.id ? origine : null;
    if (!cible) cible = [...root.querySelectorAll(`.ess-t[data-id="${g.id}"]`)].find((t) => { const r = t.getBoundingClientRect(); return visible(t) && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }) || null;
    hero.style.viewTransitionName = 'ess-hero';
    vt(() => {
      hero.style.viewTransitionName = '';
      el.remove();
      document.documentElement.classList.remove('ess-lock');
      if (cible) cible.style.viewTransitionName = 'ess-hero';
    }).then(() => { if (cible) cible.style.viewTransitionName = ''; });
  }
  function fermerOuQuitter() { if (fiche) fermer(); else if (groupe) quitterGroupe(); else quitter(); }

  function ficheJeu(g) {
    const [c1, c2] = gameColors(g.id, g.colors);
    const hero = h('div', { class: 'tile ess-hero', style: { '--g1': c1, '--g2': c2 } }, art(g, true), h('div', { class: 'name' }, g.name));
    const envies = rangeesDe(g.id);
    const memes = [];
    for (const r of envies) for (const id of r.jeux || []) { const x = gameById(id); if (x && x.id !== g.id && shownGame(x) && fitsCount(x, count) && !memes.includes(x)) memes.push(x); }
    const jouer = () => { sauver(g.id); ctx.open(g.id); };
    const enLigne = async () => {
      sauver(g.id);
      try {
        await loadGames();
        const og = cat.ONLINE_GAMES.find((x) => cat.localIdOf(x.id) === g.id);
        if (og) ctx.open('online', { create: true, game: og.id }); else toast('Pas de version en ligne trouvée');
      } catch { toast('Impossible de charger les jeux en ligne'); }
    };
    const regles = (g.rules && g.rules.length ? g.rules : [g.desc]);
    const el = h('div', { class: 'ess-fiche', style: { '--g1': c1, '--g2': c2 }, role: 'dialog', 'aria-label': g.name },
      h('div', { class: 'ess-fiche-in' },
        h('div', { class: 'ess-fiche-top' },
          h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: fermer }, '←'), h('div', { class: 'grow' }), etoile(g)),
        hero,
        h('div', { class: 'ess-fiche-body col' },
          h('p', { class: 'ess-pitch' }, g.desc),
          h('div', { class: 'ess-facts' },
            h('span', { class: 'ess-fact' }, '👥 ' + joueursText(g)),
            dureeText(g.id) ? h('span', { class: 'ess-fact' }, '⏱️ ' + dureeText(g.id)) : null,
            envies.slice(0, 2).map((r) => h('span', { class: 'ess-fact' }, r.titre))),
          h('button', { class: 'btn btn-big btn-block ess-play', onclick: jouer }, '▶ Jouer sur ce téléphone'),
          h('button', { class: 'btn btn-soft btn-block', onclick: enLigne }, '🌐 En ligne : chacun sur son téléphone'),
          h('details', { class: 'panel ess-rules' }, h('summary', null, '📖 Comment on joue'), h('div', { class: 'rules' }, regles.map((r) => h('p', { html: r })))),
          memes.length ? h('section', { class: 'ess-rangee small' },
            h('div', { class: 'ess-rangee-head' }, h('span', { class: 'section-title' }, 'Dans le même esprit')),
            ligne(memes.slice(0, 8).map((x) => caseJeu(x, ouvrir)))) : null,
          h('p', { class: 'muted tiny center' }, '🧪 Essai : « Jouer » ouvre l\'écran actuel du jeu, avec ses réglages.'))));
    return { el, hero };
  }
  // En revenant d'une partie (bouton retour), on retrouve la fiche du jeu (et le groupe ouvert).
  const sauver = (id) => sauverEtat(id);

  // ---- Petite feuille qui monte du bas (nombre de joueurs, « Choisis pour nous ») ----
  let feuilleOuverte = null;
  function feuille(titre) {
    if (feuilleOuverte) feuilleOuverte.fermer(true);
    const corps = h('div', { class: 'col ess-sheet-body' });
    const panneau = h('div', { class: 'ess-sheet', role: 'dialog', 'aria-label': titre },
      h('div', { class: 'ess-sheet-grip' }), h('div', { class: 'spread' }, h('h2', null, titre), h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => s.fermer() }, '×')), corps);
    const fond = h('div', { class: 'ess-sheet-bg', onclick: (e) => { if (e.target === fond) s.fermer(); } }, panneau);
    document.body.append(fond);
    const s = {
      contenu: (...kids) => { corps.replaceChildren(...kids); corps.classList.remove('ess-step'); void corps.offsetWidth; corps.classList.add('ess-step'); },
      fermer: (vite) => {
        if (feuilleOuverte !== s) return;
        feuilleOuverte = null;
        if (vite || calm()) { fond.remove(); return; }
        fond.classList.add('out'); setTimeout(() => fond.remove(), 220);
      },
    };
    feuilleOuverte = s;
    return s;
  }

  rendre();
  if (o.fiche && gameById(o.fiche) && shownGame(gameById(o.fiche))) {
    // Retour d'une partie : la fiche est déjà ouverte (sans animation).
    const g = gameById(o.fiche);
    const vue = ficheJeu(g);
    document.body.append(vue.el); document.documentElement.classList.add('ess-lock');
    fiche = { g, el: vue.el, hero: vue.hero, origine: null };
  }
  return {
    back: () => { if (feuilleOuverte) feuilleOuverte.fermer(); else if (fiche) fermer(); else if (groupe) quitterGroupe(); else quitter(); },
    stop: () => {
      if (feuilleOuverte) feuilleOuverte.fermer(true);
      if (fiche) fiche.el.remove();
      fiche = null;
      document.documentElement.classList.remove('ess-lock');
    },
  };
}

// ====================================================================================================
// Salon en ligne simulé (rien n'est envoyé)
const FAUX = [['Bob', '#ff8a3d'], ['Chloé', '#22c3a6'], ['David', '#4d8dff'], ['Emma', '#ff4d8d'], ['Farid', '#9b6bff'], ['Gina', '#f2b705']];
const CODE = 'TWCV';
function vueSalon(ctx, root, quitter) {
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const moi = { pid: 'moi', nom: 'Toi', couleur: '#ffffff', chef: true };
  let joueurs = [moi];
  let votes = {}; // pid → id du jeu
  let replie = false;
  let choisi = null;
  let groupe = null; // rangée affichée en grand (« Tout voir »)
  let hautAvant = 0;
  const jeux = GAMES.filter((g) => !g.tvOnly && (!isSilent() || !hiddenWhenSilent(g.id)));

  const pastille = (p, cls = '') => h('span', { class: 'ess-av ' + cls, style: { '--c': p.couleur }, title: p.nom }, p.nom[0]);

  // ---- Code du salon : grand (QR) ou replié en bandeau ----
  const codeBox = h('div', { class: 'ess-code' });
  let qrPret = null;
  function qr(el) {
    if (window.qrcode) { dessinerQr(el); return; } // tout de suite : la transition photographie le QR déjà dessiné
    if (!qrPret) qrPret = window.qrcode ? Promise.resolve() : new Promise((ok, ko) => { const s = h('script', { src: 'vendor/qrcode.js' }); s.onload = ok; s.onerror = ko; document.head.append(s); });
    qrPret.then(() => dessinerQr(el), () => el.remove());
  }
  function dessinerQr(el) {
    try { const q = window.qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#/join/' + CODE); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { /* */ }
  }
  function rendreCode() {
    if (!replie) {
      const q = h('div', { class: 'qr ess-qr', style: { viewTransitionName: 'ess-qr' } }); qr(q);
      codeBox.className = 'panel ess-code center col';
      codeBox.replaceChildren(
        h('span', { class: 'muted small' }, 'Code du salon'),
        h('div', { class: 'room-code ess-code-txt', style: { viewTransitionName: 'ess-code' } }, CODE),
        q,
        h('button', { class: 'btn btn-soft', onclick: () => toast('🧪 Essai : le lien se partagerait ici') }, '🔗 Partager le lien'),
        joueurs.length > 1 ? h('button', { class: 'btn btn-ghost btn-sm', onclick: () => plier(true) }, 'Replier') : null);
    } else {
      const q = h('div', { class: 'qr ess-qr mini', style: { viewTransitionName: 'ess-qr' } }); qr(q);
      codeBox.className = 'ess-code ess-code-band';
      codeBox.replaceChildren(
        h('button', { class: 'ess-band', onclick: () => plier(false), 'aria-label': 'Afficher le QR code' },
          q, h('span', { class: 'col', style: { gap: '0' } }, h('span', { class: 'muted tiny' }, 'Code du salon'), h('b', { class: 'ess-code-txt', style: { viewTransitionName: 'ess-code' } }, CODE)),
          h('span', { class: 'grow' }), h('span', { class: 'chip' }, '📷 QR code')),
        h('button', { class: 'icon-btn', 'aria-label': 'Partager le lien', onclick: () => toast('🧪 Essai : le lien se partagerait ici') }, '🔗'));
    }
  }
  function plier(v) {
    if (replie === v) return;
    vt(() => { replie = v; rendreCode(); });
  }

  // ---- Joueurs ----
  const listeJoueurs = h('div', { class: 'lobby-players' });
  function rendreJoueurs(nouveau) {
    listeJoueurs.replaceChildren(...joueurs.map((p) => h('span', { class: 'chip ess-player' + (p === nouveau ? ' arrive' : '') },
      p.chef ? '👑 ' : null, p.pid === 'moi' ? null : pastille(p, 'sm'), p.pid === 'moi' ? 'Toi (chef)' : p.nom)));
  }

  // ---- Jeux : « Demandés » en haut, puis les rangées ----
  const demandes = h('section', { class: 'ess-rangee hidden' });
  const rangees = h('div', { class: 'ess-rows' });
  const tuiles = new Map(); // id → [cases]
  const caseSalon = (g) => {
    const t = caseJeu(g, toucher, 'ess-pick');
    t.append(h('span', { class: 'ess-votes' }));
    if (!tuiles.has(g.id)) tuiles.set(g.id, []);
    tuiles.get(g.id).push(t);
    return t;
  };
  // Les groupes du salon : « Seulement en ligne », puis les rangées par envie.
  function groupesSalon() {
    const liste = [];
    const enLigneSeul = jeux.filter((g) => g.onlineOnly);
    if (enLigneSeul.length) liste.push({ id: 'enligne', titre: '🌐 Seulement en ligne', list: enLigneSeul });
    for (const r of RANGEES) {
      if (r.si && !r.si()) continue;
      const list = (r.jeux ? r.jeux.map(gameById) : jeux.filter(r.auto)).filter((g) => g && jeux.includes(g));
      if (list.length) liste.push({ id: r.id, titre: r.titre, list });
    }
    return liste;
  }
  function rendreRangees() {
    tuiles.clear();
    const n = joueurs.length;
    const caseN = (g) => { const t = caseSalon(g); if (!fitsCount(g, n)) t.classList.add('few'); return t; };
    const groupes = groupesSalon();
    rangees.classList.toggle('ess-en-grand', !!groupe);
    if (groupe) {
      const gr = groupes.find((x) => x.id === groupe) || { titre: '', list: [] };
      rangees.replaceChildren(teteGroupe(gr.titre, `${gr.list.length} jeu${gr.list.length > 1 ? 'x' : ''}`, quitterGroupe, 'Tous les jeux'),
        h('div', { class: 'grid ess-grille' }, gr.list.map(caseN)));
    } else {
      rangees.replaceChildren(...groupes.map((gr) => h('section', { class: 'ess-rangee small', 'data-groupe': gr.id },
        teteRangee(gr.titre, gr.list.length, () => voirGroupe(gr.id)),
        ligne(gr.list.map(caseN)))));
    }
    peindreVotes();
  }
  function voirGroupe(id) {
    if (busy) return;
    sfx.pop();
    hautAvant = window.scrollY;
    versGroupe(rangees, id, () => {
      groupe = id; rendreRangees();
      window.scrollTo(0, Math.max(0, rangees.getBoundingClientRect().top + window.scrollY - 70));
    });
  }
  function quitterGroupe() {
    if (busy || !groupe) return;
    sfx.pop();
    const id = groupe;
    depuisGroupe(rangees, id, () => { groupe = null; rendreRangees(); window.scrollTo(0, hautAvant); });
  }
  function peindreVotes() {
    const par = {};
    for (const [pid, id] of Object.entries(votes)) (par[id] || (par[id] = [])).push(joueurs.find((p) => p.pid === pid));
    for (const [id, cases] of tuiles) {
      const qui = (par[id] || []).filter(Boolean);
      for (const t of cases) {
        const box = t.querySelector('.ess-votes');
        const deja = new Set([...box.children].map((c) => c.dataset.pid));
        const veut = new Set(qui.map((p) => p.pid));
        [...box.children].forEach((c) => { if (!veut.has(c.dataset.pid)) c.remove(); });
        for (const p of qui) if (!deja.has(p.pid)) { const a = pastille(p, 'pop'); a.dataset.pid = p.pid; box.append(a); }
        t.classList.toggle('voted', qui.length > 0);
        t.classList.toggle('on', choisi === id);
      }
    }
    // Bande « Demandés » : les jeux votés, du plus demandé au moins demandé.
    const ids = Object.keys(par).sort((a, b) => par[b].length - par[a].length);
    demandes.classList.toggle('hidden', !ids.length);
    if (ids.length) {
      const wrap = demandes.querySelector('.ess-row-wrap') || ligne([]);
      const row = wrap.firstChild;
      const gardees = new Map([...row.children].map((c) => [c.dataset.id, c]));
      const nouvelles = ids.map((id) => {
        let t = gardees.get(id);
        if (!t) { t = caseSalon(gameById(id)); t.classList.add('arrive'); }
        const box = t.querySelector('.ess-votes');
        box.replaceChildren(...par[id].filter(Boolean).map((p) => { const a = pastille(p); a.dataset.pid = p.pid; return a; }));
        t.classList.toggle('on', choisi === id);
        return t;
      });
      row.replaceChildren(...nouvelles);
      if (!demandes.firstChild) demandes.replaceChildren(teteRangee('🗳️ Demandés', 0, null), wrap);
      requestAnimationFrame(() => majFleches(wrap));
    }
  }

  // ---- Toi, le chef : un appui choisit, un 2e lance ----
  const barre = h('div', { class: 'lobby-bar hidden' });
  function toucher(g) {
    sfx.pop();
    if (choisi === g.id) { toast(`🧪 Essai : « ${g.name} » se lancerait ici`); return; }
    choisi = g.id;
    barre.classList.remove('hidden');
    barre.replaceChildren(h('span', { class: 'lb-name' }, `${g.emoji} ${g.name}`),
      h('button', { class: 'btn btn-primary', onclick: () => toast(`🧪 Essai : « ${g.name} » se lancerait ici`) }, `▶ Lancer`));
    peindreVotes();
  }

  // ---- Simulation : arrivées et votes ----
  const ENVIES_FAUX = ['quiz', 'dessin', 'imposteur', 'bingo', 'motsinterdits', 'dix', 'qui', 'yams', 'quiaecrit', 'tupreferes'];
  function arrive() {
    const libre = FAUX.find(([nom]) => !joueurs.some((p) => p.nom === nom));
    if (!libre) { toast('Tout le monde est déjà là'); return; }
    const p = { pid: libre[0], nom: libre[0], couleur: libre[1] };
    joueurs = [...joueurs, p];
    rendreJoueurs(p);
    toast(`👋 ${p.nom} a rejoint la partie`, 1600);
    sfx.pop();
    rendreRangees();
    if (joueurs.length === 2 && !replie) later(() => plier(true), 1400);
    else if (!replie) rendreCode();
    later(() => voter(p), 1800 + Math.random() * 2200);
  }
  function voter(p) {
    if (!joueurs.includes(p)) return;
    const pool = ENVIES_FAUX.filter((id) => gameById(id) && jeux.includes(gameById(id)) && votes[p.pid] !== id);
    // Souvent le même jeu qu'un autre : on voit les votes s'empiler.
    const deja = Object.values(votes);
    const id = deja.length && Math.random() < .5 ? deja[Math.floor(Math.random() * deja.length)] : pool[Math.floor(Math.random() * pool.length)];
    votes = { ...votes, [p.pid]: id };
    peindreVotes();
    if (Math.random() < .35) later(() => voter(p), 5000 + Math.random() * 4000); // change d'avis
  }
  function recommencer() {
    timers.forEach(clearTimeout); timers.clear();
    joueurs = [moi]; votes = {}; replie = false; choisi = null; groupe = null;
    barre.classList.add('hidden');
    rendreJoueurs(); rendreCode(); rendreRangees();
    later(arrive, 1200); later(arrive, 3400);
  }

  root.replaceChildren(
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: quitter }, '←'),
      h('span', { class: 'emo' }, '🌐'), h('h1', null, 'Salon (essai)')),
    h('p', { class: 'muted small' }, '🧪 Simulation : de faux joueurs arrivent et votent. Tu es le chef : touche un jeu pour le choisir.'),
    codeBox,
    h('span', { class: 'section-title' }, 'Joueurs'),
    listeJoueurs,
    h('div', { class: 'row' },
      h('button', { class: 'btn btn-soft btn-sm grow', onclick: arrive }, '➕ Un joueur arrive'),
      h('button', { class: 'btn btn-ghost btn-sm grow', onclick: recommencer }, '🔄 Recommencer')),
    demandes,
    rangees,
    barre);
  recommencer();
  return { back: () => { if (groupe) quitterGroupe(); else quitter(); }, stop: () => { timers.forEach(clearTimeout); timers.clear(); } };
}
