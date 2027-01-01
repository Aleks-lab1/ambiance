// Point d'entrée : accueil, navigation, réglages, installation PWA.
import { h, mount, modal, toast, toggleRow, confirmBox, keepAwake, setText } from './ui.js';
import { settings, saveSettings, get, set, resetSeen, getName } from './store.js';
import { GAMES, gameById } from './games/index.js';
import { isSilent, setSilent, hiddenWhenSilent } from './silent.js';
import { ensureAdult } from './common.js';
import { isFav, toggleFav } from './favorites.js';
import { sfx, buzz } from './sfx.js';
import { THEMES, THEME_CATS, themeById, applyTheme, setTheme, themeSwatch, gameColors } from './themes.js';
import { pushRecent } from './finder.js';
import { loadHost, clearHost, loadSeat, clearSeat, resumeText, hebergeEncore } from './online/save.js';
import { creerAccueil, demanderPrenom, MODES } from './accueil.js';
import { calm } from './rangees.js';
import { loadCss } from './css.js';
import { rangeeSouris } from './online/souris.js';
import { proposerMaj } from './maj.js';

// Jeu du radeau en 3D (en construction) : page #/radeau, moteur 3D chargé seulement à l'ouverture.
const RADEAU_META = { id: 'radeau', name: 'Radeau 3D', emoji: '🚢', colors: ['#36a6e5', '#97ce2d'], load: () => import('./radeau/page.js') };
// Manette-téléphone du radeau (SPEC.md §45) : page #/manette?salle=CODE ouverte par le QR code de la télé.
// Personnage des joueurs (en construction) : écran « Ton personnage » (#/perso, js/perso-ecran.js).
const PERSO_META = { id: 'perso', name: 'Ton personnage', emoji: '🙂', colors: ['#ff4d8d', '#7c5cff'], load: () => import('./perso-ecran.js') };
const BOTS_META = { id: 'bots', name: 'Essai avec des bots', emoji: '🤖', colors: ['#7c5cff', '#2a7bff'], load: () => import('./bots/page.js') };
const MANETTE_META = { id: 'manette', name: 'Manette', emoji: '🎮', colors: ['#36a6e5', '#97ce2d'], load: () => import('./radeau/manette.js') };

const ONLINE_META = {
  id: 'online', name: 'Online', emoji: '🌐', colors: ['#2a7bff', '#ff4d8d'],
  rules: [
    'Un joueur <b>crée le salon</b> et obtient un code de 4 lettres (et un QR code). Les autres touchent <b>Rejoindre le salon</b> et entrent ce code : chacun joue sur son propre téléphone.',
    `Tous les jeux d'Ambiance se jouent en ligne : celui qui a créé le salon lance les jeux parmi les ${GAMES.length}, les autres votent pour ceux qu'ils veulent (dessin, quiz, bluff, jeux en équipes, Loup-garou, Bataille navale, Yam's…).`,
    'Dans certains jeux, un seul joueur agit à la fois (celui dont c\'est le tour, ou l\'hôte) : les autres suivent la partie en direct sur leur téléphone.',
    'Ça marche en Wi-Fi comme en 4G/5G, même si vous n\'êtes pas au même endroit. Si l\'hôte ferme l\'appli (ou si son téléphone se verrouille), il reprend la partie là où elle en était : les autres patientent et reviennent tout seuls, avec leurs points.',
  ],
  load: () => import('./online/room.js'),
};

// ---------------- Favoris ----------------
function favLabel(g, on) { return on ? `Retirer ${g.name} des favoris` : `Ajouter ${g.name} aux favoris`; }

/** Bascule le favori d'un jeu et met à jour le bouton étoile. */
function flipFav(g, btn) {
  const on = toggleFav(g.id);
  setText(btn, on ? '★' : '☆');
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', favLabel(g, on));
  btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
  sfx.pop(); buzz(15);
  toast(on ? `⭐ ${g.name} ajouté aux favoris` : `${g.name} retiré des favoris`, 1800);
  return on;
}

