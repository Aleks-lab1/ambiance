// Mode allégé automatique des jeux .io (lot 3.3) : la logique de mesure (`creerMesure`) sans navigateur, le premier du
// classement de Diep.io en un seul passage, et le passage en mode allégé (`surveillerImages`, `passerEnLeger`) avec un faux DOM.
import assert from 'node:assert/strict';
import { creerMesure, SEUIL_IMAGES } from '../../js/online/leger.js';
import { creerMonde, pas, classement, premierDuClassement } from '../../js/diep-core.js';

let ok = 0;
const t = async (nom, fn) => { await fn(); ok++; console.log('  ✓ ' + nom); };

console.log('Mode allégé automatique (lot 3.3)');

/** Joue `n` images espacées de `ms` à partir de `t0` ; renvoie la date de la dernière et la liste des déclenchements. */
function jouer(m, t0, n, ms, visible = true) {
  const decl = [];
  let tt = t0;
  for (let i = 0; i < n; i++) { tt += ms; if (m.image(tt, visible)) decl.push(tt); }
  return { t: tt, decl };
}

await t('seuils : 30 images/s, 3 fenêtres de suite, 2 s de mise en route', () => {
  assert.equal(SEUIL_IMAGES.fps, 30);
  assert.equal(SEUIL_IMAGES.fenetres, 3);
  assert.equal(SEUIL_IMAGES.chauffe, 2000);
});

await t('une cadence de 60 images/s ne déclenche jamais', () => {
  const m = creerMesure();
  const r = jouer(m, 1000, 60 * 30, 1000 / 60);
  assert.equal(r.decl.length, 0);
  assert.equal(m.fait, false);
});

await t('une cadence de 20 images/s déclenche une seule fois, après la mise en route et 3 fenêtres', () => {
  const m = creerMesure();
  const r = jouer(m, 1000, 20 * 12, 50);
  assert.equal(r.decl.length, 1, 'une seule fois');
  const delai = r.decl[0] - 1000;
  assert.ok(delai >= 2000 + 3000 - 100 && delai <= 2000 + 4000 + 100, `déclenché après ${delai} ms (mise en route 2 s + 3 fenêtres de 1 s)`);
  assert.equal(m.fait, true);
  assert.equal(m.image(99999, true), false, 'plus rien après');
});

await t('pendant la mise en route, rien ne compte (chargement, premières compilations)', () => {
  const m = creerMesure();
  const r = jouer(m, 0, 30, 60);   // 1,8 s à 16 images/s : encore dans les 2 s
  assert.equal(r.decl.length, 0);
});

await t('une fenêtre rapide remet le compte à zéro', () => {
  const m = creerMesure({ chauffe: 0 });
  let tt = 0;
  // 2 fenêtres lentes (20/s), 1 rapide (60/s), 2 lentes : jamais 3 de suite
  for (const ms of [50, 50, 16.7, 50, 50]) { const r = jouer(m, tt, Math.round(1000 / ms) + 1, ms); tt = r.t; assert.equal(r.decl.length, 0, `fenêtre à ${ms} ms`); }
  assert.equal(m.fait, false);
  const r = jouer(m, tt, 20 * 3, 50);
  assert.equal(r.decl.length, 1, 'puis 3 lentes de suite : déclenche');
});

await t('page cachée ou trou de plus de 2,5 s : la mesure recommence (images arrêtées ≠ appareil lent)', () => {
  const m = creerMesure({ chauffe: 0 });
  let r = jouer(m, 0, 20 * 2, 50);   // 2 fenêtres lentes
  assert.equal(r.decl.length, 0);
  assert.equal(m.image(r.t + 10000, true), false, 'trou de 10 s : recommence');
  r = jouer(m, r.t + 10000, 20 * 2, 50);
  assert.equal(r.decl.length, 0, 'seulement 2 fenêtres depuis le trou');
  assert.equal(m.image(r.t + 50, false), false, 'page cachée : recommence');
  r = jouer(m, r.t + 50, 20 * 2, 50);
  assert.equal(r.decl.length, 0);
  r = jouer(m, r.t, 20 * 2, 50);
  assert.equal(r.decl.length, 1, 'puis assez de fenêtres lentes de suite');
});

