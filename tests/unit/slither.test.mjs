// Slither.io : tests unitaires de la logique (js/slither-core.js), sans navigateur.
// Vérifie : nappe géante fixe 240×135, 15 bots et mode sans limite par défaut, traversée des bords sans mort,
// croissance, boost (vitesse + perte de taille + miettes), propre corps sans danger, collision corps adverse → festin,
// tête-à-tête (la grosse élimine la petite ; taille égale = les deux), réapparition + invincibilité, flux + deltas réseau.
import { createRequire } from 'node:module';
import {
  REGLAGES, BOTS_DEFAUT, tailleTxt, rayonDe, longueurDe, champVue,
  wrapX, diffX, diffY, creerMonde, pas,
  paquetMonde, nourritureEntiere, changementsNourriture, mondeDistant, rejouerMaintenant, menace, DANGER,
  NIVEAUX, NIVEAU_DEFAUT, NIVEAUX_BOT, GEANT, braquageGeant, TITRES, titresFin,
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
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 0, { hasard: () => 0.5 });
  const a = w.e[0];
  a.inv = 0; a.ang = 0; a.pts = [[w.W - 0.3, 50], [w.W - 0.85, 50], [w.W - 1.4, 50], [w.W - 1.95, 50]];
  for (let i = 0; i < 15; i++) pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.vivant && a.pts[0][0] > 0 && a.pts[0][0] < 10 && Math.abs(diffX(a.pts[1][0], a.pts[0][0], w.W)) < 1,
    'traversée du bord droit : la saucisse ressort à gauche vivante et continue', a.pts[0]);

  // Fluidité de la queue : à chaque image, la queue avance en continu (jamais figée ni de saut brusque).
  const pasQueue = [];
  for (let i = 0; i < 12; i++) {
    w.f.length = 0; w.proies.length = 0;   // rien à manger sur le chemin (la nappe se remplit au hasard : le test échouait une fois sur trois)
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
  a.ang = Math.PI / 2; b.ang = 0;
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
  const w2 = creerMonde([{ pid: 'A', nom: 'A', couleur: 'rouge' }, { pid: 'B', nom: 'B', couleur: 'vert' }], 0, { hasard: () => 0.5 });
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
  check(copie && copie.e.length === 6 && copie.f.length === w.f.length && copie.proies.length === w.proies.length,
    'monde distant synchronisé avec l\'hôte (saucisses, nourriture et proies fuyardes)', { e: copie && copie.e.length, f: copie && copie.f.length, wf: w.f.length, p: copie && copie.proies.length });

  // Reprise JSON.
  const clone = JSON.parse(JSON.stringify(w));
  pas(w, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  pas(clone, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  check(Math.abs(w.e[0].pts[0][0] - clone.e[0].pts[0][0]) < 1e-9 && w.seed === clone.seed, 'reprise JSON : la simulation repart à l\'identique');
}

// 9. Rayon de braquage : les grosses saucisses tournent nettement plus large (même vitesse linéaire).
{
  const w = creerMonde([{ pid: 'A', nom: 'Petite', couleur: 'rouge' }, { pid: 'B', nom: 'Geante', couleur: 'bleu' }], 0);
  const [a, b] = w.e;
  a.taille = 30; b.taille = 500;
  a.ang = 0; b.ang = 0;
  a.pts = [[40, 40], [39.4, 40], [38.8, 40]];
  b.pts = [[80, 40], [79.4, 40], [78.8, 40]];
  for (let i = 0; i < 10; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 1, boost: false }), true);
  check(a.ang > b.ang * 1.6, 'une grosse saucisse braque plus large qu\'une petite', { angPetite: a.ang, angGeante: b.ang });
}

// 10. Tête-à-tête avec boost : la saucisse qui booste bat la plus grosse qui ne booste pas.
{
  const w = creerMonde([{ pid: 'A', nom: 'PetiteBoost', couleur: 'rouge' }, { pid: 'B', nom: 'GrosseCalme', couleur: 'vert' }], 0);
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 55; b.taille = 180;
  a.ang = 0; b.ang = Math.PI;
  a.pts = [[50, 50], [49.4, 50], [48.8, 50], [48.2, 50]];
  b.pts = [[51.2, 50], [51.8, 50], [52.4, 50], [53.0, 50]];
  pas(w, REGLAGES.pas, (e) => ({ x: e.k === 0 ? 1 : -1, y: 0, boost: e.k === 0 }), true);
  const evMort = w.ev.find((ev) => ev.k === 'mort');
  check(a.vivant && !b.vivant && a.kills === 1 && evMort && evMort.comment === 'boost',
    'tête-à-tête : la plus petite en boost bat la grosse sans boost', { aViv: a.vivant, bViv: b.vivant, comment: evMort && evMort.comment });
}

