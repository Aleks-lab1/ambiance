// Résumé de fin avec titres (js/titres-core.js, plan jeux .io lot 2.4) : qui gagne quoi, sans navigateur.
// Un titre par personne au plus, seuil minimum, égalité parfaite = personne, départage, robots admis, moins de 2 participants = rien.
import { attribuerTitres, dureeTxt } from '../../js/titres-core.js';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const cand = (...vals) => vals.map((v, i) => ({ ref: i, v: v[0], w: v[1], bot: !!v[2] }));
  const D = (id, mini, f = (c) => c.v, extra = {}) => ({ id, titre: id.toUpperCase(), mini, val: f, texte: (v) => `${v} ${id}`, ...extra });

  // ---- Le meilleur gagne, seulement au-dessus du seuil ----
  let t = attribuerTitres([D('a', 5)], cand([3], [9], [7]));
  check(t.length === 1 && t[0].ref === 1 && t[0].id === 'a' && t[0].titre === 'A' && t[0].val === 9 && t[0].texte === '9 a', 'le plus grand chiffre gagne le titre (id, titre, chiffre et texte rendus)', t);
  check(attribuerTitres([D('a', 10)], cand([3], [9], [7])).length === 0, 'sous le seuil : aucun titre');
  check(attribuerTitres([D('a', 5)], cand([5], [0], [0])).length === 1, 'le seuil est inclus (≥)');
  check(attribuerTitres([D('a', 0)], cand([0], [0], [0])).length === 0, 'un chiffre nul n\'est jamais un titre, même avec un seuil à 0');

  // ---- Une personne, un seul titre ----
  t = attribuerTitres([D('a', 1), D('b', 1, (c) => c.w)], cand([9, 9], [5, 4], [1, 1]));
  check(t.length === 2 && t[0].ref === 0 && t[1].ref === 1, 'la meilleure partout n\'a que le premier titre : le suivant va au 2e meilleur', t);
  check(new Set(t.map((x) => x.ref)).size === t.length, 'jamais deux titres pour la même personne');
  t = attribuerTitres([D('a', 1), D('b', 5, (c) => c.w)], cand([9, 9], [5, 4], [1, 1]));
  check(t.length === 1, 'le 2e meilleur n\'atteint pas le seuil du titre suivant : il n\'est pas donné', t);

  // ---- Égalités ----
  check(attribuerTitres([D('a', 1)], cand([4], [4], [1])).length === 0, 'égalité parfaite en tête : personne n\'a le titre');
  t = attribuerTitres([D('a', 1, (c) => c.v, { depart: (c) => c.w })], cand([4, 1], [4, 7], [1, 9]));
  check(t.length === 1 && t[0].ref === 1, 'égalité départagée par `depart` : le plus grand départage', t);
  check(attribuerTitres([D('a', 1, (c) => c.v, { depart: (c) => c.w })], cand([4, 7], [4, 7], [1, 9])).length === 0, 'égalité même au départage : personne');
  t = attribuerTitres([D('b', 1, (c) => c.w), D('a', 1)], cand([5, 9], [5, 1], [5, 1]));
  check(t.length === 1 && t[0].id === 'b' && t[0].ref === 0, 'deux ex æquo restants sur un titre : personne ne l\'a (l\'autre titre est donné normalement)', t);
  t = attribuerTitres([D('b', 1, (c) => c.w), D('a', 1)], cand([3, 9], [5, 1], [4, 1]));
  check(t.length === 2 && t[0].ref === 0 && t[1].ref === 1, 'un ex æquo disparaît quand l\'un des deux a déjà un autre titre (le 2e titre va au meilleur restant)', t);

  // ---- Participants ----
  check(attribuerTitres([D('a', 1)], cand([9])).length === 0, 'un seul participant (partie solo sans robot) : aucun titre');
  t = attribuerTitres([D('a', 1)], cand([2, 0, true], [9, 0, true]));
  check(t.length === 1 && t[0].ref === 1, 'les robots gagnent des titres comme les autres');
  check(attribuerTitres([D('a', 1)], []).length === 0 && attribuerTitres([D('a', 1)], null).length === 0 && attribuerTitres([], cand([1], [2])).length === 0, 'listes vides ou absentes : rien, sans plantage');
  check(attribuerTitres([D('a', 1)], cand([9]), { min: 1 }).length === 1, 'le minimum de participants se règle (`min`)');

  // ---- Ordre : les titres sortent dans l'ordre des définitions, les données se sérialisent ----
  t = attribuerTitres([D('z', 1), D('y', 1, (c) => c.w), D('x', 1, (c) => -c.v - c.w + 100)], cand([9, 1], [1, 9], [5, 5]));
  check(t.map((x) => x.id).join() === 'z,y,x', 'ordre des définitions conservé', t.map((x) => x.id));
  check(JSON.stringify(JSON.parse(JSON.stringify(t))) === JSON.stringify(t) && t.every((x) => typeof x.val === 'number' && typeof x.texte === 'string'),
    'résultat = données seulement (sauvegarde et réseau)');

  // ---- Durées ----
  check(dureeTxt(0) === '0 s' && dureeTxt(48.4) === '48 s' && dureeTxt(60) === '1 min 00 s' && dureeTxt(72) === '1 min 12 s' && dureeTxt(-5) === '0 s' && dureeTxt(3605) === '60 min 05 s',
    'durée affichée : 48 s, 1 min 12 s');
});
