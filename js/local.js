// Écran Local (#/local) : les jeux sur un seul téléphone.
//  - Une seule barre en haut, qui reste en place : ←, recherche, 👥 nombre de joueurs (deviné d'après les prénoms),
//    bouton rond du mode « Sans parler ».
//  - « Choisis pour nous » : nombre de joueurs → envie → 3 idées.
//  - Favoris, joués récemment, puis les jeux rangés par envie (js/rangees.js : rangées à faire glisser, flèches sur
//    ordinateur, « Tout voir » = le groupe seul en grand), et tous les jeux de A à Z.
//  - La case touchée s'ouvre en fiche du jeu (View Transitions) : « Jouer sur ce téléphone », « En ligne », règles.
//    La fiche et le groupe ouvert sont gardés dans l'historique : Retour depuis le jeu les retrouve.
import { h, setText, toast, shuffle } from './ui.js';
import { settings, getPlayers } from './store.js';
import { LOCAL_GAMES, FILTERS, gameById } from './games/index.js';
import { gameColors } from './themes.js';
import { getFavs, isFav, toggleFav } from './favorites.js';
import { COUNTS, countLabel, fitsCount, matchSearch, countChoice, setCount, getRecent, freshFirst } from './finder.js';
import { isSilent, hiddenWhenSilent } from './silent.js';
import { editPlayers } from './players.js';
import { sfx, buzz } from './sfx.js';
import { loadGames, cat } from './online/catalogue.js';
import {
  RANGEES, DUREE, rangeeActive, jeuxRangee, rangeesDe, dureeText, joueursText, calm, vt, occupe, visible, ligne,
  teteRangee, teteGroupe, versGroupe, depuisGroupe,
} from './rangees.js';

// « Choisis pour nous » : envies proposées → rangées où chercher.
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

// Mode « Sans parler » : les jeux où il faut parler sont cachés.
const shownGame = (g) => !!g && !g.onlineOnly && (!isSilent() || !hiddenWhenSilent(g.id));
export const localList = () => LOCAL_GAMES.filter(shownGame);

function art(g, eager) {
  const img = h('img', { class: 'tile-art', src: `img/jeux/${g.id}.webp`, alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'tile-emo', 'aria-hidden': 'true' }, g.emoji)), { once: true });
  return img;
}
function caseJeu(g, onclick) {
  const [c1, c2] = gameColors(g.id, g.colors);
  const t = h('button', { class: 'tile rg-t', 'data-id': g.id, style: { '--g1': c1, '--g2': c2 }, onclick: () => onclick(g, t) },
    art(g),
    h('div', { class: 'badges' }, g.new ? h('span', { class: 'badge new' }, 'Nouveau') : null, h('span', { class: 'badge' }, '👤 ' + g.players)),
    h('div', { class: 'name' }, g.name));
  return t;
}
const favLabel = (g, on) => (on ? `Retirer ${g.name} des favoris` : `Ajouter ${g.name} aux favoris`);

/**
 * outils : fonctions de l'accueil (js/app.js) : silentBtn(redessiner), silentBar(redessiner), openSettings().
 */