function starButton(g, cls) {
  const on = isFav(g.id);
  const btn = h('button', { class: cls + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-label': favLabel(g, on), title: 'Favori' }, on ? '★' : '☆');
  btn.addEventListener('click', (e) => { e.stopPropagation(); flipFav(g, btn); });
  return btn;
}

// ---------------- Navigation ----------------
let current = null;      // { cleanup, guard, state, url }
let navToken = 0;
let bypassGuard = false;
let inBack = false; // vrai pendant que l'écran gère la touche Retour (voir saveState)

// Accueil et choix des jeux (js/accueil.js) : une seule scène pour l'accueil, #/local, #/online et #/tv.
let accueil = null;

function teardown() {
  if ((current == null ? void 0 : current.cleanup)) { try { current.cleanup(); } catch (e) { console.error(e); } }
  current = null;
  keepAwake(false);
  document.body.classList.remove('in-game');
}
function quitterAccueil() { if (accueil) { accueil.detruire(); accueil = null; } }

function urlFor(id, opts) {
  if (id === 'local') return '#/local';
  if (id === 'radeau') { // garde ?debug=1 (outils de réglage) et ?tv=1 (profil télé, SPEC.md §44)
    const q = [(opts == null ? void 0 : opts.debug) ? 'debug=1' : '', (opts == null ? void 0 : opts.tv) ? 'tv=1' : ''].filter(Boolean).join('&');
    return '#/radeau' + (q ? '?' + q : '');
  }
  if (id === 'manette') return '#/manette' + ((opts == null ? void 0 : opts.salle) ? '?salle=' + opts.salle : '') + ((opts == null ? void 0 : opts.debug) ? ((opts == null ? void 0 : opts.salle) ? '&' : '?') + 'debug=1' : '');
  if (id === 'online') return (opts == null ? void 0 : opts.join) ? '#/join/' + opts.join + (opts.viaTv ? '/tv' : '') : (opts == null ? void 0 : opts.tv) ? '#/tv' + (typeof opts.tv === 'string' ? '/' + opts.tv : '') : '#/online';
  return '#/' + id + ((opts == null ? void 0 : opts.online) ? '/online' : '');
}

/** Feuille de l'accueil qui montre cet écran (« local », « online », « tv »), ou null : c'est un jeu, un salon, une autre page. */
function feuilleDe(id, opts) {
  if (id === 'local') return 'local';
  if (id !== 'online' || opts.join || opts.create || opts.resume || opts.lancer || typeof opts.tv === 'string') return null;
  const m = opts.tv ? 'tv' : 'online';
  return hebergeEncore(m === 'tv') ? null : m; // page de l'hôte rechargée : la partie reprend toute seule (js/online/room.js)
}
const versFeuille = (m) => (m === 'tv' ? ['online', { tv: true }] : [m, {}]);

/** Ouvre une feuille de l'accueil : celle qui est là s'anime, sinon l'accueil est refait avec cette feuille ouverte. */
function ouvrirFeuille(m, opts, push, surAccueil) {
  teardown();
  ++navToken;
  const [id, base] = versFeuille(m);
  const { join, joinPrompt, parAccueil, ...reste } = opts;
  const o = { ...reste, ...base, ...(joinPrompt ? { code: true } : {}), ...(parAccueil || surAccueil ? { parAccueil: true } : {}) };
  const state = { screen: id, opts: o }, url = urlFor(id, o);
  if (push) history.pushState(state, '', url);
  document.title = `${MODES[m].nom} — Ambiance`;
  current = { cleanup: null, guard: null, state, url, back: () => !!accueil && accueil.retour(), feuille: m };
  if (accueil) { if (accueil.mode() !== m) { accueil.aller(m, { muet: true }); accueil.remettre(o); } } else monterAccueil(m, o, push ? null : 'retour');
}

/** Créer ou rejoindre un salon sans prénom (lien ou QR code reçu, premier jeu en ligne) : on le demande, puis on entre. */
async function entrerAvecPrenom(opts, push) {
  if (!push) { teardown(); history.replaceState({ screen: 'home' }, '', location.pathname + location.search); } // lien ouvert pendant que l'appli tourne
  if (!current && !accueil) renderHome();
  const token = ++navToken;
  // Pendant qu'on tape, on frappe déjà à la porte du salon (sans se présenter) : l'entrée est presque immédiate.
  const relais = opts.join ? import('./online/relay.js').then((r) => { r.relayWarm(); r.relayPrepare(opts.join); return r; }).catch(() => null) : null;
  const n = await demanderPrenom(opts.join ? 'Rejoindre le salon' : 'Créer le salon', opts.join ? `Tu es invité dans le salon ${opts.join}.` : '');
  if (n && token === navToken) { openScreen('online', opts, true); return; }
  (relais == null ? void 0 : relais.then((r) => { if (r) { r.relayForget(); r.relayCool(); } }));
}

async function openScreen(id, opts = {}, push = true) {
  const feuille = feuilleDe(id, opts);
  if (feuille) { ouvrirFeuille(feuille, opts, push); return; }
  if (id === 'online' && !getName() && (opts.create || (opts.join == null ? void 0 : opts.join.length) === 4)) { entrerAvecPrenom(opts, push); return; }
  const menu = id === 'online' || id === 'radeau' || id === 'manette' || id === 'perso' || id === 'bots'; // écrans de mode (et les pages du radeau, du personnage), pas des jeux
  const meta = id === 'online' ? ONLINE_META : id === 'radeau' ? RADEAU_META : id === 'manette' ? MANETTE_META : id === 'perso' ? PERSO_META : id === 'bots' ? BOTS_META : gameById(id);
  if (!meta) { renderHome(); return; }
  if (!menu) pushRecent(id);
  teardown();
  const avant = push ? (history.state == null ? void 0 : history.state.screen) : (history.state == null ? void 0 : history.state.avant); // la page d'où l'on vient (voir versAccueil)
  const state = { screen: id, opts, avant };
  const url = urlFor(id, opts);
  if (push) history.pushState(state, '', url);
  const token = ++navToken;
  const gc = gameColors(id, meta.colors);
  const root = h('div', { class: 'screen game-screen', style: { '--g1': gc[0], '--g2': gc[1] } });
  quitterAccueil();
  mount(root);
  document.title = `${meta.name} — Ambiance`;
  document.body.classList.add('in-game');
  // Feuilles de style de l'écran (js/css.js) : chargées en même temps que son code.
  const css = loadCss('jeux', ...(id === 'radeau' || id === 'manette' ? ['radeau'] : id === 'online' || opts.online ? ['tele'] : []));
  let mod;
  try { [mod] = await Promise.all([meta.load(), css]); } catch (e) {
    console.error(e);
    root.replaceChildren(h('div', { class: 'big-center' }, h('div', { class: 'hero-emo' }, '😵'), h('p', null, 'Impossible de charger le jeu.'), h('button', { class: 'btn', onclick: goHome }, 'Retour')));
    return;
  }
  if (token !== navToken) return;
  current = { cleanup: null, guard: null, state, url };
  const ctx = {
    root, meta, opts,
    exit: () => { bypassGuard = true; goHome(); },
    // Fin d'un salon (partie fermée, code introuvable…) : la feuille « online » ou « tv », ou la page d'où l'on venait.
    versAccueil: (m) => {
      if (token !== navToken) return;
      if (avant && avant !== 'home') { bypassGuard = true; goHome(); return; }
      ouvrirFeuille(m, {}, false, avant === 'home');
      history.replaceState(current.state, '', current.url);
    },
    setGuard: (msg) => { if (current) current.guard = msg; },
    // Touche Retour (télécommande, historique) : fn() → true si l'écran l'a gérée (on reste sur la page).
    setBack: (fn) => { if (current) current.back = fn; },
    // État de l'écran gardé dans l'historique : retrouvé en revenant sur cette page.
    saveState: (o) => {
      if (!current || current.state.screen !== id) return;
      current.state = { screen: id, opts: o };
      // Pendant un Retour géré par l'écran, l'historique est déjà sur la page d'avant : ne pas l'écraser
      // (l'accueil disparaissait de l'historique) ; popstate remet cette page avec current.state juste après.
      if (inBack) return;
      try { history.replaceState(current.state, '', current.url); } catch { /* */ }
    },
    open: (gid, o) => openScreen(gid, o, true),
    favButton: menu ? null : () => starButton(meta, 'icon-btn fav-top'),
  };
  keepAwake(true);
  try {
    current.cleanup = mod.start(ctx) || null;
  } catch (e) {
    console.error(e);
    toast('Oups, une erreur est survenue');
  }
}

function goHome() {
  if (history.state && history.state.screen && history.state.screen !== 'home') history.back();
  else { teardown(); renderHome(); }
}

window.addEventListener('popstate', async (e) => {
  let st = e.state;
  const lien = !st; // nouvelle adresse (lien ouvert), pas la touche Retour : elle ne referme pas une fiche, elle change de page
  if (!st) {
    // Navigation par changement d'ancre (lien #/jeu ouvert alors que l'appli tourne déjà).
    const t = parseHash();
    st = t ? { screen: t.id, opts: t.opts } : { screen: 'home' };
    history.replaceState(st, '', location.href);
  }
  if (current && current.back && !bypassGuard && !lien) {
    inBack = true;
    let gere = false;
    try { gere = current.back(); } finally { inBack = false; }
    if (gere) { history.pushState(current.state, '', current.url); return; }
  }
  if (current && current.guard && !bypassGuard) {
    const { state, url, guard } = current;
    history.pushState(state, '', url);
    const ok = await confirmBox(typeof guard === 'function' ? guard() : guard, { ok: 'Quitter', cancel: 'Rester' });
    if (ok) { bypassGuard = true; history.back(); }
    return;
  }
  bypassGuard = false;
  if (st.screen === 'home') { teardown(); if (accueil) { ++navToken; accueil.aller(null, { muet: true }); document.title = TITRE; } else renderHome(); }
  else openScreen(st.screen, st.opts || {}, false);
});

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0]; // « #/radeau?debug=1 » : la partie « ?… » n'est pas une page
  if (!raw) return null;
  const [a, b, c] = raw.split('/');
  // « #/join/ABCD/tv » : lien du QR code d'une télé (le téléphone y passe en plein écran : manette sans barre du navigateur)
  if (a === 'join') return { id: 'online', opts: { join: (b || '').toUpperCase().slice(0, 4), ...(c === 'tv' ? { viaTv: true } : {}) } };
  if (a === 'online') return { id: 'online', opts: {} };
  if (a === 'local') return { id: 'local', opts: {} };
  if (a === 'perso') return { id: 'perso', opts: {} };
  if (a === 'bots') return { id: 'bots', opts: {} }; // page cachée : un salon rempli de bots pour essayer les jeux
  if (a === 'radeau') {
    const o = {};
    if (/[?&]debug=1\b/.test(location.hash)) o.debug = true;
    if (/[?&]tv=1\b/.test(location.hash)) o.tv = true;
    return { id: 'radeau', opts: o };
  }
  if (a === 'manette') { // « #/manette?salle=BCDF » (QR code de la télé) ; le code peut aussi être dans « ?salle=… » avant le #
    const m = /[?&]salle=([A-Za-z]{1,8})/.exec(location.hash) || /[?&]salle=([A-Za-z]{1,8})/.exec(location.search);
    const o = m ? { salle: m[1].toUpperCase() } : {};
    if (/[?&]debug=1\b/.test(location.hash) || /[?&]debug=1\b/.test(location.search)) o.debug = true;
    return { id: 'manette', opts: o };
  }
  if (a === 'tv') return { id: 'online', opts: { tv: (b || '').toUpperCase().slice(0, 4) || true } };
  if (gameById(a)) return { id: a, opts: b === 'online' ? { online: true } : {} };
  return null;
}

