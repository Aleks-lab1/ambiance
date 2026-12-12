// Écran « Ton personnage » (#/perso) : le joueur choisit le prénom et la couleur de son personnage (js/perso.js).
// Tout est gardé dans le téléphone à chaque changement : le prénom est le même que celui du jeu en ligne (getName).
import { h, topbar, setText } from './ui.js';
import { getName, setName } from './store.js';
import { sfx, buzz } from './sfx.js';
import { creerPerso, COULEURS_PERSO, couleurPerso, lirePerso, ecrirePerso } from './perso.js';

// Même nettoyage que le prénom du salon en ligne (cleanName de js/online/room.js), sans le « Joueur » par défaut.
const nettoyer = (n) => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

export function start(ctx) {
  const choix = lirePerso();
  const perso = creerPerso({ couleur: couleurPerso(choix.couleur), ombre: true });
  const etiquette = h('div', { class: 'pe-nom' });
  const montrerNom = () => {
    const n = nettoyer(champ.value);
    setText(etiquette, n || '???');
    etiquette.classList.toggle('vide', !n);
  };

  // Touché : il saute (le saut lui-même est dans perso.js).
  perso.el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; sfx.unlock(); sfx.boing(); buzz(10); });

  const champ = h('input', {
    class: 'input pe-champ', type: 'text', maxlength: 16, placeholder: 'Écris-le ici', value: getName(),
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
      perso.couleur(c.c);
      sfx.pop(); buzz(8);
    },
  }));
  const pastilleDe = (id) => pastilles[COULEURS_PERSO.findIndex((c) => c.id === id)];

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
      h('label', { class: 'field' }, 'Ton prénom', champ),
      h('div', { class: 'pe-titre' }, 'Sa couleur'),
      h('div', { class: 'pe-couleurs', role: 'group', 'aria-label': 'Couleur du personnage' }, pastilles)),
    h('button', {
      class: 'btn btn-primary pe-ok',
      onclick: () => { setName(nettoyer(champ.value)); ecrirePerso(choix); sfx.ok(); ctx.exit(); },
    }, 'C\'est moi !'),
  );
  ctx.root.classList.add('pe-ecran');
  montrerNom();

  return () => { clearTimeout(fin); perso.destroy(); };
}
