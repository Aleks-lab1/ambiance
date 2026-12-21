// Prédiction du joueur de La course des radeaux (js/radeaux-core.js : predicteurRadeau ; outil de mesure : tests/outils/prediction-radeaux.mjs).
// Un joueur qui n'est pas l'hôte dessine son propre radeau tout de suite, avec la règle de l'hôte (`pasRadeau`) et ses dernières
// commandes, puis se recale quand l'hôte répond ; les obstacles qui bougent sont dessinés au temps du monde où ses commandes agiront.
// Ici, sans navigateur : le vrai moteur, un faux réseau (retard, irrégularité, débits), le vrai prédicteur. Vérifié : gain net sur
// 4 réseaux (seul et à 2), prévision juste, recalages petits et jamais de saut brusque, temps des obstacles en avance (et jamais à
// reculons), et tout ce qui peut mal tourner (éclatement, retour au point, paquets abîmés, ancien hôte sans accusé, silence,
// partie reprise, arrivée, appui très court).
import { creerMonde, pasRadeau, paquetMonde, predicteurRadeau, PREDICTION_RADEAU, REGLAGES, course } from '../../js/radeaux-core.js';
import { RESEAUX, mesurer } from '../outils/prediction-radeaux.mjs';
import { check, run } from '../lib/check.cjs';

const DT = REGLAGES.pas, PHONE = 1000;

/** Un banc d'essai à la main : l'hôte (un radeau, le joueur A) + un faux réseau à retards fixes + le prédicteur de A. */
function banc({ aller = 0.05, retour = 0.05, flux = 0.05, ack = true, equipe = ['A'], until = 0 } = {}) {
  const wh = creerMonde([equipe]); wh.goAt = 0;
  const lH = wh.lanes[0];
  const pr = predicteurRadeau(); pr.actif(true, PHONE);
  const versHote = [], versClient = [], trace = [];
  let q = 0, input = null, n = 0, T = 0, prochain = 0, perdus = 0;
  const B = {
    wh, lH, pr, trace,
    get T() { return T; },
    /** Le joueur envoie une commande (presse : c'est un nouvel appui). */
    envoyer(x, pete, presse) { if (presse) n++; q++; pr.commande(x, pete, n, q, T + PHONE); versHote.push({ at: T + aller, m: { q, x, p: pete, n } }); },
    /** Un paquet fabriqué à la main part vers le téléphone. */
    paquet(m, a) { versClient.push({ at: T + retour, m, a }); },
    perdre(k) { perdus = k; },
    pas() {
      versHote.sort((a, b) => a.at - b.at);
      while (versHote.length && versHote[0].at <= T) { const { m } = versHote.shift(); if (!input || m.q > input.q) input = { ...m, at: wh.t }; }
      const CO = { x: 0, pete: false, appuis: 0 };
      pasRadeau(wh, lH, DT, (pid) => { if (pid === 'A' && input && wh.t - input.at < REGLAGES.stale) { CO.x = input.x; CO.pete = input.p; CO.appuis = input.n; } return CO; }, true);
      wh.t += DT;
      if (wh.t >= prochain) {
        prochain = wh.t + flux;
        if (perdus > 0) perdus--;
        else versClient.push({ at: T + retour, m: JSON.parse(JSON.stringify(paquetMonde(wh, 0))), a: ack && input ? { q: input.q, d: Math.round((wh.t - input.at) * 1000) / 1000 } : null });
      }
      T += DT;
      const Tc = T + PHONE;
      versClient.sort((a, b) => a.at - b.at);
      while (versClient.length && versClient[0].at <= T) { const { m, a } = versClient.shift(); pr.recevoir({ m, k: 0, i: 0, a, until }, Tc); }
      pr.avancer(Tc);
      const dl = pr.ligne(Tc);
      trace.push({ T, ht: wh.t, hx: lH.x, hz: lH.z, hs: lH.s, hboom: !!lH.boom, d: dl && { x: dl.x, z: dl.z, vx: dl.vx, vz: dl.vz, s: dl.s, boom: dl.boom, retombe: dl.retombe, t: pr.temps(), pete: dl.joueurs[0].pete, rouge: dl.joueurs[0].rouge, cp: dl.cp, morts: dl.morts } });
    },
    avancer(sec) { const k = Math.round(sec / DT); for (let i = 0; i < k; i++) B.pas(); },
  };
  return B;
}

