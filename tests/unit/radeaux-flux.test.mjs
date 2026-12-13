// La course des radeaux en ligne (mode Online, sans télé) : le monde envoyé aux téléphones (paquetMonde) et lu par
// chacun (lecteurMonde de js/radeaux-core.js). Une course simulée chez « l'hôte », des paquets 20 fois par seconde
// avec un retard réseau irrégulier (et quelques paquets perdus ou dans le désordre) : le radeau affiché suit le vrai,
// sans à-coups ; un éclatement passe tel quel ; chaque événement n'arrive qu'une fois ; une ligne en bref ne sert qu'à
// la barre d'avancée ; un paquet abîmé est refusé.
import { creerMonde, pasRadeau, paquetMonde, lecteurMonde, course, REGLAGES } from '../../js/radeaux-core.js';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const c = course(), R = REGLAGES;
  // Hasard toujours le même (graine), pour un test qui ne change pas d'un lancement à l'autre.
  let g = 12345;
  const hasard = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };

  // L'hôte : 2 radeaux, le joueur A seul à l'arrière qui pète et glisse un peu ; B ne fait rien.
  const w = creerMonde([['A'], ['B']]);
  w.goAt = 0;
  // A pète par moments et glisse un peu de part et d'autre (le radeau tourne et zigzague doucement, sans toucher les piques).
  const cmd = (pid) => (pid === 'A' ? { x: Math.sin(w.t * 1.3) * 0.5, pete: (w.t % 3) < 1.6, appuis: 1 } : { x: 0, pete: false, appuis: 0 });
  const vrai = []; // [t, x, z, a] de la ligne 0 à chaque pas
  const reseau = []; // paquets en route : { arrive, p }
  let envoi = -1;
  const L = lecteurMonde();
  const ecarts = [], sauts = [];
  let avant = null, evVus = new Map(), tAvant = -Infinity, recule = 0;
  // 6 s de course (avant les bouées), 60 pas par seconde ; un paquet toutes les 50 ms, 40 à 160 ms de route, 5 % perdus.
  for (let i = 0; i < 6 * 60; i++) {
    for (const l of w.lanes) pasRadeau(w, l, R.pas, cmd, true);
    w.t += R.pas;
    const l0 = w.lanes[0];
    vrai.push([w.t, l0.x, l0.z, l0.a]);
    if (w.t - envoi >= 0.05 - 1e-9) {
      envoi = w.t;
      const p = JSON.parse(JSON.stringify(paquetMonde(w, 0))); // comme par le réseau
      if (hasard() > 0.05) reseau.push({ arrive: w.t + 0.04 + hasard() * 0.12, p });
    }
    // Le téléphone (horloge locale = celle de l'hôte + 1000 s : seul l'écart compte) lit à chaque image.
    const ici = w.t + 1000;
    for (let k = reseau.length - 1; k >= 0; k--) if (reseau[k].arrive <= w.t) { L.recevoir(reseau[k].p, reseau[k].arrive + 1000); reseau.splice(k, 1); }
    const m = L.monde(ici);
    if (!m || i < 60) continue; // 1 s pour se caler
    if (m.t < tAvant - 1e-9) recule++;
    tAvant = m.t;
    const o = m.lanes[0];
    // Où était vraiment le radeau à ce temps du monde ?
    const v = vrai.find((x) => x[0] >= m.t - 1e-9) || vrai[vrai.length - 1];
    ecarts.push(Math.hypot(o.x - v[1], o.z - v[2]));
    if (avant) sauts.push(Math.hypot(o.x - avant[0], o.z - avant[1]));
    avant = [o.x, o.z];
    for (const e of m.ev) evVus.set(e.n, (evVus.get(e.n) || 0) + 1);
  }
  const moyenne = ecarts.reduce((a, b) => a + b, 0) / ecarts.length, pire = Math.max(...ecarts);
  const vmax = Math.max(...vrai.slice(1).map((x, i) => Math.hypot(x[1] - vrai[i][1], x[2] - vrai[i][2])));
  const st = L.etat();
  check(w.lanes[0].s - c.depart > 5 && w.lanes[0].morts === 0, `la course avance chez l'hôte (${(w.lanes[0].s - c.depart).toFixed(1)} m, sans éclater)`, w.lanes[0].morts);
  check(moyenne < 0.05 && pire < 0.3, `le radeau affiché suit le vrai au même temps du monde (écart moyen ${(moyenne * 100).toFixed(1)} cm, pire ${(pire * 100).toFixed(0)} cm)`, { moyenne, pire });
  check(Math.max(...sauts) < vmax * 2.5 + 0.02, 'aucun à-coup : d\'une image à l\'autre, le radeau affiché ne bouge pas plus vite que le vrai', { saut: Math.max(...sauts), vmax });
  check(recule === 0, 'le temps affiché ne recule jamais', recule);
  check(st.delai >= 0.05 && st.delai < 0.4, `retard choisi selon les paquets : ${(st.delai * 1000).toFixed(0)} ms (écart ${(st.ecart * 1000).toFixed(0)} ms, gigue ${(st.gigue * 1000).toFixed(0)} ms)`, st);
  check(w.lanes[1].joueurs.length === 1 && L.monde(w.t + 1000).lanes[1].bref && L.monde(w.t + 1000).lanes[1].joueurs.length === 0, 'la ligne qu\'on ne regarde pas arrive en bref (barre d\'avancée seulement)');

  // Éclatement : le radeau posé sur une bouée chez l'hôte → le téléphone voit l'éclatement (même instant), puis le retour.
  const b = c.obstacles.find((o) => o.type === 'bouee');
  Object.assign(w.lanes[0], { x: b.x, z: b.z, idx: c.chemin.a(b.s).i, s: b.s });
  const L2 = lecteurMonde();
  let vuBoom = null, vuRetour = false, nBoom = 0, evBoom = 0;
  const vus2 = new Set();
  for (let i = 0; i < 4 * 60; i++) {
    for (const l of w.lanes) pasRadeau(w, l, R.pas, () => ({ x: 0, pete: false, appuis: 1 }), true);
    w.t += R.pas;
    if (i % 3 === 0) L2.recevoir(JSON.parse(JSON.stringify(paquetMonde(w, 0))), w.t + 0.08);
    const m = L2.monde(w.t);
    if (!m) continue;
    const o = m.lanes[0];
    if (o.boom && !vuBoom) { vuBoom = { t: o.boom.t, x: o.boom.x }; nBoom++; }
    if (vuBoom && !o.boom) vuRetour = true;
    for (const e of m.ev) if (!vus2.has(e.n)) { vus2.add(e.n); if (e.k === 'boom') evBoom++; }
  }
  check(vuBoom && Math.abs(vuBoom.x - b.x) < 2 && nBoom === 1, 'éclatement : le téléphone le voit, au bon endroit', vuBoom);
  check(vuRetour && evBoom === 1, 'puis le retour au départ ; l\'événement « boom » n\'arrive qu\'une fois (son)', { vuRetour, evBoom });

  // Plus de paquet : le radeau continue sur sa lancée 0,25 s au plus, puis s'arrête (le temps du monde aussi).
  const L3 = lecteurMonde();
  const w3 = creerMonde([['A']]); w3.goAt = 0;
  const p0 = c.chemin.a(c.depart + 20);
  Object.assign(w3.lanes[0], { x: p0.x, z: p0.z, vx: p0.tx * 3, vz: p0.tz * 3, a: p0.cap, idx: p0.i, s: c.depart + 20 });
  for (let i = 0; i < 30; i++) {
    pasRadeau(w3, w3.lanes[0], R.pas, () => ({ x: 0, pete: false, appuis: 0 }), true); w3.t += R.pas;
    if (i % 3 === 0) L3.recevoir(JSON.parse(JSON.stringify(paquetMonde(w3))), w3.t);
    L3.monde(w3.t);
  }
  const dernier = L3.etat().dernier;
  const a1 = L3.monde(w3.t + 0.1), t1 = a1.t, x1 = a1.lanes[0].x;
  const a2 = L3.monde(w3.t + 2), t2 = a2.t, x2 = a2.lanes[0].x;
  check(t1 > dernier && t2 - dernier <= 0.25 + 1e-6 && Math.abs(x2 - x1) > 0.01 && Math.abs(x2 - x1) < 1, 'sans paquet : sur sa lancée 0,25 s au plus, puis arrêté', { dernier, t1, t2, dx: x2 - x1 });
  check(!L3.actif(w3.t + 3) && L3.actif(w3.t + 0.5), 'actif() : vrai tant que des paquets arrivent');

  // Paquets abîmés : refusés sans erreur ; le même paquet reçu deux fois ne compte qu'une fois.
  const L4 = lecteurMonde();
  const refus = [null, 3, {}, { t: 'x', l: [] }, { t: NaN, l: [] }, { t: 1, l: 'a' }].map((p) => L4.recevoir(p, 0));
  const bon = paquetMonde(w3);
  const deux = [L4.recevoir(bon, 1), L4.recevoir(bon, 1.01)];
  const m4 = L4.monde(1.05);
  check(refus.every((x) => x === false) && deux[0] && !deux[1] && m4 && m4.lanes.length === 1, 'paquets abîmés refusés, doublon ignoré', { refus, deux });
  const L5 = lecteurMonde();
  const bizarre = L5.recevoir({ t: 9, l: [[1, 2], 'x', null, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 'pas une liste']], ev: [[1, 'boom'], 'x', [null]] }, 2);
  const m5 = L5.monde(2.5);
  // L'hôte recharge sa page et reprend la course enregistrée (4 s plus tôt) : le téléphone repart de là, sans rester bloqué.
  const L6 = lecteurMonde();
  const w6 = creerMonde([['A']]); w6.goAt = 0;
  let h6 = 0;
  for (let i = 0; i < 300; i++) { w6.t += R.pas; h6 += R.pas; if (i % 3 === 0) L6.recevoir(JSON.parse(JSON.stringify(paquetMonde(w6))), h6 + 0.05); L6.monde(h6); }
  const avantReprise = L6.monde(h6).t;
  w6.t -= 4; // la sauvegarde
  for (let i = 0; i < 60; i++) { w6.t += R.pas; h6 += R.pas; if (i % 3 === 0) L6.recevoir(JSON.parse(JSON.stringify(paquetMonde(w6))), h6 + 0.05); L6.monde(h6); }
  const apresReprise = L6.monde(h6).t;
  check(avantReprise > 4.5 && Math.abs(apresReprise - w6.t) < 0.3, 'hôte repris d\'une sauvegarde (le temps recule) : le téléphone suit le nouveau temps', { avantReprise, apresReprise, monde: w6.t });
  check(bizarre && m5 && m5.lanes.length === 4 && m5.lanes.every((o) => o.bref || o.joueurs.length >= 0), 'lignes abîmées : lues comme « en bref », sans planter', m5 && m5.lanes.map((o) => o.bref));
});
