// Dictionaire du Bon Mot (js/data/mots.js + js/bonmot-core.js), sans navigateur.
import { createRequire } from 'node:module';
import * as data from '../../js/data/mots.js';
import { makeDico, makeThemes, normWord, fits, minLength, composeWord, levelOf, LEVELS } from '../../js/bonmot-core.js';
import THEMES from '../../js/data/bonmot-themes.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

const t0 = performance.now();
const d = makeDico(data);
console.log(`dictionnaire : ${d.size} mots, décodé en ${(performance.now() - t0).toFixed(0)} ms`);
check(d.size > 300000, 'plus de 300 000 mots', d.size);
for (const k of ['size', 'has', 'playable', 'withPrefix', 'candidates', 'draw', 'countFor', 'examples', 'chainLetters', 'randomStart'])
  check(k in d, `makeDico() renvoie ${k}`);
const yes = ['dernier', 'Dernier', 'éléphant', 'elephant', 'chevaux', 'smartphone', 'œuf', 'kiffé', // courants, accents, ligatures
  'kevin', 'lucas', 'inès', // prénoms
  'zgeg', 'beuteu', 'bzez', 'bbl', 'kayakoubeme', 'cuni', 'narvalo', 'chépa']; // argot / verlan
for (const w of yes) check(d.has(normWord(w)), `accepte « ${w} »`);
for (const w of ['xyzzq', 'qwxqw']) check(!d.has(normWord(w)), `refuse « ${w} »`);
for (const pos of ['start', 'end', 'in']) for (const L of [1, 2, 3]) {
  const c = d.candidates(pos, L);
  check(c.length > 0 && c.every((x) => x.s.length === L), `tirage ${L} lettre(s) (${pos}) : ${c.length} possibilités`);
}
check(fits('dernier', 'de') && fits('dernier', 'rn', 'in') && !fits('dernier', 'rn'), 'fits() début / dedans');
check(minLength('de') >= 3 && minLength('a') >= 2, 'minLength()', [minLength('de'), minLength('a')]);
const used = new Set();
check(d.examples('de', 'start', used).length > 0, 'examples("de")');
// « Finit par » : pas de fins trop faciles (pluriels, conjugaisons), et des exemples qui ne sont pas conjugués.
check(d.candidates('end', 1).every((c) => !/[sxz]$/.test(c.s)) && d.candidates('end', 2).every((c) => !/(nt|ai|ee)$/.test(c.s)), 'fins sans s, x, z, nt, ai, ée');
check(fits('boulanger', 'er', 'end') && !fits('boulanger', 'bo', 'end'), 'fits() à la fin');
const exEnd = d.examples('le', 'end', used, 5);
check(exEnd.length > 0 && exEnd.every((w) => normWord(w).endsWith('le')), 'examples("le", à la fin)', exEnd);
check(d.countFor('de', 'start') > d.countFor('wh', 'start'), 'countFor() : DE plus facile que WH', [d.countFor('de', 'start'), d.countFor('wh', 'start')]);
// Mot écrit dans le cadre : les lettres imposées + ce que le joueur tape, au bon endroit.
check(composeWord('de', 'rnier', 'start') === 'dernier' && composeWord('le', 'par', 'end') === 'parle' && composeWord('rn', 'dernier', 'in') === 'dernier', 'composeWord()');
// Difficulté : 4 noms, temps bonus pour les 2 plus durs.
check(LEVELS.length === 4 && LEVELS.every((l) => !l.name) && LEVELS[0].bonus === 0 && LEVELS[2].bonus === 2 && LEVELS[3].bonus === 4, 'bonus de temps des difficultés (sans nom)', LEVELS);
check(levelOf(5000) === 0 && levelOf(5) === 3 && levelOf(100, true) === 0 && levelOf(3, true) === 3, 'levelOf()');
// Thèmes : au moins 10, chaque thème a de quoi tirer des lettres, pluriels et féminins acceptés.
const th = makeThemes(THEMES);
check(THEMES.length >= 10 && ['animaux', 'lieux', 'manger', 'metiers'].every((id) => th.get(id)), `${THEMES.length} thèmes, dont Animaux, Pays et villes, À manger, Métiers`);
for (const t of THEMES) {
  const c1 = th.candidates(t.id, 'start', 1), cEnd = th.candidates(t.id, 'end', 1), cIn = th.candidates(t.id, 'in', 2);
  check(c1.length >= 8 && cEnd.length >= 3 && cIn.length >= 5, `thème ${t.name} : ${t.words.length} mots, ${c1.length} débuts, ${cEnd.length} fins, ${cIn.length} « contient »`);
  const r = th.draw(t.id, 'start', 2);
  check(r && th.countFor(t.id, r.s, 'start') >= 1 && th.examples(t.id, r.s, 'start', new Set(), 1).length === 1, `thème ${t.name} : tirage « ${r && r.s} » jouable`);
}
for (const [id, w] of [['animaux', 'Chevaux'], ['animaux', 'éléphants'], ['manger', 'frites'], ['metiers', 'boulangère'], ['metiers', 'coiffeuse'], ['metiers', 'actrice'], ['lieux', 'France']])
  check(th.has(id, w), `thème ${id} accepte « ${w} »`);
for (const [id, w] of [['animaux', 'table'], ['manger', 'voiture'], ['metiers', 'chat']]) check(!th.has(id, w), `thème ${id} refuse « ${w} »`);
check(d.chainLetters('dernier', 1, used).letters === 'r', 'enchaînement : dernier → r', d.chainLetters('dernier', 1, used));
check(/^[a-z]$/.test(d.randomStart()), 'randomStart() donne une lettre');
done();