// 11. Boost des petites plus rapide, coût et taille des miettes proportionnels à la grosseur.
{
  const w = creerMonde([{ pid: 'A', nom: 'Petite', couleur: 'rouge' }, { pid: 'B', nom: 'Geante', couleur: 'bleu' }], 0);
  w.f.length = 0; // isole la dépense de boost sans ramassage parasite
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 70; b.taille = 500;
  a.ang = 0; b.ang = 0;
  a.pts = [[30, 30], [29.4, 30], [28.8, 30]];
  b.pts = [[90, 90], [89.4, 90], [88.8, 90]];
  const tA0 = a.taille, tB0 = b.taille, xA0 = a.pts[0][0], xB0 = b.pts[0][0];
  for (let i = 0; i < 60; i++) {
    w.f.length = w.f.filter((f) => f.k === 8).length ? w.f.length : 0; // pas de remplissage parasite
    pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: true }), true);
  }
  const distA = diffX(xA0, a.pts[0][0], w.W), distB = diffX(xB0, b.pts[0][0], w.W);
  const perteA = tA0 - a.taille, perteB = tB0 - b.taille;
  const rMiettes = w.f.filter((f) => f.k === 8).map((f) => f.r);
  check(distA > distB + 2.5 && distB > REGLAGES.vitesse + 1,
    'les petites saucisses boostent nettement plus vite que les géantes', { distA, distB });
  check(perteB > perteA * 1.8 && Math.max(...rMiettes) > Math.min(...rMiettes) + 0.05,
    'le boost coûte plus cher aux géantes et sème des miettes plus grosses', { perteA, perteB, minR: Math.min(...rMiettes), maxR: Math.max(...rMiettes) });
}

// 12. Gourmandises dorées fuyardes (w.proies) : fuient à l'approche et rapportent gros.
{
  const w = creerMonde([{ pid: 'A', nom: 'Chasseur', couleur: 'or' }], 0);
  check(w.proies.length === REGLAGES.proies, 'les gourmandises dorées fuyardes sont présentes dès le départ', w.proies.length);
  const a = w.e[0];
  a.inv = 0; a.ang = 0;
  a.pts = [[50, 50], [49.4, 50], [48.8, 50]];
  w.proies[0].x = 54; w.proies[0].y = 50; w.proies[0].ang = 0;
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(w.proies[0].fuit === true && w.proies[0].x > 54.1, 'la proie fuit quand une saucisse s\'approche', w.proies[0]);

  // Capture directe en arrivant dessus.
  const t0 = a.taille;
  w.proies[0].x = a.pts[0][0] + 0.2; w.proies[0].y = a.pts[0][1];
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: true }), true);
  check(a.taille >= t0 + 10, 'attraper une gourmandise fuyarde donne une belle croissance', { avant: t0, apres: a.taille });
}

// 13. Expiration des miettes de boost et festins de mort.
{
  const w = creerMonde([{ pid: 'A', nom: 'A', couleur: 'rouge' }, { pid: 'B', nom: 'B', couleur: 'vert' }], 0);
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 120; b.taille = 120;
  b.pts = [[60, 50], [59.4, 50], [58.8, 50], [58.2, 50]];
  a.ang = Math.PI / 2;
  a.pts = [[58.8, 49.4], [58.8, 48.8], [58.8, 48.2]];
  pas(w, REGLAGES.pas, () => ({ x: 0, y: 1, boost: true }), true);
  const festinsAvant = w.f.filter((f) => f.k === 7).length;
  check(festinsAvant > 0, 'festin apparu après élimination', festinsAvant);
  w.t += REGLAGES.vieFestin + 1;
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  const festinsApres = w.f.filter((f) => f.k === 7).length;
  check(festinsApres === 0, 'les festins expirent après vieFestin secondes', { festinsAvant, festinsApres });
}