// ---------------- Accueil ----------------
let deferredInstall = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Mode « Sans parler » : les jeux où il faut parler sont cachés.
const shown = (g) => !isSilent() || !hiddenWhenSilent(g.id);

// ---------------- Accueil : 3 feuilles Local / Online / TV Mode (js/accueil.js) ----------------
const TITRE = 'Ambiance — jeux de soirée';

// Phrase sous le logo : une au hasard à chaque retour sur l'accueil.
const TAGLINES = [
  (n) => `${n} jeux pour mettre le feu à ta soirée 🎉`,
  (n) => `${n} jeux, zéro excuse pour s'ennuyer`,
  (n) => `${n} jeux et pas une seule règle de 40 pages`,
  () => 'Attention : fous rires possibles',
  () => 'Testé sur des amis. Ils sont encore amis.',
  () => 'Ce soir, quelqu\'un va tricher. Sûrement toi.',
];

/** Logo de l'accueil : touché, ses lettres sautent l'une après l'autre en jouant une petite gamme (do ré mi…). */
function bouncyLogo() {
  const letters = [...'Ambiance'].map((c) => h('span', null, c));
  const logo = h('div', { class: 'logo logo-wave', role: 'img', 'aria-label': 'Ambiance' }, letters);
  // Chaque lettre porte le dégradé du mot entier, décalé à sa place : il reste continu quand elles sautent.
  const fit = () => {
    const x0 = letters[0].offsetLeft, last = letters[letters.length - 1];
    const w = last.offsetLeft + last.offsetWidth - x0;
    if (w > 0) letters.forEach((l) => { l.style.backgroundSize = `${w}px 100%`; l.style.backgroundPosition = `${x0 - l.offsetLeft}px 0`; });
  };
  requestAnimationFrame(fit);
  if (document.fonts) document.fonts.ready.then(fit);
  const NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
  let busy = false;
  logo.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    sfx.unlock();
    fit();
    letters.forEach((l, i) => {
      const r = i % 2 ? 7 : -7;
      if (!calm() && l.animate) {
        l.animate([
          { transform: 'none' }, { transform: `translateY(-16px) rotate(${r}deg)`, offset: .35, easing: 'ease-in' },
          { transform: 'translateY(1px) scale(1.1, .86)', offset: .7 }, { transform: 'none' },
        ], { duration: 440, delay: i * 65, easing: 'ease-out' });
      }
      setTimeout(() => sfx.note(NOTES[i], .22), i * 65);
    });
    setTimeout(() => { busy = false; }, letters.length * 65 + 440);
  });
  return logo;
}

