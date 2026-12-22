// Accueil et choix des jeux : une seule scène, jamais de changement de page.
// Trois feuilles de couleur (Local, Online, TV Mode) restent toujours là ; un seul nombre par feuille (s : 0 = accueil,
// 1 = ouverte, -1 = sortie) commande tout ce qui bouge. Un ressort ou le doigt fait varier ce nombre : chaque mouvement
// peut être interrompu, repris ou renversé à tout moment. Dans une feuille, les jeux sont des cartes en éventail, ou tous
// d'un coup (mosaïque) ; la carte touchée grandit et devient la fiche du jeu, puis retourne à sa place.
// L'historique (touche Retour, adresses #/local, #/online, #/tv) est tenu par js/app.js.
import { h, modal, toast } from './ui.js';
import { settings, getPlayers, getName, setName } from './store.js';
import { GAMES, LOCAL_GAMES, FILTERS, gameById } from './games/index.js';
import { isSilent, setSilent, hiddenWhenSilent } from './silent.js';
import { gameColors } from './themes.js';
import { getFavs, isFav, toggleFav } from './favorites.js';
import { editPlayers } from './players.js';
import { COUNTS, countLabel, fitsCount, matchSearch, setCount, countChoice, getRecent } from './finder.js';
import { RANGEES, DUREE, rangeeActive, jeuxRangee, rangeesDe, dureeText, joueursText } from './rangees.js';
import { CADRES } from './cadres.js';
import { sfx, buzz } from './sfx.js';
import { IC, sceneMode, peupler } from './accueil-scenes.js';
import { loadGames, cat } from './online/catalogue.js';

const lerp = (a, b, t) => a + (b - a) * t;
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mel = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const nettoyerPrenom = (n) => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const RESSORT_CSS = 'cubic-bezier(.2,1.15,.35,1)';

export const MODES = {
  local: { nom: 'Local', phrase: ['Un seul téléphone', 'qu\'on se passe'], jouer: 'Jouer', c: '#ff7a61', t: '#d44f38', autre: 'Sur ce téléphone', icone: 'local' },
  online: { nom: 'Online', phrase: ['Chacun joue', 'sur son téléphone'], jouer: 'Créer le salon', c: '#2fd4b6', t: '#159a82', autre: 'Chacun son téléphone', icone: 'online' },
  tv: { nom: 'TV Mode', phrase: ['Un grand écran', 'et vos téléphones'], c: '#ffc933', t: '#d79a00', autre: 'Sur la télé', icone: 'tv' },
};
// Nom court de chaque envie (les rangées de js/rangees.js).
const NOMS = {
  arcade: 'Arcade', soiree: 'Pour commencer', rire: 'Pour rire', bluff: 'Bluff', tete: 'Réfléchir', equipes: 'En équipes', connaitre: 'Se connaître',
  deux: 'À deux', boire: 'Pour boire', defis: 'Défis', vite: 'Vite fait', classiques: 'Classiques', outils: 'Outils',
};
const ENVIES = ['rire', 'bluff', 'tete', 'equipes', 'deux', 'arcade', 'vite', 'soiree', 'connaitre', 'boire', 'defis', 'classiques', 'outils'];

/**
 * logo : élément du titre ; boutons : boutons du haut ; bandeau() : une seule chose à dire sous le titre (partie à
 * reprendre…) ou null ; mode, etat : feuille déjà ouverte et ce qu'on y voyait ({ envie, vue, jeu, fiche, q, code }) ;
 * entree : 'debut' (les feuilles arrivent), 'retour' (on revient d'un jeu) ou null (redessiné sur place) ;
 * surMode(m) : la personne a changé de feuille ; surEtat(etat) : à garder dans l'historique ;
 * ouvrir(id, options) : ouvrir un jeu ou un salon (promesse).
 */
