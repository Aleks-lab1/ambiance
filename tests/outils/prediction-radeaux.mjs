// Outil de mesure (hors appli et hors run-all) : la prédiction du joueur de La course des radeaux (js/radeaux-core.js : predicteurRadeau).
// Un joueur qui n'est pas l'hôte, un faux réseau (retard et irrégularité par sens, débit des commandes et du flux), le VRAI moteur du
// jeu (pasRadeau, paquetMonde, lecteurMonde) et le VRAI prédicteur. Pour chaque partie on compare ce que le téléphone dessine de son
// radeau, avec et sans prédiction, à ce que le joueur a demandé (un monde « oracle » où ses commandes agissent tout de suite).
//   node tests/outils/prediction-radeaux.mjs            → le tableau (comme dans docs/prediction/ETUDE.md)
// Importé par tests/unit/prediction-radeaux.test.mjs (même simulation, avec des seuils).
import { creerMonde, pasRadeau, paquetMonde, lecteurMonde, predicteurRadeau, REGLAGES } from '../../js/radeaux-core.js';

const DT = REGLAGES.pas;
export const RESEAUX = {
  'direct très bon (≈ 25 ms par sens)': { base: 0.020, exp: 0.008, ecart: 0.025, flux: 0.05 },
  'direct sur mobile (≈ 55 ms par sens)': { base: 0.045, exp: 0.020, ecart: 0.025, flux: 0.05 },
  'relais (≈ 170 ms par sens)': { base: 0.130, exp: 0.060, ecart: 0.09, flux: 0.10 },
  'relais chargé (flux 1/7 s)': { base: 0.130, exp: 0.060, ecart: 0.09, flux: 1 / 7 },
};
const PHONE = 1000;   // l'horloge du téléphone n'est pas celle de l'hôte (seuls les écarts comptent)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Un joueur : glisse par à-coups lents, pète par périodes. Rend sa commande à l'instant T : { x, pete }. */
function faireJoueur(rnd, duree) {
  const seg = []; let t = 0, x = 0;
  while (t < duree + 3) {
    const l = 0.3 + rnd() * 1.2;
    x = rnd() < 0.3 ? 0 : clamp(x + (rnd() - 0.5) * 1.6, -1, 1);
    seg.push({ t, x, pete: rnd() < 0.65 }); t += l;
  }
  return (T) => { let lo = 0, hi = seg.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (seg[mid].t <= T) lo = mid; else hi = mid - 1; } return seg[lo]; };
}

/**
 * Une partie simulée. opts : { reseau, equipe (['A'] seul, ['A','B'] avec un coéquipier), graine, duree }.
 * Renvoie, image par image, l'écart à ce que le joueur a demandé (`sans` : ce que dessinait le lecteur, `avec` : ce que dessine
 * le téléphone avec la prédiction), le recalage en cours (`bruit`), et le retard du temps des obstacles (`tSans`, `tAvec` :
 * temps affiché moins temps de l'hôte, en s ; positif = en avance).
 */
