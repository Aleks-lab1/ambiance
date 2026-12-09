// Point d'entrée : accueil, navigation, réglages, installation PWA.
import { h, mount, modal, toast, toggleRow, confirmBox, keepAwake, setText } from './ui.js';
import { settings, saveSettings, get, set, resetSeen, getPlayers } from './store.js';
import { GAMES, LOCAL_GAMES, FILTERS, gameById } from './games/index.js';
import { isSilent, setSilent, hiddenWhenSilent } from './silent.js';
import { editPlayers } from './players.js';
import { ensureAdult } from './common.js';
import { getFavs, isFav, toggleFav } from './favorites.js';
import { sfx, buzz } from './sfx.js';
import { THEMES, THEME_CATS, themeById, applyTheme, setTheme, themeSwatch, gameColors } from './themes.js';
import { COUNTS, countLabel, fitsCount, matchSearch, getCount, setCount, getRecent, pushRecent, pickGame } from './finder.js';
import { loadHost, clearHost, loadSeat, clearSeat, resumeText } from './online/save.js';
import { modeScene, pressable, calm } from './modes-art.js';

// Jeu du radeau en 3D (en construction) : page #/radeau, moteur 3D chargé seulement à l'ouverture.
const RADEAU_META = { id: 'radeau', name: 'Radeau 3D', emoji: '🚢', colors: ['#36a6e5', '#97ce2d'], load: () => import('./radeau/page.js') };
// Manette-téléphone du radeau (SPEC.md §45) : page #/manette?salle=CODE ouverte par le QR code de la télé.
const MANETTE_META = { id: 'manette', name: 'Manette', emoji: '🎮', colors: ['#36a6e5', '#97ce2d'], load: () => import('./radeau/manette.js') };
// Essais (maquettes à tester : nouvelle présentation des jeux) : page #/essais, Réglages → « Essais ».
const ESSAIS_META = { id: 'essais', name: 'Essais', emoji: '🧪', colors: ['#7c5cff', '#ff4d8d'], load: () => import('./essais.js') };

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

/** Image d'un jeu (img/jeux/<id>.webp, générée par scripts/gen-images.mjs). En secours : l'emoji du jeu. */
function gameArt(g) {
  const img = h('img', { class: 'tile-art', src: `img/jeux/${g.id}.webp`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'tile-emo', 'aria-hidden': 'true' }, g.emoji)), { once: true });
  return img;
}

// ---------------- Navigation ----------------
let current = null;      // { cleanup, guard, state, url }
let navToken = 0;
let bypassGuard = false;

function teardown() {
  if (current?.cleanup) { try { current.cleanup(); } catch (e) { console.error(e); } }
  current = null;
  keepAwake(false);
  document.body.classList.remove('in-game');
}

function urlFor(id, opts) {
  if (id === 'local') return '#/local';
  if (id === 'radeau') { // garde ?debug=1 (outils de réglage) et ?tv=1 (profil télé, SPEC.md §44)
    const q = [opts?.debug ? 'debug=1' : '', opts?.tv ? 'tv=1' : ''].filter(Boolean).join('&');
    return '#/radeau' + (q ? '?' + q : '');
  }
  if (id === 'manette') return '#/manette' + (opts?.salle ? '?salle=' + opts.salle : '') + (opts?.debug ? (opts?.salle ? '&' : '?') + 'debug=1' : '');
  if (id === 'online') return opts?.join ? '#/join/' + opts.join : opts?.tv ? '#/tv' + (typeof opts.tv === 'string' ? '/' + opts.tv : '') : '#/online';
  return '#/' + id + (opts?.online ? '/online' : '');
}

