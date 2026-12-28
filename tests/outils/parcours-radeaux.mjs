// Outil de mesure (hors appli et hors run-all) : les parcours de La course des radeaux (js/radeaux-parcours.js), essayés par un pilote
// automatique seul sur son radeau, avec le VRAI moteur (pasRadeau). À relancer après tout changement d'un parcours.
//   node tests/outils/parcours-radeaux.mjs [id…] [--graines 4] [--ou]     (--ou : où le radeau éclate)
// Deux pilotes : « habile » (voit 1,9 s devant lui, corrige 6 fois par seconde) et « maladroit » (corrige 3 fois par seconde, avec du retard
// et des directions à peu près). Ce ne sont PAS de vrais joueurs : ils servent à comparer les parcours entre eux et à voir qu'aucun
// n'est infaisable. Importé par tests/unit/radeaux-parcours.test.mjs.
import { creerMonde, pasRadeau, course, formes, REGLAGES } from '../../js/radeaux-core.js';
import { PARCOURS } from '../../js/radeaux-parcours.js';

const DT = REGLAGES.pas, TOUR = Math.PI * 2;
const ecart = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI;
const copier = (l) => ({ ...l, joueurs: l.joueurs.map((j) => ({ ...j })) });

/** Commande pour pousser le radeau dans la direction `cap` du monde (null = ne pas péter) : le hippo va se mettre en face. */
function viser(l, cap, o) {
  const j = l.joueurs[0];
  o.appuis = 0;
  if (cap == null) { o.x = 0; o.pete = false; return o; }
  const e = ecart(cap - l.a + Math.PI - j.angle);
  o.x = Math.abs(e) < 0.03 ? 0 : Math.max(-1, Math.min(1, e * 5));
  o.pete = Math.abs(e) < 0.45;
  return o;
}

const LIGNES = new Map();
/**
 * La bonne trajectoire autour des obstacles qui ne bougent pas (ce qu'un joueur voit venir) : pour chaque mètre, le décalage à viser.
 * Une croix compte comme un gros rond s'il reste de la place à côté ; ce qui s'ouvre, se ferme ou va et vient est laissé au pilote.
 */
function trajectoire(id) {
  if (LIGNES.has(id)) return LIGNES.get(id);
  const c = course(id), n = Math.floor(c.longueur), E = 0.25, D = 24, ronds = [], P = {}, Q = {};
  for (const o of c.obstacles) {
    if (o.type === 'bouee' || o.type === 'rouleaux' || o.type === 'ilot') formes(o, 0, (type, ax, az, bx, bz, r, tue) => {
      const m = tue ? 1.87 : 1.6;
      if (type === 'c') ronds.push([ax, az, r + m]);
      else for (const f of [0, 0.5, 1]) ronds.push([ax + (bx - ax) * f, az + (bz - az) * f, r + m]);
    });
    else if (o.type === 'croix') ronds.push([o.x, o.z, 5.6]);
    else if (o.type === 'champi') ronds.push([o.x, o.z, o.r + 1.6]);
    else if (o.type === 'tourbillon') ronds.push([o.x, o.z, o.coeur ? 3.2 : 1.5]);
    else if (o.type === 'portail' && o.vers < o.s) ronds.push([o.x, o.z, o.r + 0.4]);
  }
  const INF = 1e9, cout = [], de = [];
  for (let s = 0; s <= n; s++) {
    const p = c.chemin.a(s, 0, P), lim = p.largeur / 2 - 1.6, k = new Float64Array(2 * D + 1).fill(INF), v = new Int16Array(2 * D + 1);
    for (let i = -D; i <= D; i++) {
      const d = i * E, bord = lim - Math.abs(d - p.dc);
      if (bord < 0) continue;
      const q = c.chemin.a(s, d, Q);
      let x = Math.abs(d - p.dc) * 0.05 + Math.max(0, 0.5 - bord) * 0.6;
      for (const r of ronds) { const e = Math.hypot(q.x - r[0], q.z - r[1]) - r[2]; if (e < 0.7) x += (0.7 - e) * 3 + (e < 0 ? 30 : 0); }
      if (!s) { k[i + D] = x; continue; }
      let m = INF;
      for (let j = Math.max(-D, i - 3); j <= Math.min(D, i + 3); j++) { const y = cout[s - 1][j + D] + (i - j) * (i - j) * 0.25; if (y < m) { m = y; v[i + D] = j + D; } }
      k[i + D] = m + x;
    }
    cout.push(k); de.push(v);
  }
  let i = cout[n].indexOf(Math.min(...cout[n]));
  const l = new Array(n + 1);
  for (let s = n; s >= 0; s--) { l[s] = (i - D) * E; i = de[s][i]; }
  LIGNES.set(id, l);
  return l;
}