export function simuler({ reseau, equipe = ['A'], graine = 1, duree = 14 }) {
  let rs = graine;
  const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const expo = (m) => -Math.log(1 - rnd() * 0.999) * m;
  const wh = creerMonde([equipe]), wo = creerMonde([equipe]);
  wh.goAt = 0; wo.goAt = 0;
  rs = graine + 5;
  const humain = faireJoueur(rnd, duree), coequipier = faireJoueur(rnd, duree);
  const lH = wh.lanes[0], lO = wo.lanes[0];
  const owd = () => reseau.base + expo(reseau.exp);
  const lecteur = lecteurMonde(), pr = predicteurRadeau();
  pr.actif(true, PHONE);
  const versHote = [], versClient = [];
  let q = 0, envoyeT = -1, dernierEnvoye = '', attend = null, dernierKeep = 0, input = null, prochainFlux = 0;
  let n = 0, pressePrec = false, flux = 0;
  const sans = [], avec = [], bruit = [], tSans = [], tAvec = [], vus = [];
  const hist = [[lH.x, lH.z]];   // où était la ligne de l'hôte à chaque pas (temps du monde = indice × DT)
  let fin = duree;
  for (let T = 0; T < duree; T += DT) {
    const s = humain(T), c2 = coequipier(T);
    // Le téléphone envoie ses commandes comme radeaux.js : à chaque changement (au plus une toutes les `ecart` s), et chaque seconde.
    if (s.pete && !pressePrec) n++;
    pressePrec = s.pete;
    const cle = `${s.x.toFixed(2)},${s.pete},${n}`;
    if ((cle !== dernierEnvoye || ((s.pete || s.x) && T - dernierKeep >= 1)) && attend == null) attend = T - envoyeT >= reseau.ecart ? T : envoyeT + reseau.ecart;
    if (attend != null && T >= attend) {
      attend = null; envoyeT = T; dernierKeep = T; dernierEnvoye = cle; q++;
      pr.commande(s.x, s.pete, n, q, T + PHONE);
      versHote.push({ at: T + owd(), m: { q, x: s.x, p: s.pete, n } });
    }
    // L'hôte : reçoit les commandes (le plus récent gagne), fait avancer son monde.
    versHote.sort((a, b) => a.at - b.at);
    while (versHote.length && versHote[0].at <= T) { const { m } = versHote.shift(); if (!input || m.q > input.q) input = { x: m.x, p: m.p, n: Math.max(m.n, input ? input.n : 0), at: wh.t, q: m.q }; }
    const CO = { x: 0, pete: false, appuis: 0 };
    const cmdH = (pid) => {
      if (pid === 'A') { if (!input || wh.t - input.at >= REGLAGES.stale) return CO; CO.x = input.x; CO.pete = input.p; CO.appuis = input.n; return CO; }
      CO.x = c2.x; CO.pete = c2.pete; CO.appuis = 0; return CO;
    };
    const cmdO = (pid) => (pid === 'A' ? { x: s.x, pete: s.pete, appuis: n } : { x: c2.x, pete: c2.pete, appuis: 0 });
    pasRadeau(wh, lH, DT, cmdH, true); wh.t += DT;
    pasRadeau(wo, lO, DT, cmdO, true); wo.t += DT;
    hist.push([lH.x, lH.z]);
    if (lH.boom || lO.boom) { fin = T; break; }
    if (wh.t >= prochainFlux) {   // le flux du monde, avec l'accusé de réception (dernière commande reçue, depuis quand)
      prochainFlux = wh.t + reseau.flux; flux++;
      versClient.push({ at: T + owd(), m: JSON.parse(JSON.stringify(paquetMonde(wh, 0))), a: input ? { q: input.q, d: Math.round((wh.t - input.at) * 1000) / 1000 } : null });
    }
    // Le téléphone vit à la FIN du pas (T + DT), comme l'oracle qui vient d'avancer.
    const Tc = T + DT + PHONE;
    versClient.sort((a, b) => a.at - b.at);
    while (versClient.length && versClient[0].at <= T + DT) {
      const { m, a } = versClient.shift();
      lecteur.recevoir(m, Tc);
      pr.recevoir({ m, k: 0, i: 0, a, until: 0 }, Tc);
    }
    pr.avancer(Tc);
    if (T > 2) {
      const w0 = lecteur.monde(Tc), d0 = w0 && w0.lanes[0], dl = pr.ligne(Tc);
      if (d0 && !d0.bref) {
        sans.push(Math.hypot(d0.x - lO.x, d0.z - lO.z));
        const aff = dl || d0;   // sans réponse utile de l'hôte, le téléphone dessine le lecteur (comme avant)
        avec.push(Math.hypot(aff.x - lO.x, aff.z - lO.z));
        tSans.push(w0.t - wh.t);
        tAvec.push((dl ? pr.temps() : w0.t) - wh.t);
        // La prévision : le radeau dessiné devrait être là où l'hôte sera au temps du monde annoncé (vérifié à la fin).
        vus.push({ t: dl ? pr.temps() : w0.t, x: aff.x, z: aff.z });
      }
      bruit.push(pr.etat().off);
    }
  }
  const prevision = [];
  for (const v of vus) { const i = Math.round(v.t / DT); if (i >= 0 && i < hist.length) prevision.push(Math.hypot(hist[i][0] - v.x, hist[i][1] - v.z)); }
  return { sans, avec, bruit, tSans, tAvec, prevision, fin, mort: fin < duree, etat: pr.etat(), flux };
}

const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))] || 0; };
const moy = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** Plusieurs parties : { sans: { moy, med, p95 }, avec: { moy, med, p95 }, prevision: { moy, p95 }, bruitP95, sauts (par minute), recalages, morts, tSans, tAvec }. */
export function mesurer({ reseau, equipe = ['A'], graines = 14, duree = 14 }) {
  const S = [], A = [], B = [], TS = [], TA = [], PV = []; let sauts = 0, tps = 0, rec = 0, morts = 0;
  for (let g = 1; g <= graines; g++) {
    const r = simuler({ reseau, equipe, graine: g * 131, duree });
    S.push(...r.sans); A.push(...r.avec); B.push(...r.bruit); TS.push(...r.tSans); TA.push(...r.tAvec); PV.push(...r.prevision);
    sauts += r.etat.sauts; rec += r.etat.recalages; tps += Math.max(0, r.fin - 2); if (r.mort) morts++;
  }
  return { sans: { moy: moy(S), med: pct(S, 0.5), p95: pct(S, 0.95) }, avec: { moy: moy(A), med: pct(A, 0.5), p95: pct(A, 0.95) }, prevision: { moy: moy(PV), p95: pct(PV, 0.95) }, bruitP95: pct(B, 0.95), sauts: sauts / Math.max(1, tps) * 60, recalages: rec, morts, parties: graines, tSans: moy(TS), tAvec: moy(TA) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [titre, equipe] of [['radeau seul', ['A']], ['radeau à 2 (le coéquipier est inconnu du téléphone, sauf par les paquets)', ['A', 'B']]]) {
    console.log(`\n=== ${titre} ===`);
    for (const [nom, reseau] of Object.entries(RESEAUX)) {
      const r = mesurer({ reseau, equipe });
      console.log(`${nom} (parties finies par un éclatement : ${r.morts}/${r.parties})\n   sans prédiction : écart à ce que le joueur a demandé : médiane ${r.sans.med.toFixed(2)} m · moyenne ${r.sans.moy.toFixed(2)} m · p95 ${r.sans.p95.toFixed(2)} m · obstacles dessinés ${(r.tSans * 1000).toFixed(0)} ms par rapport à l'hôte`
        + `\n   avec prédiction : écart à ce que le joueur a demandé : médiane ${r.avec.med.toFixed(2)} m · moyenne ${r.avec.moy.toFixed(2)} m · p95 ${r.avec.p95.toFixed(2)} m · obstacles ${(r.tAvec * 1000).toFixed(0)} ms par rapport à l'hôte`
        + `\n                     prévision (écart à l'état que l'hôte aura au temps annoncé) : moyenne ${r.prevision.moy.toFixed(2)} m · p95 ${r.prevision.p95.toFixed(2)} m · recalage en cours p95 ${r.bruitP95.toFixed(2)} m · sauts secs ${r.sauts.toFixed(2)}/min`);
    }
  }
}
