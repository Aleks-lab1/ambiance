// Outil de mesure d'équilibrage (tests/outils/equilibrage.mjs, plan jeux .io lot 2.6) : il tourne sur les trois jeux, rend un rapport complet,
// donne les mêmes chiffres pour la même graine et applique ses cibles. Parties courtes (15 s) : l'outil complet dure plusieurs minutes.
import { mesurer, rapport, evaluer, CIBLES, jouer, ordreNiveaux } from '../outils/equilibrage.mjs';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const opt = { graines: [0.13], jalons: [5, 15] };
  for (const jeu of ['slither', 'conquete', 'diep']) {
    const r = mesurer(jeu, opt);
    const m = r.jalonsMesures;
    check(r.jeu === jeu && m.length === 2 && m[0].t === 5 && m[1].t === 15 && r.robots > 0, `${jeu} : un relevé par jalon`, r);
    check(m.every((x) => 'mortsParRobotParMin' in x && 'causes' in x && 'vieMediane' in x && 'tailleMediane' in x && 'domination' in x && 'titres' in x
      && Number.isFinite(x.mortsParRobotParMin) && Number.isFinite(x.tailleMediane)), `${jeu} : chaque relevé a ses chiffres (morts, causes, vie, taille, domination, titres)`, m[1]);
    check(JSON.stringify(mesurer(jeu, opt)) === JSON.stringify(r), `${jeu} : même graine, mêmes chiffres`);
    const rap = rapport(r);
    check(/━━/.test(rap) && /morts\/robot\/min/.test(rap) && rap.split('\n').length > 5, `${jeu} : le rapport est lisible`, rap.slice(0, 200));
    const ev = evaluer(r);
    check(ev.length === CIBLES[jeu].length && ev.every((c) => 'cle' in c && 'ok' in c && 'texte' in c), `${jeu} : toutes les cibles sont évaluées`, ev);
  }
  // Une autre graine donne un autre monde ; les causes de mort sont des clés connues.
  const a = jouer('slither', 0.13, { jalons: [10] }), b = jouer('slither', 0.42, { jalons: [10] });
  check(JSON.stringify(a.photos[0].tailles) !== JSON.stringify(b.photos[0].tailles), 'deux graines différentes : deux mondes différents');
  const longue = jouer('diep', 0.13, { jalons: [120] });
  const causes = new Set(longue.photos[0].morts.map((x) => x.cause));
  check(longue.photos[0].morts.length > 0 && [...causes].every((c) => ['char', 'polygone', 'zone'].includes(c)), 'Diep.io : les morts ont une cause connue (char, polygone, zone)', [...causes]);
  // Duel de niveaux : trois groupes mesurés.
  const d = mesurer('slither', { graines: [0.13], jalons: [10], niveaux: true });
  check(['normal', 'difficile', 'expert'].every((n) => d.jalonsMesures[0].niveaux[n] && Number.isFinite(d.jalonsMesures[0].niveaux[n].taille)), 'duel de niveaux : trois groupes mesurés');
  // L'ordre des niveaux tolère 5 % de bruit ; un vrai renversement échoue.
  const niv = (n, d2, e) => ({ normal: { taille: n }, difficile: { taille: d2 }, expert: { taille: e } });
  check(ordreNiveaux(niv(145, 144, 210)) === 1, 'ordre des niveaux : difficile 1 cm sous normal = bruit, accepté');
  check(ordreNiveaux(niv(100, 120, 150)) === 1, 'ordre des niveaux : croissant accepté');
  check(ordreNiveaux(niv(100, 80, 150)) === 0, 'ordre des niveaux : difficile 20 % sous normal refusé');
  check(ordreNiveaux(niv(150, 150, 152)) === 0, 'ordre des niveaux : expert pas au-dessus de normal refusé');
  // Diep.io n'a pas de niveau de robots : pas de duel, donc pas de ligne « niveaux ».
  const dd = mesurer('diep', { graines: [0.13], jalons: [10], niveaux: true });
  check(!dd.jalonsMesures[0].niveaux, 'Diep.io : pas de duel de niveaux');
});