/** Ce qu'il y a à dire sous le titre, une seule chose à la fois : partie à reprendre, mode sans parler, installation. */
function bandeau() {
  const saved = loadHost();
  const seat = !saved && loadSeat();
  const redessiner = () => { if (accueil) accueil.majBande(); };
  const carte = (cls, titre, texte, bouton, go, oublier, label) => h('div', { class: 'nv-carte-bande ' + cls },
    h('div', { class: 'txt' }, h('b', null, titre), h('small', null, texte)),
    bouton ? h('button', { class: 'go', onclick: () => { sfx.unlock(); go(); } }, bouton) : null,
    oublier ? h('button', { class: 'oublier', 'aria-label': label, onclick: () => { oublier(); redessiner(); } }, '×') : null);
  // Partie en ligne coupée (appli fermée, téléphone verrouillé…) : on propose de la reprendre.
  if (saved) return carte('resume-card', `Ta partie ${saved.code} n'est pas finie`, resumeText(saved), 'Reprendre', () => openScreen('online', { resume: true }), clearHost, 'Oublier cette partie');
  if (seat) return carte('resume-card', `Tu étais dans la partie ${seat.code}`, 'Tu retrouveras ta place et tes points.', 'Revenir', () => openScreen('online', { join: seat.code }), clearSeat, 'Oublier cette partie');
  if (isSilent()) return carte('silent-bar', 'Mode sans parler', `${GAMES.filter(shown).length} jeux, tout se fait par écrit`, 'Désactiver', () => { setSilent(false); toast('Mode sans parler désactivé'); renderHome(null); });
  if (isStandalone() || get('installDismissed', false)) return null;
  const masquer = () => set('installDismissed', true);
  if (deferredInstall) {
    return carte('install-card', 'Installer Ambiance', 'En plein écran, même hors ligne', 'Installer',
      async () => { deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; redessiner(); }, masquer, 'Masquer');
  }
  if (isIOS) return carte('install-card', 'Installer sur iPhone', 'Partager, puis « Sur l\'écran d\'accueil »', null, null, masquer, 'Masquer');
  return null;
}

