// La course des radeaux : LES PARCOURS FOUS (28 décembre 2026, demande de l'utilisateur : « bien plus de parcours, plus longs, plus drôles,
// plus fous »). Même forme que ceux de radeaux-parcours.js, mais écrits comme une suite de BOUTS (slalom, tremplin, tourbillon…) mis l'un
// derrière l'autre par `suite()` : un nouveau parcours = une nouvelle liste. Des nombres et des couleurs seulement.
//
// Un bout = { m: [morceaux], o: [obstacles, s depuis le début du bout], p: [points de passage], fin: m (ligne d'arrivée) }.
// Éléments (logique : radeaux-core.js, `REGLAGES.fous` ; dessin : radeaux-art-fous.js) :
// - ils poussent, sans jamais faire éclater : `champi` (rebondisseur), `tournis` (tourniquet mou), `file` (animaux qui traversent) ;
// - ils agissent de loin : `turbo` (tapis qui accélère), `saut` (tremplin : le radeau vole), `tourbillon`, `vent`, `geyser`, `colle` ;
// - `portail` : ressort ailleurs (bleu : plus loin ; orange : plus tôt) ;
// - ils font éclater, toujours avec des piques blanches : ceux d'avant, la `file` de hérissons (`tue`) et le trou noir (`tourbillon`, `coeur`).
// Règle : un obstacle qui tourne et qui tue laisse TOUJOURS un passage libre à côté de lui (la grande croix du volcan n'en laissait pas :
// « impossible »). tests/unit/radeaux-parcours.test.mjs le vérifie.

const RAD = Math.PI / 180;
const long = (m) => (m.droit != null ? m.droit : Math.abs(m.virage) * RAD * m.rayon);

/** Bouts mis l'un derrière l'autre → { largeur, morceaux, points, arrivee, obstacles } d'un parcours. */
export function suite(largeur, bouts) {
  const morceaux = [], obstacles = [], points = [];
  let s = 0, arrivee = 0;
  for (const b of bouts) {
    for (const o of b.o || []) obstacles.push({ ...o, s: s + o.s, ...(o.s0 != null ? { s0: s + o.s0, s1: s + o.s1 } : null), ...(o.vers != null ? { vers: s + o.vers } : null) });
    for (const p of b.p || []) points.push(s + p);
    if (b.fin != null) arrivee = s + b.fin;
    for (const m of b.m) { morceaux.push(m); s += long(m); }
  }
  return { largeur, morceaux, points: () => points, arrivee: () => arrivee, obstacles: () => obstacles };
}

