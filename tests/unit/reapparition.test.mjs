// Réapparition mieux placée (plan jeux .io, lot 2.3) : Slither.io, La conquête, Diep.io, sans navigateur.
// Un JOUEUR qui réapparaît ne tombe plus sur un corps, loin des grosses têtes, près de nourriture (Slither.io) ; sur une zone
// libre avec de la place pour grandir, loin des adversaires dehors, de leurs traînées et du leader (La conquête) ; loin des
// chars forts, près de formes à manger, hors mur et hors nid (Diep.io). Les ROBOTS gardent leur ancien placement, à
// l'identique : leurs valeurs de départ et leur état après 1 à 2 min (avec morts et réapparitions) sont figés plus bas (valeurs
// calculées avec le code d'avant le lot). Bases d'équipe et cases du Breakout de Diep.io : inchangées.
import * as S from '../../js/slither-core.js';
import * as C from '../../js/conquete-core.js';
import * as D from '../../js/diep-core.js';
import { check, run } from '../lib/check.cjs';

const r1 = (v) => Math.round(v * 10) / 10;
const moy = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
// Hasard simple pour tirer des points « au hasard » de comparaison (indépendant du hasard des mondes).
const lcg = (g) => () => { g = (g * 16807) % 2147483647; return g / 2147483647; };

