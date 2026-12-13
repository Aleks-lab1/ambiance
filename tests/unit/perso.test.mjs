// Personnage des joueurs, sans navigateur : réglages nettoyés (couleur, pièces et couleurs des pièces connues seulement),
// liste des pièces (js/perso-choix.js), dessins des pièces (js/perso-pieces.js, générés par scripts/gen-pieces.py) et
// teinte des pièces à la couleur du joueur (recolorer).
import { createRequire } from 'node:module';
import { nettoyerPerso, clePerso, couleurPerso, COULEURS_PERSO, COULEURS_PIECES, PIECES_PERSO, pieceColorable, recolorer } from '../../js/perso.js';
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

// Couleurs des pièces (teintes) : seulement des catégories qui ont des pièces à colorer, et des couleurs connues.
check(JSON.stringify(nettoyerPerso({ tete: 'casquette', teintes: { tete: 'bleu', habits: 'noir', yeux: 'vert', cou: 'jaune', nez: 'rose' } })) ===
  '{"couleur":"rouge","tete":"casquette","teintes":{"tete":"bleu","habits":"noir"}}', 'teintes : catégories à colorer (tête, habits) gardées, les autres retirées');
check(JSON.stringify(nettoyerPerso({ teintes: { tete: 'fluo' } })) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso({ teintes: 'bleu' })) === '{"couleur":"rouge"}' &&
  JSON.stringify(nettoyerPerso({ teintes: [1] })) === '{"couleur":"rouge"}', 'teintes abîmées ou inconnues → retirées');
check(clePerso({ tete: 'casquette' }) !== clePerso({ tete: 'casquette', teintes: { tete: 'bleu' } }), 'clePerso : une couleur de pièce change la clé');
check(COULEURS_PIECES.length === COULEURS_PERSO.length + 1 && couleurPerso('noir') !== COULEURS_PERSO[0].c && nettoyerPerso({ couleur: 'noir' }).couleur === 'rouge',
  'le noir : pour les pièces seulement, pas pour le corps');
check(pieceColorable('tete', 'casquette') && pieceColorable('habits', 'gilet') && pieceColorable('barbe', 'touffue') && !pieceColorable('tete', 'couronne') &&
  !pieceColorable('yeux', 'fatigue') && !pieceColorable('habits', 'calecon') && !pieceColorable('tete', '') && !pieceColorable('nez', 'x'),
  'pièces dont la couleur se choisit : casquette, gilet, barbe rousse… pas la couronne, ni les cernes, ni le caleçon');

// Dessins : chaque pièce de la liste a son image (WebP de l'utilisateur), sa place et sa boîte.
const mal = [];
for (const c of PIECES_PERSO) {
  for (const [id] of c.pieces) {
    const p = PIECES[c.id] && PIECES[c.id][id];
    if (!p) { mal.push(c.id + ':' + id + ' absente'); continue; }
    const [x0, y0, x1, y1] = p.boite || [];
    if (!(x1 > x0 && y1 > y0 && x0 > -80 && x1 < 80 && y0 > -230 && y1 < 10)) mal.push(c.id + ':' + id + ' boîte ' + p.boite);
    const [x, y, w, h] = p.place || [];
    if (!(w > 0 && h > 0 && x <= x0 && y <= y0 && x + w >= x1 && y + h >= y1 && x + w - x1 < 4 && y + h - y1 < 4)) mal.push(c.id + ':' + id + ' place ' + p.place);
    const octets = typeof p.img === 'string' && p.img.startsWith('data:image/webp;base64,') ? Buffer.from(p.img.slice(23), 'base64') : null;
    if (!octets || octets.toString('latin1', 0, 4) !== 'RIFF' || octets.toString('latin1', 8, 12) !== 'WEBP') mal.push(c.id + ':' + id + ' image');
    if (p.joueur != null && !['peau', 'piece'].includes(p.joueur)) mal.push(c.id + ':' + id + ' joueur ' + p.joueur);
    if ('calques' in p) mal.push(c.id + ':' + id + ' calques (ancien décalque)');
  }
}
check(!mal.length, 'chaque pièce a son image WebP, sa place autour de sa boîte, sa boîte autour du personnage', mal.slice(0, 8));
const poids = Object.values(PIECES).reduce((n, cat) => n + Object.values(cat).reduce((m, p) => m + p.img.length, 0), 0);
check(poids < 400000, 'images des pièces : moins de 400 Ko en tout', poids);
check(!!PIECES.yeux.triste, 'les yeux « triste » existent (il fait la tête avec eux)');
const total = Object.values(PIECES).reduce((n, cat) => n + Object.keys(cat).length, 0);
check(total === 51, '51 pièces dessinées, ni plus ni moins que dans la liste', total);
check(PIECES.yeux.pirate.pardessus === true && !PIECES.yeux.pirate.cligne && Object.values(PIECES.yeux).filter((p) => p.pardessus).length === 1,
  'le cache-œil (et lui seul) se pose par-dessus les yeux du dessin');