async function openScreen(id, opts = {}, push = true) {
  const menu = id === 'online' || id === 'local' || id === 'radeau' || id === 'manette' || id === 'essais'; // écrans de mode (et les pages du radeau, les essais), pas des jeux
  const meta = id === 'online' ? ONLINE_META : id === 'local' ? LOCAL_META : id === 'radeau' ? RADEAU_META : id === 'manette' ? MANETTE_META : id === 'essais' ? ESSAIS_META : gameById(id);
  if (!meta) { renderHome(); return; }
  if (!menu) pushRecent(id);
  teardown();
  const state = { screen: id, opts };
  const url = urlFor(id, opts);
  if (push) history.pushState(state, '', url);
  const token = ++navToken;
  const gc = gameColors(id, meta.colors);
  const root = h('div', { class: 'screen game-screen', style: { '--g1': gc[0], '--g2': gc[1] } });
  mount(root);
  document.title = `${meta.name} — Ambiance`;
  if (id !== 'local') document.body.classList.add('in-game');
  let mod;
  try { mod = await meta.load(); } catch (e) {
    console.error(e);
    root.replaceChildren(h('div', { class: 'big-center' }, h('div', { class: 'hero-emo' }, '😵'), h('p', null, 'Impossible de charger le jeu.'), h('button', { class: 'btn', onclick: goHome }, 'Retour')));
    return;
  }
  if (token !== navToken) return;
  current = { cleanup: null, guard: null, state, url };
  const ctx = {
    root, meta, opts,
    exit: () => { bypassGuard = true; goHome(); },
    setGuard: (msg) => { if (current) current.guard = msg; },
    // Touche Retour (télécommande, historique) : fn() → true si l'écran l'a gérée (on reste sur la page).
    setBack: (fn) => { if (current) current.back = fn; },
    open: (gid, o) => openScreen(gid, o, true),
    favButton: menu ? null : () => starButton(meta, 'icon-btn fav-top'),
  };
  if (id !== 'local') keepAwake(true);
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
  if (!st) {
    // Navigation par changement d'ancre (lien #/jeu ouvert alors que l'appli tourne déjà).
    const t = parseHash();
    st = t ? { screen: t.id, opts: t.opts } : { screen: 'home' };
    history.replaceState(st, '', location.href);
  }
  if (current && current.back && !bypassGuard && current.back()) { history.pushState(current.state, '', current.url); return; }
  if (current && current.guard && !bypassGuard) {
    const { state, url, guard } = current;
    history.pushState(state, '', url);
    const ok = await confirmBox(guard, { ok: 'Quitter', cancel: 'Rester' });
    if (ok) { bypassGuard = true; history.back(); }
    return;
  }
  bypassGuard = false;
  if (st.screen === 'home') { teardown(); renderHome(); }
  else openScreen(st.screen, st.opts || {}, false);
});

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0]; // « #/radeau?debug=1 » : la partie « ?… » n'est pas une page
  if (!raw) return null;
  const [a, b] = raw.split('/');
  if (a === 'join') return { id: 'online', opts: { join: (b || '').toUpperCase().slice(0, 4) } };
  if (a === 'online') return { id: 'online', opts: {} };
  if (a === 'local') return { id: 'local', opts: {} };
  if (a === 'essais') return { id: 'essais', opts: {} };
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

// ---------------- Local : les jeux sur un seul téléphone (#/local) ----------------
const LOCAL_META = {
  id: 'local', name: 'Local', emoji: '📱', colors: ['#ff7a59', '#ff4d8d'],
  load: () => Promise.resolve({ start: (ctx) => renderLocal(ctx) }),
};
const isLocal = (g) => g && !g.onlineOnly;
// Mode « Sans parler » : les jeux où il faut parler sont cachés.
const shown = (g) => !isSilent() || !hiddenWhenSilent(g.id);
const localGames = () => LOCAL_GAMES.filter(shown);