const DIRS = [null, 0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.5, -2.5, Math.PI];
const SUITE = [null, 0, 1.2, -1.2, Math.PI], PF = DT * 3;

/** Cherche la meilleure poussée : essaie chaque direction (puis une seconde) dans une copie du monde. */
function chercher(w, l, c, horizon, vite) {
  const ligne = trajectoire(w.parcours);
  const P = {}, O = {};
  let mieux = -Infinity, choix = null;
  const wf = { t: 0, goAt: 0, parcours: w.parcours, lanes: [], ev: [], evn: 0 };
  const t1 = 0.55;
  for (const d1 of DIRS) for (const d2 of SUITE) {
    const m = copier(l);
    wf.t = w.t; wf.ev.length = 0;
    let mort = 0, loin = 0, n = 0;
    for (let t = 0; t < horizon; t += PF) {
      const d = t < t1 ? d1 : d2;
      c.chemin.a(m.s, 0, P);
      viser(m, d == null ? null : P.cap + d, O);
      pasRadeau(wf, m, PF, () => O, true); wf.t += PF;
      if (n++ % 4 === 3) { const q = ligne[Math.max(0, Math.min(ligne.length - 1, Math.round(m.s)))]; loin += Math.min(3, Math.abs((m.x - P.x) * P.nx + (m.z - P.z) * P.nz - q)); }
      if (m.boom) { mort = 1 + (horizon - t); break; }
      if (m.fin != null) break;
    }
    c.chemin.a(m.s, 0, P);
    // Avancer (pas trop vite), suivre la bonne trajectoire, garder de la jauge, ne pas éclater.
    const v = m.vx * P.tx + m.vz * P.tz, lat = (m.x - P.x) * P.nx + (m.z - P.z) * P.nz, vl = m.vx * P.nx + m.vz * P.nz;
    const but = ligne[Math.max(0, Math.min(ligne.length - 1, Math.round(m.s + v * 0.5)))];
    const note = Math.min(m.s - l.s, vite * horizon) - Math.max(0, v - vite) * 1.2 - Math.abs(lat + vl * 0.5 - but) * 1.2 - (loin * 4 / Math.max(1, n)) * 1.2 - m.joueurs[0].rouge * 0.4 - mort * 40 + (m.fin != null ? 20 : 0);
    if (note > mieux) { mieux = note; choix = d1; }
  }
  return choix;
}

/** Une course d'un pilote seul → { temps (s, null = pas arrivé), morts, ou: [s des éclatements], types } */
export function piloter(id, { graine = 1, habile = true, max = 600, essais = 40 } = {}) {
  let rs = graine * 7919 + 13;
  const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const c = course(id), w = creerMonde([['A']], id), l = w.lanes[0], P = {}, O = { x: 0, pete: false, appuis: 0 };
  w.t = 3.2 + rnd() * 20; w.goAt = w.t; l.retombe = -10; // moment de départ au hasard : les obstacles ne sont jamais au même endroit
  const t0 = w.t, ou = [], types = [];
  const rythme = habile ? 1 / 6 : 1 / 3, horizon = habile ? 1.9 : 1.5;
  let prochain = 0, dir = 0, attente = null, morts = 0, sMax = 0, tMax = w.t;
  while (w.t - t0 < max && l.fin == null && morts < essais) {
    if (w.t >= prochain && !l.boom) {
      prochain = w.t + rythme * (habile ? 1 : 0.7 + rnd() * 0.7);
      const cou = c.chemin.a(l.s, 0, P).courant * REGLAGES.eau.courant;
      if (l.s > sMax + 0.5 || l.s < sMax - 6) { sMax = l.s; tMax = w.t; }
      // Il attend depuis un moment devant un obstacle : il regarde plus loin et se lance plus vite.
      const lance = w.t - tMax > 5;
      let d = chercher(w, l, c, lance ? 3 : horizon, Math.max(lance ? 5 : habile ? 3.6 : 2.8, cou + 0.3));
      if (!habile && d != null) d += (rnd() + rnd() - 1) * 0.6;
      attente = { t: w.t + (habile ? 0 : 0.15), d };
    }
    if (attente && w.t >= attente.t) { dir = attente.d; attente = null; }
    c.chemin.a(l.s, 0, P);
    viser(l, dir == null ? null : P.cap + dir, O);
    pasRadeau(w, l, DT, () => O, true); w.t += DT;
    if (l.morts > morts) { morts = l.morts; ou.push(Math.round(l.s)); types.push(l.boom.type); }
  }
  return { temps: l.fin, morts, ou, types, s: l.s };
}

