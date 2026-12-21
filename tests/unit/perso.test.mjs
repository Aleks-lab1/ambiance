// Personnage des joueurs, sans navigateur : réglages nettoyés (couleur, pièces et couleurs des pièces connues seulement),
// liste des pièces (js/perso-choix.js), dessins des pièces (js/perso-pieces.js, générés par scripts/gen-pieces.py) et
// teinte des pièces à la couleur du joueur (recolorer).
import { createRequire } from 'node:module';
const hsl = (c) => { const n = parseInt(c.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn), l]; };
import { nettoyerPerso, clePerso, couleurPerso, COULEURS_PERSO, COULEURS_PIECES, PIECES_PERSO, pieceColorable, optionsPiece, recolorer } from '../../js/perso.js';
import { PIECES } from '../../js/perso-pieces.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

// Réglages : seulement des valeurs connues, jamais de plantage.
check(JSON.stringify(nettoyerPerso(null)) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso('rouge')) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso([1, 2])) === '{"couleur":"rouge"}', 'réglage absent ou abîmé → personnage par défaut');
const net = nettoyerPerso({ couleur: 'ciel', tete: 'casquette', yeux: 42, barbe: 'inconnue', oreilles: 'casque', nez: 'clown', __proto__: { tete: 'x', habits: ['gilet'] } });
check(JSON.stringify(net) === '{"couleur":"ciel","tete":["casquette"],"oreilles":["casque"]}', 'ancien réglage (une pièce en texte) : gardé en liste ; pièces inconnues retirées', net);
check(JSON.stringify(nettoyerPerso({ couleur: 'fluo', yeux: 'heureux' })) === '{"couleur":"rouge","yeux":["heureux"]}', 'couleur inconnue → rouge, la pièce reste');
check(clePerso({ tete: 'casquette', couleur: 'ciel' }) === clePerso({ couleur: 'ciel', tete: ['casquette'], nez: 1 }), 'clePerso : même habit = même clé, quel que soit l\'ordre des réglages');
check(clePerso({ couleur: 'ciel' }) !== clePerso({ couleur: 'ciel', tete: 'casquette' }), 'clePerso : une pièce de plus change la clé');
check(couleurPerso('ciel') === '#45b8ff' && couleurPerso('???') === COULEURS_PERSO[0].c, 'couleurPerso : code couleur, rouge par défaut');
// Plusieurs pièces par catégorie, dans l'ordre où elles ont été choisies ; doublons et inconnues retirés ; 8 au plus.
check(JSON.stringify(nettoyerPerso({ habits: ['tshirt', 'jean', 'inconnu', 'tshirt', 7], cou: ['chaine', 'pendentif'] })) ===
  '{"couleur":"rouge","cou":["chaine","pendentif"],"habits":["tshirt","jean"]}', 'plusieurs pièces à la fois (habits, colliers), doublons et inconnues retirés');
const tous = PIECES_PERSO.find((c) => c.id === 'habits').pieces.map(([id]) => id);
const huit = nettoyerPerso({ habits: tous.slice(0, 12) }).habits;
check(huit.length === 8 && huit.join() === tous.slice(4, 12).join(), '8 pièces au plus par catégorie (les dernières choisies)', huit);
check(JSON.stringify(nettoyerPerso({ yeux: ['fatigue', 'pirate', 'heureux'] }).yeux) === '["pirate","heureux"]' && JSON.stringify(nettoyerPerso({ yeux: ['pirate'] }).yeux) === '["pirate"]',
  'yeux : une seule paire dessinée (la dernière), le cache-œil en plus');
check(JSON.stringify(nettoyerPerso({ tete: { 0: 'casquette' }, barbe: [['bouc']], cou: 'x' })) === '{"couleur":"rouge"}', 'listes abîmées → rien');