function renderLocal(ctx) {
  document.title = 'Local — Ambiance';
  // « Nouveaux » seulement s'il y a un nouveau jeu dans Local (le dernier lot peut ne contenir qu'un jeu TV Mode).
  const filters = FILTERS.filter((f) => f.id !== 'new' || LOCAL_GAMES.some((g) => g.new));
  let filter = get('filter', 'all');
  if (!filters.some((f) => f.id === filter)) filter = 'all'; // ancien filtre supprimé (ex. « En ligne »)
  let count = getCount(); // « On est combien ? » (0 = peu importe)
  let query = '';
  const grid = h('div', { class: 'grid' });
  const filterBar = h('div', { class: 'scroll-x', role: 'tablist' });

  function renderFilters() {
    filterBar.replaceChildren(...filters.map((f) => h('button', {
      class: 'chip' + (filter === f.id ? ' on' : ''), role: 'tab', 'aria-selected': filter === f.id ? 'true' : 'false',
      onclick: () => { filter = f.id; set('filter', filter); renderFilters(); renderGrid(); renderFavs(); },
    }, f.label)));
  }
  const favGames = () => getFavs().map((id) => gameById(id)).filter((g) => isLocal(g) && shown(g));

  // ---- Recherche ----
  const searchIn = h('input', {
    class: 'input', type: 'search', placeholder: 'Chercher un jeu…', 'aria-label': 'Chercher un jeu', enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    oninput: () => onSearch(),
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
  });
  const searchBox = h('div', { class: 'search-box' },
    h('span', { class: 'search-ico', 'aria-hidden': 'true' }, '🔎'), searchIn,
    h('button', { class: 'search-clear', 'aria-label': 'Effacer la recherche', onclick: () => { searchIn.value = ''; onSearch(); searchIn.focus(); } }, '×'));
  function onSearch() {
    query = searchIn.value;
    searchBox.classList.toggle('has-text', !!query.trim());
    // On cherche dans tous les jeux, pas seulement dans la catégorie choisie.
    if (query.trim() && filter !== 'all') { filter = 'all'; set('filter', filter); renderFilters(); renderFavs(); }
    renderGrid();
  }

  // ---- On est combien ? ----
  const counts = h('div', { class: 'scroll-x count-row', role: 'group', 'aria-label': 'Nombre de joueurs' });
  function renderCounts() {
    counts.replaceChildren(h('span', { class: 'count-label' }, '👥 On est'), ...COUNTS.map((n) => h('button', {
      class: 'chip chip-n' + (count === n ? ' on' : ''), 'aria-pressed': count === n ? 'true' : 'false',
      'aria-label': n >= 10 ? '10 joueurs ou plus' : `${n} joueurs`,
      onclick: () => { count = count === n ? 0 : n; setCount(count); renderCounts(); renderGrid(); sfx.pop(); },
    }, countLabel(n))));
  }

  const resultBar = h('div', { class: 'result-bar' });
  const tagWords = (g) => g.tags.map((t) => FILTERS.find((f) => f.id === t)?.label || '').join(' ');
  function currentList() {
    const base = filter === 'fav'
      ? favGames()
      : localGames().filter((g) => filter === 'all' || (filter === 'new' ? g.new : g.tags.includes(filter)));
    return base.filter((g) => fitsCount(g, count) && matchSearch(g, query, tagWords(g)));
  }
  function resetFilters() {
    query = ''; searchIn.value = ''; searchBox.classList.remove('has-text');
    count = 0; setCount(0);
    filter = 'all'; set('filter', filter);
    renderFilters(); renderCounts(); renderFavs(); renderGrid();
  }

  function renderGrid() {
    const list = currentList();
    const n = list.length;
    resultBar.replaceChildren(
      h('span', { class: 'section-title' }, `${n} jeu${n > 1 ? 'x' : ''}${count ? ` · ${countLabel(count)} joueurs` : ''}`),
      n > 1 ? h('button', { class: 'btn btn-soft btn-sm dice-btn', onclick: () => surprise(list) }, '🎲 Au hasard') : null);
    if (filter === 'fav' && !getFavs().length) {
      grid.replaceChildren(h('div', { class: 'panel center col', style: { gridColumn: '1 / -1' } },
        h('div', { class: 'hero-emo', style: { fontSize: '48px' } }, '⭐'),
        h('b', null, 'Aucun favori pour l\'instant'),
        h('p', { class: 'muted small' }, 'Touche l\'étoile ☆ en bas d\'un jeu pour le retrouver ici et en haut de l\'accueil.')));
      return;
    }
    if (!n) {
      const q = query.trim();
      // Le jeu cherché existe, mais pas pour ce nombre de joueurs (« loup » à 4 : Loup-garou se joue à 6+).
      const otherCount = count && q && localGames().filter((g) => matchSearch(g, query, tagWords(g)));
      const title = q ? `Aucun jeu ne correspond à « ${q} »${count ? ` pour ${countLabel(count)} joueurs` : ''}` : `Aucun jeu ici${count ? ` pour ${countLabel(count)} joueurs` : ''}`;
      grid.replaceChildren(h('div', { class: 'panel center col empty-find', style: { gridColumn: '1 / -1' } },
        h('div', { class: 'hero-emo', style: { fontSize: '44px' } }, '🤷'),
        h('b', null, title),
        otherCount && otherCount.length
          ? h('p', { class: 'muted small' }, `${otherCount.map((g) => `${g.name} (${g.players} joueurs)`).slice(0, 3).join(', ')} : pas pour ${countLabel(count)} joueurs.`)
          : h('p', { class: 'muted small' }, 'Essaie un autre mot ou un autre nombre de joueurs.'),
        otherCount && otherCount.length
          ? h('button', { class: 'btn btn-soft btn-sm', onclick: () => { count = 0; setCount(0); renderCounts(); renderGrid(); } }, 'Voir sans le nombre de joueurs')
          : h('button', { class: 'btn btn-soft btn-sm', onclick: resetFilters }, 'Tout afficher')));
      return;
    }
    grid.replaceChildren(...list.map((g) => {
      const star = starButton(g, 'fav-btn');
      star.addEventListener('click', () => { renderFavs(); renderRecent(); if (filter === 'fav') renderGrid(); });
      const [c1, c2] = gameColors(g.id, g.colors);
      return h('div', { class: 'tile-wrap' },
        h('button', {
          class: 'tile', style: { '--g1': c1, '--g2': c2 },
          onclick: () => { sfx.unlock(); openScreen(g.id); },
        },
          gameArt(g),
          h('div', { class: 'badges' }, (g.badges || []).slice(0, 1).map((b) => h('span', { class: 'badge' + (b === 'Nouveau' ? ' new' : '') }, b)), h('span', { class: 'badge' }, '👤 ' + g.players)),
          h('div', { class: 'name' }, g.name)),
        star);
    }));
  }

  const miniTile = (g) => h('button', {
    class: 'mini-tile', style: { '--g1': gameColors(g.id, g.colors)[0], '--g2': gameColors(g.id, g.colors)[1] },
    onclick: () => { sfx.unlock(); openScreen(g.id); },
  }, gameArt(g), h('span', { class: 'nm' }, g.name));
  const favSlot = h('div', { class: 'col', style: { gap: '8px' } });
  function renderFavs() {
    const favs = favGames();
    if (!favs.length || filter === 'fav') { favSlot.replaceChildren(); favSlot.classList.add('hidden'); return; }
    favSlot.classList.remove('hidden');
    favSlot.replaceChildren(
      h('div', { class: 'section-title' }, '⭐ Mes favoris'),
      h('div', { class: 'scroll-x fav-row' }, favs.map(miniTile)));
  }
  // Joués récemment (une touche pour rejouer), sans répéter les favoris déjà affichés juste au-dessus.
  const recentSlot = h('div', { class: 'col', style: { gap: '8px' } });
  function renderRecent() {
    const favs = getFavs();
    const list = getRecent().filter((id) => !favs.includes(id)).map((id) => gameById(id)).filter((g) => isLocal(g) && shown(g)).slice(0, 6);
    if (!list.length) { recentSlot.replaceChildren(); recentSlot.classList.add('hidden'); return; }
    recentSlot.classList.remove('hidden');
    recentSlot.replaceChildren(
      h('div', { class: 'section-title' }, '🕘 Joués récemment'),
      h('div', { class: 'scroll-x recent-row' }, list.map(miniTile)));
  }


  const playersBar = h('button', { class: 'players-bar', onclick: async () => { await editPlayers(); renderPlayers(); } });
  function renderPlayers() {
    const l = getPlayers();
    playersBar.replaceChildren(
      h('span', { style: { fontSize: '22px' } }, '👥'),
      h('span', { class: 'names' }, l.length ? [h('b', null, `${l.length} joueurs`), ' · ' + l.join(', ')] : [h('b', null, 'Ajouter les joueurs'), ' — pour personnaliser les jeux']),
      h('span', { class: 'chip' }, l.length ? 'Modifier' : 'Ajouter'));
  }
  renderPlayers();


  ctx.root.replaceChildren(
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => ctx.exit() }, '←'),
      h('span', { class: 'emo' }, '📱'),
      h('h1', null, 'Local'),
      h('span', { class: 'pill' }, `${localGames().length} jeux`),
      silentBtn(() => renderLocal(ctx))),
    h('p', { class: 'muted small local-sub' }, 'Un seul téléphone, qu\'on se passe ou qu\'on pose au milieu de la table.'),
    silentBar(() => renderLocal(ctx)),
    playersBar,
    favSlot,
    recentSlot,
    searchBox,
    filterBar,
    counts,
    resultBar,
    grid,
    h('p', { class: 'footer' }, settings.drink ? '🍻 Mode soirée : les pénalités se boivent. Avec modération !' : '🧃 Mode sans alcool : les pénalités sont des points de gage.',
      h('br'), h('button', { class: 'btn btn-ghost btn-sm', style: { marginTop: '8px' }, onclick: openSettings }, 'Changer dans les réglages')),
  );
  ctx.root.classList.add('local-screen');
  renderFilters();
  renderCounts();
  renderGrid();
  renderFavs();
  renderRecent();
}

