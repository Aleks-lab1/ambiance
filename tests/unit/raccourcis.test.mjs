// Raccourcis clavier communs (Échap, F, M) et sensibilité de la souris de Slither.io (lot 2.8) : logique sans navigateur.
import assert from 'node:assert/strict';

let ok = 0;
const t = (nom, fn) => { fn(); ok++; console.log('  ✓ ' + nom); };
const ta = async (nom, fn) => { await fn(); ok++; console.log('  ✓ ' + nom); };

const { SOURIS, SOURIS_CHOIX, SOURIS_DEFAUT, nomSouris, reglageSouris, ecartAngle, suivreAngle } = await import('../../js/online/souris.js');
const { raccourcisPC } = await import('../../js/online/raccourcis.js');

const PI = Math.PI;
const proche = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// ---------- Sensibilité de la souris ----------
t('table SOURIS : douce / normale / vive, « normale » = comportement d\'avant (zone 10 px, direction tout de suite)', () => {
  assert.deepEqual(SOURIS_CHOIX, ['douce', 'normale', 'vive']);
  assert.equal(SOURIS_DEFAUT, 'normale');
  assert.equal(SOURIS.normale.zone, 10);
  assert.equal(SOURIS.normale.vmax, Infinity);
  assert.ok(SOURIS.douce.zone > SOURIS.normale.zone && SOURIS.normale.zone > SOURIS.vive.zone, 'zones mortes : douce > normale > vive');
  assert.ok(Number.isFinite(SOURIS.douce.vmax) && SOURIS.douce.vmax > 0, 'seule la douce lisse la direction');
  assert.equal(SOURIS.vive.vmax, Infinity);
});

t('un réglage inconnu ou abîmé donne « normale »', () => {
  for (const v of [undefined, null, '', 'turbo', 42, {}, [], '__proto__', 'constructor', 'toString']) assert.equal(nomSouris(v), 'normale', String(v));
  assert.equal(reglageSouris('turbo'), SOURIS.normale);
  assert.equal(reglageSouris('douce'), SOURIS.douce);
  assert.equal(reglageSouris('vive'), SOURIS.vive);
});

t('ecartAngle : toujours le plus court chemin, dans ]-π, π]', () => {
  proche(ecartAngle(0, 1), 1);
  proche(ecartAngle(1, 0), -1);
  proche(ecartAngle(PI - 0.1, -PI + 0.1), 0.2);   // de part et d'autre du « bas » : 0,2 et non −6,08
  proche(ecartAngle(-PI + 0.1, PI - 0.1), -0.2);
  proche(ecartAngle(0, 7), 7 - 2 * PI);
  assert.ok(Math.abs(ecartAngle(0, PI)) - PI < 1e-9);
});

t('suivreAngle : tourne de vmax × dt au plus, par le plus court chemin, sans dépasser la cible', () => {
  proche(suivreAngle(0, 1, 4, 0.1), 0.4);                 // 4 rad/s pendant 0,1 s
  proche(suivreAngle(0, -1, 4, 0.1), -0.4);
  assert.equal(suivreAngle(0, 0.3, 4, 0.1), 0.3);          // assez près : pile sur la cible
  proche(suivreAngle(PI - 0.1, -PI + 0.1, 1, 0.05), PI - 0.1 + 0.05); // passe par le bas, pas par le haut
  assert.equal(suivreAngle(0, 2, Infinity, 0.016), 2);     // normale / vive : tout de suite
  assert.equal(suivreAngle(0, 2, Infinity, 0), 2);         // même sans temps écoulé
});

t('suivreAngle : un demi-tour avec la souris douce arrive en moins d\'une seconde et par pas réguliers', () => {
  const v = SOURIS.douce.vmax;
  let a = 0, n = 0, prec = 0;
  const cible = PI * 0.99;
  while (a !== cible && n < 600) {
    a = suivreAngle(a, cible, v, 1 / 60);
    assert.ok(a - prec <= v / 60 + 1e-9, 'pas trop grand'); prec = a; n++;
  }
  assert.equal(a, cible);
  assert.ok(n > 3, 'plusieurs images intermédiaires : ' + n);
  assert.ok(n / 60 < 1, `arrivé en ${(n / 60).toFixed(2)} s`);
});

