// Outil de mesure (hors appli et hors run-all) : la prédiction du joueur de La conquête (js/conquete-core.js : predicteur).
// Un joueur qui n'est pas l'hôte, un faux réseau (retard et irrégularité par sens, débit des commandes et du flux), le VRAI
// moteur du jeu (pas, positions, carteDistante) et le VRAI prédicteur. Pour chaque partie on compare ce que le téléphone dessine de
// son personnage, avec et sans prédiction, à ce que le joueur a demandé (un monde « oracle » où ses commandes agissent tout de suite).
//   node tests/outils/prediction.mjs            → le tableau (comme dans docs/prediction/ETUDE.md)
// Importé par tests/unit/prediction.test.mjs (même simulation, avec des seuils).
import { creerMonde, pas, REGLAGES, positions, carteDistante, carteEntiere, predicteur } from '../../js/conquete-core.js';

const DT = 1 / 60;
export const RESEAUX = {
  'direct très bon (≈ 25 ms par sens)': { base: 0.020, exp: 0.008, ecart: 0.03, flux: 0.05 },
  'direct sur mobile (≈ 55 ms par sens)': { base: 0.045, exp: 0.020, ecart: 0.03, flux: 0.05 },
  'relais (≈ 170 ms par sens)': { base: 0.130, exp: 0.060, ecart: 0.09, flux: 0.10 },
  'relais chargé (flux 1/7 s)': { base: 0.130, exp: 0.060, ecart: 0.09, flux: 1 / 7 },
};

/** Un joueur : `segments` = direction qui change toutes les 0,25 à 1 s, `pouce` = direction qui tourne en continu (le joystick d'un vrai pouce). */
function faireStick(rnd, duree, mode) {
  const seg = [];
  let t = 0, a = rnd() * 6.283;
  if (mode === 'pouce') {
    let om = 0;
    while (t < duree + 2) {
      const l = 0.04;
      if (Math.round(t / l) % 20 === 0) om = (rnd() - 0.5) * 6;
      a += om * l;
      seg.push({ t, x: Math.cos(a), y: Math.sin(a) }); t += l;
    }
  } else {
    while (t < duree + 2) {
      const l = 0.25 + rnd() * 0.75, lache = rnd() < 0.08;
      a += rnd() < 0.7 ? (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 1.1) : (rnd() - 0.5) * 0.5;
      const f = rnd() < 0.8 ? 1 : 0.5;
      seg.push({ t, x: lache ? 0 : Math.cos(a) * f, y: lache ? 0 : Math.sin(a) * f }); t += l;
    }
  }
  return (T) => { let lo = 0, hi = seg.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (seg[mid].t <= T) lo = mid; else hi = mid - 1; } return seg[lo]; };
}

/**
 * Une partie simulée. opts : { reseau, bots, graine, duree, mode ('segments' | 'pouce') }.
 * Renvoie, image par image, l'écart à ce que le joueur a demandé (`sans` : sans prédiction, `avec` : ce que dessine le téléphone avec) et le recalage en cours (`bruit`).
 */