await t('seuils d\'essai : fps, fenetres et fenetreMs réglables (porte d\'essai des tests)', () => {
  const m = creerMesure({ fps: 1000, fenetres: 2, fenetreMs: 100, chauffe: 0 });
  const r = jouer(m, 0, 40, 10);
  assert.equal(r.decl.length, 1);
  assert.ok(r.decl[0] <= 330, `déclenché vite (${r.decl[0]} ms)`);
});

// ---------- Faux DOM : surveillerImages / passerEnLeger ----------
function fauxDom({ lite = false, webdriver = false, essai } = {}) {
  const classes = new Set(lite ? ['lite'] : []);
  globalThis.document = { documentElement: { classList: { contains: (c) => classes.has(c), add: (c) => classes.add(c) } }, visibilityState: 'visible' };
  globalThis.window = { __legerEssai: essai };
  Object.defineProperty(globalThis, 'navigator', { value: { webdriver }, configurable: true });
  let maintenant = 0;
  globalThis.performance = { now: () => maintenant };
  return { classes, avancer: (ms) => { maintenant += ms; } };
}

await t('surveillerImages : appareil lent → la classe « lite » est posée une seule fois', async () => {
  const dom = fauxDom({ essai: { fps: 1000, fenetres: 2, fenetreMs: 100, chauffe: 0 } });
  const { surveillerImages } = await import('../../js/online/leger.js');
  const lent = surveillerImages();
  for (let i = 0; i < 100; i++) { dom.avancer(10); lent.image(); }
  assert.ok(dom.classes.has('lite'), 'classe lite posée');
  lent.destroy();
});

await t('surveillerImages : rien sous webdriver sans porte d\'essai, rien si déjà allégé', async () => {
  let dom = fauxDom({ webdriver: true });
  const { surveillerImages } = await import('../../js/online/leger.js');
  let lent = surveillerImages();
  for (let i = 0; i < 2000; i++) { dom.avancer(100); lent.image(); }
  assert.ok(!dom.classes.has('lite'), 'jamais dans les tests automatiques');
  dom = fauxDom({ lite: true, essai: { fps: 1000, chauffe: 0 } });
  lent = surveillerImages();
  for (let i = 0; i < 200; i++) { dom.avancer(10); lent.image(); }
  assert.ok(dom.classes.has('lite'));   // déjà là : ne fait rien de plus, pas d'erreur
});

// ---------- Premier du classement de Diep.io ----------
await t('premierDuClassement = classement(w)[0] (mêmes égalités), sur des mondes joués et des cas construits', () => {
  for (const [mode, seed] of [['ffa', 1], ['ffa', 2], ['maze', 3], ['2tdm', 4], ['sandbox', 5]]) {
    const w = creerMonde([{ pid: 'p1', nom: 'A' }], 8, { mode, seed });
    for (let i = 0; i < 600; i++) {
      pas(w, 1 / 60);
      if (i % 100 === 0) assert.equal(premierDuClassement(w), classement(w)[0], `${mode} à l'image ${i}`);
    }
    assert.equal(premierDuClassement(w), classement(w)[0]);
  }
  const mk = (id, score, kills, extra = {}) => ({ id, score, kills, ...extra });
  const cas = [
    [mk(3, 10, 1), mk(1, 10, 1), mk(2, 10, 2)],                       // égalité de score : plus d'éliminations
    [mk(5, 7, 0), mk(2, 7, 0), mk(9, 7, 0)],                          // égalité parfaite : plus petit id
    [mk(1, 99, 9, { closer: true }), mk(4, 5, 0), mk(2, 5, 0, { dominator: true })],   // Closers et Dominators ignorés
    [mk(8, 3, 3)],
  ];
  for (const tanks of cas) assert.equal(premierDuClassement({ tanks }), classement({ tanks })[0]);
  assert.equal(premierDuClassement({ tanks: [] }), undefined);
  assert.equal(premierDuClassement({ tanks: [mk(1, 1, 1, { closer: true })] }), undefined);
});

console.log(`\n${ok} vérifications passées`);