// ---------- Raccourcis clavier ----------
function banc(over = {}, { opts = {} } = {}) {
  const ecouteurs = { keydown: [], keyup: [], blur: [] };
  const cible = {
    addEventListener: (n, f) => ecouteurs[n].push(f),
    removeEventListener: (n, f) => { ecouteurs[n] = ecouteurs[n].filter((x) => x !== f); },
  };
  const etat = { menu: 0, plein: 0, son: 0, pc: true, modale: false, actif: true };
  const g = { menu: () => { etat.menu++; } };
  const r = raccourcisPC(g, {
    actif: () => etat.actif,
    env: { cible, ordinateur: () => etat.pc, modale: () => etat.modale, plein: () => { etat.plein++; }, son: () => { etat.son++; }, differer: (f) => f(), ...over },
    ...opts,
  });
  const touche = (type, code, extra = {}) => { for (const f of ecouteurs[type === 'bas' ? 'keydown' : 'keyup']) f({ code, ctrlKey: false, altKey: false, metaKey: false, repeat: false, target: { tagName: 'BODY' }, ...extra }); };
  return { etat, r, ecouteurs, bas: (c, e) => touche('bas', c, e), haut: (c, e) => touche('haut', c, e), appui: (c, e) => { touche('bas', c, e); touche('haut', c, e); } };
}

t('Échap ouvre le menu de la partie, F bascule le plein écran, M coupe le son (au relâchement)', () => {
  const b = banc();
  b.appui('Escape'); assert.equal(b.etat.menu, 1);
  b.appui('KeyF'); assert.equal(b.etat.plein, 1);
  b.bas('KeyM'); assert.equal(b.etat.son, 0, 'rien tant que M est tenue'); b.haut('KeyM'); assert.equal(b.etat.son, 1);
  b.appui('KeyM'); assert.equal(b.etat.son, 2, 'M rebascule');
});

t('une touche qui se répète (maintenue) ne fait rien de plus', () => {
  const b = banc();
  b.bas('Escape'); b.bas('Escape', { repeat: true }); b.bas('Escape', { repeat: true });
  assert.equal(b.etat.menu, 1);
  b.bas('KeyF'); b.bas('KeyF', { repeat: true }); assert.equal(b.etat.plein, 1);
  b.bas('KeyM'); b.bas('KeyM', { repeat: true }); b.bas('KeyM', { repeat: true }); b.haut('KeyM'); assert.equal(b.etat.son, 1);
});

t('M tenue + un chiffre (Diep.io : mettre une amélioration en file) ne touche pas au son', () => {
  const b = banc();
  b.bas('KeyM'); b.appui('Digit3'); b.haut('KeyM');
  assert.equal(b.etat.son, 0);
  b.bas('KeyM'); b.appui('Numpad5'); b.haut('KeyM');
  assert.equal(b.etat.son, 0, 'pavé numérique aussi');
  b.appui('KeyM'); assert.equal(b.etat.son, 1, 'M seule après coup : le son bascule');
  b.appui('Digit1'); assert.equal(b.etat.son, 1, 'un chiffre sans M ne fait rien ici');
  b.bas('KeyM'); b.haut('KeyM'); assert.equal(b.etat.son, 2);
});

t('un chiffre pressé AVANT M (puis relâché) ne bloque pas M', () => {
  const b = banc();
  b.bas('Digit2'); b.bas('KeyM'); b.haut('Digit2'); b.haut('KeyM');
  assert.equal(b.etat.son, 1);
});

t('M tenue puis la fenêtre perd le focus : rien ne bascule au retour', () => {
  const b = banc();
  b.bas('KeyM');
  for (const f of b.ecouteurs.blur) f();
  b.haut('KeyM');
  assert.equal(b.etat.son, 0);
});