// ---------------- Accueil : 3 grandes cases Local / Online / TV Mode ----------------
const MODES = [
  // sub : les deux lignes du sous-titre (retour à la ligne voulu).
  { id: 'local', name: 'Local', sub: ['Un seul téléphone', 'qu\'on se passe'], more: () => `${localGames().length} jeux`, go: () => openScreen('local') },
  { id: 'online', name: 'Online', sub: ['Chacun joue sur', 'son téléphone'], more: 'Créer ou rejoindre un salon', go: () => openScreen('online') },
  { id: 'tv', name: 'TV Mode', sub: ['La télé affiche,', 'les téléphones jouent'], more: 'On scanne le QR code', go: () => openScreen('online', { tv: true }) },
];

// Phrase sous le logo : une au hasard à chaque retour sur l'accueil.
const TAGLINES = [
  (n) => `${n} jeux pour mettre le feu à ta soirée 🎉`,
  (n) => `${n} jeux, zéro excuse pour s'ennuyer`,
  (n) => `${n} jeux et pas une seule règle de 40 pages`,
  () => 'Attention : fous rires possibles',
  () => 'Le pion blanc triche, tout le monde le sait',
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

function renderHome() {
  document.title = 'Ambiance — jeux de soirée';
  // Partie en ligne coupée (appli fermée, téléphone verrouillé…) : on propose de la reprendre.
  const resumeSlot = h('div');
  function renderResume() {
    const saved = loadHost();
    const seat = !saved && loadSeat();
    const forget = (fn) => () => { fn(); renderResume(); };
    const card = (emo, title, sub, label, go, clear) => h('div', { class: 'panel resume-card' },
      h('span', { class: 'emo' }, emo),
      h('div', { class: 'txt' }, h('b', null, title), h('p', { class: 'muted small' }, sub)),
      h('button', { class: 'icon-btn', 'aria-label': 'Oublier cette partie', onclick: forget(clear) }, '×'),
      h('button', { class: 'btn btn-primary go', onclick: () => { sfx.unlock(); go(); } }, label));
    if (saved) {
      resumeSlot.replaceChildren(card('🔁', `Ta partie ${saved.code} n'est pas finie`, resumeText(saved), '▶ Reprendre la partie',
        () => openScreen('online', { resume: true }), clearHost));
    } else if (seat) {
      resumeSlot.replaceChildren(card('🔌', `Tu étais dans la partie ${seat.code}`, 'Reviens : tu retrouveras ta place et tes points.', '▶ Revenir dans la partie',
        () => openScreen('online', { join: seat.code }), clearSeat));
    } else resumeSlot.replaceChildren();
  }
  renderResume();
  const installSlot = h('div');
  function renderInstall() {
    installSlot.replaceChildren();
    if (isStandalone() || get('installDismissed', false)) return;
    if (deferredInstall) {
      installSlot.append(h('div', { class: 'panel install-card' },
        h('span', { class: 'emo' }, '📲'),
        h('div', { class: 'grow' }, h('b', null, 'Installer Ambiance'), h('p', { class: 'muted small' }, 'Sur l\'écran d\'accueil, en plein écran et même hors ligne.')),
        h('button', { class: 'btn btn-primary btn-sm', onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; renderInstall(); } }, 'Installer'),
        h('button', { class: 'icon-btn', 'aria-label': 'Masquer', onclick: () => { set('installDismissed', true); renderInstall(); } }, '×')));
    } else if (isIOS) {
      installSlot.append(h('div', { class: 'panel install-card' },
        h('span', { class: 'emo' }, '📲'),
        h('div', { class: 'grow' }, h('b', null, 'Installer sur iPhone'), h('p', { class: 'muted small' }, 'Touche « Partager » ⬆️ puis « Sur l\'écran d\'accueil ».')),
        h('button', { class: 'icon-btn', 'aria-label': 'Masquer', onclick: () => { set('installDismissed', true); renderInstall(); } }, '×')));
    }
  }
  renderInstall();
  homeInstallRefresh = renderInstall;
  // Les 3 cases : gros boutons qui s'enfoncent, avec leur petite scène de pions (js/modes-art.js).
  const scenes = [];
  const cards = MODES.map((m) => {
    const scene = modeScene(m.id);
    scenes.push(scene);
    const card = h('button', { class: 'mode-card mode-' + m.id },
      h('span', { class: 'mode-face' },
        h('span', { class: 'mode-txt' },
          h('b', { class: 'mode-name' }, m.name),
          h('span', { class: 'mode-sub' }, m.sub[0], h('br'), m.sub[1]),
          h('span', { class: 'mode-more' }, typeof m.more === 'function' ? m.more() : m.more)),
        scene.el));
    pressable(card, {
      play: scene.play,
      onDown: () => { sfx.unlock(); sfx.clack(.5); buzz(12); },
      onGo: () => { sfx.pop(); m.go(); },
    });
    return card;
  });
  const screen = h('div', { class: 'screen home' },
    h('div', { class: 'home-head' },
      h('div', null, bouncyLogo(), h('div', { class: 'tagline' }, TAGLINES[Math.floor(Math.random() * TAGLINES.length)](GAMES.length))),
      h('div', { class: 'head-btns' },
        silentBtn(renderHome),
        h('button', { class: 'icon-btn gear-btn', 'aria-label': 'Réglages', onclick: openSettings }, '⚙️'))),
    resumeSlot,
    silentBar(renderHome),
    h('div', { class: 'modes' }, cards),
    installSlot,
    h('p', { class: 'home-foot' }, 'Aucun pion n\'a été maltraité pendant la fabrication de cette appli.'),
  );
  mount(screen);
  // Une seule mise en scène au chargement (les plateaux surgissent, les pions tombent, puis les histoires se suivent), puis de temps en temps une case rejoue la
  // sienne pour donner envie, une à la fois. Rien en animations réduites ni en mode allégé.
  if (calm()) return;
  scenes.forEach((s, i) => { s.intro(260 + i * 150); setTimeout(() => s.play(), 1350 + i * 280); });
  if (document.documentElement.classList.contains('lite')) return;
  let k = 0;
  const idle = setInterval(() => {
    if (!screen.isConnected) { clearInterval(idle); return; }
    if (!document.hidden) scenes[k++ % scenes.length].play();
  }, 5200);
}