run(async () => {
  // ================= Slither.io =================
  console.log('Slither.io');
  const PS = S.REGLAGES.pas;
  const sd = (w) => (S.pas(w, PS, () => null, true));
  const mortHumain = (w, h) => { h.vivant = false; h.pts = []; h.mort = Infinity; };
  /** Monde de 15 robots qui a vécu `s` secondes, avec Hugo (mort et en attente de réapparaître). */
  function mondeSlither(g, s) {
    const w = S.creerMonde([{ pid: 'H', nom: 'Hugo', couleur: 'rouge' }], 15, { hasard: () => g, niveau: 'difficile' });
    mortHumain(w, w.e[0]);
    for (let i = 0; i < s * 60; i++) sd(w);
    return w;
  }
  /** Hugo réapparaît dans une copie du monde, avec la graine `g` (le hasard du monde est dans `w.seed`). */
  function reapparait(w, g) {
    const c = structuredClone(w);
    c.seed = g;
    const h = c.e[0];
    h.mort = c.t;
    sd(c);
    return { c, h };
  }
  const ecartCorps = (w, h, x, y) => {
    let m = Infinity;
    for (const o of w.e) {
      if (o === h || !o.vivant) continue;
      const r = S.rayonDe(o.taille);
      for (const p of o.pts) m = Math.min(m, Math.sqrt(S.dist2(x, y, p[0], p[1], w.W, w.H)) - r);
    }
    return m;
  };
  const nourriture = (w, x, y, R = S.PLACE.rayonNourriture) => {
    let v = 0;
    for (const f of w.f) if (f.k < 7 && S.dist2(x, y, f.x, f.y, w.W, w.H) < R * R) v += f.v;
    return v;
  };
  const teteGrosse = (w, h, x, y, tailleMin = 100) => {
    let d = Infinity;
    for (const o of w.e) if (o !== h && o.vivant && o.taille >= tailleMin) d = Math.min(d, Math.sqrt(S.dist2(x, y, o.pts[0][0], o.pts[0][1], w.W, w.H)));
    return d;
  };

  // --- Partie avancée : 12 réapparitions dans des mondes de 15 robots qui ont vécu 45 s ---
  {
    const w = mondeSlither(0.31, 45);
    const cas = [];
    for (let i = 0; i < 12; i++) {
      const { c, h } = reapparait(w, 1000 + 37 * i);
      const x = h.pts[0][0], y = h.pts[0][1];
      // 300 points au hasard pour comparer (même monde, même instant)
      const al = lcg(7 + i);
      let nr = 0, dr = 0;
      for (let k = 0; k < 300; k++) { const px = al() * c.W, py = al() * c.H; nr += nourriture(c, px, py); dr += Math.min(teteGrosse(c, h, px, py, 150), 80); }
      cas.push({ vivant: h.vivant, inv: h.inv, taille: h.taille, ecart: ecartCorps(c, h, x, y), nour: nourriture(c, x, y), nourAlea: nr / 300,
        dTete: Math.min(teteGrosse(c, h, x, y, 150), 80), dTeteAlea: dr / 300, retour: c.ev.some((e) => e.k === 'retour' && e.e === h.k) });
    }
    check(cas.every((k) => k.vivant && k.taille >= S.REGLAGES.depart && k.taille < S.REGLAGES.depart + 10 && Math.abs(k.inv - S.REGLAGES.invuln) < 0.01 && k.retour),
      'le joueur réapparaît vivant, à la taille de départ (ou presque : il mange déjà), invincible, avec l\'événement « retour »', cas[0]);
    check(cas.every((k) => k.ecart >= S.PLACE.marge - 0.01), 'jamais sur un corps : toujours à plus de la marge du bord du corps le plus proche',
      { min: r1(Math.min(...cas.map((k) => k.ecart))), marge: S.PLACE.marge });
    check(moy(cas.map((k) => k.nour)) > 1.3 * moy(cas.map((k) => k.nourAlea)), 'plus de nourriture à portée qu\'un endroit au hasard (au moins 30 % de plus)',
      { choisi: r1(moy(cas.map((k) => k.nour))), alea: r1(moy(cas.map((k) => k.nourAlea))) });
    check(cas.filter((k) => k.dTete < 15).length <= 1 && moy(cas.map((k) => k.dTete)) >= moy(cas.map((k) => k.dTeteAlea)) - 1,
      'pas collé à la tête d\'une grosse saucisse (au plus 1 cas sur 12 à moins de 15 unités) et pas plus près qu\'un endroit au hasard',
      { choisi: r1(moy(cas.map((k) => k.dTete))), alea: r1(moy(cas.map((k) => k.dTeteAlea))), proches: cas.filter((k) => k.dTete < 15).length });
  }

  // --- Un corps géant en travers de la nappe : on ne tombe jamais dessus ---
  const geant = (w, k, tete, longueur = 625) => {
    const g = w.e[k];
    g.vivant = true; g.taille = 600; g.inv = 0; g.pts = [];
    for (let i = 0; i < longueur; i++) g.pts.push([S.wrapX(tete[0] - 0.32 * i, w.W), tete[1]]);
    return g;
  };
  const deux = () => {
    const w = S.creerMonde([{ pid: 'H', nom: 'Hugo', couleur: 'rouge' }, { pid: 'G', nom: 'Gros', couleur: 'ciel' }], 0, { hasard: () => 0.5 });
    w.f.length = 0;
    mortHumain(w, w.e[0]);
    geant(w, 1, [220, 67.5]);
    return w;
  };
  {
    const w = deux();
    let minEcart = Infinity;
    for (let i = 0; i < 40; i++) { const { c, h } = reapparait(w, 5 + 91 * i); minEcart = Math.min(minEcart, ecartCorps(c, h, h.pts[0][0], h.pts[0][1])); }
    check(minEcart >= S.PLACE.marge - 0.01, 'un géant de 200 unités en travers de la nappe : 40 réapparitions, aucune sur son corps', r1(minEcart));
  }
  // --- La tête du géant : à distance, et le cap s'en éloigne quand on en est proche ---
  {
    const w = deux();
    let dmin = Infinity;
    for (let i = 0; i < 40; i++) { const { c, h } = reapparait(w, 11 + 53 * i); dmin = Math.min(dmin, teteGrosse(c, h, h.pts[0][0], h.pts[0][1])); }
    check(dmin >= 15, 'un géant : 40 réapparitions, aucune à moins de 15 unités de sa tête', r1(dmin));

    // Un seul essai : on tombe parfois près de la tête (hors du corps) : le cap doit alors s'éloigner d'elle.
    const avant = S.PLACE.essais;
    S.PLACE.essais = 1;
    try {
      let proches = 0, bons = 0;
      for (let i = 0; i < 220; i++) {
        const { c, h } = reapparait(w, 3 + 29 * i);
        const x = h.pts[0][0], y = h.pts[0][1];
        if (ecartCorps(c, h, x, y) < S.PLACE.marge) continue;     // cas de repli (aucun essai valable) : autre règle
        const tete = c.e[1].pts[0];
        const dx = S.diffX(tete[0], x, c.W), dy = S.diffY(tete[1], y, c.H), d = Math.hypot(dx, dy);
        if (d > 30 || d < 0.01) continue;
        proches++;
        if ((Math.cos(h.ang) * dx + Math.sin(h.ang) * dy) / d > 0.95) bons++;
      }
      check(proches >= 5 && bons === proches, 'près de la tête du géant, le cap de départ s\'éloigne d\'elle (tout droit à l\'opposé)', { proches, bons });
    } finally { S.PLACE.essais = avant; }
  }
  // --- Un champ de nourriture sur la moitié gauche : on y réapparaît ---
  {
    const w = S.creerMonde([{ pid: 'H', nom: 'Hugo', couleur: 'rouge' }], 0, { hasard: () => 0.5 });
    w.f.length = 0;
    const al = lcg(99);
    for (let i = 0; i < 700; i++) w.f.push({ id: i + 1, x: al() * 100, y: al() * w.H, k: 0, v: 2.2, r: 0.44 });
    mortHumain(w, w.e[0]);
    let gauche = 0, versNourr = 0;
    for (let i = 0; i < 40; i++) {
      const { h } = reapparait(w, 17 + 61 * i);
      if (h.pts[0][0] < 112) gauche++;
      // le cap regarde vers la nourriture quand elle est d'un seul côté (champ à gauche : composante vers le champ)
      if (h.pts[0][0] > 100 && Math.cos(h.ang) < 0) versNourr++; else if (h.pts[0][0] <= 100) versNourr++;
    }
    check(gauche >= 38, 'nappe vide à droite, riche à gauche : au moins 38 réapparitions sur 40 dans la zone riche', gauche);
    check(versNourr >= 36, 'et le cap regarde vers la nourriture', versNourr);
  }
  // --- Même graine = même endroit ; nouveau venu ; nappe saturée ---
  {
    const w = mondeSlither(0.57, 30);
    const a = reapparait(w, 4242), b = reapparait(w, 4242), c2 = reapparait(w, 4243);
    check(a.h.pts[0][0] === b.h.pts[0][0] && a.h.pts[0][1] === b.h.pts[0][1] && a.h.ang === b.h.ang, 'même graine : même endroit et même cap (parties reprises identiques)');
    check(a.h.pts[0][0] !== c2.h.pts[0][0] || a.h.pts[0][1] !== c2.h.pts[0][1], 'autre graine : autre endroit');

    const z = structuredClone(w);
    const nv = S.ajouterPerso(z, { pid: 'Z', nom: 'Zoé', couleur: 'ciel' });
    check(nv && nv.vivant && ecartCorps(z, nv, nv.pts[0][0], nv.pts[0][1]) >= S.PLACE.marge - 0.01, 'un nouveau venu en pleine partie est placé de la même façon (jamais sur un corps)');

    const marge = S.PLACE.marge;
    S.PLACE.marge = 1e6;              // plus aucun endroit valable : repli sur le plus éloigné des corps
    try {
      const r = reapparait(w, 9);
      check(r.h.vivant && r.h.pts.length >= 4 && r.h.pts[0][0] >= 0 && r.h.pts[0][0] < w.W, 'nappe saturée : il réapparaît quand même (repli sur l\'endroit le plus éloigné)');
    } finally { S.PLACE.marge = marge; }
  }
  // --- Les robots n'ont pas bougé (valeurs calculées avec le code d'avant le lot) ---
  {
    const w0 = S.creerMonde([], 16, { hasard: () => 0.42, niveau: 'normal' });
    check(JSON.stringify(w0.e.slice(0, 5).map((e) => [r1(e.pts[0][0]), r1(e.pts[0][1])])) === '[[108.9,118],[153.6,55.2],[77.1,50.4],[49.9,98.4],[187.4,83.3]]',
      'robots seuls : positions de départ identiques à avant le lot', w0.e.slice(0, 5).map((e) => [r1(e.pts[0][0]), r1(e.pts[0][1])]));
    const w1 = S.creerMonde([], 16, { hasard: () => 0.13, niveau: 'difficile' });
    for (let i = 0; i < 60 * 120; i++) sd(w1);
    const morts = w1.e.reduce((a, e) => a + e.morts, 0), taille = Math.round(w1.e.reduce((a, e) => a + e.taille, 0));
    check(morts === 2 && taille === 2692, 'robots seuls, 2 minutes (morts et réapparitions comprises) : même état qu\'avant le lot', { morts, taille });
  }

  // ================= La conquête =================
  console.log('La conquête');
  const PC = C.REGLAGES.pas;
  const cp = (w) => C.pas(w, PC, () => ({ x: 0, y: 0 }), true);
  const trois = () => {
    const w = C.creerMonde([{ pid: 'H', nom: 'Hugo', couleur: 'vert' }, { pid: 'B', nom: 'Bob', couleur: 'rouge' }, { pid: 'C', nom: 'Chloé', couleur: 'ciel' }], 0, { hasard: lcg(11), but: 75 });
    return w;
  };
  const vider = (w, k) => {
    const k1 = k + 1, e = w.e[k];
    for (let i = 0; i < w.own.length; i++) { if (w.own[i] === k1) w.own[i] = 0; if (w.tr[i] === k1) w.tr[i] = 0; }
    e.cnt = 0; e.trail = []; e.vivant = false; e.mort = w.t;
  };
  const donner = (w, k, test) => {       // le personnage k possède toutes les cases où test(c, r) est vrai
    const e = w.e[k];
    for (let i = 0; i < w.own.length; i++) {
      const r = (i / w.W) | 0, c = i - r * w.W;
      if (test(c, r) && !w.own[i]) { w.own[i] = k + 1; e.cnt++; }
    }
  };
  const revient = (w, g) => {
    const c = structuredClone(w);
    c.seed = g;
    c.e[0].mort = c.t;
    cp(c);
    return { c, h: c.e[0] };
  };
  const zoneVide = (c, h) => C.REGLAGES.depart === 2 && h.vivant && h.cnt === 19;

  // Bob prend toute la partie gauche (60 %) : Hugo doit revenir à droite sans lui prendre de cases.
  {
    const w = trois();
    vider(w, 0);
    donner(w, 1, (c) => c < w.W * 0.6);
    const bob = w.e[1].cnt;
    let droite = 0, voleur = 0, ok = 0;
    for (let i = 0; i < 30; i++) {
      const { c, h } = revient(w, 100 + 19 * i);
      if (zoneVide(c, h)) ok++;
      if (c.e[1].cnt !== bob) voleur++;
      if (h.cell % w.W >= w.W * 0.6 - 1) droite++;
    }
    check(ok === 30, 'retour sur une zone neuve de 19 cases (30 essais)', ok);
    check(voleur === 0 && droite >= 29, 'territoire de Bob sur 60 % de la carte : Hugo revient dans la partie libre, sans lui prendre une case', { voleur, droite });
  }
  // Bob est dehors avec une longue traînée au milieu : Hugo reste loin de lui et de sa traînée.
  {
    const w = trois();
    vider(w, 0);
    const B = w.e[1];
    const r0 = (w.H / 2) | 0;
    B.trail = [];
    for (let c = Math.floor(w.W / 2) - 20; c < Math.floor(w.W / 2) + 20; c++) { const i = r0 * w.W + c; w.tr[i] = 2; B.trail.push(i); }
    B.cell = B.trail[B.trail.length - 1];
    B.x = C.centreX(B.cell - r0 * w.W, r0); B.y = C.centreY(r0); B.vivant = true;
    let dTr = Infinity, dB = Infinity;
    for (let i = 0; i < 40; i++) {
      const { c, h } = revient(w, 200 + 23 * i);
      for (const j of B.trail) { const r = (j / w.W) | 0, cc = j - r * w.W; dTr = Math.min(dTr, Math.hypot(C.centreX(cc, r) - h.x, C.centreY(r) - h.y)); }
      dB = Math.min(dB, Math.hypot(c.e[1].x - h.x, c.e[1].y - h.y));
    }
    check(dTr >= C.PLACE.porteeTrainee && dB >= 20, 'adversaire dehors avec une longue traînée : 40 retours, jamais près de sa traînée ni de lui', { dTr: r1(dTr), dB: r1(dB), mini: C.PLACE.porteeTrainee });
  }
  // Un leader au milieu : on revient loin de lui, avec de la place pour grandir.
  {
    const w = trois();
    vider(w, 0);
    const L = w.e[1], mx = w.W / 2, my = w.H / 2;
    donner(w, 1, (c, r) => Math.hypot(c - mx, (r - my) * 1.5) < 22);
    L.x = C.centreX(Math.round(mx), Math.round(my)); L.y = C.centreY(Math.round(my));
    let dmin = Infinity, aireOk = 0;
    for (let i = 0; i < 30; i++) {
      const { c, h } = revient(w, 300 + 29 * i);
      dmin = Math.min(dmin, Math.hypot(L.x - h.x, L.y - h.y));
      let n = 0, libres = 0;
      for (const j of C.casesAutour(c.W, c.H, h.cell, C.PLACE.rayonAire)) { n++; if (!c.own[j] || c.own[j] === 1) libres++; }
      if (libres / n >= 0.9) aireOk++;
    }
    check(dmin >= C.PLACE.portee, 'leader au milieu : 30 retours, toujours hors de sa portée (≥ ' + C.PLACE.portee + ' unités)', r1(dmin));
    check(aireOk >= 27, 'et avec de la place pour grandir (≥ 90 % de cases libres autour, 27 fois sur 30)', aireOk);
  }
  // Carte pleine : il revient quand même (il prend 19 cases à quelqu'un qui en a beaucoup) ; aucune case n'est perdue ni créée.
  {
    const w = trois();
    vider(w, 0);
    donner(w, 1, () => true);
    const { h, c } = revient(w, 1);
    const total = c.e.reduce((a, e) => a + e.cnt, 0);
    check(zoneVide(c, h) && total === w.W * w.H, 'carte entièrement prise : il revient quand même sur 19 cases, et le total des cases reste celui de la carte', { cnt: h.cnt, total, carte: w.W * w.H });
  }
  // Les robots n'ont pas bougé.
  {
    const w = C.creerMonde([], 5, { hasard: () => 0.42, niveau: 'difficile', but: 75 });
    check(JSON.stringify(w.e.map((e) => e.cell)) === '[10420,8637,1613,623,10097]', 'robots seuls : zones de départ identiques à avant le lot', w.e.map((e) => e.cell));
    for (let i = 0; i < 60 * 120; i++) cp(w);
    const morts = w.e.reduce((a, e) => a + e.morts, 0), cases = w.e.reduce((a, e) => a + e.cnt, 0);
    check(morts === 3 && cases === 5215, 'robots seuls, 2 minutes : même état qu\'avant le lot', { morts, cases });
  }

  // ================= Diep.io =================
  console.log('Diep.io');
  const monde = (opts, bots = 3) => D.creerMonde([{ pid: 'H', nom: 'Hugo' }], bots, { mode: 'ffa', seed: 5, ...opts });
  const meurt = (w, xp = 0) => { const h = w.tanks.find((t) => t.pid === 'H'); h.vivant = false; h.respawn = 0; h.respawnXp = xp; return h; };
  const revenir = (w, g) => {
    const c = structuredClone(w);
    c.graine = g >>> 0;
    const h = c.tanks.find((t) => t.pid === 'H');
    D.pas(c);
    return { c, h };
  };
  const forme = (id, x, y) => ({ id, kind: 'square', x, y, vx: 0, vy: 0, a: 0, va: 0, r: 27.5, hp: 10, maxHp: 10, dmg: 8, xp: 10, crasher: false, green: false, hitFlash: 0, dead: false });
  const place = (t, x, y, score) => { t.x = x; t.y = y; t.vx = 0; t.vy = 0; if (score != null) t.score = t.xp = score; };
  // Formes seulement dans le coin en haut à gauche ; un char très fort au milieu de ce coin.
  {
    const w = monde();
    w.shapes = [];
    let id = 1;
    for (let x = 300; x <= 3500; x += 150) for (let y = 300; y <= 3500; y += 150) w.shapes.push(forme(id++, x, y));
    const bots = w.tanks.filter((t) => t.bot);
    place(bots[0], 8200, 8200, 100); place(bots[1], 9000, 1200, 100); place(bots[2], 1200, 9000, 100);
    const h = meurt(w);
    let riche = 0, dmin = Infinity, nid = 0;
    for (let i = 0; i < 30; i++) {
      const { c, h: hh } = revenir(w, 7000 + 131 * i);
      if (hh.x < 4400 && hh.y < 4400) riche++;
      dmin = Math.min(dmin, ...c.tanks.filter((t) => t !== hh && t.vivant).map((t) => Math.hypot(t.x - hh.x, t.y - hh.y)));
      if (Math.hypot(hh.x - c.nest.x, hh.y - c.nest.y) < c.nest.r + 220) nid++;
    }
    check(riche >= 28, 'formes seulement dans le coin en haut à gauche : au moins 28 retours sur 30 près d\'elles', riche);
    check(dmin >= D.PLACE.dur && nid === 0, 'toujours à plus de ' + D.PLACE.dur + ' unités de tout char vivant et hors du nid', { dmin: r1(dmin), nid });

    // Un char de score 30 000 dans ce coin : on y revient quand même (formes), mais loin de lui.
    place(bots[0], 1900, 1900, 30000);
    const tete = [];
    let dedans = 0;
    for (let i = 0; i < 30; i++) {
      const { c, h: hh } = revenir(w, 8000 + 97 * i);
      const g = c.tanks.find((t) => t.bot && t.score >= 30000);
      tete.push(Math.hypot(g.x - hh.x, g.y - hh.y));
      if (hh.x < 4400 && hh.y < 4400) dedans++;
    }
    check(Math.min(...tete) >= D.PLACE.dur && med(tete) >= 1600, 'char de score 30 000 dans le coin riche : jamais à moins de ' + D.PLACE.dur + ', à plus de 1 600 unités dans la moitié des cas',
      { min: r1(Math.min(...tete)), mediane: r1(med(tete)) });
    check(dedans >= 20, 'et on revient quand même la plupart du temps près des formes (au moins 20 sur 30)', dedans);
  }
  // Labyrinthe : jamais dans un mur.
  {
    const w = D.creerMonde([{ pid: 'H', nom: 'Hugo' }], 4, { mode: 'maze', seed: 77 });
    meurt(w, 500);
    let dansMur = 0, n = 0;
    for (let i = 0; i < 25; i++) {
      const { c, h } = revenir(w, 100 + 17 * i);
      if (!h.vivant) continue;
      n++;
      for (const m of c.murs) if (h.x + h.r > m.x && h.x - h.r < m.x + m.w && h.y + h.r > m.y && h.y - h.r < m.y + m.h) { dansMur++; break; }
    }
    check(n === 25 && dansMur === 0, 'labyrinthe : 25 retours, jamais dans un mur', { n, dansMur });
  }
  // Équipes : toujours dans sa base ; Breakout : toujours sur ses cases (inchangé).
  {
    const w = D.creerMonde([{ pid: 'H', nom: 'Hugo' }], 4, { mode: '2teams', seed: 21 });
    meurt(w);
    let ok = 0;
    for (let i = 0; i < 20; i++) {
      const { c, h } = revenir(w, 55 + 7 * i);
      const b = c.bases.find((x) => x.team === h.team);
      if (b && h.x >= b.x && h.x <= b.x + b.w && h.y >= b.y && h.y <= b.y + b.h) ok++;
    }
    check(ok === 20, 'mode par équipes : le joueur revient dans sa base (inchangé)', ok);
    const wb = D.creerMonde([{ pid: 'H', nom: 'Hugo' }], 3, { mode: 'breakout', seed: 8 });
    meurt(wb);
    let okb = 0;
    for (let i = 0; i < 20; i++) {
      const { c, h } = revenir(wb, 31 + 5 * i);
      if (c.breakout.tiles.some((t) => t.team === h.team && h.x >= t.x && h.x <= t.x + t.w && h.y >= t.y && h.y <= t.y + t.h)) okb++;
    }
    check(okb === 20, 'Breakout : le joueur revient sur une case de son équipe (inchangé)', okb);
  }
  // Les 10 modes : le joueur réapparaît dans l'arène (sauf Survival : pas de réapparition), jamais dans un mur ni sur un char.
  {
    const probleme = [];
    for (const mode of D.MODE_IDS) {
      const w = D.creerMonde([{ pid: 'H', nom: 'Hugo' }], mode === 'sandbox' ? 2 : 5, { mode, seed: 3 });
      for (let i = 0; i < 60; i++) D.pas(w);                       // la partie démarre : formes, chars, murs
      const h = meurt(w, 400);
      if (mode === 'survival') { h.respawn = 99999; continue; }
      for (let i = 0; i < 4; i++) {
        const { c, h: hh } = revenir(w, 40 + 13 * i);
        const dehors = hh.x < 0 || hh.y < 0 || hh.x > c.W || hh.y > c.H;
        const dansMur = c.murs.some((m) => hh.x + hh.r > m.x && hh.x - hh.r < m.x + m.w && hh.y + hh.r > m.y && hh.y - hh.r < m.y + m.h);
        if (!hh.vivant || dehors || dansMur) probleme.push({ mode, vivant: hh.vivant, dehors, dansMur });
      }
    }
    check(probleme.length === 0, 'les 10 modes : il réapparaît vivant, dans l\'arène, jamais dans un mur', probleme);
  }
  // Même graine = même endroit ; les robots n'ont pas bougé.
  {
    const w = monde();
    meurt(w, 300);
    const a = revenir(w, 12345), b = revenir(w, 12345);
    check(a.h.x === b.h.x && a.h.y === b.h.y, 'même graine : même endroit (parties reprises identiques)');
    const w0 = D.creerMonde([], 8, { mode: 'ffa', seed: 5 });
    check(JSON.stringify(w0.tanks.slice(0, 4).map((t) => [r1(t.x), r1(t.y)])) === '[[621.2,8601.8],[8678.9,887],[5023,2268.7],[4695.8,3023.4]]',
      'robots seuls : positions de départ identiques à avant le lot', w0.tanks.slice(0, 4).map((t) => [r1(t.x), r1(t.y)]));
    for (let i = 0; i < 60 * 60; i++) D.pas(w0);
    const morts = w0.tanks.reduce((x, t) => x + t.morts, 0), score = Math.round(w0.tanks.reduce((x, t) => x + t.score, 0));
    // Les positions de départ ci-dessus n'ont pas changé. L'état après 1 minute, lui, a été remesuré le 21 décembre 2026 : l'IA des
    // robots a changé (ils voient les drones et les balles, répondent à un char lointain, vont farmer au nid, suivent le chemin du
    // labyrinthe : voir « Perception des robots » du CLAUDE.md). Avant : 4 morts, score total 11 681 ; maintenant 4 morts, 11 481.
    check(morts === 4 && score === 11481, 'robots seuls, 1 minute : état figé (après le changement d\'IA du 21 décembre 2026)', { morts, score });
  }
});
