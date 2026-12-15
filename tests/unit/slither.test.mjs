// Slither.io : tests unitaires de la logique (js/slither-core.js), sans navigateur.
// Vérifie : nappe géante fixe 240×135, 15 bots et mode sans limite par défaut, traversée des bords sans mort,
// croissance, boost (vitesse + perte de taille + miettes), propre corps sans danger, collision corps adverse → festin,
// tête-à-tête (la grosse élimine la petite ; taille égale = les deux), réapparition + invincibilité, flux + deltas réseau.
import { createRequire } from 'node:module';
import {
  REGLAGES, BOTS_DEFAUT, tailleTxt, rayonDe, longueurDe, champVue,
  wrapX, diffX, diffY, creerMonde, pas,
  paquetMonde, nourritureEntiere, changementsNourriture, mondeDistant,
} from '../../js/slither-core.js';

const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

// 1. Valeurs par défaut & formatage des tailles.
check(REGLAGES.W === 240 && REGLAGES.H === 135, 'nappe géante fixe en 16:9 (240 × 135)');
check(BOTS_DEFAUT === 15, '15 bots par défaut');
check(tailleTxt(30) === '30 cm' && tailleTxt(100) === '1 m' && tailleTxt(325) === '3,25 m' && tailleTxt(1050) === '10,5 m', 'formatage cm / m', [tailleTxt(30), tailleTxt(100), tailleTxt(325), tailleTxt(1050)]);
check(rayonDe(300) > rayonDe(30) && longueurDe(300) > longueurDe(30) * 5 && champVue(500) > champVue(30), 'rayon, longueur et champ de vision grandissent avec la taille');

// 2. Création par défaut : 15 bots + mode sans limite + 360 condiments.
const wDef = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }]);
check(wDef.e.length === 16 && wDef.e.filter((e) => e.bot).length === 15 && wDef.but === 0 && wDef.temps === 0 && wDef.f.length === REGLAGES.nourriture,
  'monde par défaut : 15 bots, mode sans limite, 360 condiments', { n: wDef.e.length, but: wDef.but, temps: wDef.temps, f: wDef.f.length });

// 3. Traversée des bords sans bord mortel (toroïdal).
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 0);
  const a = w.e[0];
  a.inv = 0; a.ang = 0; a.pts = [[w.W - 0.3, 50], [w.W - 0.85, 50], [w.W - 1.4, 50], [w.W - 1.95, 50]];
  for (let i = 0; i < 15; i++) pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.vivant && a.pts[0][0] > 0 && a.pts[0][0] < 10 && Math.abs(diffX(a.pts[1][0], a.pts[0][0], w.W)) < 1,
    'traversée du bord droit : la saucisse ressort à gauche vivante et continue', a.pts[0]);

  // Fluidité de la queue : à chaque image, la queue avance en continu (jamais figée ni de saut brusque).
  w.f.length = 0;
  const pasQueue = [];
  for (let i = 0; i < 12; i++) {
    const q0 = a.pts[a.pts.length - 1];
    pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
    const q1 = a.pts[a.pts.length - 1];
    pasQueue.push(Math.hypot(diffX(q0[0], q1[0], w.W), diffY(q0[1], q1[1], w.H)));
  }
  const attendu = REGLAGES.vitesse * REGLAGES.pas;
  check(pasQueue.every((d) => Math.abs(d - attendu) < 0.03),
    'queue fluide : elle glisse exactement du même pas à chaque image sans saccade', pasQueue);
}

// 4. Croissance en mangeant + Boost (plus vite, consomme de la longueur, sème des miettes).
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'ciel' }], 0);
  const a = w.e[0];
  a.inv = 0; a.ang = 0;
  // Place un gros condiment juste devant sa bouche.
  w.f.push({ id: ++w.fid, x: wrapX(a.pts[0][0] + 0.6, w.W), y: a.pts[0][1], k: 7, v: 50, r: 0.8, c: 'jaune' });
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.taille >= 79, 'manger un gros festin fait grandir la saucisse', a.taille);

  w.f.length = 0;
  const x0 = a.pts[0][0], t0 = a.taille, miettes0 = w.f.filter((f) => f.k === 8).length;
  for (let i = 0; i < 30; i++) pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: true }), true);
  const distBoost = Math.abs(diffX(x0, a.pts[0][0], w.W));
  const miettes1 = w.f.filter((f) => f.k === 8).length;
  check(distBoost > 8.5 && a.taille < t0 - 1 && miettes1 > miettes0,
    'boost : avance vite, consomme de la longueur et sème des miettes mangeables', { distBoost, avant: t0, apres: a.taille, miettes: miettes1 - miettes0 });
}