// ---------------- Tirage au hasard (« Je ne sais pas quoi jouer ») ----------------
/** Les jeux défilent comme une machine à sous, ralentissent et s'arrêtent sur l'un d'eux. */
function surprise(list) {
  if (!list.length) return;
  const reel = h('div', { class: 'tile reel', 'aria-live': 'polite' });
  const desc = h('p', { class: 'muted small center reel-desc' });
  const again = h('button', { class: 'btn btn-soft grow' }, '🎲 Un autre');
  const play = h('button', { class: 'btn btn-primary grow' }, '▶ Jouer');
  let chosen = null;
  let timer = null;
  const show = (g, cls) => {
    const [c1, c2] = gameColors(g.id, g.colors);
    reel.style.setProperty('--g1', c1); reel.style.setProperty('--g2', c2);
    reel.replaceChildren(h('div', { class: 'reel-face ' + cls }, gameArt(g), h('div', { class: 'name' }, g.name)));
  };
  const spin = () => {
    clearTimeout(timer);
    const prev = chosen;
    chosen = pickGame(list.length > 1 && prev ? list.filter((g) => g.id !== prev.id) : list);
    again.disabled = true; play.disabled = true; desc.textContent = ' ';
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Délais croissants : ça ralentit comme une vraie roue.
    const delays = reduce ? [] : [55, 60, 65, 70, 80, 90, 105, 120, 140, 165, 195, 235, 285];
    let k = 0;
    const step = () => {
      if (k < delays.length) {
        const others = list.filter((g) => g !== chosen);
        show(others.length ? others[Math.floor(Math.random() * others.length)] : chosen, 'spin');
        sfx.tick();
        timer = setTimeout(step, delays[k++]);
        return;
      }
      show(chosen, 'land');
      desc.textContent = chosen.desc || '';
      sfx.go(); buzz(25);
      again.disabled = list.length < 2; play.disabled = false;
    };
    step();
  };
  modal({
    title: '🎲 Et si on jouait à…',
    content: h('div', { class: 'col reel-wrap' }, reel, desc, h('div', { class: 'row' }, again, play)),
    actions: [],
    onOpen: (close) => {
      again.onclick = () => spin();
      play.onclick = () => { close(null); clearTimeout(timer); if (chosen) openScreen(chosen.id); };
      spin();
    },
  }).then(() => clearTimeout(timer));
}
let homeInstallRefresh = null;