/** Construit l'accueil dans la page, avec la feuille `mode` déjà ouverte (null : les trois feuilles). */
function monterAccueil(mode, etat, entree) {
  quitterAccueil();
  accueil = creerAccueil({
    logo: h('div', { class: 'nv-logo' }, bouncyLogo(), h('div', { class: 'tagline' }, TAGLINES[Math.floor(Math.random() * TAGLINES.length)](GAMES.length))),
    boutons: [persoBtn(), silentBtn(() => renderHome(null)), h('button', { class: 'icon-btn gear-btn', 'aria-label': 'Réglages', title: 'Réglages', onclick: openSettings }, '⚙️')],
    bandeau, mode, etat, entree,
    ouvrir: (id, opts) => openScreen(id, opts, true),
    // La personne a changé de feuille (doigt, bouton, clavier) : l'historique suit. Une seule page d'historique pour les
    // trois feuilles : la touche Retour ramène toujours à l'accueil.
    surMode: (m) => {
      if (!m) {
        if ((current == null ? void 0 : current.state.opts.parAccueil)) { bypassGuard = true; history.back(); return; }
        teardown(); ++navToken; history.replaceState({ screen: 'home' }, '', location.pathname + location.search); document.title = TITRE;
        return;
      }
      const etaitOuverte = !!(current == null ? void 0 : current.feuille), par = !etaitOuverte || !!current.state.opts.parAccueil;
      const [id, o] = versFeuille(m);
      ouvrirFeuille(m, o, !etaitOuverte, par);
      if (etaitOuverte) history.replaceState(current.state, '', current.url);
      else current.state.opts.parAccueil = true;
    },
    surEtat: (e) => {
      if (!(current == null ? void 0 : current.feuille)) return;
      const [, o] = versFeuille(current.feuille);
      current.state = { ...current.state, opts: { ...o, ...e, ...(current.state.opts.parAccueil ? { parAccueil: true } : {}) } };
      if (inBack) return; // Retour en cours : popstate remet cette page juste après
      try { history.replaceState(current.state, '', current.url); } catch { /* */ }
    },
  });
  mount(accueil.el);
  accueil.demarrer();
}

