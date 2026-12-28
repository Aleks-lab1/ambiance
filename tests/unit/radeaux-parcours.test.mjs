// Les parcours de La course des radeaux (js/radeaux-parcours.js) : bien formés, faisables, choisis sans surprise, et le parcours voyage
// jusqu'aux téléphones. Finis par un pilote automatique : radeaux-pilote.test.mjs ; temps et difficulté :
// tests/outils/parcours-radeaux.mjs (outil, hors suite).
import { createRequire } from 'node:module';
import { creerMonde, pasRadeau, paquetMonde, lecteurMonde, predicteurRadeau, course, formes, avancee, vol, REGLAGES } from '../../js/radeaux-core.js';
import { PARCOURS, PARCOURS_DEFAUT, NIVEAUX, parcoursDe, choixValide, auHasard } from '../../js/radeaux-parcours.js';
import { espace } from '../outils/parcours-radeaux.mjs';
const { check, run } = createRequire(import.meta.url)('../lib/check.cjs');

const R = REGLAGES;
run(async () => {
  check(PARCOURS.length === 16 && new Set(PARCOURS.map((p) => p.id)).size === 16 && new Set(PARCOURS.map((p) => p.nom)).size === 16, '16 parcours, ids et noms uniques', PARCOURS.map((p) => p.id));
  check(PARCOURS.every((p) => NIVEAUX[p.niveau] && p.mot.length < 50) && PARCOURS.every((p, i) => !i || p.niveau >= PARCOURS[i - 1].niveau), 'chacun a un niveau et une phrase courte, du plus facile au plus dur');

  for (const p of PARCOURS) {
    const c = course(p.id), l = [];
    const ordre = [c.depart, ...c.points, c.arrivee, c.longueur];
    if (!ordre.every((s, i) => !i || s > ordre[i - 1] + 5)) l.push('ordre des points');
    // Un îlot, une bouée, un rouleau… hors de l'eau ou au-delà des bouts du chenal ?
    for (const o of c.obstacles) {
      if (o.smin < c.depart || (o.s0 ?? o.s) > c.arrivee) l.push(`${o.type} hors du parcours`);
      if ((o.type === 'bouee' || o.type === 'ilot') && Math.abs(o.d) > o.largeur / 2) l.push(`${o.type} à ${Math.round(o.s)} m hors de l'eau`);
    }
    // Une croix à piques laisse toujours un passage libre à côté d'elle (celle du volcan n'en laissait pas : « impossible »).
    for (const o of c.obstacles) if (o.type === 'croix') {
      const libre = o.largeur / 2 - R.radeau.rayon + Math.abs(o.d) - 5.6;
      if (libre < 0.6) l.push(`croix à ${Math.round(o.s)} m : ${libre.toFixed(1)} m libres à côté`);
    }
    // Un tremplin et ce qui remplit le chenal (caramel…) sont sur un bout droit de largeur constante ; rien ne traîne sous un saut.
    for (const o of c.obstacles) if (o.type === 'saut' || o.type === 'colle') {
      const a = c.chemin.a(o.smin), b = c.chemin.a(o.smax);
      if (Math.abs(a.cap - b.cap) > 1e-6 || Math.abs(a.largeur - b.largeur) > 0.01) l.push(`${o.type} à ${Math.round(o.s)} m pas sur un bout droit`);
      if (o.type === 'saut' && [c.depart, ...c.points, c.arrivee].some((s) => s > o.smin - 3 && s < o.smax + 3)) l.push('point sous un saut');
    }
    for (const o of c.obstacles) if (o.type === 'portail' && vol(c, o.vers) >= 0) l.push('portail qui sort dans un saut');
    // Au départ, à chaque point de passage et à la sortie d'un portail, le radeau n'est jamais touché, quel que soit le moment.
    for (const s of [c.depart, ...c.points, ...c.obstacles.filter((o) => o.type === 'portail').map((o) => o.vers)]) {
      const q = c.chemin.a(s);
      for (let t = 0; t < 60; t += 0.1) for (const o of c.obstacles) {
        if (s < o.smin - 6 || s > o.smax + 6) continue;
        formes(o, t, (type, ax, az, bx, bz, r, tue) => {
          let x = ax, z = az;
          if (type === 's') { const ex = bx - ax, ez = bz - az, f = Math.max(0, Math.min(1, ((q.x - ax) * ex + (q.z - az) * ez) / (ex * ex + ez * ez))); x += ex * f; z += ez * f; }
          if (Math.hypot(q.x - x, q.z - z) < r + 1.87 && !l.includes(`${o.type} sur le point à ${Math.round(s)} m`)) l.push(`${o.type} sur le point à ${Math.round(s)} m`);
        });
      }
    }
    const e = espace(p.id);
    if (e.m < 6) l.push(`le chenal se touche presque (${e.m.toFixed(1)} m, ${e.ou})`);
    const d = p.decor.reduce((a, x) => a + x[1], 0);
    if (Math.abs(d - 1) > 1e-6 || !c.decor.length) l.push('décor');
    if (!Object.entries(p.couleurs).every(([k, v]) => (Array.isArray(v) ? v : [v]).every((x) => /^#[0-9a-f]{6}$/i.test(x) || (k === 'bord' && x === null)))) l.push('couleurs');
    check(!l.length, `${p.nom} : ${Math.round(c.arrivee - c.depart)} m, ${c.points.length} points, tout est à sa place`, l);
  }

  // N'importe comment (1 ou 4 joueurs qui appuient au hasard) : jamais hors de l'eau, jamais une vitesse folle, jamais coincé.
  for (const p of PARCOURS) {
    const c = course(p.id), l = [];
    for (const g of [1, 4]) {
      let rs = g * 7919 + 13; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
      const w = creerMonde([['A', 'B', 'C', 'D'].slice(0, g)], p.id), r = w.lanes[0], K = {}, P = {};
      w.goAt = 0;
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 40 === 0) for (const j of r.joueurs) K[j.pid] = { x: rnd() < 0.4 ? 0 : rnd() * 2 - 1, pete: rnd() < 0.6, appuis: 0 };
        // Toutes les 3 s, on le pose plus loin : tout le parcours est essayé.
        if (i % 180 === 0 && !r.boom && r.fin == null) { const q = c.chemin.a(c.depart + ((c.arrivee - c.depart - 5) * i) / 3600); r.x = q.x; r.z = q.z; r.idx = q.i; r.s = q.s; }
        pasRadeau(w, r, R.pas, (pid) => K[pid], true); w.t += R.pas;
        if (r.boom) continue;
        c.chemin.a(r.s, 0, P);
        const d = Math.abs((r.x - P.x) * P.nx + (r.z - P.z) * P.nz - P.dc);
        if (![r.x, r.z, r.vx, r.vz, r.a, r.w].every(Number.isFinite) || d > P.largeur / 2 - 1.6 + 0.8 || Math.hypot(r.vx, r.vz) > 16) { l.push([g, Math.round(r.s), d.toFixed(1), P.largeur.toFixed(1), Math.hypot(r.vx, r.vz).toFixed(1)]); break; }
      }
    }
    check(!l.length, `${p.nom} : piloté n'importe comment à 1 et à 4, le radeau reste dans l'eau`, l);
  }

  // Les éléments fous, un par un, avec le vrai moteur : un radeau posé avant, sans toucher à rien.
  const essai = (id, type, avant, duree, pose = () => {}, vit = 0, bon = () => true) => {
    const c = course(id), o = c.obstacles.find((x) => x.type === type && bon(x)), w = creerMonde([['A']], id), l = w.lanes[0], q = c.chemin.a(o.s - avant, o.d || 0), max = { v: 0, w: 0 };
    l.x = q.x; l.z = q.z; l.idx = q.i; l.s = q.s; l.vx = q.tx * vit; l.vz = q.tz * vit; w.goAt = 0; pose(w, l, o);
    for (let t = 0; t < duree; t += R.pas) { pasRadeau(w, l, R.pas, () => null, true); w.t += R.pas; max.v = Math.max(max.v, Math.hypot(l.vx, l.vz)); max.w = Math.max(max.w, Math.abs(l.w)); }
    return { o, l, max, ev: w.ev.map((e) => e.k), ds: l.s - q.s };
  };
  const sa = essai('bain', 'saut', 9, 4), bo = essai('flipper', 'champi', 4, 1.5, undefined, 3), tu = essai('fete', 'turbo', 2, 2), po = essai('espace', 'portail', 3, 2, undefined, 3), fa = essai('manoir', 'portail', 3, 2, undefined, 3, (o) => o.vers < o.s);
  check(sa.ev.filter((k) => k !== 'point').join() === 'saut,plouf' && sa.l.s > sa.o.smax && !sa.l.morts, 'tremplin : le tapis turbo emporte le radeau, il vole au-dessus du trou et retombe après', sa.ev);
  check(bo.ev.includes('boing') && bo.ds < 0 && bo.max.v >= R.fous.rebond - 0.1, 'rebondisseur : boing, il repart en arrière à toute vitesse', bo.ds);
  check(tu.max.v > 6, 'turbo : le radeau accélère tout seul', tu.max.v);
  check(po.ev.includes('portail') && po.ds > 30 && fa.ev.includes('portail') && fa.ds < -15, 'portails : le bleu fait avancer, l\'orange fait reculer', [po.ds, fa.ds]);
  const tb = essai('bain', 'tourbillon', 3, 3), an = essai('ferme', 'file', 0, 12, undefined, 0, (o) => !o.tue), he = essai('ferme', 'file', 0, 15, undefined, 0, (o) => o.tue), gy = essai('egouts', 'geyser', 0.5, 7), ve = essai('nuages', 'vent', 0, 3), to = essai('bonbons', 'tournis', 2.4, 6);
  check(tb.max.w > 1 && !tb.l.morts, 'tourbillon : le radeau tourne sur lui-même, sans éclater', tb.max);
  check(an.max.v > 0.8 && !an.l.morts && he.l.morts === 1, 'une vache pousse le radeau, un hérisson le fait éclater', [an.max, he.l.morts]);
  check(gy.max.v > 3 && !gy.l.morts && ve.max.v > 1.5 && to.max.v > 1 && !to.l.morts, 'geyser, ventilateur et tourniquet mou : ils poussent, sans faire éclater', [gy.max, ve.max, to.max]);
  // Un pet suffit pour sortir d'un tourbillon et d'un trou noir.
  check(R.pets.force * R.pets.puissance / (R.radeau.masse + R.joueurs.masse * 4) > R.fous.tourbillon.vers, 'tourbillon : un seul joueur qui pète, même à 4 sur le radeau, est plus fort que lui');

  // Choix : « hasard » jamais deux fois de suite le même, id inconnu = le parcours d'origine (ancienne sauvegarde).
  let suite = 0; const vus = new Set(); let avant = null;
  for (let i = 0; i < 300; i++) { const x = auHasard(avant); if (x === avant) suite++; vus.add(x); avant = x; }
  check(!suite && vus.size === 16, 'au hasard : tous les parcours sortent, jamais deux fois de suite le même', [suite, [...vus]]);
  check(choixValide('hasard') && choixValide('volcan') && !choixValide('x') && !choixValide(null) && !choixValide('__proto__') && parcoursDe('x').id === PARCOURS_DEFAUT && course().id === PARCOURS_DEFAUT && creerMonde([['A']]).parcours === PARCOURS_DEFAUT, 'choix inconnu refusé, parcours d\'origine par défaut');

  // Le parcours voyage : le téléphone (lecteur et prédicteur) dessine le même que l'hôte ; ancien hôte sans parcours = celui d'origine.
  const w = creerMonde([['A']], 'jungle'), L = lecteurMonde(), pr = predicteurRadeau(), c = course('jungle'), cmd = { x: 0, pete: true, appuis: 1 };
  w.goAt = 0; pr.actif(true, 0); pr.commande(0, true, 1, 1, 0);
  let pire = 0;
  for (let i = 0; i < 180; i++) {
    pasRadeau(w, w.lanes[0], R.pas, () => cmd, true); w.t += R.pas;
    const m = JSON.parse(JSON.stringify(paquetMonde(w, 0)));
    if (i % 3 === 0) { L.recevoir(m, w.t); pr.recevoir({ m, k: 0, i: 0, a: { q: 1, d: w.t } }, w.t); }
    pr.avancer(w.t); L.monde(w.t);
    const li = pr.ligne(w.t);
    if (li && i > 30) pire = Math.max(pire, Math.hypot(li.x - w.lanes[0].x, li.z - w.lanes[0].z));
  }
  check(L.monde(w.t).parcours === 'jungle' && w.lanes[0].s > c.depart + 5, 'le parcours arrive au téléphone avec le monde', L.monde(w.t).parcours);
  check(pr.etat().utile && pire < 0.15, `prédiction sur le bon parcours (courant de la jungle compris : écart au plus ${(pire * 100).toFixed(0)} cm)`, { pire, e: pr.etat() });
  // La prédiction du téléphone suit aussi les tremplins, rebonds, portails et tourbillons (même moteur, mêmes commandes, paquets arrondis).
  const loin = [];
  for (const [id, type] of [['fete', 'saut'], ['flipper', 'champi'], ['espace', 'portail'], ['bain', 'tourbillon'], ['nuages', 'vent']]) {
    const c2 = course(id), o = c2.obstacles.find((x) => x.type === type), w2 = creerMonde([['A']], id), l = w2.lanes[0], q = c2.chemin.a(o.s - 7, o.d || 0), p2 = predicteurRadeau();
    l.x = q.x; l.z = q.z; l.idx = q.i; l.s = q.s; l.a = q.cap; w2.goAt = 0; p2.actif(true, 0); p2.commande(0, true, 1, 1, 0);
    let e = 0;
    for (let i = 0; i < 240; i++) {
      pasRadeau(w2, l, R.pas, () => cmd, true); w2.t += R.pas;
      if (i % 3 === 0) p2.recevoir({ m: JSON.parse(JSON.stringify(paquetMonde(w2, 0))), k: 0, i: 0, a: { q: 1, d: w2.t } }, w2.t);
      p2.avancer(w2.t);
      const li = p2.ligne(w2.t);
      if (li && i > 30 && !l.boom && !li.boom) e = Math.max(e, Math.hypot(li.x - l.x, li.z - l.z));
    }
    if (e > 0.4) loin.push([id, type, e]);
  }
  check(!loin.length, 'prédiction : juste aussi avec les éléments fous', loin);
  const vieux = paquetMonde(w, 0); delete vieux.p;
  const L2 = lecteurMonde(); L2.recevoir(vieux, 1);
  check(L2.monde(1).parcours === PARCOURS_DEFAUT, 'paquet d\'une ancienne version : le parcours d\'origine');
  check(avancee({ fin: null, s: c.arrivee }, c) === 1 && avancee({ fin: null, s: c.depart }, c) === 0, 'barre d\'avancée : du départ à l\'arrivée de CE parcours');
});
