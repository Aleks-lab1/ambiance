// Prédiction du joueur de La conquête (js/conquete-core.js : deplacer, predicteur ; outil de mesure : tests/outils/prediction.mjs).
// Un joueur qui n'est pas l'hôte dessine son propre personnage tout de suite, avec la règle de l'hôte et ses dernières commandes,
// puis se recale quand l'hôte répond. Ici, sans navigateur : le vrai moteur, un faux réseau (retard, irrégularité, débits), le
// vrai prédicteur. Vérifié : la règle de déplacement est celle de l'hôte (une seule copie), exactitude sans irrégularité, gain net
// avec irrégularité (direct, mobile, relais), recalages petits et jamais de saut brusque, et tout ce qui peut mal tourner (paquets
// abîmés, ancien hôte sans accusé, mort et retour, silence, partie reprise).
import { creerMonde, pas, deplacer, predicteur, positions, REGLAGES, PREDICTION } from '../../js/conquete-core.js';
import { RESEAUX, simuler, mesurer } from '../outils/prediction.mjs';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const DT = REGLAGES.pas;
  // ---- Une seule règle de déplacement : `pas` (l'hôte) et `deplacer` (le téléphone) font exactement la même chose ----
  {
    const w = creerMonde([{ pid: 'A', nom: 'Alice', couleur: 'vert' }], 0, { hasard: () => 0.42 });
    const e = w.e[0];
    const p = { x: e.x, y: e.y, sens: e.sens };
    let g = 99, ecart = 0, touche = 0;
    const alea = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
    let c = { x: 0, y: 0 };
    for (let n = 0; n < 60 * 90; n++) {
      if (n % 40 === 0) { const a = alea() * 6.283, f = [0.05, 0.3, 0.7, 1, 1][Math.floor(alea() * 5)]; c = n > 60 * 60 ? { x: -1, y: 0.3 } : { x: Math.cos(a) * f, y: Math.sin(a) * f }; }
      pas(w, DT, () => c, true);
      deplacer(w.W, w.H, p, c.x, c.y, DT);
      ecart = Math.max(ecart, Math.hypot(e.x - p.x, e.y - p.y));
      if (e.x < 3) touche++;
    }
    check(ecart < 1e-9 && e.sens === p.sens, `une seule règle de déplacement : l'hôte et le téléphone font exactement le même chemin sur 90 s (écart max ${ecart})`, ecart);
    check(touche > 30, 'ce chemin touche le bord de la carte (glisse le long du bord) : cas couvert', touche);
  }

  // ---- Sans irrégularité du réseau : le personnage affiché est exactement celui que le joueur demande ----
  const calme = { base: 0.07, exp: 0.00001, ecart: 0.03, flux: 0.05 };
  const exact = mesurer({ reseau: calme, mode: 'segments', graines: 6, duree: 20 });
  check(exact.avec.moy < 0.04 && exact.avec.p95 < 0.1, `sans irrégularité : écart moyen ${exact.avec.moy.toFixed(3)} u (au lieu de ${exact.sans.moy.toFixed(2)} u sans prédiction)`, exact);

  // ---- Avec l'irrégularité de vrais réseaux : gain net, recalages petits, aucun saut ----
  for (const [nom, reseau] of Object.entries(RESEAUX)) {
    const r = mesurer({ reseau, mode: 'pouce', graines: 8, duree: 20 });
    check(r.avec.moy < r.sans.moy * 0.4, `${nom} : le personnage affiché est ${(r.sans.moy / r.avec.moy).toFixed(1)} fois plus près de ce que demande le joueur (${r.sans.moy.toFixed(2)} → ${r.avec.moy.toFixed(2)} u)`, r);
    check(r.bruitP95 < 0.6 && r.sauts === 0, `${nom} : recalages petits (95 % sous ${r.bruitP95.toFixed(2)} u, une case = 1,73 u), aucun saut brusque`, r);
  }
  {
    const r = mesurer({ reseau: RESEAUX['relais (≈ 170 ms par sens)'], mode: 'segments', graines: 8, duree: 20, bots: 3 });
    check(r.avec.moy < r.sans.moy * 0.6 && r.sauts === 0, `joueur qui change de direction d'un coup, 3 robots autour (poussées inconnues du téléphone) : ${r.sans.moy.toFixed(2)} → ${r.avec.moy.toFixed(2)} u, aucun saut`, r);
  }
  {
    const a = simuler({ reseau: RESEAUX['direct sur mobile (≈ 55 ms par sens)'], graine: 31, duree: 12, mode: 'pouce' }), b = simuler({ reseau: RESEAUX['direct sur mobile (≈ 55 ms par sens)'], graine: 31, duree: 12, mode: 'pouce' });
    check(JSON.stringify(a.etat) === JSON.stringify(b.etat) && a.avec.length === b.avec.length && a.avec.every((v, i) => v === b.avec[i]), 'la simulation est reproductible (même graine, mêmes chiffres)');
  }

  // ---- Paquets à la main : ce qui peut mal tourner ----
  const monde = creerMonde([{ pid: 'H', nom: 'Hugo', couleur: 'ciel' }], 0, { hasard: () => 0.5 });
  const dims = { W: monde.W, H: monde.H };
  const e0 = monde.e[0];
  const paquet = (t, x, y, vivant = true) => ({ t, v: 0, e: [0, Math.round(x * 100), Math.round(y * 100), vivant ? 1 : 0] });
  const nouveau = () => { const p = predicteur(); p.actif(true, 100); return p; };
  {
    const p = nouveau();
    p.commande(1, 0, 11, 100);
    check(p.position() === null, 'avant toute réponse de l\'hôte : rien à dessiner (le téléphone garde le personnage reçu)');
    const ok = p.recevoir({ m: paquet(5, e0.x, e0.y), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    // La commande 11 (joystick à droite) est partie à 100 ; l'hôte l'a reçue il y a 0 s ; on est 0,1 s plus tard : 0,1 s de déplacement à rejouer.
    const pos = p.position();
    check(ok && pos && Math.abs(pos.x - (e0.x + REGLAGES.vitesse * 0.1)) < 0.02 && Math.abs(pos.y - e0.y) < 0.02, 'réponse de l\'hôte : on repart de sa position et on rejoue les commandes envoyées depuis', [pos, e0.x]);
    p.avancer(100.2);
    check(Math.abs(p.position().x - (e0.x + REGLAGES.vitesse * 0.2)) < 0.02, 'entre deux réponses, le personnage avance tout seul avec la dernière commande', p.position());
    check(p.recevoir({ m: paquet(5, e0.x, e0.y), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.21) === false && p.etat().ignores >= 1, 'un paquet en double (deux chemins) ou plus ancien est ignoré', p.etat());
  }
  {
    const p = nouveau();
    const mauvais = [null, undefined, {}, { m: null }, { m: { t: NaN, e: [] }, k: 0, ...dims }, { m: { t: 1, e: 'x' }, k: 0, ...dims }, { m: paquet(1, 5, 5), k: -1, ...dims }, { m: paquet(1, 5, 5), k: 1.5, ...dims },
      { m: paquet(1, 5, 5), k: 3, ...dims }, { m: paquet(1, 5, 5), k: 0, W: 0, H: 0 }, { m: { t: 1, e: [0, 'a', 'b', 1] }, k: 0, ...dims }, { m: paquet(1, 5, 5), k: 0, a: { q: 'x', d: 'y' }, ...dims }];
    let leve = null;
    for (const r of mauvais) { try { p.recevoir(r, 100); p.avancer(100.1); p.position(); } catch (err) { leve = err; } }
    check(!leve, 'paquets abîmés (vides, NaN, mauvais numéro, tailles absurdes, accusé en texte) : aucune erreur', leve && leve.message);
  }
  {
    // Ancien hôte : pas d'accusé de réception → pas de prédiction (le téléphone dessine ce que dit l'hôte, comme avant).
    const p = nouveau();
    p.commande(1, 0, 11, 100);
    p.recevoir({ m: paquet(5, e0.x, e0.y), k: 0, a: null, ...dims }, 100.1);
    p.avancer(100.2);
    check(p.position() === null && p.etat().sansAccuse >= 1, 'ancien hôte sans accusé de réception : aucune prédiction (pas de personnage qui part tout seul)', p.etat());
  }
  {
    // Pas en jeu (compte à rebours, fin) : on suit l'hôte.
    const p = predicteur();
    p.commande(1, 0, 11, 100);
    p.recevoir({ m: paquet(5, e0.x, e0.y), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    check(p.position() === null, 'pas en jeu : aucune prédiction');
    p.actif(true, 100.2);
    p.recevoir({ m: paquet(5.1, e0.x, e0.y), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.3);
    check(p.position() !== null, 'en jeu : la prédiction démarre à la réponse suivante de l\'hôte');
    p.actif(false);
    check(p.position() === null, 'la partie s\'arrête : la prédiction aussi');
  }
  {
    // Mort et retour : tant qu'il est éliminé on suit l'hôte ; il revient loin de là, sans glisser sur plus d'une case.
    const p = nouveau();
    p.commande(1, 0, 11, 100);
    p.recevoir({ m: paquet(5, 20, 20), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    p.avancer(100.2);
    check(p.position() !== null, 'vivant : on prédit');
    p.recevoir({ m: paquet(5.1, 22, 20, false), k: 0, a: { q: 11, d: 0.1 }, ...dims }, 100.3);
    check(p.position() === null, 'éliminé : on dessine ce que dit l\'hôte');
    p.commande(0, 0, 12, 100.4);
    p.recevoir({ m: paquet(8.2, 60, 50), k: 0, a: { q: 12, d: 0.1 }, ...dims }, 103.5);
    const pos = p.position();
    check(pos && Math.hypot(pos.x - 60, pos.y - 50) < 0.05, 'retour 3 s plus tard à l\'autre bout de la carte : il est tout de suite là, sans traverser la carte', pos);
  }
  {
    // Un grand écart (poussée, retour au point de départ) recale d'un coup ; un petit se résorbe en douceur.
    const p = nouveau();
    p.commande(0, 0, 11, 100);
    p.recevoir({ m: paquet(5, 20, 20), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    p.recevoir({ m: paquet(5.1, 20.5, 20), k: 0, a: { q: 11, d: 0.1 }, ...dims }, 100.2);
    const p1 = { ...p.position() };
    check(Math.abs(p1.x - 20) < 0.02 && p.etat().off > 0.4 && p.etat().sauts === 0, 'un petit écart (0,5 u) : l\'affichage ne saute pas, il glisse vers la bonne place', [p1, p.etat()]);
    p.avancer(100.2 + 0.6);
    check(Math.abs(p.position().x - 20.5) < 0.03, 'et y est arrivé 0,6 s plus tard', p.position());
    p.recevoir({ m: paquet(5.2, 28, 20), k: 0, a: { q: 11, d: 0.2 }, ...dims }, 100.9);
    check(Math.abs(p.position().x - 28) < 0.02 && p.etat().sauts === 1, 'un grand écart (plus de ' + PREDICTION.saut + ' u) : recalé d\'un coup', [p.position(), p.etat()]);
  }
  {
    // Silence : plus de nouvelles de l'hôte depuis plus d'une seconde, le personnage ne part pas dans le décor.
    const p = nouveau();
    p.commande(1, 0, 11, 100);
    p.recevoir({ m: paquet(5, 20, 20), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    p.avancer(100.9);
    const avant = p.position().x;
    p.avancer(105);
    check(p.position() === null || Math.abs(p.position().x - avant) < 7 * 0.2, 'sans nouvelles de l\'hôte, le personnage s\'arrête (et la prédiction se coupe) au lieu de filer', [avant, p.position()]);
  }
  {
    // Partie reprise : le temps du monde recule de plus d'une seconde, on repart de zéro (pas de paquet refusé à vie).
    const p = nouveau();
    p.commande(0, 0, 11, 100);
    p.recevoir({ m: paquet(500, 20, 20), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.1);
    const ok = p.recevoir({ m: paquet(12, 30, 30), k: 0, a: { q: 11, d: 0 }, ...dims }, 100.2);
    check(ok && Math.abs(p.position().x - 30) < 0.5, 'partie reprise (temps du monde plus bas) : le prédicteur repart de la nouvelle position', p.position());
    p.vider();
    check(p.position() === null && p.etat().commandes === 0, 'vider() : tout est oublié (nouvelle partie)');
  }
  {
    // Les positions de l'hôte (`positions`) ont bien la forme que lit le prédicteur : [k, x·100, y·100, état].
    const m = { t: 3, v: 0, e: positions(monde) };
    const p = nouveau();
    p.commande(0, 0, 1, 100);
    check(p.recevoir({ m, k: 0, a: { q: 1, d: 0 }, ...dims }, 100.1) && Math.abs(p.position().x - Math.round(e0.x * 100) / 100) < 1e-9, 'lit le vrai format de `positions(w)`');
  }
});
