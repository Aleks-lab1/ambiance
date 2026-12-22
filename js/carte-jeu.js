// Image d'un jeu sur une carte (accueil, salon en ligne) : le dessin seul, centré et en grand, sur les couleurs du jeu.
// Styles : .nv-vit de css/style.css.
import { h } from './ui.js';
import { CADRES } from './cadres.js';
import { gameColors } from './themes.js';

/** Couleurs du jeu pour la carte (variables CSS). */
export const couleursCarte = (g) => { const [a, b] = gameColors(g.id, g.colors); return { '--a': a, '--b': b }; };
/** L'image du jeu, cadrée sur son dessin : js/cadres.js dit où il se trouve dans l'image. */
export function vitre(g) {
  const c = CADRES[g.id];
  const img = h('img', { src: `img/jeux/${g.id}.webp`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'nv-sans-image' }, g.emoji)), { once: true });
  if (c) for (const [k, v] of [['--x', c[0]], ['--y', c[1]], ['--w', c[2]], ['--h', c[3]]]) img.style.setProperty(k, v);
  return img;
}
/** Grande image (img/grand, 3 fois plus fine) posée sur la petite dès qu'elle est prête ; sans réseau, la petite reste. */
export function affiner(vit, id) {
  if (vit.dataset.fin === id) return;
  vit.dataset.fin = id;
  const petite = vit.querySelector('img'); if (!petite) return;
  const i = h('img', { class: 'nv-fine', src: `img/grand/${id}.webp`, alt: '', decoding: 'async', draggable: 'false' });
  i.style.cssText = petite.style.cssText;
  i.decode().then(() => { if (vit.dataset.fin === id && petite.isConnected) { petite.after(i); petite.style.visibility = 'hidden'; } }, () => { if (vit.dataset.fin === id) delete vit.dataset.fin; });
}
