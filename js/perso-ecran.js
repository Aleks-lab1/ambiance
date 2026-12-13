// Écran « Ton personnage » (#/perso) : le joueur choisit le prénom, la couleur et les pièces de son personnage
// (js/perso.js) : yeux, tête, barbe, oreilles, cou, habits, dans des onglets. Tout est gardé dans le téléphone à chaque
// changement : le prénom est le même que celui du jeu en ligne (getName).
// Mise en page : le grand personnage en haut (à gauche sur un grand écran), son prénom écrit sur son étiquette, puis une
// feuille blanche avec les onglets et une grille de vignettes qui défile vers le bas. Chaque vignette est cadrée sur sa
// pièce et ne montre que cette pièce. Sous la grille, « Sa couleur » (pièces qui se colorent : casquette, gilet…).
import { h, topbar, setText } from './ui.js';
import { getName, setName } from './store.js';
import { sfx, buzz } from './sfx.js';
import { creerPerso, COULEURS_PERSO, COULEURS_PIECES, PIECES_PERSO, lirePerso, ecrirePerso, chargerPieces, pieceColorable } from './perso.js';
import { PIECES } from './perso-pieces.js';

const SANS = { yeux: 'Normaux', tete: 'Rien', barbe: 'Rien', oreilles: 'Rien', cou: 'Rien', habits: 'Rien' };
// Zone de la tête toujours montrée dans les vignettes de chaque catégorie (unités du dessin : [x0, y0, x1, y1]) ; la
// vignette s'agrandit pour contenir toute la pièce (chapeau haut, grande barbe…).
const ZONE = {
  yeux: [-28, -162, 29, -130],
  tete: [-30, -186, 33, -150],
  barbe: [-30, -150, 31, -106],
  oreilles: [-34, -170, 34, -125],
  cou: [-34, -150, 34, -96], // le bas des yeux et le cou
  habits: [-37, -130, 37, -24], // tout le ventre
};
const MARGE = 6;
// Probabilité de porter une pièce de chaque catégorie, pour « Au hasard ».
const CHANCE = { yeux: 0.75, tete: 0.6, barbe: 0.45, oreilles: 0.3, cou: 0.35, habits: 0.35 };
const ECLATS = ['#ffd166', '#ff4d8d', '#7c5cff', '#2fd2b0', '#45b8ff', '#ffffff'];

/** Cadre carré d'une vignette : la zone de la catégorie et toute la pièce, avec une marge. */
export function cadreVignette(cat, id) {
  let [x0, y0, x1, y1] = ZONE[cat] || ZONE.oreilles;
  const p = id && PIECES[cat] && PIECES[cat][id];
  if (p) {
    const [a, b, c, d] = p.boite;
    x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
  }
  x0 -= MARGE; y0 -= MARGE; x1 += MARGE; y1 += MARGE;
  const t = Math.max(x1 - x0, y1 - y0);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [+(cx - t / 2).toFixed(1), +(cy - t / 2).toFixed(1), +t.toFixed(1), +t.toFixed(1)];
}

// Même nettoyage que le prénom du salon en ligne (cleanName de js/online/room.js), sans le « Joueur » par défaut.
const nettoyer = (n) => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const auHasardDans = (liste) => liste[Math.floor(Math.random() * liste.length)];