// 14. Bots de tailles initiales variées (et plafonnés sous un objectif de partie).
{
  const wLib = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 15, { but: 0 });
  const taillesLib = wLib.e.filter((e) => e.bot).map((e) => e.taille);
  check(Math.max(...taillesLib) > 80 && Math.min(...taillesLib) === REGLAGES.depart,
    'en mode sans limite, les bots démarrent avec des tailles variées', { min: Math.min(...taillesLib), max: Math.max(...taillesLib) });

  const wObj = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 15, { but: 150 });
  const maxObj = Math.max(...wObj.e.filter((e) => e.bot).map((e) => e.taille));
  check(maxObj < 150, 'avec un objectif de 1,5 m, aucun bot ne démarre déjà vainqueur', maxObj);
}

// 12. Écran de mort : bilan de la vie qui finit + « rejouer tout de suite ».
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 0, { hasard: () => 0.5 });
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0;
  check(a.bilan === null && a.vieMax === REGLAGES.depart, 'au départ : pas de bilan, taille max de la vie = taille de départ');
  a.taille = 80; // elle a grandi pendant sa vie
  for (let i = 0; i < 60; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true); // 1 s
  const p = b.pts[Math.floor(b.pts.length / 2)];
  a.pts[0][0] = p[0]; a.pts[0][1] = p[1];
  for (let i = 0; i < 5 && a.vivant; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true);
  check(!a.vivant && a.bilan && a.bilan.par === 1 && a.bilan.max >= 80 && a.bilan.duree >= 1 && a.bilan.kills === 0,
    'mort : le bilan dit qui, la taille max et la durée de la vie', a.bilan);
  check(rejouerMaintenant(w, a) === false, 'rejouer tout de suite : refusé juste après la mort (le pouce tient encore le joystick)');
  for (let i = 0; i < 50; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true); // ≈ 0,83 s
  check(rejouerMaintenant(w, a) === true && (pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true), a.vivant) && a.bilan === null && a.vieMax === REGLAGES.depart,
    'rejouer tout de suite : accepté ensuite, il revient sans attendre les 3 s, nouvelle vie remise à zéro');
  check(a.vivant && rejouerMaintenant(w, a) === false, 'rejouer tout de suite : refusé pour une saucisse vivante');
}

// 13. Alerte de danger (`menace`).
{
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 0, { hasard: () => 0.5 });
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0;
  const pose = (e, x, y, ang) => { e.ang = ang; e.pts = [[x, y], [x - Math.cos(ang) * 0.32, y - Math.sin(ang) * 0.32], [x - Math.cos(ang) * 0.64, y - Math.sin(ang) * 0.64]]; };
  pose(a, 100, 60, 0); pose(b, 200, 20, 0);
  check(menace(w, 0) === null, 'danger : personne près de moi, aucune menace');
  b.taille = 80; pose(b, 112, 60, Math.PI);   // grosse saucisse, tête vers moi, à 12 unités
  const m1 = menace(w, 0);
  check(m1 && m1.type === 'tete' && m1.niveau === 1 && Math.abs(m1.d - 12) < 0.01, 'danger : grosse tête qui fonce sur moi (niveau 1)', m1);
  pose(b, 106, 60, Math.PI);
  check(menace(w, 0).niveau === 2, 'danger : plus près = niveau 2');
  pose(b, 112, 60, 0);   // elle s'éloigne
  check(menace(w, 0) === null, 'danger : une grosse saucisse qui s\'éloigne n\'est pas une menace');
  b.taille = 20; pose(b, 112, 60, Math.PI);
  check(menace(w, 0) === null, 'danger : une plus petite qui fonce sur moi n\'est pas une menace');
  b.boost = true; b.taille = a.taille; pose(b, 108, 60, Math.PI);
  check(menace(w, 0) && menace(w, 0).type === 'tete', 'danger : même taille mais elle booste, pas moi : elle gagnerait le tête-à-tête');
  b.boost = false; b.taille = 20; pose(b, 150, 60, 0); b.pts = [[150, 60], [103, 60.1], [150, 61]];   // un point de son corps juste devant moi
  const m2 = menace(w, 0);
  check(m2 && m2.type === 'corps' && m2.niveau === 2, 'danger : un corps juste devant ma tête (écrasement imminent)', m2);
  b.pts = [[150, 60], [97, 60.1], [150, 61]];   // derrière moi : sans danger
  check(menace(w, 0) === null, 'danger : un corps derrière moi n\'est pas une menace');
  b.pts = [[150, 60], [103, 60.1], [150, 61]]; a.inv = 1;
  check(menace(w, 0) === null, 'danger : invincible (vient d\'apparaître) : rien à craindre du corps des autres');
  a.inv = 0; b.pts = [[150, 60], [103, 60.1], [150, 61]]; b.vivant = false;
  check(menace(w, 0) === null && DANGER.proche < DANGER.portee, 'danger : une saucisse éliminée n\'est pas une menace');
}

