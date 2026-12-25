// Les parcours de La course des radeaux (js/radeaux-parcours.js) : bien formés, faisables, choisis sans surprise, et le parcours voyage
// jusqu'aux téléphones. Temps et difficulté : tests/outils/parcours-radeaux.mjs (outil, hors suite).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creerMonde, pasRadeau, paquetMonde, lecteurMonde, predicteurRadeau, course, formes, avancee, REGLAGES } from '../../js/radeaux-core.js';
import { PARCOURS, PARCOURS_DEFAUT, NIVEAUX, parcoursDe, choixValide, auHasard } from '../../js/radeaux-parcours.js';
import { espace } from '../outils/parcours-radeaux.mjs';
const { check, run } = createRequire(import.meta.url)('../lib/check.cjs');

const R = REGLAGES;
run(async () => {
  check(PARCOURS.length === 5 && new Set(PARCOURS.map((p) => p.id)).size === 5 && new Set(PARCOURS.map((p) => p.nom)).size === 5, '5 parcours, ids et noms uniques', PARCOURS.map((p) => p.id));
  check(PARCOURS.every((p) => NIVEAUX[p.niveau] && p.mot.length < 50), 'chacun a un niveau et une phrase courte');

  for (const p of PARCOURS) {
    const c = course(p.id), l = [];
    const ordre = [c.depart, ...c.points, c.arrivee, c.longueur];
    if (!ordre.every((s, i) => !i || s > ordre[i - 1] + 5)) l.push('ordre des points');
    // Un îlot, une bouée, un rouleau… hors de l'eau ou au-delà des bouts du chenal ?
    for (const o of c.obstacles) {
      if (o.smin < c.depart || (o.s0 ?? o.s) > c.arrivee) l.push(`${o.type} hors du parcours`);
      if ((o.type === 'bouee' || o.type === 'ilot') && Math.abs(o.d) > o.largeur / 2) l.push(`${o.type} à ${Math.round(o.s)} m hors de l'eau`);
    }
    // Au départ et à chaque point de passage, le radeau qui revient n'est jamais touché, quel que soit le moment.
    for (const s of [c.depart, ...c.points]) {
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

  // Faisables : un pilote automatique seul arrive au bout de chacun (jusqu'à 3 essais, départs différents).
  const outil = fileURLToPath(new URL('../outils/parcours-radeaux.mjs', import.meta.url));
  const course1 = (id, g) => new Promise((ok) => { let o = ''; const x = spawn(process.execPath, [outil, '--une', id, String(g), '1'], { stdio: ['ignore', 'pipe', 'inherit'] }); x.stdout.on('data', (d) => { o += d; }); x.on('close', () => ok(JSON.parse(o))); });
  const essais = await Promise.all(PARCOURS.map(async (p) => { let r = null; for (let g = 1; g <= 3 && !(r && r.temps); g++) r = await course1(p.id, g); return r; }));
  for (const [i, p] of PARCOURS.entries()) {
    const r = essais[i];
    check(r.temps > 30 && r.temps < 300, `${p.nom} : le pilote arrive au bout (${r.temps ? r.temps.toFixed(0) : '?'} s, ${r.morts} éclatements)`, r);
  }

  // Choix : « hasard » jamais deux fois de suite le même, id inconnu = le parcours d'origine (ancienne sauvegarde).
  let suite = 0; const vus = new Set(); let avant = null;
  for (let i = 0; i < 300; i++) { const x = auHasard(avant); if (x === avant) suite++; vus.add(x); avant = x; }
  check(!suite && vus.size === 5, 'au hasard : tous les parcours sortent, jamais deux fois de suite le même', [suite, [...vus]]);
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
  const vieux = paquetMonde(w, 0); delete vieux.p;
  const L2 = lecteurMonde(); L2.recevoir(vieux, 1);
  check(L2.monde(1).parcours === PARCOURS_DEFAUT, 'paquet d\'une ancienne version : le parcours d\'origine');
  check(avancee({ fin: null, s: c.arrivee }, c) === 1 && avancee({ fin: null, s: c.depart }, c) === 0, 'barre d\'avancée : du départ à l\'arrivée de CE parcours');
});