export function start(ctx) {
  const choix = lirePerso();
  chargerPieces();
  const perso = creerPerso({ perso: choix, ombre: true });

  // Le prénom s'écrit directement sur l'étiquette, sous ses pieds.
  const champ = h('input', {
    class: 'pe-champ', type: 'text', maxlength: 16, placeholder: 'Ton prénom', 'aria-label': 'Ton prénom', value: getName(),
    autocomplete: 'given-name', enterkeyhint: 'done', spellcheck: 'false',
    oninput: () => { setName(nettoyer(champ.value)); montrerNom(); },
    onkeydown: (e) => { if (e.key === 'Enter') champ.blur(); },
    // Pendant qu'on écrit, il regarde son étiquette (en dessous de lui).
    onfocus: () => perso.regarder(0, 0.95),
    onblur: () => { perso.regarder(null); champ.value = nettoyer(champ.value); setName(champ.value); montrerNom(); },
  });
  const etiquette = h('label', { class: 'pe-nom' }, champ, h('span', { class: 'pe-crayon', 'aria-hidden': 'true' }, '✏️'));
  function montrerNom() {
    const n = champ.value;
    // Largeur de l'étiquette = celle du texte (field-sizing n'existe pas partout).
    champ.style.setProperty('--n', String(Math.max(n.length, champ.placeholder.length - 1)));
    etiquette.classList.toggle('vide', !nettoyer(n));
  }

  // Touché : il saute (le saut lui-même est dans perso.js).
  perso.el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; sfx.unlock(); sfx.boing(); buzz(10); });

  const scene = h('div', { class: 'pe-scene' }, h('div', { class: 'pe-socle', 'aria-hidden': 'true' }), h('div', { class: 'pe-perso' }, perso.el), etiquette);

  // Petites étoiles qui jaillissent de l'endroit où la pièce vient d'être posée.
  function eclats(cible) {
    if (calme() || document.documentElement.classList.contains('lite')) return;
    const rs = scene.getBoundingClientRect();
    const r = (cible || perso.el).getBoundingClientRect();
    if (!r.width || !rs.width) return;
    const x = r.left + r.width / 2 - rs.left, y = r.top + r.height / 2 - rs.top;
    const n = 10, rayon = Math.max(44, Math.min(90, r.width * 0.9));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const d = rayon * (0.7 + Math.random() * 0.5);
      const s = h('span', { class: 'pe-eclat' + (i % 3 ? '' : ' rond'), style: { left: x + 'px', top: y + 'px', '--c': ECLATS[i % ECLATS.length] } });
      scene.append(s);
      const anim = s.animate([
        { transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d * 0.8}px), calc(-50% + ${Math.sin(a) * d * 0.8}px)) scale(1) rotate(90deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 10}px)) scale(.3) rotate(160deg)`, opacity: 0 },
      ], { duration: 620 + Math.random() * 200, easing: 'cubic-bezier(.2,.7,.3,1)' });
      anim.onfinish = () => s.remove();
    }
  }
  // La pièce qu'il porte (pour viser les étoiles), sinon sa tête.
  const pieceVue = (cat) => perso.el.querySelector(`[data-piece^="${cat}:"]`) || perso.el.querySelector('.perso-oeil');

  // Petit rebond de la vignette touchée (relancé à chaque appui).
  function rebond(el) {
    if (calme()) return;
    el.classList.remove('pe-hop'); void el.offsetWidth; el.classList.add('pe-hop');
  }

  // --- Couleurs ---
  const pastilles = COULEURS_PERSO.map((c) => {
    const b = h('button', {
      class: 'pe-coul', style: { '--c': c.c }, 'aria-label': c.nom, title: c.nom, 'data-couleur': c.id,
      'aria-pressed': c.id === choix.couleur ? 'true' : 'false',
      onclick: () => {
        rebond(b);
        if (c.id === choix.couleur) { perso.sauter(); sfx.boing(); return; }
        choix.couleur = c.id;
        appliquer();
        eclats(perso.el.querySelector('.perso-couleur'));
        sfx.pop(); buzz(8);
      },
    }, h('span', { class: 'pe-rond' }), h('span', { class: 'pe-etiq' }, c.nom));
    return b;
  });

  // --- Pièces : une grille de vignettes par catégorie, créée quand on ouvre son onglet ---
  const petites = []; // { cat, id, perso, el, cle }
  const blocs = []; // { cat, el, boutons } : « Sa couleur », sous la grille des catégories qui ont des pièces à colorer
  // Réglages d'une vignette : sa pièce seule, avec la couleur du corps et celle choisie pour la catégorie.
  const miniReglages = (cat, id) => {
    const r = { couleur: choix.couleur };
    if (id) r[cat] = id;
    if (choix.teintes && choix.teintes[cat]) r.teintes = { [cat]: choix.teintes[cat] };
    return r;
  };
  const teinteDe = (cat) => (choix.teintes && choix.teintes[cat]) || choix.couleur;
  function choixDe(cat) {
    const liste = [['', SANS[cat.id] || 'Rien'], ...cat.pieces];
    const grille = h('div', { class: 'pe-pieces', role: 'group', 'aria-label': cat.nom }, liste.map(([id, nom], i) => {
      const r = miniReglages(cat.id, id);
      const mini = creerPerso({ perso: r, tete: cadreVignette(cat.id, id), saut: false, toucher: false, vivant: false });
      const vignette = h('span', { class: 'pe-vignette' }, mini.el);
      const b = h('button', {
        class: 'pe-piece', 'aria-label': nom, title: nom, 'data-piece': id || 'aucune', style: { '--i': i },
        'aria-pressed': (choix[cat.id] || '') === id ? 'true' : 'false',
        onclick: () => {
          rebond(vignette);
          if ((choix[cat.id] || '') === id) { perso.sauter(); sfx.boing(); return; }
          if (id) choix[cat.id] = id; else delete choix[cat.id];
          appliquer();
          if (id) eclats(pieceVue(cat.id));
          sfx.pop(); buzz(8);
        },
      }, vignette, h('span', { class: 'pe-etiq' }, nom));
      petites.push({ cat: cat.id, id, perso: mini, el: b, cle: JSON.stringify(r) });
      return b;
    }));
    if (!cat.pieces.some((x) => x[2])) return grille;
    // « Sa couleur » : montré quand la pièce portée se colore ; la couleur vaut pour toute la catégorie.
    const boutons = COULEURS_PIECES.map((c) => {
      const b = h('button', {
        class: 'pe-teinte', style: { '--c': c.c }, 'aria-label': c.nom, title: c.nom, 'data-couleur': c.id,
        onclick: () => {
          rebond(b);
          if (teinteDe(cat.id) === c.id) { perso.sauter(); sfx.boing(); return; }
          choix.teintes = { ...(choix.teintes || {}), [cat.id]: c.id };
          appliquer();
          eclats(pieceVue(cat.id));
          sfx.pop(); buzz(8);
        },
      }, h('span', { class: 'pe-rond' }));
      return b;
    });
    const rangee = h('div', { class: 'pe-teintes-liste' }, boutons);
    const bloc = h('div', { class: 'pe-teintes', role: 'group', 'aria-label': 'Couleur de la pièce' },
      h('span', { class: 'pe-teintes-titre' }, 'Sa couleur'), rangee);
    blocs.push({ cat: cat.id, el: bloc, boutons, liste: rangee });
    peindreTeintes();
    return h('div', { class: 'pe-vue' }, grille, bloc);
  }
  function peindreTeintes() {
    for (const o of blocs) {
      o.el.hidden = !pieceColorable(o.cat, choix[o.cat]);
      const t = teinteDe(o.cat);
      for (const b of o.boutons) b.setAttribute('aria-pressed', b.dataset.couleur === t ? 'true' : 'false');
      // La couleur choisie bien en vue dans la rangée (elle défile de côté sur un téléphone).
      const b = o.boutons.find((x) => x.dataset.couleur === t);
      if (!o.el.hidden && b && o.liste.clientWidth) {
        const g = b.offsetLeft - o.liste.offsetLeft, l = o.liste;
        if (g < l.scrollLeft + 10 || g + b.offsetWidth > l.scrollLeft + l.clientWidth - 22) l.scrollLeft = g - (l.clientWidth - b.offsetWidth) / 2;
      }
    }
  }

  // Le choix est gardé et tout l'écran le montre : grand personnage, boutons choisis, couleurs des vignettes.
  function appliquer() {
    ecrirePerso(choix);
    perso.habiller(choix);
    for (const b of pastilles) b.setAttribute('aria-pressed', b.dataset.couleur === choix.couleur ? 'true' : 'false');
    for (const t of petites) {
      t.el.setAttribute('aria-pressed', (choix[t.cat] || '') === t.id ? 'true' : 'false');
      const r = miniReglages(t.cat, t.id), cle = JSON.stringify(r);
      if (cle !== t.cle) { t.cle = cle; t.perso.habiller(r); }
    }
    peindreTeintes();
  }

  // « Au hasard » : une couleur et des pièces tirées au sort.
  function hasard() {
    const autres = COULEURS_PERSO.filter((c) => c.id !== choix.couleur);
    choix.couleur = auHasardDans(autres).id;
    delete choix.teintes;
    for (const cat of PIECES_PERSO) {
      if (Math.random() < (CHANCE[cat.id] ?? 0.4)) choix[cat.id] = auHasardDans(cat.pieces)[0];
      else delete choix[cat.id];
      // Une pièce qui se colore : une fois sur deux, une autre couleur que celle du corps.
      if (pieceColorable(cat.id, choix[cat.id]) && Math.random() < 0.5) {
        choix.teintes = { ...(choix.teintes || {}), [cat.id]: auHasardDans(COULEURS_PIECES.filter((c) => c.id !== choix.couleur)).id };
      }
    }
    appliquer();
    sfx.unlock(); sfx.rattle(); setTimeout(() => sfx.boing(), 120); buzz(15);
    perso.sauter();
    eclats(perso.el);
    voirChoisi(false);
  }

  // --- Onglets : Couleur, puis une catégorie de pièces chacun ---
  const onglets = [{ id: 'couleur', nom: 'Couleur', vue: () => h('div', { class: 'pe-couleurs', role: 'group', 'aria-label': 'Couleur du personnage' }, pastilles) },
    ...PIECES_PERSO.map((cat) => ({ id: cat.id, nom: cat.nom, vue: () => choixDe(cat) }))];
  const vues = {};
  const contenu = h('div', { class: 'pe-contenu', role: 'tabpanel' });
  const curseur = h('span', { class: 'pe-curseur', 'aria-hidden': 'true' });
  const boutons = onglets.map((o) => h('button', {
    class: 'pe-onglet', role: 'tab', 'data-onglet': o.id, 'aria-selected': 'false',
    onclick: () => { if (montrer(o.id)) { sfx.tick(); buzz(5); } },
  }, o.nom));
  const barre = h('div', { class: 'pe-onglets', role: 'tablist', 'aria-label': 'Personnaliser' }, curseur, ...boutons);

  // La pastille de l'onglet choisi glisse sous lui.
  function placerCurseur() {
    const b = boutons.find((x) => x.classList.contains('on'));
    if (!b || !b.offsetWidth) return;
    curseur.style.setProperty('--x', b.offsetLeft + 'px');
    curseur.style.setProperty('--w', b.offsetWidth + 'px');
  }
  // Le bouton choisi bien en vue dans la grille (sans faire défiler la page).
  function voirChoisi(haut) {
    const v = vues[contenu.dataset.onglet];
    const choisi = v && v.querySelector('.pe-piece[aria-pressed="true"], .pe-coul[aria-pressed="true"]');
    if (haut) contenu.scrollTop = 0;
    if (!choisi) return;
    const rc = contenu.getBoundingClientRect(), r = choisi.getBoundingClientRect();
    if (r.top < rc.top + 4) contenu.scrollTop += r.top - rc.top - 8;
    else if (r.bottom > rc.bottom - 4) contenu.scrollTop += r.bottom - rc.bottom + 8;
  }
  function montrer(id) {
    const o = onglets.find((x) => x.id === id);
    if (contenu.dataset.onglet === id) return false;
    contenu.dataset.onglet = id;
    vues[id] = vues[id] || o.vue();
    contenu.replaceChildren(vues[id]);
    peindreTeintes();
    for (const b of boutons) {
      b.setAttribute('aria-selected', b.dataset.onglet === id ? 'true' : 'false');
      b.classList.toggle('on', b.dataset.onglet === id);
    }
    // Les vignettes arrivent l'une après l'autre (relancé à chaque ouverture de l'onglet).
    contenu.classList.remove('entre'); void contenu.offsetWidth; contenu.classList.add('entre');
    placerCurseur();
    voirChoisi(true);
    return true;
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(placerCurseur) : null;
  if (ro) ro.observe(barre);

  // Il suit le doigt (ou la souris) des yeux, puis reprend son regard au bout d'un moment.
  let fin = 0;
  const suivre = (e) => {
    if (document.activeElement === champ) return;
    const r = perso.el.getBoundingClientRect();
    if (!r.width) return;
    const ex = r.left + r.width * 0.49, ey = r.top + r.height * 0.33, d = Math.max(120, r.width * 0.9);
    perso.regarder((e.clientX - ex) / d, (e.clientY - ey) / d);
    clearTimeout(fin);
    fin = setTimeout(() => perso.regarder(null), 1500);
  };
  ctx.root.addEventListener('pointermove', suivre);
  ctx.root.addEventListener('pointerdown', suivre);

  const hasardBtn = h('button', { class: 'pe-hasard', 'aria-label': 'Au hasard', title: 'Au hasard', onclick: hasard }, '🎲', h('span', null, 'Au hasard'));
  ctx.root.append(
    topbar(ctx, { title: 'Ton personnage', emoji: '🙂', right: hasardBtn }),
    scene,
    h('div', { class: 'pe-feuille' }, barre, contenu),
    h('button', {
      class: 'btn btn-primary pe-ok',
      onclick: () => { setName(nettoyer(champ.value)); ecrirePerso(choix); sfx.ok(); ctx.exit(); },
    }, 'C\'est moi !'),
  );
  ctx.root.classList.add('pe-ecran');
  montrerNom();
  montrer('couleur');
  requestAnimationFrame(placerCurseur);

  return () => {
    clearTimeout(fin);
    if (ro) ro.disconnect();
    perso.destroy();
    for (const t of petites) t.perso.destroy();
  };
}