export function creerAccueil({ logo, boutons, bandeau, mode = null, etat = {}, entree = 'debut', surMode, surEtat, ouvrir }) {
  const lite = document.documentElement.classList.contains('lite');
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Ordinateur ou téléphone : l'appli le voit toute seule. Sur un grand écran, la télé passe en premier.
  const grand = innerWidth >= 860 && innerWidth > innerHeight * 1.15;
  const ORDRE = grand ? ['tv', 'online', 'local'] : ['local', 'online', 'tv'];
  const fini = new AbortController();
  const sur = (el, type, fn, opts = {}) => el.addEventListener(type, fn, { ...opts, signal: fini.signal });

  // ---------- Sons et vibration ----------
  const son = {
    tic: () => { sfx.tick(); buzz(4); },
    appui: () => { sfx.unlock(); sfx.clack(0.4); buzz(10); },
    monte: () => sfx.swoosh(),
    descend: () => sfx.pop(),
    gagne: () => { sfx.ok(); buzz([12, 40, 24]); },
  };
  let touche = false; // le navigateur refuse sons et vibrations avant un vrai appui
  sur(window, 'pointerdown', () => { touche = true; }, { capture: true });
  sur(window, 'keydown', () => { touche = true; }, { capture: true });
  const bruit = (k) => { if (touche) son[k](); };

  // ---------- Petits mouvements ----------
  const joue = (el, img, o) => (calme || !el || !el.animate ? null : el.animate(img, o));
  const balance = (p, i) => { if (!lite) joue(p, [{ transform: 'none' }, { transform: `rotate(${i % 2 ? 4 : -4}deg) translateY(-3px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); };
  const saute = (p, d = 0, haut = 26) => joue(p, [{ transform: 'none' }, { transform: 'scale(1.12,.84)', offset: 0.16 }, { transform: `translateY(${-haut}px) scale(.94,1.08)`, offset: 0.48, easing: 'ease-in' }, { transform: 'scale(1.1,.88)', offset: 0.8 }, { transform: 'none' }], { duration: 560, delay: d, easing: 'ease-out' });

  // ---------- Construction ----------
  const rond = (cls, label, ic, onclick, plus = {}) => h('button', { class: 'nv-rond ' + cls, 'aria-label': label, title: label, onclick, ...plus }, IC[ic]());
  const haut = h('header', { class: 'nv-haut home-head' }, logo, h('div', { class: 'head-btns' }, boutons));
  const zoneBande = h('div', { class: 'nv-bande' });
  const dock = h('nav', { class: 'nv-dock', 'aria-label': 'Modes de jeu' });
  const pouce = h('span', { class: 'nv-pouce' });
  const voile = h('div', { class: 'nv-voile' });
  const F = {};
  const feuilles = ORDRE.map((m, i) => {
    const M = MODES[m], sc = sceneMode(m);
    const f = { m, i, s: 0, v: 0, but: 0, sc, pjs: sc.pjs, vis: [], cartes: [], sx: 0, cur: 0, pas: 1, vue: 'cartes', envie: 'tout', q: '', garni: false };
    f.titre = h('h2', { class: 'nv-titre' }, M.nom);
    f.phrase = h('p', { class: 'nv-phrase' }, M.phrase[0], ' ', h('br'), M.phrase[1]);
    f.nb = m === 'local' ? h('button', { class: 'nv-nb', onclick: choisirNombre }) : null;
    f.barre = h('div', { class: 'nv-barre' }, h('span', { class: 'nv-poignee' }),
      rond('nv-retour', 'Revenir à l\'accueil', 'bas', () => aller(null)), h('i'), f.nb,
      m === 'tv' ? null : rond('nv-de', 'Choisir un jeu au hasard', 'de', () => hasard(f)),
      m === 'tv' ? null : (f.bGrille = rond('nv-grille', 'Chercher, voir tous les jeux', 'loupe', () => basculer(f), { 'aria-pressed': 'false' })));
    f.dedans = h('div', { class: 'nv-dedans' });
    f.ouvre = h('button', { class: `nv-ouvre mode-card mode-${m}` }, h('span', { class: 'sr-only' }, `${M.nom} : ${M.phrase.join(' ')}`));
    f.el = h('section', { class: 'nv-feuille', 'data-m': m, 'aria-label': M.nom, style: { zIndex: i + 1 } }, sc.el, f.titre, f.phrase, f.barre, f.dedans, f.ouvre);
    F[m] = f;
    return f;
  });
  dock.append(pouce, ...ORDRE.map((m) => h('button', { 'data-m': m, onclick: () => aller(m) }, IC[MODES[m].icone](), h('span', null, MODES[m].nom))));
  // Fiche du jeu : la carte elle-même qui grandit.
  const fv = h('span', { class: 'nv-vit' }), fn = h('h2', { id: 'nv-fnom' }), fc = h('div', { class: 'nv-corps' });
  const fetoile = h('button', { class: 'nv-rond nv-etoile', onclick: () => basculerFavori() }, IC.etoile());
  const fe = h('section', { class: 'nv-fiche', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'nv-fnom' }, fv, fn, fetoile, rond('nv-fermer', 'Fermer la fiche', 'croix', () => fermerFiche()), fc);
  const el = h('div', { class: 'nv home' }, haut, zoneBande, feuilles.map((f) => f.el), dock, voile, fe);
  document.documentElement.classList.add('nv-actif');

  // ---------- Jeux montrés ----------
  const montre = (g) => !!g && (!isSilent() || !hiddenWhenSilent(g.id));
  const base = { local: () => LOCAL_GAMES.filter(montre), online: () => GAMES.filter((g) => !g.tvOnly && montre(g)), tv: () => [] };
  const autoNombre = () => { const n = getPlayers().length; return n >= 2 ? Math.min(n, 10) : 0; };
  let nombre = countChoice() ?? autoNombre(); // choisi (même « Peu importe »), sinon deviné d'après les prénoms
  const nb = (f) => (f.m === 'local' ? nombre : 0);
  function jeuxDe(f, envie) {
    let l = base[f.m]();
    if (envie === 'favs') l = getFavs().map(gameById).filter((g) => l.includes(g));
    else if (envie === 'recents') l = getRecent().map(gameById).filter((g) => l.includes(g));
    else if (envie !== 'tout') {
      const r = RANGEES.find((x) => x.id === envie);
      l = r && rangeeActive(r) && !(r.max && nb(f) > r.max) ? jeuxRangee(r, l).filter((g) => l.includes(g)) : [];
    }
    return l.filter((g) => fitsCount(g, nb(f)));
  }
  // Mots cherchés aussi dans les catégories et les envies du jeu (« équipes », « boire »…).
  const motsDe = (g) => [...g.tags.map((t) => FILTERS.find((x) => x.id === t)?.label || ''), ...rangeesDe(g.id).map((r) => r.titre)].join(' ');
  const chercher = (f, n) => base[f.m]().filter((g) => fitsCount(g, n) && matchSearch(g, f.q, motsDe(g)));

  function vitre(g) {
    const c = CADRES[g.id];
    const img = h('img', { src: `img/jeux/${g.id}.webp`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', () => img.replaceWith(h('span', { class: 'nv-sans-image' }, g.emoji)), { once: true });
    // Le dessin est montré seul, centré et en grand : js/cadres.js dit où il se trouve dans l'image.
    if (c) for (const [k, v] of [['--x', c[0]], ['--y', c[1]], ['--w', c[2]], ['--h', c[3]]]) img.style.setProperty(k, v);
    return img;
  }
  /** Grande image (img/grand, 3 fois plus fine) posée sur la petite dès qu'elle est prête ; sans réseau, la petite reste. */
  function affiner(vit, id) {
    if (vit.dataset.fin === id) return;
    vit.dataset.fin = id;
    const petite = vit.querySelector('img'); if (!petite) return;
    const i = h('img', { class: 'nv-fine', src: `img/grand/${id}.webp`, alt: '', decoding: 'async', draggable: 'false' });
    i.style.cssText = petite.style.cssText;
    i.decode().then(() => { if (vit.dataset.fin === id && petite.isConnected) { petite.after(i); petite.style.visibility = 'hidden'; } }, () => { if (vit.dataset.fin === id) delete vit.dataset.fin; });
  }
  function grossir(vit) { // carte repartie sur le côté : la petite image suffit (mémoire du téléphone)
    if (!vit || !vit.dataset.fin) return;
    delete vit.dataset.fin; vit.querySelector('.nv-fine')?.remove(); const p = vit.querySelector('img'); if (p) p.style.visibility = '';
  }
  /** La carte du milieu passe en grande image quand les cartes se posent. */
  function affinerMilieu(f) {
    clearTimeout(f.finition);
    f.finition = setTimeout(() => {
      if (fini.signal.aborted || mode !== f.m || f.vue !== 'cartes') return;
      f.vis.forEach((c, i) => { const v = c.id !== 'salon' && c.pli.querySelector('.nv-vit'); if (v && i === f.cur) affiner(v, c.id); else if (v && Math.abs(i - f.cur) > 2) grossir(v); });
    }, 220);
  }
  const couleurs = (g) => { const [a, b] = gameColors(g.id, g.colors); return { '--a': a, '--b': b }; };
  function creerCarte(f, g) {
    const pli = h('button', { class: 'nv-pli', style: couleurs(g) }, h('span', { class: 'nv-vit' }, vitre(g)), h('b', { class: g.name.length > 15 ? 'long' : '' }, g.name), h('small', null, joueursText(g)));
    return { id: g.id, pli, el: h('div', { class: 'nv-carte', 'data-id': g.id }, pli) };
  }
  const creerTuile = (g) => h('button', { class: 'nv-tuile', 'data-id': g.id, style: couleurs(g) }, h('span', { class: 'nv-vit' }, vitre(g)), h('b', null, g.name));

  /** Première carte d'Online : créer le salon tout de suite, on choisira les jeux ensemble. */
  function carteSalon() {
    const champ = h('input', { class: 'nv-champ', placeholder: 'Ton prénom', maxlength: '16', value: getName(), autocomplete: 'nickname', enterkeyhint: 'go', 'aria-label': 'Ton prénom', onkeydown: (e) => { if (e.key === 'Enter') bouton.click(); }, onchange: () => { const n = nettoyerPrenom(champ.value); if (n) setName(n); } });
    const bouton = h('button', { class: 'nv-jouer', onclick: () => {
      const n = nettoyerPrenom(champ.value);
      if (!n) { toast('Entre ton prénom'); champ.focus(); return; }
      setName(n); champ.blur();
      partir(bouton, 'online', () => ouvrir('online', { create: true }));
    } }, 'Créer le salon');
    const dans = h('div', { class: 'nv-salon-in' }, h('b', null, 'On choisit les jeux ensemble'), h('p', null, 'Crée le salon, invite les autres avec le code. Ils votent, tu lances.'), champ, bouton);
    const pli = h('div', { class: 'nv-pli nv-salon' }, dans);
    return { id: 'salon', pli, dans, champ, el: h('div', { class: 'nv-carte', 'data-id': 'salon' }, pli) };
  }

  function champCode(cls, label, surCode) {
    const i = h('input', { class: 'nv-code ' + cls, maxlength: '4', placeholder: 'CODE', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': label });
    let minuteur = 0;
    const aller2 = () => { clearTimeout(minuteur); if (i.value.length === 4) { i.blur(); surCode(i.value, i); } };
    i.addEventListener('input', () => {
      i.value = i.value.toUpperCase().replace(/[^A-Z]/g, '');
      bruit('tic'); F[mode]?.pjs.forEach((p, k) => saute(p, k * 40, 12));
      clearTimeout(minuteur);
      // Code complet : on frappe déjà à la porte du salon (sans se présenter), et on entre sans bouton à toucher.
      if (i.value.length === 4) { avecRelais((r) => r.relayPrepare(i.value)); minuteur = setTimeout(aller2, 260); } else avecRelais((r) => r.relayForget());
    });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (i.value.length === 4) aller2(); else toast('Le code fait 4 lettres'); } });
    return i;
  }

  /** Contenu d'une feuille, fait seulement quand on en a besoin (l'accueil s'affiche d'abord). */
  function garnir(f) {
    if (f.garni) return;
    f.garni = true;
    if (f.m === 'tv') { garnirTele(f); return; }
    f.envies = h('div', { class: 'nv-envies', role: 'group', 'aria-label': 'Envies' });
    f.rail = h('div', { class: 'nv-rail' });
    f.champ = h('input', { type: 'search', class: 'nv-champ', placeholder: 'Chercher un jeu', 'aria-label': 'Chercher un jeu', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: () => { f.q = f.champ.value.trim(); peindreMosaique(f); }, onkeydown: (e) => { if (e.key === 'Enter') f.champ.blur(); } });
    f.grille = h('div', { class: 'nv-tuiles' });
    f.vide = h('div', { class: 'nv-vide' });
    f.mos = h('div', { class: 'nv-mosaique', style: { display: 'none' } }, h('div', { class: 'nv-cherche' }, IC.loupe(), f.champ), f.vide, f.grille);
    f.cotes = [h('button', { class: 'nv-cote g', 'aria-label': 'Jeu précédent', onclick: () => vers(f, f.cur - 1, 300) }, IC.gauche()), h('button', { class: 'nv-cote d', 'aria-label': 'Jeu suivant', onclick: () => vers(f, f.cur + 1, 300) }, IC.droite())];
    f.zone = h('div', { class: 'nv-zone' }, f.rail, f.cotes, f.mos);
    if (f.m === 'online') {
      f.code = champCode('nv-code-salon', 'Code du salon', (c, i) => rejoindre(c, i));
      f.salon = carteSalon();
      f.dedans.append(h('label', { class: 'nv-entrer' }, h('span', null, 'On t\'a donné un code ?'), f.code));
    }
    f.dedans.append(f.envies, f.zone);
    f.toutes = new Map(); // id -> carte (gardée d'un tri à l'autre)
    f.tuiles = new Map();
    trier(f, true);
    peindreEnvies(f);
    sur(f.rail, 'scroll', () => { f.sx = f.rail.scrollLeft; eventail(f); }, { passive: true });
    sur(f.rail, 'pointerdown', () => { if (f.jeton) { f.jeton = null; f.rail.classList.remove('libre'); } });
    sur(f.envies, 'wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); f.envies.scrollLeft += e.deltaY; } }, { passive: false });
    let roue = 0;
    sur(f.rail, 'wheel', (e) => { if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); const t = performance.now(); if (t - roue < 110) return; roue = t; vers(f, f.cur + Math.sign(e.deltaY), 260); }, { passive: false });
    sur(f.rail, 'click', (e) => {
      const p = e.target.closest('.nv-carte'); if (!p || f.jeton) return;
      const k = f.vis.findIndex((c) => c.el === p);
      if (k !== f.cur) vers(f, k); else if (f.vis[k].id !== 'salon') toucher(f, f.vis[k].id, f.vis[k].pli);
    });
    sur(f.mos, 'click', (e) => { const t = e.target.closest('.nv-tuile'); if (t) { f.champ.blur(); toucher(f, t.dataset.id, t); } });
  }
  function garnirTele(f) {
    const lancerTele = (e) => partir(e.currentTarget, 'tv', () => ouvrir('online', { tv: true, lancer: true }));
    f.tele = h('div', { class: 'nv-tele' }, grand ? [
      h('h3', null, 'Cet écran devient la télé'),
      h('p', null, 'La partie s\'affiche ici, en grand. Chacun entre avec son téléphone en scannant le QR code.'),
      h('button', { class: 'nv-jouer', onclick: lancerTele }, 'Lancer la télé'),
      h('label', { class: 'nv-entrer' }, h('span', null, 'Afficher un salon déjà créé'), champCode('', 'Code du salon à afficher', (c, i) => partir(i, 'tv', () => ouvrir('online', { tv: c })))),
    ] : [
      h('h3', null, 'Tape le code affiché sur la télé'),
      champCode('nv-code-tele', 'Code affiché sur la télé', (c, i) => rejoindre(c, i, true)),
      h('p', null, 'Pas encore de code ? Ouvre ', h('b', null, 'ambiance.cheff.ch'), ' sur la télé ou sur un ordinateur, puis TV Mode.'),
      h('button', { class: 'nv-lien', onclick: lancerTele }, 'Lancer la télé sur cet écran'),
    ]);
    f.dedans.append(f.tele);
  }

  // ---------- Envies ----------
  function peindreEnvies(f) {
    const l = [['tout', 'Tous'], ['favs', 'Favoris'], ['recents', 'Récents'], ...ENVIES.map((id) => [id, NOMS[id]])].filter(([id]) => id === 'tout' || jeuxDe(f, id).length);
    if (!l.some(([id]) => id === f.envie)) f.envie = 'tout';
    f.envies.replaceChildren(
      ...(isSilent() ? [h('button', { class: 'nv-muet', 'aria-label': 'Désactiver le mode sans parler', onclick: () => { setSilent(false); toast('Mode sans parler désactivé'); toutRefaire(); } }, 'Sans parler', IC.croix())] : []),
      ...l.map(([id, nom]) => h('button', { 'data-e': id, 'aria-pressed': id === f.envie ? 'true' : 'false', onclick: (e) => choisirEnvie(f, id, e.currentTarget) }, nom)));
  }
  function choisirEnvie(f, id, b) {
    f.envie = id; f.q = ''; f.champ.value = '';
    for (const x of f.envies.children) if (x.dataset.e) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calme ? 'auto' : 'smooth' });
    trier(f); bruit('tic'); f.pjs.forEach(balance); garderEtat();
  }
  /** Le mode « Sans parler », les favoris ou le nombre de joueurs ont changé. */
  function toutRefaire() {
    if (F.local.nb) { F.local.nb.replaceChildren(IC.joueurs(), h('b', null, nombre ? countLabel(nombre) : '?')); F.local.nb.setAttribute('aria-label', nombre ? `${nombre >= 10 ? '10 joueurs ou plus' : nombre + ' joueurs'} : changer` : 'Combien de joueurs ?'); }
    for (const f of feuilles) if (f.rail) { peindreEnvies(f); trier(f); }
  }
  /** Refait la liste des cartes de l'envie choisie : chaque carte garde son élément et glisse à sa nouvelle place. */
  function trier(f, vite) {
    const ids = jeuxDe(f, f.envie);
    const mos = f.vue === 'mosaique';
    const garde = f.vis[f.cur]?.id, avant = vite || mos ? null : rects(f.vis.map((c) => c.el));
    f.jeton = null; f.rail.classList.remove('libre');
    f.vis = ids.map((g) => { let c = f.toutes.get(g.id); if (!c) { c = creerCarte(f, g); f.toutes.set(g.id, c); } return c; });
    if (f.salon) f.vis.unshift(f.salon);
    if (f.pas > 1) for (const c of f.vis) tailler(f, c);
    f.rail.replaceChildren(...f.vis.map((c) => c.el));
    for (const c of f.vis) { c.loin = false; c.pli.style.visibility = ''; }
    const k = f.vis.findIndex((c) => c.id === garde);
    placer(f, k >= 0 ? k : f.salon && !garde ? 0 : borne(grand ? 2 : 1, 0, f.vis.length - 1));
    if (mos) { f.mos.scrollTop = 0; peindreMosaique(f); } else if (avant) flip(f.vis.map((c) => c.el), avant);
  }
  function peindreMosaique(f) {
    const l = f.q ? chercher(f, nb(f)) : jeuxDe(f, f.envie), avant = rects([...f.grille.children]);
    f.grille.replaceChildren(...l.map((g) => { let t = f.tuiles.get(g.id); if (!t) { t = creerTuile(g); f.tuiles.set(g.id, t); } return t; }));
    for (const x of f.envies.children) if (x.dataset.e) x.setAttribute('aria-pressed', !f.q && x.dataset.e === f.envie ? 'true' : 'false');
    f.vide.replaceChildren();
    if (!l.length) {
      // Le jeu cherché existe, mais pas pour ce nombre de joueurs (« loup » à 4 : Loup-garou se joue à 6 et plus).
      const autres = nb(f) ? chercher(f, 0) : [];
      f.vide.append(h('b', null, `Aucun jeu ne correspond à « ${f.q} »${nb(f) ? ` pour ${countLabel(nombre)} joueurs` : ''}`),
        ...(autres.length ? [h('p', null, autres.slice(0, 3).map((g) => `${g.name} (${joueursText(g)})`).join(', ')), h('button', { class: 'nv-lien', onclick: () => { nombre = 0; setCount(0); toutRefaire(); } }, 'Voir sans le nombre de joueurs')] : [h('p', null, 'Essaie un autre mot.')]));
    }
    if (avant.size) flip([...f.grille.children], avant);
  }

  // ---------- On est combien ? ----------
  async function choisirNombre() {
    const noms = getPlayers();
    let fermer = null;
    const v = await modal({
      title: 'On est combien ?',
      content: h('div', { class: 'col' },
        h('div', { class: 'chips nv-n' }, [0, ...COUNTS].map((n) => h('button', { class: 'chip chip-n' + (nombre === n ? ' on' : ''), 'aria-pressed': nombre === n ? 'true' : 'false', 'aria-label': !n ? 'Peu importe' : n >= 10 ? '10 joueurs ou plus' : `${n} joueurs`, onclick: () => fermer(n) }, n ? countLabel(n) : 'Peu importe'))),
        h('p', { class: 'muted small' }, noms.length ? `Joueurs : ${noms.join(', ')}` : 'Avec les prénoms, le nombre se règle tout seul.'),
        h('button', { class: 'btn btn-soft btn-block', onclick: () => fermer('noms') }, noms.length ? 'Modifier les prénoms' : 'Entrer les prénoms')),
      actions: [{ label: 'Fermer', value: null }], onOpen: (c) => { fermer = c; },
    });
    if (v === null || fini.signal.aborted) return;
    if (v === 'noms') { await editPlayers(); const n = autoNombre(); if (n) { nombre = n; setCount(n); } } else { nombre = v; setCount(v); }
    sfx.pop(); toutRefaire();
  }

  // ---------- Tailles ----------
  let W = 1, H = 1, large = false, hautH = 76, st = 0;
  function mesurer() {
    W = el.clientWidth; H = el.clientHeight; if (!W || !H) return;
    large = W >= 600 && W > H * 1.15;
    el.classList.toggle('large', large);
    hautH = haut.offsetHeight + (zoneBande.firstChild ? zoneBande.offsetHeight : 0);
    st = parseFloat(getComputedStyle(haut).paddingTop) || 0;
    const tranche = large ? H - hautH : (H - hautH) / 3, barreH = f0().barre.offsetHeight;
    for (const f of feuilles) {
      f.home = large ? [f.i * W / 3, hautH] : [0, hautH + f.i * tranche];
      f.out = large ? [W + 40, hautH] : [0, H + 40];
      const taille = large ? Math.min(100, W / 14.5) : Math.min(50, tranche * 0.29, (W * 0.52 - 24) / 4.1); // « TV Mode » tient à côté de sa scène
      f.el.style.height = H + 80 + 'px'; f.dedans.style.height = H - barreH + 'px'; f.titre.style.fontSize = taille + 'px'; f.kt = 28 / taille;
      f.tHome = large ? (W < 860 ? [22, 20] : [38, 40]) : [24, Math.max(18, tranche * 0.15)];
      f.tOpen = [large && W >= 860 ? 86 : 70, st + (barreH - st - 28) / 2];
      Object.assign(f.phrase.style, { left: f.tHome[0] + 'px', top: f.tHome[1] + taille + 9 + 'px', fontSize: (large ? (W < 860 ? 15 : 20) : Math.min(W < 350 ? 15 : 18, tranche * 0.095)) + 'px' });
      Object.assign(f.ouvre.style, { width: (large ? W / 3 : W) + 'px', height: tranche + 'px' });
      // Scène : grande sur l'accueil, puis les personnages se cachent derrière la carte du milieu.
      f.sw = large ? Math.min(W / 3 * 0.92, (H - hautH) * (H < 480 ? 0.62 : 0.72)) : Math.min(W * (W < 350 ? 0.49 : 0.53), tranche * 1.18);
      f.sc.el.style.width = f.sw + 'px'; f.sc.el.style.height = f.sw * 170 / 240 + 'px';
      f.scHome = large ? [(W / 3 - f.sw) / 2, H - hautH - f.sw * 170 / 240 - 24] : [W - f.sw - 12, tranche - f.sw * 170 / 240 - 6];
      if (!f.garni) { f.scOpen = null; continue; }
      if (f.tele) {
        const t = f.tele, bas = 90;
        if (large) {
          Object.assign(t.style, { left: W * 0.55 + 'px', right: 'auto', width: Math.min(440, W * 0.4) + 'px' });
          const sw2 = Math.min(W * 0.46, H * 0.78), sh2 = sw2 * 170 / 240;
          t.style.top = Math.max(0, (H - barreH - bas - t.offsetHeight) / 2) + 'px';
          f.scOpen = [W * 0.52 - sw2, barreH + Math.max(0, (H - barreH - bas - sh2) / 2), sw2 / f.sw];
        } else {
          Object.assign(t.style, { left: '', right: '', width: '' });
          const sw2 = Math.max(90, Math.min(W * 0.8, (H - barreH - bas - t.offsetHeight - 26) * 240 / 170)), sh2 = sw2 * 170 / 240;
          f.scOpen = [(W - sw2) / 2, barreH + 10, sw2 / f.sw]; t.style.top = sh2 + 18 + 'px';
        }
        continue;
      }
      const libre = f.zone.offsetHeight, bas = H < 480, tetes = bas ? 14 : large ? 78 : 62;
      f.ch = Math.max(120, Math.min(large ? 560 : 440, libre - tetes - (bas ? 74 : 98))); f.cw = Math.min(large ? 400 : W * 0.72, f.ch * (large ? 0.78 : 0.86)); if (bas) f.cw = Math.max(168, f.cw); f.pas = f.cw + 16;
      const pad = (W - f.cw) / 2, y = tetes + Math.max(0, (libre - tetes - 92 - f.ch) / 2);
      f.rail.style.padding = `${y}px ${pad}px 0`;
      for (const c of f.toutes.values()) tailler(f, c);
      if (f.salon) tailler(f, f.salon);
      const sw2 = f.cw * 0.92, dy = f.zone.offsetTop + f.dedans.offsetTop;
      f.scOpen = [(W - sw2) / 2, dy + y - 86 * sw2 / 240, sw2 / f.sw];
      placer(f, f.cur);
    }
    poserTout();
  }
  const f0 = () => feuilles[0];
  const tailler = (f, c) => { c.el.style.width = f.cw + 'px'; c.el.style.height = f.ch + 'px'; };

  // ---------- Ressorts : une seule boucle, arrêtée quand plus rien ne bouge ----------
  let boucle = 0, dernier = 0;
  const fiche = { f: 0, v: 0, but: 0, jeu: null };
  function lancer() { if (!boucle && !fini.signal.aborted) { dernier = performance.now(); boucle = requestAnimationFrame(image); } }
  function ressort(o, k, but, dt, raideur = 210, frein = 25) {
    for (let r = dt; r > 0; r -= 0.004) { const p = Math.min(r, 0.004); o.v += (raideur * (but - o[k]) - frein * o.v) * p; o[k] += o.v * p; }
    if (calme || (Math.abs(but - o[k]) < 0.0006 && Math.abs(o.v) < 0.01)) { o[k] = but; o.v = 0; return false; }
    return true;
  }
  function image(t) {
    const dt = Math.min(0.034, (t - dernier) / 1000) || 0.016; dernier = t;
    let bouge = false;
    for (const f of feuilles) if (!f.tenu) bouge = ressort(f, 's', f.but, dt) || bouge;
    if (!fiche.tenu && fiche.jeu) bouge = ressort(fiche, 'f', fiche.but, dt, 260, 27) || bouge;
    poserTout();
    boucle = bouge ? requestAnimationFrame(image) : 0;
  }
  function poserTout() {
    for (const f of feuilles) poser(f);
    const q = Math.max(...feuilles.map((f) => borne(f.s))), d = borne((q - 0.35) / 0.65);
    dock.style.transform = `translateY(${(1 - d) * 130}px)`; dock.inert = q < 0.5 || (!!fiche.jeu && fiche.but === 1);
    const lw = (dock.clientWidth - 12) / 3;
    let x = 0, tot = 0, c = '#fff', max = -1;
    for (const f of feuilles) { const s = Math.max(0.0001, borne(f.s)); x += s * f.i; tot += s; if (s > max) { max = s; c = MODES[f.m].c; } }
    pouce.style.width = lw + 'px'; pouce.style.transform = `translateX(${x / tot * lw}px)`; pouce.style.background = c;
    poserFiche();
  }
  function poser(f) {
    if (!f.home) return;
    const s = f.s, q = borne(s), k = Math.max(0, s); // k dépasse un peu 1 : petit rebond
    const x = s >= 0 ? lerp(f.home[0], 0, s) : lerp(f.home[0], f.out[0], -s), y = s >= 0 ? lerp(f.home[1], 0, s) : lerp(f.home[1], f.out[1], -s);
    f.el.style.transform = `translate3d(${x}px,${y}px,0)`;
    const r = 34 * (1 - borne(q * 1.2 - 0.2)); f.el.style.setProperty('--lu', 1 - q); f.el.style.borderRadius = large ? `${r}px 0 0 0` : `${r}px ${r}px 0 0`;
    f.titre.style.transform = `translate3d(${lerp(f.tHome[0], f.tOpen[0], k)}px,${lerp(f.tHome[1], f.tOpen[1], k)}px,0) scale(${lerp(1, f.kt, q)})`;
    f.phrase.style.opacity = borne(1 - q * 2.6);
    const so = f.scOpen || f.scHome.concat(1);
    f.sc.el.style.transform = `translate3d(${lerp(f.scHome[0], so[0], k)}px,${lerp(f.scHome[1], so[1], k)}px,0) scale(${lerp(1, so[2], k)})`;
    f.sc.el.style.opacity = f.vue === 'mosaique' ? borne(1 - q * 1.6) : 1;
    const o = borne((q - 0.12) / 0.5); f.barre.style.opacity = o; f.dedans.style.visibility = f.barre.style.visibility = q < 0.02 ? 'hidden' : 'visible';
    for (const n of f.dedans.children) if (n !== f.zone) { n.style.opacity = o; n.style.transform = k === 1 ? '' : `translateY(${(1 - k) * 46}px)`; }
    f.el.classList.toggle('ouverte', f.but === 1 && q > 0.5); f.dedans.inert = f.barre.inert = f.but !== 1;
    if (f.rail && Math.abs(q - (f.qe ?? -1)) > 0.0005) eventail(f);
  }
  /** L'éventail : chaque carte tourne et descend selon sa distance au milieu ; à l'ouverture, elles montent de la main. */
  function eventail(f) {
    const q = Math.max(0, f.s), c0 = f.sx / f.pas; f.qe = borne(q);
    f.vis.forEach((c, i) => {
      const d = i - c0, a = Math.abs(d);
      if (a > 5) { if (!c.loin) { c.loin = true; c.pli.style.visibility = 'hidden'; } return; }
      if (c.loin) { c.loin = false; c.pli.style.visibility = ''; }
      const m = (1 - q) * (H * 0.55 + a * 130), rot = d * (large ? 4 : 5) + (1 - q) * d * 9;
      c.pli.style.transform = `translate3d(${-d * (large ? 12 : 4)}px,${(large ? 9 : 12) * a ** 1.7 + m}px,0) rotate(${rot}deg) scale(${1 - Math.min(a, 1) * 0.07})`;
    });
    const n = borne(Math.round(c0), 0, Math.max(0, f.vis.length - 1));
    if (f.salon) f.salon.dans.inert = f.vis[n] !== f.salon;
    if (n !== f.cur) {
      f.cur = n; if (f.s > 0.8 && f.but === 1) { f.choisi = true; bruit('tic'); }
      if (!f.pret || performance.now() - f.pret > 260) f.pjs.forEach(balance);
      f.pret = performance.now();
    }
    if (f.s > 0.8) affinerMilieu(f);
  }

  // ---------- Aller d'un mode à l'autre ----------
  /** Ouvre la feuille `m` (null : l'accueil). `muet` : demandé par l'historique (touche Retour), pas par la personne. */
  function aller(m, { muet = false, vite = false } = {}) {
    if (m === mode && !vite) { if (m && F[m].vue === 'mosaique') basculer(F[m]); else if (!m) { for (const f of feuilles) f.but = 0; lancer(); } return; }
    const de = mode; mode = m;
    if (m && !F[m].garni) { garnir(F[m]); mesurer(); }
    if (fiche.jeu && !vite) fermerFiche(true);
    // Le même jeu reste au milieu quand on change de mode (si la personne a bougé les cartes : sinon Online s'ouvre sur « Créer le salon »).
    if (de && m && de !== m && F[de].choisi && F[de].rail && F[m].rail) { F[m].choisi = true; const id = F[de].vis[F[de].cur]?.id, k = F[m].vis.findIndex((c) => c.id === id); if (k > 0 || (k === 0 && id !== 'salon')) placer(F[m], k); }
    for (const f of feuilles) { f.but = m === null ? 0 : f.m === m ? 1 : f.i > F[m].i ? -1 : 0; f.el.inert = !!m && f.m !== m; if (vite) { f.s = f.but; f.v = 0; } }
    for (const b of dock.querySelectorAll('button')) b.setAttribute('aria-current', b.dataset.m === m ? 'true' : 'false');
    haut.inert = zoneBande.inert = !!m;
    reseau();
    if (vite) { poserTout(); return; }
    if (m) {
      bruit('monte'); F[m].pjs.forEach((p, i) => saute(p, 90 + i * 70));
      setTimeout(() => { if (mode === m && !el.contains(document.activeElement?.closest?.('input'))) F[m].barre.querySelector('.nv-retour').focus({ preventScroll: true, focusVisible: false }); }, 420);
    } else { bruit('descend'); if (de) F[de].ouvre.focus({ preventScroll: true, focusVisible: false }); }
    if (!muet) surMode(m);
    lancer();
  }
  function placer(f, k) {
    f.cur = borne(k, 0, Math.max(0, f.vis.length - 1)); f.rail.classList.add('libre'); f.rail.scrollLeft = f.cur * f.pas; f.rail.classList.remove('libre');
    if (f.pas <= 1) return; // pas encore mesuré
    f.sx = f.rail.scrollLeft; f.qe = -1; eventail(f);
  }

  /** Glisser une feuille : elle colle au doigt, puis continue sur sa lancée. */
  function glisser(cible, f, enOuvrant) {
    let y0 = 0, s0 = 0, t0 = 0, y1 = 0, vit = 0, actif = false, bouge = false;
    const long = () => (enOuvrant && f.i === 0 ? H * 0.4 : Math.max(f.home[1], H * 0.4));
    cible.addEventListener('pointerdown', (e) => {
      if (e.button || (e.target.closest('button') && !enOuvrant)) return;
      actif = true; bouge = false; y0 = y1 = e.clientY; t0 = e.timeStamp; s0 = f.s; vit = 0;
      try { cible.setPointerCapture(e.pointerId); } catch { /* */ }
      if (enOuvrant) { bruit('appui'); if (!f.garni) { garnir(f); mesurer(); } f.but = 0.05; f.pjs.forEach((p, i) => saute(p, i * 40, 12)); lancer(); }
    });
    cible.addEventListener('pointermove', (e) => {
      if (!actif || large) return;
      if (!bouge && Math.abs(e.clientY - y0) < 7) return;
      if (!bouge) { bouge = true; y0 = e.clientY; s0 = f.s; }
      f.tenu = true;
      const dt = Math.max(1, e.timeStamp - t0); vit = lerp(vit, -(e.clientY - y1) / dt / long() * 1000, 0.5); y1 = e.clientY; t0 = e.timeStamp;
      f.s = borne(s0 - (e.clientY - y0) / long(), 0, 1.03);
      for (const g of feuilles) if (g.i > f.i) { g.tenu = true; g.s = -f.s; }
      poserTout();
    });
    const fin = (e) => {
      if (!actif) return; actif = false;
      for (const g of feuilles) g.tenu = false;
      const revenir = () => { for (const g of feuilles) g.but = !mode ? 0 : g.m === mode ? 1 : g.i > F[mode].i ? -1 : 0; lancer(); };
      if (e.type === 'pointercancel') { revenir(); return; }
      if (!bouge) { // un simple appui : ouvre, sauf si le doigt est sorti de la feuille
        const r = cible.getBoundingClientRect();
        if (!enOuvrant) return;
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12) aller(f.m); else revenir();
        return;
      }
      f.v = vit;
      const cap = f.s + vit * 0.18, ouvert = enOuvrant ? cap > 0.28 : cap > 0.72;
      if (ouvert === (mode === f.m)) revenir(); else aller(ouvert ? f.m : null);
    };
    cible.addEventListener('pointerup', fin); cible.addEventListener('pointercancel', fin);
  }

  // ---------- Rangée de cartes ----------
  function vers(f, k, ms = 420, doux = (t) => 1 - (1 - t) ** 3, apres) {
    k = borne(k, 0, f.vis.length - 1);
    if (calme) { placer(f, k); apres?.(); return; }
    const a = f.rail.scrollLeft, b = k * f.pas, t0 = performance.now(), jeton = f.jeton = {};
    f.rail.classList.add('libre');
    const go = (t) => {
      if (f.jeton !== jeton) return;
      const u = borne((t - t0) / ms); f.rail.scrollLeft = a + (b - a) * doux(u);
      if (u < 1) requestAnimationFrame(go); else { f.rail.classList.remove('libre'); f.jeton = null; apres?.(); }
    };
    requestAnimationFrame(go);
  }
  /** Le dé : les cartes défilent et s'arrêtent sur un jeu de l'envie choisie (pas un outil, ni un des derniers joués). */
  function hasard(f) {
    if (f.jeton) return;
    bruit('appui'); joue(f.barre.querySelector('.nv-de svg'), [{ transform: 'none' }, { transform: 'rotate(540deg)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (f.vue === 'mosaique') basculer(f);
    const derniers = getRecent().slice(0, 3), ok = f.vis.map((c, k) => ({ k, g: gameById(c.id) })).filter((x) => x.g && x.k !== f.cur && !x.g.tags.includes('outils'));
    const frais = ok.filter((x) => !derniers.includes(x.g.id)), choix = frais.length ? frais : ok;
    if (!choix.length) return;
    const loin = choix.filter((x) => Math.abs(x.k - f.cur) >= Math.min(8, f.vis.length / 3)), l = loin.length ? loin : choix;
    const { k } = l[Math.floor(Math.random() * l.length)];
    vers(f, k, 1700, (t) => 1 - (1 - t) ** 4, () => {
      bruit('gagne');
      joue(f.vis[k].el, [{ transform: 'none' }, { transform: 'translateY(-26px) scale(1.05)', offset: 0.4, easing: 'ease-in' }, { transform: 'scale(1.03,.96)', offset: 0.75 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
      f.pjs.forEach((p, i) => saute(p, i * 70, 34));
    });
  }
  const rects = (els) => new Map(els.filter((e) => e.isConnected).map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H));
  const glisse = (r, a) => [{ transform: `translate(${a.left - r.left}px,${a.top - r.top}px) scale(${a.width / r.width})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }];
  /** Glisse chaque élément de son ancienne place à la nouvelle ; les nouveaux surgissent. */
  function flip(els, avant) {
    if (calme) return;
    els.map((e) => [e, e.getBoundingClientRect()]).forEach(([e, r], i) => {
      if (!r.width || r.right < -80 || r.left > W + 80 || r.top > H || r.bottom < 0) return;
      const a = avant.get(e);
      if (a) joue(e, glisse(r, a), { duration: 480, easing: RESSORT_CSS });
      else joue(e, [{ transform: 'translateY(60px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: Math.min(i, 14) * 22, easing: RESSORT_CSS, fill: 'backwards' });
    });
  }
  /** Cartes en éventail <-> tous les jeux d'un coup (avec la recherche) : les mêmes cartes, vues de plus loin. */
  function basculer(f, { vite = false } = {}) {
    const versMos = f.vue === 'cartes'; f.jeton = null; f.rail.classList.remove('libre');
    if (versMos) {
      f.vue = 'mosaique'; f.mos.style.display = ''; f.rail.style.visibility = 'hidden'; f.rail.inert = true;
      f.grille.replaceChildren(); peindreMosaique(f);
      const avant = new Map(f.vis.filter((c, i) => Math.abs(i - f.cur) < 4 && f.tuiles.has(c.id)).map((c) => [f.tuiles.get(c.id), c.pli.getBoundingClientRect()]));
      const t = f.tuiles.get(f.vis[f.cur]?.id); f.mos.scrollTop = t && t.isConnected && f.cur > 5 ? Math.max(0, t.offsetTop - f.mos.clientHeight * 0.35) : 0;
      if (!vite) flip([...f.grille.children], avant);
    } else {
      const avant = rects([...f.grille.children]), milieu = [...avant.keys()][Math.floor(avant.size / 2)]?.dataset.id;
      f.champ.blur(); f.q = ''; f.champ.value = ''; peindreEnvies(f);
      f.vue = 'cartes'; f.mos.style.display = 'none'; f.rail.style.visibility = ''; f.rail.inert = false;
      const ici = f.vis.findIndex((c) => c.id === milieu);
      placer(f, avant.has(f.tuiles.get(f.vis[f.cur]?.id)) || ici < 0 ? f.cur : ici);
      if (!vite) f.vis.forEach((c, i) => { if (Math.abs(i - f.cur) > 3) return; const a = avant.get(f.tuiles.get(c.id)); if (a) joue(c.el, glisse(c.el.getBoundingClientRect(), a), { duration: 460, easing: RESSORT_CSS }); });
      f.pjs.forEach((p, i) => saute(p, 160 + i * 60));
    }
    if (!vite) joue(f.sc.el, [{ opacity: versMos ? 1 : 0 }, { opacity: versMos ? 0 : 1 }], { duration: 200 });
    for (const b of f.cotes) b.style.visibility = versMos ? 'hidden' : '';
    f.bGrille.setAttribute('aria-pressed', versMos ? 'true' : 'false'); f.bGrille.replaceChildren(versMos ? IC.cartes() : IC.loupe());
    f.bGrille.setAttribute('aria-label', versMos ? 'Revenir aux cartes' : 'Chercher, voir tous les jeux'); f.bGrille.title = f.bGrille.getAttribute('aria-label');
    if (!vite) { bruit(versMos ? 'descend' : 'monte'); garderEtat(); }
    poser(f);
  }

  // ---------- Fiche : la carte grandit, et revient exactement où elle était ----------
  /** Diep.io et Slither.io ont leur propre menu plein écran : en Local, il s'ouvre tout de suite, sans passer par la fiche. */
  const menuDirect = (f, id) => f.m === 'local' && (id === 'diep' || id === 'slither');
  function toucher(f, id, src) {
    if (menuDirect(f, id)) { f.choisi = true; partir(src, f.m, () => ouvrir(id)); return; }
    ouvrirFiche(f, id, src);
  }
  function ouvrirFiche(f, id, src, vite) {
    f.choisi = true; // ouvrir un jeu = l'avoir choisi : il reste au milieu quand on change de mode
    const g = gameById(id), M = MODES[f.m];
    const modes = ORDRE.filter((m) => m !== f.m && (m === 'tv' || base[m]().includes(g)));
    Object.assign(fiche, { jeu: g, src, feuille: f, f: vite ? 1 : 0, v: 0, but: 1, tenu: false });
    for (const [k, v] of Object.entries({ ...couleurs(g), '--c': M.c, '--t': M.t })) fe.style.setProperty(k, v);
    delete fv.dataset.fin; fv.replaceChildren(vitre(g)); fv.firstChild.loading = 'eager'; affiner(fv, g.id); fn.textContent = g.name;
    const regles = h('div', { class: 'nv-regles rules', hidden: true }, (g.rules && g.rules.length ? g.rules : [g.desc]).map((r) => h('p', { html: r })));
    const bRegles = h('button', { class: 'nv-lien nv-bregles', 'aria-expanded': 'false', onclick: () => { regles.hidden = !regles.hidden; bRegles.setAttribute('aria-expanded', regles.hidden ? 'false' : 'true'); bruit('descend'); changerFiche(regles.hidden ? null : bRegles); } }, 'Comment on joue', IC.bas());
    const jouer = h('button', { class: 'nv-jouer loc-play', onclick: () => jouerA(jouer, f.m, g) }, M.jouer);
    fc.replaceChildren(h('p', { class: 'nv-desc' }, g.desc),
      h('div', { class: 'nv-faits' }, h('span', null, joueursText(g)), dureeText(g.id) ? h('span', null, DUREE[g.id] >= 60 ? 'Toute la soirée' : `Environ ${DUREE[g.id]} min`) : null),
      jouer, h('div', { class: 'nv-autres' }, modes.map((m) => h('button', { 'data-m': m, onclick: (e) => jouerA(e.currentTarget, m, g) }, MODES[m].autre))), bRegles, regles);
    fc.scrollTop = 0; peindreEtoile();
    fe.style.display = 'block'; f.el.inert = dock.inert = true;
    mesurerFiche();
    if (vite) { poserFiche(); return; }
    bruit('appui'); bruit('monte'); lancer(); garderEtat();
    setTimeout(() => { if (fiche.jeu === g && fiche.but === 1) jouer.focus({ preventScroll: true, focusVisible: false }); }, 350);
  }
  function mesurerFiche() {
    const s = fiche.src, R = s.getBoundingClientRect(), V = s.querySelector('.nv-vit').getBoundingClientRect(), B = s.querySelector('b'), rb = B.getBoundingClientRect(), taille = parseFloat(getComputedStyle(B).fontSize);
    const w = large ? Math.min(980, W - 80) : W, fs = Math.min(H < 480 ? 30 : large ? 48 : 38, (large ? w * 0.46 - 44 : W - 44) / Math.max(6, fiche.jeu.name.length) * 1.85);
    const sb = parseFloat(getComputedStyle(dock).getPropertyValue('--bas')) || 0, mini = large ? 0 : Math.max(120, H * 0.2);
    fc.style.width = (large ? w * 0.5 : W) + 'px'; fc.style.maxHeight = (large ? H - 40 - fs - 60 : H - mini - fs - 54 - sb) + 'px';
    const hc = fc.offsetHeight, hh = large ? Math.min(H - 16, Math.max(470, hc + fs + 70)) : H;
    const vh = large ? hh - 24 : Math.max(mini, H - hc - fs - 54 - sb);
    fiche.g = {
      r0: [R.left, R.top, R.width, R.height, s.classList.contains('nv-tuile') ? 20 : 30], r1: large ? [(W - w) / 2, (H - hh) / 2, w, hh, 36] : [0, 0, W, H, 0],
      v0: [V.left - R.left, V.top - R.top, V.width, V.height, 20], v1: large ? [12, 12, w * 0.5 - 12, vh, 26] : [0, 0, W, vh, 0],
      n0: [rb.left - R.left, rb.top - R.top + (rb.height - taille) / 2, taille / fs], n1: large ? [w * 0.5 + 22, Math.max(18, (hh - hc - fs - 4) / 2), 1] : [22, vh + 20, 1],
    };
    fn.style.fontSize = fs + 'px'; fc.style.left = (large ? w * 0.5 : 0) + 'px'; fc.style.top = fiche.g.n1[1] + fs + 18 + 'px';
    fc.classList.toggle('defile', fc.scrollHeight > fc.clientHeight + 2);
  }
  /** Règles dépliées ou repliées : l'image se serre ou s'agrandit pour leur laisser la place. */
  function changerFiche(montrer) {
    const a = fiche.g, top0 = parseFloat(fc.style.top); mesurerFiche();
    const b = fiche.g, top1 = parseFloat(fc.style.top); if (calme) { if (montrer) fc.scrollTop = montrer.offsetTop - 6; poserFiche(); return; }
    const t0 = performance.now(), jeton = fiche.jeton = {};
    if (montrer && fc.classList.contains('defile')) fc.scrollTo({ top: montrer.offsetTop - 6, behavior: 'smooth' });
    const go = (t) => {
      if (fiche.jeton !== jeton || !fiche.jeu) return;
      const u = 1 - (1 - borne((t - t0) / 280)) ** 3;
      fiche.g = u >= 1 ? b : { ...b, r1: mel(a.r1, b.r1, u), v1: mel(a.v1, b.v1, u), n1: mel(a.n1, b.n1, u) };
      fc.style.top = lerp(top0, top1, u) + 'px'; poserFiche(); if (u < 1) requestAnimationFrame(go);
    };
    go(t0);
  }
  function poserFiche() {
    if (!fiche.jeu) return;
    if (fiche.but === 0 && fiche.f === 0) { finFiche(); return; }
    const t = fiche.f, q = borne(t), g = fiche.g, r = mel(g.r0, g.r1, t), v = mel(g.v0, g.v1, t), n = mel(g.n0, g.n1, t);
    Object.assign(fe.style, { transform: `translate3d(${r[0]}px,${r[1]}px,0)`, width: r[2] + 'px', height: r[3] + 'px', borderRadius: Math.max(0, r[4]) + 'px' });
    Object.assign(fv.style, { left: v[0] + 'px', top: v[1] + 'px', width: v[2] + 'px', height: Math.max(0, v[3]) + 'px', borderRadius: Math.max(0, v[4]) + 'px' });
    fn.style.transform = `translate3d(${n[0]}px,${n[1]}px,0) scale(${n[2]})`;
    fc.style.opacity = borne((q - 0.45) / 0.4); fc.style.transform = t === 1 ? '' : `translateY(${(1 - t) * 60}px)`;
    const o = borne((q - 0.5) * 2); for (const b of fe.querySelectorAll('.nv-rond')) b.style.opacity = o;
    voile.style.opacity = q * 0.45; voile.style.pointerEvents = q > 0.5 ? 'auto' : 'none';
  }
  function finFiche() {
    const { src, feuille } = fiche;
    fe.style.display = 'none'; fiche.jeu = null; voile.style.opacity = 0; voile.style.pointerEvents = 'none';
    feuille.el.inert = !!mode && mode !== feuille.m; dock.inert = !mode;
    if (fiche.favs) { fiche.favs = false; peindreEnvies(feuille); if (feuille.envie === 'favs') trier(feuille); }
    src.focus?.({ preventScroll: true, focusVisible: false });
  }
  function fermerFiche(muet) {
    if (!fiche.jeu || fiche.but === 0) return;
    const R = fiche.src.getBoundingClientRect(); if (R.width) { fiche.g.r0[0] = R.left; fiche.g.r0[1] = R.top; }
    fiche.but = 0; fiche.jeton = null; if (!muet) { bruit('descend'); garderEtat(); }
    lancer();
  }
  function peindreEtoile() {
    const on = isFav(fiche.jeu.id), l = on ? `Retirer ${fiche.jeu.name} des favoris` : `Ajouter ${fiche.jeu.name} aux favoris`;
    fetoile.classList.toggle('on', on); fetoile.setAttribute('aria-pressed', on ? 'true' : 'false'); fetoile.setAttribute('aria-label', l); fetoile.title = l;
  }
  function basculerFavori() {
    const g = fiche.jeu; if (!g) return;
    const on = toggleFav(g.id); fiche.favs = true; peindreEtoile(); sfx.pop(); buzz(15);
    joue(fetoile, [{ transform: 'none' }, { transform: 'scale(1.35) rotate(-12deg)', offset: 0.4 }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
    toast(on ? `${g.name} ajouté aux favoris` : `${g.name} retiré des favoris`, 1800);
  }
  { // tirer la fiche vers le bas pour la refermer
    let y0 = null, y1 = 0, t0 = 0, vit = 0;
    fe.addEventListener('pointerdown', (e) => {
      if (e.button || large || e.target.closest('button') || (e.target.closest('.nv-corps.defile'))) return;
      y0 = y1 = e.clientY; t0 = e.timeStamp; vit = 0; try { fe.setPointerCapture(e.pointerId); } catch { /* */ }
    });
    fe.addEventListener('pointermove', (e) => {
      if (y0 === null || fiche.but === 0) return;
      const d = e.clientY - y0; if (Math.abs(d) < 6 && !fiche.tenu) return;
      vit = lerp(vit, -(e.clientY - y1) / Math.max(1, e.timeStamp - t0) / (H * 0.7) * 1000, 0.5); y1 = e.clientY; t0 = e.timeStamp;
      fiche.tenu = true; fiche.f = borne(1 - d / (H * 0.7), 0, 1.02); poserFiche();
    });
    const fin = () => { if (y0 === null) return; y0 = null; if (!fiche.tenu) return; fiche.tenu = false; fiche.v = vit; if (fiche.f + vit * 0.18 < 0.75) fermerFiche(); else lancer(); };
    fe.addEventListener('pointerup', fin); fe.addEventListener('pointercancel', fin);
  }

  // ---------- Jouer : la couleur du bouton inonde l'écran, le jeu est derrière ----------
  let enRoute = false;
  async function partir(btn, m, aFaire) {
    if (enRoute) return;
    enRoute = true; sfx.unlock(); bruit('appui');
    const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, R = Math.hypot(innerWidth, innerHeight);
    garderEtat();
    if (calme || lite) { try { await aFaire(); } finally { enRoute = false; } return; }
    const flot = h('div', { class: 'nv-flot', style: { background: MODES[m].c } });
    document.body.append(flot);
    joue(flot, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], { duration: 400, easing: 'cubic-bezier(.5,0,.2,1)' });
    await new Promise((ok) => setTimeout(ok, 390));
    const secours = setTimeout(() => flot.remove(), 6000);
    try { await aFaire(); } catch (e) { console.error(e); } finally {
      enRoute = false; clearTimeout(secours);
      requestAnimationFrame(() => { const a = joue(flot, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); if (a) a.finished.then(() => flot.remove(), () => flot.remove()); else flot.remove(); });
    }
  }
  function jouerA(btn, m, g) {
    if (m === 'tv') { aller('tv'); return; }
    if (m === 'local') { partir(btn, m, () => ouvrir(g.id)); return; }
    creerAvec(btn, g);
  }
  async function creerAvec(btn, g) {
    if (!await avoirPrenom('Créer le salon')) return;
    partir(btn, 'online', async () => {
      try {
        await loadGames();
        const og = cat.ONLINE_GAMES.find((x) => cat.localIdOf(x.id) === g.id);
        if (!og) { toast('Pas de version en ligne trouvée'); return; }
        await ouvrir('online', { create: true, game: og.id });
      } catch { toast('Impossible de charger les jeux en ligne'); }
    });
  }
  async function rejoindre(code, champ, viaTv) {
    if (!await avoirPrenom('Rejoindre le salon')) { champ.value = ''; avecRelais((r) => r.relayForget()); return; }
    partir(champ, viaTv ? 'tv' : 'online', () => ouvrir('online', { join: code, ...(viaTv ? { viaTv: true } : {}) }));
  }
  /** Le prénom est demandé une seule fois, au moment où il sert. */
  async function avoirPrenom(bouton) {
    const ecrit = F.online.salon && nettoyerPrenom(F.online.salon.champ.value);
    if (ecrit) { setName(ecrit); return ecrit; }
    if (getName()) return getName();
    const champ = h('input', { class: 'input', placeholder: 'Ton prénom', maxlength: '16', autocomplete: 'nickname', enterkeyhint: 'go', 'aria-label': 'Ton prénom' });
    const v = await modal({
      title: 'Comment tu t\'appelles ?', content: champ, actions: [{ label: 'Annuler', value: null }, { label: bouton, value: () => champ.value, primary: true }],
      onOpen: (fermer) => { champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') fermer(champ.value); }); setTimeout(() => champ.focus(), 50); },
    });
    const n = nettoyerPrenom(v);
    if (n) { setName(n); return n; }
    if (v !== null) toast('Entre ton prénom');
    return null;
  }

  // ---------- Réseau préparé d'avance : créer ou rejoindre un salon va plus vite ----------
  let relais = null;
  const avecRelais = (fn) => { import('./online/relay.js').then((r) => { relais = r; if (!fini.signal.aborted) fn(r); }).catch(() => {}); };
  function reseau() {
    if (mode === 'online' || mode === 'tv') {
      const m = mode;
      avecRelais((r) => { if (mode === m) r.relayWarm(); });
      setTimeout(() => { if (mode === m && !fini.signal.aborted) import('./online/room.js').then((r) => r.prechauffer?.()).catch(() => {}); }, 500);
    } else if (relais) relais.relayCool();
  }

  // ---------- État gardé dans l'historique ----------
  function lireEtat() {
    const f = mode && F[mode]; if (!f || !f.rail) return {};
    const e = {}; if (f.envie !== 'tout') e.envie = f.envie; if (f.vue === 'mosaique') e.vue = 'mosaique'; if (f.q) e.q = f.q;
    const id = f.vis[f.cur]?.id; if (id) e.jeu = id;
    if (fiche.jeu && fiche.but === 1) { e.fiche = fiche.jeu.id; if (f.vue === 'cartes') e.jeu = fiche.jeu.id; }
    return e;
  }
  function garderEtat() { if (mode) surEtat(lireEtat()); }
  function remettre(f, e) {
    if (!f.rail) return;
    if (e.envie && e.envie !== f.envie && jeuxDe(f, e.envie).length) { f.envie = e.envie; peindreEnvies(f); trier(f, true); }
    const k = f.vis.findIndex((c) => c.id === e.jeu); if (k >= 0) placer(f, k);
    if (e.vue === 'mosaique' && f.vue === 'cartes') { f.q = e.q || ''; f.champ.value = f.q; basculer(f, { vite: true }); if (f.q) peindreMosaique(f); }
    if (e.fiche && gameById(e.fiche) && !menuDirect(f, e.fiche)) { const src = f.vue === 'mosaique' ? f.tuiles.get(e.fiche) : f.vis[f.cur]?.id === e.fiche ? f.vis[f.cur].pli : null; if (src && src.isConnected) ouvrirFiche(f, e.fiche, src, true); }
    if (e.code) setTimeout(() => f.code?.focus({ preventScroll: true }), 60);
  }

  // ---------- Branchements ----------
  for (const f of feuilles) {
    glisser(f.ouvre, f, true); glisser(f.barre, f, false);
    f.ouvre.addEventListener('click', (e) => { if (e.detail === 0) aller(f.m); }); // clavier, télécommande
    f.ouvre.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !mode) { if (!f.garni) { garnir(f); mesurer(); } f.but = 0.045; f.pjs.forEach((p, i) => saute(p, i * 60, 18)); lancer(); } });
    f.ouvre.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !mode && !f.tenu) { f.but = 0; lancer(); } });
  }
  voile.addEventListener('click', () => fermerFiche());
  // En capture : une fenêtre ouverte est encore là quand on regarde (sinon son Échap fermerait aussi la feuille).
  sur(window, 'keydown', (e) => {
    if (!el.isConnected || enRoute || document.querySelector('.modal-overlay')) return;
    const f = mode && F[mode], ecrit = e.target.matches?.('input');
    if (e.key === 'Escape') { if (!retour()) { if (mode) aller(null); } return; }
    if (ecrit || e.ctrlKey || e.metaKey || e.altKey) return;
    const sens = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!mode) { // accueil : les flèches passent d'une feuille à l'autre
      if (!sens) return;
      const i = feuilles.findIndex((x) => x.ouvre === document.activeElement);
      if (i < 0 && document.activeElement !== document.body) return;
      e.preventDefault(); feuilles[borne(i < 0 ? 0 : i + sens, 0, 2)].ouvre.focus();
      return;
    }
    if (!f?.rail || fiche.jeu) return;
    if (/^\p{L}$/u.test(e.key)) { if (f.vue === 'cartes') basculer(f); f.champ.focus(); return; } // taper une lettre = chercher
    if (f.vue !== 'cartes') return;
    if (/^Arrow(Left|Right)$/.test(e.key) && !e.target.closest('.nv-dock, .nv-envies')) { e.preventDefault(); vers(f, f.cur + sens, 240); }
    else if (e.key === 'Enter' && !e.target.closest('button:not(.nv-retour)') && f.vis[f.cur] && f.vis[f.cur].id !== 'salon') { e.preventDefault(); toucher(f, f.vis[f.cur].id, f.vis[f.cur].pli); }
  }, { capture: true });
  /** Touche Retour : referme la fiche, puis la mosaïque. false = rien à refermer ici. */
  function retour() {
    if (fiche.jeu && fiche.but === 1) { fermerFiche(); return true; }
    if (mode && F[mode].vue === 'mosaique') { basculer(F[mode]); return true; }
    return false;
  }
  // Clavier du téléphone ouvert : l'écran rétrécit, la scène garde sa taille (sinon les cartes s'écrasent pendant qu'on tape).
  const enTrain = () => el.contains(document.activeElement) && document.activeElement.matches('input');
  sur(window, 'resize', () => {
    if (enTrain() && el.clientWidth === W) { el.style.height = H + 'px'; el.style.bottom = 'auto'; return; }
    el.style.height = el.style.bottom = ''; mesurer(); if (fiche.jeu) { mesurerFiche(); poserFiche(); }
  });
  el.addEventListener('focusout', () => setTimeout(() => {
    if (enTrain() || fini.signal.aborted) return;
    for (const x of [el, ...feuilles.flatMap((f) => [f.el, f.dedans])]) x.scrollTop = 0; // le navigateur a pu les faire défiler vers le champ
    window.scrollTo(0, 0);
    if (el.style.height) { el.style.height = el.style.bottom = ''; mesurer(); }
  }, 60));

  // ---------- Petite vie : regard, clignements, téléphone qu'on se passe ----------
  let attente = 0;
  const regarder = (e) => {
    if (attente || calme || lite) return;
    attente = requestAnimationFrame(() => {
      attente = 0;
      for (const f of feuilles) {
        if (f.s < 0 || (mode && f.m !== mode)) continue;
        f.sc.persos.forEach((p, i) => { const r = f.pjs[i].getBoundingClientRect(); p.regarder((e.clientX - r.left - r.width / 2) / 130, (e.clientY - r.top - r.height * 0.3) / 130); });
      }
    });
  };
  sur(window, 'pointermove', regarder, { passive: true }); sur(window, 'pointerdown', regarder, { passive: true });
  const passe = F.local.sc.passe, PX = [48, 119, 192];
  let chez = 1; passe.style.transform = `translate(${PX[1]}px,112px)`;
  function passer() {
    const a = PX[chez]; chez = (chez + 1) % 3; const b = PX[chez];
    joue(passe, [{ transform: `translate(${a}px,112px)` }, { transform: `translate(${(a + b) / 2}px,2px) rotate(200deg)`, easing: 'ease-in' }, { transform: `translate(${b}px,112px) rotate(360deg)` }], { duration: 640, easing: 'ease-out' });
    passe.style.transform = `translate(${b}px,112px)`; setTimeout(() => saute(F.local.pjs[chez], 0, 12), 520);
  }
  const minuteurs = calme || lite ? [] : [
    setInterval(() => { if (document.hidden || fiche.jeu) return; const l = (mode ? [F[mode]] : feuilles).flatMap((f) => f.sc.persos); if (l.length) l[Math.floor(Math.random() * l.length)].cligner(); }, 900),
    setInterval(() => { if (!document.hidden && !fiche.jeu && (!mode || mode === 'local')) passer(); }, 3200),
  ];
  const logoSaute = () => feuilles.forEach((f) => f.pjs.forEach((p, i) => saute(p, i * 60 + f.i * 90)));
  logo.addEventListener('click', logoSaute);

  function majBande() { const b = bandeau(); zoneBande.replaceChildren(...(b ? [b] : [])); if (el.isConnected) mesurer(); }

  // ---------- Départ (une fois l'élément dans la page) ----------
  function demarrer() {
    const b = bandeau(); if (b) zoneBande.replaceChildren(b);
    toutRefaire();
    if (mode) garnir(F[mode]);
    mesurer();
    const m = mode;
    if (m) { mode = null; aller(m, { muet: true, vite: true }); remettre(F[m], etat); }
    else if (entree && !calme) {
      for (const f of feuilles) { f.s = -1; f.but = -1; }
      poserTout();
      feuilles.forEach((f, i) => setTimeout(() => { if (fini.signal.aborted) return; if (!mode) f.but = 0; f.pjs.forEach((p, k) => saute(p, 260 + k * 80)); lancer(); }, 40 + i * 90));
    }
    if (entree === 'retour' && m && fiche.jeu && !calme && !lite) { // on revient d'une partie : la couleur se retire dans le bouton
      const r = fc.querySelector('.nv-jouer').getBoundingClientRect(), c = `at ${r.left + r.width / 2}px ${r.top + r.height / 2}px`, flot = h('div', { class: 'nv-flot', style: { background: MODES[m].c } });
      document.body.append(flot);
      const a = joue(flot, [{ clipPath: `circle(${Math.hypot(W, H)}px ${c})` }, { clipPath: `circle(0px ${c})` }], { duration: 420, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
      if (a) a.finished.then(() => flot.remove(), () => flot.remove()); else flot.remove();
    }
    document.fonts?.ready.then(() => { if (!fini.signal.aborted) mesurer(); });
    peupler(feuilles.map((f) => f.sc), !lite).then(() => { if (m === null && entree) logoSaute(); }).catch((e) => console.warn(e));
    // Les autres feuilles se remplissent au calme : elles sont prêtes quand on les touche.
    const calmement = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
    setTimeout(() => feuilles.forEach((f) => calmement(() => { if (!f.garni && !fini.signal.aborted) { garnir(f); mesurer(); } })), 700);
  }
  function detruire() {
    fini.abort(); cancelAnimationFrame(boucle); boucle = 0; minuteurs.forEach(clearInterval);
    for (const f of feuilles) f.sc.persos.forEach((p) => p.destroy());
    if (relais) relais.relayCool();
    document.documentElement.classList.remove('nv-actif');
  }
  // Pour les tests : où en est chaque feuille, la carte du milieu, la fiche.
  el.__nav = () => ({ mode, s: Object.fromEntries(feuilles.map((f) => [f.m, f.s])), carte: mode && F[mode].vis[F[mode].cur]?.id, n: mode ? F[mode].vis.length : 0, vue: mode && F[mode].vue, fiche: fiche.jeu && fiche.jeu.id, f: fiche.f, bouge: !!boucle || !!(mode && F[mode].jeton) });
  return { el, demarrer, aller, retour, etat: lireEtat, mode: () => mode, majBande, remettre: (e) => mode && remettre(F[mode], e), detruire };
}
