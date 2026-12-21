// Ping discret (lot 3.6) : logique pure de js/online/ping.js, sans navigateur ni réseau.
import assert from 'node:assert/strict';
import { creerMesurePing, mesureValable, niveauPing, texteMs, pingPlusLent, SEUILS, MAX_MS, GARDEES } from '../../js/online/ping.js';

let ok = 0;
const t = async (nom, fn) => { await fn(); ok++; console.log('  ✓ ' + nom); };

console.log('Ping discret (lot 3.6)');

await t('seuils : vert sous 90 ms, orange sous 200 ms, rouge au-delà', () => {
  assert.equal(SEUILS.bon, 90);
  assert.equal(SEUILS.moyen, 200);
  assert.equal(niveauPing(1), 'bon');
  assert.equal(niveauPing(89), 'bon');
  assert.equal(niveauPing(90), 'moyen');
  assert.equal(niveauPing(199), 'moyen');
  assert.equal(niveauPing(200), 'lent');
  assert.equal(niveauPing(9000), 'lent');
});

await t('pas de mesure = rien (ni niveau, ni texte)', () => {
  for (const x of [0, -5, NaN, Infinity, null, undefined, 'abc', MAX_MS + 1, {}]) {
    assert.equal(mesureValable(x), 0, String(x));
    assert.equal(niveauPing(x), '');
    assert.equal(texteMs(x), '');
  }
});

await t('texte : « 45 ms », arrondi', () => {
  assert.equal(texteMs(45), '45 ms');
  assert.equal(texteMs(45.6), '46 ms');
  assert.equal(texteMs('120'), '120 ms');
  assert.equal(texteMs(MAX_MS), '10000 ms');
});

await t('médiane des dernières mesures (un retard isolé ne compte pas)', () => {
  const m = creerMesurePing();
  assert.equal(m.ms(), 0);
  m.ajouter(50); assert.equal(m.ms(), 50);
  m.ajouter(60); assert.equal(m.ms(), 55);   // nombre pair : milieu des deux
  m.ajouter(55); assert.equal(m.ms(), 55);
  m.ajouter(900); assert.equal(m.ms(), 58);  // un pic de 900 ms (page qui bégaie) ne fait pas la médiane
  m.ajouter(52); assert.equal(m.ms(), 55);
  assert.equal(m.n, GARDEES);
});

await t('seules les 5 dernières mesures comptent', () => {
  const m = creerMesurePing();
  for (let i = 0; i < 5; i++) m.ajouter(300);
  assert.equal(m.ms(), 300);
  for (let i = 0; i < 5; i++) m.ajouter(40);
  assert.equal(m.ms(), 40);
  assert.equal(m.n, 5);
});

await t('mesures invalides ignorées, reset', () => {
  const m = creerMesurePing();
  assert.equal(m.ajouter(0), false);
  assert.equal(m.ajouter(-3), false);
  assert.equal(m.ajouter(NaN), false);
  assert.equal(m.ajouter(MAX_MS + 5), false);
  assert.equal(m.n, 0);
  assert.equal(m.ajouter(70), true);
  m.reset();
  assert.equal(m.ms(), 0);
  assert.equal(m.n, 0);
});

await t('le joueur le plus lent', () => {
  assert.deepEqual(pingPlusLent({ a: 40, b: 210, c: 95 }), { pid: 'b', ms: 210 });
  assert.equal(pingPlusLent({}), null);
  assert.equal(pingPlusLent(null), null);
  assert.equal(pingPlusLent({ a: 0, b: NaN, c: -1 }), null);
  assert.deepEqual(pingPlusLent({ a: 0, b: 33 }), { pid: 'b', ms: 33 });
});

console.log(`\n${ok} vérifications OK`);