// 13. Niveau des bots (plan jeux .io, lot 2.1).
{
  check(NIVEAUX.join() === 'normal,difficile,expert' && NIVEAU_DEFAUT === 'difficile', 'niveaux des bots : normal, difficile, expert ; difficile par défaut');
  check(creerMonde([], 2).niveau === 'difficile' && creerMonde([], 2, { niveau: 'expert' }).niveau === 'expert' && creerMonde([], 2, { niveau: 'nul' }).niveau === 'difficile',
    'niveau du monde : difficile par défaut, expert accepté, valeur inconnue = difficile');
  const wn = creerMonde([], 3, { niveau: 'expert' });
  check(wn.e.every((e) => e.ia.niv === 'expert') && JSON.parse(JSON.stringify(wn)).niveau === 'expert', 'chaque bot garde son niveau (monde sauvegardable)');
  // Duel : dans la même nappe, un bot sur deux à un niveau, les autres à l'autre (niveaux échangés d'une partie à l'autre).
  const duel = (A, B, graines, secondes) => {
    const T = { [A]: { t: 0, n: 0, morts: 0 }, [B]: { t: 0, n: 0, morts: 0 } };
    for (const gr of graines) for (const swap of [0, 1]) {
      const w = creerMonde([], 16, { hasard: () => gr, niveau: 'normal' });
      w.e.forEach((e, i) => { e.ia.niv = (i + swap) % 2 === 0 ? A : B; });
      for (let i = 0; i < 60 * secondes; i++) {
        pas(w, REGLAGES.pas, () => null, true);
        if (i % 60 === 59) for (const e of w.e) if (e.vivant) { const t = T[e.ia.niv]; t.t += e.taille; t.n++; }
      }
      for (const e of w.e) T[e.ia.niv].morts += e.morts;
    }
    return { [A]: T[A].t / T[A].n, [B]: T[B].t / T[B].n, mortsA: T[A].morts, mortsB: T[B].morts };
  };
  const GR = [0.08, 0.21, 0.34, 0.47, 0.6, 0.73];
  const dN = duel('normal', 'difficile', GR, 150), dE = duel('normal', 'expert', GR, 150);
  // Coût d'une seconde simulée au niveau le plus gourmand (expert, 16 saucisses) : la meilleure de 3 mesures,
  // car une machine chargée fausse une mesure isolée (27 ms une fois sur une machine occupée, 11 ms d'habitude).
  const coutExpert = () => {
    const w = creerMonde([], 16, { hasard: () => 0.3, niveau: 'expert' });
    const t0 = performance.now();
    for (let i = 0; i < 60 * 20; i++) pas(w, REGLAGES.pas, () => null, true);
    return (performance.now() - t0) / 20;
  };
  const msParSeconde = Math.min(coutExpert(), coutExpert(), coutExpert());
  const rD = dN.difficile / dN.normal, rE = dE.expert / dE.normal;
  check(rD >= 1.07 && rD < 4 && dN.mortsB <= dN.mortsA * 0.8, 'bots difficiles : plus gros (≥ 7 %) et bien moins souvent mangés (≤ 80 % des morts) que les « normal »',
    { normal: dN.normal, difficile: dN.difficile, mortsNormal: dN.mortsA, mortsDifficile: dN.mortsB });
  check(rE >= 1.15 && rE < 4 && dE.mortsB <= dE.mortsA * 0.65, 'bots experts : plus gros (≥ 15 %) et deux fois moins souvent mangés (≤ 65 % des morts), sans être imbattables',
    { normal: dE.normal, expert: dE.expert, mortsNormal: dE.mortsA, mortsExpert: dE.mortsB });
  check(rE > rD, 'expert meilleur que difficile (même mesure)', { difficile: rD, expert: rE });
  check(msParSeconde < 25, 'les bots ne coûtent presque rien au téléphone de l\'hôte (< 25 ms par seconde simulée avec 16 saucisses)', msParSeconde);
  check(NIVEAUX_BOT.expert.revoirMin < NIVEAUX_BOT.difficile.revoirMin && NIVEAUX_BOT.difficile.revoirMin < NIVEAUX_BOT.normal.revoirMin, 'plus le niveau est haut, plus le bot réagit vite');
  // Une ancienne sauvegarde (sans niveau) se joue comme « normal » : exactement la même partie.
  const a1 = creerMonde([], 8, { niveau: 'normal', hasard: () => 0.42 });
  const a2 = JSON.parse(JSON.stringify(a1));
  delete a2.niveau; for (const e of a2.e) if (e.ia) delete e.ia.niv;
  for (let i = 0; i < 60 * 30; i++) { pas(a1, REGLAGES.pas, () => null); pas(a2, REGLAGES.pas, () => null); }
  check(JSON.stringify(a1.e.map((e) => [e.taille, e.kills, e.pts[0]])) === JSON.stringify(a2.e.map((e) => [e.taille, e.kills, e.pts[0]])),
    'ancienne sauvegarde sans niveau : les bots jouent comme « normal » (même partie)');
}