/** Plus petite distance (m) entre deux bouts du chenal qui ne se suivent pas, de berge à berge (< 0 : le chenal se croise). */
export function espace(id) {
  const c = course(id), pts = c.chemin.points.filter((p, i) => i % 3 === 0);
  let m = Infinity, ou = null;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], b = pts[j];
    if (b.s - a.s < 40) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z) - (a.largeur + b.largeur) / 2;
    if (d < m) { m = d; ou = [Math.round(a.s), Math.round(b.s)]; }
  }
  return { m, ou };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const { spawn } = await import('node:child_process');
  const { cpus } = await import('node:os');
  const args = process.argv.slice(2);
  if (args[0] === '--une') { const [, id, k, h] = args; console.log(JSON.stringify(piloter(id, { graine: +k, habile: h === '1' }))); process.exit(0); }
  const g = args.indexOf('--graines'), n = g >= 0 ? +args[g + 1] : 4, ids = PARCOURS.map((p) => p.id).filter((x) => !args.some((y) => PARCOURS.some((p) => p.id === y)) || args.includes(x));
  // Une course par processus, autant à la fois que de cœurs.
  const file = ids.flatMap((id) => [1, 0].flatMap((h) => Array.from({ length: n }, (_, k) => ({ id, h, k: k + 1 }))));
  const reste = file.slice();
  const suivre = async () => {
    for (let t = reste.shift(); t; t = reste.shift()) {
      t.r = await new Promise((ok) => { let o = ''; const p = spawn(process.execPath, [process.argv[1], '--une', t.id, String(t.k), String(t.h)], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { o += d; }); p.on('close', () => ok(JSON.parse(o))); });
    }
  };
  await Promise.all(Array.from({ length: cpus().length }, suivre));
  const med = (l) => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)];
  for (const id of ids) {
    const c = course(id), e = espace(id);
    console.log(`\n${c.nom} (${id}) : ${Math.round(c.arrivee - c.depart)} m, ${c.points.length} points, espace mini entre deux bouts du chenal ${e.m.toFixed(1)} m ${e.ou || ''}`);
    for (const h of [1, 0]) {
      const r = file.filter((t) => t.id === id && t.h === h).map((t) => t.r), ok = r.filter((x) => x.temps != null);
      console.log(`  ${h ? 'habile   ' : 'maladroit'} : ${ok.length}/${n} arrivés, temps médian ${ok.length ? med(ok.map((x) => x.temps)).toFixed(0) : '?'} s, éclatements ${(r.reduce((a, x) => a + x.morts, 0) / n).toFixed(1)} par course`);
      if (args.includes('--ou')) {
        const m = {};
        r.forEach((x) => x.ou.forEach((s, i) => { const k = c.S.findIndex((v, q) => s < (c.S[q + 1] ?? Infinity)), cle = `morceau ${k} ${x.types[i]}`; m[cle] = (m[cle] || 0) + 1; }));
        console.log('     ', JSON.stringify(m), r.filter((x) => x.temps == null).map((x) => Math.round(x.s)).join());
      }
    }
  }
}
