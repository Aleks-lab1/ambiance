// La carte de question des jeux de rapidité (Quiz, Vrai ou faux, Émojis, Anagrammes, À vue de nez, Calcul), sur un seul téléphone
// et en ligne : papier blanc, l'étiquette du thème, la question en grand.
import { h } from './ui.js';
import { RACE_MODES, isQcm } from './race-core.js';

export function cardFor(mode, q) {
  const M = RACE_MODES[mode];
  const carte = (etiquette, ...corps) => h('div', { class: 'qcard anim' }, h('span', { class: 'jn-theme' }, etiquette), ...corps);
  if (isQcm(mode)) return carte(q.theme || M.kicker, h('div', { class: 'big' }, q.q));
  if (mode === 'calc') return carte(M.kicker, h('div', { class: 'calc-big' }, q.q, ' = ?'));
  if (mode === 'emoji') return carte(q.cat || M.kicker, h('div', { class: 'emoji-big' }, q.e));
  if (mode === 'anag') return carte(`${M.kicker}, ${q.len} lettres`, h('div', { class: 'tiles' }, q.s.split('').map((c) => h('span', null, c))));
  return carte(M.kicker, h('div', { class: 'big' }, q.q), q.unit ? h('div', { class: 'foot' }, `Réponse en : ${q.unit}`) : null);
}