// 14. Tirage souple du corps (`cst`) : en serpentant, le corps coupe les virages et la tête fait plus de distance que la queue.
{
  const w = creerMonde([{ pid: 'A', nom: 'Serpent', couleur: 'rouge' }], 0, { hasard: () => 0.5 });
  w.f.length = 0; w.proies.length = 0;
  const a = w.e[0];
  a.inv = 0; a.taille = 200;
  a.ang = 0;
  const len = longueurDe(a.taille);
  const n = Math.max(4, Math.round(len / REGLAGES.pasSeg) + 1);
  a.pts = Array.from({ length: n }, (_, i) => [wrapX(60 - i * REGLAGES.pasSeg, w.W), 65]);
  let distTete = 0, distQueue = 0;
  for (let i = 0; i < 240; i++) {
    w.f.length = 0;
    const t0 = [...a.pts[0]], q0 = [...a.pts[a.pts.length - 1]];
    const dir = Math.sin(i * REGLAGES.pas * 5) * 0.9;
    pas(w, REGLAGES.pas, () => ({ x: Math.cos(dir), y: Math.sin(dir), boost: false }), true);
    distTete += Math.hypot(diffX(t0[0], a.pts[0][0], w.W), diffY(t0[1], a.pts[0][1], w.H));
    distQueue += Math.hypot(diffX(q0[0], a.pts[a.pts.length - 1][0], w.W), diffY(q0[1], a.pts[a.pts.length - 1][1], w.H));
  }
  check(distTete > distQueue + 1.5, 'en serpentant, le corps coupe les virages : la tête fait plus de distance que la queue',
    { distTete: +distTete.toFixed(2), distQueue: +distQueue.toFixed(2) });
}

