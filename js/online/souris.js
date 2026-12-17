// Sensibilité de la souris de Slither.io (plan jeux .io, lot 2.8) : réglage PERSONNEL à l'appareil (`settings.souris`),
// pas un réglage du salon. Seul Slither.io se pilote à la souris (Diep.io vise exactement le curseur, La conquête n'a pas de souris).
//   douce   : grande zone morte au centre (36 px) et direction qui tourne au plus à 4 rad/s derrière le curseur ;
//   normale : comme avant le lot 2.8 (zone morte 10 px, direction envoyée tout de suite) ;
//   vive    : petite zone morte (4 px), direction tout de suite.
// Les chiffres sont à retoucher en jouant. Ce module n'a pas besoin du DOM (testé seul), sauf `rangeeSouris`.
import { h, seg } from '../ui.js';
import { settings, saveSettings } from '../store.js';

export const SOURIS = {
  douce: { zone: 36, vmax: 4 },
  normale: { zone: 10, vmax: Infinity },
  vive: { zone: 4, vmax: Infinity },
};
export const SOURIS_DEFAUT = 'normale';
export const SOURIS_LIB = { douce: 'Douce', normale: 'Normale', vive: 'Vive' };
export const SOURIS_CHOIX = Object.keys(SOURIS);

/** Réglage de l'appareil : une valeur inconnue ou abîmée donne « normale ». */
export function nomSouris(v = settings.souris) { return Object.prototype.hasOwnProperty.call(SOURIS, v) ? v : SOURIS_DEFAUT; }
export function reglageSouris(v = settings.souris) { return SOURIS[nomSouris(v)]; }

const TOUR = Math.PI * 2;
/** Différence d'angle la plus courte de `a` vers `b`, dans ]-π, π]. */
export function ecartAngle(a, b) {
  let d = (b - a) % TOUR;
  if (d > Math.PI) d -= TOUR; else if (d <= -Math.PI) d += TOUR;
  return d;
}
/** Tourne de `cur` vers `cible` (radians) par le plus court chemin, d'au plus `vmax` × `dt` (vmax infini : tout de suite). */
export function suivreAngle(cur, cible, vmax, dt) {
  const d = ecartAngle(cur, cible);
  const pas = vmax * dt;
  if (!(pas < Math.abs(d))) return cible;
  return cur + Math.sign(d) * pas;
}

/** La ligne « Sensibilité de la souris » (Réglages de l'appli, Options de Slither.io en Local). */
export function rangeeSouris() {
  // Le titre est dans un seul <span> : « label.field » est une colonne, l'icône ne doit pas se retrouver seule sur sa ligne.
  return h('label', { class: 'field' }, h('span', null, '💻 Sensibilité de la souris'),
    seg(SOURIS_CHOIX.map((n) => ({ value: n, label: SOURIS_LIB[n] })), nomSouris(), (v) => { settings.souris = v; saveSettings(); }),
    h('small', { class: 'muted', style: { fontWeight: '400' } }, 'Pour Slither.io sur ordinateur : « Douce » tourne moins sec, « Vive » réagit même près du centre.'));
}