export function start(ctx, outils) {
  const root = ctx.root;
  const o = ctx.opts || {};
  document.title = 'Local — Ambiance';
  root.classList.add('local-screen');
  let count = countChoice() ?? autoCount(); // choisi (même « Peu importe »), sinon deviné d'après les prénoms
  let query = '';
  let fiche = null; // { g, el, hero, origine }
  let favsChanges = false; // une étoile touchée dans la fiche : les favoris sont à refaire en la fermant
  let toutVoir = false;
  let groupe = o.groupe || null; // rangée affichée en grand (« Tout voir »)
  let hautAvant = 0; // hauteur de défilement de la liste avant d'ouvrir un groupe

  // ---- Barre du haut (reste en place en faisant défiler) ----
  const searchIn = h('input', {
    class: 'input', type: 'search', placeholder: 'Chercher…', 'aria-label': 'Chercher un jeu', enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    oninput: () => { query = searchIn.value; box.classList.toggle('has-text', !!query.trim()); rendre(); },
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
  });
  const box = h('div', { class: 'search-box grow' }, h('span', { class: 'search-ico', 'aria-hidden': 'true' }, '🔎'), searchIn,
    h('button', { class: 'search-clear', 'aria-label': 'Effacer la recherche', onclick: () => { searchIn.value = ''; query = ''; box.classList.remove('has-text'); rendre(); searchIn.focus(); } }, '×'));
  const countBtn = h('button', { class: 'loc-count', onclick: () => choisirNombre() });
  const silentSlot = h('span', { class: 'loc-silent' });
  const bar = h('div', { class: 'loc-bar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => fermerOuQuitter() }, '←'),
    h('h1', { class: 'sr-only' }, 'Local'), box, countBtn, silentSlot);
  const silentBand = h('div', { class: 'loc-silent-band' });

  const hasard = h('button', { class: 'loc-dice', onclick: () => choisirPourNous() },
    h('span', { class: 'loc-dice-ico', 'aria-hidden': 'true' }, '🎲'),
    h('span', { class: 'grow' }, h('b', null, 'Choisis pour nous'), h('span', { class: 'muted small' }, 'Deux questions, trois idées de jeux')),
    h('span', { 'aria-hidden': 'true' }, '›'));
  const rows = h('div', { class: 'rg-rows' });
  const results = h('div', { class: 'col loc-results hidden' });
  const all = h('div', { class: 'col loc-az' });
  const footer = h('p', { class: 'footer' }, settings.drink ? '🍻 Mode soirée : les pénalités se boivent. Avec modération !' : '🧃 Mode sans alcool : les pénalités sont des points de gage.',
    h('br'), h('button', { class: 'btn btn-ghost btn-sm', style: { marginTop: '8px' }, onclick: () => outils.openSettings() }, 'Changer dans les réglages'));
  root.replaceChildren(bar, silentBand, hasard, rows, results, all, footer);

  // Mode « Sans parler » : le bouton rond (et le bandeau) redessinent tout l'écran.
  function majSilence() {
    silentSlot.replaceChildren(outils.silentBtn(() => { majSilence(); rendre(); }));
    const b = outils.silentBar(() => { majSilence(); rendre(); });
    silentBand.replaceChildren(...(b ? [b] : []));
  }

  function autoCount() { const n = getPlayers().length; return n >= 2 ? Math.min(n, 10) : 0; }
  function majCount() {
    const noms = getPlayers();
    countBtn.replaceChildren(h('span', { 'aria-hidden': 'true' }, '👥'), h('b', null, count ? countLabel(count) : '?'));
    countBtn.setAttribute('aria-label', count ? `${count >= 10 ? '10 joueurs ou plus' : count + ' joueurs'} : changer` : 'Combien de joueurs ?');
    countBtn.classList.toggle('on', !!count);
    countBtn.title = noms.length ? noms.join(', ') : '';
  }
  const jeuxDe = (r) => {
    if (!rangeeActive(r) || (r.max && count > r.max)) return [];
    return jeuxRangee(r, localList()).filter((g) => shownGame(g) && fitsCount(g, count));
  };
  const favsList = () => getFavs().map(gameById).filter((g) => shownGame(g) && fitsCount(g, count));
  const recentsList = () => getRecent().map(gameById).filter((g) => shownGame(g) && fitsCount(g, count) && !getFavs().includes(g.id)).slice(0, 8);
  function groupeDe(id) {
    if (id === 'favs') return { titre: '⭐ Mes favoris', list: favsList() };
    if (id === 'recents') return { titre: '🕘 Joués récemment', list: recentsList() };
    const r = RANGEES.find((x) => x.id === id);
    return r ? { titre: r.titre, list: jeuxDe(r) } : null;
  }
  const rangee = (id, titre, list, cls = '') => h('section', { class: 'rg-rangee ' + cls, 'data-groupe': id },
    teteRangee(titre, list.length, () => voirGroupe(id)),
    ligne(list.map((g) => caseJeu(g, ouvrir))));
  // Mots cherchés aussi dans les catégories et les rangées du jeu (« équipes », « boire »…).
  const motsDe = (g) => [...g.tags.map((t) => FILTERS.find((f) => f.id === t)?.label || ''), ...rangeesDe(g.id).map((r) => r.titre)].join(' ');
  const nb = (n) => `${n} jeu${n > 1 ? 'x' : ''}`;
  const pour = () => (count ? ` à ${countLabel(count)}` : '');

  function rendre() {
    majCount();
    const q = query.trim();
    rows.classList.toggle('hidden', !!q); hasard.classList.toggle('hidden', !!q || !!groupe); all.classList.toggle('hidden', !!q || !!groupe);
    results.classList.toggle('hidden', !q);
    if (!q) results.replaceChildren();
    if (q) {
      const list = localList().filter((g) => fitsCount(g, count) && matchSearch(g, q, motsDe(g)));
      if (list.length) { results.replaceChildren(h('span', { class: 'section-title' }, nb(list.length)), h('div', { class: 'grid' }, list.map((g) => caseJeu(g, ouvrir)))); return; }
      // Le jeu cherché existe, mais pas pour ce nombre de joueurs (« loup » à 4 : Loup-garou se joue à 6+).
      const autres = count ? localList().filter((g) => matchSearch(g, q, motsDe(g))) : [];
      results.replaceChildren(h('div', { class: 'panel center col empty-find' },
        h('div', { class: 'hero-emo', style: { fontSize: '44px' } }, '🤷'),
        h('b', null, `Aucun jeu ne correspond à « ${q} »${count ? ` pour ${countLabel(count)} joueurs` : ''}`),
        autres.length
          ? [h('p', { class: 'muted small' }, `${autres.slice(0, 3).map((g) => `${g.name} (${g.players} joueurs)`).join(', ')} : pas pour ${countLabel(count)} joueurs.`),
            h('button', { class: 'btn btn-soft btn-sm', onclick: () => { count = 0; setCount(0); rendre(); } }, 'Voir sans le nombre de joueurs')]
          : h('p', { class: 'muted small' }, 'Essaie un autre mot.')));
      return;
    }
    rows.classList.toggle('rg-en-grand', !!groupe);
    if (groupe) {
      // Un seul groupe, en grand : toutes ses cases dans la grille.
      const gr = groupeDe(groupe) || { titre: '', list: [] };
      rows.replaceChildren(
        teteGroupe(gr.titre, gr.list.length ? nb(gr.list.length) + pour() : '', quitterGroupe, 'Toutes les envies'),
        gr.list.length ? h('div', { class: 'grid rg-grille' }, gr.list.map((g) => caseJeu(g, ouvrir)))
          : h('p', { class: 'muted center' }, `Aucun jeu de ce groupe${pour()}.`));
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
      h('button', { class: 'btn btn-soft btn-block', 'aria-expanded': toutVoir ? 'true' : 'false', onclick: () => { toutVoir = !toutVoir; sfx.pop(); rendre(); } },
        `${toutVoir ? 'Cacher' : 'Voir'} les ${tous.length} jeux de A à Z${pour()}`),
      toutVoir ? h('div', { class: 'grid' }, tous.map((g) => caseJeu(g, ouvrir))) : null);
  }

  // ---- État gardé dans l'historique (fiche ouverte, groupe en grand) : retrouvé au retour d'une partie ----
  const sauverEtat = (id) => ctx.saveState({ fiche: id || undefined, groupe: groupe || undefined });

  // ---- « Tout voir » : un groupe en grand ----
  function voirGroupe(id) {
    if (occupe() || fiche) return;
    sfx.unlock(); sfx.pop();
    hautAvant = window.scrollY;
    versGroupe(rows, id, () => { groupe = id; rendre(); sauverEtat(); window.scrollTo(0, 0); });
  }
  function quitterGroupe() {
    if (occupe() || !groupe) return;
    sfx.pop();
    const id = groupe;
    depuisGroupe(rows, id, () => { groupe = null; rendre(); sauverEtat(); window.scrollTo(0, hautAvant); });
  }

  // ---- On est combien ? ----
  function choisirNombre() {
    const noms = getPlayers();
    const s = feuille('👥 On est combien ?');
    const chips = h('div', { class: 'chips loc-n' }, [0, ...COUNTS].map((n) => h('button', {
      class: 'chip chip-n' + (count === n ? ' on' : ''), 'aria-pressed': count === n ? 'true' : 'false',
      'aria-label': !n ? 'Peu importe' : n >= 10 ? '10 joueurs ou plus' : `${n} joueurs`,
      onclick: () => { count = n; setCount(n); sfx.pop(); s.fermer(); rendre(); },
    }, n ? countLabel(n) : 'Peu importe')));
    s.contenu(chips,
      h('p', { class: 'muted small' }, noms.length ? `Joueurs : ${noms.join(', ')}` : 'Avec les prénoms, le nombre se règle tout seul.'),
      h('button', { class: 'btn btn-soft btn-block', onclick: async () => { s.fermer(); await editPlayers(); const n = autoCount(); if (n) { count = n; setCount(n); } rendre(); } },
        noms.length ? '✏️ Modifier les prénoms' : '✏️ Entrer les prénoms'));
  }

  // ---- Choisis pour nous ----
  function choisirPourNous() {
    sfx.unlock();
    const s = feuille('🎲 Choisis pour nous');
    let n = count, envie = null, pioche = [], pos = 0;
    const etape1 = () => s.contenu(
      h('p', { class: 'loc-q' }, 'On est combien ?'),
      h('div', { class: 'chips loc-n' }, COUNTS.map((k) => h('button', { class: 'chip chip-n' + (n === k ? ' on' : ''), 'aria-label': k >= 10 ? '10 joueurs ou plus' : `${k} joueurs`, onclick: () => { n = k; sfx.pop(); etape2(); } }, countLabel(k)))),
      n ? h('button', { class: 'btn btn-primary btn-block', onclick: etape2 }, `Oui, on est ${countLabel(n)} →`) : null);
    const etape2 = () => s.contenu(
      h('p', { class: 'loc-q' }, 'Envie de quoi ?'),
      h('div', { class: 'loc-envies' }, ENVIES.filter((e) => !e.si || e.si()).map((e) => h('button', { class: 'loc-envie', onclick: () => { envie = e; sfx.pop(); tirer(); } }, e.label))),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: etape1 }, `← ${n ? countLabel(n) + ' joueurs' : 'Nombre de joueurs'}`));
    const tirer = () => {
      const ok = (g) => !g.tags.includes('outils') && fitsCount(g, n)
        && (envie.duree ? DUREE[g.id] > 0 && DUREE[g.id] <= envie.duree : envie.rangees.some((r) => rangeesDe(g.id).some((x) => x.id === r)));
      pioche = freshFirst(shuffle(localList().filter(ok))); // les 3 derniers jeux joués en dernier
      pos = 0; etape3();
    };
    const etape3 = () => {
      const trois = pioche.slice(pos, pos + 3);
      if (!trois.length) { s.contenu(h('p', { class: 'muted center' }, 'Aucun jeu ne correspond. Essaie une autre envie.'), h('button', { class: 'btn btn-soft btn-block', onclick: etape2 }, '← Autre envie')); return; }
      s.contenu(
        h('p', { class: 'loc-q' }, `${envie.label} à ${countLabel(n)}`),
        h('div', { class: 'loc-props' }, trois.map((g, i) => h('div', { class: 'loc-prop', style: { animationDelay: i * 90 + 'ms' } },
          caseJeu(g, (jeu, el) => ouvrir(jeu, el, () => s.fermer(true))),
          h('div', { class: 'col loc-prop-txt' }, h('b', null, g.name), h('span', { class: 'muted small' }, g.desc), h('span', { class: 'muted tiny' }, [dureeText(g.id), joueursText(g)].filter(Boolean).join(' · ')))))),
        h('div', { class: 'row' },
          h('button', { class: 'btn btn-ghost grow', onclick: etape2 }, '← Autre envie'),
          pioche.length > 3 ? h('button', { class: 'btn btn-soft grow', onclick: () => { pos = pos + 3 >= pioche.length ? 0 : pos + 3; sfx.pop(); etape3(); } }, '🔄 D\'autres idées') : null));
    };
    if (n) etape2(); else etape1();
    return s;
  }

  // ---- La case qui s'ouvre en fiche ----
  function ouvrir(g, el, avant) {
    if (occupe()) return;
    sfx.unlock(); sfx.pop();
    const precedente = fiche;
    const vue = ficheJeu(g);
    if (el) el.style.viewTransitionName = 'loc-hero';
    if (precedente) precedente.hero.style.viewTransitionName = '';
    vt(() => {
      if (avant) avant();
      if (el) el.style.viewTransitionName = '';
      if (precedente) precedente.el.remove();
      vue.hero.style.viewTransitionName = 'loc-hero';
      document.body.append(vue.el);
      document.documentElement.classList.add('loc-lock');
      vue.el.scrollTop = 0;
    }).then(() => { vue.hero.style.viewTransitionName = ''; });
    fiche = { g, el: vue.el, hero: vue.hero, origine: precedente ? precedente.origine : el };
  }
  function fermer() {
    if (!fiche || occupe()) return;
    const { g, el, hero, origine } = fiche;
    fiche = null;
    sauverEtat();
    hero.style.viewTransitionName = 'loc-hero';
    let cible = null;
    vt(() => {
      hero.style.viewTransitionName = '';
      el.remove();
      document.documentElement.classList.remove('loc-lock');
      if (favsChanges) { favsChanges = false; rendre(); }
      // Retour vers la case d'où on vient, sinon la première case visible de ce jeu.
      cible = origine && visible(origine) && origine.dataset.id === g.id ? origine : null;
      if (!cible) cible = [...root.querySelectorAll(`.rg-t[data-id="${g.id}"]`)].find((t) => { const r = t.getBoundingClientRect(); return visible(t) && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }) || null;
      if (cible) cible.style.viewTransitionName = 'loc-hero';
    }).then(() => { if (cible) cible.style.viewTransitionName = ''; });
  }
  function fermerOuQuitter() { if (fiche) fermer(); else if (groupe) quitterGroupe(); else ctx.exit(); }

  function etoile(g) {
    const on = isFav(g.id);
    const btn = h('button', { class: 'icon-btn loc-star' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-label': favLabel(g, on), title: 'Favori' }, on ? '★' : '☆');
    btn.addEventListener('click', () => {
      const v = toggleFav(g.id);
      favsChanges = true;
      setText(btn, v ? '★' : '☆'); btn.classList.toggle('on', v);
      btn.setAttribute('aria-pressed', v ? 'true' : 'false'); btn.setAttribute('aria-label', favLabel(g, v));
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
      sfx.pop(); buzz(15);
      toast(v ? `⭐ ${g.name} ajouté aux favoris` : `${g.name} retiré des favoris`, 1800);
    });
    return btn;
  }

  function ficheJeu(g) {
    const [c1, c2] = gameColors(g.id, g.colors);
    const hero = h('div', { class: 'tile loc-hero', style: { '--g1': c1, '--g2': c2 } }, art(g, true), h('div', { class: 'name' }, g.name));
    const envies = rangeesDe(g.id);
    const memes = [];
    for (const r of envies) for (const id of r.jeux || []) { const x = gameById(id); if (x && x.id !== g.id && shownGame(x) && fitsCount(x, count) && !memes.includes(x)) memes.push(x); }
    const jouer = () => { sauverEtat(g.id); ctx.open(g.id); };
    const enLigne = async () => {
      sauverEtat(g.id);
      try {
        await loadGames();
        const og = cat.ONLINE_GAMES.find((x) => cat.localIdOf(x.id) === g.id);
        if (og) ctx.open('online', { create: true, game: og.id }); else toast('Pas de version en ligne trouvée');
      } catch { toast('Impossible de charger les jeux en ligne'); }
    };
    const regles = g.rules && g.rules.length ? g.rules : [g.desc];
    const el = h('div', { class: 'loc-fiche', style: { '--g1': c1, '--g2': c2 }, role: 'dialog', 'aria-label': g.name },
      h('div', { class: 'loc-fiche-in' },
        h('div', { class: 'loc-fiche-top' },
          h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: fermer }, '←'), h('div', { class: 'grow' }), etoile(g)),
        hero,
        h('div', { class: 'loc-fiche-body col' },
          h('p', { class: 'loc-pitch' }, g.desc),
          h('div', { class: 'loc-facts' },
            h('span', { class: 'loc-fact' }, '👥 ' + joueursText(g)),
            dureeText(g.id) ? h('span', { class: 'loc-fact' }, '⏱️ ' + dureeText(g.id)) : null,
            envies.slice(0, 2).map((r) => h('span', { class: 'loc-fact' }, r.titre))),
          h('button', { class: 'btn btn-big btn-block loc-play', onclick: jouer }, '▶ Jouer sur ce téléphone'),
          h('button', { class: 'btn btn-soft btn-block', onclick: enLigne }, '🌐 En ligne : chacun sur son téléphone'),
          h('details', { class: 'panel loc-rules' }, h('summary', null, '📖 Comment on joue'), h('div', { class: 'rules' }, regles.map((r) => h('p', { html: r })))),
          memes.length ? h('section', { class: 'rg-rangee small' },
            h('div', { class: 'rg-head' }, h('span', { class: 'section-title' }, 'Dans le même esprit')),
            ligne(memes.slice(0, 8).map((x) => caseJeu(x, ouvrir)))) : null)));
    return { el, hero };
  }

  // ---- Petite feuille qui monte du bas (nombre de joueurs, « Choisis pour nous ») ----
  let feuilleOuverte = null;
  function feuille(titre) {
    if (feuilleOuverte) feuilleOuverte.fermer(true);
    const corps = h('div', { class: 'col loc-sheet-body' });
    const panneau = h('div', { class: 'loc-sheet', role: 'dialog', 'aria-label': titre },
      h('div', { class: 'loc-sheet-grip' }), h('div', { class: 'spread' }, h('h2', null, titre), h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => s.fermer() }, '×')), corps);
    const fond = h('div', { class: 'loc-sheet-bg', onclick: (e) => { if (e.target === fond) s.fermer(); } }, panneau);
    document.body.append(fond);
    const s = {
      contenu: (...kids) => { corps.replaceChildren(...kids); corps.classList.remove('loc-step'); void corps.offsetWidth; corps.classList.add('loc-step'); },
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

  // Touche Retour (téléphone, historique) : ferme la feuille, puis la fiche, puis le groupe en grand.
  ctx.setBack(() => {
    if (occupe()) return true;
    if (feuilleOuverte) { feuilleOuverte.fermer(); return true; }
    if (fiche) { fermer(); return true; }
    if (groupe) { quitterGroupe(); return true; }
    return false;
  });

  majSilence();
  rendre();
  if (o.fiche && shownGame(gameById(o.fiche))) {
    // Retour d'une partie : la fiche est déjà ouverte (sans animation).
    const g = gameById(o.fiche);
    const vue = ficheJeu(g);
    document.body.append(vue.el); document.documentElement.classList.add('loc-lock');
    fiche = { g, el: vue.el, hero: vue.hero, origine: null };
  }
  return () => {
    if (feuilleOuverte) feuilleOuverte.fermer(true);
    if (fiche) fiche.el.remove();
    fiche = null;
    document.documentElement.classList.remove('loc-lock');
  };
}
