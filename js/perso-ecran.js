// Écran « Ton personnage » (#/perso) : le joueur choisit le prénom, la couleur et les pièces de son personnage
// (js/perso.js) : cheveux, yeux, tête, barbe, bouche, oreilles, cou, habits, dans des onglets ; plusieurs pièces à la fois dans
// une catégorie (toucher une vignette la met ou l'enlève ; yeux : une seule paire, le cache-œil en plus). Tout est gardé
// dans le téléphone à chaque changement : le prénom est le même que celui du jeu en ligne (getName).
// Mise en page : le grand personnage en haut (à gauche sur un grand écran), son prénom écrit sur son étiquette, puis une
// feuille blanche avec les onglets et une grille de vignettes qui défile vers le bas. Chaque vignette est cadrée sur sa
// pièce et ne montre que cette pièce. Sous la grille, « Couleur » des pièces portées qui se colorent (casquette, t-shirt…).
import { h, topbar, setText, toast } from './ui.js';
import { getName, setName } from './store.js';
import { sfx, buzz } from './sfx.js';
import { creerPerso, COULEURS_PERSO, COULEURS_PIECES, PIECES_PERSO, lirePerso, ecrirePerso, chargerPieces, pieceColorable, optionsPiece, piecesDe, couleurPerso } from './perso.js';
import { EFFETS, JEUX_EFFETS, effetsDe, majDeblocages, lireDebloques, texteProgres, progres } from './effets.js';
import { apercuEffet } from './effets-apercu.js';
import { lireStats } from './stats-io.js';
import { PIECES } from './perso-pieces.js';

