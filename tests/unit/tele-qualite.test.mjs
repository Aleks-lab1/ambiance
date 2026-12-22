// Réglage automatique de l'écran télé (js/online/tele-qualite.js) : netteté, fluidité, vitesse du jeu.
import assert from 'node:assert/strict';
import { creerRegulateur, ratioDe, rattraper, verdict, CRANS } from '../../js/online/tele-qualite.js';

let ok = 0;
const t = (nom, fn) => { fn(); ok++; console.log('  ✓ ' + nom); };
/** Télé simulée : `ips(cran, s)` = images/s qu'elle tient ; joue `s` secondes, renvoie la suite des crans. */
function tele(reg, ips, s, h = { t: 1000 }) {
  const suite = [reg.cran], fin = h.t + s * 1000;
  while (h.t < fin) { h.t += 1000 / ips(reg.cran, h.t / 1000); if (reg.image(h.t)) suite.push(reg.cran); }
  return suite;
}
const sur = (H, dpr) => (c) => ratioDe(c, H, dpr);

t('netteté : 1080 lignes sur une télé qui annonce 540 × 2, jamais plus fin que l\'écran, jamais sous 720', () => {
  assert.equal(ratioDe(2, 540, 2) * 540, 1080);
  assert.equal(ratioDe(2, 1080, 2) * 1080, 1080);
  assert.equal(ratioDe(2, 720, 1), 1);
  assert.equal(ratioDe(0, 1080, 2), 2);
  assert.equal(ratioDe(0, 900, 3), 2);
  for (let c = 0; c < CRANS.length; c++) assert.ok(ratioDe(c, 1080, 1) * 1080 >= 719.9);
});
t('fluide : rien ne change', () => {
  assert.deepEqual(tele(creerRegulateur({ ratio: sur(1080, 1) }), () => 60, 60), [0]);
  assert.deepEqual(tele(creerRegulateur({ depart: 2, plafond: 2, ratio: sur(540, 2) }), () => 50, 60), [2], 'télé à 50 images/s');
});
t('lente : les effets partent d\'abord, la netteté ensuite seulement', () => {
  const s = tele(creerRegulateur({ ratio: sur(1080, 2) }), (c) => [15, 20, 28, 35, 45][c], 40);
  assert.deepEqual(s, [0, 1, 2, 3, 4]);
});
t('écran déjà en 1080 : les crans identiques sont sautés', () => {
  assert.deepEqual(tele(creerRegulateur({ ratio: sur(1080, 1) }), (c) => (c < 3 ? 25 : 45), 40), [0, 1, 3]);
});
t('baisser n\'apporte rien (télé bloquée à 30 images/s) : retour à l\'image nette, et on n\'y touche plus', () => {
  const r = creerRegulateur({ depart: 2, plafond: 2, ratio: sur(540, 2) });
  assert.deepEqual(tele(r, () => 30, 120), [2, 3, 4, 2]);
  assert.equal(r.fige, true);
});
t('passage difficile : la netteté remonte ensuite', () => {
  const r = creerRegulateur({ depart: 2, plafond: 2, ratio: sur(540, 2) });
  const s = tele(r, (c, sec) => (sec < 8 ? 30 : 60), 60);
  assert.equal(s.at(-1), 2); assert.ok(Math.max(...s) > 2);
});
t('remontée ratée : on redescend une seule fois, sans va-et-vient', () => {
  const s = tele(creerRegulateur({ depart: 2, plafond: 2, ratio: sur(540, 2) }), (c) => (c === 2 ? 35 : 60), 200);
  assert.deepEqual(s, [2, 3, 2, 3]);
});
t('télé reconnue : ne remonte jamais au-dessus de son plafond', () => {
  assert.deepEqual(tele(creerRegulateur({ depart: 2, plafond: 2, ratio: sur(1080, 2) }), () => 60, 100), [2]);
});
t('page cachée ou trou : la mesure recommence', () => {
  const r = creerRegulateur({ ratio: sur(1080, 1) });
  for (let i = 1; i < 60; i++) assert.equal(r.image(i * 3000), false);
  for (let i = 0; i < 300; i++) assert.equal(r.image(200000 + i * 50, false), false);
});

const joue = (dt, h) => { const l = []; const r = rattraper(dt, (d) => { l.push(d); return l.length === 2; }, h || (() => 0)); return { l, r, total: l.reduce((a, b) => a + b, 0) }; };
t('vitesse du jeu : tout le temps passé est joué, par tranches de 0,05 s au plus', () => {
  for (const dt of [0.007, 1 / 60, 0.05, 0.08, 0.125, 0.2]) {
    const j = joue(dt);
    assert.ok(Math.abs(j.total - dt) < 1e-3, `${dt} → ${j.total}`); assert.ok(Math.max(...j.l) <= 0.05);
  }
  assert.equal(joue(1 / 60).l.length, 1);
  assert.equal(joue(0.12).r, true); assert.equal(joue(0.01).r, false);
});
t('vitesse du jeu : 0,25 s au plus, une longue absence est une pause, un calcul trop lent ne s\'enlise pas', () => {
  assert.ok(Math.abs(joue(0.8).total - 0.25) < 1e-3);
  assert.equal(joue(60).total, 0.05);
  let c = 0; assert.equal(joue(0.25, () => (c += 45)).l.length, 1);
  let n = 0; rattraper(0.2, () => { n++; return null; }, () => 0); assert.equal(n, 1);
});
t('diagnostic', () => {
  assert.equal(verdict(25, [{ nom: 'Bob', mode: 'relais', ms: 300 }]), 'La télé peine à dessiner le jeu.');
  assert.equal(verdict(60, [{ nom: 'Bob', mode: 'relais', ms: 0 }, { nom: 'Léa', mode: 'direct', ms: 40 }]), 'Liaison lente : Bob.');
  assert.equal(verdict(60, []), 'Tout va bien.');
});
console.log(`${ok} vérifications`);
