// Cartes des titres de fin (plan jeux .io, lot 2.4) : « Le plus gourmand », « Roi de la boucle », « Le sniper »… posées
// avec le podium sur l'écran de fin de Slither.io, La conquête et Diep.io (téléphone et télé). Les gagnants sont choisis par
// le moteur (`titresFin`, js/titres-core.js) ; ici, seulement le dessin. Construit UNE fois par fin de partie (même règle
// d'or que le podium : jamais refait à chaque mise à jour).
//   const t = cartesTitres(v.titres, (ref) => ({ nom, bot, moi, perso?, couleur? }));   // null s'il n'y a aucun titre
//   écran.append(t.el); …; t.destroy();
import { h } from '../ui.js';

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const allege = () => document.documentElement.classList.contains('lite');

/** Une carte : tête (ou pastille), titre, prénom, chiffre. `qui(ref)` rend les infos du joueur (ou rien : carte sans nom). */
export function cartesTitres(titres, qui) {
  const liste = Array.isArray(titres) ? titres : [];
  if (!liste.length) return null;
  const figures = [];
  let detruit = false;
  const bouge = !calme() && !allege();

  const cartes = liste.map((t, i) => {
    const p = qui(t.ref) || {};
    const tete = h('span', { class: 'titre-tete', 'aria-hidden': 'true' });
    if (p.perso || p.couleur) {
      import('../perso.js').then(({ creerPerso }) => {
        if (detruit) return;
        const fig = creerPerso({ perso: { ...(p.perso || {}), couleur: p.couleur }, tete: true, saut: false, toucher: false, vivant: false, repos: true });
        figures.push(fig);
        tete.replaceChildren(fig.el);
        if (bouge) setTimeout(() => { if (!detruit) fig.sauter(); }, 450 + i * 220);
      });
    } else {
      tete.classList.add('pastille');
      if (p.fond) tete.style.setProperty('--c', p.fond);
      tete.append(String((p.nom || '?').trim().charAt(0).toUpperCase()));
    }
    const nom = (p.bot ? '🤖 ' : '') + (p.moi ? 'Toi' : (p.nom || '?'));
    return h('div', { class: `titre-carte${p.moi ? ' moi' : ''}`, role: 'listitem', 'data-titre': t.id, style: { '--i': i } },
      tete,
      h('b', { class: 'titre-nom' }, t.titre),
      h('span', { class: 'titre-qui' }, nom),
      h('span', { class: 'titre-val' }, t.texte));
  });

  const el = h('div', { class: 'titres', role: 'list', 'aria-label': 'Les titres de la partie', 'data-n': String(cartes.length) }, ...cartes);
  return { el, destroy() { detruit = true; for (const f of figures) f.destroy(); figures.length = 0; el.remove(); } };
}
