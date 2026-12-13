// Écran « Ton personnage » (#/perso) : le joueur choisit le prénom, la couleur et les pièces de son personnage
// (js/perso.js) : yeux, tête, barbe, oreilles, cou, habits, dans des onglets. Tout est gardé dans le téléphone à chaque changement :
// le prénom est le même que celui du jeu en ligne (getName).
import { h, topbar, setText } from './ui.js';
import { getName, setName } from './store.js';
import { sfx, buzz } from './sfx.js';
import { creerPerso, COULEURS_PERSO, PIECES_PERSO, lirePerso, ecrirePerso, chargerPieces } from './perso.js';

// Cadre des petites têtes des choix : plus bas pour les barbes et le cou, presque tout le personnage pour les habits.
const CADRES = { barbe: [-44, -178, 88, 88], cou: [-50, -172, 100, 100], habits: [-80, -178, 160, 160] };
// Petites têtes du cou et des habits : sans chapeau ni oreilles (hors du cadre, ils le feraient grandir).
const SANS_CHAPEAU = ['cou', 'habits'];
function miniPerso(choix, cat, id) {
  const p = { ...choix, [cat]: id || undefined };
  if (SANS_CHAPEAU.includes(cat)) { delete p.tete; delete p.oreilles; }
  return p;
}
const SANS = { yeux: 'Normaux', tete: 'Rien', barbe: 'Rien', oreilles: 'Rien' };

// Même nettoyage que le prénom du salon en ligne (cleanName de js/online/room.js), sans le « Joueur » par défaut.
const nettoyer = (n) => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

export function start(ctx) {
  const choix = lirePerso();
  chargerPieces();
  const perso = creerPerso({ perso: choix, ombre: true });
  const etiquette = h('div', { class: 'pe-nom' });
  const montrerNom = () => {
    const n = nettoyer(champ.value);
    setText(etiquette, n || '???');
    etiquette.classList.toggle('vide', !n);
  };

  // Touché : il saute (le saut lui-même est dans perso.js).
  perso.el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; sfx.unlock(); sfx.boing(); buzz(10); });

  const champ = h('input', {
    class: 'input pe-champ', type: 'text', maxlength: 16, placeholder: 'Ton prénom', 'aria-label': 'Ton prénom', value: getName(),
    autocomplete: 'given-name', enterkeyhint: 'done',
    oninput: () => { setName(nettoyer(champ.value)); montrerNom(); },
    onkeydown: (e) => { if (e.key === 'Enter') champ.blur(); },
    // Pendant qu'on écrit, il regarde le champ (en dessous de lui).
    onfocus: () => perso.regarder(0, 0.95),
    onblur: () => { perso.regarder(null); champ.value = nettoyer(champ.value); setName(champ.value); montrerNom(); },
  });

  const pastilles = COULEURS_PERSO.map((c) => h('button', {
    class: 'pe-coul', style: { '--c': c.c }, 'aria-label': c.nom, title: c.nom,
    'aria-pressed': c.id === choix.couleur ? 'true' : 'false',
    onclick: () => {
      if (c.id === choix.couleur) { perso.sauter(); sfx.boing(); return; }
      choix.couleur = c.id;
      ecrirePerso(choix);
      for (const b of pastilles) b.setAttribute('aria-pressed', b === pastilleDe(c.id) ? 'true' : 'false');
      perso.habiller(choix);
      for (const t of petites) t.perso.habiller(miniPerso(choix, t.cat, t.id));
      sfx.pop(); buzz(8);
    },
  }));
  const pastilleDe = (id) => pastilles[COULEURS_PERSO.findIndex((c) => c.id === id)];

  // Pièces : une rangée de petites têtes par catégorie (chacune montre le personnage avec cette pièce), créée quand on
  // ouvre son onglet.
  const petites = []; // { cat, id, perso, el }
  function choixDe(cat) {
    const liste = [['', SANS[cat.id] || 'Rien'], ...cat.pieces];
    return h('div', { class: 'pe-pieces', role: 'group', 'aria-label': cat.nom }, liste.map(([id, nom]) => {
      const mini = creerPerso({ perso: miniPerso(choix, cat.id, id), tete: CADRES[cat.id] || true, saut: false, toucher: false, vivant: false });
      const b = h('button', {
        class: 'pe-piece', 'aria-label': nom, title: nom, 'data-piece': id || 'aucune',
        'aria-pressed': (choix[cat.id] || '') === id ? 'true' : 'false',
        onclick: () => {
          if ((choix[cat.id] || '') === id) { perso.sauter(); sfx.boing(); return; }
          if (id) choix[cat.id] = id; else delete choix[cat.id];
          ecrirePerso(choix);
          for (const t of petites) {
            if (t.cat === cat.id) t.el.setAttribute('aria-pressed', t.id === id ? 'true' : 'false');
            else t.perso.habiller(miniPerso(choix, t.cat, t.id));
          }
          perso.habiller(choix);
          sfx.pop(); buzz(8);
        },
      }, mini.el);
      petites.push({ cat: cat.id, id, perso: mini, el: b });
      return b;
    }));
  }

  // Onglets : Couleur, puis une catégorie de pièces chacun.
  const onglets = [{ id: 'couleur', nom: 'Couleur', vue: () => h('div', { class: 'pe-couleurs', role: 'group', 'aria-label': 'Couleur du personnage' }, pastilles) },
    ...PIECES_PERSO.map((cat) => ({ id: cat.id, nom: cat.nom, vue: () => choixDe(cat) }))];
  const vues = {};
  const contenu = h('div', { class: 'pe-contenu', role: 'tabpanel' });
  const boutons = onglets.map((o) => h('button', {
    class: 'pe-onglet', role: 'tab', 'data-onglet': o.id, 'aria-selected': 'false',
    onclick: () => { if (montrer(o.id)) sfx.tick(); },
  }, o.nom));
  function montrer(id) {
    const o = onglets.find((x) => x.id === id);
    if (contenu.dataset.onglet === id) return false;
    contenu.dataset.onglet = id;
    vues[id] = vues[id] || o.vue();
    contenu.replaceChildren(vues[id]);
    for (const b of boutons) {
      b.setAttribute('aria-selected', b.dataset.onglet === id ? 'true' : 'false');
      b.classList.toggle('on', b.dataset.onglet === id);
    }
    const choisi = vues[id].querySelector('[aria-pressed="true"]');
    if (choisi && choisi.scrollIntoView) choisi.scrollIntoView({ block: 'nearest', inline: 'center' });
    return true;
  }

  const scene = h('div', { class: 'pe-scene' }, h('div', { class: 'pe-perso' }, perso.el), etiquette);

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

  ctx.root.append(
    topbar(ctx, { title: 'Ton personnage', emoji: '🙂' }),
    scene,
    h('div', { class: 'panel pe-panel' },
      champ,
      h('div', { class: 'seg pe-onglets', role: 'tablist', 'aria-label': 'Personnaliser' }, boutons),
      contenu),
    h('button', {
      class: 'btn btn-primary pe-ok',
      onclick: () => { setName(nettoyer(champ.value)); ecrirePerso(choix); sfx.ok(); ctx.exit(); },
    }, 'C\'est moi !'),
  );
  ctx.root.classList.add('pe-ecran');
  montrerNom();
  montrer('couleur');

  return () => { clearTimeout(fin); perso.destroy(); for (const t of petites) t.perso.destroy(); };
}