// 15. Géants (anti-domination, lot 2.2) : au-delà de GEANT.debut cm, une saucisse braque de plus en plus large ; sa vitesse en
// avant ne change pas et, sous le seuil, rien ne change du tout.
{
  const f = braquageGeant;
  check(f(30) === 1 && f(200) === 1 && f(GEANT.debut) === 1 && f(0) === 1 && f(NaN) === 1, 'braquage des géants : exactement 1 jusqu\'à 5 m (rien ne change)', [f(30), f(500)]);
  const fMax = 1 / (1 + GEANT.largeur);
  check(f(600) < 1 && f(600) > f(800) && f(800) > f(1000) && Math.abs(f(GEANT.plein) - fMax) < 1e-12 && f(5000) === f(GEANT.plein),
    'braquage des géants : de plus en plus large de 5 m à 10 m, puis constant (÷ 1,4 à 10 m)', [f(600), f(800), f(1000), f(5000)]);
  // Mesure dans le moteur : même monde, une seule saucisse, joystick à 2,5 rad ; on lit l'angle tourné et la distance avancée.
  const mesure = (taille, tour = 24) => {
    const w = creerMonde([{ pid: 'A', nom: 'Solo', couleur: 'rouge' }], 0, { hasard: () => 0.5 });
    const a = w.e[0];
    a.inv = 99; a.taille = taille; a.ang = 0;
    const n = Math.max(4, Math.round(longueurDe(taille) / REGLAGES.pasSeg) + 1);
    a.pts = Array.from({ length: n }, (_, i) => [wrapX(60 - i * REGLAGES.pasSeg, w.W), 65]);
    let dist = 0;
    for (let i = 0; i < tour; i++) {
      w.f.length = 0; w.proies.length = 0;
      const t0 = [...a.pts[0]];
      pas(w, REGLAGES.pas, () => ({ x: Math.cos(2.5), y: Math.sin(2.5), boost: false }), true);
      dist += Math.hypot(diffX(t0[0], a.pts[0][0], w.W), diffY(t0[1], a.pts[0][1], w.H));
    }
    return { ang: a.ang, dist, n: tour };
  };
  const m400 = mesure(400), m450 = mesure(450), m600 = mesure(600), m1000 = mesure(1000), m2000 = mesure(2000);
  const attendu = (cm, n) => (5.4 / (1 + (rayonDe(cm) - 0.62) * 1.45)) * REGLAGES.pas * n;
  check(Math.abs(m400.ang - attendu(400, 24)) < 1e-9 && Math.abs(m450.ang - attendu(450, 24)) < 1e-9,
    'sous 5 m : la saucisse tourne exactement comme avant (formule d\'origine)', [m400.ang, attendu(400, 24)]);
  check(Math.abs(m1000.ang / m600.ang - braquageGeant(1000) / braquageGeant(600)) < 1e-9 && m1000.ang < m600.ang * 0.8,
    'une saucisse de 10 m tourne environ 1,3 fois moins vite que celle de 6 m (même rayon de tube)', [m600.ang, m1000.ang]);
  check(Math.abs(m2000.ang - m1000.ang) < 1e-12, 'au-delà de 10 m, le braquage ne change plus', [m1000.ang, m2000.ang]);
  const v = REGLAGES.vitesse * REGLAGES.pas * 24;
  check([m400, m600, m1000, m2000].every((m) => Math.abs(m.dist - v) < 1e-6), 'la vitesse en avant ne change pas, quelle que soit la taille (règle « même vitesse linéaire »)', [m400.dist, m1000.dist, v]);
}
// Sans géant (personne au-dessus de 5 m), le monde est identique avec ou sans la règle : rien ne bouge sous le seuil.
{
  const joue = (largeur, geant) => {
    const sauve = GEANT.largeur; GEANT.largeur = largeur;
    try {
      const w = creerMonde([], 15, { hasard: () => 0.42, niveau: 'difficile' });
      if (geant) { const e = w.e[7]; e.taille = geant; e.record = geant; e.vieMax = geant; }
      let max = 0;
      for (let i = 0; i < 60 * 90; i++) { pas(w, REGLAGES.pas, () => null, true); if (i % 60 === 0) for (const e of w.e) if (e.vivant) max = Math.max(max, e.taille); }
      return { max, etat: JSON.stringify(w.e.map((e) => [e.vivant, e.morts, e.kills, Math.round(e.taille * 1000), e.pts.length ? e.pts[0] : null])) };
    } finally { GEANT.largeur = sauve; }
  };
  const sans = joue(0, 0), avec = joue(GEANT.largeur, 0);
  check(sans.max < GEANT.debut && sans.etat === avec.etat, '90 s de robots où personne n\'est énorme : exactement la même partie avec ou sans la règle des géants', { max: sans.max });
  const gSans = joue(0, 800), gAvec = joue(GEANT.largeur, 800);
  check(gSans.etat !== gAvec.etat, 'avec un robot de 8 m dans la partie, la règle des géants agit (la partie diffère)');
}