/** L'accueil (entree : 'debut' = les feuilles arrivent, null = redessiné sur place, avec la même feuille ouverte). */
function renderHome(entree = 'debut') {
  if (current && !current.feuille) return; // un jeu est ouvert
  const mode = accueil ? accueil.mode() : null, etat = accueil ? accueil.etat() : {};
  if (!mode) document.title = TITRE;
  monterAccueil(mode, etat, entree);
}

/** Petit bouton rond avec la tête du personnage du joueur (accueil) : ouvre l'écran « Ton personnage ». */
function persoBtn() {
  const btn = h('button', { class: 'icon-btn perso-btn', 'aria-label': 'Ton personnage', title: 'Ton personnage', onclick: () => { sfx.unlock(); sfx.pop(); openScreen('perso'); } });
  // Le dessin arrive avec son module (petit : ≈ 3 Ko) ; il cligne des yeux, sauf en mode allégé.
  import('./perso.js').then(({ creerPerso, lirePerso }) => {
    const lite = document.documentElement.classList.contains('lite');
    btn.append(creerPerso({ perso: lirePerso(), tete: true, saut: false, toucher: false, vivant: !lite }).el);
  }).catch(() => {});
  return btn;
}

/** Petit bouton rond 🔕 (bulle barrée) (accueil, à côté de ⚙️) : active ou coupe le mode « Sans parler » d'un geste, puis redessine l'écran. */
function silentBtn(redraw) {
  const on = isSilent();
  return h('button', {
    class: 'icon-btn silent-btn' + (on ? ' on' : ''), 'aria-label': 'Mode sans parler', 'aria-pressed': on ? 'true' : 'false',
    title: on ? 'Mode sans parler activé (toucher pour le couper)' : 'Mode sans parler : jouer sans parler',
    onclick: () => {
      setSilent(!on); buzz(12);
      toast(on ? 'Mode sans parler désactivé' : `🔕 Mode sans parler : ${GAMES.filter(shown).length} jeux, tout se fait par écrit`, 2200);
      redraw();
    },
  }, '🔕');
}

// ---------------- Thèmes ----------------
async function openThemes() {
  const initial = settings.theme || 'ambiance';
  const wrap = h('div', { class: 'col' });
  function render() {
    const cur = settings.theme || 'ambiance';
    wrap.replaceChildren(
      toggleRow('✨ Animations et particules', 'Fonds qui bougent, flocons, petites icônes qui tombent… (désactive si le téléphone rame)', settings.themeFx !== false, (v) => { settings.themeFx = v; saveSettings(); applyTheme(); }),
      h('button', { class: 'btn btn-soft', onclick: () => { const pool = THEMES.filter((t) => t.id !== cur); setTheme(pool[Math.floor(Math.random() * pool.length)].id); sfx.pop(); render(); } }, '🎲 Thème au hasard'),
      THEME_CATS.map((c) => [
        h('div', { class: 'theme-cat' }, c.label),
        h('div', { class: 'theme-grid' }, THEMES.filter((t) => t.cat === c.id).map((t) => themeSwatch(t, t.id === cur, () => { setTheme(t.id); sfx.pop(); buzz(10); render(); }))),
      ]));
  }
  render();
  const v = await modal({ title: '🎨 Thème', content: wrap, actions: [{ label: 'Annuler', value: 'cancel' }, { label: 'Choisir', value: true, primary: true }] });
  if (v === 'cancel') setTheme(initial);
  else toast(`${themeById(settings.theme).emoji} Thème « ${themeById(settings.theme).name} » appliqué`, 1800);
}

