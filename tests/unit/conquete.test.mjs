// La conquête (js/conquete-core.js) : la logique, sans navigateur.
// Carte selon le nombre, zones de départ, joystick (zone morte, vitesse), traînée hors de sa zone, boucle fermée = terrain
// pris, sa propre traînée sans danger, traînée coupée par un autre = il perd (territoire effacé), retour 3 s plus tard,
// joueur parti qui ne revient pas, corps qui se poussent, robots qui prennent du terrain, partie reprise d'une sauvegarde
// (JSON) qui continue à l'identique, copie de la carte chez un téléphone (cases changées, toute la carte, trou = « sync »).
import { champVue, casesDe, creerMonde, pas, part, classement, tailleCarte, caseEn, centreX, centreY, changements, carteEntiere, positions,
  carteDistante, couleursTerritoires, largeurMonde, hauteurMonde, REGLAGES, PALETTE, ZONE, rejouerMaintenant, menace, DANGER,
  NIVEAUX, NIVEAU_DEFAUT, NIVEAUX_BOT, LUEUR, chef, TITRES, titresFin, voisines } from '../../js/conquete-core.js';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const P = REGLAGES.pas;
  let g = 4242;
  const hasard = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  const cmds = {};
  const cmd = (e) => cmds[e.pid] || { x: 0, y: 0 };
  const avance = (w, s, go = true) => { for (let n = Math.round(s / P); n > 0; n--) pas(w, P, cmd, go); };
  const compte = (w, k) => w.own.reduce((a, v) => a + (v === k + 1), 0);
  const comptesJustes = (w) => w.e.every((e) => e.cnt === compte(w, e.k));
  const deux = () => creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }, { pid: 'B', nom: 'Bob', couleur: 'vert' }], 0, { hasard });

  // ---- Carte et départ ----
  const t2 = tailleCarte(2), t8 = tailleCarte(8), t20 = tailleCarte(20);
  check(t2.W * t2.H < t8.W * t8.H && t8.W * t8.H < t20.W * t20.H && t20.W * t20.H < 36 ** 3 && Math.abs(t8.W / t8.H - 1.54) < 0.1,
    'la carte grandit avec le nombre de personnages, au format de la télé', [t2, t8, t20]);
  let w = deux();
  const [A, B] = w.e;
  check(A.cnt === 19 && B.cnt === 19 && comptesJustes(w) && A.vivant && B.vivant, 'départ : une zone de 19 cases chacun', [A.cnt, B.cnt]);
  check(A.couleur === 'vert' && B.couleur !== 'vert' && PALETTE.includes(B.couleur), 'deux personnages de la même couleur : le 2e prend une autre couleur de territoire', [A.couleur, B.couleur]);
  check(new Set(couleursTerritoires(Array(20).fill('blanc'))).size === 20, '20 personnages blancs : 20 couleurs de territoire différentes, aucune blanche',
    couleursTerritoires(Array(4).fill('blanc')));
  check(Math.hypot(A.x - B.x, A.y - B.y) > 8, 'les zones de départ sont loin l\'une de l\'autre', Math.hypot(A.x - B.x, A.y - B.y));
  check(caseEn(w.W, w.H, centreX(3, 5), centreY(5)) === 5 * w.W + 3 && caseEn(w.W, w.H, -2, -2) === -1, 'case sous un point (et hors de la carte)');

  // ---- Joystick ----
  const x0 = A.x;
  cmds.A = { x: 1, y: 0 };
  avance(w, 0.5, false);
  check(A.x === x0, 'avant « Partez ! », personne ne bouge');
  cmds.A = { x: 0.1, y: 0 };
  avance(w, 0.5);
  check(A.x === x0 && A.mv === 0, 'joystick à peine touché (zone morte) : il ne bouge pas');
  const dir = A.x < largeurMonde(w.W) / 2 ? 1 : -1, dirY = A.y < hauteurMonde(w.H) / 2 ? 1 : -1;
  cmds.A = { x: dir * 0.3, y: 0 };
  avance(w, 0.1);
  const lent = Math.abs(A.x - x0);
  cmds.A = { x: dir, y: 0 };
  const x1 = A.x;
  avance(w, 0.1);
  const vite = Math.abs(A.x - x1);
  check(lent > 0 && lent < vite * 0.7 && Math.abs(vite - REGLAGES.vitesse * 0.1) < 0.02, 'joystick à moitié : plus lent ; à fond : la vitesse réglée (≈ 4 cases / s)', [lent, vite]);

  // ---- Traînée et boucle ----
  const avant = A.cnt;
  avance(w, 0.6);
  check(A.trail.length >= 1 && A.trail.every((i) => w.tr[i] === 1 && w.own[i] !== 1) && A.cnt === avant, 'hors de sa zone : il laisse une traînée (cases teintées), son terrain ne change pas', A.trail.length);
  cmds.A = { x: 0, y: dirY };
  avance(w, 0.5);
  // Retour sur ses pas en travers de sa propre traînée : sans danger.
  cmds.A = { x: dir, y: -dirY };
  avance(w, 0.3);
  cmds.A = { x: -dir, y: -dirY * 0.2 };
  avance(w, 0.25);
  check(A.vivant && A.morts === 0, 'il recroise sa propre traînée : sans danger');
  const evAvant = w.evn;
  cmds.A = { x: -dir, y: 0 };
  for (let n = 0; n < 200 && A.trail.length; n++) pas(w, P, cmd);
  const prise = w.ev.find((e) => e.n > evAvant && e.k === 'prise' && e.e === 0);
  check(!A.trail.length && A.cnt > avant + 3 && prise && prise.gain === A.cnt - avant && !w.tr.includes(1) && comptesJustes(w),
    'revenu chez lui : la boucle se ferme, traînée et cases entourées sont à lui', [avant, A.cnt, prise]);
  check(part(w, A) === A.cnt / (w.W * w.H) && classement(w)[0] === A, 'part de la carte et classement');
  check(A.gainMax === prise.gain && A.trailMax >= 3 && !A.coupes && !B.coupes, 'titres : la plus grosse prise d\'un coup et la plus longue traînée sont comptées, personne n\'a coupé de traînée', [A.gainMax, A.trailMax]);

  // ---- Coupé par un autre ----
  cmds.A = { x: dir, y: 0 };
  for (let n = 0; n < 200 && A.trail.length < 3; n++) pas(w, P, cmd);
  const cible = A.trail[0], rC = (cible / w.W) | 0;
  B.x = centreX(cible - rC * w.W, rC); B.y = centreY(rC);
  cmds.A = { x: 0, y: 0 };
  const evCoupe = w.evn;
  pas(w, P, cmd);
  const perdu = w.ev.find((e) => e.n > evCoupe && e.k === 'perdu');
  check(!A.vivant && perdu && perdu.e === 0 && perdu.par === 1 && perdu.comment === 'coupe' && A.cnt === 0 && !w.own.includes(1) && !w.tr.includes(1) && A.morts === 1,
    'Bob marche sur la traînée d\'Alice : elle perd, son terrain et sa traînée disparaissent', perdu);
  check(B.vivant && comptesJustes(w), 'Bob, lui, continue');
  check(B.coupes === 1 && !A.coupes, 'titres : Bob compte une traînée coupée (Alice, victime, rien)', [B.coupes, A.coupes]);
  avance(w, REGLAGES.retour - 0.2);
  check(!A.vivant, 'pas de retour avant 3 s');
  avance(w, 0.3);
  check(A.vivant && A.cnt > 10 && A.trail.length === 0 && w.ev.some((e) => e.k === 'retour' && e.e === 0 && e.n > perdu.n), 'elle revient 3 s plus tard sur une petite zone neuve', A.cnt);

  // ---- Joueur parti : il ne revient pas tant qu'il n'est pas là ----
  // Bob sort de sa zone (traînée), puis quitte la partie ; Alice marche sur sa traînée.
  cmds.B = { x: B.x < largeurMonde(w.W) / 2 ? 1 : -1, y: 0 };
  for (let n = 0; n < 300 && B.trail.length < 2; n++) pas(w, P, cmd);
  cmds.B = { x: 0, y: 0 };
  B.absent = true;
  const cB = B.trail[0], rcB = (cB / w.W) | 0;
  A.x = centreX(cB - rcB * w.W, rcB); A.y = centreY(rcB);
  pas(w, P, cmd);
  avance(w, REGLAGES.retour + 1);
  check(!B.vivant && B.morts === 1, 'joueur parti qui perd : il ne revient pas tant qu\'il n\'est pas là');
  B.absent = false;
  avance(w, 0.1);
  check(B.vivant, 'revenu dans la partie : il réapparaît');

  // ---- Corps contre corps ----
  w = deux();
  const [C, D] = w.e;
  D.x = C.x + 0.3; D.y = C.y;
  pas(w, P, () => ({ x: 0, y: 0 }));
  check(Math.hypot(D.x - C.x, D.y - C.y) >= REGLAGES.rayon * 2 - 1e-6 && C.vivant && D.vivant, 'deux personnages l\'un sur l\'autre : ils se poussent', Math.hypot(D.x - C.x, D.y - C.y));

  // ---- Robots : partie de 2 min, et copie de la carte chez un téléphone ----
  w = creerMonde([], 4, { hasard });
  const tel = carteDistante();
  check(tel.recevoir({ a: 0, b: 1, d: '' }) === 'sync', 'téléphone sans carte : il redemande toute la carte');
  check(tel.recevoir({ W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) }) === 'ok', 'toute la carte reçue');
  let vu = w.jv, ok = true, n = 0, max = 0, sauve = null;
  for (let i = 0; i < 120 * 60; i++) {
    pas(w, P, cmd);
    if (i === 60 * 60) sauve = JSON.stringify(w);
    if (i % 3 === 0 && w.jv !== vu) {
      const d = changements(w, vu);
      if (d == null) { ok = ok && tel.recevoir({ W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) }) === 'ok'; } else ok = ok && tel.recevoir({ a: vu, b: w.jv, d }) === 'ok';
      vu = w.jv; n++;
    }
    if (i % 600 === 0) max = Math.max(max, ...w.e.map((e) => part(w, e)));
  }
  if (w.jv !== vu) { const d = changements(w, vu); ok = ok && (d == null ? tel.recevoir({ W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) }) : tel.recevoir({ a: vu, b: w.jv, d })) === 'ok'; }
  max = Math.max(max, ...w.e.map((e) => part(w, e)));
  const morts = w.e.reduce((a, e) => a + e.morts, 0), prises = w.e.reduce((a, e) => a + e.prises, 0);
  check(prises > 8 && max > 0.08 && comptesJustes(w), '4 robots pendant 2 min : ils prennent du terrain (boucles fermées)', { prises, max: Math.round(max * 100), morts });
  const copie = tel.monde(0);
  check(ok && n > 100 && copie.own.join() === w.own.join() && copie.tr.join() === w.tr.join() && tel.version === w.jv,
    'téléphone : la carte recopiée par les cases changées est exactement celle de l\'hôte', { ok, n });
  check(tel.recevoir({ a: w.jv - 5, b: w.jv + 1, d: '' }) === 'sync', 'des changements manquent (trou) : le téléphone redemande la carte');
  check(changements(w, w.jb - 1) === null, 'changements trop anciens (journal raccourci) : toute la carte sera renvoyée');

  // ---- Longer les bords de la carte (les rangées décalées faisaient des « dents » qui bloquaient) ----
  for (const tt of [tailleCarte(2), tailleCarte(8)]) {
    let trous = 0;
    for (let x = ZONE.gauche(tt.W); x <= ZONE.droite(tt.W); x += 0.02) for (let y = ZONE.haut; y <= ZONE.bas(tt.H); y += 0.02) if (caseEn(tt.W, tt.H, x, y) < 0) trous++;
    check(trous === 0, `carte ${tt.W} × ${tt.H} : toute la zone où l'on marche est couverte de cases`, trous);
  }
  {
    const wb = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }], 0, { hasard });
    const e = wb.e[0], xg = ZONE.gauche(wb.W), xd = ZONE.droite(wb.W), yb = ZONE.bas(wb.H);
    const trajet = [];
    const longe = (dx, dy, s) => { cmds.A = { x: dx, y: dy }; for (let n = Math.round(s / P); n > 0; n--) { pas(wb, P, cmd); e.vivant = true; } return { x: e.x, y: e.y }; };
    e.x = xg + 2; e.y = 3;
    // Durées selon la taille de la carte (vitesse réduite par la poussée de côté, et une marge).
    const tH = (yb / REGLAGES.vitesse) * 1.6 + 1, tW = (xd / REGLAGES.vitesse) * 1.6 + 1;
    trajet.push(longe(-1, 0, 2));                 // contre le mur de gauche
    trajet.push(longe(-0.25, 1, tH));             // descend en poussant contre le mur
    trajet.push(longe(1, 0.25, tW));              // longe le bas vers la droite
    trajet.push(longe(1, -1, tH * 1.5));          // remonte en poussant contre le mur de droite
    trajet.push(longe(-1, -0.25, tW));            // longe le haut vers la gauche
    cmds.A = null;
    const [g0, g1, b1, d1, h1] = trajet;
    check(Math.abs(g0.x - xg) < 0.01 && Math.abs(g1.x - xg) < 0.01 && g1.y > yb - 0.05 && Math.abs(b1.y - yb) < 0.01 && b1.x > xd - 0.05
      && Math.abs(d1.x - xd) < 0.01 && d1.y < ZONE.haut + 0.05 && h1.x < xg + 0.05,
    'collé aux murs de gauche, du bas, de droite et du haut : il glisse le long, rien ne le bloque', trajet);
  }

  // ---- Champ de vision du téléphone ----
  const vs = [19, 50, 150, 400, 5000].map(champVue);
  check(vs[0] === 16 && vs[1] > vs[0] && vs[2] > vs[1] && vs[3] > vs[2] && vs[4] === 34 && champVue(0) === 16,
    'champ de vision : 16 au départ, plus large avec une zone plus grande, 34 au plus', vs);
  check(casesDe(w, 0) === w.e[0].cnt, 'cases comptées sur la carte = compte du personnage');

  // ---- Positions lissées ----
  const pos = positions(w);
  const tel2 = carteDistante();
  tel2.recevoir({ W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) });
  tel2.positions({ t: 10, v: w.jv, e: pos.map((v, i) => (i % 4 === 1 ? 1000 : v)) }, 10.05);
  tel2.positions({ t: 10.1, v: w.jv, e: pos.map((v, i) => (i % 4 === 1 ? 1100 : v)) }, 10.15);
  const m = tel2.monde(10.15 + 0.05);
  check(m.e.length === w.e.length && m.e[0].x > 10 && m.e[0].x < 11, 'positions reçues : le téléphone glisse entre deux paquets (sans à-coups)', m.e[0]);

  // ---- Écran de mort : bilan de la vie + « rejouer tout de suite » ----
  {
    const wm = deux();
    const [ea, eb] = wm.e;
    check(ea.bilan === null && ea.vieMax === ea.cnt && ea.vieMax > 0, 'au départ : pas de bilan, terrain max de la vie = zone de départ');
    ea.x = ea.x; // sort de sa zone, Bob pose le pied sur sa traînée
    cmds.A = { x: 1, y: 0 };
    avance(wm, 1.2);
    cmds.A = { x: 0, y: 0 };
    const i = ea.trail[0];
    if (i !== undefined) { const r = (i / wm.W) | 0; eb.x = centreX(i - r * wm.W, r); eb.y = centreY(r); avance(wm, 0.1); }
    check(!ea.vivant && ea.bilan && ea.bilan.par === 1 && ea.bilan.comment === 'coupe' && ea.bilan.maxCases >= 19 && ea.bilan.duree >= 1,
      'traînée coupée : le bilan dit qui l\'a coupée, le terrain max et la durée de la vie', ea.bilan);
    check(rejouerMaintenant(wm, ea) === false, 'rejouer tout de suite : refusé juste après (le pouce tient encore le joystick)');
    avance(wm, 0.8);
    check(rejouerMaintenant(wm, ea) === true && (avance(wm, 0.05), ea.vivant) && ea.bilan === null && wm.e[0].cnt >= 19,
      'rejouer tout de suite : il revient sans attendre les 3 s, sur une zone neuve, nouvelle vie à zéro');
    check(rejouerMaintenant(wm, eb) === false, 'rejouer tout de suite : refusé pour un personnage vivant');
    cmds.A = undefined; delete cmds.A;
  }

  // ---- Alerte de danger : un personnage près de MA traînée ----
  {
    const wd = deux();
    const [ea, eb] = wd.e;
    check(menace(wd, 0) === null, 'danger : sans traînée dehors, aucune menace (rien ne peut le faire perdre)');
    cmds.A = { x: 1, y: 0 }; avance(wd, 1.0); cmds.A = { x: 0, y: 0 };
    check(ea.trail.length > 0, 'danger : Alice est sortie, sa traînée existe', ea.trail.length);
    const i = ea.trail[ea.trail.length - 1], r = (i / wd.W) | 0, cx = centreX(i - r * wd.W, r), cy = centreY(r);
    eb.x = cx + 8; eb.y = cy;
    const m1 = menace(wd, 0);
    check(m1 && m1.k === 1 && m1.niveau === 1 && Math.abs(m1.d - 8) < 0.6, 'danger : Bob à 8 unités de sa traînée (niveau 1)', m1);
    eb.x = cx + 3;
    check(menace(wd, 0).niveau === 2, 'danger : Bob tout près : niveau 2');
    eb.x = cx + DANGER.portee + 5;
    check(menace(wd, 0) === null, 'danger : Bob loin : aucune menace');
    eb.x = cx + 3; eb.vivant = false;
    check(menace(wd, 0) === null, 'danger : un personnage éliminé n\'est pas une menace');
    check(menace(wd, 1) === null, 'danger : Bob n\'a pas de traînée : aucune menace pour lui');
    delete cmds.A;
  }

  // ---- Partie reprise (sauvegarde JSON) : elle continue à l'identique ----
  const w1 = JSON.parse(sauve), w2 = JSON.parse(sauve);
  for (let i = 0; i < 30 * 60; i++) { pas(w1, P, cmd); pas(w2, P, cmd); }
  check(w1.own.join() === w2.own.join() && JSON.stringify(positions(w1)) === JSON.stringify(positions(w2)) && comptesJustes(w1),
    'partie reprise d\'une sauvegarde : le hasard est dans le monde, elle continue pareil');

  // ---- Niveau des robots (plan jeux .io, lot 2.1) ----
  check(NIVEAUX.join() === 'normal,difficile,expert' && NIVEAU_DEFAUT === 'difficile' && NIVEAUX_BOT.normal.vitesse === REGLAGES.bot,
    'niveaux des robots : normal, difficile, expert ; difficile par défaut ; « normal » garde la vitesse d\'avant (0,9)');
  check(creerMonde([], 2).niveau === 'difficile' && creerMonde([], 2, { niveau: 'expert' }).niveau === 'expert' && creerMonde([], 2, { niveau: 'nul' }).niveau === 'difficile',
    'niveau du monde : difficile par défaut, expert accepté, valeur inconnue = difficile');
  const wn = creerMonde([], 3, { niveau: 'expert', hasard });
  check(wn.e.every((e) => e.ia.niv === 'expert') && JSON.parse(JSON.stringify(wn)).niveau === 'expert', 'chaque robot garde son niveau (monde sauvegardable)');
  // Une ancienne sauvegarde (sans niveau) se joue comme « normal » : exactement la même partie.
  {
    const a1 = creerMonde([], 4, { niveau: 'normal', hasard: () => 0.42 });
    const a2 = JSON.parse(JSON.stringify(a1));
    delete a2.niveau; for (const e of a2.e) if (e.ia) delete e.ia.niv;
    for (let i = 0; i < 60 * 40; i++) { pas(a1, P, cmd); pas(a2, P, cmd); }
    check(JSON.stringify(a1.own) === JSON.stringify(a2.own) && JSON.stringify(positions(a1)) === JSON.stringify(positions(a2)),
      'ancienne sauvegarde sans niveau : les robots jouent comme « normal » (même partie)');
  }
  // Duel : dans la même carte, la moitié des robots à un niveau, l'autre moitié à l'autre (niveaux échangés d'une partie à l'autre).
  const duel = (A, B, graines, secondes) => {
    const T = { [A]: { p: 0, n: 0, morts: 0 }, [B]: { p: 0, n: 0, morts: 0 } };
    for (const gr of graines) for (const swap of [0, 1]) {
      const w = creerMonde([], 6, { hasard: () => gr, niveau: 'normal' });
      w.e.forEach((e, i) => { e.ia.niv = (i + swap) % 2 === 0 ? A : B; });
      for (let i = 0; i < 60 * secondes; i++) {
        pas(w, P, () => ({ x: 0, y: 0 }));
        if (i % 300 === 299) for (const e of w.e) { const t = T[e.ia.niv]; t.p += part(w, e); t.n++; }
      }
      for (const e of w.e) T[e.ia.niv].morts += e.morts;
    }
    return { [A]: T[A].p / T[A].n, [B]: T[B].p / T[B].n, mortsA: T[A].morts, mortsB: T[B].morts };
  };
  const GR = [0.06, 0.17, 0.28, 0.39, 0.5, 0.61];
  const t0 = performance.now();
  const dN = duel('normal', 'difficile', GR, 150), dE = duel('normal', 'expert', GR, 150);
  const msParSeconde = (performance.now() - t0) / (4 * GR.length * 150);
  const rD = dN.difficile / dN.normal, rE = dE.expert / dE.normal;
  check(rD >= 1.2 && rD < 4, 'robots difficiles : au moins 20 % de terrain en plus que les « normal » dans la même carte', { normal: dN.normal, difficile: dN.difficile, rapport: rD });
  check(rE >= 1.3 && rE < 4, 'robots experts : au moins 30 % de terrain en plus que les « normal », sans être imbattables (< 4 ×)', { normal: dE.normal, expert: dE.expert, rapport: rE });
  check(rE > rD, 'expert meilleur que difficile (même mesure)', { difficile: rD, expert: rE });
  check(msParSeconde < 15, 'les robots ne coûtent presque rien au téléphone de l\'hôte (< 15 ms par seconde simulée)', msParSeconde);

  // ---- Lueur sur le leader (anti-domination, lot 2.2) : seulement un affichage, aucune règle ne change ----
  {
    check(chef([]) === -1 && chef([0, 0, 0]) === -1 && chef([0.01, 0.012, 0.011]) === -1, 'leader : personne au départ (toutes les zones de départ sont minuscules)');
    check(chef([LUEUR.min / 2, 0.001]) === -1 && chef([0.5, 0.5]) === -1 && chef([0.2, 0.19, 0.05]) === -1,
      'leader : personne sous 5 % de la carte, ni à égalité, ni quand la course est serrée (moins de 12 % d\'écart)');
    check(chef([0.2, 0.1, 0.05]) === 0 && chef([0.1, 0.3, 0.2]) === 1 && chef([0.1, 0.1, 0.3]) === 2 && chef([0.06, 0.01]) === 0,
      'leader : le bon numéro dès qu\'il a 5 % de la carte et 12 % de plus que le 2e');
    check(chef([0.3, 0.1]) === 0 && chef([0.3, 0.4]) === 1 && chef([0.3, 0.4, 0, 0.5]) === 3 && chef([0, 0.3, 0, 0]) === 1, 'leader : change quand un autre passe devant ; un personnage sans terrain n\'est jamais leader');
    check(chef(['0.3', null, undefined, NaN, 0.1]) === 0, 'leader : valeurs abîmées ignorées (pas de plantage)');
    // Dans une vraie partie : personne au départ, puis le grand territoire de Bob est le seul leader (la règle du jeu ne bouge pas).
    const wL = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }, { pid: 'C', nom: 'Chloé', couleur: 'rouge' }], 0, { hasard });
    check(chef(wL.e.map((e) => part(wL, e))) === -1, 'leader : personne dans le monde de départ');
    wL.e[1].cnt = Math.round(wL.W * wL.H * 0.2);
    check(chef(wL.e.map((e) => part(wL, e))) === 1 && classement(wL)[0].k === 1, 'leader : le plus grand territoire du classement, et lui seul', wL.e.map((e) => part(wL, e)));
  }

  // ---- Résumé de fin avec titres (lot 2.4) ----
  {
    // « Entouré » compte aussi : la boucle d'Alice se ferme autour d'une traînée de Bob (il perd, Alice compte une traînée coupée).
    const w3 = deux();
    const [A3, B3] = w3.e;
    const d3 = A3.x < largeurMonde(w3.W) / 2 ? 1 : -1, y3 = A3.y < hauteurMonde(w3.H) / 2 ? 1 : -1;
    const prefixe = (ww) => { // sort de sa zone (5 cases de traînée), tourne d'une rangée et demie
      cmds.A = { x: d3, y: 0 };
      for (let n = 0; n < 400 && ww.e[0].trail.length < 5; n++) pas(ww, P, cmd);
      cmds.A = { x: 0, y: y3 };
      avance(ww, 0.5);
    };
    const fin = (ww) => { cmds.A = { x: -d3, y: 0 }; for (let n = 0; n < 400 && ww.e[0].trail.length; n++) pas(ww, P, cmd); };
    prefixe(w3);
    const clone = structuredClone(w3);
    const avantC = clone.own.slice(), traine = new Set(clone.e[0].trail);
    cmds.A = { x: -d3, y: 0 };
    for (let n = 0; n < 400 && clone.e[0].trail.length; n++) { pas(clone, P, cmd); for (const i of clone.e[0].trail) traine.add(i); }
    const dedans = clone.own.findIndex((v, i) => v === 1 && avantC[i] === 0 && !traine.has(i)); // une case entourée, jamais traversée par Alice
    check(dedans >= 0 && clone.e[0].prises === 1, 'préparation : la boucle d\'Alice entoure au moins une case libre', dedans);
    w3.tr[dedans] = 2; B3.trail.push(dedans); // une traînée de Bob dans ce qui sera entouré
    fin(w3);
    check(!B3.vivant && B3.bilan && B3.bilan.comment === 'entoure' && A3.coupes === 1 && !B3.coupes, 'boucle fermée autour d\'une traînée : Bob perd, Alice compte une traînée coupée', [A3.coupes, B3.bilan]);
    // Prendre tout le terrain de quelqu\'un ne compte pas comme « traînée coupée » (c'est une autre sorte de victoire).
    const w4 = deux();
    w4.e[1].cnt = 0; w4.e[1].vivant = true;
    for (let i = 0; i < w4.own.length; i++) if (w4.own[i] === 2) w4.own[i] = 0;
    pas(w4, P, cmd);
    check(!w4.e[0].coupes, 'perdre parce qu\'on n\'a plus de terrain n\'est pas une traînée coupée (comment « terrain »)');
  }
  {
    // Attribution : nombres connus, seuils, absence de compteurs.
    const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }, { pid: 'B', nom: 'Bob', couleur: 'ciel' }], 2, { hasard });
    check(titresFin(w).length === 0, 'aucun compteur (nouvelle partie ou ancienne sauvegarde) : aucun titre');
    const N = w.W * w.H;
    const [a, b, c, d] = w.e;
    a.gainMax = Math.round(N * (TITRES.boucle + 0.03)); b.coupes = TITRES.coupes + 1; c.trailMax = Math.ceil(w.W * (TITRES.trainee + 0.1)); d.gainMax = Math.round(N * 0.01);
    c.bot = true;
    const t = titresFin(w);
    check(t.map((x) => x.id).join() === 'boucle,sournois,cassecou' && t.map((x) => x.ref).join() === '0,1,2', 'trois titres, trois personnages différents (le robot compris)', t);
    check(/% de la carte d'un coup/.test(t[0].texte) && /traînées coupées/.test(t[1].texte) && /^Une traînée de \d+ cases$/.test(t[2].texte), 'textes avec le chiffre', t.map((x) => x.texte));
    a.gainMax = Math.round(N * (TITRES.boucle - 0.01));
    check(titresFin(w).every((x) => x.id !== 'boucle'), 'une prise sous le seuil n\'est pas un titre');
    a.coupes = b.coupes; // égalité de traînées coupées : le plus grand territoire départage
    a.cnt = 30; b.cnt = 20;
    check(titresFin(w).find((x) => x.id === 'sournois').ref === 0, 'égalité de traînées coupées : le plus grand territoire a le titre');
    b.cnt = 30;
    check(titresFin(w).every((x) => x.id !== 'sournois'), 'égalité parfaite : personne n\'est « le plus sournois »');
    check(JSON.stringify(JSON.parse(JSON.stringify(titresFin(w)))) === JSON.stringify(titresFin(w)), 'titres = données seulement (sauvegarde, réseau)');
    check(titresFin(creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }], 0, { hasard })).length === 0, 'seul dans la partie (sans robot) : aucun titre');
  }
  {
    // Des robots seuls pendant 3 min : les compteurs se remplissent (traînée la plus longue plafonnée par le robot) et rien ne plante.
    const w = creerMonde([], 5, { hasard: () => 0.42, niveau: 'difficile', but: 75 });
    for (let i = 0; i < 60 * 180; i++) pas(w, P, () => null, true);
    check(w.e.every((e) => e.trailMax > 0) && w.e.some((e) => e.gainMax > 0) && w.e.reduce((a, e) => a + (e.coupes || 0), 0) >= 1, 'robots seuls, 3 min : traînées, prises et coupes comptées', w.e.map((e) => [e.trailMax, e.gainMax, e.coupes]));
    const t = titresFin(w);
    check(t.length >= 1 && new Set(t.map((x) => x.ref)).size === t.length && t.every((x) => w.e[x.ref]), 'robots seuls, 3 min : au moins un titre, un par personnage', t);
  }
});