/** Petit bouton rond 🔕 (bulle barrée) (accueil à côté de ⚙️, écran Local) : active ou coupe le mode « Sans parler » d'un geste, puis redessine l'écran. */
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

/** Bandeau (accueil, écran Local) quand le mode « Sans parler » est activé ; « Désactiver » puis redessine l'écran. */
function silentBar(redraw) {
  if (!isSilent()) return null;
  return h('div', { class: 'silent-bar' },
    h('span', { class: 'emo' }, '🔕'),
    h('span', { class: 'grow' }, h('b', null, 'Mode sans parler'),
      h('span', { class: 'muted small', style: { display: 'block' } }, `${GAMES.filter(shown).length} jeux · tout se fait par écrit`)),
    h('button', { class: 'chip', onclick: () => { setSilent(false); toast('Mode sans parler désactivé'); redraw(); } }, 'Désactiver'));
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
    toggleRow('📳 Vibrations', null, settings.vibrate, (v) => { settings.vibrate = v; saveSettings(); }),
    toggleRow('🔕 Mode sans parler', 'Pour jouer à distance ou en silence : les jeux où il faut parler sont cachés, et 7 jeux se jouent par écrit en ligne.', isSilent(), (v) => { setSilent(v); }),
    toggleRow('🔞 Contenu 18+', 'Débloque les niveaux « Hot » et « Hot++ » des jeux de questions.', settings.adult, async (v, input) => {
      if (v) { const ok = await ensureAdult(); if (!ok) input.checked = false; }
      else { settings.adult = false; settings.explicit = false; saveSettings(); }
    }),
    h('div', { class: 'sep' }),
    h('button', { class: 'btn btn-soft', onclick: () => { resetSeen(); toast('Les cartes déjà vues pourront revenir'); } }, '🔄 Revoir toutes les cartes'),
    h('p', { class: 'muted tiny' }, 'Ambiance mémorise les cartes déjà tirées pour ne pas les répéter d\'une soirée à l\'autre.'),
    h('p', { class: 'muted tiny center' }, 'Ambiance · fonctionne hors ligne une fois installé · le jeu en ligne utilise une connexion directe entre téléphones (WebRTC) ou, à défaut, un relais public avec messages chiffrés.'),
    h('p', { class: 'muted tiny center' }, 'Illustrations des jeux : game-icons.net (Lorc, Delapouite et leurs contributeurs, licence CC BY 3.0). Icônes : Phosphor Icons (licence MIT). Main du 4 en ligne : Fluent Emoji de Microsoft (licence MIT). Police des titres : Fredoka (licence OFL). 3D : Three.js (licence MIT) et Rapier (licence Apache 2.0).'),
    h('button', { class: 'btn btn-soft', onclick: () => fermer && fermer('essais') }, '🧪 Essais : nouvelle présentation des jeux'),
    h('button', { class: 'btn btn-soft', onclick: () => fermer && fermer('radeau') }, '🚢 Radeau 3D (en construction)'),
    versionRow(),
  );
  const choix = await modal({ title: '⚙️ Réglages', content, actions: [{ label: 'Fermer', value: true, primary: true }], onOpen: (close) => { fermer = close; } });
  if (choix === 'radeau') openScreen('radeau');
  else if (choix === 'essais') openScreen('essais');
  else if (!current) renderHome();
  // Mode « Sans parler » changé depuis l'écran Local : la liste des jeux change.
  else if (current.state.screen === 'local' && isSilent() !== wasSilent) openScreen('local', {}, false);
}

