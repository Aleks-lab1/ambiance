// Nappe de nuit, de Noël et d'Halloween (lot 3.6) : choix de la variante d'après la date et le thème, thème sombre,
// et lisibilité des 25 couleurs de personnage sur chaque variante (contraste WCAG).
import assert from 'node:assert/strict';
import { VARIANTES, choisirVariante, contraste } from '../../js/nappe.js';
import { THEMES, themeEstSombre, luminance } from '../../js/themes.js';
import { COULEURS_PERSO } from '../../js/perso.js';

let ok = 0;
const t = async (nom, fn) => { await fn(); ok++; console.log('  ✓ ' + nom); };
const jour = (m, j) => new Date(2026, m - 1, j, 12, 0, 0);

console.log('Nappes de saison et de nuit (lot 3.6)');

await t('Noël : du 1er décembre au 6 janvier (jours limites compris)', () => {
  assert.equal(choisirVariante(jour(11, 30), false), 'classique');
  assert.equal(choisirVariante(jour(12, 1), false), 'noel');
  assert.equal(choisirVariante(jour(12, 25), false), 'noel');
  assert.equal(choisirVariante(jour(12, 31), false), 'noel');
  assert.equal(choisirVariante(jour(1, 1), false), 'noel');
  assert.equal(choisirVariante(jour(1, 6), false), 'noel');
  assert.equal(choisirVariante(jour(1, 7), false), 'classique');
});

await t('Halloween : du 20 octobre au 1er novembre (jours limites compris)', () => {
  assert.equal(choisirVariante(jour(10, 19), false), 'classique');
  assert.equal(choisirVariante(jour(10, 20), false), 'halloween');
  assert.equal(choisirVariante(jour(10, 31), false), 'halloween');
  assert.equal(choisirVariante(jour(11, 1), false), 'halloween');
  assert.equal(choisirVariante(jour(11, 2), false), 'classique');
});

await t('thème sombre = nuit, thème clair = classique (hors fêtes)', () => {
  assert.equal(choisirVariante(jour(6, 15), true), 'nuit');
  assert.equal(choisirVariante(jour(6, 15), false), 'classique');
});

await t('la fête passe avant la nuit', () => {
  assert.equal(choisirVariante(jour(12, 24), true), 'noel');
  assert.equal(choisirVariante(jour(10, 31), true), 'halloween');
});

await t('date illisible : pas de plantage', () => {
  assert.ok(VARIANTES[choisirVariante(new Date('n\'importe quoi'), false)]);
  assert.ok(VARIANTES[choisirVariante(null, true)]);
});

await t('thèmes sombres : Nuit étoilée, Néon, Terminal, Halloween… ; pas Ambiance (le thème par défaut)', () => {
  const sombres = THEMES.filter((th) => themeEstSombre(th.id)).map((th) => th.id).sort();
  for (const id of ['nuit', 'neon', 'terminal', 'halloween', 'luxe', 'minimal', 'galaxie', 'cerise']) assert.ok(sombres.includes(id), id);
  for (const id of ['ambiance', 'ocean', 'foret', 'sunset', 'hiver', 'plage', 'holo']) assert.ok(!sombres.includes(id), id);
  assert.equal(themeEstSombre('inconnu'), themeEstSombre('ambiance'));   // thème inconnu = le premier
  assert.ok(luminance('#000000') < 1 && luminance('#ffffff') > 254);
});

await t('chaque variante a toutes ses couleurs', () => {
  for (const v of Object.values(VARIANTES)) {
    for (const k of ['fond', 'bande', 'croix', 'fil', 'contour']) assert.ok(v.nappe[k], `${v.id}.nappe.${k}`);
    for (const k of ['dehors', 'joint', 'vide', 'vide2', 'miniJoint']) assert.match(v.carte[k], /^#[0-9a-f]{6}$/i, `${v.id}.carte.${k}`);
    assert.match(v.nappe.fond, /^#[0-9a-f]{6}$/i);
    assert.match(v.nappe.contour, /^#[0-9a-f]{6}$/i);
  }
});

await t('Slither.io : le contour de la saucisse se voit sur la nappe, pour les 4 variantes (≥ 3:1 sur fond, bande et croix)', () => {
  for (const v of Object.values(VARIANTES)) {
    for (const k of ['fond', 'bande', 'croix']) {
      const c = contraste(v.nappe.contour, v.nappe[k]);
      assert.ok(c >= 3, `${v.id} : contour sur ${k} = ${c.toFixed(2)}`);
    }
  }
});

await t('La conquête : les 25 couleurs restent lisibles sur les cases vides (au moins comme en classique, ou 1,4:1)', () => {
  assert.equal(COULEURS_PERSO.length, 25);
  const base = VARIANTES.classique.carte;
  const pires = {};
  for (const v of Object.values(VARIANTES)) {
    for (const c of COULEURS_PERSO) {
      for (const k of ['vide', 'vide2']) {
        const avant = contraste(c.c, base[k]);
        const ici = contraste(c.c, v.carte[k]);
        const mini = Math.min(1.4, avant - 0.05);
        assert.ok(ici >= mini, `${v.id} : ${c.id} sur ${k} = ${ici.toFixed(2)} (classique ${avant.toFixed(2)})`);
        if (!pires[v.id] || ici < pires[v.id].c) pires[v.id] = { c: ici, couleur: c.id };
      }
    }
  }
  // Variantes sombres : même noir, brun, chocolat, marine, sapin ressortent d'au moins 1,4:1.
  for (const id of ['nuit', 'halloween']) assert.ok(pires[id].c >= 1.4, `${id} : le pire est ${pires[id].couleur} (${pires[id].c.toFixed(2)})`);
  console.log('    (le moins lisible par variante : ' + Object.entries(pires).map(([id, p]) => `${id} ${p.couleur} ${p.c.toFixed(2)}`).join(' · ') + ')');
});

await t('La conquête : le joint entre les hexagones se distingue des cases vides (la grille se voit)', () => {
  for (const v of Object.values(VARIANTES)) {
    assert.ok(contraste(v.carte.joint, v.carte.vide) >= 1.05, `${v.id} : joint / vide = ${contraste(v.carte.joint, v.carte.vide).toFixed(2)}`);
    assert.ok(contraste(v.carte.dehors, v.carte.vide) >= 1.05, `${v.id} : dehors / vide`);
  }
});

console.log(`\n${ok} vérifications OK`);
