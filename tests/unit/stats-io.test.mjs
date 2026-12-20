// Statistiques locales anonymes (js/stats-io.js, plan jeux .io lot 2.6) : comptage d'une vie / d'une partie une seule fois,
// totaux, causes connues, stockage abîmé = zéro, effacement, et rien de personnel dans ce qui est écrit.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
const { noterMort, noterPartie, lireStats, nettoyerStats, effacerStats, resumeStats, JEUX_STATS } = await import('../../js/stats-io.js');
import { check, run } from '../lib/check.cjs';

run(async () => {
  // ---- Une vie qui finit : comptée une seule fois, même si l'écran se met à jour plusieurs fois ----
  check(noterMort('slither', { cle: 'g1:1', cause: 'tete', vie: 40, mesure: 120 }) === true, 'une mort est comptée');
  check(noterMort('slither', { cle: 'g1:1', cause: 'tete', vie: 40, mesure: 120 }) === false, 'la même mort (même clé) n\'est pas recomptée');
  noterMort('slither', { cle: 'g1:2', cause: 'boost', vie: 80, mesure: 260 });
  noterMort('slither', { cle: 'g1:3', cause: 'tete', vie: 60, mesure: 190 });
  let s = lireStats('slither');
  check(s.morts === 3 && s.vieTotale === 180 && s.vieMax === 80 && s.mesureTotale === 570 && s.mesureMax === 260, 'totaux : morts, durées, mesure moyenne et record', s);
  check(s.causes.tete === 2 && s.causes.boost === 1, 'causes comptées', s.causes);
  let r = resumeStats('slither');
  check(r.vieMoyenne === 60 && r.mesureMoyenne === 190 && r.causes[0].cle === 'tete' && r.causes[0].n === 2 && r.causes.length === 2, 'résumé : moyennes et causes triées de la plus fréquente', r);
  check(!r.vide && resumeStats('conquete').vide, 'un jeu jamais joué est « vide »');

  // ---- Partie terminée ----
  noterPartie('slither', { cle: 'g1', place: 1, mesure: 400 });
  check(noterPartie('slither', { cle: 'g1', place: 1, mesure: 400 }) === false, 'la même partie n\'est pas recomptée');
  noterPartie('slither', { cle: 'g2', place: 3, mesure: 90 });
  noterPartie('slither', { cle: 'g3', place: 0, mesure: 50 }); // seul : pas de victoire
  s = lireStats('slither');
  check(s.parties === 3 && s.victoires === 1 && s.mesureMax === 400, 'parties, victoires (1er seulement, pas en solo) et record', s);

  // ---- Cause inconnue, valeurs absurdes ----
  noterMort('conquete', { cle: 'c1', cause: 'n\'importe quoi', vie: -5, mesure: NaN });
  noterMort('conquete', { cle: 'c2', cause: 'coupe', vie: 'abc', mesure: 12.5 });
  s = lireStats('conquete');
  check(s.causes.autre === 1 && s.causes.coupe === 1 && s.vieTotale === 0 && s.mesureTotale === 12.5 && s.morts === 2, 'cause inconnue = « autre », durée absurde = 0, jamais NaN', s);
  noterMort('conquete', { cle: 'c3', cause: 'coupe', vie: 1e12, mesure: 1e15 });
  check(lireStats('conquete').vieMax <= 86400 && lireStats('conquete').mesureMax <= 1e9, 'valeurs énormes bornées');

  // ---- Modes de Diep.io ----
  noterPartie('diep', { cle: 'd1', place: 2, mesure: 31, mode: 'ffa' });
  noterPartie('diep', { cle: 'd2', place: 1, mesure: 45, mode: '2teams' });
  noterPartie('diep', { cle: 'd3', place: 1, mesure: 20, mode: 'ffa' });
  noterPartie('diep', { cle: 'd4', place: 1, mesure: 20, mode: '<script>' });
  s = lireStats('diep');
  check(s.modes.ffa === 2 && s.modes['2teams'] === 1 && Object.keys(s.modes).length === 2 && s.parties === 4, 'modes comptés, un id suspect est refusé', s.modes);
  noterMort('diep', { cle: 'd1:1', cause: 'polygone', vie: 25, mesure: 8 });
  noterMort('diep', { cle: 'd1:2', cause: 'char', vie: 70, mesure: 15 });
  noterMort('diep', { cle: 'd1:3', cause: 'zone', vie: 70, mesure: 15 });
  check(lireStats('diep').causes.polygone === 1 && lireStats('diep').causes.char === 1 && lireStats('diep').causes.zone === 1, 'causes de Diep.io : char, polygone, zone');

  // ---- Jeu inconnu, stockage abîmé ----
  check(noterMort('inconnu', { cle: 'x', cause: 'tete', vie: 1, mesure: 1 }) === false && noterPartie('inconnu', { cle: 'x' }) === false, 'jeu inconnu refusé');
  for (const brut of [null, undefined, 'texte', 42, [], { morts: 'beaucoup', causes: 'non', modes: 7 }, { parties: -3, victoires: 99, vieTotale: 'x', causes: { tete: -1, pirate: 4 } }]) {
    const n = nettoyerStats('slither', brut);
    check(n.parties >= 0 && n.victoires <= n.parties && Number.isFinite(n.vieTotale) && Object.keys(n.causes).every((k) => JEUX_STATS.slither.causes[k] || k === 'autre'), 'valeur abîmée nettoyée sans plantage', [brut, n]);
  }
  mem.set('ambiance:stats:slither', '{pas du json');
  check(lireStats('slither').morts === 0, 'JSON cassé dans le stockage = tout à zéro');

  // ---- Rien de personnel dans ce qui est gardé ----
  noterMort('slither', { cle: 'p:1', cause: 'tete', vie: 10, mesure: 10, nom: 'Alice', pid: 'ABCD', code: 'WXYZ' });
  const brut = mem.get('ambiance:stats:slither');
  check(!/Alice|ABCD|WXYZ|nom|pid|code/i.test(brut) && Object.keys(JSON.parse(brut)).every((k) => ['parties', 'victoires', 'morts', 'vieTotale', 'vieMax', 'mesureTotale', 'mesureMax', 'causes', 'modes'].includes(k)),
    'ce qui est écrit ne contient que des totaux (aucun prénom, identifiant ni code de salon)', brut);

  // ---- Effacer ----
  effacerStats('slither');
  check(resumeStats('slither').vide && !resumeStats('diep').vide, 'effacer un jeu laisse les autres');
  noterMort('slither', { cle: 'g1:1', cause: 'tete', vie: 40, mesure: 120 });
  check(lireStats('slither').morts === 1, 'après un effacement, la même clé peut être recomptée (nouvelle partie)');
  effacerStats();
  check(Object.keys(JEUX_STATS).every((j) => resumeStats(j).vide), 'effacer tout remet tous les jeux à « Pas encore de partie »');
});
