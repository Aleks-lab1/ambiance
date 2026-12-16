// Alerte de danger de Slither.io et de La conquête (plan jeux .io, lot 1.3) : quand une menace approche (voir `menace` de
// `slither-core.js` et `conquete-core.js`), le bord de l'écran rougit (plus fort quand c'est tout près) et, si la menace
// est hors de l'écran, une flèche rouge sur le pourtour montre d'où elle vient. Rien ne capte le toucher.
//   const alerte = alerteDanger(m.el);
//   alerte.maj(menace | null, { de: { x, y }, vue, diff })   // ~4 fois par seconde ; menace = { x, y, d, niveau }
//   alerte.destroy();
// `de` : position du joueur ; `vue` : unités visibles sur le plus petit côté (la flèche n'apparaît que si la menace est
// plus loin que la moitié) ; `diff(a, b, axe)` : écart signé de a vers b (monde qui se raccorde : Slither).
import { h } from '../ui.js';
import { buzz } from '../sfx.js';

const GARDE = 450; // ms : l'alerte reste un peu après la fin de la menace (pas de clignotement)

export function alerteDanger(parent) {
  const fleche = h('span', { class: 'al-fleche hidden', 'aria-hidden': 'true' });
  const bord = h('div', { class: 'al-bord', 'aria-hidden': 'true' }, fleche);
  parent.append(bord);
  let niveau = 0, fin = 0, dernierBuzz = 0;

  function regler(n) {
    if (n === niveau) return;
    niveau = n;
    bord.classList.toggle('n1', n === 1);
    bord.classList.toggle('n2', n === 2);
    if (!n) fleche.classList.add('hidden');
  }

  return {
    maj(menace, { de = null, vue = 20, diff = null } = {}) {
      const t = performance.now();
      if (!menace) { if (niveau && t > fin) regler(0); return; }
      fin = t + GARDE;
      regler(menace.niveau);
      if (menace.niveau === 2 && t - dernierBuzz > 1500) { dernierBuzz = t; buzz(30); }
      // Flèche vers la menace si elle est hors de l'écran.
      if (!de) { fleche.classList.add('hidden'); return; }
      const dx = diff ? diff(de.x, menace.x, 'x') : menace.x - de.x, dy = diff ? diff(de.y, menace.y, 'y') : menace.y - de.y;
      const d = Math.hypot(dx, dy);
      if (d < vue * 0.5) { fleche.classList.add('hidden'); return; }
      const a = Math.atan2(dy, dx), r = bord.getBoundingClientRect();
      const rx = r.width * 0.5 - 34, ry = r.height * 0.5 - 34;
      fleche.style.transform = `translate(${(Math.cos(a) * rx).toFixed(1)}px, ${(Math.sin(a) * ry).toFixed(1)}px) rotate(${a.toFixed(3)}rad)`;
      fleche.classList.remove('hidden');
    },
    niveau: () => niveau,
    destroy() { bord.remove(); },
  };
}