export function simuler({ reseau, bots = 0, graine = 1, duree = 30, mode = 'segments' }) {
  let rs = graine;
  const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const expo = (m) => -Math.log(1 - rnd() * 0.999) * m;
  const persos = [{ pid: 'H', nom: 'Hugo', couleur: 'ciel' }];
  const monde = () => { rs = graine * 7 + 3; return creerMonde(persos, bots, { hasard: rnd, niveau: 'difficile' }); };
  const wh = monde(), wo = monde();   // hôte (commandes retardées) et oracle (commandes sans délai)
  rs = graine + 11;
  const stick = faireStick(rnd, duree, mode);
  const eH = wh.e[0], eO = wo.e[0];
  const owd = () => reseau.base + expo(reseau.exp);
  const distante = carteDistante();
  distante.recevoir({ full: carteEntiere(wh), W: wh.W, H: wh.H, b: wh.jv });
  const pr = predicteur();
  pr.actif(true, 0);
  const versHote = [], versClient = [];
  let q = 0, envoyeT = -1, dernierEnvoye = '', attend = null, dernierKeep = 0, input = null, prochainFlux = 0;
  const sans = [], avec = [], bruit = [];
  let fin = duree;
  for (let T = 0; T < duree; T += DT) {
    const s = stick(T);
    // Le téléphone envoie ses commandes comme conquete.js : à chaque changement (au plus une toutes les `ecart` s), et chaque seconde.
    const cle = `${s.x},${s.y}`;
    if ((cle !== dernierEnvoye || ((s.x || s.y) && T - dernierKeep >= 1)) && attend == null) attend = T - envoyeT >= reseau.ecart ? T : envoyeT + reseau.ecart;
    if (attend != null && T >= attend) {
      attend = null; envoyeT = T; dernierKeep = T; dernierEnvoye = cle; q++;
      pr.commande(s.x, s.y, q, T);
      versHote.push({ at: T + owd(), m: { q, x: s.x, y: s.y } });
    }
    // L'hôte : reçoit les commandes (le plus récent gagne), fait avancer son monde.
    versHote.sort((a, b) => a.at - b.at);
    while (versHote.length && versHote[0].at <= T) { const { m } = versHote.shift(); if (!input || m.q > input.q) input = { x: m.x, y: m.y, at: wh.t, q: m.q }; }
    pas(wh, DT, (e) => (e.pid === 'H' && input && wh.t - input.at <= REGLAGES.stale ? input : { x: 0, y: 0 }), true);
    pas(wo, DT, (e) => (e.pid === 'H' ? s : { x: 0, y: 0 }), true);
    if (!eH.vivant || !eO.vivant) { fin = T; break; }
    if (wh.t >= prochainFlux) {   // le flux de positions, avec l'accusé de réception (dernière commande reçue, depuis quand)
      prochainFlux = wh.t + reseau.flux;
      versClient.push({ at: T + owd(), m: { t: Math.round(wh.t * 1000) / 1000, v: wh.jv, e: positions(wh) }, a: input ? { q: input.q, d: Math.round((wh.t - input.at) * 1000) / 1000 } : null });
    }
    // Le téléphone vit à la FIN du pas (T + DT), comme l'oracle qui vient d'avancer.
    const Tc = T + DT;
    versClient.sort((a, b) => a.at - b.at);
    while (versClient.length && versClient[0].at <= Tc) {
      const { m, a } = versClient.shift();
      distante.positions(m, Tc);
      pr.recevoir({ m, k: 0, a, W: wh.W, H: wh.H }, Tc);
    }
    pr.avancer(Tc);
    if (T > 2) {
      const mondeD = distante.monde(Tc), d0 = mondeD ? mondeD.e.find((e) => e.k === 0) : null, p = pr.position();
      if (d0) {
        sans.push(Math.hypot(d0.x - eO.x, d0.y - eO.y));
        const aff = p || d0;   // sans réponse utile de l'hôte, le téléphone dessine le personnage reçu (comme avant)
        avec.push(Math.hypot(aff.x - eO.x, aff.y - eO.y));
      }
      bruit.push(pr.etat().off);
    }
  }
  return { sans, avec, bruit, fin, mort: fin < duree, etat: pr.etat() };
}

const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))] || 0; };
const moy = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** Plusieurs parties : { sans: { moy, p95 }, avec: { moy, p95 }, bruitP95, sauts (par minute), recalages, parties }. */
export function mesurer({ reseau, bots = 0, mode = 'segments', graines = 12, duree = 30 }) {
  const S = [], A = [], B = []; let sauts = 0, tps = 0, rec = 0;
  for (let g = 1; g <= graines; g++) {
    const r = simuler({ reseau, bots, graine: g * 97, duree, mode });
    S.push(...r.sans); A.push(...r.avec); B.push(...r.bruit); sauts += r.etat.sauts; rec += r.etat.recalages; tps += r.fin - 2;
  }
  return { sans: { moy: moy(S), p95: pct(S, 0.95) }, avec: { moy: moy(A), p95: pct(A, 0.95) }, bruitP95: pct(B, 0.95), sauts: sauts / tps * 60, recalages: rec, parties: graines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const V = REGLAGES.vitesse, CASE = Math.sqrt(3), ms = (u) => Math.round(u / V * 1000);
  for (const mode of ['segments', 'pouce']) for (const bots of [0, 3]) {
    console.log(`\n=== joueur « ${mode} », ${bots} robot(s) ===`);
    for (const [nom, reseau] of Object.entries(RESEAUX)) {
      const r = mesurer({ reseau, bots, mode });
      console.log(`${nom}\n   sans prédiction : écart moyen ${r.sans.moy.toFixed(2)} u (${(r.sans.moy / CASE).toFixed(1)} case, ≈ ${ms(r.sans.moy)} ms) · p95 ${r.sans.p95.toFixed(2)} u`
        + `\n   avec prédiction : écart moyen ${r.avec.moy.toFixed(2)} u (≈ ${ms(r.avec.moy)} ms) · p95 ${r.avec.p95.toFixed(2)} u · recalage en cours p95 ${r.bruitP95.toFixed(2)} u · sauts secs ${r.sauts.toFixed(2)}/min`);
    }
  }
}