t('rien dans un champ de texte, avec Ctrl / Alt / Méta, sur un téléphone, quand la partie n\'est pas active', () => {
  const b = banc();
  for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) { b.appui('Escape', { target: { tagName: tag } }); b.appui('KeyF', { target: { tagName: tag } }); b.appui('KeyM', { target: { tagName: tag } }); }
  for (const m of ['ctrlKey', 'altKey', 'metaKey']) { b.appui('Escape', { [m]: true }); b.appui('KeyF', { [m]: true }); b.appui('KeyM', { [m]: true }); }
  assert.deepEqual([b.etat.menu, b.etat.plein, b.etat.son], [0, 0, 0]);
  b.etat.pc = false;
  b.appui('Escape'); b.appui('KeyF'); b.appui('KeyM');
  assert.deepEqual([b.etat.menu, b.etat.plein, b.etat.son], [0, 0, 0], 'téléphone');
  b.etat.pc = true; b.etat.actif = false;
  b.appui('Escape'); b.appui('KeyF'); b.appui('KeyM');
  assert.deepEqual([b.etat.menu, b.etat.plein, b.etat.son], [0, 0, 0], 'partie pas active');
  b.etat.actif = true;
  b.appui('Escape'); assert.equal(b.etat.menu, 1, 'puis ça marche');
});

t('une fenêtre ouverte : Échap (qui la ferme), F et M ne font rien de plus', () => {
  const b = banc();
  b.etat.modale = true;
  b.appui('Escape'); b.appui('KeyF'); b.appui('KeyM');
  assert.deepEqual([b.etat.menu, b.etat.plein, b.etat.son], [0, 0, 0]);
  b.etat.modale = false;
  b.appui('Escape'); assert.equal(b.etat.menu, 1);
});

t('M pressée avant l\'ouverture d\'une fenêtre, relâchée dedans : pas de bascule', () => {
  const b = banc();
  b.bas('KeyM'); b.etat.modale = true; b.haut('KeyM');
  assert.equal(b.etat.son, 0);
});

t('les autres touches (flèches, Espace, chiffres, lettres de Diep.io) ne sont jamais prises', () => {
  const b = banc();
  for (const c of ['ArrowLeft', 'ArrowUp', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyZ', 'KeyE', 'KeyC', 'KeyH', 'KeyV', 'KeyB', 'KeyK', 'KeyO', 'Enter', 'ShiftLeft', 'Digit1', 'Digit8']) b.appui(c);
  assert.deepEqual([b.etat.menu, b.etat.plein, b.etat.son], [0, 0, 0]);
});

t('destroy retire les écouteurs : plus aucun raccourci', () => {
  const b = banc();
  assert.ok(b.ecouteurs.keydown.length && b.ecouteurs.keyup.length);
  b.r.destroy();
  assert.equal(b.ecouteurs.keydown.length, 0); assert.equal(b.ecouteurs.keyup.length, 0); assert.equal(b.ecouteurs.blur.length, 0);
  b.r._bas({ code: 'Escape', target: { tagName: 'BODY' } });
  assert.equal(b.etat.menu, 0);
});

await ta('le menu s\'ouvre APRÈS la touche, pas pendant (sinon la fenêtre du menu recevrait le même Échap et se fermerait)', async () => {
  const b = banc({ differer: (f) => setTimeout(f, 0) });
  b.bas('Escape');
  assert.equal(b.etat.menu, 0, 'pas dans le même tour');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(b.etat.menu, 1, 'un tour plus tard');
  // Une fenêtre ouverte entre-temps, ou le jeu quitté : le menu ne s'ouvre pas.
  b.bas('Escape'); b.etat.modale = true;
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(b.etat.menu, 1, 'fenêtre ouverte entre-temps');
  b.etat.modale = false; b.bas('Escape'); b.r.destroy();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(b.etat.menu, 1, 'jeu quitté entre-temps');
});

t('écoute en « capture » sur la fenêtre (avant la fenêtre qui se ferme sur Échap)', () => {
  const appels = [];
  const cible = { addEventListener: (n, f, c) => appels.push([n, c]), removeEventListener() {} };
  raccourcisPC({}, { env: { cible } });
  assert.deepEqual(appels.filter(([n]) => n !== 'blur'), [['keydown', true], ['keyup', true]]);
});

console.log(`\n${ok} tests OK`);