/**
 * Version installée (nom du cache du service worker, même numéro que VERSION de sw.js) et bouton pour chercher une
 * mise à jour tout de suite. Une nouvelle version recharge l'accueil toute seule (controllerchange, plus bas).
 */
function versionRow() {
  const row = h('p', { class: 'muted tiny center version-row' });
  if (!('serviceWorker' in navigator) || !window.caches || !navigator.serviceWorker.controller) return row;
  const txt = h('span');
  caches.keys().then((keys) => {
    const v = keys.filter((k) => k.startsWith('ambiance-') && !k.startsWith('ambiance-img-') && !k.startsWith('ambiance-3d-')).pop();
    if (v) txt.textContent = `Version ${v.slice(9, 15)} · `;
  }).catch(() => {});
  const btn = h('button', { class: 'link-btn', onclick: async () => {
    btn.disabled = true;
    setText(btn, 'Recherche…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      if (reg.waiting) reg.waiting.postMessage('skipWaiting');
      setText(btn, reg.installing || reg.waiting ? 'Mise à jour en cours, l\'appli va se recharger…' : 'C\'est la dernière version');
    } catch {
      setText(btn, 'Pas de réseau : réessayer');
      btn.disabled = false;
    }
  } }, 'Chercher une mise à jour');
  row.append(txt, btn);
  return row;
}

async function openSettings() {
  const wasSilent = isSilent();
  const wasDrink = settings.drink;
  let fermer = null; // ferme la fenêtre des réglages (pour ouvrir une autre page)
  const t = themeById(settings.theme);
  const themeBtn = h('button', { class: 'btn btn-soft theme-btn', onclick: async () => {
    await openThemes();
    const nt = themeById(settings.theme);
    themeBtn.replaceChildren(h('span', { class: 'sw-mini', style: { background: nt.bg } }, nt.emoji), h('span', { class: 'grow' }, h('b', null, '🎨 Thème'), h('div', { class: 'muted small' }, nt.name)), h('span', null, '›'));
  } }, h('span', { class: 'sw-mini', style: { background: t.bg } }, t.emoji), h('span', { class: 'grow' }, h('b', null, '🎨 Thème'), h('div', { class: 'muted small' }, `${t.name} · ${THEMES.length} au choix`)), h('span', null, '›'));
  const content = h('div', { class: 'col' },
    themeBtn,
    toggleRow('🍻 Pénalités en gorgées', 'Désactivé : mode sans alcool, les pénalités deviennent des points de gage.', settings.drink, (v) => { settings.drink = v; saveSettings(); }),
    toggleRow('🔊 Sons', null, settings.sound, (v) => { settings.sound = v; saveSettings(); }),
    rangeeSouris(),
    toggleRow('📳 Vibrations', null, settings.vibrate, (v) => { settings.vibrate = v; saveSettings(); }),
    toggleRow('🔕 Mode sans parler', 'Pour jouer à distance ou en silence : les jeux où il faut parler sont cachés, et 6 jeux se jouent par écrit en ligne.', isSilent(), (v) => { setSilent(v); }),
    toggleRow('🔞 Contenu 18+', 'Débloque les niveaux « Hot » et « Hot++ » des jeux de questions.', settings.adult, async (v, input) => {
      if (v) { const ok = await ensureAdult(); if (!ok) input.checked = false; }
      else { settings.adult = false; settings.explicit = false; saveSettings(); }
    }),
    h('div', { class: 'sep' }),
    h('button', { class: 'btn btn-soft', onclick: () => { resetSeen(); toast('Les cartes déjà vues pourront revenir'); } }, '🔄 Revoir toutes les cartes'),
    h('p', { class: 'muted tiny' }, 'Ambiance mémorise les cartes déjà tirées pour ne pas les répéter d\'une soirée à l\'autre.'),
    h('p', { class: 'muted tiny center' }, 'Ambiance · fonctionne hors ligne une fois installé · le jeu en ligne utilise une connexion directe entre téléphones (WebRTC) ou, à défaut, un relais public avec messages chiffrés.'),
    h('p', { class: 'muted tiny center' }, 'Illustrations des jeux : game-icons.net (Lorc, Delapouite et leurs contributeurs, licence CC BY 3.0). Icônes : Phosphor Icons (licence MIT). Main du Puissance 4 : Fluent Emoji de Microsoft (licence MIT). Police des titres : Fredoka (licence OFL). 3D : Three.js (licence MIT) et Rapier (licence Apache 2.0).'),
    h('button', { class: 'btn btn-soft', onclick: () => fermer && fermer('stats') }, '📊 Mes statistiques'),
    h('button', { class: 'btn btn-soft', onclick: () => fermer && fermer('radeau') }, '🚢 Radeau 3D (en construction)'),
    versionRow(),
  );
  const choix = await modal({ title: '⚙️ Réglages', content, actions: [{ label: 'Fermer', value: true, primary: true }], onOpen: (close) => { fermer = close; } });
  if (choix === 'radeau') openScreen('radeau');
  else if (choix === 'stats') { // fenêtre des statistiques (plan jeux .io, lot 2.6), puis retour aux réglages
    const { ouvrirStats } = await import('./stats-ecran.js');
    await ouvrirStats();
    openSettings();
  } else if (isSilent() !== wasSilent || settings.drink !== wasDrink) renderHome(null); // la liste des jeux change
}