// ---------------- PWA ----------------
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  homeInstallRefresh && !current && homeInstallRefresh();
});
window.addEventListener('appinstalled', () => { deferredInstall = null; toast('Ambiance est installée 🎉'); });

// Le service worker télécharge toute l'appli (≈ 5 Mo) pour le mode hors ligne : on attend que la page soit
// affichée et que le téléphone (ou la télé) soit au calme, pour ne pas ralentir le premier chargement.
const whenCalm = (fn) => {
  const go = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : fn()), navigator.serviceWorker && navigator.serviceWorker.controller ? 0 : 6000);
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
        const t = toast(h('span', null, '✨ Nouvelle version prête ', h('button', { class: 'btn btn-sm btn-primary', onclick: () => { reloaded = true; location.reload(); } }, 'Recharger')), 60000);
        t.style.pointerEvents = 'auto';
      });
    } catch (e) { console.warn('SW', e); }
  });
}

// ---------------- Démarrage ----------------
applyTheme();
// Changement de thème depuis les réglages : l'accueil se recolore aussitôt.
document.addEventListener('theme-changed', () => { if (!current && document.querySelector('.home')) renderHome(); });
document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
const target = parseHash();
history.replaceState({ screen: 'home' }, '', location.pathname + location.search);
renderHome();
if (target) openScreen(target.id, target.opts, true);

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