// ---- Les bouts ----
const depart = () => ({ m: [{ droit: 14 }] });
const arrivee = () => ({ m: [{ droit: 18, largeur: 10 }], fin: 7 });
/** Point de passage, au calme. */
const point = (L = 9) => ({ m: [{ droit: 10, largeur: L }], p: [5] });
const tourne = (virage, rayon = 16, toboggan = 0, largeur = 9) => ({ m: [{ virage, rayon, toboggan, largeur }] });
/** n bouées, une fois à gauche, une fois à droite. */
const slalom = (n = 3, { t = 0, L = 10, e = 13, d = 2.5 } = {}) => ({ m: [{ droit: 4, largeur: L, toboggan: t }, { droit: n * e, toboggan: t }], o: Array.from({ length: n }, (_, k) => ({ type: 'bouee', s: 4 + (k + 0.4) * e, d: k % 2 ? -d : d })) });
/** Champ de rebondisseurs : une rangée d'un, une rangée de deux… */
const flipper = (n = 3, { skin = 'champignon', L = 13, r = 1.1, t = 0 } = {}) => ({
  m: [{ droit: 4, largeur: L, toboggan: t }, { droit: n * 7 + 1, toboggan: t }],
  o: Array.from({ length: n }, (_, k) => (k % 2 ? [L * 0.29, -L * 0.29] : [k % 4 ? 0.6 : -0.6]).map((d) => ({ type: 'champi', s: 7 + k * 7, d, r, skin }))).reduce((a, b) => a.concat(b), []),
});
/** Des animaux qui traversent : une file à gauche, une file à droite… */
const animaux = (skin, n = 3, { L = 11, r = 1, v = 1.5, e = 7, pas = 6.5, tue = false } = {}) => ({
  m: [{ droit: 4, largeur: L }, { droit: n * pas + 1 }],
  o: Array.from({ length: n }, (_, k) => ({ type: 'file', s: 7 + k * pas, d: 0, r, vitesse: v * (1 + (k % 3) * 0.15), ecart: e, sens: k % 2 ? -1 : 1, phase: k * 2.7, skin, ...(tue ? { tue: true } : null) })),
});
const herissons = (n = 1, o = {}) => animaux('herisson', n, { L: 10, r: 0.7, v: 1.2, e: 12, pas: 11, tue: true, ...o });
/** Tourniquets mous, l'un après l'autre. */
const tourniquets = (n = 1, { L = 12, bras = 2, long: lb = 3.6, v = 45, skin = 'rayures', cols = null, t = 0 } = {}) => ({
  m: [{ droit: 4, largeur: L, toboggan: t }, { droit: n * 9.5, toboggan: t }],
  o: Array.from({ length: n }, (_, k) => ({ type: 'tournis', s: 8.5 + k * 9.5, d: k % 2 ? -0.8 : 0.8, bras, long: lb, vitesse: v, sens: k % 2 ? -1 : 1, phase: k * 40, skin, cols })),
});
const tourbillon = ({ r = 5.4, L = 14, sens = 1, d = 0, coeur = false, skin = 'eau' } = {}) => ({ m: [{ droit: 5, largeur: L }, { droit: 14 }], o: [{ type: 'tourbillon', s: 11, d, r, sens, coeur, skin }] });
const turbo = (n = 1, { L = 10 } = {}) => ({ m: [{ droit: 2, largeur: L }, { droit: n * 9 + 2 }], o: Array.from({ length: n }, (_, k) => ({ type: 'turbo', s: 6 + k * 9, d: n > 1 ? (k % 2 ? 1.6 : -1.6) : 0, long: 5, large: 4 })) });
/** Tremplin (avec son turbo pour l'élan) au-dessus de quelque chose. */
const saut = (dessous, lg = 13, L = 10) => ({ m: [{ droit: 3, largeur: L }, { droit: 8 + lg + 7 }], o: [{ type: 'turbo', s: 6, d: 0, long: 5, large: L - 2 }, { type: 'saut', s: 10 + lg / 2, d: 0, long: lg, dessous }] });
/** Ventilateur sur une berge (`periode` : il souffle par moments), avec ou sans piques en face. */
const vent = (cote, { L = 12, lg = 14, periode = 0, piques = false, bouee = false } = {}) => ({
  m: [{ droit: 4, largeur: L }, { droit: lg + 3 }],
  o: [{ type: 'vent', s: 4 + lg / 2, d: 0, cote, long: lg, periode }, ...(piques ? [{ type: 'rouleaux', s: 0, s0: 6, s1: 2 + lg, cote: -cote }] : []), ...(bouee ? [{ type: 'champi', s: 4 + lg / 2, d: 0, r: 1, skin: bouee }] : [])],
});
const geysers = (n = 3, { L = 11, periode = 6 } = {}) => ({ m: [{ droit: 4, largeur: L }, { droit: n * 6 }], o: Array.from({ length: n }, (_, k) => ({ type: 'geyser', s: 6.5 + k * 6, d: k % 2 ? -2 : 2, periode, phase: k * 130 })) });
const colle = (lg = 9, quoi = 'caramel') => ({ m: [{ droit: lg + 3 }], o: [{ type: 'colle', s: 1.5 + lg / 2, d: 0, long: lg, quoi }] });
/** Portail d'un côté, bien rangé : le prendre fait gagner `loin` m (bleu). L'autre, de l'autre côté, fait reculer (orange), s'il y en a un. */
const portails = (cote, loin, { farceur = 0, L = 13 } = {}) => ({
  m: [{ droit: 4, largeur: L }, { droit: 14 }],
  o: [{ type: 'portail', s: 12, d: cote * 3.9, r: 1.5, vers: 12 + loin }, ...(farceur ? [{ type: 'portail', s: 12, d: -cote * 3.9, r: 1.5, vers: 12 - farceur }] : [])],
});
/** Croix à piques sur un côté : large passage libre de l'autre. */
const croix = (cote = 1, { v = 16, L = 14.5 } = {}) => ({ m: [{ droit: 5, largeur: L }, { droit: 14 }], o: [{ type: 'croix', s: 12, d: cote * 3.4, vitesse: v, sens: cote }] });
/** Quart d'anneau à piques : on attend au milieu qu'il soit passé derrière. */
const anneau = (v = 18, sens = 1) => ({ m: [{ droit: 4, largeur: 9 }, { droit: 18 }], o: [{ type: 'anneau', s: 13, d: 0, vitesse: v, sens, arc: 75 }] });
const barrieres = (n = 1, periode = 12) => ({ m: [{ droit: 4, largeur: 9 }, { droit: 3 + n * 13 }], o: Array.from({ length: n }, (_, k) => ({ type: 'barriere', s: 9 + k * 13, periode, phase: k * -150 })) });
const rondin = (longueur = 2.4, periode = 12, L = 12) => ({ m: [{ droit: 4, largeur: L }, { droit: 12 }], o: [{ type: 'rondin', s: 9, longueur, periode }] });
const ilots = (n = 3, { L = 12 } = {}) => ({ m: [{ droit: 4, largeur: L }, { droit: n * 9 }], o: Array.from({ length: n }, (_, k) => ({ type: 'ilot', s: 7 + k * 9, d: k % 2 ? -2.6 : 2.6, long: 4, large: 3.4 })) });
const droit = (d, t = 0, L) => ({ m: [{ droit: d, toboggan: t, ...(L ? { largeur: L } : null) }] });