// ---------------- PWA ----------------
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (accueil) accueil.majBande();
});
window.addEventListener('appinstalled', () => { deferredInstall = null; toast('Ambiance est installée 🎉'); });

// Le service worker télécharge toute l'appli (≈ 5 Mo) pour le mode hors ligne : on attend que la page soit
// affichée et que le téléphone (ou la télé) soit au calme, pour ne pas ralentir le premier chargement.
const whenCalm = (fn) => {
  const go = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : fn()), navigator.serviceWorker && navigator.serviceWorker.controller ? 0 : document.documentElement.classList.contains('lite') ? 25000 : 6000);
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
};
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  whenCalm(async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      if (reg.waiting) reg.waiting.postMessage('skipWaiting');
      // Cherche une nouvelle version à chaque retour dans l'appli.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      // Nouvelle version active : on recharge tout de suite sur l'accueil, sinon on propose (pour ne pas couper une partie).
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloaded) return;
        if (!current) { reloaded = true; location.reload(); return; }
        // Dans un salon, un téléphone qui n'a pas la version de l'hôte se recharge tout seul (online/room.js).
        if (document.dispatchEvent(new CustomEvent('maj-prete', { cancelable: true }))) proposerMaj();
      });
    } catch (e) { console.warn('SW', e); }
  });
}

// ---------------- Démarrage ----------------
applyTheme();
// Changement de thème depuis les réglages : l'accueil se recolore aussitôt.
document.addEventListener('theme-changed', () => { if (accueil) renderHome(null); });
document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
const target = parseHash();
history.replaceState({ screen: 'home' }, '', location.pathname + location.search);
if (target) {
  if (feuilleDe(target.id, target.opts)) target.opts.parAccueil = true; // l'accueil est juste avant dans l'historique
  openScreen(target.id, target.opts, true);
} else renderHome();
// Styles des autres écrans (Local, jeux, salon) : chargés juste après le premier affichage de l'accueil, sans le retarder.
requestAnimationFrame(() => setTimeout(() => loadCss('jeux'), 0));

// Appareil qui n'arrive pas à suivre (télé, vieux téléphone : moins de 30 images par seconde) : mode allégé
// pour cette visite (pas de décorations animées ni de flous, voir index.html et « html.lite » dans style.css).
if (!navigator.webdriver && !document.documentElement.classList.contains('lite')) {
  setTimeout(() => {
    let n = 0;
    const t0 = performance.now();
    const f = () => {
      n++;
      if (performance.now() - t0 < 3000) { requestAnimationFrame(f); return; }
      if (document.visibilityState === 'visible' && n / 3 < 30) { document.documentElement.classList.add('lite'); applyTheme(); }
    };
    requestAnimationFrame(f);
  }, 2500);
}