// 15. Résumé de fin avec titres (lot 2.4) : compteurs de la partie et attribution.
{
  // Compteurs : nourriture mangée (condiment et proie), temps de boost, plus longue vie.
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 0, { hasard: () => 0.5 });
  const [a, b] = w.e;
  a.inv = 0; b.inv = 0; a.taille = 120; a.ang = 0;
  check((a.mange || 0) === 0 && (a.tBoost || 0) === 0 && (a.vieLongue || 0) === 0, 'au départ : aucun compteur de titres (ou 0)');
  w.f.push({ id: ++w.fid, x: wrapX(a.pts[0][0] + 0.6, w.W), y: a.pts[0][1], k: 7, v: 50, r: 0.8, c: 'jaune' });
  pas(w, REGLAGES.pas, () => ({ x: 1, y: 0, boost: false }), true);
  check(a.mange === 50, 'manger un condiment de 50 : « mangé » = 50 cm', a.mange);
  w.f.length = 0;
  for (let i = 0; i < 120; i++) pas(w, REGLAGES.pas, (e) => ({ x: 1, y: 0, boost: e.k === 0 }), true); // 2 s de boost pour Alice
  check(Math.abs(a.tBoost - 2) < 0.05 && !(b.tBoost > 0), 'boost : le temps passé à booster est compté (Alice seule)', [a.tBoost, b.tBoost]);
  const t0 = w.t;
  w.f.length = 0;
  const p = b.pts[Math.floor(b.pts.length / 2)];
  a.pts[0][0] = p[0]; a.pts[0][1] = p[1];
  for (let i = 0; i < 5 && a.vivant; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true);
  check(!a.vivant && a.vieLongue > 1.9 && Math.abs(a.vieLongue - (w.t - 0)) < 0.2 && t0 > 2, 'mort : la durée de la vie qui s\'arrête est gardée', [a.vieLongue, w.t]);
  const long1 = a.vieLongue;
  for (let i = 0; i < 400; i++) pas(w, REGLAGES.pas, () => ({ x: 0, y: 0, boost: false }), true); // retour : une vie plus courte ne l\'écrase pas
  check(a.vivant && a.vieLongue === long1, 'une vie plus courte ensuite n\'écrase pas la plus longue');
}
{
  // Attribution sur un monde fabriqué (nombres connus) : robots compris, un titre par saucisse, seuils, égalités, absence de compteurs.
  const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 3, { hasard: () => 0.42 });
  w.t = 300;
  check(titresFin(w).length === 0, 'aucun compteur (nouvelle partie ou ancienne sauvegarde) : aucun titre', titresFin(w));
  const [a, b, c, d, e5] = w.e;
  c.bot = true;
  a.kills = 4; b.mange = TITRES.mange + 100; c.tBoost = TITRES.boost + 30; d.vieLongue = TITRES.vie + 90; d.vivant = false; e5.kills = 1; e5.mange = TITRES.mange - 1;
  for (const e of w.e) if (e !== d) e.vieT0 = 299; // tout le monde vient d\'arriver, sauf d (mort)
  const t = titresFin(w);
  check(t.map((x) => x.id).join() === 'chasseur,gourmand,fonceur,survivant' && t.map((x) => x.ref).join() === '0,1,2,3', 'quatre titres, quatre saucisses différentes (le robot compris)', t);
  check(t[0].texte === '4 éliminations' && /de nourriture/.test(t[1].texte) && /à booster/.test(t[2].texte) && /sans se faire manger/.test(t[3].texte), 'textes avec le chiffre', t.map((x) => x.texte));
  check(!JSON.stringify(t).includes('undefined') && JSON.stringify(JSON.parse(JSON.stringify(t))) === JSON.stringify(t), 'titres = données seulement (sauvegarde, réseau)');
  e5.kills = 4; // a et e5 à égalité d'éliminations, a a le plus gros record : le départage donne le titre à a
  a.record = 200; e5.record = 100;
  check(titresFin(w)[0].ref === 0, 'égalité d\'éliminations : la saucisse au plus gros record a le titre');
  e5.record = 200;
  check(titresFin(w).every((x) => x.id !== 'chasseur'), 'égalité parfaite : personne n\'est « le chasseur »');
  // « Le survivant » : la vie en cours compte pour qui est vivant ; tout le monde vivant depuis le départ = égalité = personne.
  for (const x of w.e) { x.vieT0 = 0; x.vieLongue = 0; x.vivant = true; }
  check(titresFin(w).every((x) => x.id !== 'survivant'), 'tout le monde a survécu toute la partie : personne n\'est « le survivant »');
  w.e.forEach((x, i) => { x.vieT0 = i === 0 ? 0 : 100 + i * 10; }); // Alice vit depuis le début, les autres sont arrivées après
  const sv = titresFin(w).find((x) => x.id === 'survivant');
  check(sv && sv.ref === 0 && sv.val === 300, 'une saucisse vivante qui a vécu plus longtemps que les autres est « le survivant » (sa vie en cours compte)', sv);
  check(titresFin(creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'rouge' }], 0)).length === 0, 'seule dans la partie (sans robot) : aucun titre');
}

done();