// ---- Les parcours ----
export const PARCOURS_FOUS = [
  {
    id: 'bain', nom: 'La baignoire', niveau: 0, mot: 'Des canards géants et un trou de bain',
    ...suite(10, [
      depart(), animaux('canard', 2), tourne(45), point(), flipper(3, { skin: 'bulle' }), tourne(-70), tourbillon({ r: 5.4 }), point(), turbo(2), tourne(50, 18, 0.4),
      animaux('canard', 4, { v: 1.7 }), point(), saut('mousse'), tourne(-55), tourniquets(1, { cols: ['#ff8fb8', '#ffffff'] }), flipper(3, { skin: 'savon' }), point(), tourne(60, 18, 0.5), slalom(2),
      tourbillon({ sens: -1 }), animaux('canard', 3, { r: 1.3, e: 8.5, L: 13 }), tourne(-40), turbo(1), arrivee(),
    ]),
    couleurs: {
      sol: '#d6f1f7', bord: '#a9dbe6', eau: '#4fc3e8', eauBord: '#8fe0f2', berge: '#ffffff', bergeNoeud: '#ff8fb8',
      ilotBord: '#ffffff', ilotSable: '#ffe3ee', rocher: '#9fc6d4', feuillage: ['#58c3a5', '#8fe0c4'], tronc: '#c98f5a', accent: '#ff8fb8', clair: '#ffffff', herbe: '#8fd9c0',
    },
    decor: [['bulle', 0.3], ['savon', 0.2], ['canard', 0.2], ['carrelage', 0.3]],
  },
  {
    id: 'bonbons', nom: 'Le pays des bonbons', niveau: 1, mot: 'Ça rebondit, ça colle et ça tourne',
    ...suite(9, [
      depart(), flipper(3, { skin: 'beignet' }), tourne(-45), colle(9), point(), tourniquets(2, { cols: ['#ff5f7e', '#ffffff'] }), tourne(70), turbo(2), slalom(2), point(),
      saut('chocolat', 14), tourne(-60), flipper(4, { skin: 'beignet' }), point(), colle(7), croix(1, { v: 14 }), tourne(45, 18, 0.5), droit(14, 0.5), slalom(3, { t: 0.4 }), point(),
      tourniquets(2, { bras: 3, cols: ['#7ad66b', '#ffffff'] }), tourne(-70), animaux('ourson', 3), colle(8), point(), turbo(2), saut('chocolat', 12), tourne(50), flipper(3, { skin: 'beignet' }), arrivee(),
    ]),
    couleurs: {
      sol: '#ffd9e8', bord: '#f7a8c9', eau: '#7fd4e8', eauBord: '#b5eaf2', berge: '#ffffff', bergeNoeud: '#ff5f7e',
      ilotBord: '#fff3d9', ilotSable: '#ffc9dd', rocher: '#b98ad9', feuillage: ['#7ad66b', '#b5ec9a'], tronc: '#c97b4a', accent: '#ff5f7e', clair: '#ffffff', herbe: '#9fe08a',
    },
    decor: [['sucette', 0.35], ['bonbon', 0.3], ['beignet', 0.15], ['fleur', 0.2]],
  },
  {
    id: 'ferme', nom: 'La ferme en folie', niveau: 1, mot: 'Attention, traversée de vaches',
    ...suite(9, [
      depart(), animaux('vache', 2, { r: 1.2, e: 8.5, L: 12 }), tourne(50), slalom(2), point(), colle(9, 'boue'), flipper(3, { skin: 'meule' }), tourne(-80), point(),
      tourniquets(2, { bras: 4, v: 30, long: 3.8, L: 13, skin: 'aile', cols: ['#c98f5a', '#fff3d9'] }), droit(6, 0, 9), herissons(1), tourne(60, 16, 0.4), droit(12, 0.4), point(),
      saut('cochons', 13), tourne(-50), animaux('vache', 3, { r: 1.2, e: 8.5, L: 12 }), colle(8, 'boue'), point(), rondin(), tourne(70), turbo(2), flipper(4, { skin: 'meule' }), point(),
      herissons(2), tourne(-60, 18, 0.5), animaux('cochon', 4, { v: 2 }), arrivee(),
    ]),
    couleurs: {
      sol: '#a8d86a', bord: '#7fb345', eau: '#3fb0dd', eauBord: '#76cfec', berge: '#c98f5a', bergeNoeud: '#8a5a32',
      ilotBord: '#7fb345', ilotSable: '#c4e58a', rocher: '#a39a86', feuillage: ['#4f9e3f', '#76bd52'], tronc: '#8a5a32', accent: '#ffcf3f', clair: '#fff3d9', herbe: '#5fae44',
    },
    decor: [['arbre', 0.25], ['meule', 0.2], ['vache', 0.15], ['fleur', 0.22], ['buisson', 0.18]],
  },
  {
    id: 'fete', nom: 'La fête foraine', niveau: 1, mot: 'Tremplins, turbos et autos tamponneuses',
    ...suite(10, [
      depart(), turbo(2), saut('ballons', 14), tourne(-60), point(), animaux('auto', 3, { v: 2.3, e: 8 }), tourne(60), tourniquets(2, { bras: 4, long: 3.6, cols: ['#ff5a5f', '#ffd23f'] }), point(),
      tourne(40, 18, 0.6), droit(12, 0.6), saut('ballons', 16), tourne(-80, 16, 0.4), flipper(4, { skin: 'ballon' }), point(), croix(-1, { v: 15 }), turbo(3), tourne(55), portails(1, 34), animaux('auto', 3, { v: 2.5, e: 8 }), point(),
      tourniquets(2, { bras: 2, v: 70, cols: ['#3f8cff', '#ffffff'] }), tourne(-60, 18, 0.6), saut('ballons', 14), saut('ballons', 14), point(), tourne(45), flipper(5, { skin: 'ballon' }), turbo(2), arrivee(),
    ]),
    couleurs: {
      sol: '#ffe08a', bord: '#f5b942', eau: '#38b6e8', eauBord: '#77d3f2', berge: '#ff5a5f', bergeNoeud: '#ffffff',
      ilotBord: '#fff6da', ilotSable: '#ffc04d', rocher: '#b07ad9', feuillage: ['#38b27a', '#63d19a'], tronc: '#a8713f', accent: '#ff5a5f', clair: '#ffffff', herbe: '#7fcf6a',
    },
    decor: [['parasol', 0.32], ['ballon', 0.25], ['sucette', 0.2], ['etoile', 0.23]],
  },
  {
    id: 'flipper', nom: 'Le flipper géant', niveau: 1, mot: 'Boing ! Boing ! Boing !',
    ...suite(12, [
      depart(), flipper(4, { skin: 'bumper' }), tourne(50, 18, 0, 11), turbo(2), flipper(3, { skin: 'bumper', L: 14 }), point(11), tourniquets(3, { v: 80, long: 3, cols: ['#ffd23f', '#ff5a5f'] }), tourne(-70, 18, 0, 11),
      flipper(5, { skin: 'bumper', t: 0.35 }), point(11), saut('ressorts', 14, 12), tourne(60, 18, 0.5, 11), tourbillon({ r: 5.6, L: 15 }), flipper(4, { skin: 'bumper', L: 14 }), point(11), portails(-1, 30, { farceur: 22, L: 14 }),
      tourniquets(2, { v: -80, long: 3.4, cols: ['#3f8cff', '#ffd23f'] }), tourne(-50, 18, 0, 11), turbo(3, { L: 12 }), flipper(6, { skin: 'bumper', L: 14 }), point(11), tourne(45, 18, 0.5, 11), flipper(5, { skin: 'bumper', t: 0.4 }), saut('ressorts', 12, 12), arrivee(),
    ]),
    couleurs: {
      sol: '#8f7bff', bord: '#6b55e0', eau: '#4ad6d9', eauBord: '#8ff0ec', berge: '#ffd23f', bergeNoeud: '#ff5a5f',
      ilotBord: '#ffffff', ilotSable: '#ffd23f', rocher: '#5b46c9', feuillage: ['#ff7ab8', '#ffa8d2'], tronc: '#5b46c9', accent: '#ff5a5f', clair: '#ffffff', herbe: '#b5a8ff',
    },
    decor: [['etoile', 0.35], ['bumper', 0.25], ['ampoule', 0.4]],
  },
  {
    id: 'egouts', nom: 'Les égouts', niveau: 2, mot: 'Tourbillons, geysers et crocodiles',
    ...suite(8, [
      depart(), droit(10, 0.3), tourne(-90, 13, 0.3, 8), geysers(3), point(), animaux('croco', 2, { r: 1.1, e: 8.5 }), tourne(90, 13, 0.4), tourbillon({ sens: -1 }), point(), colle(9, 'vase'), rondin(), tourne(60, 14, 0.5),
      slalom(3, { t: 0.5 }), point(), saut('crocos', 14), tourne(-80, 14), geysers(4), herissons(1), point(), tourbillon({ r: 6, L: 15 }), tourne(-60, 14, 0.4), animaux('croco', 3, { r: 1.1, e: 8.5 }), point(),
      barrieres(1), tourne(80, 14, 0.5), droit(12, 0.6), slalom(3, { t: 0.5 }), point(), saut('crocos', 14), colle(8, 'vase'), tourbillon({ sens: -1 }), tourne(45), turbo(1), arrivee(),
    ]),
    couleurs: {
      sol: '#b7a58c', bord: '#8d7c65', eau: '#a9d65a', eauBord: '#c9ec8c', berge: '#7d8790', bergeNoeud: '#c9d1d6',
      ilotBord: '#7d8790', ilotSable: '#a3adb4', rocher: '#8b7a66', feuillage: ['#6fa04a', '#93c266'], tronc: '#6d5c4a', accent: '#e07a3f', clair: '#e9edf0', herbe: '#7fae55',
    },
    decor: [['grille', 0.35], ['tuyau', 0.35], ['rocher', 0.2], ['champignon', 0.1]],
  },
  {
    id: 'cuisine', nom: 'La cuisine en folie', niveau: 2, mot: 'Une soupe pleine de cuillères',
    ...suite(9, [
      depart(), tourniquets(2, { bras: 1, long: 4.2, v: 60, skin: 'cuillere' }), tourne(60), animaux('tomate', 3, { r: 0.9, e: 6, v: 2 }), point(), geysers(3), colle(9, 'fromage'), tourne(-70), flipper(3, { skin: 'oeuf' }), point(),
      tourbillon({ r: 5.6 }), tourne(-40, 16, 0.5), slalom(3, { t: 0.5 }), croix(1), point(), tourne(75), saut('frites', 14), tourniquets(3, { bras: 1, long: 4.2, v: 70, skin: 'cuillere' }), point(),
      animaux('tomate', 4, { r: 0.9, e: 6, v: 2.2 }), tourne(-60), barrieres(1), colle(8, 'fromage'), geysers(4, { periode: 5 }), point(), tourne(50, 16, 0.5), turbo(2), flipper(4, { skin: 'oeuf' }), herissons(1), point(), tourbillon({ sens: -1 }), saut('frites', 12), arrivee(),
    ]),
    couleurs: {
      sol: '#fff0d6', bord: '#e5c79a', eau: '#f58b4c', eauBord: '#ffb37a', berge: '#c9d1d6', bergeNoeud: '#8f9aa1',
      ilotBord: '#e5c79a', ilotSable: '#ffe3ad', rocher: '#c7ab82', feuillage: ['#55b04f', '#86cf6a'], tronc: '#b57b45', accent: '#e8453c', clair: '#ffffff', herbe: '#6fc05a',
    },
    decor: [['assiette', 0.3], ['tomate', 0.25], ['oeuf', 0.15], ['carotte', 0.3]],
  },
  {
    id: 'nuages', nom: 'Dans les nuages', niveau: 2, mot: 'Du vent partout et de grands sauts',
    ...suite(10, [
      depart(), vent(1), tourne(-50), saut('ciel', 15), point(), flipper(3, { skin: 'nuage' }), vent(-1, { periode: 6, piques: true, L: 13 }), tourne(80), point(), turbo(2), saut('ciel', 18), vent(1, { bouee: 'nuage' }), tourne(-60), point(),
      animaux('mouton', 3, { v: 1.9 }), croix(-1), vent(1, { periode: 6, piques: true, L: 13 }), point(), tourne(55, 18, 0.6), saut('ciel', 15), saut('ciel', 15), tourne(-70), point(), herissons(1), vent(-1, { bouee: 'nuage' }), vent(1, { bouee: 'nuage' }), tourne(60), point(),
      flipper(4, { skin: 'nuage' }), turbo(3), saut('ciel', 20), arrivee(),
    ]),
    couleurs: {
      sol: '#a9dcff', bord: '#ffffff', eau: '#5b9df5', eauBord: '#8fc0ff', berge: '#ffffff', bergeNoeud: '#ffd23f',
      ilotBord: '#ffffff', ilotSable: '#eaf6ff', rocher: '#d3e6f5', feuillage: ['#6cc5a0', '#9be0c2'], tronc: '#c79a6a', accent: '#ff8a5c', clair: '#ffffff', herbe: '#cfeaff',
    },
    decor: [['nuage', 0.55], ['mouton', 0.12], ['etoile', 0.13], ['montgolfiere', 0.2]],
  },
  {
    id: 'manoir', nom: 'Le manoir hanté', niveau: 2, mot: 'Des fantômes et des portails farceurs',
    ...suite(9, [
      depart(), animaux('fantome', 3, { v: 2 }), tourne(60), portails(1, 40, { farceur: 30 }), herissons(1), tourne(-40), point(), flipper(3, { skin: 'citrouille' }), croix(1), tourne(-60), point(), tourbillon({ r: 5.4 }), animaux('fantome', 3, { v: 2.4 }), tourne(80), point(),
      portails(-1, 52, { farceur: 40 }), rondin(), geysers(3), tourne(-60, 16, 0.4), point(), anneau(), flipper(3, { skin: 'citrouille' }), tourne(-45), point(), saut('chauves', 14), herissons(2), tourne(70), point(),
      barrieres(1), animaux('fantome', 4, { v: 2.6 }), tourne(-50, 18, 0.6), slalom(2, { t: 0.5 }), point(), portails(1, 30, { farceur: 24 }), flipper(4, { skin: 'citrouille' }), arrivee(),
    ]),
    couleurs: {
      sol: '#b9a3e0', bord: '#8d74bd', eau: '#5a8ee0', eauBord: '#8bb4f2', berge: '#6b5a86', bergeNoeud: '#ffa23f',
      ilotBord: '#8d74bd', ilotSable: '#cfc0ec', rocher: '#8a7ba6', feuillage: ['#6d8f5c', '#8fb077'], tronc: '#5a4766', accent: '#ff8a2b', clair: '#fff1c9', herbe: '#9a86c4',
    },
    decor: [['tombe', 0.3], ['souche', 0.25], ['citrouille', 0.25], ['fantome', 0.2]],
  },
  {
    id: 'espace', nom: 'L\'espace', niveau: 2, mot: 'Trous noirs, portails et soucoupes',
    ...suite(10, [
      depart(), turbo(2), flipper(3, { skin: 'planete' }), tourne(-60, 18), point(), tourbillon({ r: 5.6, L: 16, d: 3, coeur: true, skin: 'noir' }), animaux('soucoupe', 2, { v: 2 }), tourne(70, 18), portails(1, 36), slalom(2, { L: 11 }), point(), saut('comete', 18), tourne(50, 18, 0.5),
      flipper(4, { skin: 'planete' }), point(), tourbillon({ r: 5.6, L: 16, d: -3, coeur: true, sens: -1, skin: 'noir' }), croix(1), tourne(-90, 18), turbo(3), point(), animaux('soucoupe', 3, { v: 2.3 }), portails(-1, 58, { farceur: 40 }), anneau(), tourne(60, 18), point(),
      saut('comete', 16), saut('comete', 16), tourne(-50, 18, 0.6), slalom(3, { t: 0.6 }), point(), tourbillon({ r: 5.6, L: 16, d: 3, coeur: true, skin: 'noir' }), flipper(4, { skin: 'planete' }), turbo(3), arrivee(),
    ]),
    couleurs: {
      sol: '#5a4fc4', bord: '#7f74e6', eau: '#56c8f0', eauBord: '#96e6fb', berge: '#e6e2ff', bergeNoeud: '#ffd23f',
      ilotBord: '#b9b0f5', ilotSable: '#ddd8ff', rocher: '#a49bdc', feuillage: ['#7ce0b8', '#aef0d6'], tronc: '#8a80c9', accent: '#ff7ab8', clair: '#ffffff', herbe: '#8d83e0',
    },
    decor: [['astre', 0.5], ['planete', 0.22], ['fusee', 0.13], ['rocher', 0.15]],
  },
  {
    id: 'nimporte', nom: 'Le grand n\'importe quoi', niveau: 3, mot: 'Le plus long : absolument tout, dans le désordre',
    ...suite(10, [
      depart(), animaux('vache', 2, { r: 1.2, e: 8.5, L: 12 }), saut('crocos', 14), tourne(-60), point(), flipper(4, { skin: 'beignet' }), tourbillon({ r: 5.4 }), tourne(70), point(), animaux('fantome', 3, { v: 2.2 }), geysers(3), croix(-1), tourne(-50, 16, 0.5), point(),
      vent(1, { periode: 6, piques: true, L: 13 }), tourniquets(2, { bras: 1, long: 4.2, v: 60, skin: 'cuillere' }), tourne(80), point(), turbo(3), saut('cochons', 16), tourne(-60), animaux('auto', 3, { v: 2.4, e: 8 }), point(),
      portails(1, 60, { farceur: 30 }), herissons(1), anneau(), tourne(55), point(), colle(9), flipper(4, { skin: 'bumper' }), tourne(-80, 16, 0.5), slalom(3, { t: 0.5 }), point(), animaux('soucoupe', 3, { v: 2.2 }), tourbillon({ r: 5.6, L: 16, d: 3, coeur: true, skin: 'noir' }), tourne(60), point(),
      barrieres(2), tourniquets(3, { bras: 3, cols: ['#ff5f7e', '#ffffff'] }), tourne(-45), point(), saut('ballons', 14), saut('frites', 14), tourne(70, 18, 0.5), animaux('canard', 4, { v: 1.9 }), rondin(), point(), tourne(-60), flipper(6, { skin: 'citrouille', L: 14 }), turbo(3), saut('comete', 20), arrivee(),
    ]),
    couleurs: {
      sol: '#ffc7a8', bord: '#f58f7a', eau: '#4bbdf0', eauBord: '#8fdcf7', berge: '#8f63f2', bergeNoeud: '#ffd23f',
      ilotBord: '#ffffff', ilotSable: '#ffe08a', rocher: '#b07ad9', feuillage: ['#3fb67f', '#7ddba6'], tronc: '#a8713f', accent: '#ff5fa2', clair: '#ffffff', herbe: '#8fd97a',
    },
    decor: [['vache', 0.1], ['beignet', 0.12], ['fusee', 0.08], ['canard', 0.12], ['parasol', 0.14], ['citrouille', 0.12], ['sucette', 0.16], ['etoile', 0.16]],
  },
];