const SANS = { cheveux: 'Rien', yeux: 'Normaux', tete: 'Rien', barbe: 'Rien', bouche: 'Rien', oreilles: 'Rien', cou: 'Rien', habits: 'Rien' };
// Zone de la tête toujours montrée dans les vignettes de chaque catégorie (unités du dessin : [x0, y0, x1, y1]) ; la
// vignette s'agrandit pour contenir toute la pièce (chapeau haut, grande barbe…).
const ZONE = {
  cheveux: [-34, -188, 35, -140],
  yeux: [-28, -162, 29, -130],
  tete: [-30, -186, 33, -150],
  barbe: [-30, -150, 31, -106],
  bouche: [-30, -166, 31, -106], // les yeux en entier : un objet seul dans la bouche ne se reconnaîtrait pas
  oreilles: [-34, -170, 34, -125],
  cou: [-34, -150, 34, -96], // le bas des yeux et le cou
  habits: [-37, -130, 37, -24], // tout le ventre
};
const MARGE = 6;
// Probabilité de porter une pièce de chaque catégorie, pour « Au hasard ».
const CHANCE = { cheveux: 0.7, yeux: 0.75, tete: 0.6, barbe: 0.45, bouche: 0.2, oreilles: 0.3, cou: 0.35, habits: 0.5 };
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
  const pieceVue = (cat, id) => perso.el.querySelector(`[data-piece="${cat}:${id}"]`) || perso.el.querySelector('.perso-oeil');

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
  // Plusieurs pièces à la fois : toucher une vignette la met, la toucher encore l'enlève. Yeux : une seule paire dessinée
  // (une autre la remplace), le cache-œil se porte en plus ; « Normaux » enlève seulement les yeux dessinés.
  const petites = []; // { cat, id, perso, el, cle }
  const blocs = []; // { cat, el, boutons, liste, pour, origine, cle } : « Couleur », sous la grille (pièces qui se colorent)
  const cible = {}; // catégorie -> pièce portée dont on choisit la couleur (la dernière touchée)
  const liste = (cat) => piecesDe(choix, cat);
  const surYeux = (id) => !!optionsPiece('yeux', id).pardessus; // le cache-œil
  const porte = (cat, id) => (id ? liste(cat).includes(id) : cat === 'yeux' ? liste(cat).every(surYeux) : !liste(cat).length);
  function basculer(cat, id) {
    let l = liste(cat).slice();
    if (!id) l = cat === 'yeux' ? l.filter(surYeux) : [];
    else if (l.includes(id)) l = l.filter((x) => x !== id);
    else {
      if (cat === 'yeux' && !surYeux(id)) l = l.filter(surYeux);
      if (cat === 'cheveux') l = []; // une seule coiffure : la nouvelle remplace l'autre
      l.push(id);
      if (pieceColorable(cat, id)) cible[cat] = id;
    }
    if (l.length) choix[cat] = l; else delete choix[cat];
  }
  // Réglages d'une vignette : sa pièce seule, avec la couleur du corps et celle choisie pour la pièce.
  const miniReglages = (cat, id) => {
    const r = { couleur: choix.couleur };
    if (id) r[cat] = [id];
    if (id && choix.teintes && choix.teintes[id]) r.teintes = { [id]: choix.teintes[id] };
    return r;
  };
  // Couleur de la pièce : celle choisie, sinon celle du corps (« corps ») ou la sienne (« libre » : « origine »).
  const teinteDe = (cat, id) => (choix.teintes && choix.teintes[id]) || (optionsPiece(cat, id).teinte === 'libre' ? 'origine' : choix.couleur);
  const nomDe = (cat, id) => { const c = PIECES_PERSO.find((x) => x.id === cat); const p = c && c.pieces.find((x) => x[0] === id); return p ? p[1] : id; };
  // Pièce portée dont « Couleur » change la couleur : la dernière touchée, sinon la dernière portée qui se colore.
  function cibleDe(cat) {
    const ids = liste(cat).filter((id) => pieceColorable(cat, id));
    return ids.includes(cible[cat]) ? cible[cat] : ids[ids.length - 1] || null;
  }
  function choixDe(cat) {
    const tout = [['', SANS[cat.id] || 'Rien'], ...cat.pieces];
    const grille = h('div', { class: 'pe-pieces', role: 'group', 'aria-label': cat.nom }, tout.map(([id, nom], i) => {
      const r = miniReglages(cat.id, id);
      const mini = creerPerso({ perso: r, tete: cadreVignette(cat.id, id), saut: false, toucher: false, vivant: false });
      const vignette = h('span', { class: 'pe-vignette' }, mini.el);
      const b = h('button', {
        class: 'pe-piece', 'aria-label': nom, title: nom, 'data-piece': id || 'aucune', style: { '--i': i },
        'aria-pressed': porte(cat.id, id) ? 'true' : 'false',
        onclick: () => {
          rebond(vignette);
          const avant = porte(cat.id, id);
          if (!id && avant) { perso.sauter(); sfx.boing(); return; } // « Rien » déjà choisi : il saute
          basculer(cat.id, id);
          appliquer();
          if (id && !avant) { eclats(pieceVue(cat.id, id)); sfx.pop(); } else sfx.tick();
          buzz(8);
        },
      }, vignette, h('span', { class: 'pe-etiq' }, nom));
      petites.push({ cat: cat.id, id, perso: mini, el: b, cle: JSON.stringify(r) });
      return b;
    }));
    if (!cat.pieces.some((x) => x[2] && x[2].teinte)) return grille;
    // « Couleur » : montré quand une pièce portée se colore ; plusieurs : on choisit laquelle (pastilles avec leur nom).
    const choisir = (c) => {
      const id = cibleDe(cat.id);
      if (!id) return;
      if (teinteDe(cat.id, id) === c) { perso.sauter(); sfx.boing(); return; }
      const t = { ...(choix.teintes || {}) };
      if (c === 'origine') delete t[id]; else t[id] = c;
      if (Object.keys(t).length) choix.teintes = t; else delete choix.teintes;
      appliquer();
      eclats(pieceVue(cat.id, id));
      sfx.pop(); buzz(8);
    };
    const bouton = (id, nom, c, classe = '') => {
      const b = h('button', {
        class: 'pe-teinte' + classe, style: { '--c': c }, 'aria-label': nom, title: nom, 'data-couleur': id,
        onclick: () => { rebond(b); choisir(id); },
      }, h('span', { class: 'pe-rond' }));
      return b;
    };
    // « D'origine » : la couleur du dessin, pour une pièce qui a la sienne (rose de la chemise, bleu du jean…).
    const origine = bouton('origine', 'D\'origine', '#fff', ' origine');
    const boutons = [origine, ...COULEURS_PIECES.map((c) => bouton(c.id, c.nom, c.c))];
    const rangee = h('div', { class: 'pe-teintes-liste' }, boutons);
    const pour = h('span', { class: 'pe-pour-liste' });
    const bloc = h('div', { class: 'pe-teintes', role: 'group', 'aria-label': 'Couleur de la pièce' },
      h('div', { class: 'pe-teintes-tete' }, h('span', { class: 'pe-teintes-titre' }, 'Couleur'), pour), rangee);
    blocs.push({ cat: cat.id, el: bloc, boutons, liste: rangee, pour, origine, cle: null });
    peindreTeintes();
    return h('div', { class: 'pe-vue' }, grille, bloc);
  }
  function peindreTeintes() {
    for (const o of blocs) {
      const ids = liste(o.cat).filter((id) => pieceColorable(o.cat, id));
      o.el.hidden = !ids.length;
      if (!ids.length) continue;
      const id = cibleDe(o.cat);
      // De quelle pièce on choisit la couleur : son nom (plusieurs : on touche celui qu'on veut).
      const cle = ids.join() + '|' + id;
      if (o.cle !== cle) {
        o.cle = cle;
        o.pour.replaceChildren(...ids.map((x) => h('button', {
          class: 'pe-pour', 'data-piece': x, 'aria-pressed': x === id ? 'true' : 'false', disabled: ids.length < 2,
          onclick: () => { cible[o.cat] = x; peindreTeintes(); sfx.tick(); buzz(5); },
        }, nomDe(o.cat, x))));
      }
      const opt = optionsPiece(o.cat, id);
      o.origine.hidden = opt.teinte !== 'libre';
      if (opt.base) o.origine.style.setProperty('--c', opt.base);
      const t = teinteDe(o.cat, id);
      for (const b of o.boutons) b.setAttribute('aria-pressed', b.dataset.couleur === t ? 'true' : 'false');
      // La couleur choisie bien en vue dans la rangée (elle défile de côté sur un téléphone).
      const b = o.boutons.find((x) => x.dataset.couleur === t);
      if (!o.el.hidden && b && o.liste.clientWidth && o.liste.scrollWidth > o.liste.clientWidth) {
        const g = b.offsetLeft - o.liste.offsetLeft, l = o.liste;
        if (g < l.scrollLeft + 10 || g + b.offsetWidth > l.scrollLeft + l.clientWidth - 22) l.scrollLeft = g - (l.clientWidth - b.offsetWidth) / 2;
      }
    }
  }

  // --- Effets : un bloc par jeu (Slither.io, La conquête), une carte par effet. Un effet se gagne avec un record gardé dans ce
  // téléphone (statistiques) : verrouillé avec sa condition et son avancée, puis débloqué pour de bon. Choisi = vu par tous les joueurs.
  const cartesEffets = []; // { jeu, id, el, vignette, cle }
  const neufs = new Set(); // « jeu:id » débloqués à l'ouverture de l'onglet (petite pastille « Nouveau »)
  const effetChoisi = (jeu) => (choix.effets && choix.effets[jeu]) || '';
  let debloques = lireDebloques();
  function vueEffets() {
    for (const n of majDeblocages()) neufs.add(n.jeu + ':' + n.id);
    debloques = lireDebloques();
    const blocsJeux = JEUX_EFFETS.map((jeu) => {
      const stats = lireStats(jeu);
      const cartes = [{ id: '', nom: 'Aucun' }, ...effetsDe(jeu)].map((def, i) => {
        const libre = !def.id || debloques[jeu].includes(def.id);
        const zone = h('span', { class: 'pe-zone' });
        const vignette = h('span', { class: 'pe-vignette' }, zone, libre ? null : h('span', { class: 'pe-cadenas', 'aria-hidden': 'true' }, '🔒'));
        const infos = [];
        if (!libre) {
          const p = progres(def, stats);
          infos.push(
            h('span', { class: 'pe-effet-cond' }, def.condition),
            h('span', { class: 'pe-effet-prog' }, h('span', { class: 'pe-effet-barre', style: { '--p': Math.round(p.ratio * 100) + '%' } }), texteProgres(def, stats)),
          );
        }
        const b = h('button', {
          class: 'pe-effet', 'data-effet': def.id || 'aucun', 'data-jeu': jeu, 'data-etat': libre ? 'libre' : 'verrou', style: { '--i': i },
          'aria-label': def.id ? (libre ? def.nom : `${def.nom} (verrouillé : ${def.condition})`) : 'Aucun effet', title: def.texte || 'Aucun effet',
          'aria-pressed': effetChoisi(jeu) === def.id ? 'true' : 'false', 'aria-disabled': libre ? null : 'true',
          onclick: () => choisirEffet(jeu, def, libre, vignette, stats),
        }, vignette,
        h('span', { class: 'pe-etiq' }, def.nom),
        libre && neufs.has(jeu + ':' + def.id) ? h('span', { class: 'pe-effet-neuf' }, 'Nouveau') : null,
        ...infos);
        cartesEffets.push({ jeu, id: def.id, el: b, vignette, zone, cle: '' });
        return b;
      });
      return h('section', { class: 'pe-effets-jeu', 'data-jeu': jeu },
        h('h3', { class: 'pe-effets-titre' }, EFFETS[jeu].nom),
        h('div', { class: 'pe-effets-grille', role: 'group', 'aria-label': 'Effets ' + EFFETS[jeu].nom }, cartes));
    });
    const racine = h('div', { class: 'pe-effets' }, blocsJeux,
      h('p', { class: 'pe-effets-note' }, 'Un effet se débloque avec tes records, gardés dans ce téléphone. Tous les joueurs voient celui que tu choisis.'));
    peindreEffets();
    return racine;
  }
  function choisirEffet(jeu, def, libre, vignette, stats) {
    rebond(vignette);
    if (!libre) { // verrouillé : la carte tremble et on rappelle la condition
      if (!calme()) { vignette.classList.remove('pe-non'); void vignette.offsetWidth; vignette.classList.add('pe-non'); }
      toast(`${def.nom} : ${def.condition.charAt(0).toLowerCase()}${def.condition.slice(1)} (${texteProgres(def, stats)})`);
      sfx.bad(); buzz(15);
      return;
    }
    const avant = effetChoisi(jeu);
    if (avant === def.id) { if (def.id) { choix.effets = { ...choix.effets }; delete choix.effets[jeu]; if (!Object.keys(choix.effets).length) delete choix.effets; appliquer(); sfx.tick(); } else { perso.sauter(); sfx.boing(); } buzz(8); return; }
    const e = { ...(choix.effets || {}) };
    if (def.id) e[jeu] = def.id; else delete e[jeu];
    if (Object.keys(e).length) choix.effets = e; else delete choix.effets;
    appliquer();
    if (def.id) { perso.sauter(); eclats(perso.el); sfx.pop(); } else sfx.tick();
    buzz(8);
  }
  // Aperçus à la couleur du personnage, cartes choisies.
  function peindreEffets() {
    for (const c of cartesEffets) {
      c.el.setAttribute('aria-pressed', effetChoisi(c.jeu) === c.id ? 'true' : 'false');
      const cle = choix.couleur;
      if (c.cle !== cle) { c.cle = cle; c.zone.innerHTML = apercuEffet(c.jeu, c.id, couleurPerso(choix.couleur)); }
    }
  }

  // Le choix est gardé et tout l'écran le montre : grand personnage, boutons choisis, couleurs des vignettes, nombre de
  // pièces portées sur chaque onglet.
  function appliquer() {
    ecrirePerso(choix);
    perso.habiller(choix);
    for (const b of pastilles) b.setAttribute('aria-pressed', b.dataset.couleur === choix.couleur ? 'true' : 'false');
    for (const t of petites) {
      t.el.setAttribute('aria-pressed', porte(t.cat, t.id) ? 'true' : 'false');
      const r = miniReglages(t.cat, t.id), cle = JSON.stringify(r);
      if (cle !== t.cle) { t.cle = cle; t.perso.habiller(r); }
    }
    peindreOnglets();
    peindreTeintes();
    peindreEffets();
  }
  function peindreOnglets() {
    for (const b of btnOnglets) {
      const n = b.dataset.onglet === 'effets' ? Object.keys(choix.effets || {}).length : liste(b.dataset.onglet).length, nb = b.querySelector('.pe-nb');
      if (nb) { nb.hidden = !n; setText(nb, String(n)); }
    }
    placerCurseur(); // la bulle change la largeur de l'onglet choisi
  }

  // « Au hasard » : une couleur et des pièces tirées au sort (parfois deux habits : une veste sur un haut ; deux colliers).
  function hasard() {
    const autres = COULEURS_PERSO.filter((c) => c.id !== choix.couleur);
    choix.couleur = auHasardDans(autres).id;
    delete choix.teintes;
    for (const k in cible) delete cible[k];
    const teintes = {};
    for (const cat of PIECES_PERSO) {
      delete choix[cat.id];
      if (Math.random() >= ((CHANCE[cat.id] != null ? CHANCE[cat.id] : 0.4))) continue;
      const l = [auHasardDans(cat.pieces)[0]];
      const couche = (id) => (PIECES[cat.id][id] && PIECES[cat.id][id].couche) || 0;
      if (cat.id === 'habits' && couche(l[0]) < 3 && Math.random() < 0.45) {
        const vestes = cat.pieces.filter(([id]) => couche(id) === 3);
        if (vestes.length) l.push(auHasardDans(vestes)[0]);
      }
      if (cat.id === 'cou' && Math.random() < 0.3) { const b = auHasardDans(cat.pieces)[0]; if (b !== l[0]) l.push(b); }
      choix[cat.id] = l;
      // Une pièce qui se colore : une fois sur deux, une autre couleur.
      for (const id of l) {
        if (pieceColorable(cat.id, id) && Math.random() < 0.5) teintes[id] = auHasardDans(COULEURS_PIECES.filter((c) => c.id !== choix.couleur)).id;
      }
    }
    if (Object.keys(teintes).length) choix.teintes = teintes;
    appliquer();
    sfx.unlock(); sfx.rattle(); setTimeout(() => sfx.boing(), 120); buzz(15);
    perso.sauter();
    eclats(perso.el);
    voirChoisi(false);
  }

  // --- Onglets : Couleur, puis une catégorie de pièces chacun ---
  const onglets = [{ id: 'couleur', nom: 'Couleur', vue: () => h('div', { class: 'pe-couleurs', role: 'group', 'aria-label': 'Couleur du personnage' }, pastilles) },
    ...PIECES_PERSO.map((cat) => ({ id: cat.id, nom: cat.nom, vue: () => choixDe(cat) })),
    { id: 'effets', nom: 'Effets', vue: vueEffets }];
  const vues = {};
  const contenu = h('div', { class: 'pe-contenu', role: 'tabpanel' });
  const curseur = h('span', { class: 'pe-curseur', 'aria-hidden': 'true' });
  // Onglet d'une catégorie : le nombre de pièces portées dans une petite bulle.
  const btnOnglets = onglets.map((o) => h('button', {
    class: 'pe-onglet', role: 'tab', 'data-onglet': o.id, 'aria-selected': 'false',
    onclick: () => { if (montrer(o.id)) { sfx.tick(); buzz(5); } },
  }, o.nom, o.id === 'couleur' ? null : h('span', { class: 'pe-nb', 'aria-hidden': 'true', hidden: true })));
  const barre = h('div', { class: 'pe-onglets', role: 'tablist', 'aria-label': 'Personnaliser' }, curseur, ...btnOnglets);

  // La pastille de l'onglet choisi glisse sous lui.
  function placerCurseur() {
    const b = btnOnglets.find((x) => x.classList.contains('on'));
    if (!b || !b.offsetWidth) return;
    curseur.style.setProperty('--x', b.offsetLeft + 'px');
    curseur.style.setProperty('--w', b.offsetWidth + 'px');
    curseur.style.setProperty('--y', b.offsetTop + 'px'); // sur grand écran, les onglets peuvent passer sur 2 lignes
    curseur.style.setProperty('--h', b.offsetHeight + 'px');
    // La barre défile de côté sur un téléphone : l'onglet choisi (et sa bulle) reste entièrement visible.
    if (barre.scrollWidth > barre.clientWidth) {
      const g = b.offsetLeft, l = barre;
      if (g < l.scrollLeft + 8 || g + b.offsetWidth > l.scrollLeft + l.clientWidth - 8) l.scrollLeft = g + b.offsetWidth / 2 - l.clientWidth / 2;
    }
  }
  // Le bouton choisi bien en vue dans la grille (sans faire défiler la page).
  function voirChoisi(haut) {
    const v = vues[contenu.dataset.onglet];
    const choisi = v && v.querySelector('.pe-piece[aria-pressed="true"], .pe-coul[aria-pressed="true"], .pe-effet[aria-pressed="true"]');
    if (haut) contenu.scrollTop = 0;
    if (!choisi) return;
    const rc = contenu.getBoundingClientRect(), r = choisi.getBoundingClientRect();
    // Au téléphone, « Couleur » est collé en bas de la grille : le bouton choisi doit rester au-dessus.
    const t = v.querySelector('.pe-teintes:not([hidden])');
    const bas = rc.bottom - (t && getComputedStyle(t).bottom !== 'auto' ? t.offsetHeight : 0);
    if (r.top < rc.top + 4) contenu.scrollTop += r.top - rc.top - 8;
    else if (r.bottom > bas - 4) contenu.scrollTop += r.bottom - bas + 8;
  }
  function montrer(id) {
    const o = onglets.find((x) => x.id === id);
    if (contenu.dataset.onglet === id) return false;
    contenu.dataset.onglet = id;
    vues[id] = vues[id] || o.vue();
    contenu.replaceChildren(vues[id]);
    peindreTeintes();
    for (const b of btnOnglets) {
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
  peindreOnglets();
  montrer('couleur');
  requestAnimationFrame(placerCurseur);

  return () => {
    clearTimeout(fin);
    if (ro) ro.disconnect();
    perso.destroy();
    for (const t of petites) t.perso.destroy();
  };
}