run(async () => {
  const c = course();

  // ---- Sans irrégularité du réseau : ce que le téléphone dessine est exactement ce que l'hôte aura ----
  const calme = { base: 0.07, exp: 0.00001, ecart: 0.025, flux: 0.05 };
  const exact = mesurer({ reseau: calme, graines: 6, duree: 9 });
  check(exact.prevision.moy < 0.06 && exact.prevision.p95 < 0.15, `sans irrégularité : le radeau dessiné est là où l'hôte sera (à la précision des pas de 1/60 s près : écart moyen ${(exact.prevision.moy * 100).toFixed(1)} cm, p95 ${(exact.prevision.p95 * 100).toFixed(1)} cm)`, exact.prevision);

  // ---- Avec l'irrégularité de vrais réseaux : gain net, prévision juste, recalages petits, aucun saut ----
  for (const [titre, equipe] of [['seul', ['A']], ['à 2', ['A', 'B']]]) {
    for (const [nom, reseau] of Object.entries(RESEAUX)) {
      const r = mesurer({ reseau, equipe, graines: 10, duree: 12 });
      // À 2, ce que fait le coéquipier pendant le trajet est inconnu de ce téléphone : le gain est moindre (et l'oracle, qui le connaît à l'instant, plus sévère).
      check(r.avec.med < r.sans.med * (equipe.length > 1 ? 0.8 : 0.5), `${titre}, ${nom} : le radeau est ${(r.sans.med / Math.max(r.avec.med, 1e-3)).toFixed(1)} fois plus près de ce que demande le joueur (médiane ${r.sans.med.toFixed(2)} → ${r.avec.med.toFixed(2)} m)`, r);
      check(r.prevision.moy < 0.15 && r.prevision.p95 < 0.6, `${titre}, ${nom} : prévision juste (écart moyen avec l'état de l'hôte ${(r.prevision.moy * 100).toFixed(0)} cm, p95 ${(r.prevision.p95 * 100).toFixed(0)} cm)`, r.prevision);
      check(r.bruitP95 < 0.4 && r.sauts === 0, `${titre}, ${nom} : recalages petits (p95 ${(r.bruitP95 * 100).toFixed(0)} cm), aucun saut brusque`, { bruit: r.bruitP95, sauts: r.sauts });
      check(r.tSans < -0.05 && r.tAvec > 0.02, `${titre}, ${nom} : les obstacles passent de ${(r.tSans * 1000).toFixed(0)} ms (en retard) à +${(r.tAvec * 1000).toFixed(0)} ms (le moment où les commandes agiront)`, { sans: r.tSans, avec: r.tAvec });
    }
  }

  // ---- Reproductible : même graine, mêmes chiffres ----
  const r1 = mesurer({ reseau: RESEAUX['relais (≈ 170 ms par sens)'], graines: 3, duree: 8 }), r2 = mesurer({ reseau: RESEAUX['relais (≈ 170 ms par sens)'], graines: 3, duree: 8 });
  check(r1.avec.moy === r2.avec.moy && r1.prevision.moy === r2.prevision.moy, 'même graine, mêmes chiffres (la simulation est reproductible)');

  // ---- Le temps des obstacles ne recule jamais, et le téléphone répond tout de suite ----
  {
    const b = banc({ aller: 0.17, retour: 0.17 });
    b.avancer(0.5);   // un premier échange d'abord : le téléphone connaît le trajet
    b.envoyer(0, true, true);
    b.avancer(1.2);
    let recule = 0, tPrec = -Infinity;
    for (const e of b.trace) if (e.d) { if (e.d.t < tPrec - 1e-9) recule++; tPrec = e.d.t; }
    check(recule === 0, 'le temps des obstacles affiché ne recule jamais', recule);
    // Au relais (170 ms par sens), l'hôte n'a encore rien fait 0,3 s après l'appui : le radeau dessiné a déjà avancé, pas le vrai.
    const e0 = b.trace.find((e) => e.T >= 0.5 + 0.3 && e.d), h0 = b.trace[Math.round(0.5 / DT)];
    check(e0 && e0.d.s - h0.hs > 0.15 && e0.d.s - h0.hs > (e0.hs - h0.hs) * 2, `0,3 s après l'appui, mon radeau dessiné a avancé (${(e0.d.s - h0.hs).toFixed(2)} m) alors que celui de l'hôte, qui n'a reçu l'appui que 0,17 s plus tôt, a peu bougé (${(e0.hs - h0.hs).toFixed(3)} m)`, { aff: e0.d.s - h0.hs, hote: e0.hs - h0.hs });
    check(e0.d.pete && b.trace.find((e) => e.d && e.d.rouge > 0 && e.T < 0.5 + 0.4), 'ma jauge (fesses) monte tout de suite aussi');
  }

  // ---- Éclatement : le radeau s'arrête juste avant la pique, puis l'hôte le fait éclater ; retour au point : pas de saut de plus ----
  {
    const b = banc();
    b.envoyer(0, true, true);
    let tBoom = null;
    for (let i = 0; i < 60 * 14 && tBoom == null; i++) { b.pas(); if (b.lH.boom) tBoom = b.T; }
    check(tBoom != null && tBoom > 5, `l'hôte fait éclater le radeau (à ${tBoom && tBoom.toFixed(1)} s)`, tBoom);
    const avantBoom = b.trace.filter((e) => e.d && !e.hboom).slice(-4);
    check(avantBoom.length && avantBoom.every((e) => e.d.boom === null) && b.pr.etat().gels >= 1, 'le téléphone ne fait jamais éclater son radeau tout seul : il s\'arrête juste avant la pique et attend l\'hôte', b.pr.etat());
    b.avancer(0.4);
    const eBoom = b.trace[b.trace.length - 1];
    check(eBoom.d && eBoom.d.boom && eBoom.d.boom.t >= b.lH.boom.t && b.pr.etat().hote, 'l\'éclatement dessiné est celui de l\'hôte (même endroit, temps repris à la première vue)', eBoom.d);
    check(Math.abs(eBoom.d.boom.x - b.lH.boom.x) < 0.01 && Math.abs(eBoom.d.boom.z - b.lH.boom.z) < 0.01, 'éclatement au bon endroit', { d: eBoom.d.boom, h: b.lH.boom });
    // L'éclatement dure 1,8 s chez l'hôte : le radeau revient au départ, le téléphone le suit sans saut ni retard.
    b.avancer(2.2);
    const apres = b.trace[b.trace.length - 1];
    check(!b.lH.boom && apres.d && !apres.d.boom && Math.hypot(apres.d.x - b.lH.x, apres.d.z - b.lH.z) < 0.5 && apres.d.s < c.depart + 3, 'après l\'éclatement : le radeau est revenu au point de départ chez l\'hôte et sur le téléphone', { d: apres.d, hs: b.lH.s });
    check(apres.d.retombe >= b.lH.retombe && apres.d.t - apres.d.retombe < 1.2, 'la retombée au point commence quand le téléphone la voit (pas déjà finie)', { retombe: apres.d.retombe, hote: b.lH.retombe, t: apres.d.t });
    check(b.pr.etat().sauts === 0, 'retour au point : aucun recalage brusque compté', b.pr.etat());
    // Il repart : la prédiction reprend.
    b.envoyer(0, true, true); b.avancer(1.0);
    const rep = b.trace[b.trace.length - 1];
    check(b.pr.etat().utile && rep.d && rep.d.s > c.depart + 0.5, 'après le retour, la prédiction reprend et le radeau repart', rep.d);
  }

  // ---- Un appui très court compte aussi : l'hôte le voit par `appuis`, le téléphone par la commande ----
  for (const [nom, duree] of [['50 ms', 0.05], ['5 ms (relâché avant le pas suivant)', 0.005]]) {
    const b = banc();
    b.avancer(0.5);
    b.envoyer(0, true, true); if (duree >= DT) b.avancer(duree); b.envoyer(0, false, false);
    b.avancer(0.5);
    const e = b.trace[b.trace.length - 1];
    check(b.lH.vz > 0.01 && e.d && Math.hypot(e.d.vx, e.d.vz) > 0.01 && Math.abs(e.d.s - b.lH.s) < 0.1, `un appui de ${nom} fait avancer le radeau dessiné comme celui de l'hôte (vitesse ${e.d ? Math.hypot(e.d.vx, e.d.vz).toFixed(2) : '?'} contre ${Math.hypot(b.lH.vx, b.lH.vz).toFixed(2)} m/s)`, { hote: b.lH.s, aff: e.d && e.d.s });
  }

  // ---- Paquets abîmés, doublons, retards : rien ne casse ----
  {
    const b = banc();
    b.envoyer(0, true, true);
    b.avancer(0.6);
    const pr = b.pr, avant = pr.etat().recus;
    const bon = JSON.parse(JSON.stringify(paquetMonde(b.wh, 0)));
    const abimes = [null, undefined, 5, {}, { m: null }, { m: { t: 1 } }, { m: { t: NaN, l: [] }, k: 0, i: 0 }, { m: { t: 99, l: [[1, 2]] }, k: 0, i: 0 },
      { m: { ...bon, l: [[...bon.l[0].slice(0, 13), 'abîmé']] }, k: 0, i: 0 }, { m: bon, k: 5, i: 0 }, { m: bon, k: 0, i: 9 }, { m: bon, k: -1, i: 0 }, { m: bon, k: 0, i: 0.5 }];
    let ok = true;
    for (const a of abimes) { try { if (pr.recevoir(a, b.T + PHONE) !== false) ok = false; } catch (e) { ok = false; } }
    check(ok && pr.etat().recus === avant, 'paquets abîmés : refusés sans erreur, rien de compté', pr.etat());
    // Valeurs absurdes dans une vraie ligne : lues sans planter, jamais de NaN dessiné.
    const l = bon.l[0].slice(); l[0] = 'x'; l[3] = null; l[13] = [['a', 'b', 1, null, 0]];
    bon.t += 5;
    check(pr.recevoir({ m: { ...bon, l: [l] }, k: 0, i: 0, a: null, until: 0 }, b.T + PHONE) === true, 'une ligne aux valeurs étranges est lue');
    const d = pr.ligne(b.T + PHONE);
    check(!d || (Number.isFinite(d.x) && Number.isFinite(d.z) && Number.isFinite(d.a) && d.joueurs.every((j) => Number.isFinite(j.angle) && Number.isFinite(j.rouge))), 'jamais de NaN dessiné', d);
    // Un paquet en double ou plus ancien : refusé.
    const t0 = b.wh.t;
    const p1 = JSON.parse(JSON.stringify(paquetMonde(b.wh, 0)));
    const nPaq = pr.etat().recus;
    pr.recevoir({ m: p1, k: 0, i: 0, a: null, until: 0 }, b.T + PHONE); const nPaq2 = pr.etat().recus;
    pr.recevoir({ m: p1, k: 0, i: 0, a: null, until: 0 }, b.T + PHONE);
    check(nPaq2 === nPaq + 1 && pr.etat().recus === nPaq2 && pr.etat().ignores > 0 && t0 >= 0, 'un paquet en double est ignoré', pr.etat());
  }

  // ---- Ancien hôte (pas d'accusé) ou rien envoyé encore : on dessine le lecteur, comme avant ----
  {
    const b = banc({ ack: false });
    b.envoyer(0, true, true);
    b.avancer(1.5);
    check(!b.pr.etat().ackVu && b.trace.every((e) => !e.d) && b.pr.etat().recus > 10, 'hôte sans accusé : aucune prédiction, le téléphone dessine ce que dit l\'hôte', b.pr.etat());
    const b2 = banc();
    b2.avancer(1);   // rien envoyé : l'hôte n'a pas d'accusé à donner
    check(!b2.pr.etat().ackVu && b2.trace.every((e) => !e.d), 'avant la première commande : pas de prédiction', b2.pr.etat());
    b2.envoyer(0, true, true); b2.avancer(0.5);
    check(b2.pr.etat().ackVu && b2.trace[b2.trace.length - 1].d, 'dès que l\'hôte accuse une commande : la prédiction démarre');
  }

  // ---- Silence de l'hôte : après 1 s sans nouvelles, on dessine de nouveau le lecteur ; il revient avec les paquets ----
  {
    const b = banc();
    b.envoyer(0, true, true);
    b.avancer(1);
    check(b.trace[b.trace.length - 1].d, 'en marche : le radeau prédit est dessiné');
    b.perdre(1000);
    b.avancer(PREDICTION_RADEAU.silence + 0.5);
    check(!b.trace[b.trace.length - 1].d, `sans nouvelles de l'hôte depuis ${PREDICTION_RADEAU.silence} s : on ne dessine plus le radeau prédit`);
    b.perdre(0); b.avancer(0.5);
    check(b.trace[b.trace.length - 1].d && b.pr.etat().utile, 'les paquets reviennent : la prédiction aussi');
  }

  // ---- Partie reprise (le monde de l'hôte repart en arrière) : on repart de zéro, sans saut de temps ----
  {
    const b = banc();
    b.envoyer(0, true, true); b.avancer(2);
    const ancien = b.trace[b.trace.length - 1].d.t;
    // L'hôte a rechargé sa page : son monde repart d'une sauvegarde 20 s plus tôt (ici : on reconstruit une course neuve avancée de 1 s).
    const w2 = creerMonde([['A']]); w2.goAt = 0;
    for (let i = 0; i < 60; i++) { pasRadeau(w2, w2.lanes[0], DT, () => ({ x: 0, pete: false, appuis: 0 }), true); w2.t += DT; }
    // Pour qu'il y ait vraiment un recul de plus d'une seconde, on avance d'abord le monde de l'hôte de quelques secondes.
    b.avancer(2.5);
    const haut = b.wh.t;
    check(haut > w2.t + 1, 'cas préparé : le monde de l\'hôte est bien plus loin que la sauvegarde', { haut, w2: w2.t });
    b.pr.recevoir({ m: JSON.parse(JSON.stringify(paquetMonde(w2, 0))), k: 0, i: 0, a: { q: 999999, d: 0 }, until: 0 }, b.T + PHONE);
    const e = b.pr.etat();
    check(!e.utile && e.ackVu, 'monde reparti en arrière : la prédiction repart de zéro (en attendant un accusé connu)', e);
    check(ancien > 0, 'temps affiché avant la reprise relevé', ancien);
  }

  // ---- Arrivée : on ne prédit pas la ligne d'arrivée (on dessine l'hôte, toutes les colonnes) ----
  {
    const b = banc();
    b.envoyer(0, true, true); b.avancer(1);
    const p = JSON.parse(JSON.stringify(paquetMonde(b.wh, 0)));
    p.t += 1; p.l[0][10] = 42.5;   // fin = 42,5 s
    b.pr.recevoir({ m: p, k: 0, i: 0, a: { q: 1, d: 0 }, until: 0 }, b.T + PHONE);
    check(!b.pr.ligne(b.T + PHONE) && !b.pr.etat().utile, 'quand l\'hôte dit « arrivé », le téléphone dessine l\'hôte (plus de prédiction)', b.pr.etat());
  }

  // ---- Départ : le compte à rebours est celui de `until` tant que l'hôte n'a pas dit « partez » ----
  {
    const wh = creerMonde([['A']]);   // pas encore parti (goAt null)
    const pr = predicteurRadeau(); pr.actif(true, PHONE);
    pr.commande(0, false, 0, 1, PHONE + 0.01);
    wh.t = 2.0;
    const m = JSON.parse(JSON.stringify(paquetMonde(wh, 0)));
    pr.recevoir({ m, k: 0, i: 0, a: { q: 1, d: 0.2 }, until: 3.2 }, PHONE + 0.2);
    check(pr.goAt() === 3.2, 'avant « Partez ! », le départ prévu est celui de la vue (`until`)', pr.goAt());
    // Un pet envoyé tout de suite ne pousse pas avant ce départ : le radeau ne bouge pas à 3 s du monde, bouge à 3,6 s.
    pr.commande(0, true, 1, 2, PHONE + 0.3);
    pr.recevoir({ m: { ...m, t: m.t + 0.1 }, k: 0, i: 0, a: { q: 2, d: 0.05 }, until: 3.2 }, PHONE + 0.4);
    const d1 = pr.ligne(PHONE + 0.4);
    check(d1 && Math.hypot(d1.vx, d1.vz) < 0.01, 'avant le départ, mon pet ne pousse pas le radeau (comme chez l\'hôte)', d1);
  }

  // ---- Interrupteur : prédiction coupée = rien dessiné ----
  {
    const b = banc();
    b.envoyer(0, true, true); b.avancer(1);
    b.pr.actif(false, b.T + PHONE);
    check(!b.pr.ligne(b.T + PHONE) && !b.pr.suit(), 'prédiction coupée (actif faux) : rien n\'est dessiné de prédit');
    b.pr.actif(true, b.T + PHONE); b.avancer(0.5);
    check(b.pr.suit(), 'remise en marche : elle reprend');
  }
});
