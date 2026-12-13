// Personnage des joueurs, sans navigateur : réglages nettoyés (couleur et pièces connues seulement), liste des pièces
// (js/perso-choix.js) et dessins des pièces (js/perso-pieces.js, générés par scripts/gen-pieces.py).
import { createRequire } from 'node:module';
import { nettoyerPerso, clePerso, couleurPerso, COULEURS_PERSO, PIECES_PERSO } from '../../js/perso.js';
import { PIECES } from '../../js/perso-pieces.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

// Réglages : seulement des valeurs connues, jamais de plantage.
check(JSON.stringify(nettoyerPerso(null)) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso('rouge')) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso([1, 2])) === '{"couleur":"rouge"}', 'réglage absent ou abîmé → personnage par défaut');
const net = nettoyerPerso({ couleur: 'ciel', tete: 'casquette', yeux: 42, barbe: 'inconnue', oreilles: 'casque', nez: 'clown', __proto__: { tete: 'x' } });
check(JSON.stringify(net) === '{"couleur":"ciel","tete":"casquette","oreilles":"casque"}', 'pièces inconnues retirées, pièces connues gardées', net);
check(JSON.stringify(nettoyerPerso({ couleur: 'noir', yeux: 'heureux' })) === '{"couleur":"rouge","yeux":"heureux"}', 'couleur inconnue → rouge, la pièce reste');
check(nettoyerPerso({ tete: 'casquette', couleur: 'ciel' }).tete === 'casquette' && clePerso({ tete: 'casquette', couleur: 'ciel' }) === clePerso({ couleur: 'ciel', tete: 'casquette', nez: 1 }), 'clePerso : même habit = même clé, quel que soit l\'ordre');
check(clePerso({ couleur: 'ciel' }) !== clePerso({ couleur: 'ciel', tete: 'casquette' }), 'clePerso : une pièce de plus change la clé');
check(couleurPerso('ciel') === '#45b8ff' && couleurPerso('???') === COULEURS_PERSO[0].c, 'couleurPerso : code couleur, rouge par défaut');

// Liste des pièces : 6 catégories, ids uniques.
check(PIECES_PERSO.map((c) => c.id).join() === 'yeux,tete,barbe,oreilles,cou,habits', '6 catégories : yeux, tête, barbe, oreilles, cou, habits');
const nb = Object.fromEntries(PIECES_PERSO.map((c) => [c.id, c.pieces.length]));
check(nb.yeux === 19 && nb.tete === 16 && nb.barbe === 7 && nb.oreilles === 3 && nb.cou === 3 && nb.habits === 3,
  '19 yeux (cache-œil compris), 16 pour la tête, 7 barbes, 3 pour les oreilles, 3 pour le cou, 3 habits', nb);
check(JSON.stringify(nettoyerPerso({ cou: 'chaine', habits: 'gilet', yeux: 'pirate' })) === '{"couleur":"rouge","yeux":"pirate","cou":"chaine","habits":"gilet"}', 'cou, habits et cache-œil gardés');
for (const c of PIECES_PERSO) {
  const ids = c.pieces.map(([id]) => id);
  check(new Set(ids).size === ids.length && c.pieces.every(([id, nom]) => /^[a-z]+$/.test(id) && nom && nom.length <= 20), `${c.nom} : ids uniques et courts, un nom chacun`);
}

// Dessins : chaque pièce de la liste est dessinée, avec sa boîte et des calques valides.

const mal = [];
for (const c of PIECES_PERSO) {
  for (const [id] of c.pieces) {
    const p = PIECES[c.id] && PIECES[c.id][id];
    if (!p) { mal.push(c.id + ':' + id + ' absente'); continue; }
    const [x0, y0, x1, y1] = p.boite || [];
    if (!(x1 > x0 && y1 > y0 && x0 > -80 && x1 < 80 && y0 > -230 && y1 < 10)) mal.push(c.id + ':' + id + ' boîte ' + p.boite);
    if (!p.calques.length) mal.push(c.id + ':' + id + ' sans calque');
    for (const q of p.calques) {
      if (!/^(#[0-9a-f]{3}|#[0-9a-f]{6}|j(0?\.\d+|1)?)$/.test(q.c)) mal.push(c.id + ':' + id + ' couleur ' + q.c);
      if (!/^[MmCcLlZzHhVv0-9 .,-]+$/.test(q.d)) mal.push(c.id + ':' + id + ' tracé');
      if (q.o != null && !(q.o > 0 && q.o < 1)) mal.push(c.id + ':' + id + ' opacité ' + q.o);
    }
  }
}
check(!mal.length, 'chaque pièce est dessinée : boîte autour du personnage, couleurs et tracés valides', mal.slice(0, 8));
check(!!PIECES.yeux.triste, 'les yeux « triste » existent (il fait la tête avec eux)');
const total = Object.values(PIECES).reduce((n, cat) => n + Object.keys(cat).length, 0);
check(total === 51, '51 pièces dessinées, ni plus ni moins que dans la liste', total);
check(PIECES.yeux.pirate.pardessus === true && !PIECES.yeux.pirate.cligne && Object.values(PIECES.yeux).filter((p) => p.pardessus).length === 1,
  'le cache-œil (et lui seul) se pose par-dessus les yeux du dessin');
const rouges = Object.entries(PIECES).flatMap(([cat, l]) => Object.entries(l).filter(([, p]) => p.calques.some((q) => q.c[0] === 'j')).map(([id]) => cat + ':' + id));
check(rouges.includes('tete:casquette') && rouges.includes('barbe:touffue') && rouges.includes('habits:gilet') && !rouges.includes('tete:fete') && !rouges.includes('habits:calecon'),
  'les pièces rouges (casquette, barbe rousse, gilet…) prennent la couleur du joueur, pas le chapeau de fête ni les pois du caleçon', rouges);
done();