const rouges = Object.entries(PIECES).flatMap(([cat, l]) => Object.entries(l).filter(([, p]) => p.joueur).map(([id]) => cat + ':' + id));
check(rouges.includes('tete:casquette') && rouges.includes('barbe:touffue') && rouges.includes('habits:gilet') && !rouges.includes('tete:fete') && !rouges.includes('habits:calecon'),
  'les pièces rouges (casquette, barbe rousse, gilet…) prennent la couleur du joueur, pas le chapeau de fête ni les pois du caleçon', rouges);
check(PIECES.yeux.fatigue.joueur === 'peau' && PIECES.tete.casquette.joueur === 'piece' && Object.values(PIECES.yeux).every((p) => p.joueur !== 'piece'),
  'yeux : les cernes suivent la couleur du corps (« peau »), les pièces se colorent (« piece »)');
const chaque = PIECES_PERSO.flatMap((c) => c.pieces.map((x) => [c.id, x]));
check(chaque.every(([cat, x]) => !!x[2] === (PIECES[cat][x[0]].joueur === 'piece')), 'liste des pièces : [id, nom, 1] = exactement les pièces à colorer');

// Teinte : les rouges du corps prennent la couleur voulue (ombre comprise), le reste ne change pas.
const px = (...l) => new Uint8ClampedArray(l.flat());
const rouge = [0xef, 0x46, 0x47, 255], ombre = [0xa8, 0x2c, 0x2d, 255], noir = [0, 0, 0, 255], blanc = [255, 255, 255, 255], or = [0xf1, 0xc2, 0x44, 255], vide = [0xef, 0x46, 0x47, 0];
const bleu = recolorer(px(rouge, ombre, noir, blanc, or, vide), '#4d6bff', 'piece');
const hex = (i) => '#' + [0, 1, 2].map((k) => bleu[i * 4 + k].toString(16).padStart(2, '0')).join('');
check([0x4d, 0x6b, 0xff].every((v, k) => Math.abs(bleu[k] - v) <= 2), 'le rouge du corps devient la couleur voulue (à l\'arrondi près)', hex(0));
check(bleu[4 + 2] > bleu[4] && bleu[4 + 2] < 0xff * 0.8, 'son ombre devient un bleu plus sombre', hex(1));
check(hex(2) === '#000000' && hex(3) === '#ffffff' && hex(4) === '#f1c244' && bleu[23] === 0 && bleu[20] === 0xef, 'noir, blanc, or et pixels transparents inchangés', [hex(2), hex(3), hex(4)]);
const cernes = recolorer(px([0xa8, 0x65, 0x60, 255], [0xf4, 0x9a, 0x9a, 255]), '#5fce4b', 'peau');
check(cernes[1] > cernes[0] && cernes[4] === 0xf4 && cernes[5] === 0x9a, 'yeux : les cernes (rouge sombre) changent, le rose des yeux injectés non');
done();