// 5. Propre corps sans danger.
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }], 0);
  const a = w.e[0];
  a.inv = 0; a.taille = 120;
  // Boucle serrée qui repasse sur sa propre queue.
  a.pts = [[50, 50], [50.5, 50], [51, 50.5], [50.5, 51], [50, 50.5], [50, 50]];
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.vivant, 'passer sur son propre corps est sans danger');
}

// 6. Tête contre le corps d'une autre saucisse → explosion en festin + réapparition après 3 s.
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 0);
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 120; b.taille = 120;
  b.pts = [[60, 50], [59.4, 50], [58.8, 50], [58.2, 50], [57.6, 50], [57, 50]];
  a.ang = Math.PI / 2;
  a.pts = [[58.2, 49.4], [58.2, 48.8], [58.2, 48.2], [58.2, 47.6]];
  const festins0 = w.f.filter((f) => f.k === 7).length;
  pas(w, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  const festins1 = w.f.filter((f) => f.k === 7).length;
  check(!a.vivant && b.vivant && b.kills === 1 && festins1 > festins0 + 5,
    'tête d\'Alice dans le corps de Bob : Alice explose en festin, Bob survit (+1 kill)', { aViv: a.vivant, bViv: b.vivant, kills: b.kills, festins: festins1 - festins0 });
  // Réapparition après 3 s avec invincibilité.
  for (let i = 0; i < 200; i++) pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.vivant && a.inv > 0 && a.taille >= REGLAGES.depart && a.taille < 50, 'Alice réapparaît après 3 s avec une courte invincibilité', { viv: a.vivant, inv: a.inv, taille: a.taille });
}

// 7. Tête-à-tête : la grosse saucisse élimine la petite ; taille égale = les deux meurent !
{
  const w = creerMonde([{ pid: 'A', nom: 'Grosse', couleur: 'rouge' }, { pid: 'B', nom: 'Petite', couleur: 'vert' }], 0);
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 180; b.taille = 50;
  a.ang = 0; b.ang = Math.PI;
  a.pts = [[50, 50], [49.4, 50], [48.8, 50], [48.2, 50]];
  b.pts = [[51.2, 50], [51.8, 50], [52.4, 50], [53.0, 50]];
  pas(w, REGLAGES.pas, (e) => ({ x: e.k === 0 ? 1 : -1, y: 0, boost: false }), true);
  check(a.vivant && !b.vivant && a.kills === 1, 'tête-à-tête grosse vs petite : la grosse survit, la petite meurt', { aViv: a.vivant, bViv: b.vivant });

  // Même taille -> les deux meurent.
  const w2 = creerMonde([{ pid: 'A', nom: 'A', couleur: 'rouge' }, { pid: 'B', nom: 'B', couleur: 'vert' }], 0);
  const [c, d] = w2.e;
  c.inv = 0; d.inv = 0; c.taille = 100; d.taille = 102;
  c.ang = 0; d.ang = Math.PI;
  c.pts = [[50, 50], [49.4, 50], [48.8, 50], [48.2, 50]];
  d.pts = [[51.1, 50], [51.7, 50], [52.3, 50], [52.9, 50]];
  pas(w2, REGLAGES.pas, (e) => ({ x: e.k === 0 ? 1 : -1, y: 0, boost: false }), true);
  check(!c.vivant && !d.vivant, 'tête-à-tête à taille égale (±5 %) : les deux saucisses explosent', { cViv: c.vivant, dViv: d.vivant });
}

// 8. Réseau (flux + deltas de nourriture) et reprise (JSON pur).
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 5);
  const dist = mondeDistant();
  dist.recevoirNourriture({ W: w.W, H: w.H, b: w.fjv, full: nourritureEntiere(w) });
  dist.recevoirFlux(paquetMonde(w), 1.0);
  const v0 = w.fjv;
  for (let i = 0; i < 40; i++) pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  const ch = changementsNourriture(w, v0);
  check(Array.isArray(ch) && dist.recevoirNourriture({ a: v0, b: w.fjv, d: ch }) === 'ok', 'deltas de nourriture appliqués sans perte');
  check(dist.recevoirNourriture({ a: -5, b: 1, d: [] }) === 'sync', 'trou dans les deltas : redemande toute la nourriture');
  dist.recevoirFlux(paquetMonde(w), 1.1);
  const copie = dist.monde(1.12);
  check(copie && copie.e.length === 6 && copie.f.length === w.f.length, 'monde distant synchronisé avec l\'hôte', { e: copie && copie.e.length, f: copie && copie.f.length, wf: w.f.length });

  // Reprise JSON.
  const clone = JSON.parse(JSON.stringify(w));
  pas(w, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  pas(clone, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  check(Math.abs(w.e[0].pts[0][0] - clone.e[0].pts[0][0]) < 1e-9 && w.seed === clone.seed, 'reprise JSON : la simulation repart à l\'identique');
}

done();