// Couleurs : beaucoup plus de choix, les mêmes pour le corps et les pièces ; le noir et le brun aussi pour le corps.
check(COULEURS_PERSO.length === 25 && COULEURS_PIECES === COULEURS_PERSO && new Set(COULEURS_PERSO.map((c) => c.id)).size === 25 &&
  COULEURS_PERSO.every((c) => /^[a-z]+$/.test(c.id) && /^#[0-9a-f]{6}$/.test(c.c) && c.nom), '25 couleurs (ids uniques, codes #rrggbb, un nom chacune)');
check(['rouge', 'orange', 'jaune', 'vert', 'menthe', 'ciel', 'bleu', 'violet', 'rose', 'blanc', 'noir', 'brun', 'gris', 'beige', 'bordeaux', 'marine'].every((id) => COULEURS_PERSO.some((c) => c.id === id)),
  'les anciennes couleurs restent, avec noir, brun, gris, beige, bordeaux, bleu marine…');
check(nettoyerPerso({ couleur: 'noir' }).couleur === 'noir' && nettoyerPerso({ couleur: 'brun' }).couleur === 'brun' && couleurPerso('noir') === '#3a3a44', 'corps noir ou brun possible (noir = gris très sombre : le contour reste visible)');

// Liste des pièces : 8 catégories, ids uniques (dans toutes les catégories : les couleurs des pièces sont rangées par id).
check(PIECES_PERSO.map((c) => c.id).join() === 'cheveux,yeux,tete,barbe,bouche,oreilles,cou,habits', '8 catégories : cheveux, yeux, tête, barbe, bouche, oreilles, cou, habits');
const nb = Object.fromEntries(PIECES_PERSO.map((c) => [c.id, c.pieces.length]));
check(nb.yeux === 19 && nb.cheveux === 38 && nb.tete === 16 && nb.barbe === 7 && nb.bouche === 17 && nb.oreilles === 3 && nb.cou === 3 && nb.habits === 23,
  '19 yeux (cache-œil compris), 38 coiffures, 16 pour la tête, 7 barbes, 17 pour la bouche, 3 pour les oreilles, 3 pour le cou, 23 habits', nb);
const ids = PIECES_PERSO.flatMap((c) => c.pieces.map(([id]) => id));
check(new Set(ids).size === ids.length && !ids.some((id) => PIECES_PERSO.some((c) => c.id === id)), 'ids des pièces uniques dans toutes les catégories (et pas un nom de catégorie)');
for (const c of PIECES_PERSO) {
  check(c.pieces.every(([id, nom, o]) => /^[a-z]+$/.test(id) && nom && nom.length <= 20 && (o === undefined || (o && typeof o === 'object'))), `${c.nom} : ids courts, un nom chacun, options en objet`);
}

// Couleurs des pièces (teintes) : une par pièce qui se colore, couleurs connues seulement.
check(JSON.stringify(nettoyerPerso({ tete: ['casquette'], habits: ['tshirt', 'top'], teintes: { top: 'noir', casquette: 'bleu', tshirt: 'brun', couronne: 'vert', fatigue: 'rose', nez: 'rose', jean: 'fluo', gilet: 'gris' } })) ===
  '{"couleur":"rouge","tete":["casquette"],"habits":["tshirt","top"],"teintes":{"casquette":"bleu","gilet":"gris","tshirt":"brun","top":"noir"}}',
  'teintes : par pièce qui se colore (portée ou non), les autres et les couleurs inconnues retirées');
check(JSON.stringify(nettoyerPerso({ tete: 'casquette', habits: 'gilet', teintes: { tete: 'bleu', habits: 'noir', cou: 'jaune' } })) ===
  '{"couleur":"rouge","tete":["casquette"],"habits":["gilet"],"teintes":{"casquette":"bleu","gilet":"noir"}}', 'ancien réglage (une couleur par catégorie) : passé à la pièce portée');
check(JSON.stringify(nettoyerPerso({ teintes: { casquette: 'fluo' } })) === '{"couleur":"rouge"}' && JSON.stringify(nettoyerPerso({ teintes: 'bleu' })) === '{"couleur":"rouge"}' &&
  JSON.stringify(nettoyerPerso({ teintes: [1] })) === '{"couleur":"rouge"}', 'teintes abîmées ou inconnues → retirées');
check(clePerso({ tete: 'casquette' }) !== clePerso({ tete: 'casquette', teintes: { casquette: 'bleu' } }), 'clePerso : une couleur de pièce change la clé');
check(pieceColorable('tete', 'casquette') && pieceColorable('habits', 'gilet') && pieceColorable('barbe', 'touffue') && pieceColorable('habits', 'tshirt') &&
  pieceColorable('habits', 'jean') && pieceColorable('habits', 'nordique') && !pieceColorable('tete', 'couronne') && !pieceColorable('yeux', 'fatigue') &&
  !pieceColorable('habits', 'calecon') && !pieceColorable('habits', 'cuir') && !pieceColorable('habits', 'teddy') && !pieceColorable('bouche', 'cigarette') &&
  !pieceColorable('tete', '') && !pieceColorable('nez', 'x'),
  'pièces dont la couleur se choisit : casquette, gilet, barbe rousse, t-shirt, veste en jean, pull nordique… pas la couronne, les cernes, le caleçon, le cuir, la cigarette');
check(optionsPiece('habits', 'tshirt').teinte === 'corps' && optionsPiece('habits', 'jean').teinte === 'libre' && /^#[0-9a-f]{6}$/.test(optionsPiece('habits', 'jean').base) &&
  optionsPiece('yeux', 'pirate').pardessus && optionsPiece('tete', 'nope') === null, 'options : t-shirt à la couleur du corps, veste en jean à la sienne (base), cache-œil par-dessus');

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
    if (p.joueur != null && !['peau', 'piece', 'libre', 'coiffure'].includes(p.joueur)) mal.push(c.id + ':' + id + ' joueur ' + p.joueur);
    if ((p.joueur === 'libre' || p.joueur === 'coiffure') && !/^#[0-9a-f]{6}$/.test(p.base)) mal.push(c.id + ':' + id + ' base ' + p.base);
    if (c.id === 'cheveux' && id !== 'chauve' && !(p.joueur === 'coiffure' || (p.joueur === 'libre' && p.cheveux))) mal.push(c.id + ':' + id + ' couleur des cheveux ' + p.joueur);
    if (c.id === 'habits' && !Number.isInteger(p.couche)) mal.push(c.id + ':' + id + ' couche ' + p.couche);
    if ('calques' in p) mal.push(c.id + ':' + id + ' calques (ancien décalque)');
  }
}
check(!mal.length, 'chaque pièce a son image WebP, sa place autour de sa boîte, sa boîte autour du personnage', mal.slice(0, 8));
const poids = Object.values(PIECES).reduce((n, cat) => n + Object.values(cat).reduce((m, p) => m + p.img.length, 0), 0);
check(poids < 1000000, 'images des pièces : moins de 1 Mo en tout', poids);
check(!!PIECES.yeux.triste, 'les yeux « triste » existent (il fait la tête avec eux)');
const total = Object.values(PIECES).reduce((n, cat) => n + Object.keys(cat).length, 0);
check(total === 126, '126 pièces dessinées, ni plus ni moins que dans la liste', total);
check(Object.keys(PIECES.cheveux).length === 38 && Object.keys(PIECES.bouche).length === 17, '38 coiffures (deux planches), 17 objets dans la bouche (avec la cigarette)');
const coiffures = Object.values(PIECES.cheveux).filter((p) => p.joueur === 'coiffure');
check(coiffures.length === 16 && coiffures.every((p) => p.base && hsl(p.base)[2] < 0.3) && pieceColorable('cheveux', 'grandafro') && optionsPiece('cheveux', 'grandafro').teinte === 'libre' &&
  pieceColorable('bouche', 'sucette') && pieceColorable('bouche', 'rose') && pieceColorable('bouche', 'bulle') && !pieceColorable('bouche', 'pipe'),
  '2e planche : la couleur des 16 coiffures se choisit (brun sombre d\'origine) ; sucette, rose et bulle aussi, pas la pipe');
check(PIECES.habits.calecon.couche === 0 && PIECES.habits.tshirt.couche < PIECES.habits.jean.couche && PIECES.habits.poncho.couche === 4,
  'couches des habits : caleçon dessous, t-shirt sous la veste, poncho par-dessus tout');
check(PIECES.habits.calecon.boite[3] > -12, 'caleçon descendu vers les jambes (bas de la pièce sous y = -12)', PIECES.habits.calecon.boite);
check(PIECES.yeux.pirate.pardessus === true && !PIECES.yeux.pirate.cligne && Object.values(PIECES.yeux).filter((p) => p.pardessus).length === 1,
  'le cache-œil (et lui seul) se pose par-dessus les yeux du dessin');
const rouges = Object.entries(PIECES).flatMap(([cat, l]) => Object.entries(l).filter(([, p]) => p.joueur).map(([id]) => cat + ':' + id));
check(rouges.includes('tete:casquette') && rouges.includes('barbe:touffue') && rouges.includes('habits:gilet') && !rouges.includes('tete:fete') && !rouges.includes('habits:calecon'),
  'les pièces rouges (casquette, barbe rousse, gilet…) prennent la couleur du joueur, pas le chapeau de fête ni les pois du caleçon', rouges);
check(PIECES.yeux.fatigue.joueur === 'peau' && PIECES.tete.casquette.joueur === 'piece' && PIECES.habits.jean.joueur === 'libre' && Object.values(PIECES.yeux).every((p) => p.joueur !== 'piece'),
  'yeux : les cernes suivent la couleur du corps (« peau »), les pièces se colorent (« piece »)');
const chaque = PIECES_PERSO.flatMap((c) => c.pieces.map((x) => [c.id, x]));
check(chaque.every(([cat, x]) => (x[2] && x[2].teinte) === { piece: 'corps', libre: 'libre', coiffure: 'libre' }[PIECES[cat][x[0]].joueur] && (!x[2] || !x[2].base || x[2].base === PIECES[cat][x[0]].base)),
  'liste des pièces : options.teinte = exactement les pièces à colorer (« corps » / « libre », même base)');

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
// « libre » : la couleur base de la pièce (ici le bleu d'un jean) devient la couleur voulue ; ses autres couleurs non.
const jean = [0x69, 0x85, 0x9b, 255], jeanOmbre = [0x4a, 0x5e, 0x70, 255], rose = [0xf5, 0xcd, 0xcb, 255];
const brun = recolorer(px(jean, jeanOmbre, rose, noir, blanc), '#8a5a33', 'libre', '#69859b');
const hb = (i) => '#' + [0, 1, 2].map((k) => brun[i * 4 + k].toString(16).padStart(2, '0')).join('');
check([0x8a, 0x5a, 0x33].every((v, k) => Math.abs(brun[k] - v) <= 2) && brun[4] > brun[6] && brun[4] < 0x8a, 'libre : le bleu du jean devient brun, son ombre un brun plus sombre', [hb(0), hb(1)]);
check(hb(2) === '#f5cdcb' && hb(3) === '#000000' && hb(4) === '#ffffff', 'libre : le rose du t-shirt dessous, le noir et le blanc ne changent pas', [hb(2), hb(3), hb(4)]);
// Cheveux : 38 coiffures (22 de la 1re planche, 16 de la 2e), une seule portée à la fois, chacune garde sa couleur dessinée tant qu'on n'en choisit pas une
// autre (sauf le chauve : pas de couleur) ; recoloriées en entier, même noires, sauf le contour et les élastiques rouges.
const ch = PIECES_PERSO.find((c) => c.id === 'cheveux');
check(ch && ch.pieces.length === 38 && PIECES_PERSO[0].id === 'cheveux', '38 coiffures, onglet « Cheveux » en premier', ch && ch.pieces.length);
check(ch.pieces.every(([id]) => (id === 'chauve') === !(PIECES.cheveux[id].cheveux || PIECES.cheveux[id].joueur === 'coiffure')) &&
  ch.pieces.every(([id]) => id === 'chauve' || (['libre', 'coiffure'].includes(PIECES.cheveux[id].joueur) && /^#[0-9a-f]{6}$/.test(PIECES.cheveux[id].base))),
  'chaque coiffure (sauf le chauve) a sa couleur à choisir, sa couleur dessinée par défaut');
check(nettoyerPerso({ cheveux: ['long', 'afro'] }).cheveux.join() === 'afro' && nettoyerPerso({ cheveux: 'bol' }).cheveux.join() === 'bol', 'une seule coiffure (la dernière choisie)');
check(nettoyerPerso({ cheveux: ['long'], teintes: { long: 'caramel' } }).teintes.long === 'caramel' && !('chauve' in (nettoyerPerso({ cheveux: ['chauve'], teintes: { chauve: 'bleu' } }).teintes || {})),
  'couleur des cheveux gardée par coiffure ; pas de couleur pour le chauve');
const noirs = [0x25, 0x24, 0x23, 255], noirsClairs = [0x45, 0x42, 0x40, 255], elastique = [0xe0, 0x30, 0x30, 255];
const roux = recolorer(px(noirs, noirsClairs, noir, elastique), '#ff8b2c', 'cheveux', '#252423');
const hr2 = (i) => '#' + [0, 1, 2].map((k) => roux[i * 4 + k].toString(16).padStart(2, '0')).join('');
check([0xff, 0x8b, 0x2c].every((v, k) => Math.abs(roux[k] - v) <= 3) && roux[4] > roux[6] && roux[4] >= roux[0] - 2, 'cheveux noirs → orange (et leurs reflets aussi)', [hr2(0), hr2(1)]);
check(hr2(2) === '#000000' && hr2(3) === '#e03030', 'contour noir et élastique rouge inchangés', [hr2(2), hr2(3)]);
// « coiffure » (2e planche de cheveux) : le brun sombre prend la couleur choisie, le contour reste noir, les perles gardent la leur ; la peau des
// côtés rasés (rougeâtre) prend la couleur du corps.
const chev = [0x2e, 0x22, 0x1c, 255], contour = [0x08, 0x05, 0x04, 255], perle = [0xd9, 0x7a, 0x2b, 255], degrade = [0xa8, 0x61, 0x54, 255];
const hc = (t, i) => '#' + [0, 1, 2].map((k) => t[i * 4 + k].toString(16).padStart(2, '0')).join('');
const blond = recolorer(px(chev, contour, perle, degrade), '#f2c94c|', 'coiffure', '#2e221c');
check(hsl(hc(blond, 0))[2] > 0.5 && Math.abs(hsl(hc(blond, 0))[0] - 45) < 8 && hc(blond, 1) === '#080504' && hc(blond, 2) === '#d97a2b' && hc(blond, 3) === '#a86154',
  'coiffure : le brun devient blond ; contour, perle et peau (corps rouge) inchangés', [hc(blond, 0), hc(blond, 1), hc(blond, 2), hc(blond, 3)]);
const peauBleue = recolorer(px(chev, contour, degrade), '|#45b8ff', 'coiffure', '#2e221c');
check(hc(peauBleue, 0) === '#2e221c' && hc(peauBleue, 1) === '#080504' && peauBleue[10] > peauBleue[8], 'coiffure : corps bleu → la peau des côtés rasés bleuit, les cheveux gardent leur couleur', [hc(peauBleue, 0), hc(peauBleue, 2)]);
// Effets cosmétiques (lot 3.5) : gardés avec le personnage, nettoyés, et ils changent la clé (le salon renvoie le personnage).
check(JSON.stringify(nettoyerPerso({ couleur: 'ciel', effets: { slither: 'or', conquete: 'aura' } })) === '{"couleur":"ciel","effets":{"slither":"or","conquete":"aura"}}', 'effets : un par jeu, gardés avec le personnage');
check(JSON.stringify(nettoyerPerso({ couleur: 'ciel', effets: { slither: 'inconnu', conquete: 5, autre: 'or' } })) === '{"couleur":"ciel"}' && JSON.stringify(nettoyerPerso({ couleur: 'ciel', effets: 'or' })) === '{"couleur":"ciel"}', 'effets inconnus ou abîmés : retirés');
check(clePerso({ couleur: 'ciel' }) !== clePerso({ couleur: 'ciel', effets: { slither: 'or' } }), 'clePerso : un effet de plus change la clé');
done();
