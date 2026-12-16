// Secousse d'écran et vibration graduée (js/secousse.js).
import assert from 'node:assert/strict';

let ok = 0;
const t = (nom, fn) => { fn(); ok++; console.log('  ✓ ' + nom); };

// Faux environnement navigateur minimal.
const lite = new Set();
globalThis.document = { documentElement: { classList: { contains: (c) => lite.has(c) } } };
globalThis.matchMedia = () => ({ matches: false });
const { secouer, motifVibration } = await import('../../js/secousse.js');

function fauxEl() {
  const el = { appels: [], animate(pas, opt) { const a = { pas, opt, playState: 'running', cancel() { this.playState = 'idle'; } }; el.appels.push(a); return a; } };
  return el;
}

t('une secousse crée une animation qui revient à zéro', () => {
  const el = fauxEl(); secouer(el, 0.6);
  assert.equal(el.appels.length, 1);
  const pas = el.appels[0].pas;
  assert.match(pas[pas.length - 1].transform, /translate\(0, 0\) scale\(1\)/);
});
t('plus fort = plus long et plus ample', () => {
  const a = fauxEl(), b = fauxEl(); secouer(a, 0.2); secouer(b, 1);
  assert.ok(b.appels[0].opt.duration > a.appels[0].opt.duration);
});
t('un tremblement plus faible ne remplace pas un plus fort en cours', () => {
  const el = fauxEl(); secouer(el, 1); secouer(el, 0.2);
  assert.equal(el.appels.length, 1);
});
t('un tremblement plus fort remplace le plus faible', () => {
  const el = fauxEl(); secouer(el, 0.2); secouer(el, 0.9);
  assert.equal(el.appels.length, 2);
  assert.equal(el.appels[0].playState, 'idle');
});
t('rien en mode allégé, en animations réduites, ni pour une force nulle', () => {
  const el = fauxEl(); lite.add('lite'); secouer(el, 1); lite.delete('lite');
  globalThis.matchMedia = () => ({ matches: true }); secouer(el, 1); globalThis.matchMedia = () => ({ matches: false });
  secouer(el, 0); secouer(null, 1);
  assert.equal(el.appels.length, 0);
});
t('vibration graduée : plus grave = plus long', () => {
  const longueur = (m) => [].concat(m).reduce((a, b) => a + b, 0);
  assert.ok(longueur(motifVibration(0.1)) < longueur(motifVibration(0.4)));
  assert.ok(longueur(motifVibration(0.4)) < longueur(motifVibration(0.6)));
  assert.ok(longueur(motifVibration(0.6)) < longueur(motifVibration(1)));
});
console.log(`\n${ok} vérifications OK`);
